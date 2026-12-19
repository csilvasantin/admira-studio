/* Los estilos compartidos se sirven desde admira.studio. Cargados de otro dominio, cada página esperaba a que respondiera:
 * el 19-dic-2026 el Stock tardó 22 s en arrancar porque aquel no contestaba. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';

const RAIZ = new URL('../', import.meta.url), leer = ruta => readFileSync(new URL(ruta, RAIZ), 'utf8');
const paginas = execFileSync('git', ['ls-files', '*.html'], {cwd: RAIZ, encoding: 'utf8'}).split('\n').filter(p => p && existsSync(new URL(p, RAIZ)));

test('ninguna página carga nada de carlossilva.info', () => {
  assert.ok(paginas.length > 50);
  assert.deepEqual(paginas.filter(p => leer(p).includes('carlossilva.info')), []);
});

test('lo que se pide a assets/admira-design/ existe', () => {
  const pedidos = new Set(paginas.flatMap(p => [...leer(p).matchAll(/["'](\/assets\/admira-design\/[^"'?#]+)/g)].map(m => m[1])));
  assert.equal(pedidos.size, 6);
  for (const ruta of pedidos) assert.ok(existsSync(new URL('.' + ruta, RAIZ)), ruta);
});

test('la próxima sincronización con Pixeria no devuelve el otro dominio', () => {
  const {sustituciones, propios} = JSON.parse(leer('marca.json'));
  const original = `  <link rel="preconnect" href="https://www.carlossilva.info" crossorigin>
  <link rel="dns-prefetch" href="https://www.carlossilva.info">
  <link rel="stylesheet" href="https://www.carlossilva.info/admira-design/tokens.css">
`;
  assert.equal(sustituciones.reduce((texto, [de, a]) => texto.replaceAll(de, a), original),
    '  <link rel="stylesheet" href="/assets/admira-design/tokens.css">\n');
  assert.ok(propios.includes('assets/admira-design/'));
});
