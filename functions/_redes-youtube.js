/* Proveedor YouTube del exportador a redes: OAuth de cada cliente, identidad del canal y subida.
 * No toca D1 ni cifra: recibe y devuelve datos en claro; las rutas los guardan con _redes.js.
 * Nada que ver con _youtube.js, que sube al canal de Admira con otros secretos y otro proyecto.
 *
 * `avanzar` hace UN paso por llamada:
 *   abrir     POST de videos.insert reanudable. Abrir una sesión no crea ningún vídeo.
 *   subir     pregunta a YouTube por dónde va y envía como mucho 16 MiB leídos del Stock.
 *   procesar  el vídeo YA está en el canal: se consulta hasta saber si YouTube lo acepta.
 *
 * CÓDIGOS DE ERROR que pueden llegar a la ventana, además de los de _redes-comun.js
 *   Conectar: red-no-configurada · autorizacion-rechazada · permisos-incompletos · sin-renovacion
 *     sin-canal · cuenta-no-identificada
 *   Cuenta: conexion-caducada · canal-suspendido · canal-no-autorizado · limite-canal · cuota-youtube
 *   Envío: campos · titulo-no-admitido · texto-no-admitido · privacidad-no-admitida · tamano-no-admitido
 *     rechazado-por-youtube · youtube-no-disponible · respuesta-inesperada · subida-caducada
 *     resultado-desconocido · fase-desconocida
 *   Procesado: procesado-fallido · video-rechazado · video-duplicado · video-largo · video-borrado
 *     video-rechazado-derechos · video-rechazado-normas
 * De `validar`: obligatorio · no-valido · demasiado-largo · caracteres-no-admitidos · formato-no-admitido
 *   tamano-no-admitido
 *
 * Nombres de campo comprobados el 19-dic-2026 en developers.google.com/youtube/v3/docs/videos, en
 * /docs/errors, en /guides/using_resumable_upload_protocol y en el discovery de la API v3.
 */
import {ErrorRed, TROZO_YOUTUBE as TROZO, deBase64url, leerJSON, leerRango, pedir} from './_redes-comun.js';

const ID_CLIENTE = 'REDES_YOUTUBE_CLIENT_ID', SECRETO_CLIENTE = 'REDES_YOUTUBE_CLIENT_SECRET';
const SECRETOS = [ID_CLIENTE, SECRETO_CLIENTE];

const PERMISO_SUBIR = 'https://www.googleapis.com/auth/youtube.upload';
// Sin este no se puede saber a qué canal se publica ni si YouTube ha aceptado el vídeo.
const PERMISO_LEER = 'https://www.googleapis.com/auth/youtube.readonly';
// `openid` da el identificador de la cuenta de Google: hace falta para no revocar a otros clientes.
const PERMISOS = ['openid', PERMISO_SUBIR, PERMISO_LEER];

const URL_AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth';
const URL_TOKEN = 'https://oauth2.googleapis.com/token';
const URL_REVOCAR = 'https://oauth2.googleapis.com/revoke';
const URL_API = 'https://www.googleapis.com/youtube/v3';
const URL_SUBIDA = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
const HOSTS_OAUTH = ['oauth2.googleapis.com'];
const HOSTS_API = ['www.googleapis.com'];
// La referencia nueva de videos.insert usa youtube.googleapis.com: `Location` puede venir con cualquiera de los dos.
const HOSTS_SUBIDA = ['www.googleapis.com', 'youtube.googleapis.com'];
const RUTA_SUBIDA = /^\/(resumable\/)?upload\/youtube\/v3\/videos$/;

/* Plazo para leer un trozo del Stock y enviarlo, las dos cosas a la vez. Con los 20 s de la pregunta previa caben en
 * los 120 del turno. Si vence no se pierde nada: el paso siguiente pregunta a YouTube por dónde va. */
