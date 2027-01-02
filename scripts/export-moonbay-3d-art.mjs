import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const out = path.resolve(process.env.MOONBAY_ART_OUTPUT || 'artifacts/moonbay-3d');
const planOnly=process.argv.includes('--plan-only');
const artFilter=process.env.MOONBAY_ART_FILTER && new RegExp(process.env.MOONBAY_ART_FILTER);
const artDir=path.join(out,'objects'), surfDir=path.join(out,'surfaces');
await Promise.all([mkdir(artDir,{recursive:true}),mkdir(surfDir,{recursive:true})]);
const portProbe=createServer().listen(0,'127.0.0.1');
await once(portProbe,'listening');
const {port}=portProbe.address();
await new Promise(resolve=>portProbe.close(resolve));
const vite=spawn(process.execPath,[path.resolve('pet-app/node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port',String(port),'--strictPort'],
  {cwd:'pet-app',windowsHide:true,stdio:'inherit'});
const endpoint=`http://127.0.0.1:${port}/pet/art-source/moonbay-3d/reference-preview.html`;
let browser;
const names=['grass','soil','sand','stone','wood','rock'];
const thumbs=[];
const previousManifest=planOnly || artFilter ? await readFile(path.join(out,'manifest.json'),'utf8').catch(error=>{
  if(error.code==='ENOENT'&&!planOnly)return '{}';
  throw error;
}) : '{}';
const exportReport=JSON.parse(previousManifest).objects ?? {};
try {
  for(let i=0;i<80;i++){
    if(await fetch(endpoint).then(r=>r.ok,()=>false))break;
    if(vite.exitCode!==null||i===79)throw Error('Art preview did not start');
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:800,height:800}});
  page.on('pageerror',e=>console.error(e));
  await page.goto(endpoint);await page.waitForFunction(()=>window.coastArt);
  const data=await page.evaluate(()=>({assets:window.coastArt.assets,mapper:window.coastArt.cartography,metrics:window.coastArt.measure()}));
  for(const [id,asset] of planOnly?[]:Object.entries(data.assets)){
    if(artFilter && !artFilter.test(id))continue;
    const buf=Buffer.from(await page.evaluate(name=>window.coastArt.render(name),id),'base64');
    const image=sharp(buf), meta=await image.metadata();
    assert.equal(meta.width,2048,id);assert.equal(meta.height,2048,id);assert.equal(meta.hasAlpha,true,id);
    const stats=await image.stats();
    assert.ok(stats.channels[3].min===0 && stats.channels[3].max===255,id+' has no transparent background or solid silhouette');
    const {info:trim}=await image.clone().trim({background:'#00000000',threshold:2}).toBuffer({resolveWithObject:true});
    assert.ok(trim.width>100 && trim.height>100 && trim.width<2048 && trim.height<2048,id+' is clipped or empty');
    await writeFile(path.join(artDir,id+'.png'),buf);
    const thumb=await image.clone().resize(208,208).png().toBuffer();
    thumbs.push({id,label:asset.label,thumb});
    const [w,d,h]=asset.size;
    const collision=id==='fountain' ? {shape:'ring',radius:4.38,height:.8}
      : asset.collision==='trunk' ? {shape:'box',size:[.52,.52,h*.77]}
      : asset.collision==='box' ? {shape:'box',size:[w*.78,d*.78,h*.83]}
      : ['west-bridge','east-bridge','dock-deck','west-rail','east-rail','dock-rope','summit-steps'].includes(id)
        ? {shape:'island-height-profile'} : {shape:'decoration'};
    exportReport[id]={dimensions:asset.size,image:`objects/${id}.png`,collision,imageWidth:2048,imageHeight:2048,
      contentWidth:trim.width,contentHeight:trim.height,filename:id+'.glb'};
    console.log('RGBA 2048',id,buf.length);
  }
  for(const name of planOnly||artFilter?[]:names) {
    const bytes=await page.evaluate(value=>window.coastArt.tile(value),name);
    await writeFile(path.join(surfDir,name+'.png'),Buffer.from(bytes,'base64'));
  }
  const json={units:'metres',axes:{east:'+X',up:'+Y',north:'-Z',modelFront:'+Z'},
    pivot:'center of the footprint at ground level',dimensions:'width / depth / height',measurements:data.metrics,objects:exportReport};
  await writeFile(path.join(out,'manifest.json'),JSON.stringify(json,null,2)+'\n');
  const {WIDTH:w,DEPTH:h,CHUNK:chunk,COASTS:coasts,DISTRICTS:districts,trails}=data.mapper;
  const lines=trails.map(({a,b,surface,deck,width})=>`<line x1="${a.at[0]}" y1="${a.at[1]}" x2="${b.at[0]}" y2="${b.at[1]}" stroke="${deck?'#ffe494':surface==='stone'?'#dfac73':'#eaca92'}" stroke-width="${width}" stroke-linecap="round"/>`);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1152" viewBox="0 0 ${w} ${h}">
    <defs><pattern id="grid" width="${chunk}" height="${chunk}" patternUnits="userSpaceOnUse"><path d="M ${chunk} 0 L 0 0 0 ${chunk}" stroke="#f6f9ec" stroke-width=".22" opacity=".52" fill="none"/></pattern></defs>
    <rect width="${w}" height="${h}" fill="#287d94"/>
    ${coasts.map(c=>`<polygon points="${c.map(p=>p.join(',')).join(' ')}" fill="#6a9960" stroke="#e6bd7e" stroke-width="2" />`).join('')}
    <rect width="${w}" height="${h}" fill="url(#grid)"/>
    ${lines.join('')}
    ${districts.map(d=>`<circle cx="${d.at[0]}" cy="${d.at[1]}" r="1.15" fill="${d.tint}" stroke="#314d3d" stroke-width=".4"/><text x="${d.at[0]}" y="${d.at[1]+5}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="2.55" paint-order="stroke" stroke="#304d3e" stroke-width=".55" fill="white">${d.en}</text>`).join('')}
    <path d="M226 171v11h-16M223.5 175l2.5-4 2.5 4" fill="none" stroke="#fff4d8" stroke-width=".65"/>
    <text x="226" y="169" text-anchor="middle" font-size="3" fill="#fff4d8">N</text>
    <text x="218" y="187" text-anchor="middle" font-size="2.75" fill="#fff4d8">16 m</text>
    </svg>`;
  await writeFile(path.join(out,'map-plan.svg'),svg);
  await sharp(Buffer.from(svg)).png().toFile(path.join(out,'map-plan.png'));
  await writeFile(path.join(out,'model-list.csv'),'\uFEFFID,物件,寬（米）,深（米）,高（米）,碰撞,GLB,去背圖\n'+
    Object.entries(data.assets).map(([id,a])=>[id,a.label,...a.size,exportReport[id]?.collision.shape??a.collision??'',
      id+'.glb',`objects/${id}.png`].join(',')).join('\n')+'\n','utf8');
  for(let start=0;!artFilter&&start<thumbs.length;start+=24){
    const batch=thumbs.slice(start,start+24);
    const overlays=batch.flatMap((t,i)=>{
      const x=i%6*220,y=Math.floor(i/6)*234;
      return [{input:t.thumb,left:x+6,top:y+1},{input:Buffer.from(`<svg width="220" height="20"><text x="110" y="15" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#354641">${t.id}</text></svg>`),left:x,top:y+209}];
    });
    await sharp({create:{width:1320,height:Math.ceil(batch.length/6)*234,channels:3,background:'#fcf1df'}})
      .composite(overlays).webp({quality:89}).toFile(path.join(out,`object-sheet-${1+start/24}.webp`));
  }
  console.log(JSON.stringify(data.metrics));
} finally {
  await browser?.close();
  if(vite.exitCode===null){const closed=once(vite,'exit');vite.kill();await closed;}
}
