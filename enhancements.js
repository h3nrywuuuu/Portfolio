import {textRole} from './design-system.js';
export const fonts={sans:'"AlibabaPuHuiTi", sans-serif',smiley:'"Smiley Sans", sans-serif',serif:'"Noto Serif SC", Georgia, serif',mono:'"Courier New", monospace',system:'system-ui, sans-serif'};
// Whole-text styling is paragraph styling, regardless of which editor applied it.
export function coversParagraph(block,lang,from,to){const text=block.text?.[lang]||'';return text.trim().length>0&&from>=0&&to<=text.length&&to>from&&!text.slice(0,from).trim()&&!text.slice(to).trim();}
export function normalizeParagraphStyles(block,preferred){
 const full=lang=>(block.runs?.[lang]||[]).filter(r=>coversParagraph(block,lang,r.from,r.to));
 if(!['zh','en'].some(lang=>full(lang).length))return;
 const language=preferred||(['zh','en'].find(lang=>full(lang).length));
 block.typography=Object.assign({font:'sans',size:20,bold:false,color:'text'},block.typography||{},...full(language).map(r=>r.style));
 for(const lang of ['zh','en'])if(block.runs?.[lang])block.runs[lang]=block.runs[lang].filter(r=>!coversParagraph(block,lang,r.from,r.to));
}
export function applyParagraphStyle(block,change,lang){normalizeParagraphStyles(block,lang);block.typography??={};Object.assign(block.typography,change);for(const runs of Object.values(block.runs||{}))for(const run of runs)for(const key of Object.keys(change))delete run.style[key];}
export function textChange(old,next){
 let from=0,suffix=0;
 while(from<old.length&&from<next.length&&old[from]===next[from])from++;
 while(suffix<old.length-from&&suffix<next.length-from&&old[old.length-1-suffix]===next[next.length-1-suffix])suffix++;
 return {from,to:old.length-suffix,newEnd:next.length-suffix};
}
export function updateText(b,lang,next){const old=b.text[lang]||'',{from:left,to:end,newEnd}=textChange(old,next),delta=next.length-old.length;b.runs??={};b.runs[lang]=(b.runs[lang]||[]).map(r=>({...r,from:r.from>=end?r.from+delta:Math.min(r.from,left),to:r.to>=end?r.to+delta:r.to>left?newEnd:r.to})).filter(r=>r.to>r.from&&r.from>=0);b.text[lang]=next;}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function style(s={}){return `font-family:${fonts[s.font]||fonts.sans};font-size:var(--type-${textRole(s.size||20)});font-weight:${s.bold?800:400};${['text','muted','primary','secondary'].includes(s.color)?`color:var(${{text:'--ink',muted:'--muted',primary:'--red',secondary:'--blue'}[s.color]});`:/^#[0-9a-f]{6}$/i.test(s.color)?`color:${s.color};`:''}`}
export function richText(b,lang){const text=b.text[lang]||b.text.zh||'', runs=b.runs?.[lang]||[];const bounds=[...new Set([0,text.length,...runs.flatMap(r=>[Math.min(text.length,r.from),Math.min(text.length,r.to)])])].sort((a,b)=>a-b);return bounds.slice(0,-1).map((start,n)=>{const active=runs.filter(r=>r.from<=start&&r.to>=bounds[n+1]);const s=Object.assign({},b.typography||{},...active.map(r=>r.style));return `<span style="${escape(style(s))}">${escape(text.slice(start,bounds[n+1])).replace(/\n/g,'<br>')}</span>`}).join('')}
export function migrate(data){data.tagLabels??={};for(const i of data.items)for(const t of i.tags)data.tagLabels[t]??={zh:({'Game design':'游戏设计',Programming:'程序开发',Interaction:'交互',Art:'美术',Research:'研究'})[t]||t,en:t};for(const i of data.items)i.blocks.forEach((b,n)=>{b.row??=n+1;b.typography??={font:'sans',size:n===0?32:20,bold:n===0};normalizeParagraphStyles(b);});data.appearance??={};return data}
export function applyAppearance(data,mode){const a=data.appearance?.[mode]||{},root=document.documentElement;for(const [key,css] of Object.entries({background:'--bg',primary:'--red',secondary:'--blue'})){if(/^#[0-9a-f]{6}$/i.test(a[key]||''))root.style.setProperty(css,a[key]);else root.style.removeProperty(css)}root.style.backgroundImage=a.image?`url("${a.image.replace(/["\\\n\r]/g,'')}")`:'';root.style.backgroundSize=a.fill==='tile'?'auto':a.fill==='stretch'?'100% 100%':a.fill||'cover';root.style.backgroundRepeat=a.fill==='tile'?'repeat':'no-repeat';root.style.backgroundPosition='center';root.style.backgroundAttachment=matchMedia('(pointer: coarse)').matches?'scroll':'fixed';}
let observer;
export function motion(cleanup=false){observer?.disconnect();if(cleanup)return;if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('revealed');observer.unobserve(e.target)}}),{threshold:.08});document.querySelectorAll('.site-main .listing .card,.site-main .block,.site-main .update-row,.site-main .about-teaser,.site-main .detail-cover,.site-main .portfolio-introduction,.site-main .page-intro,.site-main .next-work').forEach(e=>{e.classList.add('reveal');observer.observe(e)})}
