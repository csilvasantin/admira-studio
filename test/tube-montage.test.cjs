const test=require('node:test'),assert=require('node:assert/strict');
const {join,retime,mux,tracks,processEdit}=require('../scripts/tube-montage.cjs');
const {execFileSync}=require('node:child_process'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const segments=[{start:0,end:2},{start:4,end:6},{start:8,end:10}];
const fade={segments,transition:'fade'};
const words='WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nuno\n\n00:00:03.000 --> 00:00:04.500\ndos\n\n00:00:06.000 --> 00:00:07.000\nfuera\n\n00:00:09.000 --> 00:00:10.000\ntres\n';
test('overlap, gaps and original track language',()=>{
 const text=retime(words,fade);
 assert.match(text,/01.000 --> 00:00:01.750/);assert.match(text,/01.750 --> 00:00:02.000/);
 assert.match(text,/04.000 --> 00:00:05.000/);assert.doesNotMatch(text,/fuera/);
 assert.deepEqual(tracks({subtitles:{en:[{ext:'vtt'}]},automatic_captions:{es:[{ext:'vtt',url:'?tlang=es'}]}}),[{lang:'en',code:'en',auto:false}]);
});
test('real FFmpeg cut, dissolve, silence, sound and selectable text', async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'qa-montage-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 for(const sound of [true,false]){
  const files=[];
  for(const color of ['red','blue','green']){
   const file=path.join(dir,color+sound+'.mp4');files.push(file);
   execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c='+color+':s=160x90:r=30',...(sound?['-f','lavfi','-i','anullsrc']:[]),'-t','2','-c:v','libx264',file]);
  }
  for(const transition of ['fade','cut']){
   const clip={segments,transition},output=path.join(dir,sound+transition+'.mp4');
   const duration=await join({files,output,clip});
   assert(Math.abs(duration-(transition==='fade'?5:6))<.1);
   const result=output+'.mp4';await mux(output,{es:retime(words,clip),en:retime(words,clip)},dir,result);
   const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams',result])).streams;
   assert.deepEqual(streams.filter(s=>s.codec_type==='subtitle').map(s=>s.tags.language),['spa','eng']);
   assert.equal(streams.some(s=>s.codec_type==='audio'),sound);
  }
 }
});
test('original automatic track wins over translated list (Shorts 429)',()=>{
 const vtt=[{ext:'vtt',url:'https://www.youtube.com/api/timedtext?lang=en'}];
 assert.deepEqual(tracks({automatic_captions:{en:vtt,'en-orig':vtt,es:vtt,'es-orig':vtt}}).map(t=>t.code),['en-orig','es-orig']);
 assert.deepEqual(tracks({subtitles:{en:vtt},automatic_captions:{'en-orig':vtt}}),[{lang:'en',code:'en',auto:false}]);
});
