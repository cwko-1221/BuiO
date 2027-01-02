"""
Optimize, clean, and animate the Circus Clown GLB for Moonbay Coast 3D & Pet Paradise.

Input:  Tripo rigged Clown GLB (1.03M polys, 4096 basecolor, 39 bones, wide T-pose arms & A-pose legs)
Output: Optimized & animated GLB at pet-app/src/coast/assets/circus-clown.glb
        - Normalized height = 1.53m, feet grounded at Z = 0, facing -Y (glTF +Z)
        - Decimated (~10.5k tris), welded seams, 1024 JPEG basecolor (< 1.1 MB)
        - Clean 23-bone skeleton (16 twist bones merged into parent limb bones)
        - Exact analytical arm solver (cleanly lowers T-pose arms to relaxed sides with anatomically bent elbows!)
        - Exact 2-bone analytical leg IK (pulls wide A-pose legs to natural stance with zero-slide bouncy clown gait!)
        - 7 zero-seam animation clips (frame 0..N): Idle, Walk, CoastWalk, Run, JumpStart, JumpAir, JumpLand
"""
import bpy
import bmesh
import json
import math
import mathutils
import os
import struct
import sys
import tempfile

argv = sys.argv[sys.argv.index("--") + 1:]
in_glb = argv[0]
out_glb = argv[1]

