// Real browser WebVTT decoder and Stock's two localized player helpers. No network.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const video=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=green:s=160x90:r=5','-t','4','-c:v','libvpx','-f','webm','pipe:1']);
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try{
    for(const html of ['stock.html','en/stock.html']){
      const src=fs.readFileSync(path.resolve(__dirname,'..',html),'utf8').match(/function attachTracks\(video,item\)\{[\s\S]*?\n    \}/)[0];
      const page=await browser.newPage();
      page.on('console',m=>console.log(m.text().slice(0,200)));
      const host='https://api.admira.store';
      await page.route('**/*',route=>{
        const url=new URL(route.request().url()),cc=url.searchParams.get('cc');
        if(url.origin==='https://studio.test')return route.fulfill({contentType:'text/html',body:'<video controls muted></video>'});
        if(url.origin!==host||url.pathname!=='/stock/asset/fixture')return route.abort();
        const headers={'Access-Control-Allow-Origin':'*'};
        if(cc)return route.fulfill({headers,contentType:'text/vtt',body:'WEBVTT\n\n00:00:00.000 --> 00:00:03.900\n'+(cc==='en'?'Hello':'Hola')+'\n'});
        return route.fulfill({headers,contentType:'video/webm',body:video});
      });
      await page.goto('https://studio.test/');
      await page.addScriptTag({content:'const STOCK_BASE="'+host+'";\n'+src});
      await page.evaluate(()=>{
        const v=document.querySelector('video');
        v.src=STOCK_BASE+'/stock/asset/fixture';
        attachTracks(v,{id:'fixture',captionLanguages:['en','es']});
        v.textTracks[0].mode='showing';
      });
      for(const [i,text] of ['Hello','Hola'].entries()){
        await page.evaluate(i=>Array.from(document.querySelector('video').textTracks,(t,n)=>t.mode=n===i?'showing':'disabled'),i);
        await page.waitForFunction(()=>document.querySelector('video').readyState>=2,null,{timeout:5000});
        await page.evaluate(i=>{document.querySelector('video').currentTime=.5+i;},i);
        await page.waitForFunction(([i,text])=>{
          const v=document.querySelector('video');
          return v.readyState>=2 && v.textTracks[i].activeCues?.[0]?.text===text;
        },[i,text],{timeout:3000}).catch(async e=>{console.log(await page.evaluate(()=>[...document.querySelectorAll('track')].map(t=>[t.src,t.readyState,t.track.mode,t.track.cues?.length,t.track.activeCues?.length])));throw e});
      }
      assert.equal(await page.evaluate(()=>{
        const v=document.querySelector('video');
        for(const t of v.textTracks)t.mode='disabled';
        return v.textTracks.length===2&&[...v.textTracks].every(t=>!t.activeCues?.length);
      }),true);
      await page.close();
      console.log(html+' · CC English / castellano / off passed');
    }
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
