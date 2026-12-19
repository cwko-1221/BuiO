"""blender -b --factory-startup -P thin.py -- <source.glb> <out dir> <name> <mech|car> <triangles>

A dense generated model becomes a light one: thinned, unwrapped afresh, with colour, relief, roughness and metal
baked from the original on the graphics card. Cars come apart into a body and four wheels that can turn.
Writes <name>.blend (the light model, vertex groups kept) and <name>-{color,normal,orm}.png.
"""
import math
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from charts import unwrap  # noqa: E402

src, out, name, kind, budget = sys.argv[sys.argv.index("--") + 1:][:5]
out, budget = Path(out).resolve(), int(budget)
out.mkdir(parents=True, exist_ok=True)
SIZE = 2048

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
armature = next((o for o in scene.objects if o.type == "ARMATURE"), None)
if armature:
    armature.data.pose_position = "REST"
parts = [o for o in scene.objects if o.type == "MESH" and not o.name.startswith("Icosphere")]
for o in [o for o in scene.objects if o.type == "MESH" and o not in parts]:
    bpy.data.objects.remove(o)


def only(objs, active=None):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


# One mesh in world metres (Blender's axes: front towards -Y).
only(parts)
if len(parts) > 1:
    bpy.ops.object.join()
high = bpy.context.view_layer.objects.active
for m in list(high.modifiers):
    high.modifiers.remove(m)
world = high.matrix_world.copy()
high.parent = None
high.matrix_world = world
only([high])
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
high.name = name + "-high"


def coords(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


def copy_of(obj, label):
    c = obj.copy()
    c.data = obj.data.copy()
    c.name = label
    scene.collection.objects.link(c)
    return c


def thin(obj, target):
    only([obj])
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bm.to_mesh(obj.data)
    bm.free()
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
    if tris > target:
        mod = obj.modifiers.new("thin", "DECIMATE")
        mod.ratio = target / tris
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    print("THIN", obj.name, tris, "->", len(obj.data.polygons))


lows = []
if kind == "car":
    # The four tyres: the lowest bits of the car, two to each side.
    co = coords(high.data)
    low_ = co[co[:, 2] < .006]
    wheels = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            patch = low_[(low_[:, 0] * sx > .10) & (low_[:, 1] * sy > .15)]
            y = float(np.median(patch[:, 1]))
            # The wheel's own size: how high its outline rises straight above the contact patch, read off the side.
            side = co[(co[:, 0] * sx > .5 * float(np.abs(patch[:, 0]).max())) & (np.abs(co[:, 1] - y) < .09) & (co[:, 2] < .17)]
            wheels.append([sx, sy, y, float(np.abs(patch[:, 0]).min()), float(np.abs(patch[:, 0]).max())])
    radius = float(sys.argv[sys.argv.index("--") + 6])
    inner = float(sys.argv[sys.argv.index("--") + 7])
    print("WHEELS", radius, wheels)
    owner = np.zeros(len(co), np.int32)
    for k, (sx, sy, y, x0, x1) in enumerate(wheels):
        inside = (co[:, 0] * sx > x0 - inner) & (co[:, 0] * sx < x1 + .012) & (np.hypot(co[:, 1] - y, co[:, 2] - radius) < radius * 1.018)
        owner[inside] = k + 1
    loops = np.empty(len(high.data.loops), np.int32)
    high.data.loops.foreach_get("vertex_index", loops)
    starts = np.empty(len(high.data.polygons), np.int32)
    high.data.polygons.foreach_get("loop_start", starts)
    face_owner = np.where((owner[loops[starts]] == owner[loops[starts + 1]]) & (owner[loops[starts]] == owner[loops[starts + 2]]), owner[loops[starts]], 0)
    for k in range(5):
        part = copy_of(high, name + ("-body" if k == 0 else f"-wheel{k}"))
        bm = bmesh.new()
        bm.from_mesh(part.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if face_owner[f.index] != k], context="FACES")
        bm.to_mesh(part.data)
        bm.free()
        thin(part, budget if k == 0 else 1500)
        group = part.vertex_groups.new(name="body" if k == 0 else f"wheel{k}")
        group.add(range(len(part.data.vertices)), 1, "REPLACE")
        lows.append(part)
    scene["wheels"] = [v for (sx, sy, y, x0, x1) in wheels for v in (sx * (x0 + x1) / 2, y, radius)]
