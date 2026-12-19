import * as T from 'three';
import { disposeGroup } from '../../coast/scenery';
import { lessonProp } from './lesson-props';
import { LESSON_IDS, LESSONS, isLesson, lessonRounds, type LessonId } from './lessons';
import { audio } from '../../audio';
import { SKY_ORIGIN } from '../realms/realm';
import { BINS, CREATURES, MIXES, PAINTS, PLANETS, cargoTask, chainTask, checkPlanting, circuitTask, fireRounds, joinSentence, mixOf, oneMoreRow, paintTask, plantTask, planetTask, recycleTask, sentenceTask, shuffle, treasureTask, type Level, type Paint, type TreasureLeg, type Words } from './content';
import { Liquid } from './pour';
import { DeedTown, ORRERY, SITES, type DeedId } from './town';
import { Stage, type Item, type PetState, type Place, type Spot, type Usable } from './stage';

export interface DeedCard{id:DeedId;npc:string;district:string;place:Place;icon:string;title:Words;pin:Words;lead:Words;levels:readonly [Words,Words,Words];effect:Words;language?:boolean}
const w=(zh:string,en:string):Words=>({zh,en});
export const DEEDS:readonly DeedCard[]=[
  ...LESSON_IDS.map(id=>({ ...LESSONS[id],id,title:LESSONS[id].topic })),
  {id:'paint',npc:'fox-painter',district:'square',place:null,icon:'🎨',title:w('七彩噴泉 · 調色任務','Rainbow Fountain · Mixing Paint'),pin:w('🎨 七彩噴泉','🎨 Paint the fountain'),
    lead:w('廣場放了五桶顏料。把顏料桶搬到噴泉倒下去，看看混合後會變成甚麼顏色！','There are five buckets of paint round the square. Carry them to the fountain, pour them in, and see what colour you make!'),
    levels:[w('初級 · 兩次調色','Easy · mix two colours'),w('中級 · English','Medium · with white'),w('高級 · 三種顏料','Hard · three paints')],effect:w('噴泉會變色並綻放七彩水光 60 秒！','The fountain changes colour in a 60-second rainbow display!')},
  {id:'treasure',npc:'bear-explorer',district:'square',place:null,icon:'🧭',title:w('尋寶指令 · 方向任務','Treasure Trail · Directions'),pin:w('🧭 尋寶指令','🧭 Treasure trail'),
    lead:w('我在松影村西邊的草地插了一支紅旗。看懂英文指示，數着地上的白點走，每支旗下都藏着下一個指示，最後一支就是寶箱！','I planted a red flag in the meadow west of Pineshade Village. Read the directions, count the white dots, and dig. Each flag leads to the next, and the last to the chest!'),
    levels:[w('初級 · 一個方向','Easy · one direction'),w('中級 · 兩個方向','Medium · two directions'),w('高級 · 計算加三段路','Hard · three legs, with sums')],effect:w('寶箱會從地下升起，草地慶典彩旗會展示 60 秒。','A treasure chest rises with meadow festival banners for 60 seconds.')},
  {id:'planting',npc:'frog-gardener',district:'garden',place:null,icon:'🌷',title:w('花田數陣 · 乘除分數','Flower Field · Multiply and Divide'),pin:w('🌷 花田數陣','🌷 Plant the field'),
    lead:w('花圃東北面有一塊 24 格的花田。按「種花」種下一棵，沿着同一行走就會一路種下去；轉行時再按一次。種好後敲一下金鐘，我就來檢查！','There is a field of 24 plots north-east of the gardens. Plant one, then walk along the row to go on planting; press again for a new row. Ring the golden bell when you are ready!'),
    levels:[w('初級 · 乘法排列','Easy · rows'),w('中級 · 除法','Medium · division'),w('高級 · 分數','Hard · fractions')],effect:w('全塊花田會盛開並引來蝴蝶飛舞 60 秒！','The whole flower field blooms with fluttering butterflies for 60 seconds!')},
  {id:'stones',npc:'garden-deer',district:'garden',place:null,icon:'🪷',title:w('句子踏石 · 重組句子','Sentence Stones · Word Order'),pin:w('🪷 句子踏石','🪷 Sentence stones'),
    lead:w('湖心有一朵睡着的蓮花。按正確次序讀出岸邊荷葉上的詞語，每讀對一個，荷葉就會飛過湖面，升起一塊踏石。走到湖心叫醒蓮花吧！','A lotus sleeps in the middle of the lagoon. Read the words on the lotus leaves in the right order. Each leaf flies out over the water and raises a stepping stone. Walk out and wake the lotus!'),
    levels:[w('初級 · 短句','Easy · short'),w('中級 · 關聯詞','Medium · linking words'),w('高級 · 長句','Hard · long')],effect:w('湖面會升起石路並盛開蓮花 60 秒！','A stone path rises across the lagoon and the lotuses bloom for 60 seconds!'),language:true},
  {id:'circuit',npc:'raccoon-tinker',district:'market',place:null,icon:'💡',title:w('市集燈串 · 電路任務','Market Lights · Circuits'),pin:w('💡 市集燈串','💡 Light the market'),
    lead:w('市集的燈串不亮了，因為電路有缺口！試試地上的物件，看看哪些能讓電流通過。','The market lights are out because the circuit is broken! Try the things on the ground and find out which let the current through.'),
    levels:[w('初級 · 兩個缺口','Easy · two gaps'),w('中級 · 加安全手柄','Medium · and a safe handle'),w('高級 · 四個位置','Hard · four places')],effect:w('整個市集會亮起彩色燈串。','Strings of coloured lights come on all over the market.')},
  {id:'cargo',npc:'pelican-captain',district:'marina',place:null,icon:'⛵',title:w('貨船裝載 · 重量任務','Load the Boat · Weight'),pin:w('⛵ 貨船裝載','⛵ Load the boat'),
    lead:w('帆船要載剛剛好的貨物才可以出海：太輕會被風吹走，太重會沉！搬貨箱上船，湊出正確的重量。','My boat can only sail with exactly the right cargo. Too light and she drifts, too heavy and she sinks! Carry crates aboard until the weight is right.'),
    levels:[w('初級 · 20 kg 以內','Easy · up to 20 kg'),w('中級 · 100 kg 左右','Medium · about 100 kg'),w('高級 · kg 和 g','Hard · kg and g')],effect:w('帆船會揚帆出海，碼頭掛起彩旗。','The boat sets sail, and flags fly along the quay.')},
  {id:'recycle',npc:'capybara-traveler',district:'village',place:null,icon:'♻️',title:w('小村回收隊 · 分類任務','Village Clean-up · Recycling'),pin:w('♻️ 小村回收隊','♻️ Clean the village'),
    lead:w('唉，村裏到處都是垃圾。一件一件執起來，看清楚是甚麼物料，再放進正確的回收桶，好嗎？','Oh dear, there is litter all over the village. Pick up each thing, think what it is made of, and put it in the right bin.'),
    levels:[w('初級 · 三色桶','Easy · three bins'),w('中級 · 加玻璃','Medium · and glass'),w('高級 · 哪些不能回收','Hard · what cannot be recycled')],effect:w('村莊會變得乾淨，蝴蝶也會飛回來。','The village is clean again, and the butterflies come back.')},
  {id:'planets',npc:'owl-astronomer',district:'observatory',place:null,icon:'🪐',title:w('行星歸位 · 太陽系任務','Planets in Order · Solar System'),pin:w('🪐 行星歸位','🪐 Planets in order'),
    lead:w('咕！行星從石台上滾走了。找回它們，按照與太陽的距離放回去，我就讓大家看看真正的星空。','Hoo! The planets have rolled off their stands. Find them and put them back in order from the Sun, and I will show you the real night sky.'),
    levels:[w('初級 · 找三個','Easy · three missing'),w('中級 · 找四個','Medium · four missing'),w('高級 · 六個英文名','Hard · six, in English')],effect:w('夜空、星座與八大行星會在觀星台上空運行 60 秒！','Night falls as constellations and the eight planets orbit above the observatory for 60 seconds!')},
  {id:'braziers',npc:'hedgehog-scout',district:'observatory',place:'sky',icon:'🔥',title:w('神殿聖火 · 倍數因數','Temple Fires · Multiples and Factors'),pin:w('🔥 神殿聖火','🔥 Temple fires'),
    lead:w('坐旁邊的熱氣球到天空之城，去海浪廣場找八個刻有數字的火盆。兩輪都只點燃正確的數字，太陽神殿就會甦醒！','Ride the balloon beside us up to the Sky City. In the Wave Court there are eight braziers with numbers. Light only the right ones, twice over, and the Temple of the Sun will wake!'),
    levels:[w('初級 · 2、3、5 的倍數','Easy · multiples of 2, 3, 5'),w('中級 · 4 至 9 的倍數','Medium · multiples of 4 to 9'),w('高級 · 因數','Hard · factors')],effect:w('神殿會射出一道光柱，在小鎮抬頭也看得見。','A beam of light rises from the temple. You can see it from the town.')},
  {id:'foodchain',npc:'dock-otter',district:'marina',place:'sea',icon:'🐠',title:w('海底食物鏈 · 科學任務','Undersea Food Chain · Science'),pin:w('🐠 海底食物鏈','🐠 Food chain'),
    lead:w('到西邊海灘潛入海中，海流會帶你游到巨貝廣場。把那裏的海洋生物按「誰吃誰」排在石台上，魚群就會回來！','Dive in from the western beach, and the current will carry you to Giant Clam Plaza. Put the sea creatures on the stands in the order of who eats whom, and the fish will come back!'),
    levels:[w('初級 · 三種生物','Easy · three creatures'),w('中級 · 四種生物','Medium · four creatures'),w('高級 · 生產者與消費者','Hard · producers and consumers')],effect:w('巨貝會發出光芒，大群魚兒圍着牠游。','The giant clam glows, and a great shoal circles round it.')},
];
export const deedOf=(npc:string)=>DEEDS.find(d=>d.npc===npc);
export interface DeedProgress{done:number;total:number;/** A colour to aim for. */tint?:string}
export interface DeedHost{
  zh:boolean;reduced:boolean;say(text:string,ms?:number):void;goal(text:string,detail:string,progress:DeedProgress):void;
  /** What the "take me there" button offers, or nothing when the pet has arrived. */
  way(label:string):void;
  /** What was said no longer holds: takes the speech away. */
  hush():void;
  /** Makes the hint button catch the eye. */
  nudge(on:boolean):void;
  /** The way there on foot, or straight through air and water. */
  path(from:PetState,to:Spot,place:Place):Spot[];
  balloon(place:Place):{x:number;y:number;z:number;riding:boolean};
  /** The sea lends a hand on a long swim. */
  current(on:boolean):void;
  /** Turns the camera to something worth seeing; with nothing, back to how it was. */
  look(at?:{x:number;z:number},pitch?:number,reach?:number,/** How far the middle of the picture moves from the pet to it. */share?:number):void;
  /** The pet turns its head to watch. */
  turn(at:{x:number;z:number}):void;
  /** It throws its weight forward (or back), and springs up. */
  lean(amount:number):void;hop(strength?:number):void;
  /** The panel shows that something went wrong. */
  oops():void;
}
interface Guide{at:Spot;near:number;name:Words;walk:boolean;/** The arrow hangs close over it. */low?:boolean}
type Run={hint():void;stop():void;step?:(dt:number,pet:PetState)=>void;guide?:()=>Guide|undefined;debug():unknown};
type Finish=(formula:Words,stars:number)=>void;
type Done=(f:Words,delay?:number)=>void;

/** Where each quest is played, how near counts as being there, and what to call it. */
const GROUNDS:Readonly<Record<Exclude<DeedId,LessonId>,readonly [x:number,z:number,near:number,name:Words]>>={
  paint:[121,101.5,14,w('噴泉','the fountain')],treasure:[SITES.meadow.x,SITES.meadow.z,17,w('紅旗草地','the red flag')],planting:[SITES.field.x,SITES.field.z+3.4,7,w('花田','the field')],
  stones:[42.6,122.4,11,w('湖邊荷葉','the lotus leaves')],circuit:[SITES.circuit.x,SITES.circuit.z+2,11,w('市集電路','the circuit')],cargo:[217.4,85.4,9,w('帆船','the boat')],
  recycle:[185,144.2,17,w('回收桶','the bins')],planets:[187,46.6,11,w('行星石台','the stands')],braziers:[SITES.fires.x,SITES.fires.z+3,13,w('海浪廣場','the Wave Court')],foodchain:[SITES.chain.x,SITES.chain.z+1.6,11,w('巨貝廣場','Giant Clam Plaza')],
};
/** Where one walks into the sea for the clam. */
const SEA_DOOR={x:5.4,z:104.5};

