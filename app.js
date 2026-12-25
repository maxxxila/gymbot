'use strict';
const VERSION = '0.10.0';
const tg = window.Telegram?.WebApp;
const launchUser = tg?.initData && Number.isSafeInteger(tg?.initDataUnsafe?.user?.id) && tg.initDataUnsafe.user.id>0 ? String(tg.initDataUnsafe.user.id) : 'local';
const accountSuffix = launchUser==='local'?'':':'+launchUser;
const ACCOUNT_DATA_KEY = 'maxxxila-gym-v1'+accountSuffix;
const ACCOUNT_PREFS_KEY = 'maxxxila-gym-preferences'+accountSuffix;
const ACCOUNT_TIMER_KEY = 'maxrep-rest-timer'+accountSuffix;
// Continue the owner's existing device log while the account server is unavailable.
// This username hint selects local storage only; the server must verify ownership
// before any legacy records can be copied to a personal account or uploaded.
let legacyLocal = false;
try { legacyLocal=launchUser!=='local' && tg.initDataUnsafe.user.username?.toLowerCase()==='maxxxila' && !localStorage.getItem(ACCOUNT_DATA_KEY) && Boolean(localStorage.getItem('maxxxila-gym-v1')); } catch {}
let DATA_KEY = legacyLocal?'maxxxila-gym-v1':ACCOUNT_DATA_KEY;
let PREFS_KEY = legacyLocal?'maxxxila-gym-preferences':ACCOUNT_PREFS_KEY;
let TIMER_KEY = legacyLocal?'maxrep-rest-timer':ACCOUNT_TIMER_KEY;
const app = document.querySelector('#app');
const editor = document.querySelector('#editor');
const clone = value => JSON.parse(JSON.stringify(value));
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = value => String(value).toLowerCase().replace(/ё/g,'е').replace(/[–—-]/g,' ').replace(/\s+/g,' ').trim();
const dateKey = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const today = () => dateKey(new Date());
const isRecord = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dateKey(new Date(s+'T12:00:00')) === s;
const validNumber = (v,max,integer=false,empty=false) => (empty && v==='') || ((typeof v==='number' || (typeof v==='string' && v.trim()!=='')) && Number.isFinite(Number(v)) && Number(v)>=0 && Number(v)<=max && (!integer || Number.isInteger(Number(v))));
// Imported rows (0.10.0) carry {at, sets?}: import time and per-set weight and reps.
const validImported = m => isRecord(m) && typeof m.at==='string' && m.at.length<=40 && Number.isFinite(Date.parse(m.at)) && Object.keys(m).every(k=>k==='at'||k==='sets') && (m.sets===undefined || (Array.isArray(m.sets) && m.sets.length>0 && m.sets.length<=20 && m.sets.every(s=>Array.isArray(s) && s.length===2 && validNumber(s[0],2000) && validNumber(s[1],1000,true) && Number(s[1])>0)));
function validPlan(p) {
  return Array.isArray(p) && p.length===7 && p.every(d => Array.isArray(d) && typeof d[0]==='string' && d[0].length<=200 && Array.isArray(d[1]) && d[1].length<=100 && d[1].every(e => Array.isArray(e) && typeof e[0]==='string' && e[0].trim().length>0 && e[0].length<=160 && validNumber(e[1],2000) && validNumber(e[2],20,true) && Number(e[2])>0 && validNumber(e[3],1000,true) && Number(e[3])>0 && validNumber(e[4],1800,true) && (e[5]===undefined || validImported(e[5]))));
}
function validateBackup(x) {
  if (!isRecord(x) || !isRecord(x.sessions) || (x.plan!==undefined && !validPlan(x.plan))) return false;
  return Object.entries(x.sessions).every(([id,s]) => isRecord(s) && isDate(s.date) && Number.isInteger(s.day) && s.day>=0 && s.day<7 && id===s.date+'_'+s.day && Array.isArray(s.exercises) && s.exercises.length<=100 && s.exercises.every(e => isRecord(e) && typeof e.name==='string' && e.name.trim().length>0 && e.name.length<=160 && (e.t===undefined || validNumber(e.t,1800,true)) && Array.isArray(e.sets) && e.sets.length<=500 && e.sets.every(v => isRecord(v) && typeof v.done==='boolean' && validNumber(v.w,2000,false,!v.done) && validNumber(v.r,1000,true,!v.done) && (!v.done || Number(v.r)>0))));
}
let data = {sessions:{}};
let prefs = {lang:'ru',size:'normal'};
let storageBlocked = false;
let conflict = false;
let rawBackup = null;
try {
  rawBackup = localStorage.getItem(DATA_KEY);
  if (rawBackup) { const x=JSON.parse(rawBackup); if (!validateBackup(x)) throw Error('invalid'); data=x; }
} catch { storageBlocked=true; }
try { const p=JSON.parse(localStorage.getItem(PREFS_KEY)); if (p && ['ru','en'].includes(p.lang) && ['compact','normal','large'].includes(p.size)) prefs=p; } catch {}
let plan = clone(data.plan || (rawBackup?defaultPlan:starterPlan));
let day = (new Date().getDay()+6)%7;
let tab = ['history','progress','settings','profile'].includes(new URLSearchParams(location.search).get('tab')) ? new URLSearchParams(location.search).get('tab') : 'work';
let workoutOpen = false;
let quickPending = null;
let quickUndo = null;
let quickMessage = '';
let quickDraft = '';
let currentDate = today();
let rest = null;
let restInterval;
let editorContext = null;
let importInProgress = false;
const phrase = (ru,en) => prefs.lang==='en' ? en : ru;
const tr = s => prefs.lang==='en' ? (dict[s] || s) : s;
const displayName = name => name==='Скручивания мяу мяу' ? phrase('Скручивания в кроссовере','Cable crunches') : tr(name);
const dayNames = () => phrase(['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);
const fullDays = () => phrase(['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'],['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']);
const locale = () => prefs.lang==='en' ? 'en-GB' : 'ru-RU';
const formatDate = value => new Date(value+'T12:00:00').toLocaleDateString(locale(),{day:'numeric',month:'short'});
const num = value => Number(value).toLocaleString(locale(),{maximumFractionDigits:1});
const timed = name => /планка|plank/i.test(name);
const glyphs = {
  work:'<path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"/>',
  history:'<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-11 5h6"/>',
  progress:'<path d="M4 19V5m0 14h16M7 15l5-5 3 3 5-7"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>', check:'<path d="m5 12 4 4L19 6"/>'
};
const icon = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[k]+'</svg>';
function notice(message,error=false) { const el=document.querySelector('#notice'); el.hidden=!message; el.className=error?'error':''; el.textContent=message; }
function storageWarning() {
  if (storageBlocked) notice(phrase('Не удалось прочитать сохранённые данные. Запись приостановлена. В настройках можно скачать исходную копию и импортировать исправную.','Saved data could not be read. Saving is paused. Download the original in Settings and import a valid backup.'),true);
  if (conflict) { notice(phrase('Данные изменились в другом окне. Обнови страницу перед продолжением.','Data changed in another window. Reload before continuing.'),true); const b=document.createElement('button'); b.textContent=phrase('Обновить','Reload'); b.onclick=()=>location.reload(); document.querySelector('#notice').append(b); }
}
function persist(next) {
  if (storageBlocked || conflict) { storageWarning(); return false; }
  if (!validateBackup(next)) {notice(phrase('Изменения не сохранены: проверь числа и количество упражнений.','Changes were not saved. Check numbers and exercise limits.'),true);return false;}
  try { localStorage.setItem(DATA_KEY,JSON.stringify(next)); data=next; return true; }
  catch { notice(phrase('Не удалось сохранить изменения. Освободи место на устройстве или скачай копию в настройках.','Changes could not be saved. Free up device storage or download a backup in Settings.'),true); return false; }
}
function mutate(action) { const next=clone(data); action(next); if (!persist(next)) return false; quickUndo=null; return true; }
function sessionId() { return today()+'_'+day; }
function session() {
  const id=sessionId();
  if (!data.sessions[id]) {
    const old=Object.values(data.sessions).filter(s=>s.day===day && s.date<today() && s.exercises.some(e=>e.sets.some(x=>x.done))).sort((a,b)=>b.date.localeCompare(a.date))[0];
    data.sessions[id]={date:today(),day,exercises:plan[day][1].map(([name,w,n,r,t])=> {
      const last=old?.exercises.find(e=>e.name===name)?.sets.filter(x=>x.done);
      return {name,t,sets:Array.from({length:n},(_,i)=>({w:last?.[i]?.w??last?.at(-1)?.w??w,r:last?.[i]?.r??last?.at(-1)?.r??r,done:false}))};
    })};
  }
  return data.sessions[id];
}
const completed = () => Object.values(data.sessions).filter(s=>s.exercises.some(e=>e.sets.some(x=>x.done))).sort((a,b)=>a.date.localeCompare(b.date)||a.day-b.day);
const completedSets = s => s.exercises.flatMap(e=>e.sets.filter(x=>x.done));
const volume = s => s.exercises.filter(e=>!timed(e.name)).flatMap(e=>e.sets.filter(x=>x.done)).reduce((a,x)=>a+Number(x.w)*Number(x.r),0);
function weekCount() { const d=new Date(); d.setDate(d.getDate()-(d.getDay()+6)%7); return new Set(completed().filter(s=>s.date>=dateKey(d)&&s.date<=today()).map(s=>s.date)).size; }
// Weights accept both "12.5" and "12,5" (iOS Russian decimal keyboard types a comma).
const decimal = value => { const t=String(value).trim().replace(',','.'); return /^\d+(\.\d+)?\.?$/.test(t) ? Number(t) : NaN; };
// Dumbbell counter: every calendar day with at least one logged set.
const trainingDays = () => new Set(completed().map(s=>s.date)).size;
const weekStart = date => { const d=new Date(date+'T12:00:00'); d.setDate(d.getDate()-(d.getDay()+6)%7); return dateKey(d); };
function longestWeekStreak(dates) {
  const weeks=[...new Set(dates.map(weekStart))].sort();let best=0,run=0,prev=null;
  for (const w of weeks) { const d=new Date(w+'T12:00:00'); d.setDate(d.getDate()-7); run=prev===dateKey(d)?run+1:1; best=Math.max(best,run); prev=w; }
  return best;
}
// Achievements are derived from the saved history, so everything already earned
// is granted retroactively and nothing extra needs to be stored or synced.
function achievementStats() {
  const ss=completed(),goal=Math.max(1,plan.filter(d=>d[1].length).length),perWeek={},best={},names=new Set();let records=0,heavy=0,bigSession=0,weekend=0,early=0,late=0,feedback=0;
  for (const s of ss) {
    perWeek[weekStart(s.date)]=(perWeek[weekStart(s.date)]||new Set()).add(s.date);
    bigSession=Math.max(bigSession,completedSets(s).length);if([0,6].includes(new Date(s.date+'T12:00:00').getDay()))weekend++;if(s.feedback)feedback++;
    const started=s.startedAt?new Date(s.startedAt):null;if(started&&!Number.isNaN(started.getTime())){if(started.getHours()<9)early++;if(started.getHours()>=21)late++;}
    for (const e of s.exercises) if (e.sets.some(x=>x.done)) names.add(norm(e.name));
    for (const e of s.exercises) { if (timed(e.name)) continue; const done=e.sets.filter(x=>x.done).map(x=>Number(x.w)).filter(Number.isFinite); if (!done.length) continue; const top=Math.max(...done); if (best[e.name]!==undefined && top>best[e.name]) records++; best[e.name]=Math.max(best[e.name]??0,top); heavy=Math.max(heavy,top); }
  }
  return {workouts:ss.length,days:trainingDays(),sets:ss.reduce((n,s)=>n+completedSets(s).length,0),tons:ss.reduce((n,s)=>n+volume(s),0)/1000,streak:longestWeekStreak(ss.map(s=>s.date)),fullWeeks:Object.values(perWeek).filter(d=>d.size>=goal).length,records,heavy,exercises:names.size,bigSession,weekend,early,late,feedback};
}
const achievementList = () => [
  ['first','workouts',1,'🏁',phrase('Первый шаг','First step'),phrase('Первая тренировка','First workout')],
  ['w10','workouts',10,'💪',phrase('В ритме','In rhythm'),phrase('10 тренировок','10 workouts')],
  ['w25','workouts',25,'🔥',phrase('Втянулся','Hooked'),phrase('25 тренировок','25 workouts')],
  ['w50','workouts',50,'⚡',phrase('Железный','Iron'),phrase('50 тренировок','50 workouts')],
  ['w100','workouts',100,'👑',phrase('Сотка','Century'),phrase('100 тренировок','100 workouts')],
  ['week','fullWeeks',1,'📅',phrase('Неделя по плану','On-plan week'),phrase('Все тренировки недели по программе','All planned workouts in a week')],
  ['s4','streak',4,'🗓️',phrase('Месяц без пропусков','Month unbroken'),phrase('4 недели подряд с тренировками','4 weeks in a row')],
  ['s12','streak',12,'🛡️',phrase('Дисциплина','Discipline'),phrase('12 недель подряд','12 weeks in a row')],
  ['pr1','records',1,'📈',phrase('Новый рекорд','New record'),phrase('Побит личный рекорд по весу','Beat a personal weight record')],
  ['pr10','records',10,'🚀',phrase('Рекордсмен','Record breaker'),phrase('10 личных рекордов','10 personal records')],
  ['sets100','sets',100,'✅',phrase('Сто подходов','100 sets'),phrase('100 записанных подходов','100 logged sets')],
  ['sets1000','sets',1000,'🏆',phrase('Тысяча подходов','1000 sets'),phrase('1000 записанных подходов','1000 logged sets')],
  ['t10','tons',10,'🏋️',phrase('10 тонн','10 tonnes'),phrase('Суммарный объём 10 т','10 t total volume')],
  ['t100','tons',100,'🦾',phrase('100 тонн','100 tonnes'),phrase('Суммарный объём 100 т','100 t total volume')],
  ['w200','workouts',200,'💎',phrase('Двести','Two hundred'),phrase('200 тренировок','200 workouts')],
  ['d30','days',30,'🏋️',phrase('30 гантелек','30 dumbbells'),phrase('30 дней с тренировками','30 training days')],
  ['d100','days',100,'🥇',phrase('100 гантелек','100 dumbbells'),phrase('100 дней с тренировками','100 training days')],
  ['d365','days',365,'🌍',phrase('Год в зале','A year of training'),phrase('365 дней с тренировками','365 training days')],
  ['week4','fullWeeks',4,'📆',phrase('Месяц по плану','Month on plan'),phrase('4 недели, выполненные по программе','4 weeks completed on plan')],
  ['s26','streak',26,'🧱',phrase('Полгода без пропусков','Half a year unbroken'),phrase('26 недель подряд','26 weeks in a row')],
  ['s52','streak',52,'🗿',phrase('Год без пропусков','A year unbroken'),phrase('52 недели подряд','52 weeks in a row')],
  ['pr25','records',25,'🌋',phrase('Неудержимый','Unstoppable'),phrase('25 личных рекордов','25 personal records')],
  ['pr50','records',50,'☄️',phrase('Ломаю потолки','Ceiling breaker'),phrase('50 личных рекордов','50 personal records')],
  ['sets5000','sets',5000,'🌌',phrase('Пять тысяч','Five thousand'),phrase('5000 записанных подходов','5000 logged sets')],
  ['t500','tons',500,'🚛',phrase('500 тонн','500 tonnes'),phrase('Суммарный объём 500 т','500 t total volume')],
  ['t1000','tons',1000,'🌠',phrase('Атлант','Atlas'),phrase('Суммарный объём 1000 т','1000 t total volume')],
  ['h50','heavy',50,'🪨',phrase('Полсотни','Fifty'),phrase('Подход с весом от 50 кг','A set with 50 kg or more')],
  ['h100','heavy',100,'🐻',phrase('Сотка на снаряде','Triple digits'),phrase('Подход с весом от 100 кг','A set with 100 kg or more')],
  ['h150','heavy',150,'🦍',phrase('Тяжеловес','Heavyweight'),phrase('Подход с весом от 150 кг','A set with 150 kg or more')],
  ['ex10','exercises',10,'🧭',phrase('Разносторонний','Versatile'),phrase('10 разных упражнений','10 different exercises')],
  ['ex25','exercises',25,'🗺️',phrase('Энциклопедист','Encyclopedist'),phrase('25 разных упражнений','25 different exercises')],
  ['big30','bigSession',30,'🏃',phrase('Марафон','Marathon'),phrase('30 подходов за одну тренировку','30 sets in one workout')],
  ['weekend10','weekend',10,'🎉',phrase('Выходной воин','Weekend warrior'),phrase('10 тренировок в выходные','10 weekend workouts')],
  ['early10','early',10,'🌅',phrase('Ранняя пташка','Early bird'),phrase('10 тренировок до 9 утра','10 workouts before 9 am')],
  ['late10','late',10,'🌙',phrase('Ночная смена','Night shift'),phrase('10 тренировок после 21:00','10 workouts after 9 pm')],
  ['fb10','feedback',10,'📝',phrase('Рефлексия','Reflection'),phrase('10 оценённых тренировок','10 rated workouts')]
];
function achievements() { const st=achievementStats(); return achievementList().map(([id,key,need,emoji,title,text])=>({id,emoji,title,text,need,have:st[key],got:st[key]>=need})); }
function achievementsHTML() {
  const list=achievements(),got=list.filter(a=>a.got).length;
  return '<section class="panel achievements"><div class="section-row"><h2>'+phrase('Достижения','Achievements')+'</h2><small>'+got+' / '+list.length+'</small></div><div class="badge-grid">'+list.map(a=>'<div class="badge '+(a.got?'got':'')+'" title="'+esc(a.text)+'"><span class="badge-emoji" aria-hidden="true">'+a.emoji+'</span><b>'+esc(a.title)+'</b><small>'+(a.got?esc(a.text):num(Math.min(a.have,a.need))+' / '+num(a.need))+'</small></div>').join('')+'</div></section>';
}
let toastTimer;
function toast(message) {
  try { let el=document.querySelector('#toast'); if (!el) { el=document.createElement('div'); el.id='toast'; el.setAttribute('role','status'); document.body.append(el); }
    el.textContent=message; el.hidden=false; clearTimeout(toastTimer); toastTimer=setTimeout(()=>{el.hidden=true;},5000); haptic('medium'); } catch {}
}
function achievementsLinkHTML() { const list=achievements(),got=list.filter(a=>a.got); return '<button class="panel achievements-link" data-tab="profile"><span>'+(got.slice(-3).map(a=>a.emoji).join(' ')||'🏅')+'</span><b>'+phrase('Достижения','Achievements')+'</b><small>'+got.length+' / '+list.length+'</small>'+icon('arrow')+'</button>'; }
function announceAchievements() {
  if (storageBlocked||conflict) return;
  const key='maxrep-achievements'+accountSuffix,got=achievements().filter(a=>a.got);let seen=null;
  try { seen=JSON.parse(localStorage.getItem(key)); } catch {}
  const fresh=got.filter(a=>!Array.isArray(seen)||!seen.includes(a.id));
  try { localStorage.setItem(key,JSON.stringify(got.map(a=>a.id))); } catch { return; }
  if (!fresh.length) return;
  toast(fresh.length>3?phrase('Новые достижения: ','New achievements: ')+fresh.length+' '+fresh.slice(0,3).map(a=>a.emoji).join('')+'… '+phrase('Смотри в профиле.','See your profile.'):phrase('Новое достижение: ','New achievement: ')+fresh.map(a=>a.emoji+' '+a.title).join(', '));
}
function haptic(type='light') { try { tg?.HapticFeedback?.impactOccurred(type); } catch {} }
function saveRest() { try { if (rest) localStorage.setItem(TIMER_KEY,JSON.stringify(rest)); else localStorage.removeItem(TIMER_KEY); } catch {} }
function stopRest() { rest=null; clearInterval(restInterval); saveRest(); paintRest(); }
function startRest(seconds,name) { const sec=Number(seconds); if (!Number.isFinite(sec)||sec<=0) {stopRest();return;} rest={deadline:Date.now()+sec*1000,name,session:sessionId()}; saveRest(); paintRest(); clearInterval(restInterval); restInterval=setInterval(paintRest,250); }
function paintRest() {
  const el=document.querySelector('#timer'); el.hidden=!rest; document.body.classList.toggle('timing',!!rest); if (!rest) return;
  const n=Math.max(0,Math.ceil((rest.deadline-Date.now())/1000));
  if (!n && !rest.notified) { rest.notified=true; saveRest(); clearInterval(restInterval); window.maxrepRestAlert?.(); }
  const signature=prefs.lang+':'+Boolean(n);
  if (el.dataset.state!==signature) {
    el.dataset.state=signature;
    el.innerHTML='<b role="timer"></b><span class="timer-label">'+(n?phrase('Отдых между подходами','Rest between sets'):phrase('Можно продолжать','Ready for the next set'))+'</span>'+(n?'<button data-action="rest-more">+30 '+phrase('с','s')+'</button>':'')+'<button data-action="rest-stop">'+phrase('Закрыть','Dismiss')+'</button>';
  }
  el.querySelector('b').textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
}
try { const r=JSON.parse(localStorage.getItem(TIMER_KEY)); if (r && Number.isFinite(r.deadline) && r.deadline>Date.now() && r.deadline-Date.now()<=1800000 && typeof r.session==='string') {rest=r;restInterval=setInterval(paintRest,250);} else localStorage.removeItem(TIMER_KEY); } catch {}
function daysHTML() { return '<div class="days" role="group" aria-label="'+phrase('День программы','Program day')+'">'+dayNames().map((n,i)=>'<button data-day="'+i+'" class="'+(i===day?'active':'')+'" aria-pressed="'+(i===day)+'">'+n+'</button>').join('')+'</div>'; }
function quickHTML() {
  let html='<section class="panel quick-card"><h2>'+phrase('Быстрая запись','Quick log')+'</h2><form id="quick-form"><input id="quick-text" aria-label="'+phrase('Упражнение, вес и повторы','Exercise, weight and reps')+'" autocomplete="off" maxlength="220" value="'+esc(quickDraft)+'" placeholder="'+phrase('Упражнение, вес, повторы','Exercise, weight, reps')+'"><button class="primary" type="submit">'+phrase('Записать','Log set')+'</button></form><small>'+phrase('Название, вес и повторы через пробел. Несколько подходов — добавь × и их количество.','Name, weight and reps separated by spaces. For multiple sets, add × and the set count.')+'</small>';
  if (quickMessage) html+='<p class="quick-feedback" role="status">'+esc(quickMessage)+'</p>';
  if (quickPending?.id===sessionId()) html+='<div class="choices">'+quickPending.choices.map((name,i)=>'<button data-choice="'+i+'">'+esc(displayName(name))+'</button>').join('')+'<button class="quiet" data-action="quick-cancel">'+phrase('Отмена','Cancel')+'</button></div>';
  if (quickUndo?.id===sessionId()) html+='<button class="quiet" data-action="quick-undo">'+phrase('Отменить запись','Undo log')+'</button>';
  return html+'</section>';
}
function metricsHTML(sessions) { return '<div class="metrics">'+[[sessions.length,phrase('Тренировки','Workouts')],[sessions.reduce((n,s)=>n+completedSets(s).length,0),phrase('Подходы','Sets')],[num(sessions.reduce((n,s)=>n+volume(s),0)/1000),phrase('Объём, т','Volume, t')]].map(([n,label])=>'<div class="metric"><strong>'+n+'</strong><small>'+label+'</small></div>').join('')+'</div>'; }
function sparkHTML(sessions) {
  if (!sessions.length) return '<div class="no-chart">'+phrase('График появится после первого подхода','Your chart starts with the first logged set')+'</div>';
  const values=sessions.slice(-8).map(volume),lo=Math.min(...values),hi=Math.max(...values);
  const pts=values.map((v,i)=>[values.length===1?150:12+i*276/(values.length-1),hi===lo?62:110-(v-lo)/(hi-lo)*90]);
  return '<svg class="spark" viewBox="0 0 300 126" role="img" aria-label="'+phrase('Объём последних тренировок','Recent workout volume')+'"><path d="M12 28H288M12 70H288M12 112H288" stroke="#342a40" stroke-dasharray="3 5"/><polyline points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="#c2a2fa" stroke-width="2.5"/>'+pts.map((p,i)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="3.5" fill="#c2a2fa"><title>'+formatDate(sessions.slice(-8)[i].date)+': '+num(values[i])+' '+phrase('кг','kg')+'</title></circle>').join('')+'</svg>';
}
function homeHTML() {
  const s=session(),ss=completed(),sets=s.exercises.flatMap(e=>e.sets),done=sets.filter(x=>x.done).length,count=weekCount(),goal=plan.filter(d=>d[1].length).length;
  return '<section class="dashboard-hero" aria-label="'+phrase('Прогресс недели','Weekly progress')+'"><div class="dashboard-art" aria-hidden="true"></div><div class="week-summary"><h1>'+phrase('На этой неделе','This week')+'</h1><div class="week-count"><strong>'+count+'</strong><span>/ '+goal+'</span></div><p>'+phrase('тренировок','workouts')+'</p><div class="week-progress" aria-hidden="true">'+Array.from({length:goal},(_,i)=>'<i class="'+(i<count?'filled':'')+'"></i>').join('')+'</div></div></section>' +daysHTML()+'<section class="today-card"><small>'+esc(fullDays()[day])+'</small><h2>'+esc(tr(plan[day][0]))+'</h2><p>'+s.exercises.length+' '+phrase('упр.','exercises')+' · '+done+' / '+sets.length+' '+phrase('подходов','sets')+'</p><button class="primary wide" data-action="open-workout">'+(sets.length?(done?phrase('Продолжить тренировку','Continue workout'):phrase('Начать тренировку','Start workout')):phrase('Открыть день отдыха','Open rest day'))+icon('arrow')+'</button></section>'+quickHTML()+'<div class="section-heading"><h2>'+phrase('Твои тренировки','Your training')+'</h2><button class="quiet" data-tab="progress">'+phrase('Весь прогресс','View progress')+'</button></div>'+metricsHTML(ss)+'<section class="panel trend-card"><h2>'+phrase('Объём тренировок','Workout volume')+'</h2><small>'+phrase('Последние 8 занятий · вес × повторы','Last 8 sessions · weight × reps')+'</small>'+sparkHTML(ss)+'</section>';
}
function exerciseHTML(e,i) {
  return '<section class="panel exercise-card"><div class="exercise-title"><span class="exercise-index">'+String(i+1).padStart(2,'0')+'</span><h2>'+esc(displayName(e.name))+'</h2><small>'+e.sets.filter(x=>x.done).length+' / '+e.sets.length+'</small></div><div class="set-head"><span>#</span><span>'+phrase('Вес, кг','Weight, kg')+'</span><span>'+ (timed(e.name)?phrase('Секунды','Seconds'):phrase('Повторы','Reps'))+'</span><span></span></div>'+e.sets.map((x,j)=>'<div class="set '+(x.done?'done':'')+'"><span>'+(j+1)+'</span><input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" aria-label="'+phrase('Вес, подход ','Weight, set ')+(j+1)+'" data-i="'+i+'" data-j="'+j+'" data-field="w" value="'+esc(x.w)+'"><input type="number" inputmode="numeric" min="1" max="1000" step="1" aria-label="'+(timed(e.name)?phrase('Секунды, подход ','Seconds, set '):phrase('Повторы, подход ','Reps, set '))+(j+1)+'" data-i="'+i+'" data-j="'+j+'" data-field="r" value="'+esc(x.r)+'"><button data-done="'+i+','+j+'" aria-label="'+(x.done?phrase('Отменить подход ','Unmark set '):phrase('Выполнить подход ','Complete set '))+(j+1)+'" aria-pressed="'+x.done+'">'+icon('check')+'</button></div>').join('')+'<div class="exercise-actions"><button class="quiet" data-add-set="'+i+'">'+phrase('+ Подход','+ Set')+'</button><button class="quiet" data-edit="'+i+'">'+phrase('Изменить','Edit')+'</button></div></section>';
}
function workHTML() {
  const s=session(),sets=s.exercises.flatMap(e=>e.sets),done=sets.filter(x=>x.done).length;
  return '<div class="work-heading"><button class="quiet back" data-action="close-workout">'+phrase('‹ На главную','‹ Dashboard')+'</button><h1>'+esc(tr(plan[day][0]))+'</h1><div class="progress-line"><span>'+formatDate(today())+' · '+fullDays()[day]+'</span><span>'+done+' / '+sets.length+' '+phrase('подходов','sets')+'</span></div><div class="track" role="progressbar" aria-label="'+phrase('Подходы','Sets')+'" aria-valuemin="0" aria-valuemax="'+Math.max(1,sets.length)+'" aria-valuenow="'+done+'"><i style="width:'+(sets.length?100*done/sets.length:0)+'%"></i></div></div>'+daysHTML()+quickHTML()+(s.exercises.length?s.exercises.map(exerciseHTML).join(''):'<div class="empty-state">'+icon('work')+'<h2>'+phrase('День восстановления','Recovery day')+'</h2><p>'+phrase('По плану отдых. Можно добавить упражнение для внепланового занятия.','Rest is scheduled. Add an exercise if you want an extra session.')+'</p></div>')+'<button class="wide" data-action="exercise-add">'+phrase('+ Добавить упражнение','+ Add exercise')+'</button>'+(sets.length?'<button class="primary wide finish" data-action="finish" '+(!done?'disabled':'')+'>'+phrase('Завершить тренировку','Finish workout')+'</button><p class="storage-note">'+phrase('Каждый подход сохраняется сразу. Можно выйти и продолжить позже.','Every set is saved immediately. Leave and continue later.')+'</p>':'');
}
function emptyHTML(title,text) {return '<div class="empty-state">'+icon(tab)+'<h2>'+title+'</h2><p>'+text+'</p><button class="primary" data-tab="work">'+phrase('К тренировкам','Go to workouts')+'</button></div>';}
function historyHTML() {
  const ss=completed().reverse();
  return '<h1>'+phrase('История','History')+'</h1>'+(ss.length?ss.map(s=>'<details class="panel session-card"><summary><div><small>'+formatDate(s.date)+'</small><strong>'+esc(tr(plan[s.day][0]))+'</strong></div><span>'+completedSets(s).length+' '+phrase('подх.','sets')+'</span></summary>'+s.exercises.filter(e=>e.sets.some(x=>x.done)).map(e=>'<div class="history-exercise">'+esc(displayName(e.name))+'<small>'+e.sets.filter(x=>x.done).map(x=>num(x.w)+' × '+num(x.r)+(timed(e.name)?phrase(' с',' s'):'')).join(' / ')+'</small></div>').join('')+(s.date===today()?'<button class="quiet" data-resume="'+s.day+'">'+phrase('Продолжить эту тренировку','Continue this workout')+'</button>':'')+'</details>').join(''):emptyHTML(phrase('Тренировки ещё не записаны','No workouts yet'),phrase('Отметь первый подход — он появится здесь.','Complete your first set to see it here.')));
}
function progressHTML() {
  const ss=completed();
  const names=[...new Set(ss.flatMap(s=>s.exercises.filter(e=>e.sets.some(x=>x.done)).map(e=>e.name)))];
  return '<h1>'+phrase('Прогресс','Progress')+'</h1>'+metricsHTML(ss)+achievementsLinkHTML()+(ss.length?'<section class="panel trend-card"><h2>'+phrase('Объём тренировок','Workout volume')+'</h2><small>'+phrase('Вес × повторы; планка не входит в объём','Weight × reps; plank excluded')+'</small>'+sparkHTML(ss)+'</section>'+names.map(name=>{
    const vals=ss.flatMap(s=>s.exercises.filter(e=>e.name===name&&e.sets.some(x=>x.done)).map(e=>({date:s.date,value:Math.max(...e.sets.filter(x=>x.done).map(x=>Number(timed(name)?x.r:x.w)))})));
    const recent=vals.slice(-16),max=Math.max(1,...recent.map(v=>v.value));
    return '<section class="panel"><h2>'+esc(displayName(name))+'</h2><p class="muted">'+phrase('Лучший результат: ','Best: ')+num(Math.max(...vals.map(v=>v.value)))+' '+(timed(name)?phrase('с','s'):phrase('кг','kg'))+'</p><div class="chart" role="img" aria-label="'+esc(displayName(name))+': '+vals.map(v=>formatDate(v.date)+' '+v.value).join(', ')+'">'+recent.map(v=>'<div class="bar" style="height:'+Math.max(3,100*v.value/max)+'%" title="'+formatDate(v.date)+': '+v.value+'"></div>').join('')+'</div><div class="chart-caption"><span>'+formatDate(recent[0].date)+'</span><span>'+formatDate(recent.at(-1).date)+'</span></div></section>';
  }).join(''):emptyHTML(phrase('Первые результаты впереди','Your progress starts here'),phrase('Запиши подход, чтобы отслеживать веса и объём тренировок.','Log a set to track your weights and training volume.')));
}
function settingsHTML() {
  return '<h1>'+phrase('Настройки','Settings')+'</h1><section class="panel settings-card"><h2>'+phrase('Интерфейс','Appearance')+'</h2><label>'+phrase('Язык','Language')+'<select id="pref-lang"><option value="ru" '+(prefs.lang==='ru'?'selected':'')+'>Русский</option><option value="en" '+(prefs.lang==='en'?'selected':'')+'>English</option></select></label><label>'+phrase('Размер интерфейса','Interface size')+'<select id="pref-size">'+[['compact',phrase('Компактный','Compact')],['normal',phrase('Обычный','Standard')],['large',phrase('Крупный','Large')]].map(([v,n])=>'<option value="'+v+'" '+(prefs.size===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label></section><section class="panel settings-card"><h2>'+phrase('Твои данные','Your data')+'</h2><p class="storage-note">'+phrase('История сохраняется в этом браузере на этом устройстве. Для переноса в Telegram или на другой телефон скачай и импортируй JSON-копию.','History stays in this browser on this device. To move it to Telegram or another phone, download and import a JSON backup.')+'</p><div class="data-actions"><button data-action="export">'+phrase('Скачать резервную копию','Download backup')+'</button><button data-action="markdown">'+phrase('Скачать дневник Markdown','Download Markdown log')+'</button>'+(storageBlocked&&rawBackup?'<button data-action="export-raw">'+phrase('Скачать исходные данные','Download original data')+'</button>':'')+'<label>'+phrase('Восстановить из JSON','Restore from JSON')+'<input type="file" id="import" accept=".json,application/json"></label></div></section><section class="panel settings-card"><h2>'+phrase('Программа','Program')+'</h2><p class="storage-note">'+phrase('Открой тренировку и нажми «Изменить». В редакторе можно сохранить упражнение в шаблон для следующих занятий.','Open a workout and choose Edit. Save an exercise to the program to use it in future sessions.')+'</p><button class="wide" data-tab="work">'+phrase('Открыть программу','Open program')+'</button>'+(typeof programsHTML==='function'?programsHTML():'')+'</section><section class="panel settings-card"><h2>'+phrase('История тренировок','Workout history')+'</h2><button class="danger wide" data-action="clear">'+phrase('Очистить историю','Clear history')+'</button></section><div class="version-row"><span>MAXREP '+VERSION+'</span><button class="quiet" data-action="check-updates">'+phrase('Проверить обновления','Check for updates')+'</button></div>';
}
function render() {
  if (currentDate!==today()) {currentDate=today();quickPending=null;quickUndo=null;quickMessage='';quickDraft='';}
  document.documentElement.lang=prefs.lang;document.documentElement.dataset.size=prefs.size;document.body.dataset.page=tab;
  const days=trainingDays();document.querySelector('#header-date').innerHTML='<span>'+esc(new Date().toLocaleDateString(locale(),{day:'numeric',month:'long'}))+'</span><span class="dumbbells" title="'+phrase('Дней с тренировками','Training days')+'" aria-label="'+phrase('Дней с тренировками: ','Training days: ')+days+'">'+icon('work')+'<b>'+days+'</b></span>';
  document.querySelector('#navigation').innerHTML=['work','history','progress','settings'].map((k,i)=>'<button data-tab="'+k+'" class="'+(tab===k?'active':'')+'" '+(tab===k?'aria-current="page"':'')+'>'+icon(k)+'<span>'+phrase(['Тренировка','История','Прогресс','Настройки'][i],['Workout','History','Progress','Settings'][i])+'</span></button>').join('');
  app.innerHTML=tab==='profile'&&typeof profileHTML==='function'?profileHTML():tab==='work'?(workoutOpen?workHTML():homeHTML()):tab==='history'?historyHTML():tab==='progress'?progressHTML():settingsHTML();
  paintRest();storageWarning();announceAchievements();
  try {if (workoutOpen&&tab==='work') tg?.BackButton?.show(); else tg?.BackButton?.hide();} catch {}
}
function navigate(next) {tab=next;quickPending=null;quickMessage='';notice('');render();window.scrollTo({top:0});}
function parseQuick(text) {
  const m=text.trim().match(/^(.+?)\s+(пустой|гриф|empty|bar|\d+(?:[.,]\d+)?)\s*(?:кг|kg)?\s*(?:[xх×*]\s*|\s+)(\d+)(?:\s*(?:[xх×*]|по)\s*(\d+))?\s*$/i);
  if (!m) return null;
  const w=/^(пустой|гриф|empty|bar)$/i.test(m[2])?0:Number(m[2].replace(',','.')),r=Number(m[3]),count=Number(m[4]||1);
  return w<=2000 && r>=1 && r<=1000 && count>=1 && count<=20 ? {raw:m[1].trim(),w,r,count} : null;
}
function resolveName(raw) {
  const n=norm(raw),names=[...new Set([...plan.flatMap(d=>d[1].map(e=>e[0])),...Object.keys(aliases),...(data.exercises||[]),...Object.values(data.sessions).flatMap(s=>s.exercises.map(e=>e.name))])];
  const exact=names.filter(x=>norm(x)===n||norm(dict[x]||'')===n||norm(displayName(x))===n);if (exact.length===1) return exact;
  const matches=names.filter(x=>(aliases[x]||[]).some(a=>norm(a)===n));
  if (n==='жим'||n==='bench') {const current=session().exercises.filter(e=>norm(e.name).startsWith('жим')&&!norm(e.name).includes('ногами')).map(e=>e.name);return [...new Set([...current,...matches])];}
  if (matches.length) return matches;
  return names.filter(x=>norm(x).includes(n)||norm(dict[x]||'').includes(n));
}
function quickCommit(name,p) {
  if (!name || !p) return;
  const previous=clone(session()),previousRest=clone(rest),id=sessionId();
  if (!mutate(next=>{
    const s=next.sessions[id];let ex=s.exercises.find(e=>e.name===name);
    if (!ex) {ex={name,t:plan.flatMap(d=>d[1]).find(e=>e[0]===name)?.[4]??90,sets:[]};s.exercises.push(ex);}
    for(let i=0;i<p.count;i++){let set=ex.sets.find(x=>!x.done);if(!set){set={};ex.sets.push(set);}Object.assign(set,{w:p.w,r:p.r,done:true});}
  })) return;
  quickUndo={id,snapshot:previous,rest:previousRest};quickPending=null;quickDraft='';quickMessage=displayName(name)+' · '+num(p.w)+' × '+p.r+(p.count>1?' × '+p.count:'');
  startRest(session().exercises.find(e=>e.name===name).t??90,name);haptic();render();
}
function quickSubmit(text) {
  const p=parseQuick(text);
  if (!p) {quickPending=null;quickMessage=phrase('Формат: название упражнения, вес и повторы через пробел. Для нескольких подходов добавь × и их количество.','Enter exercise, weight and reps separated by spaces. For multiple sets, add × and the set count.');render();document.querySelector('#quick-text')?.focus();return;}
  const choices=resolveName(p.raw);
  if (choices.length===1) return quickCommit(choices[0],p);
  quickPending={id:sessionId(),p,choices:choices.length?choices:[p.raw]};quickMessage=choices.length?phrase('Выбери упражнение:','Choose an exercise:'):phrase('Добавить новое упражнение?','Add a new exercise?');render();
}
function showEditor(index=-1) {
  const s=session(),ex=s.exercises[index],pending=ex?.sets.filter(x=>!x.done)||[],first=pending[0]||ex?.sets.at(-1);
  editorContext={id:sessionId(),day,index};
  editor.innerHTML='<form id="exercise-form"><h2 id="editor-title">'+(ex?phrase('Изменить упражнение','Edit exercise'):phrase('Добавить упражнение','Add exercise'))+'</h2><label>'+phrase('Название','Name')+'<input name="name" required maxlength="160" list="exercise-directory" autocomplete="off" value="'+esc(ex?.name||'')+'"></label>'+(typeof directoryHTML==='function'?directoryHTML():'')+'<div class="form-grid"><label>'+phrase('Вес, кг','Weight, kg')+'<input name="weight" type="text" inputmode="decimal" autocomplete="off" pattern="\s*[0-9]+([.,][0-9]+)?\s*" required value="'+(first?.w??0)+'"></label><label>'+phrase('Повторы / секунды','Reps / seconds')+'<input name="reps" type="number" inputmode="numeric" min="1" max="1000" step="1" required value="'+(first?.r??10)+'"></label><label>'+phrase('Незаписанные подходы','Unlogged sets')+'<input name="sets" type="number" inputmode="numeric" min="1" max="20" step="1" required value="'+(pending.length||3)+'"></label><label>'+phrase('Отдых, секунды','Rest, seconds')+'<input name="rest" type="number" inputmode="numeric" min="0" max="1800" step="1" required value="'+(ex?.t??90)+'"></label></div><label class="checkbox-label"><input type="checkbox" name="template"><span>'+phrase('Сохранить в программу для следующих тренировок','Save to the program for future workouts')+'</span></label><p class="storage-note">'+phrase('Выполненные подходы сохранятся. Меняются только незаписанные.','Completed sets are kept. Only unlogged sets change.')+'</p><p id="form-error" class="form-error" role="alert"></p><div class="dialog-actions">'+(ex?'<button type="button" class="danger" data-action="remove-exercise">'+phrase('Убрать','Remove')+'</button>':'')+'<button type="button" data-action="editor-close">'+phrase('Отмена','Cancel')+'</button><button class="primary" type="submit">'+phrase('Сохранить','Save')+'</button></div></form>';
  editor.showModal();
}
function submitEditor(form) {
  if (!editorContext || editorContext.id!==sessionId()) {editor.close();notice(phrase('Начался новый день. Открой упражнение заново.','A new day has started. Open the exercise again.'),true);render();return;}
  const f=new FormData(form),name=String(f.get('name')).trim(),w=decimal(f.get('weight')),r=Number(f.get('reps')),n=Number(f.get('sets')),t=Number(f.get('rest')),template=f.has('template');
  const {id,index}=editorContext,s=session(),old=s.exercises[index];
  if (!name || s.exercises.some((e,i)=>i!==index&&norm(e.name)===norm(name))) {document.querySelector('#form-error').textContent=phrase('Укажи уникальное название упражнения.','Enter a unique exercise name.');return;}
  if (!validNumber(w,2000)||!validNumber(r,1000,true)||r<1||!validNumber(n,20,true)||n<1||!validNumber(t,1800,true)) return;
  if (!mutate(next=>{
    const list=next.sessions[id].exercises,newEx={name,t,sets:Array.from({length:n},()=>({w,r,done:false}))},slot=old?.slot;
    // A replacement keeps its program slot unless it is renamed or saved to the program.
    if (slot&&old.name===name&&!template) {newEx.slot=slot;for(const k of ['keep','skip','auto'])if(old[k])newEx[k]=old[k];}
    const done=old?.sets.filter(x=>x.done)||[];
    if (old && done.length) {list[index].sets=done;if(old.name===name){list[index].sets.push(...newEx.sets);list[index].t=t;if(template)delete list[index].slot;}else list.splice(index+1,0,newEx);}
    else if (old) list[index]=newEx;else list.push(newEx);
    if (template) {next.plan=clone(plan);const rows=next.plan[day][1],pi=rows.findIndex(e=>norm(e[0])===norm(slot||old?.name||name)),row=[name,w,n,r,t];if(pi>=0)rows[pi]=rows[pi][5]?[...row,{at:rows[pi][5].at}]:row;else rows.push(row);}
  })) return;
  plan=clone(data.plan||defaultPlan);editor.close();render();notice(template?phrase('Упражнение и программа сохранены.','Exercise and program saved.'):phrase('Упражнение сохранено для сегодняшней тренировки.','Exercise saved for today.'));
}
function download(name,body,type) {
  // Telegram's in-app browser ignores <a download> for blob: links: on iOS the file
  // replaces the app as plain text. There the bot sends the file to the user's chat.
  if (launchUser!=='local') { sendExport(name,body,type); return; }
  const u=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
let exportBusy=false;
async function sendExport(name,body,type) {
  if (exportBusy) return;
  if (!body) { toast(phrase('Пока нечего выгружать: нет выполненных подходов.','Nothing to export yet: no completed sets.')); return; }
  exportBusy=true;toast(phrase('Отправляю файл в чат с ботом…','Sending the file to your bot chat…'));
  const post=()=>accountRequest('/api/export',{method:'POST',body:JSON.stringify({name,content:body})});
  try {
    try { await post(); }
    catch(e) { if (e.body?.error!=='no_chat'||!await askWriteAccess()) throw e; await post(); }
    toast(phrase('Готово: файл в чате с ботом MAXREP.','Done: the file is in your MAXREP bot chat.'));
  } catch { exportFallback(name,body,type); }
  finally { exportBusy=false; }
}
function askWriteAccess() { return new Promise(resolve=>{ try { tg.requestWriteAccess(ok=>resolve(!!ok)); } catch { resolve(false); } }); }
function exportFallback(name,body,type) {
  notice(phrase('Не удалось отправить файл в чат с ботом. Можно забрать данные так: ','Could not send the file to your bot chat. You can still get your data: '),true);
  const el=document.querySelector('#notice'),add=(label,run)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=run;el.append(b);};
  let file=null;try { const f=new File([body],name,{type:type.split(';')[0]});if (navigator.canShare?.({files:[f]})) file=f; } catch {}
  if (file) add(phrase('Поделиться файлом','Share file'),async()=>{try { await navigator.share({files:[file]});notice(''); } catch {}});
  add(phrase('Скопировать текст','Copy text'),async()=>{try { await navigator.clipboard.writeText(body);notice('');toast(phrase('Текст скопирован','Text copied')); } catch { toast(phrase('Не удалось скопировать текст.','Could not copy the text.')); }});
}
function markdown() {return completed().map(s=>'## '+s.date+' — '+plan[s.day][0]+'\n'+s.exercises.filter(e=>e.sets.some(x=>x.done)).map(e=>'- '+e.name+': '+e.sets.filter(x=>x.done).map(x=>x.w+' × '+x.r+(timed(e.name)?' s':'')).join(', ')).join('\n')).join('\n\n');}
async function importFile(input) {
  const file=input.files?.[0];if(!file||importInProgress)return;importInProgress=true;
  try {
    if(file.size>20*1024*1024) throw Error('size');
    const x=JSON.parse(await file.text());if(!validateBackup(x))throw Error('invalid');
    if(!confirm(phrase('Заменить историю и программу данными из копии? Перед этим скачай текущую копию, если она нужна.','Replace history and program with this backup? Download your current backup first if you need it.')))return;
    if (conflict) {storageWarning();return;}
    localStorage.setItem(DATA_KEY,JSON.stringify(x));data=x;plan=clone(x.plan||defaultPlan);storageBlocked=false;quickUndo=null;quickPending=null;quickMessage='';quickDraft='';stopRest();render();notice(phrase('Резервная копия восстановлена.','Backup restored.'));
  } catch {notice(phrase('Копия не восстановлена: проверь формат JSON, даты, веса и повторы. Максимальный размер — 20 МБ.','Backup was not restored. Check JSON format, dates, weights and reps. Maximum file size is 20 MB.'),true);}
  finally {input.value='';importInProgress=false;}
}
async function checkUpdates() {
  try {const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error();const x=await r.json();if(!/^\d+\.\d+\.\d+$/.test(x.version))throw Error();if(x.version!==VERSION){if(confirm(phrase('Доступна новая версия. Перезагрузить приложение?','A new version is available. Reload the app?'))){const u=new URL(location.href);u.searchParams.set('release',x.version);location.replace(u.href);}}else notice(phrase('Установлена актуальная версия ','You are up to date: ')+VERSION);}catch{notice(phrase('Не удалось проверить обновления. Проверь подключение.','Could not check for updates. Check your connection.'),true);}
}
function toggleDone(i,j) {
  const ex=session().exercises[i],x=ex?.sets[j];if(!x)return;
  const row=app.querySelector('[data-done="'+i+','+j+'"]')?.closest('.set');
  if(row?.querySelector('[aria-invalid="true"]')){notice(phrase('Исправь выделенное число перед записью подхода.','Correct the highlighted number before logging this set.'),true);return;}
  if(!x.done&&(!validNumber(x.w,2000)||!validNumber(x.r,1000,true)||Number(x.r)<1)){notice(phrase('Укажи вес от 0 до 2000 кг и целое число повторов от 1 до 1000.','Enter a weight from 0 to 2000 kg and whole reps from 1 to 1000.'),true);return;}
  const willDone=!x.done,id=sessionId();
  if(!mutate(next=>{next.sessions[id].exercises[i].sets[j].done=willDone;}))return;
  if(willDone){startRest(ex.t??90,ex.name);haptic();}else if(rest?.session===id)stopRest();
  render();
}
function finishWorkout() {const s=session();if(!completedSets(s).length)return;if(!mutate(next=>{next.sessions[sessionId()].finishedAt=new Date().toISOString();}))return;stopRest();workoutOpen=false;navigate('history');notice(phrase('Тренировка сохранена.','Workout saved.'));}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(currentDate!==today()){if(editor.open)editor.close();render();return;}
  if(b.dataset.tab){navigate(b.dataset.tab);return;}
  if(b.dataset.day!==undefined){day=Number(b.dataset.day);quickUndo=null;quickPending=null;quickMessage='';quickDraft='';notice('');render();return;}
  if(b.dataset.done!==undefined){toggleDone(...b.dataset.done.split(',').map(Number));return;}
  if(b.dataset.choice!==undefined){const p=quickPending;if(p?.id===sessionId())quickCommit(p.choices[Number(b.dataset.choice)],p.p);return;}
  if(b.dataset.edit!==undefined){showEditor(Number(b.dataset.edit));return;}
  if(b.dataset.addSet!==undefined){const i=Number(b.dataset.addSet),id=sessionId(),sets=session().exercises[i].sets;if(sets.length>=500)return;const last=sets.at(-1)||{w:0,r:10};if(mutate(next=>next.sessions[id].exercises[i].sets.push({w:last.w,r:last.r,done:false})))render();return;}
  if(b.dataset.resume!==undefined){day=Number(b.dataset.resume);workoutOpen=true;navigate('work');return;}
  switch(b.dataset.action){
    case 'open-workout':{const id=sessionId();session();if(!data.sessions[id].startedAt&&!mutate(next=>{next.sessions[id].startedAt=new Date().toISOString();next.sessions[id].title=plan[day][0];}))break;workoutOpen=true;notice('');render();window.scrollTo({top:0});break;}
    case 'close-workout':workoutOpen=false;notice('');render();window.scrollTo({top:0});break;
    case 'exercise-add':showEditor();break;
    case 'editor-close':editor.close();break;
    case 'remove-exercise':{
      if(editorContext?.id!==sessionId()){editor.close();render();break;}
      const {id,index}=editorContext,ex=session().exercises[index];if(!ex)break;
      if(!confirm(phrase('Убрать незаписанные подходы? Выполненные останутся в истории.','Remove unlogged sets? Completed sets stay in history.')))break;
      const template=editor.querySelector('[name=template]').checked;
      if(mutate(next=>{const list=next.sessions[id].exercises;list[index].sets=list[index].sets.filter(x=>x.done);if(!list[index].sets.length)list.splice(index,1);if(template){next.plan=clone(plan);next.plan[day][1]=next.plan[day][1].filter(row=>row[0]!==(ex.slot||ex.name));}})){plan=clone(data.plan||defaultPlan);editor.close();render();}break;
    }
    case 'quick-cancel':quickPending=null;quickMessage='';render();break;
    case 'quick-undo':{const undo=quickUndo;if(undo?.id!==sessionId())break;if(mutate(next=>{next.sessions[undo.id]=undo.snapshot;})){rest=undo.rest;clearInterval(restInterval);saveRest();if(rest)restInterval=setInterval(paintRest,250);quickMessage='';render();}break;}
    case 'rest-more':if(rest){rest.deadline=Math.max(Date.now(),rest.deadline)+30000;rest.notified=false;saveRest();paintRest();}break;
    case 'rest-stop':stopRest();break;
    case 'finish':finishWorkout();break;
    case 'export':download('maxrep-backup-'+today()+'.json',JSON.stringify(window.maxrepSnapshot?.()||data,null,2),'application/json');break;
    case 'export-raw':download('maxrep-original-'+today()+'.json',rawBackup,'application/json');break;
    case 'markdown':download('MAXREP-'+today()+'.md',markdown(),'text/markdown;charset=utf-8');break;
    case 'clear':if(confirm(phrase('Очистить историю этого аккаунта? В Telegram удаление синхронизируется на другие устройства. Сначала скачай резервную копию. Программа и настройки сохранятся.','Clear workout history for this account? In Telegram, deletion syncs to other devices. Download a backup first. Your program and settings are kept.'))){if(storageBlocked||conflict){storageWarning();break;}if(mutate(next=>{next.sessions={};})){quickPending=null;quickMessage='';quickDraft='';stopRest();render();notice(phrase('История очищена.','History cleared.'));}}break;
    case 'check-updates':checkUpdates();break;
  }
});
app.addEventListener('input',e=>{
  if(currentDate!==today()){render();return;}
  const el=e.target;if(el.id==='quick-text'){quickDraft=el.value;return;}
  if(!el.dataset.field)return;
  const i=Number(el.dataset.i),j=Number(el.dataset.j),field=el.dataset.field,x=session().exercises[i]?.sets[j];if(!x)return;
  const value=el.value.trim()===''?'':field==='w'?decimal(el.value):Number(el.value),ok=field==='w'?validNumber(value,2000,false,true):validNumber(value,1000,true,true);
  if(!ok){el.setAttribute('aria-invalid','true');return;}el.removeAttribute('aria-invalid');
  const id=sessionId();
  const shouldUnmark=x.done&&(value===''||(field==='r'&&Number(value)<1));
  if(mutate(next=>{const set=next.sessions[id].exercises[i].sets[j];set[field]=value;if(shouldUnmark)set.done=false;})){
    const row=el.closest('.set');if(shouldUnmark){row.classList.remove('done');row.querySelector('button').setAttribute('aria-pressed','false');}
    const s=session(),all=s.exercises.flatMap(ex=>ex.sets),done=all.filter(set=>set.done).length;
    row.closest('.exercise-card').querySelector('.exercise-title small').textContent=s.exercises[i].sets.filter(set=>set.done).length+' / '+s.exercises[i].sets.length;
    app.querySelector('.progress-line span:last-child').textContent=done+' / '+all.length+' '+phrase('подходов','sets');
    const track=app.querySelector('.track');track.setAttribute('aria-valuenow',done);track.querySelector('i').style.width=(all.length?100*done/all.length:0)+'%';
    app.querySelector('[data-action="finish"]').disabled=!done;
  }else el.value=x[field];
});
app.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='import'){importFile(el);return;}
  if(el.dataset.field){if(el.getAttribute('aria-invalid')==='true')notice(phrase('Проверь число: вес до 2000 кг, целые повторы до 1000.','Check the number: weight up to 2000 kg, whole reps up to 1000.'),true);return;}
  if(el.id==='pref-lang'||el.id==='pref-size'){
    const next={...prefs,[el.id==='pref-lang'?'lang':'size']:el.value};try{localStorage.setItem(PREFS_KEY,JSON.stringify(next));prefs=next;quickMessage='';notice('');render();}catch{notice(phrase('Не удалось сохранить настройки.','Could not save settings.'),true);}
  }
});
app.addEventListener('submit',e=>{if(e.target.id==='quick-form'){e.preventDefault();quickSubmit(quickDraft);}});
editor.addEventListener('submit',e=>{if(e.target.id==='exercise-form'){e.preventDefault();submitEditor(e.target);}});
editor.addEventListener('close',()=>{editorContext=null;});
document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();workoutOpen=false;navigate('work');});
window.addEventListener('storage',e=>{if(e.key===DATA_KEY){conflict=true;storageWarning();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(currentDate!==today()){if(editor.open)editor.close();render();}paintRest();}});
try{tg?.ready();tg?.expand();tg?.setHeaderColor?.('#100d16');tg?.setBackgroundColor?.('#100d16');tg?.setBottomBarColor?.('#15111d');tg?.BackButton?.onClick(()=>{workoutOpen=false;render();window.scrollTo({top:0});});}catch{}
render();

