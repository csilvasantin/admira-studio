import test from 'node:test';
import assert from 'node:assert/strict';
import {downloadWithFailover} from '../assets/import-failover.mjs';
import {readMp4Chapters} from '../assets/stock-video-chapters.mjs';

test('a reported job timeout survives an offline backup',async()=>{
  const nodes=[{id:0,base:'https://first'},{id:1,base:'https://second'}];
  const fetcher=async url=>{
    if(url.startsWith(nodes[1].base)) throw Error('offline');
    if(url.endsWith('/start'))return Response.json({jobId:'abc'});
    if(url.includes('/status'))return Response.json({state:'error',error:'import-timeout'});
    return Response.json({ok:true});
  };
  await assert.rejects(downloadWithFailover({url:'https://youtu.be/example',nodes,fetcher}),/import-timeout/);
});

test('chapter reading skips a large media box without downloading the video',async()=>{
  const mediaSize=320401717;
  const chapter=Buffer.alloc(21);
  chapter[0]=1;chapter[8]=1;chapter.writeBigUInt64BE(3600n*10000000n,9);
  chapter[17]=3;chapter.write('Dos',18);
  function box(kind,size){
    const header=Buffer.alloc(8);header.writeUInt32BE(size);header.write(kind,4);return header;
  }
  const tail=Buffer.concat([box('moov',45),box('udta',37),box('chpl',29),chapter]);
  const reads=[];
  const marks=await readMp4Chapters((at,n)=>{
    reads.push(n);
    return at===0?box('mdat',mediaSize):tail.subarray(at-mediaSize,at-mediaSize+n);
  });
  assert.deepEqual(marks,[{seconds:3600,title:'Dos'}]);
  assert.ok(reads.reduce((a,b)=>a+b)<100);
});
