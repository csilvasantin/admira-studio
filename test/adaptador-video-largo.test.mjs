import test from 'node:test';
import assert from 'node:assert/strict';
import {exportJob, exportBudget, fitLongVideo} from '../adaptaciones/adapter-core.mjs';

const SRC = {ancho: 1920, alto: 1080}, S = {fx: .5, fy: .5, zoom: 1};
const job = (kbps = 8000, W = 1080, H = 1920) => exportJob(SRC, {ancho: W, alto: H, techoKbps: kbps, h264: 'high@4.0'}, {fps: 25, bitrateKbps: kbps}, 'cover', S, 'clip.mp4', `${W}x${H}`);
const arg = (j, flag) => j.args[j.args.indexOf(flag) + 1];

test('un vídeo que cabe no cambia', () => {
  const jobs = [job(), job()];
  assert.equal(fitLongVideo(30, jobs, [2500, 2500]), jobs);
});
test('2:18 en vertical y horizontal: no cabía a 8000 kbps y ahora sí, con el mismo filtro', () => {
  const jobs = [job(), job(8000, 1920, 1080)];
  assert.equal(exportBudget(138.04, jobs), 'job-size');
  const out = fitLongVideo(138.04, jobs, [2500, 2500]);
  assert.equal(exportBudget(138.04, out), null);
  for (const [i, j] of out.entries()) {
    assert.ok(j.bitrateKbps > 5000 && j.bitrateKbps < 8000, `${j.bitrateKbps}`);
    assert.deepEqual([arg(j, '-b:v'), arg(j, '-maxrate'), arg(j, '-bufsize')], [`${j.bitrateKbps}k`, `${j.bitrateKbps}k`, `${j.bitrateKbps * 2}k`]);
    assert.equal(arg(j, '-filter_complex'), arg(jobs[i], '-filter_complex'));
    assert.equal(arg(jobs[i], '-b:v'), '8000k', 'el trabajo original no se modifica');
  }
});
test('con más formatos se reparte el presupuesto del lote', () => {
  const out = fitLongVideo(138, [job(), job(), job(), job()], [2500, 2500, 2500, 2500]);
  assert.equal(exportBudget(138, out), null);
  assert.ok(out.every(j => j.bitrateKbps >= 2500));
});
test('nunca baja del suelo de calidad: si ni así cabe, sigue el aviso', () => {
  assert.equal(fitLongVideo(600, [job()], [2500]), null);
});
test('el bitrate de un formato de proyecto es una especificación: no se toca', () => {
  assert.equal(fitLongVideo(138, [job(18000)], [null]), null);
  const fijo = job(4000), out = fitLongVideo(138, [fijo, job()], [null, 2500]);
  assert.equal(out[0], fijo); assert.ok(out[1].bitrateKbps < 8000);
});
