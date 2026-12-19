/* Exportador a redes: rutas /api/redes/* y verja. D1 sobre sqlite, proveedores y Stock simulados. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir, readFile} from 'node:fs/promises';
import {crearD1, crearDirectorio} from './helpers/d1-sqlite.mjs';
import {onRequest} from '../functions/api/redes/[[ruta]].js';
import {onRequest as middleware} from '../functions/_middleware.js';
import {SUPERUSUARIOS, handleAuth, sessionInfo} from '../functions/_auth.js';
import {ErrorRed} from '../functions/_redes-comun.js';

const ORIGEN = 'https://admira.studio', MIN = 60_000, HORA = 60 * MIN;
const ANA = 'ana@cliente.test', BEA = 'bea@cliente.test', JEFE = SUPERUSUARIOS[1];
const USUARIOS = [
  {email: ANA, proyectos: ['commercial:starbucks']},
  {email: BEA, proyectos: ['commercial:starbucks']},
  {email: 'alta@cliente.test', proyectos: ['commercial:altadis']},
  {email: 'zapas@cliente.test', proyectos: ['commercial:sneakers-store']},
  {email: 'dos@cliente.test', proyectos: ['commercial:starbucks', 'commercial:altadis']},
  {email: 'mira@cliente.test', role: 'viewer', proyectos: ['commercial:starbucks']},
  {email: 'fuera@cliente.test', status: 'suspended', proyectos: ['commercial:starbucks']},
  {email: 'todo@cliente.test', proyectos: ['*', 'commercial-projects']},
  {email: 'admin@admira.test', role: 'admin'},
];

// Marcas reconocibles: si alguna aparece en una respuesta o en el registro, hay una fuga.
const MARCA = 'RESERVADO';
const secreto = nombre => `${MARCA}-${nombre}`;

const registro = [];
console.error = (...partes) => { registro.push(partes.join(' ')); };
test.afterEach(() => {
  assert.ok(!registro.join('\n').includes(MARCA), 'el registro no lleva tokens ni direcciones de subida');
  registro.length = 0;
});

// ------------------------------------------------------------------ andamio

const item = (id, extra = {}) => ({id, num: 1, type: 'video', mime: 'video/mp4', motor: 'adaptador', title: 'Pieza ' + id, tags: ['starbucks'],
  createdAt: '2026-12-01', url: `https://stock.admira.store/stock/${id}/v.mp4`, ...extra});
const ID = {suya: '1797000000001-aaaaaa', otra: '1797000000002-bbbbbb', importada: '1797000000003-cccccc', generica: '1797000000004-dddddd',
  imagen: '1797000000005-eeeeee', perdida: '1797000000006-ffffff', audio: '1797000000007-gggggg', alta: '1797000000008-hhhhhh', vertical: '1797000000009-iiiiii'};
const INDICE = [item(ID.suya, {comment: 'Comentario'}), item(ID.otra), item(ID.importada, {motor: 'yt-dlp'}), item(ID.generica, {tags: []}),
  item(ID.imagen, {type: 'image', mime: 'image/jpeg', url: `https://stock.admira.store/stock/${ID.imagen}/i.jpg`}),
  item(ID.perdida, {externalRef: '1790000000000-zzzzzz'}), item(ID.audio, {type: 'audio', mime: 'audio/mpeg'}), item(ID.alta, {tags: ['altadis']}),
  item(ID.vertical, {externalRef: ID.suya, createdAt: '2026-12-02', ancho: 1080, alto: 1920})];

// Stock simulado. `otras` atiende lo que no es del Stock (Google, LinkedIn).
function crearFetch({bytes = 1000, indice = INDICE, otras} = {}) {
  const f = async (url, init = {}) => {
    const u = new URL(url);
    f.llamadas.push({url: u.href, init});
    if (f.antes) await f.antes(u);
    if (u.href === 'https://stock.admira.store/stock/index.json') {
      return f.stockCaido ? new Response('fuera', {status: 503}) : Response.json({items: indice});
    }
    if (u.hostname === 'stock.admira.store') {
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(new Headers(init.headers).get('range')).map(Number);
      return new Response(new Uint8Array(b - a + 1), {status: 206, headers: {'Content-Range': `bytes ${a}-${b}/${bytes}`,
        'Content-Type': f.mime || (u.pathname.endsWith('.jpg') ? 'image/jpeg' : 'video/mp4')}});
    }
    if (otras) return otras(u, init);
    throw new Error('salida no prevista: ' + u.hostname);
  };
  f.llamadas = [];
  return f;
}

// Proveedor de mentira: `respuestas` es la cola de lo que hará avanzar(); una función se ejecuta y un Error se lanza.
function proveedor(red, extra = {}) {
  const p = {
    id: red, nombre: red === 'youtube' ? 'YouTube' : 'LinkedIn', secretos: [], permisos: ['identidad', 'subir'],
    tipos: red === 'youtube' ? ['video'] : ['video', 'imagen'], llamadas: [], respuestas: [], canal: 'UC1', listo: true,
    canje: {}, revocado: true,
    configurado: () => p.listo,
    autorizar: ({state, reto, redireccion}) => `https://red.test/permiso?${new URLSearchParams({state, reto, redireccion})}`,
    async canjear(datos) {
      p.llamadas.push(['canjear', datos]);
      if (p.canje instanceof Error) throw p.canje;
      return {access: secreto('acceso'), refresh: red === 'youtube' ? secreto('renueva') : '', accesoCaduca: Date.now() + HORA, renovacionCaduca: null,
        permisos: ['identidad', 'subir'], cuenta: red === 'youtube' ? 'cuenta-1' : '', ...p.canje};
    },
    async identificar() {
      p.llamadas.push(['identificar']);
      if (p.sinCanal) throw new ErrorRed('sin-canal', 'fallo');
      return red === 'youtube'
        ? {titular: {id: p.canal, nombre: 'Canal ' + p.canal}, destinos: [{idExterno: p.canal, tipo: 'canal', nombre: 'Canal ' + p.canal, avatar: '', url: 'https://www.youtube.com/channel/' + p.canal}]}
        : {titular: {id: 'urn:li:person:1', nombre: 'Ana'}, destinos: [{idExterno: 'urn:li:person:1', tipo: 'persona', nombre: 'Ana', avatar: '', url: ''}]};
    },
    async renovar({credenciales}) {
      p.llamadas.push(['renovar', credenciales]);
      if (p.renovacion instanceof Error) throw p.renovacion;
      return {...credenciales, access: secreto('acceso-nuevo'), accesoCaduca: Date.now() + HORA};
    },
    validar: ({pieza, campos}) => [
      ...(campos.titulo ? [] : [{campo: 'titulo', error: 'obligatorio'}]),
      ...(pieza.bytes > 0 && pieza.mime ? [] : [{campo: 'pieza', error: 'formato-no-admitido'}]),
    ],
    async avanzar(paso, f, ayuda) {
      p.llamadas.push(['avanzar', paso]);
      const r = p.respuestas.shift();
      if (r instanceof Error) throw r;
      return typeof r === 'function' ? r(paso, f, ayuda) : r;
    },
    async revocar(datos) {
      p.llamadas.push(['revocar', datos]);
      if (p.revocado instanceof Error) throw p.revocado;
      return p.revocado;
    },
    ...extra,
  };
  p.veces = nombre => p.llamadas.filter(([n]) => n === nombre).length;
  return p;
}

function crearMundo({proveedores, f = crearFetch(), env = {}} = {}) {
  const db = crearDirectorio(crearD1(), USUARIOS);
  const m = {
    db, f,
    env: {AUTH_DB: db, REDES_CLAVE_V1: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),
      REDES_PILOTO: JSON.stringify({youtube: ['*'], linkedin: ['*']}), ...env},
    proveedores: proveedores || {youtube: proveedor('youtube'), linkedin: proveedor('linkedin')},
    pendientes: [],
  };
  // Sesión de cada llamada: un email, o un objeto con lo que se quiera cambiar, o null.
  m.llamar = async (metodo, ruta, {como = ANA, cuerpo, cabeceras = {}, origen = ORIGEN, crudo} = {}) => {
    const sesion = typeof como === 'string' ? {email: como, agent: false, sid: 'sesion-de-' + como} : como;
    const headers = new Headers(metodo === 'POST' ? {Origin: origen, 'Content-Type': 'application/json'} : {});
    for (const [k, v] of Object.entries(cabeceras)) if (v === null) headers.delete(k); else headers.set(k, v);
    const request = new Request(`${origen}/api/redes/${ruta}`, {method: metodo, headers, body: metodo === 'POST' ? crudo ?? JSON.stringify(cuerpo ?? {}) : undefined});
    const r = await onRequest({request, env: m.env, params: {}, waitUntil: p => m.pendientes.push(p),
      data: {proveedores: m.proveedores, fetchImpl: m.f, sessionInfo: async () => sesion}});
    const texto = await r.text();
    // Vale para TODAS las llamadas de todas las pruebas.
    assert.ok(!texto.includes(MARCA) && !JSON.stringify([...r.headers]).includes(MARCA), 'ni tokens ni direcciones de subida en la respuesta');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
    return {status: r.status, headers: r.headers, texto, json: texto ? JSON.parse(texto) : null};
  };
  m.get = (ruta, opciones) => m.llamar('GET', ruta, opciones);
  m.post = (ruta, cuerpo, opciones) => m.llamar('POST', ruta, {cuerpo, ...opciones});
  m.fila = (sql, ...v) => ({...db.sqlite.prepare(sql).get(...v)});
  m.contar = tabla => db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get().n;
  m.tocar = (sql, ...v) => db.sqlite.prepare(sql).run(...v);
  return m;
}

const error = (r, status, codigo) => {
  assert.equal(`${r.status} ${r.json?.error}`, `${status} ${codigo}`);
  assert.equal(r.json.ok, false);
  assert.ok(r.json.mensaje.length > 5);
};
const PEDIR = {red: 'youtube', cliente: 'starbucks', acepto: true};

async function pedirEstado(m, extra = {}, opciones) {
  const r = await m.post('conectar', {...PEDIR, ...extra}, opciones);
  assert.equal(r.status, 200, r.texto);
  return new URL(r.json.url).searchParams.get('state');
}
async function vuelta(m, red, query, opciones) {
  const r = await m.get(`${red}/callback?${new URLSearchParams(query)}`, opciones);
  assert.equal(r.status, 303);
  assert.equal(r.texto, '');
  const destino = new URL(r.headers.get('location'));
  assert.equal(destino.pathname, '/publicar/');
  for (const prohibido of ['code', 'state', 'error_description']) assert.ok(!destino.searchParams.has(prohibido));
  return Object.fromEntries(destino.searchParams);
}
async function conectar(m, {red = 'youtube', como = ANA, cliente = 'starbucks', ...extra} = {}) {
  const state = await pedirEstado(m, {red, cliente, ...extra}, {como});
  return vuelta(m, red, {code: 'un-code', state}, {como});
}
const cuentas = async (m, como = ANA, cliente = 'starbucks') => (await m.get('estado?cliente=' + cliente, {como})).json.conexiones;

async function conCuenta({red = 'youtube', ...opciones} = {}) {
  const m = crearMundo(opciones);
  assert.equal((await conectar(m, {red})).conectado, red);
  const [conexion] = await cuentas(m);
  const destino = conexion.destinos[0].id;
  assert.equal((await m.post('destinos', {destino, activo: true})).status, 200);
  const base = {pieza: ID.suya, destino, titulo: 'Título', texto: 'Texto', privacidad: 'private', infantil: false, certifico: true};
  const p = m.proveedores[red];
  return {m, p, conexion: conexion.id, destino, base, publicar: (extra, o) => m.post('publicar', {...base, ...extra}, o)};
}
async function enCurso(opciones) {
  const x = await conCuenta(opciones);
  const r = await x.publicar();
  assert.equal(r.status, 201, r.texto);
  const publicacion = r.json.publicacion.id;
  return {...x, publicacion, avanzar: o => x.m.post('avanzar', {publicacion}, o), ya: () => x.m.tocar('UPDATE redes_publicaciones SET siguiente_en=0')};
}

// ------------------------------------------------------------------ entrada

test('host: solo admira.studio; localhost únicamente con la variable de desarrollo', async () => {
  const m = crearMundo();
  for (const origen of ['https://www.admira.studio', 'https://admira-studio.pages.dev', 'http://admira.studio', 'http://localhost:8788', 'https://admira.studio.malo.test']) {
    error(await m.get('estado', {origen}), 403, 'host-no-admitido');
    error(await m.post('conectar', PEDIR, {origen}), 403, 'host-no-admitido');
  }
  // La vuelta en otro host no enseña el code ni lo usa.
  const r = await m.get('youtube/callback?code=un-code&state=x', {origen: 'https://www.admira.studio'});
  assert.equal(r.headers.get('location'), ORIGEN + '/publicar/?error=host-no-admitido');

  m.env.REDES_DESARROLLO = '1';
  assert.equal((await m.get('estado', {origen: 'http://localhost:8788'})).status, 200);
  error(await m.get('estado', {origen: 'http://localhost.malo.test:8788'}), 403, 'host-no-admitido');
  error(await m.get('estado', {origen: 'https://www.admira.studio'}), 403, 'host-no-admitido');
  const {json} = await m.post('conectar', PEDIR, {origen: 'http://localhost:8788'});
  assert.equal(new URL(json.url).searchParams.get('redireccion'), 'http://localhost:8788/api/redes/youtube/callback');
});

test('sin sesión: 401 JSON en todas las rutas, sin tocar la base', async () => {
  const m = crearMundo();
  m.db.consultas.length = 0;
  for (const ruta of ['estado', 'piezas']) error(await m.get(ruta, {como: null}), 401, 'sesion-requerida');
  for (const ruta of ['conectar', 'destinos', 'publicar', 'avanzar', 'resolver', 'desconectar']) error(await m.post(ruta, {}, {como: null}), 401, 'sesion-requerida');
  assert.equal(m.db.consultas.length, 0);
});

test('CSRF y cuerpo: Origin obligatorio e igual, JSON y como mucho 32 KB', async () => {
  const m = crearMundo();
  for (const Origin of [null, 'null', 'https://malo.test', 'https://www.admira.studio', 'http://admira.studio', ORIGEN + '/']) {
    for (const ruta of ['conectar', 'destinos', 'publicar', 'avanzar', 'resolver', 'desconectar']) {
      error(await m.post(ruta, PEDIR, {cabeceras: {Origin}}), 403, 'origen-no-valido');
    }
  }
  for (const tipo of [null, 'text/plain', 'application/x-www-form-urlencoded', 'application/jsonp']) {
    error(await m.post('conectar', PEDIR, {cabeceras: {'Content-Type': tipo}}), 415, 'tipo-no-admitido');
  }
  for (const crudo of ['', '{', '[]', 'null', '"x"', '3']) error(await m.post('conectar', null, {crudo}), 400, 'json-no-valido');
  error(await m.post('conectar', {...PEDIR, relleno: 'x'.repeat(33 * 1024)}), 413, 'cuerpo-demasiado-grande');
  error(await m.post('conectar', PEDIR, {cabeceras: {'Content-Length': '999999'}}), 413, 'cuerpo-demasiado-grande');
  // El tamaño anunciado no manda: cuenta lo que llega.
  error(await m.post('conectar', {relleno: 'ñ'.repeat(17 * 1024)}, {cabeceras: {'Content-Length': '10'}}), 413, 'cuerpo-demasiado-grande');
  assert.equal((await m.post('conectar', PEDIR, {cabeceras: {'Content-Type': 'application/json; charset=utf-8'}})).status, 200);
});

test('rutas y métodos que no existen', async () => {
  const m = crearMundo();
  for (const ruta of ['', 'otra', 'estado/x', 'constructor', 'linkedin-pagina/callback', 'constructor/callback', 'youtube', 'youtube/callback/x']) error(await m.get(ruta), 404, 'no-existe');
  for (const [metodo, ruta, allow] of [['POST', 'estado', 'GET'], ['GET', 'publicar', 'POST'], ['GET', 'desconectar', 'POST'], ['DELETE', 'estado', 'GET'], ['POST', 'youtube/callback', 'GET']]) {
    const r = await m.llamar(metodo, ruta);
    error(r, 405, 'metodo-no-admitido');
    assert.equal(r.headers.get('allow'), allow);
  }
});

// ------------------------------------------------------------------ permisos

test('agente, viewer, suspendido, «*» y cuenta sin proyectos: nada', async () => {
  const x = await enCurso();
  const fuera = [{email: JEFE, agent: true, sid: 'sesion-agente'}, {email: 'agentes@silicio.admiranext.com', agent: true, sid: 'sesion-agente'},
    'mira@cliente.test', 'fuera@cliente.test', 'todo@cliente.test', 'nadie@cliente.test'];
  for (const como of fuera) {
    error(await x.m.get('estado', {como}), 403, 'sin-permiso');
    error(await x.m.get('estado?cliente=starbucks', {como}), 403, 'sin-permiso');
    error(await x.m.get('piezas?cliente=starbucks', {como}), 403, 'sin-permiso');
    error(await x.m.post('conectar', PEDIR, {como}), 403, 'sin-permiso');
    error(await x.m.post('destinos', {destino: x.destino, activo: false}, {como}), 404, 'no-existe');
    error(await x.publicar({}, {como}), 404, 'no-existe');
    error(await x.avanzar({como}), 404, 'no-existe');
    error(await x.m.post('resolver', {publicacion: x.publicacion, accion: 'descartar'}, {como}), 404, 'no-existe');
    error(await x.m.post('desconectar', {conexion: x.conexion}, {como}), 404, 'no-existe');
  }
  assert.equal(x.p.veces('avanzar') + x.p.veces('revocar'), 0);
  assert.equal(x.m.contar('redes_conexiones'), 1);
});

test('la sesión de agente no retira nada, ni con el correo de un superusuario o de quien conectó', async () => {
  const x = await conCuenta({red: 'linkedin'});
  for (const email of [JEFE, ANA]) {
    const como = {email, agent: true, sid: 'sesion-agente'};
    error(await x.m.get('estado', {como}), 403, 'sin-permiso');
    error(await x.m.post('destinos', {destino: x.destino, activo: false}, {como}), 404, 'no-existe');
    error(await x.m.post('desconectar', {conexion: x.conexion}, {como}), 404, 'no-existe');
  }
  assert.equal(x.m.contar('redes_conexiones'), 1);
});

test('quien conectó tampoco llega a lo suyo si pierde el permiso', async () => {
  const x = await enCurso();
  x.m.tocar('DELETE FROM admiranext_user_projects WHERE user_email=?', ANA);
  error(await x.publicar(), 404, 'no-existe');
  error(await x.avanzar(), 404, 'no-existe');
  error(await x.m.post('destinos', {destino: x.destino, activo: true}), 404, 'no-existe');
});

test('retirar lo propio se puede siempre, también sin ningún cliente', async () => {
  const x = await conCuenta({red: 'linkedin'});
  x.m.tocar('DELETE FROM admiranext_user_projects WHERE user_email=?', ANA);
  const r = await x.m.get('estado?pieza=' + ID.suya);
  assert.equal(r.status, 200);
  assert.deepEqual([r.json.clientes, r.json.cliente, r.json.conexiones, r.json.publicaciones, r.json.administrar, r.json.pieza], [[], '', [], [], [], null]);
  assert.deepEqual(r.json.ajenas, [{id: x.conexion, red: 'linkedin', cliente: 'starbucks', clienteNombre: 'Starbucks', titular: 'Ana'}]);
  error(await x.m.get('piezas?cliente=starbucks'), 403, 'sin-permiso');

  const r1 = await x.m.post('destinos', {destino: x.destino, activo: false});
  assert.deepEqual([r1.status, r1.json.destino?.activo], [200, false]);
  error(await x.m.post('destinos', {destino: x.destino, activo: true}), 404, 'no-existe');
  assert.equal((await x.m.post('desconectar', {conexion: x.conexion})).status, 200);
  assert.equal(x.m.contar('redes_conexiones') + x.m.contar('redes_destinos'), 0);
  error(await x.m.get('estado'), 403, 'sin-permiso');

  // Con los permisos sin poder leerse, lo propio se puede desconectar igual.
  const y = await conCuenta();
  y.m.tocar('ALTER TABLE admiranext_users RENAME TO otra');
  assert.equal((await y.m.post('desconectar', {conexion: y.conexion})).status, 200);
});

test('al cambiar de cliente: la cuenta anterior sale en «ajenas» y no bloquea la misma en el nuevo', async () => {
  const x = await conCuenta({red: 'linkedin'});
  assert.deepEqual((await x.m.get('estado')).json.ajenas, [], 'mientras lo gestiona no es ajena');
  x.m.tocar("UPDATE admiranext_user_projects SET project_key='commercial:altadis' WHERE user_email=?", ANA);
  assert.equal((await conectar(x.m, {red: 'linkedin', cliente: 'altadis'})).conectado, 'linkedin');
  const {ajenas, conexiones} = (await x.m.get('estado')).json;
  assert.deepEqual([ajenas.map(c => c.cliente), conexiones.length], [['starbucks'], 1]);
  assert.equal((await x.m.post('destinos', {destino: conexiones[0].destinos[0].id, activo: true})).status, 200);
  assert.deepEqual(x.m.db.sqlite.prepare('SELECT cliente FROM redes_destinos WHERE activo=1').all().map(f => f.cliente), ['altadis']);
});

test('si el cliente desaparece del censo, sus cuentas se siguen viendo para poder retirarlas', async () => {
  const x = await conCuenta({red: 'linkedin'});
  x.m.tocar("DELETE FROM admiranext_commercial_projects WHERE id='starbucks'");
  const suyas = (await x.m.get('estado')).json;
  assert.deepEqual([suyas.clientes, suyas.ajenas.map(c => [c.id, c.cliente]), suyas.administrar], [[], [[x.conexion, 'starbucks']], []]);
  // El superusuario no lo puede elegir: sale con cualquier cliente y sin ninguno, diciendo de cuál es.
  for (const ruta of ['estado', 'estado?cliente=altadis']) {
    assert.deepEqual((await x.m.get(ruta, {como: JEFE})).json.administrar,
      [{id: x.conexion, red: 'linkedin', titular: 'Ana', conectadaPor: ANA, cliente: 'starbucks'}], ruta);
  }
  assert.deepEqual((await x.m.get('estado?cliente=altadis', {como: 'admin@admira.test'})).json.administrar, []);
  assert.equal((await x.m.post('desconectar', {conexion: x.conexion}, {como: JEFE})).status, 200);
  assert.equal(x.m.contar('redes_conexiones'), 0);
});

test('un superusuario ve lo justo y desconecta cualquier cuenta del cliente; un administrador, no', async () => {
  const x = await conCuenta({red: 'linkedin'});   // perfil personal de Ana
  await conectar(x.m);                            // y su canal, sin confirmar
  x.m.tocar("UPDATE admiranext_users SET status='suspended' WHERE email=?", ANA);
  for (const como of [BEA, 'admin@admira.test']) {
    assert.deepEqual((await x.m.get('estado?cliente=starbucks', {como})).json.administrar, [], como);
    error(await x.m.post('desconectar', {conexion: x.conexion}, {como}), 404, 'no-existe');
  }
  const {administrar, conexiones} = (await x.m.get('estado?cliente=starbucks', {como: JEFE})).json;
  assert.deepEqual(conexiones, []);
  assert.deepEqual(administrar.map(({id, ...resto}) => resto), [{red: 'youtube', titular: 'Canal UC1', conectadaPor: ANA}, {red: 'linkedin', titular: 'Ana', conectadaPor: ANA}]);
  assert.deepEqual((await x.m.get('estado?cliente=altadis', {como: JEFE})).json.administrar, []);
  error(await x.m.post('desconectar', {conexion: 'inventada'}, {como: JEFE}), 404, 'no-existe');
  // Solo desconectar: usarlas sigue sin poder.
  error(await x.m.post('publicar', {...x.base, destino: x.destino}, {como: JEFE}), 404, 'no-existe');
  for (const {id} of administrar) assert.equal((await x.m.post('desconectar', {conexion: id}, {como: JEFE})).status, 200);
  assert.equal(x.m.contar('redes_conexiones'), 0);
  assert.equal(x.p.veces('revocar') + x.m.proveedores.youtube.veces('revocar'), 1, 'a Google sí se le retira');
});

test('un id de otro cliente responde igual que uno inexistente', async () => {
  const x = await enCurso();
  for (const como of ['alta@cliente.test']) {
    for (const id of [[x.destino, x.publicacion, x.conexion], ['inventado', 'inventado', 'inventado'], [{}, 7, null]]) {
      const [destino, publicacion, conexion] = id;
      const respuestas = await Promise.all([x.publicar({destino}, {como}), x.m.post('destinos', {destino, activo: true}, {como}),
        x.m.post('avanzar', {publicacion}, {como}), x.m.post('resolver', {publicacion, accion: 'publicado'}, {como}), x.m.post('desconectar', {conexion}, {como})]);
      for (const r of respuestas) assert.deepEqual([r.status, r.json], [404, {ok: false, error: 'no-existe', mensaje: 'No existe o no tienes acceso.'}]);
    }
  }
});

test('base caída: 503, nunca «sin permiso»; y la vuelta de la red también lo dice', async () => {
  const x = await enCurso();
  const state = await pedirEstado(x.m);
  x.m.db.fallarCon(new Error('D1_ERROR: fuera de servicio'));
  error(await x.m.get('estado'), 503, 'permisos-no-disponibles');
  error(await x.m.post('conectar', PEDIR), 503, 'permisos-no-disponibles');
  for (const [ruta, cuerpo] of [['publicar', x.base], ['avanzar', {publicacion: x.publicacion}], ['desconectar', {conexion: x.conexion}], ['destinos', {destino: x.destino, activo: true}]]) {
    error(await x.m.post(ruta, cuerpo), 503, 'base-no-disponible');
  }
  assert.deepEqual(await vuelta(x.m, 'youtube', {code: 'c', state}), {error: 'base-no-disponible'});
  x.m.db.fallarCon(null);
  assert.equal((await x.m.get('estado')).status, 200);

  x.m.tocar('ALTER TABLE admiranext_users RENAME TO otra');
  error(await x.publicar(), 503, 'permisos-no-disponibles');
  error(await x.avanzar(), 503, 'permisos-no-disponibles');
  x.m.env.AUTH_DB = undefined;
  error(await x.m.get('estado'), 503, 'permisos-no-disponibles');
});

// ------------------------------------------------------------------ estado y piezas

test('estado: clientes, redes, pieza y versiones', async () => {
  const m = crearMundo();
  const {json} = await m.get('estado?pieza=' + ID.suya);
  assert.deepEqual(Object.keys(json).sort(), ['administrar', 'ajenas', 'clientes', 'cliente', 'conexiones', 'email', 'ok', 'pieza', 'piezaError', 'publicaciones', 'redes', 'versiones'].sort());
  assert.equal(json.email, ANA);
  assert.deepEqual(json.clientes, [{id: 'starbucks', nombre: 'Starbucks'}]);
  assert.equal(json.cliente, 'starbucks', 'solo tiene uno: se elige solo');
  assert.deepEqual(json.redes.map(r => [r.red, r.disponible, r.motivo]), [['youtube', true, ''], ['linkedin', true, ''], ['linkedin-pagina', false, 'proximamente']]);
  assert.equal(json.redes[2].proximamente, true);
  assert.deepEqual([json.pieza.id, json.pieza.publicable, json.pieza.comentario], [ID.suya, true, 'Comentario']);
  assert.deepEqual(json.versiones.map(v => [v.id, v.formato, v.publicable]), [[ID.suya, '', true], [ID.vertical, '9:16', true]]);

  // Con varios clientes manda la pieza si es de los suyos; si no se sabe, lo elige la persona.
  assert.equal((await m.get('estado?pieza=' + ID.alta, {como: 'dos@cliente.test'})).json.cliente, 'altadis');
  const sin = (await m.get('estado', {como: 'dos@cliente.test'})).json;
  assert.deepEqual([sin.cliente, sin.redes[0].motivo, sin.conexiones, sin.publicaciones], ['', 'falta-cliente', [], []]);
  const ajena = (await m.get('estado?pieza=' + ID.alta)).json;
  assert.deepEqual([ajena.cliente, ajena.pieza.publicable, ajena.pieza.motivo], ['starbucks', false, 'pieza-de-otro-cliente']);
});

test('estado: cliente ajeno, sin mapear, pieza que no está y Stock caído', async () => {
  const m = crearMundo();
  error(await m.get('estado?cliente=altadis'), 403, 'sin-permiso');
  error(await m.get('estado?cliente=sneakers-store', {como: 'zapas@cliente.test'}), 422, 'cliente-sin-mapear');
  error(await m.get('piezas?cliente=inventado', {como: JEFE}), 422, 'cliente-sin-mapear');
  for (const id of ['no-esta', '../x', 'x'.repeat(200)]) {
    const {status, json} = await m.get('estado?pieza=' + encodeURIComponent(id));
    assert.deepEqual([status, json.pieza, json.piezaError], [200, null, 'pieza-no-existe']);
  }
  m.f.stockCaido = true;
  const {status, json} = await m.get('estado?pieza=' + ID.suya);
  assert.deepEqual([status, json.pieza, json.piezaError, json.cliente], [200, null, 'stock-no-disponible', 'starbucks'], 'las cuentas se siguen viendo');
  error(await m.get('piezas?cliente=starbucks'), 502, 'stock-no-disponible');
});

test('piezas: solo las publicables de ese cliente', async () => {
  const m = crearMundo();
  const ids = async (query, como) => (await m.get('piezas?' + query, {como})).json.piezas.map(p => p.id).sort();
  assert.deepEqual(await ids('cliente=starbucks'), [ID.suya, ID.otra, ID.generica, ID.imagen, ID.vertical].sort());
  assert.deepEqual(await ids('cliente=starbucks&q=' + ID.generica), [ID.generica]);
  error(await m.get('piezas'), 403, 'sin-permiso');
});

test('piezas: 40 como mucho, y dice si hay más', async () => {
  const con = async n => {
    const indice = Array.from({length: n}, (_, i) => item(`${1797000001000 + i}-aaaaaa`));
    const {piezas, hayMas} = (await crearMundo({f: crearFetch({indice})}).get('piezas?cliente=starbucks')).json;
    return [piezas.length, hayMas];
  };
  assert.deepEqual(await con(62), [40, true]);
  assert.deepEqual(await con(41), [40, true]);
  assert.deepEqual(await con(40), [40, false]);
});

test('redes no disponibles: piloto, secretos y clave, y por qué', async () => {
  const m = crearMundo();
  const motivo = async red => (await m.get('estado')).json.redes.find(r => r.red === red).motivo;
  m.env.REDES_PILOTO = '{"youtube":["altadis"]}';
  assert.deepEqual([await motivo('youtube'), await motivo('linkedin')], ['piloto-cerrado', 'piloto-cerrado']);
  m.env.REDES_PILOTO = '{"youtube":["starbucks"],"linkedin":["starbucks"]}';
  m.proveedores.linkedin.listo = false;
  assert.deepEqual([await motivo('youtube'), await motivo('linkedin')], ['', 'red-no-configurada']);
  m.env.REDES_CLAVE_V1 = 'corta';
  assert.equal(await motivo('youtube'), 'cifrado-no-configurado');
});

// ------------------------------------------------------------------ conectar y volver

test('conectar: cada rechazo, y el estado queda atado a la persona', async () => {
  const m = crearMundo();
  error(await m.post('conectar', {...PEDIR, cliente: 'altadis'}), 403, 'sin-permiso');
  error(await m.post('conectar', {...PEDIR, cliente: undefined}), 403, 'sin-permiso');
  error(await m.post('conectar', {...PEDIR, cliente: 'sneakers-store'}, {como: JEFE}), 422, 'cliente-sin-mapear');
  for (const acepto of [undefined, false, 'true', 1]) error(await m.post('conectar', {...PEDIR, acepto}), 422, 'falta-aceptar');
  for (const red of ['linkedin-pagina', 'tiktok', '__proto__', undefined, ['youtube']]) error(await m.post('conectar', {...PEDIR, red}), 422, 'red-no-admitida');
  error(await m.post('conectar', {...PEDIR, pieza: 'https://malo.test/?x'}), 400, 'peticion-no-valida');
  for (const sid of [undefined, '', 'corto']) error(await m.post('conectar', PEDIR, {como: {email: ANA, agent: false, sid}}), 401, 'sesion-requerida');
  for (const conexion of ['inventada', {}]) error(await m.post('conectar', {...PEDIR, conexion}), 404, 'no-existe');
  m.env.REDES_PILOTO = undefined;
  error(await m.post('conectar', PEDIR, {como: JEFE}), 503, 'piloto-cerrado');
  m.env.REDES_PILOTO = '{"youtube":["starbucks"]}';
  m.proveedores.youtube.listo = false;
  error(await m.post('conectar', PEDIR), 503, 'red-no-configurada');
  m.proveedores.youtube.listo = true;
  const clave = m.env.REDES_CLAVE_V1;
  m.env.REDES_CLAVE_V1 = '';
  error(await m.post('conectar', PEDIR), 503, 'cifrado-no-configurado');
  m.env.REDES_CLAVE_V1 = clave;

  const r = await m.post('conectar', {...PEDIR, pieza: ID.suya});
  const url = new URL(r.json.url);
  assert.deepEqual(Object.keys(r.json), ['ok', 'url']);
  assert.equal(url.searchParams.get('redireccion'), ORIGEN + '/api/redes/youtube/callback');
  assert.match(url.searchParams.get('reto'), /^[\w-]{43}$/);
  const fila = m.fila('SELECT * FROM redes_estados');
  assert.ok(!JSON.stringify(fila).includes(url.searchParams.get('state')), 'en la base solo está su huella');
  assert.deepEqual([fila.email, fila.cliente, fila.pieza], [ANA, 'starbucks', ID.suya]);
});

test('vuelta buena: guarda la cuenta sin activar y vuelve a la misma pieza', async () => {
  const m = crearMundo();
  const state = await pedirEstado(m, {pieza: ID.suya});
  assert.deepEqual(await vuelta(m, 'youtube', {code: 'un-code', state, cliente: 'altadis', pieza: 'otra'}), {cliente: 'starbucks', pieza: ID.suya, conectado: 'youtube'});
  const [, canje] = m.proveedores.youtube.llamadas[0];
  assert.equal(canje.code, 'un-code');
  assert.equal(canje.redireccion, ORIGEN + '/api/redes/youtube/callback');
  assert.match(canje.verificador, /^[\w-]{43}$/);
  const [cuenta] = await cuentas(m);
  assert.deepEqual([cuenta.red, cuenta.estado, cuenta.propia, cuenta.destinos[0].activo], ['youtube', 'activa', true, false]);
  assert.ok(!JSON.stringify(m.fila('SELECT * FROM redes_conexiones')).includes(MARCA), 'en la base, cifrado');
  assert.equal(m.pendientes.length, 1, 'si la persona cierra la pestaña, termina igual');
});

test('state ajeno, repetido, caducado, de otra sesión, otra red o inventado: no conecta nada', async () => {
  const m = crearMundo();
  const p = m.proveedores.youtube;
  const state = await pedirEstado(m);
  assert.deepEqual(await vuelta(m, 'youtube', {code: 'c', state}, {como: BEA}), {error: 'estado'}, 'de otra persona');
  assert.deepEqual(await vuelta(m, 'youtube', {code: 'c', state}, {como: {email: ANA, agent: false, sid: 'otra-sesion-de-ana'}}), {error: 'estado'}, 'de otra sesión');
  assert.deepEqual(await vuelta(m, 'linkedin', {code: 'c', state}), {error: 'estado'}, 'de otra red');
  for (const q of [{code: 'c'}, {code: 'c', state: ''}, {code: 'c', state: 'inventado'}]) assert.deepEqual(await vuelta(m, 'youtube', q), {error: 'estado'});
  for (const como of [null, {email: ANA, agent: false}, {email: ANA, agent: false, sid: 'corto'}]) {
    assert.deepEqual(await vuelta(m, 'youtube', {code: 'c', state}, {como}), {error: 'sesion'});
  }
  assert.equal(p.llamadas.length, 0);
  assert.equal((await vuelta(m, 'youtube', {code: 'c', state})).conectado, 'youtube', 'los intentos ajenos no lo gastan');
  assert.deepEqual(await vuelta(m, 'youtube', {code: 'c', state}), {error: 'estado'}, 'repetido');

  const viejo = await pedirEstado(m);
  m.tocar('UPDATE redes_estados SET caduca=? WHERE usado IS NULL', Date.now() - 1);
  assert.deepEqual(await vuelta(m, 'youtube', {code: 'c', state: viejo}), {error: 'estado'}, 'caducado');
  assert.equal(p.veces('canjear'), 1);

  const doble = await pedirEstado(m);
  const dos = await Promise.all([1, 2, 3].map(() => vuelta(m, 'youtube', {code: 'c', state: doble})));
  assert.equal(dos.filter(r => r.conectado).length, 1);
});

test('vuelta con problemas: cada motivo llega como código y sin datos de la red', async () => {
  const m = crearMundo();
  const p = m.proveedores.youtube;
  const casos = [
    ['cancelado', {error: 'access_denied', error_description: secreto('texto')}],
    ['cancelado', {error: 'user_cancelled_login'}],
    ['autorizacion-rechazada', {error: 'unauthorized_scope_error'}],
    ['autorizacion-rechazada', {}],
    ['permisos-incompletos', {code: 'c'}, () => { p.canje = {permisos: ['identidad']}; }],
    ['cuota-x', {code: 'c'}, () => { p.canje = new ErrorRed('cuota-x', 'limite'); }],
    ['error-interno', {code: 'c'}, () => { p.canje = new TypeError('fallo con ' + secreto('acceso')); }],
    ['sin-canal', {code: 'c'}, () => { p.canje = {}; p.sinCanal = true; }],
    ['piloto-cerrado', {code: 'c'}, () => { m.env.REDES_PILOTO = '{}'; }],
    ['sin-permiso', {code: 'c'}, () => { m.tocar("UPDATE admiranext_users SET role='viewer' WHERE email=?", ANA); }],
  ];
  for (const [codigo, query, preparar] of casos) {
    m.env.REDES_PILOTO = '{"youtube":["*"]}';
    const state = await pedirEstado(m, {pieza: ID.suya});
    preparar?.();
    assert.deepEqual(await vuelta(m, 'youtube', {...query, state}), {cliente: 'starbucks', pieza: ID.suya, error: codigo});
  }
  assert.equal(p.veces('revocar'), 0, 'no se revoca: tumbaría otras conexiones de la misma cuenta');
  assert.equal(m.contar('redes_conexiones'), 0);

  m.tocar("UPDATE admiranext_users SET role='editor' WHERE email=?", ANA);
  const state = await pedirEstado(m);
  m.env.REDES_CLAVE_V1 = undefined;
  assert.deepEqual(await vuelta(m, 'youtube', {code: 'c', state}), {error: 'cifrado-no-configurado'});
  assert.equal(m.fila('SELECT COUNT(*) AS n FROM redes_estados WHERE usado IS NULL').n, 1, 'el estado no se gasta');
});

test('reconectar: tiene que volver la misma cuenta', async () => {
  const x = await conCuenta();
  x.p.canal = 'UC2';
  assert.deepEqual(await conectar(x.m, {conexion: x.conexion}), {cliente: 'starbucks', error: 'otra-cuenta'});
  assert.equal(x.m.contar('redes_conexiones'), 1);
  x.p.canal = 'UC1';
  x.m.tocar("UPDATE redes_conexiones SET estado='reconectar'");
  assert.equal((await conectar(x.m, {conexion: x.conexion})).conectado, 'youtube');
  const [cuenta] = await cuentas(x.m);
  assert.deepEqual([cuenta.id, cuenta.estado, cuenta.destinos[0].activo], [x.conexion, 'activa', true]);
  // Una conexión de otro cliente o de otra red no sirve de referencia.
  error(await x.m.post('conectar', {...PEDIR, cliente: 'altadis', conexion: x.conexion}, {como: JEFE}), 404, 'no-existe');
  error(await x.m.post('conectar', {...PEDIR, red: 'linkedin', conexion: x.conexion}), 404, 'no-existe');
});

// ------------------------------------------------------------------ cuentas

test('el editor B no ve ni usa lo que A no ha confirmado, ni nunca su perfil personal', async () => {
  const m = crearMundo();
  await conectar(m);
  await conectar(m, {red: 'linkedin'});
  const suyas = await cuentas(m);
  assert.deepEqual(suyas.map(c => c.red), ['youtube', 'linkedin']);
  assert.deepEqual(await cuentas(m, BEA), []);
  const [canal, persona] = suyas.map(c => c.destinos[0].id);
  const base = {pieza: ID.suya, titulo: 'T', privacidad: 'private', certifico: true};
  for (const destino of [canal, persona]) {
    error(await m.post('destinos', {destino, activo: true}, {como: BEA}), 404, 'no-existe');
    error(await m.post('publicar', {...base, destino}, {como: BEA}), 404, 'no-existe');
  }
  for (const c of suyas) error(await m.post('desconectar', {conexion: c.id}, {como: BEA}), 404, 'no-existe');
  error(await m.post('publicar', {...base, destino: canal}), 409, 'destino-inactivo');

  for (const destino of [canal, persona]) {
    const r = await m.post('destinos', {destino, activo: true});
    assert.deepEqual([r.status, r.json.destino.id, r.json.destino.activo], [200, destino, true]);
  }
  const deBea = await cuentas(m, BEA);
  assert.deepEqual(deBea.map(c => [c.red, c.propia]), [['youtube', false]], 'el canal sí; el perfil personal, nunca');
  error(await m.post('publicar', {...base, destino: persona}, {como: BEA}), 404, 'no-existe');
  error(await m.post('destinos', {destino: persona, activo: false}, {como: BEA}), 404, 'no-existe');
  const deAna = await m.post('publicar', {...base, destino: persona});
  assert.equal(deAna.status, 201, deAna.texto);
  error(await m.post('avanzar', {publicacion: deAna.json.publicacion.id}, {como: BEA}), 404, 'no-existe');
  assert.equal((await m.post('publicar', {...base, destino: canal}, {como: BEA})).status, 201);
  for (const activo of [undefined, 1, 'true']) error(await m.post('destinos', {destino: canal, activo}), 400, 'peticion-no-valida');
});

test('la misma cuenta en dos clientes: aviso sin decir cuál, y solo un superusuario lo fuerza', async () => {
  const x = await conCuenta();
  await conectar(x.m, {cliente: 'altadis', como: JEFE});
  const destino = (await cuentas(x.m, JEFE, 'altadis'))[0].destinos[0].id;
  const r = await x.m.post('destinos', {destino, activo: true}, {como: JEFE});
  error(r, 409, 'cuenta-en-otro-cliente');
  assert.ok(!/starbucks/i.test(r.texto));
  error(await x.m.post('destinos', {destino: x.destino, activo: true, forzar: true}), 403, 'sin-permiso');
  assert.equal((await x.m.post('destinos', {destino, activo: true, forzar: true}, {como: JEFE})).status, 200);
});

test('desconectar: borra, revoca y dice la verdad', async () => {
  const casos = [
    ['revocada', {}, {revocado: true, motivo: ''}],
    ['la red dice que no', {p: {revocado: false}}, {revocado: false, motivo: 'retirar-a-mano'}],
    ['la red falla', {p: {revocado: new TypeError(secreto('renueva'))}}, {revocado: false, motivo: 'retirar-a-mano'}],
    ['sin clave', {env: {REDES_CLAVE_V1: ''}}, {revocado: false, motivo: 'retirar-a-mano'}],
    ['otra clave', {env: {REDES_CLAVE_V1: Buffer.alloc(32, 7).toString('base64')}}, {revocado: false, motivo: 'retirar-a-mano'}],
    ['piloto cerrado', {env: {REDES_PILOTO: '{}'}}, {revocado: true, motivo: ''}],
  ];
  for (const [nombre, cambios, esperado] of casos) {
    const x = await conCuenta();
    Object.assign(x.p, cambios.p);
    Object.assign(x.m.env, cambios.env);
    const r = await x.m.post('desconectar', {conexion: x.conexion});
    assert.equal(r.status, 200, nombre);
    const {ok, enlace, ...resto} = r.json;
    assert.deepEqual(resto, esperado, nombre);
    assert.match(enlace, /^https:\/\/myaccount\.google\.com\//);
    assert.equal(x.m.contar('redes_conexiones') + x.m.contar('redes_destinos'), 0, nombre);
    error(await x.m.post('desconectar', {conexion: x.conexion}), 404, 'no-existe');
  }
});

test('desconectar no deja sin servicio a otro cliente con la misma cuenta de Google', async () => {
  const x = await conCuenta();
  x.p.canal = 'UC2';
  await conectar(x.m, {cliente: 'altadis', como: JEFE});
  const r = await x.m.post('desconectar', {conexion: x.conexion});
  assert.deepEqual([r.json.revocado, r.json.motivo], [false, 'otras-conexiones']);
  assert.equal(x.p.veces('revocar'), 0);
  const [otra] = await cuentas(x.m, JEFE, 'altadis');
  assert.equal((await x.m.post('desconectar', {conexion: otra.id}, {como: JEFE})).json.revocado, true, 'la última sí');
});

test('desconectar LinkedIn: otra persona con su perfil no es «la misma cuenta»', async () => {
  const x = await conCuenta({red: 'linkedin'});
  const {identificar} = x.p;
  x.p.identificar = async () => ({titular: {id: 'urn:li:person:2', nombre: 'Bea'}, destinos: [{idExterno: 'urn:li:person:2', tipo: 'persona', nombre: 'Bea', avatar: '', url: ''}]});
  assert.equal((await conectar(x.m, {red: 'linkedin', como: BEA})).conectado, 'linkedin');
  x.p.identificar = identificar;
  const r = (await x.m.post('desconectar', {conexion: x.conexion})).json;
  assert.deepEqual([r.revocado, r.motivo], [false, 'retirar-a-mano']);
  assert.match(r.enlace, /linkedin\.com/);
});

test('desconectar YouTube sin saber de qué cuenta es: no se retira, por si dejara a otro sin servicio', async () => {
  const x = await conCuenta();
  x.m.tocar("UPDATE redes_conexiones SET cuenta_hash=''");
  assert.equal((await x.m.post('desconectar', {conexion: x.conexion})).json.motivo, 'retirar-a-mano');
  assert.equal(x.p.veces('revocar'), 0);
});

// ------------------------------------------------------------------ publicar

test('publicar: lo que no se puede, con su código, y sin crear nada', async () => {
  const x = await conCuenta();
  const casos = [
    [{pieza: 'no-esta'}, 404, 'pieza-no-existe'], [{pieza: undefined}, 404, 'pieza-no-existe'], [{pieza: 'https://malo.test/v.mp4'}, 404, 'pieza-no-existe'],
    [{pieza: ID.alta}, 403, 'pieza-de-otro-cliente'], [{pieza: ID.importada}, 422, 'pieza-importada'], [{pieza: ID.perdida}, 422, 'origen-desconocido'],
    [{pieza: ID.audio}, 422, 'formato-no-admitido'], [{pieza: ID.imagen}, 422, 'formato-no-admitido'],
    [{certifico: undefined}, 422, 'falta-certificar'], [{certifico: 'true'}, 422, 'falta-certificar'],
  ];
  for (const [extra, status, codigo] of casos) error(await x.publicar(extra), status, codigo);

  const campos = async extra => {
    const r = await x.publicar(extra);
    error(r, 422, 'campos');
    return r.json.campos;
  };
  assert.deepEqual(await campos({titulo: '', privacidad: undefined}), [{campo: 'titulo', error: 'obligatorio'}, {campo: 'privacidad', error: 'obligatorio'}]);
  assert.deepEqual(await campos({titulo: 7, infantil: 'no'}), [{campo: 'titulo', error: 'no-valido'}, {campo: 'infantil', error: 'no-valido'}]);

  x.m.f.mime = 'application/octet-stream';
  error(await x.publicar(), 422, 'formato-no-admitido');  // manda el fichero, no lo que diga el índice
  x.m.f.mime = '';
  x.m.f.stockCaido = true;
  error(await x.publicar(), 502, 'stock-no-disponible');
  x.m.f.stockCaido = false;
  x.m.env.REDES_PILOTO = '{"linkedin":["*"]}';
  error(await x.publicar(), 503, 'piloto-cerrado');
  x.m.env.REDES_PILOTO = '{"youtube":["starbucks"]}';
  x.p.listo = false;
  error(await x.publicar(), 503, 'red-no-configurada');
  x.p.listo = true;
  const clave = x.m.env.REDES_CLAVE_V1;
  x.m.env.REDES_CLAVE_V1 = 'corta';
  error(await x.publicar(), 503, 'cifrado-no-configurado');
  x.m.env.REDES_CLAVE_V1 = clave;
  x.m.tocar("UPDATE redes_conexiones SET estado='reconectar'");
  error(await x.publicar(), 409, 'conexion-caducada');
  assert.equal(x.m.contar('redes_publicaciones'), 0);
});

test('publicar: guarda lo escrito y lo medido en el Stock, nada más', async () => {
  const x = await conCuenta();
  const r = await x.publicar({url: 'https://malo.test/x', bytes: 1, cliente: 'altadis', email: JEFE, sintetico: true});
  assert.equal(r.status, 201);
  assert.deepEqual(Object.keys(r.json.publicacion).sort(), ['aviso', 'creada', 'destino', 'destinoNombre', 'enviados', 'error', 'esperar_ms', 'estado', 'fase', 'id', 'pieza', 'red', 'total', 'url']);
  const fila = x.m.fila('SELECT * FROM redes_publicaciones');
  assert.deepEqual([fila.cliente, fila.email, fila.pieza_url, fila.pieza_bytes, fila.pieza_mime],
    ['starbucks', ANA, `https://stock.admira.store/stock/${ID.suya}/v.mp4`, 1000, 'video/mp4']);
  assert.deepEqual(JSON.parse(fila.texto), {titulo: 'Título', texto: 'Texto', privacidad: 'private', infantil: false, sintetico: true, duracion: null});
  assert.equal(x.p.veces('avanzar'), 0, 'publicar no sube nada: lo hace avanzar');
  assert.equal((await x.m.get('estado')).json.publicaciones[0].id, r.json.publicacion.id);
});

test('doble clic: una sola publicación; y repetir solo lo ya publicado', async () => {
  const x = await conCuenta();
  const rs = await Promise.all([x.publicar(), x.publicar(), x.publicar({}, {como: BEA})]);
  assert.deepEqual(rs.map(r => r.status).sort(), [200, 200, 201]);
  assert.equal(new Set(rs.map(r => r.json.publicacion.id)).size, 1);
  assert.equal(rs.filter(r => r.json.existente === true).length, 2);
  assert.equal(x.m.contar('redes_publicaciones'), 1);
  const {id} = rs[0].json.publicacion;
  assert.equal((await x.publicar({repetir: id})).status, 200, 'en curso no se repite');
  x.m.tocar("UPDATE redes_publicaciones SET estado='publicado'");
  const otra = await Promise.all([x.publicar({repetir: id}), x.publicar({repetir: id})]);
  assert.deepEqual(otra.map(r => r.status).sort(), [200, 201]);
  assert.equal(x.m.contar('redes_publicaciones'), 2);
});

test('tope diario: 429', async () => {
  const x = await conCuenta();
  await x.publicar();
  x.m.tocar('UPDATE redes_publicaciones SET aperturas=20');
  error(await x.publicar({pieza: ID.otra}), 429, 'tope-diario');
});

test('si quien conectó pierde el permiso, los demás tampoco publican con su cuenta', async () => {
  const x = await enCurso();
  x.m.tocar("UPDATE admiranext_users SET status='suspended' WHERE email=?", ANA);
  error(await x.publicar({pieza: ID.otra}, {como: BEA}), 409, 'conexion-caducada');
  assert.equal((await cuentas(x.m, BEA))[0].estado, 'reconectar');

  const y = await enCurso();
  y.m.tocar("UPDATE admiranext_users SET expires_at=1 WHERE email=?", ANA);
  const r = await y.avanzar({como: BEA});
  assert.deepEqual([r.status, r.json.publicacion.estado, r.json.publicacion.error], [200, 'fallido', 'conexion-caducada']);
  assert.equal(y.p.veces('avanzar'), 0);
  assert.equal((await cuentas(y.m, BEA))[0].estado, 'reconectar');
});

test('suspender en Admira Studio a quien conectó también corta su cuenta a los demás', async () => {
  const x = await conCuenta();
  x.m.tocar("INSERT INTO pixeria_users VALUES(?,'sub-ana','active',1,1,1,1)", ANA);
  assert.equal((await x.publicar({}, {como: BEA})).status, 201);
  x.m.tocar("UPDATE pixeria_users SET status='suspended'");
  error(await x.publicar({pieza: ID.otra}, {como: BEA}), 409, 'conexion-caducada');
});

test('la dirección de la pieza se guarda con su «?v=»', async () => {
  const url = `https://stock.admira.store/stock/${ID.suya}/v.mp4?v=1000`, f = crearFetch({indice: [item(ID.suya, {url})]});
  const x = await enCurso({f});
  assert.equal(x.m.fila('SELECT pieza_url FROM redes_publicaciones').pieza_url, url);
  assert.ok(f.llamadas.some(c => c.url === url), 'y con él se mide');
});

// ------------------------------------------------------------------ avanzar

test('avanzar: del principio al final, y la dirección de subida no sale de la base', async () => {
  const x = await enCurso();
  x.p.respuestas = [
    {fase: 'subir', subida: {uri: secreto('direccion')}},
    {fase: 'subir', enviados: 600},
    {fase: 'procesar', enviados: 1000, idExterno: 'v1', url: 'https://youtu.be/v1', subida: null, esperarMs: 15_000},
    {publicado: true},
  ];
  let r = await x.avanzar();
  assert.deepEqual([r.json.publicacion.fase, r.json.esperar_ms], ['subir', 0]);
  assert.ok(!JSON.stringify(x.m.fila('SELECT * FROM redes_publicaciones')).includes(MARCA));
  r = await x.avanzar();
  assert.equal(r.json.publicacion.enviados, 600);
  const [, paso] = x.p.llamadas.at(-1);
  assert.deepEqual(paso.subida, {uri: secreto('direccion')});
  assert.equal(paso.credenciales.access, secreto('acceso'));
  assert.deepEqual(paso.destino, {idExterno: 'UC1', tipo: 'canal'});
  assert.deepEqual(paso.pieza, {url: `https://stock.admira.store/stock/${ID.suya}/v.mp4`, mime: 'video/mp4', bytes: 1000, tipo: 'video'});
  r = await x.avanzar();
  assert.equal(r.json.publicacion.fase, 'procesar');
  assert.ok(r.json.esperar_ms > 14_000 && r.json.esperar_ms === r.json.publicacion.esperar_ms);

  const antes = x.p.llamadas.length;
  assert.ok((await x.avanzar()).json.esperar_ms > 14_000);
  assert.equal(x.p.llamadas.length, antes, 'antes de tiempo no se llama a la red');
  x.ya();
  r = await x.avanzar();
  assert.deepEqual([r.json.publicacion.estado, r.json.publicacion.url, r.json.esperar_ms], ['publicado', 'https://youtu.be/v1', 0]);
  await x.avanzar();
  assert.equal(x.p.veces('avanzar'), 4, 'publicado no se vuelve a tocar');
  assert.ok(x.m.pendientes.length >= 4, 'cada paso termina aunque se cierre la pestaña');
});

test('dos pestañas avanzando a la vez: un solo envío', async () => {
  const x = await enCurso();
  x.p.respuestas = [async () => { await new Promise(r => setTimeout(r, 20)); return {fase: 'subir', subida: {uri: 'u'}}; }];
  const rs = await Promise.all([x.avanzar(), x.avanzar(), x.avanzar({como: BEA})]);
  assert.ok(rs.every(r => r.status === 200));
  assert.equal(x.p.veces('avanzar'), 1);
  assert.equal(rs.filter(r => r.json.esperar_ms > 0).length, 2, 'las otras esperan');
});

test('avanzar: cada clase de error queda anotada en la publicación', async () => {
  const casos = [
    [new ErrorRed('youtube-no-disponible', 'reintentar'), 'en_curso', '', 'activa'],
    [new ErrorRed('cuota-youtube', 'limite'), 'en_curso', '', 'activa'],
    [new ErrorRed('titulo-no-admitido', 'fallo'), 'fallido', 'titulo-no-admitido', 'activa'],
    [new ErrorRed('resultado-desconocido', 'dudoso'), 'dudoso', 'resultado-desconocido', 'activa'],
    [new ErrorRed('conexion-caducada', 'reconectar'), 'fallido', 'conexion-caducada', 'reconectar'],
    [new TypeError('sin clasificar ' + secreto('acceso')), 'en_curso', '', 'activa'],
    [{}, 'en_curso', '', 'activa'],  // un paso sin fase es un fallo nuestro, no «publicado»
  ];
  for (const [fallo, estado, codigo, cuenta] of casos) {
    const x = await enCurso();
    // Con un solo «caducada» se renueva y se repite: hacen falta dos seguidos para darla por perdida.
    x.p.respuestas = fallo.codigo === 'conexion-caducada' ? [fallo, fallo] : [fallo];
    const r = await x.avanzar();
    assert.deepEqual([r.status, r.json.publicacion.estado, r.json.publicacion.error], [200, estado, codigo]);
    assert.equal(x.m.fila('SELECT estado FROM redes_conexiones').estado, cuenta);
    if (fallo.clase === 'limite') assert.ok(r.json.publicacion.aviso === 'limite-diario' && r.json.esperar_ms > 59 * MIN);
    if (estado === 'en_curso') {
      x.ya();
      x.p.respuestas = [{publicado: true}];
      assert.equal((await x.avanzar()).json.publicacion.estado, 'publicado', 'se puede seguir');
    }
  }
});

test('avanzar: un 401 suelto se arregla renovando, y nadie tiene que reconectar', async () => {
  const caducada = () => new ErrorRed('conexion-caducada', 'reconectar');
  const x = await enCurso();
  x.p.respuestas = [caducada(), {fase: 'subir'}, {fase: 'subir'}];
  const {publicacion} = (await x.avanzar()).json;
  assert.deepEqual([publicacion.estado, publicacion.fase, x.p.veces('renovar')], ['en_curso', 'subir', 1]);
  assert.equal(x.p.llamadas.at(-1)[1].credenciales.access, secreto('acceso-nuevo'));
  assert.equal(x.m.fila('SELECT aperturas FROM redes_publicaciones').aperturas, 1, 'repetir el paso no es otra apertura');
  await x.avanzar();
  assert.equal(x.p.llamadas.at(-1)[1].credenciales.access, secreto('acceso-nuevo'), 'y queda guardado');
  assert.equal((await cuentas(x.m))[0].estado, 'activa');

  // Autorización retirada de verdad: lo dice la renovación.
  const y = await enCurso();
  y.p.respuestas = [caducada()];
  y.p.renovacion = caducada();
  assert.equal((await y.avanzar()).json.publicacion.estado, 'fallido');
  assert.equal((await cuentas(y.m))[0].estado, 'reconectar');

  // No se ha podido renovar ahora: se sigue luego, sin tirar nada.
  const z = await enCurso();
  z.p.respuestas = [caducada()];
  z.p.renovacion = new ErrorRed('youtube-no-disponible', 'reintentar');
  assert.equal((await z.avanzar()).json.publicacion.estado, 'en_curso');
  assert.equal((await cuentas(z.m))[0].estado, 'activa');

  // Otros motivos para reconectar (faltan permisos) no se arreglan renovando. Y sin renovación (LinkedIn), tampoco.
  const w = await enCurso();
  w.p.respuestas = [new ErrorRed('permisos-incompletos', 'reconectar')];
  assert.equal((await w.avanzar()).json.publicacion.error, 'permisos-incompletos');
  const v = await enCurso({red: 'linkedin'});
  v.p.respuestas = [caducada()];
  assert.equal((await v.avanzar()).json.publicacion.error, 'conexion-caducada');
  assert.equal(w.p.veces('renovar') + v.p.veces('renovar'), 0);
});

test('avanzar: nada pasa del turno, sume lo que sume cada llamada', async t => {
  const original = AbortSignal.timeout, pedidos = [];
  t.mock.method(AbortSignal, 'timeout', ms => { pedidos.push(ms); return original.call(AbortSignal, Math.ceil(ms / 1000)); });
  const x = await enCurso({f: crearFetch({otras: (u, init) => new Promise((_, no) => {
    if (init.signal?.aborted) no(init.signal.reason);
    init.signal?.addEventListener('abort', () => no(init.signal.reason));
  })})});
  pedidos.length = 0;
  // La llamada trae su propia señal, que no vence nunca: corta la del turno.
  x.p.respuestas = [async (_, f) => {
    await assert.rejects(f('https://red.test/x', {signal: new AbortController().signal}), {name: 'TimeoutError'});
    await assert.rejects(f('https://red.test/x'), {name: 'TimeoutError'});
    return {fase: 'subir'};
  }];
  assert.equal((await x.avanzar()).json.publicacion.fase, 'subir');
  assert.ok(pedidos.length === 1 && pedidos[0] > 100_000 && pedidos[0] <= 115_000, String(pedidos));
});

test('avanzar: la red caída al abrir no gasta intentos ni tope', async () => {
  const x = await enCurso();
  for (let i = 0; i < 5; i++) {
    x.p.respuestas = [new ErrorRed('youtube-no-disponible', 'reintentar')];
    x.ya();
    assert.equal((await x.avanzar()).json.publicacion.estado, 'en_curso');
  }
  assert.equal(x.m.fila('SELECT aperturas FROM redes_publicaciones').aperturas, 0);
  // Si lo que falla es renovar, aún no se había contado ninguna: no se devuelve la de antes.
  x.ya();
  x.m.tocar('UPDATE redes_publicaciones SET aperturas=2');
  x.m.tocar('UPDATE redes_conexiones SET acceso_caduca=?', Date.now() + MIN);
  x.p.renovacion = new ErrorRed('youtube-no-disponible', 'reintentar');
  await x.avanzar();
  assert.equal(x.m.fila('SELECT aperturas FROM redes_publicaciones').aperturas, 2);
});

test('avanzar: abrir se intenta tres veces como mucho', async () => {
  const x = await enCurso();
  for (let i = 0; i < 4; i++) {
    x.p.respuestas = [new ErrorRed('red', 'reintentar')];  // un corte: no se sabe si la red abrió algo
    x.ya();
    await x.avanzar();
  }
  const {publicacion} = (await x.avanzar()).json;
  assert.deepEqual([publicacion.estado, publicacion.error, x.p.veces('avanzar')], ['fallido', 'demasiados-intentos', 3]);
});

test('avanzar: piloto cerrado, sin secretos o sin clave no toca la publicación', async () => {
  const x = await enCurso();
  const intacta = () => x.m.fila('SELECT estado, fase, aperturas, ocupada_hasta FROM redes_publicaciones');
  const antes = intacta();
  const {REDES_PILOTO, REDES_CLAVE_V1} = x.m.env;
  x.m.env.REDES_PILOTO = 'no es JSON';
  error(await x.avanzar(), 503, 'piloto-cerrado');
  x.m.env.REDES_PILOTO = REDES_PILOTO;
  x.m.env.REDES_CLAVE_V1 = '';
  error(await x.avanzar(), 503, 'cifrado-no-configurado');
  x.m.env.REDES_CLAVE_V1 = REDES_CLAVE_V1;
  x.p.listo = false;
  error(await x.avanzar(), 503, 'red-no-configurada');
  assert.deepEqual(intacta(), antes);
  assert.equal(x.p.veces('avanzar'), 0);
});

test('avanzar: si no se puede comprobar a quien conectó, se suelta el turno y se dice', async () => {
  const x = await enCurso();
  const preparar = x.m.db.prepare;
  x.m.db.prepare = sql => {
    const s = preparar(sql);
    return /FROM admiranext_users/.test(sql) ? {bind: email => (email === ANA ? {first: async () => { throw new Error('D1_ERROR'); }} : s.bind(email))} : s;
  };
  error(await x.avanzar({como: BEA}), 503, 'permisos-no-disponibles');
  x.m.db.prepare = preparar;
  assert.equal(x.m.fila('SELECT ocupada_hasta FROM redes_publicaciones').ocupada_hasta, 0);
});

test('avanzar: con el texto vacío o sin privacidad falla y no llama a la red', async () => {
  for (const texto of ['{}', '{"titulo":"T"}', '{"titulo":"T","privacidad":""}']) {
    const x = await enCurso();
    x.m.tocar('UPDATE redes_publicaciones SET texto=?', texto);
    const {publicacion} = (await x.avanzar()).json;
    assert.deepEqual([publicacion.estado, publicacion.error, x.p.veces('avanzar')], ['fallido', 'campos', 0]);
  }
});

test('avanzar: renueva el permiso poco antes de caducar y guarda el nuevo', async () => {
  const x = await enCurso();
  x.m.tocar('UPDATE redes_conexiones SET acceso_caduca=?', Date.now() + MIN);
  x.p.respuestas = [{fase: 'subir'}, {fase: 'subir'}];
  await x.avanzar();
  assert.equal(x.p.llamadas.at(-1)[1].credenciales.access, secreto('acceso-nuevo'));
  await x.avanzar();
  assert.equal(x.p.veces('renovar'), 1);
  assert.equal(x.p.llamadas.at(-1)[1].credenciales.access, secreto('acceso-nuevo'), 'leído de la base');

  const y = await enCurso();
  y.m.tocar('UPDATE redes_conexiones SET acceso_caduca=?', Date.now() + MIN);
  y.p.renovacion = new ErrorRed('conexion-caducada', 'reconectar');
  assert.equal((await y.avanzar()).json.publicacion.error, 'conexion-caducada');
  assert.equal((await cuentas(y.m))[0].estado, 'reconectar');
  assert.equal(y.p.veces('avanzar'), 0);

  // LinkedIn no da renovación: hasta que caduca sirve, y después hay que reconectar.
  const z = await enCurso({red: 'linkedin'});
  z.m.tocar('UPDATE redes_conexiones SET acceso_caduca=?', Date.now() + MIN);
  z.p.respuestas = [{fase: 'subir'}];
  assert.equal((await z.avanzar()).json.publicacion.fase, 'subir');
  z.m.tocar('UPDATE redes_conexiones SET acceso_caduca=?', Date.now() - 1);
  assert.equal((await z.avanzar()).json.publicacion.error, 'conexion-caducada');
  assert.equal(z.p.veces('renovar'), 0);
});

test('avanzar: con la cuenta pendiente de reconectar no se usa su permiso', async () => {
  const x = await enCurso();
  x.m.tocar("UPDATE redes_conexiones SET estado='reconectar'");
  const {publicacion} = (await x.avanzar()).json;
  assert.deepEqual([publicacion.estado, publicacion.error, x.p.veces('avanzar')], ['fallido', 'conexion-caducada', 0]);
  x.m.env.REDES_PILOTO = '{}';
  assert.equal((await x.avanzar()).json.publicacion.estado, 'fallido', 'lo terminado se puede consultar con el piloto cerrado');
});

test('si la cuenta se reconecta mientras se renueva, no se sigue con el permiso viejo', async () => {
  const x = await enCurso();
  x.m.tocar('UPDATE redes_conexiones SET acceso_caduca=?', Date.now() + MIN);
  const {renovar} = x.p;
  x.p.renovar = async (...datos) => { await conectar(x.m); return renovar(...datos); };
  const {publicacion} = (await x.avanzar()).json;
  assert.deepEqual([publicacion.estado, publicacion.error, x.p.veces('avanzar')], ['fallido', 'conexion-caducada', 0]);
});

test('desconectar a mitad de un paso: lo subido no se apunta y no se sigue', async () => {
  const x = await enCurso();
  x.p.respuestas = [async () => {
    assert.equal((await x.m.post('desconectar', {conexion: x.conexion})).status, 200);
    return {fase: 'subir', subida: {uri: secreto('direccion')}, enviados: 10};
  }];
  const r = await x.avanzar();
  assert.deepEqual([r.status, r.json.publicacion.estado, r.json.publicacion.error, r.json.publicacion.enviados], [200, 'fallido', 'cuenta-desconectada', 0]);
  const fila = x.m.fila('SELECT texto, subida, url FROM redes_publicaciones');
  assert.deepEqual(fila, {texto: '{}', subida: null, url: null});
  // Al volver a conectar la misma cuenta no revive.
  await conectar(x.m);
  assert.equal((await x.avanzar()).json.publicacion.estado, 'fallido');
  assert.equal(x.p.veces('avanzar'), 1);
});

test('desactivar o reconectar a mitad también para la subida', async () => {
  const x = await enCurso();
  await x.m.post('destinos', {destino: x.destino, activo: false}, {como: BEA});
  assert.equal((await x.avanzar()).json.publicacion.error, 'destino-inactivo');
  const y = await enCurso();
  y.m.tocar("UPDATE redes_conexiones SET generacion='otra'");
  assert.equal((await y.avanzar()).json.publicacion.error, 'conexion-caducada');
  assert.equal(x.p.veces('avanzar') + y.p.veces('avanzar'), 0);
});

test('crear: se anota antes de pedirlo, y un corte deja la duda a la persona', async () => {
  const x = await enCurso({red: 'linkedin'});
  const fase = () => x.m.fila('SELECT fase FROM redes_publicaciones').fase;
  x.p.respuestas = [{fase: 'crear'}, async (_, f, {antesDeCrear}) => {
    await antesDeCrear();
    assert.equal(fase(), 'creando');
    throw new ErrorRed('resultado-desconocido', 'dudoso');
  }];
  await x.avanzar();
  const {publicacion} = (await x.avanzar()).json;
  assert.equal(publicacion.estado, 'dudoso');
  await x.avanzar();
  assert.equal(x.p.veces('avanzar'), 2, 'nunca se repite solo');

  const resolver = accion => x.m.post('resolver', {publicacion: x.publicacion, accion});
  error(await resolver('otra'), 409, 'accion-no-valida');
  assert.equal((await resolver('publicado')).json.publicacion.estado, 'publicado');
  error(await resolver('descartar'), 409, 'accion-no-valida');
});

test('si D1 falla justo al apuntar un post ya publicado, se intenta otra vez', async () => {
  const x = await enCurso({red: 'linkedin'});
  x.p.respuestas = [{fase: 'crear'}, async (_, f, {antesDeCrear}) => {
    await antesDeCrear();
    x.m.db.fallarCon(new Error('D1_ERROR: un momento'));
    setImmediate(() => setImmediate(() => x.m.db.fallarCon(null)));
    return {publicado: true, idExterno: 'urn:li:share:1', url: 'https://www.linkedin.com/feed/update/urn:li:share:1/'};
  }];
  await x.avanzar();
  const {publicacion} = (await x.avanzar()).json;
  assert.deepEqual([publicacion.estado, publicacion.url], ['publicado', 'https://www.linkedin.com/feed/update/urn:li:share:1/']);
});

// ------------------------------------------------------------------ con los proveedores de verdad

const SECRETOS = {REDES_YOUTUBE_CLIENT_ID: 'app-youtube', REDES_YOUTUBE_CLIENT_SECRET: secreto('app'),
  REDES_LINKEDIN_CLIENT_ID: 'app-linkedin', REDES_LINKEDIN_CLIENT_SECRET: secreto('app')};

test('YouTube de verdad: conectar, confirmar, subir y publicar', async () => {
  const {youtube} = await import('../functions/_redes-youtube.js');
  let recibidos = 0;
  const idToken = ['x', Buffer.from(JSON.stringify({iss: 'https://accounts.google.com', aud: 'app-youtube', sub: 'cuenta-9'})).toString('base64url'), 'x'].join('.');
  const f = crearFetch({otras: async (u, init) => {
    if (u.pathname === '/token') return Response.json({access_token: secreto('acceso'), refresh_token: secreto('renueva'), expires_in: 3600, scope: youtube.permisos.join(' '), id_token: idToken});
    if (u.pathname === '/youtube/v3/channels') return Response.json({items: [{id: 'UC9', snippet: {title: 'Mi canal', thumbnails: {}}}]});
    if (u.pathname === '/upload/youtube/v3/videos' && init.method === 'POST') {
      assert.deepEqual(JSON.parse(init.body).status, {privacyStatus: 'private', selfDeclaredMadeForKids: false});
      return new Response(null, {status: 200, headers: {Location: 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=' + secreto('subida')}});
    }
    if (init.method === 'PUT') {
      const rango = new Headers(init.headers).get('content-range');
      if (!rango.startsWith('bytes */')) {
        recibidos += (await new Response(init.body).arrayBuffer()).byteLength;
        return Response.json({id: 'video9'}, {status: 201});
      }
      return new Response(null, {status: 308});
    }
    if (u.pathname === '/youtube/v3/videos') return Response.json({items: [{id: 'video9', status: {uploadStatus: 'processed'}}]});
    if (u.pathname === '/revoke') return Response.json({});
    throw new Error('no prevista ' + u.pathname);
  }});
  const x = await enCurso({f, env: SECRETOS, proveedores: {youtube}});
  let r;
  for (let i = 0; i < 10 && r?.json.publicacion.estado !== 'publicado'; i++) { x.ya(); r = await x.avanzar(); assert.equal(r.json.publicacion.error, ''); }
  assert.deepEqual([r.json.publicacion.estado, r.json.publicacion.url, recibidos], ['publicado', 'https://youtu.be/video9', 1000]);
  assert.equal((await x.m.post('desconectar', {conexion: x.conexion})).json.revocado, true);
  assert.ok(f.llamadas.every(c => c.init.redirect === 'manual'), 'ninguna salida sigue redirecciones');
});

