import './life.css';
import { FOLK, clock, season } from '../../lib/life-rules.mjs';
import { ROOM_SIZES, pieceOf, settle, type Placed } from '../../lib/room-rules.mjs';
import type { PetInstance, RoomPlacement } from '../types';
import { Controls } from './controls';
import { HALL, Hall } from './museum';
import { Room } from './room';
import { Play, type PlayApp } from './play';
import { Stage } from './stage';
import { LifeStore } from './store';
import { Tunes } from './tunes';
import { el } from './ui';
import { GLYPH, esc, nameOf, say, ware } from './words';
import { ledger } from './panels';

export { LifeStore };
export type VisitedRoom = { ownerStudentId: string; ownerName: string; themeId: string; placements: RoomPlacement[]; activePet: PetInstance | null; reactions?: Record<string, number>; house?: { size: number; wall: string | null; floor: string | null; name: string } };
export interface LifeApp extends PlayApp { pet(): PetInstance | undefined; ask(what: 'feed' | 'outfit' | 'prizes'): void; saveRoom(): Promise<void>; react(owner: string, reaction: string): Promise<Record<string, number>>; scene(name: 'room' | 'visit'): void }
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const GROUPS: [string, string, string, (p: NonNullable<ReturnType<typeof pieceOf>>) => boolean][] = [['all', '全部', 'All', () => true], ['rest', '牀椅', 'Beds & seats', p => ['bed', 'seat'].includes(p.cat)], ['table', '桌櫃', 'Tables', p => ['table', 'storage'].includes(p.cat)], ['cook', '廚浴', 'Kitchen & bath', p => ['kitchen', 'bath', 'diy'].includes(p.cat)], ['light', '燈飾', 'Lights', p => p.cat === 'light'], ['deco', '擺設', 'Decor', p => ['decor', 'plant', 'toy', 'music'].includes(p.cat) && p.layer === 'furniture'], ['rug', '地毯', 'Rugs', p => p.layer === 'rug'], ['wall', '掛牆', 'Wall', p => p.layer === 'wall']];

/** Everything on the screen while a pupil is in a room: their own, a classmate's or a resident's. */
export class LifeView {
  readonly root: HTMLElement; private stage!: Stage; private host: HTMLElement; private hud: HTMLElement; private curtain: HTMLElement; private controls!: Controls; private play: Play; private tunes: Tunes;
  room?: Room; visiting?: VisitedRoom; private cabin?: string; private museum?: 'home' | 'town'; private donated = 0; private scene: 'none' | 'room' = 'none'; private hidden = false; private locked = false; private turnId = 0; private moving = false; private dead = false; private lostAt = -Infinity; private radio = false;
  private tray = 'all'; private dirty = false; private saver = 0; private beat = 0; private hinted = ''; private spoken = new Set<string>(); private aim = '';
  constructor(place: HTMLElement, private app: LifeApp) {
    this.root = el('life-root'); this.host = el('life-view'); this.hud = el('life-hud'); this.curtain = el('life-curtain shut', '<div><i></i><p></p></div>'); this.root.append(this.host, this.hud, this.curtain); place.append(this.root); this.root.lang = app.locale;
    this.tunes = new Tunes(app.audio);
    this.play = new Play(app, { root: this.root, hud: this.hud, town: false, release: () => this.controls.release(), emote: name => this.room?.emote(name), feel: () => {}, house: who => void this.call(who), hall: () => void this.hall(), rebuilt: async () => { if (this.room && !this.visiting && !this.cabin) await this.home(); }, save: () => this.saveNow() });
    this.hud.addEventListener('click', this.tapHud); addEventListener('keydown', this.keys); this.beat = window.setInterval(() => this.minute(), 5000); app.audio.setTheme('quiet'); this.build();
  }
  private get zh() { return this.app.locale === 'zh-HK'; }
  private t(zh: string, en: string) { return this.zh ? zh : en; }
  private get store() { return this.app.store; }
  private get catalog() { return this.app.state().catalog; }
  private hour = () => clock(this.store.now()).hour;
  private get busy() { return this.play.talk.open || this.play.panel.open || this.moving; }

