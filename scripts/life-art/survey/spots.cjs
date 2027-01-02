const fs=require('fs'),S=__dirname,a=JSON.parse(fs.readFileSync(S+'/survey.json')),b=JSON.parse(fs.readFileSync(S+'/beach.json'));
const r=n=>Math.round(n*100)/100;let g=0;const kind=id=>id==='green-tree'?(g++%2?'t':'f'):id==='pine'?'p':id==='palm'?'c':'t';
const row=l=>'[\n'+l.map(v=>'  '+JSON.stringify(v)).join(',\n')+'\n]';
fs.writeFileSync('lib/coast-spots.mjs',`// Places in Moonbay for gathering, measured in the running town: a pet walked to each from the nearest path (December 2026).
// The saved state refers to these by number, so add at the end and never reorder once pupils have played.
// NOT USED YET: life-rules.mjs still imports island.mjs. These lists replace TREES, ROCKS, BEDS, LAMPS and the random spots there.

/** [kind, x, z, scale, standX, standZ]; f = bears fruit, t = leafy, p = pine, c = palm. */
export const TREES = ${row(a.trees.map(t=>[kind(t[0]),t[1],t[2],r(t[3]),t[4],t[5]]))};
/** [x, z, scale, standX, standZ] */
export const ROCKS = ${row(a.rocks.map(t=>[t[1],t[2],r(t[3]),t[4],t[5]]))};
/** Flowers to water: [x, z, standX, standZ] */
export const BEDS = ${row(a.beds.map(t=>[t[1],t[2],t[4],t[5]]))};
/** [x, z] */
export const LAMPS = ${row(a.lamps.map(t=>[t[1],t[2]]))};
/** Open grass a little off the paths, for fossils: [x, z] */
export const DIGS = ${row(a.digs)};
/** For weeds: [x, z] */
export const WEEDS = ${row(a.weeds)};
/** By the shore, for shells and bottles: [x, z, 1 when water is close enough to fish] */
export const BEACH = ${row(b.beach.map(t=>[t[0],t[1],t[2]]))};
`);
