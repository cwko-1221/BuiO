import { WORLD, pathLength, pointAlongPath } from './content.js?v=20261202-art-review-2';

const THEMES = {
  starport: {
    lanes:['#64dcf5','#ffcc78'], core:'#9df6fd',
    shadow:'#112031', rim:'#668090', base:'#263b4f', rail:'#a1bdce',
    gates:[[106,-12,65],[106,-12,-65]],
  },
  moonwood: {
    lanes:['#c9ed87','#69e9c4','#d6a8ff'], core:'#dbffb9',
    rail:'#98a18a',
    gates:[[106,-12,66],[106,-12,-68],[193,77,33]],
  },
  embercore: {
    lanes:['#c1e8e8','#ff966c'], core:'#c8f8ff',
    shadow:'#291a1b', rim:'#9c6b50', base:'#3d2b27', rail:'#f2ae73',
    gates:[[106,-12,65],[82,-75,-5]],
  },
};

export function battlefieldGates(map) {
  const theme = THEMES[map.id];
  return map.paths.map((path, index) => {
    const [distance,offsetX,offsetY] = theme.gates[index];
    const pose = pointAlongPath(path, distance);
    return {
      ...pose,
      color:theme.lanes[index],
      label:String.fromCharCode(65 + index),
      labelX:pose.x + offsetX,
      labelY:pose.y + offsetY,
    };
  });
}

function trace(context, paths) {
  context.beginPath();
  for (const [start,...points] of paths) {
    context.moveTo(...start);
    for (const point of points) context.lineTo(...point);
  }
}

function stroke(context, paths, width, color, opacity = 1) {
  context.globalAlpha = opacity;
  context.strokeStyle = color;
  context.lineWidth = width;
  trace(context, paths);
  context.stroke();
  context.globalAlpha = 1;
}

function rails(path, offset) {
  return path.map(([x,y], index) => {
    const [ax,ay] = path[Math.max(0, index - 1)];
    const [bx,by] = path[Math.min(index + 1, path.length - 1)];
    const angle = Math.atan2(by - ay, bx - ax);
    return [x - Math.sin(angle) * offset, y + Math.cos(angle) * offset];
  });
}

function polygon(context, points, fill, edge) {
  trace(context, [points]);
  context.closePath();
  context.fillStyle = fill;
  context.fill();
  if (edge) {
    context.strokeStyle = edge;
    context.lineWidth = 1.5;
    context.stroke();
  }
}

function fixture(context, atlas, column, row, x, y, size) {
  const cell = atlas.width / 3;
  context.drawImage(atlas, column * cell, row * cell, cell, cell, x - size / 2, y - size / 2, size, size);
}

function materialPattern(context, atlas, column) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 144;
  const cell = atlas.width / 3;
  tile.getContext('2d').drawImage(atlas, column * cell, cell * 2, cell, cell, 0, 0, tile.width, tile.height);
  return context.createPattern(tile, 'repeat');
}

