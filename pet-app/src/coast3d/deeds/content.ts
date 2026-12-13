/** Questions for the hands-on quests. Everything here is plain data, so it can be tested without a picture. */
export type Level='low'|'mid'|'high';
export type Words={zh:string;en:string};
const pick=<V,>(list:readonly V[])=>list[Math.floor(Math.random()*list.length)];
export const shuffle=<V,>(list:readonly V[])=>{const out=[...list];for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;};
const between=(lo:number,hi:number)=>lo+Math.floor(Math.random()*(hi-lo+1));

// ---------------------------------------------------------------- mixing paint
export type Paint='red'|'yellow'|'blue'|'white'|'black';
export const PAINTS:Readonly<Record<Paint,Words&{rgb:[number,number,number]}>>={
  red:{zh:'紅色',en:'RED',rgb:[.80,.06,.05]},yellow:{zh:'黃色',en:'YELLOW',rgb:[.95,.62,.03]},blue:{zh:'藍色',en:'BLUE',rgb:[.03,.13,.72]},
  white:{zh:'白色',en:'WHITE',rgb:[.93,.93,.90]},black:{zh:'黑色',en:'BLACK',rgb:[.02,.02,.025]},
};
/** What comes of pouring paints together, whatever their order. */
export const MIXES:Readonly<Record<string,Words&{rgb:[number,number,number]}>>={
  'red+yellow':{zh:'橙色',en:'ORANGE',rgb:[.95,.28,.02]},'blue+yellow':{zh:'綠色',en:'GREEN',rgb:[.04,.46,.10]},'blue+red':{zh:'紫色',en:'PURPLE',rgb:[.27,.05,.50]},
  'red+white':{zh:'粉紅色',en:'PINK',rgb:[.96,.36,.46]},'blue+white':{zh:'淺藍色',en:'LIGHT BLUE',rgb:[.26,.56,.94]},'black+white':{zh:'灰色',en:'GREY',rgb:[.30,.31,.33]},
  'white+yellow':{zh:'淺黃色',en:'LIGHT YELLOW',rgb:[.97,.84,.42]},'black+blue':{zh:'深藍色',en:'DARK BLUE',rgb:[.01,.03,.20]},'black+red':{zh:'深紅色',en:'DARK RED',rgb:[.25,.01,.015]},'black+yellow':{zh:'橄欖綠色',en:'OLIVE GREEN',rgb:[.20,.20,.03]},
  'blue+red+yellow':{zh:'啡色',en:'BROWN',rgb:[.22,.09,.04]},'blue+white+yellow':{zh:'淺綠色',en:'LIGHT GREEN',rgb:[.38,.78,.36]},'blue+red+white':{zh:'淺紫色',en:'LIGHT PURPLE',rgb:[.55,.38,.80]},'red+white+yellow':{zh:'桃橙色',en:'PEACH',rgb:[.98,.55,.32]},
};
export const mixOf=(paints:readonly Paint[]):(Words&{rgb:[number,number,number]})=>{
  const set=[...new Set(paints)].sort();
  return set.length===1?PAINTS[set[0]]:MIXES[set.join('+')]??{zh:'混濁的深色',en:'MUDDY DARK',rgb:[.08,.07,.06]};
};
export interface PaintTask{target:string;need:Paint[];clue:Words;rounds:{target:string;need:Paint[];clue:Words}[]}
const PAINT_TARGETS:Record<Level,readonly [string,Words][]>={
  low:[['red+yellow',{zh:'請把噴泉變成橙色（ORANGE），好像橙子一樣！',en:'Turn the fountain ORANGE, like an orange!'}],['blue+yellow',{zh:'請把噴泉變成綠色（GREEN），好像樹葉一樣！',en:'Turn the fountain GREEN, like the leaves!'}],['blue+red',{zh:'請把噴泉變成紫色（PURPLE），好像葡萄一樣！',en:'Turn the fountain PURPLE, like grapes!'}]],
  mid:[['red+white',{zh:'請把噴泉變成 PINK，好像櫻花一樣！',en:'Turn the fountain PINK, like cherry blossom!'}],['black+white',{zh:'請把噴泉變成 GREY，好像下雨天的雲！',en:'Turn the fountain GREY, like a rain cloud!'}],['blue+white',{zh:'請把噴泉變成 LIGHT BLUE，好像晴天的天空！',en:'Turn the fountain LIGHT BLUE, like a clear sky!'}],['blue+yellow',{zh:'請把噴泉變成 GREEN！',en:'Turn the fountain GREEN!'}],['blue+red',{zh:'請把噴泉變成 PURPLE！',en:'Turn the fountain PURPLE!'}]],
  high:[['blue+red+yellow',{zh:'Make the colour of chocolate.（要三種顏料）',en:'Make the colour of chocolate. (three paints)'}],['blue+white+yellow',{zh:'Make the colour of a young leaf in spring.（要三種顏料）',en:'Make the colour of a young leaf in spring. (three paints)'}],['blue+red+white',{zh:'Make the colour of lavender flowers.（要三種顏料）',en:'Make the colour of lavender flowers. (three paints)'}],['red+white+yellow',{zh:'Make the colour of a ripe peach.（要三種顏料）',en:'Make the colour of a ripe peach. (three paints)'}]],
};
export function paintTask(level:Level):PaintTask {
  // Two colours to a turn at the fountain; the hard one ends with a mix of three.
  const round=([target,clue]:readonly [string,Words])=>({target,need:target.split('+') as Paint[],clue});
  const rounds=level==='high'?[round(pick(PAINT_TARGETS.mid)),round(pick(PAINT_TARGETS.high))]:shuffle(PAINT_TARGETS[level]).slice(0,2).map(round);
  return {...rounds[0],rounds};
}

