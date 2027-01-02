import json,sys
from pathlib import Path
from PIL import Image,ImageDraw
import numpy as np
slug=sys.argv[1];root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')/slug
stage=sys.argv[3] if len(sys.argv)>3 else 'refined-fullframe-v2'
r=json.loads((root/stage/'report.json').read_text());cfg=json.loads(Path('scripts/pokemon-matte-regions.json').read_text())[slug]
if len(sys.argv)>2 and sys.argv[2]!='all':cfg['reviewedBackgroundRegions']=[x for x in cfg['reviewedBackgroundRegions'] if x['name']==sys.argv[2]]
out=root/stage/'change-review';out.mkdir(exist_ok=True)
for start in range(0,len(r['records']),24):
    rows=r['records'][start:start+24];sheet=Image.new('RGB',(1080,250*((len(rows)+2)//3)),'#101b22');d=ImageDraw.Draw(sheet)
    for tile,item in enumerate(rows):
        original=Image.open(root/'segmented-fullframe-v1'/item['file']).convert('RGBA');corrected=Image.open(root/stage/item['file']).convert('RGBA')
        a=np.asarray(original.getchannel('A'));b=np.asarray(corrected.getchannel('A'));changed=b<a
        rgb=np.asarray(original.convert('RGB')).copy();rgb[changed]=np.rint(rgb[changed]*.4+np.array([255,25,55])*.6).astype(np.uint8)
        im=Image.fromarray(rgb);x=(tile%3)*360;y=(tile//3)*250;d.text((x+5,y+4),f'frame {item["frame"]} front / back changes',fill='white')
        for i,region in enumerate(cfg['reviewedBackgroundRegions']):
            x1,y1,x2,y2=region['bounds'];c=im.crop((x1-20,y1-20,x2+21,y2+21));c.thumbnail((170,222));c=c.resize((170,222));sheet.paste(c,(x+i*180,y+25))
    sheet.save(out/f'{sys.argv[2] if len(sys.argv)>2 else "all"}-{start:03d}-{start+len(rows)-1:03d}.png')
print('change sheets written')
