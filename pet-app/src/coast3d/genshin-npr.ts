import * as T from 'three';
import { SEA_VIEW } from './terrain';

export type NprKind = 'arch' | 'prop' | 'actor';

let shadowFadeInstalled = false;

/**
 * Where the pet stands in the sun's shadow map (x, y in 0..1) and whether that is known (z = 1).
 * The shadow map is redrawn only every few metres, but the circle where shadows fade out
 * follows the pet every frame, so distant shadows never jump in when the map catches up.
 * One array shared by every lit material: three.js passes plain typed arrays by reference.
 */
export const shadowFocus = new Float32Array(3);
/** Where the fade circle starts and ends, as a share of the shadow box's half width. */
export const SHADOW_FADE = { desktop: [.70, .92], compact: [.64, .87] } as const;
const shadowFadeRange = new Float32Array([.70, .92]);
let shadowFadeBase: ArrayLike<number> = shadowFadeRange.slice();
/** How far from the pet the sun's shadows reach, as a share of the usual. Beyond it a light device does not read the map at all. */
export function setShadowReach(share: number) {
  shadowFadeRange[0] = shadowFadeBase[0] * share;
  shadowFadeRange[1] = shadowFadeBase[1] * share;
}
export function setShadowFade(compact: boolean) {
  shadowFadeBase = compact ? SHADOW_FADE.compact : SHADOW_FADE.desktop;
  shadowFadeRange.set(shadowFadeBase);
}

/**
 * The sky city never shadows the town, as a floating island in an open world never darkens the land far below, while
 * the city still shadows itself and the town's things the town, from the ground to the top of the observatory. A
 * shadow is left out where what casts it stands above SKY_SPLIT and what it falls on stands below. The town's tallest
 * caster (the observatory) tops out at 30.2 m; the city's lowest rock hangs at 32.6 m. Across the 1.8 m between, the
 * shadow thins out rather than stops.
 */
export const SKY_SPLIT = [30.6, 32.4] as const;
/** The row of the shadow map's inverse that gives world height from a point in it: (u, v, depth, 1) · lift = y. */
const shadowLift = new Float32Array(4);
const inverse = new T.Matrix4();
/** Called whenever the sun's shadow box moves. */
/** `raise`: added to every height, so that where the Sky City is not overhead nothing counts as standing below it. */
export function setShadowLift(shadowMatrix: T.Matrix4, raise = 0) {
  const e = inverse.copy(shadowMatrix).invert().elements;
  shadowLift.set([e[1], e[5], e[9], e[13] + raise]);
}

/**
 * The map the sun's shadows are fading from (shadow-fade.ts): where the pet stands in it (x, y), whether that is known
 * (z), and how much of it still shows (w, 0 once the new map has taken over); and its own lift.
 */
export const shadowPrevFocus = new Float32Array(4);
export const shadowPrevLift = new Float32Array(4);
/** The current map is about to be kept as the previous one: so is its lift. */
export function keepShadowLift() { shadowPrevLift.set(shadowLift); }

/**
 * Patches Three.js's global `getShadow` shader chunk once so orthographic
 * directional shadows fade smoothly in a soft circle around the pet
 * (just like Genshin Impact's cascade-to-AO horizon fade), eliminating any sharp
 * rectangular shadow-box cutoff or sudden shadow pop-in while walking.
 */
