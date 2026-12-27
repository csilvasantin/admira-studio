import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {capsuleIndex,capsuleCover} from '../assets/stock-capsule-covers.mjs';

const data={origen:'musicologo-cunao',cancion:'Grupo & Dúo – Muestra',titulo:'Muestra',artista:'Grupo & Dúo',
  escenas:[{texto:'Una curiosidad.'},{texto:'Otro dato sobre la pieza.'}]};
const item={id:'a',type:'capsula',title:'¿Sabías que…? · Grupo & Dúo – Muestra',comment:JSON.stringify(data)};
const video={type:'video',id:'v',title:item.title,comment:item.comment.slice(0,55)+'…',url:'https://stock.admira.store/stock/v/asset.mp4'};
const poster='https://stock.admira.store/stock/v/poster.jpg';
const lookup=(it,...others)=>capsuleIndex([it,...others]).get(it.id);

test('Cuñao shows the song, first scene and full readable script, without mutating Stock',()=>{
  const index=capsuleIndex([Object.freeze(item),Object.freeze(video)]);
  const view=index.get(item.id);
  assert.equal(view.frame,video.url);
  assert.equal(view.title,data.cancion);
  assert.equal(view.summary,data.escenas[0].texto);
  assert.equal(index.get(video.id).title,view.title);
  assert.equal(item.comment,JSON.stringify(data));
  const card=capsuleCover(item,index),reader=capsuleCover(item,index,true);
  assert.match(card,/Grupo &amp; Dúo/);
  assert.doesNotMatch(card,/origen|escenas|Otro dato|<video/);
  assert.match(reader,/Una curiosidad\.\n\nOtro dato/);
});

test('own artwork wins and the original video ID takes precedence over old Winamp references',()=>{
  const legacy={...item,externalRef:'musicologo-cunao:republica-ready-to-go:sabias-que'};
  assert.equal(lookup(legacy).image,'https://i.ytimg.com/vi/1r1zpowRHfo/hqdefault.jpg');
  assert.equal(lookup({...legacy,externalRef:'musicologo-cunao:republica-ready-to-go-live:foo'}).image,'');
  const source={...legacy,comment:JSON.stringify({...data,videoId:'123456789ab'})};
  assert.equal(lookup(source).image,'https://i.ytimg.com/vi/123456789ab/hqdefault.jpg');
  assert.equal(lookup({...source,thumbnail:poster}).image,poster);
  assert.equal(lookup({...item,comment:JSON.stringify({...data,videoId:'bad/../id'})}).image,'');
});

test('new tracks use the artist and song together, never a partial or hidden match',()=>{
  const audio={id:'ab',type:'audio',title:'Grupo and Duo - Muestra (Official Music Video)',thumbnail:poster};
  assert.equal(lookup(item,audio).image,poster);
  assert.equal(lookup(item,{...audio,private:true}).image,'');
  assert.equal(lookup(item,{...audio,title:'Otro autor – Muestra'}).image,'');
  assert.equal(lookup(item,{...audio,title:'Grupo and Duo – Muestra (Live)'}).image,'');
  assert.equal(lookup(item,audio,{...audio,id:'cd',thumbnail:poster+'?b'}).image,'');
  const fromClip=clip=>lookup({...item,comment:JSON.stringify({...data,clip})},audio).image;
  for(const clip of ['https://youtu.be/123456789ab?t=4','https://www.youtube.com/watch?v=123456789ab'])
    assert.equal(fromClip(clip),'https://i.ytimg.com/vi/123456789ab/hqdefault.jpg');
  assert.equal(fromClip('https://www.youtube.com.example.org/watch?v=123456789ab'),poster);
  assert.equal(lookup({...item,externalRef:'musicologo-cunao:commuter-young-hearts:sabias-que'}).image,
    'https://i.ytimg.com/vi/ziL-jORBF_M/hqdefault.jpg');
});

test('never borrow a frame from another song, a hidden item or an ambiguous pair',()=>{
  for(const change of [{title:'Another artist entirely'},{comment:'{"origen":"musicologo-cunao"'},{comment:'x'.repeat(90)},
    {private:true},{oculto:true},{deleted:true},{visibility:'private'},{url:'https://other.invalid/asset.mp4'},{id:'other'}]){
    assert.equal(lookup(item,{...video,...change}).frame,'');
  }
  assert.equal(lookup(item,video,{...video,id:'v2'}).frame,'');
  assert.equal(lookup(item,{...video,poster}).image,poster);
});

test('a plain guion can borrow a specific image and keeps its readable text',()=>{
  const guion={id:'g',type:'guion',title:'Guía del comercio local',comment:'Texto completo.'};
  const source={type:'image',title:'GUIA DEL COMERCIO LOCAL',url:poster,id:'f'};
  assert.equal(lookup(guion,source).image,poster);
  assert.equal(lookup(guion,source,{...source,id:'f2'}).image,'');
  assert.match(capsuleCover(guion,capsuleIndex([guion]),true),/Texto completo\./);
  assert.equal(lookup({...guion,title:'Tutorial de rama principal'}).theme,'branch');
  assert.equal(lookup({...guion,title:'Una suite de tests'}).theme,'tests');
});

test('themer selects distinct artwork for technical capsules with no picture',()=>{
  const keys=['Función por red','Qué falla y por qué','Prueba real del editor','Publicar en la rama principal','Control de caché'];
  const themes=keys.map(title=>lookup({id:'c',type:'capsula',title}).theme);
  assert.deepEqual(themes,['network','error','tests','branch','cache']);
});

test('titles, scripts and malformed image locations cannot inject markup',()=>{
  const bad={id:'z',type:'capsula',title:'<img onerror=alert()>',comment:'<script>test</script>',thumbnail:'javascript:alert(1)'};
  const html=capsuleCover(bad,capsuleIndex([bad]),true);
  assert.doesNotMatch(html,/<img|<script|javascript:/);
  assert.match(html,/&lt;script&gt;/);
  assert.match(html,/<svg /);
});

for (const page of ['stock.html','en/stock.html'])test(page+' uses the client-filtered index and hydrates the list and the reader',()=>{
  const src=readFileSync(new URL('../'+page,import.meta.url),'utf8');
  assert.match(src,/visibleStock=allItems\.filter\(it=>!clienteListo\|\|PC\.visible\(it\)\)/);
  assert.match(src,/capsuleIndex\(visibleStock\)/);
  assert.match(src,/capsuleCover\(it,capsuleViews,true\)/);
  assert.match(src,/bindCovers\(grid\)/);
  assert.match(src,/bindCovers\(lightboxInner\)/);
  const config=JSON.parse(readFileSync(new URL('../marca.json',import.meta.url)));
  for(const ext of ['css','mjs'])assert.ok(config.propios.includes('assets/stock-capsule-covers.'+ext));
});
