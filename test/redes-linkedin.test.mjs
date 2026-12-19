/* Proveedor LinkedIn del exportador a redes. LinkedIn y el Stock son simulados: aquí no sale nada a internet. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {crearD1} from './helpers/d1-sqlite.mjs';
import {ErrorRed} from '../functions/_redes-comun.js';
import * as R from '../functions/_redes.js';
import {LINKEDIN_VERSION, aComentario, escapar, linkedin} from '../functions/_redes-linkedin.js';

const MIB = 1024 * 1024, PARTE = 4 * MIB, HORA = 3_600_000;
const URN = 'urn:li:person:782bbtaQ', VIDEO = 'urn:li:video:C5505AQH-oV1q', IMAGEN = 'urn:li:image:C4E10AQFoyy';
const ENV = {REDES_LINKEDIN_CLIENT_ID: 'id-de-prueba', REDES_LINKEDIN_CLIENT_SECRET: 'prueba & más'};
const CREDENCIALES = {access: 'acceso-de-prueba', refresh: '', accesoCaduca: Date.now() + HORA, renovacionCaduca: null, permisos: [], cuenta: ''};
const DESTINO = {idExterno: URN, tipo: 'persona'};
const CAMPOS = {titulo: 'Verano', texto: 'Hola #verano', privacidad: 'CONNECTIONS'};
const conCodigo = (codigo, clase) => e => {
  assert.ok(e instanceof ErrorRed, String(e.stack || e));
  assert.equal(`${e.codigo}/${e.clase}`, `${codigo}/${clase}`);
  return true;
};
const json = (datos, status = 200, headers = {}) => new Response(JSON.stringify(datos), {status, headers: {'Content-Type': 'application/json', ...headers}});
const video = (bytes = 10 * MIB) => ({url: 'https://stock.admira.store/stock/p1/v.mp4', mime: 'video/mp4', bytes, tipo: 'video'});
const imagen = (bytes = 5000) => ({url: 'https://stock.admira.store/stock/p2/f.png', mime: 'image/png', bytes, tipo: 'imagen'});
const pub = (extra = {}) => ({fase: 'abrir', enviados: 0, partes: [], consultas: 0, creada: Date.now(), faseDesde: Date.now(),
  campos: CAMPOS, idExterno: '', url: '', ...extra});

/* Un LinkedIn que funciona. `cambiar` sustituye una operación: abrir, subir, finalizar, estado, post. Recibe
 * la petición y cuántas van de esa operación. Si devuelve undefined, responde el simulador. */
function simular(cambiar = {}, {pieza = video()} = {}) {
  const llamadas = [];
  const normal = {
    stock(p) {
      const [, a, b] = /bytes=(\d+)-(\d+)/.exec(p.headers.Range).map(Number);
      // El contenido no importa; el número de bytes sí, y LinkedIn (abajo) los cuenta.
      return new Response(new Uint8Array(b - a + 1).fill(a % 251), {status: 206, headers: {'Content-Range': `bytes ${a}-${b}/${pieza.bytes}`}});
    },
    abrir(p) {
      const {fileSizeBytes: total} = JSON.parse(p.body).initializeUploadRequest;
      const caduca = Date.now() + 24 * HORA;
      if (p.url.includes('/images')) {
        return json({value: {uploadUrlExpiresAt: caduca, uploadUrl: 'https://www.linkedin.com/dms-uploads/i/0?ut=FIRMA', image: IMAGEN}});
      }
      const uploadInstructions = [];
      // Como el ejemplo oficial: la última parte se anuncia entera aunque el fichero acabe antes.
      for (let a = 0; a < total; a += PARTE) uploadInstructions.push({uploadUrl: `https://www.linkedin.com/dms-uploads/v/${a}?ut=FIRMA`, firstByte: a, lastByte: a + PARTE - 1});
      return json({value: {uploadUrlsExpireAt: caduca, video: VIDEO, uploadInstructions, uploadToken: 'ficha-de-subida'}});
    },
    subir: (p, n) => new Response(null, {status: 200, headers: {ETag: `"/ambry/parte-${n}.bin"`}}),
    finalizar: () => new Response(null, {status: 200}),
    estado: () => json({id: VIDEO, status: 'AVAILABLE'}),
    post: () => new Response(null, {status: 201, headers: {'x-restli-id': 'urn:li:share:6844785523593134080'}}),
  };
  const cuenta = {};
  const f = async (url, init) => {
    const u = new URL(url);
    const tipo = u.hostname === 'stock.admira.store' ? 'stock'
      : init.method === 'PUT' ? 'subir'
        : u.searchParams.get('action') === 'initializeUpload' ? 'abrir'
          : u.searchParams.get('action') === 'finalizeUpload' ? 'finalizar'
            : u.pathname === '/rest/posts' ? 'post'
              : u.pathname.startsWith('/rest/videos/') ? 'estado' : 'desconocido';
    assert.notEqual(tipo, 'desconocido', `llamada inesperada: ${init.method} ${url}`);
    const p = {tipo, url, method: init.method || 'GET', headers: init.headers, body: init.body, redirect: init.redirect, signal: init.signal};
    if (tipo === 'subir') p.enviados = (await new Response(init.body).arrayBuffer()).byteLength;
    llamadas.push(p);
    cuenta[tipo] = (cuenta[tipo] || 0) + 1;
    return await cambiar[tipo]?.(p, cuenta[tipo]) ?? normal[tipo](p, cuenta[tipo]);
  };
  return {f, llamadas, de: tipo => llamadas.filter(l => l.tipo === tipo)};
}

const paso = (sim, {fase, subida = null, pieza = video(), destino = DESTINO, antesDeCrear = async () => {}, ...extra}) =>
  linkedin.avanzar({env: ENV, credenciales: CREDENCIALES, destino, pub: pub({fase, ...extra}), subida, pieza}, sim.f, {antesDeCrear});

// Repite avanzar() como lo haría la ruta, con las mismas reglas que guardarPaso. Devuelve cada paso.
async function hastaElFinal(sim, pieza, {tope = 60, campos = CAMPOS} = {}) {
  let estado = pub({campos}), subida = null;
  const pasos = [], avisos = [];
  while (pasos.length < tope) {
    const r = await linkedin.avanzar({env: ENV, credenciales: CREDENCIALES, destino: DESTINO, pub: estado, subida, pieza}, sim.f,
      {antesDeCrear: async () => { avisos.push(sim.de('post').length); }});
    pasos.push(r);
    if (r.publicado) return {pasos, avisos};
    estado = {...estado, ...Object.fromEntries(['enviados', 'partes'].filter(k => r[k] !== undefined).map(k => [k, r[k]])),
      fase: r.fase, consultas: r.fase === estado.fase ? estado.consultas + (r.fase === 'procesar' ? 1 : 0) : 0};
    if (r.subida !== undefined) subida = r.subida;
  }
  throw new Error('no termina');
}

