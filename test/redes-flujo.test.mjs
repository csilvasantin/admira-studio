/* Exportador a redes, de principio a fin: conectar → volver → confirmar → publicar → avanzar → desconectar.
 * Todo es el código de producción (middleware, sesión, rutas, datos, cifrado y proveedores). Lo simulado está fuera:
 * Google, LinkedIn y el Stock, que comprueban lo que reciben (helpers/redes-simuladas.mjs), y D1 sobre SQLite. */
import {SUPERUSUARIOS} from '../functions/_auth.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {crearSitio} from './helpers/sitio-redes.mjs';
import {crearRedes, fichero, huella, parteLinkedin, postLinkedin, trozoYoutube} from './helpers/redes-simuladas.mjs';

const ANA = 'ana@cliente.test', BEA = 'bea@cliente.test', ALTA = 'alta@cliente.test', JEFE = SUPERUSUARIOS[1];
const USUARIOS = [{email: ANA, proyectos: ['commercial:starbucks']}, {email: BEA, proyectos: ['commercial:starbucks']},
  {email: ALTA, proyectos: ['commercial:altadis']}, {email: JEFE, role: 'admin'}];
const MiB = 1024 * 1024, TROZO = 16 * MiB;
const VIDEO = '1797000000001-aaaaaa', FOTO = '1797000000002-bbbbbb', GENERICA = '1797000000003-cccccc';

const registro = [];
console.error = (...partes) => { registro.push(partes.join(' ')); };

const pieza = (id, extra = {}) => ({id, num: 7, type: 'video', mime: 'video/mp4', motor: 'adaptador', title: 'Otoño · 16:9', tags: ['starbucks'],
  createdAt: '2026-12-01', url: `https://stock.admira.store/stock/${id}/v.mp4`, ...extra});

