// Ventana «Publicar en redes» en un navegador de verdad, contra el middleware, la sesión, las rutas y los proveedores
// de verdad. Servidor propio en http://localhost:<libre> con REDES_DESARROLLO; D1 sobre SQLite; Google, LinkedIn y el
// Stock simulados. No sale nada a internet: lo que no esté previsto se corta y hace fallar la prueba.
//   PLAYWRIGHT_MODULE=~/Claude/ainimation/node_modules/playwright PLAYWRIGHT_CHANNEL=chrome node --test test/redes-ventana.e2e.test.mjs
// Con REDES_CAPTURAS=/carpeta guarda una imagen de cada momento.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {Readable} from 'node:stream';
import {SUPERUSUARIOS} from '../functions/_auth.js';
import {crearSitio} from './helpers/sitio-redes.mjs';
import {crearRedes, fichero, huella, postLinkedin, trozoYoutube} from './helpers/redes-simuladas.mjs';

let chromium = null;
try { ({chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')); } catch { /* se salta */ }
const OPCIONES = {skip: !chromium && 'Playwright no disponible (PLAYWRIGHT_MODULE)', timeout: 120_000};

const ANA = 'ana@cliente.test', JEFE = SUPERUSUARIOS[0], USUARIOS = [{email: ANA, proyectos: ['commercial:starbucks']}];
const MiB = 1024 * 1024, TROZO = 16 * MiB;
const VIDEO = '1797000000001-aaaaaa', VERTICAL = '1797000000002-bbbbbb', IMPORTADA = '1797000000003-cccccc', OTRA = '1797000000004-dddddd';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const registro = [];
console.error = (...partes) => { registro.push(partes.join(' ')); };

const pieza = (id, extra = {}) => ({id, num: Number(id.slice(8, 13)), type: 'video', mime: 'video/mp4', motor: 'adaptador', title: 'Otoño · 16:9', tags: ['starbucks'],
  createdAt: '2026-12-01', ancho: 1920, alto: 1080, validacion: {duracion: 20}, url: `https://stock.admira.store/stock/${id}/v.mp4`, ...extra});

const lote = n => Array.from({length: n}, (_, i) => pieza(`17970000010${String(i).padStart(2, '0')}-eeeeee`, {title: `Lote ${i}`}));

// Un servidor HTTP que entrega cada petición al sitio como haría Pages.
async function escuchar(t, atender) {
  const servidor = http.createServer(async (req, res) => {
    const trozos = [];
    for await (const c of req) trozos.push(c);
    const r = await atender(new Request(`http://${req.headers.host}${req.url}`, {method: req.method, headers: req.headers, body: trozos.length ? Buffer.concat(trozos) : undefined}));
    if (!r) return req.socket.destroy();
    const cabeceras = Object.fromEntries(r.headers);
    if (r.headers.getSetCookie().length) cabeceras['set-cookie'] = r.headers.getSetCookie();
    res.writeHead(r.status, cabeceras);
    if (r.body) Readable.fromWeb(r.body).pipe(res); else res.end();
  });
  await new Promise(listo => servidor.listen(0, '127.0.0.1', listo));
  t.after(() => new Promise(listo => { servidor.closeAllConnections(); servidor.close(listo); }));
  return `http://localhost:${servidor.address().port}`;
}

async function montar(t, {tamano = 2 * TROZO + 4321, idioma = 'es-ES', viewport = {width: 1280, height: 900}, usuarios = USUARIOS, mas = [], vueltas = 1} = {}) {
  const video = fichero(tamano);
  const redes = crearRedes({
    indice: [pieza(VIDEO), pieza(VERTICAL, {title: 'Otoño · 9:16', externalRef: VIDEO, createdAt: '2026-12-02', ancho: 1080, alto: 1920}), pieza(IMPORTADA, {motor: 'yt-dlp', title: 'De otra web'}), ...mas], vueltas,
    ficheros: {[`/stock/${VIDEO}/v.mp4`]: video, [`/stock/${VERTICAL}/v.mp4`]: video}});
  const estado = {cortar: () => false}, fallos = [], cuerpos = [];
  registro.length = 0;

  let sitio = null;
  const base = await escuchar(t, async request => {
    const {pathname} = new URL(request.url);
    if (estado.cortar(pathname)) return null;
    // Abre sesión como la respuesta de /auth/callback: una cookie `__Host-` solo se puede poner desde el propio sitio.
    if (pathname === '/prueba/entrar') return new Response('dentro', {headers: {'set-cookie': `${await sitio.cookie(new URL(request.url).searchParams.get('quien'))}; Path=/; HttpOnly; Secure; SameSite=Lax`}});
    // Las esperas de las redes son de segundos o minutos: aquí se adelantan las dos puntas, servidor y ventana.
    if (pathname === '/api/redes/avanzar') sitio.db.sqlite.exec('UPDATE redes_publicaciones SET siguiente_en=0');
    const r = await sitio.atender(request);
    if (!pathname.startsWith('/assets/')) cuerpos.push([pathname, await r.clone().text(), JSON.stringify([...r.headers].filter(([k]) => k !== 'set-cookie'))]);
    return r;
  });
  sitio = await crearSitio(t, {redes, usuarios, origen: base, env: {REDES_DESARROLLO: '1'}});

  const navegador = await chromium.launch({headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined});
  t.after(() => navegador.close());
  const contexto = await navegador.newContext({viewport, locale: idioma});
  await contexto.addInitScript(() => {
    const original = window.setTimeout;
    window.setTimeout = (f, ms, ...resto) => original(f, Math.min(ms || 0, 25), ...resto);
  });
  // Todo lo que el navegador pida fuera. La pantalla de permiso es una página con los dos enlaces que da la red.
  await contexto.route(u => u.origin !== base, async ruta => {
    const u = new URL(ruta.request().url());
    if (u.pathname.startsWith('/gsi/')) return ruta.abort();  // el botón de Google de la página de entrada
    if (u.hostname === 'accounts.google.com' || (u.hostname === 'www.linkedin.com' && u.pathname.startsWith('/oauth/'))) {
      assert.equal(ruta.request().headers().referer, undefined, 'la red no recibe nuestra dirección');
      const enlaces = [['permitir', redes.consentir(u.href)], ['cancelar', redes.cancelar(u.href)]];
      return ruta.fulfill({contentType: 'text/html', body: enlaces.map(([id, href]) => `<a id="${id}" href="${href.replaceAll('&', '&amp;')}">${id}</a>`).join(' ')});
    }
    if (u.hostname === 'stock.admira.store' && u.pathname.endsWith('.mp4')) return ruta.fulfill({status: 200, contentType: 'video/mp4', body: ''});
    if (['stock.admira.store', 'yt3.ggpht.com', 'media.licdn.com'].includes(u.hostname)) return ruta.fulfill({contentType: 'image/png', body: PNG});
    fallos.push(`petición no prevista: ${u.hostname}${u.pathname}`);
    return ruta.abort();
  });

  const entrar = async (quien = ANA) => {
    const p = await contexto.newPage();
    await p.goto(`${base}/prueba/entrar?${new URLSearchParams({quien})}`);
    await p.close();
  };
  const abrir = async (query = `pieza=${VIDEO}`) => {
    const p = await contexto.newPage();
    p.setDefaultTimeout(10_000);
    p.on('pageerror', e => fallos.push(`error de página: ${e.message}`));
    p.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) fallos.push(m.text()); });
    await p.goto(`${base}/publicar/?${query}`);
    return p;
  };
  t.after(() => {
    assert.deepEqual(fallos, []);
    assert.deepEqual(redes.averias, [], 'todas las averías previstas han ocurrido');
    assert.deepEqual(redes.rechazos, [], 'ninguna red ha recibido una petición mal hecha');
    assert.ok(cuerpos.some(([ruta]) => ruta === '/api/redes/estado'));
    for (const s of redes.secretos) {
      for (const [ruta, cuerpo, cabeceras] of cuerpos) assert.ok(!cuerpo.includes(s) && !cabeceras.includes(s), `${ruta} enseña un secreto`);
      assert.ok(!registro.join('\n').includes(s), 'el registro lleva un secreto');
    }
    for (const [ruta, cuerpo] of cuerpos) assert.doesNotMatch(cuerpo, /\bv1\.[\w-]{16}\./, `${ruta} enseña un dato cifrado de la base`);
  });
  const foto = async (p, nombre) => { if (process.env.REDES_CAPTURAS) await p.screenshot({path: path.join(process.env.REDES_CAPTURAS, `e2e-${nombre}.png`), fullPage: true}); };
  return {redes, sitio, base, estado, contexto, entrar, abrir, foto, video: video.bytes};
}

