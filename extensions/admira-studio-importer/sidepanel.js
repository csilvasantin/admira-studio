/* global AdmiraImporter */
'use strict';

const ui = {
  search: document.getElementById('youtubeSearch'),
  query: document.getElementById('youtubeQuery'),
  searchStatus: document.getElementById('youtubeSearchStatus'),
  results: document.getElementById('youtubeResults'),
  videoSource: document.getElementById('videoSource'),
  form: document.getElementById('importForm'),
  thumbnail: document.getElementById('thumbnail'),
  poster: document.getElementById('videoPoster'),
  playPreview: document.getElementById('playPreview'),
  preview: document.getElementById('videoPreview'),
  previewStatus: document.getElementById('previewStatus'),
  title: document.getElementById('videoTitle'),
  channel: document.getElementById('videoChannel'),
  comment: document.getElementById('comment'),
  tags: document.getElementById('tags'),
  autostart: document.getElementById('autostart'),
  subtitleLanguage: document.getElementById('subtitleLanguage'),
  targetFormat: document.getElementById('targetFormat'),
  formatHelp: document.getElementById('formatHelp'),
  login: document.getElementById('googleLogin'),
  project: document.getElementById('importProject'),
  projectStatus: document.getElementById('projectStatus'),
  button: document.getElementById('importButton'),
  blocked: document.getElementById('importBlocked'),
  status: document.getElementById('status'),
};
const READY_STATUS = 'Listo para importar.';
// El service worker suma todos sus plazos en unos 40 s. Pasado eso, el panel deja de esperar.
const SESSION_TIMEOUT_MS = 45000;

let activeTab = null;
let context = null;
let selectedResult = null;
let lastYoutubeTabUrl = '';
let defaultComment = '';
let searchSequence = 0;
let tagsEdited = false;
let formatEdited = false;
let refreshSequence = 0;
let projectSession = null;
let projectRefreshSequence = 0;
let loginTabId = null;
let importing = false;
let projectChecking = false;
let previewSequence = 0;
const manifest = chrome.runtime.getManifest();
document.getElementById('version').textContent = `v${manifest.version_name || manifest.version}`;
const languageButton = document.getElementById('interfaceLanguage');
function renderInterfaceLanguage() {
  if (!globalThis.AdmiraI18n || !languageButton) return;
  const english = AdmiraI18n.getLanguage() === 'en';
  languageButton.textContent = english ? 'ES' : 'ENG';
  languageButton.title = english ? 'Switch interface to Spanish' : 'Cambiar la interfaz a inglés';
  languageButton.setAttribute('aria-label', languageButton.title);
  document.documentElement.lang = english ? 'en' : 'es';
  // 1.0.19: «Exportar a redes» es un enlace a la web, en el idioma del panel. Publicar ocurre allí, en una pestaña
  // normal: Google y LinkedIn no se dejan enmarcar, y así la extensión no necesita permisos nuevos.
  document.getElementById('exportSocial')?.setAttribute('href', `https://admira.studio/publicar/?lang=${english ? 'en' : 'es'}`);
}
languageButton?.addEventListener('click', () => {
  if (globalThis.AdmiraI18n) void AdmiraI18n.setLanguage(AdmiraI18n.getLanguage() === 'en' ? 'es' : 'en');
});
if (globalThis.AdmiraI18n) {
  AdmiraI18n.subscribe(renderInterfaceLanguage);
  void AdmiraI18n.ready.then(renderInterfaceLanguage);
}
ui.tags.addEventListener('input', () => { tagsEdited = true; });
ui.targetFormat.addEventListener('change', () => { formatEdited = true; updateSubtitleAvailability(); });

function selectedProject() {
  if (!projectSession?.authenticated) return null;
  const id = ui.project.value;
  if (id === '' && projectSession.allProjects) return '';
  return projectSession.projects.some(project => project.id === id) ? id : null;
}

function selectedMediaFormat() {
  const selected = [...document.querySelectorAll('input[name="format"]:checked')];
  return selected.length === 2 ? 'both' : selected[0]?.value || '';
}

// 1.0.18 (11-dic-2026): antes el botón se desactivaba en silencio y enseñaba la rueda de espera
// (cursor: wait) aunque no hubiera nada en marcha; p. ej., con la sesión de Google caducada.
// Ahora el panel dice qué falta para poder importar.
function importBlockReason() {
  if (importing) return '';
  if (!projectSession) {
    return projectChecking
      ? 'Comprobando tu sesión de Admira Studio…'
      : 'No se pudo comprobar tu sesión. Pulsa «Reintentar» arriba.';
  }
  if (!projectSession.authenticated) return 'Tu sesión de Admira Studio ha caducado: pulsa «Entrar con Google» arriba.';
  if (!projectSession.allProjects && !projectSession.projects.length) return 'Tu cuenta no tiene proyectos en Admira Studio.';
  if (selectedProject() === null) return 'Elige un proyecto arriba para importar.';
  if (AdmiraImporter.videoId(context?.url) && !selectedMediaFormat()) return 'Marca VÍDEO, AUDIO o los dos.';
  return '';
}

