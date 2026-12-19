/* Exportador a redes · esquema D1 y acceso a datos. Aquí no hay HTTP ni llamadas a las redes.
 *
 * REGLAS GENERALES
 * - Todas reciben `env` (usa env.AUTH_DB y, donde se dice, env.REDES_CLAVE_V1) y preparan el esquema solas.
 * - `ahora` es opcional en todas (ms, por defecto Date.now()); está para las pruebas.
 * - Quien llama comprueba ANTES sesión, piloto y permiso sobre el cliente de la fila. Aquí se comprueba
 *   lo que depende de los datos: de quién es la conexión, si el destino está activo, topes y turnos.
 * - Los emails se normalizan dentro. Los textos que se guardan cifrados entran y salen en claro: los
 *   datos autenticados los construye este módulo, siempre con el cliente y la red de la fila correcta.
 * - Lanzan: ErrorRed('base-no-disponible','reintentar') sin AUTH_DB, el error de D1 tal cual si la base
 *   falla, y ErrorCifrado (_redes-cifrado.js) en las que cifran o descifran.
 *
 * ESTADO OAUTH
 *   crearEstado(env, {email, sid, cliente, red, pieza?, titularEsperado?, verificador?})  [cifra]
 *     → {state, caduca}. Válido 10 min y una sola vez. `verificador` es el PKCE en claro. `sid` ≥ 8 caracteres.
 *   consumirEstado(env, {state, red, email, sid})  [descifra]
 *     → {cliente, pieza, titularEsperado, verificador} | null (no existe, usado, caducado o de otra sesión).
 *     Se llama también cuando el proveedor devuelve `error`: cliente y pieza salen de aquí, no de la URL.
 *
 * CONEXIONES Y DESTINOS
 *   guardarConexion(env, {cliente, red, email, titular:{id,nombre}, destinos:[{idExterno,tipo,nombre,avatar,url}],
 *                         canje, titularEsperado?})  [cifra]
 *     → {id, generacion, destinos:[id…]}. `canje` es lo que devuelve proveedor.canjear(); titular y destinos,
 *     lo de proveedor.identificar(). Lanza ErrorRed('otra-cuenta','fallo') si no es el titular esperado.
 *     Todo destino nuevo nace inactivo. Al reconectar conserva `activo` solo si es la misma persona.
 *     Cambia la generación y cierra lo que estuviera en curso con la anterior.
 *   guardarCredenciales(env, {conexion, cliente, red, generacion, canje})  [cifra]
 *     → boolean. Tras proveedor.renovar(). false si entre tanto se reconectó o desconectó (no se pisa).
 *   marcarReconectar(env, {conexion, generacion}) → boolean
 *   cargarConexion(env, {conexion, email, cualquiera?}) → Conexion | null (no existe o no es visible para esa
 *     persona). Con `cualquiera` no se mira si es visible: solo para un superusuario que la va a desconectar.
 *   cargarDestino(env, {destino, email})   → {destino:Destino, conexion:Conexion} | null (ídem)
 *   listarConexiones(env, {cliente, email})
 *     → [{id, red, titular, estado, caduca, propia, destinos:[{id,tipo,nombre,avatar,url,activo}]}]  (forma de `GET estado`)
 *   listarConexionesPropias(env, {email})  → [{id, red, cliente, clienteNombre, titular}], en todos los clientes
 *   listarNoVisibles(env, {cliente, email}) → [{id, red, titular, conectadaPor}]. Las de ese cliente que NO salen en
 *     listarConexiones: perfiles personales y cuentas sin confirmar de otros. Solo para superusuarios.
 *   activasEnOtroCliente(env, {destino}) → [{generacion, cliente, conectadaPor}]. Conexiones de otros clientes que
 *     tienen activa la misma cuenta. La ruta mira cuáles son de alguien que ya no puede gestionar ese cliente.
 *   activarDestino(env, {destino, activo, email, forzar?, sinDueno?})
 *     → {ok:true} | {ok:false, error:'no-existe' | 'cuenta-en-otro-cliente'}. `forzar` solo si la ruta ha comprobado
 *     que es superusuario. Activar: solo quien conectó. Desactivar un canal: cualquiera que lo vea.
 *     `sinDueno` son las generaciones de activasEnOtroCliente que no cuentan: si se activa esta, se desactivan.
 *   hayOtrasConexiones(env, {red, cuentaHash, excepto}) → boolean. true = NO revocar en la red.
 *   desconectar(env, {conexion, cliente}) → boolean. No necesita la clave. Cierra, vacía y borra en un batch. Lo que
 *     ya salió, o pudo salir, sigue contando como publicado o dudoso: si no, al reconectar se subiría otra vez.
 *   abrirCredenciales(env, {conexion})  [descifra]  (vale la salida de cargarDestino, de cargarParaAvanzar o {conexion:Conexion})
 *     → {access, refresh, accesoCaduca, renovacionCaduca, permisos, cuenta:''}, la forma `credenciales` de los proveedores.
 *     Lanza ErrorRed('conexion-caducada','reconectar') si el cifrado no corresponde a la fila.
 *
 * PUBLICACIONES
 *   insertarPublicacion(env, {destino, email, pieza:{id,url,mime,bytes}, campos, repetir?})
 *     → {resultado:'creada' | 'existente', publicacion:Vista}
 *     | {resultado:'no-existe' | 'destino-inactivo' | 'conexion-caducada' | 'tope-diario'}
 *     Tope e idempotencia van en la misma sentencia. `campos` ya validados (titulo, texto, privacidad, …); se
 *     guardan tal cual en `texto`. `repetir` es el id de la publicación YA PUBLICADA que se quiere repetir.
 *   cargarPublicacion(env, {publicacion, email})
 *     → {id, cliente, red, estado, fase, piezaId, destinoId, conexionId, email, vista:Vista} | null
 *   listarPublicaciones(env, {cliente, email, pieza?, limite=20}) → [Vista]
 *   resolverDudosa(env, {publicacion, accion:'publicado' | 'descartar'}) → boolean (false = 409 accion-no-valida)
 *
 * BUCLE DE AVANZAR, en este orden
 *   1. tomarTurno(env, {publicacion}) → turno (número) | null. null = no toca ahora: se devuelve `vista`, que
 *      ya lleva `esperar_ms`, sin llamar a la red social.
 *   2. cargarParaAvanzar(env, {publicacion, turno}) → Carga | null. Con null: cerrarNoCargable(...) y fin.
 *      Carga = {turno, conexion:Conexion, destino:Destino, pieza:{id,url,mime,bytes,tipo:'video'|'imagen'},
 *               publicacion:{id,cliente,red,email,fase,enviados,partes:[],consultas,aperturas,creada,faseDesde,
 *                            campos,idExterno,url}}  ← `publicacion` tiene la forma `pub` de los proveedores
 *      Mirar carga.conexion.estado: si es 'reconectar', anotarError con ErrorRed('conexion-caducada','reconectar').
 *   3. abrirCredenciales(env, carga) y abrirSubida(env, carga) → objeto | null  [descifran]
 *   4. Solo si carga.publicacion.fase==='abrir', antes del proveedor: contarApertura(env, {publicacion, turno}).
 *      Lanza ErrorRed('demasiados-intentos','fallo') a la cuarta.
 *   5. proveedor.avanzar(…, {antesDeCrear: () => marcarCreando(env, {publicacion, turno})})
 *      marcarCreando lanza ErrorRed('turno-perdido','reintentar') si el turno ya no es nuestro: no se crea.
 *   6. guardarPaso(env, {carga, paso})  [cifra paso.subida] → boolean. `paso` es lo que devuelve proveedor.avanzar().
 *      o, si algo lanzó, anotarError(env, {publicacion, turno, error}) → boolean. Acepta cualquier error. Con
 *      error.clase==='reconectar' hay que llamar ADEMÁS a marcarReconectar: aquí solo se cierra la publicación.
 *      `aperturaContada:false` si en esta vuelta no se llegó al punto 4: así no se devuelve una que no se gastó.
 *      false = el turno se perdió (venció o se desconectó) y no se ha escrito nada.
 *      Si guardarPaso da false y el paso ya publicó algo: anotarPublicadoTarde(env, {publicacion, paso}) → boolean.
 *   7. Responder con (await cargarPublicacion(…)).vista.
 *   soltarTurno(env, {publicacion, turno}) → boolean. Para salir sin cambiar nada (p. ej. 503 por falta de clave).
 *   cerrarNoCargable(env, {publicacion, turno}) → 'cuenta-desconectada' | 'conexion-caducada' | 'destino-inactivo'
 *
 * CLIENTES
 *   listarClientes(env, permitidos) → [{id, nombre}]. `permitidos` es la salida de clientesPublicables().
 *
 * FORMAS
 *   Vista = {id, red, destino, destinoNombre, pieza, estado, fase, enviados, total, url, error, aviso, creada, esperar_ms}
 *     `creada` y `faseDesde` en ms. `url`, `error` y `aviso` son '' cuando no hay.
 *   Conexion = {id, cliente, red, titular, titularNombre, estado, conectadaPor, generacion, cuentaHash, permisos:[],
 *               accesoCaduca, renovacionCaduca, cifrado}. INTERNA: no enviarla al navegador.
 *   Destino = {id, cliente, red, idExterno, tipo, nombre, avatar, url, activo}
 */
