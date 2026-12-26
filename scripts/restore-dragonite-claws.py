"""Restore source-colored claws while leaving the annotated arm gap clear."""
import json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage
d=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/dragonite-attempt-1');base=d/'recovered-marked-v2';meta=json.loads((base/'report.json').read_text());out=d/'claws-restored-v3';out.mkdir(exist_ok=True);w,h=1280,720
ff=subprocess.Popen(['ffmpeg','-v','error','-i',str(d/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE);records=[];thumb=[]
for rec in meta['records']:
 raw=ff.stdout.read(w*h*3)
 if len(raw)!=w*h*3:raise RuntimeError('bad decode')
 rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3);rgba=np.array(Image.open(base/rec['file']).convert('RGBA'));x1,y1,x2,y2=320,385,390,448;c=rgb[y1:y2,x1:x2].astype(np.int16);r,g,b=c[:,:,0],c[:,:,1],c[:,:,2]
 warm=(r>140)&(r-b>8)&(g-b>2);seed=(r>205)&(g>190)&(b>180);labels,k=ndimage.label(warm,np.ones((3,3)));ids=np.unique(labels[seed]);ids=ids[ids!=0];target=ndimage.binary_fill_holes(np.isin(labels,ids)&warm)
 # Some pale claw highlights are nearly neutral, so warm-color tests miss them.
 # Recover only bright pixels adjacent to a confirmed claw, never the grey backdrop.
 target |= ndimage.binary_dilation(seed, iterations=3)&(r>185)&(g>175)&(b>165)
 patch=rgba[y1:y2,x1:x2];changed=target&(patch[:,:,3]<245);patch[:,:,:3][changed]=rgb[y1:y2,x1:x2][changed];patch[:,:,3][changed]=255
 Image.fromarray(rgba).save(out/rec['file']);records.append({**rec,'recoveredClawPixels':int(changed.sum())})
 z=Image.new('RGBA',(x2-x1,y2-y1),'#743a79');z.alpha_composite(Image.fromarray(patch));thumb.append(z.resize((210,189),Image.Resampling.NEAREST).convert('RGB'))
ff.stdout.close()
if ff.wait()!=0:raise RuntimeError('bad decode')
for start in range(0,len(records),24):
 sub=records[start:start+24];s=Image.new('RGB',(1260,215*((len(sub)+5)//6)),'#101b22');draw=ImageDraw.Draw(s)
 for i,r in enumerate(sub):
  x=i%6*210;y=i//6*215;draw.text((x+3,y+3),f"frame {r['frame']} recovered {r['recoveredClawPixels']}",fill='white');s.paste(thumb[r['frame']],(x,y+22))
 s.save(out/f'claws-{start:03}-{start+len(sub)-1:03}.png')
(out/'report.json').write_text(json.dumps({**meta,'method':meta.get('method','')+' plus source-colored claw recovery','records':records,'complete':len(records)==meta['decodedFrames']},indent=2));print('restored',sum(x['recoveredClawPixels'] for x in records),'pixels')
