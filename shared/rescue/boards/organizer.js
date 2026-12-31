import {svg,rect,text,renderChoices} from './common.js';
export function organizer(session){
  const {plan:p,step:s}=session, r=p.relation;
  const nums=r.nums||[], a=nums[0]||'數甲', b=nums[1]||'數乙';
  const op=session.filled('op'), stepPlan=session.filled('plan');
  const note=stepPlan==='two'?'先算出第一步的中間結果，再接第二步':stepPlan==='unit'?'先把不同單位換算成同一單位，再計算':'把兩個數代入算式，計算後檢查單位';
  let art='';
  if(!op){
    art=text(170,17,r.waiting?'正在分析題意，先一起看題目資料…':'第一步：先找出題目已知數字和問題');
    const shown=nums.length?nums.slice(0,3):['先圈出題中數字'];
    const bw=Math.floor(296/shown.length)-6;
    shown.forEach((v,i)=>{
      const x=22+i*(bw+8);
      art+=rect(x,26,bw,32,'#bce6df')+text(x+bw/2,47,v);
    });
    art+=rect(22,66,296,34,'#ffdc97')+text(170,88,'要問：'+(r.askLine||'看清題目問題'));
  }else if(op==='add'){
    art=text(170,18,'合併想法：把兩部分接起來（用 ＋）')+
      rect(22,30,142,36,'#bce6df')+text(93,53,a)+
      text(170,53,'＋')+
      rect(176,30,142,36,'#ffdc97')+text(247,53,b)+
      text(170,88,stepPlan?note:'合起來求全部 ＝ '+a+' ＋ '+b);
  }else if(op==='sub'){
    art=text(170,18,'拿走／比較想法：從大數減去小數（用 −）')+
      rect(22,28,296,28,'#bce6df')+text(170,47,'原有／較大：'+a)+
      rect(22,60,156,28,'#ffdc97')+text(100,79,'拿走／較小：'+b)+
      rect(182,60,136,28,'#fff','stroke="#c14424" stroke-dasharray="4 3" stroke-width="2"')+text(250,79,'剩下／相差？')+
      text(170,104,stepPlan?note:'大數 − 小數，確認不要加反！');
  }else if(op==='mul'){
    art=text(170,18,'等量分組想法：每組一樣多（用 ×）')+
      rect(22,30,88,36,'#bce6df')+text(66,53,'第 1 組')+
      rect(126,30,88,36,'#bce6df')+text(170,53,'第 2 組')+
      rect(230,30,88,36,'#ffdc97')+text(274,53,'… 共幾組')+
      text(170,88,stepPlan?note:'每組數量 × 組數 ＝ 總數');
  }else{
    art=text(170,18,'平均分想法：把總數平分（用 ÷）')+
      rect(22,28,296,28,'#bce6df')+text(170,47,'全部總數：'+a)+
      rect(22,62,92,26,'#ffdc97')+text(68,80,'1 份？')+
      rect(124,62,92,26,'#ffdc97')+text(170,80,'1 份？')+
      rect(226,62,92,26,'#ffdc97')+text(272,80,'…')+
      text(170,104,stepPlan?note:'總數 ÷ 份數 ＝ 每份（留意有沒有餘數）');
  }
  const controls=s.task==='choose'&&s.choices?renderChoices(s.choices,p.text+':'+session.index):'';
  return svg('讀題拆解引導圖',art,112)+controls;
}
