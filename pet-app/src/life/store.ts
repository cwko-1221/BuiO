import { act, wake, type Got, type LifeAction, type LifeResult, type LifeState } from '../../lib/life-rules.mjs';
import type { Catalog, InventoryStack } from '../types';
import { readPreference, writePreference } from '../preferences';

type Sent = LifeAction & { at: number };
type Batch = { id: string; actions: Sent[] };
type Reply = { state: LifeState; now: number; refused?: { index: number; kind: string; why: string }[] };
export type LifeLink = { read(): Promise<Reply>; send(batch: Batch, last?: boolean): Promise<Reply> };
const REASONS: Record<string, [string, string]> = {
  full: ['口袋滿了！先到商店賣掉或放下一些東西。', 'Your pockets are full. Sell or drop something first.'], short: ['數量不夠。', 'You do not have enough.'], poor: ['貝幣或里數不夠。', 'You cannot afford that yet.'], done: ['今天已經做過了，明天再來吧。', 'Already done. Come back tomorrow.'], bare: ['暫時沒有了，明天再來吧。', 'Nothing left here today.'],
  tired: ['今天已經做了很多，休息一下，明天再來吧。', 'That is plenty for one day. Come back tomorrow.'], gone: ['已經離開了。', 'It is gone.'], soft: ['椰子樹不能砍。', 'This tree cannot be chopped.'], early: ['還未到時候，先熟絡一點吧。', 'Not yet. Get to know them first.'], unknown: ['現在做不到。', 'That cannot be done now.'],
};
export const reason = (why: string, zh: boolean) => (REASONS[why] ?? REASONS.unknown)[zh ? 0 : 1];

/**
 * The pupil's daily life as this device knows it. Everything happens here at once; the server is told a moment later,
 * plays the same actions by the same rules, and its answer becomes the ground the rest is replayed on.
 */
export class LifeStore {
  state!: LifeState; onChange?: () => void; onAstray?: () => void;
  private base!: LifeState; private queue: Batch[] = []; private open: Sent[] = []; private skew = 0; private timer = 0; private sending?: Promise<void>; private wait = 0;
  private readonly key: string;
  constructor(id: string, private link: LifeLink, private catalog: () => Catalog, private stock: () => InventoryStack[]) { this.key = 'life-queue:' + id; addEventListener('pagehide', this.hide); addEventListener('online', this.back); }
  get ready() { return Boolean(this.state); }
  now = () => Date.now() + this.skew;
  async load() {
    if (this.queue.length || this.open.length) await this.flush();
    const reply = await this.link.read();
    if (!this.base) try { const kept = JSON.parse(readPreference(this.key) ?? '[]'); if (Array.isArray(kept)) this.queue = kept.filter(b => b?.id && Array.isArray(b.actions)); } catch { /* A spoilt note is not worth keeping. */ }
    this.adopt(reply); if (this.queue.length) this.soon(0);
  }
  private adopt(reply: Reply) {
    this.skew = reply.now - Date.now(); this.base = reply.state; let state = wake(this.base, this.now());
    for (const a of [...this.queue.flatMap(b => b.actions), ...this.open]) try { state = act(state, a, { now: Math.max(a.at, state.last), wares: this.catalog().furniture, score: a.score }).state; } catch { /* The server has the last word. */ }
    this.state = state; this.onChange?.();
  }
  /** Begin a new day when five o'clock passes. */
  tick() { const next = wake(this.state, this.now()); if (next !== this.state) { this.state = next; this.onChange?.(); return true; } return false; }
  do(action: LifeAction): LifeResult {
    const at = Math.max(this.now(), this.state.last || 0), r = act(this.state, action, { now: at, wares: this.catalog().furniture, score: action.score });
    this.state = r.state; this.open.push({ ...action, at }); this.keep(r.furniture); this.save(); this.soon(this.open.length > 30 ? 0 : 1500); this.onChange?.(); return r;
  }
  private keep(furniture: string[]) { const stock = this.stock(); for (const id of furniture) { const row = stock.find(x => x.itemId === id); if (row) row.quantity++; else stock.push({ itemId: id, quantity: 1 }); } }
  private save() { writePreference(this.key, this.queue.length || this.open.length ? JSON.stringify([...this.queue, ...this.open.length ? [{ id: 'kept-' + this.open[0].at + '-' + this.open.length, actions: this.open }] : []]) : null); }
  private soon(ms: number) { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.flush(), ms); }
  private seal() { while (this.open.length) this.queue.push({ id: crypto.randomUUID?.() ?? 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12), actions: this.open.splice(0, 50) }); this.save(); }
  /** Send what is waiting. Resolves when it has gone or has failed; what failed is tried again later. */
  flush(): Promise<void> {
    clearTimeout(this.timer); if (this.sending) return this.sending.then(() => this.queue.length && !this.wait || this.open.length ? this.flush() : undefined); this.seal(); if (!this.queue.length) return Promise.resolve();
    this.sending = (async () => {
      try { while (this.queue.length) { const reply = await this.link.send(this.queue[0]); this.queue.shift(); this.wait = 0; this.adopt(reply); this.save(); if (reply.refused?.length) this.onAstray?.(); } }
      catch (error) { const status = (error as { status?: number }).status ?? 0; if (status === 400) { this.queue.shift(); this.save(); this.onAstray?.(); } this.wait = Math.min(60e3, Math.max(3e3, this.wait * 2)); this.soon(this.wait); }
      finally { this.sending = undefined; }
    })();
    return this.sending;
  }
  private hide = () => { if (this.sending) return; this.seal(); for (const batch of this.queue.slice(0, 2)) void this.link.send(batch, true).catch(() => {}); };
  private back = () => { this.wait = 0; void this.flush(); };
  dispose() { clearTimeout(this.timer); removeEventListener('pagehide', this.hide); removeEventListener('online', this.back); }
}
export type { Got };
