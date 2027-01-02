/** One way of steering for the house: press and drag to walk, tap to go or use, two fingers or the wheel to zoom, arrows and WASD too. */
export type Tap = { x: number; y: number };
export type ControlEvents = { tap(p: Tap): void; zoom(by: number): void; act(): void; turn?(by: number): void; press?(p: Tap): boolean; drag?(p: Tap): void; drop?(p: Tap): void; key?(key: string): boolean };
const KEYS: Record<string, [number, number]> = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
export class Controls {
  private held = new Set<string>(); private points = new Map<number, Tap & { x0: number; y0: number; moved: boolean; grabbed: boolean }>(); private spread = 0; private stick: HTMLElement; private knob: HTMLElement; private stop = new AbortController(); private lead = -1;
  enabled = true; run = false; private dir = { x: 0, y: 0 };
  constructor(private surface: HTMLElement, host: HTMLElement, private on: ControlEvents) {
    this.stick = document.createElement('div'); this.stick.className = 'life-stick'; this.stick.innerHTML = '<i></i>'; this.stick.hidden = true; this.knob = this.stick.firstElementChild as HTMLElement; host.append(this.stick);
    const signal = this.stop.signal, o = { signal }; surface.style.touchAction = 'none';
    surface.addEventListener('pointerdown', this.down, o); window.addEventListener('pointermove', this.move, o); window.addEventListener('pointerup', this.up, o); window.addEventListener('pointercancel', this.up, o); window.addEventListener('blur', () => this.release(), o); document.addEventListener('visibilitychange', () => this.release(), o);
    surface.addEventListener('wheel', e => { e.preventDefault(); this.on.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0022)); }, { signal, passive: false }); surface.addEventListener('contextmenu', e => e.preventDefault(), o);
    window.addEventListener('keydown', e => { if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input,textarea,select,[contenteditable]')) return; const key = e.key.toLowerCase(); if (!this.enabled) return;
      if (this.on.key?.(key)) { e.preventDefault(); return; } if (KEYS[key]) { this.held.add(key); e.preventDefault(); } else if (key === 'shift') this.held.add(key); else if ((key === ' ' || key === 'e' || key === 'enter') && !e.repeat && !(e.target as HTMLElement).closest?.('button,a')) { e.preventDefault(); this.on.act(); } else if (key === 'q') this.on.turn?.(-1); else if (key === 'r') this.on.turn?.(1); }, o);
    window.addEventListener('keyup', e => this.held.delete(e.key.toLowerCase()), o);
  }
  private spot(e: PointerEvent) { const r = this.surface.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private down = (e: PointerEvent) => {
    if (e.button > 0) return; const p = this.spot(e); (this.surface as HTMLElement).focus({ preventScroll: true }); this.points.set(e.pointerId, { ...p, x0: p.x, y0: p.y, moved: false, grabbed: this.points.size === 0 && Boolean(this.on.press?.(p)) });
    if (this.points.size === 1) this.lead = e.pointerId; if (this.points.size === 2) { this.steer(0, 0); this.stick.hidden = true; this.spread = this.gap(); for (const q of this.points.values()) { q.moved = true; if (q.grabbed) { q.grabbed = false; this.on.drop?.(q); } } }
  };
  private gap() { const [a, b] = [...this.points.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }
  private move = (e: PointerEvent) => {
    const q = this.points.get(e.pointerId); if (!q) return; Object.assign(q, this.spot(e));
    if (this.points.size === 2) { const g = this.gap(); if (this.spread > 0 && g > 0) this.on.zoom(this.spread / g); this.spread = g; return; }
    if (e.pointerId !== this.lead) return; const dx = q.x - q.x0, dy = q.y - q.y0, d = Math.hypot(dx, dy); if (!q.moved && d < 11) return; q.moved = true; if (q.grabbed) { this.on.drag?.(q); return; } if (!this.enabled) return;
    if (this.stick.hidden) { this.stick.hidden = false; this.stick.style.transform = `translate(${q.x0}px,${q.y0}px)`; } const reach = 52, k = Math.min(1, d / reach); this.steer(dx / d * k, dy / d * k); this.knob.style.transform = `translate(${dx / d * k * 34}px,${dy / d * k * 34}px)`;
  };
  private up = (e: PointerEvent) => {
    const q = this.points.get(e.pointerId); if (!q) return; Object.assign(q, this.spot(e)); this.points.delete(e.pointerId); if (e.pointerId === this.lead) { this.steer(0, 0); this.stick.hidden = true; }
    if (q.grabbed) { this.on.drop?.(q); if (!q.moved) this.on.tap(q); } else if (!q.moved && e.type === 'pointerup' && this.points.size === 0) this.on.tap(q);
  };
  private steer(x: number, y: number) { this.dir.x = x; this.dir.y = y; }
  release() { this.held.clear(); this.points.clear(); this.steer(0, 0); this.stick.hidden = true; }
  /** The wished direction on the screen, 0..1 long, and whether to run. */
  read() {
    if (!this.enabled) return { x: 0, y: 0, run: false }; let { x, y } = this.dir; const stick = Math.hypot(x, y);
    if (!stick) { for (const key of this.held) if (KEYS[key]) { x += KEYS[key][0]; y += KEYS[key][1]; } const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } }
    return { x, y, run: stick > .93 || this.held.has('shift') };
  }
  dispose() { this.stop.abort(); this.stick.remove(); }
}
