'use strict';
// Construct only exercises whose text, units, result and lesson can all be checked locally.
const {randomUUID}=require('node:crypto');
const core=require('../public/js/core');
const visual=require('./math-visual');
function supplement(request, count, made=[]){
  const {grade,subject,category,topic='',passage,level}=request;
  if(!count||subject!=='math'||category!=='number'||passage||!/^P[4-6]$/.test(grade)||level&&level!=='normal')return [];
  const focus=topic.split(/[；;]/).map(s=>s.trim()).filter(Boolean);
  if(!focus.length||focus.some(s=>!['倍數和因數','小數','比較大小','應用','應用題'].includes(s)))return [];
  const decimal=focus.includes('小數'),comparison=focus.includes('比較大小'),factors=focus.includes('倍數和因數');
  const application=focus.some(s=>s.startsWith('應用'));
  if(!decimal&&!comparison&&!factors)return [];
  const {prepare}=require('../../shared/rescue/guide.js');
  const used=new Set([...(request.avoid||[]),...made.map(core.questionCue)].map(x=>core.plain(x)));
  const contexts=[['紅絲帶','藍絲帶','米'],['甲繩','乙繩','米'],['第一段路','第二段路','公里'],['甲袋米','乙袋米','公斤'],['甲瓶水','乙瓶水','公升'],['第一條木條','第二條木條','米']];
  const out=[];
  const cues=[...(request.avoid||[]),...made.map(core.questionCue)];
  const usedDecimal=cues.some(t=>/\d+\.\d+/.test(t));
  const usedFactor=cues.some(t=>/倍|因數/.test(t));
  const mix=factors&&(comparison||decimal);
  const startWithFactors=mix&&usedDecimal&&!usedFactor;
  const includeSum=mix&&!application;
  const cycle=includeSum?3:2;
  for(let i=0;i<240&&out.length<count;i++){
    let prompt,unit='',expression,expected;
    const slot=(i+(startWithFactors?1:0))%cycle;
    if((decimal||comparison)&&(!mix||slot===0)){
      const [a,b,u]=contexts[(mix?Math.floor(i/cycle):i)%contexts.length];
      const scale=decimal?10:1;
      const low=decimal?21+(i*4)%37:12+i%29, high=low+(decimal?13+(i*6)%25:6+i%15);
      const x=(i%2?low:high)/scale,y=(i%2?high:low)/scale;
      if(decimal&&(Number.isInteger(x)||Number.isInteger(y)))continue;
      prompt=a+'有 '+x+' '+u+'，'+b+'有 '+y+' '+u+'。兩者相差多少'+u+'？';
      unit=u; expression=high/scale+'-'+low/scale;expected=String((high-low)/scale);
    }else if(application||mix&&slot===1){
      const a=2+i%10,k=2+Math.floor(i/3)%4,m=1+i%5;
      prompt='甲組有 '+a+' 張貼紙，乙組的貼紙數量是甲組的 '+k+' 倍。兩組一起用掉 '+m+' 張貼紙，還剩多少張貼紙？';
      unit='張';expression=a+'+'+a+'×'+k+'-'+m;expected=String(a*(k+1)-m);
    }else{
      const n=12+i;
      const divisors=Array.from({length:n},(_,j)=>j+1).filter(d=>n%d===0);
      if(divisors.length<4||divisors.length>10)continue;
      prompt=n+' 的所有因數的總和是多少？';
      expression=divisors.join('+');expected=String(divisors.reduce((sum,d)=>sum+d,0));
    }
    const key=core.plain(prompt);
    if(used.has(key))continue;
    const verify=exp=>{const v=core.evaluate(exp);return !!v&&core.sameNumber(expected,core.showNumber(v,true))};
    const q=core.clean({id:randomUUID().slice(0,8),type:'calc',prompt,unit,expression,answer:expected});
    if(!verify(expression)||core.problems(q).length||!visual.suitable(q,category,topic,grade))continue;
    const lesson=prepare({text:prompt,expression,verify,exerciseKind:'calc'},core);
    if(!lesson||!['compare','multiples','factor-sum'].includes(lesson.plan.kind))continue;
    used.add(key);out.push({...q,localSupplement:true});
  }
  return out;
}
module.exports={supplement};
