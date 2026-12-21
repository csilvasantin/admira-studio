// Proyecto Callao en el Adaptador (Carlos, 21-dic-2026): Palacio de la Prensa, Fnac · Callao 5 y El Corte Inglés de
// Callao, en un navegador real y sin red: sesión simulada y cualquier petición fuera de 127.0.0.1 cortada.
//   PLAYWRIGHT_MODULE=~/Claude/ainimation/node_modules/playwright node --test test/proyecto-callao.e2e.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import {spawnSync} from 'node:child_process';

let chromium = null;
try { ({chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')); } catch (_) {}
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2'};
const FICHA = JSON.parse(fs.readFileSync(path.join(ROOT, 'adaptaciones/proyectos/prensa-fnac.json'), 'utf8'));
const IDS = FICHA.formatos.estandar.map(f => f.id), LIENZO = FICHA.formatos.especiales[0].id;
// Un vídeo 16:9 de 2 s hecho con FFmpeg nativo (VP8, lo reproduce cualquier Chromium). Sin FFmpeg, esa parte se salta.
function videoDePrueba() {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'prensa-')), 'prueba-prensa.webm');
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25:duration=2', '-c:v', 'libvpx', '-b:v', '1M', '-an', out]);
  return r.status === 0 && fs.existsSync(out) ? out : null;
}

function servir(estado) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://local');
    if (url.pathname === '/auth-gate.js') { res.writeHead(200, {'content-type': 'text/javascript'}); return res.end(''); }
    if (url.pathname === '/auth/session') { res.writeHead(200, {'content-type': 'application/json'}); return res.end(JSON.stringify(estado.sesion)); }
    if (req.method !== 'GET' && req.method !== 'HEAD') { estado.escrituras.push(`${req.method} ${url.pathname}`); res.writeHead(405); return res.end(); }
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch (_) {}
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'});
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