const SUBIDA_LISTA = {medio: VIDEO, intentos: 0};
async function subidaAbierta(sim, pieza = video()) {
  return (await paso(sim, {fase: 'abrir', pieza})).subida;
}

// ------------------------------------------------------------------ OAuth

test('ficha del proveedor y configuración', () => {
  assert.equal(linkedin.id, 'linkedin');
  assert.deepEqual(linkedin.permisos, ['openid', 'profile', 'w_member_social']);
  assert.deepEqual(linkedin.tipos, ['video', 'imagen']);
  assert.equal(linkedin.configurado(ENV), true);
  for (const env of [undefined, {}, {...ENV, REDES_LINKEDIN_CLIENT_SECRET: ' '}, {REDES_LINKEDIN_CLIENT_ID: 'x'}]) assert.equal(linkedin.configurado(env), false);
  assert.throws(() => linkedin.autorizar({env: {}, state: 's', redireccion: 'https://admira.studio/x'}), conCodigo('red-no-configurada', 'fallo'));
});

test('autorizar: dirección exacta, con los espacios como %20 y sin PKCE ni secreto', () => {
  const url = linkedin.autorizar({env: ENV, state: 'st-1_A', reto: 'reto', redireccion: 'https://admira.studio/api/redes/linkedin/callback'});
  assert.equal(url, 'https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=id-de-prueba'
    + '&redirect_uri=https%3A%2F%2Fadmira.studio%2Fapi%2Fredes%2Flinkedin%2Fcallback&state=st-1_A&scope=openid%20profile%20w_member_social');
});

const token = (respuesta) => {
  const llamadas = [];
  return {llamadas, f: async (url, init) => { llamadas.push({url, init, campos: Object.fromEntries(new URLSearchParams(init.body))}); return respuesta(); }};
};

test('canjear: formulario correcto, caducidad y permisos concedidos en cualquier formato', async () => {
  for (const scope of ['openid profile w_member_social', 'openid,profile,w_member_social', 'openid%20profile%20w_member_social', 'openid, profile, w_member_social']) {
    const t = token(() => json({access_token: 'nuevo', expires_in: 5184000, scope}));
    const antes = Date.now();
    const canje = await linkedin.canjear({env: ENV, code: 'codigo', redireccion: 'https://admira.studio/cb'}, t.f);
    assert.deepEqual(canje.permisos, ['openid', 'profile', 'w_member_social'], scope);
    assert.ok(canje.accesoCaduca >= antes + 5184000_000 && canje.accesoCaduca <= Date.now() + 5184000_000);
    assert.deepEqual([canje.access, canje.refresh, canje.renovacionCaduca, canje.cuenta], ['nuevo', '', null, '']);
    assert.equal(t.llamadas[0].url, 'https://www.linkedin.com/oauth/v2/accessToken');
    assert.equal(t.llamadas[0].init.redirect, 'manual');
    assert.deepEqual(t.llamadas[0].campos, {client_id: 'id-de-prueba', client_secret: 'prueba & más', grant_type: 'authorization_code',
      code: 'codigo', redirect_uri: 'https://admira.studio/cb'});
  }
  const sinScope = await linkedin.canjear({env: ENV, code: 'c', redireccion: 'r'}, async () => json({access_token: 'n', expires_in: 10}));
  assert.deepEqual(sinScope.permisos, [], 'lo no confirmado no se da por concedido');
});

test('canjear: los errores no llevan ni el código ni el texto de LinkedIn', async () => {
  const pedir = respuesta => linkedin.canjear({env: ENV, code: 'CODIGO-PRIVADO', redireccion: 'r'}, async () => respuesta);
  await assert.rejects(pedir(json({error: 'invalid_request', error_description: 'code CODIGO-PRIVADO not found'}, 401)), e => {
    conCodigo('autorizacion-rechazada', 'fallo')(e);
    assert.equal(e.detalle, 'canjear 401 invalid_request');
    return true;
  });
  await assert.rejects(pedir(json({}, 503)), conCodigo('linkedin-no-disponible', 'reintentar'));
  await assert.rejects(pedir(json({scope: 'openid'})), conCodigo('respuesta-inesperada', 'reintentar'));
  await assert.rejects(pedir(new Response('<html>', {status: 200})), conCodigo('respuesta-inesperada', 'reintentar'));
});

test('renovar: sin token de renovación pide reconectar sin llamar; con él conserva lo que no llega', async () => {
  const nunca = async () => assert.fail('no debe llamar');
  await assert.rejects(linkedin.renovar({env: ENV, credenciales: CREDENCIALES}, nunca), conCodigo('conexion-caducada', 'reconectar'));

  const credenciales = {...CREDENCIALES, refresh: 'renueva-1', renovacionCaduca: 123, permisos: ['openid']};
  const t = token(() => json({access_token: 'otro', expires_in: 86400}));
  const r = await linkedin.renovar({env: ENV, credenciales}, t.f);
  assert.deepEqual([r.access, r.refresh, r.renovacionCaduca, r.permisos], ['otro', 'renueva-1', 123, ['openid']]);
  assert.deepEqual([t.llamadas[0].campos.grant_type, t.llamadas[0].campos.refresh_token], ['refresh_token', 'renueva-1']);

  const completo = await linkedin.renovar({env: ENV, credenciales},
    async () => json({access_token: 'otro', expires_in: 86400, refresh_token: 'renueva-2', refresh_token_expires_in: 439200, scope: 'openid,profile'}));
  assert.equal(completo.refresh, 'renueva-2');
  assert.ok(completo.renovacionCaduca > Date.now() + 439000_000);
});

test('renovar: solo un token gastado desconecta; un fallo de nuestra app, no', async () => {
  const credenciales = {...CREDENCIALES, refresh: 'renueva-1'};
  const con = (datos, status) => linkedin.renovar({env: ENV, credenciales}, async () => json(datos, status));
  const texto = 'The provided authorization grant or refresh token is invalid, expired or revoked';
  await assert.rejects(con({error: 'invalid_request', error_description: texto}, 400), conCodigo('conexion-caducada', 'reconectar'));
  await assert.rejects(con({error: 'invalid_grant'}, 400), conCodigo('conexion-caducada', 'reconectar'));
  await assert.rejects(con({error: 'invalid_client', error_description: 'Client authentication failed'}, 401), conCodigo('autorizacion-rechazada', 'fallo'));
  await assert.rejects(con({error: 'invalid_request', error_description: 'A required parameter "refresh_token" is missing'}, 400), conCodigo('autorizacion-rechazada', 'fallo'));
  await assert.rejects(con({error_description: 'expired'}, 500), conCodigo('linkedin-no-disponible', 'reintentar'));
  await assert.rejects(con({}, 429), conCodigo('limite-diario', 'limite'));
});