// A seeded stream keeps the scene dressing stable between a preview and combat.
function variation(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function drawTrail(context, path, atlas, earth, lane, color) {
  const length = pathLength(path);
  const samples = [];
  const last = length - .001;
  for (let d = 0; d < last; d += 5) samples.push({...pointAlongPath(path,d), d});
  samples.push({...pointAlongPath(path,last), d:last});
  function edge(sample, side, radius) {
    const phase = lane * 2.7 + side * 5;
    const width = radius * (1 + .13 * Math.sin(sample.d / 37 + phase)
      + .10 * Math.sin(sample.d / 12 + phase) + .048 * Math.sin(sample.d / 4.3 - phase));
    return [sample.x - side * width * Math.sin(sample.angle), sample.y + side * width * Math.cos(sample.angle)];
  }
  function ground(radius, fill, opacity) {
    const left = samples.map(sample => edge(sample,-1,radius));
    const right = samples.map(sample => edge(sample,1,radius)).reverse();
    context.globalAlpha = opacity;
    polygon(context,left.concat(right),fill);
  }
  // Several low-opacity shoulders let the clearing's grass and slabs show
  // through the damp soil at the transition, with exposed loam in the centre.
  ground(33,'#516346',.16);
  ground(30,earth,.15);
  ground(27,earth,.22);
  ground(24,earth,.35);
  ground(20,earth,.49);
  ground(17,earth,.65);
  ground(14,'#aaa58c',.11);
  context.globalAlpha = 1;

  const random = variation(901 + lane * 33);
  for (let d = 42; d < length - 35; d += 46 + random() * 76) {
    const pose = pointAlongPath(path,d);
    const side = random() > .5 ? 1 : -1;
    context.save();
    context.translate(pose.x,pose.y);
    context.rotate(pose.angle);
    context.scale(1,side);
    context.translate(0,22 + random() * 4);
    context.rotate(random() * .55 - .28);
    // Roots taper into the worn shoulder. Occasional exposed stones anchor turns.
    const root = new Path2D();
    root.moveTo(-17,7);
    root.bezierCurveTo(-10,3,-8,8,-3,3);
    root.bezierCurveTo(1,-1,9,-4,12,-9);
    root.bezierCurveTo(5,-4,0,-4,-5,0);
    root.bezierCurveTo(-8,3,-14,2,-17,7);
    context.fillStyle = '#524f33';
    context.fill(root);
    context.strokeStyle = '#8a8a67';
    context.lineWidth = .7;
    context.stroke(root);
    if(random() > .67) {
      context.translate(7,5);
      context.rotate(-.8 + random());
      for(let i=0;i<5;i++) {
        context.rotate(.39);
        polygon(context,[[0,0],[3,-5],[2,-10],[0,-6]],i%2 ? '#686d40' : '#858858');
      }
    }
    context.restore();
  }

  for(let d=160; d<length-80; d+=265) {
    const pose=pointAlongPath(path,d);
    context.save();
    context.translate(pose.x,pose.y);
    context.rotate(pose.angle);
    // The right-facing rune sits off-centre on one low waystone.
    fixture(context,atlas,1,0,0,8,23);
    polygon(context,[[-2,4],[0,4],[5,8],[0,12],[-2,12],[2,8]],color);
    context.restore();
  }
}

function deckDetails(context, path, color, material, lane) {
  const length = pathLength(path);
  const belt = material === 'belt';
  const walkway = material === 'walkway';
  const random = variation(lane * 89 + 640);
  const spacing = belt ? 13 : walkway ? 65 : 52;
  for(let d=20; d<length-17; d+=spacing) {
    const {x,y,angle} = pointAlongPath(path,d);
    context.save();
    context.translate(x,y);
    context.rotate(angle);
    if(belt) {
      const roller=context.createLinearGradient(-3,0,4,0);
      roller.addColorStop(0,'#201b1b');
      roller.addColorStop(.35,'#726454');
      roller.addColorStop(.5,'#ada28f');
      roller.addColorStop(.63,'#64564d');
      roller.addColorStop(1,'#2c2629');
      context.fillStyle=roller;
      context.fillRect(-3,-16,7,32);
    } else {
      context.fillStyle='#1b2b337e';
      context.fillRect(-1,-17,2,34);
      context.fillStyle='#aab7b98c';
      context.fillRect(1,-17,1,34);
      context.fillStyle='#b0b9ad8a';
      context.fillRect(4,-14,1.8,1.8);
      context.fillRect(-5,13,1.8,1.8);
      if(random()>.5) {
        context.fillStyle='#d5e4d840';
        context.fillRect(5,-11+random()*14,2+random()*8,.8);
      }
    }
    context.restore();
  }
  for(let d=135;d<length-38;d+=belt?188:182) {
    const {x,y,angle}=pointAlongPath(path,d);
    context.save();
    context.translate(x,y);
    context.rotate(angle);
    context.globalAlpha=.78;
    // Small stencilled chevrons leave room for the silhouette of a moving unit.
    polygon(context,[[-8,-5],[-3,-5],[3,0],[-3,5],[-8,5],[-2,0]],color);
    if(lane === 1 || belt) polygon(context,[[1,-5],[6,-5],[12,0],[6,5],[1,5],[7,0]],color);
    context.restore();
  }
}

function drawGate(context, gate, theme, column, atlas) {
  const {x,y,angle,color} = gate;
  context.save();
  context.translate(x,y);
  context.rotate(angle);
  if(column === 1) {
    fixture(context,atlas,1,0,0,-28,37);
    fixture(context,atlas,1,0,-5,29,27);
    polygon(context,[[-4,-34],[-1,-34],[6,-28],[-1,-22],[-4,-22],[2,-28]],color);
    polygon(context,[[-8,25],[-5,25],[-1,29],[-5,33],[-8,33],[-4,29]],color);
    context.strokeStyle=color;
    context.lineWidth=1.6;
    context.globalAlpha=.8;
    context.beginPath();
    context.moveTo(-5,-19);
    context.quadraticCurveTo(10,0,-5,19);
    context.stroke();
  } else {
    for(const side of [-1,1]) {
      context.save();
      context.scale(1,side);
      const steel=context.createLinearGradient(0,19,0,39);
      steel.addColorStop(0,theme.rim);
      steel.addColorStop(.32,theme.base);
      steel.addColorStop(.62,theme.rail);
      steel.addColorStop(.75,theme.base);
      steel.addColorStop(1,theme.shadow);
      polygon(context,[[-24,21],[17,21],[25,28],[21,36],[-23,36],[-29,28]],steel);
      context.fillStyle='#15222a';
      context.fillRect(-16,23,29,5);
      context.fillStyle=color;
      context.fillRect(-14,24,15,2.5);
      context.fillRect(4,24,6,2.5);
      context.restore();
    }
    stroke(context,[[[-12,-17],[-12,17]]],1.6,color,.63);
  }
  context.restore();
}

function drawObjective(context, atlas, column, approach, theme) {
  const [[x,y],[coreX,coreY]] = approach;
  context.save();
  context.translate(x,y);
  context.rotate(Math.atan2(coreY-y,coreX-x));
  context.shadowColor='#101415a6';
  context.shadowBlur=3;
  context.shadowOffsetY=2;
  fixture(context,atlas,column,0,0,0,column === 1 ? 58 : 74);
  context.restore();

  context.save();
  context.translate(coreX,coreY);
  const glow=context.createRadialGradient(0,0,15,0,0,66);
  glow.addColorStop(0,theme.core+'75');
  glow.addColorStop(.66,theme.core+'22');
  glow.addColorStop(1,theme.core+'00');
  context.fillStyle=glow;
  context.fillRect(-66,-66,132,132);
  context.shadowColor='#111a1de0';
  context.shadowBlur=6;
  context.shadowOffsetX=3;
  context.shadowOffsetY=5;
  fixture(context,atlas,column,1,0,-4,103);
  context.restore();
}

function markLandmark(context, {x,y,w,h}, color) {
  const corners = [[x,y,1,1],[x+w,y,-1,1],[x,y+h,1,-1],[x+w,y+h,-1,-1]];
  const marks = corners.map(([cx,cy,horizontal,vertical]) => [[cx+horizontal*13,cy],[cx,cy],[cx,cy+vertical*13]]);
  stroke(context, marks, 3, '#101921', .7);
  stroke(context, marks, 1.3, color, .55);
}

export function drawBattlefield(context, map, gates, atlas) {
  const theme = THEMES[map.id];
  const lanes = map.paths.map(path => path.slice(0,-1));
  const approach = map.paths[0].slice(-2);
  const paths = [...lanes, approach];
  const {pathWidth} = WORLD;
  const forest = map.id === 'moonwood';
  const foundry = map.id === 'embercore';
  const column = forest ? 1 : foundry ? 2 : 0;
  context.lineCap = 'round';
  context.lineJoin = 'round';

  if(forest) {
    const earth = materialPattern(context,atlas,1);
    paths.forEach((path,index) => drawTrail(context,path,atlas,earth,index,gates[index]?.color || theme.core));
  } else {
    if(foundry) {
      const shade = context.createRadialGradient(605,327,24,605,327,124);
      shade.addColorStop(0,'#3026298c');
      shade.addColorStop(.58,'#30262951');
      shade.addColorStop(1,'#30262900');
      context.fillStyle = shade;
      context.fillRect(481,203,248,248);
    }
    context.save();
    context.shadowColor = theme.shadow;
    context.shadowBlur = 5;
    context.shadowOffsetY = 3;
    stroke(context,paths,pathWidth+4,theme.shadow,.86);
    context.restore();
    stroke(context,paths,pathWidth+1,theme.rim,.84);
    stroke(context,paths,pathWidth-3,theme.base,.96);
    const metal = materialPattern(context,atlas,0);
    const grating = foundry ? materialPattern(context,atlas,2) : null;
    paths.forEach((path,index) => {
      const material = foundry ? (index===1 ? 'belt' : 'walkway') : 'deck';
      const color = gates[index]?.color || theme.core;
      stroke(context,[path],pathWidth-7,material === 'belt' ? grating : metal,.88);
      if(material === 'walkway') stroke(context,[path],pathWidth-8,'#547080',.29);
      if(material === 'belt') stroke(context,[path],pathWidth-8,'#462e20',.18);
      const edges = [rails(path,-pathWidth*.43),rails(path,pathWidth*.43)];
      stroke(context,edges,2.3,theme.shadow,.81);
      // A uses long horizontal strips, B uses paired short lamps.
      context.setLineDash(index === 1 ? [7,4,7,32] : [21,29]);
      stroke(context,edges,material === 'belt' ? 2.8 : 2.1,color,material === 'deck' ? .60 : .80);
      context.setLineDash([]);
      deckDetails(context,path,color,material,index);
    });
    if(foundry) {
      const reflected = context.createRadialGradient(605,327,36,605,327,250);
      reflected.addColorStop(0,'#ff9e47a0');
      reflected.addColorStop(.6,'#ed95613d');
      reflected.addColorStop(1,'#ed956100');
      stroke(context,paths,pathWidth-3,reflected);
    }
  }
  for (const zone of map.noBuild) if(zone.marked!==false) markLandmark(context,zone,theme.rail);
  for (const gate of gates) drawGate(context,gate,theme,column,atlas);
  drawObjective(context,atlas,column,approach,theme);
}
