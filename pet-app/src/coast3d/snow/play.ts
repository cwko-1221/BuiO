import * as T from 'three';
import type { createMovement } from '../movement';
import type { Point } from '../island';
import type { IslandCollider } from '../world';
import type { Blocks } from '../rides/driver';
import type { SnowCountry } from './country';
import { Glider, LiftSeat, SKIS, type SnowWorld } from './glide';
import { Herd } from './herd';
import { onRun, RUNS, snowEdge } from './lie';
import { SnowRace, type RaceHost } from './race';
import { BALLS, FACES, HATS, HEIGHTS, SCARVES, Snowmen, type SnowmanRow } from './snowmen';
import { MARK } from './weather';
import './snow.css';

type Walk=ReturnType<typeof createMovement>;
export type SnowHost={
  t(zh:string,en:string):string;
  say(text:string,ms?:number):void;
  hint(id:string,text:string):void;
  /** The pet's own legs in the town. */
  walk():Walk;
  /** Broad pets wear their skis further apart and push a ball from further back. */
  radius:number;
  /** How far it reaches behind its own middle. */
  back():number;
  height:number;
  reduced:boolean;
  ownName:string;
  look(at?:{x:number;y:number;z:number},pitch?:number,reach?:number,share?:number,way?:number):void;
  camera(reach:number):void;
  /** Put the pet down somewhere, its camera with it. */
  set(x:number,y:number,z:number):void;
  /** Tell the class of a snowman; answers with its number, or nothing without a connection. */
  tell(row:Omit<SnowmanRow,'id'|'name'>):Promise<number|undefined>;
  stopped():void;
  shadows():void;
  pop(level:number):void;
  /** The pupil has finished a snowman. */
  built?():void;
};
type Ball={mesh:T.Mesh;r:number;roll:T.Quaternion;x:number;y:number;z:number};
const BEST='moonbay-dragon-run-best-v2',GROW=.052,UP=new T.Vector3(0,1,0);

