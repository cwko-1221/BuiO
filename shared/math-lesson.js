/* Local, verifiable drawing plans. No model code runs in the page. */
(function (root) {
  function lesson(text, en = false) {
    const say = (zh, english) => en ? english : zh;
    const step = (formula, zh, english) => ({ formula, caption: say(zh, english) });
    const pair = (first, second) => ({ first, methods: { guide: second } });
    const s = text.replace(/[−－]/g, '-').replace(/\s*[(（](只寫商|quotient only)[)）]/i, '').trim();
    const simple = s.match(/^(\d+)\s*([+×÷-])\s*(\d+)$/);
    if (simple) {
      const [, left, op, right] = simple, a = +left, b = +right;
      if (op === '+' || op === '-') {
        const plus = op === '+', x = a % 10, y = b % 10;
        const borrow = !plus && x < y, carry = plus && x + y >= 10;
        const first = borrow ? step(x+'<'+y, '看看個位，夠減嗎？', 'Compare the ones. Can you subtract without regrouping?')
          : step(x + op + y + '=?', '個位對個位，先看最右邊兩個數字。', 'Line up the ones. Start with the two digits on the right.');
        if (a < 10 && b < 10) return pair(
          step(s + '=?', plus ? '把第一個數放在心裏，再向前數。' : '由第一個數開始，向後數。', plus ? 'Start at the first number and count up.' : 'Start at the first number and count back.'),
          step(b > 1 ? a + op + '1' + op + (b - 1) + '=?' : s + '=?', '把第二個數拆成小步，一步一步數。', 'Take the second number in small steps.'));
        const column = borrow
          ? step((10 + x) + '-' + y + '=?', '個位不夠減，向十位借 1 個十。十位記得少 1。', 'Trade one ten for ten ones. Reduce the tens by one.')
          : carry ? step(x + '+' + y + '=10+?', '滿十就把 1 進到十位，個位還剩多少？', 'Carry one ten. How many ones remain?')
          : step(Math.floor(a / 10) % 10 + op + Math.floor(b / 10) % 10 + '=?', '寫下個位，再算十位。', 'Write the ones, then work on the tens.');
        const methods = { column };
        if (b >= 10 && y) methods.split = step(a + op + (b-y) + op + y + '=?', '也可以把第二個數拆開，先算整十，再算個位。', 'Split the second number. Work with the tens first, then the ones.');
        return { first, methods };
      }
      if (op === '×') {
        const n = b >= 10 ? (b % 10 ? b - b % 10 : b / 2) : Math.floor(b / 2);
        const first = step(s + '=?', '看看第二個數，可以拆成哪兩組？', 'How could you split the second factor into two groups?');
        const methods = { split: step(a + '×' + n + '+' + a + '×' + (b-n), '分開乘，再把兩個積加起來。', 'Multiply each group, then add the products.') };
        if (b > 1 && b <= 5) methods.repeat = step(Array(b).fill(a).join('+'), '每組一樣多，試試重複相加。', 'Each group is the same size. Try repeated addition.');
        if (b > 5 && b < 10) methods.round = step(a + '×10-' + a + '×' + (10-b), '先算十組，再減去多算的組數。', 'Start with ten groups, then subtract the extra groups.');
        return { first, methods };
      }
      if (b) {
        const first = step(b + '×?≤' + a, '把除法反過來想，最多可以放多少完整組？', 'Think in groups. How many whole groups fit?');
        const methods = { check: step(a + '-' + b + '×?<' + b, '用原數減去完整組的總數，餘數要由 0 到比除數小。', 'Subtract the groups. The remainder must be zero or positive and smaller than the divisor.') };
        if (a >= b * 10) methods.split = step(a + '-' + b + '×10=?', '先取走十組，再看看剩下的數可以分多少組。', 'Take out ten groups. How many more fit in the rest?');
        return { first, methods };
      }
    }
    if (/[xX□]/.test(s)) return pair(step('?+3=8', '想像等號兩邊是一個平衡的天秤。', 'Think of the two sides as a balanced scale.'),
      step('?=8-3', '示例中兩邊同減 3，讓未知數單獨留在一邊。', 'Subtract three from both sides to isolate the unknown.'));
    if (s.includes('%')) return pair(step('1%=1/100', '百分之一就是一百份中的一份。', 'One percent means one part out of a hundred.'),
      step('25%=25/100=0.25', '示例用分母 100 連起百分數、分數和小數。', 'Example: a denominator of 100 links percentages, fractions and decimals.'));
    if (/最簡分數/.test(s) && !s.includes('/')) return pair(step('0.3=3/10','先數小數點後有多少位。','Count the decimal places first.'),
      step('0.30=30/100','一位小數用十分之，兩位用百分之，最後約簡。','Use tenths or hundredths, then simplify.'));
    if (s.includes('/')) {
      if (s.includes('÷')) return pair(step('2/3÷1/4','示例中，先找出除數。','In this example, find the divisor.'),
        step('2/3×4/1','把除數上下倒轉，再把除法改為乘法。','Multiply by the reciprocal of the divisor.'));
      if (s.includes('×')) return pair(step('2/3×1/4','分數相乘，先看看能否約簡。','Look for common factors before multiplying.'),
        step('(2×1)/(3×4)','分子乘分子，分母乘分母。','Multiply the numerators and the denominators separately.'));
      if (/[+-]/.test(s) && !/[×÷]/.test(s)) return pair(step('1/2=2/4', '先檢查分母。不同時，先通分。', 'Check the denominators. Make them equal first.'),
        step('2/4+1/4=?/4', '示例中每份一樣大，只需加減分子。最後記得約簡。', 'With equal parts, add or subtract the numerators. Simplify at the end.'));
      return pair(step('1/2=2/4', '分子、分母同乘或同除一個非零數，大小不變。', 'Scale both parts by the same nonzero number to keep the value.'),
        step('3/2=1+1/2', '看示例，分子除以分母，商是整數部分，餘數放在分子。', 'Example: divide the numerator by the denominator. The remainder goes on top.'));
    }
    const inner = s.match(/\(([^()]+)\)/)?.[1];
    const run = inner || s;
    const part = run.match(/\d+(?:\.\d+)?\s*[×÷]\s*\d+(?:\.\d+)?/) || run.match(/\d+(?:\.\d+)?\s*[+-]\s*\d+(?:\.\d+)?/);
    if (part && part[0] !== s && !s.includes('=')) return pair(
      step(part[0] + '=?', inner ? '先算最裏面的括號。' : '先乘除，後加減。同級由左到右。', inner ? 'Start inside the innermost brackets.' : 'Multiply and divide before adding and subtracting. Work left to right within each level.'),
      step(s.replace(part[0], '?'), '把剛才算到的數放回問號位置，再看下一個運算。', 'Put your result in the gap. Which operation comes next?'));
    if (s.includes('÷')) return pair(step('3.6÷0.2', '示例中，先把除數變成整數。', 'Example: turn the divisor into a whole number.'),
      step('36÷2=?', '兩個數同乘 10，商不變。', 'Multiply both numbers by ten to keep the quotient.'));
    if (s.includes('×')) return pair(step('1.2×0.3', '示例中，先不看小數點。', 'Example: ignore the decimal points first.'),
      step('12×3÷100', '兩個因數共有兩位小數，積要從右數回兩位。', 'Two decimal places in total means two places in the product.'));
    return pair(step('1.2=1.20', '小數末尾補零，數值不變。', 'Adding trailing zeros preserves the value.'),
      step('1.20+0.03=?', '示例中，先對齊小數點，再從最右邊算起。', 'Line up the decimal points. Start on the right.'));
  }
  // Anchor to the original tokens, never to the transformed calculation.
  lesson.drill=function(text,en=false){
    const step=(quote,caption,formula='')=>({target:0,quote,caption,formula,action:quote?'circle':'write'});
    const s=text.trim().replace(/\s*[(（](只寫商|quotient only)[)）]/i,'');

    const mixed=s.match(/^(\d+)\s+(\d+)\/(\d+)\s*=\s*\?\/\?/);
    if(mixed){
      const [,w,n,d]=mixed;
      return [step(w,en?'How many parts are in each whole?':'每個整數有幾個這樣的小份？',w+'×'+d+'=?'),
        step(n+'/'+d,en?'Include the extra parts. Keep the denominator.':'再算上零餘的部分，分母不變。','(?+'+n+')/'+d)];
    }
    const like=s.match(/^([\d.]+)[xX]\s*([+−-])\s*([\d.]+)[xX]\s*=\s*([\d.]+)$/);
    if(like)return [step(like[3]+'x',en?'How many copies of x remain?':'同樣的未知數合併後，還有幾個 x？',like[1]+like[2].replace('−','-')+like[3]+'=?'),
      step(like[4],en?'Divide both sides by that number.':'等式兩邊同除以剛才算出的數。',like[4]+'÷?=?')];
    const numbers=s.match(/\d+(?:\.\d+)?(?:\/\d+)?/g)||[];
    const [a,b]=numbers;
    const old=lesson(text,en);
    const original=[old.first,Object.values(old.methods)[0]];
    if(en||!a)return original.map(r=>step('',r.caption,r.formula));
    if(/[xX□]/.test(s)){
      const m=s.match(/^([\d.]*%?)\s*[xX□]\s*([+−-])\s*([\d.]+)\s*=\s*([\d.]+)$/);
      if(m){
        const [,k,op,c,total]=m,undo=op==='+'?'-':'+';
        const plan=[step(s.match(/[+−-]\s*[\d.]+/)[0],'要把未知數那一項單獨留下，等號兩邊要同時做哪個運算？'),
          step(total,'先在右邊做相反運算，算出左邊那一項的值。',total+undo+c+'=?')];
        if(k)plan.push(step(k,'未知數乘了這個數。兩邊同除以甚麼，才能留下未知數？','('+total+undo+c+')÷'+k+'=?'));
        return plan;
      }
    }
    if(s.includes('=')){
      if(/=\s*\?\s*%/.test(s))return [step(a,'把 1 看成 100%，這個小數佔百分之幾？'),step('%','先乘 100，再寫上百分號。',a+'×100=?')];
      if(s.includes('%'))return [step(a+'%','百分數的分母是多少？',a+'/100'),step('最簡分數','分子和分母可以同除以哪個最大的數？')];
      if(s.includes('/')){
        const [n,d]=a.split('/');
        if(/=\s*\?\s+\?\//.test(s))return [step(a,'每滿一個分母就有一個整數。能分成幾個完整的組？',n+'÷'+d+'=?'),step(a,'餘數放在分子，分母不變。')];
        if(/最簡/.test(s))return [step(a,'找出分子和分母的最大公因數。'),step(a,'把兩個數同除以它，再檢查還能不能約簡。','('+n+'÷?)/('+d+'÷?)')];
        if(/=\s*\?\//.test(s))return [step(a,'新分母是原分母的幾倍？',b+'÷'+d+'=?'),step(a,'為保持分數大小不變，分子也要乘同一個數。',n+'×?=?')];
        return [step(a,'分數線代表甚麼運算？'),step(a,'分子除以分母，除不盡時在小數點後補零再除。',n+'÷'+d+'=?')];
      }
    }
    if(s.includes('/')){
      const divisor=s.match(/÷\s*(\d+(?:\/\d+)?)/)?.[1];
      if(divisor){
        const [p,q='1']=divisor.split('/');
        return [step('÷','先找除數。遇上整數，可以把它寫成分母是 1 的分數。'),
          step(divisor,'除以這個數，等於乘它的倒數。只把除數的分子和分母對調。','?×'+q+'/'+p)];
      }
      if(s.includes('×'))return [step('×','哪個分子和另一個分母有公因數？先交叉約簡。'),step(b,'剩下的分子相乘，分母相乘。最後還可以約簡嗎？')];
      const denominators=numbers.map(x=>x.split('/')[1]||'1');
      const same=new Set(denominators).size===1;
      const sign=s.match(/[+−-]/)?.[0];
      return [step(a,same?'各份一樣大嗎？比較每個分母。':'先比較所有分母。哪個數能被它們全部整除？'),
        step(sign,same?'分母不變，依次按題目的符號計算分子。':'先通分，再按題目的符號計算分子，最後約簡。',
          same?'?/'+denominators[0]+(sign==='+'?'+':'-')+'?/'+denominators[0]+'=?':'')];
    }
    const symbols=s.match(/[+−×÷-]/g)||[];
    if(symbols.length>1){
      const first=original[0].formula.split('=')[0];
      return [step(s.includes(first)?first:symbols[0],original[0].caption,original[0].formula),
        step('',original[1].caption,original[1].formula)];
    }
    const op=symbols[0];
    if(op==='÷'&&(s.includes('.')||(!/只寫商|quotient only/i.test(text)&&+a%+b!==0))){
      const places=(b.split('.')[1]||'').length;
      return [step(b,places?'除數有幾位小數？兩個數的小數點要一起向右移幾位？':'先看除數。整數部分不夠除，就在商寫 0 和小數點。'),
        step(a,places?'把除數變成整數後再除，商不變。':'在被除數的小數點後逐個補零，繼續除。',places?'('+a+'×'+10**places+')÷'+b.replace('.','').replace(/^0+/,'')+'=?':s+'=?')];
    }
    if(s.includes('.')){
      if(op==='×')return [step(b,'先不看小數點，把兩個因數當作整數乘。'),step(a,'兩個因數合共有幾位小數？積要從右邊數回相同位數。',s+'=?')];
      return [step(a,'先對齊小數點，想想每個數位代表多少。'),step(b,'小數位較少的一個可在末尾補零，再從最右邊算起。',s+'=?')];
    }
    return original.map((row,i)=>step(op==='÷'||op==='×'?b:i?b:a,row.caption,row.formula));
  };
  // Work the ones column, leaving the rest of the sum to the pupil.
  lesson.columns = function (text, en = false) {
    const match = text.trim().match(/^([1-9]\d{0,5})\s*([+−-])\s*(0|[1-9]\d{0,5})\s*=?\s*\??$/);
    if (!match) return null;
    const [,a,sign,b] = match, plus = sign === '+';
    const width = Math.max(a.length,b.length);
    if (width < 2 || (!plus && +a < +b)) return null;
    const digits = [...a].reverse().map(Number);
    const x = digits[0], y = +b.at(-1);
    const steps = [];
    function add(zh, english, marks) {
      steps.push({caption:en ? english : zh, marks});
    }
    add('對齊個位','Line up the ones', [{kind:'sum',a,b,sign:plus?'+':'-'}]);
    if (!plus && x < y) {
      let from = 1;
      while (digits[from] === 0) from++;
      const names = ['個','十','百','千','萬','十萬'];
      for (let i=from; i>0; i--) {
        digits[i]--;
        digits[i-1] += 10;
        add('向'+names[i]+'位借 1', 'Borrow '+10**i,
          [{kind:'trade',from:i,left:digits[i],right:digits[i-1]}]);
      }
    }
    const ones = plus ? x+y : digits[0]-y;
    const carry = ones >= 10;
    add(carry ? '滿十進 1' : (digits[0] + (plus?' ＋ ':' − ') + y + ' ＝ ？'),
      carry ? 'Carry one ten' : digits[0]+(plus?' + ':' − ')+y+' = ?',
      [{kind:'ones',digit:ones%10,carry}]);
    add('到你計十位','Your turn: tens', [{kind:'turn'}]);
    return {width,steps};
  };
  lesson.needsConversion=function(attempt,current,reading,sameNumber){
    return Boolean(attempt?.previous && attempt.wrong!=null &&
      sameNumber(String(attempt.wrong),String(reading)) && sameNumber(String(current),String(reading)));
  };
  // A checked numeric expression supplies the dependency order, not a result
  // to show the pupil. Each later operation refers to the previous subtotal.
  lesson.concept=function(text,type,en=false,fallback=true){
    const say=(zh,english)=>en?english:zh;
    const pair=(a,b)=>[a,b].map(caption=>({target:0,caption}));
    if(!en){
      const guided=(a,b,c,d)=>pair(b,d).map((step,i)=>({...step,quote:text.match(i?c:a)?.[0]}));
      if(/個\s*\d+\s*相加/.test(text))return guided(/\d+\s*個/,'畫這麼多個圈，每個圈代表一組。',/\d+\s*相加/,'每圈應有多少點？哪道式表示這些組合起來的數量？');
      if(/只有一條.*對稱/.test(text))return guided(/只有一條/,'留意數目限制。每個圖形都試試不同的摺法。',/對稱軸/,'沿哪條線對摺會完全重疊？還有第二條嗎？');
      if(/非正方形的長方形/.test(text))return guided(/非正方形的長方形/,'畫一個長和闊不同的長方形。',/對稱軸/,'沿橫線、直線和斜線試摺。哪幾種能完全重疊？');
      if(/相鄰的兩條邊長度/.test(text))return guided(/對邊/,'畫一個長方形，先量兩條對邊。',/相鄰的兩條邊/,'題目有沒有說長和闊不同？想想正方形這個特殊情況。');
      if(type==='match'&&/圖形/.test(text))return guided(/圖形名稱|圖形/,'先按相等邊的組數把圖形分組。',/邊和角|性質/,'哪些有四個直角？再核對其餘性質。');
      if(/半徑/.test(text)&&/直徑/.test(text)&&/多少厘米/.test(text)&&!/周長/.test(text)){
        const radius=text.indexOf('半徑')<text.indexOf('直徑');
        return guided(radius?/半徑/:/直徑/,'畫圓，標出圓心和已知的線段。',radius?/直徑/:/半徑/,'一條直徑分成幾段半徑？由已知的長度求另一段，要乘還是除？');
      }
      if(/每日.*變化趨勢/.test(text))return guided(/一星期|每日/,'把日期由左至右排好，每天的氣溫用一點表示。',/變化趨勢/,'怎樣由相鄰的點看出升降？選一種方便比較每天變化的圖。');
      if(/相差/.test(text)&&/\d+ 秒/.test(text))return guided(/\d+ 秒/,'寫下兩個時間，哪一個較長？',/相差/,'畫兩段線，對齊起點。要找多出來的那一段，應該怎樣列式？');
      if(/分針指向/.test(text)&&/時針在/.test(text))return guided(/時針在[^，。]+/,'短針剛走過哪個數字？先寫小時。',/分針指向\s*\d+/,'由 12 起，每大格 5 分鐘。長針走了幾大格？');
      if(/面向/.test(text)&&/向[左右]轉/.test(text))return guided(/面向.{1,3}方/,'畫出方向十字，箭嘴指向起始方向。',/向[左右]轉一個直角/,'把箭嘴按指定方向轉四分之一圈，現在指向哪方？');
      if(/平均分組/.test(text)&&/因數/.test(text))return guided(/平均分組/,'試選一個組數，用總數除以這個組數。',/不可有餘數|因數/,'若每組一樣多，分完可以剩下鉛筆嗎？逐個組數驗算。');
      if(/等長/.test(text)&&/直角/.test(text)&&/三角形/.test(text))return guided(/兩條邊等長|等長/,'按邊長分類，有幾條邊相等？',/直角/,'再按角分類。哪個名稱同時符合兩個條件？');
      if(/對邊/.test(text)&&/四個角/.test(text))return guided(/對邊/,'畫一個長方形，量一量相對的兩條邊。',/四個角/,'用紙角逐一對照四個角，看看是哪一類角。');
      if(/直角/.test(text)&&!/三角|四條|等長|邊和角|轉|垂直|對邊/.test(text))return guided(/長方形|正方形|直角/,'先畫出題中的圖形。用紙角逐一對照每個角。',/直角/,'在吻合的角畫小方記號，再數一數。');
    }
    if(type==='order')return pair(say('先看由大到小，還是由小到大','Which direction is required?'),say('先比最高位，相同再比下一位','Compare from the highest place first.'));
    // When choices are visible, give a construction or check without pointing at an option.
    const cues=[
      [/順數|倒數/,'畫一條數線，標出起點','按方向移動一格','Mark the starting number.','Move one step in the requested direction.'],
      [/[個十百千萬]位數字/,'由右邊個位開始','逐格標上個、十、百…，零也佔一格','Start at the units on the right.','Label each place, including zeros.'],
      [/左端對齊|哪條較長/,'把兩條線的起點對齊','比較另一端的位置','Line up the starts.','Compare the ends.'],
      [/硬幣.*毫/,'看看硬幣上表示數量的字','「毫」和「角」是同一單位','Read the numeral on the coin.','A hou and a jiao are the same unit.'],
      [/左至右|右至左/,'依次畫記號代表每一件物件','看相鄰記號的左右位置','Draw a mark for each item in order.','Check the neighbours.'],
      [/截面.*形狀|截面是甚麼/,'先描出柱體底面的輪廓','想像沿平行於底面的方向切開','Trace the base of the prism or cylinder.','Imagine a slice parallel to that base.'],
      [/罐頭.*(?:形狀|立體|像|平面|曲面)|圓錐|圓柱/,'畫出立體，找頂和底','用手摸一摸，分清平面和曲面','Sketch the top and base.','Distinguish flat and curved surfaces.'],
      [/分針指向/,'看時針剛走過哪個數字','分針由 12 起，每大格數 5 分鐘','Which hour has just passed?','Count in fives from twelve.'],
      [/面向|正北和|指南針/,'畫十字，標上北下南、左西右東','由起始方向找出所問位置','Mark north, south, west and east.','Trace the direction from the starting point.'],
      [/垂直|距離處處相等/,'畫兩條直線，向兩端延長','會相交嗎？如果相交，用紙角對照','Extend both lines.','If they cross, compare with a square corner.'],
      [/城市.*距離/,'想像走完整段路要多久','試用各單位量度，哪個數字方便讀？','Imagine walking the route.','Which unit gives a practical reading?'],
      [/24 小時報時/,'以正午 12 時為起點','下午 1 時至 11 時，把小時加 12，分鐘不變','Start at noon.','Count on the afternoon hours. Keep the minutes.'],
      [/公倍數/,'分兩行順序寫出兩數的正倍數','圈出兩行都有的數，再看題目要求','List both sets of positive multiples.','Mark the common values and check the question.'],
      [/分配性質/,'把其中一個因數拆成和或差','另一個因數要分別乘兩部分','Split one factor into a sum or difference.','Multiply both parts by the other factor.'],
      [/對角線.*剪/,'畫出圖形，連起兩個相對的頂點','分別沿兩邊的輪廓數邊','Connect opposite vertices.','Count sides around each new piece.'],
      [/化成百分數/,'把小數改寫成分數','試把分母變成 100，再看分子','Rewrite as a fraction.','Make the denominator 100 and check the numerator.'],
      [/小數.*分數|\d\.\d+.*化成.*分數/,'數小數點後有幾位，選 10、100 或 1000 作分母','分子和分母同除以最大公因數','Count decimal places to choose the denominator.','Divide both parts by their greatest common factor.'],
      [/乘以\s*10+|除以\s*10+/,'數一數 1 後有幾個零',/除以/.test(text)?'小數點向左移相同位數':'小數點向右移相同位數','Count the zeros after the one.',/除以/.test(text)?'Move the decimal point left.':'Move the decimal point right.'],
      [/分數最|分數.*大小/,'先通分，讓每份一樣大','再比較分子','Use a common denominator.','Compare numerators.'],
      [/全長的\s*\d+\//,'先畫線段表示全長','按分母等分，再取分子指定的份數','Draw the whole length.','Divide by the denominator and take the requested parts.'],
      [/平均分/,'畫出要分給的組數','把總量平分，再用乘法驗算','Draw the groups.','Share equally and check by multiplying.'],
      [/每.*[a-z] 元/i,'用字母代表單價','單價乘數量，再加其他費用','Use a letter for the unit price.','Multiply by the number of items and add other costs.'],
      [/立方厘米.*毫升/,'想像邊長 1 厘米的正方體','這一小格剛好可裝 1 毫升水','Picture a unit cube.','A cubic centimetre holds one millilitre.'],
      [/長方體.*體積/,'長乘闊，數出底層有多少小方塊','再乘層數','Count the cubes in the bottom layer.','Multiply by the number of layers.'],
      [/圓周長|圓面積/,'先分清半徑和直徑',/圓面積/.test(text)?'半徑乘自己，再乘圓周率':'圓周率乘直徑','Distinguish radius and diameter.',/圓面積/.test(text)?'Multiply the radius by itself and by pi.':'Multiply the diameter by pi.'],
      [/變化趨勢.*統計圖/,'把日子順序排開','哪種圖最容易看出升降？','Put the dates in order.','Which graph shows rises and falls clearly?'],
      [/圓心.*字母/,'想像課本上標有半徑的圓','回想半徑在中心那端的字母','Picture a labelled radius.','Recall the letter at its central endpoint.']
    ];
    const cue=cues.find(([pattern])=>pattern.test(text));
    if(cue)return pair(say(cue[1],cue[3]),say(cue[2],cue[4]));
    const both=text.match(/(\d+)\s*的因數.*?(\d+)\s*的倍數/);
    if(both)return pair(say('用 '+both[1]+' 除以候選數，能整除嗎？','Divide '+both[1]+' by each candidate.'),say('留下的數再除以 '+both[2]+'，也要沒有餘數','Divide the survivors by '+both[2]+'. Check for no remainder.'));
    if(/倍數|因數/.test(text))return pair(say('先分清誰是被除數','Which number should be divided?'),/因數/.test(text)?say('用題中指定的數除以候選數，看有沒有餘數','Divide the given number by each candidate. Check the remainder.'):say('逐個除以指定的數，看能否整除','Divide each candidate by the given number.'));
    if(/對稱|重疊|摺疊|對摺/.test(text))return pair(say('試畫一條摺線','Draw a fold line.'),say('沿線對摺，兩邊能完全重疊嗎？','Do both halves match exactly?'));
    if(/圓周上各點|圓周各點/.test(text))return pair(say('在圓內選一點，連到圓周上幾個點','Join an interior point to the ends of a diameter.'),say('再換方向量度，線段都一樣長嗎？','Change direction. Are the lengths still equal?'));
    if(/圓心|直徑|半徑/.test(text))return pair(say('畫圓，標出圓心','Draw a circle and mark its centre.'),say('畫一條穿過圓心的直徑，數數有幾段半徑','How many radii make a diameter?'));
    if(/三角形/.test(text))return pair(say('題目給的是邊長，還是角？','Are you comparing sides or angles?'),/直角|鈍角|銳角|角度|90°|紙張的角/.test(text)?say('用紙角對照，再按角的種類分類','Compare the angle with a square corner.'):say('把一樣長的邊做記號，再數有幾條','Mark matching sides and count them.'));
    if(/四條.*邊|四邊.*等長|長方形的邊|對邊長度/.test(text)&&!/直角|角的性質|邊和角/.test(text))return pair(say('畫個草圖，標記一樣長的邊','Sketch and mark matching sides.'),say('要比較對邊，還是全部邊？','Compare opposite sides or all sides?'));
    if(/圖形|方形|直角|邊長|菱形|四邊|梯形/.test(text))return pair(say('畫個草圖，標記相等的邊','Sketch and mark equal sides.'),say('再逐個角用紙角對照，核對所有條件','Check corners and all conditions.'));
    if(/每|個.*相加/.test(text))return pair(say('一組有多少？共有幾組？','How many in one group? How many groups?'),say('畫出每組，想想重複加哪個數','Draw groups. Which number repeats?'));
    if(/還剩|相差|一共|共有|合共/.test(text))return pair(say('把兩個數畫成兩段線','Draw a line segment for each quantity.'),/相差|剩/.test(text)?say('對齊起點，找多出的一段','Align the starts. Find the difference.'):say('把兩段接起來，求全長','Join them to find the total.'));
    if(/分數|\d+\s*\/\s*\d+/.test(text))return pair(say('先看每份大小是否一樣','Are the parts the same size?'),say('把整體分成相同大小的份再比較','Use equal parts before comparing.'));
    if(!fallback)return null;
    if(type==='match')return pair(say('先找每一對必須符合的條件','Find the condition for a match.'),say('配好後，從另一邊倒轉核對','Check each pair in reverse.'));
    if(type==='sort')return pair(say('先看每一欄的分類條件','Read each category rule.'),say('逐項試放，再檢查有沒有例外','Check each item against the rule.'));
    return pair(say('圈出已知資料，想想要求甚麼','Find what is given and what is needed.'),say('把你的選擇代回題目，逐項核對','Test your choice against each condition.'));
  };
  // Only display checked, unsolved expressions. Each question below is
  // attached to a particular operation in that expression.
  function compound(text,exp){
    const steps=[];
    const focus=(pattern,caption,choose,retry,formula='')=>{
      const quote=text.match(pattern)?.[0];
      steps.push({target:0,quote,caption,choose,retry,formula});
    };
    const n=exp.split(/[+×÷()\-]/).filter(Boolean);
    if(!n.length||exp.length>38||!/[一-龥]/.test(text)||/[=＝]/.test(text))return;
    const shape=exp.replace(/\d+(?:\.\d+)?/g,'N');
    const per=/每平方米|每[盒包個層人輛張支套箱]|每/;
    const money=/元|錢/.test(text);
    const groups=()=>focus(per,'每組一樣多，知道組數和每組數量，用 × 還是 ÷ 求總數？','×','畫三個圈，每圈放同樣多的點。要求三圈合起來有多少點。');
    const change=()=>focus(/找回|應找|找多少|剩下|還剩|剩/,'付出的錢包含貨價和找回的錢。知道貨價後，用 ＋ 還是 － 求餘款？','-','如果把貨價也算進餘款，你會拿回比付出時更多的錢嗎？');
    const combine=()=>focus(/一共|總共|合共|另外|還買|和|每張/,'兩項都要計在內。求合計時，用 ＋ 還是 －？','+','兩部分都要算進去。合計會比第一部分多還是少？');
    if(/^\d+\/\d+[+-]\d+\/\d+$/.test(exp)&&/還剩|剩下|合共|一共|共有/.test(text)){
      const op=exp.includes('+')?'+':'-';
      focus(/\d+\s*\/\s*\d+/,'先畫一條長棒表示一個整體。第一個分數要塗多少份？');
      focus(/剪去|用去|倒入|一共|合共|還剩|共有/,'這一部分要跟第一部分合起來，還是取走？選 ＋ 或 －。',op,'畫出第二部分，看看題目要找合計還是剩下的部分。');
      const conversion=lesson.operations(text,exp);
      if(!conversion)return;
      steps.push({target:0,quote:steps[1].quote,caption:'兩個分母相同嗎？先把每份變成一樣大。',formula:exp+'=?'},...conversion.map(r=>r.quote?r:{...r,action:'write'}));
      return steps.every(x=>x.quote||!x.choose)&&steps[0].quote?steps:undefined;
    }
    if(/^N[+-]\(?N×N÷N\)?$/.test(shape)&&n[0]===n[1]&&n[3]==='100'&&text.match(/(\d+(?:\.\d+)?)\s*[%％]/)?.[1]===n[2]){
      focus(/\d+(?:\.\d+)?/,'先找改變前的數量。它代表百分之幾？');
      focus(/\d+(?:\.\d+)?\s*[%％]/,'這個百分率表示改變了多少，還是改變後的總量？先算改變的部分。',null,null,n[0]+'×'+n[2]+'÷100=?');
      focus(/增加|減少|用去|折扣/,'跟原來比較，現在多了還是少了？改變的部分要用 ＋ 還是 －？',exp.includes('+')?'+':'-','畫一條線表示原有量，再試畫出增加或減去的部分。');
    }else if(shape==='N×N+N×N'&&/每小時/.test(text)){
      focus(/(?:前|首)\s*\d+\s*小時/,'先看第一段。知道每小時走多遠和時間，求路程用 × 還是 ÷？','×','把每小時走的路程畫成一段。要接起幾段？');
      focus(/(?:後|接着)\s*\d+\s*小時/,'第二段的時間和速率有變嗎？照樣列出第二道式。',null,null,n[0]+'×'+n[1]+'=?');
      focus(/總距離|全程|一共/,'兩段都走過了，求全程用 ＋ 還是 －？','+','用兩種顏色畫出沿途走過的兩段。');
    }else if(shape==='(N-N×N)÷N'&&/長方形/.test(text)){
      focus(/周長|周界/,'沿長方形走一圈，會經過幾條長和幾條闊？');
      focus(/長是\s*\d+\s*(?:厘米|米)/,'周界扣去兩條長後，餘下的是哪兩條邊？',null,null,n[0]+'-'+n[1]+'×2=?');
      focus(/寬|闊/,'兩條闊一樣長，求一條闊要 × 2 還是 ÷ 2？','÷','把餘下的線段平均分成兩份。');
    }else if(shape==='N-(N-N)'&&/借出/.test(text)){
      focus(/原有/,'先找借出前的數量。');
      focus(/借出/,'借出後，架上的書多了還是少了？用 ＋ 還是 －？','-','書從圖書館到讀者手上，現在要數哪一邊？');
      focus(/新進/,'現在的總數和借出後的數量相差多少？用 ＋ 還是 －？','-','在兩條線段上對齊起點，找多出的一段。',n[1]+'-'+n[2]+'=?');
    }else if(shape==='(N-N)÷N'&&/剩下|倍多/.test(text)){
      focus(/剩下|倍多/,/倍多/.test(text)?'先扣除多出的部分，餘下的是誰的幾倍？':'總數中扣去餘下的部分，得到甚麼數量？');
      focus(/每人|每支|倍/,'要把剛算出的量分組或平分，應該用 × 還是 ÷？','÷','把總量畫成一條長棒，試分成相等的小段。',n[0]+'-'+n[1]+'=?');
    }else if(shape==='N÷N'&&/歲/.test(text)&&/倍/.test(text)){
      focus(/\d+\s*歲/,'誰的年齡已知？畫線段表示他的年齡。');
      focus(/\d+\s*倍/,'已知幾份的總數，要找一份，用 × 還是 ÷？','÷','把較長的線分成相等的幾份，看看一份代表誰的年齡。');
    }else if(shape==='N×N+N'&&/剩下/.test(text)){
      groups();
      focus(/剩下/,'要找原有的錢，花了的和剩下的用 ＋ 還是 －？','+','畫一條棒分成花了和剩下兩部分，哪一段才是原有金額？',n[0]+'×'+n[1]+'=?');
    }else if(/%|％|百分/.test(text)&&shape==='N×N÷N'&&n[2]==='100'&&text.match(/(\d+(?:\.\d+)?)\s*[%％]/)?.[1]===n[1]){
      focus(/\d+(?:\.\d+)?/,'百分率以哪個量為整體？哪個數代表全部？');
      focus(/\d+(?:\.\d+)?\s*[%％]/,'百分之一是把整體平均分成 100 份。求一份，用 × 還是 ÷？','÷','一份應該比整體大還是小？');
      focus(/\d+(?:\.\d+)?\s*[%％]/,'要取這麼多份。由一份求多份，用 × 還是 ÷？','×','每份一樣多，想想怎樣把這些份數合起來。',n[0]+'÷100');
      exp=n[0]+'÷100×'+n[1];
    }else if(/三角形/.test(text)&&/面積|每平方米/.test(text)&&/^N×N÷N(×N)?$/.test(shape)&&n[2]==='2'){
      focus(/底/,'先找底，再找跟這條底垂直的高。');
      focus(/高/,'把兩個相同的三角形拼成平行四邊形。底和高用 × 還是 ÷ 求拼好的面積？','×','把平行四邊形移拼成長方形，每行有多少格？有多少行？');
      focus(/三角形/,'只要其中一個三角形，剛才的面積要 × 2 還是 ÷ 2？','÷','拼好的圖形裏有兩個一樣大的三角形。',n[0]+'×'+n[1]);
      if(n.length===4)focus(/每平方米/,'已知每平方米的數量和面積，求總數用 × 還是 ÷？','×','每一平方米都種同樣多的花苗。面積加倍，花苗要怎樣變？',n[0]+'×'+n[1]+'÷2');
    }else if(/周界|周長/.test(text)&&shape==='(N+N)×N'&&n[2]==='2'&&/長方形/.test(text)){
      focus(/周界|周長/,'用手指沿長方形走一圈。你走過幾條長、幾條闊？');
      focus(/寬|闊/,'先走一條長和一條闊。求這段路，用 ＋ 還是 －？','+','兩條邊接在一起，走完第二條會比只走第一條遠嗎？');
      focus(/長方形/,'對面還有一組相同的長和闊。求兩組要 × 2 還是 ÷ 2？','×','試把剛才的路線再走一次。','('+n[0]+'+'+n[1]+')');
    }else if(/正方形/.test(text)&&/周界|周長/.test(text)&&shape==='N×N'&&n[1]==='4'){
      focus(/邊長/,'先畫正方形，標出一條邊的長度。另幾條邊有多長？');
      focus(/周界|周長/,'繞一圈要走過所有邊。由一條邊求全長，用 × 還是 ÷？','×','把每條邊的長度寫一次，看看同一個數要重複幾次。');
    }else if(money&&/找回|應找|找多少|剩/.test(text)&&['N-(N+N)','N-N×N','N-(N×N+N)'].includes(shape)){
      focus(/付了|帶|付出/,'先找付出的錢或帶來的錢。哪些數字是貨價？');
      if(exp.includes('×'))groups();
      if(exp.includes('+'))combine();
      change();
    }else if(shape==='N×N+N'&&/每/.test(text)&&!/剩|找回/.test(text)){
      focus(/每/,'圈出每組的數量，再找有幾組。');
      groups();combine();
    }else if(shape==='N×N×N'&&/每/.test(text)){
      focus(/底|\d+\s*個書架/,/底/.test(text)?'先找底和相應的高。要求面積，需要用哪兩個數？':'每大組裏有幾小組？先找大組數和每組的小組數。');
      focus(/高|每個書架有\s*\d+\s*層/,'兩個數要用 × 還是 ÷ 求第一步的總量？','×','畫成一行一行的格子，看看每一行有多少格。');
      focus(/每平方米|每層放\s*\d+\s*本/,'再看每一份有多少。求全部，用 × 還是 ÷？','×','把剛算出的數當作組數。',n[0]+'×'+n[1]);
    }else if(shape==='N÷N'&&/平均分|相同|同樣重/.test(text)&&/每|平分/.test(text)&&!/速率/.test(text)){
      focus(/總重量|總數|平均/,'先找總量。要把它分成多少份？');
      focus(/每/,'各份一樣多。由總量求一份要用 × 還是 ÷？','÷','畫出每一份，把總量平均分進去。');
    }else if(shape==='N+N'&&money&&/一共花了/.test(text)){
      focus(/一共花了/,'要找的是支出。帶來的錢也算支出嗎？');
      combine();
    }else return;
    if(!steps.every(x=>x.quote))return;
    steps.push({target:0,quote:text.match(/一共要付|一共花|總共有|總距離|全程|共需要|找回|應找|多少元|剩餘|餘下|現有|新售價|本月有|總共/)?.[0]||steps.at(-1).quote,caption:'在計算紙列式，按剛才的次序計算。答案要用甚麼單位？',formula:exp+'=?'});
    return steps;
  }
  // Compatibility for teacher expressions outside the interactive formats.
  lesson.story=function(text,expression='',verify,wrong=false,en=false){
    if(!en&&expression){
      const exact=expression.replace(/\s/g,'').replace(/[−–]/g,'-').replace(/\*/g,'×').replace(/(×\d+)\/100$/,'$1÷100');
      const guided=compound(text,exact);
      if(guided)return guided;
    }
    if(en||!/[一-龥]/.test(text)||/[/%％=＝×÷]|幾分之|百分之|幾折|[a-z]\s*元/i.test(text))return;
    const nums=[...text.matchAll(/\d+(?:\.\d+)?/g)];
    if(nums.length<2||nums.length>5)return;
    const values=nums.map(m=>m[0]);
    const between=i=>text.slice(i?nums[i-1].index+values[i-1].length:0,nums[i].index);
    const tail=text.slice(nums.at(-1).index+values.at(-1).length);
    const change=/找回|找續|應找|找給|找多少|找換/.test(tail);
    const cost=/一共.*(?:付|花|用了)|共需.*元|總價|合共.*元/.test(tail);
    const remaining=/剩|餘|還有/.test(tail);
    const compare=/相差|多多少|少多少|比.{0,6}[多少]了?幾/.test(tail);
    const cash=/元|蚊|角錢/.test(tail)&&!/(?:多少|幾)\s*[顆粒本支盒個張]|一元硬幣/.test(text);
    const goal=tail.match(/多少小時|多少公里|每人|每班|每組|每件|多少(?:顆|粒|本|個|元|支|盒|瓶|片|枝|人|名|米|張|朵)/)?.[0]||tail.match(/找回|應找|找多少|還剩下|還剩|剩下|相差|一共|共有|合共|現在|總共|多少|幾|面積|＿＿|___/)?.[0];
    if(!goal&&!remaining&&!cost&&!compare)return;
    const action=/送給|交給|分給|給|送出|送了|派出|拿走|取走|用去|用掉|吃掉|吃|賣出|借出|剪去|放入|放上|放了|倒入|買回|買|收到|得到|增加|減少|加入|找到|拿來|拿回|付了|花了|支出/;
    const verb=i=>between(i).match(action)?.[0];
    let exp=String(expression||'').replace(/\s/g,'').replace(/[−–]/g,'-').replace(/\*/g,'×').replace(/\//g,'÷');
    // Unsupported formats only use an expression supplied by the exercise.
    if(!exp||verify&&!verify(exp))return;
    if(!/^\d+(?:\.\d+)?(?:[+\-×÷]\d+(?:\.\d+)?)+$/.test(exp))return;
    const ops=exp.match(/[+\-×÷]/g),parts=exp.split(/[+\-×÷]/);
    if(parts.length!==nums.length||ops.length>1&&/[×÷]/.test(exp))return;
    const order=values.map((v,i)=>i);
    if(parts[0]!==values[0]&&nums.length===2){
      if(ops[0]==='+')parts.reverse();
      else order.reverse();
    }
    if(parts.some((v,i)=>v!==values[order[i]]))return;
    const step=(caption,quote,index,extra={})=>({
      target:0,caption,quote,occurrence:!quote?0:/^\d/.test(quote)?
        nums.filter(n=>n.index<index&&n[0]===quote).length:text.slice(0,index).split(quote).length-1,...extra
    });
    const at=i=>nums[order[i]].index;
    const group=/平均分|平分|每|同樣多|相同/.test(text);
    const area=/面積/.test(text),speed=/每小時|速率/.test(text);
    const total=/一共|合共|共有|總共/.test(tail);
    const first=change?'付了多少元？先找付出的錢。':compare?'哪個數量較大？先寫下來。':
      area?'圈起的數是長、闊、底還是高？在圖上找找看。':
      speed?'這個數表示路程、時間還是速率？看清楚單位。':
      ops[0]==='÷'?'要把哪個總量分開？它的單位是甚麼？':
      ops[0]==='×'?'這是每組的數量，還是組數？試畫一組。':
      cost?'第一項花了多少元？':!verb(1)&&total?'先找第一部分，有多少？':
      cash?'原有多少錢？先記住這個數。':'開始時有多少？先記住這個數。';
    const initial=timesUnit();
    function timesUnit(){return group&&/×|÷/.test(exp)?parts[0]+(text.slice(at(0)+parts[0].length).match(/^\s*(?:個|枝|人|名|盒|本|包|箱|輛|張|粒|瓶|公斤|公里|小時)/)?.[0]||''):parts[0]}
    const steps=[step((wrong?'再讀一次，先別急着計算。':'')+first,initial,at(0))];
    let written=parts[0];
    for(let i=1;i<parts.length;i++){
      const op=ops[i-1],n=parts[i],j=order[i],times=op==='×'||op==='÷';
      let word=j?verb(j):'',ask,retry;
      if(times){
        if(area&&op==='×'&&/平行四邊形/.test(text)){
          word='平行四邊形';ask='沿高剪下三角形，移到另一邊。拼成的長方形要怎樣求面積？';retry='拼好後，長和闊分別對應原圖的底和高。每行有多少格？有多少行？';
        }else if(area&&op==='×'){
          word='面積';ask='每行有幾個小方格？有幾行？求總格數要用哪個運算？';retry='試畫兩行方格。每行一樣多，怎樣把各行合起來？';
        }else if(speed){
          word=goal;const time=/多少小時/.test(tail);ask=time?'全程可以分成幾段每小時走的路程？':op==='÷'?'把全程平均分到每小時，怎樣求一小時走的路程？':'每小時走同樣遠，怎樣計算幾小時的總路程？';retry=time?'畫線表示全程，每走一小時做一個記號。要數的是幾段。':'畫線表示全程，每一段代表一小時走的路程。';
        }else if(group){
          word=text.match(/平均分給\s*\d+\s*[人班組]|平均分|平分|每.{0,2}(?=有|重|坐|裝|售|放|可)|每|同樣多|相同/)?.[0];
          ask='先分清每組有多少、共有幾組。題目要找總數，還是把總數分組？';
          retry='畫幾個圈代表各組。你已有總數要分開，還是要把各組合起來？';
        }else return;
      }else if(change||compare){
        word=goal;ask=change?'付出的錢和價錢之間，哪一部分要找回？':'把兩段線的起點對齊。要找的是全長還是多出來的一段？';
        retry=change?'把付出的錢分成貨價和找回的錢，找回的錢會比付出的多嗎？':'把一樣長的部分遮住，剩下哪一段？';
      }else if(cost){
        word=goal;ask='這 '+n+' 元也是支出。求總支出，要把兩筆錢合起來還是找差額？';retry='在計算紙畫兩張收據。兩張都要付款，總支出會怎樣變？';
      }else if(word){
        const transfer=/給|送/.test(word),buy=/買/.test(word);
        const unit=text.slice(at(i)+n.length).match(/^\s*(公斤|厘米|公升|[顆粒個本支盒張元米塊包枝隻朵條枚])/);
        const amount=n+(unit?' '+unit[1]:'');
        const owner=text.match(/^(小[一-龥])(?:原本|本來|原先|原)?有/)?.[1];
        const subject=owner&&tail.includes(owner)||owner&&/現在[他她]有/.test(tail)?owner:'題目問的人';
        ask='看「'+word+'」。'+(transfer?'這 '+amount+' 是誰給誰的？'+subject+'手上多了還是少了？':
          buy&&cash?'花了 '+amount+'，手上的錢多了還是少了？':
          buy?'買回 '+amount+'，物品多了還是少了？':
          '這 '+amount+' 要算進去，還是從原來的數量拿走？');
        retry=transfer?'畫一條箭嘴，由送出的人指向收到的人。你要計的是哪一邊？':
          buy?'畫兩欄，左邊放物品，右邊放錢。買東西後，題目要你看哪一欄？':
          '用小圓點代表物件。這一步要添上圓點，還是劃去一些？';
      }else if(total&&op==='+'){
        word=goal;ask='這兩部分合起來，會比其中一部分多還是少？';retry='試用兩堆圓點表示兩部分，題目要計哪一堆？';
      }else if(remaining&&op==='-'){
        word=between(i).endsWith('和 ' )||between(i).endsWith('和')?text.slice(text.lastIndexOf('和',at(i)),at(i)+n.length+(text.slice(at(i)+n.length).match(/^\s*元/)?.[0].length||0)):n;ask='這 '+n+' 是收入還是支出？剩下的數量會怎樣變？';retry='把用去的部分劃掉，還要把它算在餘下的數量裏嗎？';
      }else return;
      const pos=word===goal?text.lastIndexOf(word):times?text.indexOf(word):text.lastIndexOf(word,at(i));
      steps.push(step(ask+(times?' 用 × 還是 ÷？':' 用 ＋ 還是 －？'),word||n,word?pos:at(i),
        {choose:op,retry,formula:written}));
      written+=op+n;
    }
    steps.push(step('按「等我試吓」後，在計算紙列式。'+(ops.length>1?'由左至右逐步算，再檢查每一步。':'算一算，再看答案的單位。'),goal||parts.at(-1),goal?text.lastIndexOf(goal):at(parts.length-1),{formula:written+'=?'}));
    return steps;
  };
  lesson.operations=function(text,expression,en=false){
    const s=String(expression||'').replace(/\s/g,'').replace(/[−–]/g,'-').replace(/\*/g,'×');
    const pair=s.match(/^(\d+)\/(\d+)([+-])(\d+)\/(\d+)$/);
    if(pair){
      const [,a,b,op,c,d]=pair;
      const gcd=(x,y)=>y?gcd(y,x%y):x;
      const common=b*d/gcd(+b,+d);
      if(!common||common>9999)return;
      const steps=[];
      for(const [p,q] of [[a,b],[c,d]])if(+q!==common)steps.push({target:0,quote:p+'/'+q,
        caption:en?'Scale both by '+common/q:'分子、分母同乘 '+common/q,formula:p+'/'+q+'=?/'+common});
      steps.push({target:0,caption:en?'Combine numerators, then simplify.':(op==='+'?'分子相加':'分子相減')+'，分母不變，再約簡',formula:'?/'+common+op+'?/'+common+'=?/'+common});
      return steps;
    }
    if(!s||s.length>100||!/^[\d.()+×÷-]+$/.test(s))return;
    const tokens=s.match(/\d+(?:\.\d+)?|[()+×÷-]/g);
    if(!tokens || tokens.join('')!==s)return;
    const ops=[],say=(zh,english)=>en?english:zh;
    let pos=0;
    function parse(rank=0){
      let node=tokens[pos++];
      if(node==='('){node=parse();if(tokens[pos++]!==')')throw Error();}
      else if(!node||!/^\d/.test(node))throw Error();
      while(pos<tokens.length){
        const op=tokens[pos],p='×÷'.includes(op)?2:'+-'.includes(op)?1:0;
        if(p<=rank)break;
        pos++;
        const right=parse(p);
        ops.push({op,a:node,b:right});
        node='?';
      }
      return node;
    }
    try{parse();}catch{return;}
    if(!ops.length||ops.length>5||pos!==tokens.length)return;
    const perimeter=/周界|周長/.test(text), area=!perimeter && /面積|花圃|地磚|鋪滿|每平方米/.test(text);
    const triangle=/三角形/.test(text);
    const steps=ops.map(({op,a,b},i)=>{
      const quote=[a,b].find(x=>x!=='?'&&text.includes(x))||'';
      const missing=a==='?'||b==='?';
      let caption={
        '+':say('把兩部分合起來','Combine the two parts.'),
        '-':say('從原有數量扣去用掉的部分','Subtract the part removed.'),
        '×':say('把組數和每組數量相乘','Multiply the size and number of groups.'),
        '÷':say('想想要平均分成幾份','How many equal shares?')
      }[op];
      if(missing)caption={
        '+':say('把上一步的結果和另一項相加','Add the previous subtotal.'),
        '-':a==='?'?say('用上一步的結果再減','Subtract from the previous amount.'):say('用總數減去剛算出的部分','Subtract the subtotal from the total.'),
        '×':say('用上一步的數量再乘','Multiply the previous result.'),
        '÷':say('把上一步的數量平均分','Divide the previous result equally.')
      }[op];
      if(!i&&op==='-'&&/還剩|剩下/.test(text)&&ops[1]?.op==='÷')caption=say('從總數扣去剩下的部分','Subtract the remainder from the total.');
      if(!i&&op==='-'&&/倍多/.test(text))caption=say('先扣去多出的部分','Remove the extra part first.');
      if(perimeter && op==='+' && !i)caption=say('先加一條長和一條闊','Add one length and one width.');
      if(perimeter && op==='×' && b==='2')caption=missing?say('對邊相等，有兩組長和闊','There are two equal pairs.'):say('先算兩條相同的邊','Find the two equal sides.');
      if(perimeter && op==='×' && b==='4')caption=say('正方形四邊一樣長','All four sides are equal.');
      if(/%|百分/.test(text)&&op==='×'&&ops[i+1]?.op==='÷'&&ops[i+1].b==='100')caption=say('先乘百分號前的數，下一步再除以 100','Multiply by the number before %, then divide by 100.');
      if(/%|百分/.test(text)&&i===ops.length-1&&b==='?'&&['+','-'].includes(op))caption=op==='+'?say('原數加上增加量','Add the increase to the original.'):say('原數減去減少量','Subtract the decrease from the original.');
      if(area && !i && op==='×')caption=triangle||/平行四邊形/.test(text)?say('先把底乘相應的高','Multiply base by perpendicular height.'):say('長乘闊，先找面積','Multiply length by width.');
      if(triangle&&op==='÷'&&b==='2')caption=say('三角形佔平行四邊形的一半','Take half the parallelogram.');
      if(/速率|每小時|每分鐘/.test(text)){
        if(op==='×')caption=say('速率乘時間，算這段路程','Find distance using speed times time.');
        if(op==='÷')caption=/多少小時|多少分鐘|需時/.test(text)?say('路程除以速率，求時間','Distance divided by speed gives time.'):say('路程除以時間，求速率','Distance divided by time gives speed.');
      }
      if(a==='?'&&b==='?')caption=say('用剛才兩個結果繼續算','Combine the two previous results.');
      if(/%|百分/.test(text)&&op==='÷'&&b==='100')caption=say('百分數以一百為分母','Per cent means per hundred.');
      if(op==='-' && /相差|多多少|少多少/.test(text))caption=say('較大數減較小數','Subtract the smaller quantity.');
      return {target:0,quote,caption,formula:a+op+b+'=?'};
    });
    if(steps.length===1)steps.unshift({target:0,quote:steps[0].quote,caption:say('這個數代表甚麼？單位是甚麼？','What does this quantity measure?')});
    return steps;
  };
  lesson.reasoning=function(text,en=false,attempt=null,expression=''){
    const say=(zh,english)=>en?english:zh;
    const step=(caption,formula='',quote='')=>({caption,formula,quote,target:0});
    const s=text.normalize('NFKC').replace(/[−–]/g,'-');
    const legs=s.match(/(?:雞.{0,6}兔|兔.{0,6}雞).{0,8}?(\d{1,3})\s*隻[^。]*?(\d{1,4})\s*(?:隻|條)?腳/);
    if(legs && !/鴨|狗|貓|羊|牛/.test(s)){
      const n=+legs[1], goal=+legs[2];
      if(n<3 || goal%2 || goal<2*n || goal>4*n)return;
      // Choose a deliberately non-solving trial; preserve the total head count.
      let rabbits=Math.floor(n/2);
      const guess=Number(attempt);
      if(Number.isInteger(guess)&&guess>0&&guess<n){
        if(/兔.{0,4}(多少|幾)隻/.test(s))rabbits=guess;
        else if(/雞.{0,4}(多少|幾)隻/.test(s))rabbits=n-guess;
      }
      if(2*n+2*rabbits===goal) rabbits++;
      const hens=n-rabbits, a=rabbits*4,b=hens*2,high=a+b>goal;
      const trial={hens,rabbits};
      return [
        step(say('共 '+n+' 隻。雞有 2 隻腳，兔有 4 隻腳',n+' animals. Chicken: 2 legs. Rabbit: 4 legs.'),'',legs[1]),
        {...step(say('試放 '+rabbits+' 隻兔，有幾隻腳？','Try '+rabbits+' rabbits. Count their legs.'),rabbits+'×4='+a,'兔'),trial,group:'rabbits'},
        {...step(say('餘下 '+hens+' 隻雞，數埋雞腳','That leaves '+hens+' chickens. Count their legs.'),hens+'×2='+b,'雞'),trial,group:'hens'},
        {...step(say('目標 '+goal+' 隻腳，試算'+(high?'多':'少')+'了 '+Math.abs(a+b-goal)+' 隻','Target '+goal+'. '+Math.abs(a+b-goal)+(high?' too many':' too few')+' legs.'),a+'+'+b+'='+(a+b),legs[2]),trial},
        {...step(high?say('把一隻兔換成雞，腳數會少幾多？','Swap one rabbit for a chicken. How many fewer legs?'):say('把一隻雞換成兔，腳數會多幾多？','Swap a chicken for a rabbit. How many more legs?'),'4-2=?',legs[2]),trial,group:high?'rabbits':'hens'}
      ];
    }
    const grouped=s.match(/(?:^|[^\d.])([2-9]\d?)\s*×?\s*\(\s*x\s*([+-])\s*(\d+)\s*\)\s*=\s*(\d+)(?![\d.×÷+-])/i);
    if(grouped){
      const [,factor,sign,offset,total]=grouped;
      const op=sign==='+'?'-':'+';
      return [step(say('先把括號看成一組','Treat the brackets as one group.'),'',grouped[0].trim()),
        step(say('等式兩邊先除以 '+factor,'Divide both sides by '+factor+'.'),total+'÷'+factor+'=?',total),
        step(say('兩邊再同時'+(op==='-'?'減':'加')+offset,'Undo the operation inside the brackets.'),'?'+op+offset+'=?',grouped[0].match(/[+\-]\s*\d+/)[0])];
    }
    const eq=s.match(/(?:^|[^\d.\-+×÷/])([1-9]\d{0,2})\s*×?\s*([a-zA-Z□])\s*([+-])\s*(\d{1,4})\s*=\s*(\d{1,5})(?![\d.+\-×÷/])/);
    const cost=expression.replace(/\s/g,'').match(/^(\d+)[−-]\((\d+)[*×](\d+)\+(\d+)\)$/);
    if(cost && /剩|餘|找續|找回|找換/.test(s) && cost.slice(1).every(n=>s.includes(n))){
      const [,budget,count,price,extra]=cost;
      return [
        step(say('同一款貨品，數量乘單價','Multiply quantity by price.'),count+'×'+price+'=?',price),
        step(say('加上另一項，算總支出','Add the other cost.'),'?+'+extra+'=?',extra),
        step(say('原有金額減去總支出','Subtract total spending from the budget.'),budget+'-?=?',budget)
      ];
    }
    if(eq){
      const [,factor,x,sign,offset,total]=eq,op=sign==='+'?'-':'+';
      const value=+total+(op==='-'?-offset:+offset);
      if(value<0 || +factor===1 || value%factor)return;
      return [step(say('先找最後加減的數','Find the last addition or subtraction.'),'',eq[0].match(/[+\-]\s*\d+/)[0]),
        step(say('等式兩邊同時'+(op==='-'?'減':'加')+' '+offset,(op==='-'?'Subtract ':'Add ')+offset+' on both sides.'),total+op+offset+'=?',total),
        step(say('兩邊再除以 '+factor+'，求 '+x,'Divide both sides by '+factor+'.'),'?÷'+factor+'=?',eq[0].match(/\d+\s*×?\s*[a-zA-Z□]/)[0])];
    }
  };
  if (typeof module === 'object' && module.exports) module.exports = lesson;
  else root.mathLesson = lesson;
})(globalThis);
