import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const dir=path.resolve('artifacts/pokemon-rpg-art-overhaul/emerald-full-front-v7/independent-gait-review/guide-v4');
await fs.mkdir(dir,{recursive:true});
const source='pokemon-rpg-app/art-sources/overhaul/walk-down-projected-guide-v4';
const data=JSON.parse(await fs.readFile(source+'.json','utf8'));
const image=(await fs.readFile(source+'.png')).toString('base64');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const rows=data.frames.map(f=>{
  const support=f.legs.find(l=>l.stance),advance=f.frame/8*data.strideWorld;
  return {frame:f.frame,hipY:f.hipY,support:support.side,
    supportKneeFlex:180-Math.acos((.45**2+.45**2-distance(support.hip,support.ankle)**2)/(2*.45**2))*180/Math.PI,
    legs:f.legs.map(l=>({side:l.side,stance:l.stance,thigh:distance(l.hip,l.knee),shin:distance(l.knee,l.ankle),
      heelY:l.foot.heel.y,toeY:l.foot.toe.y,heelWorldZ:advance+l.foot.heel.z,toeWorldZ:advance+l.foot.toe.z,ankleZ:l.ankle.z})),
    arms:f.arms.map(a=>({side:a.side,upper:distance(a.shoulder,a.elbow),forearm:distance(a.elbow,a.hand),handZ:a.hand.z}))};
});
const html=`<!doctype html><meta charset="utf-8"><title>Guide v4 independent moving-grid review</title>
<style>html,body{margin:0;background:#d7ded3;color:#17313d;font:14px Arial}canvas{display:block}p{margin:8px}</style>
<canvas width="960" height="600"></canvas><p>GUIDE ONLY — 960×600 CSS / DPR1. Stepped8pose loop at the game's world travel. Not game artwork or gait acceptance.</p>
<script>
const d=${JSON.stringify(data)},img=new Image();img.src='data:image/png;base64,${image}';
const c=document.querySelector('canvas').getContext('2d'),scale=d.runtimeScale*.78,root={x:480,y:370};
window.phaseTrace=[];let start;
function draw(time){if(!img.complete){requestAnimationFrame(draw);return;}start??=time;
const cycle=(time-start)/1000*1.8/d.strideWorld,phase=Math.floor(cycle*8)%8,body=cycle*d.strideWorld;
const f=d.frames[phase];c.fillStyle='#d7ded3';c.fillRect(0,0,960,600);
c.strokeStyle='#b6c0b1';c.lineWidth=1;
for(let x=-10;x<=10;x++){c.beginPath();c.moveTo(root.x+x*58*.78,0);c.lineTo(root.x+x*58*.78,600);c.stroke();}
for(let z=Math.floor(body)-14;z<Math.floor(body)+14;z++){const y=root.y+(z-body)*48*.78;c.beginPath();c.moveTo(0,y);c.lineTo(960,y);c.stroke();c.fillStyle='#6b7a66';c.fillText('worldZ '+z,8,y-3);}
// Same source figure scale as the guide's authored projection contract.
c.drawImage(img,phase%4*320,Math.floor(phase/4)*320,320,320,root.x-160*scale,root.y-255*scale,320*scale,320*scale);
// Show persistent heel/toe world coordinates separately: contact identity
// changes during the roll, so the one gold pivot marker must not be mistaken
// for a single tracked point through all4support poses.
const advanced=Math.floor(cycle)*d.strideWorld;
for(const l of f.legs){for(const [name,p,color]of [['heel',l.foot.heel,'#8c3652'],['toe',l.foot.toe,'#245fa4']]){
const projected={x:160+p.x*d.unit,y:255-p.y*d.unit*Math.cos(d.theta)+p.z*d.unit*Math.sin(d.theta)};
const x=root.x+(projected.x-160)*scale,y=root.y+(projected.y-255)*scale;
c.beginPath();c.arc(x,y,2,0,Math.PI*2);c.strokeStyle=color;c.stroke();
}}
c.fillStyle='#17313d';c.font='14px Arial';c.fillText('GUIDE ONLY / phase '+phase+' / bodyZ '+body.toFixed(3),24,28);
c.fillText('red = heel, blue = toe; actual grounded pivot shown gold in source',24,50);
if(window.phaseTrace.at(-1)?.phase!==phase)window.phaseTrace.push({phase,time:time-start,bodyZ:body});
requestAnimationFrame(draw);
}requestAnimationFrame(draw);
</script>`;
const file=path.join(dir,'moving-grid-native.html');await fs.writeFile(file,html);
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:960,height:650},deviceScaleFactor:1,recordVideo:{dir,size:{width:960,height:650}}});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
try {
  await page.goto(pathToFileURL(file).href);await page.waitForTimeout(100);
  for(let i=0;i<8;i++) {
    await page.waitForFunction(phase=>window.phaseTrace?.at(-1)?.phase===phase,i);
    await page.screenshot({path:path.join(dir,`phase-${i}-native.png`)});
  }
  await page.waitForTimeout(1800);
  const trace=await page.evaluate(()=>window.phaseTrace);
  await fs.writeFile(path.join(dir,'numeric-audit.json'),JSON.stringify({rows,errors,trace,guideOnly:true,
    limitations:['Grid motion is continuous while the pose changes in8steps; inspect stance positions at exact phase boundaries for quantitative contact.','Guide projection is calibrated inZ to48runtime pixels/world but its X maps to81.31px/world, unlike the game58px/world; width is an art/scale calibration limit.','The guide runtimeScale is not automatically the generated art normalization scale.']},null,2));
  const cells=[];
  for(let i=0;i<8;i++)cells.push({input:await sharp(path.join(dir,`phase-${i}-native.png`)).extract({left:400,top:240,width:160,height:150}).png().toBuffer(),left:i%4*160,top:Math.floor(i/4)*150});
  await sharp({create:{width:640,height:300,channels:3,background:'#d7ded3'}}).composite(cells).png().toFile(path.join(dir,'moving-grid-native-contact.png'));
  console.log(JSON.stringify({rows,errors,output:dir}));
} finally {const video=page.video();await context.close();if(video)await fs.writeFile(path.join(dir,'video-path.txt'),await video.path());await browser.close();}
