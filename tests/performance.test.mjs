import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {versionAssets} from '../scripts/version-assets.mjs';
import {arrowIcon} from '../icons.js';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {staticGraph} from '../scripts/performance-report.mjs';
import {prepareMedia,imageDimensions} from '../scripts/media-build.mjs';
import {writePublicPages} from '../scripts/public-content.mjs';
import {publicCSS} from '../scripts/public-css.mjs';
import {setMediaMetadata,imageAttrs} from '../media.js';
import {renderBlocks,setupV3} from '../studio-v3.js';
test('visitor static graph never imports the workbench',async()=>{const graph=await staticGraph(process.cwd());for(const file of graph.keys())assert.ok(!/editor|studio-entry|studio-menu|site-studio|studio-controls|image-tools/.test(file),file);assert.ok(graph.has('studio-v3.js'));});

test('directional icon is a filled SVG rather than a platform emoji',()=>{const icon=arrowIcon();assert.match(icon,/<svg[^>]+fill="currentColor"/);assert.match(icon,/<path /);assert.ok(!/[↗↖↘↙]/u.test(icon));});

test('deployment versions entry, preloads, nested modules and content together',async()=>{const dir=await mkdtemp(path.join(tmpdir(),'portfolio-version-'));try{await writeFile(path.join(dir,'index.html'),'<link href="./style.css"><link rel="modulepreload" href="./icons.js"><script src="./app.js"></script>');await writeFile(path.join(dir,'app.js'),"import {arrowIcon} from './icons.js';fetch('./content.json')");await writeFile(path.join(dir,'icons.js'),"export const arrowIcon=()=>'<svg/>';");await writeFile(path.join(dir,'style.css'),'svg{color:red}');await writeFile(path.join(dir,'content.json'),'{}');const v=await versionAssets(dir);assert.match(await readFile(path.join(dir,'index.html'),'utf8'),new RegExp('app.js\\?v='+v));const app=await readFile(path.join(dir,'app.js'),'utf8');assert.ok(app.includes('./icons.js?v='+v));assert.ok(app.includes('./content.json?v='+v));assert.equal((await staticGraph(dir)).size,2);}finally{await rm(dir,{recursive:true,force:true})}});
test('embedded duplicate media becomes one cacheable asset without changing source data',async()=>{const dir=await mkdtemp(path.join(tmpdir(),'portfolio-media-'));try{const svg=Buffer.from('<svg viewBox="0 0 64 32"></svg>');assert.deepEqual(imageDimensions(svg,'svg'),{width:64,height:32});const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';const original={one:image,two:image};const data=structuredClone(original);const result=await prepareMedia(data,dir);assert.equal(result.embeddedFiles,1);assert.equal(data.one,data.two);assert.equal(original.one,image);assert.equal(data.media[data.one].width,1);assert.ok((await readFile(path.join(dir,data.one))).length>0);}finally{await rm(dir,{recursive:true,force:true})}});

test('public page data is separate from the index and participates in cache versioning',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'portfolio-pages-'));
 try{
  const cover='./assets/cover.png',illustration='./assets/detail.png';
  const titleSizes={en:[{from:0,to:4,size:40},{from:5,to:10,size:96}]};
  const item={id:'work-one',status:'published',cover,title:{en:'Work\nTitle',zh:'作品'},subtitle:{en:'Subtitle',zh:'简介'},coverTextSizes:{title:titleSizes,subtitle:{en:[{from:0,to:1,size:24}]}},blocks:[{src:illustration}]};
  const data={version:1,items:[item],site:{brand:'Studio',about:{title:'About'}},media:{[cover]:{bytes:1},[illustration]:{bytes:2}}};
  await writeFile(path.join(dir,'index.html'),'<script src="./app.js"></script>');
  await writeFile(path.join(dir,'app.js'),'');
  const files=await writePublicPages(dir,data);
  const index=JSON.parse(await readFile(path.join(dir,'content.json'),'utf8'));
  assert.deepEqual(index.items[0].blocks,[]);
  assert.equal(index.items[0].title.en,'Work\nTitle');
  assert.deepEqual(index.items[0].coverTextSizes,{title:titleSizes});
  assert.equal(index.site.about,undefined);
  assert.deepEqual(Object.keys(index.media),[cover]);
  const pageFile=path.join(dir,index.pageFiles['/work/work-one']);
  const work=JSON.parse(await readFile(pageFile,'utf8'));
  assert.deepEqual(work.item,item);
  assert.equal(work.media[illustration].bytes,2);
  const firstVersion=await versionAssets(dir,files);
  await writeFile(pageFile,JSON.stringify({...work,item:{...item,blocks:[]}}));
  assert.notEqual(await versionAssets(dir,files),firstVersion);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('responsive images reserve space and ignore unsafe srcset entries',()=>{setMediaMetadata({'./assets/test.jpg':{width:800,height:1200,srcset:[{src:'javascript:bad',width:1},{src:'./assets/test-480.webp',width:480}]}});const lazy=imageAttrs('./assets/test.jpg');assert.match(lazy,/width="800" height="1200"/);assert.match(lazy,/loading="lazy"/);assert.match(lazy,/test-480.webp 480w/);assert.ok(!lazy.includes('javascript'));assert.match(imageAttrs('./assets/test.jpg',{hero:true}),/fetchpriority="high"/);setMediaMetadata({});});
test('public CSS drops studio selectors without removing responsive public styles',async()=>{const css=publicCSS(await readFile('style.css','utf8'));assert.ok(!css.includes('.editor-shell'));assert.ok(!css.includes('.site-page-preview'));for(const required of ['.works-submenu','.brand-mobile','.gallery-offscreen','.hero-copy','--nav-height:56px'])assert.ok(css.includes(required),required);assert.ok(!css.includes('fonts.googleapis.com'));});

test('portrait zoom requests enough pixels without changing hero sizing',()=>{setMediaMetadata({'./assets/portrait.webp':{srcset:[{src:'./assets/portrait-800.webp',width:800}]}});assert.match(imageAttrs('./assets/portrait.webp',{zoom:2}),/sizes="\(max-width: 650px\) 200vw, 100vw"/);assert.match(imageAttrs('./assets/portrait.webp',{hero:true,zoom:2}),/sizes="100vw"/);setMediaMetadata({});});
test('videos do not fetch media until requested',()=>{const item={blocks:[{type:'video',src:'./assets/test.mp4',text:{zh:'视频',en:'Video'},span:12,start:1,row:1,align:'left'}]};setupV3({items:[item]});const html=renderBlocks(item,false,'en',0);assert.match(html,/playsinline preload="none"/);assert.ok(!html.includes('autoplay'));});
