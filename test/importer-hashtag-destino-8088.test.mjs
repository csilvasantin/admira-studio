// Encargo #8088 (Carlos, 2-dic-2026 18:20): lo importado con #winamp o #AdmiraMediaPlayer llega al Win95.
// El hashtag de destino se guarda aunque vaya en el comentario o el título, y no lo recorta el tope de 12.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app = readFileSync('app.js', 'utf8');
const src = app.slice(app.indexOf('  function parseEtiquetas('), app.indexOf('  // Con un cliente activo')) +
  app.slice(app.indexOf('  function capsuleImportTags('), app.indexOf('  function publishBtnHTML('));
const campos = {};
const document = { getElementById: id => ({ value: campos[id] || '' }) };
const {destinoImportTags, etiquetasImport} = new Function('document', src + '; return {destinoImportTags, etiquetasImport};')(document);

test('destino en el comentario o en el título se guarda, canónico y delante', () => {
  assert.deepEqual(destinoImportTags(['musica'], 'para el player #AdmiraMediaPlayer'), ['AdmiraMediaPlayer', 'musica']);
  assert.deepEqual(destinoImportTags(['musica'], '', 'Livin La Vida Loca #winamp'), ['winamp', 'musica']);
  assert.deepEqual(destinoImportTags(['admirador', 'x'], '#admira-media-player'), ['AdmiraMediaPlayer', 'x']);
  assert.deepEqual(destinoImportTags(['Win95', 'WindowsMediaPlayer']), ['win95', 'WindowsMediaPlayer']);
  assert.deepEqual(destinoImportTags(['musica'], 'sin destino', 'título #pop'), ['musica'], 'otros # del comentario no se añaden');
});

test('el destino no se pierde con el tope de etiquetas (22)', () => {
  const muchas = Array.from({length: 26}, (_, i) => 't' + i);
  const out = destinoImportTags(muchas, '#winamp #AdmiraMediaPlayer');
  assert.equal(out.length, 22);
  assert.deepEqual(out.slice(0, 2), ['winamp', 'AdmiraMediaPlayer']);
});

test('Palacio y Fnac: campo, comentario y título conservan los destinos sin convertir la etiqueta del cliente',()=>{
  assert.deepEqual(destinoImportTags(['cliente','PALACIOPRENSACALLAO']),['palacioPrensaCallao','cliente']);
  assert.deepEqual(destinoImportTags(['cliente'],'Para #FnacCallao'),['FnacCallao','cliente']);
  assert.deepEqual(destinoImportTags(['cliente'],'','Pieza #palacioPrensaCallao #FnacCallao'),['palacioPrensaCallao','FnacCallao','cliente']);
  const many=Array.from({length:26},(_,i)=>'t'+i);
  assert.deepEqual(destinoImportTags(many,'#palacioPrensaCallao #FnacCallao').slice(0,2),['palacioPrensaCallao','FnacCallao']);
  assert.equal(destinoImportTags(many,'#palacioPrensaCallao #FnacCallao').length,22);
  assert.deepEqual(destinoImportTags(['cliente'],'#FnacCallao2 #palacioPrensaCallaoOtro'),['cliente']);
});

test('las sustituciones del espejo conservan los destinos de Callao y son idempotentes',()=>{
  const marca=JSON.parse(readFileSync('marca.json','utf8'));
  const pairs=marca.sustituciones.filter(([a,b])=>b.includes("palacioprensacallao: 'palacioPrensaCallao'")||b.includes("add(['palacioPrensaCallao']"));
  assert.equal(pairs.length,2);
  for(const [before,after] of pairs){
    assert.ok(app.includes(after)||readFileSync('assets/etiquetas-funcionales.mjs','utf8').includes(after));
    assert.equal(before.replace(before,after).replace(before,after),after);
  }
});

test('etiquetasImport: campo con más de 10 etiquetas y el destino al final, comentario y título', () => {
  campos['import-tags'] = 'a b c d e f g h i j k #AdmiraMediaPlayer';
  campos['import-comment'] = '';
  assert.equal(etiquetasImport('video', 'x')[0], 'AdmiraMediaPlayer');
  campos['import-tags'] = 'cliente';
  campos['import-comment'] = 'ponlo en #winamp';
  assert.deepEqual(etiquetasImport('audio', 'Canción'), ['winamp', 'cliente']);
  campos['import-comment'] = '';
  assert.deepEqual(etiquetasImport('video', 'Clip #AdmiraMediaPlayer'), ['AdmiraMediaPlayer', 'cliente']);
});

test('cada segmento sobrevive en campo, título y comentario sin extender su destino al grupo',()=>{
 const muchas=Array.from({length:26},(_,i)=>'t'+i);
 for(let n=1;n<=5;n++){
  const t='palacioPrensaCallao0'+n;
  assert.deepEqual(destinoImportTags(['cliente',t.toUpperCase()]),[t,'cliente']);
  for(const textos of [['#'+t],['','#'+t]])assert.deepEqual(destinoImportTags(['cliente'],...textos),[t,'cliente']);
  assert.equal(destinoImportTags(muchas,'#'+t)[0],t);
  campos['import-tags']='cliente';campos['import-comment']='Para #'+t;
  assert.deepEqual(etiquetasImport('video','Pieza'),[t,'cliente']);
 }
 assert.deepEqual(destinoImportTags(['cliente'],'#palacioPrensaCallao06 #palacioPrensaCallao010'),['cliente']);
 assert.deepEqual(destinoImportTags(['palacioPrensaCallao01','FnacCallao']),['palacioPrensaCallao01','FnacCallao']);
});
