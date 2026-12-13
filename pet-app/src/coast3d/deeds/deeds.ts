import * as T from 'three';
import { audio } from '../../audio';
import { SKY_ORIGIN } from '../realms/realm';
import { BINS, CREATURES, FIELD, MIXES, PAINTS, PLANETS, cargoTask, chainTask, checkPlanting, circuitTask, fireTask, joinSentence, mixOf, paintTask, plantTask, planetTask, recycleTask, sentenceTask, shuffle, treasureTask, type Level, type Paint, type Words } from './content';
import { DeedTown, SITES, type DeedId } from './town';
import { Stage, type Item, type PetState, type Place, type Spot, type Usable } from './stage';

export interface DeedCard{id:DeedId;npc:string;district:string;place:Place;icon:string;title:Words;pin:Words;lead:Words;levels:readonly [Words,Words,Words];effect:Words;language?:boolean}
const w=(zh:string,en:string):Words=>({zh,en});
export const DEEDS:readonly DeedCard[]=[
  {id:'paint',npc:'fox-painter',district:'square',place:null,icon:'🎨',title:w('七彩噴泉 · 調色任務','Rainbow Fountain · Mixing Paint'),pin:w('🎨 七彩噴泉','🎨 Paint the fountain'),
    lead:w('廣場放了五桶顏料。把顏料桶搬到噴泉倒下去，看看混合後會變成甚麼顏色！','There are five buckets of paint round the square. Carry them to the fountain, pour them in, and see what colour you make!'),
    levels:[w('初級 · 兩種原色','Easy · two colours'),w('中級 · English','Medium · with white'),w('高級 · 三種顏料','Hard · three paints')],effect:w('噴泉會真的變色，今天全班都看得見七彩噴泉。','The fountain really changes colour, and the whole class will see it run in every colour today.')},
  {id:'treasure',npc:'bear-explorer',district:'square',place:null,icon:'🧭',title:w('尋寶指令 · 方向任務','Treasure Trail · Directions'),pin:w('🧭 尋寶指令','🧭 Treasure trail'),
    lead:w('我在松影村西邊的草地插了一支紅旗。看懂英文指示，數着米數走，然後挖寶！','I planted a red flag in the meadow west of Pineshade Village. Read the directions, count the metres, and dig!'),
    levels:[w('初級 · 一個方向','Easy · one direction'),w('中級 · 兩個方向','Medium · two directions'),w('高級 · 要先計算','Hard · work it out')],effect:w('寶箱會從地下升起，留在草地上。','A treasure chest rises from the ground and stays in the meadow.')},
  {id:'planting',npc:'frog-gardener',district:'garden',place:null,icon:'🌷',title:w('花田數陣 · 乘除分數','Flower Field · Multiply and Divide'),pin:w('🌷 花田數陣','🌷 Plant the field'),
    lead:w('花圃東北面有一塊 24 格的花田。走過泥格就會種下花苗，種好後敲一下金鐘，我就來檢查！','There is a field of 24 plots north-east of the gardens. Walk over a plot to plant it. Ring the golden bell when you are ready!'),
    levels:[w('初級 · 乘法排列','Easy · rows'),w('中級 · 除法','Medium · division'),w('高級 · 分數','Hard · fractions')],effect:w('你種的花會留下，全塊花田今天都會盛開。','What you plant stays, and the whole field will bloom today.')},
  {id:'stones',npc:'garden-deer',district:'garden',place:null,icon:'🪷',title:w('句子踏石 · 重組句子','Sentence Stones · Word Order'),pin:w('🪷 句子踏石','🪷 Sentence stones'),
    lead:w('湖心有一朵睡着的蓮花。按正確次序讀出岸邊的字石，每讀對一個，湖裏就會升起一塊踏石。走到湖心叫醒蓮花吧！','A lotus sleeps in the middle of the lagoon. Read the word stones on the shore in the right order. Each one raises a stepping stone. Walk out and wake the lotus!'),
    levels:[w('初級 · 短句','Easy · short'),w('中級 · 關聯詞','Medium · linking words'),w('高級 · 長句','Hard · long')],effect:w('湖上會多了一條石路，全班今天都可以走到湖心。','A path of stones crosses the water, and everyone in class can walk to the lotus today.'),language:true},
  {id:'circuit',npc:'raccoon-tinker',district:'market',place:null,icon:'💡',title:w('市集燈串 · 電路任務','Market Lights · Circuits'),pin:w('💡 市集燈串','💡 Light the market'),
    lead:w('市集的燈串不亮了，因為電路有缺口！試試地上的物件，看看哪些能讓電流通過。','The market lights are out because the circuit is broken! Try the things on the ground and find out which let the current through.'),
    levels:[w('初級 · 一個缺口','Easy · one gap'),w('中級 · 兩個缺口','Medium · two gaps'),w('高級 · 加安全手柄','Hard · and a safe handle')],effect:w('整個市集會亮起彩色燈串。','Strings of coloured lights come on all over the market.')},
  {id:'cargo',npc:'pelican-captain',district:'marina',place:null,icon:'⛵',title:w('貨船裝載 · 重量任務','Load the Boat · Weight'),pin:w('⛵ 貨船裝載','⛵ Load the boat'),
    lead:w('帆船要載剛剛好的貨物才可以出海：太輕會被風吹走，太重會沉！搬貨箱上船，湊出正確的重量。','My boat can only sail with exactly the right cargo. Too light and she drifts, too heavy and she sinks! Carry crates aboard until the weight is right.'),
    levels:[w('初級 · 20 kg 以內','Easy · up to 20 kg'),w('中級 · 100 kg 左右','Medium · about 100 kg'),w('高級 · kg 和 g','Hard · kg and g')],effect:w('帆船會揚帆出海，碼頭掛起彩旗。','The boat sets sail, and flags fly along the quay.')},
  {id:'recycle',npc:'capybara-traveler',district:'village',place:null,icon:'♻️',title:w('小村回收隊 · 分類任務','Village Clean-up · Recycling'),pin:w('♻️ 小村回收隊','♻️ Clean the village'),
    lead:w('唉，村裏到處都是垃圾。一件一件執起來，看清楚是甚麼物料，再放進正確的回收桶，好嗎？','Oh dear, there is litter all over the village. Pick up each thing, think what it is made of, and put it in the right bin.'),
    levels:[w('初級 · 三色桶','Easy · three bins'),w('中級 · 加玻璃','Medium · and glass'),w('高級 · 哪些不能回收','Hard · what cannot be recycled')],effect:w('村莊會變得乾淨，蝴蝶也會飛回來。','The village is clean again, and the butterflies come back.')},
  {id:'planets',npc:'owl-astronomer',district:'observatory',place:null,icon:'🪐',title:w('行星歸位 · 太陽系任務','Planets in Order · Solar System'),pin:w('🪐 行星歸位','🪐 Planets in order'),
    lead:w('咕！行星從石台上滾走了。找回它們，按照與太陽的距離放回去，我就讓大家看看真正的星空。','Hoo! The planets have rolled off their stands. Find them and put them back in order from the Sun, and I will show you the real night sky.'),
    levels:[w('初級 · 找三個','Easy · three missing'),w('中級 · 找四個','Medium · four missing'),w('高級 · 六個英文名','Hard · six, in English')],effect:w('天會黑下來，星座出現，行星在觀星台上空運行。','Night falls, the constellations appear, and the planets circle above the observatory.')},
  {id:'braziers',npc:'hedgehog-scout',district:'observatory',place:'sky',icon:'🔥',title:w('神殿聖火 · 倍數因數','Temple Fires · Multiples and Factors'),pin:w('🔥 神殿聖火','🔥 Temple fires'),
    lead:w('坐旁邊的熱氣球到天空之城，去海浪廣場找八個刻有數字的火盆。只點燃正確的數字，太陽神殿就會甦醒！','Ride the balloon beside us up to the Sky City. In the Wave Court there are eight braziers with numbers. Light only the right ones, and the Temple of the Sun will wake!'),
    levels:[w('初級 · 2、3、5 的倍數','Easy · multiples of 2, 3, 5'),w('中級 · 4 至 9 的倍數','Medium · multiples of 4 to 9'),w('高級 · 因數','Hard · factors')],effect:w('神殿會射出一道光柱，在小鎮抬頭也看得見。','A beam of light rises from the temple. You can see it from the town.')},
  {id:'foodchain',npc:'dock-otter',district:'marina',place:'sea',icon:'🐠',title:w('海底食物鏈 · 科學任務','Undersea Food Chain · Science'),pin:w('🐠 海底食物鏈','🐠 Food chain'),
    lead:w('潛入海中，游到西邊的巨貝廣場。把那裏的海洋生物按「誰吃誰」排在石台上，魚群就會回來！','Dive into the sea and swim to Giant Clam Plaza in the west. Put the sea creatures on the stands in the order of who eats whom, and the fish will come back!'),
    levels:[w('初級 · 三種生物','Easy · three creatures'),w('中級 · 四種生物','Medium · four creatures'),w('高級 · 生產者與消費者','Hard · producers and consumers')],effect:w('巨貝會發出光芒，大群魚兒圍着牠游。','The giant clam glows, and a great shoal circles round it.')},
];
export const deedOf=(npc:string)=>DEEDS.find(d=>d.npc===npc);
export interface DeedHost{
  zh:boolean;reduced:boolean;say(text:string,ms?:number):void;goal(text:string,detail:string):void;finish(formula:Words):void;
}
type Run={hint():void;stop():void;step?:(dt:number,pet:PetState)=>void;debug():unknown};

