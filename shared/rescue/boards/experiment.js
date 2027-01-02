import {rect,text,line,button,repeat} from './common.js';
export function experiment(plan,lab){
  const r=plan.relation,raw=plan.text;
  const {visual:v}=r;
  let art='',labBar='';
  const active=lab.demo;
  function toggle(label){labBar='<div class="rg-lab">'+button(active?'還原':label,'lab','demo:on','aria-pressed="'+!!active+'"')+'</div>'}
  const poly=(points,fill='#bce6df')=>'<polygon points="'+points+'" fill="'+fill+'" stroke="#185b63" stroke-width="2"/>';
  const circle=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="#185b63"/>';
  const nums=raw.match(/\d+(?:\.\d+)?/g)?.map(Number)||[];
  if(v==='letter'){art=circle(170,60,46,'#eef7ec')+line(124,60,216,60)+line(170,14,170,106)+text(184,50,'？')+text(112,65,'A')+text(228,65,'B');}else if(v==='disk'){
    art=circle(165,56,45,active?'#ffdc97':'white')+line(165,56,210,56)+text(190,48,'r')+text(170,120,'留意圓內鋪滿的部分');
    toggle('塗出面積');
  }else if(v==='cut'){
    art=poly(active?'100,14 190,14 100,104':'125,14 215,14 125,104')+poly(active?'150,104 240,14 240,104':'125,104 215,14 215,104','#ffdc97');
    toggle('沿對角線剪開');
  }else if(v==='fold'){
    const angle=Number(lab.axis||0);
    const points=Array.from({length:r.n},(_,i)=>{const a=2*Math.PI*i/r.n;return [170+50*Math.sin(a),58-50*Math.cos(a)]});
    art=r.n===5?poly(points.join(' ')):rect(r.wide?95:125,13,r.wide?150:90,90);
    const a=angle*Math.PI/180,dx=55*Math.sin(a),dy=55*Math.cos(a);
    art+=line(170-dx,58+dy,170+dx,58-dy);
    labBar='<div class="rg-lab">'+(r.n===5?[0,36,72,108,144,90]:[0,45,90,135]).map((x,i)=>button('試線 '+(i+1),'lab','axis:'+x,'aria-pressed="'+(angle===x)+'"')).join('')+'</div>';
    art+=text(170,122,'想像沿線摺起，兩側的頂點能重疊嗎？');
  }else if(v==='turn'||v==='bisect'){
    art=line(170,24,170,94)+line(130,59,210,59)+text(170,16,'北')+text(170,112,'南')+text(113,64,'西')+text(227,64,v==='turn'?'？':'東')+
      '<g transform="rotate('+(active?(v==='turn'?90:45):0)+' 170 59)">'+poly('170,24 161,59 179,59','#ffdc97')+'</g>';
    toggle(v==='turn'?'向右轉一個直角':'平分北和東的夾角');
  }else if(v==='prism'){
    const y=active?15:30;
    art=poly('105,90 235,90 165,116')+poly('105,'+y+' 105,90 165,116 165,'+(y+26),'#eff6ff')+poly('165,'+(y+26)+' 235,'+y+' 235,90 165,116')+poly('105,'+y+' 235,'+y+' 165,'+(y+26));
    if(active)art+=poly('105,55 235,55 165,81','#ffdc97');
    toggle('平行底面切開');
  }else if(v==='capacity'||v==='volume'){
    const [l,w,h]=v==='volume'&&nums.length===3&&nums.every(n=>n>0)?nums:[1,1,1];
    const k=Math.min(180/(l+w*.5),76/(h+w*.4)),a=l*k,b=w*k*.5,c=w*k*.4,d=h*k,x=170-(a+b)/2,y=25+c;
    art=rect(x,y,a,d)+poly([[x,y],[x+b,y-c],[x+b+a,y-c],[x+a,y]].join(' '),'#ffdc97')+poly([[x+a,y],[x+a+b,y-c],[x+a+b,y-c+d],[x+a,y+d]].join(' '),'#8cc9c6')+
      text(x+a/2,y+d+19,l+' cm')+text(x-32,y+d/2+5,h+' cm')+text(x+a+b+26,y-c/2,w+' cm');
    if(active&&v==='volume')art+=repeat(Math.min(20,h-1),i=>line(x,y+k*(i+1),x+a,y+k*(i+1)));
    if(active&&v==='capacity')art+=text(170,16,'盛滿水，再倒入量杯讀數');
    toggle(v==='volume'?'每厘米分一層':'試裝水');
  }else if(v==='coin'){
    art=circle(105,56,41,'#ffdc97')+text(105,61,'貳毫')+text(174,62,'＝')+rect(205,30,90,54)+text(250,62,active?'兩 角':'？ 角');
    toggle('比較幣值單位');
  }else if(v==='divisor'){
    const n=r.n,g=Number(lab.div||0);
    art=text(170,17,'固定 '+n+' 粒，試用不同數量分組');
    if(g&&n<=100){
      const rows=Math.ceil(n/g),size=Math.min(16,82/rows,280/g);
      art+=repeat(n,i=>circle(170+((i%g)-(g-1)/2)*size,32+Math.floor(i/g)*size,size*.35,i>=n-n%g?'#ffdc97':'#147974'));
    }else art+=text(170,70,g?n+' ÷ '+g+' 的餘數是？':'看看最後一組能否分滿');
    const sizes=Array.isArray(r.trySizes)&&r.trySizes.length?r.trySizes:[3,5,6,7];
    labBar='<div class="rg-lab">'+sizes.map(x=>button('每組 '+x,'lab','div:'+x)).join('')+'</div>';
  }else if(v==='place'){
    const places=['億','千萬','百萬','十萬','萬','千','百','十','個'].slice(-Math.max(5,r.num.length));
    const w=320/places.length;
    art=text(170,18,'題目數字 '+r.num)+places.map((name,i)=>rect(10+i*w,30,w,32,'#eef7ec')+text(10+(i+.5)*w,52,active?name:'？')+rect(10+i*w,62,w,34,'#fff')+text(10+(i+.5)*w,85,r.num.padStart(places.length)[i])).join('')+text(170,118,'從最右邊逐位向左數');
    toggle('檢查數位名稱');
  }else if(r.banner==='順數與倒數'){
    art=line(35,64,305,64)+repeat(5,i=>line(50+60*i,54,50+60*i,74)+text(50+i*60,98,i===2?r.num:'？'));
    if(active)art+=text(170,40,r.fwd?'向右一步 →':'← 向左一步');
    toggle('看看方向');
  }else if(r.banner==='用字母列代數式'||r.banner==='乘法的意義'){
    const n=Math.min(8,Number(r.cnt)||nums[0]||3),w=260/n;
    art=text(170,19,'每一份都相同')+repeat(n,i=>rect(40+w*i,36,w,38,active?'#ffdc97':'#bce6df')+text(40+w*(i+.5),61,r.sym||nums[1]));
    if(active)art+=text(170,104,r.sym?'另外買的物品要分開計算':'相同的數要加多少次？');
    toggle('點算相同的份');
  }else if(r.banner==='分數佔整體的幾分之幾'||r.banner==='除法與分數的關係'){
    const sharing=r.banner.startsWith('除法'),[m,d,u,b]=nums;
    if(!m||!d||m>24||d>24||!sharing&&(!b||b>24))return null;
    if(sharing){
      const w=268/m;
      art=text(170,18,'每個薄餅分給相同人數')+repeat(m,i=>rect(36+i*w,36,w-4,54)+(!active?'':repeat(d-1,j=>line(36+i*w+(w-4)*(j+1)/d,36,36+i*w+(w-4)*(j+1)/d,90))));
    }else{
      art=text(170,18,'先標出絲帶原長')+repeat(d,i=>rect(30+i*280/d,34,280/d,44,i<m?'#bce6df':'#fff'));
      if(active)art+=repeat(b,i=>rect(30+i*280*m/d/b,85,280*m/d/b,26,'#ffdc97'));
    }
    toggle('把每份分開看');
  }else if(r.banner==='小數點移位'){
    const n=String(nums[0]),zeros=String(nums[1]).length-1;
    art=text(170,20,'先找小數點')+rect(30,36,280,42)+text(170,62,n+(active?(r.mul?'  →  ':'  ←  ')+zeros+' 位':''))+text(170,104,'想一想結果會變大還是變小');
    toggle('看移動方向');
  }else return null;
  return {art,labBar};
}
