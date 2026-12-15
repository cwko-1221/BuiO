import * as T from 'three';
import { SEA_VIEW } from './terrain';

export type NprKind = 'arch' | 'prop' | 'actor';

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
