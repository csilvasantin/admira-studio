// Encuadre inteligente (Carlos, 18-dic-2026): el modo Normal del Adaptador recorta siguiendo al sujeto.
// Lógica pura, sin navegador: de las detecciones de la fuente (caras, personas, objetos y zonas de detalle,
// en píxeles de la fuente) al foco fx/fy de cada formato y, en vídeo, a una ruta de foco plano a plano que
// FFmpeg sigue con un recorte de posición variable. El detector (MediaPipe en el navegador) está en
// encuadre-detector.mjs; aquí solo se decide.
import {cropWindow} from './adapter-core.mjs?v=adapter-detail-1';

export const ENCUADRE = {
  version: 1,
  // Muestreo del vídeo: una muestra cada `paso` s, como mucho `muestras` (vídeos largos: paso mayor). Un
  // videoclip cambia de plano cada 2–3 s: con menos muestras, los planos cortos se quedarían sin ver.
  paso: 0.5, muestras: 240,
  // Dos muestras seguidas con firmas de color a más de `corte` (0–1) son un cambio de plano.
  corte: 0.42,
  // Dentro de un plano: si el foco varía menos que `fijo`, la cámara queda fija (mediana); si no, se
  // suaviza, no se mueve mientras el sujeto no salga de una holgura de `holgura` (evita la cámara que
  // «respira») y no va más rápido que `velocidad` (fracción del recorrido por segundo).
  fijo: 0.15, holgura: 0.05, velocidad: 0.3, suavizado: 5,
  // Una ruta con más de `claves` puntos se simplifica (Ramer–Douglas–Peucker, tolerancia `tolerancia`).
  claves: 48, tolerancia: 0.02,
  // «Auto»: recorta si el sujeto cabe al menos en `cabe` de su caja (de media en el vídeo).
  cabe: 0.9,
};

// Peso por clase: las caras mandan; los objetos grandes de fondo (mesas, sofás…) apenas cuentan.
const PESO = {cara: 3, persona: 1.6, objeto: 1, fondo: 0.35, detalle: 0.6};
const FONDO = new Set(['dining table', 'bed', 'couch', 'bench', 'chair', 'potted plant', 'tv', 'refrigerator', 'oven', 'sink', 'toilet']);
export const claseDe = (categoria) => categoria === 'person' ? 'persona' : FONDO.has(categoria) ? 'fondo' : 'objeto';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const area = (b) => Math.max(0, b.w) * Math.max(0, b.h);
const union = (cajas) => {
  const x0 = Math.min(...cajas.map(b => b.x)), y0 = Math.min(...cajas.map(b => b.y));
  const x1 = Math.max(...cajas.map(b => b.x + b.w)), y1 = Math.max(...cajas.map(b => b.y + b.h));
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
};
const dentro = (b, v) => {
  const w = Math.max(0, Math.min(b.x + b.w, v.x + v.w) - Math.max(b.x, v.x));
  const h = Math.max(0, Math.min(b.y + b.h, v.y + v.h) - Math.max(b.y, v.y));
  return area(b) > 0 ? (w * h) / area(b) : 1;
};

// Confianza mínima por clase. Las personas se aceptan antes (son el sujeto casi siempre); los objetos
// de COCO dudosos confunden platos de batería con paraguas o melenas con gatos: piden 0,5.
const MINIMO = {cara: 0.5, persona: 0.4, detalle: 0};
// Detecciones válidas de un fotograma: dentro de la imagen, con confianza y sin ocuparlo casi entero.
export function limpiar(cajas, fuente) {
  const W = fuente.ancho, H = fuente.alto, total = W * H;
  return (cajas || []).map(c => {
    const x = clamp(c.x, 0, W), y = clamp(c.y, 0, H);
    return {...c, x, y, w: clamp(c.x + c.w, 0, W) - x, h: clamp(c.y + c.h, 0, H) - y};
  }).filter(c => c.w > 2 && c.h > 2 && (c.score ?? 1) >= (MINIMO[c.clase] ?? 0.5)
    && (c.clase === 'detalle' || area(c) / total <= 0.85));
}

