// Program import without a browser: reading rules, and the bot side with signed identities.
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),context=vm.createContext({TextDecoder,URL,Blob});
vm.runInContext(fs.readFileSync(path.join(root,'import-parse.js'),'utf8')+';globalThis.P=ImportParser;',context);const P=context.P;
const plain=x=>JSON.parse(JSON.stringify(x));
const line=(s,mode)=>{const x=P.readSets(s,mode);return x&&x.sets.map(v=>v.w+'x'+v.r).join(' ');};
const days=(text,mode)=>{const r=P.parseBlocks(P.textBlocks(text),{mode});return plain(r.days.map(d=>[d.weekday,d.title,d.items.map(e=>e.name+' '+e.sets.map(s=>s.w+'x'+s.r).join(' '))]));};
const csv=text=>plain(P.parseBlocks([{table:P.csvRows(text)}]).days.map(d=>[d.weekday,d.title,d.items.map(e=>e.name+' '+e.sets.map(s=>s.w+'x'+s.r).join(' '))]));
for(const [source,expected] of [
 ['Жим 60 × 10, 62,5 × 8','60x10 62.5x8'],['Жим 3х10','0x10 0x10 0x10'],['Жим 3x8-12 60 кг','60x8 60x8 60x8'],['Жим 60 кг 3x10','60x10 60x10 60x10'],
 ['Жим 60x10x3','60x10 60x10 60x10'],['Жим 3x10x60','60x10 60x10 60x10'],['Жим 3 подхода по 10 с весом 60 кг','60x10 60x10 60x10'],['Жим 60 кг: 12/10/8','60x12 60x10 60x8'],
 ['Жим 2 подхода: 12, 10','0x12 0x10'],['Жим 60x12, 10, 8','60x12 60x10 60x8'],['Жим 4x8 @ 70','70x8 70x8 70x8 70x8'],['Выпады 40/50/60 кг','40x10 50x10 60x10'],['Жим 60 10','60x10'],
 ['Планка 3x45 сек','0x45 0x45 0x45'],['Планка 2x1 мин','0x60 0x60'],['Bench 3 sets of 5 100 kg','100x5 100x5 100x5'],['Жим 3x10 RPE 8','0x10 0x10 0x10'],['Просто текст',null]
])assert.equal(line(source),expected,source);
assert.equal(P.readSets('Жим 3x10, отдых 2 мин').rest,120);assert.equal(P.readSets('Жим 3x10 отдых 90 сек').rest,90);assert.equal(P.readSets('Жим 3x10 rest 1:30').rest,90);
// The format Max asked for, and the app's own workout log (latest workout of each kind).
assert.deepEqual(days('## Понедельник — Грудь\n- Жим: 60 × 10, 60 × 8\n- Махи: 8 × 12\n## День 2 — Спина\n- Тяга: 0 × 10, 0 × 10'),[[0,'Грудь',['Жим 60x10 60x8','Махи 8x12']],[null,'Спина',['Тяга 0x10 0x10']]]);
assert.deepEqual(days('## 2026-12-14 — Грудь\n- Жим: 60 × 10\n\n## 2026-12-21 — Грудь\n- Махи: 8 × 12\n- Планка (секунды): 5 × 60 s'),[[0,'Грудь',['Махи 8x12','Планка (секунды) 5x60']]]);
assert.deepEqual(days('Программа\n\nДень 1. Верх\n1. Жим лёжа 3x10\n2) Гиперэкстензия\n\nПт: Присед 5x5 100 кг, Икры 3x15'),[[null,'Верх',['Жим лёжа 0x10 0x10 0x10','Гиперэкстензия 0x10 0x10 0x10']],[4,'Тренировка 2',['Присед 100x5 100x5 100x5 100x5 100x5','Икры 0x15 0x15 0x15']]]);
assert.deepEqual(days('Неделя 1\nПн\nЖим 3x10\nНеделя 2\nПн\nЖим 5x5'),[[0,'Тренировка 1',['Жим 0x10 0x10 0x10']]]);
assert.deepEqual(days('Пн\nЖим 8x12','weight'),[[0,'Тренировка 1',['Жим 8x12']]]);
assert.deepEqual(csv('Date;Workout Name;Exercise Name;Set Order;Weight;Reps\n2026-12-01 10:00:00;Push;Bench;1;60;10\n2026-12-01 10:00:00;Push;Bench;2;62,5;8'),[[1,'Push',['Bench 60x10 62.5x8']]]);
assert.deepEqual(csv('Грудь,,,\nЖим,3,10,60\nСпина,,,\nТяга,2x10,50 кг,'),[[null,'Грудь',['Жим 60x10 60x10 60x10']],[null,'Спина',['Тяга 50x10 50x10']]]);
assert.deepEqual(csv('Пн,Ср\nЖим 2x10 60кг,Присед 2x5\nМахи 2x12,'),[[0,'Тренировка 1',['Жим 60x10 60x10','Махи 0x12 0x12']],[2,'Тренировка 2',['Присед 0x5 0x5']]]);
const backup={sessions:{},plan:Array.from({length:7},(_,i)=>i===2?['Ноги',[['Присед',100,3,5,180],['Жим ногами',120,2,8,90,{at:'2026-12-01T00:00:00Z',sets:[[100,10],[120,8]]}]]]:['Отдых',[]])};
assert.deepEqual(plain(P.parseJSON(JSON.stringify(backup)).days.map(d=>[d.weekday,d.title,d.items.map(e=>e.sets.map(s=>s.w+'x'+s.r).join(' '))])),[[2,'Ноги',['100x5 100x5 100x5','100x10 120x8']]]);
assert.equal(P.parseJSON(JSON.stringify({days:[{day:'Monday',title:'Push',exercises:[{name:'Bench',sets:3,reps:'8-12',weight:60}]}]})).days[0].title,'Push');
// Hostile input must finish quickly.
for(const s of ['1x'.repeat(20000),'9 '.repeat(20000),'- '.repeat(20000),'('.repeat(20000),'отдых '.repeat(5000)]){const t=Date.now();P.parseBlocks(P.textBlocks(s));assert.ok(Date.now()-t<2000,'slow: '+s.slice(0,8)+' '+(Date.now()-t));}

