import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../cover-art.js',import.meta.url),'utf8');
function renderer({reduced=false,fillPixels}={}){
 let now=0,id=0,ready=0,draws=0,paths=0,lastY=0,lastMatrix;const frames=new Map(),errors=[],glyphAlpha=[],lineAlpha=[],poses=[];
 const pixels=new Uint8ClampedArray(200*210*4);
 if(fillPixels)fillPixels(pixels);
 else for(let y=52;y<162;y++)for(let x=45;x<155;x++)pixels[(y*200+x)*4+3]=255;
 const context=new Proxy({getImageData:()=>({data:pixels}),stroke(){draws++;if(now>0)lineAlpha.push(this.globalAlpha);},drawImage(){if(now>0){glyphAlpha.push(this.globalAlpha);poses.push({y:lastY,matrix:lastMatrix});}},translate(x,y){lastY=y;},transform(...matrix){lastMatrix=matrix;}},{get:(target,key)=>key in target?target[key]:()=>{}});
 class Canvas extends EventTarget{constructor(){super();this.clientWidth=1190;this.clientHeight=1080;this.width=200;this.height=210;}getContext(){return context;}getBoundingClientRect(){return {left:0,top:0};}}
 const canvas=new Canvas(),doc=new EventTarget(),win=new EventTarget(),media=new EventTarget();media.matches=reduced;doc.hidden=false;doc.createElement=()=>new Canvas();
 const sandbox={document:doc,window:win,innerWidth:1190,innerHeight:1080,devicePixelRatio:1,AbortController,Path2D:class{constructor(){paths++;}moveTo(){}lineTo(){}closePath(){}},matchMedia:()=>media,performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++id,fn);return id;},cancelAnimationFrame:id=>frames.delete(id)};
 vm.createContext(sandbox);const create=vm.runInContext(source.replace('export function','function')+';createPortfolioCover',sandbox);
 const art=create(canvas,{onReady:()=>ready++,onError:error=>errors.push(error)});
 return {art,canvas,doc,win,media,frames,errors,glyphAlpha,lineAlpha,poses,get ready(){return ready;},get draws(){return draws;},get paths(){return paths;},get lastY(){return lastY;},tick(ms=1000/60){now+=ms;const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback(now);},open(){for(let i=0;i<100&&!ready;i++)this.tick();},click(x,y){canvas.dispatchEvent(Object.assign(new Event('click'),{clientX:x,clientY:y}));},hidden(value){doc.hidden=value;doc.dispatchEvent(new Event('visibilitychange'));}};
}

test('renderer signals completion only after all letters rise, then sleeps without idle redraw',()=>{
 const f=renderer();try{
 for(let i=0;i<5;i++)f.tick();
 assert.equal(f.draws,0);
 const preparedPaths=f.paths;
 f.tick(1);const initialY=f.lastY;
 for(let i=0;i<71;i++)f.tick();
 assert.equal(f.ready,0);
 f.open();
 assert.equal(f.ready,1);assert.equal(f.paths,preparedPaths);assert.equal(f.frames.size,0);assert.ok(Math.abs(initialY-f.lastY-1030*.7)<1e-8);assert.deepEqual(f.errors,[]);
 const draws=f.draws;f.tick();assert.equal(f.draws,draws);
 f.art.setTheme('light');f.tick();assert.ok(f.draws>draws);assert.equal(f.ready,1);
 }finally{f.art.destroy();}
});

test('only the clicked letter presses down while the wave lifts the other letters',()=>{
 const f=renderer();try{
  f.open();const resting=f.poses.slice(-9),cachedPaths=f.paths;
  f.click(595+(583-587)*.7,450+(117-355.5)*.7);
  f.tick(1200*5/9/4);const early=f.poses.slice(-9);
  assert.ok(early[2].y>resting[2].y);
  assert.notDeepEqual(early[2].matrix,resting[2].matrix);
  assert.deepEqual(early[6],resting[6]);
  f.tick(300);assert.ok(f.poses.at(-7).y<resting[2].y);
  f.tick(1200*4/9-300);
  assert.deepEqual(f.poses.at(-3),resting[6]);
  const farArrival=(1200*8/9)/1.3;
  const response=1200*5/9,farQuarter=farArrival+response/4;
  f.tick(farQuarter-700);
  const nearDrop=early[2].y-resting[2].y,farLift=resting[6].y-f.poses.at(-3).y;
  assert.ok(Math.abs(farLift/nearDrop-.35*27.3/45)<1e-8);
  f.tick(response/2);
  assert.equal(f.poses.at(-3).y,resting[6].y);
  f.tick(response/4-1);assert.equal(f.frames.size,1);
  f.tick(1.001);assert.deepEqual(f.poses.slice(-9),resting);assert.equal(f.frames.size,0);
  assert.ok(cachedPaths>0);assert.equal(f.paths,cachedPaths);
  f.art.freeze();f.click(592,283);assert.equal(f.frames.size,0);
  assert.deepEqual(f.errors,[]);
 }finally{f.art.destroy();}
});

