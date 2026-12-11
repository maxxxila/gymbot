const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const store=new Map(),rows=new Map();let coachCalls=0;
const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const legacy={sessions:{'2026-12-07_0':{date:'2026-12-07',day:0,exercises:[{name:'PRIVATE LEGACY',t:90,sets:[{w:61,r:7,done:true}]}]}}};
store.set('maxxxila-gym-v1',JSON.stringify(legacy));
class Element{
 constructor(){this.dataset={};this.style={};this.classList={toggle(){},add(){},remove(){},contains(){return false;}};this.events={};this.hidden=true;this.innerHTML='';}
 addEventListener(type,fn){(this.events[type]??=[]).push(fn);}querySelector(){return null;}querySelectorAll(){return [];}prepend(){}append(){}remove(){}setAttribute(){}getAttribute(){return null;}showModal(){this.open=true;}close(){this.open=false;}
}
function instance(id,fixture={}){
 const elements=new Map();const el=s=>{if(!elements.has(s))elements.set(s,new Element());return elements.get(s);};
 const document={querySelector:el,querySelectorAll:()=>[],createElement:()=>new Element(),events:{},addEventListener(type,fn){(this.events[type]??=[]).push(fn);},documentElement:{dataset:{},lang:'ru'},body:{dataset:{},classList:{toggle(){}}},hidden:false};
 const counters={beeps:0,vibrations:0},context={document,localStorage:storage,location:{search:''},console,URL,URLSearchParams,AbortSignal,Blob,Number,JSON,Set,Map,Math,Intl,Date:class extends Date{constructor(...args){super(...(args.length?args:[Date.UTC(2026,11,7,10)]));}static now(){return Date.UTC(2026,11,7,10);}},setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},navigator:{vibrate(){counters.vibrations++;}},confirm:()=>true,FormData:class{constructor(target){this.values=target.values;}get(k){return this.values[k]??null;}getAll(k){return this.values[k]??[];}has(k){return this.values[k]!==undefined;}}};
 context.window=context;context.addEventListener=()=>{};context.scrollTo=()=>{};
 context.AudioContext=class{state='running';currentTime=0;destination={};resume(){return Promise.resolve();}createOscillator(){counters.beeps++;return {frequency:{},connect(){},start(){},stop(){}};}createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}};
 context.Telegram={WebApp:{initData:'test-init-'+id,initDataUnsafe:{user:{id,username:fixture.username}},ready(){},expand(){},BackButton:{onClick(){},show(){},hide(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){counters.vibrations++;}}}};
 context.fetch=async(url,options)=>{
  if(fixture.offline)throw Error('offline');
  assert.equal(options.headers.Authorization,'tma test-init-'+id);
  if(url.endsWith('/api/coach')){coachCalls++;return Response.json({answer:'Answer',sources:[]});}
  const row=rows.get(id)||{revision:0,state:null};
  if(!options.method)return Response.json({...row,user:{id:String(id),name:'Test',legacyOwner:id===111||fixture.owner===true}});
  const body=JSON.parse(options.body);if(body.revision!==row.revision)return Response.json({error:'conflict',...row},{status:409});
  rows.set(id,{state:body.state,revision:row.revision+1});return Response.json({revision:row.revision+1});
 };
 vm.createContext(context);
 for(const file of ['program.js','app.js','features.js','plan.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 return {context,el,counters,run:code=>vm.runInContext(code,context)};
}
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const a=instance(777);await tick();await tick();
 const T=(name,sets,n,r,cfg)=>a.run('JSON.stringify(progressionTarget('+JSON.stringify(name)+','+JSON.stringify(sets.map(([w,r])=>({w,r,done:true})))+','+n+','+r+(cfg?','+JSON.stringify(cfg):'')+'))');
 // Max's real week (2026-12-07…11): nothing should jump yet.
 assert.equal(T('Жим штанги лёжа',[[60,8],[60,8],[60,8]],3,8),'null');
 assert.equal(T('Жим ногами',[[60,8],[80,10],[120,10],[120,10]],3,10),'null');
 assert.equal(T('Румынская тяга',[[40,10],[80,5],[60,10]],3,10),'null');
 assert.equal(T('Махи в стороны',[[8,12],[8,12],[8,12],[10,8]],4,12),'null');
 assert.equal(T('Вертикальная тяга Бамстеда',[[45,8],[60,10],[60,10]],3,10),'null');
 // Top of the range reached in every working set.
 assert.equal(T('Жим штанги лёжа',[[60,10],[60,10],[60,11]],3,8),'{"from":60,"to":62.5}');
 assert.equal(T('Жим ногами',[[60,8],[80,10],[120,12],[120,12]],3,10),'{"from":120,"to":122.5}');
 assert.equal(T('Жим гантелей в наклоне',[[26,10],[26,10],[26,10]],3,8),'{"from":26,"to":28}');
 assert.equal(T('Махи в стороны',[[8,14],[8,14],[8,14]],3,12),'{"from":8,"to":9}');
 assert.equal(T('Молоточки',[[14,14],[14,14]],2,12),'{"from":14,"to":15}');
 assert.equal(T('Шраги',[[25,14],[25,14]],2,12),'{"from":25,"to":27.5}');
 assert.equal(T('Жим штанги лёжа',[[60,10],[60,10],[60,10]],3,8,{enabled:true,step:1.25,dumbbell:2,reps:2}),'{"from":60,"to":61.25}');
 assert.equal(T('Жим штанги лёжа',[[60,10],[60,10],[60,10]],3,8,{enabled:false,step:2.5,dumbbell:2,reps:2}),'null');
 assert.equal(T('Планка (секунды)',[[0,90],[0,90]],2,60),'null');
 assert.equal(T('Жим штанги лёжа',[[60,10]],3,8),'null');
 // Session integration keeps the pyramid's warm-up sets.
 a.run('day=0;plan[0]=["Ноги",[["Жим ногами",120,3,10,180],["Икры",40,3,15,90]]];data.profile={level:"experienced",goal:"muscle",days:3,adaptive:false};data.sessions={"2026-11-30_0":{date:"2026-11-30",day:0,exercises:[{name:"Жим ногами",t:180,sets:[{w:60,r:8,done:true},{w:80,r:10,done:true},{w:120,r:12,done:true},{w:120,r:12,done:true}]},{name:"Икры",t:90,sets:[{w:40,r:15,done:true},{w:40,r:15,done:true},{w:40,r:15,done:true}]}]}}');
 const s=JSON.parse(a.run('JSON.stringify(session())'));
 assert.deepEqual(s.exercises[0].sets.map(v=>[v.w,v.r]),[[60,8],[80,10],[122.5,10]]);
 assert.deepEqual(s.exercises[0].up,{from:120,to:122.5});
 assert.deepEqual(s.exercises[1].sets.map(v=>[v.w,v.r]),[[40,15],[40,15],[40,15]]);assert.equal(s.exercises[1].up,undefined);
 assert.match(a.run('exerciseHTML(session().exercises[0],0)'),/progress-note[\s\S]*122,5/);
 a.run('keepWeight(0)');assert.deepEqual(JSON.parse(a.run('JSON.stringify(session().exercises[0].sets.map(v=>v.w))')),[60,80,120]);assert.equal(a.run('session().exercises[0].up'),undefined);
 assert.ok(a.run('Object.keys(data.sessions).includes(sessionId())'));
 // Settings: fractional steps with a comma; invalid input rejected.
 a.run('navigate("settings")');assert.match(a.el('#app').innerHTML,/Прогрессия весов/);
 const fields={'#prog-step':{value:'1,25'},'#prog-dumbbell':{value:'2'},'#prog-reps':{value:'3'},'#prog-enabled':{checked:true},'#prog-error':{textContent:''}};
 a.run('app').querySelector=s=>fields[s]||null;a.run('saveProgression()');
 assert.deepEqual(JSON.parse(a.run('JSON.stringify(data.progression)')),{enabled:true,step:1.25,dumbbell:2,reps:3});
 fields['#prog-step'].value='0';a.run('saveProgression()');assert.match(fields['#prog-error'].textContent,/Шаг/);assert.equal(a.run('data.progression.step'),1.25);
 assert.equal(a.run('validateBackup({...snapshot(),progression:{enabled:true,step:-1,dumbbell:2,reps:2}})'),false);
 // Coach-changed weights apply to the next workout, then a banner can be dismissed or reverted.
 const b=instance(888);await tick();await tick();
 b.run('day=(new Date().getDay()+6)%7;const prev=Array.from({length:7},()=>["Отдых",[]]);prev[day]=["Грудь",[["Жим штанги лёжа",60,3,8,180]]];const next=JSON.parse(JSON.stringify(prev));next[day]=["Грудь",[["Жим штанги лёжа",62.5,4,6,180],["Отжимания",0,3,15,60]]];mutate(d=>{d.sessions={"2026-11-30_0":{date:"2026-11-30",day,exercises:[{name:"Жим штанги лёжа",t:180,sets:[{w:60,r:8,done:true},{w:60,r:8,done:true},{w:60,r:8,done:true}]}]}};d.sessions["2026-11-30_0"].day=day;d.plan=next;d.coachPlan={by:"111",name:"Coach",at:"2026-12-06T10:00:00.000Z",previous:prev};});plan=clone(data.plan);');
 b.run('for(const k of Object.keys(data.sessions)){const s=data.sessions[k];delete data.sessions[k];data.sessions[s.date+"_"+s.day]=s;}');
 const cs=JSON.parse(b.run('JSON.stringify(session())'));
 assert.deepEqual(cs.exercises[0].sets.map(v=>[v.w,v.r]),[[62.5,6],[62.5,6],[62.5,6],[62.5,6]]);assert.equal(cs.exercises[0].coach,true);
 assert.match(b.run('homeHTML()'),/Coach обновил\(а\) твою программу[\s\S]*Вернуть прежнюю/);
 b.run('coachSeen()');assert.equal(b.run('data.coachPlan.seen'),true);assert.doesNotMatch(b.run('homeHTML()'),/coach-banner/);
 b.run('data.coachPlan.seen=false;coachRevert()');assert.equal(b.run('plan[day][1][0][1]'),60);assert.equal(b.run('data.coachPlan'),undefined);
 // Sync keeps a remote coach change while local sessions changed.
 assert.equal(b.run('mergeStates({sessions:{},plan:1},{sessions:{x:1},plan:1},{sessions:{},plan:2,coachPlan:{by:"1"}}).coachPlan.by'),'1');
 console.log('PASS: double progression on real pyramids/drops/dumbbells/fractional steps, warm-ups kept, keep-weight undo, settings validation, coach weights, banner dismiss/revert and sync merge.');
})().catch(e=>{console.error(e);process.exitCode=1;});
