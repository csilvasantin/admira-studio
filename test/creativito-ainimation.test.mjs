import test from 'node:test';
import assert from 'node:assert/strict';
import {editorOrigin, accepts} from '../creativito/ainimation.mjs';

test('Entrega solo a la pestaña del editor y al canal acordado', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  const peer = {}, origin = editorOrigin('www.ainimation.studio');
  const event = {origin, source:peer, data:{id}};
  assert.equal(editorOrigin('ainimation.studio'), 'https://ainimation.studio');
  assert.equal(editorOrigin('ainimation.studio.example'), null);
  assert.equal(editorOrigin('ainimation.studio:443'), null);
  assert.ok(accepts(event,peer,origin,id));
  assert.ok(!accepts(event,{},origin,id));
  assert.ok(!accepts({...event,origin:'null'},peer,origin,id));
  assert.ok(!accepts({...event,data:{id:'otro'}},peer,origin,id));
  assert.ok(!accepts({...event,data:{id:'x'}},peer,origin,'x'));
});
