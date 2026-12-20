// admira.live pregunta aquí si un vale de Creativito es nuestro (functions/_vale-creativito.js). No necesita sesión:
// solo responde a quien ya tiene el vale, y lo único que devuelve es una huella de la persona.
import {leerVale} from '../../_vale-creativito.js';

const json = (datos, status) => Response.json(datos, {status, headers: {'cache-control': 'no-store', 'x-content-type-options': 'nosniff'}});

export async function onRequest({request, env}) {
  if (request.method !== 'POST') return json({ok: false}, 405);
  const cuerpo = await request.text();
  let vale = '';
  if (cuerpo.length <= 2000) try { vale = JSON.parse(cuerpo)?.vale; } catch { /* no es JSON: vale vacío */ }
  try {
    const sujeto = await leerVale(env, vale);
    return sujeto ? json({ok: true, sujeto}, 200) : json({ok: false}, 401);
  } catch { return json({ok: false}, 503); }
}