const ESPERA_TROZO_MS = 85_000;
const PRIVACIDADES = ['private', 'unlisted', 'public'];
const MIMES = ['video/mp4', 'video/webm', 'video/quicktime'];
const TITULO_MAX = 100;
// La referencia dice 5.000 caracteres y la guía de funcionalidad mínima, 5.000 bytes. Manda lo más estricto.
const TEXTO_MAX_BYTES = 5000;

const SEGUNDO = 1000, HORA = 3600 * SEGUNDO;
// Espera antes de cada consulta de `procesar`. La última se repite hasta llegar a la hora.
const ESPERAS_PROCESAR = [15 * SEGUNDO, 30 * SEGUNDO, 60 * SEGUNDO, 120 * SEGUNDO];
const PROCESAR_MAX_MS = HORA;
const ESPERA_SIN_AVANCE_MS = 5 * SEGUNDO;
const RETRY_AFTER_MAX_MS = 10 * 60 * SEGUNDO;

// ---------------------------------------------------------------------------------------------
// Errores de la API

// Por `reason`, que es lo estable. Si no está aquí, decide el código HTTP.
const ERRORES = {
  // El cupo es de todo el proyecto: la publicación espera, no falla.
  quotaExceeded: ['cuota-youtube', 'limite'],
  dailyLimitExceeded: ['cuota-youtube', 'limite'],
  rateLimitExceeded: ['cuota-youtube', 'limite'],
  userRateLimitExceeded: ['cuota-youtube', 'limite'],
  userRequestsExceedRateLimit: ['cuota-youtube', 'limite'],
  // Este es el límite diario DEL CANAL. La sesión queda cerrada con este error, así que esperar no la salva.
  uploadLimitExceeded: ['limite-canal', 'fallo'],

  insufficientPermissions: ['permisos-incompletos', 'reconectar'],
  ACCESS_TOKEN_SCOPE_INSUFFICIENT: ['permisos-incompletos', 'reconectar'],
  authError: ['conexion-caducada', 'reconectar'],
  expired: ['conexion-caducada', 'reconectar'],
  authorizationRequired: ['conexion-caducada', 'reconectar'],

  youtubeSignupRequired: ['sin-canal', 'fallo'], // llega con 401, pero reconectar no crearía el canal
  authenticatedUserNotChannel: ['sin-canal', 'fallo'],
  authenticatedUserAccountClosed: ['sin-canal', 'fallo'],
  channelNotFound: ['sin-canal', 'fallo'],
  channelClosed: ['sin-canal', 'fallo'],
  channelSuspended: ['canal-suspendido', 'fallo'],
  authenticatedUserAccountSuspended: ['canal-suspendido', 'fallo'],
  // También cuando YouTube ha pausado las subidas del canal por seguridad.
  forbidden: ['canal-no-autorizado', 'fallo'],
  unsupportedSupervisedAccount: ['canal-no-autorizado', 'fallo'],

  accessNotConfigured: ['red-no-configurada', 'fallo'], // YouTube Data API sin activar en el proyecto
  SERVICE_DISABLED: ['red-no-configurada', 'fallo'],
  forbiddenPrivacySetting: ['privacidad-no-admitida', 'fallo'],
  invalidTitle: ['titulo-no-admitido', 'fallo'],
  invalidDescription: ['texto-no-admitido', 'fallo'],
  uploadTooLarge: ['tamano-no-admitido', 'fallo'],
};

// Convierte una respuesta con error en ErrorRed. Del cuerpo solo se guarda `reason`, nunca el texto.
async function errorDeApi(respuesta) {
  const {error} = await leerJSON(respuesta);
  const razones = [...lista(error?.errors), ...lista(error?.details)].map(e => e?.reason).filter(r => typeof r === 'string');
  const conocida = razones.find(r => Object.hasOwn(ERRORES, r));
  const detalle = `youtube ${respuesta.status} ${corto(conocida || razones[0])}`.trim();
  if (conocida) return new ErrorRed(...ERRORES[conocida], detalle);
  const {status} = respuesta;
  if (status === 429) return new ErrorRed('cuota-youtube', 'limite', detalle);
  if (status === 401) return new ErrorRed('conexion-caducada', 'reconectar', detalle);
  if (status === 408 || status === 409 || status >= 500) return new ErrorRed('youtube-no-disponible', 'reintentar', detalle);
  return new ErrorRed('rechazado-por-youtube', 'fallo', detalle);
}

