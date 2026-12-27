// Read-only projection of the current client's Stock catalogue. Never write into a
// capsule, its delivery script, the paired video or Stock's local index cache.
const text = s => typeof s === 'string' ? s.trim() : '';
const key = s => text(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ');
const escape = s => text(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isCapsule = it => ['capsula','guion'].includes(it.type);
const isCunao = it => /^musicologo-cunao:/i.test(it.externalRef||'') ||
  /^\s*\{[^{}]{0,1500}"origen"\s*:\s*"musicologo-cunao"/.test(it.comment||'');

function script(it){
  if (!isCunao(it) || text(it.comment).length>48000) return;
  try {
    const data=JSON.parse(it.comment);
    if(data?.origen==='musicologo-cunao' && Array.isArray(data.escenas))return data;
  }catch{ /* The comment of a rendered video is usually just a JSON prefix. */ }
}

function imageUrl(value){
  try{
    const url=new URL(value);
    if(url.protocol==='https:' && !url.username && !url.password)return url.href;
  }catch{}
  return '';
}
function artwork(it){
  if(!it)return '';
  return imageUrl(it.poster)||imageUrl(it.thumbnail)||(it.type==='image'?imageUrl(it.url):'');
}
function videoUrl(it){
  if(it?.type!=='video')return '';
  const src=text(it.url);
  const match=/^https:\/\/stock\.admira\.store\/stock\/([\w-]+)\/asset\.(?:mp4|webm|mov)(?:\?v=\d+)?$/.exec(src);
  return match && match[1]===it.id ? src : '';
}
function topic(s){
  if(/por red|servidor|network/.test(s)) return 'network';
  if(/rama principal|git (?:push|merge)/.test(s)) return 'branch';
  if(/suite de tests|prueba real|test unitario/.test(s)) return 'tests';
  if(/cache|recarga/.test(s)) return 'cache';
  if(/que falla|error de/.test(s)) return 'error';
  if(/vinilo|capsula sonora|musicologo|cunao|musica/.test(s)) return 'music';
  if(/blinkist|lectura|libro/.test(s)) return 'book';
  if(/bandera.*jap/.test(s)) return 'japan';
  if(/creatividad|azul/.test(s)) return 'art';
  if(/negocio|tienda|comprar/.test(s)) return 'store';
  return 'tech';
}

// Only complete, meaningful titles. A clip from another edition or artist
// must not win merely because it was created close to the capsule.
function titleKey(title){
  return key(title).replace(/ · (presentacion|video)(?= · |$)/g,'')
    .replace(/ · capsula sonora$| - imported via .*$| \(official (?:4k )?(?:music )?video\)$/,'')
    .replace(/\s+[·–—-]\s+/g,' · ');
}
const scriptKey=v=>key(v.comment).replace(/ · version (?:horizontal|vertical)\b.*$/,'');
function match(it,candidates){
  if(isCunao(it)){
    const linked=candidates.filter(v=>{
      const prefix=text(v.comment).replace(/(?:…|\.{1,3})$/,'');
      return prefix.length>=32 && text(it.comment).startsWith(prefix);
    });
    return linked.length===1 ? linked[0] : null;
  }
  if(candidates.length===1)return candidates[0];
  const exact=candidates.filter(v=>key(v.title)===key(it.title));
  if(exact.length===1)return exact[0];
  const sameText=candidates.filter(v=>key(v.comment).length>32 && key(it.comment).startsWith(key(v.comment).slice(0,100)));
  if(sameText.length===1)return sameText[0];
  // Two aspect ratios of the same script can share a cover.
  if(exact.length && scriptKey(exact[0]).length>=32 && exact.every(v=>scriptKey(v)===scriptKey(exact[0])))
    return exact.find(v=>artwork(v) && /horizontal/i.test(v.comment))||exact.find(v=>artwork(v))||exact[0];
}
// Winamp can supply a song without its video ID. Reuse an existing cover only
// if both artist and title match an unambiguous original in this catalogue.
function trackKey(artist,song){
  const words=s=>key(s).replace(/&/g,' and ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const a=words(artist),t=words(song);
  return a && t ? a+'|'+t : '';
}
function addArtwork(tracks,item){
  if(isCunao(item))return;
  const title=titleKey(item.title);
  const fields=title.split(' · ');
  if(fields.length!==2)return;
  const id=trackKey(...fields);
  if(!id)return;
  const image=artwork(item);
  if(!image)return;
  if(!tracks.has(id))tracks.set(id,image);
  else if(tracks.get(id)!==image)tracks.set(id,'');
}
function sourceId(data){
  if(typeof data?.videoId==='string' && /^[A-Za-z0-9_-]{11}$/.test(data.videoId))return data.videoId;
  if(!data?.clip)return;
  try{
    const clip=new URL(data.clip);
    if(clip.protocol!=='https:')return;
    const id=clip.hostname==='youtu.be'?clip.pathname.slice(1):
      /^(?:www\.|m\.)?youtube\.com$/.test(clip.hostname)&&clip.pathname==='/watch'?clip.searchParams.get('v'):'';
    if(id && /^[A-Za-z0-9_-]{11}$/.test(id))return id;
  }catch{}
}
// The first Cuñao scripts made from Winamp had no videoId. Their generated
// backing clips show turntables, not the artists. These are thumbnail references
// only, keyed by the exact track, independent of the order and numbers in Stock.
const trackPosters=new Map([
  ['commuter-young-hearts','ziL-jORBF_M'],
  ['bill-medley-and-jennifer-warnes-i-ve-had-the-time-of-my-life','4BQLE_RrTSU'],
  ['peter-gabriel-in-your-eyes','kU8OJAOMbPg'],
  ['republica-ready-to-go','1r1zpowRHfo'],
  ['brandon-heath-no-turning-back','P_TGh9-iabM'],
  ['spandau-ballet-true','AR8D2yqgQ1U'],
  ['huey-lewis-and-the-news-the-power-of-love','wBl2QGAIx1s'],
  ['simple-minds-don-t-you-forget-about-me','CdqoNKCCt7A'],
  ['michael-sembello-maniac','eo-N4HrKE6A'],
  ['michael-jackson-billie-jean','Zi_XLOBDo_Y']
]);
function legacyId(it){
  const slug=/^musicologo-cunao:([a-z0-9-]+):/.exec(it.externalRef||'')?.[1];
  if(slug)return trackPosters.get(slug);
  if(/^capsula-sonora:/.test(it.externalRef||'')){
    return trackPosters.get(titleKey(it.title).replace(/[^a-z0-9]+/g,'-'));
  }
}
function describe(it,source,tracks){
  const data=script(it);
  const title=text(data?.cancion)||text(it.title).replace(/^¿?sabías que[.…? ]*·\s*/i,'');
  const facts=data?.escenas.map(scene=>text(scene?.texto)).filter(Boolean)||[];
  const summary=facts[0]||text(data?.resumenVoz)||(isCunao(it)?'':text(it.comment));
  const body=facts.length ? facts.join('\n\n') : summary;
  const videoPoster=id=>id ? 'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg' : '';
  const musicImage=videoPoster(sourceId(data)) ||
    (data && tracks?.get(trackKey(data.artista,data.titulo))) || videoPoster(legacyId(it));
  return {title,summary,body,artist:text(data?.artista),song:text(data?.titulo),isMusic:isCunao(it),
    theme:isCunao(it)?'music':topic(key([it.motor,title,...(Array.isArray(it.tags)?it.tags:[])].join(' '))),
    image:artwork(it)||musicImage||artwork(source), frame:videoUrl(source)};
}
export function capsuleIndex(visible){
  const byTitle=new Map(), tracks=new Map(), caps=[], index=new Map();
  for(const item of visible){
    if(!item||item.oculto||item.deleted||item.private||item.visibility==='private')continue;
    if(isCapsule(item)){caps.push(item);continue;}
    if(['video','audio','music'].includes(item.type) && (item.poster || item.thumbnail))addArtwork(tracks,item);
    if(!['video','image'].includes(item.type))continue;
    if(isCunao(item))index.set(item.id,describe(item));
    const k=titleKey(item.title);
    if(k.length<12)continue;
    if(!byTitle.has(k))byTitle.set(k,[]);
    byTitle.get(k).push(item);
  }
  for(const item of caps){
    const source=match(item,byTitle.get(titleKey(item.title))||[]);
    const view=describe(item,source,tracks);
    index.set(item.id,view);
    if(source && view.isMusic)index.set(source.id,view);
  }
  return index;
}

const drawings={
  music:'<circle cx="117" cy="61" r="52" fill="#12152a"/><circle cx="117" cy="61" r="43"/><circle cx="117" cy="61" r="35"/><circle cx="117" cy="61" r="20" fill="#ff9056"/><path d="M177 12v18l-22 35h-9"/>',
  book:'<path d="M28 34q33-11 71 5 35-17 73-5v70q-38-11-73 3-37-15-71-3z" fill="#fff3cd"/><path d="M99 39v67M41 47l43 5m-43 7 43 5m31-11 43-6m-43 18 43-6" stroke="#226172"/>',
  japan:'<path fill="#fff" d="M22 18h156v90H22z"/><circle cx="100" cy="63" r="28" fill="#cb1938" stroke="none"/>',
  art:'<circle cx="72" cy="53" r="42" fill="#538bff"/><circle cx="128" cy="53" r="42" fill="#4dd8fa"/><path d="M100 8L151 97H49Z" fill="#fff" opacity=".5"/>',
  store:'<path d="M51 36h98l8 69H43z" fill="#44ba92"/><path d="M79 45V31a21 21 0 0 1 42 0v14"/>',
  network:'<path d="M56 36h88l-44 50Z" stroke-width="4"/><g fill="#093240"><circle cx="56" cy="36" r="18"/><circle cx="144" cy="36" r="18"/><circle cx="100" cy="86" r="18"/></g><path d="M48 36h16m72 0h16M92 86h16" stroke="#77ffcb" stroke-width="5"/>',
  branch:'<path d="M71 20v82m0-16c0-37 59-10 59-54" stroke-width="6"/><g fill="#58d5aa"><circle cx="71" cy="20" r="10"/><circle cx="71" cy="86" r="10"/><circle cx="130" cy="30" r="10"/></g>',
  tests:'<rect x="50" y="12" width="100" height="96" rx="8" fill="#19263c"/><path d="M65 34l6 6 13-16m-19 31 6 6 13-16" stroke="#40fbc0" stroke-width="4"/><path d="M95 34h39m-39 21h39m-39 21h39"/><path d="M67 70l13 13m0-13L67 83" stroke="#ff6d54" stroke-width="4"/>',
  cache:'<path d="M139 46a40 40 0 1 0-5 36m-20-36h25V21" stroke="#98ffd2" stroke-width="7"/><path d="M100 28v30l18 11" stroke-width="4"/>',
  error:'<path d="M100 10l55 90H45Z" fill="#ffb02e" stroke-linejoin="round" stroke-width="5"/><path d="M100 42v22m0 8v8" stroke="#141833" stroke-width="9"/>',
  tech:'<rect x="37" y="12" width="126" height="90" rx="8" fill="#082d35"/><path d="M37 28h126M60 42l18 13-18 13m26 0h25" stroke-width="5"/>'
};
function illustration(view){
  const hue=Array.from(view.title).reduce((a,c)=>(a*31+c.codePointAt(0))%360,180);
  return `<svg aria-hidden="true" viewBox="0 0 200 125" preserveAspectRatio="xMidYMid slice" style="background:hsl(${hue},52%,31%)" stroke="#fff" fill="none" stroke-width="2">${drawings[view.theme]}</svg>`;
}

export function capsuleCover(item,index,expanded=false){
  const view=index.get(item.id)||describe(item);
  const {image,frame,artist,song,title,body}=view;
  const cover=`<div class="capsule-cover" data-ui-content>
    ${illustration(view)}
    ${image||frame?`<img class="capsule-picture" loading="lazy" decoding="async" alt="" referrerpolicy="no-referrer"${image?' src="'+escape(image)+'"':''}${frame?' data-still="'+escape(frame)+'"':''}>`:''}
    <div class="capsule-caption">${artist?'<span>'+escape(artist)+'</span>':''}<strong>${escape(song||title)}</strong></div>
  </div>`;
  if(!expanded)return cover;
  return `<section class="capsule-reader" data-ui-content tabindex="0">${cover}${body?'<div class="capsule-story">'+escape(body)+'</div>':''}</section>`;
}

// Take just one still of the related, visible Stock video. Keep the decoded
// image in memory, never autoplay, stream to another service or alter the asset.
const stills=new Map();
function readStill(url){
  if(stills.has(url))return stills.get(url);
  const job=new Promise(resolve=>{
    const v=document.createElement('video');
    const timer=setTimeout(()=>finish(''),12000);
    function finish(value){
      clearTimeout(timer);
      v.onloadedmetadata=v.onseeked=v.onerror=null;
      v.removeAttribute('src');v.load();
      if(!value)stills.delete(url);
      resolve(value);
    }
    v.preload='metadata';v.playsInline=true;v.muted=true;
    v.crossOrigin='anonymous';
    v.onloadedmetadata=()=>{v.currentTime=Math.min(1.2,v.duration*.2)||0;};
    v.onerror=()=>finish('');
    v.onseeked=()=>{
      try{
        const canvas=document.createElement('canvas');
        const ratio=Math.min(1,800/Math.max(v.videoWidth,v.videoHeight));
        canvas.width=v.videoWidth*ratio;canvas.height=v.videoHeight*ratio;
        if(!canvas.width||!canvas.height)return finish('');
        canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height);
        finish(canvas.toDataURL('image/jpeg',.84));
      }catch{finish('');}
    };
    v.src=url;
  });
  if(stills.size>=32)stills.delete(stills.keys().next().value);
  stills.set(url,job);
  return job;
}
const pending=[];
const watched=new Set();
let active=0,observer;
function drain(){
  while(active<2 && pending.length){
    const img=pending.shift();
    if(!img.isConnected)continue;
    active++;
    readStill(img.dataset.still).then(src=>{
      if(src && img.isConnected)img.src=src;
    }).finally(()=>{active--;drain();});
  }
}
function queue(img){
  if(img.dataset.queued)return;
  img.dataset.queued='1';
  pending.push(img);
  drain();
}
export function bindCovers(container){
  for(const img of watched)if(!img.isConnected){
    observer.unobserve(img);
    watched.delete(img);
  }
  if(!observer && 'IntersectionObserver' in window){
    observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        watched.delete(entry.target);
        observer.unobserve(entry.target);
        queue(entry.target);
      }
    },{rootMargin:'120px'});
  }
  for(const img of container.querySelectorAll('.capsule-picture:not([data-bound])')){
    img.dataset.bound='1';
    const ready=()=>{
      // A removed clip can return a tiny, generic tile instead of an HTTP error.
      if(img.src.startsWith('https://i.ytimg.com/') && img.naturalWidth<=120)return missing();
      img.classList.add('loaded');
    };
    const missing=()=>{
      img.classList.remove('loaded');
      if(!img.isConnected || !img.dataset.still || img.dataset.queued)return;
      if(observer){watched.add(img);observer.observe(img);}else queue(img);
    };
    img.onload=ready;
    img.onerror=missing;
    if(!img.hasAttribute('src') || img.complete && !img.naturalWidth)missing();
    else if(img.complete)ready();
  }
}
