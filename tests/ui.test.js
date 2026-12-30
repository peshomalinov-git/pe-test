/* Offline interaction test: mocked DOM and media, no provider credentials or browser engine. */
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const policy=require("../static/remote-policy.js"),seekPolicy=require("../static/seek-policy.js");
let document,scrollEvents=0,streamCalls=0,mediaLoads=0;const streams=[];
class Element{
 constructor(tag="div",id=""){this.tagName=tag.toUpperCase();this.id=id;this.dataset={};this.children=[];this.handlers={};this.hidden=false;this.disabled=false;this.scrollTop=0;this.clientHeight=100;this.scrollHeight=300;this.offsetWidth=120;this.offsetHeight=40;this.className="";this.isConnected=true;this.value="";this.style={};this.textContent="";
  this.classList={contains:c=>this.className.split(" ").includes(c),toggle:(c,on)=>{let parts=new Set(this.className.split(" ").filter(Boolean));if(on??!parts.has(c))parts.add(c);else parts.delete(c);this.className=[...parts].join(" ");},add:c=>this.classList.toggle(c,true),remove:c=>this.classList.toggle(c,false)};
 }
 addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
 append(...children){for(const c of children){c.parent=this;c.parentElement=this;this.children.push(c);c.isConnected=true;}}
 replaceChildren(...children){for(const c of this.children){c.isConnected=false;}this.children=[];this.append(...children);}
 contains(n){return n===this||this.children.some(c=>c.contains(n));}
 setAttribute(k,v){this[k]=v;}
 removeAttribute(k){delete this[k];}
 querySelectorAll(selector){
  const found=[];const selectors=selector.split(",");
  function visit(el){for(const c of el.children){if(selectors.some(s=>s.startsWith(".")?c.classList.contains(s.slice(1)):s==="button:not(:disabled)"?c.tagName==="BUTTON"&&!c.disabled:c.tagName===s.toUpperCase()))found.push(c);visit(c);}}
  visit(this);return found;
 }
 querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
 focus(){document.activeElement=this;this.onfocus?.();}
 scrollIntoView(){scrollEvents++;}
 getBoundingClientRect(){const index=this.parent?.children.indexOf(this)??0;const top=index*44;return {top,bottom:top+40,left:0,right:120,width:120,height:40};}
 click(){if(!this.disabled)this.onclick?.();}
}
const html=fs.readFileSync(__dirname+"/../index.html","utf8");
const ids={};
for(const m of html.matchAll(/<([a-z0-9-]+)[^>]*\bid="([^"]+)"/g))ids[m[2]]=new Element(m[1],m[2]);
assert(!ids.fullscreen&&!ids["category-up"]&&!ids["list-up"]&&!ids["guide-down"]&&!ids.favorite&&!ids.next&&!ids.previous);
document={documentElement:new Element("html"),head:new Element("head"),activeElement:new Element("body"),handlers:{},getElementById:id=>ids[id]||null,createElement:tag=>new Element(tag),addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}};
ids.app.append(ids["video-wrap"],ids["tv-menu"],ids.dialog,ids["program-dialog"]);
ids.pairing.append(ids.pin,ids.numberpad,ids["pair-clear"],ids["pair-submit"],ids["pair-cursor-edge-hint"]);
for(const name of ["categories","channels","guide-items","remote-mode","refresh","guide-now"])ids["tv-menu"].append(ids[name]);
ids["video-wrap"].append(ids.video,ids["watch-overlay"],ids["watch-tools"]);
ids["watch-overlay"].append(...["watch-slider","watch-pause","watch-stop","watch-menu","watch-info","watch-back","watch-forward","watch-live"].map(k=>ids[k]));
ids["tv-menu"].append(ids["stop-stream"],ids.logout);
ids["program-dialog"].append(...["play-archive","program-live","program-favorite","close-program"].map(id=>ids[id]));
ids.dialog.append(...["test-fullscreen","test-pointerlock","close-diagnostics"].map(id=>ids[id]));
ids["tv-menu"].append(ids.diagnostics);
ids.video.controls=false;ids.video.paused=true;ids.video.currentTime=0;ids.video.seekable={length:0};ids.video.pause=()=>{ids.video.paused=true;};ids.video.load=()=>{mediaLoads++;ids.video.currentTime=0;ids.video.seekable={length:0};};ids.video.play=()=>{ids.video.paused=false;return Promise.resolve();};ids.video.canPlayType=()=>false;
ids["program-dialog"].hidden=true;ids.dialog.hidden=true;ids.pairing.hidden=true;ids["cursor-edge-hint"].hidden=true;
const channels=[{id:"1",name:"One",category:"A",num:1,archived_days:14},{id:"2",name:"Two",category:"B",num:2,archived_days:14}];
const categories=[{id:"100",name:"Всички",channel_ids:["1","2"]},{id:"10",name:"A",channel_ids:["1"]},{id:"11",name:"B",channel_ids:["1","2"]},{id:"12",name:"Empty",channel_ids:[]}];
const now=Math.floor(Date.now()/1000),past=now-3600;
const dates=[];const dateKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const today=dateKey(new Date());
const fixture=[{start:past-1800,end:past,title:"Previous programme",can_play_archive:true},{start:past,end:past+1800,title:"Past programme",can_play_archive:true},{start:past+1800,end:now-600,title:"Next programme",can_play_archive:true},{start:now-600,end:now+600,title:"Live programme",can_play_archive:true},{start:now+600,end:now+1200,title:"Future programme",can_play_archive:false}];
let rejectSeek=false,mockNow=1,pairRequests=0,restoreCalls=0,finishPair=null,connected=true,savedLogin="previous-name";
const sandbox={document,URLSearchParams,window:{RemotePolicy:policy,SeekPolicy:seekPolicy,innerWidth:1000,innerHeight:600},navigator:{userAgent:"test"},location:{search:""},localStorage:{getItem:()=>null,setItem(){}},setInterval:()=>0,setTimeout:(fn,ms)=>setTimeout(fn,ms).unref(),clearTimeout,performance:{now:()=>mockNow},queueMicrotask,console,fetch:async url=>{
 let data;
 if(url==="/api/pair"){pairRequests++;await new Promise(resolve=>{finishPair=resolve;});return {ok:false,status:403,json:async()=>({error:"Mock PIN error"})};}
 if(url==="/api/status")data={paired:connected,epoch:1,hlsjs:true};
 else if(url==="/api/channels")data={channels,categories,epoch:1,demo:false};
 else if(url.startsWith("/api/guide/")){
  const date=url.split("date=")[1];dates.push(date);
  const ts=Math.floor(new Date(date+"T09:00:00").getTime()/1000);
  data={programs:date===today?fixture.map(p=>url.startsWith("/api/guide/2?")&&p.title==="Live programme"?{...p,can_play_archive:false}:p):[{start:ts,end:ts+1800,title:"Programme "+date,can_play_archive:ts<now}]};
 }
 else if(url.startsWith("/api/stream/")){streamCalls++;streams.push(url);if(rejectSeek)throw new Error("Mock refused seek");const ts=Number(url.split("?ts=")[1]),programme=fixture.find(p=>p.start<=ts&&ts<p.end);
  data={format:"mp4",url:"/static/demo/test.mp4",...(programme?{programme}: {})};}
 else throw Error("Unexpected "+url);
 return {ok:true,json:async()=>data};
}};
sandbox.window.fetch=sandbox.fetch;sandbox.window.localStorage=sandbox.localStorage;sandbox.window.AmeelaProvider={createClient:()=>({
 api:async (url,body,signal)=>{const r=await sandbox.fetch(url);return r.json();},
 savedLogin:()=>savedLogin,restore:async()=>{restoreCalls++;return connected;},
 login:async (name,password,confirm)=>{pairRequests++;await new Promise(resolve=>{finishPair=resolve;});throw Object.assign(new Error("Mock login verification"),{registrationRequired:true});},
 logout:()=>{connected=false;},isConnected:()=>connected,refresh:async()=>{},diagnostics:()=>[]
})};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(__dirname+"/../static/app.js","utf8").replace(/\nboot\(\);\s*$/,""),sandbox);
const run=code=>vm.runInContext(code,sandbox);
assert.equal(ids.pin.value,"");assert.equal(run("loginStep"),"name");
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const key=(name,code,repeat=false)=>document.handlers.keydown[0]({key:name,keyCode:code,repeat,preventDefault(){},stopPropagation(){}});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function remoteOk(target,echo=false){
 // Actual VEWD trace: mouse down/up but no corresponding click.
 mockNow+=250;document.handlers.mousedown[0]({button:0,target,isTrusted:true,preventDefault(){}});
 mockNow+=20;document.handlers.mouseup[0]({button:0,target,isTrusted:true,preventDefault(){}});
 if(echo){let suppressed=false;mockNow+=1;document.handlers.click[0]({isTrusted:true,target,preventDefault(){},stopImmediatePropagation(){suppressed=true;}});assert.equal(suppressed,true);}
}
(async()=>{
 await run("boot()");assert.equal(restoreCalls,1);
 assert.equal(ids.categories.children.length,5,"one real All group and no synthetic duplicate");
 assert.equal(ids.categories.children[1].children[1].textContent,"Всички");
 assert.equal(String(ids.categories.children[4].children[2].textContent),"0");
 assert.equal(run("state.category"),"100");
 ids.categories.children[3].focus();ids.categories.children[3].click();
 assert.equal(ids.channels.children.length,2,"overlapping category must contain both channels");
 ids.categories.children[4].click();assert.equal(ids.channels.children.length,0);
 ids.categories.children[1].click();assert.equal(ids.channels.children.length,2);
 // Moving focus only changes the EPG, and does not request playback.
 ids.channels.children[1].focus();await pause(200);
 assert.equal(run("state.browseChannel.id"),"2");assert.equal(streamCalls,0);
 assert.equal(ids["guide-items"].children.length,3,"yesterday, today and tomorrow are in one programme list");
 assert.equal(ids["guide-items"].children.filter(x=>x.className==="guide-day-section").length,3);
 assert(!ids["day-prev"]&&!ids["day-next"]&&!ids["day-today"]);
 const beforeDays=run("guideDays.size");
 await run("extendGuide(-1)");assert.equal(run("guideDays.size"),beforeDays+1);
 assert.equal(streamCalls,0);
 // Native request denied: full-window CSS still works with a single click.
 ids.app.requestFullscreen=()=>Promise.reject(new Error("Native fullscreen denied"));
 ids.channels.children[1].click();await flush();
 assert.equal(streamCalls,1);assert.equal(streams[0],"/api/stream/2");
 assert.equal(ids["tv-menu"].hidden,true);assert.equal(run("state.fullView"),true);
 assert.equal(ids["video-wrap"].contains(ids.video),true);
 const loads=mediaLoads;
 key("ArrowUp",38);
 assert.equal(ids["tv-menu"].hidden,false);assert.equal(run("state.fullView"),false);
 assert.equal(streamCalls,1);assert.equal(mediaLoads,loads);
 assert.equal(document.activeElement.classList.contains("playing-program"),true);
 // Browsing another channel's EPG leaves the existing stream playing.
 ids.channels.children[0].focus();await pause(200);
 assert.equal(run("state.browseChannel.id"),"1");assert.equal(run("state.selected.id"),"2");assert.equal(streamCalls,1);
 // A past entitled programme starts archive directly, without a dialog or a live request.
 const pastRow=()=>ids["guide-items"].querySelectorAll("button").find(b=>b.dataset.ts===String(past));
 pastRow().focus();pastRow().click();await flush();
 assert.equal(ids["program-dialog"].hidden,true);assert.equal(run("state.archiveProgram.start"),past);
 assert.equal(streams[1],"/api/stream/1?ts="+past);
 assert.equal(ids["tv-menu"].hidden,true);assert.equal(streamCalls,2);
 const archiveLoads=mediaLoads;key("BrowserBack",461);
 assert.equal(ids["tv-menu"].hidden,false);assert.equal(mediaLoads,archiveLoads);assert.equal(streamCalls,2);
 assert.equal(document.activeElement.dataset.ts,String(past));
 // Reopening the exact archive from the guide must not restart it.
 pastRow().click();await flush();
 assert.equal(streamCalls,2);assert.equal(mediaLoads,archiveLoads);
 key("ArrowUp",38);
 // Selecting that channel while its archive plays switches directly to live.
 ids.channels.children[0].focus();ids.channels.children[0].click();await flush();
 assert.equal(streams[2],"/api/stream/1");assert.equal(run("state.archiveProgram"),null);
 assert.equal(ids["tv-menu"].hidden,true);
 key("BrowserBack",461);assert.equal(ids["tv-menu"].hidden,false);
 // Native app fullscreen continues across menu toggles.
 ids.app.requestFullscreen=()=>{document.fullscreenElement=ids.app;document.handlers.fullscreenchange[0]();return Promise.resolve();};
 ids.channels.children[0].click();await flush();assert.equal(document.fullscreenElement,ids.app);
 key("ArrowUp",38);assert.equal(ids["tv-menu"].hidden,false);assert.equal(document.fullscreenElement,ids.app);assert.equal(streamCalls,3);
 ids.channels.children[0].focus();run('moveFocus("ArrowDown")');
 assert.equal(document.activeElement.dataset.cid,"2");assert(scrollEvents>0);
 // Actual keyboard press duration: a held OK toggles once, release never starts playback.
 const priorStreams=streamCalls;ids.channels.children[1].focus();
 key("Enter",13);await pause(720);
 assert.equal(run('favorites.has("2")'),true);
 document.handlers.keyup[0]({key:"Enter",keyCode:13,preventDefault(){},stopPropagation(){}});
 assert.equal(streamCalls,priorStreams);
 ids.channels.children[1].focus();key("Enter",13);await pause(720);
 document.handlers.keyup[0]({key:"Enter",keyCode:13,preventDefault(){},stopPropagation(){}});
 assert.equal(run('favorites.has("2")'),false);assert.equal(streamCalls,priorStreams);
 // Pointer hold uses the same long-press path and suppresses a trailing click.
 ids.channels.children[1].focus();const ptr=ids.channels.children[1];
 document.handlers.mousedown[0]({button:0,target:ptr,preventDefault(){}});
 await pause(720);document.handlers.mouseup[0]({button:0,preventDefault(){}});
 assert.equal(run('favorites.has("2")'),true);
 document.handlers.click[0]({isTrusted:true,target:ptr,preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(streamCalls,priorStreams);
 // Remote long OK with no native click still toggles once and does not play.
 run("setRemote(true)");ids.channels.children[1].focus();mockNow+=250;
 document.handlers.mousedown[0]({button:0,target:ids.video,isTrusted:true,preventDefault(){}});
 await pause(720);document.handlers.mouseup[0]({button:0,target:ids.video,isTrusted:true,preventDefault(){}});
 assert.equal(run('favorites.has("2")'),false);assert.equal(streamCalls,priorStreams);
 // Re-add using the remote long-press path and a trailing native click.
 ids.channels.children[1].focus();mockNow+=250;
 document.handlers.mousedown[0]({button:0,target:ids.video,isTrusted:true,preventDefault(){}});
 await pause(720);document.handlers.mouseup[0]({button:0,target:ids.video,isTrusted:true,preventDefault(){}});
 document.handlers.click[0]({isTrusted:true,target:ids.video,preventDefault(){},stopImmediatePropagation(){}});
 assert.equal(run('favorites.has("2")'),true);assert.equal(streamCalls,priorStreams);run("setRemote(false)");mockNow+=250;
 // A short keypad OK still changes channel on release.
 ids.channels.children[1].focus();key("Enter",13);
 document.handlers.keyup[0]({key:"Enter",keyCode:13,preventDefault(){},stopPropagation(){}});
 await flush();assert.equal(streamCalls,priorStreams+1);
 // Even a current programme without archive opens info, and favourites do not restart playback.
 const beforeInfo=streamCalls;key("ArrowUp",38);
 const liveRow=ids["guide-items"].querySelector(".current");assert(liveRow);liveRow.click();await flush();assert.equal(run("state.fullView"),true);key("ArrowDown",40);await flush();
 assert.equal(ids["program-dialog"].hidden,false);assert.equal(ids["play-archive"].hidden,true);
 assert.equal(run("state.detailChannel.id"),"2");assert.equal(ids["program-favorite"]["aria-pressed"],"true");
 // VEWD's OK fires down/up even when the OS cursor is over the video, not the focused favourite.
 run("setRemote(true)");ids["program-favorite"].focus();
 remoteOk(ids.video);assert.equal(run('favorites.has("2")'),false);assert.equal(ids["program-dialog"].hidden,false);
 key("ArrowDown",40);assert.equal(ids["program-dialog"].hidden,false);assert.equal(document.activeElement,ids["close-program"]);key("ArrowUp",38);
 ids["program-favorite"].focus();remoteOk(ids.video,true);assert.equal(run('favorites.has("2")'),true);assert.equal(ids["program-dialog"].hidden,false);
 ids["close-program"].focus();remoteOk(ids.video,true);assert.equal(ids["program-dialog"].hidden,true);
 // The trailing click must not pause the player after Close changes the surface.
 assert.equal(run("state.userPaused"),false);
 remoteOk(ids.video);assert.equal(run("state.userPaused"),true);
 remoteOk(ids.video,true);assert.equal(run("state.userPaused"),false);
 run("setRemote(false)");assert.equal(streamCalls,beforeInfo);key("ArrowUp",38);
 // Desktop right-click remains available and does not change the playing channel.
 const first=ids.channels.children[0];first.oncontextmenu({preventDefault(){}});
 assert.equal(run('favorites.has("1")'),true);assert.equal(streamCalls,beforeInfo);
 // The information fallback also works if a channel's guide has no programmes.
 run('guideDays=new Map([[0,{programs:[],error:false}]]);renderGuide(true)');
 const info=ids["guide-items"].querySelector(".channel-info-row");assert(info);info.click();
 assert.equal(ids["program-dialog"].hidden,false);assert.equal(ids["program-favorite"].disabled,false);ids["close-program"].click();
 // The document-root fullscreen request includes navigationUI=hide, preserving the menu.
 document.fullscreenElement=null;document.handlers.fullscreenchange[0]();
 run('nativeAttempt=0');let options;
 document.documentElement.requestFullscreen=o=>{options=o;document.fullscreenElement=document.documentElement;document.handlers.fullscreenchange[0]();return Promise.resolve();};
 ids.channels.children[1].click();await flush();assert.equal(options.navigationUI,"hide");assert.equal(document.fullscreenElement,document.documentElement);
 key("ArrowUp",38);assert.equal(ids["tv-menu"].hidden,false);assert.equal(document.fullscreenElement,document.documentElement);
 // Experimental pointer lock remains optional, can be released without changing playback.
 ids.app.requestPointerLock=()=>{document.pointerLockElement=ids.app;document.handlers.pointerlockchange[0]();};
 document.exitPointerLock=()=>{document.pointerLockElement=null;document.handlers.pointerlockchange[0]();};
 run('setRemote(true)');ids.diagnostics.click();assert.equal(ids["test-pointerlock"].hidden,false);
 ids["test-pointerlock"].click();assert.equal(document.pointerLockElement,ids.app);
 ids["test-pointerlock"].click();assert.equal(document.pointerLockElement,null);
 assert.equal(streamCalls,beforeInfo);
 // Genuine legacy key codes work without absolute pointer movement.
 ids["close-diagnostics"].click();run('resetMotion(true)');ids.categories.children[3].focus();mockNow+=250;
 key("Unidentified",38);assert.equal(document.activeElement,ids.categories.children[2]);
 // One pixel of mouse movement marks one row. When the physical pointer hits
 // the viewport top, only the recovery movement downwards is suppressed.
 run('resetMotion(true)');ids.categories.children[3].focus();
 const mouse=(x,y,dx,dy)=>{mockNow+=80;document.handlers.mousemove[0]({clientX:x,clientY:y,movementX:dx,movementY:dy});};
 mouse(100,50,0,-1);assert.equal(document.activeElement,ids.categories.children[2]);
 mouse(100,0,0,-50);assert.equal(document.activeElement,ids.categories.children[1]);
 assert.equal(ids["cursor-edge-hint"].hidden,false);assert.equal(run('edgeRecovery.active()'),"top");
 mouse(100,10,0,10);assert.equal(document.activeElement,ids.categories.children[1]);
 mouse(100,82,0,72);assert.equal(document.activeElement,ids.categories.children[1]);assert.equal(ids["cursor-edge-hint"].hidden,true);
 mouse(100,81,0,-1);assert.equal(document.activeElement,ids.categories.children[0]);
 // A real key bypasses the edge mechanism and is useful even at the boundary.
 ids.categories.children[3].focus();mouse(100,0,0,-81);mockNow+=200;key("Unidentified",38);
 assert.equal(document.activeElement,ids.categories.children[1]);assert.equal(ids["cursor-edge-hint"].hidden,true);
 assert.equal(streamCalls,beforeInfo);
 // In-play seek uses real TimeRanges, not fake lengths; OK / Back has the new pause semantics.
 assert.equal(ids["status-text"].textContent,"previous-name – свързан");
 ids.channels.children[1].click();await flush();
 ids.video.seekable={length:1,start:()=>100,end:()=>500};ids.video.currentTime=300;
 for(const fn of ids.video.handlers.loadedmetadata||[])fn();
 const beforeSeek=streamCalls;mockNow+=1000;key("ArrowLeft",37);assert.equal(ids.video.currentTime,280);
 mockNow+=1000;key("ArrowRight",39);assert.equal(ids.video.currentTime,300);
 assert.equal(streamCalls,beforeSeek);assert.equal(ids["watch-slider"].disabled,false);
 // The live slider spans the entire scheduled programme, not just elapsed time.
 run('playbackGuide={id:state.selected.id,programs:'+JSON.stringify([fixture[3]])+'};updateTransport()');
 const liveScale=run('programmeTimeline()');assert(liveScale.limit<liveScale.length);
 assert.equal(Number(ids["watch-slider"].max),liveScale.length);
 assert(Number(ids["watch-slider"].value)<Number(ids["watch-slider"].max));
 ids["watch-slider"].value=String(liveScale.length);for(const fn of ids["watch-slider"].handlers.input||[])fn();
 assert(Number(ids["watch-slider"].value)<=Math.floor(run('programmeTimeline().limit')));
 run('sliderDragging=false;updateTransport()');
 key("Enter",13);assert.equal(run("state.userPaused"),true);assert.equal(ids["watch-stop"].hidden,false);
 key("Enter",13);assert.equal(run("state.userPaused"),false);
 key("ArrowDown",40);await flush();assert.equal(ids["program-dialog"].hidden,false);
 key("ArrowDown",40);assert.equal(ids["program-dialog"].hidden,false);ids["close-program"].click();assert.equal(ids["program-dialog"].hidden,true);
 key("Enter",13);key("BrowserBack",461);assert.equal(run("state.selected"),null);assert.equal(ids["tv-menu"].hidden,false);assert.equal(connected,true);
 ids.channels.children[1].click();await flush();key("ArrowUp",38);ids["stop-stream"].click();assert.equal(run("state.selected"),null);
 // No local seekable ranges and a start-only row must not hide a confirmed server-side archive timeline.
 await run('choose(state.channels[0],{...state.programs.find(p=>p.start=== '+past+'),start:'+past+',end:'+past+',title:"Start only",can_play_archive:true},true,{force:true})');
 assert.equal(run("state.archiveProgram.end"),past+1800);
 assert.equal(ids["watch-duration"].textContent,"30:00");assert.equal(ids["watch-slider"].disabled,false);
 run("state.archiveProgram={...state.archiveProgram,end:state.archiveProgram.start};updateTransport()");
 assert.match(ids["watch-seek-note"].textContent,/липсва краен час/);assert.equal(ids["watch-forward"].disabled,false);
 await run("queueTimestampSeek(state.archiveTs+20,true)");assert.equal(run("state.archiveProgram.end"),past+1800);
 // Info from archive leaves favourites open; Down moves focus; the live button explicitly starts live.
 key("ArrowDown",40);await flush();assert.equal(ids["program-dialog"].hidden,false);assert.equal(ids["program-live"].hidden,false);
 key("ArrowDown",40);assert.equal(ids["program-dialog"].hidden,false);
 ids["program-favorite"].click();assert.equal(ids["program-dialog"].hidden,false);
 run("setRemote(true)");ids["program-live"].focus();const countBeforeLive=streamCalls;
 remoteOk(ids["program-favorite"],true);await flush();assert.equal(ids["program-dialog"].hidden,true);assert.equal(run("state.archiveProgram"),null);assert.equal(streams.at(-1),"/api/stream/1");assert.equal(streamCalls,countBeforeLive+1);run("setRemote(false)");
 key("ArrowUp",38);
 // Programme duration is independent of the rolling 30-second media window.
 ids.channels.children[0].focus();await pause(200);pastRow().click();await flush();
 ids.video.seekable={length:1,start:()=>100,end:()=>130};ids.video.currentTime=105;
 for(const fn of ids.video.handlers.loadedmetadata||[])fn();
 assert.equal(ids["watch-duration"].textContent,"30:00");
 assert.equal(ids["watch-slider"].max,"1800");
 assert.equal(ids["watch-position"].textContent,"00:05");
 ids.video.seekable={length:1,start:()=>130,end:()=>160};ids.video.currentTime=135;
 for(const fn of ids.video.handlers.timeupdate||[])fn();
 assert.equal(ids["watch-duration"].textContent,"30:00");assert.equal(ids["watch-position"].textContent,"00:35");
 // A slider jump beyond the HLS window requests exactly the chosen timestamp.
 ids["watch-slider"].value="900";for(const fn of ids["watch-slider"].handlers.change||[])fn();
 await flush();assert.equal(streams.at(-1),"/api/stream/1?ts="+(past+900));
 assert.equal(run("state.archiveTs"),past+900);assert.equal(ids["watch-position"].textContent,"15:00");
 ids.video.seekable={length:1,start:()=>0,end:()=>30};ids.video.currentTime=10;for(const fn of ids.video.handlers.loadedmetadata||[])fn();
 const requests=streamCalls;run("seekBy(20);seekBy(20);seekBy(60)");assert.equal(streamCalls,requests);
 await run("flushTimestampSeek()");assert.equal(streamCalls,requests+1);assert.equal(streams.at(-1),"/api/stream/1?ts="+(past+1010));
 // A rejected request leaves the previous media and timestamp running.
 rejectSeek=true;const deniedLoads=mediaLoads;await run("queueTimestampSeek(state.archiveTs+200,true)");
 assert.equal(mediaLoads,deniedLoads);assert.equal(run("state.archiveTs"),past+1010);assert.match(ids["watch-seek-note"].textContent,/Mock refused/);rejectSeek=false;
 // A backward cross-programme jump requests the actual previous timestamp, not its start.
 await run("choose(state.selected,state.archiveProgram,true,{force:true})");
 ids.video.seekable={length:1,start:()=>0,end:()=>30};ids.video.currentTime=5;
 for(const fn of ids.video.handlers.loadedmetadata||[])fn();
 mockNow+=1000;key("ArrowLeft",37);await run("flushTimestampSeek()");
 assert.equal(run("state.archiveProgram.start"),past-1800);
 assert.equal(streams.at(-1),"/api/stream/1?ts="+(past-15));
 ids.video.seekable={length:1,start:()=>0,end:()=>30};ids.video.currentTime=0;
 for(const fn of ids.video.handlers.loadedmetadata||[])fn();
 assert.equal(ids["watch-position"].textContent,"29:45");
 ids.video.currentTime=15;
 // The natural end of the archive requests the next EPG entry, exactly once.
 for(const fn of ids.video.handlers.ended||[])fn();await flush();
 assert.equal(run("state.archiveProgram.start"),past);
 ids.video.seekable={length:1,start:()=>0,end:()=>1800};ids.video.currentTime=1800;
 for(const fn of ids.video.handlers.loadedmetadata||[])fn();
 for(const fn of ids.video.handlers.timeupdate||[])fn();await flush();
 assert.equal(run("state.archiveProgram.start"),past+1800);
 // When the next EPG entry is the current programme, switch to live automatically.
 ids.video.seekable={length:1,start:()=>0,end:()=>1200};ids.video.currentTime=1200;
 for(const fn of ids.video.handlers.loadedmetadata||[])fn();
 for(const fn of ids.video.handlers.ended||[])fn();await flush();
 assert.equal(run("state.archiveProgram"),null);assert.equal(streams.at(-1),"/api/stream/1");
 assert.equal(run("state.fullView"),true);
 // Live rewind beyond the rolling window switches to an entitled archive timestamp.
 ids.video.seekable={length:1,start:()=>100,end:()=>130};ids.video.currentTime=129;
 for(const fn of ids.video.handlers.loadedmetadata||[])fn();
 const rewind=Math.floor(run("playbackTimestamp()")-120);
 await run("queueTimestampSeek("+rewind+",true)");
 assert.equal(run("state.archiveProgram.start"),now-600);assert.equal(streams.at(-1),"/api/stream/1?ts="+rewind);
 ids["watch-live"].click();await flush();assert.equal(run("state.archiveProgram"),null);
 assert.equal(streams.at(-1),"/api/stream/1");
 key("ArrowUp",38);ids["stop-stream"].click();
 // Short remote OK on a channel starts exactly one stream, with or without a native click.
 run("setRemote(true)");ids.channels.children[0].focus();const countBeforeRemote=streamCalls;
 remoteOk(ids["guide-items"],true);await flush();assert.equal(streamCalls,countBeforeRemote+1);assert.equal(run("state.fullView"),true);
 key("ArrowUp",38);ids["stop-stream"].click();run("setRemote(false)");
 // Explicit sign out stops playback and returns to login with username step.
 await ids.logout.onclick();assert.equal(ids.app.hidden,true);assert.equal(ids.pairing.hidden,false);
 assert.equal(run("state.selected"),null);
 assert.equal(ids.numberpad.children.length,11);ids.numberpad.children[0].click();assert.equal(ids.pin.value,"1");
 ids.numberpad.children[10].click();assert.equal(ids.pin.value,"");
 // Choose ID using the same focus/navigation logic and advance to password.
 run("startupMode.enabled=true;syncPairRemote();resetMotion(true)");const buttons=ids.numberpad.children;
 assert.equal(document.activeElement,buttons[0]);assert(document.documentElement.classList.contains("pair-remote-mode"));
 mouse(100,100,1,0);assert.equal(document.activeElement,buttons[1]);
 mouse(160,100,60,0);assert.equal(document.activeElement,buttons[1]);
 mouse(162,100,2,0);assert.equal(document.activeElement,buttons[2]);
 mockNow+=600;document.handlers.click[0]({isTrusted:true,target:buttons[0],preventDefault(){},stopImmediatePropagation(){}});assert.equal(ids.pin.value,"3");
 key("Enter",13);assert.equal(ids.pin.value,"3"); // key echo suppressed
 buttons[3].focus();remoteOk(buttons[0],true);assert.equal(ids.pin.value,"34");
 buttons[10].focus();remoteOk(buttons[0]);assert.equal(ids.pin.value,"3");
 ids.pin.value="12345678901";await ids["pair-form"].handlers.submit[0]({preventDefault(){}});
 assert.equal(savedLogin,"previous-name");assert.equal(ids.pin.type,"password");assert.equal(ids.pin.value,"");
 for(let i=0;i<6;i++){buttons[i].focus();mockNow+=150;key("Enter",13);}
 assert.equal(ids.pin.value,"123456");assert.equal(document.activeElement,ids["pair-submit"]);assert(ids["pair-submit"].classList.contains("ready"));
 assert.equal(pairRequests,0);
 const pending=ids["pair-form"].handlers.submit[0]({preventDefault(){}});
 assert.equal(ids["pair-submit"].textContent,"Проверка…");assert.equal(ids["pair-submit"].disabled,true);
 assert.equal(pairRequests,1);finishPair();await pending;
 assert.equal(ids["pair-submit"].textContent,"Добави устройство");assert.equal(ids["pair-submit"].disabled,false);
 console.log("UI tests passed: live/EPG/archive, continuous background, favorites, full-window, cursor navigation and two-step sign-in.");
})().catch(err=>{console.error(err);process.exitCode=1;});
