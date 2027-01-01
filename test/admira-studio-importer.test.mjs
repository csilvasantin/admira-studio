import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

const root = resolve('extensions/admira-studio-importer');
const read = name => readFileSync(resolve(root, name), 'utf8');

test('manifest v3: panel lateral, YouTube y permisos mínimos del flujo', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'AdmiraStudioImporter');
  assert.equal(manifest.side_panel.default_path, 'sidepanel.html');
  const youtubeScript = manifest.content_scripts.find(script => script.matches.includes('https://www.youtube.com/*'));
  assert.ok(youtubeScript, 'el script de YouTube sigue declarado');
  assert.deepEqual(youtubeScript.js, ['i18n.js', 'i18n-common.js', 'shared.js', 'clip-marks.js', 'youtube-clip.js', 'content.js']);
  assert.ok(manifest.permissions.includes('sidePanel'));
  assert.ok(manifest.permissions.includes('storage'));
  assert.ok(!manifest.permissions.includes('tabs'));
  assert.ok(manifest.host_permissions.every(host => host === 'https://admira.studio/*' || host.includes('youtube.com') || host.includes('youtu.be')));
  assert.ok(!manifest.permissions.includes('cookies'));
  assert.ok(manifest.host_permissions.includes('https://admira.studio/*'));
  for (const [declaredSize, path] of Object.entries(manifest.icons)) {
    const iconPath = resolve(root, path);
    assert.ok(existsSync(iconPath), `falta ${path}`);
    const png = readFileSync(iconPath);
    assert.equal(png.readUInt32BE(16), Number(declaredSize), `${path}: ancho incorrecto`);
    assert.equal(png.readUInt32BE(20), Number(declaredSize), `${path}: alto incorrecto`);
  }
});