// Conecta desde el paso 2 y vuelve a la ventana.
async function conectar(p, red, decision = 'permitir') {
  await p.click(`#conectar-${red}`);
  await p.check('#acepto');
  await p.click('#continuar-red');
  await p.click(`#${decision}`);
  await p.waitForURL(/\/publicar\//);
  await p.waitForSelector(`#conectar-${red}`);
}
async function conCuenta(p, red) {
  await conectar(p, red);
  await p.click('.confirmar .boton-principal');
  await p.waitForSelector('.confirmar', {state: 'detached'});
  return (await p.locator('[id^="cuenta-"][type="checkbox"]:checked').last().getAttribute('id')).slice('cuenta-'.length);
}
const envio = p => p.locator('#envios .envio').first();
const texto = (p, que) => p.locator('#envios .envio-estado').first().filter({hasText: que}).waitFor();
// Para una subida justo antes de enviar el trozo número `n`, hasta que se llame a lo que devuelve.
function parar(redes, n) {
  let abrirPaso, llego, i = 0;
  const paso = new Promise(r => { abrirPaso = r; }), parada = new Promise(r => { llego = r; });
  redes.antes = async (u, init) => { if (trozoYoutube(u, init) && ++i === n) { llego(); await paso; } };
  return {parada, seguir() { redes.antes = null; abrirPaso(); }};
}

test('de la primera visita a desconectar: YouTube y LinkedIn en la misma publicación', OPCIONES, async t => {
  const m = await montar(t);
  let p = await m.abrir();
  assert.equal(new URL(p.url()).pathname, '/auth/login', 'sin sesión no se entra');
  await p.close();
  await m.entrar();

  p = await m.abrir();
  await p.waitForSelector('#conectar-youtube');
  assert.equal(await p.inputValue('#titulo'), 'Otoño');
  assert.equal(await p.inputValue('#cliente'), 'starbucks');
  await p.fill('#texto', 'Ven a vernos ☕');

  await conectar(p, 'youtube');
  assert.match(await p.textContent('.confirmar'), /Vas a asociar el canal «Starbucks España» a Starbucks/);
  assert.equal(await p.locator('[id^="cuenta-"][type="checkbox"]').count(), 0, 'sin confirmar no se puede marcar');
  assert.doesNotMatch(p.url(), /code|state|conectado/);
  await m.foto(p, 'confirmar');
  await p.click('.confirmar .boton-principal');
  await p.waitForSelector('.confirmar', {state: 'detached'});
  const yt = (await p.locator('[id^="cuenta-"][type="checkbox"]').first().getAttribute('id')).slice(7);
  const li = await conCuenta(p, 'linkedin');
  assert.equal(await p.inputValue('#texto'), 'Ven a vernos ☕', 'lo escrito sobrevive a dos viajes a las redes');
  assert.ok(await p.isChecked(`#cuenta-${yt}`));

  // Falta todo lo que no tiene valor por defecto, y se dice.
  await p.press('#subir', 'Enter');  // con aria-disabled: se puede pulsar para saber qué falta
  assert.match(await p.textContent('#faltan'), /quién puede verlo[\s\S]*niños[\s\S]*certificar/);
  await p.selectOption(`#op-${yt}-privacidad`, 'unlisted');
  await p.check(`#op-${yt}-infantil-no`);
  await p.selectOption(`#op-${li}-privacidad`, 'CONNECTIONS');
  await p.click(`#op-${li}-propio`);
  await p.fill(`#op-${li}-texto`, 'Nos vemos en la plaza #otoño');
  await p.check('#certifico');

  const pausa = parar(m.redes, 2);
  await p.click('#subir');
  await pausa.parada;
  await p.locator('.envio progress').first().waitFor();
  assert.ok(await p.isDisabled('#cliente'), 'con una subida en marcha no se cambia de cliente');
  await m.foto(p, 'subiendo');
  pausa.seguir();
  await p.waitForFunction(() => document.querySelectorAll('#envios .envio-bien').length === 2);
  await m.foto(p, 'publicado');
  assert.deepEqual((await p.locator('#envios a', {hasText: 'Ver en'}).evaluateAll(l => l.map(a => a.href))).sort(),
    ['https://www.linkedin.com/feed/update/urn:li:share:7000/', 'https://youtu.be/video-1']);

  const [video] = m.redes.youtube.videos.values(), [post] = m.redes.linkedin.posts;
  assert.equal(huella(video.bytes), huella(m.video));
  assert.equal(huella(post.bytes), huella(m.video));
  assert.deepEqual(video.recurso, {snippet: {title: 'Otoño', description: 'Ven a vernos ☕'}, status: {privacyStatus: 'unlisted', selfDeclaredMadeForKids: false}});
  assert.deepEqual([post.cuerpo.commentary, post.cuerpo.visibility], ['Nos vemos en la plaza {hashtag|\\#|otoño}', 'CONNECTIONS']);

  for (const [red, aviso] of [['YouTube', /permiso en Google se ha retirado/], ['LinkedIn', /retirar también el permiso en LinkedIn/]]) {
    await p.locator('.red', {has: p.locator('h3', {hasText: red})}).locator('button', {hasText: 'Desconectar'}).first().click();
    await p.click('#dialogo-si');
    await p.locator('#aviso', {hasText: aviso}).waitFor();
  }
  assert.equal(await p.locator('[id^="cuenta-"][type="checkbox"]').count(), 0);
  assert.deepEqual(m.redes.youtube.revocadas, ['cuenta-1']);
  const guardado = await p.evaluate(() => JSON.stringify([{...sessionStorage}, {...localStorage}, document.documentElement.outerHTML]));
  for (const s of m.redes.secretos) assert.ok(!guardado.includes(s), 'el navegador no guarda secretos');
});

test('cerrar la pestaña a mitad: al volver se continúa y no hay dos vídeos', OPCIONES, async t => {
  const m = await montar(t, {tamano: 3 * TROZO + 10});
  await m.entrar();
  let p = await m.abrir();
  const id = await conCuenta(p, 'youtube');
  await p.selectOption(`#op-${id}-privacidad`, 'private');
  await p.check(`#op-${id}-infantil-no`);
  await p.check('#certifico');
  const pausa = parar(m.redes, 2);
  await p.click('#subir');
  await pausa.parada;
  await p.close();
  pausa.seguir();
  await Promise.all(m.sitio.pendientes);  // lo que el servidor tenía entre manos termina solo

  p = await m.abrir();
  await texto(p, 'La subida se quedó a medias');
  assert.equal(await p.locator('#envios progress').getAttribute('value'), '66', 'el trozo en vuelo se ha aprovechado');
  await envio(p).locator('button', {hasText: 'Continuar'}).click();
  await p.locator('#envios .envio-bien').waitFor();
  assert.deepEqual([m.redes.youtube.videos.size, m.redes.youtube.aperturas], [1, 1]);
  assert.equal(huella(m.redes.youtube.videos.get('video-1').bytes), huella(m.video));
});

test('sin red y sin sesión a mitad: se pausa, se explica y se continúa', OPCIONES, async t => {
  const m = await montar(t);
  await m.entrar();
  const p = await m.abrir();
  const id = await conCuenta(p, 'youtube');
  await p.selectOption(`#op-${id}-privacidad`, 'private');
  await p.check(`#op-${id}-infantil-no`);
  await p.check('#certifico');

  // Se cae la conexión con Admira Studio en cuanto empieza.
  m.estado.cortar = ruta => ruta === '/api/redes/avanzar';
  await p.click('#subir');
  await texto(p, 'No hay conexión con Admira Studio');
  m.estado.cortar = () => false;

  await m.contexto.clearCookies();
  await envio(p).locator('button', {hasText: 'Continuar'}).click();
  await texto(p, 'Tu sesión ha caducado');
  await m.foto(p, 'sesion');
  await m.entrar();
  await envio(p).locator('button', {hasText: 'Continuar'}).click();
  await p.locator('#envios .envio-bien').waitFor();
  assert.equal(m.redes.youtube.videos.size, 1);
});

test('LinkedIn no confirma el post: se pregunta a la persona y no se repite', OPCIONES, async t => {
  const m = await montar(t, {tamano: 5 * MiB});
  await m.entrar();
  const p = await m.abrir();
  const id = await conCuenta(p, 'linkedin');
  await p.selectOption(`#op-${id}-privacidad`, 'PUBLIC');
  await p.check('#certifico');
  m.redes.romper(postLinkedin, 'sin-respuesta');
  await p.click('#subir');
  await texto(p, 'LinkedIn no ha confirmado si se publicó');
  await m.foto(p, 'dudoso');
  assert.equal(await envio(p).locator('button', {hasText: 'Volver a intentarlo'}).count(), 0);
  await envio(p).locator('button', {hasText: 'Sí, está publicado'}).click();
  await texto(p, 'Publicado');
  assert.equal(m.redes.linkedin.posts.length, 1);
});

test('en inglés y en un móvil: cancelar la conexión, pieza importada y versión vertical', OPCIONES, async t => {
  const m = await montar(t, {idioma: 'en-GB', viewport: {width: 390, height: 844}});
  await m.entrar();
  const p = await m.abrir(`pieza=${VERTICAL}&lang=en`);
  await p.waitForSelector('#conectar-youtube');
  await conectar(p, 'youtube', 'cancelar');
  await p.locator('#aviso', {hasText: 'You cancelled the connection. Nothing was saved.'}).waitFor();
  assert.equal(m.sitio.db.sqlite.prepare('SELECT COUNT(*) AS n FROM redes_conexiones').get().n, 0);

  const id = await conCuenta(p, 'youtube');
  assert.equal(await p.inputValue(`#op-${id}-version`), VERTICAL);
  assert.equal(await p.locator(`#op-${id}-version option`).count(), 2);
  await p.locator('.opcion .nota', {hasText: 'Short'}).waitFor();
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'sin desborde');
  await m.foto(p, 'movil');

  await p.goto(`${m.base}/publicar/?pieza=${IMPORTADA}&lang=en`);
  await p.locator('#pieza .nota-error', {hasText: 'cannot be published'}).waitFor();
});

