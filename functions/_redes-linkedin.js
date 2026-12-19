/* Exportador a redes · proveedor LinkedIn, perfil personal.
 *
 * App de autoservicio con «Share on LinkedIn» y «Sign In with LinkedIn using OpenID Connect». Publica un
 * vídeo o una imagen en el perfil de la persona que conectó. Las páginas de empresa van en otra app.
 *
 * Camino de una publicación. Cada llamada a avanzar() da un solo paso:
 *   vídeo    abrir → subir (hasta 4 partes por llamada) → finalizar → procesar → crear → publicado
 *   imagen   abrir → subir (un envío) → crear → publicado
 *
 * Lo que se guarda cifrado en `subida` mientras dura:
 *   vídeo, al subir    {medio, token, caduca, instrucciones:[{url, desde, hasta}]}   (desde y hasta inclusivos)
 *   imagen, al subir   {medio, caduca, url}
 *   después            {medio, intentos}: las direcciones de subida se borran en cuanto dejan de hacer falta
 * `medio` es el URN que LinkedIn da al fichero. `idExterno` queda libre para el del post.
 *
 * Códigos de error que puede devolver este módulo, para los textos de la ventana:
 *   validar()  obligatorio · no-valido · demasiado-largo · formato-no-admitido · tamano-no-admitido
 *              · duracion-no-admitida · dimensiones-no-admitidas
 *   conectar   red-no-configurada · autorizacion-rechazada · identidad-no-disponible · conexion-caducada
 *   publicar   campos · destino-no-valido · permiso-denegado · contenido-rechazado · publicacion-duplicada
 *              · subida-caducada · proceso-fallido · proceso-sin-terminar · version-retirada
 *              · resultado-desconocido
 *   pasajeros  limite-diario · linkedin-no-disponible · respuesta-inesperada, más los de _redes-comun.js
 *   aviso      sin-enlace: publicado, pero LinkedIn no dijo con qué id
 *
 * El guion bajo inicial hace que Pages no publique este fichero como ruta.
 */
import {ErrorRed, leerJSON, leerRango, pedir} from './_redes-comun.js';

/* Versión mensual de la API. Cada una dura un año: 202611 deja de funcionar el 16-nov-2027 y LinkedIn
 * respondería 426 (`version-retirada`). Al cambiarla hay que repasar las notas de migración. */
export const LINKEDIN_VERSION = '202611';

const SEGUNDO = 1000;
const HORA = 3600 * SEGUNDO;

const API = 'https://api.linkedin.com';
const AUTORIZAR = 'https://www.linkedin.com/oauth/v2/authorization';
const TOKEN = 'https://www.linkedin.com/oauth/v2/accessToken';
const HOSTS_API = ['api.linkedin.com'];
const HOSTS_OAUTH = ['www.linkedin.com'];
// Adonde apuntan las direcciones de subida. La documentación actual solo usa www (/dms-uploads/).
const HOSTS_SUBIDA = ['www.linkedin.com', 'api.linkedin.com'];

/* Siempre el mismo conjunto: pedir otro distinto invalida todos los tokens anteriores de esa persona,
 * incluidos los que haya concedido para otro cliente. */
const PERMISOS = ['openid', 'profile', 'w_member_social'];
const SECRETOS = ['REDES_LINKEDIN_CLIENT_ID', 'REDES_LINKEDIN_CLIENT_SECRET'];

const PARTES_POR_PASO = 4; // las partes son de 4 MiB: 16 MiB por llamada
/* El turno de la publicación dura 2 minutos y lo que se suba después de perderlo no se anota. Con estos
 * tiempos el peor caso (45 s de partes más una que tarda 60, contando su lectura del Stock) cabe entero. */
const SUBIR_HASTA_MS = 45 * SEGUNDO;
const ESPERA_PARTE_MS = 60 * SEGUNDO;
const ESPERA_IMAGEN_MS = 100 * SEGUNDO;
const ESPERA_JSON_MS = 30 * SEGUNDO;
const ESPERA_CREAR_MS = 60 * SEGUNDO;
const MARGEN_CADUCIDAD_MS = 60 * SEGUNDO;

/* Cada consulta gasta del cupo diario del miembro (150 peticiones), así que se espacian y se limitan:
 * 20 son unos 35 minutos. */