async function montar(t, {tamano = 2 * TROZO + 12_345, vueltas, como = ANA} = {}) {
  const video = fichero(tamano), foto = fichero(300_001, 'image/jpeg');
  const redes = crearRedes({vueltas,
    indice: [pieza(VIDEO), pieza(GENERICA, {tags: []}), pieza(FOTO, {type: 'image', mime: 'image/jpeg', url: `https://stock.admira.store/stock/${FOTO}/f.jpg`})],
    ficheros: {[`/stock/${VIDEO}/v.mp4`]: video, [`/stock/${GENERICA}/v.mp4`]: video, [`/stock/${FOTO}/f.jpg`]: foto}});
  const sitio = await crearSitio(t, {redes, usuarios: USUARIOS});
  const cookies = new Map(), respuestas = [];
  const sinSecretos = (texto, donde) => {
    for (const s of redes.secretos) assert.ok(!texto.includes(s), `${donde} lleva un secreto`);
    assert.doesNotMatch(texto, /\bv1\.[\w-]{16}\./, `${donde} lleva un dato cifrado de la base`);
  };
  registro.length = 0;
  t.after(() => {
    sinSecretos(registro.join('\n'), 'el registro');
    assert.deepEqual(redes.averias, [], 'todas las averías previstas han ocurrido');
    assert.ok(respuestas.length, 'ha habido respuestas que mirar');
  });

  // Toda respuesta de todas las pruebas pasa por aquí. Al ir a la red, el `state` sale en la dirección: es a propósito.
  async function ir(ruta, {quien = como, cuerpo, crudo = false} = {}) {
    if (!cookies.has(quien)) cookies.set(quien, await sitio.cookie(quien));
    const url = new URL(ruta, sitio.origen);
    const r = await sitio.atender(new Request(url, {method: cuerpo ? 'POST' : 'GET', body: cuerpo && JSON.stringify(cuerpo),
      headers: {Cookie: cookies.get(quien), ...(cuerpo ? {Origin: sitio.origen, 'Content-Type': 'application/json'} : {Accept: 'text/html'})}}));
    const texto = await r.text();
    sinSecretos(`${texto}\n${JSON.stringify([...r.headers])}`, `la respuesta de ${url.pathname}`);
    respuestas.push(url.pathname);
    return crudo ? r : {status: r.status, location: r.headers.get('location'), ...(r.headers.get('content-type')?.includes('json') ? JSON.parse(texto) : {})};
  }
  const api = (ruta, cuerpo, opciones) => ir(`/api/redes/${ruta}`, {cuerpo, ...opciones});
  const estado = async (quien = como, cliente = 'starbucks') => api(`estado?cliente=${cliente}&pieza=${VIDEO}`, undefined, {quien});

  // La vuelta: de la pantalla de la red a /publicar/, con la dirección que da la propia red.
  async function conectar(red, {quien = como, cliente = 'starbucks', cuenta, sin, conexion, cancelar = false} = {}) {
    const r = await api('conectar', {red, cliente, pieza: VIDEO, acepto: true, conexion}, {quien});
    assert.equal(r.status, 200, r.error);
    const vuelta = await ir(cancelar ? redes.cancelar(r.url) : redes.consentir(r.url, {cuenta, sin}), {quien});
    assert.equal(vuelta.status, 303);
    const destino = new URL(vuelta.location);
    assert.equal(destino.origin + destino.pathname, 'https://admira.studio/publicar/');
    return Object.fromEntries(destino.searchParams);
  }
  async function conCuenta(red, opciones = {}) {
    const vuelta = await conectar(red, opciones);
    assert.deepEqual([vuelta.conectado, vuelta.error], [red, undefined]);
    const {conexiones} = await estado(opciones.quien, opciones.cliente), conexion = conexiones.find(c => c.red === red && c.propia);
    const [destino] = conexion.destinos;
    assert.equal(destino.activo, false, 'recién conectada no se puede usar');
    const r = await api('destinos', {destino: destino.id, activo: true}, opciones);
    assert.equal(r.status, 200, r.error);
    return {conexion: conexion.id, destino: destino.id, nombre: destino.nombre};
  }
  const campos = red => (red === 'youtube' ? {titulo: 'Otoño en la plaza', texto: 'Ven a vernos ☕ ñ', privacidad: 'private', infantil: false}
    : {titulo: 'Otoño', texto: 'Ven (hoy) a @plaza #otoño', privacidad: 'CONNECTIONS'});
  const publicar = (red, destino, extra = {}, opciones) => api('publicar', {pieza: VIDEO, destino, ...campos(red), certifico: true, ...extra}, opciones);

  // Como la ventana: repite `avanzar`. La espera que pide el servidor se adelanta en la base, no se ignora.
  async function avanzar(publicacion, opciones) {
    sitio.db.sqlite.exec('UPDATE redes_publicaciones SET siguiente_en=0');
    const r = await api('avanzar', {publicacion}, opciones);
    assert.equal(r.status, 200, r.error);
    return r.publicacion;
  }
  async function hastaElFinal(publicacion, opciones) {
    const pasos = [];
    do pasos.push(await avanzar(publicacion, opciones)); while (pasos.at(-1).estado === 'en_curso' && pasos.length < 40);
    return pasos;
  }
  return {redes, sitio, video: video.bytes, foto: foto.bytes, ir, api, estado, conectar, conCuenta, publicar, avanzar, hastaElFinal};
}
const ultimo = pasos => pasos.at(-1);
const fases = pasos => pasos.map(p => p.fase).filter((f, i, l) => f !== l[i - 1]);

// ------------------------------------------------------------------ YouTube

