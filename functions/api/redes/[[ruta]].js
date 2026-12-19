/* Exportador a redes · /api/redes/*. Todo lo que usa la ventana /publicar/.
 *
 *   GET  estado?cliente=&pieza=     clientes, redes disponibles, cuentas, pieza y últimas publicaciones
 *   GET  piezas?cliente=&q=         piezas publicables de ese cliente: 40 como mucho, y `hayMas` si hay otras
 *   POST conectar                   {red, cliente, pieza?, conexion?, acepto:true} → {url} para ir a la red
 *   GET  <red>/callback             vuelta de la red. Acaba SIEMPRE en 303 a /publicar/
 *   POST destinos                   {destino, activo, forzar?}
 *   POST publicar                   {pieza, destino, titulo, texto, privacidad, infantil, sintetico, certifico:true, repetir?}
 *   POST avanzar                    {publicacion} → da un paso de la subida
 *   POST resolver                   {publicacion, accion:'publicado' | 'descartar'}
 *   POST desconectar                {conexion}
 *
 * El middleware deja pasar /api/redes/ sin mirar la sesión (si no, el `code` de una vuelta con la sesión
 * caducada acabaría guardado en la tabla de accesos). Por eso se comprueba todo aquí, en este orden:
 * host, sesión, Origin y cuerpo, permiso sobre el cliente, piloto, secretos.
 *
 * Retirar lo propio se puede siempre: quien conectó una cuenta la desactiva y la desconecta aunque ya no gestione el
 * cliente. Un superusuario desconecta cualquiera, para cuando esa persona ya no está. La sesión de agente, nada.
 *
 * El cliente de una conexión, un destino o una publicación sale siempre de su fila, nunca del cuerpo. Lo que
 * no existe, lo que es de otro cliente y lo que no se puede ver dan el mismo 404.
 *
 * Errores: {ok:false, error, mensaje}. `error` es el código que traduce la ventana. Ni tokens, ni URI de subida,
 * ni textos de la red salen en respuestas o registros.
 *
 * Pruebas: data.proveedores, data.fetchImpl y data.sessionInfo sustituyen a los reales.
 */
import {SUPERUSUARIOS, sessionInfo} from '../../_auth.js';
import {ErrorRed, aleatorio, correo, medirPieza, sha256} from '../../_redes-comun.js';
import {ErrorCifrado, hayClave} from '../../_redes-cifrado.js';
import {clienteMapeado, clientesPublicables, emailPuedeGestionar, pilotoAdmite, puedeGestionar} from '../../_redes-permisos.js';
import * as datos from '../../_redes.js';
import {youtube} from '../../_redes-youtube.js';
import {linkedin} from '../../_redes-linkedin.js';
import {cargarIndice, evaluarPieza, listarPublicables, versionesDe} from '../../_pieza-cliente.js';
import MAPEO from '../../../data/clientes-mapeo.json' with {type: 'json'};

const ORIGEN = 'https://admira.studio';
const CUERPO_MAX = 32 * 1024;
const RENOVAR_ANTES_MS = 5 * 60 * 1000;
const MARGEN_TURNO_MS = 5 * 1000;
const MAX_PIEZAS = 40;
const ID_PIEZA = /^[A-Za-z0-9_-]{1,80}$/;
const PROVEEDORES = {youtube, linkedin};
const PROXIMAMENTE = {red: 'linkedin-pagina', nombre: 'Página de LinkedIn', disponible: false, motivo: 'proximamente', proximamente: true};

// Dónde puede la persona retirar el permiso por su cuenta cuando no lo hemos podido retirar nosotros.
const ENLACE_PERMISOS = {
  youtube: 'https://myaccount.google.com/connections',
  linkedin: 'https://www.linkedin.com/psettings/permitted-services',
};

// ---------------------------------------------------------------------------------------------
// Códigos de error: estado HTTP y mensaje breve. La ventana tiene los suyos, en español e inglés.

