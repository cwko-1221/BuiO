// Pure arithmetic, fractions, decimals, conversions, mixed ops-tree and algebra equations.
const gcd=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b)[a,b]=[b,a%b];return a||1;};
const normExpr=s=>String(s||'').normalize('NFKC').replace(/[−–—－]/g,'-').replace(/(\d)\s*[xX*]\s*(\d)/g,'$1×$2').replace(/[×*]/g,'×').replace(/[÷]/g,'÷').replace(/（/g,'(').replace(/）/g,')').replace(/［/g,'[').replace(/］/g,']').replace(/\s+/g,' ').trim();
const safeEval=(expr,core)=>core.evaluate(String(expr).replace(/\[/g,'(').replace(/\]/g,')').replace(/(\d+\/\d+)/g,'($1)'));

function stripOuterParens(tokens){
  while(tokens.length>=2){
    const open=tokens[0], close=tokens.at(-1);
    if(!((open==='('&&close===')')||(open==='['&&close===']')))break;
    let d=0, wrap=true;
    for(let i=0;i<tokens.length-1;i++){
      if(tokens[i]==='('||tokens[i]==='[')d++;
      else if(tokens[i]===')'||tokens[i]===']')d--;
      if(d===0){wrap=false;break;}
    }
    if(!wrap)break;
    tokens=tokens.slice(1,-1);
  }
  return tokens;
}

function tokenizeArith(expr){
  const s=expr.replace(/\s+/g,'');
  const out=[];
  let i=0;
  while(i<s.length){
    const m=s.slice(i).match(/^(?:\d+\/\d+|\d+(?:\.\d+)?)/);
    if(m){out.push(m[0]);i+=m[0].length;continue;}
    if('+-×÷()[]'.includes(s[i])){out.push(s[i]);i++;continue;}
    return null;
  }
  return out;
}

function parseAST(tokens){
  tokens=stripOuterParens(tokens);
  if(tokens.length===1)return {type:'num',text:tokens[0]};
  let d=0, splitAdd=-1, splitMul=-1;
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i];
    if(t==='('||t==='[')d++;
    else if(t===')'||t===']')d--;
    else if(d===0){
      if(t==='+'||t==='-')splitAdd=i;
      else if(t==='×'||t==='÷')splitMul=i;
    }
  }
  const idx=splitAdd>=0?splitAdd:splitMul;
  if(idx<=0||idx>=tokens.length-1)return null;
  const left=parseAST(tokens.slice(0,idx)), right=parseAST(tokens.slice(idx+1));
  if(!left||!right)return null;
  return {type:'op',op:tokens[idx],left,right};
}

function astToStr(node,parentOp=null,isRight=false){
  if(node.type==='num')return node.text;
  const prec=o=>o==='×'||o==='÷'?2:1;
  const inner=astToStr(node.left,node.op,false)+' '+node.op+' '+astToStr(node.right,node.op,true);
  if(parentOp&&(prec(node.op)<prec(parentOp)||(isRight&&prec(node.op)===prec(parentOp)&&(parentOp==='-'||parentOp==='÷'))))return '('+inner+')';
  return inner;
}

function collectOps(node,list=[]){
  if(node.type==='num')return list;
  collectOps(node.left,list);
  collectOps(node.right,list);
  list.push(node);
  return list;
}

function buildDivStages(dividendStr,divisorInt,allowExtend=false){
  const str=String(dividendStr);
  const dotIdx=str.indexOf('.');
  let dotAfterDigit=dotIdx>=0?dotIdx:-1;
  let digits=dotIdx>=0?str.slice(0,dotIdx)+str.slice(dotIdx+1):str;
  const stages=[];
  let cur=0, started=false;
  const intEnd=dotAfterDigit>=0?dotAfterDigit:digits.length;
  for(let i=0;i<digits.length;i++){
    cur=cur*10+Number(digits[i]);
    if(!started&&cur<divisorInt&&i<intEnd-1)continue;
    started=true;
    const q=Math.floor(cur/divisorInt), prod=q*divisorInt, rem=cur-prod;
    if(i===digits.length-1&&rem>0&&allowExtend&&digits.length-intEnd<3){
      if(dotAfterDigit<0)dotAfterDigit=digits.length;
      digits+='0';
    }
    const nextDigit=i+1<digits.length?digits[i+1]:null;
    stages.push({col:i,cur,q,prod,rem,nextDigit,qKey:'q'+i,mKey:'m'+i,rKey:'r'+i});
    cur=rem;
  }
  return {digits,dotAfterDigit,stages};
}

