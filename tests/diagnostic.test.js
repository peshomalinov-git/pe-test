"use strict";
const assert=require("node:assert/strict"),test=require("node:test");
const {keyName,createRecorder}=require("../static/remote-diagnostic.js");
test("remote diagnostic identifies real key, legacy keycode, repeats and cursor-only movement",()=>{
 const r=createRecorder();
 r.record({type:"keydown",key:"ArrowRight"},10);
 r.record({type:"keydown",keyCode:39,repeat:true},500);
 r.record({type:"keyup",key:"Right",keyCode:39},900);
 r.record({type:"mousemove",clientX:10,clientY:20,movementX:2,movementY:0},1000);
 r.record({type:"pointermove"},1001);
 r.record({type:"click"},1100);
 const s=r.snapshot();assert.equal(s.arrowCount,2);assert.equal(s.directions.ArrowRight,2);assert.equal(s.repeat,1);
 assert.equal(s.keyup,1);assert.equal(s.mousemove,1);assert.equal(s.pointermove,1);assert.equal(s.click,1);
 assert.equal(keyName({key:"x"}),"Other");
 r.reset();r.record({type:"mousemove",clientX:1,clientY:1},0);
 assert.equal(r.snapshot().arrowCount,0);assert.equal(r.snapshot().mousemove,1);
});

test("VEWD pointer-only diagnostic counts suppressed recovery without changing virtual focus",()=>{
 const p=require('../static/remote-policy.js');
 const probe=require('../static/remote-diagnostic.js').createNavigationProbe(p);
 const move=(x,y,dx,dy,t)=>probe.record({type:'mousemove',clientX:x,clientY:y,movementX:dx,movementY:dy},t,1280,630);
 move(1205,300,30,0,100);assert.equal(probe.snapshot().edge,'right');
 move(1279,300,74,0,200);const before=probe.snapshot();
 move(1269,300,-10,0,300);move(1199,300,-70,0,400);
 assert.equal(probe.snapshot().column,before.column);assert.equal(probe.snapshot().steps,before.steps);
 assert.equal(probe.snapshot().recovered,2);assert.equal(probe.snapshot().edge,null);
 move(1198,300,-1,0,500);assert.equal(probe.snapshot().column,before.column-1);
 probe.record({type:'keydown',keyCode:38},600,1280,630);assert.equal(probe.snapshot().row,1);
});