/** Runs one hands-on quest at a time on the stage, and keeps the town as the class has left it. */
export class Deeds {
  active?:{card:DeedCard;level:Level;run:Run;clue:Words;goal:string;detail:string;wrong:number;finished:boolean};
  near?:Usable;
  private pet:PetState={x:0,y:0,z:0,heading:0,height:1,place:null};
  private lastSentence='';
  constructor(readonly stage:Stage,readonly town:DeedTown,private readonly floor:(place:Place,x:number,z:number)=>number,private readonly host:DeedHost) {}
  private t=(words:Words)=>this.host.zh?words.zh:words.en;
  private say(zh:string,en:string,ms?:number){this.host.say(this.host.zh?zh:en,ms);}
  private on(place:Place,[x,z]:readonly number[],up=0):Spot{return this.at(place,x,z,up);}
  private at(place:Place,x:number,z:number,up=0):Spot{return {x,y:this.floor(place,x,z)+up,z};}

  begin(id:DeedId,level:Level,finish:(formula:Words)=>void) {
    this.stop();
    const card=DEEDS.find(d=>d.id===id)!;
    let clue=w('','');
    const tell=(words:Words)=>{clue=words;};
    const done=(formula:Words,delay=0)=>{
      if(!this.active||this.active.finished)return;
      this.active.finished=true;this.stage.after(delay,()=>{const was=this.active;this.active=undefined;this.near=undefined;was?.run.stop();this.stage.clear();finish(formula);});
    };
    const run=({paint:this.paint,treasure:this.treasure,planting:this.planting,stones:this.stones,circuit:this.circuit,cargo:this.cargo,recycle:this.recycle,planets:this.planets,braziers:this.braziers,foodchain:this.foodchain} as const)[id].call(this,level,tell,done);
    this.active={card,level,run,clue,goal:this.goalText,detail:this.detailText,wrong:0,finished:false};
    this.host.goal(this.goalText,this.detailText);
  }
  private goalText='';private detailText='';
  private show(goal:Words,detail:Words) {
    this.goalText=this.t(goal);this.detailText=this.t(detail);
    if(this.active){this.active.goal=this.goalText;this.active.detail=this.detailText;this.host.goal(this.goalText,this.detailText);}
  }
  stop() {
    const was=this.active;this.active=undefined;this.near=undefined;
    if(!was)return;
    was.run.stop();this.stage.clear();
    this.town.apply(was.card.id,this.town.done.has(was.card.id));
  }
  hint(){this.active?.run.hint();}
  act(){if(!this.near)return false;audio.sfx('tap');this.near.act();return true;}
  private right(at:Spot,colours=[0xffe27a,0xffffff,0x8ff0c8]){audio.sfx('coin');this.stage.burst({...at,y:at.y+.8},26,colours);}
  private wrong(){audio.sfx('lose');if(this.active)this.active.wrong++;}
  private pulse(item?:Item){if(!item)return;item.shake=1.6;this.stage.burst({x:item.object.position.x,y:item.object.position.y+1,z:item.object.position.z},18,[0xffe27a,0xfff4c0],1.2,3);}

