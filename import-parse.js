'use strict';
// Program import, part 1 (0.10.0): turns a file into training days. Nothing here
// touches the app state or the network, so the rules can be tested on plain text.
// Every format becomes a list of blocks: {line,head} for text, {table} for rows of cells.
const ImportParser=(()=>{
const LIMIT={file:10*1024*1024,unzipped:40*1024*1024,rows:5000,sets:20};
const squash=s=>String(s??'').replace(/[\u00a0\u2000-\u200a\u202f]/g,' ').replace(/[\u200b\ufeff\u00ad]/g,'').replace(/\s+/g,' ').trim();
const low=s=>squash(s).toLowerCase().replace(/ё/g,'е');
const fail=code=>{const e=Error(code);e.code=code;return e;};

// ---- Numbers: "60 × 10", "3x8-12 60 кг", "3 подхода по 10", "60 кг: 12/10/8" -----
const N='\\d+(?:[.,]\\d+)?',X='\\s*[xх×*✕]\\s*',END='(?![a-zа-яё])',KG='\\s*(?:кг|kg|кило)'+END+'\\.?',R='\\d+(?:\\s*[-–—]\\s*\\d+)?',SEC='\\s*(?:секунд[аы]?|сек|sec(?:onds?)?|с|s)'+END+'\\.?',MIN='\\s*(?:минут[аы]?|мин|min(?:utes?)?)'+END+'\\.?';
const SETS='\\s*(?:подход[а-я]*|подх|сет[а-я]*|sets?)'+END+'\\.?',REPS='\\s*(?:повтор[а-я]*|повт?|раза?|reps?)'+END+'\\.?',MAXREPS='(?:макс(?:имум)?|max|amrap|до\\s+отказа|отказ)'+END;
const TOKENS=new RegExp([
 '(?<ta>'+N+')(?<tk>'+KG+')?'+X+'(?<tb>'+R+')'+X+'(?<tc>'+N+')(?<tu>'+KG+')?',
 '(?<sn>\\d+)'+SETS+'\\s*(?:по|x|х|×|of|:|,|-|–)?\\s*(?<sr>'+R+'|'+MAXREPS+')(?!\\d|[.,]\\d|'+KG+'|'+X+')(?:(?<ss>'+SEC+')|(?<sm>'+MIN+')|'+REPS+')?',
 '(?<pa>'+N+')(?<pk>'+KG+')?'+X+'(?:(?<pr>'+R+')(?:(?<pw>'+KG+')|(?<ps>'+SEC+')|(?<pm>'+MIN+')|'+REPS+')?|(?<px>'+MAXREPS+'))',
 '(?<w>'+N+')'+KG+'(?:\\s*(?:по|на|for)\\s*(?<wr>'+R+')(?!'+X+')(?:'+REPS+')?)?',
 '@\\s*(?<at>'+N+')',
 '(?<so>\\d+)'+SETS,
 '(?<ro>'+R+')'+REPS,
 '(?<to>\\d+)(?:(?<tos>'+SEC+')|(?<tom>'+MIN+'))',
 '(?<b>'+N+')(?![\\d°%]|\\s*(?:град|deg))'
].join('|'),'giu');
const REST=new RegExp('(?:отдых[а-я]*|отд\\.?|пауза|rest)\\s*[:=–—-]?\\s*(?:(\\d+):(\\d\\d)|('+N+')(?:\\s*[-–—]\\s*\\d+)?(?:('+MIN+'|\\s*(?:м|m|\')'+END+')|'+SEC+')?)|('+N+')(?:('+MIN+')|'+SEC+')\\s*(?:отдых[а-я]*|пауза|rest)','iu');
const NOISE=/(?:rpe|рпе|rir)\s*[:=]?\s*\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+)?|\d+(?:\s*[-–]\s*\d+)?\s*%(?:\s*(?:от|of)?\s*(?:1?\s*(?:пм|rm)))?|(?:темп|tempo)\s*[:=]?\s*[\dxх]+(?:[-–/][\dxх]+)*/giu;
const value=s=>Number(String(s).replace(',','.'));
const lowReps=s=>/^\d/.test(s||'')?parseInt(s,10):10;
// "62,5" is a weight, "12,10,8" is a list: only quarter fractions count as decimals.
const decimals=s=>s.replace(/(^|[^\d,.])(\d+),(5|25|75|50|0)(?=$|[^\d,.])/g,'$1$2.$3').replace(/(\d)\s*\/\s*(?=\d)/g,'$1, ');
function takeRest(text){
 const m=text.match(REST);if(!m)return {text,rest:null};
 const n=m[3]!==undefined?value(m[3]):m[5]!==undefined?value(m[5]):0;
 const rest=m[1]!==undefined?Number(m[1])*60+Number(m[2]):Math.round(m[4]||m[6]||(m[3]!==undefined&&n<=10&&!new RegExp(SEC,'iu').test(m[0].replace(/^\D+/,'')))?n*60:n);
 return {text:text.replace(m[0],' '),rest:rest<=1800?rest:null};
}
// Returns {before,after,sets:[{w,r}],rest,timed,unsure} or null when a line has no numbers to use.
function readSets(source,mode='auto'){
 const cut=takeRest(squash(source)),text=decimals(cut.text.replace(NOISE,' '));
 let list=[...text.matchAll(TOKENS)].map(m=>({g:m.groups,i:m.index,end:m.index+m[0].length}));
 // "40, 50, 60 кг" is one weight per set.
 for(let k=0;k<list.length;k++)if(list[k].g.w!==undefined){const steps=[];while(k&&list[k-1].g.b!==undefined&&/^\s*,\s*$/.test(text.slice(list[k-1].end,list[k].i))){steps.unshift(value(list[k-1].g.b));list[k].i=list[k-1].i;list.splice(--k,1);}if(steps.length)list[k].steps=[...steps,value(list[k].g.w)];}
 // Bare numbers belong to the name ("Жим 45") unless they touch other values.
 const first=list.findIndex(t=>t.g.b===undefined);
 if(first<0){
  const m=text.match(/^(.*\D)?\b(\d+(?:\.\d+)?)[ ,;]+(\d+)\s*$/);
  if(!m||!Number(m[3])||/\d\s*,\s*$/.test(m[1]||''))return cut.rest!==null?{before:squash(cut.text),after:'',sets:[],rest:cut.rest,timed:false,unsure:false}:null;
  return {before:squash(m[1]||''),after:'',sets:[{w:value(m[2]),r:Number(m[3])}],rest:cut.rest,timed:false,unsure:false};
 }
 list=list.slice(first&&text.slice(list[first-1].end,list[first].i).trim()===''&&list[first].g.pa!==undefined?first-1:first);
 const pairs=list.filter(t=>t.g.pa!==undefined),loose=list.filter(t=>t.g.w!==undefined&&!t.g.wr||t.g.at!==undefined);
 const sets=[];let weight=null,count=null,secs=false,unsure=false,last=null;
 const add=(n,w,r)=>{for(let k=0;k<Math.min(n,LIMIT.sets);k++)sets.push({w,r});};
 const waiting=()=>sets.filter(s=>s.w===null);
 for(const [k,{g,steps}] of list.entries()){
  if(g.ta!==undefined){
   const a=value(g.ta),b=lowReps(g.tb),c=value(g.tc);
   // 60×10×3 is weight, reps, sets; 3×10×60 is sets, reps, weight.
   if(!g.tk&&(g.tu||a<=10&&c>a&&c>=10||!Number.isInteger(c)))add(a,c,b);else add(c,a,b);
   last='set';
  }else if(g.sn!==undefined){
   const n=Number(g.sn),scale=g.sm?60:1;secs=secs||Boolean(g.ss||g.sm);
   add(n,weight,lowReps(g.sr)*scale);last=n>1?'list':'count';if(last==='list')count={n,from:sets.length-Math.min(n,LIMIT.sets),k:1};
  }else if(g.pa!==undefined){
   const a=value(g.pa),r=lowReps(g.pr)*(g.pm?60:1);
   if(g.pw){weight=value(g.pr);for(const s of waiting())s.w=weight;last='weight';continue;}
   secs=secs||Boolean(g.ps||g.pm);
   const lead=k===1&&list[0].g.b!==undefined;if(lead)weight=value(list[0].g.b);
   const whole=Number.isInteger(a)&&a>0&&!g.pk;
   // Only a dated MAXREP log writes a loaded plank as "10 × 45 s"; elsewhere it is sets × seconds.
   const hold=(g.ps||g.pm)&&whole&&a<=10&&mode!=='log';
   const asWeight=!whole||!(loose.length||lead||hold)&&(pairs.length>1?mode!=='sets':mode==='weight'||mode==='log'||mode==='auto'&&a>10);
   if(asWeight){add(1,a,r);if(mode==='weight'&&pairs.length===1&&whole&&a<=10)unsure=true;last='pair';}
   else{if(!hold&&!loose.length&&!lead&&pairs.length===1&&a<=10)unsure=true;add(a,weight,r);last='count';}
  }else if(g.w!==undefined||g.at!==undefined){
   if(steps){const open=waiting();if(open.length)open.forEach((s,i)=>{s.w=steps[Math.min(i,steps.length-1)];});else if(!sets.length)for(const w of steps)add(1,w,10);weight=steps.at(-1);last='steps';continue;}
   const w=value(g.w??g.at);
   if(g.wr!==undefined){add(1,w,lowReps(g.wr));weight=w;last='pair';continue;}
   const open=waiting();if(open.length)for(const s of open)s.w=w;
   weight=w;last='weight';
  }else if(g.so!==undefined){
   const n=Number(g.so);if(sets.length===1&&!count)add(n-1,sets[0].w,sets[0].r);else if(!sets.length)count={n,from:0,k:0};last='sets';
  }else if(g.ro!==undefined){
   const n=count&&!sets.length?count.n:1;if(!sets.length||last==='weight'||last==='sets')add(n,weight,lowReps(g.ro));last='reps';
  }else if(g.to!==undefined){
   const n=count&&!sets.length?count.n:1;if(!sets.length||last==='weight'||last==='sets'){secs=true;add(n,weight,Number(g.to)*(g.tom?60:1));}last='reps';
  }else if(g.b!==undefined){
   const v=value(g.b);
   if(last==='pair'&&Number.isInteger(v)&&v>0)add(1,sets.at(-1).w,v); // 60×12, 10, 8
   else if(last==='list'&&count.k<count.n&&Number.isInteger(v)&&v>0){sets[count.from+count.k++].r=v;} // 3 подхода: 12, 10, 8
   else if(last==='weight'&&Number.isInteger(v)&&v>0){add(1,weight,v);} // 60 кг: 12, 10, 8
   else if(last==='count'&&waiting().length){for(const s of waiting())s.w=v;weight=v;} // 3×10 60
  }
 }
 if(!sets.length&&count)add(count.n,weight,10);
 if(!sets.length&&weight!==null)add(3,weight,10);
 if(!sets.length)return null;
 return {before:squash(text.slice(0,list[0].i)),after:squash(text.slice(list.at(-1).end)),sets:sets.slice(0,LIMIT.sets).map(s=>({w:s.w??0,r:s.r||10})),rest:cut.rest,timed:secs,unsure};
}

// ---- Lines and headings ------------------------------------------------------
const WEEK=['понедельник|пон|пн|monday|mon','вторник|вт|tuesday|tue','сред[аы]|ср|wednesday|wed','четверг|чт|thursday|thu','пятниц[аы]|пт|friday|fri','суббот[аы]|сб|saturday|sat','воскресенье|вс|sunday|sun'];
const WEEKRE=WEEK.map(w=>new RegExp('^(?:'+w+')\\.?(?![a-zа-яё\\d])','iu'));
const DAYNO=/^(?:день|day|тренировка|workout|занятие|session)\s*(?:№|#|n)?\s*(\d{1,2}|[a-fа-е])(?![a-zа-яё\d])/iu;
const WEEKNO=/^(?:(?:неделя|week)\s*(?:№|#)?\s*(\d{1,2})|(\d{1,2})\s*(?:-?я)?\s*(?:неделя|week))(?![a-zа-яё\d])/iu;
const DATE=/^(?:(\d{4})-(\d\d)-(\d\d)|(\d\d?)\.(\d\d?)\.(\d{4}))(?!\d)/;
const RESTDAY=/^(?:отдых|выходной|rest(?: day)?|day off|recovery|восстановление)$/iu;
const strip=s=>squash(squash(s).replace(/^[\s\-–—:.,|/·•()]+|[\s\-–—:.,|/·•(]+$/g,''));
const unmark=s=>squash(s).replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/(\*\*|__|~~|`)/g,'').replace(/(^|\s)[*_](\S[^*_]*)[*_](?=\s|$|[.,:;])/g,'$1$2').replace(/\\([*_#|.\-])/g,'$1');
const BULLET=/^(?:[-•–—▪◦●■+]|\*(?!\*)|\d{1,2}[.)](?!\d)|\[[ xх]\])\s+/iu;
// Splits "Среда, день 2 — Ноги" into its parts. Returns null when a line names no day.
function dayLabel(source){
 let text=strip(source),weekday=null,no=null,date=null,week=null,found=false;
 for(let guard=0;guard<4;guard++){
  let m=text.match(DATE);
  if(m&&!date){const d=m[1]?m[1]+'-'+m[2]+'-'+m[3]:m[6]+'-'+m[5].padStart(2,'0')+'-'+m[4].padStart(2,'0'),t=new Date(d+'T12:00:00Z');if(!Number.isNaN(t.getTime())){date=d;weekday=(t.getUTCDay()+6)%7;text=strip(text.slice(m[0].length).replace(/^[T\s,]*\d{1,2}:\d\d(?::\d\d)?(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)?/,''));found=true;continue;}}
  const w=WEEKRE.findIndex(re=>re.test(text));
  if(w>=0){weekday=w;text=strip(text.replace(WEEKRE[w],''));found=true;continue;}
  if((m=text.match(WEEKNO))&&!week){week=Number(m[1]||m[2]);text=strip(text.slice(m[0].length));found=true;continue;}
  if((m=text.match(DAYNO))&&!no){no=m[1].toLowerCase();text=strip(text.slice(m[0].length));found=true;continue;}
  break;
 }
 const tail=text.match(/\(([^)]*)\)$/),inside=tail&&WEEKRE.findIndex(re=>re.test(tail[1].trim()));
 if(tail&&inside>=0&&weekday===null){weekday=inside;text=strip(text.slice(0,tail.index));found=true;}
 return found?{weekday,no,date,week,title:text.replace(/^\((.*)\)$/,'$1')}:null;
}

// ---- Tables ------------------------------------------------------------------
const COLUMNS=[
 ['setlist',/^(?:подход|сет|set)\s*№?\s*\d+$/],
 ['setno',/^(?:(?:№|номер)\s*(?:подхода|сета)|подход|сет|set|set\s*(?:#|no\.?|number|order|index)|set_index)$/],
 ['rest',/отдых|rest|пауза/],
 ['name',/упражнен|exercise|movement/],
 ['sets',/подход|сет(?:ы|ов)|sets/],
 ['reps',/повтор|повт|reps|^раз/],
 ['weight',/^вес|рабочий вес|weight|нагрузка|load|^кг$|^kg$/],
 ['secs',/^(?:секунд|сек|seconds|время|time|duration_seconds)/],
 ['title',/группа|мышц|muscle|group|workout name|^title$|тренировка|split|сплит/],
 ['day',/^день|^day|дата|^date|start_time|день недели|weekday/],
 ['name',/^название$|^name$/]
];
function header(row){
 const map={},lists=[];row.forEach((cell,i)=>{const text=low(cell);if(!text||text.length>40)return;const kind=COLUMNS.find(([,re])=>re.test(text))?.[0];if(kind==='setlist')lists.push(i);else if(kind&&map[kind]===undefined)map[kind]=i;});
 if(lists.length)map.lists=lists;
 return map.name!==undefined&&['sets','reps','weight','setno','lists','secs'].some(k=>map[k]!==undefined)?map:null;
}
const numbers=s=>(decimals(String(s??'')).match(/\d+(?:\.\d+)?/g)||[]).map(Number);
function excelDate(v){return /^\d{5}(?:\.\d+)?$/.test(v)&&Number(v)>36000&&Number(v)<73000?new Date(Math.round((Number(v)-25569)*86400000)).toISOString().slice(0,10):v;}
function rowSets(row,map,mode){
 const at=k=>map[k]===undefined?'':squash(row[map[k]]);
 let rest=at('rest')?takeRest('отдых '+at('rest')).rest:null;
 if(map.lists){
  const read=map.lists.map(i=>squash(row[i])).filter(Boolean).flatMap(c=>readSets(c,'weight')?.sets||(numbers(c).length===1?[{w:0,r:numbers(c)[0]}]:[]));
  const w=numbers(at('weight'))[0];return {sets:read.map(s=>({w:s.w||w||0,r:s.r})),rest,timed:false,unsure:false};
 }
 const joined=[at('sets'),at('reps')].find(c=>new RegExp('\\d'+X+'\\d','iu').test(c));
 if(joined){const p=readSets(joined+(at('weight')&&numbers(at('weight')).length?' '+numbers(at('weight'))[0]+' кг':''),'sets')||readSets(joined,mode);if(p)return {...p,rest:rest??p.rest};}
 const reps=at('reps')||at('secs'),timed=!at('reps')&&Boolean(at('secs'))||new RegExp('\\d'+SEC,'iu').test(reps);
 const ranged=/^\s*\d+\s*[-–—]\s*\d+/.test(reps),rl=ranged?[parseInt(reps,10)]:numbers(reps),wl=/^\s*\d+\s*[-–—]\s*\d+/.test(at('weight'))?[parseInt(at('weight'),10)]:numbers(at('weight'));
 if(!rl.length&&!wl.length&&!numbers(at('sets')).length)return null;
 const n=map.setno!==undefined&&map.sets===undefined?1:Math.max(numbers(at('sets'))[0]||0,rl.length,wl.length)||3;
 return {sets:Array.from({length:Math.min(LIMIT.sets,Math.max(1,Math.round(n)))},(_,i)=>({w:wl[i]??wl.at(-1)??0,r:Math.round(rl[i]??rl.at(-1)??10)||10})),rest,timed,unsure:false};
}

// ---- Days from blocks --------------------------------------------------------
function parseBlocks(blocks,{mode='auto'}={}){
 const days=[],skipped=[],notes=new Set();let current=null,name='',seen=0,pendingName='',fresh=true;
 const open=(label,title)=>{current={title:strip(title||''),weekday:label?.weekday??null,no:label?.no??null,date:label?.date??null,week:label?.week??null,items:[]};days.push(current);pendingName='';return current;};
 let week=null;
 const heading=text=>{
  const label=dayLabel(text);
  if(label?.week&&label.weekday===null&&!label.no&&!label.date){week=label.week;pendingName='';current=null;return;}
  const day=open(label,label?label.title:text);day.week=label?.week??week;
 };
 const put=(raw,spec,guess=false)=>{
  let title=strip(unmark(raw)).replace(BULLET,'');if(!title||title.length>160||!/[a-zа-яё]/iu.test(title))return false;
  if(!current)open(null,'');
  if(spec.timed&&!/планка|plank|секунд|seconds/iu.test(title))title+=' (секунды)';
  const twin=current.items.at(-1);
  if(twin&&low(twin.name)===low(title)){twin.sets.push(...spec.sets);twin.rest??=spec.rest;}
  else current.items.push({name:title,sets:spec.sets,rest:spec.rest,guess,unsure:spec.unsure});
  if(spec.unsure)notes.add('unsure');seen++;return true;
 };
 const lines=blocks.filter(b=>!b.table).map(b=>unmark(b.line));
 // MAXREP's own Markdown is always weight × reps, also for a single light set.
 const dated=blocks.filter(b=>b.head).filter(b=>DATE.test(strip(unmark(b.line)))).length;
 const chains=lines.filter(l=>(l.match(new RegExp('\\d'+X+'\\d','giu'))||[]).length>1&&!new RegExp('\\d'+KG,'iu').test(l)).length;
 const lineMode=mode!=='auto'?mode:dated?'log':chains?'weight':'auto';
 const exerciseLine=(text,bullet)=>{
  const spec=readSets(text,lineMode);if(!spec)return null;
  const colon=text.match(/^([^:]*[a-zа-яё][^:]*):\s*(.*\d.*)$/iu);
  if(colon&&!readSets(colon[1],lineMode)?.sets.length){const inner=readSets(colon[2],lineMode);if(inner?.sets.length&&!strip(inner.before).match(/[a-zа-яё]{3}/iu))return {name:colon[1],spec:inner};}
  const bare=strip(spec.before);
  if(!/[a-zа-яё]/iu.test(bare)&&/[a-zа-яё]{3}/iu.test(spec.after))return {name:spec.after,spec};
  return {name:/[a-zа-яё]/iu.test(bare)?bare:'',spec,bullet};
 };
 const isDay=text=>{const l=dayLabel(text);return Boolean(l)&&(l.weekday!==null||l.no!==null||l.date!==null||l.week!==null);};
 const textLine=(block,next,blank)=>{
  const raw=squash(block.line);if(!raw||/^[-=_*]{3,}$/.test(raw))return;
  const bullet=BULLET.test(raw),text=unmark(raw.replace(BULLET,'')),label=dayLabel(text);
  if(block.head||label){
   // "Пн: жим 3×10, присед 5×5" keeps the whole workout on the heading line.
   const parts=label&&!block.head?label.title.split(/[;,]\s+(?=[a-zа-яё])/iu).map(p=>[p,exerciseLine(p)]):[];
   if(parts.some(([,x])=>x?.name&&x.spec.sets.length)){open(label,'').week=label.week??week;for(const [p,x] of parts)if(!x||!put(x.name,x.spec))skipped.push(p);return;}
   heading(text);return;
  }
  const found=exerciseLine(text,bullet);
  if(found&&!found.spec.sets.length){ // "Отдых 90 сек" on its own line
   const item=current?.items.at(-1);if(!found.name&&item){item.rest??=found.spec.rest;return;}
   if(found.name&&bullet&&put(found.name,{sets:[{w:0,r:10},{w:0,r:10},{w:0,r:10}],rest:found.spec.rest},true))return;
  }
  if(found?.spec.sets.length){
   if(found.name){pendingName='';if(put(found.name,found.spec))return;}
   else if(pendingName){const n=pendingName;if(put(n,found.spec)){pendingName=n;return;}}
   else if(current?.items.length){const item=current.items.at(-1);if(item.guess){item.sets=[];item.guess=false;}item.sets.push(...found.spec.sets);item.rest??=found.spec.rest;return;}
   skipped.push(raw);return;
  }
  if(bullet&&text.length<=80&&!/[.!?]$/.test(text)){put(text,{sets:[{w:0,r:10},{w:0,r:10},{w:0,r:10}],rest:null},true);return;}
  const ahead=next&&!next.table?squash(next.line):'',aheadText=unmark(ahead.replace(BULLET,'')),aheadSpec=ahead&&!next.head&&!isDay(aheadText)?exerciseLine(aheadText):null;
  if(aheadSpec?.spec.sets.length&&!aheadSpec.name&&text.length<=120){pendingName=text;return;}
  const starts=Boolean(next?.table||aheadSpec?.name||BULLET.test(ahead));
  if(text.length<=80&&starts&&(!current||blank||/:$/.test(text)||current.items.length===0&&!current.title)){
   if(current&&!current.items.length&&!current.title)current.title=strip(text);else heading(text);return;
  }
  if(!current&&!name&&text.length<=80){name=strip(text);return;}
  if(current&&!current.items.length&&!current.title&&text.length<=80){current.title=strip(text);return;}
  skipped.push(raw);
 };
 const tableRows=rows=>{
  rows=rows.map(r=>r.map(c=>String(c??'').trim())).filter(r=>r.some(Boolean));if(!rows.length)return;
  // A week laid out in columns: every column is a day.
  const top=rows[0].map(c=>dayLabel(c)),columns=top.filter(Boolean).length;
  if(columns>1&&columns>=rows[0].filter(Boolean).length-1&&!header(rows[0])){
   rows[0].forEach((title,c)=>{if(!top[c])return;const list=rows.slice(1).flatMap(r=>String(r[c]??'').split(/\n|;/)).map(squash).filter(Boolean);heading(title);list.forEach((line,i)=>textLine({line},list[i+1]&&{line:list[i+1]},false));});
   return;
  }
  let map=null,carry='',carryDay='',carryTitle='';
  for(const [i,row] of rows.entries()){
   const found=header(row);if(found){map=found;carry='';continue;}
   const cells=row.map(squash),filled=cells.filter(Boolean);
   if(filled.length===1){const only=filled[0],spec=exerciseLine(unmark(only));if(spec?.name&&spec.spec.sets.length&&!isDay(only)){put(spec.name,spec.spec);continue;}if(map&&cells[map.name]&&!isDay(only)&&rows[i+1]&&!squash(rows[i+1][map.name])){carry=only;continue;}heading(unmark(only));carry='';carryDay='';carryTitle='';continue;}
   if(!map){
    const label=filled[0]&&isDay(filled[0]);
    if(label&&filled.slice(1).every(c=>!/\d/.test(c))){heading(filled.join(' — '));continue;}
    const own=label?filled.slice(1):filled;if(label&&filled[0]!==carryDay){carryDay=filled[0];heading(filled[0]);}
    const values=own.slice(1);
    const plain=values.length>1&&values.length<=4&&values.slice(0,3).every(v=>/^\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+)?$/.test(v));
    // Without a header the usual order is sets, reps, weight, rest.
    const line=plain?own[0]+': '+values[0]+'×'+values[1]+(values[2]?' '+values[2]+' кг':'')+(values[3]?' отдых '+values[3]:''):own.join(' ');
    const spec=exerciseLine(unmark(line));if(!spec?.name||!put(spec.name,spec.spec))skipped.push(filled.join(' | '));
    continue;
   }
   const dayCell=map.day===undefined?'':excelDate(cells[map.day]),title=map.title===undefined?'':cells[map.title];
   if(dayCell&&dayCell!==carryDay||title&&title!==carryTitle){
    // Muscle groups inside one day must not split it; a workout name without a day does.
    const sameDay=map.day!==undefined&&(!dayCell||dayCell===carryDay)&&current;
    if(!sameDay){const label=dayLabel(dayCell||title),extra=dayCell?title:'';const d=open(label,label?label.title||extra:dayCell||title);d.week=label?.week??week;if(label?.title&&extra&&low(label.title)!==low(extra))d.title=label.title;}
    carryDay=dayCell||carryDay;carryTitle=title||carryTitle;carry='';
   }
   const own=cells[map.name];if(own)carry=own;if(!carry)continue;
   const spec=rowSets(row,map,lineMode);
   if(!spec){const inline=own&&exerciseLine(unmark(own));if(inline?.name&&inline.spec.sets.length)put(inline.name,inline.spec);else if(own)put(own,{sets:[{w:0,r:10},{w:0,r:10},{w:0,r:10}],rest:null},true);continue;}
   if(!put(carry,spec))skipped.push(filled.join(' | '));
  }
 };
 let blank=true;
 for(let i=0;i<blocks.length;i++){
  const b=blocks[i];if(b.table){tableRows(b.table);blank=true;continue;}
  if(!squash(b.line)){blank=true;continue;}
  let k=i+1;while(k<blocks.length&&!blocks[k].table&&!squash(blocks[k].line))k++;
  if(b.head&&!dayLabel(unmark(b.line))&&(blocks[k]?.head||!blocks[k])){if(!name)name=strip(unmark(b.line));current=null;}
  else textLine(b,blocks[k],blank);
  blank=false;
 }
 return finish(days,{name,skipped,notes});
}
function finish(found,{name='',skipped=[],notes=new Set()}={}){
 let days=found.filter(d=>d.items.length&&!RESTDAY.test(d.title));
 // A workout log lists the same day many times: keep the latest workout of each kind.
 if(days.length&&days.every(d=>d.date)){
  const latest=new Map();for(const d of days){const key=d.title?low(d.title):'day'+d.weekday,old=latest.get(key);if(!old||d.date>=old.date)latest.set(key,d);}
  if(latest.size<days.length)notes.add('latest');days=[...latest.values()].sort((a,b)=>a.weekday-b.weekday||a.date.localeCompare(b.date));
 }else{
  // Several weeks: the program template holds one, so take the first.
  const weeks=new Set(days.map(d=>d.week).filter(Boolean));
  if(weeks.size>1){const first=days.find(d=>d.week).week;days=days.filter(d=>!d.week||d.week===first);notes.add('weeks');}
 }
 days.forEach((d,i)=>{
  if(!d.title)d.title='Тренировка '+(i+1);d.title=d.title.slice(0,200);
  const merged=[];for(const e of d.items){const twin=merged.find(x=>low(x.name)===low(e.name));if(twin)twin.sets.push(...e.sets);else merged.push(e);}
  d.items=merged.slice(0,100).map(e=>({...e,sets:e.sets.slice(0,LIMIT.sets).map(s=>({w:Math.min(2000,Math.max(0,s.w)),r:Math.min(1000,Math.max(1,Math.round(s.r)))}))}));
 });
 return {name:name.slice(0,80),days:days.map(({title,weekday,items})=>({title,weekday,items})),skipped:skipped.slice(0,50),notes:[...notes]};
}

// ---- Formats -----------------------------------------------------------------
function decodeText(bytes){
 if(bytes[0]===0xff&&bytes[1]===0xfe)return new TextDecoder('utf-16le').decode(bytes);
 if(bytes[0]===0xfe&&bytes[1]===0xff)return new TextDecoder('utf-16be').decode(bytes);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return new TextDecoder('windows-1251').decode(bytes);} // Excel's Russian CSV
}
function textBlocks(text){
 const out=[];let table=null;
 for(const line of text.replace(/\r\n?/g,'\n').split('\n').slice(0,LIMIT.rows)){
  if(/^\s*\|.*\|\s*$/.test(line)){const cells=line.trim().slice(1,-1).split('|').map(c=>unmark(c));if(cells.every(c=>/^:?-{2,}:?$/.test(c)))continue;if(!table){table=[];out.push({table});}table.push(cells);continue;}
  table=null;const head=line.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*$/),bold=line.match(/^\s*(?:\*\*|__)([^*_]+)(?:\*\*|__):?\s*$/);
  if(/^\s*(?:```|<!--)/.test(line))continue;
  out.push(head?{line:head[1],head:true}:{line:bold?bold[1]:line.replace(/^\s*>\s?/,'')});
 }
 return out;
}
function csvRows(text){
 const first=text.split(/\r?\n/).filter(l=>l.trim()).slice(0,10).join('\n'),count=c=>first.split(c).length;
 const sep=[';','\t',',','|'].reduce((a,b)=>count(b)>count(a)?b:a),rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=c;}
  else if(c==='"'&&!cell.trim()){quoted=true;cell='';}
  else if(c===sep){row.push(cell);cell='';}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';if(rows.length>=LIMIT.rows)break;}
  else cell+=c;
 }
 if(cell||row.length){row.push(cell);rows.push(row);}
 return rows;
}
// Reads single entries of a ZIP container (xlsx, docx) with the browser's own inflate.
function openZip(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),entries=new Map();let end=-1,budget=LIMIT.unzipped;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50){end=i;break;}
 if(end<0)throw fail('broken');
 let p=view.getUint32(end+16,true);const total=view.getUint16(end+10,true);
 for(let i=0;i<total&&p+46<=bytes.length&&view.getUint32(p,true)===0x02014b50;i++){
  const n=view.getUint16(p+28,true),name=new TextDecoder().decode(bytes.subarray(p+46,p+46+n));
  entries.set(name,{method:view.getUint16(p+10,true),size:view.getUint32(p+20,true),at:view.getUint32(p+42,true),locked:Boolean(view.getUint16(p+8,true)&1)});
  p+=46+n+view.getUint16(p+30,true)+view.getUint16(p+32,true);
 }
 async function read(name){
  const e=entries.get(name);if(!e)return null;if(e.locked)throw fail('locked');
  const start=e.at+30+view.getUint16(e.at+26,true)+view.getUint16(e.at+28,true),raw=bytes.subarray(start,start+e.size);
  if(e.method===0)return new TextDecoder().decode(raw);
  if(e.method!==8)throw fail('broken');if(typeof DecompressionStream!=='function')throw fail('old_browser');
  const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),parts=[];
  for(;;){const {done,value:chunk}=await reader.read();if(done)break;budget-=chunk.length;if(budget<0){reader.cancel();throw fail('size');}parts.push(chunk);}
  return new TextDecoder().decode(await new Blob(parts).arrayBuffer());
 }
 return {names:[...entries.keys()],read};
}
const xml=text=>{const d=new DOMParser().parseFromString(text,'application/xml');if(d.getElementsByTagName('parsererror').length)throw fail('broken');return d;};
const tags=(node,name)=>[...node.getElementsByTagNameNS('*',name)];
async function xlsxBlocks(zip){
 const book=xml(await zip.read('xl/workbook.xml')),rels=xml(await zip.read('xl/_rels/workbook.xml.rels')||'<a/>'),shared=await zip.read('xl/sharedStrings.xml');
 const plain=node=>tags(node,'t').filter(t=>t.parentNode.localName!=='rPh').map(t=>t.textContent).join('');
 const strings=shared?tags(xml(shared),'si').map(plain):[],targets=new Map(tags(rels,'Relationship').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
 const sheets=tags(book,'sheet').filter(s=>!/hidden/i.test(s.getAttribute('state')||'')),blocks=[];
 for(const sheet of sheets.slice(0,30)){
  const id=[...sheet.attributes].find(a=>a.localName==='id'&&a.prefix)?.value,target=targets.get(id)||'';
  const source=await zip.read(target.startsWith('/')?target.slice(1):'xl/'+target);if(!source)continue;
  const rows=[];
  for(const row of tags(xml(source),'row').slice(0,LIMIT.rows)){
   const cells=[];
   for(const c of tags(row,'c')){
    const ref=(c.getAttribute('r')||'').match(/^[A-Z]+/)?.[0],col=ref?[...ref].reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1:cells.length;if(col>200)continue;
    const type=c.getAttribute('t'),v=tags(c,'v')[0]?.textContent??'';
    cells[col]=type==='s'?strings[Number(v)]??'':type==='inlineStr'?plain(c):type==='e'?'':type==='str'?v:/^\d+\.\d{6,}$/.test(v)?String(Math.round(Number(v)*100)/100):v;
   }
   rows.push(Array.from(cells,c=>c??''));
  }
  if(!rows.some(r=>r.some(Boolean)))continue;
  const title=squash(sheet.getAttribute('name'));
  if(!/^(?:sheet|лист|table|таблица)\s*\d*$/iu.test(title)&&(sheets.length>1||dayLabel(title)))blocks.push({line:title,head:true});
  blocks.push({table:rows});
 }
 return blocks;
}
async function docxBlocks(zip){
 const body=tags(xml(await zip.read('word/document.xml')),'body')[0],blocks=[];if(!body)throw fail('broken');
 const text=p=>{let out='';const walk=n=>{for(const c of n.childNodes){if(c.localName==='t')out+=c.textContent;else if(c.localName==='tab')out+=c.parentNode.localName==='tabs'?'':'\t';else if(c.localName==='br'||c.localName==='cr')out+='\n';else if(!['pPr','rPr','del','instrText','Fallback'].includes(c.localName))walk(c);}};walk(p);return out;};
 const visit=node=>{
  for(const n of node.children){
   if(n.localName==='p'){
    const props=[...n.children].find(c=>c.localName==='pPr'),style=props&&tags(props,'pStyle')[0]?.getAttributeNS(props.namespaceURI,'val')||'',list=props&&tags(props,'numPr').length>0;
    const head=/^(?:heading|заголовок|title|\d$)/i.test(style);
    for(const line of text(n).split('\n'))blocks.push({line:(list&&!head&&line.trim()?'- ':'')+line.replace(/\t+/g,' '),head:head&&Boolean(line.trim())});
   }else if(n.localName==='tbl')blocks.push({table:[...n.children].filter(r=>r.localName==='tr').map(r=>[...r.children].filter(c=>c.localName==='tc').flatMap(c=>{const span=Number(tags(c,'gridSpan')[0]?.getAttributeNS(c.namespaceURI,'val'))||1;return [tags(c,'p').map(text).join('\n'),...Array(Math.min(span,50)-1).fill('')];}))});
   else if(['sdt','sdtContent','ins','customXml','smartTag'].includes(n.localName))visit(n);
  }
 };
 visit(body);return blocks;
}
// Groups positioned text of one PDF page into lines of cells.
function pdfLines(items){
 const lines=[];
 for(const it of items){
  if(!it.str.trim())continue;const [x,y]=[it.transform[4],it.transform[5]],h=Math.hypot(it.transform[2],it.transform[3])||it.height||10;
  let line=lines.find(l=>Math.abs(l.y-y)<Math.min(l.h,h)*0.5);if(!line){line={y,h,parts:[]};lines.push(line);}
  line.parts.push({x,end:x+it.width,text:it.str,h});
 }
 return lines.sort((a,b)=>b.y-a.y).map(l=>{
  const cells=[];for(const p of l.parts.sort((a,b)=>a.x-b.x)){const c=cells.at(-1),gap=c?p.x-c.end:0;if(c&&gap<p.h*0.9){c.text+=(gap>p.h*0.12&&!/\s$/.test(c.text)?' ':'')+p.text;c.end=p.end;}else cells.push({...p});}
  return {y:l.y,h:l.h,cells:cells.map(c=>({x:c.x,end:c.end,text:squash(c.text)})).filter(c=>c.text)};
 }).filter(l=>l.cells.length);
}
function pdfBlocks(pages){
 const blocks=[];let head=null,table=null;
 for(const lines of pages){
  let last=null;
  for(const line of lines){
   const texts=line.cells.map(c=>c.text),map=texts.length>1&&header(texts),week=texts.length>1&&texts.filter(t=>dayLabel(t)).length>1;
   if(last&&last.y-line.y>line.h*2.2)if(!head)blocks.push({line:''});
   last=line;
   if(map||week){head=line.cells;table=[texts];blocks.push({table});continue;}
   if(head&&line.cells.length>1){
    const row=head.map(()=>'');for(const c of line.cells){let best=0;head.forEach((h,i)=>{const d=x=>Math.min(Math.abs(x.x-c.x),Math.abs((x.x+x.end)/2-(c.x+c.end)/2));if(d(h)<d(head[best]))best=i;});row[best]=(row[best]+' '+c.text).trim();}
    table.push(row);continue;
   }
   if(head&&!isHeadingLike(texts[0])&&line.cells[0].x>head[0].x+line.h*2){const col=head.reduce((b,h,i)=>Math.abs(h.x-line.cells[0].x)<Math.abs(head[b].x-line.cells[0].x)?i:b,0);const row=head.map(()=>'');row[col]=texts[0];table.push(row);continue;}
   if(head){table.push([texts[0]]);continue;}
   blocks.push({line:texts.join(' ')});
  }
 }
 return blocks;
}
const isHeadingLike=t=>Boolean(dayLabel(t));
async function pdfPages(bytes,base){
 const lib=await import(new URL('vendor/pdf.min.mjs',base).href);lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.mjs',base).href;
 const task=lib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:false,verbosity:0});let doc;
 try{doc=await task.promise;}catch(e){throw fail(e?.name==='PasswordException'?'locked':'broken');}
 try{const pages=[];for(let i=1;i<=Math.min(doc.numPages,40);i++){const page=await doc.getPage(i);pages.push(pdfLines((await page.getTextContent()).items));}return pages;}finally{task.destroy();}
}
// ---- JSON: MAXREP backups and simple structures from other apps ----------------
const pick=(o,names)=>{for(const k of Object.keys(o))if(names.includes(low(k).replace(/[\s_-]/g,'')))return o[k];};
const KEY={name:['name','exercise','exercisename','title','упражнение','название','имя'],list:['exercises','items','movements','упражнения'],sets:['sets','подходы','сеты','setcount'],reps:['reps','repetitions','повторы','повторения'],weight:['weight','weightkg','w','kg','load','вес','веc'],rest:['rest','restseconds','restsec','отдых'],title:['title','name','label','название','группа'],weekday:['weekday','dayofweek','деньнедели','date','дата','day','день']};
function jsonExercise(x){
 if(typeof x==='string')return {line:x};if(!x||typeof x!=='object')return null;
 if(Array.isArray(x))return typeof x[0]==='string'?{name:x[0],sets:Array.from({length:Math.min(LIMIT.sets,Math.max(1,Number(x[2])||3))},()=>({w:Number(x[1])||0,r:Number(x[3])||10})),rest:Number.isFinite(Number(x[4]))&&x[4]!==undefined?Number(x[4]):null}:null;
 let name=pick(x,KEY.name);if(name&&typeof name==='object')name=pick(name,KEY.name);if(typeof name!=='string')return null;
 const sets=pick(x,KEY.sets),reps=pick(x,KEY.reps),weight=numbers(typeof pick(x,KEY.weight)==='object'?'':pick(x,KEY.weight)),rest=pick(x,KEY.rest),wide=numbers(Array.isArray(reps)?reps.join(' '):/^\s*\d+\s*[-–]/.test(reps??'')?parseInt(reps,10):reps);
 const list=Array.isArray(sets)?sets.map(s=>s&&typeof s==='object'?{w:numbers(pick(s,KEY.weight))[0]||0,r:parseInt(pick(s,[...KEY.reps,'r']),10)||10}:{w:weight[0]||0,r:parseInt(s,10)||10}):Array.from({length:Math.min(LIMIT.sets,Math.max(numbers(sets)[0]||wide.length||3,1))},(_,i)=>({w:weight[i]??weight.at(-1)??0,r:wide[i]??wide.at(-1)??10}));
 return {name,sets:list,rest:rest===undefined||rest===null?null:takeRest('отдых '+rest+(typeof rest==='number'?' сек':'')).rest};
}
function parseJSON(text){
 let root;try{root=JSON.parse(text);}catch{throw fail('broken');}
 const days=[],skipped=[];let name='';
 const add=(title,weekday,list,date=null)=>{
  const label=dayLabel(String(title??''))||null,day={title:strip(label?label.title:title),weekday:Number.isInteger(weekday)?weekday:label?.weekday??null,date:date||label?.date||null,week:label?.week??null,items:[]};
  for(const x of list){const e=jsonExercise(x);if(!e)continue;if(e.line!==undefined){const s=readSets(e.line),c=s&&strip(s.before);if(c)day.items.push({name:c,sets:s.sets.length?s.sets:[{w:0,r:10},{w:0,r:10},{w:0,r:10}],rest:s.rest});else day.items.push({name:strip(e.line),sets:[{w:0,r:10},{w:0,r:10},{w:0,r:10}],rest:null,guess:true});}else if(strip(e.name)&&e.sets.length)day.items.push({...e,name:strip(e.name).slice(0,160)});}
  if(day.items.length)days.push(day);
 };
 const isWeek=p=>Array.isArray(p)&&p.length===7&&p.every(d=>Array.isArray(d)&&typeof d[0]==='string'&&Array.isArray(d[1]));
 const week=isWeek(root)?root:isWeek(root?.plan)?root.plan:null;
 if(week){week.forEach((d,i)=>{const list=d[1].map(e=>e?.[5]?.sets?{name:e[0],sets:e[5].sets.map(([w,r])=>({weight:w,reps:r})),rest:e[4]}:e);if(!RESTDAY.test(d[0]))add(d[0],i,list);});return finish(days,{skipped});}
 if(root&&typeof root.sessions==='object'&&!Array.isArray(root.sessions)&&root.sessions){
  for(const s of Object.values(root.sessions))if(Array.isArray(s?.exercises))add(s.title||'',s.day,s.exercises.map(e=>({name:e?.name,sets:(e?.sets||[]).filter(v=>v?.done).map(v=>({weight:v.w,reps:v.r})),rest:e?.t})).filter(e=>e.name&&e.sets.length),s.date);
  return finish(days,{skipped});
 }
 const visit=(node,label,depth)=>{
  if(!node||typeof node!=='object'||depth>6)return;
  if(Array.isArray(node)){
   if(node.length&&node.every(x=>typeof x==='string'||x&&!Array.isArray(x)&&typeof x==='object'&&typeof pick(x,KEY.name)==='string'&&!Array.isArray(pick(x,KEY.list)))){
    if(node.some(x=>typeof x==='string'?readSets(x):['sets','reps','weight'].some(k=>pick(x,KEY[k])!==undefined))||label){
     // A flat list may carry the day in every row.
     const groups=new Map();for(const x of node){const d=typeof x==='object'?x.day??x['день']??x['День']:undefined,k=d===undefined?label:String(d);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
     for(const [k,list] of groups)add(k??'',null,list);return;
    }
   }
   node.forEach((x,i)=>visit(x,label,depth+1));return;
  }
  const list=pick(node,KEY.list);
  if(Array.isArray(list)){const own=pick(node,KEY.title)??pick(node,KEY.weekday),where=dayLabel(String(pick(node,KEY.weekday)??''));add(typeof own==='string'?own:label??'',where?.weekday??null,list,where?.date);return;}
  const own=pick(node,['name','title','program','название','программа']);if(typeof own==='string'&&!name)name=own;
  for(const [k,v] of Object.entries(node))if(v&&typeof v==='object')visit(v,Array.isArray(v)&&!/^(?:days|workouts|program|routines|дни|тренировки|программа|weeks|недели)$/i.test(k)?k:label,depth+1);
 };
 visit(root,null,0);return finish(days,{name,skipped});
}
// Returns {kind, parse(mode)}: the file is read once, the numbers may be read again
// if the user says that "8 × 12" means weight × reps.
async function readFile(bytes,filename='',base=''){
 if(!bytes.length)throw fail('empty');if(bytes.length>LIMIT.file)throw fail('size');
 const ext=(filename.toLowerCase().match(/\.([a-z0-9]+)$/)||[])[1]||'',start=String.fromCharCode(...bytes.subarray(0,5));let blocks,kind;
 if(start.startsWith('%PDF')){kind='pdf';const pages=await pdfPages(bytes,base);if(!pages.some(p=>p.length))throw fail('scan');blocks=pdfBlocks(pages);}
 else if(start.startsWith('PK')){
  const zip=openZip(bytes);
  if(zip.names.includes('xl/workbook.xml')){kind='xlsx';blocks=await xlsxBlocks(zip);}
  else if(zip.names.includes('word/document.xml')){kind='docx';blocks=await docxBlocks(zip);}
  else throw fail('format');
 }else if(bytes[0]===0xd0&&bytes[1]===0xcf&&bytes[2]===0x11)throw fail('old_office');
 else{
  const head=bytes.subarray(0,4000);if(!(bytes[0]===0xff&&bytes[1]===0xfe)&&!(bytes[0]===0xfe&&bytes[1]===0xff)&&head.includes(0))throw fail('format');
  const text=decodeText(bytes);
  if(ext==='json'||!['md','markdown','txt','csv','tsv'].includes(ext)&&/^\s*[{[]/.test(text)){const result=parseJSON(text);return {kind:'json',parse:()=>result};}
  if(ext==='csv'||ext==='tsv'){kind='csv';blocks=[{table:csvRows(text)}];}
  else{kind=ext==='md'||ext==='markdown'?'md':'txt';blocks=textBlocks(text);}
 }
 return {kind,parse:mode=>parseBlocks(blocks,{mode})};
}
return {readFile,readSets,parseBlocks,textBlocks,csvRows,parseJSON,dayLabel,LIMIT};
})();
