import * as T from 'three';
import type { Placement } from './assets';
import { townAtlas } from './town-light';
import { WIDTH, DEPTH } from './island';

/** Photographic relief for the town's ground. Each surface is a colour and a relief: slope in red and green, height in blue. */
export type GroundMaps=Record<'meadow'|'earth'|'cobble'|'slab',readonly [T.Texture,T.Texture]>&{grain:T.Texture};
const files=import.meta.glob<string>('./ground/*.webp',{eager:true,query:'?url',import:'default'});

export async function loadGround(compact:boolean):Promise<GroundMaps> {
  const loader=new T.TextureLoader();
  const one=async(name:string)=>{
    const map=await loader.loadAsync((compact?files['./ground/'+name+'-512.webp']:undefined)??files['./ground/'+name+'.webp']);
    map.wrapS=map.wrapT=T.RepeatWrapping;map.flipY=false;map.anisotropy=compact?4:8;
    if(name.endsWith('color'))map.colorSpace=T.SRGBColorSpace;
    return map;
  };
  const pair=(name:string)=>Promise.all([one(name+'-color'),one(name+'-relief')]);
  const [meadow,earth,cobble,slab,grain]=await Promise.all([pair('meadow'),pair('earth'),pair('cobble'),pair('slab'),one('grain-relief')]);
  return {meadow,earth,cobble,slab,grain};
}
export function releaseGround(maps:GroundMaps) {
  for(const item of Object.values(maps))for(const map of Array.isArray(item)?item:[item as T.Texture])map.dispose();
}

/**
 * The whole ground in one material. Surfaces meet by height, not by fading: blades stand over the edge of a path
 * and pebbles show through the turf. Paving in the squares is laid out here, stone by stone.
 */
