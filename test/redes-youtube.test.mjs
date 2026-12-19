/* Proveedor YouTube del exportador a redes. Nada sale a internet: `fetch` es simulado o, en las pruebas
 * de punta a punta, va a un YouTube de mentira en 127.0.0.1 que sigue el protocolo de subida reanudable. */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {crearD1} from './helpers/d1-sqlite.mjs';
import {ErrorRed, aBase64url} from '../functions/_redes-comun.js';
import {youtube} from '../functions/_redes-youtube.js';
import * as R from '../functions/_redes.js';

const MiB = 1024 * 1024, TROZO = 16 * MiB, MIN = 60_000, HORA = 60 * MIN;
const SUBIR = 'https://www.googleapis.com/auth/youtube.upload', LEER = 'https://www.googleapis.com/auth/youtube.readonly';
const env = {REDES_YOUTUBE_CLIENT_ID: 'cliente-de-prueba', REDES_YOUTUBE_CLIENT_SECRET: 'valor-de-prueba'};
const REDIRECCION = 'https://admira.studio/api/redes/youtube/callback';
const credenciales = {access: 'ACCESO', refresh: 'RENUEVA', permisos: [SUBIR, LEER], renovacionCaduca: 5, cuenta: ''};
const SESION = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=ID-SESION&part=snippet,status';
const CAMPOS = {titulo: 'Título', texto: 'Texto', privacidad: 'unlisted', infantil: false};
const STOCK = 'https://stock.admira.store/stock/p1/v.mp4';

const conCodigo = (codigo, clase) => e => {
  assert.ok(e instanceof ErrorRed, String(e));
  assert.deepEqual([e.codigo, e.clase], [codigo, clase]);
  assert.ok(!/ACCESO|RENUEVA|ID-SESION|valor-de-prueba/.test(e.message + e.detalle), 'el error no lleva secretos');
  return true;
};
const json = (datos, status = 200, headers = {}) => new Response(JSON.stringify(datos), {status, headers: {'Content-Type': 'application/json', ...headers}});
const errorApi = (status, reason, headers) => json({error: {code: status, message: 'texto de Google', errors: [{reason}]}}, status, headers);

// `fetch` con una cola de respuestas para las redes; las lecturas del Stock se contestan aparte.
function red(...cola) {
  const vistas = [], stock = [];
  const f = async (url, init = {}) => {
    assert.equal(init.redirect, 'manual');
    if (url.startsWith('https://stock.admira.store/')) {
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(init.headers.Range).map(Number);
      stock.push([a, b]);
      return new Response(new Uint8Array(b - a + 1), {status: 206, headers: {'Content-Range': `bytes ${a}-${b}/${f.total}`}});
    }
    // El tamaño real del cuerpo, leído del stream.
    const cuerpo = init.body instanceof ReadableStream ? (await new Response(init.body).arrayBuffer()).byteLength : init.body;
    vistas.push({url, method: init.method || 'GET', headers: init.headers || {}, cuerpo});
    const r = cola.shift();
    assert.ok(r, 'llamada de más a ' + url);
    if (r instanceof Error) throw r;
    return typeof r === 'function' ? r(url, init) : r;
  };
  return Object.assign(f, {vistas, stock, cola, total: 0});
}
const sigue = (range, extra = {}) => new Response(null, {status: 308, headers: {...(range ? {Range: range} : {}), ...extra}});
const piezaDe = bytes => ({url: STOCK, mime: 'video/mp4', bytes, tipo: 'video'});
const avanzar = (f, pub, {subida = {uri: SESION, final: false}, bytes = 40 * MiB} = {}) => {
  f.total = bytes;
  return youtube.avanzar({env, credenciales, destino: {idExterno: 'UC1', tipo: 'canal'}, subida, pieza: piezaDe(bytes),
    pub: {fase: 'subir', enviados: 0, partes: [], consultas: 0, creada: Date.now(), faseDesde: Date.now(), campos: CAMPOS, idExterno: '', url: '', ...pub}},
  f, {antesDeCrear: async () => assert.fail('YouTube no usa antesDeCrear')});
};

// ------------------------------------------------------------------ OAuth

test('forma del proveedor y configuración', () => {
  assert.deepEqual([youtube.id, youtube.nombre, youtube.tipos], ['youtube', 'YouTube', ['video']]);
  assert.deepEqual(youtube.permisos, ['openid', SUBIR, LEER]);
  assert.equal(youtube.configurado(env), true);
  for (const k of youtube.secretos) assert.equal(youtube.configurado({...env, [k]: ' '}), false);
  assert.equal(youtube.configurado(undefined), false);
});

test('autorizar: PKCE S256, sin conexión, elegir cuenta, y el secreto no sale', () => {
  const u = new URL(youtube.autorizar({env, state: 'ESTADO', reto: 'RETO', redireccion: REDIRECCION}));
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.deepEqual(Object.fromEntries(u.searchParams), {
    client_id: 'cliente-de-prueba', redirect_uri: REDIRECCION, response_type: 'code', scope: `openid ${SUBIR} ${LEER}`,
    access_type: 'offline', prompt: 'select_account consent', state: 'ESTADO', code_challenge: 'RETO', code_challenge_method: 'S256',
  });
  assert.throws(() => youtube.autorizar({env, state: 'ESTADO', redireccion: REDIRECCION}), TypeError, 'sin PKCE no se sale');
  assert.throws(() => youtube.autorizar({env: {}, state: 'a', reto: 'b', redireccion: REDIRECCION}), conCodigo('red-no-configurada', 'fallo'));
});