const CODIGOS = {
  'host-no-admitido': [403, 'Abre esta página en admira.studio.'],
  'sesion-requerida': [401, 'Inicia sesión en Admira Studio.'],
  'origen-no-valido': [403, 'La petición no viene de Admira Studio.'],
  'tipo-no-admitido': [415, 'Se esperaba JSON.'],
  'cuerpo-demasiado-grande': [413, 'La petición es demasiado grande.'],
  'json-no-valido': [400, 'La petición no se entiende.'],
  'peticion-no-valida': [400, 'Falta un dato o no es válido.'],
  'metodo-no-admitido': [405, 'Método no admitido.'],
  'no-existe': [404, 'No existe o no tienes acceso.'],
  'sin-permiso': [403, 'No tienes permiso para publicar en nombre de ese cliente.'],
  'permisos-no-disponibles': [503, 'Ahora no se pueden comprobar los permisos. Vuelve a intentarlo.'],
  'base-no-disponible': [503, 'Servicio no disponible. Vuelve a intentarlo.'],
  'cifrado-no-configurado': [503, 'Falta configurar el servidor para conectar cuentas.'],
  'red-no-configurada': [503, 'Esa red está pendiente de configurar.'],
  'piloto-cerrado': [503, 'Esa red aún no está abierta para este cliente.'],
  'red-no-admitida': [422, 'Esa red no está disponible.'],
  'cliente-sin-mapear': [422, 'Ese cliente no tiene reglas para saber qué piezas son suyas.'],
  'falta-aceptar': [422, 'Hay que aceptar los términos y la privacidad.'],
  'falta-certificar': [422, 'Hay que certificar los derechos de la pieza.'],
  campos: [422, 'Revisa los campos marcados.'],
  'pieza-no-existe': [404, 'La pieza no está en el Stock.'],
  'pieza-de-otro-cliente': [403, 'La pieza es de otro cliente.'],
  'pieza-importada': [422, 'Las piezas importadas no se pueden publicar.'],
  'origen-desconocido': [422, 'No se sabe de dónde sale la pieza.'],
  'formato-no-admitido': [422, 'La red no admite ese formato.'],
  'pieza-no-admitida': [422, 'La pieza no se puede publicar.'],
  red: [502, 'No se ha podido conectar. Vuelve a intentarlo.'],
  'stock-no-disponible': [502, 'El Stock no responde. Vuelve a intentarlo.'],
  'cuenta-en-otro-cliente': [409, 'Esa cuenta ya está activa en otro cliente.'],
  'destino-inactivo': [409, 'Antes hay que confirmar esa cuenta.'],
  'conexion-caducada': [409, 'Hay que volver a conectar la cuenta.'],
  'accion-no-valida': [409, 'Esa publicación ya no admite la acción.'],
  'tope-diario': [429, 'Se ha llegado al máximo de publicaciones de hoy.'],
  'error-interno': [500, 'Ha fallado algo en el servidor.'],
};

// Corta la petición con un código de la tabla. `extra` se añade a la respuesta.
class Rechazo extends Error {
  constructor(codigo, extra = {}) {
    super(codigo);
    this.codigo = codigo;
    this.extra = extra;
  }
}

const CABECERAS = {'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'};
const responder = (cuerpo, status = 200, cabeceras = {}) => Response.json(cuerpo, {status, headers: {...CABECERAS, ...cabeceras}});

function responderError(codigo, extra = {}, cabeceras = {}) {
  const [status, mensaje] = CODIGOS[codigo] || [502, 'La red no ha respondido como se esperaba.'];
  return responder({ok: false, error: codigo, mensaje, ...extra}, status, cabeceras);
}

// Qué se le cuenta al navegador de cualquier fallo: siempre un código, nunca el texto del error.
function codigoDe(error) {
  if (error instanceof ErrorCifrado) return error.codigo === 'cifrado-no-configurado' ? error.codigo : 'error-interno';
  if (error instanceof Rechazo || error instanceof ErrorRed) return /^[a-z0-9-]{1,60}$/.test(error.codigo) ? error.codigo : 'error-interno';
  // Los fallos de programación no se disfrazan de «vuelve a intentarlo». Lo demás que llega aquí es D1.
  const deCodigo = [TypeError, RangeError, ReferenceError, SyntaxError].some(tipo => error instanceof tipo);
  return deCodigo ? 'error-interno' : 'base-no-disponible';
}

/* Registro de fallos. Del mensaje solo se anota el de D1 (describe la consulta, no los valores): el de un TypeError de
 * fetch o de Headers puede llevar dentro la dirección de subida o el token. El `detalle` de ErrorRed no debería llevar
 * ninguno; aun así se tapa todo lo que sea tan largo como uno. */
function registrar(donde, error) {
  const mensaje = String(error?.message || '');
  const detalle = error instanceof ErrorRed ? error.detalle : mensaje.startsWith('D1_') ? mensaje : '';
  console.error(JSON.stringify({evento: 'redes', donde, codigo: codigoDe(error), tipo: error?.name || 'Error',
    detalle: String(detalle || '').replace(/[\w.~%+/=-]{25,}/g, '…').slice(0, 200)}));
}

// ---------------------------------------------------------------------------------------------
// Entrada

const RUTAS = {
  estado: ['GET', verEstado],
  piezas: ['GET', verPiezas],
  conectar: ['POST', conectar],
  destinos: ['POST', cambiarDestino],
  publicar: ['POST', publicar],
  avanzar: ['POST', avanzar],
  resolver: ['POST', resolver],
  desconectar: ['POST', desconectar],
};

