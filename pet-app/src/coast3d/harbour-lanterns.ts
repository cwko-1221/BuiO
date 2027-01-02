import * as T from 'three';
import { harbourPlots, LANTERN_SPOTS } from './assets';
import { ground, terrain } from './island';

export type LanternEvent =
  | { kind: 'correct'; found: number; done: boolean }
  | { kind: 'wrong'; letter: string; later: boolean };
export interface ClassLights { count: number; goal: number }

type Spot = { x: number; y: number; z: number };
type Tile = Spot & { sprite: T.Sprite; letter: string; found: boolean; armed: boolean; pop: number; shake: number };
export const REACH = 1.95;
/** The lantern hangs from the crook, to one side of the post. */
export const LANTERN_PLACES: readonly Spot[] = LANTERN_SPOTS.map(([x, z, yaw]) => ({
  x: x + .515 * Math.cos(yaw), y: ground(x, z) + 2.14, z: z - .515 * Math.sin(yaw),
}));

function letterTexture(letter: string, found: boolean) {
  const size = 160, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!, mid = size / 2;
  const halo = g.createRadialGradient(mid, mid, 40, mid, mid, mid);
  halo.addColorStop(0, found ? '#7fe3c9aa' : '#ffd879cc'); halo.addColorStop(1, found ? '#7fe3c900' : '#ffd87900');
  g.fillStyle = halo; g.fillRect(0, 0, size, size);
  const paper = g.createRadialGradient(mid - 10, mid - 16, 6, mid, mid, 56);
  paper.addColorStop(0, '#fffdf2'); paper.addColorStop(1, found ? '#b9f0df' : '#ffe3a0');
  g.beginPath(); g.arc(mid, mid, 54, 0, Math.PI * 2); g.fillStyle = paper; g.fill();
  g.lineWidth = 8; g.strokeStyle = found ? '#2f9c82' : '#dd6a45'; g.stroke();
  g.fillStyle = found ? '#1d6b58' : '#5a2c17';
  g.font = '900 72px "Arial Rounded MT Bold", "Nunito", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter, mid, mid + 5);
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

const beamShader = {
  vertexShader: 'varying float along; varying vec3 facing; varying vec3 eye; void main(){ along=position.x; vec4 view=modelViewMatrix*vec4(position,1.); facing=normalize(normalMatrix*normal); eye=normalize(-view.xyz); gl_Position=projectionMatrix*view; }',
  fragmentShader: 'varying float along; varying vec3 facing; varying vec3 eye; uniform float strength; uniform float span; void main(){ float t=clamp(along/span,0.,1.); float soft=pow(abs(dot(normalize(facing),normalize(eye))),1.6); gl_FragColor=vec4(vec3(1.,.86,.50),strength*soft*pow(1.-t,1.5)*smoothstep(0.,.03,t)); }',
};

/** Letters on the harbour's lantern posts, and the lighthouse lamp the whole class lights together. */
export class HarbourLanterns {
  private readonly group = new T.Group();
  private readonly lamp = new T.Group();
  private readonly beams = new T.Group();
  private readonly glow: T.Sprite;
  private readonly beamMaterial: T.ShaderMaterial;
  private tiles: Tile[] = [];
  private word = '';
  private found = 0;
  private hint = false;
  private level = 0;
  private lit = false;
  private notify?: (event: LanternEvent) => void;

  constructor(private readonly scene: T.Scene, private readonly reducedMotion: boolean) {
    const tower = harbourPlots.find(p => p.id === 'lighthouse')!;
    this.lamp.position.set(tower.x - Math.sin(tower.yaw) * .25, terrain(tower.x, tower.z).y + 14.95, tower.z - Math.cos(tower.yaw) * .25);
    const halo = document.createElement('canvas');
    halo.width = halo.height = 128;
    const g = halo.getContext('2d')!, fill = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    fill.addColorStop(0, '#fffbe6ff'); fill.addColorStop(.22, '#ffe28ecc'); fill.addColorStop(1, '#ffc24d00');
    g.fillStyle = fill; g.fillRect(0, 0, 128, 128);
    const map = new T.CanvasTexture(halo);
    map.colorSpace = T.SRGBColorSpace;
    this.glow = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
    this.glow.visible = false;
    const span = 58;
    this.beamMaterial = new T.ShaderMaterial({ ...beamShader, uniforms: { strength: { value: .5 }, span: { value: span } },
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending });
    const cone = new T.ConeGeometry(4.6, span, 28, 1, true).translate(0, -span / 2, 0).rotateZ(Math.PI / 2);
    for (const turn of [0, Math.PI]) {
      const beam = new T.Mesh(cone, this.beamMaterial);
      beam.rotation.set(0, turn, 0);
      beam.renderOrder = 4;
      this.beams.add(beam);
    }
    this.beams.visible = false;
    this.lamp.add(this.glow, this.beams);
    this.group.name = 'harbour-lanterns';
    this.group.add(this.lamp);
    scene.add(this.group);
  }

  get active() { return this.tiles.length > 0; }

  begin(word: string, notify: (event: LanternEvent) => void) {
    this.end();
    this.word = word; this.found = 0; this.hint = false; this.notify = notify;
    const extra = word.length <= 4 ? 3 : 4;
    const others = [...'ABCDEFGHIJKLMNOPRSTUVWY'].filter(letter => !word.includes(letter));
    const letters = [...word];
    for (let i = 0; i < extra && letters.length < LANTERN_PLACES.length; i++) letters.push(others.splice(Math.floor(Math.random() * others.length), 1)[0]);
    const free = [...LANTERN_PLACES];
    for (const letter of letters) {
      const spot = free.splice(Math.floor(Math.random() * free.length), 1)[0];
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: letterTexture(letter, false), transparent: true, depthWrite: false, fog: false }));
      sprite.name = 'letter-' + letter;
      sprite.renderOrder = 5;
      this.group.add(sprite);
      this.tiles.push({ ...spot, sprite, letter, found: false, armed: true, pop: 0, shake: 0 });
    }
  }

  /** Makes every lantern holding the next letter glow and bounce. */
  showHint() { this.hint = true; }

  end() {
    for (const tile of this.tiles) {
      tile.sprite.removeFromParent();
      tile.sprite.material.map?.dispose();
      tile.sprite.material.dispose();
    }
    this.tiles = []; this.word = ''; this.notify = undefined;
  }

  setLights({ count, goal }: ClassLights) {
    this.level = Math.min(1, count / Math.max(1, goal));
    this.lit = count >= goal;
    this.glow.visible = count > 0;
    this.beams.visible = this.lit;
  }

  update(time: number, dt: number, at: { x: number; y: number; z: number }, camera: T.Camera) {
    if (this.lit && !this.reducedMotion) this.beams.rotation.y = time * .00042;
    if (this.glow.visible) {
      const pulse = this.reducedMotion ? 1 : 1 + .05 * Math.sin(time * .0024);
      this.glow.scale.setScalar((this.lit ? 11 : 2.2 + 4.2 * this.level) * pulse);
    }
    if (!this.tiles.length) return;
    const next = this.word[this.found];
    let hit: Tile | undefined;
    for (const tile of this.tiles) {
      tile.pop = Math.max(0, tile.pop - dt * 2.2);
      tile.shake = Math.max(0, tile.shake - dt * 2.4);
      const far = Math.hypot(camera.position.x - tile.x, camera.position.z - tile.z);
      const wanted = this.hint && !tile.found && tile.letter === next;
      // Grow a little with distance so letters stay readable across the square.
      const size = (tile.found ? .82 : 1.02) * (1 + Math.min(1.3, far / 42)) * (1 + .55 * tile.pop + (wanted ? .16 + .12 * Math.sin(time * .006) : 0));
      tile.sprite.scale.setScalar(size);
      const toward = Math.min(.5, far * .2) / Math.max(far, .01);
      const bob = this.reducedMotion ? 0 : .05 * Math.sin(time * .002 + tile.x);
      tile.sprite.position.set(tile.x + (camera.position.x - tile.x) * toward + .16 * Math.sin(tile.shake * 26) * tile.shake, tile.y + bob, tile.z + (camera.position.z - tile.z) * toward);
      tile.sprite.material.opacity = tile.found ? .62 : 1;
      const near = Math.hypot(at.x - tile.x, at.z - tile.z) < REACH && Math.abs(at.y - (tile.y - 2.14)) < 3.2;
      if (!near) tile.armed = true;
      else if (tile.armed && !tile.found) { tile.armed = false; hit = tile; }
    }
    if (hit) this.touch(hit, next);
  }

  private touch(tile: Tile, next: string) {
    const notify = this.notify;
    if (tile.letter !== next) {
      tile.shake = 1;
      notify?.({ kind: 'wrong', letter: tile.letter, later: this.word.includes(tile.letter) });
      return;
    }
    tile.found = true; tile.pop = 1;
    tile.sprite.material.map?.dispose();
    tile.sprite.material.map = letterTexture(tile.letter, true);
    this.found += 1; this.hint = false;
    notify?.({ kind: 'correct', found: this.found, done: this.found === this.word.length });
  }

  debug() { return { word: this.word, found: this.found, lit: this.lit, tiles: this.tiles.map(({ x, z, letter, found }) => ({ x, z, letter, found })) }; }

  destroy() {
    this.end();
    this.glow.material.map?.dispose();
    this.glow.material.dispose();
    (this.beams.children[0] as T.Mesh).geometry.dispose();
    this.beamMaterial.dispose();
    this.group.removeFromParent();
  }
}
