"use strict";
const $=id=>document.getElementById(id);
const video=$("video");
const state={channels:[],categories:[],filtered:[],selected:null,filter:"all",category:"",query:"",demo:true,epoch:null,hls:null,hlsjs:false,request:0,lastKey:"—",mouseMoves:0,mode:"—",playbackError:"—",playbackStage:"—",remote:false,lastDirection:"—",guideRequest:0,programs:[],guideDate:"",programFocus:null};
state.archiveProgram=null;state.userPaused=false;state.archiveOrigin=null;state.archiveTs=null;state.seekPlan=null;state.archiveDelay=30;state.pausedAt=null;state.transition=null;state.detailFromWatch=false;state.detailProgram=null;state.detailChannel=null;state.browseChannel=null;state.fullView=false;state.awaitGesture=false;
let guideTimer=null,watchTimer=null,guideFocusOnLoad=false,favoriteToastTimer=null,seekTimer=null;
const transport=window.SeekPolicy,seekHold=transport.hold(),pointerSeekHold=transport.hold();
let liveGuideTask=null,lastLiveGuideAt=0,infoLoading=false,sliderDragging=false,seekMessage="",seekMessageUntil=0,playbackGuide=null,infoRequest=0,lastFullPointer=-Infinity,lastFullPointerDirection=null,lastFullKey=-Infinity,lastFullOK=-Infinity,fullExitKey=null;
let guideDays=new Map(),guidePending=new Set(),guideStarted=false,guideMin=0,guideMax=0,guideBaseDate=null,guideScrollPause=0;
const guideBusy={back:false,forward:false};
const startupMode=window.RemotePolicy.startupRemote(location.search,navigator.userAgent);
let remoteInitialized=false;
let favorites=new Set();
try{favorites=new Set(JSON.parse(localStorage.getItem("ameelaFavorites")||"[]"));}catch{}
const safeText=(el,value)=>{const text=String(value??"");if(el.textContent!==text)el.textContent=text;};
const el=(tag,css,text)=>{let x=document.createElement(tag);if(css)x.className=css;if(text!==undefined)x.textContent=text;return x;};
let accountStorage;try{accountStorage=window.localStorage;}catch{accountStorage=null;}
const provider=window.AmeelaProvider.createClient({fetch:window.fetch.bind(window),storage:accountStorage,crypto:window.crypto});
async function api(url,body,signal){return provider.api(url,body,signal);}
function status(text,visible=true){safeText($("video-status"),text);$("video-status").hidden=!visible;}
function saveFavorites(){try{localStorage.setItem("ameelaFavorites",JSON.stringify([...favorites]))}catch{}}
function clock(){safeText($("clock"),new Date().toLocaleTimeString("bg-BG",{hour:"2-digit",minute:"2-digit"}))}
clock();setInterval(clock,30000);
let pairBusy=false,lastPairDigit=0,lastPairKeyOK=-Infinity,lastPairPointerOK=-Infinity;
function pairRemoteActive(){return !$('pairing').hidden&&startupMode.enabled;}
function remoteControlsActive(){return pairRemoteActive()||(state.remote&&!$("app").hidden);}
function pairKeys(){return [...$("numberpad").querySelectorAll("button")];}
function focusPair(node){
 if(!node||node.disabled)return;
 node.focus({preventScroll:true});
 const index=pairKeys().indexOf(node);if(index>=0)lastPairDigit=index;
 // A TV-sized login fits on one screen; only scroll on smaller viewports.
 const r=node.getBoundingClientRect(),[w,h]=viewport();
 if(w&&h&&(r.top<0||r.bottom>h||r.left<0||r.right>w))node.scrollIntoView({block:"nearest",inline:"nearest"});
}
let loginName="",loginStep="name",registerPending=false;
function validEntry(){const value=$("pin").value;return loginStep==="name"?value.trim().length>0:value.length>0;}
function updatePairReady(jump=false){
 const ready=validEntry();$("pair-submit").classList.toggle("ready",ready);
 if(jump&&loginStep==="password"&&/^\d{6}$/.test($("pin").value)&&pairRemoteActive()&&!pairBusy)focusPair($("pair-submit"));
}
function paintLogin(){
 const password=loginStep==="password",field=$("pin");registerPending=false;
 safeText($("pair-title"),password?"Въведи парола":"Въведи ID");
 safeText($("pair-subtitle"),password?"ID: "+loginName:"Потребителско име на tPLAY");
 field.type=password?"password":"text";field.value="";field.placeholder=password?"Парола":"ID";
 field.setAttribute("aria-label",password?"Парола":"Потребителско име");
 safeText($("pair-clear"),password?"Назад":"Изчисти");safeText($("pair-submit"),password?"Вход":"Напред");safeText($("pair-error"),"");updatePairReady();
}
function syncPairRemote(){
 const enabled=pairRemoteActive();document.documentElement.classList.toggle("pair-remote-mode",enabled);
 if(enabled&&!pairBusy){lastPairDigit=0;lastPairKeyOK=lastPairPointerOK=-Infinity;focusPair(pairKeys()[0]);}
 else if(!$("pairing").hidden&&!pairBusy&&!enabled)focusPair($("pin"));
}
function movePairFocus(direction){
 if(pairBusy)return;
 const keys=pairKeys(),active=document.activeElement,index=keys.indexOf(active),clear=$("pair-clear"),submit=$("pair-submit");
 if(!keys.length)return;
 if(index>=0){
  if(direction==="ArrowLeft"||direction==="ArrowRight")focusPair(keys[(index+(direction==="ArrowLeft"?-1:1)+keys.length)%keys.length]);
  else if(direction==="ArrowDown")focusPair(submit);
  return;
 }
 if(active===clear||active===submit){
  if(direction==="ArrowUp")focusPair(keys[lastPairDigit]||keys[0]);
  else if(direction==="ArrowLeft")focusPair(clear);
  else if(direction==="ArrowRight")focusPair(submit);
  return;
 }
 focusPair(keys[lastPairDigit]||keys[0]);
}
function initNumberpad(){
 for(const n of ["1","2","3","4","5","6","7","8","9","0","⌫"]){
  const b=el("button","ghost",n);b.type="button";
  if(n==="⌫")b.setAttribute("aria-label","Изтрий последната цифра");
  b.onfocus=()=>{lastPairDigit=pairKeys().indexOf(b);};
  b.onclick=()=>{if(pairBusy)return;const p=$("pin");if(n==="⌫")p.value=p.value.slice(0,-1);else if(p.value.length<200)p.value+=n;resetRegistration();updatePairReady(n!=="⌫");};
  $("numberpad").append(b);
 }
}
function resetRegistration(){registerPending=false;safeText($("pair-submit"),loginStep==="password"?"Вход":"Напред");safeText($("pair-error"),"");}
initNumberpad();paintLogin();
$("pin").addEventListener("input",()=>{resetRegistration();updatePairReady(true);});
$("pair-clear").onclick=()=>{if(pairBusy)return;if(loginStep==="password"){loginStep="name";paintLogin();}else{$("pin").value="";resetRegistration();updatePairReady();}syncPairRemote();};
$("pair-form").addEventListener("submit",async e=>{
 e.preventDefault();if(pairBusy)return;const value=$("pin").value,button=$("pair-submit");
 if(!validEntry()){safeText($("pair-error"),loginStep==="name"?"Въведи ID.":"Въведи парола.");return;}
 if(loginStep==="name"){
  loginName=value.trim();loginStep="password";paintLogin();syncPairRemote();return;
 }
 pairBusy=true;button.disabled=true;button.classList.add("checking");button.setAttribute("aria-busy","true");safeText(button,"Проверка…");
 try{const result=await provider.login(loginName,value,registerPending);registerPending=false;$("pin").value="";loginName="";loginStep="name";safeText($("pair-error"),"");await start();if(!result.remembered)status("Браузърът не успя да запомни сесията. При следващо отваряне ще е необходим вход.");}
 catch(err){registerPending=err.registrationRequired===true;safeText($("pair-error"),err.message);if(!registerPending)$("pin").value="";}
 finally{pairBusy=false;button.disabled=false;button.classList.remove("checking");button.removeAttribute("aria-busy");safeText(button,registerPending?"Добави устройство":"Вход");updatePairReady();if(pairRemoteActive())focusPair(button);}
});
function categoryCatalog(data){
 const rows=Array.isArray(data.categories)?data.categories:[];
 if(rows.length)return rows.filter(g=>g&&typeof g.name==="string"&&Array.isArray(g.channel_ids)).map(g=>({id:String(g.id),name:g.name,icons:g.icons||[g.icon].filter(Boolean),ids:new Set(g.channel_ids.map(String))}));
 // Compatibility with a server that has no separate category catalog.
 const byName=new Map();
 for(const c of data.channels||[]){const name=c.category||"Телевизия";if(!byName.has(name))byName.set(name,new Set());byName.get(name).add(String(c.id));}
 return [...byName].map(([name,ids])=>({id:"name:"+name,name,ids}));
}
function providerAllGroup(){
 return state.categories.find(g=>["всички","всички канали","all","all channels"].includes(g.name.trim().toLocaleLowerCase("bg")));
}
function renderCategories(){
 const list=$("categories"),scroll=list.scrollTop,focusKey=document.activeElement?.dataset?.catKey;
 const all=providerAllGroup();
 if(!state.categories.some(g=>g.id===state.category))state.category="";
 if(!state.category&&state.filter!=="favorite"&&all)state.category=all.id;
 const allowed=new Set(state.channels.map(c=>String(c.id)));
 const choices=[{key:"favorite",label:"Любими",count:state.channels.filter(c=>favorites.has(c.id)).length},
  ...(!all?[{key:"all",label:"Всички канали",count:state.channels.length}]:[]),
  ...state.categories.map(g=>({key:"cat:"+g.id,label:g.name,icons:g.icons,count:[...g.ids].filter(id=>allowed.has(id)).length,group:g.id}))];
 const active=state.filter==="favorite"?"favorite":state.category?"cat:"+state.category:"all";
 list.replaceChildren();
 for(const item of choices){
  const b=el("button","category-button"+(active===item.key?" active":""));b.type="button";b.dataset.catKey=item.key;b.setAttribute("aria-pressed",String(active===item.key));
  b.append(assetLogo(item.icons,item.key==="favorite"?"★":item.key==="all"?"▦":item.label.slice(0,2).toUpperCase(),"category-logo"),el("span","cat-name",item.label),el("span","category-count",item.count));
  b.onclick=()=>{state.filter=item.key==="favorite"?"favorite":"all";state.category=item.group||"";renderCategories();$("channels").scrollTop=0;renderChannels();if(state.remote)focusElement($("categories").querySelector(".active"));};
  list.append(b);
 }
 list.scrollTop=scroll;
 safeText($("category-title"),state.filter==="favorite"?"Любими":state.categories.find(g=>g.id===state.category)?.name||"Всички канали");
 if(focusKey)[...list.querySelectorAll("button")].find(b=>b.dataset.catKey===focusKey)?.focus({preventScroll:true});
}
// Keep lazy images mounted in the DOM; detached lazy img nodes may never load on VEWD.
function assetLogo(urls,text,css){
 const box=el("span",css),fallback=el("span","logo-fallback",text);
 box.append(fallback);
 const links=[...new Set((Array.isArray(urls)?urls:[]).filter(u=>typeof u==="string"&&/^https:\/\//i.test(u)))];
 if(!links.length)return box;
 const img=el("img","logo-image");img.alt="";img.referrerPolicy="no-referrer";img.loading="lazy";
 let index=0;
 img.onload=()=>{img.classList.add("ready");fallback.hidden=true;};
 img.onerror=()=>{index++;if(index<links.length){img.src=links[index];}else{img.removeAttribute("src");img.hidden=true;fallback.hidden=false;}};
 box.append(img);img.src=links[0];return box;
}
function logo(c){return assetLogo(c.icons?.length?c.icons:[c.icon],String(c.name||"TV").slice(0,2).toUpperCase(),"channel-logo");}
function renderChannels(){
 const query=state.query.trim().toLocaleLowerCase("bg");
 const group=state.categories.find(g=>g.id===state.category);
 state.filtered=state.channels.filter(c=>(state.filter!=="favorite"||favorites.has(c.id))&&(!group||group.ids.has(String(c.id)))&&(!query||c.name.toLocaleLowerCase("bg").includes(query)||String(c.num??"").includes(query)));
 const list=$("channels"),scroll=list.scrollTop,focusId=document.activeElement?.dataset?.cid;
 list.replaceChildren();safeText($("count"),state.filtered.length+" канала");
 $("list-empty").hidden=state.filtered.length!==0;
 for(const c of state.filtered){
  const b=el("button","channel"+(c.id===state.selected?.id?" selected":"")+(c.id===state.browseChannel?.id?" browsed":""));b.type="button";b.dataset.cid=c.id;b.setAttribute("aria-pressed",String(c.id===state.selected?.id));
  b.append(el("span","channel-num",c.num??"—"),logo(c),el("span","channel-name",c.name));
  if(favorites.has(c.id))b.append(el("span","channel-star","★"));
  if(c.hd)b.append(el("span","channel-hd","HD"));
  b.onfocus=()=>setBrowseChannel(c);
  b.oncontextmenu=e=>handleChannelContext(e,c);
  b.onclick=()=>activateChannel(c);list.append(b);
 }
 list.scrollTop=scroll;
 if(!state.filtered.some(c=>c.id===state.browseChannel?.id)){
  setBrowseChannel(state.filtered.find(c=>c.id===state.selected?.id)||state.filtered[0]||null);
 }else markBrowseChannel();
 if(focusId){const old=[...list.querySelectorAll("button")].find(b=>b.dataset.cid===focusId);old?.focus({preventScroll:true});}
}
function toggleFavorite(c=state.browseChannel){
 if(!c)return;
 const id=c.id,removed=favorites.has(id);
 removed?favorites.delete(id):favorites.add(id);saveFavorites();renderCategories();renderChannels();updateFavoriteDialog();
 const toast=$("favorite-toast");safeText(toast,removed?"Премахнат от Любими":"Добавен в Любими");toast.hidden=false;
 clearTimeout(favoriteToastTimer);favoriteToastTimer=setTimeout(()=>{toast.hidden=true;},1800);
 if(state.remote&&!visibleFocusables().includes(document.activeElement))focusElement($("channels").querySelector("button")||$("categories").querySelector(".active"));
}
function markBrowseChannel(){
 const list=$("channels"),previous=list.querySelector(".browsed"),id=state.browseChannel?.id;
 if(previous&&previous.dataset.cid!==id)previous.classList.remove("browsed");
 if(id&&previous?.dataset.cid!==id){const next=[...list.querySelectorAll("button")].find(row=>row.dataset.cid===id);next?.classList.add("browsed");}
}
function setBrowseChannel(c,immediate=false,force=false){
 if(!force&&state.browseChannel?.id===c?.id){return;}
 if(state.selected&&!state.archiveProgram&&state.browseChannel?.id===state.selected.id&&state.programs.length)playbackGuide={id:state.selected.id,programs:state.programs.slice()};
 clearTimeout(guideTimer);guideTimer=null;guideFocusOnLoad=false;state.guideRequest++;
 state.browseChannel=c;clearGuideState();
 markBrowseChannel();updateNow();
 const container=$("guide-items");
 container.replaceChildren(el("div","guide-empty",c?"Зареждане на програмата…":"Маркирай канал, за да видиш програмата."));
 safeText($("guide-status"),"");
 if(!c){safeText($("guide-date"),"");return;}
 if(immediate){loadGuide(c);return;}
 guideTimer=setTimeout(()=>{guideTimer=null;if(state.browseChannel?.id===c.id)loadGuide(c);},160);
}
function updateNow(){
 const c=state.browseChannel,playing=state.selected;
 safeText($("now-title"),c?c.name:"Избери канал");
 const archiveLabel=c&&c.archived_days!=null?(c.archived_days>0?"Архив: "+c.archived_days+" дни":"Без архив"):"";
 safeText($("now-subtitle"),c?[c.num!=null?"Канал "+c.num:"",c.hd?"HD":"",archiveLabel].filter(Boolean).join(" · "):"");
 $("guide-now").disabled=!c;
 const mode=state.demo?"Демо":state.archiveProgram?"Архив":"На живо";
 $("playing-summary").hidden=!playing;
 safeText($("live-label"),mode);$("live-label").classList.toggle("archive",!!state.archiveProgram);
 safeText($("playing-name"),playing?[playing.name,state.archiveProgram?.title].filter(Boolean).join(" · "):"");
 $("archive-controls").hidden=!playing;$("stop-stream").disabled=!playing;
 safeText($("watch-mode"),mode.toLocaleUpperCase("bg"));$("watch-mode").classList.toggle("archive",!!state.archiveProgram);
 safeText($("watch-channel"),playing?.name||"");safeText($("watch-program"),currentPlayingProgram()?.title||"");updateTransport();
}
function resetPlayback(){
 cancelTimestampSeek();state.request++;state.guideRequest++;clearTimeout(guideTimer);clearTimeout(watchTimer);guideTimer=null;guideFocusOnLoad=false;
 closeFullView(false);exitPointerLock();exitNative();stopVideo();state.selected=null;state.browseChannel=null;state.archiveProgram=null;state.userPaused=false;state.archiveOrigin=null;state.archiveTs=null;state.pausedAt=null;state.transition=null;playbackGuide=null;clearGuideState();state.awaitGesture=false;
 $("program-dialog").hidden=true;$("dialog").hidden=true;$("watch-overlay").hidden=true;
 $("guide-items").replaceChildren(el("div","guide-empty","Маркирай канал, за да видиш програмата."));
 safeText($("guide-date"),"");safeText($("guide-status"),"");$("video-placeholder").hidden=false;status("",false);
 updateNow();
}
async function loadChannels(){
 const data=await api("/api/channels");
 if(state.epoch!==null&&state.epoch!==data.epoch)resetPlayback();
 state.channels=data.channels||[];state.categories=categoryCatalog(data);state.demo=!!data.demo;state.epoch=data.epoch;
 safeText($("status-text"),state.demo?"Демо режим":(provider.savedLogin()||"Акаунт")+" – свързан");
 $("status-dot").classList.toggle("online",!state.demo);
 renderCategories();renderChannels();updateNow();
}
let startBusy=false;
async function start(){
 if(startBusy)return;startBusy=true;
 try{
  const data=await api("/api/status");state.hlsjs=!!data.hlsjs;
  $("pairing").hidden=!!data.paired;$("app").hidden=!data.paired;syncPairRemote();
  if(!data.paired){resetPlayback();setRemote(false);remoteInitialized=false;syncPairRemote();}
  if(data.paired){await loadChannels();if(!remoteInitialized){remoteInitialized=true;setRemote(startupMode.enabled);}}
 }catch(err){
  resetPlayback();$("pairing").hidden=false;$("app").hidden=true;setRemote(false);remoteInitialized=false;syncPairRemote();safeText($("pair-error"),err.message);
 }finally{startBusy=false;}
}
$("refresh").onclick=async()=>{try{await provider.refresh();await start();}catch(err){if(!provider.isConnected()){blankLogin();await start();safeText($("pair-error"),err.message);}else status(err.message);}};
function blankLogin(){loginName="";loginStep="name";paintLogin();}
$("logout").onclick=async()=>{const cleared=provider.logout();blankLogin();await start();if(cleared===false)safeText($("pair-error"),"Браузърът не потвърди изтриването на сесията. Изчисти данните на сайта.");};
// Only the successful device token is remembered, never the entered password.
setInterval(()=>{if(!$("app").hidden&&!provider.isConnected()){blankLogin();start();safeText($("pair-error"),"Сесията изтече. Влез отново.");}},8000);
$("search").addEventListener("input",e=>{state.query=e.target.value;renderChannels()});
function stopVideo(){
 state.mediaReady=false;
 if(state.hls){state.hls.destroy();state.hls=null;}
 video.onerror=null;video.onplaying=null;video.onwaiting=null;
 video.pause();video.removeAttribute("src");video.load();
}
function safePlay(){
 if(state.userPaused)return Promise.resolve();
 const seq=state.request;
 return video.play().then(()=>{if(seq===state.request){state.awaitGesture=false;if(state.userPaused)video.pause();}}).catch(err=>{
  if(seq!==state.request)return;
  if(err.name==="NotAllowedError"){state.awaitGesture=true;noteVideoError("Браузърът изисква потвърждение. Натисни OK за старт.");}
  else if(err.name!=="AbortError")noteVideoError("HTML5 видео: "+(err.name||"грешка"));
 });
}
function noteVideoError(text){state.playbackError=text;status(text)}
let hlsLibraryPromise=null;
function loadLibrary(){
 if(window.Hls)return Promise.resolve(window.Hls);
 if(!state.hlsjs)return Promise.resolve(null);
 if(!hlsLibraryPromise){hlsLibraryPromise=new Promise(resolve=>{
  let script=el("script");script.src="./static/vendor/hls.min.js";script.onload=()=>resolve(window.Hls||null);script.onerror=()=>{state.hlsjs=false;resolve(null);};document.head.appendChild(script);
 })}
 return hlsLibraryPromise;
}
async function playStream(stream,seq){
 if(seq!==state.request)return;
 const url=stream.url,format=stream.format;
 if(Number.isFinite(stream.archiveDelay))state.archiveDelay=stream.archiveDelay;
 let usedFallback=false, triedMP4=false;
 const fallback=async()=>{
  if(seq!==state.request)return;
  if(!usedFallback&&format==="hls"){
   usedFallback=true;
   const H=await loadLibrary();if(seq!==state.request)return;
   if(H&&H.isSupported()){
    stopVideo();state.mode="HLS.js / MSE";bindVideo();
    state.hls=new H({enableWorker:true,lowLatencyMode:false,maxBufferLength:18,backBufferLength:60});
    state.hls.on(H.Events.ERROR,(_,data)=>{if(data.fatal&&seq===state.request){const code=Number(data.response?.code||data.networkDetails?.status||0);state.playbackStage="HLS медия";noteVideoError("HLS.js: "+(data.details||"грешка")+(code?" · HTTP "+code:"")+". Провери връзката и формата на потока.");}});
    state.hls.loadSource(url);state.hls.attachMedia(video);
    state.hls.on(H.Events.MANIFEST_PARSED,()=>{if(seq===state.request)safePlay()});
    return;
   }
  }
  if(stream.fallback&&!triedMP4){triedMP4=true;stopVideo();state.mode="MP4 резервен тест (HLS не тръгна)";bindVideo();video.src=stream.fallback;video.loop=true;safePlay();return;}
  state.playbackStage="HLS/HTML5 декодиране";
  noteVideoError(format==="hls"?(!state.hlsjs?"Адресът на стрийма е получен, но HLS.js не е наличен. Провери GitHub Pages пакета.":"Браузърът не зареди HLS. Провери връзката и формата на потока."):"HTML5 видеото не се възпроизвежда. Провери връзката и формата на потока.");
 };
 const bindVideo=()=>{
  video.onplaying=()=>{if(seq===state.request){status("",false);state.playbackError="Няма";state.awaitGesture=false;state.playbackStage="Гледане";if(state.userPaused)video.pause();updateTransport();}};
  video.onwaiting=()=>{if(seq===state.request)status("Зареждане на видео…")};
  video.onerror=()=>{if(seq===state.request)fallback()};
 };
 video.loop=!!state.demo;
 bindVideo();
 if(format!=="hls"){state.mode="HTML5 MP4";video.src=url;safePlay();return;}
 const native=video.canPlayType("application/vnd.apple.mpegurl")||video.canPlayType("application/x-mpegURL");
 if(native){state.mode="Native HLS";video.src=url;safePlay();}
 else{await fallback();}
}
function activateChannel(c){
 choose(c,null,false);
}
function samePlaying(c,program){
 return !video.ended&&c.id===state.selected?.id&&(program?.start??null)===(state.archiveProgram?.start??null)&&
  (state.playbackError==="—"||state.playbackError==="Няма"||state.awaitGesture);
}
async function choose(c,program=null,keepGuide=false,options={}){
 const same=samePlaying(c,program);
 cancelTimestampSeek();
 if(same&&!options.force){if(!options.automatic){openFullView();if(!program){goLive();}else if(state.userPaused||state.awaitGesture){state.userPaused=false;state.pausedAt=null;safePlay();}showWatchOverlay();}return;}
 const seq=++state.request;
 state.selected=c;state.archiveProgram=program;sliderDragging=false;state.userPaused=!!options.paused;state.archiveOrigin=null;state.archiveTs=program?Math.floor(Number.isFinite(options.ts)?options.ts:program.start+(Number(options.offset)||0)):null;state.pausedAt=state.userPaused?state.archiveTs:null;state.transition=null;playbackGuide=null;lastLiveGuideAt=0;state.archiveDelay=30;seekMessage="";seekMessageUntil=0;state.mode="—";state.playbackError="—";state.awaitGesture=false;state.playbackStage="API за стрийм";
 // Opening or closing the menu never touches playback. Only selecting new content does.
 stopVideo();
 if(options.automatic&&state.browseChannel?.id!==c.id){/* Preserve a different channel being browsed behind the playback. */}
 else if(!keepGuide){
  if(state.browseChannel?.id!==c.id)setBrowseChannel(c,true,true);
  else if(guideTimer){clearTimeout(guideTimer);guideTimer=null;loadGuide(c);}
 }else if(state.browseChannel?.id!==c.id)setBrowseChannel(c,true);
 renderChannels();updateNow();$("video-placeholder").hidden=true;
 markPlayingProgram();
 status("Зареждане на "+(program?program.title:c.name)+"…");
 if(!options.automatic||state.fullView)openFullView();
 if(state.fullView)showWatchOverlay();
 try{const stream=options.stream||await api(streamRoute(c,state.archiveTs));if(seq!==state.request)return;if(program&&stream.programme?.start===program.start){state.archiveProgram=stream.programme;updateNow();markPlayingProgram();}state.playbackStage="Стрийм адресът е получен";await playStream(stream,seq);}
 catch(err){if(seq===state.request)noteVideoError(err.message);}
}
function formatTime(n){try{return new Date(n*1000).toLocaleTimeString("bg-BG",{hour:"2-digit",minute:"2-digit"})}catch{return "—"}}
function clearGuideState(){
 guideDays=new Map();guidePending=new Set();guideStarted=false;guideMin=0;guideMax=0;guideBusy.back=false;guideBusy.forward=false;guideScrollPause=0;
 guideBaseDate=new Date();guideBaseDate.setHours(12,0,0,0);
 state.programs=[];state.guideDate="";
}
function dateForOffset(offset){const date=new Date(guideBaseDate||Date.now());date.setHours(12,0,0,0);date.setDate(date.getDate()+offset);return date;}
function localDateKey(date){return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");}
function maxPastDays(){return Math.max(0,Math.min(365,state.browseChannel?.archived_days??(state.demo?7:30)));}
function dayLabel(key){
 const date=new Date(key+"T12:00:00");
 const prefix=key===localDateKey(dateForOffset(0))?"Днес · ":key===localDateKey(dateForOffset(-1))?"Вчера · ":key===localDateKey(dateForOffset(1))?"Утре · ":"";
 return prefix+date.toLocaleDateString("bg-BG",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
}
function scrollToProgram(list,row){guideScrollPause=Date.now()+150;list.scrollTop=Math.max(0,list.scrollTop+row.getBoundingClientRect().top-list.getBoundingClientRect().top-4);}
function guideNow(){const list=$("guide-items"),row=list.querySelector(".current")||list.querySelector(".upcoming")||list.querySelector(".channel-info-row");if(row){scrollToProgram(list,row);focusElement(row);}}
function updateFavoriteDialog(){
 const c=state.detailChannel,added=!!c&&favorites.has(c.id),b=$("program-favorite");
 safeText(b,added?"★ Премахни от Любими":"☆ Добави в Любими");
 b.setAttribute("aria-pressed",String(added));b.disabled=!c;
}
function openProgram(p,button,c=state.browseChannel,fromWatch=false){
 if(!c)return;state.detailFromWatch=fromWatch;
 state.programFocus=button;state.detailProgram=p;state.detailChannel=c;
 const now=Date.now()/1000,current=!!p&&p.start<=now&&p.end>now;
 safeText($("program-detail-title"),p?.title||c.name);
 safeText($("program-detail-time"),p?formatTime(p.start)+(p.end>p.start?" – "+formatTime(p.end):"")+" · "+c.name:"");$("program-detail-time").hidden=!p;
 safeText($("program-detail-description"),p?(p.description||"Няма допълнителна информация за това предаване."):"Програмата на канала не е налична.");
 safeText($("program-availability"),p?(p.can_play_archive?"Наличен архив":p.start>now?"Предстоящо предаване":"Архивът не е потвърден от доставчика."):"");$("program-availability").hidden=!p;
 $("play-archive").hidden=!p?.can_play_archive;$("program-live").hidden=!fromWatch&&!!p&&!current;$("program-dialog").hidden=false;updateFavoriteDialog();
 focusElement(current?$("program-live"):p?.can_play_archive?$("play-archive"):$("program-favorite"));
}
function markPlayingProgram(){
 for(const row of $("guide-items").querySelectorAll("button")){
  const playing=state.browseChannel?.id===state.selected?.id&&(state.archiveProgram?Number(row.dataset.ts)===state.archiveProgram.start:row.classList.contains("current"));
  row.classList.toggle("playing-program",playing);
 }
}
$("program-favorite").onclick=()=>{if(state.detailChannel){toggleFavorite(state.detailChannel);focusElement($("program-favorite"));}};
$("close-program").onclick=()=>{
 $("program-dialog").hidden=true;infoRequest++;
 if(state.detailFromWatch){state.detailFromWatch=false;if(state.fullView){videoWrap.focus({preventScroll:true});showWatchOverlay();}return;}
 const list=$("guide-items"),restored=state.programFocus?.isConnected?state.programFocus:[...list.querySelectorAll("button")].find(b=>b.dataset.ts===state.programFocus?.dataset?.ts&&state.browseChannel?.id===state.detailChannel?.id);
 focusElement(restored||list.querySelector(".current")||$("channels").querySelector(".browsed")||$("categories").querySelector(".active"));
};
function programRow(p,now){
 const current=p.start<=now&&p.end>now,past=(p.end||p.start)<=now&&!current;
 const b=el("button","program-row"+(current?" current":past?" past":" upcoming"));b.type="button";b.dataset.ts=String(p.start);
 const when=el("time","",formatTime(p.start));if(p.end>p.start)when.append(el("span","program-end",formatTime(p.end)));
 b.append(when,el("strong","",p.title));
 if(current){
  b.append(el("span","program-tag","НА ЖИВО"));
  const track=el("span","progress-track"),fill=el("span","progress-fill");track.append(fill);b.append(track);
  fill.style.width=Math.max(0,Math.min(100,(now-p.start)/(p.end-p.start)*100))+"%";
 }else if(p.can_play_archive)b.append(el("span","program-tag archive-tag","▶ Архив"));
 b.onclick=()=>{const c=state.browseChannel;if(!c)return;const now=Date.now()/1000,live=p.start<=now&&p.end>now;
  if(live)choose(c,null,true);
  else if(p.start<=now&&p.can_play_archive)choose(c,p,true);
  else openProgram(p,b);
 };
 return b;
}
function renderGuide(initial=false){
 const list=$("guide-items"),now=Date.now()/1000,priorScroll=list.scrollTop,priorHeight=list.scrollHeight||0;
 const priorFocus=document.activeElement?.dataset?.ts;
 const visible=[...list.querySelectorAll("button")].find(r=>isVisibleRow(r));
 const anchorTS=visible?.dataset?.ts,anchorTop=visible?.getBoundingClientRect().top;
 const sections=new Map(),seen=new Set();
 // Separate real calendar dates, even if a provider response includes a programme crossing midnight.
 for(const [offset,data] of [...guideDays.entries()].sort((a,b)=>a[0]-b[0])){
  const key=localDateKey(dateForOffset(offset));
  if(!sections.has(key))sections.set(key,{programs:[],error:data.error});
  for(const p of data.programs){
   const id=String(p.start);if(seen.has(id))continue;seen.add(id);
   const actual=localDateKey(new Date(p.start*1000));
   if(!sections.has(actual))sections.set(actual,{programs:[],error:false});
   sections.get(actual).programs.push(p);
  }
 }
 state.programs=[];list.replaceChildren();
 for(const [key,data] of [...sections.entries()].sort((a,b)=>a[0].localeCompare(b[0]))){
  const section=el("section","guide-day-section");section.dataset.date=key;
  section.append(el("h3","guide-day",dayLabel(key)));
  const rows=data.programs.sort((a,b)=>a.start-b.start);
  if(!rows.length)section.append(el("div","guide-day-empty",data.error?"Програмата не е достъпна.":"Няма предавания."));
  for(const p of rows){state.programs.push(p);section.append(programRow(p,now));}
  list.append(section);
 }
 // Even a channel without usable EPG must have a remote-accessible favourites action.
 if(!state.programs.some(p=>p.start>now||p.end>now||!p.can_play_archive)){
  const info=el("button","program-row channel-info-row","Информация за канала");info.type="button";info.dataset.ts="info";info.onclick=()=>openProgram(null,info);list.append(info);
 }
 if(state.archiveProgram&&state.browseChannel?.id===state.selected?.id){
  const updated=state.programs.find(p=>p.start===state.archiveProgram.start&&p.end>p.start);
  if(updated&&state.archiveProgram.end<=state.archiveProgram.start){state.archiveProgram=updated;updateNow();}
 }
 markPlayingProgram();updateTransport();
 safeText($("guide-date"),guideDays.size>1?"Непрекъсната програма":dayLabel(localDateKey(dateForOffset(0))));
 safeText($("guide-status"),guidePending.size?"Зареждане…":state.programs.length+" предавания");
 guideScrollPause=Date.now()+150;
 if(initial){
  list.scrollTop=0;const anchor=list.querySelector(".current")||list.querySelector(".upcoming");
  if(anchor)scrollToProgram(list,anchor);
 }else{
  const anchor=[...list.querySelectorAll("button")].find(r=>r.dataset.ts===anchorTS);
  list.scrollTop=priorScroll;
  if(anchor&&anchorTop!=null)list.scrollTop=Math.max(0,priorScroll+anchor.getBoundingClientRect().top-anchorTop);
  else if(guideMin<0&&priorScroll>0)list.scrollTop=Math.max(0,priorScroll+Math.max(0,(list.scrollHeight||0)-priorHeight));
  if(priorFocus){const focused=[...list.querySelectorAll("button")].find(r=>r.dataset.ts===priorFocus);focused?.focus({preventScroll:true});}
 }
 if(guideFocusOnLoad&&!state.fullView&&ownerList(document.activeElement)?.id==="channels"){
  focusElement(list.querySelector(".playing-program")||list.querySelector(".current")||list.querySelector("button"));
  guideFocusOnLoad=false;
 }
}
async function fetchGuideDay(c,offset,seq,initial=false){
 if(seq!==state.guideRequest||guidePending.has(offset)||guideDays.has(offset))return false;
 guidePending.add(offset);safeText($("guide-status"),"Зареждане…");
 const date=localDateKey(dateForOffset(offset));let data;
 try{
  const response=await api("/api/guide/"+encodeURIComponent(c.id)+"?date="+encodeURIComponent(date));
  data={programs:(response.programs||[]).filter(p=>Number.isFinite(p.start)&&p.start>0).sort((a,b)=>a.start-b.start),error:false};
 }catch{data={programs:[],error:true};}
 if(seq!==state.guideRequest||state.browseChannel?.id!==c.id)return false;
 guidePending.delete(offset);guideDays.set(offset,data);
 renderGuide(initial);return true;
}
async function extendGuide(direction,focusEdge=false){
 const c=state.browseChannel,seq=state.guideRequest;
 if(!c||!guideStarted||!guideDays.size)return;
 const key=direction<0?"back":"forward",offset=direction<0?guideMin-1:guideMax+1;
 if(guideBusy[key]||offset< -maxPastDays()||offset>7)return;
 const previousTS=document.activeElement?.dataset?.ts;
 guideBusy[key]=true;
 if(direction<0)guideMin=offset;else guideMax=offset;
 const success=await fetchGuideDay(c,offset,seq);
 if(seq!==state.guideRequest)return;
 guideBusy[key]=false;
 if(success&&focusEdge&&!state.fullView&&document.activeElement?.dataset?.ts===previousTS){
  const buttons=listButtons($("guide-items")),index=buttons.findIndex(b=>b.dataset.ts===previousTS);
  const target=buttons[index+(direction<0?-1:1)];if(target)focusElement(target);
 }
}
async function loadGuide(c){
 if(guideStarted||state.browseChannel?.id!==c.id)return;
 guideStarted=true;const seq=state.guideRequest;
 await fetchGuideDay(c,0,seq,true);
 if(seq!==state.guideRequest)return;
 // Neighbouring days are prefetched in the same list. Older days are added only as needed.
 extendGuide(-1);extendGuide(1);
}
$("guide-now").onclick=guideNow;
$("guide-items").addEventListener("scroll",()=>{
 const list=$("guide-items");if(state.fullView||Date.now()<guideScrollPause||!guideDays.size)return;
 const remaining=list.scrollHeight-list.clientHeight-list.scrollTop;
 if(list.scrollTop<65)extendGuide(-1);
 if(remaining<65)extendGuide(1);
});
$("play-archive").onclick=()=>{const p=state.detailProgram,c=state.detailChannel;$("close-program").click();if(c&&p?.can_play_archive)choose(c,p,true,{force:true});};
$("program-live").onclick=()=>{const c=state.detailChannel;$("close-program").click();if(c)choose(c,null,true,{force:true});};
// The media element is the source of truth for available positions. Never synthesize signed URLs.
function currentPlayingProgram(){
 if(state.archiveProgram)return state.archiveProgram;
 if(!state.selected)return null;
 const now=Date.now()/1000;
 const current=p=>p.start<=now&&p.end>now;
 return (state.browseChannel?.id===state.selected.id?state.programs.find(current):null)||(playbackGuide?.id===state.selected.id?playbackGuide.programs.find(current):null)||null;
}
function seekNote(message){seekMessage=message;seekMessageUntil=Date.now()+5000;updateTransport();if(state.fullView)showWatchOverlay();}
function streamRoute(c,ts){return "/api/stream/"+encodeURIComponent(c.id)+(ts!=null?"?ts="+encodeURIComponent(Math.floor(ts)):"");}
function nowSeconds(){return Date.now()/1000;}
function playbackTimestamp(){
 if(state.seekPlan)return state.seekPlan.ts;
 if(state.userPaused&&Number.isFinite(state.pausedAt))return state.pausedAt;
 const current=Number(video.currentTime)||0;
 if(state.archiveProgram&&Number.isFinite(state.archiveTs)){
  return state.archiveTs+(state.archiveOrigin===null?0:Math.max(0,current-state.archiveOrigin));
 }
 const ranges=transport.ranges(video),edge=ranges[ranges.length-1]?.end;
 return nowSeconds()-(Number.isFinite(edge)?Math.max(0,edge-current):0);
}
function programmeTimeline(){
 const p=currentPlayingProgram(),now=nowSeconds();
 if(!p||!Number.isFinite(p.start))return null;
 const known=Number.isFinite(p.end)&&p.end>p.start;
 if(!known&&!state.archiveProgram)return null;
 const position=Math.max(0,playbackTimestamp()-p.start),length=known?p.end-p.start:null;
 return {p,length,limit:known?Math.max(0,Math.min(p.end,now)-p.start):null,position:known?Math.min(length,position):position};
}
function updateTransport(){
 const selected=!!state.selected,rs=selected?transport.ranges(video):[],lo=rs[0]?.start,hi=rs[rs.length-1]?.end,available=rs.length>0&&hi-lo>.25;
 const current=Number(video.currentTime)||0,slider=$("watch-slider"),timeline=selected?programmeTimeline():null;
 const paused=state.userPaused;
 safeText($("watch-pause"),paused?"▶ Пусни":"Ⅱ Пауза");safeText($("play-pause"),paused?"Пусни":"Пауза");
 $("watch-stop").hidden=!paused||!selected;
 $("watch-pause").disabled=!selected;$("play-pause").disabled=!selected;
 for(const id of ["watch-back","watch-forward","seek-back","seek-forward"])$(id).disabled=!selected;
 $("watch-live").disabled=!selected;$("return-live").disabled=!selected;
 const canSeek=!!timeline&&timeline.length!==null&&(timeline.p.can_play_archive||state.archiveProgram||available);
 slider.disabled=timeline? !canSeek : !available;
 if(timeline&&timeline.length!==null){
  const scale=transport.programmeScale(timeline.length,timeline.limit,sliderDragging?Number(slider.value):timeline.position);
  slider.min="0";slider.max=String(scale.max);slider.value=String(scale.value);
  safeText($("watch-position"),transport.format(scale.value));
  safeText($("watch-duration"),transport.format(timeline.length));
 }else if(timeline){
  if(!sliderDragging){slider.min="0";slider.max="1";slider.value="0";}
  safeText($("watch-position"),transport.format(timeline.position));
  safeText($("watch-duration"),"—");
 }else{
  if(!sliderDragging){slider.min=available?String(lo):"0";slider.max=available?String(hi):"1";slider.value=available?String(Math.max(lo,Math.min(hi,current))):"0";}
  const position=sliderDragging?Number(slider.value):current;
  safeText($("watch-position"),available?(hi-position<=2?"На живо":"−"+transport.format(hi-position)):"—");
  safeText($("watch-duration"),available?transport.format(hi-lo):"—");
 }
 const message=Date.now()<seekMessageUntil?seekMessage:state.seekPlan?"Превъртане до "+formatTime(state.seekPlan.ts)+"…":timeline?(timeline.length===null?"Архив · липсва краен час в програмата. Стрелките проверяват позицията.":timeline.p.can_play_archive||state.archiveProgram?"Програма · превъртане в достъпния архив":"Програма · превъртане само в наличния HLS прозорец"):available?"HLS прозорец · няма данни за предаването":"Превъртането не е налично за този поток";
 safeText($("watch-seek-note"),message);
 safeText($("watch-program"),timeline?.p.title||currentPlayingProgram()?.title||"");
}
function seekTo(t,direction=0){
 const rs=transport.ranges(video),target=transport.target(rs,t,direction);
 if(target===null){seekNote("Потокът не предоставя достъпна позиция за превъртане.");return false;}
 try{video.currentTime=target;updateTransport();if(state.fullView)showWatchOverlay();return true;}catch{seekNote("Превъртането не е налично.");return false;}
}
function togglePause(){
 if(!state.selected)return;
 if(state.userPaused||state.awaitGesture){
  const wasPaused=state.userPaused,pausedAt=state.pausedAt;
  state.userPaused=false;state.pausedAt=null;
  const rs=transport.ranges(video),current=Number(video.currentTime)||0;
  // Recover a position evicted by the short sliding HLS window after a long pause.
  if(wasPaused&&Number.isFinite(pausedAt)&&!state.archiveProgram&&nowSeconds()-pausedAt>Math.max(30,(rs[rs.length-1]?.end||0)-(rs[0]?.start||0))+5&&currentPlayingProgram()?.can_play_archive){queueTimestampSeek(pausedAt,true);}
  else if(wasPaused&&Number.isFinite(pausedAt)&&state.archiveProgram&&rs.length&&current<rs[0].start){queueTimestampSeek(pausedAt,true);}
  else safePlay();
 }else{state.pausedAt=playbackTimestamp();state.userPaused=true;video.pause();}
 updateTransport();if(state.fullView)showWatchOverlay();
}
function stopStream(){
 if(!state.selected)return;
 cancelTimestampSeek();state.request++;infoRequest++;state.transition=null;state.archiveTs=null;state.pausedAt=null;state.archiveOrigin=null;state.userPaused=false;state.awaitGesture=false;
 state.selected=null;state.archiveProgram=null;playbackGuide=null;sliderDragging=false;seekMessage="";seekMessageUntil=0;
 $("program-dialog").hidden=true;state.detailFromWatch=false;closeFullView();stopVideo();
 $("video-placeholder").hidden=true;status("",false);renderChannels();markPlayingProgram();updateNow();
}
$("stop-stream").onclick=stopStream;$("watch-stop").onclick=stopStream;
function goLive(){
 const c=state.selected;if(!c)return;
 cancelTimestampSeek();
 if(state.archiveProgram){choose(c,null,true);return;}
 const rs=transport.ranges(video);
 if(rs.length){seekTo(rs[rs.length-1].end,1);state.userPaused=false;state.pausedAt=null;safePlay();updateTransport();}else if(state.userPaused||state.awaitGesture){choose(c,null,true,{force:true});}else seekNote("Вече гледаш на живо.");
}
async function adjacentProgram(direction,offset=null){
 const c=state.selected,p=state.archiveProgram,seq=state.request;
 if(!c||!p||state.transition)return;
 const marker={};state.transition=marker;
 try{
  // Resolve actual neighboring EPG entries, including midnight, independently of the browsed channel.
  const boundary=direction>0?Math.max(p.start,p.end):p.start;
  const keys=[localDateKey(new Date((boundary-1)*1000)),localDateKey(new Date((boundary+1)*1000)),localDateKey(new Date((boundary+direction*86400)*1000))];
  const rows=new Map();
  if(state.browseChannel?.id===c.id)for(const item of state.programs)rows.set(item.start,item);
  for(const date of new Set(keys)){
   try{const data=await api("/api/guide/"+encodeURIComponent(c.id)+"?date="+encodeURIComponent(date));for(const item of data.programs||[])rows.set(item.start,item);}catch{}
   if(seq!==state.request||state.transition!==marker)return;
  }
  const next=[...rows.values()].filter(item=>direction>0?item.start>p.start:item.start<p.start).sort((a,b)=>direction*(a.start-b.start))[0];
  const now=Date.now()/1000;
  if(direction>0&&((next&&next.start<=now&&next.end>now)||(!next&&p.end>=now-2&&p.end>p.start))){
   await choose(c,null,true,{automatic:true,paused:state.userPaused});return;
  }
  // Do not skip unentitled or missing intervening programmes, or invent a request timestamp.
  if(!next||!next.can_play_archive||next.start>now||(direction>0&&p.end>p.start&&Math.abs(next.start-p.end)>120)||(direction<0&&next.end>next.start&&Math.abs(p.start-next.end)>120)){
   seekNote(direction>0?"Следващото предаване не е достъпно в архива.":"Предишното предаване не е достъпно в архива.");return;
  }
  const position=direction<0?Math.max(0,next.end-next.start+(offset||0)):Math.max(0,offset||0);
  await choose(c,next,true,{automatic:true,offset:position,paused:state.userPaused});
 }finally{if(state.transition===marker)state.transition=null;}
}
// Keep a fixed origin for the requested timestamp; the 30-second seekable window may move.
function updateArchivePosition(){
 if(!state.selected||!state.archiveProgram||!state.mediaReady||state.playbackStage==="API за стрийм")return;
 if(state.archiveOrigin===null){
  const rs=transport.ranges(video);
  if(rs.length)state.archiveOrigin=rs[0].start;
  else if(!video.paused&&Number.isFinite(video.currentTime)&&video.currentTime>0)state.archiveOrigin=video.currentTime;
 }
}
function cancelTimestampSeek(){
 clearTimeout(seekTimer);seekTimer=null;state.seekPlan=null;
}
function containsTimestamp(p,ts){return p&&Number.isFinite(p.start)&&Number.isFinite(p.end)&&p.start<=ts&&ts<p.end;}
async function programForTimestamp(c,ts,plan){
 const direct=state.archiveProgram;
 if(containsTimestamp(direct,ts))return direct;
 const seen=state.browseChannel?.id===c.id?state.programs:playbackGuide?.id===c.id?playbackGuide.programs:[];
 const known=seen.find(p=>containsTimestamp(p,ts));if(known)return known;
 const previous=new Date(ts*1000);previous.setDate(previous.getDate()-1);
 for(const date of new Set([localDateKey(new Date(ts*1000)),localDateKey(previous)])){
  try{const data=await api("/api/guide/"+encodeURIComponent(c.id)+"?date="+encodeURIComponent(date));if(state.seekPlan!==plan)return null;
   const p=(data.programs||[]).find(p=>containsTimestamp(p,ts));if(p)return p;
  }catch{}
 }
 return null;
}
function queueTimestampSeek(ts,immediate=false){
 if(!state.selected||!Number.isFinite(ts))return;
 clearTimeout(seekTimer);state.transition=null;completedRequest=-1;
 state.seekPlan={ts:Math.floor(Math.min(nowSeconds(),ts)),channel:state.selected,request:state.request};
 seekMessage="";seekMessageUntil=0;updateTransport();if(state.fullView)showWatchOverlay();
 if(immediate)return flushTimestampSeek();
 // Holding the remote accumulates the target. Fetch once when input stops.
 seekTimer=setTimeout(flushTimestampSeek,600);
}
async function flushTimestampSeek(){
 clearTimeout(seekTimer);seekTimer=null;
 const plan=state.seekPlan;if(!plan||plan.busy)return;plan.busy=true;
 const {channel:c,ts,request:seq}=plan;
 const valid=()=>state.seekPlan===plan&&state.request===seq&&state.selected?.id===c.id;
 try{
  // Close to the live edge (including the provider's archive delay), use the live stream.
  if(ts>=nowSeconds()-Math.max(1,state.archiveDelay)&&state.archiveProgram){
   if(valid())choose(c,null,true,{automatic:true,paused:state.userPaused});return;
  }
  const rs=transport.ranges(video),current=Number(video.currentTime)||0;
  const mediaTarget=state.archiveProgram&&state.archiveOrigin!==null?state.archiveOrigin+ts-state.archiveTs:rs.length?rs[rs.length-1].end+ts-nowSeconds():NaN;
  const local=rs.some(r=>mediaTarget>=r.start&&mediaTarget<r.end-.15);
  if(local&&(!state.archiveProgram||(ts>=state.archiveTs&&containsTimestamp(state.archiveProgram,ts)))){
   if(valid()){state.seekPlan=null;if(state.userPaused)state.pausedAt=ts;seekTo(mediaTarget);if(!state.userPaused&&video.paused)safePlay();}return;
  }
  if(!state.archiveProgram&&ts>=nowSeconds()-Math.max(1,state.archiveDelay)){
   if(valid()){state.seekPlan=null;if(rs.length){if(state.userPaused)state.pausedAt=ts;seekTo(mediaTarget);if(!state.userPaused&&video.paused)safePlay();}else seekNote("Вече гледаш на живо.");}return;
  }
  // The provider independently validates the target against its authorized channel schedule.
  // A fresh returned programme may have an end even when the displayed EPG row was incomplete.
  const stream=await api(streamRoute(c,ts));if(!valid())return;
  const p=stream.programme||await programForTimestamp(c,ts,plan);if(!valid())return;
  if(!p?.can_play_archive){state.seekPlan=null;if(!state.userPaused&&video.paused)safePlay();seekNote("Тази позиция не е потвърдена в архива.");return;}
  await choose(c,p,true,{automatic:true,force:true,ts,paused:state.userPaused,stream});
 }catch(err){
  if(valid()){state.seekPlan=null;if(!state.userPaused&&video.paused)safePlay();seekNote("Превъртането е отказано: "+(err.message||"грешка"));}
 }finally{
  if(valid()){state.seekPlan=null;updateTransport();}
 }
}
function seekBy(delta){
 if(!state.selected||!delta)return;
 updateArchivePosition();
 const current=Number(video.currentTime)||0,rs=transport.ranges(video),target=current+delta;
 // In live mode keep an exact in-buffer 20/60s seek local. Outside that window use the official timestamp route.
 if(!state.archiveProgram&&!state.seekPlan&&rs.some(r=>target>=r.start&&target<r.end-.15)){
  if(state.userPaused&&Number.isFinite(state.pausedAt))state.pausedAt+=delta;
  seekTo(target,Math.sign(delta));return;
 }
 if(state.archiveProgram||currentPlayingProgram()?.can_play_archive||(!currentPlayingProgram()&&state.selected.archived_days>0)||state.seekPlan){
  queueTimestampSeek(playbackTimestamp()+delta);return;
 }
 seekTo(target,Math.sign(delta));
}
$("return-live").onclick=$("watch-live").onclick=goLive;
$("play-pause").onclick=$("watch-pause").onclick=togglePause;
$("seek-back").onclick=$("watch-back").onclick=()=>seekBy(-20);
$("seek-forward").onclick=$("watch-forward").onclick=()=>seekBy(20);
$("watch-slider").addEventListener("input",()=>{sliderDragging=true;updateTransport();showWatchOverlay();});
$("watch-slider").addEventListener("change",()=>{const t=Number($("watch-slider").value),timeline=programmeTimeline();sliderDragging=false;if(timeline&&timeline.length!==null)queueTimestampSeek(timeline.p.start+transport.programmeScale(timeline.length,timeline.limit,t).value,true);else if(!timeline)seekTo(t);});
$("watch-slider").addEventListener("pointercancel",()=>{sliderDragging=false;updateTransport();showWatchOverlay();});
for(const event of ["loadedmetadata","durationchange","progress","timeupdate","seeked","play","pause","playing"])video.addEventListener(event,()=>{
 if(event==="loadedmetadata"||event==="playing")state.mediaReady=true;
 updateArchivePosition();updateTransport();
 const p=state.archiveProgram;
 if(event==="timeupdate"&&p&&state.archiveOrigin!==null&&!state.seekPlan&&!state.userPaused&&!state.transition&&p.end>p.start&&playbackTimestamp()>=p.end)advanceArchive();
});
let completedRequest=-1;
function advanceArchive(){if(!state.archiveProgram||!state.mediaReady||completedRequest===state.request||state.transition)return;completedRequest=state.request;adjacentProgram(1);}
video.addEventListener("ended",()=>{if(state.archiveProgram&&playbackTimestamp()>=state.archiveProgram.end-3)advanceArchive();else if(state.archiveProgram)seekNote("Потокът приключи преди края на предаването.");});
async function ensureLiveGuide(){
 if(!state.selected||state.archiveProgram||currentPlayingProgram()||liveGuideTask||Date.now()-lastLiveGuideAt<30000)return;
 const c=state.selected,seq=state.request,task={};liveGuideTask=task;lastLiveGuideAt=Date.now();
 try{
  const result=await api("/api/guide/"+encodeURIComponent(c.id)+"?date="+encodeURIComponent(localDateKey(new Date())));
  if(seq===state.request&&state.selected?.id===c.id){playbackGuide={id:c.id,programs:result.programs||[]};updateTransport();}
 }catch{}finally{if(liveGuideTask===task)liveGuideTask=null;}
}
setInterval(()=>{if(state.selected){updateArchivePosition();updateTransport();ensureLiveGuide();}},1000);
async function togglePlayingInfo(){
 if(!$("program-dialog").hidden||infoLoading)return;
 if(!state.selected)return;
 const c=state.selected,seq=state.request,ticket=++infoRequest;let p=currentPlayingProgram();
 if(!p){
  infoLoading=true;
  try{const data=await api("/api/guide/"+encodeURIComponent(c.id)+"?date="+encodeURIComponent(localDateKey(new Date())));if(seq!==state.request||ticket!==infoRequest||!state.fullView)return;playbackGuide={id:c.id,programs:data.programs||[]};p=currentPlayingProgram();}catch{}finally{if(ticket===infoRequest)infoLoading=false;}
 }
 if(state.fullView&&seq===state.request&&ticket===infoRequest){clearTimeout(watchTimer);$("watch-overlay").hidden=true;$("watch-tools").hidden=true;openProgram(p,null,c,true);}
}
// The video is permanently mounted behind the menu. Native fullscreen applies to the app,
 // not just the video, so opening the guide works even while the browser is fullscreen.
const videoWrap=$("video-wrap"),app=$("app");
let nativeWasActive=false,nativePending=false,nativeAttempt=0,nativeTimer=null,nativeGeneration=0;
let nativeStatus="Не е заявен",pointerStatus="Не е заявен",pointerLockTimer=null,pointerLockVerified=false;
function fullscreenElement(){return document.fullscreenElement||document.webkitFullscreenElement||document.webkitCurrentFullScreenElement||(document.webkitIsFullScreen?document.documentElement:null);}
function appFullscreen(){const actual=fullscreenElement();return actual===app||actual===document.documentElement;}
function fullscreenCandidates(){
 const result=[];
 // Some embedded engines permit fullscreen only on the document root; others on the app element.
 for(const target of [document.documentElement,app]){
  const used=new Set();
  for(const name of ["requestFullscreen","webkitRequestFullscreen","webkitRequestFullScreen"]){
   if(typeof target[name]==="function"&&!used.has(target[name])){used.add(target[name]);result.push({target,name});}
  }
 }
 return result;
}
function reportBrowserTest(text){const node=$("browser-test-status");safeText(node,text);node.hidden=false;}
function refreshBrowserDiagnostics(){
 const full=$("diag-fullscreen"),ptr=$("diag-pointerlock");
 if(full)safeText(full,appFullscreen()?"Активен (приложение)":nativeStatus);
 if(ptr)safeText(ptr,pointerLocked()?"Заключен":pointerStatus);
 const button=$("test-pointerlock");button.hidden=!state.remote||!pointerLockRequest();
 safeText(button,pointerLocked()?"Освободи курсора":"Заключи курсора");
}
function nativeFailure(generation,message){
 if(generation!==nativeGeneration||appFullscreen())return;
 clearTimeout(nativeTimer);nativePending=false;nativeStatus=message;refreshBrowserDiagnostics();
 if(!$("dialog").hidden)reportBrowserTest(message+". Остава режимът в прозореца на браузъра.");
}
function tryNativeFullscreen(){
 if(appFullscreen()){nativeStatus="Активен";refreshBrowserDiagnostics();return;}
 if(nativePending)return;
 const candidates=fullscreenCandidates();
 if(!candidates.length){nativeStatus="API не е наличен";refreshBrowserDiagnostics();if(!$("dialog").hidden)reportBrowserTest("Браузърът не предоставя режим на цял екран за страницата.");return;}
 const {target,name}=candidates[nativeAttempt++%candidates.length],generation=++nativeGeneration;
 nativePending=true;nativeStatus="Заявка: "+name;refreshBrowserDiagnostics();
 // This must run synchronously inside the OK/click event, before requesting a stream.
 try{
  let result;
  if(name==="requestFullscreen"){
   try{result=target[name]({navigationUI:"hide"});}catch(err){if(err?.name!=="TypeError")throw err;result=target[name]();}
  }else result=target[name]();
  Promise.resolve(result).then(()=>{if(appFullscreen())handleFullscreenChange();},err=>nativeFailure(generation,"Отказ: "+(err?.name||"fullscreen")));
  if(nativePending)nativeTimer=setTimeout(()=>{if(appFullscreen())handleFullscreenChange();else nativeFailure(generation,"Не е потвърден цял екран");},1000);
 }catch(err){nativeFailure(generation,"Отказ: "+(err?.name||"fullscreen"));}
}
function exitNative(){
 nativeGeneration++;nativePending=false;clearTimeout(nativeTimer);
 const exit=document.exitFullscreen||document.webkitExitFullscreen||document.webkitCancelFullScreen;
 if(appFullscreen()&&exit){try{Promise.resolve(exit.call(document)).catch(()=>{});}catch{}}
}
// Pointer Lock is experimental on embedded browsers. It is never required for navigation.
// A user can test it in diagnostics; release automatically if no directional input arrives.
function pointerLockRequest(){return app.requestPointerLock||app.webkitRequestPointerLock||app.mozRequestPointerLock;}
function pointerLocked(){return (document.pointerLockElement||document.webkitPointerLockElement||document.mozPointerLockElement)===app;}
function exitPointerLock(){
 clearTimeout(pointerLockTimer);pointerLockVerified=false;
 const exit=document.exitPointerLock||document.webkitExitPointerLock||document.mozExitPointerLock;
 if(pointerLocked()&&exit){try{exit.call(document);}catch{}}
}
function confirmPointerNavigation(){if(pointerLocked()&&!pointerLockVerified){pointerLockVerified=true;clearTimeout(pointerLockTimer);}}
function handlePointerLockChange(){
 resetMotion(true);clearTimeout(pointerLockTimer);pointerLockVerified=false;
 if(pointerLocked()){
  pointerStatus="Заключен";reportBrowserTest("Тествай стрелките. Ако няма движение, курсорът се освобождава след 8 секунди.");
  pointerLockTimer=setTimeout(()=>{if(pointerLocked()&&!pointerLockVerified){exitPointerLock();reportBrowserTest("Курсорът е освободен: не са получени посоки.");}},8000);
 }else{pointerStatus="Свободен";}
 refreshBrowserDiagnostics();
}
function pointerLockFailure(){pointerStatus="Отказан / неподдържан";refreshBrowserDiagnostics();reportBrowserTest("Заключването не е налично. Дистанционното остава в нормален режим.");}
for(const name of ["pointerlockchange","webkitpointerlockchange","mozpointerlockchange"])document.addEventListener(name,handlePointerLockChange);
for(const name of ["pointerlockerror","webkitpointerlockerror","mozpointerlockerror"])document.addEventListener(name,pointerLockFailure);
$("test-pointerlock").onclick=()=>{
 if(pointerLocked()){exitPointerLock();return;}
 const request=pointerLockRequest();if(!state.remote||!request)return;
 pointerStatus="Заявка";refreshBrowserDiagnostics();
 try{Promise.resolve(request.call(app)).catch(pointerLockFailure);}catch{pointerLockFailure();}
};
$("test-fullscreen").onclick=()=>{tryNativeFullscreen();if(appFullscreen())reportBrowserTest("Нативният цял екран е активен.");};
function showWatchOverlay(){
 if(!state.fullView||!$("program-dialog").hidden)return;
 clearTimeout(watchTimer);$("watch-overlay").hidden=false;$("watch-tools").hidden=true;updateTransport();
 if(!state.userPaused&&!sliderDragging)watchTimer=setTimeout(()=>{if(state.fullView&&!state.userPaused&&!sliderDragging){$("watch-overlay").hidden=true;$("watch-tools").hidden=false;}},5000);
}
function openFullView(){
 if(!state.selected||state.fullView)return;
 state.fullView=true;$("program-dialog").hidden=true;state.detailFromWatch=false;$("dialog").hidden=true;
 $("tv-menu").hidden=true;document.documentElement.classList.add("full-view");videoWrap.focus({preventScroll:true});
 showWatchOverlay();resetMotion();
 tryNativeFullscreen();
}
function closeFullView(restore=true){
 if(!state.fullView)return;
 state.fullView=false;infoRequest++;infoLoading=false;$("program-dialog").hidden=true;state.detailFromWatch=false;
 $("tv-menu").hidden=false;document.documentElement.classList.remove("full-view");
 clearTimeout(watchTimer);$("watch-overlay").hidden=true;$("watch-tools").hidden=true;sliderDragging=false;
 seekHold.reset();pointerSeekHold.reset();lastFullPointerDirection=null;lastFullPointer=-Infinity;
 if(restore){
  const guide=$("guide-items"),channelList=$("channels");
  if(state.selected&&state.browseChannel?.id!==state.selected.id){
   const selected=state.selected;
   if(!state.filtered.some(c=>c.id===selected.id)){state.filter="all";state.category="";state.query="";$("search").value="";renderCategories();renderChannels();}
   setBrowseChannel(selected,true);renderChannels();guideFocusOnLoad=true;
  }
  const target=guide.querySelector(".playing-program")||guide.querySelector(".current")||guide.querySelector(".channel-info-row")||channelList.querySelector(".browsed")||channelList.querySelector(".selected")||$("categories").querySelector(".active");
  focusElement(target);
 }
 resetMotion();
}
$("watch-overlay").addEventListener("click",event=>event.stopPropagation());
$("watch-tools").onclick=event=>{event?.stopPropagation();showWatchOverlay();};
$("watch-menu").onclick=()=>closeFullView();
$("watch-info").onclick=togglePlayingInfo;
function fullBack(){if(!$("program-dialog").hidden){$("close-program").click();return;}if(state.userPaused)stopStream();else closeFullView();}
function handleFullscreenChange(){
 if(appFullscreen()){
  nativeWasActive=true;nativePending=false;clearTimeout(nativeTimer);nativeStatus="Активен";
  if(!$("dialog").hidden)reportBrowserTest("Нативният цял екран е активен.");
 }else if(nativeWasActive){nativeWasActive=false;nativeStatus="Изход от цял екран";if(state.fullView)closeFullView();}
 refreshBrowserDiagnostics();
}
document.addEventListener("fullscreenchange",handleFullscreenChange);
document.addEventListener("webkitfullscreenchange",handleFullscreenChange);
for(const name of ["fullscreenerror","webkitfullscreenerror"])document.addEventListener(name,()=>nativeFailure(nativeGeneration,"Браузърът отказа цял екран"));
videoWrap.addEventListener("click",event=>{if(state.fullView){event.preventDefault();if(state.awaitGesture)safePlay();else togglePause();}});
function focusScope(){return !$("pairing").hidden?$("pairing"):!$("program-dialog").hidden?$("program-dialog"):!$("dialog").hidden?$("dialog"):$("tv-menu");}
function validFocus(node){return !!node&&focusScope().contains(node)&&!node.hidden&&!node.disabled&&node.offsetWidth>0&&node.offsetHeight>0&&(node.tagName==="BUTTON"||(!remoteControlsActive()&&["INPUT","SELECT"].includes(node.tagName)));}
function visibleFocusables(){
 const parent=focusScope();
 const selector=remoteControlsActive()?"button:not(:disabled)":"button:not(:disabled),input,select";
 return [...parent.querySelectorAll(selector)].filter(x=>!x.hidden&&x.offsetWidth>0&&x.offsetHeight>0);
}
const listIds=["categories","channels","guide-items"];
function ownerList(node){return listIds.map($).find(p=>p.contains(node))||null;}
function focusElement(node){
 if(!node)return;
 if(document.activeElement!==node)node.focus({preventScroll:true});
 const list=ownerList(node);if(!list){node.scrollIntoView({block:"nearest",inline:"nearest"});return;}
 const r=node.getBoundingClientRect(),p=list.getBoundingClientRect();
 // Don't force layout/scroll for every small motion within the already visible part of a list.
 if(r.top<p.top||r.bottom>p.bottom||r.left<p.left||r.right>p.right)node.scrollIntoView({block:"nearest",inline:"nearest"});
}
function listButtons(list){return [...list.querySelectorAll("button:not(:disabled)")].filter(x=>!x.hidden);}
function isVisibleRow(button){
 const list=ownerList(button);if(!list)return true;
 const r=button.getBoundingClientRect(),p=list.getBoundingClientRect();
 return r.bottom>p.top&&r.top<p.bottom&&r.right>p.left&&r.left<p.right;
}
function moveProgramFocus(direction){
 const buttons=["play-archive","program-live","program-favorite","close-program"].map($).filter(b=>!b.hidden&&!b.disabled);
 if(!buttons.length)return;
 const i=buttons.indexOf(document.activeElement),step=direction==="ArrowLeft"||direction==="ArrowUp"?-1:1;
 focusElement(buttons[i<0?0:(i+step+buttons.length)%buttons.length]);
}
function moveFocus(direction){
 if(!$("program-dialog").hidden){moveProgramFocus(direction);return;}
 if(state.fullView)return;
 if(pairRemoteActive()){movePairFocus(direction);return;}
 const active=document.activeElement;
 if(!validFocus(active)){focusElement(visibleFocusables()[0]);return;}
 const list=ownerList(active),vertical=direction==="ArrowUp"||direction==="ArrowDown";
 if(list&&vertical){
  const rows=listButtons(list),index=rows.indexOf(active),next=window.RemotePolicy.listStep(index,rows.length,direction);
  if(next>=0&&next!==index){
   focusElement(rows[next]);if(list.id==="guide-items"){if(next<=2&&direction==="ArrowUp")extendGuide(-1);if(next>=rows.length-3&&direction==="ArrowDown")extendGuide(1);}return;
  }
  if(list.id==="guide-items"){extendGuide(direction==="ArrowUp"?-1:1,true);return;}
  if(direction==="ArrowDown")return; // bottom of a list: stay put, do not jump to another column
 }
 if(list&&!vertical){
  const neighbor=window.RemotePolicy.listNeighbor(list.id,direction);
  if(neighbor){
   const target=$(neighbor),rows=listButtons(target);
   if(neighbor==="guide-items"&&!rows.length&&state.browseChannel&&target.textContent.includes("Зареждане")){
    guideFocusOnLoad=true;
    if(guideTimer){clearTimeout(guideTimer);guideTimer=null;loadGuide(state.browseChannel);}
    return;
   }
   const targetRow=neighbor==="categories"?target.querySelector(".active"):
    neighbor==="channels"?(target.querySelector(".browsed")||target.querySelector(".selected")):(target.querySelector(".playing-program")||target.querySelector(".current"));
   if(rows.length){
    const visible=rows.filter(isVisibleRow);
    const ay=active.getBoundingClientRect().top+active.getBoundingClientRect().height/2;
    const nearest=visible.reduce((best,row)=>{const r=row.getBoundingClientRect(),dist=Math.abs(r.top+r.height/2-ay);return !best||dist<best.dist?{row,dist}:best;},null);
    focusElement(targetRow&&(neighbor==="categories"||isVisibleRow(targetRow))?targetRow:nearest?.row||rows[0]);return;
   }
  }
 }
 const a=active.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
 let best=null,score=Infinity;
 for(const b of visibleFocusables()){
  if(b===active||!isVisibleRow(b))continue;
  const r=b.getBoundingClientRect(),dx=r.left+r.width/2-ax,dy=r.top+r.height/2-ay;
  const main=direction==="ArrowLeft"?-dx:direction==="ArrowRight"?dx:direction==="ArrowUp"?-dy:dy;
  const perp=(direction==="ArrowLeft"||direction==="ArrowRight")?Math.abs(dy):Math.abs(dx);
  if(main<2)continue;
  const candidate=main+perp*2.7;
  if(candidate<score){score=candidate;best=b}
 }
 focusElement(best);
}
// Cursor mode: gently scroll when the pointer rests by a list edge (VEWD may not send wheel events).
let edgeList=null,edgeDirection=0;
for(const id of listIds){
 const panel=$(id);
 panel.addEventListener("mousemove",ev=>{
  if(state.remote||state.fullView){edgeList=null;return;}
  const rect=panel.getBoundingClientRect(),edge=Math.min(34,rect.height/5);
  edgeDirection=ev.clientY<rect.top+edge?-1:ev.clientY>rect.bottom-edge?1:0;
  edgeList=edgeDirection?panel:null;
 });
 panel.addEventListener("mouseleave",()=>{if(edgeList===panel)edgeList=null;});
}
setInterval(()=>{if(edgeList&&!state.remote&&!state.fullView&&!$("app").hidden)edgeList.scrollTop+=edgeDirection*13;},95);
// VEWD may deliver only mouse movement, or both mouse and keyboard events.
// Relative deltas (including Pointer Lock) do not require moving across a row.
let lastPointer=null;
const motion=window.RemotePolicy.motionNavigator({repeatMs:32}),pairMotion=window.RemotePolicy.motionNavigator({repeatMs:115,keyRepeatMs:90}),edgeRecovery=window.RemotePolicy.edgeRecovery();
const edgeEnabled=new URLSearchParams(location.search||"").get("edge")!=="0";
let lastRawMove=null,lastEdgeHint=null,diagMotionAt=-Infinity;
function edgeHint(){
 const edge=edgeRecovery.active(),pair=pairRemoteActive(),key=(edge||"")+":"+pair;
 if(key===lastEdgeHint)return;lastEdgeHint=key;
 const hints=[$("cursor-edge-hint"),$("pair-cursor-edge-hint")];for(const hint of hints)hint.hidden=true;
 if(edge){const names={top:["горе","↓"],bottom:["долу","↑"],left:["вляво","→"],right:["вдясно","←"]},[place,arrow]=names[edge],hint=hints[pair?1:0];
  hint.hidden=false;safeText(hint,"Курсор "+place+" · Върни с "+arrow+" навътре, докато този надпис изчезне. Маркировката се запазва.");}
}
function resetEdge(){edgeRecovery.reset();edgeHint();}
function resetMotion(clearPointer=false){motion.reset();pairMotion.reset();lastRawMove=null;if(clearPointer){lastPointer=null;resetEdge();}else edgeHint();}
function viewport(){return [Number(window.innerWidth||document.documentElement.clientWidth)||0,Number(window.innerHeight||document.documentElement.clientHeight)||0];}
function updateMotionDiagnostics(force=false){
 if($("dialog").hidden)return;const now=performance.now();if(!force&&now-diagMotionAt<100)return;diagMotionAt=now;
 const values={"diag-input":state.lastInput||"—","diag-direction":state.lastDirection,"diag-key":state.lastKey,"diag-mouse":String(state.mouseMoves)+" движения","diag-position":lastPointer?Math.round(lastPointer.x)+", "+Math.round(lastPointer.y):"—","diag-edge":edgeRecovery.active()||"—"};
 for(const [id,value] of Object.entries(values)){const node=$(id);if(node)safeText(node,value);}
}
function setRemote(enabled){
 state.remote=!!enabled;
 if(!state.remote)exitPointerLock();
 document.documentElement.classList.toggle("remote-mode",state.remote);
 $("remote-mode").setAttribute("aria-pressed",String(state.remote));
 safeText($("remote-mode"),state.remote?"Дистанционно: вкл.":"Дистанционно: изкл.");
 safeText($("navigation-hint"),state.remote?"OK: гледай · Любими: информация · Back: гледане / програма":"OK: гледай · Десен клик: Любими · Клик върху картината: програма");
 resetMotion(true);
 if(state.remote){const first=$("channels").querySelector(".selected")||$("categories").querySelector(".active")||$("channels").querySelector("button")||$("remote-mode");focusElement(first);}
 else if(!$("app").hidden)$("remote-mode").focus({preventScroll:true});
}
$("remote-mode").onclick=()=>setRemote(!state.remote);
function ensureRemoteFocus(){
 if(pairRemoteActive()){if(!pairBusy&&!validFocus(document.activeElement))focusPair(pairKeys()[lastPairDigit]||pairKeys()[0]);return;}
 if(state.remote&&(!state.fullView||!$("program-dialog").hidden)&&!$("app").hidden&&!validFocus(document.activeElement)){
  const first=(!$("program-dialog").hidden?$("program-favorite"):!$("dialog").hidden?$("close-diagnostics"):$("channels").querySelector(".browsed")||$("channels").querySelector("button"))||$("remote-mode");
  first.focus({preventScroll:true});
 }
}
function rememberPointer(event){
 const pos={x:Number(event.clientX),y:Number(event.clientY)};
 if(Number.isFinite(pos.x)&&Number.isFinite(pos.y))lastPointer=pos;
}
document.addEventListener("mousemove",event=>{
 state.mouseMoves++;
 const previous=lastPointer;rememberPointer(event);
 if(!remoteControlsActive()||channelPress||remoteMousePress||(pairRemoteActive()&&pairBusy))return;
 const inputMotion=pairRemoteActive()?pairMotion:motion;
 const relativeX=Number(event.movementX)||0,relativeY=Number(event.movementY)||0;
 const dx=relativeX||relativeY||pointerLocked()?relativeX:previous&&lastPointer?lastPointer.x-previous.x:0;
 const dy=relativeX||relativeY||pointerLocked()?relativeY:previous&&lastPointer?lastPointer.y-previous.y:0;
 const now=performance.now();if(state.fullView&&now-lastFullKey<180)return;if(!inputMotion.pointerAllowed(now)){updateMotionDiagnostics();return;}
 if(dx||dy)lastRawMove={dx,dy};
 if(edgeEnabled&&!pointerLocked()){
  const [width,height]=viewport(),result=edgeRecovery.update(lastPointer,width,height,dx,dy);edgeHint();
  if(result.consume){inputMotion.clearPointer();pointerSeekHold.reset();lastFullPointer=-Infinity;lastFullPointerDirection=null;updateMotionDiagnostics(true);return;}
 }
 const direction=inputMotion.pointer(dx,dy,now);if(!direction){updateMotionDiagnostics();return;}
 state.lastDirection=direction;state.lastInput="Курсор";confirmPointerNavigation();
 if(state.fullView){
  const repeated=now-lastFullPointer<900&&lastFullPointerDirection===direction;lastFullPointer=now;lastFullPointerDirection=direction;fullDirection(direction,repeated,true);return;
 }
 ensureRemoteFocus();moveFocus(direction);updateMotionDiagnostics(true);
});
// VEWD's address bar may intercept the pointer before it reaches the physical screen edge.
// Observe leaving the page as well, but only near a viewport boundary.
document.addEventListener("mouseout",event=>{
 if(!event.relatedTarget&&remoteMousePress){cancelRemotePointer();cancelChannelPress();}
 const inputMotion=pairRemoteActive()?pairMotion:motion;
 if(event.relatedTarget||!edgeEnabled||!remoteControlsActive()||pointerLocked()||!lastRawMove||!inputMotion.pointerAllowed(performance.now()))return;
 const [width,height]=viewport(),p={x:Number(event.clientX),y:Number(event.clientY)};
 if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
 edgeRecovery.update(p,width,height,lastRawMove.dx,lastRawMove.dy,true);edgeHint();updateMotionDiagnostics(true);
});
// A short OK opens live TV; a held OK toggles the local favourite exactly once.
const HOLD_MS=650;
let channelPress=null,suppressPointerClick=false;
// VEWD may deliver mousedown + mouseup without a resulting click. The
// physical OK is a balanced pointer press, not a click on the hovered item.
let remoteMousePress=null,remoteClickUntil=-Infinity,lastRemoteMouseOK=-Infinity,lastRemoteKeyOK=-Infinity;
const OK_ECHO_MS=100,CLICK_ECHO_MS=500;
function remoteSurface(){return pairRemoteActive()?$("pairing"):!$("program-dialog").hidden?$("program-dialog"):!$("dialog").hidden?$("dialog"):state.fullView?videoWrap:$("tv-menu");}
function prepareRemoteOK(){
 const surface=remoteSurface();if(surface!==videoWrap)ensureRemoteFocus();
 return {surface,button:surface!==videoWrap&&validFocus(document.activeElement)?document.activeElement:null};
}
function runRemoteOK(action){
 if(!remoteControlsActive()||action.surface!==remoteSurface()||(pairRemoteActive()&&pairBusy))return false;
 if(action.surface===videoWrap){togglePause();return true;}
 if(!validFocus(action.button)||action.button.tagName!=="BUTTON")return false;
 action.button.click();queueMicrotask(ensureRemoteFocus);return true;
}
function cancelRemotePointer(){remoteMousePress=null;remoteClickUntil=-Infinity;}

function channelButton(node){
 while(node&&node!==$("channels")){if(node.dataset?.cid&&node.tagName==="BUTTON")return node;node=node.parentElement;}
 return null;
}
function confirmChannelHold(press){
 if(channelPress!==press||press.held||state.fullView)return;
 const c=state.channels.find(ch=>ch.id===press.cid);if(!c)return;
 clearTimeout(press.timer);press.held=true;toggleFavorite(c);
 if(press.kind==="pointer")suppressPointerClick=true;
}
function beginChannelPress(button,kind){
 if(!button||channelPress||state.fullView)return false;
 const c=state.channels.find(ch=>ch.id===button.dataset.cid);if(!c)return false;
 const press={cid:c.id,kind,held:false,startedAt:Date.now(),timer:null};channelPress=press;
 press.timer=setTimeout(()=>confirmChannelHold(press),HOLD_MS);
 return true;
}
function handleChannelContext(event,c){
 event.preventDefault();
 if(channelPress){confirmChannelHold(channelPress);}
 else if(!suppressPointerClick){
  const marked=state.remote?state.channels.find(ch=>ch.id===document.activeElement?.dataset?.cid):null;
  toggleFavorite(marked||c);
 }
}
function endChannelPress(kind){
 const press=channelPress;if(!press||press.kind!==kind)return null;
 if(!press.held&&Date.now()-press.startedAt>=HOLD_MS)confirmChannelHold(press);
 clearTimeout(press.timer);channelPress=null;
 return press;
}
function cancelChannelPress(){if(channelPress){clearTimeout(channelPress.timer);channelPress=null;}}
function finishOKPress(){
 const press=endChannelPress("key");if(!press)return false;
 if(!press.held){
  const c=state.channels.find(ch=>ch.id===press.cid);
  if(c&&!state.fullView)activateChannel(c);
 }
 return true;
}
document.addEventListener("mousedown",event=>{
 rememberPointer(event);
 if(event.button!==0||event.isTrusted===false)return;
 suppressPointerClick=false;remoteClickUntil=-Infinity;
 if(remoteControlsActive()){
  // Freeze the logical target at press time, even if the OS pointer is on
  // another button, a blank area, or the edge of the viewport.
  if(remoteMousePress)return;
  const now=performance.now(),action=prepareRemoteOK();
  const skip=channelPress?.kind==="key"||now-lastRemoteKeyOK<OK_ECHO_MS;
  remoteMousePress={...action,skip};event.preventDefault();
  if(skip)return;
  if(pairRemoteActive()){if(action.button===$("pair-submit"))action.button.classList.add("pressed");return;}
  if(!state.fullView){const target=channelButton(action.button);if(target)beginChannelPress(target,"pointer");}
  return;
 }
 // Ordinary desktop pointer clicks (including favourites on long hold).
 if(!state.fullView){const target=channelButton(event.target);if(target)beginChannelPress(target,"pointer");}
},true);
document.addEventListener("mouseup",event=>{
 if(event.button!==0||event.isTrusted===false)return;
 $("pair-submit").classList.remove("pressed");
 const action=remoteMousePress;remoteMousePress=null;
 const press=endChannelPress("pointer");
 if(action){
  const now=performance.now();remoteClickUntil=now+CLICK_ECHO_MS;
  event.preventDefault();
  // Suppress a possible native click, even if the action opens/closes a
  // screen or switches remote mode off. Scripted button.click stays valid.
  if(!action.skip){lastRemoteMouseOK=now;if(pairRemoteActive())lastPairPointerOK=now;
   if(!press?.held)runRemoteOK(action);
  }
  return;
 }
 if(press?.held){suppressPointerClick=true;event.preventDefault();}
},true);
document.addEventListener("pointercancel",()=>{cancelChannelPress();cancelRemotePointer();suppressPointerClick=false;$("pair-submit").classList.remove("pressed");},true);
window.addEventListener?.("blur",()=>{seekHold.reset();pointerSeekHold.reset();cancelChannelPress();cancelRemotePointer();suppressPointerClick=false;$("pair-submit").classList.remove("pressed");});
document.addEventListener("click",event=>{
 if(!event.isTrusted)return;
 if(suppressPointerClick||performance.now()<=remoteClickUntil){suppressPointerClick=false;event.preventDefault();event.stopImmediatePropagation();queueMicrotask(ensureRemoteFocus);return;}
 if(!remoteControlsActive())return;
 // A click-only TV browser still works. Mouseup already handled paired OKs.
 const now=performance.now();event.preventDefault();event.stopImmediatePropagation();
 if(now-lastRemoteKeyOK<OK_ECHO_MS||pairRemoteActive()&&pairBusy)return;
 lastRemoteMouseOK=now;if(pairRemoteActive())lastPairPointerOK=now;
 runRemoteOK(prepareRemoteOK());
},true);
function fullDirection(k,repeat=false,fromPointer=false){
 if(!$("program-dialog").hidden){moveProgramFocus(k);return;}
 if(k==="ArrowUp"){if(!repeat){if(!fromPointer)fullExitKey=k;closeFullView();}return;}
 if(k==="ArrowDown"){if(!repeat)togglePlayingInfo();return;}
 if(k==="ArrowLeft"||k==="ArrowRight"){
  const amount=(fromPointer?pointerSeekHold:seekHold).step(k==="ArrowLeft"?-1:1,performance.now(),repeat);
  if(amount)seekBy(amount);
 }
}
document.addEventListener("keyup",event=>{
 const direction=window.RemotePolicy.directionKey(event);if(direction===fullExitKey)fullExitKey=null;if(direction==="ArrowLeft"||direction==="ArrowRight"){seekHold.reset();if(state.seekPlan)flushTimestampSeek();}
 const k=String(event.key||""),ok=k==="Enter"||k==="OK"||k===" "||event.keyCode===13;
 if(pairRemoteActive()&&ok){event.preventDefault();event.stopPropagation();return;}
 if(ok&&finishOKPress()){event.preventDefault();event.stopPropagation();}
},true);
document.addEventListener("keydown",event=>{
 state.lastKey=(event.key||event.keyIdentifier||"—")+" ("+(event.keyCode||event.which||0)+")";
 let k=window.RemotePolicy.directionKey(event)||String(event.key||"");updateMotionDiagnostics(true);
 const remoteOK=k==="Enter"||k==="OK"||k===" "||event.keyCode===13;
 if(remoteOK&&remoteControlsActive()){
  const now=performance.now();
  if(remoteMousePress&&!remoteMousePress.skip||now-lastRemoteMouseOK<OK_ECHO_MS){event.preventDefault();event.stopPropagation();return;}
  lastRemoteKeyOK=now;
 }
 if(!state.fullView&&k===fullExitKey&&event.repeat){event.preventDefault();return;}if(!event.repeat)fullExitKey=null;
 if(state.fullView){
  const ok=k==="Enter"||k==="OK"||k===" "||event.keyCode===13;
  const back=k==="Escape"||k==="BrowserBack"||k==="Backspace"||[461,10009].includes(event.keyCode);
  if(ok||back){
   event.preventDefault();event.stopPropagation();lastFullKey=performance.now();
   if(!event.repeat){if(ok)lastFullOK=lastFullKey;if(back)fullBack();else if(!$("program-dialog").hidden){document.activeElement?.click();}else togglePause();}return;
  }
  if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(k)){
   event.preventDefault();event.stopPropagation();lastFullKey=performance.now();
   // An engine may emit mouse motion as well as a real arrow; the latter wins.
   resetEdge();const direction=motion.arrow(k,lastFullKey,event.repeat);if(direction)fullDirection(k,!!event.repeat);return;
  }
 }
 const active=document.activeElement,field=["INPUT","SELECT","TEXTAREA"].includes(active?.tagName);
 const ok=k==="Enter"||k==="OK"||k===" "||event.keyCode===13;
 if(pairRemoteActive()&&ok){
  event.preventDefault();event.stopPropagation();const now=performance.now();
  if(!event.repeat&&!pairBusy&&now-lastPairPointerOK>=100){lastPairKeyOK=now;ensureRemoteFocus();document.activeElement?.click();}return;
 }
 if(ok&&!field&&(channelPress?.kind==="key"||channelButton(active))){
  event.preventDefault();event.stopPropagation();if(!event.repeat&&!channelPress)beginChannelPress(channelButton(active),"key");return;
 }
 if(k==="Escape"||k==="BrowserBack"||k==="Backspace"&&!field||(!field&&[461,10009].includes(event.keyCode))){
  if(!$("program-dialog").hidden){event.preventDefault();$("close-program").click();}
  else if(!$("dialog").hidden){event.preventDefault();$("close-diagnostics").click();}
  else if(state.selected){event.preventDefault();openFullView();}
  else if(state.remote){event.preventDefault();setRemote(false);}
  return;
 }
 if((!field||pairRemoteActive())&&["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(k)){
  event.preventDefault();resetEdge();const direction=(pairRemoteActive()?pairMotion:motion).arrow(k,performance.now(),event.repeat);
  state.lastInput="Стрелки";state.lastDirection=k;confirmPointerNavigation();if(direction)moveFocus(direction);updateMotionDiagnostics(true);return;
 }
 if(ok&&!field&&remoteControlsActive()&&active?.tagName==="BUTTON"){
  event.preventDefault();event.stopPropagation();if(!event.repeat)runRemoteOK(prepareRemoteOK());return;
 }
 if(!field&&k.toLowerCase()==="f"&&active?.dataset?.cid){event.preventDefault();toggleFavorite(state.channels.find(c=>c.id===active.dataset.cid));return;}
 if(!field&&(k==="OK"||(!k&&event.keyCode===13))&&active?.tagName==="BUTTON"){event.preventDefault();if(!event.repeat)active.click();return;}
 if(!field&&(k==="Enter"||k===" ")&&event.repeat){event.preventDefault();return;}
 if(!field&&(k==="Enter"||k===" ")&&active?.tagName!=="BUTTON"){event.preventDefault();active?.click();}
});
$("diagnostics").onclick=()=>{
 const d=$("diagnostic-details");d.replaceChildren();
 const data=[["Версия","2.7 HTML5"],["User-Agent",navigator.userAgent],["Прозорец / екран",(window.innerWidth||"?")+"×"+(window.innerHeight||"?")+" / "+(window.screen?.width||"?")+"×"+(window.screen?.height||"?")],["Native HLS",video.canPlayType("application/vnd.apple.mpegurl")||"не"],["MSE",typeof MediaSource!=="undefined"?"да":"не"],["HLS.js",window.Hls?"зареден":"при нужда"],["Плеър",state.mode],["Етап",state.playbackStage],["Режим дистанционно",state.remote?"включен":"изключен"],["Автоматичен избор",startupMode.source],["Вход за навигация",state.lastInput||"—"],["Последна посока",state.lastDirection],["Последен бутон",state.lastKey],["Мишка",String(state.mouseMoves)+" движения"],["Последна грешка",state.playbackError]];
 data.push(...provider.diagnostics().map(([path,value])=>["API · "+path,value]));
 const liveIds={"Вход за навигация":"diag-input","Последна посока":"diag-direction","Последен бутон":"diag-key","Мишка":"diag-mouse"};
 for(const [k,v] of data){const dd=el("dd","",v);if(liveIds[k])dd.id=liveIds[k];d.append(el("dt","",k),dd);}
 for(const [label,id] of [["Позиция на курсора","diag-position"],["Ръб на прозореца","diag-edge"]]){const dd=el("dd","","—");dd.id=id;d.append(el("dt","",label),dd);}
 for(const [label,id] of [["Цял екран","diag-fullscreen"],["Заключване на курсора","diag-pointerlock"]]){const dd=el("dd","");dd.id=id;d.append(el("dt","",label),dd);}
 $("browser-test-status").hidden=true;$("dialog").hidden=false;refreshBrowserDiagnostics();updateMotionDiagnostics(true);$("close-diagnostics").focus();
};
$("close-diagnostics").onclick=()=>{$("dialog").hidden=true;$("diagnostics").focus();};
async function boot(){
 let failure="";
 try{await provider.restore();}catch(err){failure=err.message;}
 await start();
 if(failure&&!provider.isConnected())safeText($("pair-error"),failure);
}
boot();