export async function onRequest(context) {
  const {request, env, data} = context;
  const url = new URL(request.url);
  const tramos = url.pathname.replace(/^\/api\/redes\/?/, '').split('/');
  const ctx = {
    request, env, url,
    origen: origenPropio(url, env),
    proveedores: data?.proveedores || PROVEEDORES,
    // Envuelto: el fetch de Workers falla si se llama como método de otro objeto.
    f: data?.fetchImpl || ((...argumentos) => fetch(...argumentos)),
    /* El trabajo que no debe quedarse a medias (subir un trozo, revocar tras borrar) sigue aunque la
     * persona cierre la pestaña. */
    completar(promesa) {
      context.waitUntil?.(promesa.catch(() => { /* quien espera la promesa ya trata el error */ }));
      return promesa;
    },
  };
  const autorizar = data?.sessionInfo || sessionInfo;

  if (tramos.length === 2 && tramos[1] === 'callback' && Object.hasOwn(ctx.proveedores, tramos[0])) {
    return request.method === 'GET' ? volver(ctx, tramos[0], autorizar) : responderError('metodo-no-admitido', {}, {Allow: 'GET'});
  }

  try {
    if (!ctx.origen) throw new Rechazo('host-no-admitido');
    const ruta = tramos.length === 1 && Object.hasOwn(RUTAS, tramos[0]) ? RUTAS[tramos[0]] : null;
    if (!ruta) throw new Rechazo('no-existe');
    const [metodo, atender] = ruta;
    if (request.method !== metodo) return responderError('metodo-no-admitido', {}, {Allow: metodo});

    ctx.sesion = await autorizar(request, env);
    if (!ctx.sesion) throw new Rechazo('sesion-requerida');
    ctx.email = correo(ctx.sesion.email);
    if (metodo === 'POST') ctx.cuerpo = await leerCuerpo(ctx);
    return await atender(ctx);
  } catch (e) {
    const codigo = codigoDe(e);
    if (!(e instanceof Rechazo)) registrar(tramos[0], e);
    return responderError(codigo, e instanceof Rechazo ? e.extra : {});
  }
}

/* Un solo origen. `www`, pages.dev y las vistas previas comparten base de datos con producción, pero la sesión y
 * las direcciones de vuelta registradas en las redes son solo de admira.studio. */
function origenPropio(url, env) {
  if (url.origin === ORIGEN) return ORIGEN;
  const desarrollo = env?.REDES_DESARROLLO === '1' && url.protocol === 'http:' && url.hostname === 'localhost';
  return desarrollo ? url.origin : null;
}

// Otra web puede hacer que el navegador envíe la cookie, pero no puede poner nuestro Origin ni pedir JSON sin permiso.
async function leerCuerpo({request, origen}) {
  if (request.headers.get('Origin') !== origen) throw new Rechazo('origen-no-valido');
  const tipo = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (tipo !== 'application/json') throw new Rechazo('tipo-no-admitido');
  if (Number(request.headers.get('Content-Length')) > CUERPO_MAX) throw new Rechazo('cuerpo-demasiado-grande');

  // Content-Length lo escribe quien llama: se cuenta lo que llega de verdad.
  let texto = '', leidos = 0;
  const decodificador = new TextDecoder();
  const lector = request.body?.getReader();
  while (lector) {
    const {done, value} = await lector.read();
    if (done) break;
    leidos += value.byteLength;
    if (leidos > CUERPO_MAX) {
      await lector.cancel();
      throw new Rechazo('cuerpo-demasiado-grande');
    }
    texto += decodificador.decode(value, {stream: true});
  }
  let cuerpo;
  try { cuerpo = JSON.parse(texto + decodificador.decode()); } catch { throw new Rechazo('json-no-valido'); }
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) throw new Rechazo('json-no-valido');
  return cuerpo;
}

// ---------------------------------------------------------------------------------------------
// Comprobaciones comunes

// Si el directorio no se puede leer no se sabe si tiene permiso: 503, nunca «sin permiso» ni «adelante».
async function permiso(consulta) {
  try {
    return await consulta();
  } catch (e) {
    registrar('permisos', e);
    throw new Rechazo('permisos-no-disponibles');
  }
}

const clientesDe = ({sesion, env}) => permiso(() => clientesPublicables(sesion, env));

// Cliente que llega en la petición: 403 si no es suyo, 422 si lo es pero no está en el mapeo.
function exigirCliente(permitidos, cliente) {
  if (permitidos !== null && !permitidos.includes(cliente)) throw new Rechazo('sin-permiso');
  if (!clienteMapeado(cliente)) throw new Rechazo('cliente-sin-mapear');
}

// Fila que llega por su id: sin permiso sobre su cliente responde igual que si no existiera.
async function exigirFila({sesion, env}, fila, cliente) {
  if (!fila || !await permiso(() => puedeGestionar(sesion, env, cliente))) throw new Rechazo('no-existe');
  return fila;
}

// Por qué no se puede usar una red con ese cliente, o '' si se puede.
function impedimento({env, proveedores}, red, cliente) {
  if (!Object.hasOwn(proveedores, red)) return 'red-no-admitida';
  if (!pilotoAdmite(env, red, cliente)) return 'piloto-cerrado';
  if (!proveedores[red].configurado(env)) return 'red-no-configurada';
  if (!hayClave(env)) return 'cifrado-no-configurado';
  return '';
}

function exigirRed(ctx, red, cliente) {
  const motivo = impedimento(ctx, red, cliente);
  if (motivo) throw new Rechazo(motivo);
  return ctx.proveedores[red];
}

