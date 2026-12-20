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

/* Con un encargo desde la consola (/creativito dibuja…), se deja escrito pero no se envía: eso lo decide la persona.
 * La mesa guarda lo que se escribe, así que al volver a montarla lo encuentra y no dibuja el logo de ejemplo. */
async function preparar(encargo) {
  const campo = $('#asistEncargo');
  campo.value = encargo.slice(0, 800);
  campo.dispatchEvent(new Event('input', {bubbles: true}));
  await mostrarTaller('creativo');
  $('#asistEncargo').focus();
}

addEventListener('message', evento => {
  if (evento.origin !== location.origin || evento.source !== parent) return;
  if (evento.data?.tipo === 'creativito:encargo' && typeof evento.data.encargo === 'string') preparar(evento.data.encargo);
  if (evento.data?.tipo === 'creativito:maximizada') $('#asistf').classList.toggle('max', evento.data.si === true);
});
if (parent !== window) parent.postMessage({tipo: 'creativito:lista'}, location.origin);
