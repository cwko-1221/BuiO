import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeGroup } from '../../coast/scenery';
import type { Point } from '../island';
import type { ModelFetch } from '../model-fetch';
import { DIVER_LAMP, painted } from './paint';
import { SKY_ORIGIN, type RealmId } from './realm';
import { UNDER } from './undersea';
import balloonUrl from './models/sky-balloon.glb?url';
import farUrl from './models/olympus-far.glb?url';

/** A hot-air balloon to climb into and fly. */
export class Balloon {
  object?:T.Object3D;
  place:RealmId|null;
  riding=false;
  rest:number;
  constructor(readonly home:{place:RealmId|null;at:Point;y:number}) {this.place=home.place;this.rest=home.y;}
  get at():Point{return this.object?[this.object.position.x,this.object.position.z]:this.home.at;}
  sendHome(){this.place=this.home.place;this.rest=this.home.y;this.object?.position.set(this.home.at[0],this.home.y,this.home.at[1]);}
  update(seconds:number) {
    if(!this.object)return;
    if(!this.riding)this.object.position.y=this.rest+.03+.03*Math.sin(seconds*.9);
    const sway=this.riding?.028:.008;
    this.object.rotation.set(Math.sin(seconds*.8)*sway,.5,Math.cos(seconds*.7)*sway);
  }
}

/** The city as it looks from the ground, and the balloons. */
export class SkyLinks {
  readonly balloons:readonly Balloon[];
  readonly city=new T.Group();
  private readonly veil={value:0};
  private readonly paint=painted(new T.MeshLambertMaterial(),{veil:this.veil},{glow:'.9',head:'uniform float veil;',albedo:'if(veil>0.&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))<veil)discard;'},'ride');
  /** A waiting balloon thins out while it stands between the camera and the pet, or close before a view one is being shown. */
  part(dt:number,eye:T.Vector3,pet:{x:number;y:number;z:number},showing:boolean) {
    let wanted=0;
    for(const b of this.balloons)if(b.object&&!b.riding){
      const o=b.object.position,dx=pet.x-eye.x,dy=pet.y+.5-eye.y,dz=pet.z-eye.z;
      if(showing&&Math.hypot(o.x-eye.x,o.z-eye.z)<16&&Math.abs(o.y-eye.y)<16)wanted=1.01;
      // The basket below, the envelope above it.
      for(const [up,round] of [[.8,1.1],[7.6,4.3]]){
        const t=Math.max(0,Math.min(.86,((o.x-eye.x)*dx+(o.y+up-eye.y)*dy+(o.z-eye.z)*dz)/Math.max(.01,dx*dx+dy*dy+dz*dz)));
        if(Math.hypot(eye.x+dx*t-o.x,eye.y+dy*t-o.y-up,eye.z+dz*t-o.z)<round)wanted=Math.max(wanted,showing?1.01:.9);
      }
    }
    this.veil.value+=(wanted-this.veil.value)*(1-Math.exp(-dt*5));if(!wanted&&this.veil.value<.01)this.veil.value=0;
  }
  /** Plain colours stand in until the city's own marble, rock and tile have been fetched. */
  private readonly plain=new Map(Object.entries({'':0xffffff,marble:0xf2ece1,ashlar:0xe6dcc8,cliff:0xa8987d,gold:0xe9b452,bronze:0x8d7250,roof:0xb8623f,key:0xc4cfd6,grass:0x86a04c,mosaic:0xf2ead8})
    .map(([kind,color])=>[kind,painted(new T.MeshStandardMaterial({color,roughness:.8,side:T.DoubleSide}),{},{glow:'.9'},'sky-far')]));
  constructor(townBalloon:{at:Point;y:number}) {
    this.balloons=[new Balloon({place:null,...townBalloon}),new Balloon({place:'sky',at:[SKY_ORIGIN.x+87.4,SKY_ORIGIN.z+136.2],y:SKY_ORIGIN.y+7})];
    this.city.position.set(SKY_ORIGIN.x,SKY_ORIGIN.y,SKY_ORIGIN.z);this.city.name='sky-city-afar';
  }
  async load(scene:T.Scene, load:ModelFetch, signal:AbortSignal) {
    const [{scene:balloon},{scene:far}]=await Promise.all([load(new GLTFLoader(),balloonUrl),load(new GLTFLoader(),farUrl)]);
    const dress=(root:T.Object3D,material:T.Material,shadow:boolean)=>root.traverse(node=>{
      if(node instanceof T.Mesh){(node.material as T.Material).dispose();node.material=material;node.castShadow=node.receiveShadow=shadow;}
    });
    dress(balloon,this.paint,true);
    far.traverse(node=>{if(node instanceof T.Mesh){(node.material as T.Material).dispose();node.material=this.plain.get(node.parent!.name.split('@')[1]??'')??this.plain.get('')!;}});
    if(signal.aborted){disposeGroup(balloon);disposeGroup(far);return;}
    this.city.add(far);scene.add(this.city);
    for(const [i,item] of this.balloons.entries()){item.object=i?balloon.clone(true):balloon;scene.add(item.object);item.sendHome();}
  }
  /** From then on the likeness wears the same surfaces, and nobody can tell where one gives way to the other. */
  wear(finishes:ReadonlyMap<string,T.Material>) {
    this.city.traverse(node=>{if(node instanceof T.Mesh)node.material=finishes.get(node.parent!.name.split('@')[1]??'')??node.material;});
  }
  release(){
    for(const {object} of this.balloons)if(object){object.removeFromParent();disposeGroup(object);}
    this.city.removeFromParent();this.city.traverse(node=>{if(node instanceof T.Mesh)node.geometry.dispose();});this.paint.dispose();for(const m of this.plain.values())m.dispose();
  }
}