const idToken = datos => `x.${aBase64url(new TextEncoder().encode(JSON.stringify({iss: 'https://accounts.google.com', aud: 'cliente-de-prueba', sub: 'cuenta-ñ', ...datos})))}.x`;
const tokens = extra => ({access_token: 'ACCESO', refresh_token: 'RENUEVA', expires_in: 3600, scope: `openid ${LEER} ${SUBIR}`, id_token: idToken(), ...extra});
const canjear = f => youtube.canjear({env, code: 'CODIGO', verificador: 'VERIFICADOR', redireccion: REDIRECCION}, f);

test('canjear: envía el verificador y devuelve permisos, caducidades y cuenta', async () => {
  const f = red(json(tokens({refresh_token_expires_in: 604800}))), antes = Date.now();
  const c = await canjear(f);
  assert.equal(f.vistas[0].url, 'https://oauth2.googleapis.com/token');
  assert.deepEqual(Object.fromEntries(f.vistas[0].cuerpo), {client_id: 'cliente-de-prueba', client_secret: 'valor-de-prueba',
    grant_type: 'authorization_code', code: 'CODIGO', code_verifier: 'VERIFICADOR', redirect_uri: REDIRECCION});
  assert.deepEqual([c.access, c.refresh, c.cuenta], ['ACCESO', 'RENUEVA', 'cuenta-ñ']);
  assert.deepEqual(c.permisos, ['openid', LEER, SUBIR]);
  assert.ok(c.accesoCaduca >= antes + HORA && c.accesoCaduca <= Date.now() + HORA);
  assert.ok(c.renovacionCaduca >= antes + 7 * 24 * HORA);
  assert.equal((await canjear(red(json(tokens())))).renovacionCaduca, null);
  assert.equal((await canjear(red(json(tokens({id_token: undefined}))))).cuenta, '');
});

test('canjear: permiso desmarcado, id_token ajeno y errores de Google', async () => {
  for (const scope of [`openid ${SUBIR}`, `openid ${LEER}`, SUBIR + 'x ' + LEER, undefined]) {
    const f = red(json(tokens({scope})));
    await assert.rejects(canjear(f), conCodigo('permisos-incompletos', 'fallo'));
    assert.equal(f.vistas.length, 1, 'no se revoca: podría tumbar otras conexiones de la misma cuenta');
  }
  for (const id_token of [idToken({aud: 'otro'}), idToken({iss: 'https://malo.test'}), idToken({sub: ''}), 'basura', 'a.%%%.c']) {
    await assert.rejects(canjear(red(json(tokens({id_token})))), conCodigo('autorizacion-rechazada', 'fallo'));
  }
  await assert.rejects(canjear(red(json(tokens({refresh_token: undefined})))), conCodigo('sin-renovacion', 'fallo'));
  await assert.rejects(canjear(red(json(tokens({access_token: ''})))), conCodigo('respuesta-inesperada', 'reintentar'));
  await assert.rejects(canjear(red(json({error: 'invalid_grant'}, 400))), conCodigo('autorizacion-rechazada', 'fallo'));
  await assert.rejects(canjear(red(json({error: 'invalid_client'}, 401))), conCodigo('red-no-configurada', 'fallo'));
  await assert.rejects(canjear(red(new Response('<html>', {status: 503}))), conCodigo('youtube-no-disponible', 'reintentar'));
  await assert.rejects(canjear(red(new Response(null, {status: 302, headers: {Location: 'https://malo.test'}}))), conCodigo('redireccion-inesperada', 'fallo'));
});

test('renovar: conserva el token de renovación y solo pide reconectar cuando toca', async () => {
  const renovar = (f, c = credenciales) => youtube.renovar({env, credenciales: c}, f);
  const f = red(json({access_token: 'NUEVO', expires_in: 3600, scope: `${SUBIR} ${LEER}`}));
  const c = await renovar(f);
  assert.deepEqual([c.access, c.refresh, c.renovacionCaduca, c.permisos], ['NUEVO', 'RENUEVA', 5, [SUBIR, LEER]]);
  assert.deepEqual([f.vistas[0].cuerpo.get('grant_type'), f.vistas[0].cuerpo.get('refresh_token')], ['refresh_token', 'RENUEVA']);
  const otro = await renovar(red(json({access_token: 'N', refresh_token: 'R2', expires_in: 60})));
  assert.deepEqual([otro.refresh, otro.renovacionCaduca, otro.permisos], ['R2', null, [SUBIR, LEER]]);

  for (const error of ['invalid_grant', 'admin_policy_enforced']) await assert.rejects(renovar(red(json({error}, 400))), conCodigo('conexion-caducada', 'reconectar'));
  await assert.rejects(renovar(red(), {access: 'ACCESO', refresh: ''}), conCodigo('conexion-caducada', 'reconectar'));
  await assert.rejects(renovar(red(json({error: 'invalid_client'}, 401))), conCodigo('red-no-configurada', 'reintentar'), 'un error nuestro no cierra lo del cliente');
  await assert.rejects(renovar(red(json({}, 500))), conCodigo('youtube-no-disponible', 'reintentar'));
  await assert.rejects(renovar(red(json({}, 429))), conCodigo('cuota-youtube', 'limite'));
  await assert.rejects(renovar(red(new TypeError('fetch failed RENUEVA'))), conCodigo('red', 'reintentar'));
});