function buildVerticalMulRel(a,b){
  const top=a.length>=b.length?a:b, bot=a.length>=b.length?b:a;
  if(bot.length<=2){
    const rows=[];
    for(let shift=bot.length-1;shift>=0;shift--){
      const bDigit=Number(bot[bot.length-1-shift]);
      if(bDigit===0)continue;
      let carry=0;
      const cells=[];
      for(let c=0;c<top.length;c++){
        const aDigit=Number(top[top.length-1-c]);
        const raw=aDigit*bDigit+carry;
        const isTop=c===top.length-1;
        cells.push({aCol:c,aDigit,inCarry:carry,raw,digit:raw%10,outCarry:Math.floor(raw/10),isTop,prefix:String(raw)});
        carry=Math.floor(raw/10);
      }
      const rowVal=Number(top)*bDigit*(10**shift);
      rows.push({shift,bCol:shift,bDigit,cells,rowVal,rowStr:String(rowVal)});
    }
    if(rows.length>=1)return {mode:'vertical',a:top,b:bot,rows};
  }
  const na=+a, parts=[], digits=[...b];
  digits.forEach((ch,i)=>{
    const d=+ch; if(!d)return;
    const placeVal=d*(10**(digits.length-1-i));
    parts.push({key:'p'+i,head:'× '+placeVal,expr:a+' × '+placeVal,val:na*placeVal});
  });
  if(parts.length<=1)return {mode:'array',a,b};
  return {mode:'partial',a,b,rowLabel:a,topLabel:b+' 拆成各位',parts};
}

function buildBinarySub(aRaw,opSym,bRaw,valStr,core){
  const numRe=/^\d+(?:\.\d+)?$/;
  if(!numRe.test(aRaw)||!numRe.test(bRaw)||!numRe.test(valStr))return null;
  const isInt=!aRaw.includes('.')&&!bRaw.includes('.');
  const isPow10=x=>/^(?:10|100|1000)$/.test(x);
  const isDec10=x=>/^0\.(?:1|01|001)$/.test(x);

  if(opSym==='+'||opSym==='-'){
    const valA=core.evaluate(aRaw), valB=core.evaluate(bRaw);
    if(opSym==='-'&&Number(valA.n)*Number(valB.d)<Number(valB.n)*Number(valA.d))return null;
    if(isInt){
      const na=+aRaw, nb=+bRaw;
      if((opSym==='+'&&na<10&&nb<10)||(opSym==='-'&&na<=10&&nb<10)){
        return {kind:'compact',relation:{a:aRaw,b:bRaw,op:opSym,val:valStr}};
      }
    }
    const dpA=(aRaw.split('.')[1]||'').length, dpB=(bRaw.split('.')[1]||'').length, dp=Math.max(dpA,dpB);
    const pad=s=>{
      if(!dp)return s;
      const [w,f='']=s.split('.');
      return w+'.'+f.padEnd(dp,'0');
    };
    return {kind:'columns',relation:{a:pad(aRaw),b:pad(bRaw),op:opSym,dp}};
  }

  if(opSym==='×'){
    if(isInt&&+aRaw<=10&&+bRaw<=10){
      return {kind:'compact',relation:{a:aRaw,b:bRaw,op:'×',val:valStr}};
    }
    if(isPow10(bRaw)||isDec10(bRaw)){
      const dir=isPow10(bRaw)?'right':'left';
      const places=isPow10(bRaw)?bRaw.length-1:bRaw.split('.')[1].length;
      return {kind:'multiply',relation:{mode:'scale10',a:aRaw,b:bRaw,op:'×',dir,places}};
    }
    if(isPow10(aRaw)||isDec10(aRaw)){
      const dir=isPow10(aRaw)?'right':'left';
      const places=isPow10(aRaw)?aRaw.length-1:aRaw.split('.')[1].length;
      return {kind:'multiply',relation:{mode:'scale10',a:bRaw,b:aRaw,op:'×',dir,places}};
    }
    if(!isInt){
      const dpA=(aRaw.split('.')[1]||'').length, dpB=(bRaw.split('.')[1]||'').length;
      const intA=String(Number(aRaw.replace('.',''))), intB=String(Number(bRaw.replace('.','')));
      return {kind:'multiply',relation:{mode:'decimal',a:aRaw,b:bRaw,dpA,dpB,intA,intB}};
    }
    return {kind:'multiply',relation:buildVerticalMulRel(aRaw,bRaw)};
  }

  if(opSym==='÷'){
    if(isInt&&+bRaw>0&&+bRaw<=10&&+aRaw%+bRaw===0&&+aRaw/+bRaw<=10){
      return {kind:'compact',relation:{a:aRaw,b:bRaw,op:'÷',val:valStr}};
    }
    if(isPow10(bRaw)||isDec10(bRaw)){
      const dir=isPow10(bRaw)?'left':'right';
      const places=isPow10(bRaw)?bRaw.length-1:bRaw.split('.')[1].length;
      return {kind:'multiply',relation:{mode:'scale10',a:aRaw,b:bRaw,op:'÷',dir,places}};
    }
    if(!isInt){
      const dpB=(bRaw.split('.')[1]||'').length;
      if(dpB>0){
        const factor=10**dpB;
        const newA=core.showNumber(core.evaluate(aRaw+'×'+factor),false);
        const newB=core.showNumber(core.evaluate(bRaw+'×'+factor),false);
        const built=/^\d+$/.test(newB)&&+newB>0?buildDivStages(newA,+newB,true):{digits:newA.replace('.',''),dotAfterDigit:newA.indexOf('.'),stages:[]};
        const stages=built.stages.length&&built.stages.at(-1).rem===0?built.stages:[];
        return {kind:'long-div',relation:{mode:'decimal-shift',a:aRaw,b:bRaw,factor,shift:dpB,newA,newB,divB:+newB,digits:built.digits,dotAfterDigit:built.dotAfterDigit,stages}};
      }
      if(/^\d+$/.test(bRaw)&&+bRaw>0){
        const built=buildDivStages(aRaw,+bRaw,true);
        if(built.stages.length&&built.stages.at(-1).rem===0){
          return {kind:'long-div',relation:{mode:'decimal-dividend',a:aRaw,b:bRaw,divB:+bRaw,digits:built.digits,dotAfterDigit:built.dotAfterDigit,stages:built.stages}};
        }
      }
      return {kind:'compact',relation:{a:aRaw,b:bRaw,op:'÷',val:valStr}};
    }
    if(/^\d+$/.test(aRaw)&&/^\d+$/.test(bRaw)&&+bRaw>0&&+aRaw%+bRaw===0){
      const built=buildDivStages(aRaw,+bRaw,false);
      return {kind:'long-div',relation:{mode:'integer',a:+aRaw,b:+bRaw,divB:+bRaw,quotientOnly:false,digits:built.digits,dotAfterDigit:-1,stages:built.stages}};
    }
    return {kind:'compact',relation:{a:aRaw,b:bRaw,op:'÷',val:valStr}};
  }
  return null;
}