const faltan = p => p.textContent('#faltan');
async function contestar(p, id, privacidad = 'private') {
  await p.selectOption(`#op-${id}-privacidad`, privacidad);
  await p.check(`#op-${id}-infantil-no`);
  await p.check('#certifico');
}
const elegirOtra = async (p, titulo) => {
  await p.click('#cambiar-pieza');
  await p.locator('#piezas button', {hasText: titulo}).first().click();
  await p.locator('#pieza .pieza-titulo', {hasText: titulo}).waitFor();
};

test('otra pieza empieza de cero: ni la certificación ni lo declarado pasan de una a otra', OPCIONES, async t => {
  const m = await montar(t, {usuarios: [{email: ANA, proyectos: ['commercial:starbucks', 'commercial:altadis']}], mas: [pieza(OTRA, {title: 'Invierno'})]});
  await m.entrar();
  const p = await m.abrir(`pieza=${OTRA}&cliente=starbucks`);
  const id = await conCuenta(p, 'youtube');
  // Un borrador con una pregunta sin contestar: no puede rellenarse con la respuesta de otra pieza.
  await p.selectOption(`#op-${id}-privacidad`, 'unlisted');

  await elegirOtra(p, 'Otoño · 16:9');
  if (!await p.isChecked(`#cuenta-${id}`)) await p.check(`#cuenta-${id}`);
  assert.equal(await p.inputValue(`#op-${id}-privacidad`), '');
  await contestar(p, id, 'public');
  await p.check(`#op-${id}-sintetico`);
  assert.equal(await faltan(p), '', 'lista para subir');

  await elegirOtra(p, 'Invierno');
  assert.equal(await p.isChecked('#certifico'), false);
  assert.equal(await p.inputValue(`#op-${id}-privacidad`), 'unlisted', 'lo suyo sí se recupera');
  assert.deepEqual([await p.isChecked(`#op-${id}-infantil`), await p.isChecked(`#op-${id}-infantil-no`), await p.isChecked(`#op-${id}-sintetico`)], [false, false, false]);
  assert.match(await faltan(p), /niños[\s\S]*certificar/);

  // Sin borrador, la pieza nueva tampoco hereda nada.
  await contestar(p, id);
  await p.evaluate(() => sessionStorage.clear());
  await elegirOtra(p, 'Otoño · 9:16');
  await p.check(`#cuenta-${id}`);
  assert.match(await faltan(p), /quién puede verlo[\s\S]*niños[\s\S]*certificar/);

  // Cambiar de cliente también obliga a certificar otra vez.
  await p.check('#certifico');
  await p.selectOption('#cliente', 'altadis');
  assert.equal(await p.isChecked('#certifico'), false);
  assert.equal(m.redes.youtube.aperturas, 0);
});