// ---------------------------------------------------------------- planting in rows
export interface PlantTask{kind:'array'|'fraction';rows?:number;across?:number;count:number;clue:Words;formula:Words}
/** Once the field is right, one more row of the same: the next line of the times table. */
export function oneMoreRow(task:PlantTask):PlantTask|undefined {
  if(task.kind!=='array'||task.rows!>=4)return;
  const rows=task.rows!+1,across=task.across!;
  return {kind:'array',rows,across,count:rows*across,clue:{zh:`做得好！再多種 1 行，每行同樣是 ${across} 棵。現在一共要有多少棵？`,en:`Well done! Plant 1 more row, again with ${across} in it. How many will there be altogether?`},
    formula:{zh:`${task.count} + ${across} = ${rows} × ${across} = ${rows*across} 棵`,en:`${task.count} + ${across} = ${rows} × ${across} = ${rows*across} flowers`}};
}
export const FIELD={across:6,rows:4} as const;
export function plantTask(level:Level):PlantTask {
  if(level==='low'){
    const rows=between(2,3),across=between(2,5);
    return {kind:'array',rows,across,count:rows*across,clue:{zh:`請種 ${rows} 行花，每行 ${across} 棵，要整齊排好！`,en:`Plant ${rows} rows of flowers with ${across} in each row.`},
      formula:{zh:`${rows} 行 × 每行 ${across} 棵 = ${rows*across} 棵`,en:`${rows} rows × ${across} in a row = ${rows*across} flowers`}};
  }
  if(level==='mid'){
    const [across,rows]=pick([[3,4],[4,3],[5,3],[6,2],[4,4],[5,4],[6,3],[3,3]] as const),count=across*rows;
    return {kind:'array',rows,across,count,clue:{zh:`我有 ${count} 棵花苗，每行要種 ${across} 棵。可以種多少行？請種出來！`,en:`I have ${count} seedlings. Put ${across} in each row. How many rows will there be? Plant them!`},
      formula:{zh:`${count} ÷ ${across} = ${rows}（行）`,en:`${count} ÷ ${across} = ${rows} rows`}};
  }
  const [top,bottom]=pick([[1,3],[2,3],[3,4],[1,4],[5,6],[3,8],[5,8],[7,12],[1,6]] as const),count=24*top/bottom;
  return {kind:'fraction',count,clue:{zh:`花田共有 24 格，請在其中的 ${top}/${bottom} 種上花！`,en:`The field has 24 plots. Plant flowers in ${top}/${bottom} of them!`},
    formula:{zh:`24 × ${top}/${bottom} = 24 ÷ ${bottom} × ${top} = ${count} 格`,en:`24 × ${top}/${bottom} = 24 ÷ ${bottom} × ${top} = ${count} plots`}};
}
/** What is wrong with the planting, or nothing. `cells` are [column, row]. */
export function checkPlanting(task:PlantTask,cells:readonly (readonly [number,number])[]):Words|undefined {
  if(cells.length!==task.count)return cells.length<task.count
    ?{zh:`現在種了 ${cells.length} 棵，還未夠喔！再算一算。`,en:`There are ${cells.length} now. That is not enough yet. Work it out again!`}
    :{zh:`現在種了 ${cells.length} 棵，太多了！走近花按「拔走」。`,en:`There are ${cells.length} now. That is too many! Go to a flower and pull it up.`};
  if(task.kind==='fraction')return;
  const rows=new Map<number,number[]>();
  for(const [x,y] of cells)rows.set(y,[...rows.get(y)??[],x]);
  const first=[...rows.values()][0].sort((a,b)=>a-b).join();
  if(rows.size!==task.rows||[...rows.values()].some(r=>r.length!==task.across||r.sort((a,b)=>a-b).join()!==first))
    return {zh:`數目對了！但要排成每行 ${task.across} 棵，而且上下對齊。`,en:`The number is right! Now line them up with ${task.across} in every row.`};
  return;
}

