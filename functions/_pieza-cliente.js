/* De quién es una pieza del Stock y de dónde sale: lo que decide si se puede publicar en las redes
 * de un cliente. Del navegador solo llega el id; todo lo demás se lee aquí del índice del Stock.
 *
 *   cargarIndice(f)                                  → items[] · lanza ErrorRed('stock-no-disponible','reintentar')
 *   evaluarPieza(items, id, cliente, opciones)       → Pieza, o null si el id no está en el Stock
 *   versionesDe(items, id)                           → [{id, num, formato, ancho, alto, titulo}], la original primero
 *   listarPublicables(items, {cliente, q, limite, …}) → Pieza[]: primero las del cliente, luego las genéricas
 *   origenPublicable(items, item)                    → {ok, motivo} · la regla E13, aislada para poder cambiarla
 *   clientesDe · gruposDe · clienteDe · visiblePara  → la deducción de assets/cliente-activo.js
 *
 * opciones = {mapeo, nombres}. `mapeo` es data/clientes-mapeo.json (valor por defecto). `nombres` son los
 * nombres de los clientes, como {id: nombre} o como la lista que da listarClientes() de _redes.js.
 *
 * Pieza = {id, num, titulo, comentario, tipo, mime, url, poster, ancho, alto, duracion, motor,
 *          publicable, motivo, sugerido, generica, origenVerificado}
 *   tipo              'video' | 'imagen' | null (audio, 3D, enlaces… no se publican)
 *   ancho, alto, duracion   null si el Stock no los sabe: la ventana los mide
 *   comentario        '' si es una nota interna del Adaptador (procedencia en JSON, subtítulos…)
 *   publicable/motivo motivo es null si se puede. Si no, en este orden:
 *       'pieza-no-admitida'      la dirección no es un fichero del Stock de esa pieza
 *       'formato-no-admitido'    ni vídeo ni imagen que alguna red acepte
 *       'pieza-importada'        viene de otra web, ella o alguna de las que se usaron para hacerla
 *       'origen-desconocido'     dice venir de una pieza que ya no está
 *       'falta-cliente'          no se ha elegido cliente
 *       'cliente-sin-mapear'     no hay reglas para saber qué piezas son de ese cliente
 *       'pieza-de-otro-cliente'  es de otro cliente, o de varios
 *   sugerido          id del cliente que se deduce, o null si no se deduce ninguno o hay varios
 *   generica          true si no se deduce ningún cliente ni grupo: se trata como de Admira
 *   origenVerificado  de momento, siempre false. Cada pieza nueva del Stock lleva `subidoPor: {tipo, sitio}` si consta
 *                     quién la subió, y null si no (pixer-worker/docs/stock-identidad.md). Cuando se dé por cerrada
 *                     la revisión de docs/exportador-redes.md, este campo podrá salir de ahí. Mientras tanto, quien
 *                     publica mira la pieza y el texto; la barrera es el permiso de _redes-permisos.js.
 *
 * El guion bajo inicial hace que Pages no publique este fichero como ruta.
 */
import {ErrorRed, pedir, validarUrlPieza} from './_redes-comun.js';
import MAPEO from '../data/clientes-mapeo.json' with {type: 'json'};
import CLIENTES from '../data/clientes.json' with {type: 'json'};

const ORIGEN_STOCK = 'https://stock.admira.store';
const URL_INDICE = `${ORIGEN_STOCK}/stock/index.json`;
const ESPERA_INDICE_MS = 20_000;
const MAX_SALTOS = 10;
const MAX_VERSIONES = 40;
const MAX_LISTA = 100;

// Lo que acepta al menos una de las redes. WebP y los «.bin» no los acepta ninguna.
const MIMES = {
  video: new Set(['video/mp4', 'video/webm', 'video/quicktime']),
  imagen: new Set(['image/jpeg', 'image/png', 'image/gif']),
};

// ---------------------------------------------------------------------------------------------
// Índice del Stock

