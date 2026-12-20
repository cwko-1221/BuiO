import * as T from 'three';
import { FADES } from '../fade';
import type { SnowCountry } from './country';
import type { Glider } from './glide';
import { Herd } from './herd';
import { onRun, RUNS } from './lie';

/** The race as the server tells it (server/coast-race.js); `go` is milliseconds until the start, or since it. */
export type RaceView={race:number;phase:'idle'|'count'|'run';go?:number;seats:({id:number;name:string}|null)[];
  racers:{id:number;name:string;seat:number;score:number;checkpoint:number;hits:number;perfects:number;stars:number;time:number|null;place:number|null;out:boolean}[]};
export type RaceAnswer={ok?:boolean;seat?:number;why?:'running'|'full'|'foot';points?:number;score?:number;perfect?:boolean;combo?:number;place?:number;time?:number};
export type RaceAsk=(value:{do:'sit';seat?:number}|{do:'leave'|'start'}|{do:'reach';checkpoint?:number;perfect?:boolean;star?:number;air?:number;finish?:boolean})=>Promise<RaceAnswer|undefined>;
export type RaceHost={
  t(zh:string,en:string):string;say(text:string,ms?:number):void;ask:RaceAsk;self():number|undefined;
  /** The snowmobile this pupil drives, if any, and a way to stand it (and the camera) somewhere at once. */
  sled():Glider|undefined;
  place(x:number,y:number,z:number,yaw:number):void;
  beep(high:boolean):void;pop(level:number):void;chime(step:number):void;reduced:boolean;
};
/** Each seat has a colour, on its lights, in the standings and on the map of who is who. */
export const LANES=['#ff4b3e','#2f8bff','#25c46b','#ffb21f'] as const;
const LANE_COLOURS=LANES.map(c=>new T.Color(c)),DARK=new T.Color(.03,.035,.045),NEXT=new T.Color(1,.72,.16),LATER=new T.Color(.16,.62,1),PASSED=new T.Color(.16,1,.55),LAMP_RED=new T.Color(1,.09,.05),LAMP_GREEN=new T.Color(.1,1,.32);
const STARS=51,REACH=1.55,WIDE=2.9,CENTRE=.95;

/** Four starting seats on the summit, a countdown, checkpoints and stars down the Dragon Run, points and places. */
export class SnowRace {
  view:RaceView={race:0,phase:'idle',seats:[null,null,null,null],racers:[]};
  private goAt=0;
  private readonly seats:Herd;private readonly bars:Herd;private readonly lamps:Herd;private readonly rings:Herd;private readonly stars:Herd;
  private readonly gates:{x:number;y:number;z:number;yaw:number;s:number}[];
  private readonly starAt:{x:number;y:number;z:number;s:number}[]=[];
  private readonly gone=new Set<number>();
  private raised=0;private lampKey='';private ringKey='';
  /** In a seat: which, and how far the snowmobile has rolled into it. */
  private docked?:{seat:number;t:number;from:{x:number;z:number;yaw:number}};
  private busy=false;
  private racing=false;private next=0;private streak=0;private before?:number;private lost=0;private airFrom=0;private counted=9;private home=false;
  private readonly hud:HTMLElement;private readonly big:HTMLElement;private readonly table:HTMLElement;private readonly sheet:HTMLElement;private readonly pops:HTMLElement;
  private hudKey='';private tableKey='';private shown=0;
  private readonly pose=new T.Object3D();
  constructor(root:HTMLElement,private readonly country:SnowCountry,private readonly host:RaceHost) {
    const {kit,finishes}=country,f=finishes!,seats=country.seats;
    this.seats=new Herd(kit,'seat',f,4,true);this.bars=new Herd(kit,'seat-bar',f,4,true);this.lamps=new Herd(kit,'race-lamp',f,5);
    this.rings=new Herd(kit,'checkpoint',f,12);this.stars=new Herd(kit,'star',f,STARS);
    for(const herd of [this.seats,this.bars,this.lamps,this.rings,this.stars])country.group.add(herd.group);
    this.rings.group.visible=this.stars.group.visible=false;
    const {pose}=this;
    seats.forEach((s,i)=>{pose.position.set(s.x,s.y+.02,s.z);pose.rotation.set(0,s.yaw,0);pose.updateMatrix();this.seats.set(i,pose.matrix);this.seats.tint(i,LANE_COLOURS[i]);this.bars.tint(i,LANE_COLOURS[i]);});
    this.seats.show(4,true);this.bars.show(4,true);
    country.lights.forEach((l,i)=>{pose.position.set(l.x,l.y,l.z);pose.rotation.set(0,l.yaw,0);pose.updateMatrix();this.lamps.set(i,pose.matrix);});this.lamps.show(5);
    this.gates=country.gates.map(g=>({...g,y:country.ground(g.x,g.z),s:onRun(RUNS[0],g.x,g.z)!.s}));
    // Three stars between every two checkpoints, on the line from one to the next, swinging out where the run bends.
    for(let k=0;k<this.gates.length-1;k++)for(let j=1;j<=3;j++){
      const a=this.gates[k],b=this.gates[k+1],t=j/4,swing=Math.sin(t*Math.PI)*(k%2?1.5:-1.5),x=a.x+(b.x-a.x)*t+Math.cos(a.yaw)*swing,z=a.z+(b.z-a.z)*t-Math.sin(a.yaw)*swing;
      this.starAt.push({x,y:country.ground(x,z)+.95,z,s:a.s+(b.s-a.s)*t});
    }
    const make=(tag:string,name:string)=>{const el=document.createElement(tag);el.className='coast3d-race-'+name;el.hidden=true;root.append(el);return el;};
    this.hud=make('div','hud');this.big=make('div','count');this.table=make('ol','table');this.pops=make('div','pops');this.pops.hidden=false;this.sheet=make('section','sheet');
    this.big.setAttribute('role','timer');
    this.sheet.addEventListener('click',e=>{const act=(e.target as HTMLElement).closest<HTMLElement>('[data-race]')?.dataset.race;if(act==='again')void this.again();if(act)this.sheet.hidden=true;});
    for(const name of ['pointerdown','touchstart'])this.sheet.addEventListener(name,e=>e.stopPropagation(),{passive:true});
    this.drawBars();this.drawLamps(0);
  }
  private t(zh:string,en:string){return this.host.t(zh,en);}
  private get mine(){const self=this.host.self();return this.view.racers.find(r=>r.id===self);}
  /** Standing in a seat, or racing: nothing else may take the snowmobile's handlebars. */
  get seated(){return !!this.docked;}
  get active(){return this.racing&&!this.home;}

