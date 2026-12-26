"""Trace the annotated side-view arm gap without keying the white hand spike."""
import json,subprocess
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage
d=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/lucario-attempt-1');base=d/'connected-marked-v1';meta=json.loads((base/'report.json').read_text());out=d/'side-traced-v3';out.mkdir(exist_ok=True)
wide=set(range(12,15))|set(range(36,39))|set(range(60,63))|set(range(84,87))
narrow=set(range(21,24))|set(range(45,48))|set(range(69,72))|set(range(93,96));active=wide|narrow;w,h=1284,716
ff=subprocess.Popen(['ffmpeg','-v','error','-i',str(d/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE);records=[];thumb=[]
for rec in meta['records']:
 raw=ff.stdout.read(w*h*3)
 if len(raw)!=w*h*3:raise ValueError('bad video')
 rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3);result=np.array(Image.open(base/rec['file']).convert('RGBA'));n=rec['frame'];mask=np.zeros((h,w),bool)
 if n in active:
  x1,y1,x2,y2=1050,300,1115,425;a=rgb[y1:y2,x1:x2].astype(np.int16);mn=a.min(2);mx=a.max(2)
  labels,k=ndimage.label((mn>100)&(mx<205)&((mx-mn)<40),np.ones((3,3)));seed=(1080,350) if n in wide else (1094,345);choice=int(labels[seed[1]-y1,seed[0]-x1])
  if not choice:raise RuntimeError(f'gap seed missing at frame {n}')
  field=labels==choice; mask[y1:y2,x1:x2]=field;result[:,:,3][mask]=0
 Image.fromarray(result).save(out/rec['file']);records.append({**rec,'tracedPixels':int(mask.sum())})
 crop=rgb[290:435,1040:1120].copy();sel=mask[290:435,1040:1120];crop[sel]=(crop[sel]*.35+np.array([255,15,60])*.65).astype(np.uint8);thumb.append(Image.fromarray(crop).resize((160,220)))
ff.stdout.close()
if ff.wait()!=0:raise RuntimeError('decode failure')
for start in range(0,len(records),24):
 sub=records[start:start+24];s=Image.new('RGB',(960,245*((len(sub)+5)//6)),'#101b22');draw=ImageDraw.Draw(s)
 for i,r in enumerate(sub):
  x=i%6*160;y=i//6*245;draw.text((x+3,y+3),f"{r['frame']}: {r['tracedPixels']}",fill='white');s.paste(thumb[r['frame']],(x,y+22))
 s.save(out/f'trace-{start:03}-{start+len(sub)-1:03}.png')
(out/'report.json').write_text(json.dumps({**meta,'method':'semantic and connected matte with frame-specific side-gap tracing','records':records,'complete':len(records)==meta['decodedFrames']},indent=2));print('traced',sum(x['tracedPixels'] for x in records),'pixels')
