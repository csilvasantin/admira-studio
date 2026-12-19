// Custom (Carlos, 19-dic-2026): el tercer formato por defecto del Adaptador, junto a vertical y horizontal.
// Es la composición de pantallas del canvas de XpaceOS en Win95 (www.admira.live). Aquí se valida, se guarda en
// este navegador y se convierte en formatos: uno por cada medida distinta del plano.
//
// XpaceOS guarda su plano en el localStorage de admira.live, que este dominio no puede leer. Llega de dos maneras:
//   · XpaceOS → «Usar en Adaptador» abre esta página con #xpaceos=<plano> (el fragmento no viaja al servidor);
//   · Adaptador → «Traer de XpaceOS» abre PUENTE, que lee el plano en su propio dominio y lo devuelve con postMessage.
export const CUSTOM_KEY = 'pixeria.adapter.custom.v1';
export const XPACEOS_URL = 'https://www.admira.live/windows95/';
export const PUENTE = 'https://www.admira.live/windows95/plano-adaptador.html';
export const ORIGENES = ['https://www.admira.live', 'https://admira.live'];
export const PARAM = 'xpaceos';
export const MAX_PANTALLAS = 24;
// Mismos topes que un tamaño personalizado de la biblioteca (customFormat).
export const MIN_LADO = 64, MAX_LADO = 3840, MAX_AREA = 3840 * 2160;

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const lado = v => Number.isFinite(+v) && +v >= 1 && +v <= 20000 ? Math.round(+v) : null;
const punto = v => Number.isFinite(+v) ? Math.max(-200000, Math.min(200000, Math.round(+v))) : 0;

// Plano = {v:1, xpace, nombre, at, pantallas:[{id, nombre, x, y, w, h, navegador?, pw?, ph?}]}
//   w, h     resolución real ya girada; null si XpaceOS no la conoce.
//   pw, ph   tamaño con el que se dibuja en el canvas, solo si no es el real (la taza se amplía 20×).
export function limpiarPlano(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.pantallas)) return null;
  const vistos = new Set(), pantallas = [];
  for (const p of raw.pantallas.slice(0, MAX_PANTALLAS)) {
    const id = String(p?.id ?? '');
    if (!ID_RE.test(id) || vistos.has(id)) continue;
    vistos.add(id);
    const w = lado(p.w), h = lado(p.h), pw = lado(p.pw), ph = lado(p.ph), conocida = !!(w && h);
    pantallas.push({id, nombre: texto(p.nombre, 80) || id, x: punto(p.x), y: punto(p.y), w: conocida ? w : null, h: conocida ? h : null,
      ...(p.navegador === true ? {navegador: true} : {}), ...(pw && ph ? {pw, ph} : {})});
  }
  if (!pantallas.length) return null;
  const at = Number.isFinite(Date.parse(raw.at)) ? new Date(raw.at).toISOString() : null;
  return {v: 1, xpace: ID_RE.test(String(raw.xpace ?? '')) ? raw.xpace : 'navegador', nombre: texto(raw.nombre, 80) || 'XpaceOS', at, pantallas};
}

const par = v => Math.max(2, Math.floor(v / 2) * 2);
// Medida exportable: par, como pide H.264, y dentro de los topes sin cambiar la proporción.
export function medidaExportable(w, h) {
  if (!w || !h) return null;
  const k = Math.min(1, MAX_LADO / Math.max(w, h), Math.sqrt(MAX_AREA / (w * h)));
  const W = par(w * k), H = par(h * k);
  return Math.min(W, H) < MIN_LADO ? null : [W, H];
}

// Un formato por medida distinta: dos pantallas iguales reciben la misma adaptación. No entran «Este navegador» (su
// medida es la de la ventana, no la de una pantalla), las que no tienen resolución, las menores de 64 px (la taza
// lleva GIF, no vídeo) ni las que ya son el vertical o el horizontal por defecto.
export function formatosDePlano(plano, en = false) {
  const porMedida = new Map(), omitidas = [];
  for (const p of plano?.pantallas || []) {
    const omitir = motivo => omitidas.push({id: p.id, nombre: p.nombre, motivo});
    if (p.navegador) { omitir('navegador'); continue; }
    if (!p.w || !p.h) { omitir('sin-resolucion'); continue; }
    const m = medidaExportable(p.w, p.h);
    if (!m) { omitir('pequena'); continue; }
    const clave = m.join('x');
    if (clave === '1080x1920' || clave === '1920x1080') { omitir('ya-por-defecto'); continue; }
    if (!porMedida.has(clave)) porMedida.set(clave, {m, nombres: []});
    porMedida.get(clave).nombres.push(p.nombre);
  }
  const formatos = [...porMedida].map(([clave, {m, nombres}]) => {
    const nombre = nombres.length > 1 ? `${nombres[0]} +${nombres.length - 1}` : nombres[0];
    return {id: `xpaceos-${clave}`, nombre, nameEn: nombre, uso: `Custom · XpaceOS · ${nombres.join(' · ')}`, useEn: `Custom · XpaceOS · ${nombres.join(' · ')}`,
      custom: m, category: 'digital', native: true, on: true, xpaceos: true, pantallas: nombres.length};
  });
  return {formatos, omitidas};
}

