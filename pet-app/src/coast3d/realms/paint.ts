import * as T from 'three';
import { SEA_VIEW } from '../terrain';

type Uniforms=Record<string,{value:unknown}>;
/**
 * The worlds keep their paint in vertex colours: square-root coded colour, and glow in alpha.
 * `vertex` may move `transformed`; `surface` may change `outgoingLight` and reads `vWorld` and `vGlow`.
 */
export function painted<M extends T.Material>(material:M, uniforms:Uniforms={}, code:{head?:string; vertexHead?:string; vertex?:string; albedo?:string; surface?:string; glow?:string}={}, key='') {
  (material as M&{vertexColors:boolean}).vertexColors=true;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>\nvarying vec3 vWorld; varying float vGlow;\n${code.vertexHead??''}`)
      .replace('#include <color_vertex>',`vColor=vec4(color.rgb*color.rgb,1.); vGlow=color.a;
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb*=instanceColor.rgb;
        #endif`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>\n${code.vertex??''}`)
      .replace('#include <project_vertex>',`#include <project_vertex>
        vec4 worldAt=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          worldAt=instanceMatrix*worldAt;
        #endif
        vWorld=(modelMatrix*worldAt).xyz;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>\nvarying vec3 vWorld; varying float vGlow;\n${code.head??''}`)
      .replace('#include <color_fragment>',`diffuseColor.rgb*=vColor.rgb;\n${code.albedo??''}`)
      .replace('#include <emissivemap_fragment>',`totalEmissiveRadiance+=vColor.rgb*vGlow*(${code.glow??'1.'});`)
      .replace('#include <opaque_fragment>',`${code.surface??''}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>'realm-'+key;
  return material;
}

/** Pets keep their own colours under water, as if each carried a little lamp. A value, not a light: see Finishes. */
export const DIVER_LAMP={value:0};
export function carryLamp(root:T.Object3D) {
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    for(const material of Array.isArray(node.material)?node.material:[node.material]){
      if(!(material instanceof T.MeshStandardMaterial)||material.userData.diverLamp)continue;
      material.userData.diverLamp=true;
      const base=material.onBeforeCompile,key=material.customProgramCacheKey();
      material.onBeforeCompile=(shader,renderer)=>{
        base.call(material,shader,renderer);
        shader.uniforms.diverLamp=DIVER_LAMP;
        shader.uniforms.nightDepth=SEA_VIEW.dark;
        shader.uniforms.petDusk=SEA_VIEW.dusk;
        shader.uniforms.petRain=SEA_VIEW.rain;
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float diverLamp,nightDepth,petDusk,petRain;')
          .replace('#include <opaque_fragment>', `
            vec3 skyNormal=normalize(inverseTransformDirection(normal,viewMatrix));
            vec3 sunKey=normalize(vec3(-.63,mix(.73,.24,petDusk),.295));
            float facing=clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.);
            float ndl=dot(skyNormal,sunKey);
            // High-key Genshin character NPR cel-ramp + gentle peach terminator SSS + dynamic rim!
            float lit=smoothstep(-.14,.32,ndl);
            vec3 coolSh=mix(vec3(.90,.98,1.12),vec3(.90,.82,1.10),petDusk);
            coolSh=mix(coolSh,vec3(.82,.92,1.18),nightDepth);
            vec3 warmHi=mix(vec3(1.07,1.03,.95),vec3(1.12,.96,.84),petDusk);
            warmHi=mix(warmHi,vec3(.92,.98,1.14),nightDepth);
            outgoingLight*=mix(vec3(1.),mix(coolSh,warmHi,lit),.46);
            outgoingLight+=diffuseColor.rgb*mix(vec3(.09,.13,.20),vec3(.13,.09,.18),petDusk)*(1.-lit)*(1.-nightDepth);
            float termBand=exp(-pow((ndl-.05)*4.2,2.))*(1.-nightDepth)*(1.-petRain*.72);
            outgoingLight+=diffuseColor.rgb*mix(vec3(1.,.68,.38),vec3(1.08,.62,.36),petDusk)*termBand*.09;
            float rim=pow(1.-facing,3.0)*smoothstep(-.30,.62,ndl+skyNormal.y*.45);
            vec3 rimCol=mix(vec3(1.02,.96,.82),vec3(1.20,.78,.46),petDusk);
            rimCol=mix(rimCol,vec3(.40,.68,1.15),nightDepth);
            outgoingLight+=rimCol*rim*mix(.30,.38,max(petDusk,nightDepth))*(1.-petRain*.65);
            outgoingLight+=diffuseColor.rgb*vec3(.18,.24,.38)*nightDepth;
            outgoingLight+=diffuseColor.rgb*vec3(1.,.89,.74)*diverLamp*(.35+.65*facing);
            #include <opaque_fragment>`);
      };
      material.customProgramCacheKey=()=>key+'|diver';
    }
  });
}

/** What stands between the camera and the pet thins out, so a tree never hides it; `near` also clears whatever the camera itself is inside. */
export function parted(material:T.Material,pet:{value:T.Vector3},near=0) {
  const base=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    base.call(material,shader,renderer);shader.uniforms.petAt=pet;
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 petAt;').replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      { vec3 w=(viewMatrix*vec4(petAt,1.)).xyz,p=-vViewPosition; float t=dot(p,w)/max(.01,dot(w,w)),r=length(p-w*t);
        if(t<.93&&r<mix(2.6,1.5,clamp(t,0.,1.))&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>smoothstep(.75,1.,r/mix(2.6,1.5,clamp(t,0.,1.)))+.06)discard;${near?`
        if(t<.93&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>smoothstep(${(near*.55).toFixed(2)},${near.toFixed(2)},length(p)))discard;`:''} }`);
  };
  material.customProgramCacheKey=()=>key+'|parted'+near;
}