// Un código ajeno, sin nada que no sea de un código: es lo único de la respuesta que va al detalle.
const corto = valor => (typeof valor === 'string' ? valor.replace(/[^\w]/g, '').slice(0, 60) : '');
const lista = valor => (Array.isArray(valor) ? valor : []);
const portador = credenciales => ({Authorization: `Bearer ${credenciales.access}`});

// Un cuerpo sin leer mantiene abierta la conexión; Workers solo permite seis a la vez.
async function soltar(respuesta) {
  try { await respuesta.body?.cancel(); } catch { /* ya estaba cerrado */ }
}

// ---------------------------------------------------------------------------------------------
// OAuth

function configurado(env) {
  return SECRETOS.every(k => typeof env?.[k] === 'string' && env[k].trim() !== '');
}

function exigirConfigurado(env) {
  if (!configurado(env)) throw new ErrorRed('red-no-configurada', 'fallo');
}

function autorizar({env, state, reto, redireccion}) {
  exigirConfigurado(env);
  if (!state || !reto || !redireccion) throw new TypeError('youtube.autorizar: faltan state, reto o redireccion');
  const url = new URL(URL_AUTORIZAR);
  url.search = new URLSearchParams({
    client_id: env[ID_CLIENTE].trim(),
    redirect_uri: redireccion,
    response_type: 'code',
    scope: PERMISOS.join(' '),
    access_type: 'offline',
    // select_account: no conectar por error la cuenta de otro cliente.
    // consent: sin él, Google no repite el token de renovación a quien ya había autorizado.
    prompt: 'select_account consent',
    state,
    code_challenge: reto,
    code_challenge_method: 'S256',
    // Sin include_granted_scopes: mezclaría permisos concedidos antes al mismo proyecto.
  });
  return url.href;
}

// Google responde {error:'invalid_grant'}: aquí `error` es un texto, no el objeto de la API de YouTube.
async function pedirToken(env, f, campos) {
  exigirConfigurado(env);
  const r = await pedir(f, URL_TOKEN, {
    method: 'POST',
    body: new URLSearchParams({client_id: env[ID_CLIENTE].trim(), client_secret: env[SECRETO_CLIENTE].trim(), ...campos}),
  }, {hosts: HOSTS_OAUTH});
  const datos = await leerJSON(r);
  if (r.ok) {
    if (typeof datos.access_token !== 'string' || !datos.access_token || !(Number(datos.expires_in) > 0)) {
      throw new ErrorRed('respuesta-inesperada', 'reintentar', 'google token');
    }
    return {datos};
  }
  const error = corto(datos.error);
  if (r.status === 429) throw new ErrorRed('cuota-youtube', 'limite', `google token 429 ${error}`);
  if (r.status >= 500) throw new ErrorRed('youtube-no-disponible', 'reintentar', `google token ${r.status}`);
  return {error: error || String(r.status)};
}

const dentroDe = segundos => Date.now() + Number(segundos) * SEGUNDO;
// Solo llega cuando la autorización tiene fecha de fin (p. ej. 7 días con la app de Google en pruebas).
const caducaRenovacion = datos => (Number(datos.refresh_token_expires_in) > 0 ? dentroDe(datos.refresh_token_expires_in) : null);
const permisosDe = datos => (typeof datos.scope === 'string' ? datos.scope.split(' ').filter(Boolean) : []);

/* El `sub` del id_token. No se comprueba la firma porque llega por TLS directamente de Google, no a
 * través del navegador; sí que sea para nuestra aplicación. '' si Google no lo manda. */