const ESPERAS_PROCESADO_MS = [15, 30, 60, 120].map(s => s * SEGUNDO);
const MAX_CONSULTAS = 20;
const MAX_PROCESADO_MS = HORA;
const ESPERA_SIN_PERMISO_MS = 30 * SEGUNDO; // si no se puede consultar el estado
const ESPERA_IMAGEN_LISTA_MS = 5 * SEGUNDO; // una imagen personal no se puede consultar
const MAX_INTENTOS_CREAR = 5;

const LIMITES = {
  texto: 3000,
  // LinkedIn no da cifra. Es nuestra, prudente, para no descubrirlo después de subir el vídeo.
  titulo: 200,
  videoBytes: [75 * 1024, 500 * 1024 * 1024],
  videoSegundos: [3, 30 * 60],
  imagenPixeles: 36_152_320,
};
const MIMES = {video: ['video/mp4'], imagen: ['image/jpeg', 'image/png', 'image/gif']};
const PRIVACIDADES = ['PUBLIC', 'CONNECTIONS'];

const PERSONA = /^urn:li:person:[\w-]+$/;
const MEDIO = {video: /^urn:li:video:[\w-]+$/, imagen: /^urn:li:image:[\w-]+$/};
const POST = /^urn:li:(?:share|ugcPost):[\w-]+$/;

export const linkedin = {
  id: 'linkedin',
  nombre: 'LinkedIn',
  secretos: SECRETOS,
  permisos: PERMISOS,
  tipos: ['video', 'imagen'],
  configurado, autorizar, canjear, renovar, identificar, validar, avanzar, revocar,
};

// ---------------------------------------------------------------------------------------------
// Conexión

function configurado(env) {
  return SECRETOS.every(nombre => typeof env?.[nombre] === 'string' && env[nombre].trim() !== '');
}

function claves(env) {
  if (!configurado(env)) throw new ErrorRed('red-no-configurada', 'fallo');
  return {client_id: env.REDES_LINKEDIN_CLIENT_ID, client_secret: env.REDES_LINKEDIN_CLIENT_SECRET};
}

/* `reto` (PKCE) no se usa: LinkedIn solo lo admite en aplicaciones nativas. Aquí protegen el canje el
 * secreto de la app y el `state` de un solo uso. */
