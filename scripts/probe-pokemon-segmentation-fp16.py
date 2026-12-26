import gc,time
from pathlib import Path
import onnx
from onnxconverter_common import float16
import onnxruntime as ort
from PIL import Image
from rembg import new_session, remove
folder=Path.home()/'.rembg/models/birefnet-general-lite'
target=folder/'birefnet-general-lite-fp16.onnx'
if not target.exists():
    model=onnx.load(str(folder/'birefnet-general-lite.onnx'))
    model=float16.convert_float_to_float16(model,keep_io_types=True)
    onnx.save(model,str(target));del model;gc.collect()
opts=ort.SessionOptions();opts.intra_op_num_threads=2;opts.inter_op_num_threads=1;opts.enable_mem_pattern=False;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
session=new_session('birefnet-general-lite',sess_opts=opts,providers=['CPUExecutionProvider'])
session.inner_session=None;gc.collect()
session.inner_session=ort.InferenceSession(str(target),sess_options=opts,providers=['DmlExecutionProvider','CPUExecutionProvider'])
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/browser-qa')
for name in ['arcanine','mewtwo']:
    img=Image.open(root/(name+'-source-frame.png')).convert('RGB');t=time.time();result=remove(img,session=session)
    result.save(root/'segmentation-probe'/(name+'-fp16.png'));print(name,time.time()-t,flush=True)
