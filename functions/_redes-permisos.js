/* Quién puede conectar cuentas y publicar en nombre de un cliente. Todo falla cerrado.
 *
 *   clientesPublicables(session, env)        → null (todos) | ['starbucks', …] | [] (ninguno)
 *   puedeGestionar(session, env, cliente)    → boolean
 *   emailPuedeGestionar(email, env, cliente) → boolean · la misma regla para quien conectó la cuenta, que no está
 *                                              delante: se mira además que no esté suspendida en Admira Studio
 *   clienteMapeado(cliente)                  → boolean · está en data/clientes-mapeo.json (si no: 422 cliente-sin-mapear)
 *   pilotoAdmite(env, red, cliente)          → boolean · interruptor REDES_PILOTO (si no: 503 piloto-cerrado)
 *
 * Las tres primeras LANZAN si el directorio no se puede leer: la ruta responde 503, nunca «sin permiso».
 * No se usan dos funciones parecidas de _auth.js: `clientesPermitidos` es para ver el Stock y ante la
 * duda deja pasar, y `esSuperusuario` incluye la sesión de agente, que comparte toda la flota.
 * Sin caché: un permiso retirado deja de valer en la petición siguiente.
 */
import {SUPERUSUARIOS} from './_auth.js';
import {correo} from './_redes-comun.js';
import MAPEO from '../data/clientes-mapeo.json' with {type: 'json'};

const ID_CLIENTE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const PREFIJO = 'commercial:';

export async function clientesPublicables(session, env) {
  if (!session || session.agent) return [];
  const email = correo(session.email);
  if (!email) return [];
  if (!env?.AUTH_DB) throw new Error('permisos-no-disponibles');
  if (SUPERUSUARIOS.includes(email)) return null;

  const usuario = await env.AUTH_DB.prepare(
    'SELECT role, status, expires_at FROM admiranext_users WHERE lower(email)=?').bind(email).first();
  if (!usuario || usuario.status !== 'active' || caducado(usuario.expires_at)) return [];
  if (usuario.role === 'admin') return null;
  if (usuario.role !== 'editor') return [];

  // Solo la clave exacta del cliente. «*» y «commercial-projects» sirven para ver y distribuir, pero
  // no dan derecho a publicar en las cuentas de todos los clientes.
  const filas = await env.AUTH_DB.prepare(
    'SELECT project_key FROM admiranext_user_projects WHERE lower(user_email)=?').bind(email).all();
  const ids = filas.results
    .map(fila => String(fila.project_key || ''))
    .filter(clave => clave.startsWith(PREFIJO))
    .map(clave => clave.slice(PREFIJO.length))
    .filter(id => ID_CLIENTE.test(id));
  return [...new Set(ids)];
}

// Sin fecha (NULL o 0) no caduca. Una fecha que no se entiende cuenta como caducada.
function caducado(valor) {
  if (valor === null || valor === undefined || valor === '') return false;
  const ms = Number(valor);
  return !Number.isFinite(ms) || (ms !== 0 && ms <= Date.now());
}

// Sin reglas en el mapeo no se puede saber qué piezas son del cliente, así que tampoco publicar por él.
export function clienteMapeado(cliente) {
  return typeof cliente === 'string' && ID_CLIENTE.test(cliente) && Object.hasOwn(MAPEO.clientes, cliente);
}

export async function puedeGestionar(session, env, cliente) {
  if (!clienteMapeado(cliente)) return false;
  const permitidos = await clientesPublicables(session, env);
  return permitidos === null || permitidos.includes(cliente);
}

/* A quien hace la petición ya le ha mirado la sesión si está suspendido en Admira Studio; a quien conectó la cuenta,
 * no. La lista de acceso (casilla «pixeria» de /usuarios) no se consulta: es otro servicio, y si no respondiera
 * obligaría a reconectar cuentas que están bien. Quitar solo esa casilla no retira las cuentas que la persona
 * conectó: hay que quitarle también el rol o el proyecto, o desconectarlas. */
export async function emailPuedeGestionar(email, env, cliente) {
  if (!await puedeGestionar({email, agent: false}, env, cliente)) return false;
  const usuario = await env.AUTH_DB.prepare('SELECT status FROM pixeria_users WHERE email=?').bind(correo(email)).first();
  return usuario?.status !== 'suspended';
}

/* REDES_PILOTO = {"youtube":["starbucks"],"linkedin":["*"]}. Sin variable, con JSON roto o sin la red,
 * la red está cerrada para todos, superusuarios incluidos: sirve también como corte de emergencia. */
export function pilotoAdmite(env, red, cliente) {
  if (typeof env?.REDES_PILOTO !== 'string' || typeof red !== 'string' || !ID_CLIENTE.test(String(cliente || ''))) return false;
  let piloto;
  try { piloto = JSON.parse(env.REDES_PILOTO); } catch { return false; }
  if (!piloto || typeof piloto !== 'object' || !Object.hasOwn(piloto, red)) return false;
  const admitidos = piloto[red];
  return Array.isArray(admitidos) && (admitidos.includes('*') || admitidos.includes(cliente));
}
