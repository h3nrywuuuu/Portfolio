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
 const data={title:'Initial'};
 const requests=[];
 t.mock.method(globalThis,'fetch',(url,options)=>new Promise(resolve=>requests.push({url,options,resolve})));
 t.after(()=>{delete globalThis.document;delete globalThis.window;});
 let revision='initial';
 const sync=createStudioSync({getData:()=>data,getRevision:()=>revision,onSaved:value=>{revision=value;},tr:(_,en)=>en});
 const wantsToLeave=()=>win.dispatchEvent(new Event('beforeunload',{cancelable:true}));
 const reply=(request,status,body)=>request.resolve(new Response(JSON.stringify(body),{status}));

 await tick();
 assert.equal(requests.length,0);
 assert.equal(wantsToLeave(),true);

 sync.markEdited();
 data.title='First edit';
 const firstSave=tick();
 assert.equal(wantsToLeave(),false);
 assert.equal(requests[0].url,'/api/save');
 assert.equal(requests[0].options.body,JSON.stringify(data));

 sync.markEdited();
 data.title='Newer edit';
 await tick();
 assert.equal(requests.length,1);
 reply(requests[0],200,{revision:'first'});
 await firstSave;
 assert.equal(wantsToLeave(),false);

 const unsuccessfulSave=tick();
 assert.equal(requests[1].options.headers['If-Match'],'"first"');
 reply(requests[1],409,{error:'Another save is running'});
 await unsuccessfulSave;
 assert.match(status.textContent,/Save failed/);

 const retry=tick();
 assert.equal(requests[2].options.body,JSON.stringify(data));
 reply(requests[2],200,{revision:'second'});
 await retry;
 assert.match(status.textContent,/Saved to this computer/);
 assert.equal(wantsToLeave(),true);
 await tick();
 assert.equal(requests.length,3);

 sync.markEdited();
 data.title='Yet another edit';
 const outdatedSave=tick();
 reply(requests[3],412,{error:'Local content changed'});
 await outdatedSave;
 assert.match(status.textContent,/Export a backup/);
 assert.equal(wantsToLeave(),false);
 await tick();
 assert.equal(requests.length,4);
});
