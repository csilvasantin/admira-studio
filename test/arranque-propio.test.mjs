/* Ninguna página puede esperar a otro dominio para arrancar. El 19-dic-2026 el Stock tardaba 22 s y el Calendario de
 * emisión pasaba de 30 s, porque carlossilva.info y clearchannel.tv no respondían en algunas redes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';

const RAIZ = new URL('../', import.meta.url), leer = ruta => readFileSync(new URL(ruta, RAIZ), 'utf8');
const calendario = leer('calendario/index.html');

test('ninguna página carga al abrir estilos ni scripts de otro dominio', () => {
  const paginas = execFileSync('git', ['ls-files', '*.html'], {cwd: RAIZ, encoding: 'utf8'}).split('\n').filter(p => p && existsSync(new URL(p, RAIZ)));
  const fuera = paginas.flatMap(p => [...leer(p).matchAll(/<(?:script|link)\b[^>]*>/gi)].map(m => m[0])
    .filter(e => /\b(?:src|href)=["'](?:https?:)?\/\//i.test(e) && (/^<script/i.test(e) ? !/\sasync\b/i.test(e) : /rel=["']stylesheet/i.test(e)))
    .map(e => `${p}: ${e}`));
  assert.deepEqual(fuera, []);
});

test('la lista propia del Calendario tiene puntos con superficies', () => {
  const {locations} = JSON.parse(leer('calendario/locations-cache.json'));
  assert.ok(locations.length > 0);
  assert.ok(locations.every(l => l.id && Array.isArray(l.surfaces)));
});

// Ejecuta la carga de puntos de la página con una red de mentira.
async function cargar({propia, reserva}) {
  const codigo = calendario.slice(calendario.indexOf('      async function loadCachedLocations()'), calendario.indexOf('      function selectStore('));
  const pedidos = [], window = {}, state = {}, esperas = [];
  const document = {createElement: () => ({}), head: {appendChild(script) {
    pedidos.push(script.src);
    if (reserva === 'responde') { window.OMNIP_LOCATIONS_DEFAULT = [{id: 'reserva', surfaces: [{}]}]; script.onload(); }
    if (reserva === 'falla') script.onerror();
  }}};
  const fetch = async () => ({ok: !!propia, json: async () => ({locations: propia})});
  const reloj = (hecho, ms) => { esperas.push(ms); if (reserva === 'no responde') hecho(); };
  await new Function('window', 'document', 'fetch', 'setTimeout', 'state', 'isScreen', `${codigo}; return loadStores();`)(window, document, fetch, reloj, state, () => true);
  return {pedidos, esperas, puntos: state.allStores.map(s => s.id)};
}

test('con la lista propia, el Calendario no pide nada a clearchannel.tv', async () => {
  assert.deepEqual(await cargar({propia: [{id: 'propio', surfaces: [{}]}]}), {pedidos: [], esperas: [], puntos: ['propio']});
});

test('sin la lista propia usa la reserva, y sigue si no llega', async () => {
  const pedidos = ['https://www.clearchannel.tv/locations.js'];
  assert.deepEqual(await cargar({reserva: 'responde'}), {pedidos, esperas: [5000], puntos: ['reserva']});
  assert.deepEqual(await cargar({reserva: 'falla'}), {pedidos, esperas: [5000], puntos: []});
  assert.deepEqual(await cargar({reserva: 'no responde'}), {pedidos, esperas: [5000], puntos: []});
});

test('la próxima sincronización con Pixeria conserva el cambio', () => {
  const {sustituciones} = JSON.parse(leer('marca.json')), tocan = sustituciones.filter(([de]) => /locations\.js|loadStores/.test(de));
  assert.equal(tocan.length, 2);
  // Aplicarlas dos veces no cambia nada: seguirán valiendo cuando Pixeria haga el mismo cambio.
  for (const [de, a] of tocan) { assert.ok(!calendario.includes(de)); assert.ok(calendario.includes(a)); }
});
