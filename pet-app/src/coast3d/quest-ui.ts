import { audio } from '../audio';
import type { Locale } from '../types';
import { api } from '../api';
import { getNpcStory } from './npc-stories';
import type { QuestMarkerKind } from './npc-wander';
import { DEEDS, deedOf, type DeedCard, type DeedProgress, type Deeds } from './deeds/deeds';
import type { DeedId } from './deeds/town';
import type { Words } from './deeds/content';
import type { ClassLights, HarbourLanterns, LanternEvent } from './harbour-lanterns';
import {
  generateBakeryQuest,
  generateLanternQuest,
  generatePostmanQuest,
  inferGradeDifficulty,
  type BakeryQuest,
  type CoastDailyStatus,
  type LanternQuest,
  type PostcardLangMode,
  type PostmanQuest,
  type QuestDifficulty,
} from './coast-quests';

export interface MapQuestPin {
  npcId: string;
  districtId: string;
  kind: QuestMarkerKind;
  glyph: string;
  label: { zh: string; en: string };
}

export interface QuestHostCallbacks {
  locale: Locale;
  className?: string;
  petId?: string;
  onMarkersChange(markers: ReadonlyMap<string, QuestMarkerKind>): void;
  /** Residents who would like something fetched today. */
  favours?(): readonly string[];
  onModalToggle(open: boolean, npcId: string | null): void;
  onOpenStory(npcId: string): void;
  onRewardClaimed?(reward: { coins: number; xp: number; evolved: boolean; balance: number }): void;
  onNotice(text: string, ms?: number): void;
  /** Run to where the hands-on quest goes next. */
  onFollow?(): void;
}

type ModalState =
  | { kind: 'none' }
  | { kind: 'deed-intro'; card: DeedCard }
  | { kind: 'deed-card' }
  | { kind: 'deed-complete'; card: DeedCard; formula: Words; stars: number; coins: number; xp: number; rewarded: boolean; remaining: number; evolved: boolean }
  | { kind: 'lantern-intro'; draft: LanternQuest }
  | { kind: 'lantern-card' }
  | { kind: 'lantern-complete'; quest: LanternQuest; coins: number; xp: number; rewarded: boolean; remaining: number; evolved: boolean }
  | { kind: 'bakery-intro'; draft: BakeryQuest }
  | { kind: 'bakery-reminder' }
  | { kind: 'bakery-checkout'; phase: 'qty' | 'total' | 'change' | 'packed'; counts: Record<string, number>; feedback?: string; feedbackOk?: boolean }
  | { kind: 'bakery-complete'; pastryName: { zh: string; en: string }; formulaZh: string; formulaEn: string; coins: number; xp: number; rewarded: boolean; remaining: number; evolved: boolean }
  | { kind: 'postman-intro'; draft: PostmanQuest }
  | { kind: 'postman-card'; fromHud: boolean }
  | { kind: 'postman-wrong'; npcId: string; npcDistrict: { zh: string; en: string } }
  | { kind: 'postman-complete'; recipientId: string; thankYou: { zh: string; en: string }; coins: number; xp: number; rewarded: boolean; remaining: number; evolved: boolean };

const NPC_DISTRICT_MAP: Record<string, { zh: string; en: string }> = {
  'bear-explorer': { zh: '月灣廣場', en: 'Crescent Square' },
  'corgi-baker': { zh: '月灣廣場', en: 'Crescent Square' },
  'fox-painter': { zh: '月灣廣場', en: 'Crescent Square' },
  'squirrel-scout': { zh: '橘帆市集', en: 'Tangerine Market' },
  'cat-grocer': { zh: '橘帆市集', en: 'Tangerine Market' },
  'raccoon-tinker': { zh: '橘帆市集', en: 'Tangerine Market' },
  'garden-deer': { zh: '風鈴花圃', en: 'Windbell Gardens' },
  'alpaca-florist': { zh: '風鈴花圃', en: 'Windbell Gardens' },
  'frog-gardener': { zh: '風鈴花圃', en: 'Windbell Gardens' },
  'hedgehog-scout': { zh: '翡翠觀星台', en: 'Jade Observatory' },
  'owl-astronomer': { zh: '翡翠觀星台', en: 'Jade Observatory' },
  'dock-otter': { zh: '潮光碼頭', en: 'Tideglass Marina' },
  'pelican-captain': { zh: '潮光碼頭', en: 'Tideglass Marina' },
  'rabbit-mailman': { zh: '松影村', en: 'Pineshade Village' },
  'redpanda-teahouse': { zh: '松影村', en: 'Pineshade Village' },
  'capybara-traveler': { zh: '松影村', en: 'Pineshade Village' },
  'penguin-keeper': { zh: '星帆港', en: 'Starsail Harbour' },
};

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
}

export class CoastQuestController {
  private difficulty: QuestDifficulty;
  private langMode: PostcardLangMode;
  private bakery: BakeryQuest | null = null;
  private postman: PostmanQuest | null = null;
  private lantern: LanternQuest | null = null;
  private lastWord?: string;
  private lanterns?: HarbourLanterns;
  private lights: ClassLights = { count: 0, goal: 20 };
  private lastPostmanRecipient?: string;
  private deeds?: Deeds;
  private deedCounts: Record<string, number> = {};
  private deedGoal: { text: string; detail: string; progress: DeedProgress } = { text: '', detail: '', progress: { done: 0, total: 0 } };
  private deedWayLabel = '';
  private modal: ModalState = { kind: 'none' };
  private modalNpcId: string | null = null;
  private daily: CoastDailyStatus = { day: '', cap: 6, completed: 0, remaining: 6, bakery: 0, postman: 0, lantern: 0 };
  private busy = false;
  private readonly hudEl: HTMLElement;
  private readonly modalEl: HTMLElement;
  private readonly abort = new AbortController();

  constructor(private readonly root: HTMLElement, private readonly host: QuestHostCallbacks) {
    this.difficulty = inferGradeDifficulty(host.className);
    this.langMode = host.locale === 'zh-HK' ? 'bi' : 'en';

    this.hudEl = document.createElement('div');
    this.hudEl.className = 'coast3d-quest-hud';
    this.hudEl.setAttribute('aria-live', 'polite');

    this.modalEl = document.createElement('div');
    this.modalEl.className = 'coast3d-quest-backdrop';
    this.modalEl.hidden = true;

    root.append(this.hudEl, this.modalEl);
    this.bindEvents();
    this.renderHud();
    void this.loadDaily();
  }

  private t(zh: string, en: string) {
    return this.host.locale === 'zh-HK' ? zh : en;
  }

  private async loadDaily() {
    try {
      const res = await api.coastQuests();
      if (this.abort.signal.aborted) return;
      if (res?.daily) {
        this.daily = res.daily;
        if (res.lights) this.setLights(res.lights);
        this.setDeeds(res.deeds);
        this.renderHud();
        if (this.modal.kind !== 'none') this.renderModal();
      }
    } catch {
      // Preview or unauthenticated mode gracefully keeps local daily defaults.
    }
  }

  public attachLanterns(lanterns: HarbourLanterns) {
    this.lanterns = lanterns;
    lanterns.setLights(this.lights);
  }

  private setLights(lights: ClassLights) {
    // Broadcasts and replies can arrive out of order within a day.
    this.lights = { goal: lights.goal, count: Math.max(lights.count, this.lights.count) };
    this.lanterns?.setLights(this.lights);
  }

  // ---- hands-on quests that change the town
  public attachDeeds(deeds: Deeds) {
    this.deeds = deeds;
    this.setDeeds(this.deedCounts);
  }

  private setDeeds(counts?: Record<string, number>) {
    if (counts) for (const [id, n] of Object.entries(counts)) this.deedCounts[id] = Math.max(n, this.deedCounts[id] ?? 0);
  }

  /** The quest under way has something new to show: its task, and how far it has come. */
  public deedProgress(text: string, detail: string, progress: DeedProgress) {
    this.deedGoal = { text, detail, progress };
    const pill = this.hudEl.querySelector('[data-qhud="deed"]');
    if (!pill) { this.renderHud(); return; }
    const task = pill.querySelector('b')!;
    if (task.textContent !== text) { pill.classList.remove('fresh'); void (pill as HTMLElement).offsetWidth; pill.classList.add('fresh'); }
    task.textContent = text;
    pill.querySelector('small')!.textContent = detail;
    pill.querySelector('.coast3d-deed-steps')!.outerHTML = this.deedSteps();
    const tint = pill.querySelector<HTMLElement>('.coast3d-deed-tint')!;
    tint.hidden = !progress.tint; tint.style.background = progress.tint ?? '';
  }

