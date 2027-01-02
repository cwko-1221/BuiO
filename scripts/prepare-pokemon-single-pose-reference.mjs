import fs from 'node:fs/promises';
import sharp from 'sharp';

const base='pokemon-rpg-app/art-sources/overhaul/';
const phase=Number(process.argv[2]||2);
if(![2,3,6,7].includes(phase))throw Error('Controlled phase2,3,6,7 only');
const svg=await fs.readFile(base+'walk-down-projected-guide-v5.svg','utf8');
const marker=`<g transform="translate(${phase%4*320},${Math.floor(phase/4)*320})">`;
const groupStart=svg.indexOf(marker),groupEnd=svg.indexOf('</g>',groupStart);
if(groupStart<0||groupEnd<0)throw Error('Missing passing guide group');
const inner=svg.slice(groupStart+marker.length,groupEnd);
// One fixed whole-reference transform aligns the new guide's f1 head/sole
// span with the retained v7 f1 source. This transforms reference geometry,
// never existing character limbs or runtime art. Same transform for all phases.
const single=`<svg xmlns="http://www.w3.org/2000/svg" width="444" height="444"><g transform="translate(-22.2,-31) scale(1.52)">${inner}</g></svg>`;
const prefix=`emerald-f${phase}-calibrated-guide-v1`;
await fs.writeFile(base+prefix+'.svg',single);
await sharp(Buffer.from(single)).png().toFile(base+prefix+'.png');
if([3,7].includes(phase)){
  const top=Math.floor(phase/4)*444,height=phase<4?444:443;
  await sharp(base+'emerald-down-guided-v7.png').extract({left:1331,top,width:443,height})
    .extend({left:0,right:1,top:0,bottom:444-height,background:'#00000000'})
    .png().toFile(base+`emerald-f${phase}-v7-identity-reference.png`);
}
await sharp(base+'emerald-down-guided-v7.png')
  .extract({left:444,top:0,width:443,height:444})
  .extend({right:1,left:0,top:0,bottom:0,background:'#00000000'})
  .png().toFile(base+'emerald-f1-v7-identity-reference.png');
const guide=JSON.parse(await fs.readFile(base+'walk-down-projected-guide-v5.json','utf8'));
const support=guide.frames[phase].legs.find(l=>l.stance).foot.toe;
const stanceToe=[-22.2+1.52*(160+support.x*guide.horizontalUnit),
  -31+1.52*(255-support.y*guide.unit*Math.cos(guide.theta)+support.z*guide.unit*Math.sin(guide.theta))];
await fs.writeFile(base+prefix+'.json',JSON.stringify({
  kind:'reference-only-not-runtime-art',source:'walk-down-projected-guide-v5',phase,
  canvas:[444,444],fixedTransform:{scale:1.52,translate:[-22.2,-31]},
  retainedIdentityReference:'emerald-f1-v7-identity-reference.png',
  targetStanceToeApprox:stanceToe,sourceRoot:[220,410],
  note:'The whole-guide transform preserves phase trajectory. Once all poses are redrawn, calibrate one cycle distance from the actual drawn rollback; do not assume guideWorldStride1.4 survives source normalization.'
},null,2));
console.log('Prepared phase'+phase+' passing reference and retained f1 identity reference; no runtime character art warped.');
