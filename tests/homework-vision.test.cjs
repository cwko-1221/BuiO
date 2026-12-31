'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const core=require('../online-homework-app/public/js/core');
const areas=require('../online-homework-app/public/js/areas');
const ai=require('../online-homework-app/lib/ai');
const visual=require('../online-homework-app/lib/math-visual');
const vision=require('../ai-chat-app/vision-plan');
const lesson=require('../shared/math-lesson');
test('audit regressions: grouped unknown, combined divisibility checks and percent change',()=>{
  const grouped=lesson.reasoning('已知 5(x − 9) = 105，求 x。');
  assert.deepEqual(grouped.map(x=>x.formula),['','105÷5=?','?+9=?']);
  const dual=lesson.concept('哪個數既是 12 的因數，又是 3 的倍數？','choice');
  assert.match(dual[0].caption,/12 除以候選數/);
  assert.match(dual[1].caption,/再除以 3/);
  assert.match(lesson.operations('人數增加了 10%','20+20×10÷100').at(-1).caption,/加上增加量/);
  assert.match(lesson.operations('減少 20%','50-50×20÷100').at(-1).caption,/減去減少量/);
});
test('math generator checks requested range, currency, proper fractions, units and angles',()=>{
  const calc={type:'calc',prompt:'合共有多少？',answer:'11',expression:'5+6'};
  assert.equal(visual.suitable(calc,'number','和在12至18之間','P1'),false);
  assert.equal(visual.suitable({...calc,prompt:'付一張 5 元紙幣'},'mixed','','P2'),false);
  assert.equal(visual.suitable({...calc,prompt:'付一張 50 元紙幣'},'mixed','','P2'),true);
  assert.equal(visual.suitable({...calc,answer:'5/4'},'number','真分數','P5'),false);
  assert.equal(visual.suitable({type:'tool',tool:'angle',answer:'120'},'measures','非整十度','P6'),false);
  const bars=[{name:'東區',value:2},{name:'西區',value:1}];
  assert.equal(visual.chart({title:'回收量（個）',bars,target:0}).unit,'個');
  const q=ai.toQuestion({type:'calc',prompt:'解 $2x + 5 = 15$，求 x。',expression:'(15-5)/2',answer:'5'},['calc'],'',false,'math');
  assert.equal(q.prompt,'解 2x + 5 = 15，求 x。');
});
test('grade limits and requested graph operations survive normalisation',()=>{
  const calc={type:'calc',prompt:'還剩多少？',expression:'12−4'};
  assert.equal(visual.suitable(calc,'mixed','','P1'),false);
  assert.equal(visual.suitable({...calc,expression:'14−4'},'mixed','','P1'),true);
  const raw={type:'tool',tool:'chart',bars:['星期一','星期二','星期三'].map((name,i)=>({name,value:i+3})),target:0,operation:'read'};
  const trend=visual.chart(visual.gradedChart(raw,'trend','P6','比較差額'));
  assert.match(trend.prompt,/相差/);
  assert.equal(trend.answer,'1');
  assert.equal(visual.suitable({...raw,...trend},'mixed','','P5'),false);
  assert.equal(visual.suitable({type:'tool',tool:'angle'},'measures','','P5'),false);
  assert.equal(visual.suitable({type:'tool',tool:'angle'},'measures','','P6'),true);
});
test('guided arithmetic respects context, units and common denominators',()=>{
  assert.deepEqual(lesson.operations('長方形花圃的周長','(40-12×2)÷2').map(s=>s.formula),['12×2=?','40-?=?','?÷2=?']);
  assert.deepEqual(lesson.operations('剩多少米','3/4-1/6').map(s=>s.formula),['3/4=?/12','1/6=?/12','?/12-?/12=?/12']);
  assert.match(lesson.concept('三角形三邊長度相等','choice')[1].caption,/長的邊/);
  assert.match(lesson.operations('全班有25%參加','40×25÷100')[0].caption,/百分號/);
});
test('trial keeps the animal count, compares legs, and deliberately avoids solving',()=>{
  const plan=lesson.reasoning('雞和兔共 8 隻，共有 22 隻腳。兔有多少隻？');
  assert.deepEqual(plan.map(s=>s.formula),['','4×4=16','4×2=8','16+8=24','4-2=?']);
  for(let n=3;n<=24;n++)for(let r=0;r<=n;r++){
    const legs=n*2+r*2;
    const steps=lesson.reasoning('雞和兔共'+n+'隻，共有'+legs+'隻腳。兔有多少隻？');
    const {rabbits,hens}=steps[1].trial;
    assert.equal(hens+rabbits,n);
    assert.notEqual(rabbits,r);
    assert.equal(steps[4].group,rabbits>r?'rabbits':'hens');
  }
  assert.equal(lesson.reasoning('雞和兔共8隻，共有23隻腳。'),undefined);
});
test('read first, offer conversion only on a later request for a checked raw reading',()=>{
  const allow=(previous,wrong,current)=>lesson.needsConversion({previous,wrong},current,350,core.sameNumber);
  assert.equal(allow(false,'350','350'),false);
  assert.equal(allow(true,null,'350'),false);
  assert.equal(allow(true,'325','350'),false);
  assert.equal(allow(true,'350','0.35'),false);
  assert.equal(allow(true,'350','350.0'),true);
});
test('algebra and shopping reach the final operation without completing it',()=>{
  assert.equal(lesson.reasoning('已知 3x + 5 = 20，求 x。').at(-1).formula,'?÷3=?');
  assert.doesNotMatch(JSON.stringify(lesson.reasoning('4x − 7 = 17')),/24/);
  assert.doesNotMatch(JSON.stringify(lesson.drill('1 4/5 = ?/?')),/undefined|NaN/);
  assert.equal(lesson.drill('6x − 2x = 24.8')[0].formula,'6-2=?');
  assert.equal(lesson.reasoning('帶200元，買3盒每盒25元和30元麵粉，剩多少？',false,null,'200-(3×25+30)').at(-1).formula,'200-?=?');
});
test('a partial subtraction cannot end an error demonstration',()=>{
  const plan=vision.subtractionPlan([{quote:'22-16=8',formula:'22-10=?',box:[1,2,3,4]}],'22 − 16 = 8',false,()=>false);
  assert.equal(plan.at(-1).formula,'22-10-6=?');
});
test('all six maths strands exclude short answers and have valid default counts',()=>{
  assert.equal(areas.idsOf('math').length,6);
  for(const strand of areas.idsOf('math')){
    const area=areas.get('math',strand);
    assert(!area.types.includes('short'));
    assert(Object.keys(area.counts).every(t=>area.types.includes(t)));
    assert(!visual.suitable({type:'short'},strand));
  }
  assert.equal(ai.toQuestion({type:'short',prompt:'Why?'},['short'],'',false,'math'),null);
  assert(!visual.suitable({type:'calc',prompt:'1+1'},'data'));
  assert(!visual.suitable({type:'tool',tool:'scale'},'number'));
  assert(!visual.suitable({type:'tool',tool:'kgPlusg'},'mixed'));
  assert(!visual.suitable({type:'calc',prompt:'用量角器量這個角。'},'mixed'));
  assert(!visual.suitable({type:'calc',prompt:'列出所有因數。'},'number'));
});
test('all statistical charts are graded from the actual plotted values',()=>{
  for(const chartKind of core.CHARTS){
    const bars=(chartKind==='grouped'?[5,7,8,6]:[5,7,8]).map((value,i)=>({name:'星期'+(i+1),value}));
    const q=ai.toQuestion({type:'tool',tool:'chart',chartKind,bars,operation:'difference',target:0,answer:'999'},['tool'],'',false,'math');
    assert.equal(q.chartKind,chartKind);
    assert.equal(q.answer,chartKind==='pie'?'10':'2');
    assert.equal(core.markOf(q,[q.answer]),1);
    assert.deepEqual(core.clean(q),q);
    assert(visual.suitable(q,'data'));
  }
  assert.equal(visual.chart({chartKind:'pie',target:0,bars:[{name:'A',value:11},{name:'B',value:5}]}),null);
  assert.deepEqual(visual.chartKinds('扇形圖','P5'),['pie']);
  assert.deepEqual(visual.chartKinds('棒型圖','P5'),['grouped']);
});
test('unit conversions use numeric input and keep hint parameters',()=>{
  const q=core.clean(core.unitCalculation(core.unitTask('kgPlusg',1,250)));
  assert.equal(q.type,'calc');
  assert.equal(q.tool,'kgPlusg');
  assert.equal(core.markOf(q,['1250']),1);
  assert.deepEqual(core.clean(q),q);
});
test('AI controls only permitted visual actions and wrong equations are flagged',()=>{
  const read=o=>vision.parse(JSON.stringify([{action:'circle',hint:'Try again',box:[1,2,3,4],...o}]),()=>false);
  for(const o of [{action:'submit'},{action:'click'},{box:[-1,1,2,3]},{box:[0,0,0,0]},{hint:'<script>'}])assert.deepEqual(read(o),[]);
  assert.equal(read({formula:'1+2=3'})[0].formula,'');
  assert.deepEqual(vision.checkWork(['22 − 16 = 8','22 − 16 = 6','2×3=6']),['22 − 16 = 8']);
});
