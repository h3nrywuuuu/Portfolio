import {contentRevision,canResumeDraft} from './content-source.js';
import {arrowIcon,themeIcon} from './icons.js';
import {setMediaMetadata,imageAttrs,bindVideoPreviews} from './media.js';
import {renderGallery,bindGallery,bindNavigation} from './home-gallery.js';
import {applySiteFonts,ensureSiteContent,renderAboutContent,updateHomeContent} from './site-content.js';
import {coverTextMarkup,detailHero} from './design-system.js';
const EDITOR_ENABLED = true;
import {setupV3,renderBlocks,showcased,startCarousel,stopCarousel,nextWork} from './studio-v3.js';
import {fonts,richText,migrate,applyAppearance,motion} from './enhancements.js';
import {validate,visibleItems,homeUpdates,validURL} from './model.js';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}};
let lang=read('portfolio-language','zh'), theme=read('portfolio-theme','auto'), data=validate(await(await fetch('./content.json')).json());
let studioBaseData=EDITOR_ENABLED?structuredClone(data):null;
let draftBase=EDITOR_ENABLED?await contentRevision(data):null,previousDraft=null,browserDraft=null,browserDraftEdits=0;
if(EDITOR_ENABLED&&['127.0.0.1','localhost'].includes(location.hostname)){
 try{
  const raw=localStorage.getItem('portfolio-draft');
  if(raw){
   const saved=validate(JSON.parse(raw));
   if(await contentRevision(saved)===draftBase){
    if(localStorage.getItem('portfolio-draft')===raw){localStorage.removeItem('portfolio-draft');localStorage.removeItem('portfolio-draft-base');}
   }else if(canResumeDraft(read('portfolio-draft-base',null),draftBase)){
    data=saved;browserDraft=raw;
   }else previousDraft=saved;
  }
 }catch{console.warn('Invalid saved draft ignored');}
}
migrate(data);
let studioView='content',studioTools=null,studioLoading=null,studioSync=null;
let editorId=data.items[0]?.id, filter='', selected=0, device='desktop', history=[], future=[];
const tr=(zh,en)=>lang==='zh'?zh:en, txt=o=>o?.[lang]||o?.zh||'', cat=c=>({projects:tr('个人项目','Projects'),experiments:tr('个人练习','Practice'),research:tr('学术研究','Research')})[c], date=d=>lang==='zh'?d.slice(0,7).replace('-','年')+'月':new Intl.DateTimeFormat('en',{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
const tags={'Game design':'游戏设计',Programming:'程序开发',Interaction:'交互',Art:'美术',Research:'研究'};
const tagLabel=t=>data.tagLabels?.[t]?.[lang]||(lang==='zh'?(tags[t]||t):t);
const tagChips=item=>item.tags.map(t=>`<span class="tag-chip">${esc(tagLabel(t))}</span>`).join('');
function store(k,v){localStorage.setItem(k,JSON.stringify(v))}
let lastSnapshotTarget,lastSnapshotTime=0;function snapshot({force=false}={}){studioSync?.markEdited();const undoButton=document.getElementById('undo'),redoButton=document.getElementById('redo');if(undoButton)undoButton.disabled=false;if(redoButton)redoButton.disabled=true;const target=document.activeElement,typing=target?.matches('textarea,input:not([type=file]):not([type=checkbox])')||target?.isContentEditable,now=Date.now();if(!force&&typing&&target===lastSnapshotTarget&&now-lastSnapshotTime<650){future=[];lastSnapshotTime=now;return;}history.push(JSON.stringify(data));let bytes=history.reduce((n,s)=>n+s.length*2,0);while(history.length>1&&(history.length>50||bytes>18*1024*1024))bytes-=history.shift().length*2;future=[];lastSnapshotTarget=target;lastSnapshotTime=now}
function save(){try{if(previousDraft){notice(tr('请先导出旧草稿备份，再保存新草稿。','Export the previous draft backup before saving a new draft.'));return}const raw=JSON.stringify(data);localStorage.setItem('portfolio-draft',raw);store('portfolio-draft-base',draftBase);browserDraft=raw;browserDraftEdits=studioSync.editCount;notice(tr('已保存到本机浏览器，尚未公开。','Saved in this browser. Not published.'))}catch{notice(tr('浏览器存储空间不足，请同步到本地网站或导出备份。','Browser storage is full. Sync to the local site or export a backup.'))}}
function onStudioSaved(revision,savedEdits){
 const oldBase=draftBase;
 draftBase=revision;
 try{
  if(!browserDraft||localStorage.getItem('portfolio-draft')!==browserDraft||read('portfolio-draft-base',null)!==oldBase)return;
  if(browserDraftEdits>savedEdits){store('portfolio-draft-base',revision);return;}
  localStorage.removeItem('portfolio-draft');localStorage.removeItem('portfolio-draft-base');browserDraft=null;
 }catch{}
}
function notice(msg){$('#notice')?.remove();const el=document.createElement('div');el.id='notice';el.role='status';el.textContent=msg;document.body.append(el);setTimeout(()=>el.remove(),5000)}
function applyTheme(){document.documentElement.dataset.theme=theme==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):theme;applyAppearance(data,document.documentElement.dataset.theme)}
applyTheme();matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);
function card(item,n=0,showcase=false){
 const title=txt(item.title);
 const titleMarkup=showcase?coverTextMarkup(item,'title',item.title[lang]?lang:'zh'):esc(title);
 return `<a class="card" href="#/work/${item.id}"><div class="card-image"><img src="${esc(item.cover)}" alt="${esc(title)}" ${imageAttrs(item.cover,{hero:n===0})}></div><div class="card-meta"><span>${tagChips(item)}</span><time datetime="${item.updated}">${date(item.updated)}</time></div><div class="card-title"><h2>${titleMarkup}</h2><span aria-hidden="true">${arrowIcon()}</span></div><p>${esc(txt(item.subtitle))}</p></a>`
}
function header(route){const works=['projects','experiments','research'],isWork=works.some(c=>route==='/'+c)||route.startsWith('/work/');return `<header class="header"><a class="wordmark" href="#/" aria-label="${esc(data.site.brand)}"><span class="brand-full">${esc(data.site.brand)}</span><span class="brand-mobile" aria-hidden="true">H</span></a><nav aria-label="${tr('主导航','Main navigation')}"><a ${route==='/about'?'aria-current="page"':''} href="#/about">${tr('关于','ABOUT')}</a><div class="works-dropdown"><button id="works-toggle" class="nav-works ${isWork?'active':''}" aria-expanded="false" aria-controls="works-submenu">${tr('作品','WORKS')}<span aria-hidden="true">⌄</span></button><div id="works-submenu" class="works-submenu" hidden>${works.map(c=>`<a ${route==='/'+c?'aria-current="page"':''} href="#/${c}">${({projects:tr('项目','PROJECTS'),experiments:tr('练习','PRACTICE'),research:tr('研究','RESEARCH')})[c]}</a>`).join('')}</div></div></nav><div class="controls"><button id="language" aria-label="Switch language">${lang==='zh'?'EN':'中文'}</button><button id="theme" aria-label="${tr('切换明暗模式','Toggle color theme')}">${themeIcon()}</button></div></header>`}