function readAloud(text:string,language:'zh'|'en') {
  try {
    if(!audio.enabled||audio.sfxLevel<=0||!('speechSynthesis' in window))return;
    const want=language==='zh'?/^(zh[-_]HK|yue)/i:/^en[-_](GB|US|AU)/i,voice=speechSynthesis.getVoices().filter(v=>v.localService&&want.test(v.lang))[0];
    // Only with a voice that lives on the device and speaks the right tongue; otherwise stay silent.
    if(!voice)return;
    const words=new SpeechSynthesisUtterance(text);words.voice=voice;words.lang=voice.lang;words.rate=.9;words.volume=Math.min(1,audio.sfxLevel+.2);
    speechSynthesis.cancel();speechSynthesis.speak(words);
  } catch { /* A quest goes on without a voice. */ }
}
const css=(rgb:readonly number[])=>'#'+new T.Color().setRGB(rgb[0],rgb[1],rgb[2]).getHexString();

/** Runs one hands-on quest at a time on the stage, and keeps the town as the class has left it. */
export class Deeds {
  active?:{card:DeedCard;level:Level;run:Run;goal:string;detail:string;wrong:number;streak:number;finished:boolean};
  near?:Usable;
  guide?:Guide;
  private pet:PetState={x:0,y:0,z:0,heading:0,height:1,place:null};
  private lastSentence='';private nextWay=0;
  constructor(readonly stage:Stage,readonly town:DeedTown,private readonly floor:(place:Place,x:number,z:number)=>number,private readonly host:DeedHost) {
    stage.floor=(x,z,y)=>this.pet.place==='sea'||y<-.05?y:floor(this.pet.place,x,z);
  }
  private t=(words:Words)=>this.host.zh?words.zh:words.en;
  private say(zh:string,en:string,ms?:number){this.host.say(this.host.zh?zh:en,ms);}
  private on(place:Place,[x,z]:readonly number[],up=0):Spot{return this.at(place,x,z,up);}
  private at(place:Place,x:number,z:number,up=0):Spot{return {x,y:this.floor(place,x,z)+up,z};}

  begin(id:DeedId,level:Level,finish:Finish) {
    this.stop();this.town.nightfall(0,0);
    const card=DEEDS.find(d=>d.id===id)!;
    const done:Done=(formula,delay=0)=>{
      if(!this.active||this.active.finished)return;
      const {wrong}=this.active,stars=wrong===0?3:wrong<3?2:1;
      this.stage.tidy();this.active.finished=true;this.host.way('');this.host.nudge(false);this.stage.lead([]);
      this.stage.after(delay,()=>{const was=this.active;this.active=undefined;this.near=undefined;was?.run.stop();this.stage.clear();this.host.look();finish(formula,stars);});
    };
    const run=isLesson(id)?this.lesson(id,level,done):({paint:this.paint,treasure:this.treasure,planting:this.planting,stones:this.stones,circuit:this.circuit,cargo:this.cargo,recycle:this.recycle,planets:this.planets,braziers:this.braziers,foodchain:this.foodchain} as const)[id].call(this,level,done);
    this.active={card,level,run,goal:this.goalText,detail:this.detailText,wrong:0,streak:0,finished:false};this.nextWay=0;
    this.host.goal(this.goalText,this.detailText,this.progress);
  }
  private goalText='';private detailText='';private progress:DeedProgress={done:0,total:0};
  private show(goal:Words,detail:Words,done:number,total:number,tint?:string) {
    this.goalText=this.t(goal);this.detailText=this.t(detail);this.progress={done,total,tint};
    if(this.active){this.active.goal=this.goalText;this.active.detail=this.detailText;this.host.goal(this.goalText,this.detailText,this.progress);}
  }
  stop() {
    const was=this.active;this.active=undefined;this.near=undefined;this.guide=undefined;this.stage.lead([]);this.host.way('');this.host.nudge(false);this.host.current(false);this.host.lean(0);
    if(!was)return;
    was.run.stop();this.stage.clear();this.host.look();
    this.town.apply(was.card.id,this.town.done.has(was.card.id));
  }
  hint(){if(!this.active||this.active.finished)return;this.active.streak=0;this.host.nudge(false);this.active.run.hint();}
  act(){if(!this.near)return false;audio.sfx('tap');this.near.act();return true;}
  private right(at:Spot,colours=[0xffe27a,0xffffff,0x8ff0c8],word?:Words,up=1.7){
    audio.sfx('coin');this.stage.burst({...at,y:at.y+.8},26,colours);this.stage.wave(at,colours[0]);
    if(this.active){this.active.streak=0;this.host.nudge(false);}
    this.stage.pop(word?this.t(word):'✓',{...at,y:at.y+up});
  }
  private wrong(){audio.sfx('lose');this.host.oops();if(!this.active)return;this.active.wrong++;if(++this.active.streak>=2)this.host.nudge(true);}
  private pulse(item?:Item){if(!item)return;item.shake=1.6;const at=item.object.position;this.stage.wave(item.rest,0xffd24a,3);this.stage.burst({x:at.x,y:at.y+1,z:at.z},22,[0xffe27a,0xfff4c0],1.2,3.4);}
  /** Looks over the pet's shoulder at something, so that the pet does not stand in front of it. */
  private lookPast(at:{x:number;z:number},turn=.7,pitch=.3,reach=.85) {
    const dx=at.x-this.pet.x,dz=at.z-this.pet.z,c=Math.cos(turn),s=Math.sin(turn);
    this.host.look({x:this.pet.x+dx*c-dz*s,z:this.pet.z+dx*s+dz*c},pitch,reach);this.host.turn(at);
  }
  private place(id:DeedId,at?:{x:number;z:number},near?:number,name?:Words):Guide{
    if(isLesson(id)){
      const {place,spots,topic}=LESSONS[id];
      return {at:this.on(place,spots[1]),near:5.5,name:topic,walk:true};
    }
    const [x,z,far,words]=GROUNDS[id],place=DEEDS.find(d=>d.id===id)!.place;
    return {at:this.at(place,at?.x??x,at?.z??z),near:near??far,name:name??words,walk:true};
  }

  private lesson(id:LessonId,level:Level,done:Done):Run {
    const spec=LESSONS[id],task=lessonRounds(id,level),{stage,town}=this;
    const solved=new Set<number>();
    const focus=this.on(spec.place,spec.spots[1]);
    if(!this.host.reduced){
      // Keep the three choices spread across the screen even when approached from one end.
      const [left,,right]=spec.spots;
      const dx=right[0]-left[0],dz=right[1]-left[1],span=Math.hypot(dx,dz);
      const along=((focus.x-this.pet.x)*dx+(focus.z-this.pet.z)*dz)/span;
      const across=((focus.z-this.pet.z)*dx-(focus.x-this.pet.x)*dz)/span;
      const side=Math.sign(across)||1,offset=Math.max(2.5,Math.abs(across))*side;
      const aim={x:this.pet.x+(.42*along*dx-offset*dz)/span,z:this.pet.z+(.42*along*dz+offset*dx)/span};
      this.host.look(aim,.5,1.1);
    }
    const current=()=>task.questions[solved.size];
    const show=()=>this.show(current().question,w(`第 ${solved.size+1}/3 題 · 走近物件按互動`,`Round ${solved.size+1}/3 · Approach and interact`),solved.size,3);
    const items=task.options.map(({key,label},i)=>{
      const at=this.on(spec.place,spec.spots[i]),display=this.t(label);
      const item=stage.item(id+'-'+key,lessonProp(id,key,label.en),label,at,{still:true,faces:true,usable:false,size:1.1,glow:0x56ffdb});
      stage.use({at:()=>at,reach:1.92,verb:w('選 '+label.zh,'Pick '+label.en),icon:spec.icon,
        ready:()=>this.pet.place===spec.place&&!solved.has(key)&&solved.size<3,
        act:()=>{
          if(solved.has(key)||!current()||this.active?.card.id!==id||this.pet.place!==spec.place)return;
          if(current().answer!==key){
            this.wrong();item.shake=1.3;
            stage.pop('×',{...at,y:at.y+1.3},'paper');
            this.host.say(this.t(current().hint),3500);
            return;
          }
          this.host.hush();this.right(at);solved.add(key);item.placed=true;this.near=undefined;
          if(item.label)stage.relabel(item.label,'✓ '+display,'green');
          if(solved.size<3){show();return;}
          town.apply(id,true,true);
          this.show(spec.topic,w('三題完成！','All three solved!'),3,3);
          const answer=(lang:'zh'|'en')=>task.questions.map(q=>task.options.find(o=>o.key===q.answer)!.label[lang]).join(' → ');
          done(w(answer('zh'),answer('en')),1.1);
        }});
      return item;
    });
    show();
    return {
      step:(_dt,pet)=>{for(const item of items)item.object.visible=pet.place===spec.place;},
      hint:()=>{
        if(!current())return;
        const target=items.find((_,i)=>task.options[i].key===current().answer);
        this.host.say(this.t(current().hint),4400);
        if(this.pet.place===spec.place&&target){
          this.pulse(target);
          if(!this.host.reduced)this.host.look(target.home,.44,1.08);
        }
      },
      guide:()=>this.place(id),
      stop:()=>{for(const item of items)disposeGroup(item.object);},
      debug:()=>({round:solved.size,items:items.map((item,i)=>({...item.home,key:task.options[i].key,label:item.name,placed:item.placed})),answer:current()?.answer})
    };
  }

