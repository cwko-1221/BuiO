import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAYERS, SURFACES, picture, shared, type Palette } from './materials';
import type { daylight } from './light';
import { windowsOn, wallLength, type RoomSize } from '../../lib/room-rules.mjs';

export const WALL_HEIGHT = 4.3;
type Frame = 'arch' | 'round' | 'port' | 'oval' | 'pod' | 'awning' | 'hearth' | 'dome' | 'shoji' | 'moon';
type Theme = { trim: string; low: string; lowKind: 'boards' | 'plain' | 'panels' | 'scallop' | 'none'; rail: string; frame: Frame; frameColor: string; view: number; wood?: boolean; rope?: boolean; post?: string; curtain?: string; dark: string; glow?: string; metal?: boolean };
/** Each house style keeps the character its painted room had. */
export const THEMES: Record<string, Theme> = {
  'sunny-oak': { trim: '#fdf6e6', low: '#f8efdc', lowKind: 'boards', rail: '#fffaf0', frame: 'arch', frameColor: '#fffaf0', view: 0, curtain: '#f2c9a0', dark: '#4a3528' },
  'cloud-loft': { trim: '#f7f8f6', low: '#c4dfef', lowKind: 'boards', rail: '#ffffff', frame: 'round', frameColor: '#ffffff', view: 1, curtain: '#f6f3ea', dark: '#34506a' },
  'ocean-cabin': { trim: '#8f5231', low: '#5f9a95', lowKind: 'boards', rail: '#94552f', frame: 'port', frameColor: '#dfae5e', view: 2, wood: true, rope: true, metal: true, dark: '#23404a' },
  'forest-treehouse': { trim: '#7d5431', low: '#8d6238', lowKind: 'boards', rail: '#6f4928', frame: 'oval', frameColor: '#7a5230', view: 3, wood: true, dark: '#2c3320' },
  'space-pod': { trim: '#6d7cc0', low: '#525d98', lowKind: 'panels', rail: '#8ea0ea', frame: 'pod', frameColor: '#8493d6', view: 4, metal: true, glow: '#8be4ff', dark: '#171b36' },
  'candy-workshop': { trim: '#fff5ec', low: '#fff1e8', lowKind: 'scallop', rail: '#fff8f2', frame: 'awning', frameColor: '#fff5ec', view: 5, dark: '#6d3f56' },
  'lava-den': { trim: '#4a3b37', low: '#5d4c46', lowKind: 'none', rail: '#5d4c46', frame: 'hearth', frameColor: '#8a7568', view: 6, glow: '#ff8a3c', dark: '#1c1213' },
  'aurora-observatory': { trim: '#5a74bd', low: '#40589b', lowKind: 'panels', rail: '#86a4ee', frame: 'dome', frameColor: '#9db6f2', view: 7, dark: '#141d3c' },
  'bamboo-room': { trim: '#5f3d27', low: '#fbf5e4', lowKind: 'panels', rail: '#5f3d27', frame: 'shoji', frameColor: '#5f3d27', view: 8, wood: true, post: '#5f3d27', dark: '#32291c' },
  'moon-magic-attic': { trim: '#4b2d3a', low: '#6a4158', lowKind: 'panels', rail: '#7d5236', frame: 'moon', frameColor: '#e0b25a', view: 9, wood: true, metal: true, post: '#4b2d3a', dark: '#1d1024' },
};