  // ---- the canvas ------------------------------------------------------------------------------------------------------------
  private build() {
    this.stage = new Stage(this.host); this.stage.onLost = () => void this.revive();
    this.controls = new Controls(this.stage.renderer.domElement, this.host, {
      tap: p => { if (!this.busy) this.room?.tap(p); }, zoom: k => { if (!this.busy) this.room?.zoomBy(k); }, act: () => this.act(), turn: by => { if (!this.busy) this.room?.rotate(by); },
      press: p => !this.busy && Boolean(this.room?.press(p)), drag: p => this.room?.drag(p), drop: () => this.room?.drop(),
      key: k => { if (this.play.talk.open || this.play.panel.open || this.moving) return false; if (this.room?.editing) { if (k === 'delete' || k === 'backspace') { this.room.removeSelected(); return true; } if (k === 'r' || k === 'q') { this.room.turnSelected(k === 'r' ? 90 : -90); return true; } } else if (k === 'i' || k === 'p') { this.play.open(k === 'i' ? 'pockets' : 'phone'); return true; } return false; },
    });
  }
  /** A tablet that takes the graphics away gets a fresh canvas and the same place, once in a while; then the pupil is asked. */
  private async revive() {
    if (this.dead) return; const again = performance.now() - this.lostAt > 30000; this.lostAt = performance.now(); const editing = this.room?.editing; this.shut(this.t('正在重新打開畫面…', 'Opening the picture again…')); await wait(400); if (this.dead) return;
    if (!again) { this.curtain.querySelector('p')!.innerHTML = `${this.t('這部裝置的圖像停止了。', 'The graphics stopped on this device.')}<br>`; const b = el('life-pill main', this.t('再試一次', 'Try again'), 'button'); b.addEventListener('click', () => { this.lostAt = -Infinity; void this.revive(); }, { once: true }); this.curtain.querySelector('p')!.append(b); return; }
    this.rebuild(); if (this.museum) await this.hall(this.museum); else if (this.visiting) await this.visit(this.visiting); else { await this.home(); if (editing) this.edit(true); }
  }
  private rebuild() { this.controls.dispose(); this.drop(); try { this.stage.dispose(); } catch { /* It is already gone. */ } this.build(); }
  private drop() { this.room?.dispose(); this.room = undefined; }
  private shut(text = '') { this.curtain.classList.add('shut'); this.curtain.querySelector('p')!.textContent = text; }
  /** Close the curtain, change the scene behind it, open it again. Only the newest request finishes. */
  private async change(make: (progress: (part: number) => void) => Promise<Room>, ready?: () => void) {
    const turn = ++this.turnId; this.moving = true; this.controls.release(); this.play.talk.close(); this.play.panel.close(); this.setHint(null); await this.saveNow(); const open = !this.curtain.classList.contains('shut'); this.shut(); if (open) await wait(420); if (turn !== this.turnId || this.dead) return false;
    this.stage.stop(); this.drop(); this.hud.replaceChildren(); const bar = this.curtain.querySelector('i')!; bar.style.setProperty('--p', '0'); const late = window.setTimeout(() => { if (turn === this.turnId) this.curtain.querySelector('p')!.textContent = this.t('正在佈置房間…', 'Getting the room ready…'); }, 500);
    try {
      await this.stage.ready(); const view = await make(part => bar.style.setProperty('--p', String(Math.min(1, part)))); if (turn !== this.turnId || this.dead) { view.dispose(); return false; }
      this.room = view; view.steer = () => { if (this.busy) return { x: 0, y: 0, run: false }; if (this.museum && this.donated !== (this.store.state.total.given ?? 0)) void this.hall(this.museum); return this.controls.read(); }; this.stage.show(view); await this.stage.warm(view); if (turn !== this.turnId || this.dead) return false;
    } finally { clearTimeout(late); }
    this.scene = this.root.dataset.scene = 'room'; this.moving = false; ready?.(); this.furnish(); if (!this.hidden && !this.locked) this.stage.start(); this.music(); requestAnimationFrame(() => requestAnimationFrame(() => { if (turn === this.turnId) this.curtain.classList.remove('shut'); })); return true;
  }

