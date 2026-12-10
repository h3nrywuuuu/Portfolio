import {readFile,stat,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
export async function staticGraph(root,entry='app.js'){
 const visited=new Map();async function visit(file){if(visited.has(file))return;const source=await readFile(path.join(root,file),'utf8');visited.set(file,source);const imports=[...source.matchAll(/(?:import|export)\s+(?:[^;'"\n]+?\s+from\s*)?['"](\.\/?[^'"]+)['"]/g)].map(m=>m[1]);for(const specifier of imports)await visit(path.normalize(path.join(path.dirname(file),specifier.split('?')[0])));}await visit(entry);return visited;
}
export async function performanceReport(root='dist'){
 const graph=await staticGraph(root);
 const index=await readFile(path.join(root,'index.html'),'utf8');
 if(index.includes('./home-cover.js'))for(const [file,source] of await staticGraph(root,'home-cover.js'))graph.set(file,source);
 const modules=[...graph].map(([file,source])=>({file,bytes:Buffer.byteLength(source),gzip:gzipSync(source).length}));
 const content=JSON.parse(await readFile(path.join(root,'content.json'),'utf8'));
 const pages=await Promise.all(Object.values(content.pageFiles??{}).map(async file=>{
  const body=await readFile(path.join(root,file),'utf8');
  return {file,bytes:Buffer.byteLength(body),media:JSON.parse(body).media};
 }));
 const media=Object.entries(Object.assign({},content.media,...pages.map(page=>page.media))).map(([src,info])=>({src,...info}));
 const styles=await Promise.all(['style.css',...(index.includes('./home-cover.css')?['home-cover.css']:[])].map(file=>readFile(path.join(root,file))));
 const report={publicJS:{modules,bytes:modules.reduce((n,m)=>n+m.bytes,0),gzip:modules.reduce((n,m)=>n+m.gzip,0)},css:{bytes:styles.reduce((n,css)=>n+css.length,0),gzip:styles.reduce((n,css)=>n+gzipSync(css).length,0)},content:{bytes:(await stat(path.join(root,'content.json'))).size,pages:pages.map(({file,bytes})=>({file,bytes}))},media,warnings:[]};
 if(index.includes('./home-cover.js')){const art=await readFile(path.join(root,'cover-art.js'));report.homeOnlyRenderer={bytes:art.length,gzip:gzipSync(art).length};}
 if(report.publicJS.bytes>64*1024)report.warnings.push('Public JavaScript exceeds the 64 KiB budget');if(report.content.bytes>32*1024)report.warnings.push('Content JSON exceeds the 32 KiB budget');
 for(const m of media){if(/\.(mp4|webm)$/i.test(m.src)&&m.bytes>8*1024*1024)report.warnings.push('Review video encoding: '+m.src);if(/\.(png|jpe?g|gif|webp)$/i.test(m.src)&&m.bytes>500*1024)report.warnings.push('Review image size: '+m.src);}
 return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const report=await performanceReport(process.argv[2]||'dist');await mkdir('.performance',{recursive:true});await writeFile('.performance/current-build.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
