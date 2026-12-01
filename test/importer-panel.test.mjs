import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../extensions/admira-studio-importer/panel-frame.js', import.meta.url), 'utf8');
function simulate(search, status, embedded = true) {
  const events = {}, messages = [];
  const parent = { postMessage: message => messages.push(message) };
  const host = 'https://extension.invalid';
  const window = { parent, addEventListener: (key, fn) => { events[key] = fn; } };
  const dialog = { addEventListener: (key, fn) => { events[key] = fn; } };
  const document = {
    addEventListener: (_, fn) => fn(), createElement: () => ({}), head: { append() {} },
    getElementById: key => key === 'importModal' ? dialog : { textContent: status }
  };
  vm.runInNewContext(source, { URL, URLSearchParams, window, parent, document,
    location: { search, ancestorOrigins: [embedded ? host : 'https://other.invalid'] },
    chrome: { runtime: { getURL: () => host + '/' } } });
  return { messages, events };
}
const handoff = '?importSource=chrome&importPanel=1&importUrl=video';
for (const [label, status, saved] of [
  ['subida en curso', 'subiendo a Stock… 50 %', false],
  ['solo MP4 terminado', '// [1/2] ✓ Importado · ✅ en Stock', false],
  ['error recuperable', '// 1 de 2 en el Stock', false],
  ['reintento correcto', '// ✓ Importado · ✅ en Stock', true],
  ['MP4 y MP3 publicados', '// 2 de 2 en el Stock', true],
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