(async()=>{
 const source=fs.readFileSync(path.join(root,'worker/index.js'),'utf8'),worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
 const env={BOT_TOKEN:'test-token',WEBHOOK_SECRET:'hook',DB:{prepare:()=>({bind:()=>({run:async()=>({}),first:async()=>null,all:async()=>({results:[]})})})}};
 let sent=[],size=100;
 global.fetch=async(url,options)=>{
  if(url.startsWith('https://api.telegram.org/file/bottest-token/'))return new Response('## Пн\n- Жим: 60 × 10');
  const method=url.split('/').at(-1),body=JSON.parse(options.body);if(method==='sendMessage')sent.push(body);
  if(method==='getFile')return body.file_id==='OLD_file_id_1'?Response.json({ok:false,error_code:400},{status:400}):Response.json({ok:true,result:{file_path:'documents/file_1.md',file_size:size}});
  return Response.json({ok:true,result:true});
 };
 const hook=document=>worker.fetch(new Request('https://w.test/webhook',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'hook'},body:JSON.stringify({message:{chat:{id:5,type:'private'},from:{id:5,language_code:'ru'},document}})}),env);
 const auth=id=>{const p=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})}),check=[...p].sort(([a],[b])=>a<b?-1:1).map(x=>x.join('=')).join('\n');p.set('hash',crypto.createHmac('sha256',crypto.createHmac('sha256','WebAppData').update('test-token').digest()).update(check).digest('hex'));return p.toString();};
 const get=(q,id)=>worker.fetch(new Request('https://w.test/api/import?'+q,{headers:id?{Authorization:'tma '+auth(id),Origin:'https://maxxxila.github.io'}:{}}),env);
 const link=()=>new URL(sent.at(-1).reply_markup.inline_keyboard[0][0].web_app.url),query=u=>new URLSearchParams({f:u.searchParams.get('import'),s:u.searchParams.get('sig')});
 assert.equal((await hook({file_id:'FILE_id-123456',file_name:'Моя программа.md',file_size:100})).status,200);
 const url=link();assert.equal(url.searchParams.get('name'),'Моя программа.md');assert.equal(url.searchParams.get('import'),'FILE_id-123456');
 const ok=await get(query(url),5);assert.equal(ok.status,200);assert.match(await ok.text(),/Жим: 60/);assert.equal(ok.headers.get('Access-Control-Allow-Origin'),'https://maxxxila.github.io');
 assert.equal((await get(query(url),6)).status,403,'another user');assert.equal((await get(query(url))).status,401,'no identity');
 const forged=query(url);forged.set('f','OTHER_file_id_9');assert.equal((await get(forged,5)).status,403,'other file');
 size=50*1024*1024;assert.equal((await get(query(url),5)).status,413);size=100;
 await hook({file_id:'OLD_file_id_1',mime_type:'application/pdf'});assert.equal(link().searchParams.get('name'),'program.pdf');assert.equal((await get(query(link()),5)).status,404);
 for(const [doc,re] of [[{file_id:'FILE_id-123456',file_name:'a.exe'},/не прочитаю/],[{file_id:'FILE_id-123456',file_name:'a.pdf',file_size:11*1024*1024},/слишком большой/]]){await hook(doc);assert.match(sent.at(-1).text,re);assert.equal(sent.at(-1).reply_markup,undefined);}
 console.log('PASS: text, table and JSON reading rules, hostile input, bot file replies, signed links, other users and expired files.');
})().catch(e=>{console.error(e);process.exitCode=1;});
