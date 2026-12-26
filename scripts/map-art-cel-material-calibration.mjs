import fs from 'node:fs/promises';
import { chromium } from 'playwright';
import { CEL_FOREST_PROP_SPECS } from '../pokemon-rpg-app/src/data/worldCelArt.mjs';
const dir='artifacts/pokemon-rpg-art-overhaul/cel-forest-material-v2-calibration';await fs.mkdir(dir,{recursive:true});
const images={};for(const key of['grass','dirt'])images[key]='data:image/png;base64,'+(await fs.readFile(`pokemon-rpg-app/art-sources/overhaul/cel-forest-${key}-material-v2.png`)).toString('base64');
const browser=await chromium.launch({headless:true});const records=[];
try{for(const dpr of[1,2]){
  const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:dpr}),errors=[],posts=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/api/pokemon-rpg/save'))posts.push(r.url());});
  await page.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=cel-forest-v1&pokemon-trial=pikachu-v2',{waitUntil:'networkidle'});await page.getByTestId('continue-game-btn').click();await page.getByTestId('overworld-hud').waitFor();
  await page.evaluate(()=>{const g=window.__POKEMON_RPG__;g.save.trainer.avatarId='emerald';g.save.party[0].speciesId='pikachu';g.syncRendererWithSave(true);g.renderUI(true);});await page.waitForTimeout(650);
  const result=await page.evaluate(async({images,specs,dpr})=>{
    const g=window.__POKEMON_RPG__,r=g.renderer,cvs=document.createElement('canvas');cvs.width=960*dpr;cvs.height=600*dpr;cvs.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';g.canvasMount.append(cvs);const c=cvs.getContext('2d');c.scale(dpr,dpr);
    const imgs={};for(const[key,src]of Object.entries(images)){const im=new Image();im.src=src;await im.decode();imgs[key]=im;}
    const pat=key=>{const p=c.createPattern(imgs[key],'repeat');p.setTransform(new DOMMatrix().scale(512/imgs[key].naturalWidth));return p;};
    c.fillStyle=pat('grass');c.fillRect(0,0,960,600);
    c.beginPath();c.moveTo(350,600);c.bezierCurveTo(390,480,350,390,420,330);c.bezierCurveTo(490,260,610,240,750,190);c.lineTo(840,280);c.bezierCurveTo(650,330,560,360,510,420);c.bezierCurveTo(470,475,510,530,510,600);c.closePath();c.fillStyle=pat('dirt');c.fill();
    const z=r.zoom,drawProp=(kind,x,y)=>{const s=specs[kind],e=r.getImg(s.src);if(!e?.ready)throw new Error(`Prop not ready ${kind}`);c.drawImage(e.img,x-s.w*z*s.anchorX,y-s.h*z*s.anchorY,s.w*z,s.h*z);};
    drawProp('cel_oak_a',165,415);drawProp('cel_oak_b',855,510);drawProp('cel_sign',555,335);drawProp('short_grass',310,440);drawProp('tiny_flower',305,475);drawProp('cel_stones',635,390);
    const t=r._getTrainerOverworldSprite('emerald','down',false),h=t.drawHeight||115;c.save();c.translate(440,465);c.scale(z,z);c.drawImage(t.img,t.sx,t.sy,t.sw,t.sh,-h/2,-h*.92,h,h);c.restore();
    c.save();c.translate(350,470);c.scale(z,z);r._drawFollowerPokemon(c,g.save.party[0],{x:0,z:0,facing:'down'},false,0,0);c.restore();
    const label=document.createElement('aside');label.textContent='NATIVE MATERIAL CALIBRATION · 材質＋現有角色／非可玩／未驗收';label.style.cssText='position:fixed;z-index:300;bottom:6px;left:50%;transform:translateX(-50%);background:#f3e5bd;color:#2d493c;padding:5px 9px;font:600 11px sans-serif;white-space:nowrap';document.body.append(label);
    return{kind:'material-calibration-not-gameplay',zoom:z,dpr,materials:Object.fromEntries(Object.entries(imgs).map(([k,i])=>[k,{source:[i.naturalWidth,i.naturalHeight],logicalPeriodWidth:512,maxDeviceUpscale:512*2.16/i.naturalWidth}])),trainerFrameHeight:h*z};
  },{images,specs:CEL_FOREST_PROP_SPECS,dpr});
  const file=`native-materials-960-dpr${dpr}.png`;await page.screenshot({path:`${dir}/${file}`});records.push({...result,file,errors,savePosts:posts,visualAcceptance:false});await page.close();
}await fs.writeFile(`${dir}/manifest.json`,JSON.stringify(records,null,2));console.log(JSON.stringify(records));}finally{await browser.close();}