function cuentaDe(idToken, idCliente) {
  if (!idToken) return '';
  let datos;
  try {
    datos = JSON.parse(new TextDecoder().decode(deBase64url(String(idToken).split('.')[1])));
  } catch {
    throw new ErrorRed('autorizacion-rechazada', 'fallo', 'id_token ilegible');
  }
  const emisor = datos?.iss === 'https://accounts.google.com' || datos?.iss === 'accounts.google.com';
  if (!emisor || datos.aud !== idCliente || typeof datos.sub !== 'string' || !datos.sub) {
    throw new ErrorRed('autorizacion-rechazada', 'fallo', 'id_token ajeno');
  }
  return datos.sub;
}

async function canjear({env, code, verificador, redireccion}, f) {
  const {datos, error} = await pedirToken(env, f, {
    grant_type: 'authorization_code', code, code_verifier: verificador, redirect_uri: redireccion,
  });
  if (error) {
    // Cliente o redirección mal puestos en Google Cloud: no lo arregla quien conecta.
    const nuestro = ['invalid_client', 'unauthorized_client', 'redirect_uri_mismatch'].includes(error);
    throw new ErrorRed(nuestro ? 'red-no-configurada' : 'autorizacion-rechazada', 'fallo', `google token ${error}`);
  }
  const cuenta = cuentaDe(datos.id_token, env[ID_CLIENTE].trim());
  // Google deja desmarcar permisos uno a uno: manda lo concedido, no lo pedido.
  const permisos = permisosDe(datos);
  if (![PERMISO_SUBIR, PERMISO_LEER].every(p => permisos.includes(p))) throw new ErrorRed('permisos-incompletos', 'fallo');
  // Sin renovación la cuenta se caería en una hora: mejor decirlo ahora que a media subida.
  if (!datos.refresh_token) throw new ErrorRed('sin-renovacion', 'fallo');
  return {
    access: datos.access_token, refresh: datos.refresh_token,
    accesoCaduca: dentroDe(datos.expires_in), renovacionCaduca: caducaRenovacion(datos),
    permisos, cuenta,
  };
}

async function renovar({env, credenciales}, f) {
  if (!credenciales?.refresh) throw new ErrorRed('conexion-caducada', 'reconectar', 'sin token de renovación');
  const {datos, error} = await pedirToken(env, f, {grant_type: 'refresh_token', refresh_token: credenciales.refresh});
  if (error) {
    const perdida = ['invalid_grant', 'unauthorized_client', 'admin_policy_enforced', 'access_denied'].includes(error);
    if (perdida) throw new ErrorRed('conexion-caducada', 'reconectar', `google token ${error}`);
    /* Lo demás (p. ej. invalid_client) es un fallo de nuestra configuración. Se deja en curso: ni el
     * cliente tiene que reconectar, ni se pierde lo subido, ni un vídeo ya publicado pasa a fallido. */
    throw new ErrorRed('red-no-configurada', 'reintentar', `google token ${error}`);
  }
  const permisos = permisosDe(datos);
  return {
    access: datos.access_token, refresh: datos.refresh_token || credenciales.refresh,
    accesoCaduca: dentroDe(datos.expires_in),
    renovacionCaduca: caducaRenovacion(datos) ?? (datos.refresh_token ? null : credenciales.renovacionCaduca ?? null),
    permisos: permisos.length ? permisos : credenciales.permisos || [],
    cuenta: credenciales.cuenta || '',
  };
}

/* true solo si Google ya no conserva la autorización. Afecta a TODAS las conexiones de esa cuenta de
 * Google: la ruta debe mirar antes hayOtrasConexiones(). No lanza: desconectar tiene que seguir y
 * avisar de que el permiso hay que retirarlo a mano. */
async function revocar({credenciales}, f) {
  const token = credenciales?.refresh || credenciales?.access;
  if (!token) return false;
  try {
    // En el cuerpo y no en la dirección, para que el token no quede en registros.
    const r = await pedir(f, URL_REVOCAR, {method: 'POST', body: new URLSearchParams({token})}, {hosts: HOSTS_OAUTH});
    const {error} = await leerJSON(r);
    // El token de renovación ya no valía: la autorización estaba retirada. De uno de acceso no se
    // puede deducir lo mismo, porque caduca solo.
    return r.ok || (r.status === 400 && error === 'invalid_token' && Boolean(credenciales.refresh));
  } catch (e) {
    if (e instanceof ErrorRed) return false;
    throw e;
  }
}