  // ---- where to be -----------------------------------------------------------------------------------------------------------
  private styles() { const s = this.app.state().room, st = this.store.state.styles; return { wall: st.wall && this.owns(st.wall) ? st.wall : s.themeId, floor: st.floor && this.owns(st.floor) ? st.floor : s.themeId }; }
  private owns(theme: string) { return this.app.state().inventory.some(i => i.itemId === 'room:' + theme && i.quantity > 0); }
  private actorPet() { const p = this.app.pet(); return p ? { speciesId: p.speciesId, stage: p.stage, equippedWearables: this.catalog.wearablesPaused ? [] : p.equippedWearables } : null; }
  private get snow() { const c = clock(this.store.now()); return season(c.month, c.date) === 'snow' ? 1 : 0; }
  private roomEvents(own: boolean) { return { sound: (n: string, d?: number) => this.play.sounds.play(n, d ? 1 + (d % 5) * .04 : 1), music: (on: boolean) => { this.radio = on; this.music(); }, use: (kind: string) => this.use(kind), hint: (t: string | null) => this.setHint(t ? { label: t } : null), changed: (p: Placed[]) => { if (!own) return; this.app.state().room.placements = p as RoomPlacement[]; this.aim = this.look(); this.dirty = true; clearTimeout(this.saver); this.saver = window.setTimeout(() => void this.saveNow(), 2500); this.drawTray(); }, selected: (p: Placed | null) => this.root.toggleAttribute('data-chosen', Boolean(p)), refused: () => { this.play.sounds.play('no'); this.note(this.t('這裏放不下。', 'It does not fit here.')); }, exhibit: (id: string) => { if (id === 'keeper') { void this.play.chat('owl-astronomer'); return; } this.play.sounds.play('open'); this.play.read(id); }, full: () => { this.play.sounds.play('no'); this.note(this.t('沒有位置了，先收起一些傢俱吧。', 'No room left. Put something away first.')); } }; }
  /** What the present scene was built from. While it still holds there is no reason to build it again. */
  private look() { const p = this.app.pet(), dress = p ? [p.speciesId, this.catalog.wearablesPaused ? [] : p.equippedWearables] : null; return JSON.stringify([dress, this.styles(), this.store.state.house.size, this.app.state().room.placements.map(x => [x.itemId, x.x, x.y, x.rotation].join()).sort()]); }
  /** Back to the game from another tab: to where the pupil was, if that is still as it was. */
  async arrive() {
    this.music(); if (this.aim && this.aim === this.look()) { this.app.scene('room'); if (!this.moving) this.furnish(); return; } await this.home();
  }
  restock() { if (!this.moving && this.scene !== 'none') { this.drawTray(); this.play.purse(); } }
  get unsaved() { return this.dirty; }
  async home(editing = false) {
    this.visiting = undefined; this.cabin = this.museum = undefined; this.aim = this.look(); this.radio = false; this.app.scene('room'); const { wall, floor } = this.styles(), size = ROOM_SIZES[this.store.state.house.size];
    const ok = await this.change(async progress => { const r = new Room(this.stage, { catalog: this.catalog, size, wall, floor, placements: this.app.state().room.placements, pet: this.actorPet(), hour: this.hour, snow: this.snow }, this.roomEvents(true)); await r.load(progress); return r; }, () => { if (editing) this.room!.setEditing(true); }); if (ok && !editing) void this.greet();
  }
  async visit(room: VisitedRoom) {
    this.aim = '';    this.visiting = room; this.cabin = this.museum = undefined; this.radio = false; this.app.scene('visit'); const h = room.house, size = ROOM_SIZES[h?.size ?? 0] ?? ROOM_SIZES[0];
    await this.change(async progress => { const r = new Room(this.stage, { catalog: this.catalog, size, wall: h?.wall ?? room.themeId, floor: h?.floor ?? room.themeId, placements: room.placements, pet: room.activePet ? { speciesId: room.activePet.speciesId, stage: room.activePet.stage, equippedWearables: this.catalog.wearablesPaused ? [] : room.activePet.equippedWearables ?? [] } : null, hour: this.hour, snow: this.snow }, this.roomEvents(false)); await r.load(progress); return r; });
  }
  /** A resident's house: their favourite set, arranged by the same rules as the pupil's. */
  private async call(who: string) {
    const f = FOLK[who], size = ROOM_SIZES[0], list = this.catalog.furniture.filter(x => x.roomId === f.theme).map(x => x.id); let id = 0; const rows: Placed[] = []; const spots: Record<string, [number, number, number][]> = { rug: [[5, 4, 0], [1, 6, 0]], wall: [[6, 2, 0], [2, 2, 270], [7, 2, 90], [0, 2, 0]], furniture: [[.5, 0, 0], [9.5, 0, 0], [5.5, 0, 0], [0, 3.5, 90], [12, 3.5, 270], [6, 4.5, 0], [0, 7, 0], [12, 7, 0], [9, 5, 0], [3, 5, 0]] };
    for (const itemId of list) { const p = pieceOf(itemId); if (!p) continue; const at = spots[p.layer].shift(); if (at) rows.push({ id: 'c' + id++, itemId, x: at[0], y: at[1], rotation: at[2], layer: p.layer }); }
    this.aim = ''; this.cabin = who; this.museum = undefined; this.radio = false; await this.change(async progress => { const r = new Room(this.stage, { catalog: this.catalog, size, wall: f.theme, floor: f.theme, placements: settle(rows, size).placed as RoomPlacement[], pet: this.actorPet(), hour: this.hour, snow: this.snow, door: '回家' }, this.roomEvents(false)); await r.load(progress); return r; });
    this.note(this.t(`${f.name['zh-HK']}的家：主人在外面散步，歡迎隨便看看。`, `${f.name['en-US']}’s house. They are out, but you are welcome to look around.`));
  }