  // ---------------------------------------------------------------- the fountain
  private paint(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=paintTask(level),{stage,town}=this,target=MIXES[task.target];let poured:Paint[]=[],settling=false;
    tell(task.clue);town.apply('paint',town.done.has('paint'));town.dyeFountain([.35,.62,.66],1);
    const items=(Object.keys(PAINTS) as Paint[]).map((p,i)=>{const [x,z]=SITES.fountain.buckets[i];return stage.item(p,'bucket-'+p,PAINTS[p],this.at(null,x,z),{label:level==='low'&&this.host.zh?PAINTS[p].zh+' '+PAINTS[p].en:PAINTS[p].en,scale:1.25,size:.9});});
    const show=()=>this.show(task.clue,poured.length?w('已倒入：'+poured.map(p=>PAINTS[p].zh).join(' + ')+` = ${mixOf(poured).zh}`,'Poured: '+poured.map(p=>PAINTS[p].en).join(' + ')+` = ${mixOf(poured).en}`):w(`要用 ${task.need.length} 種顏料`,`Use ${task.need.length} paints`));
    show();
    stage.use({at:()=>({x:SITES.fountain.x,y:this.pet.y,z:SITES.fountain.z}),reach:SITES.fountain.reach,verb:w('倒入噴泉','Pour in'),ready:()=>!!stage.carried&&!settling,act:()=>{
      const item=stage.carried!,colour=item.key as Paint,{x,z}=SITES.fountain,d=Math.hypot(this.pet.x-x,this.pet.z-z)||1,edge={x:x+(this.pet.x-x)/d*9.6,y:this.pet.y+1.1,z:z+(this.pet.z-z)/d*9.6};
      settling=true;stage.put(item,edge,()=>{
        const c=new T.Color().setRGB(...PAINTS[colour].rgb);
        stage.tween(.7,t=>{item.object.rotation.z=1.9*t;if(Math.random()<.6)stage.burst({x:edge.x-(this.pet.x-x)/d*.6,y:edge.y,z:edge.z-(this.pet.z-z)/d*.6},2,[c.getHex()],.5,.4);},()=>{
          item.object.rotation.z=0;stage.sendHome(item);poured.push(colour);
          const now=mixOf(poured);town.dyeFountain(now.rgb,120);show();
          if(poured.length<task.need.length){settling=false;return;}
          if([...new Set(poured)].sort().join('+')===task.target){
            this.right({x,y:this.pet.y+2,z});audio.sfx('win');
            for(let k=0;k<6;k++)stage.after(k*.25,()=>stage.burst({x:x+Math.cos(k)*5,y:this.pet.y+2.4,z:z+Math.sin(k)*5},30,[c.getHex(),new T.Color().setRGB(...target.rgb).getHex(),0xffffff],3,5));
            town.apply('paint',true,true);town.dyeFountain(target.rgb,75);
            done(w(task.need.map(p=>PAINTS[p].zh).join(' + ')+` = ${target.zh}（${target.en}）`,task.need.map(p=>PAINTS[p].en).join(' + ')+' = '+target.en),2.6);
          } else {
            this.wrong();this.say(`你調出了${now.zh}（${now.en}）！水正在流走，再試試別的組合。`,`You made ${now.en}! The water is clearing. Try other colours.`,3600);
            stage.after(2.6,()=>{if(this.active?.card.id!=='paint')return;poured=[];settling=false;town.dyeFountain([.35,.62,.66],1);show();});
          }
        });
      },.9);
    }});
    return {hint:()=>{const next=task.need.find(p=>!poured.includes(p));this.pulse(items.find(i=>i.key===next));this.say(`其中一種要用${PAINTS[next??task.need[0]].zh}！`,`One of them is ${PAINTS[next??task.need[0]].en}!`);},stop:()=>{},debug:()=>({need:task.need,poured})};
  }

  // ---------------------------------------------------------------- the meadow
  private treasure(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=treasureTask(level),{stage,town}=this,m=SITES.meadow,goal=this.at(null,m.x+task.dx,m.z+task.dz);let holes:T.Object3D[]=[],busy=false,found=false,reading='';
    tell(task.clue);town.showChest(false);
    const inField=()=>Math.hypot(this.pet.x-m.x,this.pet.z-m.z)<19&&this.pet.place===null;
    const flag=stage.label(this.host.zh?'🚩 起點':'🚩 START',this.at(null,m.x,m.z,2.7),{size:1});
    const compass=()=>{const e=this.pet.x-m.x,n=m.z-this.pet.z;return inField()?w(`你現在：${e>=0?'東 E':'西 W'} ${Math.abs(e).toFixed(0)} 米，${n>=0?'北 N':'南 S'} ${Math.abs(n).toFixed(0)} 米`,`You are ${Math.abs(e).toFixed(0)} m ${e>=0?'EAST':'WEST'} and ${Math.abs(n).toFixed(0)} m ${n>=0?'NORTH':'SOUTH'}`):w('先去松影村西邊的草地，找到紅旗','First find the red flag, in the meadow west of Pineshade Village');};
    this.show(task.clue,compass());
    stage.use({at:()=>({x:this.pet.x,y:this.pet.y,z:this.pet.z}),reach:99,verb:w('挖！','Dig!'),ready:()=>!busy&&!found&&inField()&&Math.hypot(this.pet.x-m.x,this.pet.z-m.z)>1.6,act:()=>{
      busy=true;const here=this.at(null,this.pet.x,this.pet.z),off=Math.hypot(here.x-goal.x,here.z-goal.z);
      stage.tween(.8,()=>{if(Math.random()<.55)stage.burst({...here,y:here.y+.1},3,[0x8a6240,0xb98d62,0x6d8a3c],1.4,2.4);},()=>{
        busy=false;
        if(off<1.7){
          found=true;const chest=stage.model('chest',1.25),lid=stage.model('chest-lid');lid.position.set(0,.60,-.36);chest.add(lid);stage.add(chest,{...goal,y:goal.y-1.2},.4);holes.push(chest);
          stage.tween(1.1,t=>{chest.position.y=goal.y-1.2+1.2*t;},()=>{stage.tween(.6,t=>{lid.rotation.x=-1.9*t;},()=>{audio.sfx('win');for(let k=0;k<5;k++)stage.after(k*.22,()=>stage.burst({...goal,y:goal.y+1},34,[0xffd24a,0xfff0a8,0xff9a5c],2.2,5));});});
          audio.sfx('evolve');stage.after(2.4,()=>{town.apply('treasure',true,true);town.showChest(false);});done(task.formula,3.4);
        } else {
          this.wrong();const mound=stage.model('mound',.8);stage.add(mound,here,Math.random()*3);holes.push(mound);
          const e=here.x-m.x,n=m.z-here.z;
          this.say(`這裏甚麼也沒有。你在紅旗的${e>=0?'東':'西'}面 ${Math.abs(e).toFixed(0)} 米、${n>=0?'北':'南'}面 ${Math.abs(n).toFixed(0)} 米。再看看指示！`,`Nothing here. You are ${Math.abs(e).toFixed(0)} m ${e>=0?'east':'west'} and ${Math.abs(n).toFixed(0)} m ${n>=0?'north':'south'} of the flag. Read the directions again!`,4200);
        }
      });
    }});
    return {hint:()=>{stage.burst({...goal,y:goal.y+.3},40,[0xffe27a,0xffffff],.6,4.5);this.say('看！寶藏的位置閃了一下！','Look! Something sparkled where the treasure is!');},
      step:()=>{const c=compass(),text=this.t(c);if(text!==reading){reading=text;this.show(task.clue,c);}},
      stop:()=>{holes.forEach(h=>h.removeFromParent());stage.unlabel(flag);town.showChest(town.done.has('treasure'));},debug:()=>({goal,found})};
  }

