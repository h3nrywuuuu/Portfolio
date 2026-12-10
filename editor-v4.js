import {selectedStudioContainer,selectStudioContainer} from './studio-ui.js';
import {createContainer,containerOrder,moveContainer,deleteContainer,duplicateContainer} from './layout-model.js';
import {richText,updateText,applyParagraphStyle,coversParagraph,style as textStyle} from './enhancements.js';
import {textRoles,coverTextMarkup,setCoverTextSize,updateCoverText} from './design-system.js';
import {openStudioMenu} from './studio-menu.js';
import {bindImageTools} from './image-tools.js';
import {migrateGrid} from './layout-model.js';
export {migrateGrid} from './layout-model.js';
export function applyRunStyle(block,lang,range,style){const [from,to]=range;if(to<=from||from<0||to>block.text[lang].length)return false;if(coversParagraph(block,lang,from,to)){applyParagraphStyle(block,style,lang);return true;}block.runs??={};block.runs[lang]??=[];block.runs[lang].push({from,to,style});return true;}
export function toggleRangeBold(block,lang,range){const [from,to]=range;if(to<=from||from<0||to>block.text[lang].length)return false;let allBold=true;for(let index=from;index<to;index++){let bold=!!block.typography?.bold;for(const run of block.runs?.[lang]||[])if(run.from<=index&&run.to>index&&run.style.bold!==undefined)bold=run.style.bold;if(!bold){allBold=false;break;}}return applyRunStyle(block,lang,range,{bold:!allBold});}
function textOffset(root,node,offset){const range=document.createRange();range.selectNodeContents(root);range.setEnd(node,offset);return range.toString().length;}
function restore(root,from,to=from){const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let count=0,node,start,end;while(node=walker.nextNode()){const next=count+node.length;if(!start&&from<=next)start=[node,Math.max(0,from-count)];if(!end&&to<=next){end=[node,Math.max(0,to-count)];break;}count=next;}const range=document.createRange();if(start){range.setStart(...start);range.setEnd(...(end||start));}else{range.selectNodeContents(root);range.collapse(false);}const selection=getSelection();selection.removeAllRanges();selection.addRange(range);}
let canvasObserver,bilingualResizeObserver;
export function bindEditorV4(ctx){const {item,b,lang,tr,snapshot,render,selected,setSelected}=ctx,$=s=>document.querySelector(s),canvas=$('.canvas');if(!canvas)return;const status=$('.edit-status');const tell=s=>{if(status)status.textContent=s;};
 // Color values live in the swatch buttons; the hidden selects remain internal event bridges.
 for(const id of ['type-color','inline-color']){const select=$('#'+id);if(select){select.hidden=true;select.setAttribute('aria-hidden','true');select.tabIndex=-1;}}
 $('#span')?.closest('label')?.remove();$('.layout-panel')?.remove();$('.button-row + .hint')?.remove();
 const panel=document.createElement('section');panel.className='layout-panel simple-grid';const title=document.createElement('h3');title.textContent=tr('布局 · 列 × 行','Layout · columns × rows');panel.append(title);
 const selectedContainer=selectedStudioContainer(item),layoutId=selectedContainer||b?.container;if(selectedContainer){$('.editor-right').replaceChildren();title.textContent=item.layouts[selectedContainer].name;}
 const field=(label,input)=>{const l=document.createElement('label');l.append(document.createTextNode(label),input);panel.append(l);};
 if(layoutId){
 if(b&&!selectedContainer){const parent=document.createElement('select');parent.id='parent-container';for(const [id,l] of Object.entries(item.layouts)){const o=document.createElement('option');o.value=id;o.textContent=l.name;parent.append(o);}parent.value=b.container;parent.onchange=()=>{snapshot();b.container=parent.value;b.span=1;b.start=1;render();};field(tr('所属容器','Parent container'),parent);}
 const l=item.layouts[layoutId];const name=document.createElement('input');name.id='container-name';name.value=l.name;name.onchange=()=>{snapshot();l.name=name.value.trim()||l.name;render();};field(tr('容器名称','Container name'),name);
 for(const [key,label,min,max] of [['columns',tr('列数','Columns'),1,6],['rows',tr('行数','Rows'),1,99],['gapX',tr('水平间距','Horizontal gap'),0,200],['gapY',tr('垂直间距','Vertical gap'),0,200],['padding',tr('内边距','Padding'),0,200]]){const input=document.createElement('input');input.type='number';input.id='grid-'+key;input.min=min;input.max=max;input.value=l[key];input.onchange=input.oninput=()=>{snapshot();l[key]=Math.max(min,Math.min(max,Math.floor(Number(input.value)||min)));migrateGrid(item);ctx.refreshCanvas();const rows=document.getElementById('grid-rows');if(rows&&key!=='rows')rows.value=l.rows;};field(label,input);}
 const hint=document.createElement('p');hint.className='hint';hint.textContent=tr('点击画布容器的名称或空白边缘可直接选中。新增内容优先放入选中的容器；手机自动单列。','Select a container by its label or empty space. New content goes into the selected container; phones use one column.');panel.append(hint);
 }
 $('.editor-right').append(panel);
 const paintSelection=()=>{const id=selectedStudioContainer(item);canvas.querySelectorAll('[data-layout]').forEach(el=>el.classList.toggle('studio-container-selected',el.dataset.layout===id));};paintSelection();ctx.afterCanvasRefresh=paintSelection;
 canvas.addEventListener('click',e=>{const section=e.target.closest('[data-layout]');if(!section||e.target.closest('[data-block]'))return;e.preventDefault();e.stopImmediatePropagation();selectStudioContainer(item,section.dataset.layout);setSelected(-1);render();},true);
 canvas.addEventListener('keydown',e=>{if(e.target.matches('[data-layout]')&&(e.key==='Enter'||e.key===' ')){e.preventDefault();selectStudioContainer(item,e.target.dataset.layout);setSelected(-1);render();}},true);
 // Edit the canvas text directly. Never replace the active typing surface on each keystroke.
 let activeRange=null,areaRange=null;
 const capture=()=>{const selection=getSelection();if(!selection?.rangeCount)return;const range=selection.getRangeAt(0);const root=(range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement)?.closest('.canvas .prose[contenteditable]');if(root&&root.contains(range.endContainer)){const index=Number(root.closest('[data-block]').dataset.block);const from=textOffset(root,range.startContainer,range.startOffset),to=textOffset(root,range.endContainer,range.endOffset);if(to>from)activeRange={index,from,to};}};
 const editable=()=>{canvas.querySelectorAll('[data-block] .prose').forEach(root=>{root.contentEditable='true';root.setAttribute('role','textbox');root.setAttribute('aria-label',tr('画布正文','Canvas text'));root.setAttribute('aria-multiline','true');root.id='canvas-text-'+root.closest('[data-block]').dataset.block;});};editable();canvasObserver?.disconnect();canvasObserver=new MutationObserver(editable);canvasObserver.observe(canvas,{childList:true,subtree:true});
 canvas.addEventListener('click',e=>{const root=e.target.closest('.prose[contenteditable]');if(!root)return;e.stopImmediatePropagation();const index=Number(root.closest('[data-block]').dataset.block);capture();if(index!==selected){const selection=getSelection(),offset=selection?.rangeCount&&root.contains(selection.anchorNode)?textOffset(root,selection.anchorNode,selection.anchorOffset):0;selectStudioContainer(item,null);setSelected(index);render();const next=$('#canvas-text-'+index);next?.focus();if(next)restore(next,offset);}},true);
 canvas.addEventListener('keydown',e=>{if(e.target.closest('.prose[contenteditable]')){if(!(e.ctrlKey||e.metaKey))e.stopPropagation();}},true);
 canvas.addEventListener('beforeinput',e=>{if(e.target.closest('.prose[contenteditable]'))snapshot();},true);
 canvas.addEventListener('input',e=>{const root=e.target.closest('.prose[contenteditable]');if(!root)return;const index=Number(root.closest('[data-block]').dataset.block),block=item.blocks[index];const text=root.innerText.replace(/\r\n/g,'\n');updateText(block,lang,text);activeRange=null;if(index===selected&&$('#block-text'))$('#block-text').value=text;tell(tr('文字已更新','Text updated'));},true);
 canvas.addEventListener('paste',e=>{const root=e.target.closest('.prose[contenteditable]');if(!root)return;e.preventDefault();snapshot();const text=e.clipboardData.getData('text/plain');const selection=getSelection();if(!selection?.rangeCount)return;const range=selection.getRangeAt(0);range.deleteContents();const node=document.createTextNode(text);range.insertNode(node);range.setStartAfter(node);range.collapse(true);selection.removeAllRanges();selection.addRange(range);root.dispatchEvent(new InputEvent('input',{bubbles:true}));},true);
 canvas.addEventListener('pointerdown',e=>{if(e.button===0&&e.target.closest('.prose[contenteditable]')){activeRange=null;areaRange=null;}},true);
 for(const event of ['mouseup','keyup','focusout'])canvas.addEventListener(event,capture);
 const area=$('#block-text');if(area&&b?.type==='text'){for(const name of ['select','keyup','mouseup','blur'])area.addEventListener(name,()=>{if(area.selectionEnd>area.selectionStart){areaRange={index:selected,from:area.selectionStart,to:area.selectionEnd};activeRange=null;}});area.oninput=()=>{snapshot();updateText(b,lang,area.value);areaRange=null;activeRange=null;const root=$('#canvas-text-'+selected);if(root)root.innerHTML=richText(b,lang);};}
 const repaint=index=>{const root=$('#canvas-text-'+index);if(root)root.innerHTML=richText(item.blocks[index],lang);ctx.updateBilingualPreview?.();};
 const applySelection=style=>{capture();const target=activeRange||areaRange;if(!target){tell(tr('请先在画布或正文框中选中文字。','Select text in the canvas or content field first.'));return false;}snapshot();const ok=applyRunStyle(item.blocks[target.index],lang,[target.from,target.to],style);if(ok){repaint(target.index);tell(tr('已更新选中文字','Selected text updated'));}return ok;};
 if($('#inline-apply'))$('#inline-apply').onclick=()=>applySelection({color:$('#inline-color').value,size:Number($('#inline-size').value)});
 // Backspace never deletes a block. Delete only removes blocks outside text editing.
 const containerAction=(id,action)=>{if(action==='undo'||action==='redo'){document.getElementById(action)?.click();return;}snapshot();let next=id;const order=containerOrder(item),index=order.indexOf(id);if(action==='up'||action==='down')moveContainer(item,id,index+(action==='up'?-1:1));else if(action==='duplicate')next=duplicateContainer(item,id);else if(action==='delete')next=deleteContainer(item,id);selectStudioContainer(item,next);setSelected(next?-1:Math.min(0,item.blocks.length-1));render();const section=[...document.querySelectorAll('.canvas [data-layout]')].find(el=>el.dataset.layout===next);section?.scrollIntoView({block:'nearest',behavior:'instant'});section?.focus({preventScroll:true});};
 const oldKeyboard=document.onkeydown;document.onkeydown=e=>{if(!location.hash.endsWith('/studio'))return;const text=e.target.closest('input,textarea,select,[contenteditable]');if(e.key==='Backspace'){if(!text)e.preventDefault();return;}const id=selectedStudioContainer(item);if(id&&!text&&(e.key==='Delete'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'))){e.preventDefault();containerAction(id,e.key==='Delete'?'delete':'duplicate');return;}oldKeyboard?.(e);};
 const toggleSelectionBold=()=>{capture();const range=activeRange||areaRange;if(!range){tell(tr('请先选中文字。','Select text first.'));return;}snapshot();toggleRangeBold(item.blocks[range.index],lang,[range.from,range.to]);repaint(range.index);};
 if(b?.type==='text'){const bold=document.createElement('button');bold.id='inline-bold';bold.textContent=tr('选中文字加粗／取消粗体','Toggle selected text bold');bold.onpointerdown=e=>e.preventDefault();bold.onclick=toggleSelectionBold;document.querySelector('.inline-controls').append(bold);}
 canvas.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='b'&&e.target.closest('.prose[contenteditable]')){e.preventDefault();e.stopImmediatePropagation();toggleSelectionBold();}},true);
 canvas.oncontextmenu=e=>{const root=e.target.closest('[data-block]');if(!root){const section=e.target.closest('[data-layout]');if(!section)return;e.preventDefault();const id=section.dataset.layout;selectStudioContainer(item,id);setSelected(-1);render();const order=containerOrder(item),index=order.indexOf(id);openStudioMenu({event:e,tr,container:item.layouts[id],canMoveUp:index>0,canMoveDown:index<order.length-1,onAction:action=>containerAction(id,action)});return;}e.preventDefault();capture();const index=Number(root.dataset.block),block=item.blocks[index];const selection=getSelection(),textRoot=root.querySelector('.prose');const hasSelection=selection?.rangeCount&&!selection.isCollapsed&&textRoot?.contains(selection.anchorNode)&&textRoot.contains(selection.focusNode);const target=hasSelection&&activeRange?.index===index?{...activeRange}:null;const finish=()=>{setSelected(index);render();};
 const style=change=>{snapshot();if(target)applyRunStyle(block,lang,[target.from,target.to],change);else applyParagraphStyle(block,change,lang);finish();};
 openStudioMenu({event:e,tr,block,layouts:item.layouts,selectedText:!!target&&!coversParagraph(block,lang,target.from,target.to),onSize:size=>style({size}),onColor:color=>style({color}),onBold:()=>{if(target){snapshot();toggleRangeBold(block,lang,[target.from,target.to]);finish();}else style({bold:!block.typography.bold});},onMove:id=>{snapshot();block.container=id;block.span=1;block.start=1;block.bleed=false;migrateGrid(item);setSelected(index);render();},onAction:action=>{if(action==='undo'||action==='redo'){document.getElementById(action)?.click();return;}if(action==='duplicate'){snapshot();item.blocks.splice(index+1,0,structuredClone(block));setSelected(index+1);render();return;}if(action==='delete'){snapshot();item.blocks.splice(index,1);setSelected(Math.max(0,index-1));render();return;}const next=index+(action==='up'?-1:1);if(next<0||next>=item.blocks.length)return;snapshot();item.blocks.splice(index,1);item.blocks.splice(next,0,block);setSelected(next);render();}});
 };
 bindImageTools(ctx);bindCoverEditor(ctx);if(!selectedContainer)bindBilingualEditor(ctx);bindInsertDock(ctx);
}
let dockObserver;
function bindInsertDock(ctx){document.querySelector('.insert-dock')?.remove();const dock=document.createElement('div');dock.className='insert-dock';dock.setAttribute('role','toolbar');dock.setAttribute('aria-label','Insert content');document.querySelectorAll('.canvas>.add-blocks').forEach(row=>{while(row.firstChild)dock.append(row.firstChild);row.remove();});const add=document.createElement('button');add.id='new-container';add.textContent=ctx.tr('＋ 容器','＋ Container');add.onclick=()=>{ctx.snapshot();const id=createContainer(ctx.item);selectStudioContainer(ctx.item,id);ctx.setSelected(-1);ctx.render();const section=[...document.querySelectorAll('.canvas [data-layout]')].find(el=>el.dataset.layout===id);section?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});section?.focus({preventScroll:true});};dock.prepend(add);const destination=document.createElement('span');destination.className='studio-insert-target';const id=selectedStudioContainer(ctx.item)||ctx.b?.container;destination.textContent=ctx.tr('添加到：','Add to: ')+(ctx.item.layouts[id]?.name||ctx.tr('默认容器','default container'));dock.prepend(destination);document.querySelector('.studio-main').append(dock);const position=()=>{const mid=document.querySelector('.editor-middle');if(!mid||!dock.isConnected)return;const rect=mid.getBoundingClientRect();dock.style.left=Math.max(12,rect.left+12)+'px';dock.style.width=Math.max(200,rect.width-24)+'px';document.documentElement.style.setProperty('--insertbar-height',dock.getBoundingClientRect().height+'px');};dockObserver?.disconnect();dockObserver=new ResizeObserver(position);dockObserver.observe(document.querySelector('.editor-middle'));position();}