test('LinkedIn de verdad: imagen en el perfil personal', async () => {
  const {linkedin} = await import('../functions/_redes-linkedin.js');
  const f = crearFetch({otras: async (u, init) => {
    if (u.pathname === '/oauth/v2/accessToken') return Response.json({access_token: secreto('acceso'), expires_in: 5_184_000, scope: 'openid,profile,w_member_social'});
    if (u.pathname === '/v2/userinfo') return Response.json({sub: 'abc', name: 'Ana'});
    if (u.pathname === '/rest/images') return Response.json({value: {image: 'urn:li:image:i1', uploadUrl: 'https://www.linkedin.com/dms-uploads/' + secreto('subida'), uploadUrlExpiresAt: Date.now() + HORA}});
    if (u.pathname.startsWith('/dms-uploads/')) { await new Response(init.body).arrayBuffer(); return new Response(null, {status: 201}); }
    if (u.pathname === '/rest/posts') return new Response(null, {status: 201, headers: {'x-restli-id': 'urn:li:share:77'}});
    throw new Error('no prevista ' + u.pathname);
  }});
  const x = await conCuenta({f, env: SECRETOS, red: 'linkedin', proveedores: {linkedin}});
  error(await x.publicar({pieza: ID.imagen, privacidad: 'private'}), 422, 'campos');
  const r0 = await x.publicar({pieza: ID.imagen, privacidad: 'CONNECTIONS'});
  assert.equal(r0.status, 201, r0.texto);
  const publicacion = r0.json.publicacion.id;
  let r;
  for (let i = 0; i < 10 && r?.json.publicacion.estado !== 'publicado'; i++) {
    x.m.tocar('UPDATE redes_publicaciones SET siguiente_en=0');
    r = await x.m.post('avanzar', {publicacion});
    assert.equal(r.json.publicacion.error, '');
  }
  assert.equal(r.json.publicacion.url, 'https://www.linkedin.com/feed/update/urn:li:share:77/');
  const fin = (await x.m.post('desconectar', {conexion: x.conexion})).json;
  assert.deepEqual([fin.revocado, fin.motivo], [false, 'retirar-a-mano']);
  assert.match(fin.enlace, /^https:\/\/www\.linkedin\.com\//);
});

// ------------------------------------------------------------------ verja

const FIRMA = 'firma-de-prueba';
// Una cookie de persona como la de _auth.js. La lista blanca se simula; aquí no sale nada a internet.
async function cookieDe(env, email, datos = {}) {
  const ahora = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({v: 1, aud: 'admira.studio', email, sub: 'sub-' + email, sv: 1, iat: ahora, exp: ahora + 3600, sid: 'sid-de-la-cookie', ...datos})).toString('base64url');
  const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(FIRMA), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const firma = Buffer.from(await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode('px:' + payload))).toString('base64url');
  return `__Host-pixeria_session=${payload}.${firma}`;
}

