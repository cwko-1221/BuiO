// Only for the fixed sample questions used by the server and browser tests.
const approved = text => [...text.matchAll(/【(\d+)】/g)].map(([, n]) => ({ n: Number(n), good: true }));
const solve = text => text.split(/【\d+】/).slice(1).map((question, i) => {
  const items = /項目：(.*)/.exec(question)?.[1];
  if (items) {
    const fits = items.split('　').map(item => {
      const word = item.replace(/^\(\d+\) /, '');
      if (/可以回收/.test(question)) return [/膠樽|報紙/.test(word) ? 'A' : /果皮|紙巾/.test(word) ? 'B' : 'C'];
      if (/水果/.test(question)) return [/蘋果|香蕉|橙/.test(word) ? 'B' : 'A'];
      return [/^[一二甲]/.test(word) ? 'A' : /^[三四乙]/.test(word) ? 'B' : 'C'];
    });
    return { n: i + 1, fits };
  }
  const choices = /選項：(.*)/.exec(question)?.[1] || '';
  const fits = [...choices.matchAll(/([A-F])\. (膠袋|兩個膠袋|甲|公園|小鳥|小狗)/g)].map(match => match[1]);
  return { n: i + 1, fits };
});
const reading = [
  { type: 'fill', prompt: '填上正確的答案。', text: '我[早上]去公園。' },
  { type: 'short', prompt: '為甚麼我去公園？', sample: '我想運動。' },
  { type: 'choice', prompt: '我在哪裏運動？', options: ['公園', '學校', '家中'], answer: '公園' },
  { type: 'multi', prompt: '選出我見到的動物。', options: ['小鳥', '小狗', '馬', '牛'], answers: ['小鳥', '小狗'] },
  { type: 'sort', prompt: '把動物和水果分類。', groups: [{ name: '動物', items: ['小鳥', '小狗', '小貓'] }, { name: '水果', items: ['蘋果', '香蕉', '橙'] }] },
  { type: 'order', prompt: '重組句子。', layout: 'sentence', items: ['我', '喜歡', '做運動'], sentence: '我喜歡做運動。' },
  { type: 'match', prompt: '配對動物和叫聲。', pairs: [['小狗', '汪汪'], ['小貓', '喵喵'], ['小鳥', '吱吱']] },
  { type: 'mark', prompt: '圈出動物名稱。', text: '我看見小鳥和小狗。', answers: ['小鳥', '小狗'] },
];
const batches = [reading, reading.slice(2, 7), reading.slice(4)];
const readingBatch = batch => (batches[batch] || []).map(item => ({ ...item, prompt: `${batch + 1}．${item.prompt}`,
    ...(item.type === 'order' && batch ? { items: ['我', '看見', batch === 1 ? '小鳥' : '小狗'], sentence: batch === 1 ? '我看見小鳥。' : '我看見小狗。' } : {}),
    ...(item.type === 'match' && batch ? { pairs: [[batch === 1 ? '狗' : '犬', '汪汪'], ['貓', '喵喵'], ['鳥', '吱吱']] } : {}),
    ...(item.type === 'sort' && batch ? { groups: [{ name: '動物', items: ['鳥', '狗', batch === 1 ? '牛' : '羊'] }, item.groups[1]] } : {}) }));
const decisions = batch => batches[batch].map((_, i) => ({ n: i + 1, good: batch === 2 || i < 2, why: '欠缺明確線索' }));
module.exports = { approved, solve, reading, readingBatch, decisions };
