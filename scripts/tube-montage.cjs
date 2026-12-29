'use strict';
const fs=require('node:fs/promises'), path=require('node:path'),os=require('node:os');
const run=require('node:util').promisify(require('node:child_process').execFile);
const {normalizeClip,clipPlan,verifyClipFile,clipArgs}=require('./tube-clip.cjs');
const ffmpeg=process.env.FFMPEG_BIN||'/opt/homebrew/bin/ffmpeg';
const probe=process.env.FFPROBE_BIN||'/opt/homebrew/bin/ffprobe';
const stamp=t=>new Date(Math.round(t*1000)).toISOString().slice(11,23).replace(/^\d\d/,String(Math.floor(Math.round(t*1000)/3600000)).padStart(2,'0'));
const seconds=s=>s.split(':').reduce((n,x)=>n*60+Number(x),0);

// Keep only spoken text. Switch language cues halfway through a dissolve.
function retime(vtt,clip){
  const cues=[];
  for(const block of vtt.replace(/\r/g,'').split(/\n\s*\n/)){
    const lines=block.split('\n'),i=lines.findIndex(x=>x.includes(' --> '));
    if(i<0)continue;
    const m=lines[i].match(/^([\d:.]+) --> ([\d:.]+)/);
    if(!m)continue;
    const start=seconds(m[1]),end=seconds(m[2]);
    const text=lines.slice(i+1).join('\n').replace(/<[^>]*>/g,'').trim().replace(/-->/g,'→');
    if(text&&end>start&&end<=604800)cues.push({start,end,text});
  }
  const spans=clip?clipPlan(clip).spans:[{start:0,end:604800,offset:0,fade:0}],out=[];
  for(const [i,p] of spans.entries()){
    for(const cue of cues){
      const start=Math.max(cue.start,p.start+p.fade/2),end=Math.min(cue.end,p.end-(spans[i+1]?.fade||0)/2);
      if(end-start<.001)continue;
      out.push(stamp(p.offset+start-p.start)+' --> '+stamp(p.offset+end-p.start)+'\n'+cue.text);
    }
  }
  return out.length?'WEBVTT\n\n'+out.join('\n\n')+'\n':'';
}
function tracks(info){
  const chosen=new Map();
  // 29-dic-2026: YouTube limita (HTTP 429) las pistas traducidas automáticamente; la pista
  // original (<idioma>-orig) se descarga bien. Se prefiere la manual y, entre automáticas, la original.
  const rank=t=>(t.auto?0:2)+(/-orig$/i.test(t.code)?1:0);
  for(const [auto,items] of [[false,info.subtitles],[true,info.automatic_captions]]){
    for(const [code,formats] of Object.entries(items||{})){
      if(!/^[a-z]{2,3}([_-][a-zA-Z0-9]+)*$/.test(code)||!Array.isArray(formats))continue;
      const lang=code.split(/[-_]/)[0];
      if(!formats.some(f=>f.ext==='vtt'&&!/[?&]tlang=/.test(f.url||'')))continue;
      const next={lang,code,auto},prev=chosen.get(lang);
      if(!prev||rank(next)>rank(prev))chosen.set(lang,next);
    }
  }
  return [...chosen.values()].sort((a,b)=>Number(/^(en|es)$/.test(b.lang))-Number(/^(en|es)$/.test(a.lang))).slice(0,4);
}
async function collectTracks({bin,info,dir,clip,signal}){
  const captions={};
  for(const {lang,code,auto} of tracks(info)){
    const stem=path.join(dir,'caption-'+lang);
    // Si una pista falla, el vídeo se importa igual (antes tumbaba toda la importación).
    try{
      await run(bin,['--ignore-config','--skip-download','--no-playlist','--load-info-json',path.join(dir,'source.info.json'),
        auto?'--write-auto-subs':'--write-subs','--sub-langs',code,'--sub-format','vtt','-o',stem+'.%(ext)s'],{signal,timeout:60000});
      const vtt=retime(await fs.readFile(stem+'.'+code+'.vtt','utf8'),clip);
      if(vtt.length>1200000)throw Error('captions-too-large');
      if(vtt)captions[lang]=vtt;
    }catch(error){
      if(signal?.aborted)throw error;
      const why=String(error.stderr||error.message||'').trim().split('\n').filter(Boolean).pop()||'';
      console.error('[tube-montage] pista '+code+' omitida: '+why.slice(0,240));
    }
  }
  return captions;
}
async function mediaInfo(file,signal){
  const {stdout}=await run(probe,['-v','error','-show_entries','stream=codec_type,width,height:format=duration','-of','json',file],{signal,timeout:15000});
  return JSON.parse(stdout);
}
async function join({files,clip,audioOnly,output,signal}){
  const {spans,duration}=clipPlan(clip);
  const info=[];
  for(const file of files)info.push(await mediaInfo(file,signal));
  const hasAudio=info.some(m=>m.streams.some(s=>s.codec_type==='audio'));
  const picture=info[0].streams.find(s=>s.codec_type==='video');
  if((audioOnly&&!hasAudio)||(!audioOnly&&!picture))throw Error('missing-stream');
  const graph=[],args=files.flatMap(file=>['-threads','2','-i',file]);
  for(const [i,{start,end,fade,offset}] of spans.entries()){
    const length=(end-start).toFixed(3);
    if(!audioOnly){
      graph.push('['+i+':v]scale='+picture.width+':'+picture.height+',setsar=1,format=yuv420p,fps=30,tpad=stop_mode=clone:stop_duration=0.3,trim=duration='+length+',settb=AVTB,setpts=PTS-STARTPTS[v'+i+']');
    }
    if(hasAudio){
      const src=info[i].streams.some(s=>s.codec_type==='audio')?'['+i+':a]aresample=48000,aformat=channel_layouts=stereo,apad':'anullsrc=r=48000:cl=stereo';
      graph.push(src+',atrim=duration='+length+',asetpts=PTS-STARTPTS[a'+i+']');
    }
    if(i){
      const prev=i===1?'':'m';
      if(!audioOnly)graph.push('['+prev+'v'+(i-1)+'][v'+i+']'+(fade?'xfade=transition=fade:duration='+fade+':offset='+offset:'concat=n=2:v=1:a=0')+'[mv'+i+']');
      if(hasAudio)graph.push('['+prev+'a'+(i-1)+'][a'+i+']'+(fade?'acrossfade=d='+fade:'concat=n=2:v=0:a=1')+'[ma'+i+']');
    }
  }
  const last=files.length-1;
  args.push('-filter_complex_threads','2','-filter_complex',graph.join(';'));
  if(!audioOnly)args.push('-map','[mv'+last+']','-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart');
  if(hasAudio)args.push('-map','[ma'+last+']','-c:a',audioOnly?'libmp3lame':'aac','-b:a','192k');
  await run(ffmpeg,['-nostdin','-v','error',...args,'-t',String(duration),output],{signal});
  return verifyClipFile(output,clip);
}
async function mux(file,captions,dir,output,signal){
  const args=['-nostdin','-v','error','-i',file],mapping=['-map','0:v:0','-map','0:a?','-c','copy','-c:s','mov_text'];
  for(const [i,[language,text]] of Object.entries(captions).entries()){
    const track=path.join(dir,language+'.vtt');
    await fs.writeFile(track,text);
    args.push('-i',track);
    mapping.push('-map',(i+1)+':s:0','-metadata:s:s:'+i,'language='+({es:'spa',en:'eng',fr:'fra',it:'ita',de:'de',pt:'por',ca:'cat'}[language]||language),'-disposition:s:'+i,'0');
  }
  await run(ffmpeg,[...args,...mapping,'-movflags','+faststart',output],{signal});
}
// Keep one job in the existing queue. Never concatenate unverified sections or fall back to a full file.
async function processEdit({url,fmt,id,clip,plan,bin,limit}){
  clip=normalizeClip(clip);
  const signal=AbortSignal.timeout(30*60*1000);
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'admira-edit-'));
  const audioOnly=fmt==='audio',ext=audioOnly?'mp3':'mp4';
  const file=path.join(os.tmpdir(),'admira-tube-'+id+'.'+ext);
  try{
    const files=[],parts=clip?.segments||[clip];
    const format=audioOnly?['-f','bestaudio/best','-x','--audio-format','mp3','--audio-quality','0']:
      ['-f',plan.selector,'--merge-output-format','mp4','--remux-video','mp4',...(!clip?['--embed-chapters']:[])];
    const metadata=path.join(dir,'source.info.json');
    await run(bin,['--no-playlist','--extractor-args',plan.clients,'--skip-download','--write-info-json',
      '-o',path.join(dir,'source.%(ext)s'),'--',url],{signal,maxBuffer:2**20});
    let bytes=0;
    for(const [i,part] of parts.entries()){
      const input=['--load-info-json',metadata];
      await run(bin,['--no-playlist','--no-mtime','--no-progress','--extractor-args',plan.clients,
        ...(!part?['--max-filesize',String(limit)]:[]),...format,...clipArgs(part),
        '-o',path.join(dir,'part'+i+'.%(ext)s'),...input],{signal,maxBuffer:2**20});
      const result=path.join(dir,'part'+i+'.'+ext);
      bytes+=(await fs.stat(result)).size;
      if(bytes>limit)throw Error('import-too-large');
      verifyClipFile(result,part);
      files.push(result);
    }
    const info=JSON.parse(await fs.readFile(path.join(dir,'source.info.json'),'utf8'));
    const captions=audioOnly?{}:await collectTracks({bin,info,dir,clip,signal});
    const master=files.length===1?files[0]:path.join(dir,'montage.'+ext);
    if(files.length>1)await join({files,clip,audioOnly,output:master,signal});
    if(Object.keys(captions).length)await mux(master,captions,dir,file,signal);
    else await fs.rename(master,file);
    const size=(await fs.stat(file)).size;
    if(!size||size>limit)throw Error('import-too-large');
    return {file,size,captions,clipDuration:verifyClipFile(file,clip),title:String(info.title||'').slice(0,200)};
  }catch(error){
    await fs.unlink(file).catch(()=>{});
    const failure=Error(signal.aborted?'import-timeout':/^import-/.test(error.message)?error.message:'import-edit-failed');
    failure.detail=String(error.stderr||error.message||'').trim().split('\n').filter(Boolean).slice(-2).join(' | ').slice(0,400);
    console.error('[tube-montage] '+id+' '+failure.message+(failure.detail?' → '+failure.detail:''));
    throw failure;
  }finally{await fs.rm(dir,{recursive:true,force:true});}
}
module.exports={collectTracks,tracks,retime,join,mux,processEdit};
