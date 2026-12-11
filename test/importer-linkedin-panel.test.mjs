// Importador 1.0.18 (11-dic-2026): LinkedIn y otros enlaces públicos también se importan dentro del panel.
// Stock redirige esos traspasos a /importar-enlace/; panel-frame.js tiene que avisar al panel desde allí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const dir = new URL('../extensions/admira-studio-importer/', import.meta.url);
const read = f => readFileSync(new URL(f, dir), 'utf8');
const LINKEDIN = 'https://lnkd.in/p/eqpqQq-J';
const host = 'https://extension.invalid';

function simulate({ path = '/importar-enlace/', embedded = true, search } = {}) {
  search ??= '?' + new URLSearchParams({ importSource: 'chrome', importUrl: LINKEDIN, importFormat: 'auto', importAutostart: '1', importPanel: '1' });
  const messages = [], observers = [], events = {};
  const element = id => ({ id, hidden: true, href: '' });
  const elements = { 'stock-result': element('stock-result'), 'retry-delivery': element('retry-delivery') };
  const parent = { postMessage: (message, origin) => messages.push({ ...message, origin }) };
  class MutationObserver {
    constructor(callback) { this.callback = callback; this.active = true; observers.push(this); }
    observe() {}
    disconnect() { this.active = false; }
  }
  const document = {
    addEventListener: (name, fn) => { events[name] = fn; },
    getElementById: id => elements[id] || null,
    createElement: () => ({}), head: { append() {} },
  };
  const location = { pathname: path, search, href: 'https://admira.studio' + path + search, ancestorOrigins: [embedded ? host : 'https://other.invalid'] };
  vm.runInNewContext(read('panel-frame.js'), {
    URL, URLSearchParams, window: { parent }, parent, document, location, MutationObserver,
    chrome: { runtime: { getURL: () => host + '/' } },
  });
  events.DOMContentLoaded?.();
  const mutate = () => { for (const o of observers) if (o.active) o.callback(); };
  return { messages, elements, mutate };
}

test('LinkedIn en el panel: avisa de que está listo y, al guardarse, abre la ficha en Stock', () => {
  const { messages, elements, mutate } = simulate();
  assert.deepEqual(messages.map(m => m.type), ['IMPORT_PANEL_READY']);
  assert.ok(messages.every(m => m.origin === host), 'solo habla con la extensión');
  mutate();
  assert.equal(messages.length, 1, 'mientras no hay resultado, no termina');
  Object.assign(elements['stock-result'], { hidden: false, href: 'https://admira.studio/stock.html?type=video&highlight=4321' });
  mutate();
  assert.deepEqual(messages.map(m => m.type), ['IMPORT_PANEL_READY', 'IMPORT_PANEL_COMPLETE', 'IMPORT_PANEL_RESULT']);
  assert.equal(messages[2].highlight, '4321');
  mutate();
  assert.equal(messages.length, 3, 'avisa una sola vez');
});

test('con envío a pantalla pendiente espera al reintento antes de cerrar', () => {
  const { messages, elements, mutate } = simulate();
  Object.assign(elements['stock-result'], { hidden: false, href: 'https://admira.studio/stock.html?type=image&highlight=77' });
  elements['retry-delivery'].hidden = false;
  mutate();
  assert.deepEqual(messages.map(m => m.type), ['IMPORT_PANEL_READY']);
  elements['retry-delivery'].hidden = true;
  mutate();
  assert.equal(messages.at(-1).type, 'IMPORT_PANEL_RESULT');
  assert.equal(messages.at(-1).highlight, '77');
});

test('fuera del panel, /importar-enlace/ funciona sola y no envía nada', () => {
  assert.deepEqual(simulate({ embedded: false }).messages, []);
});

test('el diálogo de YouTube en Stock sigue por su camino', () => {
  const { messages } = simulate({ path: '/stock.html', search: '?' + new URLSearchParams({ importSource: 'chrome', importUrl: 'https://www.youtube.com/watch?v=9bFHsd3o1w0', importPanel: '1' }) });
  // Sin #importModal en este simulacro no hay READY: lo importante es que no usa el camino de /importar-enlace/.
  assert.deepEqual(messages, []);
});

