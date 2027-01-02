import * as T from 'three';
import { SEA_VIEW } from './terrain';
import { moonPlacement, cottagePlots, cottageLocation, ASSETS, objects } from './assets';
import { nodes, terrain, trails } from './island';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Clock={value:number};
function sequence(seed:number){return ()=> (seed=seed*16807%2147483647)/2147483647;}

/** Multi-tiered Genshin-style misty alpine ridges encircling the twin islands.
 * Anchored in world space around the island midpoint so aerial panoramas never clip them. */
export function distantIsles(){
  const vertices:number[]=[], bands:number[]=[], heights:number[]=[], indices:number[]=[];
  const cx=120, cz=144;
  function ridgeNoise(a:number, seed:number){
    const s1=1-Math.abs(Math.sin(a*3+seed*.7)), s2=1-Math.abs(Math.sin(a*7-seed*1.3));
    const s3=1-Math.abs(Math.cos(a*13+seed*2.1)), s4=.5+.5*Math.sin(a*23+seed*3.7);
    const s5=.5+.5*Math.cos(a*41-seed*1.9);
    // Broad sweeping coastal ranges with natural rounded alpine saddles, not spiky cones.
    return Math.pow(s1,1.35)*.46 + Math.pow(s2,1.6)*.26 + Math.pow(s3,1.8)*.16 + s4*.08 + s5*.04
      +.032*Math.sin(67*a+seed+2*s4)+.017*Math.cos(113*a-seed+3*s3);
  }
  const tiers=[
    {radius:475, baseH:22, amp:72, seed:1.2, width:48}, // Far snow-dusted alpine summits
    {radius:395, baseH:10, amp:44, seed:4.7, width:36}, // Mid Mondstadt periwinkle ridges
    {radius:330, baseH:3,  amp:24, seed:8.3, width:26}, // Near mist-veiled coastal headlands
  ];
  const rows=[0,.18,.38,.58,.77,.91,1];
  for(let band=0;band<tiers.length;band++){
    const {radius,baseH,amp,seed,width}=tiers[band];
    const count=720;
    const baseVertex=vertices.length/3;
    for(let i=0;i<=count;i++){
      const a=i/count*Math.PI*2, s=Math.sin(a), c=Math.cos(a);
      // Open a wide graceful ocean channel north behind the Crescent & south behind Starsail Harbour.
      const northGap=T.MathUtils.smoothstep(1-c,.015,.14);
      const southGap=T.MathUtils.smoothstep(1+c,.03,.24);
      const archipelago=Math.max(0,Math.sin(a*2.0+band*1.25+0.4)*.35+.78);
      // And a wide one east, where the Snow Kingdom has mountains of its own.
      const eastGap=T.MathUtils.smoothstep(Math.abs(a-1.62),.74,1.0);
      const envelope=northGap*(.35+.65*southGap)*archipelago*eastGap;
      const profile=ridgeNoise(a,seed);
      const top=Math.max(0,(baseH+profile*amp)*envelope - (band===2?5:0));
      // Submerge the entire channel, including the crest. A flat shelf at y=0
      // competes with the sea at y=.018 in the distant depth buffer.
      const submerged=4*(1-T.MathUtils.smoothstep(top,0,3));
      for(let j=0;j<rows.length;j++){
        const t=rows[j];
        // Bell-shaped mountain shoulder cross-section so ridges read volumetric, never paper-thin.
        const shoulder=Math.pow(1-t,1.18)*width*(.85+.25*Math.sin(a*9+band*2));
        const spur=Math.sin(37*a+seed+1.5*t)+.46*Math.cos(79*a-seed-2*t);
        const r=radius-shoulder-width*.09*spur*Math.sin(Math.PI*t);
        const twist=(1-t)*(.022*Math.sin(a*11+band)+.014*Math.cos(a*5));
        const x=cx+(s+c*twist)*r;
        const y=j===0?-8:top*Math.pow(t,.88)-submerged;
        const z=cz+(-c+s*twist)*r;
        vertices.push(x,y,z);
        bands.push(band/2);
        heights.push(top>1?y/Math.max(1,top):0);
        if(i&&j){
          const cur=baseVertex+i*rows.length+j;
          const prev=cur-rows.length;
          indices.push(prev-1,prev,cur,prev-1,cur,cur-1);
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('band',new T.Float32BufferAttribute(bands,1));
  g.setAttribute('ridgeT',new T.Float32BufferAttribute(heights,1));
  g.setIndex(indices);
  g.computeVertexNormals();
  const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{dark:SEA_VIEW.dark,dusk:SEA_VIEW.dusk,rain:SEA_VIEW.rain},
    vertexShader:`
      attribute float band, ridgeT;
      varying vec3 vWorldPos, vN;
      varying float vBand, vRidgeT;
      void main(){
        vBand=band; vRidgeT=ridgeT;
        vWorldPos=position;
        vN=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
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
      }`});
  const mesh=new T.Mesh(g,m);mesh.name='misty-isles';mesh.frustumCulled=false;
  return mesh;
}

/** Sunlit drifting dandelion pollen by day, warm amber motes at dusk, and glowing fireflies at night. */
export function coastalMotes(clock:Clock,compact:boolean){
  const count=compact?110:240;
  const random=sequence(941);
  const pos:number[]=[], seed:number[]=[];
  for(let i=0;i<count;i++){
    pos.push(random()*30,random()*6.5,random()*30);
    seed.push(random()*6.283,random(),random());
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('mote',new T.Float32BufferAttribute(seed,3));
  const m=new T.ShaderMaterial({
    uniforms:{clock,dark:SEA_VIEW.dark,dusk:SEA_VIEW.dusk,rain:SEA_VIEW.rain},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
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
      }`,
    fragmentShader:`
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
      }`});
  const pts=new T.Points(g,m);
  pts.name='coastal-motes';pts.frustumCulled=false;pts.renderOrder=6;
  return pts;
}

/** Rain sheets wrap around the moving camera in world space. One batch,
 * with depth testing so the drops disappear behind houses and trees. */
export function drizzle(clock:Clock,compact:boolean){
  const g=new T.BufferGeometry(),random=sequence(233),pos:number[]=[],tail:number[]=[];
  for(let i=0;i<(compact?650:1700);i++){
    const x=random()*24,y=random()*13,z=random()*24;
    for(const t of [0,1,2]){pos.push(x,y,z);tail.push(t);}
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('tail',new T.Float32BufferAttribute(tail,1));
  const m=new T.ShaderMaterial({uniforms:{clock,rain:SEA_VIEW.rain},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`uniform float clock;attribute float tail;varying float opacity;
      void main(){
        vec3 span=vec3(24.,13.,24.);
        vec3 p=mod(position+vec3(clock*1.2,-clock*10.,0.)-cameraPosition,span)-span*.5;
        float d=length(p);
        vec4 eye=viewMatrix*vec4(p+cameraPosition,1.);
        eye.xy+=tail>1.5?vec2(-.034,.26):vec2((tail-.5)*.012,0.);
        opacity= smoothstep(1.,4.,d)*(1.-smoothstep(9.,12.,d))*(tail>1.5?0.:.58);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`uniform float rain;varying float opacity;
      void main(){gl_FragColor=vec4(.82,.93,1.,rain*opacity);}`});
  const mesh=new T.Mesh(g,m);mesh.name='passing-shower';mesh.frustumCulled=false;
  mesh.renderOrder=5;mesh.visible=false;
  return mesh;
}

/** Tiny letter boxes on the existing gateposts and produce crates tucked
 * against stall fronts. Bake all colours and transforms into a single draw. */
export function streetDetails(){
  const geos:T.BufferGeometry[]=[],place=new T.Object3D(),random=sequence(347);
  function add(shape:T.BufferGeometry,c:number,x:number,y:number,z:number,tilt=0){
    const g=shape.index?shape.toNonIndexed():shape;
    if(g!==shape)shape.dispose();
    g.rotateZ(tilt).translate(x,y,z).applyMatrix4(place.matrix);
    const col=new T.Color(c),rgb=new Float32Array(g.getAttribute('position').count*3);
    for(let i=0;i<rgb.length;i+=3)col.toArray(rgb,i);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    geos.push(g);
  }
  // Copper-edged limestone troughs. Their long axes follow the two diagonal flower banks.
  for(const side of [-1,1]){
    place.position.set(121+side*3.36,4.32-side*.061,117.95+side*.075);
    place.rotation.y=side*.715;place.updateMatrix();
    add(new T.BoxGeometry(3.31,.46,1.09),0xc79c74,0,-.17,0);
    add(new T.BoxGeometry(3.37,.05,1.15),0x99714a,0,.034,0);
    add(new T.BoxGeometry(3.41,.108,1.19),0xf4d4a3,0,.103,0);
    add(new T.BoxGeometry(3.18,.035,.96),0x513c26,0,.158,0);
    for(const sign of [-1,1]){
      add(new T.BoxGeometry(3.24,.11,.026),0x236572,0,-.055,.55*sign);
      for(const x of [-1.47,-.72,0,.72,1.47])add(new T.BoxGeometry(.103,.103,.023),0xfcd483,x,-.056,.564*sign,Math.PI/4);
    }
  }
  for(const [n,plot] of cottagePlots.entries()){
    // Individual gable mouldings and hanging inn signs outside the plaster line.
    const [width,,height]=ASSETS[plot.id].size;
    place.position.set(plot.x,terrain(plot.x,plot.z).y,plot.z);
    place.rotation.y=plot.yaw;place.scale.fromArray(plot.stretch).multiplyScalar(plot.scale);place.updateMatrix();
    const front=[2.02,2.05,2.01,2.08][n],fascia=[2.38,2.38,2.41,2.82][n];
    const accent=[0x157b83,0x537744,0x1b6677,0xa54830][n];
    if(plot.id!=='cottage-moss')for(const side of [-1,1]){
      const span=width*.47,rise=height*.421,tilt=-side*Math.atan2(rise,span);
      add(new T.BoxGeometry(Math.hypot(span,rise),.156,.46),0x6a3924,side*span*.5,height*.932-rise*.5,fascia-.224,tilt);
      add(new T.BoxGeometry(Math.hypot(span,rise),.022,.11),0xe4ae62,side*span*.5,height*.931-rise*.5,fascia-.03,tilt);
      for(const t of [.31,.57,.86]){
        add(new T.BoxGeometry(.125,.125,.135),0xd8a358,side*span*t,height*.932-rise*t,fascia-.01,Math.PI*.25);
      }
    }
    if(n===2){
      place.scale.multiplyScalar(.64);place.updateMatrix();
      const x=1.69/.64, y=height*.48/.64;
      const mount=front/.64;
      add(new T.BoxGeometry(.14,.66,.17),0x563622,x,y-.21,mount+.05);
      add(new T.BoxGeometry(.11,.115,.8),0x583321,x,y,mount+.38);
      add(new T.SphereGeometry(.088,8,6),0xf9ba4a,x,y,mount+.806);
      const signZ=mount+.712;
      add(new T.BoxGeometry(.96,.067,.082),0x68402b,x,y-.04,signZ);
      for(const side of [-1,1]){
        add(new T.BoxGeometry(.036,.3,.037),0xd99a4e,x+side*.29,y-.17,signZ);
        add(new T.BoxGeometry(.076,.076,.10),0xf6c570,x+side*.455,y-.04,signZ,Math.PI/4);
      }
      add(new T.BoxGeometry(.85,.9,.095),0x573628,x,y-.685,signZ);
      add(new T.BoxGeometry(.802,.85,.108),0xefbd6e,x,y-.685,signZ);
      add(new T.BoxGeometry(.744,.79,.12),accent,x,y-.685,signZ);
      for(const side of [-1,1]){
        add(new T.BoxGeometry(.07,.07,.16),0xffd678,x+side*.262,y-.69,signZ,Math.PI/4);
        add(new T.BoxGeometry(.48,.022,.15),0xffca75,x,y-.69+side*.307,signZ);
      }
      add(new T.BoxGeometry(.275,.275,.145),0xffde91,x,y-.69,signZ,Math.PI/4);
      add(new T.BoxGeometry(.14,.14,.151),accent,x,y-.69,signZ,Math.PI/4);
    }
    place.scale.setScalar(1);
    const gate=ASSETS[plot.id].size[1]*plot.scale*plot.stretch[2]*.5;
    const [mx,mz]=cottageLocation(plot,-2.62,gate+1.33);
    place.position.set(mx,terrain(mx,mz).y,mz);place.rotation.y=plot.yaw;place.updateMatrix();
    const colour=[0x167d8a,0x358656,0xc75233,0x2d698d][n];
    add(new T.BoxGeometry(.15,1.15,.16),0x89522c,0,.49,0);
    add(new T.BoxGeometry(.68,.46,.50),colour,0,1.12,0);
    for(const side of [-1,1])add(new T.BoxGeometry(.51,.075,.62),0x583e33,side*.205,1.40,0,-side*.36);
    add(new T.BoxGeometry(.48,.105,.028),0xffcd68,0,1.24,.26);
    add(new T.BoxGeometry(.405,.054,.04),0x34243c,0,1.24,.267);
    add(new T.BoxGeometry(.13,.13,.04),0xffdf85,0,1.03,.26,Math.PI/4);
  }
  for(const [n,o] of objects.filter(p=>p.id==='market-stall').entries()){
    const side=n%2?1:-1,x=o.x+side*1.04*Math.cos(o.yaw)+1.12*Math.sin(o.yaw),z=o.z-side*1.04*Math.sin(o.yaw)+1.12*Math.cos(o.yaw);
    place.position.set(x,terrain(x,z).y,z);place.rotation.y=o.yaw+.09*side;place.updateMatrix();
    add(new T.BoxGeometry(.82,.34,.53),0x7d482c,0,.175,0);
    for(const y of [.12,.29])add(new T.BoxGeometry(.87,.13,.56),0xbf7942,0,y,0);
    for(const s of [-1,1])add(new T.BoxGeometry(.065,.42,.61),0x754328,s*.395,.21,0);
    for(let i=0;i<12;i++){
      const fruit=[0xe54420,0xffad24,0x99c93e][n%3];
      add(new T.IcosahedronGeometry(.111),fruit,(i%4-1.5)*.18,.37+random()*.09,(Math.floor(i/4)-1)*.17);
    }
  }
  // Festive Mondstadt/Fontaine pennant garlands arching between Tangerine Market poles.
  const marketPoles:readonly [number,number][]=[[52.6,57.4],[54.4,68.4],[73,68.2],[74.6,57.2],[63.6,44]];
  const pennantCols=[0xe85a47,0xf7c148,0x3ca0a8,0xfff3d4,0xe88844,0x58a66e];
  const spans=[[0,1],[1,2],[2,3],[3,4],[4,0],[0,3],[1,4]] as const;
  place.position.set(0,0,0);place.rotation.set(0,0,0);place.scale.setScalar(1);place.updateMatrix();
  for(const [si,[ia,ib]] of spans.entries()){
    const [ax,az]=marketPoles[ia],[bx,bz]=marketPoles[ib];
    const ay=terrain(ax,az).y+4.25, by=terrain(bx,bz).y+4.25;
    const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz),ang=Math.atan2(dx,dz);
    const flags=Math.max(8,Math.floor(len/1.12));
    for(let k=1;k<flags;k++){
      const t=k/flags, sag=4*t*(1-t)*Math.min(1.35,len*.075);
      const fx=ax+dx*t, fz=az+dz*t, fy=ay+(by-ay)*t-sag;
      place.position.set(fx,fy,fz);place.rotation.set(0,ang+Math.PI/2,0);place.scale.setScalar(1);place.updateMatrix();
      // Cord segment + triangular festive pennant flag
      add(new T.BoxGeometry(len/flags+.05,.028,.028),0x6b4a32,0,.17,0);
      add(new T.ConeGeometry(.17,.36,3),pennantCols[(k+si*2)%pennantCols.length],0,-.02,0,Math.PI);
    }
  }
  // Cozy barrels, terracotta amphorae, café tables, and potted olive/citrus trees framing Tangerine Market & Starsail Harbour plazas.
  const barrelSpots:readonly [number,number,number][]=[
    [54.2,52.8,.4],[76.2,52.2,-.3],[79.4,58.6,.8],[51.8,63.2,-.6],[68.6,43.8,.2],[58.4,45.2,-.4],
    [136.4,234.5,.2],[155.8,234.5,-.4],[135.2,250.8,.7],[156.6,251.2,-.5],[140.4,256.8,.3],[151.6,256.8,-.3],
  ];
  for(const [bi,[bx,bz,yaw]] of barrelSpots.entries()){
    const by=terrain(bx,bz).y;
    place.position.set(bx,by,bz);place.rotation.set(0,yaw,0);place.scale.setScalar(1);place.updateMatrix();
    // Main oak cask with iron hoops
    add(new T.CylinderGeometry(.31,.29,.82,10),0x8f5630,0,.41,0);
    for(const hy of [.18,.64])add(new T.CylinderGeometry(.325,.325,.055,10),0x48434a,0,hy,0);
    // Companion crate or terracotta amphora beside it
    if(bi%2===0){
      add(new T.BoxGeometry(.64,.46,.52),0xb87640,.52,.23,.14);
      add(new T.BoxGeometry(.68,.07,.56),0x7c4928,.52,.45,.14);
      for(let f=0;f<5;f++)add(new T.IcosahedronGeometry(.11),bi%4===0?0xf59d28:0xd94832,.36+f*.08,.50,.06+(f%2)*.14);
    }else{
      add(new T.CylinderGeometry(.17,.26,.68,10),0xc96d44,-.44,.34,.18);
      add(new T.CylinderGeometry(.21,.15,.16,10),0xb05836,-.44,.72,.18);
      add(new T.CylinderGeometry(.16,.16,.05,10),0x5a3622,-.44,.78,.18);
    }
  }
  // Striped coastal café umbrella tables framing Tangerine Market & Starsail Harbour plazas.
  const cafeSpots:readonly [number,number,number][]=[
    [71.8,63.2,0xdd6b45],[57.2,65.6,0x2f8e99],[80.2,64.2,0xe6a13c],
    [138.2,248.8,0x2f8e99],[153.8,248.8,0xdd6b45],
  ];
  for(const [cx,cz,canopyCol] of cafeSpots){
    const cy=terrain(cx,cz).y;
    place.position.set(cx,cy,cz);place.rotation.set(0,cx*.7,0);place.scale.setScalar(1);place.updateMatrix();
    // Round timber café table & base
    add(new T.CylinderGeometry(.08,.11,.76,8),0x6b4125,0,.38,0);
    add(new T.CylinderGeometry(.68,.64,.08,12),0xc48b52,0,.78,0);
    // Two cozy wooden stools flanking the table
    for(const s of [-1,1]){
      add(new T.CylinderGeometry(.22,.20,.07,8),0xb57b42,s*.92,.48,.12*s);
      add(new T.CylinderGeometry(.06,.09,.46,6),0x6b4125,s*.92,.23,.12*s);
    }
    // Parasol pole & scalloped coastal canopy
    add(new T.CylinderGeometry(.045,.045,2.45,8),0x7c4e2d,0,1.25,0);
    add(new T.ConeGeometry(1.48,.52,10),canopyCol,0,2.52,0);
    add(new T.ConeGeometry(1.52,.14,10),0xfff4dc,0,2.24,0);
    // Small woven citrus bowl on the tabletop
    add(new T.CylinderGeometry(.19,.13,.10,8),0x9e5f34,.18,.87,.10);
    add(new T.IcosahedronGeometry(.085),0xf7a42a,.15,.94,.08);
    add(new T.IcosahedronGeometry(.08),0xe05838,.23,.94,.13);
  }
  // Monumental Mondstadt-style stone arch abutments, water piers, and warm coastal lantern posts along the Starsail Harbour bridge.
  // The timber pier bends (island.ts: isle-head, isle-pier-a, isle-pier-b, isle-landing), so each pair is set across it
  // where it is, just outside its deck, and turned with it: not along a straight line, which put them on the deck and in the sea.
  const pier=['isle-head','isle-pier-a','isle-pier-b','isle-landing'].map(id=>nodes[id]);
  const pierAt=(z:number)=>{
    let i=1;while(i<pier.length-1&&z>pier[i].at[1])i++;
    const a=pier[i-1],b=pier[i],t=(z-a.at[1])/(b.at[1]-a.at[1]);
    const width=trails.find(trail=>trail.a===a&&trail.b===b)?.width??5;
    return {x:a.at[0]+(b.at[0]-a.at[0])*t,yaw:Math.atan2(b.at[0]-a.at[0],b.at[1]-a.at[1]),out:width/2+.22};
  };
  for(const [bi,bz] of [183.5,189.5,195.5,201.5,206.5].entries()){
    const {x:bx,yaw,out}=pierAt(bz),by=Math.max(1.8,terrain(bx,bz).y);
    const isEnd=bi===0||bi===4;
    for(const side of [-1,1]){
      place.position.set(bx+side*out*Math.cos(yaw),by,bz-side*out*Math.sin(yaw));place.rotation.set(0,yaw,0);place.scale.setScalar(1);place.updateMatrix();
      // Carved stone masonry pier descending cleanly into the sea & land abutment
      add(new T.BoxGeometry(isEnd?.78:.56,isEnd?2.6:3.2,isEnd?1.15:.68),0xcab99e,0,-1.05,0);
      add(new T.BoxGeometry(isEnd?.90:.66,.18,isEnd?1.26:.78),0xeadbc2,0,.22,0);
      if(isEnd){
        // Grand stone bridgehead plinth & carved capstone
        add(new T.BoxGeometry(.64,1.15,.64),0xdccbb0,0,.85,0);
        add(new T.BoxGeometry(.76,.14,.76),0xf2e3c8,0,1.46,0);
        add(new T.CylinderGeometry(.22,.16,.36,6),0xffe7a4,0,1.74,0);
        add(new T.ConeGeometry(.32,.28,6),0x265c66,0,2.04,0);
      }else{
        add(new T.CylinderGeometry(.11,.13,1.45,8),0x6e4327,0,1.02,0);
        add(new T.CylinderGeometry(.20,.14,.28,6),0xfce29a,0,1.86,0);
        add(new T.ConeGeometry(.27,.22,6),0x295962,0,2.08,0);
      }
    }
  }
  // Ivy-draped coastal timber & stone garden archways / pergolas framing Tangerine Market & Starsail Harbour approaches.
  const archways:readonly [number,number,number][]=[
    [76.4,69.2,.42], // Tangerine Market south-east approach
    [146.0,231.2,0], // Starsail Harbour north promenade into Compass Square
  ];
  for(const [ax,az,ayaw] of archways){
    const ay=terrain(ax,az).y;
    place.position.set(ax,ay,az);place.rotation.set(0,ayaw,0);place.scale.setScalar(1);place.updateMatrix();
    for(const s of [-1,1]){
      // Carved stone column plinths & warm oak archway posts (clear wide 4.8m passage!)
      add(new T.BoxGeometry(.52,.62,.52),0xdccab0,s*2.65,.31,0);
      add(new T.BoxGeometry(.60,.10,.60),0xf2e3c8,s*2.65,.64,0);
      add(new T.BoxGeometry(.22,3.15,.22),0x6f4326,s*2.65,2.20,0);
      // Diagonal timber knee-braces
      add(new T.BoxGeometry(.14,1.05,.16),0x7c4c2c,s*2.22,3.38,0,s*.72);
    }
    // Arched overhead pergola lintel + cross rafters + trailing ivy leaf clusters & blossom tufts
    add(new T.BoxGeometry(5.95,.22,.26),0x653b22,0,3.84,0);
    add(new T.BoxGeometry(5.65,.12,.16),0x8c5732,0,4.04,0);
    for(let r=-4;r<=4;r++){
      add(new T.BoxGeometry(.10,.12,.92),0x7a4a2a,r*.64,4.08,0);
      if(Math.abs(r)%2===0){
        // Draped stylized foliage & pastel blossoms along the pergola eaves
        const leafCol=r%4===0?0x4c9a4e:0x6ab346;
        add(new T.BoxGeometry(.52,.22,.46),leafCol,r*.64,4.16,(r%3-1)*.18,.22);
        add(new T.BoxGeometry(.30,.36,.26),0x3b844c,r*.64+.15,3.88,r%2?.22:-.22,-.18);
        if(r!==0)add(new T.IcosahedronGeometry(.13),r%4===0?0xffaec4:0xffe48a,r*.64-.12,4.12,.22);
      }
    }
  }
  const g=mergeGeometries(geos,false)!;
  for(const geo of geos)geo.dispose();
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  const mesh=new T.Mesh(g,mat);
  mesh.name='mail-and-market';mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

/** An illuminated brass orrery and floating stars around the town's moon. */
export function moonLight(clock:Clock){
  // fade: 1 close by, 0 far off; the view sets it, so the glow thins out with distance instead of vanishing.
  const group=new T.Group(),random=sequence(723),fade={value:1};group.userData.fade=fade;
  group.position.set(moonPlacement.x,moonPlacement.y+3.02,moonPlacement.z);
  const orbit=new T.Mesh(new T.PlaneGeometry(11.5,11.5),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{clock,fade},
    vertexShader:`varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float clock,fade;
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
      }`}));
  orbit.position.z=-.92;group.add(orbit);
  const g=new T.BufferGeometry(),points:number[]=[];
  for(let i=0;i<52;i++){
    const a=random()*6.283,r=2.55+random()*2.6;
    points.push(Math.cos(a)*r,Math.sin(a)*r*.85,random()*3-1.5);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const sparks=new T.Points(g,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{clock,fade},
    vertexShader:`uniform float clock;varying float pulse;
      void main(){
        float phase=position.x*8.+clock*1.4;
        pulse=pow(.5+.5*sin(phase),3.);
        vec4 mv=modelViewMatrix*vec4(position+vec3(.11*cos(phase),.24*sin(phase*.7),0.),1.);
        gl_Position=projectionMatrix*mv;gl_PointSize=clamp((65.+310.*pulse)/max(1.,-mv.z),1.,28.);
      }`,
    fragmentShader:`uniform float fade;varying float pulse; void main(){
      vec2 p=abs(gl_PointCoord-.5);
      float r=sqrt(p.x)+sqrt(p.y);
      gl_FragColor=vec4(1.,.93,.55,(1.-smoothstep(.25,.74,r))*(.34+.66*pulse)*fade);
      #include <colorspace_fragment>
    }`}));
  group.add(sparks);return group;
}