test('YouTube: de conectar a desconectar, y el vídeo llega idéntico al del Stock', async t => {
  const m = await montar(t);
  const {conexion, destino, nombre} = await m.conCuenta('youtube');
  assert.equal(nombre, 'Starbucks España');

  const r = await m.publicar('youtube', destino);
  assert.deepEqual([r.status, r.publicacion.estado, r.publicacion.fase, r.publicacion.total], [201, 'en_curso', 'abrir', m.video.length]);
  const pasos = await m.hastaElFinal(r.publicacion.id), fin = ultimo(pasos);
  assert.deepEqual([fin.estado, fin.error, fin.aviso, fin.url], ['publicado', '', '', 'https://youtu.be/video-1']);
  assert.deepEqual(fases(pasos), ['subir', 'procesar', 'publicado']);
  assert.deepEqual([...new Set(pasos.map(p => p.enviados))], [0, TROZO, 2 * TROZO, m.video.length]);

  const [video] = m.redes.youtube.videos.values();
  assert.equal(huella(video.bytes), huella(m.video), 'los mismos bytes que en el Stock');
  assert.deepEqual([video.canal, video.mime], ['UCstarbucks1', 'video/mp4']);
  assert.deepEqual(video.recurso, {snippet: {title: 'Otoño en la plaza', description: 'Ven a vernos ☕ ñ'}, status: {privacyStatus: 'private', selfDeclaredMadeForKids: false}});
  assert.equal(m.redes.youtube.videos.size, 1);

  // Publicada no se repite con otro clic ni volviendo a avanzar.
  const otra = await m.publicar('youtube', destino);
  assert.deepEqual([otra.status, otra.existente, otra.publicacion.id], [200, true, fin.id]);
  assert.equal((await m.avanzar(fin.id)).estado, 'publicado');
  assert.equal(m.redes.youtube.aperturas, 1);

  const adios = await m.api('desconectar', {conexion});
  assert.deepEqual([adios.status, adios.revocado, adios.motivo], [200, true, '']);
  assert.deepEqual(m.redes.youtube.revocadas, ['cuenta-1']);
  const {conexiones, publicaciones} = await m.estado();
  assert.deepEqual([conexiones, publicaciones[0].url, publicaciones[0].estado], [[], '', 'publicado']);
  const filas = JSON.stringify(m.sitio.db.sqlite.prepare('SELECT * FROM redes_publicaciones').all());
  assert.ok(!filas.includes('Otoño en la plaza'), 'los textos del cliente se han borrado');
  assert.deepEqual(m.redes.rechazos, [], 'ninguna red ha recibido una petición mal hecha');
});

test('YouTube con cortes: antes de llegar, con la respuesta perdida y a medio trozo', async t => {
  const m = await montar(t, {tamano: 3 * TROZO + 777});
  const {destino} = await m.conCuenta('youtube');
  const {publicacion: {id}} = await m.publicar('youtube', destino);
  await m.avanzar(id);
  const cortar = async como => { m.redes.romper(trozoYoutube, como); return m.avanzar(id); };

  // El corte no se cuenta como avance ni como fallo: se sigue en la misma fase.
  let p = await cortar('no-llega');
  assert.deepEqual([p.estado, p.fase, p.enviados, p.error], ['en_curso', 'subir', 0, '']);
  p = await cortar('sin-respuesta');  // YouTube sí lo tiene
  assert.equal(p.enviados, 0);
  p = await cortar('a-medias');  // desde 16 MiB, y se queda con 8 más
  assert.equal(p.estado, 'en_curso');
  p = await m.avanzar(id);
  assert.equal(p.enviados, 2.5 * TROZO, 'sigue por donde YouTube dice que va, no por lo apuntado');

  const fin = ultimo(await m.hastaElFinal(id));
  assert.equal(fin.estado, 'publicado');
  assert.deepEqual([m.redes.youtube.videos.size, m.redes.youtube.aperturas], [1, 1]);
  assert.equal(huella(m.redes.youtube.videos.get('video-1').bytes), huella(m.video));
  assert.deepEqual(m.redes.rechazos, []);
});

