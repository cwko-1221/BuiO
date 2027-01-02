import { FOLK, STAMPS, TASKS, clock, critterOf, friendLevel, season, stallOf, thingOf, today, weather, type Got, type LifeAction, type LifeResult, type LifeState } from '../../lib/life-rules.mjs';
import type { AudioEngine } from '../audio';
import type { Bootstrap, Locale } from '../types';
import { Sounds } from './sounds';
import { reason, type LifeStore } from './store';
import { BOOT, GUIDE, LIKED, LOVED, PLAIN, PUNS, THANKS, askLine, chatter, speaker } from './talk';
import { Panel, Talk, el, pill } from './ui';
import { GLYPH, esc, gotText, nameOf, picture } from './words';
import * as pages from './panels';

/** What the panels need of the app, at home and in the town alike. */
export interface PlayApp { locale: Locale; me: string; state(): Bootstrap; petName(): string; petArt(): string; store: LifeStore; audio: AudioEngine; go(tab: string, detail?: string): void; /** How far the pet has grown: its stage, the way to the next (0..1) and today's experience. */ level(): { stage: number; part: number; today: number } | null; toast(text: string, error?: boolean): void }
/** What they need of the place the pupil is in. The town can do more than the room. */
/** What a resident has to do with the town's quests: a step of one under way, one to offer, or a postcard to be handed over. */
export type Job = 'now' | 'offer' | 'post';
export interface PlayHost {
  root: HTMLElement; hud: HTMLElement; town: boolean;
  /** Let go of whatever key or stick is held. */
  release(): void; emote(name: string): void;
  feel(id: string, kind: 'heart' | 'note'): void; chat?(id: string | null): void; settle?(): void;
  /** Has this resident an old story to tell? With `tell`, begin it. */
  story?(id: string, tell?: boolean): boolean;
  /** Has this resident a quest to give? With `take`, open it. */
  jobs?(id: string): Job[]; job?(id: string, what: Job): void; map?(): void; house?(who: string): void; /** Walk into the museum. */ hall?(): void; rebuilt?(): Promise<void>; save?(): Promise<void>;
}
const taskOf = (id: string) => TASKS.find(t => t.id === id), wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** The pupil's pockets, phone, friends and talk: the part of the game that is the same wherever they are. */
export class Play {
  readonly sounds: Sounds; readonly talk: Talk; readonly panel: Panel;
  readonly pick = { tab: '', id: '', sell: {} as Record<string, number>, gift: '' } as pages.Desk['pick']; private page?: keyof typeof pages;
  constructor(private app: PlayApp, private host: PlayHost) { this.sounds = new Sounds(app.audio); this.talk = new Talk(host.root, this.sounds); this.panel = new Panel(host.root, this.sounds, (name, e) => void this.press(name, e), () => this.t('關閉', 'Close')); host.root.addEventListener('pointerdown', this.keyDown); }
  private get zh() { return this.app.locale === 'zh-HK'; }
  private t(zh: string, en: string) { return this.zh ? zh : en; }
  private get store() { return this.app.store; }
  private get catalog() { return this.app.state().catalog; }
  get open_() { return this.talk.open || this.panel.open; }

  try_(a: LifeAction): LifeResult | null { try { const r = this.store.do(a); this.purse(); return r; } catch (e) { const why = (e as { why?: string }).why; if (!why) throw e; this.sounds.play('no'); this.note(reason(why, this.zh)); return null; } }
  /** Something done out of doors: what it gives is shown as little tags. */
  act(a: LifeAction) { const was = this.store.state, r = this.try_(a); if (!r) return null; this.chips(r.got.filter(g => !g.furniture || a.kind === 'shake')); this.cheer(was); return r; }
  /** A friendship has grown: say so, and point at the letter that came with it. */
  private closer(r: LifeResult | null) { const who = r?.say.closer; if (!who) return; this.host.feel(who, 'heart'); const name = speaker(who, this.zh).name; setTimeout(() => { this.sounds.play('big'); this.host.feel(who, 'heart'); this.note(this.t(`你和${name}更要好了！信箱有一封新信。`, `You and ${name} are closer friends now! There is a letter for you.`)); this.dots(); }, 500); }
  private cheer(before: LifeState) { const s = this.store.state, was = before.count; for (const t of STAMPS) { const at = t.steps[s.stamps[t.id] ?? 0]; if (at !== undefined && (before.total[t.id] ?? 0) < at && (s.total[t.id] ?? 0) >= at) setTimeout(() => { this.sounds.play('stamp'); this.note(this.t(`「${t.zh}」可以蓋章了！打開手機的里數看看。`, `A new “${t.en}” stamp is ready! See Miles on the phone.`)); this.dots(); }, 1500); } for (const id of today(s.seed, s.day).tasks) { const t = taskOf(id); if (t && (was[id] ?? 0) < t.goal && (s.count[id] ?? 0) >= t.goal && !s.claimed.includes(id)) { setTimeout(() => { this.sounds.play('learn'); this.note(this.t(`任務完成：${t.zh}！打開手機領取里數。`, `Task done: ${t.en}! Collect your miles on the phone.`)); }, 900); this.dots(); } } }

