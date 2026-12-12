export const categories=['projects','experiments','research'];
export function validURL(value){return typeof value==='string' && (/^https?:\/\//i.test(value)||/^\.\/assets\/[\w./-]+$/.test(value)||/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(value));}
export function validate(data){
 if(!data||data.version!==1||!Array.isArray(data.items)||data.items.length>200)throw Error('Invalid portfolio format');
 if(data.fonts&&(!Array.isArray(data.fonts)||data.fonts.some(f=>!/^font-\d+$/.test(f.id)||typeof f.name!=='string'||!(/^data:application\/octet-stream;base64,[A-Za-z0-9+/=]+$/.test(f.src)||/^\.\/assets\/generated\/[a-f0-9]+\.(woff2?|ttf|otf)$/.test(f.src))||f.src.length>7500000)))throw Error('Invalid uploaded font');
 const fontNames=['sans','smiley','serif','mono','system',...(data.fonts||[]).map(f=>f.id)];
 if(data.site?.about?.featuredIds&&(!Array.isArray(data.site.about.featuredIds)||!data.site.about.featuredIds.every(id=>typeof id==='string')))throw Error('Invalid About featured work');
 if(data.site?.brand!==undefined&&(typeof data.site.brand!=='string'||data.site.brand.length>80))throw Error('Invalid site wordmark');
 if(data.site){for(const page of [data.site.home,data.site.about]){if(page?.portraitZoom!==undefined&&(!Number.isFinite(page.portraitZoom)||page.portraitZoom<100||page.portraitZoom>300))throw Error('Invalid portrait zoom');const p=page?.portraitPosition;if(p!==undefined&&(!p||!['x','y'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=100)))throw Error('Invalid portrait position');}const validFont=id=>id===''||fontNames.includes(id);if(data.site.brandFont!==undefined&&!validFont(data.site.brandFont))throw Error('Invalid site font');const checkFonts=value=>{if(!value||typeof value!=='object')return;if(value.fonts&&(!Object.keys(value.fonts).every(k=>['zh','en'].includes(k))||!Object.values(value.fonts).every(validFont)))throw Error('Invalid site text fonts');for(const [key,child] of Object.entries(value))if(key!=='fonts')checkFonts(child)};checkFonts(data.site);const bilingual=v=>v&&typeof v.zh==='string'&&typeof v.en==='string';const {about,home}=data.site;if(about){if(!['title','lead','bio'].every(k=>bilingual(about[k]))||typeof about.portrait!=='string'||(about.portrait&&!validURL(about.portrait))||!Array.isArray(about.sections)||about.sections.length>50||!about.sections.every(s=>bilingual(s.title)&&bilingual(s.body))||!Array.isArray(about.contacts)||about.contacts.length>50||!about.contacts.every(c=>bilingual(c.title)&&typeof c.url==='string'))throw Error('Invalid About content');}if(home){if(home.portfolioIntro!==undefined&&!bilingual(home.portfolioIntro))throw Error('Invalid portfolio introduction');if(!['updatesTitle','updatesDescription','aboutTitle','aboutText','aboutButton'].every(k=>bilingual(home[k]))||typeof home.portrait!=='string'||(home.portrait&&!validURL(home.portrait))||typeof home.showUpdates!=='boolean'||typeof home.showAbout!=='boolean')throw Error('Invalid Home content');}}
 for(const item of data.items)for(const block of item.blocks||[]){if(block.showCaption!==undefined&&typeof block.showCaption!=='boolean')throw Error('Invalid caption visibility');if(block.crop){const c=block.crop;if(!['original','custom','1:1','4:3','16:9','3:4','9:16'].includes(c.mode)||!['width','height'].every(k=>Number.isFinite(c[k])&&c[k]>=.1&&c[k]<=100)||!['x','y'].every(k=>Number.isFinite(c[k])&&c[k]>=0&&c[k]<=100))throw Error('Invalid image crop');}}
 const checkStyle=s=>{if(!s||typeof s!=='object')throw Error('Invalid text style');if(s.font&&!fontNames.includes(s.font))throw Error('Invalid font');if(s.size!==undefined&&(!Number.isFinite(s.size)||s.size<10||s.size>120))throw Error('Invalid font size');if(s.color&&!['text','muted','primary','secondary'].includes(s.color)&&!/^#[0-9a-f]{6}$/i.test(s.color))throw Error('Invalid color');};
 const limit=data.showcase?.autoLimit;
 if(limit!==undefined&&(!Number.isSafeInteger(limit)||limit<1))throw Error('Invalid automatic display limit');
 if(data.showcase&&(!['recent','custom'].includes(data.showcase.mode)||!Array.isArray(data.showcase.ids)||!data.showcase.ids.every(id=>typeof id==='string')||!Number.isFinite(data.showcase.seconds)||data.showcase.seconds<2||data.showcase.seconds>30))throw Error('Invalid showcase settings');
 for(const i of data.items){if(i.headingFont&&!fontNames.includes(i.headingFont))throw Error('Invalid heading font');for(const [id,l] of Object.entries(i.layouts||{})){if(l.name!==undefined&&typeof l.name!=='string')throw Error('Invalid container name');if(l.rows!==undefined&&(!Number.isInteger(l.rows)||l.rows<1||l.rows>999))throw Error('Invalid grid rows');if(!/^[a-zA-Z0-9-]+$/.test(id)||!['grid','stack'].includes(l.type)||!Number.isInteger(l.columns)||l.columns<1||l.columns>12||!['row','column'].includes(l.direction)||!['start','center','end','stretch'].includes(l.align)||!['gapX','gapY','padding'].every(k=>Number.isFinite(l[k])&&l[k]>=0&&l[k]<=200))throw Error('Invalid container');}for(const b of i.blocks||[]){if(b.container&&!i.layouts?.[b.container])throw Error('Unknown parent container');if(b.type==='link'&&!(typeof b.href==='string'&&/^https?:\/\//i.test(b.href)))throw Error('Invalid link');if(b.type==='table'){for(const lang of ['zh','en']){const cells=b.cells?.[lang];if(!Array.isArray(cells)||!cells.length||cells.length>100||!cells.every(r=>Array.isArray(r)&&r.length===cells[0].length&&r.length>0&&r.length<=20&&r.every(v=>typeof v==='string')))throw Error('Invalid table');}}}}
 if(data.tagLabels)for(const label of Object.values(data.tagLabels))if(!label||typeof label.zh!=='string'||typeof label.en!=='string')throw Error('Invalid tag translation');
 if(data.appearance)for(const a of Object.values(data.appearance)){if(!a||typeof a!=='object')throw Error('Invalid appearance');for(const key of ['background','primary','secondary'])if(a[key]&&!/^#[0-9a-f]{6}$/i.test(a[key]))throw Error('Invalid theme color');if(a.image&&!validURL(a.image))throw Error('Invalid background');if(a.fill&&!['cover','contain','tile','stretch'].includes(a.fill))throw Error('Invalid fill');}
 for(const i of data.items){if(i.headingWeight&&!['400','600','800'].includes(String(i.headingWeight)))throw Error('Invalid weight');for(const b of i.blocks||[]){if(b.bleed!==undefined&&typeof b.bleed!=='boolean')throw Error('Invalid bleed');if(b.row!==undefined&&(!Number.isInteger(b.row)||b.row<1||b.row>999))throw Error('Invalid row');if(b.typography)checkStyle(b.typography);if(b.runs)for(const [lang,runs] of Object.entries(b.runs)){if(!['zh','en'].includes(lang)||!Array.isArray(runs))throw Error('Invalid text runs');for(const r of runs){if(!Number.isInteger(r.from)||!Number.isInteger(r.to)||r.from<0||r.to<=r.from||r.to>(b.text?.[lang]?.length||0))throw Error('Invalid selection');checkStyle(r.style)}}}}
 const ids=new Set();
 for(const item of data.items){if(!/^[a-z0-9-]+$/.test(item.id)||ids.has(item.id)||!categories.includes(item.category))throw Error('Invalid or duplicate project ID');ids.add(item.id);
 for(const key of ['title','subtitle'])if(!item[key]||!['zh','en'].every(l=>typeof item[key][l]==='string'))throw Error('Missing bilingual text');
 if(item.coverTextSizes!==undefined){
  const isRecord=value=>value&&typeof value==='object'&&!Array.isArray(value);
  if(!isRecord(item.coverTextSizes))throw Error('Invalid cover text sizes');
  for(const [key,languages] of Object.entries(item.coverTextSizes)){
   if(!['title','subtitle'].includes(key)||!isRecord(languages))throw Error('Invalid cover text field');
   for(const [language,runs] of Object.entries(languages)){
    if(!['zh','en'].includes(language)||!Array.isArray(runs))throw Error('Invalid cover text sizes');
    let end=0;
    for(const run of runs){
     if(!run||!Number.isInteger(run.from)||!Number.isInteger(run.to)||run.from<end||run.to<=run.from||run.to>item[key][language].length||!Number.isFinite(run.size)||run.size<10||run.size>120)throw Error('Invalid cover text size range');
     end=run.to;
    }
   }
  }
 }
 if(!/^\d{4}-\d{2}-\d{2}$/.test(item.updated)||!Array.isArray(item.tags)||!item.tags.every(t=>typeof t==='string')||!Array.isArray(item.blocks)||!['draft','published'].includes(item.status))throw Error('Invalid project metadata');
 const parsed=new Date(item.updated+'T00:00:00Z');if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==item.updated)throw Error('Invalid date');
 if(!validURL(item.cover))throw Error('Invalid cover');
 for(const b of item.blocks){if(!['text','image','video','link','table'].includes(b.type)||!b.text||!['zh','en'].every(l=>typeof b.text[l]==='string')||!Number.isInteger(b.span)||b.span<1||b.span>12||!Number.isInteger(b.start)||b.start<1||b.start+b.span>13||!['left','center','right'].includes(b.align))throw Error('Invalid block');if(['image','video'].includes(b.type)&&!validURL(b.src))throw Error('Invalid media URL');}
 }return data;
}
export const defaultAutoLimit=6;
export function homeUpdates(data){
 return visibleItems(data).slice(0,data.showcase?.autoLimit??defaultAutoLimit);
}
export function visibleItems(data,category,tag){return data.items.filter(i=>i.status==='published'&&(!category||i.category===category)&&(!tag||i.tags.includes(tag))).sort((a,b)=>b.updated.localeCompare(a.updated));}

