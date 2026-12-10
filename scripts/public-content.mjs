import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';

function referencedMedia(value,media,result={}) {
 if(typeof value==='string'&&Object.hasOwn(media,value))result[value]=media[value];
 if(value&&typeof value==='object')for(const child of Object.values(value))referencedMedia(child,media,result);
 return result;
}

export async function writePublicPages(root,{items,site,media={},...shared}) {
 const {home,about,...branding}=site??{};
 const index={...shared,site:branding,items:[],pageFiles:{}};
 const pages=[];
 for(const [route,key,value] of [['/','home',home],['/about','about',about]]){
  if(value)pages.push([route,`./pages/${key}.json`,{site:{[key]:value}}]);
 }
 for(const item of items){
  const {id,category,title,subtitle,cover,status,tags,updated}=item;
  const summary={id,category,title,subtitle,cover,status,tags,updated,blocks:[]};
  if(item.coverTextSizes?.title)summary.coverTextSizes={title:item.coverTextSizes.title};
  index.items.push(summary);
  pages.push([`/work/${id}`,`./pages/work/${id}.json`,{item}]);
 }
 index.media=referencedMedia(index,media);
 await mkdir(path.join(root,'pages','work'),{recursive:true});
 for(const [route,file,body] of pages){
  index.pageFiles[route]=file;
  await writeFile(path.join(root,file),JSON.stringify({...body,media:referencedMedia(body,media)}));
 }
 await writeFile(path.join(root,'content.json'),JSON.stringify(index));
 return Object.values(index.pageFiles);
}