test('identificar: la persona es titular y único destino', async () => {
  let vista;
  const con = (datos, status) => linkedin.identificar({credenciales: CREDENCIALES}, async (url, init) => { vista = {url, init}; return json(datos, status); });
  const r = await con({sub: '782bbtaQ', name: 'Ana López', picture: 'https://media.licdn.com/a.jpg', email: 'no@se.usa'});
  assert.deepEqual(r, {titular: {id: URN, nombre: 'Ana López'},
    destinos: [{idExterno: URN, tipo: 'persona', nombre: 'Ana López', avatar: 'https://media.licdn.com/a.jpg', url: ''}]});
  assert.equal(vista.url, 'https://api.linkedin.com/v2/userinfo');
  assert.equal(vista.init.headers.Authorization, 'Bearer acceso-de-prueba');

  assert.equal((await con({sub: 'a', given_name: 'Ana', family_name: 'López'})).titular.nombre, 'Ana López');
  for (const malo of [{}, {sub: 'a'}, {name: 'Ana'}, {sub: 'a/b', name: 'Ana'}]) await assert.rejects(con(malo), conCodigo('identidad-no-disponible', 'fallo'));
  await assert.rejects(con({}, 401), conCodigo('conexion-caducada', 'reconectar'));
});

test('revocar: LinkedIn no lo permite y no se finge', async () => {
  assert.equal(await linkedin.revocar({env: ENV, credenciales: CREDENCIALES}, async () => assert.fail('no debe llamar')), false);
});

// ------------------------------------------------------------------ campos

test('validar: tamaños, duración, formatos, texto y privacidad', () => {
  const V = (pieza, campos = {}) => linkedin.validar({pieza, campos: {...CAMPOS, ...campos}}).map(e => `${e.campo}:${e.error}`);
  const mp4 = extra => ({tipo: 'video', mime: 'video/mp4', bytes: MIB, duracion: 20, ...extra});
  const casos = [
    [mp4(), {}, []],
    [mp4({bytes: 75 * 1024}), {}, []],
    [mp4({bytes: 75 * 1024 - 1}), {}, ['pieza:tamano-no-admitido']],
    [mp4({bytes: 500 * MIB}), {}, []],
    [mp4({bytes: 500 * MIB + 1}), {}, ['pieza:tamano-no-admitido']],
    [mp4({duracion: 3}), {}, []],
    [mp4({duracion: 2.9}), {}, ['pieza:duracion-no-admitida']],
    [mp4({duracion: 1800}), {}, []],
    [mp4({duracion: 1801}), {}, ['pieza:duracion-no-admitida']],
    [mp4({duracion: undefined}), {}, []],
    [mp4({mime: 'video/webm'}), {}, ['pieza:formato-no-admitido']],
    [mp4({mime: 'video/quicktime'}), {}, ['pieza:formato-no-admitido']],
    [mp4({mime: 'image/png'}), {}, ['pieza:formato-no-admitido']],
    [{tipo: 'imagen', mime: 'image/jpeg', bytes: 900}, {}, []],
    [{tipo: 'imagen', mime: 'image/gif', bytes: 900}, {}, []],
    [{tipo: 'imagen', mime: 'image/webp', bytes: 900}, {}, ['pieza:formato-no-admitido']],
    [{tipo: 'imagen', mime: 'image/png', bytes: 0}, {}, ['pieza:tamano-no-admitido']],
    [{tipo: 'imagen', mime: 'image/png', bytes: 9, ancho: 8000, alto: 6000}, {}, ['pieza:dimensiones-no-admitidas']],
    [undefined, {}, ['pieza:formato-no-admitido']],
    [mp4(), {texto: 'x'.repeat(3000)}, []],
    [mp4(), {texto: '('.repeat(3000)}, []], // se cuenta antes de escapar
    [mp4(), {texto: 'x'.repeat(3001)}, ['texto:demasiado-largo']],
    [mp4(), {texto: 7}, ['texto:no-valido']],
    [mp4(), {texto: '', titulo: ''}, []],
    [mp4(), {titulo: 'x'.repeat(201)}, ['titulo:demasiado-largo']],
    [mp4(), {privacidad: 'PUBLIC'}, []],
    [mp4(), {privacidad: ''}, ['privacidad:obligatorio']],
    [mp4(), {privacidad: undefined}, ['privacidad:obligatorio']],
    [mp4(), {privacidad: 'private'}, ['privacidad:no-valido']],
    [mp4(), {privacidad: 'LOGGED_IN'}, ['privacidad:no-valido']],
  ];
  for (const [pieza, campos, esperado] of casos) assert.deepEqual(V(pieza, campos), esperado, JSON.stringify([pieza, campos]).slice(0, 120));
  assert.deepEqual(linkedin.validar({pieza: mp4()}).map(e => e.campo), ['privacidad']);
});

test('escapar: los 15 caracteres reservados y ninguno más', () => {
  const reservados = '\\|{}@[]()<>#*_~';
  assert.equal(reservados.length, 15);
  assert.equal(escapar(reservados), [...reservados].map(c => '\\' + c).join(''));
  const libres = 'áñ 1.2-3, "comillas" \'a\' ¿qué? ¡eh! 50 % + & = / : ; $ ^ ` 🎉\n\t';
  assert.equal(escapar(libres), libres);
});

test('comentario: las etiquetas siguen siéndolo y el resto es texto', () => {
  const casos = [
    ['', ''],
    [undefined, ''],
    ['#verano', '{hashtag|\\#|verano}'],
    ['Hola #Café_2026, ¡ven!', 'Hola {hashtag|\\#|Café\\_2026}, ¡ven!'],
    ['(#uno #dos)', '\\({hashtag|\\#|uno} {hashtag|\\#|dos}\\)'],
    ['#uno#dos', '{hashtag|\\#|uno}\\#dos'],
    ['#2026verano', '{hashtag|\\#|2026verano}'],
    ['Somos el #1', 'Somos el \\#1'],
    ['## título', '\\#\\# título'],
    ['C# y #', 'C\\# y \\#'],
    ['https://a.test/mi_pagina#seccion', 'https://a.test/mi\\_pagina\\#seccion'],
    ['https://a.test/#inicio', 'https://a.test/\\#inicio'],
    ['@[Otro](urn:li:organization:1)', '\\@\\[Otro\\]\\(urn:li:organization:1\\)'],
    ['{hashtag|\\#|colado}', String.raw`\{hashtag\|\\\#\|colado\}`],
  ];
  for (const [entra, sale] of casos) assert.equal(aComentario(entra), sale, String(entra));
});

