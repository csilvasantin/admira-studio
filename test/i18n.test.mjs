import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../extensions/admira-studio-importer/i18n.js', import.meta.url), 'utf8');

function element(tagName, attrs = {}, children = []) {
  const attributes = new Map(Object.entries(attrs));
  const node = { nodeType: 1, tagName: tagName.toUpperCase(), childNodes: children,
    hasAttribute: name => attributes.has(name), getAttribute: name => attributes.has(name) ? attributes.get(name) : null,
    setAttribute: (name, value) => attributes.set(name, value) };
  for (const child of children) child.parentElement = node;
  return node;
}
const text = value => ({ nodeType: 3, nodeValue: value });
async function load({ saved, document } = {}) {
  const writes = [], observers = [], events = [];
  const sandbox = { document,
    chrome: { storage: { local: { get: async () => ({ interfaceLanguage: saved }), set: async value => writes.push(value) },
      onChanged: { addListener: fn => events.push(fn) } } },
    MutationObserver: class { constructor(fn) { this.callback = fn; observers.push(this); } observe(target) { this.target = target; } disconnect() { this.disconnected = true; } },
  };
  vm.runInNewContext(source, sandbox);
  await sandbox.AdmiraI18n.ready;
  return { api: sandbox.AdmiraI18n, writes, observers, events };
}

test('defaults to Spanish, persists English, and restores the chosen language on the next launch', async () => {
  const { api, writes } = await load();
  assert.equal(api.getLanguage(), 'es');
  assert.equal(api.t('Buscar'), 'Buscar');
  await api.setLanguage('en');
  assert.equal(api.getLanguage(), 'en');
  assert.equal(api.t('Buscar'), 'Search');
  assert.equal(writes.at(-1).interfaceLanguage, 'en');
  const restored = await load({ saved: writes.at(-1).interfaceLanguage });
  assert.equal(restored.api.getLanguage(), 'en');
  await assert.rejects(api.setLanguage('fr'), /es or en/);
});

test('a late initial storage snapshot cannot replace a newer explicit language choice', async () => {
  let resolveRead;
  const pendingRead = new Promise(resolve => { resolveRead = resolve; });
  const writes = [];
  const sandbox = { chrome: { storage: {
    local: { get: () => pendingRead, set: async value => writes.push(value) },
    onChanged: { addListener() {} },
  } } };
  vm.runInNewContext(source, sandbox);
  const api = sandbox.AdmiraI18n;
  await api.setLanguage('en');
  resolveRead({ interfaceLanguage: 'es' });
  assert.equal(await api.ready, 'en');
  assert.equal(api.getLanguage(), 'en');
  assert.equal(writes.at(-1).interfaceLanguage, 'en');
});

test('a newer storage event supersedes the pending snapshot even when it matches the default language', async () => {
  let resolveRead, onChange;
  const pendingRead = new Promise(resolve => { resolveRead = resolve; });
  const sandbox = { chrome: { storage: {
    local: { get: () => pendingRead, set: async () => {} },
    onChanged: { addListener(fn) { onChange = fn; } },
  } } };
  vm.runInNewContext(source, sandbox);
  const api = sandbox.AdmiraI18n;
  onChange({ interfaceLanguage: { newValue: 'es' } }, 'local');
  resolveRead({ interfaceLanguage: 'en' });
  assert.equal(await api.ready, 'es');
  assert.equal(api.getLanguage(), 'es');
});

test('known concrete dynamic messages and template interpolation translate without changing their values', async () => {
  const { api } = await load({ saved: 'en' });
  assert.equal(api.t('Etiqueta automática: #{tag}', { tag: 'cliente-ejemplo' }), 'Automatic tag: #cliente-ejemplo');
  assert.equal(api.t('Etiqueta automática: #cliente-ejemplo'), 'Automatic tag: #cliente-ejemplo');
  assert.equal(api.t('Ventilador 3 al momento (superdirecto)'), 'Fan 3 immediately (exclusive)');
  assert.equal(api.t('Todos los formatos de MyBlu (29)'), 'All formats for MyBlu (29)');
  assert.equal(api.t('Original cuadrado · 1080 × 1080'), 'Original square · 1080 × 1080');
  assert.equal(api.t('No se pudo abrir: No se pudo comprobar la sesión.'), 'Could not open: Could not verify the session.');
  assert.equal(api.t('Un título de vídeo sin traducir'), 'Un título de vídeo sin traducir');
});

