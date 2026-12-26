import * as THREE from 'three';
import { shared } from './materials';

// Like Khronos Neutral, but without its cut in the darks, which turned sage green into emerald.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { color*=toneMappingExposure; float p=max(color.r,max(color.g,color.b)); if(p<.74)return color; float d=.26,q=1.-d*d/(p+d-.74); color*=q/p; float g=1.-1./(.16*(p-q)+1.); return mix(color,vec3(q),g); }');

/** Colours of the day by the hour. Every value is blended, so an hour passes without a jump. */
type Hour = { at: number; sun: string; power: number; sky: string; ground: string; fill: number; high: string; low: string; height: number; night: number };
const DAY: Hour[] = [
  { at: 0, sun: '#8fa8ff', power: .85, sky: '#4a5fa8', ground: '#2c2f55', fill: 1.15, high: '#101a42', low: '#31447f', height: .95, night: 1 },
  { at: 4.8, sun: '#8fa8ff', power: .8, sky: '#4a5fa8', ground: '#2c2f55', fill: 1.15, high: '#162250', low: '#465a94', height: .8, night: 1 },
  { at: 6.2, sun: '#ffb98a', power: 1.7, sky: '#b9b8e8', ground: '#8a6f78', fill: 1.5, high: '#6e8ed0', low: '#ffc9a8', height: .5, night: .25 },
  { at: 8, sun: '#fff0d0', power: 2.7, sky: '#d3e8ff', ground: '#b59a78', fill: 1.75, high: '#5fb2ee', low: '#d6f0fa', height: .8, night: 0 },
  { at: 13, sun: '#fff6e4', power: 3, sky: '#dceeff', ground: '#c2a680', fill: 1.8, high: '#4fa8ee', low: '#cdeffb', height: 1.05, night: 0 },
  { at: 16.4, sun: '#ffe9c4', power: 2.8, sky: '#d8e4fa', ground: '#c09a74', fill: 1.75, high: '#5aa7e6', low: '#ffeccd', height: .75, night: 0 },
  { at: 18, sun: '#ff9d5c', power: 2.1, sky: '#c9a9cf', ground: '#96665a', fill: 1.5, high: '#6f74c4', low: '#ffad79', height: .45, night: .3 },
  { at: 19.3, sun: '#8fa8ff', power: .95, sky: '#5a68ae', ground: '#383762', fill: 1.2, high: '#1d2a62', low: '#6a5c98', height: .75, night: .9 },
  { at: 24, sun: '#8fa8ff', power: .85, sky: '#4a5fa8', ground: '#2c2f55', fill: 1.15, high: '#101a42', low: '#31447f', height: .95, night: 1 },
];
export function daylight(hour: number) {
  const h = ((hour % 24) + 24) % 24; let i = 0; while (i < DAY.length - 2 && DAY[i + 1].at <= h) i++;
  const a = DAY[i], b = DAY[i + 1], t = (h - a.at) / (b.at - a.at), mix = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), t), n = (x: number, y: number) => x + (y - x) * t;
  return { sun: mix(a.sun, b.sun), power: n(a.power, b.power), sky: mix(a.sky, b.sky), ground: mix(a.ground, b.ground), fill: n(a.fill, b.fill), high: mix(a.high, b.high), low: mix(a.low, b.low), height: n(a.height, b.height), night: n(a.night, b.night) };
}

/** One soft-shadowed sun, one sky fill and a fixed row of lamps; their number never changes, so no shader is ever rebuilt in play. */
export function lighting(renderer: THREE.WebGLRenderer, scene: THREE.Scene, { lite = false, lamps = 0, shadow = 1536, indoors = false } = {}) {
  const sun = new THREE.DirectionalLight('#fff', 3), fill = new THREE.HemisphereLight('#fff', '#a88', 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(shadow, shadow); sun.shadow.bias = -.0004; sun.shadow.normalBias = .018; sun.shadow.radius = 5; sun.shadow.intensity = .82;
  scene.add(sun, sun.target, fill);
  const lampLights = Array.from({ length: lamps }, () => { const l = new THREE.PointLight('#ffd08a', 0, 7, 1.6); scene.add(l); return l; });
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1;
  let env: THREE.WebGLRenderTarget | undefined;
  if (!lite) {
    // A plain painted studio gives metal and glaze something to reflect.
    const studio = new THREE.Scene(), dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 v;void main(){vec3 n=normalize(v);vec3 c=mix(vec3(.42,.33,.26),vec3(.72,.86,1.),smoothstep(-.35,.45,n.y));c+=vec3(1.,.93,.8)*3.2*smoothstep(.86,.97,dot(n,normalize(vec3(-.5,.75,.5))));c+=vec3(.5,.55,.62)*smoothstep(.8,.9,dot(n,normalize(vec3(.9,.25,.1))));gl_FragColor=vec4(c,1.);}' }));
    studio.add(dome); const maker = new THREE.PMREMGenerator(renderer); env = maker.fromScene(studio, .03); scene.environment = env.texture; maker.dispose(); dome.geometry.dispose(); (dome.material as THREE.Material).dispose();
  }
  const from = new THREE.Vector3(-.55, 1, .5), centre = new THREE.Vector3(); let reach = 8;
  const place = () => { sun.position.copy(centre).addScaledVector(from.clone().normalize(), 24); sun.target.position.copy(centre); sun.target.updateMatrixWorld(); };
  return {
    sun, fill, lamps: lampLights,
    aim(at: THREE.Vector3, radius: number) {
      centre.copy(at); if (radius !== reach || !sun.shadow.camera.userData.set) { reach = radius; const c = sun.shadow.camera; c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 2; c.far = 48; c.userData.set = 1; c.updateProjectionMatrix(); } place();
    },
    set(hour: number, gloom = 0) {
      const d = daylight(hour); shared.night.value = d.night; from.set(-.62, d.height + .15, .55);
      sun.color.copy(d.sun); sun.intensity = d.power * .84 * (1 - gloom * .6); fill.color.copy(d.sky); fill.groundColor.copy(d.ground); fill.intensity = d.fill * (lite ? .98 : .6);
      scene.environmentIntensity = (indoors ? .36 : .38) * (1 - d.night * .7); place(); return d;
    },
    dispose() { env?.dispose(); sun.shadow.map?.dispose(); sun.dispose(); fill.dispose(); lampLights.forEach(l => l.dispose()); },
  };
}
export type Lighting = ReturnType<typeof lighting>;
