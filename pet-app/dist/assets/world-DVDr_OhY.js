import{$a as e,$n as t,Ar as n,B as r,D as i,En as a,Er as o,Et as s,Fa as c,Ft as l,Ga as u,Gt as d,Ii as f,Ki as p,Kr as m,Kt as h,Ln as g,M as _,Mt as v,Nn as y,Oa as b,Qn as x,R as S,Rt as C,Ta as w,Tr as T,Ua as E,V as D,Vi as O,W as k,Wa as A,Wi as j,Xn as M,Yt as ee,ba as te,ca as ne,dt as N,er as P,in as F,ir as I,j as re,k as L,ki as ie,kn as ae,l as oe,la as se,lr as R,n as z,na as ce,qi as le,qt as ue,st as de,t as fe,ta as pe,wr as me,xa as he,xn as ge,xt as _e,yr as ve}from"./GLTFLoader-FUflprEU.js";import{r as ye}from"./three.module-W5zgc1pz.js";import{n as be,t as xe}from"./scenery-B5VFFca0.js";import{B as Se,G as Ce,H as we,I as Te,L as Ee,M as De,N as Oe,O as ke,P as Ae,S as je,T as Me,U as B,V as Ne,W as Pe,_ as Fe,a as Ie,c as Le,d as Re,f as ze,g as Be,i as Ve,k as He,m as V,n as Ue,o as We,p as Ge,q as Ke,r as qe,s as Je,t as H,v as Ye,x as Xe,y as Ze}from"./terrain-Dlam66gQ.js";var Qe=`/pet/assets/daisy-C07qa2Tc.glb`,$e=`/pet/assets/gold-tree-DbHvKbzZ.glb`,et=`/pet/assets/green-tree-BwKBj4In.glb`,tt=`/pet/assets/hydrangea-BhuAMRWU.glb`,nt=`/pet/assets/lavender-dUXdWmfm.glb`,rt=`/pet/assets/pine-CG1OVdZ9.glb`,it=`/pet/assets/pink-tree-dGxCDN1A.glb`,at=`/pet/assets/shrub-h0NAGWSi.glb`,ot=`/pet/assets/bench-qwLlGlci.glb`,st=`/pet/assets/boathouse-BViP0YIJ.glb`,ct=`/pet/assets/cliff-rock-DgoAb7c0.glb`,lt=`/pet/assets/cottage-clay-annex-DBphv_TG.glb`,U=`/pet/assets/cottage-clay-DkGBwgyh.glb`,ut=`/pet/assets/cottage-moss-Db7_F5_-.glb`,W=`/pet/assets/cottage-teal-TRiAY1-l.glb`,G=`/pet/assets/crescent-C8vIMH-t.glb`,dt=`/pet/assets/dock-deck-Cd9McF8R.glb`,ft=`/pet/assets/dock-post-s73LlaBD.glb`,pt=`/pet/assets/dock-rope-CuAlAnS_.glb`,mt=`/pet/assets/east-bridge-CFsENN1b.glb`,ht=`/pet/assets/east-post-B7YmLqLj.glb`,gt=`/pet/assets/east-rail-DrKYpqQG.glb`,_t=`/pet/assets/flower-arch-JLFZX-l-.glb`,vt=`/pet/assets/flower-bed-CU6wspNb.glb`,yt=`/pet/assets/flower-pot-_6b4aUk4.glb`,bt=`/pet/assets/fountain-DWF_eSg2.glb`,xt=`/pet/assets/gazebo-BEN-QZkO.glb`,St=`/pet/assets/harbour-gate-DAIL3810.glb`,Ct=`/pet/assets/harbour-hall-CcPIQU2w.glb`,wt=`/pet/assets/harbour-house-a-BlMYOduh.glb`,Tt=`/pet/assets/harbour-house-b-BLLSFe86.glb`,Et=`/pet/assets/harbour-house-c-B0VMRh-5.glb`,Dt=`/pet/assets/lamp-B_ND20-g.glb`,Ot=`/pet/assets/lighthouse-D60hOmyt.glb`,kt=`/pet/assets/market-canopy-DkiQ306U.glb`,At=`/pet/assets/market-cart-QvG-1tfR.glb`,jt=`/pet/assets/market-coral-CP0ljTYz.glb`,Mt=`/pet/assets/market-salmon-chylQOcK.glb`,Nt=`/pet/assets/market-sign-FSzfl-6T.glb`,Pt=`/pet/assets/market-stall-CSAdgjZ-.glb`,Ft=`/pet/assets/observatory-BuQ4N8a5.glb`,It=`/pet/assets/orrery-CYwb0qSb.glb`,Lt=`/pet/assets/palm-sNZrh3RZ.glb`,Rt=`/pet/assets/parasol-5dzkCjHm.glb`,zt=`/pet/assets/plaza-railing-HoUpEWsa.glb`,Bt=`/pet/assets/plaza-steps-DfJtDVCv.glb`,Vt=`/pet/assets/sailboat-BKQerLMF.glb`,Ht=`/pet/assets/ship-wheel-CorrsdiL.glb`,Ut=`/pet/assets/shore-rock-C1_GBDcq.glb`,K=`/pet/assets/summit-rail-CyWqO_1g.glb`,Wt=`/pet/assets/summit-steps-DIYyv3G1.glb`,Gt=`/pet/assets/village-cart-D6pNTQhn.glb`,Kt=`/pet/assets/village-fence-BwbRZSVs.glb`,qt=`/pet/assets/waterfall-XILlx3NQ.glb`,Jt=`/pet/assets/west-bridge-CCX4ZO-W.glb`,Yt=`/pet/assets/west-post-BsjKZIOt.glb`,Xt=`/pet/assets/west-rail-CrggXmMk.glb`,Zt=`/pet/assets/windmill-sails-jKoshUww.glb`,Qt=`/pet/assets/windmill-DK4i4dEV.glb`,$t=`/pet/assets/wish-lantern-B6Mao1po.glb`,en=class n extends P{constructor(r,i={}){super(r),this.isReflector=!0,this.type=`Reflector`,this.forceUpdate=!1,this.camera=new me;let a=this,o=i.color===void 0?new k(8355711):new k(i.color),s=i.textureWidth||512,l=i.textureHeight||512,d=i.clipBias||0,f=i.shader||n.ReflectorShader,p=i.multisample===void 0?4:i.multisample,m=new T,g=new A,_=new A,v=new A,y=new t,b=new A(0,0,-1),x=new u,S=new A,C=new A,w=new u,E=new t,D=this.camera,O=new e(s,l,{samples:p,type:h}),M=new j({name:f.name===void 0?`unspecified`:f.name,uniforms:c.clone(f.uniforms),fragmentShader:f.fragmentShader,vertexShader:f.vertexShader});M.uniforms.tDiffuse.value=O.texture,M.uniforms.color.value=o,M.uniforms.textureMatrix.value=E,this.material=M,this.onBeforeRender=function(e,t,n){if(_.setFromMatrixPosition(a.matrixWorld),v.setFromMatrixPosition(n.matrixWorld),y.extractRotation(a.matrixWorld),g.set(0,0,1),g.applyMatrix4(y),S.subVectors(_,v),S.dot(g)>0&&this.forceUpdate===!1)return;S.reflect(g).negate(),S.add(_),y.extractRotation(n.matrixWorld),b.set(0,0,-1),b.applyMatrix4(y),b.add(v),C.subVectors(_,b),C.reflect(g).negate(),C.add(_),D.position.copy(S),D.up.set(0,1,0),D.up.applyMatrix4(y),D.up.reflect(g),D.lookAt(C),D.far=n.far,D.updateMatrixWorld(),D.projectionMatrix.copy(n.projectionMatrix),E.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),E.multiply(D.projectionMatrix),E.multiply(D.matrixWorldInverse),E.multiply(a.matrixWorld),m.setFromNormalAndCoplanarPoint(g,_),m.applyMatrix4(D.matrixWorldInverse),x.set(m.normal.x,m.normal.y,m.normal.z,m.constant);let r=D.projectionMatrix;w.x=(Math.sign(x.x)+r.elements[8])/r.elements[0],w.y=(Math.sign(x.y)+r.elements[9])/r.elements[5],w.z=-1,w.w=(1+r.elements[10])/r.elements[14],x.multiplyScalar(2/x.dot(w)),r.elements[2]=x.x,r.elements[6]=x.y,r.elements[10]=x.z+1-d,r.elements[14]=x.w,a.visible=!1;let i=e.getRenderTarget(),o=e.xr.enabled,s=e.shadowMap.autoUpdate;e.xr.enabled=!1,e.shadowMap.autoUpdate=!1,e.setRenderTarget(O),e.state.buffers.depth.setMask(!0),e.autoClear===!1&&e.clear(),e.render(t,D),e.xr.enabled=o,e.shadowMap.autoUpdate=s,e.setRenderTarget(i);let c=n.viewport;c!==void 0&&e.state.viewport(c),a.visible=!0,this.forceUpdate=!1},this.getRenderTarget=function(){return O},this.dispose=function(){O.dispose(),a.material.dispose()}}};en.ReflectorShader={name:`ReflectorShader`,uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:`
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

		}`};function tn(e,t,n,r){let i=(e%n+n)%n,a=(t%n+n)%n,o=Math.sin(i*127.1+a*311.7+r*74.7)*43758.5453123;return o-Math.floor(o)}function q(e,t,n,r){let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=tn(o,s,n,r),p=tn(o+1,s,n,r),m=tn(o,s+1,n,r),h=tn(o+1,s+1,n,r);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d}function nn(e=256){let t=new Float32Array(e*e);for(let n=0;n<e;n++){let r=n/e;for(let i=0;i<e;i++){let a=i/e,o=q(a,r,5,1.1)*.48+q(a,r,11,3.7)*.3+q(a,r,21,7.3)*.15+q(a,r,36,13.9)*.07;t[n*e+i]=o}}let n=new Uint8Array(e*e*4),r=new Uint8Array(e*e*4),i=4.4;for(let a=0;a<e;a++){let o=(a-1+e)%e,s=(a+1)%e,c=a/e;for(let l=0;l<e;l++){let u=(l-1+e)%e,d=(l+1)%e,f=l/e,p=t[a*e+l],m=(t[a*e+d]-t[a*e+u])*i,h=(t[s*e+l]-t[o*e+l])*i,g=1/Math.sqrt(m*m+h*h+1),_=(a*e+l)*4;n[_]=Math.round((-m*g*.5+.5)*255),n[_+1]=Math.round((-h*g*.5+.5)*255),n[_+2]=Math.round((g*.5+.5)*255),n[_+3]=Math.round(Math.min(1,Math.max(0,p))*255);let v=f+(q(f,c,4,9.1)-.5)*.14,y=c+(q(f,c,4,15.7)-.5)*.14,b=Math.sin((v*2+y*1)*Math.PI*2)*.5+.5,x=Math.sin((v*-1+y*2)*Math.PI*2)*.5+.5,S=(b*q(f,c,5,5.2))**1.35,C=(x*q(f,c,6,21.4))**1.35,w=q(f,c,10,31.1)*.46+q(f,c,22,47.3)*.34+q(f,c,44,63.7)*.2;r[_]=Math.round(Math.min(1,S*1.5)*255),r[_+1]=Math.round(Math.min(1,C*1.5)*255),r[_+2]=Math.round(Math.min(1,w)*255),r[_+3]=255}}let a=t=>{let n=new N(t,e,e,m);return n.wrapS=f,n.wrapT=f,n.magFilter=y,n.minFilter=g,n.generateMipmaps=!0,n.needsUpdate=!0,n};return{normalMap:a(n),causticMap:a(r)}}function rn(e,t,n){let r=e.computeFrenetFrames(t,!1),i=[],a=[],o=[],s=[],c=new A,u=new A,d=new A;for(let s=0;s<=t;s++){let l=s/t;e.getPointAt(l,c);let f=r.normals[s],p=r.binormals[s],m=Math.sin(l*Math.PI),h=Math.max(0,(l-.54)/.46)**1.65*.062,g=.06-m*.007+h;for(let e=0;e<=n;e++){let t=e/n,r=t*Math.PI*2,s=Math.sin(r),m=-Math.cos(r);u.set(m*f.x+s*p.x,m*f.y+s*p.y,m*f.z+s*p.z).normalize(),d.copy(c).addScaledVector(u,g),i.push(d.x,d.y,d.z),a.push(u.x,u.y,u.z),o.push(l,t)}}let f=n+1;for(let e=0;e<t;e++)for(let t=0;t<n;t++){let n=e*f+t,r=(e+1)*f+t,i=(e+1)*f+t+1,a=e*f+t+1;s.push(n,r,a,r,i,a)}let p=new _;return p.setAttribute(`position`,new l(i,3)),p.setAttribute(`normal`,new l(a,3)),p.setAttribute(`uv`,new l(o,2)),p.setIndex(s),p}function an(e,t,n,r){let i=.34,a=.4,o=[],s=[],c=[],u=[];for(let l=0;l<3;l++){let d=l/3*Math.PI+r*.43,f=Math.cos(d)*i,p=Math.sin(d)*i,m=l*4;o.push(e-f,t-.02,n-p,e+f,t-.02,n+p,e+f,t+a,n+p,e-f,t+a,n-p),s.push(0,0,1,0,1,1,0,1);let h=r*1.7+l*.83;c.push(h,h,h,h),u.push(m,m+1,m+2,m,m+2,m+3)}let d=new _;return d.setAttribute(`position`,new l(o,3)),d.setAttribute(`uv`,new l(s,2)),d.setAttribute(`aSeed`,new l(c,1)),d.setIndex(u),d}function on(e,t,n,i,a,o){let s={value:0},c=a*.345,l=i*.242,f=i*.446,p=new d;p.position.set(e,t,n);let m=Ke(),h=m!==`desktop`,g=m===`phone`,_=g?160:h?224:256,{normalMap:v,causticMap:y}=nn(256),b=new en(new D(f,48),{textureWidth:_,textureHeight:_,multisample:0,clipBias:.002,shader:{name:`Crescent Square fountain`,uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},tNormal:{value:v},tCaustic:{value:y},clock:{value:0},impact:{value:l},radius:{value:f},dye:{value:new u},bloom:{value:new u},front:{value:new u},paint:{value:new u}},vertexShader:`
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
        uniform float clock,impact,radius,nightPool;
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
          col=mix(col,col*vec3(.21,.35,.56)+vec3(1.,.51,.13)*trail*(.3+.5*smoothstep(.18,.97,shimmer)),nightPool*(1.-tint.a));
          gl_FragColor=vec4(col,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}});b.rotation.x=-Math.PI/2,b.position.y=c,b.renderOrder=1,o?.reflectLayer!==void 0&&b.camera.layers.set(o.reflectLayer);let x=b.material;x.transparent=!0,x.depthWrite=!1;let S={value:new u};x.uniforms.nightPool=H.dark,x.uniforms.clock=s;let C={base:{value:new u},bloom:{value:new u},front:{value:new u},paint:{value:new u}};x.uniforms.dye=C.base,x.uniforms.bloom=C.bloom,x.uniforms.front=C.front,x.uniforms.paint=C.paint;let w=b.onBeforeRender.bind(b);b.onBeforeRender=()=>{};let T,E=-1/0,O=new A(1/0,0,0),k=new A,M=new A,ee=g?1600:2500,te=g?110:h?90:80,ne=g?350:h?260:240,N=(t,r,i,a=!1)=>{if(h&&!a)return;if(a)i.getWorldDirection(M),E=performance.now();else{let t=e-i.position.x,r=n-i.position.z,a=t*t+r*r;if(a>ee&&T!==void 0||(i.getWorldDirection(M),a>64&&t*M.x+r*M.z<Math.sqrt(a)*.05&&T!==void 0))return;let o=performance.now(),s=i!==T||i.position.distanceToSquared(O)>(h?.006:.0025)||M.distanceToSquared(k)>(h?8e-4:6e-4)?te:ne;if(i===T&&o-E<s)return;E=o}T=i,O.copy(i.position),k.copy(M);let s=t.getRenderTarget(),c=t.autoClear,l=t.shadowMap.needsUpdate;t.autoClear=!0,t.shadowMap.needsUpdate=!1,o?.onReflect?.(!0);try{w(t,r,i,b.geometry,x,null)}finally{o?.onReflect?.(!1)}t.shadowMap.needsUpdate=l,t.autoClear=c,t.setRenderTarget(s)};p.add(b);let F=(r,i)=>{let a=r.getRenderTarget(),s=r.shadowMap.autoUpdate,c=b.visible,l=r.autoClear,u=new me(155,1,.2,450);o?.reflectLayer!==void 0&&u.layers.set(o.reflectLayer),b.visible=!1,r.shadowMap.autoUpdate=!1,r.autoClear=!0,r.setRenderTarget(b.getRenderTarget()),o?.onReflect?.(!0);try{for(let a of[n-20,n+20])u.position.set(e,t+12,n),u.lookAt(e,t+6,a),u.updateMatrixWorld(),r.render(i,u)}finally{o?.onReflect?.(!1)}b.visible=c,r.shadowMap.autoUpdate=s,r.autoClear=l,r.setRenderTarget(a)},I=new j({uniforms:{clock:s,dye:S,tNormal:{value:v},tCaustic:{value:y}},transparent:!0,depthWrite:!1,side:2,vertexShader:`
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
      }`}),re=new j({uniforms:{clock:s,dye:S,tCaustic:{value:y}},transparent:!0,depthWrite:!1,side:2,vertexShader:`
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
      }`}),L=[],ie=[];for(let e=0;e<8;e++){let t=e*Math.PI/4,n=Math.cos(t),o=Math.sin(t),s=[[i*.131,a*.895],[i*.176,a*.945],[i*.218,a*.72],[l,c-.015]],u=new r(s.map(([e,t])=>new A(n*e,t,o*e)));L.push(rn(u,24,12)),ie.push(an(n*l,c+.004,o*l,e))}let ae=z(L,!1);if(L.forEach(e=>e.dispose()),ae){let e=new P(ae,I);e.renderOrder=2,o?.reflectLayer!==void 0&&e.layers.enable(o.reflectLayer),p.add(e)}let oe=z(ie,!1);if(ie.forEach(e=>e.dispose()),oe){let e=new P(oe,re);e.renderOrder=3,o?.reflectLayer!==void 0&&e.layers.enable(o.reflectLayer),p.add(e)}return{group:p,clock:s,dye:S,warm:F,update:N,pool:{...C,x:e,y:t+c,z:n,radius:f},release:()=>{b.getRenderTarget().dispose(),v.dispose(),y.dispose()}}}function sn(e){let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return(t>>>0)/4294967295}function cn(e){let t=e;for(;t>Math.PI;)t-=Math.PI*2;for(;t<-Math.PI;)t+=Math.PI*2;return t}function ln(e,t,n){return e+cn(t-e)*n}function un(e,t,n,r,i){for(let a=0;a<i.length;a++){let o=i[a];if(n>o.y+o.h*.5+.15||n+1.2<o.y-o.h*.5)continue;let s=e-o.x,c=t-o.z,l=Math.max(o.w,o.d)*.5+r;if(!(s*s+c*c>l*l*1.45)){if(o.shape===`round`){let e=o.w*.5+r,t=o.d*.5+r,n=Math.cos(o.yaw),i=Math.sin(o.yaw),a=s*n-c*i,l=s*i+c*n;if(a*a/(e*e)+l*l/(t*t)<1)return!0}else{let e=Math.cos(o.yaw),t=Math.sin(o.yaw),n=s*e-c*t,i=s*t+c*e;if(Math.abs(n)<o.w*.5+r&&Math.abs(i)<o.d*.5+r)return!0}}}return!1}function dn(e,t,n){return n?De(e,t):Ae(e,t)}function fn(e,t,n,r,i,a=.24){if(Math.hypot(e-n.homeX,t-n.homeZ)>n.wanderRadius+.1)return!1;let o=dn(e,t,n.deckOnly);if(o<.48)return!1;if(n.deckOnly){let n=Te(e,t,!0);if(!n.trail.deck||n.trail.surface!==`wood`||n.distance>n.trail.width*.5-.55)return!1}else{if(Oe(e,t)<1.15)return!1;let n=.7;if(Math.abs(Ae(e+n,t)-o)>.42||Math.abs(Ae(e-n,t)-o)>.42||Math.abs(Ae(e,t+n)-o)>.42||Math.abs(Ae(e,t-n)-o)>.42)return!1}if(Math.abs(o-n.y)>.95||un(e,t,o,n.radius+a,r))return!1;for(let r=0;r<i.length;r++){let a=i[r];if(a===n)continue;let o=n.radius+a.radius+.55;if(Math.hypot(e-a.x,t-a.z)<o)return!1}return!0}function pn(e,t,n,r,i,a,o){let s=Math.hypot(n-e,r-t),c=Math.max(2,Math.ceil(s/.65)),l=dn(e,t,i.deckOnly);for(let s=1;s<=c;s++){let u=s/c,d=e+(n-e)*u,f=t+(r-t)*u;if(!fn(d,f,i,a,o,.22))return!1;let p=dn(d,f,i.deckOnly);if(Math.abs(p-l)>.34)return!1;l=p}return!0}function mn(e){let t=document.createElement(`canvas`);t.width=128,t.height=128;let n=t.getContext(`2d`);if(n){let t=e===`available`?{top:`#ffe47a`,bot:`#f2a929`,rim:`#8a500c`,glyph:`!`,text:`#4a2500`}:e===`target`?{top:`#7ef0d6`,bot:`#2aa897`,rim:`#11544b`,glyph:`?`,text:`#ffffff`}:{top:`#ffd280`,bot:`#eb7a34`,rim:`#7c340b`,glyph:`★`,text:`#fffdf2`};n.clearRect(0,0,128,128),n.beginPath(),n.arc(64,60,50,0,Math.PI*2),n.fillStyle=`rgba(255, 252, 232, 0.35)`,n.fill(),n.beginPath(),n.moveTo(50,96),n.lineTo(78,96),n.lineTo(64,118),n.closePath(),n.fillStyle=t.rim,n.fill();let r=n.createLinearGradient(0,16,0,102);r.addColorStop(0,t.top),r.addColorStop(1,t.bot),n.beginPath(),n.arc(64,58,42,0,Math.PI*2),n.fillStyle=r,n.fill(),n.lineWidth=6,n.strokeStyle=`#fffaf0`,n.stroke(),n.beginPath(),n.arc(64,58,45,0,Math.PI*2),n.lineWidth=3,n.strokeStyle=t.rim,n.stroke(),n.fillStyle=t.text,n.font=e===`turnin`?`900 50px system-ui, sans-serif`:`900 56px system-ui, sans-serif`,n.textAlign=`center`,n.textBaseline=`middle`,n.fillText(t.glyph,64,e===`turnin`?60:61)}let r=new S(t);return r.colorSpace=O,new se({map:r,transparent:!0,depthWrite:!1})}function hn(e,t){let n=()=>t.filter(e=>!e.walkable&&!e.dynamic),r=n(),i=(e,t,n,i)=>r.filter(r=>{let a=n+i+Math.max(r.w,r.d)*.5+1.5,o=r.x-e,s=r.z-t;return o*o+s*s<=a*a}),a=[],o=new Map;function s(e){let{id:t,placement:n,object:r,size:o,animations:s,walkGroundSpeed:c}=e;if(!n.source.startsWith(`npc_done/`)||!n.wander)return;let l=new d;for(l.name=`npc-rig-${t}`;r.children.length>0;)l.add(r.children[0]);r.add(l);let u=xe(),f=r.scale.x>.001?1/r.scale.x:1,p=Math.max(.28,Math.max(o.x,o.z)*.44);u.position.set(0,.015*f,0),u.scale.setScalar(p*.85*f),r.add(u);let m=sn(t),h,g,_;if(s&&s.length>0){h=new oe(l);let e=e=>s.find(t=>e.test(t.name)),t=e(/idle|stand|breath/i)??s[0],n=e(/walk|run|move|stroll/i);t&&(g=h.clipAction(t),g.time=m*t.duration,g.play()),n&&n!==t&&(_=h.clipAction(n))}let v=n.wander.pause??[2.2,4.8];a.push({id:t,object:r,rig:l,shadow:u,homeX:n.x,homeZ:n.z,x:r.position.x,y:r.position.y,z:r.position.z,yaw:n.yaw,targetYaw:n.yaw,radius:p,wanderRadius:n.wander.radius,speed:(n.wander.speed??.68)*1.35,pauseRange:v,deckOnly:n.ground===`deck`,state:`idle`,timer:.9+m*2.6,targetX:r.position.x,targetZ:r.position.z,walkPhase:m*Math.PI*2,idlePhase:m*Math.PI*2,curiousYaw:0,greeted:!1,mixer:h,idleAction:g,walkAction:_,activeClip:`idle`,walkBaseSpeed:c??.34,mixerAcc:0,aiAcc:0,localObstacles:i(n.x,n.z,n.wander.radius,p),markerBaseY:(o.y+.44)*f})}e.forEach(s);function c(e,t){let n=e.deckOnly?16:10,r=e.deckOnly?.85:1.15;for(let i=0;i<n;i++){let n=Math.random()*Math.PI*2,i=(.28+Math.random()*.72)*e.wanderRadius,o=e.homeX+Math.sin(n)*i,s=e.homeZ+Math.cos(n)*i;if(!(Math.hypot(o-e.x,s-e.z)<r)&&!(Math.hypot(o-t.x,s-t.z)<e.radius+1.35)&&pn(e.x,e.z,o,s,e,e.localObstacles,a))return e.targetX=o,e.targetZ=s,e.state=`walk`,e.timer=7.5,!0}return!1}function l(e,t,n){if(!e.walkAction||!e.idleAction)return;let r=t?`walk`:`idle`;if(r===`walk`){let t=Math.max(.7,Math.min(2.35,n/Math.max(.18,e.walkBaseSpeed)));e.walkAction.setEffectiveTimeScale(t)}if(r===e.activeClip)return;e.activeClip=r;let i=t?e.walkAction:e.idleAction,a=t?e.idleAction:e.walkAction;i.enabled=!0,i.reset().setEffectiveWeight(1).play(),a.crossFadeTo(i,.24,!1)}let u=null;return{agents:a,addResidents(e){e.forEach(s)},refreshStaticObstacles(){r=n();for(let e of a)e.localObstacles=i(e.homeX,e.homeZ,e.wanderRadius,e.radius)},findNearest(e,t,n){let r=null;for(let i=0;i<a.length;i++){let o=a[i],s=Math.hypot(o.x-e,o.z-t);s<=n&&(!r||s<r.distance)&&(r={id:o.id,x:o.x,y:o.y,z:o.z,distance:s})}return r},setTalking(e){u=e},setQuestMarkers(e){for(let t of a){let n=e.get(t.id);if(!n){t.marker&&(t.marker.visible=!1);continue}let r=o.get(n);r||(r=mn(n),o.set(n,r));let i=t.object.scale.x>.001?1/t.object.scale.x:1;t.marker?(t.marker.material=r,t.marker.visible=!0):(t.marker=new ne(r),t.marker.name=`npc-quest-marker-${t.id}`,t.marker.scale.setScalar(.56*i),t.marker.position.set(0,t.markerBaseY,0),t.marker.renderOrder=6,t.object.add(t.marker))}},update(e,t,n,r=!1){if(e<=0||a.length===0)return;let i=!1;for(let o=0;o<a.length;o++){let s=a[o];if(s.idlePhase+=e*1.9,r){s.mixer?.update(e);continue}let d=t.x-s.x,f=t.z-s.z,p=d*d+f*f,m=u===s.id;if(!m&&p>3025&&(s.aiAcc+=e,s.aiAcc<.2)){s.mixer&&(s.mixerAcc+=e,s.mixerAcc>=.1&&(s.mixer.update(s.mixerAcc),s.mixerAcc=0));continue}let h=s.aiAcc>0?s.aiAcc:e;s.aiAcc=0;let g=m||p<2.35*2.35,_=!1,v=0;if(g){let e=Math.sqrt(p);if(!m&&e<s.radius+.83){let t=Math.min(h*s.speed,s.radius+.83-e),n=e>.01?Math.atan2(-d,-f):s.yaw;for(let e of[0,.76,-.76,1.46,-1.46]){let r=s.x+Math.sin(n+e)*t,i=s.z+Math.cos(n+e)*t;if(fn(r,i,s,s.localObstacles,a,.12)){s.x=r,s.z=i,s.y=dn(r,i,s.deckOnly),_=t>.001,v=_?s.speed:0;break}}}s.state=`idle`,s.timer=Math.max(s.timer,1.4),s.targetYaw=Math.atan2(d,f),s.greeted=!0}else if(s.state===`idle`){if(s.greeted&&(s.greeted=!1,s.timer=.7+Math.random()*1.1),s.timer-=h,s.timer<=0){if(i)s.timer=.05;else if(i=!0,!c(s,t)){let[e,t]=s.pauseRange;s.timer=e+Math.random()*(t-e),s.curiousYaw=(Math.random()-.5)*.55}}else s.targetYaw=s.yaw+Math.sin(s.idlePhase*.35)*.002+s.curiousYaw*.015}else{let e=s.targetX-s.x,n=s.targetZ-s.z,r=Math.hypot(e,n);if(s.timer-=h,r<.24||s.timer<=0){s.state=`idle`;let[e,t]=s.pauseRange;s.timer=e+Math.random()*(t-e),s.curiousYaw=(Math.random()-.5)*.45}else{let i=Math.atan2(e,n);s.targetYaw=i;let o=Math.abs(cn(i-s.yaw)),c=o>.75?0:o>.35?.5:1,l=Math.min(r,s.speed*c*h),u=s.x+e/r*l,d=s.z+n/r*l,f=Math.hypot(u-t.x,d-t.z)>s.radius+.72;if(c===0)_=!1,v=0;else if(f&&fn(u,d,s,s.localObstacles,a,.16)){s.x=u,s.z=d;let e=dn(u,d,s.deckOnly);s.y+=(e-s.y)*(1-Math.exp(-h*14)),_=l>.001,v=h>0?l/h:s.speed}else s.state=`idle`,s.timer=.8+Math.random()*1.4}}if(s.yaw=ln(s.yaw,s.targetYaw,1-Math.exp(-h*(_?6.5:5.5))),s.object.position.set(s.x,s.y,s.z),s.object.rotation.set(0,s.yaw,0),n?.(s.id,s.x,s.y,s.z),s.mixer)l(s,_,v),p>2304?(s.mixerAcc+=h,s.mixerAcc>=.08&&(s.mixer.update(s.mixerAcc),s.mixerAcc=0)):(s.mixer.update(h+s.mixerAcc),s.mixerAcc=0);else{let t=s.object.scale.x>.001?1/s.object.scale.x:1;if(_){s.walkPhase+=e*(s.speed*7.8);let n=Math.abs(Math.sin(s.walkPhase)),r=Math.sin(s.walkPhase),i=(n-.35)*.055;s.rig.position.y=n*.082*t,s.rig.rotation.z=r*.088,s.rig.rotation.x=.045+Math.cos(s.walkPhase*2)*.018,s.rig.scale.set(1-i*.45,1+i,1-i*.45);let a=s.radius*.85*(1-n*.16)*t;s.shadow.scale.setScalar(a)}else{let n=1-Math.exp(-e*10),r=Math.sin(s.idlePhase)*.016,i=s.greeted?Math.max(0,Math.sin(s.idlePhase*2.4))*.018:0;s.rig.position.y+=(i*t-s.rig.position.y)*n,s.rig.rotation.z+=(0-s.rig.rotation.z)*n,s.rig.rotation.x+=(0-s.rig.rotation.x)*n,s.rig.scale.set(1-r*.4,1+r,1-r*.4),s.shadow.scale.setScalar(s.radius*.85*t)}}if(s.marker&&s.marker.visible){let e=s.object.scale.x>.001?1/s.object.scale.x:1;s.marker.position.y=s.markerBaseY+Math.sin(s.idlePhase*1.9)*.075*e}}},release(){for(let e of a)e.mixer?.stopAllAction(),e.shadow.geometry.dispose(),e.shadow.material.dispose();for(let e of o.values())e.map?.dispose(),e.dispose();o.clear()}}}function gn(e,t,n,r){let i=(e%n+n)%n,a=(t%n+n)%n,o=Math.sin(i*127.1+a*311.7+r*74.7)*43758.5453123;return o-Math.floor(o)}function _n(e,t,n,r){let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=i-o,l=a-s,u=c*c*(3-2*c),d=l*l*(3-2*l),f=gn(o,s,n,r),p=gn(o+1,s,n,r),m=gn(o,s+1,n,r),h=gn(o+1,s+1,n,r);return f+(p-f)*u+(m-f)*d+(f-p-m+h)*u*d}function vn(e,t,n,r){let i=e*n,a=t*n,o=Math.floor(i),s=Math.floor(a),c=9;for(let e=-1;e<=1;e++)for(let t=-1;t<=1;t++){let l=o+t,u=s+e,d=l+.15+.7*gn(l,u,n,r),f=u+.15+.7*gn(l,u,n,r+19.3),p=i-d,m=a-f,h=p*p+m*m;h<c&&(c=h)}return Math.max(0,1-Math.sqrt(c)*1.12)}function yn(e=256){let t=new Uint8Array(e*e*4);for(let n=0;n<e;n++){let r=n/e;for(let i=0;i<e;i++){let a=i/e,o=_n(a,r,3,1.3)*.54+_n(a,r,6,5.7)*.3+_n(a,r,12,11.9)*.16,s=vn(a,r,4,21.1)*.65+vn(a,r,8,37.7)*.35,c=o*.56+s*.44,l=vn(a,r,7,51.3)*.58+vn(a,r,14,67.9)*.42,u=vn(a,r,16,83.1)*.55+_n(a,r,32,97.5)*.45,d=a+(_n(a,r,3,109.1)-.5)*.18,f=r+(_n(a,r,3,127.7)-.5)*.08,p=_n(d,f*2.4,5,139.3)*.62+_n(d*1.5,f*3.8,12,151.9)*.38,m=(n*e+i)*4;t[m]=Math.round(Math.min(1,Math.max(0,c))*255),t[m+1]=Math.round(Math.min(1,Math.max(0,l))*255),t[m+2]=Math.round(Math.min(1,Math.max(0,u))*255),t[m+3]=Math.round(Math.min(1,Math.max(0,p))*255)}}let n=new N(t,e,e,m);return n.wrapS=n.wrapT=f,n.magFilter=y,n.minFilter=g,n.generateMipmaps=!0,n.needsUpdate=!0,n}function bn(){let e={value:0},t={value:0},n=Ke()!==`desktop`,r=n?3:5,i=yn(256),a=new j({uniforms:{clock:e,uReflect:t,dusk:H.dusk,rain:H.rain,dark:H.dark,tNoise:{value:i}},side:1,depthWrite:!1,fog:!1,vertexShader:`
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
        // Align sun with scene DirectionalLight (-0.45, 0.78, 0.43)
        vec3 sunDir = normalize(vec3(-.63, .73, .295));
        float sunCos = max(dot(dir, sunDir), 0.0);

        // Bright horizon fading to a cobalt zenith.
        vec3 horizonLin = vec3(.74, 1.06, 1.48);
        vec3 midSkyLin  = vec3(.044, .37, 1.19);
        vec3 zenithLin  = vec3(.025, .105, .56);

        vec3 sky = mix(horizonLin, midSkyLin, smoothstep(-.045, .19, y));
        sky = mix(sky, zenithLin, smoothstep(.13, .64, y));

        // Warm golden Mie solar scatter + crisp sunlit halo
        float horizonGlow = pow(sunCos, 2.8) * (1.0 - smoothstep(0.0, 0.40, y));
        sky += vec3(0.30, 0.22, 0.11) * horizonGlow * 0.52;
        float sunHalo = pow(sunCos, 10.0) * 0.26 + pow(sunCos, 90.0) * 0.55;
        float sunDisc = smoothstep(0.9985, 0.9994, sunCos);
        sky += vec3(1.0, 0.92, 0.72) * sunHalo + vec3(1.45, 1.35, 1.10) * sunDisc;

        // 2. High-altitude cirrus wisps + adaptive 3D Volumetric Cumulus Cloud Deck
        if (dir.y > 0.015) {
          bool reflectPass = uReflect > 0.5;
          if (!reflectPass) {
            vec2 cirrusP = shellProject(dir, 2.25) * 0.055 + vec2(clock * 0.0014, -clock * 0.0005);
            float c1 = texture2D(tNoise, cirrusP).a;
            float c2 = texture2D(tNoise, cirrusP * 2.1 + vec2(0.41, 0.19)).a;
            float cirrus = smoothstep(0.66, 0.93, c1 * 0.65 + c2 * 0.45) * smoothstep(0.08, 0.30, y) * 0.12;
            sky = mix(sky, mix(vec3(0.86, 0.94, 1.0), vec3(1.0, 0.97, 0.89), pow(sunCos, 2.0)), cirrus);
          }

          vec3 accumLight = vec3(0.0);
          float transmittance = 1.0;
          vec2 sunOff = normalize(sunDir.xz + vec2(0.0001)) * 0.26;
          float hg = pow(sunCos, 6.0) * 0.52 + pow(sunCos, 2.0) * 0.12;
          float denom = reflectPass ? 3.0 : float(${r});
          float alphaGain = reflectPass ? 0.92 : (0.70 * 8.0 / float(${r}));

          for (int i = 0; i < ${r}; i++) {
            if (reflectPass && i >= 3) break;
            float h = (float(i) + 0.5) / denom;
            float alt = mix(0.86, 1.88, h);
            vec2 uv = shellProject(dir, alt) * 0.30;
            float d = sampleCumulus(uv, h, clock);
            if (d > 0.005) {
              float dSun = sampleCumulusShadow(uv + sunOff, min(0.98, h + 0.20), clock);
              float sunTrans = exp(-dSun * 2.35);
              float heightLit = smoothstep(0.05, 0.84, h);
              float lit = clamp(sunTrans * (0.44 + 0.56 * heightLit) + heightLit * 0.22, 0.0, 1.0);

              vec3 bellyCol = mix(vec3(0.21, 0.39, 0.61), vec3(0.35, 0.54, 0.74), smoothstep(0.0, 0.36, y));
              vec3 crownCol = vec3(2.1, 2.04, 1.93);
              float crest=texture2D(tNoise,uv*.71+vec2(.12,-.28)+clock*.0009).g;
              float facets=lit+.25*(crest-.46)+.085*(1.-d);
              vec3 sampleCol=mix(bellyCol*.83,vec3(.83,1.07,1.51),smoothstep(.29,.54,facets));
              sampleCol=mix(sampleCol,crownCol,smoothstep(.53,.74,facets));
              sampleCol += vec3(1.0, 0.94, 0.80) * hg * sunTrans * (1.0 - d * 0.42);

              float stepAlpha = clamp(d * alphaGain, 0.0, 0.95);
              accumLight += transmittance * sampleCol * stepAlpha;
              transmittance *= (1.0 - stepAlpha);
              if (transmittance < 0.03) break;
            }
          }

          float cloudAlpha = 1.0 - transmittance;
          if (cloudAlpha > 0.002) {
            vec3 cloudRgb = accumLight / max(cloudAlpha, 0.001);
            float horizonFade = smoothstep(0.015, 0.14, y);
            cloudRgb = mix(horizonLin * 1.04, cloudRgb, 0.42 + 0.58 * horizonFade);
            sky = mix(sky, cloudRgb, smoothstep(.03,.91,cloudAlpha) * horizonFade);
          }
        } else {
          sky = mix(horizonLin, vec3(0.32, 0.56, 0.58), (1.-smoothstep(-.25,0.,dir.y)));
        }

        if(dusk>.001){
          float cloud=smoothstep(.55,1.44,sky.r);
          vec3 sunset=mix(vec3(2.1,.609,.23),vec3(.20,.13,.45),smoothstep(-.05,.39,y));
          sunset+=vec3(1.1,.45,.12)*pow(sunCos,4.)+vec3(1.2,.52,.33)*cloud;
          sky=mix(sky,sunset,dusk);
        }
        if(rain>.001){
          float overcast=dot(sky,vec3(.27,.51,.22));
          sky=mix(sky,vec3(.24,.34,.52)*(.42+.72*overcast),rain);
        }
        if (dark > 0.002) {
          // Night: the same clouds, dim and blue, over a sky that the stars can show in.
          float glow = dot(sky, vec3(0.3, 0.5, 0.2));
          vec3 night = mix(vec3(0.030, 0.060, 0.150), vec3(0.004, 0.010, 0.045), smoothstep(0.0, 0.6, y));
          night += vec3(0.05, 0.07, 0.13) * smoothstep(0.45, 1.1, glow) * 0.6;
          sky = mix(sky, night, dark);
        }
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}),o=new ce(440,20,12),s=new P(o,a);return s.name=`moonbay-sky-dome`,s.renderOrder=10,s.frustumCulled=!1,{mesh:s,clock:e,setReflectMode(e){t.value=+!!e},release(){o.dispose(),a.dispose(),i.dispose()}}}function xn(e){return()=>(e=e*16807%2147483647)/2147483647}function Sn(){let e=[],t=[],n=[],r=xn(512);for(let i=0;i<2;i++){let a=1536,o=i?292:364;for(let s=0;s<=a;s++){let c=s/a*Math.PI*2,l=Math.sin(c),u=Math.cos(c),d=.45*Math.sin(c*7+i*3)+.29*Math.cos(c*13-2*i)+.17*Math.sin(c*23)+.09*Math.cos(c*42+i),f=Math.max(0,(i?7:26)+d*(i?25:39)+Math.sin(c*103)*1.7+(r()-.5)*2.1),p=M.smoothstep(1-u,.003,.043),m=5*Math.sin(c*35+i)+2.8*Math.cos(c*85)+1.4*Math.sin(c*177),h=Math.max(0,(f+m)*(.95+.08*Math.sin(c*56))*(.11+.89*p));for(let r=0;r<4;r++){let a=[0,.38,.73,1][r],d=o-(1-a)*(14+8*Math.cos(c*17)),f=(1-a)*(.054*Math.sin(c*19)+.028*Math.cos(c*6)),p=(l+u*f)*d,m=r===0?-4:h*a,g=(-u+l*f)*d;e.push(p,m,g);let _=c+(1-a)*(.057*Math.sin(c*18)+.076),v=(.056*Math.sin(_*75+i)+.12*Math.cos(_*26)+.045*Math.sin(_*152))*(.3+a),y=1/(1+Math.exp(-(v-.018)*45)),b=new k(i?4358050:7838673);b.lerp(new k(i?12905439:14939135),M.clamp((1-a)*.85+.21*y+v*.45,0,1)),!i&&m>40+Math.sin(c*73)*6&&b.lerp(new k(15398399),.19+.55*y),t.push(b.r,b.g,b.b);let x=e.length/3-1;s&&r&&n.push(x-5,x-4,x,x-5,x,x-1)}}}let i=new _;i.setAttribute(`position`,new l(e,3)),i.setAttribute(`color`,new l(t,3)),i.setIndex(n);let a=new j({vertexColors:!0,side:2,uniforms:{dark:H.dark,dusk:H.dusk,rain:H.rain},vertexShader:`varying vec3 tint;
      void main(){
        tint=color;
        vec3 p=position+vec3(cameraPosition.x,0.,cameraPosition.z);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,fragmentShader:`varying vec3 tint; uniform float dark,dusk,rain;
      void main(){
        vec3 mist=mix(tint,tint*vec3(.94,.54,.56)+vec3(.108,.043,.064),dusk);
        mist=mix(mist,vec3(.19,.28,.38)+.12*tint,rain);
        gl_FragColor=vec4(mist*mix(vec3(1.),vec3(.055,.093,.21),dark),1.);
        #include <colorspace_fragment>
      }`}),o=new P(i,a);return o.name=`misty-isles`,o.frustumCulled=!1,o}function Cn(e,t,n){let r=new d,i=xn(1601),a=new I({side:2,vertexColors:!0});a.onBeforeCompile=e=>{e.uniforms.breeze=t,e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
attribute float bend; uniform float breeze;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        float wind=sin(position.x*.87+position.z*.52+breeze*1.8);
        float fade=1.-smoothstep(${n?`16.,26.`:`23.,39.`},distance(cameraPosition,position));
        transformed.y-=bend*(1.-fade)*1.35;
        transformed.x+=wind*bend*.19;
      `),e.fragmentShader=e.fragmentShader.replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
        normal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));`)},a.customProgramCacheKey=()=>`coast-blossoms-`+n;let o=[16775921,16761666,13283583,16748976,9561855].map(e=>new k(e)),s=new k(3571795),c=new k(11655259),u=new k(7388299);for(let t of e){if(!t.visible)continue;let e=t.geometry.getAttribute(`position`),d=t.geometry.getAttribute(`blend`),f=1;for(;f<e.count&&e.getZ(f)===e.getZ(0);)f++;let p=[],m=[],h=[];function g(e,t,n,r,i){p.push(e,t+r,n),m.push(i.r,i.g,i.b),h.push(r)}for(let t=0;t<e.count-f;t++){if((t+1)%f===0||e.getY(t)<.8||i()>(n?.38:.68)||[t,t+1,t+f,t+f+1].some(e=>Math.max(d.getX(e),d.getY(e),d.getZ(e),d.getW(e))>.32))continue;let r=e.getX(t),a=e.getZ(t),l=Math.sin(r*.7+Math.sin(a*.8))+Math.cos(a*.51+r*.23),p=l>1.05,m=o[Math.floor(i()*o.length)],h=p?10:l>-.2?6:3,_=c.clone().lerp(u,.47-.23*l),v=e.getY(t),y=e.getY(t+1),b=e.getY(t+f),x=e.getY(t+f+1);for(let e=0;e<h;e++){let t=i(),c=i(),l=i()*6.283,u=(.1+i()*.16)*(p?1.3:1),d=(t+c<1?v+(y-v)*t+(b-v)*c:x+(b-x)*(1-t)+(y-x)*(1-c))-.025,f=r+t,h=a+c;for(let e=0;e<(n?4:6);e++){let t=l+e*2.4,n=Math.cos(t),r=Math.sin(t),a=.018+i()*.018,o=.024+i()*.068,c=.06+i()*.099;g(f+n*o-r*a,d,h+r*o+n*a,0,s),g(f+n*o+r*a,d,h+r*o-n*a,0,s),g(f+n*c,d,h+r*c,u*(.46+.52*i()),_)}if(p&&e%2==0){g(f-.009,d,h,0,s),g(f+.009,d,h,0,s),g(f,d,h,u,_);for(let e=0;e<5;e++){let t=l+e*1.256637;g(f,d,h,u-.02,o[1]);for(let e of[-.54,.54])g(f+.054*Math.cos(t+e),d,h+.054*Math.sin(t+e),u+.014+.031*Math.sin(t+e),m)}}}}if(!p.length)continue;let v=new _;v.setAttribute(`position`,new l(p,3)),v.setAttribute(`color`,new l(m,3)),v.setAttribute(`bend`,new l(h,1));let y=new Float32Array(p.length);for(let e=1;e<y.length;e+=3)y[e]=1;v.setAttribute(`normal`,new re(y,3));let b=new P(v,a);b.receiveShadow=!0,b.name=`coastal-meadow`,v.computeBoundingBox(),r.add(b)}return r}function wn(e,t){let n=new _,r=xn(233),i=[],a=[];for(let e=0;e<(t?650:1700);e++){let e=r()*24,t=r()*13,n=r()*24;for(let r of[0,1,2])i.push(e,t,n),a.push(r)}n.setAttribute(`position`,new l(i,3)),n.setAttribute(`tail`,new l(a,1));let o=new j({uniforms:{clock:e,rain:H.rain},transparent:!0,depthWrite:!1,side:2,vertexShader:`uniform float clock;attribute float tail;varying float opacity;
      void main(){
        vec3 span=vec3(24.,13.,24.);
        vec3 p=mod(position+vec3(clock*1.2,-clock*10.,0.)-cameraPosition,span)-span*.5;
        float d=length(p);
        vec4 eye=viewMatrix*vec4(p+cameraPosition,1.);
        eye.xy+=tail>1.5?vec2(-.034,.26):vec2((tail-.5)*.012,0.);
        opacity= smoothstep(1.,4.,d)*(1.-smoothstep(9.,12.,d))*(tail>1.5?0.:.58);
        gl_Position=projectionMatrix*eye;
      }`,fragmentShader:`uniform float rain;varying float opacity;
      void main(){gl_FragColor=vec4(.82,.93,1.,rain*opacity);}`}),s=new P(n,o);return s.name=`passing-shower`,s.frustumCulled=!1,s.renderOrder=5,s.visible=!1,s}function Tn(){let e=[],t=new ve,n=xn(347);function r(n,r,i,a,o,s=0){let c=n.index?n.toNonIndexed():n;c!==n&&n.dispose(),c.rotateZ(s).translate(i,a,o).applyMatrix4(t.matrix);let l=new k(r),u=new Float32Array(c.getAttribute(`position`).count*3);for(let e=0;e<u.length;e+=3)l.toArray(u,e);c.setAttribute(`color`,new re(u,3)),e.push(c)}for(let e of[-1,1]){t.position.set(121+e*3.36,4.32-e*.061,117.95+e*.075),t.rotation.y=e*.715,t.updateMatrix(),r(new L(3.31,.46,1.09),13081716,0,-.17,0),r(new L(3.37,.05,1.15),10056010,0,.034,0),r(new L(3.41,.108,1.19),16045219,0,.103,0),r(new L(3.18,.035,.96),5203e3,0,.158,0);for(let e of[-1,1]){r(new L(3.24,.11,.026),2319730,0,-.055,.55*e);for(let t of[-1.47,-.72,0,.72,1.47])r(new L(.103,.103,.023),16569475,t,-.056,.564*e,Math.PI/4)}}for(let[e,n]of Ye.entries()){let[i,,a]=V[n.id].size;t.position.set(n.x,B(n.x,n.z).y,n.z),t.rotation.y=n.yaw,t.scale.fromArray(n.stretch).multiplyScalar(n.scale),t.updateMatrix();let o=[2.02,2.05,2.01,2.08][e],s=[2.38,2.38,2.41,2.82][e],c=[1407875,5470020,1795703,10831920][e];if(n.id!==`cottage-moss`)for(let e of[-1,1]){let t=i*.47,n=a*.421,o=-e*Math.atan2(n,t);r(new L(Math.hypot(t,n),.156,.46),6961444,e*t*.5,a*.932-n*.5,s-.224,o),r(new L(Math.hypot(t,n),.022,.11),14986850,e*t*.5,a*.931-n*.5,s-.03,o);for(let i of[.31,.57,.86])r(new L(.125,.125,.135),14197592,e*t*i,a*.932-n*i,s-.01,Math.PI*.25)}if(e===2){t.scale.multiplyScalar(.64),t.updateMatrix();let e=1.69/.64,n=a*.48/.64,i=o/.64;r(new L(.14,.66,.17),5649954,e,n-.21,i+.05),r(new L(.11,.115,.8),5780257,e,n,i+.38),r(new ce(.088,8,6),16366154,e,n,i+.806);let s=i+.712;r(new L(.96,.067,.082),6832171,e,n-.04,s);for(let t of[-1,1])r(new L(.036,.3,.037),14260814,e+t*.29,n-.17,s),r(new L(.076,.076,.1),16172400,e+t*.455,n-.04,s,Math.PI/4);r(new L(.85,.9,.095),5715496,e,n-.685,s),r(new L(.802,.85,.108),15711598,e,n-.685,s),r(new L(.744,.79,.12),c,e,n-.685,s);for(let t of[-1,1])r(new L(.07,.07,.16),16766584,e+t*.262,n-.69,s,Math.PI/4),r(new L(.48,.022,.15),16763509,e,n-.69+t*.307,s);r(new L(.275,.275,.145),16768657,e,n-.69,s,Math.PI/4),r(new L(.14,.14,.151),c,e,n-.69,s,Math.PI/4)}t.scale.setScalar(1);let l=V[n.id].size[1]*n.scale*n.stretch[2]*.5,[u,d]=Fe(n,-2.62,l+1.33);t.position.set(u,B(u,d).y,d),t.rotation.y=n.yaw,t.updateMatrix();let f=[1473930,3507798,13062707,2976141][e];r(new L(.15,1.15,.16),8999468,0,.49,0),r(new L(.68,.46,.5),f,0,1.12,0);for(let e of[-1,1])r(new L(.51,.075,.62),5783091,e*.205,1.4,0,-e*.36);r(new L(.48,.105,.028),16764264,0,1.24,.26),r(new L(.405,.054,.04),3417148,0,1.24,.267),r(new L(.13,.13,.04),16768901,0,1.03,.26,Math.PI/4)}for(let[e,i]of je.filter(e=>e.id===`market-stall`).entries()){let a=e%2?1:-1,o=i.x+a*1.04*Math.cos(i.yaw)+1.12*Math.sin(i.yaw),s=i.z-a*1.04*Math.sin(i.yaw)+1.12*Math.cos(i.yaw);t.position.set(o,B(o,s).y,s),t.rotation.y=i.yaw+.09*a,t.updateMatrix(),r(new L(.82,.34,.53),8210476,0,.175,0);for(let e of[.12,.29])r(new L(.87,.13,.56),12548418,0,e,0);for(let e of[-1,1])r(new L(.065,.42,.61),7684904,e*.395,.21,0);for(let t=0;t<12;t++){let i=[15025184,16756004,10078526][e%3];r(new ee(.111),i,(t%4-1.5)*.18,.37+n()*.09,(Math.floor(t/4)-1)*.17)}}let i=z(e,!1);for(let t of e)t.dispose();let a=new P(i,new I({vertexColors:!0}));return a.name=`mail-and-market`,a.castShadow=a.receiveShadow=!0,a}function En(e){let t=new d,r=xn(723);t.position.set(Xe.x,Xe.y+3.02,Xe.z);let i=new P(new o(11.5,11.5),new j({transparent:!0,depthWrite:!1,side:2,uniforms:{clock:e},vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`varying vec2 p;uniform float clock;
      void main(){
        float r=length(p),angle=atan(p.y,p.x);
        float arc=1.-smoothstep(.003,.011,abs(r-.796));
        float inner=1.-smoothstep(.002,.007,abs(r-.752));
        float ticks=smoothstep(.982,.996,cos(angle*36.+clock*.23));
        float stars=smoothstep(.994,.999,cos(angle*8.))*(1.-smoothstep(.02,.069,abs(r-.796)));
        float line=stars+(arc*.56+inner*.31+ticks*.7*(1.-smoothstep(.01,.047,abs(r-.778))))*smoothstep(-.18,.24,cos(angle*4.+.5));
        float aura=(1.-smoothstep(.20,.96,r))*.33;
        gl_FragColor=vec4(1.,.83,.35,min(1.,line+aura));
        #include <colorspace_fragment>
      }`}));i.position.z=-.92,t.add(i);let a=new _,s=[];for(let e=0;e<52;e++){let e=r()*6.283,t=2.55+r()*2.6;s.push(Math.cos(e)*t,Math.sin(e)*t*.85,r()*3-1.5)}a.setAttribute(`position`,new l(s,3));let c=new n(a,new j({transparent:!0,depthWrite:!1,uniforms:{clock:e},vertexShader:`uniform float clock;varying float pulse;
      void main(){
        float phase=position.x*8.+clock*1.4;
        pulse=pow(.5+.5*sin(phase),3.);
        vec4 mv=modelViewMatrix*vec4(position+vec3(.11*cos(phase),.24*sin(phase*.7),0.),1.);
        gl_Position=projectionMatrix*mv;gl_PointSize=clamp((65.+310.*pulse)/max(1.,-mv.z),1.,28.);
      }`,fragmentShader:`varying float pulse; void main(){
      vec2 p=abs(gl_PointCoord-.5);
      float r=sqrt(p.x)+sqrt(p.y);
      gl_FragColor=vec4(1.,.93,.55,(1.-smoothstep(.25,.74,r))*(.34+.66*pulse));
      #include <colorspace_fragment>
    }`}));return t.add(c),t}function Dn(){let e={value:0},t=(t=0)=>({...c.clone(ye.fog),clock:e,impact:{value:t}}),r=(e,n)=>new j({name:e?`Aerated falling water`:`Deep pools and shallows`,defines:e?{FALLING_WATER:1}:{},uniforms:t(n),side:2,fog:!0,vertexShader:`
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
    `}),i=()=>new j({name:`Sunlit cascade spray`,uniforms:t(),transparent:!0,depthWrite:!1,fog:!0,vertexShader:`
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
    `}),a,o,s,u;function d(e){let t=e.geometry.getAttribute(`uv`),r=e.geometry.getAttribute(`position`),a=[];for(let e=0;e<t.count;e++){let n=t.getX(e);t.getY(e)>.998&&n>.13&&n<.87&&a.push(e)}if(!a.length)return;let o=[],s=[];for(let[e,t]of a.entries())o.push(r.getX(t),r.getY(t),r.getZ(t)),s.push(e*17%31/31,(e*11+7)%29/29,(e*13+9)%23/23);let c=new _;c.setAttribute(`position`,new l(o,3)),c.setAttribute(`launch`,new l(s,3)),c.computeBoundingSphere(),c.boundingSphere.radius+=1;let d=new n(c,u??=i());d.name=`cascade-spray`,e.add(d)}function f(e){let t=[];e.traverse(e=>{if(e instanceof P){if(e.name.startsWith(`cascade-water-drop-`))e.material=a??=r(!0,0),t.push(e);else if(e.name===`cascade-water-pool-source`)e.material=s??=r(!1,0);else if(e.name.startsWith(`cascade-water-pool-`))e.material=o??=r(!1,1);else return;e.castShadow=!1,e.receiveShadow=!1}});for(let e of t)d(e)}return{clock:e,dress:f}}var On=`/pet/assets/harbour-color-D3C_hk9W.webp`,kn=`/pet/assets/harbour-orm-BtKHkJpG.webp`,An=`data:image/webp;base64,UklGRvgDAABXRUJQVlA4IOwDAADwOwCdASoAAgABPj0ei0UiIaEQb1RoIAPEtLdsnUzbEDfudblAfgB+f43XPKfwDos9Mr3f+3W4fSrGM/QTWgeokG68DLXYZoTPvprYIBS4ndjkB3seV5q1jHiMvT8OhJuxrt4AVAxEBDEF8/T0lrsL7Z7P/eKDr8glT5VlPB6iaSMeI0kY8RX4UEGIzIOpRBCvtQ/Q1/0dbtTUebuyHiGbmqjSRjxGkjHiNJFV1InKKp5MQoGeEw4PX0JVYcJsoQQuOvQvcOMqjjHbflk0d7HleayXYWlAeioyzWMdPqBKLXnQ1CPVVFebEIk7RbGH33P85ibCntbrJTh/72PK80CEjv5SWkD1Ey/heugdWoTfJj+uWIf886jbY8Zu4gVbDA3ex5Xmw3Ti6lAeoJZoEGVM6DxFP5FX43vgYAantXbkEVzaxjxGlHuv8RpIx1ZnanLXmg0iMsPtxk13vdJOpnqbVFQcUx4jV0Y+ZJuN2sE+ggotI858edjNJGPEZaCnlJW3O6vNWsY8RpIx4jSRjxGkjHiNJGPEaSMeI0kY8RpIx4jSRjxGkjHiNJGPEaSMeI0kY8RpIx4jSRjxGkjHiNJGPEaSMeI0kY8RpIx4jSRjxGkjHiNJGPEaSMeI0kY8RpIx4jSRjxGjYAD+/+N3w8VUQGvtGnf8wmS930Y5erUfwQUNKrWX5zTmW9FbLmsGEHBUPGUQ/J0Ra6lcxmEwp/q3fDcb0CDWy2qtEelmrQRITGwonT0L6bF2CFfPd/O9dr1Azgs2AGwbmhcUyT6zcdd9wQc1U5IKxYtWmfX+b33DOv3e2IbEL+gMGV1qKmsYVPQ9AIcOxJ5Zri+CQHOmC3lo8dj94gB2eT2OXmxggWfpjqjqVE4w4IUAsuYVNKJBrF6IAXmWxPX3dlezuJGxUXn/lDSeVJ1RceiumVsu1cOO+m+54TuhZWiN8uZlwACIFo3teQJWvF8u2+/pIK3Qy9xFhB2tGYFAYSHawACkcU99HdvjLogtZEJC+cRw7RG75CMb3S4z/78lv//3KEWwrH/9vAcjv/7esobofQCrMG65K3Ml1MnK7AjiqsQL8uKFyizM71JvqPrhhaJiN2HuR+IP4TvWrB8VJzo7FeGgs7MZkdJOnV1OAI9uUZAv2eFcvAHmM75TYGaNygevcaPn9/4b3TBttZSFdeyvcdURQIvse63PiWIZODRdcnJCWSz6MaK1LMjz9L9OmDVbqBO7x+pCkQ/QbWYqlbb5FwQ+UoDxzYOJXdBBgol8e6osgI+1v38brxn0bKLKk+dtFAh8BEYCIEAAAE7e4ioAAAAAAAAAAAAAAAAAAAAAAAAAAA==`,jn;function Mn(){return jn??=(async()=>{let e=new he,[t,n,r]=await Promise.all([On,kn,An].map(t=>e.loadAsync(t)));for(let e of[t,n,r])e.flipY=!1,e.anisotropy=4,e.userData.sharedAtlas=!0;t.colorSpace=r.colorSpace=O;let i=new R({name:`HarbourAtlas`,map:t,vertexColors:!0,roughness:1,metalness:1,roughnessMap:n,metalnessMap:n,emissive:16777215,emissiveMap:r});return i.addEventListener(`dispose`,()=>{jn=void 0}),i})().catch(e=>{throw jn=void 0,e}),jn}async function Nn(e){let t=[];if(e.traverse(e=>{e instanceof P&&!Array.isArray(e.material)&&e.material.name===`HarbourAtlas`&&t.push(e)}),!t.length)return;let n=await Mn();for(let e of t)e.material.dispose(),e.material=n}var Pn=new Map;function Fn(e){let t=Pn.get(e);return t||(t=new R({color:e,roughness:.86}),Pn.set(e,t)),t}var J=16768940,Y=8606268,In=3365715,Ln=5081485,Rn=15188896,X=(e,t)=>new k(e).multiplyScalar(t).getHex();function zn(e,t,n,r=0,i=0,a=0){let o=new P(t,Fn(n));return o.position.set(r,i,a),o.castShadow=!0,o.receiveShadow=!0,e.add(o),o}function Z(e,t,n,r,i,a=0,o=r/2,s=0,c=.04){return zn(e,new L(t,r,n),i,a,o,s)}function Q(e,t,n,r,i,a,o,s,c=0){let l=zn(e,new ee(1,Math.min(1,c)),i,a,o,s);return l.scale.set(t/2,r/2,n/2),l}function $(e,t,n,r,i,a=0,o=r/2,s=0,c=8){return zn(e,new de(t,n,r,Math.min(16,c)),i,a,o,s)}function Bn(e,t,n,i,a=8){return zn(e,new b(new r(t),Math.min(10,a),n,5,!1),i)}function Vn(e,t,n,r,i,a,o,s=!1){let c=zn(e,new w(t,n,6,18),r,i,a,o);return s&&(c.rotation.x=Math.PI/2),c}function Hn(e,t,n,r,i,a,o){return zn(e,new v(t,{depth:n,bevelEnabled:!1,steps:1,curveSegments:8}),r,i,a,o-n/2)}function Un(e,t){let n=new p;return n.moveTo(-e/2,0),n.lineTo(e/2,0),n.lineTo(e/2,t-e/2),n.absarc(0,t-e/2,e/2,0,Math.PI),n.closePath(),n}function Wn(e,t,n,r,i,a){n>i&&$(e,i*.16,i*.16,n,7051068,t,n*.49,r,5);for(let o=0;o<5;o++){let s=o*Math.PI*2/5;Q(e,i,i,i*.56,a,t+Math.sin(s)*i*.56,n,r+Math.cos(s)*i*.56,0)}Q(e,i*.81,i*.8,i*.64,16305264,t,n+i*.11,r,0)}function Gn(e,t,n,r,i){$(e,.12,.31,r*.62,Y,0,r*.31,0,9);let a=new d;a.name=`canopy`,e.add(a);for(let o=0;o<11;o++){let s=o*2.4,c=o===0?0:.14+o%3*.043,l=Math.cos(s)*t*c,u=Math.sin(s)*n*c,d=r*(.67+o%4*.065);o%3==0&&Bn(e,[new A(0,r*.31,0),new A(l*.65,d*.82,u*.65),new A(l,d,u)],.085,Y,8),Q(a,t*(.44+o%3*.04),n*.52,r*.31,X(i,.83+o%5*.095),l,d,u,2)}for(let e=0;e<24;e++){let o=e*2.4,s=.29+.07*Math.sin(e*1.5),c=r*(.65+.25*(e*13%23)/23);Q(a,t*.112,n*.11,r*.092,X(i,.74+e%6*.12),Math.cos(o)*t*s,c,Math.sin(o)*n*s,1)}}function Kn(e,t,n,r,i){let a=new p;a.moveTo(-t/2,r*.59),a.quadraticCurveTo(-t*.28,r*.71,0,r),a.quadraticCurveTo(t*.27,r*.72,t/2,r*.59),a.lineTo(t/2,r*.54),a.lineTo(-t/2,r*.54),a.closePath(),Hn(e,a,n,i,0,0,0),Z(e,.14,n*1.02,.14,X(i,1.11),0,r+.04,0)}function qn(e,t,n,r,i,a){let o=n*.42,s=t*.4,c=a.startsWith(`market`)?X(i,1.22):a===`boathouse`?11850967:16045479;Z(e,t*.86,n*.86,r*.61,c,0,r*.32,0,.37),Z(e,t*.9,n*.91,.25,Rn,0,.125,0,.12),Kn(e,t,n,r,i);for(let t of[-s,s])for(let n of[-o,o])Z(e,.2,.2,r*.58,Y,t,r*.34,n,.04);let l=Math.min(1.7,r*.41);Hn(e,Un(1.22,l+.15),.15,J,0,.14,o+.098),Hn(e,Un(1.02,l),.18,a===`cottage-teal`?4427392:11037506,0,.15,o+.18);for(let t=-1;t<=1;t++)Z(e,.028,.026,l*.73,X(Y,1.13),t*.22,l*.45,o+.29,.005);Q(e,.105,.1,.105,15842658,.32,.83,o+.3),Z(e,1.48,.55,.13,J,0,.09,o+.35,.06),$(e,.34,.34,.1,J,0,r*.73,o+.16).rotation.x=Math.PI/2,$(e,.26,.26,.12,Ln,0,r*.73,o+.22).rotation.x=Math.PI/2;for(let n of[-1,1]){let a=n*t*.26;for(let t of[-o-.16,o+.16])Hn(e,Un(.85,1.05),.16,J,a,r*.27,t),Hn(e,Un(.66,.86),.18,Ln,a,r*.28,t+Math.sign(t)*.06),Z(e,.065,.035,.78,J,a,r*.28+.38,t+Math.sign(t)*.18,.007),Z(e,.63,.035,.055,J,a,r*.28+.34,t+Math.sign(t)*.18,.007),Z(e,1.01,.38,.125,i,a,r*.26,t,.035);Z(e,.11,1.18,1.12,J,t*.435*n,r*.29,-.34,.03),Z(e,.12,.91,.9,Ln,t*.44*n,r*.29,-.34,.035),Z(e,.04,.058,.95,J,n*t*.45,r*.29,-.34,.008)}if(Z(e,t*.65,.16,.23,Y,0,r*.52,-o-.13,.035),Z(e,.82,.8,r*.37,Rn,t*.22,r*.75,-n*.27,.09),Z(e,1.02,.98,.2,J,t*.22,r*.93,-n*.27,.055),a===`boathouse`)for(let n=0;n<9;n++)Z(e,.32,1.31,.085,n%2==0?6269145:J,t*.18+(n-4)*.3,r*.4,o+.73).rotation.x=-.18}function Jn(e,t,n,r,i){let a=zn(e,new ce(t,16,10,0,Math.PI*2,0,Math.PI/2),i,0,r,0);a.scale.y=n/t,Vn(e,t,.073,14527320,0,r,0,!0),Q(e,.28,.28,.38,16107624,0,r+n+.1,0)}function Yn(e,t,n,r,i){let a=new p;a.moveTo(-n/2,r*.54),a.quadraticCurveTo(0,r*1.44,n/2,r*.54),a.lineTo(n/2,0),a.lineTo(n*.35,0),a.bezierCurveTo(n*.22,r*1.09,-n*.22,r*1.09,-n*.35,0),a.lineTo(-n/2,0),a.closePath();let o=Hn(e,a,t,i,0,0,0);o.rotation.y=-Math.PI/2;for(let a=0;a<Math.ceil(n/.63);a++){let o=(a/Math.ceil(n/.63)-.5)*n,s=r-.46*r*(o/(n/2))**2,c=Z(e,t,.57,.085,X(i,.89+a%4*.055),0,s,o);c.rotation.x=Math.atan(.92*r*o/(n/2)**2)}}function Xn(e){let t=V[e],[n,r,a]=t.size,o=t.color,s=new d;switch(s.name=e,t.shape){case`cottage`:qn(s,n,r,a,o,e);break;case`leaf`:Gn(s,n,r,a,o);break;case`pine`:{$(s,.11,.24,a*.84,Y);let e=new d;e.name=`canopy`,s.add(e);for(let t=0;t<4;t++){let r=n*(.5-t*.084),i=a*(.33+t*.14);$(e,0,r,a*.4,X(o,.75+t*.135),0,i,0,13);for(let n=0;n<9;n++){let s=n*Math.PI*2/9+t*.45;Q(e,r*.95,r*.96,a*.146,X(o,.74+n%4*.08),r*.6*Math.cos(s),i-a*.1,r*.6*Math.sin(s))}}break}case`palm`:{Bn(s,[new A(0,0,0),new A(-.12,a*.43,.17),new A(.34,a*.88,.18)],.18,Y);let e=new d;e.name=`canopy`,s.add(e);for(let t=0;t<9;t++){let i=t*2.4,s=Math.sin(i)*n*.45,c=Math.cos(i)*r*.45;for(let t=1;t<=5;t++){let i=t/5;Q(e,n*.17,r*.16,a*.1,X(o,.72+t*.095),.34+s*i,a*(.88+.13*Math.sin(i*Math.PI)-i*.24),.18+c*i)}}break}case`flowers`:for(let e=0;e<7;e++){let t=e*2.4,i=Math.sin(t)*n*.38,c=Math.cos(t)*r*.34;Q(s,n*.36,r*.32,a*.32,X(7906889,1+e%3*.1),i,a*.16,c,1),Wn(s,i,a*(.54+e%4*.13),c,.115,X(o,.83+e%4*.11))}break;case`shrub`:for(let e=0;e<7;e++){let t=e*2.4;Q(s,n*.6,r*.59,a*.77,X(o,.76+e%5*.11),n*.24*Math.sin(t),a*(.36+e%3*.1),r*.24*Math.cos(t),2)}break;case`rock`:for(let e=0;e<4;e++){let t=e*2.4;Q(s,n*(e?.55:.83),r*.81,a*(1-e*.15),X(o,.9+e*.09),n*.25*Math.sin(t),a*(.4-e*.035),r*.18*Math.cos(t)).rotation.set(.24+e*.28,e*.66,.36-e*.15)}break;case`moon`:{let e=n*.47,t=new p;t.moveTo(.39*e,-e*.94),t.bezierCurveTo(-1.32*e,-e*1.13,-1.24*e,e*.83,.5*e,e),t.bezierCurveTo(-.37*e,.62*e,-.58*e,-.36*e,.39*e,-e*.94),t.closePath(),Hn(s,t,r*.52,o,0,a*.56,0),$(s,n*.26,n*.33,a*.16,J);for(let t of[-1,1])Bn(s,[new A(.23*e,a*.12,t*r*.29),new A(-.78*e,a*.37,t*r*.29),new A(-.71*e,a*.7,t*r*.29),new A(.24*e,a*.94,t*r*.29)],.036,16772008);break}case`basin`:$(s,n*.487,n*.487,a*.29,o,0,a*.145,0,64),Vn(s,n*.475,.125,J,0,a*.48,0,!0),$(s,n*.103,n*.127,a*.61,Rn,0,a*.575,0,48),$(s,n*.133,n*.129,a*.18,J,0,a*.91,0,48);break;case`steps`:for(let e=0;e<5;e++)Z(s,n,r/5+.012,a*(e+1)/5,X(o,.89+e*.049),0,a*(e+1)/10,r*(.4-e*.2),.035);break;case`rail`:for(let e of[-1,1])Z(s,.17,r,a*.96,J,e*n*.45,a*.48,0,.035),Q(s,.23,.23,.22,J,e*n*.45,a*.94,0);for(let e=1;e<6;e++)$(s,.045,.062,a*.67,o,n*(e/6-.5),a*.49,0,8);for(let e of[.19,.76])Z(s,n,r*.82,a*.15,o,0,a*e,0,.039);break;case`bench`:for(let e of[-1,1])Z(s,.09,r*.65,a*.1,In,e*n*.36,a*.12,0),Z(s,.085,.09,a*.84,In,e*n*.36,a*.45,-r*.29),Bn(s,[new A(e*n*.42,a*.51,r*.4),new A(e*n*.42,a*.65,r*.19),new A(e*n*.42,a*.67,-r*.29)],.043,In,10);for(let e=0;e<4;e++)Z(s,n,r*.17,.052,o,0,a*.47,r*(e/4-.36));for(let e=0;e<3;e++)Z(s,n,.06,a*.13,o,0,a*(.63+e*.13),-r*.27);break;case`lamp`:$(s,n*.43,n*.5,a*.14,In),$(s,.052,.085,a*.74,In,0,a*.45,0,10),$(s,.14,.105,a*.07,13476452,0,a*.81,0,12),Q(s,n*.91,r*.91,a*.19,o,0,a*.91,0,2).material=new R({color:o,emissive:14259505,emissiveIntensity:.2});break;case`bed`:case`pot`:if(t.shape===`bed`){Z(s,n,r,a*.37,o,0,a*.185,0,.11),Z(s,n*.95,r*.87,.075,6769462,0,a*.37,0,.05);for(let e=0;e<12;e++){let t=(e%6/5-.5)*n*.78,i=(e<6?-.18:.17)*r;Q(s,.31,.35,a*.59,X(8561994,.82+e%5*.084),t,a*(.5+e%3*.03),i,1)}}else $(s,n*.5,n*.32,a*.48,o),Vn(s,n*.44,.047,X(o,1.15),0,a*.48,0,!0);for(let e=0;e<12;e++)Wn(s,n*(e%6/5-.5)*.84,a*(.64+e%4*.11),r*(e<6?.23:-.22),.08+e%3*.019,[16768118,16100546,10001891,16772817][e%4]);break;case`arch`:{let e=Array.from({length:11},(e,t)=>{let r=t*Math.PI/10;return new A(Math.cos(r)*n*.43,a*.6+Math.sin(r)*a*.34,0)});Bn(s,[new A(n*.43,0,0),...e,new A(-n*.43,0,0)],.115,Y);for(let t=0;t<e.length;t++){let n=e[t];Q(s,.35,.39,.42,8432205,n.x,n.y,n.z),Wn(s,n.x,.16,0,.003,o),Q(s,.24,.12,.22,o,n.x,n.y,.125,1),Q(s,.11,.11,.1,9397045,n.x,n.y,.18)}break}case`gazebo`:case`observatory`:{let e=t.shape===`observatory`,i=Math.min(n,r)*.43,c=e?s:new d,l=e?s:new d;e||(c.name=`gazebo-platform`,l.name=`gazebo-columns`,s.add(c,l));let u=a*.022;if(e)$(c,i*1.08,i*1.08,a*.1,J,0,a*.05,0,30);else for(let e=0;e<4;e++)$(c,n*.5-e*.14-.04,n*.5-e*.14,u,J,0,(e+.5)*u,0,48);e&&$(s,i*.91,i*.91,a*.49,15388330,0,a*.29,0,36);for(let t=0;t<8;t++){let n=t*Math.PI/4,r=Math.sin(n)*i*.89,o=Math.cos(n)*i*.89;if($(l,i*.049,i*.073,a*.45,J,r,a*.31,o),$(l,i*.09,i*.09,.15,Rn,r,a*.12,o),e){let e=Hn(s,Un(i*.37,a*.21),.13,Ln,Math.sin(n+.31)*i*.92,a*.22,Math.cos(n+.31)*i*.92);e.rotation.y=n+.31}}$(s,i,i,a*.068,J,0,a*.56,0,38),Jn(s,i*.96,a*.35,a*.6,o),e&&(Hn(s,Un(1.55,2.22),.14,J,0,.44,i*.9),Hn(s,Un(1.21,1.91),.16,Y,0,.46,i*.935));break}case`orrery`:$(s,n*.33,n*.38,a*.15,Rn),$(s,.13,.24,a*.7,o,0,a*.41,0);for(let e=0;e<3;e++){let t=e*2.3,r=n*(.27+e*.1),i=a*(.64+.055*e);Vn(s,r,.035,o,0,i,0,!0).rotation.z=.19*(e-1),Q(s,.5,.5,.5,e===1?9553877:o,Math.cos(t)*r,i+.18,Math.sin(t)*r,2)}Q(s,.77,.77,.77,16767606,0,a*.87,0,2);break;case`bridge`:Yn(s,n,r,a,o);break;case`post`:e===`dock-post`?($(s,n*.47,n*.47,a*.91,o),$(s,n*.5,n*.5,.12,J,0,a*.94)):(Z(s,n,r,a*.75,o),Z(s,n*1.12,r*1.12,.09,J,0,a*.76),Q(s,n*.85,r*.85,a*.28,J,0,a*.89,0,2));break;case`jetty`:for(let e=0;e<9;e++)Z(s,n,r/9-.024,a,X(o,.88+e%5*.065),0,a/2,(e/8-.5)*(r-r/9),.024);break;case`rope`:Bn(s,[new A(-n/2,a,0),new A(0,a*.36,.05),new A(n/2,a,0)],.037,o);break;case`boat`:{Q(s,n,r,a*.22,12620377,0,a*.14,0,2),Q(s,n*.93,r*.96,a*.14,15122574,0,a*.22,0,2),$(s,.045,.065,a*.87,Y,0,a*.54,0);let e=new p;e.moveTo(0,a*.28),e.quadraticCurveTo(n*.28,a*.36,n*.52,a*.35),e.lineTo(0,a*.95),e.closePath(),Hn(s,e,.085,o,0,0,0);for(let e of[-1,1])Bn(s,[new A(0,a*.91,0),new A(e*n*.43,a*.24,r*.27)],.016,J,4);break}case`parasol`:$(s,.042,.065,a*.9,Y),$(s,n*.15,n*.16,.14,Rn);for(let e=0;e<10;e++){let t=new ce(n*.5,5,5,e*Math.PI/5,Math.PI/5,0,Math.PI/3.6);zn(s,t,e%2?o:J,0,a*.74,0).scale.y=.37}Q(s,.12,.12,.23,Y,0,a*.98,0,1);break;case`stall`:case`cart`:case`awning`:{let e=t.shape===`awning`,i=t.shape===`cart`;for(let e of[-1,1])for(let t of[-1,1])$(s,.05,.06,a*.93,Y,n*.46*e,a*.465,r*.43*t,8);for(let e=0;e<9;e++){let t=Z(s,n/9+.023,r,a*.064,e%2==0?o:J,((e+.5)/9-.5)*n,a*.91,0,.025);t.rotation.x=-.13}if(!e){Z(s,n*.91,r*.83,a*.31,Y,0,a*.36),Z(s,n,r,a*.078,o,0,a*.56);for(let e=0;e<9;e++)Q(s,.22,.24,.23,[15116611,15173730,10204238][e%3],n*(e%5/5-.4),a*.64,r*(e<5?.13:-.19))}if(i)for(let e of[-1,1])for(let t of[-r*.29,r*.3])Vn(s,a*.15,.047,Y,e*n*.45,a*.17,t).rotation.y=Math.PI/2,Q(s,.14,.15,.15,J,e*n*.45,a*.17,t);break}case`sign`:for(let e of[-n*.26,n*.26])Z(s,.059,.16,a*.74,Y,e,a*.37,0);Z(s,n,r*.31,a*.54,o,0,a*.69),Z(s,n*.85,r*.14,a*.4,J,0,a*.69,r*.18);for(let e=0;e<3;e++)Z(s,n*(.56-e*.06),.02,.028,Y,0,a*(.78-e*.08),r*.255);break;case`cascade`:for(let e=0;e<3;e++){let t=a*(e+1)*.19,i=r*(1-e)*.29;Z(s,n*(.89-e*.13),r*.43,a*.45,9343880,0,t*.6,i,.27),Z(s,n*.62,r*.34,.08,o,0,t+.62,i,.04);for(let e=0;e<5;e++)Bn(s,[new A((e-2)*n*.103,t+.64,i+r*.13),new A((e-2)*n*.103,t+.53,i+r*.21),new A((e-2)*n*.107,t-a*.04,i+r*.29)],.052,12185584,10)}}let c=new i().setFromObject(s),l=c.getSize(new A),u=c.getCenter(new A),f=new d;f.add(s),s.position.set(-u.x,-c.min.y,-u.z),f.scale.set(n/l.x,a/l.y,r/l.z);let m=new d;return m.name=e,m.add(f),m}function Zn(e,t){let n=[],r=[],i=[],a=[],o=[],s=new A,c=new E,u=new k,d=new k;for(let{geometry:l,material:f}of e){let e=Array.isArray(f)?l.groups:[{start:0,count:1/0,materialIndex:0}];for(let p of e){let e=Array.isArray(f)?f[p.materialIndex]:f,{position:m,normal:h,uv:g,color:_}=l.attributes,v=e.map?$n(e.map):void 0;if(!m||!h)return;let y=n.length/3,b=t(e);for(let t=0;t<m.count;t++)s.fromBufferAttribute(m,t),n.push(s.x,s.y,s.z),s.fromBufferAttribute(h,t),r.push(s.x,s.y,s.z),u.copy(e.color),v&&g&&u.multiply(v(c.fromBufferAttribute(g,t),d)),e.vertexColors&&_&&u.multiply(d.setRGB(_.getX(t),_.getY(t),_.getZ(t))),i.push(u.r,u.g,u.b),a.push(b);let x=l.index,S=x?x.count:m.count;for(let e=p.start;e<Math.min(S,p.start+p.count);e++)o.push(y+(x?x.getX(e):e))}}let f=new _;return f.setAttribute(`position`,new l(n,3)),f.setAttribute(`normal`,new l(r,3)),f.setAttribute(`color`,new l(i,3)),f.setAttribute(`finishAt`,new l(a,1)),f.setIndex(o),f.computeBoundingSphere(),f}var Qn=new WeakMap;function $n(e){let t=Qn.get(e);if(t!==void 0)return t??void 0;let n=document.createElement(`canvas`);n.width=n.height=32;let r=n.getContext(`2d`,{willReadFrequently:!0}),i;try{r.imageSmoothingQuality=`high`,r.drawImage(e.image,0,0,32,32),i=r.getImageData(0,0,32,32).data}catch{}if(!i){Qn.set(e,null);return}let a=i,o=e=>Math.min(31,Math.floor((e-Math.floor(e))*32));e.matrixAutoUpdate&&e.updateMatrix();let s=(t,n)=>{t.applyMatrix3(e.matrix);let r=(o(e.flipY?1-t.y:t.y)*32+o(t.x))*4;return n.setRGB(a[r]/255,a[r+1]/255,a[r+2]/255,O)};return Qn.set(e,s),s}function er(e,t){let n=e.index?.array;if(!n||!n.length)return;let r=[],i=[],a=0,o=0,s=0;for(;a<n.length;){let e=n[a+2]-o;if(n[a]!==o||e<3||e>17||n[a+1]!==o+1)return;let c=6*(e-1),l=0;for(;a<n.length&&n[a]===o+l*e;){if(n[a+c-1]!==o+(l+2)*e-1)return;a+=c,l++}if(!l)return;function u(t,n,r){for(let i=0;i<l;i+=r){let a=o+i*e,s=o+Math.min(l,i+r)*e;for(let r=0;r<e-1;r+=n){let i=Math.min(e-1,r+n);t.push(a+r,a+i,s+r,s+r,a+i,s+i)}}}t?e>4?(u(r,1,1),u(i,2,2)):(s%2==0&&u(r,e-1,1),e===4&&s%3==0&&u(i,e-1,l),s++):(u(r,2,l>=6?2:1),l>=6?u(i,Math.floor((e-1)/3),3):e===6&&u(i,2,l)),o+=e*(l+1)}if(o!==e.attributes.position.count||!r.length||!i.length)return;function c(t){let n=new _;for(let[t,r]of Object.entries(e.attributes))n.setAttribute(t,r);return n.setIndex(t),n.boundingBox=e.boundingBox,n.boundingSphere=e.boundingSphere,n}return[c(r),c(i)]}var tr=new t().makeScale(0,0,0);function nr(e,n,r){let i=e[0],a=Array.from({length:i.count},(e,n)=>{let r=new t;return i.getMatrixAt(n,r),{matrix:r,size:Math.min(1.7,Math.max(.8,r.getMaxScaleOnAxis())),tier:-1,away:0}}),o=a.map((e,t)=>t);return(t,i,s,c)=>{let l=!1,u=c?14:31,d=c?40:76;for(let e of a){let n=e.matrix.elements,r=Math.hypot(n[12]-t,n[14]-i)/e.size;e.away=r;let a=s?2:r<u+(e.tier===0?3:0)?0:r<d+(e.tier===1?5:0)?1:2;a!==e.tier&&(e.tier=a,l=!0)}if(l){for(let t of e)t.count=0;o.sort((e,t)=>a[e].away-a[t].away);for(let t of o){let{matrix:i,tier:o}=a[t],s=e[o],c=n[t];c&&(c.instance=o===0?s.count:-1),s.setMatrixAt(s.count++,c&&o===0&&r(c)?tr:i)}for(let t of e)t.count&&(t.instanceMatrix.needsUpdate=!0,t.computeBoundingSphere())}}}var rr={"cottage-clay-annex":{index:0,base:[-3.4150606833006205,-.27580000224866363,-2.903476250799079],step:[.10841462486668636,.09193333408288788,.09949207724186412]},"cottage-moss":{index:1,base:[-3.570196929730867,-.27894770471673264,-2.948480806852642],step:[.11333149776124117,.09298256823891088,.10170561807197437]},"cottage-teal":{index:2,base:[-3.3407646605842993,-.2624287103351794,-2.9078762029346668],step:[.10605602097093013,.08747623677839313,.10037142352053993]},"cottage-clay":{index:3,base:[-3.7952154561092977,-.3005263177972091,-3.1804543921821997],step:[.12048303035267613,.10017543926573637,.10598481328863847]},boathouse:{index:4,base:[-4.7835790232608195,-.2883894819962351,-3.4676982980025444],step:[.1518596515320895,.09612982733207837,.11638663944445159]},"market-coral":{index:5,base:[-5.649696801838122,-.3504919754831415,-4.052050728546946],step:[.17935545402660705,.11683065849438048,.13350841037014075]},"market-salmon":{index:6,base:[-4.794527028736315,-.3362631546823602,-3.980944068808305],step:[.15220720726147033,.11208771822745339,.12980617138377407]},"harbour-house-a":{index:7,base:[-4.408478209846898,-.518421072708933,-3.9786331277144584],step:[.13995168920148882,.172807024236311,.13954439497830576]},"harbour-house-b":{index:8,base:[-4.429430610255191,-.4984210666857268,-3.9735271303277266],step:[.14055605938560084,.16614035556190893,.13784239584939523]},"harbour-house-c":{index:9,base:[-4.407926760221782,-.4900000220850894,-4.191279461509303],step:[.1404964003646583,.1633333406950298,.13892652277360884]},"harbour-hall":{index:10,base:[-6.753158042305394,-.7957894676610043,-4.9189736968592594],step:[.21438596959699663,.26526315588700144,.15615789513838918]}},ir=`/pet/assets/house-volume-Dp9itxv0.webp`,ar=`/pet/assets/house-pigment-Bxw_5VId.webp`,or=`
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
`,sr=`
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
  float litRoom=nightMix+sunsetMix*.66+rainMix*.18;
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
  // Terrace highlights stay cool in moonlight. Brass catches the last warm rim.
  surface+=nightMix*max(0.,n.y)*vec3(.022,.043,.086)*(1.-shade);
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
`;function cr(e){return e===`SeafrontJoinery`?1:/door|oakvert/i.test(e)?3:/timber|clapboard|oakhoriz|navygable|shutter/i.test(e)?2:/roof|terracotta/i.test(e)?4:/stone/i.test(e)?5:/stucco|cream/i.test(e)?6:/glass$/i.test(e)?7:e===`HarbourAtlas`?8:/brass|bronze/i.test(e)?9:/lanternglow/i.test(e)?10:0}function lr(e){let t={"cottage-clay-annex":[0,3.38],"cottage-teal":[0,3.3],"cottage-moss":[.64,3.6],"cottage-clay":[0,3.88]},n=new he,r={value:0},i=n.load(ir);i.flipY=!1,i.generateMipmaps=!1,i.minFilter=y;let a=n.load(ar,()=>{r.value=1});a.wrapS=a.wrapT=f;function o(n,o){let s=rr[o];if(!s)return;let c;n.traverse(n=>{if(n instanceof P){n.material.name===`HarbourAtlas`&&(n.material=c??=n.material.clone());for(let c of Array.isArray(n.material)?n.material:[n.material]){if(!(c instanceof R)||c.userData.houseLight)continue;c.userData.houseLight=!0;let n=!!c.userData.farHouse,l=n?`far`:cr(c.name).toFixed(1),u=c.onBeforeCompile,d=c.customProgramCacheKey();c.onBeforeCompile=(d,f)=>{u.call(c,d,f),Object.assign(d.uniforms,{attic:{value:new E().fromArray(t[o]??[0,0])},skyVolume:{value:i},pigment:{value:a},washReady:r,boxBase:{value:new A().fromArray(s.base)},boxStep:{value:new A().fromArray(s.step)},sliceIndex:{value:64*s.index},nightMix:e.dark,sunsetMix:e.dusk,rainMix:e.rain}),d.vertexShader=d.vertexShader.replace(`#include <common>`,`#include <common>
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
`)+or).replace(`#include <opaque_fragment>`,sr+`
#include <opaque_fragment>`)},c.customProgramCacheKey=()=>d+`-moonbay-painted-`+l}}})}return{dress:o,dispose(){i.dispose(),a.dispose()}}}var ur=Object.assign({"./models/bench.glb":ot,"./models/boathouse.glb":st,"./models/cliff-rock.glb":ct,"./models/cottage-clay-annex.glb":lt,"./models/cottage-clay.glb":U,"./models/cottage-moss.glb":ut,"./models/cottage-teal.glb":W,"./models/crescent.glb":G,"./models/daisy.glb":Qe,"./models/dock-deck.glb":dt,"./models/dock-post.glb":ft,"./models/dock-rope.glb":pt,"./models/east-bridge.glb":mt,"./models/east-post.glb":ht,"./models/east-rail.glb":gt,"./models/flower-arch.glb":_t,"./models/flower-bed.glb":vt,"./models/flower-pot.glb":yt,"./models/fountain.glb":bt,"./models/gazebo.glb":xt,"./models/gold-tree.glb":$e,"./models/green-tree.glb":et,"./models/harbour-gate.glb":St,"./models/harbour-hall.glb":Ct,"./models/harbour-house-a.glb":wt,"./models/harbour-house-b.glb":Tt,"./models/harbour-house-c.glb":Et,"./models/hydrangea.glb":tt,"./models/lamp.glb":Dt,"./models/lavender.glb":nt,"./models/lighthouse.glb":Ot,"./models/market-canopy.glb":kt,"./models/market-cart.glb":At,"./models/market-coral.glb":jt,"./models/market-salmon.glb":Mt,"./models/market-sign.glb":Nt,"./models/market-stall.glb":Pt,"./models/observatory.glb":Ft,"./models/orrery.glb":It,"./models/palm.glb":Lt,"./models/parasol.glb":Rt,"./models/pine.glb":rt,"./models/pink-tree.glb":it,"./models/plaza-railing.glb":zt,"./models/plaza-steps.glb":Bt,"./models/sailboat.glb":Vt,"./models/ship-wheel.glb":Ht,"./models/shore-rock.glb":Ut,"./models/shrub.glb":at,"./models/summit-rail.glb":K,"./models/summit-steps.glb":Wt,"./models/village-cart.glb":Gt,"./models/village-fence.glb":Kt,"./models/waterfall.glb":qt,"./models/west-bridge.glb":Jt,"./models/west-post.glb":Yt,"./models/west-rail.glb":Xt,"./models/windmill-sails.glb":Zt,"./models/windmill.glb":Qt,"./models/wish-lantern.glb":$t}),dr=new Set(Object.keys(ur).map(e=>e.slice(9,-4))),fr=new Set([`gazebo`,`plaza-steps`,`waterfall`]),pr=new Set([`observatory`]),mr=42,hr=new Map;for(let e of je){let t=hr.get(e.id)??[];t.push(e),hr.set(e.id,t)}var gr=new Set([...hr].filter(([e,t])=>dr.has(e)&&!fr.has(e)&&!pr.has(e)&&t.every(({x:e,z:t})=>Math.hypot(e-ke[0],t-ke[1])>mr)).map(([e])=>e));function _r(e,t,n){let r=1/0;for(let i of hr.get(e)??[])r=Math.min(r,Math.hypot(i.x-t,i.z-n));return r}var vr=new A(0,1,0),yr=new t,br=new Set([`crescent`,`fountain`,`observatory`,`waterfall`,`west-bridge`,`east-bridge`]),xr=new Set(`pine.green-tree.gold-tree.pink-tree.palm.cliff-rock.parasol.market-stall.market-coral.market-salmon.market-canopy.gazebo.flower-arch.orrery.boathouse.sailboat.cottage-moss.cottage-clay.cottage-clay-annex.cottage-teal.harbour-house-a.harbour-house-b.harbour-house-c.harbour-hall.lighthouse.windmill.windmill-sails.harbour-gate.ship-wheel`.split(`.`)),Sr=new Set([`wish-lantern`,`shore-rock`,`lamp`,`bench`,`market-cart`,`village-cart`,`market-sign`,`plaza-railing`,`summit-rail`,`plaza-steps`,`summit-steps`,`village-fence`,`west-rail`,`east-rail`,`west-post`,`east-post`,`dock-deck`,`flower-bed`]),Cr=new Set([`market-salmon`,`market-stall`,`market-canopy`,`market-cart`,`flower-bed`,`plaza-railing`,`summit-rail`,`summit-steps`,`west-rail`,`east-rail`,`west-post`,`east-post`,`dock-post`,`dock-rope`,`sailboat`,`parasol`]),wr=new Set([`daisy`,`lavender`,`hydrangea`,`shrub`,`flower-pot`,`flower-bed`,`plaza-steps`,`summit-steps`,`dock-deck`,`dock-rope`,`west-rail`,`east-rail`,`shore-rock`,`plaza-railing`,`summit-rail`,`dock-post`,`market-sign`,`west-post`,`east-post`,`village-fence`]),Tr=new Set([`bench`,`lamp`,`cliff-rock`,`market-cart`,`village-cart`]),Er=new Set(`daisy.lavender.hydrangea.shrub.flower-pot.flower-bed.bench.village-fence.plaza-railing.summit-rail.plaza-steps.summit-steps.shore-rock.cliff-rock.dock-post.dock-rope.dock-deck.east-post.west-post.east-rail.west-rail.pine.green-tree.gold-tree.pink-tree.palm.market-stall.market-canopy.lamp.parasol.sailboat.village-cart`.split(`.`)),Dr=new Set(`daisy.lavender.hydrangea.shrub.flower-pot.flower-bed.bench.village-fence.plaza-railing.summit-rail.summit-steps.dock-post.dock-rope.dock-deck.east-post.west-post.east-rail.west-rail.pine.green-tree.gold-tree.pink-tree.palm.lamp.parasol.market-stall.market-salmon.market-canopy.market-cart.sailboat.cottage-moss.cottage-clay.cottage-clay-annex.cottage-teal.harbour-house-a.harbour-house-b.harbour-house-c.wish-lantern`.split(`.`)),Or=new Set([`crescent`,`fountain`,`observatory`,`waterfall`]),kr=[`normalMap`,`roughnessMap`,`metalnessMap`,`aoMap`,`bumpMap`,`displacementMap`],Ar;function jr(e,t){e.userData.sharedAtlas&&(t=t<=256?1024:2048);let n=e.image,r=n?.width??0,i=n?.height??0;if(r<=t&&i<=t)return;let a=t/Math.max(r,i),o=Math.max(64,Math.round(r*a)),s=Math.max(64,Math.round(i*a)),c=document.createElement(`canvas`);c.width=o,c.height=s;let l=c.getContext(`2d`);l&&(l.drawImage(n,0,0,o,s),e.image=c,e.needsUpdate=!0)}function Mr(){Ar&&=(Ar.width=0,Ar.height=0,void 0)}function Nr(e,t,n=!1){let r=new Set;e.traverse(e=>{if(e instanceof P){for(let i of Array.isArray(e.material)?e.material:[e.material])if(i){if(n){let e=i;for(let t of kr){let n=e[t];n&&(t===`metalnessMap`&&typeof e.metalness==`number`&&e.metalness>.35&&(e.metalness=.15),t===`roughnessMap`&&typeof e.roughness==`number`&&e.roughness<.45&&(e.roughness=.85),n.dispose(),e[t]=null,i.needsUpdate=!0)}}for(let e of Object.values(i))!(e instanceof te)||r.has(e)||(r.add(e),jr(e,t))}}})}function Pr(e,t){for(let n of Object.values(e))n&&jr(n,t)}function Fr(e,t,n=!1){let i=new d,a=new R({color:15913390,roughness:.86}),o=new F(new L(1.02,.49,.55),a,154),s=new ve,c=0;for(let e of[22.6,24.65])for(let t=0;t<80;t++){let n=t/80*Math.PI*2;if(Math.abs(n-Math.PI*.5)<.153)continue;let r=121+Math.cos(n)*e,i=88+Math.sin(n)*e;if(s.position.set(r,B(r,i).y-.204,i),s.rotation.y=-n-Math.PI/2,s.scale.set(e*Math.PI*2/80/.99,1,1),s.updateMatrix(),c>=o.count)break;o.setMatrixAt(c++,s.matrix)}o.count=c,o.receiveShadow=!0,o.castShadow=!1,i.add(o);let u=new R({color:16770233,roughness:.85}),f=new R({color:6652996,roughness:.98,side:2}),p=new R({color:14989714,side:2,roughness:.91}),m=[],h=[],g=[];for(let i of[-1,1]){let a=[],o=[],s=[[],[]];for(let r=0;r<=28;r++){let c=i*(.31+r*.038);for(let[e,t]of[23.7,25.6].entries()){let n=121+Math.sin(c)*t,r=88+Math.cos(c)*t,i=B(n,r).y+.44;a.push(n,i-.04,r),s[e].push(new A(n,i,r))}if(r<28&&o.push(r*2,r*2+2,r*2+1,r*2+1,r*2+2,r*2+3),r>0){let a=c-i*.019,o=24.65,l=121+Math.sin(a)*o,u=88+Math.cos(a)*o,d=[...s[0].slice(-2),...s[1].slice(-2)],f=Math.min(...d.map(e=>e.y))-.61,p=Math.max(...d.map(e=>e.y))+.14+1.15;e.push({x:l,y:(p+f)*.5,z:u,w:1.0197,h:p-f,d:2.18,yaw:a,noCamera:!0});for(let[e,i]of[24.12,25.07].entries()){if(n&&(r+e)%3!=0)continue;let o=a+Math.sin(r*2.4+e)*.01,c=121+Math.sin(o)*i,l=88+Math.cos(o)*i;if(je.some(e=>V[e.id].collision===`trunk`&&Math.hypot(e.x-c,e.z-l)<1.25))continue;let u=(s[0][r-1].y+s[0][r].y)*.5,d=(s[1][r-1].y+s[1][r].y)*.5,f=M.lerp(u,d,(i-23.7)/1.9)-.035;t.push({id:(r+e)%4==0?`daisy`:(r+e)%3==0?`lavender`:`hydrangea`,x:c,y:f,z:l,yaw:r*2.4,scale:.88+(r+e)%5*.092})}}}let c=new _;c.setAttribute(`position`,new l(a,3)),c.setIndex(o),c.computeVertexNormals(),m.push(Kr(c)),c.dispose();for(let e of s){let t=new b(new r(e),44,.15,8);h.push(Kr(t)),t.dispose();let n=e.flatMap(e=>[e.x,e.y-.08,e.z,e.x,e.y-.52,e.z]),i=new _;i.setAttribute(`position`,new l(n,3)),i.setIndex(o),i.computeVertexNormals(),g.push(Kr(i)),i.dispose()}for(let e of[0,28]){let t=s.map(t=>t[e]),n=new _;n.setAttribute(`position`,new l(t.flatMap(e=>[e.x,e.y,e.z,e.x,e.y-.52,e.z]),3)),n.setIndex([0,1,2,2,1,3]),n.computeVertexNormals(),g.push(Kr(n)),n.dispose();let r=new b(new ae(t[0],t[1]),2,.15,8);h.push(Kr(r)),r.dispose()}}let v=(e,t,n,r)=>{let a=z(e,!1);if(e.forEach(e=>e.dispose()),!a)return;let o=new P(a,t);o.name=n,o.castShadow=r,o.receiveShadow=!0,i.add(o)};return a.name=`Kerb limestone`,u.name=`Planter lip limestone`,p.name=`Planter wall stone`,v(m,f,`plaza-bed-soil`,!1),v(h,u,`plaza-bed-lip`,!n),v(g,p,`plaza-bed-wall`,!1),i}function Ir(e,n){let r=[],i=[],a=new t,o=new A;e.traverse(e=>{if(!(e instanceof P))return;a.multiplyMatrices(n,e.matrixWorld);let t=e.geometry.getAttribute(`position`),s=e.geometry.index,c=r.length/3;for(let e=0;e<t.count;e++)o.fromBufferAttribute(t,e).applyMatrix4(a),r.push(o.x,o.y,o.z);for(let e=0;e<(s?.count??t.count);e++)i.push(c+(s?s.getX(e):e))});let s=new _;return s.setAttribute(`position`,new l(r,3)),s.setIndex(i),s}function Lr(e,t,n){let r=e.getAttribute(`position`),i=new Map;for(let e=0;e<r.count;e++){let a=r.getY(e),o=Math.round(a*1e4),s=Math.hypot(r.getX(e)-t,r.getZ(e)-n);i.set(o,{y:a,radius:Math.max(s,i.get(o)?.radius??0)})}return Rr([...i.values()].sort((e,t)=>e.y-t.y),t,n)}function Rr(e,t,n){let r=e[0],i=e[e.length-1],a=[],o=[];for(let e=0;e<64;e++){let s=e/64*Math.PI*2,c=Math.cos(s),l=Math.sin(s);a.push(t+c*(r.radius+.055),r.y-.03,n+l*(r.radius+.055),t+c*i.radius,i.y,n+l*i.radius);let u=(e+1)%64*2,d=e*2;o.push(d,d+1,u,u,d+1,u+1,128,u+1,d+1)}a.push(t,i.y,n);let s=new _;return s.setAttribute(`position`,new l(a,3)),s.setIndex(o),{ramp:s,steps:e.slice(1).reverse(),x:t,z:n}}function zr(){let e=new d,t=new R({color:9598279,metalness:.22,roughness:.55}),n=new R({color:16107633,metalness:.12,roughness:.52}),r=[4893905,6664924,15643991].map(e=>new R({color:e,side:2,roughness:.84})),i=new Map,a=(e,t,n,r=0,a=0,o=0,s=0)=>{let c=Kr(t);t.dispose(),s&&c.rotateZ(s),(r||a||o)&&c.translate(r,a,o),c.applyMatrix4(n);let l=i.get(e)??[];l.push(c),i.set(e,l)},s=new ve;for(let[e,i,c]of[[106.7,73.4,.24],[135.2,74,-.24],[213.4,110.2,.12]]){let l=e>200,u=l?5.8:4.75;s.position.set(e,l?1.59:B(e,i).y,i),s.rotation.set(0,c,0),s.updateMatrix(),a(t,new de(.054,.086,u,10),s.matrix,0,u*.5,0),a(t,new de(.19,.24,.2,10),s.matrix,0,.1,0),a(n,new ce(.122,10,7),s.matrix,0,u+.035,0);let d=l?[{color:2,base:u-.26},{color:1,base:u-1.27}]:[{color:0,base:u-.35}];for(let{color:e,base:t}of d){let i=l?2.05:1.46,c=l?.72:1.92,u=new o(i,c,16,6),d=u.getAttribute(`position`);for(let e=0;e<d.count;e++){let t=d.getX(e),n=d.getY(e),r=t/i+.5,a=n/c+.5;d.setXYZ(e,t+i*.5+.11,n+(l?.3*r*Math.sin(r*6.3):.35*(1-a)*Math.abs(2*r-1)),.2*r*Math.sin(r*7.8-a*1.55))}u.computeVertexNormals(),a(r[e],u,s.matrix,0,t-c*.5,0),!l&&(a(n,new de(.034,.034,i+.2,8).rotateZ(Math.PI/2),s.matrix,i*.5+.11,t+.04,0),a(n,new w(.24,.027,6,20,Math.PI*1.4),s.matrix,.78,t-.78,.127,Math.PI*.38))}}for(let[t,n]of i){let r=z(n,!1);if(n.forEach(e=>e.dispose()),!r)continue;let i=new P(r,t);i.name=`island-banners`,i.castShadow=!0,e.add(i)}return e}function Br(){let e=new d,t=new p,n=.61;t.moveTo(.13,0);for(let e=0;e<=30;e++){let r=.37+e*(Math.PI*2-.74)/30;t.lineTo(Math.cos(r)*n,Math.sin(r)*n)}t.closePath();let r=new le(t).rotateX(-Math.PI/2),i=new ce(.2,9,5),a=new R({color:16777215,roughness:.89,side:2}),o=new R({color:16777215,roughness:.75}),s=new ce(.09,10,6),c=new R({color:16436329,roughness:.9}),l=[8433223,7183170,9616724,7640898].map(e=>new k(e)),u=[15703473,15042736,16366020].map(e=>new k(e)),f=[],m=[],h=[],g=[],_=[],v=new ve;for(let[e,t]of[[59,124],[56,128],[67,130],[62,135],[53,136]])for(let n=0;n<6;n++){let r=n*2.399,i=.56+n*.47,a=e+Math.sin(r)*i,o=t+Math.cos(r)*i;if(!(Se(a,o)>-.4)&&(v.position.set(a,.046+n*.002,o),v.rotation.set(0,r,0),v.scale.setScalar(.57+n%4*.21),v.updateMatrix(),f.push(v.matrix.clone()),m.push(l[n%4]),n%3==0)){v.position.set(a,.19,o),v.rotation.set(0,0,0),v.scale.setScalar(1),v.updateMatrix(),h.push(v.matrix.clone());for(let e=0;e<7;e++){let t=e*Math.PI*2/7;v.position.set(a+Math.sin(t)*.12,.135,o+Math.cos(t)*.12),v.scale.set(.37,.28,.8),v.rotation.set(.33,t,0,`YXZ`),v.updateMatrix(),g.push(v.matrix.clone()),_.push(u[e%3])}}}if(f.length){let t=new F(r,a,f.length);f.forEach((e,n)=>{t.setMatrixAt(n,e),t.setColorAt(n,m[n])}),t.computeBoundingSphere(),e.add(t)}if(h.length){let t=new F(s,c,h.length);h.forEach((e,n)=>t.setMatrixAt(n,e)),t.computeBoundingSphere(),e.add(t)}if(g.length){let t=new F(i,o,g.length);g.forEach((e,n)=>{t.setMatrixAt(n,e),t.setColorAt(n,_[n])}),t.computeBoundingSphere(),e.add(t)}return e}function Vr(){let e=new de(.35,.41,.065,8),t=new F(e,new R({name:`Stepping stone`,color:15258802,roughness:.93}),Ye.length*6),n=new ve,r=0;for(let e of Ye){let i=V[e.id].size[1]*e.scale*e.stretch[2];for(let a=0;a<6;a++){let[o,s]=Fe(e,Math.sin(a*.65)*.14,i*.54+.74+a*.78),c=Te(o,s,!1);if(Se(o,s)<1.4||c.distance<c.trail.width*.48+.32)break;n.position.set(o,B(o,s).y+.014,s),n.rotation.y=e.yaw+a*.28,n.scale.set(1.06-a%2*.1,1,.84+a%3*.06),n.updateMatrix(),t.setMatrixAt(r++,n.matrix)}}return t.count=r,t.receiveShadow=!0,t.castShadow=!1,t}function Hr(e){e.background=new k(12773375),e.fog=new C(10671357,.0077);let t=new ue(11917823,16243148,1.74);t.layers.enable(2),e.add(t);let n=new _e(16772041,2.75);return n.layers.enable(2),n.castShadow=!0,Object.assign(n.shadow.camera,{left:-68,right:68,top:68,bottom:-68,near:1,far:152}),n.shadow.mapSize.set(2048,2048),n.shadow.bias=-18e-5,n.shadow.normalBias=.04,e.add(n,n.target),n}var Ur=new Set([`pink-tree`,`green-tree`,`gold-tree`,`pine`,`palm`]);function Wr(e){e.traverse(e=>{if(e instanceof P)for(let t of Array.isArray(e.material)?e.material:[e.material]){if(!(t instanceof R)||t.userData.windowLight)continue;let e=/opal globe|lanternglow/i.test(t.name),n=/satin cast gold|polished gilded lip/i.test(t.name);if(!e&&!n&&!/glass$/i.test(t.name))continue;t.userData.windowLight=!0;let r=t.onBeforeCompile,i=t.customProgramCacheKey();t.onBeforeCompile=(i,a)=>{r.call(t,i,a),i.uniforms.evening=H.dusk,i.uniforms.nightDepth=H.dark,i.fragmentShader=i.fragmentShader.replace(`#include <common>`,`#include <common>
uniform float evening,nightDepth;`).replace(`#include <opaque_fragment>`,`outgoingLight+=vec3(1.,.51,.14)*(nightDepth+evening*.45)*${e?`2.1`:n?`.35`:`.70`};
            #include <opaque_fragment>`)},t.customProgramCacheKey=()=>i+`|window-`+(e?`lamp`:n?`moon`:`glass`)}})}function Gr(e,t){if(!(e instanceof R)||e.userData.foliageEnhanced)return;e.userData.foliageEnhanced=!0,e.side=2,(e.transparent||e.alphaTest>0)&&(e.transparent=!1,e.depthWrite=!0,e.alphaTest=Math.max(e.alphaTest,.42));let n=e.onBeforeCompile;e.onBeforeCompile=(r,i)=>{n.call(e,r,i),r.uniforms.treeWind=t,r.uniforms.nightDepth=H.dark,r.vertexShader=r.vertexShader.replace(`#include <common>`,`#include <common>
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
        float rustle=sin(fwPos.x*1.74+fwPos.z*1.25+treeWind*1.6);
        transformed.x+=.034*rustle+.024*sin(treeWind*.92+fwPos.y);
        transformed.y+=.018*rustle;
        #ifdef COAST_LITE
        {
          // Leaves are small: light worked out at their corners is all a weak card needs.
          vec3 sun=normalize(vec3(-.63,.73,.295)), away=normalize(vFoliageWorld-cameraPosition);
          float leafPatch=sin(vFoliageWorld.x*2.6+vFoliageWorld.z)*sin(vFoliageWorld.y*3.7-vFoliageWorld.z*.65);
          leafTone.x=smoothstep(.36,.66,(dot(vFoliageN,sun)*.5+.5)*.28+(vFoliageN.y*.5+.5)*.21+.50*crownHeight+.108*leafPatch);
          leafTone.y=.10+.13*leafTone.x+.34*pow(clamp(dot(away,sun),0.,1.),2.6);
          leafTone.z=leafTone.x*.55+crownHeight*.45;
        }
        #endif`),r.fragmentShader=r.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 vFoliageWorld;
