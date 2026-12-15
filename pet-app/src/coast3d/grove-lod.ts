import * as T from 'three';

// The Moonbay generator emits independent rectangular grids: tapered stems,
// curved crowns and little fans. Re-index the original vertices to preserve
// silhouettes, UVs, wind and colours without shipping another copy of the art.
export function groveLevels(source:T.BufferGeometry, foliage:boolean){
  const ix=source.index?.array;
  if(!ix||!ix.length)return;
  const medium:number[]=[],distant:number[]=[];
  let cursor=0,base=0,fan=0;
  while(cursor<ix.length){
    const width=ix[cursor+2]-base;
    if(ix[cursor]!==base||width<3||width>17||ix[cursor+1]!==base+1)return;
    const stride=6*(width-1);
    let rows=0;
    while(cursor<ix.length&&ix[cursor]===base+rows*width){
      if(ix[cursor+stride-1]!==base+(rows+2)*width-1)return;
      cursor+=stride;rows++;
    }
    if(!rows)return;
    function grid(out:number[],xStep:number,yStep:number){
      for(let y=0;y<rows;y+=yStep){
        const a=base+y*width,b=base+Math.min(rows,y+yStep)*width;
        for(let x=0;x<width-1;x+=xStep){
          const r=Math.min(width-1,x+xStep);
          out.push(a+x,a+r,b+x,b+x,a+r,b+r);
        }
      }
    }
    if(foliage){
      if(width>4){
        grid(medium,1,1);
        grid(distant,2,2);
      }else{
        // Retain a full silhouette of bent leaf tips in medium LOD so 70m transitions are imperceptible.
        if(fan%3!==2)grid(medium,width-1,1);
        if(width===4&&fan%3===0)grid(distant,width-1,rows);
        fan++;
      }
    }else{
      grid(medium,2,rows>=6?2:1);
      if(rows>=6)grid(distant,Math.floor((width-1)/3),3);
      else if(width===6)grid(distant,2,rows);
    }
    base+=width*(rows+1);
  }
  if(base!==source.attributes.position.count||!medium.length||!distant.length)return;
  function from(index:number[]){
    const geo=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(source.attributes))geo.setAttribute(name,attr);
    geo.setIndex(index);
    geo.boundingBox=source.boundingBox;
    geo.boundingSphere=source.boundingSphere;
    return geo;
  }
  return [from(medium),from(distant)] as const;
}

type Slot={instance:number};
const hidden=new T.Matrix4().makeScale(0,0,0);
export function distributeGrove(meshes:T.InstancedMesh[],slots:Slot[],isFaded:(slot:Slot)=>boolean){
  const full=meshes[0];
  const homes=Array.from({length:full.count},(_,i)=>{
    const matrix=new T.Matrix4();
    full.getMatrixAt(i,matrix);
    const size=Math.min(1.7,Math.max(.8,matrix.getMaxScaleOnAxis()));
    return {matrix,size,tier:-1,away:0};
  });
  const order=homes.map((_,i)=>i);
  return (x:number,z:number,map:boolean,compact:boolean)=>{
    let changed=false;
    const near=compact?22:70,far=compact?56:138;
    for(const tree of homes){
      const m=tree.matrix.elements;
      const d=Math.hypot(m[12]-x,m[14]-z)/tree.size;
      // Generous hysteresis keeps the same tree from swapping meshes on alternate steps.
      tree.away=d;
      const level=map?2:d<near+(tree.tier===0?6:0)?0:d<far+(tree.tier===1?10:0)?1:2;
      if(level!==tree.tier){tree.tier=level;changed=true;}
    }
    if(!changed)return;
    for(const mesh of meshes)mesh.count=0;
    // Nearest first: the leaves in front then spare the card the leaves behind them.
    order.sort((a,b)=>homes[a].away-homes[b].away);
    for(const i of order){
      const {matrix,tier}=homes[i],mesh=meshes[tier],slot=slots[i];
      if(slot)slot.instance=tier===0?mesh.count:-1;
      mesh.setMatrixAt(mesh.count++,slot&&tier===0&&isFaded(slot)?hidden:matrix);
    }
    for(const mesh of meshes){
      if(mesh.count){
        mesh.instanceMatrix.needsUpdate=true;
        mesh.computeBoundingSphere();
      }
    }
  };
}