  // ---------------------------------------------------------------- the field
  private planting(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=plantTask(level),{stage,town}=this,plots=town.plots(),planted=new Set<number>();let last=-1,ringing=false;
    tell(task.clue);town.apply('planting',false);if(level==='high')void FIELD;
    const cup=stage.model('bell-cup'),b=SITES.bell;cup.position.copy(new T.Vector3(b.x,this.floor(null,b.x,b.z)+2.12,b.z));stage.group.add(cup);
    const count=stage.label('0',{x:SITES.field.x,y:this.floor(null,SITES.field.x,SITES.field.z)+2.5,z:SITES.field.z-3.2},{size:1.15,tone:'green'});
    const show=()=>{stage.relabel(count,'🌷 '+planted.size,'green');this.show(task.clue,w(`已種 ${planted.size} 棵 · 種好後敲金鐘`,`${planted.size} planted · ring the bell when ready`));};show();
    const set=(i:number,on:boolean)=>{if(on)planted.add(i);else planted.delete(i);town.grow(i,on);audio.sfx(on?'decorate':'step');if(on)stage.burst({...plots[i],y:plots[i].y+.2},8,[0x8a6240,0x9fd070],.8,1.8);show();};
    const under=()=>this.pet.place===null?plots.findIndex(p=>Math.abs(p.x-this.pet.x)<.50&&Math.abs(p.z-this.pet.z)<.50):-1;
    stage.use({at:()=>({x:this.pet.x,y:this.pet.y,z:this.pet.z}),reach:99,verb:w('拔走','Pull up'),ready:()=>planted.has(under()),act:()=>{const i=under();if(i>=0){set(i,false);last=i;}}});
    stage.use({at:()=>({x:b.x,y:this.pet.y,z:b.z}),reach:2.4,verb:w('敲鐘','Ring'),ready:()=>!ringing&&under()<0,act:()=>{
      ringing=true;audio.sfx('happy');stage.tween(1.3,t=>{cup.rotation.x=.55*Math.sin(t*18)*(1-t);},()=>{
        ringing=false;const trouble=checkPlanting(task,[...planted].map(i=>[i%6,Math.floor(i/6)] as const));
        if(trouble){this.wrong();this.say(trouble.zh,trouble.en,4200);return;}
        audio.sfx('win');[...planted].forEach((i,k)=>stage.after(k*.05,()=>stage.burst({...plots[i],y:plots[i].y+.6},9,[0xf7a8c8,0xffe27a,0xb58cff],1.4,3.4)));
        stage.after(1.6,()=>town.apply('planting',true,true));done(task.formula,3);
      });
    }});
    return {hint:()=>{this.say(level==='high'?`先算 24 ÷ 分母，再 × 分子。`:`每行的花要上下對齊，排成長方形。`,level==='high'?'Divide 24 by the bottom number, then multiply by the top.':'Line the rows up so they make a rectangle.',3600);},
      step:()=>{const i=under();if(i===last)return;last=i;if(i>=0&&!planted.has(i)&&!this.active?.finished)set(i,true);},
      stop:()=>{cup.removeFromParent();stage.unlabel(count);},debug:()=>({task,planted:[...planted],plots})};
  }

