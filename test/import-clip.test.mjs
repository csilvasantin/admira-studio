import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeClip,parseClipTime,clipFromURL,formatClipTime,sameClip} from '../assets/import-clip.mjs';
import {downloadWithFailover} from '../assets/import-failover.mjs';
import {importRelay} from '../functions/creativo-import/[action].js';
const clip={start:837,end:867};
test('timestamps, pasted links, h:m:s, milliseconds and URL end bounds',()=>{
  for(const raw of ['837','13:57','13m57s','https://youtu.be/ly7cXmnB1-Y?t=837'])assert.equal(parseClipTime(raw),837);
  assert.equal(parseClipTime('1:13:57.5'),4437.5);assert.equal(formatClipTime(837),'13:57');
  assert.equal(formatClipTime(867),'14:27');assert.equal(parseClipTime('13:60'),null);
  assert.deepEqual(clipFromURL('https://youtu.be/ly7cXmnB1-Y?t=13m57s&end=867'),clip);
  assert.deepEqual(normalizeClip({start:837.00001,end:867}),clip);
  for(const value of [{},{start:-1,end:30},{start:30,end:0},{start:0,end:Infinity},{start:'0',end:30}])assert.throws(()=>normalizeClip(value));
  assert(!sameClip(clip,null));assert(sameClip(clip,{...clip}));
});
test('relay validates the exact interval instead of stripping it',async()=>{
  let sent;
  const context=value=>({request:new Request('https://admira.studio/creativo-import/start?node=2',{method:'POST',body:JSON.stringify({url:'https://youtu.be/ly7cXmnB1-Y',format:'video',clip:value})}),params:{action:'start'},env:{}});
  const fetcher=async(_,init)=>{sent=JSON.parse(init.body);return Response.json({jobId:'one',clip});};
  assert.equal((await importRelay(context(clip),fetcher,async()=>true)).status,200);
  assert.deepEqual(sent.clip,clip);
  assert.equal((await importRelay(context({start:867,end:837}),fetcher,async()=>true)).status,400);
});
const nodes=[{id:2,kind:'test',base:'https://new.test/tube'},{id:0,kind:'old',base:'https://old.test/tube'}];
function backend({mismatch=false,legacyFirst=false}={}){
  const starts=[];
  const fetcher=async(raw,init={})=>{
    const url=new URL(raw),action=url.pathname.split('/').pop();
    if(action==='health')return Response.json({ok:true,capabilities:{clip:url.hostname==='new.test'}});
    if(action==='start'){starts.push(JSON.parse(init.body));return Response.json({jobId:'one',clip:mismatch?null:clip});}
    if(action==='status')return Response.json({state:'done',clip});
    if(action==='get')return new Response('silent-fixture',{headers:{'Content-Type':'video/mp4'}});
    throw Error('unexpected');
  };
  return {starts,options:{url:'https://youtu.be/ly7cXmnB1-Y',clip,nodes:legacyFirst?[...nodes].reverse():nodes,fetcher,wait:async()=>{}}};
}
test('old nodes are skipped for clips; start and saved resume carry the selected interval',async()=>{
  const harness=backend({legacyFirst:true}),saved=[];
  const out=await downloadWithFailover({...harness.options,save:async s=>saved.push(s)});
  assert.equal(out.node,2);assert.deepEqual(out.clip,clip);
  assert.equal(harness.starts.length,1);assert.deepEqual(harness.starts[0].clip,clip);
  assert(saved.some(s=>s.jobId==='one'&&sameClip(s.clip,clip)));
});
test('lost clip acknowledgement stops without accepting a full video',async()=>{
  const h=backend({mismatch:true});await assert.rejects(downloadWithFailover(h.options),/import-clip-mismatch/);assert.equal(h.starts.length,1);
});
test('resuming a different or full-video job cannot reuse its download',async()=>{
  const h=backend();await downloadWithFailover({...h.options,resume:{node:2,jobId:'full-video'}});
  assert.equal(h.starts.length,1);
});
test('no compatible node never starts a full import',async()=>{
  const h=backend();await assert.rejects(downloadWithFailover({...h.options,nodes:[nodes[1]]}),/import-clip-unavailable/);
  assert.equal(h.starts.length,0);
});
test('multiple segments, transitions and original captions round trip without falling back',async()=>{
 const edit={segments:[{start:1,end:3},{start:10,end:15},{start:50,end:53}],transition:'fade'};
 const {clipPlan}=await import('../assets/import-clip.mjs');
 assert.equal(clipPlan(edit).duration,9);
 assert(!sameClip(edit,{...edit,transition:'cut'}));
 for(const segments of [[],[clip],[clip,clip],[clip,{start:860,end:900}],Array(33).fill(clip)])assert.throws(()=>normalizeClip({...edit,segments}));
 const cc={en:'WEBVTT\n\n00:00:00.100 --> 00:00:01.100\nTest\n'};
 const harness=backend({legacyFirst:true}),payloads=[];
 const fetcher=async(url,init)=>{
   if(url.includes('old.test'))return Response.json({ok:true,capabilities:{clip:true}});
   if(url.endsWith('/health'))return Response.json({ok:true,capabilities:{clip:true,montage:true,captions:true}});
   if(url.endsWith('/start')){payloads.push(JSON.parse(init.body));return Response.json({jobId:'one',clip:edit});}
   if(url.includes('/status'))return Response.json({state:'done',clip:edit,captions:cc});
   return new Response('fixture',{headers:{'Content-Type':'video/mp4'}});
 };
 const out=await downloadWithFailover({...harness.options,clip:edit,captions:true,fetcher});
 assert.deepEqual(out.captions,cc);assert.equal(payloads.length,1);assert.deepEqual(payloads[0].clip,edit);assert.equal(payloads[0].captions,true);
 const {qualifiesTranslation}=await import('../assets/capsula-traduce.mjs');
 assert.equal(qualifiesTranslation({type:'video',tags:['capsula','subtitles','subtitulos'],captionLanguages:['es','en']}),false);
});

test('Stock keeps CC languages distinct and hides retired negative labels in both locales',async()=>{
  for(const lang of ['en','es']){
    globalThis.document={documentElement:{lang}};
    try{
      const tags=await import('../assets/stock-tag-language.mjs?cc-test='+lang);
      const old=['sin-subtitulos','subtitles','no-subtitles','subtitulos'];
      assert.deepEqual(tags.visible(old).map(tags.label),['subtitles','subtitulos']);
      assert.equal(old.length,4);
    }finally{delete globalThis.document;}
  }
});
