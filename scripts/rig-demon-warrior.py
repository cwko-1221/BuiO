"""
Optimize, clean, and animate the Demon Warrior GLB for Moonbay Coast 3D & Pet Paradise.

Input:  Tripo rigged Demon Warrior GLB (53 bones, A-pose, flat barefoot on Z=0)
Output: Optimized & animated GLB at pet-app/src/coast/assets/demon-warrior.glb
        - Normalized height = 1.53m, feet grounded at Z = 0, facing -Y (glTF +Z)
        - Welded UV seams + decimation (~10k tris), 1024 basecolor + 512 aux textures (< 950 KB)
        - Clean 25-bone skeleton (finger chains merged into L_Hand / R_Hand)
        - Exact 2-bone analytical leg IK for zero-slide, ±1mm floor-locked powerful warrior walk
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
TARGET_TRIS = 10200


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

    foot_pts = [p for p in pts if p.z < min_z + span_z * 0.10]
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
    print(f"Normalized DemonWarrior X=[{min(p.x for p in pts2):.3f},{max(p.x for p in pts2):.3f}] "
          f"Y=[{min(p.y for p in pts2):.3f},{max(p.y for p in pts2):.3f}] "
          f"Z=[{min(p.z for p in pts2):.3f},{max(p.z for p in pts2):.3f}]")


def optimize_mesh_and_materials(mesh):
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(mesh.data)
    bm.free()
    mesh.data.update()

    cur_tris = len(mesh.data.polygons)
    if cur_tris > TARGET_TRIS:
        bpy.ops.object.select_all(action='DESELECT')
        mesh.select_set(True)
        bpy.context.view_layer.objects.active = mesh
        dec = mesh.modifiers.new(name="Decimate", type='DECIMATE')
        dec.decimate_type = 'COLLAPSE'
        dec.ratio = clamp(TARGET_TRIS / float(cur_tris), 0.15, 0.95)
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_move_to_index(modifier=dec.name, index=0)
        bpy.ops.object.modifier_apply(modifier=dec.name)

    for p in mesh.data.polygons:
        p.use_smooth = True
    mesh.data.validate(clean_customdata=False)
    mesh.data.update()
    print(f"Optimized DemonWarrior mesh: {len(mesh.data.vertices)} verts, {len(mesh.data.polygons)} tris")

    # Double-sided for hanging loincloth/tattered armor strips
    for mat in mesh.data.materials:
        if mat:
            mat.use_backface_culling = False

    tmp_dir = tempfile.mkdtemp(prefix="demon_warrior_tex_")
    for img in list(bpy.data.images):
        try:
            img.pixels[0]
        except Exception:
            continue
        w, h = img.size[0], img.size[1]
        if w == 0 or h == 0:
            continue
        nl = img.name.lower()
        is_base = "basecolor" in nl or "albedo" in nl or "diffuse" in nl
        target = 1024 if is_base else 512
        if max(w, h) > target:
            img.scale(target, target)
        ext = ".jpg" if (is_base or "normal" in nl or "rm" in nl) else ".png"
        out_p = os.path.join(tmp_dir, os.path.splitext(img.name)[0] + ext)
        img.filepath_raw = out_p
        img.file_format = 'JPEG' if ext == ".jpg" else 'PNG'
        bpy.context.scene.render.image_settings.quality = 82
        img.save()
        img.pack()
        print(f"Texture {img.name}: {w}x{h} -> {img.size[0]}x{img.size[1]} ({img.file_format})")

    mesh.name = "DemonWarrior"
    mesh.data.name = "DemonWarriorMesh"


def merge_finger_bones(arm, mesh):
    finger_tokens = ('Pinky', 'Ring', 'Mid', 'Index', 'Thumb')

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
    for b in list(arm.data.bones):
        if any(tok in b.name for tok in finger_tokens):
            dst = 'L_Hand' if b.name.startswith('L_') else 'R_Hand'
            transfer_vg(b.name, dst)
            removed.append(b.name)

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for bname in removed:
        eb = arm.data.edit_bones.get(bname)
        if eb:
            arm.data.edit_bones.remove(eb)
    # Fix L_ToeBase / R_ToeBase tail so it stays cleanly horizontal at ball height
    for s in ('L', 'R'):
        ft = arm.data.edit_bones[f'{s}_Foot']
        tb = arm.data.edit_bones[f'{s}_ToeBase']
        tb.head = ft.tail.copy()
        tb.tail = mathutils.Vector((tb.head.x, tb.head.y - 0.085, max(0.015, tb.head.z)))
    bpy.ops.object.mode_set(mode='OBJECT')

    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    print(f"Merged {len(removed)} finger bones; final bone count = {len(arm.data.bones)}")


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


def solve_two_bone_leg_ik(arm, side_prefix, target_ankle_world, foot_world_deg=0.0, toe_pitch=0.0):
    """Exact analytical 2-bone leg IK for L_Thigh/L_Calf/L_Foot/L_ToeBase (or R_*)."""
    up_pb = arm.pose.bones[f'{side_prefix}_Thigh']
    leg_pb = arm.pose.bones[f'{side_prefix}_Calf']
    foot_pb = arm.pose.bones[f'{side_prefix}_Foot']
    toe_pb = arm.pose.bones[f'{side_prefix}_ToeBase']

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
    v2 = (mathutils.Vector(target_ankle_world) - knee_world)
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
        mathutils.Matrix.Rotation(math.radians(-sign * 5.0), 3, 'Z')
        @ mathutils.Matrix.Rotation(math.radians(-foot_world_deg), 3, 'X')
    )
    bm_foot = foot_pb.bone.matrix_local.to_3x3()
    foot_pb.rotation_mode = 'QUATERNION'
    foot_pb.rotation_quaternion = (bm_foot.inverted() @ R_leg_world.inverted() @ R_foot_world @ bm_foot).to_quaternion()

    world_rot_to_pose(toe_pb, [((1, 0, 0), -toe_pitch)])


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


def set_warrior_arms(arm, l_fwd=0.0, r_fwd=0.0, l_out=0.0, r_out=0.0, l_elbow=20.0, r_elbow=20.0):
    """
    Demon Warrior starts in a relaxed ~32-deg A-pose (arms already angled down-and-out).
    - l_out > 0 lifts arm slightly outward away from body (more imposing silhouette)
    - l_fwd > 0 swings arm FORWARD (-Y)
    - l_elbow > 0 bends forearm anatomically FORWARD (-Y / up toward chest)
    """
    world_rot_to_pose(arm.pose.bones['L_Upperarm'], [
        ((0, 1, 0), -l_out),
        ((1, 0, 0), -l_fwd),
    ])
    world_rot_to_pose(arm.pose.bones['R_Upperarm'], [
        ((0, 1, 0),  r_out),
        ((1, 0, 0), -r_fwd),
    ])
    # Forearm starts pointing mostly downward (-Z) and slightly outward (±X):
    # Rotating around +X by -l_elbow bends the forearm forward (-Y) & up!
    world_rot_to_pose(arm.pose.bones['L_Forearm'], [((1, 0, 0), -l_elbow), ((0, 0, 1), -8.0)])
    world_rot_to_pose(arm.pose.bones['R_Forearm'], [((1, 0, 0), -r_elbow), ((0, 0, 1),  8.0)])


def set_warrior_leg_fk(arm, s, thigh_fwd, knee_bend, foot_pitch=0.0, splay=0.0):
    sign = +1.0 if s == 'L' else -1.0
    world_rot_to_pose(arm.pose.bones[f'{s}_Thigh'], [((0, 1, 0), sign * splay), ((1, 0, 0), -thigh_fwd)])
    world_rot_to_pose(arm.pose.bones[f'{s}_Calf'],  [((1, 0, 0), knee_bend)])
    world_rot_to_pose(arm.pose.bones[f'{s}_Foot'],  [((1, 0, 0), -foot_pitch)])


def build_animations(arm):
    hip_rest_l   = arm.data.bones['L_Thigh'].head_local
    knee_rest_l  = arm.data.bones['L_Calf'].head_local
    ankle_rest_l = arm.data.bones['L_Foot'].head_local
    ball_rest_l  = arm.data.bones['L_ToeBase'].head_local
    L_leg_total  = (knee_rest_l - hip_rest_l).length + (ankle_rest_l - knee_rest_l).length
    hip_y_rest   = hip_rest_l.y
    ankle_z_flat = ankle_rest_l.z
    ankle_y_rest = ankle_rest_l.y
    ankle_x_rest = ankle_rest_l.x
    ball_y_rest  = ball_rest_l.y
    ball_z_rest  = ball_rest_l.z
    dy_ab = ankle_y_rest - ball_y_rest
    dz_ab = ankle_z_flat - ball_z_rest
    print(f"Warrior leg geom: L_leg={L_leg_total:.4f} hip_y={hip_y_rest:+.4f} ankle=({ankle_x_rest:+.3f},{ankle_y_rest:+.3f},{ankle_z_flat:+.3f})")

    # 1. Idle (48f = 2.0s): Powerful breathing combat-ready stance
    def pose_idle(t):
        ang = 2.0 * math.pi * t
        breath = math.sin(ang)
        world_rot_to_pose(arm.pose.bones['Hip'], [((0, 0, 1), 2.5 * breath)], loc_world=(0.0, 0.0, -0.015))
        world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 2.0 - 1.5 * breath)])
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 2.0 - 1.8 * breath)])
        world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 1.5 - 1.8 * breath)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -3.0 + 2.0 * breath), ((0, 0, 1), 4.0 * math.sin(ang))])
        # Adduct -13 deg from the 32-deg A-pose so arms hang powerfully by his sides (rest elbow already bends ~24 deg)
        set_warrior_arms(arm, l_fwd=-2.0 + 2.0 * breath, r_fwd=-2.0 - 2.0 * breath, l_out=-13.0 + 1.5 * breath, r_out=-13.0 + 1.5 * breath, l_elbow=8.0 + 2.5 * breath, r_elbow=8.0 + 2.5 * breath)
        solve_two_bone_leg_ik(arm, 'L', (+ankle_x_rest, ankle_y_rest - 0.025, ankle_z_flat), 0.0, 0.0)
        solve_two_bone_leg_ik(arm, 'R', (-ankle_x_rest, ankle_y_rest + 0.025, ankle_z_flat), 0.0, 0.0)

    # 2. Walk & CoastWalk: Confident, grounded armored warrior stride using exact 2-bone IK!
    def make_walk_pose(stride_len=1.22):
        y_ball_start = hip_y_rest - dy_ab - 0.24 * stride_len
        V = stride_len
        PEEL_MAX = 26.0
        track_x = 0.125  # Confident masculine warrior foot stance (shoulder-aligned, never knock-kneed)

        def leg_target(s_pref, u):
            sign = +1.0 if s_pref == 'L' else -1.0
            u = u % 1.0
            if u <= 0.50:
                y_ball = y_ball_start + V * u
                if u < 0.08:
                    s0 = smoothstep(0.0, 0.08, u)
                    wfoot = 10.0 * (1.0 - s0)
                    ankle_y = y_ball + dy_ab
                    ankle_z = ankle_z_flat + 0.004 * (1.0 - s0)
                    toe_p = 0.0
                elif u < 0.34:
                    wfoot = 0.0
                    ankle_y = y_ball + dy_ab
                    ankle_z = ankle_z_flat
                    toe_p = 0.0
                else:
                    s_peel = smoothstep(0.34, 0.50, u)
                    peel_deg = PEEL_MAX * s_peel
                    wfoot = -peel_deg
                    rad = math.radians(peel_deg)
                    ankle_y = y_ball + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    ankle_z = ball_z_rest + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                    toe_p = peel_deg
                return (sign * track_x, ankle_y, ankle_z), wfoot, toe_p
            else:
                rad_end = math.radians(PEEL_MAX)
                y_ball_end = y_ball_start + V * 0.50
                y0 = y_ball_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = ball_z_rest + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)
                y1 = y_ball_start + dy_ab
                z1 = ankle_z_flat + 0.004

                s = (u - 0.50) / 0.50
                sy = smoothstep(0.0, 1.0, s) + 0.03 * math.sin(math.pi * s) * (s ** 1.4)
                ankle_y = y0 + (y1 - y0) * sy
                lift = math.sin(math.pi * (s ** 0.85))
                ankle_z = z0 + (z1 - z0) * smoothstep(0.0, 1.0, s) + 0.088 * lift

                if s < 0.32:
                    wfoot = -PEEL_MAX + 8.0 * smoothstep(0.0, 0.32, s)
                    toe_p = PEEL_MAX * (1.0 - smoothstep(0.0, 0.28, s))
                elif s < 0.78:
                    wfoot = -18.0 + 20.0 * smoothstep(0.32, 0.78, s)
                    toe_p = 0.0
                else:
                    wfoot = 2.0 + 8.0 * smoothstep(0.78, 1.0, s)
                    toe_p = 0.0
                return (sign * (track_x + 0.012 * math.sin(math.pi * s)), ankle_y, ankle_z), wfoot, toe_p

        def pose_walk(t):
            ang = 2.0 * math.pi * t
            c = math.cos(ang)
            s = math.sin(ang)
            bounce = -0.024 - 0.014 * math.cos(2.0 * ang)

            world_rot_to_pose(arm.pose.bones['Hip'], [
                ((0, 0, 1), -8.5 * c),
                ((0, 1, 0), -3.6 * s),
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
                    safe_reach = L_leg_total * 0.990
                    max_dz = math.sqrt(max(0.01, safe_reach * safe_reach - horiz * horiz))
                    z_limit = tgt[2] + max_dz
                    if hip_w.z > z_limit:
                        max_z_drop = min(max_z_drop, z_limit - hip_w.z)
            if max_z_drop < -1e-5:
                world_rot_to_pose(arm.pose.bones['Hip'], [
                    ((0, 0, 1), -8.5 * c),
                    ((0, 1, 0), -3.6 * s),
                ], loc_world=(0.022 * s, 0.0, bounce + max_z_drop))

            # Broad commanding shoulders counter-rotating naturally against pelvis
            world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 3.0 + 1.5 * math.cos(2.0 * ang)), ((0, 0, 1),  5.2 * c), ((0, 1, 0),  1.4 * s)])
            world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 2.5), ((0, 0, 1),  6.0 * c), ((0, 1, 0),  1.4 * s)])
            world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 2.0), ((0, 0, 1),  5.2 * c), ((0, 1, 0),  0.8 * s)])
            world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -5.0 - 1.2 * math.cos(2.0 * ang)), ((0, 0, 1), -7.5 * c), ((0, 1, 0), -1.2 * s)])

            # Relaxed athletic warrior arm swing: adducted -14 deg beside ribs, real rear backswing past hips,
            # subtle extra elbow bend (model rest elbow already has ~24 deg flexion, avoiding zombie reach!)
            c_lag = math.cos(ang - 0.55)
            arm_sw = 18.0 * c
            set_warrior_arms(
                arm,
                l_fwd=-6.0 - arm_sw, r_fwd=-6.0 + arm_sw,
                l_out=-14.0, r_out=-14.0,
                l_elbow=4.0 + 14.0 * max(0.0, -c_lag),
                r_elbow=4.0 + 14.0 * max(0.0,  c_lag),
            )

            for sp in ('L', 'R'):
                tgt, wfoot, toe_p = targets[sp]
                solve_two_bone_leg_ik(arm, sp, tgt, foot_world_deg=wfoot, toe_pitch=toe_p)
        return pose_walk

    # 3. Run (16f = 0.667s): Heroic charging demon-warrior sprint with exact stance IK + smooth flight arc!
    def pose_run(t):
        ang = 2.0 * math.pi * t
        c = math.cos(ang)
        s = math.sin(ang)
        # Smooth continuous vertical oscillation (NO flat clamp!):
        # Mid-stance absorption dip at u=0.125/0.625 (ang=pi/4, 5pi/4 -> sin(2*ang)=+1 -> dz=-0.105)
        # Aerial flight apex at u=0.375/0.875 (ang=3pi/4, 7pi/4 -> sin(2*ang)=-1 -> dz=+0.015)
        dz_pelvis = -0.045 - 0.058 * math.sin(2.0 * ang)

        world_rot_to_pose(arm.pose.bones['Hip'], [
            ((1, 0, 0), 11.0 + 2.5 * math.cos(2.0 * ang)),
            ((0, 0, 1), -11.0 * c),
            ((0, 1, 0), -3.5 * s),
        ], loc_world=(0.018 * s, 0.0, dz_pelvis))

        world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 5.0), ((0, 0, 1),  6.5 * c)])
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 5.0), ((0, 0, 1),  7.0 * c)])
        world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 4.0), ((0, 0, 1),  6.0 * c)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -14.0), ((0, 0, 1), -8.0 * c)])

        # Tight athletic sprinter arms pumping past the ribs (adducted -14 deg, 70-92 deg total elbow bend)
        arm_sw = 34.0 * c
        set_warrior_arms(
            arm,
            l_fwd=-10.0 - arm_sw, r_fwd=-10.0 + arm_sw,
            l_out=-14.0, r_out=-14.0,
            l_elbow=48.0 + 18.0 * max(0.0, -c),
            r_elbow=48.0 + 18.0 * max(0.0,  c),
        )

        # Exact 2-bone IK sprint cycle:
        # Stance u in [0.00, 0.34]: locked track_x, constant linear ground sweep, clean mid-stance to toe-off
        # Flight & recovery u in [0.34, 1.00]: tucked heel near glute -> high forward knee drive -> strike!
        RUN_STANCE = 0.34
        RUN_STRIDE = 1.92  # model-local meters per full cycle -> scaled 2.13m / 0.667s = 3.20 m/s
        y_ball_0 = hip_y_rest - dy_ab - 0.14 * RUN_STRIDE
        track_x = 0.115
        PEEL_RUN = 34.0

        def run_leg_target(sp, u):
            sign = +1.0 if sp == 'L' else -1.0
            u = u % 1.0
            if u <= RUN_STANCE:
                y_ball = y_ball_0 + RUN_STRIDE * u
                if u < 0.08:
                    s0 = smoothstep(0.0, 0.08, u)
                    wfoot = 6.0 * (1.0 - s0)
                    ay = y_ball + dy_ab
                    az = ankle_z_flat + 0.006 * (1.0 - s0)
                    tp = 0.0
                elif u < 0.22:
                    wfoot = 0.0
                    ay = y_ball + dy_ab
                    az = ankle_z_flat
                    tp = 0.0
                else:
                    sp_peel = smoothstep(0.22, RUN_STANCE, u)
                    peel = PEEL_RUN * sp_peel
                    wfoot = -peel
                    rad = math.radians(peel)
                    ay = y_ball + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    az = ball_z_rest + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                    tp = peel
                return (sign * track_x, ay, az), wfoot, tp
            else:
                rad_end = math.radians(PEEL_RUN)
                y_ball_end = y_ball_0 + RUN_STRIDE * RUN_STANCE
                y0 = y_ball_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = ball_z_rest + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)
                y1 = y_ball_0 + dy_ab
                z1 = ankle_z_flat + 0.006

                sf = (u - RUN_STANCE) / (1.0 - RUN_STANCE)
                # Compact glute fold (sf=0.25) -> high forward knee drive (sf=0.68) -> crisp strike (sf=1.0)
                if sf < 0.55:
                    k = smoothstep(0.0, 0.55, sf)
                    # Tuck foot close under pelvis (no horizontal kickback behind knee!)
                    ay = y0 * (1.0 - k) + (hip_y_rest + 0.06) * k
                    az = z0 * (1.0 - k) + (ankle_z_flat + 0.28) * k
                    wfoot = -PEEL_RUN * (1.0 - k) - 24.0 * k
                else:
                    k = smoothstep(0.55, 1.0, sf)
                    # Drive knee forward-up then descend briskly to forefoot/midfoot strike
                    drive_arch = math.sin(math.pi * k)
                    ay = (hip_y_rest + 0.06) * (1.0 - k) + y1 * k - 0.10 * drive_arch
                    az = (ankle_z_flat + 0.28) * (1.0 - k) + z1 * k + 0.08 * drive_arch
                    wfoot = -24.0 * (1.0 - k) + 6.0 * k
                return (sign * track_x, ay, az), wfoot, 0.0

        for sp, u_s in (('L', t), ('R', (t + 0.5) % 1.0)):
            tgt, wfoot, tp = run_leg_target(sp, u_s)
            solve_two_bone_leg_ik(arm, sp, tgt, foot_world_deg=wfoot, toe_pitch=tp)

    # 4. JumpStart (8f), JumpAir (16f), JumpLand (8f)
    def pose_jump_start(t):
        crouch = math.sin(math.pi * min(1.0, t * 1.5)) if t < 0.55 else 0.0
        launch = smoothstep(0.45, 1.0, t)
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 10.0 * crouch - 4.0 * launch)],
                          loc_world=(0.0, 0.0, -0.14 * crouch + 0.08 * launch))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 10.0 * crouch - 4.0 * launch)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -12.0 * crouch)])
        set_warrior_arms(arm, l_fwd=-22.0 * crouch + 24.0 * launch, r_fwd=-22.0 * crouch + 24.0 * launch,
                         l_out=10.0, r_out=10.0, l_elbow=45.0, r_elbow=45.0)
        if launch < 0.15:
            solve_two_bone_leg_ik(arm, 'L', (+ankle_x_rest, ankle_y_rest, ankle_z_flat), 0.0, 0.0)
            solve_two_bone_leg_ik(arm, 'R', (-ankle_x_rest, ankle_y_rest, ankle_z_flat), 0.0, 0.0)
        else:
            set_warrior_leg_fk(arm, 'L', 20.0 * launch, 34.0 * launch, -18.0 * launch, 2.0)
            set_warrior_leg_fk(arm, 'R', -6.0 * launch, 18.0 * launch, -18.0 * launch, 2.0)

    def pose_jump_air(t):
        ang = 2.0 * math.pi * t
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 6.0)], loc_world=(0.0, 0.0, 0.08 + 0.025 * math.sin(ang)))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 4.0)])
        set_warrior_arms(arm, l_fwd=16.0, r_fwd=16.0, l_out=22.0 + 4.0 * math.sin(ang), r_out=22.0 + 4.0 * math.sin(ang), l_elbow=48.0, r_elbow=48.0)
        set_warrior_leg_fk(arm, 'L', 26.0 + 4.0 * math.sin(ang), 54.0, -22.0, 3.0)
        set_warrior_leg_fk(arm, 'R', -8.0 - 4.0 * math.sin(ang), 24.0, -22.0, 3.0)

    def pose_jump_land(t):
        impact = math.sin(math.pi * t)
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 10.0 * impact)], loc_world=(0.0, 0.0, -0.015 - 0.13 * impact))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 8.0 * impact)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -8.0 * impact)])
        set_warrior_arms(arm, l_fwd=8.0, r_fwd=8.0, l_out=14.0 * impact + 4.0, r_out=14.0 * impact + 4.0, l_elbow=32.0 + 18.0 * impact, r_elbow=32.0 + 18.0 * impact)
        solve_two_bone_leg_ik(arm, 'L', (+ankle_x_rest, ankle_y_rest - 0.02, ankle_z_flat), 0.0, 0.0)
        solve_two_bone_leg_ik(arm, 'R', (-ankle_x_rest, ankle_y_rest + 0.02, ankle_z_flat), 0.0, 0.0)

    create_action(arm, "Idle",      48, pose_idle)
    create_action(arm, "Walk",      24, make_walk_pose(1.16))
    create_action(arm, "CoastWalk", 22, make_walk_pose(1.22))
    create_action(arm, "Run",       16, pose_run)
    create_action(arm, "JumpStart",  8, pose_jump_start)
    create_action(arm, "JumpAir",   16, pose_jump_air)
    create_action(arm, "JumpLand",   8, pose_jump_land)

    arm.animation_data.use_nla = True
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False

    # Scaled at height=1.70 in Coast3D (scale=1.111):
    # CoastWalk: 1.22 * 1.111 / (22/24) = 1.479 m/s at 1.0x -> at 1.15x = 1.70 m/s (150 spm, 1.00x zero-slide!)
    return {'Walk': 1.16, 'CoastWalk': 1.22, 'Run': 2.20}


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
        'rigFamily': 'biped-warrior',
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
    merge_finger_bones(arm, mesh)
    stride_map = build_animations(arm)
    export_glb(out_glb, stride_map)


if __name__ == "__main__":
    main()
