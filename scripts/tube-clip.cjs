const {execFileSync} = require('node:child_process');
function normalizeClip(value) {
  if(value == null)return null;
  if(typeof value!=='object'||Array.isArray(value)||typeof value.start!=='number'||typeof value.end!=='number')throw Error('invalid-clip');
  const start=Math.round(value.start*1000)/1000,end=Math.round(value.end*1000)/1000;
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>604800)throw Error('invalid-clip');
  return {start,end};
}
function clipArgs(value) {
  const clip=normalizeClip(value);
  return clip?['--download-sections',`*${clip.start}-${clip.end}`,'--force-keyframes-at-cuts']:[];
}
function verifyClipFile(file,value,ffprobe=process.env.FFPROBE_BIN||'/opt/homebrew/bin/ffprobe') {
  const clip=normalizeClip(value);if(!clip)return;
  const result=execFileSync(ffprobe,['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',file],{encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe']});
  const actual=Number(result.trim()),wanted=clip.end-clip.start;
  if(!Number.isFinite(actual)||actual<=0||Math.abs(actual-wanted)>0.3)throw Error('import-clip-duration-mismatch');
  return actual;
}
module.exports={normalizeClip,clipArgs,verifyClipFile};