test('manifest: panel-frame.js también entra en /importar-enlace/ sin permisos de host nuevos', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const entry = manifest.content_scripts.find(c => c.matches.some(m => m.includes('/importar-enlace/')));
  assert.ok(entry, 'falta el content script de /importar-enlace/');
  assert.deepEqual(entry.js, ['panel-frame.js']);
  assert.equal(entry.all_frames, true);
  assert.equal(entry.run_at, 'document_start');
  assert.deepEqual(entry.matches, ['https://admira.studio/importar-enlace/*', 'https://www.admira.studio/importar-enlace/*']);
  assert.ok(manifest.host_permissions.every(h => h === 'https://admira.studio/*' || /youtu/.test(h)));
  assert.ok(!manifest.host_permissions.some(h => /linkedin|lnkd/.test(h)), 'LinkedIn lo lee Admira Studio, no la extensión');
});

test('un enlace de LinkedIn sale como importación automática y Stock lo manda a /importar-enlace/', () => {
  const context = vm.createContext({ URL, URLSearchParams });
  vm.runInContext(read('media-link.js'), context);
  vm.runInContext(read('shared.js'), context);
  const target = new URL(context.AdmiraImporter.handoffUrl({ url: LINKEDIN, format: 'video', projectId: '', tags: 'linkedin' }));
  assert.equal(target.searchParams.get('importUrl'), LINKEDIN);
  assert.equal(target.searchParams.get('importFormat'), 'auto');
  const middleware = readFileSync(new URL('../functions/_middleware.js', import.meta.url), 'utf8');
  assert.match(middleware, /importFormat'\) === 'auto'[\s\S]{0,200}\/importar-enlace\/'\+url\.search/);
});

// ── Adaptación básica (Carlos, 11-dic-2026): siempre las dos versiones, horizontal y vertical ──────────
function importer() {
  const context = vm.createContext({ URL, URLSearchParams });
  vm.runInContext(read('media-link.js'), context);
  vm.runInContext(read('shared.js'), context);
  return context.AdmiraImporter;
}

test('formato por defecto: vertical y horizontal en cuanto hay contenido', () => {
  const I = importer();
  assert.equal(I.suggestedFormat({ url: LINKEDIN }), 'both');
  assert.equal(I.suggestedFormat({ url: 'https://www.youtube.com/watch?v=9bFHsd3o1w0', width: 1920, height: 1080 }), 'both');
  assert.equal(I.suggestedFormat(null), 'original');
});

test('LinkedIn lleva la petición de formato a Stock (adaptar-ambos, original o formato del proyecto)', () => {
  const I = importer();
  const tags = data => new URL(I.handoffUrl({ url: LINKEDIN, format: 'auto', projectId: '', ...data })).searchParams.get('importTags') || '';
  assert.match(tags({ targetFormat: 'both' }), /(^|, )adaptar-ambos(,|$)/);
  assert.match(tags({ targetFormat: 'both' }), /(^|, )capsula(,|$)/);
  assert.match(tags({ targetFormat: 'original' }), /(^|, )formato-original(,|$)/);
  assert.doesNotMatch(tags({ targetFormat: 'both', subtitleLanguage: 'es' }), /subtitulos/, 'los enlaces no piden subtítulos');
  const custom = new URL(I.handoffUrl({ url: LINKEDIN, format: 'auto', projectId: 'pa', formatProject: 'pa', targetFormat: 'layout:hall' }));
  assert.equal(custom.searchParams.get('importCustomFormat'), 'layout:hall');
  assert.equal(custom.searchParams.get('importProject'), 'pa');
});