// ------------------------------------------------------------------ vídeo

test('vídeo completo: un paso por llamada, partes en orden y un solo post', async () => {
  const pieza = video(22 * MIB + 5); // seis partes: cuatro en una llamada y dos en la siguiente
  const sim = simular({estado: (p, n) => json({status: n === 1 ? 'PROCESSING' : 'AVAILABLE'})}, {pieza});
  const {pasos, avisos} = await hastaElFinal(sim, pieza);
  assert.deepEqual(pasos.map(p => p.fase), ['subir', 'subir', 'finalizar', 'procesar', 'procesar', 'crear', 'publicado']);
  assert.deepEqual(pasos.map(p => p.esperarMs), [undefined, undefined, undefined, 15000, 30000, undefined, undefined]);
  assert.deepEqual(pasos.slice(1, 3).map(p => p.enviados), [16 * MIB, pieza.bytes]);

  // Rangos inclusivos, la última parte recortada y cada una a su dirección.
  assert.deepEqual(sim.de('stock').map(l => l.headers.Range), [0, 1, 2, 3, 4, 5].map(i => `bytes=${i * PARTE}-${Math.min((i + 1) * PARTE, pieza.bytes) - 1}`));
  assert.deepEqual(sim.de('subir').map(l => l.enviados), [PARTE, PARTE, PARTE, PARTE, PARTE, 2 * MIB + 5]);
  sim.de('subir').forEach((l, i) => {
    assert.equal(l.url, `https://www.linkedin.com/dms-uploads/v/${i * PARTE}?ut=FIRMA`);
    assert.ok(!Object.keys(l.headers).some(k => k.toLowerCase() === 'authorization'), 'el vídeo se sube sin token');
    assert.equal(l.headers['Content-Type'], 'application/octet-stream');
    assert.equal(l.headers['Content-Length'], String(l.enviados));
  });

  assert.deepEqual(JSON.parse(sim.de('abrir')[0].body), {initializeUploadRequest: {owner: URN, fileSizeBytes: pieza.bytes, uploadCaptions: false, uploadThumbnail: false}});
  assert.deepEqual(JSON.parse(sim.de('finalizar')[0].body), {finalizeUploadRequest: {video: VIDEO, uploadToken: 'ficha-de-subida',
    uploadedPartIds: [1, 2, 3, 4, 5, 6].map(n => `/ambry/parte-${n}.bin`)}}, 'ETag en orden y sin comillas');
  assert.equal(sim.de('estado')[0].url, 'https://api.linkedin.com/rest/videos/urn%3Ali%3Avideo%3AC5505AQH-oV1q');

  assert.deepEqual(avisos, [0], 'antesDeCrear se llama una vez y antes del POST');
  assert.equal(sim.de('post').length, 1);
  assert.deepEqual(JSON.parse(sim.de('post')[0].body), {
    author: URN, commentary: 'Hola {hashtag|\\#|verano}', visibility: 'CONNECTIONS',
    distribution: {feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: []},
    content: {media: {id: VIDEO, title: 'Verano'}}, lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false});
  assert.deepEqual(pasos.at(-1), {fase: 'publicado', publicado: true, idExterno: 'urn:li:share:6844785523593134080',
    url: 'https://www.linkedin.com/feed/update/urn:li:share:6844785523593134080/'});

  for (const l of sim.llamadas.filter(x => x.url.startsWith('https://api.linkedin.com'))) {
    assert.equal(l.headers.Authorization, 'Bearer acceso-de-prueba');
    assert.equal(l.headers['Linkedin-Version'], LINKEDIN_VERSION);
    assert.equal(l.headers['X-Restli-Protocol-Version'], '2.0.0');
  }
  assert.ok(sim.llamadas.every(l => l.redirect === 'manual'));
  assert.ok(sim.llamadas.filter(l => l.tipo !== 'stock').every(l => l.signal), 'ninguna llamada a LinkedIn sin plazo');
});

test('al finalizar se olvidan las direcciones y la ficha de subida', async () => {
  const pieza = video(), sim = simular({}, {pieza});
  const {pasos} = await hastaElFinal(sim, pieza);
  assert.deepEqual(pasos.find(p => p.fase === 'procesar').subida, {medio: VIDEO, intentos: 0});
});

test('abrir: no se aceptan partes con huecos, ni respuestas a medias, ni direcciones ajenas', async () => {
  const abrirCon = value => paso(simular({abrir: () => json({value})}), {fase: 'abrir', pieza: video(PARTE + 100)});
  const a = {uploadUrl: 'https://www.linkedin.com/dms-uploads/a', firstByte: 0, lastByte: PARTE - 1};
  const b = {uploadUrl: 'https://www.linkedin.com/dms-uploads/b', firstByte: PARTE, lastByte: 2 * PARTE - 1};
  const bien = await abrirCon({video: VIDEO, uploadInstructions: [a, b]});
  assert.deepEqual(bien.subida, {medio: VIDEO, caduca: 0, token: '', instrucciones: [{url: a.uploadUrl, desde: 0, hasta: PARTE - 1}, {url: b.uploadUrl, desde: PARTE, hasta: PARTE + 99}]});
  assert.deepEqual([bien.fase, bien.enviados, bien.partes], ['subir', 0, []]);
  for (const malo of [{}, {uploadInstructions: [a, b]}, {video: VIDEO}, {video: VIDEO, uploadInstructions: []}, {video: VIDEO, uploadInstructions: [a]},
    {video: VIDEO, uploadInstructions: [b, a]}, {video: VIDEO, uploadInstructions: [a, {...b, firstByte: PARTE + 1}]},
    {video: VIDEO, uploadInstructions: [a, a, b]}, {video: VIDEO, uploadInstructions: [{...a, lastByte: 'x'}]}, {video: 'https://malo.test', uploadInstructions: [a, b]}]) {
    await assert.rejects(abrirCon(malo), conCodigo('respuesta-inesperada', 'reintentar'), JSON.stringify(malo));
  }
  for (const uploadUrl of ['https://malo.test/x', 'http://www.linkedin.com/x', 'https://www.linkedin.com.malo.test/x', 'https://u@www.linkedin.com/x', undefined]) {
    await assert.rejects(abrirCon({video: VIDEO, uploadInstructions: [{...a, uploadUrl}, b]}), conCodigo('destino-no-admitido', 'fallo'), String(uploadUrl));
  }
});

