import test from 'node:test';
import assert from 'node:assert/strict';
import {functionalTag, isFunctionalTag, tagChip, FUNCTIONAL_TAGS} from '../assets/etiquetas-funcionales.mjs';
import {readFileSync} from 'node:fs';

test('traducir y sus alias son funcionales (negrita) sin tildes ni #', () => {
  for (const t of ['#traducir', 'Traducción', 'traduce', 'translate', 'TRANSLATION']) assert.equal(functionalTag(t)?.kind, 'traducir', t);
  assert.equal(tagChip('traducir').cls, 'stock-tag-fn');
  assert.match(tagChip('traducir').title, /subtítulos ES/);
});
test('los dos destinos de Callao explican su efecto en la vista previa de etiquetas',()=>{
  for(const t of ['#palacioPrensaCallao','FNACCALLAO']){
    assert.equal(functionalTag(t)?.kind,'destino');
    assert.equal(tagChip(t).cls,'stock-tag-fn');
  }
  assert.match(tagChip('palacioPrensaCallao').title,/Contenido común/);
  assert.match(tagChip('FnacCallao').title,/stretch/);
  assert.equal(functionalTag('FnacCallao2'),null);
});
test('cápsula + pilares + clasificadores; etiquetas normales no', () => {
  for (const t of ['cápsula', 'capsule', 'negocio', 'creativity', 'tecnología', 'mobiliario', 'tiktok', 'catalogo']) assert.ok(isFunctionalTag(t), t);
  for (const t of ['alsea', 'verano', 'traductor']) assert.ok(!isFunctionalTag(t), t);
});
test('marcas automáticas: no negrita, cursiva con title', () => {
  for (const t of ['par-abc123', 'formato-alterno', 'subtitulado-es']) { const c = tagChip(t); assert.equal(c.cls, 'stock-tag-sys'); assert.ok(c.title); }
  assert.deepEqual(tagChip('alsea'), {cls: '', title: null});
  assert.ok(Object.keys(FUNCTIONAL_TAGS).length > 30);
});
test('el Stock pinta la clase en tarjetas, editor y filtro, y el import tiene vista previa', () => {
  const s = readFileSync(new URL('../stock.html', import.meta.url), 'utf8');
  assert.match(s, /\.stock-tag-fn[^{]*\{font-weight:700\}/);
  assert.equal((s.match(/tagFx\(t\)/g) || []).length >= 4, true);
  assert.match(readFileSync(new URL('../app.js', import.meta.url), 'utf8'), /imp-tags-preview/);
});

test('01–05 son destinos exactos; 01 identifica la principal y no admite sufijos ajenos',()=>{
 const posiciones=['abajo izquierda, pantalla principal','abajo derecha','arriba, lateral izquierdo','arriba, central','arriba, lateral derecho'];
 for(let n=1;n<=5;n++){
  const t='palacioPrensaCallao0'+n;
  assert.equal(functionalTag('#'+t.toUpperCase())?.kind,'destino');
  assert.equal(tagChip(t).cls,'stock-tag-fn');
  assert.ok(tagChip(t).title.includes(posiciones[n-1]));
 }
 for(const t of ['palacioPrensaCallao00','palacioPrensaCallao06','palacioPrensaCallao010','palacioPrensaCallao01Otro'])assert.equal(functionalTag(t),null);
});
