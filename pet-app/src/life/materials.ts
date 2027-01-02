import * as THREE from 'three';

/**
 * Nearly everything indoors and out is drawn with ONE shader: `surface`. A vertex says which kind of stuff it is
 * (wood grain, weave, plush …), how shiny, and how much light reaches it, so a whole armchair is a single draw.
 */
export const LAYERS = ['plain', 'wood', 'cloth', 'plush', 'leafy', 'wicker', 'stone', 'bark', 'rope'] as const;
type Look = { layer: number; rough: number; metal: number; fuzz: number; scale: [number, number] };
const look = (layer: typeof LAYERS[number], rough: number, metal = 0, fuzz = 0, u = 1, v = u): Look => ({ layer: LAYERS.indexOf(layer), rough, metal, fuzz, scale: [u, v] });
export const SURFACES: Record<string, Look> = {
  wood: look('wood', .6, 0, 0, .55, 1), cloth: look('cloth', .95, 0, .45, 1.6), plush: look('plush', 1, 0, 1, 1.5), sail: look('cloth', .9, 0, .3, 1.2),
  paint: look('plain', .46), metal: look('plain', .3, .85), metalleaf: look('plain', .34, .8), stone: look('stone', .92, 0, 0, .8), bark: look('bark', .95, 0, 0, .8),
  leaf: look('plain', .58, 0, .35), leafy: look('leafy', .9, 0, .5, 1.1), wicker: look('wicker', .8, 0, 0, 1.4), rope: look('rope', .95, 0, .2, 1.6),
  gem: look('plain', .12, .1, .5), crystal: look('plain', .14, .05, .6), slime: look('plain', .08, 0, .8), snow: look('plush', .85, 0, .7, .8),
  grass: look('plush', 1, 0, .35, .7), sand: look('stone', 1, 0, .1, 1.4), soil: look('stone', 1, 0, 0, 1.2),
};

const sources = import.meta.glob<string>('./textures/*.webp', { eager: true, query: '?url', import: 'default' });
const url = (name: string) => sources[`./textures/${name}.webp`];
export const hasPicture = (name: string) => Boolean(url(name));

const pixels = async (name: string, w: number, h: number) => {
  const image = new Image(); image.decoding = 'async'; image.src = url(name); await image.decode();
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true })!; g.drawImage(image, 0, 0, w, h);
  return g.getImageData(0, 0, w, h).data;
};

/** Shared by every scene; the clock drives leaves, flames and water. */
export const shared = {
  time: { value: 0 }, wind: { value: 1 }, bend: { value: 0 }, bendAt: { value: new THREE.Vector3() },
  grain: { value: null as THREE.DataArrayTexture | null }, night: { value: 0 }, snow: { value: 0 },
};

let ready: Promise<void> | undefined;
export function loadSurfaces(size = 512) {
  return ready ??= (async () => {
    const data = new Uint8Array(size * size * 4 * LAYERS.length).fill(255);
    await Promise.all(LAYERS.slice(1).map(async (name, i) => data.set(await pixels(name, size, size), size * size * 4 * (i + 1))));
    const texture = new THREE.DataArrayTexture(data, size, size, LAYERS.length);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true; texture.anisotropy = 4; texture.needsUpdate = true;
    shared.grain.value = texture;
  })();
}

/** The gentle roll of the ground towards the horizon outdoors; nothing indoors (bend = 0). */
const BEND = `vec4 lifeWorld=modelMatrix*vec4(transformed,1.);
#ifdef USE_INSTANCING
lifeWorld=modelMatrix*instanceMatrix*vec4(transformed,1.);
#endif
vLifeWorld=lifeWorld.xyz;float lifeFar=max(0.,uBendAt.z-lifeWorld.z);float lifeDrop=uBend*lifeFar*lifeFar;`;
export const rolled = (shader: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }) => {
  shader.uniforms.uBend = shared.bend; shader.uniforms.uBendAt = shared.bendAt; shader.uniforms.uTime = shared.time; shader.uniforms.uWind = shared.wind;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBend,uTime,uWind;uniform vec3 uBendAt;varying vec3 vLifeWorld;')
    .replace('#include <project_vertex>', `${BEND}
vec4 mvPosition=viewMatrix*vec4(lifeWorld.xyz-vec3(0.,lifeDrop,0.),1.);gl_Position=projectionMatrix*mvPosition;`);
};

