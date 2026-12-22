// First-run questionnaire in a real browser. Set PLAYWRIGHT_PATH / CHROME_PATH as for app-smoke.cjs.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../work/checks');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'};
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}}),errors=[];
  await context.route('**/*',async r=>{const u=new URL(r.request().url());if(u.hostname!=='maxrep.test')return r.abort();const p=path.join(root,u.pathname==='/'?'index.html':u.pathname);try{await r.fulfill({contentType:types[path.extname(p)],body:await fs.readFile(p)});}catch{await r.fulfill({status:404,body:''});}});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-22T10:00:00'));
  await page.goto('http://maxrep.test/');await page.locator('#intro-form').waitFor();
  await page.screenshot({path:path.join(out,'intro-beginner.png'),fullPage:true});
  for(const width of [320,390,620]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);}
  await page.setViewportSize({width:390,height:844});
  await page.getByText('Опытный',{exact:true}).click();await page.getByText('Мышечная масса',{exact:true}).click();
  assert.equal(await page.locator('#intro-week li').count(),4);
  const label=i=>page.locator('.schedule-days label').nth(i);
  for(const i of [0,1,3,4])await label(i).click();
  assert.equal(await page.locator('#intro-form [type=submit]').isDisabled(),true);
  for(const i of [0,2,4,5])await label(i).click();
  await page.screenshot({path:path.join(out,'intro-experienced.png'),fullPage:true});
  await page.locator('#intro-form [type=submit]').click();
  assert.equal(await page.locator('#intro-form').count(),0);
  assert.equal(await page.locator('.today-card h2').innerText(),'Низ A');
  await page.waitForFunction(()=>scrollY===0);await page.screenshot({path:path.join(out,'intro-done.png')});
  await page.locator('[data-action="open-workout"]').click();
  await page.screenshot({path:path.join(out,'intro-workout.png')});
  await page.locator('[data-done="0,0"]').click();await page.locator('#notice.error').waitFor();
  await page.locator('[data-field="w"]').first().fill('80');await page.locator('[data-done="0,0"]').click();
  assert.equal(await page.locator('.set.done').count(),1);
  await page.reload();assert.equal(await page.locator('#intro-form').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS: questionnaire flow, day limits, first workout, reload, 320–620 px.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