const superusuario = ({sesion, email}) => !sesion.agent && SUPERUSUARIOS.includes(email);
const propia = ({sesion, email}, conexion) => !sesion.agent && conexion?.conectadaPor === email;

/* Una cuenta no sobrevive a quien la conectó: si esa persona ya no puede gestionar el cliente, los demás dejan de
 * publicar con su autorización y hay que volver a conectarla. */
async function titularAutorizado({env, email}, conexion) {
  if (conexion.conectadaPor === email) return true;  // su permiso se acaba de comprobar
  return permiso(() => emailPuedeGestionar(conexion.conectadaPor, env, conexion.cliente));
}

const idPieza = valor => (typeof valor === 'string' && ID_PIEZA.test(valor) ? valor : null);

// ---------------------------------------------------------------------------------------------
// GET estado y GET piezas

async function verEstado(ctx) {
  const {env, email, url, proveedores} = ctx;
  const permitidos = await clientesDe(ctx), ninguno = permitidos !== null && !permitidos.length;
  const todos = await datos.listarClientes(env, null);
  const clientes = todos.filter(c => permitidos === null || permitidos.includes(c.id));
  const ajenas = await conexionesAjenas(ctx, clientes);
  // Sin ningún cliente solo se entra para retirar lo que se conectó.
  if (ninguno && !ajenas.length) throw new Rechazo('sin-permiso');
  const pedido = url.searchParams.get('cliente') || '';
  if (pedido) exigirCliente(permitidos, pedido);

  const vista = await verPieza(ctx, {pedida: (!ninguno && url.searchParams.get('pieza')) || '', clientes, pedido, nombres: nombresDe(todos)});
  const {cliente} = vista;
  const [conexiones, publicaciones, administrar] = await Promise.all([
    cliente ? datos.listarConexiones(env, {cliente, email}) : [],
    cliente ? datos.listarPublicaciones(env, {cliente, email}) : [],
    superusuario(ctx) ? datos.listarNoVisibles(env, {cliente, email, elegibles: todos.map(c => c.id)}) : [],
  ]);

  const redes = Object.keys(proveedores).map(red => {
    const motivo = cliente ? impedimento(ctx, red, cliente) : 'falta-cliente';
    return {red, nombre: proveedores[red].nombre, disponible: !motivo, motivo};
  });
  return responder({ok: true, email, clientes, cliente, redes: [...redes, PROXIMAMENTE], conexiones, ajenas, administrar,
    pieza: vista.pieza, piezaError: vista.error, versiones: vista.versiones, publicaciones});
}

/* Cuentas que conectó esta persona en clientes que ya no gestiona: solo lo justo para reconocerlas y desconectarlas.
 * Sin esto, su autorización se quedaría guardada y nadie se la enseñaría. */
async function conexionesAjenas({env, email, sesion}, clientes) {
  if (sesion.agent) return [];
  // Se compara con los que puede elegir, no con sus permisos: un cliente borrado del censo no sale en la lista.
  return (await datos.listarConexionesPropias(env, {email})).filter(c => !clientes.some(x => x.id === c.cliente));
}

/* La pieza y el cliente con el que se abre la ventana: el pedido, el único que tiene la persona, o el que se deduce
 * de la pieza si es de los suyos. Si nada lo decide, vacío: lo elige la persona. Que falle el Stock no impide ver las
 * cuentas ni las publicaciones; se dice en `piezaError`. */
async function verPieza({f}, {pedida, clientes, pedido, nombres}) {
  let cliente = pedido || (clientes.length === 1 ? clientes[0].id : '');
  if (!pedida) return {cliente, pieza: null, error: '', versiones: []};
  const id = idPieza(pedida);
  if (!id) return {cliente, pieza: null, error: 'pieza-no-existe', versiones: []};

  let items;
  try {
    items = await cargarIndice(f);
  } catch (e) {
    if (!(e instanceof ErrorRed)) throw e;
    registrar('estado', e);
    return {cliente, pieza: null, error: codigoDe(e), versiones: []};
  }
  const opciones = {mapeo: MAPEO, nombres};
  let pieza = evaluarPieza(items, id, cliente, opciones);
  if (!pieza) return {cliente, pieza: null, error: 'pieza-no-existe', versiones: []};
  if (!cliente && clientes.some(c => c.id === pieza.sugerido)) {
    cliente = pieza.sugerido;
    pieza = evaluarPieza(items, id, cliente, opciones);
  }
  const versiones = versionesDe(items, id).map(v => ({...v, publicable: Boolean(evaluarPieza(items, v.id, cliente, opciones)?.publicable)}));
  return {cliente, pieza, error: '', versiones};
}

/* Los nombres ayudan a saber de quién es una pieza. Se pasan los de todos los clientes, no solo los que ve la persona:
 * con menos, una pieza de otro cliente podría pasar por genérica. */
const nombresDe = clientes => Object.fromEntries(clientes.map(c => [c.id, c.nombre]));