  // ---- what the server says
  apply(view:RaceView,now=performance.now()) {
    const was=this.view;this.view=view;if(view.go!==undefined)this.goAt=now+view.go;
    const self=this.host.self(),mine=view.racers.find(r=>r.id===self);
    if(view.phase==='count'&&(was.phase!=='count'||was.race!==view.race)){
      this.counted=9;this.sheet.hidden=true;
      if(mine&&this.docked){this.racing=true;this.home=false;this.next=0;this.streak=0;this.before=undefined;this.lost=0;this.gone.clear();this.placeStars();}
    }
    // Somebody else's connection, or ours, was lost while we sat there.
    if(this.docked&&view.phase==='idle'&&was.phase==='idle'&&!this.busy&&self!==undefined&&!view.seats.some(s=>s?.id===self))this.docked=undefined;
    if(view.phase==='idle'&&was.phase!=='idle'&&this.racing){this.racing=false;this.docked=undefined;this.rings.group.visible=this.stars.group.visible=false;if(mine)this.results();}
  }
  /** The free seat nearest to somebody, if they are near the start at all. */
  nearSeat(p:{x:number;y:number;z:number},reach=11) {
    let best=-1,least=reach;
    this.country.seats.forEach((s,i)=>{const d=Math.hypot(s.x-p.x,s.z-p.z);if(!this.view.seats[i]&&d<least){least=d;best=i;}});
    return best;
  }
  async sit(seat?:number) {
    const sled=this.host.sled();if(!sled||this.busy||this.docked)return false;
    this.busy=true;const answer=await this.host.ask({do:'sit',seat});this.busy=false;
    const now=this.host.sled();
    if(!answer?.ok||answer.seat===undefined||!now){
      if(answer?.ok)void this.host.ask({do:'leave'});
      this.host.say(answer?.why==='running'?this.t('比賽進行中，等這一場完結就輪到你！','A race is on. Your turn when it ends!'):answer?.why==='full'?this.t('四個起點座都滿了，等下一場吧！','All four seats are taken. Wait for the next race!'):this.t('連線中斷，暫時不能比賽。','No connection just now, so no racing.'),2800);return false;
    }
    const p=now.position();this.docked={seat:answer.seat,t:0,from:{x:p.x,z:p.z,yaw:now.yaw}};now.held=true;this.sheet.hidden=true;this.host.pop(.7);this.host.say(this.t('已入座！','You are in!'),900);return true;
  }
  leave(tell=true) {
    const sled=this.host.sled();if(sled){sled.held=false;sled.racing=false;}
    if(tell&&(this.docked||this.racing))void this.host.ask({do:'leave'});
    this.docked=undefined;this.racing=false;this.rings.group.visible=this.stars.group.visible=false;this.big.hidden=true;
  }
  async start(){if(!this.docked||this.busy)return;this.busy=true;const answer=await this.host.ask({do:'start'});this.busy=false;if(!answer?.ok)this.host.say(this.t('暫時未能開始，再按一次試試。','Could not start just now. Try once more.'),2200);}
  /** Straight back to a seat after a race, snowmobile and all. */
  private async again() {
    if(!this.host.sled())return;
    if(!await this.sit())return;
    const s=this.country.seats[this.docked!.seat];this.docked!.t=1;this.host.place(s.x,s.y,s.z,s.yaw);
  }
  /** What there is to press (play.ts draws the buttons): the action, its picture, its words, and whether it can be pressed. */
  buttons(p:{x:number;y:number;z:number}):[string,string,string,boolean][] {
    if(this.docked&&this.view.phase==='idle')return [['race-start','🏁',this.t('開始比賽','Start the race'),this.docked.t>=1&&!this.busy],['race-leave','✕',this.t('離開起點座','Leave the seat'),true]];
    if(this.racing||this.docked||!this.host.sled())return [];
    if(this.nearSeat(p,13)>=0&&this.view.phase==='idle')return [['race-sit','🏁',this.t('駛入起點座','Into a starting seat'),!this.busy]];
    return [];
  }
  act(what:string){if(what==='race-sit')void this.sit(this.nearSeat(this.host.sled()!.position(),13));else if(what==='race-start')void this.start();else if(what==='race-leave')this.leave();}

