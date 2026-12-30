/* Startup selection: explicit URL wins, then a recognizable TV browser user agent. */
(function(root){
 function startupRemote(search,userAgent){
  const value=new URLSearchParams(search||"").get("remote");
  if(value==="1")return {enabled:true,source:"URL"};
  if(value==="0")return {enabled:false,source:"URL"};
  const tv=/\bOMI\/|\bVEWD\b|\bMOVIN\b|TV Store|MT9660|\bHbbTV\b|\bSmartTV\b/i.test(userAgent||"");
  return {enabled:tv,source:tv?"TV browser":"Desktop/other"};
 }
 function listStep(index,length,direction){
  if(length<1||index<0||index>=length)return -1;
  const delta=direction==="ArrowUp"?-1:direction==="ArrowDown"?1:0;
  return Math.max(0,Math.min(length-1,index+delta));
 }
 function listNeighbor(id,direction){
  const columns=["categories","channels","guide-items"];
  const index=columns.indexOf(id);
  if(index<0)return null;
  const next=index+(direction==="ArrowLeft"?-1:direction==="ArrowRight"?1:0);
  return next!==index?columns[next]||null:null;
 }
 // One small movement is enough to navigate; throttling applies only to repeated
 // movement in the same direction. Actual key events take priority over pointer echoes.
 const directions=["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"];
 function directionKey(event){
  for(const name of [event.key,event.code,event.keyIdentifier]){
   if(directions.includes(name))return name;
   if(["Left","Right","Up","Down"].includes(name))return "Arrow"+name;
  }
  // Older TV browsers may expose only the traditional key code.
  return ({37:"ArrowLeft",38:"ArrowUp",39:"ArrowRight",40:"ArrowDown"})[event.keyCode||event.which]||null;
 }
 function motionNavigator({repeatMs=40,keyRepeatMs=0}={}){
  let x=0,y=0,lastArrow=null,lastStep=null,lastDirection=null,source=null,duplicateUsed=false,lastKeyStep=null,lastKeyDirection=null;
  return {
   reset(){x=y=0;lastArrow=lastStep=lastDirection=source=lastKeyStep=lastKeyDirection=null;duplicateUsed=false;},
   clearPointer(){x=y=0;lastStep=lastDirection=null;if(source==="pointer")source=null;},
   pointerAllowed(now){return lastArrow===null||now-lastArrow>=160;},
   pointer(dx,dy,now){
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return null;
    if(lastArrow!==null&&now-lastArrow<160){x=y=0;return null;}
    if(!dx&&!dy)return null;
    if(dx*x<0)x=0;if(dy*y<0)y=0;
    x+=dx;y+=dy;
    if(Math.max(Math.abs(x),Math.abs(y))<1)return null;
    const direction=Math.abs(x)>=Math.abs(y)?(x>0?"ArrowRight":"ArrowLeft"):(y>0?"ArrowDown":"ArrowUp");
    if(lastStep!==null&&direction===lastDirection&&now-lastStep<repeatMs){x=y=0;return null;}
    x=y=0;lastStep=now;lastDirection=direction;source="pointer";duplicateUsed=false;return direction;
   },
   arrow(direction,now,repeat=false){
    const duplicate=!repeat&&!duplicateUsed&&source==="pointer"&&lastDirection===direction&&lastStep!==null&&now-lastStep<75;
    const tooFast=repeat&&keyRepeatMs>0&&lastKeyDirection===direction&&lastKeyStep!==null&&now-lastKeyStep<keyRepeatMs;
    lastArrow=now;x=y=0;duplicateUsed=true;source="key";
    if(duplicate||tooFast)return null;
    lastKeyStep=now;lastKeyDirection=direction;return direction;
   }
  };
 }
 // Browser scripts cannot reposition the real system pointer. Suppress inward
 // movement on the affected axis after reaching a viewport edge, so the user
 // can move it back into the page without changing the marked row/column.
 function edgeRecovery({zone=80}={}){
  // Arm before the physical boundary, while movement events still arrive.
  // Track both axes independently so recovering from a corner never loses focus.
  let edges={x:null,y:null},latest=null;
  const distance=(side,p,w,h)=>({top:p.y,bottom:h-1-p.y,left:p.x,right:w-1-p.x})[side];
  const active=()=>edges[latest]||edges.x||edges.y||null;
  const band=size=>Math.max(12,Math.min(zone,Math.floor(size/5)));
  return {
   reset(){edges={x:null,y:null};latest=null;},
   active,
   update(p,w,h,dx,dy,leaving=false){
    if(!p||![p.x,p.y,w,h,dx,dy].every(Number.isFinite)||w<80||h<80)return {consume:false,edge:active()};
    if(!dx&&!dy)return {consume:false,edge:active()};
    const axis=Math.abs(dx)>=Math.abs(dy)?"x":"y",delta=axis==="x"?dx:dy;
    const outward=axis==="x"?(delta<0?"left":"right"):(delta<0?"top":"bottom");
    const opposite=axis==="x"?(delta<0?"right":"left"):(delta<0?"bottom":"top");
    const size=axis==="x"?w:h,limit=band(size);
    // The first event after a screen change can already be moving inward
    // from a hard edge. Reconstruct the prior position rather than losing it.
    const previous={x:p.x-dx,y:p.y-dy};
    if(!edges[axis]&&distance(opposite,previous,w,h)<=8)edges[axis]=opposite;
    if(edges[axis]===opposite){
     latest=axis;
     if(distance(opposite,p,w,h)>=limit){edges[axis]=null;return {consume:true,edge:active(),recovered:true};}
     return {consume:true,edge:active()};
    }
    // Do not block perpendicular navigation. Clear a stale arm when that
    // axis is already outside the recovery zone (e.g. diagonal movement).
    for(const a of ["x","y"]){
     if(edges[a]&&distance(edges[a],p,w,h)>=band(a==="x"?w:h))edges[a]=null;
    }
    if(distance(outward,p,w,h)<limit||leaving&&distance(outward,p,w,h)<=limit){edges[axis]=outward;latest=axis;}
    return {consume:false,edge:active()};
   }
  };
 }
 const policy={startupRemote,listStep,listNeighbor,motionNavigator,directionKey,edgeRecovery};
 if(typeof module!=="undefined"&&module.exports)module.exports=policy;
 else root.RemotePolicy=policy;
})(typeof window!=="undefined"?window:globalThis);
