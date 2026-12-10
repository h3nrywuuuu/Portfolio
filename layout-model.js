export function containerOrder(item){return [...new Set([...(Array.isArray(item.layoutOrder)?item.layoutOrder:[]),...item.blocks.map(b=>b.container),...Object.keys(item.layouts||{}).filter(id=>item.layouts[id].editorCreated)])].filter(id=>item.layouts?.[id]);}
export function migrateGrid(item){item.layouts??={};item.blocks.forEach((b,n)=>{if(b.bleed&&item.blocks.filter(other=>other.container===b.container).length>1){const id='isolated-media-'+n;item.layouts[id]??={type:'grid',columns:1,rows:1,gridVersion:1,gapX:0,gapY:0,padding:0,direction:'row',align:'stretch'};b.container=id;b.span=1;b.start=1;}});Object.entries(item.layouts).forEach(([id,l],n)=>{const members=item.blocks.filter(b=>b.container===id);if(!l.name||/^容器\s*\d+$/.test(l.name))l.name='Container '+(n+1);if(!l.gridVersion){l.columns=l.type==='stack'?(l.direction==='column'?1:Math.max(1,Math.min(6,members.length))):l.columns===12?Math.max(1,Math.min(6,Math.round(12/Math.max(1,...members.map(b=>b.span))))):l.columns;l.type='grid';l.direction='row';l.gridVersion=1;members.forEach(b=>{b.span=1;b.start=1;});}l.rows=Math.max(l.rows||1,Math.ceil(members.length/l.columns));});item.layoutOrder=containerOrder(item);return item;}
export function createContainer(item){item.layouts??={};let number=Math.max(0,...Object.values(item.layouts).map(l=>Number(l.name?.match(/^Container (\d+)$/)?.[1])||0))+1;let id='layout-'+Date.now();while(item.layouts[id])id+='-new';item.layouts[id]={name:'Container '+number,type:'grid',columns:1,rows:1,gridVersion:1,gapX:20,gapY:20,padding:0,direction:'row',align:'start',editorCreated:true};item.layoutOrder=containerOrder(item);return id;}
export function insertionContainer(item,explicit,block){if(item.layouts?.[explicit])return explicit;if(item.layouts?.[block?.container])return block.container;return Object.keys(item.layouts||{})[0]||createContainer(item);}

export function moveBlockTo(item,from,{container,before=null}){
 const {blocks,layouts}=item,source=blocks[from],layout=layouts[container];
 if(!source||!layout||before===from|| (before!==null&&blocks[before]?.container!==container))return null;
 const nextSibling=blocks.findIndex((block,index)=>index>from&&block.container===source.container);
 if(source.container===container&&(before??-1)===nextSibling)return null;

 const next=blocks.slice();
 next.splice(from,1);
 const index=before===null?next.findLastIndex(block=>block.container===container)+1:before-Number(from<before);
 const insertedIndex=before===null&&index===0?next.length:index;
 const moved=source.container===container?source:{...source,container,span:Math.min(source.span,layout.columns),start:1,row:1};
 next.splice(insertedIndex,0,moved);

 const count=next.filter(block=>block.container===container).length;
 // Full-bleed is a single-block layout. Joining a row uses that row's normal grid.
 if(count>1)for(let i=0;i<next.length;i++)if(next[i].container===container&&next[i].bleed)next[i]={...next[i],bleed:false};
 const rows=Math.max(layout.rows||1,Math.ceil(count/layout.columns));
 return {index:insertedIndex,blocks:next,layouts:{...layouts,[container]:{...layout,rows}}};
}
export function moveContainer(item,id,index){const order=containerOrder(item),from=order.indexOf(id);if(from<0)return false;index=Math.max(0,Math.min(order.length-1,index));if(index===from)return false;order.splice(from,1);order.splice(index,0,id);item.layoutOrder=order;return true;}
export function deleteContainer(item,id){const order=containerOrder(item),index=order.indexOf(id);if(!item.layouts?.[id])return null;item.blocks=item.blocks.filter(b=>b.container!==id);delete item.layouts[id];item.layoutOrder=order.filter(key=>key!==id);return item.layoutOrder[Math.min(index,item.layoutOrder.length-1)]||null;}
export function duplicateContainer(item,id){if(!item.layouts?.[id])return null;const order=containerOrder(item),members=item.blocks.filter(b=>b.container===id),copy=createContainer(item),name=item.layouts[copy].name;item.layouts[copy]={...structuredClone(item.layouts[id]),name,editorCreated:true};item.blocks.push(...members.map(b=>({...structuredClone(b),container:copy})));order.splice(order.indexOf(id)+1,0,copy);item.layoutOrder=order;return copy;}
