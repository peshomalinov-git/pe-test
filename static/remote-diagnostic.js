/* Standalone local event recorder. It never uses network or account storage. */
(function(root,factory){
 const moduleApi=factory();if(typeof module==="object"&&module.exports){module.exports=moduleApi;return;}
 const doc=root.document,byId=id=>doc.getElementById(id);
 const recorder=moduleApi.createRecorder(),started=()=>root.performance?.now?.()??Date.now();
 let lockTimer=null,hide=false,dirty=true;
 function paint(){
  const s=recorder.snapshot();const put=(id,t)=>{byId(id).textContent=String(t);};
  put("keys",s.keydown);put("ups",s.keyup);put("moves",s.mousemove);put("clicks",s.click);
  put("up",s.directions.ArrowUp);put("down",s.directions.ArrowDown);put("left",s.directions.ArrowLeft);put("right",s.directions.ArrowRight);
  put("ok-repeat",s.ok+" / "+s.repeat);put("coords",s.coords);put("pointer",s.pointermove);
  put("viewport",root.innerWidth+" × "+root.innerHeight);
  put("result",s.arrowCount&&s.mousemove?"Получени са клавиши И движения на мишката.":s.arrowCount?"Получени са клавишни стрелки.":s.mousemove?"Получени са движения на мишката (без клавишни стрелки).":"Очаквам натискане…");
  put("log",s.log.join("\n")||"—");dirty=false;
 }
 function record(e){recorder.record(e,started());dirty=true;
  const key=moduleApi.keyName(e);
  if(e.type==="keydown"&&/^Arrow/.test(key))e.preventDefault();
 }
 for(const name of ["keydown","keyup","mousemove","pointermove","mousedown","mouseup","click","mouseout"])doc.addEventListener(name,record,true);
 root.setInterval(()=>{if(dirty)paint();},100);
 root.addEventListener("resize",()=>{dirty=true;});
 byId("reset").onclick=()=>{recorder.reset();paint();doc.body.focus();};
 byId("focus").onclick=()=>{doc.body.focus();byId("browser-status").textContent="Фокусът е върху теста, натисни стрелки и OK.";};
 byId("cursor").onclick=()=>{
  hide=!hide;doc.documentElement.classList.toggle("hide-cursor",hide);byId("cursor").setAttribute("aria-pressed",String(hide));
  byId("browser-status").textContent=hide?"Заявен е cursor:none и прозрачен курсор. Провери дали действително е невидим.":"Курсорът е върнат в стандартен режим.";doc.body.focus();
 };
 function status(s){byId("browser-status").textContent=s;}
 byId("fullscreen").onclick=()=>{
  const el=doc.documentElement;
  const req=el.requestFullscreen||el.webkitRequestFullscreen||el.webkitRequestFullScreen;
  if(doc.fullscreenElement||doc.webkitFullscreenElement){(doc.exitFullscreen||doc.webkitExitFullscreen)?.call(doc);return;}
  if(!req){status("Fullscreen API: няма");return;}
  try{Promise.resolve(req.call(el)).then(()=>status("Заявка за цял екран — провери дали адресната лента изчезна."),e=>status("Fullscreen отказ: "+(e?.name||"грешка")));}catch(e){status("Fullscreen отказ: "+(e?.name||"грешка"));}
 };
 const release=()=>{clearTimeout(lockTimer);const exit=doc.exitPointerLock||doc.webkitExitPointerLock;try{exit?.call(doc);}catch{}};
 byId("lock").onclick=()=>{
  if(doc.pointerLockElement||doc.webkitPointerLockElement){release();return;}
  const el=doc.documentElement,req=el.requestPointerLock||el.webkitRequestPointerLock;
  if(!req){status("Pointer Lock API: няма");return;}
  try{
   Promise.resolve(req.call(el)).catch(e=>status("Pointer Lock отказ: "+(e?.name||"грешка")));
   clearTimeout(lockTimer);lockTimer=root.setTimeout(release,10000);status("Заявен Pointer Lock; автоматично освобождаване след 10 сек.");
  }catch(e){status("Pointer Lock отказ: "+(e?.name||"грешка"));}
 };
 for(const name of ["pointerlockchange","webkitpointerlockchange"])doc.addEventListener(name,()=>status(doc.pointerLockElement||doc.webkitPointerLockElement?"Pointer Lock: АКТИВЕН":"Pointer Lock: свободен"));
 for(const name of ["pointerlockerror","webkitpointerlockerror"])doc.addEventListener(name,()=>status("Pointer Lock: отказан"));
 root.addEventListener("pagehide",release);doc.body.focus();paint();
})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
const directions=["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"];
function keyName(e){
 for(const k of [e.key,e.code,e.keyIdentifier]){
  if(directions.includes(k))return k;
  if(["Up","Down","Left","Right"].includes(k))return "Arrow"+k;
  if(k==="Enter"||k==="OK"||k===" ")return "OK";
  if(k==="Escape"||k==="BrowserBack"||k==="Backspace")return "Back";
 }
 return ({37:"ArrowLeft",38:"ArrowUp",39:"ArrowRight",40:"ArrowDown",13:"OK",32:"OK",461:"Back",10009:"Back",27:"Back"})[e.keyCode||e.which]||"Other";
}
function createRecorder(){
 let counts,log,lastMotion,lastCoords;
 function reset(){counts={keydown:0,keyup:0,mousemove:0,pointermove:0,click:0,repeat:0,ok:0,arrowCount:0,directions:Object.fromEntries(directions.map(d=>[d,0])),coords:"—"};log=[];lastMotion=-Infinity;lastCoords=null;}
 reset();
 function add(line){log.unshift(line);if(log.length>12)log.pop();}
 function record(e,t){
  const k=keyName(e);
  if(e.type==="keydown"||e.type==="keyup"){
   counts[e.type]++;if(e.type==="keydown"){if(directions.includes(k)){counts.arrowCount++;counts.directions[k]++;}if(k==="OK")counts.ok++;if(e.repeat)counts.repeat++;}
   add(Math.round(t)+" "+e.type+" "+k+" ["+(Number(e.keyCode||e.which)||0)+"]"+(e.repeat?" repeat":""));return;
  }
  if(e.type==="pointermove"){counts.pointermove++;return;}
  if(e.type==="mousemove"){
   counts.mousemove++;const x=Math.round(Number(e.clientX)||0),y=Math.round(Number(e.clientY)||0),dx=Number(e.movementX)|| (lastCoords?x-lastCoords.x:0),dy=Number(e.movementY)||(lastCoords?y-lastCoords.y:0);
   lastCoords={x,y};counts.coords=x+", "+y+" / "+Math.round(dx)+", "+Math.round(dy);
   if(t-lastMotion>=160){add(Math.round(t)+" mousemove "+counts.coords);lastMotion=t;}return;
  }
  if(e.type==="click")counts.click++;
  if(e.type!=="mouseout"||!e.relatedTarget)add(Math.round(t)+" "+e.type+(e.type==="mouseout"?" (edge)":""));
 }
 return {reset,record,snapshot:()=>({...counts,directions:{...counts.directions},log:[...log]})};
}
return {keyName,createRecorder};
});
