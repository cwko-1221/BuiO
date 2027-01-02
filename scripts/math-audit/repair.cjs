'use strict';
const fs=require('node:fs'),path=require('node:path'),dir=path.resolve(__dirname,'../../docs/math-audit');
const core=require('../../online-homework-app/public/js/core'),visual=require('../../online-homework-app/lib/math-visual');
const read=name=>require(path.join(dir,name+'.json'));
const calc=(prompt,expression,answer,unit='')=>({type:'calc',prompt,expression,answer:String(answer),unit});
const choice=(prompt,options,answer)=>({type:'choice',prompt,options,answer});
const fill=(prompt,text,extras)=>({type:'fill',prompt,text,bank:true,extras});
const fix={
'02-1':calc('3 個同樣重的蘋果連袋重 465 克。袋重 15 克。每個蘋果重 x 克，3x + 15 = 465。求 x。','(465-15)÷3',150,'克'),
'02-3':calc('長方形長 15 厘米，闊 x 厘米，周界是 46 厘米。已知 2x + 30 = 46，求 x。','(46-30)÷2',8,'厘米'),
'07-1':calc('小明有 5 個一元硬幣，放了 3 個到錢箱，手上還剩多少元？','5-3',2,'元'),
'07-2':calc('桌上有 2 個一元硬幣，再放上 1 個一元硬幣，合共有多少元？','2+1',3,'元'),
'07-3':calc('小美有 10 元，買了 4 元的筆和 3 元的簿，還剩多少元？','10-4-3',3,'元'),
'07-4':calc('小文左手有 6 個一元硬幣，右手有 3 個一元硬幣，一共有多少元？','6+3',9,'元'),
'10-2':choice('哪種圖形一定有四條一樣長的邊？',['三角形','正方形','圓形'],1),
'10-4':fill('看長方形的邊。','長方形的每組對邊長度都[相等|一樣長]。',['不相等','有時相等']),
'12-2':calc('媽媽買了 38 元的米和 12 元的麵，付了 100 元，應找回多少元？','100-(38+12)',50,'元'),
'12-4':calc('小紅買了 32 元的玩具，付了一張 50 元紙幣，應找回多少元？','50-32',18,'元'),
'14-1':choice('哪種三角形一定有三條相等的邊？',['直角三角形','不等邊三角形','等邊三角形'],2),
'14-2':choice('一個三角形有一個角與長方形紙張的角完全重合。它屬於哪一類？',['直角三角形','等邊三角形','三個角都小於直角的三角形'],0),
'14-4':fill('三角形的邊長分別是 5、5、8 厘米。','按邊長分類，這是[等腰]三角形。',['不等邊','等邊']),
'16-3':calc('媽媽買了 3 盒每盒 40 元的餅乾和一包 12 元的糖。一共要付多少元？','3×40+12',132,'元'),
'16-4':calc('小琪買了 6 包每包 8 元的餅乾，付了 50 元。應找回多少元？','50-6×8',2,'元'),
'18-2':calc('正方形紙板的邊長是 6 厘米，周界是多少厘米？','6×4',24,'厘米'),
'18-4':calc('長方形杯墊長 15 厘米，闊 10 厘米，面積是多少平方厘米？','15×10',150,'平方厘米'),
'17-1':{type:'sort',prompt:'把各數按是否為 5 的倍數分類。',groups:[{name:'是 5 的倍數',items:['125','215','525']},{name:'不是 5 的倍數',items:['512','251','523']}]} ,
'17-4':choice('要把 36 支鉛筆平均分組，不可有餘數。哪個組數是 36 的因數？',['5','8','9','10'],2),
'19-1':choice('下列哪種圖形的四條邊一定等長？',['梯形','正方形','非正方形的長方形'],1),
'19-4':{type:'multi',prompt:'下列哪些性質適用於所有長方形？',options:['兩組對邊各自等長','有四個直角','四邊一定等長','只有三個角'],answers:[0,1]},
'22-3':calc('美美用了一張紙的 1/5，再用了另一張同樣大小的紙的 1/3。合共相等於一張紙的幾分之幾？用最簡分數作答。','1/5+1/3','8/15','張'),
'27-3':calc('上月有 200 人參加活動，本月參加人數減少了 10%。本月有多少人參加？','200-200×10÷100',180,'人'),
'27-4':calc('圖書角原有 150 本書，本月增加了 20%。現有多少本書？','150+150×20÷100',180,'本'),
'28-1':calc('3 套文具共售 45 元。每套有一枝 x 元的筆和一本 5 元的簿。已知 3(x + 5) = 45，求 x。','45÷3-5',10,'元'),
'28-3':calc('圖書館有 5 箱書，每箱原有 x 本。每箱借出 9 本後合共剩下 105 本。已知 5(x − 9) = 105，求 x。','105÷5+9',30,'本'),
'28-4':calc('小明今年 x 歲。爸爸今年 45 歲，是小明 3 年後歲數的 3 倍。已知 3(x + 3) = 45，求 x。','45÷3-3',12,'歲'),
'29-2':calc('小明在平路步行 3 小時，行了 12 公里。他的平均速率是多少公里每小時？','12÷3',4,'公里/小時'),
'29-4':calc('旅遊巴首 2 小時以每小時 80 公里行駛，接着 1 小時以每小時 60 公里行駛。全程多少公里？','80×2+60×1',220,'公里'),
'30-3':fill('試想像沿不同直線對摺正方形。','正方形共有[4|四]條對稱軸。',['2','3','5']),
'32-1':choice('圓內哪一點到圓周上各點的距離都相同？',['一條半徑的中點','圓心','圓周上的一點'],1),
'35-1':calc('合唱團原有 20 人，新學期人數增加了 10%。現有多少人？','20+20×10÷100',22,'人'),
'35-2':calc('水箱原有 50 公升水，用去了 20%。餘下多少公升？','50-50×20÷100',40,'公升'),
'35-3':calc('一件球衣原價 80 元，售價增加了 25%。新售價是多少元？','80+80×25÷100',100,'元'),
'35-4':calc('貨倉原有 40 公斤米，存量減少了 5%。剩餘多少公斤？','40-40×5÷100',38,'公斤'),
'36-2':choice('哪種圖形四邊等長，而且有四個直角？',['圓形','三角形','正方形'],2),
'38-2':calc('桌上有 14 塊積木，拿走 4 塊，還剩多少塊？','14-4',10,'塊'),
'37-3':calc('小明 x 歲，爸爸的年齡比他的 3 倍多 4 歲。爸爸 34 歲，3x + 4 = 34。求 x。','(34-4)÷3',10,'歲'),
'37-4':calc('已知 5x + 3 = 43，用逆運算求 x。','(43-3)÷5',8)
};
for(const r of read('revised'))fix[r.original.slice(-4)]=r.question;
const rows=read('questions').filter(x=>x.verdict!=='通過').map(r=>{
 let {id,grade,category,topic,curriculum}=r;
 const k=id.slice(-4),n=+k.slice(-1),batch=+k.slice(0,2);
 let q={...(fix[k]||r.question)};
 if(batch===37)q.hint='逆運算求得 x 後，把它代回方程左邊，核對是否等於右邊。';
 if(k==='07-3'){grade='P2';topic='兩次支出後剩餘金額';curriculum='2N5'}
 if(k==='09-4')Object.assign(q,{start:3,answer:'12'});
 if(batch===24){grade='P6';category='measures';curriculum='6M1';topic='量角器讀數';if(n===4)Object.assign(q,{tick:33,answer:'165'})}
 if(batch===22){q.unit=['杯','米','張','缸'][n-1]; q.prompt=q.prompt.replace('請用最簡分數作答。','用最簡分數作答。')}
 if(batch===25){grade='P6';curriculum='6D1';topic='讀棒形圖求平均數';q.unit='本';q.title=['三名同學上月閱讀量（本）','四班學生今天借書量（本）','五名同學每週閱讀量（本）','五間書店今日售出圖畫書（本）'][n-1]}
 if(batch===4||batch===42){
  const names=q.bars.slice(0,3).map(b=>b.name);
  q.bars=names.map((name,i)=>({name,value:i===(batch===42?0:n-1)?50:25}));
  const diff=batch===42;
  Object.assign(q,visual.chart({...q,operation:diff?'difference':'sum',target:1}));
  if(diff){q.bars=[q.bars[1],q.bars[2],q.bars[0]];Object.assign(q,visual.chart({...q,operation:'difference',target:1}));q.unit='個百分點';topic='圓形圖比較兩個百分率'}
 }
 if(k==='11-1')Object.assign(q,{title:'各人籃內的蘋果數量（個）',prompt:'「小明」的籃內有多少個蘋果？',unit:'個'});
 if(k==='15-1')Object.assign(q,visual.chart({...q,target:1,operation:'sum'}),{unit:'人',title:'三甲班每人最喜歡的一種水果（人）'});
 if(k==='36-3')q.extras=['有時相等','比直角小的角'];
 if(batch===31){q.chartKind='trend';q.title=['本週每日閱讀時間（分鐘）','每日收集廢紙重量（公斤）','本週每日練琴時間（分鐘）'][n-1];Object.assign(q,visual.chart({...q,target:n,operation:'difference'}),{unit:n===2?'公斤':'分鐘'})}
 if(batch===41)Object.assign(q,n===1?{title:'每天閱讀的故事數量（篇）',unit:'篇'}:{title:'公園每日入場人次（百人次）',unit:'百人次'});
 if(batch===40){
 if(n===2)Object.assign(q,{title:'全港某連鎖店週日飲品銷量（瓶）',unit:'瓶'});
 else {q.title='兩區全年體育活動參加人次（人次）';q.bars=q.bars.map(b=>({...b,name:b.name.replace('一班','東區').replace('二班','西區')}));Object.assign(q,visual.chart({...q,target:4,operation:'difference'}),{unit:'人次'})}
 }
 if(!fix[k]&&JSON.stringify(q)===JSON.stringify(r.question)&&grade===r.grade)throw Error(k);
 delete q.byAi;delete q.explain;if(batch!==37)delete q.hint;
 const question=core.clean({...q,id:'fix'+k});
 if(!visual.suitable(question,category,topic,grade))console.error('blocked',k);
 if(!question)throw Error(k);
 return {id:'fix-'+id,original:id,grade,category,curriculum,topic,source:'逐題修訂',question};
});
if(rows.length!==70)throw Error(rows.length);
fs.writeFileSync(path.join(dir,'repair.json'),JSON.stringify(rows,null,2)+'\n');