test('sin pieza no se puede escribir, y la descripción de la ficha solo entra si se pide', OPCIONES, async t => {
  const m = await montar(t, {mas: [pieza(OTRA, {title: 'Invierno', comment: 'Texto que nadie ha revisado https://estafa.example'}), ...lote(45)]});
  await m.entrar();
  const p = await m.abrir('');
  await p.locator('#piezas-estado', {hasText: 'Se muestran 40 piezas. Busca por título o número para ver otras.'}).waitFor();
  for (const campo of ['#titulo', '#texto']) assert.ok(await p.isDisabled(campo), campo);
  await p.fill('#q', 'invierno');
  await p.press('#q', 'Enter');
  await p.locator('#piezas-estado', {hasText: '1 pieza que puedes publicar'}).waitFor();
  await p.click('#piezas button');
  await p.locator('#pieza-revisar', {hasText: 'el Stock no registra quién los subió'}).waitFor();
  assert.ok(await p.isEnabled('#titulo'));
  assert.deepEqual([await p.inputValue('#titulo'), await p.inputValue('#texto')], ['Invierno', '']);
  await m.foto(p, 'descripcion');
  await p.click('#usar-descripcion');
  assert.equal(await p.inputValue('#texto'), 'Texto que nadie ha revisado https://estafa.example');
  assert.ok(await p.isHidden('#usar-descripcion'), 'con texto escrito no se ofrece: lo pisaría');
  await conectar(p, 'youtube');
  assert.equal(await p.inputValue('#texto'), 'Texto que nadie ha revisado https://estafa.example');
});