export function installGenshinShadowFade() {
  if (shadowFadeInstalled) return;
  const chunk = T.ShaderChunk.shadowmap_pars_fragment;
  const needle = 'return mix( 1.0, shadow, shadowIntensity );';
  if (!chunk.includes(needle) || chunk.includes('genshinRadialShadow')) {
    shadowFadeInstalled = true;
    return;
  }
  for (const id of ['lambert', 'phong', 'standard', 'physical', 'toon', 'shadow'] as const) {
    const lib = T.ShaderLib[id];
    if (lib) Object.assign(lib.uniforms, { gShadowFocus: { value: shadowFocus }, gShadowFade: { value: shadowFadeRange }, gShadowLift: { value: shadowLift },
      gShadowPrevFocus: { value: shadowPrevFocus }, gShadowPrevLift: { value: shadowPrevLift } });
  }
  // Replace only the first occurrence (inside getShadow, NOT getPointShadow).
  // A shader material that was not given the focus sees z = 0 and fades round the map's centre instead.
  // On a weak card (COAST_LITE) the map is not read at all past the end of the fade, where it would not show: the far
  // half of a wide view pays nothing for shadows it never had.
  // The sky split: gShadowLow says how far below SKY_SPLIT the surface being shaded stands, worked out once in
  // getShadow; each reading of the map then leaves out what stands above. A material that was not given the lift sees
  // every height as 0 and keeps every shadow, as before.
  const compare = 'return step( compare, depth );';
  if (!chunk.includes(compare)) console.warn('[moonbay] Three.js changed texture2DCompare');
  // The readings of one pixel lie within a texel or two of each other, so the height of what each finds is worked out
  // as gShadowSlope * depth + gShadowFrom (one multiply-add, in shares of the split's width) from the pixel's own place.
  const [low, width] = [SKY_SPLIT[0].toFixed(2), (1 / (SKY_SPLIT[1] - SKY_SPLIT[0])).toFixed(4)];
  T.ShaderChunk.shadowmap_pars_fragment = 'uniform vec3 gShadowFocus;\nuniform vec2 gShadowFade;\nuniform vec4 gShadowLift;\nuniform vec4 gShadowPrevFocus;\nuniform vec4 gShadowPrevLift;\nbool gShadowPrevious = false;\nfloat gShadowLow = 0.0, gShadowSlope = 0.0, gShadowFrom = -1.0;\n' + chunk.replace(
    compare,
    'return max( step( compare, depth ), gShadowLow * clamp( depth * gShadowSlope + gShadowFrom, 0.0, 1.0 ) );'
  ).replace(
    'bool frustumTest = inFrustum && shadowCoord.z <= 1.0;',
    `bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		// The map read here: the sun's own, or the one it is fading from (installShadowCrossfade).
		vec3 gFocus = gShadowPrevious ? gShadowPrevFocus.xyz : gShadowFocus;
		vec4 gLift = gShadowPrevious ? gShadowPrevLift : gShadowLift;
		vec2 gShadowCentre = gFocus.z > 0.5 ? gFocus.xy : vec2( 0.5 );
		gShadowSlope = gLift.z * ${width};
		gShadowFrom = ( dot( vec3( shadowCoord.xy, 1.0 ), gLift.xyw ) - ${low} ) * ${width};
		gShadowLow = 1.0 - clamp( shadowCoord.z * gShadowSlope + gShadowFrom, 0.0, 1.0 );
		#ifdef COAST_LITE
			frustumTest = frustumTest && length( shadowCoord.xy - gShadowCentre ) * 2.0 < ( gShadowFade.y > 0.0 ? gShadowFade.y : 0.99 );
		#endif`
  ).replace(
    needle,
    `// genshinRadialShadow: smooth circular fade round the pet (zero box cutoff, no jump when the map moves)
		vec2 gShadowEnds = gShadowFade.y > 0.0 ? gShadowFade : vec2( 0.72, 0.99 );
		float gShadowEdge = length( shadowCoord.xy - gShadowCentre ) * 2.0;
		float gRadialFade = 1.0 - smoothstep( gShadowEnds.x, gShadowEnds.y, gShadowEdge );
		// In flight the previous centre may trail the pet by more than the radial margin.
		vec2 gMapEdge = abs( shadowCoord.xy * 2.0 - 1.0 );
		gRadialFade *= 1.0 - smoothstep( 0.94, 1.0, max( gMapEdge.x, gMapEdge.y ) );
		return mix( 1.0, shadow, shadowIntensity * gRadialFade );`
  );
  installShadowCrossfade();
  shadowFadeInstalled = true;
}

/**
 * Every shadow fades in and out: the sun's map is drawn anew only every few metres (and when what stands in it
 * changes), so the map it replaces is kept on a second, unlit sun (shadow-fade.ts) and the shading reads both for half
 * a second, the old one giving way. Both are read by the same getShadow. They must be: in flight one map follows
 * another all the time, and an old map read with any other filter makes every shadow's edge flicker. The old map is
 * read only while it still shows. The second sun adds no light: its own shadow and lighting are skipped.
 */