// ---- small bevelled blocks, drawn with the same shader as the furniture ----------------------------
type Block = { w: number; h: number; d: number; x: number; y: number; z: number; c: string; kind?: keyof typeof SURFACES | string; r?: number; turn?: number; tilt?: number; shade?: number };
function dress(g: THREE.BufferGeometry, color: string, kind = 'paint', shade = 1) {
  const n = g.attributes.position.count, look = SURFACES[kind] ?? SURFACES.paint, c = new THREE.Color(color).convertLinearToSRGB(), colors = new Uint8Array(n * 4), surf = new Uint8Array(n * 4), grain = new Float32Array(n * 2), p = g.attributes.position, m = g.attributes.normal;
  for (let i = 0; i < n; i++) {
    colors.set([c.r * 255, c.g * 255, c.b * 255, 255 * shade], i * 4); surf.set([look.layer * 8, look.rough * 255, look.metal * 255, look.fuzz * 255], i * 4);
    const nx = Math.abs(m.getX(i)), ny = Math.abs(m.getY(i)), nz = Math.abs(m.getZ(i)), [a, b] = ny >= nx && ny >= nz ? [p.getX(i), p.getZ(i)] : nx > nz ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; grain[i * 2] = a * look.scale[0]; grain[i * 2 + 1] = b * look.scale[1];
  }
  g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(colors, 4, true)); g.setAttribute('surf', new THREE.BufferAttribute(surf, 4, true)); g.setAttribute('grain', new THREE.BufferAttribute(grain, 2)); return g;
}
export const block = ({ w, h, d, x, y, z, c, kind = 'paint', r = .02, turn = 0, tilt = 0, shade = 1 }: Block) => { const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w * .45, h * .45, d * .45)); if (tilt) g.rotateX(tilt); if (turn) g.rotateZ(turn); g.translate(x, y, z); return dress(g, c, kind, shade); };
const plain = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; for (const name of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(name)) n.deleteAttribute(name); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
export const shaped = (g: THREE.BufferGeometry, c: string, kind = 'paint', shade = 1) => dress(plain(g), c, kind, shade);

