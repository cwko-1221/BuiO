import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const name='growlithe-kling-flash-retry-v1', base='artifacts/pokemon-rpg-art-overhaul/pokemon-video/'+name+'/', source='pokemon-rpg-app/art-sources/overhaul/pokemon-video/'+name+'.original.mp4';
await fs.mkdir(base,{recursive:true});
await fs.copyFile(source,base+'original.mp4');
for (const [dir,panel,flip] of [['front',0,false],['back',1,false],['left',2,false],['right',2,true]]) {
  const filter=`crop=426:720:${panel*426}:0`+(flip?',hflip':'');
  const result=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',source,'-an','-vf',filter,'-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p',base+dir+'.mp4'],{encoding:'utf8'});
  if(result.status!==0)throw Error(result.stderr);
}
let html=await fs.readFile('artifacts/pokemon-rpg-art-overhaul/pokemon-video/bulbasaur-three-view-kling-flash-4s-v2/index.html','utf8');
html=html.replaceAll('妙蛙種子重做版','卡蒂狗影片').replaceAll('妙蛙種子','卡蒂狗').replaceAll('bulbasaur','growlithe').replaceAll('c3c281fd-1794-4e12-850e-6ba2eaeb3278','b14e8bcf-a1b5-4685-ada5-c4edd4f9a634').replace('保留原片背景，不加地板或地面線。','保留原片背景及模型生成的影子。正面視角偏三分之四，原片有黑色分隔線。');
html=html.replace(/"rootY":[0-9.]+/, '"rootY":550');
await fs.writeFile(base+'index.html',html);
await fs.writeFile(base+'provenance.json',JSON.stringify({model:'kling/kling-v4-flash',taskId:'b14e8bcf-a1b5-4685-ada5-c4edd4f9a634',source,reference:'existing Growlithe front three-quarter design; model inferred rear and side',originalView:'front is three-quarter; model rendered floor shadow and black dividers',userAccepted:false},null,2));
await fs.cp(base,'artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/'+name+'/',{recursive:true,force:true});
console.log(base);