test('una dirección guardada que apunta fuera no recibe ni el vídeo ni el token', async () => {
  const sim = simular();
  const instrucciones = [{url: 'https://malo.test/x', desde: 0, hasta: PARTE - 1}];
  await assert.rejects(paso(sim, {fase: 'subir', pieza: video(PARTE), subida: {medio: VIDEO, caduca: 0, token: '', instrucciones}}), conCodigo('destino-no-admitido', 'fallo'));
  await assert.rejects(paso(sim, {fase: 'subir', pieza: imagen(), subida: {medio: IMAGEN, caduca: 0, url: 'https://malo.test/x'}}), conCodigo('destino-no-admitido', 'fallo'));
  assert.equal(sim.llamadas.length, 0);
});

test('abrir y crear: con los campos mal guardados no se llama a LinkedIn', async () => {
  for (const campos of [{...CAMPOS, privacidad: undefined}, {...CAMPOS, texto: 'x'.repeat(3001)}, {}]) {
    for (const extra of [{fase: 'abrir'}, {fase: 'crear', subida: SUBIDA_LISTA}]) {
      const sim = simular();
      await assert.rejects(paso(sim, {...extra, campos, antesDeCrear: () => assert.fail('no debe anunciar la creación')}), conCodigo('campos', 'fallo'));
      assert.equal(sim.llamadas.length, 0);
    }
  }
});

test('solo publica en un perfil personal', async () => {
  for (const destino of [undefined, {idExterno: 'urn:li:organization:1', tipo: 'pagina'}, {idExterno: URN, tipo: 'pagina'}, {idExterno: 'urn:li:organization:1', tipo: 'persona'}]) {
    const sim = simular();
    await assert.rejects(linkedin.avanzar({credenciales: CREDENCIALES, destino, pub: pub(), subida: null, pieza: video()}, sim.f, {}), conCodigo('destino-no-valido', 'fallo'));
    assert.equal(sim.llamadas.length, 0);
  }
});

test('subir: continúa por la parte que falta y conserva las que ya están', async () => {
  const pieza = video(22 * MIB), sim = simular({}, {pieza});
  const subida = await subidaAbierta(sim, pieza);
  const r = await paso(sim, {fase: 'subir', subida, pieza, partes: ['a', 'b', 'c'], enviados: 3 * PARTE});
  assert.deepEqual(r, {fase: 'finalizar', enviados: pieza.bytes, partes: ['a', 'b', 'c', '/ambry/parte-1.bin', '/ambry/parte-2.bin', '/ambry/parte-3.bin']});
  assert.deepEqual(sim.de('stock').map(l => l.headers.Range.split('-')[0]), [3, 4, 5].map(i => `bytes=${i * PARTE}`));
});

test('subir: un tropiezo a mitad guarda lo hecho; en la primera parte se cuenta', async () => {
  const pieza = video(16 * MIB);
  const fallos = {
    corte: [() => { throw new TypeError('cortado'); }, 'red', 'reintentar'],
    '503': [() => new Response('', {status: 503}), 'linkedin-no-disponible', 'reintentar'],
    '429': [() => json({}, 429), 'limite-diario', 'limite'],
    'sin ETag': [() => new Response(null, {status: 200}), 'respuesta-inesperada', 'reintentar'],
  };
  for (const [nombre, [fallar, codigo, clase]] of Object.entries(fallos)) {
    const sim = simular({subir: (p, n) => (n === 3 ? fallar() : undefined)}, {pieza});
    const subida = await subidaAbierta(sim, pieza);
    assert.deepEqual(await paso(sim, {fase: 'subir', subida, pieza}),
      {fase: 'subir', enviados: 2 * PARTE, partes: ['/ambry/parte-1.bin', '/ambry/parte-2.bin'], esperarMs: 2000}, nombre);
    const siempre = simular({subir: fallar}, {pieza});
    await assert.rejects(paso(siempre, {fase: 'subir', subida, pieza, partes: ['a', 'b']}), conCodigo(codigo, clase), nombre);
  }
});

test('subir: con conexión lenta para antes de perder el turno', async t => {
  const pieza = video(16 * MIB);
  const sim = simular({subir: () => { t.mock.timers.tick(30_000); }}, {pieza});
  const subida = await subidaAbierta(sim, pieza);
  t.mock.timers.enable({apis: ['Date'], now: Date.now()});
  const r = await paso(sim, {fase: 'subir', subida, pieza});
  assert.deepEqual([r.fase, r.partes.length, r.enviados, r.esperarMs], ['subir', 2, 2 * PARTE, undefined]);
});

test('subir: dirección caducada vuelve a abrir y nunca culpa a la cuenta', async () => {
  const sim = simular();
  const subida = await subidaAbierta(sim);
  const antes = sim.llamadas.length;
  await assert.rejects(paso(sim, {fase: 'subir', subida: {...subida, caduca: Date.now() + 30_000}}), conCodigo('subida-caducada', 'reabrir'));
  for (const perdida of [null, {}, {medio: IMAGEN, instrucciones: subida.instrucciones}]) {
    await assert.rejects(paso(sim, {fase: 'subir', subida: perdida}), conCodigo('subida-caducada', 'reabrir'));
  }
  await assert.rejects(paso(sim, {fase: 'subir', subida, partes: ['a', 'b', 'c', 'd']}), conCodigo('subida-caducada', 'reabrir'));
  assert.equal(sim.llamadas.length, antes, 'se sabe sin llamar');

  for (const respuesta of [() => json({}, 401), () => json({}, 404), () => json({code: 'EXPIRED_UPLOAD_URL'}, 400), () => json({message: 'EXPIRED_UPLOAD_URL'}, 400)]) {
    await assert.rejects(paso(simular({subir: respuesta}), {fase: 'subir', subida}), conCodigo('subida-caducada', 'reabrir'));
    // También a mitad de una llamada: lo subido a direcciones caducadas no sirve.
    await assert.rejects(paso(simular({subir: (p, n) => (n === 2 ? respuesta() : undefined)}), {fase: 'subir', subida}), conCodigo('subida-caducada', 'reabrir'));
  }
  await assert.rejects(paso(simular({subir: () => json({}, 413)}), {fase: 'subir', subida}), conCodigo('contenido-rechazado', 'fallo'));
  await assert.rejects(paso(simular({subir: () => new Response(null, {status: 302, headers: {Location: 'https://malo.test'}})}), {fase: 'subir', subida}), conCodigo('redireccion-inesperada', 'fallo'));
});

test('subir: si la pieza cambia en el Stock no se mezcla', async () => {
  const sim = simular();
  const subida = await subidaAbierta(sim);
  const cambiada = simular({stock: (p, n) => (n === 2 ? new Response('x', {status: 206, headers: {'Content-Range': `bytes ${PARTE}-${2 * PARTE - 1}/999999999`}}) : undefined)});
  await assert.rejects(paso(cambiada, {fase: 'subir', subida}), conCodigo('pieza-cambiada', 'fallo'));
});