test('YouTube: si se pierde la respuesta del último trozo no hay un segundo vídeo', async t => {
  const m = await montar(t, {tamano: TROZO + 5000});
  const {destino} = await m.conCuenta('youtube');
  const {publicacion: {id}} = await m.publicar('youtube', destino);
  await m.avanzar(id);
  await m.avanzar(id);
  m.redes.romper(trozoYoutube, 'sin-respuesta');
  assert.equal((await m.avanzar(id)).fase, 'subir');
  assert.equal(m.redes.youtube.videos.size, 1, 'el vídeo ya está creado aunque no lo sepamos');
  assert.equal((await m.avanzar(id)).fase, 'procesar');
  assert.equal(ultimo(await m.hastaElFinal(id)).estado, 'publicado');
  assert.deepEqual([m.redes.youtube.videos.size, m.redes.youtube.aperturas], [1, 1]);
});

test('YouTube: el token caduca a mitad y se renueva; cupo agotado espera sin perder lo subido', async t => {
  const m = await montar(t);
  const {destino} = await m.conCuenta('youtube');
  const {publicacion: {id}} = await m.publicar('youtube', destino);
  await m.avanzar(id);
  await m.avanzar(id);
  m.sitio.db.sqlite.prepare('UPDATE redes_conexiones SET acceso_caduca=?').run(Date.now() + 1000);
  assert.equal((await m.avanzar(id)).enviados, 2 * TROZO);
  assert.equal(m.redes.youtube.accesos.size, 2, 'se ha pedido otro token de acceso');

  m.redes.romper(trozoYoutube, Response.json({error: {errors: [{reason: 'quotaExceeded'}]}}, {status: 403}));
  const p = await m.avanzar(id);
  assert.deepEqual([p.estado, p.fase, p.aviso, p.enviados, p.esperar_ms > 3500_000], ['en_curso', 'subir', 'limite-diario', 2 * TROZO, true]);
  assert.equal(ultimo(await m.hastaElFinal(id)).estado, 'publicado');
  assert.equal(huella(m.redes.youtube.videos.get('video-1').bytes), huella(m.video));
});

test('YouTube: el cliente retira el permiso desde Google y hay que volver a conectar la misma cuenta', async t => {
  const m = await montar(t);
  const {conexion, destino} = await m.conCuenta('youtube');
  const {publicacion: {id}} = await m.publicar('youtube', destino);
  await m.avanzar(id);
  m.redes.youtube.accesos.clear();
  m.redes.youtube.renovaciones.clear();
  const p = await m.avanzar(id);
  assert.deepEqual([p.estado, p.error], ['fallido', 'conexion-caducada']);
  assert.equal((await m.estado()).conexiones[0].estado, 'reconectar');
  assert.equal((await m.publicar('youtube', destino)).error, 'conexion-caducada');

  assert.equal((await m.conectar('youtube', {conexion, cuenta: 1})).error, 'otra-cuenta');
  assert.equal((await m.conectar('youtube', {conexion})).conectado, 'youtube');
  const r = await m.publicar('youtube', destino);
  assert.equal(r.status, 201, 'era suya y ya estaba confirmada: no se vuelve a preguntar');
  assert.equal(ultimo(await m.hastaElFinal(r.publicacion.id)).estado, 'publicado');
  assert.equal(m.redes.youtube.videos.size, 1);
});

// YouTube ya ha creado el vídeo y, mientras vuelve la respuesta, alguien cambia la cuenta. Nunca puede acabar en «falló».
test('YouTube: la cuenta cambia con la última respuesta en camino: se publica una vez y se dice', async t => {
  for (const [nombre, hacer, url] of [
    ['reconecta Bea', m => m.conectar('youtube', {quien: BEA}), 'https://youtu.be/video-1'],
    ['desactiva', (m, c) => m.api('destinos', {destino: c.destino, activo: false}), 'https://youtu.be/video-1'],
    ['desconecta', (m, c) => m.api('desconectar', {conexion: c.conexion}), ''],
  ]) {
    const m = await montar(t, {tamano: 3 * MiB}), c = await m.conCuenta('youtube');
    const {publicacion: {id}} = await m.publicar('youtube', c.destino);
    await m.avanzar(id);
    const {f} = m.redes;
    m.redes.f = async (direccion, init) => {
      const r = await f(direccion, init);
      if (trozoYoutube(new URL(direccion), init)) { m.redes.f = f; await hacer(m, c); }
      return r;
    };
    await m.avanzar(id);
    const fin = ultimo(await m.hastaElFinal(id));
    assert.deepEqual([fin.estado, fin.error, fin.url, m.redes.youtube.videos.size], ['publicado', '', url, 1], nombre);
    // Y no se puede subir otra vez sin querer: hay que reconectar, confirmar y, aun así, avisa de que ya está.
    if (nombre === 'desconecta') await m.conectar('youtube');
    await m.api('destinos', {destino: c.destino, activo: true}, {quien: nombre === 'reconecta Bea' ? BEA : ANA});
    const otra = await m.publicar('youtube', c.destino);
    assert.deepEqual([otra.status, otra.existente], [200, true], nombre);
  }
});

