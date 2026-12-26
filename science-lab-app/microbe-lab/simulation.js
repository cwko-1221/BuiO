// A qualitative teaching model. Relative volume starts at 100; no empirical
// measurements, colony counts, gas volumes or optimal temperatures are claimed.
export const DURATION = 1800;
export const RECIPE = Object.freeze({ flour: 50, water: 30, sugar: 2, yeast: 1 });
export const CONDITIONS = Object.freeze({ yeast: [25, 25], temperature: [10, 25, 35] });
export class MicrobeSimulation {
  constructor() { this.records = {}; this.round = 'yeast'; this.reset(); }
  reset() {
    this.elapsed = 0; this.running = false; this.done = false;
    this.samples = CONDITIONS[this.round].map((temperature, i) => ({
      id: String.fromCharCode(65 + i), temperature, ingredients: { flour: 0, water: 0, sugar: 0, yeast: 0 },
      mixed: false, mixProgress: 0, placed: false, volume: 100,
      needsYeast: this.round === 'temperature' || i === 1,
    }));
    this.history = [{ time: 0, volumes: this.samples.map(() => 100) }];
    delete this.records[this.round];
  }
  sample(id) { return this.samples.find(s => s.id === id); }
  activeId() { return this.samples.find(s=>!s.placed)?.id??null; }
  canOperate(id) { const i=this.samples.findIndex(s=>s.id===id);return i>=0&&this.samples.slice(0,i).every(s=>s.placed); }
  add(id, ingredient, amount=RECIPE[ingredient]) {
    if(!this.canAdd(id,ingredient))return false;
    if(!Number.isFinite(amount)||amount<=0)return false;
    const s=this.sample(id),remaining=RECIPE[ingredient]-s.ingredients[ingredient];
    s.ingredients[ingredient]=Math.min(RECIPE[ingredient],Math.round((s.ingredients[ingredient]+Math.min(amount,remaining))*1000)/1000);return true;
  }
  canAdd(id, ingredient) {
    const s = this.sample(id);
    if (!s || !this.canOperate(id) || !Object.hasOwn(RECIPE, ingredient) || this.running || this.done || s.mixed || s.placed) return false;
    if (ingredient === 'yeast' && !s.needsYeast) return false;
    if (s.ingredients[ingredient]>=RECIPE[ingredient]-.0001) return false;
    return true;
  }
  canMix(id) {
    const s=this.sample(id);
    return Boolean(s&&this.canOperate(id)&&!this.running&&!this.done&&!s.mixed&&!s.placed&&Object.entries(RECIPE).every(([key,value])=>s.ingredients[key]===(key==='yeast'&&!s.needsYeast?0:value)));
  }
  stir(id,amount) {
    if(!this.canMix(id)||!Number.isFinite(amount)||amount<=0)return false;
    const s=this.sample(id);s.mixProgress=Math.min(1,s.mixProgress+Math.min(.20,amount));
    if(s.mixProgress>=1-1e-6){s.mixProgress=1;s.mixed=true;}
    return true;
  }
  mix(id) {
    if(!this.canMix(id))return false;
    const s=this.sample(id);s.mixProgress=1;s.mixed=true;return true;
  }
  place(id) {
    const s = this.sample(id);
    if (!s || !this.canOperate(id) || !s.mixed || this.running || this.done || s.placed) return false;
    s.placed = true; return true;
  }
  ready() { return this.samples.every(s => s.mixed && s.placed); }
  start() { if (!this.ready() || this.running || this.done) return false; this.running = true; return true; }
  tick(seconds) {
    if (!this.running || !Number.isFinite(seconds) || seconds <= 0) return;
    this.elapsed = Math.min(DURATION, this.elapsed + seconds);
    const progress = this.elapsed / DURATION;
    const activity = { 10: .10, 25: .62, 35: 1 };
    for (const s of this.samples) s.volume = 100 + (s.needsYeast ? 125 * activity[s.temperature] * progress ** 1.35 : 0);
    if (this.elapsed - this.history.at(-1).time >= 30 || this.elapsed === DURATION)
      this.history.push({ time: this.elapsed, volumes: this.samples.map(s => s.volume) });
    if (this.elapsed === DURATION) { this.running = false; this.done = true; }
  }
  record(answer) {
    if (!this.done || answer !== (this.round === 'yeast' ? 'B' : 'C')) return false;
    this.records[this.round] = { round: this.round, elapsed: this.elapsed, answer,
      samples: structuredClone(this.samples), history: structuredClone(this.history) };
    return true;
  }
  next() { if (this.round !== 'yeast' || !this.records.yeast) return false; this.round = 'temperature'; this.reset(); return true; }
  canAnalyse() { return Boolean(this.records.yeast && this.records.temperature); }
}