// ---------------------------------------------------------------- sentences, piece by piece
export const SENTENCES:Readonly<Record<'zh'|'en',Readonly<Record<Level,readonly (readonly string[])[]>>>>={
  zh:{
    low:[['小貓','在','草地上','追','蝴蝶。'],['我','和','媽媽','去','公園。'],['弟弟','每天','都','喝','牛奶。'],['小鳥','在','樹上','唱','歌。'],['姐姐','把','書包','放在','椅子上。'],['我們','一起','到','沙灘','玩耍。'],['爸爸','今天','煮了','好吃的','晚飯。']],
    mid:[['因為','下大雨，','所以','我們','留在','家裏。'],['哥哥','一邊','聽音樂，','一邊','做','功課。'],['雖然','天氣很冷，','但是','他','仍然','去跑步。'],['春天','來了，','花園裏的','花朵','都','盛開了。'],['如果','明天','天晴，','我們','就','去旅行。'],['小狗','看見','主人','回來，','就','搖起尾巴。']],
    high:[['只要','我們','努力學習，','就','一定','能夠','取得進步。'],['陽光','透過','樹葉，','在地上','灑下了','點點','金光。'],['不但','同學們','喜歡他，','而且','老師','也','稱讚他。'],['與其','坐着','埋怨，','不如','馬上','動手','解決問題。'],['海浪','輕輕地','拍打着','岸邊的','岩石，','發出','悅耳的聲音。'],['即使','遇到','困難，','他','也','不會','輕易放棄。']],
  },
  en:{
    low:[['The cat','is','under','the','table.'],['I','go','to school','by','bus.'],['She','has','two','red','apples.'],['We','play','in','the','park.'],['My dog','can','run','very','fast.']],
    mid:[['I','brush','my teeth','before','I go','to bed.'],['He','was reading','when','the phone','rang','loudly.'],['There','are','many','colourful','fish','here.'],['We','went','to the beach','last','Sunday','morning.'],['She','drinks','water','because','she is','thirsty.']],
    high:[['If','it rains','tomorrow,','we','will','stay','at home.'],['Although','he was','tired,','he','finished','all','his homework.'],['The girl','who','won','the race','is','my','best friend.'],['You','should','wash','your hands','before','eating','your lunch.']],
  },
};
export const sentenceTask=(level:Level,language:'zh'|'en',last='')=>{const list=SENTENCES[language][level].filter(s=>s.join(' ')!==last);return {words:pick(list)};};
export const joinSentence=(words:readonly string[],language:'zh'|'en')=>words.join(language==='zh'?'':' ');

