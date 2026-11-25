// Nero chapter list written by FFmpeg in MP4 moov/udta/chpl.
const utf8 = new TextDecoder();

export function decodeChapters(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = bytes[0] === 1 ? 8 : 4;
  const count = bytes[offset++];
  const result = [];
  for (let n = 0; n < count; n++) {
    if (offset + 9 > bytes.length) return [];
    const seconds = Number(view.getBigUint64(offset)) / 1e7;
    const length = bytes[offset + 8];
    offset += 9;
    if (offset + length > bytes.length) return [];
    result.push({seconds, title:utf8.decode(bytes.subarray(offset, offset + length))});
    offset += length;
  }
  return result;
}

export async function readMp4Chapters(read) {
  let start = 0, end = Number.MAX_SAFE_INTEGER;
  for (const wanted of ['moov','udta','chpl']) {
    let found = false;
    for (let i = 0; i < 64 && start + 8 <= end; i++) {
      const bytes = await read(start,16);
      if (bytes.length < 8) return [];
      const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      let size = view.getUint32(0), header = 8;
      if (size === 1) {
        if (bytes.length < 16) return [];
        size = Number(view.getBigUint64(8)); header = 16;
      }
      if (!Number.isSafeInteger(size) || size < header || size > end-start) return [];
      if (utf8.decode(bytes.subarray(4,8)) === wanted) {
        end = start + size; start += header; found = true; break;
      }
      start += size;
    }
    if (!found) return [];
  }
  if (end-start > 70000 || end === start) return [];
  return decodeChapters(await read(start,end-start));
}

function timestamps(text) {
  const marks = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^\s*(\d+(?::[0-5]\d){1,2})\s+[-–—:]?\s*(\S.*)$/.exec(line);
    if (m) marks.push({seconds:m[1].split(':').reduce((a,b)=>a*60+Number(b),0),title:m[2]});
  }
  return marks;
}

export async function attachChapters(video, host, item) {
  if (!video.isConnected) return;
  const native = Array.from(video.textTracks || []).find(track=>track.kind==='chapters');
  let marks = Array.from(native?.cues || [], cue=>({seconds:cue.startTime,title:cue.text}));
  if (!marks.length) {
    try {
      marks = await readMp4Chapters(async (start,length)=>{
        if (!video.isConnected) throw Error('closed');
        const response = await fetch(video.currentSrc || video.src,{
          headers:{Range:'bytes='+start+'-'+(start+length-1)}, signal:AbortSignal.timeout(7000)
        });
        if (response.status !== 206) {
          await response.body?.cancel();
          throw Error('range unavailable');
        }
        return new Uint8Array(await response.arrayBuffer());
      });
    } catch { /* Older imports may carry timestamps in the description. */ }
  }
  if (!marks.length) marks=timestamps(item.searchContext?.description || item.comment);
  if (!video.isConnected || !marks.length) return;
  const en=document.documentElement.lang==='en', label=document.createElement('label');
  label.textContent=en?'Chapters ':'Capítulos ';
  const select=document.createElement('select');
  select.append(new Option(en?'Jump to…':'Saltar a…',''));
  for (const mark of marks) {
    const seconds=Math.floor(mark.seconds);
    if (!Number.isFinite(seconds) || seconds<0) continue;
    const time=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(v=>String(v).padStart(2,'0')).join(':');
    select.append(new Option(time+' · '+mark.title,String(mark.seconds)));
  }
  if (select.options.length<2) return;
  select.style.maxWidth='100%';
  select.onchange=()=>{if (select.value!=='') video.currentTime=Number(select.value);};
  label.append(select); host.prepend(label);
}