/** Light and haze change where the camera meets the water, as they do for anyone putting their head under. */
const MIDNIGHT=new T.Color(0x0a1430),MOONLIGHT=new T.Color(0x8fb2ff);
export class Waterline {
  under=false;
  private shown=0;
  private sunset=0;
  private shower=0;
  private readonly air:{fog:T.FogExp2;colour:T.Color;density:number;hemi:T.HemisphereLight;sky:T.Color;ground:T.Color;strength:number;sunColour:T.Color;sunlight:number;background:T.Color};
  constructor(private readonly scene:T.Scene,private readonly sun:T.DirectionalLight) {
    const fog=scene.fog as T.FogExp2, hemi=scene.children.find(node=>node instanceof T.HemisphereLight) as T.HemisphereLight;
    this.air={fog,colour:fog.color.clone(),density:fog.density,hemi,sky:hemi.color.clone(),ground:hemi.groundColor.clone(),strength:hemi.intensity,sunColour:sun.color.clone(),sunlight:sun.intensity,background:(scene.background as T.Color).clone()};
  }
  /** 0 by day, 1 when the stars are out. */
  night=0;
  set(under:boolean,dusk=0,rain=0) {
    const night=under?0:this.night;
    if(under===this.under&&night===this.shown&&dusk===this.sunset&&rain===this.shower)return;
    this.sunset=dusk;this.shower=rain;
    this.under=under;this.shown=night;
    const {air,sun}=this;
    DIVER_LAMP.value=under?.62:0;
    air.fog.color.set(under?UNDER.fog:air.colour);air.fog.density=under?UNDER.density:air.density;
    air.hemi.color.set(under?UNDER.sky:air.sky);air.hemi.groundColor.set(under?UNDER.ground:air.ground);air.hemi.intensity=under?UNDER.hemi:air.strength;
    sun.color.set(under?UNDER.sun:air.sunColour);sun.intensity=under?UNDER.sunlight:air.sunlight;
    (this.scene.background as T.Color).set(under?UNDER.fog:air.background);
    if(!under&&(dusk||rain)){
      const tint=new T.Color();
      air.fog.color.lerp(tint.set(0xffb694),dusk).lerp(tint.set(0x90aebf),rain);
      air.fog.density+=.004*rain;
      air.hemi.color.lerp(tint.set(0xa8adfc),dusk).lerp(tint.set(0xbad0df),rain);
      air.hemi.groundColor.lerp(tint.set(0xf9a08d),dusk);
      sun.color.lerp(tint.set(0xffad63),dusk).lerp(tint.set(0xcadeff),rain);
      sun.intensity*=1-.15*dusk-.71*rain;
    }
    if(night){
      // Fewer, bluer light; the number of lamps never changes, so nothing has to be built anew.
      air.fog.color.lerp(MIDNIGHT,night);(this.scene.background as T.Color).lerp(MIDNIGHT,night);
      air.hemi.color.lerp(MOONLIGHT,night);air.hemi.groundColor.lerp(MIDNIGHT,night*.7);air.hemi.intensity*=1-.62*night;
      sun.color.lerp(MOONLIGHT,night);sun.intensity*=1-.80*night;
    }
  }
}
