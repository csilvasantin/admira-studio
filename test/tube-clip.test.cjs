const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {normalizeClip,clipArgs,verifyClipFile}=require('../scripts/tube-clip.cjs');
test('downloader receives a bounded section with exact cut keyframes',()=>{
 assert.deepEqual(clipArgs({start:837,end:867}),['--download-sections','*837-867','--force-keyframes-at-cuts']);
 assert.deepEqual(clipArgs(null),[]);assert.throws(()=>normalizeClip({start:30,end:20}));
});
test('a silent fixture is actually cut to 30 seconds; the full source is rejected',()=>{
 const ffmpeg=process.env.FFMPEG_BIN||'/opt/homebrew/bin/ffmpeg',ffprobe=process.env.FFPROBE_BIN||'/opt/homebrew/bin/ffprobe';
 if(!fs.existsSync(ffmpeg)||!fs.existsSync(ffprobe))throw Error('FFmpeg and ffprobe are required for clip verification');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-clip-fixture-'));
 try{
  const source=path.join(dir,'source.mp4'),out=path.join(dir,'clip.mp4');
  // No sound and no external content. Timeline reaches the user's exact source positions.
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=green:s=160x90:r=2','-t','900','-an','-c:v','libx264','-preset','ultrafast','-y',source]);
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-ss','837','-i',source,'-t','30','-an','-c:v','libx264','-preset','ultrafast','-y',out]);
  assert.equal(verifyClipFile(out,{start:837,end:867},ffprobe),30);
  assert.throws(()=>verifyClipFile(source,{start:837,end:867},ffprobe),/duration-mismatch/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
