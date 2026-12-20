/* Encargos de Creativito desde admira.studio/imagenes.
 *
 * El motor es el de Win95: el servicio /api/council/diseno de admira.live, que entrega el encargo a Walt Disney y guarda
 * el recibo. Aquí no hay otro motor ni otra clave. Esta ruta comprueba la sesión de admira.studio, mira si la cuenta
 * puede encargar y lo reenvía con un vale de un minuto (functions/_vale-creativito.js).
 *
 * La ruta y las respuestas son las mismas que en admira.live porque la mesa (creativito/) es una copia exacta. */
import {sessionInfo, SUPERUSUARIOS} from '../../_auth.js';
import {firmarVale} from '../../_vale-creativito.js';

const DESTINO = 'https://www.admira.live/api/council/diseno';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const CAMPOS = ['ok', 'id', 'encargo', 'estado', 'consejero', 'generacion', 'canal', 'runtime_confirmado', 'error', 'content'];
const json = (datos, status = 200) => Response.json(datos, {status, headers: {'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}});
const fallo = (status, error) => json({ok: false, error}, status);
// Al consultar, el encargo ya puede estar en manos de Disney: nunca se dice que no se envió ni que se repita.
const SIN_CONSULTA = 'No se ha podido consultar el encargo. Se conserva: pulsa Diseñar para volver a mirarlo.';

/* Encargar pone a trabajar a un consejero con un texto libre: solo el equipo de AdmiraNeXT. No encargan la sesión de
 * agente, los invitados y partners ni las cuentas encerradas en un cliente (la regla de clientesPermitidos en _auth.js:
 * llevan commercial:<cliente> y su tipo es también «team»). Sin caché, y si el directorio no se puede leer, lanza. */
async function puedeEncargar(sesion, env) {
  if (sesion.agent) return false;
  const email = String(sesion.email || '').trim().toLowerCase();
  if (SUPERUSUARIOS.includes(email)) return true;
  const u = await env.AUTH_DB.prepare('SELECT role, status, account_kind, expires_at FROM admiranext_users WHERE lower(email)=?').bind(email).first();
  if (!u || u.status !== 'active') return false;
  const caduca = Number(u.expires_at || 0);
  if (!Number.isFinite(caduca) || (caduca && caduca <= Date.now())) return false;
  if (u.role === 'admin') return true;
  if (u.account_kind && u.account_kind !== 'team') return false;
  const {results} = await env.AUTH_DB.prepare('SELECT project_key FROM admiranext_user_projects WHERE lower(user_email)=?').bind(email).all();
  const claves = results.map(fila => String(fila.project_key || ''));
  return claves.includes('*') || claves.includes('commercial-projects') || !claves.some(clave => clave.startsWith('commercial:'));
}

export async function onRequest({request, env, fetchImpl = fetch}) {
  const metodo = request.method;
  if (metodo !== 'GET' && metodo !== 'POST') return fallo(405, 'Método no admitido.');
  const url = new URL(request.url), origen = request.headers.get('Origin');
  if (origen && origen !== url.origin) return fallo(403, 'Usa Creativito desde admira.studio.');
  const sesion = await sessionInfo(request, env);
  if (!sesion) return fallo(401, metodo === 'GET'
    ? 'Tu sesión de admira.studio ha caducado. El encargo sigue en Disney: entra de nuevo en otra pestaña y pulsa Diseñar aquí, sin recargar.'
    : 'Tu sesión de admira.studio ha caducado. Vuelve a entrar y repite el encargo.');
  try {
    if (!await puedeEncargar(sesion, env)) return fallo(403, 'Tu cuenta no puede encargar diseños a Walt Disney. Los dibujos de ejemplo, como «Dibuja el logo de Nike», sí funcionan.');
  } catch { return metodo === 'GET' ? fallo(502, SIN_CONSULTA) : fallo(403, 'No se ha podido comprobar tu cuenta. No se ha enviado nada: vuelve a intentarlo.'); }

  let destino = DESTINO, cuerpo;
  if (metodo === 'POST') {
    const texto = await request.text();
    if (texto.length > 2500) return fallo(413, 'El encargo es demasiado largo.');
    let d;
    try { d = JSON.parse(texto); } catch { return fallo(400, 'Encargo no válido.'); }
    const encargo = typeof d?.encargo === 'string' ? d.encargo.trim() : '';
    if (!UUID.test(d?.id || '') || !encargo || encargo.length > 800) return fallo(400, 'Escribe un encargo de hasta 800 caracteres.');
    cuerpo = JSON.stringify({id: d.id, encargo});
  } else {
    const id = url.searchParams.get('id') || '';
    if (!UUID.test(id)) return fallo(400, 'Identificador de encargo no válido.');
    destino += '?id=' + id;
  }

  try {
    const r = await fetchImpl(destino, {
      method: metodo, redirect: 'manual', signal: AbortSignal.timeout(45_000),
      headers: {accept: 'application/json', 'x-studio-vale': await firmarVale(env, sesion.email), ...(cuerpo ? {'content-type': 'application/json'} : {})},
      ...(cuerpo ? {body: cuerpo} : {}),
    });
    // Rechazo claro: no se ha entregado nada. Con 403 la mesa olvida el recibo y se puede repetir.
    if (r.status === 401 || r.status === 403) return metodo === 'GET' ? fallo(502, SIN_CONSULTA) : fallo(403, 'admira.live no ha aceptado encargos desde admira.studio. No se ha enviado nada.');
    const texto = await r.text();
    const d = texto.length <= 250_000 && JSON.parse(texto);
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('respuesta no válida');
    // Solo un rechazo EXPLÍCITO de admira.live antes del envío (code «sin_entrega») se convierte en 403
    // para que la mesa olvide el recibo y deje repetir. Un 502/503 sin ese código puede ser de
    // infraestructura y ambiguo: se conserva el estado y nunca se reenvía (revisión Trinity #8322).
    const estado = metodo === 'POST' && r.status >= 500 && d.code === 'sin_entrega' ? 403 : r.status;
    return json(Object.fromEntries(CAMPOS.filter(campo => Object.hasOwn(d, campo)).map(campo => [campo, d[campo]])), estado);
  } catch {
    return fallo(502, metodo === 'POST'
      ? 'No se ha podido confirmar la entrega a Disney. No se reenviará solo, para no duplicar el encargo.'
      : SIN_CONSULTA);
  }
}
