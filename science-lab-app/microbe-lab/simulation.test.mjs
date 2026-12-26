import test from 'node:test';
import assert from 'node:assert/strict';
import { MicrobeSimulation, RECIPE, DURATION } from './simulation.js';
function prepare(sim){for(const s of sim.samples){for(const key of Object.keys(RECIPE))if(key!=='yeast'||s.needsYeast)assert.equal(sim.add(s.id,key),true);assert.equal(sim.mix(s.id),true);assert.equal(sim.place(s.id),true);}}
test('fair-test preparation rejects missing ingredients, duplicate portions and yeast in control',()=>{
  const s=new MicrobeSimulation();assert.equal(s.start(),false);assert.equal(s.mix('A'),false);assert.equal(s.place('A'),false);assert.equal(s.add('A','yeast'),false);assert.equal(s.add('A','flour'),true);assert.equal(s.add('A','flour'),false);assert.equal(s.add('A','unknown'),false);assert.equal(s.add('unknown','water'),false);assert.equal(s.sample('A').ingredients.flour,50);
});
test('observation clock is shared, cannot start early and rejects nonpositive or invalid ticks',()=>{
  const s=new MicrobeSimulation();s.tick(600);assert.equal(s.elapsed,0);prepare(s);assert.equal(s.start(),true);assert.equal(s.start(),false);for(const t of [-3,NaN,Infinity,0])s.tick(t);assert.equal(s.elapsed,0);s.tick(600);assert.equal(s.elapsed,600);assert.equal(s.sample('A').volume,100);assert.ok(s.sample('B').volume>100);assert.equal(s.add('B','sugar'),false);assert.equal(s.mix('A'),false);assert.equal(s.record('B'),false);
});
test('records freeze results and analysis requires both completed experiments',()=>{
  const s=new MicrobeSimulation();prepare(s);s.start();s.tick(DURATION+100);assert.equal(s.elapsed,DURATION);assert.equal(s.running,false);assert.equal(s.done,true);assert.equal(s.record('A'),false);assert.equal(s.record('B'),true);assert.equal(s.canAnalyse(),false);const first=structuredClone(s.records.yeast);assert.equal(s.next(),true);assert.equal(s.samples.length,3);assert.ok(s.samples.every(g=>g.needsYeast));prepare(s);s.start();s.tick(DURATION);assert.ok(s.sample('A').volume<s.sample('B').volume);assert.ok(s.sample('B').volume<s.sample('C').volume);assert.equal(s.record('C'),true);assert.equal(s.canAnalyse(),true);assert.deepEqual(s.records.yeast,first);s.reset();assert.equal(s.canAnalyse(),false);assert.deepEqual(s.records.yeast,first);assert.equal(s.records.temperature,undefined);assert.ok(s.samples.every(g=>g.volume===100&&!g.mixed&&!g.placed));
});
test('time-lapse step size does not change the final outcomes',()=>{
  const one=new MicrobeSimulation(),many=new MicrobeSimulation();for(const s of [one,many]){prepare(s);s.start();}one.tick(DURATION);for(let i=0;i<360;i++)many.tick(5);assert.deepEqual(one.samples,many.samples);
});
test('stirring requires the recipe and preserves partial progress until genuinely mixed',()=>{
  const s=new MicrobeSimulation();assert.equal(s.stir('A',.1),false);
  for(const key of ['flour','water','sugar'])s.add('A',key);
  assert.equal(s.canMix('A'),true);assert.equal(s.canAdd('A','flour'),false);
  assert.equal(s.stir('A',.15),true);assert.equal(s.sample('A').mixed,false);assert.equal(s.place('A'),false);
  assert.equal(s.sample('A').mixProgress,.15);assert.equal(s.stir('A',Infinity),false);assert.equal(s.stir('A',-.2),false);
  for(let i=0;i<9;i++)s.stir('A',.1);
  assert.equal(s.sample('A').mixed,true);assert.equal(s.sample('A').mixProgress,1);assert.equal(s.place('A'),true);
  assert.equal(s.stir('A',.1),false);assert.equal(s.sample('B').mixProgress,0);
});
test('each beaker must be mixed and placed before the next beaker is usable',()=>{
  const s=new MicrobeSimulation();assert.equal(s.activeId(),'A');assert.equal(s.canAdd('B','flour'),false);assert.equal(s.add('B','water'),false);assert.equal(s.stir('B',.2),false);assert.equal(s.place('B'),false);
  for(const key of ['flour','water','sugar'])s.add('A',key);s.mix('A');assert.equal(s.canAdd('B','flour'),false);
  s.place('A');assert.equal(s.activeId(),'B');assert.equal(s.canAdd('B','flour'),true);
  for(const key of Object.keys(RECIPE))s.add('B',key);s.mix('B');s.place('B');s.start();s.tick(DURATION);s.record('B');s.next();
  assert.equal(s.activeId(),'A');assert.equal(s.canOperate('B'),false);assert.equal(s.canOperate('C'),false);
});
test('interrupted scoops can be added in portions without exceeding the recipe',()=>{
  const s=new MicrobeSimulation();
  assert.equal(s.add('A','flour',12.375),true);
  assert.equal(s.sample('A').ingredients.flour,12.375);
  assert.equal(s.canAdd('A','flour'),true);
  s.add('A','water');s.add('A','sugar');
  assert.equal(s.canMix('A'),false);
  for(const amount of [0,-1,NaN,Infinity])assert.equal(s.add('A','flour',amount),false);
  assert.equal(s.add('B','flour',12),false);
  assert.equal(s.add('A','flour',40),true);
  assert.equal(s.sample('A').ingredients.flour,50);
  assert.equal(s.canAdd('A','flour'),false);
  assert.equal(s.canMix('A'),true);
});
