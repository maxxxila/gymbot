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
 for(const file of ['program.js','app.js','features.js','plan.js','auto.js','onboarding.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 return {context,el,counters,run:code=>vm.runInContext(code,context)};
}
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const a=instance(111),b=instance(222);await tick();await tick();
 assert.equal(a.run('cloudStatus'),'saved');assert.equal(b.run('cloudStatus'),'saved');
 assert.equal(a.run('data.sessions["2026-12-07_0"].exercises[0].name'),'PRIVATE LEGACY');
 assert.equal(store.get('maxxxila-gym-v1'),JSON.stringify(legacy));
 assert.ok(!b.run('JSON.stringify(data)').includes('PRIVATE LEGACY'));assert.ok(b.run('plan.flatMap(d=>d[1]).every(e=>e[1]===0)'));
 assert.ok(rows.get(111).state.plan);assert.equal(coachCalls,0);
 assert.match(b.run('homeHTML()'),/intro-form/);assert.match(b.run('homeBeforeIntro()'),/<span>\/ 3<\/span>/);
 assert.match(a.run('homeHTML()'),/<span>\/ 5<\/span>/);
 const offline={username:'maxxxila',offline:true,owner:true},owner=instance(333,offline);await tick();
 assert.equal(owner.run('legacyLocal'),true);assert.equal(owner.run('cloudStatus'),'offline');
 assert.equal(owner.run('data.sessions["2026-12-07_0"].exercises[0].sets[0].w'),61);
 owner.run('mutate(next=>{next.sessions["2026-12-07_0"].exercises[0].sets[0].w=62})');
 assert.equal(store.get('maxxxila-gym-v1:333'),undefined);
 const sourceBeforeMigration=store.get('maxxxila-gym-v1');assert.equal(JSON.parse(sourceBeforeMigration).sessions['2026-12-07_0'].exercises[0].sets[0].w,62);
 offline.offline=false;await owner.run('connectAccount()');
 assert.equal(owner.run('legacyLocal'),false);assert.equal(owner.run('cloudStatus'),'saved');
 assert.equal(rows.get(333).state.sessions['2026-12-07_0'].exercises[0].sets[0].w,62);
 assert.equal(store.get('maxxxila-gym-v1'),sourceBeforeMigration);
 const forged=instance(444,{username:'maxxxila'});await tick();await forged.run('saveCloud()');
 assert.equal(rows.has(444),false);assert.equal(store.has('maxxxila-gym-v1:444'),false);
 const stranger=instance(555,{username:'other',offline:true});await tick();
 assert.equal(stranger.run('legacyLocal'),false);assert.ok(!stranger.run('JSON.stringify(data)').includes('PRIVATE LEGACY'));
 a.run('showFeedback("2026-12-07_0")');const form={id:'feedback-form',values:{minutes:'45',difficulty:'6',notes:'Harder chest'},querySelectorAll:()=>[{dataset:{ratingName:'PRIVATE LEGACY'},value:'hard'}]};
 for(const fn of a.el('#editor').events.submit)await fn({target:form,preventDefault(){}});
 assert.equal(a.run('data.sessions["2026-12-07_0"].feedback.minutes'),45);assert.equal(a.run('data.sessions["2026-12-07_0"].feedback.difficulty'),6);assert.equal(a.run('data.sessions["2026-12-07_0"].exercises[0].sets[0].w'),61);
 await a.run('saveCloud()');assert.equal(rows.get(111).state.sessions['2026-12-07_0'].feedback.minutes,45);
 a.run('armRestSound();prefs.restAlert="vibration";maxrepRestAlert()');assert.deepEqual(a.counters,{beeps:0,vibrations:1});
 a.run('prefs.restAlert="silent";maxrepRestAlert()');assert.deepEqual(a.counters,{beeps:0,vibrations:1});
 a.run('prefs.restAlert="sound";maxrepRestAlert()');assert.deepEqual(a.counters,{beeps:3,vibrations:1});
 a.run('prefs.restAlert="both";maxrepRestAlert()');assert.deepEqual(a.counters,{beeps:6,vibrations:2});
 const input={value:'sk-unit-own-key-123456789'};for(const fn of a.el('#app').events.submit)await fn({target:{id:'key-form',querySelector:()=>input},preventDefault(){}});
 assert.equal(a.run('coachKey'),'sk-unit-own-key-123456789');assert.equal(b.run('coachKey'),'');assert.equal(input.value,'');assert.ok(!a.run('JSON.stringify(snapshot())').includes('sk-unit'));assert.ok(!JSON.stringify([...store]).includes('sk-unit'));assert.equal(coachCalls,0);
 a.run('navigate("settings")');assert.match(a.el('#app').innerHTML,/pref-alert/);assert.match(a.el('#app').innerHTML,/key-form/);assert.match(a.el('#app').innerHTML,/data-action="clear"/);
 b.run('day=0;plan[0]=["Test",[["Жим штанги лёжа",60,2,8,90]]];data.profile={level:"experienced",goal:"strength",days:3,adaptive:true};data.sessions={};for(const date of ["2026-11-23","2026-11-30"]){data.sessions[date+"_0"]={date,day:0,exercises:[{name:"Жим штанги лёжа",t:90,sets:[{w:60,r:8,done:true},{w:60,r:8,done:true}]}],feedback:{minutes:40,difficulty:6,notes:"",ratings:{"Жим штанги лёжа":"easy"}}};}');
 assert.equal(b.run('session().exercises[0].sets[0].r'),9);assert.equal(b.run('data.sessions["2026-11-30_0"].exercises[0].sets[0].r'),8);
 const c=instance(666);await tick();await tick();
 c.run('mutate(next=>{next.sessions["2026-12-07_0"].exercises[0].sets[0]={w:67,r:9,done:true};})');
 const preserved=c.run('JSON.stringify(data.sessions)'),error={textContent:''};
 const submitProfile=async(weekdays,apply=true)=>{for(const fn of c.el('#app').events.submit)await fn({target:{id:'profile-form',values:{level:'beginner',goal:'general',weekdays,adaptive:'on'},querySelector:()=>error},submitter:{value:apply?'schedule':''},preventDefault(){}});};
 await submitProfile(['1','3','6']);
 assert.deepEqual(Array.from(c.run('profileWeekdays()')),[1,3,6]);
 assert.deepEqual(Array.from(c.run('plan.flatMap((d,i)=>d[1].length?[i]:[])')),[1,3,6]);
 assert.equal(c.run('JSON.stringify(data.sessions)'),preserved);
 await c.run('saveCloud()');assert.deepEqual(rows.get(666).state.profile.weekdays,[1,3,6]);
 const reopened=instance(666);await tick();await tick();assert.deepEqual(Array.from(reopened.run('profileWeekdays()')),[1,3,6]);
 await submitProfile([]);assert.match(error.textContent,/Выбери/);assert.equal(c.run('data.profile.days'),3);
 await submitProfile(['0','1','2','3','4','5','6']);assert.equal(c.run('plan.filter(d=>d[1].length).length'),7);
 await submitProfile(['6']);assert.equal(c.run('plan[6][1].length'),5);assert.equal(c.run('plan.filter(d=>d[1].length).length'),1);
 await submitProfile(['1','2','3','4','5','6'],false);assert.equal(c.run('plan.filter(d=>d[1].length).length'),1);
 for(const fn of c.context.document.events.click)await fn({target:{closest:()=>({dataset:{feature:'starter'}})}});
 assert.equal(c.run('plan.filter(d=>d[1].length).length'),6);assert.equal(c.run('plan[0][1].length'),0);
 assert.equal(c.run('JSON.stringify(data.sessions)'),preserved);
 assert.equal(c.run('validateBackup({...snapshot(),profile:{...data.profile,weekdays:[1,1,2,3,4,5]}})'),false);
 for(const name of ['Румынская тяга','Жим штанги лёжа','Жим гантелей в наклоне','Barbell bench press','Болгарский присед'])assert.match(c.run('exerciseHTML({name:'+JSON.stringify(name)+',sets:[]},0)'),/instructor-note/);
 for(const name of ['Хаммер','Жим ногами','Горизонтальная тяга','Планка (секунды)','Custom exercise'])assert.doesNotMatch(c.run('exerciseHTML({name:'+JSON.stringify(name)+',sets:[]},0)'),/instructor-note/);
 c.run('data.profile.level="experienced"');assert.doesNotMatch(c.run('exerciseHTML({name:"Румынская тяга",sets:[]},0)'),/instructor-note/);
 c.run('prefs.lang="en";data.profile.level="beginner"');assert.match(c.run('exerciseHTML({name:"Romanian deadlift",sets:[]},0)'),/best with instructor supervision/);
 assert.equal(a.run('mergeStates({sessions:{}},{sessions:{a:1}},{sessions:{b:2}}).sessions.b'),2);
 assert.equal(a.run('mergeStates({sessions:{a:1}},{sessions:{a:2}},{sessions:{a:3}})'),null);
 assert.equal(a.run('Object.keys(mergeStates({sessions:{a:1}},{sessions:{}},{sessions:{a:1}}).sessions).length'),0);
 assert.equal(a.run('validateBackup({sessions:{"2026-12-07_0":{date:"2026-12-07",day:0,exercises:[],feedback:{difficulty:99,notes:"bad"}}}})'),false);
 const current=rows.get(111);current.revision++;current.state.sessions['2026-12-07_0'].feedback.notes='Remote change';
 a.run('mutate(next=>{next.sessions["2026-12-07_0"].feedback.notes="Local change"})');await a.run('saveCloud()');
 assert.equal(a.run('cloudStatus'),'conflict');assert.equal(a.run('data.sessions["2026-12-07_0"].feedback.notes'),'Local change');assert.equal(rows.get(111).state.sessions['2026-12-07_0'].feedback.notes,'Remote change');assert.ok([...store.keys()].some(k=>k.includes(':conflict')));
 console.log('PASS: two-user client isolation, owner-only migration without deleting source, cloud save without GPT, feedback retention, four alerts, BYOK privacy, conservative adaptation and conflict recovery.');
})().catch(e=>{console.error(e);process.exitCode=1;});