export function dressGround(material:T.MeshStandardMaterial, maps:GroundMaps, sand:readonly T.Texture[], cliff:readonly T.Texture[], seabedReady:{value:number}, phone:boolean, sky:{dark:{value:number},rain:{value:number},dusk:{value:number}}, plots:Placement[],clock:{value:number}) {
  const atlas=townAtlas(phone,plots);
  material.addEventListener('dispose',()=>atlas.dispose());
  material.map=null;
  material.onBeforeCompile=shader=>{
    shader.uniforms.townTime=clock;shader.uniforms.townDark=sky.dark;shader.uniforms.townRain=sky.rain;shader.uniforms.townDusk=sky.dusk;
    const images={atlas,meadowC:maps.meadow[0],meadowR:maps.meadow[1],earthC:maps.earth[0],earthR:maps.earth[1],cobbleC:maps.cobble[0],cobbleR:maps.cobble[1],slabC:maps.slab[0],slabR:maps.slab[1],sandC:sand[0],sandN:sand[1],cliffC:cliff[0],cliffN:cliff[1]};
    for(const [name,value] of Object.entries(images))shader.uniforms[name]={value};
    shader.uniforms.seabedReady=seabedReady;
    // A weak card (COAST_LITE) works out the slow tones once a corner instead of once a pixel. The ground has a
    // corner every metre, and these change over 8 to 70 metres: the two broad grass drifts are read from the
    // grass picture at about one sample a metre, which is all a corner can carry, and the sun and cloud bands are
    // smooth waves. The finest drift, a 3 m wave, is softened a little by this; side by side the ground reads the same.
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 blend; attribute float altitude; varying vec4 vBlend; varying vec2 metres; varying float tideHeight; varying vec3 landUp;
      #ifdef COAST_LITE
        uniform sampler2D meadowC; varying vec3 broadDrift; varying vec2 skyBands;
      #endif`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vBlend=blend; metres=position.xz; tideHeight=altitude; landUp=normal;
      #ifdef COAST_LITE
      {
        float across=float(textureSize(meadowC,0).x);
        vec2 at=position.xz;
        float a=textureLod(meadowC,mat2(.80,-.60,.60,.80)*at*.042,log2(across*.042)).g;
        float b=textureLod(meadowC,mat2(.93,.37,-.37,.93)*at*.115+vec2(a*.24,-a*.18),log2(across*.115)).g;
        float c=textureLod(meadowC,mat2(.80,-.60,.60,.80)*at*.29+vec2(b*.12),log2(across*.29)).g;
        broadDrift=vec3(a,b,c);
        float patch_=sin(at.x*.32+sin(at.y*.13))*sin(at.y*.23);
        skyBands=vec2(patch_,smoothstep(.24,.7,sin(at.x*.091+sin(at.y*.19))*cos(at.y*.124)+.24*patch_));
      }
      #endif`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec4 vBlend; varying vec2 metres; varying float tideHeight; varying vec3 landUp; uniform float seabedReady,townDark,townRain,townDusk,townTime;
      #ifdef COAST_LITE
        varying vec3 broadDrift; varying vec2 skyBands;
      #endif
      uniform sampler2D ${Object.keys(images).join(', ')};
      float chance(float n){return fract(sin(n*91.345)*47453.5453);}
      vec2 lean(vec3 relief){return relief.rg*2.-1.;}
      /** How far one surface has taken over from another, given the share it was promised and how high each stands. */
      float over(float share,float mine,float theirs){float s=share+(mine-theirs)*2.2*share*(1.-share);return smoothstep(.36,.64,s);}
      /** One cut stone: f runs -.5 .. .5 across it, size in metres. Gives its colour, and leans its rounded edges. */
      vec3 sett(vec2 f,vec2 size,vec2 across,vec2 along,float id,float far,inout vec2 tilt,inout float height){
        vec2 turn=vec2(chance(id+3.1),chance(id+7.7)), at=metres*.5+turn*5.;
        vec3 face=texture2D(slabC,at).rgb;
        #ifdef COAST_LITE
          vec3 relief=vec3(.5,.5,.6);
        #else
          vec3 relief=texture2D(slabR,at).rgb;
        #endif
        face=mix(face,vec3(.82,.78,.67),.36);
        vec2 edge=(.5-abs(f))*size+(relief.b-.6)*.021; float d=min(edge.x,edge.y);
        float round_=1.-smoothstep(.010,.065,d), gap=(1.-smoothstep(.004,.018,d))*mix(1.,.30,far);
        vec2 out_=edge.x<edge.y?across*sign(f.x):along*sign(f.y);
        tilt=mix(lean(relief)*.8+out_*round_*.75,vec2(0.),gap)*(1.-.7*far);
        height=mix(.66+relief.b*.12-round_*.10,.14,gap);
        return mix(face*(.86+.24*turn.x)*(1.-.10*round_),vec3(.37,.36,.37),gap*.65);
      }`).replace('#include <map_fragment>',`
        // Below the shelf the sea has a floor of its own.
        // (Weak cards have those triangles taken out instead: a discard makes them shade ground that is hidden anyway.)
        #ifndef COAST_LITE
          if(seabedReady>.5&&tideHeight<-1.9)discard;
        #endif
        float away=length(vViewPosition), far=smoothstep(24.,98.,away);
        vec2 tilt=vec2(0.),lay; vec3 steep=vec3(0.); float height=.5,rough=.95,rise;
        // Meadow: broad drifts of sun-bleached and deeper green over the blades themselves.
        vec3 turf=texture2D(meadowC,metres*.56).rgb;
        #ifdef COAST_LITE
          vec3 turfR=vec3(.5,.5,min(1.,1.2*sqrt(turf.g)));
        #else
          vec3 turfR=texture2D(meadowR,metres*.56).rgb;
        #endif
        // Organic multi-octave rotated FBM meadow pooling (ZERO wavy checkerboard stripes at aerial altitude!).
        mat2 mRot1=mat2(.80,-.60,.60,.80), mRot2=mat2(.93,.37,-.37,.93);
        vec2 pA=mRot1*metres*.042, pB=mRot2*metres*.115, pC=mRot1*metres*.29;
        #ifdef COAST_LITE
          float fbmA=broadDrift.x, fbmB=broadDrift.y;
        #else
          float fbmA=texture2D(meadowC,pA).g;
          float fbmB=texture2D(meadowC,pB+vec2(fbmA*.24,-fbmA*.18)).g;
        #endif
        #ifdef COAST_LITE
          float fbmC=broadDrift.z;
        #else
          float fbmC=texture2D(meadowC,pC+vec2(fbmB*.12)).g;
        #endif
        float drift=.32+.36*fbmA+.22*fbmB+.10*fbmC;
        float patchTone=smoothstep(.26,.76,fbmA*.56+fbmB*.32+fbmC*.12);
        vec3 field=mix(vec3(.068,.335,.145),vec3(.275,.525,.088),patchTone);
        field=mix(field,vec3(.36,.58,.115),smoothstep(.54,.84,fbmA*.65+fbmB*.35)*.38);
        float bladeTex=mix(turf.g,fbmC*.56+fbmB*.44,smoothstep(24.,108.,away));
        vec3 groundColor=field*(.88+.24*drift)*(.80+.72*bladeTex);
        tilt=lean(turfR)*mix(.28,.36,far);
        height=.25+.62*turfR.b;
        vec4 share=clamp(vBlend+(drift-.5)*.55*vBlend*(1.-vBlend)*4.*.5,0.,1.);
        // Keep cobblestone paving strictly on level terraces/plazas; rolling hillsides stay grassy or rocky.
        share.y*=smoothstep(.80,.945,landUp.y);
        // Rough, wind-scoured shoulders keep the worn centre legible with soft organic clover edges.
        float fleck=smoothstep(.015,.18,turf.r)-.46;
        share.x=clamp(share.x+share.x*(1.-share.x)*(fleck*1.42+.48*sin(metres.x*7.5+sin(metres.y*5.2))),0.,1.);
        if(vBlend.z>.004){
          vec3 grains=texture2D(sandC,vec2(metres.x,-metres.y)*.25).rgb;
          #ifdef COAST_LITE
            vec3 ripple=vec3(.5,.5,1.);
          #else
            vec3 ripple=texture2D(sandN,vec2(metres.x,-metres.y)*.25).rgb;
          #endif
          float dry=smoothstep(.05,.62,tideHeight+(drift-.5)*.12);
          vec3 sand=mix(vec3(.80,.72,.58),grains,.55)*mix(vec3(.62,.52,.39),vec3(1.10,.98,.78),dry);
          float t=over(share.z,.55+.2*grains.g,height);
          groundColor=mix(groundColor,sand,t);tilt=mix(tilt,vec2(ripple.r*2.-1.,1.-ripple.g*2.)*.26,t);height=mix(height,.5,t);rough=mix(rough,mix(.34,.95,dry),t);
        }
        if(vBlend.x>.004){
          vec3 clay=texture2D(earthC,metres*.42).rgb;
          #ifdef COAST_LITE
            vec3 clayR=vec3(.5,.5,min(1.,.8*sqrt(clay.g)));
          #else
            vec3 clayR=texture2D(earthR,metres*.42).rgb;
          #endif
          float village=smoothstep(132.,139.5,metres.y)*smoothstep(71.,85.,metres.x);
          float trackWear=smoothstep(.52,.95,share.x);
          clay=mix(clay,vec3(dot(clay,vec3(.3,.59,.11))),.20)*mix(vec3(1.64,1.50,1.26),vec3(1.62,1.44,1.20),village)*(.88+.26*drift);
          clay=mix(clay,vec3(.78,.54,.31)*(.84+.30*drift),.56);
          // Warm sunlit ochre center wear + cooler earthy shoulder grit & crisp stone relief.
          clay*=mix(vec3(.84,.80,.76),vec3(1.09,1.02,.90),trackWear);
          float t=over(share.x,clayR.b+.14,height);
          clay*=1.-.28*(1.-t);groundColor=mix(groundColor,clay,t);tilt=mix(tilt,lean(clayR)*.68,t);height=mix(height,clayR.b,t);rough=mix(rough,.88,t);
        }
        if(vBlend.y>.004&&share.y>.004){
          // Crescent Square and the market lay their own stones over the setts. Well inside them the setts are never
          // seen, so they are not read (the edges, where a quad may straddle, stay under the laid stones).
          vec2 plaza=metres-vec2(121.,88.); float plazaRadius=length(plaza);
          vec2 market=metres-vec2(66.,50.6); float marketEllip=length(market*vec2(.77,1.23));
          vec3 paving=vec3(.62,.59,.54); lay=vec2(0.); float stand=.84, worn=.76;
          if(plazaRadius>23.&&marketEllip>22.){
            vec3 pavingR=texture2D(cobbleR,metres*.333).rgb;
            float stoneVar=.86+.26*sin(floor(metres.x*1.6)*17.3+floor(metres.y*1.6)*31.7);
            paving=mix(texture2D(cobbleC,metres*.333).rgb*vec3(1.10,1.12,1.20)*stoneVar,vec3(.62,.59,.54),.36)*(.86+.24*drift);
            lay=lean(pavingR)*.74; stand=pavingR.b+.18;
          }
          // Crescent Square: courses of cut stone round the moon, with bands and an inlaid ring.
          if(plazaRadius<24.4){
            float course=floor(plazaRadius/.72), middle=(course+.5)*.72, count=max(6.,floor(6.2832*middle/1.02));
            float bearing=(atan(plaza.y,plaza.x)/6.2832+.5)*count+mod(course,2.)*.5, cell=mod(floor(bearing),count);
            vec2 outward=plaza/max(plazaRadius,.01), round_=vec2(-outward.y,outward.x), slant; float top;
            vec3 stones=sett(vec2(fract(bearing),fract(plazaRadius/.72))-.5,vec2(6.2832*plazaRadius/count,.72),round_,outward,course*37.+cell,far,slant,top);
            float band=step(abs(middle-17.6),.40)+step(abs(middle-21.6),.40), inlay=step(abs(middle-18.36),.40)+step(abs(middle-10.44),.40)*(1.-step(.5,mod(cell,4.)));
            stones*=mix(vec3(1.02,.90,.78),vec3(1.00,.80,.66),step(.62,chance(course*37.+cell+.5)));
            stones=mix(stones,stones*vec3(.72,.60,.50),min(1.,band)); stones=mix(stones,stones*vec3(.52,.80,.84),min(1.,inlay));
            float t=1.-step(23.7,(course+1.)*.72);
            paving=mix(paving,stones,t);lay=mix(lay,slant,t);stand=mix(stand,top,t);worn=mix(worn,.70,t);
          }
          // Tangerine Market: fired brick in a basket of twos, and a pale ring where the crier stands.
          if(marketEllip<29.2){
            float marketRadius=length(market); vec2 block=floor(market/.60), inside=fract(market/.60); bool turned=mod(block.x+block.y,2.)>.5;
            vec2 b=turned?inside.yx:inside; float half_=floor(b.y*2.); vec2 f=vec2(b.x,fract(b.y*2.))-.5, slant; float top, id=block.x*13.7+block.y*57.3+half_*5.1;
            vec3 brick=sett(f,vec2(.60,.30),turned?vec2(0.,1.):vec2(1.,0.),turned?vec2(1.,0.):vec2(0.,1.),id,far,slant,top);
            float brickDrift=.5+.5*sin(metres.x*.23+sin(metres.y*.19))*cos(metres.y*.21);
            vec3 brickTone=mix(vec3(.92,.54,.38),vec3(1.06,.74,.52),chance(id+.3));
            brickTone=mix(brickTone,vec3(.82,.68,.54),brickDrift*.32);
            brick*=brickTone;
            // Decorative mosaic border & sunlit weathered sandstone medallions across the market floor.
            float ring=max(1.-smoothstep(.16,.20,abs(marketRadius-3.2)),1.-smoothstep(.08,.12,abs(marketRadius-2.6)));
            float outerRing=1.-smoothstep(.18,.24,abs(marketRadius-9.8));
            float spoke=step(.96,cos(atan(market.y,market.x)*8.))*smoothstep(3.3,3.7,marketRadius)*(1.-smoothstep(9.5,9.9,marketRadius));
            float motif=max(ring,max(outerRing*.85,spoke*.65));
            if(motif>0.){vec3 pale=texture2D(slabC,metres*.5).rgb*mix(vec3(1.10,1.01,.87),vec3(.52,.74,.76),outerRing*.45);brick=mix(brick,pale,motif);slant*=1.-motif*.7;top=mix(top,.72,motif);}
            float t=smoothstep(.46,.54,1.-smoothstep(19.,29.,marketEllip)+(chance(id)-.5)*.34);
            paving=mix(paving,brick,t);lay=mix(lay,slant,t);stand=mix(stand,top,t);worn=mix(worn,.82,t);
          }
          // Starsail Harbour: an eight-pointed compass let into the setts.
          vec2 rose=metres-vec2(146.,243.); float roseRadius=length(rose);
          if(roseRadius<13.6){
            float bearing=atan(rose.x,-rose.y), course=floor(roseRadius/.62), middle=(course+.5)*.62, count=max(6.,floor(6.2832*middle/.92));
            float seat=(bearing/6.2832+.5)*count+mod(course,2.)*.5, cell=mod(floor(seat),count);
            vec2 outward=rose/max(roseRadius,.01), round_=vec2(outward.y,-outward.x)*-1., slant; float top;
            vec3 stones=sett(vec2(fract(seat),fract(roseRadius/.62))-.5,vec2(6.2832*roseRadius/count,.62),round_,outward,course*31.+cell,far,slant,top)*vec3(1.02,.92,.80);
            float major=abs(mod(bearing+.7854,1.5708)-.7854),minor=abs(mod(bearing,1.5708)-.7854);
            float longEdge=major*roseRadius-.26*(9.6-roseRadius), shortEdge=minor*roseRadius-.24*(6.6-roseRadius);
            float longPoint=1.-smoothstep(-.02,.02,longEdge), shortPoint=1.-smoothstep(-.02,.02,shortEdge), half1=step(0.,sin(bearing*4.));
            vec3 polished=texture2D(slabC,metres*.5+.2).rgb;
            stones=mix(stones,polished*mix(vec3(.82,.34,.22),vec3(.98,.50,.34),half1),shortPoint);stones=mix(stones,polished*mix(vec3(.16,.44,.45),vec3(.27,.62,.60),half1),longPoint);
            float inlaid=max(longPoint,shortPoint), seam=max(1.-smoothstep(.015,.04,abs(longEdge)),(1.-longPoint)*(1.-smoothstep(.015,.04,abs(shortEdge))));
            stones=mix(stones,vec3(.80,.60,.30),seam*step(roseRadius,9.7)*.9); slant*=1.-inlaid*.85;
            float rings=step(abs(middle-10.4),.32)+step(abs(middle-12.3),.32); stones=mix(stones,stones*vec3(1.16,1.08,.92),min(1.,rings));
            float t=1.-smoothstep(13.0,13.1,roseRadius);
            paving=mix(paving,stones,t);lay=mix(lay,slant,t);stand=mix(stand,top,t);worn=mix(worn,mix(.72,.42,inlaid),t);
          }
          // Jade Observatory Terrace: handcrafted sunlit limestone & jade-inlaid celestial paving.
          vec2 obs=metres-vec2(183.,36.); float obsR=length(obs*vec2(.92,1.));
          if(obsR<17.2&&tideHeight>11.6){
            float course=floor(obsR/.78), middle=(course+.5)*.78, count=max(6.,floor(6.2832*middle/1.06));
            float bearing=(atan(obs.y,obs.x)/6.2832+.5)*count+mod(course,2.)*.5, cell=mod(floor(bearing),count);
            vec2 outward=obs/max(obsR,.01), round_=vec2(-outward.y,outward.x), slant; float top;
            vec3 stones=sett(vec2(fract(bearing),fract(obsR/.78))-.5,vec2(6.2832*obsR/count,.78),round_,outward,course*29.+cell,far,slant,top);
            float jadeRing=step(abs(middle-10.9),.38)+step(abs(middle-14.8),.36);
            float goldLine=step(abs(middle-11.5),.18);
            stones*=vec3(1.04,.96,.85);
            stones=mix(stones,stones*vec3(.36,.72,.70),min(1.,jadeRing));
            stones=mix(stones,vec3(.92,.68,.30),min(1.,goldLine)*.85);
            float t=1.-smoothstep(16.2,17.0,obsR);
            paving=mix(paving,stones,t);lay=mix(lay,slant,t);stand=mix(stand,top,t);worn=mix(worn,.66,t);
          }
          float t=over(share.y,stand,height);
          if(abs(metres.x-121.)<5.5&&metres.y>116.)t=max(t,1.-smoothstep(30.6,32.,plazaRadius));
          groundColor=mix(groundColor,paving,t);tilt=mix(tilt,lay,t);height=mix(height,stand,t);rough=mix(rough,worn,t);
        }
        // Steep cliffs & rocky escarpments ALWAYS use triplanar cliff rock with mossy grass crowns.
        float steepCliff=1.-smoothstep(.66,.88,landUp.y);
        float rockWeight=max(vBlend.w,steepCliff);
        if(rockWeight>.004){
          // Bare rock, laid on the two upright planes so that no bed is stretched down a face.
          float side=smoothstep(.3,.7,abs(landUp.x)/(abs(landUp.x)+abs(landUp.z)+.001));
          vec2 a=vec2(metres.y,-tideHeight)*.17, b=vec2(metres.x,-tideHeight)*.17;
          vec3 crag=mix(texture2D(cliffC,b).rgb,texture2D(cliffC,a).rgb,side);
          #ifdef COAST_LITE
            vec3 bump=vec3(0.);
          #else
            vec3 bump=mix(texture2D(cliffN,b).rgb,texture2D(cliffN,a).rgb,side)*2.-1.;
          #endif
          // Genshin stylized warm sunlit limestone ledges & cool blue-slate crevices + grassy mossy crown.
          float strata=.5+.5*sin(tideHeight*2.15+sin(metres.x*.31+metres.y*.27)*1.4);
          vec3 rockCol=crag*mix(vec3(.74,.80,.92),vec3(1.12,1.05,.94),strata*.65+.35*smoothstep(.45,.82,landUp.y));
          float mossCrown=smoothstep(.64,.84,landUp.y+(drift-.5)*.18)*smoothstep(1.0,3.2,tideHeight);
          rockCol=mix(rockCol,field*(.90+.30*turf.g),mossCrown*.74);
          float t=max(smoothstep(.12,.45,steepCliff),over(rockWeight,.62+.35*crag.g,height));
          groundColor=mix(groundColor,rockCol,t);tilt*=1.-t;rough=mix(rough,.90,t);
          steep=vec3(bump.x*(1.-side),-bump.y,bump.x*side)*1.22*t;
        }
        // A flush stone wind rose between the beds, centred on the arrival path.
        vec2 gate=metres-vec2(121.,117.1);
        float ringRadius=length(gate);
        if(ringRadius<2.43){
          float angle=atan(gate.y,gate.x+.00001);
          float ray=abs(fract(angle*1.2732395+.5)-.5);
          float point=smoothstep(.61,.71,ringRadius)*(1.-smoothstep(1.65,1.71,ringRadius+ray*3.1));
          float band=abs(ringRadius-1.96);
          float gold=1.-smoothstep(.014,.031,min(abs(band-.18),abs(ringRadius-1.44)));
          float lozenge=1.-smoothstep(.069,.096,band+ray*.57);
          vec3 marble=mix(vec3(.72,.615,.45),vec3(.34,.52,.54),.46*point);
          marble=mix(marble,vec3(.13,.32,.37),.89*(1.-smoothstep(.15,.18,band)));
          marble=mix(marble,vec3(.84,.53,.18),max(gold,lozenge));
          groundColor=mix(groundColor,marble*(.64+.53*height),.82*(1.-smoothstep(2.13,2.32,ringRadius)));
          tilt*=.62;
        }
        // The hollows between blades, stones and grains keep a little shade.
        groundColor*=mix(1.,.70+.46*height,.50*(1.-.5*far));
        #ifdef COAST_LITE
          float lightPatch=skyBands.x, cloudShade=skyBands.y;
        #else
          float lightPatch=sin(metres.x*.32+sin(metres.y*.13))*sin(metres.y*.23);
          // Broken bands of sun and skylight read across the whole slope.
          float cloudShade=smoothstep(.24,.7,sin(metres.x*.091+sin(metres.y*.19))*cos(metres.y*.124)+.24*lightPatch);
        #endif
        diffuseColor.rgb*=groundColor*mix(vec3(1.02,1.,1.02),vec3(.65,.82,1.04),cloudShade);
        vec3 neighbourhood=texture2D(atlas,metres/vec2(${WIDTH}.,${DEPTH}.)).rgb;
        float occlusion=max(neighbourhood.r,neighbourhood.b*.56*(1.-townRain*.64));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.26,.39,.60),occlusion);
        float puddle=smoothstep(.05,.37,lightPatch+.34*sin(metres.y*1.8+metres.x)+.28*turfR.b-.12)*townRain*(1.-rockWeight)*max(vBlend.x,vBlend.y);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.60,.72,.81),townRain);
      `).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(rough,.18,puddle);')
      .replace('#include <opaque_fragment>',`
        // High-key airy Genshin NPR terrain harmony: cool pastel-azure shadow shift without darkening ground.
        {
          vec3 tSun=normalize(vec3(-.63,mix(.73,.24,townDusk),.295));
          float tNdl=dot(normalize(landUp),tSun);
          float tCel=smoothstep(-.12,.42,tNdl);
          vec3 tSh=mix(vec3(.92,.98,1.10),vec3(.92,.85,1.10),townDusk);
          tSh=mix(tSh,vec3(.86,.94,1.16),townDark);
          vec3 tHi=mix(vec3(1.04,1.02,.96),vec3(1.10,.96,.84),townDusk);
          outgoingLight*=mix(vec3(1.),mix(tSh,tHi,tCel),.26*(1.-townRain*.65));
        }
        outgoingLight+=neighbourhood.g*vec3(.82,.42,.125)*(townDark*1.12+townDusk*.68)*(1.-neighbourhood.r*.48);
        if(townDusk>.001){
          float sunRim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.2);
          outgoingLight+=vec3(.24,.10,.03)*sunRim*townDusk*(1.-occlusion*.7);
        }
        if(townDark>.001){
          float moonRim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6)*max(0.,landUp.y);
          outgoingLight+=vec3(.042,.088,.18)*moonRim*townDark;
        }
        if(puddle>.001){
          float skyGlance=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
          outgoingLight=mix(outgoingLight,vec3(.31,.53,.78),puddle*(.08+.48*skyGlance));
          vec2 cell=metres*1.56, inside=fract(cell)-.5;
          float seed=chance(dot(floor(cell),vec2(9.,73.)));
          float age=fract(townTime*(.85+.57*seed)+seed*7.);
          float radius=length(inside+.197*sin(vec2(seed*16.,seed*29.)));
          float drop=1.-smoothstep(.009,.039,abs(radius-.27*age));
          outgoingLight+=vec3(.205,.283,.39)*puddle*drop*(1.-age)*step(.67,seed)*(1.-smoothstep(5.,17.,away));
        }
        #include <opaque_fragment>`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        normal=normalize(normal+(viewMatrix*vec4(vec3(tilt.x,0.,tilt.y)+steep,0.)).xyz*(.62-.47*smoothstep(36.,145.,away)));`);
  };
  material.customProgramCacheKey=()=>'moonbay-ground-'+phone;
  return atlas;
}

