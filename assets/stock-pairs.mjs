import {orientation,other,formatTags,copyTitle,copyTags,counterpart,supported,isCopy} from './stock-pair-core.mjs';
import {readMediaDimensions} from './content-orientation.mjs';
import {waitsForSubtitles} from './importer-options.mjs';

// Always derive the frame from the media. A poster, title or translated label is not a measurement.
export async function makePair(it, ctx) {
  if(!supported(it,ctx.index()) || isCopy(it))return;
  const known=counterpart(it,ctx.index());
  if(known)return known;
  // Canvas exports the first frame of an animated raster. The batch converter keeps them all.
  if(/^image\/(gif|webp)/.test(it.mime||''))throw Error('animated-raster');
  const isVideo=it.type==='video';
  const engine=ctx.engine || await import('./capsula-alterna.mjs?v=20261222-pairs');
  const media=isVideo?await engine.sharedEngine():null;
  const size=isVideo?await engine.ffmpegQueue(()=>media.probe(it.url)):await (ctx.measure||readMediaDimensions)(it.url,'image');
  // A phone can store a landscape raster with a 90° display matrix. FFmpeg
  // autorotates the input, so its filter must use the displayed dimensions.
  const displayed=isVideo&&typeof document!=='undefined'&&document.createElement?
    await readMediaDimensions(it.url,'video'):null;
  const w=displayed?.width??size?.w??size?.width,h=displayed?.height??size?.h??size?.height;
  if(!(w>0 && h>0) || (isVideo && !(size.d>0)))throw Error('metadata');
  it._mediaWidth=w;it._mediaHeight=h;
  const key=other(orientation(it));
  if(!key)return;
  const target=engine.targetFor(w,h);
  const seen=counterpart(it,ctx.index());
  if(seen)return seen;
  const blob=isVideo?await engine.renderVideo(it,target,{...size,w,h},s=>{
    if(s.phase==='encoding')ctx.progress(Math.round((s.progress||0)*100));
  },media):await engine.renderImage(it,target);
  const original=ctx.index().byId.get(it.id);
  if(!original || original.url!==it.url)throw Error('source-changed');
  const existing=counterpart(original,ctx.index()) || await ctx.latest?.(original);
  if(existing)return existing;
  const title=copyTitle(original,key), dimensions={width:target.W,height:target.H};
  const extra={tags:copyTags(original,key),externalRef:it.id,dimensions,quality:it.quality||'good'};
  const publish=ctx.publish || (await import('../adaptaciones/stock-publish.mjs')).publishAdaptation;
  const r=await publish(blob,{title,originId:it.id,format:target.format,...dimensions,duration:size.d,type:it.type},extra);
  if(!r.ok||!r.id||r.id===it.id)throw Error(r.error||'publish');
  if(r.reused){
    const checked=await ctx.verify(r.id);
    if(checked?.externalRef!==it.id || orientation(checked)!==key)throw Error('unlinked');
    return checked;
  }
  return {...extra,id:r.id,num:r.num,title,type:it.type,motor:'adaptador',mime:blob.type,
    url:ctx.asset(r.id),createdAt:new Date().toISOString(),ancho:target.W,alto:target.H};
}

