"""
Render a 5x4 (20-cell) transparent pose sheet from the rigged butterfly-fairy.glb
for Pet Paradise 2D Shop / Collection / Bedroom sprites.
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

arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')

if arm.animation_data:
    for tr in arm.animation_data.nla_tracks:
        tr.mute = True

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
    bg.inputs[0].default_value = (1.0, 0.98, 1.0, 1.0)
    bg.inputs[1].default_value = 0.88

def add_light(name, energy, rot_deg, color=(1.0, 1.0, 1.0)):
    ld = bpy.data.lights.new(name, type='SUN')
    ld.energy = energy
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(lo)
    lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    return lo

add_light("KeySun",  2.3, (42, 12, 28),    (1.0, 0.98, 0.96))
add_light("FillSun", 1.45, (50, -15, -145), (0.95, 0.96, 1.0))
add_light("SideSun", 0.95, (55, 0, 108),    (1.0, 0.97, 1.0))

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


def set_axis_rot(bone_name, axis_world_angles, loc_world=None):
    pb = arm.pose.bones[bone_name]
    pb.rotation_mode = 'QUATERNION'
    bm = pb.bone.matrix_local.to_3x3()
    inv = bm.inverted()
    if loc_world is not None:
        pb.location = inv @ mathutils.Vector(loc_world)
    q = mathutils.Quaternion((1.0, 0.0, 0.0, 0.0))
    for waxis, deg in axis_world_angles:
        if abs(deg) < 1e-6:
            continue
        laxis = (inv @ mathutils.Vector(waxis)).normalized()
        q = q @ mathutils.Quaternion(laxis, math.radians(deg))
    pb.rotation_quaternion = q


def set_arms(l_down=50.0, r_down=50.0, l_fwd=5.0, r_fwd=5.0, l_el=20.0, r_el=20.0):
    set_axis_rot("mixamorig:LeftShoulder",  [((0, 1, 0),  6.0)])
    set_axis_rot("mixamorig:RightShoulder", [((0, 1, 0), -6.0)])
    set_axis_rot("mixamorig:LeftArm",       [((0, 1, 0),  l_down), ((1, 0, 0), -l_fwd)])
    set_axis_rot("mixamorig:RightArm",      [((0, 1, 0), -r_down), ((1, 0, 0), -r_fwd)])
    set_axis_rot("mixamorig:LeftForeArm",   [((1, 0, 0), -l_el), ((0, 0, 1), -8.0)])
    set_axis_rot("mixamorig:RightForeArm",  [((1, 0, 0), -r_el), ((0, 0, 1),  8.0)])


def set_wings(flap=14.0, lift=0.0):
    set_axis_rot("Wing.L", [((0, 0, 1),  flap), ((0, 1, 0), -lift)])
    set_axis_rot("Wing.R", [((0, 0, 1), -flap), ((0, 1, 0),  lift)])


def set_leg(side, thigh_fwd, knee_bend, foot_pitch=0.0, splay=1.5):
    sign = +1.0 if side == "Left" else -1.0
    set_axis_rot(f"mixamorig:{side}UpLeg", [((1, 0, 0), -thigh_fwd), ((0, 1, 0), sign * splay)])
    set_axis_rot(f"mixamorig:{side}Leg",   [((1, 0, 0),  knee_bend)])
    set_axis_rot(f"mixamorig:{side}Foot",  [((1, 0, 0), -foot_pitch)])


def pose_eat():
    reset_pose()
    set_axis_rot("mixamorig:Hips",   [((1, 0, 0), 6.0)], loc_world=(0, 0, -0.02))
    set_axis_rot("mixamorig:Spine",  [((1, 0, 0), 8.0)])
    set_axis_rot("mixamorig:Spine2", [((1, 0, 0), 6.0)])
    set_axis_rot("mixamorig:Head",   [((1, 0, 0), 16.0), ((0, 1, 0), 5.0)])
    set_arms(l_down=44.0, r_down=44.0, l_fwd=38.0, r_fwd=38.0, l_el=62.0, r_el=62.0)
    set_wings(flap=22.0, lift=4.0)
    set_leg("Left",  8.0, 12.0, 4.0)
    set_leg("Right", 4.0, 10.0, 4.0)
    bpy.context.view_layer.update()


def pose_happy():
    reset_pose()
    set_axis_rot("mixamorig:Hips",   [((0, 0, 1), 6.0)], loc_world=(0, 0, 0.08))
    set_axis_rot("mixamorig:Spine",  [((1, 0, 0), -5.0)])
    set_axis_rot("mixamorig:Spine2", [((1, 0, 0), -5.0)])
    set_axis_rot("mixamorig:Head",   [((0, 1, 0), 9.0), ((1, 0, 0), -4.0)])
    set_arms(l_down=18.0, r_down=22.0, l_fwd=12.0, r_fwd=10.0, l_el=26.0, r_el=28.0)
    set_wings(flap=-6.0, lift=10.0)
    set_leg("Left",  22.0, 44.0, -28.0, splay=3.0)
    set_leg("Right", -6.0, 22.0, -28.0, splay=3.0)
    bpy.context.view_layer.update()


def pose_sleep():
    reset_pose()
    set_axis_rot("mixamorig:Hips",   [((1, 0, 0), -10.0)], loc_world=(0, 0, -0.32))
    set_axis_rot("mixamorig:Spine",  [((1, 0, 0), 10.0)])
    set_axis_rot("mixamorig:Spine2", [((1, 0, 0), 12.0)])
    set_axis_rot("mixamorig:Head",   [((1, 0, 0), 22.0), ((0, 1, 0), 14.0)])
    set_arms(l_down=54.0, r_down=54.0, l_fwd=22.0, r_fwd=22.0, l_el=48.0, r_el=48.0)
    set_wings(flap=34.0, lift=-8.0)
    set_leg("Left",  72.0, 96.0, -18.0, splay=8.0)
    set_leg("Right", 68.0, 94.0, -18.0, splay=8.0)
    bpy.context.view_layer.update()


def pose_sit():
    reset_pose()
    set_axis_rot("mixamorig:Hips",   [((1, 0, 0), -8.0)], loc_world=(0, 0, -0.28))
    set_axis_rot("mixamorig:Spine",  [((1, 0, 0), 4.0)])
    set_axis_rot("mixamorig:Head",   [((0, 1, 0), -7.0)])
    set_arms(l_down=50.0, r_down=50.0, l_fwd=16.0, r_fwd=16.0, l_el=32.0, r_el=32.0)
    set_wings(flap=18.0, lift=2.0)
    set_leg("Left",  78.0, 74.0, -12.0, splay=6.0)
    set_leg("Right", 72.0, 82.0, -12.0, splay=6.0)
    bpy.context.view_layer.update()


def pose_surprised():
    reset_pose()
    set_axis_rot("mixamorig:Hips",   [((1, 0, 0), -6.0)], loc_world=(0, 0, 0.04))
    set_axis_rot("mixamorig:Spine2", [((1, 0, 0), -6.0)])
    set_axis_rot("mixamorig:Head",   [((1, 0, 0), -6.0), ((0, 1, 0), -6.0)])
    set_arms(l_down=24.0, r_down=24.0, l_fwd=22.0, r_fwd=22.0, l_el=52.0, r_el=52.0)
    set_wings(flap=-14.0, lift=12.0)
    set_leg("Left",  10.0, 18.0, -8.0, splay=4.0)
    set_leg("Right",  8.0, 16.0, -8.0, splay=4.0)
    bpy.context.view_layer.update()


def render_cell(idx, cam_loc, target):
    cam.location = mathutils.Vector(cam_loc)
    cam.rotation_euler = (mathutils.Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(out_dir, f"cell_{idx:02d}.png")
    bpy.ops.render.render(write_still=True)


# Generous framing so wide butterfly wings and feet both fit comfortably inside every 640x640 cell
CAM_FRONT = ((-0.32, -3.55, 0.96), (0.00, 0.02, 0.78))
CAM_RIGHT = ((-3.60, -0.05, 0.94), (0.00, 0.04, 0.78))
CAM_BACK  = (( 0.28,  3.55, 0.96), (0.00, 0.02, 0.78))

row_cams = [CAM_FRONT, CAM_RIGHT, CAM_BACK]
col_specs = [
    ("Idle", 1),
    ("Walk", 1),
    ("Walk", 7),
    ("Walk", 13),
    ("Idle", 13),
]

for r, (cloc, ctgt) in enumerate(row_cams):
    for c, (act_name, frame) in enumerate(col_specs):
        apply_action_frame(act_name, frame)
        render_cell(r * 5 + c, cloc, ctgt)

floc, ftgt = CAM_FRONT
for idx, fn in [(15, pose_eat), (16, pose_happy), (17, pose_sleep), (18, pose_sit), (19, pose_surprised)]:
    fn()
    render_cell(idx, floc, ftgt)

print("Rendered all 20 cells successfully.")
