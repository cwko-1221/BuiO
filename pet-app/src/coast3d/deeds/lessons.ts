import { shuffle, type Level, type Words } from './content';
import { TRIAL_MODELS, residentRealm, type TrialModelId } from '../trial-placements';
import type { NpcStoryProfile } from '../npc-stories';

const w=(zh:string,en:string):Words=>({zh,en});
export const LESSON_IDS=["bearings","sundial","orchard","diving","pearls","reef","sails","silk","starChart","tides"] as const;
export type LessonId=typeof LESSON_IDS[number];
export const isLesson=(id:string):id is LessonId=>LESSON_IDS.some(k=>k===id);
type Point=readonly [number,number];
function lesson(npc:TrialModelId,district:string,icon:string,name:Words,title:Words,topic:Words,story:Words,levels:readonly [Words,Words,Words],spots:readonly [Point,Point,Point],accent:string){
  const place=residentRealm(TRIAL_MODELS[npc].area);
  const pin=w(icon+' '+topic.zh,icon+' '+topic.en);
  const lead=w(story.zh+' 走到發光的物件旁，按「互動」選出答案，完成三次挑戰。',story.en+' Walk up to a glowing object and interact to answer all three challenges.');
  return {npc,district,place,icon,name,title,topic,pin,story,levels,spots,accent,lead,
    effect:w('三次都答對後，這裡會亮起一圈金星。','Solve all three to light a ring of golden stars here.')};
}
export const LESSONS:Record<LessonId,ReturnType<typeof lesson>>={
  bearings:lesson('swallow-aeronaut','arrival','🎈',w('家燕小晴','Sunny the Swallow'),w('熱氣球領航員','Balloon Pilot'),w('雲端導航','Cloud Compass'),w('風把航線圖吹走了！幫我找出熱氣球的航向。','The wind took my map! Help me steer the balloons.'),[w('方向','Directions'),w('轉彎','Turns'),w('角度','Angles')],[[118.1,106.6],[121,105.9],[123.9,106.6]],'#4599cc'),
  sundial:lesson('lion-sunwarden','palace','☀️',w('小獅子曦曦','Sol the Lion'),w('聖火守護者','Flame Keeper'),w('神殿報時','Temple Clocks'),w('神殿每天響鐘三次，我要準時換班。','The temple bell rings three times. Help me start my shifts on time.'),[w('整點','Hours'),w('半小時','Half hours'),w('跨小時','Elapsed time')],[[118.4,42.6],[121,42.6],[123.6,42.6]],'#d68731'),
  orchard:lesson('chinchilla-orchardist','tree','🍎',w('龍貓蜜梨','Perry the Chinchilla'),w('金蘋果園丁','Orchard Keeper'),w('金蘋果分籃','Apple Baskets'),w('金蘋果熟了，每籃都要分得一樣多。','The golden apples are ripe. Each basket needs an equal share.'),[w('加法','Addition'),w('平分','Division'),w('分數','Fractions')],[[70,46.3],[72.8,46.9],[75.6,46.3]],'#779942'),
  diving:lesson('turtle-mechanic','arrival','⚙️',w('海龜阿潛','Dipper the Turtle'),w('潛水鐘技師','Dive Mechanic'),w('潛水鐘深度','Diving Bells'),w('潛水鐘正在試航，幫我檢查深度計。','Help me check the depth gauges on the diving bells.'),[w('下潛','Dive'),w('上浮','Rise'),w('海拔','Elevation')],[[-97,158.6],[-94,158],[-91,158.6]],'#239984'),
  pearls:lesson('axolotl-curator','palace','🦪',w('六角恐龍珠珠','Pearl the Axolotl'),w('珍珠保管員','Pearl Keeper'),w('珍珠數列','Pearl Patterns'),w('項鏈少了三顆珠子，找出數列中缺少的數。','Three pearls are missing from my necklace. Find the missing numbers.'),[w('數數','Counting'),w('等差','Steps'),w('倍增','Doubling')],[[-95.6,105.6],[-92.8,106.2],[-90,105.6]],'#c574a8'),
  reef:lesson('clownfish-reefkeeper','coral','🪸',w('小丑魚小葵','Annie the Clownfish'),w('珊瑚護理員','Reef Keeper'),w('珊瑚觀察站','Reef Survey'),w('我在記錄珊瑚礁的鄰居，來認識牠們的特徵吧！','Help me identify our reef neighbours by their features.'),[w('外形','Shapes'),w('呼吸','Breathing'),w('分類','Animal groups')],[[-57,90],[-54.2,90.6],[-51.4,90]],'#d9794b'),
  sails:lesson('seal-sailmaker','harbour','⛵',w('海豹帆帆','Finn the Seal'),w('修帆師','Sailmaker'),w('帆布工場','Sail Loft'),w('帆船明早出海，幫我量好帆布再裁剪。','Our ships sail at dawn. Help me measure the cloth.'),[w('長度','Length'),w('周界','Perimeter'),w('面積','Area')],[[143.4,254.4],[146,253.6],[148.6,254.4]],'#bd6648'),
  silk:lesson('beaver-lanternmaker','harbour','🏮',w('河狸阿燈','Glow the Beaver'),w('燈籠匠','Lantern Maker'),w('彩燈英語','Lantern English'),w('客人用英文訂燈籠，幫我找出他們想要的顏色。','Read the orders and match the colours to the lanterns.'),[w('顏色','Colours'),w('單字','Words'),w('句子','Sentences')],[[143.6,228.2],[146,229],[148.4,228.2]],'#ce5347'),
  starChart:lesson('fennec-cartographer','observatory','⭐',w('耳廓狐小弦','Lyra the Fennec'),w('星圖師','Star Mapper'),w('星座連線','Star Shapes'),w('我把星星連成圖案了。你認得這些多邊形嗎？','I joined the stars into shapes. Can you identify the polygons?'),[w('邊數','Sides'),w('頂點','Vertices'),w('內角和','Angle sums')],[[181.4,44.2],[184,44.7],[186.6,44.2]],'#7766c2'),
  tides:lesson('puffin-tidewatcher','marina','🌊',w('海鸚小汐','Tilly the Puffin'),w('潮汐觀測員','Tide Watcher'),w('潮位記錄','Tide Log'),w('浮標記下潮位變化，幫我讀出水位。','Help me read the changing water level at the buoys.'),[w('升降','Change'),w('厘米','Centimetres'),w('平均值','Mean')],[[219.4,107.9],[222,106.9],[224.6,105.9]],'#318ea8')
};
const fieldNotes:Record<LessonId,Words>={
  bearings:w('我把北方畫在地圖上面。看，朝北飛時，右邊就是東方！','I drew north at the top of my map. When I fly north, east is on my right!'),
  sundial:w('鐘面有十二個大格。分針走過一格，守衛就多站了五分鐘。','Each big mark the minute hand passes means five more minutes on guard.'),
  orchard:w('我每次給每個籃子放一個蘋果，這樣就不會偏心啦。','I put one apple in each basket in turn. That keeps it fair!'),
  diving:w('海龜要浮上水面呼吸。上浮時，深度計上的數字就會變小。','I come up for air. Watch the depth gauge count down as I rise!'),
  pearls:w('我會比較相鄰兩顆珍珠的數字，看看每次加多少，或乘多少。','I compare neighbouring pearls. Do I add the same number or multiply each time?'),
  reef:w('我的家是海葵，牠的觸手能保護我。別看牠像花，其實牠是動物！','I shelter in an anemone. Its tentacles protect me. It looks like a flower but it is an animal!'),
  sails:w('我先量帆布的周界，才知道要用多長的繩子包邊。','I measure the perimeter first. That tells me how much rope I need along the edge.'),
  silk:w('我把紅、藍、黃三色燈籠掛成一排。跟我唸一次，red、blue、yellow！','Say the colours of my lanterns with me. Red, blue, yellow!'),
  starChart:w('試試從五邊形的一個頂點畫兩條對角線。你能找到三個三角形嗎？','Draw two diagonals from one corner of a pentagon. Can you see three triangles?'),
  tides:w('我每天在同一根水尺讀數。這樣才知道水面升高還是降低了。','I always read the same tide gauge. That way I can tell whether the water rose or fell.')
};
export const lessonStories:Record<string,NpcStoryProfile>=Object.fromEntries(LESSON_IDS.map(id=>{
  const {npc,name,title,icon,accent,story}=LESSONS[id];
  return [npc,{id:npc,name,title,accent,badge:icon,chapters:[[story,fieldNotes[id]]]}];
}));