  // ---------------------------------------------------------------- the lagoon
  private stones(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const language=this.host.zh?'zh' as const:'en' as const,{words}=sentenceTask(level,language,this.lastSentence),{stage,town}=this;let next=0,arrived=false;
    this.lastSentence=words.join(' ');
    tell(w('按正確次序讀出字石，組成通順的句子，一步步走到湖心！','Read the word stones in order to make a sentence, then walk across to the lotus!'));
    town.apply('stones',false);town.layStones(words.length,false);
    const places=shuffle(SITES.lagoon.slabs).slice(0,words.length),tops:T.Sprite[]=[];
    const show=()=>this.show(w('讀出字石，重組句子','Put the sentence in order'),next<words.length?w('「'+joinSentence(words.slice(0,next),language)+'＿＿」','“'+words.slice(0,next).join(' ')+' ___”'):w('句子完成！走過石路，到湖心叫醒蓮花！','The sentence is finished! Cross the stones and wake the lotus!'));show();
    const order=shuffle(words.map((_,i)=>i));
    const slabs=order.map((index,k)=>{const [x,z]=places[k],item=stage.item(String(index),'slab',w(words[index],words[index]),this.at(null,x,z),{label:words[index],yaw:Math.atan2(42-x,124-z)+.4*Math.sin(k*2),size:1.0,usable:false});
      stage.use({at:()=>item.object.position,reach:2,verb:w('讀','Read'),ready:()=>!item.placed&&next<words.length,act:()=>{
        if(words[index]!==words[next]){this.wrong();item.shake=1;const said=joinSentence([...words.slice(0,next),words[index]],language);this.say(`「${said}…」讀起來不通順，再想想！`,`“${said}…” does not sound right. Think again!`,3000);return;}
        item.placed=true;this.right(item.object.position);stage.relabel(item.label!,words[index],'green');
        stage.tween(.9,t=>{item.object.position.y=item.home.y-1.25*t;});
        const i=next++;town.raiseStone(i);const top=town.stoneTop(i);stage.after(.5,()=>{stage.burst({...top,y:.4},26,[0xbfefff,0xffffff],1.8,3.2);tops.push(stage.label(words[i],{...top,y:1.25},{size:.95,tone:'green'}));});
        show();if(next===words.length)audio.sfx('happy');
      }});return item;});
    return {hint:()=>{const item=slabs.find(s=>!s.placed&&words[+s.key]===words[next]);if(item)this.pulse(item);else this.say('句子已經完成，走過石路到湖心吧！','The sentence is done. Walk across the stones!');},
      step:()=>{const [x,z]=SITES.lagoon.to;if(next<words.length||arrived||this.pet.place!==null||Math.hypot(this.pet.x-x,this.pet.z-z)>2.3)return;
        arrived=true;town.openLotus(true);audio.sfx('evolve');for(let k=0;k<7;k++)stage.after(.5+k*.22,()=>stage.burst({x,y:1.6,z},26,[0xffc0d8,0xfff0a8,0xffffff],2.4,4.4));
        town.apply('stones',true,true);done(w(joinSentence(words,language),words.join(' ')),3.6);},
      stop:()=>tops.forEach(t=>stage.unlabel(t)),debug:()=>({words,next,slabs:slabs.map(s=>({word:words[+s.key],placed:s.placed,x:s.home.x,z:s.home.z})),stones:town.stoneSpots(words.length),lotus:SITES.lagoon.to})};
  }

  // ---------------------------------------------------------------- the circuit
  private circuit(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=circuitTask(level),{stage,town}=this,s=SITES.circuit;tell(task.clue);
    town.apply('circuit',false);const nodes=town.layCircuit(task.gaps.length).map(n=>n.clone()),filled:(Item|undefined)[]=task.gaps.map(()=>undefined);town.power(1,false);
    const items=task.bits.map((b,i)=>stage.item(b.id,b.model,b,this.on(null,s.bits[i]),{scale:1.15,size:.85,yaw:i*1.3}));
    const tags=nodes.map((n,i)=>stage.label(task.gaps[i]==='conductor'?(this.host.zh?'缺口':'GAP'):(this.host.zh?'開關手柄':'SWITCH HANDLE'),{x:n.x,y:n.y+1.15,z:n.z},{size:.8,tone:task.gaps[i]==='conductor'?'gold':'blue'}));
    const show=()=>this.show(task.clue,w(`已接好 ${filled.filter(Boolean).length}/${task.gaps.length}`,`${filled.filter(Boolean).length} of ${task.gaps.length} done`));show();
    nodes.forEach((n,i)=>stage.use({at:()=>n,reach:1.8,verb:w('放進去','Put in'),ready:()=>!!stage.carried&&!filled[i],act:()=>{
      const item=stage.carried!,bit=task.bits.find(b=>b.id===item.key)!;
      stage.put(item,{x:n.x,y:n.y-.02,z:n.z},()=>{
        const good=bit.conducts===(task.gaps[i]==='conductor');
        if(!good){
          this.wrong();stage.burst({x:n.x,y:n.y+.4,z:n.z},12,[0x777777,0x999999],.8,1.6);
          this.say(task.gaps[i]==='conductor'?bit.why.zh+'燈泡沒有亮！':`${bit.zh}會導電，用來做手柄會觸電，很危險！`,task.gaps[i]==='conductor'?bit.why.en+' The bulb stays dark!':`The ${bit.en} conducts electricity. As a handle it would give you a shock!`,4200);
          stage.after(.9,()=>stage.sendHome(item,true));return;
        }
        filled[i]=item;this.right(n,[0xffe27a,0x9fdcff,0xffffff]);stage.relabel(tags[i],'✓ '+this.t(bit),'green');
        let live=1;while(live<=task.gaps.length&&filled[live-1])live++;town.power(live,false);show();
        if(filled.every(Boolean)){
          audio.sfx('win');town.power(9,true);town.nightfall(16,.72);stage.after(.8,()=>town.apply('circuit',true,true));
          for(let k=0;k<8;k++)stage.after(.8+k*.2,()=>{const [x,z]=s.poles[k%5];stage.burst({x,y:this.floor(null,x,z)+4.4,z},22,[0xffd27a,0xff9d6e,0x8fe0c8],2,2.4);});
          done(w('導體（金屬）讓電流通過；絕緣體（木、橡膠、塑膠、玻璃）不讓電流通過。','Conductors (metals) let the current pass. Insulators (wood, rubber, plastic, glass) do not.'),4);
        } else this.say(bit.why.zh,bit.why.en,2600);
      });
    }}));
    return {hint:()=>{const i=filled.findIndex(f=>!f),want=task.gaps[i]==='conductor',bit=task.bits.find(b=>b.conducts===want&&!filled.some(f=>f?.key===b.id));this.pulse(items.find(x=>x.key===bit?.id));this.say(want?'想想看：哪一件是金屬做的？':'想想看：哪一件不會導電？',want?'Which of them is made of metal?':'Which of them does not conduct?');},
      stop:()=>{tags.forEach(t=>stage.unlabel(t));town.layCircuit(1);const lit=town.done.has('circuit');town.power(lit?9:0,lit);},debug:()=>({gaps:task.gaps,bits:task.bits.map(b=>({id:b.id,conducts:b.conducts})),nodes:nodes.map(n=>({x:n.x,z:n.z})),filled:filled.map(f=>f?.key)})};
  }

