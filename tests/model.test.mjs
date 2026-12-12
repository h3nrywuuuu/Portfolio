import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validate,visibleItems,homeUpdates,validURL} from '../model.js';
import {migrate,richText,updateText,applyParagraphStyle,normalizeParagraphStyles} from '../enhancements.js';
import {setupV3,showcased,nextWork,renderBlocks} from '../studio-v3.js';
import {colorToken,normalizePalette} from '../studio-controls.js';
import {normalizeTextSizes,textRole,detailHero,setCoverTextSize,updateCoverText} from '../design-system.js';
import {sidebarWidth} from '../studio-ui.js';
import {selectedStudioContainer,selectStudioContainer} from '../studio-ui.js';
import {createContainer,insertionContainer,containerOrder,moveContainer,deleteContainer,duplicateContainer,moveBlockTo} from '../layout-model.js';

test('block insertion previews all positions, including between containers, without mutating the entry',()=>{
 const make=(name,container)=>({type:'text',text:{en:name},container,span:1,start:1,row:1});
 const item={blocks:[...Array.from('ABCD',name=>make(name,'row')),make('E','other')],layouts:{row:{columns:2,rows:2},other:{columns:1,rows:1},empty:{columns:1,rows:1}}};
 const original=structuredClone(item);
 const names=result=>result.blocks.map(block=>block.text.en).join('');
 assert.equal(names(moveBlockTo(item,3,{container:'row',before:0})),'DABCE');
 assert.equal(names(moveBlockTo(item,3,{container:'row',before:2})),'ABDCE');
 assert.equal(names(moveBlockTo(item,0,{container:'row'})),'BCDAE');
 assert.equal(moveBlockTo(item,0,{container:'row',before:1}),null);
 assert.equal(moveBlockTo(item,3,{container:'row'}),null);
 const cross=moveBlockTo(item,0,{container:'other'});
 assert.equal(names(cross),'BCDEA');
 assert.equal(cross.blocks[cross.index].container,'other');
 assert.equal(cross.layouts.other.rows,2);
 assert.equal(names(moveBlockTo(item,3,{container:'other',before:4})),'ABCDE');
 assert.equal(moveBlockTo(item,0,{container:'empty'}).blocks.at(-1).container,'empty');
 assert.deepEqual(item,original);
});

test('shared paragraph styles clear conflicting overrides in both languages',()=>{const block={text:{zh:'中文',en:'Text'},typography:{font:'sans',size:20,bold:false,color:'text'},runs:{zh:[{from:0,to:2,style:{size:48,bold:false,color:'secondary',font:'serif'}}],en:[{from:0,to:4,style:{size:32,bold:true,color:'muted'}}]}};applyParagraphStyle(block,{size:13,bold:true,color:'primary'});for(const language of ['zh','en']){const html=richText(block,language);assert.match(html,/--type-caption/);assert.match(html,/font-weight:800/);assert.match(html,/color:var\(--red\)/);}assert.equal(block.typography.font,'serif');assert.equal(block.runs.zh.length,0);assert.equal(block.runs.en.length,0);assert.deepEqual(block.text,{zh:'中文',en:'Text'});});
test('sidebar width stays within practical bounds',()=>{assert.equal(sidebarWidth(900),480);assert.equal(sidebarWidth(120),180);assert.equal(sidebarWidth(330,300),300);});
test('Collection legacy whole-text overrides migrate to one shared paragraph style',()=>{const block={text:{zh:'收集',en:'Collection'},typography:{font:'sans',size:20,color:'text'},runs:{en:[{from:0,to:10,style:{size:32}},{from:0,to:10,style:{bold:true}}],zh:[]}};normalizeParagraphStyles(block);assert.equal(block.typography.size,32);assert.equal(block.typography.bold,true);assert.equal(richText(block,'zh').match(/font-weight:\d+/)[0],richText(block,'en').match(/font-weight:\d+/)[0]);applyRunStyle(block,'zh',[0,2],{color:'primary',bold:false});for(const lang of ['zh','en']){assert.match(richText(block,lang),/font-weight:400/);assert.match(richText(block,lang),/color:var\(--red\)/);}assert.equal(block.runs.zh.length+block.runs.en.length,0);});
test('existing whole-paragraph styles follow Chinese while partial emphasis remains independent',()=>{const block={text:{zh:'收集资料',en:'Collection notes'},typography:{font:'sans',size:20,color:'text'},runs:{zh:[{from:0,to:4,style:{color:'primary',size:32,bold:false}},{from:2,to:4,style:{bold:true}}],en:[{from:0,to:16,style:{size:48,bold:true}}]}};normalizeParagraphStyles(block);assert.equal(block.typography.color,'primary');assert.equal(block.typography.size,32);assert.equal(block.typography.bold,false);assert.equal(block.runs.zh.length,1);assert.equal(block.runs.en.length,0);assert.match(richText(block,'en'),/font-weight:400/);assert.match(richText(block,'zh'),/font-weight:800/);});
import {migrateGrid,applyRunStyle,toggleRangeBold} from '../editor-v4.js';
import {cropStyle,imageMarkup} from '../image-tools.js';
import {ensureSiteContent,addBilingualTag,deleteTag,renderAboutContent,safeContact} from '../site-content.js';
const source=JSON.parse(await readFile(new URL('./fixtures/sample-content.json',import.meta.url)));