test('a press owns the glyph during moving hover, settled hover and pointer exit',()=>{
 for(const [hoverFrames,exit] of [[0,false],[9,true],[75,false]]){
  const f=renderer();try{
   f.open();const resting=f.poses.at(-7).y;
   const x=595+(583-587)*.7,y=450+(117-355.5)*.7;
   f.canvas.dispatchEvent(Object.assign(new Event('pointermove'),{clientX:x,clientY:y,pointerType:'mouse'}));
   for(let i=0;i<hoverFrames;i++)f.tick();
   const clickY=f.poses.at(-7).y;
   f.click(x,clickY);
   if(exit)f.canvas.dispatchEvent(new Event('pointerleave'));
   let previous=clickY;
   for(let i=0;i<12;i++){
    f.tick();
    const position=f.poses.at(-7).y;
    assert.ok(position>previous);
    previous=position;
    if(i===5)f.click(x,clickY);
   }
   assert.ok(previous>clickY+18);
   for(let i=0;i<115;i++)f.tick();
   assert.ok(Math.abs(f.poses.at(-7).y-(resting-(exit?0:30)))<.02);
  }finally{f.art.destroy();}
 }
});

test('clicking the empty canvas sends a wave without pressing a letter down',()=>{
 const f=renderer();try{
  f.open();const resting=f.poses.slice(-9);
  f.click(595,220);
  let lifted=false;
  while(f.frames.size){
   f.tick();
   f.poses.slice(-9).forEach(({y},i)=>{assert.ok(y<=resting[i].y);lifted||=y<resting[i].y;});
  }
  assert.ok(lifted);
 }finally{f.art.destroy();}
});

test('clicks and hover are ignored across the canvas for one second without restarting the ripple',()=>{
 const f=renderer(),baseline=renderer();
 try{
  const x=595+(583-587)*.7,y=450+(117-355.5)*.7;
  for(const view of [f,baseline]){view.open();view.click(x,y);}
  f.canvas.dispatchEvent(Object.assign(new Event('pointermove'),{clientX:x,clientY:y,pointerType:'mouse'}));
  for(const wait of [80,245,245,429]){
   f.tick(wait);baseline.tick(wait);
   f.click(x,y);
   f.click(595,220);
   assert.deepEqual(f.poses.slice(-9),baseline.poses.slice(-9));
  }
  f.tick(1);
  f.click(x,y);
  f.tick(200);
  assert.ok(f.poses.at(-7).y>y+17);
  // The pointer is still over the letter when the second cooldown ends.
  for(let i=0;i<105;i++)f.tick();
  assert.ok(Math.abs(f.poses.at(-7).y-(y-30))<.02);
  assert.equal(f.frames.size,0);
 }finally{f.art.destroy();baseline.art.destroy();}
});

test('background time does not consume the opening animation',()=>{
 const f=renderer();try{for(let i=0;i<30;i++)f.tick();f.hidden(true);assert.equal(f.frames.size,0);f.tick(5000);assert.equal(f.ready,0);f.hidden(false);for(let i=0;i<30;i++)f.tick();assert.equal(f.ready,0);f.open();assert.equal(f.ready,1);}finally{f.art.destroy();}
});

test('reduced motion is immediately ready and destruction cancels frames and listeners',()=>{
 const f=renderer({reduced:true});f.open();assert.equal(f.ready,1);f.art.destroy();assert.equal(f.frames.size,0);assert.equal(f.canvas.width,1);
 f.win.dispatchEvent(new Event('resize'));f.art.setTheme('dark');f.media.dispatchEvent(new Event('change'));assert.equal(f.frames.size,0);assert.deepEqual(f.errors,[]);
});

test('opening draws no visible art at time zero and fades both letters and lines to their normal opacity',()=>{
 const f=renderer();try{
  for(let i=0;i<5;i++){
   const before=f.paths;
   f.tick(i===0?2000:1000/60);
   assert.ok(f.paths-before<=2*133);
   assert.equal(f.draws,0);
  }
  f.tick(1000);
  const early=f.glyphAlpha.at(-1);assert.ok(early>0&&early<.01);assert.ok(f.lineAlpha.at(-1)>0&&f.lineAlpha.at(-1)<=early);
  assert.equal(f.ready,0);
  for(let i=0;i<24;i++)f.tick();
  assert.ok(f.glyphAlpha.at(-1)>early);
  f.open();assert.equal(f.glyphAlpha.at(-1),1);assert.equal(f.lineAlpha.at(-1),1);
 }finally{f.art.destroy();}
});

test('clicking inside open strokes (L) or near a thin stroke (I) presses down instead of lifting',()=>{
 const rect=(pixels,x0,y0,w,h)=>{for(let y=52+y0;y<52+y0+h;y++)for(let x=45+x0;x<45+x0+w;x++)pixels[(y*200+x)*4+3]=255;};
 // L-shaped glyph: dead center (55,55) is open space, not on the 14px strokes.
 const openL=renderer({fillPixels:p=>{rect(p,0,0,14,110);rect(p,0,96,110,14);}});
 try{
  openL.open();const resting=openL.poses.slice(-9);
  openL.click(595+(591-587)*.7,450+(594-355.5)*.7);
  openL.tick(1200*5/9/4);const early=openL.poses.slice(-9);
  assert.ok(early[6].y>resting[6].y);
 }finally{openL.art.destroy();}
 // I-shaped glyph: clicking slightly beside the 14px bar still presses I down.
 const thinI=renderer({fillPixels:p=>{rect(p,48,0,14,110);}});
 try{
  thinI.open();const resting=thinI.poses.slice(-9);
  thinI.click(595+(721-587)*.7+8,450+(455-355.5)*.7-8);
  thinI.tick(1200*5/9/4);const early=thinI.poses.slice(-9);
  assert.ok(early[7].y>resting[7].y);
 }finally{thinI.art.destroy();}
});
