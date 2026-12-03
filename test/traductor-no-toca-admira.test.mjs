// Encargo #8078 (Carlos, 2-dic-2026): #AdmiraMediaPlayer salía como «#admirador» en /stock porque el
// traductor de etiquetas (m2m100) la traducía. Toda etiqueta admira… y las marcas se quedan tal cual.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('../', import.meta.url);

async function cargaIdioma(lang, respuesta) {
  globalThis.document = { documentElement: { lang }, addEventListener() {}, dispatchEvent() {} };
  const pedidas = [];
  globalThis.fetch = async (_u, o) => { const b = JSON.parse(o.body); pedidas.push(...b.tags); return { ok: true, json: async () => ({ pairs: respuesta(b.tags) }) }; };
  const m = await import(new URL('assets/stock-tag-language.mjs?' + lang + Math.random(), root));
  return { m, pedidas };
}

test('cliente: admira… y marcas son invariantes y no se piden al traductor', async () => {
  const { m, pedidas } = await cargaIdioma('es', tags => tags.map(raw => ({ raw, es: 'admirador', en: raw })));
  for (const t of ['admiramediaplayer', 'AdmiraMediaPlayer', '#admira-media-player', 'admiranext05', 'admira', 'admirita', 'streamdeck', 'winamp', 'yokup', 'elgato', 'iphoneduo'])
    assert.equal(m.invariant(t.replace(/^#/, '').toLowerCase()), true, t);
  assert.equal(m.label('AdmiraMediaPlayer'), 'AdmiraMediaPlayer');
  assert.equal(m.label('#admira-media-player'), '#admira-media-player');
  m.visible(['AdmiraMediaPlayer', 'admira-tv']);
  await m.prepare(['AdmiraMediaPlayer', 'admira-tv']);
  assert.deepEqual(pedidas, []);
  assert.equal(m.invariant('musica'), false);
});

test('cliente: una fila vieja del servidor (admiramediaplayer→admirador) no reescribe la marca', async () => {
  const { m } = await cargaIdioma('es', () => [{ raw: 'pelota', es: 'pelota', en: 'ball' }, { raw: 'admiramediaplayer', es: 'admirador', en: 'admiramediaplayer' }]);
  await m.prepare(['pelota']);
  assert.equal(m.label('admiramediaplayer'), 'admiramediaplayer');
  assert.equal(m.label('admirador'), 'admirador');
});

test('servidor: admira… y marcas no pasan por la tabla ni por Workers AI', async () => {
  const { onRequestPost } = await import(new URL('functions/api/stock-tag-labels.js', root));
  let ai = 0, consultas = 0;
  const db = { prepare: sql => ({ bind: () => ({ first: async () => { consultas++; return { es: 'admirador', en: 'admiramediaplayer' }; }, run: async () => {} }), run: async () => {} }) };
  const env = { AUTH_DB: db, AI: { run: async () => { ai++; return { translated_text: 'admirador' }; } } };
  const tags = ['AdmiraMediaPlayer', 'admira-media-player', 'admiranext03', 'admirita', 'streamdeck', 'winamp'];
  for (const source of ['es', 'en', 'auto']) {
    const req = new Request('https://admira.studio/api/stock-tag-labels', { method: 'POST', body: JSON.stringify({ tags, source }) });
    const { pairs } = await (await onRequestPost({ request: req, env })).json();
    for (const p of pairs) assert.equal(p.es, p.en, JSON.stringify(p));
    assert.ok(pairs.every(p => !/admirador/.test(p.es)));
  }
  assert.equal(ai, 0); assert.equal(consultas, 0);
});

test('stock: los chips de etiquetas llevan translate="no" y notranslate', () => {
  for (const f of ['stock.html', 'en/stock.html']) {
    const s = fs.readFileSync(new URL(f, root), 'utf8');
    assert.match(s, /class="stock-tags notranslate" translate="no"/, f);
    assert.match(s, /class="stock-tag notranslate\$\{fx\.cls\}" translate="no"/, f);
    assert.match(s, /class="stock-tags-editor notranslate" translate="no"/, f);
    assert.match(s, /class="stock-tagf notranslate[^"]*" translate="no"/, f);
  }
});
