const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {createHmac,webcrypto}=require('node:crypto');
const {spawnSync}=require('node:child_process');
global.crypto=webcrypto;
const dbFile=path.join(os.tmpdir(),'maxrep-accounts-'+process.pid+'.sqlite');
const python=`import json,sqlite3,sys
x=json.load(sys.stdin)
c=sqlite3.connect(x['file'])
c.row_factory=sqlite3.Row
out=[]
with c:
 for s in x['statements']:
  q=c.execute(s['sql'],s.get('params',[]))
  rows=[dict(r) for r in q.fetchall()] if q.description else []
  out.append({'results':rows,'meta':{'changes':max(0,q.rowcount)}})
c.close()
print(json.dumps(out))`;
function execute(statements){const result=spawnSync('python',['-c',python],{input:JSON.stringify({file:dbFile,statements}),encoding:'utf8'});if(result.status!==0)throw Error(result.stderr);return JSON.parse(result.stdout);}
class Statement{constructor(sql,params=[]){this.sql=sql;this.params=params;}bind(...params){return new Statement(this.sql,params);}async run(){return execute([this])[0];}async first(){return execute([this])[0].results[0]||null;}async all(){return execute([this])[0];}}
const db={prepare:sql=>new Statement(sql),batch:async statements=>execute(statements)};
const token='test-token',now=Math.floor(Date.now()/1000);
function signed(id,extra={}){const p=new URLSearchParams({auth_date:String(now),user:JSON.stringify({id,first_name:'User '+id,username:id===111?'maxxxila':'other'}),...extra});const check=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');const key=createHmac('sha256','WebAppData').update(token).digest();p.set('hash',createHmac('sha256',key).update(check).digest('hex'));return p.toString();}
const state=name=>({sessions:{'2026-12-07_0':{date:'2026-12-07',day:0,exercises:[{name,t:90,sets:[{w:60,r:4,done:true}]}]}},preferences:{lang:'ru',size:'normal',restAlert:'sound'}});
(async()=>{
 for(const sql of fs.readFileSync(path.join(__dirname,'../worker/schema.sql'),'utf8').split(';').map(x=>x.trim()).filter(Boolean))execute([{sql}]);
 const source=fs.readFileSync(path.join(__dirname,'../worker/index.js'),'utf8');
 const module=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 for(const days of [1,3,6,7]){
  const profile={level:'beginner',goal:'general',days,adaptive:true,weekdays:Array.from({length:days},(_,i)=>i)};
  assert.equal(module.validState({...state('Schedule'),profile}),true);
  assert.equal(module.validState({...state('Schedule'),profile:{...profile,weekdays:[...profile.weekdays,0]}}),false);
 }
 for(const weekdays of [[1,1,2],[1,2,7],[1,2,-1],[1,2,2.5]])assert.equal(module.validState({...state('Invalid'),profile:{level:'beginner',goal:'general',days:3,adaptive:true,weekdays}}),false);
 assert.equal(module.validState({...state('Legacy'),profile:{level:'experienced',goal:'strength',days:5,adaptive:true}}),true);
 const worker=module.default,env={BOT_TOKEN:token,DB:db};
 async function call(route,id=111,method='GET',body,auth=signed(id),origin='https://maxxxila.github.io'){
  return worker.fetch(new Request('https://maxrep.test'+route,{method,headers:{Origin:origin,Authorization:'tma '+auth,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),env);
 }
 assert.equal((await call('/api/state')).status,200);
 assert.equal((await (await call('/api/state')).json()).user.legacyOwner,true);
 assert.equal((await call('/api/state',111,'GET',null,signed(111,{auth_date:String(now-50000)}))).status,401);
 assert.equal((await call('/api/state',111,'GET',null,signed(111,{auth_date:String(now+1000)}))).status,401);
 assert.equal((await call('/api/state',111,'GET',null,signed(111)+'&user={}')).status,401);
 assert.equal((await call('/api/state',111,'GET',null,signed(111).replace('User+111','Forged'))).status,401);
 assert.equal((await call('/api/state',111,'GET',null,signed(111),'https://evil.test')).status,403);
 const hosted=await call('/api/state',111,'GET',null,signed(111),'https://maxxxilagymbot.tutov-bim.workers.dev');
 assert.equal(hosted.status,200);assert.equal(hosted.headers.get('Access-Control-Allow-Origin'),'https://maxxxilagymbot.tutov-bim.workers.dev');
 assert.equal((await call('/api/state',111,'PUT',{revision:0,state:state('Alice bench')})).status,200);
 assert.equal((await call('/api/state',222,'PUT',{revision:0,state:state('Bob row')})).status,200);
 const alice=await (await call('/api/state?user_id=222',111)).json();assert.equal(alice.state.sessions['2026-12-07_0'].exercises[0].name,'Alice bench');
 const bob=await (await call('/api/state',222)).json();assert.equal(bob.state.sessions['2026-12-07_0'].exercises[0].name,'Bob row');assert.equal(bob.user.legacyOwner,false);
 const scheduled={...state('Private schedule'),profile:{level:'beginner',goal:'general',days:7,weekdays:[0,1,2,3,4,5,6],adaptive:true}};
 assert.equal((await call('/api/state',333,'PUT',{revision:0,state:scheduled})).status,200);
 assert.deepEqual((await (await call('/api/state',333)).json()).state,scheduled);
 assert.equal((await call('/api/state',333,'PUT',{revision:1,state:{...scheduled,profile:{...scheduled.profile,weekdays:[0,1,2,3,4,5,5]}}})).status,400);
 assert.equal((await call('/api/state',111,'PUT',{revision:0,state:state('overwrite')})).status,409);
 assert.equal((await call('/api/state',111,'PUT',{revision:1,state:{...state('x'),apiKey:'do-not-store'}})).status,400);
 assert.equal((await call('/api/state',111,'PUT',{revision:1,state:{sessions:{'2026-02-30_0':{date:'2026-02-30',day:0,exercises:[]}}}})).status,400);
 assert.equal((await call('/api/state',111,'PUT',{revision:1,state:{sessions:{}}})).status,200);
 const backups=await (await call('/api/backups',111)).json();assert.equal(backups.backups[0].state.sessions['2026-12-07_0'].exercises[0].name,'Alice bench');
 assert.equal((await (await call('/api/backups',222)).json()).backups.length,0);
 const calls=[];global.fetch=async(url,options)=>{calls.push({url,options,payload:JSON.parse(options.body)});return Response.json({output:[{type:'message',content:[{type:'output_text',text:'Your own records only.',annotations:[{type:'url_citation',url:'https://acsm.org/',title:'ACSM'}]}]}]});};
 const answer=await call('/api/coach',222,'POST',{apiKey:'sk-test-bob-1234567890',question:'Review my workout',lang:'en',web:true});assert.equal(answer.status,200);assert.equal((await answer.json()).sources[0].title,'ACSM');
 assert.equal(calls.length,1);assert.match(calls[0].payload.input,/Bob row/);assert.ok(!calls[0].payload.input.includes('Alice'));assert.equal(calls[0].payload.store,false);assert.equal(calls[0].options.headers.Authorization,'Bearer sk-test-bob-1234567890');
 assert.deepEqual(calls[0].payload.tools[0].filters.allowed_domains,['acsm.org','exerciseismedicine.org','pubmed.ncbi.nlm.nih.gov','nhs.uk','acefitness.org']);
 assert.equal((await call('/api/coach',111,'POST',{question:'No key',lang:'ru'})).status,400);assert.equal(calls.length,1);
 const stats=await module.usageStats(env);
 assert.equal(stats.app.total,3);assert.equal(stats.app.active7,3);assert.equal(stats.accounts,3);assert.equal(stats.trainingDays,2);assert.equal(stats.workouts,2);
 assert.equal(module.isAdmin(env,{id:111,username:'maxxxila'}),true);assert.equal(module.isAdmin(env,{id:222,username:'other'}),false);
 assert.equal(module.isAdmin({ADMIN_IDS:'222'},{id:111,username:'maxxxila'}),false);assert.equal(module.isAdmin({ADMIN_IDS:'5, 222'},{id:222}),true);
 const sent=[];global.fetch=async(url,options)=>{sent.push(JSON.parse(options.body));return Response.json({ok:true,result:true});};
 const hookEnv={...env,WEBHOOK_SECRET:'hook'};
 const hook=(from,text)=>worker.fetch(new Request('https://maxrep.test/webhook',{method:'POST',headers:{'X-Telegram-Bot-Api-Secret-Token':'hook','Content-Type':'application/json'},body:JSON.stringify({message:{chat:{id:from.id,type:'private'},from,text}})}),hookEnv);
 assert.equal((await hook({id:222,username:'other'},'/stats')).status,200);assert.ok(!sent.at(-1).text.includes('статистика'));
 assert.equal((await hook({id:111,username:'maxxxila'},'/stats')).status,200);assert.match(sent.at(-1).text,/Приложение.*всего 3/);assert.match(sent.at(-1).text,/Бот: всего 2/);
 // Social: friends by invite, summaries only; coach sees workouts only after the trainee accepts.
 const inv=await (await call('/api/social/invite',111,'POST',{kind:'friend'})).json();assert.match(inv.code,/^[a-z0-9]{9}$/);
 assert.equal((await (await call('/api/social/invite',111,'POST',{kind:'friend'})).json()).code,inv.code);
 const peek=await (await call('/api/social/invite?code='+inv.code,222)).json();assert.equal(peek.kind,'friend');assert.equal(peek.user.name,'User 111');
 assert.equal((await call('/api/social/accept',111,'POST',{code:inv.code})).status,400);
 assert.equal((await call('/api/social/accept',222,'POST',{code:'nosuchcode'})).status,404);
 assert.equal((await call('/api/social/accept',222,'POST',{code:inv.code})).status,200);
 let social=await (await call('/api/social',111)).json();assert.equal(social.friends.length,1);assert.equal(social.friends[0].id,'222');assert.equal(social.friends[0].days,1);assert.equal(social.friends[0].workouts,1);assert.ok(!('sessions' in social.friends[0]));
 assert.equal((await (await call('/api/social',222)).json()).friends[0].id,'111');
 assert.equal((await call('/api/social/profile',111,'PUT',{ring:'gold',badges:7})).status,200);
 assert.equal((await call('/api/social/profile',111,'PUT',{ring:'<script>',badges:7})).status,400);
 assert.equal((await (await call('/api/social',222)).json()).friends[0].ring,'gold');
 assert.equal((await call('/api/social/trainee?id=222',111)).status,403);
 const coachInv=await (await call('/api/social/invite',111,'POST',{kind:'coach'})).json();assert.notEqual(coachInv.code,inv.code);
 assert.equal((await call('/api/social/accept',333,'POST',{code:coachInv.code})).status,200);
 social=await (await call('/api/social',111)).json();assert.equal(social.trainees.length,1);assert.equal(social.trainees[0].id,'333');
 assert.equal((await (await call('/api/social',333)).json()).coaches[0].id,'111');
 const view=await (await call('/api/social/trainee?id=333',111)).json();assert.equal(view.sessions[0].exercises[0].name,'Private schedule');
 assert.equal((await call('/api/social/trainee?id=111',333)).status,403);
 // Coach edits the trainee's program (0.7.0).
 assert.equal(view.revision,1);assert.ok(Array.isArray(view.plan)||view.plan===null);
 const coachPlan=Array.from({length:7},(_,i)=>i===0?['Грудь',[['Жим штанги лёжа',62.5,3,8,180]]]:['Отдых',[]]);
 assert.equal((await call('/api/social/trainee/plan?id=333',222,'PUT',{revision:1,plan:coachPlan})).status,403);
 assert.equal((await call('/api/social/trainee/plan?id=333',111,'PUT',{revision:1,plan:[['x',[]]]})).status,400);
 const stale=await call('/api/social/trainee/plan?id=333',111,'PUT',{revision:7,plan:coachPlan});assert.equal(stale.status,409);assert.equal((await stale.json()).revision,1);
 sent.length=0;
 const put=await call('/api/social/trainee/plan?id=333',111,'PUT',{revision:1,plan:coachPlan});assert.equal(put.status,200);assert.equal((await put.json()).revision,2);
 assert.equal(String(sent.at(-1).chat_id),'333');assert.match(sent.at(-1).text,/обновил/);
 const traineeState=await (await call('/api/state',333)).json();assert.equal(traineeState.revision,2);assert.deepEqual(traineeState.state.plan,coachPlan);
 assert.equal(traineeState.state.coachPlan.by,'111');assert.equal(traineeState.state.coachPlan.name,'User 111');assert.deepEqual(traineeState.state.sessions,scheduled.sessions);
 assert.equal(module.validState(traineeState.state),true);
 assert.equal((await call('/api/state',333,'PUT',{revision:2,state:{...traineeState.state,coachPlan:{...traineeState.state.coachPlan,seen:true},progression:{enabled:true,step:1.25,dumbbell:2,reps:2}}})).status,200);
 assert.equal(module.validState({...traineeState.state,progression:{enabled:true,step:0,dumbbell:2,reps:2}}),false);
 assert.equal(module.validState({...traineeState.state,progression:{enabled:true,step:2.5,dumbbell:2,reps:2,extra:1}}),false);
 assert.equal(module.validState({...traineeState.state,coachPlan:{by:'x',name:'',at:'now'}}),false);
 assert.equal((await call('/api/social/coach?id=111',333,'DELETE')).status,200);
 assert.equal((await call('/api/social/trainee?id=333',111)).status,403);
 assert.equal((await call('/api/social/friend?id=111',222,'DELETE')).status,200);
 assert.equal((await (await call('/api/social',111)).json()).friends.length,0);
 // Exports: a document in the verified user's own chat only (0.8.1).
 const docs=[];let botReply={ok:true,result:{}};
 global.fetch=async(url,options)=>{docs.push({url,form:options.body});return Response.json(botReply,{status:botReply.error_code||200});};
 const file={name:'MAXREP-2026-12-22.md',content:'## Спина\n- Тяга: 60 × 10'};
 assert.equal((await call('/api/export',222,'POST',{...file,chat_id:111})).status,200);
 assert.equal(docs.length,1);assert.ok(docs[0].url.endsWith('/sendDocument'));assert.equal(docs[0].form.get('chat_id'),'222');
 assert.equal(docs[0].form.get('document').name,file.name);assert.equal(await docs[0].form.get('document').text(),file.content);
 for(const bad of [{...file,name:'../x.md'},{...file,name:'x.html'},{...file,content:''},{name:file.name}])assert.equal((await call('/api/export',222,'POST',bad)).status,400);
 assert.equal((await call('/api/export',222,'POST',file,'forged')).status,401);assert.equal(docs.length,1);
 for(const [code,description] of [[403,'Forbidden: bot was blocked by the user'],[400,'Bad Request: chat not found']]){botReply={ok:false,error_code:code,description};const r=await call('/api/export',222,'POST',file);assert.equal(r.status,409);assert.equal((await r.json()).error,'no_chat');}
 botReply={ok:false,error_code:500,description:'x'};assert.equal((await call('/api/export',222,'POST',file)).status,502);
 console.log('PASS: real SQLite, signed Telegram identities, tampering/expiry/origin rejection, two-user isolation, revision conflicts, retained backups, optional BYOK coach and private context, admin-only usage stats, friends/coach invites and access checks.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{try{fs.unlinkSync(dbFile);}catch{}});

