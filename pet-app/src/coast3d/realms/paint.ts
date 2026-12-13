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
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float diverLamp,nightDepth;')
          .replace('#include <opaque_fragment>', `
            vec3 skyNormal=inverseTransformDirection(normal,viewMatrix);
            float facing=max(0.,dot(normal,normalize(vViewPosition)));
            float lit=smoothstep(.02,.22,dot(skyNormal,vec3(-.63,.73,.295)));
            vec3 ink=mix(vec3(.72,.87,1.08),vec3(1.09,1.04,.94),lit);
            float rim=pow(1.-facing,3.)*smoothstep(-.38,.65,skyNormal.y-.48*skyNormal.x);
            outgoingLight*=mix(vec3(1.),ink,.6);
            outgoingLight+=diffuseColor.rgb*vec3(.25,.27,.35)*nightDepth;
            outgoingLight+=vec3(1.,.81,.47)*rim*.33;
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
