// Node 22 + FFmpeg 7. Default is inventory only. --render does not write to Stock.
// --publish --callao, --publish --limit=10, or --publish --batches=20 --limit=10.
// The journal lives in the working directory. Re-read the live index for each batch.
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import F from '../assets/stock-formats.js';
import {orientation,other,copyTags,copyTitle,formatTags,counterpart,supported,isCopy} from '../assets/stock-pair-core.mjs';
import {stockPayload,uploadInParts,PARTS_THRESHOLD,MAX_STOCK_BYTES} from '../adaptaciones/stock-publish.mjs';

const args=process.argv.slice(2), publish=args.includes('--publish'), render=args.includes('--render');
const option=(flag,d)=>args.find(x=>x.startsWith('--'+flag+'='))?.split('=')[1]||d;
const limit=+option('limit',10), batches=+option('batches',1), wait=+option('wait',90);
if(![limit,batches,wait].every(n=>Number.isSafeInteger(n)&&n>0)||limit>25||batches>500||publish&&render)throw Error('invalid options');
const api='https://api.admira.store', r2='https://stock.admira.store';
const journal='stock-pairs.jsonl';
const events=(await fs.readFile(journal,'utf8').catch(e=>{if(e.code!=='ENOENT')throw e;return ''})).trim().split('\n').filter(Boolean).map(row=>JSON.parse(row));
const completed=new Map(events.filter(e=>e.done).map(e=>[e.id,e]));
const attempted=new Set();
const callao=it=>(it.tags||[]).includes('callao')||/\bCallaoCityLights\b/i.test(it.title);
const fingerprint=i=>[i.contentHash||i.size,i.assetKey].join(':');
// A historical run cannot pick up new publications or replacements.
const frozen=args.includes('--historical')?JSON.parse(await fs.readFile('index.json','utf8')):null;
const allowed=frozen?new Map(frozen.items.map(i=>[i.id,fingerprint(i)])):null;
if(publish&&batches>1&&!allowed)throw Error('Multiple batches require --historical and a fixed index.json');
const report=async row=>{
  const line=JSON.stringify({...row,at:new Date().toISOString()});
  if(publish)await fs.appendFile(journal,line+'\n');
  console.log(line);
};
function run(tool,params){
  return new Promise((resolve,reject)=>{
    const exe=process.env.FFMPEG_DIR?join(process.env.FFMPEG_DIR,tool):tool;
    const c=spawn(exe,params,{windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:1800000});
    let out='',err='';
    c.stdout.on('data',d=>out+=d); c.stderr.on('data',d=>err=(err+d).slice(-600));
    c.on('error',reject); c.on('close',code=>code===0?resolve(out):reject(Error(tool+' '+code+' '+err.slice(0,200))));
  });
}
async function request(url,opts={}){
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(180000),...opts});
  if(!res.ok)throw Error('HTTP '+res.status+' '+new URL(url).pathname);
  return res;
}
const json=async url=>(await request(url)).json();
const meta=id=>json(r2+'/stock/'+id+'/meta.json?t='+Date.now());
async function catalogue(){
  const raw=await json(r2+'/stock/index.json?format='+Date.now());
  const list=raw.items||raw.assets||raw;
  if(!Array.isArray(list)||!list.length)throw Error('catalogue');
  return {list,idx:F.index(list)};
}
const post=async(path,payload)=>{
  const response=await request(api+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
  const d=await response.json();if(!d.ok)throw Error(d.error||'publish');return d;
};
const probe=async path=>{
  const p=JSON.parse(await run('ffprobe',['-v','error','-protocol_whitelist','file,pipe','-of','json','-show_streams','-show_format',path]));
  const v=p.streams.find(s=>s.codec_type==='video'&&!s.disposition?.attached_pic);
  if(!v?.width||!v.height||v.width*v.height>100000000)throw Error('dimensions');
  const rotation=v.side_data_list?.find(x=>x.rotation)?.rotation||+v.tags?.rotate||0;
  let {width,height}=v;
  if(Math.abs(rotation)%180===90)[width,height]=[height,width];
  return {width,height,audio:p.streams.some(s=>s.codec_type==='audio'),duration:+p.format.duration||+v.duration||0};
};
async function encode(source,out,image,t){
  const {width:w,height:h}=t;
  const graph='[0:v:0]split=2[base][fg];[base]scale='+w/4+':'+h/4+':force_original_aspect_ratio=increase,crop='+w/4+':'+h/4+',gblur=sigma=13,eq=brightness=-0.08,scale='+w+':'+h+',setsar=1[bg];[fg]scale='+w+':'+h+':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1[front];[bg][front]overlay=(W-w)/2:(H-h)/2:format=auto,setsar=1[out]';
  const base=['-nostdin','-v','error','-protocol_whitelist','file,pipe','-threads','2','-i',source,'-filter_complex_threads','3','-filter_complex',graph,'-map','[out]','-map_metadata','-1'];
  await run('ffmpeg',[...base,...(image?['-frames:v','1','-pix_fmt','rgb24']:['-map','0:a?','-c:a','aac','-b:a','160k','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart']),'-threads','4',out]);
}
async function tagOriginal(item,key){
  const current=await meta(item.id);
  if(fingerprint(item)!==fingerprint(current))throw Error('source changed');
  const tags=formatTags(current.tags,key);
  if(tags.length>22)throw Error('tag limit');
  if(JSON.stringify([...(current.tags||[])].sort())===JSON.stringify([...tags].sort()))return;
  const response=await post('/stock/'+item.id+'/tags',{tags});
  if(!tags.every(t=>response.tags.includes(t)))throw Error('tags not persisted');
}
async function convert(it,idx,dir) {
  const {id,num}=it, image=it.type==='image';
  const u=new URL(it.url);
  if(!/^[a-zA-Z0-9-]+$/.test(id)||u.origin!==r2||!u.pathname.startsWith('/stock/'+id+'/asset.')||it.size>MAX_STOCK_BYTES)throw Error('source');
  const raster=image && /^image\/(webp|gif)/.test(it.mime);
  const source=join(dir,'input'), out=join(dir,raster?'output.webp':image?'output.png':'output.mp4');
  const response=await request(it.url);
  if(!response.headers.get('content-type')?.startsWith(it.type+'/'))throw Error('unexpected media');
  if(+response.headers.get('content-length')>MAX_STOCK_BYTES)throw Error('too big');
  await pipeline(response.body,createWriteStream(source,{flags:'wx'}));
  if(it.size&&(await fs.stat(source)).size!==+it.size)throw Error('incomplete source');
  const sharp=raster?createRequire(import.meta.url)(process.env.SHARP_MODULE||'sharp'):null;
  if(sharp)sharp.cache(false);
  const metadata=async file=>{
    if(!raster)return probe(file);
    const m=await sharp(await fs.readFile(file),{animated:true}).metadata();
    return {width:m.width,height:m.pageHeight||m.height,pages:m.pages||1,audio:false,duration:(m.delay||[]).reduce((a,b)=>a+b,0)/1000,loop:m.loop,delay:m.delay};
  };
  const size=await metadata(source);
  if(!image&&!(size.duration>0))throw Error('invalid duration');
  if(image&&!raster&&size.duration>0)throw Error('animated image');
  const original=orientation({...size,type:it.type}),key=other(original);
  if(!key)return {skip:'square'};
  const previous=counterpart({...it,_mediaWidth:size.width,_mediaHeight:size.height},idx);
  if(previous){if(publish)await tagOriginal(it,original);return {done:true,existing:previous.id};}
  if(isCopy(it)) {if(publish)await tagOriginal(it,original);return {done:true,labels:true};}
  const target=key==='landscape'?{width:1920,height:1080,format:'16:9'}:{width:1080,height:1920,format:'9:16'};
  if(raster){
    sharp.concurrency(2);
    const unit=size.pages>120?40:80;
    target.width=(key==='landscape'?16:9)*unit;
    target.height=(key==='landscape'?9:16)*unit;
    await sharp(await fs.readFile(source),{animated:true}).resize(target.width,target.height,{fit:'contain',background:'#0a1014'})
      .webp({quality:89,effort:3,loop:size.loop,delay:size.delay}).toFile(out);
  }else await encode(source,out,image,target);
  const check=await metadata(out);
  if(check.width!==target.width||check.height!==target.height||check.audio!==size.audio||Math.abs(check.duration-size.duration)>.4)throw Error('output validation');
  if(raster&&size.pages>1){
    // libwebp merges identical frames. Verify every original transition and delay.
    if(size.loop!==check.loop||size.duration!==check.duration)throw Error('animation length');
    const {data,info}=await sharp(await fs.readFile(source),{animated:true}).resize(72,128).raw().toBuffer({resolveWithObject:true});
    const stride=info.size/size.pages;
    const changes=new Set();let ms=0;
    for(let i=0;i<check.pages;i++){changes.add(ms);ms+=check.delay[i];}
    ms=0;
    for(let i=0;i<size.pages;i++){
      if(!changes.has(ms)&&!data.subarray((i-1)*stride,i*stride).equals(data.subarray(i*stride,(i+1)*stride)))throw Error('missing animation change');
      ms+=size.delay[i];
    }
  }
  const bytes=(await fs.stat(out)).size;
  if(!bytes||bytes>MAX_STOCK_BYTES)throw Error('output size');
  const details={key,bytes,duration:check.duration,audio:check.audio,framesIn:size.pages,framesOut:check.pages};
  if(!publish)return {rendered:true,...details};
  const current=await catalogue();
  const match=counterpart({...it,_mediaWidth:size.width,_mediaHeight:size.height},current.idx);
  if(match){await tagOriginal(it,original);return {done:true,existing:match.id};}
  const fresh=await meta(id);
  if(fingerprint(fresh)!==fingerprint(it))throw Error('stale version');
  if(!current.idx.byId.has(id)||!supported({...fresh,url:it.url},current.idx)||isCopy(fresh))return {skip:'changed'};
  const data=await fs.readFile(out);
  const payload=stockPayload({size:bytes,type:it.type,originId:id,title:copyTitle(it,key),duration:check.duration,...target});
  if(raster)payload.mime='image/webp';
  payload.tags=copyTags(fresh,key);
  payload.dimensions={width:target.width,height:target.height};
  payload.quality=fresh.quality||'good';
  if(!image){
    const poster=join(dir,'poster.jpg');
    await run('ffmpeg',['-nostdin','-v','error','-ss',String(Math.min(1,size.duration/10)),'-i',out,'-vf','scale=480:-2','-frames:v','1','-q:v','4',poster]);
    payload.poster='data:image/jpeg;base64,'+(await fs.readFile(poster)).toString('base64');
  }
  if(bytes<=PARTS_THRESHOLD)payload.base64=data.toString('base64');
  else {
    const upload=await uploadInParts(new Blob([data]),{type:it.type,mime:payload.mime,fetch:(path,opts)=>fetch(api+path.replace('/stock-upload/','/stock/upload/').replace('/start','/init'),{...opts,signal:AbortSignal.timeout(120000)})});
    if(!upload.ok)throw Error('upload '+upload.error);
    payload.r2Staged=upload.key;
  }
  const created=await post('/stock/publish',payload);
  if(!created.id||created.id===id)throw Error('invalid result');
  const saved=await meta(created.id);
  if(saved.externalRef!==id||saved.motor!=='adaptador'||orientation(saved)!==key||!isCopy(saved)||!formatTags([],key).every(t=>saved.tags.includes(t)))throw Error((created.reused?'existing file with different origin ':'check link ')+created.id);
  await tagOriginal(it,original);
  return {done:true,...details,copy:created.id,number:created.num,reused:!!created.reused,sha256:createHash('sha256').update(data).digest('hex')};
}
async function batch(n){
  const {list,idx}=await catalogue(), nums=option('nums','').split(',').filter(Boolean).map(Number);
  const candidates=list.filter(it=>(!allowed||allowed.get(it.id)===fingerprint(it))&&supported(it,idx)&&(!args.includes('--callao')||callao(it))
    &&(!nums.length||nums.includes(it.num))&&!attempted.has(it.id)
    &&!(completed.get(it.id)?.source===fingerprint(it) && idx.byId.has(completed.get(it.id)?.copy)));
  const pending=candidates.filter(it=>!isCopy(it)&&!counterpart(it,idx)||formatTags([],orientation(it)).some(t=>!it.tags?.includes(t)));
  pending.sort((a,b)=>Number(callao(b))-Number(callao(a))||b.num-a.num);
  console.log(JSON.stringify({batch:n,eligible:candidates.length,pending:pending.length,next:pending.slice(0,limit).map(x=>x.num)}));
  if(!publish&&!render||!pending.length)return false;
  let errors=0;
  for(const it of pending.slice(0,limit)){
    if(await fs.stat('PAUSA').catch(()=>null))return false;
    attempted.add(it.id);
    const dir=await fs.mkdtemp('stock-format-');
    const info={id:it.id,num:it.num,source:fingerprint(it)};
    try {
      const result=await convert(it,idx,dir);
      await report({...info,...result});errors=0;
    } catch (e) {
      await report({...info,error:String(e.message||e).slice(0,300)});
      if(/HTTP (401|403).*\/stock\/(publish|upload)|check link|tags not persisted/.test(e.message))throw e;
      if(++errors>=3||/HTTP 429/.test(e.message)){await sleep(120000);errors=0;}
    } finally {
      // Only our fixed output files in this invocation's fresh directory.
      for(const file of ['input','output.mp4','output.png','output.webp','poster.jpg'])await fs.rm(join(dir,file),{force:true});
      await fs.rmdir(dir);
    }
    if(publish)await sleep(2500);
  }
  return true;
}
const lock='stock-pairs.lock';
if(publish){
  try { await fs.writeFile(lock,String(process.pid),{flag:'wx'}); }
  catch(error){
    if(error.code!=='EEXIST')throw error;
    const pid=Number(await fs.readFile(lock,'utf8'));
    if(!Number.isSafeInteger(pid)||pid<=0)throw error;
    try { process.kill(pid,0);throw Error('Already running: '+pid); }
    catch(e){if(e.code!=='ESRCH')throw e;}
    await fs.rename(lock,lock+'.'+Date.now());
    await fs.writeFile(lock,String(process.pid),{flag:'wx'});
  }
}
try{
  for(let n=1;n<=batches;n++) {
    let active;
    for(let retry=0;;retry++){
      try{active=await batch(n);break;}
      catch(e){
        if(retry>=3||!/HTTP (429|5\d\d)|fetch failed|timeout/i.test(e.message))throw e;
        await sleep(60000*(retry+1));
      }
    }
    if(!active)break;
    if(n<batches)await sleep(wait*1000);
  }
}finally{if(publish)await fs.unlink(lock);}
