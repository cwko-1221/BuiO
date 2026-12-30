'use strict';
const fs=require('node:fs'),path=require('node:path'),dir=path.resolve(__dirname,'../../docs/math-audit');
const core=require('../../online-homework-app/public/js/core'),visual=require('../../online-homework-app/lib/math-visual');
const read=name=>require(path.join(dir,name+'.json'));
const originals=[...read('questions'),...read('repair')];
const key=({id,hint,explain,byAi,...q})=>JSON.stringify(q);
const all=[...read('fresh-raw'),...read('more-raw')];
const rows=all.filter(r=>!r.id.includes('shapes-02-')).map(r=>{
 const k=r.id.slice(-4),q={...r.question};
 if(k==='01-1')Object.assign(q,{prompt:q.prompt.replace('5 朵','8 朵'),expression:'8+6',answer:'14',explain:'把兩邊合起來，8 + 6 = 14。'});
 if(k==='03-1')Object.assign(q,{prompt:'在書店買一枝 3 元的鉛筆，付了一張 10 元紙幣，應找回多少元？',expression:'10-3',answer:'7',explain:'付款減去價錢，10 − 3 = 7。'});
 if(k==='03-2')q.prompt='小紅在書店買了一本 12 元的筆記簿，付了一張 20 元紙幣，應找回多少元？';
 if(k==='03-3')q.prompt=q.prompt.replace('文具店','書店');
 if(q.tool==='chart')q.unit=q.title.match(/（([^）]+)）$/)[1];
 if(k==='06-2')Object.assign(q,{tick:7,answer:'175'});
 if(k==='08-3')q.explain='12 的因數中，3、6 和 12 都是 3 的倍數。選項中只有 6 符合兩個條件。';
 if(k==='09-3')q.prompt=q.prompt.replaceAll('卡片','相片');
 if(k.startsWith('11-')){
  const [a,b,c,x]=[[2,5,15,5],[3,-4,17,7],[5,8,53,9]][Number(k.at(-1))-1];
  const op=b>0?'-':'+';
  Object.assign(q,{prompt:'已知 '+a+'x '+(b>0?'+':'−')+' '+Math.abs(b)+' = '+c+'，求 x。',expression:'('+c+op+Math.abs(b)+')÷'+a,answer:String(x),
    hint:'先抵消常數項，再處理 x 的係數。',explain:'等式兩邊同時'+(b>0?'減去':'加上')+Math.abs(b)+'，得到 '+a+'x = '+a*x+'。兩邊再除以 '+a+'，得 x = '+x+'。'});
 }
 if(k==='12-1')Object.assign(q,{prompt:'一條紅繩長 1/4 米，另一條藍繩長 1/2 米。兩條繩合共長多少米？用最簡分數作答。',expression:'1/4+1/2',answer:'3/4',explain:'1/2 = 2/4，兩條合共長 1/4 + 2/4 = 3/4 米。'});
 if(k==='12-2')q.prompt+='用最簡分數作答。';
 if(k==='13-2')Object.assign(q,{tick:25,answer:'125'});
 if(k.startsWith('15-'))q.prompt=q.prompt.replace('小紅騎單車從家出發去圖書館','小紅參加長途單車活動').replace('小明騎單車去公園','小明參加單車遠足');
 if(k==='16-1')Object.assign(q,{prompt:'由左至右放着鉛筆、擦膠、間尺。哪件文具在鉛筆和間尺之間？',options:['擦膠','鉛筆','間尺'],explain:'由左至右排列，擦膠在中間。'});
 if(k==='16-2')Object.assign(q,{options:['剪刀','膠水','直尺']});
 if(k==='17-1')q.options=['圓形','五邊形','長方形','三角形'];
 if(k==='17-2')Object.assign(q,{prompt:'用平行於底面的平面切開三角柱，截面形狀是甚麼？',explain:'平行於底面的截面與底面形狀相同，三角柱的底面是三角形。',options:['五邊形','梯形','三角形','圓形'],answer:2});
 const question=core.clean(q);
 if(originals.some(x=>key(x.question)===key(question)))throw Error('duplicate '+k);
 originals.push({question});
 if(!visual.suitable(question,r.category,r.topic,r.grade))throw Error('blocked '+k);
 return {id:r.id,grade:r.grade,category:r.category,topic:r.topic,source:key(question)===key(r.question)&&q.explain===r.question.explain?'AI':'AI 原稿經修訂',question};
});
fs.writeFileSync(path.join(dir,'fresh.json'),JSON.stringify(rows,null,2)+'\n');