async function verPiezas(ctx) {
  const {env, f, url} = ctx;
  const cliente = url.searchParams.get('cliente') || '';
  exigirCliente(await clientesDe(ctx), cliente);
  const q = (url.searchParams.get('q') || '').slice(0, 200);
  const nombres = nombresDe(await datos.listarClientes(env, null));
  // Se pide una de más para saber si la lista está completa.
  const piezas = listarPublicables(await cargarIndice(f), {cliente, q, limite: MAX_PIEZAS + 1, mapeo: MAPEO, nombres});
  return responder({ok: true, piezas: piezas.slice(0, MAX_PIEZAS), hayMas: piezas.length > MAX_PIEZAS});
}

// ---------------------------------------------------------------------------------------------
// Conectar y volver

const redireccion = (origen, red) => `${origen}/api/redes/${red}/callback`;
const sesionCompleta = sesion => typeof sesion?.sid === 'string' && sesion.sid.length >= 8;

async function conectar(ctx) {
  const {env, sesion, email, cuerpo, origen} = ctx;
  // Sin sid, el estado de la vuelta solo quedaría atado al email. Volver a entrar da una sesión con sid.
  if (!sesionCompleta(sesion)) throw new Rechazo('sesion-requerida');
  const {red, cliente} = cuerpo;
  exigirCliente(await clientesDe(ctx), cliente);
  if (cuerpo.acepto !== true) throw new Rechazo('falta-aceptar');
  if (typeof red !== 'string') throw new Rechazo('red-no-admitida');
  const proveedor = exigirRed(ctx, red, cliente);
  const pieza = cuerpo.pieza ? idPieza(cuerpo.pieza) : '';
  if (pieza === null) throw new Rechazo('peticion-no-valida');

  let titularEsperado = '';
  if (cuerpo.conexion) {
    const conexion = await datos.cargarConexion(env, {conexion: cuerpo.conexion, email});
    if (!conexion || conexion.cliente !== cliente || conexion.red !== red) throw new Rechazo('no-existe');
    titularEsperado = conexion.titular;
  }
  const verificador = aleatorio(32);
  const {state} = await datos.crearEstado(env, {email, sid: sesion.sid, cliente, red, pieza, titularEsperado, verificador});
  const url = proveedor.autorizar({env, state, reto: await sha256(verificador), redireccion: redireccion(origen, red)});
  return responder({ok: true, url});
}

/* La dirección de vuelta lleva el `code`, así que nunca se responde con una página: siempre 303 a una dirección limpia.
 * Cliente y pieza salen del estado guardado, no de la dirección. */
async function volver(ctx, red, autorizar) {
  const ir = parametros => new Response(null, {status: 303, headers: {...CABECERAS,
    Location: `${ctx.origen || ORIGEN}/publicar/?${new URLSearchParams(Object.entries(parametros).filter(([, valor]) => valor))}`}});
  let contexto = {};
  try {
    if (!ctx.origen) return ir({error: 'host-no-admitido'});
    ctx.sesion = await autorizar(ctx.request, ctx.env);
    if (!sesionCompleta(ctx.sesion)) return ir({error: 'sesion'});
    ctx.email = correo(ctx.sesion.email);
    // Antes de gastar el estado: sin clave no se puede leer el verificador ni guardar nada.
    if (!hayClave(ctx.env)) return ir({error: 'cifrado-no-configurado'});

    const estado = await datos.consumirEstado(ctx.env, {state: ctx.url.searchParams.get('state'), red, email: ctx.email, sid: ctx.sesion.sid});
    if (!estado) return ir({error: 'estado'});
    contexto = {cliente: estado.cliente, pieza: estado.pieza};
    await ctx.completar(guardarVuelta(ctx, red, estado));
    return ir({...contexto, conectado: red});
  } catch (e) {
    if (!(e instanceof Rechazo)) registrar('callback', e);
    return ir({...contexto, error: codigoDe(e)});
  }
}

async function guardarVuelta(ctx, red, estado) {
  const {env, f, url, sesion, email, origen} = ctx;
  const {cliente, titularEsperado, verificador} = estado;

  const rechazo = url.searchParams.get('error');
  if (rechazo) {
    if (/denied|cancel/i.test(rechazo)) throw new Rechazo('cancelado');
    // Otro motivo suele ser de configuración (permiso sin producto aprobado…): que no parezca que canceló.
    console.error(JSON.stringify({evento: 'redes', donde: 'callback', red, rechazo: rechazo.replace(/[^\w.-]/g, '').slice(0, 60)}));
    throw new Rechazo('autorizacion-rechazada');
  }
  const code = url.searchParams.get('code');
  if (!code) throw new Rechazo('autorizacion-rechazada');

  // Han podido pasar diez minutos: el permiso y el piloto se vuelven a mirar.
  if (!await permiso(() => puedeGestionar(sesion, env, cliente))) throw new Rechazo('sin-permiso');
  const proveedor = exigirRed(ctx, red, cliente);

  const canje = await proveedor.canjear({env, code, verificador, redireccion: redireccion(origen, red)}, f);
  // Google deja desmarcar permisos. No se revoca: tumbaría otras conexiones válidas de la misma cuenta.
  if (!proveedor.permisos.every(p => canje.permisos?.includes(p))) throw new Rechazo('permisos-incompletos');
  const {titular, destinos} = await proveedor.identificar({credenciales: canje}, f);
  await datos.guardarConexion(env, {cliente, red, email, titular, destinos, canje, titularEsperado});
}

