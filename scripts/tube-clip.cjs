const {execFileSync} = require('node:child_process');
// Canonical wire format, shared with Tube and Stock. Single clips retain their old identity.
function pointPair(value) {
  if (!value || Array.isArray(value) || typeof value.start !== 'number' || typeof value.end !== 'number'
      || 'segments' in value || 'transition' in value) throw Error('invalid-clip');
  const start = Math.round(value.start * 1000) / 1000, end = Math.round(value.end * 1000) / 1000;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > 604800) throw Error('invalid-clip');
  return {start, end};
}
function normalizeClip(value) {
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
function clipPlan(value) {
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
function clipArgs(value) {
  const clip=normalizeClip(value);
  if(clip?.segments)throw Error('montage-required');
  return clip?['--download-sections',`*${clip.start}-${clip.end}`,'--force-keyframes-at-cuts']:[];
}
function verifyClipFile(file,value,ffprobe=process.env.FFPROBE_BIN||'/opt/homebrew/bin/ffprobe') {
  const clip=normalizeClip(value);if(!clip)return;
  const result=execFileSync(ffprobe,['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',file],{encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe']});
  const actual=Number(result.trim()),wanted=clipPlan(clip).duration;
  if(!Number.isFinite(actual)||actual<=0||Math.abs(actual-wanted)>0.3)throw Error('import-clip-duration-mismatch');
  return actual;
}
module.exports={clipPlan,normalizeClip,clipArgs,verifyClipFile};
