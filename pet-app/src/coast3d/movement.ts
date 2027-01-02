import RAPIER from '@dimforge/rapier3d';
import type { BufferGeometry, Vector3 } from 'three';
import { fastTerrainY, ground as townGround, GATE, SPAWN, WIDTH, DEPTH, type Point } from './island';
import type { IslandCollider } from './world';

const CENTER=.51;
const STEP=1/60;
const GRAVITY=16.5;
const JUMP_VELOCITY=5.6;
const GLIDE_GRAVITY=3.2;
const GLIDE_MAX_FALL=-1.75;
const GLIDE_IDLE_FALL=-2.1;
const FLAP_IMPULSE=4.4;
const FLAP_MAX_RISE=5.4;
const FLY_HOLD_CLIMB=3.85;
const FLY_HOLD_ACCEL=14.5;
const FLY_MAX_WORLD_Y=28;
const FLY_SEA_BREEZE_Y=0.95;
const SNAP_TO_GROUND=.24;
const SWIM_STROKE=3.1;
const SWIM_SINK=-1.5;
// The hot-air balloon flies the same way whoever is in the basket.
const BALLOON={speed:5.6,fast:8.2,climb:5.2,sink:-2.6};
const FLOAT_Y=-.34;
export const WALK_SPEED=2.3;
export const RUN_SPEED=6.3;
type FootPosition={x:number;y:number;z:number};
export function createMovement(surfaces:BufferGeometry[], boxes:IslandCollider[], options:{start?:Point;radius?:number;walkSpeed?:number;runSpeed?:number;canFly?:boolean;
  /** Places other than the town bring their own floor, extent and air (or water). */
  ground?:(x:number,z:number)=>number;
  /** Floors built over the town's own water, such as the Future City's platform. */
  deck?:(x:number,z:number)=>number;gate?:number;water?:boolean;ceiling?:number;
  /** Where one may fly, as minX, maxX, minZ, maxZ; islands to be steered round from below, as x, z, radius. */
  air?:readonly [number,number,number,number];isles?:readonly (readonly [number,number,number])[]}={}) {
  const deck=options.deck,own=options.ground??townGround,ground=deck?(x:number,z:number)=>Math.max(own(x,z),deck(x,z)):own,gate=options.gate??GATE,[width,depth]=[WIDTH,DEPTH],water=!!options.water;
  const air=options.air??[6,width-6,6,depth-6] as const;
  // A pier counts as ground to walk on, but there is water beneath and round it.
  const bed=options.ground??fastTerrainY;
  const isles=options.isles;
  let topY=options.ceiling??FLY_MAX_WORLD_Y;
  const world=new RAPIER.World({x:0,y:-9.81,z:0});
  const supports=new Set<number>();
  const noCamera=new Set<number>();
  const staticObstacles=new Map<IslandCollider, RAPIER.Collider>();
  const dynamicBodies=new Map<string,{body:RAPIER.RigidBody;halfH:number}>();
  world.timestep=STEP;
  function addSurface(vertices:Float32Array,indices:Uint32Array) {
    const surfaceCollider=world.createCollider(RAPIER.ColliderDesc.trimesh(vertices,indices));
    supports.add(surfaceCollider.handle);
  }
  for(const surface of surfaces) {
    const position=surface.getAttribute('position').array;
    addSurface(new Float32Array(position),new Uint32Array(surface.index!.array));
  }
  function addObstacle(b:IslandCollider) {
    const axis=Math.sin(b.yaw*.5);
    let shape=RAPIER.ColliderDesc.cuboid(b.w*.5,b.h*.5,b.d*.5);
    if(b.shape==='round'&&Math.abs(b.w-b.d)<.012)shape=RAPIER.ColliderDesc.cylinder(b.h*.5,b.w*.5);
    else if(b.shape==='round'){
      const points=[];
      for(let i=0;i<12;i++){
        const t=i*Math.PI/6,x=Math.cos(t)*b.w*.5,z=Math.sin(t)*b.d*.5;
        points.push(x,-b.h*.5,z,x,b.h*.5,z);
      }
      shape=RAPIER.ColliderDesc.convexHull(new Float32Array(points))??shape;
    }
    let collider:RAPIER.Collider;
    if(b.dynamic) {
      const dynBody=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(b.x,b.y,b.z));
      collider=world.createCollider(shape.setRotation({x:0,y:axis,z:0,w:Math.cos(b.yaw*.5)}),dynBody);
      dynamicBodies.set(b.dynamic,{body:dynBody,halfH:b.h*.5});
    } else {
      collider=world.createCollider(shape.setTranslation(b.x,b.y,b.z)
        .setRotation({x:0,y:axis,z:0,w:Math.cos(b.yaw*.5)}));
    }
    if(!b.dynamic)staticObstacles.set(b, collider);
    if(b.walkable)supports.add(collider.handle);
    if(b.noCamera)noCamera.add(collider.handle);
  }
  for(const box of boxes)addObstacle(box);
  const start=options.start??SPAWN, radius=Math.max(.29,Math.min(.44,options.radius??.29));
  const walkSpeed=options.walkSpeed??WALK_SPEED;
  const runSpeed=options.runSpeed??RUN_SPEED;
  const hasWings=!!options.canFly;
  let canFly=hasWings,balloon=false,floating=false,hopping=false;
  const startY=ground(...start), body=world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()
    .setTranslation(start[0],startY+CENTER+.05,start[1]));
  const avatar=world.createCollider(RAPIER.ColliderDesc.capsule(CENTER-radius,radius),body);
  const controller=world.createCharacterController(.025);
  controller.setMaxSlopeClimbAngle(37*Math.PI/180);
  controller.setMinSlopeSlideAngle(45*Math.PI/180);
  controller.enableAutostep(.23,.27,false);
  controller.enableSnapToGround(SNAP_TO_GROUND);
  world.step();
  let backlog=0,fall=0,stride=0,speed=0,heading=0,running=false,grounded=true,airTime=0,coyote=0,jumpQueue=0;
  let flying=false,flapTimer=0,current=1;
  let snapEnabled=true;
  const position=()=>{const p=body.translation();return {x:p.x,y:p.y-CENTER,z:p.z};};
  let previous=position();
  const cameraProbe=new RAPIER.Ball(.16), rotation={x:0,y:0,z:0,w:1};
  const supportRay=new RAPIER.Ray({x:0,y:0,z:0},{x:0,y:-1,z:0});
  const footPatch:readonly [number,number,number][]=[[0,0,2],[.14,0,1],[-.14,0,1],[0,.14,1],[0,-.14,1]];
  let cachedSupportX=Infinity, cachedSupportY=Infinity, cachedSupportZ=Infinity;
  let cachedSupport:{y:number;normal:{x:number;y:number;z:number}}={y:startY,normal:{x:0,y:1,z:0}};
  const isFloor=(collider:RAPIER.Collider)=>supports.has(collider.handle);
  const stones=new Map<string,{x:number;z:number;r:number;top:number;box:IslandCollider}>();
  const onStone=(px:number,pz:number,slack=0)=>{for(const s of stones.values())if(Math.hypot(px-s.x,pz-s.z)<s.r+slack)return true;return false;};
  /** The top of the stone a little way ahead, or far below when there is none. */
  const stoneAhead=(px:number,pz:number,ux:number,uz:number)=>{let top=-Infinity;for(const s of stones.values())if([.6,.9].some(d=>Math.hypot(px+ux*d-s.x,pz+uz*d-s.z)<s.r))top=Math.max(top,s.top);return top;};
  const canStep=(px:number,pz:number)=>{
    const free=px>=air[0]&&px<=air[1]&&pz>=air[2]&&pz<=air[3];
    if(water)return free&&ground(px,pz)<.1;
    if(floating)return free;
    // In the air nothing holds a pet back: off the shore lies water, off an island open sky.
    if(flying||!grounded)return free;
    return free&&(ground(px,pz)>=gate||stones.size>0&&onStone(px,pz,.75));
  };
  /** A low bank of bare earth: higher within a stride or two, but no higher than a hop. */
  const steepAhead=(px:number,pz:number,ux:number,uz:number,foot:number)=>{const near=bed(px+ux*.6,pz+uz*.6),far=Math.max(bed(px+ux*1.1,pz+uz*1.1),bed(px+ux*1.7,pz+uz*1.7));return near>foot+.12&&far>foot+.35&&far<foot+1.7;};
  let headway=1;
  let lift:{top:number;left:number}|undefined;
  const floorBelow=(x:number,y:number,z:number,drop:number)=>{
    supportRay.origin.x=x;supportRay.origin.y=y;supportRay.origin.z=z;
    const hit=world.castRayAndGetNormal(supportRay,drop,false,undefined,undefined,avatar,body,isFloor);
    return hit&&hit.normal.y>=.8?y-hit.timeOfImpact:undefined;
  };
  const setSnap=(on:boolean)=>{
    if(on===snapEnabled)return;
    snapEnabled=on;
    if(on)controller.enableSnapToGround(SNAP_TO_GROUND);
    else controller.disableSnapToGround();
  };
  const launch=()=>{
    // In water a hop turns straight into a swimming stroke.
    fall=water?SWIM_STROKE:balloon?1.6:JUMP_VELOCITY;
    grounded=false;
    flying=water||balloon;
    flapTimer=water?.3:0;
    airTime=0;
    coyote=0;
    jumpQueue=0;
    setSnap(false);
  };
  const flap=()=>{
    const footY=body.translation().y-CENTER;
    const ceiling=topY;
    flying=true;
    grounded=false;
    flapTimer=.26;
    coyote=0;
    jumpQueue=0;
    setSnap(false);
    if(footY<ceiling-.15){
      const boost=Math.min(1,Math.max(.15,(ceiling-footY)/3.5));
      fall=Math.min(FLAP_MAX_RISE,Math.max(fall+3.1*boost,FLAP_IMPULSE*boost));
    } else {
      fall=Math.max(fall,0);
    }
  };
  return {
    position,
    sample() {
      const current=position(),blend=backlog/STEP;
      return {x:previous.x+(current.x-previous.x)*blend,y:previous.y+(current.y-previous.y)*blend,
        z:previous.z+(current.z-previous.z)*blend};
    },
    motion(){return {speed,heading,running,grounded,verticalSpeed:fall,flying,flapping:flapTimer>0,floating,balloon};},
    /** Feet have gone under the surface of the town's sea. */
    submerged(){const p=body.translation();return !water&&!floating&&!hopping&&!balloon&&p.y-CENTER<-.12&&bed(p.x,p.z)<GATE;},
    /** Deep enough here to go under. */
    deep(){const p=body.translation();return bed(p.x,p.z)<-1;},
    setBalloon(on:boolean){balloon=on;canFly=on||hasWings;if(!on&&!hasWings)flying=false;stride=0;},
    /** Look this way without taking a step. */
    turnTo(x:number,z:number){const p=body.translation();heading=Math.atan2(x-p.x,z-p.z);},
    setCeiling(y:number){topY=y;},
    /** A sea current that carries a swimmer along. */
    setCurrent(k:number){current=k;},
    float(){floating=true;flying=false;grounded=false;fall=0;setSnap(false);},
    /** Carry on from another place without breaking the movement. */
    place(x:number,y:number,z:number,state:{fall?:number;flying?:boolean;floating?:boolean}={}) {
      const at={x,y:y+CENTER,z};
      body.setTranslation(at,true);body.setNextKinematicTranslation(at);
      fall=state.fall??0;flying=!!state.flying;floating=!!state.floating;hopping=false;grounded=false;airTime=1;coyote=0;jumpQueue=0;lift=undefined;headway=1;
      backlog=0;previous={x,y,z};cachedSupportX=Infinity;setSnap(false);world.step();
    },
    /** A little spring on the spot, as of someone throwing their weight into it. */
    hop(strength=2.4){if(floating||flying||!grounded)return;launch();fall=strength;},
    jump(){
      if(floating)return false;
      if(grounded||coyote>0){launch();return true;}
      if(canFly){flap();return true;}
      jumpQueue=.14;
      return false;
    },
    groundUnder(p:FootPosition,maxDrop=4.5) {
      supportRay.origin.x=p.x;supportRay.origin.y=p.y+.25;supportRay.origin.z=p.z;
      const hit=world.castRayAndGetNormal(supportRay,maxDrop+.25,false,undefined,undefined,avatar,body,isFloor);
      return hit&&hit.normal.y>=.55?supportRay.origin.y-hit.timeOfImpact:ground(p.x,p.z);
    },
    support(p:FootPosition) {
      if(Math.abs(p.x-cachedSupportX)+Math.abs(p.y-cachedSupportY)+Math.abs(p.z-cachedSupportZ)<.0004)return cachedSupport;
      let centerY:number|undefined, sumY=0, weightY=0, nx=0, ny=0, nz=0;
      const samples:{y:number;normal:{x:number;y:number;z:number};w:number}[]=[];
      for(const [ox,oz,w] of footPatch) {
        supportRay.origin.x=p.x+ox;supportRay.origin.y=p.y+.27;supportRay.origin.z=p.z+oz;
        const hit=world.castRayAndGetNormal(supportRay,.59,false,undefined,undefined,avatar,body,isFloor);
        if(hit&&hit.normal.y>=.64){
          const y=supportRay.origin.y-hit.timeOfImpact;
          if(ox===0&&oz===0)centerY=y;
          samples.push({y,normal:hit.normal,w});
        }
      }
      if(!samples.length){
        cachedSupportX=p.x;cachedSupportY=p.y;cachedSupportZ=p.z;
        cachedSupport={y:p.y,normal:{x:0,y:1,z:0}};
        return cachedSupport;
      }
      const refY=centerY??samples[0].y;
      for(const s of samples){
        if(Math.abs(s.y-refY)>.14)continue;
        if(Math.abs(s.y-refY)<=.07){sumY+=s.y*s.w;weightY+=s.w;}
        nx+=s.normal.x*s.w;ny+=s.normal.y*s.w;nz+=s.normal.z*s.w;
      }
      const nLen=Math.hypot(nx,ny,nz);
      cachedSupportX=p.x;cachedSupportY=p.y;cachedSupportZ=p.z;
      cachedSupport={
        y:weightY?sumY/weightY:refY,
        normal:nLen>0?{x:nx/nLen,y:ny/nLen,z:nz/nLen}:{x:0,y:1,z:0},
      };
      return cachedSupport;
    },
    step(dt:number, direction:Point, options?:{run?:boolean;flyHold?:boolean}) {
      backlog=Math.min(backlog+dt,.12);
      jumpQueue=Math.max(0,jumpQueue-dt);
      let travelled=0, netX=0, netZ=0, steps=0;
      const sprinting=!!options?.run;
      const flyHold=canFly && !!options?.flyHold;
      running=sprinting;
      const magnitude=Math.hypot(...direction);
      while(backlog>=STEP) {
        backlog-=STEP;
        flapTimer=Math.max(0,flapTimer-STEP);
        const p=body.translation();
        const footY=p.y-CENTER;
        previous={x:p.x,y:footY,z:p.z};
        const flyBoost=flying?(sprinting?1.18:1.72):1;
        const topSpeed=balloon?(grounded?0:sprinting?BALLOON.fast:BALLOON.speed):floating||water&&!grounded?Math.max(sprinting?6:3.4,(sprinting?runSpeed:walkSpeed)*flyBoost):hopping?Math.max(2.9,runSpeed):(sprinting?runSpeed:walkSpeed)*flyBoost;
        const target=Math.min(1,magnitude)*topSpeed*(floating||water?current:1);
        stride=target===0?0:stride+Math.max(-36*STEP,Math.min(30*STEP,target-stride));
        const scale=magnitude?stride*STEP/magnitude:0;
        let x=direction[0]*scale,z=direction[1]*scale;
        // Coming up beneath an island, the wind carries the pet out from under its rock.
        if(isles&&!grounded)for(const [ix,iz,r] of isles){
          const dx=p.x-ix,dz=p.z-iz,d=Math.hypot(dx,dz)||1,floor=ground(ix,iz),under=(floor-footY)/(r*1.02+4.5);
          if(under>.03&&under<1&&d<r*(1.04-under**1.55)+(balloon?3.6:1.2)){x+=dx/d*6.5*STEP;z+=dz/d*6.5*STEP;}
        }
        if((x||z)&&!canStep(p.x+x,p.z+z)) {
          // Slide smoothly along the wet-sand contour instead of hard-halting.
          if(x&&canStep(p.x+x,p.z))z=0;
          else if(z&&canStep(p.x,p.z+z))x=0;
          else {x=0;z=0;}
        }
        if(!grounded && canFly && flyHold && (flying || airTime>=.15 || fall<=2.2)) {
          flying=true;
          flapTimer=Math.max(flapTimer,.12);
        }
        const terrainY=ground(p.x,p.z);
        const overWater=terrainY<gate&&!(stones.size&&onStone(p.x,p.z,radius+.05));
        if(floating){
          const reach=Math.hypot(x,z);
          // In the shallows the bed rises to meet the paws: wade up it.
          const shelf=reach?Math.max(bed(p.x,p.z),bed(p.x+x/reach*.5,p.z+z/reach*.5)):bed(p.x,p.z);
          fall=Math.max(-2,Math.min(2,(Math.max(FLOAT_Y,Math.min(shelf,.3)+.06)-footY)*6));
          if(bed(p.x,p.z)>=GATE-.02){floating=false;fall=0;}
          else if(reach){
            // Out of the water where the bank is low enough; a steep one takes a hop.
            const bank=Math.max(ground(p.x+x/reach*.9,p.z+z/reach*.9),stoneAhead(p.x,p.z,x/reach,z/reach));
            if(bank>GATE&&bank<2.4){floating=false;hopping=true;grounded=false;fall=Math.sqrt(2*GRAVITY*(bank-footY+.45));airTime=.1;}
          }
        } else if(flying){
          const ceiling=topY;
          if(flyHold){
            const headroom=Math.max(0,ceiling-footY);
            const targetClimb=headroom<.25?0:FLY_HOLD_CLIMB*Math.min(1,headroom/3.2);
            fall+=Math.max(-10*STEP,Math.min(FLY_HOLD_ACCEL*STEP,targetClimb*(balloon?BALLOON.climb/FLY_HOLD_CLIMB:1)-fall));
          } else if(water) {
            // A dive loses its way gently in the water.
            fall+=(SWIM_SINK-fall)*(fall<SWIM_SINK?.022:.05);
          } else {
            const glideTerminal=balloon?BALLOON.sink:magnitude>.1?GLIDE_MAX_FALL:GLIDE_IDLE_FALL;
            fall=Math.max(glideTerminal,fall-GLIDE_GRAVITY*STEP);
          }
          // A balloon cannot dive: the sea breeze holds it above the waves.
          if(balloon && overWater && footY<FLY_SEA_BREEZE_Y){
            fall=Math.max(fall,1.7+(FLY_SEA_BREEZE_Y-footY)*3.2);
            flapTimer=Math.max(flapTimer,.12);
          }
          if(footY>=ceiling && fall>0)fall=0;
        } else {
          fall=Math.max(-14,fall-GRAVITY*STEP);
        }
        // A hop that fell short of the bank goes back to swimming, not under.
        if(hopping&&fall<0&&footY<FLOAT_Y+.1&&bed(p.x,p.z)<GATE){hopping=false;floating=true;}
        const rising=fall>0&&!floating;
        setSnap(grounded&&!rising&&!flying);
        const dy=rising||floating?fall*STEP:fall*STEP-(flying?.004:.024);
        controller.computeColliderMovement(avatar,{x,y:dy,z});
        let m:{x:number;y:number;z:number}=controller.computedMovement();
        if(lift){
          setSnap(false);
          controller.computeColliderMovement(avatar,{x,y:Math.max(-.04,Math.min(.04,lift.top-footY)),z});
          m=controller.computedMovement();
          const under=floorBelow(p.x+m.x,footY+.3,p.z+m.z,.5);
          if(!(x||z)||rising||--lift.left<0||under!==undefined&&under>lift.top-.08){lift=undefined;setSnap(true);}
        } else
        // Pressing down holds a short-legged pet back on a slope. When it hardly moves, try a light touch
        // and keep whichever step goes further: the snap still holds its paws to the floor.
        // (A broad pet wedged against a lip no longer counts as grounded, though the floor is right there.)
        if(!rising&&!flying&&!floating&&(x||z)&&Math.hypot(m.x,m.z)<.75*Math.hypot(x,z)&&(grounded||floorBelow(p.x,footY+.2,p.z,.3)!==undefined)){
          controller.computeColliderMovement(avatar,{x,y:-.003,z});
          const light=controller.computedMovement();
          if(Math.hypot(light.x,light.z)>Math.hypot(m.x,m.z))m=light;
          else controller.computeColliderMovement(avatar,{x,y:dy,z});
          // Autostep needs more pace than a short-legged pet has. Caught on a lip in the floor, it
          // is lifted level with the top and carried on until that floor is beneath it. Against a lip it
          // rocks to and fro, so judge the headway over several steps, not one.
          const wanted=Math.hypot(x,z);
          headway+=((m.x*x+m.z*z)/(wanted*wanted)-headway)*.12;
          if(headway<.35&&!water&&!hopping&&(stones.size&&onStone(p.x,p.z,.5)||steepAhead(p.x,p.z,x/wanted,z/wanted,footY))){
            // A bank too steep to walk takes a hop, from a stepping stone or the foot of it, as it does from the water.
            const stone=stoneAhead(p.x,p.z,x/wanted,z/wanted),bank=Math.max(ground(p.x+x/wanted*1.1,p.z+z/wanted*1.1),ground(p.x+x/wanted*1.7,p.z+z/wanted*1.7),stone);
            if((bank>footY+.3||stone>footY+.02)&&bank<footY+2.6){hopping=true;grounded=false;fall=Math.sqrt(2*GRAVITY*(bank-footY+.45));airTime=.1;headway=1;m={x:0,y:fall*STEP,z:0};}
          } else if(headway<.2){
            let floorOnly=true;
            for(let i=0;floorOnly&&i<controller.numComputedCollisions();i++){
              const hit=controller.computedCollision(i)?.collider;
              if(hit&&!isFloor(hit))floorOnly=false;
            }
            const reach=radius+.12,top=floorOnly?floorBelow(p.x+x/wanted*reach,footY+.5,p.z+z/wanted*reach,.6):undefined;
            if(top!==undefined&&top-footY>.02&&top-footY<.28){lift={top:top+.03,left:90};headway=1;}
          }
        } else headway=1;
        if(rising && m.y<fall*STEP*.25)fall=0;
        const onFloor=fall<=0 && !floating && !overWater && (!!lift || controller.computedGrounded());
        if(onFloor){
          fall=0;grounded=true;flying=false;hopping=false;flapTimer=0;airTime=0;coyote=.11;
          setSnap(true);
          if(jumpQueue>0)launch();
        } else {
          airTime+=STEP;
          coyote=Math.max(0,coyote-STEP);
          if(airTime>.08||rising||flying)grounded=false;
        }
        body.setNextKinematicTranslation({x:p.x+m.x,y:p.y+m.y,z:p.z+m.z});
        world.step();
        const distance=Math.hypot(m.x,m.z);
        travelled+=distance;
        netX+=m.x;netZ+=m.z;
        steps++;
      }
      if(steps>0){
        const windowTime=steps*STEP;
        speed=magnitude>0?travelled/windowTime:0;
        if(Math.hypot(netX,netZ)>.22*windowTime)heading=Math.atan2(netX,netZ);
      }
      return travelled;
    },
    visibility(subject:Vector3,eye:Vector3) {
      const dx=eye.x-subject.x,dy=eye.y-subject.y,dz=eye.z-subject.z,length=Math.hypot(dx,dy,dz);
      if(length<.1)return 1;
      const direction={x:dx/length,y:dy/length,z:dz/length};
      // Buildings/walls block camera at any distance; floor/stair/terrain trimeshes only block
      // once clear of the pet's immediate step zone so climbing stairs or slopes never flashes forward.
      const isWallBlocker=(c:RAPIER.Collider)=>!noCamera.has(c.handle)&&!supports.has(c.handle);
      const isFloorBlocker=(c:RAPIER.Collider)=>!noCamera.has(c.handle)&&supports.has(c.handle);
      const wallHit=world.castShape(subject,rotation,direction,cameraProbe,.06,length,false,undefined,undefined,avatar,body,isWallBlocker);
      const skip=Math.min(length*.30,.80);
      const floorStart={x:subject.x+direction.x*skip,y:subject.y+direction.y*skip,z:subject.z+direction.z*skip};
      const floorHit=length>skip+.15
        ? world.castShape(floorStart,rotation,direction,cameraProbe,.06,length-skip,false,undefined,undefined,avatar,body,isFloorBlocker)
        : null;
      const wallDist=wallHit&&wallHit.time_of_impact>.02?wallHit.time_of_impact:Infinity;
      const floorDist=floorHit&&floorHit.time_of_impact>.02?skip+floorHit.time_of_impact:Infinity;
      const nearest=Math.min(wallDist,floorDist);
      return Number.isFinite(nearest) ? Math.max(.32,(nearest-.10)/length) : 1;
    },
    // Used only while a streamed world is private, before place() steps it.
    addSurface,
    addObstacle(box: IslandCollider) {
      cachedSupportX=Infinity;
      addObstacle(box);
    },
    removeObstacle(box: IslandCollider) {
      cachedSupportX=Infinity;
      const collider=staticObstacles.get(box);
      if(!collider)return;
      supports.delete(collider.handle);
      noCamera.delete(collider.handle);
      staticObstacles.delete(box);
      world.removeCollider(collider, false);
    },
    /** A stone risen out of the water, to walk on. */
    addStone(id:string,x:number,z:number,r:number,top:number) {
      this.removeStone(id);
      const box:IslandCollider={x,z,y:top-1,w:r*2,d:r*2,h:2,yaw:0,shape:'round',walkable:true,noCamera:true};
      stones.set(id,{x,z,r,top,box});addObstacle(box);cachedSupportX=Infinity;
    },
    removeStone(id:string) {
      const stone=stones.get(id);if(!stone)return;
      stones.delete(id);this.removeObstacle(stone.box);
    },
    moveDynamic(id:string,x:number,y:number,z:number) {
      const entry=dynamicBodies.get(id);
      if(entry)entry.body.setNextKinematicTranslation({x,y:y+entry.halfH,z});
    },
    teleport(x:number,z:number) {
      const y=ground(x,z);
      body.setTranslation({x,y:y+CENTER+.05,z},true);body.setNextKinematicTranslation({x,y:y+CENTER+.05,z});
      fall=0;flying=false;floating=false;backlog=0;stride=0;previous={x,y:y+.05,z};cachedSupportX=Infinity;world.step();
    },
    release(){world.removeCharacterController(controller);world.free();},
  };
}
