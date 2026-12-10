// 10-dic-2026 (Carlos, Demo Ventiladores): el 2.º y 3.º Short fallaban con «El nodo respondió, pero falló la descarga».
// El nodo ahora manda el motivo real (detail); la web lo enseña y reintenta 2 veces con espera solo si es pasajero.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {downloadWithFailover, importRetryable, IMPORT_RETRY_DELAYS, ImportFailure} from '../assets/import-failover.mjs';

test('el motivo real del nodo (detail) llega en el error', async () => {
  const fetcher = async (u) => {
    if (u.endsWith('/health')) return new Response(JSON.stringify({ok: true, available: true}));
    if (u.endsWith('/start')) return new Response(JSON.stringify({ok: true, jobId: 'j1', state: 'queued'}));
    return new Response(JSON.stringify({ok: false, state: 'error', error: 'import-download', detail: '[youtube] Dn6ZqYx6jpg: This video is unavailable'}));
  };
  await assert.rejects(downloadWithFailover({url: 'https://www.youtube.com/watch?v=Dn6ZqYx6jpg', nodes: [{id: 2, base: 'https://n'}], fetcher, wait: async () => {}}),
    e => e.message === 'import-download' && /This video is unavailable/.test(e.detail));
});

test('importRetryable: reintenta lo pasajero, nunca lo que no existe / privado / demasiado grande', () => {
  const f = (m, d = '', terminal = false) => Object.assign(new ImportFailure(m, {terminal}), {detail: d});
  assert.equal(importRetryable(f('import-download', 'Requested format is not available')), true);
  assert.equal(importRetryable(f('import-offline')), true);
  assert.equal(importRetryable(f('import-timeout')), true);
  assert.equal(importRetryable(f('import-download', '[youtube] x: This video is unavailable')), false);
  assert.equal(importRetryable(f('import-download', 'Private video')), false);
  assert.equal(importRetryable(f('import-too-large')), false);
  assert.equal(importRetryable(f('import-http-401', '', true)), false);
  assert.deepEqual([...IMPORT_RETRY_DELAYS], [6000, 15000]);
});

test('runImport: uno detrás de otro, con hasta 2 reintentos y el motivo real en el estado', () => {
  const app = readFileSync('app.js', 'utf8');
  assert.match(app, /for \(let intento = 0; r && !r\.ok && r\.retry && intento < IMPORT_RETRY_DELAYS\.length && importRetryable\(r\.retry\); intento\+\+\)/);
  assert.match(app, /const msg = \(messages\[reason\] \|\| reason\) \+ \(detail \? ' · ' \+ detail : ''\);/);
  assert.match(app, /import-failover\.mjs\?v=cola-20261210/);
  assert.doesNotMatch(app, /import-failover\.mjs\?v=long-20261125/);
});
