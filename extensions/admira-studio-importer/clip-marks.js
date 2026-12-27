'use strict';

// Shared by the first-party preview and the YouTube content script. No media access.
(() => {
  if (globalThis.AdmiraClipMarks) return;
  const origins = new Set(['https://admira.studio', 'https://www.admira.studio']);
  function selection(value) {
    if (!value || typeof value !== 'object' || !/^[\w-]{11}$/.test(value.videoId || '')) return null;
    const time = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 604800 ? n : null;
    const others=Array.isArray(value.others)?value.others.slice(0,31).filter(p=>time(p?.start)!=null&&time(p?.end)>p.start).map(({start,end})=>({start,end})):[];
    return {videoId:value.videoId,...(others.length?{others}:{}), enabled:value.enabled === true, start:time(value.start), end:time(value.end)};
  }
  function clock(n) {
    const ms = Math.round(n * 1000), seconds = Math.floor(ms / 1000);
    const min=seconds>=3600?Math.floor(seconds/3600)+':'+String(Math.floor(seconds/60)%60).padStart(2,'0'):Math.floor(seconds/60);
    return `${min}:${String(seconds % 60).padStart(2, '0')}${ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0').replace(/0+$/, '') : ''}`;
  }
  function edit(value) {
    if (!value || !['start','end','add'].includes(value.kind) ||
      ![value.from,value.to].every(t=>Number.isFinite(t)&&t>=0&&t<=604800)) return null;
    return {kind:value.kind,from:value.from,to:value.to};
  }
  function mount(track, {en=false,onEdit=null}={}) {
    const doc = track.ownerDocument;
    if (!doc.getElementById('admira-clip-marks-css')) {
      const style = doc.createElement('style'); style.id = 'admira-clip-marks-css';
      style.textContent = `.admira-clip-marks{position:absolute;inset:0;pointer-events:none;z-index:40;overflow:visible;font:700 11px/1.2 Arial,sans-serif}.admira-clip-marks[hidden],.admira-clip-marks [hidden]{display:none!important}.admira-clip-band{position:absolute;top:-2px;bottom:-2px;background:#00e87999;box-shadow:0 0 0 1px #baffd1}.admira-clip-point{position:absolute;top:-8px;bottom:-6px;width:3px;background:#00ff86;box-shadow:0 0 0 1px #001c10}.admira-clip-point[data-point="end"]{background:#ffcf53}.admira-clip-label{position:absolute;bottom:calc(100% + 5px);left:0;transform:translateX(-10%);white-space:nowrap;color:#001a0c;background:#00ff86;border:1px solid #001c10;border-radius:3px;padding:2px 4px;box-shadow:0 1px 5px #000b}.admira-clip-point[data-point="end"] .admira-clip-label{background:#ffcf53;transform:translateX(-90%)}.admira-clip-marks[data-close="true"] .admira-clip-point[data-point="end"] .admira-clip-label{bottom:calc(100% + 26px)}
.admira-clip-marks .admira-clip-range{position:absolute;height:10px;top:50%;transform:translateY(-50%);background:#47b5a9;outline:1px solid #adf9e2}
.admira-clip-marks .admira-clip-ghost{position:absolute;top:-5px;bottom:-5px;background:#a0ffdd99;outline:1px dashed white}
.admira-clip-marks [role="slider"]{pointer-events:auto;cursor:ew-resize;touch-action:none;border-radius:3px;width:7px;transform:translateX(-50%)}
.admira-clip-marks [role="slider"]:before{content:"";position:absolute;inset:-6px}
.admira-clip-marks [role="slider"]:focus-visible{outline:2px solid white;outline-offset:2px}
.admira-clip-marks .admira-clip-label{pointer-events:none;box-sizing:border-box;font:700 11px/1.2 Arial,sans-serif}
.admira-clip-marks[data-close="true"] [role="slider"][data-point="end"]{top:-13px;bottom:2px}
.admira-clip-marks[data-close="true"] [role="slider"][data-point="start"]{top:2px;bottom:-13px}`;
      doc.head.append(style);
    }
    const root = doc.createElement('div'); root.className = 'admira-clip-marks'; root.hidden = true;
    root.setAttribute('role', onEdit?'group':'img');
    const others=doc.createElement('span'), ghost=doc.createElement('span');
    ghost.className='admira-clip-ghost';ghost.hidden=true;root.append(others,ghost);
    let shown='',span=0,drag=null;
    const time=e=>{
      const r=track.getBoundingClientRect();
      return Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width)))*span*1000)/1000;
    };
    const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};
    function pointer(e){
      if(!onEdit||!span||root.hidden||e.isPrimary===false)return;
      if(e.type==='pointerdown'){
        const kind=e.altKey?'add':e.target.closest?.('.admira-clip-point')?.dataset.point;
        if(!kind||e.button!==0)return;
        drag={id:e.pointerId,kind,from:time(e)};
        track.setPointerCapture(e.pointerId);
      }
      if(!drag||drag.id!==e.pointerId)return;
      stop(e);
      const {kind,from}=drag,to=time(e),done=e.type==='pointerup'||e.type==='pointercancel';
      if(done){drag=null;ghost.hidden=true;}
      if(e.type==='pointercancel')return;
      if(kind==='add'&&!done){
        ghost.hidden=false;ghost.style.left=Math.min(from,to)/span*100+'%';ghost.style.width=Math.abs(from-to)/span*100+'%';
      }else if(e.type!=='pointerdown')onEdit({kind,from,to});
    }
    const events=['pointerdown','pointermove','pointerup','pointercancel'];
    if(onEdit)for(const name of events)track.addEventListener(name,pointer,true);
    const band = doc.createElement('span'); band.className = 'admira-clip-band'; root.append(band);
    const points = {};
    for (const name of ['start', 'end']) {
      const point = doc.createElement('span'); point.className = 'admira-clip-point'; point.dataset.point = name;
      const label = doc.createElement('span'); label.className = 'admira-clip-label'; point.append(label); root.append(point);
      points[name] = {point, label};
      if(onEdit){
        point.tabIndex=0;point.setAttribute('role','slider');point.setAttribute('aria-valuemin','0');
        point.setAttribute('aria-label',name==='start'?(en?'In point':'Entrada'):(en?'Out point':'Salida'));
        point.addEventListener('keydown',e=>{
          const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:1,ArrowDown:-1}[e.key];if(!delta)return;
          stop(e);const from=Number(point.getAttribute('aria-valuenow'));
          onEdit({kind:name,from,to:Math.max(0,Math.min(span,from+delta*(e.shiftKey?1:0.1)))});
        });
      }
    }
    const originalPosition = track.style.position;
    const positioned = doc.defaultView.getComputedStyle(track).position === 'static';
    if (positioned) track.style.position = 'relative';
    track.append(root);
    return {
      element:root,
      update(value, duration) {
        const state = selection(value), valid = state?.enabled && Number.isFinite(duration) && duration > 0;
        root.hidden = !valid;
        span=valid?duration:0;
        if(!valid){drag=null;ghost.hidden=true;return;}
        const key=JSON.stringify([duration,state.others]);
        if(shown!==key){
          shown=key;others.replaceChildren();
          for(const p of state.others||[]){
            if(p.end>span+.05)continue;
            const prev=doc.createElement('span');prev.className='admira-clip-range';
            prev.style.left=p.start/span*100+'%';prev.style.width=(p.end-p.start)/span*100+'%';others.append(prev);
          }
        }
        let visible = 0;
        for (const name of ['start', 'end']) {
          const n = state[name], {point, label} = points[name];
          point.hidden = n === null || n > duration + 0.05;
          if (point.hidden) continue;
          visible++;
          if(onEdit){point.setAttribute('aria-valuemax',duration);point.setAttribute('aria-valuenow',n);point.setAttribute('aria-valuetext',clock(n));}
          const width=track.getBoundingClientRect().width,x=n/duration*width;
          label.style.transform='translateX('+Math.min(0,Math.max(-100,(width/2-x)*100/Math.max(1,width)*2-50))+'%)';
          point.style.left = `${Math.min(100, n / duration * 100)}%`;
          const text = `${name === 'start' ? (en ? 'IN' : 'ENTRADA') : (en ? 'OUT' : 'SALIDA')} ${clock(n)}`;
          if (label.textContent !== text) label.textContent = text;
        }
        root.hidden = !visible;
        const range = visible === 2 && state.end > state.start;
        band.hidden = !range;
        if (range) {
          band.style.left = `${state.start / duration * 100}%`;
          band.style.width = `${Math.min(100, (state.end - state.start) / duration * 100)}%`;
        }
        root.dataset.close = String(visible === 2 && (state.end - state.start) / duration * track.getBoundingClientRect().width < 155);
        root.setAttribute('aria-label', [points.start, points.end].filter(x => !x.point.hidden).map(x => x.label.textContent).join(' → '));
      },
      destroy() { for(const name of events)track.removeEventListener(name,pointer,true); root.remove(); if (positioned && track.style.position === 'relative') track.style.position = originalPosition; }
    };
  }
  globalThis.AdmiraClipMarks = {selection, edit, mount, origins};
})();
