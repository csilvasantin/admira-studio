/* Creativito en admira.studio: la copia de la mesa, el vale, las dos rutas y la orden de la consola. No toca la red. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {firmarVale, leerVale} from '../functions/_vale-creativito.js';
import {onRequest as vale} from '../functions/api/council/vale.js';
import {onRequest as diseno} from '../functions/api/council/diseno.js';
import {onRequest as middleware} from '../functions/_middleware.js';
import {handleAuth, SUPERUSUARIOS} from '../functions/_auth.js';
import {withAvatar} from '../functions/_avatar-loader.js';
import {crearD1, crearDirectorio} from './helpers/d1-sqlite.mjs';
import {enIngles} from '../creativito/idioma.mjs';

const RAIZ = new URL('../', import.meta.url), leer = ruta => readFileSync(new URL(ruta, RAIZ), 'utf8');
const ORIGEN = 'https://www.admira.studio', FIRMA = 'firma-de-prueba', AHORA = 1_800_000_000;
const ID = '33333333-3333-4333-8333-333333333333', JEFE = SUPERUSUARIOS[0];
const env0 = {PIXERIA_SIGNING_KEY: FIRMA};

// ── La copia ────────────────────────────────────────────────────────────────
test('la mesa es la copia exacta que dice ORIGEN.json', () => {
  const {commit, ficheros} = JSON.parse(leer('creativito/ORIGEN.json'));
  assert.match(commit, /^[0-9a-f]{40}$/);
  assert.equal(Object.keys(ficheros).length, 5);
  for (const [ruta, sha] of Object.entries(ficheros))
    assert.equal(createHash('sha256').update(readFileSync(new URL(ruta, RAIZ))).digest('hex'), sha, `${ruta}: no se edita aquí; usa scripts/creativito-copia.mjs`);
});

test('los textos fijos de la mesa tienen traducción; lo desconocido se deja igual', () => {
  const mesa = leer('creativito/win95-asistente-taller.mjs') + leer('creativito/win95-asistente-escena.mjs');
  for (const es of ['Repetir', 'Diseñar', 'Cancelar espera', 'Guardar SVG', 'Misión · ¿qué quieres diseñar?', 'Creativito · Walt Disney · Leyendas',
    'Tu misión está guardada. Pulsa Diseñar para ejecutarla.', 'Logo de Admira · demo local, sin encargo al consejero.', '¡Listo! ¿Qué dibujamos ahora?']) {
    assert.ok(mesa.includes(es), `la mesa ya no dice «${es}»: revisa creativito/idioma.mjs`);
    assert.notEqual(enIngles(es), es);
  }
  assert.equal(enIngles('Walt Disney · encargo #77 · recibido'), 'Walt Disney · request #77 · received');
  assert.equal(enIngles('El encargo #77 sigue pendiente en Disney. Pulsa Diseñar para consultar de nuevo sin reenviarlo.'), 'Request #77 is still pending at Disney. Press Design to check again without sending it twice.');
  assert.equal(enIngles('Un título cualquiera'), 'Un título cualquiera');
});

// ── El vale ─────────────────────────────────────────────────────────────────
test('el vale dura un minuto, identifica a la persona y no lleva su correo', async () => {
  const v = await firmarVale(env0, 'Ana@Admira.com ', AHORA), s = await leerVale(env0, v, AHORA);
  assert.match(s, /^[a-f0-9]{32}$/);
  assert.equal(await leerVale(env0, await firmarVale(env0, 'ana@admira.com', AHORA + 5), AHORA + 5), s);
  assert.notEqual(await leerVale(env0, await firmarVale(env0, 'eva@admira.com', AHORA), AHORA), s);
  assert.doesNotMatch(Buffer.from(v.split('.')[0], 'base64url').toString(), /ana|admira\.com/i);
  assert.equal(await leerVale(env0, v, AHORA + 59), s);
  assert.equal(await leerVale(env0, v, AHORA + 60), null);
  assert.equal(await leerVale(env0, v, AHORA - 1), null);
});

test('un vale tocado, de otra clave o con mala forma no vale', async () => {
  const v = await firmarVale(env0, 'ana@admira.com', AHORA), [cuerpo, firma] = v.split('.');
  const otro = Buffer.from(JSON.stringify({d: 'admira.live/api/council/diseno', s: 'a'.repeat(32), x: AHORA + 60})).toString('base64url');
  for (const malo of [`${otro}.${firma}`, `${cuerpo}.${'A'.repeat(43)}`, cuerpo, '', null, {}, v + 'x'.repeat(900)]) assert.equal(await leerVale(env0, malo, AHORA), null);
  assert.equal(await leerVale({PIXERIA_SIGNING_KEY: 'otra'}, v, AHORA), null);
  await assert.rejects(firmarVale({}, 'ana@admira.com'), /no configurado/);
});

test('la ruta del vale solo contesta la huella', async () => {
  const pedir = (cuerpo, env = env0, method = 'POST') => vale({env, request: new Request(ORIGEN + '/api/council/vale', {method, ...(method === 'POST' ? {body: cuerpo} : {})})});
  const r = await pedir(JSON.stringify({vale: await firmarVale(env0, 'ana@admira.com')}));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(Object.keys(await r.json()).sort(), ['ok', 'sujeto']);
  for (const malo of ['{}', 'no es json', 'null', JSON.stringify({vale: 'x'}), 'x'.repeat(3000)]) assert.equal((await pedir(malo)).status, 401);
  assert.equal((await pedir('', env0, 'GET')).status, 405);
  assert.equal((await pedir(JSON.stringify({vale: await firmarVale(env0, 'a@b.es')}), {})).status, 503);
});

// ── Los encargos ────────────────────────────────────────────────────────────
async function sitio(usuarios = []) {
  const env = {PIXERIA_SIGNING_KEY: FIRMA, AUTH_DB: crearDirectorio(crearD1(), usuarios.map(([email, u]) => ({email, proyectos: [], ...u})))};
  await handleAuth(new Request(ORIGEN + '/auth/login'), env); // crea las tablas de acceso
  for (const email of [JEFE, ...usuarios.map(u => u[0])]) env.AUTH_DB.sqlite.prepare("INSERT INTO pixeria_users VALUES(?,?,'active',1,1,1,1)").run(email, 'sub-' + email);
  const cookie = async email => {
    const t = Math.floor(Date.now() / 1000), p = Buffer.from(JSON.stringify({v: 1, aud: 'admira.studio', email, sub: 'sub-' + email, sv: 1, iat: t, exp: t + 3600, sid: 'sid'})).toString('base64url');
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(FIRMA), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
    return `__Host-pixeria_session=${p}.${Buffer.from(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('px:' + p))).toString('base64url')}`;
  };
  const pedir = async (email, {metodo = 'POST', cuerpo = {id: ID, encargo: ' Dibuja un coche '}, id = ID, origen = ORIGEN, fetchImpl = () => assert.fail('no debía salir nada')} = {}) => {
    const r = await diseno({env, fetchImpl, request: new Request(ORIGEN + '/api/council/diseno' + (metodo === 'GET' ? '?id=' + encodeURIComponent(id) : ''), {method: metodo,
      headers: {...(origen ? {Origin: origen} : {}), ...(email ? {Cookie: await cookie(email)} : {})}, ...(metodo === 'POST' ? {body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)} : {})})});
    return {status: r.status, ...(await r.json())};
  };
  return {env, pedir};
}
// La lista blanca de cuentas se consulta en otro servicio: aquí se simula que todas siguen dentro.
const conLista = (t, emails) => t.mock.method(globalThis, 'fetch', async () => Response.json({emails}));

test('un encargo del equipo llega a admira.live con su vale y sin nada más de la persona', async t => {
  conLista(t, [JEFE]);
  const {env, pedir} = await sitio(), salidas = [];
  const fetchImpl = async (url, op) => { salidas.push([url, op]); return Response.json({ok: true, id: ID, encargo: 71, estado: 'pending', owner: 'secreto', prompt: 'x'}, {status: 202}); };
  const r = await pedir(JEFE, {fetchImpl});
  assert.deepEqual(r, {status: 202, ok: true, id: ID, encargo: 71, estado: 'pending'});
  const [[url, op]] = salidas;
  assert.equal(url, 'https://www.admira.live/api/council/diseno');
  assert.equal(op.redirect, 'manual');
  assert.deepEqual(JSON.parse(op.body), {id: ID, encargo: 'Dibuja un coche'});
  assert.deepEqual(Object.keys(op.headers).sort(), ['accept', 'content-type', 'x-studio-vale']);
  assert.match(await leerVale(env, op.headers['x-studio-vale']), /^[a-f0-9]{32}$/);
  assert.equal(JSON.stringify(op).includes(JEFE), false);
  await pedir(JEFE, {metodo: 'GET', fetchImpl});
  assert.equal(salidas[1][0], 'https://www.admira.live/api/council/diseno?id=' + ID);
  assert.equal(salidas[1][1].method, 'GET');
});

test('solo encarga el equipo: ni clientes, ni invitados, ni cuentas caducadas o desconocidas', async t => {
  const si = {'equipo@x.es': {}, 'admin@x.es': {role: 'admin', proyectos: ['commercial:starbucks']}, 'todo@x.es': {proyectos: ['*', 'commercial:starbucks']}, 'comercial@x.es': {proyectos: ['commercial-projects']}};
  // Las cuentas de cliente son también de tipo «team»: las distingue el cliente asignado.
  const no = {'cliente@x.es': {proyectos: ['commercial:starbucks']}, 'invitada@x.es': {account_kind: 'guest'}, 'partner@x.es': {account_kind: 'partner'},
    'caducada@x.es': {expires_at: 1}, 'baja@x.es': {status: 'suspended'}};
  conLista(t, [...Object.keys(si), ...Object.keys(no)]);
  const {pedir} = await sitio([...Object.entries(si), ...Object.entries(no)]);
  for (const email of Object.keys(si)) assert.equal((await pedir(email, {fetchImpl: async () => Response.json({ok: true, id: ID})})).status, 200, email);
  for (const email of Object.keys(no)) assert.ok([401, 403].includes((await pedir(email)).status), email);
  assert.match((await pedir('cliente@x.es')).error, /Tu cuenta no puede encargar/);
});

test('sin sesión, desde otro sitio o con un encargo mal hecho no sale nada', async t => {
  conLista(t, [JEFE]);
  const {pedir} = await sitio();
  assert.equal((await pedir(null)).status, 401);
  assert.equal((await pedir(JEFE, {origen: 'https://example.com'})).status, 403);
  assert.equal((await pedir(JEFE, {origen: 'null'})).status, 403);
  for (const cuerpo of ['no', 'null', '[]', {id: 'x', encargo: 'a'}, {id: ID}, {id: ID, encargo: '   '}, {id: ID, encargo: 'x'.repeat(801)}]) assert.equal((await pedir(JEFE, {cuerpo})).status, 400);
  assert.equal((await pedir(JEFE, {cuerpo: 'x'.repeat(2501)})).status, 413);
  assert.equal((await pedir(JEFE, {metodo: 'GET', id: '../../x'})).status, 400);
});

test('los fallos de admira.live se cuentan como son, y solo un rechazo claro deja repetir', async t => {
  conLista(t, [JEFE]);
  const {pedir} = await sitio();
  const con = (status, cuerpo, metodo) => pedir(JEFE, {metodo, fetchImpl: async () => new Response(cuerpo, {status})});
  for (const s of [401, 403]) { const r = await con(s, '{"ok":false}'); assert.equal(r.status, 403); assert.match(r.error, /No se ha enviado nada/); }
  // Revisión #8322: solo el rechazo explícito previo al envío deja repetir; un 503 sin código se conserva.
  assert.deepEqual(await con(503, '{"ok":false,"error":"No se ha enviado nada.","code":"sin_entrega"}'), {status: 403, ok: false, error: 'No se ha enviado nada.'});
  assert.deepEqual(await con(503, '{"ok":false,"error":"Sin servicio."}'), {status: 503, ok: false, error: 'Sin servicio.'});
  assert.equal((await con(502, '{"ok":false,"error":"x"}')).status, 502);
  assert.equal((await con(503, '{"ok":false}', 'GET')).status, 503);
  // Al consultar, el encargo ya puede estar en Disney: ni «no se ha enviado» ni «repite».
  for (const s of [401, 403]) { const r = await con(s, '{"ok":false}', 'GET'); assert.equal(r.status, 502); assert.match(r.error, /Se conserva/); }
  assert.match((await pedir(null, {metodo: 'GET'})).error, /sigue en Disney/);
  assert.deepEqual(await con(429, '{"ok":false,"error":"Espera unos segundos."}'), {status: 429, ok: false, error: 'Espera unos segundos.'});
  for (const roto of ['<html>', 'null', '[]']) assert.equal((await con(200, roto)).status, 502);
  const caido = await pedir(JEFE, {fetchImpl: async () => { throw new Error('red'); }});
  assert.equal(caido.status, 502);
  assert.match(caido.error, /No se reenviará solo/);
});

test('la verja deja pasar /api/council/ a su ruta y la ventana no lleva avatar', async () => {
  let llego = 0;
  const r = await middleware({env: {}, waitUntil() {}, request: new Request(ORIGEN + '/api/council/vale', {method: 'POST', body: '{}'}), next: async () => { llego++; return Response.json({ok: false}, {status: 401}); }});
  assert.equal(llego, 1);
  assert.equal(r.status, 401);
  const pagina = new Response('<p>x</p>', {headers: {'content-type': 'text/html'}});
  assert.equal(withAvatar(pagina, new URL(ORIGEN + '/creativito/')), pagina);
});

// ── La consola ──────────────────────────────────────────────────────────────
test('/creativito está en la consola, en la ayuda y, en Imágenes, sugerido', () => {
  const cli = leer('assets/expert-cli.js');
  assert.match(cli, /case 'creativito': \{/);
  assert.match(cli, /'creativo','creative','creativito','importar'/);
  assert.match(cli, /dataset\.page === 'imagenes' \? '\/creativito' : ''/);
  assert.match(cli, /\/creativito \[encargo\] —/);
  for (const p of ['imagenes.html', 'en/imagenes.html']) assert.match(leer(p), /<body[^>]*data-page="imagenes"/);
  const pagina = leer('creativito/index.html');
  for (const id of ['asistf', 'asistGlobo', 'asistCara']) assert.ok(pagina.includes(`id="${id}"`));
});
