// Importador 1.0.18 (11-dic-2026): el botón desactivado no enseña la rueda de espera y el panel dice qué falta.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const dir = new URL('../extensions/admira-studio-importer/', import.meta.url);
const read = f => fs.readFileSync(new URL(f, dir), 'utf8');
const VIDEO = 'https://www.youtube.com/watch?v=9bFHsd3o1w0';

function element(id) {
  return {
    id, value: '', checked: false, hidden: false, disabled: false, textContent: '', className: '', options: [],
    attributes: {}, listeners: {},
    setAttribute(key, value) { this.attributes[key] = String(value); },
    getAttribute(key) { return this.attributes[key]; },
    replaceChildren(...items) { this.options = items; }, append() {}, querySelectorAll() { return []; },
    addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }, focus() {},
  };
}

function select(id) {
  const el = element(id);
  let index = -1;
  Object.defineProperty(el, 'selectedIndex', { get: () => index, set: i => { index = i; } });
  Object.defineProperty(el, 'value', {
    get: () => el.options[index]?.value ?? '',
    set: v => { index = el.options.findIndex(o => o.value === v && !o.disabled); },
  });
  el.replaceChildren = (...items) => { el.options = items; index = items.length ? 0 : -1; };
  el.append = (...items) => { el.options.push(...items); };
  return el;
}

const emit = (el, name) => { for (const fn of el.listeners[name] || []) fn(); };

async function settle() {
  for (let i = 0; i < 12; i++) await new Promise(resolve => setImmediate(resolve));
}

// Carga sidepanel.js con la sesión que devuelve el service worker (o una promesa que no termina nunca).
async function panel(session, { english = false } = {}) {
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, ['importProject', 'targetFormat', 'subtitleLanguage', 'priority'].includes(id) ? select(id) : element(id));
    return elements.get(id);
  };
  get('googleLogin').disabled = true;
  get('googleLogin').textContent = 'Entrar con Google';
  get('status').textContent = 'Listo para importar.';
  const radios = ['video', 'audio'].map(value => Object.assign(element(value), { value }));
  const timers = [];
  const document = {
    getElementById: get,
    querySelectorAll: selector => selector.includes('name="format"')
      ? (selector.includes(':checked') ? radios.filter(r => r.checked) : radios) : [],
    querySelector: () => null,
    createElement: () => element('created'),
    documentElement: {},
  };
  const chrome = {
    runtime: {
      getManifest: () => ({ version: '1.0.18' }),
      onMessage: { addListener() {} },
      sendMessage: async message => {
        if (message.type === 'GET_PROJECT_SESSION') return typeof session === 'function' ? session() : session;
        return { ok: true };
      },
    },
    storage: {
      onChanged: { addListener() {} },
      sync: { get: async defaults => defaults, set: async () => {} },
      session: { get: async () => ({}), remove: async () => {} },
      local: { get: async () => ({}) },
    },
    tabs: {
      query: async () => [{ id: 7, url: VIDEO }],
      sendMessage: async () => ({ url: VIDEO, title: 'Vídeo de prueba' }),
      onActivated: { addListener() {} }, onUpdated: { addListener() {} },
    },
  };
  const context = vm.createContext({
    document, chrome, window: { addEventListener() {} }, URL, URLSearchParams, AbortController, AbortSignal,
    Option: function Option(text, value) { this.textContent = text; this.value = value; this.setAttribute = () => {}; },
    fetch: async () => { throw new Error('sin red en la prueba'); },
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: id => { if (timers[id - 1]) timers[id - 1].fn = () => {}; },
    AdmiraProjectFormats: { label: p => p.name },
    // Traductor mínimo: en inglés el DOM ya muestra «Ready to import.» en lugar de «Listo para importar.».
    ...(english ? { AdmiraI18n: { getLanguage: () => 'en', t: text => ({ 'Listo para importar.': 'Ready to import.' })[text] ?? text,
      subscribe() {}, setLanguage: async () => {}, ready: Promise.resolve() } } : {}),
  });
  vm.runInContext(read('media-link.js'), context);
  vm.runInContext(read('shared.js'), context);
  vm.runInContext(read('tag-manager.js'), context);
  vm.runInContext(read('sidepanel.js'), context);
  await settle();
  const fire = async ms => { for (const t of timers.filter(t => t.ms === ms)) t.fn(); await settle(); };
  return { get, radios, fire };
}