  /** A bead for every step, or a bar where the amount is what counts. */
  private deedSteps() {
    const { done, total } = this.deedGoal.progress;
    return total > 1
      ? `<span class="coast3d-deed-steps" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i${i < done ? ' class="on"' : ''}></i>`).join('')}</span>`
      : `<span class="coast3d-deed-steps bar" aria-hidden="true"><i style="width:${Math.round(100 * Math.min(1, done))}%"></i></span>`;
  }

  public deedWay(label: string) {
    if (label === this.deedWayLabel) return;
    this.deedWayLabel = label;
    const btn = this.hudEl.querySelector<HTMLElement>('[data-qhud="deed-go"]');
    if (btn) { btn.hidden = !label; btn.querySelector('span')!.textContent = label; }
  }

  private oopsTimer = 0;
  /** Not this time: the panel shakes its head, and stays red while the reason is given. */
  public deedOops() {
    const pill = this.hudEl.querySelector<HTMLElement>('[data-qhud="deed"]');
    if (!pill) return;
    pill.classList.remove('oops'); void pill.offsetWidth; pill.classList.add('oops');
    window.clearTimeout(this.oopsTimer);
    this.oopsTimer = window.setTimeout(() => pill.classList.remove('oops'), 4300);
  }

  public deedNudge(on: boolean) {
    this.hudEl.querySelector('[data-qhud="deed-hint"]')?.classList.toggle('nudge', on);
  }

  /** A classmate has just completed a deed: play its 60-second celebration effect live. */
  public classDeed(detail: { deed: string; deeds: Record<string, number>; by?: string }) {
    const card = DEEDS.find((d) => d.id === detail.deed);
    this.setDeeds(detail.deeds);
    if (card && this.deeds && this.deeds.active?.card.id !== card.id) {
      this.deeds.town.apply(card.id, true, false);
    }
    if (card && detail.by) this.host.onNotice(this.t(`${card.icon} ${detail.by} 完成了「${card.title.zh.split(' · ')[0]}」！${card.effect.zh}`, `${card.icon} ${detail.by} finished “${card.title.en.split(' · ')[0]}”! ${card.effect.en}`), 4200);
  }

  private startDeed(card: DeedCard) {
    if (!this.deeds) return;
    const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, level = this.difficulty;
    this.closeModal();
    this.deeds.begin(card.id, level, (formula, stars) => void this.completeDeed(card, level, key, formula, stars));
    this.syncMarkers();
    this.renderHud();

  }

  private async completeDeed(card: DeedCard, level: QuestDifficulty, key: string, formula: Words, stars: number) {
    this.deedCounts[card.id] = (this.deedCounts[card.id] ?? 0) + 1;
    const reward = await this.claimReward(card.id, level, key);
    if (this.abort.signal.aborted) return;
    this.syncMarkers();
    this.renderHud();
    this.openModal({ kind: 'deed-complete', card, formula, stars, ...reward }, null);
  }

  private renderDeedModal(m: Extract<ModalState, { kind: 'deed-intro' | 'deed-card' | 'deed-complete' }>, dailyTag: string) {
    const card = m.kind === 'deed-card' ? this.deeds?.active?.card : m.card;
    if (!card) { this.closeModal(); return; }
    const npc = getNpcStory(card.npc), busy = this.deeds?.active, words = (w: Words) => esc(this.t(w.zh, w.en));
    const frame = (role: string, body: string, extra = '') => {
      this.modalEl.innerHTML = `<section class="coast3d-quest-card ${extra}" style="--npc-accent:${npc.accent}" role="dialog" aria-modal="true">
        <div class="coast3d-quest-head"><div class="coast3d-dialogue-speaker">
          <span class="coast3d-dialogue-badge">${card.icon}</span>
          <strong class="coast3d-dialogue-name">${words(npc.name)}</strong>
          <small class="coast3d-dialogue-role">${role}</small>
        </div><button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button></div>${body}</section>`;
    };
    const total = this.deedCounts[card.id] ?? 0;
    const effect = `<div class="coast3d-deed-effect"><b>${this.t('小鎮會這樣改變', 'What will change')}</b><span>${words(card.effect)}</span>${total ? `<i>${this.t(`今日全班完成了 ${total} 次`, `Done ${total} times by the class today`)}</i>` : ''}</div>`;
    if (m.kind === 'deed-intro') {
      const other = busy && busy.card.id !== card.id ? `<div class="coast3d-quest-feedback warn">${this.t(`你正在做「${busy.card.title.zh.split(' · ')[0]}」，開始新任務會放棄它。`, `You are on “${busy.card.title.en.split(' · ')[0]}”. Starting this one gives that up.`)}</div>` : '';
      frame(words(card.title), `<p class="coast3d-quest-lead">${words(card.lead)}</p>
        <div class="coast3d-chip-row" role="group" aria-label="${this.t('選擇程度', 'Choose a level')}">${(['low', 'mid', 'high'] as const).map((id, i) => `<button type="button" class="coast3d-chip ${this.difficulty === id ? 'active' : ''}" data-qdiff="${id}">${words(card.levels[i])}</button>`).join('')}</div>
        ${effect}${other}
        <div class="coast3d-quest-foot">${dailyTag}<div class="coast3d-quest-actions">
          ${this.postman && card.npc !== 'rabbit-mailman' ? `<button type="button" class="coast3d-qbtn secondary" data-qact="deliver-postman-here">✉️ ${this.t('交明信片', 'Deliver postcard')}</button>` : ''}
          <button type="button" class="coast3d-qbtn ghost" data-qact="story">💬 ${this.t('純聊天', 'Just chat')}</button>
          <button type="button" class="coast3d-qbtn primary" data-qact="accept-deed">${card.icon} ${this.t('開始任務！', 'Start!')}</button>
        </div></div>`);
    } else if (m.kind === 'deed-card' && busy) {
      frame(words(card.title), `<div class="coast3d-postcard coast3d-clue"><h4>${this.t('你的任務', 'Your task')}</h4><p>${esc(this.deedGoal.text)}</p><small>${esc(this.deedGoal.detail)}</small></div>
        <div class="coast3d-quest-foot"><button type="button" class="coast3d-qbtn danger-link" data-qact="abandon-deed">${this.t('放棄任務', 'Give up')}</button>
        <div class="coast3d-quest-actions"><button type="button" class="coast3d-qbtn secondary" data-qact="deed-hint">💡 ${this.t('提示', 'Hint')}</button>
          <button type="button" class="coast3d-qbtn primary" data-qact="close">${this.t('繼續！', 'Keep going!')}</button></div></div>`);
    } else if (m.kind === 'deed-complete') {
      frame(this.t('任務完成！', 'Quest complete!'), `<div class="coast3d-quest-success-box"><div class="coast3d-quest-trophy">${card.icon}</div>
          <div class="coast3d-stars" role="img" aria-label="${this.t(`${m.stars} 顆星`, `${m.stars} stars`)}">${[1, 2, 3].map((i) => `<i class="${i <= m.stars ? 'on' : ''}" style="animation-delay:${i * .18}s">★</i>`).join('')}</div>
          <h3>${words({ zh: card.title.zh.split(' · ')[0], en: card.title.en.split(' · ')[0] })} · ${[this.t('完成了！', 'Done!'), this.t('做得好！', 'Well done!'), this.t('完美！', 'Perfect!')][m.stars - 1]}</h3><p class="coast3d-formula">${words(m.formula)}</p><p>${words(card.effect)}</p>
          <div class="coast3d-reward-pills">${m.rewarded
            ? `<span>🪙 +${m.coins} ${this.t('金幣', 'Coins')}</span><span>⭐ +${m.xp} ${this.t('寵物 XP', 'Pet XP')}</span>${m.evolved ? `<span>🌟 ${this.t('寵物進化啦！', 'Pet Evolved!')}</span>` : ''}`
            : `<span>🏅 ${this.t(`今日 ${this.daily.cap} 次獎勵已領滿 · 但小鎮因你而改變了！`, `Daily ${this.daily.cap} rewards claimed · but the town is different because of you!`)}</span>`}</div></div>
        <div class="coast3d-quest-foot">${dailyTag}<div class="coast3d-quest-actions">
          <button type="button" class="coast3d-qbtn ghost" data-qact="again-deed" data-deed="${card.id}">${this.t('再玩一次', 'Play again')}</button>
          <button type="button" class="coast3d-qbtn primary" data-qact="close">${this.t('去看看變化！', 'Go and see!')}</button>
        </div></div>`, 'coast3d-quest-celebrate');
    }
  }

  /** A classmate (or this student in another tab) has just saved a light for the tower. */
  public classLit(detail: ClassLights & { by?: string }) {
    const before = this.lights.count;
    this.setLights(detail);
    if (this.lights.count <= before) return;
    if (before < detail.goal && this.lights.count >= detail.goal) {
      this.host.onNotice(this.t('🌟 全班合力點亮了星帆港燈塔！快去看看光柱吧！', '🌟 Your class has lit the Starsail lighthouse! Go and see the beam!'), 5200);
    } else if (detail.by) {
      this.host.onNotice(this.t(`🏮 ${detail.by} 為燈塔點亮了一盞燈（${this.lights.count}/${detail.goal}）`, `🏮 ${detail.by} saved a light for the tower (${this.lights.count}/${detail.goal})`), 2600);
    }
    if (this.modal.kind === 'lantern-intro' || this.modal.kind === 'lantern-complete') this.renderModal();
  }

  public isModalOpen() {
    return this.modal.kind !== 'none';
  }

  public hasActivePostman() {
    return this.postman !== null;
  }

  public debugState() {
    return { bakery: this.bakery, postman: this.postman, lantern: this.lantern, lights: this.lights, daily: this.daily };
  }

  public getMarkers(): ReadonlyMap<string, QuestMarkerKind> {
    const map = new Map<string, QuestMarkerKind>();
    if (!this.bakery) {
      map.set('corgi-baker', 'available');
    } else if (this.bakery.stage === 'go-market') {
      map.set('cat-grocer', 'target');
    } else if (this.bakery.stage === 'return-bakery') {
      map.set('corgi-baker', 'turnin');
    }
    if (!this.postman) {
      map.set('rabbit-mailman', 'available');
    }
    if (!this.lantern) map.set('penguin-keeper', 'available');
    for (const { id, npc } of DEEDS) if (this.deeds?.active?.card.id !== id) map.set(npc, 'available');
    return map;
  }

  public getMapPins(): MapQuestPin[] {
    const pins: MapQuestPin[] = [];
    if (!this.bakery) {
      pins.push({
        npcId: 'corgi-baker',
        districtId: 'square',
        kind: 'available',
        glyph: '!',
        label: { zh: '🥖 烘焙任務', en: '🥖 Bakery Quest' },
      });
    } else if (this.bakery.stage === 'go-market') {
      pins.push({
        npcId: 'cat-grocer',
        districtId: 'market',
        kind: 'target',
        glyph: '?',
        label: { zh: '🧺 找阿橘買食材', en: '🧺 Buy at Market' },
      });
    } else {
      pins.push({
        npcId: 'corgi-baker',
        districtId: 'square',
        kind: 'turnin',
        glyph: '★',
        label: { zh: '🥐 回廣場交貨', en: '🥐 Return to Milo' },
      });
    }
    if (!this.postman) {
      pins.push({
        npcId: 'rabbit-mailman',
        districtId: 'village',
        kind: 'available',
        glyph: '!',
        label: { zh: '✉️ 郵差任務', en: '✉️ Postcard Quest' },
      });
    }
    if (!this.lantern) {
      pins.push({
        npcId: 'penguin-keeper',
        districtId: 'harbour',
        kind: 'available',
        glyph: '!',
        label: { zh: '🏮 點亮燈塔', en: '🏮 Light the Tower' },
      });
    }
    for (const { id, npc, district, pin } of DEEDS) if (this.deeds?.active?.card.id !== id) pins.push({ npcId: npc, districtId: district, kind: this.deedCounts[id] ? 'turnin' : 'available', glyph: this.deedCounts[id] ? '✓' : '!', label: pin });
    return pins;
  }

  public syncMarkers() {
    const markers = new Map(this.getMarkers());
    // One thing at a time: nobody else calls for attention while a quest is being played.
    if (this.deeds?.active) for (const [npc, kind] of [...markers]) if (kind === 'available') markers.delete(npc);
    if (!this.deeds?.active) for (const npc of this.host.favours?.() ?? []) if (!markers.has(npc)) markers.set(npc, 'favour');
    this.host.onMarkersChange(markers);
  }

  public closeModal() {
    if (this.modal.kind === 'none') return;
    this.modal = { kind: 'none' };
    this.modalNpcId = null;
    this.modalEl.hidden = true;
    this.modalEl.replaceChildren();
    delete this.root.dataset.questModal;
    this.host.onModalToggle(false, null);
  }

  private openModal(state: ModalState, npcId: string | null) {
    if (state.kind.endsWith('-complete')) audio.sfx('win');
    else if (state.kind === 'postman-wrong') audio.beep(false);
    else if (state.kind.endsWith('-intro')) audio.sfx('tap');
    this.modal = state;
    this.modalNpcId = npcId;
    this.root.dataset.questModal = state.kind;
    this.modalEl.hidden = false;
    this.host.onModalToggle(true, npcId);
    this.renderModal();
  }

  /**
   * Returns true if the quest system handled the NPC interaction directly,
   * or false if view.ts should open the normal NPC story dialogue.
   */
  /** Whether this resident has a quest to offer, or is needed now for the one being played. */
  public offers(npcId: string): 'now' | 'offer' | '' {
    const deed = this.deeds ? deedOf(npcId) : undefined, marker = this.getMarkers().get(npcId);
    if (marker && marker !== 'available' || deed && this.deeds?.active?.card.id === deed.id || npcId === 'rabbit-mailman' && this.postman || npcId === 'penguin-keeper' && this.lantern || npcId === 'corgi-baker' && this.bakery) return 'now';
    return deed || ['corgi-baker', 'penguin-keeper', 'rabbit-mailman'].includes(npcId) ? 'offer' : '';
  }

  public handleNpcInteract(npcId: string): boolean {
    if (npcId === 'corgi-baker') {
      if (this.bakery?.stage === 'return-bakery') {
        void this.completeBakeryDelivery();
        return true;
      }
      if (this.bakery?.stage === 'go-market') {
        this.openModal({ kind: 'bakery-reminder' }, npcId);
        return true;
      }
      const draft = generateBakeryQuest(this.difficulty);
      this.openModal({ kind: 'bakery-intro', draft }, npcId);
      return true;
    }

    if (npcId === 'cat-grocer' && this.bakery?.stage === 'go-market') {
      const counts: Record<string, number> = {};
      for (const it of this.bakery.items) counts[it.ingredient.id] = 0;
      this.openModal({ kind: 'bakery-checkout', phase: 'qty', counts }, npcId);
      return true;
    }

    const deed = deedOf(npcId);
    if (deed && this.deeds) {
      this.openModal(this.deeds.active?.card.id === deed.id ? { kind: 'deed-card' } : { kind: 'deed-intro', card: deed }, npcId);
      return true;
    }

    if (npcId === 'penguin-keeper') {
      this.openModal(this.lantern ? { kind: 'lantern-card' } : { kind: 'lantern-intro', draft: generateLanternQuest(this.difficulty, this.lastWord) }, npcId);
      return true;
    }

    if (npcId === 'rabbit-mailman') {
      if (this.postman) {
        this.openModal({ kind: 'postman-card', fromHud: false }, npcId);
        return true;
      }
      const draft = generatePostmanQuest(this.langMode, this.lastPostmanRecipient);
      this.openModal({ kind: 'postman-intro', draft }, npcId);
      return true;
    }

    return false;
  }

  /** Called when the student clicks "遞交明信片" while talking to any NPC. */
  public attemptPostmanDelivery(npcId: string) {
    const q = this.postman;
    if (!q || this.busy) return;
    q.attempts += 1;
    if (npcId === q.card.recipientId) {
      void this.completePostmanDelivery();
    } else {
      const dist = NPC_DISTRICT_MAP[npcId] ?? { zh: '月灣海岸', en: 'Moonbay Coast' };
      this.openModal({ kind: 'postman-wrong', npcId, npcDistrict: dist }, npcId);
    }
  }

  private startLantern(quest: LanternQuest) {
    this.lantern = quest;
    this.lastWord = quest.clue.word;
    this.lanterns?.begin(quest.clue.word, (event) => this.onLantern(event));
    this.syncMarkers();
    this.renderHud();
    this.closeModal();
    this.host.onNotice(this.t('🏮 燈籠亮起來了！跑到燈籠下面，按次序收集字母！', '🏮 The lanterns are lit! Run under them and collect the letters in order!'), 3800);
  }

  private onLantern(event: LanternEvent) {
    const q = this.lantern;
    if (!q) return;
    if (event.kind === 'wrong') {
      audio.beep(false);
      q.misses += 1;
      const rescue = q.misses % 3 === 0;
      if (rescue) this.lanterns?.showHint();
      this.host.onNotice(
        rescue
          ? this.t('💡 給你一個提示：正確的燈籠正在跳動！', '💡 Here is a hint: the right lantern is bouncing!')
          : event.later
            ? this.t(`「${event.letter}」在這個詞語裡，但要遲一點才用！`, `"${event.letter}" is in the word, but not yet!`)
            : this.t(`「${event.letter}」不在下一格，再想想看！`, `"${event.letter}" does not come next. Think again!`),
        2200,
      );
      return;
    }
    q.found = event.found;
    audio.chime(q.found - 1);
    this.renderHud();
    if (event.done) void this.completeLantern(q);
  }

  private async completeLantern(q: LanternQuest) {
    const reward = await this.claimReward('lantern', q.difficulty, q.id);
    if (this.abort.signal.aborted || this.lantern !== q) return;
    this.lantern = null;
    this.lanterns?.end();
    this.syncMarkers();
    this.renderHud();
    this.openModal({ kind: 'lantern-complete', quest: q, ...reward }, null);
  }

  private async claimReward(questType: 'bakery' | 'postman' | 'lantern' | DeedId, difficulty: QuestDifficulty, questId: string) {
    this.busy = true;
    try {
      const res = await api.completeCoastQuest(
        { questType, difficulty, petId: this.host.petId },
        `${questType}:${questId}`,
      );
      if (res.daily) this.daily = res.daily;
      if (res.lights) this.setLights(res.lights);
      this.setDeeds(res.deeds);
      if (res.rewarded) {
        this.host.onRewardClaimed?.({
          coins: res.coins,
          xp: res.xp,
          evolved: res.evolved,
          balance: res.balance,
        });
      }
      return {
        coins: res.coins,
        xp: res.xp,
        rewarded: res.rewarded,
        remaining: res.daily?.remaining ?? this.daily.remaining,
        evolved: res.evolved,
      };
    } catch {
      // Fallback for offline/preview without student session
      const table = { low: { coins: 10, xp: 12 }, mid: { coins: 12, xp: 15 }, high: { coins: 15, xp: 18 } }[difficulty];
      const rewarded = this.daily.remaining > 0;
      if (rewarded) {
        this.daily.completed += 1;
        this.daily.remaining = Math.max(0, this.daily.cap - this.daily.completed);
      }
      return {
        coins: rewarded ? table.coins : 0,
        xp: rewarded ? table.xp : 0,
        rewarded,
        remaining: this.daily.remaining,
        evolved: false,
      };
    } finally {
      this.busy = false;
    }
  }

  private async completeBakeryDelivery() {
    const q = this.bakery;
    if (!q || this.busy) return;
    const reward = await this.claimReward('bakery', q.difficulty, q.id);
    if (this.abort.signal.aborted) return;
    this.bakery = null;
    this.syncMarkers();
    this.renderHud();
    this.openModal(
      {
        kind: 'bakery-complete',
        pastryName: q.pastryName,
        formulaZh: q.formulaZh,
        formulaEn: q.formulaEn,
        ...reward,
      },
      'corgi-baker',
    );
  }

  private async completePostmanDelivery() {
    const q = this.postman;
    if (!q || this.busy) return;
    const diff: QuestDifficulty = q.langMode === 'en' ? 'high' : q.langMode === 'bi' ? 'mid' : 'low';
    const reward = await this.claimReward('postman', diff, q.id);
    if (this.abort.signal.aborted) return;
    this.lastPostmanRecipient = q.card.recipientId;
    const recipientId = q.card.recipientId;
    const thankYou = q.card.thankYou;
    this.postman = null;
    this.syncMarkers();
    this.renderHud();
    this.openModal(
      {
        kind: 'postman-complete',
        recipientId,
        thankYou,
        ...reward,
      },
      recipientId,
    );
  }

  private renderHud() {
    const pills: string[] = [];
    if (this.bakery) {
      const stepText =
        this.bakery.stage === 'go-market'
          ? this.t('去橘帆市集找阿橘買食材', 'Buy ingredients from Marmalade at Market')
          : this.t('把食材帶回月灣廣場給阿麥！', 'Bring basket back to Milo at Square!');
      pills.push(`
        <button type="button" class="coast3d-quest-pill coast3d-quest-pill-bakery" data-qhud="bakery">
          <span class="coast3d-quest-pill-icon" aria-hidden="true">${this.bakery.stage === 'go-market' ? '🥖' : '🧺'}</span>
          <span class="coast3d-quest-pill-body">
            <b>${this.t('烘焙採買', 'Bakery Order')}</b>
            <small>${esc(stepText)}</small>
          </span>
        </button>
      `);
    }
    if (this.postman) {
      pills.push(`
        <button type="button" class="coast3d-quest-pill coast3d-quest-pill-postman" data-qhud="postman">
          <span class="coast3d-quest-pill-icon" aria-hidden="true">✉️</span>
          <span class="coast3d-quest-pill-body">
            <b>${this.t('神秘明信片送信中', 'Mystery Postcard')}</b>
            <small>${this.t('點我看線索與提示', 'Tap to read clues & hint')}</small>
          </span>
        </button>
      `);
    }
    if (this.lantern) {
      const { clue, found } = this.lantern;
      pills.push(`
        <button type="button" class="coast3d-quest-pill coast3d-quest-pill-lantern" data-qhud="lantern">
          <span class="coast3d-quest-pill-icon" aria-hidden="true">🏮</span>
          <span class="coast3d-quest-pill-body">
            <span class="coast3d-spell" aria-label="${this.t(`已找到 ${found}/${clue.word.length} 個字母`, `${found} of ${clue.word.length} letters`)}">${this.renderSpelling(this.lantern)}</span>
            <small>${esc(this.t(clue.zh, clue.en))}</small>
          </span>
        </button>
      `);
    }
    const deed = this.deeds?.active;
    if (deed) {
      pills.push(`
        <div class="coast3d-deed-panel">
          <button type="button" class="coast3d-quest-pill coast3d-quest-pill-deed" data-qhud="deed">
            <span class="coast3d-quest-pill-icon" aria-hidden="true">${deed.card.icon}</span>
            <span class="coast3d-quest-pill-body"><b>${esc(this.deedGoal.text)}</b><small>${esc(this.deedGoal.detail)}</small>${this.deedSteps()}</span>
            <span class="coast3d-deed-tint" aria-hidden="true" ${this.deedGoal.progress.tint ? `style="background:${this.deedGoal.progress.tint}"` : 'hidden'}></span>
          </button>
          <div class="coast3d-deed-tools">
            <button type="button" data-qhud="deed-go" ${this.deedWayLabel ? '' : 'hidden'}>🐾 <span>${esc(this.deedWayLabel)}</span></button>
            <button type="button" data-qhud="deed-hint">💡 ${this.t('提示', 'Hint')}</button>
          </div>
        </div>
      `);
    }
    this.hudEl.innerHTML = pills.join('');
    this.hudEl.hidden = pills.length === 0;
  }

  private renderRecipeList(q: BakeryQuest) {
    return `
      <ul class="coast3d-recipe-list">
        ${q.items
          .map((it) => {
            const name = this.t(it.ingredient.name.zh, it.ingredient.name.en);
            const unit = this.t(it.ingredient.unit.zh, it.ingredient.unit.en);
            const priceLabel = it.pack
              ? this.t(
                  `${it.pack.packQty}${unit} $${it.pack.packPrice}`,
                  `${it.pack.packQty} ${unit} for $${it.pack.packPrice}`,
                )
              : this.t(`每${unit} $${it.unitPrice}`, `$${it.unitPrice} each`);
            return `
              <li>
                <span class="coast3d-recipe-item">${it.ingredient.emoji} <b>${esc(name)} × ${it.qty} ${esc(unit)}</b></span>
                <span class="coast3d-recipe-price">${esc(priceLabel)}</span>
              </li>
            `;
          })
          .join('')}
      </ul>
      ${q.discount ? `<div class="coast3d-quest-deal">🏷️ ${esc(this.t(q.discount.label.zh, q.discount.label.en))}</div>` : ''}
      <div class="coast3d-quest-budget">
        <span>💰 ${this.t('阿麥給你的零用金', "Milo's coin pouch")}</span>
        <strong>$${q.budget}</strong>
      </div>
    `;
  }

  private renderDifficultyBar(active: QuestDifficulty) {
    const opts: [QuestDifficulty, string, string][] = [
      ['low', '低年級 · 加減', 'Junior · +/−'],
      ['mid', '中年級 · 乘加', 'Middle · ×/+'],
      ['high', '高年級 · 乘除折扣', 'Senior · ×/÷/Deal'],
    ];
    return `
      <div class="coast3d-chip-row" role="group" aria-label="${this.t('選擇數學難度', 'Select math level')}">
        ${opts
          .map(
            ([id, zh, en]) =>
              `<button type="button" class="coast3d-chip ${active === id ? 'active' : ''}" data-qdiff="${id}">${esc(this.t(zh, en))}</button>`,
          )
          .join('')}
      </div>
    `;
  }

  private renderSpelling(q: LanternQuest) {
    return [...q.clue.word].map((letter, i) => (i < q.found ? `<i class="on">${letter}</i>` : `<i${i === q.found ? ' class="next"' : ''}></i>`)).join('');
  }

  private renderLights() {
    const { count, goal } = this.lights;
    const lit = count >= goal;
    return `
      <div class="coast3d-lights" ${lit ? 'data-lit="true"' : ''}>
        <span>${lit ? this.t('🌟 今日燈塔已經亮起！', '🌟 The tower is shining today!') : this.t('全班今日的燈塔進度', "Today's class lights")}</span>
        <b>${count}/${goal}</b>
        <div class="coast3d-lights-bar"><i style="width:${Math.min(100, Math.round((count / goal) * 100))}%"></i></div>
      </div>
    `;
  }

  private renderLanternModal(m: Extract<ModalState, { kind: 'lantern-intro' | 'lantern-card' | 'lantern-complete' }>, dailyTag: string) {
    const keeper = getNpcStory('penguin-keeper');
    const head = (role: string) => `
      <div class="coast3d-quest-head">
        <div class="coast3d-dialogue-speaker">
          <span class="coast3d-dialogue-badge">🏮</span>
          <strong class="coast3d-dialogue-name">${esc(this.t(keeper.name.zh, keeper.name.en))}</strong>
          <small class="coast3d-dialogue-role">${role}</small>
        </div>
        <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
      </div>`;
    const card = (body: string, extra = '') => {
      this.modalEl.innerHTML = `<section class="coast3d-quest-card ${extra}" style="--npc-accent:${keeper.accent}" role="dialog" aria-modal="true">${body}</section>`;
    };
    if (m.kind === 'lantern-intro') {
      const { clue, difficulty } = m.draft;
      const levels: [QuestDifficulty, string, string][] = [['low', '初級 · 3–4 字母', 'Easy · 3–4 letters'], ['mid', '中級 · 5–6 字母', 'Medium · 5–6 letters'], ['high', '高級 · 7–8 字母', 'Hard · 7–8 letters']];
      const postcard = this.postman ? `<button type="button" class="coast3d-qbtn secondary" data-qact="deliver-postman-here">✉️ ${this.t('先交明信片給波波', 'Deliver postcard to Poppy')}</button>` : '';
      card(`
        ${head(this.t('點亮燈塔 · 串字任務', 'Light the Tower · Spelling Quest'))}
        <p class="coast3d-quest-lead">${this.t('嘎！街上的燈籠藏著英文字母。讀懂提示，跑到燈籠下<b>按次序</b>收集字母，就能為燈塔儲起一盞燈！', 'Honk! The lanterns in town hide letters. Read the clue, then run under the lanterns <b>in order</b> to save a light for the tower!')}</p>
        <div class="coast3d-chip-row" role="group" aria-label="${this.t('選擇串字難度', 'Choose a spelling level')}">
          ${levels.map(([id, zh, en]) => `<button type="button" class="coast3d-chip ${difficulty === id ? 'active' : ''}" data-qdiff="${id}">${this.t(zh, en)}</button>`).join('')}
        </div>
        <div class="coast3d-postcard coast3d-clue"><h4>${this.t('今次的提示', 'Your clue')}</h4><p>${esc(this.t(clue.zh, clue.en))}</p><span class="coast3d-spell">${this.renderSpelling(m.draft)}</span></div>
        ${this.renderLights()}
        <div class="coast3d-quest-foot">${dailyTag}<div class="coast3d-quest-actions">
          ${postcard}
          <button type="button" class="coast3d-qbtn ghost" data-qact="story">💬 ${this.t('純聊天', 'Just chat')}</button>
          <button type="button" class="coast3d-qbtn primary" data-qact="accept-lantern">🏮 ${this.t('開始收集！', 'Start!')}</button>
        </div></div>`);
    } else if (m.kind === 'lantern-card' && this.lantern) {
      const q = this.lantern;
      card(`
        ${head(this.t('跑到燈籠下面收集字母', 'Run under the lanterns to collect letters'))}
        <div class="coast3d-postcard coast3d-clue"><h4>${this.t('提示', 'Clue')}</h4><p>${esc(this.t(q.clue.zh, q.clue.en))}</p>${this.host.locale === 'zh-HK' ? `<small>${esc(q.clue.en)}</small>` : ''}<span class="coast3d-spell">${this.renderSpelling(q)}</span></div>
        ${this.renderLights()}
        <div class="coast3d-quest-foot">
          <button type="button" class="coast3d-qbtn danger-link" data-qact="abandon-lantern">${this.t('換一個詞語', 'Try another word')}</button>
          <div class="coast3d-quest-actions">
            <button type="button" class="coast3d-qbtn secondary" data-qact="lantern-hint">💡 ${this.t('下一個字母在哪？', 'Where is the next letter?')}</button>
            <button type="button" class="coast3d-qbtn primary" data-qact="close">${this.t('繼續收集！', 'Keep going!')}</button>
          </div>
        </div>`);
    } else if (m.kind === 'lantern-complete') {
      const { clue } = m.quest;
      card(`
        ${head(this.t('又亮一盞燈！', 'One more light!'))}
        <div class="coast3d-quest-success-box">
          <div class="coast3d-quest-trophy">🏮✨🌊</div>
          <h3 class="coast3d-spell big">${this.renderSpelling(m.quest)}</h3>
          <p>${esc(this.t(clue.zh, clue.en))}</p>
          <div class="coast3d-reward-pills">${m.rewarded
            ? `<span>🪙 +${m.coins} ${this.t('金幣', 'Coins')}</span><span>⭐ +${m.xp} ${this.t('寵物 XP', 'Pet XP')}</span>${m.evolved ? `<span>🌟 ${this.t('寵物進化啦！', 'Pet Evolved!')}</span>` : ''}`
            : `<span>🏅 ${this.t(`今日 ${this.daily.cap} 次獎勵已領滿 · 但燈塔仍然多了一盞燈！`, `Daily ${this.daily.cap} rewards claimed · the tower still gained a light!`)}</span>`}</div>
        </div>
        ${this.renderLights()}
        <div class="coast3d-quest-foot">${dailyTag}<div class="coast3d-quest-actions">
          <button type="button" class="coast3d-qbtn ghost" data-qact="close">${this.t('先逛逛', 'Look around')}</button>
          <button type="button" class="coast3d-qbtn primary" data-qact="new-lantern">🏮 ${this.t('再串一個！', 'Another word!')}</button>
        </div></div>`, 'coast3d-quest-celebrate');
    }
  }

  private renderLangBar(active: PostcardLangMode) {
    const opts: [PostcardLangMode, string][] = [
      ['zh', '中文線索'],
      ['bi', '中英雙語'],
      ['en', 'English'],
    ];
    return `
      <div class="coast3d-chip-row" role="group" aria-label="${this.t('選擇線索語言', 'Clue language')}">
        ${opts
          .map(
            ([id, label]) =>
              `<button type="button" class="coast3d-chip ${active === id ? 'active' : ''}" data-qlang="${id}">${label}</button>`,
          )
          .join('')}
      </div>
    `;
  }

  private renderModal() {
    const m = this.modal;
    if (m.kind === 'none') {
      this.modalEl.hidden = true;
      return;
    }

    const dailyTag = `<span class="coast3d-daily-tag">${this.t(`今日任務獎勵剩餘 ${this.daily.remaining}/${this.daily.cap}`, `Daily rewards left ${this.daily.remaining}/${this.daily.cap}`)}</span>`;

    if (m.kind === 'lantern-intro' || m.kind === 'lantern-card' || m.kind === 'lantern-complete') {
      this.renderLanternModal(m, dailyTag);
      return;
    }

    if (m.kind === 'deed-intro' || m.kind === 'deed-card' || m.kind === 'deed-complete') {
      this.renderDeedModal(m, dailyTag);
      return;
    }

    if (m.kind === 'bakery-intro') {
      const q = m.draft;
      const baker = getNpcStory('corgi-baker');
      const postmanBtn = this.postman
        ? `<button type="button" class="coast3d-qbtn secondary" data-qact="deliver-postman-here">✉️ ${this.t('先交明信片給阿麥', 'Deliver postcard to Milo')}</button>`
        : '';
      this.modalEl.innerHTML = `
        <section class="coast3d-quest-card" style="--npc-accent:${baker.accent}" role="dialog" aria-modal="true">
          <div class="coast3d-quest-head">
            <div class="coast3d-dialogue-speaker">
              <span class="coast3d-dialogue-badge">🥐</span>
              <strong class="coast3d-dialogue-name">${esc(this.t(baker.name.zh, baker.name.en))}</strong>
              <small class="coast3d-dialogue-role">${this.t('數學採買任務', 'Math Shopping Quest')}</small>
            </div>
            <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
          </div>
          <p class="coast3d-quest-lead">${this.t(
            `汪！今天我要烤「${q.pastryName.zh}」，可以幫我去西北邊的<b>橘帆市集</b>找三花貓阿橘買齊食材、順便算對價錢和找零嗎？`,
            `Woof! I am baking "${q.pastryName.en}" today! Could you visit Marmalade at Tangerine Market, buy the exact ingredients, and check the change?`,
          )}</p>
          ${this.renderDifficultyBar(this.difficulty)}
          ${this.renderRecipeList(q)}
          <div class="coast3d-quest-foot">
            ${dailyTag}
            <div class="coast3d-quest-actions">
              ${postmanBtn}
              <button type="button" class="coast3d-qbtn ghost" data-qact="story">💬 ${this.t('純聊天', 'Just chat')}</button>
              <button type="button" class="coast3d-qbtn primary" data-qact="accept-bakery">🥖 ${this.t('接下採買任務！', 'Accept Order!')}</button>
            </div>
          </div>
        </section>
      `;
      return;
    }

    if (m.kind === 'bakery-reminder' && this.bakery) {
      const q = this.bakery;
      const postmanBtn =
        this.modalNpcId === 'corgi-baker' && this.postman
          ? `<button type="button" class="coast3d-qbtn secondary" data-qact="deliver-postman-here">✉️ ${this.t('交明信片給阿麥', 'Deliver postcard')}</button>`
          : '';
      this.modalEl.innerHTML = `
        <section class="coast3d-quest-card" style="--npc-accent:#e38a42" role="dialog" aria-modal="true">
          <div class="coast3d-quest-head">
            <div class="coast3d-dialogue-speaker">
              <span class="coast3d-dialogue-badge">🥖</span>
              <strong class="coast3d-dialogue-name">${this.t(`食譜：${q.pastryName.zh}`, `Recipe: ${q.pastryName.en}`)}</strong>
              <small class="coast3d-dialogue-role">${
                q.stage === 'go-market'
                  ? this.t('步驟 1/2 · 橘帆市集採買', 'Step 1/2 · Market')
                  : this.t('步驟 2/2 · 帶回月灣廣場', 'Step 2/2 · Return')
              }</small>
            </div>
            <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
          </div>
          <p class="coast3d-quest-lead">${
            q.stage === 'go-market'
              ? this.t(
                  '帶著阿麥的零用金去西北邊的<b>橘帆市集</b>，找戴草帽的<b>三花貓阿橘</b>買齊這張清單喔！',
                  'Take the coin pouch to Tangerine Market in the northwest and talk to Marmalade the Cat!',
                )
              : this.t(
                  '食材都買齊也算對找零啦！快帶回<b>月灣廣場</b>交給<b>柯基麵包師阿麥</b>領取金幣和經驗值！',
                  'You packed every ingredient and checked the change! Bring the basket back to Milo at Crescent Square!',
                )
          }</p>
          ${this.renderRecipeList(q)}
          <div class="coast3d-quest-foot">
            <button type="button" class="coast3d-qbtn danger-link" data-qact="abandon-bakery">${this.t('放棄任務', 'Cancel quest')}</button>
            <div class="coast3d-quest-actions">
              ${postmanBtn}
              ${this.modalNpcId ? `<button type="button" class="coast3d-qbtn ghost" data-qact="story">💬 ${this.t('聊天', 'Chat')}</button>` : ''}
              <button type="button" class="coast3d-qbtn primary" data-qact="close">${this.t('出發！', 'Let’s go!')}</button>
            </div>
          </div>
        </section>
      `;
      return;
    }

    if (m.kind === 'bakery-checkout' && this.bakery) {
      const q = this.bakery;
      const cat = getNpcStory('cat-grocer');
      const postmanBtn = this.postman
        ? `<button type="button" class="coast3d-qbtn secondary" data-qact="deliver-postman-here">✉️ ${this.t('順便交明信片給阿橘', 'Deliver postcard to Marmalade')}</button>`
        : '';

      let bodyHtml = '';
      if (m.phase === 'qty') {
        bodyHtml = `
          <p class="coast3d-quest-lead">${this.t(
            '喵～歡迎來到橘帆市集！請照著阿麥的食譜，用 <b>− / +</b> 放入正確數量的食材吧：',
            'Meow~ Welcome to Tangerine Market! Use − / + to place the exact quantities from Milo’s recipe:',
          )}</p>
          <div class="coast3d-recipe-mini">
            ${q.items
              .map((it) => {
                const name = this.t(it.ingredient.name.zh, it.ingredient.name.en);
                const unit = this.t(it.ingredient.unit.zh, it.ingredient.unit.en);
                const price = it.pack
                  ? this.t(`${it.pack.packQty}${unit}$${it.pack.packPrice}`, `${it.pack.packQty} for $${it.pack.packPrice}`)
                  : `$${it.unitPrice}/${unit}`;
                return `<span>${it.ingredient.emoji} ${esc(name)} <b>${it.qty}${esc(unit)}</b>（${esc(price)}）</span>`;
              })
              .join('')}
          </div>
          <div class="coast3d-basket-grid">
            ${q.items
              .map((it) => {
                const count = m.counts[it.ingredient.id] ?? 0;
                const name = this.t(it.ingredient.name.zh, it.ingredient.name.en);
                const unit = this.t(it.ingredient.unit.zh, it.ingredient.unit.en);
                return `
                  <div class="coast3d-basket-row">
                    <div class="coast3d-basket-info">
                      <span class="coast3d-basket-emoji">${it.ingredient.emoji}</span>
                      <div>
                        <strong>${esc(name)}</strong>
                        <small>${it.pack ? this.t(`${it.pack.packQty}${unit} $${it.pack.packPrice}`, `${it.pack.packQty} for $${it.pack.packPrice}`) : this.t(`每${unit} $${it.unitPrice}`, `$${it.unitPrice} / ${unit}`)}</small>
                      </div>
                    </div>
                    <div class="coast3d-stepper">
                      <button type="button" data-qstep="${it.ingredient.id}" data-delta="-1" aria-label="減少">−</button>
                      <span>${count}</span>
                      <button type="button" data-qstep="${it.ingredient.id}" data-delta="1" aria-label="增加">+</button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
          ${m.feedback ? `<div class="coast3d-quest-feedback ${m.feedbackOk ? 'ok' : 'warn'}">${esc(m.feedback)}</div>` : ''}
          <div class="coast3d-quest-foot">
            ${postmanBtn}
            <div class="coast3d-quest-actions">
              <button type="button" class="coast3d-qbtn ghost" data-qact="story">💬 ${this.t('純聊天', 'Chat')}</button>
              <button type="button" class="coast3d-qbtn primary" data-qact="check-qty">✅ ${this.t('選好了，去算帳！', 'Ready to checkout!')}</button>
            </div>
          </div>
        `;
      } else if (m.phase === 'total') {
        bodyHtml = `
          <p class="coast3d-quest-lead">${this.t(
            '數量完全正確！現在一起來算算看：這些食材<b>總共需要付多少元</b>呢？',
            'Exact quantities! Now let’s calculate: how much is the total cost?',
          )}</p>
          ${this.renderRecipeList(q)}
          <div class="coast3d-math-prompt">${this.t('請問總價是多少元？', 'What is the total cost?')}</div>
          <div class="coast3d-choice-grid">
            ${q.totalChoices.map((v) => `<button type="button" class="coast3d-choice" data-qtotal="${v}">$${v}</button>`).join('')}
          </div>
          ${m.feedback ? `<div class="coast3d-quest-feedback ${m.feedbackOk ? 'ok' : 'warn'}">${esc(m.feedback)}</div>` : ''}
        `;
      } else if (m.phase === 'change') {
        bodyHtml = `
          <p class="coast3d-quest-lead">${this.t(
            `算得超準！總共是 <b>$${q.totalCost}</b>。現在你付給阿橘 <b>$${q.budget}</b>，應該要<b>找回多少元</b>呢？`,
            `Spot on! The total is $${q.totalCost}. You pay $${q.budget}—how much change should you get back?`,
          )}</p>
          <div class="coast3d-change-eq">
            <span>💰 $${q.budget}</span>
            <b>−</b>
            <span>🧺 $${q.totalCost}</span>
            <b>=</b>
            <span class="coast3d-change-q">?</span>
          </div>
          <div class="coast3d-choice-grid">
            ${q.changeChoices.map((v) => `<button type="button" class="coast3d-choice" data-qchange="${v}">$${v}</button>`).join('')}
          </div>
          ${m.feedback ? `<div class="coast3d-quest-feedback ${m.feedbackOk ? 'ok' : 'warn'}">${esc(m.feedback)}</div>` : ''}
        `;
      } else {
        bodyHtml = `
          <div class="coast3d-quest-success-box">
            <div class="coast3d-quest-trophy">🧺✨</div>
            <h3>${this.t('結帳滿分！食材裝好籃子囉！', 'Checkout complete! Basket packed!')}</h3>
            <p class="coast3d-formula">${esc(this.t(q.formulaZh, q.formulaEn))}</p>
            <p>${this.t(
              '阿橘已經把新鮮食材包得整整齊齊，還找回剛剛好的零錢！快送回<b>月灣廣場</b>交給<b>柯基麵包師阿麥</b>吧！',
              'Marmalade packed your basket and handed back the exact change! Hurry back to Milo at Crescent Square!',
            )}</p>
          </div>
          <div class="coast3d-quest-foot">
            <span></span>
            <div class="coast3d-quest-actions">
              <button type="button" class="coast3d-qbtn primary" data-qact="close">🏃 ${this.t('帶回月灣廣場！', 'Return to Square!')}</button>
            </div>
          </div>
        `;
      }

      this.modalEl.innerHTML = `
        <section class="coast3d-quest-card" style="--npc-accent:${cat.accent}" role="dialog" aria-modal="true">
          <div class="coast3d-quest-head">
            <div class="coast3d-dialogue-speaker">
              <span class="coast3d-dialogue-badge">🧺</span>
              <strong class="coast3d-dialogue-name">${esc(this.t(cat.name.zh, cat.name.en))}</strong>
              <small class="coast3d-dialogue-role">${this.t('橘帆市集結帳台', 'Tangerine Market Stall')}</small>
            </div>
            <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
          </div>
          ${bodyHtml}
        </section>
      `;
      return;
    }

    if (m.kind === 'bakery-complete') {
      this.modalEl.innerHTML = `
        <section class="coast3d-quest-card coast3d-quest-celebrate" style="--npc-accent:#e38a42" role="dialog" aria-modal="true">
          <div class="coast3d-quest-head">
            <div class="coast3d-dialogue-speaker">
              <span class="coast3d-dialogue-badge">🥐</span>
              <strong class="coast3d-dialogue-name">${this.t('柯基麵包師阿麥', 'Milo the Corgi Baker')}</strong>
              <small class="coast3d-dialogue-role">${this.t('任務完成！', 'Quest Complete!')}</small>
            </div>
            <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
          </div>
          <div class="coast3d-quest-success-box">
            <div class="coast3d-quest-trophy">🎉🥐✨</div>
            <h3>${this.t(`「${m.pastryName.zh}」香噴噴出爐啦！`, `"${m.pastryName.en}" is fresh out of the oven!`)}</h3>
            <p class="coast3d-formula">${esc(this.t(m.formulaZh, m.formulaEn))}</p>
            <div class="coast3d-reward-pills">
              ${
                m.rewarded
                  ? `<span>🪙 +${m.coins} ${this.t('金幣', 'Coins')}</span><span>⭐ +${m.xp} ${this.t('寵物 XP', 'Pet XP')}</span>${m.evolved ? `<span>🌟 ${this.t('寵物進化啦！', 'Pet Evolved!')}</span>` : ''}`
                  : `<span>🏅 ${this.t('今日 6 次獎勵已領滿 · 數學練習成功！', 'Daily 6 rewards claimed · Great practice!')}</span>`
              }
            </div>
          </div>
          <div class="coast3d-quest-foot">
            ${dailyTag}
            <div class="coast3d-quest-actions">
              <button type="button" class="coast3d-qbtn secondary" data-qact="new-bakery">🥖 ${this.t('再接一單', 'Another order')}</button>
              <button type="button" class="coast3d-qbtn primary" data-qact="close">${this.t('太棒了！', 'Awesome!')}</button>
            </div>
          </div>
        </section>
      `;
      return;
    }

    if (m.kind === 'postman-intro') {
      const q = m.draft;
      const rabbit = getNpcStory('rabbit-mailman');
      const lines = q.card.clues[q.langMode];
      this.modalEl.innerHTML = `
        <section class="coast3d-quest-card" style="--npc-accent:${rabbit.accent}" role="dialog" aria-modal="true">
          <div class="coast3d-quest-head">
            <div class="coast3d-dialogue-speaker">
              <span class="coast3d-dialogue-badge">✉️</span>
              <strong class="coast3d-dialogue-name">${esc(this.t(rabbit.name.zh, rabbit.name.en))}</strong>
              <small class="coast3d-dialogue-role">${this.t('郵差信件大作戰', 'Mystery Postcard Quest')}</small>
            </div>
            <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
          </div>
          <p class="coast3d-quest-lead">${this.t(
            '叮咚！這張明信片忘了寫收件人名字，只留下三條線索！你能讀懂線索，親手送到正確的鄰居手上嗎？',
            'Ding-dong! This postcard has three clues instead of a name! Can you read carefully and deliver it to the right island neighbor?',
          )}</p>
          ${this.renderLangBar(q.langMode)}
          <div class="coast3d-postcard">
            <div class="coast3d-postcard-stamp">📮 MOONBAY</div>
            <h4>${this.t('致：某位月灣好鄰居', 'To: A Mystery Moonbay Neighbor')}</h4>
            <ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
          </div>
          <div class="coast3d-quest-foot">
            ${dailyTag}
            <div class="coast3d-quest-actions">
              <button type="button" class="coast3d-qbtn ghost" data-qact="story">💬 ${this.t('純聊天', 'Just chat')}</button>
              <button type="button" class="coast3d-qbtn primary" data-qact="accept-postman">✉️ ${this.t('接下送信任務！', 'Accept Postcard!')}</button>
            </div>
          </div>
        </section>
      `;
      return;
    }

    if (m.kind === 'postman-card' && this.postman) {
      const q = this.postman;
      const lines = q.card.clues[q.langMode];
      const hintHtml =
        q.hintLevel >= 1
          ? `<div class="coast3d-quest-hint">
              <div>🧭 <b>${this.t('方向提示', 'Direction hint')}：</b>${esc(this.t(q.card.directionHint.zh, q.card.directionHint.en))}</div>
              ${q.hintLevel >= 2 ? `<div>📍 <b>${this.t('區域提示', 'District hint')}：</b>${this.t(`收件人就在「${q.card.district.zh}」喔！`, `Look around "${q.card.district.en}"!`)}</div>` : ''}
            </div>`
          : '';
      this.modalEl.innerHTML = `
        <section class="coast3d-quest-card" style="--npc-accent:#d0845c" role="dialog" aria-modal="true">
          <div class="coast3d-quest-head">
            <div class="coast3d-dialogue-speaker">
              <span class="coast3d-dialogue-badge">✉️</span>
              <strong class="coast3d-dialogue-name">${this.t('神秘明信片線索', 'Mystery Postcard Clues')}</strong>
              <small class="coast3d-dialogue-role">${this.t('找到收件人後按「互動」遞交', 'Talk to the right NPC to deliver')}</small>
            </div>
            <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
          </div>
          ${this.renderLangBar(q.langMode)}
          <div class="coast3d-postcard">
            <div class="coast3d-postcard-stamp">📮 POST</div>
            <h4>${this.t('致：某位月灣好鄰居', 'To: A Mystery Moonbay Neighbor')}</h4>
            <ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
          </div>
          ${hintHtml}
          <div class="coast3d-quest-foot">
            <button type="button" class="coast3d-qbtn danger-link" data-qact="abandon-postman">${this.t('換一封信', 'Change postcard')}</button>
            <div class="coast3d-quest-actions">
              ${q.hintLevel < 2 ? `<button type="button" class="coast3d-qbtn secondary" data-qact="postman-hint">💡 ${this.t(q.hintLevel === 0 ? '方向小提示' : '顯示區域', q.hintLevel === 0 ? 'Direction hint' : 'Reveal district')}</button>` : ''}
              ${!m.fromHud ? `<button type="button" class="coast3d-qbtn ghost" data-qact="story">💬 ${this.t('純聊天', 'Chat')}</button>` : ''}
              <button type="button" class="coast3d-qbtn primary" data-qact="close">${this.t('繼續找人！', 'Keep exploring!')}</button>
            </div>
          </div>
        </section>
      `;
      return;
    }

    if (m.kind === 'postman-wrong') {
      const npc = getNpcStory(m.npcId);
      this.modalEl.innerHTML = `
        <section class="coast3d-quest-card" style="--npc-accent:${npc.accent}" role="dialog" aria-modal="true">
          <div class="coast3d-quest-head">
            <div class="coast3d-dialogue-speaker">
              <span class="coast3d-dialogue-badge">${npc.badge}</span>
              <strong class="coast3d-dialogue-name">${esc(this.t(npc.name.zh, npc.name.en))}</strong>
              <small class="coast3d-dialogue-role">${esc(this.t(m.npcDistrict.zh, m.npcDistrict.en))}</small>
            </div>
            <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
          </div>
          <p class="coast3d-quest-lead">${this.t(
            `咦？這封神秘明信片好像不是寄給我的喔～我是住在<b>${m.npcDistrict.zh}</b>的<b>${npc.name.zh}</b>。再仔細對照一下明信片上的地點、穿著和興趣線索吧，你可以做到的！`,
            `Hmm? This mystery postcard isn't for me—I'm ${npc.name.en} from ${m.npcDistrict.en}. Check the location and outfit clues again, you've got this!`,
          )}</p>
          <div class="coast3d-quest-foot">
            <span></span>
            <div class="coast3d-quest-actions">
              <button type="button" class="coast3d-qbtn secondary" data-qact="open-postman-hud">✉️ ${this.t('再看一次線索', 'Check clues again')}</button>
              <button type="button" class="coast3d-qbtn primary" data-qact="close">${this.t('繼續尋找', 'Keep looking')}</button>
            </div>
          </div>
        </section>
      `;
      return;
    }

    if (m.kind === 'postman-complete') {
      const npc = getNpcStory(m.recipientId);
      this.modalEl.innerHTML = `
        <section class="coast3d-quest-card coast3d-quest-celebrate" style="--npc-accent:${npc.accent}" role="dialog" aria-modal="true">
          <div class="coast3d-quest-head">
            <div class="coast3d-dialogue-speaker">
              <span class="coast3d-dialogue-badge">${npc.badge}</span>
              <strong class="coast3d-dialogue-name">${esc(this.t(npc.name.zh, npc.name.en))}</strong>
              <small class="coast3d-dialogue-role">${this.t('送信成功！', 'Delivered!')}</small>
            </div>
            <button type="button" class="coast3d-dialogue-close" data-qact="close" aria-label="${this.t('關閉', 'Close')}">✕</button>
          </div>
          <div class="coast3d-quest-success-box">
            <div class="coast3d-quest-trophy">🎉✉️🌟</div>
            <h3>${this.t('任務達成！精準送達收件人！', 'Bullseye! Postcard delivered!')}</h3>
            <p>${esc(this.t(m.thankYou.zh, m.thankYou.en))}</p>
            <div class="coast3d-reward-pills">
              ${
                m.rewarded
                  ? `<span>🪙 +${m.coins} ${this.t('金幣', 'Coins')}</span><span>⭐ +${m.xp} ${this.t('寵物 XP', 'Pet XP')}</span>${m.evolved ? `<span>🌟 ${this.t('寵物進化啦！', 'Pet Evolved!')}</span>` : ''}`
                  : `<span>🏅 ${this.t('今日 6 次獎勵已領滿 · 閱讀探險成功！', 'Daily 6 rewards claimed · Great reading!')}</span>`
              }
            </div>
          </div>
          <div class="coast3d-quest-foot">
            ${dailyTag}
            <div class="coast3d-quest-actions">
              <button type="button" class="coast3d-qbtn primary" data-qact="close">${this.t('開心收下！', 'Yay!')}</button>
            </div>
          </div>
        </section>
      `;
    }
  }

  private bindEvents() {
    const { signal } = this.abort;

    this.hudEl.addEventListener(
      'click',
      (e) => {
        const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-qhud]');
        if (!btn) return;
        const kind = btn.dataset.qhud;
        if (kind === 'bakery' && this.bakery) {
          this.openModal({ kind: 'bakery-reminder' }, null);
        } else if (kind === 'deed-go') {
          this.host.onFollow?.();
        } else if (kind === 'deed-hint') {
          this.deeds?.hint();
        } else if (kind === 'deed' && this.deeds?.active) {
          this.openModal({ kind: 'deed-card' }, null);
        } else if (kind === 'lantern' && this.lantern) {
          this.openModal({ kind: 'lantern-card' }, null);
        } else if (kind === 'postman' && this.postman) {
          this.openModal({ kind: 'postman-card', fromHud: true }, null);
        }
      },
      { signal },
    );

    this.modalEl.addEventListener(
      'click',
      (e) => {
        if (e.target === this.modalEl) {
          this.closeModal();
          return;
        }
        const target = e.target as HTMLElement;

        const diffBtn = target.closest<HTMLElement>('[data-qdiff]');
        if (diffBtn && this.modal.kind === 'deed-intro') {
          this.difficulty = diffBtn.dataset.qdiff as QuestDifficulty;
          this.renderModal();
          return;
        }
        if (diffBtn && this.modal.kind === 'lantern-intro') {
          this.difficulty = diffBtn.dataset.qdiff as QuestDifficulty;
          this.modal = { kind: 'lantern-intro', draft: generateLanternQuest(this.difficulty, this.lastWord) };
          this.renderModal();
          return;
        }
        if (diffBtn && this.modal.kind === 'bakery-intro') {
          this.difficulty = diffBtn.dataset.qdiff as QuestDifficulty;
          this.modal = { kind: 'bakery-intro', draft: generateBakeryQuest(this.difficulty) };
          this.renderModal();
          return;
        }

        const langBtn = target.closest<HTMLElement>('[data-qlang]');
        if (langBtn) {
          const mode = langBtn.dataset.qlang as PostcardLangMode;
          this.langMode = mode;
          if (this.modal.kind === 'postman-intro') {
            this.modal.draft.langMode = mode;
            this.renderModal();
          } else if (this.modal.kind === 'postman-card' && this.postman) {
            this.postman.langMode = mode;
            this.renderModal();
          }
          return;
        }

        const stepBtn = target.closest<HTMLElement>('[data-qstep]');
        if (stepBtn && this.modal.kind === 'bakery-checkout') {
          const id = stepBtn.dataset.qstep!;
          const delta = Number(stepBtn.dataset.delta || 0);
          const cur = this.modal.counts[id] ?? 0;
          this.modal.counts[id] = Math.max(0, Math.min(9, cur + delta));
          this.modal.feedback = undefined;
          this.renderModal();
          return;
        }

        const totalBtn = target.closest<HTMLElement>('[data-qtotal]');
        if (totalBtn && this.modal.kind === 'bakery-checkout' && this.bakery) {
          const picked = Number(totalBtn.dataset.qtotal);
          if (picked === this.bakery.totalCost) {
            audio.chime(3);
            this.modal.phase = 'change';
            this.modal.feedback = undefined;
          } else {
            const hint = this.bakery.discount
              ? this.t(
                  `差一點點喔！先算每種食材的金額加起來，別忘了減去 $${this.bakery.discount.amount} 的市集折扣！`,
                  `Almost! Add each item first, then remember the $${this.bakery.discount.amount} market discount!`,
                )
              : this.t(
                  '差一點點喔！可以把每種食材「數量 × 單價」分別算好，再全部加起來！',
                  'So close! Multiply each item’s quantity by its price, then add them up!',
                );
            this.modal.feedback = hint;
            audio.beep(false);
            this.modal.feedbackOk = false;
          }
          this.renderModal();
          return;
        }

        const changeBtn = target.closest<HTMLElement>('[data-qchange]');
        if (changeBtn && this.modal.kind === 'bakery-checkout' && this.bakery) {
          const picked = Number(changeBtn.dataset.qchange);
          if (picked === this.bakery.change) {
            this.bakery.stage = 'return-bakery';
            audio.sfx('coin');
            this.modal.phase = 'packed';
            this.modal.feedback = undefined;
            this.syncMarkers();
            this.renderHud();
          } else {
            this.modal.feedback = this.t(
              `再想一下喔：用零用金 $${this.bakery.budget} 減掉總價 $${this.bakery.totalCost} 等於多少呢？`,
              `Try again: what is $${this.bakery.budget} minus $${this.bakery.totalCost}?`,
            );
            audio.beep(false);
            this.modal.feedbackOk = false;
          }
          this.renderModal();
          return;
        }

        const actBtn = target.closest<HTMLElement>('[data-qact]');
        if (!actBtn) return;
        const act = actBtn.dataset.qact;
        if (act?.startsWith('accept-')) audio.sfx('decorate');

        if (act === 'close') {
          this.closeModal();
        } else if (act === 'story') {
          const npc = this.modalNpcId;
          this.closeModal();
          if (npc) this.host.onOpenStory(npc);
        } else if (act === 'deliver-postman-here') {
          const npc = this.modalNpcId;
          if (npc) this.attemptPostmanDelivery(npc);
        } else if (act === 'accept-bakery' && this.modal.kind === 'bakery-intro') {
          this.bakery = this.modal.draft;
          this.syncMarkers();
          this.renderHud();
          this.closeModal();
          this.host.onNotice(this.t('🥖 已接下採買任務！往西北邊去橘帆市集找阿橘吧！', '🥖 Order accepted! Head northwest to Tangerine Market!'), 3000);
        } else if (act === 'accept-deed' && this.modal.kind === 'deed-intro') {
          this.startDeed(this.modal.card);
        } else if (act === 'again-deed') {
          const card = DEEDS.find((d) => d.id === actBtn.dataset.deed);
          if (card) this.openModal({ kind: 'deed-intro', card }, null);
        } else if (act === 'deed-hint') {
          this.closeModal();
          this.deeds?.hint();
        } else if (act === 'abandon-deed') {
          this.deeds?.stop();
          this.closeModal();
          this.syncMarkers();
          this.renderHud();
        } else if (act === 'accept-lantern' && this.modal.kind === 'lantern-intro') {
          this.startLantern(this.modal.draft);
        } else if (act === 'new-lantern') {
          this.openModal({ kind: 'lantern-intro', draft: generateLanternQuest(this.difficulty, this.lastWord) }, 'penguin-keeper');
        } else if (act === 'lantern-hint' && this.lantern) {
          this.lanterns?.showHint();
          this.closeModal();
          this.host.onNotice(this.t('💡 正確的燈籠正在跳動，找找看！', '💡 The right lantern is bouncing. Look for it!'), 2800);
        } else if (act === 'abandon-lantern') {
          this.lantern = null;
          this.lanterns?.end();
          this.syncMarkers();
          this.renderHud();
          this.openModal({ kind: 'lantern-intro', draft: generateLanternQuest(this.difficulty, this.lastWord) }, 'penguin-keeper');
        } else if (act === 'new-bakery') {
          const draft = generateBakeryQuest(this.difficulty);
          this.openModal({ kind: 'bakery-intro', draft }, 'corgi-baker');
        } else if (act === 'abandon-bakery') {
          this.bakery = null;
          this.syncMarkers();
          this.renderHud();
          this.closeModal();
        } else if (act === 'check-qty' && this.modal.kind === 'bakery-checkout' && this.bakery) {
          const mismatch = this.bakery.items.find((it) => (this.modal.kind === 'bakery-checkout' ? this.modal.counts[it.ingredient.id] : 0) !== it.qty);
          if (mismatch) {
            const name = this.t(mismatch.ingredient.name.zh, mismatch.ingredient.name.en);
            const unit = this.t(mismatch.ingredient.unit.zh, mismatch.ingredient.unit.en);
            const cur = this.modal.counts[mismatch.ingredient.id] ?? 0;
            this.modal.feedback = this.t(
              `再檢查看看食譜喔！「${name}」需要 ${mismatch.qty} ${unit}，目前籃子裡是 ${cur} ${unit}。`,
              `Check the recipe! You need ${mismatch.qty} ${name}, but you picked ${cur}.`,
            );
            audio.beep(false);
            this.modal.feedbackOk = false;
          } else {
            audio.chime(1);
            this.modal.phase = 'total';
            this.modal.feedback = undefined;
          }
          this.renderModal();
        } else if (act === 'accept-postman' && this.modal.kind === 'postman-intro') {
          this.postman = this.modal.draft;
          this.syncMarkers();
          this.renderHud();
          this.closeModal();
          this.host.onNotice(this.t('✉️ 神秘明信片已收進背包！找到線索裡的居民按「互動」即可送出！', '✉️ Postcard packed! Find the right neighbor and press Talk to deliver!'), 3200);
        } else if (act === 'postman-hint' && this.postman) {
          this.postman.hintLevel = Math.min(2, this.postman.hintLevel + 1) as 0 | 1 | 2;
          this.renderModal();
        } else if (act === 'abandon-postman') {
          const prev = this.postman?.card.recipientId;
          this.postman = null;
          this.syncMarkers();
          this.renderHud();
          const draft = generatePostmanQuest(this.langMode, prev);
          this.openModal({ kind: 'postman-intro', draft }, 'rabbit-mailman');
        } else if (act === 'open-postman-hud' && this.postman) {
          this.openModal({ kind: 'postman-card', fromHud: true }, null);
        }
      },
      { signal },
    );
  }

  public destroy() {
    this.abort.abort();
    this.hudEl.remove();
    this.modalEl.remove();
  }
}