  // ---------------------------------------------------------------- the boat
  private cargo(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=cargoTask(level),{stage,town}=this,q=SITES.quay,aboard:Item[]=[];let sailed=false;tell(task.clue);town.apply('cargo',false);
    const grams=(i:Item)=>task.crates[+i.key].grams,total=()=>aboard.reduce((a,i)=>a+grams(i),0),kg=(g:number)=>(g/1000)+' kg';
    const items=task.crates.map((c,i)=>stage.item(String(i),'crate',w(c.label,c.label),this.on(null,q.crates[i]),{label:c.label,yaw:i*.7,scale:.92,size:.8,tone:'gold'}));
    const board=stage.label('',{x:q.boat[0],y:5.6,z:q.boat[1]},{size:1.5,tone:'blue'});
    const show=()=>{stage.relabel(board,`${kg(total())} / ${task.label}`,total()===task.target?'green':'blue');this.show(task.clue,w(`船上：${kg(total())} / ${task.label}`,`Aboard: ${kg(total())} / ${task.label}`));};show();
    const edge=this.at(null,q.x,q.z);
    stage.use({at:()=>edge,reach:3.4,verb:w('搬上船','Load'),ready:()=>!!stage.carried&&!sailed,act:()=>{
      const item=stage.carried!;aboard.push(item);stage.put(item,town.deckSpot(aboard.length-1),()=>{
        town.loadBoat(total()/task.target,total()>task.target?.16:0);show();stage.burst({x:q.boat[0],y:.3,z:q.boat[1]},18,[0xbfefff,0xffffff],2.4,1.8);
        if(total()===task.target){
          sailed=true;audio.sfx('win');this.right({x:q.boat[0],y:2,z:q.boat[1]});
          const crew=[...aboard],from=crew.map(i=>i.object.position.clone().sub(town.boat.position));
          stage.after(1,()=>{town.setSail();stage.tween(4.2,()=>crew.forEach((i,k)=>i.object.position.copy(town.boat.position).add(from[k])));});
          stage.after(1.2,()=>town.apply('cargo',true,true));done(w(task.formula,task.formula),5);
        } else if(total()>task.target){
          this.wrong();this.say(`太重了！現在 ${kg(total())}，比 ${task.label} 多了 ${kg(total()-task.target)}。`,`Too heavy! ${kg(total())} is ${kg(total()-task.target)} more than ${task.label}.`,4200);
          stage.after(1.3,()=>{const back=aboard.pop();if(back)stage.sendHome(back,true);town.loadBoat(total()/task.target);show();});
        } else {audio.sfx('decorate');this.say(`還差 ${kg(task.target-total())}。`,`${kg(task.target-total())} to go.`,2200);}
      },1.4);
    }});
    stage.use({at:()=>edge,reach:3.4,verb:w('搬回一箱','Unload one'),ready:()=>!stage.carried&&aboard.length>0&&!sailed&&!aboard[aboard.length-1].busy,act:()=>{const back=aboard.pop()!;stage.sendHome(back);town.loadBoat(total()/task.target);show();}});
    return {hint:()=>{this.say(`正確的組合是 ${task.formula.split(' = ')[0].split(' + ').length} 箱。先找一箱，再想想還差多少。`,`The right load is ${task.formula.split(' = ')[0].split(' + ').length} crates. Choose one, then work out what is left.`,4200);},
      stop:()=>{stage.unlabel(board);if(!town.done.has('cargo'))town.berth();},debug:()=>({target:task.target,formula:task.formula,crates:items.map(i=>({key:i.key,label:task.crates[+i.key].label,grams:grams(i),x:i.home.x,z:i.home.z})),edge,total:total()})};
  }

  // ---------------------------------------------------------------- the village
  private recycle(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=recycleTask(level),{stage,town}=this;let cleared=0;tell(task.clue);town.apply('recycle',false);town.hideLitter();
    const all=['blue','yellow','brown','green','grey'] as const,tags=task.bins.map(b=>{const [x,z]=SITES.bins[all.indexOf(b)];return stage.label(this.t(BINS[b]),this.at(null,x,z,1.9),{size:.95,tone:'blue'});});
    const items=task.litter.map((l,i)=>stage.item(l.id,l.id,l,this.on(null,SITES.litter[i]),{scale:1.45,size:.75,yaw:i*1.4}));
    const show=()=>this.show(task.clue,w(`已分類 ${cleared}/${items.length}`,`${cleared} of ${items.length} sorted`));show();
    task.bins.forEach(b=>{const [x,z]=SITES.bins[all.indexOf(b)],mouth=this.at(null,x,z,1.15);stage.use({at:()=>mouth,reach:1.7,verb:w('放入'+BINS[b].zh+'桶','Into '+BINS[b].en),ready:()=>!!stage.carried,act:()=>{
      const item=stage.carried!,l=task.litter.find(x=>x.id===item.key)!;
      if(l.bin!==b){this.wrong();stage.put(item,{...mouth,y:mouth.y+.4},()=>stage.sendHome(item,true));this.say(l.why?l.why.zh:`${l.zh}不是${BINS[b].zh}，想想它是甚麼物料做的？`,l.why?l.why.en:`The ${l.en} is not ${BINS[b].en.toLowerCase()}. What is it made of?`,3600);return;}
      stage.put(item,mouth,()=>{
        item.object.visible=false;cleared++;this.right(mouth,[0x8fe0a8,0xffffff,0xffe27a]);show();
        if(cleared===items.length){audio.sfx('win');for(let k=0;k<7;k++)stage.after(k*.2,()=>stage.burst({x:180+k*2.4,y:mouth.y+.6,z:142+(k%3)*3},24,[0xff9d3c,0x4fb4ff,0xffd84a,0xf27ac0],2,4));
          stage.after(.8,()=>town.apply('recycle',true,true));done(w('藍色回收廢紙、黃色回收金屬、啡色回收塑膠'+(task.bins.includes('green')?'、綠色回收玻璃':'')+'。骯髒的紙不能回收。','Blue for paper, yellow for metal, brown for plastic'+(task.bins.includes('green')?', green for glass':'')+'. Dirty paper cannot be recycled.'),3);}
      },1);
    }});});
    return {hint:()=>{const c=stage.carried,l=c&&task.litter.find(x=>x.id===c.key);if(l){const i=task.bins.indexOf(l.bin);stage.burst(this.on(null,SITES.bins[all.indexOf(l.bin)],2),26,[0xffe27a],1,3);void i;this.say(`看看哪個桶在閃！`,'Look which bin is sparkling!');}else this.pulse(items.find(i=>!i.placed));},
      stop:()=>tags.forEach(t=>stage.unlabel(t)),debug:()=>({bins:task.bins.map(b=>({bin:b,x:SITES.bins[all.indexOf(b)][0],z:SITES.bins[all.indexOf(b)][1]})),litter:items.map((i,k)=>({key:i.key,bin:task.litter[k].bin,x:i.home.x,z:i.home.z,placed:i.placed})),cleared})};
  }

