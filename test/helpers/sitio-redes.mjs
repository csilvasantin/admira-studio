/* admira.studio en pequeño para probar el exportador entero: middleware, sesión con cookie firmada, rutas, proveedores
 * de verdad, D1 sobre SQLite y los ficheros del repositorio. Lo único simulado es lo de fuera (redes-simuladas.mjs).
 *
 *   const sitio = await crearSitio(t, {redes, usuarios, origen?, env?});
 *   sitio.atender(request)        → Response
 *   await sitio.cookie(email)     → «nombre=valor» de una sesión abierta
 *   sitio.env · sitio.db · sitio.pendientes (lo que se dejó en waitUntil)
 */
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {crearD1, crearDirectorio} from './d1-sqlite.mjs';
import {onRequest as middleware} from '../../functions/_middleware.js';
import {onRequest as rutas} from '../../functions/api/redes/[[ruta]].js';
import {handleAuth} from '../../functions/_auth.js';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const TIPOS = {'.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.ico': 'image/x-icon', '.json': 'application/json'};

async function estatico(request) {
  let ruta = decodeURIComponent(new URL(request.url).pathname);
  if (ruta.endsWith('/')) ruta += 'index.html';
  const fichero = path.join(RAIZ, ruta);
  if (!fichero.startsWith(RAIZ)) return new Response(null, {status: 403});
  try {
    return new Response(await readFile(fichero), {headers: {'content-type': TIPOS[path.extname(fichero)] || 'application/octet-stream'}});
  } catch {
    return new Response('no está', {status: 404});
  }
}

export async function crearSitio(t, {redes, usuarios, origen = 'https://admira.studio', env: extra = {}}) {
  const db = crearDirectorio(crearD1(), usuarios), pendientes = [];
  // Claves inventadas en cada ejecución: no hay ninguna escrita en el repositorio.
  const env = {AUTH_DB: db, PIXERIA_SIGNING_KEY: randomBytes(32).toString('base64url'), REDES_CLAVE_V1: randomBytes(32).toString('base64'),
    REDES_PILOTO: JSON.stringify({youtube: ['*'], linkedin: ['*']}), ...redes.env, ...extra};
  for (const clave of ['PIXERIA_SIGNING_KEY', 'REDES_CLAVE_V1']) redes.secretos.add(env[clave]);

  // La sesión consulta la lista de acceso con el fetch global. Cualquier otra salida por ahí es un fallo.
  t.mock.method(globalThis, 'fetch', async url => {
    if (!/whitelist/i.test(String(url))) throw new Error(`salida no prevista por el fetch global: ${new URL(url).hostname}`);
    return Response.json({emails: usuarios.map(u => u.email)});
  });
  // Solo existe en Workers. Aquí basta con que las demás páginas pasen tal cual: /publicar/ no lo usa.
  globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };
  await handleAuth(new Request(origen + '/auth/login'), env);  // crea las tablas de acceso
  for (const {email} of usuarios) db.sqlite.prepare("INSERT INTO pixeria_users VALUES(?,?,'active',1,1,1,1)").run(email, 'sub-' + email);

  async function cookie(email, sid = randomBytes(12).toString('base64url')) {
    const ahora = Math.floor(Date.now() / 1000);
    const datos = {v: 1, aud: 'admira.studio', email, sub: 'sub-' + email, sv: 1, iat: ahora, exp: ahora + 3600, sid};
    const carga = Buffer.from(JSON.stringify(datos)).toString('base64url');
    const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.PIXERIA_SIGNING_KEY), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
    const firma = Buffer.from(await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode('px:' + carga))).toString('base64url');
    redes.secretos.add(sid);
    return `__Host-pixeria_session=${carga}.${firma}`;
  }

  const atender = request => {
    const waitUntil = p => pendientes.push(p);
    const next = () => (new URL(request.url).pathname.startsWith('/api/redes/')
      ? rutas({request, env, params: {}, waitUntil, data: {fetchImpl: redes.f}}) : estatico(request));
    return middleware({request, env, waitUntil, next, data: {}});
  };
  return {env, db, pendientes, atender, cookie, origen};
}
