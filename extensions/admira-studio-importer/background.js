/* global AdmiraImporter */
'use strict';

importScripts('i18n.js', 'i18n-common.js', 'media-link.js', 'shared.js', 'youtube-search.js', 'project-formats.js', 'update-check.js');

const translateBackground = (text, vars) => globalThis.AdmiraI18n?.t?.(text, vars)
  ?? text.replace(/\{(\w+)\}/g, (match, key) => vars?.[key] ?? match);

const MENU_ID = 'admira-studio-import-youtube';
const STUDIO_ORIGIN = 'https://admira.studio';
const YOKUP_PROJECTS = 'https://api.yokup.com/projects';
const PREVIEW_REFERRER_RULE = 1;
let previewReferrerReady;

function preparePreview() {
  // YouTube requires an HTTPS Referer identifying the extension for embed requests.
  previewReferrerReady ??= chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [PREVIEW_REFERRER_RULE],
    addRules: [{
      id: PREVIEW_REFERRER_RULE,
      action: {
        type: 'modifyHeaders',
        requestHeaders: [{
          header: 'referer',
          operation: 'set',
          value: `https://admirastudioimporter.${chrome.runtime.id}/`,
        }],
      },
      condition: {
        urlFilter: '|https://www.youtube.com/embed/',
        initiatorDomains: [chrome.runtime.id],
        resourceTypes: ['sub_frame'],
      },
    }],
  }).catch(error => {
    previewReferrerReady = undefined;
    throw error;
  });
  return previewReferrerReady;
}

async function readProjectSession() {
  await globalThis.AdmiraI18n?.ready;
  const headers = { Accept: 'application/json' };
  const options = { headers, cache: 'no-store' };
  const response = await fetch(`${STUDIO_ORIGIN}/auth/session`, {
    ...options, credentials: 'include', signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) return { authenticated: false };
  if (!response.ok) throw new Error(translateBackground('No se pudo comprobar la sesión de Admira Studio.'));
  const session = await response.json();
  if (!session.ok || !session.email || !(session.clientes === null || Array.isArray(session.clientes))) {
    throw new Error(translateBackground('Admira Studio no confirmó los proyectos de esta cuenta.'));
  }

  let catalog;
  try {
    const live = await fetch(YOKUP_PROJECTS, { ...options, credentials: 'omit', signal: AbortSignal.timeout(4000) });
    if (!live.ok) throw new Error(translateBackground('Catálogo de Yokup no disponible.'));
    const payload = await live.json();
    catalog = payload.projects ?? payload.proyectos;
  } catch { /* El Adaptador usa la misma copia como respaldo. */ }
  if (!Array.isArray(catalog)) {
    const snapshot = await fetch(`${STUDIO_ORIGIN}/adaptaciones/proyectos/yokup.json`, {
      ...options, credentials: 'omit', signal: AbortSignal.timeout(4000),
    });
    if (!snapshot.ok) throw new Error(translateBackground('No se pudo cargar el catálogo de proyectos.'));
    catalog = (await snapshot.json()).proyectos;
    if (!Array.isArray(catalog)) throw new Error(translateBackground('No se pudo leer el catálogo de proyectos.'));
  }
  const allowed = session.clientes === null ? null : new Set(session.clientes);
  const projects = new Map();
  for (const item of catalog) {
    const id = item?.id;
    if (!/^[a-z0-9][a-z0-9-]{0,70}$/.test(id || '') || typeof id !== 'string') continue;
    if ((item.status ?? item.estado ?? 'activo') !== 'activo' || (allowed && !allowed.has(id))) continue;
    projects.set(id, { id, name: String(item.name ?? item.nombre ?? id).trim() || id });
  }
  return {
    authenticated: true,
    account: session.email,
    allProjects: allowed === null,
    projects: await AdmiraProjectFormats.catalog([...projects.values()].sort((a, b) => a.name.localeCompare(b.name, globalThis.AdmiraI18n?.getLanguage?.() || 'es')), STUDIO_ORIGIN).catch(() => [...projects.values()].map(p=>({...p,formats:[],formatsKnown:false}))),
  };
}

function setBadge(tabId, text, color) {
  if (!Number.isInteger(tabId)) return;
  chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  if (text) setTimeout(() => chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {}), 2400);
}