// ---------------------------------------------------------------- what carries a current
export interface Bit extends Words{id:string;model:string;conducts:boolean;why:Words}
const metal=(zh:string,en:string)=>({zh:`${zh}是金屬，是導體，電流可以通過！`,en:`${en} is metal. It is a conductor, so the current can pass!`});
export const BITS:readonly Bit[]=[
  {id:'key',model:'key',zh:'鎖匙',en:'key',conducts:true,why:metal('鎖匙','The key')},{id:'coin',model:'coin',zh:'硬幣',en:'coin',conducts:true,why:metal('硬幣','The coin')},
  {id:'spoon',model:'spoon',zh:'鐵匙羹',en:'metal spoon',conducts:true,why:metal('鐵匙羹','The spoon')},{id:'nail',model:'nail',zh:'鐵釘',en:'nail',conducts:true,why:metal('鐵釘','The nail')},
  {id:'stick',model:'stick',zh:'木棒',en:'wooden stick',conducts:false,why:{zh:'木棒是絕緣體，電流不能通過。',en:'Wood is an insulator. The current cannot pass.'}},
  {id:'eraser',model:'eraser',zh:'橡皮擦',en:'rubber eraser',conducts:false,why:{zh:'橡膠是絕緣體，電流不能通過。',en:'Rubber is an insulator. The current cannot pass.'}},
  {id:'ruler',model:'ruler',zh:'膠尺',en:'plastic ruler',conducts:false,why:{zh:'塑膠是絕緣體，電流不能通過。',en:'Plastic is an insulator. The current cannot pass.'}},
  {id:'marble',model:'glass-marble',zh:'玻璃珠',en:'glass marble',conducts:false,why:{zh:'玻璃是絕緣體，電流不能通過。',en:'Glass is an insulator. The current cannot pass.'}},
];
export interface CircuitTask{gaps:('conductor'|'insulator')[];bits:Bit[];clue:Words}
export function circuitTask(level:Level):CircuitTask {
  const good=shuffle(BITS.filter(b=>b.conducts)),bad=shuffle(BITS.filter(b=>!b.conducts));
  if(level==='low')return {gaps:['conductor','conductor'],bits:shuffle([good[0],good[1],good[2],bad[0],bad[1]]),clue:{zh:'電路有兩個缺口！找出能讓電流通過的東西，放進缺口裏，讓燈泡亮起來。',en:'The circuit has two gaps! Find things that let the current through and put them in.'}};
  if(level==='mid')return {gaps:['conductor','conductor','insulator'],bits:shuffle([good[0],good[1],good[2],bad[0],bad[1],bad[2]]),clue:{zh:'金色缺口要用導體（conductor）接通；藍色的開關手柄要用絕緣體（insulator），才不會觸電！',en:'Close the gold gaps with conductors. The blue switch handle needs an insulator, so nobody gets a shock!'}};
  return {gaps:['conductor','conductor','conductor','insulator'],bits:shuffle([good[0],good[1],good[2],good[3],bad[0],bad[1],bad[2]]),clue:{zh:'Close three gaps with CONDUCTORS. Then give the switch a safe handle: an INSULATOR!',en:'Close three gaps with conductors. Then give the switch a safe handle: an insulator!'}};
}

// ---------------------------------------------------------------- loading the boat
export interface Freight{grams:number;label:string}
export interface CargoTask{target:number;label:string;crates:Freight[];clue:Words;formula:string}
const kilos=(g:number)=>(g/1000).toString()+' kg';
export function cargoTask(level:Level):CargoTask {
  const count=level==='low'?2:3, unit=level==='low'?1000:level==='mid'?1000:250;
  const size=()=>level==='low'?between(2,9)*unit:level==='mid'?between(8,39)*unit:between(1,9)*unit;
  for(;;){
    const right=Array.from({length:count},size),target=right.reduce((a,b)=>a+b,0),spare=Array.from({length:level==='low'?3:4},size),all=[...right,...spare];
    if(new Set(all).size!==all.length||level==='low'&&target>18000||level==='high'&&(target%500||target>6000)||all.some(g=>g>=target))continue;
    const name=(g:number,i:number)=>level==='high'&&(i%2===0||g<1000)?`${g} g`:kilos(g);
    const crates=shuffle(all.map((grams,i)=>({grams,label:name(grams,i)})));
    return {target,label:kilos(target),crates,formula:right.map((g,i)=>name(g,i)).join(' + ')+' = '+kilos(target),
      clue:level==='high'?{zh:`船要剛好載 ${kilos(target)} 貨物。小心：1 kg = 1000 g！`,en:`Load exactly ${kilos(target)}. Careful: 1 kg = 1000 g!`}:{zh:`船要剛好載 ${kilos(target)} 貨物才會開。選對貨箱搬上船！`,en:`The boat needs exactly ${kilos(target)} of cargo. Choose the right crates!`}};
  }
}