  /** The museum's hall, with everything the pupil has donated in its place. `from`: where the door leads back to. */
  async hall(from: 'home' | 'town' = 'home') {
    this.aim = ''; this.visiting = undefined; this.cabin = undefined; this.museum = from; this.donated = this.store.state.total.given ?? 0; this.radio = false; this.app.scene('room'); const given = new Set(Object.entries(this.store.state.book).filter(([, b]) => b.given).map(([id]) => id)), style = 'aurora-observatory';
    const ok = await this.change(async progress => { const r = new Room(this.stage, { catalog: this.catalog, size: HALL, wall: style, floor: 'sunny-oak', placements: [], pet: this.actorPet(), hour: this.hour, snow: this.snow, door: from === 'town' ? '回到小鎮' : '回家', hall: step => Hall.build(this.stage.palette, given, step) }, this.roomEvents(false)); await r.load(progress); return r; });
    if (ok) this.note(given.size ? this.t(`月灣博物館：你捐出的 ${given.size} 件展品都在這裏。`, `Moonbay Museum: the ${given.size} finds you donated are all here.`) : this.t('展覽廳還是空的。捐出第一件發現，它就會擺在這裏！', 'The hall is still empty. Donate your first find and it will be shown here!'));
  }

  // ---- doing ----------------------------------------------------------------------------------------------------------------
  private act() { if (this.play.talk.open) { this.play.talk.next(); return; } if (this.busy) return; if (this.room && !this.room.editing) this.room.act(); }
  private use(kind: string) {
    if (kind === 'door') { if (this.museum === 'town') this.app.go('park'); else if (this.cabin || this.museum) void this.home(); else if (this.visiting) this.app.go('visit'); else this.app.go('park'); return; }
    if (this.visiting && ['mirror', 'diy', 'food'].includes(kind)) return; if (kind === 'piano') this.play.open('piano'); else if (kind === 'telescope') this.play.open('sky'); else if (kind === 'diy') this.play.open('craft'); else if (kind === 'mirror') this.app.ask('outfit'); else if (kind === 'food') this.app.ask('feed');
  }
  emote(name: string) { if (name === 'eat') this.room?.eat(); else if (name === 'sleep') this.room?.nap(); else if (name === 'happy') this.room?.play(); else this.room?.emote(name); }
  /** The look of the pet has changed: draw the place again with it. */
  async refresh() { if (this.museum) await this.hall(this.museum); else if (this.visiting) await this.visit(this.visiting); else await this.home(this.room?.editing); }

  // ---- people ---------------------------------------------------------------------------------------------------------------
  private async greet() { const s = this.store.state; if (this.spoken.has('home')) return; this.spoken.add('home'); if (!s.taught) { await wait(900); if (this.room && !this.busy) this.note(this.t('走到門口，或按「出門」，到小鎮逛逛吧！', 'Walk to the door, or press “Go out”, to explore the town!')); } else if (s.letters.some(l => !l.read)) this.note(this.t('有新信件！打開手機的信箱看看。', 'You have mail! Look on your phone.')); }