async function identificar({credenciales}, f) {
  const r = await pedir(f, `${URL_API}/channels?part=snippet&mine=true`, {headers: portador(credenciales)}, {hosts: HOSTS_API});
  if (!r.ok) throw await errorDeApi(r);
  // Con mine=true llega el canal que la persona eligió en la pantalla de Google.
  const canal = lista((await leerJSON(r)).items)[0];
  if (!canal) throw new ErrorRed('sin-canal', 'fallo');
  const {id, snippet} = canal;
  // Sin nombre no hay conexión: quien publica tiene que ver a qué canal va.
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || !snippet?.title) throw new ErrorRed('cuenta-no-identificada', 'fallo', 'canal sin id o sin nombre');
  const avatar = snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || '';
  return {
    titular: {id, nombre: snippet.title},
    destinos: [{idExterno: id, tipo: 'canal', nombre: snippet.title, avatar, url: `https://www.youtube.com/channel/${id}`}],
  };
}

// ---------------------------------------------------------------------------------------------
// Validación. No se recorta ni se corrige nada: las políticas de YouTube lo prohíben sin permiso.

function validar({pieza, campos}) {
  const errores = [];
  const falta = (campo, error) => errores.push({campo, error});
  const {titulo, texto, privacidad, infantil, sintetico} = campos || {};

  if (pieza?.tipo !== 'video' || !MIMES.includes(pieza.mime)) falta('pieza', 'formato-no-admitido');
  else if (!(pieza.bytes > 0)) falta('pieza', 'tamano-no-admitido');

  if (typeof titulo !== 'string' || !titulo.trim()) falta('titulo', 'obligatorio');
  else {
    // En unidades UTF-16, como el maxlength del navegador: un emoji cuenta 2, así que nunca nos quedamos cortos.
    if (titulo.length > TITULO_MAX) falta('titulo', 'demasiado-largo');
    if (/[<>]/.test(titulo)) falta('titulo', 'caracteres-no-admitidos');
  }

  if (texto !== undefined && typeof texto !== 'string') falta('texto', 'no-valido');
  else if (texto) {
    if (new TextEncoder().encode(texto).length > TEXTO_MAX_BYTES) falta('texto', 'demasiado-largo');
    if (/[<>]/.test(texto)) falta('texto', 'caracteres-no-admitidos');
  }

  // Si no se envía, YouTube publica el vídeo como público: nunca puede faltar.
  if (!privacidad) falta('privacidad', 'obligatorio');
  else if (!PRIVACIDADES.includes(privacidad)) falta('privacidad', 'no-valido');

  // Declaración legal de quien publica: tiene que ser un sí o un no explícito.
  if (infantil === undefined || infantil === null) falta('infantil', 'obligatorio');
  else if (typeof infantil !== 'boolean') falta('infantil', 'no-valido');

  if (sintetico !== undefined && typeof sintetico !== 'boolean') falta('sintetico', 'no-valido');
  return errores;
}

