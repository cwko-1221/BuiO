import{$a as e,$n as t,Ar as n,B as r,Bt as i,D as a,En as o,Er as s,Et as c,Fa as l,Ft as u,Ga as d,Gt as f,Ii as p,Ki as m,Kr as h,Kt as g,Ln as _,M as v,Mt as y,Nn as b,Oa as x,Qn as S,R as C,Rt as w,Ta as T,Tr as E,Ua as D,V as O,Vi as k,W as A,Wa as j,Wi as M,Xn as ee,Yt as te,Z as N,ba as ne,ca as P,dt as F,er as I,in as L,ir as R,j as z,k as B,ki as re,kn as ie,l as ae,la as oe,lr as V,n as se,na as ce,nn as le,qi as ue,qt as de,rn as fe,st as H,t as pe,ta as me,tn as he,un as ge,wr as _e,xa as ve,xn as ye,xt as be,yr as xe}from"./GLTFLoader-FUflprEU.js";import{i as Se,n as Ce,r as we}from"./three.module-DEUWZHhz.js";import{n as Te,t as Ee}from"./scenery-B5VFFca0.js";import{A as De,C as Oe,D as ke,E as Ae,G as je,H as Me,J as U,K as Ne,L as Pe,N as Fe,P as Ie,Q as Le,R as Re,S as ze,V as Be,X as Ve,Y as He,_ as Ue,c as We,d as Ge,f as Ke,g as qe,i as Je,l as Ye,n as Xe,o as W,p as Ze,q as Qe,s as $e,t as et,u as tt,v as nt,w as rt,x as it,y as G,z as at}from"./fade-BlLvIV_p.js";var ot=`/pet/assets/daisy-C07qa2Tc.glb`,st=`/pet/assets/gold-tree-DbHvKbzZ.glb`,ct=`/pet/assets/green-tree-BwKBj4In.glb`,lt=`/pet/assets/hydrangea-BhuAMRWU.glb`,ut=`/pet/assets/lavender-dUXdWmfm.glb`,dt=`/pet/assets/pine-CG1OVdZ9.glb`,ft=`/pet/assets/pink-tree-dGxCDN1A.glb`,pt=`/pet/assets/shrub-h0NAGWSi.glb`,mt=`/pet/assets/bench-qwLlGlci.glb`,ht=`/pet/assets/boathouse-BViP0YIJ.glb`,gt=`/pet/assets/cliff-rock-DgoAb7c0.glb`,_t=`/pet/assets/cottage-clay-annex-DBphv_TG.glb`,vt=`/pet/assets/cottage-clay-DkGBwgyh.glb`,yt=`/pet/assets/cottage-moss-Db7_F5_-.glb`,bt=`/pet/assets/cottage-teal-TRiAY1-l.glb`,xt=`/pet/assets/crescent-C8vIMH-t.glb`,St=`/pet/assets/dock-deck-Cd9McF8R.glb`,Ct=`/pet/assets/dock-post-s73LlaBD.glb`,K=`/pet/assets/dock-rope-CuAlAnS_.glb`,wt=`/pet/assets/east-bridge-CFsENN1b.glb`,Tt=`/pet/assets/east-post-B7YmLqLj.glb`,Et=`/pet/assets/east-rail-DrKYpqQG.glb`,Dt=`/pet/assets/flower-arch-JLFZX-l-.glb`,Ot=`/pet/assets/flower-bed-CU6wspNb.glb`,kt=`/pet/assets/flower-pot-_6b4aUk4.glb`,At=`/pet/assets/fountain-DWF_eSg2.glb`,jt=`/pet/assets/gazebo-BEN-QZkO.glb`,Mt=`/pet/assets/harbour-gate-DAIL3810.glb`,Nt=`/pet/assets/harbour-hall-CcPIQU2w.glb`,Pt=`/pet/assets/harbour-house-a-BlMYOduh.glb`,Ft=`/pet/assets/harbour-house-b-BLLSFe86.glb`,It=`/pet/assets/harbour-house-c-B0VMRh-5.glb`,Lt=`/pet/assets/lamp-B_ND20-g.glb`,Rt=`/pet/assets/lighthouse-D60hOmyt.glb`,zt=`/pet/assets/market-canopy-DkiQ306U.glb`,Bt=`/pet/assets/market-cart-QvG-1tfR.glb`,Vt=`/pet/assets/market-coral-CP0ljTYz.glb`,Ht=`/pet/assets/market-salmon-chylQOcK.glb`,Ut=`/pet/assets/market-sign-FSzfl-6T.glb`,Wt=`/pet/assets/market-stall-CSAdgjZ-.glb`,Gt=`/pet/assets/observatory-BuQ4N8a5.glb`,Kt=`/pet/assets/orrery-CYwb0qSb.glb`,qt=`/pet/assets/palm-sNZrh3RZ.glb`,Jt=`/pet/assets/parasol-5dzkCjHm.glb`,Yt=`/pet/assets/plaza-railing-HoUpEWsa.glb`,Xt=`/pet/assets/plaza-steps-DfJtDVCv.glb`,Zt=`/pet/assets/sailboat-BKQerLMF.glb`,Qt=`/pet/assets/ship-wheel-CorrsdiL.glb`,$t=`/pet/assets/shore-rock-C1_GBDcq.glb`,en=`/pet/assets/summit-rail-CyWqO_1g.glb`,tn=`/pet/assets/summit-steps-DIYyv3G1.glb`,nn=`/pet/assets/village-cart-D6pNTQhn.glb`,rn=`/pet/assets/village-fence-BwbRZSVs.glb`,an=`/pet/assets/waterfall-XILlx3NQ.glb`,on=`/pet/assets/west-bridge-CCX4ZO-W.glb`,sn=`/pet/assets/west-post-BsjKZIOt.glb`,cn=`/pet/assets/west-rail-CrggXmMk.glb`,ln=`/pet/assets/windmill-sails-jKoshUww.glb`,un=`/pet/assets/windmill-DK4i4dEV.glb`,dn=`/pet/assets/wish-lantern-B6Mao1po.glb`,q=class n extends I{constructor(r,i={}){super(r),this.isReflector=!0,this.type=`Reflector`,this.forceUpdate=!1,this.camera=new _e;let a=this,o=i.color===void 0?new A(8355711):new A(i.color),s=i.textureWidth||512,c=i.textureHeight||512,u=i.clipBias||0,f=i.shader||n.ReflectorShader,p=i.multisample===void 0?4:i.multisample,m=new E,h=new j,_=new j,v=new j,y=new t,b=new j(0,0,-1),x=new d,S=new j,C=new j,w=new d,T=new t,D=this.camera,O=new e(s,c,{samples:p,type:g}),k=new M({name:f.name===void 0?`unspecified`:f.name,uniforms:l.clone(f.uniforms),fragmentShader:f.fragmentShader,vertexShader:f.vertexShader});k.uniforms.tDiffuse.value=O.texture,k.uniforms.color.value=o,k.uniforms.textureMatrix.value=T,this.material=k,this.onBeforeRender=function(e,t,n){if(_.setFromMatrixPosition(a.matrixWorld),v.setFromMatrixPosition(n.matrixWorld),y.extractRotation(a.matrixWorld),h.set(0,0,1),h.applyMatrix4(y),S.subVectors(_,v),S.dot(h)>0&&this.forceUpdate===!1)return;S.reflect(h).negate(),S.add(_),y.extractRotation(n.matrixWorld),b.set(0,0,-1),b.applyMatrix4(y),b.add(v),C.subVectors(_,b),C.reflect(h).negate(),C.add(_),D.position.copy(S),D.up.set(0,1,0),D.up.applyMatrix4(y),D.up.reflect(h),D.lookAt(C),D.far=n.far,D.updateMatrixWorld(),D.projectionMatrix.copy(n.projectionMatrix),T.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),T.multiply(D.projectionMatrix),T.multiply(D.matrixWorldInverse),T.multiply(a.matrixWorld),m.setFromNormalAndCoplanarPoint(h,_),m.applyMatrix4(D.matrixWorldInverse),x.set(m.normal.x,m.normal.y,m.normal.z,m.constant);let r=D.projectionMatrix;w.x=(Math.sign(x.x)+r.elements[8])/r.elements[0],w.y=(Math.sign(x.y)+r.elements[9])/r.elements[5],w.z=-1,w.w=(1+r.elements[10])/r.elements[14],x.multiplyScalar(2/x.dot(w)),r.elements[2]=x.x,r.elements[6]=x.y,r.elements[10]=x.z+1-u,r.elements[14]=x.w,a.visible=!1;let i=e.getRenderTarget(),o=e.xr.enabled,s=e.shadowMap.autoUpdate;e.xr.enabled=!1,e.shadowMap.autoUpdate=!1,e.setRenderTarget(O),e.state.buffers.depth.setMask(!0),e.autoClear===!1&&e.clear(),e.render(t,D),e.xr.enabled=o,e.shadowMap.autoUpdate=s,e.setRenderTarget(i);let c=n.viewport;c!==void 0&&e.state.viewport(c),a.visible=!0,this.forceUpdate=!1},this.getRenderTarget=function(){return O},this.dispose=function(){O.dispose(),a.material.dispose()}}};q.ReflectorShader={name:`ReflectorShader`,uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:`
		uniform mat4 textureMatrix;
		varying vec4 vUv;

		#include <common>
		#include <logdepthbuf_pars_vertex>

		void main() {

			vUv = textureMatrix * vec4( position, 1.0 );

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

			#include <logdepthbuf_vertex>

		}`,fragmentShader:`
		uniform vec3 color;
		uniform sampler2D tDiffuse;
		varying vec4 vUv;

		#include <logdepthbuf_pars_fragment>

		float blendOverlay( float base, float blend ) {

			return( base < 0.5 ? ( 2.0 * base * blend ) : ( 1.0 - 2.0 * ( 1.0 - base ) * ( 1.0 - blend ) ) );

		}

		vec3 blendOverlay( vec3 base, vec3 blend ) {

			return vec3( blendOverlay( base.r, blend.r ), blendOverlay( base.g, blend.g ), blendOverlay( base.b, blend.b ) );

		}

		void main() {

			#include <logdepthbuf_fragment>

			vec4 base = texture2DProj( tDiffuse, vUv );
			gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`};function fn(e,t,n,r){let i=(e%n+n)%n,a=(t%n+n)%n,o=Math.sin(i*127.1+a*311.7+r*74.7)*43758.5453123;return o-Math.floor(o)}function pn(e,t,n,r){let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=fn(o,s,n,r),p=fn(o+1,s,n,r),m=fn(o,s+1,n,r),h=fn(o+1,s+1,n,r);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d}function mn(e=256){let t=new Float32Array(e*e);for(let n=0;n<e;n++){let r=n/e;for(let i=0;i<e;i++){let a=i/e,o=pn(a,r,5,1.1)*.48+pn(a,r,11,3.7)*.3+pn(a,r,21,7.3)*.15+pn(a,r,36,13.9)*.07;t[n*e+i]=o}}let n=new Uint8Array(e*e*4),r=new Uint8Array(e*e*4),i=4.4;for(let a=0;a<e;a++){let o=(a-1+e)%e,s=(a+1)%e,c=a/e;for(let l=0;l<e;l++){let u=(l-1+e)%e,d=(l+1)%e,f=l/e,p=t[a*e+l],m=(t[a*e+d]-t[a*e+u])*i,h=(t[s*e+l]-t[o*e+l])*i,g=1/Math.sqrt(m*m+h*h+1),_=(a*e+l)*4;n[_]=Math.round((-m*g*.5+.5)*255),n[_+1]=Math.round((-h*g*.5+.5)*255),n[_+2]=Math.round((g*.5+.5)*255),n[_+3]=Math.round(Math.min(1,Math.max(0,p))*255);let v=f+(pn(f,c,4,9.1)-.5)*.14,y=c+(pn(f,c,4,15.7)-.5)*.14,b=Math.sin((v*2+y*1)*Math.PI*2)*.5+.5,x=Math.sin((v*-1+y*2)*Math.PI*2)*.5+.5,S=(b*pn(f,c,5,5.2))**1.35,C=(x*pn(f,c,6,21.4))**1.35,w=pn(f,c,10,31.1)*.46+pn(f,c,22,47.3)*.34+pn(f,c,44,63.7)*.2;r[_]=Math.round(Math.min(1,S*1.5)*255),r[_+1]=Math.round(Math.min(1,C*1.5)*255),r[_+2]=Math.round(Math.min(1,w)*255),r[_+3]=255}}let a=t=>{let n=new F(t,e,e,h);return n.wrapS=p,n.wrapT=p,n.magFilter=b,n.minFilter=_,n.generateMipmaps=!0,n.needsUpdate=!0,n};return{normalMap:a(n),causticMap:a(r)}}function hn(e,t,n){let r=e.computeFrenetFrames(t,!1),i=[],a=[],o=[],s=[],c=new j,l=new j,d=new j;for(let s=0;s<=t;s++){let u=s/t;e.getPointAt(u,c);let f=r.normals[s],p=r.binormals[s],m=Math.sin(u*Math.PI),h=Math.max(0,(u-.54)/.46)**1.65*.062,g=.06-m*.007+h;for(let e=0;e<=n;e++){let t=e/n,r=t*Math.PI*2,s=Math.sin(r),m=-Math.cos(r);l.set(m*f.x+s*p.x,m*f.y+s*p.y,m*f.z+s*p.z).normalize(),d.copy(c).addScaledVector(l,g),i.push(d.x,d.y,d.z),a.push(l.x,l.y,l.z),o.push(u,t)}}let f=n+1;for(let e=0;e<t;e++)for(let t=0;t<n;t++){let n=e*f+t,r=(e+1)*f+t,i=(e+1)*f+t+1,a=e*f+t+1;s.push(n,r,a,r,i,a)}let p=new v;return p.setAttribute(`position`,new u(i,3)),p.setAttribute(`normal`,new u(a,3)),p.setAttribute(`uv`,new u(o,2)),p.setIndex(s),p}function gn(e,t,n,r){let i=.34,a=.4,o=[],s=[],c=[],l=[];for(let u=0;u<3;u++){let d=u/3*Math.PI+r*.43,f=Math.cos(d)*i,p=Math.sin(d)*i,m=u*4;o.push(e-f,t-.02,n-p,e+f,t-.02,n+p,e+f,t+a,n+p,e-f,t+a,n-p),s.push(0,0,1,0,1,1,0,1);let h=r*1.7+u*.83;c.push(h,h,h,h),l.push(m,m+1,m+2,m,m+2,m+3)}let d=new v;return d.setAttribute(`position`,new u(o,3)),d.setAttribute(`uv`,new u(s,2)),d.setAttribute(`aSeed`,new u(c,1)),d.setIndex(l),d}function _n(e,t,n,i,a,o){let s={value:0},c=a*.345,l=i*.242,u=i*.446,p=new f;p.position.set(e,t,n);let m=Le(),h=m!==`desktop`,g=m===`phone`,_=g?160:h?224:256,{normalMap:v,causticMap:y}=mn(256),b=new q(new O(u,48),{textureWidth:_,textureHeight:_,multisample:0,clipBias:.002,shader:{name:`Crescent Square fountain`,uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},tNormal:{value:v},tCaustic:{value:y},clock:{value:0},impact:{value:l},radius:{value:u},dye:{value:new d},bloom:{value:new d},front:{value:new d},paint:{value:new d}},vertexShader:`
        uniform mat4 textureMatrix;
        varying vec2 poolPoint;
        varying vec4 reflection;
        varying vec3 worldPoint;
        void main(){
          poolPoint=position.xy;
          reflection=textureMatrix*vec4(position,1.);
          worldPoint=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,fragmentShader:`
        uniform vec4 dye,bloom,front,paint;
        uniform sampler2D tDiffuse;
        uniform sampler2D tNormal;
        uniform sampler2D tCaustic;
        uniform float clock,impact,radius,nightPool,duskPool;
        varying vec2 poolPoint;
        varying vec4 reflection;
        varying vec3 worldPoint;
        void main(){
          vec2 p=poolPoint;
          float pr=length(p);
          vec2 radialDir=p/(pr+.001);

          // 3-layer physical liquid wave normals:
          // (1) medium basin swells + (2) ambient cross-chop + (3) crisp capillary micro-ripples.
          vec2 uvA=p*.17-radialDir*(clock*.026)+vec2(clock*.016,-clock*.013);
          vec2 rotP=vec2(p.x*.80-p.y*.60,p.x*.60+p.y*.80);
          vec2 uvB=rotP*.36+vec2(-clock*.025,clock*.028);
          vec2 uvC=p*.82+vec2(clock*.042,clock*.034);
          vec4 sA=texture2D(tNormal,uvA);
          vec4 sB=texture2D(tNormal,uvB);
          vec4 sC=texture2D(tNormal,uvC);
          vec2 nA=(sA.xy*2.-1.);
          vec2 nB=(sB.xy*2.-1.);
          vec2 nC=(sC.xy*2.-1.);
          vec2 slope=nA*.22+nB*.20+nC*.14;

          // Organically warped 8-jet interfering wave heightfield (softly broken up by turbulence — ZERO compass bullseyes!).
          float foamN1=texture2D(tCaustic,p*.68-radialDir*(clock*.12)).b;
          float foamN2=texture2D(tCaustic,rotP*1.45+vec2(clock*.08,-clock*.10)).b;
          float crispBubble=foamN1*.54+foamN2*.60;
          float ringTurb=(sA.a-.5)*.44+(sB.a-.5)*.24;
          float ringMod=.56+.74*sB.a;
          float foam=0.;
          float waveDiv=0.;
          const vec2 J0=vec2(1.,0.),J1=vec2(.70710678,.70710678),J2=vec2(0.,1.),J3=vec2(-.70710678,.70710678);
          for(int i=0;i<8;i++){
            vec2 dir=i==0?J0:i==1?J1:i==2?J2:i==3?J3:i==4?-J0:i==5?-J1:i==6?-J2:-J3;
            vec2 offset=p-impact*dir;
            float d2=dot(offset,offset);
            if(d2<8.0){
              float d=sqrt(d2);
              float dWarp=d+ringTurb*smoothstep(.10,1.05,d);
              float atten=1./(1.+d*d*1.12)*smoothstep(2.75,.22,d)*smoothstep(.02,.10,d)*ringMod;
              float w1=cos(dWarp*11.4-clock*7.4);
              float w2=cos(dWarp*19.5-clock*10.8)*.36;
              float rip=(w1+w2)*atten;
              slope+=(offset/(d+.06))*rip*.095;
              waveDiv+=(-sin(dWarp*11.4-clock*7.4))*atten;
              if(d<.52){
                // Crisp, compact lacy bubble boil strictly at plunge core (<0.46m), zero outer halo rings.
                float core=smoothstep(.25,.03,d)*smoothstep(.18,.54,crispBubble);
                float lace=smoothstep(.46,.12,d)*smoothstep(.50,.80,crispBubble);
                foam+=core*1.18+lace*.78;
              }
            }
          }

          // Paint just poured: rings run out from where it went in, and its colour unfurls through the water in curls.
          vec4 tint=dye;float curl=0.;
          if(front.z>0.){
            vec2 from=p-front.xy;float far=length(from),age=front.w;
            float ring=cos(far*9.-age*10.)*exp(-far*.42)*smoothstep(age*3.1+.2,age*3.1-1.6,far)*exp(-age*.75);
            slope+=from/(far+.08)*ring*.52;waveDiv+=ring*1.1;
            vec2 drift=p*.23+vec2(age*.05,-age*.04);
            vec2 fold=texture2D(tNormal,drift).xy*2.-1.;
            vec2 finer=texture2D(tNormal,p*.61+fold*.22-from/(far+.4)*age*.10).xy*2.-1.;
            float warped=far+fold.x*1.9*smoothstep(.2,2.4,far)+finer.y*.95*smoothstep(.1,1.2,far);
            float m=1.-smoothstep(front.z*.62,front.z,warped);
            curl=m*(1.-m)*4.;
            tint=mix(dye,bloom,m);
            // At its heart the paint is still itself, before it has mixed.
            float heart=(1.-smoothstep(.0,1.,(far+fold.y*.7+finer.x*.45)/(.5+front.z*.34)))*paint.a;
            tint=mix(tint,vec4(paint.rgb,.97),clamp(heart*1.35,0.,1.));
          }
          vec3 eye=normalize(cameraPosition-worldPoint);
          vec3 normal=normalize(vec3(slope.x,1.,-slope.y));
          // High-frequency capillary micro-normal solely for discrete pinprick sunlit diamond sparkles.
          vec3 microNormal=normalize(vec3(slope.x+nC.x*.28+nB.x*.10,1.,-(slope.y+nC.y*.28+nB.y*.10)));
          vec3 sun=normalize(vec3(-.45,.78,.43));
          vec3 skyKey=normalize(vec3(.24,.64,-.73));

          // True physical Schlick Fresnel (F0 = 0.02, power ~4.8): crystal-clear looking down, silky mirror at grazing angles.
          float ndv=clamp(dot(eye,normal),0.,1.);
          float fresnel=.02+.98*pow(1.-ndv,4.8);
          float reflWeight=clamp(.03+.84*pow(1.-ndv,4.2),.03,.85);

          // Silky organic live reflection warp (0.088) so moon, plinth, trees & banners shimmer naturally.
          ${h?`vec3 mirror=mix(vec3(.11,.26,.29),vec3(.56,.75,.83),.5+slope.x*.18);`:`
          vec2 reflUv=reflection.xy/reflection.w+slope*.088;
          vec3 mirror=texture2D(tDiffuse,clamp(reflUv,.002,.998)).rgb;`}

          // True Beer-Lambert optical depth & wet-stone AO (TRUE LINEAR RGB for ACES + sRGB output).
          float outerShallow=1.-smoothstep(radius*.60,radius,pr);
          float innerTrough=smoothstep(radius*.25,radius*.46,pr);
          float depth=clamp(outerShallow*innerTrough,0.,1.);
          float plinthAO=smoothstep(radius*.21,radius*.40,pr);
          float rimAO=1.-smoothstep(radius*.90,radius*.998,pr)*.36;
          float sunSide=clamp(.5+.5*dot(radialDir,normalize(vec2(-.45,.43))),0.,1.);

          // Silky continuous Mediterranean resort water (zero blotchy patches!):
          // pure Beer-Lambert depth absorption + smooth sunlight scatter + delicate wave-crest highlight.
          vec3 shallowLinear=vec3(.018,.39,.46);
          vec3 midLinear=vec3(.0045,.195,.32);
          vec3 deepLinear=vec3(.0018,.068,.165);
          vec3 waterBody=mix(shallowLinear,midLinear,smoothstep(0.,.54,depth));
          waterBody=mix(waterBody,deepLinear,smoothstep(.34,1.,depth)*(.46+.34*(1.-sunSide)));
          // Darken wet-stone shadow troughs around central plinth & rim cleanly without blotches.
          waterBody*=(.54+.46*plinthAO)*rimAO;

          // Subtle physical wave-facet light transmission (follows true wave normals continuously — zero spotted/patchy islands!).
          float sunFacet=clamp(dot(normal,sun),0.,1.);
          float crestGlow=clamp(waveDiv*.22,0.,1.)*plinthAO*(1.-fresnel*.85);
          waterBody*=mix(.92,1.08,sunFacet);
          waterBody+=vec3(.025,.16,.18)*crestGlow*.36;

          // Razor-sharp discrete sunlit diamond sparkles on capillary micro-facets (ZERO broad white chrome glare!).
          vec3 halfSun=normalize(eye+sun);
          vec3 halfSky=normalize(eye+skyKey);
          float ndhSunMicro=max(0.,dot(microNormal,halfSun));
          float ndhSkyMicro=max(0.,dot(microNormal,halfSky));
          float ndhSun=max(0.,dot(normal,halfSun));
          float sparkle=pow(ndhSunMicro,820.)*4.4+pow(ndhSkyMicro,1050.)*2.4;
          float glisten=pow(ndhSun,150.)*.10;

          // Crisp thin wet meniscus shimmer right where water meets the stone rim.
          float rimLine=smoothstep(radius*.976,radius*.998,pr)*(.15+.20*foamN1);

          // Blend crystal Mediterranean water with live distorted reflection + tight sunlit diamond sparkles.
          waterBody=mix(waterBody,tint.rgb*(.30+.75*dot(waterBody,vec3(.6,1.2,1.2))+.10*crestGlow)*(1.+.22*curl),tint.a);
          vec3 col=mix(waterBody,mirror*mix(vec3(.92,.97,1.),tint.rgb*1.1+.12,tint.a*.65),reflWeight*(1.-.35*tint.a));
          col+=vec3(1.,.97,.88)*sparkle+vec3(.82,.96,1.)*glisten;

          float foamAmt=clamp(foam+rimLine,0.,1.);
          vec3 foamCol=mix(vec3(.95,.99,1.),tint.rgb*.7+.32,tint.a*.8);
          col=mix(col,foamCol,clamp(foamAmt*.90,0.,.94));

          // True optical clarity: crystal-clear looking steeply into sunlit sandstone floor, rich teal depth, mirror at grazing angles.
          float depthAlpha=mix(.38,.73,depth);
          float alpha=clamp(mix(mix(depthAlpha,.94,tint.a),.95,reflWeight)+foamAmt*.52+min(.35,sparkle*.22),.36,.97);
          float shimmer=sin(p.y*19.+clock*2.+sin(p.x*7.+clock));
          float trail=1.-smoothstep(.08,2.35,abs(p.x+shimmer*.31));
          if(duskPool>.005){
            vec3 sunsetWater=mix(vec3(.78,.42,.48),vec3(1.42,.78,.36),reflWeight*.75+.25*smoothstep(.0,.85,shimmer));
            col=mix(col,col*vec3(.88,.66,.70)+sunsetWater*.48+vec3(1.4,.72,.28)*trail*.35,duskPool*(1.-tint.a*.7));
          }
          col=mix(col,col*vec3(.21,.35,.56)+vec3(1.,.51,.13)*trail*(.3+.5*smoothstep(.18,.97,shimmer)),nightPool*(1.-tint.a));
          gl_FragColor=vec4(col,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}});b.rotation.x=-Math.PI/2,b.position.y=c,b.renderOrder=1,o?.reflectLayer!==void 0&&b.camera.layers.set(o.reflectLayer);let x=b.material;x.transparent=!0,x.depthWrite=!1;let S={value:new d};x.uniforms.nightPool=W.dark,x.uniforms.duskPool=W.dusk,x.uniforms.clock=s;let C={base:{value:new d},bloom:{value:new d},front:{value:new d},paint:{value:new d}};x.uniforms.dye=C.base,x.uniforms.bloom=C.bloom,x.uniforms.front=C.front,x.uniforms.paint=C.paint;let w=b.onBeforeRender.bind(b);b.onBeforeRender=()=>{};let T,E=-1/0,D=new j(1/0,0,0),k=new j,A=new j,ee=g?1600:2500,te=g?110:h?90:80,N=g?350:h?260:240,ne=(t,r,i,a=!1)=>{if(h&&!a)return;if(a)i.getWorldDirection(A),E=performance.now();else{let t=e-i.position.x,r=n-i.position.z,a=t*t+r*r;if(a>ee&&T!==void 0||(i.getWorldDirection(A),a>64&&t*A.x+r*A.z<Math.sqrt(a)*.05&&T!==void 0))return;let o=performance.now(),s=i!==T||i.position.distanceToSquared(D)>(h?.006:.0025)||A.distanceToSquared(k)>(h?8e-4:6e-4)?te:N;if(i===T&&o-E<s)return;E=o}T=i,D.copy(i.position),k.copy(A);let s=t.getRenderTarget(),c=t.autoClear,l=t.shadowMap.needsUpdate;t.autoClear=!0,t.shadowMap.needsUpdate=!1,o?.onReflect?.(!0);try{w(t,r,i,b.geometry,x,null)}finally{o?.onReflect?.(!1)}t.shadowMap.needsUpdate=l,t.autoClear=c,t.setRenderTarget(s)};p.add(b);let P=(r,i)=>{let a=r.getRenderTarget(),s=r.shadowMap.autoUpdate,c=b.visible,l=r.autoClear,u=new _e(155,1,.2,450);o?.reflectLayer!==void 0&&u.layers.set(o.reflectLayer),b.visible=!1,r.shadowMap.autoUpdate=!1,r.autoClear=!0,r.setRenderTarget(b.getRenderTarget()),o?.onReflect?.(!0);try{for(let a of[n-20,n+20])u.position.set(e,t+12,n),u.lookAt(e,t+6,a),u.updateMatrixWorld(),r.render(i,u)}finally{o?.onReflect?.(!1)}b.visible=c,r.shadowMap.autoUpdate=s,r.autoClear=l,r.setRenderTarget(a)},F=new M({uniforms:{clock:s,dye:S,tNormal:{value:v},tCaustic:{value:y}},transparent:!0,depthWrite:!1,side:2,vertexShader:`
      uniform float clock;
      varying vec2 flow;
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main(){
        flow=uv;
        float wobble=sin(uv.x*19.-clock*16.+uv.y*12.566)*.0075*(.25+.75*uv.x);
        vec3 displaced=position+normal*wobble;
        vec4 worldPos=modelMatrix*vec4(displaced,1.);
        vWorld=worldPos.xyz;
        vNormal=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*worldPos;
      }`,fragmentShader:`
      uniform vec4 dye;
      uniform float clock;
      uniform sampler2D tNormal;
      uniform sampler2D tCaustic;
      varying vec2 flow;
      varying vec3 vNormal;
      varying vec3 vWorld;
      void main(){
        vec3 baseN=normalize(gl_FrontFacing?vNormal:-vNormal);
        vec3 V=normalize(cameraPosition-vWorld);
        vec3 L=normalize(vec3(-.45,.78,.43));

        // Scroll seamless fBm normal + aerated bubble noise rapidly along gravity-accelerated arc.
        float t=flow.x;
        float accel=t*(1.+.38*t);
        vec2 uv1=vec2(flow.y*1.4,accel*2.2-clock*2.3);
        vec2 uv2=vec2(flow.y*2.4+.37,accel*3.6-clock*3.4);
        vec4 nSample=texture2D(tNormal,uv1);
        float bubble1=texture2D(tCaustic,uv1).b;
        float bubble2=texture2D(tCaustic,uv2).b;

        // Perturb surface normal organically for real liquid glass shimmer.
        vec2 pert=(nSample.xy*2.-1.)*.38;
        vec3 N=normalize(baseN+vec3(pert.x,pert.y*.5,-pert.x*.5));

        float ndv=clamp(abs(dot(N,V)),0.,1.);
        float fresnel=pow(1.-ndv,2.3);

        // Crisp aerated filaments increasing smoothly toward plunge (clear glass mid-arc, frothy plunge).
        float filaments=smoothstep(.52,.84,bubble1*.58+bubble2*.58);
        float aeration=smoothstep(.48,1.,t);
        float foam=clamp(filaments*.65+aeration*(.22+.52*bubble2),0.,1.);

        vec3 H=normalize(V+L);
        float spec=pow(max(0.,dot(N,H)),130.)*2.6;
        float skyTint=.5+.5*N.y;

        // True linear crystal aqua-glass stream core + sparkling sunlit specular streaks.
        vec3 glassAqua=mix(vec3(.025,.24,.34),vec3(.24,.60,.72),skyTint*.75);
        glassAqua=mix(glassAqua,dye.rgb*(.55+.5*skyTint),dye.a);
        vec3 whiteSpray=mix(vec3(.92,.97,1.),dye.rgb*1.05+.14,dye.a);
        vec3 col=mix(glassAqua,whiteSpray,clamp(fresnel*.58+foam*.72,0.,1.));
        col+=vec3(1.,.98,.90)*spec;

        float ends=smoothstep(0.,.04,t)*(1.-smoothstep(.94,1.,t)*.30);
        float alpha=clamp((.18+fresnel*.48+foam*.48+min(.45,spec*.35))*ends,.12,.92);
        gl_FragColor=vec4(col,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),L=new M({uniforms:{clock:s,dye:S,tCaustic:{value:y}},transparent:!0,depthWrite:!1,side:2,vertexShader:`
      attribute float aSeed;
      varying vec2 vUv;
      varying float vSeed;
      void main(){
        vUv=uv;
        vSeed=aSeed;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,fragmentShader:`
      uniform vec4 dye;
      uniform float clock;
      uniform sampler2D tCaustic;
      varying vec2 vUv;
      varying float vSeed;
      void main(){
        vec2 c=vUv-vec2(.5,.16);
        float horiz=1.-smoothstep(.06,.44,abs(c.x));
        float vert=smoothstep(0.,.18,vUv.y)*(1.-smoothstep(.32,1.,vUv.y));
        float radial=1.-smoothstep(.12,.54,length(vec2(c.x*1.25,c.y*.90)));
        float mask=horiz*vert*radial;
        if(mask<.01)discard;
        float n1=texture2D(tCaustic,vec2(vUv.x*2.2+vSeed,vUv.y*2.0-clock*2.4)).b;
        float n2=texture2D(tCaustic,vec2(vUv.x*4.6-vSeed*.7,vUv.y*4.0-clock*3.8)).b;
        float spray=smoothstep(.40,.78,n1*.54+n2*.66)*mask;
        vec3 col=mix(mix(vec3(.65,.92,.98),vec3(1.,1.,1.),smoothstep(.35,.74,n2)),dye.rgb*.95+.22,dye.a*.9);
        float alpha=clamp(spray*1.05,0.,.86);
        if(alpha<.02)discard;
        gl_FragColor=vec4(col,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),R=[],z=[];for(let e=0;e<8;e++){let t=e*Math.PI/4,n=Math.cos(t),o=Math.sin(t),s=[[i*.131,a*.895],[i*.176,a*.945],[i*.218,a*.72],[l,c-.015]],u=new r(s.map(([e,t])=>new j(n*e,t,o*e)));R.push(hn(u,24,12)),z.push(gn(n*l,c+.004,o*l,e))}let B=se(R,!1);if(R.forEach(e=>e.dispose()),B){let e=new I(B,F);e.renderOrder=2,o?.reflectLayer!==void 0&&e.layers.enable(o.reflectLayer),p.add(e)}let re=se(z,!1);if(z.forEach(e=>e.dispose()),re){let e=new I(re,L);e.renderOrder=3,o?.reflectLayer!==void 0&&e.layers.enable(o.reflectLayer),p.add(e)}return{group:p,clock:s,dye:S,warm:P,update:ne,pool:{...C,x:e,y:t+c,z:n,radius:u},release:()=>{b.getRenderTarget().dispose(),v.dispose(),y.dispose()}}}function vn(e){let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return(t>>>0)/4294967295}function yn(e){let t=e;for(;t>Math.PI;)t-=Math.PI*2;for(;t<-Math.PI;)t+=Math.PI*2;return t}function bn(e,t,n){return e+yn(t-e)*n}function xn(e,t,n,r,i){for(let a=0;a<i.length;a++){let o=i[a];if(n>o.y+o.h*.5+.15||n+1.2<o.y-o.h*.5)continue;let s=e-o.x,c=t-o.z,l=Math.max(o.w,o.d)*.5+r;if(!(s*s+c*c>l*l*1.45)){if(o.shape===`round`){let e=o.w*.5+r,t=o.d*.5+r,n=Math.cos(o.yaw),i=Math.sin(o.yaw),a=s*n-c*i,l=s*i+c*n;if(a*a/(e*e)+l*l/(t*t)<1)return!0}else{let e=Math.cos(o.yaw),t=Math.sin(o.yaw),n=s*e-c*t,i=s*t+c*e;if(Math.abs(n)<o.w*.5+r&&Math.abs(i)<o.d*.5+r)return!0}}}return!1}function Sn(e,t,n){return n?Pe(e,t):at(e,t)}function Cn(e,t,n,r,i,a=.24){if(Math.hypot(e-n.homeX,t-n.homeZ)>n.wanderRadius+.1)return!1;let o=Sn(e,t,n.deckOnly);if(o<.48)return!1;if(n.deckOnly){let n=Be(e,t,!0);if(!n.trail.deck||n.trail.surface!==`wood`||n.distance>n.trail.width*.5-.55)return!1}else{if(Re(e,t)<1.15)return!1;let n=.7;if(Math.abs(at(e+n,t)-o)>.42||Math.abs(at(e-n,t)-o)>.42||Math.abs(at(e,t+n)-o)>.42||Math.abs(at(e,t-n)-o)>.42)return!1}if(Math.abs(o-n.y)>.95||xn(e,t,o,n.radius+a,r))return!1;for(let r=0;r<i.length;r++){let a=i[r];if(a===n)continue;let o=n.radius+a.radius+.55;if(Math.hypot(e-a.x,t-a.z)<o)return!1}return!0}function wn(e,t,n,r,i,a,o){let s=Math.hypot(n-e,r-t),c=Math.max(2,Math.ceil(s/.65)),l=Sn(e,t,i.deckOnly);for(let s=1;s<=c;s++){let u=s/c,d=e+(n-e)*u,f=t+(r-t)*u;if(!Cn(d,f,i,a,o,.22))return!1;let p=Sn(d,f,i.deckOnly);if(Math.abs(p-l)>.34)return!1;l=p}return!0}function Tn(e){let t=document.createElement(`canvas`);t.width=128,t.height=128;let n=t.getContext(`2d`);if(n){let t=e===`available`?{top:`#ffe47a`,bot:`#f2a929`,rim:`#8a500c`,glyph:`!`,text:`#4a2500`}:e===`target`?{top:`#7ef0d6`,bot:`#2aa897`,rim:`#11544b`,glyph:`?`,text:`#ffffff`}:{top:`#ffd280`,bot:`#eb7a34`,rim:`#7c340b`,glyph:`★`,text:`#fffdf2`};n.clearRect(0,0,128,128),n.beginPath(),n.arc(64,60,50,0,Math.PI*2),n.fillStyle=`rgba(255, 252, 232, 0.35)`,n.fill(),n.beginPath(),n.moveTo(50,96),n.lineTo(78,96),n.lineTo(64,118),n.closePath(),n.fillStyle=t.rim,n.fill();let r=n.createLinearGradient(0,16,0,102);r.addColorStop(0,t.top),r.addColorStop(1,t.bot),n.beginPath(),n.arc(64,58,42,0,Math.PI*2),n.fillStyle=r,n.fill(),n.lineWidth=6,n.strokeStyle=`#fffaf0`,n.stroke(),n.beginPath(),n.arc(64,58,45,0,Math.PI*2),n.lineWidth=3,n.strokeStyle=t.rim,n.stroke(),n.fillStyle=t.text,n.font=e===`turnin`?`900 50px system-ui, sans-serif`:`900 56px system-ui, sans-serif`,n.textAlign=`center`,n.textBaseline=`middle`,n.fillText(t.glyph,64,e===`turnin`?60:61)}let r=new C(t);return r.colorSpace=k,new oe({map:r,transparent:!0,depthWrite:!1})}function En(e,t){let n=()=>t.filter(e=>!e.walkable&&!e.dynamic),r=n(),i=(e,t,n,i)=>r.filter(r=>{let a=n+i+Math.max(r.w,r.d)*.5+1.5,o=r.x-e,s=r.z-t;return o*o+s*s<=a*a}),a=[],o=new Map;function s(e){let{id:t,placement:n,object:r,size:o,animations:s,walkGroundSpeed:c}=e;if(!n.source.startsWith(`npc_done/`)||!n.wander)return;let l=new f;for(l.name=`npc-rig-${t}`;r.children.length>0;)l.add(r.children[0]);r.add(l);let u=Ee(),d=r.scale.x>.001?1/r.scale.x:1,p=Math.max(.28,Math.max(o.x,o.z)*.44);u.position.set(0,.015*d,0),u.scale.setScalar(p*.85*d),r.add(u);let m=vn(t),h,g,_;if(s&&s.length>0){h=new ae(l);let e=e=>s.find(t=>e.test(t.name)),t=e(/idle|stand|breath/i)??s[0],n=e(/walk|run|move|stroll/i);t&&(g=h.clipAction(t),g.time=m*t.duration,g.play()),n&&n!==t&&(_=h.clipAction(n))}let v=n.wander.pause??[2.2,4.8];a.push({id:t,object:r,rig:l,shadow:u,homeX:n.x,homeZ:n.z,x:r.position.x,y:r.position.y,z:r.position.z,yaw:n.yaw,targetYaw:n.yaw,radius:p,wanderRadius:n.wander.radius,speed:(n.wander.speed??.68)*1.35,pauseRange:v,deckOnly:n.ground===`deck`,state:`idle`,timer:.9+m*2.6,targetX:r.position.x,targetZ:r.position.z,walkPhase:m*Math.PI*2,idlePhase:m*Math.PI*2,curiousYaw:0,greeted:!1,mixer:h,idleAction:g,walkAction:_,activeClip:`idle`,walkBaseSpeed:c??.34,mixerAcc:0,aiAcc:0,localObstacles:i(n.x,n.z,n.wander.radius,p),markerBaseY:(o.y+.44)*d})}e.forEach(s);function c(e,t){let n=e.deckOnly?16:10,r=e.deckOnly?.85:1.15;for(let i=0;i<n;i++){let n=Math.random()*Math.PI*2,i=(.28+Math.random()*.72)*e.wanderRadius,o=e.homeX+Math.sin(n)*i,s=e.homeZ+Math.cos(n)*i;if(!(Math.hypot(o-e.x,s-e.z)<r)&&!(Math.hypot(o-t.x,s-t.z)<e.radius+1.35)&&wn(e.x,e.z,o,s,e,e.localObstacles,a))return e.targetX=o,e.targetZ=s,e.state=`walk`,e.timer=7.5,!0}return!1}function l(e,t,n){if(!e.walkAction||!e.idleAction)return;let r=t?`walk`:`idle`;if(r===`walk`){let t=Math.max(.7,Math.min(2.35,n/Math.max(.18,e.walkBaseSpeed)));e.walkAction.setEffectiveTimeScale(t)}if(r===e.activeClip)return;e.activeClip=r;let i=t?e.walkAction:e.idleAction,a=t?e.idleAction:e.walkAction;i.enabled=!0,i.reset().setEffectiveWeight(1).play(),a.crossFadeTo(i,.24,!1)}let u=null;return{agents:a,addResidents(e){e.forEach(s)},refreshStaticObstacles(){r=n();for(let e of a)e.localObstacles=i(e.homeX,e.homeZ,e.wanderRadius,e.radius)},findNearest(e,t,n){let r=null;for(let i=0;i<a.length;i++){let o=a[i],s=Math.hypot(o.x-e,o.z-t);s<=n&&(!r||s<r.distance)&&(r={id:o.id,x:o.x,y:o.y,z:o.z,distance:s})}return r},setTalking(e){u=e},setQuestMarkers(e){for(let t of a){let n=e.get(t.id);if(!n){t.marker&&(t.marker.visible=!1);continue}let r=o.get(n);r||(r=Tn(n),o.set(n,r));let i=t.object.scale.x>.001?1/t.object.scale.x:1;t.marker?(t.marker.material=r,t.marker.visible=!0):(t.marker=new P(r),t.marker.name=`npc-quest-marker-${t.id}`,t.marker.scale.setScalar(.56*i),t.marker.position.set(0,t.markerBaseY,0),t.marker.renderOrder=6,t.object.add(t.marker))}},update(e,t,n,r=!1){if(e<=0||a.length===0)return;let i=!1;for(let o=0;o<a.length;o++){let s=a[o];if(s.idlePhase+=e*1.9,r){s.mixer?.update(e);continue}let d=t.x-s.x,f=t.z-s.z,p=d*d+f*f,m=u===s.id;if(!m&&p>3025&&(s.aiAcc+=e,s.aiAcc<.2)){s.mixer&&(s.mixerAcc+=e,s.mixerAcc>=.1&&(s.mixer.update(s.mixerAcc),s.mixerAcc=0));continue}let h=s.aiAcc>0?s.aiAcc:e;s.aiAcc=0;let g=m||p<2.35*2.35,_=!1,v=0;if(g){let e=Math.sqrt(p);if(!m&&e<s.radius+.83){let t=Math.min(h*s.speed,s.radius+.83-e),n=e>.01?Math.atan2(-d,-f):s.yaw;for(let e of[0,.76,-.76,1.46,-1.46]){let r=s.x+Math.sin(n+e)*t,i=s.z+Math.cos(n+e)*t;if(Cn(r,i,s,s.localObstacles,a,.12)){s.x=r,s.z=i,s.y=Sn(r,i,s.deckOnly),_=t>.001,v=_?s.speed:0;break}}}s.state=`idle`,s.timer=Math.max(s.timer,1.4),s.targetYaw=Math.atan2(d,f),s.greeted=!0}else if(s.state===`idle`){if(s.greeted&&(s.greeted=!1,s.timer=.7+Math.random()*1.1),s.timer-=h,s.timer<=0){if(i)s.timer=.05;else if(i=!0,!c(s,t)){let[e,t]=s.pauseRange;s.timer=e+Math.random()*(t-e),s.curiousYaw=(Math.random()-.5)*.55}}else s.targetYaw=s.yaw+Math.sin(s.idlePhase*.35)*.002+s.curiousYaw*.015}else{let e=s.targetX-s.x,n=s.targetZ-s.z,r=Math.hypot(e,n);if(s.timer-=h,r<.24||s.timer<=0){s.state=`idle`;let[e,t]=s.pauseRange;s.timer=e+Math.random()*(t-e),s.curiousYaw=(Math.random()-.5)*.45}else{let i=Math.atan2(e,n);s.targetYaw=i;let o=Math.abs(yn(i-s.yaw)),c=o>.75?0:o>.35?.5:1,l=Math.min(r,s.speed*c*h),u=s.x+e/r*l,d=s.z+n/r*l,f=Math.hypot(u-t.x,d-t.z)>s.radius+.72;if(c===0)_=!1,v=0;else if(f&&Cn(u,d,s,s.localObstacles,a,.16)){s.x=u,s.z=d;let e=Sn(u,d,s.deckOnly);s.y+=(e-s.y)*(1-Math.exp(-h*14)),_=l>.001,v=h>0?l/h:s.speed}else s.state=`idle`,s.timer=.8+Math.random()*1.4}}if(s.yaw=bn(s.yaw,s.targetYaw,1-Math.exp(-h*(_?6.5:5.5))),s.object.position.set(s.x,s.y,s.z),s.object.rotation.set(0,s.yaw,0),n?.(s.id,s.x,s.y,s.z),s.mixer)l(s,_,v),p>2304?(s.mixerAcc+=h,s.mixerAcc>=.08&&(s.mixer.update(s.mixerAcc),s.mixerAcc=0)):(s.mixer.update(h+s.mixerAcc),s.mixerAcc=0);else{let t=s.object.scale.x>.001?1/s.object.scale.x:1;if(_){s.walkPhase+=e*(s.speed*7.8);let n=Math.abs(Math.sin(s.walkPhase)),r=Math.sin(s.walkPhase),i=(n-.35)*.055;s.rig.position.y=n*.082*t,s.rig.rotation.z=r*.088,s.rig.rotation.x=.045+Math.cos(s.walkPhase*2)*.018,s.rig.scale.set(1-i*.45,1+i,1-i*.45);let a=s.radius*.85*(1-n*.16)*t;s.shadow.scale.setScalar(a)}else{let n=1-Math.exp(-e*10),r=Math.sin(s.idlePhase)*.016,i=s.greeted?Math.max(0,Math.sin(s.idlePhase*2.4))*.018:0;s.rig.position.y+=(i*t-s.rig.position.y)*n,s.rig.rotation.z+=(0-s.rig.rotation.z)*n,s.rig.rotation.x+=(0-s.rig.rotation.x)*n,s.rig.scale.set(1-r*.4,1+r,1-r*.4),s.shadow.scale.setScalar(s.radius*.85*t)}}if(s.marker&&s.marker.visible){let e=s.object.scale.x>.001?1/s.object.scale.x:1;s.marker.position.y=s.markerBaseY+Math.sin(s.idlePhase*1.9)*.075*e}}},release(){for(let e of a)e.mixer?.stopAllAction(),e.shadow.geometry.dispose(),e.shadow.material.dispose();for(let e of o.values())e.map?.dispose(),e.dispose();o.clear()}}}function Dn(e,t,n,r){let i=(e%n+n)%n,a=(t%n+n)%n,o=Math.sin(i*127.1+a*311.7+r*74.7)*43758.5453123;return o-Math.floor(o)}function On(e,t,n,r){let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=Dn(o,s,n,r),p=Dn(o+1,s,n,r),m=Dn(o,s+1,n,r),h=Dn(o+1,s+1,n,r);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d}function kn(e,t,n,r){let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let l=o+t,u=s+e,d=l+.15+.7*Dn(l,u,n,r),f=u+.15+.7*Dn(l,u,n,r+19.3),p=i-d,m=a-f,h=p*p+m*m;h<c&&(c=h)}return Math.max(0,1-Math.sqrt(c)*1.12)}function An(e=256){let t=new Uint8Array(e*e*4);for(let n=0;n<e;n++){let r=n/e;for(let i=0;i<e;i++){let a=i/e,o=On(a,r,3,1.3)*.54+On(a,r,6,5.7)*.3+On(a,r,12,11.9)*.16,s=kn(a,r,4,21.1)*.65+kn(a,r,8,37.7)*.35,c=o*.56+s*.44,l=kn(a,r,7,51.3)*.58+kn(a,r,14,67.9)*.42,u=kn(a,r,16,83.1)*.55+On(a,r,32,97.5)*.45,d=a+(On(a,r,3,109.1)-.5)*.18,f=r+(On(a,r,3,127.7)-.5)*.08,p=On(d,f*2.4,5,139.3)*.62+On(d*1.5,f*3.8,12,151.9)*.38,m=(n*e+i)*4;t[m]=Math.round(Math.min(1,Math.max(0,c))*255),t[m+1]=Math.round(Math.min(1,Math.max(0,l))*255),t[m+2]=Math.round(Math.min(1,Math.max(0,u))*255),t[m+3]=Math.round(Math.min(1,Math.max(0,p))*255)}}let n=new F(t,e,e,h);return n.wrapS=n.wrapT=p,n.magFilter=b,n.minFilter=_,n.generateMipmaps=!0,n.needsUpdate=!0,n}function jn(){let e={value:0},t={value:0},n=Le()!==`desktop`,r=n?3:5,i=An(256),a=new M({uniforms:{clock:e,uReflect:t,dusk:W.dusk,rain:W.rain,dark:W.dark,tNoise:{value:i}},side:1,depthWrite:!1,fog:!1,vertexShader:`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        // At the very back, so that the clouds are only worked out where nothing stands in front.
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
      }`,fragmentShader:`
      uniform float clock;
      uniform float uReflect;
      uniform float dark,dusk,rain;
      uniform sampler2D tNoise;
      varying vec3 vDir;

      // Project view ray onto a curved planetary shell at altitude H above the island
      vec2 shellProject(vec3 dir, float H) {
        float R = 22.0;
        float t = -R * dir.y + sqrt(R * R * dir.y * dir.y + 2.0 * R * H + H * H);
        return dir.xz * t;
      }

      // 3D sculpted Nubis / Perlin-Worley cumulus density with exact macro early-out (skips detail fetches on clear blue sky)
      float sampleCumulus(vec2 uv, float h, float t) {
        vec2 wind = vec2(t * 0.0038, -t * 0.0015);
        float heightProfile = smoothstep(0.0, 0.16, h) * (1.0 - smoothstep(0.52, 1.0, h) * 0.68);
        float threshold = 0.423 + h * 0.094 - rain*.092;
        vec4 sBase = texture2D(tNoise, uv * 0.28 + wind);
        float macroCoverage = (sBase.r * 0.66 + sBase.g * 0.34) * heightProfile;
        if (macroCoverage <= threshold) return 0.0;
        vec4 sBill = texture2D(tNoise, uv * 0.68 - wind * 1.15 + vec2(0.31, 0.17) + h * vec2(0.08, -0.05));
        ${n?`float billowErosion = (1.0 - (sBill.g * 0.72 + sBill.b * 0.28)) * (0.15 + 0.13 * h);`:`vec4 sFine = texture2D(tNoise, uv * 1.45 + wind * 1.65 + vec2(0.67, 0.43));
        float billowErosion = (1.0 - (sBill.g * 0.65 + sFine.b * 0.35)) * (0.15 + 0.13 * h);`}
        float shape = macroCoverage - billowErosion;
        return smoothstep(threshold, threshold + 0.047, shape);
      }

      // Fast 1-tap macro density for soft directional sun self-shadowing
      float sampleCumulusShadow(vec2 uv, float h, float t) {
        vec2 wind = vec2(t * 0.0038, -t * 0.0015);
        float heightProfile = smoothstep(0.0, 0.16, h) * (1.0 - smoothstep(0.52, 1.0, h) * 0.68);
        vec4 sBase = texture2D(tNoise, uv * 0.28 + wind);
        float macroCoverage = (sBase.r * 0.66 + sBase.g * 0.34) * heightProfile;
        float threshold = 0.447 + h * 0.098 - rain*.092;
        return smoothstep(threshold, threshold + 0.12, macroCoverage);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float y = max(dir.y, 0.0);
        // Align sun with scene DirectionalLight; drops toward the horizon during golden-hour dusk.
        vec3 sunDir = normalize(vec3(-.63, mix(.73, .22, dusk), .295));
        float sunCos = max(dot(dir, sunDir), 0.0);

        // Bright luminous horizon fading to rich Mondstadt/Fontaine azure zenith.
        vec3 horizonLin = vec3(.74, 1.06, 1.48);
        vec3 midSkyLin  = vec3(.055, .40, 1.24);
        vec3 zenithLin  = vec3(.022, .115, .60);

        vec3 sky = mix(horizonLin, midSkyLin, smoothstep(-.045, .20, y));
        sky = mix(sky, zenithLin, smoothstep(.14, .66, y));

        // Warm golden Mie solar scatter + crisp sunlit halo.
        float horizonGlow = pow(sunCos, 2.5) * (1.0 - smoothstep(0.0, 0.42, y));
        sky += vec3(0.36, 0.25, 0.12) * horizonGlow * 0.56;
        float sunHalo = pow(sunCos, 9.0) * 0.28 + pow(sunCos, 80.0) * 0.62;
        float sunDisc = smoothstep(0.9984, 0.9994, sunCos);
        sky += vec3(1.05, 0.94, 0.72) * sunHalo + vec3(1.55, 1.42, 1.12) * sunDisc;

        // Track cloud opacity so stars shine only through clear night sky.
        float cloudMask = 0.0;
        float cloudLitVal = 0.0;

        // 2. High-altitude cirrus wisps + adaptive 3D Volumetric Cumulus Cloud Deck
        if (dir.y > 0.015) {
          bool reflectPass = uReflect > 0.5;
          if (!reflectPass) {
            vec2 cirrusP = shellProject(dir, 2.25) * 0.055 + vec2(clock * 0.0014, -clock * 0.0005);
            float c1 = texture2D(tNoise, cirrusP).a;
            float c2 = texture2D(tNoise, cirrusP * 2.1 + vec2(0.41, 0.19)).a;
            float cirrus = smoothstep(0.64, 0.92, c1 * 0.65 + c2 * 0.45) * smoothstep(0.08, 0.32, y) * 0.14;
            sky = mix(sky, mix(vec3(0.88, 0.95, 1.04), vec3(1.05, 0.98, 0.88), pow(sunCos, 2.0)), cirrus);
          }

          vec3 accumLight = vec3(0.0);
          float transmittance = 1.0;
          vec2 sunOff = normalize(sunDir.xz + vec2(0.0001)) * 0.26;
          float hg = pow(sunCos, 6.0) * 0.62 + pow(sunCos, 2.0) * 0.15;
          float denom = reflectPass ? 3.0 : float(${r});
          float alphaGain = reflectPass ? 0.92 : (0.72 * 8.0 / float(${r}));

          for (int i = 0; i < ${r}; i++) {
            if (reflectPass && i >= 3) break;
            float h = (float(i) + 0.5) / denom;
            float alt = mix(0.86, 1.92, h);
            vec2 uv = shellProject(dir, alt) * 0.29;
            float d = sampleCumulus(uv, h, clock);
            if (d > 0.005) {
              float dSun = sampleCumulusShadow(uv + sunOff, min(0.98, h + 0.20), clock);
              float sunTrans = exp(-dSun * 2.25);
              float heightLit = smoothstep(0.04, 0.84, h);
              float lit = clamp(sunTrans * (0.46 + 0.54 * heightLit) + heightLit * 0.24, 0.0, 1.0);

              // Luminous anime cumulus palette: soft sky-periwinkle bellies, creamy-gold crowns.
              vec3 bellyCol = mix(vec3(0.32, 0.50, 0.78), vec3(0.44, 0.62, 0.88), smoothstep(0.0, 0.38, y));
              vec3 midCloud = vec3(0.92, 1.12, 1.48);
              vec3 crownCol = vec3(2.22, 2.14, 1.96);
              float crest = texture2D(tNoise, uv * 0.71 + vec2(0.12, -0.28) + clock * 0.0009).g;
              float facets = lit + 0.22 * (crest - 0.46) + 0.09 * (1.0 - d);
              vec3 sampleCol = mix(bellyCol, midCloud, smoothstep(0.24, 0.52, facets));
              sampleCol = mix(sampleCol, crownCol, smoothstep(0.50, 0.76, facets));
              sampleCol += vec3(1.12, 0.98, 0.78) * hg * sunTrans * (1.0 - d * 0.36);

              float stepAlpha = clamp(d * alphaGain, 0.0, 0.95);
              accumLight += transmittance * sampleCol * stepAlpha;
              cloudLitVal += transmittance * facets * stepAlpha;
              transmittance *= (1.0 - stepAlpha);
              if (transmittance < 0.03) break;
            }
          }

          float cloudAlpha = 1.0 - transmittance;
          if (cloudAlpha > 0.002) {
            vec3 cloudRgb = accumLight / max(cloudAlpha, 0.001);
            cloudLitVal /= max(cloudAlpha, 0.001);
            float horizonFade = smoothstep(0.015, 0.16, y);
            cloudRgb = mix(horizonLin * 1.04, cloudRgb, 0.36 + 0.64 * horizonFade);
            cloudMask = smoothstep(.03, .90, cloudAlpha) * horizonFade;
            sky = mix(sky, cloudRgb, cloudMask);
          }
        } else {
          sky = mix(horizonLin, vec3(0.32, 0.56, 0.58), (1.0 - smoothstep(-0.25, 0.0, dir.y)));
        }

        if (dusk > 0.001) {
          // Dramatic Genshin golden-hour dusk: blazing amber horizon -> peach-coral -> twilight violet zenith.
          vec3 dHoriz = vec3(2.05, 0.76, 0.34);
          vec3 dMid   = vec3(1.18, 0.42, 0.46);
          vec3 dZen   = vec3(0.14, 0.11, 0.36);
          vec3 sunsetSky = mix(dHoriz, dMid, smoothstep(-0.04, 0.20, y));
          sunsetSky = mix(sunsetSky, dZen, smoothstep(0.16, 0.62, y));
          sunsetSky += vec3(2.2, 0.96, 0.32) * pow(sunCos, 4.5) * (1.0 - smoothstep(0.0, 0.55, y));
          sunsetSky += vec3(2.8, 1.75, 0.75) * pow(sunCos, 48.0);
          // Rim-lit golden clouds over soft rose-violet cloud bellies.
          vec3 duskCloudBelly = mix(vec3(0.36, 0.23, 0.48), vec3(0.86, 0.42, 0.48), smoothstep(0.15, 0.65, cloudLitVal));
          vec3 duskCloudRim = vec3(2.45, 1.28, 0.58) * (0.62 + 0.55 * pow(sunCos, 2.0));
          vec3 duskCloud = mix(duskCloudBelly, duskCloudRim, smoothstep(0.45, 0.78, cloudLitVal));
          sunsetSky = mix(sunsetSky, duskCloud, cloudMask);
          sky = mix(sky, sunsetSky, dusk);
        }

        if (rain > 0.001) {
          float overcast = dot(sky, vec3(0.27, 0.51, 0.22));
          sky = mix(sky, vec3(0.24, 0.34, 0.52) * (0.42 + 0.72 * overcast), rain);
        }

        if (dark > 0.002) {
          // Enchanting starry Genshin night: deep sapphire zenith, glowing horizon, Milky Way + twinkling stars + silver moon halo.
          vec3 nHoriz = vec3(0.036, 0.072, 0.175);
          vec3 nMid   = vec3(0.012, 0.028, 0.095);
          vec3 nZen   = vec3(0.005, 0.010, 0.044);
          vec3 night = mix(nHoriz, nMid, smoothstep(-0.02, 0.24, y));
          night = mix(night, nZen, smoothstep(0.22, 0.72, y));

          // Soft silvery-cyan moon aura high in the northern sky.
          vec3 moonDir = normalize(vec3(0.28, 0.46, -0.84));
          float moonCos = max(dot(dir, moonDir), 0.0);
          night += vec3(0.14, 0.24, 0.44) * pow(moonCos, 6.0) + vec3(0.55, 0.74, 1.05) * pow(moonCos, 64.0) + vec3(1.6, 1.8, 2.1) * smoothstep(0.9986, 0.9994, moonCos);

          // Delicate diagonal Milky Way stardust ribbon.
          float galactic = exp(-pow(dot(dir, normalize(vec3(0.62, -0.35, 0.70))) * 3.4, 2.0)) * smoothstep(0.06, 0.32, y);
          vec2 mwUv = vec2(atan(dir.z, dir.x) * 1.1, dir.y * 2.8);
          float mwNoise = texture2D(tNoise, mwUv * 0.45).r * texture2D(tNoise, mwUv * 1.15 + vec2(0.3, 0.7)).g;
          night += vec3(0.08, 0.14, 0.28) * galactic * (0.45 + 1.1 * mwNoise) * (1.0 - cloudMask * 0.85);

          // Procedural multi-scale twinkling starfield (visible in clear gaps between night clouds).
          float clearSky = (1.0 - cloudMask * 0.92) * smoothstep(0.03, 0.18, y);
          if (clearSky > 0.02) {
            vec2 skyUv = vec2(atan(dir.z, dir.x) / 6.283185 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / 3.141592 + 0.5);
            // Bright anchor stars + fine stardust layer.
            for (int layer = 0; layer < 2; layer++) {
              float scale = layer == 0 ? 115.0 : 210.0;
              vec2 g = skyUv * vec2(scale * 2.0, scale);
              vec2 id = floor(g);
              vec2 f = fract(g) - 0.5;
              float h1 = fract(sin(dot(id, vec2(127.1, 311.7)) + float(layer) * 43.0) * 43758.5453);
              float h2 = fract(sin(dot(id, vec2(269.5, 183.3)) + float(layer) * 19.0) * 43758.5453);
              float thresh = layer == 0 ? 0.968 : 0.955;
              if (h1 > thresh) {
                vec2 starPos = (vec2(h2, fract(h1 * 37.3)) - 0.5) * 0.62;
                float dStar = length(f - starPos);
                float core = smoothstep(layer == 0 ? 0.17 : 0.13, 0.0, dStar);
                float twinkle = 0.62 + 0.38 * sin(clock * (1.8 + h2 * 2.6) + h1 * 62.8);
                vec3 sCol = mix(vec3(0.75, 0.88, 1.15), vec3(1.15, 0.96, 0.72), fract(h2 * 13.7));
                night += sCol * core * twinkle * (layer == 0 ? 1.55 : 0.82) * clearSky;
              }
            }
          }

          // Moonlit silver-rimmed indigo night clouds.
          vec3 nCloudBelly = vec3(0.022, 0.044, 0.115);
          vec3 nCloudRim   = vec3(0.11, 0.19, 0.36) + vec3(0.16, 0.25, 0.42) * pow(moonCos, 3.0);
          vec3 nCloud = mix(nCloudBelly, nCloudRim, smoothstep(0.35, 0.78, cloudLitVal));
          night = mix(night, nCloud, cloudMask * 0.84);
          sky = mix(sky, night, dark);
        }

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),o=new ce(440,20,12),s=new I(o,a);return s.name=`moonbay-sky-dome`,s.renderOrder=10,s.frustumCulled=!1,{mesh:s,clock:e,setReflectMode(e){t.value=+!!e},release(){o.dispose(),a.dispose(),i.dispose()}}}var Mn=!1,Nn=new Float32Array(3),Pn={desktop:[.7,.92],compact:[.64,.87]},Fn=new Float32Array([.7,.92]);function In(e){Fn.set(e?Pn.compact:Pn.desktop)}var Ln=[30.6,32.4],Rn=new Float32Array(4),zn=new t;function Bn(e){let t=zn.copy(e).invert().elements;Rn.set([t[1],t[5],t[9],t[13]])}function Vn(){if(Mn)return;let e=Ce.shadowmap_pars_fragment,t=`return mix( 1.0, shadow, shadowIntensity );`;if(!e.includes(t)||e.includes(`genshinRadialShadow`)){Mn=!0;return}for(let e of[`lambert`,`phong`,`standard`,`physical`,`toon`,`shadow`]){let t=we[e];t&&Object.assign(t.uniforms,{gShadowFocus:{value:Nn},gShadowFade:{value:Fn},gShadowLift:{value:Rn}})}let n=`return step( compare, depth );`;e.includes(n)||console.warn(`[moonbay] Three.js changed texture2DCompare`);let[r,i]=[Ln[0].toFixed(2),(1/(Ln[1]-Ln[0])).toFixed(4)];Ce.shadowmap_pars_fragment=`uniform vec3 gShadowFocus;
uniform vec2 gShadowFade;
uniform vec4 gShadowLift;
float gShadowLow = 0.0, gShadowSlope = 0.0, gShadowFrom = -1.0;
`+e.replace(n,`return max( step( compare, depth ), gShadowLow * clamp( depth * gShadowSlope + gShadowFrom, 0.0, 1.0 ) );`).replace(`bool frustumTest = inFrustum && shadowCoord.z <= 1.0;`,`bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
		gShadowSlope = gShadowLift.z * ${i};
		gShadowFrom = ( dot( vec3( shadowCoord.xy, 1.0 ), gShadowLift.xyw ) - ${r} ) * ${i};
		gShadowLow = 1.0 - clamp( shadowCoord.z * gShadowSlope + gShadowFrom, 0.0, 1.0 );
		#ifdef COAST_LITE
			frustumTest = frustumTest && length( shadowCoord.xy - ( gShadowFocus.z > 0.5 ? gShadowFocus.xy : vec2( 0.5 ) ) ) * 2.0 < ( gShadowFade.y > 0.0 ? gShadowFade.y : 0.99 );
		#endif`).replace(t,`// genshinRadialShadow: smooth circular fade round the pet (zero box cutoff, no jump when the map moves)
		vec2 gShadowCentre = gShadowFocus.z > 0.5 ? gShadowFocus.xy : vec2( 0.5 );
		vec2 gShadowEnds = gShadowFade.y > 0.0 ? gShadowFade : vec2( 0.72, 0.99 );
		float gShadowEdge = length( shadowCoord.xy - gShadowCentre ) * 2.0;
		float gRadialFade = 1.0 - smoothstep( gShadowEnds.x, gShadowEnds.y, gShadowEdge );
		return mix( 1.0, shadow, shadowIntensity * gRadialFade );`),Mn=!0}var Hn=`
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
`;function Un(e,t=`prop`){e.traverse(e=>{if(e instanceof I)for(let n of Array.isArray(e.material)?e.material:[e.material]){if(!(n instanceof V||n instanceof R)||n.userData.genshinNpr||n.userData.foliageEnhanced||/opal globe|lanternglow|glass$/i.test(n.name))continue;n.userData.genshinNpr=t;let e=n.onBeforeCompile,r=n.customProgramCacheKey(),i=t===`actor`?.28:t===`arch`?.18:.22,a=t===`actor`?.48:t===`arch`?.34:.4,o=t===`actor`?.09:.06;n.onBeforeCompile=(t,r)=>{e.call(n,t,r),t.uniforms.nprDusk=W.dusk,t.uniforms.nprDark=W.dark,t.uniforms.nprRain=W.rain,t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 nprWorldN;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
            #ifdef USE_INSTANCING
              nprWorldN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
            #else
              nprWorldN = normalize(mat3(modelMatrix) * objectNormal);
            #endif`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 nprWorldN; uniform float nprDusk, nprDark, nprRain;`).replace(`#include <opaque_fragment>`,`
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
              outgoingLight *= mix(vec3(1.0), mix(coolShade, warmLit, cel), ${a.toFixed(2)});

              // Airy Mondstadt/Fontaine sky-bounce lift on shaded faces (keeps white sails, stucco, wood & cliffs luminous!).
              vec3 skyBounce = mix(vec3(0.11, 0.16, 0.24), vec3(0.15, 0.11, 0.22), nprDusk);
              skyBounce = mix(skyBounce, vec3(0.045, 0.075, 0.15), nprDark);
              outgoingLight += diffuseColor.rgb * skyBounce * (1.0 - cel) * (0.65 + 0.35 * max(0.0, gN.y));

              // 2. Delicate Genshin warm peach-apricot terminator subsurface scattering band.
              float termBand = exp(-pow((ndl - 0.04) * 4.2, 2.0)) * clearSky;
              vec3 termCol = mix(vec3(1.0, 0.66, 0.36), vec3(1.10, 0.60, 0.34), nprDusk);
              outgoingLight += diffuseColor.rgb * termCol * termBand * ${o.toFixed(2)};

              // 3. Crisp view-dependent Fresnel rim light (warm ivory by day, peach-gold at dusk, silvery-cyan at night).
              float facing = clamp(abs(dot(normalize(normal), gView)), 0.0, 1.0);
              float fresnel = pow(1.0 - facing, 3.0);
              float rimMask = smoothstep(-0.26, 0.56, ndl + gN.y * 0.42);
              vec3 rimCol = mix(vec3(1.0, 0.96, 0.84), vec3(1.22, 0.78, 0.44), nprDusk);
              rimCol = mix(rimCol, vec3(0.36, 0.64, 1.08), nprDark);
              outgoingLight += rimCol * fresnel * rimMask * ${i.toFixed(2)} * (1.0 - nprRain * 0.68);
            }
            #include <opaque_fragment>`)},n.customProgramCacheKey=()=>r+`|gnpr2-`+t,n.needsUpdate=!0}})}function Wn(e,t,n,r){let i=812822,a=()=>(i=i*16807%2147483647)/2147483647,o=[],s=[],c=[],l=new A,d=[],f=0;function p(e,t,n,r,i=1){return o.push(e,t,n),l.setHex(r).multiplyScalar(i),d.push(f*i),s.push(l.r,l.g,l.b),o.length/3-1}function m(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r,o=at(n+1,r),s=at(n,r+1);return i+a<1?at(n,r)*(1-i-a)+o*i+s*a:at(n+1,r+1)*(i+a-1)+o*(1-a)+s*(1-i)}function h(e,t,n,r,i,a,o,s,l){let u=Math.cos(r),d=Math.sin(r),f=p(e,t,n,l,.26);for(let r of[.39,.72,1]){let m=r===1?0:a*(r>.6?.75:1),h=t+o*(r*2-r*r)-s*r*r*r,g=e+u*i*r,_=n+d*i*r,v=p(g-d*m,h,_+u*m,l,.52+r*.51);if(r===1){c.push(v-3,v-2,v,v,v-2,v-1);continue}p(g,h+m*.49,_,l,.61+r*.68),p(g+d*m,h,_-u*m,l,.41+r*.49),v===f+1?c.push(f,v,v+1,f,v+1,v+2):c.push(v-3,v,v-2,v,v+1,v-2,v-2,v+1,v+2,v-2,v+2,v-1)}}for(let e of[-1,1])for(let t of[-1,1]){let n=e*.715,r=Math.cos(n),i=Math.sin(n);for(let o=0;o<27;o++){let s=(o-13)*.111+a()*.045,c=121+e*3.36+s*r+t*.4*i,l=117.95+e*.075-s*i+t*.4*r,u=4.486-e*.061,d=.68+a()*.38+.17*Math.sin(o*.82);for(let e=-1;e<=1;e++)h(c,u,l,t*Math.PI/2-n+e*.78+a()*.42-.21,(.24+a()*.16)*d,.06*d,.11+a()*.12,e===0?.21*d:.04,[4423750,7974204,3309669,10139979][(o+e+5)%4])}}for(let r of e){let e=[`leaf`,`pine`,`palm`].includes(G[r.id].shape),i=r.id===`shore-rock`||r.id===`cliff-rock`;if(!e&&!i&&r.id!==`village-fence`&&r.id!==`bench`&&r.id!==`lamp`)continue;f=+(r.id===`lamp`);let o=a()*6.283,s=e?t?2:4:i?t?2:3:2;for(let l=0;l<s;l++){let s=o+l*1.86+a()*.83,u=e?.52+a()*.77:i?.75+a()*.85:.31+a()*.58,d=r.x+Math.cos(s)*u,f=r.z+Math.sin(s)*u;if(d<1||f<1||d>=239||f>=287)continue;let g=m(d,f);if(!i&&!n(d,f)||g<.72||Math.abs(g-m(r.x,r.z))>(i?.95:.43))continue;let _=(e?.8:i?.72:.53)+a()*.46;for(let e=0;e<(t?4:7);e++){let t=_*(.63+a()*.49);h(d,g-.04,f,e*2.4+s,.46*t,.081*t,.46*t,.18*t,[2648405,5542971,6790466,4555862][e%4])}if(!e)continue;let v=r.id===`pink-tree`?16761804:r.id===`gold-tree`?14985794:10923357;for(let e=0;e<7;e++){let e=s+a()*2,t=.22+a()*1.12,r=d+t*Math.cos(e),i=f+t*Math.sin(e),o=m(r,i);if(!n(r,i)||Math.abs(o-g)>.22)continue;let l=.036+a()*.033,u=Math.cos(e)*l,h=Math.sin(e)*l,_=p(r-u,o+.009,i-h,v,.51);p(r+h*.54,o+.018,i-u*.54,v,.88),p(r+u,o+.022,i+h,v,1.08),p(r-h*.54,o+.009,i+u*.54,v,.82),c.push(_,_+1,_+2,_,_+2,_+3)}}}let g=new v;g.setAttribute(`position`,new u(o,3)),g.setAttribute(`color`,new u(s,3)),g.setAttribute(`lamp`,new u(d,1)),g.setIndex(c),g.computeVertexNormals();let _=new R({side:2,vertexColors:!0});_.onBeforeCompile=e=>{e.uniforms.night=r,t?(e.vertexShader=`attribute float lamp; varying float warmth;
`+e.vertexShader.replace(`#include <begin_vertex>`,`
        warmth=lamp;
        vec3 transformed=position;
        transformed.y-=1.1*smoothstep(34.,52.,distance(cameraPosition,position));`),e.fragmentShader=`uniform float night; varying float warmth;
`+e.fragmentShader.replace(`#include <opaque_fragment>`,`outgoingLight+=vec3(.17,.18,.035)*warmth*night;
#include <opaque_fragment>`).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
normal=normalize(normal*.38+mat3(viewMatrix)*vec3(0.,1.,0.));`)):(e.vertexShader=`attribute float lamp; varying float warmth; varying float underVis;
`+e.vertexShader.replace(`#include <begin_vertex>`,`
        warmth=lamp;
        vec3 transformed=position;
        underVis=1.-smoothstep(42.,68.,distance(cameraPosition,position));`),e.fragmentShader=`uniform float night; varying float warmth; varying float underVis;
`+Hn+`
`+e.fragmentShader.replace(`#include <clipping_planes_fragment>`,`#include <clipping_planes_fragment>
          if(underVis<0.995 && underVis<genshinBayer4(gl_FragCoord.xy)) discard;`).replace(`#include <opaque_fragment>`,`outgoingLight+=vec3(.17,.18,.035)*warmth*night;
#include <opaque_fragment>`).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
normal=normalize(normal*.38+mat3(viewMatrix)*vec3(0.,1.,0.));`))},_.customProgramCacheKey=()=>`coastal-understory-`+(t?`compact`:`dither`);let y=new I(g,_);return y.name=`coastal-understory`,y.receiveShadow=!0,y}var Gn=16;function Kn(e,t){let n=new Float32Array(69120*Gn),r=new Float32Array(69649),i=new Uint8Array(r.length);function a(e,t,n,i){for(let a=Math.max(0,Math.floor(t-n));a<=Math.min(288,t+n);a++)for(let o=Math.max(0,Math.floor(e-n));o<=Math.min(240,e+n);o++){let s=a*241+o;r[s]=Math.max(r[s],i*(1-((e-o)**2+(t-a)**2)/(n*n)))}}for(let e of t)G[e.id].collision===`trunk`?a(e.x,e.z,3.4,.94):(e.id===`village-fence`||e.id===`bench`||e.id===`lamp`)&&a(e.x,e.z,1.9,.6);for(let e of Oe){let[t,n]=G[e.id].size,a=t*e.scale*e.stretch[0]/2,o=n*e.scale*e.stretch[2]/2,s=Math.cos(e.yaw),c=Math.sin(e.yaw);for(let t=Math.floor(e.z-17);t<=e.z+17;t++)for(let n=Math.floor(e.x-17);n<=e.x+17;n++){let l=Math.abs((n-e.x)*s-(t-e.z)*c),u=(n-e.x)*c+(t-e.z)*s,d=t*241+n;l<a-.45&&Math.abs(u)<o-.45||l<1.05&&u>=0&&u<o+6?i[d]=1:l<a+1.4&&Math.abs(u)<o+1.45&&(r[d]=Math.max(.68,r[d]))}}for(let t of e){if(!t.visible)continue;let e=t.geometry.getAttribute(`position`),a=t.geometry.getAttribute(`blend`),o=1;for(;o<e.count&&e.getZ(o)===e.getZ(0);)o++;for(let t=0;t<e.count-o;t++){if((t+1)%o===0)continue;let s=e.getX(t),c=e.getZ(t),l=(c*240+s)*Gn,u=Math.imul(s+c*240,1831565813),d=!1;for(let u=0;u<4;u++){let f=u%2,p=u>>1,m=t+f+p*o,h=e.getY(m),g=s+f,_=c+p,v=_*241+g,y=i[v]||h<.76||Math.abs(g-71.2)<3.9&&Math.abs(_-90.4)<2.9||Math.hypot(g-121,_-117.1)<3.1||Math.hypot(g-52,_-82)<6.7?1:Math.min(1,Math.max(a.getX(m),a.getY(m)*1.26,a.getZ(m)*1.38,a.getW(m)*.46));n[l+4+u]=h,n[l+8+u]=y,n[l+12+u]=r[v],y<.72&&(d=!0)}d&&(n[l]=s,n[l+1]=c,n[l+2]=((u^u>>>14)&65535)/65536,n[l+3]=((u>>>16)+1)/65536)}}return n}function qn(e,t){let n=9283+137*e,r=()=>(n=n*16807%2147483647)/2147483647,i=new le,a=[],o=[],s=[],c=[],l=[],d=(e,t,n,r,i,s,u,d,f,p)=>{a.push(e,t,n),o.push(r,i,s,u),c.push(d,f,p),l.push(0,1,0)},f=(t?[11,7,4]:[18,11,6])[e],p=(t?[4,4,3]:[6,5,3])[e];for(let t=0;t<f;t++){let t=r(),n=r(),i=r()*6.28,o=.64+r()*.7;for(let c=0;c<p;c++){let l=i+c*2.4,u=Math.cos(l),f=Math.sin(l),p=(.011+r()*.017)*(1+e*.34),m=(.15+r()*.23)*o*(1+e*.11),h=.05+r()*.14,g=.012+r()*.049,_=.69+r()*.48,v=a.length/3,y=(e,r)=>{let i=g+h*(.095*e+.905*e*e);d(u*i-r*p*f,m*e,f*i+r*p*u,t,n,e,0,_,_,_)};y(0,-1),y(0,1),e?(y(1,0),s.push(v,v+1,v+2)):(y(.58,-.59),y(.58,.59),y(1,0),s.push(v,v+1,v+2,v+2,v+1,v+3,v+2,v+3,v+4))}}if(e===0)for(let e=0;e<(t?20:25);e++){let e=r(),t=r(),n=r()*6.283;for(let i=0;i<3;i++){let o=n+i*2.1,c=Math.cos(o),l=Math.sin(o),u=a.length/3,f=.018+r()*.011,p=.07+r()*.1,m=.06+r()*.085;d(.016*c-l*f,0,.016*l+c*f,e,t,0,0,1,1,1),d(.016*c+l*f,0,.016*l-c*f,e,t,0,0,1,1,1),d(c*m,p,l*m,e,t,.86,0,1,1,1),s.push(u,u+1,u+2)}}if(e===1)for(let e=0;e<(t?2:4);e++){let t=r(),n=r(),i=.26+r()*.18,o=r()*.14-.07,c=a.length/3;d(-.011,0,0,t,n,0,1,1,1,1),d(.011,0,0,t,n,0,1,1,1,1),d(o,i,0,t,n,1,1,1,1,1),s.push(c,c+1,c+2);for(let r=0;r<3;r++){let i=r*2.094+e,o=a.length/3,c=Math.cos(i),l=Math.sin(i);d(-l*.018,0,c*.018,t,n,0,0,.78,.92,.72),d(l*.018,0,-c*.018,t,n,0,0,.78,.92,.72),d(c*.095,.085,l*.095,t,n,.35,0,.95,1.08,.82),s.push(o,o+1,o+2)}for(let r=0;r<6;r++){let c=a.length/3,l=r*1.0472+e,u=(e,r,a,s)=>{d(o+Math.cos(l+r)*e,i+a+Math.sin(l+r)*e*.58,Math.sin(l+r)*e,t,n,1,s?2:3,1,1,1)};u(0,0,0,!0),u(.056,-.52,.018,!1),u(.056,.52,.018,!1),s.push(c,c+1,c+2)}}if(e===0)for(let e=0;e<(t?1:3);e++){let e=r(),t=r(),n=.32+r()*.17,i=r()*.19-.045,o=a.length/3;d(-.006,0,0,e,t,0,4,1,1,1),d(.006,0,0,e,t,0,4,1,1,1),d(i,n,0,e,t,1,4,1,1,1),s.push(o,o+1,o+2);for(let r=0;r<6;r++){let o=a.length/3,c=.78+r*.037,l=i*c,u=r*2.4;d(l-.009,c*n,0,e,t,c,5,1,1,1),d(l+.009,c*n,0,e,t,c,5,1,1,1),d(l+.019*Math.cos(u)+.014,c*n+.05,.022*Math.sin(u),e,t,c+.09,5,1,1,1),s.push(o,o+1,o+2)}}return i.setIndex(s),i.setAttribute(`position`,new u(a,3)),i.setAttribute(`normal`,new u(l,3)),i.setAttribute(`color`,new u(c,3)),i.setAttribute(`sprig`,new u(o,4)),i}var Jn=`
varying vec2 turfUv;
attribute vec4 sprig,cell,heights,coverage,shelter;
uniform float seaClock,shower;
uniform vec2 span;
uniform vec4 prints[4];
// Match the diagonal of the terrain grid exactly, even on sloping banks.
float soilAt(vec4 corners,vec2 f){
  return f.x+f.y<1.?corners.x+dot(f,corners.yz-corners.xx):
    corners.w+dot(1.-f,corners.zy-corners.ww);
}
`,Yn=`
vec2 local=fract(sprig.xy+cell.zw);
vec2 p=cell.xy+local;
turfUv=p/vec2(240.,288.);
float y=soilAt(heights,local);
float hedge=soilAt(shelter,local);
float edge=soilAt(coverage,local);
float depth=distance(cameraPosition,vec3(p.x,y,p.y));
float farGrass=smoothstep(span.x,span.y,depth);
float visibleGrass=(1.-farGrass)*smoothstep(.55,1.35,depth);
float brush=sin(p.x*3.72+p.y*1.74)*cos(p.y*4.3-p.x*1.18);
float margin=1.-smoothstep(.28,.74,edge+.095*brush);
float bank=sin(p.x*.62+sin(p.y*.83))*cos(p.y*.79+p.x*.32);
float hill=.45+.42*sin(p.x*.23+sin(p.y*.20))*cos(p.y*.24)+.105*sin(p.x*.84+p.y*.27);
float lightMeadow=sin(p.x*.176+sin(p.y*.18))*cos(p.y*.192);
float sunPool=smoothstep(.04,.90,hill*.54+.24+.32*lightMeadow+.14*bank-.44*hedge);
float vigour=clamp(.85+bank*.30+brush*.19+hedge*.29,.44,1.38);
float lengthScale=vigour*margin*visibleGrass;
if(sprig.w>3.5)lengthScale*=smoothstep(.32,.62,-bank+.24*brush-.24*hedge);
else if(sprig.w>.5)lengthScale*=smoothstep(.34,.65,bank+.23*brush+.18*hedge);
float t=sprig.z;
float gust=sin(dot(p,vec2(.72,.39))-seaClock*1.88+bank*.68);
float ripple=sin(dot(p,vec2(2.3,-1.3))-seaClock*3.6);
vec2 wind=vec2(.09+.18*gust+.084*ripple,.105*gust-.08*ripple)*(1.+shower*.8);
vec2 away=vec2(0.);
float pressed=0.;
#ifdef NEAR_GRASS
  for(int k=0;k<4;k++){
    vec2 delta=p-prints[k].xz;
    float weight=prints[k].w*(1.-smoothstep(.018,.204,dot(delta,delta)))*(1.-smoothstep(.18,.72,abs(y-prints[k].y)));
    if(weight>pressed){pressed=weight;away=delta*inversesqrt(.004+dot(delta,delta));}
  }
#endif
float turn=cell.z*6.283+sprig.x*4.1;
vec2 side=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*position.xz;
// The stem and its flower head bend by the same amount at their joint.
float arc=sprig.w>.5?position.y:position.y*t;
vec2 bend=side*min(1.,lengthScale*2.)+arc*lengthScale*(wind+away*pressed*.76);
vec3 transformed=vec3(p.x+bend.x,y-.018+position.y*lengthScale*(1.-.71*pressed),p.y+bend.y);
vec3 foot=mix(vec3(.042,.182,.102),vec3(.115,.295,.068),sunPool);
vec3 lamp=mix(vec3(.215,.60,.225),vec3(.62,.80,.130),sunPool);
float tilt=clamp(.44*t+.52*t*t+.10*gust+.08*brush+.08*side.x,.0,1.);
vec3 paint=mix(foot,lamp,tilt)*(.96-.22*hedge+.12*bank);
// Genshin grass-to-terrain continuity: as blades fade out toward span.y, blend their tint into the
// underlying meadow ground so no popping grass ring is visible while running across hillsides.
vec3 soilBlend=mix(vec3(.075,.335,.148),vec3(.285,.535,.095),sunPool);
paint=mix(paint,soilBlend,farGrass*.72);
if(sprig.w>4.5)paint=mix(vec3(.72,.60,.16),vec3(1.,.96,.55),smoothstep(.74,1.,t));
else if(sprig.w>1.5&&sprig.w<3.5){
  vec3 blossom=mix(vec3(1.,.95,.68),vec3(.59,.50,1.),smoothstep(.3,.66,hill));
  if(cell.z>.78)blossom=vec3(1.,.71,.15);
  paint=sprig.w>2.5?blossom:vec3(1.,.47,.04);
}
vColor.rgb*=paint*mix(vec3(1.),vec3(.60,.76,.81),shower);
`;function Xn(e,n,r,a,o){let s=new f,l=Kn(e,a),u=0;for(let e=0;e<l.length;e+=Gn)l[e+3]>0&&u++;let p=Array.from({length:4},()=>new d(0,0,0,0)),m=-1,h=(r?[15,28,48]:[30,56,98]).map((e,t)=>{let i=qn(t,r),a=Math.max(1,Math.min((2*e+13)**2,u)),l=new fe(new Float32Array(a*Gn),Gn);l.setUsage(c);for(let[e,t]of[`cell`,`heights`,`coverage`,`shelter`].entries())i.setAttribute(t,new ge(l,4,e*4));i.instanceCount=0;let d=new D(e*(r?.55:.58),e),f=new R({vertexColors:!0,side:2});t<2&&Object.assign(f,{defines:{NEAR_GRASS:1}}),f.customProgramCacheKey=()=>`coast-grass-`+t,f.onBeforeCompile=e=>{Object.assign(e.uniforms,{lampMap:{value:o},night:W.dark,twilight:W.dusk,seaClock:n,shower:W.rain,span:{value:d},prints:{value:p}}),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
`+Jn).replace(`#include <begin_vertex>`,Yn),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
          varying vec2 turfUv;
          uniform sampler2D lampMap;
          uniform float night,twilight;`).replace(`#include <opaque_fragment>`,`
          if(night+twilight>.01){
            vec2 street=texture2D(lampMap,turfUv).rg;
            outgoingLight+=street.g*(1.-.46*street.r)*(night*1.12+twilight*.66)*vec3(.66,.37,.10);
          }
          if(twilight>.01)outgoingLight+=diffuseColor.rgb*vec3(.32,.14,.03)*twilight;
          if(night>.01)outgoingLight+=diffuseColor.rgb*vec3(.07,.16,.32)*night;
          #include <opaque_fragment>`).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
normal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));`)};let m=new I(i,f);return m.name=`coastal-meadow`,m.receiveShadow=!0,m.frustumCulled=!1,s.add(m),{geometry:i,mesh:m,span:d,cells:l,radius:e,capacity:a}}),g=new j(1/0,0,0),_=new j,v=new j,y=new i,b=new t,x=new j,S=0,C=0,w=0,T=1,E=0,O=-1/0;for(let e=0;e<l.length;e+=Gn)l[e+3]>0&&(O=Math.max(O,l[e+4],l[e+5],l[e+6],l[e+7]));let k=h[h.length-1].radius;function A(e,t,i,a,o){let c=e.position,u=1-ee.smoothstep(c.y,34,58);if(s.visible=!i&&c.y>-.2&&u>0&&c.y-O<k+2,!s.visible){m=-1;return}let d=a?.8:1,f=performance.now(),D=(f-E)/1500*.2;T+=Math.max(-D,Math.min(D,d-T)),E=f;for(let e of h)e.span.set(e.radius*T*u*(r?.55:.58),e.radius*T*u);if(m<0||n.value<m||n.value-m>.35||(p[0].x-t.x)**2+(p[0].z-t.z)**2>9){for(let e of p)e.set(t.x,t.y,t.z,0);m=n.value}if(n.value-m>.065){for(let e=3;e>0;e--)p[e].copy(p[e-1]);m=n.value}p[0].set(t.x,t.y,t.z,1);for(let e=1;e<4;e++)p[e].w=o?0:Math.max(0,1-e*.26-(n.value-m)*4);e.getWorldDirection(v);let A=(T>d+.001?1:d)*Math.ceil(u*20)/20,j=e.projectionMatrix.elements;if(C===j[5]&&w===j[0]&&A===S&&c.distanceToSquared(g)<4&&_.dot(v)>.982)return;C=j[5],w=j[0],y.setFromProjectionMatrix(b.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse)),g.copy(c),_.copy(v),S=A;let M=Math.floor(c.x),te=Math.floor(c.z);for(let{mesh:e,cells:t,geometry:n,radius:r,capacity:i}of h){let a=r*A,o=Math.ceil(a)+4,s=0;for(let e=Math.max(0,te-o);e<=Math.min(287,te+o)&&s<i;e++){let n=e+.5-c.z;for(let r=Math.max(0,M-o);r<=Math.min(239,M+o)&&s<i;r++){let i=(e*240+r)*Gn;if(l[i+3]===0)continue;let a=r+.5-c.x,u=a*a+n*n;if(u>o*o)continue;let d=l[i+4],f=l[i+5],p=l[i+6],m=l[i+7],h=Math.min(d,f,p,m),g=Math.max(d,f,p,m),_=c.y-g;if(_>0&&u+_*_>o*o)continue;x.set(r+.5,(h+g)*.5+.4,e+.5);let v=4+(g-h)*.5+.2*c.distanceTo(x),b=!1;for(let e of y.planes)if(e.distanceToPoint(x)<-v){b=!0;break}if(b)continue;let S=s++*Gn;for(let e=0;e<Gn;e++)t.array[S+e]=l[i+e]}}n.instanceCount=s,e.visible=s>0,s&&(t.clearUpdateRanges(),t.addUpdateRange(0,s*Gn),t.needsUpdate=!0)}}function M(e,t){let n=(Math.floor(t)*240+Math.floor(e))*Gn;return l[n+3]>0&&Math.max(l[n+8],l[n+9],l[n+10],l[n+11])<.38}return{group:s,update:A,canPlant:M}}function Zn(e){return()=>(e=e*16807%2147483647)/2147483647}function Qn(){let e=[],t=[],n=[],r=[];function i(e,t){let n=1-Math.abs(Math.sin(e*3+t*.7)),r=1-Math.abs(Math.sin(e*7-t*1.3)),i=1-Math.abs(Math.cos(e*13+t*2.1)),a=.5+.5*Math.sin(e*23+t*3.7),o=.5+.5*Math.cos(e*41-t*1.9);return n**1.35*.46+r**1.6*.26+i**1.8*.16+a*.08+o*.04+.032*Math.sin(67*e+t+2*a)+.017*Math.cos(113*e-t+3*i)}let a=[{radius:475,baseH:22,amp:72,seed:1.2,width:48},{radius:395,baseH:10,amp:44,seed:4.7,width:36},{radius:330,baseH:3,amp:24,seed:8.3,width:26}],o=[0,.18,.38,.58,.77,.91,1];for(let s=0;s<a.length;s++){let{radius:c,baseH:l,amp:u,seed:d,width:f}=a[s],p=e.length/3;for(let a=0;a<=720;a++){let m=a/720*Math.PI*2,h=Math.sin(m),g=Math.cos(m),_=ee.smoothstep(1-g,.015,.14),v=ee.smoothstep(1+g,.03,.24),y=Math.max(0,Math.sin(m*2+s*1.25+.4)*.35+.78),b=_*(.35+.65*v)*y,x=i(m,d),S=Math.max(0,(l+x*u)*b-(s===2?5:0)),C=4*(1-ee.smoothstep(S,0,3));for(let i=0;i<o.length;i++){let l=o[i],u=(1-l)**1.18*f*(.85+.25*Math.sin(m*9+s*2)),_=Math.sin(37*m+d+1.5*l)+.46*Math.cos(79*m-d-2*l),v=c-u-f*.09*_*Math.sin(Math.PI*l),y=(1-l)*(.022*Math.sin(m*11+s)+.014*Math.cos(m*5)),b=120+(h+g*y)*v,x=i===0?-8:S*l**.88-C,w=144+(-g+h*y)*v;if(e.push(b,x,w),t.push(s/2),n.push(S>1?x/Math.max(1,S):0),a&&i){let e=p+a*o.length+i,t=e-o.length;r.push(t-1,t,e,t-1,e,e-1)}}}}let s=new v;s.setAttribute(`position`,new u(e,3)),s.setAttribute(`band`,new u(t,1)),s.setAttribute(`ridgeT`,new u(n,1)),s.setIndex(r),s.computeVertexNormals();let c=new M({side:2,uniforms:{dark:W.dark,dusk:W.dusk,rain:W.rain},vertexShader:`
      attribute float band, ridgeT;
      varying vec3 vWorldPos, vN;
      varying float vBand, vRidgeT;
      void main(){
        vBand=band; vRidgeT=ridgeT;
        vWorldPos=position;
        vN=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,fragmentShader:`
      varying vec3 vWorldPos, vN;
      varying float vBand, vRidgeT;
      uniform float dark,dusk,rain;
      void main(){
        vec3 n=normalize(vN);
        vec3 sunDir=normalize(vec3(-.63,mix(.73,.22,dusk),.295));
        // Subtle world-space painterly crag modulation (no straight vertical paper creases!).
        float crag=sin(vWorldPos.x*.052+vWorldPos.y*.095)*cos(vWorldPos.z*.048-vWorldPos.y*.075);
        float fold=sin(vWorldPos.x*.38+vWorldPos.z*.31+vWorldPos.y*.22+crag*3.);
        float lit=smoothstep(-.24,.94,dot(n,sunDir)+crag*.18+fold*.065);

        // Three-tier Genshin aerial perspective palette: near dusty coastal teal -> mid Mondstadt periwinkle -> far pale alpine lavender-azure.
        vec3 nearSh=vec3(.09,.31,.46), nearHi=vec3(.24,.56,.68);
        vec3 midSh =vec3(.16,.33,.66), midHi =vec3(.44,.65,.94);
        vec3 farSh =vec3(.30,.46,.84), farHi =vec3(.68,.82,1.08);
        vec3 sh=mix(farSh,mix(midSh,nearSh,smoothstep(.45,1.,vBand)),smoothstep(0.,.55,vBand));
        vec3 hi=mix(farHi,mix(midHi,nearHi,smoothstep(.45,1.,vBand)),smoothstep(0.,.55,vBand));
        // Use slope breaks to separate sunlit spurs from the gullies below them.
        float face=dot(n,sunDir)+.16*crag+.04*fold;
        float shelf=smoothstep(.48,.58,face);
        vec3 col=mix(sh,hi,.72*lit+.28*shelf);
        col*=.78+.22*smoothstep(.16,.76,face);
        float forest=smoothstep(.35,.85,vBand)*(1.-smoothstep(.26,.86,vRidgeT+.08*fold));
        col*=mix(vec3(1.),vec3(.48,.78,.79),forest);
        col*=.84+.16*smoothstep(.1,.94,vRidgeT+crag*.15);

        // Soft sunlit snow-shelf dusting on the highest far alpine summits.
        float snow=(1.-smoothstep(.05,.38,vBand))*smoothstep(37.,59.,vWorldPos.y+crag*7.+fold*3.+n.y*5.)*smoothstep(.50,.92,vRidgeT);
        col=mix(col,mix(vec3(.88,.95,1.12),vec3(1.30,1.26,1.20),lit),snow*(.38+.54*smoothstep(.32,.68,n.y+.15*crag)));

        // Height-based sea-level mist ONLY near water so the layered blue/teal/lavender ridges stay unmistakably readable!
        vec3 horizonCol=vec3(.74,1.06,1.48);
        if(dusk>.001){
          vec3 dSh=mix(vec3(.26,.18,.48),vec3(.42,.24,.50),1.-vBand);
          vec3 dHi=mix(vec3(1.02,.56,.42),vec3(1.52,.78,.46),lit);
          col=mix(col,mix(dSh,dHi,lit),dusk);
          horizonCol=mix(horizonCol,vec3(1.85,.72,.38),dusk);
        }
        if(rain>.001){
          col=mix(col,vec3(.20,.29,.40)+col*.22,rain*.72);
          horizonCol=mix(horizonCol,vec3(.30,.40,.54),rain);
        }
        if(dark>.001){
          vec3 nSh=vec3(.022,.042,.115), nHi=vec3(.072,.125,.26);
          col=mix(col,mix(nSh,nHi,lit*.72),dark);
          horizonCol=mix(horizonCol,vec3(.036,.072,.175),dark);
        }

        // Sea-level valley mist keeping distinct teal -> periwinkle -> lavender atmospheric tiers above the water.
        float baseMist=exp(-max(0.,vWorldPos.y+1.0)*mix(.10,.16,vBand));
        float tierHaze=mix(.14,.03,vBand);
        col=mix(col,horizonCol,clamp(baseMist*.42+tierHaze*(1.-vRidgeT*.65),0.,.78));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),l=new I(s,c);return l.name=`misty-isles`,l.frustumCulled=!1,l}function $n(e,t){let r=t?110:240,i=Zn(941),a=[],o=[];for(let e=0;e<r;e++)a.push(i()*30,i()*6.5,i()*30),o.push(i()*6.283,i(),i());let s=new v;s.setAttribute(`position`,new u(a,3)),s.setAttribute(`mote`,new u(o,3));let c=new M({uniforms:{clock:e,dark:W.dark,dusk:W.dusk,rain:W.rain},transparent:!0,depthWrite:!1,blending:2,vertexShader:`
      uniform float clock,dark,dusk;
      attribute vec3 mote;
      varying float vAlpha, vKind;
      void main(){
        vec3 span=vec3(30.,6.5,30.);
        vec3 drift=vec3(sin(clock*.32+mote.x)*1.8+clock*.26,sin(clock*.75+mote.x*2.1)*.62,cos(clock*.28+mote.x*1.4)*1.7);
        vec3 rel=mod(position+drift-cameraPosition,span)-span*.5;
        vec3 world=cameraPosition+rel;
        world.y=clamp(world.y,0.8,9.5);
        vec4 mv=viewMatrix*vec4(world,1.);
        float d=length(rel);
        float pulse=.48+.52*sin(clock*(1.5+mote.y*2.4)+mote.x*3.7);
        float edge=smoothstep(1.2,4.5,d)*(1.-smoothstep(11.,15.,d));
        float modeBoost=mix(.48,1.55,max(dark,dusk*.82));
        vAlpha=edge*pulse*modeBoost;
        vKind=mote.z;
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp((mix(36.,115.,max(dark,dusk*.55))*(.72+.75*mote.y))/max(1.4,-mv.z),4.,34.);
      }`,fragmentShader:`
      uniform float dark,dusk,rain;
      varying float vAlpha, vKind;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        if(r>1.)discard;
        float core=exp(-r*r*9.5);
        float halo=pow(1.-r,2.2)*.65;
        vec3 dayCol=vec3(1.0,.97,.78);
        vec3 duskCol=vec3(1.0,.78,.36);
        vec3 nightCol=mix(vec3(1.0,.84,.28),vec3(.42,1.0,.86),step(.76,vKind));
        vec3 col=mix(dayCol,duskCol,dusk);
        col=mix(col,nightCol,dark);
        col+=vec3(.6,.55,.35)*core;
        gl_FragColor=vec4(col,min(1.,vAlpha*(core+halo))*(1.-rain*.88));
      }`}),l=new n(s,c);return l.name=`coastal-motes`,l.frustumCulled=!1,l.renderOrder=6,l}function er(e,t){let n=new v,r=Zn(233),i=[],a=[];for(let e=0;e<(t?650:1700);e++){let e=r()*24,t=r()*13,n=r()*24;for(let r of[0,1,2])i.push(e,t,n),a.push(r)}n.setAttribute(`position`,new u(i,3)),n.setAttribute(`tail`,new u(a,1));let o=new M({uniforms:{clock:e,rain:W.rain},transparent:!0,depthWrite:!1,side:2,vertexShader:`uniform float clock;attribute float tail;varying float opacity;
      void main(){
        vec3 span=vec3(24.,13.,24.);
        vec3 p=mod(position+vec3(clock*1.2,-clock*10.,0.)-cameraPosition,span)-span*.5;
        float d=length(p);
        vec4 eye=viewMatrix*vec4(p+cameraPosition,1.);
        eye.xy+=tail>1.5?vec2(-.034,.26):vec2((tail-.5)*.012,0.);
        opacity= smoothstep(1.,4.,d)*(1.-smoothstep(9.,12.,d))*(tail>1.5?0.:.58);
        gl_Position=projectionMatrix*eye;
      }`,fragmentShader:`uniform float rain;varying float opacity;
      void main(){gl_FragColor=vec4(.82,.93,1.,rain*opacity);}`}),s=new I(n,o);return s.name=`passing-shower`,s.frustumCulled=!1,s.renderOrder=5,s.visible=!1,s}function tr(){let e=[],t=new xe,n=Zn(347);function r(n,r,i,a,o,s=0){let c=n.index?n.toNonIndexed():n;c!==n&&n.dispose(),c.rotateZ(s).translate(i,a,o).applyMatrix4(t.matrix);let l=new A(r),u=new Float32Array(c.getAttribute(`position`).count*3);for(let e=0;e<u.length;e+=3)l.toArray(u,e);c.setAttribute(`color`,new z(u,3)),e.push(c)}for(let e of[-1,1]){t.position.set(121+e*3.36,4.32-e*.061,117.95+e*.075),t.rotation.y=e*.715,t.updateMatrix(),r(new B(3.31,.46,1.09),13081716,0,-.17,0),r(new B(3.37,.05,1.15),10056010,0,.034,0),r(new B(3.41,.108,1.19),16045219,0,.103,0),r(new B(3.18,.035,.96),5323814,0,.158,0);for(let e of[-1,1]){r(new B(3.24,.11,.026),2319730,0,-.055,.55*e);for(let t of[-1.47,-.72,0,.72,1.47])r(new B(.103,.103,.023),16569475,t,-.056,.564*e,Math.PI/4)}}for(let[e,n]of Oe.entries()){let[i,,a]=G[n.id].size;t.position.set(n.x,U(n.x,n.z).y,n.z),t.rotation.y=n.yaw,t.scale.fromArray(n.stretch).multiplyScalar(n.scale),t.updateMatrix();let o=[2.02,2.05,2.01,2.08][e],s=[2.38,2.38,2.41,2.82][e],c=[1407875,5470020,1795703,10831920][e];if(n.id!==`cottage-moss`)for(let e of[-1,1]){let t=i*.47,n=a*.421,o=-e*Math.atan2(n,t);r(new B(Math.hypot(t,n),.156,.46),6961444,e*t*.5,a*.932-n*.5,s-.224,o),r(new B(Math.hypot(t,n),.022,.11),14986850,e*t*.5,a*.931-n*.5,s-.03,o);for(let i of[.31,.57,.86])r(new B(.125,.125,.135),14197592,e*t*i,a*.932-n*i,s-.01,Math.PI*.25)}if(e===2){t.scale.multiplyScalar(.64),t.updateMatrix();let e=1.69/.64,n=a*.48/.64,i=o/.64;r(new B(.14,.66,.17),5649954,e,n-.21,i+.05),r(new B(.11,.115,.8),5780257,e,n,i+.38),r(new ce(.088,8,6),16366154,e,n,i+.806);let s=i+.712;r(new B(.96,.067,.082),6832171,e,n-.04,s);for(let t of[-1,1])r(new B(.036,.3,.037),14260814,e+t*.29,n-.17,s),r(new B(.076,.076,.1),16172400,e+t*.455,n-.04,s,Math.PI/4);r(new B(.85,.9,.095),5715496,e,n-.685,s),r(new B(.802,.85,.108),15711598,e,n-.685,s),r(new B(.744,.79,.12),c,e,n-.685,s);for(let t of[-1,1])r(new B(.07,.07,.16),16766584,e+t*.262,n-.69,s,Math.PI/4),r(new B(.48,.022,.15),16763509,e,n-.69+t*.307,s);r(new B(.275,.275,.145),16768657,e,n-.69,s,Math.PI/4),r(new B(.14,.14,.151),c,e,n-.69,s,Math.PI/4)}t.scale.setScalar(1);let l=G[n.id].size[1]*n.scale*n.stretch[2]*.5,[u,d]=ze(n,-2.62,l+1.33);t.position.set(u,U(u,d).y,d),t.rotation.y=n.yaw,t.updateMatrix();let f=[1473930,3507798,13062707,2976141][e];r(new B(.15,1.15,.16),8999468,0,.49,0),r(new B(.68,.46,.5),f,0,1.12,0);for(let e of[-1,1])r(new B(.51,.075,.62),5783091,e*.205,1.4,0,-e*.36);r(new B(.48,.105,.028),16764264,0,1.24,.26),r(new B(.405,.054,.04),3417148,0,1.24,.267),r(new B(.13,.13,.04),16768901,0,1.03,.26,Math.PI/4)}for(let[e,i]of ke.filter(e=>e.id===`market-stall`).entries()){let a=e%2?1:-1,o=i.x+a*1.04*Math.cos(i.yaw)+1.12*Math.sin(i.yaw),s=i.z-a*1.04*Math.sin(i.yaw)+1.12*Math.cos(i.yaw);t.position.set(o,U(o,s).y,s),t.rotation.y=i.yaw+.09*a,t.updateMatrix(),r(new B(.82,.34,.53),8210476,0,.175,0);for(let e of[.12,.29])r(new B(.87,.13,.56),12548418,0,e,0);for(let e of[-1,1])r(new B(.065,.42,.61),7684904,e*.395,.21,0);for(let t=0;t<12;t++){let i=[15025184,16756004,10078526][e%3];r(new te(.111),i,(t%4-1.5)*.18,.37+n()*.09,(Math.floor(t/4)-1)*.17)}}let i=[[52.6,57.4],[54.4,68.4],[73,68.2],[74.6,57.2],[63.6,44]],a=[15227463,16236872,3973288,16774100,15239236,5809774],o=[[0,1],[1,2],[2,3],[3,4],[4,0],[0,3],[1,4]];t.position.set(0,0,0),t.rotation.set(0,0,0),t.scale.setScalar(1),t.updateMatrix();for(let[e,[n,s]]of o.entries()){let[o,c]=i[n],[l,u]=i[s],d=U(o,c).y+4.25,f=U(l,u).y+4.25,p=l-o,m=u-c,h=Math.hypot(p,m),g=Math.atan2(p,m),_=Math.max(8,Math.floor(h/1.12));for(let n=1;n<_;n++){let i=n/_,s=4*i*(1-i)*Math.min(1.35,h*.075),l=o+p*i,u=c+m*i,v=d+(f-d)*i-s;t.position.set(l,v,u),t.rotation.set(0,g+Math.PI/2,0),t.scale.setScalar(1),t.updateMatrix(),r(new B(h/_+.05,.028,.028),7031346,0,.17,0),r(new N(.17,.36,3),a[(n+e*2)%a.length],0,-.02,0,Math.PI)}}for(let[e,[n,i,a]]of[[54.2,52.8,.4],[76.2,52.2,-.3],[79.4,58.6,.8],[51.8,63.2,-.6],[68.6,43.8,.2],[58.4,45.2,-.4],[136.4,234.5,.2],[155.8,234.5,-.4],[135.2,250.8,.7],[156.6,251.2,-.5],[140.4,256.8,.3],[151.6,256.8,-.3]].entries()){let o=U(n,i).y;t.position.set(n,o,i),t.rotation.set(0,a,0),t.scale.setScalar(1),t.updateMatrix(),r(new H(.31,.29,.82,10),9393712,0,.41,0);for(let e of[.18,.64])r(new H(.325,.325,.055,10),4735818,0,e,0);if(e%2==0){r(new B(.64,.46,.52),12088896,.52,.23,.14),r(new B(.68,.07,.56),8145192,.52,.45,.14);for(let t=0;t<5;t++)r(new te(.11),e%4==0?16096552:14239794,.36+t*.08,.5,.06+t%2*.14)}else r(new H(.17,.26,.68,10),13200708,-.44,.34,.18),r(new H(.21,.15,.16,10),11556918,-.44,.72,.18),r(new H(.16,.16,.05,10),5912098,-.44,.78,.18)}for(let[e,n,i]of[[71.8,63.2,14510917],[57.2,65.6,3116697],[80.2,64.2,15114556],[138.2,248.8,3116697],[153.8,248.8,14510917]]){let a=U(e,n).y;t.position.set(e,a,n),t.rotation.set(0,e*.7,0),t.scale.setScalar(1),t.updateMatrix(),r(new H(.08,.11,.76,8),7029029,0,.38,0),r(new H(.68,.64,.08,12),12880722,0,.78,0);for(let e of[-1,1])r(new H(.22,.2,.07,8),11893570,e*.92,.48,.12*e),r(new H(.06,.09,.46,6),7029029,e*.92,.23,.12*e);r(new H(.045,.045,2.45,8),8146477,0,1.25,0),r(new N(1.48,.52,10),i,0,2.52,0),r(new N(1.52,.14,10),16774364,0,2.24,0),r(new H(.19,.13,.1,8),10379060,.18,.87,.1),r(new te(.085),16229418,.15,.94,.08),r(new te(.08),14702648,.23,.94,.13)}for(let[e,n]of[183.5,189.5,195.5,201.5,206.5].entries()){let i=Math.max(1.8,U(146,n).y),a=e===0||e===4;for(let e of[-1,1])t.position.set(146+e*2.72,i,n),t.rotation.set(0,0,0),t.scale.setScalar(1),t.updateMatrix(),r(new B(a?.78:.56,a?2.6:3.2,a?1.15:.68),13285790,0,-1.05,0),r(new B(a?.9:.66,.18,a?1.26:.78),15391682,0,.22,0),a?(r(new B(.64,1.15,.64),14470064,0,.85,0),r(new B(.76,.14,.76),15918024,0,1.46,0),r(new H(.22,.16,.36,6),16770980,0,1.74,0),r(new N(.32,.28,6),2514022,0,2.04,0)):(r(new H(.11,.13,1.45,8),7226151,0,1.02,0),r(new H(.2,.14,.28,6),16573082,0,1.86,0),r(new N(.27,.22,6),2709858,0,2.08,0))}for(let[e,n,i]of[[76.4,69.2,.42],[146,231.2,0]]){let a=U(e,n).y;t.position.set(e,a,n),t.rotation.set(0,i,0),t.scale.setScalar(1),t.updateMatrix();for(let e of[-1,1])r(new B(.52,.62,.52),14469808,e*2.65,.31,0),r(new B(.6,.1,.6),15918024,e*2.65,.64,0),r(new B(.22,3.15,.22),7291686,e*2.65,2.2,0),r(new B(.14,1.05,.16),8145964,e*2.22,3.38,0,e*.72);r(new B(5.95,.22,.26),6634274,0,3.84,0),r(new B(5.65,.12,.16),9197362,0,4.04,0);for(let e=-4;e<=4;e++)if(r(new B(.1,.12,.92),8014378,e*.64,4.08,0),Math.abs(e)%2==0){let t=e%4==0?5020238:6992710;r(new B(.52,.22,.46),t,e*.64,4.16,(e%3-1)*.18,.22),r(new B(.3,.36,.26),3900492,e*.64+.15,3.88,e%2?.22:-.22,-.18),e!==0&&r(new te(.13),e%4==0?16756420:16770186,e*.64-.12,4.12,.22)}}let s=se(e,!1);for(let t of e)t.dispose();let c=new R({vertexColors:!0}),l=new I(s,c);return l.name=`mail-and-market`,l.castShadow=l.receiveShadow=!0,l}function nr(e){let t=new f,r=Zn(723),i={value:1};t.userData.fade=i,t.position.set(Ae.x,Ae.y+3.02,Ae.z);let a=new I(new s(11.5,11.5),new M({transparent:!0,depthWrite:!1,side:2,uniforms:{clock:e,fade:i},vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 p;uniform float clock,fade;
      void main(){
        float r=length(p),angle=atan(p.y,p.x);
        float arc=1.-smoothstep(.003,.011,abs(r-.796));
        float inner=1.-smoothstep(.002,.007,abs(r-.752));
        float ticks=smoothstep(.982,.996,cos(angle*36.+clock*.23));
        float stars=smoothstep(.994,.999,cos(angle*8.))*(1.-smoothstep(.02,.069,abs(r-.796)));
        float line=stars+(arc*.56+inner*.31+ticks*.7*(1.-smoothstep(.01,.047,abs(r-.778))))*smoothstep(-.18,.24,cos(angle*4.+.5));
        float aura=(1.-smoothstep(.20,.96,r))*.33;
        gl_FragColor=vec4(1.,.83,.35,min(1.,line+aura)*fade);
        #include <colorspace_fragment>
      }`}));a.position.z=-.92,t.add(a);let o=new v,c=[];for(let e=0;e<52;e++){let e=r()*6.283,t=2.55+r()*2.6;c.push(Math.cos(e)*t,Math.sin(e)*t*.85,r()*3-1.5)}o.setAttribute(`position`,new u(c,3));let l=new n(o,new M({transparent:!0,depthWrite:!1,uniforms:{clock:e,fade:i},vertexShader:`uniform float clock;varying float pulse;
      void main(){
        float phase=position.x*8.+clock*1.4;
        pulse=pow(.5+.5*sin(phase),3.);
        vec4 mv=modelViewMatrix*vec4(position+vec3(.11*cos(phase),.24*sin(phase*.7),0.),1.);
        gl_Position=projectionMatrix*mv;gl_PointSize=clamp((65.+310.*pulse)/max(1.,-mv.z),1.,28.);
      }`,fragmentShader:`uniform float fade;varying float pulse; void main(){
      vec2 p=abs(gl_PointCoord-.5);
      float r=sqrt(p.x)+sqrt(p.y);
      gl_FragColor=vec4(1.,.93,.55,(1.-smoothstep(.25,.74,r))*(.34+.66*pulse)*fade);
      #include <colorspace_fragment>
    }`}));return t.add(l),t}function rr(e){return()=>(e=e*16807%2147483647)/2147483647}function ir(e,t){let n=t?10:18,r=[],i=[],a=[],o=new A,s=(e,t,n,a)=>(r.push(e,t,n),o.setHex(a),i.push(o.r,o.g,o.b),r.length/3-1),c=s(0,.02,.36,15902276),l=s(0,-.04,.1,16777215),d=s(0,.07,.04,16054268),f=s(-.11,.02,-.34,14673648),p=s(.11,.02,-.34,14673648),m=s(-.08,.03,.06,16317439),h=s(.08,.03,.06,16317439);a.push(c,l,m,c,h,l,c,d,h,c,m,d),a.push(d,f,m,d,h,p,d,p,f,l,f,p);for(let e of[-1,1]){let t=e<0?m:h,n=s(e*.44,.06,.12,16054527),r=s(e*.4,.03,-.1,14213870),i=s(e*.88,-.02,-.14,6057605),o=e<0?f:p;e<0?a.push(t,n,r,t,r,o,n,i,r):a.push(t,r,n,t,o,r,n,r,i)}let g=new le;g.setAttribute(`position`,new u(r,3)),g.setAttribute(`color`,new u(i,3)),g.setIndex(a),g.computeVertexNormals();let _=[[122,92,34,24],[198,96,26,20],[66,118,28,22],[148,232,30,26],[172,48,22,28]],v=rr(3109),y=new Float32Array(n*4),b=new Float32Array(n*4);for(let e=0;e<n;e++){let[t,n,r,i]=_[e%_.length];y.set([t+(v()-.5)*18,n+(v()-.5)*18,r*(.72+v()*.55),i+v()*14],e*4);let a=e%2?1:-1;b.set([a*(.14+v()*.11),v()*6.283,.92+v()*.42,v()*6.283],e*4)}g.setAttribute(`orbitA`,new he(y,4)),g.setAttribute(`orbitB`,new he(b,4)),g.instanceCount=n;let x=new M({uniforms:{clock:e,dusk:W.dusk,dark:W.dark,rain:W.rain},side:2,vertexShader:`
      attribute vec4 orbitA, orbitB;
      attribute vec3 color;
      uniform float clock;
      varying vec3 vCol;
      varying float vLit;
      void main() {
        float ang = orbitB.y + clock * orbitB.x;
        float ca = cos(ang), sa = sin(ang);
        float bob = sin(ang * 2.0 + orbitB.w) * 1.4;
        vec3 center = vec3(orbitA.x + ca * orbitA.z, orbitA.w + bob, orbitA.y + sa * orbitA.z);
        // Glide periodically, then flap briskly — authentic coastal gull rhythm!
        float glideMask = smoothstep(-0.15, 0.55, sin(clock * 0.55 + orbitB.w));
        float flap = sin(clock * 7.8 + orbitB.w * 2.1) * glideMask * 0.34 - (1.0 - glideMask) * 0.08;
        vec3 p = position * orbitB.z;
        float span = abs(position.x);
        p.y += flap * span * span * 1.55;
        // Bank gracefully into the turn.
        float bank = -sign(orbitB.x) * 0.28;
        float cb = cos(bank), sb = sin(bank);
        p.xy = vec2(p.x * cb - p.y * sb, p.x * sb + p.y * cb);
        // Align nose (+Z) with orbit tangent.
        vec2 fwd = normalize(vec2(-sa * sign(orbitB.x), ca * sign(orbitB.x)));
        vec2 right = vec2(fwd.y, -fwd.x);
        vec3 world = center + vec3(right.x * p.x + fwd.x * p.z, p.y, right.y * p.x + fwd.y * p.z);
        vCol = color;
        vLit = 0.65 + 0.35 * smoothstep(-0.2, 0.6, normal.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,fragmentShader:`
      uniform float dusk, dark, rain;
      varying vec3 vCol;
      varying float vLit;
      void main() {
        vec3 dayC = vCol * mix(vec3(0.76, 0.86, 1.05), vec3(1.18, 1.12, 1.02), vLit);
        vec3 duskC = vCol * mix(vec3(0.56, 0.42, 0.68), vec3(1.38, 0.86, 0.56), vLit);
        vec3 nightC = vCol * vec3(0.18, 0.28, 0.48) * vLit;
        vec3 c = mix(dayC, duskC, dusk);
        c = mix(c, vec3(0.55, 0.64, 0.74) * vLit, rain * 0.6);
        c = mix(c, nightC, dark);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),S=new I(g,x);return S.name=`coastal-seagulls`,S.frustumCulled=!1,S}function ar(e,t){let n=ke.filter(e=>e.id===`pink-tree`||e.id===`gold-tree`),r=t?3:6,i=Math.min(t?110:260,n.length*r),a=rr(7411),o=new v;o.setAttribute(`position`,new u([0,.055,0,-.042,0,.012,0,-.055,0,.042,0,-.012],3)),o.setIndex([0,1,2,0,2,3]);let s=new le;s.setAttribute(`position`,o.getAttribute(`position`)),s.setIndex(o.getIndex()),o.dispose();let c=new Float32Array(i*4),l=new Float32Array(i*4);for(let e=0;e<i;e++){let t=n[e%n.length],r=U(t.x,t.z).y,i=.6+a()*3.4,o=a()*6.283;c.set([t.x+Math.cos(o)*i,r+.35,t.z+Math.sin(o)*i,3.6+a()*2.8],e*4),l.set([a()*6.283,.14+a()*.11,+(t.id===`gold-tree`),.85+a()*.65],e*4)}s.setAttribute(`home`,new he(c,4)),s.setAttribute(`meta`,new he(l,4)),s.instanceCount=i;let d=new M({uniforms:{clock:e,dusk:W.dusk,dark:W.dark,rain:W.rain},transparent:!0,depthWrite:!1,side:2,vertexShader:`
      attribute vec4 home, meta;
      uniform float clock;
      varying float vKind, vAlpha, vShimmer;
      void main() {
        float life = fract(meta.x * 0.159 + clock * meta.y);
        float y = home.y + (1.0 - life) * home.w;
        float sway = clock * 1.4 + meta.x * 3.1;
        vec3 center = vec3(
          home.x + sin(sway) * 0.95 + life * 2.4,
          y,
          home.z + cos(sway * 0.82) * 0.85 + life * 0.9
        );
        float dist = distance(cameraPosition, center);
        float vis = (1.0 - smoothstep(26.0, 48.0, dist)) * smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.84, 1.0, life));
        // Tumbling 3D flutter rotation.
        float rx = clock * 2.6 + meta.x * 5.0;
        float ry = clock * 1.9 + meta.x * 3.7;
        vec3 p = position * meta.w * step(0.01, vis);
        float cx = cos(rx), sx = sin(rx), cy = cos(ry), sy = sin(ry);
        p.yz = vec2(p.y * cx - p.z * sx, p.y * sx + p.z * cx);
        p.xz = vec2(p.x * cy - p.z * sy, p.x * sy + p.z * cy);
        vKind = meta.z;
        vAlpha = vis * 0.92;
        vShimmer = 0.5 + 0.5 * sin(rx);
        gl_Position = projectionMatrix * viewMatrix * vec4(center + p, 1.0);
      }`,fragmentShader:`
      uniform float dusk, dark, rain;
      varying float vKind, vAlpha, vShimmer;
      void main() {
        if (vAlpha < 0.02) discard;
        vec3 pink = mix(vec3(1.0, 0.72, 0.82), vec3(1.15, 0.92, 0.96), vShimmer);
        vec3 gold = mix(vec3(0.98, 0.66, 0.18), vec3(1.18, 0.92, 0.42), vShimmer);
        vec3 col = mix(pink, gold, vKind);
        col = mix(col, col * vec3(1.18, 0.76, 0.64), dusk);
        col = mix(col, col * vec3(0.32, 0.44, 0.70), dark);
        gl_FragColor = vec4(col, vAlpha * (1.0 - rain * 0.8));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),f=new I(s,d);return f.name=`falling-petals`,f.frustumCulled=!1,f.renderOrder=5,f}function or(e){let t=[];for(let e of Oe){let n=U(e.x,e.z).y+5.8*e.scale*e.stretch[1],r=Math.cos(e.yaw),i=Math.sin(e.yaw);t.push([e.x+r*1.9,n,e.z-i*1.9])}t.push([138.1,U(138.1,225.4).y+9.4,225.4]),t.push([153.9,U(153.9,219.2).y+9.2,219.2]);let n=t.length*7,r=new s(1,1),i=new le;i.setAttribute(`position`,r.getAttribute(`position`)),i.setAttribute(`uv`,r.getAttribute(`uv`)),i.setIndex(r.getIndex()),r.dispose();let a=new Float32Array(n*4);for(let e=0;e<t.length;e++){let[n,r,i]=t[e];for(let t=0;t<7;t++)a.set([n,r,i,t/7+e*.17],(e*7+t)*4)}i.setAttribute(`origin`,new he(a,4)),i.instanceCount=n;let o=new M({uniforms:{clock:e,dusk:W.dusk,dark:W.dark,rain:W.rain},transparent:!0,depthWrite:!1,vertexShader:`
      attribute vec4 origin;
      uniform float clock;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        float life = fract(origin.w + clock * 0.085);
        vec3 center = origin.xyz + vec3(
          life * 3.1 + sin(life * 5.0 + origin.w * 6.28) * 0.55,
          life * 6.4,
          life * 1.1 + cos(life * 4.2 + origin.w * 6.28) * 0.42
        );
        float size = mix(0.68, 2.75, pow(life, 0.78));
        vec4 mv = viewMatrix * vec4(center, 1.0);
        mv.xy += position.xy * size;
        vUv = uv;
        float distFade = 1.0 - smoothstep(65.0, 145.0, -mv.z);
        vAlpha = smoothstep(0.0, 0.14, life) * (1.0 - smoothstep(0.50, 1.0, life)) * 0.36 * distFade;
        gl_Position = projectionMatrix * mv;
      }`,fragmentShader:`
      uniform float dusk, dark, rain;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float puff = pow(1.0 - r * r, 2.2);
        vec3 col = mix(vec3(0.96, 0.97, 1.0), vec3(1.12, 0.78, 0.62), dusk);
        col = mix(col, vec3(0.24, 0.32, 0.52), dark);
        gl_FragColor = vec4(col, vAlpha * puff * (1.0 - rain * 0.5));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),c=new I(i,o);return c.name=`chimney-smoke`,c.frustumCulled=!1,c.renderOrder=4,c}function sr(e,t){let n=[[Ae.x,Ae.y+4,Ae.z,1.25],[164,10,56,1.1],[126,4,148,.95],[52,4,86,.9],[146,5,240,1],[66,6,54,.88]],r=t?n.slice(0,4):n,i=r.length*2,a=new s(1,1),o=new le;o.setAttribute(`position`,a.getAttribute(`position`)),o.setAttribute(`uv`,a.getAttribute(`uv`)),o.setIndex(a.getIndex()),a.dispose();let c=new Float32Array(i*4),l=new Float32Array(i*4);for(let e=0;e<r.length;e++){let[t,n,i,a]=r[e];for(let r=0;r<2;r++){let o=e*2+r;c.set([t+(r-.5)*5.2,n+14.5*a,i+(r-.5)*2.8,a],o*4),l.set([r*1.15+e*.7,e*1.9+r*2.7,(11.5+r*3.2)*a,(34+r*6)*a],o*4)}}o.setAttribute(`beamA`,new he(c,4)),o.setAttribute(`beamB`,new he(l,4)),o.instanceCount=i;let u=new M({uniforms:{clock:e,dusk:W.dusk,dark:W.dark,rain:W.rain},transparent:!0,depthWrite:!1,side:2,blending:2,vertexShader:`
      attribute vec4 beamA, beamB;
      uniform float clock, dusk;
      varying vec2 vUv;
      varying float vFade, vPhase;
      void main() {
        // Align ray axis with scene directional sun vector (tilts lower & more dramatic at dusk!).
        vec3 sunAxis = normalize(vec3(-0.63, mix(0.73, 0.34, dusk), 0.295));
        vec3 center = beamA.xyz;
        vec3 toCam = normalize(cameraPosition - center);
        // Cylindrical billboard around the sun ray axis so the shaft stays volumetric from any orbit angle!
        vec3 side = normalize(cross(sunAxis, toCam));
        vec3 world = center + side * (position.x * beamB.z) + sunAxis * (position.y * beamB.w);
        vUv = uv;
        vPhase = beamB.y;
        float dist = distance(cameraPosition, center);
        // Fade gracefully when too close, too far, or looking straight down from aerial overview.
        float distMask = smoothstep(7.0, 20.0, dist) * (1.0 - smoothstep(95.0, 175.0, dist));
        float elevMask = 1.0 - smoothstep(28.0, 52.0, cameraPosition.y);
        // Stronger when looking roughly toward the sun direction (authentic forward-scatter Tyndall feel).
        vec3 viewDir = normalize(center - cameraPosition);
        float sunAlign = 0.55 + 0.45 * pow(max(0.0, dot(viewDir, sunAxis)), 1.5);
        vFade = distMask * elevMask * sunAlign;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,fragmentShader:`
      uniform float clock, dusk, dark, rain;
      varying vec2 vUv;
      varying float vFade, vPhase;
      void main() {
        // Soft Gaussian lateral falloff + gentle internal streaming streaks + smooth top/bottom feather.
        float x = abs(vUv.x * 2.0 - 1.0);
        float across = pow(max(0.0, 1.0 - x * x), 2.3);
        float streak = 0.70 + 0.30 * sin(vUv.x * 16.0 + vPhase + sin(clock * 0.28 + vPhase) * 1.4);
        float along = smoothstep(0.0, 0.36, vUv.y) * (1.0 - smoothstep(0.66, 1.0, vUv.y));
        float pulse = 0.86 + 0.14 * sin(clock * 0.45 + vPhase * 1.7);

        vec3 dayCol = vec3(1.0, 0.96, 0.78);
        vec3 duskCol = vec3(1.18, 0.76, 0.42);
        vec3 nightCol = vec3(0.45, 0.70, 1.15);
        vec3 col = mix(dayCol, duskCol, dusk);
        col = mix(col, nightCol, dark);

        float strength = mix(0.11, 0.19, dusk);
        strength = mix(strength, 0.075, dark);
        float alpha = across * streak * along * pulse * vFade * strength * (1.0 - rain * 0.92);
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }`}),d=new I(o,u);return d.name=`genshin-sunbeams`,d.frustumCulled=!1,d.renderOrder=6,d}function cr(){let e={value:0},t=(t=0)=>({...l.clone(Se.fog),clock:e,impact:{value:t}}),r=(e,n)=>new M({name:e?`Aerated falling water`:`Deep pools and shallows`,defines:e?{FALLING_WATER:1}:{},uniforms:t(n),side:2,fog:!0,vertexShader:`
      #include <common>
      #include <fog_pars_vertex>
      varying vec2 channel;
      varying vec3 worldPoint;
      varying vec3 surfaceNormal;
      void main() {
        channel=uv;
        worldPoint=(modelMatrix*vec4(position,1.)).xyz;
        surfaceNormal=inverseTransformDirection(normalMatrix*normal,viewMatrix);
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,fragmentShader:`
      #include <common>
      #include <fog_pars_fragment>
      uniform float clock;
      uniform float impact;
      varying vec2 channel;
      varying vec3 worldPoint;
      varying vec3 surfaceNormal;

      float hash(vec2 p) {
        vec3 h=fract(vec3(p.xyx)*.1031);
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float field(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }

      void main() {
        float across=channel.x;
        float down=channel.y;
        float bank=abs(2.*across-1.);
        float centre=1.-bank*bank;
        vec2 site=worldPoint.xz;
        vec3 n=normalize(surfaceNormal)*(gl_FrontFacing?1.:-1.);
        vec3 eye=normalize(cameraPosition-worldPoint);
        vec3 light=normalize(vec3(-.45,.81,.37));

        // Warped waves reflect the sky at grazing angles and reveal a
        // limestone bed through the thin water along the banks.
        float current=field(site*1.4+vec2(.23,-.40)*clock);
        float swell=dot(site,vec2(8.4,16.1))-3.7*clock+current*3.7;
        float capillary=dot(site,vec2(-18.3,10.7))+4.8*clock+current*4.1;
        vec2 waviness=.021*cos(swell)*vec2(.51,.87)+.012*cos(capillary)*vec2(-.87,.49);
        vec3 waveN=normalize(n+vec3(waviness.x,0.,waviness.y));
        float fresnel=.024+.77*pow(1.-clamp(dot(waveN,eye),0.,1.),4.8);
        vec3 sky=mix(vec3(.30,.49,.50),vec3(.51,.68,.72),
                     smoothstep(.025,.9,reflect(-eye,waveN).y));
        float sunGlint=pow(max(0.,dot(waveN,normalize(light+eye))),106.);
        sunGlint*=.32+.68*field(site*5.+vec2(.12,-.36)*clock);
        float lightBend=dot(site,vec2(23.,9.))-2.2*clock+
          6.*field(site*2.1+vec2(.21,-.32)*clock);
        float caustic=pow(.5+.5*sin(lightBend),8.)*
          smoothstep(.31,.68,field(site*4.7+vec2(-.16,.14)*clock));
        float shallows=smoothstep(.40,1.02,bank);
        vec3 bed=mix(vec3(.20,.20,.132),vec3(.31,.32,.221),field(site*4.));
        bed+=vec3(.11,.13,.093)*caustic;
        vec3 body=mix(vec3(.012,.082,.099),vec3(.020,.143,.143),.24+current*.58);
        vec3 pool=mix(body,bed,shallows*.57)*mix(.76,1.,smoothstep(.81,.99,bank));
        pool=mix(pool,sky,fresnel)+vec3(.88,.83,.71)*sunGlint*.25;

        // Broken rings and pockets of bubbles share world-space coordinates
        // across each impact seam, then dissipate into the receiving pool.
        float churn=field(vec2(site.x*9.+site.y*2.,site.y*12.-clock*3.2));
        float grains=field(vec2(site.x*34.,site.y*26.-clock*6.8));
        float lace=smoothstep(.39,.77,churn*.73+grains*.27);
        vec3 foam=vec3(.77,.86,.79);
        float strike=centre*lace;
        vec3 splash=mix(pool,foam,strike*.86);
        #ifdef FALLING_WATER
        // Travel time grows more slowly as the sheet accelerates. Fine
        // streaks outpace the wide ribs while darker ribbons separate them.
        float travel=6.2*sqrt(.16+down*1.27);
        float shift=clock*4.25;
        float wavering=field(vec2(across*9.+worldPoint.y*.21,travel*.37-shift*.33));
        float ribbons=field(vec2(across*27.+wavering*1.8,travel-shift));
        float threads=field(vec2(across*86.+wavering*3.2,travel*2.9-shift*3.4));
        float breaks=field(vec2(across*53.+ribbons,travel*4.4-shift*4.8));
        float aeration=smoothstep(.40,.82,ribbons*.49+threads*.27+breaks*.11+wavering*.15);
        float entrained=smoothstep(.18,.88,down)*.18;
        float whiteWater=aeration*(.62+entrained)+.08*entrained;
        vec3 glass=mix(vec3(.033,.175,.184),vec3(.119,.357,.337),.39*ribbons+.48*fresnel);
        float microGlint=pow(threads,5.)*smoothstep(.49,.79,ribbons);
        vec3 sheet=mix(glass,foam,whiteWater)+vec3(.15,.19,.18)*microGlint;
        vec3 color=mix(pool,sheet,smoothstep(.045,.25,down));
        color=mix(color,splash,smoothstep(.72,1.,down));
        #else
        float radial=length(vec2((across-.5)*1.24,down*.86));
        float rings=pow(.5+.5*sin(radial*47.-clock*8.2+churn*2.2),6.);
        float drift=exp(-down*4.6)*impact;
        float trailing=strike*.86+rings*centre*.12*sin(3.14159*down);
        vec3 color=mix(pool,foam,trailing*drift);
        #endif
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `}),i=()=>new M({name:`Sunlit cascade spray`,uniforms:t(),transparent:!0,depthWrite:!1,fog:!0,vertexShader:`
      #include <common>
      #include <fog_pars_vertex>
      uniform float clock;
      attribute vec3 launch;
      varying float coverage;
      varying float seed;
      void main() {
        seed=launch.x;
        float life=.46+.32*launch.y;
        float age=fract(clock/life+launch.z)*life;
        vec3 p=position;
        p.x+=(seed-.5)*age*.86;
        p.y+=.035+age*(.63+.87*launch.y)-age*age*1.65;
        p.z+=age*(.13+.47*seed);
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mvPosition;
        float size=.026+.048*seed+age*.10;
        gl_PointSize=clamp(760.*size/max(1.,-mvPosition.z),1.,18.);
        coverage=smoothstep(0.,.06,age)*(1.-smoothstep(life*.35,life,age));
        #include <fog_vertex>
      }
    `,fragmentShader:`
      #include <common>
      #include <fog_pars_fragment>
      varying float coverage;
      varying float seed;
      void main() {
        vec2 p=2.*gl_PointCoord-1.;
        float radius=length(p*vec2(1.15,1.));
        float opacity=exp(-4.4*radius*radius)*(1.-smoothstep(.64,1.,radius));
        gl_FragColor=vec4(.79,.89,.85,coverage*opacity*(.23+.33*seed));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `}),a,o,s,c;function d(e){let t=e.geometry.getAttribute(`uv`),r=e.geometry.getAttribute(`position`),a=[];for(let e=0;e<t.count;e++){let n=t.getX(e);t.getY(e)>.998&&n>.13&&n<.87&&a.push(e)}if(!a.length)return;let o=[],s=[];for(let[e,t]of a.entries())o.push(r.getX(t),r.getY(t),r.getZ(t)),s.push(e*17%31/31,(e*11+7)%29/29,(e*13+9)%23/23);let l=new v;l.setAttribute(`position`,new u(o,3)),l.setAttribute(`launch`,new u(s,3)),l.computeBoundingSphere(),l.boundingSphere.radius+=1;let d=new n(l,c??=i());d.name=`cascade-spray`,e.add(d)}function f(e){let t=[];e.traverse(e=>{if(e instanceof I){if(e.name.startsWith(`cascade-water-drop-`))e.material=a??=r(!0,0),t.push(e);else if(e.name===`cascade-water-pool-source`)e.material=s??=r(!1,0);else if(e.name.startsWith(`cascade-water-pool-`))e.material=o??=r(!1,1);else return;e.castShadow=!1,e.receiveShadow=!1}});for(let e of t)d(e)}return{clock:e,dress:f}}var lr=`/pet/assets/harbour-color-D3C_hk9W.webp`,ur=`/pet/assets/harbour-orm-BtKHkJpG.webp`,dr=`data:image/webp;base64,UklGRvgDAABXRUJQVlA4IOwDAADwOwCdASoAAgABPj0ei0UiIaEQb1RoIAPEtLdsnUzbEDfudblAfgB+f43XPKfwDos9Mr3f+3W4fSrGM/QTWgeokG68DLXYZoTPvprYIBS4ndjkB3seV5q1jHiMvT8OhJuxrt4AVAxEBDEF8/T0lrsL7Z7P/eKDr8glT5VlPB6iaSMeI0kY8RX4UEGIzIOpRBCvtQ/Q1/0dbtTUebuyHiGbmqjSRjxGkjHiNJFV1InKKp5MQoGeEw4PX0JVYcJsoQQuOvQvcOMqjjHbflk0d7HleayXYWlAeioyzWMdPqBKLXnQ1CPVVFebEIk7RbGH33P85ibCntbrJTh/72PK80CEjv5SWkD1Ey/heugdWoTfJj+uWIf886jbY8Zu4gVbDA3ex5Xmw3Ti6lAeoJZoEGVM6DxFP5FX43vgYAantXbkEVzaxjxGlHuv8RpIx1ZnanLXmg0iMsPtxk13vdJOpnqbVFQcUx4jV0Y+ZJuN2sE+ggotI858edjNJGPEZaCnlJW3O6vNWsY8RpIx4jSRjxGkjHiNJGPEaSMeI0kY8RpIx4jSRjxGkjHiNJGPEaSMeI0kY8RpIx4jSRjxGkjHiNJGPEaSMeI0kY8RpIx4jSRjxGkjHiNJGPEaSMeI0kY8RpIx4jSRjxGjYAD+/+N3w8VUQGvtGnf8wmS930Y5erUfwQUNKrWX5zTmW9FbLmsGEHBUPGUQ/J0Ra6lcxmEwp/q3fDcb0CDWy2qtEelmrQRITGwonT0L6bF2CFfPd/O9dr1Azgs2AGwbmhcUyT6zcdd9wQc1U5IKxYtWmfX+b33DOv3e2IbEL+gMGV1qKmsYVPQ9AIcOxJ5Zri+CQHOmC3lo8dj94gB2eT2OXmxggWfpjqjqVE4w4IUAsuYVNKJBrF6IAXmWxPX3dlezuJGxUXn/lDSeVJ1RceiumVsu1cOO+m+54TuhZWiN8uZlwACIFo3teQJWvF8u2+/pIK3Qy9xFhB2tGYFAYSHawACkcU99HdvjLogtZEJC+cRw7RG75CMb3S4z/78lv//3KEWwrH/9vAcjv/7esobofQCrMG65K3Ml1MnK7AjiqsQL8uKFyizM71JvqPrhhaJiN2HuR+IP4TvWrB8VJzo7FeGgs7MZkdJOnV1OAI9uUZAv2eFcvAHmM75TYGaNygevcaPn9/4b3TBttZSFdeyvcdURQIvse63PiWIZODRdcnJCWSz6MaK1LMjz9L9OmDVbqBO7x+pCkQ/QbWYqlbb5FwQ+UoDxzYOJXdBBgol8e6osgI+1v38brxn0bKLKk+dtFAh8BEYCIEAAAE7e4ioAAAAAAAAAAAAAAAAAAAAAAAAAAA==`,fr;function pr(){return fr??=(async()=>{let e=new ve,[t,n,r]=await Promise.all([lr,ur,dr].map(t=>e.loadAsync(t)));for(let e of[t,n,r])e.flipY=!1,e.anisotropy=8,e.minFilter=_,e.userData.sharedAtlas=!0;t.colorSpace=r.colorSpace=k;let i=new V({name:`HarbourAtlas`,map:t,vertexColors:!0,roughness:1,metalness:1,roughnessMap:n,metalnessMap:n,emissive:16777215,emissiveMap:r}),a=i.onBeforeCompile,o=i.customProgramCacheKey();return i.onBeforeCompile=(e,t)=>{a.call(i,e,t),e.uniforms.harbourDusk=W.dusk,e.uniforms.harbourDark=W.dark,e.uniforms.harbourRain=W.rain,e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform float harbourDusk,harbourDark,harbourRain;`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance*=clamp(harbourDark*1.32+harbourDusk*.78+harbourRain*.22,0.,1.35);`)},i.customProgramCacheKey=()=>o+`|harbour-time-glow`,i.addEventListener(`dispose`,()=>{fr=void 0}),i})().catch(e=>{throw fr=void 0,e}),fr}async function mr(e){let t=[];if(e.traverse(e=>{e instanceof I&&!Array.isArray(e.material)&&e.material.name===`HarbourAtlas`&&t.push(e)}),!t.length)return;let n=await pr();for(let e of t)e.material.dispose(),e.material=n}var hr=new Map;function gr(e){let t=hr.get(e);return t||(t=new V({color:e,roughness:.86}),hr.set(e,t)),t}var J=16768940,Y=8606268,_r=3365715,vr=5081485,yr=15188896,X=(e,t)=>new A(e).multiplyScalar(t).getHex();function br(e,t,n,r=0,i=0,a=0){let o=new I(t,gr(n));return o.position.set(r,i,a),o.castShadow=!0,o.receiveShadow=!0,e.add(o),o}function Z(e,t,n,r,i,a=0,o=r/2,s=0,c=.04){return br(e,new B(t,r,n),i,a,o,s)}function Q(e,t,n,r,i,a,o,s,c=0){let l=br(e,new te(1,Math.min(1,c)),i,a,o,s);return l.scale.set(t/2,r/2,n/2),l}function $(e,t,n,r,i,a=0,o=r/2,s=0,c=8){return br(e,new H(t,n,r,Math.min(16,c)),i,a,o,s)}function xr(e,t,n,i,a=8){return br(e,new x(new r(t),Math.min(10,a),n,5,!1),i)}function Sr(e,t,n,r,i,a,o,s=!1){let c=br(e,new T(t,n,6,18),r,i,a,o);return s&&(c.rotation.x=Math.PI/2),c}function Cr(e,t,n,r,i,a,o){return br(e,new y(t,{depth:n,bevelEnabled:!1,steps:1,curveSegments:8}),r,i,a,o-n/2)}function wr(e,t){let n=new m;return n.moveTo(-e/2,0),n.lineTo(e/2,0),n.lineTo(e/2,t-e/2),n.absarc(0,t-e/2,e/2,0,Math.PI),n.closePath(),n}function Tr(e,t,n,r,i,a){n>i&&$(e,i*.16,i*.16,n,7051068,t,n*.49,r,5);for(let o=0;o<5;o++){let s=o*Math.PI*2/5;Q(e,i,i,i*.56,a,t+Math.sin(s)*i*.56,n,r+Math.cos(s)*i*.56,0)}Q(e,i*.81,i*.8,i*.64,16305264,t,n+i*.11,r,0)}function Er(e,t,n,r,i){$(e,.12,.31,r*.62,Y,0,r*.31,0,9);let a=new f;a.name=`canopy`,e.add(a);for(let o=0;o<11;o++){let s=o*2.4,c=o===0?0:.14+o%3*.043,l=Math.cos(s)*t*c,u=Math.sin(s)*n*c,d=r*(.67+o%4*.065);o%3==0&&xr(e,[new j(0,r*.31,0),new j(l*.65,d*.82,u*.65),new j(l,d,u)],.085,Y,8),Q(a,t*(.44+o%3*.04),n*.52,r*.31,X(i,.83+o%5*.095),l,d,u,2)}for(let e=0;e<24;e++){let o=e*2.4,s=.29+.07*Math.sin(e*1.5),c=r*(.65+.25*(e*13%23)/23);Q(a,t*.112,n*.11,r*.092,X(i,.74+e%6*.12),Math.cos(o)*t*s,c,Math.sin(o)*n*s,1)}}function Dr(e,t,n,r,i){let a=new m;a.moveTo(-t/2,r*.59),a.quadraticCurveTo(-t*.28,r*.71,0,r),a.quadraticCurveTo(t*.27,r*.72,t/2,r*.59),a.lineTo(t/2,r*.54),a.lineTo(-t/2,r*.54),a.closePath(),Cr(e,a,n,i,0,0,0),Z(e,.14,n*1.02,.14,X(i,1.11),0,r+.04,0)}function Or(e,t,n,r,i,a){let o=n*.42,s=t*.4,c=a.startsWith(`market`)?X(i,1.22):a===`boathouse`?11850967:16045479;Z(e,t*.86,n*.86,r*.61,c,0,r*.32,0,.37),Z(e,t*.9,n*.91,.25,yr,0,.125,0,.12),Dr(e,t,n,r,i);for(let t of[-s,s])for(let n of[-o,o])Z(e,.2,.2,r*.58,Y,t,r*.34,n,.04);let l=Math.min(1.7,r*.41);Cr(e,wr(1.22,l+.15),.15,J,0,.14,o+.098),Cr(e,wr(1.02,l),.18,a===`cottage-teal`?4427392:11037506,0,.15,o+.18);for(let t=-1;t<=1;t++)Z(e,.028,.026,l*.73,X(Y,1.13),t*.22,l*.45,o+.29,.005);Q(e,.105,.1,.105,15842658,.32,.83,o+.3),Z(e,1.48,.55,.13,J,0,.09,o+.35,.06),$(e,.34,.34,.1,J,0,r*.73,o+.16).rotation.x=Math.PI/2,$(e,.26,.26,.12,vr,0,r*.73,o+.22).rotation.x=Math.PI/2;for(let n of[-1,1]){let a=n*t*.26;for(let t of[-o-.16,o+.16])Cr(e,wr(.85,1.05),.16,J,a,r*.27,t),Cr(e,wr(.66,.86),.18,vr,a,r*.28,t+Math.sign(t)*.06),Z(e,.065,.035,.78,J,a,r*.28+.38,t+Math.sign(t)*.18,.007),Z(e,.63,.035,.055,J,a,r*.28+.34,t+Math.sign(t)*.18,.007),Z(e,1.01,.38,.125,i,a,r*.26,t,.035);Z(e,.11,1.18,1.12,J,t*.435*n,r*.29,-.34,.03),Z(e,.12,.91,.9,vr,t*.44*n,r*.29,-.34,.035),Z(e,.04,.058,.95,J,n*t*.45,r*.29,-.34,.008)}if(Z(e,t*.65,.16,.23,Y,0,r*.52,-o-.13,.035),Z(e,.82,.8,r*.37,yr,t*.22,r*.75,-n*.27,.09),Z(e,1.02,.98,.2,J,t*.22,r*.93,-n*.27,.055),a===`boathouse`)for(let n=0;n<9;n++)Z(e,.32,1.31,.085,n%2==0?6269145:J,t*.18+(n-4)*.3,r*.4,o+.73).rotation.x=-.18}function kr(e,t,n,r,i){let a=br(e,new ce(t,16,10,0,Math.PI*2,0,Math.PI/2),i,0,r,0);a.scale.y=n/t,Sr(e,t,.073,14527320,0,r,0,!0),Q(e,.28,.28,.38,16107624,0,r+n+.1,0)}function Ar(e,t,n,r,i){let a=new m;a.moveTo(-n/2,r*.54),a.quadraticCurveTo(0,r*1.44,n/2,r*.54),a.lineTo(n/2,0),a.lineTo(n*.35,0),a.bezierCurveTo(n*.22,r*1.09,-n*.22,r*1.09,-n*.35,0),a.lineTo(-n/2,0),a.closePath();let o=Cr(e,a,t,i,0,0,0);o.rotation.y=-Math.PI/2;for(let a=0;a<Math.ceil(n/.63);a++){let o=(a/Math.ceil(n/.63)-.5)*n,s=r-.46*r*(o/(n/2))**2,c=Z(e,t,.57,.085,X(i,.89+a%4*.055),0,s,o);c.rotation.x=Math.atan(.92*r*o/(n/2)**2)}}function jr(e){let t=G[e],[n,r,i]=t.size,o=t.color,s=new f;switch(s.name=e,t.shape){case`cottage`:Or(s,n,r,i,o,e);break;case`leaf`:Er(s,n,r,i,o);break;case`pine`:{$(s,.11,.24,i*.84,Y);let e=new f;e.name=`canopy`,s.add(e);for(let t=0;t<4;t++){let r=n*(.5-t*.084),a=i*(.33+t*.14);$(e,0,r,i*.4,X(o,.75+t*.135),0,a,0,13);for(let n=0;n<9;n++){let s=n*Math.PI*2/9+t*.45;Q(e,r*.95,r*.96,i*.146,X(o,.74+n%4*.08),r*.6*Math.cos(s),a-i*.1,r*.6*Math.sin(s))}}break}case`palm`:{xr(s,[new j(0,0,0),new j(-.12,i*.43,.17),new j(.34,i*.88,.18)],.18,Y);let e=new f;e.name=`canopy`,s.add(e);for(let t=0;t<9;t++){let a=t*2.4,s=Math.sin(a)*n*.45,c=Math.cos(a)*r*.45;for(let t=1;t<=5;t++){let a=t/5;Q(e,n*.17,r*.16,i*.1,X(o,.72+t*.095),.34+s*a,i*(.88+.13*Math.sin(a*Math.PI)-a*.24),.18+c*a)}}break}case`flowers`:for(let e=0;e<7;e++){let t=e*2.4,a=Math.sin(t)*n*.38,c=Math.cos(t)*r*.34;Q(s,n*.36,r*.32,i*.32,X(7906889,1+e%3*.1),a,i*.16,c,1),Tr(s,a,i*(.54+e%4*.13),c,.115,X(o,.83+e%4*.11))}break;case`shrub`:for(let e=0;e<7;e++){let t=e*2.4;Q(s,n*.6,r*.59,i*.77,X(o,.76+e%5*.11),n*.24*Math.sin(t),i*(.36+e%3*.1),r*.24*Math.cos(t),2)}break;case`rock`:for(let e=0;e<4;e++){let t=e*2.4;Q(s,n*(e?.55:.83),r*.81,i*(1-e*.15),X(o,.9+e*.09),n*.25*Math.sin(t),i*(.4-e*.035),r*.18*Math.cos(t)).rotation.set(.24+e*.28,e*.66,.36-e*.15)}break;case`moon`:{let e=n*.47,t=new m;t.moveTo(.39*e,-e*.94),t.bezierCurveTo(-1.32*e,-e*1.13,-1.24*e,e*.83,.5*e,e),t.bezierCurveTo(-.37*e,.62*e,-.58*e,-.36*e,.39*e,-e*.94),t.closePath(),Cr(s,t,r*.52,o,0,i*.56,0),$(s,n*.26,n*.33,i*.16,J);for(let t of[-1,1])xr(s,[new j(.23*e,i*.12,t*r*.29),new j(-.78*e,i*.37,t*r*.29),new j(-.71*e,i*.7,t*r*.29),new j(.24*e,i*.94,t*r*.29)],.036,16772008);break}case`basin`:$(s,n*.487,n*.487,i*.29,o,0,i*.145,0,64),Sr(s,n*.475,.125,J,0,i*.48,0,!0),$(s,n*.103,n*.127,i*.61,yr,0,i*.575,0,48),$(s,n*.133,n*.129,i*.18,J,0,i*.91,0,48);break;case`steps`:for(let e=0;e<5;e++)Z(s,n,r/5+.012,i*(e+1)/5,X(o,.89+e*.049),0,i*(e+1)/10,r*(.4-e*.2),.035);break;case`rail`:for(let e of[-1,1])Z(s,.17,r,i*.96,J,e*n*.45,i*.48,0,.035),Q(s,.23,.23,.22,J,e*n*.45,i*.94,0);for(let e=1;e<6;e++)$(s,.045,.062,i*.67,o,n*(e/6-.5),i*.49,0,8);for(let e of[.19,.76])Z(s,n,r*.82,i*.15,o,0,i*e,0,.039);break;case`bench`:for(let e of[-1,1])Z(s,.09,r*.65,i*.1,_r,e*n*.36,i*.12,0),Z(s,.085,.09,i*.84,_r,e*n*.36,i*.45,-r*.29),xr(s,[new j(e*n*.42,i*.51,r*.4),new j(e*n*.42,i*.65,r*.19),new j(e*n*.42,i*.67,-r*.29)],.043,_r,10);for(let e=0;e<4;e++)Z(s,n,r*.17,.052,o,0,i*.47,r*(e/4-.36));for(let e=0;e<3;e++)Z(s,n,.06,i*.13,o,0,i*(.63+e*.13),-r*.27);break;case`lamp`:$(s,n*.43,n*.5,i*.14,_r),$(s,.052,.085,i*.74,_r,0,i*.45,0,10),$(s,.14,.105,i*.07,13476452,0,i*.81,0,12),Q(s,n*.91,r*.91,i*.19,o,0,i*.91,0,2).material=new V({color:o,emissive:14259505,emissiveIntensity:.2});break;case`bed`:case`pot`:if(t.shape===`bed`){Z(s,n,r,i*.37,o,0,i*.185,0,.11),Z(s,n*.95,r*.87,.075,6769462,0,i*.37,0,.05);for(let e=0;e<12;e++){let t=(e%6/5-.5)*n*.78,a=(e<6?-.18:.17)*r;Q(s,.31,.35,i*.59,X(8561994,.82+e%5*.084),t,i*(.5+e%3*.03),a,1)}}else $(s,n*.5,n*.32,i*.48,o),Sr(s,n*.44,.047,X(o,1.15),0,i*.48,0,!0);for(let e=0;e<12;e++)Tr(s,n*(e%6/5-.5)*.84,i*(.64+e%4*.11),r*(e<6?.23:-.22),.08+e%3*.019,[16768118,16100546,10001891,16772817][e%4]);break;case`arch`:{let e=Array.from({length:11},(e,t)=>{let r=t*Math.PI/10;return new j(Math.cos(r)*n*.43,i*.6+Math.sin(r)*i*.34,0)});xr(s,[new j(n*.43,0,0),...e,new j(-n*.43,0,0)],.115,Y);for(let t=0;t<e.length;t++){let n=e[t];Q(s,.35,.39,.42,8432205,n.x,n.y,n.z),Tr(s,n.x,.16,0,.003,o),Q(s,.24,.12,.22,o,n.x,n.y,.125,1),Q(s,.11,.11,.1,9397045,n.x,n.y,.18)}break}case`gazebo`:case`observatory`:{let e=t.shape===`observatory`,a=Math.min(n,r)*.43,c=e?s:new f,l=e?s:new f;e||(c.name=`gazebo-platform`,l.name=`gazebo-columns`,s.add(c,l));let u=i*.022;if(e)$(c,a*1.08,a*1.08,i*.1,J,0,i*.05,0,30);else for(let e=0;e<4;e++)$(c,n*.5-e*.14-.04,n*.5-e*.14,u,J,0,(e+.5)*u,0,48);e&&$(s,a*.91,a*.91,i*.49,15388330,0,i*.29,0,36);for(let t=0;t<8;t++){let n=t*Math.PI/4,r=Math.sin(n)*a*.89,o=Math.cos(n)*a*.89;if($(l,a*.049,a*.073,i*.45,J,r,i*.31,o),$(l,a*.09,a*.09,.15,yr,r,i*.12,o),e){let e=Cr(s,wr(a*.37,i*.21),.13,vr,Math.sin(n+.31)*a*.92,i*.22,Math.cos(n+.31)*a*.92);e.rotation.y=n+.31}}$(s,a,a,i*.068,J,0,i*.56,0,38),kr(s,a*.96,i*.35,i*.6,o),e&&(Cr(s,wr(1.55,2.22),.14,J,0,.44,a*.9),Cr(s,wr(1.21,1.91),.16,Y,0,.46,a*.935));break}case`orrery`:$(s,n*.33,n*.38,i*.15,yr),$(s,.13,.24,i*.7,o,0,i*.41,0);for(let e=0;e<3;e++){let t=e*2.3,r=n*(.27+e*.1),a=i*(.64+.055*e);Sr(s,r,.035,o,0,a,0,!0).rotation.z=.19*(e-1),Q(s,.5,.5,.5,e===1?9553877:o,Math.cos(t)*r,a+.18,Math.sin(t)*r,2)}Q(s,.77,.77,.77,16767606,0,i*.87,0,2);break;case`bridge`:Ar(s,n,r,i,o);break;case`post`:e===`dock-post`?($(s,n*.47,n*.47,i*.91,o),$(s,n*.5,n*.5,.12,J,0,i*.94)):(Z(s,n,r,i*.75,o),Z(s,n*1.12,r*1.12,.09,J,0,i*.76),Q(s,n*.85,r*.85,i*.28,J,0,i*.89,0,2));break;case`jetty`:for(let e=0;e<9;e++)Z(s,n,r/9-.024,i,X(o,.88+e%5*.065),0,i/2,(e/8-.5)*(r-r/9),.024);break;case`rope`:xr(s,[new j(-n/2,i,0),new j(0,i*.36,.05),new j(n/2,i,0)],.037,o);break;case`boat`:{Q(s,n,r,i*.22,12620377,0,i*.14,0,2),Q(s,n*.93,r*.96,i*.14,15122574,0,i*.22,0,2),$(s,.045,.065,i*.87,Y,0,i*.54,0);let e=new m;e.moveTo(0,i*.28),e.quadraticCurveTo(n*.28,i*.36,n*.52,i*.35),e.lineTo(0,i*.95),e.closePath(),Cr(s,e,.085,o,0,0,0);for(let e of[-1,1])xr(s,[new j(0,i*.91,0),new j(e*n*.43,i*.24,r*.27)],.016,J,4);break}case`parasol`:$(s,.042,.065,i*.9,Y),$(s,n*.15,n*.16,.14,yr);for(let e=0;e<10;e++){let t=new ce(n*.5,5,5,e*Math.PI/5,Math.PI/5,0,Math.PI/3.6);br(s,t,e%2?o:J,0,i*.74,0).scale.y=.37}Q(s,.12,.12,.23,Y,0,i*.98,0,1);break;case`stall`:case`cart`:case`awning`:{let e=t.shape===`awning`,a=t.shape===`cart`;for(let e of[-1,1])for(let t of[-1,1])$(s,.05,.06,i*.93,Y,n*.46*e,i*.465,r*.43*t,8);for(let e=0;e<9;e++){let t=Z(s,n/9+.023,r,i*.064,e%2==0?o:J,((e+.5)/9-.5)*n,i*.91,0,.025);t.rotation.x=-.13}if(!e){Z(s,n*.91,r*.83,i*.31,Y,0,i*.36),Z(s,n,r,i*.078,o,0,i*.56);for(let e=0;e<9;e++)Q(s,.22,.24,.23,[15116611,15173730,10204238][e%3],n*(e%5/5-.4),i*.64,r*(e<5?.13:-.19))}if(a)for(let e of[-1,1])for(let t of[-r*.29,r*.3])Sr(s,i*.15,.047,Y,e*n*.45,i*.17,t).rotation.y=Math.PI/2,Q(s,.14,.15,.15,J,e*n*.45,i*.17,t);break}case`sign`:for(let e of[-n*.26,n*.26])Z(s,.059,.16,i*.74,Y,e,i*.37,0);Z(s,n,r*.31,i*.54,o,0,i*.69),Z(s,n*.85,r*.14,i*.4,J,0,i*.69,r*.18);for(let e=0;e<3;e++)Z(s,n*(.56-e*.06),.02,.028,Y,0,i*(.78-e*.08),r*.255);break;case`cascade`:for(let e=0;e<3;e++){let t=i*(e+1)*.19,a=r*(1-e)*.29;Z(s,n*(.89-e*.13),r*.43,i*.45,9343880,0,t*.6,a,.27),Z(s,n*.62,r*.34,.08,o,0,t+.62,a,.04);for(let e=0;e<5;e++)xr(s,[new j((e-2)*n*.103,t+.64,a+r*.13),new j((e-2)*n*.103,t+.53,a+r*.21),new j((e-2)*n*.107,t-i*.04,a+r*.29)],.052,12185584,10)}}let c=new a().setFromObject(s),l=c.getSize(new j),u=c.getCenter(new j),d=new f;d.add(s),s.position.set(-u.x,-c.min.y,-u.z),d.scale.set(n/l.x,i/l.y,r/l.z);let p=new f;return p.name=e,p.add(d),p}function Mr(e,t){let n=[],r=[],i=[],a=[],o=[],s=new j,c=new D,l=new A,d=new A;for(let{geometry:u,material:f}of e){let e=Array.isArray(f)?u.groups:[{start:0,count:1/0,materialIndex:0}];for(let p of e){let e=Array.isArray(f)?f[p.materialIndex]:f,{position:m,normal:h,uv:g,color:_}=u.attributes,v=e.map?Pr(e.map):void 0;if(!m||!h)return;let y=n.length/3,b=t(e);for(let t=0;t<m.count;t++)s.fromBufferAttribute(m,t),n.push(s.x,s.y,s.z),s.fromBufferAttribute(h,t),r.push(s.x,s.y,s.z),l.copy(e.color),v&&g&&l.multiply(v(c.fromBufferAttribute(g,t),d)),e.vertexColors&&_&&l.multiply(d.setRGB(_.getX(t),_.getY(t),_.getZ(t))),i.push(l.r,l.g,l.b),a.push(b);let x=u.index,S=x?x.count:m.count;for(let e=p.start;e<Math.min(S,p.start+p.count);e++)o.push(y+(x?x.getX(e):e))}}let f=new v;return f.setAttribute(`position`,new u(n,3)),f.setAttribute(`normal`,new u(r,3)),f.setAttribute(`color`,new u(i,3)),f.setAttribute(`finishAt`,new u(a,1)),f.setIndex(o),f.computeBoundingSphere(),f}var Nr=new WeakMap;function Pr(e){let t=Nr.get(e);if(t!==void 0)return t??void 0;let n=document.createElement(`canvas`);n.width=n.height=32;let r=n.getContext(`2d`,{willReadFrequently:!0}),i;try{r.imageSmoothingQuality=`high`,r.drawImage(e.image,0,0,32,32),i=r.getImageData(0,0,32,32).data}catch{}if(!i){Nr.set(e,null);return}let a=i,o=e=>Math.min(31,Math.floor((e-Math.floor(e))*32));e.matrixAutoUpdate&&e.updateMatrix();let s=(t,n)=>{t.applyMatrix3(e.matrix);let r=(o(e.flipY?1-t.y:t.y)*32+o(t.x))*4;return n.setRGB(a[r]/255,a[r+1]/255,a[r+2]/255,k)};return Nr.set(e,s),s}function Fr(e,t){let n=e.index?.array;if(!n||!n.length)return;let r=[],i=[],a=0,o=0,s=0;for(;a<n.length;){let e=n[a+2]-o;if(n[a]!==o||e<3||e>17||n[a+1]!==o+1)return;let c=6*(e-1),l=0;for(;a<n.length&&n[a]===o+l*e;){if(n[a+c-1]!==o+(l+2)*e-1)return;a+=c,l++}if(!l)return;function u(t,n,r){for(let i=0;i<l;i+=r){let a=o+i*e,s=o+Math.min(l,i+r)*e;for(let r=0;r<e-1;r+=n){let i=Math.min(e-1,r+n);t.push(a+r,a+i,s+r,s+r,a+i,s+i)}}}t?e>4?(u(r,1,1),u(i,2,2)):(u(r,e-1,1),e===4&&s%3==0&&u(i,e-1,l),s++):(u(r,2,l>=6?2:1),l>=6?u(i,Math.floor((e-1)/3),3):e===6&&u(i,2,l)),o+=e*(l+1)}if(o!==e.attributes.position.count||!r.length||!i.length)return;function c(t){let n=new v;for(let[t,r]of Object.entries(e.attributes))n.setAttribute(t,r);return n.setIndex(t),n.boundingBox=e.boundingBox,n.boundingSphere=e.boundingSphere,n}return[c(r),c(i)]}var Ir=new t().makeScale(0,0,0);function Lr(e,n,r,i){let a=e[0],o=Array.from({length:a.count},(e,n)=>{let r=new t;return a.getMatrixAt(n,r),{matrix:r,size:Math.min(1.7,Math.max(.8,r.getMaxScaleOnAxis())),tier:-1,from:-1,t:1,away:0}}),s=o.map((e,t)=>t),c=new Set,l=0,u;function d(){for(let t of e)t.count=0;s.sort((e,t)=>o[e].away-o[t].away);for(let t of s){let{matrix:n,tier:a,from:s}=o[t],c=r[t];if(s>=0){c&&(c.instance=-1);continue}let l=e[a];c&&(c.instance=a===0?l.count:-1),l.setMatrixAt(l.count++,c&&a===0&&i(c)?Ir:n)}for(let t of e)t.count&&(t.instanceMatrix.needsUpdate=!0,t.computeBoundingSphere())}function f(){for(let e of n)e.count=0;let e=(e,t,n,r)=>{let i=e.count++;e.setMatrixAt(i,t),e.geometry.getAttribute(`door`).setXY(i,n,r)};for(let t of c){let{matrix:r,tier:i,from:a,t:s}=o[t],c=s*s*(3-2*s);e(n[i],r,c,0),e(n[a],r,1-c,1)}for(let e of n){if(e.visible=e.count>0,!e.count)continue;e.instanceMatrix.needsUpdate=!0;let t=e.geometry.getAttribute(`door`);t.clearUpdateRanges(),t.addUpdateRange(0,e.count*2),t.needsUpdate=!0,e.computeBoundingSphere()}}return{place(e,t,n,r,i=!1){r!==u&&(i=u!==void 0||i,u=r);let a=!1,s=!1,l=r?22:70,p=r?56:138;for(let[r,u]of o.entries()){let o=u.matrix.elements,d=Math.hypot(o[12]-e,o[14]-t)/u.size;u.away=d;let f=n?2:d<l+(u.tier===0?6:0)?0:d<p+(u.tier===1?10:0)?1:2;if(f!==u.tier){if(a=!0,i||n||u.tier<0||Math.max(f,u.tier)<=1&&u.from<0){u.tier=f,u.from=-1,u.t=1,c.delete(r)&&(s=!0);continue}u.from===f?(u.from=u.tier,u.t=1-u.t):(u.from=u.tier,u.t=0),u.tier=f,c.add(r),s=!0}}a&&d(),s&&f()},step(e){let t=Math.min(.1,Math.max(0,(e-l)/1e3));if(l=e,!c.size)return;let n=!1;for(let e of c){let r=o[e];r.t=Math.min(1,r.t+t/Xe),r.t>=1&&(r.from=-1,c.delete(e),n=!0)}n&&d(),f()}}}var Rr={"cottage-clay-annex":{index:0,base:[-3.4150606833006205,-.27580000224866363,-2.903476250799079],step:[.10841462486668636,.09193333408288788,.09949207724186412]},"cottage-moss":{index:1,base:[-3.570196929730867,-.27894770471673264,-2.948480806852642],step:[.11333149776124117,.09298256823891088,.10170561807197437]},"cottage-teal":{index:2,base:[-3.3407646605842993,-.2624287103351794,-2.9078762029346668],step:[.10605602097093013,.08747623677839313,.10037142352053993]},"cottage-clay":{index:3,base:[-3.7952154561092977,-.3005263177972091,-3.1804543921821997],step:[.12048303035267613,.10017543926573637,.10598481328863847]},boathouse:{index:4,base:[-4.7835790232608195,-.2883894819962351,-3.4676982980025444],step:[.1518596515320895,.09612982733207837,.11638663944445159]},"market-coral":{index:5,base:[-5.649696801838122,-.3504919754831415,-4.052050728546946],step:[.17935545402660705,.11683065849438048,.13350841037014075]},"market-salmon":{index:6,base:[-4.794527028736315,-.3362631546823602,-3.980944068808305],step:[.15220720726147033,.11208771822745339,.12980617138377407]},"harbour-house-a":{index:7,base:[-4.408478209846898,-.518421072708933,-3.9786331277144584],step:[.13995168920148882,.172807024236311,.13954439497830576]},"harbour-house-b":{index:8,base:[-4.429430610255191,-.4984210666857268,-3.9735271303277266],step:[.14055605938560084,.16614035556190893,.13784239584939523]},"harbour-house-c":{index:9,base:[-4.407926760221782,-.4900000220850894,-4.191279461509303],step:[.1404964003646583,.1633333406950298,.13892652277360884]},"harbour-hall":{index:10,base:[-6.753158042305394,-.7957894676610043,-4.9189736968592594],step:[.21438596959699663,.26526315588700144,.15615789513838918]}},zr=`/pet/assets/house-volume-Dp9itxv0.webp`,Br=`/pet/assets/house-pigment-Bxw_5VId.webp`,Vr=`
  varying vec3 wallPoint, wallNormal, wallEye;
  varying float housePhase;
  uniform vec3 boxBase, boxStep;
  uniform vec2 attic;
  uniform float sliceIndex, nightMix, sunsetMix, rainMix, washReady;
  uniform sampler2D skyVolume, pigment;
  vec3 inSlice(vec2 xy,float z) {
    vec2 tile=vec2(mod(z,32.),floor(z/32.));
    return texture2D(skyVolume,(tile+(xy+.5)/64.)/vec2(32.,22.)).rgb;
  }
  vec3 incoming(vec3 pos) {
    vec3 q=clamp((pos-boxBase)/boxStep,vec3(0.),vec3(62.999));
    float z=sliceIndex+floor(q.z);
    #ifdef COAST_LITE
      return inSlice(q.xy,floor(z+fract(q.z)+.5));
    #else
      return mix(inSlice(q.xy,z),inSlice(q.xy,z+1.),fract(q.z));
    #endif
  }
  float cellHash(vec2 cell) {
    vec3 a=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
`,Hr=`
  #ifdef FAR_HOUSE
    float finishType=floor(finishOver+.5);
  #endif
  vec3 n=normalize(wallNormal);
  vec3 eye=normalize(wallEye);
  vec3 p=wallPoint;
  vec3 axis=abs(n);
  float side=step(axis.z,axis.x);
  vec2 uv=vec2(mix(p.x,p.z,side),p.y);
  vec2 face=axis.y>.81?p.xz:uv;
  vec3 wash=mix(vec3(.5),texture2D(pigment,face*.39).rgb,washReady);
  vec3 lightField=incoming(p+n*boxStep*1.42);
  float shade=smoothstep(.065,.76,lightField.r);
  float crevice=smoothstep(.04,.46,lightField.b);
  float daylight=1.-nightMix;
  float litRoom=clamp(nightMix+sunsetMix*.86+rainMix*.22,0.,1.);
  float stroke=wash.g-.5, pool=wash.r-.5;
  float patina=.17*pool+.085*stroke;
  vec3 paint=vec3(1.);
  vec3 accent=vec3(0.);
  float joinery=1.-step(.5,abs(finishType-1.));
  bool timber=finishType==2.||finishType==3.||
    (joinery>.5&&diffuseColor.r>1.3*diffuseColor.g&&diffuseColor.r<.65);
  if(timber){
    vec2 woodUV=finishType==3.?face.yx:face;
    vec3 ring=texture2D(pigment,woodUV*vec2(.6,1.12)).rgb;
    float grain=(ring.b-.53)*washReady;
    paint=vec3(1.19,1.09,1.04)+vec3(.96,.78,.52)*grain;
    if(finishType==3.){
      float plank=uv.x*5.35;
      float t=fract(plank+.008*pool);
      float width=min(.28,fwidth(plank));
      float groove=1.-smoothstep(.012,.023+width,min(t,1.-t));
      float lip=1.-smoothstep(.006,.019+width,abs(t-.047));
      paint*=1.-.44*groove+.19*lip+.13*(cellHash(vec2(floor(plank),2.))-.5);
    }
    accent+=vec3(.017,.009,.008)*(1.+grain);
  }else if(finishType==4.){
    // Tapered tile courses follow the slope, with a raised sun-facing lip.
    float row=p.y*5.34;
    float col=mix(p.z,p.x,step(axis.x,axis.z))*3.8+floor(row)*.5;
    vec2 tile=vec2(col,row);
    vec2 st=fract(tile);
    float shift=cellHash(floor(tile));
    float gap=min(st.x,1.-st.x);
    float ridge=smoothstep(.07,.15,abs(st.x-.5));
    float seam=1.-smoothstep(.01,.04+fwidth(col),gap);
    float under=1.-smoothstep(.0,.18+fwidth(row),1.-st.y);
    float detail=(1.-smoothstep(.18,.61,max(fwidth(col),fwidth(row))))*smoothstep(.28,.7,n.y);
    paint*=1.+detail*(.23*(shift-.5)+.12*ridge-.30*seam-.37*under+.14*(1.-st.y));
    accent+=daylight*vec3(.044,.018,.011)*detail*(1.-smoothstep(.0,.10,st.y));
  }else if(finishType==5.||finishType==6.||finishType==8.){
    float base=smoothstep(.24,1.35,p.y+.34*pool);
    paint*=mix(vec3(.68,.74,.82),vec3(1.04,1.015,.99),base);
    float scumble=smoothstep(.58,.64,wash.r+.18*stroke)-.32;
    paint+=vec3(.071,.054,.033)*scumble+vec3(.13,.07,-.085)*pool;
    if(finishType==5.){
      vec2 block=vec2(face.x*1.74,face.y*3.82);
      block.x+=.50*floor(block.y);
      float tint=cellHash(floor(block))-.5;
      paint+=vec3(.23,.20,.135)*tint;
    }
  }
  // The scene's shadow map supplies the key light. Keep coloured sky bounce
  // separate, so the sunlit wall, cast shadow and recess read as three values.
  if(finishType==6.&&attic.y>0.&&p.z>1.9&&n.z>.9){
    // Painted compass edging follows the four cottages’ offset attic lights.
    vec2 delta=p.xy-attic;
    float r=length(delta),a=atan(delta.y,delta.x);
    float w=max(.004,fwidth(r));
    float band=1.-smoothstep(.032,.033+w,abs(r-.575));
    float border=1.-smoothstep(.008,.009+w,abs(r-.648));
    float facet=abs(fract(a*2.546479+.5)-.5);
    float ray=1.-smoothstep(.047,.048+w,abs(r-.697)+facet*.24);
    float tips=1.-smoothstep(.068,.069+w,abs(r-.754)+abs(fract(a*1.27324+.5)-.5)*.55);
    float wear=clamp(.81+.54*pool+.36*stroke,.28,1.);
    paint*=mix(vec3(1.),vec3(.15,.51,.65),band*wear);
    paint*=mix(vec3(1.),vec3(1.18,.62,.19),max(border,max(ray,tips))*wear);
  }
  vec3 direct=reflectedLight.directDiffuse;
  vec3 bounce=reflectedLight.indirectDiffuse;
  float key=clamp(dot(direct,vec3(.32,.56,.12))/(.018+dot(diffuseColor.rgb,vec3(.32,.56,.12))),0.,1.);
  float sun=smoothstep(.043,.24,key);
  float clearDay=daylight*(1.-rainMix*.80);
  vec3 cool=mix(vec3(.72,.84,1.23),vec3(.9,.95,1.07),sun);
  cool=mix(cool,vec3(.68,.70,1.08),sunsetMix);
  bounce*=mix(vec3(.84,.94,1.08),cool,clearDay);
  bounce*=mix(vec3(1.),vec3(.65,.73,.88),shade);
  direct*=mix(vec3(1.),vec3(1.39,1.245,1.08),clearDay);
  float contact=1.-.25*crevice;
  vec3 skyBounce=mix(vec3(.145,.123,.146),vec3(.042,.064,.144),nightMix);
  vec3 fill=diffuseColor.rgb*skyBounce*(1.-.57*sun-.21*crevice);
  vec3 surface=(bounce+direct+fill)*paint*(1.+patina)*contact;
  surface+=accent*(.25+.75*daylight)+totalSpecular*(.76+rainMix*.76);
  surface+=totalEmissiveRadiance;
  surface+=mix(vec3(.016,.014,.022),vec3(.008,.016,.039),nightMix)*(1.-.56*crevice);
  // Terrace highlights stay cool in moonlight. Unified Genshin warm-sun / cool-shadow rim & terminator bounce.
  surface+=nightMix*max(0.,n.y)*vec3(.042,.082,.165)*(1.-shade);
  {
    vec3 gSun=normalize(vec3(-.63,mix(.73,.24,sunsetMix),.295));
    float gNdl=dot(n,gSun);
    float term=exp(-pow((gNdl-.05)*4.2,2.))*clearDay*(1.-shade*.5);
    surface+=diffuseColor.rgb*mix(vec3(1.,.58,.24),vec3(1.32,.48,.18),sunsetMix)*term*.11;
    float edgeRim=pow(1.-clamp(abs(dot(eye,n)),0.,1.),2.6)*smoothstep(-.25,.58,gNdl+n.y*.38)*(1.-shade*.55);
    vec3 rimTint=mix(vec3(1.02,.95,.78),vec3(1.42,.66,.22),sunsetMix);
    rimTint=mix(rimTint,vec3(.34,.60,1.05),nightMix);
    surface+=rimTint*edgeRim*mix(.18,.44,sunsetMix)*(1.-rainMix*.7);
  }
  if(finishType==9.){
    float edge=pow(1.-clamp(abs(dot(eye,n)),0.,1.),2.);
    surface+=vec3(.46,.22,.044)*(.28+.69*edge+.28*max(n.y,0.))*(.42+.58*daylight);
  }
  if(finishType==10.)surface+=vec3(1.8,.81,.25)*litRoom;
  // Harbour rows share an atlas. Keep each window on one light circuit
  // through camera motion, and switch off selected upper rooms.
  bool rowHouse=sliceIndex>=448.&&sliceIndex<640.;
  float storey=step(3.02,p.y)+step(5.87,p.y);
  float wing=abs(p.z)>2.97?sign(p.x)*2.:sign(p.z);
  float phase=housePhase+storey*1.71+wing*1.35;
  float warmth=.5+.5*cos(phase);
  float occupied=1.;
  if(rowHouse){
    float dim=1.-smoothstep(.04,.25,warmth);
    float shutter=storey==1.&&wing==1.?.035:1.;
    float falloff=smoothstep(.08,.36,abs(p.z))*smoothstep(.1,.47,abs(p.y-3.02));
    occupied=mix(1.,shutter*(1.-dim*.81),falloff);
  }
  // Local bounce from illuminated panes and door lights follows the actual
  // geometry, including the flower boxes, dormers and projecting bay frames.
  float heat=smoothstep(.038,.70,lightField.g)*occupied;
  surface+=litRoom*heat*(.78+.22*contact)*vec3(.46,.164,.042)*(.18+.82*diffuseColor.rgb);
  bool pane=finishType==7.;
  #ifdef USE_MAP
    bool harbourPane=finishType==8.&&vMapUv.x>.25&&vMapUv.x<.5&&vMapUv.y<.5;
    pane=pane||harbourPane;
  #endif
  if(pane){
    // A recessed curtain and mullion silhouette shift behind the reflected sky.
    float incidence=max(.24,abs(dot(eye,n)));
    float pan=mix(eye.x,eye.z,side)/incidence;
    vec2 room=uv-vec2(pan,eye.y/incidence)*.142;
    float roomSeed=rowHouse?warmth:.5+.45*cos(uv.x*1.75+.44*uv.y);
    float folds=.5+.5*cos(room.x*35.+sin(room.y*3.)*.58);
    float curtain=smoothstep(.42,.73,cos(room.x*(rowHouse?5.5+2.*warmth:6.9)+1.1*sin(room.y*2.7)+(rowHouse?phase:0.)));
    float crossbar=1.-smoothstep(.012,.025+fwidth(room.y),abs(fract(room.y*1.09+.08)-.5));
    vec3 dir=reflect(-eye,n);
    float clouds=smoothstep(.49,.58,texture2D(pigment,vec2(dir.x+dir.z,dir.y)*.66+uv*.074).r);
    float horizon=smoothstep(-.12,.47,dir.y+.064*clouds);
    vec3 sky=mix(vec3(.055,.18,.23),vec3(.18,.51,.79),horizon);
    sky+=horizon*clouds*vec3(.23,.24,.19);
    sky=mix(sky,vec3(.51,.26,.22)+.43*horizon,sunsetMix*.75);
    float rim=pow(clamp(1.-incidence,0.,1.),2.);
    vec3 glass=sky*(.66+.47*rim)+vec3(.014,.044,.068);
    glass+=vec3(.11,.098,.066)*curtain*(.42+.58*folds);
    glass*=1.-.48*shade-.12*crossbar;
    glass+=vec3(.035,.073,.093)*smoothstep(.46,.58,dir.y+.41*dir.x);
    float glow=.72+.30*roomSeed;
    if(rowHouse){
      vec3 blueGlass=glass*vec3(.17,.24,.34)+vec3(.012,.023,.041);
      glass=mix(glass,blueGlass,nightMix);
    }
    #ifdef USE_MAP
      if(harbourPane)glow*=.58+.42*smoothstep(.21,.52,roomSeed);
    #endif
    vec3 lantern=mix(vec3(1.64,.63,.129),vec3(.64,.169,.045),curtain*(.76+.24*folds));
    lantern*=glow*(.76+.24*wash.r-.25*crossbar);
    if(rowHouse)lantern*=mix(vec3(1.06,.74,.63),vec3(.89,1.15,1.64),warmth);
    surface=mix(glass,lantern,clamp(litRoom*occupied,0.,1.))+.065*rim;
  }
  outgoingLight=max(vec3(.0001),surface);
`;function Ur(e){return e===`SeafrontJoinery`?1:/door|oakvert/i.test(e)?3:/timber|clapboard|oakhoriz|navygable|shutter/i.test(e)?2:/roof|terracotta/i.test(e)?4:/stone/i.test(e)?5:/stucco|cream/i.test(e)?6:/glass$/i.test(e)?7:e===`HarbourAtlas`?8:/brass|bronze/i.test(e)?9:/lanternglow/i.test(e)?10:0}function Wr(e){let t={"cottage-clay-annex":[0,3.38],"cottage-teal":[0,3.3],"cottage-moss":[.64,3.6],"cottage-clay":[0,3.88]},n=new ve,r={value:0},i,a,o=Promise.all([new Promise(e=>{i=e}),new Promise(e=>{a=e})]).then(()=>{}),s=n.load(zr,()=>i(),void 0,()=>i());s.flipY=!1,s.generateMipmaps=!1,s.minFilter=b;let c=n.load(Br,()=>{r.value=1,a()},void 0,()=>a());c.wrapS=c.wrapT=p,c.anisotropy=8;function l(n,i){let a=Rr[i];if(!a)return;let o;n.traverse(n=>{if(n instanceof I){n.material.name===`HarbourAtlas`&&(n.material=o??=n.material.clone());for(let o of Array.isArray(n.material)?n.material:[n.material]){if(!(o instanceof V)||o.userData.houseLight)continue;o.userData.houseLight=!0;let n=!!o.userData.farHouse,l=n?`far`:Ur(o.name).toFixed(1),u=o.onBeforeCompile,d=o.customProgramCacheKey();o.onBeforeCompile=(d,f)=>{u.call(o,d,f),Object.assign(d.uniforms,{attic:{value:new D().fromArray(t[i]??[0,0])},skyVolume:{value:s},pigment:{value:c},washReady:r,boxBase:{value:new j().fromArray(a.base)},boxStep:{value:new j().fromArray(a.step)},sliceIndex:{value:64*a.index},nightMix:e.dark,sunsetMix:e.dusk,rainMix:e.rain}),d.vertexShader=d.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 wallPoint, wallNormal, wallEye; varying float housePhase;`+(n?`
attribute float finishAt; varying float finishOver;`:``)).replace(`#include <begin_vertex>`,`
              #include <begin_vertex>${n?`
finishOver=finishAt;`:``}
              wallPoint=position;
              wallNormal=normal;
              mat4 houseMatrix=modelMatrix;
              #ifdef USE_INSTANCING
                houseMatrix*=instanceMatrix;
              #endif
              housePhase=dot(houseMatrix[3].xz,vec2(.48,.37));
              // Placement transforms are rotation and nonuniform scale only.
              mat3 basis=mat3(houseMatrix);
              vec3 scaleSq=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
              wallEye=transpose(basis)*(cameraPosition-houseMatrix[3].xyz)/scaleSq-position;
            `),d.fragmentShader=d.fragmentShader.replace(`#include <common>`,`#include <common>
`+(n?`#define FAR_HOUSE
varying float finishOver;
`:`const float finishType=`+l+`;
`)+Vr).replace(`#include <opaque_fragment>`,Hr+`
#include <opaque_fragment>`)},o.customProgramCacheKey=()=>d+`-moonbay-painted-`+l}}})}return{dress:l,ready:o,dispose(){s.dispose(),c.dispose()}}}var Gr=Object.assign({"./models/bench.glb":mt,"./models/boathouse.glb":ht,"./models/cliff-rock.glb":gt,"./models/cottage-clay-annex.glb":_t,"./models/cottage-clay.glb":vt,"./models/cottage-moss.glb":yt,"./models/cottage-teal.glb":bt,"./models/crescent.glb":xt,"./models/daisy.glb":ot,"./models/dock-deck.glb":St,"./models/dock-post.glb":Ct,"./models/dock-rope.glb":K,"./models/east-bridge.glb":wt,"./models/east-post.glb":Tt,"./models/east-rail.glb":Et,"./models/flower-arch.glb":Dt,"./models/flower-bed.glb":Ot,"./models/flower-pot.glb":kt,"./models/fountain.glb":At,"./models/gazebo.glb":jt,"./models/gold-tree.glb":st,"./models/green-tree.glb":ct,"./models/harbour-gate.glb":Mt,"./models/harbour-hall.glb":Nt,"./models/harbour-house-a.glb":Pt,"./models/harbour-house-b.glb":Ft,"./models/harbour-house-c.glb":It,"./models/hydrangea.glb":lt,"./models/lamp.glb":Lt,"./models/lavender.glb":ut,"./models/lighthouse.glb":Rt,"./models/market-canopy.glb":zt,"./models/market-cart.glb":Bt,"./models/market-coral.glb":Vt,"./models/market-salmon.glb":Ht,"./models/market-sign.glb":Ut,"./models/market-stall.glb":Wt,"./models/observatory.glb":Gt,"./models/orrery.glb":Kt,"./models/palm.glb":qt,"./models/parasol.glb":Jt,"./models/pine.glb":dt,"./models/pink-tree.glb":ft,"./models/plaza-railing.glb":Yt,"./models/plaza-steps.glb":Xt,"./models/sailboat.glb":Zt,"./models/ship-wheel.glb":Qt,"./models/shore-rock.glb":$t,"./models/shrub.glb":pt,"./models/summit-rail.glb":en,"./models/summit-steps.glb":tn,"./models/village-cart.glb":nn,"./models/village-fence.glb":rn,"./models/waterfall.glb":an,"./models/west-bridge.glb":on,"./models/west-post.glb":sn,"./models/west-rail.glb":cn,"./models/windmill-sails.glb":ln,"./models/windmill.glb":un,"./models/wish-lantern.glb":dn}),Kr=new Set(Object.keys(Gr).map(e=>e.slice(9,-4))),qr=new Set([`gazebo`,`plaza-steps`,`waterfall`]),Jr=new Set([`observatory`]),Yr=42,Xr=new Map;for(let e of ke){let t=Xr.get(e.id)??[];t.push(e),Xr.set(e.id,t)}var Zr=new Set([...Xr].filter(([e,t])=>Kr.has(e)&&!qr.has(e)&&!Jr.has(e)&&t.every(({x:e,z:t})=>Math.hypot(e-Fe[0],t-Fe[1])>Yr)).map(([e])=>e));function Qr(e,t,n){let r=1/0;for(let i of Xr.get(e)??[])r=Math.min(r,Math.hypot(i.x-t,i.z-n));return r}var $r=new j(0,1,0),ei=new t,ti=new Set([`crescent`,`fountain`,`observatory`,`waterfall`,`west-bridge`,`east-bridge`]),ni=new Set(`pine.green-tree.gold-tree.pink-tree.palm.cliff-rock.shore-rock.parasol.market-stall.market-coral.market-salmon.market-canopy.gazebo.flower-arch.orrery.boathouse.sailboat.cottage-moss.cottage-clay.cottage-clay-annex.cottage-teal.harbour-house-a.harbour-house-b.harbour-house-c.harbour-hall.lighthouse.windmill.windmill-sails.harbour-gate.ship-wheel.lamp.plaza-railing.summit-rail.plaza-steps.summit-steps.west-rail.east-rail.west-post.east-post.dock-deck`.split(`.`)),ri=new Set([`wish-lantern`,`bench`,`market-cart`,`village-cart`,`market-sign`,`village-fence`,`flower-bed`]),ii=new Set([`market-salmon`,`market-stall`,`market-canopy`,`market-cart`,`flower-bed`,`plaza-railing`,`summit-rail`,`summit-steps`,`west-rail`,`east-rail`,`west-post`,`east-post`,`dock-post`,`dock-rope`,`sailboat`,`parasol`]),ai=new Set([`daisy`,`lavender`,`hydrangea`,`shrub`,`flower-pot`,`flower-bed`,`plaza-steps`,`summit-steps`,`dock-deck`,`dock-rope`,`west-rail`,`east-rail`,`shore-rock`,`plaza-railing`,`summit-rail`,`dock-post`,`market-sign`,`west-post`,`east-post`,`village-fence`]),oi=new Set([`bench`,`lamp`,`cliff-rock`,`market-cart`,`village-cart`]),si=new Set(`daisy.lavender.hydrangea.shrub.flower-pot.flower-bed.bench.village-fence.plaza-railing.summit-rail.plaza-steps.summit-steps.shore-rock.cliff-rock.dock-post.dock-rope.dock-deck.east-post.west-post.east-rail.west-rail.pine.green-tree.gold-tree.pink-tree.palm.market-stall.market-canopy.lamp.parasol.sailboat.village-cart`.split(`.`)),ci=new Set(`daisy.lavender.hydrangea.shrub.flower-pot.flower-bed.bench.village-fence.plaza-railing.summit-rail.summit-steps.dock-post.dock-rope.dock-deck.east-post.west-post.east-rail.west-rail.pine.green-tree.gold-tree.pink-tree.palm.lamp.parasol.market-stall.market-salmon.market-canopy.market-cart.sailboat.cottage-moss.cottage-clay.cottage-clay-annex.cottage-teal.harbour-house-a.harbour-house-b.harbour-house-c.wish-lantern`.split(`.`)),li=new Set([`crescent`,`fountain`,`observatory`,`waterfall`]),ui=[`normalMap`,`roughnessMap`,`metalnessMap`,`aoMap`,`bumpMap`,`displacementMap`],di;function fi(e,t){e.userData.sharedAtlas&&(t=t<=256?1024:2048);let n=e.image,r=n?.width??0,i=n?.height??0;if(r<=t&&i<=t)return;let a=t/Math.max(r,i),o=Math.max(64,Math.round(r*a)),s=Math.max(64,Math.round(i*a)),c=document.createElement(`canvas`);c.width=o,c.height=s;let l=c.getContext(`2d`);l&&(l.drawImage(n,0,0,o,s),e.image=c,e.needsUpdate=!0)}function pi(){di&&=(di.width=0,di.height=0,void 0)}function mi(e,t,n=!1,r=4){let i=new Set;e.traverse(e=>{if(e instanceof I){for(let a of Array.isArray(e.material)?e.material:[e.material])if(a){if(n){let e=a;for(let t of ui){let n=e[t];n&&(t===`metalnessMap`&&typeof e.metalness==`number`&&e.metalness>.35&&(e.metalness=.15),t===`roughnessMap`&&typeof e.roughness==`number`&&e.roughness<.45&&(e.roughness=.85),n.dispose(),e[t]=null,a.needsUpdate=!0)}}for(let e of Object.values(a))!(e instanceof ne)||i.has(e)||(i.add(e),fi(e,t),e.generateMipmaps!==!1&&(e.anisotropy=Math.max(e.anisotropy||1,r),e.minFilter=_,e.needsUpdate=!0))}}})}function hi(e,t){for(let n of Object.values(e))n&&fi(n,t)}function gi(e,t,n=!1){let i=new f,a=new V({color:15913390,roughness:.86}),o=new L(new B(1.02,.49,.55),a,154),s=new xe,c=0;for(let e of[22.6,24.65])for(let t=0;t<80;t++){let n=t/80*Math.PI*2;if(Math.abs(n-Math.PI*.5)<.153)continue;let r=121+Math.cos(n)*e,i=88+Math.sin(n)*e;if(s.position.set(r,U(r,i).y-.204,i),s.rotation.y=-n-Math.PI/2,s.scale.set(e*Math.PI*2/80/.99,1,1),s.updateMatrix(),c>=o.count)break;o.setMatrixAt(c++,s.matrix)}o.count=c,o.receiveShadow=!0,o.castShadow=!1,i.add(o);let l=new V({color:16770233,roughness:.85}),d=new V({color:4536359,roughness:.98,side:2}),p=new V({color:14989714,side:2,roughness:.91}),m=[],h=[],g=[];for(let i of[-1,1]){let a=[],o=[],s=[[],[]];for(let r=0;r<=28;r++){let c=i*(.31+r*.038);for(let[e,t]of[23.7,25.6].entries()){let n=121+Math.sin(c)*t,r=88+Math.cos(c)*t,i=U(n,r).y+.44;a.push(n,i-.04,r),s[e].push(new j(n,i,r))}if(r<28&&o.push(r*2,r*2+2,r*2+1,r*2+1,r*2+2,r*2+3),r>0){let a=c-i*.019,o=24.65,l=121+Math.sin(a)*o,u=88+Math.cos(a)*o,d=[...s[0].slice(-2),...s[1].slice(-2)],f=Math.min(...d.map(e=>e.y))-.61,p=Math.max(...d.map(e=>e.y))+.14+1.15;e.push({x:l,y:(p+f)*.5,z:u,w:1.0197,h:p-f,d:2.18,yaw:a,noCamera:!0});for(let[e,i]of[24.12,25.07].entries()){if(n&&(r+e)%3!=0)continue;let o=a+Math.sin(r*2.4+e)*.01,c=121+Math.sin(o)*i,l=88+Math.cos(o)*i;if(ke.some(e=>G[e.id].collision===`trunk`&&Math.hypot(e.x-c,e.z-l)<1.25))continue;let u=(s[0][r-1].y+s[0][r].y)*.5,d=(s[1][r-1].y+s[1][r].y)*.5,f=ee.lerp(u,d,(i-23.7)/1.9)-.035;t.push({id:(r+e)%4==0?`daisy`:(r+e)%3==0?`lavender`:`hydrangea`,x:c,y:f,z:l,yaw:r*2.4,scale:.88+(r+e)%5*.092})}}}let c=new v;c.setAttribute(`position`,new u(a,3)),c.setIndex(o),c.computeVertexNormals(),m.push(Oi(c)),c.dispose();for(let e of s){let t=new x(new r(e),44,.15,8);h.push(Oi(t)),t.dispose();let n=e.flatMap(e=>[e.x,e.y-.08,e.z,e.x,e.y-.52,e.z]),i=new v;i.setAttribute(`position`,new u(n,3)),i.setIndex(o),i.computeVertexNormals(),g.push(Oi(i)),i.dispose()}for(let e of[0,28]){let t=s.map(t=>t[e]);for(let e of t){let t=new ce(.155,12,8).translate(e.x,e.y,e.z);h.push(Oi(t)),t.dispose()}let n=new v;n.setAttribute(`position`,new u(t.flatMap(e=>[e.x,e.y,e.z,e.x,e.y-.52,e.z]),3)),n.setIndex([0,1,2,2,1,3]),n.computeVertexNormals(),g.push(Oi(n)),n.dispose();let r=new x(new ie(t[0],t[1]),2,.15,8);h.push(Oi(r)),r.dispose()}}let _=(e,t,n,r)=>{let a=se(e,!1);if(e.forEach(e=>e.dispose()),!a)return;let o=new I(a,t);o.name=n,o.castShadow=r,o.receiveShadow=!0,i.add(o)};return a.name=`Kerb limestone`,l.name=`Planter lip limestone`,p.name=`Planter wall stone`,_(m,d,`plaza-bed-soil`,!1),_(h,l,`plaza-bed-lip`,!n),_(g,p,`plaza-bed-wall`,!1),i}function _i(e,n){let r=[],i=[],a=new t,o=new j;e.traverse(e=>{if(!(e instanceof I))return;a.multiplyMatrices(n,e.matrixWorld);let t=e.geometry.getAttribute(`position`),s=e.geometry.index,c=r.length/3;for(let e=0;e<t.count;e++)o.fromBufferAttribute(t,e).applyMatrix4(a),r.push(o.x,o.y,o.z);for(let e=0;e<(s?.count??t.count);e++)i.push(c+(s?s.getX(e):e))});let s=new v;return s.setAttribute(`position`,new u(r,3)),s.setIndex(i),s}function vi(e,t){let n=[],r=[],i=[],a=new A;function o(e,t,o,s,c,l,u=!1){for(let d=0;d<96;d++){let f=n.length/3,p=d*Math.PI*2/96,m=(d+1)*Math.PI*2/96,h=1+.048*Math.sin(Math.floor(d/3)*47.7);function g(e,t,i,o){n.push(Math.sin(e)*t,i,Math.cos(e)*t),a.setHex(c).multiplyScalar(o*h).toArray(r,r.length)}g(p,e,t,u&&d%3==0?l*.81:l),g(m,e,t,l),g(m,o,s,1),g(p,o,s,1),i.push(f,f+1,f+2),o>0&&i.push(f,f+2,f+3)}}let s=[2.75,2.6,2.46,2.3];s.forEach((e,t)=>{let n=(t+1)*.075;o(e,n-(t?.075:.22),e,n-.012,14928806,.66,!0),o(e,n-.012,e-.014,n,16772038,.89),o(e-.014,n,s[t+1]??2.03,n,15719098,.96,!0)}),o(2.03,.3,2,.3,12091971,1),o(2,.3,1.84,.3,4754823,.84,!0),o(1.84,.3,1.805,.3,14132059,1),o(1.805,.3,0,.3,15785924,1);let c=new v;c.setAttribute(`position`,new u(n,3)),c.setAttribute(`color`,new u(r,3)),c.setIndex(i),c.computeVertexNormals(),e.geometry.dispose(),e.geometry=c,e.material=new V({name:`Pavilion limestone`,roughness:.87,vertexColors:!0}),qe(e,t)}function yi(e,t,n){let r=e.getAttribute(`position`),i=new Map;for(let e=0;e<r.count;e++){let a=r.getY(e),o=Math.round(a*1e4),s=Math.hypot(r.getX(e)-t,r.getZ(e)-n);i.set(o,{y:a,radius:Math.max(s,i.get(o)?.radius??0)})}return bi([...i.values()].sort((e,t)=>e.y-t.y),t,n)}function bi(e,t,n){let r=e[0],i=e[e.length-1],a=[],o=[];for(let e=0;e<64;e++){let s=e/64*Math.PI*2,c=Math.cos(s),l=Math.sin(s);a.push(t+c*(r.radius+.055),r.y-.03,n+l*(r.radius+.055),t+c*i.radius,i.y,n+l*i.radius);let u=(e+1)%64*2,d=e*2;o.push(d,d+1,u,u,d+1,u+1,128,u+1,d+1)}a.push(t,i.y,n);let s=new v;return s.setAttribute(`position`,new u(a,3)),s.setIndex(o),{ramp:s,steps:e.slice(1).reverse(),x:t,z:n}}function xi(){let e=new f,t=new V({color:9598279,metalness:.22,roughness:.55}),n=new V({color:16107633,metalness:.12,roughness:.52}),r=[4893905,6664924,15643991].map(e=>new V({color:e,side:2,roughness:.84})),i=new Map,a=(e,t,n,r=0,a=0,o=0,s=0)=>{let c=Oi(t);t.dispose(),s&&c.rotateZ(s),(r||a||o)&&c.translate(r,a,o),c.applyMatrix4(n);let l=i.get(e)??[];l.push(c),i.set(e,l)},o=new xe;for(let[e,i,c]of[[106.7,73.4,.24],[135.2,74,-.24],[213.4,110.2,.12]]){let l=e>200,u=l?5.8:4.75;o.position.set(e,l?1.59:U(e,i).y,i),o.rotation.set(0,c,0),o.updateMatrix(),a(t,new H(.054,.086,u,10),o.matrix,0,u*.5,0),a(t,new H(.19,.24,.2,10),o.matrix,0,.1,0),a(n,new ce(.122,10,7),o.matrix,0,u+.035,0);let d=l?[{color:2,base:u-.26},{color:1,base:u-1.27}]:[{color:0,base:u-.35}];for(let{color:e,base:t}of d){let i=l?2.05:1.46,c=l?.72:1.92,u=new s(i,c,16,6),d=u.getAttribute(`position`);for(let e=0;e<d.count;e++){let t=d.getX(e),n=d.getY(e),r=t/i+.5,a=n/c+.5;d.setXYZ(e,t+i*.5+.11,n+(l?.3*r*Math.sin(r*6.3):.35*(1-a)*Math.abs(2*r-1)),.2*r*Math.sin(r*7.8-a*1.55))}u.computeVertexNormals(),a(r[e],u,o.matrix,0,t-c*.5,0),!l&&(a(n,new H(.034,.034,i+.2,8).rotateZ(Math.PI/2),o.matrix,i*.5+.11,t+.04,0),a(n,new T(.24,.027,6,20,Math.PI*1.4),o.matrix,.78,t-.78,.127,Math.PI*.38))}}for(let[t,n]of i){let r=se(n,!1);if(n.forEach(e=>e.dispose()),!r)continue;let i=new I(r,t);i.name=`island-banners`,i.castShadow=!0,e.add(i)}return e}function Si(){let e=new f,t=new m,n=.61;t.moveTo(.13,0);for(let e=0;e<=30;e++){let r=.37+e*(Math.PI*2-.74)/30;t.lineTo(Math.cos(r)*n,Math.sin(r)*n)}t.closePath();let r=new ue(t).rotateX(-Math.PI/2),i=new ce(.2,9,5),a=new V({color:16777215,roughness:.89,side:2}),o=new V({color:16777215,roughness:.75}),s=new ce(.09,10,6),c=new V({color:16436329,roughness:.9}),l=[8433223,7183170,9616724,7640898].map(e=>new A(e)),u=[15703473,15042736,16366020].map(e=>new A(e)),d=[],p=[],h=[],g=[],_=[],v=new xe;for(let[e,t]of[[59,124],[56,128],[67,130],[62,135],[53,136]])for(let n=0;n<6;n++){let r=n*2.399,i=.56+n*.47,a=e+Math.sin(r)*i,o=t+Math.cos(r)*i;if(!(je(a,o)>-.4)&&(v.position.set(a,.046+n*.002,o),v.rotation.set(0,r,0),v.scale.setScalar(.57+n%4*.21),v.updateMatrix(),d.push(v.matrix.clone()),p.push(l[n%4]),n%3==0)){v.position.set(a,.19,o),v.rotation.set(0,0,0),v.scale.setScalar(1),v.updateMatrix(),h.push(v.matrix.clone());for(let e=0;e<7;e++){let t=e*Math.PI*2/7;v.position.set(a+Math.sin(t)*.12,.135,o+Math.cos(t)*.12),v.scale.set(.37,.28,.8),v.rotation.set(.33,t,0,`YXZ`),v.updateMatrix(),g.push(v.matrix.clone()),_.push(u[e%3])}}}if(d.length){let t=new L(r,a,d.length);d.forEach((e,n)=>{t.setMatrixAt(n,e),t.setColorAt(n,p[n])}),t.computeBoundingSphere(),e.add(t)}if(h.length){let t=new L(s,c,h.length);h.forEach((e,n)=>t.setMatrixAt(n,e)),t.computeBoundingSphere(),e.add(t)}if(g.length){let t=new L(i,o,g.length);g.forEach((e,n)=>{t.setMatrixAt(n,e),t.setColorAt(n,_[n])}),t.computeBoundingSphere(),e.add(t)}return e}function Ci(){let e=new H(.35,.41,.065,8),t=new L(e,new V({name:`Stepping stone`,color:15258802,roughness:.93}),Oe.length*6),n=new xe,r=0;for(let e of Oe){let i=G[e.id].size[1]*e.scale*e.stretch[2];for(let a=0;a<6;a++){let[o,s]=ze(e,Math.sin(a*.65)*.14,i*.54+.74+a*.78),c=Be(o,s,!1);if(je(o,s)<1.4||c.distance<c.trail.width*.48+.32)break;n.position.set(o,U(o,s).y+.014,s),n.rotation.y=e.yaw+a*.28,n.scale.set(1.06-a%2*.1,1,.84+a%3*.06),n.updateMatrix(),t.setMatrixAt(r++,n.matrix)}}return t.count=r,t.receiveShadow=!0,t.castShadow=!1,t}function wi(e){e.background=new A(12773375),e.fog=new w(10802943,.0062);let t=new de(10275071,8163512,1.48);t.layers.enable(2),t.layers.enable(5),e.add(t);let n=new be(16773324,3.05);return n.layers.enable(2),n.layers.enable(5),n.castShadow=!0,Object.assign(n.shadow.camera,{left:-64,right:64,top:64,bottom:-64,near:1,far:180}),n.shadow.mapSize.set(2048,2048),n.shadow.bias=-18e-5,n.shadow.normalBias=.042,e.add(n,n.target),n}var Ti=new Set([`pink-tree`,`green-tree`,`gold-tree`,`pine`,`palm`]);function Ei(e){e.traverse(e=>{if(e instanceof I)for(let t of Array.isArray(e.material)?e.material:[e.material]){if(!(t instanceof V)||t.userData.windowLight)continue;let e=/opal globe|lanternglow/i.test(t.name),n=/satin cast gold|polished gilded lip/i.test(t.name);if(!e&&!n&&!/glass|window|pane/i.test(t.name))continue;t.userData.windowLight=!0;let r=t.onBeforeCompile,i=t.customProgramCacheKey();t.onBeforeCompile=(i,a)=>{r.call(t,i,a),i.uniforms.evening=W.dusk,i.uniforms.nightDepth=W.dark,i.fragmentShader=i.fragmentShader.replace(`#include <common>`,`#include <common>
uniform float evening,nightDepth;`).replace(`#include <opaque_fragment>`,`${n?`float moonRim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),1.9);
               float moonSpec=pow(max(0.,dot(reflect(-normalize(vViewPosition),normal),normalize(vec3(-.63,.28,.295)))),14.);
               outgoingLight+=vec3(1.32,.74,.20)*evening*(.34+.82*moonRim+.55*moonSpec)+vec3(1.05,.66,.24)*nightDepth*(.42+.45*moonRim);`:`outgoingLight+=vec3(1.05,.58,.17)*(nightDepth*1.10+evening*.96)*${e?`1.85`:`1.08`};`}
            #include <opaque_fragment>`)},t.customProgramCacheKey=()=>i+`|window-`+(e?`lamp`:n?`moon`:`glass`)}})}function Di(e,t){if(!(e instanceof V)||e.userData.foliageEnhanced)return;e.userData.foliageEnhanced=!0,e.side=2,(e.transparent||e.alphaTest>0)&&(e.transparent=!1,e.depthWrite=!0,e.alphaTest=Math.max(e.alphaTest,.42));let n=e.onBeforeCompile;e.onBeforeCompile=(r,i)=>{n.call(e,r,i),r.uniforms.treeWind=t,r.uniforms.nightDepth=W.dark,r.uniforms.foliageDusk=W.dusk,r.vertexShader=r.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vFoliageWorld;
varying vec3 vFoliageN; varying float crownHeight; uniform float treeWind;
#ifdef COAST_LITE
varying vec3 leafTone;
#endif`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 fwPos=modelMatrix*instanceMatrix*vec4(transformed,1.);
          vFoliageN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
        #else
          vec4 fwPos=modelMatrix*vec4(transformed,1.);
          vFoliageN=normalize(mat3(modelMatrix)*objectNormal);
        #endif
        vFoliageWorld=fwPos.xyz;
        crownHeight=smoothstep(1.25,5.55,position.y);
        // Break up repeated crown tiers without changing the base of the trunk.
        float crownWarp=sin(fwPos.x*.82+sin(fwPos.z*1.4))+cos(fwPos.z*1.21+fwPos.x*.38);
        transformed.y+=crownHeight*(.225*crownWarp+.092*sin(fwPos.z*3.05+fwPos.y*1.8));
        transformed.xz+=crownHeight*vec2(.14*sin(fwPos.z*.87),.10*cos(fwPos.x));
        float rustle=sin(fwPos.x*1.74+fwPos.z*1.25-treeWind*1.6);
        transformed.x+=.034*rustle+.024*sin(treeWind*.92+fwPos.y);
        transformed.y+=.018*rustle;
        #ifdef COAST_LITE
        {
          // Leaves are small: light worked out at their corners is all a weak card needs.
          vec3 sun=normalize(vec3(-.63,.73,.295)), away=normalize(vFoliageWorld-cameraPosition);
          float leafPatch=sin(vFoliageWorld.x*2.6+vFoliageWorld.z)*sin(vFoliageWorld.y*3.7-vFoliageWorld.z*.65);
          leafTone.x=smoothstep(.34,.66,(dot(vFoliageN,sun)*.5+.5)*.28+(vFoliageN.y*.5+.5)*.22+.50*crownHeight+.108*leafPatch);
          leafTone.y=.12+.16*leafTone.x+.38*pow(clamp(dot(away,sun),0.,1.),2.4);
          leafTone.z=leafTone.x*.55+crownHeight*.45;
        }
        #endif`),r.fragmentShader=r.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 vFoliageWorld;
varying vec3 vFoliageN; varying float crownHeight; uniform float nightDepth,foliageDusk;
#ifdef COAST_LITE
varying vec3 leafTone;
#endif`).replace(`#include <opaque_fragment>`,`
        #ifdef COAST_LITE
        vec3 sssCol=diffuseColor.rgb*vec3(1.12,1.05,.96);
        vec3 pigment=mix(sssCol,vec3(.09,.28,.26),.15*(1.-leafTone.x))*mix(vec3(1.),vec3(.11,.19,.34),nightDepth);
        outgoingLight=mix(outgoingLight,pigment*mix(vec3(.38,.62,.92),vec3(1.24,1.12,.84),leafTone.x),.52);
        outgoingLight+=(1.-nightDepth*.94)*sssCol*leafTone.y*mix(vec3(1.,.96,.72),vec3(1.32,.74,.32),foliageDusk);
        outgoingLight*=mix(vec3(.50,.68,.88),vec3(1.18,1.08,.90),leafTone.z);
        #else
        vec3 sssSun=normalize(vec3(-.63,mix(.73,.26,foliageDusk),.295));
        vec3 sssView=normalize(cameraPosition-vFoliageWorld);
        vec3 sssN=normalize(vFoliageN);
        float sssBack=pow(clamp(dot(-sssView,sssSun),0.,1.),2.4);
        float sssWrap=clamp(dot(sssN,sssSun)*.5+.5,0.,1.);
        float sssSky=clamp(sssN.y*.5+.5,0.,1.);
        vec3 sssCol=diffuseColor.rgb*vec3(1.12,1.05,.96);
        // Genshin spherical-crown anime cel foliage: luminous golden-lit crowns vs cool turquoise-periwinkle bellies.
        float foliagePatch=sin(vFoliageWorld.x*2.6+vFoliageWorld.z)*sin(vFoliageWorld.y*3.7-vFoliageWorld.z*.65);
        float rawBand=sssWrap*.28+sssSky*.22+.50*crownHeight+.108*foliagePatch;
        float bank=smoothstep(.34,.64,rawBand);
        float celRim=pow(1.-clamp(abs(dot(sssN,sssView)),0.,1.),2.4)*smoothstep(.15,.85,crownHeight+sssWrap*.4);
        vec3 coolLeaf=mix(vec3(.54,.74,1.02),vec3(.64,.56,.94),foliageDusk);
        vec3 warmLeaf=mix(vec3(1.20,1.10,.86),vec3(1.26,.92,.66),foliageDusk);
        vec3 pigment=mix(sssCol,vec3(.12,.30,.28),.11*(1.-bank))*mix(vec3(1.),vec3(.18,.28,.46),nightDepth);
        outgoingLight=mix(outgoingLight,pigment*mix(coolLeaf,warmLeaf,bank),.50);
        outgoingLight+=(1.-nightDepth*.92)*sssCol*(.12+.14*bank+.36*sssBack)*mix(vec3(1.,.96,.74),vec3(1.20,.78,.42),foliageDusk);
        outgoingLight+=mix(vec3(1.02,.95,.72),vec3(1.24,.78,.42),foliageDusk)*celRim*.20*(1.-nightDepth*.75);
        outgoingLight+=vec3(.18,.32,.60)*celRim*nightDepth*.38;
        outgoingLight*=mix(vec3(.62,.76,.92),vec3(1.15,1.06,.92),bank*.55+crownHeight*.45);
        #endif
        #include <opaque_fragment>`)},e.customProgramCacheKey=()=>`moonbay-foliage-sss-v2`,e.needsUpdate=!0}function Oi(e,t=!1){let n=e.index?e.toNonIndexed():e.clone();for(let e of Object.keys(n.attributes))e!==`position`&&e!==`normal`&&e!==`uv`&&!(t&&e===`color`)&&n.deleteAttribute(e);return n.getAttribute(`normal`)||n.computeVertexNormals(),n}function ki(e,t){let n=e.clone();return n.transparent=!0,n.opacity=t,n.depthWrite=!1,n.forceSinglePass=!0,n.alphaTest=e.alphaTest*t,n}function Ai(e,t,n){let r=[],i=new Map,a=t!==void 0&&Ti.has(t),o=e=>{let t=i.get(e);return t||(t=ki(e,.24),i.set(e,t)),t};e.updateMatrixWorld(!0);let s=new Map,c=[];e.traverse(t=>{if(!(t instanceof I))return;let r=!1;for(let n=t;n&&n!==e;n=n.parent)if(n.name===`canopy`){r=!0;break}if(r&&a)for(let e of Array.isArray(t.material)?t.material:[t.material])Di(e,n);let i=t.geometry.clone().applyMatrix4(t.matrixWorld);if(Array.isArray(t.material)){i.computeBoundingBox();let e=i.boundingBox;c.push({geometry:i,material:t.material,canopy:r,fadeMaterial:r?t.material.map(o):void 0,localCenter:e.getCenter(new j),radius:Math.max(1.4,e.getSize(new j).length()*.28)});return}let l=s.get(t.material);if(l&&l.canopy===r)l.geos.push(i);else if(!l)s.set(t.material,{canopy:r,geos:[i]});else{i.computeBoundingBox();let e=i.boundingBox;c.push({geometry:i,material:t.material,canopy:r,fadeMaterial:r?o(t.material):void 0,localCenter:e.getCenter(new j),radius:Math.max(1.4,e.getSize(new j).length()*.28)})}});for(let[e,{canopy:t,geos:n}]of s){let i;if(n.length===1)i=n[0];else{let a=n.map(e=>Oi(e,!0)),s=se(a,!1);if(a.forEach(e=>e.dispose()),s)n.forEach(e=>e.dispose()),i=s;else{for(let i of n){i.computeBoundingBox();let n=i.boundingBox;r.push({geometry:i,material:e,canopy:t,fadeMaterial:t?o(e):void 0,localCenter:n.getCenter(new j),radius:Math.max(1.4,n.getSize(new j).length()*.28)})}continue}}i.computeBoundingBox();let a=i.boundingBox,s=a.getCenter(new j),c=Math.max(1.4,a.getSize(new j).length()*.28),l=t?o(e):void 0;r.push({geometry:i,material:e,canopy:t,fadeMaterial:l,localCenter:s,radius:c})}return[...r,...c]}function ji(e){let t=e.index?e.toNonIndexed():e.clone(),n=t.getAttribute(`position`),r=t.getAttribute(`uv`),i=[],a=[],o=(e,t,n,o,s)=>{i.push(e,t,n),r&&a.push(o,s)},s=new j,c=new j,l=new j,d=new j,f=new j,p=new j;for(let e=0;e<n.count;e+=3){s.fromBufferAttribute(n,e),c.fromBufferAttribute(n,e+1),l.fromBufferAttribute(n,e+2);let t=r?r.getX(e):0,i=r?r.getY(e):0,a=r?r.getX(e+1):0,u=r?r.getY(e+1):0,m=r?r.getX(e+2):0,h=r?r.getY(e+2):0;if(Math.max(s.distanceTo(c),c.distanceTo(l),l.distanceTo(s))>.72){d.addVectors(s,c).multiplyScalar(.5),f.addVectors(c,l).multiplyScalar(.5),p.addVectors(l,s).multiplyScalar(.5);let e=(t+a)*.5,n=(i+u)*.5,r=(a+m)*.5,g=(u+h)*.5,_=(m+t)*.5,v=(h+i)*.5;o(s.x,s.y,s.z,t,i),o(d.x,d.y,d.z,e,n),o(p.x,p.y,p.z,_,v),o(d.x,d.y,d.z,e,n),o(c.x,c.y,c.z,a,u),o(f.x,f.y,f.z,r,g),o(p.x,p.y,p.z,_,v),o(f.x,f.y,f.z,r,g),o(l.x,l.y,l.z,m,h),o(d.x,d.y,d.z,e,n),o(f.x,f.y,f.z,r,g),o(p.x,p.y,p.z,_,v)}else o(s.x,s.y,s.z,t,i),o(c.x,c.y,c.z,a,u),o(l.x,l.y,l.z,m,h)}for(let e=0;e<i.length;e+=3){let t=i[e],n=i[e+1],r=i[e+2],a=Math.hypot(t,r);if(a<.05)continue;let o=Math.sin(n*4.8+Math.sin(t*1.7+r*1.5)*.9)*.052+Math.cos(n*9.4-t*2.1+r*1.9)*.022,s=(o+Math.sin(t*3.1-r*2.7+n*1.6)*.032)*Math.min(1,n*.9);i[e]=t+t/a*s,i[e+1]=n+o*.28,i[e+2]=r+r/a*s}let m=new v;return m.setAttribute(`position`,new u(i,3)),r&&m.setAttribute(`uv`,new u(a,2)),m.computeVertexNormals(),t.dispose(),m}function Mi(e,t){let n=[];if(e.updateMatrixWorld(!0),e.traverse(e=>{e instanceof I&&n.push(e)}),!n.length||!n.every(e=>e.name.startsWith(t+`-`)))return;let r=n[0].material;if(!(!(r instanceof V)||n.some(e=>e.material!==r))){if(!r.userData.genshinRock){r.userData.genshinRock=!0;let e=r.onBeforeCompile,t=r.customProgramCacheKey();r.onBeforeCompile=(t,n)=>{e.call(r,t,n),t.uniforms.rockDusk=W.dusk,t.uniforms.rockDark=W.dark,t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 rkWorld; varying vec3 rkNormal;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
          #ifdef USE_INSTANCING
            rkWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
            rkNormal=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
          #else
            rkWorld=(modelMatrix*vec4(transformed,1.)).xyz;
            rkNormal=normalize(mat3(modelMatrix)*objectNormal);
          #endif`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 rkWorld; varying vec3 rkNormal; uniform float rockDusk,rockDark;`).replace(`#include <color_fragment>`,`#include <color_fragment>
          vec3 rN=normalize(rkNormal);
          float rStrata=.5+.5*sin(rkWorld.y*3.2+sin(rkWorld.x*.46+rkWorld.z*.42)*1.5);
          float rCrack=smoothstep(.12,.38,abs(sin(rkWorld.y*6.4+sin(rkWorld.x*.9-rkWorld.z*.7)*1.4)));
          float rNoise=.5+.5*sin(rkWorld.x*1.7+sin(rkWorld.z*1.9))*cos(rkWorld.z*1.5+rkWorld.y*1.1);
          float rNdl=dot(rN,normalize(vec3(-.63,mix(.73,.24,rockDusk),.295)));
          float rCel=smoothstep(-.18,.38,rNdl);
          // Hand-painted Genshin Mondstadt/Fontaine stratified coastal limestone with crisp strata crevices & moss ledges.
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.80,.82),.60);
          diffuseColor.rgb*=(.88+.12*rCrack);
          diffuseColor.rgb*=mix(vec3(.96,1.02,1.12),vec3(1.24,1.18,1.08),rCel*.68+rStrata*.32);
          float moss=smoothstep(.66,.90,rN.y+(rNoise-.5)*.28)*smoothstep(.65,2.4,rkWorld.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.52,.19)*(.82+.34*rNoise),moss*.48);`).replace(`#include <opaque_fragment>`,`
          // Airy Genshin cel sky-bounce & crisp sunlit/dusk/moonlight rim on sculpted limestone edges.
          vec3 rN2=normalize(rkNormal);
          float rFace=clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.);
          float rRim=pow(1.-rFace,2.8)*smoothstep(-.25,.60,dot(rN2,normalize(vec3(-.63,mix(.73,.24,rockDusk),.295)))+rN2.y*.4);
          outgoingLight+=diffuseColor.rgb*vec3(.17,.21,.28)*(1.-rockDark*.88);
          outgoingLight+=mix(vec3(.98,.94,.82),vec3(1.22,.76,.40),rockDusk)*rRim*.20*(1.-rockDark);
          if(rockDark>.01)outgoingLight+=vec3(.14,.26,.48)*rRim*rockDark+vec3(.03,.06,.14)*max(0.,rN2.y)*rockDark;
          #include <opaque_fragment>`)},r.customProgramCacheKey=()=>t+`|genshin-rock-v2`,r.needsUpdate=!0}return n.map(e=>({name:e.name,geometry:ji(e.geometry.clone().applyMatrix4(e.matrixWorld)),material:r}))}}function Ni(e){let t=e.y??U(e.x,e.z).y;if(t<=.15)return t;let n=.49*(e.scale??1),r=U(e.x,e.z).y,i=Math.max(...[[n,0],[-n,0],[0,n],[0,-n]].map(([t,n])=>Math.abs(U(e.x+t,e.z+n).y-r)));return t-Math.min(.18,i*.37)}var Pi={"157:40":{x:158.03,z:39.92,bury:.27,width:.75,depth:.79,turn:-.16},"150:58":{x:152,z:57.6,bury:.39,width:.71,depth:.79,turn:.12},"201:51.4":{x:200.2,z:50.7,bury:.7,width:.87,depth:.72,turn:.11}};function Fi(e,t){let n=t.y??U(t.x,t.z).y,r=e===`cliff-rock`?Pi[t.x+`:`+t.z]:void 0,i=r?.x??t.x,a=r?.z??t.z,o=t.yaw+(r?.turn??0),[s,c,l]=t.stretch??[1,1,1],u=[s*(r?.width??1),c,l*(r?.depth??1)],d={x:i,y:n-(r?.bury??0),z:a,yaw:o,stretch:u};if(e===`shore-rock`)return{...d,y:Ni(t)};if(!t.stretch)return d;let f=Math.sin(o),p=Math.cos(o),m=1.07*u[2]*(t.scale??1),h=d.y-U(i+f*m,a+p*m).y;if(h<=.05)return d;let g=Math.min(.82,h*.46);return{...d,x:i-f*g,y:d.y-Math.min(.55,h*.38),z:a-p*g}}var Ii={"green-tree":[{from:[121.56,123.74],to:[113.8,126],scale:.86}],"gold-tree":[{from:[108.43,119.16],to:[100.9,131.2],scale:1.05},{from:[126.1,122.1],to:[130.2,124.8],scale:1.42},{from:[137.87,114.6],to:[143.9,109.1],scale:.84},{from:[149.07,91.01],to:[160.1,83.5],scale:1.08}],"pink-tree":[{from:[87.85,114.41],to:[77.85,100.41]},{from:[103,123],to:[101.8,123.6],scale:1.72},{from:[201.37,151.63],to:[187.37,140.63]}],pine:[{from:[136,114],to:[132.5,126]},{from:[97,119],to:[96.2,120.2]},{from:[89,151],to:[88,152]},{from:[146.1,136],to:[140.1,135]},{from:[173.5,119.5],to:[177.5,118.5]},{from:[181,123.8],to:[188,123.8]},{from:[182.7,130],to:[192.5,134]},{from:[147,40],to:[142,35]},{from:[197.11,148.36],to:[201.5,155]},{from:[161.92,128.26],to:[165.8,138.3]},{from:[162.23,133.62],to:[161.2,136.6]},{from:[108,123],to:[108.8,123.3]}],palm:[{from:[196,77],to:[195.8,78.2],scale:1.05},{from:[218,76],to:[204.2,62.2]}],"market-stall":[{from:[96,49],to:[95,52.8]},{from:[91.7,42],to:[91.5,43.4]}],"market-canopy":[{from:[52,45],to:[52,49]}],"market-cart":[{from:[74,55],to:[75.5,52.2]},{from:[86.4,56.6],to:[90.5,56.2]}],bench:[{from:[102.4,86],to:[107.2,85.5]},{from:[104.5,94],to:[107.8,93.2]},{from:[105,99],to:[110.6,98]},{from:[34,93],to:[40,95]},{from:[164.3,152.4],to:[156.2,150.6]}],"flower-bed":[{from:[112.6,109.5],to:[113,107.6]},{from:[129.4,109.5],to:[128.6,104.8]}],lamp:[{from:[53,122],to:[49,121]},{from:[113.65,112],to:[114.28,112.1]},{from:[128.35,112],to:[127.72,112.1]}]};function Li(e,t){let n=Array.from({length:t},()=>[]),r=new Map;for(let i of e){let e=Math.abs(Math.round(19*i.x+13*i.z))%t,a=e,o=-1;for(let r=0;r<t;r++){let s=(e+r)%t,c=1/0;for(let e of n[s])c=Math.min(c,(i.x-e.x)**2+(i.z-e.z)**2);c>o&&(o=c,a=s)}n[a].push(i),r.set(i,a)}return r}function Ri(e,t){e.updateMatrixWorld(!0);let n=[];e.traverse(r=>{if(!(r instanceof I))return;let i=r,a=!1;for(;i&&i!==e;){if(i.name===`canopy`){a=!0;break}i=i.parent}if(a!==t)return;let o=r.geometry.index?r.geometry.toNonIndexed():r.geometry.clone();for(let e of Object.keys(o.attributes))e!==`position`&&e!==`normal`&&e!==`uv`&&o.deleteAttribute(e);o.getAttribute(`normal`)||o.computeVertexNormals(),o.getAttribute(`uv`)||o.setAttribute(`uv`,new u(new Float32Array(o.getAttribute(`position`).count*2),2));let s=(Array.isArray(r.material)?r.material[0]:r.material).color??new A(16777215),c=new Float32Array(o.getAttribute(`position`).count*3);for(let e=0;e<c.length;e+=3)c[e]=s.r,c[e+1]=s.g,c[e+2]=s.b;o.setAttribute(`color`,new u(c,3)),o.applyMatrix4(r.matrixWorld),n.push(o)});let r=n.length?se(n):null;return n.forEach(e=>e.dispose()),r}function zi(e){e.updateMatrixWorld(!0);let t=[],n=new S;return e.traverse(e=>{if(!(e instanceof I))return;let r=e.geometry.index?e.geometry.toNonIndexed():e.geometry.clone();r.getAttribute(`normal`)||r.computeVertexNormals(),r.applyMatrix4(e.matrixWorld),n.getNormalMatrix(e.matrixWorld);let i=r.getAttribute(`position`),a=r.getAttribute(`normal`),o=r.getAttribute(`uv`),s=new Float32Array(a.count*3),c=new j;for(let e=0;e<a.count;e++)c.fromBufferAttribute(a,e).applyMatrix3(n).normalize(),s[e*3]=c.x,s[e*3+1]=c.y,s[e*3+2]=c.z;let l=Array.isArray(e.material)?e.material:[e.material],u=r.groups.length&&l.length>1?r.groups:[{start:0,count:i.count,materialIndex:0}];for(let e of u){let n=Math.min(e.count,i.count-e.start);if(n<=0)continue;let r=i.array.slice(e.start*3,(e.start+n)*3),a=s.slice(e.start*3,(e.start+n)*3),c=o?o.array.slice(e.start*2,(e.start+n)*2):null;t.push({position:r,normal:a,uv:c,material:l[e.materialIndex??0]})}r.dispose()}),t}function Bi(e,t){if(e.length<3)return[];let n=[];for(let r=0;r<e.length;r++){let i=e[r],a=e[(r+1)%e.length],o=t(i),s=t(a),c=o>=-1e-5,l=s>=-1e-5;if(c&&n.push(i),c!==l){let e=o/(o-s);n.push({u:i.u+(a.u-i.u)*e,ly:i.ly+(a.ly-i.ly)*e,s:i.s+(a.s-i.s)*e,nx:i.nx+(a.nx-i.nx)*e,ny:i.ny+(a.ny-i.ny)*e,nz:i.nz+(a.nz-i.nz)*e,tx:i.tx+(a.tx-i.tx)*e,ty:i.ty+(a.ty-i.ty)*e})}}return n.length>=3?n:[]}function Vi(e){return e.find(e=>{let{position:t,normal:n}=e;for(let e=0;e<t.length;e+=9)if((n[e+1]+n[e+4]+n[e+7])/3>.96&&(t[e+1]+t[e+4]+t[e+7])/3>.312)return!0;return!1})??e[0]}function Hi(e){let{position:t,normal:n,uv:r}=e;if(!r)return[.25,.25,.75,.75];for(let e=0;e<t.length;e+=9){let i=(n[e+1]+n[e+4]+n[e+7])/3,a=(t[e+1]+t[e+4]+t[e+7])/3;if(i<.96||a<.312)continue;let o=e/3*2,s=[r[o],r[o+2],r[o+4]],c=[r[o+1],r[o+3],r[o+5]],l=Math.min(...s),u=Math.max(...s),d=Math.min(...c),f=Math.max(...c);if(u-l<.02&&f-d<.02)continue;let p=(s[0]+s[1]+s[2])/3,m=(c[0]+c[1]+c[2])/3;return[p+(l-p)*.45,m+(d-m)*.45,p+(u-p)*.45,m+(f-m)*.45]}return[.4,.4,.6,.6]}function Ui(e,t,n,r,i,a,o,s){let c=e.b,[l,d]=a,f=Math.hypot(l,d),p=l/f,m=d/f,h=-m,g=p,_=.052,y=.008,b=c.y+.003,x=c.y-.322,S=(t.a===c?t.b:t.a).at,C=Math.hypot(S[0]-c.at[0],S[1]-c.at[1]),w=-(S[1]-c.at[1])/C,T=(S[0]-c.at[0])/C;w*p+T*m<0&&(w=-w,T=-T);let E=(e.a.at[0]-c.at[0])*h+(e.a.at[1]-c.at[1])*g<0,D=E?[n,r]:[w,T],O=E?[w,T]:[n,r],k=(e,t,n)=>{let r=e*p+t*m,a=e*h+t*g;return[(-i-n*a)/r,(i-n*a)/r]},[A,j,M,ee]=Hi(o),te=[],N=[],ne=[],P=(e,t,n)=>[c.at[0]+t*p+e*h,n,c.at[1]+t*m+e*g],F=(e,t,n,r,i,a,o)=>{let s=t[0]-e[0],c=t[1]-e[1],l=t[2]-e[2],u=n[0]-e[0],d=n[1]-e[1],f=n[2]-e[2],p=c*f-l*d,m=l*u-s*f,h=s*d-c*u,g=Math.hypot(p,m,h)||1;p/=g,m/=g,h/=g,te.push(...e,...t,...n),N.push(p,m,h,p,m,h,p,m,h),ne.push(r,i,a,i,a,o)},I=[[-.052,0,D,[[-.052,x],[0,x],[0,b],[-.044,b],[-.052,b-y]]],[0,_,O,[[0,x],[_,x],[_,b-y],[.044,b],[0,b]]]],L=.5*(x+b);for(let[e,t,[n,r],i]of I){for(let e=0;e<i.length;e++){let[t,a]=i[e],[o,s]=i[(e+1)%i.length];if(Math.abs(t)<1e-6&&Math.abs(o)<1e-6)continue;let[c,l]=k(n,r,t),[u,d]=k(n,r,o),f=P(t,c,a),p=P(t,l,a),m=P(o,d,s),h=P(o,u,s);F(f,p,m,A,j,M,ee),F(f,m,h,A,j,M,ee)}let a=.5*(e+t),[o,s]=k(n,r,a),c=P(a,o,L),l=P(a,s,L);for(let e=0;e<i.length;e++){let[t,a]=i[e],[o,s]=i[(e+1)%i.length],[u,d]=k(n,r,t),[f,p]=k(n,r,o);F(c,P(o,f,s),P(t,u,a),A,j,M,ee),F(l,P(t,d,a),P(o,p,s),A,j,M,ee)}}let R=new v;R.setAttribute(`position`,new u(te,3)),R.setAttribute(`normal`,new u(N,3)),R.setAttribute(`uv`,new u(ne,2));let z=s.get(o.material)??[];z.push(R),s.set(o.material,z)}function Wi(e,t,n,r){let i=e.a.at;e.b.at;let{d:a,w:o,tx:s,tz:c,nx:l,nz:d,aEdge:f,bEdge:p}=Ge(e,.03),m=-l,h=-d,g=-(f[0]*s+f[1]*c),_=-(p[0]*s+p[1]*c),y=Math.min(0,-Math.abs(g)),b=Math.max(a,a+Math.abs(_)),[x,S,C]=G[`dock-deck`].size,w=x/2,T=Math.max(1,Math.round((b-y)/S)),E=(b-y)/T,D=E/S;for(let n of t){let t=[],l=[],d=[],f=n.position,p=n.normal,b=n.uv;for(let n=0;n<T;n++){let r=y+(n+.5)*E;for(let n=0;n<f.length;n+=9){let u=[];for(let e=0;e<3;e++){let t=n/3+e;u.push({u:f[n+e*3]/w,ly:f[n+e*3+1],s:r+f[n+e*3+2]*D,nx:p[n+e*3],ny:p[n+e*3+1],nz:p[n+e*3+2],tx:b?b[t*2]:0,ty:b?b[t*2+1]:0})}let v=Bi(u,e=>e.s-e.u*g);v=Bi(v,e=>a+e.u*_-e.s);for(let n=1;n+1<v.length;n++)for(let r of[v[0],v[n],v[n+1]]){let n=Math.max(.05,a+r.u*(_-g)),u=Math.min(1,Math.max(0,(r.s-r.u*g)/n)),f=e.a.y+(e.b.y-e.a.y)*u;t.push(i[0]+r.u*o*m+r.s*s,f+(r.ly-C),i[1]+r.u*o*h+r.s*c);let p=Math.hypot(r.nx,r.ny,r.nz)||1;l.push((r.nx*m+r.nz*s)/p,r.ny/p,(r.nx*h+r.nz*c)/p),d.push(r.tx,r.ty)}}}if(!t.length)continue;let x=new v;x.setAttribute(`position`,new u(t,3)),x.setAttribute(`normal`,new u(l,3)),x.setAttribute(`uv`,new u(d,2));let S=r.get(n.material)??[];S.push(x),r.set(n.material,S)}let O=Ve.find(t=>t.deck&&t!==e&&t.surface===`wood`&&(t.a===e.b||t.b===e.b));O&&!n.has(e.b)&&t.length&&(n.add(e.b),Ui(e,O,l,d,o,p,Vi(t),r))}function Gi(){let e=new pe;return e.register(t=>(t.textureLoader=new ve(e.manager),{name:`Moonbay3dEmbeddedTextures`})),e}async function Ki(e,t=(e,t)=>e.loadAsync(t),n=()=>!0){let r=Gi(),i=Object.entries(Gr).map(([e,t])=>[e.slice(9,-4),t]).filter(([e])=>n(e));e?.addTotal(i.length);let o=new Map,s=(await Promise.allSettled(i.map(async([n,i])=>{if(!Object.hasOwn(G,n))throw Error(`Unknown Moonbay model `+n);let{scene:s}=await t(r,i);await mr(s),e?.step();let c=new a,l=new a;s.updateMatrixWorld(!0);for(let e of s.children)(e.name.startsWith(`Seafront`)?l:c).expandByObject(e);let u=c.getSize(new j),[d,f,p]=G[n].size;if(!l.isEmpty()&&!c.clone().expandByScalar(1.55).containsBox(l)||Math.abs(u.x/d-1)>.12||Math.abs(u.z/f-1)>.12||Math.abs(u.y/p-1)>.12||Math.abs(c.min.y)>.1||Math.abs(c.min.x+c.max.x)>.14||Math.abs(c.min.z+c.max.z)>.14)throw Te(s),Error(`GLB dimensions or origin do not match the handoff: `+n);o.set(n,{model:s,official:!0})}))).find(e=>e.status===`rejected`);if(s)throw o.forEach(({model:e})=>Te(e)),s.reason;return o}function qi(e,t=1.6){e.updateMatrixWorld(!0);let n=1/0,r=-1/0,i=1/0,a=-1/0,o=new j;return e.traverse(e=>{if(!(e instanceof I))return;let s=e.geometry.getAttribute(`position`);if(s)for(let c=0;c<s.count;c++)o.fromBufferAttribute(s,c).applyMatrix4(e.matrixWorld),o.y>=-.05&&o.y<=t&&(o.x<n&&(n=o.x),o.x>r&&(r=o.x),o.z<i&&(i=o.z),o.z>a&&(a=o.z))}),!Number.isFinite(n)||r-n<.05||a-i<.05?null:{cx:(n+r)*.5,cz:(i+a)*.5,w:r-n,d:a-i}}function Ji(e){e.updateMatrixWorld(!0);let t=[],n=[],r=new j,i=1/0,a=-1/0,o=1/0;if(e.traverse(e=>{if(!(e instanceof I))return;let s=e.geometry.getAttribute(`position`);if(s)for(let c=0;c<s.count;c++)r.fromBufferAttribute(s,c).applyMatrix4(e.matrixWorld),r.y>=-.03&&r.y<=.12&&(t.push(r.x),n.push(r.z),r.x<i&&(i=r.x),r.x>a&&(a=r.x),r.z<o&&(o=r.z))}),!t.length||a-i<.5)return null;let s=(i+a)*.5,c=(a-i)*.26,l=1/0,u=-1/0,d=-1/0;for(let e=0;e<t.length;e++)Math.abs(t[e]-s)>c&&(t[e]<l&&(l=t[e]),t[e]>u&&(u=t[e]),n[e]>d&&(d=n[e]));if(!Number.isFinite(d))return null;let f=1/0,p=-1/0,m=-1/0;for(let e=0;e<t.length;e++)n[e]>d+.05&&(t[e]<f&&(f=t[e]),t[e]>p&&(p=t[e]),n[e]>m&&(m=n[e]));let h=Number.isFinite(m)&&p-f>.3?{minX:f,maxX:p,maxZ:m}:void 0;return{minX:l,maxX:u,minZ:o,maxZ:d,steps:h}}function Yi(e,t){let n=e.scale??1,[r,,i]=e.stretch??[1,1,1],a=Math.cos(e.yaw),o=Math.sin(e.yaw),s=1/0,c=(t,c)=>{let l=e.x+t*r*n*a+c*i*n*o,u=e.z-t*r*n*o+c*i*n*a,d=U(l,u).y;d<s&&(s=d)};for(let e=0;e<=4;e++){let n=t.minX+(t.maxX-t.minX)*(e/4);for(let e=0;e<=4;e++)c(n,t.minZ+(t.maxZ-t.minZ)*(e/4))}if(t.steps)for(let e of[t.steps.minX,(t.steps.minX+t.steps.maxX)*.5,t.steps.maxX])c(e,t.steps.maxZ);return s}function Xi(){let e=new Uint8Array(65536),t=(e,t)=>{let n=Math.sin(e*127.1+t*311.7)*43758.5453;return n-Math.floor(n)};for(let n=0;n<128;n++)for(let r=0;r<128;r++){let i=n>>5,a=(i&1)*32,o=r+a&63,s=n&31,c=r+a>>6&1,l=o<2||o>62||s<2||s>30,u=s===2||o===2?10:s===30||o===62?-10:0,d=(t(c+i*3.1,i*7.3)-.5)*14,f=(t(r,n)-.5)*9,p=l?-34+f*.4:d+u+f,m=(n*128+r)*4;e[m]=Math.max(0,Math.min(255,Math.round(220+p))),e[m+1]=Math.max(0,Math.min(255,Math.round(207+p*.96))),e[m+2]=Math.max(0,Math.min(255,Math.round(184+p*.9))),e[m+3]=255}let n=new F(e,128,128,h);return n.colorSpace=k,n.wrapS=n.wrapT=p,n.magFilter=b,n.minFilter=_,n.generateMipmaps=!0,n.anisotropy=8,n.needsUpdate=!0,n}function Zi(e,t,n,r,i){let a=[],o=[],s=[],c=[],l=.045,d=-t,f=1.45,p=[1,.995,.985],m=[.72,.7,.67],h=(e,t,u,h)=>{let g=(t-e)*n,_=(h-u)*i,v=(l-d)*r,y=(e,t,n,r,i,l,u)=>{let d=l/f,h=u/.92,g=[[...e,0,0,m],[...t,d,0,m],[...n,d,h,p],[...r,0,h,p]];for(let e of[0,1,2,0,2,3]){let[t,n,r,l,u,d]=g[e];a.push(t,n,r),o.push(...i),s.push(l,u),c.push(...d)}};y([e,d,h],[t,d,h],[t,l,h],[e,l,h],[0,0,1],g,v),y([t,d,u],[e,d,u],[e,l,u],[t,l,u],[0,0,-1],g,v),y([t,d,h],[t,d,u],[t,l,u],[t,l,h],[1,0,0],_,v),y([e,d,u],[e,d,h],[e,l,h],[e,l,u],[-1,0,0],_,v);let b=[[e,l,h,0,0],[t,l,h,g/f,0],[t,l,u,g/f,_/f],[e,l,u,0,_/f]];for(let e of[0,1,2,0,2,3]){let[t,n,r,i,l]=b[e];a.push(t,n,r),o.push(0,1,0),s.push(i,l),c.push(...p)}},g=.012;h(e.minX+g,e.maxX-g,e.minZ+g,e.maxZ-g),e.steps&&h(e.steps.minX+g,e.steps.maxX-g,e.maxZ-.08,e.steps.maxZ-g);let _=new v;return _.setAttribute(`position`,new u(a,3)),_.setAttribute(`normal`,new u(o,3)),_.setAttribute(`uv`,new u(s,2)),_.setAttribute(`color`,new u(c,3)),_}function Qi(e,i,s=[],l=new Map,d,p,m){let h=Le(),g=h!==`desktop`,_=h===`phone`,y=new class extends f{updateMatrixWorld(e=!1){if(e||this.matrixWorldNeedsUpdate){super.updateMatrixWorld(!0);return}for(let e of E)e.visible&&e.updateMatrixWorld()}},b=ke.map(e=>zn(e.id,[e])[0]),S=jn(),{textures:C,terrainMaterial:w,atlas:T}=Ze(d,m,b,S.clock),E=new Set,k=[];y.matrixAutoUpdate=!1;let M=[],te=new WeakMap,N=[],P=[],F=new Set,R=new Set,z=!0,B=1,ie=!0,ae=0;function oe(){P.length=0,F.clear();for(let{root:e,bounds:t,range:n}of N)if(e instanceof L){if(!e.count){P.push(e);continue}if(!gr||n.fades)continue;let t=e.instanceMatrix.array,r=(n.distance*B)**2,i=!1;for(let n=0;n<e.count*16;n+=16)if((t[n+12]-Xt)**2+(t[n+14]-Zt)**2<=r){i=!0;break}i||F.add(e)}else if(n.fades){let r=n.distance*Y()+4;(t.center.x-Xt)**2+(t.center.z-Zt)**2>(r+t.radius)**2&&P.push(e)}else if(gr){let r=n.distance*B;(t.center.x-Xt)**2+(t.center.z-Zt)**2>(r+t.radius)**2&&F.add(e)}z=!1,le()}function le(){let e=ie;ie=!1;for(let t of Mn){for(let n of t.near)et.set(n,!t.away&&!F.has(n),0,e);et.set(t.far,t.away&&!F.has(t.far),1,e)}for(let{root:t,range:n}of N)!n.fades&&!R.has(t)&&et.set(t,!F.has(t),0,e)}let ue=[];function de(e){e.visible&&(e.visible=!1,ue.push(e))}function fe(e,t){let n=performance.now();n-ae>500&&(ie=!0,z=!0),ae=n;let r=g?115:175;function i(t){let{x:n,z:i}=t.position;(n||i)&&(e.x-n)**2+(e.z-i)**2>r*r&&de(t)}if(t?.visible)for(let e of t.children)i(e);for(let e of M)i(e);z&&oe();for(let e of P)de(e)}function pe(){for(let e of ue)e.visible=!0;ue.length=0}let ge=1/0,_e=1/0,ve=!1;function be(){for(let e of y.children)E.has(e)||e.traverse(e=>{e.matrixAutoUpdate&&(e.updateMatrix(),e.matrixAutoUpdate=!1,e.matrixWorldNeedsUpdate=!0)});y.updateMatrixWorld(!0),N.length=0;let e=new a;y.traverse(t=>{let n=te.get(t);if(n===void 0)return;let r=new me;t instanceof L||e.setFromObject(t).getBoundingSphere(r),N.push({root:t,bounds:r,range:n})}),z=!0;for(let e of[$t,en,tn])for(let t of e.values())t.box.setFromObject(t.group);ge=1/0}let Se=ke.filter(e=>e.id===`shore-rock`&&(e.y??0)<=.13&&je(e.x,e.z)<1.3).map(e=>[e.x,e.z,1.17*(e.scale??1)*(e.stretch?.[0]??1)]),Ce=new Float32Array(69649),we=We(w,Ce),Ee=Ye(d.water,Se,Ce),De=$e(C.rock);for(let e of we)te.set(e,{distance:135}),e.renderOrder=5;S.mesh.layers.enable(2);let Pe=Qn();Pe.layers.enable(2);let Re=Xn(we,S.clock,g,b,T),Xe=Re.group,at=nr(S.clock);Xe.add(Wn(b,g,Re.canPlant,W.dark)),Xe.traverse(e=>e.layers.set(1)),at.traverse(e=>e.layers.enable(2));let ot=er(S.clock,g),st=tr(),ct=$n(S.clock,g),lt=ir(S.clock,g),ut=ar(S.clock,g),dt=or(S.clock),ft=sr(S.clock,g);st.layers.set(1),Un(st,`prop`);let pt=Wr(W),mt=nt(W,b);y.add(Pe,Xe,at,ot,st,mt,ct,lt,ut,dt,ft);let ht=rt,gt=G.fountain.size,_t=_n(ht.x,U(ht.x,ht.z).y,ht.z,gt[0]*ht.scale,gt[2]*ht.scale*ht.stretch[1],{reflectLayer:2,onReflect:e=>S.setReflectMode(e)}),vt=cr(),yt=Ae,[bt,xt,St]=G.crescent.size.map((e,t)=>e*yt.scale*yt.stretch[t]),Ct=new a(new j(yt.x-bt/2,yt.y,yt.z-xt/2),new j(yt.x+bt/2,yt.y+St,yt.z+xt/2)),K=[],wt=[],Tt=De.map(e=>e.geometry),Et=[],Dt=[],Ot=Si(),kt=Ci(),At=gi(K,wt,_),jt=xi();for(let e of[At,kt,jt])qe(e,m.maps.grain),Un(e,`arch`);g&&(kt.castShadow=!1),Ee.layers.set(1),Ot.traverse(e=>{e instanceof I&&e.layers.set(1)}),kt.layers.set(1),At.traverse(e=>{e instanceof I&&e.layers.enable(2)}),jt.traverse(e=>{e instanceof I&&e.layers.enable(2)}),y.add(S.mesh,...we,...De,Ee,_t.group,At,Ot,jt,kt);let Mt=[],Nt=new Map,Pt=e=>{let t=Nt.get(e);return t||(t=ki(e,.22),Nt.set(e,t)),t},Ft=new D(..._?[88,112]:g?[112,144]:[128,172]),It=new D(..._?[62,82]:g?[78,102]:[92,130]),Lt={value:new j(Fe[0],0,Fe[1])},Rt={value:1},zt={value:new j(0,-1e4,0)},Bt=It.clone(),Vt=!g,Ht=new Map;function Ut(e,t){let n=Ht.get(e);n||(n=new Map,Ht.set(e,n));let r=n.get(t);if(r)return r;let i=e.clone(),a=e.onBeforeCompile,o=e.customProgramCacheKey();return i.onBeforeCompile=(e,n)=>{a.call(i,e,n),e.uniforms.petSight=zt,e.uniforms.fadeFocus=Lt,e.uniforms.fadeReach=Rt,e.uniforms.fadeRange={value:t},t===Bt&&(e.uniforms.flowerNight=W.dark,e.uniforms.flowerDusk=W.dusk),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