function home(){const items=homeUpdates(data),slides=showcased(data,items);return `<section class="intro"><div class="eyebrow">INDEPENDENT PORTFOLIO <span>DESIGN / ART / CODE</span></div><h1>${tr('在规则之间，<br>创造<span class="accent">可能。</span>','Making room<br>for <span class="accent">possibility.</span>')}</h1><div class="intro-bottom"><p>${tr('以设计构建体验，以代码实现想象。<br>关于游戏、创作与持续探索的个人记录。','Designing experiences. Building ideas.<br>A personal collection of games, making, and discovery.')}</p><a href="#/projects">${tr('探索作品','Explore the work')} <span>↓</span></a></div></section><section><div class="section-label"><span>01 / ${tr('近期创作','RECENT WORK')}</span><span>${String(slides.length).padStart(2,'0')} ${tr('项内容','ENTRIES')}</span></div><div class="showcase">${slides.map((item,n)=>card(item,n,true)).join('')||empty()}</div></section><section class="portfolio-introduction" aria-label="${tr('作品集介绍','Portfolio introduction')}"><p class="portfolio-intro">${esc(txt(data.site.home.portfolioIntro))}</p></section><section class="updates"><div class="section-heading"><h2>${tr('持续发生。','In progress.')}</h2></div><div>${items.map(i=>`<a class="update-row" href="#/work/${i.id}"><span class="update-cat">${cat(i.category)}</span><div><h3>${esc(txt(i.title))}</h3><p>${esc(txt(i.subtitle))}</p></div><time datetime="${i.updated}">${date(i.updated)}</time><span>${arrowIcon()}</span></a>`).join('')}</div></section>${renderGallery(data,lang)}<section class="about-teaser"><div class="portrait" role="img" aria-label="${tr('个人照片待添加','Portrait placeholder')}"><span>H.</span><small>${tr('个人照片 / 待添加','PORTRAIT / TO BE ADDED')}</small></div><div><h2>${tr('保持好奇。<br>把想法做出来。','Stay curious.<br>Make it real.')}</h2><p>${tr('这里将介绍我的创作背景，以及我如何连接游戏设计、美术与程序开发。个人介绍内容待补充。','A place for my background and how I connect game design, art, and development. Biography coming soon.')}</p><a class="text-link" href="#/about">${tr('更多关于我','More about me')} ${arrowIcon()}</a></div></section>`}
function empty(){return `<p class="empty">${tr('这里还没有内容。','Nothing here yet.')}</p>`}
function listing(category){const all=visibleItems(data,category), allTags=[...new Set(all.flatMap(i=>i.tags))];return `<section class="page-intro collection-intro"><h1>${cat(category)}<span class="accent">.</span></h1><p>${({projects:tr('从概念到可玩的体验。','From a concept to a playable experience.'),experiments:tr('小的尝试，新的可能。','Small experiments. New possibilities.'),research:tr('追问游戏背后的为什么。','Asking why, behind the play.')})[category]}</p></section><div class="filters" role="group" aria-label="${tr('标签筛选','Filter by tag')}">${['',...allTags].map(t=>`<button class="${filter===t?'active':''}" data-tag="${esc(t)}">${t?esc(tagLabel(t)):tr('全部','All')}</button>`).join('')}</div><section class="listing">${visibleItems(data,category,filter).map((item,n)=>card(item,n)).join('')||empty()}</section>`}
function blocks(item,editing=false){return renderBlocks(item,editing,lang,selected)}
function detail(id){const item=data.items.find(i=>i.id===id&&i.status==='published');if(!item)return `<section class="page-intro"><h1>404</h1><p>${tr('内容不存在或尚未发布。','This entry does not exist or is unpublished.')}</p><a href="#/">${tr('回到主页','Back home')}</a></section>`;return `${detailHero(item,lang)}<section class="detail-head detail-meta-only"><div class="detail-meta tag-list"><span>${tagChips(item)}</span><time>${date(item.updated)}</time></div><h1 style="font-family:${esc(fonts[item.headingFont]||fonts.sans)};font-weight:${item.headingWeight||800}">${esc(txt(item.title))}</h1><p>${esc(txt(item.subtitle))}</p></section>${blocks(item)}${nextWork(data,item,lang)}<a class="text-link" href="#/${item.category}">← ${tr('返回列表','Back to collection')}</a>`}
function legacyAbout(){return `<section class="page-intro"><span class="eyebrow">ABOUT / HENRY</span><h1>${tr('创作，源于好奇。','Curiosity,<br>put into practice.')}<span class="accent">${arrowIcon()}</span></h1></section><div class="about-layout"><div class="portrait"><span>H.</span><small>${tr('个人主图待添加','PORTRAIT TO BE ADDED')}</small></div><div><p class="about-lead">${tr('游戏设计 / 美术 / 程序开发','Game design / Art / Development')}</p><p>${tr('这里将呈现个人背景与创作理念。下列栏目已为真实资料预留，不包含虚构经历。','This space is reserved for your background and creative approach. The sections below await your real information.')}</p>${[['学历','Education'],['工作经历','Experience'],['兴趣爱好','Interests'],['擅长的技术','Skills'],['奖项','Awards'],['联系方式','Contact']].map(([z,e],n)=>`<section class="bio-row"><span>0${n+1}</span><div><h2>${tr(z,e)}</h2><p>${tr('待补充','To be added')}</p>${n===5?'<p class="social-placeholder">Bilibili / YouTube / 小红书 / Instagram</p>':''}</div></section>`).join('')}</div></div>`}
function about(){return renderAboutContent(data,lang)}

