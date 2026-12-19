// Envíos al Stock (api.admira.store) con el token de la sesión. Lo usan las páginas que escriben allí sin pasar
// por el propio dominio; por /stock-publish y /stock-upload/* basta la cookie. Ver docs/stock-identidad.md.
let token = '', vence = 0;

export async function tokenDeSesion(pedir = fetch, ahora = Date.now() / 1000) {
  if (token && vence > ahora + 60) return token;
  token = ''; vence = 0;
  try {
    const r = await pedir('/auth/api-token', {credentials: 'include', cache: 'no-store', headers: {Accept: 'application/json'}});
    const d = r.ok ? await r.json() : {};
    if (d.token) { token = d.token; vence = Number(d.exp) || 0; }
  } catch { /* sin token decide el Stock */ }
  return token;
}

export async function stockFetch(url, init = {}, pedir = fetch) {
  const enviar = async () => {
    const t = await tokenDeSesion(pedir), headers = new Headers(init.headers || {});
    if (t) headers.set('Authorization', 'Bearer ' + t);
    return pedir(url, {...init, headers});
  };
  const r = await enviar();
  if (r.status !== 401 || !token) return r;
  token = ''; vence = 0;   // caducó o se renovó la firma: uno nuevo, una sola vez
  return enviar();
}

export function _olvidarToken() { token = ''; vence = 0; }   // solo para las pruebas
