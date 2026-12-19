/* Cimientos del exportador a redes: salidas a internet, cifrado, permisos y datos en D1. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {crearD1, crearDirectorio} from './helpers/d1-sqlite.mjs';
import http from 'node:http';
import {ErrorRed, TROZO_YOUTUBE, aBase64url, hashId, leerJSON, leerRango, medirPieza, pedir, sha256, validarUrlPieza} from '../functions/_redes-comun.js';
import {ErrorCifrado, cifrar, descifrar, hayClave} from '../functions/_redes-cifrado.js';
import {SUPERUSUARIOS} from '../functions/_auth.js';
import {clienteMapeado, clientesPublicables, emailPuedeGestionar, pilotoAdmite, puedeGestionar} from '../functions/_redes-permisos.js';
import * as R from '../functions/_redes.js';

const AHORA = 1_800_000_000_000, MIN = 60_000, HORA = 60 * MIN;
const ANA = 'ana@cliente.test', BEA = 'bea@cliente.test';
// Clave de usar y tirar: se genera en cada ejecución.
const claveNueva = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
const entorno = () => ({AUTH_DB: crearD1(), REDES_CLAVE_V1: claveNueva()});
const conCodigo = (codigo, clase) => e => e.codigo === codigo && (clase === undefined || e.clase === clase);
const filas = (env, tabla) => env.AUTH_DB.sqlite.prepare(`SELECT * FROM ${tabla}`).all().map(f => ({...f}));
const tocar = (env, sql, ...v) => env.AUTH_DB.sqlite.prepare(sql).run(...v);

const canje = (extra = {}) => ({access: 'acceso-A', refresh: 'renueva-A', accesoCaduca: AHORA + HORA, renovacionCaduca: null, permisos: ['subir'], cuenta: 'sub-1', ...extra});
const canal = (id = 'UC1') => ({idExterno: id, tipo: 'canal', nombre: 'Canal ' + id, avatar: 'https://yt3.ggpht.com/a', url: 'https://youtube.com/' + id});
const conectarYoutube = (env, extra = {}) => {
  const id = extra.canal || 'UC1';
  return R.guardarConexion(env, {cliente: 'starbucks', red: 'youtube', email: ANA, titular: {id, nombre: 'Canal ' + id},
    destinos: [canal(id)], canje: canje(), ahora: AHORA, ...extra});
};
const conectarLinkedin = (env, extra = {}) => R.guardarConexion(env, {cliente: 'starbucks', red: 'linkedin', email: ANA,
  titular: {id: 'urn:li:person:1', nombre: 'Ana'}, destinos: [{idExterno: 'urn:li:person:1', tipo: 'persona', nombre: 'Ana', avatar: '', url: ''}],
  canje: canje({refresh: '', cuenta: ''}), ahora: AHORA, ...extra});
const PIEZA = {id: 'p1', url: 'https://stock.admira.store/stock/p1/v.mp4', mime: 'video/mp4', bytes: 1000};
const CAMPOS = {titulo: 'Hola', texto: 'Texto', privacidad: 'private', infantil: false};
const publicar = (env, destino, extra = {}) => R.insertarPublicacion(env, {destino, email: ANA, pieza: PIEZA, campos: CAMPOS, ahora: AHORA, ...extra});

async function listo(red = 'youtube') {
  const env = entorno();
  const c = await (red === 'youtube' ? conectarYoutube(env) : conectarLinkedin(env));
  assert.deepEqual(await R.activarDestino(env, {destino: c.destinos[0], activo: true, email: ANA}), {ok: true});
  return {env, conexion: c.id, generacion: c.generacion, destino: c.destinos[0]};
}
async function enCurso(red) {
  const x = await listo(red);
  const {publicacion} = await publicar(x.env, x.destino);
  return {...x, publicacion: publicacion.id};
}
const ver = async (env, publicacion, email = ANA, ahora = AHORA) => (await R.cargarPublicacion(env, {publicacion, email, ahora})).vista;

// ------------------------------------------------------------------ salidas

test('pedir: solo https y hosts de la lista, y nunca sigue redirecciones', async () => {
  const vistas = [];
  const f = async (url, init) => { vistas.push({url, init}); return new Response(null, {status: 308, headers: {Range: 'bytes=0-9'}}); };
  const hosts = ['www.googleapis.com'];
  for (const url of ['http://www.googleapis.com/x', 'https://www.googleapis.com.malo.test/x', 'https://u:p@www.googleapis.com/x',
    'https://www.googleapis.com:8443/x', 'https://otro.test/', 'no es url']) {
    await assert.rejects(pedir(f, url, {headers: {Authorization: 'Bearer x'}}, {hosts}), conCodigo('destino-no-admitido', 'fallo'), url);
  }
  await assert.rejects(pedir(f, 'https://www.googleapis.com/x'), conCodigo('destino-no-admitido'));
  assert.equal(vistas.length, 0, 'ningún token sale hacia un host no admitido');

  assert.equal((await pedir(f, 'https://www.googleapis.com/x', {redirect: 'follow'}, {hosts, admitir: [308]})).status, 308);
  assert.equal(vistas[0].init.redirect, 'manual', 'quien llama no puede cambiarlo');
  await assert.rejects(pedir(f, 'https://www.googleapis.com/x', {}, {hosts}), conCodigo('redireccion-inesperada', 'fallo'));
});

test('pedir: sin conexión es reintentable y el error no arrastra la dirección', async () => {
  const f = async url => { throw new TypeError('fetch failed ' + url); };
  await assert.rejects(pedir(f, 'https://a.test/subida?upload_id=SECRETO', {}, {hosts: ['a.test']}), e => {
    assert.ok(e instanceof ErrorRed && e.codigo === 'red' && e.clase === 'reintentar');
    assert.ok(!JSON.stringify([e.message, e.detalle, String(e.cause)]).includes('SECRETO'));
    return true;
  });
  assert.throws(() => new ErrorRed('x', 'inventada'), TypeError);
});

// Los plazos de verdad son de segundos: aquí se acortan mil veces y se apunta cuáles se piden.
function acortarPlazos(t) {
  const original = AbortSignal.timeout, pedidos = [];
  t.mock.method(AbortSignal, 'timeout', ms => { pedidos.push(ms); return original.call(AbortSignal, Math.ceil(ms / 1000)); });
  return pedidos;
}

test('pedir: toda salida tiene plazo, también mientras llega el cuerpo', async t => {
  const pedidos = acortarPlazos(t);
  const colgado = (url, init) => new Promise((_, no) => { init.signal?.addEventListener('abort', () => no(init.signal.reason)); });
  await assert.rejects(pedir(colgado, 'https://a.test/x', {}, {hosts: ['a.test']}), conCodigo('red', 'reintentar'));
  await assert.rejects(medirPieza(colgado, PIEZA.url), conCodigo('red', 'reintentar'));
  assert.ok(pedidos.length === 2 && pedidos.every(ms => ms <= 30_000), 'plazo corto si no se pide otro');

  // Quien necesita más tiempo pasa su señal, y el Stock la respeta.
  const propia = new AbortController(), vistas = [];
  const f = async (url, init) => { vistas.push(init.signal); return stock(1000)(url, init); };
  await leerRango(f, PIEZA, 0, 9, {signal: propia.signal});
  assert.equal(vistas[0], propia.signal);

  // Con un servidor de verdad: contesta las cabeceras y media respuesta, y se calla.
  const servidor = http.createServer((req, res) => { res.writeHead(200, {'Content-Length': 100}).write('{"a":'); });
  await new Promise(listo => servidor.listen(0, '127.0.0.1', listo));
  t.after(() => { servidor.closeAllConnections(); servidor.close(); });
  const r = await pedir((url, init) => fetch(`http://127.0.0.1:${servidor.address().port}/`, init), 'https://a.test/x', {}, {hosts: ['a.test']});
  assert.equal(r.status, 200);
  assert.deepEqual(await leerJSON(r), {}, 'el plazo corta la lectura');
});

const stock = (total, {status = 206, rango, largo} = {}) => async (url, init) => {
  const [, a, b] = /bytes=(\d+)-(\d+)/.exec(init.headers.Range).map(Number);
  const datos = new Uint8Array(b - a + 1).map((_, i) => (a + i) % 251);
  return new Response(datos, {status, headers: {'Content-Range': rango || `bytes ${a}-${b}/${total}`, 'Content-Type': 'video/mp4; x=1',
    'Content-Length': String(largo ?? datos.length)}});
};

test('leerRango: rango inclusivo exacto como stream', async () => {
  const {cuerpo, longitud} = await leerRango(stock(1000), PIEZA, 990, 999);
  assert.equal(longitud, 10);
  assert.deepEqual([...new Uint8Array(await new Response(cuerpo).arrayBuffer())], Array.from({length: 10}, (_, i) => (990 + i) % 251));
  for (const [a, b] of [[0, 1000], [-1, 5], [5, 4], [0.5, 3]]) await assert.rejects(leerRango(stock(1000), PIEZA, a, b), conCodigo('rango-no-valido'));
});

test('leerRango: otro tamaño o 404 es pieza cambiada; lo demás se reintenta', async () => {
  await assert.rejects(leerRango(stock(1001), PIEZA, 0, 9), conCodigo('pieza-cambiada', 'fallo'));
  await assert.rejects(leerRango(stock(1000, {status: 404}), PIEZA, 0, 9), conCodigo('pieza-cambiada', 'fallo'));
  for (const mal of [{status: 200}, {status: 503}, {status: 429}, {rango: 'bytes 1-10/1000'}, {rango: 'basura'}, {largo: 9}]) {
    await assert.rejects(leerRango(stock(1000, mal), PIEZA, 0, 9), conCodigo('stock-no-disponible', 'reintentar'), JSON.stringify(mal));
  }
});

test('medirPieza y validarUrlPieza: solo ficheros del Stock', async () => {
  assert.deepEqual(await medirPieza(stock(1234), PIEZA.url), {bytes: 1234, mime: 'video/mp4'});
  await assert.rejects(medirPieza(stock(1, {status: 404}), PIEZA.url), conCodigo('pieza-no-existe'));
  for (const url of ['https://stock.admira.store.malo.test/stock/p1/v.mp4', 'http://stock.admira.store/stock/p1/v.mp4', 'https://stock.admira.store/uploads/x.mp4',
    'https://stock.admira.store/stock/../uploads/x/y.mp4', 'https://stock.admira.store/stock/p1/v.mp4?x=1', 'https://x@stock.admira.store/stock/p1/v.mp4', 'https://youtu.be/x', null]) {
    assert.throws(() => validarUrlPieza(url), conCodigo('pieza-no-admitida', 'fallo'), String(url));
  }
  // El «?v=<cifras>» del Stock se admite, y llega a la petición: es lo que evita la copia vieja de la caché.
  for (const q of ['?v=', '?v=1x', '?v=1&x=1', '?v=1#a']) assert.throws(() => validarUrlPieza(PIEZA.url + q), conCodigo('pieza-no-admitida'), q);
  const pedidas = [];
  await medirPieza((url, init) => { pedidas.push(url); return stock(1234)(url, init); }, PIEZA.url + '?v=1234');
  assert.deepEqual(pedidas, [PIEZA.url + '?v=1234']);
});

test('leerJSON nunca lanza y corta a 256 KB, también sin Content-Length', async () => {
  assert.deepEqual(await leerJSON(new Response('{"a":"ñ"}')), {a: 'ñ'});
  for (const r of [new Response('<html>'), new Response(null, {status: 204}), new Response('[1]'), new Response('null'), new Response('"x"')]) assert.deepEqual(await leerJSON(r), {});
  let cancelado = false, trozos = 0;
  const infinito = new ReadableStream({pull(c) { trozos++; c.enqueue(new Uint8Array(64 * 1024).fill(32)); }, cancel() { cancelado = true; }});
  assert.deepEqual(await leerJSON(new Response(infinito)), {});
  assert.ok(cancelado && trozos < 10);
});

test('huellas: deterministas y sin confundir partes', async () => {
  assert.equal(await hashId('a', 'bc'), await hashId('a', 'bc'));
  assert.notEqual(await hashId('a', 'bc'), await hashId('ab', 'c'));
  assert.match(await hashId('x'), /^[A-Za-z0-9_-]{32}$/);
  assert.equal(await sha256('abc'), 'ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0');
  assert.equal(aBase64url(new Uint8Array([251, 255])), '-_8');
});

// ------------------------------------------------------------------ cifrado

const FILA = {cliente: 'starbucks', red: 'youtube', id: 'c1'};

test('cifrado: ida y vuelta, y no descifra en otra fila, cliente, red o uso', async () => {
  const env = {REDES_CLAVE_V1: claveNueva()};
  const texto = await cifrar(env, 'credenciales', FILA, {access: 'ñ1'});
  assert.match(texto, /^v1\.[\w-]{16}\.[\w-]+$/);
  assert.deepEqual(await descifrar(env, 'credenciales', FILA, texto), {access: 'ñ1'});
  assert.notEqual(texto, await cifrar(env, 'credenciales', FILA, {access: 'ñ1'}), 'IV nuevo cada vez');
  for (const otra of [{id: 'c2'}, {cliente: 'altadis'}, {red: 'linkedin'}]) {
    await assert.rejects(descifrar(env, 'credenciales', {...FILA, ...otra}, texto), conCodigo('cifrado-invalido'));
  }
  await assert.rejects(descifrar(env, 'subida', FILA, texto), conCodigo('cifrado-invalido'));
  await assert.rejects(descifrar({REDES_CLAVE_V1: claveNueva()}, 'credenciales', FILA, texto), conCodigo('cifrado-invalido'));
  for (const roto of ['', null, 'v1.a', 'hola', texto.slice(0, -4) + 'AAAA', texto + '.x']) {
    await assert.rejects(descifrar(env, 'credenciales', FILA, roto), conCodigo('cifrado-invalido'), String(roto));
  }
});

test('cifrado: sin clave buena no se cifra, y una versión posterior no se da por dañada', async () => {
  for (const mala of [undefined, '', '   ', 'corta', Buffer.alloc(16).toString('base64'), Buffer.alloc(33).toString('base64'), '***', 42]) {
    const env = {REDES_CLAVE_V1: mala};
    assert.equal(hayClave(env), false);
    await assert.rejects(cifrar(env, 'credenciales', FILA, {}), e => e instanceof ErrorCifrado && e.codigo === 'cifrado-no-configurado');
  }
  const env = {REDES_CLAVE_V1: claveNueva() + '\n'};
  assert.equal(hayClave(env), true, 'un salto de línea al pegar el secreto no la invalida');
  await assert.rejects(descifrar(env, 'credenciales', FILA, 'v2.aa.bb'), conCodigo('cifrado-no-configurado'));
  await assert.rejects(cifrar(env, 'credenciales', {cliente: 'x', red: 'y'}, {}), TypeError);
  await assert.rejects(cifrar(env, 'otro', FILA, {}), TypeError);
});

// ------------------------------------------------------------------ permisos

test('permisos: cada caso de E3', async () => {
  const D = Date.now();
  const db = crearDirectorio(crearD1(), [
    {email: 'admin@x.test', role: 'admin'},
    {email: 'Editor@X.test', proyectos: ['commercial:starbucks', 'commercial:altadis', 'commercial:starbucks', 'radio:admira', 'commercial:../x']},
    {email: 'todo@x.test', proyectos: ['*', 'commercial-projects']},
    {email: 'mixto@x.test', proyectos: ['*', 'commercial:altadis']},
    {email: 'viewer@x.test', role: 'viewer', proyectos: ['commercial:starbucks', '*']},
    {email: 'suspendido@x.test', status: 'suspended', proyectos: ['commercial:starbucks']},
    {email: 'admin-suspendido@x.test', role: 'admin', status: 'suspended'},
    {email: 'caducado@x.test', expires_at: D - 1, proyectos: ['commercial:starbucks']},
    {email: 'admin-caducado@x.test', role: 'admin', expires_at: D - 1},
    {email: 'fecha-rara@x.test', expires_at: 'mañana', proyectos: ['commercial:starbucks']},
    {email: 'vigente@x.test', account_kind: 'guest', expires_at: D + HORA, proyectos: ['commercial:starbucks']},
    {email: 'sin-fin@x.test', account_kind: 'partner', expires_at: 0, proyectos: ['commercial:starbucks']},
    {email: 'sin-cliente@x.test'},
    {email: 'rol-raro@x.test', role: 'Admin', proyectos: ['commercial:starbucks']},
    {email: 'agentes@x.test', role: 'admin'},
  ]);
  const env = {AUTH_DB: db};
  const casos = {
    [SUPERUSUARIOS[1]]: null, [` ${SUPERUSUARIOS[1].toUpperCase()} `]: null, 'admin@x.test': null,
    'editor@x.test': ['starbucks', 'altadis'], 'todo@x.test': [], 'mixto@x.test': ['altadis'], 'viewer@x.test': [], 'suspendido@x.test': [],
    'admin-suspendido@x.test': [], 'caducado@x.test': [], 'admin-caducado@x.test': [], 'fecha-rara@x.test': [],
    'vigente@x.test': ['starbucks'], 'sin-fin@x.test': ['starbucks'], 'sin-cliente@x.test': [], 'rol-raro@x.test': [], 'nadie@x.test': [], '': [],
  };
  for (const [email, esperado] of Object.entries(casos)) {
    assert.deepEqual(await clientesPublicables({email, agent: false}, env), esperado, email);
    assert.equal(await emailPuedeGestionar(email, env, 'starbucks'), esperado === null || esperado.includes('starbucks'), email);
  }
  assert.deepEqual(await clientesPublicables({email: 'agentes@x.test', agent: true}, env), []);
  assert.deepEqual(await clientesPublicables({email: SUPERUSUARIOS[1], agent: true}, env), [], 'la sesión de agente, nunca');
  assert.deepEqual(await clientesPublicables(null, env), []);
  // Cliente que no existe en el mapeo: ni siquiera un superusuario.
  const jefe = {email: SUPERUSUARIOS[1]};
  for (const id of ['sneakers-store', 'alsea', 'constructor', '__proto__', '', 'Starbucks', null, ['starbucks']]) assert.equal(await puedeGestionar(jefe, env, id), false, String(id));
  assert.equal(await puedeGestionar(jefe, env, 'starbucks'), true);
  assert.ok(clienteMapeado('admira') && !clienteMapeado('sneakers-store'));
});

test('permisos: a quien conectó se le mira también la suspensión en Admira Studio', async () => {
  const env = {AUTH_DB: crearDirectorio(crearD1(), [{email: ANA, proyectos: ['commercial:starbucks']}])};
  const puede = () => emailPuedeGestionar(' Ana@cliente.test', env, 'starbucks');
  assert.equal(await puede(), true, 'sin ficha en Admira Studio no está suspendida');
  tocar(env, "INSERT INTO pixeria_users VALUES(?,'sub','active',1,1,1,1)", ANA);
  assert.equal(await puede(), true);
  tocar(env, "UPDATE pixeria_users SET status='suspended'");
  assert.equal(await puede(), false);
  tocar(env, 'DROP TABLE pixeria_users');
  await assert.rejects(puede(), /no such table/, 'si no se sabe, lanza');
});

test('permisos: sin base o con la base caída lanza, no responde «nada» ni «todo»; y no hay caché', async () => {
  const session = {email: 'e@x.test'};
  await assert.rejects(clientesPublicables(session, {}));
  await assert.rejects(clientesPublicables({email: SUPERUSUARIOS[1]}, {}));
  await assert.rejects(clientesPublicables(session, {AUTH_DB: crearD1()}), /no such table/);
  const db = crearDirectorio(crearD1(), [{email: 'e@x.test', proyectos: ['commercial:starbucks']}]);
  const env = {AUTH_DB: db};
  assert.equal(await puedeGestionar(session, env, 'starbucks'), true);
  db.fallarCon(new Error('D1 caída'));
  await assert.rejects(puedeGestionar(session, env, 'starbucks'), /D1 caída/);
  await assert.rejects(emailPuedeGestionar('e@x.test', env, 'starbucks'), /D1 caída/);
  db.fallarCon(null);
  db.sqlite.exec("UPDATE admiranext_users SET status='suspended'");
  assert.equal(await puedeGestionar(session, env, 'starbucks'), false);
});

test('piloto: cerrado salvo que la variable admita la red y el cliente', () => {
  const p = (v, red = 'youtube', cliente = 'starbucks') => pilotoAdmite({REDES_PILOTO: v}, red, cliente);
  for (const v of [undefined, '', 'starbucks', '{', 'null', '[]', '{}', '"*"', '{"linkedin":["*"]}', '{"youtube":"*"}', '{"youtube":["altadis"]}', '{"youtube":[]}', {youtube: ['*']}]) {
    assert.equal(p(v), false, JSON.stringify(v));
  }
  assert.equal(p('{"youtube":["starbucks"]}'), true);
  assert.equal(p('{"youtube":["*"]}'), true);
  assert.equal(p('{"youtube":["*"]}', 'toString'), false);
  assert.equal(p('{"youtube":["*"]}', 'youtube', ''), false);
  assert.equal(p('{"youtube":["*"]}', 'youtube', '*'), false);
});

// ------------------------------------------------------------------ estado OAuth

const SID = 'sesion-ana-1';
const estado = (env, extra = {}) => R.crearEstado(env, {email: ANA, sid: SID, cliente: 'starbucks', red: 'youtube', pieza: 'p1', titularEsperado: 'UC1', verificador: 'pkce-claro', ahora: AHORA, ...extra});
const consumir = (env, state, extra = {}) => R.consumirEstado(env, {state, red: 'youtube', email: ANA, sid: SID, ahora: AHORA + 1, ...extra});

test('state: de un solo uso, atado a email, sesión y red, y caduca', async () => {
  const env = entorno();
  const {state, caduca} = await estado(env);
  assert.equal(caduca, AHORA + 10 * MIN);
  const guardado = JSON.stringify(filas(env, 'redes_estados'));
  for (const secreto of [state, SID, 'pkce-claro']) assert.ok(!guardado.includes(secreto), 'en D1 no queda en claro');
  for (const mal of [{email: BEA}, {sid: 'sesion-otra-9'}, {red: 'linkedin'}, {sid: 'corto'}, {ahora: caduca}]) assert.equal(await consumir(env, state, mal), null, JSON.stringify(mal));
  for (const mal of ['', null, undefined, state + 'x']) assert.equal(await consumir(env, mal), null);
  assert.deepEqual(await consumir(env, state, {email: 'ANA@cliente.test'}), {cliente: 'starbucks', pieza: 'p1', titularEsperado: 'UC1', verificador: 'pkce-claro'});
  assert.equal(await consumir(env, state), null, 'segundo uso');
});

test('state: de muchas vueltas simultáneas solo pasa una', async () => {
  const env = entorno();
  const {state} = await estado(env);
  const r = await Promise.all(Array.from({length: 12}, () => consumir(env, state)));
  assert.equal(r.filter(Boolean).length, 1);
});

test('state: sesión sin sid se rechaza, los caducados se borran y sin clave no se guarda el PKCE', async () => {
  const env = entorno();
  for (const sid of ['', undefined, '1234567']) await assert.rejects(estado(env, {sid}), conCodigo('sesion-requerida'));
  await estado(env);
  await estado(env, {ahora: AHORA + HORA});
  assert.equal(filas(env, 'redes_estados').length, 1);
  await assert.rejects(estado({AUTH_DB: env.AUTH_DB}), conCodigo('cifrado-no-configurado'));
  assert.equal(filas(env, 'redes_estados').length, 1);
  const {state} = await estado({AUTH_DB: env.AUTH_DB}, {verificador: '', red: 'linkedin'});
  assert.equal((await consumir(env, state, {red: 'linkedin'})).verificador, '', 'LinkedIn no lleva PKCE');
});

test('esquema: sin base lanza; si falla no se da por preparado; se prepara una vez', async () => {
  await assert.rejects(R.prepararEsquema({}), conCodigo('base-no-disponible', 'reintentar'));
  const env = entorno();
  env.AUTH_DB.fallarCon(new Error('D1 caída'));
  await assert.rejects(R.prepararEsquema(env), /D1 caída/);
  env.AUTH_DB.fallarCon(null);
  await R.prepararEsquema(env);
  const n = env.AUTH_DB.consultas.length;
  await R.prepararEsquema(env);
  assert.equal(env.AUTH_DB.consultas.length, n);
  for (const red of ['tiktok', 'instagram']) await assert.rejects(conectarYoutube(env, {red}), /CHECK/);
});

// ------------------------------------------------------------------ conexiones

test('conexión: credenciales cifradas, destino inactivo y visible solo para quien conectó', async () => {
  const env = entorno();
  const c = await conectarYoutube(env);
  const crudo = JSON.stringify(filas(env, 'redes_conexiones'));
  for (const secreto of ['acceso-A', 'renueva-A', 'sub-1']) assert.ok(!crudo.includes(secreto));
  assert.equal(filas(env, 'redes_conexiones')[0].cuenta_hash, await sha256('sub-1'));

  const [mia] = await R.listarConexiones(env, {cliente: 'starbucks', email: ANA});
  assert.deepEqual(mia, {id: c.id, red: 'youtube', titular: 'Canal UC1', estado: 'activa', caduca: null, propia: true,
    destinos: [{id: c.destinos[0], tipo: 'canal', nombre: 'Canal UC1', avatar: 'https://yt3.ggpht.com/a', url: 'https://youtube.com/UC1', activo: false}]});
  assert.deepEqual(await R.listarConexiones(env, {cliente: 'starbucks', email: BEA}), []);
  assert.equal(await R.cargarDestino(env, {destino: c.destinos[0], email: BEA}), null);
  assert.equal(await R.cargarConexion(env, {conexion: c.id, email: BEA}), null);
  assert.deepEqual(await R.activarDestino(env, {destino: c.destinos[0], activo: true, email: BEA}), {ok: false, error: 'no-existe'});
  assert.deepEqual(await publicar(env, c.destinos[0]), {resultado: 'destino-inactivo'});

  await R.activarDestino(env, {destino: c.destinos[0], activo: true, email: ANA});
  const [suya] = await R.listarConexiones(env, {cliente: 'starbucks', email: BEA});
  assert.ok(suya.propia === false && suya.destinos[0].activo);
  assert.deepEqual(await R.listarConexiones(env, {cliente: 'altadis', email: ANA}), []);
  const cargado = await R.cargarDestino(env, {destino: c.destinos[0], email: BEA});
  assert.equal(cargado.conexion.conectadaPor, ANA);
  assert.deepEqual(await R.abrirCredenciales(env, cargado), {access: 'acceso-A', refresh: 'renueva-A', accesoCaduca: AHORA + HORA, renovacionCaduca: 0, permisos: ['subir'], cuenta: ''});
});

test('perfil personal: ni se ve, ni se usa, ni se desactiva desde otra cuenta', async () => {
  const {env, conexion, destino} = await listo('linkedin');
  assert.deepEqual(await R.listarConexiones(env, {cliente: 'starbucks', email: BEA}), []);
  assert.equal(await R.cargarDestino(env, {destino, email: BEA}), null);
  assert.equal(await R.cargarConexion(env, {conexion, email: BEA}), null);
  assert.deepEqual(await publicar(env, destino, {email: BEA}), {resultado: 'no-existe'});
  assert.equal((await R.activarDestino(env, {destino, activo: false, email: BEA})).ok, false);
  const {publicacion} = await publicar(env, destino);
  assert.equal(await R.cargarPublicacion(env, {publicacion: publicacion.id, email: BEA}), null);
  assert.deepEqual(await R.listarPublicaciones(env, {cliente: 'starbucks', email: BEA}), []);
  assert.equal((await R.listarPublicaciones(env, {cliente: 'starbucks', email: ANA})).length, 1);
  const [c] = await R.listarConexiones(env, {cliente: 'starbucks', email: ANA});
  assert.equal(c.caduca, AHORA + HORA, 'sin token de renovación manda la caducidad del acceso');
});

test('misma cuenta en otro cliente: 409 salvo forzar, también en simultáneo', async () => {
  const env = entorno();
  const a = await conectarYoutube(env), b = await conectarYoutube(env, {cliente: 'altadis', email: BEA});
  assert.notEqual(a.id, b.id);
  const r = await Promise.all([R.activarDestino(env, {destino: a.destinos[0], activo: true, email: ANA}), R.activarDestino(env, {destino: b.destinos[0], activo: true, email: BEA})]);
  assert.equal(r.filter(x => x.ok).length, 1);
  assert.deepEqual(r.find(x => !x.ok), {ok: false, error: 'cuenta-en-otro-cliente'});
  const [perdedor, email] = r[0].ok ? [b, BEA] : [a, ANA];
  assert.equal((await R.activarDestino(env, {destino: perdedor.destinos[0], activo: true, email, forzar: 'true'})).ok, false, 'solo vale true');
  assert.equal((await R.activarDestino(env, {destino: perdedor.destinos[0], activo: true, email, forzar: true})).ok, true);
});

test('misma cuenta en otro cliente: no cuenta la de quien ya no lo gestiona, y deja de estar activa', async () => {
  const env = entorno();
  const a = await conectarYoutube(env), b = await conectarYoutube(env, {cliente: 'altadis', email: BEA});
  const [deAna, deBea] = [a.destinos[0], b.destinos[0]];
  await R.activarDestino(env, {destino: deAna, activo: true, email: ANA});
  const fuera = await R.activasEnOtroCliente(env, {destino: deBea});
  assert.deepEqual(fuera, [{generacion: a.generacion, cliente: 'starbucks', conectadaPor: ANA}]);
  assert.deepEqual(await R.activasEnOtroCliente(env, {destino: deAna}), [], 'la otra no está activa');
  const activas = () => filas(env, 'redes_destinos').filter(f => f.activo).map(f => f.cliente);

  const sinDueno = fuera.map(c => c.generacion);
  assert.equal((await R.activarDestino(env, {destino: deBea, activo: true, email: ANA, sinDueno})).ok, false, 'no es de Ana');
  assert.deepEqual(activas(), ['starbucks'], 'y no ha tocado nada');
  // Si se reconecta entre la consulta y la activación, vuelve a contar.
  await conectarYoutube(env);
  assert.equal((await R.activarDestino(env, {destino: deBea, activo: true, email: BEA, sinDueno})).error, 'cuenta-en-otro-cliente');
  const ahora = (await R.activasEnOtroCliente(env, {destino: deBea})).map(c => c.generacion);
  assert.deepEqual(await R.activarDestino(env, {destino: deBea, activo: true, email: BEA, sinDueno: ahora}), {ok: true});
  assert.deepEqual(activas(), ['altadis'], 'nunca activa en los dos');
});

test('listar lo propio en cualquier cliente y lo que un superusuario no ve', async () => {
  const env = entorno();
  crearDirectorio(env.AUTH_DB);
  const yt = await conectarYoutube(env), li = await conectarLinkedin(env), otra = await conectarYoutube(env, {cliente: 'altadis', canal: 'UC2'});
  assert.deepEqual(await R.listarConexionesPropias(env, {email: ANA}), [
    {id: otra.id, red: 'youtube', cliente: 'altadis', clienteNombre: 'Altadis', titular: 'Canal UC2'},
    {id: yt.id, red: 'youtube', cliente: 'starbucks', clienteNombre: 'Starbucks', titular: 'Canal UC1'},
    {id: li.id, red: 'linkedin', cliente: 'starbucks', clienteNombre: 'Starbucks', titular: 'Ana'}]);
  assert.deepEqual(await R.listarConexionesPropias(env, {email: BEA}), []);
  const noVe = () => R.listarNoVisibles(env, {cliente: 'starbucks', email: BEA, elegibles: ['starbucks', 'altadis']});
  assert.deepEqual(await noVe(), [{id: yt.id, red: 'youtube', conectadaPor: ANA, titular: 'Canal UC1'}, {id: li.id, red: 'linkedin', conectadaPor: ANA, titular: 'Ana'}]);
  await R.activarDestino(env, {destino: yt.destinos[0], activo: true, email: ANA});
  assert.deepEqual((await noVe()).map(c => c.id), [li.id], 'el canal confirmado ya sale en la lista normal');
  assert.deepEqual(await R.listarNoVisibles(env, {cliente: 'starbucks', email: ANA, elegibles: ['starbucks', 'altadis']}), []);
  assert.deepEqual(await R.listarNoVisibles(env, {cliente: '', email: BEA, elegibles: ['starbucks']}),
    [{id: otra.id, red: 'youtube', conectadaPor: ANA, titular: 'Canal UC2', cliente: 'altadis'}], 'un cliente que ya no se puede elegir');
  assert.equal(await R.cargarConexion(env, {conexion: li.id, email: BEA}), null);
  assert.equal((await R.cargarConexion(env, {conexion: li.id, email: BEA, cualquiera: true})).conectadaPor, ANA);
});

test('reconectar: misma fila, generación nueva, conserva activo solo para la misma persona', async () => {
  const {env, conexion, generacion, destino} = await listo();
  await assert.rejects(conectarYoutube(env, {canal: 'UC2', titularEsperado: 'UC1'}), conCodigo('otra-cuenta', 'fallo'));
  assert.equal(filas(env, 'redes_conexiones').length, 1);
  await R.marcarReconectar(env, {conexion, generacion});
  assert.deepEqual(await publicar(env, destino), {resultado: 'conexion-caducada'});
  const dos = await conectarYoutube(env, {titularEsperado: 'UC1', canje: canje({access: 'acceso-B'})});
  assert.equal(dos.id, conexion);
  assert.notEqual(dos.generacion, generacion);
  let d = await R.cargarDestino(env, {destino, email: ANA});
  assert.ok(d.destino.activo && d.conexion.estado === 'activa');
  assert.equal((await R.abrirCredenciales(env, d)).access, 'acceso-B');
  assert.equal(await R.marcarReconectar(env, {conexion, generacion}), false, 'la generación vieja ya no manda');

  await conectarYoutube(env, {email: BEA});
  d = await R.cargarDestino(env, {destino, email: BEA});
  assert.ok(!d.destino.activo && d.conexion.conectadaPor === BEA);
  assert.equal(await R.cargarDestino(env, {destino, email: ANA}), null);
});

test('dos vueltas simultáneas de la misma cuenta dejan una conexión que se puede descifrar', async () => {
  const env = entorno();
  await Promise.all([conectarYoutube(env, {canje: canje({access: 'uno'})}), conectarYoutube(env, {canje: canje({access: 'dos'})})]);
  assert.equal(filas(env, 'redes_conexiones').length, 1);
  assert.equal(filas(env, 'redes_destinos').length, 1);
  const [c] = await R.listarConexiones(env, {cliente: 'starbucks', email: ANA});
  assert.match((await R.abrirCredenciales(env, {conexion: await R.cargarConexion(env, {conexion: c.id, email: ANA})})).access, /^(uno|dos)$/);
});

test('renovar: guarda el token nuevo, pero no pisa una reconexión ni resucita una desconexión', async () => {
  const {env, conexion, generacion, destino} = await listo();
  const fila = {conexion, cliente: 'starbucks', red: 'youtube', generacion};
  assert.equal(await R.guardarCredenciales(env, {...fila, canje: canje({access: 'nuevo'})}), true);
  assert.equal((await R.abrirCredenciales(env, await R.cargarDestino(env, {destino, email: ANA}))).access, 'nuevo');
  await conectarYoutube(env, {canje: canje({access: 'reconectado'})});
  assert.equal(await R.guardarCredenciales(env, {...fila, canje: canje({access: 'tarde'})}), false);
  assert.equal((await R.abrirCredenciales(env, await R.cargarDestino(env, {destino, email: ANA}))).access, 'reconectado');
  await R.desconectar(env, {conexion, cliente: 'starbucks'});
  assert.equal(await R.guardarCredenciales(env, {...fila, canje: canje()}), false);
  assert.equal(filas(env, 'redes_conexiones').length, 0);
});

test('token copiado a la fila de otro cliente u otra red no se descifra', async () => {
  const env = entorno();
  const a = await conectarYoutube(env), b = await conectarYoutube(env, {cliente: 'altadis'}), l = await conectarLinkedin(env);
  const robado = filas(env, 'redes_conexiones').find(f => f.id === a.id).credenciales;
  for (const otra of [b.id, l.id]) {
    tocar(env, 'UPDATE redes_conexiones SET credenciales=? WHERE id=?', robado, otra);
    const conexion = await R.cargarConexion(env, {conexion: otra, email: ANA});
    await assert.rejects(R.abrirCredenciales(env, {conexion}), conCodigo('conexion-caducada', 'reconectar'));
    await assert.rejects(R.abrirCredenciales({AUTH_DB: env.AUTH_DB}, {conexion}), conCodigo('cifrado-no-configurado'));
  }
});

test('otras conexiones de la misma cuenta de Google', async () => {
  const env = entorno();
  const a = await conectarYoutube(env);
  const cuentaHash = await sha256('sub-1');
  const hay = (h = cuentaHash) => R.hayOtrasConexiones(env, {red: 'youtube', cuentaHash: h, excepto: a.id});
  assert.equal(await hay(), false);
  await conectarYoutube(env, {cliente: 'altadis', canal: 'UC9', canje: canje({cuenta: 'sub-2'})});
  assert.equal(await hay(), false, 'otra cuenta');
  assert.equal(await hay(''), true, 'sin saber la cuenta no se puede descartar');
  await conectarYoutube(env, {cliente: 'altadis', canal: 'UC2'});
  assert.equal(await hay(), true);
  assert.equal(await R.hayOtrasConexiones(env, {red: 'linkedin', cuentaHash, excepto: a.id}), false, 'otra red');
});

// ------------------------------------------------------------------ publicar

test('publicar: dos simultáneos dan una sola fila y ambos reciben la misma', async () => {
  const {env, destino} = await listo();
  const r = await Promise.all(Array.from({length: 8}, () => publicar(env, destino)));
  assert.equal(r.filter(x => x.resultado === 'creada').length, 1);
  assert.equal(r.filter(x => x.resultado === 'existente').length, 7);
  assert.equal(new Set(r.map(x => x.publicacion.id)).size, 1);
  assert.equal(filas(env, 'redes_publicaciones').length, 1);
  assert.deepEqual(r[0].publicacion, {id: r[0].publicacion.id, red: 'youtube', destino, destinoNombre: 'Canal UC1', pieza: 'p1', estado: 'en_curso', fase: 'abrir',
    enviados: 0, total: 1000, url: '', error: '', aviso: '', creada: AHORA, esperar_ms: 0});
  for (const mala of [{...PIEZA, bytes: 0}, {...PIEZA, url: ''}, null]) await assert.rejects(publicar(env, destino, {pieza: mala}), TypeError);
});

const piezaN = n => ({...PIEZA, id: 'n' + n});

test('topes de YouTube: 20 por cliente aunque lleguen a la vez, y las aperturas cuentan', async () => {
  const {env, destino} = await listo();
  const r = await Promise.all(Array.from({length: 30}, (_, i) => publicar(env, destino, {pieza: piezaN(i)})));
  assert.equal(r.filter(x => x.resultado === 'creada').length, 20);
  assert.equal(r.filter(x => x.resultado === 'tope-diario').length, 10);
  const una = r.find(x => x.resultado === 'creada').publicacion;
  assert.equal((await publicar(env, destino, {pieza: piezaN(Number(una.pieza.slice(1)))})).resultado, 'existente', 'un doble clic con el tope lleno no es un error');
  assert.equal((await publicar(env, destino, {pieza: piezaN(99), ahora: AHORA + 24 * HORA})).resultado, 'creada', 'a las 24 h vuelve a haber sitio');

  const otro = await listo();
  for (let i = 0; i < 18; i++) await publicar(otro.env, otro.destino, {pieza: piezaN(i)});
  tocar(otro.env, "UPDATE redes_publicaciones SET aperturas=3 WHERE pieza_id='n0'");
  assert.equal((await publicar(otro.env, otro.destino, {pieza: piezaN(50)})).resultado, 'tope-diario');
});

test('topes de YouTube: 90 en total entre todos los clientes', async () => {
  const {env, destino} = await listo();
  await publicar(env, destino);
  tocar(env, "UPDATE redes_publicaciones SET cliente='altadis', aperturas=89");
  assert.equal((await publicar(env, destino, {pieza: piezaN(1)})).resultado, 'creada');
  assert.equal((await publicar(env, destino, {pieza: piezaN(2)})).resultado, 'tope-diario');
});

test('topes de LinkedIn: 10 por persona y 20 por cliente, sin mezclarse con YouTube', async () => {
  const {env, destino} = await listo('linkedin');
  const yt = await conectarYoutube(env);
  await R.activarDestino(env, {destino: yt.destinos[0], activo: true, email: ANA});
  for (let i = 0; i < 15; i++) assert.equal((await publicar(env, yt.destinos[0], {pieza: piezaN(i)})).resultado, 'creada');
  const r = await Promise.all(Array.from({length: 13}, (_, i) => publicar(env, destino, {pieza: piezaN(i)})));
  assert.equal(r.filter(x => x.resultado === 'creada').length, 10);
  tocar(env, "UPDATE redes_publicaciones SET email='x'||rowid||'@x.test' WHERE red='linkedin'");
  const s = await Promise.all(Array.from({length: 13}, (_, i) => publicar(env, destino, {pieza: piezaN(100 + i)})));
  assert.equal(s.filter(x => x.resultado === 'creada').length, 10);
  tocar(env, "UPDATE redes_publicaciones SET email='y'||rowid||'@x.test' WHERE red='linkedin'");
  assert.equal((await publicar(env, destino, {pieza: piezaN(200)})).resultado, 'tope-diario', '20 por cliente');
});

test('repetir: solo lo ya publicado, dos clics no duplican y con el tope lleno no se pierde la vigente', async () => {
  const {env, destino} = await listo();
  const {publicacion: {id}} = await publicar(env, destino);
  assert.equal((await publicar(env, destino, {repetir: id})).resultado, 'existente', 'en curso no se repite');
  tocar(env, "UPDATE redes_publicaciones SET estado='dudoso'");
  assert.equal((await publicar(env, destino, {repetir: id})).resultado, 'existente', 'dudosa tampoco');
  tocar(env, "UPDATE redes_publicaciones SET estado='publicado', aperturas=20");
  assert.equal((await publicar(env, destino, {repetir: id})).resultado, 'tope-diario');
  assert.equal(filas(env, 'redes_publicaciones')[0].vigente, 1);
  tocar(env, 'UPDATE redes_publicaciones SET aperturas=1');
  assert.equal((await publicar(env, destino, {repetir: 'otro-id'})).resultado, 'existente');
  const r = await Promise.all([publicar(env, destino, {repetir: id}), publicar(env, destino, {repetir: id})]);
  assert.deepEqual(r.map(x => x.resultado).sort(), ['creada', 'existente']);
  assert.equal(r[0].publicacion.id, r[1].publicacion.id);
  assert.equal(filas(env, 'redes_publicaciones').length, 2);
  assert.equal(filas(env, 'redes_publicaciones').filter(f => f.vigente).length, 1);
});

// ------------------------------------------------------------------ avanzar

test('turno: uno solo a la vez, respeta siguiente_en y se recupera al vencer', async () => {
  const {env, publicacion} = await enCurso();
  const t = await Promise.all(Array.from({length: 6}, () => R.tomarTurno(env, {publicacion, ahora: AHORA})));
  assert.deepEqual(t.filter(Boolean), [AHORA + 2 * MIN]);
  assert.equal((await ver(env, publicacion)).esperar_ms, 2000);
  const carga = await R.cargarParaAvanzar(env, {publicacion, turno: t.find(Boolean)});
  assert.equal(await R.guardarPaso(env, {carga, paso: {fase: 'subir', esperarMs: 5000, subida: {uri: 'https://subida.test/SECRETA'}}, ahora: AHORA}), true);
  assert.equal(await R.tomarTurno(env, {publicacion, ahora: AHORA + 4999}), null);
  assert.equal((await ver(env, publicacion, ANA, AHORA + 1000)).esperar_ms, 4000);
  const turno = await R.tomarTurno(env, {publicacion, ahora: AHORA + 5000});
  assert.ok(turno);
  const despues = await R.tomarTurno(env, {publicacion, ahora: turno});
  assert.ok(despues > turno, 'vencido, lo toma otro');
  assert.equal(await R.guardarPaso(env, {carga: {...carga, turno}, paso: {fase: 'finalizar'}, ahora: turno}), false, 'el que llega tarde no escribe');
  assert.equal(await R.anotarError(env, {publicacion, turno, error: new ErrorRed('x', 'fallo')}), false);
  assert.equal((await ver(env, publicacion)).fase, 'subir');
  assert.equal(await R.soltarTurno(env, {publicacion, turno: despues}), true);
  assert.ok(await R.tomarTurno(env, {publicacion, ahora: turno}));
});

test('cargar para avanzar: forma completa y subida cifrada atada a la publicación', async () => {
  const {env, conexion, destino, publicacion} = await enCurso();
  let turno = await R.tomarTurno(env, {publicacion, ahora: AHORA});
  let carga = await R.cargarParaAvanzar(env, {publicacion, turno});
  assert.deepEqual(carga.publicacion, {id: publicacion, cliente: 'starbucks', red: 'youtube', email: ANA, fase: 'abrir', enviados: 0, partes: [], consultas: 0, aperturas: 0,
    creada: AHORA, faseDesde: AHORA, campos: CAMPOS, idExterno: '', url: ''});
  assert.deepEqual(carga.pieza, {...PIEZA, tipo: 'video'});
  assert.ok(carga.conexion.id === conexion && carga.destino.id === destino && carga.destino.idExterno === 'UC1');
  assert.equal((await R.abrirCredenciales(env, carga)).access, 'acceso-A');
  assert.equal(await R.abrirSubida(env, carga), null);
  assert.equal(await R.cargarParaAvanzar(env, {publicacion, turno: turno + 1}), null, 'exige el turno');

  await R.guardarPaso(env, {carga, paso: {fase: 'subir', enviados: 10, partes: ['e1'], subida: {uri: 'https://subida.test/SECRETA'}}, ahora: AHORA + 5});
  assert.ok(!JSON.stringify(filas(env, 'redes_publicaciones')).includes('SECRETA'));
  turno = await R.tomarTurno(env, {publicacion, ahora: AHORA + 6});
  carga = await R.cargarParaAvanzar(env, {publicacion, turno});
  assert.deepEqual([carga.publicacion.enviados, carga.publicacion.partes, carga.publicacion.faseDesde], [10, ['e1'], AHORA + 5]);
  assert.deepEqual(await R.abrirSubida(env, carga), {uri: 'https://subida.test/SECRETA'});
  await assert.rejects(R.abrirSubida(env, {...carga, publicacion: {...carga.publicacion, id: 'otra'}}), conCodigo('subida-caducada', 'reabrir'));
  await assert.rejects(R.guardarPaso(env, {carga, paso: {}}), TypeError);
});

test('punteros cruzados entre clientes, redes, destino o generación: no cargan', async () => {
  const cruces = {
    'conexión de otro cliente': (env, x) => tocar(env, 'UPDATE redes_publicaciones SET conexion_id=?', x.b.id),
    'destino de otro cliente': (env, x) => tocar(env, 'UPDATE redes_publicaciones SET destino_id=?', x.b.destinos[0]),
    'publicación apuntando entera a otro cliente': (env, x) => tocar(env, 'UPDATE redes_publicaciones SET conexion_id=?, destino_id=?, generacion=?', x.b.id, x.b.destinos[0], x.b.generacion),
    'destino que apunta a la conexión ajena': (env, x) => {
      tocar(env, 'UPDATE redes_destinos SET conexion_id=? WHERE id=?', x.b.id, x.destino);
      tocar(env, 'UPDATE redes_publicaciones SET conexion_id=?, generacion=?', x.b.id, x.b.generacion);
    },
    'otra red': env => tocar(env, "UPDATE redes_publicaciones SET red='linkedin'"),
    'otra generación': env => tocar(env, "UPDATE redes_publicaciones SET generacion='otra'"),
    'destino inactivo': env => tocar(env, 'UPDATE redes_destinos SET activo=0'),
  };
  for (const [nombre, cruzar] of Object.entries(cruces)) {
    const x = await enCurso();
    x.b = await conectarYoutube(x.env, {cliente: 'altadis', canal: 'UC7'});
    await R.activarDestino(x.env, {destino: x.b.destinos[0], activo: true, email: ANA});
    const turno = await R.tomarTurno(x.env, {publicacion: x.publicacion, ahora: AHORA});
    assert.ok(await R.cargarParaAvanzar(x.env, {publicacion: x.publicacion, turno}), nombre);
    cruzar(x.env, x);
    assert.equal(await R.cargarParaAvanzar(x.env, {publicacion: x.publicacion, turno}), null, nombre);
    const motivo = await R.cerrarNoCargable(x.env, {publicacion: x.publicacion, turno});
    assert.equal(motivo, {'otra generación': 'conexion-caducada', 'destino inactivo': 'destino-inactivo'}[nombre] || 'cuenta-desconectada', nombre);
    const [f] = filas(x.env, 'redes_publicaciones');
    assert.deepEqual([f.estado, f.vigente, f.error], ['fallido', 0, motivo], nombre);
  }
  // El perfil personal de Ana no sirve a una publicación hecha por otra persona.
  const li = await enCurso('linkedin');
  const suyo = await R.tomarTurno(li.env, {publicacion: li.publicacion, ahora: AHORA});
  assert.ok(await R.cargarParaAvanzar(li.env, {publicacion: li.publicacion, turno: suyo}));
  tocar(li.env, 'UPDATE redes_publicaciones SET email=?', BEA);
  assert.equal(await R.cargarParaAvanzar(li.env, {publicacion: li.publicacion, turno: suyo}), null);
  // También al publicar: un destino de Starbucks que apunta a la conexión de Altadis no sirve.
  const {env, destino} = await listo();
  const b = await conectarYoutube(env, {cliente: 'altadis', canal: 'UC7'});
  tocar(env, 'UPDATE redes_destinos SET conexion_id=? WHERE id=?', b.id, destino);
  assert.deepEqual(await publicar(env, destino), {resultado: 'no-existe'});
  // Aunque se fuerce la carga, los datos autenticados usan el cliente de la publicación.
  const conexion = await R.cargarConexion(env, {conexion: b.id, email: ANA});
  await assert.rejects(R.abrirCredenciales(env, {conexion, publicacion: {cliente: 'starbucks', red: 'youtube'}}), conCodigo('conexion-caducada'));
});

test('desconectar: cierra lo que estaba en curso, vacía los datos y reconectar no lo revive', async () => {
  const {env, conexion, destino, publicacion} = await enCurso();
  const turno = await R.tomarTurno(env, {publicacion, ahora: AHORA});
  const carga = await R.cargarParaAvanzar(env, {publicacion, turno});
  const hecha = (await publicar(env, destino, {pieza: piezaN(1)})).publicacion.id;
  tocar(env, "UPDATE redes_publicaciones SET estado='publicado', id_externo='vid', url='https://youtu.be/vid' WHERE id=?", hecha);
  const ajena = await conectarYoutube(env, {cliente: 'altadis', canal: 'UC7'});

  assert.equal(await R.desconectar(env, {conexion, cliente: 'altadis'}), false, 'con otro cliente no toca nada');
  assert.equal(filas(env, 'redes_conexiones').length, 2);
  // Sin clave también se puede desconectar.
  assert.equal(await R.desconectar({AUTH_DB: env.AUTH_DB}, {conexion, cliente: 'starbucks', ahora: AHORA}), true);
  assert.deepEqual(filas(env, 'redes_conexiones').map(f => f.id), [ajena.id]);
  assert.deepEqual(filas(env, 'redes_destinos').map(f => f.id), ajena.destinos);
  for (const f of filas(env, 'redes_publicaciones')) assert.deepEqual([f.texto, f.subida, f.url, f.id_externo, f.ocupada_hasta], ['{}', null, null, null, 0]);
  const v = await ver(env, publicacion);
  assert.deepEqual([v.estado, v.error], ['fallido', 'cuenta-desconectada']);
  assert.equal(filas(env, 'redes_publicaciones').find(f => f.id === publicacion).vigente, 0);
  assert.equal((await ver(env, hecha)).estado, 'publicado');

  assert.equal(await R.guardarPaso(env, {carga, paso: {fase: 'subir'}, ahora: AHORA}), false, 'el paso que estaba a medias no escribe');
  const dos = await conectarYoutube(env);
  assert.equal(dos.id, conexion, 'mismos ids al reconectar');
  assert.equal((await R.cargarDestino(env, {destino, email: ANA})).destino.activo, false, 'hay que volver a confirmarla');
  await R.activarDestino(env, {destino, activo: true, email: ANA});
  assert.equal(await R.tomarTurno(env, {publicacion, ahora: AHORA + HORA}), null);
  assert.equal(await R.cargarParaAvanzar(env, {publicacion, turno}), null);
  assert.equal((await publicar(env, destino)).resultado, 'creada', 'lo fallido se puede volver a publicar');
  assert.equal((await publicar(env, destino, {pieza: piezaN(1)})).resultado, 'existente', 'lo ya publicado sigue contando');
});

test('reconectar cierra lo que estaba en curso sin ocultar lo que ya salió', async () => {
  const yt = await enCurso();
  const procesando = (await publicar(yt.env, yt.destino, {pieza: piezaN(1)})).publicacion.id;
  tocar(yt.env, "UPDATE redes_publicaciones SET fase='procesar', id_externo='vid', url='https://youtu.be/vid' WHERE id=?", procesando);
  await conectarYoutube(yt.env);
  assert.deepEqual([(await ver(yt.env, yt.publicacion)).estado, (await ver(yt.env, yt.publicacion)).error], ['fallido', 'conexion-caducada']);
  const v = await ver(yt.env, procesando);
  assert.deepEqual([v.estado, v.error, v.aviso, v.url], ['publicado', '', 'sigue-procesando', 'https://youtu.be/vid']);

  const li = await enCurso('linkedin');
  tocar(li.env, "UPDATE redes_publicaciones SET fase='creando'");
  await conectarLinkedin(li.env);
  assert.equal((await ver(li.env, li.publicacion)).estado, 'dudoso');
});

test('cerrar sin saber si el último trozo llegó: dudoso, y no se puede volver a subir sin preguntar', async () => {
  const cerrar = {
    reconectar: x => conectarYoutube(x.env),
    desconectar: x => R.desconectar(x.env, {conexion: x.conexion, cliente: 'starbucks', ahora: AHORA}),
    async desactivar(x) {
      await R.activarDestino(x.env, {destino: x.destino, activo: false, email: ANA});
      await R.cerrarNoCargable(x.env, {publicacion: x.publicacion, turno: await R.tomarTurno(x.env, {publicacion: x.publicacion, ahora: AHORA}), ahora: AHORA});
    },
  };
  // [bytes de la pieza, enviados, fase, estado esperado]
  const casos = [[1000, 0, 'subir', 'dudoso'], [2 * TROZO_YOUTUBE, TROZO_YOUTUBE, 'subir', 'dudoso'],
    [2 * TROZO_YOUTUBE + 1, TROZO_YOUTUBE, 'subir', 'fallido'], [1000, 0, 'abrir', 'fallido']];
  for (const [nombre, hacer] of Object.entries(cerrar)) {
    for (const [bytes, enviados, fase, estado] of casos) {
      const x = await enCurso();
      tocar(x.env, 'UPDATE redes_publicaciones SET pieza_bytes=?, enviados=?, fase=?', bytes, enviados, fase);
      await hacer(x);
      const [f] = filas(x.env, 'redes_publicaciones');
      assert.deepEqual([f.estado, f.vigente], [estado, estado === 'dudoso' ? 1 : 0], `${nombre} ${bytes}-${enviados} ${fase}`);
    }
  }
});

test('desconectar no da por fallido lo que ya está publicado o pudo salir', async () => {
  // [red, SQL previo, estado, error, aviso]
  for (const [red, previo, estado, error, aviso] of [
    ['youtube', "fase='procesar', id_externo='vid', url='https://youtu.be/vid'", 'publicado', '', 'sigue-procesando'],
    ['linkedin', "fase='creando'", 'dudoso', 'cuenta-desconectada', ''],
  ]) {
    const x = await enCurso(red);
    tocar(x.env, `UPDATE redes_publicaciones SET ${previo}`);
    assert.equal(await R.desconectar(x.env, {conexion: x.conexion, cliente: 'starbucks', ahora: AHORA}), true);
    const v = await ver(x.env, x.publicacion);
    assert.deepEqual([v.estado, v.error, v.aviso, v.url], [estado, error, aviso, ''], red);
    assert.equal(filas(x.env, 'redes_publicaciones')[0].id_externo, null, 'los datos de la cuenta se borran igual');
    // Al volver a conectar la misma cuenta, sigue contando.
    await (red === 'youtube' ? conectarYoutube(x.env) : conectarLinkedin(x.env));
    await R.activarDestino(x.env, {destino: x.destino, activo: true, email: ANA});
    assert.equal((await publicar(x.env, x.destino)).resultado, 'existente', red);
  }
});

test('publicado pero apuntado tarde: corrige lo cerrado, y nada más', async () => {
  const paso = {fase: 'procesar', idExterno: 'vid', url: 'https://youtu.be/vid'};
  const x = await enCurso(), tarde = extra => R.anotarPublicadoTarde(x.env, {publicacion: x.publicacion, paso, ahora: AHORA, ...extra});
  const fila = () => filas(x.env, 'redes_publicaciones').find(f => f.id === x.publicacion);
  assert.equal(await tarde(), false, 'en curso la lleva otra pestaña');
  tocar(x.env, "UPDATE redes_publicaciones SET estado='fallido', vigente=0, error='conexion-caducada'");
  assert.equal(await tarde(), true);
  assert.deepEqual([fila().estado, fila().vigente, fila().error, fila().url, fila().aviso], ['publicado', 1, null, 'https://youtu.be/vid', 'sigue-procesando']);
  assert.equal(await tarde(), false, 'ya estaba');

  // Entre tanto se publicó otra vez: no puede haber dos vigentes.
  tocar(x.env, "UPDATE redes_publicaciones SET estado='fallido', vigente=0");
  const otra = await publicar(x.env, x.destino);
  assert.equal(otra.resultado, 'creada');
  assert.equal(await tarde(), true);
  assert.deepEqual([fila().estado, fila().vigente], ['publicado', 0]);

  // Desconectada: se dice que salió, pero no se vuelve a guardar lo que se borró.
  tocar(x.env, 'DELETE FROM redes_publicaciones WHERE id<>?', x.publicacion);
  tocar(x.env, "UPDATE redes_publicaciones SET estado='dudoso', texto='{}', url=NULL, id_externo=NULL");
  await tarde({paso: {publicado: true, idExterno: 'p', url: 'https://x.test/p', aviso: 'sin-enlace'}});
  assert.deepEqual([fila().estado, fila().url, fila().id_externo, fila().aviso], ['publicado', null, null, 'sin-enlace']);
});

test('crear en LinkedIn: se anota antes, y un corte deja dudoso, nunca otro intento', async () => {
  const {env, publicacion} = await enCurso('linkedin');
  const turno = await R.tomarTurno(env, {publicacion, ahora: AHORA});
  await R.marcarCreando(env, {publicacion, turno, ahora: AHORA + 1});
  assert.equal((await ver(env, publicacion)).fase, 'creando');
  await assert.rejects(R.marcarCreando(env, {publicacion, turno: turno + 1, ahora: AHORA}), conCodigo('turno-perdido', 'reintentar'));
  await assert.rejects(R.marcarCreando(env, {publicacion, turno, ahora: turno}), conCodigo('turno-perdido'));
  assert.equal(await R.tomarTurno(env, {publicacion, ahora: turno - 1}), null);
  assert.equal((await ver(env, publicacion)).estado, 'en_curso');
  assert.equal(await R.tomarTurno(env, {publicacion, ahora: turno}), null);
  const v = await ver(env, publicacion);
  assert.deepEqual([v.estado, v.error], ['dudoso', 'resultado-desconocido']);
  assert.equal((await publicar(env, v.destino)).resultado, 'existente', 'dudosa bloquea publicar otra vez');

  assert.equal(await R.resolverDudosa(env, {publicacion, accion: 'otra'}), false);
  assert.equal(await R.resolverDudosa(env, {publicacion, accion: 'descartar'}), true);
  assert.equal(await R.resolverDudosa(env, {publicacion, accion: 'publicado'}), false, 'ya resuelta');
  assert.equal((await publicar(env, v.destino)).resultado, 'creada');
});

test('anotarError: cada clase deja el estado que le toca', async () => {
  // [red, SQL previo, error, estado esperado]
  const casos = [
    ['linkedin', "fase='creando'", new ErrorRed('limite', 'limite'), {estado: 'en_curso', fase: 'crear', aviso: 'limite-diario', siguiente_en: AHORA + HORA, vigente: 1}],
    ['youtube', "fase='abrir', aperturas=1", new ErrorRed('cuota-youtube', 'limite'), {estado: 'en_curso', fase: 'abrir', aperturas: 0, aviso: 'limite-diario'}],
    ['linkedin', "fase='procesar', aperturas=1", new ErrorRed('limite', 'limite'), {estado: 'en_curso', fase: 'procesar', aperturas: 1}],
    ['youtube', "fase='subir', enviados=5", new ErrorRed('red', 'reintentar'), {estado: 'en_curso', fase: 'subir', enviados: 5, siguiente_en: AHORA + 2000, error: null}],
    ['linkedin', "fase='creando'", new ErrorRed('red', 'reintentar'), {estado: 'dudoso', error: 'red', vigente: 1}],
    ['linkedin', "fase='creando'", new TypeError('fallo nuestro'), {estado: 'dudoso', error: 'error-interno', vigente: 1}],
    ['youtube', "fase='subir'", new TypeError('fallo nuestro'), {estado: 'en_curso', fase: 'subir'}],
    ['linkedin', "fase='creando'", new ErrorRed('rechazado', 'fallo'), {estado: 'fallido', error: 'rechazado', vigente: 0}],
    ['linkedin', "fase='creando'", new ErrorRed('sin-respuesta', 'dudoso'), {estado: 'dudoso', error: 'sin-respuesta', vigente: 1}],
    ['linkedin', "fase='subir', aperturas=1, enviados=9, partes='[\"a\"]', subida='x'", new ErrorRed('subida-caducada', 'reabrir'), {estado: 'en_curso', fase: 'abrir', enviados: 0, partes: '[]', subida: null}],
    ['linkedin', "fase='subir', aperturas=3", new ErrorRed('subida-caducada', 'reabrir'), {estado: 'fallido', error: 'subida-caducada', vigente: 0}],
    ['youtube', `fase='subir', pieza_bytes=${TROZO_YOUTUBE + 1}`, new ErrorRed('conexion-caducada', 'reconectar'), {estado: 'fallido', error: 'conexion-caducada', vigente: 0}],
    // Queda un solo trozo, que pudo llegar sin que se viera la respuesta: el vídeo puede estar en el canal.
    ['youtube', "fase='subir'", new ErrorRed('conexion-caducada', 'reconectar'), {estado: 'dudoso', error: 'conexion-caducada', vigente: 1}],
    ['linkedin', "fase='creando'", new ErrorRed('conexion-caducada', 'reconectar'), {estado: 'fallido', error: 'conexion-caducada', vigente: 0}],
    // Un 5xx al abrir no gasta apertura; un corte sí, porque no se sabe.
    ['youtube', "fase='abrir', aperturas=2", new ErrorRed('youtube-no-disponible', 'reintentar'), {estado: 'en_curso', aperturas: 1, siguiente_en: AHORA + 2000}],
    ['linkedin', "fase='abrir', aperturas=2", new ErrorRed('linkedin-no-disponible', 'reintentar'), {estado: 'en_curso', aperturas: 1}],
    ['youtube', "fase='abrir', aperturas=2", new ErrorRed('red', 'reintentar'), {estado: 'en_curso', aperturas: 2}],
    ['youtube', "fase='subir', aperturas=2", new ErrorRed('youtube-no-disponible', 'reintentar'), {estado: 'en_curso', aperturas: 2, consultas: 0}],
    // Procesando, cada tropiezo alarga la espera.
    ['youtube', "fase='procesar', id_externo='vid'", new ErrorRed('youtube-no-disponible', 'reintentar'), {estado: 'en_curso', consultas: 1, siguiente_en: AHORA + 30_000}],
    ['youtube', "fase='procesar', id_externo='vid', consultas=1", new ErrorRed('red', 'reintentar'), {consultas: 2, siguiente_en: AHORA + MIN}],
    ['linkedin', "fase='procesar', consultas=7", new ErrorRed('red', 'reintentar'), {consultas: 8, siguiente_en: AHORA + 2 * MIN}],
    // Pasada una hora se deja de preguntar, aunque lo que falle sea renovar el permiso y no se llegue al proveedor.
    ['youtube', `fase='procesar', id_externo='vid', fase_desde=${AHORA - HORA + 1}`, new ErrorRed('red', 'reintentar'), {estado: 'en_curso', consultas: 1}],
    ['youtube', `fase='procesar', id_externo='vid', fase_desde=${AHORA - HORA}`, new ErrorRed('red', 'reintentar'), {estado: 'publicado', fase: 'procesar', id_externo: 'vid', aviso: 'sigue-procesando', error: null, vigente: 1, siguiente_en: 0}],
    ['youtube', "fase='procesar', id_externo='vid'", new ErrorRed('conexion-caducada', 'reconectar'), {estado: 'publicado', error: null, aviso: 'sigue-procesando', vigente: 1}],
    ['youtube', "fase='procesar', id_externo='vid'", new ErrorRed('video-rechazado', 'fallo'), {estado: 'fallido', error: 'video-rechazado', vigente: 0}],
  ];
  for (const [red, previo, error, esperado] of casos) {
    const {env, publicacion} = await enCurso(red);
    const turno = await R.tomarTurno(env, {publicacion, ahora: AHORA});
    tocar(env, `UPDATE redes_publicaciones SET ${previo}`);
    const caso = `${previo} + ${error.clase || error.name}`;
    assert.equal(await R.anotarError(env, {publicacion, turno, error, ahora: AHORA}), true, caso);
    const [f] = filas(env, 'redes_publicaciones');
    for (const [campo, valor] of Object.entries(esperado)) assert.equal(f[campo], valor, `${caso}: ${campo}`);
    assert.equal(f.ocupada_hasta, 0, caso);
  }
});

test('anotarError: no devuelve una apertura que en esa vuelta no se gastó', async () => {
  for (const error of [new ErrorRed('youtube-no-disponible', 'reintentar'), new ErrorRed('cuota-youtube', 'limite')]) {
    const {env, publicacion} = await enCurso();
    tocar(env, 'UPDATE redes_publicaciones SET aperturas=2');
    await R.anotarError(env, {publicacion, turno: await R.tomarTurno(env, {publicacion, ahora: AHORA}), error, aperturaContada: false, ahora: AHORA});
    assert.equal(filas(env, 'redes_publicaciones')[0].aperturas, 2, error.clase);
  }
});

test('aperturas: tres como mucho, y consultas cuenta los pasos seguidos en procesar', async () => {
  const {env, publicacion} = await enCurso();
  const turno = await R.tomarTurno(env, {publicacion, ahora: AHORA});
  for (let i = 0; i < 3; i++) await R.contarApertura(env, {publicacion, turno});
  await assert.rejects(R.contarApertura(env, {publicacion, turno}), conCodigo('demasiados-intentos', 'fallo'));
  await assert.rejects(R.contarApertura(env, {publicacion, turno: 1}), conCodigo('turno-perdido', 'reintentar'));
  await R.soltarTurno(env, {publicacion, turno});

  let ahora = AHORA;
  const paso = async p => {
    const t = await R.tomarTurno(env, {publicacion, ahora});
    const carga = await R.cargarParaAvanzar(env, {publicacion, turno: t});
    await R.guardarPaso(env, {carga, paso: p, ahora: ahora++});
    return carga.publicacion.consultas;
  };
  await paso({fase: 'procesar', idExterno: 'vid', url: 'https://youtu.be/vid', aviso: 'x'});
  assert.equal((await ver(env, publicacion)).aviso, 'x');
  assert.equal(await paso({fase: 'procesar'}), 0);
  assert.equal((await ver(env, publicacion)).aviso, '', 'el aviso no se queda pegado');
  assert.equal(await paso({fase: 'procesar'}), 1);
  assert.equal(filas(env, 'redes_publicaciones')[0].consultas, 2);
  await paso({fase: 'procesar', publicado: true, aviso: 'sigue-procesando', esperarMs: 500});
  const v = await ver(env, publicacion);
  assert.deepEqual([v.estado, v.fase, v.url, v.aviso, v.esperar_ms], ['publicado', 'publicado', 'https://youtu.be/vid', 'sigue-procesando', 0]);
});

test('listar: publicaciones por cliente y pieza, y clientes según permisos', async () => {
  const {env, destino} = await listo();
  for (let i = 0; i < 4; i++) await publicar(env, destino, {pieza: piezaN(i), ahora: AHORA + i});
  const lista = extra => R.listarPublicaciones(env, {cliente: 'starbucks', email: BEA, ...extra});
  assert.deepEqual((await lista({limite: 3})).map(p => p.pieza), ['n3', 'n2', 'n1']);
  assert.deepEqual((await lista({pieza: 'n2'})).map(p => p.pieza), ['n2']);
  assert.deepEqual(await lista({cliente: 'altadis'}), []);
  assert.ok(!JSON.stringify(await lista()).includes(ANA), 'la vista no lleva emails');

  await assert.rejects(R.listarClientes(env, null), /no such table/);
  crearDirectorio(env.AUTH_DB);
  assert.deepEqual((await R.listarClientes(env, null)).map(c => c.id), ['admira', 'altadis', 'starbucks']);
  assert.deepEqual(await R.listarClientes(env, ['starbucks']), [{id: 'starbucks', nombre: 'Starbucks'}]);
  assert.deepEqual(await R.listarClientes(env, []), []);
});

test('ids que no son texto no existen, en vez de romper', async () => {
  const env = entorno();
  for (const id of [undefined, null, 5, {}, ['x']]) {
    assert.equal(await R.cargarPublicacion(env, {publicacion: id, email: ANA}), null);
    assert.equal(await R.cargarDestino(env, {destino: id, email: ANA}), null);
    assert.equal(await R.cargarConexion(env, {conexion: id, email: ANA}), null);
    assert.equal(await R.tomarTurno(env, {publicacion: id}), null);
    assert.equal(await R.desconectar(env, {conexion: id, cliente: 'starbucks'}), false);
  }
});

test('el adaptador de D1 se comporta como la de verdad en lo que importa', async () => {
  const db = crearD1();
  await db.exec('CREATE TABLE t(a INTEGER PRIMARY KEY, b TEXT)');
  const s = db.prepare('INSERT INTO t VALUES(?,?)');
  await assert.rejects(db.batch([s.bind(1, 'x'), s.bind(1, 'y')]), /UNIQUE/);
  assert.equal(await db.prepare('SELECT COUNT(*) AS n FROM t').first('n'), 0, 'el batch se deshace entero');
  const [r] = await db.batch([s.bind(1, 'x'), s.bind(2, 'y')]);
  assert.equal(r.meta.changes, 1);
  const u = await db.prepare('UPDATE t SET b=?1 WHERE a>?2 RETURNING a').bind('z', 0).all();
  assert.deepEqual([u.results.map(f => f.a), u.meta.changes], [[1, 2], 2]);
  assert.equal((await db.prepare('SELECT * FROM t').all()).meta.changes, 0);
  assert.throws(() => s.bind(1, undefined), /D1_TYPE_ERROR/);
  await assert.rejects(s.bind(1).run(), /Wrong number/);
});