/* Sin caché a propósito: lo normal es exportar en el Adaptador y pulsar «Publicar» acto seguido, y
 * una copia de hace un minuto todavía no tendría la pieza. */
export async function cargarIndice(f) {
  let datos;
  try {
    const r = await pedir(f, URL_INDICE, {
      headers: {Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; AdmiraStudioRedes/1.0)'},
      signal: AbortSignal.timeout(ESPERA_INDICE_MS),
    }, {hosts: [new URL(ORIGEN_STOCK).hostname]});
    if (r.status !== 200) {
      await r.body?.cancel();
      throw new Error(`stock ${r.status}`);
    }
    datos = await r.json();
  } catch (e) {
    throw new ErrorRed('stock-no-disponible', 'reintentar', e instanceof ErrorRed ? `${e.codigo} ${e.detalle}` : String(e?.message || e));
  }
  // Un índice vacío es una avería del Stock, no «esa pieza no existe».
  if (!Array.isArray(datos?.items) || !datos.items.length) throw new ErrorRed('stock-no-disponible', 'reintentar', 'índice sin piezas');
  return datos.items.filter(item => item && typeof item.id === 'string' && item.id);
}

// ---------------------------------------------------------------------------------------------
// Linaje: de qué otras piezas sale cada una

// Las tres formas de id del Stock: 1797703901531-grxltj (o link-1797…), auto-<20 hex> y xp-<16 hex>.
const ID = String.raw`(?:link-)?\d{13}-[a-z0-9]{1,8}|auto-[0-9a-f]{20}|xp-[0-9a-f]{16}`;
const ID_EXACTO = new RegExp(`^(?:${ID})$`);
const IDS_EN_TEXTO = new RegExp(String.raw`\b(?:${ID})\b`, 'g');
const ORIGEN_EN_PROMPT = /\borigen:?\s+(\S+)/gi;

const INDICES = new WeakMap();

// Búsquedas por id, referencia y huella. Se calculan una vez por índice descargado.
function indexar(items) {
  let indice = INDICES.get(items);
  if (indice) return indice;
  indice = {porId: new Map(), porRef: new Map(), porHuella: new Map(), linajes: new Map(), familias: null};
  for (const item of items) {
    if (!indice.porId.has(item.id)) indice.porId.set(item.id, item);
    if (item.externalRef) agrupar(indice.porRef, String(item.externalRef), item);
    if (item.contentHash) agrupar(indice.porHuella, String(item.contentHash).toLowerCase(), item);
  }
  INDICES.set(items, indice);
  return indice;
}

function agrupar(mapa, clave, item) {
  const grupo = mapa.get(clave);
  if (grupo) grupo.push(item); else mapa.set(clave, [item]);
}

