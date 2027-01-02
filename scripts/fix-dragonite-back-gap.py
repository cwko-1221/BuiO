"""Remove the user-identified pale source-background wedge above Dragonite's tail."""
import json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage

root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/dragonite-attempt-1')
base=root/'user-new-gaps-v4';out=root/'back-gap-v5';out.mkdir(exist_ok=True)
report=json.loads((base/'report.json').read_text()); w,h=1280,720
proc=subprocess.Popen(['ffmpeg','-v','error','-i',str(root/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
records=[]; thumbs=[]
for rec in report['records']:
 raw=proc.stdout.read(w*h*3)
 if len(raw)!=w*h*3:raise RuntimeError('incomplete video')
 rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3);arr=np.array(Image.open(base/rec['file']).convert('RGBA'))
 x1,y1,x2,y2=710,348,756,406;c=rgb[y1:y2,x1:x2].astype(np.int16);r,g,b=c[:,:,0],c[:,:,1],c[:,:,2]
 # The enclosed wedge is pale pink-grey, unlike the warmer orange body.
 # Its dark outlines and adjoining tail remain outside this connected color core.
 candidate=(b>108)&(g>118)&(r>120)&((r-b)<58)&((g-b)<35)
 labels,n=ndimage.label(candidate,np.ones((3,3)));sizes=np.bincount(labels.ravel());keep=sizes>=4;keep[0]=False;target=keep[labels]
 patch=arr[y1:y2,x1:x2];changed=int(np.count_nonzero(target&(patch[:,:,3]>0)));patch[:,:,3][target]=0
 Image.fromarray(arr).save(out/rec['file']);records.append({**rec,'backGapPixels':changed})
 z=Image.new('RGBA',(x2-x1,y2-y1),'#743a79');z.alpha_composite(Image.fromarray(patch));thumbs.append(z.resize((184,232),Image.Resampling.NEAREST).convert('RGB'))
proc.stdout.close()
if proc.wait()!=0 or len(records)!=report['decodedFrames']:raise RuntimeError('incomplete frames')
for start in range(0,len(records),24):
 sub=records[start:start+24];sheet=Image.new('RGB',(1104,255*((len(sub)+5)//6)),'#101b22');d=ImageDraw.Draw(sheet)
 for i,rec in enumerate(sub):
  x=i%6*184;y=i//6*255;d.text((x+3,y+3),f"frame {rec['frame']} removed {rec['backGapPixels']}",fill='white');sheet.paste(thumbs[rec['frame']],(x,y+20))
 sheet.save(out/f'back-gap-{start:03}-{start+len(sub)-1:03}.png')
(out/'report.json').write_text(json.dumps({**report,'records':records,'complete':True,'method':'user-reviewed pale background wedge'},indent=2))
print(len(records),'frames',sum(r['backGapPixels'] for r in records),'pixels')