// ---------------------------------------------------------------- sorting what was dropped
export type Bin='blue'|'yellow'|'brown'|'green'|'grey';
export const BINS:Readonly<Record<Bin,Words>>={blue:{zh:'廢紙',en:'PAPER'},yellow:{zh:'金屬',en:'METAL'},brown:{zh:'塑膠',en:'PLASTIC'},green:{zh:'玻璃',en:'GLASS'},grey:{zh:'垃圾',en:'RUBBISH'}};
export interface Litter extends Words{id:string;bin:Bin;why?:Words}
const LITTER:readonly Litter[]=[
  {id:'newspaper',bin:'blue',zh:'舊報紙',en:'old newspaper'},{id:'carton',bin:'blue',zh:'紙皮箱',en:'cardboard box'},
  {id:'can',bin:'yellow',zh:'汽水罐',en:'drink can'},{id:'tin',bin:'yellow',zh:'罐頭',en:'food tin'},
  {id:'bottle',bin:'brown',zh:'膠水樽',en:'plastic bottle'},{id:'shampoo',bin:'brown',zh:'洗頭水樽',en:'shampoo bottle'},
  {id:'jar',bin:'green',zh:'玻璃瓶',en:'glass jar'},
  {id:'tissue',bin:'grey',zh:'用過的紙巾',en:'used tissue',why:{zh:'用過的紙巾不能回收，要放進垃圾桶。',en:'A used tissue cannot be recycled. It goes with the rubbish.'}},
  {id:'pizza-box',bin:'grey',zh:'沾滿油的薄餅盒',en:'greasy pizza box',why:{zh:'沾了油的紙盒不能回收，要放進垃圾桶。',en:'Greasy card cannot be recycled. It goes with the rubbish.'}},
];
export interface RecycleTask{bins:Bin[];litter:Litter[];clue:Words}
export function recycleTask(level:Level):RecycleTask {
  const bins:Bin[]=level==='low'?['blue','yellow','brown']:level==='mid'?['blue','yellow','brown','green']:['blue','yellow','brown','green','grey'];
  const fitting=shuffle(LITTER.filter(l=>bins.includes(l.bin))),count=level==='low'?5:level==='mid'?6:8;
  // Every bin is used at least once.
  const first=bins.map(b=>fitting.find(l=>l.bin===b)!),litter=shuffle([...first,...fitting.filter(l=>!first.includes(l))].slice(0,count));
  return {bins,litter,clue:{zh:`村裏散落了 ${litter.length} 件垃圾。把它們執起來，放進正確的回收桶！`,en:`There are ${litter.length} things lying about the village. Pick them up and put each in the right bin!`}};
}

// ---------------------------------------------------------------- the planets in their order
export const PLANETS:readonly (Words&{id:string;fact:Words})[]=[
  {id:'mercury',zh:'水星',en:'Mercury',fact:{zh:'水星是最小的行星，也最接近太陽。',en:'Mercury is the smallest planet, and the nearest to the Sun.'}},
  {id:'venus',zh:'金星',en:'Venus',fact:{zh:'金星是最熱的行星，厚厚的大氣像一張棉被。',en:'Venus is the hottest planet. Its thick air keeps the heat in like a quilt.'}},
  {id:'earth',zh:'地球',en:'Earth',fact:{zh:'地球是我們的家，表面大部分是海洋。',en:'Earth is our home. Most of it is covered by sea.'}},
  {id:'mars',zh:'火星',en:'Mars',fact:{zh:'火星的泥土含有鐵鏽，所以看來是紅色的。',en:'Mars looks red because there is rust in its soil.'}},
  {id:'jupiter',zh:'木星',en:'Jupiter',fact:{zh:'木星是最大的行星，大紅斑是一個巨大的風暴。',en:'Jupiter is the largest planet. Its Great Red Spot is a giant storm.'}},
  {id:'saturn',zh:'土星',en:'Saturn',fact:{zh:'土星的光環由無數冰塊和石塊組成。',en:'The rings of Saturn are made of countless pieces of ice and rock.'}},
  {id:'uranus',zh:'天王星',en:'Uranus',fact:{zh:'天王星是側着身子自轉的。',en:'Uranus spins lying on its side.'}},
  {id:'neptune',zh:'海王星',en:'Neptune',fact:{zh:'海王星離太陽最遠，那裏的風吹得最猛。',en:'Neptune is the farthest from the Sun, and has the strongest winds.'}},
];
export interface PlanetTask{missing:number[];clue:Words}
export function planetTask(level:Level):PlanetTask {
  const count=level==='low'?3:level==='mid'?4:6,from=level==='low'?[0,1,2,3,4,5]:[0,1,2,3,4,5,6,7];
  return {missing:shuffle(from).slice(0,count).sort((a,b)=>a-b),clue:level==='low'?{zh:'把行星放回石台。由太陽數起：水、金、地、火、木、土、天王、海王。',en:'Put the planets back. From the Sun: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune.'}:{zh:'把行星放回石台，由最接近太陽的排到最遠的。',en:'Put the planets back on their stands, from the nearest to the Sun to the farthest.'}};
}

