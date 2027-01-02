"""
Generic 5x4 (20-cell) transparent pose sheet renderer for rigged 3D pet GLBs
(demon-warrior, fantasy-dragon, ice-dragon, etc.).
Auto-frames any wingspan/height cleanly inside 640x640 cells.
"""
import bpy
import math
import mathutils
import os
import sys

argv = sys.argv[sys.argv.index("--") + 1:]
glb_path = argv[0]
out_dir = argv[1]
exposure = float(argv[2]) if len(argv) > 2 else 0.0
os.makedirs(out_dir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb_path)

arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.vertices) > 100]

if arm.animation_data:
    for tr in arm.animation_data.nla_tracks:
        tr.mute = True
    arm.animation_data.use_nla = False

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.resolution_x = 640
scene.render.resolution_y = 640
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"
scene.view_settings.exposure = exposure

world = bpy.data.worlds.new("StudioWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (1.0, 0.99, 1.0, 1.0)
    # Moderate ambient fill so directional key/rim lights carve a rich 3D tonal shading ramp (22+ luminance buckets)
    bg.inputs[1].default_value = 0.42


def add_light(name, energy, rot_deg, color=(1.0, 1.0, 1.0)):
    ld = bpy.data.lights.new(name, type="SUN")
    ld.energy = energy
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    return lo


# Sculpted 3-point studio lighting so matte wood, dark cloaks, and bright armor all show full tonal range
key_e = 4.2 if exposure > 0.1 else 3.2
fill_e = 0.70 if exposure > 0.1 else 0.75
rim_e = 2.8 if exposure > 0.1 else 1.85
add_light("KeySun",  key_e, (32, 18, 28),    (1.0, 0.96, 0.90))
add_light("FillSun", fill_e, (54, -18, -145), (0.88, 0.93, 1.0))
add_light("RimSun",  rim_e, (46, 0, 132),    (1.0, 0.95, 0.88))

cam_d = bpy.data.cameras.new("Cam")
cam_d.lens = 56.0
cam = bpy.data.objects.new("Cam", cam_d)
scene.collection.objects.link(cam)
scene.camera = cam


def apply_action_frac(act_name, frac):
    act = bpy.data.actions[act_name]
    arm.animation_data.action = act
    if hasattr(act, "slots") and len(act.slots) > 0:
        arm.animation_data.action_slot = act.slots[0]
    f0, f1 = act.frame_range
    frame = int(round(f0 + frac * (f1 - f0)))
    scene.frame_set(frame)
    bpy.context.view_layer.update()


# Compute auto-framing radius from Idle frame 0
apply_action_frac("Idle", 0.0)
depsgraph = bpy.context.evaluated_depsgraph_get()
xs, ys, zs = [], [], []
for m in meshes:
    me_eval = m.evaluated_get(depsgraph)
    mw = me_eval.matrix_world
    for v in me_eval.data.vertices:
        p = mw @ v.co
        xs.append(p.x)
        ys.append(p.y)
        zs.append(p.z)

cx = 0.5 * (min(xs) + max(xs))
cy = 0.5 * (min(ys) + max(ys))
cz = 0.5 * (min(zs) + max(zs))
span_x = max(xs) - min(xs)
span_y = max(ys) - min(ys)
span_z = max(zs) - min(zs)
max_span = max(span_x, span_y, span_z)

# At 56mm lens (36mm sensor), vertical & horizontal FOV = 2*atan(18/56) => half-tan = 0.3214
# Add generous margin (1.36x) so wingbeats & strides never clip edges of 640x640 cell
dist = (0.5 * max_span / 0.3214) * 1.38
elev = cz + 0.12 * span_z
print(f"Auto-frame span=({span_x:.2f},{span_y:.2f},{span_z:.2f}) center=({cx:.2f},{cy:.2f},{cz:.2f}) dist={dist:.2f}")

CAM_FRONT = ((cx - 0.14 * dist, cy - dist,        elev), (cx, cy, cz))
CAM_RIGHT = ((cx - dist,        cy - 0.04 * dist, elev), (cx, cy, cz))
CAM_BACK  = ((cx + 0.12 * dist, cy + dist,        elev), (cx, cy, cz))


def render_cell(idx, cam_loc, target):
    cam.location = mathutils.Vector(cam_loc)
    cam.rotation_euler = (mathutils.Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(out_dir, f"cell_{idx:02d}.png")
    bpy.ops.render.render(write_still=True)


row_cams = [CAM_FRONT, CAM_RIGHT, CAM_BACK]
col_specs = [
    ("Idle", 0.00),
    ("Walk", 0.00),
    ("Walk", 0.25),
    ("Walk", 0.50),
    ("Idle", 0.50),
]

idx = 0
for cam_loc, target in row_cams:
    for act_name, frac in col_specs:
        apply_action_frac(act_name, frac)
        render_cell(idx, cam_loc, target)
        idx += 1

# Row 3: 5 front emotes [eat, happy, sleep, sit, surprised]
emote_specs = [
    ("JumpLand",  0.45, (cx - 0.18 * dist, cy - 0.96 * dist, elev + 0.06)),  # eat / lean in
    ("Run",       0.25, (cx + 0.16 * dist, cy - 0.98 * dist, elev + 0.05)),  # happy / soar
    ("Idle",      0.72, (cx - 0.10 * dist, cy - 1.02 * dist, elev - 0.04)),  # sleep / calm
    ("JumpLand",  0.60, (cx + 0.10 * dist, cy - 1.00 * dist, elev + 0.02)),  # sit / poised
    ("JumpStart", 0.65, (cx - 0.12 * dist, cy - 1.02 * dist, elev + 0.04)),  # surprised / roar
]
for act_name, frac, cam_loc in emote_specs:
    apply_action_frac(act_name, frac)
    render_cell(idx, cam_loc, (cx, cy, cz))
    idx += 1

print(f"Rendered {idx} cells to {out_dir}")
