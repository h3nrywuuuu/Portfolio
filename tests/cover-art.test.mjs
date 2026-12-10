import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../cover-art.js',import.meta.url),'utf8');
function renderer({reduced=false}={}){
 let now=0,id=0,ready=0,draws=0,paths=0,lastY=0,lastMatrix;const frames=new Map(),errors=[],glyphAlpha=[],lineAlpha=[],poses=[];
 const pixels=new Uint8ClampedArray(200*210*4);
 for(let y=52;y<162;y++)for(let x=45;x<155;x++)pixels[(y*200+x)*4+3]=255;
 const context=new Proxy({getImageData:()=>({data:pixels}),stroke(){draws++;if(now>0)lineAlpha.push(this.globalAlpha);},drawImage(){if(now>0){glyphAlpha.push(this.globalAlpha);poses.push({y:lastY,matrix:lastMatrix});}},translate(x,y){lastY=y;},transform(...matrix){lastMatrix=matrix;}},{get:(target,key)=>key in target?target[key]:()=>{}});
 class Canvas extends EventTarget{constructor(){super();this.clientWidth=1190;this.clientHeight=1080;this.width=200;this.height=210;}getContext(){return context;}getBoundingClientRect(){return {left:0,top:0};}}
 const canvas=new Canvas(),doc=new EventTarget(),win=new EventTarget(),media=new EventTarget();media.matches=reduced;doc.hidden=false;doc.createElement=()=>new Canvas();
 const sandbox={document:doc,window:win,innerWidth:1190,innerHeight:1080,devicePixelRatio:1,AbortController,Path2D:class{constructor(){paths++;}moveTo(){}lineTo(){}closePath(){}},matchMedia:()=>media,performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++id,fn);return id;},cancelAnimationFrame:id=>frames.delete(id)};
 vm.createContext(sandbox);const create=vm.runInContext(source.replace('export function','function')+';createPortfolioCover',sandbox);
 const art=create(canvas,{onReady:()=>ready++,onError:error=>errors.push(error)});
 return {art,canvas,doc,win,media,frames,errors,glyphAlpha,lineAlpha,poses,get ready(){return ready;},get draws(){return draws;},get paths(){return paths;},get lastY(){return lastY;},tick(ms=1000/60){now+=ms;const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback(now);},click(x,y){canvas.dispatchEvent(Object.assign(new Event('click'),{clientX:x,clientY:y}));},hidden(value){doc.hidden=value;doc.dispatchEvent(new Event('visibilitychange'));}};
}

test('renderer signals completion only after all letters rise, then sleeps without idle redraw',()=>{
 const f=renderer();try{f.tick(1);const initialY=f.lastY;f.tick(1199);assert.equal(f.ready,0);f.tick(200);f.tick();assert.equal(f.ready,1);assert.equal(f.frames.size,0);assert.ok(Math.abs(initialY-f.lastY-1030*.7)<1e-8);assert.deepEqual(f.errors,[]);
 const draws=f.draws;f.tick();assert.equal(f.draws,draws);
 f.art.setTheme('light');f.tick();assert.ok(f.draws>draws);assert.equal(f.ready,1);
 }finally{f.art.destroy();}
});

test('slower propagation preserves the same response timing at near and far letters',()=>{
 const f=renderer();try{
  f.tick(1400);const resting=f.poses.slice(-9),cachedPaths=f.paths;
  f.click(595+(583-587)*.7,450+(117-355.5)*.7);
  f.tick(1200*5/9/4);const early=f.poses.slice(-9);
  assert.ok(early[2].y<resting[2].y);
  assert.notDeepEqual(early[2].matrix,resting[2].matrix);
  assert.deepEqual(early[6],resting[6]);
  f.tick(300);assert.ok(f.poses.at(-7).y>resting[2].y);
  f.tick(1200*4/9-300);
  assert.deepEqual(f.poses.at(-3),resting[6]);
  const farArrival=1200*8/9;
  const response=1200*5/9,farQuarter=farArrival+response/4;
  f.tick(farQuarter-700);
  const nearLift=resting[2].y-early[2].y,farLift=resting[6].y-f.poses.at(-3).y;
  assert.ok(Math.abs(farLift/nearLift-.35)<1e-8);
  f.tick(response/2);
  const rebound=f.poses.at(-3).y-resting[6].y;
  assert.ok(rebound>0&&rebound<farLift*.2);
  f.tick(response/4-1);assert.equal(f.frames.size,1);
  f.tick(1.001);assert.deepEqual(f.poses.slice(-9),resting);assert.equal(f.frames.size,0);
  assert.ok(cachedPaths>0);assert.equal(f.paths,cachedPaths);
  f.art.freeze();f.click(592,283);assert.equal(f.frames.size,0);
  assert.deepEqual(f.errors,[]);
 }finally{f.art.destroy();}
});

test('background time does not consume the opening animation',()=>{
 const f=renderer();try{f.tick(500);f.hidden(true);assert.equal(f.frames.size,0);f.tick(5000);assert.equal(f.ready,0);f.hidden(false);f.tick(500);assert.equal(f.ready,0);for(let i=0;i<70;i++)f.tick();assert.equal(f.ready,1);}finally{f.art.destroy();}
});

test('reduced motion is immediately ready and destruction cancels frames and listeners',()=>{
 const f=renderer({reduced:true});f.tick();assert.equal(f.ready,1);f.art.destroy();assert.equal(f.frames.size,0);assert.equal(f.canvas.width,1);
 f.win.dispatchEvent(new Event('resize'));f.art.setTheme('dark');f.media.dispatchEvent(new Event('change'));assert.equal(f.frames.size,0);assert.deepEqual(f.errors,[]);
});

test('opening draws no visible art at time zero and fades both letters and lines to their normal opacity',()=>{
 const f=renderer();try{
  f.tick(0);assert.equal(f.draws,0);
  f.tick(400);const early=f.glyphAlpha.at(-1);assert.ok(early>0&&early<1);assert.ok(f.lineAlpha.at(-1)>0&&f.lineAlpha.at(-1)<=early);
  f.tick(400);assert.ok(f.glyphAlpha.at(-1)>early);
  f.tick(600);assert.equal(f.glyphAlpha.at(-1),1);assert.equal(f.lineAlpha.at(-1),1);
 }finally{f.art.destroy();}
});
