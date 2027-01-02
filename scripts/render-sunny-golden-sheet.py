"""
Render a 5x4 (20-cell) transparent pose sheet from the rigged sunny-golden.glb
for Pet Paradise 2D Bedroom / Shop / Collection sprites.
"""
import bpy
import math
import mathutils
import os
import sys

argv = sys.argv[sys.argv.index("--") + 1:]
glb_path = argv[0]
out_dir = argv[1]
os.makedirs(out_dir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb_path)

arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]

# Mute NLA so we control exact poses per cell
if arm.animation_data:
    for tr in arm.animation_data.nla_tracks:
        tr.mute = True

# Setup bright, warm, storybook 3-point studio lighting with transparent film
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE_NEXT'
scene.render.resolution_x = 640
scene.render.resolution_y = 640
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'

world = bpy.data.worlds.new("StudioWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (1.0, 0.98, 0.95, 1.0)
    bg.inputs[1].default_value = 0.85

def add_light(name, kind, energy, loc, rot_deg, color=(1.0, 1.0, 1.0), size=2.0):
    ld = bpy.data.lights.new(name, type=kind)
    ld.energy = energy
    ld.color = color
    if kind == 'AREA':
        ld.size = size
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    return lo

# Key, Fill, Rim lights so every angle (front/right/back) is evenly and warmly lit
add_light("KeySun", 'SUN', 2.4, (0, 0, 5), (42, 12, 28), (1.0, 0.97, 0.92))
add_light("FillSun", 'SUN', 1.4, (0, 0, 5), (50, -15, -145), (0.94, 0.97, 1.0))
add_light("SideSun", 'SUN', 0.9, (0, 0, 5), (55, 0, 105), (1.0, 0.98, 0.94))

cam_d = bpy.data.cameras.new("Cam")
cam_d.lens = 58.0
cam = bpy.data.objects.new("Cam", cam_d)
scene.collection.objects.link(cam)
scene.camera = cam

def reset_pose():
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)

def apply_action_frame(act_name, frame):
    act = bpy.data.actions[act_name]
    arm.animation_data.action = act
    if hasattr(act, "slots") and len(act.slots) > 0:
        arm.animation_data.action_slot = act.slots[0]
    scene.frame_set(frame)
    bpy.context.view_layer.update()

def set_axis_rot(bone_name, axis_world_angles, loc_world=(0, 0, 0)):
    pb = arm.pose.bones[bone_name]
    pb.rotation_mode = 'QUATERNION'
    bm = pb.bone.matrix_local.to_3x3()
    inv = bm.inverted()
    pb.location = inv @ mathutils.Vector(loc_world)
    q = mathutils.Quaternion((1.0, 0.0, 0.0, 0.0))
    for waxis, deg in axis_world_angles:
        laxis = (inv @ mathutils.Vector(waxis)).normalized()
        q = q @ mathutils.Quaternion(laxis, math.radians(deg))
    pb.rotation_quaternion = q

def pose_eat():
    reset_pose()
    # Positive world-X pitches snout/front DOWN (dog faces -Y)
    set_axis_rot("Body", [((1, 0, 0), 14.0)], loc_world=(0, 0, -0.04))
    set_axis_rot("Head", [((1, 0, 0), 36.0)])
    set_axis_rot("Ear.L", [((0, -1, 0), 8.0), ((1, 0, 0), -18.0)])
    set_axis_rot("Ear.R", [((0, -1, 0), -8.0), ((1, 0, 0), -18.0)])
    set_axis_rot("Tail", [((0, 0, 1), 22.0), ((1, 0, 0), -16.0)])
    for s in ("L", "R"):
        set_axis_rot(f"Fore.{s}", [((1, 0, 0), -10.0)])
        set_axis_rot(f"ForePaw.{s}", [((1, 0, 0), 12.0)])
    bpy.context.view_layer.update()

def pose_happy():
    reset_pose()
    # Joyful playful bounce: chest lifted up, forepaws tucked up joyfully, ears bouncing!
    set_axis_rot("Body", [((1, 0, 0), -14.0)], loc_world=(0, 0, -0.02))
    set_axis_rot("Head", [((1, 0, 0), 10.0), ((0, -1, 0), 7.0)])
    set_axis_rot("Ear.L", [((0, -1, 0), 22.0)])
    set_axis_rot("Ear.R", [((0, -1, 0), -22.0)])
    set_axis_rot("Tail", [((0, 0, 1), 24.0), ((1, 0, 0), -14.0)])
    set_axis_rot("Fore.L", [((1, 0, 0), -34.0)])
    set_axis_rot("ForePaw.L", [((1, 0, 0), 42.0)])
    set_axis_rot("Fore.R", [((1, 0, 0), -26.0)])
    set_axis_rot("ForePaw.R", [((1, 0, 0), 34.0)])
    set_axis_rot("Hind.L", [((1, 0, 0), 24.0)])
    set_axis_rot("HindPaw.L", [((1, 0, 0), -18.0)])
    set_axis_rot("Hind.R", [((1, 0, 0), 20.0)])
    set_axis_rot("HindPaw.R", [((1, 0, 0), -16.0)])
    bpy.context.view_layer.update()

