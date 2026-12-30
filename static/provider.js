/* Direct browser client for the authenticated provider web API.
 * No relay, cookies, hard-coded passwords or automatic registration.
 * Remember only a successful device session in this browser until logout or expiry. */
(function(root,factory){const result=factory();if(typeof module==="object"&&module.exports)module.exports=result;else root.AmeelaProvider=result;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const BASE="https://telekabel.like.tv/v2/";
const KEY="ameelaStandaloneAccountV2";
const SESSION_KEY="peTestRememberedSessionV22";
const MAX_DAYS=365;
const isObj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const uniq=a=>Array.from(new Set(a));
const has=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
const error=(msg,status=0,stage="")=>Object.assign(new Error(msg),{httpStatus:status,stage});
function records(raw,keys){if(Array.isArray(raw))return raw;if(isObj(raw))for(const k of keys){if(has(raw,k)){const a=records(raw[k],keys);if(a!==null)return a;}}return null;}
function objectWith(raw,key){if(!isObj(raw))return null;if(has(raw,key))return raw;for(const k of ["data","result","stream","response"]){let v=raw[k];if(Array.isArray(v)&&v.length===1)v=v[0];const r=objectWith(v,key);if(r)return r;}return null;}
function uuid(v){return typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)?v.toLowerCase():null;}
function tokenOK(v){return typeof v==="string"&&v.length>0&&v.length<=4096&&/^[!-~]+$/.test(v)&&!/[&?]/.test(v)&&!v.includes("://");}
function idOf(v){return /^\d{1,12}$/.test(String(v??""))?String(v):null;}
function safeURL(v,relative=false){
 if(typeof v!=="string"||!v.trim()||v.length>8192||/[\u0000-\u0020\\]/.test(v.trim()))return "";
 try{const raw=v.trim();if(relative&&!/^(https?:|\/\/|\/)/i.test(raw)&&!raw.includes("/"))return "";const u=relative?new URL(raw,BASE):new URL(raw);if(!["http:","https:"].includes(u.protocol)||u.username||u.password||!u.hostname)return "";if(u.protocol==="http:"){if(!relative)return "";u.protocol="https:";}return u.href;}catch{return "";}
}
function images(row){
 if(!isObj(row))return [];const out=[];
 function add(v,rank,depth=0){if(depth>5||out.length>=128)return;
  if(typeof v==="string"){const url=safeURL(v,true);if(url)out.push([rank,url]);}
  else if(Array.isArray(v))v.forEach(x=>add(x,rank,depth+1));
  else if(isObj(v)){const kind=String(v.itype||v.type||v.variant||"").toLowerCase();const score=kind.includes("blackback")||kind==="dark"?0:kind.includes("whiteback")||kind==="light"?4:rank;const link=v.src||v.url||v.path;if(link)add(link,score,depth+1);else for(const [k,x] of Object.entries(v))add(x,/blackback|^dark$/i.test(k)?0:/whiteback|^light$/i.test(k)?4:rank,depth+1);}
 }
 for(const k of ["images","image","icon","logo"])add(row[k],k==="icon"||k==="logo"?1:2);
 return uniq(out.sort((a,b)=>a[0]-b[0]).map(x=>x[1])).slice(0,8);
}
function ref(v){let id=null,name=null;if(isObj(v)){id=v.id??v.category_id;name=v.name||v.title;}else if(typeof v==="number"||typeof v==="string"&&/^\d+$/.test(v))id=v;else if(typeof v==="string")name=v;
 id=(typeof id==="string"||typeof id==="number")&&String(id).trim()&&String(id).length<=120?String(id).trim():null;
 name=typeof name==="string"&&name.trim()?name.trim().slice(0,160):null;return id||name?[id,name]:null;}
function refs(row){const out=[];for(const k of ["categories","category","category_ids","categories_ids","category_id"]){let v=row[k];if(isObj(v)&&!["id","name","title","category_id"].some(k=>has(v,k)))v=Object.entries(v).map(([id,x])=>isObj(x)?{...x,id}:{id,name:x});for(const x of Array.isArray(v)?v:[v]){const r=ref(x);if(r&&!out.some(y=>y[0]===r[0]&&y[1]===r[1]))out.push(r);}}return out;}
function channelRows(raw){if(Array.isArray(raw))return raw;if(isObj(raw)){
 for(const k of ["channels","results","result","data","items","response"])if(has(raw,k)){const a=channelRows(raw[k]);if(a!==null)return a;}
 const e=Object.entries(raw);if(e.length&&e.every(([k,v])=>idOf(k)&&isObj(v)&&String(v.id??k)===k))return e.map(([id,v])=>({...v,id}));
}return null;}
const blocked=r=>["available","is_available","isAvailable","accessible","is_accessible","has_access","hasAccess","allowed","can_watch","can_play"].some(k=>r[k]===false)||["locked","is_locked","isLocked","blocked","is_blocked"].some(k=>r[k]===true);
function normalizeChannels(raw){
 const rows=channelRows(raw);if(rows===null)throw error("Непознат формат на каналите.");
 const out=new Map();for(let row of rows){if(!isObj(row)||blocked(row))continue;
  const outer=images(row),rr=refs(row);if(isObj(row.channel)){row=row.channel;if(blocked(row))continue;rr.push(...refs(row));}
  const id=idOf(row.id);if(!id)continue;
  const old=out.get(id),icons=uniq([...images(row),...outer,...(old?.icons||[])]).slice(0,8);
  const number=row.num??row.number;const num=number==null||number===""||!Number.isFinite(Number(number))?null:Math.trunc(Number(number));
  const n=Number(row.archived_days),days=row.archived_days==null||row.archived_days===""||!Number.isFinite(n)?null:Math.max(0,Math.min(MAX_DAYS,Math.trunc(n)));
  out.set(id,{id,name:String(row.name||row.title||"Канал "+id).slice(0,160),num,hd:!!row.hd,icon:icons[0]||"",icons,category:rr.find(r=>r[1])?.[1]||old?.category||"Телевизия",archived_days:days,_refs:[...(old?._refs||[]),...rr]});
 }
 if(!out.size)throw error("Профилът не върна достъпни канали.");
 return [...out.values()].sort((a,b)=>(a.num??Infinity)-(b.num??Infinity)||a.name.localeCompare(b.name,"bg"));
}
function categoryRows(raw){if(Array.isArray(raw))return raw;if(isObj(raw)){for(const k of ["categories","results","result","data","items","response"])if(has(raw,k)){const a=categoryRows(raw[k]);if(a!==null)return a;}const e=Object.entries(raw);if(e.length&&e.every(([,v])=>isObj(v)&&(v.name||v.title)))return e.map(([id,v])=>({...v,id:v.id??id}));}return null;}
function categoryIDs(cat){const ids=[];for(const k of ["channels","channel_ids","channels_ids"]){let v=cat[k];if(isObj(v))v=channelRows(v)||Object.keys(v).filter(idOf);if(!Array.isArray(v))continue;for(const x of v){const id=idOf(isObj(x)?(x.channel?.id??x.channel_id??x.id):x);if(id)ids.push(id);}}return uniq(ids);}
function buildCategories(raw,channels){
 const groups=new Map(),names=new Map(),byID=new Map(channels.map(c=>[c.id,c]));
 function group(id,name){if(!name)return null;const normalized=name.toLocaleLowerCase("bg");const key=id?"id:"+id:names.get(normalized)||"name:"+normalized;
  if(!groups.has(key))groups.set(key,{id:key,name,ids:new Set(),icons:[]});if(!names.has(normalized))names.set(normalized,key);return groups.get(key);
 }
 for(const cat of categoryRows(raw)||[]){if(!isObj(cat))continue;const r=ref(cat),g=r&&group(...r);if(g){for(const id of categoryIDs(cat))if(byID.has(id))g.ids.add(id);g.icons=uniq([...g.icons,...images(cat)]).slice(0,8);}
  for(const row of channelRows(cat.channels)||[]){const c=byID.get(idOf(row?.channel?.id??row?.channel_id??row?.id));if(c){c.icons=uniq([...images(row.channel||row),...c.icons]).slice(0,8);c.icon=c.icons[0]||"";}}
 }
 for(const c of channels){for(const [id,name] of c._refs||[]){const g=id&&groups.get("id:"+id)||group(id,name);if(g)g.ids.add(c.id);}delete c._refs;}
 for(const c of channels){let g=[...groups.values()].find(x=>x.ids.has(c.id));if(!g){g=group(null,c.category||"Телевизия");g.ids.add(c.id);}c.category=g.name;}
 return [...groups.values()].map(g=>({id:g.id,name:g.name,icon:g.icons[0]||"",icons:g.icons,channel_ids:channels.filter(c=>g.ids.has(c.id)).map(c=>c.id)}));
}
function stamp(v){if(v==null||v==="")return null;let n=Number(v);if(!Number.isFinite(n))n=Date.parse(String(v))/1000;if(n>1e12)n/=1000;return Number.isFinite(n)&&n>=0&&n<=4102444800?n:null;}
function durationSeconds(v){
 if(typeof v==="string"&&/^\d{1,2}:\d{2}(?::\d{2})?$/.test(v)){
  const fields=v.split(":").map(Number);return fields.length===3?fields[0]*3600+fields[1]*60+fields[2]:fields[0]*60+fields[1];
 }
 const n=Number(v);return Number.isFinite(n)&&n>0?(n>86400?n/1000:n):0;
}
// A schedule can contain starts only. The next actual listed start supplies a missing end.
// Do not fill an unknown last entry with a guessed duration.
function completeScheduleEnds(rows,additional=[]){
 const starts=[...new Set([...rows,...additional].map(p=>p.start).filter(Number.isFinite))].sort((a,b)=>a-b);
 return rows.map(p=>{
  const next=starts.find(t=>t>p.start),gap=next-p.start;
  if(Number.isFinite(next)&&gap<=86400&&(!Number.isFinite(p.end)||p.end<=p.start||p.end_source==="duration"&&p.end>next))return {...p,end:next,end_source:"next"};
  return p;
 });
}
function normalizeSchedule(raw){const rows=records(raw,["schedule","schedules","result","data","items","response"]);if(rows===null)throw error("Непознат формат на програмата.");
 const normalized=rows.flatMap(r=>{if(!isObj(r))return [];const p=r.program,start=stamp(r.timestamp??r.start??r.start_timestamp??r.start_time);if(start===null)return [];
  let end=stamp(r.end??r.end_timestamp??r.timestamp_end??r.end_time??r.ends_at),source=end!==null&&end>start?"explicit":"missing";
  const duration=durationSeconds(r.duration);
  if(source==="missing"&&duration>0&&duration<=86400){end=start+duration;source="duration";}
  if(source==="missing")end=start;
  const flag=["isCatchupAvailable","is_catchup_available","catchup_available","archive_available"].map(k=>r[k]).find(x=>typeof x==="boolean");
  return [{title:String((isObj(p)?p.name||p.title:p)||r.name||r.title||"Предаване").slice(0,250),start,end,end_source:source,description:String((isObj(p)?p.description||p.shortDescription:"")||r.description||"").slice(0,4000),archive_available:flag??null}];
 }).sort((a,b)=>a.start-b.start);
 return completeScheduleEnds(normalized);
}
function eligible(c,p,now){return p.start<=now&&p.archive_available!==false&&c.archived_days!==0&&(c.archived_days!=null?p.start>=now-c.archived_days*86400:p.archive_available===true&&p.start>=now-MAX_DAYS*86400);}
function dateKey(ts){const d=new Date(ts*1000);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function createClient({fetch:fetcher,storage,crypto:crypt,now=()=>Date.now()/1000}){
 let session=null,epoch=0,connections=0,guideCache=new Map(),refreshLock=null,loginBusy=false;
 const report=new Map();
 function read(){try{const v=JSON.parse(storage.getItem(KEY)||"{}");return {login:typeof v.login==="string"?v.login:"",devices:Array.isArray(v.devices)?v.devices.filter(x=>isObj(x)&&typeof x.login==="string"&&uuid(x.serial)).map(x=>({login:x.login,serial:uuid(x.serial),id:null})):[]};}catch{return {login:"",devices:[]};}}
 function write(v){try{storage.setItem(KEY,JSON.stringify({login:v.login,devices:v.devices.map(d=>({login:d.login,serial:d.serial}))}));const r=read();if(r.login!==v.login||v.devices.some(d=>!r.devices.some(e=>e.login===d.login&&e.serial===d.serial)))throw Error();}catch{throw error("Браузърът не запазва настройките. Не е създадено ново устройство.");}}
 function makeUUID(){try{if(crypt.randomUUID)return crypt.randomUUID();const a=crypt.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const h=Array.from(a,x=>x.toString(16).padStart(2,"0")).join("");return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join("-");}catch{throw error("Отвори приложението през HTTPS за безопасна регистрация на устройство.");}}
 async function request(path,{token,params={},body,signal}={}){
  const u=new URL(path,BASE);if(u.origin!==new URL(BASE).origin||!u.pathname.startsWith("/v2/"))throw error("Невалидна API заявка.");
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));if(token)u.searchParams.set("access_token",token);
  const headers={Accept:"application/json","Accept-Language":"bg-bg"};if(body!==undefined)headers["Content-Type"]="application/json";
  let res,controller,timer;try{if(!signal&&typeof AbortController!=="undefined"){controller=new AbortController();timer=setTimeout(()=>controller.abort(),18000);signal=controller.signal;}
   res=await fetcher(u.href,{method:body===undefined?"GET":"POST",headers,body:body===undefined?undefined:JSON.stringify(body),credentials:"omit",mode:"cors",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal});
   report.set(path.replace(/\d{1,12}(?=\/|$)/g,"{id}"),"HTTP "+res.status);
   if(!res.ok)throw error("tPLAY: "+path.replace(/\d{1,12}(?=\/|$)/g,"{id}")+" · HTTP "+res.status+(res.status===401||res.status===403?" — провери достъпа на профила.":""),res.status,path);
   try{return await res.json();}catch{throw error("tPLAY не върна валиден JSON.",0,path);}
  }catch(e){if(e.stage||e.httpStatus)throw e;report.set(path.replace(/\d{1,12}(?=\/|$)/g,"{id}"),"Недостъпно / CORS");throw error("Връзката с tPLAY е блокирана или недостъпна ("+path.replace(/\d{1,12}(?=\/|$)/g,"{id}")+"). Възможна причина: CORS или мрежова грешка.",0,path);}finally{clearTimeout(timer);}
 }
 function clearRemembered(){
  try{if(storage.removeItem)storage.removeItem(SESSION_KEY);else storage.setItem(SESSION_KEY,"");return !storage.getItem(SESSION_KEY);}catch{return false;}
 }
 function readRemembered(){
  try{const raw=storage.getItem(SESSION_KEY);if(!raw)return null;const v=JSON.parse(raw);
   if(isObj(v)&&tokenOK(v.token)&&(v.expiry===null||Number.isFinite(v.expiry))&&(v.expiry===null||v.expiry>now()))return {token:v.token,expiry:v.expiry};
  }catch{}
  clearRemembered();return null;
 }
 function remember(s){
  try{const value=JSON.stringify({token:s.token,expiry:s.expiry});storage.setItem(SESSION_KEY,value);return storage.getItem(SESSION_KEY)===value;}catch{return false;}
 }
 function logout(){session=null;epoch++;connections++;guideCache.clear();refreshLock=null;return clearRemembered();}
 function active(){if(session&&session.expiry!=null&&session.expiry<=now())logout();return session;}
 function requireSession(){const s=active();if(!s)throw error("Сесията е приключила. Влез отново.",401);return s;}
 async function catalog(token){
  const raw=await request("channels",{token,params:{channels_version:2,includes:"current_schedules"}}),channels=normalizeChannels(raw);
  let cats=null;try{cats=await request("channels/categories",{token,params:{includes:"images.blackback,images.whiteback",channels_order:"num"}});}catch(e){/* Fall back only to categories present in the authorized channel list. */}
  return {channels,categories:buildCategories(cats,channels)};
 }
 async function restore(){
  if(loginBusy||active())return !!active();
  const saved=readRemembered();if(!saved)return false;
  loginBusy=true;const generation=connections;
  try{
   const data=await catalog(saved.token);
   if(generation!==connections)return false;
   if(saved.expiry!==null&&saved.expiry<=now()){clearRemembered();return false;}
   session={...saved,...data};epoch++;return true;
  }catch(e){
   if(generation===connections&&(e.httpStatus===401||e.httpStatus===403)){clearRemembered();throw error("Запомнената сесия вече не е валидна. Влез отново.",e.httpStatus);}
   throw e;
  }finally{loginBusy=false;}
 }
 async function login(name,password,allowRegister=false){
  if(loginBusy)throw error("Входът вече се обработва.");
  loginBusy=true;try{
   name=String(name||"").trim();if(!name||name.length>200||typeof password!=="string"||password.length<1||password.length>200)throw error("Въведи потребителско име и парола.");
   logout();const generation=connections;const config=read();let binding=config.devices.find(x=>x.login===name);write(config);
   const auth=objectWith(await request("auth/login",{body:{login:name,password}}),"access_token"),initial=auth?.access_token;
   password="";if(!tokenOK(initial))throw error("Входът не върна валиден токен.");
   const list=records(await request("users/self/devices",{token:initial}),["devices","results","result","data","items","response"]);
   if(list===null)throw error("Непознат списък с устройства. Не е регистрирано ново устройство.");
   if(!binding){binding={login:name,serial:makeUUID(),id:null};config.devices.push(binding);write(config);}
   const matches=list.filter(x=>isObj(x)&&uuid(x.serial)===binding.serial&&uuid(x.id));
   if(matches.length>1)throw error("Има няколко съвпадащи устройства. Провери профила.");
   let id=matches.length?uuid(matches[0].id):null;
   
   if(!id){if(!allowRegister){const e=error("Този браузър още няма регистрирано устройство. Потвърди, за да се добави едно устройство в профила.");e.registrationRequired=true;throw e;}
    binding.id=null;write(config);
    const registeredRaw=await request("users/self/devices",{token:initial,body:{device_type:"pc",vendor:"PC",model:"Ameela Local TV HTML5",version:"2.0",os_name:typeof navigator!=="undefined"&&/Linux/i.test(navigator.userAgent)?"Linux":"Windows",os_version:"Web",application_type:"web",locale:"bg",serial:binding.serial}});const registered=objectWith(registeredRaw,"id")||objectWith(registeredRaw?.device,"id");
    id=uuid(registered?.id);if(!id||registered.serial!=null&&uuid(registered.serial)!==binding.serial)throw error("Регистрацията не е потвърдена. Провери устройствата в официалния профил.");
   }
   write(config);
   const final=objectWith(await request("auth/device",{body:{device_id:id}}),"access_token");
   if(!tokenOK(final?.access_token)||final.access_token===initial||uuid(final.device?.id)!==id)throw error("Не е получена потвърдена сесия за това устройство.");
   const data=await catalog(final.access_token);if(generation!==connections)throw error("Входът е прекъснат.");
   config.login=name;write(config);
   session={token:final.access_token,expiry:stamp(final.expired),...data};epoch++;
   const remembered=remember(session);return {count:data.channels.length,remembered};
  }finally{loginBusy=false;}
 }
 async function refresh(){const s=requireSession();if(refreshLock)return refreshLock;refreshLock=(async()=>{try{const data=await catalog(s.token);if(active()!==s)throw error("Сесията е променена.",401);Object.assign(s,data);guideCache.clear();return data;}catch(e){if(session===s&&(e.httpStatus===401||e.httpStatus===403))logout();throw e;}})().finally(()=>{refreshLock=null;});return refreshLock;}
 async function readSchedule(s,id,date){
  const key=id+":"+date,cache=guideCache.get(key);
  if(cache&&now()-cache.at<300)return cache.programs;
  const programs=normalizeSchedule(await request("channels/"+id+"/schedule",{token:s.token,params:{channels_id:id,sort:"start",date}}));
  if(active()!==s)throw error("Сесията е променена.",401);
  if(guideCache.size>=256)guideCache.delete(guideCache.keys().next().value);guideCache.set(key,{programs,at:now()});return programs;
 }
 async function guide(id,date){const s=requireSession(),c=s.channels.find(x=>x.id===id);if(!c)throw error("Каналът не е в профила.",403);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw error("Невалидна дата.");
  let programs=await readSchedule(s,id,date);
  // A programme at the end of the provider's daily page may finish after midnight.
  if(programs.some(p=>p.end<=p.start)){
   const d=new Date(date+"T12:00:00");d.setDate(d.getDate()+1);
   if(Number.isFinite(d.getTime()))try{programs=completeScheduleEnds(programs,await readSchedule(s,id,dateKey(d.getTime()/1000)));}catch{}
  }
  if(active()!==s)throw error("Сесията е променена.",401);
  return {date,programs:programs.map(p=>({...p,can_play_archive:eligible(c,p,now())})),demo:false};
 }
 async function stream(id,ts){const s=requireSession(),c=s.channels.find(x=>x.id===id);if(!c)throw error("Каналът не е в профила.",403);
  let programme=null,params={force_https:true,preview:true};if(ts!=null){if(!/^\d{1,10}$/.test(String(ts)))throw error("Невалиден архив.");const t=Number(ts),current=now();if(t>current||t<current-MAX_DAYS*86400)throw error("Архивът е извън допустимия диапазон.",403);
   // The official web player requests arbitrary positions inside an available EPG entry.
   // Authorize the requested second, including programmes spanning midnight.
   const covers=p=>p.start===t||(p.start<t&&p.end>t);
   const today=await guide(id,dateKey(t));let matches=today.programs.filter(covers);
   if(!matches.length){const prior=new Date(t*1000);prior.setDate(prior.getDate()-1);const prev=await guide(id,dateKey(prior.getTime()/1000));matches=prev.programs.filter(covers);}
   if(!matches.length||matches.some(p=>!p.can_play_archive))throw error("Позицията не е потвърдена в достъпния архив.",403);
   programme=matches.sort((a,b)=>b.start-a.start)[0];params={force_https:true,ts:t,type:"hls"};
  }
  if(active()!==s)throw error("Сесията е променена.",401);
  const raw=await request("channels/"+id+"/stream",{token:s.token,params}),o=objectWith(raw,"hls")||objectWith(raw,"url"),url=safeURL(o?.hls||o?.url);
  if(active()!==s)throw error("Сесията е променена.",401);if(!url)throw error("Доставчикът не върна разрешен HTTPS HLS адрес.");const delay=Number(o?.stream_archive_delay??raw?.stream_archive_delay);
  return {url,format:"hls",archive:ts!=null,...(programme?{programme}:{}),...(Number.isFinite(delay)&&delay>=0&&delay<=300?{archiveDelay:delay}:{})};
 }
 async function api(path,body){if(path==="/api/status")return {paired:!!active(),connected:!!active(),epoch,hlsjs:true};
  if(path==="/api/channels"){const s=requireSession();return {channels:s.channels,categories:s.categories,demo:false,epoch};}
  const u=new URL(path,"https://internal.invalid/"),m=u.pathname.match(/^\/api\/(guide|stream)\/(\d{1,12})$/);
  if(!m)throw error("Непозната вътрешна заявка.");return m[1]==="guide"?guide(m[2],u.searchParams.get("date")||""):stream(m[2],u.searchParams.get("ts"));
 }
 return {api,login,restore,logout,refresh,savedLogin:()=>read().login,diagnostics:()=>[...report],isConnected:()=>!!active()};
}
return {createClient,normalizeChannels,buildCategories,normalizeSchedule,completeScheduleEnds,eligible};
});
