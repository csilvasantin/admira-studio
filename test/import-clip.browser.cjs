// Isolated browser test: no account, downloads, external media or Stock writes.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://fixture.test'),file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep))throw Error();
   const data=await fs.readFile(url.pathname.endsWith('/')?path.join(file,'index.html'):file);
   res.setHeader('Content-Type',/\.(m?js|cjs)$/.test(file)?'text/javascript':/\.css$/.test(file)?'text/css':(/\.html$/.test(file)||url.pathname.endsWith('/'))?'text/html':'application/octet-stream');res.end(data);
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 try{
  for(const [lang,width] of [['es',1100],['en',390]]){
   const page=await browser.newPage({viewport:{width,height:950}}),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base)return route.abort();
    if(url.pathname==='/auth-gate.js')return route.fulfill({body:''});
    if(/^(\/stock-sync|\/stock-list|\/stock-search|\/auth\/)/.test(url.pathname))return route.fulfill({json:{ok:true,items:[]}});
    return route.continue();
   });
   await page.goto(base+(lang==='en'?'/en':'')+'/stock.html');
   await page.locator('#stockImportFromSearch').click();
   const source=page.locator('#import-url');
   await page.locator('.import-trim').waitFor();
   await source.fill('https://youtu.be/ly7cXmnB1-Y?t=837');
   assert(await page.locator('[data-clip="enabled"]').isChecked());
   assert.equal(await page.locator('[data-clip="start"]').inputValue(),'13:57');
   await page.locator('[data-clip="end"]').fill('https://youtu.be/ly7cXmnB1-Y?t=867');
   assert.match(await page.locator('[data-clip="summary"]').innerText(),/13:57 → 14:27 · 30 s/);
   await page.evaluate(()=>{
    window.fixtureTime=837;
    window.YT={Player:class {
      constructor(host,options){host.textContent='Silent preview fixture';setTimeout(()=>options.events.onReady(),0);}
      getCurrentTime(){return window.fixtureTime;}getDuration(){return 900;}
      loadVideoById(data){window.fixtureTime=data.startSeconds;}pauseVideo(){}destroy(){}seekTo(value){window.fixtureTime=value;}
    }};
   });
   await page.locator('[data-clip="preview"]').click();
   await page.locator('[data-clip="mark-start"]').waitFor();
   await page.waitForFunction(()=>!document.querySelector('[data-clip="mark-start"]').disabled);
   const marks=page.locator('[data-clip="selection-track"] .admira-clip-marks');
   assert(await marks.isVisible());
   assert.match(await marks.getAttribute('aria-label'),lang==='en'?/IN 13:57 → OUT 14:27/:/ENTRADA 13:57 → SALIDA 14:27/);
   await page.evaluate(()=>{window.fixtureTime=840;});
   await page.locator('[data-clip="mark-start"]').click();
   assert.equal(await page.locator('[data-clip="start"]').inputValue(),'14:00');
   await page.locator('[data-clip="range-start"]').fill('837');
   await page.locator('[data-clip="range-start"]').dispatchEvent('input');
   assert.match(await page.locator('[data-clip="summary"]').innerText(),/30 s/);
   // The app submits the exact interval, not a full-video request. The downloader
   // is deliberately stopped before any publication in this isolated fixture.
   const requests=[];
   await page.route('**/tube/**',route=>{
    if(route.request().url().includes('/health'))return route.fulfill({json:{ok:true,available:true,capabilities:{clip:true}}});
    if(route.request().url().includes('/start')){requests.push(route.request().postDataJSON());return route.fulfill({status:422,json:{error:'fixture-stop'}});}
    return route.fulfill({status:404});
   });
   // Public relay mode is not used on localhost. Permit only these fake Tube requests.
   await page.locator('#doImport').click();
   await page.waitForFunction(()=>document.querySelector('#importStatus')?.textContent.includes('import-http-422'));
   assert.equal(requests.length,1);assert.deepEqual(requests[0].clip,{start:837,end:867});
   await page.locator('[data-clip="end"]').fill('13:50');
   assert.equal(await page.locator('[data-clip="summary"]').getAttribute('data-invalid'),'true');
   assert.equal(await page.locator('[data-clip="selection-track"] .admira-clip-band').isVisible(),false);
   const before=requests.length;await page.locator('#doImport').click();
   await page.waitForTimeout(100);assert.equal(requests.length,before);
   await page.locator('[data-clip="end"]').fill('14:27');
   assert.equal(await page.locator('[data-clip="summary"]').getAttribute('data-invalid'),'false');
   await fs.mkdir('/private/tmp/import-clip-evidence',{recursive:true});
   await page.screenshot({path:`/private/tmp/import-clip-evidence/importer-${lang}.png`});
   if(errors.length)throw Error(errors.join('\n'));
   await page.close();
  }
  const page=await browser.newPage();
  await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  await page.goto(base+'/importar-enlace/?importUrl='+encodeURIComponent('https://youtu.be/ly7cXmnB1-Y?t=837')+'&importEnd=867');
  assert.match(await page.locator('[data-clip="summary"]').innerText(),/13:57 → 14:27 · 30 s/);
  await page.close();
  console.log('Importer browser: ES/EN, desktop/mobile, pasted marks, exact job range and validation passed.');
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
