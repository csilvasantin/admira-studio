/* global AdmiraImporter */
'use strict';

const ROOT_ID = 'admira-studio-importer-root';
const translateContent = (text, vars) => globalThis.AdmiraI18n?.t?.(text, vars)
  ?? text.replace(/\{(\w+)\}/g, (match, key) => vars?.[key] ?? match);

// Never move, pause, unmute or seek the page player. Sample only the active video.
function matchingPlayer(id) {
  if (!id || AdmiraImporter.videoId(location.href) !== id || document.hidden) return null;
  const shorts = location.pathname.startsWith('/shorts/');
  const player = document.querySelector(shorts ? 'ytd-reel-video-renderer[is-active]' : 'ytd-watch-flexy[video-id]');
  const owner = player?.getAttribute('video-id') || player?.getAttribute('videoid');
  const linked = shorts && player?.querySelector('a[href^="/shorts/"]')?.href;
  if (owner ? owner !== id : linked && AdmiraImporter.videoId(linked) !== id) return null;
  if (shorts && !player) return null;
  const video = (player || document).querySelector('video.html5-main-video') || player?.querySelector('video');
  if (!video || video.closest('.ad-showing, .ad-interrupting') || !video.videoWidth || video.readyState < 2) return null;
  return video;
}

function readCaptions(video) {
  if (!video) return '';
  const player = video.closest('.html5-video-player') || video.parentElement;
  const visible = Array.from(player?.querySelectorAll('.ytp-caption-segment') || [], el => el.textContent);
  for (const track of Array.from(video.textTracks || [])) {
    if (track.mode === 'showing') for (const cue of Array.from(track.activeCues || [])) visible.push(cue.text);
  }
  return [...new Set(visible)].join(' ').trim().slice(0,400);
}

async function samplePlayingVideo(id, images) {
  const video = matchingPlayer(id);
  if (!video) return null;
  const frames = [], lines = new Set();
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 512 / Math.max(video.videoWidth,video.videoHeight));
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  for (let i=0; i<3; i++) {
    if (i) await new Promise(resolve => setTimeout(resolve,1150));
    if (matchingPlayer(id) !== video) return null;
    lines.add(readCaptions(video));
    if (images) {
      try {
        canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
        const jpeg = canvas.toDataURL('image/jpeg',.78);
        if (jpeg.length < 240000 && !frames.includes(jpeg)) frames.push(jpeg);
      } catch { images = false; } // CORS or protected playback. Keep the text evidence.
    }
    if (video.paused || video.ended) break;
  }
  return {id, frames, captions:[...lines].join(' ').trim().slice(0,1000)};
}

function pageContext() {
  const url = AdmiraImporter.canonicalUrl(location.href);
  const meta = selector => document.querySelector(selector)?.content || '';
  const metaUrl = AdmiraImporter.canonicalUrl(meta('meta[property="og:url"]'));
  const id = AdmiraImporter.videoId(url);
  const matchingMetadata = !!id && (metaUrl ? metaUrl === url : meta('meta[itemprop="videoId"]') === id);
  const short = location.pathname.startsWith('/shorts/');
  const player = short ? document.querySelector('ytd-reel-video-renderer[is-active]')
    : document.querySelector('ytd-watch-flexy[video-id]');
  const playerId = player?.getAttribute('video-id') || player?.getAttribute('videoid');
  const playerMatches = !!id && playerId === id;
  const title = String((matchingMetadata && meta('meta[property="og:title"]')) || '').trim().slice(0, 180);
  const channel = playerMatches ? String(player.querySelector(short ? '#channel-name a' : '#owner #channel-name a')?.textContent || '').trim().slice(0, 100) : '';
  const video = (!short || player) && (!playerId || playerId === id)
    ? (player || document).querySelector(short ? 'video' : 'video.html5-main-video') : null;
  const original = video && !video.closest('.ad-showing') ? video : null;
  return { url, title, channel, short, captions: readCaptions(matchingPlayer(id)), duration: Number.isFinite(original?.duration) ? original.duration : null, width: original?.videoWidth, height: original?.videoHeight, thumbnail: AdmiraImporter.thumbnailUrl(url),
    keywords: matchingMetadata ? meta('meta[name="keywords"]').slice(0, 800) : '',
    description: matchingMetadata ? meta('meta[property="og:description"]').slice(0, 600) : '' };
}