// Lo que no se debe perder de un fotograma: {caja, principal, punto, cara} o null si no hay nada.
// El protagonista es la detección de más peso (clase × confianza × √área relativa); el grupo, las de al
// menos la mitad de su peso. Si hay caras, el punto es el centro de las caras del grupo.
export function interes(cajas, fuente) {
  const todas = limpiar(cajas, fuente);
  // Las zonas de detalle (sin caras ni objetos) solo cuentan cuando no se ha detectado nada más.
  const fuertes = todas.filter(c => c.clase !== 'detalle'), ok = fuertes.length ? fuertes : todas;
  if (!ok.length) return null;
  const total = fuente.ancho * fuente.alto;
  const peso = c => (PESO[c.clase] ?? 1) * (c.score ?? 1) * Math.sqrt(area(c) / total);
  const orden = ok.map(c => ({c, p: peso(c)})).sort((a, b) => b.p - a.p);
  const principal = orden[0].c, grupo = orden.filter(o => o.p >= orden[0].p * 0.5).map(o => o.c);
  // Una cara dentro de una persona del grupo es la de esa persona: entra siempre, por pequeña que sea.
  ok.forEach(c => { if (c.clase === 'cara' && !grupo.includes(c) && grupo.some(g => g.clase === 'persona' && dentro(c, g) >= 0.8)) grupo.push(c); });
  const caras = grupo.filter(c => c.clase === 'cara');
  const foco = caras.length ? union(caras) : union(grupo);
  return {caja: union(grupo), principal, punto: {x: foco.x + foco.w / 2, y: foco.y + foco.h / 2}, cara: caras.length > 0};
}

// Ventana de recorte de un formato en píxeles de la fuente (no depende del foco).
export function ventana(fuente, W, H, zoom = 1) {
  const c = cropWindow(fuente, W, H, {fx: 0.5, fy: 0.5, zoom});
  return {w: c.w, h: c.h};
}
// El foco que centra la ventana en el punto, con aire sobre las caras cuando se recorta en vertical
// (la cara queda hacia el tercio superior en lugar de en el centro).
export function focoHacia(fuente, W, H, i, zoom = 1) {
  const v = ventana(fuente, W, H, zoom);
  if (!i) return {fx: 0.5, fy: 0.5};
  let cx = i.punto.x, cy = i.punto.y;
  if (i.cara && v.h < fuente.alto) cy += v.h * 0.12;
  // Si el grupo entero cabe, que quepa: se desplaza lo justo para no cortarlo.
  const g = i.caja;
  if (g.w <= v.w) cx = clamp(cx, g.x + g.w - v.w / 2, g.x + v.w / 2);
  if (g.h <= v.h) cy = clamp(cy, g.y + g.h - v.h / 2, g.y + v.h / 2);
  const fx = fuente.ancho > v.w ? clamp((cx - v.w / 2) / (fuente.ancho - v.w), 0, 1) : 0.5;
  const fy = fuente.alto > v.h ? clamp((cy - v.h / 2) / (fuente.alto - v.h), 0, 1) : 0.5;
  return {fx: +fx.toFixed(4), fy: +fy.toFixed(4)};
}
// Qué parte de la caja de interés queda dentro del recorte con ese foco (0–1).
export function cobertura(fuente, W, H, i, s) {
  if (!i) return 1;
  const c = cropWindow(fuente, W, H, s);
  return dentro(i.caja, {x: c.x, y: c.y, w: c.w, h: c.h});
}