test('finalizar: si lo rechaza, manda el estado del vídeo', async () => {
  const pieza = video(), partes = ['a', 'b', 'c'];
  const subida = await subidaAbierta(simular());
  const con = (cambiar, extra = {}) => paso(simular({finalizar: () => json({message: 'no'}, 400), ...cambiar}), {fase: 'finalizar', subida, pieza, partes, ...extra});
  for (const status of ['PROCESSING', 'AVAILABLE']) {
    assert.deepEqual(await con({estado: () => json({status})}), {fase: 'procesar', subida: SUBIDA_LISTA, esperarMs: 15000}, 'ya estaba finalizado: ' + status);
  }
  await assert.rejects(con({estado: () => json({status: 'PROCESSING_FAILED'})}), conCodigo('proceso-fallido', 'fallo'));
  await assert.rejects(con({estado: () => json({status: 'WAITING_UPLOAD'})}), conCodigo('subida-caducada', 'reabrir'));
  await assert.rejects(con({estado: () => json({}, 403)}), conCodigo('subida-caducada', 'reabrir'));
  await assert.rejects(con({}, {partes: ['a']}), conCodigo('subida-caducada', 'reabrir'));
  for (const [status, codigo, clase] of [[401, 'conexion-caducada', 'reconectar'], [403, 'permiso-denegado', 'fallo'], [429, 'limite-diario', 'limite'], [500, 'linkedin-no-disponible', 'reintentar'], [426, 'version-retirada', 'fallo']]) {
    const sim = simular({finalizar: () => json({}, status)});
    await assert.rejects(paso(sim, {fase: 'finalizar', subida, pieza, partes}), conCodigo(codigo, clase));
    assert.equal(sim.de('estado').length, 0);
  }
});

test('finalizar: la ficha de subida se envía aunque venga vacía', async () => {
  const sim = simular(), subida = {...await subidaAbierta(sim), token: ''};
  await paso(sim, {fase: 'finalizar', subida, partes: ['a', 'b', 'c']});
  assert.equal(JSON.parse(sim.de('finalizar')[0].body).finalizeUploadRequest.uploadToken, '');
});

test('procesar: esperas crecientes, veinte consultas y una hora como mucho', async () => {
  const con = (status, extra = {}) => paso(simular({estado: () => json({status})}), {fase: 'procesar', subida: SUBIDA_LISTA, ...extra});
  const esperas = [];
  for (let consultas = 0; consultas < 19; consultas++) esperas.push((await con('PROCESSING', {consultas})).esperarMs / 1000);
  assert.deepEqual(esperas, [30, 60, ...Array(17).fill(120)]);
  await assert.rejects(con('PROCESSING', {consultas: 19}), conCodigo('proceso-sin-terminar', 'fallo'));
  await assert.rejects(con('WAITING_UPLOAD', {faseDesde: Date.now() - HORA}), conCodigo('proceso-sin-terminar', 'fallo'));
  assert.deepEqual(await con('AVAILABLE', {consultas: 19, faseDesde: Date.now() - HORA}), {fase: 'crear'}, 'si ya está, se publica');
  assert.equal((await con('ALGO_NUEVO')).fase, 'procesar');
  await assert.rejects(paso(simular({estado: () => json({status: 'PROCESSING_FAILED', processingFailureReason: 'Códec no admitido'})}), {fase: 'procesar', subida: SUBIDA_LISTA}), e => {
    conCodigo('proceso-fallido', 'fallo')(e);
    return e.detalle === 'Códec no admitido';
  });
});

test('procesar: sin permiso para consultar espera 30 s y publica igualmente', async () => {
  const pieza = video(), sim = simular({estado: () => json({}, 403)}, {pieza});
  const {pasos} = await hastaElFinal(sim, pieza);
  assert.deepEqual(pasos.slice(-3).map(p => [p.fase, p.esperarMs]), [['procesar', 15000], ['crear', 30000], ['publicado', undefined]]);
  assert.equal(sim.de('estado').length, 1);

  const en = status => paso(simular({estado: () => json({}, status)}), {fase: 'procesar', subida: SUBIDA_LISTA});
  assert.equal((await en(404)).fase, 'procesar');
  await assert.rejects(en(401), conCodigo('conexion-caducada', 'reconectar'));
  await assert.rejects(en(429), conCodigo('limite-diario', 'limite'));
});

test('procesar: si LinkedIn no contesta, cuenta como consulta y tiene final', async () => {
  for (const estado of [() => json({}, 502), () => { throw new TypeError('cortado'); }]) {
    const con = extra => paso(simular({estado}), {fase: 'procesar', subida: SUBIDA_LISTA, ...extra});
    assert.deepEqual(await con(), {fase: 'procesar', esperarMs: 30_000});
    assert.equal((await con({consultas: 5})).esperarMs, 120_000);
    await assert.rejects(con({consultas: 19}), conCodigo('proceso-sin-terminar', 'fallo'));
    await assert.rejects(con({faseDesde: Date.now() - HORA}), conCodigo('proceso-sin-terminar', 'fallo'));
  }
});

// ------------------------------------------------------------------ crear

test('crear: ante cualquier duda es dudoso y no se repite', async () => {
  const dudas = {
    corte: () => { throw new TypeError('cortado'); },
    'plazo vencido': () => { throw new DOMException('tarde', 'TimeoutError'); },
    500: () => json({}, 500), 503: () => json({}, 503), 504: () => json({}, 504), 408: () => json({}, 408),
    redirección: () => new Response(null, {status: 302}),
    '200 sin id': () => json({}, 200),
  };
  for (const [nombre, post] of Object.entries(dudas)) {
    const sim = simular({post});
    await assert.rejects(paso(sim, {fase: 'crear', subida: SUBIDA_LISTA}), conCodigo('resultado-desconocido', 'dudoso'), nombre);
    assert.equal(sim.de('post').length, 1, nombre);
  }
  const sim = simular();
  await assert.rejects(paso(sim, {fase: 'creando', subida: SUBIDA_LISTA}), conCodigo('resultado-desconocido', 'dudoso'));
  assert.equal(sim.llamadas.length, 0);
});