test('volver mientras YouTube procesa: el vídeo ya está, con su enlace', OPCIONES, async t => {
  const m = await montar(t, {vueltas: 100_000});
  await m.entrar();
  let p = await m.abrir();
  const id = await conCuenta(p, 'youtube');
  await contestar(p, id, 'public');
  await p.click('#subir');
  await texto(p, 'está procesando el vídeo');
  await p.close();
  await Promise.all(m.sitio.pendientes);
  p = await m.abrir();
  await texto(p, 'El vídeo ya está en YouTube');
  assert.equal(await envio(p).locator('a', {hasText: 'Ver en YouTube'}).getAttribute('href'), 'https://youtu.be/video-1');
  assert.equal(await envio(p).locator('button', {hasText: 'Continuar'}).count(), 1);
  await m.foto(p, 'procesando-al-volver');
});

test('quien deja de gestionar un cliente puede desconectar su cuenta, aunque no le quede ninguno', OPCIONES, async t => {
  const m = await montar(t);
  await m.entrar();
  let p = await m.abrir();
  await conCuenta(p, 'linkedin');
  await p.close();
  m.sitio.db.sqlite.prepare('DELETE FROM admiranext_user_projects WHERE user_email=?').run(ANA);
  p = await m.abrir('');
  await p.locator('#aviso', {hasText: 'ningún cliente'}).waitFor();
  await p.locator('#ajenas', {hasText: 'Tus cuentas en otros clientes'}).waitFor();
  assert.match(await p.textContent('#ajenas-lista'), /Ana López[\s\S]*LinkedIn · Starbucks/);
  await m.foto(p, 'ajenas');
  await p.click('#ajenas button');
  await p.click('#dialogo-si');
  await p.locator('#aviso a', {hasText: 'Retirar el permiso en LinkedIn'}).waitFor();
  assert.ok(await p.isHidden('#ajenas'));
  assert.equal(m.sitio.db.sqlite.prepare('SELECT COUNT(*) AS n FROM redes_conexiones').get().n, 0);
});