  // ---- every frame
  update(time:number,dt:number) {
    const now=performance.now(),{phase}=this.view,until=this.goAt-now,sled=this.host.sled();
    if((this.docked||this.racing)&&!sled)this.leave();
    this.roll(dt,sled);
    if(this.racing&&sled){
      sled.held=phase==='count'||until>0;sled.racing=!this.home;sled.bank??=this.bank;
      if(!sled.held&&this.docked)this.docked=undefined;
      if(!sled.held&&!this.home)this.run(dt,sled);
    }
    this.count(phase,until);
    // Bars lift at the start, and come down once the seats wait for somebody again.
    const want=phase==='run'||phase==='count'&&until<=0?1:0;
    if(Math.abs(want-this.raised)>.001){this.raised+=Math.sign(want-this.raised)*Math.min(Math.abs(want-this.raised),dt*(want?4.5:1.2));this.drawBars();}
    this.drawLamps(phase==='count'?Math.max(1,Math.min(4,4-Math.floor(until/1000))):phase==='run'&&until>-4000?5:0);
    this.drawRings(time);
    if(this.racing&&!this.host.reduced)this.placeStars(time);
    this.drawHud(now);
  }
  /** Into the seat: along the last metres by itself, then held there. */
  private roll(dt:number,sled:Glider|undefined) {
    const d=this.docked;if(!d||!sled||d.t>=1)return;
    d.t=Math.min(1,d.t+dt/1.35);
    const s=this.country.seats[d.seat],e=d.t*d.t*(3-2*d.t),turn=Math.atan2(Math.sin(s.yaw-d.from.yaw),Math.cos(s.yaw-d.from.yaw));
    // First behind the seat, then up into it: never through its posts from the side.
    const bx=s.x-Math.sin(s.yaw)*4.2,bz=s.z-Math.cos(s.yaw)*4.2,q=1-e,x=q*q*d.from.x+2*q*e*bx+e*e*s.x,z=q*q*d.from.z+2*q*e*bz+e*e*s.z;
    sled.stand(x,this.country.ground(x,z),z,d.from.yaw+turn*e);
  }
  private count(phase:RaceView['phase'],until:number) {
    const on=this.racing&&(phase==='count'||phase==='run'&&until>-900);
    if(this.big.hidden===on)this.big.hidden=!on;
    if(!on)return;
    const n=until>0?Math.ceil(until/1000):0;
    if(n===this.counted)return;
    this.counted=n;this.big.textContent=n>3?this.t('預備','Ready'):n?String(n):this.t('出發！','GO!');this.big.dataset.n=n>3?'ready':String(n);
    // Restart the beat of the number.
    this.big.style.animation='none';void this.big.offsetWidth;this.big.style.animation='';
    if(n<=3)this.host.beep(!n);
  }
  /** How far beyond the edge of the run; from behind the gantry down to the finish. */
  private readonly bank=(x:number,z:number)=>{
    const at=onRun(RUNS[0],x,z),half=RUNS[0].width/2-.1;if(!at||at.s<14||at.s>this.country.arches.finish.s)return undefined;
    return {side:Math.abs(at.side)>half?at.side-Math.sign(at.side)*half:0,yaw:at.yaw};
  };
  private run(dt:number,sled:Glider) {
    const p=sled.position(),at=onRun(RUNS[0],p.x,p.z),{finish}=this.country.arches;
    if(sled.airborne)this.airFrom+=dt;
    else if(this.airFrom){const air=this.airFrom;this.airFrom=0;if(air>.32)void this.reach({air},this.t('飛躍','Big air'));}
    this.starAt.forEach((s,i)=>{if(!this.gone.has(i)&&Math.hypot(s.x-p.x,s.z-p.z)<REACH&&Math.abs(s.y-p.y)<2.6){this.gone.add(i);this.placeStars();this.host.chime(this.gone.size);void this.reach({star:i});}});
    if(!at||Math.abs(at.side)>RUNS[0].width*1.1){this.lost+=dt;if(this.lost>6){this.lost=0;this.host.say(this.t('偏離賽道了，駛回旗門之間！','Off the run! Head back between the gates.'),2200);}return;}
    this.lost=0;
    while(this.next<this.gates.length&&at.s>=this.gates[this.next].s){
      const g=this.gates[this.next],aside=Math.abs((p.x-g.x)*Math.cos(g.yaw)-(p.z-g.z)*Math.sin(g.yaw)),k=this.next++;
      if(aside<WIDE){
        const perfect=aside<CENTRE;this.streak++;this.host.chime(this.streak+2);if(perfect)sled.boost=1.1;
        void this.reach({checkpoint:k,perfect},perfect?this.t('完美！','Perfect!'):this.t('通過','Through'));
      } else {this.streak=0;this.pop(this.t('錯過旗門','Missed'),'miss');}
    }
    if(at.s>=finish.s&&!this.home){this.home=true;sled.racing=false;sled.calm=2.4;this.host.pop(1);void this.host.ask({do:'reach',finish:true}).then(a=>{if(a?.place){this.pop('+'+a.points,'big');this.host.say(this.t(`🏁 第 ${a.place} 名衝線！${(a.time!/1000).toFixed(1)} 秒`,`🏁 Number ${a.place} home! ${(a.time!/1000).toFixed(1)} s`),3600);}});}
  }
  private async reach(what:{checkpoint?:number;perfect?:boolean;star?:number;air?:number},word='') {
    const a=await this.host.ask({do:'reach',...what});
    if(a?.points)this.pop((word?word+' ':'')+'+'+a.points+((a.combo??0)>2?` ×${a.combo}`:''),a.perfect?'big':what.star!==undefined?'star':'');
  }

