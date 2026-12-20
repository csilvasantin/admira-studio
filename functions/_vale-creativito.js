/* Vale de Creativito: la prueba, de un minuto, de que el servidor de admira.studio ha comprobado una sesión.
 *
 *   firmarVale(env, email) → vale         lo manda functions/api/council/diseno.js a admira.live
 *   leerVale(env, vale)    → sujeto|null  lo contesta functions/api/council/vale.js cuando admira.live pregunta
 *
 * Dentro va una huella de la persona, nunca su correo. Se firma con la clave de siempre, pero con un prefijo propio:
 * un vale no sirve como sesión ni como token de la API, y al revés tampoco. */
import {aBase64url, deBase64url} from './_redes-comun.js';

const DESTINO = 'admira.live/api/council/diseno';
const DURA = 60;
const texto = new TextEncoder();

async function clave(env, uso) {
  const secreto = env?.PIXERIA_SIGNING_KEY;
  if (!secreto) throw new Error('PIXERIA_SIGNING_KEY no configurado');
  return crypto.subtle.importKey('raw', texto.encode(`creativito-vale:${uso}:${secreto}`), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign', 'verify']);
}

export async function firmarVale(env, email, ahora = Math.floor(Date.now() / 1000)) {
  const huella = new Uint8Array(await crypto.subtle.sign('HMAC', await clave(env, 'sujeto'), texto.encode(String(email).trim().toLowerCase())));
  const sujeto = [...huella.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
  const cuerpo = aBase64url(texto.encode(JSON.stringify({d: DESTINO, s: sujeto, x: ahora + DURA})));
  return `${cuerpo}.${aBase64url(new Uint8Array(await crypto.subtle.sign('HMAC', await clave(env, 'firma'), texto.encode(cuerpo))))}`;
}

export async function leerVale(env, vale, ahora = Math.floor(Date.now() / 1000)) {
  if (typeof vale !== 'string' || !/^[A-Za-z0-9_-]{20,600}\.[A-Za-z0-9_-]{43}$/.test(vale)) return null;
  const [cuerpo, firma] = vale.split('.');
  if (!await crypto.subtle.verify('HMAC', await clave(env, 'firma'), deBase64url(firma), texto.encode(cuerpo))) return null;
  let d;
  try { d = JSON.parse(new TextDecoder().decode(deBase64url(cuerpo))); } catch { return null; }
  return d.d === DESTINO && Number.isInteger(d.x) && d.x > ahora && d.x <= ahora + DURA && /^[a-f0-9]{32}$/.test(d.s) ? d.s : null;
}
