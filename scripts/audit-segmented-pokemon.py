import sys,json,subprocess,argparse
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
parser=argparse.ArgumentParser();parser.add_argument('slugs',nargs='+');parser.add_argument('--stage',default='segmented-fullframe-v1',choices=['segmented-fullframe-v1','refined-fullframe-v2']);args=parser.parse_args()
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')
for slug in args.slugs:
    folder=root/slug/args.stage;report=json.loads((folder/'report.json').read_text())
    if not report['complete']:raise RuntimeError('This audit requires a complete source-frame set')
    width=report['sourceGeometry']['width'];height=report['sourceGeometry']['height']
    decoder=subprocess.Popen(['ffmpeg','-v','error','-i',str(root/slug/'original.mp4'),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    records=[]
    for record in report['records']:
        raw=decoder.stdout.read(width*height*3)
        if len(raw)!=width*height*3:raise RuntimeError('Incomplete source decode')
        p=np.asarray(Image.open(folder/record['file']).convert('RGBA'));rgb=np.frombuffer(raw,dtype=np.uint8).reshape(height,width,3).astype(float);a=p[:,:,3]
        bg=np.median(np.array([rgb[2,2],rgb[2,-3],rgb[-3,2],rgb[-3,-3]]),axis=0)
        suspects=(a>200)&((rgb.max(axis=2)-rgb.min(axis=2))<18)&(np.linalg.norm(rgb-bg,axis=2)<32)
        labels,n=ndimage.label(suspects);sizes=np.bincount(labels.ravel())[1:]
        bounds=[]
        for k,region in enumerate(ndimage.find_objects(labels)):
            if region is not None and sizes[k]>=25:
                yy,xx=region;bounds.append([xx.start,yy.start,xx.stop-1,yy.stop-1])
        area=int((a>128).sum());records.append({'frame':record['frame'],'foregroundArea':area,'grayComponentsOver25':int((sizes>=25).sum()),'grayBounds':bounds,'largestGrayComponent':int(sizes.max()) if n else 0})
    jumps=[{'frame':b['frame'],'relativeAreaChange':abs(b['foregroundArea']-a['foregroundArea'])/max(1,a['foregroundArea'])} for a,b in zip(records,records[1:]) if abs(b['foregroundArea']-a['foregroundArea'])/max(1,a['foregroundArea'])>.05]
    result={'scope':'neutral-source-gray screening; not semantic acceptance','backgroundReference':'decoded-original-rgb','slug':slug,'processedFrames':len(records),'complete':report['complete'],'grayFlaggedFrames':[r for r in records if r['grayComponentsOver25']],'areaJumpsOver5Percent':jumps,'records':records}
    decoder.stdout.close()
    if decoder.wait()!=0:raise RuntimeError('Source decode failed')
    (folder/'matte-audit.json').write_text(json.dumps(result,indent=2));print(slug,len(records),'grayFlagged',len(result['grayFlaggedFrames']),'areaJumps',len(jumps))
