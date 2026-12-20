/* La lista de puntos del Calendario viene de Pixeria, que la genera con scripts/puntos-calendario.mjs. Aquí no se edita a mano. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const leer = ruta => readFileSync(new URL(`../${ruta}`, import.meta.url), 'utf8');
const {locations: lista, updatedAt} = JSON.parse(leer('calendario/locations-cache.json'));

test('cada punto de la lista tiene lo que pide la página y se distingue de los demás', () => {
  assert.ok(lista.length > 5000 && updatedAt > 1.79e9);
  assert.equal(new Set(lista.map(l => l.id)).size, lista.length);
  for (const l of lista) {
    assert.deepEqual(Object.keys(l), ['id', 'name', 'city', 'circuit', 'surfaces'], l.id);
    assert.ok(l.name && l.city && l.circuit && l.surfaces.length, l.id);
    assert.ok(l.surfaces.every(s => s.name && ['pantalla', 'escaparate', 'vending', 'mostrador'].includes(s.surface)), l.id);
  }
  const etiquetas = lista.map(l => [l.circuit, l.city, l.name].join('|'));
  assert.deepEqual(etiquetas.filter((e, i) => etiquetas.indexOf(e) !== i), []);
  assert.deepEqual(lista.find(l => l.id === 'xtanco').surfaces.map(s => s.name), ['LED Frontal', 'LED Vertical', 'Escaparate exterior', 'Mostrador panel', 'Vending / cigarreras'], 'el punto que se abre por defecto');
});

test('cada localidad se escribe de una sola forma', () => {
  const formas = new Map(), llana = c => c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const {city} of lista) formas.set(llana(city), (formas.get(llana(city)) || new Set()).add(city));
  assert.deepEqual([...formas.values()].filter(f => f.size > 1).map(f => [...f]), []);
  assert.deepEqual([...new Set(lista.map(l => l.city))].filter(c => /Sin localidad|undefined|Municipal|Edomex|["\d]|^\p{Ll}/u.test(c)), []);
});

test('el resumen de la página escribe los nombres como texto', () => {
  const pagina = leer('calendario/index.html'), resumen = pagina.slice(pagina.indexOf('function updateSummary('), pagina.indexOf('function campaignUrl('));
  assert.doesNotMatch(resumen, /innerHTML\s*=[^;]*(state|cityOf|circuitOf)/);
});

test('los filtros cuentan los puntos de una pasada', () => {
  const pagina = leer('calendario/index.html');
  const contar = new Function(`${pagina.slice(pagina.indexOf('function countBy('), pagina.indexOf('function filteredStores('))}; return countBy;`)();
  assert.deepEqual([...contar([{c: 'a'}, {c: 'b'}, {c: 'a'}], s => s.c)], [['a', 2], ['b', 1]]);
});