  // ---- panels ----------------------------------------------------------------------------------------------------------------

  // ---- the room editor -------------------------------------------------------------------------------------------------------
  edit(on: boolean) { if (!this.room || this.visiting || this.cabin || this.museum) return; this.room.setEditing(on); this.root.toggleAttribute('data-chosen', false); this.furnish(); if (!on) { void this.saveNow(); this.play.sounds.play('big'); } else this.play.sounds.play('open'); }
  get editing() { return Boolean(this.room?.editing); }
  private left(id: string) { return (this.app.state().inventory.find(i => i.itemId === id)?.quantity ?? 0) - this.app.state().room.placements.filter(p => p.itemId === id).length; }
  private drawTray() {
    const box = this.hud.querySelector('.life-stock'); if (!box) return; const at = box.scrollLeft, zh = this.zh; for (const b of this.hud.querySelectorAll<HTMLElement>('.life-editor .life-tabs button')) b.setAttribute('aria-selected', String(b.dataset.id === this.tray)); const score = this.hud.querySelector('.life-editor .life-live'); if (score) { const h = ledger(this.play.desk()); score.innerHTML = `${GLYPH.star}${h.stars} · ${h.total.toLocaleString()}`; }
    if (this.tray === 'walls' || this.tray === 'floors') { const st = this.styles(), now = this.tray === 'walls' ? st.wall : st.floor; box.innerHTML = this.catalog.rooms.filter(r => this.owns(r.id)).map(r => `<button data-act="${this.tray}" data-id="${r.id}" aria-pressed="${r.id === now}" class="style ${r.id === now ? 'on' : ''}"><img src="${r.art}" alt="" loading="lazy"><small>${esc(r.name[this.app.locale])}</small></button>`).join('') + `<button data-act="themes" class="more"><span>${GLYPH.shop}</span><small>${this.t('更多主題', 'More')}</small></button>`; }
    else { const test = GROUPS.find(g => g[0] === this.tray)![3], items = this.app.state().inventory.filter(i => i.quantity > 0 && ware(this.catalog, i.itemId) && pieceOf(i.itemId) && test(pieceOf(i.itemId)!)).map(i => ({ id: i.itemId, left: this.left(i.itemId) })).sort((a, b) => +(b.left > 0) - +(a.left > 0)); box.innerHTML = items.map(i => `<button data-act="put" data-id="${i.id}" ${i.left > 0 ? '' : 'disabled'} aria-label="${esc(nameOf(this.catalog, i.id, zh))} ×${Math.max(0, i.left)}"><img src="${ware(this.catalog, i.id)!.art}" alt="" loading="lazy" draggable="false"><b>${Math.max(0, i.left)}</b><small>${esc(nameOf(this.catalog, i.id, zh))}</small></button>`).join('') + `<button data-act="furniture" class="more"><span>${GLYPH.shop}</span><small>${this.t('選購傢俱', 'Get more')}</small></button>`; } box.scrollLeft = at;
  }
  private async restyle(kind: 'walls' | 'floors', id: string) { const r = this.play.try_({ kind: 'style', [kind === 'walls' ? 'wall' : 'floor']: id }); if (!r) return; if (kind === 'walls') { this.app.state().room.themeId = id; this.dirty = true; } await this.home(true); }
  /** Send the arrangement to the server; furniture just made must be known there first. */
  async saveNow() { clearTimeout(this.saver); if (!this.dirty) return; this.dirty = false; try { await this.store.flush(); await this.app.saveRoom(); } catch (e) { this.dirty = true; clearTimeout(this.saver); this.saver = window.setTimeout(() => void this.saveNow(), 15000); if ((e as { status?: number }).status) this.app.toast((e as Error).message, true); } }