const publicPageStates=new Map();
const currentRoute=()=>location.hash.slice(1)||'/';
function loadPublicPage(route){
 if(EDITOR_ENABLED||!Object.hasOwn(data.pageFiles??{},route))return null;
 const state=publicPageStates.get(route);
 if(state)return state==='ready'?null:state;
 publicPageStates.set(route,'loading');
 const url=new URL(data.pageFiles[route],import.meta.url);
 url.search=new URL(import.meta.url).search;
 fetch(url).then(response=>{
  if(!response.ok)throw Error('Page request failed');
  return response.json();
 }).then(page=>{
  if(route.startsWith('/work/')){
   const index=data.items.findIndex(item=>`/work/${item.id}`===route);
   if(index<0||page.item?.id!==data.items[index].id||page.item.status!=='published')throw Error('Invalid work page');
   validate({version:data.version,fonts:data.fonts,items:[page.item]});
   data.items[index]=page.item;
  }else{
   const key=route==='/'?'home':'about';
   if(!page.site?.[key])throw Error('Invalid site page');
   validate({version:data.version,fonts:data.fonts,items:[],site:page.site});
   data.site[key]=page.site[key];
  }
  Object.assign(data.media??={},page.media);
  publicPageStates.set(route,'ready');
 }).catch(()=>publicPageStates.set(route,'failed')).finally(()=>{
  if(currentRoute()===route)render();
 });
 return 'loading';
}