// ---------------------------------------------------------------------------------------------
// Cuentas

async function cambiarDestino(ctx) {
  const {env, email, cuerpo} = ctx;
  if (typeof cuerpo.activo !== 'boolean') throw new Rechazo('peticion-no-valida');
  const acceso = await datos.cargarDestino(env, {destino: cuerpo.destino, email});
  const retiraLoSuyo = !cuerpo.activo && propia(ctx, acceso?.conexion);
  if (!retiraLoSuyo) await exigirFila(ctx, acceso, acceso?.destino.cliente);
  const forzar = cuerpo.forzar === true;
  if (forzar && !superusuario(ctx)) throw new Rechazo('sin-permiso');

  const sinDueno = cuerpo.activo && !forzar ? await activasSinDueno(ctx, acceso.destino.id) : [];
  const r = await datos.activarDestino(env, {destino: acceso.destino.id, activo: cuerpo.activo, email, forzar, sinDueno});
  if (!r.ok) throw new Rechazo(r.error);
  const {id, tipo, nombre, avatar, url} = acceso.destino;
  return responder({ok: true, destino: {id, tipo, nombre, avatar, url, activo: cuerpo.activo}});
}

/* La misma cuenta, activa en otro cliente por alguien que ya no puede gestionarlo: allí no se puede usar, así que no
 * impide activarla aquí. */
async function activasSinDueno({env}, destino) {
  const generaciones = [];
  for (const {generacion, cliente, conectadaPor} of await datos.activasEnOtroCliente(env, {destino})) {
    if (!await permiso(() => emailPuedeGestionar(conectadaPor, env, cliente))) generaciones.push(generacion);
  }
  return generaciones;
}

async function desconectar(ctx) {
  const {env, email, cuerpo} = ctx, cualquiera = superusuario(ctx);
  const conexion = await datos.cargarConexion(env, {conexion: cuerpo.conexion, email, cualquiera});
  if (!conexion || !(cualquiera || propia(ctx, conexion))) await exigirFila(ctx, conexion, conexion?.cliente);
  const {revocado, motivo} = await ctx.completar(borrarYRevocar(ctx, conexion));
  return responder({ok: true, revocado, motivo, enlace: ENLACE_PERMISOS[conexion.red] || ''});
}

/* Primero se borra lo nuestro y después se retira el permiso en la red: si fallase al revés, quedaría una conexión
 * que parece buena y no lo es. Retirar el permiso es lo mejor que se puede, no una condición: la cuenta ya está
 * desconectada, y si no sale se da el enlace para hacerlo a mano. */
async function borrarYRevocar({env, f, proveedores}, conexion) {
  let credenciales = null;
  if (hayClave(env)) {
    try { credenciales = await datos.abrirCredenciales(env, {conexion}); } catch (e) { registrar('desconectar', e); }
  }
  if (!await datos.desconectar(env, {conexion: conexion.id, cliente: conexion.cliente})) throw new Rechazo('no-existe');

  const {red, cuentaHash, id} = conexion;
  const manual = {revocado: false, motivo: 'retirar-a-mano'};
  const proveedor = Object.hasOwn(proveedores, red) ? proveedores[red] : null;
  if (!credenciales || !proveedor?.configurado(env)) return manual;
  /* Sin la huella de la cuenta no se sabe a quién más dejaría sin servicio: no se retira. LinkedIn nunca la da, ni
   * permite retirar el permiso desde aquí; lo hace la persona con el enlace. */
  if (!cuentaHash) return manual;
  try {
    // Google revoca por cuenta, no por conexión: dejaría sin servicio a otros clientes con la misma cuenta.
    if (await datos.hayOtrasConexiones(env, {red, cuentaHash, excepto: id})) return {revocado: false, motivo: 'otras-conexiones'};
    return await proveedor.revocar({env, credenciales}, f) ? {revocado: true, motivo: ''} : manual;
  } catch (e) {
    registrar('desconectar', e);
    return manual;
  }
}

// ---------------------------------------------------------------------------------------------
// Publicar

