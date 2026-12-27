'use strict';

(() => {
  const api = globalThis.AdmiraClipMarks;
  if (!api || globalThis.__admiraClipPainter) return;
  globalThis.__admiraClipPainter = true;
  const embedded = window.parent !== window;
  let state = null, layer = null, track = null, queued = false;
  const videoId = () => {
    const url = new URL(location.href);
    return url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts)\/([\w-]{11})/)?.[1] || '';
  };
  function onEdit(edit) {
    if(!state?.enabled||state.videoId!==videoId())return;
    const data={type:'ADMIRA_CLIP_EDIT',videoId:state.videoId,edit};
    if(embedded){
      const origin=location.ancestorOrigins?.[0];
      if(api.origins.has(origin))parent.postMessage({...data,source:'admira-studio-trim'},origin);
    }else chrome.runtime.sendMessage(data).catch(()=>{});
  }
  function render() {
    queued = false;
    const player = document.querySelector('.html5-video-player');
    const next = player?.querySelector('.ytp-progress-bar');
    if (track !== next || !layer?.element.isConnected) {
      layer?.destroy(); track = next; layer = next ? api.mount(next, {onEdit,en:document.documentElement.lang?.startsWith('en')}) : null;
    }
    const video = player?.querySelector('video');
    const visible = state?.videoId === videoId() && !player?.classList.contains('ad-showing');
    layer?.update(visible ? state : null, Number(video?.duration));
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(render); } }
  function accept(value) { state = api.selection(value); schedule(); }
  if (embedded) {
    window.addEventListener('message', event => {
      if (event.source !== window.parent || !api.origins.has(event.origin) || event.data?.source !== 'admira-studio-trim' || event.data.type !== 'ADMIRA_CLIP_SELECTION') return;
      accept(event.data.selection);
    });
    const parentOrigin = location.ancestorOrigins?.[0] || (() => { try { return new URL(document.referrer).origin; } catch { return ''; } })();
    if (api.origins.has(parentOrigin)) parent.postMessage({source:'admira-studio-trim',type:'ADMIRA_CLIP_READY'}, parentOrigin);
  } else {
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (sender.id === chrome.runtime.id && message?.type === 'ADMIRA_CLIP_SELECTION') accept(message.selection);
      return false;
    });
  }
  document.addEventListener('yt-navigate-finish', () => { if (state?.videoId !== videoId()) state = null; schedule(); }, true);
  document.addEventListener('loadedmetadata', schedule, true);
  document.addEventListener('durationchange', schedule, true);
  document.addEventListener('fullscreenchange', schedule);
  window.addEventListener('resize', schedule);
  new MutationObserver(schedule).observe(document.documentElement, {childList:true,subtree:true,attributes:true,attributeFilter:['class']});
  schedule();
})();