test('YouTube: se pierde la última respuesta y la cuenta cambia antes de preguntar: dudoso, no fallido', async t => {
  const retirar = m => { m.redes.youtube.accesos.clear(); m.redes.youtube.renovaciones.clear(); };
  for (const [nombre, hacer, codigo] of [
    ['desactiva', (m, c) => m.api('destinos', {destino: c.destino, activo: false}), 'destino-inactivo'],
    ['reconecta', m => m.conectar('youtube'), 'conexion-caducada'],
    ['Google retira el permiso', retirar, 'conexion-caducada'],
  ]) {
    const m = await montar(t, {tamano: 3 * MiB}), c = await m.conCuenta('youtube');
    const {publicacion: {id}} = await m.publicar('youtube', c.destino);
    await m.avanzar(id);
    m.redes.romper(trozoYoutube, 'sin-respuesta');
    await m.avanzar(id);
    assert.equal(m.redes.youtube.videos.size, 1);
    await hacer(m, c);
    const p = await m.avanzar(id);
    assert.deepEqual([p.estado, p.error], ['dudoso', codigo], nombre);
  }
});

test('desconectar mientras YouTube procesa: está publicado, y al volver no se sube otra vez', async t => {
  const m = await montar(t, {tamano: 3 * MiB}), {conexion, destino} = await m.conCuenta('youtube');
  const {publicacion: {id}} = await m.publicar('youtube', destino);
  await m.avanzar(id);
  assert.equal((await m.avanzar(id)).fase, 'procesar');
  await m.api('desconectar', {conexion});
  const p = await m.avanzar(id);
  assert.deepEqual([p.estado, p.error, p.aviso, p.url], ['publicado', '', 'sigue-procesando', '']);
  await m.conCuenta('youtube');
  assert.equal((await m.publicar('youtube', destino)).existente, true);
  assert.equal(m.redes.youtube.videos.size, 1);
});

test('desconectar con el post de LinkedIn en vuelo: si sale, se dice que salió', async t => {
  const m = await montar(t, {tamano: 100_000}), {conexion, destino} = await m.conCuenta('linkedin');
  const {publicacion: {id}} = await m.publicar('linkedin', destino);
  m.redes.antes = async (u, init) => { if (postLinkedin(u, init)) await m.api('desconectar', {conexion}); };
  const fin = ultimo(await m.hastaElFinal(id));
  assert.deepEqual([fin.estado, fin.url, m.redes.linkedin.posts.length], ['publicado', '', 1]);
});

test('YouTube: un token que deja de valer antes de hora se renueva en cualquier fase', async t => {
  for (const pasos of [0, 1, 2]) {  // antes de abrir, de subir y de preguntar cómo va
    const m = await montar(t, {tamano: 3 * MiB}), {destino} = await m.conCuenta('youtube');
    const {publicacion: {id}} = await m.publicar('youtube', destino);
    for (let i = 0; i < pasos; i++) await m.avanzar(id);
    m.redes.youtube.accesos.clear();
    const fin = ultimo(await m.hastaElFinal(id));
    assert.deepEqual([fin.estado, fin.aviso, m.redes.youtube.videos.size], ['publicado', '', 1], String(pasos));
    assert.equal((await m.estado()).conexiones[0].estado, 'activa');
  }
});