function recursoVideo({titulo, texto = '', privacidad, infantil, sintetico}) {
  return {
    snippet: {title: titulo, description: texto}, // sin categoryId: YouTube pone la suya por defecto
    status: {
      privacyStatus: privacidad,
      selfDeclaredMadeForKids: infantil,
      // Si no se ha contestado, no se declara nada en nombre del cliente.
      ...(sintetico === undefined ? {} : {containsSyntheticMedia: sintetico}),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Subida reanudable

// Se comprueba al recibirla y al leerla de D1: a esta dirección se le envía el token del cliente.
function validarDireccionSubida(valor) {
  let u = null;
  try { u = new URL(valor); } catch { /* se rechaza abajo */ }
  const valida = u && u.protocol === 'https:' && !u.port && !u.username && !u.password
    && HOSTS_SUBIDA.includes(u.hostname) && RUTA_SUBIDA.test(u.pathname);
  if (!valida) throw new ErrorRed('destino-no-admitido', 'fallo', 'dirección de subida');
  return u.href;
}

/* `final` queda guardado ANTES de enviar el último trozo. Si después la sesión caduca sin haber visto la
 * respuesta, no se sabe si el vídeo se creó, y empezar otra subida podría duplicarlo. */
const datosSubida = (uri, enviados, total) => ({uri, final: total - enviados <= TROZO});

async function abrir({credenciales, pub, pieza}, f) {
  // Última comprobación antes de salir (E19): sin privacidad, YouTube lo haría público.
  const errores = validar({pieza, campos: pub.campos});
  if (errores.length) throw new ErrorRed('campos', 'fallo', errores.map(e => `${e.campo}:${e.error}`).join(' '));

  const r = await pedir(f, URL_SUBIDA, {
    method: 'POST',
    headers: {
      ...portador(credenciales),
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': pieza.mime,
      'X-Upload-Content-Length': String(pieza.bytes),
    },
    body: JSON.stringify(recursoVideo(pub.campos)),
  }, {hosts: HOSTS_API});
  if (!r.ok) throw await errorDeApi(r);
  const direccion = r.headers.get('location');
  await soltar(r);
  if (!direccion) throw new ErrorRed('respuesta-inesperada', 'reintentar', 'videos.insert sin Location');
  return {fase: 'subir', enviados: 0, subida: datosSubida(validarDireccionSubida(direccion), 0, pieza.bytes)};
}

// Un PUT a la sesión. Sin `trozo` es la pregunta «¿por dónde vas?».
function ponerEnSesion(f, uri, credenciales, total, trozo) {
  const init = trozo
    ? {
      signal: trozo.signal,
      body: trozo.cuerpo,
      duplex: 'half', // obligatorio en fetch cuando el cuerpo es un stream
      headers: {
        ...portador(credenciales),
        'Content-Type': trozo.mime,
        // En Workers manda la longitud del propio stream (FixedLengthStream); esto es para lo demás.
        'Content-Length': String(trozo.longitud),
        'Content-Range': `bytes ${trozo.desde}-${trozo.desde + trozo.longitud - 1}/${total}`,
      },
    }
    // Sin cuerpo, fetch envía Content-Length: 0, que es lo que pide YouTube.
    : {headers: {...portador(credenciales), 'Content-Range': `bytes */${total}`}};
  return pedir(f, uri, {method: 'PUT', ...init}, {hosts: HOSTS_SUBIDA, admitir: [308]});
}

/* Lee la respuesta de la sesión, igual para la pregunta y para un trozo:
 *   {recibidos, pausa}  308: faltan bytes. Sin `Range` no ha recibido nada.
 *   {idExterno}         200 o 201: el vídeo está creado. Si ya había terminado, YouTube repite esa respuesta.
 *   {pausa}             5xx con Retry-After.
 * Lo demás lanza. Un 404 (o 410) es una sesión caducada y sale como 'subida-caducada'. */
async function leerSesion(r, total) {
  if (r.status === 308) {
    await soltar(r);
    const pausa = retryAfter(r);
    const rango = r.headers.get('range');
    if (rango === null) return {recibidos: 0, pausa};
    const m = /^(?:bytes=)?0-(\d+)$/.exec(rango.trim());
    const recibidos = m ? Number(m[1]) + 1 : NaN;
    // Con un rango que no se entiende no se adivina: se mezclarían trozos.
    if (!(recibidos <= total)) throw new ErrorRed('respuesta-inesperada', 'reintentar', 'Range de la subida');
    return {recibidos, pausa};
  }
  if (r.status === 200 || r.status === 201) {
    const {id} = await leerJSON(r);
    // Se puede volver a preguntar: la sesión repite la respuesta y no se crea otro vídeo.
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id)) throw new ErrorRed('respuesta-inesperada', 'reintentar', 'vídeo sin id');
    return {idExterno: id};
  }
  if (r.status === 404 || r.status === 410) {
    await soltar(r);
    throw new ErrorRed('subida-caducada', 'reabrir', `youtube ${r.status}`);
  }
  if (r.status >= 500 && retryAfter(r)) {
    await soltar(r);
    return {pausa: retryAfter(r)};
  }
  throw await errorDeApi(r);
}

// Segundos o fecha, como permite HTTP. 0 si no viene. Con tope, para no dejar parada la publicación.
function retryAfter(r) {
  const valor = r.headers.get('retry-after');
  if (!valor) return 0;
  const ms = /^\d+$/.test(valor.trim()) ? Number(valor) * SEGUNDO : Date.parse(valor) - Date.now();
  return ms > 0 ? Math.min(ms, RETRY_AFTER_MAX_MS) : 0;
}

async function subir({credenciales, pub, subida, pieza}, f) {
  if (!subida?.uri) throw new ErrorRed('subida-caducada', 'reabrir', 'sin sesión guardada');
  const uri = validarDireccionSubida(subida.uri), total = pieza.bytes;

  /* Siempre se pregunta antes de enviar. Lo guardado en D1 puede ir por detrás si se cortó la respuesta
   * anterior, y así se descubre también que el vídeo ya estaba terminado, sin subirlo dos veces. */
  let estado;
  try {
    estado = await leerSesion(await ponerEnSesion(f, uri, credenciales, total), total);
  } catch (e) {
    if (e instanceof ErrorRed && e.clase === 'reabrir' && subida.final) throw new ErrorRed('resultado-desconocido', 'dudoso', e.detalle);
    throw e;
  }
  if (estado.idExterno) return creado(estado.idExterno, total);
  const desde = estado.recibidos ?? pub.enviados;
  if (estado.pausa) return {fase: 'subir', enviados: desde, esperarMs: estado.pausa};
  // Lo tiene todo y aún no ha cerrado el vídeo: no hay nada que enviar, se vuelve a preguntar.
  if (desde === total) return {fase: 'subir', enviados: total, esperarMs: ESPERA_SIN_AVANCE_MS};

  const antes = datosSubida(uri, desde, total);
  // Va a ser el último trozo y no está anotado (se perdió la respuesta del anterior): primero se guarda.
  if (antes.final && !subida.final) return {fase: 'subir', enviados: desde, subida: antes};

  const signal = AbortSignal.timeout(ESPERA_TROZO_MS);
  const {cuerpo, longitud} = await leerRango(f, pieza, desde, Math.min(desde + TROZO, total) - 1, {signal});
  // Aquí un 404 sí permite reabrir: YouTube acaba de decir que el vídeo no estaba completo y no acepta este trozo.
  const tras = await leerSesion(await ponerEnSesion(f, uri, credenciales, total, {cuerpo, longitud, desde, mime: pieza.mime, signal}), total);
  if (tras.idExterno) return creado(tras.idExterno, total);
  const enviados = tras.recibidos ?? desde;
  const paso = {fase: 'subir', enviados, subida: datosSubida(uri, enviados, total)};
  // Si no avanza, se espera: si no, el navegador repetiría el mismo trozo sin parar.
  const pausa = tras.pausa || (enviados > desde ? 0 : ESPERA_SIN_AVANCE_MS);
  return pausa ? {...paso, esperarMs: pausa} : paso;
}

// El fichero ha llegado entero, pero YouTube todavía puede rechazarlo.
const creado = (idExterno, total) => ({
  fase: 'procesar', idExterno, url: `https://youtu.be/${idExterno}`, enviados: total, subida: null, esperarMs: ESPERAS_PROCESAR[0],
});

// ---------------------------------------------------------------------------------------------
// Procesado

// Valores oficiales de status.rejectionReason. Uno nuevo se queda en 'video-rechazado' y en el detalle.
const RECHAZOS = {
  duplicate: 'video-duplicado', length: 'video-largo',
  copyright: 'video-rechazado-derechos', claim: 'video-rechazado-derechos', trademark: 'video-rechazado-derechos', legal: 'video-rechazado-derechos',
  inappropriate: 'video-rechazado-normas', termsOfUse: 'video-rechazado-normas',
  uploaderAccountSuspended: 'canal-suspendido', uploaderAccountClosed: 'canal-suspendido',
};
const rechazado = motivo => new ErrorRed(Object.hasOwn(RECHAZOS, motivo) ? RECHAZOS[motivo] : 'video-rechazado', 'fallo', corto(motivo));
/* failureReason (conversion, invalidFile, emptyFile, tooSmall, codec, uploadAborted) y
 * processingFailureReason (uploadFailed, transcodeFailed, streamingFailed, other): a la persona le toca
 * lo mismo en todos, probar con otro fichero. El motivo exacto va en el detalle, para el registro. */
const fallido = motivo => new ErrorRed('procesado-fallido', 'fallo', corto(motivo));

const PUBLICADO = {fase: 'publicado', publicado: true};
const PUBLICADO_SIN_SABER = {...PUBLICADO, aviso: 'sigue-procesando'};

async function procesar({credenciales, pub}, f) {
  if (!pub.idExterno) throw new ErrorRed('resultado-desconocido', 'dudoso', 'procesar sin id');
  const vencido = Date.now() - pub.faseDesde >= PROCESAR_MAX_MS;
  let video;
  try {
    const r = await pedir(f, `${URL_API}/videos?part=status,processingDetails&id=${encodeURIComponent(pub.idExterno)}`,
      {headers: portador(credenciales)}, {hosts: HOSTS_API});
    if (!r.ok) throw await errorDeApi(r);
    // Recién subido puede no aparecer todavía en la lista: cuenta como «en proceso».
    video = lista((await leerJSON(r)).items)[0];
  } catch (e) {
    /* No poder preguntar no significa que el vídeo haya fallado: está en el canal. Darlo por fallido
     * invitaría a subirlo otra vez. Solo se espera mientras tenga sentido volver a preguntar. */
    if (!(e instanceof ErrorRed) || e.clase === 'reconectar') throw e;
    if (vencido || e.clase === 'fallo') return PUBLICADO_SIN_SABER;
    // Un tropiezo cuenta como consulta: así la espera crece en vez de preguntar cada 2 segundos durante una hora.
    if (e.clase === 'reintentar') return seguirProcesando(pub);
    throw e;
  }

  const {uploadStatus, failureReason, rejectionReason} = video?.status || {};
  const {processingStatus, processingFailureReason} = video?.processingDetails || {};
  if (uploadStatus === 'rejected') throw rechazado(rejectionReason);
  if (uploadStatus === 'failed') throw fallido(failureReason);
  if (uploadStatus === 'deleted') throw new ErrorRed('video-borrado', 'fallo');
  if (uploadStatus === 'processed') return PUBLICADO;
  // uploadStatus sigue en 'uploaded': puede que la conversión ya haya terminado.
  // `terminated` solo dice que ya no hay información de procesado, así que no decide nada.
  if (processingStatus === 'failed') throw fallido(processingFailureReason);
  if (processingStatus === 'succeeded') return PUBLICADO;
  if (vencido) return PUBLICADO_SIN_SABER;
  return seguirProcesando(pub);
}

const seguirProcesando = ({consultas}) => ({fase: 'procesar', esperarMs: ESPERAS_PROCESAR[Math.min(consultas + 1, ESPERAS_PROCESAR.length - 1)]});

const FASES = {abrir, subir, procesar};

// `antesDeCrear` no se usa: ningún paso de YouTube deja el resultado sin poder consultarlo después.
async function avanzar(paso, f) {
  const {fase} = paso.pub;
  if (!Object.hasOwn(FASES, fase)) throw new ErrorRed('fase-desconocida', 'fallo', String(fase).slice(0, 30));
  return FASES[fase](paso, f);
}

export const youtube = {
  id: 'youtube',
  nombre: 'YouTube',
  secretos: SECRETOS,
  permisos: PERMISOS,
  tipos: ['video'],
  configurado, autorizar, canjear, renovar, identificar, validar, avanzar, revocar,
};