/** What age does to a surface, by what it is made of: how much its grain shows, how far it has weathered, how it shines. */
const KINDS:readonly (readonly [string,RegExp,{grain:number;age:number;streak:number;tight?:number}|undefined,{mirror:number;metal?:number;polish?:number}|undefined])[]=[
  ['plant',/leaf|leaves|bark|needle|flower|petal|bloom|foliage|frond|sprig|stem|vine|moss ?velvet|soil|mulch|rose|seed|blossom|coconut|glow|flame|lantern|water|fruit|produce|wares/i,undefined,undefined],
  ['metal',/brass|bronze|gold|gilded|copper line|iron|metal|hardware/i,{grain:.25,age:.30,streak:0,tight:2.2},{mirror:.42,metal:.62}],
  ['glass',/glass|glaze|collar/i,undefined,{mirror:.26,polish:.22}],
  ['dome',/copperdome/i,{grain:.35,age:.5,streak:.5},{mirror:.22}],
  ['roof',/roof|terracotta/i,{grain:.55,age:.75,streak:.35},undefined],
  ['wall',/stucco|plaster|cream/i,{grain:1.0,age:.40,streak:.38},undefined],
  ['stone',/stone|plinth|springline|footing|slate/i,{grain:1.0,age:.55,streak:.30},undefined],
  ['timber',/timber|oak|wood|door|cedar|teak|shutter|clapboard|redwood|gable/i,{grain:.55,age:.55,streak:.15,tight:1.6},undefined],
  ['harbour',/harbouratlas/i,{grain:.75,age:.50,streak:.45},undefined],
];
export function weather(root:T.Object3D, grain:T.Texture, mirror?:T.Texture) {
  root.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    for(const material of Array.isArray(node.material)?node.material:[node.material]){
      if(!(material instanceof T.MeshStandardMaterial)||material.userData.weathered)continue;
      const kind=KINDS.find(([,name])=>name.test(material.name));
      if(!kind)continue;
      material.userData.weathered=true;
      const [,,wear,shine]=kind;
      if(shine&&mirror){
        material.envMap=mirror;material.envMapIntensity=shine.mirror*(/iron/i.test(material.name)?.22:/bronze/i.test(material.name)?.45:1)*Math.min(1,.3+material.roughness*1.6);
        if(shine.metal&&!/iron/i.test(material.name))material.metalness=Math.max(material.metalness,shine.metal);
        if(shine.polish)material.roughness=Math.min(material.roughness,shine.polish);
        material.needsUpdate=true;
      }
      if(!wear)continue;
      const base=material.onBeforeCompile,key=material.customProgramCacheKey();
      material.onBeforeCompile=(shader,renderer)=>{
        base.call(material,shader,renderer);
        shader.uniforms.grainMap={value:grain};
        // Scale of the grain, age, streaks, depth of the grain: as numbers to set rather than text in the shader, so that
        // stone, wall, timber, roof and metal share one.
        shader.uniforms.agedBy={value:new T.Vector4(.5*(wear.tight??1),wear.age,wear.streak,wear.grain)};
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 agedAt; varying vec3 agedUp;')
          .replace('#include <begin_vertex>',`#include <begin_vertex>
            #ifdef USE_INSTANCING
              agedAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; agedUp=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal;
            #else
              agedAt=(modelMatrix*vec4(transformed,1.)).xyz; agedUp=mat3(modelMatrix)*objectNormal;
            #endif`);
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 agedAt; varying vec3 agedUp; uniform sampler2D grainMap; uniform vec4 agedBy;')
          .replace('#include <color_fragment>',`#include <color_fragment>
            // Cool reflected light on walls, bright warm eaves and sun-facing stone.
            float sunFace=dot(normalize(agedUp),normalize(vec3(-.63,.73,.295)));
            diffuseColor.rgb*=mix(vec3(.85,.94,1.12),vec3(1.05,1.01,.95),smoothstep(-.16,.24,sunFace));
            vec3 agedSide=abs(normalize(agedUp)); bool agedFlat=agedSide.y>.68, agedAcross=agedSide.x>agedSide.z;
            vec2 agedUv=agedFlat?agedAt.xz:agedAcross?agedAt.zy:agedAt.xy;
            vec3 aged=texture2D(grainMap,agedUv*agedBy.x).rgb;
            diffuseColor.rgb*=mix(1.,.70+.62*aged.b,agedBy.y*.6);
            if(agedBy.z>0.&&!agedFlat)diffuseColor.rgb*=mix(1.,.74+.50*texture2D(grainMap,vec2(agedUv.x*.42,agedUv.y*.045)).b,agedBy.z);`)
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor=clamp(roughnessFactor+(.5-aged.b)*.35*agedBy.y,.05,1.);`)
          .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
            vec2 agedLean=(aged.rg*2.-1.)*agedBy.w*.34*(1.-smoothstep(28.,98.,length(vViewPosition)));
            normal=normalize(normal+(viewMatrix*vec4(agedFlat?vec3(agedLean.x,0.,agedLean.y):agedAcross?vec3(0.,agedLean.y,agedLean.x):vec3(agedLean.x,agedLean.y,0.),0.)).xyz);`);
      };
      material.customProgramCacheKey=()=>key+'|aged';
      material.needsUpdate=true;
    }
  });
}