async function publicar(ctx) {
  const {env, f, email, cuerpo} = ctx;
  const acceso = await datos.cargarDestino(env, {destino: cuerpo.destino, email});
  await exigirFila(ctx, acceso, acceso?.destino.cliente);
  const {destino, conexion} = acceso;
  const proveedor = exigirRed(ctx, destino.red, destino.cliente);
  if (cuerpo.certifico !== true) throw new Rechazo('falta-certificar');
  if (!destino.activo) throw new Rechazo('destino-inactivo');
  if (!await titularAutorizado(ctx, conexion)) {
    await datos.marcarReconectar(env, {conexion: conexion.id, generacion: conexion.generacion});
    throw new Rechazo('conexion-caducada');
  }
  if (conexion.estado !== 'activa') throw new Rechazo('conexion-caducada');

  const pieza = await elegirPieza(ctx, destino.cliente, proveedor);
  const campos = {titulo: cuerpo.titulo ?? '', texto: cuerpo.texto ?? '', privacidad: cuerpo.privacidad,
    infantil: cuerpo.infantil, sintetico: cuerpo.sintetico, duracion: pieza.duracion ?? null};
  const errores = validarCampos(proveedor, pieza, campos);
  if (errores.length) throw new Rechazo('campos', {campos: errores});

  const {resultado, publicacion} = await datos.insertarPublicacion(env, {destino: destino.id, email, campos,
    pieza: {id: pieza.id, url: pieza.url, mime: pieza.mime, bytes: pieza.bytes},
    repetir: typeof cuerpo.repetir === 'string' ? cuerpo.repetir : ''});
  if (resultado === 'creada') return responder({ok: true, publicacion}, 201);
  if (resultado === 'existente') return responder({ok: true, existente: true, publicacion});
  throw new Rechazo(resultado);
}

// Del navegador solo se acepta el id. Todo lo demás sale del Stock, y el tamaño y el tipo, del propio fichero.
async function elegirPieza({env, f, cuerpo}, cliente, proveedor) {
  const id = idPieza(cuerpo.pieza);
  if (!id) throw new Rechazo('pieza-no-existe');
  const nombres = nombresDe(await datos.listarClientes(env, null));
  const pieza = evaluarPieza(await cargarIndice(f), id, cliente, {mapeo: MAPEO, nombres});
  if (!pieza) throw new Rechazo('pieza-no-existe');
  if (!pieza.publicable) throw new Rechazo(pieza.motivo || 'pieza-no-admitida');

  const {bytes, mime} = await medirPieza(f, pieza.url);
  const tipo = mime.startsWith('video/') ? 'video' : mime.startsWith('image/') ? 'imagen' : '';
  if (!proveedor.tipos.includes(tipo)) throw new Rechazo('formato-no-admitido');
  return {...pieza, bytes, mime, tipo};
}

/* → [{campo, error}]. Primero los tipos: convertir lo que llega publicaría algo que nadie escribió. La privacidad se
 * exige aquí además de en el proveedor, porque YouTube publica en abierto si no se le dice nada. */
function validarCampos(proveedor, {tipo, mime, bytes, duracion, ancho, alto}, campos) {
  const errores = [
    ...['titulo', 'texto', 'privacidad'].filter(c => ![undefined, null].includes(campos[c]) && typeof campos[c] !== 'string'),
    ...['infantil', 'sintetico'].filter(c => ![undefined, null, true, false].includes(campos[c])),
  ].map(campo => ({campo, error: 'no-valido'}));
  if (errores.length) return errores;
  errores.push(...proveedor.validar({pieza: {tipo, mime, bytes, duracion, ancho, alto}, campos}));
  if (!campos.privacidad && !errores.some(e => e.campo === 'privacidad')) errores.push({campo: 'privacidad', error: 'obligatorio'});
  return errores;
}

async function resolver(ctx) {
  const {env, cuerpo} = ctx;
  const publicacion = await cargarPublicacion(ctx);
  if (!await datos.resolverDudosa(env, {publicacion: publicacion.id, accion: cuerpo.accion})) throw new Rechazo('accion-no-valida');
  return responderPublicacion(ctx, publicacion.id);
}

async function cargarPublicacion(ctx) {
  const publicacion = await datos.cargarPublicacion(ctx.env, {publicacion: ctx.cuerpo.publicacion, email: ctx.email});
  return exigirFila(ctx, publicacion, publicacion?.cliente);
}

async function responderPublicacion({env, email}, id) {
  const publicacion = await datos.cargarPublicacion(env, {publicacion: id, email});
  if (!publicacion) throw new Rechazo('no-existe');
  return responder({ok: true, publicacion: publicacion.vista, esperar_ms: publicacion.vista.esperar_ms});
}

// ---------------------------------------------------------------------------------------------
// Avanzar

/* El navegador repite esta llamada y cada vez se da UN paso. Que un paso falle no es un error de la petición: queda
 * anotado en la publicación y la ventana lo lee de ahí. Solo hay error HTTP cuando no se ha podido ni intentar. */
async function avanzar(ctx) {
  const {env} = ctx;
  const {id, estado, red, cliente} = await cargarPublicacion(ctx);
  if (estado !== 'en_curso') return responderPublicacion(ctx, id);
  const proveedor = exigirRed(ctx, red, cliente);

  const turno = await datos.tomarTurno(env, {publicacion: id});
  if (turno !== null) await ctx.completar(darPaso(ctx, proveedor, id, turno));
  return responderPublicacion(ctx, id);
}

