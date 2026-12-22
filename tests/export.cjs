// Exports inside Telegram go through the bot chat and never navigate the app to a blob.
// Run with: node tests/export.cjs (same PLAYWRIGHT_PATH / CHROME_PATH as app-smoke).
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),APP='http://127.0.0.1:8765/';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'};
const state={sessions:{'2026-12-22_1':{date:'2026-12-22',day:1,exercises:[{name:'Тяга',t:90,sets:[{w:60,r:10,done:true}]}]}}};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 await context.addInitScript(()=>{
  window.writeAsked=0;window.copied=null;
  const target={initData:'signed',initDataUnsafe:{user:{id:222}},requestWriteAccess:cb=>{window.writeAsked++;cb(true);}};
  const noop=()=>{};const stub=new Proxy(noop,{get:()=>stub,apply:()=>undefined});
  window.Telegram={WebApp:new Proxy(target,{get:(t,k)=>k in t?t[k]:stub})};
  Object.defineProperty(navigator,'canShare',{value:undefined});
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async x=>{window.copied=x;}}});
 });
 const sent=[];let replies=[];
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.url().startsWith(APP)){
   const p=path.resolve(root,'.'+url.pathname.replace(/\/$/,'/index.html'));
   try{return await route.fulfill({contentType:types[path.extname(p)]||'application/octet-stream',body:await fs.readFile(p)});}catch{return route.fulfill({status:404,body:''});}
  }
  if(!url.pathname.startsWith('/api/'))return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, PUT, POST'};
  if(req.method()==='OPTIONS')return route.fulfill({status:200,headers,body:''});
  const json=(status,body)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(body)});
  if(url.pathname==='/api/export'){sent.push(req.postDataJSON());return json(...(replies.shift()||[200,{ok:true}]));}
  if(url.pathname==='/api/state'&&req.method()==='GET')return json(200,{user:{id:'222',name:'Test',legacyOwner:false},state,revision:1});
  if(url.pathname==='/api/state')return json(200,{revision:2});
  return json(404,{error:'not_found'});
 });
 const page=await context.newPage(),errors=[];let downloads=0;
 page.on('pageerror',e=>errors.push(e.message));page.on('download',()=>downloads++);page.on('dialog',d=>d.accept());
 await page.goto(APP);
 await page.locator('nav [data-tab="settings"]').click();
 const toast=page.locator('#toast'),press=name=>page.locator('[data-action="'+name+'"]').click();
 const shows=(locator,text)=>locator.filter({hasText:text}).waitFor({timeout:5000});
 await page.waitForFunction(()=>document.querySelector('#account-state')?.textContent.includes('Сохранено в личном'));
 await press('markdown');await shows(toast,'Готово');
 assert.match(sent[0].name,/^MAXREP-\d{4}-\d\d-\d\d\.md$/);assert.match(sent[0].content,/- Тяга: 60 × 10/);
 await press('export');await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('Готово'));
 while(sent.length<2)await page.waitForTimeout(50);
 assert.match(sent[1].name,/^maxrep-backup-.*\.json$/);assert.equal(JSON.parse(sent[1].content).sessions['2026-12-22_1'].exercises[0].name,'Тяга');
 await page.waitForFunction(()=>!exportBusy);
 // The bot cannot write yet: ask for access once, then retry.
 replies=[[409,{error:'no_chat'}]];await press('markdown');while(sent.length<4)await page.waitForTimeout(50);
 await page.waitForFunction(()=>!exportBusy);assert.equal(await page.evaluate(()=>writeAsked),1);assert.ok(await page.locator('#notice').isHidden());
 // Server down: the text is still reachable, and the app stays open.
 replies=[[502,{error:'send_failed'}]];await press('markdown');
 await page.locator('#notice button',{hasText:'Скопировать текст'}).click();await shows(toast,'Текст скопирован');
 assert.match(await page.evaluate(()=>copied),/- Тяга: 60 × 10/);
 assert.equal(downloads,0);assert.equal(page.url().split('#')[0],APP);assert.deepEqual(errors,[]);
 console.log('PASS: Telegram exports go to the bot chat, write access retry, copy fallback, no blob navigation.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