async function linkedinPanel(savedFormat = 'video') {
  const elements = new Map();
  const listeners = new Map();
  const element = id => ({ id, value: '', checked: false, hidden: false, disabled: false, textContent: '', className: '', options: [], attributes: {},
    setAttribute(k, v) { this.attributes[k] = String(v); }, replaceChildren(...items) { this.options = items; }, append(...items) { this.options.push(...items); },
    querySelectorAll() { return []; }, focus() {},
    addEventListener(name, fn) { const key = id + ':' + name; listeners.set(key, [...(listeners.get(key) || []), fn]); } });
  const select = id => {
    const el = element(id); let index = -1;
    Object.defineProperty(el, 'value', { get: () => el.options[index]?.value ?? '', set: v => { index = el.options.findIndex(o => o.value === v && !o.disabled); } });
    Object.defineProperty(el, 'selectedIndex', { get: () => index, set: i => { index = i; } });
    el.replaceChildren = (...items) => { el.options = items; index = items.length ? 0 : -1; };
    return el;
  };
  const get = id => { if (!elements.has(id)) elements.set(id, ['importProject', 'targetFormat', 'subtitleLanguage', 'priority', 'fanShortcut'].includes(id) ? select(id) : element(id)); return elements.get(id); };
  const Option = function Option(text, value) { this.textContent = text; this.value = value; };
  get('targetFormat').replaceChildren(...['original', 'vertical', 'horizontal', 'both', 'all'].map(v => new Option(v, v)));
  get('subtitleLanguage').replaceChildren(...['none', 'es', 'en'].map(v => new Option(v, v)));
  get('priority').replaceChildren(new Option('2', '2'));
  const radios = ['video', 'audio'].map(value => Object.assign(element(value), { value }));
  const sent = [];
  const chrome = {
    runtime: { getManifest: () => ({ version: '1.0.18' }), onMessage: { addListener() {} },
      sendMessage: async m => { if (m.type === 'GET_PROJECT_SESSION') return { ok: true, authenticated: true, account: 'a', allProjects: true, projects: [] }; sent.push(m); return { ok: false, error: 'prueba' }; } },
    storage: { onChanged: { addListener() {} }, sync: { get: async () => ({ format: savedFormat, autostart: true }), set: async () => {} },
      session: { get: async () => ({}), remove: async () => {} }, local: { get: async () => ({}) } },
    tabs: { query: async () => [{ id: 9, url: 'https://www.linkedin.com/feed/' }], sendMessage: async () => { throw new Error('sin script'); },
      onActivated: { addListener() {} }, onUpdated: { addListener() {} } },
  };
  const document = { getElementById: get, querySelector: () => null, createElement: () => element('x'),
    querySelectorAll: s => s.includes('name="format"') ? (s.includes(':checked') ? radios.filter(r => r.checked) : radios) : [] };
  const ctx = vm.createContext({ document, chrome, Option, URL, URLSearchParams, AbortController, AbortSignal,
    window: { addEventListener() {} }, fetch: async () => { throw new Error('sin red'); }, setTimeout: () => 0, clearTimeout() {},
    AdmiraProjectFormats: { label: p => p.name } });
  vm.runInContext(read('media-link.js'), ctx);
  vm.runInContext(read('shared.js'), ctx);
  vm.runInContext(read('sidepanel.js'), ctx);
  const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
  await settle();
  const fire = async (id, name) => { for (const fn of listeners.get(id + ':' + name) || []) await fn({ preventDefault() {} }); await settle(); };
  get('youtubeQuery').value = LINKEDIN;
  await fire('youtubeSearch', 'submit');
  return { get, fire, sent };
}

test('panel con un enlace de LinkedIn: FORMATOS visible en «vertical y horizontal» y se envía al importar', async () => {
  const { get, fire, sent } = await linkedinPanel();
  assert.equal(get('importForm').hidden, false);
  assert.equal(get('mediaKind').hidden, true, 'vídeo/audio es solo de YouTube');
  assert.equal(get('subtitleField').hidden, true, 'subtítulos son solo de YouTube');
  assert.equal(get('autoFormat').hidden, false);
  assert.equal(get('targetFormat').value, 'both');
  assert.equal(get('targetFormat').disabled, false);
  assert.match(get('formatHelp').textContent, /fondo difuminado/);
  await fire('importForm', 'submit');
  const open = sent.find(m => m.type === 'OPEN_IMPORT');
  assert.ok(open, get('status').textContent);
  assert.equal(open.data.format, 'auto');
  assert.equal(open.data.targetFormat, 'both');
  assert.equal(open.data.subtitleLanguage, '');
});

test('la preferencia «solo audio» de YouTube no bloquea el formato de un enlace', async () => {
  const { get } = await linkedinPanel('audio');
  assert.equal(get('targetFormat').disabled, false);
  assert.equal(get('targetFormat').value, 'both');
});
