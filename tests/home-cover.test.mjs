import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {installHomeCover,isHomeRoute} from '../home-cover.js';

class Node extends EventTarget{
 constructor(tag='div'){super();this.tag=tag;this.children=[];this.attrs=new Map();this.dataset={};this.inert=false;this.disabled=false;this.style={setProperty(){},removeProperty(){}};}
 append(node){this.children.push(node);node.parent=this;}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
 set innerHTML(value){this.html=value;this.append(new Node('canvas'));const button=new Node('button');button.disabled=value.includes(' disabled');this.append(button);}
 querySelector(tag){return this.children.find(n=>n.tag===tag)||null;}
 contains(node){return node===this||this.children.some(n=>n.contains(node));}
 closest(){return null;}
 setAttribute(k,v){this.attrs.set(k,v);}
 getAttribute(k){return this.attrs.get(k)??null;}
 removeAttribute(k){this.attrs.delete(k);}
 focus(){this.focused=true;}
 getBoundingClientRect(){return {top:this.top??0};}
 animate(frames,options){return this.animation={frames,options,cancel(){}};}
}
function fixture({hash='',reduced=false,loadFailure=false}={}){
 const root=new Node('html'),body=new Node('body'),app=new Node(),main=new Node('main'),footer=new Node('footer'),skip=new Node('a');
 root.dataset.theme='dark';app.append(main);app.append(footer);body.append(app);
 const doc=new EventTarget();Object.assign(doc,{documentElement:root,body,hidden:false,createElement:tag=>new Node(tag),getElementById:id=>({app,main})[id],querySelectorAll:()=>app.children,querySelector:()=>skip});
 const win=new EventTarget(),timers=new Map(),observers=[];let serial=0,clock=0,loads=0,ready,errors,destroyed=0,lastTheme='dark';
 Object.assign(win,{location:{hash},innerHeight:800,scrollY:0,scrollTo(x,y){this.scrollY=y;},performance:{now:()=>clock},matchMedia:()=>({matches:reduced}),CustomEvent:class extends Event{constructor(type){super(type);}},MutationObserver:class{constructor(fn){this.fn=fn;observers.push(this);}observe(){}disconnect(){this.stopped=true;}},setTimeout:(fn,delay)=>{timers.set(++serial,{fn,at:clock+delay});return serial;},clearTimeout:id=>timers.delete(id)});
 win.getComputedStyle=()=>({getPropertyValue:()=>''});
 const loadArt=async()=>{loads++;if(loadFailure)throw Error('test load failure');return {createPortfolioCover(canvas,options){ready=options.onReady;errors=options.onError;return {setTheme:v=>lastTheme=v,freeze(){},destroy:()=>destroyed++};}};};
 const stop=installHomeCover({win,doc,loadArt});
 return {win,doc,root,body,main,footer,timers,observers,stop,get loads(){return loads;},get destroyed(){return destroyed;},get theme(){return lastTheme;},get overlay(){return body.children.find(n=>n.className==='home-cover');},ready:()=>ready(),error:()=>errors(Error('draw failure')),async settle(){await Promise.resolve();await Promise.resolve();},advance(ms){clock+=ms;for(const [id,timer]of [...timers])if(timer.at<=clock){timers.delete(id);timer.fn();}},route(hash){win.location.hash=hash;win.dispatchEvent(new Event('hashchange'));},wheel(deltaY){const e=new Event('wheel',{cancelable:true});Object.defineProperty(e,'deltaY',{value:deltaY});win.dispatchEvent(e);return e;},key(key){const e=new Event('keydown',{cancelable:true});Object.defineProperty(e,'key',{value:key});doc.dispatchEvent(e);},swipe(){for(const [name,y]of [['touchstart',200],['touchmove',120]]){const e=new Event(name,{cancelable:true});Object.defineProperty(e,'touches',{value:[{clientY:y}]});this.overlay.dispatchEvent(e);}}};
}

test('cover detects the home route',()=>{
 assert.ok(isHomeRoute(''));assert.ok(isHomeRoute('#/'));
 for(const hash of ['#/work/example','#/projects','#/about','#/studio'])assert.equal(isHomeRoute(hash),false);
});

test('actual animation completion reveals navigation; scrolling disposes the cover and unlocks content',async()=>{
 const f=fixture();try{await f.settle();assert.equal(f.root.dataset.homeCover,'entering');assert.equal(f.main.inert,true);assert.equal(f.overlay.querySelector('button').disabled,true);
 f.wheel(80);assert.equal(f.root.dataset.homeCover,'entering');
 f.ready();assert.equal(f.root.dataset.homeCover,'ready');assert.equal(f.overlay.querySelector('button').disabled,false);
 f.win.innerHeight=800;f.win.visualViewport={offsetTop:10,height:740};f.main.top=22;
 f.wheel(80);assert.ok(f.overlay);assert.equal(f.root.dataset.homeCover,'fading');assert.equal(f.destroyed,0);
 assert.deepEqual(f.overlay.animation.frames,[{opacity:1},{opacity:0}]);assert.equal(f.overlay.animation.options.duration,f.main.animation.options.duration);
 assert.equal(Math.round(f.main.animation.options.duration),1286);
 assert.equal(f.main.animation.frames[0].transform,'translateY(728px)');assert.equal(f.main.animation.frames[1].transform,'translateY(0)');
 f.overlay.animation.onfinish();assert.equal(f.overlay,undefined);assert.equal(f.root.dataset.homeCover,undefined);assert.equal(f.main.inert,false);assert.equal(f.main.focused,true);assert.equal(f.destroyed,1);
 f.route('#/');assert.equal(f.loads,1);f.route('#/about');f.route('#/');assert.equal(f.loads,2);
 }finally{f.stop();}
});