TARGET_HEIGHT = 1.53
FPS = 24
TARGET_TRIS = 10500


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def smoothstep(e0, e1, x):
    if e1 == e0:
        return 1.0 if x >= e1 else 0.0
    t = clamp((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_source(filepath):
    bpy.ops.import_scene.gltf(filepath=filepath)
    scene_objs = set(bpy.context.scene.objects)
    for o in list(bpy.data.objects):
        if o not in scene_objs:
            bpy.data.objects.remove(o, do_unlink=True)
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and (o.name.lower().startswith('icosphere') or not o.vertex_groups):
            bpy.data.objects.remove(o, do_unlink=True)
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    mesh = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    return arm, mesh


def flatten_hierarchy_and_normalize(arm, mesh):
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    for o in list(bpy.context.scene.objects):
        if o.type == 'EMPTY':
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mmw = mesh.matrix_world
    pts = [mmw @ v.co for v in mesh.data.vertices]
    min_z, max_z = min(p.z for p in pts), max(p.z for p in pts)
    span_z = max_z - min_z
    scale = TARGET_HEIGHT / span_z

    foot_pts = [p for p in pts if p.z < min_z + span_z * 0.08]
    cx = sum(p.x for p in foot_pts) / len(foot_pts)
    cy = sum(p.y for p in foot_pts) / len(foot_pts)

    arm.location = (-cx * scale, -cy * scale, -min_z * scale)
    arm.scale = (scale, scale, scale)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    pts2 = [mesh.matrix_world @ v.co for v in mesh.data.vertices]
    print(f"Normalized CircusClown X=[{min(p.x for p in pts2):.3f},{max(p.x for p in pts2):.3f}] "
          f"Y=[{min(p.y for p in pts2):.3f},{max(p.y for p in pts2):.3f}] "
          f"Z=[{min(p.z for p in pts2):.3f},{max(p.z for p in pts2):.3f}]")


def optimize_mesh_and_materials(mesh):
    cur_tris = len(mesh.data.polygons)
    if cur_tris > TARGET_TRIS:
        bpy.ops.object.select_all(action='DESELECT')
        mesh.select_set(True)
        bpy.context.view_layer.objects.active = mesh
        dec = mesh.modifiers.new(name="Decimate", type='DECIMATE')
        dec.decimate_type = 'COLLAPSE'
        dec.ratio = clamp(TARGET_TRIS / float(cur_tris), 0.005, 0.95)
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_move_to_index(modifier=dec.name, index=0)
        bpy.ops.object.modifier_apply(modifier=dec.name)

    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    bm.to_mesh(mesh.data)
    bm.free()

    for p in mesh.data.polygons:
        p.use_smooth = True
    mesh.data.validate(clean_customdata=False)
    mesh.data.update()
    print(f"Optimized CircusClown mesh: {len(mesh.data.vertices)} verts, {len(mesh.data.polygons)} tris")

    for mat in mesh.data.materials:
        if mat:
            mat.use_backface_culling = False

    tmp_dir = tempfile.mkdtemp(prefix="circus_clown_tex_")
    for img in list(bpy.data.images):
        try:
            img.pixels[0]
        except Exception:
            continue
        w, h = img.size[0], img.size[1]
        if w == 0 or h == 0:
            continue
        target = 1024
        if max(w, h) > target:
            img.scale(target, target)
        out_p = os.path.join(tmp_dir, os.path.splitext(img.name)[0] + ".jpg")
        img.filepath_raw = out_p
        img.file_format = 'JPEG'
        bpy.context.scene.render.image_settings.quality = 82
        img.save()
        img.pack()
        print(f"Texture {img.name}: {w}x{h} -> {img.size[0]}x{img.size[1]} (JPEG)")

    mesh.name = "CircusClown"
    mesh.data.name = "CircusClownMesh"


def merge_twist_bones(arm, mesh):
    twist_map = {
        'L_ThighTwist01': 'L_Thigh', 'L_ThighTwist02': 'L_Thigh',
        'L_CalfTwist01': 'L_Calf', 'L_CalfTwist02': 'L_Calf',
        'R_ThighTwist01': 'R_Thigh', 'R_ThighTwist02': 'R_Thigh',
        'R_CalfTwist01': 'R_Calf', 'R_CalfTwist02': 'R_Calf',
        'L_UpperarmTwist01': 'L_Upperarm', 'L_UpperarmTwist02': 'L_Upperarm',
        'L_ForearmTwist01': 'L_Forearm', 'L_ForearmTwist02': 'L_Forearm',
        'R_UpperarmTwist01': 'R_Upperarm', 'R_UpperarmTwist02': 'R_Upperarm',
        'R_ForearmTwist01': 'R_Forearm', 'R_ForearmTwist02': 'R_Forearm',
    }

    def transfer_vg(src_name, dst_name):
        src = mesh.vertex_groups.get(src_name)
        if not src:
            return
        dst = mesh.vertex_groups.get(dst_name) or mesh.vertex_groups.new(name=dst_name)
        src_idx = src.index
        for v in mesh.data.vertices:
            for g in v.groups:
                if g.group == src_idx and g.weight > 1e-6:
                    dst.add([v.index], g.weight, 'ADD')
                    break
        mesh.vertex_groups.remove(src)

    removed = []
    for src_name, dst_name in twist_map.items():
        if src_name in arm.data.bones:
            transfer_vg(src_name, dst_name)
            removed.append(src_name)

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for bname in removed:
        eb = arm.data.edit_bones.get(bname)
        if eb:
            arm.data.edit_bones.remove(eb)
    bpy.ops.object.mode_set(mode='OBJECT')

    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    print(f"Merged {len(removed)} twist bones; final bone count = {len(arm.data.bones)}")


def world_rot_to_pose(pb, axis_angles, loc_world=None):
    pb.rotation_mode = 'QUATERNION'
    bm = pb.bone.matrix_local.to_3x3()
    inv = bm.inverted()
    if loc_world is not None:
        pb.location = inv @ mathutils.Vector(loc_world)
    R_world = mathutils.Matrix.Identity(3)
    for waxis, deg in axis_angles:
        if abs(deg) < 1e-6:
            continue
        R_step = mathutils.Matrix.Rotation(math.radians(deg), 3, mathutils.Vector(waxis).normalized())
        R_world = R_step @ R_world
    pb.rotation_quaternion = (inv @ R_world @ bm).to_quaternion()


def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def set_tpose_arm(arm, side, drop_deg=70.0, fwd_deg=0.0, elbow_deg=26.0, in_deg=6.0):
    """
    Analytically pose a horizontal T-pose arm cleanly to the character's side:
    - drop_deg: degrees down from horizontal (0 = T-pose, 70 = relaxed beside ribs, 45 = flared out)
    - fwd_deg:  degrees swung FORWARD (-Y) from vertical plane
    - elbow_deg: anatomical forward/upward elbow bend
    - in_deg:   subtle inward forearm tuck toward centerline
    """
    sign = +1.0 if side == 'L' else -1.0
    clav_pb = arm.pose.bones[f'{side}_Clavicle']
    up_pb = arm.pose.bones[f'{side}_Upperarm']
    fore_pb = arm.pose.bones[f'{side}_Forearm']
    hand_pb = arm.pose.bones[f'{side}_Hand']

    u_rest = (fore_pb.bone.head_local - up_pb.bone.head_local).normalized()
    f_rest = (hand_pb.bone.head_local - fore_pb.bone.head_local).normalized()

    # Build consistent orthogonal frame around arm bone vector with forward (-Y) reference
    def arm_frame(bone_dir):
        fwd = mathutils.Vector((0.0, -1.0, 0.0))
        up_ref = bone_dir.cross(fwd)
        if up_ref.length < 1e-5:
            up_ref = mathutils.Vector((0.0, 0.0, 1.0))
        up_ref.normalize()
        # Keep consistent handedness for L (+X) vs R (-X)
        if side == 'L' and up_ref.z < 0:
            up_ref = -up_ref
        elif side == 'R' and up_ref.z > 0:
            up_ref = -up_ref
        fwd_ortho = up_ref.cross(bone_dir).normalized()
        return mathutils.Matrix((bone_dir, fwd_ortho, up_ref)).transposed()

    # Target upper-arm direction in world space (starting from straight down -Z, angled out by 90-drop_deg, swung forward by fwd_deg)
    out_rad = math.radians(max(4.0, 90.0 - drop_deg))
    fwd_rad = math.radians(fwd_deg)
    u_dir = mathutils.Vector((
        sign * math.sin(out_rad),
        -math.cos(out_rad) * math.sin(fwd_rad),
        -math.cos(out_rad) * math.cos(fwd_rad),
    )).normalized()

    # Target forearm direction: bend u_dir forward (-Y) by elbow_deg + slight inward tuck
    bend_axis = mathutils.Vector((1.0, 0.0, 0.0))
    R_elbow = mathutils.Matrix.Rotation(math.radians(-elbow_deg), 3, bend_axis)
    f_dir = (R_elbow @ u_dir)
    f_dir.x -= sign * math.sin(math.radians(in_deg))
    f_dir.normalize()

    R_up_world = arm_frame(u_dir) @ arm_frame(u_rest).transposed()
    R_fore_world = arm_frame(f_dir) @ arm_frame(f_rest).transposed()

    bpy.context.view_layer.update()
    R_clav_world = (arm.matrix_world.to_3x3() @ clav_pb.matrix.to_3x3() @ clav_pb.bone.matrix_local.to_3x3().inverted())

    bm_up = up_pb.bone.matrix_local.to_3x3()
    up_pb.rotation_mode = 'QUATERNION'
    up_pb.rotation_quaternion = (bm_up.inverted() @ R_clav_world.inverted() @ R_up_world @ bm_up).to_quaternion()

    bm_fore = fore_pb.bone.matrix_local.to_3x3()
    fore_pb.rotation_mode = 'QUATERNION'
    fore_pb.rotation_quaternion = (bm_fore.inverted() @ R_up_world.inverted() @ R_fore_world @ bm_fore).to_quaternion()


def solve_two_bone_leg_ik(arm, side_prefix, target_ankle_world, foot_world_deg=0.0, toe_out_deg=10.0):
    """Exact analytical 2-bone leg IK for L_Thigh/L_Calf/L_Foot (or R_*)."""
    up_pb = arm.pose.bones[f'{side_prefix}_Thigh']
    leg_pb = arm.pose.bones[f'{side_prefix}_Calf']
    foot_pb = arm.pose.bones[f'{side_prefix}_Foot']

    hip_rest = up_pb.bone.head_local.copy()
    knee_rest = leg_pb.bone.head_local.copy()
    ankle_rest = foot_pb.bone.head_local.copy()
    u1_rest = (knee_rest - hip_rest).normalized()
    u2_rest = (ankle_rest - knee_rest).normalized()
    L1 = (knee_rest - hip_rest).length
    L2 = (ankle_rest - knee_rest).length

    bpy.context.view_layer.update()
    hip_world = arm.matrix_world @ up_pb.head

    D = mathutils.Vector(target_ankle_world) - hip_world
    dist_c = clamp(D.length, abs(L1 - L2) + 0.04, (L1 + L2) * 0.995)
    d_hat = D.normalized()
    cos_alpha = clamp((L1 * L1 + dist_c * dist_c - L2 * L2) / (2.0 * L1 * dist_c), -1.0, 1.0)
    alpha = math.acos(cos_alpha)

    pole = mathutils.Vector((0.0, -1.0, 0.0))
    bend_dir = pole - d_hat * pole.dot(d_hat)
    if bend_dir.length < 1e-5:
        bend_dir = mathutils.Vector((0.0, -1.0, 0.0))
    bend_dir.normalize()

    v1 = (d_hat * math.cos(alpha) + bend_dir * math.sin(alpha)).normalized()
    knee_world = hip_world + v1 * L1
    v2 = mathutils.Vector(target_ankle_world) - knee_world
    v2 = v1 if v2.length < 1e-5 else v2.normalized()

    def build_frame(bone_dir):
        fwd = mathutils.Vector((0.0, -1.0, 0.0))
        x_ax = fwd.cross(bone_dir)
        if x_ax.length < 1e-5:
            x_ax = mathutils.Vector((1.0, 0.0, 0.0))
        x_ax.normalize()
        if x_ax.x < 0:
            x_ax = -x_ax
        z_ax = x_ax.cross(bone_dir).normalized()
        return mathutils.Matrix((x_ax, bone_dir, z_ax)).transposed()

    R_up_world = build_frame(v1) @ build_frame(u1_rest).transposed()
    R_leg_world = build_frame(v2) @ build_frame(u2_rest).transposed()

    pelvis_pb = arm.pose.bones['Pelvis']
    R_parent_world = (arm.matrix_world.to_3x3() @ pelvis_pb.matrix.to_3x3() @ pelvis_pb.bone.matrix_local.to_3x3().inverted())

    bm_up = up_pb.bone.matrix_local.to_3x3()
    up_pb.rotation_mode = 'QUATERNION'
    up_pb.rotation_quaternion = (bm_up.inverted() @ R_parent_world.inverted() @ R_up_world @ bm_up).to_quaternion()

    bm_leg = leg_pb.bone.matrix_local.to_3x3()
    leg_pb.rotation_mode = 'QUATERNION'
    leg_pb.rotation_quaternion = (bm_leg.inverted() @ R_up_world.inverted() @ R_leg_world @ bm_leg).to_quaternion()

    sign = +1.0 if side_prefix == 'L' else -1.0
    R_foot_world = (
        mathutils.Matrix.Rotation(math.radians(-sign * toe_out_deg), 3, 'Z')
        @ mathutils.Matrix.Rotation(math.radians(-foot_world_deg), 3, 'X')
    )
    bm_foot = foot_pb.bone.matrix_local.to_3x3()
    foot_pb.rotation_mode = 'QUATERNION'
    foot_pb.rotation_quaternion = (bm_foot.inverted() @ R_leg_world.inverted() @ R_foot_world @ bm_foot).to_quaternion()


def set_clown_leg_fk(arm, s, thigh_fwd, knee_bend, foot_pitch=0.0):
    """Bring wide A-pose legs cleanly inward to hip-width during jump animations."""
    sign = +1.0 if s == 'L' else -1.0
    # Wide A-pose rest thighs splay ~16 deg outward; adduct by -13 deg inward first
    world_rot_to_pose(arm.pose.bones[f'{s}_Thigh'], [((0, 1, 0), -sign * 13.0), ((1, 0, 0), -thigh_fwd)])
    world_rot_to_pose(arm.pose.bones[f'{s}_Calf'],  [((1, 0, 0), knee_bend)])
    world_rot_to_pose(arm.pose.bones[f'{s}_Foot'],  [((1, 0, 0), -foot_pitch)])


def create_action(arm, name, frames, pose_fn):
    act = bpy.data.actions.new(name=name)
    act.use_fake_user = True
    if not arm.animation_data:
        arm.animation_data_create()
    arm.animation_data.use_nla = False
    arm.animation_data.action = None

    samples = []
    for fi in range(frames + 1):
        t = fi / float(frames)
        reset_pose(arm)
        pose_fn(t)
        snap = {}
        for pb in arm.pose.bones:
            snap[pb.name] = (
                pb.rotation_quaternion.copy(),
                pb.location.copy() if pb.name == 'Hip' else None,
            )
        samples.append(snap)

    bpy.context.scene.frame_start = 0
    arm.animation_data.action = act
    prev_quats = {}
    for fi, snap in enumerate(samples):
        frame = fi
        for pb in arm.pose.bones:
            q, loc = snap[pb.name]
            q = q.copy()
            if pb.name in prev_quats and prev_quats[pb.name].dot(q) < 0.0:
                q.negate()
            prev_quats[pb.name] = q.copy()
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion = q
            pb.keyframe_insert(data_path='rotation_quaternion', frame=frame)
            if loc is not None:
                pb.location = loc
                pb.keyframe_insert(data_path='location', frame=frame)

    if hasattr(act, 'fcurves'):
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = 'LINEAR'

    track = arm.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name=name, start=0, action=act)
    strip.name = name
    arm.animation_data.action = None
    return act


def build_animations(arm):
    hip_rest_l   = arm.data.bones['L_Thigh'].head_local
    knee_rest_l  = arm.data.bones['L_Calf'].head_local
    ankle_rest_l = arm.data.bones['L_Foot'].head_local
    L_leg_total  = (knee_rest_l - hip_rest_l).length + (ankle_rest_l - knee_rest_l).length
    hip_y_rest   = hip_rest_l.y
    ankle_z_flat = ankle_rest_l.z
    ankle_y_rest = ankle_rest_l.y
    # Clown rest pose is wide A-pose (~0.32m); pull inward cleanly to natural hip-width stance!
    stance_x = 0.135
    dy_ab = 0.105  # Big clown shoes have a slightly longer forward ball distance
    ball_z_rest = 0.018
    dz_ab = max(0.01, ankle_z_flat - ball_z_rest)
    print(f"CircusClown leg geom: L_leg={L_leg_total:.4f} hip_y={hip_y_rest:+.4f} ankle_rest=({ankle_rest_l.x:+.3f},{ankle_y_rest:+.3f},{ankle_z_flat:+.3f}) -> stance_x={stance_x}")

    # 1. Idle (48f = 2.0s): Playful, upright theatrical bounce & curious head tilt
    def pose_idle(t):
        ang = 2.0 * math.pi * t
        breath = math.sin(ang)
        bob = -0.002 + 0.008 * math.sin(2.0 * ang)
        world_rot_to_pose(arm.pose.bones['Hip'], [((0, 0, 1), 3.8 * breath), ((0, 1, 0), 2.2 * math.cos(ang))], loc_world=(0.012 * breath, 0.0, bob))
        world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 1.5 - 1.4 * breath), ((0, 0, 1), -2.0 * breath)])
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 1.5 - 1.6 * breath)])
        world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 1.2 - 1.4 * breath)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -2.0 + 1.8 * breath), ((0, 0, 1), 7.0 * breath), ((0, 1, 0), 4.5 * math.cos(ang))])
        # Relaxed arms lowered cleanly from T-pose with natural ~24 deg elbow flexion
        set_tpose_arm(arm, 'L', drop_deg=75.0 - 2.0 * breath, fwd_deg=-2.0 + 2.5 * breath, elbow_deg=24.0 + 3.5 * breath, in_deg=10.0)
        set_tpose_arm(arm, 'R', drop_deg=75.0 + 2.0 * breath, fwd_deg=-2.0 - 2.5 * breath, elbow_deg=24.0 - 3.5 * breath, in_deg=10.0)
        solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest + 0.005, ankle_z_flat), 0.0, toe_out_deg=11.0)
        solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.035, ankle_z_flat), 0.0, toe_out_deg=11.0)

    # 2. Walk & CoastWalk: Upright, bouncy theatrical clown stride with true heel-strike & straight passing leg!
    def make_walk_pose(stride_len=1.00):
        # Center stride symmetrically under hip_y_rest so supporting leg stands tall (~6-deg) at passing
        # and lead leg enters contact cleanly (~10-deg knee, +14-deg heel-strike dorsiflexion)!
        y_center = hip_y_rest + 0.015
        y_ball_start = y_center - dy_ab - 0.25 * stride_len
        V = stride_len
        PEEL_MAX = 24.0
        track_x = 0.130

        def leg_target(s_pref, u):
            sign = +1.0 if s_pref == 'L' else -1.0
            u = u % 1.0
            if u <= 0.50:
                y_ball = y_ball_start + V * u
                if u < 0.10:
                    s0 = smoothstep(0.0, 0.10, u)
                    wfoot = 14.0 * (1.0 - s0)
                    ankle_y = y_ball + dy_ab
                    ankle_z = ankle_z_flat + 0.009 * (1.0 - s0)
                elif u < 0.35:
                    wfoot = 0.0
                    ankle_y = y_ball + dy_ab
                    ankle_z = ankle_z_flat
                else:
                    s_peel = smoothstep(0.35, 0.50, u)
                    peel_deg = PEEL_MAX * s_peel
                    wfoot = -peel_deg
                    rad = math.radians(peel_deg)
                    ankle_y = y_ball + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    ankle_z = ball_z_rest + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                return (sign * track_x, ankle_y, ankle_z), wfoot
            else:
                rad_end = math.radians(PEEL_MAX)
                y_ball_end = y_ball_start + V * 0.50
                y0 = y_ball_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = ball_z_rest + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)
                y1 = y_ball_start + dy_ab
                z1 = ankle_z_flat + 0.009

                s = (u - 0.50) / 0.50
                sy = smoothstep(0.0, 1.0, s) + 0.025 * math.sin(math.pi * s) * (s ** 1.35)
                ankle_y = y0 + (y1 - y0) * sy
                lift = math.sin(math.pi * (s ** 0.85))
                ankle_z = z0 + (z1 - z0) * smoothstep(0.0, 1.0, s) + 0.092 * lift

                if s < 0.32:
                    wfoot = -PEEL_MAX + 8.0 * smoothstep(0.0, 0.32, s)
                elif s < 0.76:
                    wfoot = -16.0 + 20.0 * smoothstep(0.32, 0.76, s)
                else:
                    wfoot = 4.0 + 10.0 * smoothstep(0.76, 1.0, s)
                return (sign * (track_x + 0.014 * math.sin(math.pi * s)), ankle_y, ankle_z), wfoot

        def pose_walk(t):
            ang = 2.0 * math.pi * t
            c = math.cos(ang)
            s = math.sin(ang)
            # Upright passing peak (+0.026 clamped by leg reach -> straight ~6-deg stance leg)
            # and subtle contact dip (-0.014 -> ~10-deg lead knee with crisp heel-strike!)
            bounce = 0.006 - 0.020 * math.cos(2.0 * ang)

            world_rot_to_pose(arm.pose.bones['Hip'], [
                ((0, 0, 1), -8.5 * c),
                ((0, 1, 0), -4.0 * s),
            ], loc_world=(0.022 * s, 0.0, bounce))

            targets = {
                'L': leg_target('L', t),
                'R': leg_target('R', (t + 0.5) % 1.0),
            }
            bpy.context.view_layer.update()
            max_z_drop = 0.0
            for sp, u_s in (('L', t % 1.0), ('R', (t + 0.5) % 1.0)):
                if u_s <= 0.50:
                    tgt = targets[sp][0]
                    hip_w = arm.matrix_world @ arm.pose.bones[f'{sp}_Thigh'].head
                    horiz = math.hypot(tgt[0] - hip_w.x, tgt[1] - hip_w.y)
                    safe_reach = L_leg_total * 0.996
                    max_dz = math.sqrt(max(0.01, safe_reach * safe_reach - horiz * horiz))
                    z_limit = tgt[2] + max_dz
                    if hip_w.z > z_limit:
                        max_z_drop = min(max_z_drop, z_limit - hip_w.z)
            if max_z_drop < -1e-5:
                world_rot_to_pose(arm.pose.bones['Hip'], [
                    ((0, 0, 1), -8.5 * c),
                    ((0, 1, 0), -4.0 * s),
                ], loc_world=(0.022 * s, 0.0, bounce + max_z_drop))

            world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 2.5 + 1.5 * math.cos(2.0 * ang)), ((0, 0, 1),  5.2 * c), ((0, 1, 0), 1.6 * s)])
            world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 2.0), ((0, 0, 1),  5.6 * c), ((0, 1, 0), 1.5 * s)])
            world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 1.6), ((0, 0, 1),  4.6 * c), ((0, 1, 0), 0.9 * s)])
            world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -3.5 - 1.2 * math.cos(2.0 * ang)), ((0, 0, 1), -6.5 * c), ((0, 1, 0), -2.2 * s)])

            # Relaxed natural counter-swinging clown arms with clear anatomical elbow flexion (20-44 deg!)
            c_lag = math.cos(ang - 0.35)
            arm_sw = 18.0 * c
            set_tpose_arm(arm, 'L', drop_deg=76.0, fwd_deg=-5.0 - arm_sw, elbow_deg=20.0 + 24.0 * max(0.0, -c_lag), in_deg=11.0)
            set_tpose_arm(arm, 'R', drop_deg=76.0, fwd_deg=-5.0 + arm_sw, elbow_deg=20.0 + 24.0 * max(0.0,  c_lag), in_deg=11.0)

            for sp in ('L', 'R'):
                tgt, wfoot = targets[sp]
                solve_two_bone_leg_ik(arm, sp, tgt, foot_world_deg=wfoot, toe_out_deg=10.0)
        return pose_walk

    # 3. Run (16f = 0.667s): Energetic theatrical clown sprint with true 88-104 deg bent sprinter elbows!
    def pose_run(t):
        ang = 2.0 * math.pi * t
        c = math.cos(ang)
        s = math.sin(ang)
        dz_pelvis = -0.022 - 0.050 * math.sin(2.0 * ang)

        world_rot_to_pose(arm.pose.bones['Hip'], [
            ((1, 0, 0), 9.5 + 2.2 * math.cos(2.0 * ang)),
            ((0, 0, 1), -10.5 * c),
            ((0, 1, 0), -3.5 * s),
        ], loc_world=(0.018 * s, 0.0, dz_pelvis))

        world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 4.5), ((0, 0, 1),  6.0 * c)])
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 4.5), ((0, 0, 1),  6.5 * c)])
        world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 3.5), ((0, 0, 1),  5.5 * c)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -11.5), ((0, 0, 1), -7.5 * c)])

        # Athletic 90-deg bent sprinter elbows pumping cleanly across torso (never straight toward knees!)
        arm_sw = 34.0 * c
        set_tpose_arm(arm, 'L', drop_deg=74.0, fwd_deg=-10.0 - arm_sw, elbow_deg=88.0 + 16.0 * max(0.0, -c), in_deg=14.0)
        set_tpose_arm(arm, 'R', drop_deg=74.0, fwd_deg=-10.0 + arm_sw, elbow_deg=88.0 + 16.0 * max(0.0,  c), in_deg=14.0)

        RUN_STANCE = 0.34
        RUN_STRIDE = 1.78
        y_ball_0 = hip_y_rest + 0.01 - dy_ab - 0.15 * RUN_STRIDE
        track_x = 0.125
        PEEL_RUN = 30.0

        def run_leg_target(sp, u):
            sign = +1.0 if sp == 'L' else -1.0
            u = u % 1.0
            if u <= RUN_STANCE:
                y_ball = y_ball_0 + RUN_STRIDE * u
                if u < 0.08:
                    s0 = smoothstep(0.0, 0.08, u)
                    wfoot = 8.0 * (1.0 - s0)
                    ay = y_ball + dy_ab
                    az = ankle_z_flat + 0.006 * (1.0 - s0)
                elif u < 0.22:
                    wfoot = 0.0
                    ay = y_ball + dy_ab
                    az = ankle_z_flat
                else:
                    sp_peel = smoothstep(0.22, RUN_STANCE, u)
                    peel = PEEL_RUN * sp_peel
                    wfoot = -peel
                    rad = math.radians(peel)
                    ay = y_ball + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    az = ball_z_rest + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                return (sign * track_x, ay, az), wfoot
            else:
                rad_end = math.radians(PEEL_RUN)
                y_ball_end = y_ball_0 + RUN_STRIDE * RUN_STANCE
                y0 = y_ball_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = ball_z_rest + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)
                y1 = y_ball_0 + dy_ab
                z1 = ankle_z_flat + 0.006

                sf = (u - RUN_STANCE) / (1.0 - RUN_STANCE)
                if sf < 0.55:
                    k = smoothstep(0.0, 0.55, sf)
                    ay = y0 * (1.0 - k) + (hip_y_rest + 0.08) * k
                    az = z0 * (1.0 - k) + (ankle_z_flat + 0.26) * k
                    wfoot = -PEEL_RUN * (1.0 - k) - 22.0 * k
                else:
                    k = smoothstep(0.55, 1.0, sf)
                    drive_arch = math.sin(math.pi * k)
                    ay = (hip_y_rest + 0.08) * (1.0 - k) + y1 * k - 0.09 * drive_arch
                    az = (ankle_z_flat + 0.26) * (1.0 - k) + z1 * k + 0.07 * drive_arch
                    wfoot = -22.0 * (1.0 - k) + 8.0 * k
                return (sign * track_x, ay, az), wfoot

        for sp, u_s in (('L', t), ('R', (t + 0.5) % 1.0)):
            tgt, wfoot = run_leg_target(sp, u_s)
            solve_two_bone_leg_ik(arm, sp, tgt, foot_world_deg=wfoot, toe_out_deg=10.0)

    # 4. JumpStart (8f), JumpAir (16f), JumpLand (8f) — dynamic bent elbows + hip-width IK legs!
    def pose_jump_start(t):
        crouch = math.sin(math.pi * min(1.0, t * 1.5)) if t < 0.55 else 0.0
        launch = smoothstep(0.45, 1.0, t)
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 9.0 * crouch - 3.0 * launch)],
                          loc_world=(0.0, 0.0, -0.12 * crouch + 0.07 * launch))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 8.0 * crouch - 3.0 * launch)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -10.0 * crouch)])
        set_tpose_arm(arm, 'L', drop_deg=70.0 - 14.0 * launch, fwd_deg=-18.0 * crouch + 16.0 * launch, elbow_deg=64.0, in_deg=12.0)
        set_tpose_arm(arm, 'R', drop_deg=70.0 - 14.0 * launch, fwd_deg=-18.0 * crouch + 16.0 * launch, elbow_deg=64.0, in_deg=12.0)
        if launch < 0.15:
            solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest + 0.015, ankle_z_flat), 0.0, toe_out_deg=10.0)
            solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.015, ankle_z_flat), 0.0, toe_out_deg=10.0)
        else:
            solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest - 0.10 * launch, ankle_z_flat + 0.18 * launch), -16.0 * launch, toe_out_deg=10.0)
            solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.09 * launch, ankle_z_flat + 0.12 * launch), -16.0 * launch, toe_out_deg=10.0)

    def pose_jump_air(t):
        ang = 2.0 * math.pi * t
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 5.0)], loc_world=(0.0, 0.0, 0.08 + 0.02 * math.sin(ang)))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 3.5)])
        set_tpose_arm(arm, 'L', drop_deg=56.0 + 4.0 * math.sin(ang), fwd_deg=14.0, elbow_deg=68.0, in_deg=14.0)
        set_tpose_arm(arm, 'R', drop_deg=56.0 + 4.0 * math.sin(ang), fwd_deg=14.0, elbow_deg=68.0, in_deg=14.0)
        solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest - 0.12 - 0.02 * math.sin(ang), ankle_z_flat + 0.28), -20.0, toe_out_deg=10.0)
        solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.10 + 0.02 * math.sin(ang), ankle_z_flat + 0.18), -20.0, toe_out_deg=10.0)

    def pose_jump_land(t):
        impact = math.sin(math.pi * t)
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 9.0 * impact)], loc_world=(0.0, 0.0, -0.01 - 0.11 * impact))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 7.0 * impact)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -7.0 * impact)])
        set_tpose_arm(arm, 'L', drop_deg=68.0 - 8.0 * impact, fwd_deg=6.0, elbow_deg=48.0 + 14.0 * impact, in_deg=12.0)
        set_tpose_arm(arm, 'R', drop_deg=68.0 - 8.0 * impact, fwd_deg=6.0, elbow_deg=48.0 + 14.0 * impact, in_deg=12.0)
        solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest + 0.005, ankle_z_flat), 0.0, toe_out_deg=10.0)
        solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.030, ankle_z_flat), 0.0, toe_out_deg=10.0)

    create_action(arm, "Idle",      48, pose_idle)
    create_action(arm, "Walk",      24, make_walk_pose(0.96))
    create_action(arm, "CoastWalk", 22, make_walk_pose(1.00))
    create_action(arm, "Run",       16, pose_run)
    create_action(arm, "JumpStart",  8, pose_jump_start)
    create_action(arm, "JumpAir",   16, pose_jump_air)
    create_action(arm, "JumpLand",   8, pose_jump_land)

    arm.animation_data.use_nla = True
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False

    return {'Walk': 0.96, 'CoastWalk': 1.00, 'Run': 2.02}


