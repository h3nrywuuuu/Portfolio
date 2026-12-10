// The approved standalone cover, isolated from the site's router and theme controls.
export function createPortfolioCover(canvas,{theme='dark',colors,onReady=()=>{},onError=()=>{}}={}){

// 独立 Canvas 实现，无网络资源。参考图采用接近方形的纵向构图。
const CONFIG={duration:1700,stagger:35,slices:133,twist:.14,baseRotation:.10,baseScale:1.06,textScale:.7,hoverRadius:140,hoverLift:30,hoverScale:.10,hoverResponse:12,hoverTiltX:.48,hoverTiltY:-.62};
const RIPPLE={travel:1200*8/9,response:1200*5/9,lift:27.3,scale:.091,tiltX:.117,tiltY:-.1495,edgeForce:.35};
// 唯一的公共基座：水平空间中的正方形，投影后为菱形。
// 九个字母连接同一个底框；按投影后的轮廓方向选择落点，底端始终固定。
function rotateBase(p){const u=(p.x-595)*CONFIG.baseScale,v=(p.y-800)*520/350*CONFIG.baseScale,c=Math.cos(CONFIG.baseRotation),s=Math.sin(CONFIG.baseRotation);return {x:595+u*c-v*s,y:800+(u*s+v*c)*350/520};}
const BASE=[{x:595,y:450},{x:1115,y:800},{x:595,y:1150},{x:75,y:800}].map(rotateBase);
function basePoint(u){const v=((u%1)+1)%1*4,i=Math.floor(v),t=v-i,a=BASE[i],b=BASE[(i+1)%4];return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}
const ctx=canvas.getContext('2d',{alpha:false});
if(!ctx)throw new Error('Canvas is unavailable');
const events=new AbortController();let disposed=false,ready=false,hiddenAt=document.hidden?performance.now():null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let light=theme==='light';
let background,strokes;
const layouts=[
 ['P',324,351,-.77,.14,.14,142],['O',468,235,-.67,.14,.14,142],
 ['R',583,117,-.87,.14,.14,142],['T',447,456,-.82,.14,.14,142],
 ['F',584,336,-.84,.14,.14,142],['O',725,238,-.65,.14,.14,142],
 ['L',591,594,-.87,.14,.14,142],['I',721,455,-.81,.14,.14,142],
 ['O',850,345,-.67,.14,.14,142]
];
let w=0,h=0,scale=1,ox=0,oy=0,start=performance.now(),raf=0,dpr=1,lastDraw=0,needsMotion=true;
const pointer={x:-9999,y:-9999};
let ripples=[];
// 从真实字形的内外轮廓采样，O 的内圈和 P/R 的字腔也会产生丝线。
const glyphCache=new Map();
function glyph(char){
 if(glyphCache.has(char))return glyphCache.get(char);
 const c=document.createElement('canvas');c.width=200;c.height=210;
 const g=c.getContext('2d',{willReadFrequently:true});
 // 同一 110×110 字格，恢复正常的 14 单位笔画，大小和字间距保持不变。
 g.save();g.translate(45,52);g.fillStyle='#fff';
 const rect=(x,y,w,h)=>g.fillRect(x,y,w,h);
 if(char==='O'){
  g.beginPath();g.ellipse(55,55,55,55,0,0,Math.PI*2);g.fill();
  g.globalCompositeOperation='destination-out';g.beginPath();g.ellipse(55,55,41,41,0,0,Math.PI*2);g.fill();
 }else if(char==='P'||char==='R'){
  rect(0,0,14,110);
  g.beginPath();g.moveTo(12,0);g.lineTo(70,0);g.bezierCurveTo(122,0,122,74,70,74);g.lineTo(12,74);g.closePath();g.fill();
  if(char==='R'){g.beginPath();g.moveTo(60,62);g.lineTo(77,62);g.lineTo(110,110);g.lineTo(93,110);g.closePath();g.fill();}
  g.globalCompositeOperation='destination-out';g.beginPath();g.moveTo(14,14);g.lineTo(70,14);g.bezierCurveTo(103,14,103,60,70,60);g.lineTo(14,60);g.closePath();g.fill();
 }else if(char==='T'){rect(0,0,110,14);rect(48,0,14,110);}
 else if(char==='F'){rect(0,0,14,110);rect(0,0,110,14);rect(0,47,90,14);}
 else if(char==='L'){rect(0,0,14,110);rect(0,96,110,14);}
 else if(char==='I'){rect(48,0,14,110);}
 g.restore();
 const a=g.getImageData(0,0,200,210).data;
 const dark=document.createElement('canvas');dark.width=200;dark.height=210;
 const d=dark.getContext('2d');d.drawImage(c,0,0);d.globalCompositeOperation='source-in';d.fillStyle='#111';d.fillRect(0,0,200,210);
 const result={image:c,darkImage:dark,...traceContours(a,200,210)};glyphCache.set(char,result);return result;
}
// 沿像素边界追踪真正的闭合轮廓。字腔独立闭合，不能用极角排序串接内外边缘。
function traceContours(alpha,width,height){
 const edges=new Map(),key=(x,y)=>y*(width+1)+x;
 const filled=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&alpha[(y*width+x)*4+3]>150;
 function add(x,y,u,v){const k=key(x,y);if(!edges.has(k))edges.set(k,[]);edges.get(k).push(key(u,v));}
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(filled(x,y)){
  if(!filled(x,y-1))add(x,y,x+1,y);
  if(!filled(x+1,y))add(x+1,y,x+1,y+1);
  if(!filled(x,y+1))add(x+1,y+1,x,y+1);
  if(!filled(x-1,y))add(x,y+1,x,y);
 }
 const points=[],contours=[];
 while(edges.size){
  const first=edges.keys().next().value,loop=[];let current=first;
  do{
   loop.push({x:current%(width+1)-100,y:Math.floor(current/(width+1))-107});
   const next=edges.get(current);if(!next)break;
   const dest=next.pop();if(!next.length)edges.delete(current);current=dest;
  }while(current!==first);
  if(current!==first||loop.length<20)continue;
  const simplified=simplifyContour(loop,1),begin=points.length,count=simplified.length;
  points.push(...simplified);
  contours.push({begin,count});
 }
 return {points,contours};
}
// Ramer–Douglas–Peucker：在亚像素误差内去掉直线上的冗余点，保留转角和字腔。
function simplifyContour(loop,tolerance){
 const p=loop.concat([loop[0]]),keep=new Set([0,p.length-1]),stack=[[0,p.length-1]],limit=tolerance*tolerance;
 while(stack.length){const [a,b]=stack.pop(),u=p[a],v=p[b],dx=v.x-u.x,dy=v.y-u.y,len=dx*dx+dy*dy;let best=limit,index=-1;
  for(let i=a+1;i<b;i++){const q=p[i],t=len?Math.max(0,Math.min(1,((q.x-u.x)*dx+(q.y-u.y)*dy)/len)):0,d=(q.x-u.x-t*dx)**2+(q.y-u.y-t*dy)**2;if(d>best){best=d;index=i;}}
  if(index>=0){keep.add(index);stack.push([a,index],[index,b]);}
 }
 return [...keep].sort((a,b)=>a-b).slice(0,-1).map(i=>p[i]);
}
const letters=layouts.map((l,i)=>({x:l[1],y:l[2],z:l[3],rx:l[4],ry:l[5],size:l[6],i,...glyph(l[0]),hover:0,hoverVelocity:0,tiltX:0,tiltY:0,paths:null,pathMatrix:null}));
const startTravel=.30;
const openingDuration=(CONFIG.duration+(letters.length-1)*CONFIG.stagger)*(1-startTravel);
// 恢复缩小 30% 版本的中心坐标和间距；与当前字形宽度解耦，避免换字重挤动布局。
for(const l of letters){l.x=595+(l.x-587)*.7;l.y=450+(l.y-355.5)*.7;l.size*=CONFIG.textScale;}
// 完整闭合轮廓按周长映射到同一个正方形，避免凹字形的径向投影反复折返。
// 逐字寻找最小角度差的起点，保留轻微扭转，不把各字强行接到同一个序号。
for(const l of letters){
 l.anchors=[];const mappedPoints=[],mappedContours=[];
 for(const loop of l.contours){
  let area=0,total=0;const lengths=[];
  for(let k=0;k<loop.count;k++){const p=l.points[loop.begin+k],q=l.points[loop.begin+(k+1)%loop.count];lengths.push(total);total+=Math.hypot(q.x-p.x,q.y-p.y);area+=p.x*q.y-p.y*q.x;}
  const direction=area>=0?1:-1,m=matrix(l);let bestPhase=0,bestCost=Infinity;
  const normalized=lengths.map((_,k)=>{const q=point(l.points[loop.begin+k],m),len=Math.hypot(q.x,q.y)||1;return {x:q.x/len,y:q.y/len};});
  function evaluatePhase(phase){let cost=0;
   for(let k=0;k<loop.count;k++){
    const q=normalized[k],a=basePoint(phase+direction*lengths[k]/total),alen=Math.hypot(a.x-595,a.y-800)||1;
    cost+=1-(q.x*(a.x-595)+q.y*(a.y-800))/alen;
   }
   if(cost<bestCost){bestCost=cost;bestPhase=phase;}
  }
  for(let candidate=0;candidate<32;candidate++)evaluatePhase(candidate/32);
  const coarsePhase=bestPhase;for(let offset=-3;offset<=3;offset++)evaluatePhase(coarsePhase+offset/128);
  const begin=mappedPoints.length;
  for(let k=0;k<loop.count;k++){
   const p=l.points[loop.begin+k],q=l.points[loop.begin+(k+1)%loop.count],u=bestPhase+direction*lengths[k]/total,v=bestPhase+direction*(k+1<loop.count?lengths[k+1]/total:1);
   mappedPoints.push(p);l.anchors.push(basePoint(u));
   // 简化轮廓后仍精确保留公共底框四个角，避免长线段把方框切成三角形。
   const cuts=[];for(let corner=Math.floor(Math.min(u,v)*4)+1;corner<Math.max(u,v)*4-1e-8;corner++){const f=(corner/4-u)/(v-u);if(f>1e-8&&f<1-1e-8)cuts.push({f,u:corner/4});}
   cuts.sort((a,b)=>a.f-b.f);for(const cut of cuts){mappedPoints.push({x:p.x+(q.x-p.x)*cut.f,y:p.y+(q.y-p.y)*cut.f});l.anchors.push(basePoint(cut.u));}
  }
  mappedContours.push({begin,count:mappedPoints.length-begin});
 }
 l.points=mappedPoints;l.contours=mappedContours;
}
function resize(){
 w=canvas.clientWidth||innerWidth;
 h=canvas.clientHeight||innerHeight;
 dpr=Math.min(devicePixelRatio||1,1.75);
 canvas.width=Math.round(w*dpr);
 canvas.height=Math.round(h*dpr);
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const fit=Math.min(w/1190,h/1080);
 const portrait=w<h;
 const touchLandscape=!portrait&&w<=1366&&matchMedia('(pointer: coarse)').matches;
 // Zoom around the letters, letting the outer threads run off the sides.
 // A height cap leaves room for the navigation and the down arrow on short screens.
 scale=portrait?Math.min(fit*1.95,h/940)*.8:touchLandscape?Math.min(fit*1.2,h/940)*.8:fit;
 ox=w/2-595*scale;
 oy=(h-1080*fit)/2+450*(fit-scale);
 wake();
}
// 五次 S 曲线：起止速度及加速度为零，中段加速，末段柔和停稳。
const ease=t=>t*t*t*(t*(t*6-15)+10);
// Rz · Ry · Rx 的正交投影：鼠标绕 X/Y 轴倾转，字面与轮廓共用矩阵。
function matrix(l,ripple=0){const c=Math.cos(l.z),s=Math.sin(l.z),rx=l.rx+l.tiltX+RIPPLE.tiltX*ripple,ry=l.ry+l.tiltY+RIPPLE.tiltY*ripple,cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),k=l.size/150*(1+CONFIG.hoverScale*l.hover+RIPPLE.scale*ripple);return [c*cy*k,s*cy*k,(c*sy*sx-s*cx)*k,(s*sy*sx+c*cx)*k];}
const sliceData=Array.from({length:CONFIG.slices},(_,i)=>{
 const t=i/CONFIG.slices,blend=Math.pow(t,1.36),a=CONFIG.twist*Math.sin(Math.PI*t);
 return {t,blend,motion:1-blend,c:Math.cos(a),s:Math.sin(a),mix:ease(Math.max(0,Math.min(1,(t-.15)/.72))),fade:Math.pow(1-t,.95)};
});
function hex(value,fallback){return /^#[0-9a-f]{6}$/i.test(value)?value:fallback;}
function rgb(value){return value.slice(1).match(/../g).map(channel=>parseInt(channel,16));}
function applyColors(palette={}){
 const primary=rgb(hex(palette.primary,light?'#d57481':'#ff949f'));
 const secondary=rgb(hex(palette.secondary,light?'#ad986f':'#b19f77'));
 background=light?'#fff':hex(palette.background,'#000');
 strokes=sliceData.map(({mix,fade})=>{
  const color=primary.map((channel,index)=>Math.round(channel+(secondary[index]-channel)*mix));
  return `rgba(${color.join(',')},${(light?.76:.57)*fade})`;
 });
}
applyColors(colors);
function pathsFor(l,m){
 if(l.paths&&m.every((v,i)=>Math.abs(v-l.pathMatrix[i])<.00025))return l.paths;
 const projected=l.points.map(p=>point(p,m));
 l.paths=sliceData.map(({t,blend,c,s})=>{
  const path=new Path2D(),cx=l.x*(1-blend)+595*blend,cy=l.y*(1-t)+800*t;
  for(const loop of l.contours){for(let k=0;k<loop.count;k++){
   const j=loop.begin+k,q=projected[j],a=l.anchors[j],u=q.x*(1-blend)+(a.x-595)*blend,v=q.y*(1-blend)+(a.y-800)*blend;
   const x=cx+u*c-v/(350/520)*s,y=cy+u*(350/520)*s+v*c;
   if(k===0)path.moveTo(x,y);else path.lineTo(x,y);
  }path.closePath();}return path;
 });l.pathMatrix=m.slice();return l.paths;
}
function point(p,m){return {x:p.x*m[0]+p.y*m[2],y:p.x*m[1]+p.y*m[3]};}
function rippleAt(index,playhead){
 let force=0;
 for(const {began,distances} of ripples){
  const distance=distances[index];
  const delay=distance*RIPPLE.travel;
  const phase=(playhead-began-delay)/RIPPLE.response;
  if(phase<=0||phase>=1)continue;
  // Lift gently, settle through neutral, then finish with a small rebound.
  const peak=.32,settle=.69;
  const motion=phase<peak?.43*ease(phase/peak)
   :phase<settle?.43*(1-ease((phase-peak)/(settle-peak)))
   :-.055*Math.sin(Math.PI*(phase-settle)/(1-settle))**2;
  const strength=1-(1-RIPPLE.edgeForce)*distance;
  force+=motion*strength;
 }
 return Math.max(-1,Math.min(1,force));
}
function draw(now){
 const dt=Math.min(2,Math.max(.25,(now-lastDraw)/(1000/60)||1));lastDraw=now;
 const playhead=Math.max(0,now-start);
 const openingProgress=reduced.matches?1:Math.min(1,playhead/openingDuration);
 const opacity=ease(openingProgress);
 if(ripples.length)ripples=ripples.filter(({began})=>playhead-began<RIPPLE.travel+RIPPLE.response);
 needsMotion=openingProgress<1||ripples.length>0;
 ctx.fillStyle=background;ctx.fillRect(0,0,w,h);
 if(opacity===0)return;
 ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);
 const poses=letters.map(l=>{
  const progress=reduced.matches?1:Math.max(0,Math.min(1,(playhead/(1-startTravel)-l.i*CONFIG.stagger)/CONFIG.duration));
  const rise=(1-startTravel)*(1-ease(progress))*1030;
  const distance=Math.hypot(pointer.x-l.x,pointer.y-(l.y+rise));
  const influence=reduced.matches||!ready?0:Math.max(0,1-distance/CONFIG.hoverRadius);
  // 临界阻尼的解析解：从静止平滑加速再减速，不周期振荡。
  // 改变目标时保留当前速度，快速移入移出不会重启动画而产生跳变。
  const seconds=dt/60,omega=CONFIG.hoverResponse,delta=l.hover-influence;
  const carry=(l.hoverVelocity+omega*delta)*seconds,decay=Math.exp(-omega*seconds);
  l.hover=influence+(delta+carry)*decay;
  l.hoverVelocity=(l.hoverVelocity-omega*carry)*decay;
  if(reduced.matches){l.hover=0;l.hoverVelocity=0;}
  if(Math.abs(l.hover-influence)>.0003||Math.abs(l.hoverVelocity)>.003)needsMotion=true;
  else{l.hover=influence;l.hoverVelocity=0;}
  // 同一进度统一控制上移、缩放和倾转，字面与等高线一起运动。
  l.tiltX=CONFIG.hoverTiltX*l.hover;l.tiltY=CONFIG.hoverTiltY*l.hover;
  const ripple=rippleAt(l.i,playhead);
  const base=matrix(l),m=ripple?matrix(l,ripple):base;
  return {l,x:l.x,y:l.y+rise-CONFIG.hoverLift*l.hover-RIPPLE.lift*ripple,base,m,ripple,progress};
 });
 // 只绘制同一高度参数上的闭合截面，逐层由字形变成公共方框。
 for(const pose of poses){
  const entrance=ease(Math.min(1,startTravel+pose.progress*2));
  const paths=pathsFor(pose.l,pose.base);
  const [a,b,c,d]=pose.base,[e,f,g,h]=pose.m;
  const det=a*d-b*c;
  // Blend the relative glyph transform into each cached section around its center.
  // The face gets the full transform and the shared square stays fixed.
  const ax=(e*d-g*b)/det-1,ay=(f*d-h*b)/det,bx=(g*a-e*c)/det,by=(h*a-f*c)/det-1;
  const pixelScale=dpr*scale;
  ctx.globalAlpha=opacity*entrance;ctx.lineWidth=.46;ctx.lineJoin='round';
  for(let step=CONFIG.slices-1;step>=1;step--){
   const s=sliceData[step],dx=(pose.x-pose.l.x)*s.motion,dy=(pose.y-pose.l.y)*(1-s.t);
   if(pose.ripple){
    const cx=pose.l.x*s.motion+595*s.blend,cy=pose.l.y*(1-s.t)+800*s.t;
    const xx=ax*s.motion,xy=ay*s.motion,yx=bx*s.motion,yy=by*s.motion;
    ctx.setTransform(pixelScale*(1+xx),pixelScale*xy,pixelScale*yx,pixelScale*(1+yy),
     dpr*ox+pixelScale*(dx-xx*cx-yx*cy),dpr*oy+pixelScale*(dy-xy*cx-yy*cy));
   }else ctx.setTransform(pixelScale,0,0,pixelScale,dpr*(ox+dx*scale),dpr*(oy+dy*scale));
   ctx.strokeStyle=strokes[step];ctx.stroke(paths[step]);
  }
 }
 ctx.globalAlpha=opacity;ctx.setTransform(dpr*scale,0,0,dpr*scale,dpr*ox,dpr*oy);
 // 白色字面最后绘制，确保始终清晰；投影矩阵与丝线顶端完全相同。
 for(const {l,x,y,m} of poses){ctx.save();ctx.translate(x,y);ctx.transform(...m,0,0);ctx.drawImage(light?l.darkImage:l.image,-100,-107);ctx.restore();}
 ctx.restore();
}

