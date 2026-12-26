"""Refine annotated pockets using source-connected components supported by matte.

Never acts outside user-marked anatomical regions. A gray component is eligible
only when the pre-existing semantic matte independently recognizes most of that
same component as transparent. Keep original semantic RGB at all other pixels.
"""
import argparse, hashlib, json, subprocess
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

p=argparse.ArgumentParser();p.add_argument('slugs',nargs='+');a=p.parse_args()
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')
cfg=json.loads(Path('scripts/pokemon-matte-regions.json').read_text())
for slug in a.slugs:
 d=root/slug; base=d/'segmented-fullframe-v1'; meta=json.loads((base/'report.json').read_text()); conf=cfg[slug]; w,h=conf['width'],conf['height']
 if not meta['complete'] or hashlib.sha256((d/'original.mp4').read_bytes()).hexdigest()!=meta['sourceSha256']: raise ValueError('wrong input')
 output=d/'connected-marked-v1';output.mkdir(exist_ok=True); allowed=np.zeros((h,w),bool)
 for region in conf['reviewedBackgroundRegions']:
  x1,y1,x2,y2=region['bounds'];allowed[y1:y2+1,x1:x2+1]=True
 ff=subprocess.Popen(['ffmpeg','-v','error','-i',str(d/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
 records=[]
 for item in meta['records']:
  raw=ff.stdout.read(w*h*3)
  if len(raw)!=w*h*3:raise ValueError('incomplete source')
  rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3); f=rgb.astype(np.float32); bg=np.median(np.stack([rgb[2,2],rgb[2,-3],rgb[-3,2],rgb[-3,-3]]),axis=0)
  distance=np.linalg.norm(f-bg,axis=2); chroma=f.max(axis=2)-f.min(axis=2)
  neutral=(distance<24)&(chroma<18); labels,n=ndimage.label(neutral,np.ones((3,3),np.uint8)); sizes=np.bincount(labels.ravel())
  segmented=np.array(Image.open(base/item['file']).convert('RGBA')); alpha=segmented[:,:,3].copy()
  transparent=np.bincount(labels.ravel(),weights=(alpha<16).ravel(),minlength=len(sizes)); supported=(sizes>=20)&(transparent>=12)&(transparent/np.maximum(sizes,1)>=0.7);supported[0]=False
  eligible=allowed & supported[labels] & neutral
  # Limit edits to core background; leave uncertain edge colors to the model.
  opacity=np.maximum(np.clip((chroma-7)/11,0,1),np.clip((distance-12)/12,0,1))
  new=np.rint(opacity*255).astype(np.uint8); new=np.minimum(new,alpha)
  changes=eligible&(new<alpha); alpha[eligible]=new[eligible]; segmented[:,:,3]=alpha
  Image.fromarray(segmented).save(output/item['file'])
  records.append({'frame':item['frame'],'file':item['file'],'changedPixels':int(changes.sum()),'outsideRegionChanges':int((changes&~allowed).sum())})
 ff.stdout.close()
 if ff.wait()!=0:raise ValueError('decode failure')
 report={**meta,'method':'source background connected to independently transparent pixels, limited to marked regions','records':records,'regions':conf['reviewedBackgroundRegions'],'complete':len(records)==meta['decodedFrames']}
 (output/'report.json').write_text(json.dumps(report,indent=2))
 print(slug,len(records),'frames',sum(x['changedPixels'] for x in records),'changed',flush=True)