function updateImportAvailability() {
  const project = projectSession?.projects?.find(item => item.id === selectedProject());
  const hint = document.getElementById('projectTag');
  hint.textContent = project ? 'Etiqueta automática: #' + AdmiraImporter.projectTag(project.id, project.name) : '';
  hint.hidden = !project;
  const reason = importBlockReason();
  ui.button.disabled = importing || !!reason;
  const trimButton=document.getElementById('trimButton');
  if(trimButton){
    trimButton.disabled=ui.button.disabled;
    trimButton.hidden=!AdmiraImporter.videoId(context?.url);
  }
  ui.button.setAttribute('aria-busy', String(importing || (projectChecking && !projectSession)));
  ui.blocked.textContent = reason;
  ui.blocked.hidden = !reason;
  ui.login.setAttribute('data-attention', String(!ui.login.hidden && !ui.login.disabled));
  // «Listo para importar» no puede convivir con un botón bloqueado. Otros mensajes (errores, resultado) se respetan.
  // En inglés el traductor ya ha cambiado el texto del DOM: compara con las dos versiones.
  const ready = [READY_STATUS, globalThis.AdmiraI18n?.t?.(READY_STATUS)];
  if (reason && ready.includes(ui.status.textContent)) showStatus('', '');
  else if (!reason && !importing && context && !ui.status.textContent) showStatus(READY_STATUS, '');
}

function withTimeout(promise, ms, message) {
  let timer;
  const expired = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); });
  return Promise.race([promise, expired]).finally(() => clearTimeout(timer));
}

async function refreshProjectSession() {
  const sequence = ++projectRefreshSequence;
  projectChecking = true;
  updateImportAvailability();
  try {
    const state = await withTimeout(chrome.runtime.sendMessage({ type: 'GET_PROJECT_SESSION' }), SESSION_TIMEOUT_MS,
      'Admira Studio no responde. Pulsa «Reintentar».');
    if (sequence !== projectRefreshSequence) return;
    if (!state?.ok) throw new Error(state?.error || 'No se pudo comprobar la sesión.');
    const previous = state.account === projectSession?.account ? selectedProject() : null;
    projectSession = state;
    ui.login.hidden = state.authenticated;
    ui.login.disabled = false;
    ui.login.textContent = 'Entrar con Google';
    ui.project.hidden = !state.authenticated;
    ui.projectStatus.textContent = '';
    if (state.authenticated) {
      loginTabId = null;
      const projects = state.projects.map(p => {
        const option = new Option(AdmiraProjectFormats.label(p), p.id);
        if (!p.hasCustom) option.setAttribute('translate', 'no');
        return option;
      });
      if (state.allProjects) projects.unshift(new Option('Todos los proyectos', ''));
      else if (projects.length !== 1) {
        const placeholder = new Option(projects.length ? 'Elegir proyecto' : 'Sin proyectos', '');
        placeholder.disabled = true;
        projects.unshift(placeholder);
      }
      ui.project.replaceChildren(...projects);
      ui.project.disabled = !state.allProjects && state.projects.length === 0;
      if (previous !== null && projects.some(option => option.value === previous && !option.disabled)) ui.project.value = previous;
      else ui.project.selectedIndex = 0;
      updateProjectFormats();
    }
  } catch (error) {
    if (sequence !== projectRefreshSequence) return;
    projectSession = null;
    ui.project.hidden = true;
    ui.login.hidden = false;
    ui.login.disabled = false;
    ui.login.textContent = 'Reintentar';
    ui.projectStatus.textContent = error.message;
  } finally {
    // Solo la comprobación más reciente cierra el estado «comprobando».
    if (sequence === projectRefreshSequence) {
      projectChecking = false;
      updateImportAvailability();
    }
  }
}

