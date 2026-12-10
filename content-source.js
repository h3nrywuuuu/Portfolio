// A workspace belongs to the public snapshot it was saved alongside.
export function publishedSnapshot(data) {
 return {...data,items:data.items.filter(item=>item.status==='published')};
}
export async function contentRevision(data) {
 const bytes=new TextEncoder().encode(JSON.stringify(data));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}
export function canResumeDraft(savedBase,currentBase) {
 return typeof savedBase==='string'&&savedBase===currentBase;
}

export function workspaceSnapshot({items,...settings}) {
 return {settings:JSON.stringify(settings),items:new Map(items.map(item=>[item.id,JSON.stringify(item)]))};
}

export async function workspaceChanges(data,previous,snapshot) {
 const {items,...settings}=data;
 return {
  format:'workspace-changes-v1',
  settings:snapshot.settings===previous.settings?undefined:JSON.parse(snapshot.settings),
  order:[...snapshot.items.keys()],
  items:[...snapshot.items].filter(([id,value])=>previous.items.get(id)!==value).map(([,value])=>JSON.parse(value)),
  revision:await contentRevision({...settings,items})
 };
}

export function applyWorkspaceChanges({items,...settings},changes) {
 if(!Array.isArray(changes.order)||!Array.isArray(changes.items)||changes.order.length>200||
    new Set(changes.order).size!==changes.order.length||
    (changes.settings!==undefined&&(!changes.settings||typeof changes.settings!=='object'||Array.isArray(changes.settings))))throw Error('Invalid workspace changes');
 const order=new Set(changes.order);
 const changed=new Set();
 const byId=new Map(items.map(item=>[item.id,item]));
 for(const item of changes.items){
  if(!order.has(item?.id)||changed.has(item.id))throw Error('Invalid changed work');
  changed.add(item.id);
  byId.set(item.id,item);
 }
 if(changes.order.some(id=>!byId.has(id)))throw Error('Unknown work in workspace changes');
 return {...(changes.settings??settings),items:changes.order.map(id=>byId.get(id))};
}
