'use strict';
// Weight progression and coach-edited programs (0.7.0).
// Double progression: when every working set (the heaviest weight of the last
// workout with this exercise) reaches the planned reps plus a headroom, the next
// workout starts with weight + step and reps back at the plan. Lighter warm-up
// sets of a pyramid are left alone. A coach may replace the trainee's program;
// the trainee sees who changed it and can return to the previous version.
const PROGRESSION_DEFAULT={enabled:true,step:2.5,dumbbell:2,reps:2};
const progressionCfg=()=>({...PROGRESSION_DEFAULT,...(isRecord(data.progression)?data.progression:{})});
const isDumbbell=name=>/гантел|dumbbell|молоточк|hammer curl/i.test(norm(name));
const round2=x=>Math.round(x*100)/100;
function progressionStep(name,weight,cfg=progressionCfg()){
 const step=Number(isDumbbell(name)?cfg.dumbbell:cfg.step);
 // Light isolation loads (lateral raises at 8 kg) grow by at most 1 kg.
 return weight<15?Math.min(step,1):step;
}
function validProgression(p){return isRecord(p)&&typeof p.enabled==='boolean'&&validNumber(p.step,50)&&Number(p.step)>0&&validNumber(p.dumbbell,50)&&Number(p.dumbbell)>0&&Number.isInteger(p.reps)&&p.reps>=1&&p.reps<=10&&Object.keys(p).every(k=>['enabled','step','dumbbell','reps'].includes(k));}
function validCoachPlan(c){return isRecord(c)&&typeof c.by==='string'&&/^[1-9][0-9]{0,19}$/.test(c.by)&&typeof c.name==='string'&&c.name.length<=100&&typeof c.at==='string'&&c.at.length<=40&&Number.isFinite(Date.parse(c.at))&&(c.previous===undefined||validPlan(c.previous))&&(c.seen===undefined||typeof c.seen==='boolean')&&Object.keys(c).every(k=>['by','name','at','previous','seen'].includes(k));}
const validateBeforePlan=validateBackup;
validateBackup=function(x){return validateBeforePlan(x)&&(x.progression===undefined||validProgression(x.progression))&&(x.coachPlan===undefined||validCoachPlan(x.coachPlan));};
// Last completed entry of an exercise before today, on any program day.
function lastEntry(name){
 const ss=completed().filter(p=>p.date<today());
 for(let i=ss.length-1;i>=0;i--){const e=ss[i].exercises.find(x=>x.name===name&&x.sets.some(v=>v.done));if(e)return {session:ss[i],entry:e};}
 return null;
}
// Pure rule, exported for tests: returns the new weight or null.
function progressionTarget(name,doneSets,plannedSets,plannedReps,cfg=progressionCfg()){
 if(!cfg.enabled||timed(name))return null;
 const weights=doneSets.map(v=>Number(v.w)).filter(Number.isFinite),top=Math.max(0,...weights);if(!(top>0))return null;
 const work=doneSets.filter(v=>Number(v.w)===top);
 // Pyramids: one heavy set is not enough evidence when the plan has two or more sets.
 if(work.length<Math.min(2,plannedSets))return null;
 if(!work.every(v=>Number(v.r)>=plannedReps+cfg.reps))return null;
 return {from:top,to:round2(top+progressionStep(name,top,cfg))};
}
function coachChanged(row,name){
 const cp=data.coachPlan;if(!cp||!(Number(row[1])>0))return false;
 const before=cp.previous?.[day]?.[1].find(e=>e[0]===name);
 if(before&&Number(before[1])===Number(row[1])&&Number(before[3])===Number(row[3]))return false;
 // Coach values apply until the trainee logs this exercise after the change.
 return !completed().some(p=>(p.startedAt?p.startedAt>cp.at:p.date>cp.at.slice(0,10))&&p.exercises.some(e=>e.name===name&&e.sets.some(v=>v.done)));
}
const sessionBeforePlan=session;
session=function(){
 const id=sessionId(),exists=Boolean(data.sessions[id]),s=sessionBeforePlan();if(exists)return s;
 for(const ex of s.exercises){
  const row=plan[day][1].find(e=>e[0]===ex.name);if(!row||timed(ex.name))continue;
  if(coachChanged(row,ex.name)){for(const v of ex.sets){v.w=row[1];v.r=row[3];}ex.coach=true;continue;}
  const last=lastEntry(ex.name);if(!last)continue;
  const up=progressionTarget(ex.name,last.entry.sets.filter(v=>v.done),row[2],row[3]);if(!up)continue;
  const heavy=ex.sets.filter(v=>Number(v.w)===up.from),targets=heavy.length?heavy:ex.sets;
  for(const v of targets){v.w=up.to;v.r=row[3];}
  ex.up=up;
 }
 return s;
};
// app.js renders before the add-on scripts load, so today's workout may already
// sit in memory without progression or adaptation. Rebuild it if it was never saved.
try{const id=sessionId(),s=data.sessions[id],stored=JSON.parse(localStorage.getItem(DATA_KEY)||'null');if(s&&!s.startedAt&&!completedSets(s).length&&!stored?.sessions?.[id])delete data.sessions[id];}catch{}
const exerciseBeforePlan=exerciseHTML;
exerciseHTML=function(e,i){
 const html=exerciseBeforePlan(e,i);let note='';
 if(e.up&&e.sets.some(v=>!v.done))note='<p class="progress-note"><span aria-hidden="true">↑</span><span>'+phrase('Прогрессия: ','Progression: ')+num(e.up.from)+' → '+num(e.up.to)+phrase(' кг — в прошлый раз все рабочие подходы с запасом',' kg — every working set hit the top last time')+'</span><button class="quiet" data-plan="keep" data-i="'+i+'">'+phrase('Оставить ','Keep ')+num(e.up.from)+'</button></p>';
 else if(e.coach&&e.sets.some(v=>!v.done))note='<p class="progress-note coach"><span aria-hidden="true">🧑‍🏫</span><span>'+phrase('Вес и повторы задал тренер','Weight and reps set by your coach')+'</span></p>';
 return note?html.replace('<div class="set-head">',note+'<div class="set-head">'):html;
};
function keepWeight(i){
 const id=sessionId(),ex=session().exercises[i];if(!ex?.up)return;const {from,to}=ex.up;
 if(mutate(next=>{const e=next.sessions[id].exercises[i];for(const v of e.sets)if(!v.done&&Number(v.w)===to)v.w=from;delete e.up;}))render();
}
// ---- Settings card -------------------------------------------------------
function progressionHTML(){
 const c=progressionCfg();
 return '<section class="panel settings-card" id="progression-card"><h2>'+phrase('Прогрессия весов','Weight progression')+'</h2>'+
  '<label class="checkbox-label"><input type="checkbox" id="prog-enabled" '+(c.enabled?'checked':'')+'><span>'+phrase('Повышать вес автоматически','Increase weight automatically')+'</span></label>'+
  '<p class="muted">'+phrase('Когда во всех рабочих подходах (самый большой вес прошлой тренировки) повторов не меньше плана + запас, следующая тренировка начнётся с весом выше на шаг, а повторы вернутся к плану. Разминочные подходы пирамиды не меняются. До 15 кг шаг не больше 1 кг.','When every working set (the heaviest weight last time) reaches the planned reps plus the headroom, the next workout starts one step heavier with reps back at the plan. Warm-up sets keep their weight. Below 15 kg the step is at most 1 kg.')+'</p>'+
  '<div class="form-grid"><label>'+phrase('Шаг, кг','Step, kg')+'<input id="prog-step" inputmode="decimal" value="'+esc(num(c.step))+'"></label><label>'+phrase('Шаг для гантелей, кг','Dumbbell step, kg')+'<input id="prog-dumbbell" inputmode="decimal" value="'+esc(num(c.dumbbell))+'"></label></div>'+
  '<label>'+phrase('Запас повторов сверх плана','Reps above the plan')+'<select id="prog-reps">'+[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(n===c.reps?'selected':'')+'>+'+n+'</option>').join('')+'</select></label>'+
  '<p class="form-error" id="prog-error" role="alert"></p></section>';
}
function saveProgression(){
 const get=s=>app.querySelector(s),step=decimal(get('#prog-step')?.value??''),db=decimal(get('#prog-dumbbell')?.value??''),err=get('#prog-error');
 if(!(step>0&&step<=50)||!(db>0&&db<=50)){if(err)err.textContent=phrase('Шаг — число от 0,25 до 50 кг, можно с запятой.','Step must be 0.25–50 kg.');return;}
 if(err)err.textContent='';
 const next={enabled:Boolean(get('#prog-enabled')?.checked),step:round2(step),dumbbell:round2(db),reps:Number(get('#prog-reps')?.value)||2};
 if(mutate(d=>{d.progression=next;}))notice(phrase('Настройки прогрессии сохранены.','Progression settings saved.'));
}
// ---- Trainee: banner about a coach change --------------------------------
function planLines(p,d){return (p?.[d]?.[1]||[]).map(e=>esc(displayName(e[0]))+' '+(Number(e[1])>0?num(e[1])+' '+phrase('кг','kg')+' · ':'')+e[2]+'×'+e[3]).join('<br>');}
function coachBannerHTML(){
 const cp=data.coachPlan;if(!cp||cp.seen)return '';
 const changed=plan.map((d,i)=>i).filter(i=>JSON.stringify(plan[i])!==JSON.stringify(cp.previous?.[i]));
 return '<section class="panel coach-banner" role="status"><h2>🧑‍🏫 '+esc(cp.name||phrase('Тренер','Coach'))+phrase(' обновил(а) твою программу',' updated your program')+'</h2><p class="muted">'+formatDate(cp.at.slice(0,10))+' · '+phrase('изменено дней: ','days changed: ')+changed.length+'</p>'+
  (changed.length?'<details><summary>'+phrase('Что поменялось','What changed')+'</summary>'+changed.map(i=>'<div class="trainee-session"><small>'+fullDays()[i]+'</small><b>'+esc(tr(plan[i][0]))+'</b><div class="trainee-ex">'+(planLines(plan,i)||phrase('Отдых','Rest'))+'</div></div>').join('')+'</details>':'')+
  '<div class="dialog-actions"><button class="quiet" data-plan="revert">'+phrase('Вернуть прежнюю','Restore previous')+'</button><button class="primary" data-plan="seen">'+phrase('Понятно','Got it')+'</button></div></section>';
}
function coachSeen(){if(mutate(next=>{next.coachPlan={...next.coachPlan,seen:true};}))render();}
function coachRevert(){
 const cp=data.coachPlan;if(!cp?.previous||!confirm(phrase('Вернуть программу, которая была до изменений тренера? История тренировок не изменится.','Restore the program you had before your coach changed it? Workout history stays.')))return;
 if(mutate(next=>{next.plan=clone(cp.previous);delete next.coachPlan;})){plan=clone(data.plan);render();notice(phrase('Прежняя программа восстановлена.','Previous program restored.'));}
}
// ---- Coach: edit a trainee's program -------------------------------------
let coachDraft=null;
function draftRowsHTML(){
 const d=coachDraft.plan[coachDraft.day];
 return d[1].map((e,k)=>'<fieldset class="plan-row"><div class="plan-row-head"><input data-pf="0" data-k="'+k+'" value="'+esc(e[0])+'" aria-label="'+phrase('Упражнение','Exercise')+'" placeholder="'+phrase('Упражнение','Exercise')+'"><button type="button" class="quiet icon-only" data-plan="row-del" data-k="'+k+'" aria-label="'+phrase('Удалить','Remove')+'">×</button></div><div class="plan-row-nums">'+
  [[1,phrase('Вес','Weight'),'decimal'],[2,phrase('Подх.','Sets'),'numeric'],[3,phrase('Повт.','Reps'),'numeric'],[4,phrase('Отдых, с','Rest, s'),'numeric']].map(([f,l,m])=>'<label>'+l+'<input data-pf="'+f+'" data-k="'+k+'" inputmode="'+m+'" value="'+esc(f===1?num(e[f]):e[f])+'"></label>').join('')+'</div></fieldset>').join('');
}
function paintCoachEditor(){
 const d=coachDraft.plan[coachDraft.day];
 editor.innerHTML='<form id="coach-plan-form" novalidate><h2 id="editor-title">'+phrase('Программа: ','Program: ')+esc(coachDraft.name||phrase('подопечный','trainee'))+'</h2>'+
  '<div class="days" role="group">'+dayNames().map((n,i)=>'<button type="button" data-plan="day" data-d="'+i+'" class="'+(i===coachDraft.day?'active':'')+'">'+n+'</button>').join('')+'</div>'+
  '<label>'+phrase('Название дня','Day title')+'<input data-pf="title" value="'+esc(d[1].length||d[0]!=='Отдых'?d[0]:'')+'" placeholder="'+phrase('Отдых','Rest')+'"></label>'+draftRowsHTML()+
  '<button type="button" class="wide" data-plan="row-add">+ '+phrase('Упражнение','Exercise')+'</button>'+
  '<p class="muted">'+phrase('Новые вес и повторы подопечный получит на ближайшей тренировке, дальше работает его прогрессия. История не меняется.','Your trainee gets the new weight and reps on the next workout; their progression continues from there. History is never changed.')+'</p>'+
  '<p class="form-error" id="coach-plan-error" role="alert"></p><div class="dialog-actions"><button type="button" class="quiet" data-plan="close">'+phrase('Отмена','Cancel')+'</button><button class="primary" '+(coachDraft.busy?'disabled':'')+'>'+phrase('Отправить','Send')+'</button></div></form>';
}
async function openCoachEditor(id){
 try{
  const r=await accountRequest('/api/social/trainee?id='+encodeURIComponent(id));
  if(!r.revision){notice(phrase('У подопечного ещё нет сохранённых данных — пусть откроет MAXREP.','Your trainee has no saved data yet — ask them to open MAXREP.'),true);return;}
  coachDraft={id,name:r.trainee?.name||'',revision:r.revision,plan:clone(r.plan||starterPlan),day:(new Date().getDay()+6)%7,busy:false};
  editorContext=null;paintCoachEditor();if(!editor.open)editor.showModal();
 }catch{notice(phrase('Не удалось загрузить программу подопечного.','Could not load the trainee program.'),true);}
}
function draftInput(el){
 if(!coachDraft||!el.dataset.pf)return;const d=coachDraft.plan[coachDraft.day];
 if(el.dataset.pf==='title'){d[0]=el.value.slice(0,200);return;}
 const row=d[1][Number(el.dataset.k)],f=Number(el.dataset.pf);if(!row)return;
 row[f]=f===0?el.value.slice(0,160):f===1?decimal(el.value):Number(el.value);
}
function cleanDraft(){
 return coachDraft.plan.map(([title,rows])=>{const list=rows.map(e=>[String(e[0]).trim(),e[1],e[2],e[3],e[4]]).filter(e=>e[0]);return [list.length?(String(title).trim()||phrase('Тренировка','Workout')):(String(title).trim()||'Отдых'),list];});
}
async function sendCoachPlan(){
 const p=cleanDraft(),err=editor.querySelector('#coach-plan-error');
 if(!validPlan(p)){if(err)err.textContent=phrase('Проверь числа: вес 0–2000 (можно 12,5), подходы 1–20, повторы 1–1000, отдых до 1800 с.','Check numbers: weight 0–2000, sets 1–20, reps 1–1000, rest up to 1800 s.');return;}
 coachDraft.busy=true;paintCoachEditor();
 try{
  await accountRequest('/api/social/trainee/plan?id='+encodeURIComponent(coachDraft.id),{method:'PUT',body:JSON.stringify({revision:coachDraft.revision,plan:p})});
  const name=coachDraft.name;coachDraft=null;editor.close();toast(phrase('Программа отправлена','Program sent')+(name?': '+name:''));
 }catch(e){
  coachDraft.busy=false;
  if(e.status===409&&e.body?.revision){coachDraft.revision=e.body.revision;paintCoachEditor();editor.querySelector('#coach-plan-error').textContent=phrase('Подопечный только что сохранил тренировку. Твои правки остались — нажми «Отправить» ещё раз.','Your trainee just saved a workout. Your edits are kept — press Send again.');}
  else{paintCoachEditor();editor.querySelector('#coach-plan-error').textContent=phrase('Не удалось отправить. Проверь интернет и попробуй ещё раз.','Could not send. Check your connection and try again.');}
 }
}
if(typeof traineeHTML==='function'){
 const traineeBeforePlan=traineeHTML;
 traineeHTML=function(c){return traineeBeforePlan(c).replace(/(data-social="trainee"[^>]*>[^<]*<\/button>)/,'$1<button class="wide" data-plan="edit" data-id="'+esc(c.id)+'">'+phrase('Править программу','Edit program')+'</button>');};
}
const settingsBeforePlan=settingsHTML;
settingsHTML=function(){const html=settingsBeforePlan(),mark='<section class="panel settings-card"><h2>'+phrase('Моя программа','My program');return html.includes(mark)?html.replace(mark,progressionHTML()+mark):html+progressionHTML();};
const homeBeforePlan=homeHTML;
homeHTML=function(){const html=homeBeforePlan(),banner=coachBannerHTML(),i=html.indexOf('<div class="days"');return !banner?html:i<0?banner+html:html.slice(0,i)+banner+html.slice(i);};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b?.dataset.plan)return;
 switch(b.dataset.plan){
  case 'keep':keepWeight(Number(b.dataset.i));break;
  case 'seen':coachSeen();break;
  case 'revert':coachRevert();break;
  case 'edit':openCoachEditor(b.dataset.id);break;
  case 'close':coachDraft=null;editor.close();break;
  case 'day':if(coachDraft){coachDraft.day=Number(b.dataset.d);paintCoachEditor();}break;
  case 'row-add':if(coachDraft&&coachDraft.plan[coachDraft.day][1].length<100){const d=coachDraft.plan[coachDraft.day];if(!d[1].length&&d[0]==='Отдых')d[0]='';d[1].push(['',0,3,10,90]);paintCoachEditor();[...editor.querySelectorAll('[data-pf="0"]')].at(-1)?.focus?.();}break;
  case 'row-del':if(coachDraft){coachDraft.plan[coachDraft.day][1].splice(Number(b.dataset.k),1);paintCoachEditor();}break;
 }
});
editor.addEventListener('input',e=>draftInput(e.target));
editor.addEventListener('submit',e=>{if(e.target.id==='coach-plan-form'){e.preventDefault();sendCoachPlan();}});
app.addEventListener('change',e=>{if(/^prog-/.test(e.target.id||''))saveProgression();});
// Pick up a coach's change when the app comes back to the foreground.
document.addEventListener('visibilitychange',async()=>{
 if(document.hidden||typeof cloudReady==='undefined'||!cloudReady||cloudDirty||cloudBusy||cloudConflict)return;
 try{const r=await accountRequest('/api/state');if(r.revision!==cloudRevision&&r.state&&validateBackup(r.state)&&!cloudDirty){applyState(r.state);cloudBase=r.state;cloudRevision=r.revision;storeSync();}}catch{}
});
render();