/** What one does in the Snow Kingdom on one's own paws: skis, the chair lift, a timed run, and building a snowman. */
export class SnowPlay {
  readonly crowd:Snowmen;
  readonly world:SnowWorld;
  mover?:Glider|LiftSeat;
  private readonly skis:Herd;
  readonly race:SnowRace;
  private readonly skiers=new Map<number,{x:number;y:number;z:number;yaw:number;speed:number;seen:number;lean:number}>();
  private ball?:Ball;
  /** The snowman being built: which ball is next, and where it stands once the first is down. */
  private building?:{key:string;row?:SnowmanRow;next:number};
  private dressing=false;
  private timed?:{from:number;gates:number;passed:number;last:number;lost:number};
  private readonly gateAt:{s:number;x:number;z:number;nx:number;nz:number}[];
  private readonly tools:HTMLElement;private readonly hud:HTMLElement;private readonly panel:HTMLElement;private readonly label:HTMLElement;
  private toolKey='';private hudText='';
  private readonly obstacles=new Map<string,{box:IslandCollider;walk:Walk}>();
  private readonly pose=new T.Object3D();private readonly normal=new T.Vector3();private readonly turn=new T.Quaternion();private readonly axis=new T.Vector3();
  constructor(root:HTMLElement,readonly country:SnowCountry,private readonly host:SnowHost,private readonly blocks:Blocks,private readonly parked:()=>readonly {at:Point;busy:boolean}[],racing:RaceHost) {
    this.crowd=new Snowmen(country);
    this.world={ground:country.ground,slope:(x,z)=>{
      const g=(px:number,pz:number)=>Math.max(0,country.ground(px,pz)),r=.9;return [(g(x+r,z)-g(x-r,z))/(2*r),(g(x,z+r)-g(x,z-r))/(2*r)];
    },hit:(x,z,r,low,high)=>{
      let best=this.blocks.hit(x,z,r,low,high),deep=best?Math.hypot(...best):0;
      const round=(ox:number,oz:number,or:number)=>{const dx=x-ox,dz=z-oz,d=Math.hypot(dx,dz)||.01,into=or+r-d;if(into>deep){deep=into;best=[dx/d*into,dz/d*into];}};
      for(const row of this.crowd.rows.values())round(row.at[0],row.at[2],.5);
      for(const p of this.parked())if(!p.busy)round(p.at[0],p.at[1],.95);
      return best;
    }};
    this.skis=new Herd(country.kit,'ski',country.finishes!,48);country.group.add(this.skis.group);
    this.race=new SnowRace(root,country,racing);
    this.gateAt=country.gates.map(g=>({s:onRun(RUNS[0],g.x,g.z)!.s,x:g.x,z:g.z,nx:Math.cos(g.yaw),nz:-Math.sin(g.yaw)}));
    this.tools=document.createElement('div');this.tools.className='coast3d-snow-tools';this.tools.hidden=true;this.tools.setAttribute('role','group');this.tools.setAttribute('aria-label',host.t('雪地玩意','In the snow'));
    this.hud=document.createElement('span');this.hud.className='coast3d-snow-hud';this.hud.hidden=true;
    this.label=document.createElement('span');this.label.className='coast3d-ride-label coast3d-snowman-label';this.label.hidden=true;
    this.panel=document.createElement('section');this.panel.className='coast3d-snow-dress';this.panel.hidden=true;this.panel.setAttribute('aria-label',host.t('打扮雪人','Dress the snowman'));
    root.append(this.tools,this.hud,this.label,this.panel);
    this.tools.addEventListener('click',e=>{const act=(e.target as HTMLElement).closest<HTMLElement>('[data-snow]')?.dataset.snow;if(act){this.act(act);(document.activeElement as HTMLElement|null)?.blur?.();}});
    this.panel.addEventListener('click',e=>{const b=(e.target as HTMLElement).closest<HTMLElement>('[data-part]');if(b)this.dress(b.dataset.part!,Number(b.dataset.value??0));});
    for(const el of [this.tools,this.panel])for(const name of ['pointerdown','touchstart'])el.addEventListener(name,e=>e.stopPropagation(),{passive:true});
    this.crowd.onChange=()=>this.standFirm();
  }
  private t(zh:string,en:string){return this.host.t(zh,en);}

