/* Piezas comunes del exportador a redes: errores, salidas a internet, lectura del Stock y huellas.
 *
 *   ErrorRed(codigo, clase, detalle)          error con código estable para la ventana
 *   pedir(f, url, init, {hosts, admitir})     → Response. ÚNICA salida permitida hacia las redes
 *   leerRango(f, {url, bytes}, desde, hasta, {signal}) → {cuerpo, longitud}. `hasta` es INCLUSIVE, como en HTTP
 *   medirPieza(f, url)                        → {bytes, mime}
 *   validarUrlPieza(url)                      → URL (o lanza): solo ficheros del Stock
 *   leerJSON(respuesta)                       → objeto, o {} si no lo es
 *   TROZO_YOUTUBE                             tamaño de los trozos que se envían a YouTube
 *   sha256(texto) · hashId(...partes) · aleatorio(nBytes) · aBase64url · deBase64url · correo
 *
 * El guion bajo inicial hace que Pages no publique este fichero como ruta.
 */
import {conLongitud} from './_stock-proxy.js';

/* Lo usan el proveedor, para subir, y _redes.js, para saber si el trozo que falta es el último: el que crea el
 * vídeo. YouTube exige múltiplos de 256 KB, salvo en ese último. */
export const TROZO_YOUTUBE = 16 * 1024 * 1024;

/* Qué hacer con cada fallo. Lo decide el proveedor al lanzar; `anotarError` de _redes.js lo traduce a D1.
 *   reintentar  pasajero: la publicación sigue en curso
 *   limite      429 o cuota: sigue en curso y espera una hora
 *   reabrir     la URL de subida ya no vale: se empieza otra subida
 *   reconectar  la autorización del cliente ya no sirve
 *   fallo       definitivo: no se ha publicado nada
 *   dudoso      no se sabe si se publicó: nunca se repite solo, se pregunta a la persona */
const CLASES = new Set(['reintentar', 'limite', 'reconectar', 'fallo', 'dudoso', 'reabrir']);

export class ErrorRed extends Error {
  // `detalle` es para el registro interno. No debe llevar tokens, URI de subida ni respuestas enteras.
  constructor(codigo, clase, detalle = '') {
    super(codigo);
    if (!CLASES.has(clase)) throw new TypeError(`ErrorRed: clase desconocida «${clase}»`);
    this.name = 'ErrorRed';
    this.codigo = codigo;
    this.clase = clase;
    this.detalle = detalle;
  }
}

/* Salida única a internet. `hosts` es la lista cerrada de nombres exactos: las direcciones que nos dan
 * Google y LinkedIn (Location, uploadUrl) pasan también por aquí, así un valor inesperado nunca
 * recibe un token. Las redirecciones no se siguen: `fetch` reenviaría el cuerpo, y en algunos
 * casos las cabeceras, a un sitio que no hemos comprobado. `admitir` lista los 3xx esperados
 * (solo el 308 de la subida reanudable de YouTube).
 *
 * Toda salida tiene plazo: una que se queda colgada ocupa el turno de la publicación (120 s) y nadie se
 * entera. El que se pone aquí es para peticiones cortas; quien mueve un trozo de vídeo pasa su `signal`. La
 * señal sigue valiendo mientras se lee la respuesta, así que cubre también un cuerpo que deja de llegar. */
const PLAZO_MS = 20_000;

export async function pedir(f, url, init = {}, {hosts, admitir = []} = {}) {
  let destino;
  try { destino = new URL(url); } catch { throw new ErrorRed('destino-no-admitido', 'fallo', 'dirección no válida'); }
  const admitido = destino.protocol === 'https:' && !destino.port && !destino.username && !destino.password
    && Array.isArray(hosts) && hosts.includes(destino.hostname);
  if (!admitido) throw new ErrorRed('destino-no-admitido', 'fallo', destino.hostname);

  let respuesta;
  try {
    respuesta = await f(destino.href, {...init, signal: init.signal ?? AbortSignal.timeout(PLAZO_MS), redirect: 'manual'});
  } catch {
    // El mensaje original puede contener la dirección completa (con la URI de subida): solo el host.
    throw new ErrorRed('red', 'reintentar', destino.hostname);
  }
  const redirige = respuesta.type === 'opaqueredirect' || (respuesta.status >= 300 && respuesta.status < 400);
  if (redirige && !admitir.includes(respuesta.status)) {
    await descartar(respuesta);
    throw new ErrorRed('redireccion-inesperada', 'fallo', `${destino.hostname} ${respuesta.status}`);
  }
  return respuesta;
}

// ---------------------------------------------------------------------------------------------
// Stock

const HOST_STOCK = 'stock.admira.store';

/* Una pieza es siempre https://stock.admira.store/stock/<id>/<fichero>, sin usuario ni puerto. La única consulta
 * admitida es el «?v=<cifras>» que pone el Stock: cambia cuando se reemplaza el fichero, y sin él la caché de
 * Cloudflare puede servir el anterior hasta un año. */
export function validarUrlPieza(url) {
  let u;
  try { u = new URL(url); } catch { throw new ErrorRed('pieza-no-admitida', 'fallo'); }
  const valida = u.origin === `https://${HOST_STOCK}` && !u.username && !u.password && /^(\?v=\d{1,20})?$/.test(u.search) && !u.hash
    && /^\/stock\/[^/]+\/[^/]+$/.test(u.pathname);
  if (!valida) throw new ErrorRed('pieza-no-admitida', 'fallo');
  return u;
}