test('creating a container preserves content and empty containers appear only in the editor',()=>{const data=migrate(structuredClone(source));setupV3(data);const item=data.items[0],before=structuredClone(item.blocks),order=containerOrder(item);const id=createContainer(item);assert.deepEqual(item.blocks,before);assert.equal(item.layouts[id].columns,1);assert.equal(item.layouts[id].rows,1);assert.deepEqual(containerOrder(item),[...order,id]);assert.match(renderBlocks(item,true,'en',0),new RegExp('data-layout="'+id+'"'));assert.ok(!renderBlocks(item,false,'en',0).includes('data-layout="'+id+'"'));assert.match(renderBlocks(item,true,'en',0),/Empty container/);assert.doesNotThrow(()=>validate(data));});
test('explicit container wins for insertion and selection survives canvas refresh',()=>{const data=migrate(structuredClone(source));setupV3(data);const item=data.items[0],block=item.blocks[0],id=createContainer(item);selectStudioContainer(item,id);assert.equal(insertionContainer(item,selectedStudioContainer(item),block),id);setupV3(data);assert.equal(selectedStudioContainer(item),id);selectStudioContainer(item,null);assert.equal(insertionContainer(item,selectedStudioContainer(item),block),block.container);assert.equal(insertionContainer(item,'missing',block),block.container);});