export function leerCustom(storage) {
  try { return limpiarPlano(JSON.parse(storage.getItem(CUSTOM_KEY) || 'null')); } catch (_) { return null; }
}
export function guardarCustom(storage, plano) {
  const limpio = limpiarPlano(plano); if (!limpio) return null;
  try { storage.setItem(CUSTOM_KEY, JSON.stringify(limpio)); } catch (_) { /* sin almacén: vale para esta visita */ }
  return limpio;
}
export function quitarCustom(storage) { try { storage.removeItem(CUSTOM_KEY); } catch (_) {} }

// #xpaceos=<base64url(JSON)>. Devuelve null si no está o no es un plano.
export function planoDeFragmento(hash) {
  const v = new URLSearchParams(String(hash || '').replace(/^#/, '')).get(PARAM);
  if (!v || v.length > 16000 || !/^[A-Za-z0-9_-]+$/.test(v)) return null;
  try {
    const bytes = Uint8Array.from(atob(v.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    return limpiarPlano(JSON.parse(new TextDecoder().decode(bytes)));
  } catch (_) { return null; }
}

// Caja del plano y cada pantalla en porcentaje, para dibujarlo igual que en el canvas.
export function mapaDePlano(plano) {
  // «Este navegador» no guarda su medida en XpaceOS: si no llega, no se dibuja con un tamaño inventado.
  const cajas = (plano?.pantallas || []).filter(p => !p.navegador || p.w).map(p => ({id: p.id, nombre: p.nombre, navegador: !!p.navegador, x: p.x, y: p.y, w: p.pw || p.w || 400, h: p.ph || p.h || 400}));
  if (!cajas.length) return {w: 0, h: 0, cajas: []};
  const x0 = Math.min(...cajas.map(c => c.x)), y0 = Math.min(...cajas.map(c => c.y));
  const w = Math.max(...cajas.map(c => c.x + c.w)) - x0, h = Math.max(...cajas.map(c => c.y + c.h)) - y0;
  return {w, h, cajas: cajas.map(c => ({...c, x: c.x - x0, y: c.y - y0}))};
}

// Abre la página puente de admira.live y espera su plano. Solo vale lo que llega de esa ventana y de ese dominio.
// Si hay que iniciar sesión en admira.live, la ventana lo pide y el plano llega después.
export function pedirPlano({win = window, puente = PUENTE, origenes = ORIGENES, espera = 180000} = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(puente); url.searchParams.set('para', win.location.origin);
    const pop = win.open(url.href, 'xpaceos-plano', 'popup,width=480,height=460');
    if (!pop) { reject(new Error('popup')); return; }
    let reloj = 0, vigia = 0;
    const fin = (salida, valor) => { clearTimeout(reloj); clearInterval(vigia); win.removeEventListener('message', oir); salida(valor); };
    const oir = e => {
      if (e.source !== pop || !origenes.includes(e.origin) || e.data?.tipo !== 'xpaceos-plano') return;
      const plano = limpiarPlano(e.data.plano);
      if (plano) fin(resolve, plano); else fin(reject, new Error(e.data.error === 'vacio' ? 'vacio' : 'plano'));
    };
    win.addEventListener('message', oir);
    vigia = setInterval(() => { if (pop.closed) fin(reject, new Error('cerrada')); }, 700);
    reloj = setTimeout(() => { try { pop.close(); } catch (_) {} fin(reject, new Error('espera')); }, espera);
  });
}
export function mensajeCustom(error, en = false) {
  const m = {
    popup: ['El navegador ha bloqueado la ventana de XpaceOS. Permite ventanas emergentes en admira.studio y vuelve a pulsar.', 'The browser blocked the XpaceOS window. Allow pop-ups on admira.studio and try again.'],
    vacio: ['XpaceOS no tiene todavía un plano en este navegador. Ábrelo, coloca tus pantallas y vuelve a traerlo.', 'XpaceOS has no layout in this browser yet. Open it, place your screens and bring it again.'],
    cerrada: ['El plano no ha llegado: la ventana de XpaceOS se ha cerrado o te ha pedido iniciar sesión. Inicia sesión en admira.live y vuelve a pulsar. Custom no ha cambiado.', 'The layout did not arrive: the XpaceOS window closed or asked you to sign in. Sign in to admira.live and try again. Custom has not changed.'],
    espera: ['XpaceOS no ha respondido. Custom no ha cambiado.', 'XpaceOS did not answer. Custom has not changed.'],
  }[error?.message] || ['No se pudo leer el plano de XpaceOS. Custom no ha cambiado.', 'Could not read the XpaceOS layout. Custom has not changed.'];
  return en ? m[1] : m[0];
}