  // ---- what there is to press
  /** The snowman still in this pupil's paws, which the server's list must not replace. */
  get ownKey(){return this.building?.key;}
  get onSkis(){return this.mover instanceof Glider;}
  get onLift(){return this.mover instanceof LiftSeat;}
  /** No running while a ball is being rolled, nor flying. */
  get rolling(){return !!this.ball;}
  get busy(){return !!this.ball||this.dressing||!!this.mover;}
  act(what:string) {
    if(what==='ski')this.onSkis?this.takeOff():this.putOn();
    else if(what==='lift')this.board();
    else if(what==='snowman')this.begin();
    else if(what==='place')this.put();
    else if(what==='stop')this.giveUp();
    else if(what.startsWith('race-'))this.race.act(what);
  }
  /** Keys: G for skis, B for the snowman, C for the lift. */
  key(code:string) {
    if(this.tools.hidden)return false;
    const racing=code==='KeyB'?['race-sit','race-start'].find(a=>this.tools.querySelector(`[data-snow="${a}"]:not([disabled])`)):undefined;
    if(racing){this.act(racing);return true;}
    const act=code==='KeyG'?'ski':code==='KeyB'?(this.ball?'place':'snowman'):code==='KeyC'?'lift':'';
    const button=act&&this.tools.querySelector<HTMLButtonElement>(`[data-snow="${act}"]:not([disabled])`);
    if(!button)return false;
    this.act(act);return true;
  }
  private buttons(p:{x:number;y:number;z:number},free:boolean,grounded:boolean,riding:boolean) {
    const {country}=this,snowy=country.snowy(p.x,p.z),list:[string,string,string,boolean][]=riding?this.race.buttons(p):[];
    if(free&&!this.dressing){
      if(this.ball){
        const full=this.ball.r>=BALLS[this.building!.next]-.004,near=this.nearBase(p);
        const percent=Math.round(Math.min(1,(this.ball.r-.14)/(BALLS[this.building!.next]-.14))*100);
        list.push(['place','⛄',!full?this.t(`滾大雪球 ${percent}%`,`Roll it bigger ${percent}%`):this.building!.next===0?this.t('放好雪球','Set it down'):near?this.t(this.building!.next===1?'疊上身體':'放上頭',this.building!.next===1?'Lift on the body':'Put on the head'):this.t('推回雪人旁邊','Bring it back'),full&&(this.building!.next===0||near)]);
        list.push(['stop','✕',this.t('不堆了','Stop'),true]);
      } else if(this.onSkis){
        if(this.atLift(p))list.push(['lift','🚡',this.t('坐吊椅上山','Ride the lift'),true]);
        list.push(['ski','🎿',this.t('脫下滑雪板','Skis off'),grounded]);
      } else if(!this.mover){
        if(this.atLift(p))list.push(['lift','🚡',this.t('坐吊椅上山','Ride the lift'),true]);
        if(snowy){list.push(['ski','🎿',this.t('滑雪','Ski'),grounded]);list.push(['snowman','⛄',this.t('堆雪人','Snowman'),grounded]);}
      }
    }
    const key=list.map(b=>b.join('|')).join('/');
    if(key===this.toolKey)return;
    this.toolKey=key;this.tools.hidden=!list.length;
    this.tools.innerHTML=list.map(([act,icon,text,on])=>`<button type="button" data-snow="${act}"${on?'':' disabled'}><b aria-hidden="true">${icon}</b><span>${text}</span></button>`).join('');
  }

  // ---- skis and the lift
  private putOn(speed=0) {
    const walk=this.host.walk(),p=walk.position(),{heading}=walk.motion();
    this.mover=new Glider(walk,{x:p.x,y:this.country.ground(p.x,p.z),z:p.z,yaw:heading,speed},this.world,SKIS,(x,z)=>x>287&&snowEdge(x,z)>.5);
    this.host.camera(1.12);
    this.host.hint('skis',this.t('穿好滑雪板！面向山下就會自己滑，左右轉彎，拉後煞停，按住「跑步」蹲低加速，還可以跳。坐吊椅到山頂，就能挑戰雪龍道！','Skis on! Point downhill and off you go. Steer left and right, pull back to brake, hold Run to tuck, and jump too. Take the lift to the summit for the Dragon Run!'));
  }
  takeOff() {
    const m=this.mover;if(!m)return;
    const p=m.position();this.mover=undefined;this.endRace();this.host.camera(1);
    this.host.walk().place(p.x,this.country.ground(p.x,p.z)+.05,p.z,{});this.country.trails?.lift('me');this.host.stopped();
  }
  private atLift(p:{x:number;y:number;z:number}){const m=this.country.lift.masts[0];return Math.hypot(p.x-m.x,p.z-m.z)<5.4&&Math.abs(p.y-this.country.ground(m.x,m.z))<2.5;}
  private hadSkis=false;
  private board() {
    if(this.ball||this.onLift)return;
    const {lift}=this.country,a=lift.masts[0],b=lift.masts[1],yaw=Math.atan2(b.x-a.x,b.z-a.z);
    this.hadSkis=this.onSkis;this.endRace();
    // Beneath the cable that goes up, a step out from the wheel.
    const x=a.x-Math.cos(yaw)*lift.gauge+Math.sin(yaw)*1.4,z=a.z+Math.sin(yaw)*lift.gauge+Math.cos(yaw)*1.4,y=this.country.ground(x,z);
    this.host.set(x,y+.04,z);
    const seat=this.mover=new LiftSeat(this.host.walk(),this.country,{x,y,z,yaw},this.host.back());this.host.camera(.86);
    this.host.say(seat.wait>1?this.t('下一張吊椅快到了，坐穩啊！','The next chair is nearly here. Sit tight!'):this.t('坐穩了，上山去！','Hold on, up we go!'),2600);
  }
  private alight() {
    const run=RUNS[0].path,to=run[2];
    this.mover=undefined;
    const x=run[0].x-3.4,z=run[0].z-1.6,y=this.country.ground(x,z);
    this.host.set(x,y+.05,z);this.host.walk().turnTo(to.x,to.z);this.host.camera(1);
    if(this.hadSkis)this.putOn();
    this.host.say(this.hadSkis?this.t('到山頂了！穿過綠色起點門，就開始計時。','The summit! The clock starts at the green arch.'):this.t('到山頂了！穿上滑雪板，沿雪龍道滑下去吧。','The summit! Put on your skis and take the Dragon Run down.'),4200);
  }