test('empty containers can move, duplicate and delete without changing existing blocks',()=>{const data=migrate(structuredClone(source));setupV3(data);const item=data.items[0],blocks=structuredClone(item.blocks),id=createContainer(item);assert.equal(moveContainer(item,id,0),true);assert.equal(containerOrder(item)[0],id);const copy=duplicateContainer(item,id);assert.equal(containerOrder(item)[1],copy);assert.notEqual(item.layouts[id].name,item.layouts[copy].name);deleteContainer(item,id);assert.ok(!item.layouts[id]);assert.ok(!containerOrder(item).includes(id));assert.deepEqual(item.blocks,blocks);assert.doesNotThrow(()=>validate(data));});
test('container actions preserve whole groups, public order and independently copied content',()=>{const data=migrate(structuredClone(source));setupV3(data);const item=data.items[0],id=item.blocks[0].container,members=item.blocks.filter(b=>b.container===id),copy=duplicateContainer(item,id);const cloned=item.blocks.filter(b=>b.container===copy);assert.equal(cloned.length,members.length);cloned[0].text.en='Independent copy';assert.notEqual(members[0].text.en,cloned[0].text.en);moveContainer(item,copy,0);const html=renderBlocks(item,false,'en',0);assert.ok(html.indexOf('data-layout="'+copy+'"')<html.indexOf('data-layout="'+id+'"'));deleteContainer(item,copy);assert.ok(!item.blocks.some(b=>b.container===copy));assert.equal(item.blocks.filter(b=>b.container===id).length,members.length);assert.doesNotThrow(()=>validate(data));});
test('seed content validates and sorts newest first',()=>{assert.equal(validate(source),source);assert.equal(visibleItems(source)[0].id,'between-worlds')});
test('drafts are excluded; category and tags combine',()=>{const d=structuredClone(source);d.items[0].status='draft';assert.equal(visibleItems(d).length,2);assert.equal(visibleItems(d,'research','Research').length,1);assert.equal(visibleItems(d,'research','Art').length,0)});
test('untrusted imports reject duplicate IDs, executable media and broken grid',()=>{for(const mutate of [d=>d.items[1].id=d.items[0].id,d=>d.items[0].cover='javascript:alert(1)',d=>d.items[0].blocks[0].start=12]){const d=structuredClone(source);mutate(d);assert.throws(()=>validate(d))}});
test('media sources allow images and HTTPS, reject script and arbitrary data',()=>{assert.ok(validURL('./assets/world.svg'));assert.ok(validURL('https://example.com/video.mp4'));assert.equal(validURL('data:text/html,<script>'),false);assert.equal(validURL('javascript:alert(1)'),false)});
test('legacy drafts migrate to bilingual tags and explicit grid rows',()=>{const d=migrate(structuredClone(source));assert.equal(d.tagLabels.Programming.zh,'程序开发');assert.equal(d.items[0].blocks[1].row,2);assert.doesNotThrow(()=>validate(d))});
test('inline styles preserve both languages and escape text',()=>{const b={text:{zh:'<测试>',en:'Hello'},typography:{font:'serif',size:20},runs:{en:[{from:0,to:2,style:{color:'#ff0000',size:30}}]}};assert.match(richText(b,'en'),/color:#ff0000/);assert.match(richText(b,'zh'),/&lt;测试&gt;/);assert.doesNotMatch(richText(b,'zh'),/#ff0000/)});
test('appearance and layout survive roundtrip and reject unsafe values',()=>{const d=migrate(structuredClone(source));d.appearance.dark={background:'#123456',image:'./assets/world.svg',fill:'tile'};d.items[0].blocks[1].row=1;assert.doesNotThrow(()=>validate(JSON.parse(JSON.stringify(d))));d.appearance.dark.image='javascript:alert(1)';assert.throws(()=>validate(d));});
test('editing before a styled selection shifts its offsets',()=>{const b={text:{zh:'你好世界',en:'Hello'},runs:{zh:[{from:2,to:4,style:{color:'#ff0000'}}]}};updateText(b,'zh','你好啊世界');assert.deepEqual([b.runs.zh[0].from,b.runs.zh[0].to],[3,5]);assert.equal(b.text.en,'Hello');});
test('font-family quotes cannot terminate inline style attributes',()=>{const html=richText({text:{en:'Text'},typography:{size:48,color:'#cc2244'}},'en');assert.match(html,/&quot;AlibabaPuHuiTi&quot;/);assert.match(html,/font-size:var\(--type-display\)/);assert.match(html,/color:#cc2244/);assert.doesNotMatch(html,/font-family:"AlibabaPuHuiTi"/)});
test('home limit applies to recent slides and updates only',()=>{
 const d=migrate(structuredClone(source));setupV3(d);
 d.showcase={mode:'recent',ids:[],seconds:5};
 d.items=Array.from({length:9},(_,i)=>({...d.items[0],id:'work-'+i,updated:'2025-01-0'+(i+1),status:i===8?'draft':'published'}));
 assert.deepEqual(homeUpdates(d).map(i=>i.id),[7,6,5,4,3,2].map(n=>'work-'+n));
 assert.deepEqual(showcased(d),homeUpdates(d));
 d.showcase.autoLimit=1;
 assert.doesNotThrow(()=>validate(d));
 assert.deepEqual(showcased(d),[d.items[7]]);
 assert.equal(visibleItems(d).length,8);
 d.showcase.mode='custom';d.showcase.ids=['work-2','work-8','work-0'];
 assert.deepEqual(showcased(d),[d.items[2],d.items[0]]);
 assert.deepEqual(homeUpdates(d),[d.items[7]]);
 for(const limit of [0,-1,1.5,'3']){d.showcase.autoLimit=limit;assert.throws(()=>validate(d),/automatic display limit/);}
});
test('containers, custom carousel and next work preserve ordering',()=>{const d=migrate(structuredClone(source));setupV3(d);assert.doesNotThrow(()=>validate(d));d.showcase={mode:'custom',ids:[d.items[2].id,d.items[0].id],seconds:4};assert.equal(showcased(d)[0].id,d.items[2].id);assert.match(nextWork(d,d.items[2],'en'),/between-worlds/);assert.match(renderBlocks(d.items[0],false,'en',0),/layout-grid/);});
test('table and links validate and escape content',()=>{const d=migrate(structuredClone(source));setupV3(d);const base={span:1,start:1,row:1,container:'row-1',align:'left',text:{zh:'链接',en:'Link'}};d.items[0].blocks.push({...base,type:'link',href:'https://example.com'});d.items[0].blocks.push({...base,type:'table',cells:{zh:[['<script>']],en:[['Cell']]}});assert.doesNotThrow(()=>validate(d));assert.match(renderBlocks(d.items[0],false,'zh',0),/&lt;script&gt;/);d.items[0].blocks.at(-2).href='javascript:alert(1)';assert.throws(()=>validate(d));});
test('text palette uses adaptive theme variables and migrates legacy colors',()=>{assert.equal(colorToken('#d7452d'),'primary');assert.equal(colorToken('#123456'),'text');const d=migrate(structuredClone(source));d.items[0].blocks[0].typography.color='#123456';normalizePalette(d);assert.equal(d.items[0].blocks[0].typography.color,'text');assert.doesNotThrow(()=>validate(d));assert.match(richText(d.items[0].blocks[0],'zh'),/color:var\(--ink\)/);d.items[0].blocks[0].typography.color='secondary';assert.match(richText(d.items[0].blocks[0],'zh'),/color:var\(--blue\)/);});
test('neutral text and legacy sizes map to four responsive roles',()=>{const d=migrate(structuredClone(source));d.items[0].blocks[0].typography={size:45,color:'muted'};normalizePalette(d);normalizeTextSizes(d);assert.equal(d.items[0].blocks[0].typography.size,48);assert.equal(textRole(26),'heading');assert.equal(textRole(13),'caption');assert.match(richText(d.items[0].blocks[0],'zh'),/var\(--muted\)/);assert.match(richText(d.items[0].blocks[0],'zh'),/var\(--type-display\)/);assert.doesNotThrow(()=>validate(d));});
test('hero uses the same cover and bilingual overlay content in preview and public pages',()=>{const i=source.items[0];assert.match(detailHero(i,'en'),/Between worlds/);assert.match(detailHero(i,'zh',true),/id="title"/);assert.match(detailHero(i,'en'),/class="hero-image"/);});
test('cover titles support explicitly separated sizes in both preview and public rendering',()=>{
 const data=structuredClone(source),item=data.items[0],first='If On A Starry Night,',second='A Traveler';
 item.title.en=first+'\n'+second;
 setCoverTextSize(item,'title','en',0,first.length,40);
 setCoverTextSize(item,'title','en',first.length+1,item.title.en.length,96);
 setCoverTextSize(item,'subtitle','zh',0,2,24);
 const restored=validate(JSON.parse(JSON.stringify(data))).items[0];
 for(const editing of [false,true]){
  assert.match(detailHero(restored,'en',editing),/--cover-size:40">If On A Starry Night,<\/span>\n<span class="cover-sized-text" style="--cover-size:96">A Traveler<\/span>/);
  assert.doesNotMatch(detailHero(restored,'en',editing),/--cover-size:24/);
  assert.match(detailHero(restored,'zh',editing),/--cover-size:24/);
 }
 restored.coverTextSizes.title.en[1].from=0;
 assert.throws(()=>validate({...data,items:[restored,...data.items.slice(1)]}),/Invalid cover text size range/);
});
test('editing and resetting cover text sizes only change the affected ranges',()=>{
 const data=structuredClone(source),item=data.items[0];
 item.title.en='BBBB next';
 setCoverTextSize(item,'title','en',2,4,36);
 setCoverTextSize(item,'title','en',5,9,92);
 updateCoverText(item,'title','en','BBBBB next',{from:0,to:0});
 assert.deepEqual(item.coverTextSizes.title.en,[{from:3,to:5,size:36},{from:6,to:10,size:92}]);
 setCoverTextSize(item,'title','en',7,9,null);
 updateCoverText(item,'title','en','BBBBB\nnext',{from:5,to:6});
 assert.deepEqual(item.coverTextSizes.title.en,[{from:3,to:5,size:36},{from:6,to:7,size:92},{from:9,to:10,size:92}]);
 assert.doesNotThrow(()=>validate(data));
});
test('grid migration names containers and expands capacity without losing content',()=>{const d=migrate(structuredClone(source));setupV3(d);const item=d.items[0],before=JSON.stringify(item.blocks.map(b=>b.text));migrateGrid(item);assert.equal(Object.values(item.layouts)[0].name,'Container 1');assert.ok(Object.values(item.layouts).every(l=>l.type==='grid'&&l.columns>=1&&l.rows>=1));assert.equal(JSON.stringify(item.blocks.map(b=>b.text)),before);assert.doesNotThrow(()=>validate(d));});
test('partial styling targets exactly the selected range and preserves other language',()=>{const block={text:{zh:'修改这些文字',en:'English text'},runs:{}};assert.equal(applyRunStyle(block,'zh',[2,4],{color:'primary',size:32}),true);assert.deepEqual(block.runs.zh[0],{from:2,to:4,style:{color:'primary',size:32}});assert.equal(block.runs.en,undefined);assert.equal(applyRunStyle(block,'zh',[0,99],{color:'text'}),false);assert.match(richText(block,'zh'),/var\(--red\)/);});
test('selection bold toggles on and off without affecting adjacent text',()=>{const b={text:{zh:'一二三四',en:'ABCD'},typography:{bold:false}};toggleRangeBold(b,'zh',[1,3]);assert.equal(b.runs.zh.at(-1).style.bold,true);assert.match(richText(b,'zh'),/font-weight:800/);toggleRangeBold(b,'zh',[1,3]);assert.equal(b.runs.zh.at(-1).style.bold,false);assert.equal(b.runs.en,undefined);});
test('crop and caption visibility persist and invalid positions are rejected',()=>{const d=migrate(structuredClone(source));setupV3(d);const b=d.items[0].blocks.find(b=>b.type==='image');b.crop={mode:'custom',width:3,height:2,x:20,y:80};b.showCaption=false;assert.match(cropStyle(b),/aspect-ratio:3 \/ 2/);assert.match(cropStyle(b),/object-position:20% 80%/);assert.doesNotMatch(imageMarkup(b,'en',s=>s),/figcaption/);assert.doesNotThrow(()=>validate(JSON.parse(JSON.stringify(d))));b.crop.x=101;assert.throws(()=>validate(d));});
test('bilingual tags create, reuse, delete globally and stay deleted after migration',()=>{const d=migrate(structuredClone(source)),i=d.items[0];assert.throws(()=>addBilingualTag(d,i,'中文',''));const key=addBilingualTag(d,i,'关卡设计','Level design');assert.equal(d.tagLabels[key].en,'Level design');assert.equal(addBilingualTag(d,i,'关卡设计','Level design'),key);d.items[1].tags.push(key);deleteTag(d,key);migrate(d);assert.equal(d.tagLabels[key],undefined);assert.ok(d.items.every(i=>!i.tags.includes(key)));deleteTag(d,'Programming');migrate(d);assert.equal(d.tagLabels.Programming,undefined);});
test('Home and About content persist with bilingual text and safe contact rendering',()=>{const d=migrate(structuredClone(source));ensureSiteContent(d);d.site.about.title={zh:'我的介绍',en:'My biography'};d.site.about.sections.push({title:{zh:'项目经历',en:'Selected work'},body:{zh:'设计实践',en:'Design practice'}});d.site.about.contacts.push({title:{zh:'频道',en:'Channel'},url:'https://example.com/channel'});d.site.home.aboutText.zh='首页简介';assert.doesNotThrow(()=>validate(JSON.parse(JSON.stringify(d))));assert.match(renderAboutContent(d,'zh'),/项目经历/);assert.match(renderAboutContent(d,'en'),/My biography/);assert.equal(safeContact('javascript:alert(1)'),false);assert.equal(safeContact('mailto:hello@example.com'),true);d.site.about.contacts[0].url='javascript:alert(1)';assert.doesNotMatch(renderAboutContent(d,'en'),/javascript:/);});
test('About selected work links only published entries',()=>{const d=migrate(structuredClone(source));ensureSiteContent(d);d.site.about.featuredIds=[d.items[0].id,d.items[1].id];d.items[1].status='draft';assert.match(renderAboutContent(d,'en'),/class="about-selected-work"/);assert.match(renderAboutContent(d,'en'),/#\/work\/between-worlds/);assert.doesNotMatch(renderAboutContent(d,'en'),/#\/work\/motion-study/);assert.doesNotThrow(()=>validate(d));});

import {renderGallery} from '../home-gallery.js';
test('gallery includes published work only and escapes bilingual card content',()=>{const data=structuredClone(source);data.items[0].title.en='<script>unsafe</script>';const draft=structuredClone(data.items[0]);draft.id='draft-gallery';draft.status='draft';draft.title.en='Private gallery draft';data.items.push(draft);const html=renderGallery(data,'en');assert.ok(html.includes('&lt;script&gt;unsafe&lt;/script&gt;'));assert.ok(!html.includes('Private gallery draft'));assert.ok(!html.includes('<script>'));assert.equal((html.match(/class="gallery-group"/g)||[]).length,2);assert.equal(renderGallery({items:[]},'zh'),'');});
test('site wordmark defaults, survives export, and rejects invalid imports',()=>{const data=structuredClone(source);ensureSiteContent(data);assert.equal(data.site.brand,'H3NRY STUDIO');data.site.brand='MY STUDIO';assert.equal(validate(JSON.parse(JSON.stringify(data))).site.brand,'MY STUDIO');data.site.brand={html:'bad'};assert.throws(()=>validate(data),/wordmark/);});
test('page fonts persist independently by language and reject unregistered fonts',()=>{const data=structuredClone(source);ensureSiteContent(data);data.site.brandFont='serif';data.site.home.portfolioIntro.fonts={zh:'serif',en:'mono'};data.site.about.bio.fonts={en:'system'};const restored=validate(JSON.parse(JSON.stringify(data)));assert.equal(restored.site.home.portfolioIntro.fonts.zh,'serif');assert.equal(restored.site.home.portfolioIntro.fonts.en,'mono');assert.equal(restored.site.brandFont,'serif');data.site.about.bio.fonts.en='bad-font; color:red';assert.throws(()=>validate(data),/site text fonts/);});
import {portraitPosition} from '../site-content.js';
test('Home and About portrait positions persist separately and validate bounds',()=>{const data=structuredClone(source);ensureSiteContent(data);assert.equal(portraitPosition(data.site.home),'50% 50%');data.site.home.portraitPosition={x:25,y:80};data.site.about.portraitPosition={x:90,y:15};data.site.about.portrait='./assets/world.svg';const restored=validate(JSON.parse(JSON.stringify(data)));assert.equal(portraitPosition(restored.site.home),'25% 80%');assert.equal(portraitPosition(restored.site.about),'90% 15%');assert.match(renderAboutContent(restored,'en'),/object-position:90% 15%/);data.site.home.portraitPosition.y=101;assert.throws(()=>validate(data),/portrait position/);});

import {portraitZoom,portraitMarkup} from '../site-content.js';
import {rasterType,fitImage} from '../image-import.js';
test('portrait zoom persists independently and clips inside a stable frame',()=>{const data=structuredClone(source);ensureSiteContent(data);data.site.home.portrait='./assets/world.svg';data.site.home.portraitZoom=175;data.site.about.portrait='./assets/research.svg';data.site.about.portraitZoom=225;data.site.about.portraitPosition={x:70,y:20};const restored=validate(JSON.parse(JSON.stringify(data)));assert.equal(portraitZoom(restored.site.home),175);assert.equal(portraitZoom(restored.site.about),225);assert.match(portraitMarkup(restored.site.about,'en'),/--portrait-scale:2.25/);assert.match(portraitMarkup(restored.site.about,'en'),/profile-frame/);assert.equal(portraitZoom({}),100);data.site.home.portraitZoom=99;assert.throws(()=>validate(data),/portrait zoom/);});
test('raster import checks file signatures and resizing never upscales',()=>{assert.equal(rasterType(Uint8Array.from([255,216,255,0])),'image/jpeg');assert.equal(rasterType(Uint8Array.from([137,80,78,71,13,10,26,10])),'image/png');assert.equal(rasterType(new TextEncoder().encode('GIF89a0000000000')),'image/gif');assert.equal(rasterType(new TextEncoder().encode('RIFF0000WEBP0000')),'image/webp');assert.equal(rasterType(new TextEncoder().encode('<svg onload=bad>')),'');assert.equal(rasterType(new TextEncoder().encode('0000ftypheic0000')),'');assert.deepEqual(fitImage(6000,4000),{width:2000,height:1333});assert.deepEqual(fitImage(500,750),{width:500,height:750});assert.throws(()=>fitImage(0,400),/decode/);});