  // ---- what is seen
  private drawBars() {
    const e=this.raised*this.raised*(3-2*this.raised),{pose}=this;
    this.country.seats.forEach((s,i)=>{
      const c=Math.cos(s.yaw),n=Math.sin(s.yaw),x=-.81,z=1.60;
      pose.position.set(s.x+x*c+z*n,s.y+.60,s.z-x*n+z*c);pose.rotation.set(0,s.yaw,e*1.45,'YXZ');pose.updateMatrix();this.bars.set(i,pose.matrix);
    });
    this.bars.show(4);
  }
  private drawLamps(lit:number) {
    const key=String(lit);if(key===this.lampKey)return;this.lampKey=key;
    for(let i=0;i<5;i++)this.lamps.tint(i,lit===5?LAMP_GREEN:i<lit+(lit===4?1:0)?LAMP_RED:DARK);
    this.lamps.show(5,true);
  }
  /** The next checkpoint stands golden, those after it blue, those passed green for a moment and then gone. */
  private readonly passedAt=new Map<number,number>();
  private drawRings(time:number) {
    const on=this.racing&&!this.home;
    if(FADES.shows(this.rings.group)!==on)FADES.set(this.rings.group,on,0);
    if(this.stars.group.visible!==this.racing)FADES.set(this.stars.group,this.racing,0);
    if(!on){this.passedAt.clear();this.ringKey='';return;}
    const key=this.next+'|'+this.view.race;
    if(key!==this.ringKey){for(let i=0;i<this.next;i++)if(!this.passedAt.has(i))this.passedAt.set(i,time);this.ringKey=key;}
    let n=0;const {pose}=this,beat=1+.035*Math.sin(time*.007);
    this.gates.forEach((g,i)=>{
      const passed=this.passedAt.get(i),age=passed===undefined?0:(time-passed)/700;if(age>=1||i>this.next+3)return;
      const k=i===this.next?beat:1+age*.5;
      pose.position.set(g.x,g.y,g.z);pose.rotation.set(0,g.yaw,0);pose.scale.set(k,k*(1-age*.6),1);pose.updateMatrix();this.rings.set(n,pose.matrix);this.rings.tint(n,passed!==undefined?PASSED:i===this.next?NEXT:LATER);n++;
    });
    pose.scale.setScalar(1);this.rings.show(n,true);
  }
  private placeStars(time=0) {
    let n=0;const {pose}=this;
    this.starAt.forEach((s,i)=>{if(this.gone.has(i))return;pose.position.set(s.x,s.y+.10*Math.sin(time*.004+i),s.z);pose.rotation.set(0,time*.0026+i*.4,0);pose.updateMatrix();this.stars.set(n++,pose.matrix);});
    this.stars.show(n);
  }
  private pop(text:string,kind='') {
    const el=document.createElement('b');el.textContent=text;if(kind)el.dataset.kind=kind;this.pops.append(el);
    while(this.pops.childElementCount>4)this.pops.firstElementChild!.remove();
    setTimeout(()=>el.remove(),1300);
  }
  private order(){return [...this.view.racers].sort((a,b)=>b.score-a.score||b.checkpoint-a.checkpoint||a.seat-b.seat);}
  private drawHud(now:number) {
    const {phase,seats}=this.view,mine=this.mine,escape=(s:string)=>s.replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';'),someone=this.t('同學','Classmate');
    let text='';
    if(this.docked&&phase==='idle'){const n=seats.filter(Boolean).length;text=`<span>🏁 ${this.t('起點座','Seats')} ${Math.max(1,n)}/4</span><span>${n>1?this.t('人齊就按「開始比賽」','Press Start when all are here'):this.t('可以等同學，或者自己先跑一場','Wait for classmates, or race alone')}</span>`;}
    else if(this.racing&&mine){
      const s=Math.max(0,(mine.time??now-this.goAt)/1000);if(s!==this.shown){this.shown=s;}
      text=`<span>⏱ ${s.toFixed(1)}</span><span>🚩 ${mine.hits}/${this.gates.length}</span><span>⭐ ${mine.stars}</span><strong>${mine.score}</strong>`;
    }
    if(text!==this.hudKey){this.hudKey=text;this.hud.innerHTML=text;this.hud.hidden=!text;}
    const rows=this.racing?this.order().map((r,i)=>`<li style="--lane:${LANES[r.seat]}"${r.id===this.host.self()?' class="me"':''}><i>${i+1}</i><span>${escape(r.name||someone)}</span><b>${r.out?this.t('退出','Out'):r.score}</b></li>`).join('')
      :this.docked?seats.map((p,i)=>`<li style="--lane:${LANES[i]}"${p&&p.id===this.host.self()?' class="me"':''}><i>${i+1}</i><span>${p?escape(p.name||someone):this.t('空位','Free')}</span></li>`).join(''):'';
    if(rows!==this.tableKey){this.tableKey=rows;this.table.innerHTML=rows;this.table.hidden=!rows;}
  }
  private results() {
    const rows=this.order(),self=this.host.self(),medal=['🥇','🥈','🥉','🏅'],me=rows.findIndex(r=>r.id===self),escape=(s:string)=>s.replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
    this.sheet.innerHTML=`<h3>${me===0&&rows.length>1?this.t('🏆 你贏了這場比賽！','🏆 You won the race!'):this.t('🏁 比賽結果','🏁 Race results')}</h3><ol>${rows.map((r,i)=>`<li style="--lane:${LANES[r.seat]}"${r.id===self?' class="me"':''}><i>${medal[i]}</i><span><b>${escape(r.name||this.t('同學','Classmate'))}</b><small>${r.time===null?this.t('未完成','Did not finish'):(r.time/1000).toFixed(1)+this.t(' 秒',' s')} · 🚩 ${r.hits}/${this.gates.length} · ${this.t('完美','Perfect')} ${r.perfects} · ⭐ ${r.stars}</small></span><strong>${r.score}</strong></li>`).join('')}</ol>
      <div><button type="button" data-race="again" class="go">${this.t('再比一場','Race again')}</button><button type="button" data-race="close">${this.t('關閉','Close')}</button></div>`;
    this.sheet.hidden=false;if(me===0)this.host.chime(9);
  }
  /** The panel with the results covers the middle of the screen: other things wait. */
  get reading(){return !this.sheet.hidden;}
  release(){for(const herd of [this.seats,this.bars,this.lamps,this.rings,this.stars])herd.release();for(const el of [this.hud,this.big,this.table,this.pops,this.sheet])el.remove();}
}