varying vec3 vFoliageN; varying float crownHeight; uniform float nightDepth;
#ifdef COAST_LITE
varying vec3 leafTone;
#endif`).replace(`#include <opaque_fragment>`,`
        #ifdef COAST_LITE
        vec3 sssCol=diffuseColor.rgb*vec3(1.10,1.04,.96);
        vec3 pigment=mix(sssCol,vec3(.10,.27,.22),.13*(1.-leafTone.x))*mix(vec3(1.),vec3(.09,.16,.29),nightDepth);
        outgoingLight=mix(outgoingLight,pigment*mix(vec3(.40,.60,.86),vec3(1.19,1.08,.83),leafTone.x),.47);
        outgoingLight+=(1.-nightDepth*.95)*sssCol*leafTone.y*vec3(1.,.97,.74);
        outgoingLight*=mix(vec3(.49,.66,.82),vec3(1.15,1.06,.91),leafTone.z);
        #else
        vec3 sssSun=normalize(vec3(-.63,.73,.295));
        vec3 sssView=normalize(cameraPosition-vFoliageWorld);
        vec3 sssN=normalize(vFoliageN);
        float sssBack=pow(clamp(dot(-sssView,sssSun),0.,1.),2.6);
        float sssWrap=clamp(dot(sssN,sssSun)*.5+.5,0.,1.);
        float sssSky=clamp(sssN.y*.5+.5,0.,1.);
        vec3 sssCol=diffuseColor.rgb*vec3(1.10,1.04,.96);
        // Broad, cool shadow masses with warm sunlit edges.
        float foliagePatch=sin(vFoliageWorld.x*2.6+vFoliageWorld.z)*sin(vFoliageWorld.y*3.7-vFoliageWorld.z*.65);
        float bank=smoothstep(.36,.66,sssWrap*.28+sssSky*.21+.50*crownHeight+.108*foliagePatch);
        vec3 pigment=mix(sssCol,vec3(.10,.27,.22),.13*(1.-bank))*mix(vec3(1.),vec3(.09,.16,.29),nightDepth);
        outgoingLight=mix(outgoingLight,pigment*mix(vec3(.40,.60,.86),vec3(1.19,1.08,.83),bank),.47);
        outgoingLight+=(1.-nightDepth*.95)*sssCol*(.10+.13*bank+.34*sssBack)*vec3(1.,.97,.74);
        outgoingLight*=mix(vec3(.49,.66,.82),vec3(1.15,1.06,.91),bank*.55+crownHeight*.45);
        #endif
        #include <opaque_fragment>`)},e.customProgramCacheKey=()=>`moonbay-foliage-sss-v1`,e.needsUpdate=!0}function Kr(e,t=!1){let n=e.index?e.toNonIndexed():e.clone();for(let e of Object.keys(n.attributes))e!==`position`&&e!==`normal`&&e!==`uv`&&!(t&&e===`color`)&&n.deleteAttribute(e);return n.getAttribute(`normal`)||n.computeVertexNormals(),n}function qr(e,t){let n=e.clone();return n.transparent=!0,n.opacity=t,n.depthWrite=!1,n.forceSinglePass=!0,n.alphaTest=e.alphaTest*t,n}function Jr(e,t,n){let r=[],i=new Map,a=t!==void 0&&Ur.has(t),o=e=>{let t=i.get(e);return t||(t=qr(e,.24),i.set(e,t)),t};e.updateMatrixWorld(!0);let s=new Map,c=[];e.traverse(t=>{if(!(t instanceof P))return;let r=!1;for(let n=t;n&&n!==e;n=n.parent)if(n.name===`canopy`){r=!0;break}if(r&&a)for(let e of Array.isArray(t.material)?t.material:[t.material])Gr(e,n);let i=t.geometry.clone().applyMatrix4(t.matrixWorld);if(Array.isArray(t.material)){i.computeBoundingBox();let e=i.boundingBox;c.push({geometry:i,material:t.material,canopy:r,fadeMaterial:r?t.material.map(o):void 0,localCenter:e.getCenter(new A),radius:Math.max(1.4,e.getSize(new A).length()*.28)});return}let l=s.get(t.material);if(l&&l.canopy===r)l.geos.push(i);else if(!l)s.set(t.material,{canopy:r,geos:[i]});else{i.computeBoundingBox();let e=i.boundingBox;c.push({geometry:i,material:t.material,canopy:r,fadeMaterial:r?o(t.material):void 0,localCenter:e.getCenter(new A),radius:Math.max(1.4,e.getSize(new A).length()*.28)})}});for(let[e,{canopy:t,geos:n}]of s){let i;if(n.length===1)i=n[0];else{let a=n.map(e=>Kr(e,!0)),s=z(a,!1);if(a.forEach(e=>e.dispose()),s)n.forEach(e=>e.dispose()),i=s;else{for(let i of n){i.computeBoundingBox();let n=i.boundingBox;r.push({geometry:i,material:e,canopy:t,fadeMaterial:t?o(e):void 0,localCenter:n.getCenter(new A),radius:Math.max(1.4,n.getSize(new A).length()*.28)})}continue}}i.computeBoundingBox();let a=i.boundingBox,s=a.getCenter(new A),c=Math.max(1.4,a.getSize(new A).length()*.28),l=t?o(e):void 0;r.push({geometry:i,material:e,canopy:t,fadeMaterial:l,localCenter:s,radius:c})}return[...r,...c]}function Yr(e,t){let n=[];if(e.updateMatrixWorld(!0),e.traverse(e=>{e instanceof P&&n.push(e)}),!n.length||!n.every(e=>e.name.startsWith(t+`-`)))return;let r=n[0].material;if(!(!(r instanceof R)||n.some(e=>e.material!==r)))return n.map(e=>({name:e.name,geometry:e.geometry.clone().applyMatrix4(e.matrixWorld),material:r}))}function Xr(e){let t=e.y??B(e.x,e.z).y;if(t<=.15)return t;let n=.49*(e.scale??1),r=B(e.x,e.z).y,i=Math.max(...[[n,0],[-n,0],[0,n],[0,-n]].map(([t,n])=>Math.abs(B(e.x+t,e.z+n).y-r)));return t-Math.min(.18,i*.37)}var Zr={"157:40":{x:158.03,z:39.92,bury:.27,width:.75,depth:.79,turn:-.16},"150:58":{x:152,z:57.6,bury:.39,width:.71,depth:.79,turn:.12},"201:51.4":{x:200.2,z:50.7,bury:.7,width:.87,depth:.72,turn:.11}};function Qr(e,t){let n=t.y??B(t.x,t.z).y,r=e===`cliff-rock`?Zr[t.x+`:`+t.z]:void 0,i=r?.x??t.x,a=r?.z??t.z,o=t.yaw+(r?.turn??0),[s,c,l]=t.stretch??[1,1,1],u=[s*(r?.width??1),c,l*(r?.depth??1)],d={x:i,y:n-(r?.bury??0),z:a,yaw:o,stretch:u};if(e===`shore-rock`)return{...d,y:Xr(t)};if(!t.stretch)return d;let f=Math.sin(o),p=Math.cos(o),m=1.07*u[2]*(t.scale??1),h=d.y-B(i+f*m,a+p*m).y;if(h<=.05)return d;let g=Math.min(.82,h*.46);return{...d,x:i-f*g,y:d.y-Math.min(.55,h*.38),z:a-p*g}}var $r={"green-tree":[{from:[121.56,123.74],to:[113.8,126],scale:.86}],"gold-tree":[{from:[108.43,119.16],to:[100.9,131.2],scale:1.05},{from:[137.87,114.6],to:[143.9,109.1],scale:.84},{from:[149.07,91.01],to:[160.1,83.5],scale:1.08}],"pink-tree":[{from:[87.85,114.41],to:[77.85,100.41]},{from:[103,123],to:[101.8,123.6],scale:1.72},{from:[201.37,151.63],to:[187.37,140.63]}],pine:[{from:[136,114],to:[132.5,126]},{from:[97,119],to:[96.2,120.2]},{from:[89,151],to:[88,152]},{from:[146.1,136],to:[140.1,135]},{from:[173.5,119.5],to:[177.5,118.5]},{from:[181,123.8],to:[188,123.8]},{from:[182.7,130],to:[192.5,134]},{from:[147,40],to:[142,35]},{from:[197.11,148.36],to:[201.5,155]},{from:[161.92,128.26],to:[165.8,138.3]},{from:[162.23,133.62],to:[161.2,136.6]},{from:[108,123],to:[108.8,123.3]}],palm:[{from:[196,77],to:[195.8,78.2],scale:1.05},{from:[218,76],to:[204.2,62.2]}],"market-stall":[{from:[96,49],to:[95,52.8]},{from:[91.7,42],to:[91.5,43.4]}],"market-canopy":[{from:[52,45],to:[52,49]}],"market-cart":[{from:[74,55],to:[75.5,52.2]},{from:[86.4,56.6],to:[90.5,56.2]}],bench:[{from:[102.4,86],to:[107.2,85.5]},{from:[104.5,94],to:[107.8,93.2]},{from:[105,99],to:[110.6,98]},{from:[34,93],to:[40,95]},{from:[164.3,152.4],to:[156.2,150.6]}],"flower-bed":[{from:[112.6,109.5],to:[113,107.6]},{from:[129.4,109.5],to:[128.6,104.8]}],lamp:[{from:[53,122],to:[49,121]},{from:[113.65,112],to:[114.28,112.1]},{from:[128.35,112],to:[127.72,112.1]}]};function ei(e,t){let n=Array.from({length:t},()=>[]),r=new Map;for(let i of e){let e=Math.abs(Math.round(19*i.x+13*i.z))%t,a=e,o=-1;for(let r=0;r<t;r++){let s=(e+r)%t,c=1/0;for(let e of n[s])c=Math.min(c,(i.x-e.x)**2+(i.z-e.z)**2);c>o&&(o=c,a=s)}n[a].push(i),r.set(i,a)}return r}function ti(e,t){e.updateMatrixWorld(!0);let n=[];e.traverse(r=>{if(!(r instanceof P))return;let i=r,a=!1;for(;i&&i!==e;){if(i.name===`canopy`){a=!0;break}i=i.parent}if(a!==t)return;let o=r.geometry.index?r.geometry.toNonIndexed():r.geometry.clone();for(let e of Object.keys(o.attributes))e!==`position`&&e!==`normal`&&e!==`uv`&&o.deleteAttribute(e);o.getAttribute(`normal`)||o.computeVertexNormals(),o.getAttribute(`uv`)||o.setAttribute(`uv`,new l(new Float32Array(o.getAttribute(`position`).count*2),2));let s=(Array.isArray(r.material)?r.material[0]:r.material).color??new k(16777215),c=new Float32Array(o.getAttribute(`position`).count*3);for(let e=0;e<c.length;e+=3)c[e]=s.r,c[e+1]=s.g,c[e+2]=s.b;o.setAttribute(`color`,new l(c,3)),o.applyMatrix4(r.matrixWorld),n.push(o)});let r=n.length?z(n):null;return n.forEach(e=>e.dispose()),r}function ni(e){e.updateMatrixWorld(!0);let t=[],n=new x;return e.traverse(e=>{if(!(e instanceof P))return;let r=e.geometry.index?e.geometry.toNonIndexed():e.geometry.clone();r.getAttribute(`normal`)||r.computeVertexNormals(),r.applyMatrix4(e.matrixWorld),n.getNormalMatrix(e.matrixWorld);let i=r.getAttribute(`position`),a=r.getAttribute(`normal`),o=r.getAttribute(`uv`),s=new Float32Array(a.count*3),c=new A;for(let e=0;e<a.count;e++)c.fromBufferAttribute(a,e).applyMatrix3(n).normalize(),s[e*3]=c.x,s[e*3+1]=c.y,s[e*3+2]=c.z;let l=Array.isArray(e.material)?e.material:[e.material],u=r.groups.length&&l.length>1?r.groups:[{start:0,count:i.count,materialIndex:0}];for(let e of u){let n=Math.min(e.count,i.count-e.start);if(n<=0)continue;let r=i.array.slice(e.start*3,(e.start+n)*3),a=s.slice(e.start*3,(e.start+n)*3),c=o?o.array.slice(e.start*2,(e.start+n)*2):null;t.push({position:r,normal:a,uv:c,material:l[e.materialIndex??0]})}r.dispose()}),t}function ri(e,t){if(e.length<3)return[];let n=[];for(let r=0;r<e.length;r++){let i=e[r],a=e[(r+1)%e.length],o=t(i),s=t(a),c=o>=-1e-5,l=s>=-1e-5;if(c&&n.push(i),c!==l){let e=o/(o-s);n.push({u:i.u+(a.u-i.u)*e,ly:i.ly+(a.ly-i.ly)*e,s:i.s+(a.s-i.s)*e,nx:i.nx+(a.nx-i.nx)*e,ny:i.ny+(a.ny-i.ny)*e,nz:i.nz+(a.nz-i.nz)*e,tx:i.tx+(a.tx-i.tx)*e,ty:i.ty+(a.ty-i.ty)*e})}}return n.length>=3?n:[]}function ii(e){return e.find(e=>{let{position:t,normal:n}=e;for(let e=0;e<t.length;e+=9)if((n[e+1]+n[e+4]+n[e+7])/3>.96&&(t[e+1]+t[e+4]+t[e+7])/3>.312)return!0;return!1})??e[0]}function ai(e){let{position:t,normal:n,uv:r}=e;if(!r)return[.25,.25,.75,.75];for(let e=0;e<t.length;e+=9){let i=(n[e+1]+n[e+4]+n[e+7])/3,a=(t[e+1]+t[e+4]+t[e+7])/3;if(i<.96||a<.312)continue;let o=e/3*2,s=[r[o],r[o+2],r[o+4]],c=[r[o+1],r[o+3],r[o+5]],l=Math.min(...s),u=Math.max(...s),d=Math.min(...c),f=Math.max(...c);if(u-l<.02&&f-d<.02)continue;let p=(s[0]+s[1]+s[2])/3,m=(c[0]+c[1]+c[2])/3;return[p+(l-p)*.45,m+(d-m)*.45,p+(u-p)*.45,m+(f-m)*.45]}return[.4,.4,.6,.6]}function oi(e,t,n,r,i,a,o,s){let c=e.b,[u,d]=a,f=Math.hypot(u,d),p=u/f,m=d/f,h=-m,g=p,v=.052,y=.008,b=c.y+.003,x=c.y-.322,S=(t.a===c?t.b:t.a).at,C=Math.hypot(S[0]-c.at[0],S[1]-c.at[1]),w=-(S[1]-c.at[1])/C,T=(S[0]-c.at[0])/C;w*p+T*m<0&&(w=-w,T=-T);let E=(e.a.at[0]-c.at[0])*h+(e.a.at[1]-c.at[1])*g<0,D=E?[n,r]:[w,T],O=E?[w,T]:[n,r],k=(e,t,n)=>{let r=e*p+t*m,a=e*h+t*g;return[(-i-n*a)/r,(i-n*a)/r]},[A,j,M,ee]=ai(o),te=[],ne=[],N=[],P=(e,t,n)=>[c.at[0]+t*p+e*h,n,c.at[1]+t*m+e*g],F=(e,t,n,r,i,a,o)=>{let s=t[0]-e[0],c=t[1]-e[1],l=t[2]-e[2],u=n[0]-e[0],d=n[1]-e[1],f=n[2]-e[2],p=c*f-l*d,m=l*u-s*f,h=s*d-c*u,g=Math.hypot(p,m,h)||1;p/=g,m/=g,h/=g,te.push(...e,...t,...n),ne.push(p,m,h,p,m,h,p,m,h),N.push(r,i,a,i,a,o)},I=[[-.052,0,D,[[-.052,x],[0,x],[0,b],[-.044,b],[-.052,b-y]]],[0,v,O,[[0,x],[v,x],[v,b-y],[.044,b],[0,b]]]],re=.5*(x+b);for(let[e,t,[n,r],i]of I){for(let e=0;e<i.length;e++){let[t,a]=i[e],[o,s]=i[(e+1)%i.length];if(Math.abs(t)<1e-6&&Math.abs(o)<1e-6)continue;let[c,l]=k(n,r,t),[u,d]=k(n,r,o),f=P(t,c,a),p=P(t,l,a),m=P(o,d,s),h=P(o,u,s);F(f,p,m,A,j,M,ee),F(f,m,h,A,j,M,ee)}let a=.5*(e+t),[o,s]=k(n,r,a),c=P(a,o,re),l=P(a,s,re);for(let e=0;e<i.length;e++){let[t,a]=i[e],[o,s]=i[(e+1)%i.length],[u,d]=k(n,r,t),[f,p]=k(n,r,o);F(c,P(o,f,s),P(t,u,a),A,j,M,ee),F(l,P(t,d,a),P(o,p,s),A,j,M,ee)}}let L=new _;L.setAttribute(`position`,new l(te,3)),L.setAttribute(`normal`,new l(ne,3)),L.setAttribute(`uv`,new l(N,2));let ie=s.get(o.material)??[];ie.push(L),s.set(o.material,ie)}function si(e,t,n,r){let i=e.a.at;e.b.at;let{d:a,w:o,tx:s,tz:c,nx:u,nz:d,aEdge:f,bEdge:p}=We(e,.03),m=-u,h=-d,g=-(f[0]*s+f[1]*c),v=-(p[0]*s+p[1]*c),y=Math.min(0,-Math.abs(g)),b=Math.max(a,a+Math.abs(v)),[x,S,C]=V[`dock-deck`].size,w=x/2,T=Math.max(1,Math.round((b-y)/S)),E=(b-y)/T,D=E/S;for(let n of t){let t=[],u=[],d=[],f=n.position,p=n.normal,b=n.uv;for(let n=0;n<T;n++){let r=y+(n+.5)*E;for(let n=0;n<f.length;n+=9){let l=[];for(let e=0;e<3;e++){let t=n/3+e;l.push({u:f[n+e*3]/w,ly:f[n+e*3+1],s:r+f[n+e*3+2]*D,nx:p[n+e*3],ny:p[n+e*3+1],nz:p[n+e*3+2],tx:b?b[t*2]:0,ty:b?b[t*2+1]:0})}let _=ri(l,e=>e.s-e.u*g);_=ri(_,e=>a+e.u*v-e.s);for(let n=1;n+1<_.length;n++)for(let r of[_[0],_[n],_[n+1]]){let n=Math.max(.05,a+r.u*(v-g)),l=Math.min(1,Math.max(0,(r.s-r.u*g)/n)),f=e.a.y+(e.b.y-e.a.y)*l;t.push(i[0]+r.u*o*m+r.s*s,f+(r.ly-C),i[1]+r.u*o*h+r.s*c);let p=Math.hypot(r.nx,r.ny,r.nz)||1;u.push((r.nx*m+r.nz*s)/p,r.ny/p,(r.nx*h+r.nz*c)/p),d.push(r.tx,r.ty)}}}if(!t.length)continue;let x=new _;x.setAttribute(`position`,new l(t,3)),x.setAttribute(`normal`,new l(u,3)),x.setAttribute(`uv`,new l(d,2));let S=r.get(n.material)??[];S.push(x),r.set(n.material,S)}let O=Ce.find(t=>t.deck&&t!==e&&t.surface===`wood`&&(t.a===e.b||t.b===e.b));O&&!n.has(e.b)&&t.length&&(n.add(e.b),oi(e,O,u,d,o,p,ii(t),r))}function ci(){let e=new fe;return e.register(t=>(t.textureLoader=new he(e.manager),{name:`Moonbay3dEmbeddedTextures`})),e}async function li(e,t=(e,t)=>e.loadAsync(t),n=()=>!0){let r=ci(),a=Object.entries(ur).map(([e,t])=>[e.slice(9,-4),t]).filter(([e])=>n(e));e?.addTotal(a.length);let o=new Map,s=(await Promise.allSettled(a.map(async([n,a])=>{if(!Object.hasOwn(V,n))throw Error(`Unknown Moonbay model `+n);let{scene:s}=await t(r,a);await Nn(s),e?.step();let c=new i,l=new i;s.updateMatrixWorld(!0);for(let e of s.children)(e.name.startsWith(`Seafront`)?l:c).expandByObject(e);let u=c.getSize(new A),[d,f,p]=V[n].size;if(!l.isEmpty()&&!c.clone().expandByScalar(1.55).containsBox(l)||Math.abs(u.x/d-1)>.12||Math.abs(u.z/f-1)>.12||Math.abs(u.y/p-1)>.12||Math.abs(c.min.y)>.1||Math.abs(c.min.x+c.max.x)>.14||Math.abs(c.min.z+c.max.z)>.14)throw be(s),Error(`GLB dimensions or origin do not match the handoff: `+n);o.set(n,{model:s,official:!0})}))).find(e=>e.status===`rejected`);if(s)throw o.forEach(({model:e})=>be(e)),s.reason;return o}function ui(e,t=1.6){e.updateMatrixWorld(!0);let n=1/0,r=-1/0,i=1/0,a=-1/0,o=new A;return e.traverse(e=>{if(!(e instanceof P))return;let s=e.geometry.getAttribute(`position`);if(s)for(let c=0;c<s.count;c++)o.fromBufferAttribute(s,c).applyMatrix4(e.matrixWorld),o.y>=-.05&&o.y<=t&&(o.x<n&&(n=o.x),o.x>r&&(r=o.x),o.z<i&&(i=o.z),o.z>a&&(a=o.z))}),!Number.isFinite(n)||r-n<.05||a-i<.05?null:{cx:(n+r)*.5,cz:(i+a)*.5,w:r-n,d:a-i}}function di(e){e.updateMatrixWorld(!0);let t=[],n=[],r=new A,i=1/0,a=-1/0,o=1/0;if(e.traverse(e=>{if(!(e instanceof P))return;let s=e.geometry.getAttribute(`position`);if(s)for(let c=0;c<s.count;c++)r.fromBufferAttribute(s,c).applyMatrix4(e.matrixWorld),r.y>=-.03&&r.y<=.12&&(t.push(r.x),n.push(r.z),r.x<i&&(i=r.x),r.x>a&&(a=r.x),r.z<o&&(o=r.z))}),!t.length||a-i<.5)return null;let s=(i+a)*.5,c=(a-i)*.26,l=1/0,u=-1/0,d=-1/0;for(let e=0;e<t.length;e++)Math.abs(t[e]-s)>c&&(t[e]<l&&(l=t[e]),t[e]>u&&(u=t[e]),n[e]>d&&(d=n[e]));if(!Number.isFinite(d))return null;let f=1/0,p=-1/0,m=-1/0;for(let e=0;e<t.length;e++)n[e]>d+.05&&(t[e]<f&&(f=t[e]),t[e]>p&&(p=t[e]),n[e]>m&&(m=n[e]));let h=Number.isFinite(m)&&p-f>.3?{minX:f,maxX:p,maxZ:m}:void 0;return{minX:l,maxX:u,minZ:o,maxZ:d,steps:h}}function fi(e,t){let n=e.scale??1,[r,,i]=e.stretch??[1,1,1],a=Math.cos(e.yaw),o=Math.sin(e.yaw),s=1/0,c=(t,c)=>{let l=e.x+t*r*n*a+c*i*n*o,u=e.z-t*r*n*o+c*i*n*a,d=B(l,u).y;d<s&&(s=d)};for(let e=0;e<=4;e++){let n=t.minX+(t.maxX-t.minX)*(e/4);for(let e=0;e<=4;e++)c(n,t.minZ+(t.maxZ-t.minZ)*(e/4))}if(t.steps)for(let e of[t.steps.minX,(t.steps.minX+t.steps.maxX)*.5,t.steps.maxX])c(e,t.steps.maxZ);return s}function pi(){let e=new Uint8Array(65536),t=(e,t)=>{let n=Math.sin(e*127.1+t*311.7)*43758.5453;return n-Math.floor(n)};for(let n=0;n<128;n++)for(let r=0;r<128;r++){let i=n>>5,a=(i&1)*32,o=r+a&63,s=n&31,c=r+a>>6&1,l=o<2||o>62||s<2||s>30,u=s===2||o===2?10:s===30||o===62?-10:0,d=(t(c+i*3.1,i*7.3)-.5)*14,f=(t(r,n)-.5)*9,p=l?-34+f*.4:d+u+f,m=(n*128+r)*4;e[m]=Math.max(0,Math.min(255,Math.round(220+p))),e[m+1]=Math.max(0,Math.min(255,Math.round(207+p*.96))),e[m+2]=Math.max(0,Math.min(255,Math.round(184+p*.9))),e[m+3]=255}let n=new N(e,128,128,m);return n.colorSpace=O,n.wrapS=n.wrapT=f,n.magFilter=y,n.minFilter=g,n.generateMipmaps=!0,n.needsUpdate=!0,n}function mi(e,t,n,r,i){let a=[],o=[],s=[],c=[],u=.045,d=-t,f=1.45,p=[1,.995,.985],m=[.72,.7,.67],h=(e,t,l,h)=>{let g=(t-e)*n,_=(h-l)*i,v=(u-d)*r,y=(e,t,n,r,i,l,u)=>{let d=l/f,h=u/.92,g=[[...e,0,0,m],[...t,d,0,m],[...n,d,h,p],[...r,0,h,p]];for(let e of[0,1,2,0,2,3]){let[t,n,r,l,u,d]=g[e];a.push(t,n,r),o.push(...i),s.push(l,u),c.push(...d)}};y([e,d,h],[t,d,h],[t,u,h],[e,u,h],[0,0,1],g,v),y([t,d,l],[e,d,l],[e,u,l],[t,u,l],[0,0,-1],g,v),y([t,d,h],[t,d,l],[t,u,l],[t,u,h],[1,0,0],_,v),y([e,d,l],[e,d,h],[e,u,h],[e,u,l],[-1,0,0],_,v);let b=[[e,u,h,0,0],[t,u,h,g/f,0],[t,u,l,g/f,_/f],[e,u,l,0,_/f]];for(let e of[0,1,2,0,2,3]){let[t,n,r,i,l]=b[e];a.push(t,n,r),o.push(0,1,0),s.push(i,l),c.push(...p)}},g=.012;h(e.minX+g,e.maxX-g,e.minZ+g,e.maxZ-g),e.steps&&h(e.steps.minX+g,e.steps.maxX-g,e.maxZ-.08,e.steps.maxZ-g);let v=new _;return v.setAttribute(`position`,new l(a,3)),v.setAttribute(`normal`,new l(o,3)),v.setAttribute(`uv`,new l(s,2)),v.setAttribute(`color`,new l(c,3)),v}function hi(e,o,c=[],u=new Map,f,p,m){let h=Ke(),g=h!==`desktop`,v=h===`phone`,y=new class extends d{updateMatrixWorld(e=!1){if(e||this.matrixWorldNeedsUpdate){super.updateMatrixWorld(!0);return}for(let e of T)e.visible&&e.updateMatrixWorld()}},x=je.map(e=>gn(e.id,[e])[0]),S=bn(),{textures:C,terrainMaterial:w}=Le(f,m,x,S.clock),T=new Set,O=[];y.matrixAutoUpdate=!1;let j=[],ee=new WeakMap,ne=[],N=[],I=!0;function re(){N.length=0;for(let{root:e,bounds:t,range:n}of ne)if(e instanceof F){if(!e.count){N.push(e);continue}if(!Fn||n.fades)continue;let t=e.instanceMatrix.array,r=n.distance**2,i=!1;for(let n=0;n<e.count*16;n+=16)if((t[n+12]-kt)**2+(t[n+14]-At)**2<=r){i=!0;break}i||N.push(e)}else if(n.fades||Fn){let r=n.fades?n.distance*Pn+4:n.distance;(t.center.x-kt)**2+(t.center.z-At)**2>(r+t.radius)**2&&N.push(e)}I=!1}let L=[];function ae(e){e.visible&&(e.visible=!1,L.push(e))}function oe(e,t){let n=Fn?58:100;function r(t){let{x:r,z:i}=t.position;(r||i)&&(e.x-r)**2+(e.z-i)**2>n*n&&ae(t)}if(t?.visible)for(let e of t.children)r(e);for(let e of j)r(e);I&&re();for(let e of N)ae(e)}function se(){for(let e of L)e.visible=!0;L.length=0}let ce=1/0,le=1/0,ue=!1;function fe(){for(let e of y.children)T.has(e)||e.traverse(e=>{e.matrixAutoUpdate&&(e.updateMatrix(),e.matrixAutoUpdate=!1,e.matrixWorldNeedsUpdate=!0)});y.updateMatrixWorld(!0),ne.length=0;let e=new i;y.traverse(t=>{let n=ee.get(t);if(n===void 0)return;let r=new pe;t instanceof F||e.setFromObject(t).getBoundingSphere(r),ne.push({root:t,bounds:r,range:n})}),I=!0;for(let e of[Mt,Nt,Pt])for(let t of e.values())t.box.setFromObject(t.group);ce=1/0}let me=je.filter(e=>e.id===`shore-rock`&&(e.y??0)<=.13&&Se(e.x,e.z)<1.3).map(e=>[e.x,e.z,1.17*(e.scale??1)*(e.stretch?.[0]??1)]),he=new Float32Array(69649),_e=qe(w,he),ye=Ve(f.water,me,he),xe=Ue(C.rock);for(let e of _e)ee.set(e,{distance:135}),e.renderOrder=5;S.mesh.layers.enable(2);let De=Sn();De.layers.enable(2),S.mesh.add(De);let Oe=Cn(_e,S.clock,g),Ae=En(S.clock);Oe.traverse(e=>e.layers.set(1)),Ae.traverse(e=>e.layers.enable(2));let Me=wn(S.clock,g),Qe=Tn();Qe.layers.set(1);let $e=lr(H),et=Ge(H,x);y.add(Oe,Ae,Me,Qe,et);let tt=Ze,nt=V.fountain.size,rt=on(tt.x,B(tt.x,tt.z).y,tt.z,nt[0]*tt.scale,nt[2]*tt.scale*tt.stretch[1],{reflectLayer:2,onReflect:e=>S.setReflectMode(e)}),it=Dn(),at=Xe,[ot,st,ct]=V.crescent.size.map((e,t)=>e*at.scale*at.stretch[t]),lt=new i(new A(at.x-ot/2,at.y,at.z-st/2),new A(at.x+ot/2,at.y+ct,at.z+st/2)),U=[],ut=[],W=xe.map(e=>e.geometry),G=[],dt=[],ft=Br(),pt=Vr(),mt=Fr(U,ut,v),ht=zr();for(let e of[mt,pt,ht])Re(e,m.maps.grain);g&&(pt.castShadow=!1),ye.layers.set(1),ft.traverse(e=>{e instanceof P&&e.layers.set(1)}),pt.layers.set(1),mt.traverse(e=>{e instanceof P&&e.layers.enable(2)}),ht.traverse(e=>{e instanceof P&&e.layers.enable(2)}),y.add(S.mesh,..._e,...xe,ye,rt.group,mt,ft,ht,pt);let gt=[],_t=new Map,vt=e=>{let t=_t.get(e);return t||(t=qr(e,.22),_t.set(e,t)),t},yt=new E(...v?[80,98]:g?[100,125]:[103,128]),bt=new E(...v?[56,70]:g?[72,90]:[69,86]),xt={value:new A(ke[0],0,ke[1])},St={value:1},Ct=new Map;function wt(e,t){let n=Ct.get(e);n||(n=new Map,Ct.set(e,n));let r=n.get(t);if(r)return r;let i=e.clone(),a=e.onBeforeCompile,o=e.customProgramCacheKey();return i.onBeforeCompile=(e,n)=>{a.call(i,e,n),e.uniforms.fadeFocus=xt,e.uniforms.fadeReach=St,e.uniforms.fadeRange={value:t},e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
