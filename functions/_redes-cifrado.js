/* Cifrado de lo que no puede quedar legible en D1: tokens, URI de subida y verificador PKCE.
 *
 *   hayClave(env)                                        → boolean
 *   cifrar(env, uso, {cliente, red, id}, objeto)         → 'v1.<iv>.<cifrado>' (base64url)
 *   descifrar(env, uso, {cliente, red, id}, texto)       → objeto
 *   ErrorCifrado.codigo: 'cifrado-no-configurado' (falta la clave; la fila sigue siendo buena)
 *                      | 'cifrado-invalido' (la fila no corresponde a estos datos o está dañada)
 *
 * AUTH_DB es la misma base que usa admiranext.com, así que el cifrado es la barrera si alguien la lee.
 * Uso, cliente, red e id van como datos autenticados: un token copiado a otra fila no se descifra.
 *
 * | uso          | id                  |
 * | credenciales | id de la conexión   |
 * | subida       | id de la publicación|
 * | verificador  | state_hash          |
 */
import {aBase64url, deBase64url} from './_redes-comun.js';

const VERSION = 'v1';
const USOS = new Set(['credenciales', 'subida', 'verificador']);

export class ErrorCifrado extends Error {
  constructor(codigo) {
    super(codigo);
    this.name = 'ErrorCifrado';
    this.codigo = codigo;
  }
}

// REDES_CLAVE_V1: 32 bytes en base64. Cualquier otra cosa cuenta como «sin clave», nunca como clave débil.
function bytesDeClave(env) {
  const texto = typeof env?.REDES_CLAVE_V1 === 'string' ? env.REDES_CLAVE_V1.trim() : '';
  if (!texto) return null;
  try {
    const bytes = deBase64url(texto);
    return bytes.length === 32 ? bytes : null;
  } catch {
    return null;
  }
}

export function hayClave(env) {
  return bytesDeClave(env) !== null;
}

async function clave(env, operacion) {
  const bytes = bytesDeClave(env);
  if (!bytes) throw new ErrorCifrado('cifrado-no-configurado');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, [operacion]);
}

function datosAutenticados(uso, {cliente, red, id} = {}) {
  // Un id vacío o ausente dejaría el cifrado sin atar a su fila. Es un fallo de programación: se ve.
  if (!USOS.has(uso)) throw new TypeError(`cifrado: uso desconocido «${uso}»`);
  for (const valor of [cliente, red, id]) {
    if (typeof valor !== 'string' || !valor) throw new TypeError('cifrado: faltan cliente, red o id');
  }
  return new TextEncoder().encode(JSON.stringify(['admira-redes', uso, VERSION, cliente, red, id]));
}

export async function cifrar(env, uso, fila, objeto) {
  const additionalData = datosAutenticados(uso, fila);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const claro = new TextEncoder().encode(JSON.stringify(objeto));
  const cifrado = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData}, await clave(env, 'encrypt'), claro);
  return `${VERSION}.${aBase64url(iv)}.${aBase64url(cifrado)}`;
}

export async function descifrar(env, uso, fila, texto) {
  const additionalData = datosAutenticados(uso, fila);
  const partes = String(texto || '').split('.');
  // Una versión posterior no está dañada: falta su clave. Quien llama no debe dar la fila por perdida.
  if (/^v\d+$/.test(partes[0]) && partes[0] !== VERSION) throw new ErrorCifrado('cifrado-no-configurado');
  const llave = await clave(env, 'decrypt');
  if (partes.length !== 3 || partes[0] !== VERSION) throw new ErrorCifrado('cifrado-invalido');
  try {
    const claro = await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: deBase64url(partes[1]), additionalData}, llave, deBase64url(partes[2]));
    return JSON.parse(new TextDecoder().decode(claro));
  } catch {
    throw new ErrorCifrado('cifrado-invalido');
  }
}