  // ---- heads-up display ------------------------------------------------------------------------------------------------------
  private furnish() {
    const t = (zh: string, en: string) => this.t(zh, en), round = (act: string, glyph: string, label: string, cls = '') => `<button class="life-round ${cls}" data-act="${act}"><span>${GLYPH[glyph]}</span><small>${label}</small></button>`, app = (action: string, glyph: string, label: string, cls = '') => `<button class="life-round ${cls}" data-action="${action}"><span>${GLYPH[glyph]}</span><small>${label}</small></button>`;
    const turn = `<div class="life-turn"><button data-act="left" aria-label="${t('向左轉', 'Turn left')}">${GLYPH.left}</button><button data-act="right" aria-label="${t('向右轉', 'Turn right')}">${GLYPH.right}</button></div>`, hint = `<div class="life-do"><button class="life-act" data-act="act" hidden><span></span><b></b></button></div>`, notes = '<div class="life-notes-box" aria-live="polite"></div><div class="life-chips"></div>'; let html = '';
    if (this.editing) html = `<div class="life-editor"><div class="life-top"><button class="life-pill" data-act="clear">${GLYPH.clear}${t('全部收起', 'Clear all')}</button><span class="life-live"></span><button class="life-pill main" data-act="done">${GLYPH.check}${t('完成', 'Done')}</button></div><div class="life-tools"><button data-act="spin">${GLYPH.turn}<small>${t('旋轉', 'Turn')}</small></button><button data-act="away">${GLYPH.store}<small>${t('收起', 'Store')}</small></button></div>${turn}<div class="life-tray"><div class="life-tabs">${[...GROUPS.map(g => [g[0], g[1], g[2]]), ['walls', '牆壁', 'Walls'], ['floors', '地板', 'Floors']].map(([id, zh, en]) => `<button data-act="group" data-id="${id}">${t(zh, en)}</button>`).join('')}</div><div class="life-stock"></div></div></div>${notes}`;
    else if (this.visiting) { const v = this.visiting, icons = ['♥', '★', '!', '👏', '✿', '✦']; html = `<div class="life-clock"><small>${t('參觀', 'Visiting')}</small><b>${esc(v.ownerName)}</b></div><div class="life-side">${app('back-home', 'home', t('回家', 'Home'), 'go')}<button class="life-round" data-tab="visit"><span>${GLYPH.visit}</span><small>${t('其他同學', 'Others')}</small></button></div>${turn}<div class="life-react">${this.catalog.reactions.map((r, i) => `<button data-act="react" data-id="${r}"><span>${icons[i]}</span><small>${v.reactions?.[r] || 0}</small></button>`).join('')}</div>${hint}${notes}`; }
    else if (this.cabin || this.museum) html = `<div class="life-clock"></div><div class="life-side">${round('leave', this.museum === 'town' ? 'door' : 'home', this.museum === 'town' ? t('回小鎮', 'To town') : t('回家', 'Home'), 'go')}</div>${turn}${hint}${notes}`;
    else { const phone = `<div class="life-bagrow">${round('phone', 'phone', t('手機', 'Phone'), 'phone')}${round('pockets', 'bag', t('口袋', 'Pockets'), 'bag')}</div>`, purse = `<div class="life-purse"><span class="life-money" title="${t('金幣', 'Gold')}">${GLYPH.gold}<b data-p="gold"></b></span><span class="life-money" title="${t('貝幣', 'Shells')}">${GLYPH.shells}<b data-p="shells"></b></span><span class="life-money">${GLYPH.miles}<b data-p="miles"></b></span></div>`; html = `<div class="life-clock"></div>${purse}<div class="life-side">${round('out', 'door', t('出門', 'Go out'), 'go')}${app('decorate', 'sofa', t('佈置', 'Decorate'))}${app('open-feed', 'food', t('餵食', 'Feed'))}${this.catalog.wearablesPaused ? '' : app('open-outfit', 'shirt', t('換裝', 'Outfit'))}${app('play', 'play', t('玩耍', 'Play'))}${app('sleep', 'moon', t('休息', 'Rest'))}${app('arcade-prize-bag', 'prize', t('獎品袋', 'Prizes'))}</div>${phone}${turn}${hint}${notes}`; }
    this.hud.innerHTML = html; this.root.toggleAttribute('data-editing', this.editing); if (this.room) this.room.tray = this.hud.querySelector<HTMLElement>('.life-tray')?.offsetHeight ?? 0; this.hinted = ''; this.minute(); this.play.purse(); this.play.dots(); this.drawTray();
  }
  private minute() {
    if (this.dead || !this.store.ready) return; this.store.tick(); const box = this.hud.querySelector('.life-clock'), html = this.play.clockText(); if (box && !this.visiting && box.innerHTML !== html) box.innerHTML = html; if (this.scene !== 'none' && !this.hidden) this.music();
  }
  private music() { if (this.hidden || this.locked || this.scene === 'none') return; this.tunes.hushed = false; const h = this.hour(); this.tunes.play(this.radio ? h >= 17 ? 'evening' : 'day' : h >= 21 || h < 5 ? 'night' : 'home', !this.radio && h >= 5 && h < 21 ? 'cottage' : undefined); }
  private setHint(h: { label: string } | null) {
    const key = JSON.stringify(h); if (key === this.hinted) return; this.hinted = key; const b = this.hud.querySelector<HTMLElement>('.life-act'); if (!b) return; b.hidden = !h; if (h) { b.querySelector('b')!.textContent = say(h.label, this.zh); b.querySelector('span')!.innerHTML = GLYPH.paw; }
  }
  private note(text: string) { this.play.note(text); }
  private tapHud = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]'); if (!b || this.moving) return; e.stopPropagation(); void this.app.audio.unlock(); const id = b.dataset.id ?? '', a = b.dataset.act!; if (a !== 'act') this.play.sounds.play('tap');
    ({ act: () => this.act(), phone: () => this.play.open('phone'), pockets: () => this.play.open('pockets'), out: () => this.app.go('park'), leave: () => this.use('door'), left: () => this.room?.rotate(-1), right: () => this.room?.rotate(1), done: () => this.edit(false), spin: () => this.room?.turnSelected(), away: () => this.room?.removeSelected(), clear: () => void this.clearRoom(), group: () => { this.tray = id; const s = this.hud.querySelector('.life-stock'); if (s) s.scrollLeft = 0; this.drawTray(); }, put: () => void this.room?.add(id), walls: () => void this.restyle('walls', id), floors: () => void this.restyle('floors', id), themes: () => { this.edit(false); this.app.go('shop', 'rooms'); }, furniture: () => { this.edit(false); this.app.go('shop', 'furniture'); }, react: () => void this.sendReaction(id) } as Record<string, () => void>)[a]?.();
  };
  private async clearRoom() { if (await this.play.talk.say(null, this.t('要把全部傢俱收起嗎？', 'Put all the furniture away?'), [this.t('全部收起', 'Yes, all of it'), this.t('不要', 'No')]) === 0) this.room?.clearAll(); }
  private async sendReaction(id: string) { try { const list = await this.app.react(this.visiting!.ownerStudentId, id); this.play.sounds.play('get'); this.room?.emote(id); for (const b of this.hud.querySelectorAll<HTMLElement>('.life-react button')) b.querySelector('small')!.textContent = String(list[b.dataset.id!] ?? 0); } catch (e) { this.app.toast((e as Error).message, true); } }
  private keys = (e: KeyboardEvent) => { if (this.hidden || this.locked || document.querySelector('#modalRoot > *')) return; if (!this.play.key(e) && e.key === 'Escape' && this.editing) this.edit(false); };

  // ---- coming and going ------------------------------------------------------------------------------------------------------
  /** Another tab covers the game: keep the place, but draw and play nothing. */
  hide() { if (this.hidden) return; this.tunes.stop(); this.hidden = true; this.controls.enabled = false; this.controls.release(); this.stage.stop(); void this.saveNow(); void this.store.flush(); }
  purse() { this.play.purse(); }
  show() { if (!this.hidden) return; this.hidden = false; this.controls.enabled = true; this.stage.resize(); if (!this.locked && this.scene !== 'none' && !this.moving) this.stage.start(); this.minute(); this.play.purse(); this.play.dots(); this.music(); }
  setLocked(on: boolean) { this.locked = on; this.controls.enabled = !on && !this.hidden; if (on) { this.controls.release(); this.stage.stop(); void this.saveNow(); void this.store.flush(); } else if (!this.hidden && this.scene !== 'none' && !this.moving) this.stage.start(); }
  get at() { return this.scene; }
  dispose() { this.dead = true; this.turnId++; clearInterval(this.beat); clearTimeout(this.saver); removeEventListener('keydown', this.keys); void this.saveNow(); this.tunes.stop(); this.play.dispose(); this.controls.dispose(); this.drop(); this.stage.dispose(); this.root.remove(); }
}
