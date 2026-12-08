const fs=require('node:fs/promises');
const assert=require('node:assert/strict');
(async()=>{
 const source=await fs.readFile(require('node:path').join(__dirname,'../worker/index.js'),'utf8');
 const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
 const env={BOT_TOKEN:'test-token',WEBHOOK_SECRET:'test-secret'},calls=[];
 global.fetch=async(url,options)=>{
  const method=url.split('/').at(-1),body=JSON.parse(options.body);calls.push({method,body});
  let result=true;
  if(method==='getMe')result={username:'maxxxila_gymbot'};
  if(method==='getWebhookInfo')result={url:'https://maxrep.test/webhook',pending_update_count:0};
  if(method==='getMyCommands')result=[{command:'start',description:'Main menu'}];
  if(method==='getChatMenuButton')result={type:'web_app',text:'MAXREP',web_app:{url:'https://maxxxila.github.io/gymbot/'}};
  return Response.json({ok:true,result});
 };
 const request=(route,method='GET',body,headers={})=>new Request('https://maxrep.test'+route,{method,headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 assert.equal((await (await worker.fetch(request('/'),{})).json()).status,'needs_configuration');
 assert.equal((await worker.fetch(request('/setup','POST'),env)).status,403);
 assert.equal((await worker.fetch(request('/webhook','POST',{message:{}}),env)).status,403);
 const setup=await worker.fetch(request('/setup','POST',null,{Authorization:'Bearer test-secret'}),env);
 assert.equal(setup.status,200);assert.equal((await setup.json()).ok,true);
 assert.equal(calls.filter(c=>c.method==='setMyCommands').length,3);
 assert.equal(calls.find(c=>c.method==='setMyCommands').body.commands.length,7);
 assert.equal(calls.find(c=>c.method==='setWebhook').body.secret_token,'test-secret');
 assert.ok(calls.some(c=>c.method==='setChatMenuButton'));
 const headers={'X-Telegram-Bot-Api-Secret-Token':'test-secret'};
 for(const command of ['start','workout','history','progress','settings','help','donate']){
  calls.length=0;
  assert.equal((await worker.fetch(request('/webhook','POST',{message:{chat:{id:123,type:'private'},from:{language_code:'ru'},text:'/'+command+'@maxxxila_gymbot'}},headers),env)).status,200);
  const sent=calls.find(c=>c.method==='sendMessage');assert.ok(sent,command);
  if(command==='help')assert.match(sent.body.text,/один подход, 60 кг, 4 повтора/);
  else assert.ok(!sent.body.text.includes('жим 60 4'));
  if(['history','progress','settings'].includes(command))assert.ok(sent.body.reply_markup.inline_keyboard[0][0].web_app.url.endsWith('?tab='+command));
 }
 calls.length=0;
 await worker.fetch(request('/webhook','POST',{message:{chat:{id:123,type:'private'},from:{language_code:'en'},text:'/workout'}},headers),env);
 assert.match(calls.find(c=>c.method==='sendMessage').body.text,/Choose a program day/);
 calls.length=0;
 await worker.fetch(request('/webhook','POST',{message:{chat:{id:123,type:'group'},text:'/start'}},headers),env);
 assert.equal(calls.length,0);
 await worker.fetch(request('/webhook','POST',{message:{chat:{id:123,type:'private'},text:'/start@another_bot'}},headers),env);
 assert.equal(calls.length,0);
 await worker.fetch(request('/webhook','POST',{callback_query:{id:'callback',data:'help',message:{chat:{id:123,type:'private'}}}},headers),env);
 assert.equal(calls[0].method,'answerCallbackQuery');assert.ok(calls.some(c=>c.method==='sendMessage'));
 assert.equal((await worker.fetch(new Request('https://maxrep.test/webhook',{method:'POST',headers,body:'{'}),env)).status,400);
 console.log('PASS: 7 bot commands, RU/EN, navigation, callback replies, setup registration, webhook authentication, malformed updates and group isolation.');
})().catch(e=>{console.error(e);process.exitCode=1;});
