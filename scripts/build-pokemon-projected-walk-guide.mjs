import fs from 'node:fs/promises';
import sharp from 'sharp';

// A true sagittal walk projected onto the game's ground plane. Guides only.
// Keeping world sole height zero does NOT keep a planted sole at one screen Y:
// its relative Z moves back while the body advances. Fixed 3D bone lengths.
const direction=process.argv[2] || 'down';
if(!['down','up'].includes(direction))throw Error('Front/back guide only');
const runtimeScale=140/256;
const theta=Math.atan(48/(204/1.7*runtimeScale)),unit=204/(1.7*Math.cos(theta)),stride=1.4;
const viewSign=direction==='down'?1:-1;
const horizontalUnit=58/runtimeScale;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const project=({x,y,z})=>({x:160+x*horizontalUnit*viewSign,y:255-y*unit*Math.cos(theta)+z*unit*Math.sin(theta)*viewSign});
const polygon=(points,fill)=>`<polygon points="${points.map(p=>{const s=project(p);return `${s.x.toFixed(2)},${s.y.toFixed(2)}`;}).join(' ')}" fill="${fill}"/>`;
const stroke=(a,b,color,width)=>{a=project(a);b=project(b);return `<path d="M${a.x} ${a.y}L${b.x} ${b.y}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;};
const joint=(hip,ankle,l1=.45,l2=.45)=>{
  const dy=ankle.y-hip.y,dz=ankle.z-hip.z,d=Math.hypot(dy,dz);
  if(d>l1+l2+1e-9||d<Math.abs(l1-l2))throw Error('Unreachable guide limb');
  const along=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-along*along));
  // Both knees flex anatomically forward (+Z), never sideways through the body.
  return {x:hip.x,y:hip.y+dy/d*along+dz/d*h,z:hip.z+dz/d*along-dy/d*h};
};
const footPose=(x,baseZ,p)=>{
  const stance=p<.5,q=(p-.5)*2;
  const angle=stance ? p<.125 ? .12*(1-p/.125) : -.28*clamp((p-.25)/.25,0,1)
    : -.28+.4*(q*q*(3-2*q));
  const pivotZ=angle>0?-.12:angle<0?.17:0;
  const lift=stance?0:.065*Math.sin(q*Math.PI);
  // Rotate the complete rigid boot about its grounded heel/toe, then derive
  // the ankle for IK. Every sole point remains at/above the contact plane.
  const at=(dx,dy,dz)=>({x:x+dx,
    y:lift+dy*Math.cos(angle)+(dz-pivotZ)*Math.sin(angle),
    z:baseZ+pivotZ+(dz-pivotZ)*Math.cos(angle)-dy*Math.sin(angle)});
  return {stance,angle,pivotZ,lift,baseZ,at,ankle:at(0,.07,0),
    heel:at(0,0,-.12),toe:at(0,0,.17),contact:at(0,0,pivotZ)};
};
const boot=(pose,color)=>{
  const {at}=pose;
  let s='';
  s+=polygon([at(-.07,.12,-.12),at(.07,.12,-.12),at(.07,.10,.16),at(-.07,.10,.16)],color);
  s+=polygon([at(-.07,0,.17),at(.07,0,.17),at(.07,.10,.16),at(-.07,.10,.16)],color);
  s+=polygon([at(.07,0,-.12),at(.07,0,.17),at(.07,.10,.16),at(.07,.12,-.12)],'#273b49');
  return s;
};
const frames=[],groups=[];
for(let frame=0;frame<8;frame++) {
  const t=frame/8;
  // Loaded leg is close to extension at midstance, with a modest rise and
  // late heel-off flexion. v3's .85 hip put the support knee in a55° crouch.
  const hipY=.91+.052*Math.sin((t%.5)*Math.PI*2);
  const legs=[];
  for(const [side,offset,x,color]of [['R',0,-.105,'#274c61'],['L',.5,.105,'#87aab7']]) {
    const p=(t+offset)%1,stance=p<.5,q=(p-.5)*2;
    const z=stance?stride/4-stride*p:-stride/4+stride/2*(.5-.5*Math.cos(q*Math.PI));
    const foot=footPose(x,z,p),hip={x,y:hipY,z:0},ankle=foot.ankle;
    legs.push({side,p,stance,color,hip,knee:joint(hip,ankle),ankle,foot,sole:project(foot.contact)});
  }
  const torsoTop=project({x:0,y:hipY+.50,z:0}),torsoBottom=project({x:0,y:hipY,z:0});
  let svg='';
  const order=[...legs].sort((a,b)=>a.ankle.z*viewSign-b.ankle.z*viewSign);
  for(const leg of order) {
    svg+=stroke(leg.hip,leg.knee,leg.color,16)+stroke(leg.knee,leg.ankle,leg.color,14)+boot(leg.foot,leg.color);
    if(leg.stance)svg+=`<circle cx="${leg.sole.x}" cy="${leg.sole.y}" r="3" fill="#e8b748"/><text x="${leg.sole.x+5}" y="${leg.sole.y+4}" font-size="7" fill="#a17e4b">${leg.foot.angle>0?'HEEL':leg.foot.angle<0?'TOE':'FLAT'}</text>`;
  }
  svg+=`<path d="M${torsoTop.x-23} ${torsoTop.y}L${torsoTop.x+23} ${torsoTop.y}L${torsoBottom.x+19} ${torsoBottom.y}L${torsoBottom.x-19} ${torsoBottom.y}Z" fill="#617d8b"/>`;
  const arms=[];
  for(const leg of legs) {
    const shoulder={x:leg.hip.x*2.1,y:hipY+.48,z:0};
    const handZ=-.20*Math.cos((t+(leg.side==='R'?0:.5))*Math.PI*2);
    const reach=Math.sqrt(.28**2+.26**2+2*.28*.26*Math.cos(20*Math.PI/180));
    const hand={x:shoulder.x,y:shoulder.y-Math.sqrt(reach**2-handZ**2),z:handZ};
    const elbow=joint(shoulder,hand,.28,.26);
    svg+=stroke(shoulder,elbow,leg.color,12)+stroke(elbow,hand,leg.color,10);
    arms.push({side:leg.side,shoulder,elbow,hand});
  }
  const head=project({x:0,y:hipY+.73,z:0});
  svg+=`<path d="M160 ${torsoTop.y}V${head.y+15}" stroke="#617d8b" stroke-width="9"/><ellipse cx="${head.x}" cy="${head.y}" rx="20" ry="25" fill="#617d8b"/>`;
  if(direction==='down')svg+=`<circle cx="154" cy="${head.y-1}" r="1.5" fill="#f4d99d"/><circle cx="166" cy="${head.y-1}" r="1.5" fill="#f4d99d"/>`;
  const phase=['R CONTACT','R PLANT','L PASSING / R STANCE','L REACH / R TOE-OFF','L CONTACT','L PLANT','R PASSING / L STANCE','R REACH / L TOE-OFF'][frame];
  svg+=`<text x="160" y="316" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#506773">${frame+1} ${phase}</text>`;
  groups.push(`<g transform="translate(${frame%4*320},${Math.floor(frame/4)*320})">${svg}</g>`);
  frames.push({frame,hipY,arms,legs:legs.map(({side,p,stance,hip,knee,ankle,sole,foot})=>({side,p,stance,hip,knee,ankle,sole,
    foot:{angle:foot.angle,pivotZ:foot.pivotZ,lift:foot.lift,baseZ:foot.baseZ,heel:foot.heel,toe:foot.toe,contact:foot.contact}}))});
}
const root=`pokemon-rpg-app/art-sources/overhaul/walk-${direction}-projected-guide-v5`;
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="640">${groups.join('')}</svg>`;
await fs.writeFile(root+'.svg',svg);await sharp(Buffer.from(svg)).png().toFile(root+'.png');
await fs.writeFile(root+'.json',JSON.stringify({kind:'pose-reference-only-not-runtime-art',direction,strideWorld:stride,runtimeScale,horizontalUnit,unit,theta,projectedGroundPixelsPerWorldUnit:unit*Math.sin(theta),frames},null,2));
console.log(root+'.png — rigid heel/toe pivots, upright support, fixed leg/arm bones; guide only, not accepted art');
