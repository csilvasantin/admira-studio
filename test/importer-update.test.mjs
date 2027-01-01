import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

const root = resolve('extensions/admira-studio-importer');
const read = name => readFileSync(resolve(root, name), 'utf8');
const loadUpdate = () => { const sandbox = {}; sandbox.globalThis = sandbox; vm.runInNewContext(read('update-check.js'), sandbox); return sandbox.AdmiraUpdate; };

test('versiones: se comparan número a número (1.0.12 > 1.0.9)', () => {
  const u = loadUpdate();
  assert.equal(u.compare('1.0.12', '1.0.9'), 1);
  assert.equal(u.compare('1.0.9', '1.0.12'), -1);
  assert.equal(u.compare('1.0.13', '1.0.13'), 0);
  assert.equal(u.compare('1.1', '1.0.99'), 1);
  assert.ok(Number.isNaN(u.compare('beta', '1.0.0')));
  assert.equal(u.newest('1.0.9', '1.0.12', '', null), '1.0.12');
});

test('aviso: Web Store, lista para aplicar y copia descomprimida', () => {
  const u = loadUpdate();
  assert.equal(u.notice({ latest: '1.0.13', install: 'store' }, '1.0.13'), null);
  assert.equal(u.notice({ latest: '1.0.9', install: 'store' }, '1.0.13'), null);
  const available = u.notice({ latest: '1.0.14', install: 'store' }, '1.0.13');
  assert.equal(available.title, 'Nueva versión 1.0.14 disponible');
  assert.equal(available.action, 'Actualizar');
  assert.equal(u.notice({ ready: '1.0.14', downloaded: true, install: 'store' }, '1.0.13').kind, 'ready');
  const unpacked = u.notice({ latest: '1.0.14', install: 'unpacked' }, '1.0.13');
  assert.equal(unpacked.kind, 'unpacked');
  assert.match(unpacked.detail, /Web Store/);
  assert.equal(u.installKind({ update_url: 'https://clients2.google.com/service/update2/crx' }, { installType: 'normal' }), 'store');
  assert.equal(u.installKind({}, { installType: 'development' }), 'unpacked');
  assert.equal(u.installKind({}, null), 'unpacked');
  assert.equal(u.STORE_URL, 'https://chromewebstore.google.com/detail/admirastudioimporter/empmdckpifcmhnlalcmkpceanaehedhl');
});

test('manifest 1.0.24: alarms, sin permisos de host nuevos y el panel carga update-check.js', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.version, '1.0.24');
  assert.ok(manifest.permissions.includes('alarms'));
  assert.ok(!manifest.permissions.includes('management'));
  assert.ok(manifest.host_permissions.every(h => h === 'https://admira.studio/*' || /youtu/.test(h)));
  assert.match(read('sidepanel.html'), /<script src="update-check.js"><\/script>\s*<script src="clip-marks.js"><\/script>\s*<script src="tag-manager.js"><\/script>\s*<script src="sidepanel.js">/);
  assert.match(read('sidepanel.html'), /id="updateBanner"[^>]*hidden/);
  assert.match(read('sidepanel.js'), /getManifest\(\)/);
  const release = JSON.parse(readFileSync(resolve(root, 'release.json'), 'utf8'));
  assert.ok(loadUpdate().parse(release.version));
});