// Firma de color de un fotograma (histograma normalizado) y distancia entre dos firmas (0–1).
export function firma(rgba, bins = 4) {
  const h = new Float64Array(bins ** 3), q = 256 / bins; let n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    h[(Math.floor(rgba[i] / q) * bins + Math.floor(rgba[i + 1] / q)) * bins + Math.floor(rgba[i + 2] / q)]++; n++;
  }
  return Array.from(h, v => n ? v / n : 0);
}
export const distancia = (a, b) => a && b ? a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / 2 : 0;
// Índices de las muestras que empiezan un plano nuevo (la 0 siempre empieza uno). Una muestra marcada
// `continua` por el detector (el cambio no fue instantáneo: fundido, paneo, destellos) no corta.
export function planos(muestras, umbral = ENCUADRE.corte) {
  const inicios = [0];
  for (let i = 1; i < muestras.length; i++) if (!muestras[i].continua && distancia(muestras[i - 1].firma, muestras[i].firma) > umbral) inicios.push(i);
  return inicios;
}

const mediana = (v) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function suavizar(v, n) {
  const r = n >> 1;
  return v.map((_, i) => { const a = v.slice(Math.max(0, i - r), i + r + 1); return a.reduce((s, x) => s + x, 0) / a.length; });
}
// Holgura: el foco se queda quieto mientras el valor no se aleje más de `banda`; si se aleja, lo sigue
// a esa distancia (como un operador que no corrige cada pequeño gesto).
function holgura(v, banda) {
  let quieto = v[0];
  return v.map(x => { if (x > quieto + banda) quieto = x - banda; else if (x < quieto - banda) quieto = x + banda; return quieto; });
}
function limitar(ts, v, max) {
  const out = [v[0]];
  for (let i = 1; i < v.length; i++) { const d = max * Math.max(1e-3, ts[i] - ts[i - 1]); out.push(clamp(v[i], out[i - 1] - d, out[i - 1] + d)); }
  return out;
}
// Ramer–Douglas–Peucker sobre los dos ejes a la vez (t es la abscisa).
function simplificar(p, eps) {
  if (p.length <= 2) return p;
  const a = p[0], b = p[p.length - 1]; let iMax = 0, dMax = -1;
  for (let i = 1; i < p.length - 1; i++) {
    const k = (p[i].t - a.t) / ((b.t - a.t) || 1);
    const d = Math.max(Math.abs(p[i].fx - (a.fx + (b.fx - a.fx) * k)), Math.abs(p[i].fy - (a.fy + (b.fy - a.fy) * k)));
    if (d > dMax) { dMax = d; iMax = i; }
  }
  if (dMax <= eps) return [a, b];
  return [...simplificar(p.slice(0, iMax + 1), eps).slice(0, -1), ...simplificar(p.slice(iMax), eps)];
}