test('YouTube: cancelar, dejar una casilla sin marcar y repetir la dirección de vuelta', async t => {
  const m = await montar(t);
  assert.deepEqual(await m.conectar('youtube', {cancelar: true}), {cliente: 'starbucks', pieza: VIDEO, error: 'cancelado'});
  const sin = await m.conectar('youtube', {sin: 'https://www.googleapis.com/auth/youtube.upload'});
  assert.equal(sin.error, 'permisos-incompletos');
  assert.deepEqual(m.redes.youtube.revocadas, [], 'no se revoca: tumbaría otras conexiones de esa cuenta');
  assert.deepEqual((await m.estado()).conexiones, []);

  const {url} = await m.api('conectar', {red: 'youtube', cliente: 'starbucks', acepto: true});
  const vuelta = m.redes.consentir(url);
  // Con el enlace de vuelta de Ana, Bea no conecta nada; Ana lo usa una sola vez.
  assert.match((await m.ir(vuelta, {quien: BEA})).location, /\?error=estado$/);
  assert.match((await m.ir(vuelta)).location, /conectado=youtube/);
  assert.match((await m.ir(vuelta)).location, /\?error=estado$/);
});

test('YouTube: Bea usa el canal que confirmó Ana; el mismo canal en otro cliente se frena y no se revoca a medias', async t => {
  const m = await montar(t);
  await m.conectar('youtube');
  assert.deepEqual((await m.estado(BEA)).conexiones, [], 'sin confirmar no lo ve nadie más');
  const {conexiones: [{id: deAna, destinos: [destino]}]} = await m.estado();
  await m.api('destinos', {destino: destino.id, activo: true});
  const r = await m.publicar('youtube', destino.id, {}, {quien: BEA});
  assert.equal(ultimo(await m.hastaElFinal(r.publicacion.id, {quien: BEA})).estado, 'publicado');

  // El mismo canal en Altadis: conecta, pero no se activa. Solo un superusuario podría forzarlo.
  assert.equal((await m.conectar('youtube', {quien: ALTA, cliente: 'altadis'})).conectado, 'youtube');
  const {conexiones: [{destinos: [suyo]}]} = await m.estado(ALTA, 'altadis');
  const no = await m.api('destinos', {destino: suyo.id, activo: true}, {quien: ALTA});
  assert.deepEqual([no.status, no.error], [409, 'cuenta-en-otro-cliente']);
  assert.ok(!JSON.stringify(no).toLowerCase().includes('starbucks'), 'no dice en cuál');
  assert.equal((await m.api('destinos', {destino: suyo.id, activo: true, forzar: true}, {quien: ALTA})).error, 'sin-permiso');
  assert.equal((await m.publicar('youtube', suyo.id, {pieza: GENERICA}, {quien: ALTA})).error, 'destino-inactivo');

  const adios = await m.api('desconectar', {conexion: deAna});
  assert.deepEqual([adios.revocado, adios.motivo, m.redes.youtube.revocadas], [false, 'otras-conexiones', []]);
});

// ------------------------------------------------------------------ LinkedIn

