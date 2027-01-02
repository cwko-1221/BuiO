import sharp from 'sharp';
import {T,Document,Batch,reset,rnd,range,V,C,TAU,save} from './kit.mjs';

// Brush clusters wrap over curved, overlapping fans. The light travels through
// a whole bough, rather than alternating from light to dark on every leaf.
async function foliageAtlas(pine){
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384">';
  const tone=v=>'rgb('+[v,v,v].join(',')+')';
  const paint=(x,y,a,s,v)=>{
    const path=pine?'M0 0 Q-12 -5 -21 -37 L-6 -23 L-5 -56 L3 -31 L15 -43 Q13 -18 0 0':
      'M0 0 Q-16 -16 -4 -33 L1 -45 Q20 -20 0 0';
    svg+='<path fill="'+tone(v)+'" transform="translate('+x+' '+y+') rotate('+a+') scale('+s+')" d="'+path+'"/>';
  };
  svg+='<path fill="#b6b6b6" d="M0 0H384V285Q325 340 265 300L182 336L109 292L45 322L0 285Z"/>';
  for(let j=0;j<135;j++){
    const x=range(-12,401),y=318-(j/135)*352+range(-12,12);
    const value=Math.floor(range(161,226)+(1-y/355)*24),a=range(114,237);
    for(let k=0;k<10;k++){
      paint(x+range(-17,17),y+range(-14,14),a+range(-58,58),range(.42,1.22),Math.min(255,value+Math.floor(range(-18,17))));
    }
  }
  return sharp(Buffer.from(svg+'</svg>')).png({palette:true,colours:100}).toBuffer();
}
async function barkAtlas(){
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="512"><rect width="256" height="512" fill="#dfdfdf"/>';
  for(let i=0;i<110;i++){
    const x=range(-1,259),y=range(-140,480),len=range(55,230),w=range(.7,6),dx=range(-14,14);
    svg+='<path fill="'+(i%4?'#443934':'#ffffff')+'" fill-opacity="'+range(.09,.36)+'" d="M'+x+' '+y+' q'+dx+' '+len*.43+' 0 '+len+' q'+(-dx-w)+' '+(-len*.47)+' 0 '+(-len)+'"/>';
  }
  return sharp(Buffer.from(svg+'</svg>')).png({palette:true,colours:64}).toBuffer();
}
const species={
 'gold-tree':[5.3,5.3,6.1,0x8c4023,0xe9871d,0xffcd40,0xffee8a],
 'green-tree':[5.1,4.7,5.55,0x164e51,0x328056,0x91c83c,0xd9ed72],
 'pink-tree':[5.4,5,5.55,0x864769,0xe8809f,0xffb4ba,0xffebd9],
 pine:[3.15,3.15,5.75,0x123855,0x17605a,0x42935b,0xa4c570]
};
for(const [index,[id,[w,d,h,...tones]]] of Object.entries(species).entries()){
  reset(791+index*517);
  const wood=new Batch(), leaves=new Batch(),pine=id==='pine',pink=index===2;
  const palette=tones.map(C),doc=new Document(),scene=doc.createScene(id);doc.getRoot().setDefaultScene(scene);
  const up=V(0,1,0);
  const radial=(a,r,y=0)=>V(Math.cos(a)*r,y,Math.sin(a)*r);
  const stem=(pts,sides=7)=>{
    if(sides>5){
      const curve=new T.CatmullRomCurve3(pts.map(p=>V(...p)));
      const radii=pts.map(p=>p[3]);
      pts=curve.getPoints((pts.length-1)*3).map((p,i)=>[...p,T.MathUtils.lerp(radii[Math.floor(i/3)],radii[Math.ceil(i/3)],(i%3)/3)]);
    }
    const path=pts.map(p=>V(...p)),uvOffset=rnd(),ripple=range(0,6);
    let side=V(1,0,.4).normalize(),length=0;
    for(let i=0;i<pts.length;i++){
      const p=path[i],axis=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize();
      side.addScaledVector(axis,-side.dot(axis)).normalize();
      const front=axis.clone().cross(side);
      if(i)length+=p.distanceTo(path[i-1]);
      for(let j=0;j<=sides;j++){
        const a=j/sides*TAU+Math.sin(i*.64)*.065;
        const n=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(front,Math.sin(a));
        const q=p.clone().addScaledVector(n,pts[i][3]*(1+.11*Math.sin(3*a+ripple)+.042*Math.sin(5*a)));
        q.y=Math.max(-.032,q.y);
        const c=C(pink?0x553547:0x563137).lerp(C(pink?0xbb7871:0xc38a60),.5+.32*Math.cos(a+ripple)+.15*Math.sin(a*4));
        if(q.y<1.5)c.lerp(C(0x475840),Math.max(0,.51-q.y*.68));
        const k=wood.vertex(q,n,c,j/sides+uvOffset,length/(pts[0][3]*10));
        if(i&&j)wood.quad(k-sides-2,k-sides-1,k,k-1);
      }
    }
  };
  // A swept arc of leaf clusters. Each sector curls down and out towards its rim.
  function crown(o,r,depth,tall,rotation,light){
    const segs=pine?12:16,offset=range(0,TAU);
    const curve=pine?[[.018,1],[.41,.52],[.84,.02],[1,-.23]]:
      [[.02,1],[.53,.86],[.91,.41],[1,-.13],[.92,-.52]];
    const at=(a,x,y)=>V(Math.cos(a)*r*x,y*tall,Math.sin(a)*depth*x).applyAxisAngle(up,rotation).add(o);
    for(let j=0;j<curve.length;j++){
      const [radius,elev]=curve[j],t=j/(curve.length-1);
      for(let i=0;i<=segs;i++){
        const a=i*TAU/segs;
        const ripple=.13*Math.sin(3*a+offset)+.094*Math.cos(5*a-offset);
        const x=radius*(1+ripple),y=elev+(.16*Math.cos(3*a-offset)+.11*Math.sin(7*a+offset))*t;
        const p=at(a,x,y+.08*Math.cos(4*a+offset)),n=radial(a,.75*t,1.22-t*(pine?1.07:1.54)).applyAxisAngle(up,rotation).normalize();
        const layer=Math.min(2.999,Math.max(0,light+1.76*(1-t)+ripple*1.56-.36));
        const k=Math.floor(layer),c=palette[k].clone().lerp(palette[k+1],layer-k);
        const v=leaves.vertex(p,n,c,i/segs*(pine?3:4),t*.995);
        if(j&&i)leaves.quad(v-segs-2,v-segs-1,v,v-1);
      }
    }
    for(let i=0;i<segs;i++){
      const a=i*TAU/segs+offset,ext=range(.17,.34);
      const bottom=range(-.60,-.31),hi=range(.18,.44);
      for(let j=0;j<3;j++)for(let k=0;k<=3;k++){
        const angle=a+(k/3-.5)*.89, t=j*.5;
        const pos=at(angle,.66+(.15+ext)*t+.061*Math.sin(k*2),hi+(bottom-hi)*t+.13*Math.sin(k*1.6));
        const n=radial(angle,.78,.87-.74*t).applyAxisAngle(up,rotation).normalize();
        const pigment=palette[0].clone().lerp(palette[1],.54+light*.21).lerp(palette[2],Math.min(.92,(1-t)*.56+light*.25));
        const iv=leaves.vertex(pos,n,pigment,k/3,.05+t*.945);
        if(j&&k)leaves.quad(iv-5,iv-4,iv,iv-1);
      }
    }
    // Fold small higher fans upwards through the silhouette.
    if(!pine)for(let i=0;i<12;i++){
      const a=i*2.4+offset,elev=range(.38,.86),radius=.95-elev*.48;
      const tint=palette[1].clone().lerp(palette[2],light*.57);
      for(let j=0;j<3;j++)for(let k=0;k<3;k++){
        const angle=a+(k-1)*.33,t=j*.5;
        const p=at(angle,radius-.24+t*.54,elev-.22+t*.46-.071*(k-1)**2);
        const c=tint.clone().lerp(palette[3],t*.45);
        const v=leaves.vertex(p,radial(angle,.57,.8).applyAxisAngle(up,rotation).normalize(),c,k*.5,.1+t*.895);
        if(j&&k)leaves.quad(v-4,v-3,v,v-1);
      }
    }
    // Open broken fans under each branch, with light between the tips.
    for(let i=0;i<(pine?4:7);i++){
      const a=i*2.4+offset,drop=range(-.71,-.21),lightness=range(.135,.53);
      for(let j=0;j<3;j++)for(let k=0;k<3;k++){
        const t=j*.5,angle=a+(k-1)*.48+Math.sin(i)*t*.23;
        const p=at(angle,.18+(.45+.126*Math.cos(i))*t,.035+drop*t-.088*Math.sin(t*3.14)+.17*Math.cos(angle*7));
        const col=palette[0].clone().lerp(palette[1],lightness+.25*t).lerp(palette[2],light*.069);
        const v=leaves.vertex(p,radial(angle,.64,-.54).normalize(),col,k*.50,.40+.598*t);
        if(j&&k)leaves.quad(v-4,v-3,v,v-1);
      }
    }
  }
  for(let j=0;j<8;j++){
    const a=j*2.4,r=range(.64,1.32)*(pine?.59:1),s=range(.72,1.25)*(pine?.67:1);
    stem([[...radial(a,.07,.62*s),.175*s],[...radial(a+.18,.3*s,.185),.16*s],
      [...radial(a,.64*r,.054),.083*s],[...radial(a+.17,r,-.03),.018]],6);
  }
  if(pine){
    stem([[0,0,0,.245],[.035,.46,.04,.18],[-.04,1.63,.05,.145],[.09,3,0,.117],[-.03,4.4,0,.055],[0,5.61,0,.024]],10);
    for(let i=0;i<21;i++){
      const a=i*2.4,t=i/21,y=1.02+t*4.37+range(-.21,.21),r=(1.28-.85*t)*range(.68,1.16);
      if(i===2||i===7||i===11||i===13)continue;
      const p=radial(a,r*.58,y-.06);
      stem([[0,y+.22,0,.068*(1-.54*t)],[...radial(a,r*.51,y+.04),.037],[...radial(a,r*.91,y-.03),.01]],5);
      crown(p,r*.82,r*.61,.41-.09*t,-a,.42+.94*t);
    }
    crown(V(0,5.27,0),.38,.38,.56,0,1.44);
  }else{
    const trunk=[
      [[0,0,0,.47],[-.07,.41,.03,.33],[-.27,1.21,.02,.275],[-.14,1.95,.16,.211],[.39,2.8,.05,.188],[.54,3.57,-.13,.135],[.24,4.11,-.03,.09],[.44,5.09,-.09,.009]],
      [[0,0,0,.51],[.09,.4,0,.34],[.28,1.06,.13,.293],[.03,1.69,.12,.223],[-.28,2.33,-.05,.183],[-.52,3.04,.1,.138],[-.45,3.95,.23,.108],[-.19,4.78,0,.03]],
      [[0,0,0,.43],[.065,.41,-.035,.308],[.32,1.02,-.14,.236],[.275,1.7,0,.2],[-.16,2.21,.28,.181],[-.62,2.72,.27,.156],[-.57,3.82,.17,.088],[-1,4.93,.35,.035]]
    ][index];
    stem(trunk,12);
    // Attachment knot, branch apex, canopy spread, thickness, relative skylight.
    const boughs=[
      [[2,-2.03,2.59,.46,.86,.62,.72],[3,-1.23,3.5,-1.35,1.17,.83,.69],[3,2.1,2.65,-.6,.98,.56,.72],[4,.13,3.68,1.67,.71,.6,.91],[5,1.42,4.39,.21,.86,.67,.96],[6,-.87,4.38,.94,1.28,.89,1.15],[6,.5,4.19,-1.31,1.24,.91,.86],[7,.36,5.16,-.13,1.51,1.08,1.36]],
      [[2,1.68,2.35,.67,.98,.72,.55],[3,1.52,3.33,-1.29,1.25,.87,.67],[4,-1.56,2.72,-.58,1.1,.69,.7],[5,-.53,3.16,1.63,1.13,.78,.58],[5,-1.4,3.96,.54,1.38,.91,1.08],[6,.92,4.25,.62,1.32,.86,1.15],[6,-.51,4.04,-1.38,1.33,.86,.96],[7,-.28,4.83,.14,1.47,.89,1.38]],
      [[2,1.82,2.16,-.53,1.08,.56,.81],[3,1.51,2.95,.88,1.31,.66,.74],[4,-.61,2.76,-1.71,1.36,.79,.85],[4,.16,3.55,1.51,1.28,.69,1.09],[5,-1.96,3.02,.26,1.22,.68,.87],[5,-1.57,3.84,-.68,1.41,.76,1.02],[6,.69,4.23,-.42,1.63,.78,1.24],[7,-1.04,4.75,.38,1.66,.82,1.27]]
    ][index];
    for(const [joint,x,y,z,r,dy,light] of boughs){
      const o=V(...trunk[joint]),end=V(x,y,z),a=Math.atan2(z-o.z,x-o.x);
      const elbow=o.clone().lerp(end,.39).add(radial(a+1.57,.135,.024));
      const kink=o.clone().lerp(end,.77).add(radial(a-1.57,.08,-.105));
      if(joint<7)stem([[...o,.084],[...elbow,.079],[...kink,.049],[...end.clone().lerp(kink,.14),.009]]);
      for(let s of [-1,1]){
        const fork=end.clone().add(radial(a+s*1.3,.72*r,s===1?-.19:.04));
        const bend=(joint===7?end:kink).clone().lerp(fork,.57).add(V(0,-.035,0));
        stem([[...(joint===7?end:kink),.032],[...bend,.024],[...fork.clone().lerp(bend,.22),.004]],5);
        crown(fork,r*range(.42,.68),r*range(.32,.54),dy*range(.48,.73),a,light-.19);
      }
      crown(end,r*range(.88,1.14),r*range(.57,.84),dy*range(.62,.92),-a,light);
    }
  }
  const lo=V(Infinity,Infinity,Infinity),hi=lo.clone().negate();
  for(const g of [wood,leaves])for(let i=0;i<g.p.length;i+=3){const p=V().fromArray(g.p,i);lo.min(p);hi.max(p)}
  const ratio=V(w,h,d).divide(hi.clone().sub(lo)),mid=lo.add(hi).multiplyScalar(.5);mid.y=0;
  for(const g of [wood,leaves])for(let i=0;i<g.p.length;i+=3)V().fromArray(g.p,i).sub(mid).multiply(ratio).toArray(g.p,i);
  wood.attach(doc,'Heartwood',scene,await barkAtlas());
  const canopy=doc.createNode('canopy');scene.addChild(canopy);
  leaves.attach(doc,'PaintedBoughs',canopy,await foliageAtlas(pine),true);
  await save(doc,id);
}