import {ErrorRed, TROZO_YOUTUBE, aleatorio, correo, hashId, sha256} from './_redes-comun.js';
import {ErrorCifrado, cifrar, descifrar} from './_redes-cifrado.js';
import {clienteMapeado} from './_redes-permisos.js';

const MINUTO = 60 * 1000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const ESTADO_OAUTH_MS = 10 * MINUTO;
const TURNO_MS = 2 * MINUTO;
const ESPERA_OCUPADA_MS = 2000;
const ESPERA_REINTENTO_MS = 2000;
// Con la pieza ya entregada no hay prisa: si falla lo que sea, se espera como entre dos consultas normales.
const ESPERAS_PROCESAR_MS = [30_000, MINUTO, 2 * MINUTO];
export const MAX_APERTURAS = 3;

// Google da 100 subidas al día a todo el proyecto: 90 deja margen para las reaperturas.
export const TOPES = {
  youtube: {cliente: 20, total: 90},
  linkedin: {cliente: 20, email: 10},
};

// ---------------------------------------------------------------------------------------------
// Esquema. Fechas en ms.

const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS redes_estados (
    state_hash TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    sid_hash TEXT NOT NULL,
    cliente TEXT NOT NULL,
    red TEXT NOT NULL,
    pieza TEXT NOT NULL DEFAULT '',
    titular_esperado TEXT NOT NULL DEFAULT '',
    verificador TEXT,
    creado INTEGER NOT NULL,
    caduca INTEGER NOT NULL,
    usado INTEGER
  )`,
  // renovacion_caduca: NULL = no hay token de renovación; 0 = lo hay y la red no dice cuándo caduca.
  `CREATE TABLE IF NOT EXISTS redes_conexiones (
    id TEXT PRIMARY KEY,
    cliente TEXT NOT NULL,
    red TEXT NOT NULL CHECK(red IN ('youtube','linkedin','linkedin-pagina')),
    titular TEXT NOT NULL,
    titular_nombre TEXT NOT NULL DEFAULT '',
    cuenta_hash TEXT NOT NULL DEFAULT '',
    generacion TEXT NOT NULL,
    credenciales TEXT NOT NULL,
    acceso_caduca INTEGER NOT NULL,
    renovacion_caduca INTEGER,
    permisos TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'activa' CHECK(estado IN ('activa','reconectar')),
    conectada_por TEXT NOT NULL,
    creada INTEGER NOT NULL,
    actualizada INTEGER NOT NULL,
    UNIQUE(cliente, red, titular)
  )`,
  `CREATE TABLE IF NOT EXISTS redes_destinos (
    id TEXT PRIMARY KEY,
    conexion_id TEXT NOT NULL,
    cliente TEXT NOT NULL,
    red TEXT NOT NULL,
    id_externo TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK(tipo IN ('canal','persona','pagina')),
    nombre TEXT NOT NULL DEFAULT '',
    avatar TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    activo INTEGER NOT NULL DEFAULT 0,
    actualizado INTEGER NOT NULL,
    UNIQUE(cliente, red, id_externo)
  )`,
  // fase_desde: cuándo empezó la fase actual; lo necesitan las esperas de `procesar`.
  `CREATE TABLE IF NOT EXISTS redes_publicaciones (
    id TEXT PRIMARY KEY,
    cliente TEXT NOT NULL,
    red TEXT NOT NULL,
    destino_id TEXT NOT NULL,
    conexion_id TEXT NOT NULL,
    generacion TEXT NOT NULL,
    pieza_id TEXT NOT NULL,
    pieza_url TEXT NOT NULL,
    pieza_mime TEXT NOT NULL,
    pieza_bytes INTEGER NOT NULL,
    texto TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'en_curso' CHECK(estado IN ('en_curso','publicado','dudoso','fallido')),
    fase TEXT NOT NULL DEFAULT 'abrir',
    fase_desde INTEGER NOT NULL DEFAULT 0,
    enviados INTEGER NOT NULL DEFAULT 0,
    subida TEXT,
    partes TEXT NOT NULL DEFAULT '[]',
    id_externo TEXT,
    url TEXT,
    error TEXT,
    aviso TEXT,
    vigente INTEGER NOT NULL DEFAULT 1,
    ocupada_hasta INTEGER NOT NULL DEFAULT 0,
    siguiente_en INTEGER NOT NULL DEFAULT 0,
    consultas INTEGER NOT NULL DEFAULT 0,
    aperturas INTEGER NOT NULL DEFAULT 0,
    email TEXT NOT NULL,
    creada INTEGER NOT NULL,
    actualizada INTEGER NOT NULL
  )`,
  // Una sola publicación vigente por destino y pieza: es lo que impide publicar dos veces.
  `CREATE UNIQUE INDEX IF NOT EXISTS redes_publicaciones_vigente
    ON redes_publicaciones(destino_id, pieza_id) WHERE vigente=1`,
  `CREATE INDEX IF NOT EXISTS redes_publicaciones_cliente ON redes_publicaciones(cliente, creada DESC)`,
  // Para contar los topes de las últimas 24 h sin recorrer toda la tabla.
  `CREATE INDEX IF NOT EXISTS redes_publicaciones_red ON redes_publicaciones(red, creada)`,
  `CREATE INDEX IF NOT EXISTS redes_publicaciones_conexion ON redes_publicaciones(conexion_id)`,
];

const PREPARADAS = new WeakSet();

// Una vez por isolate y base. Se repite si falla: no se marca como preparada hasta que termina.
export async function prepararEsquema(env) {
  const db = env?.AUTH_DB;
  if (!db) throw new ErrorRed('base-no-disponible', 'reintentar');
  if (PREPARADAS.has(db)) return;
  await db.batch(ESQUEMA.map(sql => db.prepare(sql)));
  PREPARADAS.add(db);
}

async function base(env) {
  await prepararEsquema(env);
  return env.AUTH_DB;
}

// ---------------------------------------------------------------------------------------------
// Conversión de filas

/* Columnas de conexión y destino con prefijo, para leerlas juntas en un JOIN. El JOIN exige siempre el
 * mismo cliente y la misma red: si un puntero de D1 apuntase a la conexión de otro cliente, no carga. */
const COLUMNAS_CONEXION = ['id', 'cliente', 'red', 'titular', 'titular_nombre', 'cuenta_hash', 'generacion', 'credenciales',
  'acceso_caduca', 'renovacion_caduca', 'permisos', 'estado', 'conectada_por'].map(c => `c.${c} AS c_${c}`).join(', ');
const COLUMNAS_DESTINO = ['id', 'cliente', 'red', 'id_externo', 'tipo', 'nombre', 'avatar', 'url', 'activo']
  .map(c => `d.${c} AS d_${c}`).join(', ');
const UNION_CONEXION = 'c.id=d.conexion_id AND c.cliente=d.cliente AND c.red=d.red';

function aConexion(f) {
  return {
    id: f.c_id, cliente: f.c_cliente, red: f.c_red, titular: f.c_titular, titularNombre: f.c_titular_nombre,
    estado: f.c_estado, conectadaPor: f.c_conectada_por, generacion: f.c_generacion, cuentaHash: f.c_cuenta_hash,
    permisos: leerLista(f.c_permisos), accesoCaduca: f.c_acceso_caduca, renovacionCaduca: f.c_renovacion_caduca,
    cifrado: f.c_credenciales,
  };
}

function aDestino(f) {
  return {
    id: f.d_id, cliente: f.d_cliente, red: f.d_red, idExterno: f.d_id_externo, tipo: f.d_tipo,
    nombre: f.d_nombre, avatar: f.d_avatar, url: f.d_url, activo: f.d_activo === 1,
  };
}

function leerLista(texto) {
  const valor = JSON.parse(texto);
  if (!Array.isArray(valor)) throw new Error('redes: se esperaba una lista en D1');
  return valor;
}

function aVista(f, ahora) {
  let esperar = 0;
  if (f.estado === 'en_curso') {
    // Con el turno ocupado no se sabe cuánto falta: se vuelve a mirar en 2 s.
    const ocupada = f.ocupada_hasta > ahora ? ESPERA_OCUPADA_MS : 0;
    esperar = Math.max(f.siguiente_en - ahora, ocupada, 0);
  }
  return {
    id: f.id, red: f.red, destino: f.destino_id, destinoNombre: f.destino_nombre || '', pieza: f.pieza_id,
    estado: f.estado, fase: f.fase, enviados: f.enviados, total: f.pieza_bytes, url: f.url || '',
    error: f.error || '', aviso: f.aviso || '', creada: f.creada, esperar_ms: esperar,
  };
}

/* Quién ve un destino: quien conectó la cuenta, siempre; los demás autorizados del cliente, solo si está
 * activo y no es el perfil personal de alguien. `parametro` es el hueco de la consulta con el email. */
const visible = parametro => `(c.conectada_por=${parametro} OR (d.activo=1 AND d.tipo<>'persona'))`;

// En `linkedin` solo hay perfiles personales, y sus publicaciones solo las ve quien las hizo. Se mira la red
// y no el destino porque, tras desconectar, el destino ya no existe.
const publicacionVisible = parametro => `(p.red<>'linkedin' OR p.email=${parametro})`;

// ---------------------------------------------------------------------------------------------
// Estado OAuth

export async function crearEstado(env, {email, sid, cliente, red, pieza = '', titularEsperado = '', verificador = '', ahora = Date.now()}) {
  const persona = exigirCorreo(email);
  if (typeof sid !== 'string' || sid.length < 8) throw new ErrorRed('sesion-requerida', 'fallo');
  const db = await base(env);
  const state = aleatorio(32);
  const id = await sha256(state);
  const secreto = verificador ? await cifrar(env, 'verificador', {cliente, red, id}, {verificador}) : null;
  const caduca = ahora + ESTADO_OAUTH_MS;
  await db.batch([
    db.prepare('DELETE FROM redes_estados WHERE caduca<=?').bind(ahora),
    db.prepare(`INSERT INTO redes_estados(state_hash,email,sid_hash,cliente,red,pieza,titular_esperado,verificador,creado,caduca)
      VALUES(?,?,?,?,?,?,?,?,?,?)`)
      .bind(id, persona, await sha256(sid), cliente, red, pieza, titularEsperado, secreto, ahora, caduca),
  ]);
  return {state, caduca};
}

export async function consumirEstado(env, {state, red, email, sid, ahora = Date.now()}) {
  if (typeof state !== 'string' || !state || typeof sid !== 'string' || sid.length < 8) return null;
  const db = await base(env);
  const id = await sha256(state);
  // Una sentencia: de dos vueltas simultáneas con el mismo state, solo una encuentra `usado` vacío.
  const fila = await db.prepare(`UPDATE redes_estados SET usado=?1
      WHERE state_hash=?2 AND red=?3 AND email=?4 AND sid_hash=?5 AND usado IS NULL AND caduca>?1
      RETURNING cliente, pieza, titular_esperado, verificador`)
    .bind(ahora, id, red, correo(email), await sha256(sid)).first();
  if (!fila) return null;
  const secreto = fila.verificador ? await descifrar(env, 'verificador', {cliente: fila.cliente, red, id}, fila.verificador) : null;
  return {cliente: fila.cliente, pieza: fila.pieza, titularEsperado: fila.titular_esperado, verificador: secreto?.verificador || ''};
}

// ---------------------------------------------------------------------------------------------
// Conexiones y destinos

/* Cierra publicaciones en curso que ya no pueden seguir, sin mentir sobre lo que pasó:
 *   - LinkedIn a medio crear, o YouTube a falta del último trozo: no se sabe si salió → dudoso (se pregunta a la persona);
 *   - YouTube con id: el vídeo ya está en el canal → publicado, sin saber cómo acabó de procesarse;
 *   - lo demás no se llegó a publicar → fallido, y se puede volver a intentar.
 * Espera ?1 = código de error y ?2 = ahora. */
const EN_YOUTUBE = `(red='youtube' AND COALESCE(id_externo,'')<>'')`;
/* Lo que falta cabe en un trozo: puede estar enviándose ahora mismo, o haberse perdido la respuesta, y con él YouTube
 * crea el vídeo. Es la misma cuenta que `final` en _redes-youtube.js, que va cifrado y aquí no se puede leer. También
 * entra un vídeo corto del que aún no se ha enviado nada: se pregunta de más, pero no se duplica en el canal. */
const ULTIMO_TROZO = `(red='youtube' AND fase='subir' AND pieza_bytes-enviados<=${TROZO_YOUTUBE})`;
const SIN_SABER = `(fase='creando' OR ${ULTIMO_TROZO})`;
const CERRAR = `UPDATE redes_publicaciones SET
    estado=CASE WHEN ${SIN_SABER} THEN 'dudoso' WHEN ${EN_YOUTUBE} THEN 'publicado' ELSE 'fallido' END,
    vigente=CASE WHEN ${SIN_SABER} OR ${EN_YOUTUBE} THEN vigente ELSE 0 END,
    error=CASE WHEN NOT ${SIN_SABER} AND ${EN_YOUTUBE} THEN NULL ELSE ?1 END,
    aviso=CASE WHEN NOT ${SIN_SABER} AND ${EN_YOUTUBE} THEN 'sigue-procesando' ELSE NULL END,
    subida=NULL, ocupada_hasta=0, siguiente_en=0, actualizada=?2`;

export async function guardarConexion(env, {cliente, red, email, titular, destinos, canje, titularEsperado = '', ahora = Date.now()}) {
  const persona = exigirCorreo(email);
  if (!titular?.id || !Array.isArray(destinos) || !destinos.length) throw new TypeError('guardarConexion: falta el titular o los destinos');
  if (titularEsperado && titularEsperado !== titular.id) throw new ErrorRed('otra-cuenta', 'fallo');
  const db = await base(env);

  // Ids deterministas: dos vueltas simultáneas escriben la misma fila y el cifrado sigue atado a su id.
  const id = await hashId(cliente, red, titular.id);
  const generacion = aleatorio(16);
  const credenciales = await cifrar(env, 'credenciales', {cliente, red, id}, secretos(canje));
  const filas = await Promise.all(destinos.map(async d => ({...d, id: await hashId(cliente, red, d.idExterno)})));

  await db.batch([
    // Si ahora conecta otra persona, la confirmación de la anterior no vale. Va antes de cambiar conectada_por.
    db.prepare(`UPDATE redes_destinos SET activo=0 WHERE conexion_id=?1
        AND EXISTS(SELECT 1 FROM redes_conexiones c WHERE c.id=?1 AND c.conectada_por<>?2)`).bind(id, persona),
    db.prepare(`${CERRAR} WHERE conexion_id=?3 AND estado='en_curso'`).bind('conexion-caducada', ahora, id),
    db.prepare(`INSERT INTO redes_conexiones(id,cliente,red,titular,titular_nombre,cuenta_hash,generacion,credenciales,
          acceso_caduca,renovacion_caduca,permisos,estado,conectada_por,creada,actualizada)
        VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,'activa',?12,?13,?13)
        ON CONFLICT(id) DO UPDATE SET titular_nombre=excluded.titular_nombre, cuenta_hash=excluded.cuenta_hash,
          generacion=excluded.generacion, credenciales=excluded.credenciales, acceso_caduca=excluded.acceso_caduca,
          renovacion_caduca=excluded.renovacion_caduca, permisos=excluded.permisos, estado='activa',
          conectada_por=excluded.conectada_por, actualizada=excluded.actualizada`)
      .bind(id, cliente, red, titular.id, nombreCorto(titular.nombre), canje.cuenta ? await sha256(canje.cuenta) : '', generacion,
        credenciales, exigirFecha(canje.accesoCaduca), renovacion(canje), JSON.stringify(canje.permisos || []), persona, ahora),
    ...filas.map(d => db.prepare(`INSERT INTO redes_destinos(id,conexion_id,cliente,red,id_externo,tipo,nombre,avatar,url,activo,actualizado)
        VALUES(?,?,?,?,?,?,?,?,?,0,?)
        ON CONFLICT(id) DO UPDATE SET conexion_id=excluded.conexion_id, tipo=excluded.tipo, nombre=excluded.nombre,
          avatar=excluded.avatar, url=excluded.url, actualizado=excluded.actualizado,
          activo=CASE WHEN redes_destinos.conexion_id=excluded.conexion_id THEN redes_destinos.activo ELSE 0 END`)
      .bind(d.id, id, cliente, red, d.idExterno, d.tipo, nombreCorto(d.nombre), soloHttps(d.avatar), soloHttps(d.url), ahora)),
  ]);
  return {id, generacion, destinos: filas.map(d => d.id)};
}

export async function guardarCredenciales(env, {conexion, cliente, red, generacion, canje, ahora = Date.now()}) {
  const db = await base(env);
  const credenciales = await cifrar(env, 'credenciales', {cliente, red, id: conexion}, secretos(canje));
  const r = await db.prepare(`UPDATE redes_conexiones SET credenciales=?, acceso_caduca=?, renovacion_caduca=?, actualizada=?
      WHERE id=? AND cliente=? AND red=? AND generacion=?`)
    .bind(credenciales, exigirFecha(canje.accesoCaduca), renovacion(canje), ahora, conexion, cliente, red, generacion).run();
  return r.meta.changes === 1;
}

const secretos = canje => ({access: canje.access, refresh: canje.refresh || ''});
const renovacion = canje => (canje.refresh ? canje.renovacionCaduca || 0 : null);

export async function marcarReconectar(env, {conexion, generacion, ahora = Date.now()}) {
  const db = await base(env);
  const r = await db.prepare(`UPDATE redes_conexiones SET estado='reconectar', actualizada=? WHERE id=? AND generacion=?`)
    .bind(ahora, conexion, generacion).run();
  return r.meta.changes === 1;
}

export async function cargarConexion(env, {conexion, email, cualquiera = false}) {
  const db = await base(env);
  const fila = await db.prepare(`SELECT ${COLUMNAS_CONEXION} FROM redes_conexiones c WHERE c.id=?1 AND (?3=1 OR c.conectada_por=?2
      OR EXISTS(SELECT 1 FROM redes_destinos d WHERE ${UNION_CONEXION} AND ${visible('?2')}))`)
    .bind(texto(conexion), correo(email), cualquiera === true ? 1 : 0).first();
  return fila ? aConexion(fila) : null;
}

export async function cargarDestino(env, {destino, email}) {
  const db = await base(env);
  const fila = await db.prepare(`SELECT ${COLUMNAS_DESTINO}, ${COLUMNAS_CONEXION}
      FROM redes_destinos d JOIN redes_conexiones c ON ${UNION_CONEXION}
      WHERE d.id=?1 AND ${visible('?2')}`).bind(texto(destino), correo(email)).first();
  return fila ? {destino: aDestino(fila), conexion: aConexion(fila)} : null;
}

export async function listarConexiones(env, {cliente, email}) {
  const db = await base(env);
  const persona = correo(email);
  const {results} = await db.prepare(`SELECT ${COLUMNAS_DESTINO}, ${COLUMNAS_CONEXION}
      FROM redes_conexiones c JOIN redes_destinos d ON ${UNION_CONEXION}
      WHERE c.cliente=?1 AND ${visible('?2')}
      ORDER BY c.red DESC, c.creada, d.nombre`).bind(cliente, persona).all();
  const conexiones = new Map();
  for (const fila of results) {
    const c = aConexion(fila), d = aDestino(fila);
    if (!conexiones.has(c.id)) conexiones.set(c.id, {
      id: c.id, red: c.red, titular: c.titularNombre || c.titular, estado: c.estado,
      // Con token de renovación manda su caducidad (null si la red no la dice); sin él, la del acceso.
      caduca: c.renovacionCaduca === null ? c.accesoCaduca : c.renovacionCaduca || null,
      propia: c.conectadaPor === persona, destinos: [],
    });
    conexiones.get(c.id).destinos.push({id: d.id, tipo: d.tipo, nombre: d.nombre, avatar: d.avatar, url: d.url, activo: d.activo});
  }
  return [...conexiones.values()];
}

/* Lo que una persona conectó, en cualquier cliente y aunque ya no lo gestione: su autorización es suya y tiene que
 * poder retirarla siempre. */
export async function listarConexionesPropias(env, {email}) {
  const db = await base(env);
  const {results} = await db.prepare(`SELECT c.id, c.red, c.cliente, COALESCE(p.name, c.cliente) AS clienteNombre,
        CASE WHEN c.titular_nombre<>'' THEN c.titular_nombre ELSE c.titular END AS titular
      FROM redes_conexiones c LEFT JOIN admiranext_commercial_projects p ON p.id=c.cliente
      WHERE c.conectada_por=? ORDER BY c.cliente, c.red DESC, c.creada`).bind(correo(email)).all();
  return results;
}

/* Sin esto, el perfil personal o el canal sin confirmar de alguien que ya se fue no lo podría desconectar nadie. No
 * lleva destinos, estado ni caducidad: es para retirar la cuenta, no para usarla. También salen las de clientes que ya
 * no están en la lista (`elegibles`): no se pueden elegir, así que no aparecerían en ningún otro sitio. */
export async function listarNoVisibles(env, {cliente, email, elegibles}) {
  const db = await base(env);
  const {results} = await db.prepare(`SELECT c.id, c.red, c.cliente, c.conectada_por AS conectadaPor,
        CASE WHEN c.titular_nombre<>'' THEN c.titular_nombre ELSE c.titular END AS titular
      FROM redes_conexiones c
      WHERE (c.cliente=?1 AND NOT EXISTS(SELECT 1 FROM redes_destinos d WHERE ${UNION_CONEXION} AND ${visible('?2')}))
        OR c.cliente NOT IN (SELECT value FROM json_each(?3))
      ORDER BY c.cliente, c.red DESC, c.creada`).bind(cliente, correo(email), JSON.stringify(elegibles)).all();
  // El cliente solo se dice cuando no es el que se está viendo.
  return results.map(({cliente: suyo, ...c}) => (suyo === cliente ? c : {...c, cliente: suyo}));
}

// Otro destino `o`, activo, con la misma cuenta que `d` en otro cliente.
const MISMA_CUENTA_FUERA = 'o.red=d.red AND o.id_externo=d.id_externo AND o.activo=1 AND o.cliente<>d.cliente';

export async function activasEnOtroCliente(env, {destino}) {
  const db = await base(env);
  const {results} = await db.prepare(`SELECT c.generacion, c.cliente, c.conectada_por AS conectadaPor
      FROM redes_destinos d JOIN redes_destinos o ON ${MISMA_CUENTA_FUERA}
      JOIN redes_conexiones c ON c.id=o.conexion_id AND c.cliente=o.cliente AND c.red=o.red
      WHERE d.id=?`).bind(texto(destino)).all();
  return results;
}

export async function activarDestino(env, {destino, activo, email, forzar = false, sinDueno = [], ahora = Date.now()}) {
  const db = await base(env);
  const id = texto(destino), persona = correo(email);
  if (!activo) {
    const r = await db.prepare(`UPDATE redes_destinos AS d SET activo=0, actualizado=?1 WHERE d.id=?2
        AND EXISTS(SELECT 1 FROM redes_conexiones c WHERE ${UNION_CONEXION} AND ${visible('?3')})`).bind(ahora, id, persona).run();
    return r.meta.changes === 1 ? {ok: true} : {ok: false, error: 'no-existe'};
  }
  /* La comprobación de otro cliente va en la misma sentencia: dos activaciones a la vez no pasan las dos. Lo que no
   * cuenta se señala por su generación: si entre tanto alguien la ha reconectado, vuelve a contar. */
  const ignoradas = `SELECT s.id FROM redes_conexiones s WHERE s.generacion IN (SELECT value FROM json_each(?1))`;
  const [, r] = await db.batch([
    // Se desactivan las que no cuentan, para que la cuenta no quede activa en los dos si su dueño recupera el permiso.
    db.prepare(`UPDATE redes_destinos AS o SET activo=0, actualizado=?2 WHERE o.conexion_id IN (${ignoradas})
        AND EXISTS(SELECT 1 FROM redes_destinos d JOIN redes_conexiones c ON ${UNION_CONEXION}
          WHERE d.id=?3 AND c.conectada_por=?4 AND ${MISMA_CUENTA_FUERA})`)
      .bind(JSON.stringify(sinDueno), ahora, id, persona),
    db.prepare(`UPDATE redes_destinos AS d SET activo=1, actualizado=?1 WHERE d.id=?2
        AND EXISTS(SELECT 1 FROM redes_conexiones c WHERE ${UNION_CONEXION} AND c.conectada_por=?3)
        AND (?4=1 OR NOT EXISTS(SELECT 1 FROM redes_destinos o WHERE ${MISMA_CUENTA_FUERA}))`)
      .bind(ahora, id, persona, forzar === true ? 1 : 0),
  ]);
  if (r.meta.changes === 1) return {ok: true};
  const propio = await db.prepare(`SELECT 1 AS si FROM redes_destinos d JOIN redes_conexiones c ON ${UNION_CONEXION}
      WHERE d.id=? AND c.conectada_por=?`).bind(id, persona).first();
  return {ok: false, error: propio ? 'cuenta-en-otro-cliente' : 'no-existe'};
}

/* Revocar en Google corta TODAS las conexiones de esa cuenta con nuestro proyecto. Si de alguna conexión no
 * sabemos la cuenta (hash vacío) no se puede descartar que sea la misma, y cuenta como otra. */
export async function hayOtrasConexiones(env, {red, cuentaHash, excepto}) {
  const db = await base(env);
  const fila = await db.prepare(`SELECT 1 AS si FROM redes_conexiones
      WHERE red=?1 AND id<>?2 AND (cuenta_hash=?3 OR cuenta_hash='' OR ?3='') LIMIT 1`).bind(red, excepto, texto(cuentaHash)).first();
  return Boolean(fila);
}

export async function desconectar(env, {conexion, cliente, ahora = Date.now()}) {
  const db = await base(env);
  const id = texto(conexion);
  const r = await db.batch([
    // Antes de vaciar, porque mira el id del vídeo.
    db.prepare(`${CERRAR} WHERE conexion_id=?3 AND cliente=?4 AND estado='en_curso'`).bind('cuenta-desconectada', ahora, id, cliente),
    // Queda el registro de quién, cuándo y qué pieza; lo demás son datos de la cuenta del cliente.
    db.prepare(`UPDATE redes_publicaciones SET texto='{}', subida=NULL, partes='[]', url=NULL, id_externo=NULL
        WHERE conexion_id=? AND cliente=?`).bind(id, cliente),
    db.prepare('DELETE FROM redes_destinos WHERE conexion_id=? AND cliente=?').bind(id, cliente),
    db.prepare('DELETE FROM redes_conexiones WHERE id=? AND cliente=?').bind(id, cliente),
  ]);
  return r[3].meta.changes === 1;
}

export async function abrirCredenciales(env, {conexion, publicacion}) {
  // Al publicar mandan el cliente y la red de la publicación: con un puntero cruzado no se descifra.
  const {cliente, red} = publicacion || conexion;
  const {access, refresh} = await descifrarFila(env, 'credenciales', {cliente, red, id: conexion.id}, conexion.cifrado,
    ['conexion-caducada', 'reconectar']);
  return {access, refresh, accesoCaduca: conexion.accesoCaduca, renovacionCaduca: conexion.renovacionCaduca,
    permisos: conexion.permisos, cuenta: ''};
}

// Un cifrado que no corresponde a su fila no se arregla reintentando: se pide lo que sí lo arregla. Sin clave es
// distinto (ErrorCifrado 'cifrado-no-configurado'): la fila sigue siendo buena y no se toca.
async function descifrarFila(env, uso, fila, cifrado, [codigo, clase]) {
  try {
    return await descifrar(env, uso, fila, cifrado);
  } catch (e) {
    if (e instanceof ErrorCifrado && e.codigo === 'cifrado-invalido') throw new ErrorRed(codigo, clase, `${uso}: cifrado no válido`);
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
// Publicaciones

// Destino utilizable por esa persona. ?1 = destino y ?2 = email.
const ORIGEN_PUBLICACION = `FROM redes_destinos d JOIN redes_conexiones c ON ${UNION_CONEXION}
  WHERE d.id=?1 AND d.activo=1 AND c.estado='activa' AND (d.tipo<>'persona' OR c.conectada_por=?2)`;

/* Topes de las últimas 24 h (?3 = desde cuándo). En YouTube cuenta cada apertura, porque es lo que gasta el
 * cupo de Google; una publicación recién creada ya cuenta como una. Una red sin tope definido no publica. */
const aperturasYoutube = filtro => `(SELECT COALESCE(SUM(MAX(1,p.aperturas)),0) FROM redes_publicaciones p
  WHERE p.red='youtube' AND p.creada>?3 ${filtro})`;
const envios = filtro => `(SELECT COUNT(*) FROM redes_publicaciones p WHERE p.red='linkedin' AND p.creada>?3 ${filtro})`;
const BAJO_TOPE = `CASE d.red
  WHEN 'youtube' THEN ${aperturasYoutube('AND p.cliente=d.cliente')}<${TOPES.youtube.cliente}
    AND ${aperturasYoutube('')}<${TOPES.youtube.total}
  WHEN 'linkedin' THEN ${envios('AND p.cliente=d.cliente')}<${TOPES.linkedin.cliente}
    AND ${envios('AND p.email=?2')}<${TOPES.linkedin.email}
  ELSE 0 END`;

export async function insertarPublicacion(env, {destino, email, pieza, campos, repetir = '', ahora = Date.now()}) {
  const persona = exigirCorreo(email);
  if (!pieza?.id || !pieza.url || !pieza.mime || !Number.isSafeInteger(pieza.bytes) || pieza.bytes <= 0) {
    throw new TypeError('insertarPublicacion: pieza incompleta');
  }
  if (!campos || typeof campos !== 'object') throw new TypeError('insertarPublicacion: faltan los campos');
  const db = await base(env);
  const destinoId = texto(destino), desde = ahora - DIA, id = crypto.randomUUID();

  const sentencias = [];
  if (repetir) {
    // La anterior deja de ser la vigente solo si la nueva se va a poder insertar: mismas condiciones.
    sentencias.push(db.prepare(`UPDATE redes_publicaciones SET vigente=0, actualizada=?4
        WHERE id=?5 AND destino_id=?1 AND pieza_id=?6 AND estado='publicado' AND vigente=1
          AND EXISTS(SELECT 1 ${ORIGEN_PUBLICACION} AND ${BAJO_TOPE})`)
      .bind(destinoId, persona, desde, ahora, texto(repetir), pieza.id));
  }
  sentencias.push(db.prepare(`INSERT INTO redes_publicaciones(id,cliente,red,destino_id,conexion_id,generacion,
        pieza_id,pieza_url,pieza_mime,pieza_bytes,texto,fase_desde,email,creada,actualizada)
      SELECT ?4, d.cliente, d.red, d.id, c.id, c.generacion, ?5, ?6, ?7, ?8, ?9, ?10, ?2, ?10, ?10
      ${ORIGEN_PUBLICACION} AND ${BAJO_TOPE}
      ON CONFLICT(destino_id, pieza_id) WHERE vigente=1 DO NOTHING`)
    .bind(destinoId, persona, desde, id, pieza.id, pieza.url, pieza.mime, pieza.bytes, JSON.stringify(campos), ahora));
  const resultados = await db.batch(sentencias);

  if (resultados.at(-1).meta.changes === 1) {
    return {resultado: 'creada', publicacion: (await cargarPublicacion(env, {publicacion: id, email: persona, ahora})).vista};
  }

  // No se insertó: averiguar por qué. Primero la repetida, para que un doble clic no reciba «tope-diario».
  const acceso = await cargarDestino(env, {destino: destinoId, email: persona});
  if (!acceso) return {resultado: 'no-existe'};
  const vigente = await db.prepare(`SELECT p.*, ? AS destino_nombre FROM redes_publicaciones p
      WHERE p.destino_id=? AND p.pieza_id=? AND p.vigente=1`).bind(acceso.destino.nombre, destinoId, pieza.id).first();
  // Si lo vigente es justo lo que se pidió repetir, no es un doble clic: hay otro motivo y va debajo.
  const eraRepetible = vigente && vigente.id === repetir && vigente.estado === 'publicado';
  if (vigente && !eraRepetible) return {resultado: 'existente', publicacion: aVista(vigente, ahora)};
  if (!acceso.destino.activo) return {resultado: 'destino-inactivo'};
  if (acceso.conexion.estado !== 'activa') return {resultado: 'conexion-caducada'};
  return {resultado: 'tope-diario'};
}

const SELECT_PUBLICACION = `SELECT p.*, d.nombre AS destino_nombre FROM redes_publicaciones p
  LEFT JOIN redes_destinos d ON d.id=p.destino_id AND d.cliente=p.cliente AND d.red=p.red`;

export async function cargarPublicacion(env, {publicacion, email, ahora = Date.now()}) {
  const db = await base(env);
  const f = await db.prepare(`${SELECT_PUBLICACION} WHERE p.id=?1 AND ${publicacionVisible('?2')}`)
    .bind(texto(publicacion), correo(email)).first();
  return f ? {id: f.id, cliente: f.cliente, red: f.red, estado: f.estado, fase: f.fase, piezaId: f.pieza_id,
    destinoId: f.destino_id, conexionId: f.conexion_id, email: f.email, vista: aVista(f, ahora)} : null;
}

export async function listarPublicaciones(env, {cliente, email, pieza = '', limite = 20, ahora = Date.now()}) {
  const db = await base(env);
  const {results} = await db.prepare(`${SELECT_PUBLICACION}
      WHERE p.cliente=?1 AND ${publicacionVisible('?2')} AND (?3='' OR p.pieza_id=?3)
      ORDER BY p.creada DESC, p.id LIMIT ?4`).bind(cliente, correo(email), pieza, limite).all();
  return results.map(f => aVista(f, ahora));
}

export async function resolverDudosa(env, {publicacion, accion, ahora = Date.now()}) {
  if (accion !== 'publicado' && accion !== 'descartar') return false;
  const db = await base(env);
  const sql = accion === 'publicado'
    ? `UPDATE redes_publicaciones SET estado='publicado', error=NULL, aviso=NULL, actualizada=? WHERE id=? AND estado='dudoso'`
    : `UPDATE redes_publicaciones SET estado='fallido', vigente=0, error='descartada', aviso=NULL, actualizada=? WHERE id=? AND estado='dudoso'`;
  return (await db.prepare(sql).bind(ahora, texto(publicacion)).run()).meta.changes === 1;
}

// ---------------------------------------------------------------------------------------------
// Turnos y pasos

/* Un solo navegador avanza cada publicación. El turno es el propio vencimiento (`ocupada_hasta`): todo lo
 * que se escribe después exige que siga siendo ese valor, así que un turno vencido no pisa al siguiente. */
export async function tomarTurno(env, {publicacion, ahora = Date.now()}) {
  const db = await base(env);
  const id = texto(publicacion), turno = ahora + TURNO_MS;
  const r = await db.batch([
    // `creando` con el turno vencido: se cortó mientras LinkedIn publicaba. Repetir podría duplicar.
    db.prepare(`UPDATE redes_publicaciones SET estado='dudoso', error='resultado-desconocido', aviso=NULL, subida=NULL,
        ocupada_hasta=0, siguiente_en=0, actualizada=?1
        WHERE id=?2 AND estado='en_curso' AND fase='creando' AND ocupada_hasta<=?1`).bind(ahora, id),
    db.prepare(`UPDATE redes_publicaciones SET ocupada_hasta=?1
        WHERE id=?2 AND estado='en_curso' AND ocupada_hasta<=?3 AND siguiente_en<=?3`).bind(turno, id, ahora),
  ]);
  return r[1].meta.changes === 1 ? turno : null;
}

export async function soltarTurno(env, {publicacion, turno}) {
  return escribirConTurno(env, {publicacion, turno}, 'ocupada_hasta=0', []);
}

/* Publicación, destino y conexión en una sola lectura. Todo tiene que cuadrar: mismo cliente y red en las
 * tres, destino activo y de esa conexión, y la misma generación con la que se creó la publicación. */
export async function cargarParaAvanzar(env, {publicacion, turno}) {
  const db = await base(env);
  const f = await db.prepare(`SELECT p.*, ${COLUMNAS_DESTINO}, ${COLUMNAS_CONEXION}
      FROM redes_publicaciones p
      JOIN redes_destinos d ON d.id=p.destino_id AND d.cliente=p.cliente AND d.red=p.red AND d.activo=1
      JOIN redes_conexiones c ON c.id=p.conexion_id AND ${UNION_CONEXION} AND c.generacion=p.generacion
      WHERE p.id=?1 AND p.estado='en_curso' AND p.ocupada_hasta=?2 AND (d.tipo<>'persona' OR c.conectada_por=p.email)`)
    .bind(texto(publicacion), turno).first();
  if (!f) return null;
  return {
    turno, conexion: aConexion(f), destino: aDestino(f), subidaCifrada: f.subida,
    pieza: {id: f.pieza_id, url: f.pieza_url, mime: f.pieza_mime, bytes: f.pieza_bytes,
      tipo: f.pieza_mime.startsWith('video/') ? 'video' : 'imagen'},
    publicacion: {id: f.id, cliente: f.cliente, red: f.red, email: f.email, fase: f.fase, enviados: f.enviados,
      partes: leerLista(f.partes), consultas: f.consultas, aperturas: f.aperturas, creada: f.creada, faseDesde: f.fase_desde,
      campos: JSON.parse(f.texto), idExterno: f.id_externo || '', url: f.url || ''},
  };
}

export async function abrirSubida(env, {publicacion, subidaCifrada}) {
  return subidaCifrada ? descifrarFila(env, 'subida', publicacion, subidaCifrada, ['subida-caducada', 'reabrir']) : null;
}

export async function cerrarNoCargable(env, {publicacion, turno, ahora = Date.now()}) {
  const db = await base(env);
  const id = texto(publicacion);
  const f = await db.prepare(`SELECT c.generacion=p.generacion AS misma, d.activo AS activo FROM redes_publicaciones p
      LEFT JOIN redes_conexiones c ON c.id=p.conexion_id AND c.cliente=p.cliente AND c.red=p.red
      LEFT JOIN redes_destinos d ON d.id=p.destino_id AND ${UNION_CONEXION}
      WHERE p.id=?`).bind(id).first();
  const motivo = !f || f.misma === null || f.activo === null ? 'cuenta-desconectada'
    : f.misma === 0 ? 'conexion-caducada' : f.activo === 0 ? 'destino-inactivo' : 'cuenta-desconectada';
  await db.prepare(`${CERRAR} WHERE id=?3 AND estado='en_curso' AND ocupada_hasta=?4`).bind(motivo, ahora, id, turno).run();
  return motivo;
}

export async function contarApertura(env, {publicacion, turno}) {
  const db = await base(env);
  const id = texto(publicacion);
  const r = await db.prepare(`UPDATE redes_publicaciones SET aperturas=aperturas+1
      WHERE id=? AND estado='en_curso' AND ocupada_hasta=? AND aperturas<?`).bind(id, turno, MAX_APERTURAS).run();
  if (r.meta.changes === 1) return;
  const nuestra = await db.prepare(`SELECT 1 AS si FROM redes_publicaciones WHERE id=? AND estado='en_curso' AND ocupada_hasta=?`)
    .bind(id, turno).first();
  throw nuestra ? new ErrorRed('demasiados-intentos', 'fallo') : new ErrorRed('turno-perdido', 'reintentar');
}

// Se guarda ANTES de la llamada que no se puede repetir. Lanza para que nadie cree sin haberlo anotado.
export async function marcarCreando(env, {publicacion, turno, ahora = Date.now()}) {
  const anotado = turno > ahora && await escribirConTurno(env, {publicacion, turno},
    `fase='creando', fase_desde=?, actualizada=?`, [ahora, ahora]);
  if (!anotado) throw new ErrorRed('turno-perdido', 'reintentar');
}

/* Guarda el resultado de un paso y suelta el turno. Lo que `paso` no trae se queda como estaba, salvo el
 * aviso: es del momento y se borra si el paso no lo repite. `consultas` cuenta los pasos seguidos en
 * `procesar`: de ahí sale la espera creciente. `subida:null` la borra. */
export async function guardarPaso(env, {carga, paso, ahora = Date.now()}) {
  const {publicacion: pub, turno} = carga;
  const fase = paso.publicado ? 'publicado' : paso.fase;
  if (!fase) throw new TypeError('guardarPaso: el paso no trae fase');
  const consultas = fase !== pub.fase ? 0 : pub.consultas + (fase === 'procesar' ? 1 : 0);

  const cambios = {fase, consultas, aviso: paso.aviso || null, actualizada: ahora, ocupada_hasta: 0,
    siguiente_en: paso.esperarMs > 0 ? ahora + Math.ceil(paso.esperarMs) : 0};
  if (fase !== pub.fase) cambios.fase_desde = ahora;
  if (paso.enviados !== undefined) cambios.enviados = paso.enviados;
  if (paso.partes !== undefined) cambios.partes = JSON.stringify(paso.partes);
  if (paso.idExterno !== undefined) cambios.id_externo = paso.idExterno;
  if (paso.url !== undefined) cambios.url = paso.url;
  if (paso.subida !== undefined) cambios.subida = paso.subida && await cifrar(env, 'subida', pub, paso.subida);
  // Publicado: la dirección de subida ya no hace falta y es un secreto menos guardado.
  if (paso.publicado) Object.assign(cambios, {estado: 'publicado', error: null, subida: null, siguiente_en: 0});

  const columnas = Object.keys(cambios);
  return escribirConTurno(env, {publicacion: pub.id, turno}, columnas.map(c => `${c}=?`).join(', '), Object.values(cambios));
}

/* Un paso que publicó y llegó tarde a apuntarlo: mientras la red contestaba, alguien reconectó, desactivó o desconectó
 * la cuenta, o venció el turno, y la fila se cerró sin saberlo. El vídeo o el post existe, así que se corrige. Si sigue
 * en curso no se toca: lo lleva otra pestaña, que lo averiguará sola. Tampoco se vuelve a guardar la dirección de lo que
 * desconectar ya vació, y `vigente` solo se recupera si entre tanto no hay otra publicación de la misma pieza. */
export async function anotarPublicadoTarde(env, {publicacion, paso, ahora = Date.now()}) {
  const db = await base(env);
  const r = await db.prepare(`UPDATE redes_publicaciones AS p SET estado='publicado', error=NULL, aviso=?1, actualizada=?2,
        enviados=pieza_bytes, id_externo=CASE WHEN texto='{}' THEN NULL ELSE COALESCE(?3,id_externo) END,
        url=CASE WHEN texto='{}' THEN NULL ELSE COALESCE(?4,url) END,
        vigente=CASE WHEN EXISTS(SELECT 1 FROM redes_publicaciones o
          WHERE o.destino_id=p.destino_id AND o.pieza_id=p.pieza_id AND o.vigente=1 AND o.id<>p.id) THEN 0 ELSE 1 END
      WHERE p.id=?5 AND p.estado IN ('fallido','dudoso')`)
    .bind(paso.publicado ? paso.aviso || null : 'sigue-procesando', ahora, paso.idExterno || null, paso.url || null, texto(publicacion)).run();
  return r.meta.changes === 1;
}

/* Traduce un fallo a D1 y suelta el turno, siempre sin afirmar más de lo que se sabe. Las condiciones sobre
 * `fase` leen la fila, no la carga: entre medias pudo pasar a `creando`. */
export async function anotarError(env, {publicacion, turno, error, aperturaContada = true, ahora = Date.now()}) {
  const esperado = error instanceof ErrorRed;
  // Un error nuestro sin clasificar no da por perdida la subida; a medio crear acaba en dudoso (abajo).
  const clase = esperado ? error.clase : 'reintentar';
  const codigo = esperado ? error.codigo : 'error-interno';
  const escribir = (sql, valores) => escribirConTurno(env, {publicacion, turno}, `ocupada_hasta=0, actualizada=?, ${sql}`, [ahora, ...valores]);
  const FALLIDO = `estado='fallido', vigente=0, error=?, aviso=NULL, subida=NULL, siguiente_en=0`;
  const DUDOSO = `estado='dudoso', error=?, aviso=NULL, subida=NULL, siguiente_en=0`;
  const DEVOLVER_APERTURA = aperturaContada ? `, aperturas=CASE WHEN fase='abrir' THEN MAX(0,aperturas-1) ELSE aperturas END` : '';

  switch (clase) {
    case 'limite':
      // Un 429 nunca tira lo ya subido: se queda donde estaba, sin gastar apertura, y sigue en una hora.
      return escribir(`aviso='limite-diario', siguiente_en=?, fase=CASE WHEN fase='creando' THEN 'crear' ELSE fase END${DEVOLVER_APERTURA}`,
        [ahora + HORA]);
    case 'fallo':
      return escribir(FALLIDO, [codigo]);
    case 'dudoso':
      return escribir(DUDOSO, [codigo]);
    case 'reconectar':
      /* El vídeo que YouTube ya tiene está publicado aunque no podamos preguntar cómo va. A falta del último trozo no se
       * sabe. En `creando` sí: LinkedIn ha contestado que no, así que el post no existe. */
      return escribir(`estado=CASE WHEN ${EN_YOUTUBE} THEN 'publicado' WHEN ${ULTIMO_TROZO} THEN 'dudoso' ELSE 'fallido' END,
        vigente=CASE WHEN ${EN_YOUTUBE} OR ${ULTIMO_TROZO} THEN vigente ELSE 0 END, error=CASE WHEN ${EN_YOUTUBE} THEN NULL ELSE ? END,
        aviso=CASE WHEN ${EN_YOUTUBE} THEN 'sigue-procesando' ELSE NULL END, subida=NULL, siguiente_en=0`, [codigo]);
    case 'reabrir':
    case 'reintentar': {
      // A medio crear no se sabe si salió: nunca se vuelve a intentar solo.
      if (await escribirConTurno(env, {publicacion, turno}, `ocupada_hasta=0, actualizada=?, ${DUDOSO}`, [ahora, codigo], `fase='creando'`)) return true;
      if (clase === 'reintentar') {
        /* Un 5xx al abrir dice que la red no ha abierto nada: no gasta intento ni tope. Con un corte o un plazo vencido
         * no se sabe, y cuenta. */
        const noAbrio = codigo === 'youtube-no-disponible' || codigo === 'linkedin-no-disponible';
        /* El tope de una hora lo lleva el proveedor, pero si lo que falla es renovar el permiso no se llega a él. El vídeo
         * ya está en el canal: se dice eso y se deja de preguntar. */
        if (await escribirConTurno(env, {publicacion, turno}, `ocupada_hasta=0, actualizada=?, estado='publicado', error=NULL,
            aviso='sigue-procesando', subida=NULL, siguiente_en=0`, [ahora], `fase='procesar' AND ${EN_YOUTUBE} AND fase_desde<=${ahora - HORA}`)) return true;
        const [corta, media, larga] = ESPERAS_PROCESAR_MS;
        return escribir(`siguiente_en=?+CASE WHEN fase<>'procesar' THEN ${ESPERA_REINTENTO_MS}
            WHEN consultas<1 THEN ${corta} WHEN consultas<2 THEN ${media} ELSE ${larga} END,
          consultas=consultas+(fase='procesar')${noAbrio ? DEVOLVER_APERTURA : ''}`, [ahora]);
      }
      // Sin aperturas disponibles no hay otra oportunidad: se dice ahora, no en la vuelta siguiente.
      if (await escribirConTurno(env, {publicacion, turno}, `ocupada_hasta=0, actualizada=?, ${FALLIDO}`, [ahora, codigo], `aperturas>=${MAX_APERTURAS}`)) return true;
      return escribir(`fase='abrir', fase_desde=?, enviados=0, partes='[]', subida=NULL, id_externo=NULL, consultas=0, aviso=NULL, siguiente_en=0`, [ahora]);
    }
    default:
      throw new TypeError(`anotarError: clase desconocida «${clase}»`);
  }
}

// Toda escritura de un paso pasa por aquí: solo vale mientras el turno siga siendo nuestro.
async function escribirConTurno(env, {publicacion, turno}, asignaciones, valores, condicion = '1=1') {
  const db = await base(env);
  const r = await db.prepare(`UPDATE redes_publicaciones SET ${asignaciones} WHERE id=? AND estado='en_curso' AND ocupada_hasta=? AND ${condicion}`)
    .bind(...valores, texto(publicacion), turno).run();
  return r.meta.changes === 1;
}

// ---------------------------------------------------------------------------------------------
// Clientes

// Solo los que están en el mapeo: de los demás no se sabe qué piezas son suyas y no se puede publicar.
export async function listarClientes(env, permitidos) {
  if (permitidos !== null && !permitidos.length) return [];
  const db = await base(env);
  const {results} = await db.prepare('SELECT id, name FROM admiranext_commercial_projects ORDER BY name').all();
  return results.filter(c => clienteMapeado(c.id) && (permitidos === null || permitidos.includes(c.id)))
    .map(c => ({id: c.id, nombre: c.name}));
}

// ---------------------------------------------------------------------------------------------
// Valores

// Los ids llegan del navegador: cualquier cosa que no sea texto es un id que no existe.
function texto(valor) {
  return typeof valor === 'string' ? valor : '';
}

function exigirCorreo(email) {
  const persona = correo(email);
  if (!persona) throw new ErrorRed('sesion-requerida', 'fallo');
  return persona;
}

function exigirFecha(ms) {
  if (!Number.isSafeInteger(ms) || ms <= 0) throw new TypeError('redes: fecha de caducidad no válida');
  return ms;
}

// Nombre, foto y enlace vienen de la red y se pintan en la ventana.
function nombreCorto(valor) {
  return String(valor || '').slice(0, 200);
}

function soloHttps(valor) {
  try { return new URL(valor).protocol === 'https:' ? String(valor) : ''; } catch { return ''; }
}
