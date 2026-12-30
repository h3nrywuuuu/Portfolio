import {createHash,randomUUID} from 'node:crypto';
import {applyWorkspaceChanges,contentRevision,publishedSnapshot} from '../content-source.js';
import {isDeepStrictEqual} from 'node:util';
import {uploadVideo} from './media-upload.mjs';
import http from 'node:http';
import {readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import path from 'node:path';
import {validate} from '../model.js';
const exec=promisify(execFile),root=process.cwd(),port=Number(process.env.PORT)||4173;
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.mp4':'video/mp4','.webm':'video/webm'};
const allowed=new Set(['index.html','style.css','home-cover.css','home-cover.js','cover-art.js','app.js','model.js','enhancements.js','studio-v3.js','studio-controls.js','design-system.js','editor-v4.js','studio-menu.js','image-tools.js','site-content.js','home-gallery.js','layout-model.js','site-studio.js','studio-editor.js','typography-editor.js','design-editor.js','studio-entry.js','media.js','icons.js','palette-model.js','image-view.js','image-import.js','studio-ui.js','content.json','content-source.js']);
const serverRevision=createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex');
const bytesPerMiB=1024*1024;
const maxContentMiB=Number(process.env.STUDIO_MAX_CONTENT_MIB ?? 128);
if(!Number.isSafeInteger(maxContentMiB)||maxContentMiB<1)throw Error('STUDIO_MAX_CONTENT_MIB must be a positive integer');
const maxContentBytes=maxContentMiB*bytesPerMiB;
const workspaceFile='.portfolio-workspace.json';
let busy=false,pendingSave;
async function replace(temp,file){
 for(let attempt=0;;attempt++){
  try{await rename(temp,file);return;}
  catch(error){
   if(process.platform!=='win32'||!['EACCES','EPERM','EBUSY'].includes(error.code)||attempt===4)throw error;
   await delay(50*(attempt+1));
  }
 }
}
async function atomic(file,value){
 const temp=`${file}.${randomUUID()}.tmp`;
 try{await writeFile(temp,value,{flag:'wx'});await replace(temp,file);}
 finally{await unlink(temp).catch(()=>{});}
}
async function readContentState(){
 const [publicBytes,workspace]=await Promise.all([
  readFile('content.json'),readFile(workspaceFile).catch(error=>{if(error.code!=='ENOENT')throw error;})
 ]);
 const published=JSON.parse(publicBytes);
 if(workspace){
  try{
   const data=JSON.parse(workspace);
   if(isDeepStrictEqual(publishedSnapshot(data),published))return {data,bytes:workspace,workspace,published};
  }catch{}
 }
 return {data:published,bytes:publicBytes,workspace,published};
}
async function save(data,{workspace,published}){
 const nextPublished=publishedSnapshot(data);
 if(workspace)await atomic('.portfolio-workspace.backup.json',workspace);
 await atomic(workspaceFile,JSON.stringify(data,null,2));
 // Draft-only edits already have the correct public snapshot on disk.
 if(isDeepStrictEqual(nextPublished,published))return;
 try{await atomic('content.json',JSON.stringify(nextPublished,null,2));}
 catch(error){
  if(workspace)await atomic(workspaceFile,workspace);
  else await unlink(workspaceFile);
  throw error;
 }
}
async function readContent(){
 await pendingSave?.catch(()=>{});
 return (await readContentState()).bytes;
}
async function publish(){const run=args=>exec('git',args,{cwd:root,timeout:120000,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}});const {stdout:remote}=await run(['remote','get-url','origin']);if(remote.trim()!=='https://github.com/h3nrywuuuu/Portfolio.git')throw Error('Unexpected repository remote');await exec(process.execPath,['--test','tests/model.test.mjs'],{cwd:root});await exec(process.execPath,['scripts/build.mjs'],{cwd:root});const tracked=['index.html','style.css','app.js','model.js','enhancements.js','studio-v3.js','studio-controls.js','design-system.js','editor-v4.js','studio-menu.js','image-tools.js','site-content.js','home-gallery.js','layout-model.js','site-studio.js','studio-editor.js','typography-editor.js','design-editor.js','studio-entry.js','media.js','icons.js','palette-model.js','image-view.js','image-import.js','studio-ui.js','content.json','content-source.js','assets','scripts','tests','package.json','README.md','.gitignore','.github/workflows/pages.yml'];await run(['add','--',...tracked]);try{await run(['diff','--cached','--quiet']);}catch{await run(['commit','-m','Update portfolio website and content']);}await run(['push','-u','origin','HEAD:main']);}
http.createServer(async(req,res)=>{res.setHeader('Cache-Control','no-store');const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj))};try{if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return send(403,{error:'Invalid host'});const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/api/status'&&req.method==='GET')return send(200,{app:'H3nRy_Studio',root,serverRevision});
 if(pathname==='/api/media'){if(req.method!=='POST'||req.headers['x-portfolio-request']!=='studio'||!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin)||req.headers['content-type']!=='application/octet-stream')return send(403,{error:'Use the local studio'});if(busy)return send(409,{error:'Another operation is running'});busy=true;try{send(200,{src:await uploadVideo(req,root)});}catch(e){send(400,{error:e.message});}finally{busy=false;}return;}
 if(pathname.startsWith('/api/')){
  if(req.method!=='POST'||req.headers['x-portfolio-request']!=='studio'||!['http://127.0.0.1:'+port,'http://localhost:'+port].includes(req.headers.origin)||!req.headers['content-type']?.startsWith('application/json'))return send(403,{error:'Use the local studio to save or publish'});
  if(!['/api/save','/api/publish'].includes(pathname))return send(404,{error:'Unknown endpoint'});
  if(busy)return send(409,{error:'Another save or publication is running'});
  busy=true;
  let savedRevision;
  try{
   let size=0;const chunks=[];
   for await(const chunk of req){
    size+=chunk.length;
    // Drain oversized requests so the browser receives the error instead of a reset.
    if(size>maxContentBytes)chunks.length=0;
    else chunks.push(chunk);
   }
   if(size>maxContentBytes)return send(413,{error:`Save request (${(size/bytesPerMiB).toFixed(2)} MiB) exceeds the local save limit of ${maxContentMiB} MiB.`});
   const incoming=JSON.parse(Buffer.concat(chunks));
   const content=await readContentState();
   const previous=content.data;
   const current=await contentRevision(previous);
   const isChanges=incoming?.format==='workspace-changes-v1';
   if(isChanges&&req.headers['if-match']!==`"${current}"`&&incoming.revision!==current)return send(412,{error:'Local content changed since the studio was opened'});
   const data=validate(isChanges?applyWorkspaceChanges(previous,incoming):incoming);
   const revision=await contentRevision(data);
   if(isChanges&&incoming.revision!==revision)return send(400,{error:'Workspace changes do not match the submitted revision'});
   if(req.headers['if-match']&&req.headers['if-match']!==`"${current}"`&&revision!==current)return send(412,{error:'Local content changed since the studio was opened'});
   if(!req.headers['if-match']||revision!==current){
    pendingSave=save(data,content);
    await pendingSave;
   }
   savedRevision=revision;
   if(pathname==='/api/publish')await publish();
   send(200,{ok:true,revision:savedRevision});
  }catch(e){send(400,{error:e.message.replace(/https:\/\/[^\s@]+@/g,'https://[redacted]@'),revision:savedRevision});}
  finally{busy=false;pendingSave=undefined;}
  return;
 }
 if(req.method!=='GET'&&req.method!=='HEAD')return send(405,{error:'Method not allowed'});const relative=pathname==='/'?'index.html':pathname.slice(1);if(!allowed.has(relative)&&!/^assets\/[a-zA-Z0-9_./-]+$/.test(relative))return send(404,{error:'Not found'});const file=path.resolve(root,relative);if(!file.startsWith(root+path.sep)||relative.split('/').includes('..'))return send(403,{error:'Forbidden'});res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');const body=relative==='content.json'?await readContent():await readFile(file);if(relative.endsWith('.mp4')||relative.endsWith('.webm')){res.setHeader('Accept-Ranges','bytes');if(req.headers.range){const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);if(!m||Number(m[1])>=body.length){res.writeHead(416,{'Content-Range':'bytes */'+body.length});return res.end();}const start=Number(m[1]),end=m[2]?Math.min(Number(m[2]),body.length-1):body.length-1;if(end<start){res.writeHead(416);return res.end();}res.writeHead(206,{'Content-Range':`bytes ${start}-${end}/${body.length}`,'Content-Length':end-start+1});return res.end(req.method==='HEAD'?undefined:body.subarray(start,end+1));}}res.setHeader('Content-Length',body.length);res.end(req.method==='HEAD'?undefined:body);
 }catch{send(404,{error:'Not found'})}}).listen(port,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${port}`));