def pose_sleep():
    reset_pose()
    # Cozy resting lie-down: low to ground, legs folded neatly, head bowed resting softly
    set_axis_rot("Body", [((1, 0, 0), 5.0), ((0, 0, 1), 28.0)], loc_world=(0, 0, -0.18))
    set_axis_rot("Head", [((1, 0, 0), 30.0), ((0, 0, 1), -24.0), ((0, -1, 0), 14.0)])
    set_axis_rot("Ear.L", [((0, -1, 0), 4.0)])
    set_axis_rot("Ear.R", [((0, -1, 0), -4.0)])
    set_axis_rot("Tail", [((0, 0, 1), -26.0), ((1, 0, 0), 14.0)])
    for s in ("L", "R"):
        set_axis_rot(f"Fore.{s}", [((1, 0, 0), -44.0)])
        set_axis_rot(f"ForePaw.{s}", [((1, 0, 0), 46.0)])
        set_axis_rot(f"Hind.{s}", [((1, 0, 0), 44.0)])
        set_axis_rot(f"HindPaw.{s}", [((1, 0, 0), -40.0)])
    bpy.context.view_layer.update()

def pose_sit():
    reset_pose()
    # Friendly proud seated dog: hind lowered, chest angled up, head level & tilted warmly
    set_axis_rot("Body", [((1, 0, 0), -20.0)], loc_world=(0, 0, -0.10))
    set_axis_rot("Head", [((1, 0, 0), 16.0), ((0, -1, 0), -8.0)])
    set_axis_rot("Ear.L", [((0, -1, 0), 4.0)])
    set_axis_rot("Ear.R", [((0, -1, 0), -4.0)])
    set_axis_rot("Tail", [((0, 0, 1), 20.0), ((1, 0, 0), 14.0)])
    for s in ("L", "R"):
        set_axis_rot(f"Fore.{s}", [((1, 0, 0), 16.0)])
        set_axis_rot(f"ForePaw.{s}", [((1, 0, 0), 4.0)])
        set_axis_rot(f"Hind.{s}", [((1, 0, 0), -38.0)])
        set_axis_rot(f"HindPaw.{s}", [((1, 0, 0), 32.0)])
    bpy.context.view_layer.update()

def pose_surprised():
    reset_pose()
    # Alert startled perk-up: head raised, ears flared wide, slight recoil back
    set_axis_rot("Body", [((1, 0, 0), -10.0)], loc_world=(0, 0, -0.05))
    set_axis_rot("Head", [((1, 0, 0), -4.0), ((0, -1, 0), -6.0)])
    set_axis_rot("Ear.L", [((0, -1, 0), 28.0), ((1, 0, 0), -10.0)])
    set_axis_rot("Ear.R", [((0, -1, 0), -28.0), ((1, 0, 0), -10.0)])
    set_axis_rot("Tail", [((1, 0, 0), -22.0)])
    for s in ("L", "R"):
        set_axis_rot(f"Fore.{s}", [((1, 0, 0), -20.0)])
        set_axis_rot(f"ForePaw.{s}", [((1, 0, 0), 22.0)])
        set_axis_rot(f"Hind.{s}", [((1, 0, 0), 14.0)])
        set_axis_rot(f"HindPaw.{s}", [((1, 0, 0), -12.0)])
    bpy.context.view_layer.update()

def render_cell(idx, cam_loc, target):
    cam.location = mathutils.Vector(cam_loc)
    cam.rotation_euler = (mathutils.Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out_dir, f"cell_{idx:02d}.png")
    bpy.ops.render.render(write_still=True)

# Camera setups (distance ~3.55 gives generous margin around all poses so nothing clips)
CAM_FRONT = ((-0.42, -3.55, 1.15), (0.02, -0.05, 0.72))  # charming very slight 3/4 front
CAM_RIGHT = ((-3.65, -0.05, 1.05), (0.00, -0.05, 0.72))  # dog faces screen RIGHT!
CAM_BACK  = (( 0.25,  3.55, 1.15), (0.02,  0.00, 0.72))  # back view showing fluffy tail

row_cams = [CAM_FRONT, CAM_RIGHT, CAM_BACK]
col_specs = [
    ("Idle", 1),    # col 0: idle
    ("Walk", 7),    # col 1: walk-a
    ("Walk", 1),    # col 2: walk-pass
    ("Walk", 19),   # col 3: walk-b
    ("Idle", 13),   # col 4: blink/cheerful tilt
]

# Rows 0..2: front, right, back
for r, (cloc, ctgt) in enumerate(row_cams):
    for c, (act_name, frame) in enumerate(col_specs):
        apply_action_frame(act_name, frame)
        render_cell(r * 5 + c, cloc, ctgt)

# Row 3: frontOnly emotes [eat, happy, sleep, sit, surprised]
floc, ftgt = CAM_FRONT
pose_eat()
render_cell(15, floc, ftgt)

pose_happy()
render_cell(16, floc, ftgt)

pose_sleep()
render_cell(17, floc, ftgt)

pose_sit()
render_cell(18, floc, ftgt)

pose_surprised()
render_cell(19, floc, ftgt)

print("Rendered all 20 cells successfully.")
