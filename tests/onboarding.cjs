const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const store=new Map(),rows=new Map();
const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
let clock=Date.UTC(2026,11,8,10);
class Element{
 constructor(){this.dataset={};this.style={};this.classList={toggle(){},add(){},remove(){},contains(){return false;}};this.events={};this.hidden=true;this.innerHTML='';}
 addEventListener(type,fn){(this.events[type]??=[]).push(fn);}querySelector(){return null;}querySelectorAll(){return [];}prepend(){}append(){}remove(){}setAttribute(){}getAttribute(){return null;}showModal(){this.open=true;}close(){this.open=false;}
}
function instance(id,fixture={}){
 const elements=new Map();const el=s=>{if(!elements.has(s))elements.set(s,new Element());return elements.get(s);};
 const document={querySelector:el,querySelectorAll:()=>[],createElement:()=>new Element(),events:{},addEventListener(type,fn){(this.events[type]??=[]).push(fn);},documentElement:{dataset:{},lang:'ru'},body:{dataset:{},classList:{toggle(){}}},hidden:false};
 const counters={beeps:0,vibrations:0},context={document,localStorage:storage,location:{search:''},console,URL,URLSearchParams,AbortSignal,Blob,Number,JSON,Set,Map,Math,Intl,Date:class extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}},setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},navigator:{vibrate(){counters.vibrations++;}},confirm:()=>true,FormData:class{constructor(target){this.values=target.values;}get(k){return this.values[k]??null;}getAll(k){return this.values[k]??[];}has(k){return this.values[k]!==undefined;}}};
 context.window=context;context.addEventListener=()=>{};context.scrollTo=()=>{};
 context.AudioContext=class{state='running';currentTime=0;destination={};resume(){return Promise.resolve();}createOscillator(){counters.beeps++;return {frequency:{},connect(){},start(){},stop(){}};}createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}};
 context.Telegram={WebApp:{initData:'test-init-'+id,initDataUnsafe:{user:{id,username:fixture.username}},ready(){},expand(){},BackButton:{onClick(){},show(){},hide(){}},HapticFeedback:{impactOccurred(){},notificationOccurred(){counters.vibrations++;}}}};
 context.fetch=async(url,options)=>{
  if(fixture.offline)throw Error('offline');
  assert.equal(options.headers.Authorization,'tma test-init-'+id);
  const row=rows.get(id)||{revision:0,state:null};
  if(!options.method)return Response.json({...row,user:{id:String(id),name:'Test',legacyOwner:id===111||fixture.owner===true}});
  const body=JSON.parse(options.body);if(body.revision!==row.revision)return Response.json({error:'conflict',...row},{status:409});
  rows.set(id,{state:body.state,revision:row.revision+1});return Response.json({revision:row.revision+1});
 };
 vm.createContext(context);
 for(const file of ['program.js','app.js','features.js','plan.js','auto.js','onboarding.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 return {context,el,counters,run:code=>vm.runInContext(code,context)};
}
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const J=(x,code)=>JSON.parse(x.run('JSON.stringify('+code+')')??'null');
 const shown=x=>/intro-form/.test(x.run('homeHTML()'));
 // ---- Programs for every experience, goal and number of days ----
 const a=instance(777);
 assert.equal(shown(a),false,'waits for the server');
 await tick();await tick();assert.equal(shown(a),true,'new account');
 for(const level of ['beginner','experienced'])for(const goal of ['general','muscle','strength'])for(let days=1;days<=7;days++){
  const weekdays=Array.from({length:days},(_,i)=>i),label=[level,goal,days].join(' ');
  const p=J(a,'buildProgram('+JSON.stringify({level,goal,days,weekdays,adaptive:true})+')');
  assert.equal(a.run('validPlan('+JSON.stringify(p)+')'),true,label);
  assert.deepEqual(p.flatMap((d,i)=>d[1].length?[i]:[]),weekdays,label);
  const hits={chest:0,back:0,legs:0};
  for(const [title,rows] of p){
   if(!rows.length)continue;
   assert.ok(rows.length>=5&&rows.length<=6,label);assert.ok(a.run('Boolean(dict['+JSON.stringify(title)+'])'),title);
   assert.equal(new Set(rows.map(r=>r[0])).size,rows.length,label);
   const groups=new Set();
   for(const [name,w] of rows){
    assert.equal(w,0);const item=J(a,'catalogItem('+JSON.stringify(name)+')');
    assert.ok(item||a.run('timed('+JSON.stringify(name)+')'),'proven exercise: '+name);
    if(level==='beginner')assert.equal(a.run('needsInstructor('+JSON.stringify(name)+')')||Boolean(item?.advanced),false,name);
    if(item)groups.add({press:'chest',incline:'chest',pulldown:'back',row:'back',squat:'legs',hinge:'legs'}[item.group]);
   }
   for(const g in hits)if(groups.has(g))hits[g]++;
  }
  if(days>1&&days<7)for(const g in hits)assert.ok(hits[g]>=2,label+' '+g+' '+hits[g]);
 }
 const titles=(level,days)=>J(a,'buildProgram('+JSON.stringify({level,goal:'muscle',days,weekdays:Array.from({length:days},(_,i)=>i)})+').filter(d=>d[1].length).map(d=>d[0])');
 assert.deepEqual(titles('beginner',3),['Всё тело A','Всё тело B','Всё тело A']);
 assert.deepEqual(titles('experienced',3),['Верх','Низ','Всё тело']);
 assert.deepEqual(titles('experienced',4),['Верх A','Низ A','Верх B','Низ B']);
 // ---- Submitting: Tuesday, so the nearest workout is chosen ----
 const change=(x,name,value,checked=[])=>{const el={textContent:'',innerHTML:''},form={querySelector:()=>el,querySelectorAll:s=>s.includes(':checked')?checked.map(v=>({value:String(v)})):[]};for(const fn of x.el('#app').events.change)fn({target:{id:'',dataset:{},name,value,closest:()=>form}});return el;};
 const submit=async x=>{for(const fn of x.el('#app').events.submit)await fn({target:{id:'intro-form'},preventDefault(){}});};
 change(a,'level','experienced');change(a,'goal','strength');change(a,'introDay','',[]);await submit(a);assert.equal(a.run('data.profile'),undefined,'no days');
 change(a,'introDay','',[0,1,2,3,4,5,6]);await submit(a);assert.equal(a.run('data.profile'),undefined,'no rest day');
 change(a,'introDay','',[0,2,4,6]);await submit(a);
 assert.deepEqual(J(a,'data.profile'),{level:'experienced',goal:'strength',days:4,weekdays:[0,2,4,6],adaptive:true});
 assert.equal(a.run('day'),2);assert.equal(shown(a),false);
 assert.deepEqual(J(a,'session().exercises[0]'),{name:'Приседания со штангой',t:180,sets:Array(3).fill({w:'',r:5,done:false})});
 assert.match(a.run('exerciseHTML(session().exercises[0],0)'),/выбери вес/);
 await a.run('saveCloud()');assert.equal(rows.get(777).state.profile.level,'experienced');
 // The same account on another phone is not asked again.
 store.clear();const again=instance(777);await tick();await tick();assert.equal(shown(again),false);assert.equal(again.run('plan[0][0]'),'Верх A');
 // Skip keeps the simple program and never asks again.
 const b=instance(888);await tick();await tick();const before=b.run('JSON.stringify(plan)');
 for(const fn of b.context.document.events.click)await fn({target:{closest:()=>({dataset:{intro:'skip'}})}});
 assert.equal(shown(b),false);assert.equal(b.run('JSON.stringify(plan)'),before);assert.equal(b.run('data.profile.level'),'beginner');
 // ---- People who already use the app keep everything ----
 const set={w:60,r:8,done:true},log={'2026-12-01_1':{date:'2026-12-01',day:1,exercises:[{name:'Хаммер',t:90,sets:[set]}]}};
 const starter=J(b,'starterPlan'),own=J(b,'defaultPlan');
 let id=900;
 for(const [name,state] of Object.entries({
  'logs, starter program, no profile':{sessions:log,plan:starter},
  'own program, no logs, no profile':{sessions:{},plan:own},
  'profile only':{sessions:{},plan:starter,profile:{level:'beginner',goal:'general',days:3,adaptive:true}},
  'coach program':{sessions:{},plan:starter,coachPlan:{by:'5',name:'Coach',at:'2026-12-01T10:00:00Z'}}
 })){
  id++;rows.set(id,{state,revision:4});const u=instance(id);await tick();await tick();
  assert.equal(shown(u),false,name);assert.deepEqual(J(u,'plan'),state.plan,name);
  await submit(u);assert.deepEqual(J(u,'plan'),state.plan,name+' submit');assert.equal(rows.get(id).revision,4,name);
 }
 // Offline first launch: the account may already exist, so nothing is asked or overwritten.
 const off=instance(950,{offline:true});await tick();await tick();assert.equal(shown(off),false);
 // Plan rows that already have a load still start from it.
 b.run('day=0;data.sessions={};plan[0]=["День",[["Хаммер",40,3,10,90],["Своё",0,3,10,90]]]');
 assert.deepEqual(J(b,'session().exercises.map(e=>e.sets[0].w)'),[40,0]);
 console.log('PASS: programs for 42 profiles, proven exercises, beginner safety, first-run questionnaire, skip, second device, offline and existing users untouched.');
})().catch(e=>{console.error(e);process.exitCode=1;});
