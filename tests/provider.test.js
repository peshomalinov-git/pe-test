"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {webcrypto}=require("node:crypto");
const {createClient,normalizeChannels,buildCategories,normalizeSchedule}=require("../static/provider.js");
const fixedNow=Math.floor(Date.now()/1000),past=fixedNow-60;
const date=new Date(past*1000),dateKey=date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
const initial="MOCK-INITIAL",final="MOCK-DEVICE",deviceId="00000000-0000-4000-8000-000000000022";
function fixture({deny=false,failStorage=false,scheduleByDate=null}={}){
 const stored=new Map(),calls=[],devices=[{id:"00000000-0000-4000-8000-000000000099",serial:"00000000-0000-4000-8000-000000000100"}];
 const storage={getItem:k=>stored.get(k)||null,setItem:(k,v)=>{if(failStorage)throw Error();stored.set(k,v);},removeItem:k=>{if(failStorage)throw Error();stored.delete(k);}};
 let denied=deny,loginDenied=false,catalogDenied=false,networkDown=false,expiry=null,clock=fixedNow;
 const fetch=async (url,options)=>{
  const u=new URL(url),path=u.pathname.slice(4),token=u.searchParams.get("access_token"),body=options.body?JSON.parse(options.body):null;
  assert.equal(u.origin,"https://telekabel.like.tv");assert.equal(options.credentials,"omit");assert.equal(options.redirect,"error");
  calls.push({path,token,body,params:Object.fromEntries(u.searchParams)});if(networkDown)throw Error("offline");
  let status=200,data;
  if(path==="auth/login"){assert.equal(token,null);assert.equal(body.login,"testuser");if(loginDenied){status=401;data={error:"Invalid login"};}else{assert.equal(body.password,"testpassword");data={access_token:initial,device:null};}}
  else if(path==="users/self/devices"){assert.equal(token,initial);if(body){assert.notEqual(body.serial,devices[0].serial);const d={...body,id:deviceId};devices.push(d);data=d;}else data=devices;}
  else if(path==="auth/device"){assert.equal(token,null);assert.deepEqual(body,{device_id:deviceId});data={access_token:final,device:{id:deviceId},expired:expiry};}
  else{assert.equal(token,final);
   if(path==="channels"&&catalogDenied){status=401;data={error:"Expired"};}else if(path==="channels"){assert.equal(u.searchParams.get("channels_version"),"2");data={channels:[{id:12,num:1,name:"Test 1",archived_days:14,categories:[{id:2,name:"Films"}]},{id:13,num:2,name:"Test 2",archived_days:0},{id:14,name:"Locked",locked:true}]};}
   else if(path==="channels/categories")data={categories:[{id:1,name:"Всички",channel_ids:[12,13,14]},{id:2,name:"Films",channels:[12]},{id:3,name:"Empty",channels:[]}]};
   else if(path.endsWith("/schedule"))data={schedules:scheduleByDate?scheduleByDate(u.searchParams.get("date")):[{start:past,end:fixedNow+60,title:"Current",archive_available:true},{start:past-60,end:past,title:"Blocked",archive_available:false}]};
   else if(path.endsWith("/stream")){if(denied){status=401;data={error:"PRIVATE"};}else data={hls:"https://example.invalid/stream.m3u8"};}
   else throw Error("Unexpected route");
  }
  return {ok:status===200,status,json:async()=>JSON.parse(JSON.stringify(data))};
 };
 const client=()=>createClient({fetch,storage,crypto:webcrypto,now:()=>clock});
 return {client,calls,devices,stored,setDenied:v=>denied=v,setLoginDenied:v=>loginDenied=v,setCatalogDenied:v=>catalogDenied=v,setNetworkDown:v=>networkDown=v,setExpiry:v=>expiry=v,setClock:v=>clock=v};
}
test("login is explicit; authorization, own device, remembered serial, catalog and archive",async()=>{
 const f=fixture(),c=f.client();assert.equal(c.savedLogin(),"");assert.equal((await c.api("/api/status")).paired,false);assert.equal(f.calls.length,0);
 assert.equal(await c.restore(),false);assert.equal(f.calls.length,0);
 await assert.rejects(c.login("testuser","testpassword"),e=>e.registrationRequired);
 assert.equal(f.devices.length,1);assert.equal(c.savedLogin(),"");assert(![...f.stored.values()].join().includes(final));
 await c.login("testuser","testpassword",true);assert.equal(f.devices.length,2);
 const cat=await c.api("/api/channels");assert.deepEqual(cat.channels.map(x=>x.id),["12","13"]);assert.deepEqual(cat.categories.map(x=>x.name),["Всички","Films","Empty"]);assert.deepEqual(cat.categories[0].channel_ids,["12","13"]);
 const d=await c.api("/api/guide/12?date="+dateKey);assert.equal(d.programs[1].can_play_archive,true);assert.equal(d.programs[0].can_play_archive,false);
 assert.equal((await c.api("/api/stream/12")).url,"https://example.invalid/stream.m3u8");assert.equal(f.calls.at(-1).params.preview,"true");
 assert.equal((await c.api("/api/stream/12?ts="+past)).archive,true);assert.equal(f.calls.at(-1).params.type,"hls");
 assert.equal((await c.api("/api/stream/12?ts="+(past+30))).archive,true);
 assert.equal(f.calls.at(-1).params.ts,String(past+30));
 const count=f.calls.filter(x=>x.path.endsWith("/stream")).length;
 await assert.rejects(c.api("/api/stream/12?ts="+(past-30)),e=>e.httpStatus===403);
 await assert.rejects(c.api("/api/stream/12?ts="+(fixedNow+1)),e=>e.httpStatus===403);
 await assert.rejects(c.api("/api/stream/12?ts="+(past-180)),e=>e.httpStatus===403);
 assert.equal(f.calls.filter(x=>x.path.endsWith("/stream")).length,count);

 await assert.rejects(c.api("/api/stream/12?ts="+(past-60)),e=>e.httpStatus===403);
 await assert.rejects(c.api("/api/stream/13?ts="+past),e=>e.httpStatus===403);
 await assert.rejects(c.api("/api/stream/14"),e=>e.httpStatus===403);
 f.setDenied(true);await assert.rejects(c.api("/api/stream/12"),e=>e.httpStatus===401&&!e.message.includes("PRIVATE"));
 c.logout();assert.equal((await c.api("/api/status")).paired,false);
 const memory=[...f.stored.values()].join();for(const secret of ["testpassword",initial,final,deviceId])assert(!memory.includes(secret));
 const c2=f.client();assert.equal(c2.savedLogin(),"testuser");await c2.login("testuser","testpassword");assert.equal(f.devices.length,2);
});
test("timestamp seek validates an entitled programme spanning midnight",async()=>{
 const midnight=new Date(fixedNow*1000);midnight.setHours(0,0,0,0);
 const start=Math.floor(midnight.getTime()/1000)-1800,end=start+3600,ts=start+2400;
 const prior=new Date(start*1000);
 const day=[prior.getFullYear(),String(prior.getMonth()+1).padStart(2,"0"),String(prior.getDate()).padStart(2,"0")].join("-");
 const f=fixture({scheduleByDate:d=>d===day?[{start,end,title:"Over midnight",archive_available:true}]:[]});
 f.setClock(Math.max(fixedNow,end+1));const c=f.client();await c.login("testuser","testpassword",true);
 const r=await c.api("/api/stream/12?ts="+ts);assert.equal(r.archive,true);assert.equal(f.calls.at(-1).params.ts,String(ts));
 await assert.rejects(c.api("/api/stream/12?ts="+(end+1)),e=>e.httpStatus===403);
});
test("start-only schedule determines programme end using the next confirmed start",async()=>{
 const rows=normalizeSchedule({schedule:[{timestamp:past-1800,name:"Start only",archive_available:true},{timestamp:past,name:"Next",archive_available:true}]});
 assert.equal(rows[0].end,past);assert.equal(rows[1].end,past);assert.equal(rows[0].end_source,"next");
 const f=fixture({scheduleByDate:d=>[{start:past-1800,name:"Start only",archive_available:true},{start:past,name:"Next",archive_available:true}]});
 const c=f.client();await c.login("testuser","testpassword",true);
 const r=await c.api("/api/stream/12?ts="+(past-900));
 assert.equal(r.programme.start,past-1800);assert.equal(r.programme.end,past);assert.equal(r.programme.end_source,"next");
});
test("last start-only programme gets its end from the next daily EPG page",async()=>{
 const midnight=new Date(fixedNow*1000);midnight.setHours(0,0,0,0);
 const start=Math.floor(midnight.getTime()/1000)-1800,end=start+3600;
 const prior=new Date(start*1000);
 const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 const f=fixture({scheduleByDate:d=>d===key(prior)?[{start,title:"Late",archive_available:true}]:d===key(midnight)?[{start:end,title:"Early",archive_available:true}]:[]});
 f.setClock(Math.max(fixedNow,end+1));const c=f.client();await c.login("testuser","testpassword",true);
 const r=await c.api("/api/stream/12?ts="+(start+2400));assert.equal(r.programme.end,end);
});
test("successful login remembers only the device token; restart needs neither password nor registration",async()=>{
 const f=fixture(),c=f.client();f.setLoginDenied(true);
 await assert.rejects(c.login("testuser","wrong-password",true),e=>e.httpStatus===401);
 assert.equal(c.savedLogin(),"");assert.equal(f.stored.has("peTestRememberedSessionV22"),false);
 assert.equal(f.devices.length,1);f.setLoginDenied(false);
 assert.equal((await c.login("testuser","testpassword",true)).remembered,true);
 assert.equal(c.savedLogin(),"testuser");
 const saved=[...f.stored.values()].join();assert(saved.includes(final));
 for(const secret of ["testpassword","wrong-password",initial,deviceId])assert(!saved.includes(secret));
 f.calls.length=0;const next=f.client();assert.equal(await next.restore(),true);
 assert.equal((await next.api("/api/status")).paired,true);
 assert.deepEqual(f.calls.map(x=>x.path),["channels","channels/categories"]);
 assert.equal(f.devices.length,2);
 assert.equal(await fixture().client().restore(),false);
 next.logout();assert.equal(await f.client().restore(),false);
 assert.equal(f.stored.has("peTestRememberedSessionV22"),false);
});
test("revoked and expired saved sessions return to sign-in; network failures retain the session",async()=>{
 const f=fixture();await f.client().login("testuser","testpassword",true);
 f.setNetworkDown(true);await assert.rejects(f.client().restore(),e=>e.message.includes("CORS"));
 assert(f.stored.get("peTestRememberedSessionV22"));f.setNetworkDown(false);
 assert.equal(await f.client().restore(),true);
 f.setCatalogDenied(true);await assert.rejects(f.client().restore(),e=>e.httpStatus===401);
 assert.equal(await f.client().restore(),false);f.setCatalogDenied(false);
 f.setExpiry(fixedNow+60);await f.client().login("testuser","testpassword");
 f.calls.length=0;f.setClock(fixedNow+61);assert.equal(await f.client().restore(),false);assert.equal(f.calls.length,0);
});
test("storage failure never creates a device",async()=>{const f=fixture({failStorage:true});await assert.rejects(f.client().login("testuser","testpassword",true));assert.equal(f.calls.length,0);});
test("normalization tolerates catalogs and excludes insecure stream routes and unauthorized channels",()=>{
 const c=normalizeChannels({"1":{name:"A",images:{blackback:"http://example.invalid/a.png"},categories:{2:"Sport"}},"2":{name:"B",available:false}});
 assert.equal(c[0].icons[0],"https://example.invalid/a.png");assert.equal(c.length,1);
 const cats=buildCategories([{id:2,name:"Sport",channels:[1,2]}],c);assert.deepEqual(cats[0].channel_ids,["1"]);
 assert.equal(normalizeSchedule({schedules:[{timestamp:1700000000000,duration:3600000,program:{title:"Title"}}]})[0].end,1700003600);
});
test("CORS/network failure reports stage without secret values",async()=>{
 const c=createClient({fetch:async()=>{throw Error("DO NOT EXPOSE");},storage:{getItem:()=>null,setItem:()=>{}},crypto:webcrypto});
 // Use persistent mock storage to reach the network.
 const m=new Map();const d=createClient({fetch:async()=>{throw Error("DO NOT EXPOSE");},storage:{getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)},crypto:webcrypto});
 await assert.rejects(d.login("test","pw"),e=>e.message.includes("CORS")&&!e.message.includes("DO NOT EXPOSE"));
});
