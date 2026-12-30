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
