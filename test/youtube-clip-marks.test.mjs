import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const sandbox = {}; sandbox.globalThis = sandbox;
vm.runInNewContext(readFileSync('extensions/admira-studio-importer/clip-marks.js','utf8'),sandbox);
const parse = sandbox.AdmiraClipMarks.selection;
test('marker messages accept only a video identity and bounded numeric points',()=>{
  assert.equal(parse({videoId:'fixture0001',enabled:true,start:42.31,end:223.087}).end,223.087);
  for(const videoId of ['', '<script>', 'x'.repeat(12),null])assert.equal(parse({videoId}),null);
  for(const start of ['42',-1,Infinity,NaN,604801,{},null])assert.equal(parse({videoId:'fixture0001',start}).start,null);
  assert.equal(parse({videoId:'fixture0001',enabled:'true'}).enabled,false);
  assert.equal(parse(null),null);
});
