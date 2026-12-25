'use strict';
// Program import, part 2 (0.10.0): preview, saved programs and starting from them.
// import-parse.js reads the file; nothing is saved until the user confirms the preview.
// An imported program row carries a sixth value {at,sets?}: when it was imported and,
// for pyramids, the weight and reps of every set. File loads apply until the exercise
// is logged after that moment; from then on the usual rules use the log.
const PROGRAM_LIMIT=20,DIRECTORY_LIMIT=1000;
function validPrograms(list){return Array.isArray(list)&&list.length<=PROGRAM_LIMIT&&list.every(p=>isRecord(p)&&typeof p.id==='string'&&/^[a-z0-9]{1,24}$/.test(p.id)&&typeof p.name==='string'&&p.name.trim()&&p.name.length<=100&&typeof p.at==='string'&&p.at.length<=40&&Number.isFinite(Date.parse(p.at))&&validPlan(p.plan)&&(p.fresh===undefined||p.fresh===true)&&Object.keys(p).every(k=>['id','name','at','plan','fresh'].includes(k)));}
const validDirectory=list=>Array.isArray(list)&&list.length<=DIRECTORY_LIMIT&&list.every(n=>typeof n==='string'&&n.trim()&&n.length<=160);
const validateBeforeImport=validateBackup;
validateBackup=function(x){return validateBeforeImport(x)&&(x.programs===undefined||validPrograms(x.programs))&&(x.exercises===undefined||validDirectory(x.exercises));};

// ---- Exercise directory --------------------------------------------------
// Catalogue, current program, history and every name that came with an import.
function directoryNames(){
 const seen=new Map(),add=n=>{const k=norm(n);if(k&&!seen.has(k))seen.set(k,n);};
 for(const s of completed())for(const e of s.exercises)if(e.sets.some(v=>v.done))add(e.name);
 plan.forEach(d=>d[1].forEach(e=>add(e[0])));(data.exercises||[]).forEach(add);CATALOG.forEach(g=>g[2].forEach(x=>add(x[0])));add('Планка (секунды)');
 return seen;
}
function directoryHTML(){return '<datalist id="exercise-directory">'+[...directoryNames().values()].sort((a,b)=>a.localeCompare(b,'ru')).map(n=>'<option value="'+esc(n)+'"></option>').join('')+'</datalist>';}
// The same exercise keeps the spelling already used in the log, so its history continues.
function knownName(raw,names=directoryNames()){
 const n=norm(raw).replace(/[.,;:]+$/,'');if(names.has(n))return names.get(n);
 if(/^(планка|plank)$/.test(n))return 'Планка (секунды)';
 const item=catalogIndex.get(n);if(item)return names.get(norm(item.name))||item.name;
 // One-word aliases ("жим", "пресс") are too vague to rename an exercise in a file.
 const same=n.includes(' ')?Object.keys(aliases).filter(k=>aliases[k].some(a=>norm(a)===n)):[];
 return same.length===1?names.get(norm(same[0]))||same[0]:raw;
}
const isBodyweight=name=>timed(name)||Boolean(catalogItem(name)?.body)||/подтяг|отжим|брусь|берпи|вис(?![а-я])|секунд|pull.?ups?|push.?ups?|dips|burpee/i.test(norm(name));

