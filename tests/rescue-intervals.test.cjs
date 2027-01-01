const {test}=require('node:test');
const assert=require('node:assert/strict');
const core=require('../online-homework-app/public/js/core');
const {prepare}=require('../shared/rescue/guide.js');
const {concept}=require('../shared/rescue/boards/concept.js');
const open=(text,exerciseKind,answer)=>prepare({text,exerciseKind,verify:exp=>core.sameNumber(String(answer),core.showNumber(core.evaluate(exp),true))},core);
test('fill and classification use the sides of the shape, regardless of the order of the options',()=>{
  for(const [name,n] of [['三',3],['六',6],['九',9],['十二',12]]){
    const s=open('填上正確的答案。 一個正'+name+'邊形有 ___ 條邊。','fill',n);
    assert.equal(s.plan.relation.sides,n);
    assert.equal(concept(s).match(/<line /g).length,n);
    s.lab={edge:String(n)};
    assert.match(concept(s),/回到起點/);
  }
  for(const text of ['請將下列圖形按邊數分類。','把下列圖形按照邊的數目分類。','按顏色分類。','請按奇數和偶數分類。']){
    const s=open(text,'sort');
    assert.doesNotMatch(concept(s),/倍數|點陣|整除/);
    if(text.includes('邊'))assert.equal(s.plan.relation.visual,'sides');
  }
});
for(const [lo,hi,d] of [[1,30,8],[1,50,9],[10,35,7],[9,18,9],[4,10,7],[1,100,3],[1,24,4]]){
  for(const diff of [false,true]){
    const text='在 '+lo+' 至 '+hi+' 之間，'+d+' 的'+(diff?'最大倍數與最小倍數相差多少？':'所有倍數的總和是多少？');
    test(text,()=>{
      const values=Array.from({length:hi-lo+1},(_,i)=>i+lo).filter(x=>x%d===0);
      const answer=diff?values.at(-1)-values[0]:values.reduce((a,b)=>a+b,0);
      const s=open(text,'calc',answer), r=s.plan.relation;
      assert.deepEqual([r.first,r.last,r.d,r.count],[values[0],values.at(-1),d,values.length]);
      assert.doesNotMatch(concept(s),/點陣|試分|每次加 [0-9]/);
      assert.equal(r.prompts.at(-1).accept,diff?'diff':'sum');
      if(!diff&&values.length>2&&values.length<=8)
        assert.deepEqual(r.prompts.filter(p=>p.key?.startsWith('item')).map(p=>Number(p.accept)),values.slice(1,-1));
      assert.equal(open(text,'calc',answer+1),null);
    });
  }
}
