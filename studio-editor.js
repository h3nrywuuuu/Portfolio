import {bindVideoPreviews} from './media.js';
import {selectedStudioContainer,selectStudioContainer} from './studio-ui.js';
import {insertionContainer,moveBlockTo} from './layout-model.js';
import {workspaceChanges,workspaceSnapshot} from './content-source.js';
import {setupV3,renderBlocks} from './studio-v3.js';
import {migrateGrid} from './layout-model.js';
import {paletteControls,editorInteractions} from './studio-controls.js';
import {fonts,richText,updateText,applyParagraphStyle} from './enhancements.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||a));

export function createStudioSync({baseData,getData,getRevision,onSaved,tr}){
 let savedSnapshot=workspaceSnapshot(baseData);
 let edits=0,savedEdits=0,busy=false,conflict=false,savedAt,error='';
 let state='idle';
 const protect=e=>{e.preventDefault();e.returnValue=true;};
 function paint(){
  const status=document.getElementById('sync-status');
  if(!status)return;
  const messages={
   idle:()=>tr('自动保存已开启 · 每 10 秒','Autosave on · every 10 seconds'),
   pending:()=>tr('有未保存的改动','Unsaved changes'),
   saving:()=>tr('正在保存到本机…','Saving to this computer…'),
   publishing:()=>tr('正在发布…','Publishing…'),
   saved:()=>tr(`已保存到本机 · ${savedAt}`,`Saved to this computer · ${savedAt}`),
   published:()=>tr('已推送 GitHub，请查看 Actions 部署结果。','Pushed to GitHub. Check Actions for deployment status.'),
   failed:()=>tr(`保存失败：${error}`,`Save failed: ${error}`),
   publishFailed:()=>tr(`发布未完成：${error}`,`Publishing did not complete: ${error}`),
   conflict:()=>tr('磁盘上的内容版本已变化。请先导出当前改动的备份，再刷新。','The version on disk has changed. Export a backup of these edits before refreshing.')
  };
  const text=messages[state]();
  if(status.dataset.message!==text){
   status.dataset.message=text;
   status.textContent=text;
   if(state==='published'){
    const link=document.createElement('a');
    link.href='https://github.com/h3nrywuuuu/Portfolio/actions';link.target='_blank';link.rel='noopener';link.textContent=' GitHub Actions';status.append(link);
   }
  }
  document.getElementById('disk-save').disabled=busy||conflict;
  document.getElementById('publish-site').disabled=busy||conflict;
 }
 function markEdited(){
  if(edits++!==savedEdits)return;
  window.addEventListener('beforeunload',protect);
  if(!busy&&!conflict){state='pending';paint();}
 }
 async function send(mode){
  if(busy||conflict||(mode==='auto'&&edits===savedEdits))return;
  const publish=mode==='publish',sendingEdits=edits;
  busy=true;state=publish?'publishing':'saving';paint();
  try{
   const data=getData();
   const snapshot=workspaceSnapshot(data);
   const changes=await workspaceChanges(data,savedSnapshot,snapshot);
   const body=JSON.stringify(changes);
   const response=await fetch(publish?'/api/publish':'/api/save',{method:'POST',headers:{'Content-Type':'application/json','X-Portfolio-Request':'studio','If-Match':`"${getRevision()}"`},body});
   const result=await response.json();
   if(response.ok||result.revision){
    const revision=result.revision||changes.revision;
    savedSnapshot=snapshot;
    savedEdits=sendingEdits;
    const current=edits===savedEdits;
    if(current)window.removeEventListener('beforeunload',protect);
    onSaved(revision,savedEdits);
    savedAt=new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
   }
   if(!response.ok){conflict=response.status===412;throw Error(result.error||response.statusText);}
   state=edits!==savedEdits?'pending':publish?'published':'saved';
  }catch(e){
   error=e.message;
   state=conflict?'conflict':publish?'publishFailed':'failed';
  }finally{busy=false;paint();}
 }
 setInterval(()=>send('auto'),10000);
 return {markEdited,paint,get editCount(){return edits;},save:()=>send('manual'),publish:()=>send('publish')};
}