test('shared: solo acepta vídeos YouTube y construye el handoff de Admira Studio', () => {
  const sandbox = { URL };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(read('shared.js'), sandbox);
  const api = sandbox.AdmiraImporter;
  assert.equal(api.videoId('https://youtu.be/dQw4w9WgXcQ?t=1'), 'dQw4w9WgXcQ');
  assert.equal(api.canonicalUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(api.canonicalUrl('https://example.com/watch?v=dQw4w9WgXcQ'), '');
  const handoff = new URL(api.handoffUrl({
    url: 'https://youtu.be/dQw4w9WgXcQ', format: 'audio', comment: 'Demo', tags: '#test', autostart: true,
  }));
  assert.equal(handoff.origin, 'https://www.admira.studio');
  assert.equal(handoff.searchParams.get('importSource'), 'chrome');
  assert.equal(handoff.searchParams.get('importUrl'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(handoff.searchParams.get('importFormat'), 'audio');
  assert.equal(handoff.searchParams.get('importAutostart'), '1');
  assert.equal(handoff.searchParams.get('importTags'), 'winamp, test');
});

test('la interfaz ofrece botón YouTube, panel y feedback accesible', () => {
  const html = read('sidepanel.html');
  const content = read('content.js');
  const background = read('background.js');
  assert.match(html, /id="importForm"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /admira-studio-importer\/privacy/);
  assert.match(html, /viewBox="0 0 28 20"/);
  assert.match(content, /IMPORTAR EN ADMIRA/);
  assert.match(content, /yt-navigate-finish/);
  assert.match(background, /chrome\.sidePanel\.open/);
  assert.match(background, /const panelOpening = chrome\.sidePanel\.open\(\{ tabId \}\);\s+const contextUpdate = rememberContext/);
  assert.doesNotMatch(background, /await rememberContext[\s\S]{0,300}chrome\.sidePanel\.open/);
  assert.match(background, /chrome\.contextMenus\.create/);
  assert.ok(existsSync(resolve(root, 'privacy.html')));
  assert.ok(existsSync(resolve(root, 'support.html')));
});

test('Admira Studio recibe el handoff, limpia la URL e inicia el importador', () => {
  const app = readFileSync('app.js', 'utf8');
  assert.match(app, /importSource/);
  assert.match(app, /importAutostart/);
  assert.match(app, /AdmiraStudioImporter/);
  assert.match(app, /history\.replaceState/);
  assert.match(app, /chromeImportButton\?\.click\(\)/);
});



test('privacidad y soporte son públicos para la ficha de Chrome Web Store', () => {
  const middleware = readFileSync('functions/_middleware.js', 'utf8');
  for (const page of ['privacy', 'privacy.html', 'support', 'support.html']) {
    assert.match(middleware, new RegExp(`/extensions/admira-studio-importer/${page.replace('.', '\\.')}`));
  }
  assert.match(middleware, /PUBLIC_EXTENSION_DOCUMENTS\.has\(url\.pathname\)/);
});

function importerApi() {
  const sandbox = {URL}; sandbox.globalThis = sandbox;
  vm.runInNewContext(read('shared.js'), sandbox);
  return sandbox.AdmiraImporter;
}

test('cápsula ES: handoff usa etiquetas existentes, sin credenciales ni permisos nuevos', () => {
  const api = importerApi();
  const url = new URL(api.handoffUrl({url: 'https://youtu.be/jNQXAC9IVRw', format: 'video', subtitleLanguage: 'es', tags: '#cliente, #Cápsula, #negocio'}));
  assert.equal(url.searchParams.get('importTags'), 'capsula, subtitulos-es, cliente, negocio');
  assert.equal(url.searchParams.get('importFormat'), 'video');
  assert.equal(url.searchParams.has('token'), false);
  assert.equal(api.tagsForImport({format: 'audio', subtitleLanguage: 'es', tags: '#cliente'}), 'winamp, cliente');
  assert.equal(api.tagsForImport({format: 'video', tags: '#cliente'}), '#cliente');
});

test('subtítulos EN, ES o ninguno combinados con los cuatro formatos respetan la selección', () => {
  const api = importerApi();
  for (const language of ['none', 'es', 'en']) for (const targetFormat of ['original', 'vertical', 'horizontal', 'both']) {
    const tags = api.tagsForImport({format:'video',subtitleLanguage:language,targetFormat,tags:'#cliente, #subtitulos-es, #adaptar-horizontal'}).split(', ');
    assert.ok(!tags.includes('sin-subtitulos'));
    if(language!=='none')assert.ok(tags.includes({es:'subtitulos-es',en:'subtitles-en'}[language]));
    assert.ok(tags.includes({original:'formato-original',vertical:'adaptar-vertical',horizontal:'adaptar-horizontal',both:'adaptar-ambos'}[targetFormat]));
    assert.ok(tags.includes('cliente'));
    if (language !== 'es') assert.ok(!tags.includes('subtitulos-es'));
    if (targetFormat !== 'horizontal') assert.ok(!tags.includes('adaptar-horizontal'));
  }
  assert.equal(api.tagsForImport({format:'audio',subtitleLanguage:'en',targetFormat:'both',tags:'#cliente'}),'winamp, cliente');
  assert.throws(()=>api.tagsForImport({subtitleLanguage:'fr'}),/idioma/);
  assert.throws(()=>api.tagsForImport({targetFormat:'square'}),/formato/);
});

test('cápsula ES: no pierde etiquetas de cliente al exceder la capacidad del Stock', () => {
  const api = importerApi();
  assert.throws(() => api.tagsForImport({subtitleLanguage: 'es', tags: Array.from({length: 47}, (_, i) => 'cliente' + i).join(',')}), /máximo (?:es )?48/);
  assert.throws(() => api.tagsForImport({subtitleLanguage: 'es', tags: Array.from({length: 31}, (_, i) => 't' + String(i).padStart(2, '0') + 'z'.repeat(77)).join(',')}), /2400 caracteres/);
  const tags = api.tagsForImport({subtitleLanguage: 'es', tags: '#cliente;#negocio\n#subtítulos-es'});
  assert.equal(tags, 'capsula, subtitulos-es, cliente, negocio');
});

test('panel: subtítulos y formato son por vídeo, se desactivan en audio y no quedan como preferencias', async () => {
  function eventTarget(fields = {}) {
    const listeners = new Map();
    return Object.assign(fields, {
      addEventListener(name, fn) {
        if (!listeners.has(name)) listeners.set(name, new Set());
        listeners.get(name).add(fn);
      },
      removeEventListener(name, fn) { listeners.get(name)?.delete(fn); },
      emit(name, event) { return Promise.all([...listeners.get(name) || []].map(fn => fn(event))); },
    });
  }
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) elements.set(id, eventTarget({
      id, value: '', textContent: '', checked: false, hidden: false, disabled: false, options: [],
      replaceChildren(...items) { this.options = items; }, append() {}, setAttribute() {}, querySelectorAll() { return []; },
      showModal() { this.open = true; }, close() { this.open = false; }, remove() {},
    }));
    return elements.get(id);
  };
  const radios = ['video', 'audio'].map(value => Object.assign(element(value), { value }));
  radios[0].checked = true;
  const selected = () => radios.find(r => r.checked);
  const saved = [], messages = [], tabs = [];
  let tab = {id: 3, url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw'};
  const events = {}, window = eventTarget();
  const api = importerApi();
  const manifest = JSON.parse(read('manifest.json'));
  const port = { onDisconnect: { addListener() {} }, postMessage() {} };
  const chrome = {
    tabs: {query: async () => [tab], sendMessage: async () => ({url: tab.url, title: 'Fixture capsule'}), create: async value => tabs.push(value),
      onActivated: {addListener(fn) {events.activate = fn;}}, onUpdated: {addListener() {}}},
    storage: {sync: {get: async defaults => defaults, set: async value => saved.push(value)},
      local: {get: async () => ({})}, session: {get: async () => ({}), remove: async () => {}}, onChanged: {addListener() {}}},
    runtime: {getManifest: () => manifest, connect: () => port, onMessage: {addListener() {}}, sendMessage: async value => {
      if (value.type === 'GET_PROJECT_SESSION') return {ok: true, authenticated: true, account: 'fixture', allProjects: true, projects: []};
      if (value.type === 'GET_UPDATE_STATE') return {ok: true, state: {}};
      assert.equal(value.type, 'OPEN_IMPORT');
      messages.push(value);
      return {ok: true, target: api.handoffUrl(value.data)};
    }},
  };
  element('panelImport').append = frame => queueMicrotask(() => {
    void window.emit('message', { source: frame.contentWindow, origin: 'https://admira.studio',
      data: {type: 'IMPORT_PANEL_RESULT', highlight: 'fixture-stock-id'} });
  });
  const document = {getElementById: element,
    createElement: tag => eventTarget({ tagName: tag, contentWindow: {}, setAttribute() {}, remove() {} }),
    querySelectorAll: selector => selector.endsWith(':checked') ? radios.filter(r => r.checked) : radios,
    querySelector(selector) {
    const value = /value="(audio|video)"/.exec(selector)?.[1];
    return value ? radios.find(r => r.value === value) : selected();
  }};
  vm.runInNewContext(read('tag-manager.js') + '\n' + read('sidepanel.js'), {
    document, chrome, window, URL, AbortController, AbortSignal, setTimeout, clearTimeout,
    fetch: async () => ({ok: true, json: async () => ({duration: 60, bytes: 1024})}),
    Option: function(text, value) { this.textContent = text; this.value = value; },
    AdmiraProjectFormats: {label: p => p.name}, AdmiraImporter: api,
  });
  await new Promise(resolve => setImmediate(resolve));
  const option = element('subtitleLanguage'); option.value = 'es';
  const target = element('targetFormat'); target.value = 'vertical';
  element('autostart').checked = true;
  await element('importForm').emit('submit', {preventDefault() {}});
  assert.ok(messages.length, element('status').textContent+' / '+element('projectStatus').textContent);
  assert.equal(messages[0].data.subtitleLanguage, 'es');
  assert.equal(messages[0].data.targetFormat, 'vertical');
  assert.equal(saved[0].subtitleLanguage, undefined);
  assert.equal(saved[0].targetFormat, undefined);
  assert.equal(saved[0].tags, undefined);
  assert.match(element('status').textContent, /Importación completada en Stock/);
  assert.equal(new URL(tabs[0].url).searchParams.get('highlight'), 'fixture-stock-id');
  const importTags = new URL(api.handoffUrl(messages[0].data)).searchParams.get('importTags').split(', ');
  assert.ok(importTags.includes('subtitulos-es'));
  assert.ok(importTags.includes('adaptar-vertical'));
  radios[0].checked = false; radios[1].checked = true; await radios[1].emit('change');
  assert.equal(option.value, 'none'); assert.equal(option.disabled, true);
  assert.equal(target.value, 'original'); assert.equal(target.disabled, true);
  radios[0].checked = true; radios[1].checked = false; await radios[0].emit('change');
  option.value = 'es';
  tab = {...tab, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'};
  // 1.0.18 (adaptación básica): un vídeo nuevo vuelve a «Vertical y horizontal», no al original.
  await events.activate(); assert.equal(option.value, 'none'); assert.equal(target.value, 'both');
  option.value = 'es';
  element('tags').value = Array.from({length: 47}, (_, i) => 'tag' + i).join(',');
  await element('importForm').emit('submit', {preventDefault() {}});
  assert.equal(messages.length, 1); assert.equal(saved.length, 1);
  assert.match(element('status').textContent, /máximo (?:es )?48/);
  assert.equal(element('importButton').disabled, false);
});
test('explicit editing bypasses automatic import without adding a negative tag',()=>{
  const api=importerApi();
  const url=new URL(api.handoffUrl({url:'https://youtu.be/fixture0001',format:'video',trim:true,autostart:true,tags:'cliente,sin-subtitulos',subtitleLanguage:'none'}));
  assert.equal(url.searchParams.get('importTrim'),'1');assert.equal(url.searchParams.get('importAutostart'),'0');
  assert.equal(url.searchParams.get('importTags'),'cliente');
});