  // ---------------------------------------------------------------- the planets
  private planets(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=planetTask(level),{stage,town}=this,h=SITES.heavens;tell(task.clue);town.apply('planets',false);
    const spot=(i:number)=>this.at(null,h.x+(i+1)*h.step,h.z,.74),scale=(i:number)=>[1,1,1,1,.78,.62,.9,.9][i],filled=new Set<number>(),set:T.Object3D[]=[],tags:T.Sprite[]=[];
    const name=(i:number)=>level==='high'?PLANETS[i].en:this.host.zh?PLANETS[i].zh+' '+PLANETS[i].en:PLANETS[i].en;
    tags.push(stage.label(this.host.zh?'太陽 Sun':'Sun',this.at(null,h.x,h.z,2.2),{size:.75,tone:'gold'}));
    PLANETS.forEach((p,i)=>{if(task.missing.includes(i))tags.push(stage.label('？',{...spot(i),y:spot(i).y+.75},{size:.75,tone:'blue'}));else{filled.add(i);set.push(stage.add(stage.model(p.id,scale(i)),spot(i)));tags.push(stage.label(name(i),{...spot(i),y:spot(i).y+1.1},{size:.62}));}});
    const loose=shuffle(h.loose),items=task.missing.map((i,k)=>stage.item(String(i),PLANETS[i].id,PLANETS[i],this.on(null,loose[k]),{label:name(i),size:.95,scale:scale(i)}));
    const left=()=>task.missing.filter(i=>!filled.has(i)).length,show=()=>this.show(task.clue,w(`還差 ${left()} 個行星`,`${left()} planets to go`));show();
    task.missing.forEach(i=>stage.use({at:()=>spot(i),reach:1.15,verb:w('放上石台','Set down'),ready:()=>!!stage.carried&&!filled.has(i),act:()=>{
      const item=stage.carried!,got=+item.key;
      if(got!==i){this.wrong();stage.put(item,spot(i),()=>stage.sendHome(item,true));
        const before=got?PLANETS[got-1]:w('太陽','the Sun'),after=got<7?PLANETS[got+1]:undefined;
        this.say(after?`${PLANETS[got].zh}的位置在${before.zh}和${after.zh}之間。`:`${PLANETS[got].zh}是離太陽最遠的行星。`,after?`${PLANETS[got].en} belongs between ${before.en} and ${after.en}.`:`${PLANETS[got].en} is the farthest planet from the Sun.`,3800);return;}
      filled.add(i);stage.put(item,spot(i),()=>{
        this.right(spot(i));stage.relabel(tags[i+1],name(i),'green');if(item.label)item.label.material.opacity=0;show();
        if(!left()){
          audio.sfx('evolve');const all=[...set,...items.map(x=>x.object)];town.nightfall(80,1);
          stage.tween(3,t=>{all.forEach((o,k)=>{o.position.y=spot(0).y+9*t*t;o.rotation.y+=.05;o.position.x+=Math.sin(k+t*5)*.02;});});
          stage.after(1.5,()=>town.apply('planets',true,true));
          done(w('水星 → 金星 → 地球 → 火星 → 木星 → 土星 → 天王星 → 海王星','Mercury → Venus → Earth → Mars → Jupiter → Saturn → Uranus → Neptune'),5.5);
        }
      });
    }}));
    return {hint:()=>{const i=task.missing.find(i=>!filled.has(i));if(i===undefined)return;this.pulse(items.find(x=>+x.key===i));this.say(`第 ${i+1} 個行星是${PLANETS[i].zh}，它在閃！`,`Planet number ${i+1} is ${PLANETS[i].en}. It is sparkling!`);},
      stop:()=>{set.forEach(o=>o.removeFromParent());tags.forEach(t=>stage.unlabel(t));},debug:()=>({missing:task.missing.map(i=>({key:String(i),id:PLANETS[i].id,slot:spot(i)})),items:items.map(x=>({key:x.key,x:x.home.x,z:x.home.z,placed:x.placed}))})};
  }

  // ---------------------------------------------------------------- the sky's fires
  private braziers(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=fireTask(level),{stage,town}=this;tell(task.clue);town.apply('braziers',false);
    const lit=new Set<number>(),flames:T.Object3D[]=[],want=task.numbers.filter(task.right).length,tags=task.numbers.map((n,i)=>{const p=town.fires[i].position;return stage.label(String(n),{x:p.x,y:p.y+2.2,z:p.z},{size:1.25,tone:'paper'});});
    const show=()=>this.show(task.clue,this.pet.place==='sky'?w(`已點燃 ${lit.size}/${want}`,`${lit.size} of ${want} alight`):w('坐熱氣球（或飛）上天空之城的海浪廣場','Take the balloon (or fly) to the Wave Court in the Sky City'));show();
    let shown:Place=null;
    task.numbers.forEach((n,i)=>{const p=town.fires[i].position;stage.use({at:()=>p,reach:1.9,verb:w('點火','Light'),ready:()=>!lit.has(i)&&this.pet.place==='sky',act:()=>{
      const fire=stage.fire(.95);stage.add(fire,{x:p.x,y:p.y+1.0,z:p.z});
      if(!task.right(n)){this.wrong();const why=task.why(n);this.say(why.zh,why.en,4400);stage.after(.7,()=>{fire.removeFromParent();stage.burst({x:p.x,y:p.y+1.3,z:p.z},22,[0x666666,0x8c8c8c],.7,2.6);});return;}
      lit.add(i);flames.push(fire);this.right({x:p.x,y:p.y+.8,z:p.z},[0xffb24a,0xffe27a,0xff6a3c]);stage.relabel(tags[i],n+' ✓','green');show();
      if(lit.size===want){
        audio.sfx('evolve');stage.after(1,()=>town.apply('braziers',true,true));
        for(let k=0;k<8;k++)stage.after(k*.2,()=>stage.burst({x:121+Math.cos(k*.8)*4,y:SKY_ORIGIN.y+12,z:65+Math.sin(k*.8)*4},26,[0xffd24a,0xffffff],2.5,5));
        done(w(`${task.clue.zh.replace(/只點燃 |！/g,'')}：${task.numbers.filter(task.right).sort((a,b)=>a-b).join('、')}`,`${task.clue.en.replace(/Light only the |!/g,'')}: ${task.numbers.filter(task.right).sort((a,b)=>a-b).join(', ')}`),4.5);
      }
    }});});
    return {hint:()=>{const i=task.numbers.findIndex((n,k)=>task.right(n)&&!lit.has(k));if(i>=0){const p=town.fires[i].position;stage.burst({x:p.x,y:p.y+1.4,z:p.z},30,[0xffe27a],1,4);this.say('有一個正確的火盆閃了一下！','One of the right braziers sparkled!');}},
      step:()=>{if(this.pet.place!==shown){shown=this.pet.place;show();}},
      stop:()=>{flames.forEach(f=>f.removeFromParent());tags.forEach(t=>stage.unlabel(t));},debug:()=>({numbers:task.numbers.map((n,i)=>({n,right:task.right(n),x:town.fires[i].position.x,z:town.fires[i].position.z})),lit:lit.size,want})};
  }