function wake(){if(!disposed&&!raf&&!document.hidden)raf=requestAnimationFrame(animate);}
function animate(now){
 raf=0;if(disposed)return;
 try{
  draw(now);
  if(!ready&&(reduced.matches||now-start>=openingDuration)){ready=true;onReady();}
  if(needsMotion)wake();
 }catch(error){destroy();onError(error);}
}
const listen=(target,type,fn,options={})=>target.addEventListener(type,fn,{...options,signal:events.signal});
listen(canvas,'pointermove',e=>{if(e.pointerType==='touch')return;const rect=canvas.getBoundingClientRect();pointer.x=(e.clientX-rect.left-ox)/scale;pointer.y=(e.clientY-rect.top-oy)/scale;wake();},{passive:true});
listen(canvas,'pointerleave',()=>{pointer.x=pointer.y=-9999;wake();});
listen(canvas,'click',e=>{
 if(!ready||reduced.matches)return;
 const rect=canvas.getBoundingClientRect();
 const x=(e.clientX-rect.left-ox)/scale,y=(e.clientY-rect.top-oy)/scale;
 const distances=letters.map(l=>Math.hypot(x-l.x,y-l.y));
 const farthest=Math.max(...distances,1);
 ripples.push({began:performance.now()-start,distances:distances.map(distance=>distance/farthest)});
 wake();
});
listen(document,'visibilitychange',()=>{
 cancelAnimationFrame(raf);raf=0;
 if(document.hidden){hiddenAt=performance.now();}
 else{const now=performance.now();if(hiddenAt!==null)start+=now-hiddenAt;hiddenAt=null;lastDraw=now;wake();}
});
listen(reduced,'change',()=>{pointer.x=pointer.y=-9999;if(reduced.matches)ripples=[];wake();});
listen(window,'resize',resize,{passive:true});
function destroy(){if(disposed)return;disposed=true;events.abort();cancelAnimationFrame(raf);raf=0;for(const l of letters)l.paths=null;glyphCache.clear();canvas.width=canvas.height=1;}
function freeze(){events.abort();cancelAnimationFrame(raf);raf=0;ripples=[];}
start=performance.now();lastDraw=start;resize();
return {
 setTheme(value,palette){if(events.signal.aborted)return;light=value==='light';applyColors(palette);wake();},
 freeze,
 destroy,
};

}
