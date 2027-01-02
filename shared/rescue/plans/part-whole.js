import {read,task,build,check} from './common.js';
export default function plan(p){
  const {mode,signs,owner,expression}=p.relation;
  const [first,...changes]=p.givens;
  const steps=read(p),values=p.givens.map(g=>g.value);
  if(mode==='change'){
    const r=p.relation,val=id=>p.givens.find(g=>g.id===id)?.value;
    const total=val(r.payment),price=val(r.price),times=String(r.times),extra=r.extra?val(r.extra):null;
    steps.push(task('bar','place','付款是整條。把代表付款的卡放上去。',r.payment,'找交給店員的錢。','例如付 50 元，整條是 50 元。','付款包括貨價和找回的錢。',{wrong:'這是貨價還是付出去的錢？'}),
      {...task('bar','count','每件佔一段，畫出全部同價貨品。',times,'逐件放入，每件同價。','例如買 3 件，就畫 3 段。','每件佔一段。'),start:0,max:24});
    if(extra){
      steps.push({...task('bar','choose','另外買的 '+extra+' 元貨品，也要扣去嗎？','extra_yes','買的東西全部都要從付款中扣除。','例如另外買 15 元零食，也在付款長條內接一段。','不同貨品的價錢都要從付款扣去。',{no:'另外買的東西也要付錢，不能漏扣！'}),
        choices:[['extra_yes','要，再接一段 '+extra+' 元'],['no','不用扣去']]});
    }
    steps.push(task('bar','choose','哪一段是找回的錢？','rest','拿走貨價後，還剩哪段？','例如付 10 元買 3 元的筆，找回的是餘下部分。','餘下的一段是找回的錢。',{cost:'貨價留給店員。你要拿回哪部分？'}));
    const products=[price+'×'+times,times+'×'+price];
    let forms=r.count?products.flatMap(x=>[total+'-'+x,total+'-('+x+')']):[total+'-'+price];
    if(extra){
      forms=products.flatMap(x=>[total+'-('+x+'+'+extra+')',total+'-('+extra+'+'+x+')',total+'-'+x+'-'+extra,total+'-'+extra+'-'+x]);
    }else if(r.times<=8)forms.push(total+('-'+price).repeat(r.times));
    steps.push(build('bar',[...values,'+','-','×','(',')'],forms,'每件的價錢都要扣去。','例如付 30 元買 2 件每件 6 元，寫 30−6×2。',{wrong:'你扣去了全部貨品的價錢嗎？'},r.count&&!extra?{forms:products,tail:total,sign:'-'}:null),
      check('bar','找回的錢加上貨價，跟付款相等嗎？'));
    return steps;
  }
  if(mode==='line'){
    const ord=p.relation.ordered?p.relation.ordered.map(id=>p.givens.find(g=>g.id===id)):p.givens;
    const [, ...lineChanges]=ord;
    lineChanges.forEach((g,i)=>{
      const who=owner&&owner.length<=3?owner:'他';
      const transfer=g.label.includes('給');
      const retry=transfer?'物件由誰手上，去了誰手上？':'看這一步，手上留下的數量怎樣變？';
      steps.push({...task('line','jump','第 '+(i+1)+' 步，'+who+'手上的數量怎樣變？',signs[i],
        '看箭嘴，再想想要數誰的物件。','例如原有 7 枝筆，送出 2 枝，向左跳。',signs[i]==='-'?'手上的數量減少，向左跳。':'手上的數量增加，向右跳。',{wrong:retry}),
        focus:g.id,move:i,transfer});
      steps.push({...task('line','place','這一步要跳多少？選卡後放到箭嘴上。',g.id,
        '看剛才那句的數量。','例如收到 3 枝筆，向右跳 3。','跳的格數是這次改變的數量。',{wrong:'要找改變的數量，不是起點。'}),move:i,focus:g.id});
    });
  }else{
    const whole=signs[0]==='-'?'a':'goal';
    steps.push(task('bar','place','哪張卡代表全部？放在整條上。',whole,'找出分開之前或合起來的數量。','例如 3 本和 2 本合起來，合計是整條。','整條包括兩部分。',{wrong:'哪一段應該最長？'}));
    steps.push(task('bar','place','把第一個已知部分放到下方。',whole==='a'?'b':'a','找出整條裏的一部分。','例如 6 本借走 2 本，借走的是一部分。','兩段接起來剛好是整條。'));
  }
  const forms=[expression];
  if(mode==='bar'&&signs[0]==='+')forms.push(values[1]+'+'+values[0]);
  steps.push(build(mode,[...values,'+','-'],forms,'每一跳或每一段，都要在算式中出現。','例如有 9 枝，送 2 枝再收 1 枝，寫 9−2+1。',{wrong:'由起點開始，逐次對照方向和數量。'}));
  if(signs.length===2&&!p.relation.ordered)steps.at(-1).partial={forms:[values[0]+signs[0]+values[1]],tail:values[2],sign:signs[1],left:true};
  steps.push(check(mode,'自己算一算，答案跟 '+first.value+' 比較如何？'));
  return steps;
}
