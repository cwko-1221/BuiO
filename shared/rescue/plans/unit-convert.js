import {task,build,check} from './common.js';
export default function unitConvert({relation:r}){
  const steps=[];
  const wrongFactor=r.factor===1000?'100':r.factor===100?'10':'100';
  steps.push({...task('unitConvert','choose','1 '+r.largeZh+'等於多少'+r.smallZh+'？',String(r.factor),'記住大單位換小單位的進率。','例如 1 公斤 = 1000 克，1 米 = 100 厘米。','大單位化小單位要乘以進率 '+r.factor+'。',{[wrongFactor]:'進率不對！再想一想 1 '+r.largeZh+' 有多少'+r.smallZh+'。'}),
    choices:[[String(r.factor),String(r.factor)+' '+r.smallZh],[wrongFactor,wrongFactor+' '+r.smallZh]],toolCue:'unit:1'});
  if(r.minor){
    const majorSmall=String(Math.round(Number(r.major)*r.factor));
    steps.push({...task('unitConvert','fill','先把 '+r.major+' '+r.largeZh+' 換成多少'+r.smallZh+'？',majorSmall,'用 '+r.major+' 乘以 '+r.factor+'。','例如 2 公斤 = 2000 克。','先統一成相同小單位。'),key:'majorPart',toolCue:'unit:1'});
    steps.push({...build('unitConvert',s=>[s.filled('majorPart'),String(r.minor),String(r.major),String(r.factor),'+','×'],s=>{
      const m=s.filled('majorPart');
      return [m+'+'+r.minor,r.minor+'+'+m,r.major+'×'+r.factor+'+'+r.minor,r.factor+'×'+r.major+'+'+r.minor];
    },'同單位之後，把兩部分合起來。','例如 1000 克加 250 克，寫 1000+250。',{[r.major+'+'+r.minor]:'單位不同不能直接相加！要先換算！'}),toolCue:'unit:2'});
    steps.push({...check('unitConvert','算一算總共多少'+r.smallZh+'，檢查數位。'),toolCue:'unit:3'});
  }else{
    steps.push({...task('unitConvert','choose','大單位換成小單位，要用乘還是除？','mul','1 個大單位包含很多個小單位，數字會變大。','例如 1.5 米 = 1.5 × 100 厘米。','大化小用乘法，小化大用除法。',{div:'大單位化小單位數字會變大，應該用乘法！'}),
      choices:[['mul','乘以 '+r.factor],['div','除以 '+r.factor]],toolCue:'unit:1'});
    steps.push({...check('unitConvert','計算 '+r.major+' × '+r.factor+'，注意小數點位置。'),toolCue:'unit:2'});
  }
  return steps;
}