function pageContents(route,state){
 if(state==='loading')return `<p class="empty" role="status">${tr('正在加载页面…','Loading page…')}</p>`;
 if(state==='failed')return `<div class="empty"><p role="status">${tr('页面加载失败。','Page failed to load.')}</p><button id="retry-page">${tr('重试','Retry')}</button></div>`;
 if(route==='/studio')return editor();
 if(route==='/')return home();
 if(route==='/about')return about();
 if(['/projects','/experiments','/research'].includes(route))return listing(route.slice(1));
 return detail(route.startsWith('/work/')?route.split('/')[2]:'');
}
function editor(){const i=data.items.find(i=>i.id===editorId)||data.items[0];if(!i)return empty();editorId=i.id;selected=Math.min(selected,Math.max(0,i.blocks.length-1));const b=i.blocks[selected];return `<div class="editor-bar"><div><strong>${tr('创作工作台','Portfolio studio')}</strong><small>${tr('本机编辑 · 保存草稿 / 同步网站 / 发布','Local studio · Draft / Sync / Publish')}</small></div><div><button id="undo" ${history.length?'':'disabled'}>↶</button><button id="redo" ${future.length?'':'disabled'}>↷</button><button id="save">${tr('保存草稿','Save draft')}</button><button id="export">${tr('导出内容','Export')}</button><label class="button">${tr('导入','Import')}<input id="import" type="file" accept="application/json" hidden></label></div></div><div class="editor-shell"><aside class="editor-left"><span class="eyebrow">${tr('内容','CONTENT')}</span>${data.items.map(x=>`<button data-entry="${x.id}" class="entry ${x.id===i.id?'active':''}"><small>${cat(x.category)}</small>${esc(txt(x.title))}</button>`).join('')}<button id="new">＋ ${tr('新建内容','New entry')}</button><hr><label>${tr('分类','Collection')}<select id="category">${['projects','experiments','research'].map(c=>`<option value="${c}" ${c===i.category?'selected':''}>${cat(c)}</option>`).join('')}</select></label><label>${tr('状态（本地预览）','Status (local preview)')}<select id="status"><option value="draft" ${i.status==='draft'?'selected':''}>${tr('草稿','Draft')}</option><option value="published" ${i.status==='published'?'selected':''}>${tr('展示','Visible')}</option></select></label><label>${tr('更新日期','Updated')}<input type="date" id="updated" value="${i.updated}"></label><label>${tr('标签（可多选）','Tags (multiple)')}<select id="tags" multiple>${Object.keys(data.tagLabels).map(t=>`<option value="${esc(t)}" ${i.tags.includes(t)?'selected':''}>${esc(tagLabel(t))}</option>`).join('')}</select></label><input id="new-tag" placeholder="${tr('新标签，按回车添加','New tag, press Enter')}"><label>${tr('封面图片','Cover image')}<input type="file" id="cover-upload" accept="image/png,image/jpeg,image/webp,image/gif"></label><hr><p class="hint">${tr('保存草稿仅存浏览器；同步网站写入仓库文件；发布按钮推送 GitHub 并触发部署。','Save draft stores browser data. Sync writes repository content. Publish pushes GitHub and triggers deployment.')}</p></aside><section class="editor-middle"><div class="canvas-toolbar"><span>${tr('画布','CANVAS')}</span><div>${['desktop','tablet','mobile'].map(d=>`<button data-device="${d}" class="${device===d?'active':''}">${({desktop:tr('桌面','Desktop'),tablet:tr('平板','Tablet'),mobile:tr('手机','Mobile')})[d]}</button>`).join('')}</div></div><div class="canvas ${device}">${detailHero(i,lang,true)}${blocks(i,true)}<div class="add-blocks"><button data-add="text">＋ ${tr('文字','Text')}</button><button data-add="image">＋ ${tr('图片 / GIF','Image / GIF')}</button><button data-add="video">＋ ${tr('视频','Video')}</button></div></div></section><aside class="editor-right"><span class="eyebrow">${tr('区块属性','BLOCK PROPERTIES')}</span>${b?`<label>${tr('内容 / 媒体说明','Content / caption')}<textarea id="block-text" rows="8">${esc(txt(b.text))}</textarea></label>${b.type!=='text'?`<label>${tr('媒体地址','Media URL')}<input id="block-src" value="${esc(b.src)}"></label>${b.type==='image'?`<input type="file" id="block-upload" accept="image/png,image/jpeg,image/webp,image/gif">`:''}`:''}<label>${tr('宽度 · 网格列数','Width · grid columns')}<input id="span" type="range" min="1" max="12" value="${b.span}"><output>${b.span} / 12</output></label><label>${tr('起始列','Start column')}<input id="start" type="number" min="1" max="${13-b.span}" value="${b.start}"></label><label>${tr('对齐','Alignment')}<select id="align">${['left','center','right'].map(a=>`<option ${a===b.align?'selected':''}>${a}</option>`).join('')}</select></label><div class="button-row"><button id="up">↑</button><button id="down">↓</button><button id="delete">${tr('删除','Delete')}</button></div><p class="hint">${tr('拖动区块调整顺序。桌面使用 12 列网格；手机自动纵向排列。','Drag blocks to reorder. Desktop uses a 12-column grid; mobile stacks content vertically.')}</p>`:empty()}</aside></div>`}
function render(){studioTools?.captureStudioUI();stopCarousel();bindGallery(true);motion(true);setMediaMetadata(data.media);migrate(data);ensureSiteContent(data);setupV3(data);applyTheme();document.documentElement.lang=lang==='zh'?'zh-CN':'en';let route=currentRoute();if(route==='/studio'&&!EDITOR_ENABLED){location.replace('#/');route='/';}if(route==='/studio'&&!studioTools){if(!studioLoading){$('#app').textContent=tr('正在加载工作台…','Loading studio…');studioLoading=import('./studio-entry.js').then(tools=>{studioTools=tools;studioSync=tools.createStudioSync({baseData:studioBaseData,getData:()=>data,getRevision:()=>draftBase,onSaved:onStudioSaved,tr});studioBaseData=null;if(browserDraft)studioSync.markEdited();render()}).catch(()=>{$('#app').textContent=tr('工作台加载失败，请刷新重试。','Studio failed to load. Please refresh.');studioLoading=null})}return;}const pageState=loadPublicPage(route);document.body.classList.toggle('studio',route==='/studio');document.body.classList.toggle('home-page',route==='/');document.body.classList.toggle('detail-page',route.startsWith('/work/')&&data.items.some(i=>i.id===route.split('/')[2]&&i.status==='published'));$('#app').innerHTML=header(route)+`<main id="main" class="${route==='/studio'?'studio-main':'site-main'}">${pageContents(route,pageState)}</main><footer><a class="wordmark" href="#/">${esc(data.site.brand)}</a><span>${tr('设计 / 美术 / 程序','DESIGN / ART / CODE')}</span>${EDITOR_ENABLED?`<a href="#/studio">${tr('创作工作台','Studio')} ${arrowIcon()}</a>`:''}<span>© ${new Date().getFullYear()} Henry</span></footer>`;bindVideoPreviews();applySiteFonts(document,data,lang);bindNavigation();const retry=$('#retry-page');if(retry)retry.onclick=()=>{publicPageStates.delete(route);render()};$('#language').onclick=()=>{lang=lang==='zh'?'en':'zh';store('portfolio-language',lang);render()};$('#theme').onclick=()=>{theme=document.documentElement.dataset.theme==='dark'?'light':'dark';store('portfolio-theme',theme);applyTheme();render()};document.querySelectorAll('[data-tag]').forEach(b=>b.onclick=()=>{filter=b.dataset.tag;render()});if(route==='/studio'){const {enhanceStudio,bindV3,bindDesignControls,bindEditorV4,bindSiteStudio}=studioTools;if(!data.items.length)return;bindEditor();const item=data.items.find(x=>x.id===editorId);const ctx={data,item,b:item.blocks[selected],lang,tr,snapshot,render,save,validURL,selected,setSelected:n=>selected=n,studioSync};enhanceStudio(ctx);bindV3(ctx);bindDesignControls(ctx);bindEditorV4(ctx);bindSiteStudio(ctx,studioView,v=>studioView=v,v=>v==='home'?home():about());studioTools.restoreStudioUI(studioView)}else if(!pageState){if(route==='/')updateHomeContent(document.querySelector('#main'),data,lang);motion();startCarousel(data);bindGallery()}}
function bindEditor(){
 if(previousDraft){const backup=document.createElement('button');backup.textContent=tr('导出旧草稿备份','Export previous draft');backup.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(previousDraft,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='portfolio-previous-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);localStorage.removeItem('portfolio-draft');localStorage.removeItem('portfolio-draft-base');previousDraft=null;backup.remove()};document.querySelector('.editor-bar').append(backup);}
const i=data.items.find(x=>x.id===editorId), b=i.blocks[selected];const on=(id,fn,event='click')=>{const e=$('#'+id);if(e)e.addEventListener(event,fn)};const change=(id,fn)=>on(id,e=>{snapshot();fn(e.target);render()},'change');
 on('save',save);on('export',()=>{const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='portfolio-content.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 on('import',async e=>{try{const f=e.target.files[0];if(!f)return;const next=validate(JSON.parse(await f.text()));snapshot();data=next;editorId=data.items[0]?.id;selected=0;render();notice(tr('已导入，等待自动保存。','Imported. Waiting for autosave.'))}catch{notice(tr('文件格式无效，未导入。','Invalid file; nothing imported.'))}},'change');
 on('undo',()=>{if(history.length){studioSync.markEdited();future.push(JSON.stringify(data));data=JSON.parse(history.pop());render()}});on('redo',()=>{if(future.length){studioSync.markEdited();history.push(JSON.stringify(data));data=JSON.parse(future.pop());render()}});
 document.querySelectorAll('[data-entry]').forEach(e=>e.onclick=()=>{editorId=e.dataset.entry;selected=0;render()});document.querySelectorAll('[data-device]').forEach(e=>e.onclick=()=>{device=e.dataset.device;render()});
 on('new',()=>{snapshot();const id='entry-'+Date.now();data.items.push({id,category:'projects',title:{zh:'未命名作品',en:'Untitled project'},subtitle:{zh:'添加一句简介',en:'Add a short description'},updated:new Date().toISOString().slice(0,10),tags:[],cover:'./assets/world.svg',status:'draft',demo:false,blocks:[]});editorId=id;selected=0;render()});
 for(const key of ['category','status','updated'])change(key,e=>{if(e.value)i[key]=e.value});for(const key of ['title','subtitle'])on(key,e=>{snapshot();i[key][lang]=e.target.value},'input');change('tags',e=>i.tags=[...e.selectedOptions].map(o=>o.value));on('new-tag',e=>{if(e.key==='Enter'&&e.target.value.trim()){snapshot();i.tags=[...new Set([...i.tags,e.target.value.trim()])];render()}},'keydown');
 function upload(file,set){
  if(!file)return;
  if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>5*1024*1024){
   notice(tr('请选择不超过 5 MB 的 PNG / JPG / WebP / GIF 图片。','Choose a PNG / JPG / WebP / GIF image up to 5 MB.'));
   return;
  }
  const reader=new FileReader();
  reader.onload=()=>{snapshot();set(reader.result);render()};
  reader.readAsDataURL(file);
 }
 on('cover-upload',e=>upload(e.target.files[0],v=>i.cover=v),'change');on('block-upload',e=>upload(e.target.files[0],v=>b.src=v),'change');
 change('block-src',e=>{if(validURL(e.value))b.src=e.value;else notice(tr('请输入有效的 HTTPS 媒体地址。','Enter a valid HTTPS media URL.'))});
 const move=(from,to)=>{if(to<0||to>=i.blocks.length||from===to)return;snapshot();const a=i.blocks[from],z=i.blocks[to];for(const key of ['row','start','span']){const v=a[key];a[key]=z[key];z[key]=v;}i.blocks[from]=z;i.blocks[to]=a;selected=to;render()};on('up',()=>move(selected,selected-1));on('down',()=>move(selected,selected+1));on('delete',()=>{snapshot();i.blocks.splice(selected,1);render()});
 document.querySelectorAll('[data-block]').forEach(e=>{e.onclick=()=>{selected=Number(e.dataset.block);render()};e.onkeydown=x=>{if(x.key==='Enter'){selected=Number(e.dataset.block);render()}};e.ondragstart=x=>x.dataTransfer.setData('text/plain',e.dataset.block);e.ondragover=x=>x.preventDefault();e.ondrop=x=>{x.preventDefault();const raw=x.dataTransfer.getData('text/plain');if(/^\d+$/.test(raw)&&Number(raw)<i.blocks.length)move(Number(raw),Number(e.dataset.block))}});
 document.querySelectorAll('[data-add]').forEach(e=>e.onclick=()=>{snapshot();const type=e.dataset.add;i.blocks.push({type,text:{zh:type==='text'?'在这里写下你的想法。':'媒体说明',en:type==='text'?'Write your ideas here.':'Media caption'},span:12,start:1,row:Math.max(0,...i.blocks.map(x=>x.row||1))+1,align:'left',...(type==='image'?{src:'./assets/research.svg'}:type==='video'?{src:'https://example.com/replace-with-video.mp4'}:{})});selected=i.blocks.length-1;render()});
}
addEventListener('hashchange',()=>{filter='';render();scrollTo(0,0)});render();
if(previousDraft)notice(tr('已加载当前仓库内容。旧浏览器草稿已保留，可在工作台导出备份。','Loaded current repository content. The previous browser draft is preserved and can be exported in the studio.'));

document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();document.querySelector('#main').setAttribute('tabindex','-1');document.querySelector('#main').focus()});




function viewportSize(){document.documentElement.style.setProperty('--viewport-width',document.documentElement.clientWidth+'px')}addEventListener('resize',viewportSize);viewportSize();
