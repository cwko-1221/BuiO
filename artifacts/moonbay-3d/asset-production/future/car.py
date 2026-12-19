"""blender -b --factory-startup -P car.py -- <work dir> <car-...>: a thinned car, its body and wheels as parts that can move, in three degrees of detail."""
import sys
from pathlib import Path

import bmesh
import bpy

work, name = Path(sys.argv[sys.argv.index("--") + 1]).resolve(), sys.argv[sys.argv.index("--") + 2]
bpy.ops.wm.open_mainfile(filepath=str(work / f"{name}.blend"))
scene = bpy.context.scene
car = next(o for o in scene.objects if o.type == "MESH")
at = list(scene["wheels"])
car.data.materials.clear()


def only(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


groups = {g.index: g.name for g in car.vertex_groups}
owner = [groups[v.groups[0].group] for v in car.data.vertices]
made = []
for label in groups.values():
    for level, ratio in ((0, 1), (1, .36), (2, .10)):
        o = car.copy()
        o.data = car.data.copy()
        scene.collection.objects.link(o)
        only(o)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if owner[v.index] != label], context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
        if ratio < 1:
            m = o.modifiers.new("thin", "DECIMATE")
            m.ratio = ratio
            bpy.ops.object.modifier_apply(modifier=m.name)
        o.vertex_groups.clear()
        if label != "body":
            k = int(label[-1]) - 1
            place = at[k * 3:k * 3 + 3]
            for v in o.data.vertices:
                v.co.x -= place[0]
                v.co.y -= place[1]
                v.co.z -= place[2]
            o.location = place
        o.name = f"{label}-{level}"
        made.append(o)
        print("PART", o.name, len(o.data.polygons))
bpy.data.objects.remove(car)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=str(work / f"{name}.glb"), export_format="GLB", use_selection=True, export_animations=False, export_materials="NONE")