// ---- Draft shown in the preview ------------------------------------------
let importDraft=null,importBusy=false;
const SPREAD=[[],[0],[0,3],[0,2,4],[0,1,3,4],[0,1,2,3,4],[0,1,2,3,4,5],[0,1,2,3,4,5,6]];
// Days named in the file keep their weekday; the others follow the user's schedule.
function placeDays(list){
 const taken=new Set(),result=list.map(d=>{if(Number.isInteger(d.weekday)&&!taken.has(d.weekday)){taken.add(d.weekday);return d.weekday;}return null;});
 const left=result.filter(x=>x===null).length,mine=profileWeekdays().filter(d=>!taken.has(d)),all=[0,1,2,3,4,5,6].filter(d=>!taken.has(d));
 const free=!taken.size&&data.profile&&mine.length===left?mine:!taken.size?SPREAD[Math.min(7,left)]:all;let i=0;
 return result.map(d=>d??free[i++]??'');
}
const schemeText=sets=>sets.map(s=>String(s.w).replace('.',',')+' × '+s.r).join(', ');
function readScheme(text){
 const parts=String(text).split(/[;\n]|,(?=\s)|,(?=\d+(?:[.,]\d+)?\s*[xх×*])/i).map(p=>p.trim()).filter(Boolean),sets=parts.map(p=>{const m=p.match(/^(\d+(?:[.,]\d+)?)\s*[xх×*]\s*(\d+)$/i);return m?{w:decimal(m[1]),r:Number(m[2])}:null;});
 return sets.length&&sets.length<=20&&sets.every(s=>s&&validNumber(s.w,2000)&&s.r>0&&s.r<=1000)?sets:null;
}
function draftItem(e,names){
 const name=knownName(e.name,names).slice(0,160),even=e.sets.every(s=>s.w===e.sets[0].w&&s.r===e.sets[0].r),old=plan.flatMap(d=>d[1]).find(r=>norm(r[0])===norm(name));
 return {name,w:even&&e.sets[0].w?String(e.sets[0].w).replace('.',','):'',n:e.sets.length,r:e.sets[0].r,t:e.rest??old?.[4]??(catalogItem(name)?.compound?120:90),scheme:even?null:schemeText(e.sets),check:Boolean(e.guess||e.unsure)};
}
function fillDraft(draft,mode){
 const result=draft.source.parse(mode),names=directoryNames(),places=placeDays(result.days);
 return Object.assign(draft,{mode,skipped:result.skipped,notes:result.notes,ambiguous:draft.ambiguous||result.notes.includes('unsure'),days:result.days.map((d,i)=>({title:d.title,weekday:places[i],items:d.items.map(e=>draftItem(e,names))})),name:draft.name||result.name||''});
}
const IMPORT_ERRORS={
 empty:['Файл пустой.','The file is empty.'],size:['Файл слишком большой: максимум 10 МБ.','The file is too large: 10 MB at most.'],
 broken:['Файл повреждён или его не удалось прочитать.','The file is damaged or could not be read.'],locked:['Файл защищён паролем. Сними защиту и попробуй ещё раз.','The file is password protected. Remove the password and try again.'],
 scan:['В этом PDF нет текста, только картинка. Сохрани программу как текст, Word или Excel.','This PDF has no text, only an image. Save the program as text, Word or Excel.'],
 old_office:['Старый формат Word или Excel. Сохрани файл как .docx или .xlsx.','Old Word or Excel format. Save the file as .docx or .xlsx.'],
 old_browser:['Для Word и Excel нужна более новая система. Сохрани файл как .csv или .txt.','Word and Excel files need a newer system. Save the file as .csv or .txt.'],
 format:['Этот формат не поддерживается. Подойдут .md, .txt, .csv, .xlsx, .docx, .pdf и .json.','This format is not supported. Use .md, .txt, .csv, .xlsx, .docx, .pdf or .json.'],
 nothing:['Не нашёл в файле упражнений. Нужны названия с подходами, например «Жим лёжа 3×10 60 кг».','No exercises found. The file needs names with sets, for example “Bench press 3×10 60 kg”.'],
 link:['Ссылка на файл устарела. Отправь файл боту ещё раз.','This file link has expired. Send the file to the bot again.'],
 offline:['Не удалось получить файл. Проверь интернет и нажми кнопку в чате ещё раз.','Could not get the file. Check your connection and tap the button in the chat again.']
};
function importError(code){const [ru,en]=IMPORT_ERRORS[code]||IMPORT_ERRORS.broken;notice(phrase(ru,en),true);window.scrollTo({top:0});}
async function importProgram(bytes,filename){
 const source=await ImportParser.readFile(bytes,filename,document.baseURI);
 const draft=fillDraft({source,file:filename,name:'',ambiguous:false,saving:false},'auto');
 if(!draft.days.length){const e=Error('nothing');e.code='nothing';throw e;}
 draft.name=(draft.name||filename.replace(/\.[a-z0-9]+$/i,'').replace(/[_]+/g,' ').trim()||phrase('Моя программа','My program')).slice(0,100);
 importDraft=draft;workoutOpen=false;navigate('import');
}
async function importFrom(load){
 if(importBusy)return;importBusy=true;toast(phrase('Читаю файл…','Reading the file…'));
 try{const {bytes,name}=await load();await importProgram(bytes,name);}
 catch(e){importError(e?.code||'broken');}
 finally{importBusy=false;const el=document.querySelector('#toast');if(el)el.hidden=true;}
}
// ---- Preview -------------------------------------------------------------
function itemHTML(e,i,k,names){
 const at=' data-d="'+i+'" data-k="'+k+'"',fresh=e.name.trim()&&!names.has(norm(e.name))&&!catalogItem(e.name);
 const field=(f,label,mode,value,extra='')=>'<label>'+label+'<input data-imp="'+f+'"'+at+' inputmode="'+mode+'" autocomplete="off" value="'+esc(value)+'"'+extra+'></label>';
 const secs=/секунд|seconds/i.test(e.name)||timed(e.name),rest=field('t',phrase('Отдых, с','Rest, s'),'numeric',e.t);
 return '<fieldset class="plan-row'+(e.check?' check':'')+'"><div class="plan-row-head"><input data-imp="name"'+at+' list="exercise-directory" maxlength="160" value="'+esc(e.name)+'" aria-label="'+phrase('Упражнение','Exercise')+'" placeholder="'+phrase('Упражнение','Exercise')+'"><button type="button" class="quiet icon-only" data-import="row-del"'+at+' aria-label="'+phrase('Удалить упражнение','Remove exercise')+'">×</button></div>'+
  (e.scheme!==null?'<div class="plan-row-scheme">'+field('scheme',phrase('Подходы: вес × повторы','Sets: weight × reps'),'text',e.scheme)+rest+'</div>':
  '<div class="plan-row-nums">'+field('w',phrase('Вес, кг','Weight, kg'),'decimal',e.w,' placeholder="'+(isBodyweight(e.name)?phrase('свой','body'):phrase('подобрать','to pick'))+'"')+field('n',phrase('Подх.','Sets'),'numeric',e.n)+field('r',secs?phrase('Сек.','Secs'):phrase('Повт.','Reps'),'numeric',e.r)+rest+'</div>')+
  '<p class="import-tag" data-tag'+at+(fresh?'':' hidden')+'>'+phrase('Новое: добавлю в справочник','New: will be added to the directory')+'</p></fieldset>';
}
function importHTML(){
 const d=importDraft,names=directoryNames(),count=d.days.reduce((n,x)=>n+x.items.length,0),notes=[];
 if(d.notes.includes('latest'))notes.push(phrase('Это дневник тренировок: взял последнюю тренировку каждого вида.','This is a workout log: the latest workout of each kind was used.'));
 if(d.notes.includes('weeks'))notes.push(phrase('В файле несколько недель: взял первую.','The file has several weeks: the first one was used.'));
 if(d.days.filter(x=>x.weekday==='').length)notes.push(phrase('В неделе 7 дней, поэтому часть тренировок не поместилась. Выбери, какие оставить.','A week has 7 days, so some workouts did not fit. Choose which to keep.'));
 const row='<h1>'+phrase('Проверь программу','Check the program')+'</h1><p class="muted import-file">'+esc(d.file)+' · '+phrase('дней: ','days: ')+d.days.length+' · '+phrase('упражнений: ','exercises: ')+count+'</p>';
 return row+notes.map(n=>'<p class="progress-note swap"><span aria-hidden="true">i</span><span>'+n+'</span></p>').join('')+
  (d.ambiguous?'<section class="panel import-mode"><label>'+phrase('Как читать запись «8 × 12»','How to read “8 × 12”')+'<select data-imp="mode">'+[['auto',phrase('Определить по файлу','Decide from the file')],['sets',phrase('8 подходов по 12 повторов','8 sets of 12 reps')],['weight',phrase('8 кг на 12 повторов','8 kg for 12 reps')]].map(([v,t])=>'<option value="'+v+'" '+(d.mode===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label><p class="storage-note">'+phrase('Смена варианта прочитает файл заново и сбросит правки ниже.','Changing this reads the file again and resets your edits below.')+'</p></section>':'')+
  directoryHTML()+'<form id="import-form" novalidate><label>'+phrase('Название программы','Program name')+'<input data-imp="program" maxlength="100" value="'+esc(d.name)+'"></label>'+
  d.days.map((x,i)=>'<section class="panel import-day"><div class="import-day-head"><label>'+phrase('Тренировка','Workout')+'<input data-imp="title" data-d="'+i+'" maxlength="200" value="'+esc(x.title)+'"></label><label>'+phrase('День','Day')+'<select data-imp="weekday" data-d="'+i+'">'+fullDays().map((n,w)=>'<option value="'+w+'" '+(x.weekday===w?'selected':'')+'>'+n+'</option>').join('')+'<option value="" '+(x.weekday===''?'selected':'')+'>'+phrase('Не добавлять','Skip')+'</option></select></label></div>'+x.items.map((e,k)=>itemHTML(e,i,k,names)).join('')+'<button type="button" class="quiet" data-import="row-add" data-d="'+i+'">+ '+phrase('Упражнение','Exercise')+'</button></section>').join('')+
  (d.skipped.length?'<details class="panel import-skipped"><summary>'+phrase('Не распознал строк: ','Lines not recognised: ')+d.skipped.length+'</summary><ul>'+d.skipped.map(s=>'<li>'+esc(s.slice(0,200))+'</li>').join('')+'</ul></details>':'')+
  '<p class="storage-note">'+phrase('Пустой вес значит «подобрать»: приложение спросит его на тренировке. Прежняя программа останется в «Моих программах», история не изменится.','An empty weight means “to pick”: the app asks for it during the workout. Your previous program stays in My programs and history is unchanged.')+'</p><p id="import-error" class="form-error" role="alert"></p>'+
  '<button class="primary wide" type="submit">'+phrase('Сохранить и тренироваться по ней','Save and train with it')+'</button><button class="wide" type="button" data-import="store">'+phrase('Только сохранить в «Мои программы»','Only save to My programs')+'</button><button class="quiet wide" type="button" data-import="cancel">'+phrase('Отмена','Cancel')+'</button></form>';
}
// Turns the draft into the seven-day program, or returns a message with the place to fix.
function draftProgram(at){
 const result=Array.from({length:7},()=>['Отдых',[]]),used=new Set(),added=[];
 for(const [i,d] of importDraft.days.entries()){
  if(d.weekday==='')continue;const title=d.title.trim()||phrase('Тренировка ','Workout ')+(i+1),items=d.items.filter(e=>e.name.trim());if(!items.length)continue;
  if(used.has(d.weekday))return {error:phrase('На один день попали две тренировки: ','Two workouts share a day: ')+fullDays()[d.weekday]+'.',d:i,f:'weekday'};
  used.add(d.weekday);const names=new Set(),rows=[];
  for(const [k,e] of d.items.entries()){
   const name=e.name.trim(),bad=(f,ru,en)=>({error:title+' · '+name+': '+phrase(ru,en),d:i,k,f});if(!name)continue;
   if(names.has(norm(name)))return bad('name','упражнение повторяется в этом дне.','this exercise is repeated on this day.');names.add(norm(name));
   const t=Number(e.t);if(String(e.t).trim()===''||!validNumber(t,1800,true))return bad('t','отдых от 0 до 1800 секунд.','rest must be 0–1800 seconds.');
   if(e.scheme!==null){
    const sets=readScheme(e.scheme);if(!sets)return bad('scheme','запиши подходы так: 40 × 12, 50 × 10.','write sets like this: 40 × 12, 50 × 10.');
    const top=Math.max(...sets.map(s=>s.w)),work=sets.filter(s=>s.w===top);
    rows.push([name,top,sets.length,Math.min(...work.map(s=>s.r)),t,{at,sets:sets.map(s=>[s.w,s.r])}]);
   }else{
    const w=String(e.w).trim()===''?0:decimal(e.w),n=Number(e.n),r=Number(e.r);
    if(!validNumber(w,2000))return bad('w','вес от 0 до 2000 кг.','weight must be 0–2000 kg.');
    if(!validNumber(n,20,true)||n<1)return bad('n','подходов от 1 до 20.','sets must be 1–20.');
    if(!validNumber(r,1000,true)||r<1)return bad('r','повторов от 1 до 1000.','reps must be 1–1000.');
    rows.push([name,w,n,r,t,{at}]);
   }
   added.push(name);
  }
  result[d.weekday]=[title,rows];
 }
 return used.size?{plan:result,names:added}:{error:phrase('Выбери день хотя бы для одной тренировки.','Choose a day for at least one workout.'),d:0,f:'weekday'};
}
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const hasProgram=p=>p.some(d=>d[1].length);
// Keeps the program that is about to be replaced, unless it is already in the list.
function keepCurrent(next){
 const list=next.programs||(next.programs=[]);if(!hasProgram(plan)||same(plan,starterPlan)||list.some(p=>same(p.plan,plan)))return;
 list.push({id:newId(),name:phrase('Прежняя программа · ','Previous program · ')+formatDate(today()),at:new Date().toISOString(),plan:clone(plan)});
}
// Makes a program current. Prepared workouts without a logged set are rebuilt from it.
function activate(next,program){
 next.plan=clone(program);delete next.coachPlan;
 const days=program.flatMap((d,i)=>d[1].length?[i]:[]);if(next.profile&&days.length)next.profile={...next.profile,days:days.length,weekdays:days};
 for(const [id,s] of Object.entries(next.sessions))if(!completedSets(s).length)delete next.sessions[id];
}
function openProgram(name){
 plan=clone(data.plan);const now=(new Date().getDay()+6)%7;day=Array.from({length:7},(_,i)=>(now+i)%7).find(d=>plan[d][1].length)??now;
 workoutOpen=false;navigate('work');toast('«'+name+'»: '+phrase('ближайшая тренировка — ','next workout is on ')+fullDays()[day].toLowerCase()+'.');
}
function fullLibrary(){notice(phrase('Сохранено уже 20 программ. Удали ненужную в «Моих программах».','You already have 20 programs. Delete one in My programs.'),true);window.scrollTo({top:0});}
function saveImport(start){
 const d=importDraft;if(!d)return;const at=new Date().toISOString(),built=draftProgram(at),error=document.querySelector('#import-error');
 if(built.error){
  error.textContent=built.error;const el=app.querySelector('[data-imp="'+built.f+'"][data-d="'+built.d+'"]'+(built.k===undefined?'':'[data-k="'+built.k+'"]'));
  app.querySelectorAll('[data-imp][aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'));if(el){el.setAttribute('aria-invalid','true');el.focus();}return;
 }
 const names=directoryNames(),name=d.name.trim()||phrase('Моя программа','My program'),fresh=[...new Map(built.names.filter(n=>!names.has(norm(n))).map(n=>[norm(n),n])).values()];let full=false;
 if(!mutate(next=>{
  if(start)keepCurrent(next);const list=next.programs||(next.programs=[]);
  list.push({id:newId(),name,at,plan:clone(built.plan),...(start?{}:{fresh:true})});full=list.length>PROGRAM_LIMIT;
  if(fresh.length)next.exercises=[...(next.exercises||[]),...fresh].slice(-DIRECTORY_LIMIT);
  if(start)activate(next,built.plan);
 })){if(full)fullLibrary();return;}
 importDraft=null;
 if(start)openProgram(name);else{navigate('settings');toast(phrase('Сохранил «','Saved “')+name+phrase('» в «Мои программы».','” to My programs.'));}
}
// ---- My programs (Settings) ----------------------------------------------
function programsHTML(){
 const list=data.programs||[];
 return '<button type="button" class="primary wide" data-import="pick">'+phrase('Импорт программы','Import program')+'</button><p class="storage-note">'+phrase('Файл .md, .txt, .csv, .xlsx, .docx, .pdf или .json. Из другого приложения: «Поделиться» → Telegram → чат с ботом MAXREP, и бот пришлёт кнопку импорта.','A .md, .txt, .csv, .xlsx, .docx, .pdf or .json file. From another app: Share → Telegram → the MAXREP bot chat, and the bot replies with an import button.')+'</p>'+
  (importDraft?'<button type="button" class="wide" data-import="resume">'+phrase('Продолжить импорт: ','Continue import: ')+esc(importDraft.name)+'</button>':'')+
  (list.length?'<h3>'+phrase('Мои программы','My programs')+'</h3>'+list.map(p=>{const current=same(p.plan,plan),n=p.plan.filter(d=>d[1].length).length;return '<div class="program-item"><div><b>'+esc(p.name)+'</b><small>'+phrase('Тренировок в неделю: ','Workouts a week: ')+n+(current?' · '+phrase('текущая','current'):'')+'</small></div>'+(current?'':'<button type="button" data-import="use" data-id="'+p.id+'">'+phrase('Включить','Use')+'</button>')+'<button type="button" class="quiet icon-only" data-import="forget" data-id="'+p.id+'" aria-label="'+phrase('Удалить программу ','Delete program ')+esc(p.name)+'">×</button></div>';}).join(''):'');
}
function useProgram(id){
 const p=data.programs?.find(x=>x.id===id);if(!p||!confirm(phrase('Тренироваться по программе «','Train with “')+p.name+phrase('»? Нынешняя останется в списке, история не изменится.','”? Your current one stays in the list and history is unchanged.')))return;
 let full=false;const at=new Date().toISOString();
 if(!mutate(next=>{
  keepCurrent(next);full=next.programs.length>PROGRAM_LIMIT;const own=next.programs.find(x=>x.id===id);
  // Loads from the file count from the first time the program is used.
  if(own.fresh){delete own.fresh;for(const d of own.plan)for(const e of d[1])if(e[5])e[5].at=at;}
  activate(next,own.plan);
 })){if(full)fullLibrary();return;}
 openProgram(p.name);
}
// ---- Workouts from an imported program -----------------------------------
const loggedSince=(name,at)=>completed().some(p=>(p.startedAt?p.startedAt>at:p.date>at.slice(0,10))&&p.exercises.some(e=>exerciseKey(e.name)===exerciseKey(name)&&e.sets.some(v=>v.done)));
function applyImported(s){
 for(const e of s.exercises){
  const row=plan[s.day][1].find(r=>r[0]===e.name);if(!row)continue;const meta=row[5],last=lastEntry(e.name),done=last?doneSets(last.entry):[],own=isBodyweight(e.name);
  if(meta&&!loggedSince(e.name,meta.at)){
   const sets=meta.sets||Array.from({length:row[2]},()=>[row[1],row[3]]);
   e.sets=sets.map(([w,r],i)=>({w:w>0?w:own&&!done.length?0:done[i]?.w??done.at(-1)?.w??'',r,done:false}));
   delete e.up;delete e.auto;if(sets.some(([w])=>w>0))e.file=true;
  }else if(!last&&!own&&!(Number(row[1])>0))for(const v of e.sets)if(Number(v.w)===0)v.w='';
 }
 return s;
}
// ---- Events --------------------------------------------------------------
const settingsBeforeImport=settingsHTML;
settingsHTML=function(){return tab==='import'&&importDraft?importHTML():settingsBeforeImport();};
const introBeforeImport=introHTML;
introHTML=function(){return introBeforeImport().replace('<button class="quiet wide" type="button" data-intro="skip">',m=>'<button class="wide" type="button" data-import="pick">'+phrase('У меня есть программа в файле','I have a program in a file')+'</button>'+m);};
const programInput=document.createElement('input');
// No accept list: iOS greys out .md and other files whose type it does not know.
programInput.type='file';programInput.id='program-file';programInput.hidden=true;document.body.append(programInput);
programInput.addEventListener('change',()=>{const file=programInput.files?.[0];if(!file)return;importFrom(async()=>{if(file.size>ImportParser.LIMIT.file)throw Object.assign(Error('size'),{code:'size'});const bytes=new Uint8Array(await file.arrayBuffer());return {bytes,name:file.name};}).finally(()=>{programInput.value='';});});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b?.dataset.import)return;const d=importDraft?.days[Number(b.dataset.d)];
 switch(b.dataset.import){
  case 'pick':if(!importBusy)programInput.click();break;
  case 'resume':navigate('import');break;
  case 'cancel':if(confirm(phrase('Закрыть без сохранения?','Close without saving?'))){importDraft=null;navigate('settings');}break;
  case 'store':saveImport(false);break;
  case 'row-del':d.items.splice(Number(b.dataset.k),1);render();break;
  case 'row-add':d.items.push({name:'',w:'',n:3,r:10,t:90,scheme:null,check:false});render();app.querySelector('[data-imp="name"][data-d="'+b.dataset.d+'"][data-k="'+(d.items.length-1)+'"]')?.focus();break;
  case 'use':useProgram(b.dataset.id);break;
  case 'forget':{const p=data.programs?.find(x=>x.id===b.dataset.id);if(p&&confirm(phrase('Удалить «','Delete “')+p.name+phrase('» из списка? Текущая программа и история останутся.','” from the list? Your current program and history stay.'))&&mutate(next=>{next.programs=next.programs.filter(x=>x.id!==p.id);}))render();break;}
 }
});
app.addEventListener('input',e=>{
 const el=e.target,f=el.dataset?.imp;if(!f||!importDraft)return;const d=importDraft.days[Number(el.dataset.d)];el.removeAttribute('aria-invalid');
 if(f==='program')importDraft.name=el.value;else if(f==='title')d.title=el.value;
 else if(['name','w','n','r','t','scheme'].includes(f)){const item=d.items[Number(el.dataset.k)];item[f]=el.value;if(f==='name'){const tag=el.closest('.plan-row').querySelector('[data-tag]');tag.hidden=!el.value.trim()||directoryNames().has(norm(el.value))||Boolean(catalogItem(el.value));}}
});
app.addEventListener('change',e=>{
 const el=e.target,f=el.dataset?.imp;if(!importDraft)return;
 if(f==='weekday')importDraft.days[Number(el.dataset.d)].weekday=el.value===''?'':Number(el.value);
 if(f==='mode'){fillDraft(importDraft,el.value);render();}
});
app.addEventListener('submit',e=>{if(e.target.id==='import-form'){e.preventDefault();saveImport(true);}});
// ---- A file shared to the bot --------------------------------------------
// iOS has no share target for web apps, so the route is Share → Telegram → the bot
// chat. The bot's button opens the app with a signed link that only this user can read.
const sharedParams=new URLSearchParams(location.search),sharedFile=sharedParams.get('import');
async function openShared(){
 const query=new URLSearchParams({f:sharedFile,s:sharedParams.get('sig')||''}),name=sharedParams.get('name')||'program';
 for(const k of ['import','sig','name'])sharedParams.delete(k);
 try{history.replaceState(null,'',location.pathname+(sharedParams.size?'?'+sharedParams:'')+location.hash);}catch{}
 if(launchUser==='local'){notice(phrase('Открой файл кнопкой в чате с ботом.','Open the file with the button in the bot chat.'),true);return;}
 // Names are matched with the user's own log, so let the account load first.
 for(let i=0;i<80&&cloudStatus==='connecting';i++)await new Promise(r=>setTimeout(r,200));
 await importFrom(async()=>{
  let r;try{r=await fetch(ACCOUNT_API+'/api/import?'+query,{headers:{Authorization:'tma '+tg.initData},signal:AbortSignal.timeout(30000)});}catch{throw Object.assign(Error(),{code:'offline'});}
  if(!r.ok)throw Object.assign(Error(),{code:[403,404].includes(r.status)?'link':r.status===413?'size':'offline'});
  return {bytes:new Uint8Array(await r.arrayBuffer()),name};
 });
}
// Earlier scripts prepared today's workout before these rules loaded.
try{const id=sessionId(),s=data.sessions[id],stored=JSON.parse(localStorage.getItem(DATA_KEY)||'null');if(s&&!stored?.sessions?.[id])delete data.sessions[id];}catch{}
render();if(sharedFile)openShared();