async function rememberContext(context) {
  const clean = {
    url: AdmiraImporter.canonicalUrl(context && context.url),
    title: String((context && context.title) || '').slice(0, 180),
    channel: String((context && context.channel) || '').slice(0, 100),
    thumbnail: AdmiraImporter.thumbnailUrl(context && context.url),
    short: context?.short === true,
    duration: Number(context?.duration) || null,
    width: Number(context?.width) || 0,
    height: Number(context?.height) || 0,
  };
  if (clean.url) await chrome.storage.session.set({ currentVideo: clean });
  return clean;
}

chrome.runtime.onInstalled.addListener(() => {
  scheduleUpdateChecks();
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  chrome.contextMenus.removeAll(() => {
    Promise.resolve(globalThis.AdmiraI18n?.ready).then(() => {
      chrome.contextMenus.create({
        id: MENU_ID,
        title: translateBackground('Importar en Admira Studio'),
        contexts: ['page', 'link', 'image', 'audio', 'video'],
        documentUrlPatterns: ['https://*/*', 'http://*/*'],
      });
    }).catch(() => {});
  });
});

chrome.runtime.onStartup.addListener(() => {
  scheduleUpdateChecks();
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;
  const fromPanel = sender.url === chrome.runtime.getURL('sidepanel.html');
  if (message.type === 'PREPARE_VIDEO_PREVIEW' && fromPanel) {
    preparePreview().then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  if (message.type === 'GET_PROJECT_SESSION' && fromPanel) {
    readProjectSession()
      .then(state => sendResponse({ ok: true, ...state }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
  if (message.type === 'GET_UPDATE_STATE' && fromPanel) {
    checkForUpdates({ force: message.force === true })
      .then(state => sendResponse({ ok: true, state }))
      .catch(error => sendResponse({ ok: false, error: String(error && error.message || error) }));
    return true;
  }
  if (message.type === 'APPLY_UPDATE' && fromPanel) {
    applyUpdateFromPanel()
      .then(result => sendResponse({ ok: true, ...result }))
      .catch(error => sendResponse({ ok: false, error: String(error && error.message || error) }));
    return true;
  }
  if (message.type === 'SEARCH_YOUTUBE' && fromPanel) {
    searchYouTube(message.query)
      .then(results => sendResponse({ ok: true, results }))
      .catch(error => sendResponse({ ok: false, error: error.name === 'TimeoutError' ? translateBackground('YouTube tardó demasiado. Vuelve a intentarlo.') : error.message }));
    return true;
  }
  if (message.type === 'OPEN_PANEL') {
    const tabId = sender.tab && sender.tab.id;
    if (!Number.isInteger(tabId)) {
      sendResponse({ ok: false, error: translateBackground('No se pudo identificar la pestaña de YouTube') });
      return false;
    }

    // Chrome exige que sidePanel.open() se invoque directamente dentro del
    // gesto del usuario. No debe haber ningún await antes de esta llamada.
    const panelOpening = chrome.sidePanel.open({ tabId });
    const contextUpdate = rememberContext(message.context || {});
    Promise.all([panelOpening, contextUpdate])
      .then(() => sendResponse({ ok: true }))
      .catch(error => sendResponse({ ok: false, error: String(error && error.message || error) }));
    return true;
  }
  if (message.type === 'OPEN_IMPORT' && fromPanel) {
    const data = message.data || {};
    readProjectSession().then(state => {
      if (!state.authenticated || state.account !== message.account) throw new Error(translateBackground('La sesión de Google ha cambiado. Revisa el proyecto y vuelve a intentarlo.'));
      const project = state.projects.find(item => item.id === data.projectId);
      data.projectName = project?.name;
      const valid = data.projectId === '' ? state.allProjects : !!project;
      if (!valid) throw new Error(translateBackground('Elige un proyecto disponible para tu cuenta.'));
      if (data.targetFormat === 'all' && data.projectId) {
        if(project?.formatsKnown===false)throw new Error(translateBackground('No se pudieron verificar todos los formatos. Vuelve a cargar los proyectos.'));
        if(project?.hasCustom) data.formatProject=project.formatProject;
        else data.targetFormat='both';
      }
      if (/^(project|layout):/.test(data.targetFormat || '')) {
        if(!project?.formats?.some(f=>f.value===data.targetFormat))throw new Error(translateBackground('El formato ya no está disponible en este proyecto.'));
        data.formatProject=project.formatProject;
      }
      return AdmiraImporter.handoffUrl(data);
    })
      .then(target => sendResponse({ ok: !!target, target }))
      .catch(error => sendResponse({ ok: false, error: String(error && error.message || error) }));
    return true;
  }
  return false;
});

function quickImport(raw, tab) {
  const url = AdmiraImporter.canonicalUrl(raw) || AdmiraMediaLink.publicURL(raw);
  if (!url || !Number.isInteger(tab?.id)) return;
  const opening = chrome.sidePanel.open({ tabId: tab.id });
  const key = 'quickSource-' + tab.id;
  Promise.all([opening, chrome.storage.session.set({ [key]: url })])
    .catch(() => setBadge(tab.id, '!', '#ff335f'));
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) quickImport(info.srcUrl || info.linkUrl || info.pageUrl, tab);
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'import-current-video') quickImport(tab?.url, tab);
});

/* ---------- Actualizaciones (1.0.13) ----------
 * 1. Chrome: chrome.runtime.requestUpdateCheck() al arrancar, al abrir el panel y cada 3 h (chrome.alarms).
 *    Cuando Chrome descarga la versión nueva (onUpdateAvailable) se aplica con chrome.runtime.reload()
 *    en cuanto el panel está cerrado y no hay una importación saliendo del panel.
 * 2. Respaldo: release.json en admira.studio indica la versión publicada en la Web Store. Si es mayor
 *    que la instalada, el panel muestra «Nueva versión X disponible» y el botón «Actualizar».
 */
const UPDATE_ALARM = 'admira-importer-update-check';
const UPDATE_PERIOD_MINUTES = 180;
const UPDATE_MIN_INTERVAL_MS = 5 * 60 * 1000;
const PANEL_URL = chrome.runtime.getURL('sidepanel.html');
const panelPorts = new Set();
const busyPorts = new Set(); // paneles con una importación saliendo (uno por ventana)
const isImportBusy = () => busyPorts.size > 0;
let updateCheck = null;
let reloadRequested = false;

function scheduleUpdateChecks() {
  if (!chrome.alarms) return;
  chrome.alarms.get(UPDATE_ALARM).then(alarm => {
    if (!alarm) chrome.alarms.create(UPDATE_ALARM, { delayInMinutes: 1, periodInMinutes: UPDATE_PERIOD_MINUTES });
  }).catch(() => {});
}

async function readUpdateState() {
  return (await chrome.storage.local.get('updateState')).updateState || {};
}

async function writeUpdateState(patch) {
  const state = { ...(await readUpdateState()), ...patch };
  await chrome.storage.local.set({ updateState: state });
  showUpdateBadge(state);
  return state;
}

function showUpdateBadge(state) {
  const pending = AdmiraUpdate.notice(state, chrome.runtime.getManifest().version);
  chrome.action.setBadgeBackgroundColor({ color: '#00c853' }).catch(() => {});
  chrome.action.setBadgeText({ text: pending ? '↑' : '' }).catch(() => {});
  chrome.action.setTitle({ title: pending ? `${pending.title} · AdmiraStudioImporter` : translateBackground('Abrir AdmiraStudioImporter') }).catch(() => {});
}

function refreshChromeLanguage() {
  // Callback form supports contextMenus.update in the minimum supported Chrome.
  if (typeof chrome.contextMenus.update === 'function') {
    chrome.contextMenus.update(MENU_ID, { title: translateBackground('Importar en Admira Studio') }, () => {
      // The menu may not have been created yet during installation.
      void chrome.runtime.lastError;
    });
  }
  readUpdateState().then(showUpdateBadge).catch(() => {});
}

async function publishedVersion() {
  const response = await fetch(AdmiraUpdate.RELEASE_URL, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error(`release.json ${response.status}`);
  const payload = await response.json();
  return AdmiraUpdate.parse(payload?.version) ? String(payload.version).trim() : '';
}

async function chromeUpdateCheck() {
  const result = await chrome.runtime.requestUpdateCheck();
  // Promesa (Chrome ≥109): {status, version}. Algunas versiones devuelven [status, details].
  if (Array.isArray(result)) return { status: result[0], version: result[1]?.version || '' };
  return { status: result?.status || '', version: result?.version || '' };
}

function checkForUpdates({ force = false } = {}) {
  updateCheck ??= (async () => {
    const manifest = chrome.runtime.getManifest();
    const previous = await readUpdateState();
    if (!force && previous.current === manifest.version && Date.now() - (previous.checkedAt || 0) < UPDATE_MIN_INTERVAL_MS) return previous;
    let self = null;
    try { self = await chrome.management.getSelf(); } catch {}
    const patch = { current: manifest.version, install: AdmiraUpdate.installKind(manifest, self), checkedAt: Date.now() };
    if (previous.current && previous.current !== manifest.version) Object.assign(patch, { ready: '', downloaded: false });
    if (patch.install !== 'unpacked') {
      try {
        const chromeResult = await chromeUpdateCheck();
        patch.chromeStatus = chromeResult.status;
        if (chromeResult.status === 'update_available' && AdmiraUpdate.isNewer(chromeResult.version, manifest.version)) patch.ready = chromeResult.version;
      } catch (error) { patch.chromeStatus = 'error'; }
    }
    try {
      const latest = await publishedVersion();
      if (latest) patch.latest = latest;
    } catch { /* Sin red o release.json no desplegado: se conserva el último valor conocido. */ }
    const state = await writeUpdateState(patch);
    maybeApplyUpdate().catch(() => {});
    return state;
  })().finally(() => { updateCheck = null; });
  return updateCheck;
}

async function maybeApplyUpdate({ now = false } = {}) {
  const state = await readUpdateState();
  if (!state.downloaded || !AdmiraUpdate.isNewer(state.ready, chrome.runtime.getManifest().version)) return false;
  if (!now && (panelPorts.size > 0 || isImportBusy())) return false;
  if (reloadRequested) return true;
  reloadRequested = true;
  chrome.runtime.reload();
  return true;
}

async function applyUpdateFromPanel() {
  if (isImportBusy()) return { waiting: true };
  let state = await readUpdateState();
  if (state.install !== 'unpacked' && !state.downloaded) state = await checkForUpdates({ force: true });
  if (state.downloaded && AdmiraUpdate.isNewer(state.ready, chrome.runtime.getManifest().version)) {
    setTimeout(() => maybeApplyUpdate({ now: true }).catch(() => {}), 150);
    return { reloading: true };
  }
  // Chrome todavía no la ofrece (revisión en curso, red, copia descomprimida): se abre la ficha de la Web Store.
  await chrome.tabs.create({ url: AdmiraUpdate.STORE_URL, active: true });
  return { openedStore: true };
}

chrome.runtime.onUpdateAvailable.addListener(details => {
  writeUpdateState({ ready: details?.version || '', downloaded: true })
    .then(() => maybeApplyUpdate())
    .catch(() => {});
});

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'admira-sidepanel' || port.sender?.url?.split('#')[0].split('?')[0] !== PANEL_URL) return;
  panelPorts.add(port);
  port.onMessage.addListener(message => {
    if (typeof message?.importing !== 'boolean') return;
    if (message.importing) busyPorts.add(port); else busyPorts.delete(port);
    if (!isImportBusy()) maybeApplyUpdate().catch(() => {});
  });
  port.onDisconnect.addListener(() => {
    panelPorts.delete(port);
    busyPorts.delete(port);
    maybeApplyUpdate().catch(() => {});
  });
});

chrome.alarms?.onAlarm.addListener(alarm => {
  if (alarm.name === UPDATE_ALARM) checkForUpdates({ force: true }).catch(() => {});
});

scheduleUpdateChecks();
checkForUpdates().catch(() => {});
Promise.resolve(globalThis.AdmiraI18n?.ready).then(refreshChromeLanguage).catch(() => {});
globalThis.AdmiraI18n?.subscribe?.(refreshChromeLanguage);
