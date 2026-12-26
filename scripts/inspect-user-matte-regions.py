"""Inventory every marked gap across every decoded frame, without changing masks."""
import argparse, json, subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

parser=argparse.ArgumentParser(); parser.add_argument('--stage',default='segmented-fullframe-v1'); parser.add_argument('slugs',nargs='+'); args=parser.parse_args()
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')
config=json.loads(Path('scripts/pokemon-matte-regions.json').read_text(encoding='utf8'))
for slug in args.slugs:
    folder=root/slug; cfg=config[slug]; w,h=cfg['width'],cfg['height']
    base=folder/args.stage; metadata=json.loads((base/'report.json').read_text())
    target=folder/('marked-frame-audit' if args.stage=='segmented-fullframe-v1' else 'marked-frame-audit-'+args.stage); target.mkdir(exist_ok=True)
    regions=cfg['reviewedBackgroundRegions']; results=[[] for _ in regions]; thumbnails=[[] for _ in regions]
    ff=subprocess.Popen(['ffmpeg','-v','error','-i',str(folder/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    for rec in metadata['records']:
        raw=ff.stdout.read(w*h*3)
        if len(raw)!=w*h*3: raise ValueError('incomplete source decode')
        rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3); arr=np.asarray(Image.open(base/rec['file']).convert('RGBA')); a=arr[:,:,3]
        background=np.median(np.stack([rgb[2,2],rgb[2,-3],rgb[-3,2],rgb[-3,-3]]),axis=0)
        diff=np.linalg.norm(rgb.astype(np.float32)-background,axis=2); chroma=rgb.max(axis=2).astype(int)-rgb.min(axis=2).astype(int)
        suspect=(diff<18)&(chroma<16)&(a>=128)
        for i,region in enumerate(regions):
            x1,y1,x2,y2=region['bounds']; field=suspect[y1:y2+1,x1:x2+1]
            labels,n=ndimage.label(field); sizes=np.bincount(labels.ravel()); sizes[0]=0
            large=sizes>=20; mask=large[labels]; count=int(mask.sum()); largest=int(sizes.max())
            results[i].append({'frame':rec['frame'],'suspectPixels':count,'largest':largest})
            # Keep original and actual semantic output, so false positives can be reviewed.
            orig=Image.fromarray(rgb[y1:y2+1,x1:x2+1]); rgba=Image.fromarray(arr[y1:y2+1,x1:x2+1]); bg=Image.new('RGBA',rgba.size,'#743a79'); bg.alpha_composite(rgba)
            pair=Image.new('RGB',(260,148),'#101b22')
            for k,img in enumerate((orig,bg.convert('RGB'))):
                scale=min(126/img.width,142/img.height); img=img.resize((max(1,round(img.width*scale)),max(1,round(img.height*scale))),Image.Resampling.LANCZOS); pair.paste(img,(k*130+(126-img.width)//2,3+(142-img.height)//2))
            thumbnails[i].append(pair)
    ff.stdout.close()
    if ff.wait()!=0 or len(metadata['records'])!=metadata['decodedFrames']: raise ValueError('decode incomplete')
    summary=[]
    for i,region in enumerate(regions):
        rows=results[i]; counts=[x['suspectPixels'] for x in rows]; summary.append({'region':region,'frames':rows,'flaggedFrames':sum(x>0 for x in counts),'maxSuspectPixels':max(counts)})
        # Review all frames, maintaining order; each tile is raw / segmented on a solid background.
        for start in range(0,len(rows),25):
            subset=rows[start:start+25]; sheet=Image.new('RGB',(1300,170*((len(subset)+4)//5)),'#101b22'); draw=ImageDraw.Draw(sheet)
            for j,entry in enumerate(subset):
                x=(j%5)*260;y=(j//5)*170
                draw.text((x+3,y+3),f"frame {entry['frame']:03}  candidates {entry['suspectPixels']}",fill='#ffdc8e' if entry['suspectPixels'] else '#d3e2e5')
                sheet.paste(thumbnails[i][entry['frame']],(x,y+19))
            sheet.save(target/f"{region['name']}-{start:03}-{start+len(subset)-1:03}.jpg",quality=88)
    (target/'report.json').write_text(json.dumps({'slug':slug,'stage':args.stage,'decodedFrames':len(metadata['records']),'regions':summary},indent=2))
    print(slug,[(x['region']['name'],x['flaggedFrames'],x['maxSuspectPixels']) for x in summary],flush=True)