// ---------------------------------------------------------------- walking by the compass
export interface TreasureLeg{dx:number;dz:number;clue:Words;formula:Words}
export interface TreasureTask{legs:TreasureLeg[]}
/** From flag to flag, and the chest under the last one. The whole trail keeps to the open meadow. */
export function treasureTask(level:Level):TreasureTask {
  for(;;){
    const legs:TreasureLeg[]=[];let x=0,z=0,good=true;
    for(let i=0;i<(level==='high'?3:2);i++){const leg=treasureLeg(level,i);x+=leg.dx;z+=leg.dz;legs.push(leg);if(Math.abs(x)>12||Math.abs(z)>6)good=false;}
    const ends=legs.map((_,i)=>legs.slice(0,i+1).reduce((p,l)=>[p[0]+l.dx,p[1]+l.dz],[0,0]));
    if(good&&ends.every((a,i)=>Math.hypot(a[0],a[1])>3.5&&ends.slice(0,i).every(b=>Math.hypot(a[0]-b[0],a[1]-b[1])>3.5)))return {legs};
  }
}
function treasureLeg(level:Level,index:number):TreasureLeg {
  const east=Math.random()<.5,north=Math.random()<.5,ew=east?'EAST':'WEST',ns=north?'NORTH':'SOUTH',EW=east?'東':'西',NS=north?'北':'南';
  const x=2*between(3,6),z=2*between(2,3),from=index?'由這支旗':'由紅旗',start=index?'From this flag':'From the red flag';
  const dx=(east?1:-1)*x,dz=(north?-1:1)*z;
  if(level==='low'){
    const side=Math.random()<.5,far=side?x:z;
    return {dx:side?dx:0,dz:side?0:dz,clue:{zh:`${from}向${side?EW:NS}（${side?ew:ns}）走 ${far} 米，然後挖！`,en:`${start}, walk ${far} metres ${side?ew:ns}. Then dig!`},formula:{zh:`${side?EW:NS} = ${side?ew:ns}，${far} 米`,en:`${far} metres ${side?ew:ns}`}};
  }
  if(level==='mid')return {dx,dz,clue:{zh:`${from}出發：Walk ${x} metres ${ew}, then ${z} metres ${ns}. 然後挖！`,en:`${start}, walk ${x} metres ${ew}, then ${z} metres ${ns}. Then dig!`},formula:{zh:`${ew} = ${EW} ${x} 米，${ns} = ${NS} ${z} 米`,en:`${x} m ${ew}, ${z} m ${ns}`}};
  return {dx,dz,clue:{zh:`${start}, walk ${x/2} × 2 metres ${ew}. Then walk half of ${z*2} metres ${ns}. Dig there!`,en:`${start}, walk ${x/2} × 2 metres ${ew}. Then walk half of ${z*2} metres ${ns}. Dig there!`},formula:{zh:`${x/2} × 2 = ${x} 米（${EW}），${z*2} ÷ 2 = ${z} 米（${NS}）`,en:`${x/2} × 2 = ${x} m ${ew}, ${z*2} ÷ 2 = ${z} m ${ns}`}};
}

