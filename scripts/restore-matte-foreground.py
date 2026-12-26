"""Recover definite, source-colored foreground missed by semantic alpha."""
import argparse,hashlib,json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

p=argparse.ArgumentParser();p.add_argument('slug');p.add_argument('--input',default='connected-marked-v1');a=p.parse_args()
d=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')/a.slug
src=d/a.input;meta=json.loads((src/'report.json').read_text());w=meta['sourceGeometry']['width'];h=meta['sourceGeometry']['height']
if hashlib.sha256((d/'original.mp4').read_bytes()).hexdigest()!=meta['sourceSha256'] or not meta['complete']:raise ValueError('wrong source')
dest=d/'recovered-marked-v2';dest.mkdir(exist_ok=True)
ff=subprocess.Popen(['ffmpeg','-v','error','-i',str(d/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE);records=[]
for item in meta['records']:
 raw=ff.stdout.read(w*h*3)
 if len(raw)!=w*h*3:raise ValueError('bad video')
 rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3);f=rgb.astype(np.float32);bg=np.median(np.stack([rgb[2,2],rgb[2,-3],rgb[-3,2],rgb[-3,-3]]),axis=0)
 dist=np.linalg.norm(f-bg,axis=2);matte=np.array(Image.open(src/item['file']).convert('RGBA'));alpha=matte[:,:,3]
 # Only colors far beyond the measured source backdrop qualify.  A distance
 # transform prevents unrelated compression noise from becoming a new sprite.
 near=ndimage.distance_transform_edt(alpha<200)<=20
 sure=(dist>=85)&near&(alpha<128)
 # Bring back highly distinctive source pixels, with a soft transition for the
 # less distinct pixels. Original RGB is restored rather than zeroed cutout RGB.
 coverage=np.clip((dist-60)/45,0,1); replacement=np.rint(coverage*255).astype(np.uint8)
 changed=sure&(replacement>alpha);matte[:,:,:3][changed]=rgb[changed];alpha[changed]=replacement[changed];matte[:,:,3]=alpha
 Image.fromarray(matte).save(dest/item['file']);records.append({**item,'recoveredPixels':int(changed.sum())})
ff.stdout.close()
if ff.wait()!=0:raise ValueError('decode failure')
report={**meta,'method':meta.get('method','')+' plus measured-source foreground recovery','records':records,'complete':len(records)==meta['decodedFrames']}
(dest/'report.json').write_text(json.dumps(report,indent=2));print(a.slug,len(records),'frames',sum(x['recoveredPixels'] for x in records),'recovered')