  // ---- people ---------------------------------------------------------------------------------------------------------------
  private fill(line: readonly [string, string], who?: string) { const hum = who ? FOLK[who]?.catch[this.app.locale] : ''; return line[this.zh ? 0 : 1].replaceAll('{me}', this.app.me).replaceAll('{isle}', this.t('月灣', 'Moonbay')).replaceAll('{hum}', hum || this.t('呢', 'yes')); }
  private any<T>(list: T[]) { return list[Math.floor(Math.random() * list.length)]; }
  async chat(id: string) {
    let then: (() => void) | undefined;
    const isle = this.host, s = () => this.store.state, plan = today(s().seed, s().day), who = speaker(id, this.zh), met = s().folk[id]?.day === s().day, line = (l: readonly [string, string], choices: string[] = [], keep = true) => this.talk.say(who, this.fill(l, id), choices, keep);
    try {
      const was = s().recipes.length; if (!met) { const count = s(), r = this.try_({ kind: 'talk', who: id }); isle.feel(id, 'note'); if (r) { this.cheer(count); this.closer(r); } await line(chatter(id, s(), this.store.now(), true)); if (r && s().recipes.length > was) { const got = r.got.filter(g => g.recipe); this.sounds.play('learn'); await line([`對了，我剛剛學會做「${gotText(this.catalog, got, true).replace('配方：', '')}」，教你吧，{hum}！`, `Oh! I just worked out how to make this. ${gotText(this.catalog, got, false)}, {hum}!`]); this.chips(got); } }
      for (let more = 0; more < 12; more++) {
        const ask = plan.asks[id], wants = ask && !s().done['h' + id], gift = s().folk[id]?.gift !== s().day && Object.keys(s().pockets).length, extra = id === 'cat-grocer' ? this.t('看看貨品', 'Browse the shop') : id === 'owl-astronomer' ? this.t('捐給博物館', 'Donate to the museum') : '';
        const list: [string, () => Promise<boolean>][] = [[this.t('聊聊天', 'Let’s chat'), async () => { await line(chatter(id, s(), this.store.now(), false)); if (Math.random() < .4) isle.feel(id, 'note'); return true; }]];
        const jobs = isle.jobs?.(id) ?? [], quest = (job: Job): void => void list.unshift([job === 'post' ? this.t('交明信片', 'Hand over a postcard') : job === 'now' ? this.t('委託任務', 'About the quest') : this.t('接委託任務', 'Take a quest'), async () => { this.talk.close(); then = () => isle.job!(id, job); return false; }]); if (jobs.includes('offer')) quest('offer'); if (extra) list.unshift([extra, async () => { this.talk.close(); this.counter(id === 'cat-grocer' ? 'shop' : 'museum'); return false; }]); for (const job of ['now', 'post'] as const) if (jobs.includes(job)) quest(job);
        if (wants) list.push([this.t('你想要甚麼？', 'What do you need?'), async () => { const can = this.store.now() && this.has(ask); if (await line(askLine(ask), can ? [this.t('送上', 'Here you are'), this.t('遲些再說', 'Later')] : [this.t('我去找找', 'I will look')]) === 0 && can) { const count = s(), r = this.try_({ kind: 'help', who: id }); if (r) { this.cheer(count); isle.feel(id, 'heart'); this.sounds.play('big'); this.chips(r.got); await line(this.any(THANKS)); this.closer(r); this.dots(); } } return true; }]);
        if (gift) list.push([this.t('送禮物', 'Give a gift'), async () => { this.talk.close(); const item = await this.choose(id); if (!item) return true; const count = s(), r = this.try_({ kind: 'gift', who: id, id: item }); if (r) { this.cheer(count); isle.feel(id, r.say.loved ? 'heart' : 'note'); this.sounds.play(r.say.loved ? 'big' : 'get'); await line(item === 'fish-boot' ? BOOT : r.say.plain ? this.any(PLAIN) : this.any(r.say.loved ? LOVED : LIKED)); this.chips(r.got); this.closer(r); this.dots(); } return true; }]);
        if (isle.story?.(id)) list.push([this.t('聽故事', 'Tell me a story'), async () => { this.talk.close(); then = () => isle.story!(id, true); return false; }]); list.push([this.t('再見', 'Goodbye'), async () => false]); const lv = friendLevel(s().folk[id]?.p ?? 0), ask2: [string, string] = more ? ['還有甚麼嗎，{hum}？', 'Anything else, {hum}?'] : lv >= 3 ? ['見到你真好！今天做甚麼，{hum}？', 'So good to see you! What shall we do, {hum}?'] : ['有甚麼事嗎，{hum}？', 'What can I do for you, {hum}?'];
        if (!await list[await line(ask2, list.map(x => x[0]))][1]()) return;
      }
    } finally { if (!this.panel.open) this.talk.close(); isle.chat?.(null); then?.(); }
  }
  private has(ask: { id?: string; group?: string; n: number }) { let n = 0; for (const [id, count] of Object.entries(this.store.state.pockets)) if (ask.id ? ask.id === id : thingOf.get(id)?.group === ask.group || id.startsWith(ask.group + '-') && id !== 'fish-boot') n += count; return n >= ask.n; }
  private chosen?: (id: string) => void;
  private choose(who: string) { return new Promise<string>(resolve => { this.pick.gift = who; this.pick.id = ''; this.open('pockets'); const end = (id: string) => { this.chosen = undefined; this.pick.gift = ''; resolve(id); }; this.chosen = id => { this.panel.onClose = undefined; this.panel.close(); end(id); }; this.panel.onClose = () => end(''); }); }
  async found(id: string, r: LifeResult) {
    const zh = this.zh, name = nameOf(this.catalog, id, zh), got = gotText(this.catalog, r.got, zh), pun = PUNS[id]?.[zh ? 0 : 1], line = async (t: string) => { await this.talk.say(null, t); };
    if (id === 'shells') await line(this.t(`挖到 ${got}！地下原來藏着錢袋。`, `${got}! Someone buried a purse.`)); else if (id === 'bottle') { this.chips(r.got); await line(r.furniture.length ? this.t(`瓶子裏有一張寄貨單……「${got}」已經送到你家！`, `A delivery note… ${got} is on its way to your house!`) : this.t(`瓶子裏有一張紙……是「${got}」！`, `There is a note in the bottle… ${got}!`)); } else if (id === 'balloon' || id === 'leaf') { this.chips(r.got); await line(this.t(`得到了 ${got}！${r.furniture.length ? '回房間後可以擺出來。' : ''}`, `You got ${got}! ${r.furniture.length ? 'You can put it in your room.' : ''}`)); }
    else if (id.startsWith('snowman')) { this.chips(r.got); const n = +id.slice(7); await line(this.t(['雪人有點歪……不過很有性格！', '堆好了！雪人笑瞇瞇的。', '很漂亮的雪人！它好像眨了眨眼。', '完美的雪人！全鎮最好看！'][n], ['A little lopsided, but full of character!', 'Done! It is smiling.', 'A lovely snowman! Did it just wink?', 'A perfect snowman! The best in Moonbay!'][n]) + ` ${got}`); }
    else { const verb = id.startsWith('fish') ? this.t('釣到了', 'I caught') : id.startsWith('bug') ? this.t('捉到了', 'I caught') : this.t('挖到了', 'I dug up'), art = zh ? '' : /^[aeiou]/i.test(name) ? 'an ' : 'a '; await line(`${verb}${zh ? '' : ' ' + art}${zh ? name : name.toLowerCase()}${this.t('！', '!')}${pun ? ' ' + pun : ''}`); if (r.say.first) { this.sounds.play('stamp'); const fact = critterOf.get(id)?.fact[this.app.locale]; await line(this.t('新發現！已記錄在生物圖鑑。', 'New! Added to your field guide.') + (fact ? ' ' + fact : '')); } }
    this.host.settle?.(); this.host.release();
  }
  /** The town guide shows a newcomer round. */
  async guide() { if (this.store.state.taught) return; const who = speaker('bear-explorer', this.zh); for (const [i, l] of GUIDE.entries()) await this.talk.say(who, this.fill(l, 'bear-explorer'), [], i < GUIDE.length - 1); this.try_({ kind: 'begin' }); this.dots(); }
  counter(what: 'shop' | 'museum') { if (what === 'shop') { this.pick.sell = {}; this.pick.tab = 'buy'; } this.open(what); }
  private rename() { return new Promise<void>(resolve => { const show = () => ({ title: this.t('為小屋改名', 'Name your house'), kind: 'warm', body: `<form class="life-name-form"><input maxlength="10" value="${esc(this.store.state.homeName)}" placeholder="${this.t('例如：海風小屋', 'e.g. Sea Breeze')}" aria-label="${this.t('小屋名稱', 'House name')}"></form>`, foot: pill(this.t('就叫這個', 'That’s it'), 'named', 'main') }); this.page = undefined; this.panel.show(show); this.panel.onClose = () => resolve(); const f = this.panel.find('form'); f?.addEventListener('submit', e => { e.preventDefault(); void this.press('named', f); }); setTimeout(() => this.panel.find('input')?.focus(), 200); }); }

