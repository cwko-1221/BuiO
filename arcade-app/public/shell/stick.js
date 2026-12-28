// Steering: arrow keys or WASD, a thumb anywhere on the left half of the screen, or the mouse button held down
// towards where to go. `origin` gives the place on screen that the mouse steers from.
import { element } from './kit.js';
const MOVE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
export class Stick {
  constructor(root, { actions = {}, origin = () => ({ x: innerWidth / 2, y: innerHeight / 2 }) } = {}) {
    this.origin = origin; this.mouse = null;
    this.held = new Set(); this.x = 0; this.y = 0; this.off = false; this.finger = null; this.touch = matchMedia('(pointer: coarse)').matches;
    this.el = element('<div class="stick"><i></i></div>'); root.append(this.el); this.root = root; const stop = this.stop = new AbortController(), o = { signal: stop.signal };
    addEventListener('keydown', e => { if (e.target.matches?.('input,textarea,select')) return; if (MOVE[e.code]) { this.held.add(e.code); e.preventDefault(); } else if (!e.repeat && !this.off && actions[e.code]) { e.preventDefault(); actions[e.code](); } }, o);
    addEventListener('keyup', e => this.held.delete(e.code), o); addEventListener('blur', () => { this.held.clear(); this.lift(); }, o);
    root.addEventListener('pointerdown', e => { if (this.off || this.finger !== null || e.target.closest('button,a,.panel')) return; if (e.pointerType === 'mouse') { if (!e.button) this.mouse = { x: e.clientX, y: e.clientY }; return; } if (e.clientX > innerWidth * .6) return; this.finger = e.pointerId; this.cx = e.clientX; this.cy = e.clientY; this.el.style.left = this.cx + 'px'; this.el.style.top = this.cy + 'px'; this.el.classList.add('on'); this.drag(e); }, o);
    addEventListener('pointermove', e => { if (e.pointerId === this.finger) this.drag(e); else if (this.mouse && e.pointerType === 'mouse') this.mouse = { x: e.clientX, y: e.clientY }; }, o); for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { if (e.pointerId === this.finger) this.lift(); if (e.pointerType === 'mouse') this.mouse = null; }, o);
  }
  drag(e) { const R = 58; let dx = e.clientX - this.cx, dy = e.clientY - this.cy; const l = Math.hypot(dx, dy); if (l > R * 1.5) { this.cx += dx * (1 - R * 1.5 / l); this.cy += dy * (1 - R * 1.5 / l); this.el.style.left = this.cx + 'px'; this.el.style.top = this.cy + 'px'; } const k = Math.min(1, R / (l || 1)); dx *= k; dy *= k; this.x = Math.abs(dx) < 7 && Math.abs(dy) < 7 ? 0 : dx / R; this.y = Math.abs(dx) < 7 && Math.abs(dy) < 7 ? 0 : dy / R; this.el.firstChild.style.transform = `translate(${dx}px,${dy}px)`; }
  lift() { this.finger = null; this.mouse = null; this.x = this.y = 0; this.el.classList.remove('on'); this.el.firstChild.style.transform = ''; }
  read() { if (this.off) return { x: 0, y: 0 }; let x = this.x, y = this.y; for (const k of this.held) { x += MOVE[k][0]; y += MOVE[k][1]; } if (this.mouse) { const o = this.origin(), dx = this.mouse.x - o.x, dy = this.mouse.y - o.y, l = Math.hypot(dx, dy), k = l < 26 ? 0 : Math.min(1, l / 120) / l; x += dx * k; y += dy * k; } return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }; }
  close() { this.stop.abort(); this.el.remove(); }
}
/** Two thumbs: the left half walks, the right half aims and fires. A mouse aims by itself and fires while held; Space fires straight ahead. */
export class Twin {
  constructor(root, { actions = {}, origin = () => ({ x: innerWidth / 2, y: innerHeight / 2 }) } = {}) {
    this.origin = origin; this.held = new Set(); this.space = false; this.off = false; this.mouse = null; this.down = false; this.touch = matchMedia('(pointer: coarse)').matches; this.last = this.touch ? 'touch' : 'keys';
    this.sides = [0, 1].map(i => { const el = element(`<div class="stick ${i ? 'aim' : ''}"><i></i></div>`); root.append(el); return { el, id: null, x: 0, y: 0, cx: 0, cy: 0 }; }); const stop = this.stop = new AbortController(), o = { signal: stop.signal };
    addEventListener('keydown', e => { if (e.target.matches?.('input,textarea,select')) return; if (MOVE[e.code]) { this.held.add(e.code); this.last = 'keys'; e.preventDefault(); } else if (e.code === 'Space') { if (!e.target.closest?.('button')) e.preventDefault(); if (!this.off) this.space = true; } else if (!e.repeat && !this.off && actions[e.code]) { e.preventDefault(); actions[e.code](); } }, o);
    addEventListener('keyup', e => { this.held.delete(e.code); if (e.code === 'Space') this.space = false; }, o); addEventListener('blur', () => this.clear(), o);
    root.addEventListener('pointerdown', e => {
      if (this.off || e.target.closest('button,a,.panel')) return; if (e.pointerType === 'mouse') { if (!e.button) { this.down = true; this.last = 'mouse'; this.mouse = { x: e.clientX, y: e.clientY }; } return; }
      const side = this.sides[e.clientX > innerWidth * .46 ? 1 : 0]; if (side.id !== null) return; this.last = 'touch'; Object.assign(side, { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: 0, y: 0 }); this.place(side); side.el.classList.add('on'); this.drag(side, e);
    }, o);
    addEventListener('pointermove', e => { const side = this.sides.find(s => s.id === e.pointerId); if (side) this.drag(side, e); else if (e.pointerType === 'mouse') { this.mouse = { x: e.clientX, y: e.clientY }; if (e.movementX || e.movementY) this.last = 'mouse'; } }, o);
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { const side = this.sides.find(s => s.id === e.pointerId); if (side) this.lift(side); if (e.pointerType === 'mouse') this.down = false; }, o);
  }
  place(side) { side.el.style.left = side.cx + 'px'; side.el.style.top = side.cy + 'px'; }
  drag(side, e) { const R = 58; let dx = e.clientX - side.cx, dy = e.clientY - side.cy; const l = Math.hypot(dx, dy); if (l > R * 1.5) { side.cx += dx * (1 - R * 1.5 / l); side.cy += dy * (1 - R * 1.5 / l); this.place(side); } const k = Math.min(1, R / (l || 1)); dx *= k; dy *= k; const still = Math.hypot(dx, dy) < 8; side.x = still ? 0 : dx / R; side.y = still ? 0 : dy / R; side.el.firstChild.style.transform = `translate(${dx}px,${dy}px)`; }
  lift(side) { side.id = null; side.x = side.y = 0; side.el.classList.remove('on'); side.el.firstChild.style.transform = ''; }
  clear() { this.held.clear(); this.space = this.down = false; this.sides.forEach(s => this.lift(s)); }
  /** x, y: walking. fire: whether to shoot. aim: an angle, or null for "wherever is best". far: 0 to 1, how far a thumb or mouse reaches. */
  read() {
    if (this.off) return { x: 0, y: 0, fire: false, aim: null, far: 1 }; const [walk, gun] = this.sides; let { x, y } = walk; for (const k of this.held) { x += MOVE[k][0]; y += MOVE[k][1]; } const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (gun.id !== null) { const m = Math.hypot(gun.x, gun.y); return { x, y, fire: true, aim: m ? Math.atan2(gun.y, gun.x) : null, far: m || 1 }; }
    if (this.last === 'mouse' && this.mouse) { const o = this.origin(), dx = this.mouse.x - o.x, dy = this.mouse.y - o.y; return { x, y, fire: this.down || this.space, aim: Math.atan2(dy, dx), far: Math.min(1, Math.hypot(dx, dy) / (innerHeight * .5)), pixels: Math.hypot(dx, dy) }; }
    return { x, y, fire: this.space, aim: null, far: 1 };
  }
  close() { this.stop.abort(); this.sides.forEach(s => s.el.remove()); }
}
