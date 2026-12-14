import test from 'node:test';
import assert from 'node:assert/strict';
import '../extensions/admira-studio-importer/shared.js';

const { handoffUrl, tagsForImport } = globalThis.AdmiraImporter;
const base = { url: 'https://youtu.be/vDCaOrFA8Y4', projectId: 'pa', projectName: 'PortAventuraNeXT', tags: '#Demo #portaventuranext #Hotel' };

test('el traspaso a Stock conserva el nombre, el ámbito y las etiquetas manuales', () => {
  for (const format of ['video', 'audio', 'both']) {
    const tags = new URL(handoffUrl({ ...base, format })).searchParams.get('importTags').split(', ');
    assert.deepEqual(tags.filter(tag => tag !== 'winamp'), ['portaventuranext', 'proyecto-pa', 'Demo', 'Hotel']);
  }
});

test('otro proyecto, todos los proyectos y límite de etiquetas', () => {
  assert.equal(tagsForImport({ ...base, projectName: 'Casa Créel', tags: '#tutorial' }), 'casa-creel, proyecto-pa, tutorial');
  assert.equal(tagsForImport({ ...base, projectId: '', tags: '#demo' }), 'demo');
  assert.throws(() => tagsForImport({ ...base, tags: Array.from({length: 21}, (_, i) => 'tag' + i).join(',') }), /22 etiquetas/);
});