function autorizar({env, state, redireccion}) {
  const parametros = {
    response_type: 'code',
    client_id: claves(env).client_id,
    redirect_uri: redireccion,
    state,
    scope: PERMISOS.join(' '),
  };
  // A mano y no con URLSearchParams: LinkedIn documenta los espacios como %20, no como «+».
  return `${AUTORIZAR}?${Object.entries(parametros).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

async function canjear({env, code, redireccion}, f) {
  const r = await pedirToken(f, {...claves(env), grant_type: 'authorization_code', code, redirect_uri: redireccion});
  if (!r.ok) throw errorOAuth(r, 'canjear');
  return leerCanje(r.datos);
}

/* LinkedIn solo da token de renovación a algunos socios. Sin él no hay nada que renovar: la persona
 * vuelve a conectar cada 60 días. */
async function renovar({env, credenciales}, f) {
  if (!credenciales?.refresh) throw new ErrorRed('conexion-caducada', 'reconectar', 'sin token de renovación');
  const r = await pedirToken(f, {...claves(env), grant_type: 'refresh_token', refresh_token: credenciales.refresh});
  if (!r.ok) {
    /* Para un token caducado o retirado LinkedIn no usa invalid_grant, sino un invalid_request genérico:
     * hay que mirar el texto. Un fallo de NUESTRA configuración no debe desconectar a nadie. */
    const gastado = r.datos.error === 'invalid_grant' || /expired|revoked/i.test(String(r.datos.error_description || ''));
    if (r.estado >= 400 && r.estado < 500 && gastado) {
      throw new ErrorRed('conexion-caducada', 'reconectar', detalleOAuth(r, 'renovar'));
    }
    throw errorOAuth(r, 'renovar');
  }
  return leerCanje(r.datos, credenciales);
}

function pedirToken(f, campos) {
  return llamar(f, TOKEN, {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json'},
    body: new URLSearchParams(campos).toString(),
  }, {hosts: HOSTS_OAUTH});
}

function leerCanje(datos, anterior = null) {
  const {access_token: access, expires_in: dura} = datos;
  if (typeof access !== 'string' || !access || !(Number(dura) > 0)) {
    throw new ErrorRed('respuesta-inesperada', 'reintentar', 'token incompleto');
  }
  const ahora = Date.now();
  const refresh = typeof datos.refresh_token === 'string' && datos.refresh_token ? datos.refresh_token : '';
  const duraRenovacion = Number(datos.refresh_token_expires_in);
  // Cada respuesta separa los permisos a su manera: con espacios, con comas o codificados.
  const concedidos = String(datos.scope || '').split(/(?:[\s,+]|%20)+/).filter(Boolean);
  return {
    access,
    refresh: refresh || anterior?.refresh || '',
    accesoCaduca: ahora + Math.floor(Number(dura) * SEGUNDO),
    renovacionCaduca: duraRenovacion > 0 ? ahora + Math.floor(duraRenovacion * SEGUNDO)
      : refresh ? null : anterior?.renovacionCaduca ?? null,
    // Al conectar, lo que no se confirma no se da por concedido: la ruta dirá «permisos-incompletos».
    permisos: concedidos.length ? concedidos : anterior?.permisos || [],
    // Solo sirve para decidir si se revoca, y LinkedIn no tiene revocación.
    cuenta: '',
  };
}

/* El identificador de la persona es propio de nuestra app: no vale en otra ni coincide con el que otra
 * app reciba para la misma cuenta. */
async function identificar({credenciales}, f) {
  const r = await llamar(f, `${API}/v2/userinfo`, {headers: conToken(credenciales)}, {hosts: HOSTS_API});
  if (!r.ok) throw errorApi(r, 'userinfo');
  const {sub, picture} = r.datos;
  const nombre = textoDe(r.datos.name) || [r.datos.given_name, r.datos.family_name].map(textoDe).filter(Boolean).join(' ');
  const urn = `urn:li:person:${sub}`;
  // Sin nombre, quien confirma la cuenta no puede saber cuál está confirmando.
  if (typeof sub !== 'string' || !PERSONA.test(urn) || !nombre) throw new ErrorRed('identidad-no-disponible', 'fallo');
  return {
    titular: {id: urn, nombre},
    // Este servicio no da la dirección pública del perfil: se deja vacía antes que inventarla.
    destinos: [{idExterno: urn, tipo: 'persona', nombre, avatar: textoDe(picture), url: ''}],
  };
}

/* LinkedIn no documenta cómo retirar un permiso desde la app. Se dice la verdad (false) para que la
 * ventana explique a la persona cómo quitarlo en los ajustes de su cuenta. */
async function revocar() {
  return false;
}

// ---------------------------------------------------------------------------------------------
// Campos

/* `duracion` en segundos. Si no se conoce no impide publicar: LinkedIn la comprueba al procesar y entonces
 * sale `proceso-fallido`. Lo mismo con `ancho` y `alto`, que la ruta puede pasar o no. */
function validar({pieza, campos}) {
  const errores = [];
  const error = (campo, codigo) => errores.push({campo, error: codigo});
  const {titulo, texto, privacidad} = campos || {};

  const mimes = MIMES[pieza?.tipo];
  if (!mimes || !mimes.includes(pieza.mime)) error('pieza', 'formato-no-admitido');
  else if (!Number.isSafeInteger(pieza.bytes) || pieza.bytes <= 0) error('pieza', 'tamano-no-admitido');
  else if (pieza.tipo === 'video') {
    if (fuera(pieza.bytes, LIMITES.videoBytes)) error('pieza', 'tamano-no-admitido');
    if (pieza.duracion > 0 && fuera(pieza.duracion, LIMITES.videoSegundos)) error('pieza', 'duracion-no-admitida');
  } else if (pieza.ancho * pieza.alto >= LIMITES.imagenPixeles) error('pieza', 'dimensiones-no-admitidas');

  if (!esTexto(titulo)) error('titulo', 'no-valido');
  else if ((titulo || '').length > LIMITES.titulo) error('titulo', 'demasiado-largo');

  // Se cuenta antes de escapar, con `length`: lo mismo que cuenta la ventana.
  if (!esTexto(texto)) error('texto', 'no-valido');
  else if ((texto || '').length > LIMITES.texto) error('texto', 'demasiado-largo');

  // Sin valor por defecto: quién puede ver el post lo decide siempre la persona.
  if (privacidad === undefined || privacidad === null || privacidad === '') error('privacidad', 'obligatorio');
  else if (!PRIVACIDADES.includes(privacidad)) error('privacidad', 'no-valido');
  return errores;
}

const fuera = (valor, [minimo, maximo]) => valor < minimo || valor > maximo;
const esTexto = valor => valor === undefined || valor === null || typeof valor === 'string';
const textoDe = valor => (typeof valor === 'string' ? valor.trim() : '');

/* Los 15 caracteres que LinkedIn reserva para su formato «little». Sin barra delante, el texto sale
 * cortado o la API lo rechaza. */
export function escapar(texto) {
  return String(texto).replace(/[\\|{}@[\]()<>#*_~]/g, '\\$&');
}

/* Una etiqueta es # más letras, cifras o guion bajo, con alguna letra («somos el #1» no lo es) y sin nada
 * pegado delante: así no se toca el final de https://ejemplo.com/pagina#seccion. */
const ETIQUETA = /(?<![\p{L}\p{N}\p{M}_&#/])#(?=[\p{N}\p{M}_]*\p{L})([\p{L}\p{N}\p{M}_]+)/gu;

// El texto de la persona, tal cual lo escribió, en el formato de LinkedIn y con sus etiquetas activas.
export function aComentario(texto) {
  let salida = '', hasta = 0;
  for (const m of String(texto || '').matchAll(ETIQUETA)) {
    salida += `${escapar(m.input.slice(hasta, m.index))}{hashtag|\\#|${escapar(m[1])}}`;
    hasta = m.index + m[0].length;
  }
  return salida + escapar(String(texto || '').slice(hasta));
}

