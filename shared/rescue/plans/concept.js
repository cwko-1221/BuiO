import {task,check} from './common.js';
export default function concept({relation:r}){
  const steps=[];
  for(const st of r.prompts){
    steps.push({...task('concept',st.task||'choose',st.ask,st.accept,st.tip,st.example,st.why,st.mistakes||{}),choices:st.choices,key:st.key});
  }
  steps.push(check('concept',r.finalAsk||'按剛才核對的規則，自己作出選擇或填答。'));
  return steps;
}
