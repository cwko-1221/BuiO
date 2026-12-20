import type * as T from 'three';
import type { Berth } from '../future/city';
import type { ModelFetch } from '../model-fetch';
import { FADES } from '../fade';
import type { RealmId } from '../realms/realm';
import type { Ride, RideFrame, RideId } from './ride';
import { Exhaust } from './thrusters';
import { Car, Robot, type CarId, type Look, type RobotId } from './vehicles';

/** What the server says of one ride: who has it, and where it stands if that is not its own place. */
export type RideRow={id:string;rider:number|null;name:string|null;at:number[]|null};
/** Without a server to say so, a ride left alone goes home after as long. */
const REST_MS=5*60*1000;

/** Everything the class can ride in, its two balloons among it, as the whole class sees it. */
export class Fleet {
  readonly rides:Ride[]=[];
  private readonly vehicles:(Ride&{release():void})[]=[];
  private readonly homing=new Set<Ride>();
  private exhaust?:Exhaust;
  private readonly clock={value:0};
  /** A ride came, went or was parked: what stands in the way, and its shadow, must be looked at again. */
  onChange?:(ride:Ride)=>void;
  constructor(balloons:readonly Ride[],private readonly placeOf:(x:number,y:number,z:number)=>RealmId|null) {this.rides.push(...balloons);}

  async load(scene:T.Scene,load:ModelFetch,look:Look,berths:{robots:Berth[];cars:Berth[]},signal:AbortSignal) {
    const home=({at,y,yaw}:Berth)=>({place:null,at,y,yaw});
    const made=[
      ...(['robot-red','robot-blue'] as RobotId[]).map((id,i)=>new Robot(id,home(berths.robots[i]))),
      ...(['car-blue','car-stripe','car-race'] as CarId[]).map((id,i)=>new Car(id,home(berths.cars[i]))),
    ];
    const exhaust=new Exhaust(look.compact?64:150);
    await Promise.all(made.map(v=>v instanceof Robot?v.load(load,look,exhaust,this.clock):v.load(load,look)));
    if(signal.aborted){made.forEach(v=>v.release());exhaust.release();return;}
    this.exhaust=exhaust;scene.add(exhaust.mesh);
    for(const v of made){this.vehicles.push(v);this.rides.push(v);scene.add(v.object!);}
  }
  /** More to ride, made elsewhere: the Snow Kingdom's snowmobiles. */
  join(scene:T.Scene,rides:readonly (Ride&{release():void})[]){for(const r of rides){this.vehicles.push(r);this.rides.push(r);if(r.object)scene.add(r.object);}}
  /** On its way home, or only just back there: how much of it shows is the fade's business. */
  leaving(ride:Ride){return this.homing.has(ride)||!!ride.object&&ride.object.visible&&FADES.share(ride.object)<1;}
  get(id:string){return this.rides.find(r=>r.id===id);}
  /** The one beside somebody at this spot. */
  near(place:RealmId|null,x:number,y:number,z:number) {
    let best:Ride|undefined,least=1;
    for(const r of this.rides){
      if(!r.object||r.place!==place||r.rider==='me'||this.homing.has(r)||Math.abs(r.rest-y)>(r.kind==='balloon'?2.5:3))continue;
      const share=Math.hypot(r.at[0]-x,r.at[1]-z)/r.reach;
      if(share<least){least=share;best=r;}
    }
    return best;
  }
  hold(ride:Ride,rider:Ride['rider'],name='') {
    if(ride.rider===rider)return;
    ride.rider=rider;ride.riderName=name;ride.usedAt=performance.now();
    ride.aboard(rider!==null);this.onChange?.(ride);
  }
  /** Back to its own place: it melts away where it stands and forms again there. */
  goHome(ride:Ride) {
    this.hold(ride,null);
    if(ride.isHome||!ride.object){ride.sendHome();return;}
    if(this.homing.has(ride))return;
    this.homing.add(ride);FADES.set(ride.object,false,0);
  }
  /** `self` is this pupil's own number in the class. */
  apply(rows:readonly RideRow[],self:number|undefined,mine:Ride|undefined) {
    for(const {id,rider,name,at} of rows){
      const ride=this.get(id);
      if(!ride||ride===mine)continue;
      // The answer to this pupil's own request comes by itself; until then nothing has changed here.
      if(rider!==null&&rider===self)continue;
      if(at&&at.length>=3){
        if(this.homing.delete(ride)&&ride.object)FADES.set(ride.object,true,0);
        const [x,y,z,yaw=ride.yaw]=at;
        if(typeof ride.rider!=='number'||rider===null){ride.put(x,y,z,yaw);ride.place=this.placeOf(x,y,z);if(ride instanceof Robot)ride.aloft=!!at[4];}
        this.hold(ride,rider,name??'');
        if(rider===null)this.onChange?.(ride);
      } else if(rider!==null)this.hold(ride,rider,name??'');
      else this.goHome(ride);
    }
  }
  /** A fresh roll call: whatever it leaves out stands free at home. */
  reset(rows:readonly RideRow[],self:number|undefined,mine:Ride|undefined) {
    const named=new Set(rows.map(r=>r.id));
    this.apply([...rows,...this.rides.filter(r=>!named.has(r.id)&&(r.rider!==null||!r.isHome)).map(r=>({id:r.id,rider:null,name:null,at:null}))],self,mine);
  }
  /** Nobody can say where classmates are: what they rode stays where it was last seen, empty. */
  orphan(rider:number){for(const r of this.rides)if(r.rider===rider)this.hold(r,null);}
  ridden(rider:number){return this.rides.find(r=>r.rider===rider);}
  update(frame:Omit<RideFrame,'speed'>,speeds:(ride:Ride)=>number,alone:boolean) {
    for(const ride of [...this.homing])if(ride.object&&FADES.share(ride.object)<=0){this.homing.delete(ride);ride.sendHome();FADES.set(ride.object,true,0);this.onChange?.(ride);}
    if(alone)for(const ride of this.rides)if(ride.rider===null&&!ride.isHome&&performance.now()-ride.usedAt>REST_MS)this.goHome(ride);
    this.clock.value=frame.seconds%600;
    for(const ride of this.rides)if(ride.object?.visible)ride.update({...frame,speed:speeds(ride)});
    this.exhaust?.update(frame.dt);
  }
  /** Smoke hangs in the town's air: it is not seen from under water, nor on the map. */
  clearAir(shown:boolean){if(this.exhaust&&!shown)this.exhaust.mesh.visible=false;}
  release(){for(const v of this.vehicles)v.release();this.vehicles.length=0;this.exhaust?.release();this.exhaust=undefined;}
}