test('LinkedIn: un vídeo por partes llega idéntico y sale un solo post', async t => {
  const m = await montar(t, {tamano: 21 * MiB + 99});
  const {conexion, destino, nombre} = await m.conCuenta('linkedin');
  assert.equal(nombre, 'Ana López');
  const {publicacion: {id}} = await m.publicar('linkedin', destino);
  const pasos = await m.hastaElFinal(id), fin = ultimo(pasos);
  assert.deepEqual([fin.estado, fin.error, fin.url], ['publicado', '', 'https://www.linkedin.com/feed/update/urn:li:share:7000/']);
  assert.deepEqual(fases(pasos), ['subir', 'finalizar', 'procesar', 'crear', 'publicado']);

  const [post, ...mas] = m.redes.linkedin.posts;
  assert.equal(mas.length, 0);
  assert.equal(huella(post.bytes), huella(m.video));
  assert.deepEqual([post.cuerpo.author, post.cuerpo.visibility, post.cuerpo.content.media.title], ['urn:li:person:ana-1', 'CONNECTIONS', 'Otoño']);
  assert.equal(post.cuerpo.commentary, 'Ven \\(hoy\\) a \\@plaza {hashtag|\\#|otoño}');

  const adios = await m.api('desconectar', {conexion});
  assert.deepEqual([adios.revocado, adios.motivo], [false, 'retirar-a-mano']);
  assert.deepEqual((await m.estado()).conexiones, []);
  assert.deepEqual(m.redes.rechazos, []);
});

test('LinkedIn: una imagen llega idéntica, con su título como texto alternativo', async t => {
  const m = await montar(t, {tamano: 100_000});
  const {destino} = await m.conCuenta('linkedin');
  const r = await m.publicar('linkedin', destino, {pieza: FOTO});
  assert.equal(ultimo(await m.hastaElFinal(r.publicacion.id)).estado, 'publicado');
  const [post] = m.redes.linkedin.posts;
  assert.equal(huella(post.bytes), huella(m.foto));
  assert.equal(post.cuerpo.content.media.altText, 'Otoño');
  assert.deepEqual(m.redes.rechazos, []);
});

test('LinkedIn con cortes al subir: se repite la parte, no el vídeo', async t => {
  const m = await montar(t, {tamano: 21 * MiB + 99});
  const {destino} = await m.conCuenta('linkedin');
  const {publicacion: {id}} = await m.publicar('linkedin', destino);
  await m.avanzar(id);
  m.redes.romper(parteLinkedin, 'no-llega');
  assert.deepEqual([(await m.avanzar(id)).enviados, m.redes.linkedin.medios.size], [0, 1]);
  let parte = 0;
  m.redes.romper(u => parteLinkedin(u) && ++parte === 3, 'sin-respuesta');
  assert.equal((await m.avanzar(id)).enviados, 8 * MiB, 'conserva las dos que sí confirmó');
  assert.equal(ultimo(await m.hastaElFinal(id)).estado, 'publicado');
  assert.equal(m.redes.linkedin.medios.size, 1);
  assert.equal(huella(m.redes.linkedin.posts[0].bytes), huella(m.video));
});

test('LinkedIn: si se corta al crear el post, no se repite y decide la persona', async t => {
  const m = await montar(t, {tamano: 100_000});
  const {destino} = await m.conCuenta('linkedin');
  const {publicacion: {id}} = await m.publicar('linkedin', destino);
  m.redes.romper(postLinkedin, 'sin-respuesta');
  const fin = ultimo(await m.hastaElFinal(id));
  assert.deepEqual([fin.estado, fin.error], ['dudoso', 'resultado-desconocido']);
  await m.avanzar(id);
  const otra = await m.publicar('linkedin', destino);
  assert.deepEqual([otra.existente, otra.publicacion.id], [true, id], 'mientras haya duda no se puede volver a publicar');
  assert.equal(m.redes.linkedin.posts.length, 1);

  assert.equal((await m.api('resolver', {publicacion: id, accion: 'descartar'})).publicacion.estado, 'fallido');
  assert.equal((await m.publicar('linkedin', destino)).status, 201);
});