async function crearVerja(t) {
  const env = {AUTH_DB: crearDirectorio(crearD1(), USUARIOS), PIXERIA_SIGNING_KEY: FIRMA};
  await handleAuth(new Request(ORIGEN + '/auth/login'), env);  // crea las tablas de acceso
  env.AUTH_DB.sqlite.prepare("INSERT INTO pixeria_users VALUES(?,?,'active',1,1,1,1)").run(JEFE, 'sub-' + JEFE);
  env.AUTH_DB.sqlite.exec('DELETE FROM pixeria_login_challenges');
  t.mock.method(globalThis, 'fetch', async () => Response.json({emails: [JEFE]}));
  // Hace visible cualquier script que el middleware añada al HTML.
  globalThis.HTMLRewriter = class {
    on(_, {element}) { element({append: html => { this.html = html; }}); return this; }
    transform(r) { return new Response(new Blob(['<!-- añadido -->', this.html]), r); }
  };
  t.after(() => { delete globalThis.HTMLRewriter; });
  const cookie = await cookieDe(env, JEFE);
  const ir = async (ruta, {sesion = true, method = 'GET', headers = {}, pagina = '<p>página</p>', estado = 200} = {}) => {
    let llego = false;
    const r = await middleware({env, waitUntil() {}, request: new Request(new URL(ruta, ORIGEN), {method, headers: {...headers, ...(sesion ? {Cookie: cookie} : {})}}),
      next: async () => { llego = true; return new Response(estado === 200 && method !== 'HEAD' ? pagina : null, {status: estado, headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60', 'content-security-policy': "frame-ancestors 'none'"}}); }});
    return {llego, status: r.status, headers: r.headers, texto: await r.text()};
  };
  return {env, ir, cookie};
}

test('verja: /api/redes/ llega a la función sin sesión y el code no queda guardado', async t => {
  const {env, ir} = await crearVerja(t);
  for (const ruta of ['/api/redes/youtube/callback?code=un-code&state=x', '/api/redes/estado', '/api/redes/linkedin/callback?error=x']) {
    const r = await ir(ruta, {sesion: false, headers: {Accept: 'text/html', 'Sec-Fetch-Dest': 'document'}});
    assert.ok(r.llego, ruta);
  }
  assert.equal(env.AUTH_DB.sqlite.prepare('SELECT COUNT(*) AS n FROM pixeria_login_challenges').get().n, 0);
  // Lo que se parece pero no es, sigue detrás de la verja.
  for (const ruta of ['/api/redes', '/api/redesx/estado', '/api/otra/redes/']) assert.equal((await ir(ruta, {sesion: false})).llego, false, ruta);
});

test('verja: /publicar/ con sesión, sin scripts de fuera y con su propia CSP', async t => {
  const {ir} = await crearVerja(t);
  const sin = await ir('/publicar/?pieza=p1&cliente=starbucks', {sesion: false});
  assert.deepEqual([sin.llego, sin.status], [false, 302]);
  assert.equal(sin.headers.get('location'), '/auth/login?return_to=' + encodeURIComponent('/publicar/?pieza=p1&cliente=starbucks'));

  for (const ruta of ['/publicar/?x=1', '/publicar', '/publicar/index.html', '/%70ublicar/', '//publicar//']) {
    const r = await ir(ORIGEN + ruta);
    assert.deepEqual([r.llego, r.status, r.texto], [true, 200, '<p>página</p>'], ruta);
    assert.equal(r.headers.get('content-security-policy'), "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; "
      + "img-src 'self' data: https://stock.admira.store https://yt3.ggpht.com https://yt3.googleusercontent.com https://media.licdn.com; "
      + "media-src https://stock.admira.store; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await ir('/publicar/', {estado: 304})).status, 304);
  // El resto de la web conserva avatar y presencia.
  for (const ruta of ['/stock.html', '/publicarlo/', '/en/stock.html']) assert.match((await ir(ruta)).texto, /admiranext\.com/, ruta);
});

test('verja: en www, /publicar/ lleva al host sin www con la misma dirección', async t => {
  const {ir} = await crearVerja(t);
  for (const sesion of [true, false]) {
    const r = await ir('https://www.admira.studio/publicar/?pieza=p1&lang=en', {sesion});
    assert.deepEqual([r.llego, r.status, r.headers.get('location')], [false, 302, 'https://admira.studio/publicar/?pieza=p1&lang=en']);
  }
});

test('verja: privacidad y términos se leen sin cuenta y sin scripts de fuera', async t => {
  const {ir} = await crearVerja(t);
  for (const nombre of ['privacidad', 'privacy', 'terminos', 'terms']) {
    for (const ruta of [`/${nombre}`, `/${nombre}.html`, `/en/${nombre}`, `/en/${nombre}.html`, `/${nombre}?lang=en`]) {
      for (const method of ['GET', 'HEAD']) {
        const r = await ir(ruta, {sesion: false, method});
        assert.deepEqual([r.llego, r.status], [true, 200], ruta);
        assert.ok(!r.texto.includes('admiranext.com'), ruta);
      }
    }
  }
  for (const ruta of ['/privacidad2', '/privacidad/interna', '/es2/terms', '/en/en/terms', '/stock.html', '/terms.html/x']) assert.equal((await ir(ruta, {sesion: false})).llego, false, ruta);
});

test('sid: lo da sessionInfo y ninguna respuesta lo enseña', async t => {
  const {env, cookie} = await crearVerja(t);
  const pedir = ruta => new Request(ORIGEN + ruta, {headers: {Cookie: cookie}});
  assert.deepEqual(await sessionInfo(pedir('/'), env), {email: JEFE, agent: false, sid: 'sid-de-la-cookie'});
  const sinSid = new Request(ORIGEN, {headers: {Cookie: await cookieDe(env, JEFE, {sid: undefined})}});
  assert.equal((await sessionInfo(sinSid, env)).sid, '');
  for (const ruta of ['/auth/session', '/auth/api-token']) {
    const r = await handleAuth(pedir(ruta), env);
    assert.equal(r.status, 200);
    assert.ok(!(await r.text()).includes('sid-de-la-cookie'), ruta);
  }
  // Ninguna función mete la sesión entera en una respuesta: ni {session}, ni {...session}, ni JSON de ella.
  const dir = new URL('../functions/', import.meta.url);
  for (const nombre of (await readdir(dir, {recursive: true})).filter(n => n.endsWith('.js'))) {
    const codigo = await readFile(new URL(nombre.split('/').map(encodeURIComponent).join('/'), dir), 'utf8');
    if (!codigo.includes('sessionInfo') || nombre === '_auth.js') continue;
    assert.doesNotMatch(codigo, /\.\.\.(?:ctx\.)?(?:session|sesion)\b|stringify\((?:session|sesion)\)|(?:reply|json|responder)\((?:\d+,\s*)?(?:session|sesion)\b/, nombre);
  }
});

test('de punta a punta con la sesión de verdad: middleware, cookie y ruta', async t => {
  const {env, cookie} = await crearVerja(t);
  const m = crearMundo();
  Object.assign(m.env, {PIXERIA_SIGNING_KEY: FIRMA, AUTH_DB: env.AUTH_DB});
  const ir = (ruta, init = {}) => {
    const request = new Request(`${ORIGEN}/api/redes/${ruta}`, {...init, headers: {Cookie: cookie, ...init.headers}});
    return middleware({request, env: m.env, waitUntil() {}, next: () => onRequest({request, env: m.env, data: {proveedores: m.proveedores, fetchImpl: m.f}})});
  };
  const r = await ir('conectar', {method: 'POST', headers: {Origin: ORIGEN, 'Content-Type': 'application/json'}, body: JSON.stringify(PEDIR)});
  assert.equal(r.status, 200);
  const state = new URL((await r.json()).url).searchParams.get('state');
  const v = await ir('youtube/callback?code=c&state=' + state, {headers: {Accept: 'text/html'}});
  assert.equal(v.headers.get('location'), ORIGEN + '/publicar/?cliente=starbucks&conectado=youtube');
  assert.equal((await ir('estado', {headers: {Cookie: ''}})).status, 401);
});