async function pedirRango(f, url, desde, hasta, signal) {
  return pedir(f, validarUrlPieza(url).href, {
    signal,
    headers: {
      Range: `bytes=${desde}-${hasta}`,
      // Comprimido, el rango ya no correspondería a los bytes del fichero.
      'Accept-Encoding': 'identity',
      // Sin UA de navegador, Cloudflare puede responder 403 1010 (igual que en _stock-proxy.js).
      'User-Agent': 'Mozilla/5.0 (compatible; AdmiraStudioRedes/1.0)',
    },
  }, {hosts: [HOST_STOCK]});
}

function leerContentRange(respuesta) {
  const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(respuesta.headers.get('content-range') || '');
  return m ? {desde: Number(m[1]), hasta: Number(m[2]), total: Number(m[3])} : null;
}

/* Un trozo de la pieza como stream, sin cargarlo en memoria. `desde` y `hasta` son inclusivos
 * (los primeros 10 bytes son 0 y 9). Un rango fuera del fichero es un error de quien llama: no se
 * recorta, para que un descuadre se vea y no acabe en un vídeo roto.
 * El stream se lee mientras se envía a la red: `signal` tiene que dar tiempo a las dos cosas. */
export async function leerRango(f, pieza, desde, hasta, {signal} = {}) {
  const enteros = [desde, hasta, pieza?.bytes].every(Number.isSafeInteger);
  if (!enteros || desde < 0 || hasta < desde || hasta >= pieza.bytes) {
    throw new ErrorRed('rango-no-valido', 'fallo', `${desde}-${hasta}/${pieza?.bytes}`);
  }
  const longitud = hasta - desde + 1;
  const r = await pedirRango(f, pieza.url, desde, hasta, signal);
  const rango = leerContentRange(r);

  let error = null;
  if (r.status === 404 || r.status === 410 || r.status === 416) error = new ErrorRed('pieza-cambiada', 'fallo', `stock ${r.status}`);
  else if (r.status !== 206 || !r.body || !rango) error = new ErrorRed('stock-no-disponible', 'reintentar', `stock ${r.status}`);
  // Otro tamaño es otro fichero: seguir mezclaría trozos de dos vídeos.
  else if (rango.total !== pieza.bytes) error = new ErrorRed('pieza-cambiada', 'fallo', 'otro tamaño');
  else if (rango.desde !== desde || rango.hasta !== hasta) error = new ErrorRed('stock-no-disponible', 'reintentar', 'otro rango');
  else {
    const anunciada = r.headers.get('content-length');
    if (anunciada !== null && Number(anunciada) !== longitud) error = new ErrorRed('stock-no-disponible', 'reintentar', 'otra longitud');
  }
  if (error) {
    await descartar(r);
    throw error;
  }
  return {cuerpo: conLongitud(r.body, longitud), longitud};
}

// Tamaño y tipo reales, pidiendo un solo byte. No se confía en los del índice del Stock.
export async function medirPieza(f, url) {
  const r = await pedirRango(f, url, 0, 0);
  const rango = leerContentRange(r);
  const mime = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  await descartar(r);
  if (r.status === 404 || r.status === 410) throw new ErrorRed('pieza-no-existe', 'fallo');
  if (r.status === 416) throw new ErrorRed('formato-no-admitido', 'fallo', 'fichero vacío');
  if (r.status !== 206 || !rango || !Number.isSafeInteger(rango.total) || rango.total <= 0) {
    throw new ErrorRed('stock-no-disponible', 'reintentar', `stock ${r.status}`);
  }
  return {bytes: rango.total, mime};
}

// Un cuerpo sin leer mantiene abierta la conexión; Workers solo permite seis a la vez.
async function descartar(respuesta) {
  try { await respuesta.body?.cancel(); } catch { /* ya estaba cerrado: no hay nada que liberar */ }
}

// ---------------------------------------------------------------------------------------------
// Respuestas JSON

const JSON_MAX = 256 * 1024;

/* El JSON de una respuesta, o {} si no es un objeto, no se entiende o pasa de 256 KB. No lanza
 * nunca: quien llama ya decide por el código HTTP y por los campos que necesita. */
export async function leerJSON(respuesta) {
  try {
    if (!respuesta.body) return {};
    if (Number(respuesta.headers.get('content-length')) > JSON_MAX) {
      await descartar(respuesta);
      return {};
    }
    const lector = respuesta.body.getReader();
    const decodificador = new TextDecoder();
    let texto = '', leidos = 0;
    for (;;) {
      const {done, value} = await lector.read();
      if (done) break;
      leidos += value.byteLength;
      if (leidos > JSON_MAX) {
        await lector.cancel();
        return {};
      }
      texto += decodificador.decode(value, {stream: true});
    }
    const valor = JSON.parse(texto + decodificador.decode());
    return valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------------------------
// Huellas y utilidades

export function aBase64url(bytes) {
  let binario = '';
  for (const b of new Uint8Array(bytes)) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Acepta base64 y base64url. Lanza si el texto no lo es.
export function deBase64url(texto) {
  const binario = atob(String(texto).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binario, c => c.charCodeAt(0));
}

export async function sha256(texto) {
  return aBase64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(texto))));
}

// Id determinista. Va como JSON para que ('a','bc') y ('ab','c') no den la misma huella.
export async function hashId(...partes) {
  return (await sha256(JSON.stringify(partes))).slice(0, 32);
}

export function aleatorio(nBytes) {
  return aBase64url(crypto.getRandomValues(new Uint8Array(nBytes)));
}

// El email tal como se compara y se guarda en todas las tablas. '' si no lo es (misma regla que _auth.js).
export function correo(valor) {
  const email = String(valor || '').trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}
