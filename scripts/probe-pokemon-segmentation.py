import sys, time, json
from pathlib import Path
from PIL import Image
from rembg import remove, new_session
import onnxruntime as ort

model = sys.argv[1] if len(sys.argv)>1 else 'birefnet-general-lite'
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/browser-qa')
out=root/'segmentation-probe';out.mkdir(exist_ok=True)
t=time.time(); opts=ort.SessionOptions();opts.intra_op_num_threads=4;opts.inter_op_num_threads=1
providers=['CPUExecutionProvider']
if '--gpu' in sys.argv:
    providers=['DmlExecutionProvider','CPUExecutionProvider'];opts.enable_mem_pattern=False;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
session=new_session(model,sess_opts=opts,providers=providers)
print('model-ready',model,round(time.time()-t,2),flush=True)
for name in ['arcanine','mewtwo']:
    original=Image.open(root/(name+'-source-frame.png')).convert('RGB')
    t=time.time(); result=remove(original,session=session)
    result.save(out/(name+'-'+model+'.png'))
    for label,color in [('purple','#684078'),('white','#f7f4ec')]:
        bg=Image.new('RGBA',result.size,color);bg.alpha_composite(result)
        bg.convert('RGB').save(out/(name+'-'+model+'-'+label+'.png'))
    print(name,round(time.time()-t,2),flush=True)