// ---------------------------------------------------------------- the fires of the right numbers
export interface FireTask{numbers:number[];right:(n:number)=>boolean;why:(n:number)=>Words;clue:Words}
/** Two turns round the braziers; the second asks for something else. */
export function fireRounds(level:Level):FireTask[] {
  for(;;){const a=fireTask(level),b=fireTask(level);if(a.clue.en!==b.clue.en)return [a,b];}
}
export function fireTask(level:Level):FireTask {
  const times=(k:number,top:number):FireTask=>{
    const good=shuffle(Array.from({length:top},(_,i)=>(i+2)*k)).slice(0,4),bad:number[]=[];
    while(bad.length<4){const n=pick(good)+between(1,k-1)*(Math.random()<.5?1:-1);if(n>1&&n%k&&!bad.includes(n))bad.push(n);}
    return {numbers:shuffle([...good,...bad]),right:n=>n%k===0,why:n=>({zh:`${n} ÷ ${k} = ${Math.floor(n/k)} 餘 ${n%k}，所以 ${n} 不是 ${k} 的倍數。`,en:`${n} ÷ ${k} = ${Math.floor(n/k)} remainder ${n%k}, so ${n} is not a multiple of ${k}.`}),
      clue:{zh:`只點燃 ${k} 的倍數！`,en:`Light only the multiples of ${k}!`}};
  };
  if(level==='low')return times(pick([2,5,3]),8);
  if(level==='mid')return times(pick([4,6,7,8,9]),8);
  const whole=pick([24,30,36,40,48]),all=Array.from({length:whole},(_,i)=>i+1).filter(n=>n>1&&n<whole&&whole%n===0),good=shuffle(all).slice(0,4);
  const bad=shuffle(Array.from({length:Math.floor(whole/2)},(_,i)=>i+3).filter(n=>whole%n)).slice(0,4);
  return {numbers:shuffle([...good,...bad]),right:n=>whole%n===0,why:n=>({zh:`${whole} ÷ ${n} = ${Math.floor(whole/n)} 餘 ${whole%n}，所以 ${n} 不是 ${whole} 的因數。`,en:`${whole} ÷ ${n} = ${Math.floor(whole/n)} remainder ${whole%n}, so ${n} is not a factor of ${whole}.`}),
    clue:{zh:`只點燃 ${whole} 的因數！`,en:`Light only the factors of ${whole}!`}};
}

// ---------------------------------------------------------------- who eats whom
export const CREATURES:Readonly<Record<string,Words>>={seaweed:{zh:'海藻',en:'seaweed'},shrimp:{zh:'小蝦',en:'shrimp'},'small-fish':{zh:'小魚',en:'small fish'},'big-fish':{zh:'大魚',en:'big fish'},shark:{zh:'鯊魚',en:'shark'},crab:{zh:'螃蟹',en:'crab'}};
export interface ChainTask{chain:string[];extra:string[];roles:Words[];clue:Words}
const ROLES:Words[]=[{zh:'生產者',en:'producer'},{zh:'初級消費者',en:'1st consumer'},{zh:'二級消費者',en:'2nd consumer'},{zh:'三級消費者',en:'3rd consumer'},{zh:'頂級捕食者',en:'top predator'}];
export function chainTask(level:Level):ChainTask {
  const all=['seaweed','shrimp','small-fish','big-fish','shark'],length=level==='low'?3:level==='mid'?4:5;
  const numbers=['①','②','③','④','⑤'].map(n=>({zh:n,en:n}));
  return {chain:all.slice(0,length),extra:level==='low'?[]:level==='mid'?['shark']:['crab'],roles:level==='high'?ROLES:numbers,
    clue:level==='high'?{zh:'按石台上的角色排出食物鏈。（有一隻是多餘的！）',en:'Build the food chain by the role on each stand. (One is extra!)'}:{zh:`由左至右排出食物鏈：誰被誰吃？${level==='mid'?'（有一隻是多餘的）':'由植物開始！'}`,en:`Build the food chain from left to right: who is eaten by whom?${level==='mid'?' (One is extra.)':' Start with the plant!'}`}};
}