function backgroundHarness({ updateCheck = { status: 'no_update' }, release = '1.0.13', install = 'normal' } = {}) {
  const events = {}; const on = name => ({ addListener: fn => { (events[name] ||= []).push(fn); } });
  const store = {}; const calls = { reload: 0, tabs: [], badge: [] };
  const chrome = {
    runtime: {
      id: 'empmdckpifcmhnlalcmkpceanaehedhl',
      getURL: p => `chrome-extension://empmdckpifcmhnlalcmkpceanaehedhl/${p}`,
      getManifest: () => ({ version: '1.0.13', update_url: 'https://clients2.google.com/service/update2/crx' }),
      requestUpdateCheck: async () => updateCheck,
      reload: () => { calls.reload++; },
      onInstalled: on('installed'), onStartup: on('startup'), onMessage: on('message'), onUpdateAvailable: on('updateAvailable'), onConnect: on('connect'),
    },
    management: { getSelf: async () => ({ installType: install }) },
    storage: { local: { get: async key => ({ [key]: store[key] }), set: async value => Object.assign(store, value) }, session: { set: async () => {} } },
    alarms: { get: async () => null, create: () => {}, onAlarm: on('alarm') },
    action: { setBadgeText: async v => { calls.badge.push(v.text); }, setBadgeBackgroundColor: async () => {}, setTitle: async () => {} },
    tabs: { create: async v => { calls.tabs.push(v.url); } },
    sidePanel: { setPanelBehavior: async () => {} },
    contextMenus: { removeAll() {}, create() {}, onClicked: on('menu') },
    commands: { onCommand: on('command') },
    declarativeNetRequest: { updateSessionRules: async () => {} },
  };
  const fetch = async () => ({ ok: true, json: async () => ({ version: release }) });
  const sandbox = { chrome, fetch, AbortSignal, setTimeout: fn => fn(), console, URL };
  sandbox.globalThis = sandbox;
  sandbox.importScripts = (...names) => names.forEach(n => vm.runInContext(read(n), sandbox));
  vm.createContext(sandbox);
  vm.runInContext(read('background.js'), sandbox);
  const panelPort = () => {
    const listeners = { disconnect: [], message: [] };
    const port = { name: 'admira-sidepanel', sender: { url: chrome.runtime.getURL('sidepanel.html') },
      onDisconnect: { addListener: fn => listeners.disconnect.push(fn) }, onMessage: { addListener: fn => listeners.message.push(fn) } };
    events.connect.forEach(fn => fn(port));
    return { send: m => listeners.message.forEach(fn => fn(m)), close: () => listeners.disconnect.forEach(fn => fn()) };
  };
  const message = m => new Promise(res => events.message.some(fn => fn(m, { url: chrome.runtime.getURL('sidepanel.html') }, res)));
  return { events, store, calls, panelPort, message };
}
const tick = () => new Promise(r => setImmediate(r));

test('background: aplica la actualización descargada solo con el panel cerrado y sin importar', async () => {
  const h = backgroundHarness();
  await tick();
  const panel = h.panelPort();
  h.events.updateAvailable[0]({ version: '1.0.14' });
  await tick(); await tick();
  assert.equal(h.calls.reload, 0, 'con el panel abierto no se recarga');
  assert.equal(h.calls.badge.at(-1), '↑');
  const other = h.panelPort();
  other.send({ importing: true });
  panel.close();
  await tick(); await tick();
  assert.equal(h.calls.reload, 0, 'otro panel sigue importando: no se recarga');
  other.send({ importing: false });
  other.close();
  await tick(); await tick();
  assert.equal(h.calls.reload, 1, 'al cerrar el panel se aplica');
});

test('background: «Actualizar» abre la Web Store si Chrome aún no la ofrece', async () => {
  const h = backgroundHarness({ release: '1.0.14' });
  await tick(); await tick();
  const state = await h.message({ type: 'GET_UPDATE_STATE', force: true });
  assert.equal(state.state.latest, '1.0.14');
  const result = await h.message({ type: 'APPLY_UPDATE' });
  assert.equal(result.openedStore, true);
  assert.deepEqual(h.calls.tabs, ['https://chromewebstore.google.com/detail/admirastudioimporter/empmdckpifcmhnlalcmkpceanaehedhl']);
  assert.equal(h.calls.reload, 0);
});

test('background: requestUpdateCheck con update_available queda pendiente hasta la descarga', async () => {
  const h = backgroundHarness({ updateCheck: { status: 'update_available', version: '1.0.14' } });
  await tick(); await tick();
  const { state } = await h.message({ type: 'GET_UPDATE_STATE', force: true });
  assert.equal(state.ready, '1.0.14');
  assert.equal(state.install, 'store');
  assert.equal(h.calls.reload, 0);
});