function updateProjectFormats() {
  const previous=ui.targetFormat.value;
  ui.targetFormat.replaceChildren(...[['original','Conservar formato original'],['vertical','Vertical · 9:16'],['horizontal','Horizontal · 16:9'],['both','Vertical y horizontal'],['all','Todos los formatos del proyecto']].map(([v,n])=>new Option(n,v)));
  const project=projectSession?.projects.find(p=>p.id===ui.project.value);
  const allOption=[...ui.targetFormat.options].find(o=>o.value==='all');
  allOption.disabled=project?.formatsKnown===false;
  allOption.textContent=project?.hasCustom?`Todos los formatos de ${project.name} (${project.formats.length})`:'Todos · vertical y horizontal';
  if(project?.hasCustom){const group=document.createElement('optgroup');group.label='Formatos de '+project.name;
    for(const f of project.formats){const suffix=f.pattern?` · ${f.pattern} · ${f.screens.length} pantallas`:f.size?` · ${f.size.join(' × ')}`:'';const option=new Option(f.name+suffix,f.value);if(!suffix)option.setAttribute('translate','no');group.append(option);}
    ui.targetFormat.append(group);
  }
  ui.targetFormat.value=[...ui.targetFormat.options].some(o=>o.value===previous)?previous:'original';
  formatEdited=true;
  ui.projectStatus.textContent=project?.formatsKnown===false?'No se pudieron verificar los formatos custom. Vuelve a cargar los proyectos.':'';
  updateSubtitleAvailability();
}
ui.project.addEventListener('change', () => { updateProjectFormats(); updateImportAvailability(); });
ui.login.addEventListener('click', async () => {
  if (!projectSession) {
    await refreshProjectSession();
    return;
  }
  try {
    const login = await chrome.tabs.create({ url: 'https://admira.studio/auth/login?return_to=%2Fstock.html' });
    loginTabId = login.id;
  } catch {
    ui.projectStatus.textContent = 'No se pudo abrir el acceso con Google.';
  }
});

function showResults(results) {
  const items = results.map(result => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(selectedResult?.url === result.url));
    const image = document.createElement('img');
    image.src = AdmiraImporter.thumbnailUrl(result.url);
    image.alt = '';
    image.loading = 'lazy';
    const description = document.createElement('span');
    const title = document.createElement('strong');
    title.setAttribute('translate', 'no');
    title.textContent = result.title;
    const channel = document.createElement('small');
    channel.setAttribute('translate', 'no');
    channel.textContent = result.channel || (result.short ? 'Short · YouTube' : 'YouTube');
    description.append(title, channel);
    button.append(image, description);
    button.addEventListener('click', () => {
      selectedResult = result;
      for (const entry of ui.results.querySelectorAll('button')) {
        entry.setAttribute('aria-pressed', String(entry === button));
      }
      render(result);
      ui.searchStatus.textContent = 'Vídeo listo para importar.';
    });
    item.append(button);
    return item;
  });
  ui.results.replaceChildren(...items);
  ui.results.hidden = !items.length;
}

