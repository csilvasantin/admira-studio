import test from 'node:test';
import assert from 'node:assert/strict';
import {limpiarPlano, formatosDePlano, medidaExportable, planoDeFragmento, mapaDePlano, pedirPlano, leerCustom, guardarCustom, quitarCustom, ORIGENES} from '../adaptaciones/custom-xpaceos.mjs';
import {adaptationFormats, baseFormats, projectsForAccount, indexForAccount, accountProject, GENERAL} from '../adaptaciones/proyectos-core.mjs';
import {createCatalog, matchingFormats, sizeGroups, applyCampaign, isLibrarySize, LIBRARY_SIZE_COUNT} from '../adaptaciones/format-catalog.mjs';
import {accountClients} from '../assets/project-scope.mjs';

const p = (id, w, h, mas = {}) => ({id, nombre: id, x: 0, y: 0, w, h, ...mas});
const plano = (...pantallas) => limpiarPlano({v: 1, xpace: 'navegador', nombre: 'Mesa', pantallas});

test('un plano se valida: sin ids repetidos ni marcas, con límite de pantallas y medidas sensatas', () => {
  assert.equal(limpiarPlano(null), null); assert.equal(limpiarPlano({v: 2, pantallas: [p('a', 1, 1)]}), null); assert.equal(plano(), null);
  const l = plano(p('a', 100.4, 200, {nombre: '<b>Duo</b>\n x'}), p('a', 5, 5), p('../x', 5, 5), p('b', 1e9, 10));
  assert.deepEqual(l.pantallas.map(x => x.id), ['a', 'b']); assert.equal(l.pantallas[0].nombre, 'b Duo /b x'); assert.equal(l.pantallas[0].w, 100);
  assert.deepEqual([l.pantallas[1].w, l.pantallas[1].h], [null, null]);
  assert.equal(plano(...Array.from({length: 40}, (_, i) => p('s' + i, 100, 100))).pantallas.length, 24);
});
test('un formato por medida; fuera la ventana, lo desconocido, lo diminuto y lo que ya es vertical u horizontal', () => {
  const {formatos, omitidas} = formatosDePlano(plano(p('navegador-0', 1119, 1245, {navegador: true}), p('duo', 1280, 800), p('lcd1', 480, 480), p('lcd2', 480, 480), p('taza', 32, 16), p('nada', null, null), p('totem', 1080, 1920)));
  assert.deepEqual(formatos.map(f => [f.id, f.nombre, f.pantallas]), [['xpaceos-1280x800', 'duo', 1], ['xpaceos-480x480', 'lcd1 +1', 2]]);
  assert.deepEqual(omitidas.map(o => o.motivo), ['navegador', 'pequena', 'sin-resolucion', 'ya-por-defecto']);
  assert.ok(formatos.every(f => !isLibrarySize(f) && f.on));
});
test('la medida exportable es par y cabe en los topes sin deformar', () => {
  assert.deepEqual(medidaExportable(1119, 1245), [1118, 1244]); assert.deepEqual(medidaExportable(2256, 2504), [2256, 2504]);
  assert.deepEqual(medidaExportable(5120, 2880), [3840, 2160]); assert.equal(medidaExportable(64, 63), null);
  const [w, h] = medidaExportable(3840, 3840); assert.ok(w * h <= 3840 * 2160 && w === h);
});
test('el fragmento se lee con acentos y un fragmento roto no hace nada', () => {
  const bruto = {v: 1, xpace: 'navegador', nombre: 'Salón', pantallas: [p('duo', 1280, 800, {nombre: 'Móvil ñ'})]};
  assert.equal(planoDeFragmento('#xpaceos=' + Buffer.from(JSON.stringify(bruto)).toString('base64url')).pantallas[0].nombre, 'Móvil ñ');
  for (const h of ['', '#otra=1', '#xpaceos=%%%', '#xpaceos=AAAA']) assert.equal(planoDeFragmento(h), null);
});
test('el mapa conserva posiciones y usa el tamaño dibujado de la taza', () => {
  const m = mapaDePlano(plano(p('a', 1000, 500, {x: -100, y: 0}), p('taza', 32, 16, {x: 900, y: 180, pw: 640, ph: 320})));
  assert.deepEqual([m.w, m.h], [1640, 500]); assert.deepEqual([m.cajas[1].x, m.cajas[1].w], [1000, 640]);
});
test('se guarda, se lee y se quita; un almacén roto no rompe la página', () => {
  const m = new Map(), s = {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k)};
  guardarCustom(s, plano(p('duo', 1280, 800))); assert.equal(leerCustom(s).pantallas[0].id, 'duo'); quitarCustom(s); assert.equal(leerCustom(s), null);
  assert.equal(leerCustom(null), null); assert.equal(guardarCustom(null, plano(p('duo', 1, 1))).pantallas.length, 1);
});
test('la ventana puente solo acepta el plano de su ventana y de admira.live', async () => {
  const oyentes = new Set(), pop = {closed: false, close() {}};
  const win = {location: {origin: 'https://www.admira.studio'}, open: url => { win.abierta = url; return pop; }, addEventListener: (_, f) => oyentes.add(f), removeEventListener: (_, f) => oyentes.delete(f)};
  const pedido = pedirPlano({win}), envia = e => [...oyentes].forEach(f => f(e));
  assert.match(win.abierta, /para=https%3A%2F%2Fwww\.admira\.studio$/);
  const data = {tipo: 'xpaceos-plano', plano: plano(p('duo', 1280, 800))};
  envia({source: {}, origin: ORIGENES[0], data}); envia({source: pop, origin: 'https://otro.example', data}); assert.equal(oyentes.size, 1);
  envia({source: pop, origin: ORIGENES[0], data}); assert.equal((await pedido).pantallas[0].id, 'duo'); assert.equal(oyentes.size, 0);
  await assert.rejects(pedirPlano({win: {...win, open: () => null}}), /popup/);
});

