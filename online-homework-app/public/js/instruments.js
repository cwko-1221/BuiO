// Visible marks and hint anchors use the same coordinate system, including on paper.
const navy = '#203f50', teal = '#0b7276', orange = '#d75421';
const series = (n, fn) => Array.from({length:n+1},(_,i)=>fn(i)).join('');
const label = (x,y,text,size=15,colour=navy) =>
  `<text x="${x}" y="${y}" fill="${colour}" font-size="${size}" font-weight="700" text-anchor="middle" dy=".34em">${text}</text>`;
const line = (x,y,X,Y,width=2,colour=navy) =>
  `<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round"/>`;
const at = (name,x,y,w=30,h=24) => `<rect data-guide="${name}" x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" fill="transparent"/>`;
const polar = (x,y,r,angle) => [x+r*Math.cos(angle*Math.PI/180),y-r*Math.sin(angle*Math.PI/180)];
const layer = (name,from,inside) =>
  `<g data-count-scale="${name}" data-from="${from}" display="none" aria-hidden="true" pointer-events="none">${inside}</g>`;
const badge = (x,y,value) => `<circle cx="${x}" cy="${y}" r="9" fill="${teal}" stroke="white" stroke-width="1.5"/>`+label(x,y,value,15,'white');
const highlight = (x,y,value) => `<ellipse cx="${x}" cy="${y}" rx="${String(value).length*5+6}" ry="13" fill="#ffeca7" stroke="#b75512" stroke-width="2"/>`+label(x,y,value,16);
const count = (n,draw) => Array.from({length:n},(_,i)=>`<g data-gap-number="${i+1}">${draw(i)}</g>`).join('');
function scale({tick,step}) {
  const p=(i,r)=>polar(200,190,r,225-6.75*i);
  // Count spaces, not lines. A pointer on a long line completes five spaces.
  const countFrom = (name,from,to) => {
    const gaps = Array.from({length:to-from},(_,k)=>{
      const i=from+k, [x,y]=p(i+0.5,157);
      return `<g data-gap-number="${k+1}">
        <path d="M${p(i+.08,116).join(' ')} L${p(i+.92,116).join(' ')}" stroke="#faa924" stroke-width="12"/>
        ${line(...p(i+.5,125),...p(i+.5,149),1.7,teal)}
        <circle cx="${x}" cy="${y}" r="9" fill="${teal}" stroke="white" stroke-width="1.2"/>
        ${label(x,y,k+1,14,'white')}</g>`;
    }).join('');
    return layer(name,from*step,highlight(...p(from,88),from*step)+(name==='first'?highlight(...p(to,88),to*step):'')+gaps);
  };
  return `<path d="M64 324L92 158H308L336 324Q337 333 326 333H74Q63 333 64 324" fill="${teal}"/>
    <rect x="173" y="26" width="54" height="41" fill="${navy}"/>
    <path d="M53 13H347L323 36H77Z" fill="#91d6c8" stroke="${teal}" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="200" cy="190" r="142" fill="#d8f1ea" stroke="${teal}" stroke-width="5"/>
    <circle cx="200" cy="190" r="131" fill="#fffefa" stroke="${navy}" stroke-width="2"/>`+
    series(40,i=>line(...p(i,125),...p(i,i%5?117:110),i%5?1.6:3))+
    label(200,275,'g',25,teal)+
    `<path d="M193 198L200 63L207 198Z" transform="rotate(${tick*6.75-135} 200 190)" fill="${orange}" stroke="white" stroke-width="1"/>
    <circle cx="200" cy="190" r="11" fill="${navy}"/><circle cx="200" cy="190" r="4" fill="white"/>`+
    '<g stroke="#fffefa" stroke-width="4" paint-order="stroke">'+series(40,i=>i%5?'':label(...p(i,88),i*step,16))+'</g>'+
    at('read',...p(tick,119),22,22)+countFrom('first',0,5)+countFrom('pointer',Math.max(0,Math.floor((tick-1)/5)*5),tick);
}
function vertical({tool,tick,step},n) {
  const jug=tool==='jug', top=34, pitch=jug?12:6.5, bottom=top+n*pitch;
  const y=i=>bottom-i*pitch, level=y(tick);
  const body=jug?
    `<path d="M275 76C366 60 366 216 275 218" fill="none" stroke="${teal}" stroke-width="14"/>
    <path d="M102 11H286V278Q286 296 268 296H140Q122 296 122 278V42Z" fill="#e7f5f6" stroke="${teal}" stroke-width="4"/>
    <path d="M125 ${level}H283V278Q283 293 268 293H140Q125 293 125 278Z" fill="#8ad5ed"/>
    ${line(125,level,283,level,3,'#0e6899')}${label(247,54,'mL',19,teal)}`:
    `<rect x="107" y="6" width="184" height="336" rx="28" fill="#eef7f6" stroke="${teal}" stroke-width="3"/>
    <rect x="179" y="19" width="24" height="298" rx="12" fill="white" stroke="${navy}" stroke-width="2"/>
    <rect x="183" y="${level}" width="16" height="${315-level}" fill="${orange}"/>
    <circle cx="191" cy="315" r="20" fill="${orange}" stroke="${navy}" stroke-width="2"/>${label(261,40,'°C',21,teal)}`;
  const x=jug?129:210;
  function climb(name,from,to) {
    const first=name==='first', cx=jug?87:150, bx=jug?197:332;
    const base=Math.max(24*(to-from)+6,Math.min(bottom,y(from)+14));
    const marks=count(to-from,i=>{
      const middle=y(from+i+.5), by=base-24*i;
      return `<rect x="${x+1}" y="${y(from+i+1)+1}" width="15" height="${pitch-2}" fill="#ef991c"/>`+
        line(x+17,middle,bx-10,by,1.7,teal)+badge(bx,by,i+1);
    });
    return layer(name,from*step,highlight(cx,y(from),from*step)+
      (first?highlight(cx,y(to),to*step):`<path d="M${jug?280:181} ${level}H${x+16}" stroke="#a42b1f" stroke-width="3" stroke-dasharray="5 3"/>`)+marks);
  }
  return body+series(n,i=>line(x,y(i),x+(i%5?12:26),y(i),i%5?1.4:2.4)+
    (i%5?'':label(jug?87:150,y(i),i*step,16)))+
    climb('first',0,5)+climb('pointer',Math.max(0,Math.floor((tick-1)/5)*5),tick);
}
function ruler({start,tick,step}) {
  const x=i=>32+i*18.8, left=x(start), right=x(tick);
  const marker=(i,y)=>line(x(i),y+12,x(i),79,2,teal)+highlight(x(i),y,i*step);
  const span=tick-start;
  const trace=count(span,i=>line(x(start+i)+2,90,x(start+i+1)-2,90,7,teal));
  return `<rect x="9" y="79" width="422" height="78" rx="8" fill="#ffebad" stroke="#ae7220" stroke-width="2"/>
    <path d="M${left} 37 H${right-12} L${right} 48 L${right-12} 59 H${left} Z" fill="#e7942f" stroke="#754623" stroke-width="1.5"/>
    ${line(left+2,48,right-10,48,5,'#ffcc62')}
    <path d="M${right-10} 39L${right} 48L${right-10} 57Z" fill="${navy}"/>
    <path d="M${left} 61V79M${right} 50V79" stroke="${orange}" stroke-dasharray="4 3" stroke-width="2"/>`+
    series(20,i=>line(x(i),80,x(i),i%2?94:106)+ (i%2?'':label(x(i),124,i*step,15)))+
    label(407,145,'cm',14)+
    layer('first',0,highlight(x(0),124,0)+highlight(x(2),124,2*step)+
      count(2,i=>line(x(i)+2,90,x(i+1)-2,90,7,teal)+badge(x(i+.5),67,i+1)))+
    layer('pointer',start*step,marker(start,17)+trace+marker(tick,span<3?51:17));
}
function angle({tick}) {
  const p=(i,r)=>polar(220,215,r,i*5);
  function sweep(name,from,to) {
    const arc=from?`<path data-sweep="1" pathLength="1" d="M345 215 A125 125 0 0 0 ${p(from,125).join(' ')}" fill="none" stroke="${teal}" stroke-width="5" stroke-linecap="round"/>`:'';
    return layer(name,from*5,arc+highlight(...p(from,158),from*5)+
      (name==='first'?highlight(...p(to,158),to*5):'')+
      count(to-from,i=>line(...p(from+i+.12,190),...p(from+i+.88,190),8,'#ec9317')+
        badge(...p(from+i+.5,208),i+1)));
  }
  return `<path d="M18 215A202 202 0 0 1 422 215Z" fill="#e6f6f3" stroke="${teal}" stroke-width="3"/>
    <path d="M220 215h80A80 80 0 0 0 ${p(tick,80).join(' ')}Z" fill="#ffd38d" stroke="${orange}" stroke-width="2"/>`+
    series(36,i=>line(...p(i,200),...p(i,i%2?190:181),i%2?1.5:2.4))+
    line(220,215,429,215,4,orange)+line(220,215,...p(tick,211),3,orange)+
    '<g stroke="#e6f6f3" stroke-width="4" paint-order="stroke">'+series(36,i=>i%2?'':label(...p(i,158),i*5,14))+'</g>'+
    '<circle cx="220" cy="215" r="5" fill="#183e51"/>'+
    sweep('first',0,2)+sweep('pointer',Math.max(0,Math.floor((tick-1)/2)*2),tick);
}
export function instrument(question,spec,name) {
  const {tool}=question;
  const escUnit = [spec.unit,'kg','L','mm','m'].includes(question.unit)?question.unit:spec.unit;
  const [w,h]=({scale:[400,345],ruler:[440,168],angle:[440,240],jug:[400,310],thermometer:[400,350]})[tool];
  const draw=({scale,ruler,angle,jug:vertical,thermometer:vertical})[tool];
  return `<svg data-output="${escUnit}" data-division="${question.step}" class="mathtool instrument" viewBox="0 0 ${w} ${h}" role="img" aria-label="${name}">${draw(question,spec.ticks)}</svg>`;
}