test('revocar: token en el cuerpo, y no afirma más de lo que sabe', async () => {
  const f = red(new Response('{}'));
  assert.equal(await youtube.revocar({env, credenciales}, f), true);
  assert.equal(f.vistas[0].url, 'https://oauth2.googleapis.com/revoke');
  assert.equal(f.vistas[0].cuerpo.get('token'), 'RENUEVA');
  assert.equal(await youtube.revocar({env, credenciales}, red(json({error: 'invalid_token'}, 400))), true, 'ya estaba retirado');
  assert.equal(await youtube.revocar({env, credenciales: {access: 'ACCESO', refresh: ''}}, red(json({error: 'invalid_token'}, 400))), false);
  for (const r of [json({error: 'invalid_request'}, 400), json({}, 503), new TypeError('sin red')]) assert.equal(await youtube.revocar({env, credenciales}, red(r)), false);
  assert.equal(await youtube.revocar({env, credenciales: {}}, red()), false);
});

test('identificar: el canal elegido; sin canal o sin nombre no hay conexión', async () => {
  const canal = {id: 'UC_abc-1', snippet: {title: 'Café <b>', thumbnails: {default: {url: 'https://yt3.ggpht.com/d'}, medium: {url: 'https://yt3.ggpht.com/m'}}}};
  const f = red(json({items: [canal]}));
  assert.deepEqual(await youtube.identificar({credenciales}, f), {
    titular: {id: 'UC_abc-1', nombre: 'Café <b>'},
    destinos: [{idExterno: 'UC_abc-1', tipo: 'canal', nombre: 'Café <b>', avatar: 'https://yt3.ggpht.com/m', url: 'https://www.youtube.com/channel/UC_abc-1'}],
  });
  assert.equal(f.vistas[0].url, 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true');
  assert.equal(f.vistas[0].headers.Authorization, 'Bearer ACCESO');
  const falla = (r, ...c) => assert.rejects(youtube.identificar({credenciales}, red(r)), conCodigo(...c));
  await falla(json({}), 'sin-canal', 'fallo');
  await falla(errorApi(401, 'youtubeSignupRequired'), 'sin-canal', 'fallo');
  await falla(errorApi(401, 'authError'), 'conexion-caducada', 'reconectar');
  await falla(errorApi(403, 'accessNotConfigured'), 'red-no-configurada', 'fallo');
  await falla(json({items: [{id: 'UC1', snippet: {}}]}), 'cuenta-no-identificada', 'fallo');
});

// ------------------------------------------------------------------ validación

test('validar: límites exactos, sin recortar y sin valores por defecto', () => {
  const v = (campos, pieza) => youtube.validar({pieza: {tipo: 'video', mime: 'video/mp4', bytes: 10, ...pieza}, campos: {...CAMPOS, ...campos}})
    .map(e => `${e.campo}:${e.error}`);
  assert.deepEqual(v({}), []);
  assert.deepEqual(v({titulo: 'a'.repeat(100), texto: 'ñ'.repeat(2500), sintetico: true}), []);
  assert.deepEqual(v({texto: undefined}), []);
  assert.deepEqual(v({titulo: 'a'.repeat(101)}), ['titulo:demasiado-largo']);
  assert.deepEqual(v({texto: 'ñ'.repeat(2501)}), ['texto:demasiado-largo'], 'cuenta bytes UTF-8, no caracteres');
  for (const titulo of ['', '   ', undefined, 5]) assert.deepEqual(v({titulo}), ['titulo:obligatorio']);
  assert.deepEqual(v({titulo: 'a<b', texto: 'a>b'}), ['titulo:caracteres-no-admitidos', 'texto:caracteres-no-admitidos']);
  for (const privacidad of [undefined, '', null]) assert.deepEqual(v({privacidad}), ['privacidad:obligatorio']);
  for (const privacidad of ['PUBLIC', 'connections', ['public']]) assert.deepEqual(v({privacidad}), ['privacidad:no-valido']);
  assert.deepEqual(v({infantil: undefined}), ['infantil:obligatorio']);
  assert.deepEqual(v({infantil: 'false'}), ['infantil:no-valido']);
  assert.deepEqual(v({sintetico: 'no'}), ['sintetico:no-valido']);
  for (const mime of ['video/webm', 'video/quicktime']) assert.deepEqual(v({}, {mime}), []);
  for (const pieza of [{tipo: 'imagen', mime: 'image/png'}, {mime: 'application/octet-stream'}]) assert.deepEqual(v({}, pieza), ['pieza:formato-no-admitido']);
  assert.deepEqual(v({}, {bytes: 0}), ['pieza:tamano-no-admitido']);
  assert.equal(youtube.validar({}).length, 4);
});

// ------------------------------------------------------------------ abrir

test('abrir: metadatos tal cual, privacidad y público infantil siempre, sesión sin gastar bytes', async () => {
  const f = red(new Response(null, {headers: {Location: SESION}}));
  assert.deepEqual(await avanzar(f, {fase: 'abrir', campos: {...CAMPOS, infantil: true}}, {subida: null}),
    {fase: 'subir', enviados: 0, subida: {uri: SESION, final: false}});
  const [v] = f.vistas;
  assert.deepEqual([v.method, v.url], ['POST', 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status']);
  assert.deepEqual([v.headers['X-Upload-Content-Length'], v.headers['X-Upload-Content-Type'], v.headers.Authorization], [String(40 * MiB), 'video/mp4', 'Bearer ACCESO']);
  assert.deepEqual(JSON.parse(v.cuerpo), {snippet: {title: 'Título', description: 'Texto'}, status: {privacyStatus: 'unlisted', selfDeclaredMadeForKids: true}});

  const conIA = red(new Response(null, {headers: {Location: SESION}}));
  const paso = await avanzar(conIA, {fase: 'abrir', campos: {...CAMPOS, sintetico: false}}, {subida: null, bytes: 5 * MiB});
  assert.equal(JSON.parse(conIA.vistas[0].cuerpo).status.containsSyntheticMedia, false);
  assert.equal(paso.subida.final, true, 'cabe en un trozo: el primero será el último');
});

test('abrir: con los campos vacíos no se llama a YouTube', async () => {
  for (const campos of [{}, {...CAMPOS, privacidad: undefined}, {...CAMPOS, infantil: undefined}]) {
    await assert.rejects(avanzar(red(), {fase: 'abrir', campos}, {subida: null}), conCodigo('campos', 'fallo'));
  }
});

test('la dirección de subida se comprueba al recibirla y al leerla de D1', async () => {
  for (const mala of ['https://malo.test/upload/youtube/v3/videos?upload_id=1', 'http://www.googleapis.com/upload/youtube/v3/videos', 'https://www.googleapis.com.malo.test/upload/youtube/v3/videos',
    'https://www.googleapis.com/otra/cosa', 'https://u:p@www.googleapis.com/upload/youtube/v3/videos', 'nada']) {
    await assert.rejects(avanzar(red(new Response(null, {headers: {Location: mala}})), {fase: 'abrir'}, {subida: null}), conCodigo('destino-no-admitido', 'fallo'));
    await assert.rejects(avanzar(red(), {}, {subida: {uri: mala}}), conCodigo('destino-no-admitido', 'fallo'), 'el token no sale');
  }
  await assert.rejects(avanzar(red(new Response(null)), {fase: 'abrir'}, {subida: null}), conCodigo('respuesta-inesperada', 'reintentar'));
  await assert.rejects(avanzar(red(), {}, {subida: null}), conCodigo('subida-caducada', 'reabrir'));
});

test('errores de videos.insert: cupo, límite del canal, permisos y lo demás', async () => {
  const casos = [
    [errorApi(403, 'quotaExceeded'), 'cuota-youtube', 'limite'],
    [errorApi(403, 'rateLimitExceeded'), 'cuota-youtube', 'limite'],
    [new Response('', {status: 429}), 'cuota-youtube', 'limite'],
    [errorApi(400, 'uploadLimitExceeded'), 'limite-canal', 'fallo'],
    [errorApi(403, 'insufficientPermissions'), 'permisos-incompletos', 'reconectar'],
    [json({error: {details: [{}, {reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT'}]}}, 403), 'permisos-incompletos', 'reconectar'],
    [errorApi(401, 'authError'), 'conexion-caducada', 'reconectar'],
    [new Response('', {status: 401}), 'conexion-caducada', 'reconectar'],
    [errorApi(401, 'youtubeSignupRequired'), 'sin-canal', 'fallo'],
    [errorApi(403, 'forbidden'), 'canal-no-autorizado', 'fallo'],
    [errorApi(403, 'forbiddenPrivacySetting'), 'privacidad-no-admitida', 'fallo'],
    [errorApi(400, 'invalidTitle'), 'titulo-no-admitido', 'fallo'],
    [errorApi(400, 'constructor'), 'rechazado-por-youtube', 'fallo'],
    [errorApi(503, 'backendError'), 'youtube-no-disponible', 'reintentar'],
    [new Response('<html>', {status: 502}), 'youtube-no-disponible', 'reintentar'],
    [new TypeError('corte'), 'red', 'reintentar'],
  ];
  for (const [r, ...esperado] of casos) await assert.rejects(avanzar(red(r), {fase: 'abrir'}, {subida: null}), conCodigo(...esperado));
});

// ------------------------------------------------------------------ subir

test('subir: pregunta antes de enviar y sigue desde lo que dice YouTube, no desde D1', async () => {
  // 308 sin Range: nada recibido, aunque D1 creyera que sí.
  const f = red(sigue(), sigue(`bytes=0-${TROZO - 1}`));
  assert.deepEqual(await avanzar(f, {enviados: 999}), {fase: 'subir', enviados: TROZO, subida: {uri: SESION, final: false}});
  const [pregunta, trozo] = f.vistas;
  assert.deepEqual([pregunta.method, pregunta.cuerpo, pregunta.headers['Content-Range'], pregunta.headers.Authorization], ['PUT', undefined, `bytes */${40 * MiB}`, 'Bearer ACCESO']);
  assert.deepEqual([trozo.method, trozo.cuerpo, trozo.headers['Content-Range'], trozo.headers['Content-Length'], trozo.headers['Content-Type'], trozo.headers.Authorization],
    ['PUT', TROZO, `bytes 0-${TROZO - 1}/${40 * MiB}`, String(TROZO), 'video/mp4', 'Bearer ACCESO']);
  assert.deepEqual(f.stock, [[0, TROZO - 1]]);

  // 308 con Range: continúa justo después, con un trozo entero.
  const g = red(sigue('bytes=0-1048575'), sigue(`bytes=0-${MiB + TROZO - 1}`));
  assert.equal((await avanzar(g, {})).enviados, MiB + TROZO);
  assert.deepEqual(g.stock, [[MiB, MiB + TROZO - 1]]);

  // Recibe solo una parte del trozo: se guarda lo que confirma YouTube.
  assert.equal((await avanzar(red(sigue(), sigue(`bytes=0-${MiB - 1}`)), {})).enviados, MiB);
});

test('subir: el último trozo se recorta y el 201 pasa a procesar', async () => {
  const f = red(sigue(`bytes=0-${2 * TROZO - 1}`), json({id: 'vid_EO-1'}, 201));
  assert.deepEqual(await avanzar(f, {}, {subida: {uri: SESION, final: true}}),
    {fase: 'procesar', idExterno: 'vid_EO-1', url: 'https://youtu.be/vid_EO-1', enviados: 40 * MiB, subida: null, esperarMs: 15000});
  assert.equal(f.vistas[1].headers['Content-Range'], `bytes ${2 * TROZO}-${40 * MiB - 1}/${40 * MiB}`);
  assert.equal(f.vistas[1].cuerpo, 8 * MiB);
});

test('subir: se perdió la respuesta final → se recupera el id sin enviar nada', async () => {
  for (const status of [200, 201]) {
    const f = red(json({id: 'abc'}, status));
    assert.equal((await avanzar(f, {enviados: 5})).idExterno, 'abc');
    assert.deepEqual([f.vistas.length, f.stock.length], [1, 0]);
  }
  await assert.rejects(avanzar(red(json({}, 201)), {}), conCodigo('respuesta-inesperada', 'reintentar'));
});

test('subir: antes del último trozo queda anotado; si entonces caduca la sesión, es dudoso', async () => {
  // El aviso se guarda al terminar el penúltimo…
  assert.equal((await avanzar(red(sigue(`bytes=0-${TROZO - 1}`), sigue(`bytes=0-${2 * TROZO - 1}`)), {})).subida.final, true);
  // …o en un paso propio, sin enviar bytes, si se perdió aquella respuesta.
  const f = red(sigue(`bytes=0-${2 * TROZO - 1}`));
  assert.deepEqual(await avanzar(f, {}), {fase: 'subir', enviados: 2 * TROZO, subida: {uri: SESION, final: true}});
  assert.equal(f.stock.length, 0);

  for (const status of [404, 410]) {
    await assert.rejects(avanzar(red(new Response('', {status})), {}), conCodigo('subida-caducada', 'reabrir'));
    await assert.rejects(avanzar(red(new Response('', {status})), {}, {subida: {uri: SESION, final: true}}), conCodigo('resultado-desconocido', 'dudoso'));
  }
  // Si YouTube confirma que faltaban bytes y rechaza el trozo, el vídeo seguro que no existe.
  await assert.rejects(avanzar(red(sigue(), new Response('', {status: 404})), {}, {bytes: MiB, subida: {uri: SESION, final: true}}), conCodigo('subida-caducada', 'reabrir'));
});

test('subir: 5xx, cortes, Retry-After y falta de avance', async () => {
  for (const status of [500, 502, 503, 504]) {
    await assert.rejects(avanzar(red(new Response('', {status})), {}), conCodigo('youtube-no-disponible', 'reintentar'));
    await assert.rejects(avanzar(red(sigue(), new Response('', {status})), {}), conCodigo('youtube-no-disponible', 'reintentar'));
  }
  await assert.rejects(avanzar(red(sigue(), new TypeError('corte')), {}), conCodigo('red', 'reintentar'));

  const espera = {'Retry-After': '20'};
  for (const r of [new Response('', {status: 503, headers: espera}), sigue('bytes=0-99', espera)]) {
    const f = red(r), paso = await avanzar(f, {enviados: 100});
    assert.deepEqual(paso, {fase: 'subir', enviados: 100, esperarMs: 20000});
    assert.equal(f.stock.length, 0, 'mientras pide esperar no se envía nada');
  }
  const tope = await avanzar(red(sigue(null, {'Retry-After': '86400'})), {});
  assert.equal(tope.esperarMs, 10 * MIN);
  const paso = await avanzar(red(sigue(), new Response('', {status: 503, headers: {'Retry-After': new Date(Date.now() + 30_000).toUTCString()}})), {});
  assert.ok(paso.enviados === 0 && paso.esperarMs > 25_000 && paso.esperarMs <= 30_000);

  assert.equal((await avanzar(red(sigue(), sigue()), {})).esperarMs, 5000, 'sin avance se espera');
  assert.deepEqual(await avanzar(red(sigue(`bytes=0-${40 * MiB - 1}`)), {}), {fase: 'subir', enviados: 40 * MiB, esperarMs: 5000});
});

test('subir: la pregunta y el trozo tienen plazo, y juntos caben en el turno de 120 s', async t => {
  const original = AbortSignal.timeout, pedidos = [];
  t.mock.method(AbortSignal, 'timeout', ms => { pedidos.push(ms); return original.call(AbortSignal, Math.ceil(ms / 1000)); });
  const pub = {fase: 'subir', enviados: 0, partes: [], consultas: 0, campos: CAMPOS};
  // Se cuelga la salida número `cual`: 1, la pregunta; 2, la lectura del Stock; 3, el envío.
  for (const cual of [1, 2, 3]) {
    pedidos.length = 0;
    const contesta = red(sigue(), json({id: 'abc'}, 201));
    contesta.total = 40 * MiB;
    let n = 0;
    const f = async (url, init) => {
      if (++n === cual) await new Promise((_, no) => { init.signal?.addEventListener('abort', () => no(init.signal.reason)); });
      return contesta(url, init);
    };
    await assert.rejects(youtube.avanzar({env, credenciales, destino: {idExterno: 'UC1', tipo: 'canal'}, subida: {uri: SESION, final: false}, pieza: piezaDe(40 * MiB), pub}, f),
      conCodigo('red', 'reintentar'), String(cual));
    assert.ok(pedidos.reduce((a, b) => a + b, 0) < 115_000, `${cual}: ${pedidos}`);
  }
  assert.equal(pedidos.length, 2, 'leer y enviar comparten plazo');
});

test('subir: Range incomprensible, redirección, cupo y límite del canal', async () => {
  for (const rango of ['bytes=5-10', 'bytes=0-', 'basura', `bytes=0-${40 * MiB}`]) {
    const f = red(sigue(rango));
    await assert.rejects(avanzar(f, {}), conCodigo('respuesta-inesperada', 'reintentar'));
    assert.equal(f.stock.length, 0);
  }
  await assert.rejects(avanzar(red(new Response(null, {status: 302, headers: {Location: 'https://malo.test'}})), {}), conCodigo('redireccion-inesperada', 'fallo'));
  await assert.rejects(avanzar(red(sigue(), errorApi(403, 'quotaExceeded')), {}), conCodigo('cuota-youtube', 'limite'));
  await assert.rejects(avanzar(red(errorApi(400, 'uploadLimitExceeded')), {}), conCodigo('limite-canal', 'fallo'));
  await assert.rejects(avanzar(red(errorApi(401, 'authError')), {}), conCodigo('conexion-caducada', 'reconectar'));
});

// ------------------------------------------------------------------ procesar

const consulta = (status, processingDetails) => json({items: [{id: 'abc', status, processingDetails}]});
const procesar = (f, pub = {}) => avanzar(f, {fase: 'procesar', idExterno: 'abc', url: 'https://youtu.be/abc', ...pub}, {subida: null});

test('procesar: esperas crecientes y publicado cuando YouTube lo confirma', async () => {
  const esperas = [];
  for (const consultas of [0, 1, 2, 3, 20]) {
    const f = red(consulta({uploadStatus: 'uploaded'}, {processingStatus: 'processing'}));
    const paso = await procesar(f, {consultas});
    assert.equal(paso.fase, 'procesar');
    assert.equal(f.vistas[0].url, 'https://www.googleapis.com/youtube/v3/videos?part=status,processingDetails&id=abc');
    esperas.push(paso.esperarMs / 1000);
  }
  assert.deepEqual(esperas, [30, 60, 120, 120, 120]);
  assert.deepEqual(await procesar(red(consulta({uploadStatus: 'processed'}))), {fase: 'publicado', publicado: true});
  assert.equal((await procesar(red(consulta({uploadStatus: 'uploaded'}, {processingStatus: 'succeeded'})))).publicado, true);
  assert.equal((await procesar(red(consulta({uploadStatus: 'uploaded'}, {processingStatus: 'terminated'})))).fase, 'procesar');
  assert.equal((await procesar(red(json({items: []})))).fase, 'procesar', 'recién subido puede no salir aún');
});

test('procesar: rechazado o fallido, con su motivo', async () => {
  const casos = [
    [{uploadStatus: 'rejected', rejectionReason: 'duplicate'}, null, 'video-duplicado'],
    [{uploadStatus: 'rejected', rejectionReason: 'copyright'}, null, 'video-rechazado-derechos'],
    [{uploadStatus: 'rejected', rejectionReason: 'nuevo<script>'}, null, 'video-rechazado'],
    [{uploadStatus: 'failed', failureReason: 'codec'}, null, 'procesado-fallido'],
    [{uploadStatus: 'failed', failureReason: 'toString'}, null, 'procesado-fallido'],
    [{uploadStatus: 'uploaded'}, {processingStatus: 'failed', processingFailureReason: 'transcodeFailed'}, 'procesado-fallido'],
    [{uploadStatus: 'deleted'}, null, 'video-borrado'],
  ];
  for (const [status, detalles, codigo] of casos) await assert.rejects(procesar(red(consulta(status, detalles))), conCodigo(codigo, 'fallo'));
});

test('procesar: a la hora se da por publicado con aviso, pero antes se pregunta', async () => {
  const viejo = {faseDesde: Date.now() - HORA};
  const conAviso = {fase: 'publicado', publicado: true, aviso: 'sigue-procesando'};
  assert.deepEqual(await procesar(red(consulta({uploadStatus: 'uploaded'}, {processingStatus: 'processing'})), viejo), conAviso);
  for (const r of [new Response('', {status: 503}), errorApi(403, 'quotaExceeded'), new TypeError('corte')]) assert.deepEqual(await procesar(red(r), viejo), conAviso);
  assert.equal((await procesar(red(consulta({uploadStatus: 'processed'})), viejo)).aviso, undefined);
  await assert.rejects(procesar(red(consulta({uploadStatus: 'rejected', rejectionReason: 'length'})), viejo), conCodigo('video-largo', 'fallo'));
});

test('procesar: no poder preguntar nunca convierte un vídeo subido en fallido', async () => {
  assert.equal((await procesar(red(errorApi(403, 'forbidden')))).aviso, 'sigue-procesando');
  assert.equal((await procesar(red(new Response('', {status: 400})))).publicado, true);
  // Un tropiezo cuenta como una consulta más: la espera crece, en vez de preguntar cada 2 segundos.
  const viejo = {faseDesde: Date.now() - HORA};
  for (const fallo of [() => new Response('', {status: 503}), () => new TypeError('corte')]) {
    assert.deepEqual(await procesar(red(fallo())), {fase: 'procesar', esperarMs: 30_000});
    assert.equal((await procesar(red(fallo()), {consultas: 9})).esperarMs, 120_000);
    assert.equal((await procesar(red(fallo()), viejo)).aviso, 'sigue-procesando');
  }
  await assert.rejects(procesar(red(errorApi(403, 'quotaExceeded'))), conCodigo('cuota-youtube', 'limite'));
  await assert.rejects(procesar(red(errorApi(401, 'authError'))), conCodigo('conexion-caducada', 'reconectar'));
});

test('una fase que no es de YouTube falla sin llamar a nadie', async () => {
  for (const fase of ['finalizar', 'crear', 'toString', undefined]) await assert.rejects(avanzar(red(), {fase}), conCodigo('fase-desconocida', 'fallo'));
});

// ------------------------------------------------------------------ de punta a punta

/* YouTube y Stock de mentira sobre HTTP real: comprueba el 308, los streams y el Content-Length que de
 * verdad salen por el cable. `cortes` son los PUT con datos cuya respuesta se pierde. */
async function montar(t, video, cortes = []) {
  const yt = {sesiones: 0, creados: [], peticiones: [], recibido: Buffer.alloc(0), vivo: true, puts: 0};
  const servidor = http.createServer(async (req, res) => {
    const trozos = [];
    for await (const c of req) trozos.push(c);
    const cuerpo = Buffer.concat(trozos);
    yt.peticiones.push({method: req.method, ruta: req.url, headers: req.headers, bytes: cuerpo.length});
    const responder = (status, headers = {}, datos = '') => res.writeHead(status, {'Content-Length': Buffer.byteLength(datos), ...headers}).end(datos);

    if (req.url.startsWith('/stock/')) {
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(req.headers.range).map(Number);
      return responder(206, {'Content-Range': `bytes ${a}-${b}/${video.length}`}, video.subarray(a, b + 1));
    }
    if (req.headers.authorization !== 'Bearer ACCESO') return responder(401);
    if (req.method === 'POST') {
      yt.sesiones++; yt.recibido = Buffer.alloc(0); yt.vivo = true;
      return responder(200, {Location: `https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=${yt.sesiones}`});
    }
    if (req.method === 'GET') return responder(200, {}, JSON.stringify({items: [{status: {uploadStatus: 'processed'}}]}));
    if (!yt.vivo) return responder(404);
    const rango = /^bytes (?:\*|(\d+)-(\d+))\/(\d+)$/.exec(req.headers['content-range']);
    if (rango[1] !== undefined) {
      assert.equal(Number(rango[1]), yt.recibido.length, 'trozos contiguos');
      assert.equal(Number(rango[2]) - Number(rango[1]) + 1, cuerpo.length);
      assert.equal(Number(req.headers['content-length']), cuerpo.length, 'longitud conocida, no chunked');
      yt.recibido = Buffer.concat([yt.recibido, cuerpo]);
      if (yt.recibido.length === video.length) yt.creados.push(createHash('sha256').update(yt.recibido).digest('hex'));
      if (cortes.includes(++yt.puts)) return req.socket.destroy();
    }
    if (yt.recibido.length === video.length) return responder(201, {}, JSON.stringify({id: 'vid-' + yt.creados.length}));
    return responder(308, yt.recibido.length ? {Range: `bytes=0-${yt.recibido.length - 1}`} : {});
  });
  await new Promise(listo => servidor.listen(0, '127.0.0.1', listo));
  t.after(() => new Promise(listo => { servidor.closeAllConnections(); servidor.close(listo); }));
  const {port} = servidor.address();
  // Solo cambia el host: lo demás es el fetch de verdad con las mismas opciones.
  const f = (url, init) => { const u = new URL(url); return fetch(`http://127.0.0.1:${port}${u.pathname}${u.search}`, init); };

  const base = {AUTH_DB: crearD1(), REDES_CLAVE_V1: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
  const email = 'ana@cliente.test';
  const conexion = await R.guardarConexion(base, {cliente: 'starbucks', red: 'youtube', email, titular: {id: 'UC1', nombre: 'Canal'},
    destinos: [{idExterno: 'UC1', tipo: 'canal', nombre: 'Canal', avatar: '', url: ''}],
    canje: {access: 'ACCESO', refresh: 'RENUEVA', accesoCaduca: Date.now() + HORA, renovacionCaduca: null, permisos: youtube.permisos, cuenta: 's'}});
  await R.activarDestino(base, {destino: conexion.destinos[0], activo: true, email});
  const {publicacion: {id: publicacion}} = await R.insertarPublicacion(base, {destino: conexion.destinos[0], email, campos: CAMPOS,
    pieza: {id: 'p1', url: STOCK, mime: 'video/mp4', bytes: video.length}});

  // El bucle de las rutas, en el orden que documenta _redes.js. Las esperas se saltan adelantando el reloj.
  let ahora = Date.now();
  const paso = async () => {
    ahora += 3 * HORA;
    const turno = await R.tomarTurno(base, {publicacion, ahora});
    assert.ok(turno);
    const carga = await R.cargarParaAvanzar(base, {publicacion, turno});
    try {
      const creds = await R.abrirCredenciales(base, carga), subida = await R.abrirSubida(base, carga);
      if (carga.publicacion.fase === 'abrir') await R.contarApertura(base, {publicacion, turno});
      const r = await youtube.avanzar({env, credenciales: creds, destino: carga.destino, pub: {...carga.publicacion, faseDesde: Date.now()}, subida, pieza: carga.pieza}, f);
      await R.guardarPaso(base, {carga, paso: r, ahora});
    } catch (error) {
      if (!(error instanceof ErrorRed)) throw error;
      await R.anotarError(base, {publicacion, turno, error, ahora});
    }
    return (await R.cargarPublicacion(base, {publicacion, email, ahora})).vista;
  };
  const hasta = async (listo, max = 20) => {
    const vistas = [];
    do vistas.push(await paso()); while (!listo(vistas.at(-1)) && vistas.length < max);
    return vistas;
  };
  return {yt, paso, hasta};
}
const azar = n => Buffer.from(Uint8Array.from({length: n}, (_, i) => (i * 7 + (i >> 8)) & 255));
const terminado = v => v.estado !== 'en_curso';

test('punta a punta: un vídeo de varios trozos llega idéntico y se publica', async t => {
  const video = azar(2 * TROZO + 12345);
  const {yt, hasta} = await montar(t, video);
  const vistas = await hasta(terminado);
  assert.deepEqual(vistas.map(v => [v.estado, v.fase, v.enviados]), [
    ['en_curso', 'subir', 0], ['en_curso', 'subir', TROZO], ['en_curso', 'subir', 2 * TROZO],
    ['en_curso', 'procesar', video.length], ['publicado', 'publicado', video.length]]);
  assert.equal(vistas.at(-1).url, 'https://youtu.be/vid-1');
  assert.deepEqual(yt.creados, [createHash('sha256').update(video).digest('hex')]);
  const preguntas = yt.peticiones.filter(p => p.method === 'PUT' && p.headers['content-range'].startsWith('bytes *'));
  assert.ok(preguntas.length === 3 && preguntas.every(p => p.headers['content-length'] === '0' && p.bytes === 0));
});

test('punta a punta: con respuestas perdidas a mitad y al final no se duplica', async t => {
  const video = azar(2 * TROZO + 10);
  const {yt, hasta} = await montar(t, video, [2, 3]);
  const vistas = await hasta(terminado);
  assert.equal(vistas.at(-1).estado, 'publicado');
  assert.deepEqual([yt.sesiones, yt.creados.length, yt.puts], [1, 1, 3]);
});

test('punta a punta: sesión caducada a mitad reabre; tras el último trozo queda dudosa y no se repite', async t => {
  const a = await montar(t, azar(2 * TROZO + 10));
  await a.paso(); await a.paso();
  a.yt.vivo = false;
  assert.equal((await a.paso()).fase, 'abrir');
  assert.equal((await a.hasta(terminado)).at(-1).estado, 'publicado');
  assert.deepEqual([a.yt.sesiones, a.yt.creados.length], [2, 1]);

  const b = await montar(t, azar(1000), [1]);
  await b.paso(); await b.paso(); // se crea el vídeo, pero la respuesta se pierde
  b.yt.vivo = false;
  const v = await b.paso();
  assert.deepEqual([v.estado, v.error, b.yt.sesiones], ['dudoso', 'resultado-desconocido', 1]);
});