test('crear: un rechazo claro no es dudoso, y un 429 no pierde el vídeo', async () => {
  const casos = [[400, {}, 'contenido-rechazado', 'fallo'], [401, {}, 'conexion-caducada', 'reconectar'], [403, {}, 'permiso-denegado', 'fallo'],
    [422, {message: 'Content is a duplicate of urn:li:share:1'}, 'publicacion-duplicada', 'fallo'], [422, {}, 'contenido-rechazado', 'fallo'],
    [429, {}, 'limite-diario', 'limite'], [426, {}, 'version-retirada', 'fallo'],
    [400, {errorDetails: {inputErrors: [{code: 'MEDIA_ASSET_PROCESSING_FAILED'}]}}, 'proceso-fallido', 'fallo']];
  for (const [status, datos, codigo, clase] of casos) {
    await assert.rejects(paso(simular({post: () => json(datos, status)}), {fase: 'crear', subida: SUBIDA_LISTA}), conCodigo(codigo, clase), String(status));
  }
});

test('crear: si el fichero aún no está listo, espera y vuelve, con final', async () => {
  const post = () => json({code: 'MEDIA_ASSET_WAITING_UPLOAD'}, 400);
  const con = intentos => paso(simular({post}), {fase: 'crear', subida: {medio: VIDEO, intentos}});
  assert.deepEqual(await con(0), {fase: 'crear', subida: {medio: VIDEO, intentos: 1}, esperarMs: 30000});
  assert.equal((await con(3)).esperarMs, 120000);
  await assert.rejects(con(4), conCodigo('proceso-sin-terminar', 'fallo'));
});

test('crear: un 409 es un conflicto de escritura y se repite, con final', async () => {
  const post = () => json({code: 'CONFLICT'}, 409);
  const con = intentos => paso(simular({post}), {fase: 'crear', subida: {medio: VIDEO, intentos}});
  assert.deepEqual(await con(0), {fase: 'crear', subida: {medio: VIDEO, intentos: 1}, esperarMs: 30_000});
  await assert.rejects(con(4), conCodigo('proceso-sin-terminar', 'fallo'));
});

test('crear: sin anotar antes no se llama', async () => {
  const sim = simular();
  const turno = new ErrorRed('turno-perdido', 'reintentar');
  await assert.rejects(paso(sim, {fase: 'crear', subida: SUBIDA_LISTA, antesDeCrear: async () => { throw turno; }}), e => e === turno);
  await assert.rejects(paso(sim, {fase: 'crear', subida: SUBIDA_LISTA, antesDeCrear: null}), TypeError);
  await assert.rejects(paso(sim, {fase: 'inventada', subida: SUBIDA_LISTA}), TypeError);
  assert.equal(sim.llamadas.length, 0);
});

test('crear: el id se comprueba antes de hacer el enlace', async () => {
  const con = (id, status = 201) => paso(simular({post: () => new Response(null, {status, headers: id ? {'x-restli-id': id} : {}})}), {fase: 'crear', subida: SUBIDA_LISTA});
  const r = await con('urn%3Ali%3AugcPost%3A68447');
  assert.deepEqual([r.idExterno, r.url], ['urn:li:ugcPost:68447', 'https://www.linkedin.com/feed/update/urn:li:ugcPost:68447/']);
  for (const id of ['', 'urn:li:share:1/../../x', 'javascript:alert(1)']) assert.deepEqual(await con(id), {fase: 'publicado', publicado: true, aviso: 'sin-enlace'});
});

test('crear: un título vacío no se envía y el texto vacío va vacío', async () => {
  const sim = simular();
  await paso(sim, {fase: 'crear', subida: SUBIDA_LISTA, campos: {titulo: ' ', texto: '', privacidad: 'PUBLIC'}});
  const cuerpo = JSON.parse(sim.de('post')[0].body);
  assert.deepEqual([cuerpo.content, cuerpo.commentary, cuerpo.visibility], [{media: {id: VIDEO}}, '', 'PUBLIC']);
});

// ------------------------------------------------------------------ imagen

test('imagen completa: un envío con token, sin finalizar ni consultar', async () => {
  const pieza = imagen(), sim = simular({}, {pieza});
  const {pasos, avisos} = await hastaElFinal(sim, pieza);
  assert.deepEqual(pasos.map(p => p.fase), ['subir', 'crear', 'publicado']);
  assert.deepEqual(pasos[1], {fase: 'crear', enviados: 5000, subida: {medio: IMAGEN, intentos: 0}, esperarMs: 5000});
  assert.deepEqual(sim.llamadas.map(l => l.tipo), ['abrir', 'stock', 'subir', 'post']);
  assert.equal(sim.de('abrir')[0].url, 'https://api.linkedin.com/rest/images?action=initializeUpload');
  assert.deepEqual(JSON.parse(sim.de('abrir')[0].body), {initializeUploadRequest: {owner: URN}});
  assert.equal(sim.de('subir')[0].headers.Authorization, 'Bearer acceso-de-prueba');
  assert.equal(sim.de('subir')[0].enviados, 5000);
  assert.deepEqual(JSON.parse(sim.de('post')[0].body).content, {media: {id: IMAGEN, altText: 'Verano'}});
  assert.deepEqual(avisos, [0]);
});

test('imagen: 401 al subir reabre; no desconecta la cuenta', async () => {
  const pieza = imagen(), subida = {medio: IMAGEN, caduca: 0, url: 'https://www.linkedin.com/dms-uploads/i'};
  const con = (subir, s = subida) => paso(simular({subir}, {pieza}), {fase: 'subir', pieza, subida: s});
  await assert.rejects(con(() => json({}, 401)), conCodigo('subida-caducada', 'reabrir'));
  await assert.rejects(con(undefined, {...subida, caduca: 1}), conCodigo('subida-caducada', 'reabrir'));
  await assert.rejects(con(() => json({}, 429)), conCodigo('limite-diario', 'limite'));
  await assert.rejects(con(() => json({}, 400)), conCodigo('contenido-rechazado', 'fallo'));
});

// ------------------------------------------------------------------ fugas y base de datos

test('los errores no llevan token, secreto ni direcciones de subida', async () => {
  const hablador = {message: 'Bearer acceso-de-prueba https://www.linkedin.com/dms-uploads/v/0?ut=FIRMA', code: 'algo con espacios', status: 400};
  const subida = await subidaAbierta(simular());
  const intentos = [['abrir', {abrir: () => json(hablador, 400)}], ['subir', {subir: () => json(hablador, 400)}],
    ['procesar', {estado: () => json(hablador, 400)}], ['crear', {post: () => json(hablador, 400)}], ['crear', {post: () => json(hablador, 500)}],
    ['subir', {subir: p => { throw new Error('fetch failed ' + p.url); }}]];
  for (const [fase, cambiar] of intentos) {
    await assert.rejects(paso(simular(cambiar), {fase, subida: fase === 'subir' ? subida : SUBIDA_LISTA}), e => {
      assert.ok(e instanceof ErrorRed);
      assert.doesNotMatch(JSON.stringify([e.codigo, e.message, e.detalle, String(e.cause ?? '')]), /acceso-de-prueba|FIRMA|dms-uploads|espacios/);
      return true;
    });
  }
});

