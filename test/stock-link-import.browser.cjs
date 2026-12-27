// Isolated Chrome. All requests are fixtures. The system clipboard is untouched.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const origin = 'https://admira.studio';
const short = 'https://www.youtube.com/shorts/ABC_d-Efghi';
const link = 'https://youtu.be/ABC_d-Efghi?si=shared';
const video = {id:'sample01', num:3271, type:'video', title:'Muebles', motor:'yt-dlp', prompt:short,
  url:'https://example.invalid/video.mp4', tags:['interior'], createdAt:'2026-12-27T18:30:00Z'};

(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  try {
    for (const [lang,width] of [['es',1440], ['en',390]]) {
      const page = await browser.newPage({viewport:{width,height:900},locale:lang,serviceWorkers:'block'});
      page.setDefaultTimeout(5000);
      const errors = [], starts = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url()), p = url.pathname;
        if (p === '/creativo-import/start' || p === '/stock-publish') starts.push(p);
        if (!['GET','HEAD'].includes(req.method())) return route.abort();
        if (['/stock-index','/stock/index.json','/stock/list'].includes(p))
          return route.fulfill({json:{items:[video],builtAt:new Date().toISOString()}});
        if (url.origin !== origin) return route.abort();
        if (p === '/auth-gate.js') return route.fulfill({body:'',contentType:'text/javascript'});
        if (p === '/auth/session' || p === '/stock-creatives') return route.fulfill({json:{ok:true,creatives:[]}});
        const file = path.resolve(root,'.'+p);
        if (!file.startsWith(root+path.sep) || !(await fs.stat(file).catch(()=>null))?.isFile()) return route.abort();
        return route.fulfill({path:file,...(/\.m?js$/.test(p)?{contentType:'text/javascript'}:{})});
      });
      await page.goto(origin + (lang === 'en' ? '/en' : '') + '/stock.html?type=&sort=duration-desc');
      const search = page.locator('#stockSearch'), modal = page.locator('#importModal'), field = page.locator('#import-url');
      const existing = page.locator('#stockExistingImport');
      const paste = text => search.evaluate((input, value) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text/plain', value);
        return input.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData}));
      }, text);
      await page.locator('.stock-card').first().waitFor();
      await search.fill('Muebles');
      await search.press('Enter');
      assert.equal(await paste('#3271'), true);
      assert.equal(await modal.isVisible(), false);
      assert.equal(await paste(link), false);
      await modal.waitFor();
      assert.equal(await field.inputValue(), link);
      assert.equal(await search.inputValue(), '');
      assert.equal(new URL(page.url()).searchParams.get('sort'), 'duration-desc');
      assert.equal(await page.locator('#retryImport').isVisible(), false);
      assert.match(await existing.innerText(), /#3271/);
      assert.equal(await existing.isVisible(), true);
      await field.fill('https://vimeo.com/314159');
      assert.equal(await existing.isVisible(), false);
      await page.locator('#closeImport').click();
      await search.fill(short + '?si=test');
      assert.equal(await page.locator('.stock-card').count(), 1);
      await search.press('Enter');
      assert.equal(await modal.isVisible(),true);
      assert.equal(await field.inputValue(),short+'?si=test');
      await page.keyboard.press('Escape');
      await search.fill(link + '&t=837&end=867');
      await page.locator('#stockImportFromSearch').click();
      assert.equal(await page.locator('[data-clip=start]').inputValue(),'13:57');
      assert.equal(await page.locator('[data-clip=end]').inputValue(),'14:27');
      await page.keyboard.press('Escape');
      const lines = short + '\nhttps://t.me/channel/12';
      assert.equal(await paste(lines),false);
      assert.equal(await field.inputValue(),lines);
      assert.equal(await existing.isVisible(),false);
      assert.equal(await page.locator('[data-clip=enabled]').isChecked(),false);
      assert.deepEqual(starts,[]);
      assert.deepEqual(errors,[]);
      console.log(lang,width,'paste, Enter, button, existing video, trim, batch, no import on open OK');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err); process.exitCode=1;});