  // ---- the timed run
  private endRace(){this.timed=undefined;}
  private best(){try{const v=Number(localStorage.getItem(BEST));return v>0?v:undefined;}catch{return undefined;}}
  private timeRun(dt:number,m:Glider,time:number) {
    const p=m.position(),at=onRun(RUNS[0],p.x,p.z),{start,finish}=this.country.arches,race=this.timed;
    if(!race){
      if(at&&m.speed>1&&at.s>=start.s&&at.s<start.s+3&&this.before!==undefined&&this.before<start.s&&Math.abs(at.side)<6.2){
        this.timed={from:time,gates:0,passed:0,last:at.s,lost:0};this.host.pop(.6);this.host.say(this.t('開始！穿過紅藍旗門，衝向終點！','Go! Through the red and blue gates to the finish!'),1800);
      }
      this.before=at?.s;return;
    }
    this.before=at?.s;
    if(!at||Math.abs(at.side)>RUNS[0].width*.95){race.lost+=dt;if(race.lost>5){this.endRace();this.host.say(this.t('離開了雪龍道，計時取消。返回山頂可以再試！','Off the Dragon Run: the clock has stopped. Try again from the summit!'),2800);}return;}
    race.lost=0;
    while(race.passed<this.gateAt.length&&at.s>=this.gateAt[race.passed].s){
      const g=this.gateAt[race.passed++];if(Math.abs((p.x-g.x)*g.nx+(p.z-g.z)*g.nz)<2.75){race.gates++;this.host.pop(.35);}
    }
    if(at.s<finish.s)return;
    const seconds=(time-race.from)/1000,missed=this.gateAt.length-race.gates,total=seconds+missed*2,before=this.best(),record=before===undefined||total<before;
    if(record)try{localStorage.setItem(BEST,total.toFixed(2));}catch{/* nowhere to keep it */}
    this.endRace();this.host.pop(1);
    this.host.say(this.t(`🏁 完成雪龍道！${seconds.toFixed(1)} 秒，旗門 ${this.gateAt.length-missed}/${this.gateAt.length}${missed?`（加 ${missed*2} 秒，共 ${total.toFixed(1)} 秒）`:'，全部通過！'}${record?' 🏅 個人最佳！':`　個人最佳 ${before!.toFixed(1)} 秒`}`,
      `🏁 Dragon Run done! ${seconds.toFixed(1)} s, gates ${this.gateAt.length-missed}/${this.gateAt.length}${missed?` (+${missed*2} s, ${total.toFixed(1)} s in all)`:', every one!'}${record?' 🏅 Your best!':` Your best: ${before!.toFixed(1)} s`}`),6500);
  }
  private before?:number;
  private showHud(time:number) {
    const r=this.timed,text=r?`⏱ ${((time-r.from)/1000).toFixed(1)}　🚩 ${r.gates}/${this.gateAt.length}`:this.mover instanceof LiftSeat&&!this.mover.riding?this.t(`🚡 吊椅 ${Math.ceil(this.mover.wait)} 秒後到`,`🚡 Chair in ${Math.ceil(this.mover.wait)} s`):'';
    if(text===this.hudText)return;
    this.hudText=text;this.hud.textContent=text;this.hud.hidden=!text;
  }

