'use strict';
// Personal accounts, feedback, optional coach and rest alerts. No API key is persisted.
const ACCOUNT_API='https://maxxxilagymbot.tessellate-tutov.workers.dev';
const originalValidate=validateBackup;
validateBackup=function(x){
 if(!originalValidate(x))return false;
 if(x.profile!==undefined&&(!isRecord(x.profile)||!['beginner','experienced'].includes(x.profile.level)||!['muscle','strength','general'].includes(x.profile.goal)||!Number.isInteger(x.profile.days)||x.profile.days<1||x.profile.days>7||typeof x.profile.adaptive!=='boolean'||(x.profile.weekdays!==undefined&&!validWeekdays(x.profile.weekdays,x.profile.days))))return false;
 if(x.preferences!==undefined&&(!isRecord(x.preferences)||!['ru','en'].includes(x.preferences.lang)||!['compact','normal','large'].includes(x.preferences.size)||!['sound','vibration','both','silent'].includes(x.preferences.restAlert)))return false;
 return Object.values(x.sessions).every(s=>{const f=s.feedback;return f===undefined||(isRecord(f)&&validNumber(f.minutes,600)&&Number(f.minutes)>=1&&Number.isInteger(f.difficulty)&&f.difficulty>=1&&f.difficulty<=10&&typeof f.notes==='string'&&f.notes.length<=2000&&isRecord(f.ratings)&&Object.keys(f.ratings).length<=100&&Object.values(f.ratings).every(v=>['easy','okay','hard'].includes(v)));});
};
if(!validateBackup(data)){storageBlocked=true;data={sessions:{}};plan=clone(starterPlan);}
const SYNC_KEY='maxrep-sync'+accountSuffix;
function validWeekdays(days,count){return Array.isArray(days)&&days.length===count&&new Set(days).size===count&&days.every(d=>Number.isInteger(d)&&d>=0&&d<7);}
const defaultProfile=()=>({level:'beginner',goal:'general',days:3,adaptive:true});
function profileWeekdays(profile=data.profile||defaultProfile()){
 if(validWeekdays(profile.weekdays,profile.days))return [...profile.weekdays].sort((a,b)=>a-b);
 // Existing programs are authoritative; never move them just by opening Settings.
 const current=plan.flatMap((d,i)=>d[1].length?[i]:[]);
 return current.length?current:[0,2,4];
}
function scheduleHTML(profile){
 const selected=profileWeekdays(profile);
 return '<fieldset class="schedule-picker"><legend>'+phrase('Дни тренировок','Training days')+'</legend><p id="schedule-count" aria-live="polite">'+phrase('Выбрано дней: ','Days selected: ')+selected.length+' / 7</p><div class="schedule-days">'+dayNames().map((name,i)=>'<label><input type="checkbox" name="weekdays" value="'+i+'" '+(selected.includes(i)?'checked':'')+'><span>'+esc(name)+'</span></label>').join('')+'</div><p class="storage-note">'+phrase('Выбери от 1 до 7 дней. Профиль сохраняет выбор; кнопка ниже применяет его к программе.','Choose 1 to 7 days. Save your selection, then use the button below to apply it to your program.')+'</p></fieldset>';
}
function applySchedule(){
 const days=profileWeekdays(),templates=plan.filter(d=>d[1].length);
 if(!templates.length){notice(phrase('Сначала составь программу или добавь упражнения.','Build a program or add exercises first.'),true);return;}
 if(!confirm(phrase('Перенести шаблоны на выбранные дни по порядку? Если дней больше, шаблоны повторятся. История и уже открытые тренировки сохранятся.','Move templates to the selected days in order? Extra days repeat templates. History and already opened workouts are kept.')))return;
 const generated=Array.from({length:7},()=>['Отдых',[]]);
 days.forEach((day,index)=>{generated[day]=clone(templates[index%templates.length]);});
 if(mutate(next=>{next.plan=generated;})){plan=clone(data.plan);render();notice(phrase('Расписание применено к следующим тренировкам.','Schedule applied to future workouts.'));}
}
// Technique-sensitive free-weight movements. Unknown custom names are not classified.
function needsInstructor(name){
 const n=norm(name);
 return /румынск|romanian|становая|deadlift|присед.*штанг|штанг.*присед|barbell.*squat|back squat|front squat|болгарск|bulgarian|жим.*штанг|barbell.*press|bench press|жим.*гантел.*наклон|incline dumbbell press|жим.*стоя|overhead press|тяга.*штанг.*наклон|bent.over.*row|рывок|толчок|snatch|clean and jerk/.test(n);
}
const originalExerciseHTML=exerciseHTML;
exerciseHTML=function(e,i){
 const html=originalExerciseHTML(e,i);
 if((data.profile||defaultProfile()).level!=='beginner'||!needsInstructor(e.name))return html;
 const badge='<p class="instructor-note"><span aria-hidden="true">⚠</span><span>'+phrase('Сложная техника · лучше под наблюдением инструктора','Technical exercise · best with instructor supervision')+'</span></p>';
 return html.replace('<div class="set-head">',badge+'<div class="set-head">');
};
prefs={lang:prefs.lang,size:prefs.size,restAlert:['sound','vibration','both','silent'].includes(prefs.restAlert)?prefs.restAlert:'sound'};
let cloudUser=null,cloudRevision=0,cloudReady=false,cloudBusy=false,cloudTimer,cloudConflict=null;
let cloudStatus=launchUser==='local'?'local':'connecting',cloudDirty=false,cloudBase=null;
let coachKey='',coachAnswer=null,coachBusy=false,feedbackId=null;
let audioContext;
const canonicalPrefs=()=>({lang:prefs.lang,size:prefs.size,restAlert:prefs.restAlert});
const snapshot=()=>({...clone(data),plan:clone(data.plan||plan),preferences:canonicalPrefs()});
window.maxrepSnapshot=snapshot;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function getDefaultPlan(){return rawBackup?defaultPlan:starterPlan;}
function storeSync(){try{localStorage.setItem(SYNC_KEY,JSON.stringify({revision:cloudRevision,dirty:cloudDirty,base:cloudBase}));}catch{cloudStatus='local';}}
try{const saved=JSON.parse(localStorage.getItem(SYNC_KEY));if(saved&&Number.isSafeInteger(saved.revision)&&saved.revision>=0){cloudRevision=saved.revision;cloudDirty=saved.dirty===true;cloudBase=saved.base;}}catch{}
function archiveLocal(label,value){const name='maxrep-recovery'+accountSuffix+':'+Date.now()+':'+label;localStorage.setItem(name,JSON.stringify(value));}
function applyState(next){
 if(!validateBackup(next))throw Error('Invalid state');
 if(!same(snapshot(),next))archiveLocal('before-sync',snapshot());
 localStorage.setItem(DATA_KEY,JSON.stringify(next));
 const nextPrefs=next.preferences;
 if(nextPrefs&&['ru','en'].includes(nextPrefs.lang)&&['compact','normal','large'].includes(nextPrefs.size)&&['sound','vibration','both','silent'].includes(nextPrefs.restAlert)){prefs={...nextPrefs};localStorage.setItem(PREFS_KEY,JSON.stringify(prefs));}
 data=clone(next);rawBackup=JSON.stringify(next);plan=clone(data.plan||starterPlan);storageBlocked=false;quickPending=null;quickUndo=null;render();
}
function mergeStates(base,local,remote){
 if(!base)return same(local,remote)?clone(remote):null;
 const result={sessions:{}},merge=(a,b,c)=>same(b,c)?{value:b}:same(b,a)?{value:c}:same(c,a)?{value:b}:null;
 for(const id of new Set([...Object.keys(base.sessions||{}),...Object.keys(local.sessions),...Object.keys(remote.sessions)])){
  const choice=merge(base.sessions?.[id],local.sessions[id],remote.sessions[id]);
  if(!choice)return null;
  if(choice.value!==undefined)result.sessions[id]=clone(choice.value);
 }
 for(const key of ['plan','profile','preferences','progression','coachPlan']){const choice=merge(base[key],local[key],remote[key]);if(!choice)return null;if(choice.value!==undefined)result[key]=clone(choice.value);}
 return result;
}
async function accountRequest(path,options={}){
 const response=await fetch(ACCOUNT_API+path,{...options,headers:{Authorization:'tma '+tg.initData,...(options.body?{'Content-Type':'application/json'}:{}),...options.headers},signal:AbortSignal.timeout(path==='/api/coach'?55000:15000)});
 let body;try{body=await response.json();}catch{throw Error('connection');}
 if(!response.ok){const error=new Error(body.error||'connection');error.status=response.status;error.body=body;throw error;}return body;
}
function paintCloud(){const el=document.querySelector('#account-state');if(el)el.textContent=cloudLabel();}
function cloudLabel(){return ({local:phrase('Сохранено на этом устройстве','Saved on this device'),connecting:phrase('Подключаю личный аккаунт…','Connecting your account…'),saved:phrase('Сохранено в личном аккаунте','Saved to your account'),saving:phrase('Сохраняю…','Saving…'),offline:phrase('Сохранено на устройстве. Сервер пока недоступен.','Saved on this device. Server unavailable.'),conflict:phrase('Есть изменения с другого устройства. Обе копии сохранены.','Another device has changes. Both copies are retained.'),auth:phrase('Открой MAXREP заново через Telegram для синхронизации.','Reopen MAXREP from Telegram to sync.')}[cloudStatus]||'');}
function queueCloud(){cloudDirty=true;storeSync();if(launchUser==='local')return;clearTimeout(cloudTimer);cloudTimer=setTimeout(saveCloud,900);}
async function saveCloud(){
 if(!cloudReady||cloudBusy||cloudConflict||!cloudDirty||storageBlocked||conflict)return;
 cloudBusy=true;cloudStatus='saving';paintCloud();const sent=snapshot();
 try{
  const result=await accountRequest('/api/state',{method:'PUT',body:JSON.stringify({revision:cloudRevision,state:sent})});
  cloudRevision=result.revision;cloudBase=sent;cloudDirty=!same(sent,snapshot());cloudStatus=cloudDirty?'saving':'saved';storeSync();
 }catch(e){
  if(e.status===409&&e.body.state){
   const merged=mergeStates(cloudBase,snapshot(),e.body.state);
   if(merged){applyState(merged);cloudRevision=e.body.revision;cloudBase=e.body.state;cloudDirty=true;storeSync();}
   else{cloudConflict=e.body;archiveLocal('conflict',{local:snapshot(),cloud:e.body.state});cloudStatus='conflict';if(tab==='settings')render();}
  }else cloudStatus=e.status===401?'auth':'offline';
 }finally{cloudBusy=false;paintCloud();if(cloudDirty&&cloudStatus==='saving')cloudTimer=setTimeout(saveCloud,900);}
}
async function connectAccount(){
 if(launchUser==='local')return;
 if(storageBlocked||conflict){cloudStatus='local';paintCloud();return;}
 cloudStatus='connecting';paintCloud();
 try{
  const remote=await accountRequest('/api/state');if(remote.user.id!==launchUser)throw Error('identity');cloudUser=remote.user;
  if(legacyLocal){
   // A local username hint never authorizes uploading the legacy log.
   if(!remote.user.legacyOwner)throw Error('identity');
   const old=snapshot(),oldTimer=localStorage.getItem(TIMER_KEY);
   // Keep working with the old keys unless every destination write succeeds.
   localStorage.setItem(ACCOUNT_DATA_KEY,JSON.stringify(old));
   localStorage.setItem(ACCOUNT_PREFS_KEY,JSON.stringify(canonicalPrefs()));
   if(oldTimer)localStorage.setItem(ACCOUNT_TIMER_KEY,oldTimer);
   DATA_KEY=ACCOUNT_DATA_KEY;PREFS_KEY=ACCOUNT_PREFS_KEY;TIMER_KEY=ACCOUNT_TIMER_KEY;
   legacyLocal=false;rawBackup=JSON.stringify(old);cloudDirty=true;
  }
  // Only the verified original owner may migrate this installation's old unscoped records.
  if(remote.user.legacyOwner&&!rawBackup&&!Object.values(data.sessions).some(s=>completedSets(s).length)){
   const legacy=localStorage.getItem('maxxxila-gym-v1');
   if(legacy){const old=JSON.parse(legacy);if(!validateBackup(old))throw Error('legacy');old.plan=old.plan||clone(defaultPlan);const oldPrefs=JSON.parse(localStorage.getItem('maxxxila-gym-preferences')||'null');if(oldPrefs&&['ru','en'].includes(oldPrefs.lang)&&['compact','normal','large'].includes(oldPrefs.size))old.preferences={lang:oldPrefs.lang,size:oldPrefs.size,restAlert:prefs.restAlert};applyState(old);cloudDirty=true;}
  }
  if(remote.state){
   if(!validateBackup(remote.state))throw Error('invalid_cloud');
   if(cloudDirty){if(cloudRevision!==remote.revision){const merged=mergeStates(cloudBase,snapshot(),remote.state);if(!merged){cloudConflict=remote;archiveLocal('conflict',{local:snapshot(),cloud:remote.state});cloudStatus='conflict';cloudReady=true;render();return;}applyState(merged);}}
   else applyState(remote.state);
   cloudBase=remote.state;
  }else{cloudDirty=true;cloudBase=null;}
  cloudRevision=remote.revision;cloudReady=true;cloudStatus=cloudDirty?'saving':'saved';storeSync();render();await saveCloud();
 }catch(e){cloudStatus=e.status===401?'auth':'offline';paintCloud();}
}
const originalPersist=persist;
persist=function(next){if(!next.plan)next.plan=clone(plan);for(const s of Object.values(next.sessions))if(!s.title)s.title=plan[s.day][0];const ok=originalPersist(next);if(ok)queueCloud();return ok;};
function armRestSound(){try{if(!audioContext){const Audio=window.AudioContext||window.webkitAudioContext;if(Audio)audioContext=new Audio();}audioContext?.resume()?.catch(()=>{});}catch{}}
document.addEventListener('pointerdown',armRestSound,{capture:true});
document.addEventListener('keydown',armRestSound,{capture:true});
window.maxrepRestAlert=function(){
 const mode=prefs.restAlert;
 if(mode==='vibration'||mode==='both'){try{if(tg?.HapticFeedback)tg.HapticFeedback.notificationOccurred('success');else navigator.vibrate?.([160,80,160]);}catch{}}
 if((mode==='sound'||mode==='both')&&audioContext?.state==='running'){
  try{for(let i=0;i<3;i++){const oscillator=audioContext.createOscillator(),gain=audioContext.createGain(),start=audioContext.currentTime+i*0.19;oscillator.frequency.value=i===1?880:660;gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(0.16,start+0.015);gain.gain.exponentialRampToValueAtTime(0.001,start+0.16);oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(start);oscillator.stop(start+0.18);}}catch{}
 }
};
function feedbackHTML(s){const f=s.feedback;return f?'<p class="feedback-summary">'+num(f.minutes)+' '+phrase('мин','min')+' · '+phrase('Сложность ','Effort ')+f.difficulty+'/10'+(f.notes?'<br>'+esc(f.notes):'')+'</p>':'';}
function showFeedback(id){
 const s=data.sessions[id];if(!s||!completedSets(s).length)return;feedbackId=id;
 const f=s.feedback||{minutes:s.startedAt&&s.finishedAt?Math.max(1,Math.round((Date.parse(s.finishedAt)-Date.parse(s.startedAt))/60000)):'',difficulty:6,notes:'',ratings:{}};
 editorContext=null;
 editor.innerHTML='<form id="feedback-form"><h2 id="editor-title">'+phrase('Как прошла тренировка?','How was your workout?')+'</h2><div class="form-grid"><label>'+phrase('Длительность, минут','Duration, minutes')+'<input name="minutes" type="number" min="1" max="600" required value="'+esc(f.minutes)+'"></label><label>'+phrase('Сложность от 1 до 10','Effort from 1 to 10')+'<input name="difficulty" type="number" min="1" max="10" required value="'+f.difficulty+'"></label></div>'+s.exercises.filter(e=>e.sets.some(v=>v.done)).map((e,i)=>'<label>'+esc(displayName(e.name))+'<select name="rating-'+i+'" data-rating-name="'+esc(e.name)+'"><option value="">'+phrase('Не оценивать','Skip')+'</option>'+[['easy',phrase('Легко','Easy')],['okay',phrase('Нормально','Okay')],['hard',phrase('Тяжело','Hard')]].map(([v,label])=>'<option value="'+v+'" '+(f.ratings[e.name]===v?'selected':'')+'>'+label+'</option>').join('')+'</select></label>').join('')+'<label>'+phrase('Заметка','Note')+'<textarea name="notes" maxlength="2000" rows="3">'+esc(f.notes)+'</textarea></label><div class="dialog-actions"><button type="button" data-feature="feedback-close">'+phrase('Позже','Later')+'</button><button class="primary" type="submit">'+phrase('Сохранить оценку','Save feedback')+'</button></div><p class="form-error" id="feedback-error" role="alert"></p></form>';
 editor.showModal();
}
const originalFinish=finishWorkout;
finishWorkout=function(){const id=sessionId();originalFinish();if(data.sessions[id]?.finishedAt)showFeedback(id);};
const originalSession=session;
session=function(){
 const id=sessionId(),exists=Boolean(data.sessions[id]),s=originalSession();if(exists)return s;
 s.title=plan[day][0];
 if(data.profile?.adaptive===false)return s;
 for(const ex of s.exercises){
  if(timed(ex.name))continue;
  const previous=completed().filter(p=>p.date<today()&&p.exercises.some(e=>e.name===ex.name)).slice(-2);
  if(previous.length!==2||!previous.every(p=>p.feedback?.ratings?.[ex.name]==='easy'&&p.feedback.difficulty<=7))continue;
  const entries=previous.map(p=>p.exercises.find(e=>e.name===ex.name));
  if(!entries.every(e=>e.sets.length>0&&e.sets.every(v=>v.done&&Number(v.w)===Number(ex.sets[0]?.w)&&Number(v.r)===Number(ex.sets[0]?.r))))continue;
  for(const set of ex.sets)set.r=Math.min(12,Number(set.r)+1);
 }
 return s;
};
const originalHistory=historyHTML;
historyHTML=function(){let html=originalHistory();const sessions=completed().reverse();let titleIndex=0;html=html.replace(/<strong>[^<]*<\/strong>/g,()=>{const s=sessions[titleIndex++];return '<strong>'+esc(tr(s.title||plan[s.day][0]))+'</strong>';});let index=0;return html.replace(/<\/details>/g,()=>{const s=sessions[index++];return feedbackHTML(s)+'<button class="quiet" data-feedback="'+s.date+'_'+s.day+'">'+phrase('Оценить нагрузку','Rate effort')+'</button></details>';});};
function accountHTML(){return '<section class="panel settings-card"><h2>'+phrase('Личный аккаунт','Your account')+'</h2><p>'+(cloudUser?esc(cloudUser.name)+' · Telegram':phrase('Открой приложение через Telegram для личного сохранения.','Open the app from Telegram to save to your account.'))+'</p><p id="account-state" role="status">'+cloudLabel()+'</p>'+(launchUser!=='local'?'<button data-feature="sync">'+phrase('Синхронизировать','Sync now')+'</button>':'')+(cloudConflict?'<p>'+phrase('Автоматическая перезапись остановлена. Скачай обе версии перед выбором.','Automatic overwrite is paused. Download both versions before choosing.')+'</p><button data-feature="conflict-export">'+phrase('Скачать обе копии','Download both copies')+'</button><button data-feature="cloud-use">'+phrase('Продолжить с серверной копией','Continue with server copy')+'</button><button data-feature="local-use">'+phrase('Продолжить с копией устройства','Continue with device copy')+'</button>':'')+(cloudReady?'<button data-feature="cloud-backups">'+phrase('Скачать сохранённые версии','Download saved versions')+'</button>':'')+'</section>';}
function coachingHTML(){
 const profile=data.profile||defaultProfile();
 return '<section class="panel settings-card"><h2>'+phrase('Моя программа','My program')+'</h2><form id="profile-form"><label>'+phrase('Опыт','Experience')+'<select name="level">'+[['beginner',phrase('Начинающий','Beginner')],['experienced',phrase('Тренируюсь регулярно','Experienced')]].map(([v,t])=>'<option value="'+v+'" '+(profile.level===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label><label>'+phrase('Цель','Goal')+'<select name="goal">'+[['general',phrase('Форма и самочувствие','General fitness')],['muscle',phrase('Мышечная масса','Muscle')],['strength',phrase('Сила','Strength')]].map(([v,t])=>'<option value="'+v+'" '+(profile.goal===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+scheduleHTML(profile)+'<label class="checkbox-label"><input type="checkbox" name="adaptive" '+(profile.adaptive?'checked':'')+'>'+phrase('Собирать тренировки по моим отчётам','Build workouts from my logs')+'</label><button type="submit">'+phrase('Сохранить профиль','Save profile')+'</button><button type="submit" name="action" value="schedule">'+phrase('Сохранить и применить дни','Save and apply days')+'</button><p id="schedule-error" class="form-error" role="alert"></p></form><p class="storage-note">'+phrase('Программа задаёт, что тренируем, а отчёты решают, чем. Изоляция меняется после 3 тренировок, базовое упражнение — когда результат перестал расти или дважды было тяжело. За раз не больше двух замен, и только на проверенные упражнения для того же движения. Растущие, свои и заданные тренером упражнения не меняются. После двух лёгких тренировок добавляется повтор, до 12. После перерыва больше 14 дней веса ниже на 10%.','Your program sets what to train; your logs decide with what. Isolation work changes after 3 workouts, compound lifts when results stall or feel hard twice. At most two swaps at a time, only to established exercises for the same movement. Exercises that are progressing, custom or set by a coach stay. Two easy workouts add a rep, up to 12. After a break of more than 14 days weights drop by 10%.')+'</p><button data-feature="starter">'+phrase('Составить базовую программу','Build a basic program')+'</button><p>'+phrase('Основа для начинающих:','Beginner references:')+' <a href="https://pubmed.ncbi.nlm.nih.gov/19204579/" target="_blank" rel="noopener noreferrer">ACSM — Progression Models</a></p></section><section class="panel settings-card"><h2>'+phrase('GPT-помощник · по желанию','GPT assistant · optional')+'</h2><p>'+phrase('Все основные функции работают без ключа. Подключи свой OpenAI API-ключ для личных рекомендаций.','All core features work without a key. Connect your OpenAI API key for personal guidance.')+'</p><form id="key-form"><label>'+phrase('Мой API-ключ','My API key')+'<input name="apiKey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-…" '+(coachKey?'disabled':'')+'></label><button type="submit" '+(coachKey?'disabled':'')+'>'+phrase('Подключить на эту сессию','Connect for this session')+'</button></form>'+(coachKey?'<p>'+phrase('Ключ подключён до закрытия приложения.','Key connected until the app closes.')+'</p><button data-feature="key-forget">'+phrase('Отключить GPT','Disconnect GPT')+'</button>':'')+'<p class="storage-note">'+phrase('Ключ хранится только в памяти, не входит в резервные копии. По кнопке запроса ключ передаётся серверу MAXREP и OpenAI; профиль и последние шесть тренировок — OpenAI. Запросы оплачиваются с твоего API-аккаунта.','The key stays in memory and is excluded from backups. When you send a request, the key goes to the MAXREP server and OpenAI; your profile and last six workouts go to OpenAI. Your API account pays for requests.')+'</p>'+(coachKey?'<form id="coach-form"><label>'+phrase('Вопрос о тренировках','Training question')+'<textarea name="question" rows="3" maxlength="2000" required></textarea></label><label class="checkbox-label"><input type="checkbox" name="web" '+(profile.level==='beginner'?'checked':'')+'>'+phrase('Проверить источники в интернете (оплачивается отдельно)','Check web sources (additional API cost)')+'</label><button class="primary" type="submit" '+(coachBusy?'disabled':'')+'>'+phrase(coachBusy?'Готовлю ответ…':'Спросить GPT',coachBusy?'Preparing reply…':'Ask GPT')+'</button></form>':'')+(coachAnswer?'<div class="coach-answer" role="status"><p>'+esc(coachAnswer.answer).replace(/\n/g,'<br>')+'</p>'+coachAnswer.sources.map(s=>'<p><a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">'+esc(s.title)+'</a></p>').join('')+'</div>':'')+'</section>';
}
const originalSettings=settingsHTML;
settingsHTML=function(){return originalSettings().replace('<section class="panel settings-card">',accountHTML()+'<section class="panel settings-card">')+'<section class="panel settings-card"><h2>'+phrase('Сигнал отдыха','Rest alert')+'</h2><label>'+phrase('В конце таймера','When the timer ends')+'<select id="pref-alert">'+[['sound',phrase('Звук','Sound')],['vibration',phrase('Вибрация','Vibration')],['both',phrase('Звук и вибрация','Sound and vibration')],['silent',phrase('Без сигнала','Silent')]].map(([v,t])=>'<option value="'+v+'" '+(prefs.restAlert===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label><button data-feature="test-alert">'+phrase('Проверить сигнал','Test alert')+'</button><p class="storage-note">'+phrase('Звук работает при открытом приложении. Вибрация зависит от устройства и поддержки Telegram.','Sound works while the app is open. Vibration depends on the device and Telegram support.')+'</p></section>'+coachingHTML();};
const originalRender=render;
render=function(){originalRender();if(tab==='work'){const banner=document.createElement('p');banner.id='account-state';banner.className='storage-note account-status';banner.setAttribute('role','status');banner.textContent=cloudLabel();app.prepend(banner);}if(tab==='settings'){const hint=app.querySelector('.data-actions')?.previousElementSibling;if(hint?.classList.contains('storage-note'))hint.textContent=phrase('Каждый подход сохраняется на устройстве сразу. В Telegram данные также синхронизируются с твоим личным аккаунтом. JSON-копия остаётся доступна.','Every set saves to this device immediately. In Telegram, data also syncs to your personal account. JSON backups remain available.');}};
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.feedback){showFeedback(b.dataset.feedback);return;}
 switch(b.dataset.feature){
  case 'feedback-close':feedbackId=null;editor.close();break;
  case 'test-alert':armRestSound();setTimeout(()=>window.maxrepRestAlert(),100);break;
  case 'sync':if(cloudReady)await saveCloud();else await connectAccount();break;
  case 'conflict-export':download('MAXREP-both-copies-'+today()+'.json',JSON.stringify({local:snapshot(),cloud:cloudConflict.state},null,2),'application/json');break;
  case 'cloud-use':case 'local-use':{
   if(!cloudConflict||!confirm(phrase('Продолжить с выбранной версией? Обе исходные копии останутся в восстановлении на этом устройстве.','Continue with this version? Both originals are retained in recovery on this device.')))break;
   archiveLocal('resolved',{local:snapshot(),cloud:cloudConflict.state});const selected=b.dataset.feature==='cloud-use'?cloudConflict.state:snapshot();cloudRevision=cloudConflict.revision;cloudBase=cloudConflict.state;applyState(selected);cloudConflict=null;cloudDirty=true;cloudStatus='saving';storeSync();render();await saveCloud();break;
  }
  case 'cloud-backups':try{const result=await accountRequest('/api/backups');download('MAXREP-saved-versions-'+today()+'.json',JSON.stringify(result,null,2),'application/json');}catch{notice(phrase('Не удалось получить версии.','Could not load saved versions.'),true);}break;
  case 'key-forget':coachKey='';coachAnswer=null;render();break;
  case 'starter':{
   if(!confirm(phrase('Заменить шаблон следующих тренировок базовой программой? Записанные тренировки и сегодняшние подходы сохранятся.','Replace the future workout template? Logged workouts and today’s sets are kept.')))break;
   const p=data.profile||defaultProfile(),days=profileWeekdays(p),generated=clone(starterPlan),rows=clone(starterPlan[0][1]);
   for(const row of rows){row[2]=p.level==='beginner'?2:3;if(!timed(row[0]))row[3]=p.goal==='strength'?8:p.goal==='muscle'?10:12;}
   for(let i=0;i<7;i++)generated[i]=[days.includes(i)?phrase('Всё тело','Full body'):phrase('Отдых','Rest'),days.includes(i)?clone(rows):[]];
   if(mutate(next=>{next.plan=generated;})){plan=clone(data.plan);render();notice(phrase('Шаблон сохранён. Веса подбираются отдельно для каждого упражнения.','Template saved. Set your own load for each exercise.'));}break;
  }
 }
});
app.addEventListener('change',e=>{
 if(e.target.name==='weekdays'){
  const form=e.target.closest('form'),count=form.querySelectorAll('[name=weekdays]:checked').length;
  form.querySelector('#schedule-count').textContent=phrase('Выбрано дней: ','Days selected: ')+count+' / 7';
  form.querySelector('#schedule-error').textContent='';
 }
 if(e.target.id==='pref-alert'){const previous=prefs.restAlert;prefs.restAlert=e.target.value;try{localStorage.setItem(PREFS_KEY,JSON.stringify(prefs));queueCloud();}catch{prefs.restAlert=previous;notice(phrase('Настройка не сохранена.','Setting was not saved.'),true);}}
 if(['pref-lang','pref-size'].includes(e.target.id))queueCloud();
});
editor.addEventListener('submit',e=>{
 if(e.target.id!=='feedback-form')return;e.preventDefault();
 const f=new FormData(e.target),minutes=Number(f.get('minutes')),difficulty=Number(f.get('difficulty')),notes=String(f.get('notes')).trim(),id=feedbackId;
 if(!id||!data.sessions[id]||!Number.isFinite(minutes)||minutes<1||minutes>600||!Number.isInteger(difficulty)||difficulty<1||difficulty>10)return;
 const ratings=Object.fromEntries([...e.target.querySelectorAll('[data-rating-name]')].filter(el=>el.value).map(el=>[el.dataset.ratingName,el.value]));
 if(mutate(next=>{next.sessions[id].feedback={minutes,difficulty,notes,ratings};})){feedbackId=null;editor.close();render();notice(phrase('Оценка сохранена вместе с тренировкой.','Feedback saved with your workout.'));}
});
app.addEventListener('submit',async e=>{
 if(e.target.id==='profile-form'){
  e.preventDefault();const f=new FormData(e.target),weekdays=f.getAll('weekdays').map(Number).sort((a,b)=>a-b);
  if(!validWeekdays(weekdays,weekdays.length)||!weekdays.length||weekdays.length>7){e.target.querySelector('#schedule-error').textContent=phrase('Выбери хотя бы один день недели.','Choose at least one day of the week.');return;}
  if(mutate(next=>{next.profile={level:f.get('level'),goal:f.get('goal'),days:weekdays.length,weekdays,adaptive:f.has('adaptive')};if(typeof dropUntouched==='function')dropUntouched(next);})){
   if(e.submitter?.value==='schedule')applySchedule();else {render();notice(phrase('Профиль сохранён. Для переноса программы нажми «Сохранить и применить дни».','Profile saved. Use Save and apply days to move your program.'));}
  }
 }
 if(e.target.id==='key-form'){e.preventDefault();const input=e.target.querySelector('[name=apiKey]'),value=input.value.trim();input.value='';if(!/^sk-[A-Za-z0-9_-]{15,300}$/.test(value)){notice(phrase('Проверь формат API-ключа.','Check your API key format.'),true);return;}coachKey=value;render();}
 if(e.target.id==='coach-form'){
  e.preventDefault();if(coachBusy)return;
  if(!cloudReady||cloudConflict){notice(phrase('Сначала подключи личный аккаунт Telegram и синхронизируй записи.','Connect your Telegram account and sync first.'),true);return;}
  const f=new FormData(e.target),question=String(f.get('question')).trim();if(!question)return;
  await saveCloud();if(cloudDirty){notice(phrase('Дождись сохранения тренировок перед запросом.','Wait for your workouts to sync before asking.'),true);return;}
  coachBusy=true;render();
  try{coachAnswer=await accountRequest('/api/coach',{method:'POST',body:JSON.stringify({apiKey:coachKey,question,web:f.has('web'),lang:prefs.lang})});}
  catch(error){coachAnswer={answer:phrase(error.message==='api_key'?'OpenAI отклонил ключ. Проверь его и подключи снова.':error.message==='api_limit'?'Проверь баланс и лимиты API-аккаунта.':'GPT сейчас недоступен. Тренировки и таймер продолжают работать.',error.message==='api_key'?'OpenAI rejected the key. Check it and reconnect.':error.message==='api_limit'?'Check your API account balance and limits.':'GPT is unavailable. Workouts and the timer keep working.'),sources:[]};}
  finally{coachBusy=false;render();}
 }
});
window.addEventListener('online',()=>{if(cloudReady)saveCloud();else connectAccount();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveCloud();});
// Home screen shortcut (Telegram Bot API 8.0+).
let homeScreen=tg?.isVersionAtLeast?.('8.0')&&typeof tg.addToHomeScreen==='function'?'checking':'unsupported';
function homeScreenHTML(){if(homeScreen!=='missed'&&homeScreen!=='unknown')return '';return '<section class="panel settings-card home-card"><h2>'+phrase('Иконка на телефоне','Phone shortcut')+'</h2><p class="storage-note">'+phrase('Добавь MAXREP на главный экран, чтобы открывать тренировку в одно касание, без поиска бота в Telegram.','Add MAXREP to your home screen to open a workout in one tap, without looking for the bot in Telegram.')+'</p><button class="primary" data-feature="home-screen">'+phrase('Добавить на главный экран','Add to home screen')+'</button></section>';}
if(homeScreen==='checking'){
 try{tg.checkHomeScreenStatus(status=>{homeScreen=status||'unknown';if(tab==='settings')render();});}catch{homeScreen='unknown';}
 tg.onEvent?.('homeScreenAdded',()=>{homeScreen='added';haptic('medium');notice(phrase('Готово! MAXREP теперь на главном экране.','Done! MAXREP is now on your home screen.'));if(tab==='settings')render();});
}
const settingsBeforeHome=settingsHTML;
settingsHTML=function(){const html=settingsBeforeHome(),i=html.indexOf('</h1>')+5;return i>4?html.slice(0,i)+homeScreenHTML()+html.slice(i):homeScreenHTML()+html;};
document.addEventListener('click',e=>{const b=e.target.closest('button[data-feature="home-screen"]');if(!b)return;haptic();try{tg.addToHomeScreen();}catch{notice(phrase('Telegram не смог добавить иконку. Обнови Telegram и попробуй ещё раз.','Telegram could not add the shortcut. Update Telegram and try again.'),true);}});
render();connectAccount();