const index = [{id: 'altadis-estancos-bcn', nombre: 'Altadis', alias: ['altadis']}, {id: 'pixeria-alsea', nombre: 'Starbucks', cliente: 'starbucks', alias: ['starbucks', 'alsea']}];
const proyectos = [...index.map(x => ({id: x.id, nombre: x.nombre, ficha: x, propios: true})), {id: 'yokup', nombre: 'Yokup', ficha: null, propios: false}];
test('la cuenta ve sus proyectos: por cliente o alias, sin ficha también, y todo si no tiene restricción', () => {
  assert.deepEqual(projectsForAccount(proyectos, ['altadis']).map(x => x.id), ['altadis-estancos-bcn']);
  assert.deepEqual(projectsForAccount(proyectos, ['alsea', 'starbucks']).map(x => x.id), ['pixeria-alsea']);
  assert.deepEqual(projectsForAccount(proyectos, ['port-aventura']).map(x => [x.id, x.nombre]), [['port-aventura', 'Port Aventura']]);
  assert.deepEqual(projectsForAccount(proyectos, []), []); assert.equal(projectsForAccount(proyectos, null), proyectos);
  assert.deepEqual(indexForAccount(index, ['alsea']).map(x => x.id), ['pixeria-alsea']);
  assert.equal(accountProject('pixeria-alsea', projectsForAccount(proyectos, ['altadis']), ['altadis']), 'altadis-estancos-bcn');
  assert.equal(accountProject(GENERAL, [], []), GENERAL); assert.equal(accountProject(GENERAL, proyectos, null), GENERAL);
});
test('la sesión decide; «ver como» solo restringe y solo al superusuario', () => {
  const como = {getItem: () => '["altadis"]'};
  assert.equal(accountClients({ok: false, clientes: null}), undefined); assert.equal(accountClients({ok: true}), undefined);
  assert.equal(accountClients({ok: true, clientes: null}, como), null); assert.deepEqual(accountClients({ok: true, superusuario: true, clientes: null}, como), ['altadis']);
  assert.deepEqual(accountClients({ok: true, superusuario: true, clientes: ['starbucks']}, como), ['starbucks']);
});
test('vertical y horizontal salen siempre, sin duplicar los del proyecto, y Custom con ellos', () => {
  const custom = formatosDePlano(plano(p('duo', 1280, 800))).formatos, lib = [...createCatalog(false), ...custom];
  assert.deepEqual(adaptationFormats('sin-ficha', lib).map(f => f.id), ['9:16', '16:9', 'xpaceos-1280x800']);
  const propio = {id: 'a-v', nombre: 'V', custom: [1080, 1920], proyecto: 'a'}, led = {id: 'a-led', nombre: 'LED', custom: [1536, 192], proyecto: 'a'};
  assert.deepEqual(adaptationFormats('a', [...lib, led, propio]).map(f => f.id), ['a-v', '16:9', 'xpaceos-1280x800', 'a-led']);
});
test('los formatos por defecto salen en cualquier familia y en su grupo; una campaña los apaga', () => {
  const lib = [...createCatalog(false), ...formatosDePlano(plano(p('duo', 1280, 800))).formatos, {id: 'a-led', nombre: 'LED', custom: [1536, 192], proyecto: 'a', on: true}];
  baseFormats('a', lib).forEach(f => { f.base = true; });
  assert.deepEqual(matchingFormats(lib, {profile: 'proyecto'}).map(f => f.id).sort(), ['16:9', '9:16', 'a-led', 'xpaceos-1280x800']);
  assert.deepEqual(sizeGroups(lib, 'proyecto').map(g => [g.id, g.members.length]), [['base', 3], ['estandar', 1]]);
  assert.equal(lib.filter(isLibrarySize).length, LIBRARY_SIZE_COUNT);
  applyCampaign(lib, 'c', [{id: 'c', profile: 'proyecto', proyecto: 'a', matches: f => f.proyecto === 'a'}]);
  assert.deepEqual(adaptationFormats('a', lib).filter(f => f.on).map(f => f.id), ['a-led']);
});
