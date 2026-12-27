/* Contenido de la ventana de Creativito. Monta la misma mesa que admira.live/windows95 y obedece a la ventana
 * (assets/creativito-ventana.mjs), que le dice el idioma, el encargo escrito en la consola y si está maximizada. */
import {mostrarTaller} from './win95-asistente-taller.mjs';
import {traducir} from './idioma.mjs';

const en = new URLSearchParams(location.search).get('lang') === 'en';
const $ = selector => document.querySelector(selector);

$('#asistGloboTxt').textContent = en
  ? "I'm Creativito. I design graphics and interactives. Watch me draw the Admira logo on my drawing table."
  : 'Soy Creativito. Diseño gráficos e interactivos. Mira cómo dibujo el logo de Admira en mi mesa de trabajo.';
if (en) { document.documentElement.lang = 'en'; traducir($('#asistf')); }
await mostrarTaller('creativo');

/* Lo último que se mandó dibujar; al abrir, el logo de ejemplo. No se mira el campo, que puede cambiar durante la espera. */
const EJEMPLO = 'Dibuja el logo de Admira';
let dibujado = EJEMPLO;
for (const tipo of ['submit', 'click']) $('#asistf').addEventListener(tipo, evento => {
  if (tipo === 'submit' || evento.target.closest('header button')) dibujado = $('#asistEncargo').value.trim();
}, true);

/* El foco se queda en el rótulo del campo: un Tabulador lleva a escribir y un segundo Intro no envía nada. Lo pide la
 * ventana solo si la persona está en ella; si ya sigue en otra parte de la página, no se le quita. */
function enfocar() {
  const rotulo = $('#asistTaller label');
  rotulo.tabIndex = -1;
  rotulo.focus();
}

/* Con un encargo desde la consola (/creativito dibuja…), se deja escrito pero no se envía: eso lo decide la persona.
 * La mesa guarda lo que se escribe: si está libre o con el logo de ejemplo, se vuelve a montar y sale en blanco; si hay
 * un dibujo o un encargo en marcha, se respeta. */
async function preparar(encargo, foco) {
  const campo = $('#asistEncargo'), libre = dibujado === EJEMPLO || $('.asist-taller-escena').dataset.estado === 'listo';
  campo.value = encargo.slice(0, 800);
  campo.dispatchEvent(new Event('input', {bubbles: true}));
  if (libre) await mostrarTaller('creativo');
  if (foco) enfocar();
}

addEventListener('message', evento => {
  if (evento.origin !== location.origin || evento.source !== parent) return;
  if (evento.data?.tipo === 'creativito:encargo' && typeof evento.data.encargo === 'string') preparar(evento.data.encargo, evento.data.foco === true);
  if (evento.data?.tipo === 'creativito:foco') enfocar();
  if (evento.data?.tipo === 'creativito:maximizada') $('#asistf').classList.toggle('max', evento.data.si === true);
});
if (parent !== window) parent.postMessage({tipo: 'creativito:lista'}, location.origin);

if (window === top && window.opener && new URLSearchParams(location.search).has('ainimation')) {
  const {connectEditor} = await import('./ainimation.mjs');
  connectEditor({preparar, en, ultimo: () => dibujado});
}