// ---- what lies beyond the window ------------------------------------------------------------------
const VIEW = `uniform vec3 high,low;uniform float night,time,snow;uniform int kind;varying vec2 v;
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float cloud(vec2 p){return smoothstep(.52,.72,ns(p*vec2(1.6,3.2))*.6+ns(p*vec2(3.4,6.))*.4);}
float stars(vec2 p,float n){vec2 i=floor(p*n),f=fract(p*n)-.5;float r=h1(i);return step(.86,r)*smoothstep(.16*r,.0,length(f+vec2(r-.9,h1(i+3.)-.5)*.5))*(.6+.4*sin(time*2.+r*40.));}
void main(){vec2 p=v;vec3 sky=mix(low,high,smoothstep(-.2,1.1,p.y));vec3 c=sky;
if(kind==4){c=mix(vec3(.02,.02,.09),vec3(.12,.06,.26),ns(p*2.2)*smoothstep(1.2,.1,abs(p.y-.35-p.x*.3)));c+=vec3(.5,.42,.9)*pow(ns(p*3.+4.),4.)*.5;c+=vec3(1.)*(stars(p,14.)+stars(p+.37,24.)*.7);float d=length(p-vec2(.6,.55));c=mix(c,mix(vec3(.95,.62,.42),vec3(.52,.3,.5),smoothstep(-.2,.24,p.x-.62+p.y-.55))*(1.+.12*sin(p.y*46.)),smoothstep(.21,.2,d));}
else if(kind==6){float f=ns(vec2(p.x*3.,p.y*3.-time*.25))*.6+ns(vec2(p.x*7.,p.y*7.-time*.5))*.4;c=mix(vec3(.24,.04,.02),vec3(1.5,.5,.1),smoothstep(.35,.8,f+.35-p.y*.55));c+=vec3(1.4,.8,.25)*smoothstep(.7,.86,f)*(1.-p.y);}
else{
 float st=stars(p,15.)*night;c+=vec3(.9,.95,1.)*st*(kind==7?1.6:1.);
 if(kind==7){c=mix(c,vec3(.03,.06,.18),.75);c+=st*vec3(1.);float w=.55+.16*sin(p.x*4.+time*.22)+.08*sin(p.x*9.-time*.35);float a=smoothstep(w+.42,w,p.y)*smoothstep(w-.06,w+.02,p.y);c+=mix(vec3(.15,1.,.62),vec3(.55,.3,1.),smoothstep(0.,.36,p.y-w))*a*(.65+.35*sin(p.x*38.+time*.6))*1.1;}
 if(kind==5)c=mix(mix(vec3(1.,.76,.82),vec3(.74,.84,1.),p.y),c*.8,night*.75);
 if(kind==9){c=mix(c,mix(vec3(.3,.18,.42),vec3(.06,.07,.24),p.y),.8);c+=stars(p+.2,18.)*vec3(1.,.93,.75);}
 vec2 q=p+vec2(time*.008,0.);if(kind<4||kind==5||kind==8)c=mix(c,mix(vec3(1.),vec3(.4,.45,.66),night),cloud(q*(kind==1?1.5:2.)+3.)*smoothstep(.3,.7,p.y)*(kind==1?.95:.75));
 float dim=1.-night*.72;
 if(kind==0||kind==8){float a=.34+.07*sin(p.x*5.+1.)+.03*ns(p*9.);c=mix(c,mix(vec3(.50,.72,.42),vec3(.92,.95,1.),snow)*dim,smoothstep(a+.012,a,p.y));float b=.2+.05*sin(p.x*7.+4.)+.05*ns(p*14.);c=mix(c,mix(vec3(.36,.6,.32),vec3(.84,.9,.98),snow)*dim,smoothstep(b+.012,b,p.y));}
 if(kind==2){float a=.42;vec3 s=mix(vec3(.17,.52,.66),vec3(.36,.75,.82),p.y/a)*dim;s+=smoothstep(.72,.8,ns(vec2(p.x*9.+time*.3,p.y*46.-time*.5)))*.25*dim;c=mix(c,s,step(p.y,a));}
 if(kind==1)c=mix(c,vec3(1.)*(1.-night*.6),smoothstep(.55,.75,ns(p*vec2(3.,4.)+vec2(time*.02,0.))+.32-p.y));
 if(kind==3||kind==8){for(int k=0;k<3;k++){float f=float(k);vec2 g=p*(5.+f*2.)+f*7.+vec2(sin(time*.5+p.y*3.+f)*.05,0.);vec2 i=floor(g);float l=h1(i+f);vec2 o=fract(g)-.5+(vec2(l,h1(i+9.))-.5)*.6;float e=smoothstep(.42,.36,length(o*vec2(1.,1.4)))*step(kind==3?.28:.72,l+abs(p.x-.5)*.5);c=mix(c,mix(mix(vec3(.22,.42,.18),vec3(.62,.82,.36),l*.6+p.y*.4),vec3(.9,.95,1.),snow*step(.6,l))*dim,e*.92);}}
 if(kind==8){for(int k=0;k<4;k++){float x=.14+float(k)*.24+h1(vec2(float(k),2.))*.08;float w=smoothstep(.022,.016,abs(p.x-x));c=mix(c,mix(vec3(.42,.62,.28),vec3(.6,.76,.36),smoothstep(-.02,.02,p.x-x))*(.8+.2*step(.04,fract(p.y*4.+x*3.)))*dim,w);}}
 if(snow>0.&&kind!=5)for(int k=0;k<3;k++){float f=float(k);vec2 g=p*(9.+f*5.)+vec2(sin(time*.6+f)*.5,time*(.8+f*.3));vec2 i=floor(g);c=mix(c,vec3(1.),snow*.85*step(.72,h1(i+f*5.))*smoothstep(.17,.1,length(fract(g)-.5)));}
}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
function pane(kind: number) {
  return new THREE.ShaderMaterial({ uniforms: { high: { value: new THREE.Color() }, low: { value: new THREE.Color() }, night: shared.night, time: shared.time, snow: { value: 0 }, kind: { value: kind } }, vertexShader: 'attribute vec2 view;varying vec2 v;void main(){v=view;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: VIEW });
}

/** Window outlines about their own centre: half width, bottom, top. */
function outline(frame: Frame, k = 1): THREE.Shape {
  const s = new THREE.Shape(), w = .92 * k, h = .98 * k;
  if (frame === 'round' || frame === 'port') s.absarc(0, 0, .98 * k, 0, Math.PI * 2);
  else if (frame === 'oval') s.absellipse(0, 0, 1.18 * k, .92 * k, 0, Math.PI * 2);
  else if (frame === 'moon') s.absarc(0, 0, 1.0 * k, 0, Math.PI * 2);
  else if (frame === 'arch' || frame === 'hearth' || frame === 'dome') { const ww = frame === 'arch' ? w * .82 : 1.12 * k, low = -h * (frame === 'arch' ? 1.12 : .8), y = frame === 'arch' ? .34 * k : -.02; s.moveTo(-ww, low); s.lineTo(ww, low); s.lineTo(ww, y); s.absellipse(0, y, ww, frame === 'arch' ? ww : .86 * k, 0, Math.PI); s.lineTo(-ww, low); }
  else { const ww = 1.12 * k, hh = (frame === 'shoji' ? .92 : .74) * k, r = frame === 'shoji' ? .04 : .28 * k; s.moveTo(-ww + r, -hh); s.lineTo(ww - r, -hh); s.quadraticCurveTo(ww, -hh, ww, -hh + r); s.lineTo(ww, hh - r); s.quadraticCurveTo(ww, hh, ww - r, hh); s.lineTo(-ww + r, hh); s.quadraticCurveTo(-ww, hh, -ww, hh - r); s.lineTo(-ww, -hh + r); s.quadraticCurveTo(-ww, -hh, -ww + r, -hh); }
  return s;
}

export type Shell = { group: THREE.Group; walls: THREE.Group[]; floor: THREE.Mesh; dress(day: ReturnType<typeof daylight>, snow: number): void; face(camera: THREE.Vector3): void; hearths: { x: number; y: number; z: number; color: string }[]; dark: THREE.Color; dispose(): void };
/** Walls carry mouldings, panelling and windows; each hides itself as the camera passes behind it. */
export async function buildShell(palette: Palette, size: RoomSize, wallId: string, floorId: string, lite: boolean): Promise<Shell> {
  const group = new THREE.Group(), theme = THEMES[wallId] ?? THEMES['sunny-oak'], { w: W, d: D } = size, H = WALL_HEIGHT, owned: { dispose(): void }[] = [], keep = <T extends { dispose(): void }>(x: T) => (owned.push(x), x);
  const [paper, boards] = await Promise.all([picture('wall-' + (THEMES[wallId] ? wallId : 'sunny-oak')), picture('floor-' + (THEMES[floorId] ? floorId : 'sunny-oak'))]);
  for (const t of [paper, boards]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = lite ? 4 : 8; }
  const shiny = { 'space-pod': .42, 'candy-workshop': .4, 'aurora-observatory': .34 }[floorId] ?? .66;
  const board = (map: THREE.Texture, floor: boolean) => { const m = keep(lite ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshStandardMaterial({ map, roughness: floor ? shiny : .92, metalness: 0 }));
    m.onBeforeCompile = shader => { shader.uniforms.uRoom = { value: new THREE.Vector3(W / 2, H, D / 2) }; shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=(modelMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;uniform vec3 uRoom;').replace('#include <map_fragment>', `#include <map_fragment>
{vec3 e=vec3(uRoom.x-abs(vAt.x),${floor ? 'uRoom.y' : 'vAt.y'},uRoom.z-abs(vAt.z));${floor ? 'float s=mix(.6,1.,smoothstep(0.,1.15,e.x))*mix(.6,1.,smoothstep(0.,1.15,e.z));' : 'float c=max(e.x,e.z);float s=mix(.66,1.,smoothstep(0.,1.25,c))*mix(.72,1.,smoothstep(0.,.9,e.y))*mix(.86,1.,smoothstep(4.3,3.2,vAt.y));'}diffuseColor.rgb*=s${floor ? '' : '*1.13'};}`); }; m.customProgramCacheKey = () => 'life-shell-' + floor; return m; };
  const floorMaterial = board(boards, true), wallMaterial = board(paper, false);
  const ground = keep(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), uv = ground.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (ground.attributes.position.getX(i) + W / 2) / 4, (D / 2 - ground.attributes.position.getZ(i)) / 4);
  const floor = new THREE.Mesh(ground, floorMaterial); floor.receiveShadow = true; group.add(floor);
  // the cut edge of the house below the floor
  const slab = new THREE.Mesh(keep(mergeGeometries([block({ w: W + .5, h: .3, d: D + .5, x: 0, y: -.16, z: 0, c: theme.trim, kind: theme.wood ? 'wood' : 'paint', r: .06 }), block({ w: W + .3, h: .7, d: D + .3, x: 0, y: -.62, z: 0, c: theme.dark, r: .05, shade: .6 })])!), palette.surface); slab.position.y = -.002; group.add(slab);
  const mat = new THREE.Mesh(keep(mergeGeometries([block({ w: 1.7, h: .05, d: .86, x: 0, y: .025, z: D / 2 - .5, c: '#c9805c', kind: 'cloth', r: .02 }), block({ w: 1.42, h: .052, d: .6, x: 0, y: .028, z: D / 2 - .5, c: '#f3e3c8', kind: 'cloth', r: .02 })])!), palette.surface); mat.receiveShadow = true; group.add(mat);
  const walls: THREE.Group[] = [], panes: THREE.ShaderMaterial[] = [], kind = theme.wood ? 'wood' : theme.metal ? 'paint' : 'paint', metalKind = theme.metal && !theme.wood ? 'metal' : kind;
  const paneMaterial = keep(pane(theme.view)); panes.push(paneMaterial); const hearths: Shell['hearths'] = [];
  for (const [n, rotation] of [0, 90, 180, 270].entries()) {
    const L = wallLength(size, rotation), wall = new THREE.Group(), blocks: THREE.BufferGeometry[] = [], glows: THREE.BufferGeometry[] = [], windows = windowsOn(size, rotation);
    wall.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][n]; wall.position.set([-W / 2, W / 2, W / 2, -W / 2][n], 0, [-D / 2, -D / 2, D / 2, D / 2][n]); wall.updateMatrixWorld();
    const sheet = keep(new THREE.PlaneGeometry(L, H, Math.ceil(L), 4).translate(L / 2, H / 2, 0)), at = sheet.attributes.position, t = sheet.attributes.uv; for (let i = 0; i < at.count; i++) t.setXY(i, at.getX(i) / 2, at.getY(i) / 2);
    const face = new THREE.Mesh(sheet, wallMaterial); face.receiveShadow = true; wall.add(face);
    const low = 1.08, z = .03;
    if (theme.lowKind !== 'none') blocks.push(block({ w: L, h: low, d: .05, x: L / 2, y: low / 2, z: z * .6, c: theme.low, kind, r: .004, shade: .92 }));
    if (theme.lowKind === 'boards') for (let x = .25; x < L; x += .5) blocks.push(block({ w: .47, h: low - .06, d: .05, x, y: low / 2 + .02, z: .05, c: theme.low, kind, r: .02 }));
    if (theme.lowKind === 'panels') { const n2 = Math.round(L / 1.25), pw = L / n2; for (let i = 0; i < n2; i++) { const x = pw * (i + .5); blocks.push(block({ w: pw - .2, h: low - .42, d: .05, x, y: low / 2 + .05, z: .05, c: theme.low, kind: wallId === 'bamboo-room' ? 'cloth' : kind, r: .025 })); if (wallId === 'bamboo-room') for (const dx of [-.5, 0, .5]) blocks.push(block({ w: .035, h: low - .2, d: .05, x: x + dx * pw * .66, y: low / 2, z: .065, c: theme.rail, kind: 'wood', r: .01 })); if (theme.glow) glows.push(block({ w: pw - .34, h: .03, d: .02, x, y: low - .2, z: .085, c: theme.glow, r: .008 })); } }
    if (theme.lowKind === 'scallop') for (let x = .35; x < L; x += .7) { blocks.push(shaped(new THREE.CylinderGeometry(.36, .36, .06, 24, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateZ(0).translate(x, low - .1, .04), Math.floor(x / .7) % 2 ? '#f8bccb' : '#bfe6d5')); }
    // skirting, rail and cornice
    blocks.push(block({ w: L, h: .2, d: .1, x: L / 2, y: .1, z: .05, c: theme.trim, kind, r: .03 }), block({ w: L, h: .1, d: .12, x: L / 2, y: low + .03, z: .06, c: theme.rail, kind, r: .035 }), block({ w: L, h: .16, d: .13, x: L / 2, y: H - .08, z: .06, c: theme.trim, kind, r: .04 }), block({ w: L + .36, h: .14, d: .3, x: L / 2, y: H + .07, z: -.13, c: theme.trim, kind, r: .04 }));
    if (theme.rope) for (let i = 0, step = .16; i < L / step; i++) blocks.push(block({ w: .19, h: .08, d: .08, x: i * step + .08, y: .25, z: .1, c: '#e3cc9b', kind: 'rope', r: .035, turn: .5 }));
    if (theme.post) for (let x = 0; x <= L + .01; x += L / Math.round(L / 2.33)) if (!windows.some(at => Math.abs(at - x) < 1.45)) blocks.push(block({ w: .17, h: H, d: .14, x: Math.min(L - .06, Math.max(.06, x)), y: H / 2, z: .05, c: theme.post, kind: 'wood', r: .025 }));
    for (const x of windows) {
      const y = 2.5, shape = outline(theme.frame), inner = keep(new THREE.ShapeGeometry(shape, 28)), p = inner.attributes.position, view = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { view[i * 2] = p.getX(i) / 2.4 + .5; view[i * 2 + 1] = p.getY(i) / 2.2 + .5; } inner.setAttribute('view', new THREE.BufferAttribute(view, 2));
      const sky = new THREE.Mesh(inner, paneMaterial); sky.position.set(x, y, .012); wall.add(sky);
      const ring = outline(theme.frame, theme.frame === 'hearth' ? 1.28 : 1.15); ring.holes.push(outline(theme.frame, 1) as unknown as THREE.Path); const metal = ['port', 'moon'].includes(theme.frame) ? 'metal' : theme.frame === 'hearth' ? 'stone' : metalKind;
      blocks.push(shaped(new THREE.ExtrudeGeometry(ring, { depth: .1, bevelEnabled: true, bevelSize: .025, bevelThickness: .03, bevelSegments: 2, curveSegments: 28 }).translate(x, y, .015), theme.frameColor, metal));
      const bar = (w: number, h: number, dx = 0, dy = 0, c = theme.frameColor) => blocks.push(block({ w, h, d: .06, x: x + dx, y: y + dy, z: .06, c, kind: metal === 'stone' ? 'paint' : metal, r: .015 }));
      if (theme.frame === 'arch') { bar(.05, 2.1, 0, -.02); bar(1.5, .05, 0, .3); bar(1.5, .05, 0, -.42); blocks.push(block({ w: 2.0, h: .1, d: .3, x, y: y - 1.2, z: .12, c: theme.frameColor, r: .03 })); }
      if (theme.frame === 'round') { bar(.06, 1.94); bar(1.94, .06); }
      if (theme.frame === 'port') for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .39; blocks.push(shaped(new THREE.SphereGeometry(.05, 10, 8).translate(x + Math.cos(a) * 1.07, y + Math.sin(a) * 1.07, .15), theme.frameColor, 'metal')); }
      if (theme.frame === 'dome') { bar(.05, 1.6, -.42, 0); bar(.05, 1.6, .42, 0); }
      if (theme.frame === 'pod') { glows.push(shaped(new THREE.TorusGeometry(.05, .02, 6, 12).translate(x + 1.2, y - .9, .14), '#8be4ff')); }
      if (theme.frame === 'awning') { const n3 = 8; for (let i = 0; i < n3; i++) { const c = i % 2 ? '#fff5ec' : '#f08ba4', bw = 2.7 / n3, bx = x - 1.35 + bw * (i + .5); blocks.push(block({ w: bw, h: .05, d: .72, x: bx, y: y + .98, z: .36, c, kind: 'cloth', tilt: .5, r: .015 }), shaped(new THREE.SphereGeometry(bw / 2, 10, 8).scale(1, 1, .3).translate(bx, y + .78, .68), c, 'cloth')); } }
      if (theme.frame === 'shoji') { for (const dx of [-.56, 0, .56]) bar(.045, 1.84, dx); for (const dy of [-.46, 0, .46]) bar(2.24, .045, 0, dy); }
      if (theme.frame === 'moon') { const crescent = new THREE.Shape(); crescent.absarc(0, 0, 1.0, 0, Math.PI * 2); const cut = new THREE.Path(); cut.absarc(.2, .24, .74, 0, Math.PI * 2); crescent.holes.push(cut); blocks.push(shaped(new THREE.ExtrudeGeometry(crescent, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .02, bevelSegments: 1, curveSegments: 32 }).translate(x, y, .03), theme.frameColor, 'metal')); }
      if (theme.frame === 'oval') for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283, r = 1 + (i * 37 % 10) * .012; blocks.push(shaped(new THREE.SphereGeometry(.15, 8, 6).scale(1, .72, .5).rotateZ(a * 3).translate(x + Math.cos(a) * 1.3 * r, y + Math.sin(a) * 1.03 * r, .15), ['#7fa650', '#648f42', '#98ba62'][i % 3], 'leafy')); }
      if (theme.frame === 'hearth') { const v = new THREE.Vector3(x, 1.7, .7).applyMatrix4(wall.matrixWorld); hearths.push({ x: v.x, y: v.y, z: v.z, color: '#ff8a3c' }); }
      if (theme.curtain) { blocks.push(shaped(new THREE.CylinderGeometry(.03, .03, 2.9, 10).rotateZ(Math.PI / 2).translate(x, y + 1.36, .2), '#d9a75f', 'metal'));
        for (const side of [-1, 1]) { const g = new THREE.PlaneGeometry(.62, 2.62, 18, 10), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const px = q.getX(i), py = q.getY(i), pinch = 1 - .42 * Math.exp(-((py + .35) ** 2) * 3.2); q.setXYZ(i, px * pinch + side * (1.18 + (1 - pinch) * .22), py + .02, .2 + Math.sin(px * 34) * .05 * pinch); } g.computeVertexNormals(); blocks.push(shaped(g.translate(x, y, 0), theme.curtain, 'cloth')); blocks.push(block({ w: .44, h: .07, d: .16, x: x + side * 1.27, y: y - .35, z: .2, c: '#d9a75f', kind: 'cloth', r: .03 })); } }
    }
    if (rotation === 180) { const x = L / 2; blocks.push(block({ w: 1.5, h: 2.5, d: .12, x, y: 1.25, z: .04, c: theme.trim, kind, r: .05 }), block({ w: 1.24, h: 2.32, d: .14, x, y: 1.17, z: .06, c: '#b9784a', kind: 'wood', r: .05 }), shaped(new THREE.SphereGeometry(.06, 12, 8).translate(x + .46, 1.1, .17), '#e0ae58', 'metal')); }
    const trim = new THREE.Mesh(keep(mergeGeometries(blocks)!), palette.surface); trim.receiveShadow = true; wall.add(trim);
    if (glows.length) wall.add(new THREE.Mesh(keep(mergeGeometries(glows)!), palette.glowOn));
    walls.push(wall); group.add(wall);
  }
  // sunshine through the left window, lying across the floor
  const beam = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { tone: { value: new THREE.Color() }, power: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 tone;uniform float power;varying vec2 v;float b(float x,float a,float c){return smoothstep(a-.06,a+.06,x)*smoothstep(c+.06,c-.06,x);}void main(){float s=(b(v.x,.08,.47)+b(v.x,.53,.92))*(b(v.y,.06,.36)+b(v.y,.42,.7)+b(v.y,.76,.95));gl_FragColor=vec4(tone,s*power);}' }));
  const patch = keep(new THREE.PlaneGeometry(1, 1)), corner = patch.attributes.position, wz = D / 2 - windowsOn(size, 270)[0]; [[-W / 2 + .7, wz - 1.4], [-W / 2 + .7, wz + .3], [-W / 2 + 3.6, wz - 2.9], [-W / 2 + 3.6, wz - 1.2]].forEach(([x, z], i) => corner.setXYZ(i, x, .012, z));
  const light = new THREE.Mesh(patch, beam); light.renderOrder = 1; (beam as THREE.Material).side = THREE.DoubleSide; if (![4, 6, 7, 9].includes(theme.view)) group.add(light);
  const v = new THREE.Vector3();
  return { group, walls, floor, hearths, dark: new THREE.Color(theme.dark),
    dress(day, snow) { for (const p of panes) { p.uniforms.high.value.copy(day.high); p.uniforms.low.value.copy(day.low); p.uniforms.snow.value = snow; } beam.uniforms.tone.value.copy(day.sun); beam.uniforms.power.value = day.night > .4 ? .05 : .2 * (1 - day.night); },
    face(camera) { for (const wall of walls) { v.set(0, 0, 1).applyQuaternion(wall.quaternion); wall.visible = v.x * (camera.x - wall.position.x) + v.z * (camera.z - wall.position.z) > .02; } },
    dispose() { group.removeFromParent(); owned.forEach(x => x.dispose()); } };
}
void LAYERS;