test('LinkedIn: el servidor muere mientras crea el post: queda anotado antes y no se repite', async t => {
  const m = await montar(t, {tamano: 100_000});
  const {destino} = await m.conCuenta('linkedin');
  const {publicacion: {id}} = await m.publicar('linkedin', destino);
  const fila = () => ({...m.sitio.db.sqlite.prepare('SELECT fase, estado FROM redes_publicaciones').get()});
  // La petición sale y nadie vuelve a saber de ella: ni respuesta, ni error, ni quien lo apunte.
  const colgada = new Promise(listo => { m.redes.antes = async (u, init) => { if (postLinkedin(u, init)) { listo(); await new Promise(() => {}); } }; });
  let sigue = true;
  colgada.then(() => { sigue = false; });
  for (let i = 0; i < 20 && sigue; i++) await Promise.race([m.avanzar(id), colgada]);
  assert.deepEqual(fila(), {fase: 'creando', estado: 'en_curso'}, 'se apunta antes de pedirlo');
  const ocupada = await m.avanzar(id);
  assert.deepEqual([ocupada.estado, ocupada.esperar_ms > 0], ['en_curso', true], 'mientras el turno vale, otra pestaña espera');
  m.sitio.db.sqlite.exec('UPDATE redes_publicaciones SET ocupada_hasta=1');
  const p = await m.avanzar(id);
  assert.deepEqual([p.estado, p.error, m.redes.linkedin.posts.length], ['dudoso', 'resultado-desconocido', 0]);
});

test('LinkedIn: el perfil personal de Ana no lo ve ni lo usa Bea', async t => {
  const m = await montar(t, {tamano: 100_000});
  const {conexion, destino} = await m.conCuenta('linkedin');
  const {publicacion: {id}} = await m.publicar('linkedin', destino);
  const deBea = await m.estado(BEA);
  assert.deepEqual([deBea.conexiones, deBea.publicaciones], [[], []]);
  for (const [ruta, cuerpo] of [['avanzar', {publicacion: id}], ['desconectar', {conexion}], ['destinos', {destino, activo: false}]]) {
    assert.deepEqual([(await m.api(ruta, cuerpo, {quien: BEA})).error], ['no-existe'], ruta);
  }
  assert.equal((await m.publicar('linkedin', destino, {}, {quien: BEA})).error, 'no-existe');
});

// ------------------------------------------------------------------ las dos a la vez

test('desconectar a mitad corta la subida, y el corte de emergencia también', async t => {
  const m = await montar(t);
  const yt = await m.conCuenta('youtube');
  const uno = (await m.publicar('youtube', yt.destino)).publicacion.id;
  await m.avanzar(uno);
  await m.avanzar(uno);
  m.sitio.env.REDES_PILOTO = '{"linkedin":["*"]}';
  const cortada = await m.api('avanzar', {publicacion: uno});
  assert.deepEqual([cortada.status, cortada.error], [503, 'piloto-cerrado']);
  assert.equal((await m.api('desconectar', {conexion: yt.conexion})).revocado, true, 'desconectar se puede siempre');
  m.sitio.env.REDES_PILOTO = '{"youtube":["*"],"linkedin":["*"]}';
  const antes = m.redes.salidas.length, p = await m.avanzar(uno);
  assert.deepEqual([p.estado, p.error], ['fallido', 'cuenta-desconectada']);
  assert.equal(m.redes.salidas.length, antes, 'no se vuelve a llamar a la red');
  assert.equal(m.redes.youtube.videos.size, 0);
});

test('en la base no hay ningún token, code, state ni dirección de subida en claro', async t => {
  const m = await montar(t, {tamano: 21 * MiB});
  for (const red of ['youtube', 'linkedin']) {
    const {destino} = await m.conCuenta(red);
    const {publicacion: {id}} = await m.publicar(red, destino);
    await m.avanzar(id);
    await m.avanzar(id);
  }
  const {url} = await m.api('conectar', {red: 'youtube', cliente: 'starbucks', acepto: true});
  m.redes.secretos.add(new URL(url).searchParams.get('state'));
  const volcado = ['redes_estados', 'redes_conexiones', 'redes_destinos', 'redes_publicaciones']
    .map(tabla => JSON.stringify(m.sitio.db.sqlite.prepare(`SELECT * FROM ${tabla}`).all())).join('\n');
  assert.match(volcado, /v1\./);
  for (const s of m.redes.secretos) assert.ok(!volcado.includes(s));
  m.redes.secretos.delete(new URL(url).searchParams.get('state'));
});