test('CSS: el botón desactivado no usa la rueda de espera ni sigue latiendo', () => {
  const css = read('sidepanel.css');
  const disabled = css.match(/\.import-button:disabled\s*\{[^}]*\}/)[0];
  assert.doesNotMatch(disabled, /cursor:\s*(wait|progress)/);
  assert.match(css, /\.import-button:disabled \.pulse\s*\{\s*animation:\s*none/);
  assert.match(css, /\.import-button\[aria-busy="true"\]\s*\{\s*cursor:\s*progress/);
  assert.match(read('sidepanel.html'), /id="importBlocked"/);
});

test('sesión caducada: botón bloqueado, explica que hay que entrar con Google y no dice «Listo»', async () => {
  const { get } = await panel({ ok: true, authenticated: false });
  assert.equal(get('importButton').disabled, true);
  assert.equal(get('importButton').attributes['aria-busy'], 'false');
  assert.equal(get('importBlocked').hidden, false);
  assert.match(get('importBlocked').textContent, /Entrar con Google/);
  assert.notEqual(get('status').textContent, 'Listo para importar.');
  assert.equal(get('googleLogin').attributes['data-attention'], 'true');
});

test('sesión correcta: botón activo, sin aviso y «Listo para importar»', async () => {
  const { get } = await panel({ ok: true, authenticated: true, account: 'a', allProjects: true, projects: [] });
  assert.equal(get('importButton').disabled, false);
  assert.equal(get('importBlocked').hidden, true);
  assert.equal(get('status').textContent, 'Listo para importar.');
  assert.equal(get('googleLogin').attributes['data-attention'], 'false');
});

test('varios proyectos sin elegir: pide el proyecto y se desbloquea al elegirlo', async () => {
  const projects = [{ id: 'p1', name: 'Uno', formats: [] }, { id: 'p2', name: 'Dos', formats: [] }];
  const { get } = await panel({ ok: true, authenticated: true, account: 'a', allProjects: false, projects });
  assert.equal(get('importButton').disabled, true);
  assert.match(get('importBlocked').textContent, /Elige un proyecto/);
  get('importProject').value = 'p2';
  emit(get('importProject'), 'change');
  assert.equal(get('importButton').disabled, false);
  assert.equal(get('importBlocked').hidden, true);
  assert.equal(get('status').textContent, 'Listo para importar.');
});

test('sin vídeo ni audio marcado: lo dice debajo del botón', async () => {
  const { get, radios } = await panel({ ok: true, authenticated: true, account: 'a', allProjects: true, projects: [] });
  for (const radio of radios) radio.checked = false;
  emit(radios[0], 'change');
  assert.equal(get('importButton').disabled, true);
  assert.match(get('importBlocked').textContent, /VÍDEO, AUDIO/);
});

test('comprobación de sesión colgada: rueda solo mientras comprueba y, a los 45 s, ofrece Reintentar', async () => {
  const { get, fire } = await panel(() => new Promise(() => {}));
  assert.equal(get('importButton').disabled, true);
  assert.equal(get('importButton').attributes['aria-busy'], 'true');
  assert.match(get('importBlocked').textContent, /Comprobando/);
  await fire(45000);
  assert.equal(get('importButton').attributes['aria-busy'], 'false');
  assert.match(get('importBlocked').textContent, /Reintentar/);
  assert.equal(get('googleLogin').textContent, 'Reintentar');
  assert.match(get('projectStatus').textContent, /no responde/);
});

test('en inglés: «Ready to import.» también desaparece al bloquearse el botón', async () => {
  const { get, radios } = await panel({ ok: true, authenticated: true, account: 'a', allProjects: true, projects: [] }, { english: true });
  assert.equal(get('importButton').disabled, false);
  get('status').textContent = 'Ready to import.'; // lo que deja el traductor en el DOM
  for (const radio of radios) radio.checked = false;
  emit(radios[0], 'change');
  assert.equal(get('importButton').disabled, true);
  assert.notEqual(get('status').textContent, 'Ready to import.');
});

test('los motivos de bloqueo y la ayuda de «Vertical y horizontal» tienen traducción al inglés', async () => {
  const context = vm.createContext({ console, setTimeout, clearTimeout, Promise,
    chrome: { storage: { local: { get: (k, cb) => cb ? cb({}) : Promise.resolve({}), set: async () => {} }, onChanged: { addListener() {} } } } });
  context.globalThis = context;
  vm.runInContext(read('i18n.js'), context);
  const i18n = context.AdmiraI18n;
  await i18n.ready;
  await i18n.setLanguage('en');
  const source = read('sidepanel.js');
  const reasons = [...source.slice(source.indexOf('function importBlockReason'), source.indexOf('function updateImportAvailability'))
    .matchAll(/'([^'\n]+)'/g)].map(m => m[1]).filter(text => /\s/.test(text));
  assert.ok(reasons.length >= 6, reasons.join(' | '));
  const help = source.match(/'(Se guarda el original[^']*)'/)[1];
  for (const text of [...reasons, help, 'Admira Studio no responde. Pulsa «Reintentar».']) {
    assert.notEqual(i18n.t(text), text, 'sin traducir: ' + text);
  }
});
