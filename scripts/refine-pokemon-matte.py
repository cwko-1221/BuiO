import argparse,json,subprocess,hashlib
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage

p=argparse.ArgumentParser();p.add_argument('slugs',nargs='+');a=p.parse_args()
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')
config=json.loads(Path('scripts/pokemon-matte-regions.json').read_text())
for slug in a.slugs:
    cfg=config[slug];base=root/slug/'segmented-fullframe-v1';r=json.loads((base/'report.json').read_text())
    source=root/slug/'original.mp4';sha=hashlib.sha256(source.read_bytes()).hexdigest()
    if not r['complete'] or r['sourceSha256']!=sha:raise RuntimeError('Incomplete or wrong source')
    w,h=cfg['width'],cfg['height']
    if (r['sourceGeometry']['width'],r['sourceGeometry']['height'])!=(w,h):raise RuntimeError('Wrong geometry')
    out=root/slug/'refined-fullframe-v2';out.mkdir(exist_ok=True)
    ff=subprocess.Popen(['ffmpeg','-v','error','-i',str(source),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    allowed=np.zeros((h,w),bool)
    for region in cfg['reviewedBackgroundRegions']:
        if 'frameRanges' in region: continue
        x1,y1,x2,y2=region['bounds'];allowed[y1:y2+1,x1:x2+1]=True
    records=[];thumbs=[]
    for item in r['records']:
        frame_allowed=allowed.copy()
        for region in cfg['reviewedBackgroundRegions']:
            if 'frameRanges' not in region or not any(lo<=item['frame']<=hi for lo,hi in region['frameRanges']):continue
            x1,y1,x2,y2=region['bounds'];frame_allowed[y1:y2+1,x1:x2+1]=True
        raw=ff.stdout.read(w*h*3)
        if len(raw)!=w*h*3:raise RuntimeError('Incomplete decode')
        rgb=np.frombuffer(raw,np.uint8).reshape(h,w,3).copy();f=rgb.astype(float)
        alpha=np.asarray(Image.open(base/item['file']).getchannel('A')).copy();before=alpha.copy()
        bg=np.median(np.array([f[2,2],f[2,-3],f[-3,2],f[-3,-3]]),axis=0)
        chroma=f.max(axis=2)-f.min(axis=2);distance=np.linalg.norm(f-bg,axis=2)
        gray=(chroma<22)&(distance<38)&frame_allowed
        # Ignore isolated gray-like pixels on scale/fin outlines. A marked
        # background pocket must have a substantial connected gray core.
        labels,count=ndimage.label(gray,structure=np.ones((3,3),dtype=np.uint8))
        sizes=np.bincount(labels.ravel());keep=np.zeros(len(sizes),dtype=bool);keep[1:]=sizes[1:]>=cfg.get('minComponentPixels',30)
        gray=gray&keep[labels]
        # A strict background core plus a soft transition preserves antialiasing.
        coverage=np.maximum(np.clip((chroma-10)/12,0,1),np.clip((distance-20)/18,0,1))
        alpha[gray]=np.minimum(alpha[gray],np.rint(coverage[gray]*255).astype(np.uint8))
        # Interior compression noise is still background. Limit soft coverage to
        # the narrow geometric boundary, rather than leaving colored noise inside.
        interior=gray&(ndimage.distance_transform_edt(gray)>1.5)
        alpha[interior]=0
        soft=frame_allowed&(alpha>0)&(alpha<255)&gray
        if np.any(soft):
            if cfg.get('edgeColor')=='nearest-foreground':
                # Color unmixing divides by tiny alpha and can create bright
                # white speckles; borrow the nearest trustworthy opaque edge.
                foreground=(before>=240)&~gray
                _,indices=ndimage.distance_transform_edt(~foreground,return_indices=True)
                rgb[soft]=rgb[indices[0][soft],indices[1][soft]]
            else:
                opacity=alpha[soft].astype(float)[:,None]/255
                rgb[soft]=np.clip(np.rint((f[soft]-bg*(1-opacity))/opacity),0,255).astype(np.uint8)
        if cfg.get('edgeUnmix'):
            # A generated dark outline mixed with the gray source backdrop can
            # be darker than the background core and survive color screening.
            # Only estimate coverage at the boundary of a confirmed transparent
            # pocket, against a nearby opaque and distinct foreground pixel.
            opaque=(before>=240)&((chroma>=28)|(distance>=90))
            _,idx=ndimage.distance_transform_edt(~opaque,return_indices=True)
            nearest=f[idx[0],idx[1]]; delta=nearest-bg; denom=(delta*delta).sum(axis=2)
            numerator=((f-bg)*delta).sum(axis=2)
            coverage=np.clip(numerator/np.maximum(denom,1),0,1)
            predicted=bg+coverage[:,:,None]*delta
            error=np.linalg.norm(predicted-f,axis=2)
            near=ndimage.distance_transform_edt(alpha!=0)<=2
            edge=frame_allowed&near&(alpha>0)&(chroma<23)&(distance<85)&(error<9)&(coverage<0.9)
            estimated=np.rint(coverage*255).astype(np.uint8)
            changes=edge&(estimated<alpha)
            rgb[changes]=nearest[changes].astype(np.uint8); alpha[changes]=estimated[changes]
        changed=(alpha!=before)
        if np.any(changed&~frame_allowed):raise RuntimeError('Mask escaped reviewed regions')
        result=Image.fromarray(rgb,'RGB').convert('RGBA');result.putalpha(Image.fromarray(alpha));result.save(out/item['file'])
        core=(gray&(chroma<=10)&(distance<=20))|interior
        entry={'frame':item['frame'],'file':item['file'],'changedPixels':int(changed.sum()),'outsideRegionChanges':int((changed&~frame_allowed).sum()),'remainingGrayOpaqueInRegions':int((core&(alpha>0)).sum())}
        entry['probes']=[{'x':x,'y':y,'source':f[y,x].astype(int).tolist(),'sourceIsBackgroundCore':bool(core[y,x]),'fullResolutionAlpha':int(alpha[y,x])} for x,y in [(125,480),(510,480)]] if slug=='gyarados-attempt-1' else []
        records.append(entry)
        if item['frame']%12==0:
            bgimg=Image.new('RGBA',result.size,'#684078');bgimg.alpha_composite(result);bgimg.thumbnail((640,360));thumbs.append((item['frame'],bgimg.convert('RGB')))
    ff.stdout.close()
    if ff.wait()!=0:raise RuntimeError('ffmpeg failed')
    report={**r,'method':'semantic alpha plus reviewed source-color background regions','colorReference':'decoded-original-rgb','records':records,'regions':cfg['reviewedBackgroundRegions'],'complete':len(records)==r['decodedFrames']}
    (out/'report.json').write_text(json.dumps(report,indent=2))
    sheet=Image.new('RGB',(1280,390*((len(thumbs)+1)//2)),'#101b22');draw=ImageDraw.Draw(sheet)
    for i,(frame,im) in enumerate(thumbs):
        x=(i%2)*640;y=(i//2)*390;draw.text((x+5,y+5),f'{slug} corrected frame {frame}',fill='white');sheet.paste(im,(x,y+25))
    sheet.save(out/'contact-purple.png')
    print(slug,len(records),'frames; changed',sum(x['changedPixels'] for x in records),'pixels; outsideROI',sum(x['outsideRegionChanges'] for x in records),flush=True)