function installShadowCrossfade() {
  const lights = T.ShaderChunk.lights_fragment_begin;
  const line = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  const direct = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const loop = lights.indexOf('for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ )');
  const shadowAt = lights.indexOf(line, loop), directAt = lights.indexOf(direct, loop);
  if (loop < 0 || shadowAt < 0 || directAt < 0) { console.warn('[moonbay] Three.js changed the directional light loop: shadows will not cross-fade'); return; }
  const previous = 'directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ]';
  T.ShaderChunk.lights_fragment_begin = lights.slice(0, shadowAt) + `#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
		float gSun = 1.0;
		// What faces away from the sun gets none of its light either way: no need to look for a shadow there.
		#ifdef COAST_LITE
		if ( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) {
		#else
		if ( directLight.visible && receiveShadow ) {
		#endif
			gSun = getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
			if ( gShadowPrevFocus.w > 0.0 ) {
				gShadowPrevious = true;
				gSun = mix( gSun, getShadow( ${previous} ), gShadowPrevFocus.w );
				gShadowPrevious = false;
			}
		}
		directLight.color *= gSun;
		#elif !( UNROLLED_LOOP_INDEX == 1 && NUM_DIR_LIGHT_SHADOWS > 1 )
		${line}
		#endif` + lights.slice(shadowAt + line.length, directAt) + `#if !( UNROLLED_LOOP_INDEX == 1 && NUM_DIR_LIGHT_SHADOWS > 1 )
		${direct}
		#endif` + lights.slice(directAt + direct.length);
}

/**
 * Shared 4x4 Bayer screen-door dithering helper (GLSL) matching Genshin Impact's
 * smooth distance dissolve for props, foliage, and undergrowth without shrinking objects.
 */
export const BAYER_DITHER_GLSL = `
float genshinBayer4(vec2 p) {
  vec2 c = mod(floor(p), 4.0);
  int x = int(c.x);
  int y = int(c.y);
  int idx = y * 4 + x;
  if (idx == 0) return 0.03125;
  if (idx == 1) return 0.53125;
  if (idx == 2) return 0.15625;
  if (idx == 3) return 0.65625;
  if (idx == 4) return 0.78125;
  if (idx == 5) return 0.28125;
  if (idx == 6) return 0.90625;
  if (idx == 7) return 0.40625;
  if (idx == 8) return 0.21875;
  if (idx == 9) return 0.71875;
  if (idx == 10) return 0.09375;
  if (idx == 11) return 0.59375;
  if (idx == 12) return 0.96875;
  if (idx == 13) return 0.46875;
  if (idx == 14) return 0.84375;
  return 0.34375;
}
`;

/**
 * Unified Genshin Impact NPR (Non-Photorealistic Rendering) shader upgrade.
 * Replaces grey/brown PBR shadow roll-off with:
 *  1) Soft-stepped anime shadow color ramp (cool azure-periwinkle shadows by day,
 *     twilight violet at dusk, luminous sapphire at night).
 *  2) Signature warm peach-amber terminator subsurface scattering band right along
 *     the sun/shadow boundary.
 *  3) Clean view-dependent Fresnel rim light (warm ivory-gold by day, molten amber at dusk,
 *     silvery-cyan moonlight at night) so architecture, props, and NPCs pop against the sky.
 *  4) Subtle sky-upward hemisphere sheen & cohesive stylized roughness polish.
 */