/* El bucle de verdad, con D1: lo que hará la ruta. */
async function conBase(sim, pieza = video()) {
  const env = {...ENV, AUTH_DB: crearD1(), REDES_CLAVE_V1: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
  const email = 'ana@cliente.test';
  let ahora = Date.now();
  const {destinos: [destino]} = await R.guardarConexion(env, {cliente: 'starbucks', red: 'linkedin', email, ahora,
    canje: await linkedin.canjear({env, code: 'c', redireccion: 'r'}, async () => json({access_token: 'acceso-de-prueba', expires_in: 5184000, scope: 'openid,profile,w_member_social'})),
    ...await linkedin.identificar({credenciales: CREDENCIALES}, async () => json({sub: '782bbtaQ', name: 'Ana'}))});
  await R.activarDestino(env, {destino, activo: true, email});
  const {publicacion: {id}} = await R.insertarPublicacion(env, {destino, email, campos: CAMPOS, pieza: {id: 'p1', url: pieza.url, mime: pieza.mime, bytes: pieza.bytes}, ahora});
  const ver = async () => (await R.cargarPublicacion(env, {publicacion: id, email, ahora})).vista;
  const fila = () => ({...env.AUTH_DB.sqlite.prepare('SELECT * FROM redes_publicaciones').get()});
  async function vuelta() {
    const turno = await R.tomarTurno(env, {publicacion: id, ahora});
    assert.ok(turno, 'debería tocar');
    const carga = await R.cargarParaAvanzar(env, {publicacion: id, turno});
    try {
      const credenciales = await R.abrirCredenciales(env, carga), subida = await R.abrirSubida(env, carga);
      if (carga.publicacion.fase === 'abrir') await R.contarApertura(env, {publicacion: id, turno});
      const r = await linkedin.avanzar({env, credenciales, destino: carga.destino, pub: carga.publicacion, subida, pieza: carga.pieza}, sim.f,
        {antesDeCrear: () => R.marcarCreando(env, {publicacion: id, turno, ahora})});
      assert.ok(await R.guardarPaso(env, {carga, paso: r, ahora}));
    } catch (error) {
      assert.ok(await R.anotarError(env, {publicacion: id, turno, error, ahora}));
    }
    const vista = await ver();
    ahora += vista.esperar_ms;
    return vista;
  }
  async function hasta(estado, tope = 40) {
    for (let i = 0; i < tope; i++) {
      const v = await vuelta();
      if (v.estado === estado) return v;
      assert.equal(v.estado, 'en_curso', `${v.estado}: ${v.error}`);
    }
    throw new Error('no llega a ' + estado);
  }
  return {vuelta, hasta, fila, env, id};
}

test('con D1: publica de principio a fin y no guarda nada legible de la subida', async () => {
  const sim = simular(), b = await conBase(sim);
  await b.vuelta();
  assert.doesNotMatch(JSON.stringify(b.fila()), /dms-uploads|ficha-de-subida|acceso-de-prueba/);
  const v = await b.hasta('publicado');
  assert.equal(v.url, 'https://www.linkedin.com/feed/update/urn:li:share:6844785523593134080/');
  assert.equal(sim.de('post').length, 1);
  assert.equal(b.fila().subida, null);
});

test('con D1: un 429 al crear espera una hora y publica el mismo vídeo', async () => {
  const sim = simular({post: (p, n) => (n === 1 ? json({}, 429) : undefined)}), b = await conBase(sim);
  let v;
  do v = await b.vuelta(); while (v.aviso !== 'limite-diario');
  assert.deepEqual([v.estado, v.fase, v.esperar_ms], ['en_curso', 'crear', HORA]);
  await b.hasta('publicado');
  assert.deepEqual([sim.de('abrir').length, sim.de('post').length], [1, 2]);
});

test('con D1: un corte al crear queda dudoso y ya no avanza', async () => {
  const sim = simular({post: () => json({}, 502)}), b = await conBase(sim);
  const v = await b.hasta('dudoso');
  assert.equal(v.error, 'resultado-desconocido');
  assert.equal(await R.tomarTurno(b.env, {publicacion: b.id}), null);
  assert.equal(sim.de('post').length, 1);
});

test('con D1: si la subida caduca empieza otra, y a la tercera se deja', async () => {
  const sim = simular({subir: (p, n) => (n === 2 ? json({}, 401) : undefined)}), b = await conBase(sim);
  await b.hasta('publicado');
  assert.equal(sim.de('abrir').length, 2);
  assert.equal(JSON.parse(sim.de('finalizar')[0].body).finalizeUploadRequest.uploadedPartIds.length, 3, 'no se mezclan partes de las dos subidas');

  const roto = simular({subir: () => json({}, 401)}), c = await conBase(roto);
  assert.equal((await c.hasta('fallido')).error, 'subida-caducada');
  assert.deepEqual([roto.de('abrir').length, roto.de('post').length], [3, 0]);
});

test('con D1: la imagen que aún no está lista se reintenta', async () => {
  const pieza = imagen();
  const sim = simular({post: (p, n) => (n < 3 ? json({code: 'MEDIA_ASSET_WAITING_UPLOAD'}, 400) : undefined)}, {pieza}), b = await conBase(sim, pieza);
  await b.hasta('publicado');
  assert.deepEqual([sim.de('subir').length, sim.de('post').length], [1, 3]);
});

test('con D1: un 409 al crear no pierde el vídeo subido y sale un solo post', async () => {
  const sim = simular({post: (p, n) => (n === 1 ? json({code: 'CONFLICT'}, 409) : undefined)}), b = await conBase(sim);
  await b.hasta('publicado');
  assert.deepEqual([sim.de('abrir').length, sim.de('post').length], [1, 2]);
});

test('con D1: con LinkedIn caído mientras procesa, veinte consultas y se deja', async () => {
  const sim = simular({estado: () => json({}, 503)}), b = await conBase(sim);
  assert.equal((await b.hasta('fallido')).error, 'proceso-sin-terminar');
  assert.deepEqual([sim.de('estado').length, sim.de('post').length], [20, 0]);
});

test('subir: leer del Stock y enviar la parte comparten un solo plazo', async () => {
  const sim = simular(), subida = await subidaAbierta(sim);
  await paso(sim, {fase: 'subir', subida});
  const leer = sim.de('stock'), enviar = sim.de('subir');
  assert.ok(leer.length === 3 && leer.every((l, i) => l.signal instanceof AbortSignal && l.signal === enviar[i].signal));
});
