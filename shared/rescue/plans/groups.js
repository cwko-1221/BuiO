import {read,task,build,check} from './common.js';
export default function groups(p){
  const r=p.relation,get=id=>p.givens.find(g=>g.id===id)?.value;
  const n=get(r.groups),each=get(r.each),a=get(r.all),extra=get(r.extra);
  const steps=read(p);
  if(r.mode==='nested'){
    const third=get(r.third);
    const forms=[n+'×'+each+'×'+third,n+'×'+third+'×'+each,each+'×'+n+'×'+third,each+'×'+third+'×'+n,third+'×'+n+'×'+each,third+'×'+each+'×'+n];
    steps.push(
      task('groups','place','先看 1 組裏面有幾份，把小卡放入一格。',r.each,'找第一個「每」後面的數。','例如每個書架有 8 層，每格放 8。','先找每組的份數。',{[r.groups]:'這是總組數，先放每組份數。'}),
      {...task('groups','count','一共有多少組？畫出對應格數。',n,'有多少組就畫多少格。','例如 6 個書架，畫 6 格。','先算總共有多少層或小份。'),start:1,max:60},
      build('groups',[n,each,third,'×','+'],forms,'先算總份數，再乘每份數量。','例如 6 個書架每架 8 層每層 5 本，寫 6×8×5。',{[n+'+'+each+'+'+third]:'每組一樣多，不能直接相加！'}),
      check('groups','連乘三數，核對答案與單位。')
    );
    return steps;
  }
  if(r.mode==='share'){
    steps.push(task('groups','place','哪張卡是要分的全部？',r.all,'留意要分的物件。','分 8 本書給 2 人，要分的是 8 本。','物件的數量是全部。',{wrong:'這是份數。要分的是甚麼？'}),
      task('groups','place','要平均分成多少份？',r.groups,'找收取物件的一方。','例如 4 人每人一份，共有 4 份。','每人各得一份。'),
      task('groups','choose','怎樣派才算平均？','rotate','每一份最後都要一樣多。','例如 3 人分糖，每輪各取一粒。','每輪各派一件，人人一樣多。',{all:'先派完給一人，其他人還分得到嗎？'}),
      task('groups','fill','每份先放一件，一輪用了多少件？',n,'數圖中的每一份。','例如 5 人，每輪各拿 1 件，共用 5 件。','一輪用去的數量等於份數。'),
      build('groups',[a,n,'÷','×','-'],[r.expression],'全部能派多少輪？','例如 12 枝平均分給 4 人，列式 12÷4。',{[n+'÷'+a]:'先放要分的全部，再放份數。',[a+'-'+n]:'只派了一輪。總共能派幾輪？'}),
      check('groups','每份乘份數，能還原總數嗎？'));
  }else{
    steps.push(task('groups','place','哪張卡代表每一格的數量？',r.each,'找出每一份的數量和單位。','例如每盒 7 枝，每格就放 7 枝。','每格代表一份。',{[r.groups]:'這是份數。每份有多少？',wrong:'這是另外一項。先看每一份。'}),
      {...task('groups','count','需要畫幾個一樣大的格？',n,'有多少組就畫多少格。','例如 5 包餅乾，畫 5 格。','每組一格。'),start:1,max:60});
    let forms=[n+'×'+each,each+'×'+n];
    const sub=forms.slice();
    if(extra){
      steps.push(task('groups','choose','另外一項應該怎樣畫？','extra','它跟每格的單位數量相同嗎？','例如 3 盒每盒 6 元，另買 2 元的筆，另接一段。','不同的項目另接一段。',{same:'這一項和每份的數量是否相同？',skip:'題目要求合計。這項也要算嗎？'}));
      forms=forms.flatMap(x=>[x+'+'+extra,extra+'+'+x]);
    }
    steps.push(build('groups',[n,each,...(extra?[extra]:[]),'×','+'],forms,'有幾格一樣多？先處理相同的格。','例如 3 盒每盒 2 元，另付 1 元，列式 3×2+1。',{wrong:'圖有幾格 '+each+'？算式有幾個 '+each+'？'},extra?{forms:sub,tail:extra,sign:'+'}:null),
      check('groups','算一算，再核對答案的單位。'));
  }
  return steps;
}
