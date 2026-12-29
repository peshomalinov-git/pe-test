/* Playback math for real HTMLMediaElement seekable ranges. No network access. */
(function(root,factory){const p=factory();if(typeof module==="object"&&module.exports)module.exports=p;else root.SeekPolicy=p;})(typeof window!=="undefined"?window:globalThis,function(){
"use strict";
function ranges(media){
 const result=[];
 try{for(let i=0;i<media.seekable.length;i++){const start=media.seekable.start(i),end=media.seekable.end(i);if(Number.isFinite(start)&&Number.isFinite(end)&&end>start)result.push({start,end});}}catch{}
 return result.sort((a,b)=>a.start-b.start);
}
function target(rs,time,direction=0){
 if(!rs.length||!Number.isFinite(time))return null;
 for(let i=0;i<rs.length;i++){
  const r=rs[i],end=Math.max(r.start,r.end-.15);
  if(time<r.start){
   if(i===0||direction>0)return r.start;
   const previous=Math.max(rs[i-1].start,rs[i-1].end-.15);
   return direction<0||time-previous<r.start-time?previous:r.start;
  }
  if(time<=r.end)return Math.min(time,end);
 }
 return Math.max(rs[rs.length-1].start,rs[rs.length-1].end-.15);
}
function format(seconds){
 const t=Math.max(0,Math.floor(Number(seconds)||0)),h=Math.floor(t/3600),m=Math.floor(t/60)%60,s=t%60;
 return (h?h+":":"")+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
}
// Repeat is throttled so rapid keyboard autorepeat cannot jump many minutes at once.
function hold({interval=450,accelerate=5000,releaseGap=1000}={}){
 let direction=null,started=0,lastInput=-Infinity,lastStep=-Infinity;
 return {reset(){direction=null;lastInput=lastStep=-Infinity;},step(dir,now,repeat){
  if(dir!==direction||!repeat||now-lastInput>releaseGap){direction=dir;started=now;lastStep=now-interval;}
  lastInput=now;
  if(now-lastStep<interval)return 0;
  lastStep=now;return dir*(now-started>=accelerate?60:20);
 }};
}
return {ranges,target,format,hold};
});
