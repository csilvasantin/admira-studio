#!/usr/bin/env node
/* Copia de la mesa de Creativito desde admira.live (repositorio 32.-ConsejoAdmiraNextGame).
 *
 *   node scripts/creativito-copia.mjs <carpeta del repositorio> [ref]     copia los ficheros (ref: origin/main)
 *   node scripts/creativito-copia.mjs --comprobar                         comprueba que nadie los ha tocado aquí
 *
 * En Win95 y en admira.studio/imagenes tiene que funcionar igual, así que los ficheros se copian sin cambiar nada:
 * lo propio de esta web está en creativito/index.html, creativito/creativito.mjs y assets/creativito-ventana.mjs. */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const RAIZ = new URL('../', import.meta.url);
const REGISTRO = new URL('creativito/ORIGEN.json', RAIZ);
// origen → sitio. El logo va en la raíz porque la mesa lo pide como /admira-logo-retro.svg.
export const FICHEROS = {
  'win95-asistente-taller.mjs': 'creativito/win95-asistente-taller.mjs',
  'win95-asistente-escena.mjs': 'creativito/win95-asistente-escena.mjs',
  'win95-asistente-diseno.mjs': 'creativito/win95-asistente-diseno.mjs',
  'admira-logo-retro.svg': 'admira-logo-retro.svg',
  'windows95/icons/start-programs.png': 'creativito/start-programs.png',
};
const huella = datos => createHash('sha256').update(datos).digest('hex');

export function cambiados() {
  const registro = JSON.parse(readFileSync(REGISTRO, 'utf8'));
  return Object.values(FICHEROS).filter(ruta => huella(readFileSync(new URL(ruta, RAIZ))) !== registro.ficheros[ruta]);
}

function copiar(carpeta, ref) {
  const git = (...args) => execFileSync('git', ['-C', carpeta, ...args], {maxBuffer: 1 << 26});
  const commit = String(git('rev-parse', '--verify', `${ref}^{commit}`)).trim();
  const datos = Object.entries(FICHEROS).map(([origen, ruta]) => [ruta, git('show', `${commit}:${origen}`)]);
  const ficheros = {};
  for (const [ruta, contenido] of datos) { writeFileSync(new URL(ruta, RAIZ), contenido); ficheros[ruta] = huella(contenido); }
  writeFileSync(REGISTRO, JSON.stringify({repositorio: 'csilvasantin/32.-ConsejoAdmiraNextGame', commit, ficheros}, null, 2) + '\n');
  console.log(`✓ copiados ${datos.length} ficheros de ${commit.slice(0, 8)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [carpeta, ref = 'origin/main'] = process.argv.slice(2);
  if (carpeta === '--comprobar') {
    const lista = cambiados();
    console.log(lista.length ? '✗ no coinciden con la copia: ' + lista.join(', ') : '✓ la copia está intacta');
    process.exitCode = lista.length ? 1 : 0;
  } else if (carpeta) copiar(carpeta, ref);
  else { console.error('Uso: node scripts/creativito-copia.mjs <carpeta del repositorio> [ref] | --comprobar'); process.exitCode = 2; }
}
