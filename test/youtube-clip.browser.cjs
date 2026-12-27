// Isolated DOM fixtures: no external media, accounts, downloads or Stock writes.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..'),extension=path.join(root,'extensions/admira-studio-importer');
const fixture=`<!doctype html><html lang="es"><head><style>body{margin:0;background:#111;color:white;font:16px Arial}.html5-video-player{height:300px;position:relative;background:#173028}.ytp-progress-bar{position:absolute;bottom:40px;left:15px;right:15px;height:5px;background:#888}</style></head><body><main class="html5-video-player"><video></video><div class="ytp-progress-bar" role="slider" aria-label="Barra del vídeo"></div></main></body></html>`;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try{
  const page=await browser.newPage({viewport:{width:920,height:420}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:fixture}));
  await page.goto('https://www.youtube.com/watch?v=fixture0001');
  await page.evaluate(()=>{
   Object.defineProperty(document.querySelector('video'),'duration',{value:270,configurable:true});
   window.edits=[];window.chrome={runtime:{id:'test-extension',sendMessage:async msg=>window.edits.push(msg),onMessage:{addListener:fn=>{window.receiveMarks=fn;}}}};
  });
  for(const file of ['clip-marks.js','youtube-clip.js'])await page.addScriptTag({path:path.join(extension,file)});
  const send=async(fields,sender='test-extension')=>page.evaluate(({fields,sender})=>window.receiveMarks({type:'ADMIRA_CLIP_SELECTION',selection:{videoId:'fixture0001',enabled:true,start:42.31,end:223.087,...fields}},{id:sender}),{fields,sender});
  await send({});
  const overlay=page.locator('.admira-clip-marks'),band=page.locator('.admira-clip-band');
  await overlay.waitFor({state:'visible'});
  assert.match(await overlay.getAttribute('aria-label'),/ENTRADA 0:42.31 → SALIDA 3:43.087/);
  const geometry=()=>page.evaluate(()=>{const t=document.querySelector('.ytp-progress-bar').getBoundingClientRect(),b=document.querySelector('.admira-clip-band').getBoundingClientRect();return{start:(b.x-t.x)/t.width,end:(b.right-t.x)/t.width};});
  for(const width of [920,375,1440]){
   await page.setViewportSize({width,height:420});
   const g=await geometry();assert(Math.abs(g.start-42.31/270)<.002);assert(Math.abs(g.end-223.087/270)<.002);
  }
  // The drawing never captures clicks intended for YouTube's native seek bar.
  assert.equal(await overlay.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  const rect=await page.locator('.ytp-progress-bar').boundingBox();
  const point=await page.locator('.admira-clip-point[data-point=start]').boundingBox();
  await page.mouse.move(point.x+point.width/2,point.y+point.height/2);
  await page.mouse.down();await page.mouse.move(rect.x+rect.width/3,rect.y,{steps:4});await page.mouse.up();
  const edit=await page.evaluate(()=>window.edits.at(-1));
  assert.equal(edit.type,'ADMIRA_CLIP_EDIT');assert.equal(edit.edit.kind,'start');
  assert(Math.abs(edit.edit.to-90)<0.2);
  await send({start:60,end:120,others:[{start:156,end:187}]});
  await page.locator('.admira-clip-range').waitFor();

  await page.waitForFunction(()=>document.querySelector('.admira-clip-label').textContent.includes('1:00'));
  await send({start:0,end:10},'untrusted-extension');
  assert.match(await overlay.getAttribute('aria-label'),/1:00.*2:00/);
  await page.evaluate(()=>document.querySelector('.html5-video-player').classList.add('ad-showing'));
  await overlay.waitFor({state:'hidden'});
  await page.evaluate(()=>document.querySelector('.html5-video-player').classList.remove('ad-showing'));
  await overlay.waitFor({state:'visible'});
  await page.evaluate(()=>{const old=document.querySelector('.ytp-progress-bar'),fresh=old.cloneNode(false);old.replaceWith(fresh);});
  await page.locator('.admira-clip-marks').waitFor({state:'visible'});assert.equal(await page.locator('.admira-clip-marks').count(),1);
  await send({enabled:false});await page.locator('.admira-clip-marks').waitFor({state:'hidden'});
  await send({videoId:'another0001'});assert.equal(await page.locator('.admira-clip-marks').isVisible(),false);
  await send({start:80,end:40});await page.locator('.admira-clip-marks').waitFor({state:'visible'});assert.equal(await band.isVisible(),false);
  await send({});
  await page.evaluate(()=>{history.pushState({},'','/watch?v=another0001');document.dispatchEvent(new Event('yt-navigate-finish'));});
  await page.locator('.admira-clip-marks').waitFor({state:'hidden'});
  await page.evaluate(()=>{history.pushState({},'','/watch?v=fixture0001');document.documentElement.lang='en';document.querySelector('.ytp-progress-bar').replaceWith(document.querySelector('.ytp-progress-bar').cloneNode(false));});
  await send({start:837,end:867});await page.locator('.admira-clip-marks').waitFor({state:'hidden'});
  await send({start:42.31,end:223.087});await page.locator('.admira-clip-marks').waitFor({state:'visible'});
  assert.match(await page.locator('.admira-clip-marks').getAttribute('aria-label'),/IN 0:42.31 → OUT 3:43.087/);
  await require('node:fs/promises').mkdir('/private/tmp/youtube-clip-evidence',{recursive:true});
  await page.screenshot({path:'/private/tmp/youtube-clip-evidence/native-bar.png'});
  assert.deepEqual(errors,[]);
  const fs=require('node:fs/promises');
  const scripts=await Promise.all(['clip-marks.js','youtube-clip.js'].map(file=>fs.readFile(path.join(extension,file),'utf8')));
  for(const origin of ['https://admira.studio','https://other.invalid']){
   const parent=await browser.newPage();
   await parent.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin)return route.fulfill({contentType:'text/html',body:`<iframe src="https://www.youtube.com/embed/fixture0001"></iframe><script>window.addEventListener('message',e=>{if(e.data.type==='ADMIRA_CLIP_READY')e.source.postMessage({source:'admira-studio-trim',type:'ADMIRA_CLIP_SELECTION',selection:{videoId:'fixture0001',enabled:true,start:42.31,end:223.087}},'https://www.youtube.com')});setTimeout(()=>document.querySelector('iframe').contentWindow.postMessage({source:'admira-studio-trim',type:'ADMIRA_CLIP_SELECTION',selection:{videoId:'fixture0001',enabled:true,start:42.31,end:223.087}},'https://www.youtube.com'),200)</script>`});
    if(url.origin==='https://www.youtube.com')return route.fulfill({contentType:'text/html',body:fixture+`<script>Object.defineProperty(document.querySelector('video'),'duration',{value:270});</script>`+scripts.map(s=>`<script>${s}</script>`).join('')});
    return route.abort();
   });
   await parent.goto(origin+'/fixture');
   const embedded=parent.frameLocator('iframe').locator('.admira-clip-marks');
   if(origin==='https://admira.studio')await embedded.waitFor({state:'visible'});
   else{await parent.waitForTimeout(300);assert.equal(await embedded.isVisible(),false);}
   await parent.close();
  }
  console.log('YouTube clip marks: exact geometry, ES/EN, three widths, updates, ads, SPA, invalid state and click-through passed.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