test('theme changes and app rerenders do not restart the cover',async()=>{
 const f=fixture();try{await f.settle();f.ready();f.root.dataset.theme='light';f.observers[1].fn();assert.equal(f.theme,'light');
 const replacement=new Node('main');f.body.children[0].append(replacement);f.observers[0].fn();assert.equal(replacement.inert,true);assert.equal(f.loads,1);assert.equal(f.root.dataset.homeCover,'ready');
 f.overlay.querySelector('button').dispatchEvent(new Event('click'));f.advance(1400);assert.equal(replacement.inert,false);
 }finally{f.stop();}
});

test('upward wheel input only returns from the top after sustained intent, then replays the entrance',async()=>{
 const f=fixture();try{
  await f.settle();f.ready();f.wheel(80);f.overlay.animation.onfinish();
  f.win.scrollY=160;f.wheel(-250);f.wheel(-250);assert.equal(f.overlay,undefined);
  f.win.scrollY=0;assert.equal(f.wheel(-250).defaultPrevented,false);assert.equal(f.overlay,undefined);
  f.advance(300);f.wheel(-250);assert.equal(f.overlay,undefined);
  f.wheel(30);f.wheel(-180);f.wheel(-180);f.wheel(-39);assert.equal(f.overlay,undefined);
  f.wheel(-1);assert.equal(f.root.dataset.homeCover,'returning');assert.equal(f.loads,1);
  assert.equal(f.main.animation.options.direction,'reverse');
  assert.equal(f.overlay.animation.options.direction,'reverse');
  f.wheel(100);assert.equal(f.root.dataset.homeCover,'returning');
  f.overlay.animation.onfinish();assert.equal(f.root.dataset.homeCover,'entering');
  await f.settle();assert.equal(f.loads,2);f.ready();assert.equal(f.root.dataset.homeCover,'ready');
 }finally{f.stop();}
});

test('touch return needs a deliberate downward swipe starting at the top',async()=>{
 const f=fixture({reduced:true});try{
  await f.settle();f.ready();f.swipe();
  const touch=(type,x,y)=>{const e=new Event(type);Object.defineProperty(e,'touches',{value:[{clientX:x,clientY:y}]});f.win.dispatchEvent(e);};
  f.win.scrollY=10;touch('touchstart',0,100);f.win.scrollY=0;touch('touchmove',0,220);assert.equal(f.overlay,undefined);
  touch('touchstart',0,100);touch('touchmove',120,210);assert.equal(f.overlay,undefined);
  touch('touchstart',0,100);touch('touchmove',0,150);assert.equal(f.overlay,undefined);
  touch('touchmove',0,205);assert.equal(f.root.dataset.homeCover,'entering');
  await f.settle();assert.equal(f.loads,2);
 }finally{f.stop();}
});

test('leaving during the reverse transition cancels its pending entrance',async()=>{
 const f=fixture();try{
  await f.settle();f.ready();f.wheel(80);f.overlay.animation.onfinish();
  f.wheel(-200);f.wheel(-200);
  assert.equal(f.root.dataset.homeCover,'returning');
  f.route('#/about');f.advance(2000);await f.settle();
  assert.equal(f.overlay,undefined);assert.equal(f.loads,1);assert.equal(f.main.inert,false);
 }finally{f.stop();}
});

test('touch swipe, keyboard, reduced motion and skip all release the cover',async()=>{
 for(const action of ['swipe','key','skip']){const f=fixture({reduced:true});try{await f.settle();f.ready();if(action==='swipe')f.swipe();else if(action==='key')f.key('PageDown');else f.doc.querySelector().dispatchEvent(new Event('click',{cancelable:true}));assert.equal(f.overlay,undefined);assert.equal(f.main.inert,false);}finally{f.stop();}}
});

test('route changes during loading cannot resurrect a stale overlay',async()=>{
 const f=fixture();f.route('#/work/example');await f.settle();assert.equal(f.overlay,undefined);assert.equal(f.root.dataset.homeCover,undefined);assert.equal(f.main.inert,false);f.stop();
});

test('deep link defers the renderer until navigating home',async()=>{
 const f=fixture({hash:'#/work/example'});try{await f.settle();assert.equal(f.loads,0);f.route('#/');await f.settle();assert.equal(f.loads,1);}finally{f.stop();}
});

test('animation timeout unlocks the page and lets the next home visit try again',async()=>{
 const f=fixture();try{await f.settle();f.advance(10000);assert.equal(f.main.inert,false);assert.equal(f.overlay,undefined);f.route('#/');assert.equal(f.loads,1);f.route('#/about');f.route('#/');assert.equal(f.loads,2);}finally{f.stop();}
});

test('renderer failure unlocks the existing content',async()=>{
 const f=fixture();try{await f.settle();const warn=console.warn;console.warn=()=>{};try{f.error();}finally{console.warn=warn;}assert.equal(f.overlay,undefined);assert.equal(f.main.inert,false);assert.equal(f.destroyed,1);}finally{f.stop();}
});

test('cover assets are included in dev allowlist, production copy and early page loading',async()=>{
 const [server,build,html]=await Promise.all(['scripts/server-v3.mjs','scripts/build.mjs','index.html'].map(p=>readFile(p,'utf8')));
 for(const file of ['home-cover.js','cover-art.js','home-cover.css']){assert.ok(server.includes(`'${file}'`));assert.ok(build.includes(`'${file}'`));}
 assert.ok(html.indexOf('src="./home-cover.js"')<html.indexOf('src="./app.js"'));assert.ok(!html.includes('portfolio-home-cover-seen-v1'));
});
