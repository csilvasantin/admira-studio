// Admira Studio se identifica ante el Stock en todo lo que escribe (docs/stock-identidad.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleAuth, verifyApiToken} from '../functions/_auth.js';
import {onRequestPost as publicar} from '../functions/stock-publish.js';
import {onRequestPost as subir, onRequestPut as trozo} from '../functions/stock-upload/[accion].js';
import {onRequestPost as capsula} from '../functions/stock-capsule.js';
import {onRequestPost as capsulaUrl} from '../functions/creator-capsule-url.js';
import {stockFetch, _olvidarToken} from '../assets/stock-credencial.mjs';
import {subirYPublicar} from '../lanzamiento/scripts/lib/stock-subida.mjs';

const SITIO = 'https://admira.studio', AGENTE = 'agent-test-token-at-least-32-characters';
const env = {PIXERIA_SIGNING_KEY: 'test-signing-key-with-enough-entropy', ADMIRA_AGENT_LOGIN_TOKEN: AGENTE};
const cookie = async () => (await handleAuth(new Request(SITIO + '/auth/agente', {method: 'POST', headers: {Authorization: 'Bearer ' + AGENTE, 'X-Agente': 'NeoMacStudio'}}), env)).headers.get('set-cookie').split(';')[0];
const peticion = (ruta, body, Cookie) => new Request(SITIO + ruta, {method: 'POST', headers: {Origin: SITIO, 'Content-Type': 'application/json', ...(Cookie ? {Cookie} : {})}, body: JSON.stringify(body)});
const PIEZA = {type: 'image', motor: 'adaptador', mime: 'image/png', base64: 'AA==', title: 'Prueba'};

// Cada envío al Stock, con la cabecera que lleva.
function stock(t) {
  const envios = [];
  t.mock.method(globalThis, 'fetch', async (u, init = {}) => {
    envios.push({ruta: new URL(u).pathname, auth: new Headers(init.headers).get('Authorization')});
    return Response.json({ok: true, id: 'pieza-1', key: 'uploads/abcdef-1.png', uploadId: 'u1', partSize: 5});
  });
  return envios;
}
const esDe = async (auth, correo) => assert.equal((await verifyApiToken(String(auth).replace('Bearer ', ''), env))?.email, correo);

test('con sesión, cada función manda el token de quien la tiene', async t => {
  const envios = stock(t), c = await cookie();
  await publicar({request: peticion('/stock-publish', PIEZA, c), env});
  await subir({request: peticion('/stock-upload/start', {type: 'image', motor: 'adaptador', mime: 'image/png', size: 9}, c), env, params: {accion: 'start'}});
  await capsulaUrl({request: peticion('/creator-capsule-url', {accion: 'encargar', url: 'https://example.com/a', guion: {}}, c), env});
  assert.deepEqual(envios.map(e => e.ruta), ['/stock/publish', '/stock/upload/init', '/capsula/url/encargar']);
  for (const e of envios) await esDe(e.auth, 'agentes@silicio.admiranext.com');
});

test('una cápsula y su hermana en el otro idioma van con el mismo token', async t => {
  const envios = stock(t);
  const body = {kind: 'didyouknow', language: 'es', tesis: 'Título', carbono: 'Párrafo.', source: 'https://fuente.test', topic: 'ciencia', bilingual: true};
  const AI = {run: async (_, {text}) => ({translated_text: text})};
  assert.equal((await capsula({request: peticion('/stock-capsule', body, await cookie()), env: {...env, AI}})).status, 200);
  assert.equal(envios.length, 2);
  for (const e of envios) await esDe(e.auth, 'agentes@silicio.admiranext.com');
});

test('sin sesión no se inventa ninguna credencial, y la que mande el cliente no pasa', async t => {
  const envios = stock(t), request = peticion('/stock-publish', PIEZA);
  request.headers.set('Authorization', 'Bearer lo-que-sea');
  await publicar({request, env});
  await publicar({request: peticion('/stock-publish', PIEZA, '__Host-pixeria_session=falsa.firma'), env});
  assert.deepEqual(envios.map(e => e.auth), [null, null]);
});

