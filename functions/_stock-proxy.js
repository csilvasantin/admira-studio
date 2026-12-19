/* Piezas comunes de los reenvíos de Admira Studio al Stock (api.admira.store):
 * /stock-publish (stock-publish.js) y la subida por partes /stock-upload/* (stock-upload/[accion].js).
 * El guion bajo inicial hace que Pages no lo publique como ruta (igual que _auth.js).
 */
import {sessionInfo, createApiToken} from './_auth.js';

export const STOCK_API = 'https://api.admira.store';
// Quién publica por aquí: exportaciones del Adaptador, importaciones por URL (su caja 2 y la del
// Stock de admira.studio: yt-dlp o mp4 directo) y ficheros locales del Stock de admira.studio (9-oct-2026).
export const MOTORES = ['adaptador', 'yt-dlp', 'import', 'local'];
export const TIPOS = ['video', 'audio', 'image'];
// Fichero ya subido por partes y esperando en uploads/ del Stock: la misma forma que acepta el
// Worker (stagingKeyOk). La extensión la pone el Worker según el mime (.mp4, .webm, .mp3, .png…).
export const STAGED_KEY = /^uploads\/[a-z0-9-]{6,64}\.[a-z0-9]{1,8}$/;

// Tipo y mime coherentes: video/* para video, audio/* para audio, image/* para image. Un fichero
// local sin tipo conocido llega como application/octet-stream y se admite igual (el Worker lo guarda .bin).
export function tipoMimeOk(type, mime) {
  if (!TIPOS.includes(type) || typeof mime !== 'string') return false;
  if (mime === 'application/octet-stream') return true;
  return /^[a-z]+\/[a-z0-9.+-]{1,60}$/.test(mime) && mime.startsWith(type + '/');
}

// Base del Stock. STOCK_API_BASE (variable del proyecto Pages) existe solo para probar en local
// contra un `wrangler dev` del Worker; en producción no se define y se usa api.admira.store.
export function stockBase(env) {
  const v = env && typeof env.STOCK_API_BASE === 'string' ? env.STOCK_API_BASE.trim() : '';
  return /^https?:\/\/[^/?#\s]+$/.test(v) ? v : STOCK_API;
}

// Cabeceras de todas las llamadas al Stock.
export function cabeceras(extra = {}) {
  return {
    // Sin UA de navegador, Cloudflare responde 403 1010 (ver scripts/stock-subir.py).
    'User-Agent': 'Mozilla/5.0 (compatible; PixeriaAdaptador/1.0)',
    Origin: 'https://www.admira.studio',
    Referer: 'https://www.admira.studio/adaptaciones/',
    ...extra,
  };
}

// Con qué se identifica ante el Stock quien sube: el token de su sesión. Sin sesión no se manda nada y decide el
// Stock. Es la misma firma que da /auth/api-token al navegador; ver docs/stock-identidad.md.
export async function credencial(request, env) {
  const session = await sessionInfo(request, env);
  return session ? {Authorization: 'Bearer ' + (await createApiToken(env, session.email)).token} : {};
}

export function error(status, message, extra = null) {
  return new Response(JSON.stringify({ok: false, error: message, ...(extra || {})}), {status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}});
}

// La respuesta del Stock tal cual (estado y JSON), sin caché.
export async function respuesta(r) {
  const text = await r.text();
  return new Response(text, {status: r.status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}});
}

// El trozo sigue siendo un stream, con su longitud garantizada aguas arriba. FixedLengthStream
// (runtime de Workers) asegura el Content-Length —R2 rechaza un trozo de longitud desconocida— y
// corta si llegan más o menos bytes de los anunciados. Fuera de Workers (tests) va tal cual.
export function conLongitud(body, length) {
  if (typeof FixedLengthStream !== 'function') return body;
  const fijo = new FixedLengthStream(length);
  body.pipeTo(fijo.writable).catch(() => {});
  return fijo.readable;
}
