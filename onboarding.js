'use strict';
// First-run questionnaire and the programs built from it (0.9.0).
// Only accounts that have never been used see it: no profile, no logged sets and an
// untouched starter program. Everyone else keeps their program and history.
// Every exercise is a catalogue one, so auto.js can rotate it by the user's reports.
// From two days a week up, chest, back and legs are each trained at least twice.
const BEGINNER={
 fullA:['Всё тело',['Жим ногами','Хаммер','Горизонтальная тяга','Махи в стороны','Планка (секунды)']],
 fullB:['Всё тело',['Жим ногами','Жим от груди в тренажёре','Вертикальная тяга широким хватом','Сгибания ног','Скручивания в тренажёре']],
 upperA:['Верх',['Хаммер','Горизонтальная тяга','Жим на плечи в тренажёре','Вертикальная тяга широким хватом','Бицепс сидя','Трицепс с канатиком']],
 lowerA:['Низ',['Жим ногами','Сгибания ног','Разгибания ног','Икры','Планка (секунды)']],
 upperB:['Верх',['Жим от груди в тренажёре','Вертикальная тяга узким хватом','Горизонтальная тяга одной рукой','Махи в стороны','Бицепс в кроссовере','Трицепс с прямой рукоятью']],
 lowerB:['Низ',['Жим ногами','Сгибания ног сидя','Разгибания ног по одной','Икры сидя','Скручивания в тренажёре']]
};
const EXPERIENCED={
 fullA:['Всё тело',['Приседания со штангой','Жим штанги лёжа','Горизонтальная тяга','Махи в стороны','Сгибания ног','Планка (секунды)']],
 fullB:['Всё тело',['Румынская тяга','Жим гантелей в наклоне','Вертикальная тяга широким хватом','Жим ногами','Бицепс сидя','Трицепс с канатиком']],
 upperA:['Верх',['Жим штанги лёжа','Горизонтальная тяга','Жим гантелей сидя','Вертикальная тяга широким хватом','Бицепс сидя','Трицепс с канатиком']],
 lowerA:['Низ',['Приседания со штангой','Румынская тяга','Разгибания ног','Сгибания ног','Икры','Скручивания мяу мяу']],
 upperB:['Верх',['Жим гантелей в наклоне','Тяга с упором грудью','Вертикальная тяга узким хватом','Сведения в кроссовере','Махи в стороны','Обратная бабочка']],
 lowerB:['Низ',['Жим ногами','Ягодичный мост','Сгибания ног сидя','Разгибания ног по одной','Икры сидя','Скручивания в тренажёре']],
 pushA:['Грудь / плечи / трицепс',['Жим штанги лёжа','Жим гантелей в наклоне','Жим на плечи в тренажёре','Махи в стороны','Трицепс с канатиком']],
 pullA:['Спина / бицепс',['Вертикальная тяга широким хватом','Горизонтальная тяга','Обратная бабочка','Бицепс сидя','Молоточки']],
 pushB:['Грудь / плечи / трицепс',['Жим гантелей сидя','Жим в наклоне в Смите','Сведения в кроссовере','Махи в стороны в кроссовере','Трицепс из-за головы']],
 pullB:['Спина / бицепс',['Тяга с упором грудью','Вертикальная тяга узким хватом','Тяга каната к лицу','Бицепс в кроссовере','Молоточки с канатиком']]
};
EXPERIENCED.legsA=['Ноги / пресс',EXPERIENCED.lowerA[1]];EXPERIENCED.legsB=['Ноги / пресс',EXPERIENCED.lowerB[1]];
// Order of workouts by the number of training days a week.
const WEEKS={
 beginner:[['fullA'],['fullA','fullB'],['fullA','fullB','fullA'],['upperA','lowerA','upperB','lowerB']],
 experienced:[['fullA'],['fullA','fullB'],['upperA','lowerA','fullB'],['upperA','lowerA','upperB','lowerB'],['upperA','lowerA','pushB','pullB','legsB'],['pushA','pullA','legsA','pushB','pullB','legsB']]
};
Object.assign(dict,{'Всё тело':'Full body','Верх':'Upper body','Низ':'Lower body','Грудь / плечи / трицепс':'Chest / shoulders / triceps'});
for(const title of new Set([...Object.values(BEGINNER),...Object.values(EXPERIENCED)].map(d=>d[0])))for(const letter of ['A','B'])dict[title+' '+letter]=dict[title]+' '+letter;
// [sets, reps, rest] for the first two compound lifts, other compound lifts and isolation work.
const LOADS={
 beginner:{strength:[[2,8,120],[2,8,120],[2,12,90]],muscle:[[2,10,120],[2,10,120],[2,12,90]],general:[[2,12,120],[2,12,120],[2,12,90]]},
 experienced:{strength:[[3,5,180],[3,8,180],[2,12,90]],muscle:[[4,8,180],[3,10,180],[3,12,90]],general:[[3,10,120],[3,10,120],[2,12,90]]}
};
function programRows(names,level,goal){
 const [main,compound,isolation]=LOADS[level][goal];let lifts=0;
 return names.map(name=>{
  if(timed(name))return [name,0,isolation[0],30,90];
  const [sets,reps,rest]=catalogItem(name).compound?(lifts++<2?main:compound):isolation;
  // Zero is an unset load: the trainee picks the first weight.
  return [name,0,sets,reps,rest];
 });
}
function buildProgram(profile){
 const days=profileWeekdays(profile),templates=profile.level==='experienced'?EXPERIENCED:BEGINNER,weeks=WEEKS[profile.level];
 const week=weeks[Math.min(days.length,weeks.length)-1],keys=days.map((_,i)=>week[i%week.length]);
 const result=Array.from({length:7},()=>['Отдых',[]]);
 days.forEach((d,i)=>{
  const [title,names]=templates[keys[i]],twins=new Set(keys.filter(k=>templates[k][0]===title)).size>1;
  result[d]=[title+(twins?' '+keys[i].at(-1):''),programRows(names,profile.level,profile.goal)];
 });
 return result;
}
// ---- Questionnaire -------------------------------------------------------
// In Telegram wait for the server: a new phone may belong to an existing user.
const isNewUser=()=>!storageBlocked&&!conflict&&!data.profile&&!data.coachPlan&&!completed().length&&same(plan,starterPlan)&&(launchUser==='local'||cloudReady&&!cloudConflict);
const USUAL_DAYS={beginner:[0,2,4],experienced:[0,1,3,4]};
const intro={level:'beginner',goal:'general',weekdays:[...USUAL_DAYS.beginner],daysTouched:false};
const introProfile=()=>({level:intro.level,goal:intro.goal,days:intro.weekdays.length,weekdays:[...intro.weekdays],adaptive:true});
function introDaysText(){
 const n=intro.weekdays.length;
 if(!n)return phrase('Выбери хотя бы один день.','Choose at least one day.');
 if(n===7)return phrase('Оставь хотя бы один день на отдых.','Leave at least one day for rest.');
 if(intro.level==='beginner'&&n>3)return phrase('Для начала хватит 2–3 дней, лучше через день.','2–3 days are enough to start, ideally with a day between.');
 return phrase('Выбрано дней: ','Days selected: ')+n;
}
const introReady=()=>intro.weekdays.length>0&&intro.weekdays.length<7;
function introPreviewHTML(){
 if(!introReady())return '';
 const p=buildProgram(introProfile());
 return '<h2>'+phrase('Твоя неделя','Your week')+'</h2><ul>'+intro.weekdays.map(d=>'<li><b>'+dayNames()[d]+'</b><span>'+esc(tr(p[d][0]))+'</span><small>'+p[d][1].length+' '+phrase('упр.','exercises')+'</small></li>').join('')+'</ul>';
}
function introHTML(){
 const choice=(name,title,items)=>'<fieldset class="intro-group"><legend>'+title+'</legend>'+items.map(([v,t,note])=>'<label class="intro-option"><input type="radio" name="'+name+'" value="'+v+'" '+(intro[name]===v?'checked':'')+'><span><b>'+t+'</b>'+(note?'<small>'+note+'</small>':'')+'</span></label>').join('')+'</fieldset>';
 return '<form id="intro-form"><h1>'+phrase('Соберём твою программу','Let’s build your program')+'</h1><p class="muted">'+phrase('Ответь на три вопроса. Дальше тренировки будут меняться по твоим отчётам.','Answer three questions. After that, workouts adapt to your logs.')+'</p>'+
  choice('level',phrase('Опыт','Experience'),[['beginner',phrase('Новичок','Beginner'),phrase('Меньше полугода или после долгого перерыва','Under six months, or back after a long break')],['experienced',phrase('Опытный','Experienced'),phrase('Тренируюсь регулярно больше полугода','Training regularly for over six months')]])+
  choice('goal',phrase('Цель','Goal'),[['general',phrase('Форма и самочувствие','General fitness')],['muscle',phrase('Мышечная масса','Muscle')],['strength',phrase('Сила','Strength')]])+
  '<fieldset class="schedule-picker intro-group"><legend>'+phrase('Дни тренировок','Training days')+'</legend><div class="schedule-days">'+dayNames().map((name,i)=>'<label><input type="checkbox" name="introDay" value="'+i+'" '+(intro.weekdays.includes(i)?'checked':'')+'><span>'+esc(name)+'</span></label>').join('')+'</div><p id="intro-days" class="storage-note" aria-live="polite">'+introDaysText()+'</p></fieldset>'+
  '<section class="panel intro-week" id="intro-week">'+introPreviewHTML()+'</section>'+
  '<button class="primary wide" type="submit" '+(introReady()?'':'disabled')+'>'+phrase('Собрать программу','Build my program')+'</button><button class="quiet wide" type="button" data-intro="skip">'+phrase('Пропустить и начать с простой программы','Skip and start with a simple program')+'</button><p class="storage-note">'+phrase('Всё можно поменять в настройках.','You can change everything in Settings.')+'</p></form>';
}
function saveIntro(profile,program){
 // Prepared workouts without a single logged set are rebuilt from the new program.
 if(!mutate(next=>{next.profile=profile;next.plan=program;for(const [id,s] of Object.entries(next.sessions))if(!completedSets(s).length)delete next.sessions[id];}))return;
 plan=clone(data.plan);
 // Open the nearest workout instead of a possible rest day.
 const now=(new Date().getDay()+6)%7;day=Array.from({length:7},(_,i)=>(now+i)%7).find(d=>plan[d][1].length)??now;
 workoutOpen=false;navigate('work');
 toast(phrase('Программа готова. Ближайшая тренировка: ','Your program is ready. Next workout: ')+fullDays()[day].toLowerCase()+'.');
}
const homeBeforeIntro=homeHTML;
homeHTML=function(){return isNewUser()?introHTML():homeBeforeIntro();};
app.addEventListener('change',e=>{
 const form=e.target.closest?.('#intro-form');if(!form)return;
 const {name,value}=e.target;
 if(name==='introDay'){intro.daysTouched=true;intro.weekdays=[...form.querySelectorAll('[name=introDay]:checked')].map(x=>Number(x.value)).sort((a,b)=>a-b);}
 else if(name==='level'||name==='goal'){
  intro[name]=value;
  if(name==='level'&&!intro.daysTouched){intro.weekdays=[...USUAL_DAYS[value]];form.querySelectorAll('[name=introDay]').forEach(x=>{x.checked=intro.weekdays.includes(Number(x.value));});}
 }
 form.querySelector('#intro-days').textContent=introDaysText();
 const week=form.querySelector('#intro-week');week.innerHTML=introPreviewHTML();week.hidden=!introReady();
 form.querySelector('[type=submit]').disabled=!introReady();
});
app.addEventListener('submit',e=>{
 if(e.target.id!=='intro-form')return;e.preventDefault();
 if(isNewUser()&&introReady()){const profile=introProfile();saveIntro(profile,buildProgram(profile));}
});
document.addEventListener('click',e=>{if(e.target.closest('button')?.dataset.intro==='skip'&&isNewUser())saveIntro(defaultProfile(),clone(starterPlan));});
render();
