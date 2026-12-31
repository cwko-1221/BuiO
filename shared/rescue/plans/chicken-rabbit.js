import {read,task,build,check} from './common.js';
export default function chickenRabbit(p){
  const r=p.relation;
  const steps=read(p);
  steps.push(
    {...task('chickenRabbit','fill','假設 '+r.heads+' 隻全是雞，一共有多少隻腳？',String(r.heads*2),'每隻雞有 2 隻腳，用總隻數乘 2。','例如 6 隻雞共有 6×2 = 12 隻腳。','先假設全是 2 隻腳的雞。'),key:'allHen'},
    {...task('chickenRabbit','fill','實際有 '+r.legs+' 隻腳，比假設多出多少隻腳？',String(r.legs-r.heads*2),'用實際總腳數減去剛才算出的腳數。','例如實際 22 隻腳，假設 16 隻腳，多了 6 隻腳。','多出來的腳都是因為有些是 4 隻腳的兔。'),key:'diff'},
    {...task('chickenRabbit','choose','把 1 隻雞換成 1 隻兔，總腳數會多幾隻？','2','兔有 4 隻腳，雞有 2 隻腳，相差 4−2。','每換 1 隻，多出 2 隻腳。','多出幾多個 2 隻腳，就有幾隻兔。',{4:'換掉 1 隻雞同時少了 2 隻腳、多了 4 隻腳，淨多 2 隻！'}),
      choices:[['2','多 2 隻腳（4−2）'],['4','多 4 隻腳']]}
  );
  if(r.ask==='rabbit'){
    steps.push(build('chickenRabbit',s=>[s.filled('diff'),'2',String(r.legs),String(r.heads),'÷','-','×','(',')'],s=>{
      const d=s.filled('diff');
      return [d+'÷2','('+r.legs+'-'+r.heads+'×2)÷2','('+r.legs+'-2×'+r.heads+')÷2'];
    },'把多出的腳數除以每次換增加的 2 隻腳。','例如多出 6 隻腳，6÷2 得 3 隻兔。',{wrong:'用多出的腳數除以 2，就得兔的隻數。'}));
    steps.push(check('chickenRabbit','算出兔的隻數，再驗算總隻數和總腳數。'));
  }else{
    steps.push({...task('chickenRabbit','fill','先算出兔有多少隻（多出的腳數 ÷ 2）？',String(r.rabbits),'用剛才多出的腳數除以 2。','例如多 10 隻腳，就有 5 隻兔。','算出兔的隻數後，用總隻數減去即得雞數。'),key:'rabbits'});
    steps.push(build('chickenRabbit',s=>[String(r.heads),s.filled('rabbits'),'-','+'],s=>{
      const rab=s.filled('rabbits');
      return [r.heads+'-'+rab];
    },'題目問雞有多少隻，由總隻數減去兔的隻數。','共 10 隻，兔有 5 隻，寫 10−5。',{wrong:'總隻數減去兔的隻數，就是雞的隻數。'}));
    steps.push(check('chickenRabbit','算出雞的隻數，再用腳數驗算一次。'));
  }
  return steps;
}
