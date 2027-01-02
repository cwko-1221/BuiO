import fs from 'node:fs/promises';
import sharp from 'sharp';
// A drawing guide only, never a replacement character sprite. Two-segment IK
// keeps thigh/shin lengths fixed while a planted ankle travels back under hips.
const cells=[];
const direction=process.argv[2] || 'right';
const character=process.argv[3] || 'emerald';
const version=process.argv[4] || 'v1';
if(!['v1','v2'].includes(version))throw new Error('Guide version must be v1 or v2');
const headRy=({emerald:24,azure:29,violet:27,blaze:28})[character];
if(!headRy)throw new Error('Unknown original trainer master');
const headRx=headRy*20/24;
if(!['right','left','down','up'].includes(direction))throw new Error('Direction must be right, left, down or up');
function joint(a,b,l1,l2,forward=true) {
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.min(l1+l2-.001,Math.hypot(dx,dy));
  const along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  const nx=dx/d,ny=dy/d,sign=forward?-1:1;
  return {x:a.x+nx*along-sign*ny*height,y:a.y+ny*along+sign*nx*height};
}
const line=(points,color,width)=>`<polyline points="${points.map(p=>`${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const phases=['RIGHT CONTACT','DOWN ON RIGHT','LEFT PASSING','UP / LEFT REACH','LEFT CONTACT','DOWN ON LEFT','RIGHT PASSING','UP / RIGHT REACH'];
for(let frame=0;frame<8;frame++) {
  const t=frame/8;
  const stanceX=32-128*(t%.5);
  const hip={x:160,y:version==='v2'?[181,182,177,174,181,182,177,174][frame]:270-Math.sqrt(94.5**2-stanceX**2)};
  const shoulder={x:162,y:hip.y-54};
  const leg=offset=>{
    const p=(t+offset)%1,stance=p<.5;
    const x=stance?32-128*p:-32+128*(p-.5);
    const lift=stance?0:Math.sin((p-.5)*Math.PI*2)*12;
    const heelRise=version==='v2'&&stance&&p>.3?3:0;
    const ankle={x:hip.x+x,y:270-lift-heelRise};
    return {p,stance,ankle,knee:joint(hip,ankle,48,48),lift};
  };
  const arm=offset=>{
    const hand={x:shoulder.x-19*Math.cos((t+offset)*Math.PI*2),y:shoulder.y+46};
    return {hand,elbow:joint(shoulder,hand,27,26,false)};
  };
  const far=leg(.5),near=leg(0),farArm=arm(.5),nearArm=arm(0);
  const foot=(l,color)=>{
    const heelY=280-l.lift-(l.stance&&l.p>.3?6:0),toeY=280-l.lift-(l.stance&&l.p<.05?5:0);
    return `<path d="M${l.ankle.x-6},${l.ankle.y-2} L${l.ankle.x+5},${l.ankle.y-2} L${l.ankle.x+18},${toeY-5} L${l.ankle.x+20},${toeY} L${l.ankle.x-8},${heelY} Z" fill="${color}"/>`;
  };
  let drawing=`<path d="M25 280H295" stroke="#d4d9dc" stroke-dasharray="3 4"/>`;
  drawing+=line([hip,far.knee,far.ankle],'#9babb4',13)+foot(far,'#9babb4');
  drawing+=line([shoulder,farArm.elbow,farArm.hand],'#9babb4',11);
  drawing+=`<path d="M149 ${shoulder.y-5} Q162 ${shoulder.y-11} 175 ${shoulder.y-3} L173 ${hip.y+5} Q160 ${hip.y+12} 147 ${hip.y+5} Z" fill="#607887"/>`;
  drawing+=line([hip,near.knee,near.ankle],'#273f50',14)+foot(near,'#273f50');
  drawing+=line([shoulder,nearArm.elbow,nearArm.hand],'#273f50',11);
  drawing+=`<path d="M162 ${shoulder.y}L165 ${shoulder.y-23}" stroke="#607887" stroke-width="13"/>`;
  drawing+=`<ellipse cx="168" cy="${hip.y-94}" rx="${headRx}" ry="${headRy}" fill="#607887"/><path d="M${168+headRx-3} ${hip.y-101} L${168+headRx+7} ${hip.y-93} L${168+headRx-2} ${hip.y-88}" fill="#607887"/>`;
  for(const p of [hip,near.knee,near.ankle,shoulder,nearArm.elbow,nearArm.hand])drawing+=`<circle cx="${p.x}" cy="${p.y}" r="2.8" fill="#e1bc71"/>`;
  if(direction==='left')drawing=`<g transform="translate(320 0) scale(-1 1)">${drawing}</g>`;
  if(direction==='down' || direction==='up') {
    const sign=direction==='down'?1:-1;
    // Project the same fixed-length 3D gait toward/away from the camera.
    // The planted foot's local depth moves opposite root travel. Do NOT align
    // every front/back drawing by its lowest pixel: that would erase contact.
    const project=(p,right,spread=9)=>({x:160+(right?-sign:sign)*spread,
      y:p.y+sign*(p.x-160)*.65-8});
    const projectedLeg=(leg,right)=>({hip:project(hip,right),
      knee:project(leg.knee,right,version==='v2'?11+(leg.stance?0:2):9),
      ankle:project(leg.ankle,right,version==='v2'?11:9),motion:leg,right});
    const rightLeg=projectedLeg(near,true),leftLeg=projectedLeg(far,false);
    const frontFoot=(p,color,leg)=>{
      if(version==='v1')return `<path d="M${p.x-5} ${p.y-6} L${p.x+5} ${p.y-6} L${p.x+7} ${p.y+8} Q${p.x} ${p.y+12} ${p.x-7} ${p.y+8} Z" fill="${color}"/>`;
      const heelRaise=leg.stance&&leg.p>.3?5:0,toeRaise=leg.stance&&leg.p<.05?5:0;
      const heelY=p.y+9-heelRaise,toeY=p.y+12-(direction==='down'?toeRaise:heelRaise);
      const tipX=p.x+(p.x<160?-1:1)*2;
      return `<path d="M${p.x-5} ${p.y-10} L${p.x+5} ${p.y-10} L${tipX+8} ${toeY-2} Q${tipX} ${toeY+3} ${tipX-8} ${toeY-2} L${p.x-6} ${heelY} Z" fill="${color}"/>
        <path d="M${tipX-6} ${toeY}Q${tipX} ${toeY+2} ${tipX+6} ${toeY}" fill="none" stroke="#172d39" stroke-width="2"/>
        ${!leg.stance?`<path d="M${p.x-4} ${heelY}h8" stroke="#e7d7aa" stroke-width="2"/>`:''}`;
    };
    const legPieces=[{...rightLeg,color:'#273f50'},{...leftLeg,color:'#9babb4'}].sort((a,b)=>a.ankle.y-b.ankle.y);
    drawing='';
    for(const l of legPieces)drawing+=line([l.hip,l.knee,l.ankle],l.color,version==='v2'?11:13)+frontFoot(l.ankle,l.color,l.motion);
    drawing+=`<path d="M138 ${shoulder.y-12} Q160 ${shoulder.y-19} 182 ${shoulder.y-12} L174 ${hip.y+2} Q160 ${hip.y+10} 146 ${hip.y+2} Z" fill="#607887"/>`;
    for(const [arm,right,color] of [[nearArm,true,'#273f50'],[farArm,false,'#9babb4']]) {
      const a=project(shoulder,right,22),e=project(arm.elbow,right,24),h=project(arm.hand,right,24);
      drawing+=line([a,e,h],color,10);
    }
    const headY=hip.y-102;
    drawing+=`<path d="M160 ${shoulder.y-4}V${headY+18}" stroke="#607887" stroke-width="13"/><ellipse cx="160" cy="${headY}" rx="${headRx}" ry="${headRy}" fill="#607887"/>`;
    if(direction==='down')drawing+=`<path d="M151 ${headY}h2m14 0h2" stroke="#e3c47a" stroke-width="3"/>`;
    else drawing+=`<path d="M143 ${headY-8}Q160 ${headY-15}177 ${headY-8}" fill="none" stroke="#526a79" stroke-width="3"/>`;
  }
  drawing+=`<text x="160" y="308" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#546874">${frame+1} ${phases[frame]}</text>`;
  cells.push(`<g transform="translate(${frame%4*320},${Math.floor(frame/4)*320})">${drawing}</g>`);
}
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="640"><rect width="1280" height="640" fill="#f7f6ef"/>${cells.join('')}</svg>`;
const base=`pokemon-rpg-app/art-sources/overhaul/walk-${direction}-pose-guide${character==='emerald'?'':'-'+character}-${version}`;
await fs.writeFile(`${base}.svg`,svg);await sharp(Buffer.from(svg)).png().toFile(`${base}.png`);
console.log(`${base}.png — guide only, never runtime art`);
