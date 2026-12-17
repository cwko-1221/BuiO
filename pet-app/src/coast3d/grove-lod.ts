import * as T from 'three';
import { SWAP_SECONDS } from './fade';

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
        // Every leaf fan stays at the middle level, so the swap from the near level cannot be seen.
        grid(medium,width-1,1);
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
/**
 * Trees at three levels of detail by distance, with room either side of each line. A tree moving from one level to the
 * next is drawn at both for SWAP_SECONDS, each through its own side of a screen door (fade.ts), so that no tree changes
 * in one frame. `doors` holds one batch per level for those trees; when none is moving they draw nothing.
 */
export function distributeGrove(meshes:T.InstancedMesh[],doors:T.InstancedMesh[],slots:Slot[],isFaded:(slot:Slot)=>boolean){
  const full=meshes[0];
  const homes=Array.from({length:full.count},(_,i)=>{
    const matrix=new T.Matrix4();
    full.getMatrixAt(i,matrix);
    const size=Math.min(1.7,Math.max(.8,matrix.getMaxScaleOnAxis()));
    // tier: the level it is at or moving to; from: the level it is leaving (-1 when settled); t: how far.
    return {matrix,size,tier:-1,from:-1,t:1,away:0};
  });
  const order=homes.map((_,i)=>i), moving=new Set<number>();
  let last=0,lastCompact:boolean|undefined;
  /** Settled trees into the ordinary batches, nearest first: the leaves in front then spare the card the leaves behind them. */
  function settle(){
    for(const mesh of meshes)mesh.count=0;
    order.sort((a,b)=>homes[a].away-homes[b].away);
    for(const i of order){
      const {matrix,tier,from}=homes[i],slot=slots[i];
      if(from>=0){if(slot)slot.instance=-1;continue;}
      const mesh=meshes[tier];
      if(slot)slot.instance=tier===0?mesh.count:-1;
      mesh.setMatrixAt(mesh.count++,slot&&tier===0&&isFaded(slot)?hidden:matrix);
    }
    for(const mesh of meshes){
      if(mesh.count){
        mesh.instanceMatrix.needsUpdate=true;
        mesh.computeBoundingSphere();
      }
    }
  }
  /** Moving trees into the door batches: the level it moves to on side 0, the one it leaves on side 1, shares adding to one. */
  function open(){
    for(const door of doors)door.count=0;
    const put=(door:T.InstancedMesh,matrix:T.Matrix4,share:number,side:number)=>{
      const k=door.count++;door.setMatrixAt(k,matrix);
      (door.geometry.getAttribute('door') as T.InstancedBufferAttribute).setXY(k,share,side);
    };
    for(const i of moving){
      const {matrix,tier,from,t}=homes[i],s=t*t*(3-2*t);
      put(doors[tier],matrix,s,0);put(doors[from],matrix,1-s,1);
    }
    for(const door of doors){
      door.visible=door.count>0;
      if(!door.count)continue;
      door.instanceMatrix.needsUpdate=true;
      const share=door.geometry.getAttribute('door') as T.InstancedBufferAttribute;
      share.clearUpdateRanges();share.addUpdateRange(0,door.count*2);share.needsUpdate=true;
      door.computeBoundingSphere();
    }
  }
  return {
    /** Choose each tree's level from where the pet is; `now` after a jump, when there is nothing to fade from. */
    place(x:number,z:number,map:boolean,compact:boolean,now=false){
      // A change of quality moves many trees at once: they change at once (see showChunks).
      if(compact!==lastCompact){now=lastCompact!==undefined||now;lastCompact=compact;}
      let changed=false,doorsChanged=false;
      // A tablet's reach as it was on 15 Dec: 22/56 m drew 50% more leaves and an iPad 9 dropped frames at its fewest pixels.
      const near=compact?14:70,far=compact?40:138;
      for(const [i,tree] of homes.entries()){
        const m=tree.matrix.elements;
        const d=Math.hypot(m[12]-x,m[14]-z)/tree.size;
        tree.away=d;
        // Generous hysteresis keeps the same tree from swapping meshes on alternate steps.
        const level=map?2:d<near+(tree.tier===0?6:0)?0:d<far+(tree.tier===1?10:0)?1:2;
        if(level===tree.tier)continue;
        changed=true;
        // Near and middle crowns are alike (groveLevels): only a swap to or from the far level is worth a door.
        if(now||map||tree.tier<0||Math.max(level,tree.tier)<=1&&tree.from<0){
          tree.tier=level;tree.from=-1;tree.t=1;
          if(moving.delete(i))doorsChanged=true;
          continue;
        }
        // Turning back part way goes back the way it came; otherwise it sets out from the level it was heading for.
        if(tree.from===level){tree.from=tree.tier;tree.t=1-tree.t;}
        else{tree.from=tree.tier;tree.t=0;}
        tree.tier=level;moving.add(i);doorsChanged=true;
      }
      if(changed)settle();
      if(doorsChanged)open();
    },
    /**
     * Move the fades on; called every frame with the time in milliseconds. True when a tree has settled at its new
     * level, which can fill a batch that was empty: the caller must then look at which batches to draw again.
     */
    step(time:number){
      const dt=Math.min(.1,Math.max(0,(time-last)/1000));last=time;
      if(!moving.size)return false;
      let done=false;
      for(const i of moving){
        const tree=homes[i];
        tree.t=Math.min(1,tree.t+dt/SWAP_SECONDS);
        if(tree.t>=1){tree.from=-1;moving.delete(i);done=true;}
      }
      if(done)settle();
      open();
      return done;
    },
  };
}