export interface Exercise {question:Words;hint:Words;answer:number}
const text=(s:string)=>w(s,s);
export function lessonRounds(id:LessonId,level:Level){
  const tier=level==='low'?0:level==='mid'?1:2;
  const unit=[1,2,3][tier],base=1+Math.floor(Math.random()*3);
  const order=shuffle([0,1,2]), slots=shuffle([0,1,2]);
  const labels:Words[]=[], questions:Exercise[]=[];
  for(const i of [0,1,2]){
    const add=(label:Words,question:Words,hint:Words)=>{
      labels.push(label);questions.push({answer:i,question,hint});
    };
    const n=(i+base+1)*unit;
    switch(id){
      case 'bearings': {
        const dirs=[w('北 ↑','N ↑'),w('東 →','E →'),w('南 ↓','S ↓'),w('西 ←','W ←')],j=(i+base)%4;
        const prev=dirs[(j+3)%4],next=dirs[(j+1)%4],opposite=dirs[(j+2)%4];
        add(dirs[j],[w('地圖上方是北，往'+['上','右','下','左'][j]+'飛是哪個方向？','North is up. Which way is '+['up','right','down','left'][j]+'?'),
          i===1?w('面向'+next.zh+'，左轉後朝哪裡？','Face '+next.en+' and turn left. Which way now?'):w('面向'+prev.zh+'，右轉後朝哪裡？','Face '+prev.en+' and turn right. Which way now?'),
          w(`從${[prev,opposite,next][i].zh}順時針轉 ${90*(i+1)}°，朝哪裡？`,`Turn ${90*(i+1)}° clockwise from ${[prev,opposite,next][i].en}. Which way now?`)][tier],
          w('順時針是北、東、南、西，每一格是 90°。','Clockwise goes N, E, S, W. Each turn is 90°.'));break;
      }
      case 'sundial': {
        const h=8+base+i,d=[60,30,75+15*i][tier];
        const start=(h-Math.ceil(d/60))+':'+String((60-d%60)%60).padStart(2,'0');
        add(text(h+':00'),w(`從 ${start} 起，${d} 分鐘後幾點響鐘？`,`The bell rings ${d} min after ${start}. When?`),
          w('分鐘加到 60，就進一小時。','60 minutes make an hour. Add the minutes first.'));break;
      }
      case 'orchard':
        add(text(String(n)),[w(`籃中有 ${n-1} 個蘋果，再加 1 個？`,`Add 1 apple to ${n-1}. How many now?`),w(`${n*3} 個蘋果平分成 3 籃，每籃幾個？`,`Share ${n*3} apples among 3 baskets. How many each?`),w(`${n*4} 個蘋果的四分之一是幾個？`,`What is ¼ of ${n*4} apples?`)][tier],
          [w('向前數一個。','Count one more.'),w('總數除以籃數。','Divide the total by 3.'),w('分成四等份，取其中一份。','Divide by four and take one share.')][tier]);break;
      case 'diving':
        add(text((tier===2?'−':'')+n+' m'),[w(`在水下 1 米，再下潛 ${n-1} 米，深度是多少？`,`At 1 m deep, dive ${n-1} m more. New depth?`),w(`從水深 ${n+4} 米上浮 4 米，深度是多少？`,`Rise 4 m from ${n+4} m deep. New depth?`),w(`海面為 0 米，從 −${n+2} 米上浮 2 米，海拔是多少？`,`Sea level is 0 m. Rise 2 m from −${n+2} m. New elevation?`)][tier],
          [w('下潛時深度增加。','Diving increases depth.'),w('上浮時深度減少。','Rising reduces depth.'),w('上浮時海拔增加，數字會更接近零。','Rising increases elevation towards zero.')][tier]);break;
      case 'pearls': {
        const step=tier===0?1:base+2,k=tier===2?base*2**(i+2):step*(4+i);
        add(text(String(k)),text(tier===2?`${k/4} · ${k/2} · ? · ${2*k}`:`${k-2*step} · ${k-step} · ? · ${k+step}`),
          tier===2?w('每顆的數字都是上一顆的兩倍。','Double the last number.'):w(`每次加 ${step}。`,`Add ${step} each time.`));break;
      }
      case 'reef':{
        const clues=[
          [w('誰有八條腕？','Who has eight arms?'),w('誰有五對步足，第一對是大鉗？','Who has five pairs of legs with claws in front?'),w('誰長着鰭和魚鱗？','Who has fins and scales?')],
          [w('誰用鰓呼吸，能噴墨逃走？','Who uses gills and squirts ink?'),w('誰用鰓呼吸、披硬甲，常橫着走？','Who has gills, a shell and walks sideways?'),w('誰有鰓和鰭，常躲在海葵中？','Who has fins and gills and hides in anemones?')],
          [w('哪一種屬於軟體動物？','Which is a mollusc?'),w('哪一種屬於甲殼類？','Which is a crustacean?'),w('哪一種有脊柱？','Which has a backbone?')]
        ];
        add([w('章魚','Octopus'),w('螃蟹','Crab'),w('小丑魚','Clownfish')][i],clues[tier][i],
          [w('找身體柔軟、腕上有吸盤的動物。','Look for soft arms with suckers.'),w('找有硬殼和關節足的動物。','Look for a shell and jointed legs.'),w('找有條紋、靠鰭游泳的魚。','Look for striped fins on a fish.')][i]);break;
      }
      case 'sails': {
        const length=i+base+2;
        add(text([length+' m',2*(length+2)+' m',length*2+' m²'][tier]),[w(`一卷 ${length+2} 米的布剪掉 2 米，剩多少？`,`Cut 2 m from ${length+2} m. How much is left?`),w(`長方形帆布長 ${length} 米、闊 2 米，周界多少？`,`Perimeter of a ${length} m × 2 m rectangle?`),w(`三角帆底 ${length} 米、高 4 米，面積多少？`,`Area of a triangular sail with base ${length} m and height 4 m?`)][tier],
          [w('用全長減去剪掉的長度。','Subtract the cut length.'),w('周界 =（長 + 闊）× 2','Perimeter = (length + width) × 2'),w('三角形面積 = 底 × 高 ÷ 2','Area = base × height ÷ 2')][tier]);break;
      }
      case 'silk':{
        const colour=['red','blue','yellow'][i],zh=['紅','藍','黃'][i];
        add(w(zh+'色',colour),[text('Find the '+colour+' lantern.'),text('Match the colour of '+['a ripe strawberry','a clear daytime sky','a ripe lemon'][i]+'.'),text(['I need the colour of a ruby.','Mine is the colour of a sapphire.','Please match the petals of a sunflower.'][i])][tier],w(`${colour} 是${zh}色。`,'The colour starts with '+colour[0].toUpperCase()+'.'));break;
      }
      case 'starChart':{
        const sides=3+i;
        add([w('三角形','Triangle'),w('正方形','Square'),w('五邊形','Pentagon')][i],[w(`哪個圖形有 ${sides} 條邊？`,`Which shape has ${sides} sides?`),w(`哪組星星連起來有 ${sides} 個頂點？`,`Which outline has ${sides} vertices?`),w(`哪個圖形的內角和是 ${(sides-2)*180}°？`,`Which shape has interior angles totalling ${(sides-2)*180}°?`)][tier],
          tier===2?w('內角和 =（邊數 − 2）× 180°','Angle sum = (sides − 2) × 180°'):w('沿圖形數一圈，每顆星是一個頂點。','Count each star once around the outline.'));break;
      }
      case 'tides':{
        const h=base+i+1;
        add(text(h+' m'),[w(`潮位從 1 米上升 ${h-1} 米，現在多少？`,`The tide rises ${h-1} m from 1 m. What is the level?`),w(`潮位 ${100*h} 厘米等於多少米？`,`Convert ${100*h} cm into metres.`),w(`三次讀數為 ${h-1}、${h}、${h+1} 米，平均是多少？`,`Mean of ${h-1}, ${h} and ${h+1} metres?`)][tier],
          [w('原來的高度加上升幅。','Add the rise to the starting height.'),w('100 厘米等於 1 米。','100 cm make 1 m.'),w('把三次讀數相加，再除以 3。','Add the readings and divide by 3.')][tier]);break;
      }
    }
  }
  return {questions:order.map(i=>questions[i]),options:slots.map(key=>({key,label:labels[key]}))};
}