export function mountStockPairs({grid,index,render,refresh,insert,asset,verify,save,ready,enabled,english,latest}) {
  const text=(es,en)=>english?en:es;
  const expanded=new Set(),pending=new Map(),notes=new Map(),deferred=new Set();
  let tail=Promise.resolve();
  const control=it=>supported(it,index()) && (!isCopy(it)||counterpart(it,index()));
  function toggle(it){
    if(!control(it))return '';
    const open=expanded.has(it.id);
    const label=open?text('Ocultar adaptación','Hide adaptation'):text('Mostrar adaptación','Show adaptation');
    return '<button class="stock-pair-toggle" type="button" data-act="pair" aria-expanded="'+open+'" aria-controls="pair-'+it.id+'" aria-label="'+label+'" title="'+label+'">'+(open?'−':'+')+'</button>';
  }
  function row(it){
    if(!control(it) || !enabled() || !/^[\w-]+$/.test(it.id))return render(it,false);
    const open=expanded.has(it.id), alt=open && counterpart(it,index());
    const body=alt?render(alt,false):'<div role="status" class="stock-pair-status"><span></span><button type="button" data-act="pair-retry" hidden>'+text('Reintentar','Retry')+'</button></div>';
    const heading=alt?(isCopy(it)?'Original':text('Adaptación','Adaptation'))+' · '+
      (orientation(alt)==='portrait'?text('Vertical','Portrait'):text('Horizontal','Landscape')):'';
    return '<section class="stock-pair" data-master="'+it.id+'">'+render(it,true)+
      '<div class="stock-pair-child" id="pair-'+it.id+'"'+(open?'':' hidden')+'>'+
      (open?(heading?'<div class="stock-pair-heading">'+heading+'</div>':'')+body:'')+'</div></section>';
  }
  function paint(id){
    const status=grid.querySelector('#pair-'+CSS.escape(id)+' .stock-pair-status');
    if(!status)return;
    const note=notes.get(id);
    status.querySelector('span').textContent=note?.message||text('Comprobando formatos…','Checking formats…');
    status.querySelector('button').hidden=!note?.failed;
  }
  const inform=(id,message,failed=false)=>{notes.set(id,{message,failed});paint(id);};
  async function complete(it){
    const id=it.id;
    const known=counterpart(it,index());
    if(known||isCopy(it))return;
    if(waitsForSubtitles(it.tags)){
      inform(id,text('En espera de subtítulos','Waiting for subtitles'));return;
    }
    const progress=n=>inform(id,text('Generando adaptación','Rendering adaptation')+(n==null?'…':' · '+n+' %'));
    progress();
    const item=await makePair(it,{index,asset,verify,progress,latest});
    if(!item){refresh();return;}
    if(!index().byId.has(id))return;
    const updated=formatTags(it.tags,orientation(it));
    if(updated.length<=22 && [...updated].sort().join()!==[...(it.tags||[])].sort().join())await save(id,updated);
    if(!index().byId.has(item.id))insert(item);
    else refresh();
    notes.delete(id);
  }
  function request(it){
    if(!it?.id||!['video','image'].includes(it.type)||isCopy(it))return;
    if(!ready()){deferred.add(it.id);return;}
    if(!index().byId.has(it.id)||!supported(it,index())||counterpart(it,index()))return;
    if(pending.has(it.id))return pending.get(it.id);
    inform(it.id,text('Adaptación en cola','Adaptation queued'));
    const run=async()=>{
      try{
        const work=async()=>{
          const current=index().byId.get(it.id);
          if(!current||counterpart(current,index()))return;
          const existing=await latest(current);
          if(existing)insert(existing);
          else await complete(current);
        };
        if(navigator.locks)await navigator.locks.request('stock-format-'+it.id,work);
        else await work();
      }catch(error){
        console.warn('Stock pair',it.id,error.message);
        const batch=error.message==='animated-raster'||error.message==='source-too-big';
        inform(it.id,batch?text('Pendiente de conversión por lotes.','Waiting for batch conversion.'):text('No se pudo completar la adaptación.','Adaptation could not be completed.'),true);
      }finally{pending.delete(it.id);}
    };
    tail=tail.then(run,run);pending.set(it.id,tail);return tail;
  }
  function hydrate(){
    for(const id of expanded)paint(id);
    if(ready())for(const id of deferred){deferred.delete(id);request(index().byId.get(id));}
  }
  grid.addEventListener('click',event=>{
    const button=event.target.closest('[data-act="pair"],[data-act="pair-retry"]');
    if(!button)return;
    event.preventDefault();event.stopImmediatePropagation();
    const id=button.closest('.stock-pair')?.dataset.master;
    const it=index().byId.get(id);if(!it)return;
    if(button.dataset.act==='pair-retry'){request(it);return;}
    if(expanded.has(id))expanded.delete(id);
    else expanded.add(id);
    refresh();
    grid.querySelector('[data-master="'+CSS.escape(id)+'"] [data-act="pair"]')?.focus({preventScroll:true});
    if(expanded.has(id))request(it);
  },true);
  return {toggle,row,hydrate,request};
}
