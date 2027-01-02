import {task,check} from './common.js';
export default function organizer({relation:r}){
  const first=r.nums[0]||'題中的數量';
  return [
    {...task('organizer','choose','哪一張卡指出要找的量？','goal','先看看哪一句在提問。','例如「還有多少本？」問的是書的餘量。','找出問題中的未知量。',{given:'這是已給的資料，再找一找問題。'}),
      key:'goal',choices:[['goal',r.askLine],['given',first]]},
    {...task('organizer','choose','準備列式前，先怎樣整理資料？','known','每個數都要和代表的事物放在一起。','例如 3 箱和每箱 8 本，一個是箱數，另一個是每箱本數。','先讀清每個數的意思，才決定運算。',{guess:'數字出現的次序不一定是計算次序。'}),
      key:'known',choices:[['known','逐一找出每個數代表甚麼'],['guess','按出現順序把所有數加起來']]},
    check('organizer','關係尚未確認。試在計算紙畫圖列式。')
  ];
}
