// Ventiladores de AdmiraNeXT05 (1-dic-2026 · t148u): el importador junta «ventilador N» y no se traducen los destinos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const dir = new URL('../extensions/admira-studio-importer/', import.meta.url);
const read = f => fs.readFileSync(new URL(f, dir), 'utf8');
const ctx = vm.createContext({ URL, URLSearchParams });
vm.runInContext(read('shared.js').replace(/\}\)\(\s*(?:globalThis|self|this)\s*\)\s*;?\s*$/, '})(this);'), ctx);
const I = ctx.AdmiraImporter;

test('«#ventilador 3», «ventilador-3» y «#ventilador #3» son una etiqueta', () => {
  assert.equal(I.joinFanTags('#AdmiraNeXT05 #ventilador 3'), '#AdmiraNeXT05 #ventilador3');
  assert.equal(I.joinFanTags('admiranext05, Ventilador-7'), 'admiranext05, ventilador7');
  assert.equal(I.joinFanTags('#ventilador #2 y año 1990'), '#ventilador2 y año 1990');
  assert.equal(I.joinFanTags('ventilador 123'), 'ventilador 123', 'tres cifras no es un ventilador');
  const tags = I.tagsForImport({ tags: '#AdmiraNeXT05 #ventilador 3', projectId: '', format: 'video', targetFormat: 'original', subtitleLanguage: 'none' });
  assert.match(tags, /ventilador3/); assert.doesNotMatch(tags, /(^|, )3(,|$)/);
});

test('wantsFans detecta destinos de ventilador', () => {
  assert.equal(I.wantsFans('#AdmiraMediaPlayer'), true);
  assert.equal(I.wantsFans('AdmiraNeXT05, ventilador 4'), true);
  assert.equal(I.wantsFans('musica, 1990'), false);
});

test('el panel ofrece el atajo y avisa del audio', () => {
  const html = read('sidepanel.html'), js = read('sidepanel.js');
  assert.match(html, /id="fanShortcut"/); assert.match(html, /value="AdmiraNeXT05, ventilador7"/);
  assert.match(html, /id="fanWarning"[^>]*hidden/);
  assert.match(js, /fanWarning\.hidden = !\(AdmiraImporter\.wantsFans\(tagManager\.value\(\)\) && format === 'audio'\)/);
});

test('los destinos de ventilador no pasan por el traductor', () => {
  const src = fs.readFileSync(new URL('../functions/api/stock-tag-labels.js', import.meta.url), 'utf8');
  const keep = new RegExp(src.match(/const KEEP=\/(.+)\/;/)[1]);
  for (const t of ['admiramediaplayer', 'admiranext05', 'ventilador', 'ventilador3']) assert.ok(keep.test(t), t);
  assert.ok(!keep.test('ventiladores-del-salon'));
});
