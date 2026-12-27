import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {contentSeconds, durationLabel, durationOrder, displayCost} from '../assets/stock-duration.mjs';
import {movieDurationMs} from '../scripts/update-stock-movie-times.mjs';
import {movieTimes} from '../assets/stock-movie-times.mjs';
import {normalizeNavigation, readNavigation, navigationUrl, saveNavigation} from '../assets/stock-navigation-state.mjs';

test('a cut shows playback length and hides elapsed import time',()=>{
  const item={type:'video', motor:'yt-dlp',clip:{start:68.273,end:120.074},costEst:'gratis · 4.01MB · 16.7s'};
  assert.equal(contentSeconds(item),51.801);
  assert.equal(durationLabel(contentSeconds(item)),'0:51.801');
  assert.equal(displayCost(item),'gratis · 4.01MB');
  assert.equal(contentSeconds({...item,clip:null}),null);
  assert.equal(contentSeconds({...item,clip:{start:837,end:867}}),30);
  assert.equal(contentSeconds({...item,validacion:{duracion:51.84}}),51.84);
});

test('multi-cut totals include only selected seconds and subtract each actual fade',()=>{
  const segments=[{start:0,end:5},{start:10,end:15},{start:20,end:20.5}];
  const duration=transition=>contentSeconds({clip:{segments,transition}});
  assert.equal(duration('cut'),10.5);
  assert.equal(duration('fade'),9.75);
  assert.equal(contentSeconds({clip:{start:3,end:1}}),null);
});

test('supports music metadata, capsule tags and scripts without confusing title or process time',()=>{
  assert.equal(contentSeconds({metadata:{duration_formatted:'1:02:03'}}),3723);
  assert.equal(contentSeconds({type:'music',metadata:{duration:3.3}}),3.3);
  assert.equal(contentSeconds({type:'capsula',tags:['duracion:30s']}),30);
  assert.equal(contentSeconds({type:'guion',comment:'{"duracionSeg":15}'}),15);
  assert.equal(contentSeconds({type:'video',title:'YouTube 10:30',costEst:'14s',tags:['duracion:30s']}),null);
  assert.equal(durationLabel(null),'');
  assert.equal(durationLabel('01:10'),'1:10');
  assert.equal(durationLabel(3723.2),'1:02:03.2');
});

test('legacy measurements are bounded and apply only to the matching file',()=>{
  const rows=Object.entries(movieTimes);
  assert.ok(rows.length>0);
  for(const [num,[size,ms]] of rows){
    assert.ok(Number.isSafeInteger(size) && size>0 && Number.isSafeInteger(ms) && ms>0);
    assert.equal(contentSeconds({type:'video',num,size}),ms/1000);
    assert.equal(contentSeconds({type:'video',num,size:size+1}),null);
    assert.equal(contentSeconds({type:'image',num,size}),null);
  }
});

test('numeric order works across minutes and hours, keeps unknowns last, breaks ties by newest date',()=>{
  const list=[{duration:'1:00:00'}, {duration:'9.5'}, {duration:NaN}, {duration:80}, {duration:0},
    {duration:'9.5',createdAt:'2026-01-02'}, {duration:-5}, {duration:'2:71'}];
  const order=mode=>durationOrder(list,mode).map(it=>list.indexOf(it));
  assert.deepEqual(order('duration-asc'),[5,1,3,0,2,4,6,7]);
  assert.deepEqual(order('duration-desc'),[0,3,5,1,2,4,6,7]);
  assert.equal(list[0].duration,'1:00:00');
});

test('URL and navigation preserve duration, direction and existing source filters',()=>{
  const url='https://admira.studio/stock',store=new Map();
  const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  for(const sort of ['duration-asc','duration-desc']){
    const state=normalizeNavigation({type:'video',motor:'local',page:3,sort});
    assert.equal(state.sort,sort);
    saveNavigation(storage,url,state);
    assert.deepEqual(readNavigation(url,storage),state);
    assert.deepEqual(readNavigation(navigationUrl(url,state),null),state);
  }
  assert.equal(normalizeNavigation({sort:'motor-desc'}).sort,'date-desc');
});

for (const [file,label] of [['stock.html','Duración'],['en/stock.html','Duration']]) {
  test(file+' sorts visible versions before pagination and keeps the short label',()=>{
    const page=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.ok(page.includes('data-key="duration">'+label+' <span'));
    assert.doesNotMatch(page,/data-key="motor"|'motor-(?:asc|desc)'/);
    assert.match(page,/const visibleRows = [^\n]*StockFormats\.representatives[\s\S]+durationOrder\(visibleRows, sortMode, stockSeconds\)[\s\S]*sorted\.slice\(/);
    assert.match(page,/durationLabel\(stockSeconds\(it\)\)/);
  });
}

test('measurement skips media payloads, ignores audio and rejects full file responses',async()=>{
  const item={type:'video',id:'example',num:1,ext:'mp4',assetKey:'stock/example/asset.mp4',size:512};
  const ranges=[];
  const request=async(url,{headers})=>{
    const [,from,to]=headers.Range.match(/bytes=(\d+)-(\d+)/).map(Number);
    const bytes=to-from+1;
    ranges.push([from,to]);
    const box=Buffer.alloc(bytes);
    if(from===0){box.writeUInt32BE(256);box.write('mdat',4);}
    if(from===256){box.writeUInt32BE(256);box.write('moov',4);}
    if(from===264){box.writeUInt32BE(108);box.write('mvhd',4);}
    if(from===272){box.writeUInt32BE(1000,12);box.writeUInt32BE(15042,16);}
    return new Response(box,{status:206,headers:{'Content-Range':`bytes ${from}-${to}/512`,'Content-Length':String(bytes)}});
  };
  assert.equal(await movieDurationMs(item,request),15042);
  await assert.rejects(movieDurationMs({...item,type:'audio'},request),/not a Stock movie/);
  await assert.rejects(movieDurationMs(item,async()=>new Response('')),/range 200/);
  assert.deepEqual(ranges,[[0,7],[256,263],[264,271],[272,303]]);
});
