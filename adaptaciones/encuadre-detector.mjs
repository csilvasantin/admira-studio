// Detector del encuadre inteligente (Carlos, 18-dic-2026): MediaPipe Tasks Vision en este navegador, sin
// coste y sin enviar la fuente a ningún servidor. Caras (BlazeFace) + personas y objetos (EfficientDet-Lite0)
// y, cuando no hay nada de eso, la zona de más detalle. Todo se descarga fijado por versión y se comprueba
// por SHA-256 antes de ejecutarlo (como libheif y fflate). La decisión del encuadre está en encuadre-core.mjs.
import {claseDe, firma, detalle, instantes, distancia, ENCUADRE} from './encuadre-core.mjs';

const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/';
const MODELOS = 'https://storage.googleapis.com/mediapipe-models/';
export const MEDIAPIPE = {
  version: '1.4.0', licencia: 'Apache-2.0',
  bundle: {url: CDN + 'vision_bundle.mjs', bytes: 156393, sha256: '17897aaa970254b67480e15e574a07eefff881b837e64e686e0b09ccd1db80e6'},
  loader: {url: CDN + 'wasm/vision_wasm_internal.js', bytes: 336883, sha256: '6923fb81cd329cc178bf6431810b075a5318ed82d4727ed0c14b99b4657159bb'},
  wasm: {url: CDN + 'wasm/vision_wasm_internal.wasm', bytes: 14754812, sha256: 'f576c8eb51efd419e700b13c5802cfb9df1d150e1ada442a73eb1194bb2683e3'},
  caras: {url: MODELOS + 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite', bytes: 229746, sha256: 'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f'},
  objetos: {url: MODELOS + 'object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite', bytes: 4602795, sha256: '0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb'},
};
const LADO = 640; // lado mayor del fotograma que ve el detector

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function descargar(item, signal, onBytes) {
  const r = await fetch(item.url, {credentials: 'omit', signal});
  if (!r.ok || !r.body) throw new Error('encuadre-descarga');
  const partes = [], lector = r.body.getReader(); let n = 0;
  for (;;) { const {done, value} = await lector.read(); if (done) break; partes.push(value); n += value.length; onBytes(value.length); if (n > item.bytes * 1.01) throw new Error('encuadre-tamano'); }
  const buf = new Uint8Array(n); let o = 0; for (const p of partes) { buf.set(p, o); o += p.length; }
  if (hex(await crypto.subtle.digest('SHA-256', buf)) !== item.sha256) throw new Error('encuadre-integridad');
  return buf;
}

let cargando = null;
// {detectar(canvas) → cajas en píxeles del canvas}. Se carga una vez por página.
export function crearDetector({onCarga = () => {}, signal} = {}) {
  if (!cargando) cargando = (async () => {
    const piezas = ['bundle', 'loader', 'wasm', 'caras', 'objetos'], total = piezas.reduce((s, k) => s + MEDIAPIPE[k].bytes, 0);
    let hecho = 0; const avance = b => { hecho += b; onCarga(Math.min(1, hecho / total)); };
    const [bundle, loader, wasm, caras, objetos] = await Promise.all(piezas.map(k => descargar(MEDIAPIPE[k], signal, avance)));
    const url = (bytes, type) => URL.createObjectURL(new Blob([bytes], {type}));
    const urls = {bundle: url(bundle, 'text/javascript'), loader: url(loader, 'text/javascript'), wasm: url(wasm, 'application/wasm')};
    try {
      const mp = await import(/* @vite-ignore */ urls.bundle);
      const fileset = {wasmLoaderPath: urls.loader, wasmBinaryPath: urls.wasm};
      // Una tarea detrás de otra: cada una carga el cargador del WASM y lo retira al terminar.
      const crear = async (delegate) => {
        const c = await mp.FaceDetector.createFromOptions(fileset, {baseOptions: {modelAssetBuffer: caras.slice(), delegate}, runningMode: 'IMAGE', minDetectionConfidence: 0.5});
        try { return [c, await mp.ObjectDetector.createFromOptions(fileset, {baseOptions: {modelAssetBuffer: objetos.slice(), delegate}, runningMode: 'IMAGE', scoreThreshold: 0.35, maxResults: 8})]; }
        catch (e) { try { c.close(); } catch (_) {} throw e; }
      };
      let tareas; try { tareas = await crear('GPU'); } catch (_) { tareas = await crear('CPU'); }
      return {caras: tareas[0], objetos: tareas[1]};
    } finally { Object.values(urls).forEach(u => URL.revokeObjectURL(u)); }
  })().catch(e => { cargando = null; throw e; });
  return cargando.then(t => ({
    detectar(canvas) {
      const out = [];
      for (const d of t.caras.detect(canvas).detections || []) {
        const b = d.boundingBox; if (b) out.push({clase: 'cara', x: b.originX, y: b.originY, w: b.width, h: b.height, score: d.categories?.[0]?.score ?? 0.5});
      }
      for (const d of t.objetos.detect(canvas).detections || []) {
        const b = d.boundingBox, c = d.categories?.[0]; if (b && c) out.push({clase: claseDe(c.categoryName), categoria: c.categoryName, x: b.originX, y: b.originY, w: b.width, h: b.height, score: c.score});
      }
      return out;
    },
  }));
}

// Lienzos de trabajo: el fotograma para el detector, la miniatura de la firma y la de la zona de detalle.
function lienzos() {
  const c = document.createElement('canvas'), mini = document.createElement('canvas'), gris = document.createElement('canvas');
  mini.width = 32; mini.height = 18; gris.width = 64; gris.height = 36;
  const opt = {willReadFrequently: true};
  return {c, mini, gris, cm: mini.getContext('2d', opt), cg: gris.getContext('2d', opt)};
}
function firmaDe(L, el) { L.cm.drawImage(el, 0, 0, 32, 18); return firma(L.cm.getImageData(0, 0, 32, 18).data); }
// Una muestra: firma, cajas en píxeles de la fuente y, si no hay nada, la zona de detalle.
function muestra(L, det, el, w, h, fuente, t) {
  const k = Math.min(1, LADO / Math.max(w, h));
  L.c.width = Math.max(2, Math.round(w * k)); L.c.height = Math.max(2, Math.round(h * k));
  L.c.getContext('2d').drawImage(el, 0, 0, L.c.width, L.c.height);
  const sx = fuente.ancho / L.c.width, sy = fuente.alto / L.c.height;
  const cajas = det.detectar(L.c).map(b => ({...b, x: b.x * sx, y: b.y * sy, w: b.w * sx, h: b.h * sy}));
  if (!cajas.length) {
    L.cg.drawImage(el, 0, 0, 64, 36);
    const px = L.cg.getImageData(0, 0, 64, 36).data, g = new Uint8Array(64 * 36);
    for (let i = 0; i < g.length; i++) g[i] = (px[i * 4] * 299 + px[i * 4 + 1] * 587 + px[i * 4 + 2] * 114) / 1000;
    const d = detalle(g, 64, 36);
    if (d) cajas.push({clase: 'detalle', x: d.x * fuente.ancho / 64, y: d.y * fuente.alto / 36, w: d.w * fuente.ancho / 64, h: d.h * fuente.alto / 36, score: d.score});
  }
  return {t, firma: firmaDe(L, el), cajas};
}

// Imagen fija o fotograma actual de un GIF: una sola muestra.
export async function analizarImagen(el, fuente, {onCarga, signal} = {}) {
  const det = await crearDetector({onCarga, signal});
  const w = el.naturalWidth || el.videoWidth || el.width, h = el.naturalHeight || el.videoHeight || el.height;
  return [muestra(lienzos(), det, el, w, h, fuente, 0)];
}

const evento = (el, ev, ms = 10000) => new Promise((resolve, reject) => {
  const tm = setTimeout(() => { el.removeEventListener('error', fallo); reject(new Error('encuadre-tiempo')); }, ms);
  const fallo = () => { clearTimeout(tm); reject(new Error('encuadre-video')); };
  el.addEventListener(ev, () => { clearTimeout(tm); el.removeEventListener('error', fallo); resolve(); }, {once: true});
  el.addEventListener('error', fallo, {once: true});
});
async function buscar(v, t) {
  const destino = Math.max(0, Math.min(t + 0.005, (v.duration || t + 1) - 0.001));
  if (Math.abs(v.currentTime - destino) < 1e-4 && v.readyState >= 2) return;
  const p = evento(v, 'seeked'); v.currentTime = destino; await p;
}
// Vídeo: muestras repartidas por toda la duración y cada cambio de plano afinado a ~1/16 del paso.
export async function analizarVideo(url, fuente, {onCarga, onProgreso = () => {}, signal, cfg = ENCUADRE} = {}) {
  const det = await crearDetector({onCarga, signal});
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.src = url;
  try {
    if (v.readyState < 1) await evento(v, 'loadedmetadata', 20000);
    const ts = instantes(v.duration, cfg), L = lienzos(), out = [];
    for (let i = 0; i < ts.length; i++) {
      if (signal?.aborted) throw new Error('encuadre-cancelado');
      await buscar(v, ts[i]);
      out.push(muestra(L, det, v, v.videoWidth, v.videoHeight, fuente, ts[i]));
      onProgreso((i + 1) / (ts.length + 4));
    }
    // Afinar los cortes: bisección entre la última muestra del plano anterior y la primera del nuevo.
    // Un corte de verdad es instantáneo: al final el salto de color sigue entero entre dos instantes muy
    // cercanos. Si se ha repartido (fundido, paneo, luces de escenario), no es un corte: `continua`.
    const cortes = out.map((m, i) => i && distancia(out[i - 1].firma, m.firma) > cfg.corte ? i : 0).filter(Boolean);
    for (const [n, i] of cortes.entries()) {
      let a = out[i - 1].t, b = out[i].t, fa = out[i - 1].firma, fb = out[i].firma;
      for (let k = 0; k < 5 && b - a > 0.04; k++) {
        if (signal?.aborted) throw new Error('encuadre-cancelado');
        const m = (a + b) / 2; await buscar(v, m); const f = firmaDe(L, v);
        if (distancia(f, fa) <= distancia(f, fb)) { a = m; fa = f; } else { b = m; fb = f; }
      }
      if (distancia(fa, fb) < 0.5 * distancia(out[i - 1].firma, out[i].firma)) out[i].continua = true;
      else out[i].inicio = +b.toFixed(3);
      onProgreso((ts.length + 4 * (n + 1) / cortes.length) / (ts.length + 4));
    }
    onProgreso(1);
    return out;
  } finally { try { v.removeAttribute('src'); v.load(); } catch (_) {} }
}
