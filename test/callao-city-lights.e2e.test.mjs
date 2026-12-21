// Callao City Lights en el Adaptador (Carlos, 21-dic-2026), en un navegador real y sin red: sesión simulada y
// cualquier petición fuera de 127.0.0.1 cortada (nada llega al Stock ni a terceros).
//   PLAYWRIGHT_MODULE=~/Claude/ainimation/node_modules/playwright node --test test/callao-city-lights.e2e.test.mjs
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
const FICHA = JSON.parse(fs.readFileSync(path.join(ROOT, 'adaptaciones/proyectos/callao-city-lights.json'), 'utf8'));
const IDS = FICHA.formatos.estandar.map(f => f.id);
// Un vídeo 16:9 de 2 s hecho con FFmpeg nativo (VP8, lo reproduce cualquier Chromium). Sin FFmpeg, esa parte se salta.
function videoDePrueba() {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'callao-')), 'prueba-callao.webm');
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

test('Callao City Lights: sus 7 formatos, los cortes de las marquesinas y el tope de 8000 kbps', {skip: !chromium && 'Playwright no disponible (PLAYWRIGHT_MODULE)', timeout: 240000}, async t => {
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
    rejilla: [...document.querySelectorAll('#grid .fmt[data-f]')].map(n => n.dataset.f),
    dims: Object.fromEntries([...document.querySelectorAll('#grid .fmt[data-f]')].map(n => [n.dataset.f, n.querySelector('.dims')?.textContent || ''])),
    avisos: [...document.querySelectorAll('#grid .fmt[data-f] .fmt-aviso')].map(n => n.closest('.fmt').dataset.f),
    texto: document.querySelector('.studio-project-view').textContent}));
  try {
    browser = await chromium.launch({headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined});
    await t.test('una cuenta de Callao City Lights ve solo su proyecto: vertical, horizontal y sus 7 archivos', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['callaocitylights']}), v = await leer(page);
      assert.deepEqual(v.tarjetas, ['Callao City Lights']);
      assert.deepEqual(v.selector, ['callao-city-lights']); assert.equal(v.proyecto, 'callao-city-lights');
      assert.deepEqual(v.siempre, [['9:16', 'true'], ['16:9', 'true']]); assert.equal(v.propios, 7);
      assert.deepEqual(v.rejilla, ['9:16', '16:9', ...IDS]);
      assert.match(v.dims['callao-city-lights-cines-callao-plaza'], /^1696×1664$/);
      assert.match(v.dims['callao-city-lights-rialto-marquesina'], /^2256×432 · 3 pantallas, archivo único: 480 \| 1392 \| 384$/);
      assert.match(v.dims['callao-city-lights-lope-de-vega-hall'], /^3816×792 · 3 pantallas, archivo único: 1224 \| 1368 \| 1224$/);
      assert.deepEqual(v.avisos, ['callao-city-lights-lope-de-vega-marquesina', 'callao-city-lights-lope-de-vega-hall', 'callao-city-lights-coliseum-marquesina', 'callao-city-lights-coliseum-hall']);
      assert.doesNotMatch(v.texto, /Altadis|Starbucks|AdmiraNeXT/);
      await page.context().close();
    });
    await t.test('con una imagen: la tarjeta dibuja los cortes, solo donde hay corte', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['callaocitylights']});
      await page.evaluate(async () => {
        const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const x = c.getContext('2d');
        x.fillStyle = '#401010'; x.fillRect(0, 0, 1920, 1080); x.fillStyle = '#d0d0d0'; x.font = 'bold 140px sans-serif'; x.fillText('CALLAO', 600, 600);
        const blob = await new Promise(r => c.toBlob(r, 'image/png')), dt = new DataTransfer();
        dt.items.add(new File([blob], 'prueba-callao.png', {type: 'image/png'}));
        const input = document.querySelector('#src-file'); input.files = dt.files; input.dispatchEvent(new Event('change', {bubbles: true}));
      });
      await page.waitForFunction(() => !document.querySelector('#btn-adaptar').disabled, null, {timeout: 30000});
      await page.click('#btn-adaptar');
      await page.waitForFunction(() => !document.querySelector('#paso-2').hidden, null, {timeout: 15000});
      const card = '#grid .fmt[data-f="callao-city-lights-lope-de-vega-marquesina"]';
      await page.locator(card).scrollIntoViewIfNeeded();
      // Las líneas de corte: color #71f4dc en la columna de cada corte (672 y 2880 de 3552) y en ninguna otra.
      const cortes = await page.waitForFunction(sel => {
        const cv = document.querySelector(sel + ' canvas'), ctx = cv?.getContext('2d'); if (!ctx || !cv.width) return null;
        const teal = x => { let n = 0; for (let y = 0; y < cv.height; y++) { const [r, g, b] = ctx.getImageData(x, y, 1, 1).data; if (r < 150 && g > 200 && b > 180) n++; } return n; };
        const at = n => Math.round(n / 3552 * cv.width);
        const r = {corte1: teal(at(672)), corte2: teal(at(2880)), centro: teal(at(1776)), ancho: cv.width};
        return r.corte1 > 0 && r.corte2 > 0 ? r : null;
      }, card, {timeout: 20000}).then(h => h.jsonValue());
      assert.ok(cortes.corte1 > 0 && cortes.corte2 > 0, JSON.stringify(cortes));
      assert.equal(cortes.centro, 0, 'sin línea donde no hay corte');
      await page.context().close();
    });
    const video = videoDePrueba();
    await t.test('con un vídeo: el plan técnico de cada formato de Callao sale a 8000 kbps con búfer de 1 s', {skip: !video && 'sin FFmpeg nativo'}, async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['callaocitylights']});
      await page.setInputFiles('#src-file', video);
      await page.waitForFunction(() => !document.querySelector('#btn-adaptar').disabled, null, {timeout: 30000});
      await page.click('#btn-adaptar');
      await page.waitForFunction(ids => ids.every(id => document.querySelector(`#plan-tecnico [data-plan="${id}"]`)), IDS, {timeout: 20000});
      const filas = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#plan-tecnico [data-plan]')].map(n => [n.dataset.plan, n.textContent.replace(/\s+/g, ' ')])));
      for (const f of FICHA.formatos.estandar) {
        const fila = filas[f.id];
        assert.match(fila, new RegExp(`${f.custom[0]}×${f.custom[1]}`), f.id);
        assert.match(fila, / 8000 kbps/, f.id);
        assert.match(fila, /"-b:v" "8000k"/, f.id); assert.match(fila, /"-maxrate" "8000k"/, f.id); assert.match(fila, /"-bufsize" "8000k" "-rc_init_occupancy" "4000000"/, f.id);
        assert.doesNotMatch(fila, /20000k/, f.id);
      }
      // Adaptar (recorte o escalado) explica el motivo; Crear (la marquesina del Lope, r ≈ 4,6) también respeta el tope.
      assert.match(filas['callao-city-lights-cines-callao-plaza'], /8000 kbps \(tope de la ficha del proyecto: 8000 kbps, búfer de 1 s\)/);
      assert.doesNotMatch(filas['16:9'], /tope de la ficha/, 'los de siempre no llevan el tope del proyecto');
      assert.doesNotMatch(filas['16:9'], /rc_init_occupancy/);
      await page.context().close();
    });
    await t.test('el equipo ve Callao City Lights entre los proyectos y lo abre por su alias', async () => {
      let page = await abrir({ok: true, superusuario: true, clientes: null}), v = await leer(page);
      assert.ok(v.tarjetas.includes('Callao City Lights'), v.tarjetas.join());
      await page.context().close();
      page = await abrir({ok: true, superusuario: true, clientes: null}, '/adaptaciones/?proyecto=circuito-gran-via'); v = await leer(page);
      assert.equal(v.proyecto, 'callao-city-lights'); assert.deepEqual(v.rejilla.slice(2), IDS);
      await page.context().close();
    });
    await t.test('en inglés, el aviso y los cortes salen traducidos', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['callaocitylights']}, '/en/adaptaciones/'), v = await leer(page);
      assert.match(v.dims['callao-city-lights-rialto-marquesina'], /3 screens, single file: 480 \| 1392 \| 384/);
      const aviso = await page.locator('#grid .fmt[data-f="callao-city-lights-coliseum-hall"] .fmt-aviso').textContent();
      assert.match(aviso, /^Provisional: screen replaced in November 2026/);
      await page.context().close();
    });
    assert.deepEqual(errores, []);
    assert.deepEqual(estado.escrituras, [], 'nada escribe en el servidor');
  } finally { await browser?.close(); server.closeAllConnections?.(); server.close(); }
});