  // ---- panels ----------------------------------------------------------------------------------------------------------------
  desk(): pages.Desk { return { s: this.store.state, boot: this.app.state(), zh: this.zh, now: this.store.now(), me: this.app.me, pet: this.app.petName(), petArt: this.app.petArt(), level: this.app.level(), sound: this.app.audio.enabled, pick: this.pick, town: this.host.town }; }
  open(page: 'pockets' | 'book' | 'craft' | 'mileage' | 'house' | 'passport' | 'friends' | 'mail' | 'compose' | 'shop' | 'museum' | 'phone' | 'sky' | 'piano') { this.page = page; if (page === 'book' && !['fish', 'bug', 'fossil'].includes(this.pick.tab)) { this.pick.tab = 'fish'; this.pick.id = ''; } if (page === 'mileage') this.pick.tab = 'today'; if (page === 'mail' || page === 'pockets') this.pick.id = ''; this.host.release(); this.panel.show(() => pages[page](this.desk())); }
  /** Open the field guide at one find. */
  read(id: string) { this.pick.tab = id.startsWith('fish') ? 'fish' : id.startsWith('bug') ? 'bug' : 'fossil'; this.open('book'); this.pick.id = id; this.panel.draw(true); }
  private async press(name: string, b: HTMLElement) {
    const before = this.store.state, d = b.dataset, pick = this.pick, id = d.id ?? '', apps: Record<string, Parameters<Play['open']>[0]> = { miles: 'mileage', pass: 'passport', bag: 'pockets' }, again = () => this.panel.draw(), done = (r: LifeResult | null, sound = 'get') => { if (r) { this.sounds.play(sound); this.chips(r.got); this.cheer(before); this.dots(); } again(); return r; };
    if (name === 'app' && id === 'map') { this.panel.close(); this.host.map?.(); } else if (name === 'hall') { this.panel.close(); this.host.hall?.(); } else if (name === 'house') { this.panel.close(); this.host.house?.(id); } else if (name === 'sound') { this.app.audio.setEnabled(!this.app.audio.enabled); again(); } else if (name === 'app') this.open(apps[id] ?? id as 'book'); else if (name === 'go') { this.panel.close(); this.app.go(id); } else if (name === 'tab') { pick.tab = id; pick.id = ''; this.panel.draw(true); } else if (name === 'hold') { pick.id = pick.id === id && this.page !== 'mail' ? '' : id; again(); }
    else if (name === 'read') this.read(id);
    else if (name === 'give') this.chosen?.(pick.id); else if (name === 'eat') { if (this.try_({ kind: 'eat', id: pick.id })) { this.sounds.play('eat'); this.host.emote('heart'); } again(); } else if (name === 'toss') { if (this.try_({ kind: 'toss', id: pick.id, n: 1 })) this.sounds.play('store'); again(); }
    else if (name === 'craft') { if (b.dataset.busy) return; b.dataset.busy = '1'; b.classList.add('making'); this.sounds.play('hammer'); await wait(750); const r = done(this.try_({ kind: 'craft', id }), 'big'); if (r) this.note(this.t(`做好了！「${nameOf(this.catalog, id, true)}」已放進傢俱收藏。`, `Done! ${nameOf(this.catalog, id, false)} is in your furniture collection.`)); }
    else if (name === 'task' || name === 'stamp') done(this.try_({ kind: name, id }), 'stamp'); else if (name === 'redeem') done(this.try_({ kind: 'redeem', id }), 'learn'); else if (name === 'donate') { const r = done(this.try_({ kind: 'donate', id }), 'stamp'); if (r) this.note(this.t(`奧利博士：「${nameOf(this.catalog, id, true)}！太珍貴了，謝謝你！」`, `Professor Ollie: “A ${nameOf(this.catalog, id, false).toLowerCase()}! How precious. Thank you!”`)); }
    else if (name === 'letter') { const r = this.try_({ kind: 'letter', id: pick.id }); done(r, 'letter'); if (r) { pick.id = ''; again(); } } else if (name === 'buy') { const i = +d.i!, item = stallOf(this.store.state, this.store.state.day, this.catalog.furniture as never)[i], r = done(this.try_({ kind: 'buy', i }), 'coins'); if (r) this.note(this.t(`「${nameOf(this.catalog, item.id, true)}」已送到你家。`, `${nameOf(this.catalog, item.id, false)} has been sent home.`)); }
    else if (name === 'sellone') { const n = this.store.state.pockets[id]; pick.sell[id] = (pick.sell[id] ?? 0) + 1; if (n >= 10 && pick.sell[id] === 2) pick.sell[id] = n; if (pick.sell[id] > n) delete pick.sell[id]; again(); } else if (name === 'sellall') { const p = this.store.state.pockets, all = Object.keys(p).every(k => pick.sell[k] === p[k]); pick.sell = all ? {} : { ...p }; again(); } else if (name === 'sell') { const r = this.try_({ kind: 'sell', items: { ...pick.sell } }); pick.sell = {}; done(r, 'coins'); }
    else if (name === 'build') { const r = this.try_({ kind: 'build' }); if (r) { this.sounds.play('big'); this.panel.close(); this.note(this.t('小屋擴建好了！慢慢還款，不收利息。', 'Your house has grown! Pay when you can; there is no interest.')); await this.host.rebuilt?.(); } } else if (name === 'pay') { const r = done(this.try_({ kind: 'pay', n: +d.n! }), 'coins'); if (r?.say.free) { this.sounds.play('big'); this.note(this.t('全部還清！你可以再擴建了。', 'All paid off! You can extend again.')); } }
    else if (name === 'review') { (b as HTMLButtonElement).disabled = true; await this.host.save?.(); const h = pages.ledger(this.desk()), r = done(this.try_({ kind: 'home', score: h.total }), 'stamp'); if (r) this.note(this.t(`阿橘：「${h.stars >= 4 ? '這間屋真是太精彩了' : h.stars >= 2 ? '很舒服的家，我很喜歡' : '好開始！多擺幾件傢俱會更溫暖'}，喵！」`, `Marmalade: “${h.stars >= 4 ? 'What a splendid house' : h.stars >= 2 ? 'Such a cosy home' : 'A good start! A few more pieces will warm it up'}, mew!”`)); }
    else if (name === 'compose') { pick.enclose = ''; this.open('compose'); } else if (name === 'to' || name === 'enclose') { pick.words = this.panel.find<HTMLTextAreaElement>('textarea')?.value ?? pick.words; if (name === 'to') pick.to = id; else pick.enclose = pick.enclose === id ? '' : id; again(); }
    else if (name === 'post') { const box = this.panel.find<HTMLTextAreaElement>('textarea'), words = pick.words = box?.value.trim() ?? ''; if (words.length < 4) { this.sounds.play('no'); this.note(this.t('再多寫幾個字吧！', 'Write a little more first!')); box?.focus(); return; } const r = this.try_({ kind: 'write', who: id, size: words.length, ...pick.enclose ? { id: pick.enclose } : {} }); if (r) { this.cheer(before); this.closer(r); pick.words = pick.enclose = ''; pick.to = id; this.sounds.play('letter'); this.note(this.t(`信寄出了！明天${speaker(id, true).name}就會回信。`, `Your letter is on its way! ${speaker(id, false).name} will answer tomorrow.`)); } again(); }
    else if (name === 'rename') { await this.rename(); this.open('passport'); } else if (name === 'named') { const text = this.panel.find<HTMLInputElement>('input')?.value ?? ''; if (this.try_({ kind: 'name', name: text })) { this.sounds.play('big'); this.panel.close(); } }
  }