// ---------------------------------------------------------------------------------------------
// Publicación

async function avanzar({credenciales, destino, pub, subida, pieza}, f, {antesDeCrear} = {}) {
  if (destino?.tipo !== 'persona' || !PERSONA.test(destino.idExterno || '')) throw new ErrorRed('destino-no-valido', 'fallo');
  const x = {credenciales, autor: destino.idExterno, pub, subida, pieza, f, antesDeCrear};
  const video = pieza.tipo === 'video';
  switch (pub.fase) {
    case 'abrir': return abrir(x);
    case 'subir': return video ? subirVideo(x) : subirImagen(x);
    case 'finalizar': return finalizar(x);
    case 'procesar': return procesar(x);
    case 'crear': return crear(x);
    // Otra llamada ya pidió el post y no se sabe cómo acabó: pedirlo otra vez podría duplicarlo.
    case 'creando': throw new ErrorRed('resultado-desconocido', 'dudoso');
    default: throw new TypeError(`linkedin: fase desconocida «${pub.fase}»`);
  }
}

// Lo guardado se comprueba otra vez justo antes de gastar cupo y antes de publicar.
function exigirCampos({pieza, pub}) {
  const errores = validar({pieza, campos: pub.campos});
  if (errores.length) throw new ErrorRed('campos', 'fallo', errores.map(e => `${e.campo}:${e.error}`).join(' '));
}

async function abrir(x) {
  exigirCampos(x);
  const video = x.pieza.tipo === 'video';
  const peticion = video
    ? {owner: x.autor, fileSizeBytes: x.pieza.bytes, uploadCaptions: false, uploadThumbnail: false}
    : {owner: x.autor};
  const r = await llamarRest(x, 'POST', `/${video ? 'videos' : 'images'}?action=initializeUpload`, {initializeUploadRequest: peticion});
  if (!r.ok) throw errorApi(r, 'abrir');

  const valor = r.datos.value || {};
  const medio = video ? valor.video : valor.image;
  // Reintentar aquí no es infinito: cada apertura se cuenta y a la tercera se deja.
  if (!MEDIO[x.pieza.tipo].test(medio || '')) throw new ErrorRed('respuesta-inesperada', 'reintentar', 'abrir sin URN');
  const nueva = {medio, caduca: Number(video ? valor.uploadUrlsExpireAt : valor.uploadUrlExpiresAt) || 0};
  if (video) {
    nueva.token = typeof valor.uploadToken === 'string' ? valor.uploadToken : '';
    nueva.instrucciones = leerInstrucciones(valor.uploadInstructions, x.pieza.bytes);
  } else {
    nueva.url = exigirUrlSubida(valor.uploadUrl);
  }
  return {fase: 'subir', enviados: 0, partes: [], subida: nueva};
}