test('un superusuario ve plegadas las cuentas de otras personas y las puede desconectar', OPCIONES, async t => {
  const m = await montar(t, {usuarios: [...USUARIOS, {email: JEFE, role: 'admin', proyectos: []}]});
  await m.entrar();
  let p = await m.abrir();
  await conCuenta(p, 'linkedin');
  assert.ok(await p.isHidden('#administrar'), 'quien no es superusuario no lo ve');
  await p.close();
  await m.entrar(JEFE);
  p = await m.abrir(`pieza=${VIDEO}&cliente=starbucks`);
  await p.locator('#administrar-titulo', {hasText: 'Cuentas conectadas por otras personas (1)'}).waitFor();
  assert.ok(await p.isHidden('#administrar-lista'), 'plegado');
  await p.click('#administrar-titulo');
  assert.match(await p.textContent('#administrar-lista'), /Ana López[\s\S]*La conectó ana@cliente\.test/);
  await p.click('#administrar button');
  assert.match(await p.textContent('#dialogo-texto'), /La conectó ana@cliente\.test/);
  await m.foto(p, 'administrar');
  await p.click('#dialogo-no');
  assert.equal(m.sitio.db.sqlite.prepare('SELECT COUNT(*) AS n FROM redes_conexiones').get().n, 1);
  await p.click('#administrar button');
  await p.click('#dialogo-si');
  // El permiso es de Ana: al superusuario no se le manda a su propia cuenta, se le da el enlace para ella.
  await p.locator('#aviso', {hasText: /solo puede retirarlo quien la conectó[\s\S]*linkedin\.com\/psettings/}).waitFor();
  assert.ok(await p.isHidden('#administrar'));
});

test('si la misma cuenta de Google sigue en otro cliente, se dice cómo retirar el permiso igualmente', OPCIONES, async t => {
  const m = await montar(t, {usuarios: [{email: ANA, proyectos: ['commercial:starbucks', 'commercial:altadis']}]});
  await m.entrar();
  const p = await m.abrir('cliente=altadis');
  await p.waitForSelector('#conectar-youtube');
  await conectar(p, 'youtube');  // en Altadis se queda sin confirmar: basta para que no se revoque
  await p.goto(`${m.base}/publicar/?cliente=starbucks`);
  await p.waitForSelector('#conectar-youtube');
  await conCuenta(p, 'youtube');
  await p.locator('#cuentas button', {hasText: 'Desconectar'}).click();
  await p.click('#dialogo-si');
  await p.locator('#aviso', {hasText: 'dejará de funcionar también allí'}).waitFor();
  assert.match(await p.locator('#aviso a', {hasText: 'Retirar el permiso en Google'}).getAttribute('href'), /^https:\/\/myaccount\.google\.com\//);
});
