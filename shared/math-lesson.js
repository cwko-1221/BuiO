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
  lesson.concept=function(text,type,en=false){
    const say=(zh,english)=>en?english:zh;
    const pair=(a,b)=>[a,b].map(caption=>({target:0,caption}));
    if(type==='order')return pair(say('先看由大到小，還是由小到大','Which direction is required?'),say('先比最高位，相同再比下一位','Compare from the highest place first.'));
    // When choices are visible, give a construction or check without pointing at an option.
    const cues=[
      [/順數|倒數/,'畫一條數線，標出起點','按方向移動一格','Mark the starting number.','Move one step in the requested direction.'],
      [/[個十百千萬]位數字/,'由右邊個位開始','逐格標上個、十、百…，零也佔一格','Start at the units on the right.','Label each place, including zeros.'],
      [/左端對齊|哪條較長/,'把兩條線的起點對齊','比較另一端的位置','Line up the starts.','Compare the ends.'],
      [/硬幣.*毫/,'看看硬幣上表示數量的字','「毫」和「角」是同一單位','Read the numeral on the coin.','A hou and a jiao are the same unit.'],
      [/左至右|右至左/,'依次畫記號代表每一件物件','看相鄰記號的左右位置','Draw a mark for each item in order.','Check the neighbours.'],
      [/截面.*形狀|截面是甚麼/,'先描出柱體底面的輪廓','想像沿平行於底面的方向切開','Trace the base of the prism or cylinder.','Imagine a slice parallel to that base.'],
      [/罐頭|圓錐|圓柱/,'畫出立體，找頂和底','用手摸一摸，分清平面和曲面','Sketch the top and base.','Distinguish flat and curved surfaces.'],
      [/分針指向/,'看時針剛走過哪個數字','分針由 12 起，每大格數 5 分鐘','Which hour has just passed?','Count in fives from twelve.'],
      [/面向|正北和|指南針/,'畫十字，標上北下南、左西右東','由起始方向找出所問位置','Mark north, south, west and east.','Trace the direction from the starting point.'],
      [/垂直|距離處處相等/,'畫兩條直線，向兩端延長','會相交嗎？如果相交，用紙角對照','Extend both lines.','If they cross, compare with a square corner.'],
      [/城市.*距離/,'想像走完整段路要多久','試用各單位量度，哪個數字方便讀？','Imagine walking the route.','Which unit gives a practical reading?'],
      [/24 小時報時/,'以正午 12 時為起點','向後數午後經過的時數，分鐘不變','Start at noon.','Count on the afternoon hours. Keep the minutes.'],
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
    if(type==='match')return pair(say('先找每一對必須符合的條件','Find the condition for a match.'),say('配好後，從另一邊倒轉核對','Check each pair in reverse.'));
    if(type==='sort')return pair(say('先看每一欄的分類條件','Read each category rule.'),say('逐項試放，再檢查有沒有例外','Check each item against the rule.'));
    return pair(say('圈出已知資料，想想要求甚麼','Find what is given and what is needed.'),say('把你的選擇代回題目，逐項核對','Test your choice against each condition.'));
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
        step(say('兩邊再同時'+(op==='-'?'減':'加')+offset,'Undo the operation inside the brackets.'),'?'+op+offset+'=?',offset)];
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
      return [step(say('先找最後加減的數','Find the last addition or subtraction.'),'',sign+' '+offset),
        step(say('等式兩邊同時'+(op==='-'?'減':'加')+' '+offset,(op==='-'?'Subtract ':'Add ')+offset+' on both sides.'),total+op+offset+'=?',total),
        step(say('兩邊再除以 '+factor+'，求 '+x,'Divide both sides by '+factor+'.'),value+'÷'+factor+'=?',factor+x)];
    }
  };
  if (typeof module === 'object' && module.exports) module.exports = lesson;
  else root.mathLesson = lesson;
})(globalThis);