/* Las partes tienen que cubrir el fichero entero, seguidas y en orden: un hueco sería un vídeo roto. La
 * última puede venir con el tamaño completo aunque el fichero acabe antes; se recorta. */
function leerInstrucciones(lista, bytes) {
  const instrucciones = [];
  let siguiente = 0;
  for (const parte of Array.isArray(lista) ? lista : []) {
    const desde = Number(parte?.firstByte), hasta = Math.min(Number(parte?.lastByte), bytes - 1);
    if (desde !== siguiente || !Number.isSafeInteger(hasta) || hasta < desde) {
      throw new ErrorRed('respuesta-inesperada', 'reintentar', 'partes no seguidas');
    }
    instrucciones.push({url: exigirUrlSubida(parte.uploadUrl), desde, hasta});
    siguiente = hasta + 1;
  }
  if (siguiente !== bytes) throw new ErrorRed('respuesta-inesperada', 'reintentar', 'partes incompletas');
  return instrucciones;
}

// Se mira al recibir la dirección, antes de guardar nada, y otra vez al usarla ya descifrada.
function exigirUrlSubida(url) {
  let u = null;
  try { u = new URL(url); } catch { /* se trata abajo, como cualquier otra dirección no admitida */ }
  if (u?.protocol !== 'https:' || u.port || u.username || u.password || !HOSTS_SUBIDA.includes(u.hostname)) {
    throw new ErrorRed('destino-no-admitido', 'fallo', u ? u.hostname : 'dirección no válida');
  }
  return u.href;
}

function exigirMedio({subida, pieza}) {
  if (!MEDIO[pieza.tipo]?.test(subida?.medio || '')) throw new ErrorRed('subida-caducada', 'reabrir', 'sin datos de la subida');
  return subida.medio;
}

function exigirVigente(subida) {
  if (subida.caduca && Date.now() >= subida.caduca - MARGEN_CADUCIDAD_MS) throw new ErrorRed('subida-caducada', 'reabrir', 'fecha');
}

async function subirVideo(x) {
  exigirMedio(x);
  const {instrucciones} = x.subida;
  // Cada parte subida deja un ETag, así que su número dice por dónde seguir.
  if (!instrucciones?.length || x.pub.partes.length > instrucciones.length) throw new ErrorRed('subida-caducada', 'reabrir', 'partes');
  const partes = [...x.pub.partes];
  const yaEstaban = partes.length, inicio = Date.now();
  let esperarMs = 0;

  while (partes.length < instrucciones.length && partes.length - yaEstaban < PARTES_POR_PASO) {
    const algoHecho = partes.length > yaEstaban;
    if (algoHecho && Date.now() - inicio > SUBIR_HASTA_MS) break;
    try {
      partes.push(await subirParte(x, instrucciones[partes.length]));
    } catch (e) {
      /* Un tropiezo no tira las partes que esta misma llamada ya ha subido: se guardan y, si el problema
       * sigue, la próxima llamada lo encontrará en su primera parte y lo contará. */
      if (!algoHecho || !(e instanceof ErrorRed) || !['reintentar', 'limite'].includes(e.clase)) throw e;
      esperarMs = 2 * SEGUNDO;
      break;
    }
  }
  const paso = {
    fase: partes.length === instrucciones.length ? 'finalizar' : 'subir',
    enviados: partes.length ? instrucciones[partes.length - 1].hasta + 1 : 0,
    partes,
  };
  if (esperarMs) paso.esperarMs = esperarMs;
  return paso;
}

