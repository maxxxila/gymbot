'use strict';
// Workouts built from the user's own logs (0.8.0).
// The program stays the skeleton: every row is a slot (a movement pattern with its
// sets, reps and rest). Logs and ratings decide which exercise fills the slot today.
// Everything is derived from saved sessions, so it syncs without a Worker change.
// Replacements come only from this catalogue; custom exercises are never touched.
// [group, compound, [Russian name, English name, flags]] — flags: b bodyweight, x experienced only.
const CATALOG=[
 ['press',1,[['Жим штанги лёжа','Barbell bench press'],['Хаммер','Hammer chest press'],['Жим гантелей лёжа','Dumbbell bench press'],['Жим от груди в тренажёре','Machine chest press']]],
 ['incline',1,[['Жим гантелей в наклоне','Incline dumbbell press'],['Жим в наклоне в Смите','Incline Smith press'],['Жим штанги в наклоне','Incline barbell press'],['Жим в наклонном тренажёре','Incline machine press']]],
 ['fly',0,[['Сведения в кроссовере','Cable fly'],['Бабочка','Pec deck'],['Разведение гантелей лёжа','Dumbbell fly']]],
 ['pulldown',1,[['Вертикальная тяга широким хватом','Wide-grip pulldown'],['Вертикальная тяга Бамстеда','Lat pulldown (Bumstead grip)'],['Вертикальная тяга узким хватом','Close-grip pulldown'],['Подтягивания','Pull-ups','bx']]],
 ['row',1,[['Горизонтальная тяга','Seated row'],['Горизонтальная тяга одной рукой','Single-arm row'],['Тяга гантели в наклоне','One-arm dumbbell row'],['Тяга с упором грудью','Chest-supported row'],['Тяга штанги в наклоне','Bent-over barbell row']]],
 ['pullover',0,[['Пуловер широким хватом','Wide-grip cable pullover'],['Пуловер с канатиком','Rope pullover']]],
 ['shoulders',1,[['Жим гантелей сидя','Seated dumbbell shoulder press'],['Жим на плечи в тренажёре','Machine shoulder press'],['Жим штанги стоя','Standing overhead press']]],
 ['side',0,[['Махи в стороны','Lateral raises'],['Махи в стороны в кроссовере','Cable lateral raises'],['Махи в стороны в тренажёре','Machine lateral raises']]],
 ['rear',0,[['Обратная бабочка','Reverse pec deck'],['Тяга каната к лицу','Face pull'],['Махи в наклоне','Bent-over rear delt raises']]],
 ['biceps',0,[['Бицепс сидя','Seated dumbbell curl'],['Бицепс в кроссовере','Cable curl'],['Бицепс на скамье Скотта','Preacher curl'],['Бицепс со штангой','Barbell curl'],['Бицепс на наклонной скамье','Incline dumbbell curl']]],
 ['brachialis',0,[['Молоточки','Hammer curls'],['Бицепс обратным хватом','Reverse curl'],['Молоточки с канатиком','Rope hammer curl']]],
 ['pushdown',0,[['Трицепс с канатиком','Rope pushdown'],['Трицепс с прямой рукоятью','Bar pushdown']]],
 ['overhead',0,[['Трицепс из-за головы','Overhead triceps extension'],['Трицепс из-за головы в кроссовере','Overhead cable extension'],['Французский жим лёжа','Lying triceps extension']]],
 ['squat',1,[['Жим ногами','Leg press'],['Гакк-приседания','Hack squat'],['Приседания в Смите','Smith squat'],['Болгарские выпады','Bulgarian split squat'],['Приседания со штангой','Barbell squat']]],
 ['hinge',1,[['Румынская тяга','Romanian deadlift'],['Румынская тяга с гантелями','Dumbbell Romanian deadlift'],['Ягодичный мост','Hip thrust'],['Гиперэкстензия','Back extension','b']]],
 ['quads',0,[['Разгибания ног','Leg extension'],['Разгибания ног по одной','Single-leg extension']]],
 ['hamstrings',0,[['Сгибания ног','Leg curl'],['Сгибания ног сидя','Seated leg curl'],['Сгибания ног по одной','Single-leg curl']]],
 ['calves',0,[['Икры','Calf raises'],['Икры сидя','Seated calf raises'],['Икры в жиме ногами','Leg press calf raises']]],
 ['traps',0,[['Шраги','Shrugs'],['Шраги в Смите','Smith shrugs']]],
 ['abs',0,[['Скручивания мяу мяу','Cable crunches (meow meow)'],['Скручивания в тренажёре','Machine crunches'],['Подъём ног в висе','Hanging leg raises','bx']]]
];
const AUTO={rotate:3,plateau:3,mainPlateau:4,maxSwaps:2,breakDays:14,hardEffort:9};
const catalogIndex=new Map();
for(const [group,compound,items] of CATALOG)items.forEach(([name,en,flags=''],order)=>{
 const item={name,group,compound:Boolean(compound),order,body:flags.includes('b'),advanced:flags.includes('x')};
 if(!dict[name])dict[name]=en;
 catalogIndex.set(norm(name),item);catalogIndex.set(norm(en),item);
});
// People type names their own way. Only wordings that clearly mean one catalogue
// exercise are recognised; anything else stays a custom exercise.
const SPELLINGS=[
 [/^хам+ер(?!.*тяг)/,'Хаммер'],
 [/^(?!.*обратн).*(pectoral|pec ?deck|бабочк)/,'Бабочка'],
 [/^сведени[ея].*кроссовер/,'Сведения в кроссовере'],
 [/^махи (в стороны|с гантелями)( сидя| стоя| с гантелями)*$/,'Махи в стороны'],
 [/^бицепс обратным хватом/,'Бицепс обратным хватом'],
 [/^бицепс (сидя )?с гантелями( сидя)?$/,'Бицепс сидя'],
 [/^молот(очки|ки)( с гантелями| сидя| стоя)*$/,'Молоточки'],
 [/^шраги с гантелями/,'Шраги'],
 [/^икры стоя/,'Икры'],
 [/^скручивани[ея] в тренажере/,'Скручивания в тренажёре'],
 [/^скручивани[ея] (в кроссовере|на блоке|мяу)/,'Скручивания мяу мяу']
];
const plainName=name=>norm(String(name).replace(/\([^)]*\)/g,' '));
// "Hammer (weight per side)" and "Hammer (total weight)" are one exercise in different units.
const unitNote=name=>norm((String(name).match(/\([^)]*\)/g)||[]).join(' '));
const catalogCache=new Map();
function catalogItem(name){
 if(!catalogCache.has(name)){const n=plainName(name),rule=SPELLINGS.find(([re])=>re.test(n));catalogCache.set(name,catalogIndex.get(norm(name))||catalogIndex.get(n)||(rule&&catalogIndex.get(norm(rule[1])))||null);}
 return catalogCache.get(name);
}
// Identity of an exercise regardless of spelling.
const exerciseKey=name=>norm(catalogItem(name)?.name||name);
const groupItems=item=>CATALOG.find(g=>g[0]===item.group)[2].map(x=>catalogItem(x[0]));
const autoEnabled=()=>data.profile?.adaptive!==false&&!data.coachPlan;
const doneSets=e=>e.sets.filter(v=>v.done);
const pastSessions=()=>completed().filter(s=>s.date<today());
const findDone=(s,name)=>s.exercises.find(e=>e.name===name&&e.sets.some(v=>v.done));
// Latest log of an exercise under any spelling.
function lastLogged(past,name){const key=exerciseKey(name);for(let i=past.length-1;i>=0;i--){const e=past[i].exercises.find(x=>exerciseKey(x.name)===key&&x.sets.some(v=>v.done));if(e)return {date:past[i].date,name:e.name};}return {date:'',name};}
// The exercise that filled a program row in a workout: by slot, by name, by another
// spelling, or a hand-picked exercise for the same movement if only one row needs it.
function slotEntry(s,rowName,d){
 const done=s.exercises.filter(e=>e.sets.some(v=>v.done)),key=exerciseKey(rowName),group=catalogItem(rowName)?.group,rows=plan[d][1].map(r=>r[0]);
 const free=done.filter(e=>!e.slot||!rows.includes(e.slot));
 return done.find(e=>e.slot===rowName)||free.find(e=>e.name===rowName)||free.find(e=>exerciseKey(e.name)===key)||
  (rows.filter(r=>catalogItem(r)?.group===group).length===1?free.find(e=>catalogItem(e.name)?.group===group):undefined);
}
// Best set of a workout as an estimated one-rep max (Epley); bodyweight work counts reps.
const bestSet=e=>Math.max(...doneSets(e).map(v=>Number(v.w)>0?Number(v.w)*(1+Number(v.r)/30):Number(v.r)/1000));
// What filled this slot in earlier workouts of the same program day, newest first,
// limited to the current unbroken run of one exercise.
function slotRun(past,rowName,d){
 const run=[];
 for(let i=past.length-1;i>=0;i--){
  const s=past[i];if(s.day!==d)continue;
  const e=slotEntry(s,rowName,d);
  if(!e)continue;
  if(!run.length&&catalogItem(e.name)?.group!==catalogItem(rowName)?.group)break;
  if(run.length&&exerciseKey(e.name)!==exerciseKey(run[0].entry.name))break;
  run.push({session:s,entry:e});
  if(e.keep)break; // The user chose this exercise: start counting from here.
 }
 return run;
}
function swapReason(run,row,item,main){
 const name=run[0]?.entry.name;if(!name)return null;
 if(run.length>=2&&run.slice(0,2).every(x=>x.session.feedback?.ratings?.[x.entry.name]==='hard'))return 'hard';
 // A weight increase is due: the exercise works, leave it alone.
 if(progressionTarget(name,doneSets(run[0].entry),row[2],row[3]))return null;
 // Results are comparable only while the weight is written in the same units.
 const units=run.findIndex(x=>unitNote(x.entry.name)!==unitNote(name)),same=units<0?run:run.slice(0,units);
 if(!item.compound){
  if(run.length<AUTO.rotate)return null;
  const earlier=same.slice(1,AUTO.rotate).map(x=>bestSet(x.entry));
  return earlier.length&&bestSet(same[0].entry)>Math.max(...earlier)+1e-9?null:'rotate';
 }
 const need=main?AUTO.mainPlateau:AUTO.plateau;if(same.length<need)return null;
 const scores=same.slice(0,need).map(x=>bestSet(x.entry));
 return Math.max(...scores.slice(0,-1))<=scores.at(-1)+1e-9?'plateau':null;
}
// Allowed replacements, best first: not planned on another day, not declined, least recently done.
function replacements(current,used,d,past=pastSessions()){
 const item=catalogItem(current);if(!item)return [];
 const skilled=data.profile?.level==='experienced'||past.some(s=>s.exercises.some(e=>needsInstructor(e.name)&&e.sets.some(v=>v.done)));
 const elsewhere=new Set(plan.flatMap((p,i)=>i===d?[]:p[1].map(e=>exerciseKey(e[0])))),declined={};
 for(const s of Object.values(data.sessions))for(const e of s.exercises)for(const n of e.skip||[]){const k=exerciseKey(n);if(s.date>(declined[k]||''))declined[k]=s.date;}
 return groupItems(item).filter(x=>x!==item&&!used.has(exerciseKey(x.name))&&(skilled||!needsInstructor(x.name)&&!x.advanced)).map(x=>{const l=lastLogged(past,x.name),no=declined[exerciseKey(x.name)];return {...x,name:l.name,last:l.date,declined:Boolean(no&&no>=l.date)};})
  .sort((a,b)=>a.declined-b.declined||elsewhere.has(exerciseKey(a.name))-elsewhere.has(exerciseKey(b.name))||a.last.localeCompare(b.last)||a.order-b.order);
}
// An imported program starts its own count: older workouts do not swap its exercises.
const sinceImport=(past,row)=>row[5]?past.filter(p=>p.startedAt?p.startedAt>row[5].at:p.date>row[5].at.slice(0,10)):past;
function autoRows(d){
 const rows=plan[d][1],past=pastSessions(),main=rows.find(r=>catalogItem(r[0])?.compound);
 const slots=rows.map(row=>{const item=catalogItem(row[0]),run=item&&!timed(row[0])?slotRun(sinceImport(past,row),row[0],d):[];return {row,item,run,name:run[0]?.entry.name||row[0],why:run.length?swapReason(run,row,item,row===main):null};});
 const used=new Set([...rows.map(r=>exerciseKey(r[0])),...slots.map(s=>exerciseKey(s.name))]);
 const rank={hard:0,plateau:1,rotate:2};
 slots.filter(s=>s.why).sort((a,b)=>rank[a.why]-rank[b.why]||b.run.length-a.run.length).slice(0,AUTO.maxSwaps).forEach(s=>{
  // The slot's own program exercise may come back; other rows of the day may not repeat.
  const taken=new Set(used);if(exerciseKey(s.name)!==exerciseKey(s.row[0]))taken.delete(exerciseKey(s.row[0]));
  // Beginners may pick a technical lift by hand, but the app never puts one in for them.
  const next=replacements(s.name,taken,d,past).find(x=>!x.declined&&(data.profile?.level==='experienced'||!needsInstructor(x.name)));if(!next)return;
  s.from=s.name;s.name=next.name;used.add(exerciseKey(next.name));
 });
 return slots;
}
// Weights come from this exercise's own last log. A new exercise starts with an empty
// weight: loads on different machines are not comparable, so nothing is guessed.
const cutsTop=(done,n)=>done.length>n&&Math.max(...done.map(v=>Number(v.w)))>Math.max(...done.slice(0,n).map(v=>Number(v.w)));
function setsFor(name,n,r,fallback=''){
 const last=lastEntry(name),done=last?doneSets(last.entry):[],up=last?progressionTarget(name,done,n,r):null,empty=catalogItem(name)?.body?0:fallback;
 // A pyramid longer than the plan keeps its heaviest set instead of losing it.
 const count=cutsTop(done,n)?done.length:n;
 const sets=Array.from({length:count},(_,i)=>({w:done[i]?.w??done.at(-1)?.w??empty,r:done[i]?.r??done.at(-1)?.r??r,done:false}));
 if(up){const heavy=sets.filter(v=>Number(v.w)===up.from);for(const v of heavy.length?heavy:sets){v.w=up.to;v.r=r;}}
 return {sets,up};
}
const daysBetween=(a,b)=>Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/86400000);
function adjustLoad(s){
 const past=pastSessions(),last=past.at(-1);if(!last)return;
 const gap=daysBetween(last.date,s.date);
 if(gap>AUTO.breakDays){
  if(s.exercises.length&&s.exercises.every(e=>e.file))return; // Loads just set by an imported file stay.
  for(const e of s.exercises){if(timed(e.name)||e.file)continue;if(e.up){for(const v of e.sets)if(Number(v.w)===e.up.to)v.w=e.up.from;delete e.up;}for(const v of e.sets){const w=Number(v.w);if(!(w>0))continue;const step=progressionStep(e.name,w);v.w=Math.min(w,Math.max(step,round2(Math.floor(w*0.9/step+1e-9)*step)));}}
  s.auto={load:'break',days:gap};return;
 }
 const two=past.slice(-2);
 if(two.length===2&&two.every(p=>p.feedback?.difficulty>=AUTO.hardEffort)){
  let cut=0;for(const e of s.exercises){const item=catalogItem(e.name);if(item&&!item.compound&&e.sets.length>2){const light=Number(e.sets[0].w)<Number(e.sets.at(-1).w);e.sets.splice(light?0:-1,1);cut++;}}
  if(cut)s.auto={load:'tired',cut};
 }
}
const sessionBeforeAuto=session;
session=function(){
 const imported=typeof applyImported==='function'?applyImported:s=>s;
 if(data.sessions[sessionId()])return sessionBeforeAuto();
 if(!autoEnabled())return imported(sessionBeforeAuto());
 const original=plan[day][1],slots=autoRows(day),previous=pastSessions().filter(x=>x.day===day).at(-1);let s;
 // The inner builders read the program by name, so show them today's exercises.
 plan[day][1]=slots.map(x=>x.name===x.row[0]?x.row:[x.name,0,...x.row.slice(2)]);
 try{s=sessionBeforeAuto();}finally{plan[day][1]=original;}
 slots.forEach((x,i)=>{
  const e=s.exercises[i],replaced=x.name!==x.row[0];
  if(replaced)e.slot=x.row[0];
  if(x.from)e.auto={from:x.from,why:x.why};
  // The inner builder copies sets only from the last workout of this day; look further back
  // when the exercise was missed there or its heaviest set did not fit the plan.
  const last=timed(x.name)?null:lastEntry(x.name),missed=!previous||!findDone(previous,x.name);
  // A program row without a load asks for a weight instead of suggesting 0 kg.
  const unset=!last&&!timed(x.name)&&Boolean(x.item)&&!(Number(x.row[1])>0);
  if(x.from||(last?missed||cutsTop(doneSets(last.entry),x.row[2]):replaced||unset)){
   const {sets,up}=setsFor(x.name,x.row[2],x.row[3],replaced||!(Number(x.row[1])>0)?'':x.row[1]);
   e.sets=sets;delete e.up;if(up)e.up=up;
  }
 });
 imported(s);adjustLoad(s);return s;
};
// Drop today's prepared but untouched workouts so they are rebuilt with current rules.
function dropUntouched(state){for(const [id,s] of Object.entries(state.sessions))if(s.date===today()&&!s.startedAt&&!completedSets(s).length&&!s.exercises.some(e=>e.keep))delete state.sessions[id];}
function swapExercise(i,name){
 const id=sessionId(),old=session().exercises[i];if(!old||doneSets(old).length||session().exercises.some((e,k)=>k!==i&&exerciseKey(e.name)===exerciseKey(name)))return false;
 const slot=old.slot||old.name,row=plan[day][1].find(r=>r[0]===slot),{sets,up}=setsFor(name,old.sets.length||3,row?.[3]??(Number(old.sets[0]?.r)||10),name===slot&&Number(row?.[1])>0?row[1]:'');
 const next={name,t:old.t,sets,keep:true,skip:[...new Set([...(old.skip||[]),old.name])].filter(n=>n!==name)};
 if(name!==slot)next.slot=slot;if(up)next.up=up;
 return mutate(d=>{d.sessions[id].exercises[i]=next;});
}
// ---- Interface -----------------------------------------------------------
function whyText(why){return {hard:phrase('два раза подряд было тяжело','rated hard twice in a row'),plateau:phrase('результат перестал расти','your result stopped growing'),rotate:phrase('3 тренировки подряд одно и то же','same exercise 3 workouts in a row')}[why]||'';}
function loadText(a){return a?.load==='break'?phrase('Перерыв '+a.days+' дн.: рабочие веса снижены примерно на 10%.',a.days+'-day break: working weights are about 10% lower.'):a?.load==='tired'?phrase('Две последние тренировки были на пределе: убрал по подходу в изоляции.','Your last two workouts were near the limit: one set less on isolation work.'):'';}
function autoSummaryHTML(s){
 const swaps=s.exercises.filter(e=>e.auto),ups=s.exercises.filter(e=>e.up).length,load=loadText(s.auto);
 if(!swaps.length&&!ups&&!load)return '';
 return '<div class="auto-summary"><b>'+phrase('Собрано по твоим отчётам','Built from your logs')+'</b><ul>'+swaps.map(e=>'<li>'+esc(displayName(e.auto.from))+' → <strong>'+esc(displayName(e.name))+'</strong></li>').join('')+(ups?'<li>'+phrase('Вес вырос в упражнениях: ','Heavier exercises: ')+ups+'</li>':'')+(load?'<li>'+load+'</li>':'')+'</ul></div>';
}
const exerciseBeforeAuto=exerciseHTML;
exerciseHTML=function(e,i){
 let html=exerciseBeforeAuto(e,i);const untouched=!doneSets(e).length;
 const note=(e.auto?'<p class="progress-note swap"><span aria-hidden="true">↻</span><span>'+phrase('Вместо «','Instead of “')+esc(displayName(e.auto.from))+phrase('»: ','”: ')+whyText(e.auto.why)+'</span>'+(untouched?'<button class="quiet" data-auto="back" data-i="'+i+'">'+phrase('Вернуть','Undo')+'</button>':'')+'</p>':'')+
  (e.sets.some(v=>!v.done&&v.w==='')?'<p class="muted weight-hint">'+phrase('Новое упражнение: выбери вес, с которым остаётся 2–3 повтора в запасе.','New exercise: pick a weight that leaves 2–3 reps in reserve.')+'</p>':'');
 if(note)html=html.replace('<div class="set-head">',()=>note+'<div class="set-head">');
 if(untouched&&catalogItem(e.name)&&!timed(e.name))html=html.replace('<div class="exercise-actions">',()=>'<div class="exercise-actions"><button class="quiet" data-auto="pick" data-i="'+i+'">'+phrase('Заменить','Swap')+'</button>');
 return html;
};
const homeBeforeAuto=homeHTML;
homeHTML=function(){const html=homeBeforeAuto(),mark='<button class="primary wide" data-action="open-workout">';return html.replace(mark,()=>autoSummaryHTML(session())+mark);};
const workBeforeAuto=workHTML;
workHTML=function(){const html=workBeforeAuto(),load=loadText(session().auto),mark='<section class="panel exercise-card">';return load?html.replace(mark,()=>'<p class="progress-note swap"><span aria-hidden="true">↓</span><span>'+load+'</span></p>'+mark):html;};
function openSwap(i){
 const s=session(),e=s.exercises[i];if(!e||doneSets(e).length)return;
 const list=replacements(e.name,new Set(s.exercises.map(x=>exerciseKey(x.name))),day);
 editorContext=null;
 editor.innerHTML='<div class="swap-dialog"><h2 id="editor-title">'+phrase('Чем заменить?','Swap for')+'</h2><p class="muted">'+esc(displayName(e.name))+phrase(': упражнения на то же движение.',': exercises for the same movement.')+'</p>'+(list.length?list.map(x=>{const l=lastEntry(x.name),top=l?doneSets(l.entry).reduce((a,v)=>Number(v.w)>Number(a.w)?v:a):null;return '<button type="button" class="wide swap-option" data-auto="swap" data-i="'+i+'" data-name="'+esc(x.name)+'"><b>'+esc(displayName(x.name))+'</b><small>'+(top?num(top.w)+' × '+num(top.r)+' · '+formatDate(l.session.date):phrase('ещё нет в истории','not in your log yet'))+'</small></button>';}).join(''):'<p>'+phrase('Других подходящих упражнений нет.','No other suitable exercises.')+'</p>')+'<div class="dialog-actions"><button type="button" class="quiet" data-auto="close">'+phrase('Отмена','Cancel')+'</button></div></div>';
 editor.showModal();
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b?.dataset.auto)return;const i=Number(b.dataset.i);
 switch(b.dataset.auto){
  case 'pick':openSwap(i);break;
  case 'swap':if(swapExercise(i,b.dataset.name)){editor.close();render();}break;
  case 'back':{const from=session().exercises[i]?.auto?.from;if(from&&swapExercise(i,from))render();break;}
  case 'close':editor.close();break;
 }
});
// Earlier scripts rendered before these rules loaded; rebuild today's unsaved workout.
try{const id=sessionId(),s=data.sessions[id],stored=JSON.parse(localStorage.getItem(DATA_KEY)||'null');if(s&&!stored?.sessions?.[id])delete data.sessions[id];}catch{}
render();