  // ---------------------------------------------------------------- the clam's neighbours
  private foodchain(level:Level,tell:(c:Words)=>void,done:(f:Words,delay?:number)=>void):Run {
    const task=chainTask(level),{stage,town}=this,c=SITES.chain,filled=new Set<number>(),first=Math.floor((5-task.chain.length)/2);tell(task.clue);town.apply('foodchain',false);
    const spot=(i:number)=>this.at('sea',c.x+(i+first-2)*c.step,c.z,.84);
    const tags=task.chain.map((_,i)=>stage.label(this.t(task.roles[i]),{...spot(i),y:spot(i).y+1.5},{size:.85,tone:'blue'})),arrows=task.chain.slice(1).map((_,i)=>stage.label('➜',{x:(spot(i).x+spot(i+1).x)/2,y:spot(i).y+.35,z:c.z},{size:.8,tone:'gold'}));
    const loose=shuffle(c.loose),items=[...task.chain,...task.extra].map((id,k)=>stage.item(id,id,CREATURES[id],this.on('sea',loose[k]),{scale:id==='shark'?.8:1.25,size:.95}));
    let shown:Place|undefined;const show=()=>this.show(task.clue,this.pet.place==='sea'?w(`已排好 ${filled.size}/${task.chain.length}`,`${filled.size} of ${task.chain.length} placed`):w('潛入海中，游到西邊發光的巨貝廣場','Dive, and swim west to the glowing Giant Clam Plaza'));show();
    task.chain.forEach((id,i)=>stage.use({at:()=>spot(i),reach:1.35,verb:w('放上石台','Set down'),ready:()=>!!stage.carried&&!filled.has(i)&&this.pet.place==='sea',act:()=>{
      const item=stage.carried!;
      if(item.key!==id){
        this.wrong();stage.put(item,spot(i),()=>stage.sendHome(item,true));const me=CREATURES[item.key],at=task.chain.indexOf(item.key);
        this.say(item.key==='seaweed'?'海藻能自己製造食物，是生產者，應該排在第一位。':at<0?`${me.zh}不在這條食物鏈裏。`:`想想看：${me.zh}會吃${CREATURES[task.chain[at-1]].zh}。`,item.key==='seaweed'?'Seaweed makes its own food. It is the producer, so it comes first.':at<0?`The ${me.en} is not in this chain.`:`Think: a ${me.en} eats ${CREATURES[task.chain[at-1]].en}.`,3800);return;
      }
      filled.add(i);stage.put(item,spot(i),()=>{
        this.right(spot(i),[0x8ff0ff,0xffffff,0xffb0e0]);stage.relabel(tags[i],this.t(CREATURES[id]),'green');if(item.label)item.label.material.opacity=0;show();
        if(filled.size===task.chain.length){audio.sfx('win');for(let k=0;k<8;k++)stage.after(k*.22,()=>stage.burst({x:-94+Math.cos(k*.8)*5,y:spot(0).y+.5,z:126+Math.sin(k*.8)*5},26,[0x8ff0ff,0xff9ae0,0xffffff],1.8,4.5));
          stage.after(.6,()=>town.apply('foodchain',true,true));const names=(key:'zh'|'en')=>task.chain.map(x=>CREATURES[x][key]).join(' → ');done(w(names('zh')+'（箭嘴表示「被吃」）',names('en')+' (the arrow means “is eaten by”)'),4);}
      });
    }}));
    return {hint:()=>{const i=task.chain.findIndex((_,k)=>!filled.has(k));this.pulse(items.find(x=>x.key===task.chain[i]));this.say(`第 ${i+1} 個是${CREATURES[task.chain[i]].zh}！`,`Number ${i+1} is the ${CREATURES[task.chain[i]].en}!`);},
      step:()=>{if(this.pet.place!==shown){shown=this.pet.place;show();}},
      stop:()=>{tags.forEach(t=>stage.unlabel(t));arrows.forEach(t=>stage.unlabel(t));},debug:()=>({chain:task.chain.map((id,i)=>({id,slot:spot(i)})),items:items.map(x=>({key:x.key,x:x.home.x,z:x.home.z})),filled:filled.size})};
  }

  update(time:number,dt:number,pet:PetState,camera:T.PerspectiveCamera,view:{ratio:number;height:number},overview:boolean,free:boolean) {
    this.pet=pet;
    // What is carried stays in the part of the world it belongs to.
    const held=this.stage.carried;if(held&&this.active&&pet.place!==this.active.card.place)this.stage.sendHome(held);
    if(this.active&&!this.active.finished)this.active.run.step?.(dt,pet);
    this.near=free&&this.active&&!this.active.finished?this.stage.nearest(pet):undefined;
    this.town.update(time,dt,pet,camera,view,overview);
    this.stage.update(time,dt,pet,camera,view.height,this.near);
  }
  debug(){return this.active?{id:this.active.card.id,level:this.active.level,finished:this.active.finished,carrying:this.stage.carried?.key,near:this.near?.verb.en,...this.active.run.debug() as object}:null;}
  release(){this.stop();this.town.release();this.stage.release();}
}