  // ---- the snowman
  private begin() {
    if(this.busy)return;
    this.building={key:'own',next:0};this.newBall();
    this.host.hint('snowman',this.t('向前走，把雪球愈滾愈大！第一個做底，第二個做身體，第三個做頭。','Walk forward and the snowball grows! The first is the base, the second the body, the third the head.'));
  }
  private newBall() {
    const {country}=this,mesh=new T.Mesh(country.kit.get('ball')![0].geometry,country.finishes!.kinds.get('snow')!);
    mesh.name='snowball';mesh.castShadow=true;mesh.receiveShadow=true;mesh.matrixAutoUpdate=true;country.group.add(mesh);
    this.ball={mesh,r:.14,roll:new T.Quaternion(),x:NaN,y:0,z:0};
  }
  private dropBall(){this.ball?.mesh.removeFromParent();this.ball=undefined;this.country.trails?.lift('ball');}
  private nearBase(p:{x:number;z:number}){const at=this.building?.row?.at;return !!at&&Math.hypot(at[0]-p.x,at[2]-p.z)<2.9;}
  private push(dt:number,p:{x:number;y:number;z:number},heading:number,moved:number) {
    const b=this.ball;if(!b)return;
    const {country}=this,want=BALLS[this.building!.next],reach=this.host.radius+b.r+.10,first=Number.isNaN(b.x);
    const tx=p.x+Math.sin(heading)*reach,tz=p.z+Math.cos(heading)*reach,ease=first?1:1-Math.exp(-dt*14),fromX=first?tx:b.x,fromZ=first?tz:b.z;
    b.x=fromX+(tx-fromX)*ease;b.z=fromZ+(tz-fromZ)*ease;
    const dx=b.x-fromX,dz=b.z-fromZ,far=Math.hypot(dx,dz);
    if(far>1e-4){b.roll.premultiply(this.turn.setFromAxisAngle(this.axis.set(dz/far,0,-dx/far),far/b.r));}
    if(moved>0&&b.r<want&&country.snowy(b.x,b.z)){
      b.r=Math.min(want,b.r+Math.min(far,moved*1.5)*GROW);
      country.trails?.press('ball',MARK.ball,b.x,b.z,b.r*1.5);
      if(b.r>=want){this.host.pop(.5);if(this.building!.next)this.host.say(this.t('夠大了！推回雪人旁邊，疊上去吧。','Big enough! Push it back to your snowman and lift it on.'),2600);}
    }
    b.y=Math.max(country.ground(b.x,b.z),p.y-.6)+b.r*.92;
    b.mesh.position.set(b.x,b.y,b.z);b.mesh.quaternion.copy(b.roll);b.mesh.scale.setScalar(b.r);
  }
  private put() {
    const b=this.ball,make=this.building;if(!b||!make||b.r<BALLS[make.next]-.004)return;
    const p=this.host.walk().position();
    if(make.next===0){
      if(!this.country.snowy(b.x,b.z)||this.world.hit(b.x,b.z,.5,b.y-.2,b.y+.8)||[...this.crowd.rows.values()].some(r=>Math.hypot(r.at[0]-b.x,r.at[2]-b.z)<1.7)){this.host.say(this.t('這裡不夠位置，換個空曠的雪地吧！','Not enough room here. Find some open snow!'),2200);return;}
      const y=this.country.ground(b.x,b.z);
      make.row={id:0,name:this.host.ownName,at:[b.x,y,b.z,Math.atan2(p.x-b.x,p.z-b.z)],stage:1,look:[0,0,0]};
    } else {
      if(!this.nearBase(p))return;
      make.row={...make.row!,stage:make.next+1};
    }
    this.crowd.set(make.key,make.row,{x:b.x,y:b.y,z:b.z});
    this.dropBall();this.host.pop(.8);this.puff(make.row.at,HEIGHTS[make.next]);void this.share(make);
    make.next++;
    if(make.next<3){this.newBall();this.host.say(make.next===1?this.t('底部完成！再滾一個中雪球做身體。','The base is done! Now roll one for the body.'):this.t('身體完成！最後滾一個小雪球做頭。','Body on! One last small ball for the head.'),2800);}
    else this.startDressing();
  }
  private puff(at:readonly number[],up:number){for(let k=0;k<7;k++){const a=k/7*Math.PI*2;this.country.spray?.throw(at[0]+Math.cos(a)*.35,at[1]+up*.6,at[2]+Math.sin(a)*.35,Math.cos(a)*1.4,1.1,Math.sin(a)*1.4,.13);}}
  /** The server's number for it comes with the first answer; until then it goes by a name of its own. */
  private async share(make:NonNullable<SnowPlay['building']>) {
    const row=make.row!,id=await this.host.tell({at:row.at,stage:row.stage,look:row.look});
    if(id===undefined||make.key!=='own'||!make.row)return;
    make.row={...make.row,id};this.crowd.remove('own');make.key=String(id);this.crowd.set(make.key,make.row);
  }
  private giveUp() {
    const make=this.building;this.dropBall();this.building=undefined;
    if(make?.row){this.crowd.remove(make.key);void this.host.tell({at:make.row.at,stage:0,look:make.row.look});}
  }
  private startDressing() {
    const row=this.building!.row!,[x,y,z]=row.at,p=this.host.walk().position();
    // Seen from a little to one side of the pet, and the snowman turned to look that way.
    const way=Math.atan2(x-p.x,z-p.z)+.72;row.at=[x,y,z,Math.round(Math.atan2(-Math.sin(way),-Math.cos(way))*100)/100];
    this.dressing=true;row.stage=4;row.look=[Math.floor(Math.random()*HATS),Math.floor(Math.random()*SCARVES.length),0];this.building!.row={...row};
    this.crowd.set(this.building!.key,this.building!.row);
    const pick=(part:string,title:string,faces:readonly string[])=>`<div class="row" role="group" aria-label="${title}"><i>${title}</i>${faces.map((face,i)=>`<button type="button" data-part="${part}" data-value="${i}" aria-pressed="${row.look[part==='hat'?0:part==='scarf'?1:2]===i}">${face}</button>`).join('')}</div>`;
    this.panel.innerHTML=`<strong>⛄ ${this.t('打扮你的雪人','Dress your snowman')}</strong>`
      +pick('hat',this.t('帽子','Hat'),['🎩','🧶','🎅','👒','👑'])+pick('scarf',this.t('頸巾','Scarf'),SCARVES.map(c=>`<em style="background:#${c.toString(16).padStart(6,'0')}"></em>`))+pick('face',this.t('表情','Face'),['😊','😮','😉'].slice(0,FACES))
      +`<button type="button" class="done" data-part="done">${this.t('完成！','Done!')}</button>`;
    this.panel.hidden=false;
    // On a phone held upright the choices cover the lower half: the snowman goes above them.
    const upright=innerWidth<innerHeight;
    this.host.look({x,y:y+(upright?-.55:1.0),z},upright?.18:.13,upright?.92:.60,.86,way);
  }
  private dress(part:string,value:number) {
    const make=this.building;if(!make?.row)return;
    if(part==='done'){this.finish();return;}
    const look=[...make.row.look] as SnowmanRow['look'];look[part==='hat'?0:part==='scarf'?1:2]=value;
    make.row={...make.row,look};this.crowd.set(make.key,make.row);
    for(const b of this.panel.querySelectorAll<HTMLElement>(`[data-part="${part}"]`))b.setAttribute('aria-pressed',String(Number(b.dataset.value)===value));
    this.host.pop(.4);
  }
  private finish() {
    const make=this.building;if(!make?.row)return;
    this.dressing=false;this.building=undefined;this.panel.hidden=true;this.host.look();
    void this.share(make);this.host.pop(1);this.puff(make.row.at,2.2);this.host.built?.();
    this.host.say(this.t('雪人完成了！全班同學都會看到它站在這裡。','Your snowman is done! The whole class can see it standing here.'),3600);
  }
  /** Walked round like anything else; the one just put down lets its builder go first. */
  private standFirm() {
    const walk=this.host.walk(),p=walk.position();
    for(const [key,{box,walk:own}] of this.obstacles){const row=this.crowd.rows.get(key);if(!row||Math.abs(row.at[0]-box.x)+Math.abs(row.at[2]-box.z)>.01){own.removeObstacle(box);this.obstacles.delete(key);}}
    for(const [key,row] of this.crowd.rows)if(!this.obstacles.has(key)&&Math.hypot(row.at[0]-p.x,row.at[2]-p.z)>.62+this.host.radius){
      const box:IslandCollider={x:row.at[0],z:row.at[2],y:row.at[1]+.9,w:1.0,d:1.0,h:1.8,yaw:0,shape:'round',noCamera:true};walk.addObstacle(box);this.obstacles.set(key,{box,walk});
    }
    this.host.shadows();
  }