function setButtonState(label, state) {
  const button = document.querySelector(`#${ROOT_ID} button`);
  if (!button) return;
  button.dataset.state = state || '';
  button.dataset.message = label;
  const copy = button.querySelector('.asi-copy');
  if (copy) copy.textContent = translateContent(label);
}

function updateButtonLanguage() {
  const button = document.querySelector(`#${ROOT_ID} button`);
  if (!button) return;
  button.title = translateContent('Enviar este vídeo directamente al Stock de Admira Studio');
  button.setAttribute('aria-label', translateContent('Importar este vídeo en Admira Studio'));
  const copy = button.querySelector('.asi-copy');
  if (copy) copy.textContent = translateContent(button.dataset.message || 'IMPORTAR EN ADMIRA');
}

function mountButton() {
  const context = pageContext();
  const current = document.getElementById(ROOT_ID);
  if (!context.url) {
    current?.remove();
    return;
  }
  if (current) return;

  const root = document.createElement('div');
  root.id = ROOT_ID;
  const button = document.createElement('button');
  button.type = 'button';
  button.title = translateContent('Enviar este vídeo directamente al Stock de Admira Studio');
  button.setAttribute('aria-label', translateContent('Importar este vídeo en Admira Studio'));
  button.dataset.message = 'IMPORTAR EN ADMIRA';

  const mark = document.createElement('span');
  mark.className = 'asi-mark';
  mark.textContent = 'A';
  mark.setAttribute('aria-hidden', 'true');
  const copy = document.createElement('span');
  copy.className = 'asi-copy';
  copy.textContent = translateContent('IMPORTAR EN ADMIRA');
  const arrow = document.createElement('span');
  arrow.className = 'asi-arrow';
  arrow.textContent = '↗';
  arrow.setAttribute('aria-hidden', 'true');
  button.append(mark, copy, arrow);

  button.addEventListener('click', async () => {
    setButtonState('ABRIENDO IMPORTER…', 'busy');
    try {
      const response = await chrome.runtime.sendMessage({ type: 'OPEN_PANEL', context: pageContext() });
      if (!response || !response.ok) throw new Error(response && response.error || translateContent('No se pudo abrir el panel'));
      setButtonState('LISTO PARA IMPORTAR', 'ok');
    } catch {
      setButtonState('ABRE LA EXTENSIÓN', 'error');
    }
    setTimeout(() => setButtonState('IMPORTAR EN ADMIRA', ''), 2200);
  });
  root.appendChild(button);
  document.documentElement.appendChild(root);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'ADMIRA_SAMPLE_VIDEO' && _sender.url === chrome.runtime.getURL('sidepanel.html')) {
    samplePlayingVideo(message.id, message.images === true).then(sendResponse, () => sendResponse(null));
    return true;
  }
  if (message && message.type === 'GET_CONTEXT') {
    sendResponse(pageContext());
    return false;
  }
  if (message && message.type === 'IMPORT_STARTED') {
    setButtonState('ENVIADO A ADMIRA ✓', 'ok');
    setTimeout(() => setButtonState('IMPORTAR EN ADMIRA', ''), 2600);
  }
  return false;
});

let scheduled = 0;
function scheduleMount() {
  clearTimeout(scheduled);
  scheduled = setTimeout(mountButton, 180);
}

function notifyContextChange() {
  chrome.runtime.sendMessage({ type: 'VIDEO_CONTEXT_CHANGED' }).catch(() => {});
}
document.addEventListener('yt-navigate-finish', () => {
  scheduleMount();
  notifyContextChange();
}, true);
document.addEventListener('loadedmetadata', event => {
  if (event.target instanceof HTMLVideoElement) notifyContextChange();
}, true);
window.addEventListener('popstate', scheduleMount);
new MutationObserver(scheduleMount).observe(document.documentElement, { childList: true, subtree: true });
scheduleMount();
Promise.resolve(globalThis.AdmiraI18n?.ready).then(updateButtonLanguage).catch(() => {});
globalThis.AdmiraI18n?.subscribe?.(updateButtonLanguage);