function buildOpsTree(exprText,core,valid){
  const clean=normExpr(exprText).replace(/=\s*\??$/,'').trim();
  const tokens=tokenizeArith(clean);
  if(!tokens||tokens.length<3)return null;
  const ast=parseAST(tokens);
  if(!ast||ast.type!=='op')return null;
  const evalExpr=clean.replace(/\[/g,'(').replace(/\]/g,')').replace(/(\d+\/\d+)/g,'($1)');
  const fullVal=core.evaluate(evalExpr);
  if(!fullVal||!valid(evalExpr))return null;
  const isFrac=tokens.some(t=>t.includes('/'));
  const clone=n=>n.type==='num'?{...n}:{type:'op',op:n.op,left:clone(n.left),right:clone(n.right)};
  let cur=clone(ast);
  const ops=[];
  let stepId=0;
  const depthMap=new Map();
  const annotate=(n,d=0)=>{
    if(n.type==='num')return;
    depthMap.set(n,d);
    annotate(n.left,d+1);annotate(n.right,d+1);
  };
  while(cur.type==='op'){
    depthMap.clear();
    annotate(cur,0);
    const allOps=collectOps(cur,[]);
    const ready=allOps.filter(n=>n.left.type==='num'&&n.right.type==='num');
    if(!ready.length)return null;
    ready.sort((a,b)=>(depthMap.get(b)-depthMap.get(a)));
    const target=ready[0];
    const subExpr=target.left.text+' '+target.op+' '+target.right.text;
    const subVal=core.evaluate('('+target.left.text+')'+target.op+'('+target.right.text+')');
    if(!subVal)return null;
    const valStr=isFrac?core.showNumber(subVal,true):core.showNumber(subVal,false);
    const beforeText=astToStr(cur);
    const hasBrackets=beforeText.includes('(')||beforeText.includes('[');
    const hasMulDiv=allOps.some(o=>o.op==='×'||o.op==='÷');
    const hasAddSub=allOps.some(o=>o.op==='+'||o.op==='-');
    const needPick=allOps.length>1&&(hasBrackets||(hasMulDiv&&hasAddSub));
    const choices=[[subExpr,subExpr]];
    const mistakes={};
    if(needPick){
      const dTarget=depthMap.get(target);
      for(const other of allOps){
        if(other===target)continue;
        // Skip sibling ready nodes at the same bracket depth (e.g. (4+15) and (11-5) are both valid first!)
        if(other.left.type==='num'&&other.right.type==='num'&&depthMap.get(other)===dTarget)continue;
        const lbl=(other.left.type==='num'?other.left.text:'…')+' '+other.op+' '+(other.right.type==='num'?other.right.text:'…');
        if(other.left.type==='num'&&other.right.type==='num'&&!choices.some(([v])=>v===lbl)){
          choices.push([lbl,lbl]);
          mistakes[lbl]=hasBrackets?'有括號要先算括號裏面的部分！':(target.op==='×'||target.op==='÷')&&(other.op==='+'||other.op==='-')?'先乘除，後加減！':'同級運算要由左至右計算！';
        }else if(choices.length<2){
          const leftLeaf=n=>n.type==='num'?n.text:leftLeaf(n.left);
          const rightLeaf=n=>n.type==='num'?n.text:rightLeaf(n.right);
          const fake=rightLeaf(other.left)+' '+other.op+' '+leftLeaf(other.right);
          if(fake&&!fake.includes('undefined')&&!choices.some(([v])=>v===fake)){
            choices.push([fake,fake]);
            mistakes[fake]=hasBrackets?'有括號要先算括號裏面的部分！':(target.op==='×'||target.op==='÷')&&(other.op==='+'||other.op==='-')?'先乘除，後加減！':'同級運算要由左至右計算！';
          }
        }
        if(choices.length>=3)break;
      }
    }
    const reason=hasBrackets?'有括號要先算括號裏面的運算。':(target.op==='×'||target.op==='÷')?'先乘除，後加減。':'同級運算由左至右計算。';
    let fracRule=null;
    if(isFrac&&(target.left.text.includes('/')||target.right.text.includes('/'))){
      if(target.op==='÷'&&target.right.text.includes('/')){
        const [rn,rd]=target.right.text.split('/');
        fracRule={ask:'除以分數 '+target.right.text+'，要怎樣轉成乘法？',accept:'recip',tip:'除以一個分數等於乘以它的倒數。',example:'例如 ÷ 2/3 等於 × 3/2。',why:'把分數除法轉為乘倒數。',mistakes:{direct:'分數除法不能直接相除，要乘以除數的倒數！'},choices:[['recip','乘以倒數 '+rd+'/'+rn],['direct','直接把分子除以分子']]};
      }else if(target.op==='÷'){
        fracRule={ask:'分數除以整數 '+target.right.text+'，等於乘以幾分之一？',accept:'recip',tip:'除以整數等於乘以它的倒數。',example:'例如 ÷ 3 等於 × 1/3。',why:'整數的倒數是 1 除以該整數。',mistakes:{direct:'不能直接乘整數，要乘以它的倒數！'},choices:[['recip','乘以 1/'+target.right.text],['direct','直接乘以 '+target.right.text]]};
      }else if(target.op==='×'){
        fracRule={ask:'分數相乘時，分子和分母怎樣算？',accept:'mul_both',tip:'分子乘分子、分母乘分母，能約分先約分。',example:'例如 2/3 × 3/4 = 6/12 = 1/2。',why:'分數乘法不需要通分，分子分母各自相乘即可。',mistakes:{通分:'分數乘法不需要通分，直接分子乘分子、分母乘分母！'},choices:[['mul_both','分子乘分子、分母乘分母（先約分）'],['通分','必須先通分才能相乘']]};
      }else if(target.left.text.includes('/')&&target.right.text.includes('/')){
        const d1=target.left.text.split('/')[1], d2=target.right.text.split('/')[1];
        if(d1===d2){
          fracRule={ask:'同分母分數加減，分母 '+d1+' 要改變嗎？',accept:'keep',tip:'每份大小一樣，只把分子相加或相減。',example:'例如 1/5 + 2/5 = 3/5，分母維持 5。',why:'分母不變，分子相加減。',mistakes:{change:'分母代表每份大小，同分母加減時分母不變！'},choices:[['keep','分母不變，只加減分子'],['change','把分母也相加減']]};
        }else{
          fracRule={ask:'異分母分數加減，第一步要先做甚麼？',accept:'lcd',tip:'找兩個分母的公倍數通分。',example:'例如 1/2 和 1/3，先通分成同分母。',why:'先通分使每份一樣大，才可加減分子。',mistakes:{direct:'分母不同每份大小不一樣，不能直接加減分子分母！'},choices:[['lcd','先通分，令每份大小相同'],['direct','分子、分母各自直接相加減']]};
        }
      }
    }
    const sub=!isFrac?buildBinarySub(target.left.text,target.op,target.right.text,valStr,core):null;
    ops.push({id:stepId,beforeText,a:target.left.text,b:target.right.text,op:target.op,subExpr,val:valStr,sub,choices,correctChoice:subExpr,reason,mistakes,fracRule,pickKey:'pick_'+stepId,valKey:'val_'+stepId,ruleKey:'rule_'+stepId});
    stepId++;
    const replace=n=>{
      if(n===target)return {type:'num',text:valStr};
      if(n.type==='op'){n.left=replace(n.left);n.right=replace(n.right);}
      return n;
    };
    cur=replace(cur);
  }
  if(!ops.length)return null;
  const finalText=ops.at(-1).beforeText;
  if(ops.length===1&&ops[0].choices.length<=1&&!ops[0].fracRule)return null;
  return {kind:'ops-tree',relation:{ops,finalText,isFrac,expression:evalExpr}};
}