test('switches visible text and attributes in place while preserving controls, media and tags', async () => {
  const action = text('  Listo para importar.\n');
  const status = element('p', {}, [action]);
  const input = element('input', { placeholder: 'Añade o edita etiquetas', 'aria-label': 'Proyecto de destino' });
  input.value = '#cliente, #ventilador3';
  const comment = element('textarea', { placeholder: 'Título o notas para encontrarlo en Stock' }, [text('Buscar')]);
  comment.value = 'Buscar';
  const option = element('option', {}, [text('Todos los proyectos')]); option.value = 'all-projects';
  const select = element('select', {}, [option]); select.value = 'all-projects';
  const title = text('Buscar');
  const media = element('h1', { translate: 'no' }, [title]);
  const body = element('body', { 'data-admira-importer-panel': '' }, [status, input, comment, select, media]);
  const document = { body, documentElement: {}, readyState: 'complete' };
  const { api, observers } = await load({ document });
  assert.equal(observers.length, 1);
  await api.setLanguage('en');
  assert.equal(action.nodeValue, '  Ready to import.\n');
  assert.equal(input.getAttribute('placeholder'), 'Add or edit tags');
  assert.equal(input.getAttribute('aria-label'), 'Destination project');
  assert.equal(input.value, '#cliente, #ventilador3');
  assert.equal(comment.getAttribute('placeholder'), 'Title or notes to find it in Stock');
  assert.equal(comment.value, 'Buscar');
  assert.equal(comment.childNodes[0].nodeValue, 'Buscar');
  assert.equal(select.value, 'all-projects');
  assert.equal(title.nodeValue, 'Buscar', 'user video titles are not translated');
  assert.equal(document.documentElement.lang, 'en');
  action.nodeValue = 'Preparando la importación…';
  observers[0].callback();
  assert.equal(action.nodeValue, 'Preparing the import…');
  await api.setLanguage('es');
  assert.equal(action.nodeValue, 'Preparando la importación…');
  assert.equal(input.getAttribute('placeholder'), 'Añade o edita etiquetas');
  assert.equal(select.value, 'all-projects');
});

test('does not automatically translate a host page; explicit roots are scoped and can be disconnected', async () => {
  const outside = text('Buscar');
  const inside = text('Buscar');
  const form = element('form', {}, [inside]);
  const body = element('body', {}, [outside, form]);
  const document = { body, documentElement: { lang: 'original' }, readyState: 'complete' };
  const { api, observers } = await load({ saved: 'en', document });
  assert.equal(observers.length, 0, 'loading in YouTube never starts a document observer');
  assert.equal(outside.nodeValue, 'Buscar');
  const disconnect = api.observe(form);
  assert.equal(inside.nodeValue, 'Search');
  assert.equal(outside.nodeValue, 'Buscar');
  assert.equal(document.documentElement.lang, 'original');
  disconnect();
  assert.equal(observers[0].disconnected, true);
});

test('registered shared messages translate dynamic DOM and follow external preference changes', async () => {
  const label = text('Nueva versión 1.0.18 disponible');
  const root = element('p', {}, [label]);
  const { api, events } = await load();
  api.register({ 'Nueva versión {version} disponible': 'New version {version} available' });
  api.observe(root);
  const notifications = [];
  const unsubscribe = api.subscribe(value => notifications.push(value));
  events[0]({ interfaceLanguage: { newValue: 'en' } }, 'local');
  assert.equal(label.nodeValue, 'New version 1.0.18 available');
  assert.equal(notifications.at(-1), 'en');
  events[0]({ interfaceLanguage: { newValue: 'es' } }, 'local');
  assert.equal(label.nodeValue, 'Nueva versión 1.0.18 disponible');
  unsubscribe();
});

test('marked multiline UI statuses translate while code, reasons, URLs and arbitrary payloads stay scoped', async () => {
  const { api } = await load({ saved: 'en' });
  api.register({ 'Error: {reason}': 'Error: {reason}' });
  const statusText = text('Preparando la importación…\nhttps://example.test/Buscar\nError: No se pudo comprobar la sesión.');
  const status = element('pre', { 'data-i18n-ui': '' }, [statusText]);
  const codeText = text('Buscar'), code = element('pre', {}, [codeText]);
  api.translate(element('div', {}, [status, code]));
  assert.equal(statusText.nodeValue, 'Preparing the import…\nhttps://example.test/Buscar\nError: Could not verify the session.');
  assert.equal(codeText.nodeValue, 'Buscar');
  await api.setLanguage('es');
  api.translate(status);
  assert.equal(statusText.nodeValue, 'Preparando la importación…\nhttps://example.test/Buscar\nError: No se pudo comprobar la sesión.');
});

test('every English dictionary entry is present and preserves all interpolation placeholders', async () => {
  const { api } = await load();
  const placeholders = value => [...value.matchAll(/\{([A-Za-z]\w*)\}/g)].map(match => match[1]).sort();
  assert.ok(Object.keys(api.messages).length > 90);
  for (const [es, en] of Object.entries(api.messages)) {
    assert.ok(en.trim(), 'English translation missing: ' + es);
    assert.deepEqual(placeholders(en), placeholders(es), es);
  }
});
