import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT} from 'jose';
import worker,{allowed,serve} from './worker.mjs';

test('solo la tarea de main, con firma de GitHub, audiencia y repositorio exactos',async()=>{
  const keys=await generateKeyPair('RS256');
  const token=(overrides={})=>new SignJWT({repository:'csilvasantin/admira-studio',repository_id:'1236973280',
    workflow_ref:'csilvasantin/admira-studio/.github/workflows/stock-ios.yml@refs/heads/main',
    ref:'refs/heads/main', event_name:'schedule',aud:'urn:admira-studio:stock-ios',...overrides})
    .setProtectedHeader({alg:'RS256'}).setIssuedAt().setNotBefore('0s').setExpirationTime('5m')
    .setIssuer('https://token.actions.githubusercontent.com').sign(keys.privateKey);
  assert.equal(await allowed(await token(),keys.publicKey),true);
  assert.equal(await allowed(await token({event_name:'workflow_dispatch'}),keys.publicKey),true);
  for (const bad of [{aud:'other'},{ref:'refs/heads/other'},{workflow_ref:'test'},{repository_id:'9'},{event_name:'pull_request'}])
    assert.equal(await allowed(await token(bad),keys.publicKey),false);
  assert.equal((await worker.fetch(new Request('https://test/ios-scan-v1.json'),{})).status,403);
});

test('excluye las fuentes y el índice general y exige creación condicional',async()=>{
  const run=(path,bucket={})=>serve(new Request('https://test/'+path,{method:'PUT',body:'abc',headers:{'content-length':'3'}}),bucket);
  for (const p of ['index.json','abc/asset.mp4','abc/asset.webm','abc/meta.json','a/b/asset-h264.mp4','abc%2Fasset-h264.mp4'])
    assert.equal((await run(p)).status,404);
  const route='abc/asset-h264.mp4?ext=mp4&size=42';
  const bucket={head:async k=>k==='stock/abc/asset.mp4'?{size:42}:null,put:async(k,b,opt)=>{
    assert.equal(k,'stock/abc/asset-h264.mp4');
    assert.equal(opt.onlyIf.etagDoesNotMatch,'*');
    return {};
  }};
  assert.equal((await run(route,bucket)).status,200);
  assert.equal((await run(route+'0',bucket)).status,409);
  assert.equal((await run(route,{...bucket,put:async()=>null})).status,409);
});
