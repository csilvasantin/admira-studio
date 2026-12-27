import {normalizeClip, clipPlan, parseClipTime, clipFromURL, formatClipTime, youtubeVideoId} from './import-clip.mjs?v=21';
import '../extensions/admira-studio-importer/clip-marks.js?v=21';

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
  const btn=(id,text,title=text)=>`<button type="button" data-clip="${id}" aria-label="${title}" title="${title}">${text}</button>`;
  box.innerHTML=`<legend>✂ ${tr('Duración del vídeo','Video duration')}</legend>
    <div class="trim-head">
      <label><input type="checkbox" data-clip="enabled"> ${tr('Recortar vídeo','Trim video')}</label>
      <details><summary>${tr('Cómo recortar','How to trim')}</summary>
        ${tr('Arrastra las marcas. Alt + arrastrar añade otro tramo en un espacio libre. Usa las flechas para afinar o escribe segundos, mm:ss o un enlace con el instante. El fundido se aplica al exportar.','Drag the handles. Alt + drag adds a clip in a gap. Fine-tune with arrow keys or enter seconds, mm:ss or a timestamped URL. Fades are rendered on export.')}
      </details>
    </div>
    <div data-clip="controls" hidden>
      <div class="trim-points">
        <label>⟦ ${tr('Entrada','In')}<input data-clip="start" type="text" placeholder="13:57" autocomplete="off"></label>
        <label>⟧ ${tr('Salida','Out')}<input data-clip="end" type="text" placeholder="14:27" autocomplete="off"></label>
      </div>
      <div class="trim-actions">
        ${btn('preview','▶ '+tr('Ver selección','Preview'),tr('Ver selección','Preview selection'))}
        ${btn('mark-start','⟦ '+tr('Entrada','In'),tr('Marcar entrada','Set in'))}
        ${btn('mark-end','⟧ '+tr('Salida','Out'),tr('Marcar salida','Set out'))}
        ${btn('fullscreen','⛶',tr('Pantalla completa','Fullscreen'))}
      </div>
      <div data-clip="player" hidden></div>
      <div data-clip="timeline" hidden>
        <div data-clip="selection-track" aria-label="${tr('Tramos seleccionados','Selected clips')}"><span data-clip="cursor" aria-hidden="true"></span></div>
      </div>
      <div class="trim-manage">
        <div data-clip="parts" role="group" aria-label="${tr('Fragmentos','Clips')}"></div>
        ${btn('add','+ '+tr('Tramo','Clip'),tr('Añadir tramo','Add clip'))}
        ${btn('remove','−',tr('Eliminar tramo activo','Remove active clip'))}
        ${btn('transition',tr('Corte','Cut'),tr('Cambiar unión entre tramos','Change transition'))}
      </div>
    </div><output data-clip="summary" aria-live="polite"></output>`;
  after.insertAdjacentElement('afterend',box);
  if(!document.getElementById('import-trim-css')){
    const style=document.createElement('style');style.id='import-trim-css';
    style.textContent=`
.import-trim{margin:10px 0;padding:10px 12px 12px;border:1px solid #347250;min-width:0;box-sizing:border-box;color:var(--ink,#c8f8d6);font:13px/1.45 ui-monospace,monospace;background:var(--panel,#04110c);container-type:inline-size}
.import-trim [hidden]{display:none!important}
.import-trim legend{padding:0 6px}
.import-trim .trim-head,.import-trim .trim-manage,.import-trim [data-clip=parts]{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.import-trim .trim-head{justify-content:space-between}
.import-trim .trim-head label,.import-trim .trim-points label{margin:0;color:inherit;text-transform:none;font:inherit;letter-spacing:normal}
.import-trim summary,.import-form summary{cursor:pointer;color:#81dba4;font-size:12px}
.import-trim details[open]{width:100%;font-size:12px}
.import-trim input[type=checkbox]{width:auto;margin:0 4px 0 0;accent-color:#00ec85}
.import-trim .trim-points{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:9px 0}
.import-trim .trim-points input{display:block;width:100%;box-sizing:border-box;padding:6px 8px;font:inherit;color:inherit;background:#00180d;border:1px solid currentColor;border-radius:3px}
.import-trim .trim-points label:first-child{color:#52ffa1}
.import-trim .trim-points label:last-child{color:#ffda74}
.import-trim button{background:#092316;color:#b9ffcf;border:1px solid #387557;border-radius:4px;padding:5px 7px;min-height:30px;font:600 12px/1.3 ui-monospace,monospace;white-space:nowrap;cursor:pointer}
.import-trim button:disabled{opacity:.55;cursor:default}
.import-trim button:enabled:hover,.import-trim button:focus-visible{outline:1px solid #00ef8a}
.import-trim button[aria-pressed=true],.import-trim [data-clip=preview]{color:#042115;background:#45f59d}
.import-trim .trim-actions{display:grid;grid-template-columns:auto auto auto 34px;gap:5px;margin:10px 0;align-items:center}
.import-trim [data-clip=fullscreen]{font:20px/1 system-ui;padding:2px}
.import-trim [data-clip=player]{width:100%;aspect-ratio:16/9;min-height:200px;background:black}
.import-trim iframe{display:block;width:100%;height:100%;border:0}
.import-trim [data-clip=selection-track]{height:7px;margin:60px 8px 26px;background:#325141;border-radius:3px;position:relative;cursor:crosshair;touch-action:none}
.import-trim [data-clip=cursor]{position:absolute;top:-3px;bottom:-3px;width:2px;background:white;pointer-events:none;z-index:41}
.import-trim [data-clip=selection-track]:before{content:"";position:absolute;inset:-10px 0}
.import-trim [data-clip=transition]{margin-left:auto;border-color:#c99e43;color:#ffda74;background:#241d0d}
.import-trim [data-clip=parts]:empty{display:none}
.import-trim output{display:block;margin-top:8px;color:#c4edcd;font-size:12px}
.import-trim [data-invalid=true]{color:#ffad92}
.import-trim:fullscreen,.import-trim.trim-expanded{margin:0!important;position:fixed;inset:0;z-index:2147483646;width:100%;height:100%;max-width:none;overflow:auto;background:#020b07;padding:12px clamp(12px,4vw,80px)}
.import-trim:is(:fullscreen,.trim-expanded) [data-clip=player]{height:calc(100dvh - 322px);aspect-ratio:auto}
.import-trim:is(:fullscreen,.trim-expanded) legend{display:none}
@container(max-width:325px){.import-trim .trim-actions{grid-template-columns:1fr 1fr 34px}.import-trim [data-clip=preview]{grid-column:1/-1}.import-trim button{font-size:11px;padding:4px}}
`;
    document.head.append(style);
  }
  const el=name=>box.querySelector(`[data-clip="${name}"]`);
  const api=globalThis.AdmiraClipMarks;
  let player=null,duration=0,videoId='',tick,sourceSeen='',lastVideo='',generation=0;
  let parts=[],active=0,transition='cut',sequence=null,locked=false;
  const marks=api.mount(el('selection-track'),{en,onEdit:edit});
  const problem=()=>Error(tr('Marca una entrada válida y una salida posterior.','Set a valid in point and a later out point.'));
  const draft=()=>({start:parseClipTime(el('start').value),end:parseClipTime(el('end').value)});
  const all=()=>parts.map((p,i)=>i===active?draft():p);
  const setFields=p=>{for(const key of ['start','end'])el(key).value=formatClipTime(p[key]);};
  function publish(){
    const id=youtubeVideoId(source.value.trim());
    if(id)lastVideo=id;
    const value={videoId:id||lastVideo,enabled:!!id&&el('enabled').checked&&!locked,...draft(),others:parts.filter((_,i)=>i!==active)};
    marks.update(value,duration);
    document.dispatchEvent(new CustomEvent('admira:clip-selection',{detail:value}));
    el('player').querySelector('iframe')?.contentWindow?.postMessage({source:'admira-studio-trim',type:'ADMIRA_CLIP_SELECTION',selection:value},'https://www.youtube.com');
  }
  function external(data){
    if(data?.videoId===youtubeVideoId(source.value.trim())&&box.isConnected&&!box.closest('dialog:not([open])'))edit(api.edit(data.edit));
  }
  document.addEventListener('admira:clip-edit',e=>external(e.detail));
  window.addEventListener('message',e=>{
    if(e.origin!=='https://www.youtube.com'||!e.source||e.source!==el('player').querySelector('iframe')?.contentWindow||e.data?.source!=='admira-studio-trim')return;
    if(e.data.type==='ADMIRA_CLIP_READY')publish();
    if(e.data.type==='ADMIRA_CLIP_EDIT')external(e.data);
  });
  function read(){
    if(!el('enabled').checked)return null;
    if(source.value.trim().split(/[\s,;]+/).filter(Boolean).length!==1)throw Error(tr('Para recortar, introduce un solo vídeo.','Enter a single video to trim.'));
    for(const name of ['start','end'])if(/^https?:\/\//i.test(el(name).value.trim())){
      const id=youtubeVideoId(el(name).value);
      if(!id||id!==youtubeVideoId(source.value.trim()))throw Error(tr('Las marcas deben ser del mismo vídeo.','Markers must refer to the same video.'));
    }
    const items=all();
    if(duration&&items.some(p=>p.end>duration+.05))throw Error(tr('La salida supera la duración.','Out point exceeds video length.'));
    try{return normalizeClip(items.length===1?items[0]:{segments:items,transition});}
    catch{throw items.length===1?problem():Error(tr('Ordena los tramos sin solaparlos. Mínimo 0,1 s.','Use ordered, non-overlapping clips of at least 0.1 s.'));}
  }
  function warn(e){el('summary').textContent=e.message;el('summary').dataset.invalid='true';}
  function update(){
    publish();
    const enabled=el('enabled').checked,multi=parts.length>1;
    el('controls').hidden=!enabled;el('summary').hidden=!enabled;
    el('summary').dataset.invalid='false';
    el('mark-start').disabled=el('mark-end').disabled=locked||!player?.getCurrentTime;
    el('transition').hidden=el('remove').hidden=!multi;
    el('transition').textContent=transition==='cut'?tr('Corte ⇄','Cut ⇄'):tr('Fundido ⇄','Fade ⇄');
    el('transition').setAttribute('aria-label',el('transition').textContent+' · '+tr('Cambiar unión','Change transition'));
    el('transition').title=tr('Unir por corte o fundido de hasta 0,5 s','Join with cuts or fades of up to 0.5 s');
    el('add').disabled=locked||parts.length>=32;
    const list=el('parts');
    if(list.childElementCount!==(multi?parts.length:0)){
      list.replaceChildren();
      if(multi)parts.forEach((_,i)=>{
        const b=document.createElement('button');b.type='button';b.textContent=i+1;
        b.onclick=()=>attempt(()=>{commit();select(i);});list.append(b);
      });
    }
    const items=all();
    Array.from(list.children).forEach((b,i)=>{
      b.disabled=locked;b.setAttribute('aria-pressed',String(i===active));
      b.title=formatClipTime(items[i].start)+' → '+formatClipTime(items[i].end);
      b.setAttribute('aria-label',tr('Tramo ','Clip ')+(i+1)+' · '+b.title);
    });
    if(!enabled){sequence=null;player?.pauseVideo?.();return;}
    try{
      const clip=read(),total=clipPlan(clip).duration;
      el('summary').textContent=multi?parts.length+tr(' tramos · Total ',' clips · Total ')+formatClipTime(total)
        :formatClipTime(clip.start)+' → '+formatClipTime(clip.end)+' · '+total+' s';
    }catch(error){warn(error);}
  }
  function attempt(fn){try{fn();}catch(e){warn(e);}}
  function commit(){const value=read();parts=value.segments||[value];}
  function select(index){
    sequence=null;active=index;setFields(parts[index]);player?.pauseVideo?.();player?.seekTo?.(parts[index].start,true);update();
  }
  function add(from,to){
    commit();
    if(parts.length>=32)throw Error(tr('Máximo de 32 tramos.','Maximum 32 clips.'));
    let start=Math.min(from,to),end=Math.max(from,to);
    if(start===end)end=Math.min(start+10,parts.find(p=>p.start>start)?.start??(duration||604800));
    const next={start,end},sorted=[...parts,next].sort((a,b)=>a.start-b.start);
    try{normalizeClip({segments:sorted,transition});}catch{throw Error(tr('Acorta un tramo y arrastra con Alt en el espacio libre.','Shorten a clip and Alt-drag in the free space.'));}
    parts=sorted;select(parts.indexOf(next));
  }
  function edit(change){
    if(!change||locked||!el('enabled').checked||el('enabled').disabled)return;
    attempt(()=>{
      const {kind,from,to}=change;
      if(kind==='add')return add(from,to);
      const p=draft(),lo=kind==='start'?parts[active-1]?.end||0:(p.start||0)+.1;
      const hi=kind==='start'?(p.end??duration)-.1:parts[active+1]?.start??(duration||604800);
      if(hi<lo)return;
      const t=Math.min(hi,Math.max(lo,to));
      sequence=null;el(kind).value=formatClipTime(t);update();
      player?.pauseVideo?.();player?.seekTo?.(t,true);
    });
  }
  el('add').onclick=()=>attempt(()=>{
    commit();
    const gaps=Array.from({length:parts.length+1},(_,i)=>[parts[i-1]?.end||0,parts[i]?.start??(duration||604800)]);
    const gap=gaps.slice(active+1).concat(gaps.slice(0,active+1)).find(([a,b])=>b-a>=.1);
    if(!gap)throw Error(tr('Acorta la selección para dejar espacio.','Shorten the selection to leave space.'));
    const [a,b]=gap;add(a,Math.min(a+10,b));
  });
  el('remove').onclick=()=>{if(parts.length>1){parts.splice(active,1);select(Math.min(active,parts.length-1));}};
  el('transition').onclick=()=>{transition=transition==='cut'?'fade':'cut';update();};
  function fill(raw=source.value,explicit={}){
    const detected=clipFromURL(raw),start=explicit.start??detected.start,end=explicit.end??detected.end;
    if(sourceSeen!==source.value){
      sourceSeen=source.value;generation++;clearInterval(tick);player?.destroy?.();player=null;duration=0;videoId='';
      el('player').replaceChildren();el('player').hidden=el('timeline').hidden=true;
    }
    parts=[{start:start??0,end:end??(duration||null)}];active=0;sequence=null;transition='cut';
    el('enabled').checked=start!=null||end!=null;setFields(parts[0]);update();
  }
  source.addEventListener('input',()=>{if(sourceSeen!==source.value)fill();});
  el('enabled').addEventListener('change',update);
  for(const name of ['start','end']){
    el(name).oninput=()=>{sequence=null;update();};
    el(name).onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(name==='start')el('end').focus();}};
    el(name).onblur=()=>{const t=draft()[name];if(t!=null&&!/^https?:/.test(el(name).value))el(name).value=formatClipTime(t);update();};
    el('mark-'+name).onclick=()=>{if(player?.getCurrentTime)edit({kind:name,to:player.getCurrentTime()});};
  }
  function refreshDuration(){
    const d=Number(player?.getDuration?.());
    if(!d||!Number.isFinite(d)||d===duration)return;
    duration=d;el('timeline').hidden=false;
    if(!el('end').value)el('end').value=formatClipTime(duration);
    update();
  }
  function play(){
    refreshDuration();
    const list=all();
    if(list.length>1)commit();
    sequence={list,index:0,seeking:true};
    player.loadVideoById({videoId,startSeconds:list[0].start??0});update();
  }
  function progress(){
    if(!box.isConnected){clearInterval(tick);player?.destroy?.();return;}
    if(box.closest('dialog:not([open])')||!el('enabled').checked){player?.pauseVideo?.();sequence=null;return;}
    refreshDuration();
    if(duration)el('cursor').style.left=Math.min(100,Math.max(0,player.getCurrentTime()/duration*100))+'%';
    if(!sequence)return;
    const p=sequence.list[sequence.index],time=player.getCurrentTime();
    if(p.end==null&&duration)p.end=duration;
    if(sequence.seeking&&time>p.end&&p.end!=null)return;
    sequence.seeking=false;
    if(p.end==null||time<p.end)return;
    const next=sequence.list[++sequence.index];
    if(!next){sequence=null;player.pauseVideo();return;}
    sequence.seeking=true;player.seekTo(next.start,true);player.playVideo?.();
  }
  el('preview').onclick=async()=>{
    try{
      const id=youtubeVideoId(source.value.trim()),gen=generation;
      if(!id)throw Error(tr('La vista previa es para YouTube. Puedes escribir las marcas.','Preview supports YouTube. Enter other markers manually.'));
      const YT=await youtubeAPI();if(gen!==generation)return;
      if(player&&videoId===id){play();return;}
      el('player').hidden=false;const host=document.createElement('div');el('player').replaceChildren(host);videoId=id;
      player=new YT.Player(host,{videoId:id,width:'100%',height:'100%',playerVars:{origin:location.origin,start:Math.floor(draft().start||0),playsinline:1,controls:1},events:{
        onReady:()=>{if(gen!==generation)return;attempt(play);clearInterval(tick);tick=setInterval(progress,90);},
        onError:()=>warn(Error(tr('Vista previa no disponible. Escribe las marcas.','Preview unavailable. Enter markers manually.')))
      }});
    }catch(error){warn(error);}
  };
  const full=el('fullscreen');
  function labelFull(){
    const expanded=document.fullscreenElement===box||box.classList.contains('trim-expanded');
    full.title=expanded?tr('Salir de pantalla completa','Exit fullscreen'):tr('Pantalla completa','Fullscreen');
    full.setAttribute('aria-label',full.title);full.textContent=expanded?'⤢':'⛶';
  }
  document.addEventListener('fullscreenchange',labelFull);
  box.addEventListener('keydown',e=>{if(e.key==='Escape'&&box.classList.contains('trim-expanded')){e.preventDefault();box.classList.remove('trim-expanded');labelFull();}});
  full.onclick=async()=>{
    if(document.fullscreenElement===box)return document.exitFullscreen();
    if(box.classList.contains('trim-expanded')){box.classList.remove('trim-expanded');labelFull();return;}
    if(!player)el('preview').click();
    try{await box.requestFullscreen();}catch{box.classList.add('trim-expanded');labelFull();}
  };
  fill(source.value,params?{start:parseClipTime(params.get('importStart')),end:parseClipTime(params.get('importEnd'))}:{});
  function openEditor(){el('enabled').checked=true;update();el('preview').click();}
  if(params?.get('importTrim')==='1')openEditor();
  return {read,fill,openEditor,element:box,setDisabled(value){locked=value;for(const input of box.querySelectorAll('input,button'))input.disabled=value;update();}};
}