async function subirParte({f, pieza, subida}, {url, desde, hasta}) {
  exigirVigente(subida);
  // Sin Authorization: la dirección ya va firmada y LinkedIn no acepta un token en la subida de vídeo.
  const r = await enviarTrozo(f, pieza, url, desde, hasta, {}, ESPERA_PARTE_MS);
  // En la cabecera viene entre comillas, pero `finalizeUpload` lo quiere sin ellas.
  const etag = (r.cabeceras.get('etag') || '').trim().replace(/^W\//, '').replace(/^"(.*)"$/, '$1');
  if (!etag) throw new ErrorRed('respuesta-inesperada', 'reintentar', 'parte sin ETag');
  return etag;
}

async function subirImagen(x) {
  const medio = exigirMedio(x);
  const {subida, pieza, f, credenciales} = x;
  if (!subida.url) throw new ErrorRed('subida-caducada', 'reabrir', 'sin dirección');
  exigirVigente(subida);
  // Al revés que en el vídeo: la imagen sí necesita el token.
  await enviarTrozo(f, pieza, subida.url, 0, pieza.bytes - 1, conToken(credenciales), ESPERA_IMAGEN_MS);
  return {fase: 'crear', enviados: pieza.bytes, subida: {medio, intentos: 0}, esperarMs: ESPERA_IMAGEN_LISTA_MS};
}

// Del Stock a LinkedIn sin pasar por memoria. Repetir el envío de una misma parte solo la sustituye.
async function enviarTrozo(f, pieza, url, desde, hasta, cabeceras, limiteMs) {
  const destino = exigirUrlSubida(url); // antes de abrir la lectura del Stock, que se quedaría a medias
  // Un solo plazo para leer y enviar: van a la vez, porque el cuerpo del envío es la propia lectura.
  const signal = AbortSignal.timeout(limiteMs);
  const {cuerpo, longitud} = await leerRango(f, pieza, desde, hasta, {signal});
  const r = await llamar(f, destino, {
    method: 'PUT',
    headers: {...cabeceras, 'Content-Type': 'application/octet-stream', 'Content-Length': String(longitud)},
    body: cuerpo,
    duplex: 'half',
    signal,
  }, {hosts: HOSTS_SUBIDA});
  if (r.ok) return r;
  /* Un 401 de la dirección de subida significa que ha caducado, no que la cuenta esté mal. Si además el
   * token hubiera caducado, lo dirá api.linkedin.com al abrir la siguiente. */
  if ([401, 404, 410].includes(r.estado) || menciona(r.datos, 'EXPIRED_UPLOAD_URL')) {
    throw new ErrorRed('subida-caducada', 'reabrir', `subir ${r.estado}`);
  }
  throw errorPasajero(r, 'subir') || new ErrorRed('contenido-rechazado', 'fallo', detalle(r, 'subir'));
}

async function finalizar(x) {
  const medio = exigirMedio(x);
  const {instrucciones, token = ''} = x.subida;
  if (!instrucciones?.length || x.pub.partes.length !== instrucciones.length) throw new ErrorRed('subida-caducada', 'reabrir', 'faltan partes');
  const siguiente = {fase: 'procesar', subida: {medio, intentos: 0}, esperarMs: ESPERAS_PROCESADO_MS[0]};

  const r = await llamarRest(x, 'POST', '/videos?action=finalizeUpload',
    {finalizeUploadRequest: {video: medio, uploadToken: token, uploadedPartIds: x.pub.partes}});
  if (r.ok) return siguiente;
  const error = errorApi(r, 'finalizar');
  if (error.codigo !== 'contenido-rechazado') throw error;

  /* Rechazado. Puede ser solo que ya estaba finalizado y se perdió la respuesta anterior: lo dice el
   * estado del vídeo. Si no lo tiene, volver a subirlo es seguro porque aún no se ha publicado nada. */
  const estado = await consultarVideo(x, medio);
  if (estado.valor === 'PROCESSING' || estado.valor === 'AVAILABLE') return siguiente;
  if (estado.valor === 'PROCESSING_FAILED') throw errorProcesado(estado);
  throw new ErrorRed('subida-caducada', 'reabrir', detalle(r, 'finalizar'));
}

async function procesar(x) {
  const medio = exigirMedio(x);
  const {pub} = x;
  let estado;
  try {
    estado = await consultarVideo(x, medio);
  } catch (e) {
    /* Que no responda cuenta como una consulta más: la petición también gasta cupo. Si se tratase como un tropiezo
     * cualquiera se repetiría cada 2 segundos, sin final. */
    if (!(e instanceof ErrorRed) || e.clase !== 'reintentar') throw e;
    estado = {valor: 'SIN-RESPUESTA'};
  }
  if (estado.valor === 'AVAILABLE') return {fase: 'crear'};
  if (estado.valor === 'PROCESSING_FAILED') throw errorProcesado(estado);
  // w_member_social es de escritura y podría no bastar para consultar: se espera un poco y se publica.
  if (estado.valor === 'SIN-PERMISO') return {fase: 'crear', esperarMs: ESPERA_SIN_PERMISO_MS};

  // PROCESSING, WAITING_UPLOAD, sin respuesta o algo que no conocemos: todavía no está. Siempre con final.
  const hechas = pub.consultas + 1;
  if (hechas >= MAX_CONSULTAS || Date.now() - pub.faseDesde >= MAX_PROCESADO_MS) {
    throw new ErrorRed('proceso-sin-terminar', 'fallo', `${estado.valor} tras ${hechas} consultas`);
  }
  return {fase: 'procesar', esperarMs: ESPERAS_PROCESADO_MS[Math.min(hechas, ESPERAS_PROCESADO_MS.length - 1)]};
}

async function consultarVideo(x, medio) {
  const r = await llamarRest(x, 'GET', `/videos/${encodeURIComponent(medio)}`);
  if (r.ok) return {valor: marca(r.datos.status) || 'DESCONOCIDO', razon: r.datos.processingFailureReason};
  if (r.estado === 403) return {valor: 'SIN-PERMISO'};
  // Recién finalizado puede no aparecer todavía.
  if (r.estado === 404) return {valor: 'NO-ENCONTRADO'};
  throw errorApi(r, 'consultar');
}

// La razón va solo al registro interno: es texto de LinkedIn y la ventana no lo enseña.
function errorProcesado({razon}) {
  return new ErrorRed('proceso-fallido', 'fallo', textoDe(razon).slice(0, 200));
}

async function crear(x) {
  const medio = exigirMedio(x);
  exigirCampos(x);
  // Sin este aviso previo, un corte a mitad podría acabar en dos posts iguales.
  if (typeof x.antesDeCrear !== 'function') throw new TypeError('linkedin.avanzar: falta antesDeCrear');
  const post = cuerpoDelPost(x, medio);
  await x.antesDeCrear();

  let r;
  try {
    r = await llamarRest(x, 'POST', '/posts', post, ESPERA_CREAR_MS);
  } catch (e) {
    // La petición salió y no hay respuesta que leer: puede estar publicado. Nunca se repite solo.
    throw new ErrorRed('resultado-desconocido', 'dudoso', `crear ${e.codigo || e.name}`);
  }

  if (r.ok) {
    const id = leerIdPost(r.cabeceras.get('x-restli-id'));
    if (id) return {fase: 'publicado', publicado: true, idExterno: id, url: `https://www.linkedin.com/feed/update/${id}/`};
    // 201 es «creado»: está publicado aunque no sepamos enlazarlo. Con otro 2xx no se puede afirmar.
    if (r.estado === 201) return {fase: 'publicado', publicado: true, aviso: 'sin-enlace'};
    throw new ErrorRed('resultado-desconocido', 'dudoso', `crear ${r.estado} sin id`);
  }
  if (r.estado >= 500 || r.estado === 408) throw new ErrorRed('resultado-desconocido', 'dudoso', detalle(r, 'crear'));

  // A partir de aquí LinkedIn lo ha rechazado: seguro que no se ha publicado.
  if (menciona(r.datos, 'MEDIA_ASSET_PROCESSING_FAILED')) throw new ErrorRed('proceso-fallido', 'fallo', detalle(r, 'crear'));
  if (r.estado === 409 || menciona(r.datos, 'MEDIA_ASSET_WAITING_UPLOAD')) {
    /* El fichero aún no está listo: pasa con lo que no se ha podido consultar (imágenes o un 403 en vídeo). O un 409,
     * que LinkedIn documenta como conflicto de escritura: no ha creado nada y pide repetir la petición. */
    const intentos = (x.subida.intentos || 0) + 1;
    if (intentos >= MAX_INTENTOS_CREAR) throw new ErrorRed('proceso-sin-terminar', 'fallo', detalle(r, 'crear'));
    return {fase: 'crear', subida: {medio, intentos}, esperarMs: ESPERAS_PROCESADO_MS[Math.min(intentos, ESPERAS_PROCESADO_MS.length - 1)]};
  }
  // No figura en la documentación: LinkedIn rechaza con 422 un post igual a otro reciente del mismo autor.
  if (r.estado === 422 && /duplicate/i.test(`${r.datos.code} ${r.datos.message}`)) {
    throw new ErrorRed('publicacion-duplicada', 'fallo', detalle(r, 'crear'));
  }
  throw errorApi(r, 'crear');
}

function cuerpoDelPost({autor, pub, pieza}, medio) {
  const {titulo, texto, privacidad} = pub.campos;
  const media = {id: medio};
  // LinkedIn no enseña título en las imágenes: ahí el que se escribió va como texto alternativo.
  if (textoDe(titulo)) media[pieza.tipo === 'video' ? 'title' : 'altText'] = textoDe(titulo);
  return {
    author: autor,
    commentary: aComentario(texto),
    visibility: privacidad,
    distribution: {feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: []},
    content: {media},
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };
}

// El id llega en una cabecera, a veces con los dos puntos codificados. Va a un enlace: se comprueba.
function leerIdPost(cabecera) {
  const id = (cabecera || '').trim().replace(/%3A/gi, ':');
  return POST.test(id) ? id : '';
}

// ---------------------------------------------------------------------------------------------
// Llamadas y errores

const conToken = credenciales => ({Authorization: `Bearer ${credenciales.access}`});

/* Toda llamada tiene plazo: una que se quede colgada perdería el turno sin dejar rastro. El cuerpo se lee
 * siempre, porque uno sin leer ocupa una de las seis conexiones que permite Workers. */
async function llamar(f, url, init, {hosts, limiteMs = ESPERA_JSON_MS}) {
  const respuesta = await pedir(f, url, {...init, signal: init.signal ?? AbortSignal.timeout(limiteMs)}, {hosts});
  return {ok: respuesta.ok, estado: respuesta.status, cabeceras: respuesta.headers, datos: await leerJSON(respuesta)};
}

function llamarRest({f, credenciales}, method, ruta, cuerpo, limiteMs) {
  const headers = {...conToken(credenciales), 'Linkedin-Version': LINKEDIN_VERSION, 'X-Restli-Protocol-Version': '2.0.0'};
  const init = {method, headers};
  if (cuerpo) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(cuerpo);
  }
  return llamar(f, `${API}/rest${ruta}`, init, {hosts: HOSTS_API, limiteMs});
}