else:
    low = copy_of(high, name + "-low")
    thin(low, budget)
    lows.append(low)

only(lows)
if len(lows) > 1:
    bpy.ops.object.join()
low = bpy.context.view_layer.objects.active
low.name = name
while low.data.uv_layers:
    low.data.uv_layers.remove(low.data.uv_layers[0])
low.data.uv_layers.new(name="UVMap")
only([low])
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode="OBJECT")
unwrap(low)
low.data.set_sharp_from_angle(angle=math.radians(50))

# ---- bake
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for device in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = device
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type != "CPU"
        scene.cycles.device = "GPU"
        break
    except TypeError:
        continue
scene.cycles.samples = 4
bake = scene.render.bake
bake.use_selected_to_active = True
bake.cage_extrusion = .006
bake.max_ray_distance = .016
bake.margin = 16
mat = bpy.data.materials.new(name)
mat.use_nodes = True
low.data.materials.clear()
low.data.materials.append(mat)
target = mat.node_tree.nodes.new("ShaderNodeTexImage")
mat.node_tree.nodes.active = target


def feed(socket):
    """Send one input of every original material straight out as light, so a bake reads it untouched."""
    for slot in high.material_slots:
        tree = slot.material.node_tree
        shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
        output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
        glow = tree.nodes.get("feed") or tree.nodes.new("ShaderNodeEmission")
        glow.name = "feed"
        for link in list(glow.inputs["Color"].links):
            tree.links.remove(link)
        source = shader.inputs[socket]
        if source.links:
            tree.links.new(source.links[0].from_socket, glow.inputs["Color"])
        else:
            v = source.default_value
            glow.inputs["Color"].default_value = tuple(v) if hasattr(v, "__len__") else (v, v, v, 1)
        tree.links.new(glow.outputs[0], output.inputs["Surface"])


def shaders_back():
    for slot in high.material_slots:
        tree = slot.material.node_tree
        tree.links.new(next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED").outputs[0], next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL").inputs["Surface"])


def picture(label, data):
    img = bpy.data.images.new(label, SIZE, SIZE, float_buffer=False)
    img.colorspace_settings.name = "Non-Color" if data else "sRGB"
    target.image = img
    only([high, low], low)
    return img


def pixels(img):
    a = np.empty(SIZE * SIZE * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(SIZE, SIZE, 4)


def write(img, label):
    img.filepath_raw = str(out / f"{name}-{label}.png")
    img.file_format = "PNG"
    img.save()


img = picture("color", False)
feed("Base Color")
bpy.ops.object.bake(type="EMIT")
write(img, "color")
rough = picture("rough", True)
feed("Roughness")
bpy.ops.object.bake(type="EMIT")
metal = picture("metal", True)
feed("Metallic")
bpy.ops.object.bake(type="EMIT")
orm = bpy.data.images.new("orm", SIZE, SIZE)
orm.colorspace_settings.name = "Non-Color"
a = np.ones((SIZE, SIZE, 4), np.float32)
a[..., 1] = pixels(rough)[..., 0]
a[..., 2] = pixels(metal)[..., 0]
orm.pixels.foreach_set(a.ravel())
write(orm, "orm")
shaders_back()
img = picture("normal", True)
bpy.ops.object.bake(type="NORMAL")
write(img, "normal")

bpy.data.objects.remove(high)
if armature and kind == "mech":
    # The rig goes along, in the same metres as the mesh.
    only([armature])
    world = armature.matrix_world.copy()
    armature.parent = None
    armature.matrix_world = world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(scene.objects):
    if o.type == "EMPTY":
        bpy.data.objects.remove(o)
bpy.ops.wm.save_as_mainfile(filepath=str(out / f"{name}.blend"), compress=True)
print("DONE", name, len(low.data.polygons), "triangles", len(low.data.vertices), "vertices")