  // ---------------------------------------------------------------- the fountain
  private paint(level:Level,done:Done):Run {
    const task=paintTask(level),{stage,town}=this,plain=[.35,.62,.66],{x,z}=SITES.fountain;let round=0,poured:Paint[]=[],settling=false,muddled=false;
    const now=()=>task.rounds[round];let made=0;
    town.apply('paint',town.done.has('paint'));town.dyeFountain(plain,1);
    const items=(Object.keys(PAINTS) as Paint[]).map((p,i)=>{const [bx,bz]=SITES.fountain.buckets[i];return stage.item(p,'bucket-'+p,PAINTS[p],this.at(null,bx,bz),{label:level==='low'&&this.host.zh?PAINTS[p].zh+' '+PAINTS[p].en:PAINTS[p].en,scale:1.5,size:1.05,still:true,bulk:.46,glow:new T.Color().setRGB(...PAINTS[p].rgb).lerp(new T.Color(0xffffff),p==='black'?.25:.12).getHex()});});
    const show=()=>this.show(now().clue,muddled?w(`✗ ${poured.map(p=>PAINTS[p].zh).join(' + ')} = ${mixOf(poured).zh}，不是這個顏色`,`✗ ${poured.map(p=>PAINTS[p].en).join(' + ')} = ${mixOf(poured).en}. Not this one`):poured.length?w(poured.map(p=>PAINTS[p].zh).join(' + ')+` = ${mixOf(poured).zh}`,poured.map(p=>PAINTS[p].en).join(' + ')+` = ${mixOf(poured).en}`):w(`第 ${round+1}/${task.rounds.length} 次調色 · 用 ${now().need.length} 種顏料`,`Mix ${round+1} of ${task.rounds.length} · use ${now().need.length} paints`),made,task.rounds.length,level==='low'?css(MIXES[now().target].rgb):undefined);
    show();
    // Every bucket shows its paint, and how much of it is left.
    const levels=new Map(items.map(item=>{
      const level=stage.model('bucket-paint'),rgb=PAINTS[item.key as Paint].rgb,wet=new T.MeshStandardMaterial({color:new T.Color().setRGB(...rgb),roughness:.14,side:T.DoubleSide});
      level.traverse(n=>{if(n instanceof T.Mesh){n.material=wet;n.castShadow=false;}});item.object.add(level);return [item,level] as const;
    }));
    const fill=(item:Item,k:number)=>{const level=levels.get(item)!;level.position.y=.07+.42*k;const r=.84+.16*k;level.scale.set(r,1,r);level.visible=k>.02;};
    const handles=new Map(items.map(item=>{const handle=stage.model('bucket-handle');handle.position.y=.50;item.object.add(handle);return [item,handle] as const;}));
    for(const item of items)fill(item,1);
    // On the ground a handle lies against the rim; carried, it stands and sways.
    const swing=(dt:number)=>{for(const [item,handle] of handles){if(item.busy)continue;const goal=item.held?.10*Math.sin(performance.now()/260):1.28;handle.rotation.x+=(goal-handle.rotation.x)*(1-Math.exp(-dt*9));}};
    for(const h of handles.values())h.rotation.x=1.28;
    const rim=()=>{const d=Math.hypot(this.pet.x-x,this.pet.z-z)||1;return {x:x+(this.pet.x-x)/d*9.6,y:this.pet.y+1.1,z:z+(this.pet.z-z)/d*9.6};};
    const colourOf=(rgb:readonly number[])=>new T.Color().setRGB(rgb[0],rgb[1],rgb[2]),water=town.pool;
    stage.use({at:()=>({...rim(),y:this.pet.y}),reach:3.4,verb:w('倒入噴泉','Pour in'),icon:'🪣',put:true,ready:()=>!!stage.carried&&!settling,act:()=>{
      const item=stage.carried!,colour=item.key as Paint,edge=rim(),out={x:(edge.x-x)/9.6,z:(edge.z-z)/9.6},tone=colourOf(PAINTS[colour].rgb),size=item.object.scale.x;
      settling=true;if(stage.carried===item)stage.carried=undefined;item.held=false;item.placed=true;item.busy=true;if(item.label)item.label.userData.off=true;
      // Poured sideways on, so that whoever stands at the rim sees it run. The lip of the bucket stays where it is while the rest of it tips up behind.
      const C=Math.cos(.40),S=Math.sin(.40),side={x:-out.z,z:out.x},ahead={x:-out.x*C+side.x*S,z:-out.z*C+side.z*S},dir={x:-side.x*C-out.x*S,z:-side.z*C-out.z*S},
        lip=new T.Vector3(this.pet.x+ahead.x*4.7-dir.x*.55,water.y+1.12,this.pet.z+ahead.z*4.7-dir.z*.55),facing=Math.atan2(dir.x,dir.z);
      // Seen over the pet's shoulder, with the basin behind it. The pet winds up, then throws its weight in.
      const spot={x:this.pet.x+ahead.x*6,z:this.pet.z+ahead.z*6};
      this.host.look(spot,.24,.84);this.host.turn(spot);this.host.lean(-.55);stage.aside=true;stage.after(.16,()=>{this.host.hop(4);this.host.lean(.25);});
      const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),facing),axis=new T.Vector3(dir.z,0,-dir.x),tip=new T.Quaternion(),brim=new T.Vector3(),local=new T.Vector3(0,.56,.30).multiplyScalar(size);
      const hold=(angle:number,lift=0)=>{item.object.quaternion.copy(tip.setFromAxisAngle(axis,angle)).multiply(turn);brim.copy(local).applyQuaternion(item.object.quaternion);item.object.position.copy(lip).sub(brim);item.object.position.y+=lift;};
      const soft=(k:number)=>k*k*(3-2*k),part=(t:number,from:number,to:number)=>soft(Math.max(0,Math.min(1,(t-from)/(to-from))));
      const start=item.object.position.clone(),from=item.object.quaternion.clone();hold(0);const over=item.object.position.clone();
      const push={x:dir.x*1.15,z:dir.z*1.15},drop=lip.y-water.y,fall=Liquid.fallTime(drop),hit={x:lip.x+push.x*fall,y:water.y,z:lip.z+push.z*fall},SPAN=2.75;let landed=false,dripped=0;
      const land=()=>{
        poured.push(colour);const mix=mixOf(poured);town.pourDye(mix.rgb,PAINTS[colour].rgb,hit.x,hit.z);show();
        stage.liquid.leap(hit,tone);stage.liquid.splash(hit,tone,15,{up:3.0,out:1.2,size:.034});
      };
      // Up and over the rim in one swing, with a little dip before the tip.
      stage.tween(.62,t=>{const k=soft(t);item.object.position.lerpVectors(start,over,k);item.object.position.y+=.55*Math.sin(Math.PI*t);item.object.quaternion.slerpQuaternions(from,turn,k);},()=>{
        audio.pour(1.7);this.host.lean(.95);stage.after(1.75,()=>{this.host.lean(-.45);this.host.hop(1.8);});stage.after(2.35,()=>this.host.lean(0));
        stage.tween(SPAN,t=>{
          const s=t*SPAN,angle=-.16*Math.sin(Math.min(1,s/.22)*Math.PI)+1.22*part(s,.16,.62)+.78*part(s,.75,1.75)-2.0*part(s,2.28,2.75),shake=s>1.95&&s<2.3?.11*Math.sin((s-1.95)*54):0;
          hold(angle+shake,.16*part(s,2.28,2.75));handles.get(item)!.rotation.x=-(angle+shake)*.92+.10*Math.sin(s*9)*Math.exp(-s);
          const runs=.46,ends=1.80;fill(item,1-part(s,runs-.05,ends));
          const head=(s-runs)/fall,tail=(s-ends)/fall;
          if(head>0&&tail<1)stage.liquid.show(lip,push,drop,tone,head,tail,Math.min(1,.55+(s-runs)*2.2)*(1-.45*part(s,ends-.55,ends)));else stage.liquid.hide();
          if(!landed&&head>=1){landed=true;land();}
          if(landed&&tail<1&&s-dripped>.085){dripped=s;stage.liquid.splash({x:hit.x+(Math.random()-.5)*.2,y:hit.y,z:hit.z+(Math.random()-.5)*.2},tone,2,{up:1.9,out:.9,size:.026});}
          // Two last drops.
          for(const when of [2.02,2.17])if(s>=when&&s-.02<when)stage.liquid.splash({x:lip.x,y:lip.y,z:lip.z},tone,1,{up:.1,out:.08,size:.036,floor:water.y});
        },()=>{
          if(!landed)land();stage.liquid.hide();
          const home=item.home,leave=item.object.position.clone(),then=item.object.quaternion.clone(),back=new T.Quaternion();
          stage.tween(.8,t=>{const k=soft(t);item.object.position.lerpVectors(leave,new T.Vector3(home.x,home.y,home.z),k);item.object.position.y+=1.5*Math.sin(Math.PI*t);item.object.quaternion.slerpQuaternions(then,back,k);},()=>{
            item.object.rotation.set(0,0,0);item.held=item.placed=item.busy=false;item.rest=home;if(item.label)item.label.userData.off=false;audio.sfx('step');
            stage.tween(.45,t=>{fill(item,soft(t));item.object.scale.y=size*(1-.14*Math.sin(t*Math.PI*2.5)*(1-t));},()=>{item.object.scale.setScalar(size);});
          });
          const {need,target}=now(),mix=mixOf(poured);
          if(poured.length<need.length){settling=false;stage.after(.5,()=>{stage.aside=false;this.host.look();});return;}
          if([...new Set(poured)].sort().join('+')!==target){
            stage.after(1.4,()=>{
              this.wrong();muddled=true;show();stage.pop(this.t(w(`✗ ${mix.zh} ${mix.en}`,`✗ ${mix.en}`)),{x:hit.x,y:water.y+.15,z:hit.z},'paper',.25,3.2);this.say(`${poured.map(p=>PAINTS[p].zh).join('加')}，變成${mix.zh}（${mix.en}）！水正在流走，再試試別的組合。`,`That makes ${mix.en}! The water is clearing. Try other colours.`,3600);
              stage.after(1.5,()=>{
                // The clean water wells up round the jets and drives the muddle out.
                town.pourDye(plain,plain,water.x,water.z,2.4);
                stage.after(1.1,()=>{poured=[];muddled=false;settling=false;show();stage.aside=false;this.host.look();});
              });
            });return;
          }
          // Let the colour fill the basin before anyone cheers.
          stage.after(1.5,()=>{
            const result=MIXES[target],c=colourOf(result.rgb);made++;show();this.host.turn({x,z});stage.after(.25,()=>this.host.hop(4.3));stage.after(1.0,()=>this.host.hop(4.3));this.right({x:hit.x,y:water.y+.1,z:hit.z},[c.getHex(),0xffffff,0xffe27a],w(`${result.zh} ${result.en}！`,result.en+'!'),1.6);readAloud(result.en.toLowerCase(),'en');
            for(let k=0;k<8;k++)stage.after(k*.09,()=>{const a=k*Math.PI/4,at={x:water.x+Math.cos(a)*5.4,y:water.y,z:water.z+Math.sin(a)*5.4};stage.liquid.splash(at,c,12,{up:5.0,out:.55,size:.036,pale:.30});if(k%2===0)stage.liquid.leap(at,c,1.15);});
            if(round<task.rounds.length-1){
              audio.sfx('happy');stage.after(2.4,()=>{round++;poured=[];settling=false;town.pourDye(plain,plain,water.x,water.z,2.4);show();stage.aside=false;this.host.look();this.host.say(this.t(now().clue),4200);});return;
            }
            audio.sfx('win');this.host.look({x,z},.17,1.18);town.apply('paint',true,true);town.dyeFountain(result.rgb,16);town.showRainbow(x+out.x*9,z+out.z*9);
            for(let k=0;k<10;k++)stage.after(.7+k*.16,()=>{const a=k*2.4;stage.liquid.splash({x:water.x+Math.cos(a)*6,y:water.y,z:water.z+Math.sin(a)*6},c,10,{up:6.2,out:.7,size:.038,pale:k%2?.65:.30});});
            const sum=(k:'zh'|'en')=>task.rounds.map(r=>r.need.map(p=>PAINTS[p][k]).join(' + ')+' = '+(k==='zh'?`${MIXES[r.target].zh}（${MIXES[r.target].en}）`:MIXES[r.target].en)).join(k==='zh'?'；':'; ');
            done(w(sum('zh'),sum('en')),4);
          });
        });
      });
    }});
    return {hint:()=>{const next=now().need.find(p=>!poured.includes(p))??now().need[0];this.pulse(items.find(i=>i.key===next));this.say(`其中一種要用${PAINTS[next].zh}！`,`One of them is ${PAINTS[next].en}!`);},stop:()=>levels.forEach(l=>l.traverse(n=>{if(n instanceof T.Mesh)(n.material as T.Material).dispose();})),
      guide:()=>stage.carried?{at:{...rim(),y:this.pet.y},near:3.4,name:w('噴泉','the fountain'),walk:true}:this.place('paint'),step:swing,debug:()=>({need:now().need,poured,round,rounds:task.rounds.length,settling})};
  }

  // ---------------------------------------------------------------- the meadow
  private treasure(level:Level,done:Done):Run {
    const {legs}=treasureTask(level),{stage,town}=this,m=SITES.meadow;let leg=0,busy=false,found=false,reading='',from={x:m.x as number,z:m.z as number};
    let helpUntil=0,clock=0;const left:T.Object3D[]=[],tags:T.Sprite[]=[],goal=()=>this.at(null,from.x+legs[leg].dx,from.z+legs[leg].dz);
    town.showChest(false);
    // A white dot every two metres, out from the flag to the four quarters.
    const dots=new T.InstancedMesh(new T.CylinderGeometry(.13,.16,.07,14),new T.MeshStandardMaterial({color:0xfffdf2,roughness:.55,emissive:0xfff3c4,emissiveIntensity:.25}),24);dots.receiveShadow=true;dots.frustumCulled=false;stage.group.add(dots);
    const lay=()=>{
      const o=new T.Object3D();let i=0;tags.splice(0).forEach(t=>stage.unlabel(t));
      for(const [dx,dz,zh,en] of [[0,-1,'北','N'],[1,0,'東','E'],[0,1,'南','S'],[-1,0,'西','W']] as const){
        for(let k=1;k<=6;k++){const p=this.at(null,from.x+dx*k*2,from.z+dz*k*2,.04);o.position.set(p.x,p.y,p.z);o.scale.setScalar(k%5?1:1.5);o.updateMatrix();dots.setMatrixAt(i++,o.matrix);}
        tags.push(stage.label(this.host.zh?`${zh} ${en}`:en,this.at(null,from.x+dx*4+(dz?1.5:0),from.z+dz*4-(dx?1.1:0),.8),{size:.8,tone:en==='N'?'gold':'blue'}));
      }
      dots.instanceMatrix.needsUpdate=true;
      tags.push(stage.label(leg?`🚩 ${leg+1}`:this.host.zh?'🚩 起點':'🚩 START',this.at(null,from.x,from.z,2.6),{size:.95}));for(const t of tags)t.userData.shy=true;
    };lay();
    const inField=()=>Math.hypot(this.pet.x-m.x,this.pet.z-m.z)<19&&this.pet.place===null;
    const reading_=()=>{const e=this.pet.x-from.x,n=from.z-this.pet.z;
      return !inField()?w('先去松影村西邊的草地，找到紅旗','First find the red flag, in the meadow west of Pineshade Village')
        :level!=='low'&&clock>helpUntil?w('地上每粒白點相隔 2 米，數着走！','The white dots are 2 metres apart. Count them!')
        :w(`你現在：${e>=0?'東 E':'西 W'} ${Math.abs(e).toFixed(0)} 米，${n>=0?'北 N':'南 S'} ${Math.abs(n).toFixed(0)} 米`,`You are ${Math.abs(e).toFixed(0)} m ${e>=0?'EAST':'WEST'}, ${Math.abs(n).toFixed(0)} m ${n>=0?'NORTH':'SOUTH'}`);};
    const show=()=>this.show(legs[leg].clue,reading_(),found?legs.length:leg,legs.length);show();
    stage.use({at:()=>this.pet,reach:99,verb:w('挖！','Dig!'),icon:'⛏️',ready:()=>!busy&&!found&&inField()&&Math.hypot(this.pet.x-from.x,this.pet.z-from.z)>1.6,act:()=>{
      busy=true;const here=this.at(null,this.pet.x,this.pet.z),aim=goal(),off=Math.hypot(here.x-aim.x,here.z-aim.z),sin=Math.sin(this.pet.heading),cos=Math.cos(this.pet.heading);
      // It digs with its front paws, just ahead of itself, and the earth flies out behind.
      const pit=this.at(null,here.x+sin*1.3,here.z+cos*1.3),hole=stage.model('hole',.9),soil=[new T.Color(0x8a6240),new T.Color(0xa87f58),new T.Color(0x6b4a30),new T.Color(0x7fa042)];hole.scale.setScalar(.01);stage.add(hole,{...pit,y:pit.y+.03});stage.hug(hole,pit,Math.random()*6);left.push(hole);
      const strokes=5;for(let k=0;k<strokes;k++){stage.after(k*.26,()=>{this.host.lean(1.05);audio.sfx('step');stage.earth.throw({...pit,y:pit.y+.12},7,{up:4.2,out:1.9,size:.085,floor:pit.y+.04,tones:soil,towards:this.pet.heading+Math.PI,spread:.75});});stage.after(k*.26+.13,()=>this.host.lean(.45));}
      stage.tween(strokes*.26,t=>{const k=Math.max(.01,Math.min(1,Math.ceil(t*strokes)/strokes-.12*(1-(t*strokes)%1)));hole.scale.set(.9*k,.9*k,.9*k);},()=>{
        busy=false;this.host.lean(0);
        if(off>=1.7){
          helpUntil=clock+9;this.wrong();stage.pop(this.t(off<3.4?w('✗ 差一點點！','✗ So close!'):w('✗ 空的','✗ Empty')),{...pit,y:pit.y+.5},'paper',.5,2.4);
          const e=here.x-from.x,n=from.z-here.z;
          if(off<3.4)this.say('很接近了！再數一數白點。','So close! Count the dots again.',3600);
          else this.say(`這裏甚麼也沒有。你在旗的${e>=0?'東':'西'}面 ${Math.abs(e).toFixed(0)} 米、${n>=0?'北':'南'}面 ${Math.abs(n).toFixed(0)} 米。再看看指示！`,`Nothing here. You are ${Math.abs(e).toFixed(0)} m ${e>=0?'east':'west'} and ${Math.abs(n).toFixed(0)} m ${n>=0?'north':'south'} of the flag. Read the directions again!`,4200);
          return;
        }
        if(leg<legs.length-1){
          busy=true;this.right(pit,[0xffe27a,0xffffff,0xff9a5c],w('找到下一支旗！','The next flag!'),2.9);this.host.hop(3.4);
          const flag=stage.flag([0xf2a62c,0x3f8fd0][leg%2]);stage.add(flag,{...pit,y:pit.y-2.2});left.push(flag);from={x:aim.x,z:aim.z};
          // Up out of the hole with a spring, and the new compass opens round it.
          stage.tween(.75,t=>{flag.position.y=pit.y-2.2+2.2*(1-(1-t)**3*(1+1.6*Math.sin(t*8)));},()=>{helpUntil=0;flag.position.set(aim.x,aim.y,aim.z);hole.position.set(aim.x,aim.y+.03,aim.z);stage.hug(hole,aim);leg++;busy=false;lay();show();});return;
        }
        found=true;show();
        const chest=stage.model('chest',1.3),lid=stage.model('chest-lid'),glow=stage.disc(0xffe08a,.1),face=Math.atan2(here.x-pit.x,here.z-pit.z),y0=pit.y+.06;lid.position.set(0,.60,-.36);chest.add(lid);stage.add(chest,{...pit,y:y0-1.15},face);left.push(chest,glow);
        this.host.hop(3);this.lookPast(pit,.95,.34,.78);tags.splice(0).forEach(t=>stage.unlabel(t));audio.sfx('evolve');
        stage.tween(1.25,t=>{
          // Three heaves, each with a shrug of earth, the last a little too far before it settles.
          const heave=Math.min(2.999,t*3),n=Math.floor(heave),f=heave-n,e=1-(1-f)**3,k=n<2?(n+e)/3:(2+(1-(1-f)**3*(1+1.5*Math.sin(f*7))))/3;
          chest.position.y=y0-1.15+1.15*k;chest.rotation.z=.09*Math.sin(f*Math.PI)*(n%2?-1:1);hole.scale.setScalar(.9+.75*Math.min(1,k));
          if(f<.25)stage.earth.throw({x:pit.x+(Math.random()-.5)*1.1,y:pit.y+.2,z:pit.z+(Math.random()-.5)*.8},2,{up:2.4,out:1.2,size:.07,floor:pit.y+.04,tones:soil});
        },()=>{
          const mouth={x:chest.position.x,y:y0+1.0,z:chest.position.z};
          // It rattles, waits a breath, and flies open.
          stage.tween(.45,t=>{chest.rotation.z=.05*Math.sin(t*38);lid.rotation.x=-.10*Math.abs(Math.sin(t*19));},()=>{
            chest.rotation.z=0;audio.sfx('win');this.host.hop(4.2);stage.after(.7,()=>this.host.hop(4.2));
            stage.tween(.7,t=>{lid.rotation.x=-1.95*(1-(1-t)**3*Math.cos(t*9));glow.position.set(mouth.x,mouth.y-.28,mouth.z);glow.scale.setScalar(2.4*t);});
            const gold=[new T.Color(0xffc93c),new T.Color(0xffb31f),new T.Color(0xffe07a)];
            for(let k=0;k<5;k++)stage.after(.08+k*.16,()=>{stage.coins.throw(mouth,9,{up:5.6,out:1.9,size:.12,floor:pit.y+.06,tones:gold});stage.burst(mouth,14,[0xfff3b0,0xffd24a,0xffffff],1.4,4.6);});
            stage.after(1.5,()=>{town.settleChest(chest.position,chest.rotation.y);town.apply('treasure',true,true);town.showChest(false);this.lookPast(pit,.95,.22,1.3);});
            stage.after(1.4,()=>this.host.hop(4.2));const all=(k:'zh'|'en')=>legs.map((l:TreasureLeg)=>l.formula[k]).join(' → ');done(w(all('zh'),all('en')),4.6);
          });
        });
      });
    }});
    return {hint:()=>{const g=goal();stage.wave(g,0xffe27a,3);stage.burst({...g,y:g.y+.3},40,[0xffe27a,0xffffff],.6,4.8);helpUntil=clock+9;this.say('看！要挖的位置閃了一下！','Look! Something sparkled where you should dig!');},
      step:dt=>{clock+=dt;const text=this.t(reading_());if(text!==reading){reading=text;show();}},
      stop:()=>{left.forEach(h=>h.removeFromParent());tags.forEach(t=>stage.unlabel(t));dots.removeFromParent();dots.geometry.dispose();(dots.material as T.Material).dispose();dots.dispose();town.showChest(town.done.has('treasure'));},debug:()=>({goal:goal(),found,leg,legs:legs.length,from,busy})};
  }

  // ---------------------------------------------------------------- the field
  private planting(level:Level,done:Done):Run {
    let task=plantTask(level),extended=false;const first=task,{stage,town}=this,plots=town.plots(),planted=new Set<number>();let last=-1,ringing=false,tool:'plant'|'pull'|undefined,toolRow=-1,amiss=new Set<number>();const soil=[new T.Color(0x6e4a30),new T.Color(0x7c5638),new T.Color(0x4a3020)];
    town.apply('planting',false);const steps=oneMoreRow(task)?2:1;
    const cup=stage.model('bell-cup'),b=SITES.bell;cup.position.copy(new T.Vector3(b.x,this.floor(null,b.x,b.z)+2.12,b.z));stage.group.add(cup);
    const f=SITES.field,count=stage.label('0',this.at(null,f.x-1.2*f.step,f.z+2.7*f.step,.35),{size:.95,tone:'green'});
    // How many stand in each row, at the end of the row.
    const rows=[0,1,2,3].map(r=>stage.label('0',this.at(null,f.x-3.5*f.step,f.z+(r-1.5)*f.step,.45),{size:.72}));
    const inRow=(r:number)=>[...planted].filter(i=>Math.floor(i/6)===r).length;
    const show=()=>{
      stage.relabel(count,(this.host.zh?'共 ':'')+planted.size+(this.host.zh?' 棵':''),'green');rows.forEach((l,r)=>{const n=inRow(r),bad=amiss.has(r);stage.relabel(l,bad?`✗ ${n}`:String(n),bad?'paper':n?'gold':'paper');l.userData.size=bad?.95:.72;l.userData.fade=n?1:.45;});
      this.show(task.clue,w(`已種 ${planted.size} 棵 · 種好後敲金鐘`,`${planted.size} planted · ring the bell when ready`),extended?1:0,steps);
    };show();
    const set=(i:number,on:boolean)=>{if(on)planted.add(i);else planted.delete(i);amiss=new Set();this.host.hush();audio.sfx(on?'decorate':'step');this.host.hop(1.9);
      // A pat of earth flies up, and a seedling springs out of it; it comes into flower when the planting is right.
      stage.earth.throw({...plots[i],y:plots[i].y+.12},7,{up:2.4,out:.9,size:.055,floor:plots[i].y+.08,tones:soil});stage.after(on?.12:0,()=>town.grow(i,planted.has(i),false));if(on)stage.burst({...plots[i],y:plots[i].y+.35},5,[0x9fd070,0xd8f0a0],.6,1.6);show();};
    const under=()=>this.pet.place===null?plots.findIndex(p=>Math.abs(p.x-this.pet.x)<.58&&Math.abs(p.z-this.pet.z)<.58):-1;
    for(const [on,verb,icon] of [[true,w('種花','Plant'),'🌱'],[false,w('拔走','Pull up'),'🧤']] as const)
      stage.use({at:()=>plots[under()]??this.pet,reach:99,verb,icon,ready:()=>{const i=under();return i>=0&&!ringing&&planted.has(i)!==on;},act:()=>{const i=under();if(i<0)return;tool=on?'plant':'pull';toolRow=Math.floor(i/6);last=i;set(i,on);}});
    stage.use({at:()=>({x:b.x,y:this.pet.y,z:b.z}),reach:2.8,verb:w('敲鐘','Ring'),icon:'🔔',ready:()=>!ringing&&under()<0,act:()=>{
      ringing=true;audio.sfx('happy');stage.wave(this.at(null,b.x,b.z),0xffd24a,3);stage.tween(1.2,t=>{cup.rotation.x=.55*Math.sin(t*18)*(1-t);},()=>{
        ringing=false;const trouble=checkPlanting(task,[...planted].map(i=>[i%6,Math.floor(i/6)] as const));
        if(trouble){
          // The rows that are not right say so themselves.
          amiss=new Set([0,1,2,3].filter(r=>task.kind==='array'&&inRow(r)>0&&inRow(r)!==task.across));show();this.wrong();this.say(trouble.zh,trouble.en,4200);return;
        }
        // A shower passes over the field, and everything planted comes into flower behind it.
        const rain=new T.Color(0x9fdcff),sky=this.floor(null,f.x,f.z)+3.7,cloud=town.cloud;cloud.visible=true;
        stage.tween(2.0,t=>{const size=Math.min(1,t*6,(1-t)*6);cloud.position.set(f.x-4.4+8.8*t,sky+.12*Math.sin(t*14),f.z-.3);cloud.scale.setScalar(Math.max(.01,size));if(size>.5)for(let j=0;j<4;j++)stage.liquid.splash({x:cloud.position.x+(Math.random()-.5)*2.6,y:sky-.5,z:f.z+(Math.random()-.5)*4.4},rain,1,{up:.05,out:.1,size:.055,floor:sky-3.55,pale:.35});},()=>{cloud.visible=false;});
        const order=[...planted].sort((a,b)=>plots[a].x-plots[b].x);
        order.forEach(i=>stage.after(.45+(plots[i].x-f.x+4.4)/8.8*2.0,()=>{town.grow(i,true);stage.burst({...plots[i],y:plots[i].y+.6},7,[0xf7a8c8,0xffe27a,0xb58cff],1.2,3);}));
        this.host.look(f,.72,1.0,.82);this.host.turn(f);if(!extended&&oneMoreRow(task))stage.after(3,()=>this.host.look());stage.after(1.6,()=>this.host.hop(3.6));this.right(this.at(null,f.x,f.z),undefined,task.kind==='array'?w(`${task.rows} × ${task.across} = ${task.count}`,`${task.rows} × ${task.across} = ${task.count}`):w(`${task.count} 格！`,`${task.count} plots!`));
        const more=extended?undefined:oneMoreRow(task);
        if(more){audio.sfx('happy');extended=true;task=more;tool=undefined;stage.after(2.4,()=>{show();this.host.say(this.t(more.clue),5200);});return;}
        audio.sfx('win');stage.after(2.4,()=>town.apply('planting',true,true));done(extended?w(`${first.formula.zh}；${task.formula.zh}`,`${first.formula.en}; ${task.formula.en}`):task.formula,5);
      });
    }});
    return {hint:()=>{
        if(level==='high'){this.say('先算 24 ÷ 分母，再 × 分子。','Divide 24 by the bottom number, then multiply by the top.',3600);return;}
        for(let x=0;x<task.across!;x++)stage.after(x*.12,()=>stage.wave(plots[x],0xffe27a,.8));
        this.say(`每行種 ${task.across} 棵，下一行要對齊上一行。`,`Put ${task.across} in a row, and line the next row up with it.`,3600);},
      step:()=>{const i=under();if(i===last)return;last=i;
        // Along the same row each new plot gets what the last one got; a new row, or stepping off, starts afresh.
        if(i<0){if(Math.abs(this.pet.x-f.x)>3.6||Math.abs(this.pet.z-f.z)>2.5)tool=undefined;return;}
        if(Math.floor(i/6)!==toolRow||tool==='plant'&&task.across&&inRow(toolRow)>=task.across)tool=undefined;
        if(!ringing&&!this.active?.finished&&tool&&planted.has(i)!==(tool==='plant'))set(i,tool==='plant');},
      stop:()=>{cup.removeFromParent();stage.unlabel(count);rows.forEach(l=>stage.unlabel(l));},debug:()=>({task,planted:[...planted],plots,extended,steps,ringing})};
  }

  // ---------------------------------------------------------------- the lagoon
  private stones(level:Level,done:Done):Run {
    const language=this.host.zh?'zh' as const:'en' as const,{words}=sentenceTask(level,language,this.lastSentence),{stage,town}=this;let next=0,arrived=false;
    this.lastSentence=words.join(' ');
    town.apply('stones',false);town.layStones(words.length,false);words.forEach((word,i)=>town.carveStone(i,word.replace(/[，。,.]$/,'')));
    const places=shuffle(SITES.lagoon.slabs).slice(0,words.length),left:T.Object3D[]=[],[lx,lz]=SITES.lagoon.to;
    const show=()=>this.show(next<words.length?w('按次序讀出荷葉上的詞語，重組句子','Read the leaves in order to make a sentence'):w('走過石路，到湖心叫醒蓮花！','Cross the stones and wake the lotus!'),next<words.length?w('「'+joinSentence(words.slice(0,next),language)+'＿＿」','“'+[...words.slice(0,next),'___'].join(' ')+'”'):w('「'+joinSentence(words,language)+'」','“'+words.join(' ')+'”'),next,words.length+1);show();
    const order=shuffle(words.map((_,i)=>i));
    const water=new T.Color(0xbfeef2);let flying=0;
    const slabs=order.map((index,k)=>{const [x,z]=places[k],item=stage.item(String(index),'leaf-stand',w(words[index],words[index]),this.at(null,x,z),{label:words[index],yaw:Math.atan2(42-x,124-z)+.4*Math.sin(k*2),scale:1.05,size:1.5,usable:false,still:true,bulk:.40,faces:true,glow:0x9fe8ff});
      // The word is written on the big leaf, which turns to the reader; no plate is needed as well.
      const leaf=stage.model('leaf-face'),word=stage.carve(words[index],.94,.56,'#24402a');word.position.z=.026;leaf.add(word);leaf.position.set(0,.92,.08);leaf.rotation.x=-.16;item.object.add(leaf);item.label!.userData.off=true;
      stage.use({at:()=>item.object.position,reach:2.3,verb:w('讀出來','Read'),icon:'📖',ready:()=>!item.placed&&!flying&&next<words.length,act:()=>{
        readAloud(words[index].replace(/[，。,.]/g,''),language);
        if(words[index]!==words[next]){
          this.wrong();item.shake=1.5;const said=joinSentence([...words.slice(0,next),words[index]],language);
          stage.tween(.9,t=>{leaf.rotation.y=.55*Math.sin(t*26)*(1-t);},()=>{leaf.rotation.y=0;});
          stage.pop('✗ '+(this.host.zh?'次序不對':'Not next'),{...item.rest,y:item.rest.y+.45},'paper',.15,2.6);this.say(`「${said}…」讀起來不通順，再想想！`,`“${said}…” does not sound right. Think again!`,3400);return;
        }
        item.placed=true;flying++;if(this.active)this.active.streak=0;this.host.nudge(false);audio.sfx('coin');this.host.hop(3);
        const i=next++,top=town.stoneTop(i),last=next===words.length;show();
        // The leaf comes off its stem, sails out over the water spinning, and settles; the stone comes up beneath it.
        stage.group.attach(leaf);const from=leaf.position.clone(),pose=leaf.quaternion.clone(),size=leaf.scale.x,flat=new T.Quaternion(),spin=new T.Quaternion(),up=new T.Vector3(0,1,0),lie=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
        this.lookPast({x:top.x,z:top.z},.10,.40,1.05);
        stage.tween(.5,t=>{item.object.scale.setScalar(item.scale*(1-.55*t*t));},()=>{item.object.visible=false;});
        stage.burst({...item.rest,y:item.rest.y+1.1},16,[0x9fe8ff,0xffffff,0x8ff0c8],2,3);
        stage.tween(1.35,t=>{
          const k=t*t*(3-2*t);leaf.position.set(from.x+(top.x-from.x)*k,from.y+(.07-from.y)*k+2.2*Math.sin(Math.PI*k)*(1-.25*k),from.z+(top.z-from.z)*k);
          flat.copy(spin.setFromAxisAngle(up,6.28*1.5*(1-(1-k)**2))).multiply(lie);leaf.quaternion.slerpQuaternions(pose,flat,Math.min(1,k*1.6));
          if(Math.random()<.5)stage.burst({x:leaf.position.x,y:leaf.position.y,z:leaf.position.z},1,[0xfff3b0,0x9fe8ff],.4,.5);
        },()=>{
          town.raiseStone(i);audio.sfx('decorate');const bob=leaf.position.y;
          stage.liquid.leap({...top,y:.02},water,1.5);
          for(let n=0;n<3;n++)stage.after(.30+n*.16,()=>{stage.liquid.splash({...top,y:.02},water,11,{up:3.2,out:1.6,size:.04,pale:.3});stage.wave({...top,y:.0},0xd8f6ff,2.4+n*.9);});
          stage.tween(1.05,t=>{leaf.position.y=bob+.24*Math.max(0,t*2-1);leaf.scale.setScalar(size*(t<.6?1:Math.max(.01,1-(t-.6)/.4)));},()=>{leaf.visible=false;flying--;if(!last)stage.after(.25,()=>{if(!flying)this.host.look();});});
        });
        left.push(leaf);
        if(last)stage.after(2.9,()=>{const first=town.stoneTop(0);audio.sfx('happy');readAloud(joinSentence(words,language),language);this.host.look({x:first.x*.55+lx*.45,z:first.z*.55+lz*.45},.80,1.45,.75);this.host.turn({x:first.x,z:first.z});stage.after(4.4,()=>{if(this.active?.card.id==='stones'&&!this.active.finished)this.host.look();});this.say('句子完成！踏上第一塊石，走到湖心叫醒蓮花！','The sentence is finished! Step onto the first stone and wake the lotus!',4200);});
      }});return item;});
    let on=-1;
    return {hint:()=>{const item=slabs.find(s=>!s.placed&&words[+s.key]===words[next]);if(item)this.pulse(item);else this.say('句子已經完成，走過石路到湖心吧！','The sentence is done. Walk across the stones!');},
      step:()=>{
        // From one stone to the next it hops.
        if(next===words.length&&!arrived&&this.pet.y<.6){const spots=town.stoneSpots(words.length),near=spots.findIndex(p=>Math.hypot(p.x-this.pet.x,p.z-this.pet.z)<.95);if(near>=0&&near!==on){if(on>=0)stage.burst({x:spots[near].x,y:.35,z:spots[near].z},7,[0xfff3b0,0xffffff],1,1.8);on=near;}else if(near<0&&on>=0&&on<spots.length-1){this.host.hop(2.3);}}
        if(next<words.length||arrived||this.pet.place!==null||Math.hypot(this.pet.x-lx,this.pet.z-lz)>2.3)return;
        arrived=true;this.show(w('蓮花醒來了！','The lotus is awake!'),w('「'+joinSentence(words,language)+'」','“'+words.join(' ')+'”'),words.length+1,words.length+1);
        this.host.hop(4);this.lookPast({x:SITES.lagoon.from[0],z:SITES.lagoon.from[1]},.5,.36,1.35);for(let k=0;k<10;k++)stage.after(.3+k*.3,()=>{const a=k*2.4,r=3.4+(k%4);stage.liquid.splash({x:lx+Math.cos(a)*r,y:.02,z:lz+Math.sin(a)*r},new T.Color(0xbfeef2),8,{up:3.4,out:.8,size:.036,pale:.4});});town.openLotus(true);audio.sfx('evolve');for(let k=0;k<7;k++)stage.after(.4+k*.22,()=>stage.burst({x:lx,y:1.6,z:lz},26,[0xffc0d8,0xfff0a8,0xffffff],2.4,4.4));
        town.apply('stones',true,true);done(w(joinSentence(words,language),words.join(' ')),4.6);},
      guide:()=>next<words.length?this.place('stones'):on<0?{at:{...town.stoneTop(0),y:.1},near:.7,name:w('第一塊踏石','the first stone'),walk:false,low:true}:{at:{x:lx,y:.3,z:lz},near:2.3,name:w('蓮花','the lotus'),walk:false},
      stop:()=>left.forEach(l=>{stage.uncarve(l);l.removeFromParent();}),debug:()=>({words,next,flying,slabs:slabs.map(s=>({word:words[+s.key],placed:s.placed,x:s.home.x,z:s.home.z})),stones:town.stoneSpots(words.length),lotus:SITES.lagoon.to})};
  }

  // ---------------------------------------------------------------- the circuit
  private circuit(level:Level,done:Done):Run {
    const task=circuitTask(level),{stage,town}=this,s=SITES.circuit,total=task.gaps.length;
    town.apply('circuit',false);const nodes=town.layCircuit(total).map(n=>n.clone()),filled:(Item|undefined)[]=task.gaps.map(()=>undefined);town.power(false);
    const items=task.bits.map((b,i)=>stage.item(b.id,b.model,b,this.on(null,s.bits[i]),{scale:b.id==='marble'?.9:1.25,size:.95,yaw:i*1.3,label:level==='high'?b.en:undefined}));
    const tags=nodes.map((n,i)=>stage.label(task.gaps[i]==='conductor'?(this.host.zh?'⚡ 缺口':'⚡ GAP'):(this.host.zh?'✋ 手柄':'✋ HANDLE'),{x:n.x,y:n.y+.95,z:n.z},{size:.78,tone:task.gaps[i]==='conductor'?'gold':'blue'}));
    const count=()=>filled.filter(Boolean).length,show=()=>this.show(task.clue,w(`已接好 ${count()}/${total}`,`${count()} of ${total} done`),count(),total);show();
    nodes.forEach((n,i)=>stage.use({at:()=>n,reach:1.6,verb:w('放進去','Put in'),icon:'🔌',put:true,ready:()=>!!stage.carried&&!filled[i],act:()=>{
      const item=stage.carried!,bit=task.bits.find(b=>b.id===item.key)!,gap=task.gaps[i]==='conductor';filled[i]=item;
      const lie=stage.across(bit.model,{x:n.x,y:n.y+.17,z:n.z},.80),held=item.object.quaternion.clone(),was=item.scale;
      stage.tween(.38,t=>{item.object.quaternion.slerpQuaternions(held,lie.turn,t);item.scale=was+(lie.scale-was)*t;});
      stage.put(item,lie.at,()=>{
        if(bit.conducts!==gap){
          filled[i]=undefined;this.wrong();stage.pop('✗ '+this.t(bit),{x:n.x,y:n.y+.2,z:n.z},'paper',.35,2.4);stage.after(.8,()=>{item.scale=was;item.object.rotation.set(0,0,0);});stage.burst({x:n.x,y:n.y+.4,z:n.z},14,gap?[0x777777,0x999999]:[0xfff27a,0x8fd0ff],.9,1.8);
          this.say(gap?bit.why.zh+'燈泡沒有亮！':`${bit.zh}會導電，用來做手柄會觸電，很危險！`,gap?bit.why.en+' The bulb stays dark!':`The ${bit.en} conducts electricity. As a handle it would give you a shock!`,4200);
          stage.after(.8,()=>stage.sendHome(item,true));return;
        }
        this.right({...n,y:n.y-.6},[0xffe27a,0x9fdcff,0xffffff],gap?w('導體','Conductor'):w('絕緣體','Insulator'));stage.relabel(tags[i],'✓ '+this.t(bit),'green');if(item.label)item.label.userData.off=true;show();
        if(filled.every(f=>f&&!f.busy)){
          audio.sfx('win');town.power(true);town.nightfall(15,1);this.host.look({x:s.x,z:s.z-12},.18,1.1);this.host.hop(4);stage.after(.8,()=>town.apply('circuit',true,true));
          for(let k=0;k<8;k++)stage.after(.8+k*.2,()=>{const [x,z]=s.poles[k%5];stage.burst({x,y:this.floor(null,x,z)+6.6,z},22,[0xffd27a,0xff9d6e,0x8fe0c8],2,2.4);});
          done(w('導體（金屬）讓電流通過；絕緣體（木、橡膠、塑膠、玻璃）不讓電流通過。電路要完整閉合，燈才會亮。','Conductors (metals) let the current pass. Insulators (wood, rubber, plastic, glass) do not. The bulb lights only when the circuit is closed.'),5.2);
        } else this.say(bit.why.zh,bit.why.en,2600);
      });
    }}));
    return {hint:()=>{const i=filled.findIndex(f=>!f);if(i<0)return;const want=task.gaps[i]==='conductor',bit=task.bits.find(b=>b.conducts===want&&!filled.some(f=>f?.key===b.id));this.pulse(items.find(x=>x.key===bit?.id));this.say(want?'想想看：哪一件是金屬做的？':'想想看：哪一件不會導電？',want?'Which of them is made of metal?':'Which of them does not conduct?');},
      stop:()=>{tags.forEach(t=>stage.unlabel(t));const lit=town.done.has('circuit')&&filled.every(Boolean);town.layCircuit(lit?total:2);town.bridge(lit?filled.map(f=>task.bits.find(b=>b.id===f!.key)!.model):town.done.has('circuit')?['key','spoon']:[]);town.power(town.done.has('circuit'));},debug:()=>({gaps:task.gaps,bits:task.bits.map((b,i)=>({id:b.id,conducts:b.conducts,x:s.bits[i][0],z:s.bits[i][1]})),nodes:nodes.map(n=>({x:n.x,z:n.z})),filled:filled.map(f=>f?.key)})};
  }

  // ---------------------------------------------------------------- the boat
  private cargo(level:Level,done:Done):Run {
    const task=cargoTask(level),{stage,town}=this,q=SITES.quay,aboard:Item[]=[];let sailed=false;town.apply('cargo',false);
    const grams=(i:Item)=>task.crates[+i.key].grams,total=()=>aboard.reduce((a,i)=>a+grams(i),0),kg=(g:number)=>(g/1000)+' kg',most=Math.max(...task.crates.map(c=>c.grams));
    // The heavier the crate, the bigger it is.
    const items=task.crates.map((c,i)=>stage.item(String(i),'crate',w(c.label,c.label),this.on(null,q.crates[i]),{label:c.label,yaw:i*.7,scale:.66+.42*Math.sqrt(c.grams/most),size:.95,tone:'gold',still:true,bulk:.40}));
    const board=stage.label('',{x:q.boat[0],y:3.3,z:q.boat[1]},{size:1.15,tone:'blue'});
    const sum=()=>aboard.length?aboard.map(i=>task.crates[+i.key].label).join(' + ')+(aboard.length>1||level==='high'?' = '+kg(total()):''):'0 kg';
    const show=()=>{stage.relabel(board,`${kg(total())} / ${task.label}`,total()===task.target?'green':total()>task.target?'gold':'blue');this.show(task.clue,w(`船上：${sum()}`,`Aboard: ${sum()}`),Math.min(total(),task.target)/task.target,1);};show();
    let shown=false;const edge=this.at(null,q.x,q.z),busy=()=>aboard.some(i=>i.busy)||total()>task.target;
    stage.use({at:()=>edge,reach:3.4,verb:w('搬上船','Load'),icon:'📦',put:true,ready:()=>!!stage.carried&&!sailed&&!busy(),act:()=>{
      const item=stage.carried!;aboard.push(item);this.host.look({x:q.boat[0],z:q.boat[1]},.36,1.0,.35);this.host.turn({x:q.boat[0],z:q.boat[1]});this.host.hop(3.2);if(item.label)item.label.userData.off=true;stage.put(item,town.deckSpot(aboard.length-1),()=>{
        town.loadBoat(total()/task.target,total()>task.target?.30:0);show();stage.burst({x:q.boat[0],y:.3,z:q.boat[1]},18,[0xbfefff,0xffffff],2.4,1.8);for(let k=0;k<3;k++)stage.after(k*.16,()=>stage.wave({x:q.boat[0],y:.06,z:q.boat[1]},0xd8f6ff,3.4+k*1.2));for(const side of [-1,1])stage.liquid.splash({x:q.boat[0]+side*1.3,y:.05,z:q.boat[1]+side*.5},new T.Color(0xd8f6ff),total()>task.target?22:9,{up:total()>task.target?4:2.4,out:1.3,size:.045,pale:.4});
        if(total()===task.target){
          sailed=true;audio.sfx('win');this.right(edge,undefined,w('剛剛好！','Just right!'),.9);
          const crew=[...aboard],from=crew.map(i=>i.object.position.clone().sub(town.boat.position));
          stage.after(1,()=>{this.host.look({x:213,z:104},.36,1.02,.06);this.host.turn({x:q.boat[0],z:q.boat[1]});for(let k=0;k<5;k++)stage.after(k*.9,()=>{this.host.hop(3.4);this.host.lean(k%2?-.3:.3);});stage.after(4.6,()=>this.host.lean(0));stage.unlabel(board);town.setSail();stage.tween(5.2,()=>crew.forEach((i,k)=>i.object.position.copy(town.boat.position).add(from[k])));});
          stage.after(1.2,()=>town.apply('cargo',true,true));done(w(task.formula,task.formula),6);
        } else if(total()>task.target){
          this.wrong();stage.pop(this.t(w('✗ 太重！','✗ Too heavy!')),{...edge,y:edge.y+.9},'paper',.3,2.4);this.say(`太重了！${kg(total())} 比 ${task.label} 多了 ${kg(total()-task.target)}。`,`Too heavy! ${kg(total())} is ${kg(total()-task.target)} more than ${task.label}.`,4200);
          stage.after(2.0,()=>{const back=aboard.pop();if(back){if(back.label)back.label.userData.off=false;stage.sendHome(back,true);}town.loadBoat(total()/task.target);show();});
        } else {audio.sfx('decorate');this.say(`${task.label} − ${kg(total())} = 還差多少？`,`${task.label} − ${kg(total())} = how much more?`,3000);}
      },1.4);
    }});
    stage.use({at:()=>edge,reach:3.4,verb:w('搬回一箱','Unload one'),icon:'↩️',ready:()=>!stage.carried&&aboard.length>0&&!sailed&&!busy(),act:()=>{const back=aboard.pop()!;if(back.label)back.label.userData.off=false;stage.sendHome(back);town.loadBoat(total()/task.target);show();}});
    const crates=task.formula.split(' = ')[0].split(' + ');
    return {hint:()=>{const left=task.target-total(),last=items.find(i=>!aboard.includes(i)&&grams(i)===left);
        if(last&&aboard.length){this.pulse(last);this.say(`還差 ${kg(left)}，看看哪一箱在閃！`,`${kg(left)} to go. Look which crate is sparkling!`,4200);}
        else this.say(`正確的組合是 ${crates.length} 箱。先找一箱，再想想還差多少。`,`The right load is ${crates.length} crates. Choose one, then work out what is left.`,4200);},
      // Seen from the land side the sails do not stand in the way.
      step:()=>{if(!shown&&Math.hypot(this.pet.x-q.x,this.pet.z-q.z)<9){shown=true;this.host.look({x:q.boat[0],z:q.boat[1]+6},.62);}},
      guide:()=>stage.carried?{at:edge,near:3.2,name:w('帆船','the boat'),walk:true}:this.place('cargo'),
      stop:()=>{stage.unlabel(board);if(!town.done.has('cargo'))town.berth();},debug:()=>({target:task.target,formula:task.formula,crates:items.map(i=>({key:i.key,label:task.crates[+i.key].label,grams:grams(i),x:i.home.x,z:i.home.z})),edge,total:total()})};
  }

  // ---------------------------------------------------------------- the village
  private recycle(level:Level,done:Done):Run {
    const task=recycleTask(level),{stage,town}=this;let cleared=0,run=0;town.apply('recycle',false);town.hideLitter();town.showRubbish(task.bins.includes('grey'));
    const all=['blue','yellow','brown','green','grey'] as const,spot=(b:typeof all[number],up=0)=>{const [x,z]=SITES.bins[all.indexOf(b)];return this.at(null,x,z,up);};
    const tags=task.bins.map(b=>stage.label(level==='high'?BINS[b].en:this.t(BINS[b]),spot(b,2.25),{size:.9,tone:'blue'}));
    const items=task.litter.map((l,i)=>stage.item(l.id,l.id,l,this.on(null,SITES.litter[i]),{scale:1.8,size:.95,yaw:i*1.4,label:level==='high'?l.en:undefined}));
    const show=()=>this.show(task.clue,run>1?w(`已分類 ${cleared}/${items.length} · 連續答對 ${run} 次！`,`${cleared} of ${items.length} sorted · ${run} in a row!`):w(`已分類 ${cleared}/${items.length}`,`${cleared} of ${items.length} sorted`),cleared,items.length);show();
    task.bins.forEach(b=>{const mouth=spot(b,1.15);stage.use({at:()=>mouth,reach:1.9,verb:w('放入'+BINS[b].zh+'桶','Into '+BINS[b].en),icon:'♻️',put:true,ready:()=>!!stage.carried,act:()=>{
      const item=stage.carried!,l=task.litter.find(x=>x.id===item.key)!;
      if(l.bin!==b){run=0;this.wrong();show();stage.put(item,{...mouth,y:mouth.y+.4},()=>stage.sendHome(item,true));this.say(l.why?l.why.zh:`${l.zh}不是${BINS[b].zh}，想想它是甚麼物料做的？`,l.why?l.why.en:`The ${l.en} is not ${BINS[b].en.toLowerCase()}. What is it made of?`,3600);return;}
      stage.put(item,mouth,()=>{
        item.object.visible=false;cleared++;run++;town.gulp(all.indexOf(b));this.right(spot(b),[0x8fe0a8,0xffffff,0xffe27a],run>1?w(`連對 ${run} 次！`,`${run} in a row!`):w(`${l.zh} → ${BINS[b].zh}`,BINS[b].en));show();
        if(cleared===items.length){audio.sfx('win');this.host.look({x:184,z:144.2},.34,1.0,.80);this.host.turn({x:184,z:146});this.host.hop(4);stage.after(1.2,()=>this.host.hop(4));tags.splice(0).forEach(t=>stage.unlabel(t));for(let k=0;k<7;k++)stage.after(k*.2,()=>stage.burst({x:180+k*2.4,y:mouth.y+.6,z:142+(k%3)*3},24,[0xff9d3c,0x4fb4ff,0xffd84a,0xf27ac0],2,4));
          stage.after(.8,()=>town.apply('recycle',true,true));done(w('藍色回收廢紙、黃色回收金屬、啡色回收塑膠'+(task.bins.includes('green')?'、綠色回收玻璃':'')+'。骯髒的紙不能回收。','Blue for paper, yellow for metal, brown for plastic'+(task.bins.includes('green')?', green for glass':'')+'. Dirty paper cannot be recycled.'),5);}
      },1);
    }});});
    return {hint:()=>{const c=stage.carried,l=c&&task.litter.find(x=>x.id===c.key);if(l){const p=spot(l.bin);stage.wave(p,0xffe27a,3);stage.burst({...p,y:p.y+2},26,[0xffe27a],1,3);this.say('看看哪個桶在閃！','Look which bin is sparkling!');}else this.pulse(items.find(i=>!i.placed));},
      guide:()=>stage.carried?this.place('recycle',{x:184,z:147.6},5.5):this.place('recycle'),
      stop:()=>{tags.forEach(t=>stage.unlabel(t));town.showRubbish(false);},debug:()=>({bins:task.bins.map(b=>({bin:b,x:spot(b).x,z:spot(b).z})),litter:items.map((i,k)=>({key:i.key,bin:task.litter[k].bin,x:i.home.x,z:i.home.z,placed:i.placed})),cleared})};
  }

  // ---------------------------------------------------------------- the planets
  private planets(level:Level,done:Done):Run {
    const task=planetTask(level),{stage,town}=this,h=SITES.heavens,total=task.missing.length;town.apply('planets',false);
    const spot=(i:number)=>this.at(null,h.x+(i+1)*h.step,h.z,.74),scale=(i:number)=>[1,1,1,1,.78,.62,.9,.9][i],filled=new Set<number>(),set:T.Object3D[]=[],tags:T.Sprite[]=[];
    const name=(i:number)=>level==='high'?PLANETS[i].en:this.host.zh?PLANETS[i].zh+' '+PLANETS[i].en:PLANETS[i].en,short=(i:number)=>level!=='high'&&this.host.zh?PLANETS[i].zh:PLANETS[i].en;
    tags.push(stage.label(this.host.zh?'☀️ 太陽':'☀️ Sun',this.at(null,h.x,h.z,2.1),{size:.72,tone:'gold'}));
    town.sunOut=true;
    PLANETS.forEach((p,i)=>{if(task.missing.includes(i))tags.push(stage.label(String(i+1),{...spot(i),y:spot(i).y+.6},{size:.8,tone:'blue'}));else{filled.add(i);set.push(stage.add(stage.model(p.id,scale(i)),spot(i)));tags.push(stage.label(short(i),{...spot(i),y:spot(i).y+1.1},{size:.62}));}});
    const loose=shuffle(h.loose),items=task.missing.map((i,k)=>stage.item(String(i),PLANETS[i].id,PLANETS[i],this.on(null,loose[k],.1),{label:name(i),size:1.0,scale:scale(i)*1.1,glow:0x9fc8ff}));
    const left=()=>task.missing.filter(i=>!filled.has(i)).length,show=()=>this.show(task.clue,w(left()?`還差 ${left()} 個行星`:'行星全部歸位！',left()?`${left()} planets to go`:'Every planet is in its place!'),total-left(),total);show();
    task.missing.forEach(i=>stage.use({at:()=>spot(i),reach:1.5,verb:w(`放上第 ${i+1} 個石台`,`Put on stand ${i+1}`),icon:'🪐',put:true,ready:()=>!!stage.carried&&!filled.has(i),act:()=>{
      const item=stage.carried!,got=+item.key;
      if(got!==i){this.wrong();stage.put(item,spot(i),()=>stage.sendHome(item,true));
        const before=got?PLANETS[got-1]:w('太陽','the Sun'),after=got<7?PLANETS[got+1]:undefined;
        this.say(after?`${PLANETS[got].zh}的位置在${before.zh}和${after.zh}之間。`:`${PLANETS[got].zh}是離太陽最遠的行星。`,after?`${PLANETS[got].en} belongs between ${before.en} and ${after.en}.`:`${PLANETS[got].en} is the farthest planet from the Sun.`,3800);return;}
      filled.add(i);stage.put(item,spot(i),()=>{
        this.right({...spot(i),y:spot(i).y-.5},[0x9fc8ff,0xffffff,0xffe27a],w(`第 ${i+1} 個：${PLANETS[i].zh}`,`Number ${i+1}: ${PLANETS[i].en}`));readAloud(PLANETS[i].en,'en');stage.relabel(tags[i+1],short(i),'green');tags[i+1].position.y=spot(i).y+1.1;if(item.label)item.label.userData.off=true;show();
        if(left()){this.host.say(this.t(PLANETS[i].fact),4200);return;}
        this.host.look(spot(i),.42,.80,.55);this.host.say(this.t(PLANETS[i].fact),3000);
        stage.after(2.1,()=>{
        audio.sfx('evolve');const all=[...set,...items.map(x=>x.object)],from=all.map(o=>o.position.clone()),cx=h.x+h.step*4.5;town.nightfall(60,1);tags.forEach(t=>stage.unlabel(t));
        this.host.look({x:ORRERY.x,z:ORRERY.z},.12,1.14);stage.after(1.0,()=>this.host.look({x:ORRERY.x,z:ORRERY.z},-.14,1.14));stage.after(2.0,()=>this.host.look({x:ORRERY.x,z:ORRERY.z},-.29,1.1));this.host.hop(4);
        // Up from their stands, round one another, and away to their orbits.
        const sizes=all.map(o=>o.scale.x);for(const x of items)x.placed=true;
        stage.tween(3.8,t=>{all.forEach((o,k)=>{const u=Math.max(0,Math.min(1,t*1.5-k*.055)),e=u*u*(3-2*u),a=e*4,p=from[k],swirl=3*Math.sin(Math.PI*e);o.position.set(p.x+(ORRERY.x-p.x)*e+Math.cos(a+k)*swirl,p.y+(ORRERY.y-p.y)*e+2.5*Math.sin(Math.PI*e),p.z+(ORRERY.z-p.z)*e+Math.sin(a+k)*swirl);o.rotation.y+=.06;const z=u>.86?Math.max(.001,(1-u)*7):1+1.5*u,item=items.find(x=>x.object===o);if(item)item.scale=sizes[k]*z;o.scale.setScalar(sizes[k]*z);});});
        stage.after(2.7,()=>{town.sunOut=false;town.apply('planets',true,true);});
        done(w('水星 → 金星 → 地球 → 火星 → 木星 → 土星 → 天王星 → 海王星','Mercury → Venus → Earth → Mars → Jupiter → Saturn → Uranus → Neptune'),7.5);
        });
      });
    }}));
    return {hint:()=>{const i=task.missing.find(i=>!filled.has(i));if(i===undefined)return;this.pulse(items.find(x=>+x.key===i));this.say(`第 ${i+1} 個行星是${PLANETS[i].zh}，它在閃！`,`Planet number ${i+1} is ${PLANETS[i].en}. It is sparkling!`);},
      stop:()=>{town.sunOut=false;set.forEach(o=>o.removeFromParent());tags.forEach(t=>stage.unlabel(t));},debug:()=>({missing:task.missing.map(i=>({key:String(i),id:PLANETS[i].id,slot:spot(i)})),items:items.map(x=>({key:x.key,x:x.home.x,z:x.home.z,placed:x.placed}))})};
  }

  // ---------------------------------------------------------------- the sky's fires
  private braziers(level:Level,done:Done):Run {
    const rounds=fireRounds(level),{stage,town}=this;let round=0,resting=false;town.apply('braziers',false);
    const task=()=>rounds[round],spot=(i:number)=>town.fires[i].position,lit=new Set<number>(),flames:T.Object3D[]=[],want=()=>task().numbers.filter(task().right).length;
    const tags=task().numbers.map((n,i)=>{const p=spot(i);return stage.label(String(n),{x:p.x,y:p.y+1.62,z:p.z},{size:1.2,tone:'paper'});});
    const show=()=>this.show(task().clue,this.pet.place==='sky'?w(`第 ${round+1}/2 輪 · 已點燃 ${lit.size}/${want()}`,`Round ${round+1} of 2 · ${lit.size} of ${want()} alight`):w('坐熱氣球（或飛）上天空之城的海浪廣場','Take the balloon (or fly) to the Wave Court in the Sky City'),round*4+lit.size,8);show();
    let shown:Place=null;
    for(let i=0;i<8;i++)stage.use({at:()=>spot(i),reach:2,verb:w('點火','Light'),icon:'🔥',ready:()=>!resting&&!lit.has(i)&&this.pet.place==='sky',act:()=>{
      const n=task().numbers[i],p=spot(i),fire=stage.fire(1.3);stage.add(fire,{x:p.x,y:p.y+1.0,z:p.z});
      if(!task().right(n)){this.wrong();const why=task().why(n);this.say(why.zh,why.en,4400);stage.after(.7,()=>{fire.removeFromParent();stage.burst({x:p.x,y:p.y+1.3,z:p.z},22,[0x666666,0x8c8c8c],.7,2.6);});return;}
      lit.add(i);flames.push(fire);this.right({x:p.x,y:p.y,z:p.z},[0xffb24a,0xffe27a,0xff6a3c],undefined,2.7);stage.relabel(tags[i],n+' ✓','green');show();
      if(lit.size<want())return;
      if(round===0){
        resting=true;audio.sfx('happy');
        stage.after(1.6,()=>{flames.splice(0).forEach(f=>f.removeFromParent());lit.clear();round=1;resting=false;task().numbers.forEach((m,k)=>stage.relabel(tags[k],String(m),'paper'));for(let k=0;k<8;k++)stage.wave({x:spot(k).x,y:spot(k).y,z:spot(k).z},0xffb24a,1.6);show();this.host.say(this.t(w('第二輪：'+task().clue.zh,'Round two: '+task().clue.en)),4600);});return;
      }
      audio.sfx('evolve');stage.after(1.5,()=>this.host.look({x:121,z:28},-.10,1.15));stage.after(1.4,()=>{this.show(w('太陽神殿甦醒了！','The Temple of the Sun is awake!'),w('神殿聖火與光柱綻放 60 秒','Its fires and light beam shine for 60 seconds'),8,8);tags.splice(0).forEach(t=>stage.unlabel(t));flames.splice(0).forEach(f=>f.removeFromParent());town.apply('braziers',true,true);});
      for(let k=0;k<8;k++)stage.after(k*.2,()=>stage.burst({x:121+Math.cos(k*.8)*4,y:SKY_ORIGIN.y+12,z:SITES.fires.z+Math.sin(k*.8)*4},26,[0xffd24a,0xffffff],2.5,5));
      const line=(k:'zh'|'en')=>rounds.map(r=>r.clue[k].replace(/只點燃 |！|Light only the |!/g,'')+(k==='zh'?'：':': ')+r.numbers.filter(r.right).sort((a,b)=>a-b).join(k==='zh'?'、':', ')).join(k==='zh'?'；':'; ');
      done(w(line('zh'),line('en')),4.6);
    }});
    return {hint:()=>{const i=task().numbers.findIndex((n,k)=>task().right(n)&&!lit.has(k));if(i>=0){const p=spot(i);stage.wave(p,0xffe27a,2.4);stage.burst({x:p.x,y:p.y+1.4,z:p.z},30,[0xffe27a],1,4);this.say('有一個正確的火盆閃了一下！','One of the right braziers sparkled!');}},
      step:()=>{if(this.pet.place!==shown){shown=this.pet.place;show();}},
      stop:()=>{flames.forEach(f=>f.removeFromParent());tags.forEach(t=>stage.unlabel(t));},debug:()=>({numbers:task().numbers.map((n,i)=>({n,right:task().right(n),x:spot(i).x,z:spot(i).z})),lit:lit.size,want:want(),round,resting})};
  }

  // ---------------------------------------------------------------- the clam's neighbours
  private foodchain(level:Level,done:Done):Run {
    const task=chainTask(level),{stage,town}=this,c=SITES.chain,total=task.chain.length,filled=new Set<number>(),first=Math.floor((5-total)/2);town.apply('foodchain',false);
    const spot=(i:number)=>this.at('sea',c.x+(i+first-2)*c.step,c.z,.84);
    const tags=task.chain.map((_,i)=>stage.label(this.t(task.roles[i]),{...spot(i),y:spot(i).y+.7},{size:.8,tone:'blue'})),arrows=task.chain.slice(1).map((_,i)=>stage.label(this.host.zh?'被吃 ➜':'eaten by ➜',{x:(spot(i).x+spot(i+1).x)/2,y:spot(i).y+.1,z:c.z},{size:.55,tone:'gold'}));
    const loose=shuffle(c.loose),items=[...task.chain,...task.extra].map((id,k)=>stage.item(id,id,CREATURES[id],this.on('sea',loose[k]),{scale:id==='shark'?.95:1.5,size:1.1,glow:0x8ff0ff,label:level==='high'?CREATURES[id].en:undefined}));
    const left:T.Sprite[]=[];let shown:Place|undefined;const show=()=>this.show(task.clue,this.pet.place==='sea'?w(`已排好 ${filled.size}/${total}`,`${filled.size} of ${total} placed`):w('從西邊海灘下水，海流會帶你到巨貝廣場','Dive in from the western beach; the current will carry you'),filled.size,total);show();
    task.chain.forEach((id,i)=>stage.use({at:()=>spot(i),reach:1.6,verb:w(`放上第 ${i+1} 個石台`,`Put on stand ${i+1}`),icon:'🐚',put:true,ready:()=>!!stage.carried&&!filled.has(i)&&this.pet.place==='sea',act:()=>{
      const item=stage.carried!;
      if(item.key!==id){
        this.wrong();stage.put(item,spot(i),()=>stage.sendHome(item,true));const me=CREATURES[item.key],at=task.chain.indexOf(item.key);
        this.say(item.key==='seaweed'?'海藻能自己製造食物，是生產者，應該排在第一位。':at<0?`${me.zh}不在這條食物鏈裏。`:`想想看：${me.zh}會吃${CREATURES[task.chain[at-1]].zh}。`,item.key==='seaweed'?'Seaweed makes its own food. It is the producer, so it comes first.':at<0?`The ${me.en} is not in this chain.`:`Think: a ${me.en} eats ${CREATURES[task.chain[at-1]].en}.`,3800);return;
      }
      filled.add(i);stage.put(item,spot(i),()=>{
        const me=CREATURES[id],prey=i?CREATURES[task.chain[i-1]]:undefined;
        this.right({...spot(i),y:spot(i).y-.6},[0x8ff0ff,0xffffff,0xffb0e0],prey?w(`${me.zh}吃${prey.zh}`,`${me.en} eats ${prey.en}`):w('海藻自己製造食物','Seaweed makes its own food'));stage.relabel(tags[i],this.t(me),'green');tags[i].position.y=spot(i).y+1.4;if(item.label)item.label.userData.off=true;show();
        if(filled.size<total)return;
        audio.sfx('win');tags.forEach(t=>stage.unlabel(t));arrows.forEach(t=>stage.unlabel(t));this.host.look({x:-94,z:128},.20,.95,.45);
        // They come to life and swim a round of the clam, each after its dinner.
        const crew=task.chain.slice(1).map(k=>items.find(x=>x.key===k)!.object),from=crew.map(o=>o.position.clone());
        const plates=crew.map((o,k)=>stage.label(this.t(CREATURES[task.chain[k+1]]),o.position,{size:.8,tone:'green'}));left.push(...plates);
        stage.tween(7.4,t=>crew.forEach((o,k)=>{
          // First a line before the clam, in the order of the chain, then a round of it together.
          const l=Math.min(1,t*7),lift=l*l*(3-2*l),u=Math.max(0,Math.min(1,(t-.42)/.58)),a=Math.PI*.5-u*u*(3-2*u)*Math.PI*2-(k-(crew.length-1)/2)*(.46-.06*u),r=6.2-.6*Math.sin(Math.PI*u),x=-94+Math.cos(a)*r,z=126+Math.sin(a)*r;
          o.position.set(from[k].x+(x-from[k].x)*lift,from[k].y+(.95+1.5*u*(2-u)+.12*Math.sin(t*26+k))*lift,from[k].z+(z-from[k].z)*lift);o.rotation.y=-a+(u>0?Math.PI*Math.min(1,u*5):0);plates[k].position.set(o.position.x,o.position.y+1.25,o.position.z);}));
        for(let k=0;k<8;k++)stage.after(k*.22,()=>stage.burst({x:-94+Math.cos(k*.8)*5,y:spot(0).y+.5,z:126+Math.sin(k*.8)*5},26,[0x8ff0ff,0xff9ae0,0xffffff],1.8,4.5));
        stage.after(4.6,()=>town.apply('foodchain',true,true));const names=(key:'zh'|'en')=>task.chain.map(x=>CREATURES[x][key]).join(' → ');done(w(names('zh')+'（箭嘴表示「被吃」）',names('en')+' (the arrow means “is eaten by”)'),8);
      });
    }}));
    return {hint:()=>{const i=task.chain.findIndex((_,k)=>!filled.has(k));if(i<0)return;this.pulse(items.find(x=>x.key===task.chain[i]));this.say(`第 ${i+1} 個是${CREATURES[task.chain[i]].zh}！`,`Number ${i+1} is the ${CREATURES[task.chain[i]].en}!`);},
      step:()=>{if(this.pet.place!==shown){shown=this.pet.place;show();}},
      stop:()=>{[...tags,...arrows,...left].forEach(t=>stage.unlabel(t));},debug:()=>({chain:task.chain.map((id,i)=>({id,slot:spot(i)})),items:items.map(x=>({key:x.key,x:x.home.x,z:x.home.z})),filled:filled.size})};
  }

  // ---------------------------------------------------------------- finding the way
  private findWay():Guide|undefined {
    const a=this.active!,{card}=a,{place,y}=this.pet;
    if(place===card.place)return a.run.guide?a.run.guide():this.place(card.id);
    if(card.place==='sky'&&place===null){
      const b=this.host.balloon(null);
      if(b.riding||y>30)return {...this.place(card.id),walk:false};
      return {at:{x:b.x,y:this.floor(null,b.x,b.z)+3.2,z:b.z},near:2.6,name:w('熱氣球','the balloon'),walk:true};
    }
    if(place==='sky'){
      const b=this.host.balloon('sky'),home=card.place==='sea'?{at:{...SEA_DOOR,y:0},name:w('西邊海灘','the western beach')}:this.place(card.id);
      return b.riding?{at:home.at,near:3,name:home.name,walk:false}:{at:{x:b.x,y:b.y+3.2,z:b.z},near:2.6,name:w('熱氣球','the balloon'),walk:false};
    }
    // From the beach on, the arrow points out over the waves to the clam.
    if(card.place==='sea'&&place===null){
      const destination=this.place(card.id);
      return this.floor(null,this.pet.x,this.pet.z)<.1?{...destination,at:{...destination.at,y:-.2},near:4}:{at:{...SEA_DOOR,y:0},near:1,name:w('西邊海灘','the western beach'),walk:true};
    }
    return undefined;
  }
  private showWay(dt:number,free:boolean) {
    const a=this.active;
    if(!a||a.finished)return;
    this.nextWay-=dt;if(this.nextWay>0)return;
    this.nextWay=.3;
    const g=this.findWay(),far=g?Math.hypot(g.at.x-this.pet.x,g.at.z-this.pet.z):0;
    this.guide=g&&far>g.near?g:undefined;
    this.host.current(a.card.place==='sea'&&(this.pet.place==='sea'||this.pet.y<0)&&far>20);
    if(!this.guide||!g){this.stage.lead([]);this.host.way('');return;}
    this.stage.lead(this.host.path(this.pet,g.at,this.pet.place),g.at,g.low);
    this.host.way(g.walk&&free&&far>6?this.t(w(`帶我去${g.name.zh} · ${Math.round(far)} 米`,`Take me to ${g.name.en} · ${Math.round(far)} m`)):'');
  }

  update(time:number,dt:number,pet:PetState,camera:T.PerspectiveCamera,view:{ratio:number;height:number},overview:boolean,free:boolean) {
    this.pet=pet;
    // What is carried stays in the part of the world it belongs to.
    const held=this.stage.carried;if(held&&this.active&&pet.place!==this.active.card.place)this.stage.sendHome(held);
    if(this.active&&!this.active.finished)this.active.run.step?.(dt,pet);
    this.near=free&&this.active&&!this.active.finished?this.stage.nearest(pet)??this.letGo():undefined;
    this.showWay(dt,free);
    this.town.update(time,dt,pet,camera,view,overview);
    this.stage.update(time,dt,pet,camera,view,this.near);
  }
  /** With nothing else to do with it, what is carried can be put down on the spot. */
  private readonly down:Usable={at:()=>this.pet,reach:99,verb:w('放下','Put down'),icon:'👇',quiet:true,act:()=>{
    const {x,y,z,heading,place}=this.pet,px=x+Math.sin(heading)*1.1,pz=z+Math.cos(heading)*1.1,floor=this.floor(place,px,pz),item=this.stage.carried;
    if(item&&Math.abs(floor-y)<.6)this.stage.drop(item,{x:px,y:floor,z:pz});else if(item)this.stage.sendHome(item);
  }};
  private letGo(){return this.stage.carried?this.down:undefined;}
  debug(){return this.active?{id:this.active.card.id,level:this.active.level,finished:this.active.finished,carrying:this.stage.carried?.key,near:this.near?.verb.en,guide:this.guide&&{...this.guide.at,name:this.guide.name.en},...this.active.run.debug() as object}:null;}
  release(){this.stop();this.town.release();this.stage.release();}
}