function errorPasajero(r, paso) {
  if (r.estado === 429) return new ErrorRed('limite-diario', 'limite', detalle(r, paso));
  if (r.estado >= 500 || r.estado === 408) return new ErrorRed('linkedin-no-disponible', 'reintentar', detalle(r, paso));
  return null;
}

// Solo para respuestas de api.linkedin.com: es lo único que puede decir que el token ya no vale.
function errorApi(r, paso) {
  if (r.estado === 401) return new ErrorRed('conexion-caducada', 'reconectar', detalle(r, paso));
  // Los permisos se comprobaron al conectar: esto es de la app o de la cuenta, y reconectar no lo arregla.
  if (r.estado === 403) return new ErrorRed('permiso-denegado', 'fallo', detalle(r, paso));
  if (r.estado === 426) return new ErrorRed('version-retirada', 'fallo', detalle(r, paso));
  return errorPasajero(r, paso) || new ErrorRed('contenido-rechazado', 'fallo', detalle(r, paso));
}

function errorOAuth(r, paso) {
  return errorPasajero(r, paso) || new ErrorRed('autorizacion-rechazada', 'fallo', detalleOAuth(r, paso));
}

// Códigos tipo ACCESS_DENIED o PROCESSING. Cualquier otra cosa se descarta: no se copia texto ajeno.
const marca = valor => (typeof valor === 'string' && /^\w{1,60}$/.test(valor) ? valor : '');
const codigos = datos => [datos.code, ...(Array.isArray(datos.errorDetails?.inputErrors) ? datos.errorDetails.inputErrors.map(e => e?.code) : [])]
  .map(marca).filter(Boolean);
const detalle = (r, paso) => [paso, r.estado, ...codigos(r.datos)].join(' ').slice(0, 200);
const detalleOAuth = (r, paso) => [paso, r.estado, marca(r.datos.error)].filter(Boolean).join(' ');

// La documentación llama «mensaje» a estos códigos y no aclara en qué campo llegan: se miran los dos.
function menciona(datos, codigo) {
  return codigos(datos).includes(codigo) || String(datos.message || '').includes(codigo);
}
