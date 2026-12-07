const APP='https://maxxxila.github.io/gymbot/';
const USERNAME='maxxxila_gymbot';
const VERSION='0.4.3';
const text=(lang,ru,en)=>lang==='en'?en:ru;
const language=user=>user?.language_code?.startsWith('en')?'en':'ru';
function appButton(label,tab='work'){return {text:label,web_app:{url:APP+(tab==='work'?'':'?tab='+tab)}};}
function menu(lang){return {inline_keyboard:[
 [appButton(text(lang,'Открыть MAXREP','Open MAXREP'))],
 [appButton(text(lang,'История','History'),'history'),appButton(text(lang,'Прогресс','Progress'),'progress')],
 [{text:text(lang,'Помощь','Help'),callback_data:'help'},{text:text(lang,'Поддержать','Support'),callback_data:'donate'}]
]};}
const COMMANDS={
 ru:[['start','Главное меню'],['workout','Открыть тренировку'],['history','История тренировок'],['progress','Посмотреть прогресс'],['settings','Настройки приложения'],['help','Как пользоваться'],['donate','Поддержать MAXREP']],
 en:[['start','Main menu'],['workout','Open workout'],['history','Workout history'],['progress','View progress'],['settings','App settings'],['help','How to use MAXREP'],['donate','Support MAXREP']]
};
const commands=lang=>COMMANDS[lang].map(([command,description])=>({command,description}));
async function api(env,method,body={}){
 const res=await fetch('https://api.telegram.org/bot'+env.BOT_TOKEN+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 const result=await res.json();
 if(!res.ok||!result.ok){const error=new Error('Telegram '+method+' failed');error.status=result.error_code||res.status;throw error;}
 return result.result;
}
function help(lang){return text(lang,
 'MAXREP — дневник тренировок.\n\n1. Открой приложение и выбери день программы.\n2. Укажи вес и повторы, затем отметь выполненный подход. Он сохранится сразу, а таймер отдыха запустится автоматически.\n3. Для быстрой записи введи название упражнения, вес и повторы через пробел.\n\nИстория, прогресс и настройки — в нижнем меню приложения. Данные хранятся на устройстве: для переноса используй JSON-копию в настройках.',
 'MAXREP — your workout log.\n\n1. Open the app and select a program day.\n2. Enter weight and reps, then mark the set complete. It saves immediately and starts the rest timer.\n3. For a quick log, enter the exercise, weight and reps separated by spaces.\n\nHistory, progress and settings are in the app navigation. Data stays on your device. Use a JSON backup in Settings to move it.');}
function support(lang){return text(lang,'Спасибо за поддержку MAXREP 💜\n\nВсе функции доступны бесплатно. Платежи пока не подключены.','Thanks for supporting MAXREP 💜\n\nAll features are free. Payments are not connected yet.');}
async function send(env,id,message,reply_markup){try{await api(env,'sendMessage',{chat_id:id,text:message,reply_markup});}catch(e){if(e.status!==403)throw e;}}
async function handle(env,update){
 const callback=update.callback_query;
 if(callback){
  try{await api(env,'answerCallbackQuery',{callback_query_id:callback.id});}catch(e){if(e.status!==400)throw e;}
  if(callback.message?.chat?.type!=='private')return;
  const lang=language(callback.from);
  if(!['help','donate','menu'].includes(callback.data))return;
  await send(env,callback.message.chat.id,callback.data==='help'?help(lang):callback.data==='donate'?support(lang):text(lang,'MAXREP\n\nВыбирай, что открыть.','MAXREP\n\nChoose where to go.'),menu(lang));return;
 }
 const message=update.message;if(message?.chat?.type!=='private'||typeof message.text!=='string')return;
 const lang=language(message.from),match=message.text.trim().match(/^\/([a-z]+)(?:@([a-z0-9_]+))?(?:\s|$)/i);
 if(match?.[2]&&match[2].toLowerCase()!==USERNAME)return;
 let body,markup=menu(lang);
 switch(match?.[1]?.toLowerCase()){
  case 'start':body=text(lang,'MAXREP\n\nЗаписывай подходы, следи за прогрессом и меняй программу под себя.\n\nОткрой приложение, чтобы начать.','MAXREP\n\nLog your sets, track progress and adjust your program.\n\nOpen the app to get started.');break;
  case 'workout':body=text(lang,'Выбери день программы и начинай тренировку.','Choose a program day and start your workout.');markup={inline_keyboard:[[appButton(text(lang,'Открыть тренировку','Open workout'))]]};break;
  case 'history':body=text(lang,'Записанные тренировки — в истории приложения на твоём устройстве.','Your logged workouts are in the app history on your device.');markup={inline_keyboard:[[appButton(text(lang,'Открыть историю','Open history'),'history')]]};break;
  case 'progress':body=text(lang,'Посмотри динамику весов и объёма тренировок.','See how your weights and training volume change.');markup={inline_keyboard:[[appButton(text(lang,'Посмотреть прогресс','View progress'),'progress')]]};break;
  case 'settings':body=text(lang,'Язык, размер интерфейса и резервные копии — в настройках приложения.','Language, interface size and backups are in app settings.');markup={inline_keyboard:[[appButton(text(lang,'Открыть настройки','Open settings'),'settings')]]};break;
  case 'help':body=help(lang);break;
  case 'donate':body=support(lang);break;
  default:body=text(lang,'Для записи подходов открой MAXREP. Список команд — /help.','Open MAXREP to log sets. Use /help for instructions.');
 }
 await send(env,message.chat.id,body,markup);
}
function authorized(req,env){return req.headers.get('Authorization')==='Bearer '+env.WEBHOOK_SECRET;}
async function setup(env,origin){
 const me=await api(env,'getMe');if(me.username?.toLowerCase()!==USERNAME)throw Error('Unexpected bot');
 await api(env,'setMyCommands',{commands:commands('ru')});
 for(const lang of ['ru','en'])await api(env,'setMyCommands',{commands:commands(lang),language_code:lang});
 await api(env,'setChatMenuButton',{menu_button:{type:'web_app',text:'MAXREP',web_app:{url:APP}}});
 await api(env,'setWebhook',{url:origin+'/webhook',secret_token:env.WEBHOOK_SECRET,allowed_updates:['message','callback_query']});
 const webhook=await api(env,'getWebhookInfo');
 return {ok:webhook.url===origin+'/webhook',bot:me.username,webhook_url:webhook.url,pending_update_count:webhook.pending_update_count,commands:COMMANDS.ru.map(c=>c[0])};
}
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(req.method==='GET'&&url.pathname==='/')return Response.json({service:'MAXREP bot',version:VERSION,status:env.BOT_TOKEN&&env.WEBHOOK_SECRET?'ready':'needs_configuration'});
 if(!['/setup','/setup/status','/webhook'].includes(url.pathname))return new Response('Not found',{status:404});
 if(!env.BOT_TOKEN||!env.WEBHOOK_SECRET)return new Response('Not configured',{status:503});
 if(url.pathname==='/setup'||url.pathname==='/setup/status'){
  if(!authorized(req,env))return new Response('Forbidden',{status:403});
  if(url.pathname==='/setup'&&req.method==='POST'){try{return Response.json(await setup(env,url.origin));}catch{return new Response('Setup failed',{status:502});}}
  if(url.pathname==='/setup/status'&&req.method==='GET'){
   try{const hook=await api(env,'getWebhookInfo');return Response.json({webhook_url:hook.url,pending_update_count:hook.pending_update_count,last_error_message:hook.last_error_message||null,commands:await api(env,'getMyCommands'),menu:await api(env,'getChatMenuButton')});}catch{return new Response('Status unavailable',{status:502});}
  }
  return new Response('Method not allowed',{status:405});
 }
 if(req.method!=='POST')return new Response('Method not allowed',{status:405});
 if(req.headers.get('X-Telegram-Bot-Api-Secret-Token')!==env.WEBHOOK_SECRET)return new Response('Forbidden',{status:403});
 let update;try{update=await req.json();}catch{return new Response('Invalid JSON',{status:400});}
 try{await handle(env,update);return new Response('OK');}catch{return new Response('Retry',{status:502});}
}};
