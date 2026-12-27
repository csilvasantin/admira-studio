// Local, synthetic media only. Exercise the installed downloader with multiple sections.
const {processEdit,collectTracks}=require('../scripts/tube-montage.cjs');
const http=require('node:http'),path=require('node:path'),os=require('node:os'),fs=require('node:fs/promises'),assert=require('node:assert/strict');
const run=require('node:child_process').execFileSync;
(async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tube-local-'));
 const file=path.join(dir,'source.mp4');
 run('ffmpeg',['-v','error',...['red','yellow','blue','white','green'].flatMap(c=>['-f','lavfi','-i','color=c='+c+':s=160x90:r=30:d=2']),
  '-f','lavfi','-i','anullsrc','-filter_complex','[0:v][1:v][2:v][3:v][4:v]concat=n=5:v=1:a=0[v]','-map','[v]','-map','5:a','-t','10','-g','30','-c:v','libx264','-movflags','+faststart',file]);
 const bytes=await fs.readFile(file);
 const server=http.createServer((req,res)=>{
   if(req.url.startsWith('/caption')){
     res.writeHead(200,{'Content-Type':'text/vtt'});res.end('WEBVTT\n\n00:00:04.500 --> 00:00:05.000\nOriginal caption\n');return;
   }
   const range=/bytes=(\d+)-(\d*)/.exec(req.headers.range||'');
   const start=range?+range[1]:0,end=Math.min(range?.[2]?+range[2]:bytes.length-1,bytes.length-1);
   res.writeHead(range?206:200,{'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':end-start+1,...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+bytes.length}:{})});
   res.end(bytes.subarray(start,end+1));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+server.address().port;
  const info={id:'fixture0001',title:'Local CC',webpage_url:base+'/source.mp4',ext:'mp4',url:base+'/source.mp4',extractor:'generic',extractor_key:'Generic',
    subtitles:{en:[{ext:'vtt',url:base+'/caption-en.vtt'}]},automatic_captions:{es:[{ext:'vtt',url:base+'/caption-es.vtt'}]}};
  await fs.writeFile(path.join(dir,'source.info.json'),JSON.stringify(info));
  const cc=await collectTracks({bin:'yt-dlp',info,dir,clip:{start:4,end:6}});
  assert.deepEqual(Object.keys(cc).sort(),['en','es']);
  for(const lang in cc)assert.match(cc[lang],/00:00:00.500 --> 00:00:01.000/);
  console.log('Original captions EN + ES, retimed');
  for(const fmt of ['video','audio']){
   const edit=await processEdit({url:'http://127.0.0.1:'+server.address().port+'/source.mp4',id:'localtest'+process.pid,fmt,
    clip:{segments:[{start:0,end:2},{start:4,end:6},{start:8,end:10}],transition:'fade'},
    bin:'yt-dlp',plan:{selector:'best',clients:'youtube:player_client=default'},limit:10000000});
   try{
    assert(Math.abs(edit.clipDuration-5)<.2);
    if(fmt==='video'){
     for(const [i,t] of [0.7,2.4,4.4].entries()){
      const rgb=run('ffmpeg',['-v','error','-ss',String(t),'-i',edit.file,'-frames:v','1','-vf','scale=1:1','-pix_fmt','rgb24','-f','rawvideo','-']);
      assert.equal(rgb.indexOf(Math.max(...rgb)),[0,2,1][i],String([...rgb]));
     }
    }
    console.log(fmt,edit.clipDuration,'s');
   }finally{await fs.unlink(edit.file);}
  }
 }finally{server.close();await fs.rm(dir,{recursive:true,force:true});}
})().catch(err=>{console.error(err);process.exitCode=1;});
