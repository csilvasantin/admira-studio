// Isolated browser smoke test. All requests, including publication, stay inside the fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const base='http://127.0.0.1:8910';
const source={id:'video-a',title:'Fnac',num:2600,url:base+'/test.mp4',type:'video',motor:'local',mime:'video/mp4',ancho:1080,alto:1920,tags:['vertical','portrait','callao']};
const alt={...source,id:'video-b',num:2602,ancho:1920,alto:1080,motor:'adaptador',externalRef:source.id,tags:['formato-alterno','horizontal','landscape']};
const photo={id:'photo-a',title:'Callao',type:'image',url:base+'/test.svg',motor:'local',mime:'image/png',ancho:320,alto:180,tags:['horizontal','landscape']};
(async()=>{
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
 for(const lang of ['es','en']){
  const page=await browser.newPage({viewport:{width:1440,height:840}});
  const failures=[],posts=[];
  page.on('pageerror',e=>failures.push(e.message));
  await page.route('**/*',async r=>{
    const u=new URL(r.request().url()),p=u.pathname;
    if(u.origin!==base)return r.fulfill({status:404,body:''});
    if(p==='/stock-index')return r.fulfill({json:{items:[alt,source,photo],builtAt:new Date().toISOString()}});
    if(p==='/stock-creatives')return r.fulfill({json:{creatives:[]}});
    if(p==='/stock-publish'){posts.push(r.request().postDataJSON());return r.fulfill({json:{ok:true,id:'photo-b-'+posts.length,num:2602+posts.length}});}
    if(p==='/test.svg')return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="100%" height="100%" fill="green"/></svg>'});
    if(p==='/auth-gate.js')return r.fulfill({contentType:'application/javascript',body:''});
    if(p==='/api/stock-tag-labels')return r.fulfill({json:{pairs:[]}});
    const f=path.resolve(root,'.'+p);
    if(f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f,...(/\.m?js$/.test(p)?{contentType:'application/javascript'}:{})});
    return r.fulfill({status:404,body:''});
  });
  await page.goto(base+(lang==='es'?'':'/en')+'/stock.html?type=video');
  const group=page.locator('[data-master="video-a"]'),toggle=group.locator('[data-act="pair"]');
  try{
    await toggle.waitFor({timeout:5000});
    assert.equal(await group.locator('article').count(),1);
    await toggle.click({timeout:3000});
    assert.equal(await group.locator('article').count(),2);
    const child=group.locator('[data-id="video-b"].stock-card');
    const main=group.locator('[data-id="video-a"].stock-card');
    assert.ok((await child.boundingBox()).y>(await main.boundingBox()).y);
    for(const tag of ['horizontal','landscape','vertical','portrait'])assert.ok(await group.locator('[data-tag="'+tag+'"]').first().isVisible(),tag);
    assert.equal(await group.locator('.is-selected').count(),0);
    await child.locator('.stock-select').click({timeout:3000});
    assert.equal(await group.locator('article.is-selected').count(),1);
    await toggle.click({timeout:3000});
    assert.equal(await group.locator('article').count(),1);
    assert.equal(posts.length,0);
    await page.goto(base+(lang==='es'?'':'/en')+'/stock.html?type=image');
    const image=page.locator('[data-master="photo-a"]');
    await image.locator('[data-act="pair"]').click({timeout:5000});
    await image.locator('article[data-id="photo-b-1"]').waitFor({timeout:8000});
    assert.equal(posts.length,1);
    assert.equal(posts[0].externalRef,'photo-a');
    assert.deepEqual(posts[0].dimensions,{width:1080,height:1920});
    assert.ok(posts[0].tags.includes('portrait')&&posts[0].tags.includes('vertical'));
    assert.equal(Buffer.from(posts[0].base64,'base64').readUInt32BE(16),1080);
    await page.setViewportSize({width:390,height:844});
    assert.ok(await image.locator('[data-act="pair"]').isVisible());
    assert.equal(await image.locator('article').count(),2);
    await page.evaluate(item=>{
      for(let i=0;i<2;i++)document.dispatchEvent(new CustomEvent('stock:local-published',{detail:{item}}));
    },{...photo,id:'photo-c',title:'Fnac en la plaza',tags:['formato-original','horizontal','landscape']});
    const upload=page.locator('[data-master="photo-c"]');
    await upload.locator('select.stock-format-versions').waitFor({timeout:8000});
    assert.equal(posts.length,2);
    assert.equal(posts[1].externalRef,'photo-c');
    assert.equal(await upload.locator('article').count(),1);
    await upload.locator('[data-act="pair"]').click({timeout:5000});
    assert.equal(await upload.locator('article').count(),2);
    assert.equal(posts.length,2);
    console.log(lang,'OK');
  }catch(error){console.error(failures.slice(0,5),await page.locator('#stockGrid').innerText().catch(()=>''));throw error;}
  await page.close();
 }
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
