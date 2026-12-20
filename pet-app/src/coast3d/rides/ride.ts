import * as T from 'three';
import type { Point } from '../island';
import type { RealmId } from '../realms/realm';

/** The same names as on the server (server/coast-rides.js). */
export type RideId='balloon-town'|'balloon-sky'|'robot-red'|'robot-blue'|'car-blue'|'car-stripe'|'car-race'|'sled-red'|'sled-blue'|'sled-green'|'sled-gold';
export type RideKind='balloon'|'robot'|'car'|'sled';
export type Home={place:RealmId|null;at:Point;y:number;yaw:number};
/** Where the rider sits, how large they are drawn there, and how high above that their name goes. */
export type Seat={x:number;y:number;z:number;scale:number;label:number};
export type RideFrame={dt:number;seconds:number;speed:number;eye:T.Vector3;weak:boolean;reduced:boolean};

/** Something the class shares to ride in: one pupil at a time, and it stays where it is left. */
export abstract class Ride {
  object?:T.Object3D;
  place:RealmId|null;
  yaw:number;
  /** Metres above the world's zero at which it stands, before any bobbing. */
  rest:number;
  /** In whose hands it is: this pupil's, a classmate's (their number in the class), or nobody's. */
  rider:'me'|number|null=null;
  riderName='';
  /** When this device last saw it used: what sends it home if there is no server to say so. */
  usedAt=0;
  private readonly spot:[number,number];
  protected constructor(readonly id:RideId,readonly kind:RideKind,public home:Home,readonly title:{zh:string;en:string;icon:string},readonly reach:number) {
    this.place=home.place;this.yaw=home.yaw;this.rest=home.y;this.spot=[home.at[0],home.at[1]];
  }
  get at():Point{return this.spot;}
  get riding(){return this.rider!==null;}
  get isHome(){return Math.hypot(this.spot[0]-this.home.at[0],this.spot[1]-this.home.at[1])<.6&&Math.abs(this.rest-this.home.y)<.6;}
  put(x:number,y:number,z:number,yaw:number) {
    this.spot[0]=x;this.spot[1]=z;this.rest=y;this.yaw=yaw;
    this.object?.position.set(x,y,z);
  }
  sendHome(){const {at:[x,z],y,yaw,place}=this.home;this.place=place;this.put(x,y,z,yaw);}
  abstract seat(out:Seat,height:number):Seat;
  abstract update(frame:RideFrame):void;
  /** Shadows, engines and lamps follow whether somebody is aboard. */
  aboard(_on:boolean){}
  /** What stands in a pet's way while nobody drives it: x, z, half width, half length, height, turned by yaw. */
  blocks():{x:number;z:number;w:number;d:number;h:number;round:boolean}[]{return [];}
}
