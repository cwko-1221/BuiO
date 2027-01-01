import {svg,rect,text,line,renderChoices,button,repeat} from './common.js';
export function instrument(session){
  const {plan:p,step:s,state:w}=session, r=p.relation;
  let art='', controls='', h=110;
  if(r.tool==='ruler'){
    const sv=session.filled('startVal'), ev=session.filled('endVal');
    art=text(170,18,'對照題圖間尺，記下兩端刻度')+
      rect(24,34,292,42,'#ffebad')+
      text(72,60,'起點：'+(sv??'？'))+
      '<path d="M126 55H214" stroke="#086d70" stroke-width="3" stroke-dasharray="5 3"/>'+
      text(266,60,'終點：'+(ev??'？'))+
      text(170,98,sv!=null&&ev!=null?'比較兩端刻度，先求相距多少厘米':'先從題圖讀出左端與右端的刻度');
  }else if(['scale','jug','thermometer','angle'].includes(r.tool)){
    const sp=session.filled('spaces'), dv=session.filled('div'), bv=session.filled('baseVal'), ex=session.filled('extra');
    const title={scale:'讀磅',jug:'讀量杯',thermometer:'讀溫度計',angle:'量角器'}[r.tool];
    art=text(170,18,title+'：跟着題圖上的標記一步步讀')+
      rect(18,30,144,36,'#eef7ec')+text(90,53,'每小格：'+(dv!=null?dv+r.rawUnit:'？'))+
      rect(178,30,144,36,'#fff0bd')+text(250,53,'大刻度：'+(bv!=null?bv+r.rawUnit:'？'))+
      text(170,92,ex!=null?'由 '+bv+' 再往上數 '+ex+' 小格（每格 '+dv+'）':sp!=null?'0 到 '+r.majorVal+' 共 '+sp+' 小格':'看題圖黃色標記數出小格數');
  }else if(r.tool==='clock'){
    const hr=session.filled('hour'), big=session.filled('bigMin');
    art=text(170,18,r.mode==='set'?'撥動題圖時鐘的短針和長針':'對照題圖時鐘讀出時間')+
      rect(34,34,116,44,'#bce6df')+text(92,61,'小時：'+(hr??'？'))+
      text(170,61,'：')+
      rect(190,34,116,44,'#ffdc97')+text(248,61,big!=null?big+' 大格':'分鐘：？')+
      text(170,100,big!=null?'每大格 5 分鐘，算出總分鐘':(r.mode==='read'||session.index>=2)?'短針定小時，長針從 12 起每大格 5 分鐘':'觀察題圖時鐘的短針與長針');
  }else if(r.tool==='polygon'){
    art=text(170,18,'對照題圖多邊形，點算全部的邊')+
      rect(46,34,248,44,'#d7f3ed')+text(170,62,session.index>0?'由紅點起點沿邊順序數一圈':'觀察題圖紅點起點與各條邊')+
      text(170,100,session.index>0?'回到紅點起點立即停，不重數第一條邊':'想一想怎樣數才不會重數或漏數');
  }else if(r.tool==='fraction'&&r.missing){art=text(170,60,'確認題目要塗的分數');}else if(r.tool==='fraction'){
    const parts=session.filled('parts'), sc=session.filled('scale'), eqDone=session.filled('eqOp');
    const diffDen=r.den&&r.parts&&r.den!==r.parts&&r.parts%r.den===0;
    const pie=(cx,cy,rad,total,filled,groupEvery=0)=>{
      const pt=a=>[(cx+Math.sin(a)*rad).toFixed(1),(cy-Math.cos(a)*rad).toFixed(1)];
      let out='';
      for(let i=0;i<total;i++){
        const a1=2*Math.PI*i/total, a2=2*Math.PI*(i+1)/total;
        const [x1,y1]=pt(a1), [x2,y2]=pt(a2);
        out+='<path d="M'+cx+' '+cy+'L'+x1+' '+y1+'A'+rad+' '+rad+' 0 '+(total<2?1:0)+' 1 '+x2+' '+y2+'Z" fill="'+(i<filled?'#57b8ad':'#fff')+'" stroke="#185b63" stroke-width="'+(groupEvery?1.2:1.8)+'"/>';
      }
      if(groupEvery>1){
        for(let i=0;i<total;i+=groupEvery){
          const [x1,y1]=pt(2*Math.PI*i/total);
          out+='<line x1="'+cx+'" y1="'+cy+'" x2="'+x1+'" y2="'+y1+'" stroke="#b2461b" stroke-width="2.6"/>';
        }
      }
      return out;
    };
    if(diffDen){
      const k=r.parts/r.den;
      art=text(170,20,'擴分對照：'+r.num+'/'+r.den+' ＝ ？/'+(parts??'？'));
      if(r.shape==='circle'){
        h=eqDone?168:148;
        art+=pie(82,74,28,r.den,r.num)+text(82,126,'目標 '+r.num+'/'+r.den)+
          '<path d="M132 74H204m-8-6l8 6-8 6" fill="none" stroke="#b2461b" stroke-width="2.5"/>'+
          text(168,61,'× '+(sc??'？'))+
          pie(254,74,28,r.parts,0,sc?k:0)+text(250,126,sc?'共 '+r.parts+' 份（每大份 '+k+' 格）':parts?'共 '+r.parts+' 份':'先數題圖共幾份');
        if(eqDone)art+=text(170,158,'分子 '+r.num+' × '+k+' ＝ 要塗的份數');
      }else{
        h=eqDone?150:132;
        const dx1=116/r.den, dx2=116/(r.parts);
        art+=repeat(r.den,i=>rect(16+i*dx1,48,dx1,34,i<r.num?'#57b8ad':'#fff'))+text(74,108,'目標 '+r.num+'/'+r.den)+
          '<path d="M142 65H194m-7-6l7 6-7 6" fill="none" stroke="#b2461b" stroke-width="2.5"/>'+text(168,53,'× '+(sc??'？'))+
          repeat(r.parts,i=>rect(204+i*dx2,48,dx2,34,'#fff'))+text(262,108,parts?'共 '+r.parts+' 格':'先數題圖格數');
        if(eqDone)art+=text(170,138,'分子 '+r.num+' × '+k+' ＝ 要塗的份數');
      }
    }else{
      const n=Math.min(Number(parts)||0,24);
      art=text(170,20,'對照題圖分數圖形：目標 '+r.targetFrac);
      if(n>0&&r.shape==='circle'){
        h=150;
        art+=pie(170,76,30,n,0)+text(170,130,'整個圓分成 '+parts+' 份，每份是 1/'+parts);
      }else if(n>0){
        h=134;
        const dx=296/n;
        art+=repeat(n,i=>rect(22+i*dx,48,dx,36,i===0?'#bce6df':'#fff'))+
          text(170,114,'整個圖分成 '+parts+' 份，每份是 1/'+parts);
      }else{
        h=126;
        art+=rect(42,46,256,38,'#eef7ec')+text(170,70,'題圖總等份數 ＝ ？')+
          text(170,110,'先數清題圖一共平均分成多少份');
      }
    }
  }else if(r.tool==='line'){
    const parts=session.filled('parts'), span=session.filled('span');
    art=text(170,18,'對照題圖數線：'+r.minLabel+' → '+r.maxLabel)+
      rect(18,32,144,38,'#bce6df')+text(90,56,'間隔數：'+(parts??'？'))+
      rect(178,32,144,38,'#ffdc97')+text(250,56,'全長：'+(span??'？'))+
      text(170,94,parts!=null&&span!=null?'想想怎樣把全長平均分配到各格':'先數起點到終點共有幾個間隔');
  }else if(r.tool==='chart'){
    const stepVal=session.filled('chartStep');
    const cue={pie:'看顏色對照圖例，問號是剩下的部分',icons:'逐行點算符號，對照底部圖例',trend:'從圓點水平向左讀縱軸'}[r.chartKind];
    const v1=session.filled('bar0'), v2=session.filled('bar1'), cnt=session.filled('barCount'), tot=session.filled('barSum');
    if(r.chartOp==='mean'){
      art=text(170,18,'對照題圖統計圖：求平均數')+
        rect(18,32,144,38,'#bce6df')+text(90,56,'項目數：'+(cnt??'？'))+
        rect(178,32,144,38,'#ffdc97')+text(250,56,'總和：'+(tot??'？'))+
        text(170,94,cue||(stepVal!=null?'每小格代表 '+stepVal+'，逐項核對讀數':'先看題圖縱軸每小格代表多少'));
    }else if(r.namedBars?.length===2){
      art=text(170,18,'對照題圖標記讀出兩項數值')+
        rect(18,32,144,38,'#bce6df')+text(90,56,r.namedBars[0].name+'：'+(v1??'？'))+
        rect(178,32,144,38,'#ffdc97')+text(250,56,r.namedBars[1].name+'：'+(v2??'？'))+
        text(170,94,v1!=null&&v2!=null?'用讀出的兩數列式計算':cue||(stepVal!=null?'每小格代表 '+stepVal:'先看題圖縱軸或圖例'));
    }else{
      art=text(170,18,'對照題圖統計圖讀數')+
        rect(36,34,268,40,'#eef7ec')+text(170,59,cue||(stepVal!=null?'每 1 小格／單位 ＝ '+stepVal:'先確認題圖縱軸每格或圖例數值'))+
        text(170,96,cue?'核對題目指定的類別':'沿目標項目的頂端向左對齊縱軸讀數');
    }
  }
  if(s.task==='choose'&&s.choices)controls=renderChoices(s.choices,p.text+':'+session.index);
  return svg('題圖聯動引導板',art,h)+controls;
}
