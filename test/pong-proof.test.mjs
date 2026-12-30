import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {onRequestPost, onRequestGet, onRequestOptions} from '../functions/api/pong-proof.js';
import {onRequest as guard} from '../functions/pong-proof/_middleware.js';
import {handleAuth} from '../functions/_auth.js';

const KEY='test-only-screen-write-credential-1234567890';
function db() {
  const sql=new DatabaseSync(':memory:');
  return {sql,prepare(query){let args=[];const stmt=sql.prepare(query);return {
    bind(...values){args=values;return this;},
    async run(){const result=stmt.run(...args);return {meta:{changes:Number(result.changes)}};},
    async all(){return {results:stmt.all(...args)};},
    async first(){return stmt.get(...args);}
  };}};
}
function setup(){return {AUTH_DB:db(),PONG_PLAYER_KEYS_JSON:JSON.stringify({'admiranext01-b':KEY,'admiranext05-b':KEY+'-05','p7-mupi':KEY+'-07'}),
  PIXERIA_SIGNING_KEY:'test-only-signing-key-with-enough-entropy-123456',ADMIRA_AGENT_LOGIN_TOKEN:'test-only-agent-login-key-with-enough-entropy-123456'};}
function receipt(overrides={}){return {screen:'admiranext01-b',pointId:String(Date.now()-2000),pieceId:'video-7',at:Date.now(),winner:'norte',scoreNorth:1,scoreSouth:0,media:'video',visibleMs:1200,frames:3,fallback:false,...overrides};}
function req(b, token=KEY,origin='https://admira.tv'){return new Request('https://admira.studio/api/pong-proof',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(b)});}
async function cookie(env){const r=await handleAuth(new Request('https://admira.studio/auth/agente',{method:'POST',headers:{Origin:'https://admira.studio','Content-Type':'application/json'},body:JSON.stringify({token:env.ADMIRA_AGENT_LOGIN_TOKEN})}),env);assert.equal(r.status,303);return r.headers.get('Set-Cookie').split(';')[0];}

test('SQLite uniqueness survives concurrent retries and preserves the original emission time',async()=>{
  const env=setup(),b=receipt();const results=await Promise.all(Array.from({length:10},()=>onRequestPost({request:req(b),env})));
  for(const r of results)assert.equal(r.status,200);
  assert.equal(env.AUTH_DB.sql.prepare('SELECT count(*) n FROM pong_impressions').get().n,1);
  assert.equal(env.AUTH_DB.sql.prepare('SELECT at FROM pong_impressions').get().at,b.at);
});
test('another point, another piece and another physical screen each have their own impression',async()=>{
  const env=setup(),b=receipt();for(const [x,k] of [[b,KEY],[{...b,pointId:String(Number(b.pointId)-1)},KEY],[{...b,pieceId:'video-8'},KEY],[{...b,screen:'admiranext05-b'},KEY+'-05'],[{...b,screen:'p7-mupi'},KEY+'-07']])assert.equal((await onRequestPost({request:req(x,k),env})).status,200);
  assert.equal(env.AUTH_DB.sql.prepare('SELECT count(*) n FROM pong_impressions').get().n,5);
});
test('fallback cards, virtual screens, previews, stalled video and invalid point time are rejected',async()=>{
  const env=setup();for(const change of [{fallback:true},{media:'image'},{visibleMs:999},{frames:1},{screen:'virtual-admiranext01-vertical'},{screen:'preview'},{pointId:'not-a-point'},{at:Date.now()-40000},{pieceId:'https://private.invalid/video'}])assert.equal((await onRequestPost({request:req(receipt(change)),env})).status,400);
});
test('screen write keys cannot impersonate another screen or read the report',async()=>{
  const env=setup();assert.equal((await onRequestPost({request:req(receipt({screen:'admiranext05-b'})),env})).status,401);
  assert.equal((await onRequestGet({request:new Request('https://admira.studio/api/pong-proof',{headers:{Authorization:'Bearer '+KEY}}),env})).status,401);
});
test('missing configuration fails closed; arbitrary origins and oversized bodies are refused',async()=>{
  const env=setup();delete env.PONG_PLAYER_KEYS_JSON;
  assert.equal((await onRequestPost({request:req(receipt()),env})).status,503);
  assert.equal((await onRequestPost({request:req(receipt(),KEY,'https://else.invalid'),env})).status,403);
  assert.equal((await onRequestPost({request:req({...receipt(),extra:'x'.repeat(3000)}),env})).status,400);
});
test('CORS enables only the player write flow',async()=>{
  const r=await onRequestOptions({request:new Request('https://admira.studio/api/pong-proof',{method:'OPTIONS',headers:{Origin:'https://admira.tv'}})});
  assert.equal(r.status,204);assert.equal(r.headers.get('Access-Control-Allow-Origin'),'https://admira.tv');assert.equal(r.headers.get('Access-Control-Allow-Credentials'),null);
});
test('real signed login reads the report, filtering works, write keys stay absent',async()=>{
  const env=setup(),b=receipt();await onRequestPost({request:req(b),env});const c=await cookie(env);
  const r=await onRequestGet({request:new Request('https://admira.studio/api/pong-proof?screen=admiranext01-b',{headers:{Cookie:c}}),env});
  assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');const raw=await r.text();assert.ok(!raw.includes(KEY));assert.equal(JSON.parse(raw).impressions[0].pieceId,b.pieceId);
  const empty=await onRequestGet({request:new Request('https://admira.studio/api/pong-proof?screen=p7-mupi',{headers:{Cookie:c}}),env});assert.equal((await empty.json()).impressions.length,0);
});
test('HTML and JavaScript for the demo remain private',async()=>{
  const env=setup();for(const path of ['/pong-proof/','/pong-proof/report.js']){
    const r=await guard({request:new Request('https://admira.studio'+path),env,next:()=>{throw Error('must not serve');}});assert.equal(r.status,401);
  }
});
