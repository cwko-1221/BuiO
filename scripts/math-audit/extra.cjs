'use strict';
const fs=require('node:fs'),path=require('node:path');
const c=require('../../online-homework-app/public/js/core');
const visual=require('../../online-homework-app/lib/math-visual');
const rows=[];
function add(grade,category,topic,q){
  const id='edge-'+String(rows.length+1).padStart(3,'0');
  const question=c.clean({type:'tool',...q,id});
  const errors=c.problems(question).filter(p=>p.level==='stop');
  if(errors.length)throw Error(JSON.stringify([q,errors]));
  rows.push({id,grade:'P'+grade,category,topic,question,source:'fixture'});
}
for(const [tool,spec] of Object.entries(c.DIAGRAMS)){
  for(const [i,step] of spec.steps.entries()){
    const tick=i?spec.ticks:Math.floor(spec.ticks*.7);
    const unit=tool==='thermometer'?6:tool==='angle'?6:tool==='ruler'?3:3;
    add(unit,'measures',tool,{prompt:spec.prompt,...c.reading(tool,step,tick,tool==='ruler'?3:0)});
  }
  for(const out of Object.keys(c.CONVERSIONS).filter(k=>k.startsWith(tool+':')).map(k=>k.split(':')[1])){
    const tick=tool==='jug'?14:tool==='ruler'?17:13;
    add(5,'measures',tool+':'+out,{prompt:c.readingPrompt(tool,out),...c.reading(tool,spec.steps[0],tick,tool==='ruler'?4:0,out)});
  }
}
for(const [tool,s] of Object.entries(c.UNIT_TASKS)){
  add(5,'measures',tool,c.unitCalculation(c.unitTask(tool,s.mixed?1:1.5,s.mixed?Math.floor(s.factor/4):0)));
}
for(const time of [0,30,197,719])add(time>30?2:1,'measures','報時',{tool:'clock',mode:'read',time,prompt:'時鐘顯示甚麼時間？'});
add(3,'measures','撥鐘',{tool:'clock',mode:'set',time:225,prompt:'把時鐘撥到 3 時 45 分。'});
for(const [shape,parts,answer] of [['circle',6,'4/6'],['bar',6,'1/2'],['circle',8,'3/4'],['bar',16,'5/8']])add(4,'number','分數圖',{tool:'fraction',shape,parts,answer,prompt:'把圖形的 '+answer+' 塗上顏色。'});
for(const [from,to,parts,answer] of [['0','1',8,'3/8'],['1','2',4,'3/2'],['10','30',10,'16'],['0','1',10,'0.7']])add(4,'number','數線',{tool:'line',from,to,parts,answer,ends:true,prompt:'在數線上標出 '+answer+'。'});
for(const sides of [3,4,5,8,10])add(3,'shapes','多邊形',{tool:'polygon',sides,prompt:'圖中多邊形有多少條邊？'});
for(const chartKind of c.CHARTS.filter(k=>k!=='grouped'))for(const operation of ['read','sum','difference','mean']){
  if(chartKind==='pie'&&['read','mean'].includes(operation))continue;
  const bars=(chartKind==='pie'?[25,50,25]:[4,8,6]).map((value,i)=>({name:chartKind==='trend'?['一月','二月','三月'][i]:['梨','橙','桃'][i],value}));
  const data=visual.chart({chartKind,title:'水果銷量',target:1,bars,operation});
  add(operation==='mean'?6:({icons:2,bar:3,trend:6,pie:6})[chartKind],'data',chartKind+' '+operation,{tool:'chart',...data,unit:chartKind==='trend'?'個':data.unit});
}
add(3,'data','繪圖',{tool:'chart',mode:'draw',title:'水果數量',bars:[{name:'梨',value:3},{name:'橙',value:5}],step:1,prompt:'按表完成棒形圖。'});
for(const [prompt,answer,expression,grade,category] of [
 ['52 − 28',24,'52-28',2,'number'],['502 − 167',335,'502-167',2,'number'],['37 + 8',45,'37+8',1,'number'],
 ['雞和兔共 8 隻，共有 22 隻腳。兔有多少隻？',3,'(22-8×2)÷2',5,'mixed'],
 ['雞和兔共10隻，共有30隻腳。雞有多少隻？',5,'(40-30)÷2',5,'mixed'],
 ['已知 3x + 5 = 20，求 x。',5,'(20-5)÷3',6,'algebra'],
 ['已知 4x - 7 = 17，求 x。',6,'(17+7)÷4',6,'algebra'],
 ['帶200元，買3盒每盒25元的茶和30元麵粉，剩多少元？',95,'200-(3×25+30)',4,'mixed']
])add(grade,category,prompt,{type:'calc',prompt,answer:String(answer),expression});
const dir=path.resolve(__dirname,'../../docs/math-audit');fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'questions-extra.json'),JSON.stringify(rows,null,2)+'\n');
console.log(rows.length);
