import test from 'node:test';
import assert from 'node:assert/strict';
import {lienzoModelo, tramos, estimar, duracionTxt, ambienteGood, claveGood, saludGood, clienteGood, progresoTxt, mensajeGood, GOOD_COMPLETO} from '../adaptaciones/creativo-video.mjs';

test('lienzo del modelo igual que el puente (tools/creativo-good/completo.py)', () => {
  assert.deepEqual(lienzoModelo(1920, 1080), {ancho: 864, alto: 480});
  assert.deepEqual(lienzoModelo(1080, 1920), {ancho: 480, alto: 864});
  assert.deepEqual(lienzoModelo(1080, 1080), {ancho: 480, alto: 480});
});
test('tramos y estimación', () => {
  assert.deepEqual([49, 50, 89, 90].map(tramos), [1, 2, 2, 3]);
  assert.deepEqual(estimar(3, 1920, 1080, 340), {tramos: 1, segundos: 340});
  assert.equal(estimar(176.5, 1920, 1080, 340).tramos, 71);
  assert.equal(duracionTxt(340), '≈ 6 min');
  assert.equal(duracionTxt(24140), '≈ 6 h 42 min');
  assert.equal(duracionTxt(7200), '≈ 2 h');
});
test('ambiente normalizado y clave estable', async () => {
  assert.equal(ambienteGood('  calle   de\nnoche '), 'calle de noche');
  const b = new TextEncoder().encode('video');
  const a1 = await claveGood(b, 1920, 1080, 'calle de noche'), a2 = await claveGood(b, 1920, 1080, ' calle  de noche ');
  assert.equal(a1, a2); assert.match(a1, /^[0-9a-f]{64}$/);
  assert.notEqual(a1, await claveGood(b, 1080, 1920, 'calle de noche'));
});
const resp = (status, body) => ({status, ok: status >= 200 && status < 300, json: async () => body, blob: async () => new Blob(['mp4'])});
test('salud: versión, modelos que faltan y puente caído', async () => {
  await assert.rejects(saludGood(async () => { throw new TypeError('fetch'); }), /good-offline/);
  await assert.rejects(saludGood(async () => resp(200, {ok: true, token: 'x', engine: 'viejo'})), /good-version/);
  await assert.rejects(saludGood(async () => resp(200, {ok: false, motivo: 'modelos', token: 'x', completo: {engine: GOOD_COMPLETO}})), /good-modelos/);
  assert.equal((await saludGood(async () => resp(200, {ok: true, token: 'x', completo: {engine: GOOD_COMPLETO}}))).token, 'x');
});
test('cliente: token en cabecera, 404 = no existe, 409 = ocupado', async () => {
  const vistos = [];
  const api = clienteGood('tok', async (url, opt) => { vistos.push([url, opt.method || 'GET', opt.headers['X-Creativo-Good']]);
    if (url.endsWith('/v2/jobs/a')) return resp(404);
    if (url.includes('/v2/jobs?')) return resp(200, {id: 'a', state: 'queued'});
    return resp(409); });
  assert.equal(await api.estado('a'), null);
  assert.equal((await api.enviar(new Blob(['v']), 1920, 1080, ' noche ')).id, 'a');
  await assert.rejects(api.seguir('b'), /good-ocupado/);
  assert.ok(vistos.every(v => v[2] === 'tok'));
  assert.match(vistos[1][0], /\/v2\/jobs\?w=1920&h=1080&ambiente=noche$/);
});
test('progreso y mensajes', () => {
  assert.match(progresoTxt({state: 'generating', tramo: 3, tramos: 71, step: 7, steps: 20, remainingSeconds: 24000}), /Tramo 3 de 71 · paso 7\/20 · quedan ≈ 6 h 40 min/);
  assert.match(progresoTxt({state: 'generating', tramo: 3, tramos: 71, step: 7, steps: 20, remainingSeconds: 600}, true), /Segment 3 of 71 .* about 10 min left/);
  assert.match(mensajeGood('good-modelos'), /pesos del modelo/);
  assert.equal(mensajeGood('otro'), '');
});
