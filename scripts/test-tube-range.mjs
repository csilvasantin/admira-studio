// Tests the actual installed yt-dlp -> FFmpeg cut using only a silent local fixture.
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {execFile as callbackExec} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const execFile=promisify(callbackExec),require=createRequire(import.meta.url);
const {clipArgs,verifyClipFile}=require('./tube-clip.cjs');
const dir=await mkdtemp(join(tmpdir(),'studio-real-section-')),ffmpeg=process.env.FFMPEG_BIN||'/opt/homebrew/bin/ffmpeg';
const yt=process.env.YT_DLP_BIN||'/Users/csilvasantin/admira-tube/.venv-ytdlp/bin/yt-dlp';
let server;
try{
 const source=join(dir,'source.mp4'),out=join(dir,'clip.mp4');
 await execFile(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=green:s=160x90:r=2','-t','900','-an','-c:v','libx264','-preset','ultrafast','-y',source]);
 const bytes=await readFile(source);
 server=createServer((req,res)=>{
  if(req.url!=='/fixture.mp4'){res.writeHead(404);res.end();return;}
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  let start=0,end=bytes.length-1;
  if(range){start=Number(range[1]);end=range[2]?Math.min(Number(range[2]),end):end;}
  if(start>end){res.writeHead(416);res.end();return;}
  res.writeHead(range?206:200,{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1,...(range?{'Content-Range':`bytes ${start}-${end}/${bytes.length}`}:{})});
  res.end(bytes.subarray(start,end+1));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 await execFile(yt,['--ignore-config','--no-playlist','--no-progress','--ffmpeg-location',ffmpeg,...clipArgs({start:837,end:867}),'-o',out,`http://127.0.0.1:${server.address().port}/fixture.mp4`],{timeout:60000,maxBuffer:2*1024*1024});
 assert.equal(verifyClipFile(out,{start:837,end:867}),30);
 console.log('Actual yt-dlp + FFmpeg: source 900 s, section 837–867, result 30 s; silent local fixture only.');
}finally{
 if(server)await new Promise(resolve=>server.close(resolve));
 await rm(dir,{recursive:true,force:true});
}
