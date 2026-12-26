"""Trace the marked moving lower coil gap, preserving the closed-gap poses."""
import json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage
d=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/gyarados-attempt-1');base=d/'refined-fullframe-v2';meta=json.loads((base/'report.json').read_text());out=d/'coil-traced-v3';out.mkdir(exist_ok=True)
frames=set(range(7,16))|set(range(30,40))|set(range(54,64))|set(range(77,88));w,h=1280,720
ff=subprocess.Popen(['ffmpeg','-v','error','-i',str(d/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE);records=[];sheets=[]
for rec in meta['records']:
 raw=ff.stdout.read(w*h*3)
 if len(raw)!=w*h*3:raise RuntimeError('bad decode')
 rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3);result=np.array(Image.open(base/rec['file']).convert('RGBA'));n=rec['frame'];removed=np.zeros((h,w),bool)
 if n in frames:
  x1,y1,x2,y2=450,518,525,555;area=rgb[y1:y2,x1:x2].astype(np.int16);mx=area.max(axis=2);mn=area.min(axis=2)
  # Near-neutral video colors bounded by dark line art; compression can tint
  # the gap beige/blue, so the original strict gray threshold is insufficient.
  cand=(mn>=108)&(mx<=194)&((mx-mn)<49);labels,count=ndimage.label(cand,np.ones((3,3),np.uint8));sizes=np.bincount(labels.ravel());sizes[0]=0
  if len(sizes)>1:
   # At the instant the gap starts opening a beige scale is larger than the
   # gap; its source color is similar, so select the reviewed gap seed rather
   # than the largest component for these four transition frames.
   choice=int(labels[527-y1,475-x1]) if n in {7,30,54,77} else int(np.argmax(sizes))
   component=(labels==choice)
   if sizes[choice]>=20:
    removed[y1:y2,x1:x2]=component;result[:,:,3][removed]=0
    # Recover a soft contour on the source pixels bordering the traced gap;
    # leave dark outlines and the nearby yellow scale intact.
    local=rgb[505:565,440:530].astype(np.float32); mask=removed[505:565,440:530]
    bg=np.median(np.stack([rgb[2,2],rgb[2,-3],rgb[-3,2],rgb[-3,-3]]),axis=0);dc=np.linalg.norm(local-bg,axis=2);chroma=local.max(2)-local.min(2)
    opaque=(np.asarray(Image.open(base/rec['file']).getchannel('A'))[505:565,440:530]>=240)&((dc>90)|(chroma>35))&~mask
    _,idx=ndimage.distance_transform_edt(~opaque,return_indices=True);nearest=local[idx[0],idx[1]];delta=nearest-bg
    coverage=np.clip(((local-bg)*delta).sum(2)/np.maximum((delta*delta).sum(2),1),0,1);error=np.linalg.norm(bg+coverage[:,:,None]*delta-local,axis=2)
    edge=(ndimage.distance_transform_edt(~mask)<=2)&~mask&(chroma<28)&(dc<85)&(error<9)&(coverage<.9)
    a=result[505:565,440:530,3];lower=np.rint(coverage*255).astype(np.uint8);hit=edge&(lower<a);a[hit]=lower[hit];result[505:565,440:530,:3][hit]=nearest[hit].astype(np.uint8)
 old=np.asarray(Image.open(base/rec['file']).getchannel('A')); diff=result[:,:,3]<old
 Image.fromarray(result).save(out/rec['file']);records.append({**rec,'tracedPixels':int(removed.sum()),'traceChangedPixels':int(diff.sum())})
 crop=rgb[505:565,440:530].copy();mask=removed[505:565,440:530];crop[mask]=(crop[mask]*.35+np.array([255,15,60])*.65).astype(np.uint8)
 im=Image.fromarray(crop).resize((270,180));sheets.append(im)
ff.stdout.close()
if ff.wait()!=0:raise RuntimeError('bad decode')
for start in range(0,len(records),24):
 sub=records[start:start+24];im=Image.new('RGB',(1080,205*((len(sub)+3)//4)),'#101b22');draw=ImageDraw.Draw(im)
 for i,r in enumerate(sub):
  x=i%4*270;y=i//4*205;draw.text((x+3,y+3),f"frame {r['frame']} traced {r['tracedPixels']}",fill='white');im.paste(sheets[r['frame']],(x,y+23))
 im.save(out/f'trace-{start:03}-{start+len(sub)-1:03}.png')
(out/'report.json').write_text(json.dumps({**meta,'method':'reviewed frame-specific source-color coil gap tracing','records':records,'complete':len(records)==meta['decodedFrames']},indent=2));print('traced',sum(x['tracedPixels'] for x in records),'pixels')