// Ruta de foco de un formato: [{t, fx, fy, corte?}] ordenada. Cada plano empieza con `corte: true` (salto
// seco, como el montaje). `base` es el foco cuando un plano no tiene nada detectado.
export function ruta(muestras, fuente, W, H, {zoom = 1, base = {fx: 0.5, fy: 0.5}, cfg = ENCUADRE} = {}) {
  if (!muestras?.length) return [];
  const inicios = planos(muestras, cfg.corte), puntos = [];
  inicios.forEach((ini, k) => {
    const tramo = muestras.slice(ini, inicios[k + 1] ?? muestras.length);
    const focos = tramo.map(m => m.interes === undefined ? interes(m.cajas, fuente) : m.interes).map(i => i ? focoHacia(fuente, W, H, i, zoom) : null);
    const vistos = focos.filter(Boolean);
    const relleno = vistos.length ? {fx: mediana(vistos.map(f => f.fx)), fy: mediana(vistos.map(f => f.fy))} : base;
    // Huecos sin detección: el foco del vecino más cercano del plano (o la mediana del plano).
    const llenos = focos.map((f, i) => f || focos.slice(0, i).reverse().find(Boolean) || focos.slice(i).find(Boolean) || relleno);
    const ts = tramo.map(m => m.t);
    const eje = (k2) => {
      const v = llenos.map(f => f[k2]);
      if (Math.max(...v) - Math.min(...v) <= cfg.fijo) return v.map(() => mediana(v));
      return limitar(ts, holgura(suavizar(v, cfg.suavizado), cfg.holgura), cfg.velocidad);
    };
    const fx = eje('fx'), fy = eje('fy');
    let plano = ts.map((t, i) => ({t, fx: +fx[i].toFixed(4), fy: +fy[i].toFixed(4)}));
    plano = simplificar(plano, cfg.tolerancia);
    // El plano empieza en el corte afinado por el detector (`inicio`), no en la muestra que lo vio.
    plano[0] = {...plano[0], t: tramo[0].inicio ?? plano[0].t, corte: true};
    puntos.push(...plano);
  });
  puntos[0].t = 0;
  // Demasiados puntos (vídeo muy movido): se simplifica con más tolerancia hasta que quepan.
  let eps = cfg.tolerancia, r = puntos;
  while (r.length > cfg.claves && eps < 0.2) {
    eps *= 1.6;
    const cortes = r.map((p, i) => p.corte ? i : -1).filter(i => i >= 0);
    r = cortes.flatMap((c, k) => { const tr = r.slice(c, cortes[k + 1] ?? r.length); return simplificar(tr, eps).map((p, j) => j ? {t: p.t, fx: p.fx, fy: p.fy} : {...p, corte: true}); });
  }
  return r;
}
// Foco de la ruta en el instante t: interpolación lineal dentro del plano, salto en cada corte.
export function focoEn(r, t) {
  if (!r?.length) return null;
  let i = 0; while (i + 1 < r.length && r[i + 1].t <= t) i++;
  const a = r[i], b = r[i + 1];
  if (!b || b.corte) return {fx: a.fx, fy: a.fy};
  const k = clamp((t - a.t) / ((b.t - a.t) || 1), 0, 1);
  return {fx: a.fx + (b.fx - a.fx) * k, fy: a.fy + (b.fy - a.fy) * k};
}
// ¿Cuánto del sujeto se ve, de media, con esta ruta (o este foco fijo)?
export function coberturaMedia(muestras, fuente, W, H, s, r) {
  const v = (muestras || []).map(m => {
    const i = m.interes === undefined ? interes(m.cajas, fuente) : m.interes; if (!i) return null;
    return cobertura(fuente, W, H, i, {...s, ...(r?.length ? focoEn(r, m.t) : {})});
  }).filter(x => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 1;
}

// Expresión de FFmpeg (crop x o y, en píxeles de la fuente) que sigue la ruta con la variable t.
// `pos(f)` convierte el foco del eje en píxeles (la misma cuenta que cropWindow) y se redondea a par.
// El evaluador de FFmpeg admite unos 100 niveles de anidación: un videoclip con 150 planos no cabe en una
// cadena de if(), así que los tramos se reparten en un árbol equilibrado (profundidad log2 de los tramos).
export function expresion(r, eje, pos) {
  if (!r?.length) return '0';
  const px = p => Math.round(pos(p[eje]) / 2) * 2, n = v => +v.toFixed(3);
  const tramo = i => {
    const a = r[i], b = r[i + 1], A = px(a); if (!b || b.corte) return String(A);
    const B = px(b); return A === B ? String(A) : `${A}${B > A ? '+' : ''}${B - A}*(t-${n(a.t)})/${n(b.t - a.t) || 0.001}`;
  };
  const arbol = (i0, i1) => {
    if (i1 - i0 === 1) return tramo(i0);
    const m = (i0 + i1) >> 1;
    return `if(lt(t,${n(r[m].t)}),${arbol(i0, m)},${arbol(m, i1)})`;
  };
  return arbol(0, r.length);
}
// Argumentos del filtro crop con ruta: «crop=w:h:x='…':y='…'» (las comillas protegen las comas).
export function cropDinamico(fuente, W, H, s, r) {
  const v = cropWindow(fuente, W, H, s);
  const libreX = fuente.ancho - v.w, libreY = fuente.alto - v.h;
  const x = libreX > 0 ? expresion(r, 'fx', f => f * libreX) : '0';
  const y = libreY > 0 ? expresion(r, 'fy', f => f * libreY) : '0';
  return `crop=${v.w}:${v.h}:x='${x}':y='${y}'`;
}
// Muestras de un vídeo: instantes equiespaciados, como mucho cfg.muestras, el último antes del final.
export function instantes(duracion, cfg = ENCUADRE) {
  if (!(duracion > 0)) return [0];
  const paso = Math.max(cfg.paso, duracion / cfg.muestras), out = [];
  for (let t = 0; t < duracion - 0.05; t += paso) out.push(+t.toFixed(3));
  return out.length ? out : [0];
}

// Zona de detalle de un fotograma en escala de grises (w×h, 0–255): donde se concentra la energía de bordes
// (texto, producto, logotipo). Devuelve {x, y, w, h, score} en esas coordenadas o null si la energía está
// repartida (no hay una zona que destaque).
export function detalle(gris, w, h) {
  const e = new Float64Array(w * h); let total = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, v = Math.abs(gris[i + 1] - gris[i - 1]) + Math.abs(gris[i + w] - gris[i - w]);
    e[i] = v; total += v;
  }
  if (total <= 0) return null;
  const orden = Array.from(e).sort((a, b) => b - a), corte = orden[Math.floor(orden.length * 0.2)];
  let s = 0, sx = 0, sy = 0;
  for (let i = 0; i < e.length; i++) if (e[i] > corte) { s += e[i]; sx += (i % w) * e[i]; sy += Math.floor(i / w) * e[i]; }
  // Concentración: qué parte de la energía está en el 20 % de puntos más fuertes.
  const concentracion = s / total; if (!s || concentracion < 0.55) return null;
  const cx = sx / s, cy = sy / s; let vx = 0, vy = 0;
  for (let i = 0; i < e.length; i++) if (e[i] > corte) { vx += ((i % w) - cx) ** 2 * e[i]; vy += (Math.floor(i / w) - cy) ** 2 * e[i]; }
  const rx = Math.max(w * 0.06, 1.6 * Math.sqrt(vx / s)), ry = Math.max(h * 0.06, 1.6 * Math.sqrt(vy / s));
  const x0 = clamp(cx - rx, 0, w), y0 = clamp(cy - ry, 0, h), x1 = clamp(cx + rx, 0, w), y1 = clamp(cy + ry, 0, h);
  if ((x1 - x0) * (y1 - y0) > w * h * 0.7) return null;
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0, score: +Math.min(1, concentracion).toFixed(3)};
}
// ¿La ruta mueve la cámara? (si no, basta un foco fijo y el recorte de siempre).
export const rutaFija = (r) => !r?.length || r.every(p => Math.abs(p.fx - r[0].fx) < 1e-3 && Math.abs(p.fy - r[0].fy) < 1e-3);
// Cambia el recorte fijo de un trabajo de FFmpeg (el de composeFilter en modo recorte) por el que sigue la
// ruta. `c` es el cropWindow con el que se construyó el trabajo. Si el grafo no tiene ese recorte, no toca nada.
export function seguirJob(job, fuente, W, H, s, r) {
  if (rutaFija(r)) return job;
  const args = [...job.args], at = args.indexOf('-filter_complex'); if (at < 0) return job;
  const c = cropWindow(fuente, W, H, s), viejo = `crop=${c.w}:${c.h}:${c.x}:${c.y},scale=${W}:${H}:`;
  if (!args[at + 1].includes(viejo)) return job;
  args[at + 1] = args[at + 1].replace(viejo, `${cropDinamico(fuente, W, H, s, r)},scale=${W}:${H}:`);
  return {...job, args, encuadre: 'sujeto'};
}
