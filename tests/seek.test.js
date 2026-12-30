"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),p=require("../static/seek-policy.js");
test("seekable ranges and gaps, no fake duration",()=>{
 assert.deepEqual(p.ranges({duration:600}),[]);
 const ranges=p.ranges({seekable:{length:2,start:i=>[100,200][i],end:i=>[150,300][i]}});
 assert.deepEqual(ranges,[{start:100,end:150},{start:200,end:300}]);
 assert.equal(p.target(ranges,90),100);
 assert.equal(p.target(ranges,160,-1),149.85);
 assert.equal(p.target(ranges,160,1),200);
 assert.equal(p.target(ranges,999),299.85);
 assert.equal(p.target([],20),null);
 assert.equal(p.format(3670),"1:01:10");
});
test("short press, throttled repeat, acceleration after five seconds, reset upon release",()=>{
 const hold=p.hold();
 assert.equal(hold.step(-1,0,false),-20);
 assert.equal(hold.step(-1,100,true),0);
 for(let t=500;t<5000;t+=500)assert.equal(hold.step(-1,t,true),-20);
 assert.equal(hold.step(-1,5000,true),-60);
 assert.equal(hold.step(-1,5500,true),-60);
 hold.reset();assert.equal(hold.step(-1,5600,false),-20);
 assert.equal(hold.step(1,5700,false),20);
 assert.equal(hold.step(1,8000,true),20);
});

test("programme bar uses full scheduled duration, not elapsed live time",()=>{
 assert.deepEqual(p.programmeScale(6900,4288,4288),{max:6900,available:4288,value:4288});
 assert.deepEqual(p.programmeScale(6900,4288,6900),{max:6900,available:4288,value:4288});
 assert.deepEqual(p.programmeScale(1800,1800,900),{max:1800,available:1800,value:900});
 assert.deepEqual(p.programmeScale(1200,0,20),{max:1200,available:0,value:0});
});