uniform vec3 petSight; uniform vec3 fadeFocus; uniform float fadeReach; uniform vec2 fadeRange;`+(Vt?`
varying float vFadeVis;`:``)).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 fadeOrigin=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
          #else
            vec3 fadeOrigin=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
          #endif
          ${t===Bt?`
          vec3 sight=petSight-cameraPosition;
          vec3 delta=fadeOrigin+vec3(0.,.45,0.)-cameraPosition;
          float u=clamp(dot(delta,sight)/max(dot(sight,sight),.01),0.,1.);
          float proximity=length(delta-sight*u);
          transformed.y*=mix(.24,1.,smoothstep(.45,1.18,proximity));`:``}
          float fadeVis=1.-smoothstep(fadeRange.x*fadeReach,fadeRange.y*fadeReach,distance(fadeOrigin.xz,fadeFocus.xz));
          ${Vt?`vFadeVis=fadeVis;`:`transformed*=fadeVis;`}
        }`),Vt&&(e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
varying float vFadeVis;
`+Hn).replace(`#include <clipping_planes_fragment>`,`#include <clipping_planes_fragment>
            if(vFadeVis<0.995 && vFadeVis<genshinBayer4(gl_FragCoord.xy)) discard;`)),t===Bt&&(e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform float flowerNight,flowerDusk;`).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
