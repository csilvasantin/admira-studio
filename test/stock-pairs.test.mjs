import test from 'node:test';
import assert from 'node:assert/strict';
import F from '../assets/stock-formats.js';
import {orientation,formatTags,copyTags,counterpart,targets,supported,copyTitle,restorePairLabels} from '../assets/stock-pair-core.mjs';
import {makePair} from '../assets/stock-pairs.mjs';
import {targetFor} from '../assets/capsula-alterna.mjs';

const original={id:'a',num:20,type:'video',title:'Fnac',url:'a.mp4',tags:['formato-original','vertical','portrait','callaofnac','callao']};
const alt={...original,id:'b',url:'b.mp4',motor:'adaptador',externalRef:'a',tags:['formato-alterno','horizontal','landscape']};
test('lagging index resolves only explicit, unambiguous pairs without another render',()=>{
  const it={...original,tags:['callao']},copy={...alt,tags:[...alt.tags,'par-a']};
  const conflict={...copy,id:'c',tags:['formato-alterno','par-a','portrait','vertical']};
  for(const entries of [[alt],[copy,conflict],[{...copy,tags:[...copy.tags,'content-language:de']}]]){
    restorePairLabels(F.index([it,...entries]));
    assert.deepEqual(it.tags,['callao']);
  }
  const idx=F.index([copy,it]);
  restorePairLabels(idx);restorePairLabels(idx);
  assert.deepEqual(it.tags,['callao','vertical','portrait']);
  assert.equal(counterpart(it,idx),copy);
  assert.equal(targets(it,idx),false);
  const changed={...it,tags:['callao'],ancho:1920,alto:1080};
  restorePairLabels(F.index([changed,copy]));
  assert.deepEqual(changed.tags,['callao']);
});
test('real dimensions override labels, without losing the two literal hashtags',async()=>{
  for(const [w,h,key,labels] of [[1080,1920,'portrait',['vertical','portrait']],[1920,1080,'landscape',['horizontal','landscape']]]){
    const it={...original,ancho:w,alto:h};
    assert.equal(orientation(it),key);
    const tags=formatTags(['landscape','#Vertical','x','vertical','portrait'],key);
    assert.deepEqual(tags,['x',...labels]);assert.deepEqual(formatTags(tags,key),tags);
    assert.equal(orientation({...it,_mediaWidth:h,_mediaHeight:w}),key==='portrait'?'landscape':'portrait');
  }
  for(const lang of ['en','es']){
    global.document={documentElement:{lang}};
    const language=await import('../assets/stock-tag-language.mjs?test='+lang);
    const tags=['horizontal','landscape','vertical','portrait'];
    assert.deepEqual(language.visible(tags).map(language.label),tags);
    assert.ok(language.aliases(['landscape']).includes('horizontal'));
    delete global.document;
  }
});
test('isolated families, valid links, selection and filters',()=>{
  const similar={...original,id:'c'},otherLanguage={...alt,id:'d',tags:[...alt.tags,'content-language:de']};
  const items=[alt,similar,otherLanguage,original],idx=F.index(items);
  assert.equal(counterpart(original,idx),alt);assert.equal(counterpart(alt,idx),original);
  assert.equal(counterpart(similar,idx),null);assert.equal(counterpart(otherLanguage,idx),null);
  assert.equal(targets(original,idx),false);
  assert.equal(F.representatives([alt,original],idx)[0],original);
  assert.equal(F.representatives([alt],idx)[0],alt);
  assert.notEqual(copyTitle(original,'portrait'),copyTitle({...similar,num:200},'portrait'));
});
test('no looping, no delivery instructions, no false orientation on audio, square or sprite sheets',()=>{
  const tags=copyTags({...original,tags:[...original.tags,'tecla1','admiranext02',...Array(35).fill(0).map((_,i)=>'t'+i)]},'landscape');
  assert.equal(tags.length,22);
  for(const t of ['horizontal','landscape','par-a','formato-alterno','callao'])assert.ok(tags.includes(t));
  for(const t of ['tecla1','admiranext02','vertical','portrait','callaofnac','formato-original'])assert.ok(!tags.includes(t));
  assert.equal(targets(alt,F.index([alt])),false);
  for(const changes of [{type:'audio'},{type:'music'},{ancho:300,alto:300},{tags:['callao-sprite']},{tags:['anamórfico']}]){
    assert.equal(supported({...original,...changes}),false);
  }
});
test('video publication in either direction, including imports marked original',async()=>{
  for(const [w,h] of [[720,1280],[1280,720]]){
    const it={...original},idx=F.index([it]);
    const engine={targetFor,sharedEngine:async()=>({probe:async()=>({w,h,d:190})}),ffmpegQueue:fn=>fn(),renderVideo:async()=>new Blob(['fixture'],{type:'video/mp4'})};
    const copy=await makePair(it,{index:()=>idx,engine,asset:id=>id,publish:async(blob,meta,fields)=>{
      assert.equal(meta.duration,190);assert.equal(meta.originId,it.id);
      assert.equal(fields.externalRef,it.id);
      assert.ok(fields.tags.includes(w>h?'portrait':'landscape'));
      return {id:'copy',ok:true};
    }});
    assert.equal(orientation(copy),w>h?'portrait':'landscape');
    assert.equal(targets(copy,F.index([copy])),false);
    assert.equal(await makePair(copy,{index:()=>F.index([copy])}),undefined);
  }
});
test('a concurrent render already linked to this master prevents a second publish',async()=>{
  const it={...original,type:'image'},index=()=>F.index([it]);
  const result=await makePair(it,{index,measure:async()=>({width:700,height:900}),engine:{targetFor,renderImage:async()=>new Blob(['x'])},latest:async()=>alt,publish:()=>assert.fail()});
  assert.equal(result,alt);
});