function bindCoverEditor({item,lang,tr,snapshot}){
 const entry=document.createElement('details');
 entry.className='bilingual-entry';entry.open=true;
 entry.innerHTML=`<summary>${tr('封面标题与简介 · 双语','Cover title & subtitle · bilingual')}</summary><fieldset>
 <legend>${tr('局部字号','Selection size')}</legend>
 <label>${tr('字号（px）','Size (px)')}<input id="cover-selection-size" type="number" min="10" max="120" step="1" value="32" required></label>
 <div class="button-row"><button type="button" id="cover-size-apply" disabled>${tr('应用字号','Apply size')}</button><button type="button" id="cover-size-reset" disabled>${tr('恢复默认','Reset size')}</button></div>
 <p class="hint" role="status">${tr('在画布或下方文字框中选中文字。按 Enter 可换行。','Select text on the canvas or below. Press Enter for a line break.')}</p>
 </fieldset>`;
 document.querySelector('.editor-right').prepend(entry);
 const size=entry.querySelector('#cover-selection-size'),apply=entry.querySelector('#cover-size-apply');
 const reset=entry.querySelector('#cover-size-reset'),status=entry.querySelector('[role=status]'),hint=status.textContent;
 let selected=null;
 const choose=(key,language,source,range)=>{
  const next=range&&range.to>range.from?{key,language,source,...range}:null;
  if(next&&selected?.source===source&&selected.from===next.from&&selected.to===next.to)return;
  selected=next;
  apply.disabled=reset.disabled=!selected;
  status.textContent=selected?tr(`已选中 ${selected.to-selected.from} 个字符 · ${language==='zh'?'中文':'英文'}`,`Selected ${selected.to-selected.from} characters · ${language==='zh'?'Chinese':'English'}`):hint;
 };
 const change=value=>{
  if(!selected)return;
  const {key,language,source,from,to}=selected;
  snapshot({force:true});
  setCoverTextSize(item,key,language,from,to,value);
  if(language===lang){
   const root=document.getElementById(key);
   root.innerHTML=coverTextMarkup(item,key,lang,true);
   if(document.activeElement===root&&source===root)restore(root,from,to);
  }
  status.textContent=value===null?tr('已恢复选中文字的默认字号。','Selection reset to its default size.'):tr('已更新选中文字的字号。','Selection size updated.');
 };
 apply.onclick=()=>{if(size.reportValidity())change(size.valueAsNumber);};
 reset.onclick=()=>change(null);
 size.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply.click();}};

 for(const [key,name] of [['title',tr('标题','Title')],['subtitle',tr('简介','Subtitle')]]){
  const root=document.getElementById(key);
  const repaint=()=>{
   root.innerHTML=coverTextMarkup(item,key,lang,true);
   if(key==='title')root.closest('.project-hero').querySelector('.hero-image').alt=item[key][lang];
  };
  const group=document.createElement('fieldset'),legend=document.createElement('legend');
  legend.textContent=name;group.append(legend);entry.append(group);
  let activeField;
  for(const language of ['zh','en']){
   const label=document.createElement('label'),field=document.createElement('textarea');
   label.textContent=language==='zh'?'中文':'English';
   field.rows=2;field.value=item[key][language];field.id=`cover-${key}-${language}`;
   field.setAttribute('aria-label','Bilingual '+key+' '+language);
   const read=()=>({from:field.selectionStart,to:field.selectionEnd});
   const capture=()=>choose(key,language,field,read());
   let before;
   for(const event of ['focus','select','keyup','pointerup','blur'])field.addEventListener(event,capture);
   field.onbeforeinput=()=>{before=read();snapshot();};
   field.oninput=()=>{
    updateCoverText(item,key,language,field.value,before);
    if(language===lang)repaint();
    choose(key,language,field,null);
   };
   if(language===lang)activeField=field;
   label.append(field);group.append(label);
  }
  const read=()=>{
   const selection=getSelection();
   if(!selection?.rangeCount)return null;
   const range=selection.getRangeAt(0);
   if(!root.contains(range.startContainer)||!root.contains(range.endContainer))return null;
   return {from:textOffset(root,range.startContainer,range.startOffset),to:textOffset(root,range.endContainer,range.endOffset)};
  };
  const capture=()=>choose(key,lang,root,read());
  for(const event of ['focus','pointerup','keyup','blur'])root.addEventListener(event,capture);
  let before,composing=false;
  const write=(value,caret)=>{
   updateCoverText(item,key,lang,value,before);
   activeField.value=value;
   repaint();
   restore(root,caret);
   choose(key,lang,root,null);
  };
  const insert=text=>{
   before=read();
   if(!before)return;
   const {from,to}=before,old=item[key][lang];
   snapshot();
   write(old.slice(0,from)+text+old.slice(to),from+text.length);
  };
  root.addEventListener('compositionstart',()=>{composing=true;before=read();snapshot();});
  root.addEventListener('compositionend',()=>{composing=false;write(root.textContent,read()?.to??root.textContent.length);});
  root.onbeforeinput=e=>{
   if(composing)return;
   if(e.inputType==='insertParagraph'||e.inputType==='insertLineBreak'){
    e.preventDefault();insert('\n');return;
   }
   before=read();snapshot();
  };
  root.oninput=()=>{if(!composing&&root.textContent!==item[key][lang])write(root.textContent,read()?.to??root.textContent.length);};
  root.onpaste=e=>{e.preventDefault();insert(e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n'));};
  root.oncontextmenu=e=>{
   const range=read();
   if(!range||range.to<=range.from)return;
   e.preventDefault();
   capture();
   openStudioMenu({event:e,tr,coverSize:{edit:()=>{entry.open=true;size.focus();size.select();},reset:()=>change(null)}});
  };
 }
}

function bindBilingualEditor(ctx){
 const {b,lang,tr,snapshot}=ctx,other=lang==='zh'?'en':'zh';
 if(!b)return;const current=document.querySelector('#block-text');if(!current)return;const label=current.closest('label'),group=document.createElement('fieldset');group.className='bilingual-block';const legend=document.createElement('legend');legend.textContent=tr('当前区块 · 双语对照','Selected block · bilingual');group.append(legend);label.before(group);label.firstChild.textContent=lang==='zh'?'中文':'English';current.setAttribute('aria-label','Bilingual block '+lang);group.append(label);const alternateLabel=document.createElement('label');alternateLabel.textContent=other==='zh'?'中文':'English';const alternate=document.createElement('textarea');alternate.id='block-text-other';alternate.rows=7;alternate.value=b.text[other]||'';alternate.setAttribute('aria-label','Bilingual block '+other);alternateLabel.append(alternate);if(other==='zh')group.insertBefore(alternateLabel,label);else group.append(alternateLabel);
 const note=document.createElement('p');note.className='hint';note.textContent=tr('文字独立输入；段落字号、粗体、颜色与字体中英共用。全选文字也会同步中英；仅部分文字的样式独立设置。','Text is independent; paragraph size, bold, color and font are shared. Selecting the entire paragraph also syncs both languages; partial selections stay independent.');group.append(note);
 const preview=document.createElement('div');preview.className='translation-preview';preview.setAttribute('aria-label','Alternate language preview');group.append(preview);const updatePreview=()=>{if(b.type==='text'){
  // Resolve the four shared roles inside the canvas, rather than letting the
  // narrow inspector use the public page's viewport-based type scale.
  const canvas=document.querySelector('.canvas');if(canvas){const probe=document.createElement('span');probe.style.cssText='position:absolute;visibility:hidden;pointer-events:none';probe.setAttribute('aria-hidden','true');canvas.append(probe);for(const [role] of textRoles){probe.style.fontSize='var(--type-'+role+')';group.style.setProperty('--type-'+role,getComputedStyle(probe).fontSize);}probe.remove();}
  for(const field of [current,alternate])field.style.cssText=textStyle(b.typography);
  preview.innerHTML=richText(b,other);
  const bold=document.getElementById('type-bold');if(bold)bold.setAttribute('aria-pressed',String(!!b.typography?.bold));
 }else preview.textContent=b.text[other]||''};ctx.updateBilingualPreview=updatePreview;updatePreview();
 bilingualResizeObserver?.disconnect();const canvas=document.querySelector('.canvas');if(canvas){bilingualResizeObserver=new ResizeObserver(updatePreview);bilingualResizeObserver.observe(canvas);}
 alternate.oninput=()=>{snapshot();updateText(b,other,alternate.value);updatePreview()};if(b.type!=='text')current.oninput=()=>{snapshot();updateText(b,lang,current.value);ctx.refreshCanvas()};
 if(b.type==='table'){const table=document.createElement('fieldset');table.className='bilingual-table';const title=document.createElement('legend');title.textContent=tr('另一语言的表格单元格','Other language table cells')+' · '+(other==='zh'?'中文':'English');table.append(title);b.cells[other]??=b.cells[lang].map(row=>row.map(()=>''));b.cells[other].forEach((row,r)=>row.forEach((value,c)=>{const input=document.createElement('input');input.value=value;input.setAttribute('aria-label','Bilingual cell '+other+' '+(r+1)+','+(c+1));input.oninput=()=>{snapshot();row[c]=input.value};table.append(input)}));group.after(table);}
}
