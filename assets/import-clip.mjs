// Canonical wire format, shared with Tube and Stock. Single clips retain their old identity.
function pointPair(value) {
  if (!value || Array.isArray(value) || typeof value.start !== 'number' || typeof value.end !== 'number'
      || 'segments' in value || 'transition' in value) throw Error('invalid-clip');
  const start = Math.round(value.start * 1000) / 1000, end = Math.round(value.end * 1000) / 1000;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > 604800) throw Error('invalid-clip');
  return {start, end};
}
export function normalizeClip(value) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw Error('invalid-clip');
  if (!('segments' in value)) return pointPair(value);
  const {segments,transition}=value;
  if ('start' in value || 'end' in value || !Array.isArray(segments) || segments.length<2 || segments.length>32
    || !['cut','fade'].includes(transition)) throw Error('invalid-clip');
  const parts=Array.from(segments,pointPair);
  if(parts.some((p,i)=>p.end-p.start<0.09999 || i>0 && parts[i-1].end>p.start)) throw Error('invalid-clip');
  return {segments:parts,transition};
}
export function clipPlan(value) {
  const clip=normalizeClip(value);
  const parts=clip.segments || [clip];
  let duration=0;
  const spans=parts.map(({start,end},i)=>{
    const fade=i && clip.transition==='fade' ? Math.floor(1000*Math.min(0.5,(end-start)/2,(parts[i-1].end-parts[i-1].start)/2))/1000 : 0;
    const offset=Math.round((duration-fade)*1000)/1000;
    duration=Math.round((offset+end-start)*1000)/1000;
    return {start,end,fade,offset};
  });
  return {spans,duration};
}
export function sameClip(a, b) {
  try { return JSON.stringify(normalizeClip(a)) === JSON.stringify(normalizeClip(b)); } catch { return false; }
}
export function parseClipTime(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) {
    let url; try { url = new URL(text); } catch { return null; }
    return parseClipTime(url.searchParams.get('t') ?? url.searchParams.get('start') ?? url.hash.match(/^#t=(.+)$/)?.[1]);
  }
  if (/^\d+(?:[.,]\d+)?$/.test(text)) return Number(text.replace(',', '.'));
  const hms = text.match(/^(?:(\d+):)?(\d{1,2}):(\d{2}(?:[.,]\d+)?)$/);
  if (hms) {
    const seconds = Number(hms[3].replace(',', '.')), minutes = Number(hms[2]);
    if (seconds >= 60 || hms[1] && minutes >= 60) return null;
    return (Number(hms[1] || 0) * 60 + minutes) * 60 + seconds;
  }
  const units = text.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/i);
  if (units && units.slice(1).some(Boolean)) return Number(units[1] || 0)*3600 + Number(units[2] || 0)*60 + Number(units[3] || 0);
  return null;
}
export function clipFromURL(raw) {
  try {
    const url = new URL(raw);
    return {start:parseClipTime(url.searchParams.get('t') ?? url.searchParams.get('start') ?? url.hash.match(/^#t=(.+)$/)?.[1]), end:parseClipTime(url.searchParams.get('end'))};
  } catch { return {start:null, end:null}; }
}
export function formatClipTime(seconds) {
  if (!Number.isFinite(seconds)) return '';
  const ms = Math.round(seconds*1000), s = Math.floor(ms/1000);
  const base = (s >= 3600 ? Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0') : String(Math.floor(s/60)))+':'+String(s%60).padStart(2,'0');
  return base+(ms%1000 ? '.'+String(ms%1000).padStart(3,'0').replace(/0+$/,'') : '');
}
export function youtubeVideoId(raw) {
  try {
    const u = new URL(raw), host = u.hostname.replace(/^(www|m|music)\./,'');
    const id = host === 'youtu.be' ? u.pathname.split('/')[1] : host === 'youtube.com' ? u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})(?:\/|$)/)?.[1] : '';
    return /^[\w-]{11}$/.test(id || '') ? id : '';
  } catch { return ''; }
}
