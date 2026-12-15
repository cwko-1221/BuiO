import * as T from 'three';
import { ASSETS, type Placement } from './assets';
import { WIDTH, DEPTH, fastTerrainY } from './island';
import { BAYER_DITHER_GLSL } from './genshin-npr';

// Hand-shaped leaf fans, fallen petals and trailing greenery in one batch.
// Use the same triangle interpolation as the turf to pin small details down.
export function undergrowth(plots:Placement[],compact:boolean,canPlant:(x:number,z:number)=>boolean,night:{value:number}){
  let seed=812822;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const xyz:number[]=[],rgb:number[]=[],indices:number[]=[];
  const color=new T.Color(),glow:number[]=[];
  let lamplight=0;
  function point(x:number,y:number,z:number,paint:number,light=1){
    xyz.push(x,y,z);
    color.setHex(paint).multiplyScalar(light);
    glow.push(lamplight*light);
    rgb.push(color.r,color.g,color.b);
    return xyz.length/3-1;
  }
  function ground(x:number,z:number){
    const a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b;
    const p=fastTerrainY(a+1,b),q=fastTerrainY(a,b+1);
    return u+v<1?fastTerrainY(a,b)*(1-u-v)+p*u+q*v:
      fastTerrainY(a+1,b+1)*(u+v-1)+p*(1-v)+q*(1-u);
  }
  function leaf(x:number,y:number,z:number,angle:number,length:number,width:number,rise:number,drop:number,green:number){
    const dx=Math.cos(angle),dz=Math.sin(angle);
    const start=point(x,y,z,green,.26);
    for(const t of [.39,.72,1]){
      const w=t===1?0:width*(t>.6?.75:1);
      const lift=y+rise*(t*2-t*t)-drop*t*t*t;
      const px=x+dx*length*t,pz=z+dz*length*t;
      const n=point(px-dz*w,lift,pz+dx*w,green,.52+t*.51);
      if(t===1){indices.push(n-3,n-2,n,n,n-2,n-1);continue;}
      point(px,lift+w*.49,pz,green,.61+t*.68);
      point(px+dz*w,lift,pz-dx*w,green,.41+t*.49);
      if(n===start+1)indices.push(start,n,n+1,start,n+1,n+2);
      else indices.push(n-3,n,n-2,n,n+1,n-2,n-2,n+1,n+2,n-2,n+2,n-1);
    }
  }
  // Paired draping leaves spill over the stone lip, keeping the inlay visible.
  for(const side of [-1,1])for(const edge of [-1,1]){
    const angle=side*.715,c=Math.cos(angle),s=Math.sin(angle);
    for(let k=0;k<27;k++){
      const along=(k-13)*.111+random()*.045;
      const x=121+side*3.36+along*c+edge*.4*s,z=117.95+side*.075-along*s+edge*.4*c;
      const y=4.486-side*.061;
      const size=.68+random()*.38+.17*Math.sin(k*.82);
      for(let j=-1;j<=1;j++){
        const a=edge*Math.PI/2-angle+j*.78+random()*.42-.21;
        leaf(x,y,z,a,(.24+random()*.16)*size,.06*size,.11+random()*.12,j===0?.21*size:.04,
          [0x438046,0x79ad3c,0x328065,0x9ab94b][(k+j+5)%4]);
      }
    }
  }
  for(const p of plots){
    const tree=['leaf','pine','palm'].includes(ASSETS[p.id].shape);
    const boulder=p.id==='shore-rock'||p.id==='cliff-rock';
    if(!tree&&!boulder&&p.id!=='village-fence'&&p.id!=='bench'&&p.id!=='lamp')continue;
    lamplight=p.id==='lamp'?1:0;
    const phase=random()*6.283;
    const clusters=tree?(compact?2:4):boulder?(compact?2:3):2;
    for(let j=0;j<clusters;j++){
      const dir=phase+j*1.86+random()*.83,dist=tree?.52+random()*.77:boulder?.75+random()*.85:.31+random()*.58;
      const x=p.x+Math.cos(dir)*dist,z=p.z+Math.sin(dir)*dist;
      if(x<1||z<1||x>=WIDTH-1||z>=DEPTH-1)continue;
      const y=ground(x,z);
      if((!boulder&&!canPlant(x,z))||y<.72||Math.abs(y-ground(p.x,p.z))>(boulder?.95:.43))continue;
      const scale=(tree?.8:boulder?.72:.53)+random()*.46;
      for(let k=0;k<(compact?4:7);k++){
        const r=scale*(.63+random()*.49);
        leaf(x,y-.04,z,k*2.4+dir,.46*r,.081*r,.46*r,.18*r,[0x286955,0x54943b,0x679d42,0x458456][k%4]);
      }
      if(!tree)continue;
      const tint=p.id==='pink-tree'?0xffc3cc:p.id==='gold-tree'?0xe4aa42:0xa6ad5d;
      for(let k=0;k<7;k++){
        const a=dir+random()*2,r=.22+random()*1.12,px=x+r*Math.cos(a),pz=z+r*Math.sin(a);
        const h=ground(px,pz);
        if(!canPlant(px,pz)||Math.abs(h-y)>.22)continue;
        const d=.036+random()*.033,dx=Math.cos(a)*d,dz=Math.sin(a)*d;
        const start=point(px-dx,h+.009,pz-dz,tint,.51);
        point(px+dz*.54,h+.018,pz-dx*.54,tint,.88);
        point(px+dx,h+.022,pz+dz,tint,1.08);
        point(px-dz*.54,h+.009,pz+dx*.54,tint,.82);
        indices.push(start,start+1,start+2,start,start+2,start+3);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setAttribute('lamp',new T.Float32BufferAttribute(glow,1));
  geo.setIndex(indices);geo.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.night=night;
    if(!compact){
      // Genshin screen-door Bayer 4x4 dither dissolve on desktop: ferns stay grounded & dissolve cleanly across 42..68m!
      shader.vertexShader='attribute float lamp; varying float warmth; varying float underVis;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        warmth=lamp;
        vec3 transformed=position;
        underVis=1.-smoothstep(42.,68.,distance(cameraPosition,position));`);
      shader.fragmentShader='uniform float night; varying float warmth; varying float underVis;\n'+BAYER_DITHER_GLSL+'\n'+shader.fragmentShader
        .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
          if(underVis<0.995 && underVis<genshinBayer4(gl_FragCoord.xy)) discard;`)
        .replace('#include <opaque_fragment>','outgoingLight+=vec3(.17,.18,.035)*warmth*night;\n#include <opaque_fragment>')
        .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(normal*.38+mat3(viewMatrix)*vec3(0.,1.,0.));');
    } else {
      shader.vertexShader='attribute float lamp; varying float warmth;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        warmth=lamp;
        vec3 transformed=position;
        transformed.y-=1.1*smoothstep(34.,52.,distance(cameraPosition,position));`);
      shader.fragmentShader='uniform float night; varying float warmth;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight+=vec3(.17,.18,.035)*warmth*night;\n#include <opaque_fragment>').replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal=normalize(normal*.38+mat3(viewMatrix)*vec3(0.,1.,0.));');
    }
  };
  mat.customProgramCacheKey=()=>'coastal-understory-'+(compact?'compact':'dither');
  const mesh=new T.Mesh(geo,mat);
  mesh.name='coastal-understory';mesh.receiveShadow=true;
  return mesh;
}
