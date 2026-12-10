'use strict';
// Profile, avatar rings, friends and coach mode (0.6.0).
// Friends see only a summary card (days, workouts, last workout title).
// A coach sees completed workouts only after the trainee accepts an invite,
// and either side can end that link at any time.
const BOT_APP_LINK='https://t.me/maxxxila_gymbot/mxgm';
const RINGS=[
 ['none','Без обводки','No ring',null],['violet','Фиалка','Violet',null],
 ['ice','Лёд','Ice','w10'],['gold','Золото','Gold','w25'],['fire','Огонь','Fire','s4'],
 ['iron','Железо','Iron','t10'],['emerald','Изумруд','Emerald','sets1000'],['royal','Королевская','Royal','w50'],
 ['neon','Неон','Neon','pr10'],['obsidian','Обсидиан','Obsidian','s12'],['sunset','Рассвет','Sunrise','early10'],
 ['toxic','Кислота','Acid','late10'],['titan','Титан','Titanium','t100'],['rainbow','Радуга','Rainbow','w100']
];
const RING_KEY='maxrep-ring'+accountSuffix,INVITES_KEY='maxrep-invites-seen'+accountSuffix;
let myRing='violet';
try{const r=localStorage.getItem(RING_KEY);if(RINGS.some(x=>x[0]===r))myRing=r;}catch{}
let social={status:launchUser==='local'?'local':'idle',data:null};
let pendingInvite=null,inviteLinks={},traineeOpen={},socialBusy=false;
const tgUser=tg?.initDataUnsafe?.user;
const safePhoto=url=>typeof url==='string'&&/^https:\/\/[^\s"'<>]{1,500}$/.test(url)?url:'';
const ringClass=id=>RINGS.some(r=>r[0]===id)?id:'violet';
function me(){return {name:tgUser?.first_name||social.data?.me?.name||phrase('Атлет','Athlete'),photo:safePhoto(tgUser?.photo_url)||safePhoto(social.data?.me?.photo),ring:myRing};}
function ringUnlocked(id){const r=RINGS.find(x=>x[0]===id);if(!r)return false;return !r[3]||achievements().some(a=>a.id===r[3]&&a.got);}
function avatarHTML(u,size){
 const initial=esc((String(u.name||'M').trim().charAt(0)||'M').toUpperCase()),photo=safePhoto(u.photo);
 return '<span class="avatar ring-'+ringClass(u.ring)+'" style="--size:'+size+'px">'+(photo?'<img src="'+esc(photo)+'" alt="" referrerpolicy="no-referrer" loading="lazy">':'<span>'+initial+'</span>')+'</span>';
}
function summaryLine(c){return '🏋️ '+c.days+' · '+c.workouts+' '+phrase('трен.','workouts')+' · '+phrase('на неделе ','this week ')+c.week;}
function personHTML(c,actions){
 return '<div class="person">'+avatarHTML(c,46)+'<div class="person-info"><b>'+esc(c.name||phrase('Атлет','Athlete'))+'</b><small>'+summaryLine(c)+'</small>'+(c.last?'<small>'+phrase('Последняя: ','Last: ')+formatDate(c.last.date)+(c.last.title?' · '+esc(tr(c.last.title)):'')+'</small>':'')+'</div>'+actions+'</div>';
}
function inviteHTML(kind){
 const link=inviteLinks[kind];
 return '<button class="'+(kind==='friend'?'primary':'')+' wide" data-social="invite" data-kind="'+kind+'" '+(socialBusy?'disabled':'')+'>'+(kind==='friend'?phrase('Пригласить друга','Invite a friend'):phrase('Ссылка для подопечного','Link for a trainee'))+'</button>'+
  (link?'<div class="invite-link"><input readonly value="'+esc(link)+'" aria-label="'+phrase('Ссылка-приглашение','Invite link')+'"><button data-social="copy" data-kind="'+kind+'">'+phrase('Копировать','Copy')+'</button></div>':'');
}
function pendingHTML(){
 if(!pendingInvite)return '';
 const u=pendingInvite.user,coach=pendingInvite.kind==='coach';
 return '<section class="panel invite-card">'+avatarHTML(u,56)+'<h2>'+(coach?esc(u.name||phrase('Тренер','Coach'))+phrase(' хочет стать твоим тренером',' wants to be your coach'):esc(u.name||phrase('Атлет','Athlete'))+phrase(' зовёт тебя в друзья',' invites you to be friends'))+'</h2><p>'+(coach?phrase('Тренер увидит твои записанные тренировки и прогресс. Отключить доступ можно в любой момент здесь, в профиле.','Your coach will see your logged workouts and progress. You can remove access at any time in your profile.'):phrase('Друзья видят твои гантельки, число тренировок и последнюю тренировку. Подходы и веса они не видят.','Friends see your dumbbells, workout count and latest workout, not your sets or weights.'))+'</p><div class="row-actions"><button class="primary" data-social="accept" '+(socialBusy?'disabled':'')+'>'+phrase('Принять','Accept')+'</button><button class="quiet" data-social="decline">'+phrase('Отклонить','Decline')+'</button></div></section>';
}
function traineeHTML(c){
 const open=traineeOpen[c.id];
 let body='';
 if(open==='loading')body='<p class="muted">'+phrase('Загружаю…','Loading…')+'</p>';
 else if(open==='error')body='<p class="form-error">'+phrase('Не удалось загрузить тренировки.','Could not load workouts.')+'</p>';
 else if(Array.isArray(open))body=open.length?open.map(s=>'<div class="trainee-session"><small>'+formatDate(s.date)+(s.feedback?' · '+num(s.feedback.minutes)+' '+phrase('мин','min')+' · '+s.feedback.difficulty+'/10':'')+'</small><b>'+esc(tr(s.title)||phrase('Тренировка','Workout'))+'</b>'+s.exercises.map(e=>'<div class="trainee-ex">'+esc(displayName(e.name))+': '+e.sets.map(x=>num(x.w)+'×'+esc(x.r)).join(', ')+'</div>').join('')+'</div>').join(''):'<p class="muted">'+phrase('Пока нет записанных тренировок.','No logged workouts yet.')+'</p>';
 return '<div class="trainee">'+personHTML(c,'<button class="quiet icon-only" data-social="drop-trainee" data-id="'+esc(c.id)+'" aria-label="'+phrase('Убрать подопечного','Remove trainee')+'">×</button>')+'<button class="wide" data-social="trainee" data-id="'+esc(c.id)+'">'+(Array.isArray(open)?phrase('Скрыть тренировки','Hide workouts'):phrase('Открыть тренировки','View workouts'))+'</button>'+body+'</div>';
}
function socialSectionsHTML(){
 if(social.status==='local')return '<section class="panel"><h2>'+phrase('Друзья и тренер','Friends and coach')+'</h2><p class="muted">'+phrase('Друзья и режим тренера работают, когда MAXREP открыт в Telegram.','Friends and coach mode work when MAXREP is opened in Telegram.')+'</p></section>';
 if(social.status==='loading'||social.status==='idle')return '<section class="panel"><h2>'+phrase('Друзья','Friends')+'</h2><p class="muted">'+phrase('Загружаю…','Loading…')+'</p></section>';
 if(social.status==='error')return '<section class="panel"><h2>'+phrase('Друзья','Friends')+'</h2><p class="muted">'+phrase('Не удалось загрузить друзей. Проверь интернет и попробуй ещё раз.','Could not load friends. Check your connection and try again.')+'</p><button data-social="reload">'+phrase('Повторить','Retry')+'</button></section>';
 const d=social.data;
 return '<section class="panel social-card"><div class="section-row"><h2>'+phrase('Друзья','Friends')+'</h2><small>'+d.friends.length+'</small></div>'+
  (d.friends.length?d.friends.map(c=>personHTML(c,'<button class="quiet icon-only" data-social="drop-friend" data-id="'+esc(c.id)+'" aria-label="'+phrase('Удалить из друзей','Remove friend')+'">×</button>')).join(''):'<p class="muted">'+phrase('Отправь другу ссылку: после того как он её откроет, вы увидите гантельки друг друга.','Send a friend the link. Once they open it, you will see each other\'s dumbbells.')+'</p>')+inviteHTML('friend')+'</section>'+
  '<section class="panel social-card"><h2>'+phrase('Тренер и подопечные','Coach and trainees')+'</h2>'+
  (d.coaches.length?'<h3>'+phrase('Мои тренеры','My coaches')+'</h3>'+d.coaches.map(c=>'<div class="person">'+avatarHTML(c,40)+'<div class="person-info"><b>'+esc(c.name||phrase('Тренер','Coach'))+'</b><small>'+phrase('Видит твои тренировки','Can see your workouts')+'</small></div><button class="quiet danger" data-social="drop-coach" data-id="'+esc(c.id)+'">'+phrase('Отключить','Remove')+'</button></div>').join(''):'')+
  '<h3>'+phrase('Мои подопечные','My trainees')+'</h3>'+(d.trainees.length?d.trainees.map(traineeHTML).join(''):'<p class="muted">'+phrase('Отправь ссылку подопечному. После его согласия ты увидишь его тренировки и прогресс.','Send the link to a trainee. After they accept, you will see their workouts and progress.')+'</p>')+inviteHTML('coach')+'</section>';
}
function ringsHTML(){
 return '<section class="panel"><div class="section-row"><h2>'+phrase('Обводка аватарки','Avatar ring')+'</h2><small>'+RINGS.filter(r=>ringUnlocked(r[0])).length+' / '+RINGS.length+'</small></div><div class="ring-grid">'+RINGS.map(([id,ru,en,need])=>{
  const ok=ringUnlocked(id),a=need&&achievements().find(x=>x.id===need);
  return '<button class="ring-option '+(myRing===id?'selected':'')+'" data-ring="'+id+'" '+(ok?'':'disabled')+' aria-pressed="'+(myRing===id)+'">'+avatarHTML({...me(),ring:id},48)+'<b>'+phrase(ru,en)+'</b><small>'+(ok?(myRing===id?phrase('Выбрана','Selected'):phrase('Открыта','Unlocked')):'🔒 '+esc(a?a.title:''))+'</small></button>';
 }).join('')+'</div></section>';
}
function profileHTML(){
 const m=me(),list=achievements(),got=list.filter(a=>a.got).length;
 return '<div class="profile-head">'+avatarHTML(m,88)+'<div><h1>'+esc(m.name)+'</h1><p class="muted">🏋️ '+trainingDays()+' '+phrase('дн. с тренировками','training days')+' · 🏅 '+got+' / '+list.length+'</p></div></div>'+pendingHTML()+ringsHTML()+achievementsHTML()+socialSectionsHTML();
}
async function loadSocial(){
 if(social.status==='local'||social.status==='loading')return;
 social.status='loading';if(tab==='profile')render();
 try{
  social={status:'ready',data:await accountRequest('/api/social')};
  const badges=achievements().filter(a=>a.got).length,mine=social.data.me;
  if(mine.ring!==myRing||mine.badges!==badges){accountRequest('/api/social/profile',{method:'PUT',body:JSON.stringify({ring:myRing,badges})}).catch(()=>{});}
 }catch{social={status:'error',data:null};}
 if(tab==='profile')render();
}
function shareLink(kind,link){
 const textMsg=kind==='friend'?phrase('Добавь меня в друзья в MAXREP 💪','Add me as a friend on MAXREP 💪'):phrase('Подключись ко мне как к тренеру в MAXREP','Connect me as your coach on MAXREP');
 try{if(tg?.openTelegramLink){tg.openTelegramLink('https://t.me/share/url?url='+encodeURIComponent(link)+'&text='+encodeURIComponent(textMsg));return;}}catch{}
 try{navigator.share?.({text:textMsg,url:link});}catch{}
}
async function socialAction(b){
 const id=b.dataset.id,kind=b.dataset.kind;
 switch(b.dataset.social){
  case 'reload':social.status='idle';loadSocial();break;
  case 'invite':{
   if(socialBusy)break;socialBusy=true;render();
   try{const r=await accountRequest('/api/social/invite',{method:'POST',body:JSON.stringify({kind})});inviteLinks[kind]=BOT_APP_LINK+'?startapp='+(kind==='friend'?'f_':'c_')+r.code;shareLink(kind,inviteLinks[kind]);}
   catch{notice(phrase('Не удалось создать ссылку. Попробуй ещё раз.','Could not create a link. Try again.'),true);}
   socialBusy=false;render();break;
  }
  case 'copy':try{await navigator.clipboard.writeText(inviteLinks[kind]);toast(phrase('Ссылка скопирована','Link copied'));}catch{app.querySelector('.invite-link input')?.select();}break;
  case 'accept':{
   if(!pendingInvite||socialBusy)break;socialBusy=true;render();
   try{await accountRequest('/api/social/accept',{method:'POST',body:JSON.stringify({code:pendingInvite.code})});toast(pendingInvite.kind==='coach'?phrase('Тренер подключён','Coach connected'):phrase('Теперь вы друзья','You are now friends'));pendingInvite=null;social.status='idle';}
   catch{notice(phrase('Не удалось принять приглашение. Возможно, ссылка устарела.','Could not accept the invite. The link may be outdated.'),true);}
   socialBusy=false;loadSocial();break;
  }
  case 'decline':pendingInvite=null;render();break;
  case 'drop-friend':case 'drop-coach':case 'drop-trainee':{
   const friend=b.dataset.social==='drop-friend';
   if(!confirm(friend?phrase('Удалить из друзей?','Remove this friend?'):b.dataset.social==='drop-coach'?phrase('Отключить тренеру доступ к твоим тренировкам?','Remove this coach\'s access to your workouts?'):phrase('Убрать подопечного из списка?','Remove this trainee?')))break;
   try{await accountRequest('/api/social/'+(friend?'friend':'coach')+'?id='+encodeURIComponent(id),{method:'DELETE'});delete traineeOpen[id];social.status='idle';loadSocial();}
   catch{notice(phrase('Не получилось. Попробуй ещё раз.','That did not work. Try again.'),true);}
   break;
  }
  case 'trainee':{
   if(Array.isArray(traineeOpen[id])){delete traineeOpen[id];render();break;}
   traineeOpen[id]='loading';render();
   try{traineeOpen[id]=(await accountRequest('/api/social/trainee?id='+encodeURIComponent(id))).sessions;}catch{traineeOpen[id]='error';}
   render();break;
  }
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='me-avatar'){workoutOpen=false;navigate('profile');return;}
 if(b.dataset.ring!==undefined){
  const id=b.dataset.ring;if(!ringUnlocked(id))return;
  myRing=id;try{localStorage.setItem(RING_KEY,id);}catch{}haptic();render();
  if(social.status==='ready')accountRequest('/api/social/profile',{method:'PUT',body:JSON.stringify({ring:id,badges:achievements().filter(a=>a.got).length})}).catch(()=>{});
  return;
 }
 if(b.dataset.social)socialAction(b);
});
const renderBeforeSocial=render;
render=function(){
 renderBeforeSocial();
 const header=document.querySelector('.app-header');
 if(header){let btn=document.querySelector('#me-avatar');if(!btn){btn=document.createElement('button');btn.id='me-avatar';btn.className='avatar-button';header.append(btn);}btn.setAttribute('aria-label',phrase('Профиль','Profile'));btn.innerHTML=avatarHTML(me(),34);btn.classList.toggle('active',tab==='profile');}
 if(tab==='profile'&&social.status==='idle')setTimeout(loadSocial);
};
// Invite links open the Mini App with start_param f_<code> (friend) or c_<code> (coach).
async function readInvite(){
 const param=tg?.initDataUnsafe?.start_param;
 if(launchUser==='local'||typeof param!=='string')return;
 const m=param.match(/^([fc])_([a-z0-9]{6,20})$/);if(!m)return;
 let seen=[];try{seen=JSON.parse(localStorage.getItem(INVITES_KEY))||[];}catch{}
 if(seen.includes(m[2]))return;
 try{localStorage.setItem(INVITES_KEY,JSON.stringify([...seen,m[2]].slice(-50)));}catch{}
 try{const r=await accountRequest('/api/social/invite?code='+m[2]);if(r.self)return;pendingInvite={code:m[2],kind:r.kind,user:r.user};workoutOpen=false;navigate('profile');}
 catch{notice(phrase('Приглашение не найдено.','Invite not found.'),true);}
}
render();
readInvite();
