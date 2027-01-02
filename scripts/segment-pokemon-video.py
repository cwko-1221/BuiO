"""Full-frame, frame-preserving local cutouts; --frames is explicitly a sample run."""
import argparse, gc, hashlib, io, json, subprocess, time
from pathlib import Path
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from rembg import remove, new_session

parser=argparse.ArgumentParser()
parser.add_argument('--slugs',nargs='+',required=True)
parser.add_argument('--frames',help='Comma-separated source frame indexes; omit to process EVERY frame')
parser.add_argument('--model',default='birefnet-general-lite')
parser.add_argument('--provider',choices=['cpu','dml-fp16'],default='cpu')
args=parser.parse_args()
selected=None if not args.frames else set(map(int,args.frames.split(',')))
root=Path('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video')
opts=ort.SessionOptions();opts.intra_op_num_threads=4;opts.inter_op_num_threads=1
session=new_session(args.model,sess_opts=opts,providers=['CPUExecutionProvider'])
if args.provider=='dml-fp16':
    model_path=Path.home()/'.rembg/models/birefnet-general-lite/birefnet-general-lite-fp16.onnx'
    if args.model!='birefnet-general-lite' or not model_path.exists():raise RuntimeError('Run the FP16 probe and compare its masks before using this provider')
    session.inner_session=None;gc.collect();opts.enable_mem_pattern=False;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
    session.inner_session=ort.InferenceSession(str(model_path),sess_options=opts,providers=['DmlExecutionProvider','CPUExecutionProvider'])
for slug in args.slugs:
    source=root/slug/'original.mp4';out=root/slug/'segmented-fullframe-v1';out.mkdir(exist_ok=True)
    probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=width,height,avg_frame_rate','-of','json',str(source)]))['streams'][0]
    w,h=probe['width'],probe['height'];size=w*h*3
    process=subprocess.Popen(['ffmpeg','-v','error','-i',str(source),'-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
    records=[];thumbs=[];index=0;t0=time.time()
    while True:
        raw=process.stdout.read(size)
        if not raw:break
        if len(raw)!=size:raise RuntimeError('Incomplete decoded frame')
        if selected is None or index in selected:
            image=Image.frombytes('RGB',(w,h),raw)
            predicted=remove(image,session=session)
            result=image.convert('RGBA');result.putalpha(predicted.getchannel('A'))
            target=out/f'frame-{index:04d}.png';result.save(target)
            alpha=np.asarray(result.getchannel('A'))
            records.append({'frame':index,'file':target.name,'zeroAlphaPixels':int((alpha==0).sum()),'opaquePixels':int((alpha==255).sum())})
            if selected is not None or index%12==0:
                bg=Image.new('RGBA',result.size,'#684078');bg.alpha_composite(result);bg.thumbnail((640,360));thumbs.append((index,bg.convert('RGB')))
            print(slug,index,round(time.time()-t0,1),flush=True)
        index+=1
    process.stdout.close()
    if process.wait()!=0:raise RuntimeError('ffmpeg failed')
    report={'source':str(source.resolve()),'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'model':args.model,'provider':args.provider,'decodedFrames':index,'processedFrames':len(records),'complete':len(records)==index,'sourceGeometry':probe,'records':records}
    (out/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    sheet=Image.new('RGB',(640*2,390*((len(thumbs)+1)//2)),'#101b22');draw=ImageDraw.Draw(sheet)
    for n,(frame,thumb) in enumerate(thumbs):
        x=(n%2)*640;y=(n//2)*390;draw.text((x+8,y+5),f'{slug} source frame {frame}',fill='white');sheet.paste(thumb,(x,y+25))
    if thumbs:sheet.save(out/'contact-purple.png')
    print('DONE',slug,'complete='+str(report['complete']),flush=True)
