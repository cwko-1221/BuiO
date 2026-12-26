"""Refine the latest user-marked gaps from source RGB without changing other pixels."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

slug=sys.argv[1]
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')/slug
stage={'sylveon-autonomous-batch2-v1':'recovered-marked-v2','dragonite-attempt-1':'claws-restored-v3'}[slug]
base=root/stage; out=root/'user-new-gaps-v4';out.mkdir(exist_ok=True)
cfg=json.loads(Path('scripts/pokemon-matte-regions.json').read_text())[slug]
regions=[r for r in cfg['reviewedBackgroundRegions'] if r['name'].startswith('user-new-')]
report=json.loads((base/'report.json').read_text());w,h=cfg['width'],cfg['height']
proc=subprocess.Popen(['ffmpeg','-v','error','-i',str(root/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
records=[]
for rec in report['records']:
    raw=proc.stdout.read(w*h*3)
    if len(raw)!=w*h*3: raise RuntimeError('incomplete source')
    rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3); arr=np.array(Image.open(base/rec['file']).convert('RGBA')); changed=0
    bg=np.median(np.array([rgb[2,2],rgb[2,-3],rgb[-3,2],rgb[-3,-3]]),axis=0)
    for reg in regions:
        x1,y1,x2,y2=reg['bounds']; c=rgb[y1:y2+1,x1:x2+1].astype(float); p=arr[y1:y2+1,x1:x2+1]
        dist=np.linalg.norm(c-bg,axis=2); chroma=c.max(axis=2)-c.min(axis=2)
        core=(dist<36)&(chroma<20)
        labels,n=ndimage.label(core,np.ones((3,3))); sizes=np.bincount(labels.ravel()); keep=sizes>=6;keep[0]=False; core=keep[labels]
        # Only source colors close to the measured backdrop are affected.
        old=p[:,:,3].copy();p[:,:,3][core]=0;changed+=int(np.count_nonzero(old!=p[:,:,3]))
    if slug=='dragonite-attempt-1':
        # The old semantic mask already erased parts of the opposite white claws.
        # Restore bright source pixels connected to their warm claw interiors.
        x1,y1,x2,y2=90,375,165,450; c=rgb[y1:y2,x1:x2].astype(np.int16);r,g,b=c[:,:,0],c[:,:,1],c[:,:,2]
        warm=(r>140)&(r-b>8)&(g-b>2); seed=(r>205)&(g>190)&(b>180)
        labels,n=ndimage.label(warm,np.ones((3,3)));ids=np.unique(labels[seed]);ids=ids[ids!=0]
        target=ndimage.binary_fill_holes(np.isin(labels,ids)&warm)
        target |= ndimage.binary_dilation(seed,iterations=3)&(r>185)&(g>175)&(b>165)
        patch=arr[y1:y2,x1:x2]; restore=target&(patch[:,:,3]<245)
        patch[:,:,:3][restore]=rgb[y1:y2,x1:x2][restore];patch[:,:,3][restore]=255
    Image.fromarray(arr).save(out/rec['file']);records.append({**rec,'userNewGapPixels':changed})
proc.stdout.close()
if proc.wait()!=0 or len(records)!=report['decodedFrames']:raise RuntimeError('incomplete frames')
(out/'report.json').write_text(json.dumps({**report,'records':records,'complete':True,'method':'previous reviewed matte plus user-marked local source background'},indent=2))
print(slug,len(records),sum(r['userNewGapPixels'] for r in records))
