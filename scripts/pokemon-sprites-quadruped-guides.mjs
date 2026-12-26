import fs from 'node:fs/promises';
import sharp from 'sharp';
const root='pokemon-rpg-app/art-sources/overhaul/lovart/';
const foot=(phase,offset,baseX,baseY)=>{const t=(phase-offset+8)%8;return [baseX+(t===0?0:t===1?52:35-(t-2)*17.4),baseY-(t===0?26:0)];};
const plan=[];
for(const direction of ['right','down','up']){
 const parts=[],poses=[];
 for(let i=0;i<8;i++){
  const front=direction==='down',side=direction==='right';
  const legs=[
   {name:'left-hind',color:'#d94b9d',offset:0,hx:side?225:front?292:250,hy:side?510:front?440:495,baseX:side?225:front?292:250,baseY:side?680:front?615:680},
   {name:'left-fore',color:'#edb531',offset:2,hx:side?455:front?250:292,hy:side?500:front?495:440,baseX:side?455:front?250:292,baseY:side?680:front?680:615},
   {name:'right-hind',color:'#00b4cf',offset:4,hx:side?245:front?396:438,hy:side?510:front?440:495,baseX:side?245:front?396:438,baseY:side?680:front?615:680},
   {name:'right-fore',color:'#5aad64',offset:6,hx:side?475:front?438:396,hy:side?500:front?495:440,baseX:side?475:front?438:396,baseY:side?680:front?680:615},
  ];
  const legSvg=l=>{let [x,y]=foot(i,l.offset,l.baseX,l.baseY);if(!side)x=l.baseX+(x-l.baseX)*.18;
   l.toe=[x,y];return '<path d="M '+l.hx+' '+l.hy+' Q '+((l.hx+x)/2)+' '+(l.hy+65)+' '+x+' '+(y-14)+'" fill="none" stroke="'+l.color+'" stroke-width="'+(side?52:60)+'" stroke-linecap="round"/><ellipse cx="'+x+'" cy="'+y+'" rx="34" ry="20" fill="'+l.color+'"/>';};
  parts.push('<g transform="translate('+(i%4*688)+' '+(Math.floor(i/4)*768)+')">');
  const backLegs=side?legs.filter(l=>l.name.startsWith('right')):legs.filter(l=>l.name.endsWith(front?'hind':'fore'));
  const frontLegs=legs.filter(l=>!backLegs.includes(l));
  parts.push(...backLegs.map(legSvg));
  parts.push('<ellipse cx="344" cy="'+(side?490:442)+'" rx="'+(side?174:190)+'" ry="'+(side?92:150)+'" fill="#b5b0a8" stroke="#554f49" stroke-width="5"/>');
  parts.push('<circle cx="'+(side?505:344)+'" cy="'+(side?355:front?325:270)+'" r="'+(side?105:120)+'" fill="#d5cfc4" stroke="#554f49" stroke-width="5"/>');
  parts.push(...frontLegs.map(legSvg),'</g>');
  poses.push({phase:i,legs:legs.map(({name,toe,offset})=>({name,toe,state:(i-offset+8)%8===0?'low passing':'stance/contact'}))});
 }
 const svg='<svg width="2752" height="1536" xmlns="http://www.w3.org/2000/svg"><rect width="2752" height="1536" fill="#808080"/>'+parts.join('')+'</svg>';
 await fs.writeFile(root+'quadruped-'+direction+'-pose-guide-v1.svg',svg);
 await sharp(Buffer.from(svg)).resize(1376,768).webp({quality:95}).toFile(root+'quadruped-'+direction+'-pose-guide-v1.webp');
 plan.push({direction,poses,groundLine:700,rearDepthGroundLine:direction==='right'?700:635});
}
await fs.writeFile(root+'quadruped-pose-guides-v1.json',JSON.stringify({scope:'kinematic whole8 references only; never final art',plan},null,2));
console.log('Saved distinct 4-leg support plan for front/back/right, 3-paw support and stance travel');