export function applyGenshinNPR(root: T.Object3D, kind: NprKind = 'prop') {
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!(mat instanceof T.MeshStandardMaterial || mat instanceof T.MeshLambertMaterial)) continue;
      if (mat.userData.genshinNpr || mat.userData.foliageEnhanced) continue;
      // Skip pure glowing lamp glass / emissive orbs so their emission stays clean.
      if (/opal globe|lanternglow|glass$/i.test(mat.name)) continue;
      mat.userData.genshinNpr = kind;

      const base = mat.onBeforeCompile;
      const baseKey = mat.customProgramCacheKey();
      const rimStrength = kind === 'actor' ? 0.28 : kind === 'arch' ? 0.18 : 0.22;
      const rampStrength = kind === 'actor' ? 0.48 : kind === 'arch' ? 0.34 : 0.40;
      const sssStrength = kind === 'actor' ? 0.09 : 0.06;

      mat.onBeforeCompile = (shader, renderer) => {
        base.call(mat, shader, renderer);
        shader.uniforms.nprDusk = SEA_VIEW.dusk;
        shader.uniforms.nprDark = SEA_VIEW.dark;
        shader.uniforms.nprRain = SEA_VIEW.rain;
        // Numbers to set, not text in the shader: buildings, props and residents share one.
        shader.uniforms.nprBy = { value: new T.Vector3(rampStrength, sssStrength, rimStrength) };

        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 nprWorldN;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            #ifdef USE_INSTANCING
              nprWorldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
            #else
              nprWorldN = normalize(mat3(modelMatrix) * objectNormal);
            #endif`);

        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 nprWorldN; uniform float nprDusk, nprDark, nprRain; uniform vec3 nprBy;')
          .replace('#include <opaque_fragment>', `
            {
              vec3 gN = normalize(nprWorldN);
              vec3 gSun = normalize(vec3(-0.63, mix(0.73, 0.24, nprDusk), 0.295));
              vec3 gView = normalize(vViewPosition);
              float ndl = dot(gN, gSun);
              float clearSky = (1.0 - nprDark) * (1.0 - nprRain * 0.72);

              // 1. High-key airy Genshin anime shadow ramp (luminous pastel-periwinkle shadows, NEVER dark charcoal!).
              float cel = smoothstep(-0.18, 0.36, ndl);
              vec3 coolShade = mix(vec3(0.92, 0.99, 1.13), vec3(0.90, 0.84, 1.12), nprDusk);
              coolShade = mix(coolShade, vec3(0.84, 0.94, 1.18), nprDark);
              vec3 warmLit = mix(vec3(1.06, 1.03, 0.96), vec3(1.12, 0.98, 0.86), nprDusk);
              warmLit = mix(warmLit, vec3(0.92, 0.98, 1.12), nprDark);
              outgoingLight *= mix(vec3(1.0), mix(coolShade, warmLit, cel), nprBy.x);

              // Airy Mondstadt/Fontaine sky-bounce lift on shaded faces (keeps white sails, stucco, wood & cliffs luminous!).
              vec3 skyBounce = mix(vec3(0.11, 0.16, 0.24), vec3(0.15, 0.11, 0.22), nprDusk);
              skyBounce = mix(skyBounce, vec3(0.045, 0.075, 0.15), nprDark);
              outgoingLight += diffuseColor.rgb * skyBounce * (1.0 - cel) * (0.65 + 0.35 * max(0.0, gN.y));

              // 2. Delicate Genshin warm peach-apricot terminator subsurface scattering band.
              float termBand = exp(-pow((ndl - 0.04) * 4.2, 2.0)) * clearSky;
              vec3 termCol = mix(vec3(1.0, 0.66, 0.36), vec3(1.10, 0.60, 0.34), nprDusk);
              outgoingLight += diffuseColor.rgb * termCol * termBand * nprBy.y;

              // 3. Crisp view-dependent Fresnel rim light (warm ivory by day, peach-gold at dusk, silvery-cyan at night).
              float facing = clamp(abs(dot(normalize(normal), gView)), 0.0, 1.0);
              float fresnel = pow(1.0 - facing, 3.0);
              float rimMask = smoothstep(-0.26, 0.56, ndl + gN.y * 0.42);
              vec3 rimCol = mix(vec3(1.0, 0.96, 0.84), vec3(1.22, 0.78, 0.44), nprDusk);
              rimCol = mix(rimCol, vec3(0.36, 0.64, 1.08), nprDark);
              outgoingLight += rimCol * fresnel * rimMask * nprBy.z * (1.0 - nprRain * 0.68);
            }
            #include <opaque_fragment>`);
      };

      mat.customProgramCacheKey = () => baseKey + '|gnpr3';
      mat.needsUpdate = true;
    }
  });
}