function bindBlockMove(canvas,{item,lang,snapshot,render,setSelected}){
 const doc=canvas.ownerDocument,win=doc.defaultView;
 let drag=null;

 function targetAt(x,y){
  const documentX=x+win.scrollX,documentY=y+win.scrollY;
  if(!(x>=0&&x<win.innerWidth&&y>=0&&y<win.innerHeight)||!canvas.contains(doc.elementFromPoint(x,y)))return null;
  const inside=area=>documentX>=area.left&&documentX<area.right&&documentY>=area.top&&documentY<area.bottom;
  const group=drag.containers.find(inside);
  if(!group)return null;
  const row=group.rows.find((row,index)=>documentY<(group.rows[index+1]?(row.bottom+group.rows[index+1].top)/2:row.bottom+8));
  if(!row)return {container:group.id,before:null};
  const before=group.horizontal
   ?row.slots.find(slot=>documentX<(slot.left+slot.right)/2)?.index??row.after
   :documentY<(row.top+row.bottom)/2?row.slots[0].index:row.after;
  return {container:group.id,before};
 }

 function showTarget(target){
  if(target?.container===drag.target?.container&&target?.before===drag.target?.before)return;
  drag.target=target;
  const result=target&&moveBlockTo(item,drag.source,target);
  drag.result=result;
  if(!result){
   drag.preview?.replaceWith(drag.original);
   drag.preview=null;
   return;
  }
  const template=doc.createElement('template');
  template.innerHTML=renderBlocks({...item,blocks:result.blocks,layouts:result.layouts},true,lang,result.index);
  const preview=template.content.firstElementChild;
  preview.inert=true;
  preview.classList.add('editor-move-preview');
  preview.querySelector(`[data-block="${result.index}"]`)?.classList.add('editor-move-target');
  (drag.preview??drag.original).replaceWith(preview);
  drag.preview=preview;
 }

 function end(commit=false){
  const current=drag;
  if(!current)return;
  drag=null;
  current.listeners.abort();
  if(canvas.hasPointerCapture(current.id))canvas.releasePointerCapture(current.id);
  current.preview?.replaceWith(current.original);
  canvas.classList.remove('editor-moving');
  if(!commit||!current.result||!canvas.isConnected)return;
  snapshot({force:true});
  item.blocks=current.result.blocks;
  item.layouts=current.result.layouts;
  selectStudioContainer(item,null);
  setSelected(current.result.index);
  render();
 }

 canvas.addEventListener('pointerdown',event=>{
  const handle=event.target.closest('.editor-move-handle');
  const original=handle?.closest('.blocks-v3');
  if(drag||!original||!event.isPrimary||event.button!==0)return;
  event.preventDefault();
  const source=Number(handle.closest('[data-block]').dataset.block);
  // Keep the drop zones anchored to the initial layout so the reflow cannot change the target under the pointer.
  const bounds=node=>{
   const rect=node.getBoundingClientRect();
   return {left:rect.left+win.scrollX,right:rect.right+win.scrollX,top:rect.top+win.scrollY,bottom:rect.bottom+win.scrollY};
  };
  const containers=[...original.querySelectorAll('[data-layout]')].map(group=>{
   const style=win.getComputedStyle(group);
   const horizontal=style.display==='grid'?style.gridTemplateColumns.trim().split(/\s+/).length>1:style.flexDirection==='row';
   const slots=[...group.querySelectorAll('[data-block]')].map(block=>({...bounds(block),index:Number(block.dataset.block)}));
   const rows=[];
   for(const slot of slots){
    let row=rows.at(-1);
    if(!horizontal||!row||slot.left<=row.slots.at(-1).left){
     row={top:slot.top,bottom:slot.bottom,slots:[]};rows.push(row);
    }
    row.bottom=Math.max(row.bottom,slot.bottom);
    row.slots.push(slot);
   }
   rows.forEach((row,index)=>{row.after=rows[index+1]?.slots[0].index??null;});
   return {...bounds(group),id:group.dataset.layout,horizontal,rows};
  });
  const listeners=new AbortController(),options={signal:listeners.signal};
  drag={id:event.pointerId,source,target:null,result:null,original,preview:null,containers,listeners,x:event.clientX,y:event.clientY,moved:false};
  canvas.setPointerCapture(event.pointerId);
  canvas.addEventListener('pointermove',move=>{
   if(move.pointerId!==drag.id)return;
   drag.moved ||= Math.hypot(move.clientX-drag.x,move.clientY-drag.y)>=5;
   if(!drag.moved)return;
   canvas.classList.add('editor-moving');
   showTarget(targetAt(move.clientX,move.clientY));
  },options);
  canvas.addEventListener('pointerup',up=>{
   if(up.pointerId!==drag.id)return;
   if(drag.moved)showTarget(targetAt(up.clientX,up.clientY));
   end(drag.moved);
  },options);
  const cancel=event=>{if(event.pointerId===drag?.id)end();};
  canvas.addEventListener('pointercancel',cancel,options);
  canvas.addEventListener('lostpointercapture',cancel,options);
  win.addEventListener('blur',()=>end(),options);
  doc.addEventListener('keydown',key=>{if(key.key==='Escape'){key.preventDefault();key.stopImmediatePropagation();end();}}, {...options,capture:true});
 });
 canvas.addEventListener('dragstart',event=>{if(event.target.closest('[data-block]'))event.preventDefault();});
}