ui.search.addEventListener('submit', async event => {
  event.preventDefault();
  const sequence = ++searchSequence;
  const query = ui.query.value.trim();
  const bareYoutubeLink = /^(?:(?:www\.|m\.|music\.)?youtube\.com|youtu\.be)\//i.test(query);
  const candidate = bareYoutubeLink ? `https://${query}` : query;
  const videoUrl = AdmiraImporter.canonicalUrl(candidate) || AdmiraMediaLink.publicURL(candidate);
  showResults([]);
  if (videoUrl) {
    selectedResult = context?.url === videoUrl ? context : { url: videoUrl, short: /\/shorts\//i.test(query) };
    render(selectedResult);
    ui.searchStatus.textContent = 'Enlace listo para importar.';
    return;
  }
  if (!query) {
    ui.searchStatus.textContent = 'Busca un título en YouTube o pega un enlace público.';
    return;
  }
  if (bareYoutubeLink || /^[a-z][a-z\d+.-]*:\/\//i.test(query)) {
    ui.searchStatus.textContent = 'Introduce una URL pública HTTP o HTTPS.';
    return;
  }
  ui.searchStatus.textContent = 'Buscando en YouTube…';
  try {
    const response = await chrome.runtime.sendMessage({ type: 'SEARCH_YOUTUBE', query });
    if (sequence !== searchSequence) return;
    if (!response?.ok) throw new Error(response?.error || 'YouTube no está disponible.');
    showResults(response.results);
    ui.searchStatus.textContent = response.results.length ? 'Elige un vídeo para importarlo.' : 'No se encontraron vídeos. Prueba otra búsqueda.';
  } catch (error) {
    if (sequence === searchSequence) ui.searchStatus.textContent = error.message;
  }
});

function showStatus(message, kind) {
  ui.status.textContent = message;
  ui.status.className = `status${kind ? ` ${kind}` : ''}`;
}

function closeVideoPreview() {
  ++previewSequence;
  ui.preview.replaceChildren();
  ui.preview.hidden = ui.previewStatus.hidden = true;
  ui.poster.hidden = ui.playPreview.disabled = false;
}

ui.playPreview.addEventListener('click', async () => {
  const id = AdmiraImporter.videoId(context?.url);
  if (!id) return;
  const sequence = ++previewSequence;
  ui.playPreview.disabled = true;
  ui.previewStatus.hidden = true;
  try {
    const response = await chrome.runtime.sendMessage({ type: 'PREPARE_VIDEO_PREVIEW' });
    if (sequence !== previewSequence) return;
    if (!response?.ok) throw new Error('No se pudo cargar el reproductor. Vuelve a intentarlo.');
    const player = document.createElement('iframe');
    player.title = 'Vista previa de YouTube';
    player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    player.allowFullscreen = true;
    player.src = `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    ui.preview.replaceChildren(player);
    ui.poster.hidden = true;
    ui.preview.hidden = false;
    player.focus();
  } catch {
    if (sequence !== previewSequence) return;
    ui.previewStatus.textContent = 'No se pudo cargar el reproductor. Vuelve a intentarlo.';
    ui.previewStatus.hidden = ui.playPreview.disabled = false;
    ui.playPreview.focus();
  }
});

let previewKey = '';
let previewRequest;
function realSize(bytes) {
  return (bytes / 1e6).toLocaleString('es-ES', {maximumFractionDigits:2}) + ' MB (última importación)';
}
chrome.storage.onChanged.addListener((changes, area) => {
  const value = changes['import-size-' + previewKey]?.newValue;
  if (area === 'local' && value > 0) document.getElementById('sourceWeight').textContent = realSize(value);
});
function clock(seconds) {
  if (!(seconds > 0 && Number.isFinite(seconds))) return 'Sin datos';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(total % 60).padStart(2, '0');
}

async function showMediaDetails() {
  const id = AdmiraImporter.videoId(context?.url);
  const audio = selectedMediaFormat() === 'audio';
  const key = id ? id + (audio ? '-audio' : '-video') : '';
  const duration = document.getElementById('sourceDuration');
  const weight = document.getElementById('sourceWeight');
  if (context?.duration > 0) duration.textContent = clock(context.duration);
  if (key && previewKey === key) return;
  previewKey = key;
  previewRequest?.abort();
  const request = new AbortController();
  previewRequest = request;
  duration.textContent = clock(context?.duration);
  weight.textContent = key ? 'Consultando…' : 'Sin datos';
  if (!key) return;
  const timer = setTimeout(() => request.abort(), 65000);
  try {
    const response = await fetch('https://macstudio.tail48b61c.ts.net/admira/tube/meta', {
      method: 'POST', headers: {'Content-Type':'application/json'}, credentials: 'omit',
      body: JSON.stringify({url:context.url, importPreview:true}), signal:request.signal,
    });
    if (!response.ok) throw Error();
    const data = await response.json();
    if (request !== previewRequest) return;
    if (data.duration > 0) duration.textContent = clock(data.duration);
    weight.textContent = audio ? 'Tras convertir a MP3' : data.bytes > 0
      ? '≈ ' + (data.bytes / 1e6).toLocaleString('es-ES', {maximumFractionDigits:1}) + ' MB'
      : data.tooLarge ? 'Supera 1 GB' : 'Sin datos';
    if (!audio && data.tooLarge && data.chapterEnd) weight.textContent += ' · Hasta ' + clock(data.chapterEnd) + ' aprox.';
  } catch {
    if (request === previewRequest) { weight.textContent = 'Sin datos'; previewKey = ''; }
  } finally {
    clearTimeout(timer);
    const name = 'import-size-' + key;
    const stored = await chrome.storage.local.get(name);
    if (request === previewRequest && stored[name]) weight.textContent = realSize(stored[name]);
  }
}

let verifiedTitle = null;
async function resolveYoutubeTitle(url) {
  try {
    const endpoint = new URL('https://www.youtube.com/oembed');
    endpoint.searchParams.set('url', url);
    endpoint.searchParams.set('format', 'json');
    const response = await fetch(endpoint, { credentials: 'omit', signal: AbortSignal.timeout(6000) });
    if (!response.ok) return;
    const data = await response.json();
    if (context?.url !== url || !data.title) return;
    verifiedTitle = { url, title: data.title, channel: data.author_name || '' };
    const resolved = { ...context, ...verifiedTitle };
    if (selectedResult?.url === url) selectedResult = resolved;
    render(resolved);
  } catch { /* Private videos may have no public title. */ }
}

function render(next) {
  const previousUrl = context && context.url;
  const source = next && (AdmiraImporter.canonicalUrl(next.url) || AdmiraMediaLink.publicURL(next.url));
  if (source !== previousUrl) verifiedTitle = null;
  context = source ? {
    ...next,
    ...(verifiedTitle?.url === source ? verifiedTitle : {}),
    url: source,
    thumbnail: next.thumbnail || AdmiraImporter.thumbnailUrl(next.url),
  } : null;
  ui.form.hidden = !context;
  ui.videoSource.textContent = selectedResult ? 'VÍDEO ELEGIDO' : 'VÍDEO DETECTADO';
  if (context?.url !== previousUrl) {
    closeVideoPreview();
    ui.subtitleLanguage.value = 'none';
    ui.targetFormat.value = 'original';
    ui.tags.value = '';
    tagsEdited = false;
    formatEdited = false;
  }
  if (!context) { void showMediaDetails(); return; }
  const external = !AdmiraImporter.videoId(context.url);
  if (!external && context.url !== previousUrl) void resolveYoutubeTitle(context.url);
  // Los enlaces (LinkedIn y otras webs) eligen formato como YouTube; vídeo/audio y subtítulos son solo de YouTube.
  document.getElementById('mediaKind').hidden = external;
  document.getElementById('subtitleField').hidden = external;
  document.getElementById('autoFormat').hidden = !external;
  ui.poster.hidden = external;
  const hostname = external ? new URL(context.url).hostname : 'YouTube';
  ui.videoSource.textContent = external ? 'ENLACE ELEGIDO' : ui.videoSource.textContent;
  const title = String(context.title || '').trim();
  if (title !== defaultComment) {
    const notes = ui.comment.value.startsWith(defaultComment + '\n')
      ? ui.comment.value.slice(defaultComment.length).trim()
      : ui.comment.value === defaultComment ? '' : ui.comment.value.trim();
    defaultComment = title;
    ui.comment.value = [title, notes].filter(Boolean).join('\n').slice(0, ui.comment.maxLength);
  }
  if (context.thumbnail) ui.thumbnail.src = context.thumbnail;
  ui.title.textContent = context.title || (external ? context.url : 'Vídeo de YouTube');
  ui.channel.textContent = context.channel || hostname;
  updateSubtitleAvailability();
  if (!tagsEdited) {
    const suggested = AdmiraImporter.suggestTags(context);
    ui.tags.value = suggested.join(', ');

  }
  showStatus(importBlockReason() ? '' : READY_STATUS, '');
}

function updateSubtitleAvailability() {
  updateImportAvailability();
  void showMediaDetails();
  // La preferencia «solo audio» es de YouTube: un enlace siempre puede adaptarse.
  const audio = !!AdmiraImporter.videoId(context?.url) && selectedMediaFormat() === 'audio';
  ui.subtitleLanguage.disabled = ui.targetFormat.disabled = audio;
  if (audio) {
    ui.subtitleLanguage.value = 'none';
    ui.targetFormat.value = 'original';
    formatEdited = false;
  } else if (!formatEdited) {
    ui.targetFormat.value = AdmiraImporter.suggestedFormat(context);
  }
  if(ui.targetFormat.value==='all'){ui.formatHelp.textContent='Todos los formatos del proyecto. Los formatos custom se revisan y exportan desde Adaptador.';return;}
  if(ui.targetFormat.value==='both'){ui.formatHelp.textContent='Se guarda el original y Stock crea la otra orientación con fondo difuminado: listo para players horizontales y verticales.';return;}
  const selected=projectSession?.projects.find(p=>p.id===ui.project.value)?.formats?.find(f=>f.value===ui.targetFormat.value);
  if(selected){ui.formatHelp.textContent=selected.pattern?'De izquierda a derecha: '+selected.screens.map((s,i)=>`${i+1}: ${s.h>s.w?'vertical':'horizontal'}`).join(' · '):'Formato propio del proyecto. Se prepara para revisar en Adaptador.';return;}
  const width = Number(context?.width), height = Number(context?.height);
  ui.formatHelp.textContent = width > 0 && height > 0
    ? 'Original ' + (width > height ? 'horizontal' : width < height ? 'vertical' : 'cuadrado') + ' · ' + width + ' × ' + height
    : 'Orientación original pendiente. Puedes elegir la adaptación.';
}
document.querySelectorAll('input[name="format"]').forEach(input => input.addEventListener('change', updateSubtitleAvailability));
// Ventiladores de AdmiraNeXT05 (1-dic-2026): el atajo añade las etiquetas del destino y se avisa si va como solo audio.
const fanShortcut = document.getElementById('fanShortcut'), fanWarning = document.getElementById('fanWarning');
function updateFanWarning() {
  const format = AdmiraImporter.videoId(context?.url) ? selectedMediaFormat() : 'auto';
  fanWarning.hidden = !(AdmiraImporter.wantsFans(ui.tags.value) && format === 'audio');
}
fanShortcut.addEventListener('change', () => {
  const add = fanShortcut.value; fanShortcut.value = '';
  if (!add) return;
  const current = ui.tags.value.split(',').map(t => t.trim()).filter(Boolean)
    .filter(t => !(/^#?ventilador\d{1,2}$/i.test(t) && /ventilador/i.test(add)));
  for (const t of add.split(',').map(t => t.trim())) if (!current.some(c => c.replace(/^#/, '').toLowerCase() === t.toLowerCase())) current.push(t);
  ui.tags.value = current.join(', ');
  updateFanWarning();
});
ui.tags.addEventListener('input', updateFanWarning);
document.querySelectorAll('input[name="format"]').forEach(input => input.addEventListener('change', updateFanWarning));

async function contextFromTab(tab) {
  if (!tab || !tab.id) return null;
  const url = AdmiraImporter.canonicalUrl(tab.url);
  try {
    const result = await chrome.tabs.sendMessage(tab.id, { type: 'GET_CONTEXT' });
    if (url && AdmiraImporter.canonicalUrl(result?.url) === url) return result;
  } catch {}
  return url ? { url, thumbnail: AdmiraImporter.thumbnailUrl(url), short: /\/shorts\//.test(tab.url) } : null;
}

async function refresh() {
  const sequence = ++refreshSequence;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  let next = await contextFromTab(tab);
  if (next && !next.channel && !next.width) {
    const { currentVideo } = await chrome.storage.session.get('currentVideo');
    if (currentVideo?.url === next.url) {
      next = { ...next, title: next.title || currentVideo.title, channel: currentVideo.channel,
        duration: next.duration || currentVideo.duration, width: currentVideo.width, height: currentVideo.height };
    }
  }
  if (sequence !== refreshSequence) return;
  const tabUrl = AdmiraImporter.canonicalUrl(tab?.url);
  if (tabUrl && lastYoutubeTabUrl && tabUrl !== lastYoutubeTabUrl) {
    selectedResult = null;
    showResults([]);
  }
  if (tabUrl) lastYoutubeTabUrl = tabUrl;
  activeTab = tab || null;
  const key = 'quickSource-' + tab?.id;
  const pending = (await chrome.storage.session.get(key))[key];
  if (sequence !== refreshSequence) return;
  if (pending && !importing) {
    selectedResult = next?.url === pending ? next : { url: pending };
    ui.query.value = pending;
    await chrome.storage.session.remove(key);
    render(selectedResult);
  } else if (!selectedResult) render(next);
}

async function loadPreferences() {
  const saved = await chrome.storage.sync.get({ format: 'video', autostart: true });
  for (const input of document.querySelectorAll('input[name="format"]')) {
    input.checked = saved.format === 'both' || input.value === (saved.format === 'audio' ? 'audio' : 'video');
  }
  ui.autostart.checked = saved.autostart !== false;
  updateSubtitleAvailability();
}

const priorityInput=document.getElementById('priority'), queueInput=document.getElementById('queue');
function resetDelivery(){
  priorityInput.value='2';queueInput.checked=false;updateDelivery();
}
function updateDelivery(){
  document.getElementById('queue-option').hidden=priorityInput.value!=='2';
  document.getElementById('priority-help').textContent=priorityInput.value==='2'&&!queueInput.checked
    ? 'Sin destino, se guarda en Stock.' : 'Elige la pantalla en el panel antes de empezar.';
}
priorityInput.onchange=queueInput.onchange=updateDelivery;

async function runPanelImport(target, openerTabId) {
  const importLanguage = globalThis.AdmiraI18n?.getLanguage() || 'es';
  const view = document.getElementById('panelImport');
  const message = document.getElementById('panelImportMessage');
  const back = document.getElementById('panelImportBack');
  const frame = document.createElement('iframe');
  frame.title = 'Importación en curso';
  frame.allow='fullscreen';
  frame.allowFullscreen=true;
  const url = new URL(target);
  url.hostname = 'admira.studio';
  url.pathname = importLanguage === 'en' ? '/en/stock' : '/stock';
  url.searchParams.set('importPanel', '1');
  url.searchParams.set('importLanguage', importLanguage);
  url.searchParams.set('lang', importLanguage);
  view.showModal();
  message.textContent = 'Mantén abierto el panel hasta que termine la importación.';
  let loadTimer, resultTimer;
  let cleanup = () => {};
  try {
    const destination = await new Promise((resolve, reject) => {
      let currentVideo='';
      function editFromTab(msg,sender){
        if(sender.id!==chrome.runtime.id||sender.tab?.id!==openerTabId||sender.frameId!==0||
           msg?.type!=='ADMIRA_CLIP_EDIT'||!currentVideo||msg.videoId!==currentVideo)return;
        const edit=globalThis.AdmiraClipMarks.edit(msg.edit);
        if(edit)frame.contentWindow?.postMessage({type:'IMPORT_PANEL_EDIT',videoId:currentVideo,edit},url.origin);
      }
      chrome.runtime?.onMessage?.addListener(editFromTab);
      let saved = false;
      let settled = false;
      cleanup = () => {
        clearTimeout(loadTimer);
        clearTimeout(resultTimer);
        chrome.runtime?.onMessage?.removeListener?.(editFromTab);
        window.removeEventListener('message', receive);
        back.removeEventListener('click', cancel);
        frame.removeEventListener('error', failed);
      };
      function finish(result, error) {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) { reject(error); return; }
        resolve(result);
      }
      function resultUrl(fields = {}) {
        const result = new URL(importLanguage === 'en' ? '/en/stock' : '/stock', url.origin);
        for (const key of ['highlight', 'adapterProject', 'adapterFormat']) {
          if (typeof fields[key] === 'string' && fields[key]) result.searchParams.set(key, fields[key]);
        }
        return result.href;
      }
      function missingResult() {
        finish({ url: resultUrl({ adapterProject: url.searchParams.get('importProject'),
          adapterFormat: url.searchParams.get('importCustomFormat') }), missingCard: true });
      }
      function failed() {
        if (saved) { missingResult(); return; }
        finish(null, new Error('No se pudo cargar el formulario de importación. Comprueba tu sesión y revisa Stock antes de volver a importar; no se ha podido confirmar el resultado.'));
      }
      function cancel() {
        if (!frame.hidden && !confirm(globalThis.AdmiraI18n?.t('¿Salir de la importación en curso?') || '¿Salir de la importación en curso?')) return;
        finish(null);
      }
      function receive(event) {
        if (event.source !== frame.contentWindow || !['https://admira.studio', 'https://www.admira.studio'].includes(event.origin)) return;
        const data = event.data;
        if (data?.type === 'IMPORT_PANEL_CLIP' && Number.isInteger(openerTabId)) {
          const selection = globalThis.AdmiraClipMarks.selection(data.selection);
          currentVideo=selection?.enabled?selection.videoId:'';
          if (selection) chrome.tabs.sendMessage(openerTabId, {type:'ADMIRA_CLIP_SELECTION', selection}).catch(() => {});
        }
        if (data?.type === 'IMPORT_PANEL_READY') {
          clearTimeout(loadTimer);
          frame.hidden = false;
        }
        if (data?.type === 'IMPORT_PANEL_CLOSED') finish(null);
        if (data?.type === 'IMPORT_PANEL_COMPLETE' && !saved) {
          saved = true;
          clearTimeout(loadTimer);
          message.textContent = 'Importación guardada en Stock. Recuperando la ficha…';
          resultTimer = setTimeout(missingResult, 10000);
        }
        if (data?.type === 'IMPORT_PANEL_RESULT' && (saved || data.highlight)) {
          finish({ url: resultUrl(data), missingCard: false });
        }
      }
      window.addEventListener('message', receive);
      back.addEventListener('click', cancel);
      frame.addEventListener('error', failed);
      frame.hidden = true;
      frame.src = url.href;
      loadTimer = setTimeout(failed, 20000);
      view.append(frame);
    });
    if (destination) {
      showStatus(destination.missingCard
        ? 'Importación completada en Stock; no se pudo recuperar la ficha. Revisa Stock antes de volver a importar.'
        : 'Importación completada en Stock.', 'ok');
      try {
        await chrome.tabs.create({ url: destination.url });
      } catch {
        showStatus('Importación completada en Stock; no se pudo abrir la pestaña. Abre Stock para consultar el resultado antes de volver a importar.', 'ok');
      }
    } else showStatus('Has salido de la importación.', '');
  } finally {
    cleanup();
    if (Number.isInteger(openerTabId)) {
      const videoId = AdmiraImporter.videoId(url.searchParams.get('importUrl'));
      if (videoId) chrome.tabs.sendMessage(openerTabId, {type:'ADMIRA_CLIP_SELECTION',selection:{videoId,enabled:false}}).catch(() => {});
    }
    frame.remove();
    view.close();
  }
}
document.getElementById('panelImport').addEventListener('cancel', event => {
  event.preventDefault();
  document.getElementById('panelImportBack').click();
});

ui.form.addEventListener('submit', async event => {
  event.preventDefault();
  const projectId = selectedProject();
  if (!context || importing || projectId === null) return;
  const account = projectSession.account;
  const trim=event.submitter?.id==='trimButton';
  const format = AdmiraImporter.videoId(context.url) ? selectedMediaFormat() : 'auto';
  if (!format) return;
  const data = {
    url: context.url,
    title: context.title,
    comment: ui.comment.value.trim(),
    tags: ui.tags.value.trim(),
    format,
    projectId,
    projectName: projectSession.projects.find(project => project.id === projectId)?.name,
    priority:Number(priorityInput.value || 2),
    queue:queueInput.checked,
    autostart: !trim && ui.autostart.checked, trim,
    subtitleLanguage: ['video', 'both'].includes(format) ? ui.subtitleLanguage.value : '',
    targetFormat: ['video', 'both', 'auto'].includes(format) ? ui.targetFormat.value : '',
  };
  const openerTabId = activeTab?.id;
  const importingActiveVideo = AdmiraImporter.canonicalUrl(activeTab?.url) === context.url;
  importing = true;
  reportImporting(true);
  updateImportAvailability();
  showStatus('Preparando la importación…', '');
  try {
    // Validate before opening a tab or saving preferences. The background repeats
    // this validation when it builds the handoff.
    AdmiraImporter.tagsForImport(data);
    await chrome.storage.sync.set({ ...(format !== 'auto' ? {format} : {}), autostart: ui.autostart.checked });
    const response = await chrome.runtime.sendMessage({ type: 'OPEN_IMPORT', data, openerTabId, account });
    if (!response || !response.ok) throw new Error(response && response.error || 'No se pudo abrir Admira Studio');
    resetDelivery();
    if (openerTabId && importingActiveVideo) chrome.tabs.sendMessage(openerTabId, { type: 'IMPORT_STARTED' }).catch(() => {});
    await runPanelImport(response.target, openerTabId);
  } catch (error) {
    showStatus(`No se pudo abrir: ${String(error && error.message || error)}`, 'error');
    void refreshProjectSession();
  } finally {
    importing = false;
    reportImporting(false);
    updateImportAvailability();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session' && Object.entries(changes).some(([key, value]) => key.startsWith('quickSource-') && value.newValue)) void refresh();
});
chrome.tabs.onActivated.addListener(refresh);
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === 'VIDEO_CONTEXT_CHANGED' && sender.tab?.id === activeTab?.id) void refresh();
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (activeTab && tabId === activeTab.id && (changeInfo.url || changeInfo.status === 'complete')) refresh();
  if (tabId === loginTabId && changeInfo.status === 'complete') void refreshProjectSession();
});

window.addEventListener('focus', () => void refreshProjectSession());
void refreshProjectSession();
Promise.all([loadPreferences(), refresh()]).catch(error => showStatus(String(error && error.message || error), 'error'));

/* ---------- Aviso de actualización (1.0.13) ---------- */
const updateUi = {
  banner: document.getElementById('updateBanner'),
  title: document.getElementById('updateTitle'),
  detail: document.getElementById('updateDetail'),
  button: document.getElementById('updateButton'),
};
let panelPort = null;

function connectPanelPort() {
  if (!chrome.runtime.connect) return;
  try {
    panelPort = chrome.runtime.connect({ name: 'admira-sidepanel' });
    panelPort.onDisconnect.addListener(() => { panelPort = null; setTimeout(connectPanelPort, 1000); });
    reportImporting(importing);
  } catch { panelPort = null; }
}

function reportImporting(busy) {
  try { panelPort?.postMessage({ importing: busy }); } catch {}
}

function renderUpdateNotice(state) {
  if (!updateUi.banner || !globalThis.AdmiraUpdate) return;
  const notice = AdmiraUpdate.notice(state, manifest.version);
  updateUi.banner.hidden = !notice;
  if (!notice) return;
  updateUi.banner.dataset.kind = notice.kind;
  updateUi.title.textContent = notice.title;
  updateUi.detail.textContent = notice.detail;
  updateUi.button.textContent = notice.action;
  updateUi.button.disabled = false;
}

async function refreshUpdateNotice(force = false) {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_UPDATE_STATE', force });
    if (response?.ok) renderUpdateNotice(response.state);
  } catch {}
}

updateUi.button?.addEventListener('click', async () => {
  if (importing) { updateUi.detail.textContent = 'Termina la importación en curso y vuelve a pulsar Actualizar.'; return; }
  updateUi.button.disabled = true;
  updateUi.detail.textContent = 'Comprobando la actualización…';
  try {
    const response = await chrome.runtime.sendMessage({ type: 'APPLY_UPDATE' });
    if (!response?.ok) throw new Error(response?.error || 'No se pudo comprobar la actualización.');
    if (response.reloading) updateUi.detail.textContent = 'Actualizando… el panel se cerrará un momento.';
    else if (response.openedStore) updateUi.detail.textContent = 'Se ha abierto la Chrome Web Store: pulsa allí para actualizar o reinstalar.';
    else if (response.waiting) updateUi.detail.textContent = 'Termina la importación en curso y vuelve a pulsar Actualizar.';
  } catch (error) {
    window.open?.(globalThis.AdmiraUpdate?.STORE_URL, '_blank', 'noopener');
    updateUi.detail.textContent = String(error && error.message || error);
  } finally {
    updateUi.button.disabled = false;
  }
});

chrome.storage.onChanged?.addListener((changes, area) => {
  if (area === 'local' && changes.updateState) renderUpdateNotice(changes.updateState.newValue);
});

connectPanelPort();
void refreshUpdateNotice();