export type SurfaceOptions = { sway?: boolean; lite?: boolean; transparent?: boolean; bare?: boolean };
/** Petals keep their colour under snow. */
const BARE = { value: 0 };
/** `lite` drops the glossy reflections for computers without a graphics card; colours and shapes stay the same. */
export function surface({ sway = false, lite = false, transparent = false, bare = false }: SurfaceOptions = {}) {
  const material = lite ? new THREE.MeshLambertMaterial({ transparent }) : new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, transparent });
  material.vertexColors = true; material.side = sway ? THREE.DoubleSide : THREE.FrontSide;
  material.onBeforeCompile = shader => {
    shader.uniforms.uGrain = shared.grain; shader.uniforms.uNight = shared.night; shader.uniforms.uSnow = bare ? BARE : shared.snow;
    rolled(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 surf;attribute vec2 grain;varying vec4 vSurf;varying vec2 vGrain;varying float vAo;varying float vUp;')
      // colours travel as gamma-encoded bytes with the baked shade in the fourth
      .replace('#include <color_vertex>', `#include <color_vertex>
vSurf=surf;vGrain=grain;vAo=color.a;vColor.rgb=pow(max(color.rgb,vec3(0.)),vec3(2.2));
#ifdef USE_INSTANCING_COLOR
vColor.rgb*=instanceColor.rgb;
#endif
#ifdef USE_COLOR_ALPHA
vColor.a=1.;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
vUp=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal).y;
#else
vUp=normalize(mat3(modelMatrix)*objectNormal).y;
#endif${sway ? `
{vec3 o=vec3(modelMatrix[3].xyz);
#ifdef USE_INSTANCING
o+=instanceMatrix[3].xyz;
#endif
float h=max(0.,position.y);float s=sin(uTime*1.5+o.x*.6+o.z*.45)+.5*sin(uTime*2.7+o.x+position.x*2.);
transformed.x+=s*h*.011*uWind;transformed.z+=cos(uTime*1.2+o.z)*h*.006*uWind;}` : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray uGrain;uniform float uNight,uSnow;varying vec4 vSurf;varying vec2 vGrain;varying float vAo;varying float vUp;varying vec3 vLifeWorld;float lifeFuzz;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float lifeLayer=floor(vSurf.x*255./8.+.5);
vec3 lifeGrain=texture(uGrain,vec3(vGrain,lifeLayer)).rgb;
diffuseColor.rgb*=lifeLayer<.5?vec3(1.):lifeGrain*lifeGrain*1.08;
lifeFuzz=vSurf.w;
if(uSnow>0.){float s=smoothstep(.45,.8,vUp+(lifeGrain.r-.9)*.8)*uSnow*step(.004,vAo);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.92,1.),s);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vSurf.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurf.z;')
      .replace('#include <aomap_fragment>', `float lifeAo=mix(.34,1.,vAo);
reflectedLight.indirectDiffuse*=lifeAo;reflectedLight.directDiffuse*=mix(1.,vAo,.3);
#ifdef STANDARD
reflectedLight.indirectSpecular*=vAo*mix(1.,2.6,vSurf.z);
#endif
// Felt, leaves and wool catch light around their edges: most of the soft toy look comes from here.
{float rim=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);
reflectedLight.indirectDiffuse+=diffuseColor.rgb*reflectedLight.indirectDiffuse*rim*lifeFuzz*1.6+rim*lifeFuzz*lifeAo*diffuseColor.rgb*.16*(1.-uNight*.7);}`);
  };
  material.customProgramCacheKey = () => `life-surface-${sway}-${lite}`;
  return material;
}

const pictures = new Map<string, Promise<THREE.Texture>>();
export function forgetSurfaces() { (shared.grain.value as THREE.Texture | null)?.dispose(); for (const made of pictures.values()) void made.then(t => t.dispose(), () => {}); }
export function picture(name: string) {
  let made = pictures.get(name);
  if (!made) pictures.set(name, made = (async () => {
    const texture = await new THREE.TextureLoader().loadAsync(url(name) ?? name);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; return texture;
  })());
  return made;
}

/** The finite set of shared materials; furniture never makes its own, so nothing new compiles once play has begun. */
export class Palette {
  readonly surface; readonly sway; readonly petals; readonly glowOff; readonly glowOn; readonly glass; readonly flame; readonly water; readonly jelly;
  private decals = new Map<string, THREE.Material>();
  constructor(readonly lite: boolean) {
    this.surface = surface({ lite }); this.sway = surface({ lite, sway: true }); this.petals = surface({ lite, sway: true, bare: true });
    const lamp = (on: boolean) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true }); m.onBeforeCompile = shader => {
      rolled(shader); shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=pow(color.rgb,vec3(2.2));{vec3 n=normalize(normalMatrix*normal);float f=saturate(n.z);vColor.rgb*=mix(vec3(.62,.5,.4),vec3(1.12),f*f);}');
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb*=${on ? '1.3' : '.6'};`); }; m.customProgramCacheKey = () => `life-lamp-${on}`; return m; };
    this.glowOn = lamp(true); this.glowOff = lamp(false);
    this.jelly = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .62, depthWrite: false }); this.jelly.onBeforeCompile = shader => { rolled(shader); shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=pow(color.rgb,vec3(2.2));'); }; this.jelly.customProgramCacheKey = () => 'life-jelly';
    this.glass = lite ? new THREE.MeshLambertMaterial({ color: '#cfe9f2', transparent: true, opacity: .3, depthWrite: false })
      : new THREE.MeshStandardMaterial({ color: '#dff2f7', transparent: true, opacity: .26, roughness: .06, metalness: .1, depthWrite: false });
    this.glass.onBeforeCompile = rolled; this.glass.customProgramCacheKey = () => 'life-glass';
    this.flame = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .9, depthWrite: false });
    this.flame.onBeforeCompile = shader => { rolled(shader); shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=pow(color.rgb,vec3(2.2))*1.25+vec3(.28,.2,.02)*saturate(1.-position.y*2.);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{float f=sin(uTime*9.+position.x*14.+modelMatrix[3].x*3.)*.5+sin(uTime*13.7+position.z*11.)*.5;transformed.y*=1.+f*.07;transformed.x+=f*.025*position.y;}'); };
    this.flame.customProgramCacheKey = () => 'life-flame';
    this.water = lite ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .08, metalness: 0 });
    this.water.onBeforeCompile = shader => { rolled(shader); shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=pow(color.rgb,vec3(2.2));');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;varying vec3 vLifeWorld;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n{vec2 p=vLifeWorld.xz*5.;float w=sin(p.x+uTime*1.3+sin(p.y*1.3+uTime))*sin(p.y-uTime*.9+sin(p.x*.7));diffuseColor.rgb*=1.+smoothstep(.55,.9,w)*.55;}'); };
    this.water.customProgramCacheKey = () => 'life-water';
  }
  async decal(name: string) {
    const known = this.decals.get(name); if (known) return known;
    const map = await picture('decal-' + name), again = this.decals.get(name); if (again) return again;
    map.wrapS = THREE.RepeatWrapping;
    const options = { map, vertexColors: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
    const made = this.lite ? new THREE.MeshLambertMaterial(options) : new THREE.MeshStandardMaterial({ ...options, roughness: name === 'mirror' ? .1 : name.startsWith('rug') ? .98 : .7 });
    made.onBeforeCompile = rolled; made.customProgramCacheKey = () => 'life-decal';
    this.decals.set(name, made); return made;
  }
  of(kind: string) { return kind === 'glass' ? this.glass : kind === 'flame' ? this.flame : kind === 'water' ? this.water : kind === 'jelly' ? this.jelly : kind === 'glow' ? this.glowOff : this.surface; }
  dispose() { for (const m of [this.surface, this.sway, this.petals, this.glowOff, this.glowOn, this.glass, this.flame, this.water, this.jelly, ...this.decals.values()]) m.dispose(); this.decals.clear(); }
}