export function bindV3(ctx){const {data,item,b,lang,tr,snapshot,render,selected,setSelected}=ctx,$=s=>document.querySelector(s),right=$('.editor-right');setupV3(data);paletteControls(tr,b,lang);
 const status=document.createElement('p');status.className='edit-status';status.role='status';right.prepend(status);const tell=t=>status.textContent=t;
 const refresh=()=>{const old=document.querySelector('.canvas .blocks-v3');if(old){old.outerHTML=renderBlocks(item,true,lang,selected);bindVideoPreviews();bindCanvas();}ctx.updateBilingualPreview?.();ctx.afterCanvasRefresh?.();};
 function bindCanvas(){
  document.querySelectorAll('.canvas [data-block]').forEach(el=>{
   const select=()=>{selectStudioContainer(item,null);setSelected(Number(el.dataset.block));render();};
   el.onclick=()=>{if(Number(el.dataset.block)!==selected)select();};
   el.onkeydown=e=>{if(e.target===el&&e.key==='Enter')select();};
  });
 }
 bindCanvas();
 bindBlockMove($('.canvas'),{item,lang,snapshot,render,setSelected});
 // Keep the input mounted while editing. Capture the last nonempty selection on blur.
 if(b?.type==='text'){const area=$('#block-text');let selection=[0,0];const capture=()=>{if(area.selectionEnd>area.selectionStart){selection=[area.selectionStart,area.selectionEnd];tell(tr(`已选中 ${selection[1]-selection[0]} 个字符`,`Selected ${selection[1]-selection[0]} characters`));}};for(const event of ['select','keyup','mouseup','blur'])area.addEventListener(event,capture);area.oninput=()=>{snapshot();updateText(b,lang,area.value);selection=[0,0];refresh();tell(tr('正文已实时更新','Text updated live'))};
 for(const [id,key] of [['type-font','font'],['type-size','size'],['type-color','color']]){const input=$('#'+id);const apply=()=>{snapshot();applyParagraphStyle(b,{[key]:key==='size'?clamp(input.value,10,120):input.value},lang);refresh();tell(tr('段落样式已实时更新','Paragraph style updated live'));};input.oninput=apply;input.onchange=apply;}
 $('#type-bold').onclick=()=>{snapshot();applyParagraphStyle(b,{bold:!b.typography.bold},lang);refresh()};$('#inline-apply').onpointerdown=e=>e.preventDefault();$('#inline-apply').onclick=()=>{capture();const [from,to]=selection;if(to<=from){tell(tr('请先在正文框中选中文字。','Select text in the content field first.'));return;}snapshot();b.runs??={};b.runs[lang]??=[];b.runs[lang].push({from,to,style:{size:clamp($('#inline-size').value,10,120),color:$('#inline-color').value}});refresh();tell(tr('选中文字的颜色与字号已更新','Selection color and size updated'));};$('#inline-clear').onclick=()=>{snapshot();b.runs??={};b.runs[lang]=[];refresh()};
 }
 // Any number of independent layout containers; children can be reassigned and reordered.
 $('.layout-presets')?.remove();$('#layout-row')?.closest('label')?.remove();$('#start')?.closest('label')?.remove();
 const layoutPanel=document.createElement('section');layoutPanel.className='layout-panel';layoutPanel.innerHTML=`<h3>Layout</h3><button id="new-container">＋ ${tr('布局容器','Container')}</button>${b?`<label>${tr('所属容器','Parent container')}<select id="parent-container">${Object.keys(item.layouts).map(id=>`<option value="${esc(id)}" ${id===b.container?'selected':''}>${esc(id)}</option>`).join('')}</select></label><label>Type<select id="layout-type"><option value="grid">Grid</option><option value="stack">Stack</option></select></label><label>${tr('列数','Columns')}<input id="layout-columns" type="number" min="1" max="12"></label><label>${tr('Stack 方向','Stack direction')}<select id="layout-direction"><option value="row">Horizontal</option><option value="column">Vertical</option></select></label><label>Gap X<input id="gap-x" type="number" min="0" max="200"></label><label>Gap Y<input id="gap-y" type="number" min="0" max="200"></label><label>Padding<input id="layout-padding" type="number" min="0" max="200"></label><label>${tr('对齐','Align')}<select id="layout-align"><option value="start">Start</option><option value="center">Center</option><option value="end">End</option><option value="stretch">Stretch</option></select></label>`:''}`;right.append(layoutPanel);$('#new-container').onclick=()=>{snapshot();const id='layout-'+Date.now();item.layouts[id]={type:'grid',columns:2,gapX:20,gapY:20,padding:0,direction:'row',align:'start'};if(b){b.container=id;b.span=1;}render()};
 if(b){$('#parent-container').onchange=e=>{snapshot();b.container=e.target.value;b.span=Math.min(b.span,item.layouts[b.container].columns);render()};const l=item.layouts[b.container];for(const [id,key,min,max] of [['layout-type','type'],['layout-columns','columns',1,12],['layout-direction','direction'],['gap-x','gapX',0,200],['gap-y','gapY',0,200],['layout-padding','padding',0,200],['layout-align','align']]){const e=$('#'+id);e.value=l[key];e.oninput=()=>{snapshot();l[key]=min===undefined?e.value:(key==='columns'?Math.floor(clamp(e.value,min,max)):clamp(e.value,min,max));if(key==='columns')for(const block of item.blocks.filter(x=>x.container===b.container))block.span=Math.min(block.span,l.columns);refresh();};}const span=$('#span');span.max=l.columns;span.oninput=()=>{snapshot();b.span=Math.floor(clamp(span.value,1,l.columns));b.start=1;span.nextElementSibling.textContent=`${b.span} / ${l.columns}`;refresh()};$('#align').oninput=e=>{snapshot();b.align=e.target.value;refresh()};}
 const additions=document.createElement('div');additions.className='add-blocks';additions.innerHTML=`<button data-v3-add="link">＋ ${tr('超链接','Link')}</button><button data-v3-add="table">＋ ${tr('表格','Table')}</button>`;$('.canvas').append(additions);additions.querySelectorAll('button').forEach(e=>e.onclick=()=>{snapshot();const type=e.dataset.v3Add,container=insertionContainer(item,selectedStudioContainer(item),b);item.blocks.push({type,container,span:1,start:1,row:1,align:'left',text:{zh:type==='link'?'链接标题':'表格',en:type==='link'?'Link title':'Table'},...(type==='link'?{href:'https://example.com'}:{cells:{zh:[['标题一','标题二'],['内容','内容']],en:[['Heading 1','Heading 2'],['Cell','Cell']]}})});selectStudioContainer(item,null);setSelected(item.blocks.length-1);render()});
 if(['link','table'].includes(b?.type)){$('#block-src')?.closest('label')?.remove();$('#block-upload')?.remove();}
 if(b?.type==='link'){const label=document.createElement('label');label.innerHTML=`URL<input id="link-url" type="url" value="${esc(b.href)}">`;right.prepend(label);$('#link-url').oninput=e=>{if(!/^https?:\/\//i.test(e.target.value)){tell(tr('请输入 HTTP(S) 链接','Use an HTTP(S) URL'));return;}snapshot();b.href=e.target.value;refresh()};$('#block-text').oninput=e=>{snapshot();b.text[lang]=e.target.value;refresh()};}
 if(b?.type==='table'){const panel=document.createElement('section');const cells=b.cells[lang]??=structuredClone(b.cells.zh);panel.innerHTML=`<h3>${tr('表格单元格','Table cells')}</h3><div class="cell-editor">${cells.map((row,r)=>row.map((v,c)=>`<input aria-label="Cell ${r+1},${c+1}" data-r="${r}" data-c="${c}" value="${esc(v)}">`).join('')).join('')}</div><button id="table-row">＋ Row</button><button id="table-col">＋ Column</button>`;right.prepend(panel);panel.querySelector('.cell-editor').style.gridTemplateColumns=`repeat(${cells[0].length},minmax(0,1fr))`;panel.querySelectorAll('input').forEach(e=>e.oninput=()=>{snapshot();cells[e.dataset.r][e.dataset.c]=e.value;refresh()});$('#table-row').onclick=()=>{snapshot();cells.push(cells[0].map(()=>''));render()};$('#table-col').onclick=()=>{snapshot();cells.forEach(row=>row.push(''));render()};}
 const fontPanel=document.createElement('details');fontPanel.innerHTML=`<summary>${tr('上传字体文件','Upload fonts')}</summary><p class="hint">WOFF2 / WOFF / TTF / OTF · ≤ 5 MB</p><input id="font-upload" type="file" accept=".woff2,.woff,.ttf,.otf"><p id="font-status" role="status"></p>`;$('.editor-left').append(fontPanel);$('#font-upload').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!/\.(woff2?|ttf|otf)$/i.test(f.name)||f.size>5*1024*1024){$('#font-status').textContent=tr('不支持的字体格式或文件过大','Unsupported font or file too large');return;}const bytes=await f.arrayBuffer(),id='font-'+Date.now();try{await new FontFace(id,bytes).load();const reader=new FileReader();reader.onload=()=>{snapshot();data.fonts.push({id,name:f.name,src:reader.result});setupV3(data);render()};reader.readAsDataURL(new Blob([bytes],{type:'application/octet-stream'}))}catch{$('#font-status').textContent=tr('无法解析这个字体文件','Unable to parse this font file')}};
 for(const select of document.querySelectorAll('#type-font,#heading-font')){const value=select.value;for(const f of data.fonts){let option=[...select.options].find(o=>o.value===f.id);if(!option){option=document.createElement('option');option.value=f.id;select.append(option)}option.textContent=f.name;}select.value=select.id==='heading-font'?(item.headingFont||value):(b?.typography?.font||value);}
 const sync=document.createElement('div');
 sync.className='sync-controls';
 sync.innerHTML=`<button id="disk-save">${tr('同步到本地网站','Sync to local site')}</button><button id="publish-site">${tr('通过系统 Git 发布','Publish via system Git')}</button><p id="sync-status" role="status"></p>`;
 $('.editor-bar').after(sync);
 const {studioSync}=ctx;
 $('#disk-save').onclick=studioSync.save;
 $('#publish-site').onclick=()=>{if(confirm(tr('将当前已展示内容和网站代码提交并推送到 GitHub，触发公开部署？草稿不会进入公开内容。','Commit and push visible content and site code to GitHub for public deployment? Drafts are excluded from public content.')))studioSync.publish();};
 studioSync.paint();
 ctx.refreshCanvas=refresh;refresh();editorInteractions(ctx);
 document.querySelectorAll('[data-add]').forEach(button=>button.onclick=()=>{snapshot();const type=button.dataset.add;item.blocks.push({type,container:insertionContainer(item,selectedStudioContainer(item),b),span:1,start:1,row:1,align:'left',text:{zh:type==='text'?'编辑文字':'媒体说明',en:type==='text'?'Edit text':'Media caption'},typography:{font:'sans',size:20},...(type==='image'?{src:'./assets/research.svg'}:type==='video'?{src:'https://example.com/video.mp4'}:{})});selectStudioContainer(item,null);setSelected(item.blocks.length-1);render()});
}
