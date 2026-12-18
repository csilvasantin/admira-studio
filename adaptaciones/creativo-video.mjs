// Creativo vídeo · GOOD local (Carlos, 18-dic-2026): el puente de este Mac (127.0.0.1:6385, Wan 2.1 VACE
// 1.3B en ComfyUI) inventa los márgenes con movimiento durante TODO el vídeo, sin coste ni red. Trocea el
// vídeo en pasadas de 49 fotogramas a 16 fps que se solapan 9 y entrega el formato completo: fondo escalado
// y el original encima a su resolución, con fundido. Ver tools/creativo-good/completo.py.
export const GOOD_BASE = 'http://127.0.0.1:6385';
export const GOOD_COMPLETO = 'wan-vace-1.3b-completo-v1';
export const GOOD_VIDEO = {id: 'video', nombre: 'GOOD · vídeo con movimiento · este Mac', coste: 0};
export const MAX_SEGUNDOS = 600;
const L = 49, O = 9, S = L - O, FPS = 16, PRESUPUESTO = 560000, SEG_POR_TRAMO = 340;

const m16 = (v, arriba = true) => arriba ? Math.ceil(v / 16) * 16 : Math.max(16, Math.floor(v / 16) * 16);
// Lienzo del modelo: ~480p con la proporción del formato (mismo cálculo que el puente).
export function lienzoModelo(W, H) {
  const a = W / H;
  if (a >= 1) { const alto = Math.min(480, m16(Math.sqrt(PRESUPUESTO / a), false)); return {ancho: m16(alto * a), alto}; }
  const ancho = Math.min(480, m16(Math.sqrt(PRESUPUESTO * a), false)); return {ancho, alto: m16(ancho / a)};
}
export const tramos = N => N <= L ? 1 : 1 + Math.ceil((N - L) / S);
export function estimar(duracion, W, H, segPorTramo = SEG_POR_TRAMO) {
  const N = Math.max(1, Math.ceil(duracion * FPS - 1e-6)), m = lienzoModelo(W, H), n = tramos(N);
  return {tramos: n, segundos: Math.round(n * segPorTramo * m.ancho * m.alto / (864 * 480))};
}
export function duracionTxt(s) {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `≈ ${m} min` : `≈ ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
export const ambienteGood = a => String(a || '').split(/\s+/).filter(Boolean).join(' ').slice(0, 300);
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
// Identidad del trabajo en el puente: bytes del vídeo, formato, ambiente y ajustes. Permite recuperar un
// trabajo (en curso o hecho) tras recargar la página sin volver a subir ni a generar.
export async function claveGood(bytes, W, H, ambiente) {
  const digest = hex(await crypto.subtle.digest('SHA-256', bytes));
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${GOOD_COMPLETO}${digest}${W}x${H}${ambienteGood(ambiente)}${L}:${O}:20`)));
}
export async function saludGood(fetcher = fetch) {
  let d;
  try { const r = await fetcher(GOOD_BASE + '/health', {signal: AbortSignal.timeout(8000), credentials: 'omit'}); d = await r.json(); }
  catch (_) { throw new Error('good-offline'); }
  if (!d?.token || d?.completo?.engine !== GOOD_COMPLETO) throw new Error('good-version');
  if (!d.ok) throw new Error(d.motivo === 'modelos' ? 'good-modelos' : 'good-offline');
  return d;
}
export function clienteGood(token, fetcher = fetch) {
  const pedir = async (path, opt = {}) => {
    let r;
    try { r = await fetcher(GOOD_BASE + path, {credentials: 'omit', ...opt, headers: {'X-Creativo-Good': token, ...(opt.headers || {})}}); }
    catch (_) { throw new Error('good-offline'); }
    if (r.status === 404) return null;
    if (r.status === 409) throw new Error('good-ocupado');
    if (r.status === 400) throw new Error('good-formato');
    if (r.status === 413) throw new Error('good-grande');
    if (!r.ok) throw new Error('good-offline');
    return r;
  };
  const json = async r => r ? r.json() : null;
  return {
    estado: id => pedir(`/v2/jobs/${id}`, {signal: AbortSignal.timeout(10000)}).then(json),
    enviar: (blob, W, H, ambiente) => pedir(`/v2/jobs?w=${W}&h=${H}&ambiente=${encodeURIComponent(ambienteGood(ambiente))}`,
      {method: 'POST', body: blob, headers: {'Content-Type': 'application/octet-stream'}}).then(json),
    cancelar: id => pedir(`/v2/jobs/${id}/cancel`, {method: 'POST'}).then(json),
    seguir: id => pedir(`/v2/jobs/${id}/resume`, {method: 'POST'}).then(json),
    resultado: async id => { const r = await pedir(`/v2/jobs/${id}/result`); if (!r) throw new Error('good-offline'); return r.blob(); },
  };
}
// Texto del progreso de un trabajo del puente.
export function progresoTxt(job, en = false) {
  if (!job) return '';
  const quedan = job.remainingSeconds != null ? ` · ${en ? 'about' : 'quedan'} ${duracionTxt(job.remainingSeconds).replace('≈ ', en ? '' : '≈ ')}${en ? ' left' : ''}` : '';
  if (job.state === 'queued') return en ? 'Queued on this Mac…' : 'En cola en este Mac…';
  if (job.state === 'preparing') return en ? 'Preparing the original…' : 'Preparando el original…';
  if (job.state === 'muxing') return en ? 'Stitching the segments and placing the original on top…' : 'Cosiendo los tramos y poniendo el original encima…';
  if (job.state === 'generating') return en
    ? `Segment ${job.tramo} of ${job.tramos} · step ${job.step || 0}/${job.steps || 20}${quedan}. You can close the page: it keeps running on this Mac.`
    : `Tramo ${job.tramo} de ${job.tramos} · paso ${job.step || 0}/${job.steps || 20}${quedan}. Puedes cerrar la página: sigue en este Mac.`;
  return job.phase || '';
}
export function mensajeGood(e, en = false) {
  const m = {
    'good-offline': ['GOOD local no responde en este Mac (127.0.0.1:6385): tiene que estar encendido y con la sesión iniciada. También puedes usar GOOD o BEST con fondo fijo.', 'Local GOOD is not answering on this Mac (127.0.0.1:6385): it must be on and logged in. You can also use GOOD or BEST with a still background.'],
    'good-modelos': ['GOOD local está en marcha pero le faltan los pesos del modelo (unos 16 GB). Hay que volver a instalarlos en este Mac.', 'Local GOOD is running but its model weights (about 16 GB) are missing. They must be reinstalled on this Mac.'],
    'good-version': ['El GOOD local de este Mac es de una versión anterior: hay que actualizar su puente para vídeo completo.', 'This Mac has an older local GOOD: its bridge must be updated for full-length video.'],
    'good-ocupado': ['GOOD local está ocupado con otro trabajo. Espera a que termine.', 'Local GOOD is busy with another job. Wait for it to finish.'],
    'good-largo': [`GOOD local admite vídeos de hasta ${MAX_SEGUNDOS / 60} minutos.`, `Local GOOD accepts videos up to ${MAX_SEGUNDOS / 60} minutes.`],
    'good-formato': ['GOOD local no admite este formato.', 'Local GOOD does not support this format.'],
    'good-grande': ['El vídeo es demasiado grande para GOOD local (máximo 2 GB).', 'The video is too large for local GOOD (2 GB max).'],
    'good-fallo': ['Se ha detenido. Los tramos hechos se conservan: pulsa Generar para seguir desde ahí.', 'It stopped. Finished segments are kept: press Generate to continue from there.'],
    'good-resultado': ['No se pudo abrir el vídeo generado.', 'Could not open the generated video.'],
    'good-fuente': ['No se pudo leer el vídeo original para enviarlo.', 'Could not read the original video to send it.'],
  }[e];
  return m ? m[en ? 1 : 0] : '';
}
