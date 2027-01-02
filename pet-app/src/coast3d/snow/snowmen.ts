import * as T from 'three';
import type { SnowCountry } from './country';

/** A snowman as the class knows it: how far built (1 base, 2 body, 3 head, 4 dressed) and what it wears: hat, scarf, face. */
export type SnowmanRow={id:number;name:string;at:[number,number,number,number];stage:number;look:[number,number,number]};
/** The size each ball is rolled to, from the ground up. */
export const BALLS=[.56,.42,.31] as const;
/** How high the middle of each ball sits over the ground. */
export const HEIGHTS=[.50,1.22,1.78] as const;
export const SCARVES=[0xd93636,0x2f74d0,0x2e9a5f,0xf0a52a,0x9a55c9] as const;
export const HATS=5,FACES=3;
const MOST=48;

/** Every snowman on the isle: its parts are drawn together with everybody else's, one draw for each kind of part. */
export class Snowmen {
  readonly rows=new Map<string,SnowmanRow>();
  private readonly balls:T.InstancedMesh;
  private readonly parts=new Map<string,T.InstancedMesh>();
  private readonly pose=new T.Object3D();
  /** The one whose new ball is still on its way up. */
  private rising?:{key:string;ball:number;from:T.Vector3;t:number};
  onChange?:()=>void;
  constructor(private readonly country:SnowCountry) {
    const {kit,finishes,group}=country,plain=finishes!.kinds.get('')!;
    const make=(name:string,material:T.Material,count:number)=>{
      const mesh=new T.InstancedMesh(kit.get(name)![0].geometry,material,count);mesh.name='snowman-'+name;mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=/ball|hat/.test(name);mesh.receiveShadow=true;
      for(let i=0;i<count;i++)mesh.setColorAt(i,WHITE);
      group.add(mesh);return mesh;
    };
    this.balls=make('ball',finishes!.kinds.get('snow')!,MOST*3+1);
    for(const name of ['nose','arms','buttons','scarf',...Array.from({length:FACES},(_,i)=>'face-'+i),...Array.from({length:HATS},(_,i)=>'hat-'+i)])this.parts.set(name,make(name,plain,MOST));
  }
  set(key:string,row:SnowmanRow,from?:{x:number;y:number;z:number}) {
    const before=this.rows.get(key)?.stage??0;
    this.rows.set(key,row);
    if(from&&row.stage<=3&&row.stage>before)this.rising={key,ball:row.stage-1,from:new T.Vector3(from.x,from.y,from.z),t:0};
    this.draw();this.onChange?.();
  }
  remove(key:string){if(this.rows.delete(key)){this.draw();this.onChange?.();}}
  /** A fresh list from the server: whatever it leaves out has melted. */
  reset(rows:readonly SnowmanRow[],keep?:string) {
    for(const key of [...this.rows.keys()])if(key!==keep)this.rows.delete(key);
    for(const row of rows)if(String(row.id)!==keep)this.rows.set(String(row.id),row);
    this.draw();this.onChange?.();
  }
  nearest(x:number,z:number,reach:number) {
    let best:SnowmanRow|undefined,least=reach;
    for(const row of this.rows.values()){const d=Math.hypot(row.at[0]-x,row.at[2]-z);if(d<least){least=d;best=row;}}
    return best;
  }
  /** Where a ball of this one stands. */
  static ballAt(row:SnowmanRow,ball:number,out:T.Vector3){return out.set(row.at[0],row.at[1]+HEIGHTS[ball],row.at[2]);}
  private draw() {
    const {pose}=this,count=new Map<string,number>();let balls=0;
    const tell=(name:string,row:SnowmanRow,y:number,colour=WHITE)=>{
      const mesh=this.parts.get(name);if(!mesh)return;
      const i=count.get(name)??0;if(i>=MOST)return;count.set(name,i+1);
      pose.position.set(row.at[0],row.at[1]+y,row.at[2]);pose.rotation.set(0,row.at[3],0);pose.scale.setScalar(1);pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);mesh.setColorAt(i,colour);
    };
    for(const [key,row] of [...this.rows].slice(-MOST)){
      for(let k=0;k<Math.min(3,row.stage);k++){
        const r=this.rising,up=r&&r.key===key&&r.ball===k?r:undefined;
        Snowmen.ballAt(row,k,pose.position);
        if(up){const t=up.t,e=t*t*(3-2*t);pose.position.lerpVectors(up.from,pose.position,e);pose.position.y+=Math.sin(Math.PI*t)*.55;}
        pose.rotation.set(k*1.3,row.at[3]+k*2.1+row.id,0);pose.scale.setScalar(BALLS[k]);pose.updateMatrix();this.balls.setMatrixAt(balls++,pose.matrix);
      }
      if(row.stage<4)continue;
      const [hat,scarf,face]=row.look;
      tell('nose',row,HEIGHTS[2]);
      tell('face-'+face,row,HEIGHTS[2]);tell('hat-'+hat,row,HEIGHTS[2]);tell('scarf',row,HEIGHTS[2],SCARF_COLOURS[scarf]);
      tell('arms',row,HEIGHTS[1]);tell('buttons',row,HEIGHTS[1]);
    }
    this.balls.count=balls;this.balls.instanceMatrix.needsUpdate=true;
    for(const [name,mesh] of this.parts){mesh.count=count.get(name)??0;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
  }
  update(dt:number) {
    const r=this.rising;if(!r)return;
    r.t=Math.min(1,r.t+dt/.5);
    if(r.t>=1)this.rising=undefined;
    this.draw();
  }
  get busy(){return !!this.rising;}
  release(){for(const mesh of [this.balls,...this.parts.values()]){mesh.removeFromParent();mesh.dispose();}}
}
const WHITE=new T.Color(1,1,1),SCARF_COLOURS=SCARVES.map(c=>new T.Color(c));