export function understandArith({text,verify},core){
  const raw=text.trim();
  const valid=exp=>!!core.evaluate(exp)&&(!verify||verify(exp));
  const make=(kind,relation)=>({version:1,kind,text:raw,relation,givens:[],unknown:{}});
  const clean=normExpr(raw);

  // 1. Conversions (分數擴分、約分、互化、小數/百分數/分數互化)
  // 1a. Expand: 2/5 = ?/15
  const mExp=clean.match(/^(\d+)\/(\d+)\s*=\s*\?\/(\d+)$/);
  if(mExp){
    const num=+mExp[1], den=+mExp[2], targetDen=+mExp[3];
    if(den>0&&targetDen>den&&targetDen%den===0){
      const factor=targetDen/den;
      if(valid(num+'/'+den)||valid(String(num*factor)))
        return make('convert',{mode:'expand',num,den,targetDen,factor,expression:num+'/'+den});
    }
  }
  // 1b. Reduce: 3/12 = ?/?（最簡分數）
  const mRed=clean.match(/^(\d+)\/(\d+)\s*=\s*\?\/\?(?:（最簡分數）|\(最簡分數\))?$/);
  if(mRed){
    const num=+mRed[1], den=+mRed[2], factor=gcd(num,den);
    if(den>0&&factor>1&&valid(num+'/'+den))
      return make('convert',{mode:'reduce',num,den,factor,expression:num+'/'+den});
  }
  // 1c. Improper to mixed: 21/6 = ? ?/6
  const mI2M=clean.match(/^(\d+)\/(\d+)\s*=\s*\?\s+\?\/(\d+)$/);
  if(mI2M){
    const num=+mI2M[1], den=+mI2M[2];
    if(den>0&&num>den&&valid(num+'/'+den))
      return make('convert',{mode:'improper-to-mixed',num,den,fromText:num+'/'+den,toTemplate:'？ ？/'+den,expression:num+'/'+den});
  }
  // 1d. Mixed to improper: 1 4/5 = ?/?
  const mM2I=clean.match(/^(\d+)\s+(\d+)\/(\d+)\s*=\s*\?\/\?$/);
  if(mM2I){
    const whole=+mM2I[1], num=+mM2I[2], den=+mM2I[3];
    if(den>0&&valid((whole*den+num)+'/'+den))
      return make('convert',{mode:'mixed-to-improper',whole,num,den,fromText:whole+' '+num+'/'+den,toTemplate:'？/？',expression:(whole*den+num)+'/'+den});
  }
  // 1e. Fraction to decimal: 49/25 = ? or 把 3/8 化成小數
  const mF2D=clean.match(/^(?:(?:把|將)\s*)?(\d+)\/(\d+)\s*(?:=\s*\?$|化成小數)/);
  if(mF2D){
    const num=+mF2D[1], den=+mF2D[2];
    if(den>0&&valid(num+'/'+den))
      return make('convert',{mode:'frac-to-dec',title:'分數化小數',num,den,fromText:num+'/'+den,toTemplate:'？（小數）',expression:num+'/'+den});
  }
  // 1f. Decimal to fraction: 0.375 = ?/? or 把 0.375 化成最簡分數是多少？
  const mD2F=clean.match(/^(?:(?:把|將)\s*)?(\d+\.\d+)\s*(?:=\s*\?(?:\/\?|\(最簡分數\))|化成(?:最簡)?分數)/);
  if(mD2F){
    const dec=mD2F[1], dp=dec.split('.')[1].length, pow=10**dp;
    if(valid(dec))
      return make('convert',{mode:'dec-to-frac',title:'小數化分數',dp,pow,fromText:dec,toTemplate:'？/？',expression:dec});
  }
  // 1g. Percent to decimal: 41% = ? or 把 41% 化成小數
  const mP2D=clean.match(/^(?:(?:把|將)\s*)?(\d+(?:\.\d+)?)%\s*(?:=\s*\?|化成小數)/);
  if(mP2D){
    const pv=mP2D[1], exp=pv+'÷100';
    if(valid(exp))
      return make('convert',{mode:'pct-to-dec',title:'百分數化小數',pv,fromText:pv+'%',toTemplate:'？（小數）',expression:exp});
  }
  // 1h. Decimal to percent: 0.06 = ?% or 把 0.06 化成百分數
  const mD2P=clean.match(/^(?:(?:把|將)\s*)?(\d+(?:\.\d+)?)\s*(?:=\s*\?%|化成百分數)/);
  if(mD2P){
    const dec=mD2P[1];
    if(valid(dec+'×100')||valid(dec))
      return make('convert',{mode:'dec-to-pct',title:'小數化百分數',dec,fromText:dec,toTemplate:'？%',expression:dec+'×100'});
  }
  // 1i. Fraction to percent: 1/8 = ?% or 把 3/4 化成百分數
  const mF2P=clean.match(/^(?:(?:把|將)\s*)?(\d+)\/(\d+)\s*(?:=\s*\?%$|化成百分數)/);
  if(mF2P){
    const num=+mF2P[1], den=+mF2P[2];
    if(den>0&&(valid(num+'/'+den+'×100')||valid(num+'/'+den)))
      return make('convert',{mode:'frac-to-pct',title:'分數化百分數',num,den,fromText:num+'/'+den,toTemplate:'？%',expression:num+'/'+den+'×100'});
  }
  // 1j. Percent to fraction: 25% = ?/? or 把 25% 化成最簡分數
  const mP2F=clean.match(/^(?:(?:把|將)\s*)?(\d+(?:\.\d+)?)%\s*(?:=\s*\?\/\?$|化成(?:最簡)?分數)/);
  if(mP2F){
    const pv=mP2F[1], exp=pv+'÷100';
    if(valid(exp))
      return make('convert',{mode:'pct-to-frac',title:'百分數化分數',pv,fromText:pv+'%',toTemplate:'？/？',expression:exp});
  }

  // 2. Algebra Equations (direct OR embedded inside Chinese prompt like "已知 3(x + 5) = 45，求 x。" or "□ + 15 = 42" or "3y − 4 = 11")
  const symTok='(?:[a-zA-Z]|□)';
  const numTok='\\d+(?:\\/\\d+|\\.\\d+)?%?', valExpr=t=>t.endsWith('%')?'('+t.slice(0,-1)+'÷100)':'('+t+')';
  const eqRegex=new RegExp('('+numTok+'\\s*\\(\\s*'+symTok+'\\s*[+-]\\s*'+numTok+'\\s*\\)\\s*=\\s*'+numTok+'|\\d*(?:\\.\\d+|\\/\\d+|%)?\\s*'+symTok+'\\s*[+-]\\s*\\d*(?:\\.\\d+|\\/\\d+|%)?\\s*'+symTok+'\\s*=\\s*'+numTok+'|'+symTok+'\\s*[÷/]\\s*'+numTok+'(?:\\s*[+-]\\s*'+numTok+')?\\s*=\\s*'+numTok+'|\\d*(?:\\.\\d+|\\/\\d+|%)?\\s*(?:×\\s*)?'+symTok+'(?:\\s*[+-]\\s*'+numTok+')?\\s*=\\s*'+numTok+'|'+numTok+'\\s*[+-×]\\s*'+symTok+'\\s*=\\s*'+numTok+')');
  const eqSource=clean.match(eqRegex)?.[1];
  if(eqSource){
    const s=eqSource.replace(/\s+/g,'');
    // 2a. Grouped: a(x ± b) = c (a may be int, decimal, fraction or %)
    const mg=s.match(/^(\d+(?:\/\d+|\.\d+)?%?)\(([a-zA-Z□])([+-])(\d+(?:\/\d+|\.\d+)?%?)\)=(\d+(?:\/\d+|\.\d+)?%?)$/);
    if(mg){
      const outer=mg[1], sym=mg[2], op=mg[3], offset=mg[4], right=mg[5];
      const undo=op==='+'?'-':'+';
      const afterDivR=core.evaluate(valExpr(right)+'÷'+valExpr(outer));
      const expression=valExpr(right)+'÷'+valExpr(outer)+undo+valExpr(offset);
      if(afterDivR&&valid(expression)&&core.evaluate(expression).n>=0n){
        const afterDiv=core.showNumber(afterDivR,right.includes('/')||offset.includes('/')||outer.includes('/'));
        return make('balance',{mode:'grouped',sym,outer,op,offset,right,undo,afterDiv,expression});
      }
    }
    // 2b. Combine like terms: ax ± bx = c
    const mc=s.match(/^(\d*(?:\.\d+|\/\d+|%)?)([a-zA-Z□])([+-])(\d*(?:\.\d+|\/\d+|%)?)([a-zA-Z□])=(\d+(?:\/\d+|\.\d+)?%?)$/);
    if(mc&&mc[2]===mc[5]){
      const k1s=mc[1]||'1', sym=mc[2], op=mc[3], k2s=mc[4]||'1', right=mc[6];
      const combR=core.evaluate(valExpr(k1s)+op+valExpr(k2s));
      const factorStr=combR?core.showNumber(combR,k1s.includes('/')||k2s.includes('/')):'';
      const expression=valExpr(right)+'÷('+factorStr+')';
      if(combR&&combR.n>0n&&valid(expression)&&core.evaluate(expression).n>=0n)
        return make('balance',{mode:'combine',sym,k1:k1s,k2:k2s,op,factor:factorStr,right,expression});
    }
    // 2c. Division with optional offset: x ÷ a [± b] = c
    const md=s.match(/^([a-zA-Z□])[÷/](\d+(?:\.\d+)?)(?:([+-])(\d+(?:\/\d+|\.\d+)?))?=(\d+(?:\/\d+|\.\d+)?)$/);
    if(md){
      const sym=md[1], divisor=md[2], op=md[3]||'', offset=md[4]||'', right=md[5];
      const undo=op==='+'?'-':'+';
      const afterOffR=offset?core.evaluate(valExpr(right)+undo+valExpr(offset)):core.evaluate(valExpr(right));
      const expression=offset?'('+valExpr(right)+undo+valExpr(offset)+')×'+divisor:valExpr(right)+'×'+divisor;
      if(afterOffR&&valid(expression)&&core.evaluate(expression).n>=0n){
        const afterOffset=core.showNumber(afterOffR,right.includes('/')||offset.includes('/'));
        return make('balance',{mode:'div',sym,divisor,op,offset:offset||0,undo,right,afterOffset,expression});
      }
    }
    // 2d. Left-constant forms: b + □ = c, b × □ = c, b − □ = c
    const ml=s.match(/^(\d+(?:\/\d+|\.\d+)?%?)([+-×])([a-zA-Z□])=(\d+(?:\/\d+|\.\d+)?%?)$/);
    if(ml){
      const leftC=ml[1], op=ml[2], sym=ml[3], right=ml[4];
      if(op==='+'){
        const expression=valExpr(right)+'-'+valExpr(leftC);
        const res=core.evaluate(expression);
        if(res&&res.n>=0n&&valid(expression))
          return make('balance',{sym,factor:1,op:'+',offset:leftC,right,undo:'-',afterOffset:core.showNumber(res,right.includes('/')||leftC.includes('/')),expression});
      }else if(op==='×'){
        const expression=valExpr(right)+'÷'+valExpr(leftC);
        const res=core.evaluate(expression);
        if(res&&res.n>=0n&&valid(expression))
          return make('balance',{sym,factor:leftC,op:'',offset:0,right,undo:'',afterOffset:right,expression});
      }else if(op==='-'){
        const expression=valExpr(leftC)+'-'+valExpr(right);
        const res=core.evaluate(expression);
        if(res&&res.n>=0n&&valid(expression))
          return make('balance',{mode:'sub-unknown',sym,minuend:leftC,right,expression});
      }
    }
    // 2e. Standard: ax ± b = c (integers, decimals, fractions, %)
    const ms=s.match(/^(\d*(?:\.\d+|\/\d+|%)?)×?([a-zA-Z□])(?:([+-])(\d+(?:\/\d+|\.\d+)?%?))?=(\d+(?:\/\d+|\.\d+)?%?)$/);
    if(ms){
      const factorRaw=ms[1]||'1', sym=ms[2], op=ms[3]||'', offset=ms[4]||'', right=ms[5];
      const factor=factorRaw==='1'?1:factorRaw;
      const undo=op==='+'?'-':'+';
      const afterOffR=offset?core.evaluate(valExpr(right)+undo+valExpr(offset)):core.evaluate(valExpr(right));
      const expression=offset?'('+valExpr(right)+undo+valExpr(offset)+')÷'+valExpr(String(factor)):valExpr(right)+'÷'+valExpr(String(factor));
      if((factor!==1||offset)&&afterOffR&&valid(expression)&&core.evaluate(expression).n>=0n){
        const isF=right.includes('/')||offset.includes('/')||String(factor).includes('/');
        const afterOffset=core.showNumber(afterOffR,isF);
        return make('balance',{sym,factor,op,offset:offset||0,right,undo,afterOffset,expression});
      }
    }
  }

  // Only pure arithmetic expressions below (no Chinese sentences except standard calculation prefixes or "(只寫商)" / "(用最簡分數作答)")
  const quotientOnly=/\(只寫商\)/.test(clean);
  const strippedLead=clean
    .replace(/^(?:請)?(?:計算|算出|求|填上)(?:下列|以下|這道|這條|正確的|含括號|兩位數|三位數|小數|分數|加減|乘除)?(?:各)?(?:[一-龥]{0,10})?(?:算式|乘法|除法|加法|減法|混合)?(?:並填上[一-龥]{0,6})?(?:的)?(?:計算結果|結果|答案|得數|乘積|商|值)?[：:。.\s]*/,'')
    .replace(/\(只寫商\)/g,'')
    .replace(/\([^()]*作答\)/g,'')
    .replace(/[。.]?\s*$/,'')
    .replace(/=\s*(?:_+|\?|？|□)?\s*$/,'')
    .trim();
  const exprOnly=strippedLead;
  if(/[一-龥]/.test(exprOnly))return null;
  const compact=exprOnly.replace(/\s+/g,'');

  // 3. 2-operand Integer or Decimal Addition / Subtraction -> columns
  const mCol=compact.match(/^(\d+(?:\.\d+)?)([+-])(\d+(?:\.\d+)?)$/);
  if(mCol&&valid(compact)){
    const [,aRaw,op,bRaw]=mCol;
    const valA=core.evaluate(aRaw), valB=core.evaluate(bRaw);
    if(op==='-'&&Number(valA.n)*Number(valB.d)<Number(valB.n)*Number(valA.d))return null;
    const dpA=(aRaw.split('.')[1]||'').length, dpB=(bRaw.split('.')[1]||'').length, dp=Math.max(dpA,dpB);
    const pad=s=>{
      if(!dp)return s;
      const [w,f='']=s.split('.');
      return w+'.'+f.padEnd(dp,'0');
    };
    return make('columns',{a:pad(aRaw),b:pad(bRaw),op,dp,expression:compact});
  }

  // 4. 2-operand Fractions (+/-) -> fractions visual bar model (both heterogeneous & same-denominator, plus 1 - a/b!)
  const mWholeFrac=compact.match(/^1-(\d+\/\d+)$/);
  if(mWholeFrac){
    const [n,e]=mWholeFrac[1].split('/').map(Number);
    if(e>n&&n>0&&e<=20&&valid(compact)){
      return make('fractions',{m:e,d:e,n,e,common:e,op:'-',whole1:true,expression:compact});
    }
  }
  const mFrac=compact.match(/^(\d+\/\d+)([+-])(\d+\/\d+)$/);
  if(mFrac){
    const [m,d]=mFrac[1].split('/').map(Number), [n,e]=mFrac[3].split('/').map(Number), op=mFrac[2];
    const common=d*e/gcd(d,e);
    if(d>=m&&m>0&&e>=n&&n>0&&common<=120&&valid(compact)&&core.evaluate(compact).n>=0n){
      return make('fractions',{m,d,n,e,common,op,expression:compact});
    }
    const tree=buildOpsTree(exprOnly,core,valid);
    if(tree)return make(tree.kind,tree.relation);
  }

  // 5. 2-operand Multiplication -> multiply
  const mMul=compact.match(/^(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?)$/);
  if(mMul&&valid(compact)){
    const [,a,b]=mMul;
    const isPow10=x=>/^(?:10|100|1000)$/.test(x);
    const isDec10=x=>/^0\.(?:1|01|001)$/.test(x);
    if(isPow10(b)||isDec10(b)){
      const dir=isPow10(b)?'right':'left';
      const places=isPow10(b)?b.length-1:b.split('.')[1].length;
      return make('multiply',{mode:'scale10',a,b,op:'×',dir,places,expression:compact});
    }
    if(isPow10(a)||isDec10(a)){
      const dir=isPow10(a)?'right':'left';
      const places=isPow10(a)?a.length-1:a.split('.')[1].length;
      return make('multiply',{mode:'scale10',a:b,b:a,op:'×',dir,places,expression:compact});
    }
    if(a.includes('.')||b.includes('.')){
      const dpA=(a.split('.')[1]||'').length, dpB=(b.split('.')[1]||'').length;
      const intA=String(Number(a.replace('.',''))), intB=String(Number(b.replace('.','')));
      return make('multiply',{mode:'decimal',a,b,dpA,dpB,intA,intB,expression:compact});
    }
    const na=+a, nb=+b;
    if(na<=10&&nb<=10)return make('multiply',{mode:'array',a,b,expression:compact});
    // Vertical column multiplication (直式乘法: 高位乘數優先補零、直接填每步乘積並自動記進位)
    const top=a.length>=b.length?a:b, bot=a.length>=b.length?b:a;
    if(bot.length<=2){
      const rows=[];
      // HK teaching order: tens multiplier row FIRST (with 0-padding), then ones multiplier row SECOND!
      for(let shift=bot.length-1;shift>=0;shift--){
        const bDigit=Number(bot[bot.length-1-shift]);
        if(bDigit===0)continue;
        let carry=0;
        const cells=[];
        for(let c=0;c<top.length;c++){
          const aDigit=Number(top[top.length-1-c]);
          const raw=aDigit*bDigit+carry;
          const isTop=c===top.length-1;
          cells.push({aCol:c,aDigit,inCarry:carry,raw,digit:raw%10,outCarry:Math.floor(raw/10),isTop,prefix:String(raw)});
          carry=Math.floor(raw/10);
        }
        const rowVal=Number(top)*bDigit*(10**shift);
        rows.push({shift,bCol:shift,bDigit,cells,rowVal,rowStr:String(rowVal)});
      }
      if(rows.length>=1){
        return make('multiply',{mode:'vertical',a:top,b:bot,rows,expression:compact});
      }
    }
    // Fallback for 3+ digit × 3+ digit: partial products
    const parts=[];
    const digits=[...b];
    digits.forEach((ch,i)=>{
      const d=+ch; if(!d)return;
      const placeVal=d*(10**(digits.length-1-i));
      parts.push({key:'p'+i,head:'× '+placeVal,expr:a+' × '+placeVal,val:na*placeVal});
    });
    if(parts.length<=1)return make('multiply',{mode:'array',a,b,expression:compact});
    return make('multiply',{mode:'partial',a,b,rowLabel:a,topLabel:b+' 拆成各位',parts,expression:compact});
  }

  // 6. 2-operand Division -> long-div (or scale10)
  const mDiv=compact.match(/^(\d+(?:\.\d+)?)÷(\d+(?:\.\d+)?)$/);
  if(mDiv){
    const [,a,b]=mDiv;
    const isPow10=x=>/^(?:10|100|1000)$/.test(x);
    const isDec10=x=>/^0\.(?:1|01|001)$/.test(x);
    if((isPow10(b)||isDec10(b))&&!quotientOnly&&valid(compact)){
      const dir=isPow10(b)?'left':'right';
      const places=isPow10(b)?b.length-1:b.split('.')[1].length;
      return make('multiply',{mode:'scale10',a,b,op:'÷',dir,places,expression:compact});
    }
    if((a.includes('.')||b.includes('.'))&&!quotientOnly&&valid(compact)){
      const dpB=(b.split('.')[1]||'').length;
      if(dpB>0){
        const factor=10**dpB;
        const newA=core.showNumber(core.evaluate(a+'×'+factor),false);
        const newB=core.showNumber(core.evaluate(b+'×'+factor),false);
        const built=/^\d+$/.test(newB)&&+newB>0?buildDivStages(newA,+newB,true):{digits:newA.replace('.',''),dotAfterDigit:newA.indexOf('.'),stages:[]};
        return make('long-div',{mode:'decimal-shift',a,b,factor,shift:dpB,newA,newB,divB:+newB,digits:built.digits,dotAfterDigit:built.dotAfterDigit,stages:built.stages,expression:compact});
      }
      // Decimal dividend, integer divisor -> align decimal point + full vertical long division!
      const built=/^\d+$/.test(b)&&+b>0?buildDivStages(a,+b,true):{digits:a.replace('.',''),dotAfterDigit:a.indexOf('.'),stages:[]};
      return make('long-div',{mode:'decimal-dividend',a,b,divB:+b,digits:built.digits,dotAfterDigit:built.dotAfterDigit,stages:built.stages,expression:compact});
    }
    if(/^\d+$/.test(a)&&/^\d+$/.test(b)&&+b>0){
      const na=+a, nb=+b, qTotal=Math.floor(na/nb), remTotal=na%nb;
      const ok=quotientOnly?valid(String(qTotal)):(remTotal===0&&valid(compact));
      if(ok&&qTotal>=0){
        const built=buildDivStages(a,nb,false);
        return make('long-div',{mode:'integer',a:na,b:nb,divB:nb,quotientOnly,digits:built.digits,dotAfterDigit:-1,stages:built.stages,expression:quotientOnly?String(qTotal):compact});
      }
    }
  }

  // 7. Multi-operand or fraction arithmetic -> ops-tree
  const tree=buildOpsTree(exprOnly,core,valid);
  if(tree)return make(tree.kind,tree.relation);

  return null;
}