def export_glb(out_path, stride_map):
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    bpy.context.scene.render.fps = FPS
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_jpeg_quality=82,
        export_skins=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_nla_strips=True,
        export_optimize_animation_size=True,
        export_def_bones=False,
    )
    with open(out_path, 'rb') as f:
        data = f.read()
    json_len = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20 + json_len].decode('utf-8'))
    bin_chunk = data[20 + json_len:]

    doc.setdefault('extras', {})['quadrupedRig'] = {
        'rigFamily': 'biped-clown',
        'coastWalkRate': 1.16,
        'coastRunRate': 1.22,
    }
    for anim in doc.get('animations', []):
        name = anim.get('name')
        if name in stride_map:
            anim.setdefault('extras', {})['contactStrideLength'] = round(stride_map[name], 4)

    new_json = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    new_json += b' ' * ((4 - (len(new_json) % 4)) % 4)
    total_len = 12 + 8 + len(new_json) + len(bin_chunk)
    out_bytes = data[:8] + struct.pack('<I', total_len) + struct.pack('<II', len(new_json), 0x4E4F534A) + new_json + bin_chunk
    with open(out_path, 'wb') as f:
        f.write(out_bytes)
    print(f"Exported {out_path} ({len(out_bytes) / 1024:.1f} KB)")


def main():
    clear_scene()
    arm, mesh = import_source(in_glb)
    flatten_hierarchy_and_normalize(arm, mesh)
    optimize_mesh_and_materials(mesh)
    merge_twist_bones(arm, mesh)
    stride_map = build_animations(arm)
    export_glb(out_glb, stride_map)


if __name__ == "__main__":
    main()