  // ---- every frame
  /** Before the pet moves: `free` while nothing else (a map, a talk, a ride) has the player's hands. */
  update(time:number,dt:number,p:{x:number;y:number;z:number},motion:{heading:number;speed:number;grounded:boolean},free:boolean,here:boolean,riding=false) {
    this.race.update(time,dt);
    if(!here&&!this.mover){if(this.ball||this.dressing){this.panel.hidden=true;if(this.dressing)this.finish();else this.giveUp();}this.buttons(p,false,false,false);this.label.hidden=true;this.showHud(time);return;}
    this.buttons(p,free,motion.grounded,riding);
    if(this.ball)this.push(dt,p,motion.heading,motion.speed*dt);
    const m=this.mover;
    if(m instanceof LiftSeat){if(m.done)this.alight();}
    else if(m){
      this.timeRun(dt,m,time);
      const s=Math.sin(m.yaw),c=Math.cos(m.yaw);
      if(!m.airborne&&this.country.snowy(p.x,p.z)){
        if(m.speed>.5)this.country.trails?.press('me',MARK.ski,p.x,p.z);
        if(m.speed>3&&m.carve>.30&&Math.random()<dt*(30+m.carve*70))this.country.spray?.throw(p.x-s*.5,p.y,p.z-c*.5,-s*1.2+c*Math.sign(m.lean)*2.2,1.2+m.carve,-c*1.2-s*Math.sign(m.lean)*2.2,.14+.06*m.carve,2);
      } else this.country.trails?.lift('me');
      if(m.landed>3){this.country.spray?.throw(p.x,p.y,p.z,0,1.8,0,.2,Math.min(14,Math.round(m.landed*2)));this.host.pop(.5);}
      if(m.bumped)this.host.pop(.7);
      m.landed=m.bumped=0;
    } else if(motion.grounded&&motion.speed>.4&&this.country.snowy(p.x,p.z))this.country.trails?.press('me',MARK.paw,p.x,p.z);
    if(this.obstacles.size<this.crowd.rows.size&&!this.crowd.busy)this.standFirmSoon(time);
    this.crowd.update(dt);this.showHud(time);
  }
  private triedAt=0;
  private standFirmSoon(time:number){if(time-this.triedAt>400){this.triedAt=time;this.standFirm();}}
  /** A classmate on skis, as of this frame. */
  skier(id:number,x:number,y:number,z:number,yaw:number,speed:number,time:number) {
    let peer=this.skiers.get(id);if(!peer)this.skiers.set(id,peer={x,y,z,yaw,speed,seen:time,lean:0});
    const turned=Math.atan2(Math.sin(yaw-peer.yaw),Math.cos(yaw-peer.yaw));peer.lean+=(T.MathUtils.clamp(-turned*speed*1.2,-.34,.34)-peer.lean)*.12;
    Object.assign(peer,{x,y,z,yaw,speed,seen:time});
    if(speed>.6&&y-this.country.ground(x,z)<.3&&this.country.snowy(x,z))this.country.trails?.press('mate-'+id,MARK.ski,x,z);
    return peer.lean;
  }
  /** Skis under whoever wears them: this pet, then the classmates. */
  draw(time:number,pet:T.Object3D|undefined,foot:{x:number;y:number;z:number}) {
    let n=0;
    const {pose}=this,put=(x:number,y:number,z:number,yaw:number,normal:T.Vector3,lean:number,apart:number)=>{
      for(const side of [-1,1]){
        if(n>=48)return;
        pose.quaternion.setFromUnitVectors(UP,normal).multiply(this.turn.setFromAxisAngle(UP,yaw)).multiply(this.turn.setFromAxisAngle(this.axis.set(0,0,1),lean));
        pose.position.set(side*apart,.005,0).applyQuaternion(pose.quaternion);pose.position.x+=x;pose.position.y+=y;pose.position.z+=z;pose.scale.setScalar(1);
        pose.updateMatrix();this.skis.set(n++,pose.matrix);
      }
    };
    const m=this.mover;
    if(m instanceof Glider&&pet){
      const {normal}=m.support(),lean=m.lean*.55;this.normal.set(normal.x,normal.y,normal.z);if(m.airborne)this.normal.lerp(UP,.5).normalize();
      put(foot.x,foot.y+.012,foot.z,m.yaw,this.normal,lean,Math.max(.13,this.host.radius*.48));
      pet.position.y+=.055;pet.rotation.z=m.lean;
    }
    for(const [id,peer] of this.skiers){
      if(time-peer.seen>600){this.skiers.delete(id);this.country.trails?.lift('mate-'+id);continue;}
      const [gx,gz]=this.country.land!.slope(peer.x,peer.z);this.normal.set(-gx,1,-gz).normalize();if(peer.y-this.country.ground(peer.x,peer.z)>.3)this.normal.copy(UP);
      put(peer.x,peer.y+.012,peer.z,peer.yaw,this.normal,peer.lean*.55,.17);
    }
    this.skis.show(n);
  }
  /** Whose snowman this is, when standing beside it. */
  name(p:{x:number;y:number;z:number},camera:T.Camera,hide:boolean) {
    const row=hide||this.dressing||this.ball?undefined:this.crowd.nearest(p.x,p.z,4.2);
    let gone=!row||row.stage<4;
    if(row&&!gone){
      const q=this.axis.set(row.at[0],row.at[1]+2.75,row.at[2]).project(camera);gone=q.z>1||Math.abs(q.x)>.95||Math.abs(q.y)>.92;
      if(!gone){this.label.style.left=(50+q.x*50).toFixed(2)+'%';this.label.style.top=(50-q.y*50).toFixed(2)+'%';const text='⛄ '+(row.name?this.t(`${row.name}的雪人`,`${row.name}'s snowman`):this.t('雪人','Snowman'));if(this.label.textContent!==text)this.label.textContent=text;}
    }
    if(this.label.hidden!==gone)this.label.hidden=gone;
  }
  /** Something else takes the pet away (home by the map): nothing is left half done. */
  leave(){if(this.ball)this.giveUp();if(this.dressing)this.finish();if(this.mover){this.mover=undefined;this.endRace();this.host.camera(1);}}
  release(){this.ball?.mesh.removeFromParent();this.crowd.release();this.skis.release();this.race.release();for(const el of [this.tools,this.hud,this.panel,this.label])el.remove();}
}
