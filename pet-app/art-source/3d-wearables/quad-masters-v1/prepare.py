from pathlib import Path
import bpy,zipfile,json,csv
from collections import Counter
out=Path(__file__).resolve().parent
names=["teal officer hat","moon tiara","ornate glasses","teal fabric pouch","purple moon collar","teal fabric face mask","purple quilted headband","green leather bag","purple fairy wings","seashell","purple star crystal"]
rows=[]
for number,name in zip([1,2,*range(4,13)],names):
    stem=name.replace(" ","_")+"_3d_model"
    folder=out/(f"{number:02d}-"+name.replace(" ","-"))
    folder.mkdir(exist_ok=True)
    with zipfile.ZipFile(Path.home()/"Downloads"/(name+" 3d model.zip")) as archive:
        for filename in (stem+".fbx",stem+".fbm/"+stem+"_basecolor.jpg"):
            archive.extract(filename,folder)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(folder/(stem+".fbx")),use_image_search=True)
    ob,=[o for o in bpy.context.scene.objects if o.type=='MESH']
    def counts(o):
        return Counter(len(f.vertices) for f in o.data.polygons)
    before=counts(ob)
    img,=[im for im in bpy.data.images if im.source=="FILE"]
    if not img.size[0]: 
        img.filepath=str(folder/(stem+".fbm")/(stem+"_basecolor.jpg"))
        img.reload()
    assert img.size[0] and ob.data.uv_layers.active
    img.pack()
    blend=folder/(stem+".blend")
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(blend),load_ui=False)
    ob,=[o for o in bpy.context.scene.objects if o.type=='MESH']
    m=ob.data
    img,=[im for im in bpy.data.images if im.source=="FILE"]
    assert counts(ob)==before and img.packed_file and img.size[0] and m.uv_layers.active
    assert any(n.type=='TEX_IMAGE' and n.image==img and n.outputs[0].is_linked for mat in m.materials if mat.use_nodes for n in mat.node_tree.nodes)
    m.calc_loop_triangles()
    row=dict(id=f"{number:02d}",name=name,quads=before[4],triangles=before[3],ngons=sum(c for k,c in before.items() if k>4),quad_percent=round(100*before[4]/len(m.polygons),2),render_triangles=len(m.loop_triangles),texture="x".join(map(str,img.size)),uv=len(m.uv_layers),packed=True)
    rows.append(row)
    print("AUDIT",*row.values(),flush=True)
with (out/'topology.csv').open('w',newline='',encoding='utf-8-sig') as f:
    w=csv.DictWriter(f,fieldnames=rows[0].keys());w.writeheader();w.writerows(rows)
(out/'audit.json').write_text(json.dumps(rows,indent=2))
