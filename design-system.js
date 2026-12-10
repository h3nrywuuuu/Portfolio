import {imageAttrs} from './media.js';
import {fonts,textChange} from './enhancements.js';
export const textRoles=[['display',48],['heading',32],['body',20],['caption',13]];
export function textRole(size){return Number(size)>=40?'display':Number(size)>=26?'heading':Number(size)>=17?'body':'caption';}
export function normalizeTextSizes(data){for(const item of data.items)for(const b of item.blocks){if(b.typography)b.typography.size=textRoles.find(([r])=>r===textRole(b.typography.size||20))[1];for(const runs of Object.values(b.runs||{}))for(const run of runs)if(run.style.size)run.style.size=textRoles.find(([r])=>r===textRole(run.style.size))[1];}return data;}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coverSizes=(item,key,lang)=>item.coverTextSizes?.[key]?.[lang]||[];

function saveCoverSizes(item,key,lang,runs){
 const merged=[];
 for(const run of runs){
  const previous=merged.at(-1);
  if(previous?.to===run.from&&previous.size===run.size)previous.to=run.to;
  else merged.push({...run});
 }
 item.coverTextSizes??={};
 item.coverTextSizes[key]??={};
 item.coverTextSizes[key][lang]=merged;
}

export function setCoverTextSize(item,key,lang,from,to,size){
 const runs=[];
 for(const run of coverSizes(item,key,lang)){
  if(run.from<from)runs.push({...run,to:Math.min(run.to,from)});
  if(run.to>to)runs.push({...run,from:Math.max(run.from,to)});
 }
 if(size!==null)runs.push({from,to,size});
 saveCoverSizes(item,key,lang,runs.sort((a,b)=>a.from-b.from));
}

export function updateCoverText(item,key,lang,next,selection){
 const old=item[key][lang],sizes=coverSizes(item,key,lang);
 if(old===next)return;
 if(sizes.length){
  let {from,to,newEnd}=textChange(old,next);
  if(selection){
   const end=selection.to+next.length-old.length;
   if(end>=selection.from&&old.slice(0,selection.from)===next.slice(0,selection.from)&&old.slice(selection.to)===next.slice(end)){
    ({from,to}=selection);
    newEnd=end;
   }
  }
  const delta=newEnd-to;
  const runs=sizes.filter(run=>run.from<from).map(run=>({...run,to:Math.min(run.to,from)}));
  const inherited=sizes.find(run=>from===to?run.from<from&&run.to>=from:run.from<=from&&run.to>from);
  if(inherited&&newEnd>from)runs.push({from,to:newEnd,size:inherited.size});
  for(const run of sizes){
   if(run.to>to)runs.push({...run,from:Math.max(run.from,to)+delta,to:run.to+delta});
  }
  saveCoverSizes(item,key,lang,runs);
 }
 item[key][lang]=next;
}

export function coverTextMarkup(item,key,lang,editing=false){
 const value=item[key][lang],sizes=coverSizes(item,key,lang);
 const trailingBreak=editing&&value.endsWith('\n')?'<br>':'';
 if(!sizes.length)return esc(value)+trailingBreak;
 const fragment=(text,size)=>text.split('\n').map(part=>{
  if(!part)return '';
  return size===undefined?`<span>${esc(part)}</span>`:`<span class="cover-sized-text" style="--cover-size:${Number(size)}">${esc(part)}</span>`;
 }).join('\n');
 let html='',offset=0;
 for(const {from,to,size} of sizes){
  html+=fragment(value.slice(offset,from))+fragment(value.slice(from,to),size);
  offset=to;
 }
 return html+fragment(value.slice(offset))+trailingBreak;
}

export function detailHero(item,lang,editing=false){
 const editor=key=>editing?` class="edit-${key}" id="${key}" contenteditable="plaintext-only" role="textbox" aria-label="${key==='title'?(lang==='zh'?'封面标题':'Cover title'):(lang==='zh'?'封面简介':'Cover subtitle')}"`:'';
 return `<section class="project-hero"><img class="hero-image" ${imageAttrs(item.cover,{hero:true})} src="${esc(item.cover)}" alt="${esc(item.title[lang])}"><div class="hero-shade"></div><div class="hero-copy"><h1${editor('title')} style="font-family:${esc(fonts[item.headingFont]||fonts.sans)};font-weight:${item.headingWeight||800}">${coverTextMarkup(item,'title',lang,editing)}</h1><p${editor('subtitle')}>${coverTextMarkup(item,'subtitle',lang,editing)}</p></div></section>`;
}