test('los trozos de una subida van con el uploadId, sin token', async t => {
  const envios = stock(t);
  await trozo({request: new Request(SITIO + '/stock-upload/part?key=uploads/abcdef-1.png&uploadId=u1&n=1', {method: 'PUT', headers: {'Content-Length': '3', Cookie: await cookie()}, body: 'abc'}), env, params: {accion: 'part'}});
  assert.deepEqual(envios, [{ruta: '/stock/upload/part', auth: null}]);
});

test('stockFetch añade el token, lo reutiliza y lo renueva una vez si el Stock lo rechaza', async () => {
  _olvidarToken();
  let dados = 0; const envios = [];
  const pedir = async (u, init = {}) => {
    if (u === '/auth/api-token') return Response.json({token: 't' + ++dados, exp: Date.now() / 1000 + 900});
    envios.push(init.headers.get('Authorization'));
    return new Response('{}', {status: init.headers.get('Authorization') === 'Bearer t1' && envios.length > 2 ? 401 : 200});
  };
  await stockFetch('https://api.admira.store/stock/publish', {method: 'POST', headers: {'Content-Type': 'application/json'}}, pedir);
  await stockFetch('https://api.admira.store/stock/publish', {method: 'POST'}, pedir);
  assert.equal(dados, 1);
  assert.equal((await stockFetch('https://api.admira.store/stock/publish', {method: 'POST'}, pedir)).status, 200);
  assert.deepEqual(envios, ['Bearer t1', 'Bearer t1', 'Bearer t1', 'Bearer t2']);
  _olvidarToken();
});

test('stockFetch sin sesión envía igual, sin token y sin reintentos', async () => {
  _olvidarToken();
  const envios = [];
  const pedir = async (u, init = {}) => u === '/auth/api-token' ? new Response('', {status: 401}) : (envios.push(new Headers(init.headers).get('Authorization')), new Response('{}', {status: 401}));
  assert.equal((await stockFetch('https://api.admira.store/stock/publish', {}, pedir)).status, 401);
  assert.deepEqual(envios, [null]);
});

test('lanzamiento se identifica con la clave de flota al empezar y al publicar', async () => {
  const envios = [];
  const fetchImpl = async (u, init) => { envios.push([new URL(u).pathname, new Headers(init.headers).get('X-Fleet-Key')]); return Response.json({ok: true, id: 'x', key: 'uploads/a.mp4', uploadId: 'u', partSize: 9, partNumber: 1, etag: 'e'}); };
  await subirYPublicar({buffer: Buffer.from('abc'), mime: 'video/mp4', ficha: {titulo: 'T', tags: []}, fetchImpl, clave: 'clave-de-prueba'});
  assert.deepEqual(envios, [['/stock/upload/init', 'clave-de-prueba'], ['/stock/upload/part', null], ['/stock/upload/complete', null], ['/stock/publish', 'clave-de-prueba']]);
});

test('ninguna página escribe en el Stock con un fetch a secas', () => {
  const directo = /(?<![\w.])fetch\(\s*(?:[A-Z_]+\s*\+\s*)?['"`][^'"`]*(?:\/stock\/publish|\/stock\/reasset|\/hilomusical\/push|\/segmentado\/generate|\/tags)['"`]/;
  for (const f of ['app.js', 'stock.html', 'en/stock.html', 'anonimizador.html', 'en/anonimizador.html', 'hilomusical.html', 'segmentado.html', 'assets/furniture/editor.mjs', 'assets/xpaces/inventory.mjs']) {
    const texto = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.ok(!directo.test(texto), f);
    assert.ok(!/(?<![\w.])fetch\(STOCK_PUBLISH_URL/.test(texto), f);
    assert.match(texto, f === 'app.js' ? /paidFetch\(STOCK_PUBLISH_URL/ : /stockFetch\(/, f);
  }
});