normal=normalize(normal*.48+mat3(viewMatrix)*vec3(0.,1.,0.)*.52);`).replace(`#include <opaque_fragment>`,`
            float fLuma=dot(outgoingLight,vec3(.3,.59,.11));
            outgoingLight=mix(outgoingLight,vec3(fLuma)*vec3(.82,.92,1.12),flowerNight*.42);
            outgoingLight*=mix(vec3(1.),vec3(.50,.60,.78),flowerNight);
            outgoingLight+=diffuseColor.rgb*vec3(.04,.08,.15)*flowerNight;
            outgoingLight+=diffuseColor.rgb*vec3(.14,.08,.03)*flowerDusk;
            #include <opaque_fragment>`))},i.customProgramCacheKey=()=>o+`|`+(Vt?`dither-fade`:`distance-fade`)+(t===Bt?`|flowers`:``),n.set(t,i),i}function Wt(e,t){e.traverse(e=>{e instanceof I&&(e.material=Array.isArray(e.material)?e.material.map(e=>Ut(e,t)):Ut(e.material,t))})}let Gt=[],Kt=g?42:62,qt=g?.12:-.08,Jt=0,Yt=0,Xt=Fe[0],Zt=Fe[1];function Qt(e,t,n){Xt=e,Zt=t,z=!0,Gt=Gt.filter(e=>e.mesh.parent);for(let r of Gt){let{mesh:i,all:a}=r,o=a.length/16,s=n?1/0:r.range.y*Y()+3,c=i.instanceMatrix.array,l=0;for(let r=0;r<o;r++){let i=r*16,o=a[i+12]-e,u=a[i+14]-t,d=o*o+u*u;d>s*s||!n&&d>Kt*Kt&&o*Jt+u*Yt<qt*Math.sqrt(d)||c.set(a.subarray(i,i+16),l++*16)}(l!==o||r.shown!==o)&&(i.instanceMatrix.clearUpdateRanges(),i.instanceMatrix.addUpdateRange(0,l*16),i.instanceMatrix.needsUpdate=!0);let u=l!==o||r.shown!==o;i.count=r.shown=l,u&&l&&i.computeBoundingSphere()}}let $t=new Map,en=new Map,tn=new Map,nn=(e,t)=>{let n=ni.has(t),r=!n&&ri.has(t),i=n?$t:r?en:tn,o=n?`s:`:r?`m:`:`d:`,s=(G[t].shape===`leaf`||t===`pine`)&&!g?32:n?80:256,c=Math.floor(e.x/s)*s,l=Math.floor(e.z/s)*s,u=o+s+`:`+c+`:`+l;if(!i.has(u)){let e=new f;e.name=`objects-`+u,i.set(u,{group:e,x:c+s*.5,z:l+s*.5,box:new a}),y.add(e)}return i.get(u).group},rn=new V({vertexColors:!0,transparent:!0,opacity:.22,depthWrite:!1,roughness:.9}),an=new V({vertexColors:!0,roughness:.86}),on=new V({vertexColors:!0,roughness:.92});on.onBeforeCompile=e=>{e.uniforms.stoneGrain={value:C.rock},e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 stonePosition;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        #ifdef USE_INSTANCING
          stonePosition=(instanceMatrix*vec4(transformed,1.)).xyz;
        #else
          stonePosition=transformed;
        #endif`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 stonePosition; uniform sampler2D stoneGrain;`).replace(`#include <color_fragment>`,`#include <color_fragment>
        vec2 stoneUV=vec2(stonePosition.x+stonePosition.z*.65,stonePosition.y)*vec2(.46,.61);
        float mottling=texture2D(stoneGrain,stoneUV).r;
        float layer=sin(stonePosition.y*3.3+sin(stonePosition.x*.44+stonePosition.z*.29)*.87);
        diffuseColor.rgb*=.88+.30*mottling+.041*layer;`)};let sn=new V({map:C.wood,color:16243393,roughness:.83,side:2}),cn=new V({map:C.stone,color:16769462,roughness:.83}),ln=new V({name:`Foundation stone`,map:Xi(),vertexColors:!0,roughness:.9}),un=new Map,dn=i.has(`market-sign`)||p.has(`market-sign`),q=e=>{let t=un.get(e.id)??[];t.push(e),un.set(e.id,t)};for(let[e,t]of ke.entries())t.id===`market-sign`&&!dn&&s.some(e=>e.id===`wooden-signpost`)||e>=it&&s.some(({placement:e,size:n})=>Math.hypot(t.x-e.x,t.z-e.z)<Math.max(n.x,n.z)*.5+G[t.id].size[0]*(t.scale??1)*.42)||q(t);for(let e of[-1,1]){for(let[t,[n,r,i]]of[[3.46,117.7,1.28],[3.04,118.15,1.18],[2.65,118.63,.98],[3.9,117.39,1.46],[3.19,117.46,1.1],[4.24,116.98,1.16],[2.29,119.02,.86],[3.64,118.14,1.04],[4.5,117.25,.81],[4.17,117.54,.86],[3.11,118.49,.8],[2.41,118.33,.69],[2.58,119.03,.77],[3.7,117.23,.89]].entries()){let a=[`hydrangea`,`lavender`,`daisy`,`shrub`,`daisy`,`lavender`,`daisy`,`hydrangea`,`daisy`,`hydrangea`,`shrub`,`daisy`,`hydrangea`,`shrub`][t];q({id:a,x:121+n*e,y:4.46-e*.061,z:r+e*.075,scale:i*.91,yaw:t*2.4+e})}for(let t of Oe){let n=G[t.id].size[1]*t.scale*t.stretch[2]*.5;for(let r=0;r<10;r++){let[i,a]=ze(t,e*(2.95+r*.36),n+1.05+Math.sin(r*2.4)*.36);q({id:[`lavender`,`shrub`,`daisy`,`hydrangea`][r%4],x:i,z:a,scale:.87+.31*Math.cos(r*1.76),yaw:r*2.4})}}}for(let e of b)if(!(![`pine`,`pink-tree`,`green-tree`,`gold-tree`].includes(e.id)||e.z<110||e.z>170||e.x<100||e.x>186))for(let t=0;t<5;t++){let n=t*2.4+e.x,r=.79+.26*Math.sin(t);q({id:t%2?`shrub`:t===2?`hydrangea`:`daisy`,x:e.x+Math.cos(n)*r,z:e.z+Math.sin(n)*r,yaw:n,scale:.83+.17*Math.cos(n)})}for(let[e,[t,n]]of[[60.2,67.6],[67.4,67.4],[75.8,67.2],[53.2,60.2],[138.8,236.8],[153.2,236.8],[138.4,254.2],[153.6,254.2]].entries())q({id:`flower-pot`,x:t,z:n,yaw:e*1.3,scale:1.18}),q({id:e%2?`hydrangea`:`lavender`,x:t+(e%2?.48:-.48),z:n+.25,yaw:e*2.1,scale:.95});wt.forEach(q);function fn({id:e,placement:t,object:n,size:r}){if(e===`wooden-signpost`&&dn)return;n.traverse(e=>{e instanceof I&&(e.layers.set(1),g&&r.y<=1.45&&(e.castShadow=!1))}),Un(n,t.source.startsWith(`npc_done/`)?`actor`:`prop`),y.add(n),E.add(n);let{x:i,z:a,yaw:o,collider:s}=t;if(!s)return;let c=t.source.startsWith(`npc_done/`);c&&M.push(n);let l=r.y,u=r.x*(c?.92:.96),d=r.z*(c?.9:.96),f=s===`round`?`round`:void 0,p=e===`stone-platform`,m=p?l:e===`stone-fountain`?Math.max(l,2.8):Math.max(l,1.9),h={x:i,z:a,y:n.position.y+m/2,yaw:o,w:u,h:m,d,shape:f,walkable:p,noCamera:!0,dynamic:c&&t.wander?e:void 0};return K.push(h),h}s.forEach(fn);let pn=[{a:`west-north`,b:`west-south`,c:`west-crown`,id:`west-bridge`,rail:`west-rail`,post:`west-post`},{a:`east-north`,b:`east-south`,c:`east-crown`,id:`east-bridge`,rail:`east-rail`,post:`east-post`}];for(let e of pn){let t=Me[e.a],n=Me[e.b],r=Me[e.c],a=Math.atan2(n.at[0]-t.at[0],n.at[1]-t.at[1]),o=Math.hypot(t.at[0]-n.at[0],t.at[1]-n.at[1]),s=i.has(e.id),c=e.id===`west-bridge`?1.19:1.1;q({id:e.id,x:(t.at[0]+n.at[0])/2,z:(t.at[1]+n.at[1])/2,y:s?-.04:r.y-G[e.id].size[2]-.25,yaw:a,stretch:[1,s?c:1,o/G[e.id].size[1]]})}let mn=i.has(`dock-deck`)?zi(i.get(`dock-deck`).model):null,hn=new Set,gn=new Map;for(let e of Ve.filter(e=>e.deck)){let t=e.a.at,n=e.b.at,r=n[0]-t[0],a=n[1]-t[1],o=Math.hypot(r,a),s=Math.atan2(r,a),c=-a/o,l=r/o,u=e.surface===`wood`,d=u?null:e.a.at[0]<90?pn[0]:pn[1],f=tt(e,.025);if(Tt.push(f),u&&mn)Wi(e,mn,hn,gn);else{let e=new I(f,u?sn:cn);if(e.receiveShadow=!0,y.add(e),u){let e=new I(Ke(f),sn);e.receiveShadow=!0,y.add(e)}}if(u&&mn){let{aEdge:r,bEdge:i}=Ge(e,-.09),a=Ve.some(t=>t.deck&&t.surface===`wood`&&t.b===e.a);for(let o of[-1,1]){let s=t[0]+r[0]*o,c=t[1]+r[1]*o,l=n[0]+i[0]*o,u=n[1]+i[1]*o,d=l-s,f=u-c,p=Math.hypot(d,f),m=Math.atan2(d,f),h=Math.max(1,Math.round(p/2.7)),g=e.b.y-e.a.y,_=Math.hypot(p,g)/h;for(let t=0;t<=h;t++){let n=t/h,r=s+d*n,i=c+f*n,o=e.a.y+g*n;if(a&&t===0||q({id:`dock-post`,x:r,z:i,y:o-.015,yaw:m}),t===h)continue;let l=n+.5/h,u=s+d*l,v=c+f*l,y=e.a.y+g*l;q({id:`dock-rope`,x:u,z:v,y:y+.49,yaw:m-Math.PI/2,roll:Math.atan2(g,p),stretch:[_/G[`dock-rope`].size[0],1,1]}),K.push({x:u,y:y+.92,z:v,w:.22,h:1.84,d:p/h+.12,yaw:m,noCamera:!0})}}continue}let p=Math.ceil(o/(u?2.7:2.45));for(let f of[-1,1]){let m=(e.width/2+.105)*f;for(let f=0;f<=p;f++){let h=f/p,g=t[0]+r*h+c*m,_=t[1]+a*h+l*m,v=He(e,h);if(f===0||f===p||u){let t=d?Me[d.c]:void 0,r=!!d&&i.has(d.post);if(r&&t&&f===p&&e.b===t){let t=(e.a===Me[d.a]?Me[d.b]:Me[d.a]).at,r=t[0]-n[0],i=t[1]-n[1],a=Math.hypot(r,i);q({id:d.post,x:n[0]+(c-i/a)*m*.5,z:n[1]+(l+r/a)*m*.5,y:v-.067,yaw:s*.5+Math.atan2(r,i)*.5})}else r&&t&&f===0&&e.a===t||q({id:d?.post??`dock-post`,x:g,z:_,y:v-(r?.067:.1),yaw:s})}if(f===p)continue;let y=h+.5/p,b=t[0]+r*y+c*m,x=t[1]+a*y+l*m,S=He(e,y),C=d?.rail??`dock-rope`;if((C===`west-rail`||C===`east-rail`)&&i.has(C)){let t=e.b.y-e.a.y,n=Math.hypot(o,t)/p;q({id:C,x:b,z:x,y:S-.012,yaw:s-Math.PI/2,roll:Math.atan2(t,o),stretch:[(n-.008)/G[C].size[0],1,1]})}else q({id:C,x:b,z:x,y:S+(u?.41:.015),yaw:s-Math.PI/2});K.push({x:b,y:S+.92,z:x,w:.19,h:1.84,d:o/p+.16,yaw:s,noCamera:!0})}}}for(let[e,t]of gn){let n=se(t,!1);if(t.forEach(e=>e.dispose()),!n)continue;let r=new I(n,e);r.name=`dock-spans`,r.castShadow=!g,r.receiveShadow=!0,y.add(r)}let vn=new V({name:`Landing stone`,color:16048840,roughness:.86,map:m.maps.slab[0].clone()}),yn=new V({color:16045746,roughness:.83}),bn=new ye([[.153,0],[.153,.1],[.082,.23],[.122,.37],[.083,.5],[.168,.66],[.168,.72]].map(([e,t])=>new D(e,t)),16),xn=new Set,Sn=[],Cn=new V({color:14136986,side:2,roughness:.93}),wn=[],Tn=[];for(let{a:e,b:t,rise:n,modules:i,width:a,length:o,pad:s}of Qe){let c=t.at[0]-e.at[0],l=t.at[1]-e.at[1],d=Math.atan2(c,l),f=o-2*s;for(let t=0;t<i;t++){let r=(s+(t+.5)/i*f)/o;q({id:`summit-steps`,x:e.at[0]+c*r,z:e.at[1]+l*r,y:e.y+n*t/i,yaw:d+Math.PI,stretch:[a/G[`summit-steps`].size[0],n/i/G[`summit-steps`].size[2],f/i/G[`summit-steps`].size[1]]})}let p=(a+.08)*.5,m=-l/o*p,h=c/o*p,g=[],_=[];for(let[r,u]of Ne({a:e,b:t,rise:n,modules:i,width:a,length:o,pad:s}).entries()){let n=(r<2?e.y:t.y)+.012,i=e.at[0]+c*u,a=e.at[1]+l*u;g.push(i+m,n,a+h,i-m,n,a-h),r<3&&_.push(r*2,r*2+2,r*2+1,r*2+1,r*2+2,r*2+3)}let y=new v;y.setAttribute(`position`,new u(g,3)),y.setIndex(_),Tt.push(y);for(let t of[-1,1]){let i=[],a=[0,1,2,1,3,2];for(let e of[1,2]){let n=g[e*6+(t===1?0:3)],r=g[e*6+1],a=g[e*6+2+(t===1?0:3)];i.push(n,r+.035,a,n,r-.79,a)}let d=new v;d.setAttribute(`position`,new u(i,3)),d.setIndex(a),d.computeVertexNormals(),wn.push(Oi(d)),d.dispose();let p=[],_=f-.44,y=Math.ceil(_/.69);for(let r=0;r<=y;r++){let i=(s+.22+r*_/y)/o,a=e.at[0]+c*i+t*m*1.06,u=e.at[1]+l*i+t*h*1.06,d=e.y+n*(i*o-s)/f;p.push(new j(a,d+.77,u)),Sn.push([a,d+.035,u])}let b=new x(new r(p),y*2,.105,12);Tn.push(Oi(b)),b.dispose();for(let e of[p[0],p[p.length-1]]){let t=new ce(.145,12,10).translate(e.x,e.y+.04,e.z);Tn.push(Oi(t)),t.dispose()}}xn.add(e),xn.add(t)}if(wn.length){let e=se(wn,!1);if(wn.forEach(e=>e.dispose()),e){let t=new I(e,Cn);t.name=`stair-curbs`,t.receiveShadow=!0,Un(t,`arch`),y.add(t)}}if(Tn.length){let e=se(Tn,!1);if(Tn.forEach(e=>e.dispose()),e){let t=new I(e,yn);t.name=`stair-rails`,t.castShadow=!g,t.receiveShadow=!0,Un(t,`arch`),y.add(t)}}if(Sn.length){let e=new L(bn,yn,Sn.length);e.name=`stair-balusters`;let t=new xe;Sn.forEach(([n,r,i],a)=>{t.position.set(n,r,i),t.updateMatrix(),e.setMatrixAt(a,t.matrix)}),e.receiveShadow=!0,e.castShadow=!1,e.computeBoundingSphere(),Un(e,`arch`),y.add(e)}let Dn=[],On=new H(Ie,Ie+.32,2.4,24);for(let e of xn){let t=Oi(On);t.translate(e.at[0],e.y-1.19,e.at[1]),Dn.push(t),Tt.push(new O(Ie,16).rotateX(-Math.PI/2).translate(e.at[0],e.y+.012,e.at[1]))}if(On.dispose(),Dn.length){let e=se(Dn,!1);if(Dn.forEach(e=>e.dispose()),e){let t=new I(e,vn);t.name=`stair-landings`,t.receiveShadow=!0,t.castShadow=!1,Un(t,`arch`),y.add(t)}}let kn=new Map,An=[],Mn=[],Nn=new Map;function Pn(e,t){let n=Nn.get(e);if(n!==void 0)return n;let r=[];t.updateMatrixWorld(!0),t.traverse(e=>{e instanceof I&&r.push({geometry:e.geometry.clone().applyMatrix4(e.matrixWorld),material:e.material})});let i=r.length>=5?Mr(r,e=>Ur(e.name)):void 0;for(let e of r)e.geometry.dispose();if(!i)n=null;else{let t=new V({name:`Far stucco`,vertexColors:!0,roughness:.86});t.userData.farHouse=!0,n=new I(i,t),qe(n,m.maps.grain),pt.dress(n,e)}return Nn.set(e,n),n}function Fn(e,t,n){t.name=`far-house`,t.visible=!1,t.castShadow=!1,t.receiveShadow=!0,Mn.push({near:e,far:t,spots:n,away:!1});for(let t of e)R.add(t);R.add(t)}function In(e,t,n){let r=!1;for(let i of Mn){let a=1/0;for(let n of i.spots)a=Math.min(a,Math.hypot(n.x-e,n.z-t));let o=!n&&a>(i.away?82:92);o!==i.away&&(i.away=o,r=!0)}return r}let Ln=new Map,Rn=[];function zn(e,t){let n=Ii[e];return n?t.map(e=>{let t=n.find(({from:t})=>Math.abs(e.x-t[0])<.02&&Math.abs(e.z-t[1])<.02);return t?{...e,x:t.to[0],z:t.to[1],scale:t.scale??e.scale}:e}):t}function Bn(e,n,r,i){if(e===`windmill-sails`&&!r)return;let o=G[e],s=ti.has(e)||ni.has(e)?void 0:ri.has(e)?Ft:It,l=(t,n)=>{s&&t!==y&&(Wt(n,[`shrub`,`hydrangea`,`lavender`,`daisy`].includes(e)?Bt:s),n instanceof L&&(n.instanceMatrix.setUsage(c),Gt.push({mesh:n,range:s,all:n.instanceMatrix.array.slice(),shown:n.count}))),e!==`windmill`&&e!==`windmill-sails`&&e!==`lighthouse`&&te.set(n,s?{distance:s.y,fades:!0}:{distance:ti.has(e)?108:84}),t.add(n),i?.push(n)},d=r?.official?zn(e,n):n,f=e===`gazebo`&&r?.preview,p=f?d.map(e=>({...e,y:(e.y??U(e.x,e.z).y)-.34,yaw:e.yaw+.38})):d,h=r?.model??jr(e);r?.official&&(o.shape===`cottage`?pt.dress(h,e):(Ei(h),Ue(h,e,W),!Ti.has(e)&&e!==`shore-rock`&&e!==`cliff-rock`&&![`shrub`,`hydrangea`,`lavender`,`daisy`].includes(e)&&Un(h,[`observatory`,`gazebo`,`moon`,`basin`,`bridge`,`arch`,`steps`,`rail`].includes(o.shape)?`arch`:`prop`)));let b=(e===`shore-rock`||e===`cliff-rock`)&&r?.official?Mi(h,e):void 0,x=!b&&r?.official&&ci.has(e)&&p.length>=2?Ai(h,e,S.clock):void 0,C=!ai.has(e)&&!(g&&oi.has(e))&&(o.size[2]>.7||e===`village-fence`),w=g&&r?.official&&o.shape===`cottage`&&!/^harbour/.test(e)?Pn(e,h):null,T=!b&&!x&&r&&(r.official||r.preview||[`cottage`,`observatory`,`gazebo`,`moon`,`basin`,`boat`,`cascade`,`orrery`,`bridge`].includes(o.shape)),D=new xe;if(f)for(let e of p){let t=e.scale??1,[n,r,i]=e.stretch??[1,1,1],a=e.y??U(e.x,e.z).y,o=r*t,s=n*t,c=i*t,l=[[2.93,0],[2.73,.255],[2.52,.442],[2.3,.611]].map(([e,t])=>({radius:e*Math.min(s,c),y:a+t*o}));l[0].y=U(e.x,e.z).y;let u=bi(l,e.x,e.z);Dt.push(u),Tt.push(u.ramp);for(let t of[22,69,111,155,202,248,292,336]){let n=ee.degToRad(t),r=Math.sin(n)*1.93*s,i=Math.cos(n)*1.93*c,l=Math.cos(e.yaw),u=Math.sin(e.yaw),d=2.42*o;K.push({x:e.x+r*l+i*u,z:e.z-r*u+i*l,y:a+.61*o+d/2,w:.47*s,d:.47*c,h:d,yaw:e.yaw,shape:`round`,noCamera:!0})}}else if(e===`gazebo`){let t=h.getObjectByName(`gazebo-platform`)?h:jr(e);t.updateMatrixWorld(!0);for(let e of p){D.position.set(e.x,e.y??U(e.x,e.z).y,e.z),D.rotation.y=e.yaw,D.scale.set(...e.stretch??[1,1,1]).multiplyScalar(e.scale??1),D.updateMatrix();for(let n of[`gazebo-platform`,`gazebo-columns`]){let r=t.getObjectByName(n);if(!r)continue;let i=_i(r,D.matrix);if(n===`gazebo-platform`){let t=yi(i,e.x,e.z);Dt.push(t),Tt.push(t.ramp),i.dispose()}else Tt.push(i)}}let n=h.getObjectByName(`gazebo-platform`);r?.official&&n instanceof I&&vi(n,m.maps.grain),t!==h&&t.traverse(e=>{e instanceof I&&e.geometry.dispose()})}let O=new Map;if(!T){if(ii.has(e)&&p.length){let t=0,n=0;for(let e of p)t+=e.x,n+=e.z;O.set(nn({x:t/p.length,z:n/p.length},e),p)}else for(let t of p){let n=nn(t,e),r=O.get(n)??[];r.push(t),O.set(n,r)}}let M=o.shape===`cottage`?Ji(h):null,N=li.has(e)||!_&&e===`market-coral`;if(M)for(let e of p){let t=e.y??U(e.x,e.z).y,n=e.scale??1,[r,i,a]=e.stretch??[1,1,1],o=t-Yi(e,M);if(o>.03){let s=Zi(M,(o+.85)/(i*n),r*n,i*n,a*n);D.position.set(e.x,t,e.z),D.rotation.set(0,e.yaw,e.roll??0,`YXZ`),D.scale.set(r,i,a).multiplyScalar(n),D.updateMatrix(),s.applyMatrix4(D.matrix),Rn.push(s)}}if(T)for(let n of p){let i=h.clone(!0),s=n.y??U(n.x,n.z).y,c=n.scale??1,[u,d,f]=n.stretch??[1,1,1];if(i.position.set(n.x,s,n.z),i.rotation.set(0,n.yaw,n.roll??0,`YXZ`),i.scale.set(u,d,f).multiplyScalar(c),i.traverse(t=>{t instanceof I&&(t.castShadow=C,t.receiveShadow=!0,si.has(e)&&t.layers.set(1),N&&t.layers.enable(2))}),e===`gazebo`&&r.official&&i.getObjectByName(`gazebo-columns`)?.traverse(e=>{if(!(e instanceof I))return;let t=e.material,n=e.material=t.clone();n.transparent=!0,n.forceSinglePass=!0;let r=t.customProgramCacheKey();n.customProgramCacheKey=()=>r+`|pavilion-sight`,n.onBeforeCompile=(e,r)=>{t.onBeforeCompile.call(n,e,r),e.uniforms.petSight=zt,e.vertexShader=`uniform vec3 petSight; varying float columnAlpha;
