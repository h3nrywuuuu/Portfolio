import test from 'node:test';
import assert from 'node:assert/strict';
import {createStudioSync} from '../studio-entry.js';

test('autosave checks every 10 seconds, retries and protects edits made during a save',async t=>{
 const status={dataset:{},textContent:''};
 const controls={'sync-status':status,'disk-save':{},'publish-site':{}};
 const win=new EventTarget();
 let tick;
 t.mock.method(globalThis,'setInterval',(callback,ms)=>{assert.equal(ms,10000);tick=callback;});
 globalThis.document={getElementById:id=>controls[id]};
 globalThis.window=win;
 const data={items:[{id:'current',title:'Initial'},{id:'other',title:'Unchanged',cover:'image data'}]};
 const baseData=structuredClone(data);
 const requests=[];
 const waiters=[];
 t.mock.method(globalThis,'fetch',(url,options)=>new Promise(resolve=>{
  requests.push({url,options,resolve});
  waiters.shift()?.();
 }));
 const waitForFetch=count=>requests.length>=count?Promise.resolve():new Promise(resolve=>waiters.push(resolve));
 t.after(()=>{delete globalThis.document;delete globalThis.window;});
 let revision='initial';
 const sync=createStudioSync({baseData,getData:()=>data,getRevision:()=>revision,onSaved:value=>{revision=value;},tr:(_,en)=>en});
 const wantsToLeave=()=>win.dispatchEvent(new Event('beforeunload',{cancelable:true}));
 const reply=(request,status,body)=>request.resolve(new Response(JSON.stringify(body),{status}));

 await tick();
 assert.equal(requests.length,0);
 assert.equal(wantsToLeave(),true);

 sync.markEdited();
 data.items[0].title='First edit';
 const firstSave=tick();
 await waitForFetch(1);
 assert.equal(wantsToLeave(),false);
 assert.equal(requests[0].url,'/api/save');
 const firstPatch=JSON.parse(requests[0].options.body);
 assert.deepEqual(firstPatch.items,[data.items[0]]);
 assert.deepEqual(firstPatch.order,['current','other']);
 assert.equal(firstPatch.settings,undefined);

 sync.markEdited();
 data.items[0].title='Newer edit';
 await tick();
 assert.equal(requests.length,1);
 reply(requests[0],200,{revision:'first'});
 await firstSave;
 assert.equal(wantsToLeave(),false);

 const unsuccessfulSave=tick();
 await waitForFetch(2);
 assert.equal(requests[1].options.headers['If-Match'],'"first"');
 reply(requests[1],409,{error:'Another save is running'});
 await unsuccessfulSave;
 assert.match(status.textContent,/Save failed/);

 const retry=tick();
 await waitForFetch(3);
 assert.equal(requests[2].options.body,requests[1].options.body);
 reply(requests[2],200,{revision:'second'});
 await retry;
 assert.match(status.textContent,/Saved to this computer/);
 assert.equal(wantsToLeave(),true);
 await tick();
 assert.equal(requests.length,3);

 sync.markEdited();
 data.items[0].title='Yet another edit';
 const outdatedSave=tick();
 await waitForFetch(4);
 reply(requests[3],412,{error:'Local content changed'});
 await outdatedSave;
 assert.match(status.textContent,/Export a backup/);
 assert.equal(wantsToLeave(),false);
 await tick();
 assert.equal(requests.length,4);
});
