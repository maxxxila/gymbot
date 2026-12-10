// Run with: node tests/app-smoke.cjs (PLAYWRIGHT_PATH may point to an installed package).
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const results=[];
const server=http.createServer(async(req,res)=>{
  const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'));
  if(!p.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{const b=await fs.readFile(p);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(p)]||'application/octet-stream');res.end(b);}catch{res.writeHead(404).end();}
});
(async()=>{
 await new Promise(r=>server.listen(8765,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 // Exercise the existing-user program without touching any real browser profile.
 await context.addInitScript(()=>{if(!localStorage.getItem('maxxxila-gym-v1'))localStorage.setItem('maxxxila-gym-v1',JSON.stringify({sessions:{}}));});
 await context.route('https://telegram.org/**',r=>r.abort());
 // Fulfill local assets directly on hosts that deny loopback networking.
 await context.route('http://127.0.0.1:8765/**',async route=>{
  const pathname=new URL(route.request().url()).pathname;
  const p=path.resolve(root,'.'+pathname.replace(/\/$/,'/index.html'));
  if(!p.startsWith(root+path.sep))return route.fulfill({status:403,body:''});
  try{await route.fulfill({status:200,contentType:({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(p)]||'application/octet-stream',body:await fs.readFile(p)});}catch{await route.fulfill({status:404,body:''});}
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-day="0"]').click();
 await page.locator('[data-action="open-workout"]').click();
 await page.locator('[data-field="w"]').first().fill('62.5');
 await page.locator('[data-field="r"]').first().fill('8');
 await page.locator('[data-done="0,0"]').click();
 assert.equal(await page.locator('.set.done').count(),1);
 await page.locator('#timer').waitFor({state:'visible'});
 const deadline=await page.evaluate(()=>JSON.parse(localStorage.getItem('maxrep-rest-timer')).deadline);
 await page.locator('[data-action="rest-more"]').click();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('maxrep-rest-timer')).deadline),deadline+30000);
 await page.reload();await page.locator('#timer').waitFor({state:'visible'});
 await page.locator('[data-day="0"]').click();await page.locator('[data-action="open-workout"]').click();
 assert.equal(await page.locator('.set.done').count(),1);
 assert.equal(await page.locator('[data-field="w"]').first().inputValue(),'62.5');
 results.push('manual set + rest extension + reload persistence');
 await page.locator('[data-field="w"]').nth(1).fill('12,75');
 assert.equal(await page.evaluate(()=>{const x=JSON.parse(localStorage.getItem('maxxxila-gym-v1'));return Object.values(x.sessions).find(s=>s.day===0&&s.exercises[0].sets[0].done).exercises[0].sets[1].w;}),12.75);
 await page.locator('[data-field="w"]').nth(1).fill('12,5,');
 assert.equal(await page.locator('[data-field="w"]').nth(1).getAttribute('aria-invalid'),'true');
 await page.locator('[data-field="w"]').nth(1).fill('62.5');
 assert.equal(await page.locator('#header-date .dumbbells b').textContent(),'1');
 results.push('comma decimal weights + dumbbell day counter');
 await page.locator('#quick-text').fill('сведения 12,5 × 8 × 3');await page.locator('#quick-form button').click();
 assert.equal(await page.locator('.set.done').count(),4);
 await page.locator('[data-action="quick-undo"]').click();assert.equal(await page.locator('.set.done').count(),1);
 await page.locator('#quick-text').fill('жим 60 4');await page.locator('#quick-form button').click();
 assert.ok(await page.locator('[data-choice]').count()>1);
 await page.locator('[data-action="quick-cancel"]').click();
 results.push('decimal quick log + multiple sets + undo + ambiguity');
 await page.locator('[data-edit="0"]').click();
 await page.locator('[name=weight]').fill('65,5');await page.locator('[name=reps]').fill('6');await page.locator('[name=sets]').fill('2');await page.locator('[name=template]').check();
 await page.locator('#exercise-form [type=submit]').click();
 assert.equal(await page.locator('.exercise-card').first().locator('.set').count(),3);
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('maxxxila-gym-v1')));
 assert.equal(stored.plan[0][1][0][1],65.5);
 assert.equal(await page.locator('[data-field="w"]').first().inputValue(),'62.5');
 results.push('editor keeps completed sets and saves future template');
 await page.locator('[data-action="finish"]').click();
 await page.locator('[data-feature="feedback-close"]').click();
 assert.equal(await page.locator('.session-card').count(),1);await page.locator('.session-card summary').click();
 assert.ok((await page.locator('.history-exercise').innerText()).includes('62,5'));
 await page.locator('nav [data-tab="progress"]').click();assert.ok(await page.locator('.chart').count()>0);await page.locator('.achievements-link').click();assert.ok(await page.locator('.badge.got').count()>=1);assert.ok(await page.locator('.badge:not(.got)').count()>=1);assert.ok(await page.locator('.ring-option').count()>=10);assert.equal(await page.locator('.ring-option:disabled').count(),await page.locator('.ring-option').count()-2);await page.locator('[data-ring=none]').click();assert.equal(await page.evaluate(()=>localStorage.getItem('maxrep-ring')),'none');assert.ok(await page.locator('#me-avatar .ring-none').count()===1);await page.locator('nav [data-tab="progress"]').click();
 await page.locator('nav [data-tab="settings"]').click();
 const downloadPromise=page.waitForEvent('download');await page.locator('[data-action="export"]').click();const download=await downloadPromise;
 const backup=JSON.parse(await fs.readFile(await download.path(),'utf8'));assert.equal(backup.plan[0][1][0][1],65.5);
 await page.locator('#import').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"sessions":[]}')});
 await page.locator('#notice.error').waitFor();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('maxxxila-gym-v1')).plan[0][1][0][1]),stored.plan[0][1][0][1]);
 await page.locator('[data-action="clear"]').click();
 assert.equal(Object.keys(await page.evaluate(()=>JSON.parse(localStorage.getItem('maxxxila-gym-v1')).sessions)).length,0);
 await page.locator('#import').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
 await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('восстановлена'));
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('maxxxila-gym-v1')).plan[0][1][0][1]),65.5);
 results.push('finish + history + progress + JSON export/import + invalid backup rejection');
 await page.locator('#pref-lang').selectOption('en');await page.locator('#pref-size').selectOption('large');
 await page.locator('nav [data-tab="work"]').click();await page.locator('[data-day="5"]').click();await page.locator('[data-action="open-workout"]').click();
 assert.ok((await page.locator('main').innerText()).includes('Recovery day'));
 await page.locator('[data-action="exercise-add"]').click();await page.locator('[name=name]').fill('Extra exercise');await page.locator('#exercise-form [type=submit]').click();
 assert.equal(await page.locator('.exercise-card').count(),1);
 results.push('English + large text + rest day + extra exercise');
 for(const width of [320,390,430,620]){
  await page.setViewportSize({width,height:844});
  for(const tab of ['work','history','progress','settings']){
   await page.locator('nav [data-tab="'+tab+'"]').click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width} ${tab}`);
  }
 }
 results.push('no horizontal overflow at 320/390/430/620px with large text');
 await page.locator('#pref-lang').selectOption('ru');await page.locator('#pref-size').selectOption('normal');await page.locator('nav [data-tab="work"]').click();await page.locator('.brand').click();
 await page.setViewportSize({width:390,height:844});await page.locator('[data-day="0"]').click();
 const out=path.resolve(root,'../work/checks');await fs.mkdir(out,{recursive:true});
 await page.screenshot({path:path.join(out,'maxrep-home.png'),fullPage:true});
 await page.locator('[data-action="open-workout"]').click();await page.screenshot({path:path.join(out,'maxrep-workout.png'),fullPage:true});
 const second=await context.newPage();await second.goto('http://127.0.0.1:8765/');
 await second.locator('[data-day="0"]').click();await second.locator('[data-action="open-workout"]').click();await second.locator('[data-done="0,1"]').click();
 await page.locator('#notice.error').waitFor();assert.ok((await page.locator('#notice').innerText()).includes('другом окне'));
 results.push('cross-window overwrite protection');
 assert.deepEqual(errors,[]);results.push('no JavaScript runtime errors');
 await fs.writeFile(path.join(out,'test-results.json'),JSON.stringify({passed:results},null,2));
 console.log(JSON.stringify({passed:results},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
