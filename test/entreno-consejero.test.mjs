import test from 'node:test';
import assert from 'node:assert/strict';
import { tagEntreno, entrenoDeImportacion, conEntreno } from '../assets/entreno-consejero.mjs';

test('mapeo de consejeros a #entreno<Nombre>', () => {
  assert.equal(tagEntreno('sjobs'), 'entrenoJobs');
  assert.equal(tagEntreno('#swozniak'), 'entrenoWoz');
  assert.equal(tagEntreno('Steve Wozniak'), 'entrenoWoz');
  assert.equal(tagEntreno('mmurati'), 'entrenoMurati');
  assert.equal(tagEntreno('nadie'), '');
});

test('importación de Carlos con #consejerojobs → #entrenoJobs', () => {
  assert.equal(entrenoDeImportacion(['capsula', 'consejerojobs', 'entreno', 'jobs']), 'entrenoJobs');
});

test('handoff de «Entrenar consejero» del Win95', () => {
  assert.equal(entrenoDeImportacion('swozniak, entrenar-consejero', 'Entrenar consejero · Steve Wozniak #swozniak · clip'), 'entrenoWoz');
  assert.equal(entrenoDeImportacion('', 'Entrenar consejero · Mira Murati'), 'entrenoMurati');
});

test('un vídeo cualquiera no recibe etiqueta de entreno', () => {
  assert.equal(entrenoDeImportacion(['jobs', 'steve', 'entreno'], 'charla'), '');
  assert.equal(entrenoDeImportacion(['formacion', 'stevejobs'], ''), '');
});

test('conEntreno no duplica y respeta el tope de 22', () => {
  assert.deepEqual(conEntreno(['a', 'entrenojobs'], 'entrenoJobs'), ['a', 'entrenojobs']);
  const lleno = Array.from({ length: 22 }, (_, i) => 't' + i);
  const r = conEntreno(lleno, 'entrenoJobs');
  assert.equal(r.length, 22);
  assert.equal(r.at(-1), 'entrenoJobs');
});