uniform vec3 fadeFocus; uniform float fadeReach; uniform vec2 fadeRange;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 fadeOrigin=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
          #else
            vec3 fadeOrigin=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;
          #endif
          transformed*=1.-smoothstep(fadeRange.x*fadeReach,fadeRange.y*fadeReach,distance(fadeOrigin.xz,fadeFocus.xz));
        }`)},i.customProgramCacheKey=()=>o+`|distance-fade`,n.set(t,i),i}function Tt(e,t){e.traverse(e=>{e instanceof P&&(e.material=Array.isArray(e.material)?e.material.map(e=>wt(e,t)):wt(e.material,t))})}let Et=[],Dt=0,Ot=0,kt=ke[0],At=ke[1];function jt(e,t,n){kt=e,At=t,I=!0,Et=Et.filter(e=>e.mesh.parent);for(let r of Et){let{mesh:i,all:a}=r,o=a.length/16,s=n?1/0:r.range.y*Pn+3,c=i.instanceMatrix.array,l=0;for(let r=0;r<o;r++){let i=r*16,o=a[i+12]-e,u=a[i+14]-t,d=o*o+u*u;d>s*s||!n&&d>1225&&o*Dt+u*Ot<.26*Math.sqrt(d)||c.set(a.subarray(i,i+16),l++*16)}(l!==o||r.shown!==o)&&(i.instanceMatrix.clearUpdateRanges(),i.instanceMatrix.addUpdateRange(0,l*16),i.instanceMatrix.needsUpdate=!0);let u=l!==o||r.shown!==o;i.count=r.shown=l,u&&l&&i.computeBoundingSphere()}}let Mt=new Map,Nt=new Map,Pt=new Map,Ft=(e,t)=>{let n=xr.has(t),r=!n&&Sr.has(t),a=n?Mt:r?Nt:Pt,o=n?`s:`:r?`m:`:`d:`,s=n?80:256,c=Math.floor(e.x/s)*s,l=Math.floor(e.z/s)*s,u=o+c+`:`+l;if(!a.has(u)){let e=new d;e.name=`objects-`+u,a.set(u,{group:e,x:c+s*.5,z:l+s*.5,box:new i}),y.add(e)}return a.get(u).group},It=new R({vertexColors:!0,transparent:!0,opacity:.22,depthWrite:!1,roughness:.9}),Lt=new R({vertexColors:!0,roughness:.86}),Rt=new R({vertexColors:!0,roughness:.92});Rt.onBeforeCompile=e=>{e.uniforms.stoneGrain={value:C.rock},e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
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
        diffuseColor.rgb*=.88+.30*mottling+.041*layer;`)};let zt=new R({map:C.wood,color:16243393,roughness:.83,side:2}),Bt=new R({map:C.stone,color:16769462,roughness:.83}),Vt=new R({name:`Foundation stone`,map:pi(),vertexColors:!0,roughness:.9}),Ht=new Map,Ut=o.has(`market-sign`)||p.has(`market-sign`),K=e=>{let t=Ht.get(e.id)??[];t.push(e),Ht.set(e.id,t)};for(let[e,t]of je.entries())t.id===`market-sign`&&!Ut&&c.some(e=>e.id===`wooden-signpost`)||e>=Be&&c.some(({placement:e,size:n})=>Math.hypot(t.x-e.x,t.z-e.z)<Math.max(n.x,n.z)*.5+V[t.id].size[0]*(t.scale??1)*.42)||K(t);for(let e of[-1,1]){for(let[t,[n,r,i]]of[[3.46,117.7,1.28],[3.04,118.15,1.18],[2.65,118.63,.98],[3.9,117.39,1.46],[3.19,117.46,1.1],[4.24,116.98,1.16],[2.29,119.02,.86],[3.64,118.14,1.04],[4.5,117.25,.81],[4.17,117.54,.86],[3.11,118.49,.8],[2.41,118.33,.69],[2.58,119.03,.77],[3.7,117.23,.89]].entries()){let a=[`hydrangea`,`lavender`,`daisy`,`shrub`,`daisy`,`lavender`,`daisy`,`hydrangea`,`daisy`,`hydrangea`,`shrub`,`daisy`,`hydrangea`,`shrub`][t];K({id:a,x:121+n*e,y:4.46-e*.061,z:r+e*.075,scale:i*.91,yaw:t*2.4+e})}for(let t of Ye){let n=V[t.id].size[1]*t.scale*t.stretch[2]*.5;for(let r=0;r<10;r++){let[i,a]=Fe(t,e*(2.95+r*.36),n+1.05+Math.sin(r*2.4)*.36);K({id:[`lavender`,`shrub`,`daisy`,`hydrangea`][r%4],x:i,z:a,scale:.87+.31*Math.cos(r*1.76),yaw:r*2.4})}}}for(let e of x)if(!(![`pine`,`pink-tree`,`green-tree`,`gold-tree`].includes(e.id)||e.z<110||e.z>170||e.x<100||e.x>186))for(let t=0;t<5;t++){let n=t*2.4+e.x,r=.79+.26*Math.sin(t);K({id:t%2?`shrub`:t===2?`hydrangea`:`daisy`,x:e.x+Math.cos(n)*r,z:e.z+Math.sin(n)*r,yaw:n,scale:.83+.17*Math.cos(n)})}ut.forEach(K);function Wt({id:e,placement:t,object:n,size:r}){if(e===`wooden-signpost`&&Ut)return;n.traverse(e=>{e instanceof P&&(e.layers.set(1),g&&r.y<=1.45&&(e.castShadow=!1))}),y.add(n),T.add(n);let{x:i,z:a,yaw:o,collider:s}=t;if(!s)return;let c=t.source.startsWith(`npc_done/`);c&&j.push(n);let l=r.y,u=r.x*(c?.92:.96),d=r.z*(c?.9:.96),f=s===`round`?`round`:void 0,p=e===`stone-platform`,m=p?l:e===`stone-fountain`?Math.max(l,2.8):Math.max(l,1.9),h={x:i,z:a,y:n.position.y+m/2,yaw:o,w:u,h:m,d,shape:f,walkable:p,noCamera:!0,dynamic:c&&t.wander?e:void 0};return U.push(h),h}c.forEach(Wt);let Gt=[{a:`west-north`,b:`west-south`,c:`west-crown`,id:`west-bridge`,rail:`west-rail`,post:`west-post`},{a:`east-north`,b:`east-south`,c:`east-crown`,id:`east-bridge`,rail:`east-rail`,post:`east-post`}];for(let e of Gt){let t=Ee[e.a],n=Ee[e.b],r=Ee[e.c],i=Math.atan2(n.at[0]-t.at[0],n.at[1]-t.at[1]),a=Math.hypot(t.at[0]-n.at[0],t.at[1]-n.at[1]),s=o.has(e.id),c=e.id===`west-bridge`?1.19:1.1;K({id:e.id,x:(t.at[0]+n.at[0])/2,z:(t.at[1]+n.at[1])/2,y:s?-.04:r.y-V[e.id].size[2]-.25,yaw:i,stretch:[1,s?c:1,a/V[e.id].size[1]]})}let Kt=o.has(`dock-deck`)?ni(o.get(`dock-deck`).model):null,qt=new Set,Jt=new Map;for(let e of Ce.filter(e=>e.deck)){let t=e.a.at,n=e.b.at,r=n[0]-t[0],i=n[1]-t[1],a=Math.hypot(r,i),s=Math.atan2(r,i),c=-i/a,l=r/a,u=e.surface===`wood`,d=u?null:e.a.at[0]<90?Gt[0]:Gt[1],f=Ie(e,.025);if(W.push(f),u&&Kt)si(e,Kt,qt,Jt);else{let e=new P(f,u?zt:Bt);if(e.receiveShadow=!0,y.add(e),u){let e=new P(Je(f),zt);e.receiveShadow=!0,y.add(e)}}if(u&&Kt){let{aEdge:r,bEdge:i}=We(e,-.09),a=Ce.some(t=>t.deck&&t.surface===`wood`&&t.b===e.a);for(let o of[-1,1]){let s=t[0]+r[0]*o,c=t[1]+r[1]*o,l=n[0]+i[0]*o,u=n[1]+i[1]*o,d=l-s,f=u-c,p=Math.hypot(d,f),m=Math.atan2(d,f),h=Math.max(1,Math.round(p/2.7)),g=e.b.y-e.a.y,_=Math.hypot(p,g)/h;for(let t=0;t<=h;t++){let n=t/h,r=s+d*n,i=c+f*n,o=e.a.y+g*n;if(a&&t===0||K({id:`dock-post`,x:r,z:i,y:o-.015,yaw:m}),t===h)continue;let l=n+.5/h,u=s+d*l,v=c+f*l,y=e.a.y+g*l;K({id:`dock-rope`,x:u,z:v,y:y+.49,yaw:m-Math.PI/2,roll:Math.atan2(g,p),stretch:[_/V[`dock-rope`].size[0],1,1]}),U.push({x:u,y:y+.92,z:v,w:.22,h:1.84,d:p/h+.12,yaw:m,noCamera:!0})}}continue}let p=Math.ceil(a/(u?2.7:2.45));for(let f of[-1,1]){let m=(e.width/2+.105)*f;for(let f=0;f<=p;f++){let h=f/p,g=t[0]+r*h+c*m,_=t[1]+i*h+l*m,v=Pe(e,h);if(f===0||f===p||u){let t=d?Ee[d.c]:void 0,r=!!d&&o.has(d.post);if(r&&t&&f===p&&e.b===t){let t=(e.a===Ee[d.a]?Ee[d.b]:Ee[d.a]).at,r=t[0]-n[0],i=t[1]-n[1],a=Math.hypot(r,i);K({id:d.post,x:n[0]+(c-i/a)*m*.5,z:n[1]+(l+r/a)*m*.5,y:v-.067,yaw:s*.5+Math.atan2(r,i)*.5})}else r&&t&&f===0&&e.a===t||K({id:d?.post??`dock-post`,x:g,z:_,y:v-(r?.067:.1),yaw:s})}if(f===p)continue;let y=h+.5/p,b=t[0]+r*y+c*m,x=t[1]+i*y+l*m,S=Pe(e,y),C=d?.rail??`dock-rope`;if((C===`west-rail`||C===`east-rail`)&&o.has(C)){let t=e.b.y-e.a.y,n=Math.hypot(a,t)/p;K({id:C,x:b,z:x,y:S-.012,yaw:s-Math.PI/2,roll:Math.atan2(t,a),stretch:[(n-.008)/V[C].size[0],1,1]})}else K({id:C,x:b,z:x,y:S+(u?.41:.015),yaw:s-Math.PI/2});U.push({x:b,y:S+.92,z:x,w:.19,h:1.84,d:a/p+.16,yaw:s,noCamera:!0})}}}for(let[e,t]of Jt){let n=z(t,!1);if(t.forEach(e=>e.dispose()),!n)continue;let r=new P(n,e);r.name=`dock-spans`,r.castShadow=!g,r.receiveShadow=!0,y.add(r)}let Yt=new R({name:`Landing stone`,color:16048840,roughness:.86,map:m.maps.slab[0].clone()}),Xt=new R({color:16045746,roughness:.83}),Zt=new ge([[.153,0],[.153,.1],[.082,.23],[.122,.37],[.083,.5],[.168,.66],[.168,.72]].map(([e,t])=>new E(e,t)),7),Qt=new Set,$t=[],en=new R({color:14136986,side:2,roughness:.93}),tn=[],q=[];for(let{a:e,b:t,rise:n,modules:i,width:a,length:o,pad:s}of we){let c=t.at[0]-e.at[0],u=t.at[1]-e.at[1],d=Math.atan2(c,u),f=o-2*s;for(let t=0;t<i;t++){let r=(s+(t+.5)/i*f)/o;K({id:`summit-steps`,x:e.at[0]+c*r,z:e.at[1]+u*r,y:e.y+n*t/i,yaw:d+Math.PI,stretch:[a/V[`summit-steps`].size[0],n/i/V[`summit-steps`].size[2],f/i/V[`summit-steps`].size[1]]})}let p=(a+.08)*.5,m=-u/o*p,h=c/o*p,g=[],v=[];for(let[r,l]of Ne({a:e,b:t,rise:n,modules:i,width:a,length:o,pad:s}).entries()){let n=(r<2?e.y:t.y)+.012,i=e.at[0]+c*l,a=e.at[1]+u*l;g.push(i+m,n,a+h,i-m,n,a-h),r<3&&v.push(r*2,r*2+2,r*2+1,r*2+1,r*2+2,r*2+3)}let y=new _;y.setAttribute(`position`,new l(g,3)),y.setIndex(v),W.push(y);for(let t of[-1,1]){let i=[],a=[0,1,2,1,3,2];for(let e of[1,2]){let n=g[e*6+(t===1?0:3)],r=g[e*6+1],a=g[e*6+2+(t===1?0:3)];i.push(n,r+.035,a,n,r-.79,a)}let d=new _;d.setAttribute(`position`,new l(i,3)),d.setIndex(a),d.computeVertexNormals(),tn.push(Kr(d)),d.dispose();let p=[],v=f-.44,y=Math.ceil(v/.69);for(let r=0;r<=y;r++){let i=(s+.22+r*v/y)/o,a=e.at[0]+c*i+t*m*1.06,l=e.at[1]+u*i+t*h*1.06,d=e.y+n*(i*o-s)/f;p.push(new A(a,d+.77,l)),$t.push([a,d+.035,l])}let x=new b(new r(p),y*2,.105,8);q.push(Kr(x)),x.dispose()}Qt.add(e),Qt.add(t)}if(tn.length){let e=z(tn,!1);if(tn.forEach(e=>e.dispose()),e){let t=new P(e,en);t.name=`stair-curbs`,t.receiveShadow=!0,y.add(t)}}if(q.length){let e=z(q,!1);if(q.forEach(e=>e.dispose()),e){let t=new P(e,Xt);t.name=`stair-rails`,t.castShadow=!g,t.receiveShadow=!0,y.add(t)}}if($t.length){let e=new F(Zt,Xt,$t.length);e.name=`stair-balusters`;let t=new ve;$t.forEach(([n,r,i],a)=>{t.position.set(n,r,i),t.updateMatrix(),e.setMatrixAt(a,t.matrix)}),e.receiveShadow=!0,e.castShadow=!1,e.computeBoundingSphere(),y.add(e)}let nn=[],rn=new de(He,He+.08,.39,12);for(let e of Qt){let t=Kr(rn);t.translate(e.at[0],e.y-.186,e.at[1]),nn.push(t),W.push(new D(He,12).rotateX(-Math.PI/2).translate(e.at[0],e.y+.012,e.at[1]))}if(rn.dispose(),nn.length){let e=z(nn,!1);if(nn.forEach(e=>e.dispose()),e){let t=new P(e,Yt);t.name=`stair-landings`,t.receiveShadow=!0,t.castShadow=!1,y.add(t)}}let an=new Map,sn=[],cn=[],ln=new Map;function un(e,t){let n=ln.get(e);if(n!==void 0)return n;let r=[];t.updateMatrixWorld(!0),t.traverse(e=>{e instanceof P&&r.push({geometry:e.geometry.clone().applyMatrix4(e.matrixWorld),material:e.material})});let i=r.length>=5?Zn(r,e=>cr(e.name)):void 0;for(let e of r)e.geometry.dispose();if(!i)n=null;else{let t=new R({name:`Far stucco`,vertexColors:!0,roughness:.86});t.userData.farHouse=!0,n=new P(i,t),Re(n,m.maps.grain),$e.dress(n,e)}return ln.set(e,n),n}function dn(e,t,n){t.name=`far-house`,t.visible=!1,t.castShadow=!1,t.receiveShadow=!0,cn.push({near:e,far:t,spots:n,away:!1})}function fn(e,t,n){for(let r of cn){let i=1/0;for(let n of r.spots)i=Math.min(i,Math.hypot(n.x-e,n.z-t));let a=!n&&i>(r.away?54:60);if(a!==r.away||r.far.visible!==a){r.away=a,r.far.visible=a;for(let e of r.near)e.visible=!a}}}let pn=new Map,mn=[];function gn(e,t){let n=$r[e];return n?t.map(e=>{let t=n.find(({from:t})=>Math.abs(e.x-t[0])<.02&&Math.abs(e.z-t[1])<.02);return t?{...e,x:t.to[0],z:t.to[1],scale:t.scale??e.scale}:e}):t}function _n(e,n,r,a){if(e===`windmill-sails`&&!r)return;let o=V[e],c=br.has(e)||xr.has(e)?void 0:Sr.has(e)?yt:bt,u=(t,n)=>{c&&t!==y&&(Tt(n,c),n instanceof F&&(n.instanceMatrix.setUsage(s),Et.push({mesh:n,range:c,all:n.instanceMatrix.array.slice(),shown:n.count}))),e!==`windmill`&&e!==`windmill-sails`&&e!==`lighthouse`&&ee.set(n,c?{distance:c.y,fades:!0}:{distance:br.has(e)?108:84}),t.add(n),a?.push(n)},d=r?.official?gn(e,n):n,f=e===`gazebo`&&r?.preview,p=f?d.map(e=>({...e,y:(e.y??B(e.x,e.z).y)-.34,yaw:e.yaw+.38})):d,m=r?.model??Xn(e);r?.official&&(o.shape===`cottage`?$e.dress(m,e):(Wr(m),ze(m,e,H)));let h=(e===`shore-rock`||e===`cliff-rock`)&&r?.official?Yr(m,e):void 0,b=!h&&r?.official&&Dr.has(e)&&p.length>=2?Jr(m,e,S.clock):void 0,x=!wr.has(e)&&!(g&&Tr.has(e))&&(o.size[2]>.7||e===`village-fence`),C=g&&r?.official&&o.shape===`cottage`&&!/^harbour/.test(e)?un(e,m):null,w=!h&&!b&&r&&(r.official||r.preview||[`cottage`,`observatory`,`gazebo`,`moon`,`basin`,`boat`,`cascade`,`orrery`,`bridge`].includes(o.shape)),E=new ve;if(f)for(let e of p){let t=e.scale??1,[n,r,i]=e.stretch??[1,1,1],a=e.y??B(e.x,e.z).y,o=r*t,s=n*t,c=i*t,l=[[2.93,0],[2.73,.255],[2.52,.442],[2.3,.611]].map(([e,t])=>({radius:e*Math.min(s,c),y:a+t*o}));l[0].y=B(e.x,e.z).y;let u=Rr(l,e.x,e.z);dt.push(u),W.push(u.ramp);for(let t of[22,69,111,155,202,248,292,336]){let n=M.degToRad(t),r=Math.sin(n)*1.93*s,i=Math.cos(n)*1.93*c,l=Math.cos(e.yaw),u=Math.sin(e.yaw),d=2.42*o;U.push({x:e.x+r*l+i*u,z:e.z-r*u+i*l,y:a+.61*o+d/2,w:.47*s,d:.47*c,h:d,yaw:e.yaw,shape:`round`,noCamera:!0})}}else if(e===`gazebo`){let t=m.getObjectByName(`gazebo-platform`)?m:Xn(e);t.updateMatrixWorld(!0);for(let e of p){E.position.set(e.x,e.y??B(e.x,e.z).y,e.z),E.rotation.y=e.yaw,E.scale.set(...e.stretch??[1,1,1]).multiplyScalar(e.scale??1),E.updateMatrix();for(let n of[`gazebo-platform`,`gazebo-columns`]){let r=t.getObjectByName(n);if(!r)continue;let i=Ir(r,E.matrix);if(n===`gazebo-platform`){let t=Lr(i,e.x,e.z);dt.push(t),W.push(t.ramp),i.dispose()}else W.push(i)}}t!==m&&t.traverse(e=>{e instanceof P&&e.geometry.dispose()})}let D=new Map;if(!w){if(Cr.has(e)&&p.length){let t=0,n=0;for(let e of p)t+=e.x,n+=e.z;D.set(Ft({x:t/p.length,z:n/p.length},e),p)}else for(let t of p){let n=Ft(t,e),r=D.get(n)??[];r.push(t),D.set(n,r)}}let j=o.shape===`cottage`?di(m):null,te=Or.has(e)||!v&&e===`market-coral`;if(j)for(let e of p){let t=e.y??B(e.x,e.z).y,n=e.scale??1,[r,i,a]=e.stretch??[1,1,1],o=t-fi(e,j);if(o>.03){let s=mi(j,(o+.85)/(i*n),r*n,i*n,a*n);E.position.set(e.x,t,e.z),E.rotation.set(0,e.yaw,e.roll??0,`YXZ`),E.scale.set(r,i,a).multiplyScalar(n),E.updateMatrix(),s.applyMatrix4(E.matrix),mn.push(s)}}if(w)for(let n of p){let a=m.clone(!0),s=n.y??B(n.x,n.z).y,c=n.scale??1,[l,d,f]=n.stretch??[1,1,1];if(a.position.set(n.x,s,n.z),a.rotation.set(0,n.yaw,n.roll??0,`YXZ`),a.scale.set(l,d,f).multiplyScalar(c),a.traverse(t=>{t instanceof P&&(t.castShadow=x,t.receiveShadow=!0,Er.has(e)&&t.layers.set(1),te&&t.layers.enable(2))}),e===`waterfall`&&r.official){it.dress(a),te&&a.traverse(e=>{e instanceof P&&e.layers.enable(2)});let e=a.getObjectByName(`Cascade_bedrock_and_fractured_banks`);e&&(a.updateMatrixWorld(!0),W.push(Ir(e,new t)))}if(e===`windmill-sails`){let e=o.size[2]/2;for(let t of a.children)t.position.y-=e;a.position.y+=e,O.push(a),T.add(a)}if(u(br.has(e)||e===`windmill-sails`?y:Ft(n,e),a),C){let t=new P(C.geometry,C.material);t.position.copy(a.position),t.quaternion.copy(a.quaternion),t.scale.copy(a.scale),u(br.has(e)?y:Ft(n,e),t),dn([a],t,[n])}e===`crescent`&&lt.setFromObject(a);let p=a.getObjectByName(`canopy`);if(p){let e=[];p.traverse(t=>{t instanceof P&&e.push({mesh:t,solid:t.material,fade:Array.isArray(t.material)?t.material.map(vt):vt(t.material)})}),gt.push({bounds:new i().setFromObject(p),meshes:e})}}else if(b){let t=Er.has(e),n=new Map;if(C)for(let[e,t]of D){let r=new F(C.geometry,C.material,t.length),i=[];n.set(e,{far:r,near:i}),u(e,r),dn(i,r,t)}for(let[r,i]of D)for(let a of b){let s=new F(a.geometry,a.material,i.length),c=G.length,l=n.get(r);l?.near.push(s),s.name=e+(a.canopy?`-canopy`:``),s.castShadow=x,s.receiveShadow=!0,t&&s.layers.set(1);for(let[t,n]of i.entries()){if(E.position.set(n.x,n.y??B(n.x,n.z).y,n.z),E.rotation.set(0,n.yaw,n.roll??0,`YXZ`),E.scale.set(...n.stretch??[1,1,1]).multiplyScalar(n.scale??1),e===`pine`&&(E.rotation.y+=Math.cos(n.x*1.2+n.z*7.1)*2.23,E.scale.x*=1+.24*Math.sin(n.x*2+n.z*1.8),E.scale.y*=1+.15*Math.sin(n.z*3.17)),o.shape===`leaf`&&(E.rotation.y=n.x===31&&n.z===83?.68:n.yaw+Math.sin(n.x*17+n.z*3.7)*1.21,E.scale.y*=1+.116*Math.sin(n.x*3.1+n.z*.78)),E.updateMatrix(),s.setMatrixAt(t,E.matrix),l?.far.setMatrixAt(t,E.matrix),e===`market-salmon`&&n.x===64.8)for(let e of l?[s,l.far]:[s])e.setColorAt(t,new k(16761479));if(a.canopy&&a.fadeMaterial){let e=a.localCenter.clone().applyMatrix4(E.matrix),r=Math.max(...n.stretch??[1,1,1])*(n.scale??1);G.push({near:e,radiusSq:(a.radius*Math.min(1.15,r))**2,chunk:s,instance:t,home:E.matrix.clone(),fadeMaterial:a.fadeMaterial})}}if(s.computeBoundingSphere(),u(r,s),l?.far.computeBoundingSphere(),o.shape===`leaf`||e===`pine`){an.has(a.geometry)||an.set(a.geometry,er(a.geometry,a.canopy));let e=an.get(a.geometry);if(e){let t=nr([s,...e.map((e,t)=>{let n=new F(e,a.material,i.length);return n.name=s.name+`-lod`+(t+1),n.layers.mask=s.layers.mask,n.count=0,n.castShadow=x&&t===0,n.receiveShadow=!0,u(r,n),n})],G.slice(c),e=>xn.has(e));sn.push(t)}}}}else if(h){let t=ei(p,h.length);for(let[n,r]of D)for(let[i,a]of h.entries()){let o=r.filter(e=>t.get(e)===i);if(!o.length)continue;let s=new F(a.geometry,a.material,o.length);s.name=a.name,s.castShadow=x,s.receiveShadow=!0,s.layers.set(1);for(let[t,n]of o.entries()){let{x:r,y:i,z:a,yaw:o,stretch:c}=Qr(e,n);E.position.set(r,i,a),E.quaternion.setFromAxisAngle(vr,o),E.scale.set(...c).multiplyScalar(n.scale??1),E.updateMatrix(),s.setMatrixAt(t,E.matrix)}s.computeBoundingSphere(),u(n,s)}}else for(let t of[!1,!0]){let n=ti(m,t);if(!n)continue;let r=Er.has(e);for(let[i,a]of D){let s=new F(n,e===`shore-rock`||e===`cliff-rock`?Rt:Lt,a.length);s.name=e+(t?`-canopy`:``),s.castShadow=x,s.receiveShadow=!0,r&&s.layers.set(1);for(let[e,n]of a.entries())E.position.set(n.x,n.y??B(n.x,n.z).y,n.z),E.rotation.set(0,n.yaw,n.roll??0,`YXZ`),E.scale.set(...n.stretch??[1,1,1]).multiplyScalar(n.scale??1),E.updateMatrix(),s.setMatrixAt(e,E.matrix),t&&G.push({near:E.position.clone().add(new A(0,o.size[2]*(n.scale??1)*.73,0)),radiusSq:2.35,chunk:s,instance:e,home:E.matrix.clone(),fadeMaterial:It});s.computeBoundingSphere(),u(i,s)}}if(w||m.traverse(e=>{if(e instanceof P&&(e.geometry.dispose(),!b))for(let t of Array.isArray(e.material)?e.material:[e.material])t!==h?.[0].material&&(r||t instanceof R&&t.emissiveIntensity===.2)&&t.dispose()}),e===`plaza-steps`)for(let e of p){let[t,n,r]=e.stretch??[1,1,1],i=e.scale??1,[a,s,c]=o.size,u=a*t*i,d=s*r*i,f=c*n*i,p=e.y??B(e.x,e.z).y,m=u*.5,h=d*.5+.14,g=-d*.5-.06,v=Math.sin(e.yaw),y=Math.cos(e.yaw),b=(t,n,r)=>[e.x+t*y+r*v,n,e.z-t*v+r*y],x=new _;x.setAttribute(`position`,new l([...b(-m,p-.06,h),...b(m,p-.06,h),...b(-m,p+f+.008,g),...b(m,p+f+.008,g)],3)),x.setIndex([0,1,2,1,3,2]),W.push(x)}if(e===`shore-rock`||e===`cliff-rock`)for(let t of p){let n=h?Qr(e,t):void 0,[r,i,a]=n?.stretch??t.stretch??[1,1,1],s=t.scale??1,[c,l,u]=o.size,d=c*r*s*.72,f=l*a*s*.78,p=u*i*s*.82,{x:m,y:g,z:_,yaw:v}=n??{x:t.x,y:t.y??B(t.x,t.z).y,z:t.z,yaw:t.yaw},y=Te(m,_);g+p<.3||y.distance<y.trail.width/2+Math.max(d,f)/2+.4||U.push({x:m,y:g+p/2,z:_,w:d,h:p,d:f,yaw:v,shape:`round`,noCamera:e===`shore-rock`})}if(e===`market-canopy`&&(r?.official||a))for(let e of p){let t=e.scale??1,[n,,r]=e.stretch??[1,1,1],i=o.size[0]*n*t,a=o.size[1]*r*t,s=e.y??B(e.x,e.z).y,c=Math.cos(e.yaw),l=Math.sin(e.yaw);for(let[t,n]of[[-.482*i,.4565*a],[.482*i,.4355*a],[0,-.4565*a]])U.push({x:e.x+t*c+n*l,y:s+1.4,z:e.z-t*l+n*c,w:.48,h:2.8,d:.48,yaw:e.yaw,shape:`round`,noCamera:!0})}if(e===`flower-arch`)for(let e of p){let t=e.y??B(e.x,e.z).y,n=Math.cos(e.yaw),r=Math.sin(e.yaw);for(let i of[-1,1])U.push({x:e.x+i*3.41*n,y:t+1.5,z:e.z-i*3.41*r,w:1.05,h:3,d:1.05,yaw:e.yaw,shape:`round`,noCamera:!0})}if(e===`harbour-gate`)for(let e of p){let t=e.y??B(e.x,e.z).y,n=Math.cos(e.yaw),r=Math.sin(e.yaw);for(let i of[-1,1])U.push({x:e.x+i*3.3*n,y:t+1.8,z:e.z-i*3.3*r,w:1.5,h:3.6,d:1.25,yaw:e.yaw,noCamera:!0})}if(e===`wish-lantern`)for(let e of p){let t=e.y??B(e.x,e.z).y,n=Math.cos(e.yaw),r=Math.sin(e.yaw);U.push({x:e.x-.48*n,y:t+1.2,z:e.z+.48*r,w:.5,h:2.4,d:.5,yaw:e.yaw,shape:`round`,noCamera:!0})}if(e===`flower-pot`)for(let e of p){let t=e.scale??1,n=e.y??B(e.x,e.z).y,r=.54*t;U.push({x:e.x,y:n+.82,z:e.z,w:r,h:1.64,d:r,yaw:e.yaw,shape:`round`,noCamera:!0})}if(e===`parasol`)for(let e of p){let t=e.scale??1,n=e.y??B(e.x,e.z).y,r=.68*t;U.push({x:e.x,y:n+.95*t,z:e.z,w:r,h:1.9*t,d:r,yaw:e.yaw,shape:`round`,noCamera:!0})}if(!o.collision||e===`west-rail`||e===`east-rail`)return;let ne=e===`plaza-railing`||e===`summit-rail`||e===`village-fence`,N=o.shape===`cottage`||o.shape===`observatory`,I=o.collision===`box`&&!ne&&e!==`fountain`&&e!==`lamp`&&e!==`flower-bed`?ui(m,1.6):null;for(let t of p){let n=t.scale??1,[r,i,a]=t.stretch??[1,1,1],s=o.size[0]*r,c=o.size[1]*a,l=o.size[2]*i,u=t.y??B(t.x,t.z).y;if(e===`fountain`){let e=3.4;U.push({x:t.x,y:u+e*.5,z:t.z,w:s*n*.995,d:c*n*.995,h:e,yaw:t.yaw,shape:`round`,noCamera:!0})}else if(e===`lamp`||e===`flower-bed`){let r=e===`flower-bed`?1.8:l*n;U.push({x:t.x,y:u+r*.5,z:t.z,w:s*n,d:c*n,h:r,yaw:t.yaw,shape:e===`lamp`?`round`:void 0,noCamera:!0})}else if(ne){let e=s*1.02*n,r=c*n;U.push({x:t.x,y:u+.92,z:t.z,w:e,h:1.84,d:r,yaw:t.yaw,noCamera:!0})}else if(o.collision===`trunk`){let e=l*.85*n,r=.66*n;U.push({x:t.x,y:u+e*.5,z:t.z,w:r,h:e,d:r,yaw:t.yaw,shape:`round`,noCamera:!0})}else{let i=j?fi(t,j):u,o=i<u-.03?i-.5:u,d=u+(N?l*n:Math.max(l*n,1.82)),f=(I?I.w*r*.98:s*.94)*n,p=(I?I.d*a*.98:c*.94)*n,m=Math.cos(t.yaw),h=Math.sin(t.yaw),g=I?I.cx*r*n:0,_=I?I.cz*a*n:0,v=t.x+g*m+_*h,y=t.z-g*h+_*m,b=e===`orrery`||e===`ship-wheel`||e===`lighthouse`||e===`windmill`?`round`:void 0;U.push({x:v,y:(d+o)*.5,z:y,w:f,h:d-o,d:p,yaw:t.yaw,shape:b,noCamera:!N})}}}function vn(e){if(!mn.length)return;let t=z(mn,!1);for(let e of mn.splice(0))e.dispose();if(t){let n=new P(t,Vt);n.name=`island-foundations`,n.receiveShadow=!0,y.add(n),e?.push(n)}}for(let[e,t]of Ht){let n=o.get(e)??u.get(e);if(!p.has(e)){_n(e,t,n);continue}vn();let r=U.length,i=G.length,a=[];_n(e,t,void 0,a),vn(a),pn.set(e,{visuals:a,colliders:U.slice(r),vegetation:G.slice(i)})}vn();let yn=hn(c,U);T.add(S.mesh),T.add(rt.group),e.add(y);let xn=new Map,On=new a,kn=new A,An=new ie,jn=new A,Mn=new Set;function Nn(e,t){On.set(e,t);let n=e.distanceToSquared(t),r=(e.x+t.x)*.5,i=(e.z+t.z)*.5,a=Math.sqrt(n)*.5+8;An.origin.copy(e),An.direction.subVectors(t,e).normalize();for(let t of gt){let o=Mn.has(t);if(!o&&(t.bounds.max.x<r-a||t.bounds.min.x>r+a||t.bounds.max.z<i-a||t.bounds.min.z>i+a))continue;let s=t.bounds.containsPoint(e)||An.intersectBox(t.bounds,jn)!==null&&e.distanceToSquared(jn)<n;if(s!==o){s?Mn.add(t):Mn.delete(t);for(let e of t.meshes)e.mesh.material=s?e.fade:e.solid}}for(let e of G){let t=xn.has(e);if(!t&&(Math.abs(e.near.x-r)>a||Math.abs(e.near.z-i)>a||!e.chunk.parent.visible))continue;let n=e.instance>=0&&e.chunk.parent.visible&&On.closestPointToPoint(e.near,!0,kn).distanceToSquared(e.near)<e.radiusSq;if(n&&!t){let t=new P(e.chunk.geometry,e.fadeMaterial);t.castShadow=!1,t.layers.mask=e.chunk.layers.mask,t.matrix.copy(e.home),t.matrixAutoUpdate=!1,y.add(t),t.updateMatrixWorld(!0),xn.set(e,t),e.chunk.setMatrixAt(e.instance,yr.makeScale(0,0,0)),e.chunk.instanceMatrix.needsUpdate=!0}else!n&&t&&(xn.get(e).removeFromParent(),xn.delete(e),e.instance>=0&&(e.chunk.setMatrixAt(e.instance,e.home),e.chunk.instanceMatrix.needsUpdate=!0))}}fe();let Pn=1,Fn=!1;function J(e,t,n,r=!1,i=0){xt.value.set(e,0,t);let a=Math.max(.22,Math.min(Fn?.46:g?.76:1,1-(i-14)/46));if((Math.abs(a-Pn)>.04||a>=.76&&Pn!==a)&&(Pn=a,r=!0),St.value=n?1e4:Pn,!r&&n===ue&&(n||(e-ce)**2+(t-le)**2<4))return!1;ce=e,le=t,ue=n;let o=!1,s=(r,i)=>{let a=i*Pn;for(let i of r.values()){let{min:r,max:s}=i.box,c=Math.max(r.x-e,0,e-s.x),l=Math.max(r.z-t,0,t-s.z),u=n||c*c+l*l<a*a;i.group.visible!==u&&(i.group.visible=u,o=!0)}};for(let e of Mt.values())e.group.visible||(e.group.visible=!0,o=!0);s(Nt,yt.y+2),s(Pt,bt.y+2),fn(e,t,n);for(let r of sn)r(e,t,n,g||Fn);return jt(e,t,n),o}function Y(e){let t=-Math.sin(e),n=-Math.cos(e);ue||t*Dt+n*Ot>.975||(Dt=t,Ot=n,jt(kt,At,!1))}function In(e,t,n){for(let r of dt){let i=Math.hypot(e-r.x,n-r.z),a=r.steps.find(e=>i<e.radius-.025&&Math.abs(e.y-t)<.25);if(a)return a.y}return t}function Ln(){let e=new d,t=new Set,n=(n,r)=>{let i=Array.isArray(r)?r:[r];if(!i.every(e=>t.has(e))){for(let e of i)t.add(e);e.add(new P(n,r))}};for(let e of G)n(e.chunk.geometry,e.fadeMaterial);for(let e of gt)for(let t of e.meshes)n(t.mesh.geometry,t.fade);return e}function Rn(e,t){let n=Ht.get(e),r=pn.get(e);if(!n||!r||!r.colliders.length&&e!==`cliff-rock`)return!0;let[i,a]=V[e].size;return!gn(e,n).some(n=>{let r=(e===`cliff-rock`?Qr(e,n):void 0)??n,[o,,s]=r.stretch??[1,1,1],c=n.scale??1,l=r.yaw,u=Math.cos(l),d=Math.sin(l),f=Math.max(i*o*c*.56,e===`flower-arch`?4:0),p=a*s*c*.56;return t.some(e=>{let t=e.x-r.x,n=e.z-r.z;return Math.abs(t*u-n*d)<f+e.radius&&Math.abs(t*d+n*u)<p+e.radius})})}function X(e,t,n,r,i){let a=pn.get(e),o=Ht.get(e);if(!a||!o){be(t.model);return}let s=U.length,c=[];_n(e,o,t,c),vn(c);for(let e of U.slice(s))n.addObstacle(e);for(let e of a.colliders)n.removeObstacle(e),U.splice(U.indexOf(e),1);for(let e of a.vegetation)xn.get(e)?.removeFromParent(),xn.delete(e),G.splice(G.indexOf(e),1);yn.refreshStaticObstacles(),pn.delete(e),fe();for(let e of c)e.visible=!1;r(c).catch(()=>{}).then(()=>{for(let e of c)e.visible=!0;let e=new Set;for(let t of a.visuals)t.removeFromParent(),t.traverse(t=>{t instanceof F&&t.dispose(),t instanceof P&&e.add(t.geometry)});e.forEach(e=>e.dispose()),i()})}return{group:y,pieces:_e,structures:W,boxes:U,spinners:O,water:ye,fountain:rt,waterfall:it,sky:S,npcs:yn,moonBounds:lt,limitScenery:oe,restoreScenery:se,trimShelf(){for(let e of _e){let{geometry:t}=e,n=t.getAttribute(`altitude`),r=t.index,i=[];for(let e=0;e<r.count;e+=3){let t=r.getX(e),a=r.getX(e+1),o=r.getX(e+2);Math.max(n.getX(t),n.getX(a),n.getX(o))>=-1.9&&i.push(t,a,o)}if(i.length===r.count)continue;let a=new _;for(let[e,n]of Object.entries(t.attributes))a.setAttribute(e,n);a.setIndex(i),a.boundingSphere=t.boundingSphere,a.boundingBox=t.boundingBox,W.push(t),e.geometry=a}},frameScenery(e,t,n,r){if(n&&=e.y<30,Fn!==n&&(Fn=n,I=!0,ce=1/0),et.visible=!t&&H.dark.value+H.rain.value+H.dusk.value>.01,Me.visible=!t&&!r&&Me.material.uniforms.rain.value>.01,Oe.visible=!t&&e.y<42,Oe.visible)for(let t of Oe.children)t.visible=t.geometry.boundingBox.distanceToPoint(e)<(n?14:g?27:40);Ae.visible=!t&&e.distanceTo(Ae.position)<85},gazeboTread:In,softenCanopies:Nn,showChunks:J,aim:Y,ghosts:Ln,canDressAsset:Rn,dressAsset:X,addResidents(e,t){for(let n of e){let e=Wt(n);e&&t(e)}yn.addResidents(e)},finish(){$e.dispose(),rt.release(),S.release(),yn.release();let e=new Set,t=new Set([It,Lt,Rt,zt,Bt,Vt,w,ye.material]);y.traverse(r=>{if(r instanceof P||r instanceof n){e.add(r.geometry);for(let e of Array.isArray(r.material)?r.material:[r.material])t.add(e)}});for(let e of gt)for(let n of e.meshes)for(let e of[...Array.isArray(n.solid)?n.solid:[n.solid],...Array.isArray(n.fade)?n.fade:[n.fade]])t.add(e);for(let e of G)for(let n of Array.isArray(e.fadeMaterial)?e.fadeMaterial:[e.fadeMaterial])t.add(n);for(let e of Ct.values())for(let n of e.values())t.add(n);W.forEach(t=>e.add(t)),e.forEach(e=>e.dispose());for(let e of t){for(let t of Object.values(e))t instanceof te&&t.dispose();e.dispose()}for(let e of Object.values(C))e.dispose();f.water?.dispose(),ye.material.uniforms.foam.value?.dispose(),y.removeFromParent()}}}function gi(e){let t=.72,n=new me(40,e,60,760),r=new A(120,3,144),i=new A,a=[...Me.flatMap(e=>e.map(([e,t])=>[e,0,t])),[184,30,30],[65,14,34],[184,26,238]];for(let o=0;o<7;o++){n.position.set(r.x,r.y+Math.sin(t)*400,r.z+Math.cos(t)*400),n.lookAt(r),n.updateMatrixWorld(),n.updateProjectionMatrix();let o=1/0,s=-1/0,c=1/0,l=-1/0;for(let[e,t,r]of a)i.set(e,t,r).project(n),o=Math.min(o,i.x),s=Math.max(s,i.x),c=Math.min(c,i.y),l=Math.max(l,i.y);let u=Math.tan(M.degToRad(n.fov)/2);r.x+=(o+s)/2*u*e*400,r.z-=((c+l)/2-.07)*u*400/Math.sin(t),n.fov=M.radToDeg(2*Math.atan(u*Math.max((s-o)/1.88,(l-c)/1.66)))}return n.updateProjectionMatrix(),n.updateMatrixWorld(),n}export{tt as _,hi as a,Qe as b,Hr as c,Mr as d,Vt as f,nt as g,rt as h,Nr as i,li as l,it as m,dr as n,ci as o,at as p,Pr as r,_r as s,gr as t,gi as u,et as v,$e as y};