test('Proyecto Callao: Palacio con sus zonas, Fnac a resolución nativa y El Corte Inglés de Callao', {skip: !chromium && 'Playwright no disponible (PLAYWRIGHT_MODULE)', timeout: 280000}, async t => {
  const estado = {sesion: null, escrituras: []}, server = await servir(estado), base = `http://127.0.0.1:${server.address().port}`;
  const errores = [], fuera = []; let browser = null;
  const abrir = async (sesion, ruta = '/adaptaciones/') => {
    estado.sesion = sesion;
    const context = await browser.newContext({viewport: {width: 1400, height: 1100}});
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => { fuera.push(route.request().method()); return route.abort(); });
    const page = await context.newPage(); page.on('pageerror', e => errores.push(e.message));
    await page.goto(base + ruta);
    await page.waitForFunction(() => !!window.AdmiraProjectView && !!document.querySelector('.studio-always'), null, {timeout: 30000});
    return page;
  };
  const leer = page => page.evaluate(() => ({
    tarjetas: [...document.querySelectorAll('.studio-project-card > h3')].map(n => n.textContent),
    siempre: [...document.querySelectorAll('.studio-always [data-format]')].map(n => [n.dataset.format, n.getAttribute('aria-pressed')]),
    selector: [...document.querySelectorAll('#adapter-project option')].map(o => o.value), proyecto: document.querySelector('#adapter-project').value,
    propios: document.querySelectorAll('.studio-project-card [data-format]').length,
    tallas: Object.fromEntries([...document.querySelectorAll('.studio-project-card [data-format]')].map(n => [n.dataset.format, n.querySelector('small')?.textContent || ''])),
    rejilla: [...document.querySelectorAll('#grid .fmt[data-f]')].map(n => n.dataset.f),
    dims: Object.fromEntries([...document.querySelectorAll('#grid .fmt[data-f]')].map(n => [n.dataset.f, n.querySelector('.dims')?.textContent || ''])),
    avisos: [...document.querySelectorAll('#grid .fmt[data-f] .fmt-aviso')].map(n => n.closest('.fmt').dataset.f),
    texto: document.querySelector('.studio-project-view').textContent}));
  // Imagen con la proporción de la fachada (6144 × 1280 = 4,8:1), para que recorte y encaje den lo mismo.
  const imagen = page => page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 2400; c.height = 500; const x = c.getContext('2d');
    x.fillStyle = '#c03030'; x.fillRect(0, 0, 2400, 500); x.fillStyle = '#f0f0f0'; x.font = 'bold 120px sans-serif'; x.fillText('CALLAO', 1000, 300);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')), dt = new DataTransfer();
    dt.items.add(new File([blob], 'prueba-prensa.png', {type: 'image/png'}));
    const input = document.querySelector('#src-file'); input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles: true}));
  });
  const adaptar = async page => {
    await page.waitForFunction(() => !document.querySelector('#btn-adaptar').disabled, null, {timeout: 30000});
    await page.click('#btn-adaptar');
    await page.waitForFunction(() => !document.querySelector('#paso-2').hidden, null, {timeout: 15000});
  };
  try {
    browser = await chromium.launch({headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined});
    await t.test('la cuenta del operador ve solo su proyecto: vertical, horizontal y sus 10 formatos', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['prensafnac']}), v = await leer(page);
      assert.deepEqual(v.tarjetas, ['Palacio de la Prensa y Fnac · Callao']);
      assert.deepEqual(v.selector, ['prensa-fnac']); assert.equal(v.proyecto, 'prensa-fnac');
      assert.deepEqual(v.siempre, [['9:16', 'true'], ['16:9', 'true']]); assert.equal(v.propios, 10);
      assert.deepEqual(v.rejilla.slice(0, 2), ['9:16', '16:9']);
      assert.deepEqual(v.rejilla.slice(2).sort(), [...IDS, LIENZO].sort());
      // Tamaño exacto, también por encima de 3840 px.
      assert.match(v.tallas['prensa-fnac-palacio-frontal'], /^4096 × 512$/);
      assert.match(v.tallas['prensa-fnac-callao5-torre'], /^1008 × 5936$/);
      // Las medidas de la tarjeta salen del perfil de salida: sin «nativo» serían 3840 × 480 y 652 × 3840.
      assert.match(v.dims['prensa-fnac-palacio-frontal'], /^4096×512/); assert.match(v.dims['prensa-fnac-callao5-torre'], /^1008×5936/);
      assert.match(v.tallas[LIENZO], /^4096 × 2160$/);
      assert.match(v.dims[LIENZO], /^4096×2160 · 5 pantallas · lienzo ocupado al 53 %, el resto en negro$/);
      assert.deepEqual(v.avisos.sort(), ['prensa-fnac-callao5-ayuntamiento', 'prensa-fnac-callao5-programatica', 'prensa-fnac-callao5-publicidad', 'prensa-fnac-callao5-torre']);
      assert.doesNotMatch(v.texto, /Altadis|Starbucks|AdmiraNeXT|Callao City Lights/);
      await page.context().close();
    });
    await t.test('con una imagen: la fachada oscurece lo que no es pantalla y la entrega deja negro el resto', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['prensafnac']});
      await imagen(page); await adaptar(page);
      const card = `#grid .fmt[data-f="${LIENZO}"]`;
      await page.locator(card).scrollIntoViewIfNeeded();
      const px = await page.waitForFunction(sel => {
        const wall = document.querySelector(sel + ' canvas.wall'), atlas = document.querySelector(sel + ' canvas.atlas');
        const wc = wall?.getContext('2d'), ac = atlas?.getContext('2d'); if (!wc || !ac || !wall.width) return null;
        const at = (cv, ctx, x, y, W, H) => [...ctx.getImageData(Math.round(x / W * cv.width), Math.round(y / H * cv.height), 1, 1).data].slice(0, 3);
        const r = {
          frontal: at(wall, wc, 3000, 250, 6144, 1280), hueco: at(wall, wc, 200, 1000, 6144, 1280), baja: at(wall, wc, 1500, 900, 6144, 1280),
          atlasFrontal: at(atlas, ac, 2500, 250, 4096, 2160), atlasFuera: at(atlas, ac, 2000, 1500, 4096, 2160), atlasLateral: at(atlas, ac, 500, 1500, 4096, 2160)};
        return r.frontal[0] > 120 ? r : null;
      }, card, {timeout: 20000}).then(h => h.jsonValue());
      const rojo = ([r, g, b]) => r > 120 && r > g + 40 && r > b + 40, oscuro = ([r, g, b]) => r + g + b < 120;
      assert.ok(rojo(px.frontal), 'la imagen se ve en el frontal ' + JSON.stringify(px));
      assert.ok(rojo(px.baja), 'y en la pantalla baja ' + JSON.stringify(px));
      assert.ok(!rojo(px.hueco) && px.hueco[0] < px.frontal[0] / 2, 'el hueco bajo el lateral está oscurecido ' + JSON.stringify(px));
      assert.ok(rojo(px.atlasFrontal) && rojo(px.atlasLateral), 'cada zona del lienzo lleva su pantalla ' + JSON.stringify(px));
      assert.ok(oscuro(px.atlasFuera), 'lo que no es zona sale en negro ' + JSON.stringify(px));
      const botones = await page.evaluate(sel => [...document.querySelectorAll(sel + ' .export-one')].map(b => b.textContent), card);
      // Con imagen, el primer botón es el de anuncio (lo de siempre); el de pantallas dice qué sale.
      assert.equal(botones[1], 'Exportar por pantalla · 5 MP4 (4096×512, 1024×512 ×2, 1024×768 ×2) · 10 s');
      await page.context().close();
    });
    const video = videoDePrueba();
    await t.test('con un vídeo: Palacio sale a 9000 kbps y Fnac a 18 000, cada uno a su tamaño', {skip: !video && 'sin FFmpeg nativo'}, async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['prensafnac']});
      await page.setInputFiles('#src-file', video); await adaptar(page);
      await page.waitForFunction(ids => ids.every(id => document.querySelector(`#plan-tecnico [data-plan="${id}"]`)), IDS, {timeout: 20000});
      const filas = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#plan-tecnico [data-plan]')].map(n => [n.dataset.plan, n.textContent.replace(/\s+/g, ' ')])));
      for (const f of FICHA.formatos.estandar) {
        const fila = filas[f.id], k = f.maxKbps;
        assert.match(fila, new RegExp(`${f.custom[0]}×${f.custom[1]}`), f.id);
        assert.match(fila, new RegExp(` ${k} kbps`), f.id);
        if (!/ · Crear · /.test(fila)) assert.match(fila, new RegExp(` ${k} kbps \\(tope de la ficha del proyecto: ${k} kbps, búfer de 1 s\\)`), f.id);
        assert.match(fila, new RegExp(`"-b:v" "${k}k"`), f.id); assert.match(fila, new RegExp(`"-maxrate" "${k}k"`), f.id);
        assert.match(fila, new RegExp(`"-bufsize" "${k}k" "-rc_init_occupancy" "${k * 500}"`), f.id);
        assert.match(fila, /"-level:v" "5\.1"/, f.id);
      }
      // Las de proporción extrema (r ≥ 3,5) salen en Crear y también respetan el tope.
      assert.deepEqual(Object.keys(filas).filter(k => / · Crear · /.test(filas[k])).sort(), ['prensa-fnac-callao5-publicidad', 'prensa-fnac-callao5-torre', 'prensa-fnac-palacio-frontal']);
      assert.match(filas['prensa-fnac-callao5-torre'], /1008:5936|1008×5936/);
      const plan = filas[LIENZO];
      assert.match(plan, /Entrega: palacio-prensa-entrega-4096x2160\.mp4 · H\.264 high@5\.1 · 9000 kbps/);
      assert.match(plan, /1\/5 · 1 frontal 4096×512 · lienzo \(0,0\) · fachada \(1024,0\) · @4\.0 · \d+ kbps · palacio-prensa-1de5-frontal-4096x512\.mp4/);
      assert.match(plan, /5\/5 · 5 baja derecha 1024×768 · lienzo \(3072,512\) · fachada \(4096,512\) · @4\.0/);
      assert.match(plan, /Lo que no es zona sale en negro en la entrega\./);
      // Su parte de los 9000 kbps según los píxeles: el frontal 4 veces un lateral, las bajas 1,5 veces.
      assert.deepEqual([...plan.matchAll(/@4\.0 · (\d+) kbps/g)].map(m => +m[1]), [4000, 1000, 1000, 1500, 1500]);
      const botones = await page.evaluate(id => [...document.querySelectorAll(`#grid .fmt[data-f="${id}"] .export-one`)].map(b => b.textContent), LIENZO);
      assert.deepEqual(botones, ['Exportar entrega · 1 MP4 4096×2160', 'Exportar por pantalla · 5 MP4 (4096×512, 1024×512 ×2, 1024×768 ×2)']);
      assert.doesNotMatch(filas['16:9'], /tope de la ficha/);
      await page.context().close();
    });
    await t.test('El Corte Inglés: su cuenta ve El Corte Inglés · Callao a 1044 × 1800, con aviso', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['elcorteingles']}), v = await leer(page);
      assert.deepEqual(v.selector, ['callao']); assert.deepEqual(v.tarjetas, ['El Corte Inglés · Callao']);
      assert.deepEqual(v.rejilla, ['9:16', '16:9', 'callao-eci-fachada']);
      assert.match(v.tallas['callao-eci-fachada'], /^1044 × 1800$/);
      assert.deepEqual(v.avisos, ['callao-eci-fachada']);
      await page.context().close();
    });
    await t.test('el equipo abre cada proyecto por su alias, y Callao City Lights sigue siendo el suyo', async () => {
      for (const [q, id] of [['palacio-prensa-fnac', 'prensa-fnac'], ['eci-callao', 'callao'], ['callao', 'callao'], ['circuito-gran-via', 'callao-city-lights']]) {
        const page = await abrir({ok: true, superusuario: true, clientes: null}, `/adaptaciones/?proyecto=${q}`), v = await leer(page);
        assert.equal(v.proyecto, id, q);
        await page.context().close();
      }
    });
    await t.test('una zona muy alargada (una tira de 4096 × 128) no impide cargar el proyecto', async () => {
      estado.sesion = {ok: true, superusuario: false, clientes: ['prensafnac']};
      const context = await browser.newContext({viewport: {width: 1400, height: 1100}});
      await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort());
      const ficha = JSON.parse(JSON.stringify(FICHA)), L = ficha.formatos.especiales[0];
      // La tira es la zona más grande: así la habría elegido el código anterior para leer el nivel.
      L.zonas[0].entrega = [0, 0, 4096, 128]; for (const z of L.zonas.slice(1)) z.entrega = [z.entrega[0], z.entrega[1], 512, 256];
      let servida = 0;
      await context.route(/\/adaptaciones\/proyectos\/prensa-fnac\.json(\?|$)/, route => (servida++,  route.fulfill({contentType: 'application/json', body: JSON.stringify(ficha)})));
      const page = await context.newPage(), propios = []; page.on('pageerror', e => propios.push(e.message));
      await page.goto(base + '/adaptaciones/');
      await page.waitForFunction(() => !!window.AdmiraProjectView && !!document.querySelector('.studio-always'), null, {timeout: 30000});
      assert.ok(servida > 0, 'se sirvió la ficha modificada');
      assert.deepEqual(propios, []);
      assert.ok(await page.locator(`#grid .fmt[data-f="${LIENZO}"]`).count(), 'la tarjeta del lienzo está');
      await context.close();
    });
    await t.test('en inglés, con un vídeo: los supuestos del lienzo y los nombres de zona', {skip: !video && 'sin FFmpeg nativo'}, async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['prensafnac']}, '/en/adaptaciones/');
      await page.setInputFiles('#src-file', video); await adaptar(page);
      await page.click(`#grid .fmt[data-f="${LIENZO}"] h3`);
      const ajustes = await page.locator('#card-settings').textContent();
      assert.match(ajustes, /Model assumption: The façade is modelled flat/);
      assert.doesNotMatch(ajustes, /PDF ambiguity|se modela/);
      const plan = await page.locator(`#plan-tecnico [data-plan="${LIENZO}"]`).textContent();
      assert.match(plan, /1\/5 · 1 front 4096×512/); assert.match(plan, /5\/5 · 5 lower right 1024×768/);
      await page.context().close();
    });
    await t.test('en inglés, el lienzo y los avisos salen traducidos', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['prensafnac']}, '/en/adaptaciones/'), v = await leer(page);
      assert.match(v.dims[LIENZO], /5 screens · canvas 53% used, the rest black/);
      const aviso = await page.locator('#grid .fmt[data-f="prensa-fnac-callao5-torre"] .fmt-aviso').textContent();
      assert.match(aviso, /^Hypothesis: 1008 × 5936/);
      await page.context().close();
    });
    assert.deepEqual(errores, []);
    assert.deepEqual(estado.escrituras, [], 'nada escribe en el servidor');
  } finally { await browser?.close(); server.closeAllConnections?.(); server.close(); }
});