  // ---- small signs on the screen ---------------------------------------------------------------------------------------------
  /** The time and the day, as the town's own clock has them. */
  clockText() { const now = this.store.now(), c = clock(now), h = Math.floor(c.hour), m = String(Math.floor(c.hour % 1 * 60)).padStart(2, '0'), wd = new Date(now + 8 * 3600e3).getUTCDay(), w = weather(c.day), night = h < 6 || h >= 19, sky = w === 'clear' ? night ? '🌙' : '☀️' : w === 'cloud' ? '⛅' : '🌧️'; return `<b>${(h + 11) % 12 + 1}:${m}<i>${h < 12 ? this.t('上午', 'am') : this.t('下午', 'pm')}</i></b><small>${this.zh ? `${c.month}月${c.date}日 星期${'日一二三四五六'[wd]}` : `${c.date}/${c.month} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][wd]}`} ${sky}</small>`; }
  purse() { const gold = this.host.hud.querySelector<HTMLElement>('[data-p="gold"]'), have = this.app.state().wallet.balance.toLocaleString(); if (gold && gold.textContent !== have) gold.textContent = have; for (const k of ['shells', 'miles'] as const) { const b = this.host.hud.querySelector<HTMLElement>(`[data-p="${k}"]`), v = this.store.state[k].toLocaleString(); if (b && b.textContent !== v) { if (b.textContent) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } b.textContent = v; } } }
  /** A small red dot on the phone while something waits there. */
  dots() { const s = this.store.state, news = s.letters.some(l => !l.read) || today(s.seed, s.day).tasks.some(id => { const t = taskOf(id); return t && !s.claimed.includes(id) && (s.count[id] ?? 0) >= t.goal; }) || STAMPS.some(t => (s.stamps[t.id] ?? 0) < t.steps.length && (s.total[t.id] ?? 0) >= t.steps[s.stamps[t.id] ?? 0]); this.host.hud.querySelector('.life-round.phone')?.toggleAttribute('data-news', news); }
  chips(got: Got[]) { const box = this.host.hud.querySelector('.life-chips'); if (!box) return; for (const g of got) { const e = el('life-chip', `${g.id === 'shells' || g.id === 'miles' ? GLYPH[g.id] : `<img src="${picture(g.id)}" alt="">`}<span>${g.recipe ? this.t('配方 ', 'Recipe ') : ''}${esc(nameOf(this.catalog, g.id, this.zh))}</span><b>+${g.n.toLocaleString()}</b>`); box.append(e); setTimeout(() => e.classList.add('leaving'), 2300); setTimeout(() => e.remove(), 2600); } while (box.children.length > 5) box.firstElementChild!.remove(); }
  note(text: string) { const box = this.host.hud.querySelector('.life-notes-box'); if (!box) { this.app.toast(text); return; } while (box.children.length > 1) box.firstElementChild!.remove(); const e = el('life-note', esc(text)); box.append(e); setTimeout(() => e.classList.add('leaving'), 3600 + text.length * 30); setTimeout(() => e.remove(), 3850 + text.length * 30); }
  private keyDown = (e: Event) => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-key]'); if (!k) return; e.preventDefault(); this.sounds.key(+k.dataset.key!); k.classList.add('down'); setTimeout(() => k.classList.remove('down'), 160); };
  /** Keys while something is open: true when the key was used. */
  key(e: KeyboardEvent) { if (e.key === 'Escape' && this.panel.open) { this.panel.close(); return true; } if (this.talk.open) { if ([' ', 'Enter', 'e', 'f'].includes(e.key) && !(e.target as HTMLElement).closest?.('.life-choice')) { e.preventDefault(); if (!e.repeat) this.talk.next(); } return true; } return this.panel.open; }
  dispose() { this.talk.close(); this.panel.onClose = undefined; this.panel.close(); this.host.root.removeEventListener('pointerdown', this.keyDown); }
}
export type { Got };
