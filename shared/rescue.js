(function () {
  'use strict';
  // Each path is one continuous pen stroke in a 32 by 50 writing cell.
  const ink = {
    0:['M21 3C-1 -2 -3 47 14 48S37 5 21 3'],
    1:['M6 14L18 3L14 47'],
    2:['M4 14C8 -4 36 0 26 18Q22 26 2 46L28 45'],
    3:['M5 9C24 -7 40 14 14 23C40 19 26 60 2 43'],
    4:['M19 2L2 32L30 31','M24 13L21 48'],
    5:['M29 3H9L5 23C37 5 33 59 3 44'],
    6:['M26 3C4 13 -6 52 16 48C34 44 32 14 6 26'],
    7:['M3 5L31 3Q13 31 10 48'],
    8:['M17 23C-9 9 22 -6 28 9C32 23 1 26 3 39C6 55 34 48 27 33L17 23'],
    9:['M26 20C9 36 -4 16 12 5C39 -7 23 38 9 48'],
    '+':['M2 25H30','M17 10L15 40'], '-':['M2 25H30'], '=':['M2 18H30','M2 32H30'],
    '×':['M4 12L28 38','M30 12L3 39'], '÷':['M16 10v1','M1 25H31','M16 39v1'],
    '?':['M4 12C7 -3 32 0 28 14C26 23 14 21 14 33','M13 46v1'],
    '<':['M29 9L3 25L27 39'], '≤':['M29 7L3 21L27 34','M3 44H28'],
    '.':['M12 46v1'], '/':['M29 2L2 49'], '%':['M29 2L2 49','M9 5a5 6 0 1 0 .1 0','M24 33a5 6 0 1 0 .1 0'],
    '(':['M23 0Q0 25 20 50'], ')':['M10 0Q32 25 9 50'], '[':['M24 1H9V49H24'], ']':['M9 1H24V49H9']
  };
  function prepare(formula) {
    const chars = [...formula.replace(/\s/g,'')];
    const scale = Math.min(2.65, 1140 / (chars.length * 42));
    const lines = [];
    let length = 0;
    chars.forEach((char,i) => {
      for (const d of ink[char] || ink['?']) {
        const path = document.createElementNS('http://www.w3.org/2000/svg','path');
        path.setAttribute('d',d);
        const size = path.getTotalLength();
        lines.push({path, size, x:(i-chars.length/2)*42+5, start:length, colour:/[0-9.]/.test(char)?'#12568b':'#ba481e'});
        length += size + 9;
      }
    });
    return { scale, lines, length };
  }
  function columnPlan(board, at) {
    const blue = '#15598c', red = '#c3441b', green = '#087065';
    const lines = [], gap = 78, x = col => (board.width/2-col)*gap;
    let length = 0, offset = 0;
    function stroke(d, left, y, colour, zoom = 1) {
      const path = document.createElementNS('http://www.w3.org/2000/svg','path');
      path.setAttribute('d',d);
      const size = path.getTotalLength();
      lines.push({path,size,x:left,y,zoom,colour,start:length});
      length += size + 12;
    }
    function number(value, centre, y, colour, zoom = 1) {
      const chars = [...String(value)];
      chars.forEach((c,i) => ink[c].forEach(d => stroke(d,centre+((i-(chars.length-1)/2)*38-16)*zoom,y,colour,zoom)));
    }
    for (let i=0;i<=at;i++) {
      if (i === at) offset = length;
      for (const m of board.steps[i].marks) {
        if (m.kind === 'sum') {
          const row = (s,y) => [...s].forEach((n,k)=>number(n,x(s.length-1-k),y,blue));
          row(m.a,68);
          number(m.sign,x(board.width),131,red);
          row(m.b,131);
          stroke('M0 0h'+(gap*board.width+62),x(board.width)-31,193,blue);
        } else if (m.kind === 'trade') {
          const left = x(m.from), right = x(m.from-1);
          if (i === 1) stroke('M-22 51L22 -2',left,68,red);
          else lines.push({clear:left,start:length});
          number(m.left,left,13,red,.82);
          stroke('M0 0Q16 -19 33 0 M32 -10L33 0L23 -1',left+17,34,red,.88);
          stroke('M-22 51L22 -2',right,68,red);
          number(m.right,right,13,red,.82);
        } else if (m.kind === 'ones') {
          length += 130;
          number(m.digit,x(0),207,green);
          if (m.carry) number(1,x(1),13,red,.82);
        } else number('?',x(1),207,red);
      }
    }
    return {lines, scale:2, offset, length:length-offset, column:true, focus:x(at===board.steps.length-1?1:0)};
  }
  function draw(ctx, plan, fraction) {
    ctx.clearRect(0,0,1200,ctx.canvas.height);
    ctx.save();
    ctx.translate(600,plan.column?0:90);
    ctx.scale(plan.scale,plan.scale);
    if (plan.column) {
      ctx.fillStyle='#d7eee6';
      ctx.beginPath();
      ctx.roundRect(plan.focus-34,4,68,260,15);
      ctx.fill();
    } else ctx.translate(0,-25);
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    for (const {path,size,x,y=0,zoom=1,start,colour,clear} of plan.lines) {
      const n = (plan.offset || 0) + fraction * plan.length - start;
      if (n < 0) break;
      if (clear !== undefined) { ctx.clearRect(clear-32,5,64,55); continue; }
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(zoom,zoom);
      ctx.strokeStyle = colour;
      ctx.setLineDash([Math.max(.01,Math.min(n,size)),size+1]);
      ctx.stroke(new Path2D(path.getAttribute('d')));
      if (n < size) {
        const {x:px,y} = path.getPointAtLength(n);
        ctx.translate(px,y);
        ctx.rotate(.6);
        ctx.fillStyle='#efab29';
        ctx.fillRect(-5,-32,10,25);
        ctx.fillStyle='#4b3421';
        ctx.fill(new Path2D('M-5 -7H5L0 0Z'));
        ctx.fillStyle='#d66257';
        ctx.fillRect(-5,-38,10,6);
      }
      ctx.restore();
    }
    ctx.restore();
  }


  const subject = document.currentScript.dataset.subject;
  const en = window.BuiI18n?.isEnglish;
  const say = (zh, english) => en ? english : zh;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const host = document.createElement('div');
  host.id = 'buio-rescue';
  host.hidden = true;
  host.innerHTML = '<button type="button" class="launch" aria-expanded="false" aria-controls="rescue-note"></button>' +
    '<div class="show" hidden><svg aria-hidden="true"><ellipse/><path/></svg>' +
    '<section id="rescue-note"><header><strong></strong><button type="button" class="close">×</button></header>' +
    '<p role="status"></p><canvas width="1200" height="180" role="img"></canvas>' +
    '<footer><button type="button" class="again"></button><button type="button" class="next"></button></footer></section></div>';
  document.body.append(host);
  let panel;
  const find = sel => host.querySelector(sel) || panel?.querySelector(sel);
  const launch = find('.launch'), show = find('.show'), paper = find('canvas');
  panel = find('section');
  const ctx = paper.getContext('2d'), caption = find('p'), ring = find('ellipse'), arrow = find('path');
  const signs=document.createElement('div');
  signs.className='signs';
  signs.hidden=true;
  paper.after(signs);
  function askSign(step){
    signs.replaceChildren();
    signs.hidden=!step.choose;
    find('.next').hidden=!!step.choose;
    if(!step.choose)return;
    for(const op of ('+-'.includes(step.choose)?'+-':'×÷')){
      const button=document.createElement('button');
      button.type='button';
      button.textContent=op==='-'?'−':op;
      button.onclick=()=>{
        if(steps?.[index]!==step)return;
        if(op===step.choose)return advance();
        caption.innerHTML = fmtFracHtml(step.retry+' 再選一次。');
        layout();
      };
      signs.append(button);
    }
  }
  const trial=document.createElement('div');
  trial.className='trial';
  trial.hidden=true;
  caption.after(trial);
  function showTrial(step){
    trial.replaceChildren();
    trial.hidden=!step.trial;
    if(!step.trial)return;
    for(const [key,icon,name] of [['rabbits','🐇',say('兔','Rabbits')],['hens','🐓',say('雞','Chickens')]]){
      const row=document.createElement('div'), n=step.trial[key];
      row.textContent=name+' × '+n+'  ';
      row.classList.toggle('focus',key===step.group);
      for(let i=0;i<Math.min(n,6);i++){
        const item=document.createElement('span');
        item.textContent=n>6?'':icon;
        row.append(item);
        if(!reduced && key===step.group)item.animate([{opacity:0,transform:'translateY(-9px)'},{opacity:1,transform:'none'}],{duration:250,delay:250*i,fill:'both'});
      }
      trial.append(row);
    }
  }
  launch.textContent = say('✦ AI救救我','✦ AI Help');
  find('.close').setAttribute('aria-label',say('擦走並關閉','Erase and close'));
  find('.again').textContent = say('重播','Replay');
  const selectors = {
    math: '#question-text[data-exercise]',
    homework: '.question:has([data-check])',
    english: '.spell-stage',
    chinese: '.practice-stage:has(.char-display)'
  };
  const fields = {
    homework: ['h2','.filltext','.readout','.wordbig','.wordmeaning','.qimage, .board img','.qhead .tag',
      '.marktext','.usewords','.bins h4','.pair .left','.how','.option span','.tray:not(.marks)'],
    english: ['.item-hint','.word-row','.tts-btn'],
    chinese: ['.char-display','.jyutping-display','.meaning-display','.tts-btn']
  };
  const escHtml = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtFracHtml = s => escHtml(s).replace(/(?:(\d+)\s+)?(\d+|？|\?)\s*\/\s*(\d+|？|\?)/g, (_, w, n, d) => {
    const f = `<span class="rg-frac"><span class="rg-fn">${n}</span><span class="rg-fd">${d}</span></span>`;
    return w ? `<span class="rg-mixed"><span>${w}</span>${f}</span>` : f;
  });
  function plainText(el) {
    if (!el) return '';
    if (el.dataset?.exercise) return el.dataset.exercise;
    const copy = el.cloneNode(true);
    copy.querySelectorAll('.rg-mixed').forEach(m => {
      const w = m.firstElementChild?.textContent?.trim() || '';
      const f = m.querySelector('.rg-frac');
      const fn = f?.querySelector('.rg-fn')?.textContent?.trim() || '';
      const fd = f?.querySelector('.rg-fd')?.textContent?.trim() || '';
      if (w && fn && fd) m.replaceWith(`${w} ${fn}/${fd}`);
    });
    copy.querySelectorAll('.rg-frac').forEach(f => {
      const fn = f.querySelector('.rg-fn')?.textContent?.trim() || '';
      const fd = f.querySelector('.rg-fd')?.textContent?.trim() || '';
      if (fn && fd) f.replaceWith(`${fn}/${fd}`);
    });
    copy.querySelectorAll('.display-fraction').forEach(f => {
      const fn = f.firstElementChild?.textContent?.trim() || '';
      const fd = f.lastElementChild?.textContent?.trim() || '';
      if (fn && fd) f.replaceWith(`${fn}/${fd}`);
    });
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }
  // Read only visible exercise blocks. Never serialise the page, forms, or answer data.
  function read(root) {
    const blocks = subject === 'math' ? [root] : fields[subject].flatMap(sel => [...root.querySelectorAll(sel)]);
    if (subject === 'homework') blocks.push(...document.querySelectorAll('.passagetext p:has([data-s])'));
    const nodes = blocks.filter(el=>el.getClientRects().length).slice(0,12);
    const texts = nodes.map(el => {
      if (el.dataset.exercise) return el.dataset.exercise.slice(0,600);
      if (el.matches('img')) return '[illustration]';
      if (el.matches('.marktext')) {
        const copy = el.cloneNode(true);
        copy.querySelectorAll('small').forEach(node=>node.remove());
        copy.querySelectorAll('[data-gap]').forEach(node=>node.replaceWith(' ___ '));
        return plainText(copy).slice(0,600);
      }
      if (el.matches('.tray')) return [...el.querySelectorAll('button')].map(btn=>plainText(btn)).join(' / ').slice(0,600);
      if (el.matches('.word-row')) return '_'.repeat(Math.min(60,el.children.length));
      if (el.matches('.filltext')) {
        const copy = el.cloneNode(true);
        copy.querySelectorAll('button,input').forEach(child=>child.replaceWith(' ___ '));
        return plainText(copy).slice(0,600);
      }
      return plainText(el).slice(0,600);
    });
    const picture = nodes.find(el=>el.matches('img'));
    return {nodes,picture,body:{subject,texts,english:!!en,...(subject === 'homework' ? {
      homeworkId:location.hash.slice(1),number:Number(root.querySelector('.qno')?.textContent),
      picture:picture?.getAttribute('src')?.split('/').pop()
    } : {})}};
  }
  // Each cue points to visible material. No answer key is used to choose an option.
  function homeworkGuide(root) {
    const {instrument,exerciseKind} = root.dataset;
    const units = window.BuiHomeworkCore?.UNIT_TASKS;
    if (units && Object.hasOwn(units,instrument)) {
      const svg=root.querySelector('.mathtool[data-major]');
      if (!svg) return null;
      const {large,small,factor,mixed}=units[instrument];
      const {major,minor}=svg.dataset;
      const amount=Math.round(Number(major)*factor);
      const demo=[
        {stage:1,caption:'1 '+large+' = '+factor+' '+small},
        {stage:2,caption:large+' → '+small,formula:major+'×'+factor+'='+(mixed?amount:'?')}
      ];
      if (mixed) demo.push({stage:3,caption:say('同單位，再相加','Add the matching units'),formula:amount+'+'+minor+'=?'});
      return demo.map(step=>({...step,svg}));
    }
    const chart=root.querySelector('[data-chart]');
    const graph=chart?.dataset.chart;
    const prompt=root.querySelector('h2')?.innerText||'';
    if(graph && chart.hasAttribute('data-tool'))return [
      {selector:'.tablebox td',caption:say('先看表格第一個數','Read the first value in the table.')},
      {selector:'[data-axis]:not([data-axis="0"])',caption:say('看看每格代表多少','Check the value per space.')},
      {selector:'[data-category="0"]',caption:say('拖高第一條棒到相應刻度，再逐項做','Drag each bar to the matching height.')}
    ];
    if(graph){
      const labels=[...chart.querySelectorAll('text')];
      const names=[...prompt.matchAll(/「([^」]+)」/g)].map(m=>m[1]);
      const steps=[];
      if(graph==='pie')steps.push({anchor:[...chart.querySelectorAll('[data-sector]')].at(-1)||chart,caption:say('全圓是 100%，減去已知部分','Subtract the known shares from 100%.'),formula:'100'+'-?'.repeat(Math.max(0,chart.querySelectorAll('[data-sector]').length-1))+'=?'});
      if(graph==='icons')steps.push({anchor:labels.at(-1),caption:say('先看一個符號代表多少','Check the picture key.')});
      if(graph==='bar'||graph==='grouped'||graph==='trend'){
        const marks=labels.filter(n=>n.hasAttribute('data-axis'));
        if(marks.length>1)steps.push({anchor:marks[1],caption:say('由 0 起，每小格是多少？','Start at zero. How much per space?')});
      }
      for(const name of names){
        const anchor=labels.find(n=>n.hasAttribute('data-category')&&n.textContent===name.replace('·',''))||labels.find(n=>n.textContent===name);
        if(!anchor)continue;
        const bar=anchor.previousElementSibling;
        const dot=chart.querySelectorAll('[data-dot]')[Number(anchor.dataset.category)];
        const mark=(graph==='bar'||graph==='grouped')?bar:graph==='trend'?dot:null;
        const cue=graph==='pie'?anchor.nextElementSibling?.textContent.includes('?')?say('用剛才求出的份額','Use the share you just found.'):say('對照右邊的百分比','Read the percentage.'):graph==='icons'?say('沿這一行數符號','Count this row.'):say('向左讀刻度','Trace left to the scale.');
        steps.push({anchor,trace:mark,caption:name+' · '+cue});
      }
      if(/相差/.test(prompt))steps.push({target:0,quote:'相差',caption:say('較大讀數減較小讀數','Subtract the smaller reading.'),formula:'?-?=?'});
      else if(/合共/.test(prompt))steps.push({target:0,quote:'合共',caption:say('把剛才兩個讀數相加','Add the two readings.'),formula:'?+?=?'});
      else if(/平均數/.test(prompt))steps.push({target:0,quote:'平均數',caption:say('讀數總和除以項目數','Divide the total by the number of items.')});
      if(steps.length)return steps;
    }
    if(instrument==='fraction'){
      const n=root.querySelectorAll('[data-part]').length;
      const m=prompt.match(/(\d+)\s*\/\s*(\d+)/);
      if(n && m)return [
        {selector:'.mathtool',caption:say('整個圖分成 '+n+' 等份','There are '+n+' equal parts.')},
        {selector:'[data-part="0"]',caption:say('每一份是 1/'+n,'Each part is 1/'+n)},
        {target:0,quote:m[0],caption:+m[2]===n?say('看分子，試逐份塗色','Use the numerator to colour parts.'):say('換成同分母，再按分子塗色','Match the denominator before colouring.'),formula:+m[2]===n?'':m[0]+'=?/'+n}
      ];
    }
    if(instrument==='line'){
      const svg=root.querySelector('[data-parts]'), labels=svg?.querySelectorAll('text');
      if(labels?.length){
        const a=labels[0].textContent,b=labels[labels.length-1].textContent;
        return [{anchor:labels[0],caption:say('起點是 '+a,'Start at '+a)},
          {anchor:labels[labels.length-1],caption:say('全長平均分成 '+svg.dataset.parts+' 格','Divide the span into '+svg.dataset.parts+' spaces.'),formula:'('+b+'-'+a+')÷'+svg.dataset.parts+'=?'},
          {selector:'.mathtool',caption:say('從 '+a+' 起，逐格加到目標數','Count on from '+a+' to the target.')}];
      }
    }
    if(instrument==='clock'){
      if(root.querySelector('[data-tool="clock"]'))return [
        {target:0,caption:say('先用小時按鈕調短針','Set the hour first.')},
        {selector:'[data-guide="minute"]',caption:say('再調長針，每小格一分鐘','Set minutes. One minute per small tick.')}];
      return [
        {selector:'[data-guide="hour"]',caption:say('短針剛到或剛過哪個數？','Which number has the short hand reached?')},
        {selector:'[data-guide="minute"]',caption:say('從 12 數，長針每大格 5 分鐘','Count by fives from twelve.')},
        {selector:'[data-guide="minute"]',caption:say('未滿一大格，每小格再加 1 分鐘','Add one minute per extra tick.')}];
    }
    if(graph==='pie'||graph==='trend'||graph==='icons'){
      const cues={
        pie:[['先對照顏色和類別','Match colours to labels.'],['找出相應百分比','Find their percentages.']],
        trend:[['先找日期','Locate the time.'],['由圓點往左讀數','Trace the dot to the scale.']],
        icons:[['一個符號代表多少？','Check the key.'],['沿同一行數符號','Count across the row.']]
      };
      return cues[graph].map(([zh,english],i)=>({selector:graph==='icons'&&!i?'.mathtool text:last-child':'.mathtool',caption:say(zh,english)}));
    }
    const guide = name => '[data-guide="'+name+'"]';
    const unitCue = [guide('unit'),'先看單位','Check the unit.'];
    const spacing = [guide('ticks'),'數一數，兩長線之間有幾格？','Count the spaces between long marks.'];
    const cues = {
      jug:[unitCue,spacing,[guide('read'),'沿水面找刻度','Follow the water level to the scale.']],
      thermometer:[unitCue,spacing,[guide('read'),'看紅柱頂端','Read the top of the red column.']],
      ruler:[[guide('start'),'記下起點','Note the start.'],[guide('end'),'記下終點','Note the end.'],['.calc','長度 ＝ 終點 − 起點','Length = end − start.']],
      angle:[[guide('start'),'從右邊的 0° 開始','Start at zero on the right.'],[guide('ticks'),'每小格是幾度？','How many degrees per division?'],[guide('read'),'跟橙線讀刻度','Read where the orange ray meets the scale.']],
      clock:[['[data-guide="hour"]','短針看小時','Short hand for hours.'],['[data-guide="minute"]','長針每大格五分鐘','Long hand: five minutes per number.']],
      polygon:[['[data-first-vertex]','由圈住的頂點開始','Start at this vertex.'],['.mathtool polygon','沿邊數，回到起點就停','Count edges until you return to the start.']],
      chart:[['.mathtool text','先看圖表標題','Read the title.'],['.mathtool','看縱軸，每格是多少？','Check the vertical scale.']],
      line:[['.mathtool text','先找起點','Find the start.'],['.mathtool','把全長除以格數','Divide the span by the number of gaps.']],
      fraction:[['.mathtool','先數總共有幾份','Count the equal parts.'],['h2','分子表示要塗多少份','Use the numerator to find the share.']],
      choice:[['h2','找出題目關鍵詞','Find the key words.'],['.options','先排除不合題意的','Eliminate options that do not fit.']],
      multi:[['.tag','可以有多個答案','Several answers may fit.'],['.options','逐項對照題目','Check each option.']],
      fill:[['.filltext','先讀空格前後','Read around the gap.'],['.blank,.slot','填入後再讀一次','Read it again with your word.']],
      sort:[['.bins h4','先看類別名稱','Read the category names.'],['.tray','哪些有相同特點？','What do the items have in common?']],
      match:[['.pair .left','先看左邊的意思','Read the left side.'],['.tray','找意思相配的','Find a matching meaning.']],
      order:[['.tray','找出開頭的線索','Look for a starting clue.'],['.line','順讀一次，通順嗎？','Does the order make sense?']],
      mark:[['h2','要找哪類詞？','Which words are needed?'],['.marktext','逐句找出來','Check one sentence at a time.']],
      fix:[['.marktext','哪個詞讀起來不對？','Which word sounds wrong?'],['.marktext','換一個詞，再讀一次','Try a replacement and reread.']],
      punct:[['.marktext','讀到哪裏要停？','Where do you pause?'],['.marks','想想句子的語氣','Think about the tone.']],
      dictation:[['[data-play]','聽一次，分開每個音','Listen for each sound.'],['.cells,.answer','先寫你聽清楚的部分','Write the sounds you recognise.']],
      listen:[['.options','先看看選項有何不同','Compare the choices first.'],['[data-hear]','留心聽不同的部分','Listen for those differences.']],
      word:[['.wordbig','逐字看部件','Look at the parts of each character.'],['[data-play]','聽一次，再跟讀','Listen, then repeat.']],
      label:[['.board','先看每條線指向哪裏','Follow the label lines.'],['.tray','找出相應名稱','Match each part to a name.']],
      spot:[['h2','找出要看的特徵','What feature should you find?'],['.board','由左到右逐區找','Scan from left to right.']],
      short:[['h2','找出問題的重點','What is being asked?'],['.answer','用自己的話答一句','Answer in your own words.']],
      write:[['h2','先想三個重點','Plan three points.'],['.usewords,.answer,.how','每個重點寫一段','Write a paragraph for each point.']],
      speak:[['.readout,h2','先分句練習','Practise in short phrases.'],['.voice','慢慢說，句尾停一停','Speak slowly and pause.']],
      photo:[['h2','核對要交的內容','Check what to show.'],['.qbody','影齊四角，避開反光','Include all corners. Avoid glare.']],
      calc:[['h2','找已知數量和單位','Find the quantities and units.'],['.calc','要求哪個數量？','What quantity is missing?']]
    };
    const hints = cues[instrument || exerciseKind]?.map(([selector,zh,english])=>({selector,caption:say(zh,english),target:0}));
    const division = Number(root.querySelector('.instrument')?.dataset.division);
    const first = root.querySelector('[data-count-scale="first"]');
    const pointer = root.querySelector('[data-count-scale="pointer"]');
    if (division && first && pointer) {
      const glyph = {scale:'g',jug:'mL',thermometer:'°C',angle:'°',ruler:'cm'}[instrument];
      const start = Number(pointer.dataset.from);
      const n = pointer.querySelectorAll('[data-gap-number]').length;
      const spaces = first.querySelectorAll('[data-gap-number]').length;
      const end = division*spaces;
      const stop = start+n*division;
      const where = {
        scale:say('數到針尖','Count to the pointer'),
        jug:say('數到水面','Count to the water line'),
        thermometer:say('數到紅柱頂端','Count to the red tip'),
        angle:say('數到橙線','Count to the orange ray'),
        ruler:say('終點減起點','End minus start')
      };
      const demo = [
        {count:first,caption:say('0 到 '+end+' '+glyph+'，共 '+spaces+' 小格',spaces+' spaces from 0 to '+end+' '+glyph)},
        {count:first,keep:true,caption:say('每小格 '+division+' '+glyph,division+' '+glyph+' per space'),formula:end+'÷'+spaces+'='+division},
        {count:pointer,caption:instrument==='ruler'?where.ruler:
          say('由 '+start+' '+glyph+' '+where[instrument],where[instrument]+' from '+start+' '+glyph),
          formula:instrument==='ruler'?'?-?=?':[start,...Array(n).fill(division)].join('+')+'=?'}
      ];
      const out = first.ownerSVGElement.dataset.output;
      const conversion = window.BuiHomeworkCore?.CONVERSIONS[instrument+':'+out];
      if (conversion) {
        const {multiplier,divisor} = conversion;
        const unit = multiplier ? '1 '+glyph+' = '+multiplier+' '+out : divisor+' '+glyph+' = 1 '+out;
        const reading = n*division+(instrument==='ruler'?0:start);
        const help=screen?.attempt;
        const current=root.querySelector('.calc input')?.value;
        const same=window.BuiHomeworkCore.sameNumber;
        if(window.mathLesson.needsConversion(help,current,reading,same))
          return [{count:pointer,keep:true,caption:unit,formula:reading+(multiplier?'×'+multiplier:'÷'+divisor)+'=?'}];
      }
      return demo;
    }
    return hints;
  }


  function local(screen) {
    const text = screen.body.texts[0] || '';
    if (subject === 'math' || (/^[\d\s.()+×÷%/=-]+$/.test(text) && /[+×÷-]/.test(text))) {
      return window.mathLesson.drill(text,en);
    }
    if (subject === 'homework') {
      const guide = homeworkGuide(root);
      if (guide) return guide;
    }
    const steps = {
      english: [say('先看提示','Look at the clue.'),say('聽聽第一個音','Listen for the first sound.')],
      chinese: [say('想想這個詞的意思','What does this word mean?'),say('聽聲調，跟住讀','Listen to the tones and repeat.')],
      homework: [say('題目要你做甚麼？','What does the question ask?'),say('找出一個線索','Find one clue.')]
    };
    return steps[subject].map((caption,i)=>({caption,target: i && subject !== 'homework' ? Math.max(0,screen.nodes.findIndex(el=>el.matches('.tts-btn'))) : 0}));
  }

  let root, screen, steps, index, marker, controller, frame, layoutFrame, source;
  function stop() {
    find('svg').querySelectorAll('.continuation').forEach(n=>n.remove());
    marker?.traceLine?.remove();
    cancelAnimationFrame(frame);
    marker?.count?.setAttribute('display','none');
    if (marker?.svg) {
      marker.svg.setAttribute('viewBox','0 0 440 88');
      marker.svg.querySelectorAll('[data-unit-stage]').forEach(g=>g.setAttribute('display','none'));
    }
    show.getAnimations({subtree:true}).forEach(a=>a.cancel());
  }
  const launchLabel=launch.textContent;
  launch.title=say('將這題和畫面上的作答交給 Cloudflare AI 分析','Share this exercise and visible working with Cloudflare AI');
  const quick=document.createElement('button');
  quick.type='button';
  quick.className='quick-demo';
  quick.hidden=true;
  quick.textContent=say('本機示範','Local demo');
  quick.onclick=offline;
  host.append(quick);
  function ready(){
    quick.hidden=true;
    launch.textContent=launchLabel;
    launch.removeAttribute('aria-busy');
  }
  const lessons=new WeakMap();
  let unmount;
  function guided(attempt,allowAi=false){
    if(en||!window.BuiGuide||!window.BuiHomeworkCore||!attempt?.math)return false;
    const heading=subject==='math'?root:root.querySelector('h2')||root.querySelector('.filltext');
    if(!heading)return false;
    const key=attempt.key||root;
    const fillEl=subject==='homework'&&root.dataset.exerciseKind==='fill'?root.querySelector('.filltext'):null;
    let text=plainText(heading);
    if(fillEl&&fillEl!==heading){
      const copy=fillEl.cloneNode(true);
      copy.querySelectorAll('button,input').forEach(ch=>ch.replaceWith(' ___ '));
      text=(text+' '+plainText(copy)).trim();
    }
    const payload={...attempt,text,tool:attempt.tool||root.dataset.instrument||'',exerciseKind:attempt.exerciseKind||root.dataset.exerciseKind||''};
    const q=payload.question;
    if(q&&window.mathLesson?.needsConversion&&q.tick!=null){
      const reading=(q.tick-(q.tool==='ruler'?(q.start||0):0))*q.step;
      payload.conversionReady=allowAi&&window.mathLesson.needsConversion(attempt,root.querySelector('.calc input')?.value,reading,window.BuiHomeworkCore.sameNumber);
    }
    let lesson=lessons.get(key);
    if(lesson?.pending&&!lesson.session.plan.relation.waiting)lesson.pending=false;
    if(lesson&&!!lesson.conversionReady!==!!payload.conversionReady)lesson=null;
    if(!lesson||lesson.wrong!==attempt.wrong||(lesson.session.plan.fromBank?lesson.questionHash!==payload.questionHash:lesson.session.plan.text!==text.trim())){
      const bankSession=payload.storedPlan?.source==='bank'?window.BuiGuide.prepareStored?.(payload,window.BuiHomeworkCore):null;
      const session=bankSession||window.BuiGuide.prepare(payload,window.BuiHomeworkCore)||
        window.BuiGuide.prepareStored?.(payload,window.BuiHomeworkCore);
      if(session){
        lessons.set(key,lesson={session,wrong:attempt.wrong,conversionReady:payload.conversionReady,questionHash:payload.questionHash});
      }else if(allowAi&&window.BuiGuide.prepareOrganizer&&!root.querySelector('.qimage, .board img')&&
        (subject==='math'||['calc','fill','choice'].includes(payload.exerciseKind))&&
        (text.match(/\d+(?:\/\d+|\.\d+)?/g)||[]).length>=2){
        // Tier 3 & 4: mount interactive organizer only for quantitative word problems (>=2 numbers) while asking AI (max 12s)
        const org=window.BuiGuide.prepareOrganizer(payload,window.BuiHomeworkCore,true);
        lessons.set(key,lesson={session:org,wrong:attempt.wrong,pending:true});
        launch.setAttribute('aria-expanded','true');
        unmount=window.BuiGuide.mount(org,heading,reset);
        const aiCtrl=controller=new AbortController();
        const timer=setTimeout(()=>aiCtrl.abort(),12000);
        fetch('/api/ai-chat/screen-hints',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({mode:'understand',subject,texts:[text.slice(0,600)],english:false}),
          signal:aiCtrl.signal
        }).then(r=>r.ok?r.json():null).then(data=>{
          clearTimeout(timer);
          if(aiCtrl.signal.aborted||controller!==aiCtrl)return;
          controller=null;
          const aiSess=data?.understanding&&window.BuiGuide.prepareStored({...payload,understanding:data.understanding},window.BuiHomeworkCore);
          if(aiSess&&org.index===0&&!org.state.selected.length&&org.state.level===1){
            lessons.set(key,{session:aiSess,wrong:attempt.wrong});
            unmount?.();
            unmount=window.BuiGuide.mount(aiSess,heading,reset);
          }else{
            org.plan.relation.waiting=false;org.refresh?.();
          }
        }).catch(()=>{
          clearTimeout(timer);
          if(controller===aiCtrl)controller=null;
          org.plan.relation.waiting=false;org.refresh?.();
        });
        return true;
      }else return false;
    }
    launch.setAttribute('aria-expanded','true');
    unmount=window.BuiGuide.mount(lesson.session,heading,reset);
    return true;
  }
  function dockPanel(open) {
    panel.getAnimations?.().forEach(a => a.cancel());
    panel.style.opacity = '';
    if (open) {
      const card = root?.closest?.('.question, #question-card, .spell-stage, .practice-stage') || root;
      if (card && card.parentNode && panel.previousElementSibling !== card) {
        card.after(panel);
      }
      panel.hidden = false;
      panel.classList.add('rescue-docked');
    } else {
      panel.hidden = true;
      panel.classList.remove('rescue-docked');
      if (panel.parentNode !== show) show.append(panel);
    }
  }
  function reset() {
    unmount?.();unmount=null;
    stop();
    controller?.abort();
    ready();
    controller = marker = screen = steps = null;
    show.hidden = true;
    dockPanel(false);
    launch.setAttribute('aria-expanded','false');
    caption.textContent = '';
    ctx.clearRect(0,0,paper.width,paper.height);
  }
  window.BuiRescue = {reset,review(){
    sync();
    const attempt=root?.requestMathHelp?.(true);
    if(attempt?.wrong!=null&&!unmount)guided(attempt);
  }};
  function erase() {
    stop();
    controller?.abort();
    if (reduced) return reset();
    panel.animate([{opacity:1},{opacity:0}],{duration:320,easing:'ease-out',fill:'both'});
    const wipe = show.animate([{clipPath:'inset(0)'},{clipPath:'inset(0 0 0 100%)'}],{duration:350,easing:'ease-in-out'});
    wipe.onfinish = reset;
  }
  function sync() {
    const next = document.querySelector(selectors[subject]);
    if (root !== next) reset();
    root = next;
    host.hidden = !root?.getClientRects().length;
    if (host.hidden && (screen||unmount)) reset();
    document.body.classList.toggle('has-rescue',!host.hidden);
  }
  const observer = new MutationObserver(sync);
  observer.observe(document.querySelector(subject === 'math' ? '#quiz-state' : subject === 'homework' ? '#app' : '#root'),
    {childList:true,subtree:true,attributes:true,attributeFilter:['style','data-exercise']});
  sync();

  function locate(el,quote,occurrence=0) {
    if (!quote) return el;
    if(/^\d+\s*\/\s*\d+$/.test(quote)){
      const matches=[...el.querySelectorAll('.display-fraction, .rg-frac')].filter(n=>
        (n.firstElementChild?.textContent||'').trim()+'/'+(n.lastElementChild?.textContent||'').trim()===quote.replace(/\s/g,''));
      if(matches[occurrence])return matches[occurrence];
    }
    const normal=s=>s.replace(/[−－–]/g,'-').replace(/（/g,'(').replace(/）/g,')');
    quote=normal(quote);
    const number = /^\d+(?:\.\d+)?$/.test(quote);
    const walk = document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      let at = -1;
      // A cue for 3 must not circle a digit in 23 or 3.5.
      const contents=normal(node.data);
      while ((at = contents.indexOf(quote,at+1)) >= 0) {
        if (number && (/\d\.?$/.test(node.data.slice(0,at)) ||
            /^\.?\d/.test(node.data.slice(at+quote.length)))) continue;
        if (occurrence-- === 0) break;
      }
      if (at < 0) continue;
      const range = new Range();
      range.setStart(node,at);
      range.setEnd(node,at+quote.length);
      return range;
    }
    return el;
  }
  function layout() {
    if (!marker) return;
    const point = marker.point;
    const lines=marker.anchor instanceof Range&&!point?
      [...marker.anchor.getClientRects()].filter(r=>r.width&&r.height):[];
    const r=lines[0]||marker.anchor.getBoundingClientRect();
    const x = r.left + r.width * (point ? point[0]/100 : .5);
    const y = r.top + r.height * (point ? point[1]/100 : .5);
    const rx = point ? 34 : Math.min(innerWidth/2-9,r.width/2+9);
    const ry = point ? 28 : Math.min(80,r.height/2+6);
    const pr = panel.getBoundingClientRect();
    const w = pr.width || panel.offsetWidth, h = pr.height || panel.offsetHeight;
    const docked = panel.classList.contains('rescue-docked');
    let left, top;
    if (docked) {
      panel.style.left = '';
      panel.style.top = '';
      panel.style.bottom = '';
      left = pr.left;
      top = pr.top;
    } else {
      left = Math.max(0, Math.round((innerWidth - w) / 2));
      top = Math.max(Math.round(innerHeight * 0.52), innerHeight - h);
      panel.style.left = left+'px';
      panel.style.top = '';
      panel.style.bottom = '0';
    }
    const below = top >= y, side = false;
    const graphic=root.dataset.instrument && root.querySelector('.mathtool')?.getBoundingClientRect();
    const instrument=graphic && y>=graphic.top && y<=graphic.bottom && graphic;
    const roomUnder = false;
    const visible = !marker.writeOnly && !marker.count && !marker.svg && y+ry>0 && y-ry<innerHeight;
    find('svg').style.visibility = visible ? 'visible':'hidden';
    for (const [attr,v] of Object.entries({cx:x,cy:y,rx,ry})) ring.setAttribute(attr,v);
    // A keyword can straddle a line break on a narrow screen. A single
    // bounding box would surround the unrelated text between its ends.
    find('svg').querySelectorAll('.continuation').forEach(n=>n.remove());
    for(const line of lines.slice(1)){
      const part=ring.cloneNode(false);
      part.setAttribute('class','continuation');
      part.style.strokeDasharray='none';
      for(const [attr,v] of Object.entries({cx:line.left+line.width/2,cy:line.top+line.height/2,rx:line.width/2+7,ry:line.height/2+5}))part.setAttribute(attr,v);
      ring.parentNode.append(part);
    }
    const d = below ? 1 : -1, tip = y+d*(ry+4);
    // Keep the red ring, but don't point through the next line of a story.
    const stem=marker.anchor.startContainer?.parentElement?.closest('h2,.filltext')?.getBoundingClientRect();
    arrow.style.visibility=lines.length>1 || stem &&
      (below ? stem.bottom>tip+9 : stem.top<tip-9) ? 'hidden':'';
    if (instrument) {
      const dir = x > innerWidth-85 ? -1 : 1, edge = x+dir*(rx+4);
      arrow.setAttribute('d','M'+(edge+dir*42)+' '+(y-19)+' Q'+(edge+dir*30)+' '+y+' '+edge+' '+y+' m'+dir*10+' -8 l'+(-dir*10)+' 8 '+dir*10+' 7');
      return;
    }
    if (roomUnder && below) {
      arrow.setAttribute('d','M'+(x+34)+' '+(tip+18)+' Q'+(x+12)+' '+(tip+20)+' '+x+' '+tip+' m-3 11 l3 -11 11 3');
      return;
    }
    if (side) {
      const direction = right ? 1 : -1, target = x + direction*(rx+4);
      arrow.setAttribute('d','M'+(right?left:left+w)+' '+(top+h/2)+' Q'+(target+direction*18)+' '+(y+12)+' '+target+' '+y+' m'+direction*10+' -5 l'+(-direction*10)+' 5 '+direction*7+' 11');
      return;
    }
    arrow.setAttribute('d','M'+(left+w/2)+' '+(below?top:top+h)+' Q'+(x+16)+' '+(tip+d*18)+' '+x+' '+tip+' m-7 '+d*11+' l7 '+(-d*11)+' 11 '+d*6);
  }
  function reposition() {
    if (!marker) return;
    cancelAnimationFrame(layoutFrame);
    layoutFrame = requestAnimationFrame(layout);
  }
  addEventListener('resize',reposition);
  addEventListener('scroll',reposition,true);
  new ResizeObserver(reposition).observe(panel);
  function play() {
    stop();
    const step = steps[index];
    const target=step.box && screen.capture.target(step,locate);
    const el = target?.el || step.anchor || step.svg || step.count?.ownerSVGElement || step.selector && root.querySelector(step.selector) || step.point && screen.picture || screen.nodes[step.target] || root;
    marker = {anchor:target?.anchor || locate(el,step.quote,step.occurrence),point:step.point,count:step.count,svg:step.svg};
    marker.writeOnly=step.action==='write' && !step.quote ||
      !!step.quote && !target && marker.anchor===el;
    showTrial(step);
    if(step.trace?.ownerSVGElement){
      const line=document.createElementNS('http://www.w3.org/2000/svg','path');
      const m=step.trace, x=m.cx?.baseVal.value ?? m.x.baseVal.value+m.width.baseVal.value/2;
      const y=m.cy?.baseVal.value ?? m.y.baseVal.value;
      line.setAttribute('d','M'+x+' 224 V'+y+' H48');
      for(const [k,v] of Object.entries({stroke:'#de481d','stroke-width':4,fill:'none',pathLength:1,'stroke-dasharray':'1 1'}))line.setAttribute(k,v);
      m.ownerSVGElement.append(line);
      marker.traceLine=line;
      if(!reduced)line.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{delay:600,duration:1400,fill:'both'});
    }
    ring.style.visibility=step.action==='arrow'?'hidden':'';
    ring.style.clipPath=step.action==='underline'?'inset(70% 0 0 0)':'';
    if (step.svg) {
      step.svg.setAttribute('viewBox','0 0 440 200');
      for (const group of step.svg.querySelectorAll('[data-unit-stage]')) {
        const stage=Number(group.dataset.unitStage);
        if (stage>step.stage) continue;
        group.removeAttribute('display');
        if (!reduced && stage===step.stage) group.animate(
          [{opacity:0,transform:stage===1?'scale(.97)':'translateY(-38px)'},{opacity:1,transform:'none'}],
          {duration:650,easing:'ease-out'});
      }
    }
    const gaps = step.count ? [...step.count.querySelectorAll('[data-gap-number]')] : [];
    const interval = root.dataset.instrument==='ruler' && index>=2 ? 130 : 590;
    const sweep = step.count?.querySelector('[data-sweep]');
    const lead = sweep ? 1250 : 650;
    const counting = gaps.length && !step.keep && !reduced;
    if (step.count) {
      if (sweep) sweep.setAttribute('stroke-dasharray',counting?'0 1':'1 1');
      for (const gap of gaps) gap.setAttribute('opacity',counting?'0':'1');
      step.count.removeAttribute('display');
    }
    dockPanel(true);
    show.hidden = false;
    ctx.clearRect(0,0,paper.width,paper.height);
    find('strong').textContent = source + '  ·  ' + (index+1)+' / '+steps.length;
    find('.next').textContent = index+1 < steps.length ? say('再教一步','Next step') : say('等我試吓','My turn');
    caption.getAnimations?.().forEach(a=>a.cancel());
    caption.style.clipPath = '';
    caption.style.opacity = '';
    caption.innerHTML = '<span class="rg-say">' + fmtFracHtml(step.caption) + '</span>';
    askSign(step);
    const board = steps.board;
    panel.classList.toggle('columns',!!board);
    paper.hidden = !board && !step.formula;
    paper.height = board ? 540 : 180;
    const plan = board ? columnPlan(board,index) : step.formula && prepare(step.formula);
    paper.setAttribute('aria-label',board ? screen.body.texts[0]+' · '+step.caption : step.formula || '');
    if (board) draw(ctx,plan,0);
    layout();
    const capSpan = caption.querySelector('.rg-say') || caption;
    if (!reduced && !step.count && !step.svg && (!board || !index)) {
      for (const [i,shape] of [ring,arrow].entries()) {
        shape.getAnimations?.().forEach(a=>a.cancel());
        const n = shape.getTotalLength();
        shape.style.strokeDasharray = n;
        shape.animate([{strokeDashoffset:n},{strokeDashoffset:0}],{duration:i?330:700,delay:i*660,fill:'both'});
      }
      const hasGuide = find('svg').style.visibility !== 'hidden';
      const capDelay = hasGuide ? 960 : 80;
      const capDur = Math.max(520, Math.min(1900, [...String(step.caption || '')].length * 72));
      capSpan.style.clipPath = 'inset(0 100% 0 0)';
      capSpan.style.opacity = '0';
      const capAnim = capSpan.animate(
        [{clipPath:'inset(0 100% 0 0)',opacity:0},{clipPath:'inset(0 100% 0 0)',opacity:1,offset:0.02},{clipPath:'inset(0)',opacity:1}],
        {duration:capDur,delay:capDelay,easing:'linear',fill:'both'}
      );
      capAnim.onfinish = () => { capSpan.style.clipPath = ''; capSpan.style.opacity = ''; };
      step._paperDelay = capDelay + capDur + 120;
    } else {
      capSpan.style.clipPath = '';
      capSpan.style.opacity = '';
      step._paperDelay = null;
    }
    const start = performance.now();
    function write(now) {
      if (sweep && counting) sweep.setAttribute('stroke-dasharray',Math.min(1,Math.max(0,(now-start)/1050))+' 1');
      if (counting) gaps.forEach((gap,i)=>{
        const progress = Math.min(1,Math.max(0,(now-start-lead-i*interval)/210));
        gap.setAttribute('opacity',String(progress));
      });
      const delay = counting ? lead+gaps.length*interval : step._paperDelay ?? (step.keep || board && index ? 100 : 950);
      const p = reduced ? 1 : Math.max(0,Math.min(1,(now-start-delay)/(plan?Math.min(5200,plan.length*4):550)));
      if (plan) draw(ctx,plan,p);
      if (p < 1) frame = requestAnimationFrame(write);
    }
    frame = requestAnimationFrame(write);
  }
  function advance() {
    if (index+1 >= steps.length) return erase();
    index++;
    play();
  }
  function offline() {
    controller?.abort();
    ready();
    delete screen.capture;
    const board = (subject === 'math' || subject === 'homework') && window.mathLesson.columns(screen.body.texts[0],en);
    if (board) {
      steps = board.steps.map(step=>({...step,target:0,quote:screen.body.texts[0]}));
      steps.board = board;
      source = say('直式示範','Columns');
      index = 0;
      play();
      return;
    }
    steps = local(screen);
    source = root.dataset.instrument ? say('本機示範','Local demo') : say('本機提示','Local hint');
    index = 0;
    play();
  }

  document.addEventListener('toggle',reposition,true);
  document.addEventListener('input',reposition,true);
  launch.onclick = async () => {
    if (!show.hidden) return erase();
    if (controller||unmount) return reset();
    if (!root) return;
    screen=read(root);
    screen.attempt=root.requestMathHelp?.();
    if(guided(screen.attempt,true))return;
    if (!screen.nodes.length) return reset();
    launch.setAttribute('aria-expanded','true');
    const current=controller=new AbortController();
    if(subject==='homework'){
      const type=root.dataset.exerciseKind;
      const prompt=screen.body.texts[0];
      const expression=screen.attempt?.expression;
      const protectedType=screen.attempt?.math && ['choice','multi','order','sort','match','fill'].includes(type);
      let story;
      if(screen.attempt?.math && !root.dataset.instrument && ['calc','choice','fill'].includes(type)){
        for(const [target,node] of screen.nodes.entries()){
          if(!node.matches('h2,.filltext'))continue;
          story=window.mathLesson.story?.(screen.body.texts[target],expression,screen.attempt.verify,screen.attempt.wrong!=null,en);
          if(story){for(const step of story)step.target=target;break;}
        }
      }
      const stem=screen.body.texts.filter((_,k)=>screen.nodes[k].matches('h2,.filltext')).join(' ');
      const plan=story||(protectedType?window.mathLesson.concept(stem,type,en,false):
        type==='calc' && !root.dataset.instrument && (window.mathLesson.reasoning(prompt,en,screen.attempt?.wrong,expression)||
        (expression&&!window.mathLesson.columns(prompt,en)&&window.mathLesson.operations(prompt,expression,en))));
      if(plan){
        if(!story && type==='calc' && /[=＝]/.test(prompt)){
          const eqPos=prompt.search(/[=＝]/);
          for(const step of plan){
            if(!step.quote || !/^\d+$/.test(step.quote))continue;
            const matches=[...prompt.matchAll(/\d+(?:\.\d+)?/g)].filter(m=>m[0]===step.quote);
            const i=matches.findIndex(m=>m.index>eqPos);
            if(i>=0)step.occurrence=i;
          }
        }
        if(protectedType&&!story&&!en){
          // Restrict highlights to the question stem, never to answer options.
          const cues=/\d+\s*個\s*\d+\s*相加|非正方形的長方形|只有一條|變化趨勢|一星期|對角線|距離處處相等|圓周上各點|距離都相同|對邊長度|四個角|邊和角|左端對齊|右端|硬幣|壹毫|沒有尖頂|上下兩面|左至右|右至左|之間|城市|距離|24 小時報時|下午|分配性質|正北|正東|全長的|乘以\s*10+|除以\s*10+|體積|立方厘米|毫升|圖形名稱|性質|對稱|截面|直徑|半徑|圓周長|圓面積|由小到大|由大到小|由細到大|由大到細|順數|倒數|[個十百千萬]位數字|直角|垂直|銳角|鈍角|等長|一樣長|四條邊|對邊|角度|邊長|對稱軸|摺疊|對摺|直徑|半徑|圓心|截面|底面|平面|曲面|對角線|公倍數|公因數|倍數|因數|分針|時針|三角形|長方形|正方形|梯形|菱形|小數點|百分數|分數|分母|分子|平均分|相差|合共|一共|還剩|每/g;
          const anchors=[];
          for(const [target,node] of screen.nodes.entries()){
            if(!node.matches('h2,.filltext'))continue;
            for(const [quote] of screen.body.texts[target].matchAll(cues)){
              if(!anchors.some(a=>a.quote===quote))anchors.push({target,quote});
            }
          }
          if(anchors.length||plan.some(x=>x.quote)){
            plan.forEach((step,i)=>{
              const at=step.quote&&screen.nodes.findIndex((el,k)=>el.matches('h2,.filltext')&&screen.body.texts[k].includes(step.quote));
              if(Number.isInteger(at)&&at>=0)step.target=at;
              else if(anchors.length)Object.assign(step,i?anchors.at(-1):anchors[0]);
            });
          }
        }
        if(protectedType && type==='multi'&&!en&&!story)plan.push({target:0,quote:stem.match(/所有|哪些|哪兩個|正確/)?.[0],caption:'逐句試一試，能找到反例嗎？再檢查有沒有漏選。',action:'write'});
        steps=plan;
        source=story?'讀題列式':plan.some(s=>s.trial)?say('試數示範','Trial method'):say('分步示範','Worked steps');
        index=0;
        return play();
      }
      if(['fraction','line','chart','polygon','clock'].includes(root.dataset.instrument))return offline();
    }
    if((subject==='homework'||subject==='math') && window.mathLesson.columns(screen.body.texts[0],en))return offline();
    if(root.querySelector('[data-count-scale], [data-unit-stage]') || root.dataset.instrument==='angle') return offline();
    if (['listen','dictation','photo'].includes(root.dataset.exerciseKind)) return offline();
    launch.textContent=say('分析中 · 取消','Reading · Cancel');
    launch.setAttribute('aria-busy','true');
    quick.hidden=!(root.dataset.instrument || subject==='math');
    try {
      const capture=await window.captureRescueScreen(root,subject);
      if(current.signal.aborted) return;
      screen.capture=capture;
      const res=await fetch('/api/ai-chat/screen-hints',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({subject,english:!!en,snapshot:screen.capture.snapshot}),signal:current.signal});
      const data=res.ok && await res.json();
      if(current.signal.aborted) return;
      if(!data?.steps?.length) throw new Error('No plan');
      ready();
      delete screen.capture.snapshot;
      steps=data.steps;
      source=say('AI 看圖提示','AI vision');
      index=0;
      play();
    } catch {
      if(!current.signal.aborted) offline();
    }
  };
  find('.again').onclick = () => {index=0;play();};
  find('.next').onclick = advance;
  find('.close').onclick = erase;
  addEventListener('keydown',e=>{if(e.key==='Escape' && (screen||unmount)) show.hidden?reset():erase();});
})();
