import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { onRequest } from '../functions/_middleware.js';

const source = readFileSync(new URL('../extensions/admira-studio-importer/panel-frame.js', import.meta.url), 'utf8');
function simulate(search, status, embedded = true, link = false) {
  const events = {}, messages = [], observers = [];
  // 1.0.18: el formulario de enlaces vigila el resultado y el reintento con un MutationObserver.
  class MutationObserver {
    constructor(callback) { this.callback = callback; this.active = true; observers.push(this); }
    observe() {}
    disconnect() { this.active = false; }
  }
  const retry = { hidden: true };
  const parent = { postMessage: message => messages.push(message) };
  const host = 'https://extension.invalid';
  const window = { parent, addEventListener: (key, fn) => { events[key] = fn; } };
  const dialog = { addEventListener: (key, fn) => { events[key] = fn; } };
  const result = { hidden: true, href: '', addEventListener: (key, fn) => { events['result-' + key] = fn; } };
  const document = {
    addEventListener: (key, fn) => { if(key==='DOMContentLoaded') fn(); else events[key]=fn; }, createElement: () => ({}), head: { append() {} }, querySelector: () => null,
    getElementById: key => ({ importModal: link ? null : dialog, 'link-form': link ? {} : null,
      'stock-result': link ? result : null, 'retry-delivery': link ? retry : null, importStatus: { textContent: status } })[key]
  };
  const context = { URL, URLSearchParams, window, parent, document, MutationObserver,
    location: { search, href: 'https://admira.studio/importar-enlace/' + search,
      origin: 'https://admira.studio', ancestorOrigins: [embedded ? host : 'https://other.invalid'] },
    chrome: { runtime: { getURL: () => host + '/' } } };
  vm.createContext(context);
  vm.runInContext(readFileSync(new URL('../extensions/admira-studio-importer/clip-marks.js', import.meta.url),'utf8'),context);
  vm.runInContext(source,context);
  const mutate = () => { for (const o of observers) if (o.active) o.callback(); };
  return { messages, events, result, retry, mutate };
}
const handoff = '?importSource=chrome&importPanel=1&importUrl=video';
test('el puente comunica las marcas numéricas, sin reenviar datos ajenos ni HTML',()=>{
  const h=simulate(handoff,'');
  h.events['admira:clip-selection']({detail:{videoId:'fixture0001',enabled:true,start:42.31,end:223.087,token:'never-forward'}});
  const message=h.messages.at(-1);
  assert.equal(message.type,'IMPORT_PANEL_CLIP');
  assert.equal(message.selection.start,42.31);
  assert.equal(message.selection.token,undefined);
  const n=h.messages.length;
  h.events['admira:clip-selection']({detail:{videoId:'<script>'}});
  assert.equal(h.messages.length,n);
});
for (const [label, status, saved] of [
  ['subida en curso', 'subiendo a Stock… 50 %', false],
  ['solo MP4 terminado', '// [1/2] ✓ Importado · ✅ en Stock', false],
  ['error recuperable', '// 1 de 2 en el Stock', false],
  ['reintento correcto', '// ✓ Importado · ✅ en Stock', true],
  ['MP4 y MP3 publicados', '// 2 de 2 en el Stock', true],
  ['MP4 y MP3 publicados en inglés', '// 2 of 2 in Stock', true],
  ['éxito individual en inglés', '// ✓ Imported · ✅ in Stock', true],
]) {
  test(label, () => {
    const {events, messages} = simulate(handoff, status);
    assert.deepEqual(messages.map(x => x.type), ['IMPORT_PANEL_READY']);
    events.pagehide();
    assert.equal(messages.some(x => x.type === 'IMPORT_PANEL_COMPLETE'), saved);
  });
}
test('el resultado conserva la ficha y los formatos custom', () => {
  const {messages} = simulate('?highlight=2236&adapterProject=pa&adapterFormat=all', '');
  assert.equal(messages[0].highlight, '2236');
  assert.equal(messages[0].adapterFormat, 'all');
});
test('Stock fuera del panel funciona por separado', () => {
  assert.deepEqual(simulate(handoff, '', false).messages, []);
});

test('los desvíos reales de enlaces y destinos cargan el puente de la extensión', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../extensions/admira-studio-importer/manifest.json', import.meta.url), 'utf8'));
  for (const options of ['importFormat=auto', 'importFormat=video&importDelivery=1']) {
    const request = new Request('https://admira.studio/stock?' + options + '&importSource=chrome&importPanel=1&importUrl=video');
    const response = await onRequest({ request });
    assert.equal(response.status, 302);
    const target = new URL(response.headers.get('location'), request.url);
    assert.equal(target.pathname, '/importar-enlace/');
    assert.ok(manifest.content_scripts.some(entry => entry.js.includes('panel-frame.js') &&
      entry.matches.some(pattern => target.href.startsWith(pattern.slice(0, -1)))), 'redirect must load panel-frame.js');
    const h = simulate(target.search, '', true, true);
    assert.deepEqual(h.messages.map(m => m.type), ['IMPORT_PANEL_READY']);
  }
});

test('el formulario de enlaces conserva el envío pendiente y abre Stock solo al elegir su ficha', () => {
  const h = simulate(handoff + '&importDelivery=1', '', true, true);
  h.result.hidden = false;
  h.result.href = 'https://admira.studio/stock.html?highlight=2236&adapterProject=pa&adapterFormat=all';
  h.retry.hidden = false;
  h.mutate();
  // Saving media alone must leave delivery errors and their retry control accessible.
  assert.deepEqual(h.messages.map(m => m.type), ['IMPORT_PANEL_READY']);
  let prevented = false;
  h.events['result-click']({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(h.messages.map(m => m.type), ['IMPORT_PANEL_READY', 'IMPORT_PANEL_RESULT']);
  assert.equal(h.messages[1].highlight, '2236');
  assert.equal(h.messages[1].adapterProject, 'pa');
  assert.equal(h.messages[1].adapterFormat, 'all');
});

test('un resultado oculto, ajeno o sin ficha no confirma una importación', () => {
  const h = simulate(handoff, '', true, true);
  const valid = 'https://admira.studio/stock.html?highlight=2236';
  for (const [hidden, href] of [[true, valid], [false, 'https://other.invalid/stock?highlight=2236'],
    [false, 'https://admira.studio/stock'], [false, 'https://admira.studio/auth/login?highlight=2236']]) {
    Object.assign(h.result, { hidden, href });
    h.mutate();
    h.events['result-click']({ preventDefault() { assert.fail('invalid result intercepted'); } });
  }
  assert.deepEqual(h.messages.map(m => m.type), ['IMPORT_PANEL_READY']);
});

test('1.0.18: sin envío pendiente, guardar en Stock cierra el panel y abre la ficha una sola vez', () => {
  const h = simulate(handoff, '', true, true);
  h.mutate();
  assert.deepEqual(h.messages.map(m => m.type), ['IMPORT_PANEL_READY']);
  Object.assign(h.result, { hidden: false, href: 'https://admira.studio/stock.html?type=video&highlight=2236' });
  h.mutate();
  assert.deepEqual(h.messages.map(m => m.type), ['IMPORT_PANEL_READY', 'IMPORT_PANEL_COMPLETE', 'IMPORT_PANEL_RESULT']);
  assert.equal(h.messages[2].highlight, '2236');
  h.mutate();
  h.events['result-click']({ preventDefault() {} });
  assert.equal(h.messages.length, 3);
});