const etiquetas = item => (Array.isArray(item.tags) ? item.tags : []).map(t => String(t).toLowerCase().trim().replace(/^#/, ''));

/* Enlaces que el Adaptador y el Creador escriben al guardar: `externalRef`, etiqueta `par-<id>`,
 * huella `transform-…-<sha256>` y «origen <id>» en el prompt. `perdida` avisa de que alguno apunta
 * a una pieza que ya no está. Las referencias de campaña (starbucks-gdg51-…:r6) no son ids: solo
 * unen a las piezas que comparten exactamente la misma. Con un id no se hace: dos adaptaciones del
 * mismo vídeo genérico, una para Starbucks y otra para Altadis, no son antecesoras la una de la otra. */
function enlacesDirectos(indice, item) {
  const piezas = new Set();
  let perdida = false;
  const porId = id => {
    if (id === item.id) return;
    const otra = indice.porId.get(id);
    if (otra) piezas.add(otra); else perdida = true;
  };
  const anadir = (lista = []) => lista.forEach(otra => { if (otra.id !== item.id) piezas.add(otra); });

  const ref = String(item.externalRef || '');
  if (ref) {
    const huella = /^transform-.*?([0-9a-f]{64})/i.exec(ref)?.[1].toLowerCase();
    const ids = ref.match(IDS_EN_TEXTO);
    if (huella) {
      if (indice.porHuella.has(huella)) anadir(indice.porHuella.get(huella)); else perdida = true;
    } else if (ids) ids.forEach(porId);
    else anadir(indice.porRef.get(ref));
  }
  for (const etiqueta of etiquetas(item)) {
    if (etiqueta.startsWith('par-') && ID_EXACTO.test(etiqueta.slice(4))) porId(etiqueta.slice(4));
  }
  for (const [, origen] of String(item.prompt || '').matchAll(ORIGEN_EN_PROMPT)) {
    if (indice.porId.has(origen) || ID_EXACTO.test(origen)) porId(origen);
    else anadir(indice.porRef.get(origen));
  }
  return {piezas, perdida};
}

/* Menciones a otras piezas en texto libre («Derivado H.264 de Stock 1315 (1790…)», la procedencia en
 * JSON de las campañas). Hay derivados de vídeos importados que solo lo dicen aquí. Cuentan como
 * antecesores, pero un id que no existe no bloquea: puede ser una simple cita. */
function menciones(indice, item) {
  const ids = `${item.prompt || ''} ${item.comment || ''}`.match(IDS_EN_TEXTO) || [];
  return ids.filter(id => id !== item.id).map(id => indice.porId.get(id)).filter(Boolean);
}

/* La pieza y todos sus antecesores, hasta 10 saltos. `visto` corta los ciclos. Si al llegar al tope
 * aún quedan antecesores por mirar, el origen se da por desconocido en lugar de por bueno. */
function linajeDe(items, item) {
  const indice = indexar(items);
  const guardado = indice.linajes.get(item);
  if (guardado) return guardado;
  const visto = new Set([item]);
  let frontera = [item], perdida = false;
  for (let salto = 0; frontera.length; salto++) {
    const siguiente = [];
    for (const actual of frontera) {
      const directos = enlacesDirectos(indice, actual);
      perdida ||= directos.perdida;
      for (const otra of [...directos.piezas, ...menciones(indice, actual)]) {
        if (visto.has(otra)) continue;
        if (salto >= MAX_SALTOS) { perdida = true; continue; }
        visto.add(otra);
        siguiente.push(otra);
      }
    }
    frontera = siguiente;
  }
  const linaje = {piezas: [...visto], perdida};
  indice.linajes.set(item, linaje);
  return linaje;
}

// ---------------------------------------------------------------------------------------------
// Origen

const MOTOR_IMPORTADOR = /yt-dlp|telegram import|pixeria import|^import$/i;
const CASA = /(^|\.)(admira\.(studio|store|tv|app|biz|live)|admiranext\.com)$/i;

function esWebAjena(direccion) {
  try {
    const {protocol, hostname} = new URL(direccion);
    return /^https?:$/.test(protocol) && !CASA.test(hostname);
  } catch { return false; }
}

/* ¿Esta pieza, por sí sola, está sacada de otra web? Por el motor o porque ella misma declara la
 * dirección: la cápsula con un fragmento ajeno (`capsuleSource`), el prompt que es una dirección
 * (así guarda yt-dlp lo que baja, y también lo doblado o capturado a mano) y «origen <dirección>».
 * En las cápsulas de texto la dirección es el libro o la noticia de la que hablan, no un fichero
 * copiado: el vídeo hecho a partir de ellas es de la casa. */
function esImportada(item) {
  if (MOTOR_IMPORTADOR.test(String(item.motor || '').trim())) return true;
  if (item.type === 'capsula' || item.type === 'guion') return false;
  const prompt = String(item.prompt || '').trim();
  return [
    item.capsuleSource?.sourceUrl,
    /^https?:\/\/\S+/i.exec(prompt)?.[0],
    /\borigen:?\s+(https?:\/\/\S+)/i.exec(`${prompt} ${item.comment || ''}`)?.[1],
  ].some(direccion => direccion && esWebAjena(direccion));
}

/* E13, decisión PROVISIONAL a confirmar por Carlos: lo importado y todo lo hecho a partir de ello no se
 * publica, tampoco con permiso de superusuario. Es lo que separa el importador del exportador ante las
 * políticas de YouTube. Para cambiar la regla basta con cambiar esta función. */
export function origenPublicable(items, item) {
  const {porHuella} = indexar(items);
  const {piezas, perdida} = linajeDe(items, item);
  // Mismos bytes que algo importado: es ese fichero, descargado y vuelto a subir como propio.
  const copiaDeImportada = p => p.contentHash && (porHuella.get(String(p.contentHash).toLowerCase()) || []).some(esImportada);
  if (piezas.some(p => esImportada(p) || copiaDeImportada(p))) return {ok: false, motivo: 'pieza-importada'};
  if (perdida) return {ok: false, motivo: 'origen-desconocido'};
  return {ok: true, motivo: null};
}

// ---------------------------------------------------------------------------------------------
// Cliente. Mismas reglas que assets/cliente-activo.js; test/redes-pieza.test.mjs comprueba que no se separen.

const slug = v => String(v ?? '').toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
const plano = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const NOMBRES = Object.fromEntries(CLIENTES.map(c => [c.id, c.nombre]));

function normalizarNombres(nombres) {
  return Array.isArray(nombres) ? Object.fromEntries(nombres.map(c => [c.id, c.nombre])) : nombres || NOMBRES;
}

const PATRONES = new WeakMap();

// Los patrones compilados de cada cliente y grupo, una vez por mapeo. Uno mal escrito se ignora, como en el navegador.
function patronesDe(regla, opciones) {
  let lista = PATRONES.get(regla);
  if (!lista) {
    lista = (regla.patrones || []).flatMap(p => { try { return [new RegExp(p, opciones)]; } catch { return []; } });
    PATRONES.set(regla, lista);
  }
  return lista;
}

// Cliente escrito a mano: primero la corrección del mapeo, luego el campo de la pieza.
function clienteExplicito(item, mapeo) {
  const asignaciones = mapeo.asignaciones || {};
  return slug((Object.hasOwn(asignaciones, item.id) && asignaciones[item.id]) || item.cliente || item.catalogo?.cliente || '');
}

// starbucks_paseodegracia_103_pantalla1 → starbucks: el nombre de un centro o pantalla empieza por su proyecto.
const cabezasDe = tags => tags.map(t => (t.indexOf('_') > 0 ? plano(t.slice(0, t.indexOf('_'))) : '')).filter(Boolean);
const textoDe = item => [item.title, item.name, item.prompt, item.comment].filter(Boolean).join(' \n ');

/* Todos los clientes que se deducen de una pieza. Varios = ambigua. */
export function clientesDe(item, {mapeo = MAPEO, nombres} = {}) {
  const clientes = mapeo.clientes || {}, nombreDe = normalizarNombres(nombres);
  const explicito = clienteExplicito(item, mapeo);
  if (explicito && (Object.hasOwn(clientes, explicito) || (mapeo.genericos || []).includes(explicito))) return [explicito];

  const tags = etiquetas(item), cabezas = cabezasDe(tags), encontrados = [];
  for (const [id, regla] of Object.entries(clientes)) {
    const propias = [id, ...(regla.tags || [])];
    const porEtiqueta = tags.some(t => propias.includes(t));
    const porCabeza = cabezas.length > 0 && [nombreDe[id], ...propias].some(n => n && cabezas.includes(plano(n)));
    if (porEtiqueta || porCabeza) encontrados.push(id);
  }
  // En orden y consumiendo lo que casa, para que «Starbucks México» no cuente también como «Starbucks».
  let texto = textoDe(item);
  for (const [id, regla] of Object.entries(clientes)) {
    for (const patron of patronesDe(regla, 'gi')) {
      const resto = texto.replace(patron, ' ');
      if (resto === texto) continue;
      if (!encontrados.includes(id)) encontrados.push(id);
      texto = resto;
    }
  }
  return encontrados;
}

/* Un grupo (Alsea) no es un cliente: es un nombre que vale por varios. */
export function gruposDe(item, {mapeo = MAPEO} = {}) {
  const explicito = clienteExplicito(item, mapeo), tags = etiquetas(item), cabezas = cabezasDe(tags), texto = textoDe(item);
  return Object.entries(mapeo.grupos || {}).filter(([id, regla]) => {
    const propias = [id, ...(regla.tags || [])];
    return explicito === id || tags.some(t => propias.includes(t)) || propias.some(n => cabezas.includes(plano(n)))
      || patronesDe(regla, 'i').some(patron => patron.test(texto));
  }).map(([id]) => id);
}

const miembrosDe = (grupo, mapeo) => mapeo.grupos?.[grupo]?.miembros || [];

// Un solo cliente → ése. Solo un grupo → su primer miembro (Alsea → Starbucks). Varios → null.
function unico(clientes, grupos, mapeo) {
  if (clientes.length) return clientes.length === 1 ? clientes[0] : null;
  return grupos.length === 1 ? miembrosDe(grupos[0], mapeo)[0] || null : null;
}

export function clienteDe(item, {mapeo = MAPEO, nombres} = {}) {
  return unico(clientesDe(item, {mapeo, nombres}), gruposDe(item, {mapeo}), mapeo);
}

/* ¿Puede verla una cuenta de ese cliente? Igual que visible() del navegador, salvo que aquí «admira» es
 * un cliente más: allí lo ve todo, pero publicar en las cuentas de Admira una pieza de Starbucks no. */
export function visiblePara(item, cliente, {mapeo = MAPEO, nombres} = {}) {
  return admite(clientesDe(item, {mapeo, nombres}), gruposDe(item, {mapeo}), cliente, mapeo);
}

function admite(clientes, grupos, cliente, mapeo) {
  if (clientes.length) return clientes.every(c => c === cliente || (mapeo.genericos || []).includes(c));
  return !grupos.length || grupos.some(g => miembrosDe(g, mapeo).includes(cliente));
}

/* Clientes de la pieza y de sus antecesores juntos: el 9:16 sin etiquetas de un vídeo de Altadis sigue
 * siendo de Altadis. `ajena` marca el campo «cliente» con alguien que no está en el mapeo (hoy «365»):
 * el navegador lo enseña como genérico, pero publicarlo en las cuentas de otro sería un error. */
function propiedad(items, item, {mapeo, nombres}) {
  const clientes = new Set(), grupos = new Set();
  let admitida = () => true, ajena = false;
  for (const pieza of linajeDe(items, item).piezas) {
    const suyos = clientesDe(pieza, {mapeo, nombres}), susGrupos = gruposDe(pieza, {mapeo}), antes = admitida;
    suyos.forEach(c => clientes.add(c));
    susGrupos.forEach(g => grupos.add(g));
    // Pieza a pieza: si no, un antecesor marcado solo con Alsea quedaría tapado por el cliente de otro.
    admitida = cliente => antes(cliente) && admite(suyos, susGrupos, cliente, mapeo);
    const explicito = clienteExplicito(pieza, mapeo);
    ajena ||= !!explicito && !suyos.includes(explicito) && !susGrupos.includes(explicito);
  }
  const concretos = [...clientes].filter(c => !(mapeo.genericos || []).includes(c));
  return {
    de: cliente => !ajena && admitida(cliente),
    generica: !ajena && !clientes.size && !grupos.size,
    sugerido: ajena ? null : unico(concretos.length ? concretos : [...clientes], [...grupos], mapeo),
  };
}

// ---------------------------------------------------------------------------------------------
// Pieza

const positivo = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);

function medidas(item) {
  const ancho = positivo(item.ancho ?? item.validacion?.ancho), alto = positivo(item.alto ?? item.validacion?.alto);
  return ancho && alto ? {ancho, alto} : {ancho: null, alto: null};
}

/* La dirección del índice lleva «?v=<bytes>» contra la caché y se conserva: sin él se podría publicar el fichero
 * anterior de una pieza reemplazada. Cualquier otra consulta se quita. Y tiene que ser un fichero de ESA pieza. */
function urlLimpia(item) {
  try {
    const u = new URL(item.url);
    if (!/^\?v=\d+$/.test(u.search)) u.search = '';
    const limpia = validarUrlPieza(u.href);
    return decodeURIComponent(limpia.pathname.split('/')[2]) === item.id ? limpia.href : '';
  } catch { return ''; }
}

// La miniatura del propio Stock: la CSP de /publicar/ no deja cargar las de api.admira.store ni de YouTube.
function posterDe(item, tipo, url) {
  for (const candidata of [item.thumbnail, item.poster]) {
    try { if (candidata && new URL(candidata).origin === ORIGEN_STOCK) return new URL(candidata).href; } catch { /* no es una dirección: se prueba la siguiente */ }
  }
  return tipo === 'imagen' ? url : '';
}

/* El comentario sirve para rellenar el texto de la publicación. En muchas adaptaciones no es un texto
 * sino una nota interna: «Formato 16:9 de 1794…», los subtítulos enteros o la procedencia en JSON. */
function comentarioDe(item) {
  const comentario = String(item.comment || '').trim();
  return /\{\s*"/.test(comentario) || comentario.search(IDS_EN_TEXTO) >= 0 ? '' : comentario;
}

const tipoDe = item => (item.type === 'video' ? 'video' : item.type === 'image' ? 'imagen' : null);
const mimeDe = item => String(item.mime || '').split(';')[0].trim().toLowerCase();

// Lo que impide publicarla sea cual sea el cliente, o null.
function motivoPropio(items, item) {
  if (!MIMES[tipoDe(item)]?.has(mimeDe(item))) return 'formato-no-admitido';
  if (!urlLimpia(item)) return 'pieza-no-admitida';
  return origenPublicable(items, item).motivo;
}

function evaluar(items, item, cliente, opciones) {
  const {mapeo} = opciones;
  const tipo = tipoDe(item), url = urlLimpia(item);
  const dueno = propiedad(items, item, opciones);

  let motivo = motivoPropio(items, item);
  if (!motivo) {
    if (!cliente) motivo = 'falta-cliente';
    else if (!Object.hasOwn(mapeo.clientes || {}, cliente)) motivo = 'cliente-sin-mapear';
    else if (!dueno.de(cliente)) motivo = 'pieza-de-otro-cliente';
  }
  return {
    id: item.id, num: item.num ?? null, titulo: String(item.title || '').trim(), comentario: comentarioDe(item),
    tipo, mime: mimeDe(item), url, poster: posterDe(item, tipo, url), ...medidas(item), duracion: positivo(item.validacion?.duracion),
    motor: String(item.motor || ''), publicable: !motivo, motivo,
    sugerido: dueno.sugerido, generica: dueno.generica, origenVerificado: false,
  };
}

export function evaluarPieza(items, id, cliente, {mapeo = MAPEO, nombres} = {}) {
  const item = indexar(items).porId.get(id);
  return item ? evaluar(items, item, cliente, {mapeo, nombres: normalizarNombres(nombres)}) : null;
}

// ---------------------------------------------------------------------------------------------
// Versiones

const FORMATOS = [['16:9', 16 / 9], ['9:16', 9 / 16], ['1:1', 1], ['4:5', 4 / 5], ['5:4', 5 / 4], ['4:3', 4 / 3], ['3:4', 3 / 4], ['21:9', 21 / 9]];

// Por las medidas. Sin ellas, por lo que digan las etiquetas, el título o el comentario. '' si no consta.
function formatoDe(item) {
  const {ancho, alto} = medidas(item);
  if (ancho) {
    const proporcion = ancho / alto;
    return FORMATOS.find(([, p]) => Math.abs(proporcion / p - 1) < 0.02)?.[0] || `${ancho}×${alto}`;
  }
  const texto = [...etiquetas(item), item.title, item.prompt, item.comment].filter(Boolean).join(' ');
  return /\b(16:9|9:16|1:1|4:5|5:4|4:3|3:4|21:9)\b/.exec(texto)?.[1] || '';
}

// Quién está enlazado con quién, en los dos sentidos. Sin las menciones: un montaje no es una versión de sus partes.
function familias(items) {
  const indice = indexar(items);
  if (indice.familias) return indice.familias;
  const vecinos = new Map(items.map(item => [item, {padres: new Set(), hijos: new Set()}]));
  for (const item of items) {
    for (const origen of enlacesDirectos(indice, item).piezas) {
      vecinos.get(item).padres.add(origen);
      vecinos.get(origen)?.hijos.add(item);
    }
  }
  indice.familias = vecinos;
  return vecinos;
}

/* La misma creación en otros formatos: la original, sus adaptaciones y las de éstas, del mismo tipo que
 * la pieza pedida. Como mucho 40, las más recientes; la pedida está siempre. No dice si se pueden
 * publicar: para eso, evaluarPieza() con cada una. */
export function versionesDe(items, id) {
  const pedida = indexar(items).porId.get(id);
  if (!pedida) return [];
  const vecinos = familias(items), familia = new Set([pedida]);
  for (const item of familia) {
    const {padres, hijos} = vecinos.get(item);
    for (const otra of [...padres, ...hijos]) familia.add(otra);
  }
  const creada = item => String(item.createdAt || '');
  const recientes = [...familia].filter(item => item !== pedida && item.type === pedida.type)
    .sort((a, b) => creada(b).localeCompare(creada(a))).slice(0, MAX_VERSIONES - 1);
  // Por fecha, la más antigua es la original: una adaptación no puede ser anterior a su origen.
  return [pedida, ...recientes].sort((a, b) => creada(a).localeCompare(creada(b)))
    .map(item => ({id: item.id, num: item.num ?? null, formato: formatoDe(item), ...medidas(item), titulo: String(item.title || '').trim()}));
}

// ---------------------------------------------------------------------------------------------
// Listado

const sinAcentos = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// «#1234» es ese número. Cualquier otra cosa: todas las palabras, en cualquier orden y sin mirar acentos.
function buscador(q) {
  const consulta = sinAcentos(q).trim();
  if (!consulta) return () => true;
  const numero = /^#(\d+)$/.exec(consulta)?.[1];
  if (numero) return item => String(item.num) === numero;
  const palabras = consulta.split(/\s+/);
  return item => {
    const texto = sinAcentos([item.num, item.id, item.title, item.comment, ...etiquetas(item)].join(' '));
    return palabras.every(p => texto.includes(p));
  };
}

/* Las piezas que ese cliente puede publicar: primero las que se deducen suyas y después las genéricas
 * de Admira, cada parte de la más reciente a la más antigua. */
export function listarPublicables(items, {cliente, q = '', limite = 40, mapeo = MAPEO, nombres} = {}) {
  const casa = buscador(q), opciones = {mapeo, nombres: normalizarNombres(nombres)};
  const tope = Math.min(Math.max(Math.trunc(Number(limite)) || 40, 1), MAX_LISTA);
  const publicables = items
    // Dos de cada tres son importadas: se descartan antes de deducir de quién son, que es lo caro.
    .filter(item => casa(item) && !motivoPropio(items, item))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .map(item => evaluar(items, item, cliente, opciones))
    .filter(pieza => pieza.publicable);
  const propia = pieza => pieza.sugerido === cliente;
  return [...publicables.filter(propia), ...publicables.filter(pieza => !propia(pieza))].slice(0, tope);
}
