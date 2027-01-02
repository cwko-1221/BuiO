import argparse,json,time
from pathlib import Path
from PIL import Image
from rembg.bg import decontaminate_cutout
p=argparse.ArgumentParser();p.add_argument('slug');p.add_argument('--frames');a=p.parse_args()
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')/a.slug/'segmented-fullframe-v1'
r=json.loads((root/'report.json').read_text());selected=None if not a.frames else set(map(int,a.frames.split(',')))
out=root/'edge-cleaned';out.mkdir(exist_ok=True);done=[]
for item in r['records']:
    if selected is not None and item['frame'] not in selected:continue
    image=Image.open(root/item['file']).convert('RGBA')
    cleaned=decontaminate_cutout(image.convert('RGB'),image.getchannel('A'));cleaned.save(out/item['file']);done.append(item['frame'])
    if len(done)%12==0:print(a.slug,len(done),'edge corrected',flush=True)
(out/'report.json').write_text(json.dumps({'frames':done,'complete':r['complete'] and len(done)==r['decodedFrames'],'alphaChanged':False},indent=2))
