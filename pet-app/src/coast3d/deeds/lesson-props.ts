import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LessonId } from './lessons';

const brass=0xf5ad37,navy=0x244465,cream=0xfff5cf,mint=0x20b5ac,red=0xf04839;
const colours=[red,0x247ddd,0xffcf23];
const tau=Math.PI*2;

// Bake each miniature into one draw call. All coordinates are local metres.
export function lessonProp(id:LessonId|'award',key:number,value:string){
  const pieces:T.BufferGeometry[]=[];
  function part(source:T.BufferGeometry,colour:number,x:number,y:number,z:number,angle=0){
    const g=source.index?source.toNonIndexed():source;
    if(g!==source)source.dispose();
    g.deleteAttribute('uv');g.rotateZ(angle);g.translate(x,y,z);
    const count=g.getAttribute('position').count,c=new T.Color(colour),rgb=new Float32Array(count*3);
    for(let i=0;i<count;i++)c.toArray(rgb,i*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));pieces.push(g);
  }
  function ball(x:number,y:number,z:number,r:number,col:number,sy=1,sx=1){
    part(new T.SphereGeometry(r,16,12).scale(sx,sy,1),col,x,y,z);
  }
  function rod(x:number,y:number,X:number,Y:number,z:number,r:number,col:number){
    part(new T.CylinderGeometry(r,r,Math.hypot(X-x,Y-y),8),col,(X+x)/2,(Y+y)/2,z,Math.atan2(x-X,Y-y));
  }
  function band(y:number,r:number,h:number,col:number,top=r){
    part(new T.CylinderGeometry(top,r,h,24),col,0,y,0);
  }
  function star(x:number,y:number,z:number,r:number,col:number){
    const shape=new T.Shape();
    for(let i=0;i<10;i++){
      const a=i*tau/10,l=i%2?r*.47:r;
      if(i===0)shape.moveTo(0,l);else shape.lineTo(Math.sin(a)*l,Math.cos(a)*l);
    }
    shape.closePath();
    part(new T.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:false}),col,x,y,z);
  }
  const colour=colours[key],n=Number.parseInt(value);
  if(id!=='award'){band(.07,.42,.14,navy,.38);band(.15,.39,.045,brass);}
  switch(id){
    case 'bearings':
      band(.31,.14,.22,0x995628,.19);band(.433,.202,.04,brass);
      for(const side of [-1,1])rod(.15*side,.4,.23*side,.76,0,.018,brass);
      ball(0,.94,0,.332,colour,1.16);band(.935,.339,.09,cream);band(.586,.092,.085,brass,.15);break;
    case 'sundial':{
      part(new T.CylinderGeometry(.425,.425,.12,32).rotateX(Math.PI/2),brass,0,.63,0);
      part(new T.CircleGeometry(.37,32),cream,0,.63,.065);
      for(let i=0;i<12;i++)ball(.323*Math.sin(tau*i/12),.63+.323*Math.cos(tau*i/12),.075,.024,navy);
      rod(0,.63,0,.916,.087,.02,navy);rod(0,.63,.23*Math.sin(n*tau/12),.63+.23*Math.cos(n*tau/12),.095,.034,red);
      ball(0,.63,.1,.052,brass);break;
    }
    case 'orchard':
      band(.35,.298,.32,0xb7632b,.4);band(.52,.422,.067,brass);band(.285,.35,.034,brass);
      for(const x of [-.115,.115])ball(x,.727,0,.23,0xffbc17,1.1);
      rod(0,.88,.045,1.087,0,.026,0x633820);ball(-.09,1.01,0,.083,0x4eae58,.66,1.45);break;
    case 'diving':
      band(.28,.381,.1,brass);band(.54,.342,.47,0xbf6838,.29);ball(0,.771,0,.294,brass,.84);
      band(1.021,.119,.08,navy);ball(0,.575,.27,.208,brass);ball(0,.574,.33,.169,0x159fc8);ball(-.05,.62,.474,.039,cream);break;
    case 'pearls':
      for(let i=-4;i<=4;i++)rod(0,.23,Math.sin(i*.33)*.49,.45+Math.cos(i*.33)*.52,-.13,.082,i%2?0x996bbb:0xd28cd3);
      ball(0,.5,.097,.273,0xffedf6);ball(-.075,.613,.33,.044,0xffffff);band(.232,.32,.104,brass,.37);break;
    case 'reef':
      if(key===0){
        for(let i=0;i<8;i++)ball(.285*Math.cos(i*tau/8),.322,.282*Math.sin(i*tau/8),.132,0xaf60cd,.82);
        ball(0,.639,0,.333,0xbf79dc,1.09);
      }else if(key===1){
        for(const d of [-1,1]){
          for(let j=0;j<4;j++)rod(d*.19,.44,d*(.34+.05*j),.21+j*.065,.15-j*.095,.028,red);
          rod(.24*d,.51,.432*d,.713,0,.046,red);ball(.443*d,.763,0,.13,red);ball(.492*d,.89,0,.05,red,1.52);
        }
        ball(0,.524,0,.285,red,.79,1.31);
      }else{
        ball(0,.59,0,.29,0xff752c,.96,1.35);ball(-.411,.59,0,.136,0xef6626,1.32);
        ball(-.067,.596,0,.296,cream,.96,.25);ball(.202,.629,.249,.044,navy);
      }
      if(key!==2)for(const d of [-1,1]){ball(.132*d,.63,.253,.072,cream);ball(.132*d,.63,.303,.046,navy);}
      break;
    case 'sails':
      band(.295,.293,.198,0x8a5028,.451);band(.398,.46,.042,brass);rod(0,.42,0,1.25,0,.025,navy);
      for(const side of [-1,1]){
        const shape=new T.Shape();shape.moveTo(.034*side,.47);shape.lineTo(.391*side,.47);shape.lineTo(.034*side,side<0?1.18:1.012);shape.closePath();
        part(new T.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:false}),side<0?colour:cream,0,0,0);
      }break;
    case 'silk':
      band(.29,.115,.24,brass);ball(0,.709,0,.327,colour,1.22);band(1.083,.155,.081,brass);band(.34,.155,.074,brass);
      for(let j=-1;j<=1;j++)band(.706+j*.194,j?.293:.332,.018,brass);
      break;
    case 'starChart':{
      const count=key+3,point=(i:number)=>{const a=(i+(count===4?.5:0))*tau/count;return [.431*Math.sin(a),.695+.431*Math.cos(a)] as const;};
      for(let i=0;i<count;i++){const [x,y]=point(i);rod(x,y,...point(i+1),0,.02,mint);star(x,y,.025,.119,brass);}
      break;
    }
    case 'tides':
      band(.29,.33,.19,mint,.39);band(.451,.39,.156,cream,.31);band(.63,.31,.2,red,.14);band(.891,.047,.47,navy);
      for(let j=0;j<4;j++)rod(0,.788+j*.086,.109,.788+j*.086,0,.016,cream);
      ball(0,1.136,0,.091,brass);break;
    case 'award':
      for(let i=0;i<9;i++){const a=i*tau/9;star(1.48*Math.sin(a),.17*Math.cos(a*3),1.48*Math.cos(a),.173,i%2?cream:0xffbc1c);}
      break;
  }
  const group=new T.Group(),geometry=mergeGeometries(pieces)!;
  pieces.forEach(g=>g.dispose());
  const material=id==='award'?new T.MeshBasicMaterial({vertexColors:true}):new T.MeshStandardMaterial({vertexColors:true,roughness:.63});
  group.add(new T.Mesh(geometry,material));
  return group;
}
