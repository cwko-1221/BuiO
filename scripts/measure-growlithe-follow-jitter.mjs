import {chromium} from 'playwright';
const b=await chromium.launch({headless:true}),p=await b.newPage({viewport:{width:960,height:600}});
try{
await p.goto('http://127.0.0.1:3188/pokemon-rpg/preview?world-trial=premium-crossing-v1&pokemon-trial=growlithe-nano-kling-v3',{waitUntil:'networkidle'});
await p.getByTestId('continue-game-btn').click();await p.getByTestId('overworld-hud').waitFor();
await p.evaluate(()=>{let r=window.__POKEMON_RPG__.renderer;window.__trailSamples=[];let old=r._drawFollowerPokemon;r._drawFollowerPokemon=function(c,m,pos,moving,t,i){let g=window.__POKEMON_RPG__;if(i===0)window.__trailSamples.push({t,x:pos.x,z:pos.z,dir:pos.facing,moving,px:g.save.position.x,pz:g.save.position.z,camx:this.camPx.x,camy:this.camPx.y,walk:this.walkDistance});return old.call(this,c,m,pos,moving,t,i)}});
await p.waitForTimeout(450);await p.keyboard.down('d');await p.waitForTimeout(3000);await p.keyboard.up('d');await p.waitForTimeout(400);
let data=await p.evaluate(()=>window.__trailSamples);let moving=data.filter((x,i)=>x.moving&&i>0),dist=moving.map((x,i)=>i?Math.hypot((x.x-moving[i-1].x)*58,(x.z-moving[i-1].z)*48):0),zeros=dist.filter(d=>d<0.00001).length,jumps=dist.filter(d=>d>2).length;
console.log(JSON.stringify({samples:data.length,moving:moving.length,zeroFrameCount:zeros,jumpOver2px:jumps,max:Math.max(...dist),firstMoving:moving.slice(0,20)}));
}finally{await b.close()}
