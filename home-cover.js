import {arrowIcon} from './icons.js';

// Opening cover is independent of content.json, so the first frame does not wait for media.
export function isHomeRoute(hash){return !hash||hash==='#/';}
const HOME_RISE={duration:1800,easing:'cubic-bezier(.65,0,.35,1)'};
const RETURN_WHEEL_DISTANCE=400,RETURN_WHEEL_PAUSE=280,RETURN_TOUCH_DISTANCE=100;

export function installHomeCover({win=window,doc=document,loadArt=()=>import('./cover-art.js')}={}){
 const root=doc.documentElement,reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let wasHome=false,active=null,browseInput=null,uninstalled=false;
 const theme=()=>root.dataset.theme==='dark'?'dark':'light';
 const colors=()=>{
  const css=win.getComputedStyle(root);
  return {primary:css.getPropertyValue('--red').trim(),secondary:css.getPropertyValue('--blue').trim(),background:css.getPropertyValue('--bg').trim()};
 };
 const route=()=>{
  const home=isHomeRoute(win.location.hash),enteredHome=home&&!wasHome;
  wasHome=home;
  if(!home){
   browseInput?.abort();browseInput=null;
   if(active)active.dismiss(true,false);
   else{delete root.dataset.homeCover;win.clearTimeout(win.__portfolioCoverFallback);}
  }else if(enteredHome&&!active)mount();
 };
 function allowReturn(){
  browseInput=new AbortController();
  const options={passive:true,signal:browseInput.signal};
  const atTop=()=>win.scrollY<=1;
  const canReturn=e=>atTop()&&!e.target?.closest?.('.header, input, textarea, select, [contenteditable=true]');
  let distance=0,lastWheel=0,touchStart=null;
  win.addEventListener('wheel',e=>{
   if(e.ctrlKey||!canReturn(e)||e.deltaY>=0||Math.abs(e.deltaX)>-e.deltaY){distance=0;return;}
   const now=win.performance.now();
   if(now-lastWheel>RETURN_WHEEL_PAUSE)distance=0;
   lastWheel=now;
   const unit=e.deltaMode===1?16:e.deltaMode===2?win.innerHeight:1;
   // A single large wheel event must still be followed by another upward input.
   distance+=Math.min(-e.deltaY*unit,RETURN_WHEEL_DISTANCE/2);
   if(distance>=RETURN_WHEEL_DISTANCE)mount(true);
  },options);
  win.addEventListener('touchstart',e=>{
   const touch=e.touches[0];
   touchStart=e.touches.length===1&&canReturn(e)?{x:touch.clientX,y:touch.clientY}:null;
  },options);
  win.addEventListener('touchmove',e=>{
   if(!touchStart||e.touches.length!==1||!canReturn(e)){touchStart=null;return;}
   const touch=e.touches[0],distance=touch.clientY-touchStart.y;
   if(distance>=RETURN_TOUCH_DISTANCE&&distance>Math.abs(touch.clientX-touchStart.x))mount(true);
  },options);
 }
 function mount(returning=false){
  browseInput?.abort();browseInput=null;
  const abort=new AbortController(),inertNodes=new Map();
  let art=null,closed=false,ready=false,transitioning=false,transitionTimer=0,touchY=null,wheelDistance=0;
  let animations=[];
  const listen=(target,type,fn,options={})=>target.addEventListener(type,fn,{...options,signal:abort.signal});
  const overlay=doc.createElement('section');overlay.className='home-cover';overlay.setAttribute('aria-label','PORTFOLIO');
  overlay.innerHTML=`<canvas class="home-cover-art" aria-label="PORTFOLIO — 交互作品集封面"></canvas><button class="home-cover-down" type="button" aria-label="向下浏览作品 / Explore the portfolio" disabled>${arrowIcon()}</button>`;
  const canvas=overlay.querySelector('canvas'),down=overlay.querySelector('button');
  win.scrollTo(0,0);
  doc.body.append(overlay);root.dataset.homeCover=returning?'returning':'entering';
  win.clearTimeout(win.__portfolioCoverFallback);
  const app=doc.getElementById('app');
  const protectContent=()=>{
   for(const node of doc.querySelectorAll('#app > main,#app > footer')){
    if(!inertNodes.has(node))inertNodes.set(node,node.inert);
    node.inert=true;
   }
  };
  protectContent();
  const contentObserver=new win.MutationObserver(protectContent);
  if(app)contentObserver.observe(app,{childList:true});
  const themeObserver=new win.MutationObserver(()=>art?.setTheme(theme(),colors()));
  themeObserver.observe(root,{attributes:true,attributeFilter:['data-theme','style']});
  function clearTransition(){
   win.clearTimeout(transitionTimer);
   for(const animation of animations){animation.onfinish=null;animation.cancel();}
   animations=[];
   transitioning=false;
  }
  function finish(focusContent,reopen=false){
   if(closed)return;closed=true;win.clearTimeout(safetyTimer);clearTransition();
   abort.abort();contentObserver.disconnect();themeObserver.disconnect();art?.destroy();overlay.remove();
   for(const [node,wasInert] of inertNodes)node.inert=wasInert;
   delete root.dataset.homeCover;active=null;
   const main=doc.getElementById('main');
   if(focusContent){
    if(main){const previous=main.getAttribute('tabindex');main.setAttribute('tabindex','-1');main.focus({preventScroll:true});if(previous===null)main.removeAttribute('tabindex');else main.setAttribute('tabindex',previous);}
   }
   doc.dispatchEvent(new win.CustomEvent('portfolio-cover-dismissed'));
   if(reopen)allowReturn();
  }
  function dismiss(immediate=false,focusContent=true){
   if(closed)return;
   if(immediate){finish(focusContent,ready&&focusContent);return;}
   if(transitioning)return;
   if(!ready||reduced.matches||!doc.getElementById('main')){finish(focusContent,true);return;}
   overlay.inert=true;
   art?.freeze();
   playTransition(false,()=>finish(focusContent,true));
  }
  function playTransition(reverse,done){
   transitioning=true;
   root.dataset.homeCover=reverse?'returning':'fading';
   overlay.inert=true;
   const main=doc.getElementById('main');
   const viewport=win.visualViewport;
   const bottom=viewport?viewport.offsetTop+viewport.height:win.innerHeight;
   const distance=Math.max(0,bottom-main.getBoundingClientRect().top);
   const duration=reverse?HOME_RISE.duration:HOME_RISE.duration/1.4;
   const options={...HOME_RISE,duration,direction:reverse?'reverse':'normal',fill:'both'};
   for(const node of doc.querySelectorAll('#app > main,#app > footer')){
    animations.push(node.animate([{transform:`translateY(${distance}px)`},{transform:'translateY(0)'}],options));
   }
   const fade=overlay.animate([{opacity:1},{opacity:0}],options);
   animations.push(fade);
   fade.onfinish=done;
   transitionTimer=win.setTimeout(done,duration+100);
  }
  let safetyTimer;
  const guard=()=>{safetyTimer=win.setTimeout(()=>{if(doc.hidden)guard();else dismiss(true,false);},10000);};
  guard();
  active={dismiss};
  doc.dispatchEvent(new win.CustomEvent('portfolio-cover-started'));
  listen(down,'click',()=>dismiss());
  listen(win,'wheel',e=>{
   if(e.ctrlKey||e.target?.closest?.('.header'))return;
   e.preventDefault();if(!ready)return;
   const distance=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?win.innerHeight:1);
   wheelDistance=distance>0?wheelDistance+distance:0;if(wheelDistance>12)dismiss();
  },{passive:false});
  listen(overlay,'touchstart',e=>{touchY=e.touches.length===1?e.touches[0].clientY:null;},{passive:true});
  listen(overlay,'touchmove',e=>{
   if(e.touches.length!==1||touchY===null)return;e.preventDefault();
   if(ready&&touchY-e.touches[0].clientY>30)dismiss();
  },{passive:false});
  listen(doc,'keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();if(returning&&!ready)finish(true,true);else dismiss();return;}
   if(e.target?.closest?.('input,textarea,select,[contenteditable=true],.header'))return;
   if(['ArrowDown','PageDown',' ','End'].includes(e.key)){e.preventDefault();if(ready)dismiss();}
  });
  // The existing skip link must also be able to get past the opening cover.
  const skip=doc.querySelector('.skip');if(skip)listen(skip,'click',e=>{e.preventDefault();finish(true,true);});
  function enter(){
   if(closed)return;
   root.dataset.homeCover='entering';
   clearTransition();
   overlay.inert=false;
   loadArt().then(({createPortfolioCover})=>{
    if(closed)return;
    art=createPortfolioCover(canvas,{
     theme:theme(),colors:colors(),
     onReady(){if(closed)return;ready=true;root.dataset.homeCover='ready';down.disabled=false;win.clearTimeout(safetyTimer);},
     onError(error){console.warn('Opening cover unavailable:',error);dismiss(true,false);},
    });
   }).catch(error=>{console.warn('Opening cover unavailable:',error);dismiss(true,false);});
  }
  if(returning&&!reduced.matches&&doc.getElementById('main'))playTransition(true,enter);
  else enter();
 }
 function onPageShow(event){
  if(event.persisted&&!active){wasHome=false;route();}
  if(active)win.scrollTo(0,0);
 }
 win.addEventListener('hashchange',route);
 win.addEventListener('pageshow',onPageShow);
 route();
 return ()=>{if(uninstalled)return;uninstalled=true;win.removeEventListener('hashchange',route);win.removeEventListener('pageshow',onPageShow);browseInput?.abort();active?.dismiss(true,false);};
}

if(typeof window!=='undefined'&&typeof document!=='undefined')installHomeCover();