`+e.vertexShader.replace(`#include <begin_vertex>`,`#include <begin_vertex>
              float spacing=.62831853;
              float a=spacing*floor(atan(position.x,position.z)/spacing+.5);
              vec3 post=(modelMatrix*vec4(sin(a)*2.35,1.4,cos(a)*2.35,1.)).xyz;
              vec2 ray=petSight.xz-cameraPosition.xz;
              vec2 offset=post.xz-cameraPosition.xz;
              float u=clamp(dot(offset,ray)/max(dot(ray,ray),.001),0.,1.);
              float r=length(offset-u*ray);
              float altitude=abs(mix(cameraPosition.y,petSight.y,u)-post.y);
              columnAlpha=max(smoothstep(3.,3.6,altitude),smoothstep(.96,1.69,r));`),e.fragmentShader=`varying float columnAlpha;
`+e.fragmentShader.replace(`#include <opaque_fragment>`,`if(columnAlpha<.01) discard; diffuseColor.a*=columnAlpha;
#include <opaque_fragment>`)}}),e===`waterfall`&&r.official){vt.dress(i),N&&i.traverse(e=>{e instanceof I&&e.layers.enable(2)});let e=i.getObjectByName(`Cascade_bedrock_and_fractured_banks`);e&&(i.updateMatrixWorld(!0),Tt.push(_i(e,new t)))}if(e===`windmill-sails`){let e=o.size[2]/2;for(let t of i.children)t.position.y-=e;i.position.y+=e,k.push(i),E.add(i)}if(l(ti.has(e)||e===`windmill-sails`?y:nn(n,e),i),w){let t=new I(w.geometry,w.material);t.position.copy(i.position),t.quaternion.copy(i.quaternion),t.scale.copy(i.scale),l(ti.has(e)?y:nn(n,e),t),Fn([i],t,[n])}e===`crescent`&&Ct.setFromObject(i);let p=i.getObjectByName(`canopy`);if(p){let e=[];p.traverse(t=>{t instanceof I&&e.push({mesh:t,solid:t.material,fade:Array.isArray(t.material)?t.material.map(Pt):Pt(t.material)})}),Mt.push({bounds:new a().setFromObject(p),meshes:e})}}else if(x){let t=si.has(e),n=new Map;if(w)for(let[e,t]of O){let r=new L(w.geometry,w.material,t.length),i=[];n.set(e,{far:r,near:i}),l(e,r),Fn(i,r,t)}for(let[r,i]of O)for(let a of x){let s=new L(a.geometry,a.material,i.length),u=Et.length,d=n.get(r);d&&(d.near.push(s),R.add(s)),s.name=e+(a.canopy?`-canopy`:``),s.castShadow=C,s.receiveShadow=!0,t&&s.layers.set(1);for(let[t,n]of i.entries()){if(D.position.set(n.x,n.y??U(n.x,n.z).y,n.z),D.rotation.set(0,n.yaw,n.roll??0,`YXZ`),D.scale.set(...n.stretch??[1,1,1]).multiplyScalar(n.scale??1),e===`pine`&&(D.rotation.y+=Math.cos(n.x*1.2+n.z*7.1)*2.23,D.scale.x*=1+.24*Math.sin(n.x*2+n.z*1.8),D.scale.y*=1+.15*Math.sin(n.z*3.17)),o.shape===`leaf`&&(D.rotation.y=n.x===31&&n.z===83?.68:n.yaw+Math.sin(n.x*17+n.z*3.7)*1.21,D.scale.y*=1+.116*Math.sin(n.x*3.1+n.z*.78)),D.updateMatrix(),s.setMatrixAt(t,D.matrix),d?.far.setMatrixAt(t,D.matrix),e===`market-salmon`&&n.x===64.8)for(let e of d?[s,d.far]:[s])e.setColorAt(t,new A(16761479));if(a.canopy&&a.fadeMaterial){let e=a.localCenter.clone().applyMatrix4(D.matrix),r=Math.max(...n.stretch??[1,1,1])*(n.scale??1);Et.push({near:e,radiusSq:(a.radius*Math.min(1.15,r))**2,chunk:s,instance:t,home:D.matrix.clone(),fadeMaterial:a.fadeMaterial})}}if(s.computeBoundingSphere(),l(r,s),d?.far.computeBoundingSphere(),o.shape===`leaf`||e===`pine`){kn.has(a.geometry)||kn.set(a.geometry,Fr(a.geometry,a.canopy));let e=kn.get(a.geometry);if(e){let t=[s,...e.map((e,t)=>{let n=new L(e,a.material,i.length);return n.name=s.name+`-lod`+(t+1),n.layers.mask=s.layers.mask,n.count=0,n.castShadow=C&&t===0,n.receiveShadow=!0,l(r,n),n})],n=t.map(e=>{let t=new v;for(let[n,r]of Object.entries(e.geometry.attributes))t.setAttribute(n,r);t.setIndex(e.geometry.index),t.boundingBox=e.geometry.boundingBox,t.boundingSphere=e.geometry.boundingSphere,t.setAttribute(`door`,new he(new Float32Array(i.length*2),2).setUsage(c));let n=new L(t,Je(e.material),i.length);return n.name=e.name+`-door`,n.layers.mask=s.layers.mask,n.count=0,n.visible=!1,n.castShadow=e.castShadow,n.receiveShadow=!0,n.instanceMatrix.setUsage(c),r.add(n),n});An.push(Lr(t,n,Et.slice(u),e=>Kn.has(e)))}}}}else if(b){let t=Li(p,b.length);for(let[n,r]of O)for(let[i,a]of b.entries()){let o=r.filter(e=>t.get(e)===i);if(!o.length)continue;let s=new L(a.geometry,a.material,o.length);s.name=a.name,s.castShadow=C,s.receiveShadow=!0,s.layers.set(1);for(let[t,n]of o.entries()){let{x:r,y:i,z:a,yaw:o,stretch:c}=Fi(e,n);D.position.set(r,i,a),D.quaternion.setFromAxisAngle($r,o),D.scale.set(...c).multiplyScalar(n.scale??1),D.updateMatrix(),s.setMatrixAt(t,D.matrix)}s.computeBoundingSphere(),l(n,s)}}else for(let t of[!1,!0]){let n=Ri(h,t);if(!n)continue;let r=si.has(e);for(let[i,a]of O){let s=new L(n,e===`shore-rock`||e===`cliff-rock`?on:an,a.length);s.name=e+(t?`-canopy`:``),s.castShadow=C,s.receiveShadow=!0,r&&s.layers.set(1);for(let[e,n]of a.entries())D.position.set(n.x,n.y??U(n.x,n.z).y,n.z),D.rotation.set(0,n.yaw,n.roll??0,`YXZ`),D.scale.set(...n.stretch??[1,1,1]).multiplyScalar(n.scale??1),D.updateMatrix(),s.setMatrixAt(e,D.matrix),t&&Et.push({near:D.position.clone().add(new j(0,o.size[2]*(n.scale??1)*.73,0)),radiusSq:2.35,chunk:s,instance:e,home:D.matrix.clone(),fadeMaterial:rn});s.computeBoundingSphere(),l(i,s)}}if(T||h.traverse(e=>{if(e instanceof I&&(e.geometry.dispose(),!x))for(let t of Array.isArray(e.material)?e.material:[e.material])t!==b?.[0].material&&(r||t instanceof V&&t.emissiveIntensity===.2)&&t.dispose()}),e===`plaza-steps`)for(let e of p){let[t,n,r]=e.stretch??[1,1,1],i=e.scale??1,[a,s,c]=o.size,l=a*t*i,d=s*r*i,f=c*n*i,p=e.y??U(e.x,e.z).y,m=l*.5,h=d*.5+.14,g=-d*.5-.06,_=Math.sin(e.yaw),y=Math.cos(e.yaw),b=(t,n,r)=>[e.x+t*y+r*_,n,e.z-t*_+r*y],x=new v;x.setAttribute(`position`,new u([...b(-m,p-.06,h),...b(m,p-.06,h),...b(-m,p+f+.008,g),...b(m,p+f+.008,g)],3)),x.setIndex([0,1,2,1,3,2]),Tt.push(x)}if(e===`shore-rock`||e===`cliff-rock`)for(let t of p){let n=b?Fi(e,t):void 0,[r,i,a]=n?.stretch??t.stretch??[1,1,1],s=t.scale??1,[c,l,u]=o.size,d=c*r*s*.72,f=l*a*s*.78,p=u*i*s*.82,{x:m,y:h,z:g,yaw:_}=n??{x:t.x,y:t.y??U(t.x,t.z).y,z:t.z,yaw:t.yaw},v=Be(m,g);h+p<.3||v.distance<v.trail.width/2+Math.max(d,f)/2+.4||K.push({x:m,y:h+p/2,z:g,w:d,h:p,d:f,yaw:_,shape:`round`,noCamera:e===`shore-rock`})}if(e===`market-canopy`&&(r?.official||i))for(let e of p){let t=e.scale??1,[n,,r]=e.stretch??[1,1,1],i=o.size[0]*n*t,a=o.size[1]*r*t,s=e.y??U(e.x,e.z).y,c=Math.cos(e.yaw),l=Math.sin(e.yaw);for(let[t,n]of[[-.482*i,.4565*a],[.482*i,.4355*a],[0,-.4565*a]])K.push({x:e.x+t*c+n*l,y:s+1.4,z:e.z-t*l+n*c,w:.48,h:2.8,d:.48,yaw:e.yaw,shape:`round`,noCamera:!0})}if(e===`flower-arch`)for(let e of p){let t=e.y??U(e.x,e.z).y,n=Math.cos(e.yaw),r=Math.sin(e.yaw);for(let i of[-1,1])K.push({x:e.x+i*3.41*n,y:t+1.5,z:e.z-i*3.41*r,w:1.05,h:3,d:1.05,yaw:e.yaw,shape:`round`,noCamera:!0})}if(e===`harbour-gate`)for(let e of p){let t=e.y??U(e.x,e.z).y,n=Math.cos(e.yaw),r=Math.sin(e.yaw);for(let i of[-1,1])K.push({x:e.x+i*3.3*n,y:t+1.8,z:e.z-i*3.3*r,w:1.5,h:3.6,d:1.25,yaw:e.yaw,noCamera:!0})}if(e===`wish-lantern`)for(let e of p){let t=e.y??U(e.x,e.z).y,n=Math.cos(e.yaw),r=Math.sin(e.yaw);K.push({x:e.x-.48*n,y:t+1.2,z:e.z+.48*r,w:.5,h:2.4,d:.5,yaw:e.yaw,shape:`round`,noCamera:!0})}if(e===`flower-pot`)for(let e of p){let t=e.scale??1,n=e.y??U(e.x,e.z).y,r=.54*t;K.push({x:e.x,y:n+.82,z:e.z,w:r,h:1.64,d:r,yaw:e.yaw,shape:`round`,noCamera:!0})}if(e===`parasol`)for(let e of p){let t=e.scale??1,n=e.y??U(e.x,e.z).y,r=.68*t;K.push({x:e.x,y:n+.95*t,z:e.z,w:r,h:1.9*t,d:r,yaw:e.yaw,shape:`round`,noCamera:!0})}if(!o.collision||e===`west-rail`||e===`east-rail`)return;let ne=e===`plaza-railing`||e===`summit-rail`||e===`village-fence`,P=o.shape===`cottage`||o.shape===`observatory`,F=o.collision===`box`&&!ne&&e!==`fountain`&&e!==`lamp`&&e!==`flower-bed`?qi(h,1.6):null;for(let t of p){let n=t.scale??1,[r,i,a]=t.stretch??[1,1,1],s=o.size[0]*r,c=o.size[1]*a,l=o.size[2]*i,u=t.y??U(t.x,t.z).y;if(e===`fountain`){let e=3.4;K.push({x:t.x,y:u+e*.5,z:t.z,w:s*n*.995,d:c*n*.995,h:e,yaw:t.yaw,shape:`round`,noCamera:!0})}else if(e===`lamp`||e===`flower-bed`){let r=e===`flower-bed`?1.8:l*n;K.push({x:t.x,y:u+r*.5,z:t.z,w:s*n,d:c*n,h:r,yaw:t.yaw,shape:e===`lamp`?`round`:void 0,noCamera:!0})}else if(ne){let e=s*1.02*n,r=c*n;K.push({x:t.x,y:u+.92,z:t.z,w:e,h:1.84,d:r,yaw:t.yaw,noCamera:!0})}else if(o.collision===`trunk`){let e=l*.85*n,r=.66*n;K.push({x:t.x,y:u+e*.5,z:t.z,w:r,h:e,d:r,yaw:t.yaw,shape:`round`,noCamera:!0})}else{let i=M?Yi(t,M):u,o=i<u-.03?i-.5:u,d=u+(P?l*n:Math.max(l*n,1.82)),f=(F?F.w*r*.98:s*.94)*n,p=(F?F.d*a*.98:c*.94)*n,m=Math.cos(t.yaw),h=Math.sin(t.yaw),g=F?F.cx*r*n:0,_=F?F.cz*a*n:0,v=t.x+g*m+_*h,y=t.z-g*h+_*m,b=e===`orrery`||e===`ship-wheel`||e===`lighthouse`||e===`windmill`?`round`:void 0;K.push({x:v,y:(d+o)*.5,z:y,w:f,h:d-o,d:p,yaw:t.yaw,shape:b,noCamera:!P})}}}function Vn(e){if(!Rn.length)return;let t=se(Rn,!1);for(let e of Rn.splice(0))e.dispose();if(t){let n=new I(t,ln);n.name=`island-foundations`,n.receiveShadow=!0,y.add(n),e?.push(n)}}for(let[e,t]of un){let n=i.get(e)??l.get(e);if(!p.has(e)){Bn(e,t,n);continue}Vn();let r=K.length,a=Et.length,o=[];Bn(e,t,void 0,o),Vn(o),Ln.set(e,{visuals:o,colliders:K.slice(r),vegetation:Et.slice(a)})}Vn();let Gn=En(s,K);E.add(S.mesh),E.add(_t.group),e.add(y);let Kn=new Map,qn=new Map,Jn=e=>{let t=qn.get(e);return t||(t=e.clone(),t.colorWrite=!1,t.depthWrite=!1,qn.set(e,t)),t},Yn=(e,t,n)=>{let r=new I(e,Array.isArray(t)?t.map(Jn):Jn(t));return r.castShadow=!0,r.receiveShadow=!1,r.layers.mask=n.layers.mask,r.customDepthMaterial=n.customDepthMaterial,r.renderOrder=-1,r},Zn=new Map,rr=new Map,lr=new o,ur=new j,dr=new re,fr=new j,pr=new Set;function mr(e,t){lr.set(e,t);let n=e.distanceToSquared(t),r=(e.x+t.x)*.5,i=(e.z+t.z)*.5,a=Math.sqrt(n)*.5+8;dr.origin.copy(e),dr.direction.subVectors(t,e).normalize();for(let t of Mt){let o=pr.has(t);if(!o&&(t.bounds.max.x<r-a||t.bounds.min.x>r+a||t.bounds.max.z<i-a||t.bounds.min.z>i+a))continue;let s=t.bounds.containsPoint(e)||dr.intersectBox(t.bounds,fr)!==null&&e.distanceToSquared(fr)<n;if(s!==o){s?pr.add(t):pr.delete(t);for(let e of t.meshes)if(e.mesh.material=s?e.fade:e.solid,s&&e.mesh.castShadow){let t=Yn(e.mesh.geometry,e.solid,e.mesh);t.matrixAutoUpdate=!1,e.mesh.add(t),t.updateMatrixWorld(!0),e.mesh.castShadow=!1,rr.set(e.mesh,t)}else!s&&rr.has(e.mesh)&&(rr.get(e.mesh).removeFromParent(),rr.delete(e.mesh),e.mesh.castShadow=!0)}}for(let e of Et){let t=Kn.has(e);if(!t&&(Math.abs(e.near.x-r)>a||Math.abs(e.near.z-i)>a||!e.chunk.parent.visible))continue;let n=e.instance>=0&&e.chunk.parent.visible&&lr.closestPointToPoint(e.near,!0,ur).distanceToSquared(e.near)<e.radiusSq;if(n&&!t){let t=new I(e.chunk.geometry,e.fadeMaterial);if(t.castShadow=!1,t.layers.mask=e.chunk.layers.mask,t.matrix.copy(e.home),t.matrixAutoUpdate=!1,y.add(t),t.updateMatrixWorld(!0),Kn.set(e,t),e.chunk.castShadow){let t=Yn(e.chunk.geometry,e.chunk.material,e.chunk);t.matrix.copy(e.home),t.matrixAutoUpdate=!1,y.add(t),t.updateMatrixWorld(!0),Zn.set(e,t)}e.chunk.setMatrixAt(e.instance,ei.makeScale(0,0,0)),e.chunk.instanceMatrix.needsUpdate=!0}else!n&&t&&(Kn.get(e).removeFromParent(),Kn.delete(e),Zn.get(e)?.removeFromParent(),Zn.delete(e),e.instance>=0&&(e.chunk.setMatrixAt(e.instance,e.home),e.chunk.instanceMatrix.needsUpdate=!0))}}be();let hr=1,gr=!1,J=0,Y=()=>Math.max(hr,Rt.value<1e3?Rt.value:0);function _r(e,t,n,r=!1,i=0){let a=r||n!==ve||(e-ge)**2+(t-_e)**2>400&&ge!==1/0;a&&(ie=!0,z=!0),Lt.value.set(e,0,t);let o=Math.max(.22,Math.min(gr?.46:g?.76:1,1-(i-14)/46));if((Math.abs(o-hr)>.04||o>=.76&&hr!==o)&&(hr=o,r=!0),(n||a)&&(Rt.value=n?1e4:hr),!r&&n===ve&&(n||(e-ge)**2+(t-_e)**2<4))return!1;ge=e,_e=t,ve=n;let s=!1,c=(r,i)=>{let a=i*Y();for(let i of r.values()){let{min:r,max:o}=i.box,c=Math.max(r.x-e,0,e-o.x),l=Math.max(r.z-t,0,t-o.z),u=n||c*c+l*l<a*a;i.group.visible!==u&&(i.group.visible=u,s=!0)}};for(let e of $t.values())e.group.visible||(e.group.visible=!0,s=!0);c(en,Ft.y+2),c(tn,It.y+2),In(e,t,n)&&(z=!0);for(let r of An)r.place(e,t,n,g||gr,a);return Qt(e,t,n),s}function vr(e){let t=-Math.sin(e),n=-Math.cos(e);ve||t*Jt+n*Yt>.975||(Jt=t,Yt=n,Qt(Xt,Zt,!1))}function yr(e,t,n){for(let r of Dt){let i=Math.hypot(e-r.x,n-r.z),a=r.steps.find(e=>i<e.radius-.025&&Math.abs(e.y-t)<.25);if(a)return a.y}return t}function X(){let e=new f,t=new Set,n=(n,r)=>{let i=Array.isArray(r)?r:[r];if(!i.every(e=>t.has(e))){for(let e of i)t.add(e);e.add(new I(n,r))}},r=e=>Array.isArray(e)?e.map(Jn):Jn(e);for(let e of Et)n(e.chunk.geometry,e.fadeMaterial),e.chunk.castShadow&&n(e.chunk.geometry,r(e.chunk.material));for(let e of Mt)for(let t of e.meshes)n(t.mesh.geometry,t.fade),t.mesh.castShadow&&n(t.mesh.geometry,r(t.solid));for(let t of e.children)(Array.isArray(t.material)?t.material:[t.material]).some(e=>!e.colorWrite)&&(t.castShadow=!0);return e}function br(e,t){let n=un.get(e),r=Ln.get(e);if(!n||!r||!r.colliders.length&&e!==`cliff-rock`)return!0;let[i,a]=G[e].size;return!zn(e,n).some(n=>{let r=(e===`cliff-rock`?Fi(e,n):void 0)??n,[o,,s]=r.stretch??[1,1,1],c=n.scale??1,l=r.yaw,u=Math.cos(l),d=Math.sin(l),f=Math.max(i*o*c*.56,e===`flower-arch`?4:0),p=a*s*c*.56;return t.some(e=>{let t=e.x-r.x,n=e.z-r.z;return Math.abs(t*u-n*d)<f+e.radius&&Math.abs(t*d+n*u)<p+e.radius})})}function Z(e,t,n,r,i){let a=Ln.get(e),o=un.get(e);if(!a||!o){Te(t.model);return}let s=K.length,c=[];Bn(e,o,t,c),Vn(c);for(let e of K.slice(s))n.addObstacle(e);for(let e of a.colliders)n.removeObstacle(e),K.splice(K.indexOf(e),1);for(let e of a.vegetation)Kn.get(e)?.removeFromParent(),Kn.delete(e),Et.splice(Et.indexOf(e),1);Gn.refreshStaticObstacles(),Ln.delete(e),be();for(let e of c)e.visible=!1;r(c).catch(()=>{}).then(()=>{for(let e of c)e.visible=!0;let e=new Set;for(let t of a.visuals)t.removeFromParent(),t.traverse(t=>{t instanceof L&&t.dispose(),t instanceof I&&e.add(t.geometry)});e.forEach(e=>e.dispose()),i()})}return{group:y,pieces:we,structures:Tt,boxes:K,spinners:k,water:Ee,fountain:_t,waterfall:vt,sky:S,npcs:Gn,moonBounds:Ct,ready:pt.ready,limitScenery:fe,restoreScenery:pe,fadeable(){return N.filter(e=>!e.range.fades).map(e=>e.root)},trimShelf(){for(let e of we){let{geometry:t}=e,n=t.getAttribute(`altitude`),r=t.index,i=[];for(let e=0;e<r.count;e+=3){let t=r.getX(e),a=r.getX(e+1),o=r.getX(e+2);Math.max(n.getX(t),n.getX(a),n.getX(o))>=-1.9&&i.push(t,a,o)}if(i.length===r.count)continue;let a=new v;for(let[e,n]of Object.entries(t.attributes))a.setAttribute(e,n);a.setIndex(i),a.boundingSphere=t.boundingSphere,a.boundingBox=t.boundingBox,Tt.push(t),e.geometry=a}},frameScenery(e,t,n,r,i){let a=e.position,o=Math.round((1+Math.max(0,a.y-12)/10)*4)/4;o!==B&&(B=o,z=!0),gr!==r&&(gr=r,z=!0,ie=!0,ge=1/0);let s=performance.now();for(let e of An)e.step(s);!n&&Rt.value<1e3&&(Rt.value+=(hr-Rt.value)*Math.min(1,(s-J)/400)),J=s,mt.visible=!n&&W.dark.value+W.rain.value+W.dusk.value>.01,ot.visible=!n&&!i&&ot.material.uniforms.rain.value>.01,ct.visible=!n&&!i&&a.y<36&&a.y>.15,lt.visible=!i,ut.visible=!n&&!i&&a.y<60&&a.y>.15,dt.visible=!n&&!i&&a.y>.15,ft.visible=!n&&!i&&a.y<52&&a.y>.15,zt.value.set(t.x,n?-1e4:t.y+.51,t.z),Re.update(e,t,n,r,i);let c=1-ee.smoothstep(a.distanceTo(at.position),170,220);at.userData.fade.value=c,at.visible=!n&&c>0},gazeboTread:yr,softenCanopies:mr,showChunks:_r,aim:vr,ghosts:X,canDressAsset:br,dressAsset:Z,addResidents(e,t){for(let n of e){let e=fn(n);e&&t(e)}Gn.addResidents(e)},finish(){pt.dispose(),_t.release(),S.release(),Gn.release();let e=new Set,t=new Set([rn,an,on,sn,cn,ln,w,Ee.material]);y.traverse(r=>{if(r instanceof I||r instanceof n){e.add(r.geometry);for(let e of Array.isArray(r.material)?r.material:[r.material])t.add(e)}});for(let e of Mt)for(let n of e.meshes)for(let e of[...Array.isArray(n.solid)?n.solid:[n.solid],...Array.isArray(n.fade)?n.fade:[n.fade]])t.add(e);for(let e of Et)for(let n of Array.isArray(e.fadeMaterial)?e.fadeMaterial:[e.fadeMaterial])t.add(n);for(let e of Ht.values())for(let n of e.values())t.add(n);Tt.forEach(t=>e.add(t)),e.forEach(e=>e.dispose());for(let e of t){for(let t of Object.values(e))t instanceof ne&&t.dispose();e.dispose()}for(let e of Object.values(C))e.dispose();d.water?.dispose(),Ee.material.uniforms.foam.value?.dispose(),y.removeFromParent()}}}function $i(e){let t=.72,n=new _e(40,e,60,760),r=new j(120,3,144),i=new j,a=[...De.flatMap(e=>e.map(([e,t])=>[e,0,t])),[184,30,30],[65,14,34],[184,26,238]];for(let o=0;o<7;o++){n.position.set(r.x,r.y+Math.sin(t)*400,r.z+Math.cos(t)*400),n.lookAt(r),n.updateMatrixWorld(),n.updateProjectionMatrix();let o=1/0,s=-1/0,c=1/0,l=-1/0;for(let[e,t,r]of a)i.set(e,t,r).project(n),o=Math.min(o,i.x),s=Math.max(s,i.x),c=Math.min(c,i.y),l=Math.max(l,i.y);let u=Math.tan(ee.degToRad(n.fov)/2);r.x+=(o+s)/2*u*e*400,r.z-=((c+l)/2-.07)*u*400/Math.sin(t),n.fov=ee.radToDeg(2*Math.atan(u*Math.max((s-o)/1.88,(l-c)/1.66)))}return n.updateProjectionMatrix(),n.updateMatrixWorld(),n}export{st as C,ct as S,pt as _,Qi as a,ut as b,wi as c,pi as d,Vn as f,Zt as g,Nn as h,mi as i,Ki as l,Bn as m,Kr as n,Gi as o,In as p,hi as r,Qr as s,Zr as t,$i as u,ft as v,ot as w,lt as x,dt as y};