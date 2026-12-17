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
export function setShadowFade(compact: boolean) {
  shadowFadeRange.set(compact ? SHADOW_FADE.compact : SHADOW_FADE.desktop);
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
export function setShadowLift(shadowMatrix: T.Matrix4) {
  const e = inverse.copy(shadowMatrix).invert().elements;
  shadowLift.set([e[1], e[5], e[9], e[13]]);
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
  T.ShaderChunk.shadowmap_pars_fragment = 'uniform vec3 gShadowFocus;\nuniform vec2 gShadowFade;\nuniform vec4 gShadowLift;\nfloat gShadowLow = 0.0, gShadowSlope = 0.0, gShadowFrom = -1.0;\n' + chunk.replace(
    compare,
    'return max( step( compare, depth ), gShadowLow * clamp( depth * gShadowSlope + gShadowFrom, 0.0, 1.0 ) );'
  ).replace(
    'bool frustumTest = inFrustum && shadowCoord.z <= 1.0;',
    `bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		gShadowSlope = gShadowLift.z * ${width};
		gShadowFrom = ( dot( vec3( shadowCoord.xy, 1.0 ), gShadowLift.xyw ) - ${low} ) * ${width};
		gShadowLow = 1.0 - clamp( shadowCoord.z * gShadowSlope + gShadowFrom, 0.0, 1.0 );
		#ifdef COAST_LITE
			frustumTest = frustumTest && length( shadowCoord.xy - ( gShadowFocus.z > 0.5 ? gShadowFocus.xy : vec2( 0.5 ) ) ) * 2.0 < ( gShadowFade.y > 0.0 ? gShadowFade.y : 0.99 );
		#endif`
  ).replace(
    needle,
    `// genshinRadialShadow: smooth circular fade round the pet (zero box cutoff, no jump when the map moves)
		vec2 gShadowCentre = gShadowFocus.z > 0.5 ? gShadowFocus.xy : vec2( 0.5 );
		vec2 gShadowEnds = gShadowFade.y > 0.0 ? gShadowFade : vec2( 0.72, 0.99 );
		float gShadowEdge = length( shadowCoord.xy - gShadowCentre ) * 2.0;
		float gRadialFade = 1.0 - smoothstep( gShadowEnds.x, gShadowEnds.y, gShadowEdge );
		return mix( 1.0, shadow, shadowIntensity * gRadialFade );`
  );
  installShadowCrossfade(low, width);
  shadowFadeInstalled = true;
}

/**
 * Every shadow fades in and out: the sun's map is drawn anew only every few metres (and when what stands in it
 * changes), so the map it replaces is kept on a second, unlit sun (shadow-fade.ts) and the shading reads both for half
 * a second, the old one giving way. The old map is read with four taps, and only while it still shows. The second
 * sun adds no light: its own shadow and lighting are skipped.
 */
function installShadowCrossfade(low: string, width: string) {
  const pars = T.ShaderChunk.shadowmap_pars_fragment, end = pars.lastIndexOf('#endif');
  T.ShaderChunk.shadowmap_pars_fragment = 'uniform vec4 gShadowPrevFocus;\nuniform vec4 gShadowPrevLift;\n' + pars.slice(0, end) + `
	#if NUM_DIR_LIGHT_SHADOWS > 1
	float gPreviousShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		if ( shadowCoord.x < 0.0 || shadowCoord.x > 1.0 || shadowCoord.y < 0.0 || shadowCoord.y > 1.0 || shadowCoord.z > 1.0 ) return 1.0;
		gShadowSlope = gShadowPrevLift.z * ${width};
		gShadowFrom = ( dot( vec3( shadowCoord.xy, 1.0 ), gShadowPrevLift.xyw ) - ${low} ) * ${width};
		gShadowLow = 1.0 - clamp( shadowCoord.z * gShadowSlope + gShadowFrom, 0.0, 1.0 );
		vec2 d = shadowRadius * 0.5 / shadowMapSize;
		float shadow = 0.25 * (
			texture2DCompare( shadowMap, shadowCoord.xy + vec2( - d.x, - d.y ), shadowCoord.z ) +
			texture2DCompare( shadowMap, shadowCoord.xy + vec2( d.x, - d.y ), shadowCoord.z ) +
			texture2DCompare( shadowMap, shadowCoord.xy + vec2( - d.x, d.y ), shadowCoord.z ) +
			texture2DCompare( shadowMap, shadowCoord.xy + vec2( d.x, d.y ), shadowCoord.z ) );
		vec2 centre = gShadowPrevFocus.z > 0.5 ? gShadowPrevFocus.xy : vec2( 0.5 );
		vec2 ends = gShadowFade.y > 0.0 ? gShadowFade : vec2( 0.72, 0.99 );
		float fade = 1.0 - smoothstep( ends.x, ends.y, length( shadowCoord.xy - centre ) * 2.0 );
		return mix( 1.0, shadow, shadowIntensity * fade );
	}
	#endif
` + pars.slice(end);
  const lights = T.ShaderChunk.lights_fragment_begin;
  const line = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  const direct = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const loop = lights.indexOf('for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ )');
  const shadowAt = lights.indexOf(line, loop), directAt = lights.indexOf(direct, loop);
  if (loop < 0 || shadowAt < 0 || directAt < 0) { console.warn('[moonbay] Three.js changed the directional light loop: shadows will not cross-fade'); return; }
  const previous = 'directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ]';
  T.ShaderChunk.lights_fragment_begin = lights.slice(0, shadowAt) + `#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
		float gSun = 1.0;
		if ( directLight.visible && receiveShadow ) {
			gSun = getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
			if ( gShadowPrevFocus.w > 0.0 ) gSun = mix( gSun, gPreviousShadow( ${previous} ), gShadowPrevFocus.w );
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

        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 nprWorldN;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            #ifdef USE_INSTANCING
              nprWorldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
            #else
              nprWorldN = normalize(mat3(modelMatrix) * objectNormal);
            #endif`);

        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 nprWorldN; uniform float nprDusk, nprDark, nprRain;')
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
              outgoingLight *= mix(vec3(1.0), mix(coolShade, warmLit, cel), ${rampStrength.toFixed(2)});

              // Airy Mondstadt/Fontaine sky-bounce lift on shaded faces (keeps white sails, stucco, wood & cliffs luminous!).
              vec3 skyBounce = mix(vec3(0.11, 0.16, 0.24), vec3(0.15, 0.11, 0.22), nprDusk);
              skyBounce = mix(skyBounce, vec3(0.045, 0.075, 0.15), nprDark);
              outgoingLight += diffuseColor.rgb * skyBounce * (1.0 - cel) * (0.65 + 0.35 * max(0.0, gN.y));

              // 2. Delicate Genshin warm peach-apricot terminator subsurface scattering band.
              float termBand = exp(-pow((ndl - 0.04) * 4.2, 2.0)) * clearSky;
              vec3 termCol = mix(vec3(1.0, 0.66, 0.36), vec3(1.10, 0.60, 0.34), nprDusk);
              outgoingLight += diffuseColor.rgb * termCol * termBand * ${sssStrength.toFixed(2)};

              // 3. Crisp view-dependent Fresnel rim light (warm ivory by day, peach-gold at dusk, silvery-cyan at night).
              float facing = clamp(abs(dot(normalize(normal), gView)), 0.0, 1.0);
              float fresnel = pow(1.0 - facing, 3.0);
              float rimMask = smoothstep(-0.26, 0.56, ndl + gN.y * 0.42);
              vec3 rimCol = mix(vec3(1.0, 0.96, 0.84), vec3(1.22, 0.78, 0.44), nprDusk);
              rimCol = mix(rimCol, vec3(0.36, 0.64, 1.08), nprDark);
              outgoingLight += rimCol * fresnel * rimMask * ${rimStrength.toFixed(2)} * (1.0 - nprRain * 0.68);
            }
            #include <opaque_fragment>`);
      };

      mat.customProgramCacheKey = () => baseKey + '|gnpr2-' + kind;
      mat.needsUpdate = true;
    }
  });
}
