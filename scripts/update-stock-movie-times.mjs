// Refresh the older Stock movie measurements from an authorized index export.
// Run manually with node scripts/update-stock-movie-times.mjs <index.json>
// Only ISO BMFF box headers and the movie time scale/duration fields are read.
import {readFileSync, writeFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {movieTimes} from '../assets/stock-movie-times.mjs';
import {contentSeconds} from '../assets/stock-duration.mjs';

function eligible(i) {
  return i.type==='video' && !i.oculto && !i.private && i.visibility!=='private' &&
    Number.isSafeInteger(i.num) && Number.isSafeInteger(i.size) && i.size>128 &&
    /^[\w-]+$/.test(i.id) && ['mp4','mov'].includes(i.ext) &&
    i.assetKey==='stock/'+i.id+'/asset.'+i.ext;
}

export async function movieDurationMs(i,request=fetch){
  if (!eligible(i)) throw Error("not a Stock movie");
  async function header(start,length){
    if(start<0||start+length>i.size||length>40)throw Error('bounds');
    const r=await request('https://stock.admira.store/'+i.assetKey,{redirect:'error',headers:{Range:'bytes='+start+'-'+(start+length-1),'Accept-Encoding':'identity'},signal:AbortSignal.timeout(9000)});
    if([429,401,403].includes(r.status))throw Error('server refused request '+r.status);
    if(r.status!==206||r.headers.get('content-range')!=='bytes '+start+'-'+(start+length-1)+'/'+i.size||Number(r.headers.get('content-length'))!==length){
      await r.body?.cancel();throw Error('range '+r.status);
    }
    const b=Buffer.from(await r.arrayBuffer());
    if(b.length!==length)throw Error('short');
    return b;
  }
  let pos=0,limit=i.size,inside=false;
  for(let n=0;n<12&&pos+8<=limit;n++){
    const box=await header(pos,8),type=box.toString('latin1',4,8);
    let len=box.readUInt32BE(),head=8;
    if(len===1){len=Number((await header(pos+8,8)).readBigUInt64BE());head=16;}
    if(len<head||pos+len>limit)throw Error('size');
    if(!inside&&type==='moov'){
      inside=true;limit=pos+len;pos+=head;continue;
    }
    if(inside&&type==='mvhd'&&len>=head+32){
      const h=await header(pos+head,32);
      if(h[0]>1)throw Error('version');
      const scale=h.readUInt32BE(h[0]?20:12);
      const ticks=h[0]?Number(h.readBigUInt64BE(24)):h.readUInt32BE(16);
      const ms=Math.round(1000*ticks/scale);
      if(!(ms>0&&ms<=604800000))throw Error('duration');
      return ms;
    }
    pos+=len;
  }
  throw Error('missing');
}

async function update(file) {
  const {items}=JSON.parse(readFileSync(file,'utf8'));
  const times = {...movieTimes};
  for (const item of items) {
    if (!eligible(item) || contentSeconds(item)) continue;
    try {
      const ms=await movieDurationMs(item);
      times[item.num]=[item.size,ms];
    } catch (error) {
      if (error.message.startsWith('server refused')) throw error;
      console.warn('Skipped #'+item.num, error.message);
    }
    await wait(100);
  }
  const lines=Object.entries(times).map(([num,[bytes,ms]])=>'  '+num+':['+bytes+','+ms+'],');
  writeFileSync(new URL('../assets/stock-movie-times.mjs',import.meta.url),[
    '// Stock movie headers only. Stock number -> [bytes, milliseconds].',
    'export const movieTimes = {',...lines,'};',''
  ].join('\n'));
}

if (import.meta.main) await update(process.argv[2]);
