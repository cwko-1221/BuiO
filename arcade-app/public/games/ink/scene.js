// 墨彩大作戰: draws a Field (field.js). It never changes a score or a rule. The teacher's screen uses the same picture, seen whole.
import { sheet, clamp, L } from '../../shell/kit.js';
import { R } from './field.js';
export const A = '/arcade/games/ink/assets/';
const { W, H, CELL, TAU, TEAMS } = R, COS = Math.cos(50 * Math.PI / 180), HERO_SCALE = .62, FONT = 'Inter, "Noto Sans TC", "PingFang HK", "Microsoft JhengHei", sans-serif';
const TALL = { book: 1.7, pencil: 1.7, tube: 1.7, eraser: 1.6, cup: 5.4, tape: 1.7, sharp: 1.9, blocks: 3.4, cart: 4.2, candy: 1.7, donut: 1.8, planter: 2.4, popcorn: 3.2, bench: 2, lolly: 4.4, cone: 2.6, chimney: 3.4, skylight: 2, tank: 4.4, vent: 2, boxes: 1.9, dish: 3.4, hut: 4.2, pipe: 1.6 };
const INKS = [0xffffff, ...TEAMS.slice(1).map(t => t.color), 0x3d1c78], WAYS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'], ART = { sw: 'se', w: 'e', nw: 'ne' };
export const wayOf = a => WAYS[Math.round(((a % TAU) + TAU) % TAU / (TAU / 8)) % 8];
const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Wet, raised paint: a light rim on the side of the lamp, a dark one opposite, thin seams between colours and small glints. */
const WET = `precision highp float;
uniform sampler2D uPaint; uniform vec2 uPixel; uniform float uTime; varying vec2 outTexCoord;
vec4 at(vec2 o) { return texture2D(uPaint, outTexCoord + o * uPixel); }
float wave(vec2 p) { return sin(p.x + sin(p.y * 1.3)) * sin(p.y * 1.1 + sin(p.x * .7)); }
void main() {
  vec4 c = at(vec2(0.)); if (c.a < .03) discard;
  vec4 lit = at(vec2(-2.6, 2.6)), dim = at(vec2(2.6, -2.6)); float body = smoothstep(.25, .6, c.a); vec3 ink = c.rgb / c.a;
  float rise = lit.a - dim.a, seam = length(lit.rgb - dim.rgb) * min(lit.a, dim.a); vec2 p = outTexCoord / uPixel;
  float shine = smoothstep(.72, .95, wave(p * .045 + 2.) * .6 + wave(p * .11 + uTime * .25) * .5);
  vec3 col = ink * (1. - seam * .2 + wave(p * .02) * .035); col = mix(col, vec3(1.), max(-rise, 0.) * .62); col *= 1. - max(rise, 0.) * .34; col = mix(col, vec3(1.), shine * .3);
  gl_FragColor = vec4(col, 1.) * body * .96;
}`;

/** The rainbow ball: a glossy globe whose bands really roll, while the lamp stays where it is. */
const GLOBE = `precision highp float;
uniform vec3 uU, uV, uInk; varying vec2 outTexCoord;
void main() {
  vec2 p = (outTexCoord - .5) * 2.06; float r = length(p), edge = 1. - smoothstep(.965, 1., r); if (edge <= 0.) discard;
  vec3 n = vec3(p, sqrt(max(0., 1. - r * r))); float lat = dot(n, uU), f = .018, a = abs(lat), side = dot(n, uV);
  vec3 c = uInk; c = mix(c, vec3(1.), smoothstep(.47 + f, .47 - f, a)); c = mix(c, vec3(1., .83, .2), smoothstep(.36 + f, .36 - f, a) * step(0., lat)); c = mix(c, vec3(.35, .8, 1.), smoothstep(.36 + f, .36 - f, a) * step(lat, 0.)); c = mix(c, vec3(1., .42, .68), smoothstep(.13 + f, .13 - f, a)); c = mix(c, vec3(1.), smoothstep(.86 - f, .86 + f, a)); c = mix(c, uInk, smoothstep(.945 - f, .945 + f, a));
  vec3 lamp = normalize(vec3(-.5, .68, .72)); float d = max(0., dot(n, lamp)); c *= .5 + .62 * d; c += uInk * .16 * pow(1. - n.z, 2.) * step(p.y, 0.); c = mix(c, vec3(1.), smoothstep(.955, .985, d) * .85 + pow(d, 14.) * .22);
  c *= 1. - smoothstep(.82, 1., r) * .28; gl_FragColor = vec4(c, 1.) * edge;
}`;
function turn(v, k, a) { const c = Math.cos(a), s = Math.sin(a), d = (v[0] * k[0] + v[1] * k[1]) * (1 - c); return [v[0] * c + k[1] * v[2] * s + k[0] * d, v[1] * c - k[0] * v[2] * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s]; }

