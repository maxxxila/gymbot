const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const store=new Map(),rows=new Map();let coachCalls=0;
const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const legacy={sessions:{'2026-12-07_0':{date:'2026-12-07',day:0,exercises:[{name:'PRIVATE LEGACY',t:90,sets:[{w:61,r:7,done:true}]}]}}};
store.set('maxxxila-gym-v1',JSON.stringify(legacy));
let clock=Date.UTC(2026,11,7,10);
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
 const a=instance(777);await tick();await tick();
 const J=code=>JSON.parse(a.run('JSON.stringify('+code+')')??'null');
 // Every catalogue exercise is unique and translated; every default program row is known.
 assert.equal(a.run('new Set(CATALOG.flatMap(g=>g[2].map(x=>norm(x[0])))).size===CATALOG.flatMap(g=>g[2]).length'),true);
 assert.deepEqual(J('defaultPlan.flatMap(d=>d[1].map(e=>e[0])).filter(n=>!timed(n)&&!catalogItem(n))'),[]);
 // Today is Monday 2026-12-07 in this harness; past Mondays below.
 const mondays=['2026-11-09','2026-11-16','2026-11-23','2026-11-30'];
 const log=(rows,opts={})=>{const sessions={};rows.forEach((exs,k)=>{const date=(opts.dates||mondays.slice(-rows.length))[k];sessions[date+'_0']={date,day:0,exercises:exs.map(([name,sets,extra])=>({name,t:90,sets:sets.map(([w,r])=>({w,r,done:true})),...extra})),...(opts.feedback?.[k]?{feedback:{minutes:60,notes:'',...opts.feedback[k]}}:{})};});return sessions;};
 const build=(rows,sessions,extra={})=>{a.run('day=0;plan=clone(defaultPlan).map(()=>["Отдых",[]]);plan[0]=["День",'+JSON.stringify(rows)+'];data='+JSON.stringify({sessions,profile:{level:'experienced',goal:'muscle',days:1,adaptive:true},...extra}));return J('session()');};
 const names=s=>s.exercises.map(e=>e.name),bench=['Жим штанги лёжа',60,3,8,180],fly=['Бабочка',40,2,12,90],own=['Моё странное упражнение',10,2,12,90];
 const x3=(w,r)=>[[w,r],[w,r],[w,r]],x2=(w,r)=>[[w,r],[w,r]];
 // Two workouts: too early for anything.
 let s=build([bench,fly,own],log(Array(2).fill([[bench[0],x3(60,8)],[fly[0],x2(40,12)],[own[0],x2(10,12)]])));
 assert.deepEqual(names(s),[bench[0],fly[0],own[0]]);
 // Three workouts: isolation rotates, the main lift gets one more, custom work never changes.
 s=build([bench,fly,own],log(Array(3).fill([[bench[0],x3(60,8)],[fly[0],x2(40,12)],[own[0],x2(10,12)]])));
 assert.deepEqual(names(s),[bench[0],'Сведения в кроссовере',own[0]]);
 assert.deepEqual(s.exercises[1].auto,{from:'Бабочка',why:'rotate'});assert.equal(s.exercises[1].slot,'Бабочка');
 assert.deepEqual(s.exercises[1].sets.map(v=>[v.w,v.r]),[['',12],['',12]]);
 assert.equal(a.run('plan[0][1][1][0]'),'Бабочка');assert.equal(a.run('validateBackup(data)'),true);
 assert.match(a.run('homeHTML()'),/Собрано по твоим отчётам[\s\S]*Бабочка → <strong>Сведения/);
 assert.match(a.run('exerciseHTML(session().exercises[1],1)'),/Вместо «Бабочка»[\s\S]*2–3 повтора[\s\S]*Заменить/);
 // Main lift: four flat workouts are a plateau; growth or a due weight increase keeps it.
 s=build([bench],log([60,60,60,60].map(w=>[[bench[0],x3(w,8)]])));assert.equal(s.exercises[0].auto.why,'plateau');
 s=build([bench],log([55,57.5,60,62.5].map(w=>[[bench[0],x3(w,8)]])));assert.equal(names(s)[0],bench[0]);
 s=build([bench],log([60,60,60,60].map(w=>[[bench[0],x3(w,10)]])));assert.equal(names(s)[0],bench[0]);assert.equal(s.exercises[0].up.to,62.5);
 // Hard twice in a row wins immediately.
 s=build([bench],log(Array(2).fill([[bench[0],x3(60,8)]]),{feedback:[1,2].map(()=>({difficulty:8,ratings:{[bench[0]]:'hard'}}))}));assert.equal(s.exercises[0].auto.why,'hard');
 // No more than two swaps per workout.
 const iso=['Бабочка','Махи в стороны','Икры','Шраги'];
 s=build(iso.map(n=>[n,20,2,12,90]),log(Array(3).fill(iso.map(n=>[n,x2(20,12)]))));assert.equal(s.exercises.filter(e=>e.auto).length,2);assert.equal(new Set(names(s)).size,4);
 // The replacement stays the next week with its own weight, and rotates on after three workouts.
 const cable='Сведения в кроссовере';
 s=build([fly],log([[[fly[0],x2(40,12)]],[[cable,x2(12.5,12),{slot:fly[0]}]]]));assert.equal(names(s)[0],cable);assert.equal(s.exercises[0].slot,fly[0]);assert.equal(s.exercises[0].sets[0].w,12.5);assert.equal(s.exercises[0].auto,undefined);
 s=build([fly],log([[[fly[0],x2(40,12)]],...Array(3).fill([[cable,x2(12.5,12),{slot:fly[0]}]])]));assert.equal(names(s)[0],'Разведение гантелей лёжа');
 // A program exercise that comes back uses its last log and the regular progression.
 s=build([['Шраги',26,2,12,90]],log([[['Шраги',x2(30,14)]],...Array(3).fill([['Шраги в Смите',x2(40,12),{slot:'Шраги'}]])]));assert.equal(names(s)[0],'Шраги');assert.equal(s.exercises[0].sets[0].w,32.5);assert.equal(s.exercises[0].slot,undefined);
 // Undo restores the exercise and restarts the counter; declined exercises are not offered again.
 s=build([fly],log(Array(3).fill([[fly[0],x2(40,12)]])));a.run('swapExercise(0,"Бабочка")');s=J('session()');
 assert.equal(names(s)[0],fly[0]);assert.equal(s.exercises[0].sets[0].w,40);assert.equal(s.exercises[0].keep,true);assert.deepEqual(s.exercises[0].skip,[cable]);assert.equal(a.run('validateBackup(data)'),true);
 s=build([fly],log([...Array(3).fill([[fly[0],x2(40,12)]]),[[fly[0],x2(40,12),{keep:true,skip:[cable]}]]]));assert.equal(names(s)[0],fly[0]);
 s=build([fly],log([[[fly[0],x2(40,12),{keep:true,skip:[cable]}]],...Array(3).fill([[fly[0],x2(40,12)]])]));assert.equal(names(s)[0],'Разведение гантелей лёжа');
 // Logged sets cannot be swapped away.
 a.run('mutate(d=>{Object.assign(d.sessions[sessionId()].exercises[0].sets[0],{w:10,done:true});})');assert.equal(a.run('swapExercise(0,"Бабочка")'),false);
 // Beginners are not sent to technical lifts; switching off and coach programs freeze the exercises.
 const press=['Хаммер',40,3,10,120],flat=log([1,2,3,4].map(()=>[[press[0],x3(40,10)]]));
 s=build([press],flat,{profile:{level:'beginner',goal:'general',days:1,adaptive:true}});assert.equal(names(s)[0],'Жим гантелей лёжа');
 s=build([press],flat,{profile:{level:'beginner',goal:'general',days:1,adaptive:false}});assert.equal(names(s)[0],press[0]);
 s=build([press],flat,{coachPlan:{by:'1',name:'C',at:'2026-11-01T10:00:00.000Z'}});assert.equal(names(s)[0],press[0]);
 s=build([['Жим в наклоне в Смите',40,3,10,120]],log(Array(3).fill([['Жим в наклоне в Смите',x3(40,10)],[bench[0],x3(60,8)]]).concat([[['Жим в наклоне в Смите',x3(40,10)],[bench[0],x3(60,8)]]])),{profile:{level:'beginner',goal:'general',days:1,adaptive:true}});assert.equal(names(s)[0],'Жим в наклонном тренажёре');
 // Saving an edited replacement to the program updates its own row instead of adding a duplicate.
 s=build([fly],log(Array(3).fill([[fly[0],x2(40,12)]])));const form=(name,template)=>a.run('editorContext={id:sessionId(),day,index:0};submitEditor({values:'+JSON.stringify({name,weight:'12,5',reps:'12',sets:'2',rest:'90',...(template?{template:'on'}:{})})+'})');
 form(cable,false);assert.equal(J('session()').exercises[0].slot,fly[0]);assert.deepEqual(J('plan[0][1]').map(r=>r[0]),[fly[0]]);
 form(cable,true);assert.equal(J('session()').exercises[0].slot,undefined);assert.deepEqual(J('plan[0][1]'),[[cable,12.5,2,12,90]]);
 // Load: a long break lowers weights, two exhausting workouts trim isolation only.
 s=build([bench,['Махи в стороны',8,3,12,90]],log([[[bench[0],x3(60,10)],['Махи в стороны',x3(8,12)]]],{dates:['2026-11-16']}));assert.deepEqual(s.exercises.map(e=>e.sets[0].w),[52.5,7]);assert.equal(s.exercises[0].up,undefined);assert.equal(s.auto.load,'break');
 s=build([bench,['Махи в стороны',8,3,12,90]],log(Array(2).fill([[bench[0],x3(60,8)],['Махи в стороны',x3(8,12)]]),{feedback:[1,2].map(()=>({difficulty:9,ratings:{}}))}));assert.deepEqual(s.exercises.map(e=>e.sets.length),[3,2]);assert.equal(s.auto.load,'tired');
 // Hand-typed names map to one exercise; unclear ones stay custom.
 for(const [typed,known] of [['Хаммер(вес на обе стороны)','Хаммер'],['Сведение в кроссовере','Сведения в кроссовере'],['Сведение в бабочке','Бабочка'],['Сведения в PECTORAL MACHINE','Бабочка'],['Махи в стороны сидя','Махи в стороны'],['Махи с гантелями','Махи в стороны'],['Бицепс сидя с гантелями','Бицепс сидя'],['Бицепс обратным хватом со штангой','Бицепс обратным хватом'],['Икры стоя в смите на блинах','Икры'],['Скручивание в тренажере','Скручивания в тренажёре'],['Шраги с гантелями','Шраги'],['Обратная бабочка','Обратная бабочка'],['Махи в стороны в кроссовере','Махи в стороны в кроссовере'],['Молоточки с канатиком','Молоточки с канатиком'],['Бицепс на наклонной скамье','Бицепс на наклонной скамье'],['Икры сидя','Икры сидя']])assert.equal(a.run('catalogItem('+JSON.stringify(typed)+')?.name'),known,typed);
 for(const typed of ['Скручивание гантелей на предплечье сидя','Протяжка со штангой','Подъем ног на наклонной скамье','Хаммер тяга','Махи ногой назад'])assert.equal(a.run('catalogItem('+JSON.stringify(typed)+')'),null,typed);
 // Max's Mondays 2026-12-07…21: hand-made variety counts, growth stays, mixed units prove nothing.
 const side='Махи в стороны',abs='Скручивания мяу мяу',mon=['2026-11-16','2026-11-23','2026-11-30'],rows=[['Хаммер',40,3,10,180],[cable,10,2,12,90],[side,8,3,12,90],[abs,15,3,12,90]];
 s=build(rows,log([[['Хаммер(вес на обе стороны)',[[40,10],[80,5],[60,10]]],[cable,[[10,10],[10,12]]],[side,x3(8,12)],[abs,[[15,12],[20,12],[20,12]]]],[['Хаммер(вес суммарно)',[[40,10],[80,8],[80,6]]],['Сведения в PECTORAL MACHINE',[[40,10],[50,10],[50,10]]],[side,x3(8,12)],[abs,[[15,12],[25,12],[25,12]]]],[['Хаммер(вес на обе стороны)',[[40,7],[30,10],[30,10]]],[cable,[[12.5,10],[12.5,12]]],['Махи в стороны сидя',x3(8,12)],[abs,x3(35,12)]]],{dates:mon}));
 assert.deepEqual(names(s),['Хаммер(вес на обе стороны)',cable,'Махи в стороны в кроссовере',abs]);assert.deepEqual(s.exercises[0].sets.map(v=>v.w),[40,30,30]);assert.equal(s.exercises[3].sets[0].w,35);assert.deepEqual(s.exercises.map(e=>Boolean(e.auto)),[false,false,true,false]);
 // A pyramid keeps its heaviest set; an exercise missed last week keeps its older weights.
 s=build([['Жим ногами',120,3,10,180],['Пуловер широким хватом',20,2,12,90]],log([[['Жим ногами',x3(120,10)],['Пуловер широким хватом',x2(25,12)]],[['Жим ногами',[[40,8],[120,10],[160,8],[200,6]]]]]));
 assert.deepEqual(s.exercises[0].sets.map(v=>v.w),[40,120,160,200]);assert.deepEqual(s.exercises[1].sets.map(v=>v.w),[25,25]);
 // The real five-day program runs for 16 simulated weeks without repeats inside a day or invalid data.
 a.run('plan=clone(defaultPlan);data={sessions:{},plan:clone(plan),profile:{level:"experienced",goal:"muscle",days:5,adaptive:true}}');
 const seen={swaps:0,max:0,names:new Set()};
 for(let w=0;w<16;w++)for(let d=0;d<5;d++){
  clock=Date.UTC(2026,5,1+w*7+d,10);a.run('day='+d);const x=J('session()'),n=x.exercises.filter(e=>e.auto).length;
  assert.equal(new Set(names(x)).size,x.exercises.length);seen.swaps+=n;seen.max=Math.max(seen.max,n);names(x).forEach(v=>seen.names.add(v));
  a.run('for(const e of session().exercises)for(const v of e.sets){if(v.w==="")v.w=20;v.done=true;}');assert.equal(a.run('validateBackup(data)'),true);
 }
 seen.names=seen.names.size;
 assert.ok(seen.max<=2&&seen.swaps>20&&seen.names>35,JSON.stringify(seen));
 console.log('PASS: rotation, plateau, hard ratings, two-swap limit, slot memory, undo/decline, custom/coach/off protection, beginner safety, break and fatigue load, 16-week simulation '+JSON.stringify(seen)+'.');
})().catch(e=>{console.error(e);process.exitCode=1;});
