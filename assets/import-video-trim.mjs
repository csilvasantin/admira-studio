import {normalizeClip, parseClipTime, clipFromURL, formatClipTime, youtubeVideoId} from './import-clip.mjs';
import '../extensions/admira-studio-importer/clip-marks.js';

let iframeAPI;
function youtubeAPI() {
  if (globalThis.YT?.Player) return Promise.resolve(globalThis.YT);
  if (!iframeAPI) iframeAPI = new Promise((resolve,reject) => {
    const previous = globalThis.onYouTubeIframeAPIReady;
    const timer = setTimeout(()=>reject(Error('preview-unavailable')),15000);
    globalThis.onYouTubeIframeAPIReady = () => {clearTimeout(timer);previous?.();resolve(globalThis.YT);};
    const script = document.createElement('script');script.src='https://www.youtube.com/iframe_api';
    script.onerror=()=>{clearTimeout(timer);reject(Error('preview-unavailable'));};document.head.append(script);
  }).catch(error=>{iframeAPI=null;throw error;});
  return iframeAPI;
}

export function mountVideoTrim(source, {en=false, after=source.closest('.field') || source, params=null}={}) {
  const tr=(es,english)=>en?english:es;
  const box=document.createElement('fieldset');box.className='import-trim';
  box.innerHTML=`<legend>✂ ${tr('Duración del vídeo','Video duration')}</legend>
    <label class="import-trim-toggle"><input type="checkbox" data-clip="enabled"> ${tr('Importar sólo un fragmento','Import only a clip')}</label>
    <div data-clip="controls" hidden>
      <div class="import-trim-points">
        <label>⟦ ${tr('Entrada','In')} <input data-clip="start" type="text" inputmode="text" placeholder="13:57" autocomplete="off"></label>
        <label>⟧ ${tr('Salida','Out')} <input data-clip="end" type="text" inputmode="text" placeholder="14:27" autocomplete="off"></label>
      </div>
      <small>${tr('Escribe mm:ss, segundos o pega un enlace con el instante. Un vídeo por fragmento.','Enter mm:ss, seconds, or paste a timestamped link. One video per clip.')}</small>
      <div class="import-trim-actions"><button class="btn" type="button" data-clip="preview">▶ ${tr('Ver selección','Preview selection')}</button>
        <button class="btn" type="button" data-clip="mark-start">⟦ ${tr('Marcar entrada','Set in')}</button>
        <button class="btn" type="button" data-clip="mark-end">⟧ ${tr('Marcar salida','Set out')}</button></div>
      <div data-clip="player" hidden></div>
      <div data-clip="timeline" hidden>
        <div data-clip="selection-track" class="import-trim-selection" aria-label="${tr('Tramo seleccionado','Selected clip')}"></div>
        <label>⟦ ${tr('Entrada','In')} <input type="range" data-clip="range-start" min="0" step="0.1" aria-label="${tr('Punto de entrada','In point')}"></label>
        <label>⟧ ${tr('Salida','Out')} <input type="range" data-clip="range-end" min="0" step="0.1" aria-label="${tr('Punto de salida','Out point')}"></label>
      </div>
    </div><output data-clip="summary" aria-live="polite"></output>`;
  after.insertAdjacentElement('afterend',box);
  if(!document.getElementById('import-trim-css')) {
    const style=document.createElement('style');style.id='import-trim-css';
    style.textContent='.import-trim{margin:12px 0;padding:10px;border:1px solid currentColor;min-width:0}.import-trim [hidden]{display:none!important}.import-trim [type="checkbox"]{width:auto}.import-trim-points{display:flex;gap:12px;flex-wrap:wrap;margin:8px 0}.import-trim-points label{flex:1;min-width:130px}.import-trim-points input{display:block;width:100%;box-sizing:border-box;padding:8px;font:inherit;color:inherit;background:var(--panel,#06110d);border:1px solid currentColor}.import-trim-actions button{padding:6px 9px}.import-trim-actions{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.import-trim output{display:block;margin-top:8px}.import-trim [data-clip="player"]{aspect-ratio:16/9;min-height:200px;max-width:560px}.import-trim iframe{width:100%;height:100%;min-height:200px}.import-trim [type="range"]{width:100%;accent-color:#00db6a}.import-trim-selection{height:5px;margin:35px 5px 25px;background:#446053;border-radius:2px;position:relative}.import-trim [data-invalid="true"]{color:#e35f51}';
    document.head.append(style);
  }
  const el=name=>box.querySelector(`[data-clip="${name}"]`);
  const marks=globalThis.AdmiraClipMarks.mount(el('selection-track'),{en});
  let player=null, duration=0, videoId='', tick=null, sourceSeen='', lastSelectionVideoId='';
  const selection=()=>({videoId:youtubeVideoId(source.value.trim()),enabled:el('enabled').checked,start:parseClipTime(el('start').value),end:parseClipTime(el('end').value)});
  function publishSelection() {
    let value=selection();
    if(value.videoId)lastSelectionVideoId=value.videoId;
    else if(lastSelectionVideoId)value={videoId:lastSelectionVideoId,enabled:false,start:null,end:null};
    marks.update(value,duration);
    document.dispatchEvent(new CustomEvent('admira:clip-selection',{detail:value}));
    const frame=el('player').querySelector('iframe');
    frame?.contentWindow?.postMessage({source:'admira-studio-trim',type:'ADMIRA_CLIP_SELECTION',selection:value},'https://www.youtube.com');
  }
  window.addEventListener('message',event=>{
    if(event.origin==='https://www.youtube.com' && event.source===el('player').querySelector('iframe')?.contentWindow && event.data?.source==='admira-studio-trim' && event.data.type==='ADMIRA_CLIP_READY')publishSelection();
  });
  const problem=()=>Error(tr('Marca una entrada válida y una salida posterior.','Set a valid in point and a later out point.'));
  function read() {
    if(!el('enabled').checked)return null;
    const urls=source.value.trim().split(/[\s,;]+/).filter(Boolean);
    if(urls.length!==1)throw Error(tr('Para recortar, introduce un solo vídeo.','Enter a single video to trim.'));
    for(const name of ['start','end'])if(/^https?:\/\//i.test(el(name).value.trim())) {
      const id=youtubeVideoId(el(name).value), original=youtubeVideoId(source.value.trim());
      if(!id || id!==original)throw Error(tr('Los enlaces de las marcas deben ser del mismo vídeo.','Marker links must refer to the same video.'));
    }
    const start=parseClipTime(el('start').value),end=parseClipTime(el('end').value);
    if(start===null||end===null)throw problem();
    let clip;try{clip=normalizeClip({start,end});}catch{throw problem();}
    if(duration && clip.end>duration+0.05)throw Error(tr('La salida supera la duración del vídeo.','The out point exceeds the video duration.'));
    return clip;
  }
  function update() {
    publishSelection();
    const enabled=el('enabled').checked;el('controls').hidden=!enabled;
    el('summary').dataset.invalid='false';
    el('mark-start').disabled=el('mark-end').disabled=!player?.getCurrentTime;
    if(!enabled){el('summary').textContent=tr('Se importará el vídeo completo.','The entire video will be imported.');player?.pauseVideo?.();return;}
    try{
      const clip=read();el('summary').textContent=`${formatClipTime(clip.start)} → ${formatClipTime(clip.end)} · ${Number((clip.end-clip.start).toFixed(3))} s`;
      for(const name of ['start','end'])el('range-'+name).value=clip[name];
    }catch(error){el('summary').textContent=error.message;el('summary').dataset.invalid='true';}
  }
  function fill(raw=source.value, explicit={}) {
    const detected=clipFromURL(raw), start=explicit.start??detected.start, end=explicit.end??detected.end;
    el('enabled').checked=start!=null||end!=null;
    el('start').value=start!=null?formatClipTime(start):'0:00';el('end').value=end!=null?formatClipTime(end):'';
    update();
  }
  source.addEventListener('input',()=>{
    if(sourceSeen===source.value)return;sourceSeen=source.value;duration=0;videoId='';
    if(tick)clearInterval(tick);player?.destroy?.();player=null;el('player').replaceChildren();el('player').hidden=el('timeline').hidden=true;fill();
  });
  el('enabled').addEventListener('change',update);
  for(const name of ['start','end']){
    el(name).addEventListener('input',update);
    el(name).addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();if(name==='start')el('end').focus();}});
    el(name).addEventListener('blur',()=>{const n=parseClipTime(el(name).value);if(n!==null&&!/^https?:/.test(el(name).value))el(name).value=formatClipTime(n);update();});
    el('range-'+name).addEventListener('input',()=>{el(name).value=formatClipTime(Number(el('range-'+name).value));update();});
    el('range-'+name).addEventListener('change',()=>player?.seekTo?.(Number(el('range-'+name).value),true));
    el('mark-'+name).addEventListener('click',()=>{if(player?.getCurrentTime)el(name).value=formatClipTime(player.getCurrentTime());update();});
  }
  el('preview').addEventListener('click',async()=>{
    try{
      const id=youtubeVideoId(source.value.trim());if(!id)throw Error(tr('Puedes escribir las marcas; la vista previa aquí es para YouTube.','Enter the markers manually; this preview supports YouTube.'));
      const start=parseClipTime(el('start').value)??0, end=parseClipTime(el('end').value);
      const YT=await youtubeAPI();
      const play=()=>{
        duration=Number(player.getDuration())||0;
        el('timeline').hidden=!duration;for(const name of ['start','end'])el('range-'+name).max=String(duration);
        if(!el('end').value&&duration)el('end').value=formatClipTime(duration);
        player.loadVideoById({videoId:id,startSeconds:start,...(end!=null&&end>start?{endSeconds:end}:{})});update();
      };
      if(player&&videoId===id){play();return;}
      el('player').hidden=false;const host=document.createElement('div');el('player').replaceChildren(host);videoId=id;
      player=new YT.Player(host,{videoId:id,width:'100%',height:'100%',playerVars:{origin:location.origin,start:Math.floor(start),playsinline:1},events:{
        onReady:()=>{
          play();if(tick)clearInterval(tick);tick=setInterval(()=>{
            if(!box.isConnected){clearInterval(tick);player?.destroy?.();return;}
            const dlg=box.closest('dialog');if(dlg&&!dlg.open){player?.pauseVideo?.();return;}
            const out=parseClipTime(el('end').value);if(out!=null&&player?.getCurrentTime?.()>=out)player.pauseVideo();
            if(!duration&&player?.getDuration?.()){duration=player.getDuration();el('timeline').hidden=false;for(const name of ['start','end'])el('range-'+name).max=String(duration);update();}
          },150);
        },onError:()=>{el('summary').textContent=tr('Vista previa no disponible. Puedes definir las marcas a mano.','Preview unavailable. Enter the markers manually.');}
      }});
    }catch(error){el('summary').textContent=error.message;}
  });
  fill(source.value,params?{start:parseClipTime(params.get('importStart')),end:parseClipTime(params.get('importEnd'))}:{});
  return {read,fill,element:box,setDisabled(value){for(const input of box.querySelectorAll('input,button'))input.disabled=value; if(!value)update();}};
}