function painted(scene, key, w, h, draw) { if (scene.textures.exists(key)) return; const t = scene.textures.createCanvas(key, w, h); draw(t.getContext(), w, h); t.refresh(); }
function paint(scene) {
  for (const [name, big] of [['splat', 1], ['blob', 2.6]]) for (let k = 0; k < 8; k++) painted(scene, name + k, 160 * big, 160 * big, g => {                                    // radius 64 stands for the size in the rules; the lobes reach a little past it
    let s = k * 31 + 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; g.scale(big, big); g.fillStyle = '#fff'; g.filter = 'blur(1.5px)'; const n = 17, p = Array.from({ length: n }, (_, i) => { const a = i / n * TAU + r() * .2, d = 60 + (i % 2 ? r() * 14 : -r() * 9); return [80 + Math.cos(a) * d, 80 + Math.sin(a) * d]; }); g.beginPath(); for (let i = 0; i <= n; i++) { const a = p[i % n], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!i) g.moveTo(...m); else g.quadraticCurveTo(...a, ...m); } g.fill();
    for (let i = 0; i < 4; i++) { const a = r() * TAU, d = 66 + r() * 7, q = 3 + r() * 4; g.beginPath(); g.arc(80 + Math.cos(a) * d, 80 + Math.sin(a) * d, q, 0, 7); g.fill(); }
  });
  painted(scene, 'dab', 64, 64, g => { const r = g.createRadialGradient(32, 32, 18, 32, 32, 31); r.addColorStop(0, '#fff'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  painted(scene, 'glow', 128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#ffffffff'); r.addColorStop(.35, '#ffffff66'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  painted(scene, 'shade', 128, 80, g => { g.scale(1, .625); const r = g.createRadialGradient(64, 64, 10, 64, 64, 62); r.addColorStop(0, '#0d0a28aa'); r.addColorStop(.6, '#0d0a2877'); r.addColorStop(1, '#0d0a2800'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  painted(scene, 'ring', 256, 256, g => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.stroke(); });
  painted(scene, 'foot', 128, 84, g => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.ellipse(64, 42, 56, 35, 0, 0, 7); g.stroke(); g.fillStyle = '#ffffff44'; g.fill(); });
  painted(scene, 'drop', 48, 48, g => { const r = g.createRadialGradient(19, 17, 2, 24, 24, 21); r.addColorStop(0, '#ffffff'); r.addColorStop(.4, '#ffffff'); r.addColorStop(1, '#d2d2d2'); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(24, 24, 22, 0, 7); g.fill(); g.fillStyle = r; g.beginPath(); g.arc(24, 24, 20, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(17, 16, 5, 3.5, -.7, 0, 7); g.fill(); });
  painted(scene, 'dot', 24, 24, g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(12, 12, 10, 0, 7); g.fill(); });
  painted(scene, 'spark', 48, 48, g => { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 6 : 23; g.lineTo(24 + Math.cos(a) * r, 24 + Math.sin(a) * r); } g.fill(); });
  painted(scene, 'bubble', 160, 160, g => { const r = g.createRadialGradient(70, 60, 20, 80, 80, 76); r.addColorStop(0, '#ffffff0c'); r.addColorStop(.75, '#e4f6ff38'); r.addColorStop(.95, '#ffffffbb'); r.addColorStop(1, '#ffffff33'); g.fillStyle = r; g.beginPath(); g.arc(80, 80, 76, 0, 7); g.fill(); g.fillStyle = '#ffffffdd'; g.beginPath(); g.ellipse(48, 42, 17, 9, -.7, 0, 7); g.fill(); });
  painted(scene, 'warn', 256, 256, g => { const r = g.createRadialGradient(128, 128, 40, 128, 128, 126); r.addColorStop(0, '#ff2d2d22'); r.addColorStop(1, '#ff2d2d88'); g.fillStyle = r; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.setLineDash([24, 14]); g.stroke(); });
  painted(scene, 'mark', 64, 76, g => { g.fillStyle = '#e8402a'; g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(32, 34, 27, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(27, 16, 10, 23, 5); g.fill(); g.beginPath(); g.arc(32, 48, 5.5, 0, 7); g.fill(); });
  painted(scene, 'asking', 72, 80, g => { g.fillStyle = '#fff'; g.strokeStyle = '#2a2450'; g.lineWidth = 4; g.beginPath(); g.roundRect(6, 6, 60, 50, 16); g.fill(); g.stroke(); g.beginPath(); g.moveTo(28, 54); g.lineTo(36, 72); g.lineTo(46, 54); g.fill(); g.fillStyle = '#2a2450'; g.font = '900 38px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('?', 36, 44); });
  painted(scene, 'belt', 120, 120, g => { g.fillStyle = '#a08fd0'; g.fillRect(0, 0, 120, 120); g.strokeStyle = '#ffffffcc'; g.lineWidth = 11; g.lineJoin = 'round'; for (const y of [22, 82]) { g.beginPath(); g.moveTo(30, y); g.lineTo(60, y + 26); g.lineTo(90, y); g.stroke(); } });
  painted(scene, 'arrow', 72, 60, g => { g.fillStyle = '#fff'; g.strokeStyle = '#2a2450'; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(36, 54); g.lineTo(8, 14); g.lineTo(64, 14); g.closePath(); g.stroke(); g.fill(); });
}

export function makeScene() {
  return class InkScene extends Phaser.Scene {
    constructor() { super('ink'); }
    /** field: the battle. hooks: ready, step(dt), frame(scene). watch: the whole arena at once, for the teacher. */
    init({ field, hooks, lite, watch }) { Object.assign(this, { field, hooks, lite, watch, WW: field.map.w * CELL, HH: field.map.h * CELL, floor: 'floor-' + R.floor(field.map.id, field.map.size), big: watch ? Math.max(1.25, 1.75 * field.map.w / W) : 1, word: 0, dabs: [], jolt: 0, dolls: new Map(), blots: new Map(), flying: new Map(), balloons: new Map(), T: 0 }); }
    pic(name, frame, x, y, depth) { return this.add.image(x, y, A + name, frame).setDepth(depth); }
    create() {
      const { field, lite, watch } = this, map = field.map, id = map.id; for (const name of ['hero', 'gear', 'props-' + id, 'things', 'king']) if (!this.textures.exists(A + name)) { const s = sheet(A + name); this.textures.addAtlasJSONHash(A + name, s.image, s.data); } if (!this.textures.exists(this.floor)) this.textures.addImage(this.floor, sheet(A + this.floor).image);
      paint(this); this.add.rectangle(this.WW / 2, this.HH / 2, this.WW + 1600, this.HH + 1600, { studio: 0xb98a5c, park: 0xf0b9c8, roof: 0x232a55 }[id]).setDepth(-101); this.edge(id); this.add.image(this.WW / 2, this.HH / 2, this.floor).setDisplaySize(this.WW, this.HH).setDepth(-100);
      this.belts = map.belts.map(([x, y, w, h, dx, dy]) => { const across = !!dx, long = (across ? w : h) * CELL, wide = (across ? h : w) * CELL, t = this.add.tileSprite((x + w / 2) * CELL, (y + h / 2) * CELL, wide, long, 'belt').setDepth(-99).setAngle(dx > 0 ? -90 : dx < 0 ? 90 : dy < 0 ? 180 : 0); return t; });
      // Paint lives in one picture that only grows; the wet look is worked out when it is drawn.
      this.k = lite ? .4 : .7; const pw = this.WW * this.k, ph = this.HH * this.k; if (this.textures.exists('paint')) this.textures.remove('paint'); this.paint = this.textures.addDynamicTexture('paint', pw, ph); this.dabs = [];
      if (lite) this.wet = this.add.image(this.WW / 2, this.HH / 2, 'paint').setDisplaySize(this.WW, this.HH).setDepth(-90).setAlpha(.94); else this.wet = this.add.shader({ name: 'wet-paint', fragmentSource: WET, setupUniforms: set => { set('uPaint', 0); set('uPixel', [1 / pw, 1 / ph]); set('uTime', this.T); } }, this.WW / 2, this.HH / 2, this.WW, this.HH, ['paint']).setDepth(-90);
      if (id === 'roof') for (const x of [0, this.WW]) for (const y of [0, this.HH]) this.add.rectangle(x ? x - 20 : 20, y ? y - 20 : 20, 41, 41, 0x7d7598).setDepth(-99.9);
      for (let t = 1; t <= field.teams; t++) this.pic('things', 'base-' + t, map.bases[t].x, map.bases[t].y - 2, -80).setScale(.86).setAlpha(.95);
      for (const p of map.pads) this.pic('things', 'pad', p.x, p.y, -78).setScale(.66);
      this.pads = map.pads;
      for (const p of map.props) { const cx = (p.x + p.w / 2) * CELL, cy = (p.y + p.h / 2) * CELL; this.pic('props-' + id, 'prop-' + p.kind, cx, cy - TALL[p.kind] / 2 * COS * CELL, (p.y + p.h) * CELL - 14).setScale(CELL / 56).setData('box', [cx, (p.w / 2) * CELL + 18, (p.y - TALL[p.kind] * COS) * CELL + 20, (p.y + p.h) * CELL - 14]); if (id === 'roof' && ['skylight', 'hut'].includes(p.kind) && !lite) this.add.image(cx, cy + (p.kind === 'hut' ? 70 : 0), 'glow').setTint(0xffd98a).setBlendMode('ADD').setAlpha(.32).setScale(4.4, 3).setDepth((p.y + p.h) * CELL + 2); }
      this.solid = this.children.list.filter(o => o.getData?.('box'));
      if (id === 'roof' && !lite) this.add.rectangle(this.WW / 2, this.HH / 2, this.WW + 1600, this.HH + 1600, 0x1a1f66, .13).setDepth(2950);
      this.movers = map.movers.map(m => ({ m, shade: this.add.image(0, 0, 'shade').setScale(2.6, 2.2).setDepth(-60), img: this.pic('things', 'mover', 0, 0, 0).setScale(.72) }));
      this.zones = [0, 1].map(() => ({ ring: this.add.image(0, 0, 'ring').setTint(0xffd23d).setDepth(-70).setVisible(false), glow: this.add.image(0, 0, 'glow').setTint(0xffd23d).setBlendMode('ADD').setDepth(-71).setVisible(false) }));
      this.warns = Array.from({ length: 14 }, () => ({ area: this.add.image(0, 0, 'warn').setDepth(-66).setVisible(false), fill: this.add.image(0, 0, 'dot').setTint(0xff3a2a).setAlpha(.35).setDepth(-65).setVisible(false), mark: this.add.image(0, 0, 'mark').setScale(.6).setDepth(2900).setVisible(false) })); this.beams = this.add.graphics().setDepth(-64);
      this.kingShade = this.add.image(0, 0, 'shade').setDepth(-60).setVisible(false); this.king = this.pic('king', 'king1-idle-0', 0, 0, 0).setVisible(false);
      this.drops = Array.from({ length: 150 }, () => ({ img: this.add.image(0, 0, 'drop').setVisible(false), shade: this.add.image(0, 0, 'shade').setScale(.24).setDepth(-60).setVisible(false) }));
      const P = (tex, config, depth) => this.add.particles(0, 0, tex, { emitting: false, ...config }).setDepth(depth); this.spray = Object.fromEntries([1, 2, 3, 4, 5].map(t => [t, P('drop', { lifespan: { min: 260, max: 620 }, speed: { min: 60, max: 300 }, gravityY: 520, scale: { start: .46, end: .08 }, tint: INKS[t] }, 2800)]));
      this.fx = { spark: P('spark', { lifespan: { min: 300, max: 700 }, speed: { min: 60, max: 260 }, scale: { start: .5, end: 0 }, rotate: { min: 0, max: 360 }, tint: [0xffe27a, 0xffffff, 0xffc23d] }, 3000), puff: P('dab', { lifespan: { min: 260, max: 560 }, speed: { min: 20, max: 90 }, scale: { start: .5, end: 1.1 }, alpha: { start: .4, end: 0 } }, 60), gold: P('spark', { lifespan: { min: 700, max: 1500 }, speed: { min: 160, max: 620 }, gravityY: 300, scale: { start: .8, end: .1 }, rotate: { min: 0, max: 360 }, tint: [0xffe27a, 0xffffff, 0xff8fc0, 0x8fe0ff] }, 3000) };
      this.rings = Array.from({ length: 16 }, () => this.add.image(0, 0, 'ring').setDepth(2700).setVisible(false)); this.words = Array.from({ length: 10 }, () => this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '28px', fontStyle: '900', color: '#fff', stroke: '#2a2450', strokeThickness: 7 }).setOrigin(.5).setDepth(3100).setVisible(false)); this.word = 0;
      this.globes = Array.from({ length: 4 }, () => { const o = { u: [.62, .5, .605], v: [-.63, .777, 0], ink: [1, 1, 1], x: null }; o.img = this.add.shader({ name: 'ink-globe', fragmentSource: GLOBE, setupUniforms: set => { set('uU', o.u); set('uV', o.v); set('uInk', o.ink); } }, -2000, -2000, 196, 196); return o; });
      this.aim = this.add.graphics().setDepth(-62); this.arrow = this.add.image(0, 0, 'arrow').setScale(.62).setDepth(3050).setVisible(false);
      const me = field.me || { x: this.WW / 2, y: this.HH / 2 }; this.camX = me.x; this.camY = me.y; this.resize(); this.scale.on('resize', this.resize, this); this.events.once('shutdown', () => this.scale.off('resize', this.resize, this)); this.look(1); this.repaint(); this.warm(); this.hooks.ready?.();
    }
    /** What lies around the arena: a raised rim, and the desk, the park or the night sky beyond it. */
    edge(id) {
      const g = this.add.graphics().setDepth(-100.5), [rim, light, dark] = { studio: [0x8f5f38, 0xd9a670, 0x5d3b20], park: [0xe2849f, 0xffc6d6, 0xb25a77], roof: [0x7d7598, 0xb9b2cf, 0x3b3560] }[id];
      let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 240; i++) { const x = -800 + r() * (this.WW + 1600), y = -800 + r() * (this.HH + 1600); if (id === 'roof') g.fillStyle(0xffffff, .25 + r() * .6).fillCircle(x, y, 2 + r() * 4); else if (id === 'park') g.fillStyle([0xffffff, 0xffe0a0, 0xffd0e0][i % 3], .5).fillCircle(x, y, 8 + r() * 16); else if (i < 60) g.fillStyle(0xa87a4c, .5).fillRect(-800, -800 + i * 72, this.WW + 1600, 5); }
      g.fillStyle(0x0d0a28, .22).fillRoundedRect(-44, -30, this.WW + 104, this.HH + 104, 46); g.fillStyle(dark).fillRoundedRect(-44, -44, this.WW + 88, this.HH + 100, 44); g.fillStyle(rim).fillRoundedRect(-44, -44, this.WW + 88, this.HH + 88, 44); g.lineStyle(6, light).strokeRoundedRect(-36, -36, this.WW + 72, this.HH + 72, 38);
    }
    /** Draws every kind of thing once before play, so that nothing stutters the first time it appears. */
    warm() { for (const p of [...Object.values(this.spray), ...Object.values(this.fx)]) p.emitParticleAt(-900, -900, 1); }
    resize() { const { width: w, height: h } = this.scale, a = w / h; if (this.watch) { const room = this.watch.inset || { top: 0, bottom: 0 }, free = h - (room.top + room.bottom) * (h / this.watch.height()); this.viewZoom = Math.min(w / (this.WW + 100), free / (this.HH + 200)); this.cameras.main.setZoom(this.viewZoom); this.cameras.main.centerOn(this.WW / 2, this.HH / 2 - 42 + (room.bottom - room.top) * (h / this.watch.height()) / 2 / this.viewZoom); return; } this.viewH = Math.sqrt(1330 * 750 / a); this.viewW = this.viewH * a; this.viewZoom = h / this.viewH; this.cameras.main.setZoom(this.viewZoom); }
    /** Where a place in the arena is on the page, from 0 to 1. */
    toPage(x, y) { const v = this.cameras.main.worldView; return { x: (x - v.x) / v.width, y: (y - v.y) / v.height }; }

    // -------------------------------------------------------------- paint
    dab(x, y, r, team, turn = hash(x, y)) {
      const k = this.k, s = r * k / 64; if (!team) { this.paint.stamp('dab', undefined, x * k, y * k, { scale: r * k / 26, blendMode: Phaser.BlendModes.ERASE }); return; } const wide = s > .8; this.paint.stamp((wide ? 'blob' : 'splat') + Math.floor(turn * 8), undefined, x * k, y * k, { scale: s * 1.04 / (wide ? 2.6 : 1), rotation: turn * 50, tint: INKS[team] });
    }
    /** Everything again from the grid: at the start, after a gap in the news and after the graphics chip lost its memory. */
    repaint() { const { grid } = this.field; this.paint.clear(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = grid[j * W + i]; if (c) this.dab((i + .5 + (hash(i, j) - .5) * .3) * CELL, (j + .5 + (hash(j, i) - .5) * .3) * CELL, CELL * .82, c, hash(i * 3, j)); } this.paint.render(); this.field.redraw = null; this.field.splats.length = 0; }
    pour() { const s = this.field.splats; if (!s.length) return; for (let i = 0; i < s.length; i += 4) this.dab(s[i] * CELL / 2, s[i + 1] * CELL / 2, s[i + 2] * R.STEP * CELL * 1.04, s[i + 3]); s.length = 0; this.paint.render(); }

    // -------------------------------------------------------------- everyone
    doll(h) {
      let d = this.dolls.get(h.id); if (d && d.key === `${h.team}${h.look}${h.weapon}`) return d; d?.all.forEach(o => o.destroy()); const G = (n, f) => this.pic(n, f, 0, 0, 0); d = { key: `${h.team}${h.look}${h.weapon}`, shade: this.add.image(0, 0, 'shade').setScale(.62, .55).setDepth(-60), foot: this.add.image(0, 0, 'foot').setTint(TEAMS[h.team].color).setScale(h.mine ? .74 : .6).setDepth(-61), pack: G('gear', `pack-${h.team}-s`).setScale(HERO_SCALE / .72), body: G('hero', `hero-${h.look}-s-i`).setScale(HERO_SCALE / .9), tool: G('gear', `${h.weapon}-${h.team}-s`).setScale(HERO_SCALE / .72), bubble: this.add.image(0, 0, 'bubble').setVisible(false), ask: this.add.image(0, 0, 'asking').setScale(.62).setDepth(2920).setVisible(false), bar: this.add.graphics().setDepth(2910), ripple: this.add.image(0, 0, 'foot').setTint(0xffffff).setDepth(-59).setVisible(false) };
      d.name = this.add.text(0, 0, Array.isArray(h.name) ? L(h.name) : h.name, { fontFamily: FONT, fontSize: this.watch ? Math.round(26 * this.big) + 'px' : '19px', fontStyle: '800', color: '#fff', stroke: '#2a2450', strokeThickness: this.watch ? Math.round(6.3 * this.big) : 6 }).setOrigin(.5, 1).setDepth(2905).setAlpha(h.bot ? .72 : 1).setVisible(!h.mine && !(this.watch && h.bot)); d.all = Object.values(d).filter(o => o?.destroy); this.dolls.set(h.id, d); return d;
    }
    hero(h, dt) {
      const d = this.doll(h), me = this.field.me, T = this.T, foe = me && h.team !== me.team, { big } = this, lift = h.lift || 0, way = wayOf(h.a), art = ART[way] || way, flip = !!ART[way], hidden = h.down, dive = h.swim && !h.leap, near = me && Math.hypot(h.x - me.x, h.y - me.y) < 210;
      if (hidden !== d.hidden) { d.hidden = hidden; for (const o of d.all) o.setVisible(!hidden && ![d.bubble, d.ask, d.ripple].includes(o) && (o !== d.name || (!h.mine && !(this.watch && h.bot)))); } if (hidden) return;
      d.sink = (d.sink || 0) + ((dive ? 1 : 0) - (d.sink || 0)) * Math.min(1, dt * 11); const sink = d.sink, unseen = foe && !near ? 1 - sink : 1, run = h.moving > 40; d.beat = (d.beat || 0) + (h.moving || 0) * dt / 26; const step = run ? Math.floor(d.beat) % 6 : 'i', kick = Math.max(0, 1 - (this.field.time - (h.mine ? me.kick || -9 : h.kick || -9)) / .13);
      const bob = run ? Math.abs(Math.sin(d.beat * Math.PI / 3)) * 3 : Math.sin(T * 3 + h.id) * 1.2, x = h.x, y = h.y - lift - 24 * big - bob + sink * 14 * big, s = big * (1 - sink * .3), depth = h.y + 12, back = way === 'n' || way === 'ne' || way === 'nw', side = way === 'e' || way === 'w', px = -Math.cos(h.a) * kick * 7 * big, py = -Math.sin(h.a) * kick * 7 * big;
      d.shade.setPosition(x, h.y + 10).setScale(.62 * big * (1 - lift / 400), .55 * big * (1 - lift / 400)).setAlpha((1 - sink) * .9); d.foot.setPosition(x, h.y + 10).setAlpha((1 - sink) * .95 * (h.mine ? .8 + Math.sin(T * 5) * .2 : 1)).setScale((h.mine ? .8 : .66) * big);
      const tone = h.hit > this.field.time - .1 ? 0xffb0a0 : 0xffffff; d.body.setFrame(`hero-${h.look}-${art}-${step}`).setFlipX(flip).setPosition(x, y).setScale(HERO_SCALE / .9 * s, HERO_SCALE / .9 * s * (1 - sink * .28)).setDepth(depth).setAlpha(unseen * (1 - sink * .45)).setTint(tone);
      d.pack.setFrame(`pack-${h.team}-${art}`).setFlipX(flip).setPosition(x, y).setScale(HERO_SCALE / .72 * s).setDepth(depth + (back || side ? 1 : -1)).setAlpha(unseen * (1 - sink)); d.tool.setFrame(`${h.weapon}-${h.team}-${art}`).setFlipX(flip).setPosition(x + px, y + py).setScale(HERO_SCALE / .72 * s * (h.weapon === 'brush' && h.fire ? 1 + Math.sin(T * 20) * .05 : 1)).setAngle(h.weapon === 'brush' && h.fire ? Math.sin(T * 19) * 16 : 0).setDepth(depth + (back ? -2 : 2)).setAlpha(unseen * (1 - sink));
      d.ripple.setVisible(sink > .3 && unseen > .1 || (dive && foe && h.moving > 60)).setPosition(x, h.y + 4).setScale((.5 + (T * 1.6 + h.id * .37) % 1 * .5) * big).setAlpha((1 - (T * 1.6 + h.id * .37) % 1) * (foe && !near ? .22 : .8)); if (dive && run && (d.wet = (d.wet || 0) - dt) < 0 && unseen > .5) { d.wet = .09; this.spray[h.team].explode(this.lite ? 1 : 2, x, h.y); }
      const safe = h.shield || h.asking; d.bubble.setVisible(safe).setPosition(x, y - 2).setScale((h.asking ? .84 : .76) * big + Math.sin(T * 5) * .02).setDepth(depth + 5).setTint(h.asking ? 0xffffff : 0x9ff0ff); d.ask.setVisible(!!h.asking).setPosition(x, y - 66 * big + Math.sin(T * 4) * 4).setScale(.62 * big); d.name.setPosition(this.watch ? clamp(x, 40, this.WW - 40) : x, this.watch ? Math.max(-76, y - 44 * big - (h.asking ? 40 * big : 0)) : y - 44 - (h.asking ? 40 : 0)).setAlpha(unseen * (h.bot ? .72 : 1));
      if (h.big && !this.lite && Math.random() < dt * 9) this.fx.spark.explode(1, x + (Math.random() - .5) * 50, y + (Math.random() - .5) * 50);
      const show = h.hp < .985 && unseen > .5; if (show || d.barOn) { d.bar.clear(); d.barOn = show; if (show) { const w = 58 * big, bx = x - w / 2, by = y - 43 * big; d.bar.fillStyle(0x1a1438, .85).fillRoundedRect(bx - 2, by - 2, w + 4, 11 * big, 5).fillStyle(h.hp < .35 ? 0xff4a3a : 0x6fe06a).fillRoundedRect(bx, by, Math.max(4, w * h.hp), 7 * big, 3); } }
    }
    everyone(dt) { const { field } = this; for (const [id, d] of this.dolls) if (!field.heroes.has(id)) { d.all.forEach(o => o.destroy()); this.dolls.delete(id); } for (const h of field.heroes.values()) this.hero(h, dt); }

    things(dt) {
      const { field, T } = this, t = field.time; for (const b of this.belts) b.tilePositionY = -T * 190; for (const { m, img, shade } of this.movers) { const at = R.moverAt(m, t); img.setPosition(at.x, at.y - 20).setDepth(at.y + 40); shade.setPosition(at.x + 14, at.y + 12); }
      const pool = (map, live, make, draw) => { for (const [id, o] of map) if (!live.has(id)) { o.forEach(x => x.destroy()); map.delete(id); } for (const [id, c] of live) { let o = map.get(id); if (!o) { o = make(c); map.set(id, o); } draw(c, o); } };
      pool(this.blots, field.things, () => [this.add.image(0, 0, 'shade').setDepth(-60), this.pic('things', 'blot-0', 0, 0, 0)], (c, [shade, img]) => { const s = c.big ? .56 : .46; shade.setPosition(c.x, c.y + 12).setScale(c.big ? .95 : .62); img.setFrame(`${c.big ? 'clot' : 'blot'}-${Math.floor(T * 7 + c.id) % 4}`).setPosition(c.x, c.y - (c.big ? 24 : 14)).setScale(s).setDepth(c.y + 14).setTint(t - c.hit < .12 ? 0xffb0c0 : 0xffffff); });
      pool(this.balloons, new Map(field.drops.map(d => [d.id, d])), d => [this.add.image(d.x, d.y + 8, 'shade').setScale(.45).setDepth(-60), this.pic('things', 'item-' + d.kind, d.x, d.y, d.y + 12).setScale(.42), this.add.image(d.x, d.y, 'bubble').setScale(.48).setDepth(d.y + 13)], (d, o) => { const y = d.y - 26 + Math.sin(T * 2.6 + d.id) * 6; o[1].setY(y); o[2].setY(y); });
      pool(this.flying, field.specials, s => (s.kind === 'ball' ? [this.add.image(0, 0, 'shade').setScale(1.7).setDepth(-60), this.globe(s)] : [this.add.image(0, 0, 'shade').setScale(3).setAlpha(.6).setDepth(-60), this.pic('things', 'cloud-' + s.team, 0, 0, 2850).setAlpha(.94)]), (s, o) => {
        o[0].setPosition(s.x, s.y + 16); if (s.kind === 'ball') { o[1].move(s); if (Math.random() < dt * 30) this.spray[s.team].explode(2, s.x, s.y); }
        else { const me = field.me, over = me && !me.down && Math.abs(me.x - s.x) < 200 && Math.abs(me.y - 30 - (s.y - 210)) < 140; o[1].setAlpha(o[1].alpha + ((over ? .42 : .94) - o[1].alpha) * Math.min(1, dt * 9)).setPosition(s.x, s.y - 210 + Math.sin(T * 2) * 8).setScale(1.12 + Math.sin(T * 3) * .02, 1.12 - Math.sin(T * 3) * .02); for (let i = 0; i < (this.lite ? 1 : 2); i++) if (Math.random() < dt * 40) this.rain(s.x + (Math.random() - .5) * 300, s.y + (Math.random() - .5) * 200, s.team); }
      });
      this.zones.forEach((z, i) => { const d = field.zones[i], on = !!d; z.ring.setVisible(on); z.glow.setVisible(on); if (on) { z.ring.setPosition(d.x, d.y).setScale(d.r / 120 * (1 + Math.sin(T * 4) * .012)).setAlpha(.95); z.glow.setPosition(d.x, d.y).setScale(d.r / 40).setAlpha(.2 + Math.sin(T * 4) * .06); } });
      this.warns.forEach((o, i) => { const w = field.warns[i], on = !!w; o.area.setVisible(on); o.fill.setVisible(on); o.mark.setVisible(on); if (on) { const k = clamp((t - w.from) / (w.at - w.from), 0, 1); o.area.setPosition(w.x, w.y).setScale(w.r / 122).setAlpha(.7 + Math.sin(T * 16) * .2); o.fill.setPosition(w.x, w.y).setScale(w.r / 10 * k); o.mark.setPosition(w.x, w.y - 30 - Math.abs(Math.sin(T * 7)) * 10); } });
      const b = field.boss; this.king.setVisible(!!b); this.kingShade.setVisible(!!b); this.beams.clear();
      if (b) {
        const face = b.move === 'jump' && b.lift > 8 ? 'air-0' : b.move === 'slam' ? 'up-' + Math.floor(T * 6) % 2 : ['spin', 'spawn', 'enter'].includes(b.move) ? 'open-' + Math.floor(T * 6) % 2 : 'idle-' + Math.floor(T * 5) % 4, grow = b.move === 'enter' ? clamp((t - b.since) / 1.4, .05, 1) : 1, squash = b.landed > t - .25 ? 1 - (b.landed + .25 - t) * .9 : 1;
        this.king.setFrame(`king${b.level > 1 ? 2 : 1}-${face}`).setPosition(b.x, b.y - 34 - b.lift).setScale(.74 * grow * (2 - squash), .74 * grow * squash).setDepth(b.y + 60 + (b.lift > 8 ? 2000 : 0)).setTint(t - b.hit < .09 ? 0xffb8d8 : 0xffffff); this.kingShade.setPosition(b.x, b.y + 26).setScale(3.4 * grow * (1 - b.lift / 900), 2.8 * grow * (1 - b.lift / 900)).setAlpha(.85);
        const spin = field.spin, arms = b.level > 1 ? 3 : 2; if (spin) for (let k = 0; k < spin.arms; k++) { const a = spin.a + k * TAU / spin.arms; this.beams.lineStyle(56, 0xff3a2a, .22 + Math.sin(T * 18) * .1).lineBetween(b.x + Math.cos(a) * 100, b.y + Math.sin(a) * 100, b.x + Math.cos(a) * 415, b.y + Math.sin(a) * 415); }
        else if (b.move === 'spin' && t - b.since > .9) for (let k = 0; k < arms; k++) { const a = b.a + k * TAU / arms; for (let q = 120; q < 420; q += 26) { const w = Math.sin(T * 22 + q * .06) * 7; this.beams.fillStyle(q % 52 ? 0x5a2fae : 0x7a4fd0, .95).fillCircle(b.x + Math.cos(a) * q - Math.sin(a) * w, b.y + Math.sin(a) * q + Math.cos(a) * w - 8, 21 - q * .012); } if (Math.random() < dt * 24) this.spray[5].explode(2, b.x + Math.cos(a) * 400, b.y + Math.sin(a) * 400); }
      }
    }
    globe(s) {
      const o = this.globes.find(g => !g.busy) || this.globes[0], c = INKS[s.team]; o.busy = true; o.x = s.x; o.y = s.y; o.ink = [(c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
      return { move: at => { const dx = at.x - o.x, dy = at.y - o.y, far = Math.hypot(dx, dy); o.x = at.x; o.y = at.y; if (far > .01) { const k = [dy / far, dx / far]; o.u = turn(o.u, k, far / 94); o.v = turn(o.v, k, far / 94); } o.img.setPosition(at.x, at.y - 46).setDepth(at.y + 40); }, destroy: () => { o.busy = false; o.img.setPosition(-2000, -2000); } };
    }
    /** Whatever stands in front of the pupil's own hero turns glassy. */
    see(dt) { const me = this.field.me; if (!me) return; for (const o of this.solid) { const [x, w, top, foot] = o.getData('box'), front = !me.down && Math.abs(me.x - x) < w && me.y + 12 < foot && me.y > top, to = front ? .5 : 1; if (o.alpha !== to) o.setAlpha(Math.abs(o.alpha - to) < .02 ? to : o.alpha + (to - o.alpha) * Math.min(1, dt * 10)); } }
    rain(x, y, team) { const o = this.drops.find(q => !q.busy); if (!o) return; o.busy = true; o.img.setVisible(true).setTint(INKS[team]).setPosition(x, y - 190).setScale(.42, .7).setDepth(2840); this.tweens.add({ targets: o.img, y, duration: 260, ease: 'Quad.in', onComplete: () => { o.busy = false; o.img.setVisible(false); this.spray[team].explode(2, x, y); } }); }
    shots() {
      let i = 0; const { shots } = this.field, big = this.watch ? this.big * .86 : 1; for (const o of this.drops) { if (o.busy) continue; const s = shots[i++]; if (!s) { if (o.on) { o.on = false; o.img.setVisible(false); o.shade.setVisible(false); } continue; } o.on = true; const size = (s.arc ? .82 : s.drip ? .46 : .5) * big; o.img.setVisible(true).setTint(INKS[s.team]).setPosition(s.x, s.y - 16 - s.z).setDepth(s.y + 20 + s.z * 3).setRotation(s.a).setScale(size * (s.arc ? 1 : 1.5), size); o.shade.setVisible(true).setPosition(s.x, s.y + 8).setScale(size * .5); }
    }
    ring(x, y, r, color, ms = 420, from = .2) { const o = this.rings.find(q => !q.visible); if (!o) return; o.setPosition(x, y).setVisible(true).setTint(color).setAlpha(.95).setScale(r / 120 * from); this.tweens.add({ targets: o, scale: r / 120, alpha: 0, duration: ms, ease: 'Cubic.out', onComplete: () => o.setVisible(false) }); }
    say(text, x, y, color = '#ffffff', size = 1) { const o = this.words[this.word++ % this.words.length]; this.tweens.killTweensOf(o); o.setText(text).setColor(color).setPosition(x, y).setAlpha(1).setScale(size * .5).setVisible(true); this.tweens.add({ targets: o, scale: size, duration: 140, ease: 'Back.out' }); this.tweens.add({ targets: o, y: y - 62, alpha: { from: 1, to: 0 }, delay: 260, duration: 720, ease: 'Quad.in', onComplete: () => o.setVisible(false) }); }
    seen(x, y, edge = 80) { const v = this.cameras.main.worldView; return x > v.x - edge && x < v.right + edge && y > v.y - edge && y < v.bottom + edge; }
    /** Something happened: the client passes on every event of the field. */
    show(e) {
      const few = this.lite ? .5 : 1, burst = (t, n, x, y) => this.seen(x, y) && this.spray[t].explode(Math.ceil(n * few), x, y);
      if (e.type === 'splash') burst(e.team, e.big ? 14 : 3, e.x, e.y); if (e.type === 'hit') { burst(e.team, 5, e.x, e.y - 14); if (e.shield && this.seen(e.x, e.y)) this.ring(e.x, e.y - 14, 34, 0x9ff0ff, 200); }
      if (e.type === 'pop') { burst(e.team, e.big ? 30 : 18, e.x, e.y); if (this.seen(e.x, e.y)) this.ring(e.x, e.y, e.big ? 190 : 130, INKS[e.team]); if (e.mine) this.say('+' + (e.big ? 30 : 15), e.x, e.y - 50, '#ffe27a'); }
      if (e.type === 'out') { burst(e.team, 26, e.x, e.y - 10); if (this.seen(e.x, e.y)) this.ring(e.x, e.y, 110, INKS[e.team]); if (e.byMe) this.say(L('擊倒 +25', 'Splashed! +25'), e.x, e.y - 60, '#ffe27a'); }
      if (e.type === 'special') { if (e.kind === 'burst') { this.ring(e.x, e.y, R.SPECIALS.burst.rad * CELL, INKS[e.team], 520); this.ring(e.x, e.y, R.SPECIALS.burst.rad * CELL * .7, 0xffffff, 380); for (let i = 0; i < 6; i++) burst(e.team, 14, e.x + Math.cos(i) * 90, e.y + Math.sin(i) * 90); this.shake(e.mine ? 9 : 4); } else if (this.seen(e.x, e.y)) this.ring(e.x, e.y, 150, INKS[e.team]); }
      if (e.type === 'took' && this.seen(e.x, e.y)) { this.fx.spark.explode(10, e.x, e.y - 20); if (e.mine) this.say(L({ fast: ['跑得更快！', 'Speed up!'], big: ['墨跡變大！', 'Bigger splats!'], star: ['+1 星', '+1 star'], ink: ['+墨水', '+ink'] }[e.kind]), e.x, e.y - 60, '#ffe27a'); } if (e.type === 'leap' || e.type === 'land') { const h = this.field.me; this.ring(h.x, h.y, 70, 0xffcf4d); this.fx.puff.explode(6, h.x, h.y); }
      if (e.type === 'bossLand') { this.shake(12); this.ring(e.x, e.y, 200, 0x7a4fd0, 480); burst(5, 30, e.x, e.y); if (this.field.boss) this.field.boss.landed = this.field.time; } if (e.type === 'bossOver' && e.team) { this.shake(16); for (let i = 0; i < 3; i++) this.time.delayedCall(i * 130, () => this.ring(e.x, e.y, 520, i % 2 ? 0xffffff : INKS[e.team], 700)); for (let i = 0; i < 8; i++) burst(e.team, 18, e.x + Math.cos(i * .8) * 150, e.y + Math.sin(i * .8) * 150); this.fx.gold.explode(40 * few, e.x, e.y); }
      if (e.type === 'won') { this.fx.gold.explode(30 * few, e.x, e.y); this.ring(e.x, e.y, 230, 0xffd23d, 700); } if (e.type === 'hurt') { this.shake(e.hard ? 6 : 2); } if (e.type === 'bump' && this.seen(e.x || 0, e.y || 0)) this.fx.puff.explode(8, e.x, e.y); if (e.type === 'back') { const m = this.field.me; this.camX = m.x; this.camY = m.y; this.ring(m.x, m.y, 130, INKS[m.team]); this.fx.spark.explode(12, m.x, m.y); }
    }
    shake(v) { this.jolt = Math.max(this.jolt || 0, v); }
    look(k) {
      if (this.watch) return; const { field } = this, me = field.me, cam = this.cameras.main; if (!me) return; const ahead = me.fire ? 60 : 40, tx = me.x + Math.cos(me.a) * ahead, ty = me.y + Math.sin(me.a) * ahead - (me.lift || 0) * .3; this.camX += (tx - this.camX) * k; this.camY += (ty - this.camY) * k;
      const side = Math.min(this.WW / 2, this.viewW / 2 - 230), top = Math.min(this.HH / 2, this.viewH / 2 - (this.room = (this.room ?? 215) + ((this.headroom || .15) * this.viewH + 92 - (this.room ?? 215)) * Math.min(1, k * .6))), foot = Math.min(this.HH / 2, this.viewH / 2 - 150); let x = clamp(this.camX, side, this.WW - side), y = clamp(this.camY, top, this.HH - foot); if (this.jolt > .2) { x += (Math.random() - .5) * this.jolt * 2; y += (Math.random() - .5) * this.jolt * 2; this.jolt *= .88; } cam.centerOn(x, y);
    }
    guide() {
      const { field } = this, me = field.me, g = this.aim; g.clear(); if (!me || me.down || me.asking || me.leap) { this.arrow.setVisible(false); return; } const gun = field.gear(), color = INKS[me.team];
      this.arrow.setVisible(true).setPosition(me.x, me.y - 100 - Math.abs(Math.sin(this.T * 3)) * 6);
      if (me.weapon === 'roller') return; if (gun.arc) { const far = (field.aimFar || gun.reach) * CELL, x = me.x + Math.cos(me.a) * far, y = me.y + Math.sin(me.a) * far; g.lineStyle(5, 0xffffff, .75).strokeCircle(x, y, gun.rad * CELL * .8); g.lineStyle(3, color, .9).strokeCircle(x, y, gun.rad * CELL * .8 - 5); } else for (const turn of gun.fan || [0]) { const way = R.flight(field.map, gun, me.x, me.y, me.a + turn, gun.reach); for (let d = 46; d < way.far; d += 26) g.fillStyle(0xffffff, .6 * (1 - d / way.far * .5)).fillCircle(me.x + Math.cos(me.a + turn) * d, me.y + Math.sin(me.a + turn) * d, 4); }
    }
    update(_, ms) {
      const dt = Math.min(.05, ms / 1000); this.T += dt; this.hooks.step?.(dt); const { field } = this; if (field.redraw) this.repaint(); else this.pour(); this.everyone(dt); this.things(dt); this.shots(); if (!this.watch) { this.guide(); this.see(dt); } this.look(1 - Math.exp(-dt * 7)); this.hooks.frame?.(this);
    }
  };
}
