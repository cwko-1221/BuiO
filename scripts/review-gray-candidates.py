import argparse,json,subprocess,io
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage
p=argparse.ArgumentParser();p.add_argument('slug');p.add_argument('--stage',default='refined-fullframe-v2');p.add_argument('--frame',type=int,default=0);args=p.parse_args()
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video');folder=root/args.slug
source=Image.open(io.BytesIO(subprocess.check_output(['ffmpeg','-v','error','-i',str(folder/'original.mp4'),'-vf',f'select=eq(n\\,{args.frame})','-frames:v','1','-f','image2pipe','-vcodec','png','-']))).convert('RGB')
rgb=np.asarray(source).astype(float);cutout=Image.open(folder/args.stage/f'frame-{args.frame:04d}.png').convert('RGBA');alpha=np.asarray(cutout.getchannel('A'))
bg=np.median(np.array([rgb[2,2],rgb[2,-3],rgb[-3,2],rgb[-3,-3]]),axis=0)
mask=(alpha>8)&((rgb.max(2)-rgb.min(2))<22)&(np.linalg.norm(rgb-bg,axis=2)<38)
labels,n=ndimage.label(mask);sizes=np.bincount(labels.ravel());records=[]
overlay=Image.new('RGBA',source.size,'#684078');overlay.alpha_composite(cutout);d=ImageDraw.Draw(overlay)
for i,region in enumerate(ndimage.find_objects(labels),start=1):
    if region is None or sizes[i]<15:continue
    yy,xx=region;box=[xx.start,yy.start,xx.stop-1,yy.stop-1];records.append({'id':i,'pixels':int(sizes[i]),'bounds':box});d.rectangle(box,outline='#ff405d',width=2);d.text((box[0],box[1]-12),str(i),fill='white')
out=root/'browser-qa/gray-candidates';out.mkdir(exist_ok=True);stem=f'{args.slug}-{args.frame:04d}'
overlay.save(out/(stem+'.png'));(out/(stem+'.json')).write_text(json.dumps(records,indent=2));print(json.dumps(records))
