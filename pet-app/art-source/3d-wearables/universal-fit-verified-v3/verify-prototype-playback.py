import bpy, json, sys
from pathlib import Path
from mathutils.bvhtree import BVHTree
ROOT=Path(__file__).parent
names=["Coastal explorer cap","Crescent leaf crown","Moon brow mask","Coastal bandana","Moon pendant collar",
       "Starlight short vest","Twin coastal saddlebags","Lunar short wings","Sea-glass shell","Moonbay star crystal"]
pets=["sunny-golden","star-cat","rabbit","goat","turtle","blue-puppy","golden-pup","pig","kitten"]
select=[id for id in sys.argv if id in pets] or pets
def mesh_data(o):
    o.data.calc_loop_triangles()
    return [v.co.copy() for v in o.data.vertices], [tuple(t.vertices) for t in o.data.loop_triangles]
for id in select:
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/"models"/(id+"-fit.blend")))
    scene=bpy.context.scene
    rig=next(o for o in scene.objects if o.type=="ARMATURE")
    pet=next(o for o in rig.children if o.type=="MESH" and o.vertex_groups)
    for name in names:
        bpy.data.collections[name].hide_viewport=False
    bpy.context.view_layer.update()
    deps=bpy.context.evaluated_depsgraph_get()
    compiled={}
    for name in names:
        pairs=[]
        whole=[]
        cursor=0
        for o in bpy.data.collections[name].objects:
            pts,tri=mesh_data(o.evaluated_get(deps))
            pairs.append((o,pts))
            whole.extend(tuple(cursor+i for i in indices) for indices in tri)
            cursor+=len(pts)
        compiled[name]=(pairs,whole)
    _,animal_tri=mesh_data(pet)
    for category in ("Bind","Idle","Walk","CoastWalk","Run"):
        ticks=[0.0]
        if category!="Bind":
            a=bpy.data.actions[category]
            rig.animation_data.action=a
            rig.animation_data.action_slot=a.slots[0]
            start,end=a.frame_range
            ticks=[start+(end-start)*i/12 for i in range(12)]
        for tick in ticks:
            scene.frame_set(int(tick),subframe=tick-int(tick))
            deps=bpy.context.evaluated_depsgraph_get()
            actual=pet.evaluated_get(deps)
            animal=BVHTree.FromPolygons([actual.matrix_world@v.co for v in actual.data.vertices],
                                        animal_tri,all_triangles=True)
            for name,(parts,lead) in compiled.items():
                accessory=[]
                for obj,points in parts:
                    transform=obj.evaluated_get(deps).matrix_world
                    accessory.extend(transform@p for p in points)
                hull=BVHTree.FromPolygons(accessory,lead,all_triangles=True)
                overlaps=hull.overlap(animal)
                assert not overlaps,(id,name,category,tick,len(overlaps))
    print("PLAYBACK",id,len(names)*49,flush=True)