async function darPaso(ctx, proveedor, id, turno) {
  const {env} = ctx;
  const nuestro = {publicacion: id, turno};
  let carga = null, paso;
  try {
    carga = await datos.cargarParaAvanzar(env, nuestro);
    if (!carga) {
      await datos.cerrarNoCargable(env, nuestro);
      return;
    }
    paso = await ejecutarPaso(ctx, proveedor, carga, nuestro);
  } catch (e) {
    registrar('avanzar', e);
    // Lo que no es de la publicación (falta la clave, no se leen los permisos) no la toca: se suelta y se dice.
    if (e instanceof ErrorCifrado || e instanceof Rechazo) {
      await datos.soltarTurno(env, nuestro);
      throw e;
    }
    await datos.anotarError(env, {...nuestro, error: e, aperturaContada: carga?.aperturaContada === true});
    if (carga && e.clase === 'reconectar') {
      await datos.marcarReconectar(env, {conexion: carga.conexion.id, generacion: carga.conexion.generacion});
    }
    return;
  }
  if (!paso) {
    await datos.soltarTurno(env, nuestro);
    return;
  }
  /* El paso ya ocurrió en la red. Si D1 falla justo ahora se intenta otra vez, porque perder un «publicado» obliga a
   * preguntar a la persona. No pasa por anotarError: diría que falló algo que salió bien. */
  const guardar = async () => {
    const guardado = await datos.guardarPaso(env, {carga, paso});
    // El turno ya no es nuestro, pero el vídeo o el post existe: si la fila se cerró como fallida, era mentira.
    if (!guardado && (paso.publicado || paso.idExterno)) await datos.anotarPublicadoTarde(env, {publicacion: id, paso});
  };
  try {
    await guardar();
  } catch (e) {
    registrar('guardar-paso', e);
    await guardar();
  }
}

/* El mismo fetch, pero nada pasa del turno: después ya no se podría apuntar y otra pestaña podría estar con lo mismo.
 * Cada llamada tiene además su plazo; este es el de todas juntas (renovar, preguntar, leer, enviar y, si hay un 401,
 * repetir). */
function dentroDelTurno(f, turno) {
  const limite = AbortSignal.timeout(Math.max(0, turno - MARGEN_TURNO_MS - Date.now()));
  return (url, init = {}) => f(url, {...init, signal: init.signal ? AbortSignal.any([init.signal, limite]) : limite});
}

// → lo que devuelve el proveedor, o null si la cuenta cambió entre medias y no toca hacer nada.
async function ejecutarPaso(ctx, proveedor, carga, nuestro) {
  const {env} = ctx, f = dentroDelTurno(ctx.f, nuestro.turno);
  const {conexion, destino, pieza, publicacion: pub} = carga;
  const caducada = () => new ErrorRed('conexion-caducada', 'reconectar');
  if (conexion.estado !== 'activa' || !await titularAutorizado(ctx, conexion)) throw caducada();

  // Segunda validación, con lo que hay en D1: sin privacidad, YouTube publicaría en abierto.
  if (pub.fase === 'abrir' || pub.fase === 'crear') {
    const errores = validarCampos(proveedor, {...pieza, duracion: pub.campos.duracion}, pub.campos);
    if (errores.length) throw new ErrorRed('campos', 'fallo', errores.map(e => e.campo).join(','));
  }

  let credenciales = await datos.abrirCredenciales(env, carga);
  // → false si entre tanto se reconectó o desconectó: la próxima vuelta lo cierra.
  const renovar = async () => {
    credenciales = await proveedor.renovar({env, credenciales}, f);
    return datos.guardarCredenciales(env, {conexion: conexion.id, cliente: conexion.cliente, red: conexion.red,
      generacion: conexion.generacion, canje: credenciales});
  };
  if (credenciales.accesoCaduca - Date.now() < RENOVAR_ANTES_MS) {
    if (credenciales.refresh) {
      if (!await renovar()) return null;
    } else if (credenciales.accesoCaduca <= Date.now()) throw caducada();
  }

  const subida = await datos.abrirSubida(env, carga);
  if (pub.fase === 'abrir') {
    await datos.contarApertura(env, nuestro);
    carga.aperturaContada = true;
  }
  const avanzarUno = () => proveedor.avanzar({
    env, credenciales, subida, pub,
    destino: {idExterno: destino.idExterno, tipo: destino.tipo},
    pieza: {url: pieza.url, mime: pieza.mime, bytes: pieza.bytes, tipo: pieza.tipo},
  }, f, {antesDeCrear: () => datos.marcarCreando(env, nuestro)});

  let paso;
  try {
    paso = await avanzarUno();
  } catch (e) {
    /* Un token de acceso puede dejar de valer antes de su hora con la autorización intacta. Antes de pedir a nadie que
     * reconecte se renueva y se repite el paso, una vez: con un 401 la red no ha hecho nada, y al subir se pregunta
     * primero por dónde va. Si la autorización está retirada, lo dice renovar(). */
    if (!(e instanceof ErrorRed) || e.codigo !== 'conexion-caducada' || !credenciales.refresh) throw e;
    if (!await renovar()) return null;
    paso = await avanzarUno();
  }
  if (!paso?.publicado && !paso?.fase) throw new TypeError('el proveedor no ha dicho en qué fase queda');
  return paso;
}
