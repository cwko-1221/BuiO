// Permanent three-dimensional joinery fitted to the original GLB masonry.
// Units are local metres. The port walls use a second frame turned to the quay.
import {T,io,models,reset,range,rnd,Batch,C,V,TAU,save} from './kit.mjs';
const oak=0x603727, walnut=0x3d2730,honey=0xb17040,iron=0x284454,
      cream=0xffe5b7,rock=0xc69b77,gold=0xf2bb59,slate=0x215765,patina=0x338786;
let g,glass,origin,turn;
function frame(x,y,z,angle=0){origin=V(x,y,z);turn=angle}
function add(shape,color){
  shape.rotateY(turn).translate(...origin);
  const col=C(color);
  const target=color===0x34758c?glass:g;
  if(target===glass)shape.computeBoundingBox();
  target.geo(shape,(p,n)=>{
    if(target===glass){
      const bounds=shape.boundingBox,t=(bounds.max.y-p.y)/(bounds.max.y-bounds.min.y);
      return C(0x18324c).lerp(C(0x84cacc),t);
    }
    const wash=1+.046*Math.sin(p.x*3.4+p.z*4.8+p.y*13.5)+.065*n.y;
    return col.clone().multiplyScalar(wash);
  });
}
function box(x,y,z,w,h,d,col,rz=0,ry=0,rx=0){
  add(new T.BoxGeometry(w,h,d).rotateZ(rz).rotateX(rx).rotateY(ry).translate(x,y,z),col);
}
function bar(a,b,w,d,col){
  const dir=V(...b).sub(V(...a)),p=V(...a).lerp(V(...b),.5);
  add(new T.BoxGeometry(w,dir.length(),d).applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize())).translate(...p),col);
}
function spire(x,y,z,h,col){
  add(new T.CylinderGeometry(.025,.065,h,8).translate(x,y+h/2,z),col);
  add(new T.OctahedronGeometry(.13).scale(.66,1.26,.66).translate(x,y+h,z),gold);
}
function blossom(x,y,z,r,hue){
  for(let j=0;j<4;j++){
    const a=j*TAU*.25+x*4;
    add(new T.OctahedronGeometry(r*.64).scale(1,.66,.5).rotateZ(a)
      .translate(x+.49*r*Math.cos(a),y+.49*r*Math.sin(a),z),C(hue).multiplyScalar(.81+j*.09));
  }
  add(new T.OctahedronGeometry(.33*r).translate(x,y,z+r*.32),gold);
}
function flowers(x,y,z,width,n,petal){
  box(x,y,z,width,.17,.25,oak);box(x,y+.062,z,width+.06,.052,.29,honey);
  for(let i=0;i<n;i++){
    const px=x+width*range(-.48,.48),py=y+range(.09,.20),pz=z+range(-.04,.15);
    const leaf=[0x337050,0x87aa3e,0x4e8745,0x316958][i%4];
    add(new T.OctahedronGeometry(.096).scale(1.76,.81,.65).rotateZ(range(-.96,.96)).translate(px,py,pz),leaf);
    if(i%2===0)blossom(px,py+.076,pz+.067,range(.052,.084),i%4?petal:0xffefbb);
  }
}
function bracket(x,y,z,run,drop){
  box(x,y-drop*.46,z+.075,.113,drop+.08,.14,oak);
  box(x,y,z+run*.5,.142,.147,run+.11,walnut);
  bar([x,y-drop,z+.08],[x,y-.035,z+run*.93],.092,.094,honey);
  box(x,y-.04,z+run,.151,.132,.13,gold);
}
function hood(x,y,z,w,run,drop,roof){
  const slope=Math.atan2(drop,run),len=Math.hypot(drop,run);
  box(x,y+drop*.5,z+run*.5,w,.106,len,walnut,0,0,slope);
  const rows=Math.ceil(run/.21);
  for(let i=0;i<rows;i++){
    const t=(i+.5)/rows;
    box(x,y+.072+drop*(1-t),z+run*t,w+.072,.064,len/rows+.048,
      C(roof).multiplyScalar(.82+.11*(i%3)),0,0,slope+.094);
  }
  for(const s of [-1,1]){
    bracket(x+s*w*.38,y-.084,z,run*.89,run*.62);
    box(x+s*w*.48,y+.146+drop*.5,z+run*.5,.035,.044,len+.03,gold,0,0,slope);
  }
  box(x,y-.015,z+run,w+.049,.105,.082,oak);
  box(x,y+.04,z+run+.019,w+.057,.027,.093,honey);
}
// Splayed glazed bay. Each light has its own recessed pane, reveal, sill and transom.
function bay(x,base,z,width,height,depth,roof,petal){
  const w=width/2,f=w*.62,sill=base+.18,cap=base+height,front=z+depth;
  for(const side of [-1,1])bracket(x+side*w*.54,base-.04,z,depth*.87,Math.min(.5,base*.6));
  for(const [dy,pad,thickness,c] of [[0,.03,.13,walnut],[.08,.044,.065,honey],[.16,.06,.103,cream],[height,.03,.09,oak],[height+.079,.095,.079,rock]]){
    box(x,base+dy,z+depth*.29,width+pad,thickness,depth*.62,c);
    box(x,base+dy,z+depth*.76,width*.74+pad,thickness,depth*.55+pad,c);
  }
  const posts=[[-w,0],[-f,depth],[f,depth],[w,0]];
  for(let i=0;i<3;i++){
    const [ax,az]=posts[i],[bx,bz]=posts[i+1],a=-Math.atan2(bz-az,bx-ax);
    const cx=x+(ax+bx)/2,cz=z+(az+bz)/2,len=Math.hypot(bx-ax,bz-az);
    const pane=(dx,y,d,w,h,t,c,rz=0)=>box(cx+dx*Math.cos(a)+d*Math.sin(a),y,cz-dx*Math.sin(a)+d*Math.cos(a),w,h,t,c,rz,a);
    const high=cap-sill,mid=(sill+cap)/2;
    pane(0,mid,-.066,len,high,.066,iron);
    pane(0,mid,-.023,len-.056,high-.064,.026,0x34758c);
    for(const side of [-1,1]){
      pane(side*(len*.5-.029),mid,.03,.071,high,.13,cream);
      pane(side*(len*.5-.091),mid,.016,.019,high,.07,rock);
    }
    // Lead strips catch light on the cut edges, leaving the glass clear.
    pane(0,sill+.22*high,.031,len,.024,.054,rock);
    pane(0,sill+.68*high,.04,len,.055,.089,cream);
    pane(0,mid,.035,.038,high,.069,honey);
    pane(0,sill+.84*high,.075,.114,.114,.032,gold,.7854);
    pane(0,sill+.055,.071,len,.065,.138,cream);
  }
  const rise=width*.33;
  for(let j=0;j<5;j++){
    const r=1-j*.177;
    add(new T.CylinderGeometry((r-.19)*w,r*w+.065,rise/5+.03,8).scale(1.13,1,depth/w*.84)
      .translate(x,cap+.16+(j+.5)*rise/5,z+.48*depth),C(roof).multiplyScalar(.76+.12*j));
  }
  spire(x,cap+rise+.13,z+.48*depth,.175,oak);
  flowers(x,sill-.02,front+.10,width*.68,12,petal);
}
function balcony(x,y,z,width,depth,c){
  box(x,y,z+depth/2,width,.21,depth,walnut);
  box(x,y+.117,z+depth/2,width+.095,.08,depth+.05,cream);
  for(const side of [-1,1]){
    bracket(x+side*width*.4,y-.13,z,depth-.06,.72);
    box(x+side*width*.49,y+.52,z+depth*.5,.07,.76,depth,c);
    box(x+side*width*.49,y+.934,z+depth*.5,.129,.075,depth+.09,honey);
  }
  const count=Math.round(width/.24);
  for(let j=0;j<=count;j++){
    const px=x+width*(j/count-.5);
    box(px,y+.56,z+depth,.056,.82,.072,c);
    if(j%2===0)box(px,y+.58,z+depth+.03,.104,.104,.052,gold,.7854);
  }
  for(const level of [.25,.78,.95])box(x,y+level,z+depth,width+.126,.08,.121,level>.9?honey:c);
  for(const side of [-1,1])flowers(x+width*side*.29,y+.51,z+depth+.095,width*.34,16,0xf67766);
}
function surround(x,y,z,w,h,c){
  const high=h-w*.5;
  for(const s of [-1,1]){
    box(x+s*(w*.5+.05),y+high*.5,z+.092,.136,high,.237,c);
    box(x+s*(w*.5+.05),y+high,z+.115,.203,.092,.288,cream);
  }
  for(let j=0;j<13;j++){
    const a=(j+.5)*Math.PI/13;
    box(x+Math.cos(a)*(w*.5+.052),y+high+Math.sin(a)*(w*.5+.052),z+.101,
      j===6?.206:.143,(w+.168)*Math.PI/26,.246,j===6?rock:c,a);
  }
  box(x,y,z+.146,w+.4,.115,.37,cream);
  box(x,y-.088,z+.074,w+.29,.064,.26,rock);
}
function dormer(x,y,z,w,depth,tile){
  const edge=y+.88*w,peak=edge+w*.48;
  box(x,y+.414*w,z-depth/2,w,.87*w,depth,cream);
  box(x,y+.46*w,z+.027,w*.68,.73*w,.08,oak);
  box(x,y+.47*w,z+.086,w*.57,.61*w,.061,0x34758c);
  for(const s of [-1,1]){
    box(x+s*.46*w,y+.41*w,z+.11,.12,w*.86,.151,oak);
    bar([x+s*.431*w,edge,z+.14],[x,peak-.04,z+.14],.139,.122,walnut);
    for(let j=0;j<5;j++){
      const t=(j+.5)/5;
      box(x+s*t*w*.606,peak+.055-t*w*.588,z-depth*.5+.125,w*.197,.102,depth+.29,
        C(tile).multiplyScalar(1.08-.073*j),-s*.74);
    }
  }
  box(x,edge-.045,z+.14,w+.11,.131,.152,oak);
  box(x,y+.45*w,z+.16,.045,.69*w,.062,cream);
  box(x,y+.5*w,z+.16,w*.65,.048,.067,cream);
  box(x,y+.045,z+.138,w+.22,.112,.31,rock);
  for(let i=0;i<8;i++)box(x,edge+.045+i*w*.05,z-depth*.5,w*(.91-.113*i),.077*w,depth,rock);
  spire(x,peak+.082,z+.13,.26,oak);
}
const village={
 'cottage-clay-annex':[2.01,-1.82,0,2.4,2.46,0xb64027],
 'cottage-teal':[2.02,1.62,0,2.46,2.39,patina],
 'cottage-moss':[2.05,1.89,.36,2.52,2.76,0x487b51],
 'cottage-clay':[2.08,-1.72,0,2.64,2.72,0xc65331]
};
const ids=[...Object.keys(village),'market-salmon','market-coral','boathouse','harbour-house-a','harbour-house-b','harbour-house-c'];
for(const [idx,id] of ids.entries()){
  const doc=await io.read(models+id+'.glb'),scene=doc.getRoot().listScenes()[0];
  for(const n of scene.listChildren())if(n.getName().startsWith('Seafront'))n.dispose();
  reset(301+idx*713);g=new Batch();glass=new Batch();frame(0,0,0);
  if(id in village){
    const [z,wx,dx,top,half,tile]=village[id];
    bay(wx,top-1.74,z,1.24,1.26,.75,idx===2?0x91522f:slate,idx%2?0xff8e73:0xf3a1ce);
    // A deep portico on consoles. Two turned posts frame the door inside the eave.
    const lintel=top+.135;
    for(const s of [-1,1]){
      const x=dx+.96*s;
      box(x,top/2+.23,z+.49,.11,top-.36,.127,oak);
      for(const level of [.51,.68,lintel-.46,lintel-.23]){
        box(x,level,z+.49,.17,.092,.18,level<1?rock:honey);
      }
      bar([x,lintel-.62,z+.49],[dx+s*.55,lintel-.08,z+.49],.076,.085,honey);
    }
    hood(dx,lintel,z,2.32,.89,.36,tile);
    box(dx,lintel-.092,z+.879,1.81,.046,.047,honey);
    if(idx!==2){
      // A continuous lintel closes the gap below the flared tiles.
      const line=[2.385,2.44,2.53,2.62][idx];
      for(const side of [-1,1]){
        if(idx===0){
          box(side*2.73,2.413,-.14,.63,.115,4.83,walnut,-side*.51);
          box(side*2.97,2.31,-.14,.136,.15,4.90,oak);
          box(side*3.012,2.333,-.14,.079,.037,4.926,honey);
        }
        box(side*(half-.11),line+.045,-.11,.29,.27,2*z+.31,oak);
        box(side*(half+.069),line-.062,-.11,.112,.098,2*z+.33,honey);
        for(let k=0;k<7;k++){
          const station=z-.21-k*(2*z-.19)/6;
          box(side*(half+.14),line-.116,station,.376,.143,.103,walnut);
          bar([side*(half+.04),line-.4,station],[side*(half+.234),line-.14,station],.078,.077,honey);
        }
      }
      for(const s of [-1,1]){
        const x=s*(half-.105);
        box(x,1.56,z+.078,.135,2.17,.161,oak);
        box(s*(half-.33),2.57,z+.062,.62,.125,.19,oak);
        bar([x,2.08,z+.12],[x-s*.43,2.56,z+.12],.09,.1,honey);
        for(let j=0;j<4;j++)box(x,1.01+.28*j,z+.179,.118,.039,.05,rock);
      }
    }
    // Climbing flowering sprays conceal the join to the existing stone hood.
    for(const s of [-1,1])for(let j=0;j<26;j++){
      const t=j/25,x=dx+s*(1.057+.065*Math.sin(t*11)),y=lintel-t*t*(s===1?.96:.54);
      const z0=z+.56+range(-.035,.065);
      add(new T.IcosahedronGeometry(range(.052,.098)).scale(1.32,.76,.68).rotateZ(j*.7).translate(x+range(-.06,.06),y,z0),[0x35674b,0x619642,0x9db945][j%3]);
      if(j%4===1)blossom(x,y+.04,z0+.073,.062,j%8===1?0xee796e:0xffcc80);
    }
    if(idx===1||idx===3)surround(-wx,.87,z,.71,1.22,cream);
    const atticX=idx===2?.64:0,atticY=[3.38,3.30,3.6,3.88][idx];
    add(new T.TorusGeometry(.455,.069,6,28).translate(atticX,atticY,z+.124),oak);
    add(new T.TorusGeometry(.417,.024,5,28).translate(atticX,atticY,z+.183),gold);
    for(let i=0;i<4;i++)box(atticX+.463*Math.cos(i*TAU/4),atticY+.463*Math.sin(i*TAU/4),z+.192,.13,.13,.068,cream,.785);
    if(idx===0||idx===3)dormer(1.62,3.32,z-.48,1.04,1.29,slate);
    if(idx===0){
      // Retire the flat leaf ribbons formerly glued to the arch and corner.
      for(const mesh of doc.getRoot().listMeshes())for(const part of mesh.listPrimitives()){
        if(/^Cca(Leaf|RoseCoral)/.test(part.getMaterial().getName()))mesh.removePrimitive(part);
        if(part.getMaterial().getName()==='CcaTimber'){
          const pos=part.getAttribute('POSITION'),ix=part.getIndices(),indices=ix.getArray(),out=[];
          for(let i=0;i<indices.length;i+=3){
            // Remove each entire piece of the original vine, preserving the roof beams.
            const points=Array.from(indices.slice(i,i+3),v=>pos.getElement(v,[]));
            if(points.every(([x,y,z])=>z>2.325&&Math.abs(x)<1.33&&y>1.22))continue;
            if(points.every(([x,y,z])=>x<-1.68&&x>-2.54&&z>2.04&&z<2.26&&y<2.96&&y>.44)
              &&points.some(([x,y,z])=>x<-2.34||z<2.11))continue;
            out.push(indices[i],indices[i+1],indices[i+2]);
          }
          ix.setArray(new indices.constructor(out));
        }
      }
    }
  }else if(id.startsWith('harbour')){
    const third=idx===9,offset=third?.215:0;
    for(const side of [-1,1]){
      frame(side*2.6,0,offset,side*Math.PI*.5);
      const outer=side*1.66,inner=-side*.89;
      surround(outer,1.22,0,.965,1.48,cream);
      hood(outer,2.89,0,1.62,.47,.20,idx===8?0xb84e2e:slate);
      if(idx===7){
        bay(outer,3.28,0,1.99,2.04,1.01,patina,0xee6871);
        surround(inner,3.70,0,.96,1.43,cream);
        dormer(outer,6.24,-.39,1.46,1.93,slate);
      }else{
        for(const x of [inner,outer])surround(x,3.72,0,.95,1.43,cream);
        balcony((outer+inner)*.5,3.21,0,4.21,1.06,third?oak:slate);
        hood((outer+inner)*.5,5.41,0,4.52,1.21,.49,third?slate:0xbd4828);
        for(const x of [outer+.67*side,inner-.67*side]){
          box(x,4.43,.94,.105,2.04,.105,oak);
          box(x,5.17,.94,.15,.14,.15,gold);
        }
      }
    }
    frame(0,0,0);
    const front=third?3.165:3.31;
    if(idx===7)balcony(.04,3.23,front,4.52,.74,iron);
    else bay(-1.28,3.56,front,1.49,1.67,.63,patina,0xff786a);
  }else if(id==='boathouse'){
    for(const mesh of doc.getRoot().listMeshes())for(const part of mesh.listPrimitives()){
      if(/^Boat(StripedAwning|CanvasUnder)$/.test(part.getMaterial().getName()))mesh.removePrimitive(part);
    }
    for(const s of [-1,1]){
      // Continuous soffit, front to back, with a rolled edge over the end grain.
      box(s*3.65,3.28,-.155,.29,.31,5.25,oak);
      box(s*3.96,3.22,-.155,.62,.159,5.69,walnut,-s*.42);
      box(s*4.235,3.135,-.155,.16,.212,5.82,oak);
      box(s*4.284,3.206,-.155,.088,.052,5.85,honey);
      surround(2.26*s,1.03,2.39,.91,1.4,0x297176);
      hood(2.26*s,2.58,2.39,1.7,.53,.24,slate);
      for(const dx of [-.53,.53])bracket(2.26*s+dx,.94,2.39,.34,.31);
    }
    hood(0,2.94,2.39,3.12,1.06,.33,0x236580);
    add(new T.TorusGeometry(.453,.073,6,32).translate(0,4.14,2.51),honey);
    dormer(-2.6,3.26,1.82,1.26,1.68,slate);
  }else{
    const coral=idx===5,z=coral?2.68:2.64,dx=coral?1.43:0;
    for(const x of coral?[-.4,3.19]:[-2.22,2.22])surround(x,1.02,z,.82,1.36,cream);
    if(coral){
      balcony(1.42,3.54,z,3.07,.93,slate);
      hood(1.42,5.07,z,2.81,.91,.36,0xae462e);
      dormer(3.69,4.07,1.76,1.42,2.09,patina);
    }else{
      bay(dx,3.39,z,1.71,1.42,.84,patina,0xff8766);
      dormer(-2.39,4.02,1.88,1.37,1.96,slate);
    }
    for(const s of [-1,1])bracket(dx+s*1.49,2.68,z,.77,.29);
  }
  g.attach(doc,'SeafrontJoinery',scene);
  if(glass.p.length)glass.attach(doc,'SeafrontGlass',scene);
  await save(doc,id);
}
