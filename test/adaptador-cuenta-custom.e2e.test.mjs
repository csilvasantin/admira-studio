// Adaptador por cuenta y Custom de XpaceOS (Carlos, 19-dic-2026), en un navegador real y sin red: sesión simulada,
// terceros bloqueados y la página puente de admira.live sustituida por una copia mínima.
//   PLAYWRIGHT_MODULE=~/Claude/ainimation/node_modules/playwright node --test test/adaptador-cuenta-custom.e2e.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

let chromium = null;
try { ({chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')); } catch (_) {}
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'};
const PLANO = {v: 1, xpace: 'navegador', nombre: 'Este navegador', pantallas: [
  {id: 'navegador-0', nombre: 'Este navegador', x: 0, y: 0, w: 1119, h: 1245, navegador: true},
  {id: 'g-iphone-duo-fisico', nombre: 'iPhone Duo', x: 1119, y: 445, w: 1280, h: 800},
  {id: 'g-samsung-fold', nombre: 'Samsung Galaxy Z Fold 8', x: 2399, y: -1259, w: 2256, h: 2504},
  {id: 'g-taza', nombre: 'PlayerTaza', x: 4655, y: 925, w: 32, h: 16, pw: 640, ph: 320}]};
const fragmento = plano => Buffer.from(JSON.stringify(plano)).toString('base64url');

function servir(estado) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://local');
    if (url.pathname === '/auth-gate.js') { res.writeHead(200, {'content-type': 'text/javascript'}); return res.end(''); }
    if (url.pathname === '/auth/session') { if (!estado.sesion) { res.writeHead(503); return res.end(); } res.writeHead(200, {'content-type': 'application/json'}); return res.end(JSON.stringify(estado.sesion)); }
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    try { if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html'); } catch (_) {}
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'});
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

test('el Adaptador filtra por la cuenta y ofrece siempre vertical, horizontal y Custom', {skip: !chromium && 'Playwright no disponible (PLAYWRIGHT_MODULE)', timeout: 240000}, async t => {
  const estado = {sesion: null}, server = await servir(estado), base = `http://127.0.0.1:${server.address().port}`;
  // PLAYWRIGHT_CHANNEL=chrome usa el Chrome instalado (oculto y con perfil temporal) si Playwright no tiene el suyo.
  const errores = []; let browser = null;
  const abrir = async (sesion, ruta = '/adaptaciones/', preparar = null) => {
    estado.sesion = sesion;
    const context = await browser.newContext({viewport: {width: 1400, height: 1100}});
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.request().url().includes('/plano-adaptador.html')
      ? route.fulfill({contentType: 'text/html', body: `<script>opener.postMessage({tipo:'xpaceos-plano',plano:${JSON.stringify(PLANO)}},new URLSearchParams(location.search).get('para'))</script>`})
      : route.abort());
    const page = await context.newPage(); page.on('pageerror', e => errores.push(e.message));
    if (preparar) await page.addInitScript(preparar);
    await page.goto(base + ruta);
    await page.waitForFunction(() => !!window.AdmiraProjectView && !!document.querySelector('.studio-always .studio-custom'), null, {timeout: 30000});
    return page;
  };
  const leer = page => page.evaluate(() => {
    const ver = n => !!n && !n.hidden && n.offsetParent !== null, textos = q => [...document.querySelectorAll(q)].map(n => n.textContent);
    const picker = document.querySelector('.studio-project-view > select');
    return {tarjetas: textos('.studio-project-card > h3'), siempre: [...document.querySelectorAll('.studio-always [data-format]')].map(n => [n.dataset.format, n.getAttribute('aria-pressed')]),
      filtro: ver(picker) ? [...picker.options].map(o => o.value) : null, selector: [...document.querySelectorAll('#adapter-project option')].map(o => o.value), proyecto: document.querySelector('#adapter-project').value,
      propios: document.querySelectorAll('.studio-project-card [data-format]').length, montajes: document.querySelectorAll('.studio-project-layout').length,
      rejilla: [...document.querySelectorAll('#grid .fmt[data-f]')].map(n => n.dataset.f), custom: document.querySelector('.studio-custom').textContent, url: location.search + location.hash, texto: document.querySelector('.studio-project-view').textContent};
  });
  try {
    browser = await chromium.launch({headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined});
    await t.test('Altadis: sus 29 formatos, con su vertical y su horizontal los primeros; nada de otros clientes', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['altadis']}), v = await leer(page);
      assert.deepEqual(v.tarjetas, ['Altadis']); assert.equal(v.filtro, null);
      assert.deepEqual(v.selector, ['altadis-estancos-bcn']); assert.equal(v.proyecto, 'altadis-estancos-bcn');
      assert.deepEqual(v.siempre, [['cliente-01', 'true'], ['cliente-02', 'true']]); assert.equal(v.propios, 27);
      assert.equal(v.rejilla.length, 24 + 5); assert.deepEqual(v.rejilla.slice(0, 2), ['cliente-01', 'cliente-02']);
      assert.doesNotMatch(v.texto, /Starbucks|AdmiraNeXT/);
      await page.context().close();
    });
    await t.test('Altadis no abre Starbucks ni con la dirección ni con /proyecto todos', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['altadis']}, '/adaptaciones/?proyecto=pixeria-alsea');
      assert.equal((await leer(page)).proyecto, 'altadis-estancos-bcn');
      await page.evaluate(() => window.AdmiraProjectView.select('all'));
      const v = await leer(page); assert.deepEqual(v.tarjetas, ['Altadis']); assert.equal(v.proyecto, 'altadis-estancos-bcn');
      assert.equal(await page.evaluate(() => window.AdmiraProjectView.select('pixeria-alsea').then(() => 'abierto', e => e.message)), 'Proyecto no disponible');
      await page.context().close();
    });
    await t.test('Starbucks: sus montajes, vertical delante y horizontal detrás', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['starbucks', 'alsea']}), v = await leer(page);
      assert.deepEqual(v.tarjetas, ['Starbucks']); assert.equal(v.montajes, 5);
      assert.deepEqual(v.siempre, [['starbucks-vertical', 'true'], ['starbucks-horizontal', 'true']]);
      await page.context().close();
    });
    await t.test('cliente sin ficha y cuenta sin cliente: lo de siempre, sin proyectos ajenos', async () => {
      let page = await abrir({ok: true, superusuario: false, clientes: ['mango']}), v = await leer(page);
      assert.deepEqual(v.tarjetas, ['Mango']); assert.deepEqual(v.siempre, [['9:16', 'true'], ['16:9', 'true']]); assert.deepEqual(v.rejilla, ['9:16', '16:9']);
      await page.context().close();
      page = await abrir({ok: true, superusuario: false, clientes: []}); v = await leer(page);
      assert.deepEqual(v.tarjetas, []); assert.deepEqual(v.selector, ['general']); assert.deepEqual(v.siempre, [['9:16', 'true'], ['16:9', 'true']]);
      await page.context().close();
    });
    await t.test('sin sesión comprobada no se enseña ningún cliente', async () => {
      const page = await abrir(null), v = await leer(page);
      assert.deepEqual(v.tarjetas, []); assert.deepEqual(v.selector, ['general']); assert.doesNotMatch(v.texto, /Altadis|Starbucks/);
      await page.context().close();
    });
    await t.test('cuenta con varios clientes: elige entre los suyos, sin «todos»', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['altadis', 'starbucks']}), v = await leer(page);
      assert.deepEqual([...v.filtro].sort(), ['altadis-estancos-bcn', 'pixeria-alsea']); assert.equal(v.tarjetas.length, 1);
      await page.context().close();
    });
    await t.test('equipo: ve todos, y «ver como» lo deja igual que la cuenta del cliente', async () => {
      const carlos = {ok: true, superusuario: true, clientes: null};
      let page = await abrir(carlos), v = await leer(page);
      assert.deepEqual(v.tarjetas, ['Altadis', 'Starbucks', 'AdmiraNeXT', 'Callao City Lights', 'El Corte Inglés · Callao', 'Palacio de la Prensa y Fnac · Callao']); assert.equal(v.filtro[0], 'all'); assert.equal(v.proyecto, 'general');
      await page.context().close();
      page = await abrir(carlos, '/adaptaciones/', () => sessionStorage.setItem('pixeria:cliente-ver-como', '["altadis"]')); v = await leer(page);
      assert.deepEqual(v.tarjetas, ['Altadis']); assert.equal(v.filtro, null);
      await page.context().close();
    });
    await t.test('Custom llega de XpaceOS por la dirección, entra marcado y se conserva al volver', async () => {
      const page = await abrir({ok: true, superusuario: false, clientes: ['altadis']}, `/adaptaciones/#xpaceos=${fragmento(PLANO)}`);
      let v = await leer(page);
      assert.deepEqual(v.siempre.slice(2), [['xpaceos-1280x800', 'true'], ['xpaceos-2256x2504', 'true']]);
      assert.equal(v.rejilla.length, 31); assert.doesNotMatch(v.url, /xpaceos/); assert.match(v.custom, /PlayerTaza/);
      assert.equal(await page.locator('.studio-custom-map span').count(), 4);
      await page.click('.studio-always [data-format="xpaceos-1280x800"]');
      assert.equal((await leer(page)).rejilla.length, 30);
      await page.reload(); await page.waitForFunction(() => !!window.AdmiraProjectView && !!document.querySelector('.studio-custom-map')); v = await leer(page);
      assert.deepEqual(v.siempre.slice(2), [['xpaceos-1280x800', 'false'], ['xpaceos-2256x2504', 'true']], 'lo desmarcado a mano se respeta');
      await page.context().close();
    });
    await t.test('«Traer de XpaceOS» lee el plano en su ventana; «Quitar Custom» lo retira', async () => {
      const page = await abrir({ok: true, superusuario: true, clientes: null});
      await page.click('.studio-custom-actions button'); await page.waitForSelector('.studio-custom-map');
      assert.equal((await leer(page)).siempre.length, 4);
      await page.click('.studio-custom-actions button:last-child'); await page.waitForFunction(() => !document.querySelector('.studio-custom-map'));
      assert.equal((await leer(page)).siempre.length, 2);
      await page.context().close();
    });
    assert.deepEqual(errores, []);
  } finally { await browser?.close(); server.closeAllConnections?.(); server.close(); }
});
