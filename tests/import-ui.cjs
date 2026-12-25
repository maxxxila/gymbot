// Program import in a real browser: every file format, preview, saving, starting and the
// link from the bot. Set PLAYWRIGHT_PATH / CHROME_PATH as for app-smoke.cjs.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),fixtures=path.join(__dirname,'fixtures'),out=path.resolve(root,'../work/checks');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'};
const MD='## Понедельник — Грудь\n- Жим штанги лёжа: 60 × 10, 70 × 8, 70 × 6\n- Кривая тяга Макса: 0 × 12, 0 × 12\n## Четверг — Ноги\n- Жим ногами: 120 × 10, 120 × 10, 120 × 10\n- Планка: 0 × 60 s\n';
const text=(name,body)=>({name,mimeType:'application/octet-stream',buffer:Buffer.from(body)});
const seed={sessions:{'2026-12-14_0':{date:'2026-12-14',day:0,title:'Грудь',exercises:[{name:'Жим штанги лёжа',t:180,sets:[{w:80,r:5,done:true}]},{name:'Кривая тяга Макса',t:90,sets:[{w:33,r:12,done:true}]}]}}};
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 async function open({data=null,telegram=false,query='',api=null}={}){
  const context=await browser.newContext({viewport:{width:390,height:844}}),errors=[],page=await context.newPage();
  await context.route('**/*',async r=>{const u=new URL(r.request().url());if(api&&u.pathname.startsWith('/api/'))return api(r,u);if(u.hostname!=='maxrep.test')return r.abort();const p=path.join(root,u.pathname==='/'?'index.html':u.pathname);try{await r.fulfill({contentType:types[path.extname(p)],body:await fs.readFile(p)});}catch{await r.fulfill({status:404,body:''});}});
  await page.clock.setFixedTime(new Date('2026-12-21T10:00:00'));
  await context.addInitScript(([d,t])=>{
   if(d&&!localStorage.getItem('maxxxila-gym-v1'))localStorage.setItem('maxxxila-gym-v1',JSON.stringify(d));
   if(t){const noop=()=>{},stub=new Proxy(noop,{get:()=>stub,apply:()=>undefined}),target={initData:'signed',initDataUnsafe:{user:{id:222}}};window.Telegram={WebApp:new Proxy(target,{get:(o,k)=>k in o?o[k]:stub})};}
  },[data,telegram]);
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto('http://maxrep.test/'+query);
  return {page,errors,context};
 }
 const load=async(page,file)=>{await page.evaluate(()=>{importDraft=null;if(tab==='import')navigate('settings');});await page.locator('#program-file').setInputFiles(file);await page.locator('#import-form').waitFor();return page.evaluate(()=>importDraft.days.map(d=>[d.weekday,d.title,d.items.map(e=>[e.name,e.w,e.n,e.r,e.scheme])]));};
 const checks={
  async formats(){
   const {page,errors}=await open({data:seed});
   for(const name of ['table.xlsx','sheets.xlsx','list.docx','table.docx','list.pdf','table.pdf','excel-ru.csv']){
    const days=await load(page,path.join(fixtures,name));
    assert.deepEqual(days.map(d=>d[0]),[0,3],name);
    assert.deepEqual(days.map(d=>d[2]),[
     [['Жим штанги лёжа','60',4,8,null],['Тяга верхнего блока','50',3,10,null],['Отжимания','',3,15,null]],
     [['Приседания со штангой','100',5,5,null],['Моя странная тяга','',3,12,null]]],name);
    assert.deepEqual(await page.evaluate(()=>importDraft.skipped),[],name);
   }
   await page.evaluate(()=>{importDraft=null;navigate('settings');});
   for(const [file,message] of [[path.join(fixtures,'scan.pdf'),'нет текста'],[text('a.md','просто заметка'),'Не нашёл'],[text('a.zip','PK\u0003\u0004zzzzzzzzzzzzzzzzzzzzzzzzzzzz'),'повреждён'],[text('a.json','{oops'),'повреждён'],[text('a.txt',''),'пустой']]){
    await page.locator('#program-file').setInputFiles(file);await page.locator('#notice.error',{hasText:message}).waitFor({timeout:8000});assert.equal(await page.evaluate(()=>tab),'settings');
   }
   assert.deepEqual(errors,[]);
  },
  async preview(){
   const {page,errors}=await open({data:seed});const before=await page.evaluate(()=>JSON.stringify(plan));
   await page.locator('nav [data-tab="settings"]').click();
   const chooser=page.waitForEvent('filechooser');await page.locator('[data-import="pick"]').click();await (await chooser).setFiles(text('Весна.md',MD));
   await page.locator('#import-form').waitFor();
   assert.equal(await page.locator('[data-imp="scheme"]').first().inputValue(),'60 × 10, 70 × 8, 70 × 6');
   assert.equal(await page.evaluate(()=>JSON.stringify(plan)),before,'preview must not save');
   for(const width of [320,390,620]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);}
   await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(out,'import-preview.png'),fullPage:true});
   // Fix a name, break a number, then correct it.
   const name=page.locator('[data-imp="name"][data-d="1"][data-k="0"]');await name.fill('Жим ногами узко');assert.ok(await page.locator('[data-tag][data-d="1"][data-k="0"]').isVisible());
   const reps=page.locator('[data-imp="r"][data-d="1"][data-k="0"]');await reps.fill('0');await page.locator('#import-form [type=submit]').click();
   assert.match(await page.locator('#import-error').innerText(),/повторов от 1/);assert.equal(await reps.getAttribute('aria-invalid'),'true');await reps.fill('9');
   await page.locator('[data-imp="weekday"][data-d="1"]').selectOption('0');await page.locator('#import-form [type=submit]').click();assert.match(await page.locator('#import-error').innerText(),/две тренировки/);
   await page.locator('[data-imp="weekday"][data-d="1"]').selectOption('4');await page.locator('#import-form [type=submit]').click();
   assert.equal(await page.locator('.today-card h2').innerText(),'Грудь');
   const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('maxxxila-gym-v1')));
   assert.deepEqual(state.exercises,['Жим ногами узко']);assert.equal(state.programs.length,2);assert.equal(state.programs[1].name,'Весна');
   assert.equal(state.sessions['2026-12-14_0'].exercises[0].sets[0].w,80);assert.equal(state.plan[4][1][0][3],9);
   // File loads win until the exercise is logged; an empty weight falls back to the log.
   await page.locator('[data-action="open-workout"]').click();
   const field=(i,j,f)=>page.locator('[data-i="'+i+'"][data-j="'+j+'"][data-field="'+f+'"]');
   assert.deepEqual([await field(0,0,'w').inputValue(),await field(0,1,'w').inputValue(),await field(0,2,'r').inputValue(),await field(1,0,'w').inputValue()],['60','70','6','33']);
   await page.screenshot({path:path.join(out,'import-workout.png')});
   await page.locator('[data-done="0,0"]').click();assert.equal(await page.locator('.set.done').count(),1);
   await page.reload();assert.equal(await page.evaluate(()=>storageBlocked),false);
   // A new exercise without a weight asks for one.
   await page.locator('[data-day="4"]').click();assert.equal(await page.evaluate(()=>{const s=session();return s.exercises[0].sets[0].w;}),120);
   // Back to the earlier program and again to the imported one.
   await page.locator('nav [data-tab="settings"]').click();await page.locator('.program-item').first().scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'import-programs.png')});
   await page.locator('[data-import="use"]').first().click();assert.equal(await page.evaluate(()=>JSON.stringify(plan)),before);
   await page.locator('nav [data-tab="settings"]').click();assert.equal(await page.locator('.program-item').count(),2);
   assert.deepEqual(errors,[]);
  },
  async store(){
   const {page,errors}=await open({data:seed});const before=await page.evaluate(()=>JSON.stringify(plan));
   await load(page,text('p.txt','День 1 Верх\nЖим лёжа 3х10\nНовая штука 8 х 12\n'));
   assert.equal(await page.locator('[data-imp="n"]').nth(1).inputValue(),'8');
   await page.locator('[data-imp="mode"]').selectOption('weight');assert.equal(await page.locator('[data-imp="w"]').nth(1).inputValue(),'8');
   await page.locator('[data-imp="mode"]').selectOption('auto');
   await page.locator('[data-import="store"]').click();await page.locator('.program-item').waitFor();
   assert.equal(await page.evaluate(()=>JSON.stringify(plan)),before);assert.equal(await page.evaluate(()=>data.programs[0].fresh),true);
   await page.locator('[data-import="use"]').click();
   assert.equal(await page.evaluate(()=>{const s=session();return s.exercises.find(e=>e.name==='Новая штука').sets[0].w;}),'');
   assert.equal(await page.evaluate(()=>data.programs.some(p=>p.fresh)),false);
   // Quick log and the exercise editor know the new exercise.
   assert.deepEqual(await page.evaluate(()=>resolveName('новая штука')),['Новая штука']);
   await page.locator('nav [data-tab="settings"]').click();await page.locator('[data-import="forget"]').last().click();assert.equal(await page.locator('.program-item').count(),1);
   assert.deepEqual(errors,[]);
  },
  async newUser(){
   const {page,errors}=await open();await page.locator('#intro-form').waitFor();
   assert.ok(await page.locator('#intro-form [data-import="pick"]').isVisible());await load(page,text('p.md',MD));await page.locator('#import-form [type=submit]').click();
   assert.equal(await page.locator('#intro-form').count(),0);assert.equal(await page.evaluate(()=>data.programs.length),1);assert.deepEqual(errors,[]);
  },
  async bot(){
   const saved=[],asked=[];let gone=false;
   const api=async(r,u)=>{
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, PUT, POST'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:200,headers,body:''});
    if(u.pathname==='/api/import'){asked.push(u.search+' '+r.request().headers().authorization);return gone?r.fulfill({status:404,headers,body:'{}'}):r.fulfill({status:200,headers,contentType:'application/octet-stream',body:Buffer.from(MD)});}
    if(u.pathname==='/api/state'&&r.request().method()==='GET')return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({user:{id:'222',name:'T',legacyOwner:false},state:seed,revision:1})});
    if(u.pathname==='/api/state'){saved.push(r.request().postDataJSON().state);return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({revision:1+saved.length})});}
    return r.fulfill({status:404,headers,contentType:'application/json',body:'{}'});
   };
   const query='?import=FILE_id-123456&sig='+'a'.repeat(64)+'&name='+encodeURIComponent('Моя.md');
   const {page,errors}=await open({telegram:true,query,api});await page.locator('#import-form').waitFor();
   assert.match(asked[0],/f=FILE_id-123456&s=a{64} tma signed/);assert.equal(new URL(page.url()).search,'');assert.equal(await page.locator('[data-imp="program"]').inputValue(),'Моя');
   await page.locator('#import-form [type=submit]').click();await page.locator('.today-card').waitFor();
   await page.evaluate(()=>saveCloud());assert.equal(saved.at(-1).programs.at(-1).name,'Моя');
   const source=await fs.readFile(path.join(root,'worker/index.js'),'utf8'),{validState}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
   assert.equal(validState(saved.at(-1)),true,'the Worker accepts imported programs');
   gone=true;const second=await open({telegram:true,query,api});await second.page.locator('#notice.error',{hasText:'устарела'}).waitFor();
   assert.deepEqual([...errors,...second.errors],[]);
  }
 };
 try{
  const results=await Promise.allSettled(Object.entries(checks).map(async([name,run])=>{try{await run();}catch(e){e.message=name+': '+e.message;throw e;}}));
  const failed=results.filter(r=>r.status==='rejected');for(const f of failed)console.error(f.reason);if(failed.length){process.exitCode=1;return;}
  console.log('PASS: xlsx, docx, pdf, csv, md, txt and json import, errors, preview fixes, saving, switching programs, first loads, new users and the link from the bot.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
