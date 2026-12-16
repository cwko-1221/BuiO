"""
Optimize, clean, and animate Tripo biped 3D characters for Moonbay Coast 3D & Pet Paradise:
  --mode wooden    -> Wooden Drummer (short-legged playful bounce, arms hanging down + right-hand bat)
  --mode skeleton  -> Skeleton Warrior (T-pose arms analytically lowered + bent elbows, crisp bony march)
  --mode mystic    -> Mystic Hooded Mage (10-part robe joined, regal floor-robe glide-stride, steady glowing orb)

Usage:
  blender --background --python scripts/rig-tripo-trio.py -- <mode> <in.glb> <out.glb>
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
MODE = argv[0]
in_glb = argv[1]
out_glb = argv[2]

TARGET_HEIGHT = 1.53
FPS = 24
TARGET_TRIS = 10800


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
    # Remove stray detached floor tab (tripo_part_0) and loose front dangling cords (tripo_part_3/8),
    # weld each part individually BEFORE joining, and strip ONLY leg-bone weight bleed off hanging sleeves!
    if MODE == 'mystic':
        for o in list(bpy.context.scene.objects):
            if o.type == 'MESH' and o.name in ('tripo_part_0', 'tripo_part_3', 'tripo_part_8'):
                oname = o.name
                bpy.data.objects.remove(o, do_unlink=True)
                print(f"Removed stray mystic dangling part {oname}")
        for o in bpy.context.scene.objects:
            if o.type == 'MESH':
                bm = bmesh.new()
                bm.from_mesh(o.data)
                bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
                bm.to_mesh(o.data)
                bm.free()
        sleeve_side = {'tripo_part_1': 'R', 'tripo_part_9': 'L'}
        leg_prefixes = ('L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot', 'L_Toe', 'R_Toe', 'Hip', 'Pelvis')
        arm_prefixes = ('L_Upperarm', 'R_Upperarm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand')
        for o in bpy.context.scene.objects:
            if o.type == 'MESH' and o.name in sleeve_side:
                s = sleeve_side[o.name]
                fo_vg = o.vertex_groups.get(f'{s}_ForearmTwist02') or o.vertex_groups.get(f'{s}_Forearm') or o.vertex_groups.new(name=f'{s}_Forearm')
                leg_ids = {vg.index for vg in o.vertex_groups if vg.name.startswith(leg_prefixes)}
                cleaned = 0
                for v in o.data.vertices:
                    bleed = sum(g.weight for g in v.groups if g.group in leg_ids)
                    if bleed > 1e-4:
                        for g in list(v.groups):
                            if g.group in leg_ids:
                                o.vertex_groups[g.group].remove([v.index])
                        fo_vg.add([v.index], bleed, 'ADD')
                        cleaned += 1
                print(f"Cleaned leg-bleed on mystic sleeve {o.name} ({cleaned} verts -> {fo_vg.name})")
            elif o.type == 'MESH' and o.name == 'tripo_part_7':
                # Strip stray arm/hand weights off the LOWER ROBE SKIRT (raw z < 0.56 -> norm z < 0.86m)
                # so raising/swinging arms NEVER tears spikes out of the front knees or back cloak!
                arm_ids = {vg.index for vg in o.vertex_groups if vg.name.startswith(arm_prefixes)}
                waist_vg = o.vertex_groups.get('Waist') or o.vertex_groups.get('Pelvis') or o.vertex_groups.new(name='Pelvis')
                lt_vg = o.vertex_groups.get('L_Thigh') or o.vertex_groups.new(name='L_Thigh')
                rt_vg = o.vertex_groups.get('R_Thigh') or o.vertex_groups.new(name='R_Thigh')
                lc_vg = o.vertex_groups.get('L_Calf') or o.vertex_groups.new(name='L_Calf')
                rc_vg = o.vertex_groups.get('R_Calf') or o.vertex_groups.new(name='R_Calf')
                cleaned_robe = 0
                for v in o.data.vertices:
                    wp = o.matrix_world @ v.co
                    if wp.z < 0.58:
                        fade = 1.0 - smoothstep(0.50, 0.58, wp.z)
                        moved = 0.0
                        for g in list(v.groups):
                            if g.group in arm_ids and g.weight > 1e-5:
                                rm = g.weight * fade
                                rem = g.weight - rm
                                if rem < 1e-4:
                                    o.vertex_groups[g.group].remove([v.index])
                                else:
                                    o.vertex_groups[g.group].add([v.index], rem, 'REPLACE')
                                moved += rm
                        if moved > 1e-4:
                            if wp.z > 0.38:
                                waist_vg.add([v.index], moved, 'ADD')
                            elif wp.z > 0.28:
                                (lt_vg if wp.x >= 0.0 else rt_vg).add([v.index], moved, 'ADD')
                            else:
                                (lc_vg if wp.x >= 0.0 else rc_vg).add([v.index], moved, 'ADD')
                            cleaned_robe += 1
                print(f"Cleaned arm/hand bleed on mystic robe tripo_part_7 ({cleaned_robe} verts)")
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if len(meshes) > 1:
        bpy.ops.object.select_all(action='DESELECT')
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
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
    print(f"Normalized {MODE} X=[{min(p.x for p in pts2):.3f},{max(p.x for p in pts2):.3f}] "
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
        dec.ratio = clamp(TARGET_TRIS / float(cur_tris), 0.10, 0.95)
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_move_to_index(modifier=dec.name, index=0)
        bpy.ops.object.modifier_apply(modifier=dec.name)

    if MODE == 'mystic':
        # Remove tiny detached cloth fragment islands (< 25 faces) WITHOUT welding across distinct sleeve/robe parts!
        bm = bmesh.new()
        bm.from_mesh(mesh.data)
        visited = set()
        small_faces = []
        for f in bm.faces:
            if f in visited:
                continue
            comp = []
            stack = [f]
            visited.add(f)
            while stack:
                cur = stack.pop()
                comp.append(cur)
                for e in cur.edges:
                    for nf in e.link_faces:
                        if nf not in visited:
                            visited.add(nf)
                            stack.append(nf)
            if len(comp) < 25:
                small_faces.extend(comp)
        if small_faces:
            bmesh.ops.delete(bm, geom=small_faces, context='FACES')
            print(f"Purged {len(small_faces)} detached tiny cloth strand faces on mystic")
        bm.to_mesh(mesh.data)
        bm.free()

    for p in mesh.data.polygons:
        p.use_smooth = True
    mesh.data.validate(clean_customdata=False)
    mesh.data.update()
    print(f"Optimized {MODE} mesh: {len(mesh.data.vertices)} verts, {len(mesh.data.polygons)} tris")

    for mat in mesh.data.materials:
        if mat:
            mat.use_backface_culling = False

    tmp_dir = tempfile.mkdtemp(prefix=f"{MODE}_tex_")
    max_tex = 512 if MODE == "mystic" else 1024
    for img in list(bpy.data.images):
        try:
            img.pixels[0]
        except Exception:
            continue
        w, h = img.size[0], img.size[1]
        if w == 0 or h == 0:
            continue
        nl = img.name.lower()
        is_base = ("basecolor" in nl or "albedo" in nl or "diffuse" in nl or ("normal" not in nl and "_rm" not in nl and "rough" not in nl))
        target = max_tex if is_base else min(512, max_tex)
        if max(w, h) > target:
            img.scale(target, target)
        out_p = os.path.join(tmp_dir, os.path.splitext(img.name)[0] + ".jpg")
        img.filepath_raw = out_p
        img.file_format = 'JPEG'
        bpy.context.scene.render.image_settings.quality = 80
        img.save()
        img.pack()
        print(f"Texture {img.name[:34]}: {w}x{h} -> {img.size[0]}x{img.size[1]} (JPEG)")

    names = {"wooden": "WoodenHumanoid", "skeleton": "SkeletonWarrior", "mystic": "MysticHooded"}
    mesh.name = names[MODE]
    mesh.data.name = names[MODE] + "Mesh"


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
    # Clean wooden rear-buttock thigh-weight bleed (NEVER touch hands or bat!) so solid wooden log never pinches black
    if MODE == 'wooden':
        pelvis_vg = mesh.vertex_groups.get('Pelvis') or mesh.vertex_groups.get('Waist')
        thigh_ids = {mesh.vertex_groups[n].index for n in ('L_Thigh', 'R_Thigh') if n in mesh.vertex_groups}
        cleaned_hip = 0
        for v in mesh.data.vertices:
            # Rigid wooden log body above leg sockets (|x| < 0.155, z > 0.57) — especially rear buttock (y > 0.16)
            if abs(v.co.x) < 0.155 and v.co.z > 0.57:
                if v.co.z >= 0.64:
                    fade = 1.0
                elif v.co.y > 0.16:
                    fade = smoothstep(0.57, 0.62, v.co.z)
                else:
                    fade = smoothstep(0.60, 0.64, v.co.z)
                if fade > 1e-3:
                    moved = 0.0
                    for g in list(v.groups):
                        if g.group in thigh_ids and g.weight > 1e-5:
                            rm = g.weight * fade
                            rem = g.weight - rm
                            if rem < 1e-4:
                                mesh.vertex_groups[g.group].remove([v.index])
                            else:
                                mesh.vertex_groups[g.group].add([v.index], rem, 'REPLACE')
                            moved += rm
                    if moved > 1e-4 and pelvis_vg:
                        pelvis_vg.add([v.index], moved, 'ADD')
                        cleaned_hip += 1
        if cleaned_hip:
            print(f"Cleaned wooden log thigh-bleed on {cleaned_hip} vertices")
    # Clean mystic's upper-back L_Calf/R_Calf bleed so back cloak stays unified without a vertical trailing ribbon
    if MODE == 'mystic':
        pelvis_vg = mesh.vertex_groups.get('Pelvis') or mesh.vertex_groups.get('Waist')
        l_calf = mesh.vertex_groups.get('L_Calf')
        r_calf = mesh.vertex_groups.get('R_Calf')
        calf_ids = {mesh.vertex_groups[n].index for n in ('L_Calf', 'R_Calf', 'L_Foot', 'R_Foot') if n in mesh.vertex_groups}
        cleaned_back = 0
        for v in mesh.data.vertices:
            # Above knee height (z > 0.44), fade out calf/foot weight on the robe into Pelvis so upper-back never splits
            if v.co.z > 0.44:
                fade = smoothstep(0.44, 0.60, v.co.z)
                moved = 0.0
                for g in list(v.groups):
                    if g.group in calf_ids and g.weight > 1e-5:
                        rm = g.weight * fade
                        rem = g.weight - rm
                        if rem < 1e-4:
                            mesh.vertex_groups[g.group].remove([v.index])
                        else:
                            mesh.vertex_groups[g.group].add([v.index], rem, 'REPLACE')
                        moved += rm
                if moved > 1e-4 and pelvis_vg:
                    pelvis_vg.add([v.index], moved, 'ADD')
                    cleaned_back += 1
            # On the rear lower cloak (y > 0.08, 0.15 < z <= 0.55), gently cross-blend L/R calf so back edge stays smooth
            if v.co.y > 0.08 and 0.15 < v.co.z <= 0.55 and l_calf and r_calf:
                wl = next((g.weight for g in v.groups if g.group == l_calf.index), 0.0)
                wr = next((g.weight for g in v.groups if g.group == r_calf.index), 0.0)
                tot = wl + wr
                if tot > 0.15 and abs(wl - wr) > 0.25:
                    nl = wl * 0.65 + (tot * 0.5) * 0.35
                    nr = wr * 0.65 + (tot * 0.5) * 0.35
                    l_calf.add([v.index], nl, 'REPLACE')
                    r_calf.add([v.index], nr, 'REPLACE')
        if cleaned_back:
            print(f"Cleaned mystic upper-robe calf bleed on {cleaned_back} vertices")
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    print(f"Merged {len(removed)} twist bones ({MODE}); final bone count = {len(arm.data.bones)}")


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


def set_tpose_arm(arm, side, drop_deg=74.0, fwd_deg=0.0, elbow_deg=24.0, in_deg=10.0):
    sign = +1.0 if side == 'L' else -1.0
    clav_pb = arm.pose.bones[f'{side}_Clavicle']
    up_pb = arm.pose.bones[f'{side}_Upperarm']
    fore_pb = arm.pose.bones[f'{side}_Forearm']
    hand_pb = arm.pose.bones[f'{side}_Hand']

    u_rest = (fore_pb.bone.head_local - up_pb.bone.head_local).normalized()
    f_rest = (hand_pb.bone.head_local - fore_pb.bone.head_local).normalized()

    def arm_frame(bone_dir):
        fwd = mathutils.Vector((0.0, -1.0, 0.0))
        up_ref = bone_dir.cross(fwd)
        if up_ref.length < 1e-5:
            up_ref = mathutils.Vector((0.0, 0.0, 1.0))
        up_ref.normalize()
        if side == 'L' and up_ref.z < 0:
            up_ref = -up_ref
        elif side == 'R' and up_ref.z > 0:
            up_ref = -up_ref
        fwd_ortho = up_ref.cross(bone_dir).normalized()
        return mathutils.Matrix((bone_dir, fwd_ortho, up_ref)).transposed()

    out_rad = math.radians(max(5.0, 90.0 - drop_deg))
    fwd_rad = math.radians(fwd_deg)
    u_dir = mathutils.Vector((
        sign * math.sin(out_rad),
        -math.cos(out_rad) * math.sin(fwd_rad),
        -math.cos(out_rad) * math.cos(fwd_rad),
    )).normalized()

    R_elbow = mathutils.Matrix.Rotation(math.radians(-elbow_deg), 3, mathutils.Vector((1.0, 0.0, 0.0)))
    f_dir = R_elbow @ u_dir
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


def set_down_arm(arm, side, fwd_deg=0.0, out_deg=0.0, elbow_deg=14.0):
    """For characters whose arms ALREADY hang down at rest (wooden, mystic)."""
    sign = +1.0 if side == 'L' else -1.0
    world_rot_to_pose(arm.pose.bones[f'{side}_Upperarm'], [
        ((0, 1, 0), -sign * out_deg),
        ((1, 0, 0), -fwd_deg),
    ])
    world_rot_to_pose(arm.pose.bones[f'{side}_Forearm'], [
        ((1, 0, 0), -elbow_deg),
    ])


def solve_two_bone_leg_ik(arm, side_prefix, target_ankle_world, foot_world_deg=0.0, toe_pitch=0.0, toe_out_deg=5.0):
    up_pb = arm.pose.bones[f'{side_prefix}_Thigh']
    leg_pb = arm.pose.bones[f'{side_prefix}_Calf']
    foot_pb = arm.pose.bones[f'{side_prefix}_Foot']
    toe_pb = arm.pose.bones.get(f'{side_prefix}_ToeBase')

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
    max_reach_ratio = 0.9994 if MODE == 'wooden' else 0.996
    dist_c = clamp(D.length, abs(L1 - L2) + 0.03, (L1 + L2) * max_reach_ratio)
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

    if toe_pb and abs(toe_pitch) > 1e-4:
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


def build_animations(arm):
    hip_rest_l   = arm.data.bones['L_Thigh'].head_local
    knee_rest_l  = arm.data.bones['L_Calf'].head_local
    ankle_rest_l = arm.data.bones['L_Foot'].head_local
    ankle_rest_r = arm.data.bones['R_Foot'].head_local
    L_leg_total  = (knee_rest_l - hip_rest_l).length + (ankle_rest_l - knee_rest_l).length
    hip_y_rest   = hip_rest_l.y
    # Keep per-side ankle rest height so asymmetric Tripo rigs (like mystic L=0.076 vs R=0.045) land flush on floor!
    ankle_z_side = {'L': ankle_rest_l.z, 'R': ankle_rest_r.z}
    ankle_z_flat = 0.5 * (ankle_rest_l.z + ankle_rest_r.z)
    toe_bone = arm.data.bones.get('L_ToeBase')
    dy_ab = max(0.065, abs(ankle_rest_l.y - toe_bone.head_local.y)) if toe_bone else 0.085
    ball_z_rest = (toe_bone.head_local.z + (0.012 if MODE == 'wooden' else 0.0)) if toe_bone else 0.018
    dz_ab = max(0.012, ankle_z_flat - ball_z_rest)

    if MODE == 'wooden':
        stance_x = max(0.095, abs(ankle_rest_l.x))
        # Proportional stride for wooden's short 0.52m legs so passing stance stays tall & straight!
        stride_walk, stride_coast, stride_run = 0.42, 0.44, 0.68
        lift_h = 0.052
        peel_walk = 10.0
    elif MODE == 'skeleton':
        stance_x = 0.125
        stride_walk, stride_coast, stride_run = 0.96, 1.00, 1.78
        lift_h = 0.084
        peel_walk = 24.0
    else:  # mystic full-length hooded robe — grounded floor-sweeping sorcerer glide!
        stance_x = 0.115
        stride_walk, stride_coast, stride_run = 0.64, 0.68, 1.02
        lift_h = 0.014
        peel_walk = 8.0

    print(f"{MODE} leg geom: L_leg={L_leg_total:.4f} hip_y={hip_y_rest:+.4f} ankle_z={ankle_z_flat:.4f} stance_x={stance_x:.3f} walk_stride={stride_walk}")

    def pose_arms_idle(breath):
        if MODE == 'skeleton':
            set_tpose_arm(arm, 'L', drop_deg=75.0 - 2.0 * breath, fwd_deg=-2.0 + 2.5 * breath, elbow_deg=24.0 + 3.0 * breath, in_deg=10.0)
            set_tpose_arm(arm, 'R', drop_deg=75.0 + 2.0 * breath, fwd_deg=-2.0 - 2.5 * breath, elbow_deg=24.0 - 3.0 * breath, in_deg=10.0)
        elif MODE == 'wooden':
            set_down_arm(arm, 'L', fwd_deg=4.0 * breath, out_deg=4.0, elbow_deg=14.0 + 4.0 * breath)
            # Rest bat already angles ~45 deg forward-down; carry cleanly outside right thigh above floor
            set_down_arm(arm, 'R', fwd_deg=-2.0 - 2.0 * breath, out_deg=14.0, elbow_deg=8.0 + 2.0 * breath)
        else:  # mystic — relaxed sorcerer sleeves breathing smoothly
            set_down_arm(arm, 'L', fwd_deg=4.0 * breath, out_deg=6.0, elbow_deg=14.0 + 3.0 * breath)
            set_down_arm(arm, 'R', fwd_deg=-4.0 * breath, out_deg=6.0, elbow_deg=14.0 - 3.0 * breath)

    def pose_arms_walk(ang, c):
        c_lag = math.cos(ang - 0.35)
        if MODE == 'skeleton':
            arm_sw = 18.0 * c
            set_tpose_arm(arm, 'L', drop_deg=76.0, fwd_deg=-5.0 - arm_sw, elbow_deg=20.0 + 24.0 * max(0.0, -c_lag), in_deg=11.0)
            set_tpose_arm(arm, 'R', drop_deg=76.0, fwd_deg=-5.0 + arm_sw, elbow_deg=20.0 + 24.0 * max(0.0,  c_lag), in_deg=11.0)
        elif MODE == 'wooden':
            set_down_arm(arm, 'L', fwd_deg=-18.0 * c, out_deg=6.0, elbow_deg=14.0 + 18.0 * max(0.0, -c_lag))
            # Natural down-forward bat carry (~45 deg), abducted slightly out (20 deg) so handle stays clear of buttock & floor!
            set_down_arm(arm, 'R', fwd_deg=-5.0 + 4.0 * c, out_deg=20.0, elbow_deg=10.0 + 4.0 * max(0.0, c_lag))
        else:  # mystic — expressive sweeping dark-mage arm swing & smooth sleeve arc
            set_down_arm(arm, 'L', fwd_deg=-15.0 * c, out_deg=8.0, elbow_deg=16.0 + 14.0 * max(0.0, -c_lag))
            set_down_arm(arm, 'R', fwd_deg= 15.0 * c, out_deg=8.0, elbow_deg=16.0 + 14.0 * max(0.0,  c_lag))

    def pose_arms_run(c):
        if MODE == 'skeleton':
            arm_sw = 34.0 * c
            set_tpose_arm(arm, 'L', drop_deg=74.0, fwd_deg=-10.0 - arm_sw, elbow_deg=88.0 + 16.0 * max(0.0, -c), in_deg=14.0)
            set_tpose_arm(arm, 'R', drop_deg=74.0, fwd_deg=-10.0 + arm_sw, elbow_deg=88.0 + 16.0 * max(0.0,  c), in_deg=14.0)
        elif MODE == 'wooden':
            set_down_arm(arm, 'L', fwd_deg=-28.0 * c, out_deg=8.0, elbow_deg=56.0 + 18.0 * max(0.0, -c))
            # Sporty carried sprint bat angle compensating for torso forward lean (bat tip stays cleanly above floor!)
            set_down_arm(arm, 'R', fwd_deg=4.0 + 6.0 * c, out_deg=22.0, elbow_deg=16.0 + 6.0 * max(0.0, c))
        else:  # mystic — strong forward-driving sorcerer sprint arms with smooth hanging sleeves
            set_down_arm(arm, 'L', fwd_deg=-24.0 * c, out_deg=12.0, elbow_deg=32.0 + 16.0 * max(0.0, -c))
            set_down_arm(arm, 'R', fwd_deg= 24.0 * c, out_deg=12.0, elbow_deg=32.0 + 16.0 * max(0.0,  c))

    # 1. Idle (48f = 2.0s)
    def pose_idle(t):
        ang = 2.0 * math.pi * t
        breath = math.sin(ang)
        world_rot_to_pose(arm.pose.bones['Hip'], [((0, 0, 1), 3.0 * breath)], loc_world=(0.010 * breath, 0.0, -0.002 + 0.005 * breath))
        world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 1.2 - 1.2 * breath)])
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 1.2 - 1.4 * breath)])
        world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 1.0 - 1.2 * breath)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -2.0 + 1.8 * breath), ((0, 0, 1), 5.5 * breath)])
        pose_arms_idle(breath)
        solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest + 0.004, ankle_z_side['L']), 0.0)
        solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.022, ankle_z_side['R']), 0.0)

    # 2. Walk & CoastWalk
    def make_walk_pose(stride_len):
        y_center = hip_y_rest + (0.042 if MODE == 'wooden' else 0.014)
        y_ball_start = y_center - dy_ab - 0.25 * stride_len
        V = stride_len
        heel_deg = 14.0 if MODE == 'skeleton' else (2.0 if MODE == 'wooden' else 5.0)
        contact_z_bump = -0.005 if MODE == 'wooden' else (0.0 if MODE == 'mystic' else 0.007)

        def leg_target(s_pref, u):
            sign = +1.0 if s_pref == 'L' else -1.0
            az_base = ankle_z_side[s_pref]
            u = u % 1.0
            if u <= 0.50:
                y_ball = y_ball_start + V * u
                if u < 0.10:
                    s0 = smoothstep(0.0, 0.10, u)
                    wfoot = heel_deg * (1.0 - s0)
                    ankle_y = y_ball + dy_ab
                    ankle_z = az_base + contact_z_bump * (1.0 - s0)
                    tp = 0.0
                elif u < 0.36:
                    wfoot = 0.0
                    ankle_y = y_ball + dy_ab
                    ankle_z = az_base
                    tp = 0.0
                else:
                    s_peel = smoothstep(0.36, 0.50, u)
                    peel_deg = peel_walk * s_peel
                    wfoot = -peel_deg
                    rad = math.radians(peel_deg)
                    ankle_y = y_ball + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    ankle_z = (az_base - dz_ab) + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                    tp = peel_deg * 0.65
                return (sign * stance_x, ankle_y, ankle_z), wfoot, tp
            else:
                rad_end = math.radians(peel_walk)
                y_ball_end = y_ball_start + V * 0.50
                y0 = y_ball_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = (az_base - dz_ab) + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)
                y1 = y_ball_start + dy_ab
                z1 = az_base + contact_z_bump

                s = (u - 0.50) / 0.50
                sy = smoothstep(0.0, 1.0, s) + 0.02 * math.sin(math.pi * s) * (s ** 1.3)
                ankle_y = y0 + (y1 - y0) * sy
                lift = math.sin(math.pi * (s ** 0.85))
                ankle_z = z0 + (z1 - z0) * smoothstep(0.0, 1.0, s) + lift_h * lift

                if s < 0.32:
                    wfoot = -peel_walk + 6.0 * smoothstep(0.0, 0.32, s)
                    tp = peel_walk * 0.65 * (1.0 - smoothstep(0.0, 0.28, s))
                elif s < 0.76:
                    wfoot = (-peel_walk + 6.0) + (peel_walk - 3.0) * smoothstep(0.32, 0.76, s)
                    tp = 0.0
                else:
                    wfoot = 3.0 + (heel_deg - 3.0) * smoothstep(0.76, 1.0, s)
                    tp = 0.0
                return (sign * (stance_x + 0.010 * math.sin(math.pi * s)), ankle_y, ankle_z), wfoot, tp

        def pose_walk(t):
            ang = 2.0 * math.pi * t
            c = math.cos(ang)
            s = math.sin(ang)
            if MODE == 'mystic':
                # Grounded floor-sweeping robe height (never floats off floor!)
                bounce = -0.012 - 0.004 * math.cos(2.0 * ang)
            elif MODE == 'wooden':
                # Tall upright pelvis curve so wooden's short supporting leg straightens completely at passing!
                bounce = 0.022 - 0.014 * math.cos(2.0 * ang)
            else:
                bounce = 0.006 - 0.018 * math.cos(2.0 * ang)
            yaw_h = -8.0 if MODE == 'skeleton' else (-6.5 if MODE == 'wooden' else -4.5)
            roll_h = -3.8 if MODE != 'mystic' else -2.0
            sway_x = 0.020 if MODE != 'mystic' else 0.012

            world_rot_to_pose(arm.pose.bones['Hip'], [
                ((0, 0, 1), yaw_h * c),
                ((0, 1, 0), roll_h * s),
            ], loc_world=(sway_x * s, 0.0, bounce))

            targets = {
                'L': leg_target('L', t),
                'R': leg_target('R', (t + 0.5) % 1.0),
            }
            bpy.context.view_layer.update()
            max_z_drop = 0.0
            reach_cap = 0.9992 if MODE == 'wooden' else 0.996
            for sp, u_s in (('L', t % 1.0), ('R', (t + 0.5) % 1.0)):
                if u_s <= 0.50:
                    tgt = targets[sp][0]
                    hip_w = arm.matrix_world @ arm.pose.bones[f'{sp}_Thigh'].head
                    horiz = math.hypot(tgt[0] - hip_w.x, tgt[1] - hip_w.y)
                    safe_reach = L_leg_total * reach_cap
                    max_dz = math.sqrt(max(0.01, safe_reach * safe_reach - horiz * horiz))
                    z_limit = tgt[2] + max_dz
                    if hip_w.z > z_limit:
                        max_z_drop = min(max_z_drop, z_limit - hip_w.z)
            if max_z_drop < -1e-5:
                world_rot_to_pose(arm.pose.bones['Hip'], [
                    ((0, 0, 1), yaw_h * c),
                    ((0, 1, 0), roll_h * s),
                ], loc_world=(sway_x * s, 0.0, bounce + max_z_drop))

            ct = -yaw_h * 0.65
            world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 2.0 + 1.0 * math.cos(2.0 * ang)), ((0, 0, 1), ct * c), ((0, 1, 0), 1.4 * s)])
            world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 1.6), ((0, 0, 1), ct * c), ((0, 1, 0), 1.2 * s)])
            world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 1.2), ((0, 0, 1), ct * 0.8 * c), ((0, 1, 0), 0.8 * s)])
            world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -3.0 - 0.8 * math.cos(2.0 * ang)), ((0, 0, 1), -ct * 1.1 * c), ((0, 1, 0), -1.5 * s)])

            pose_arms_walk(ang, c)

            for sp in ('L', 'R'):
                tgt, wfoot, tp = targets[sp]
                solve_two_bone_leg_ik(arm, sp, tgt, foot_world_deg=wfoot, toe_pitch=tp, toe_out_deg=6.0)
        return pose_walk

    # 3. Run (16f = 0.667s)
    def pose_run(t):
        ang = 2.0 * math.pi * t
        c = math.cos(ang)
        s = math.sin(ang)
        if MODE == 'mystic':
            # Keep mystic grounded right over floor shadow while rushing forward with strong lean & arms
            dz_pelvis = -0.030 - 0.010 * math.sin(2.0 * ang)
        elif MODE == 'wooden':
            dz_pelvis = -0.004 - 0.022 * math.sin(2.0 * ang)
        else:
            dz_pelvis = -0.020 - 0.045 * math.sin(2.0 * ang)
        lean_fwd = 9.5 if MODE == 'skeleton' else (6.5 if MODE == 'wooden' else 12.0)

        world_rot_to_pose(arm.pose.bones['Hip'], [
            ((1, 0, 0), lean_fwd + 2.0 * math.cos(2.0 * ang)),
            ((0, 0, 1), -9.5 * c if MODE != 'mystic' else -6.5 * c),
            ((0, 1, 0), -3.2 * s),
        ], loc_world=(0.016 * s, 0.0, dz_pelvis))

        world_rot_to_pose(arm.pose.bones['Waist'],   [((1, 0, 0), 4.0), ((0, 0, 1),  5.5 * c)])
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 4.0), ((0, 0, 1),  6.0 * c)])
        world_rot_to_pose(arm.pose.bones['Spine02'], [((1, 0, 0), 3.0), ((0, 0, 1),  5.0 * c)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -11.0), ((0, 0, 1), -6.5 * c)])

        pose_arms_run(c)

        RUN_STANCE = 0.44 if MODE == 'mystic' else (0.38 if MODE == 'wooden' else 0.36)
        PEEL_START = 0.32 if MODE == 'mystic' else 0.23
        y_ball_0 = hip_y_rest + (0.036 if MODE == 'wooden' else 0.01) - dy_ab - 0.15 * stride_run
        PEEL_RUN = 28.0 if MODE == 'skeleton' else (14.0 if MODE == 'wooden' else 10.0)
        tuck_h = 0.24 if MODE == 'skeleton' else (0.10 if MODE == 'wooden' else 0.024)

        def run_leg_target(sp, u):
            sign = +1.0 if sp == 'L' else -1.0
            az_base = ankle_z_side[sp]
            u = u % 1.0
            if u <= RUN_STANCE:
                y_ball = y_ball_0 + stride_run * u
                if u < 0.08:
                    s0 = smoothstep(0.0, 0.08, u)
                    wfoot = (4.0 if MODE == 'wooden' else 8.0) * (1.0 - s0)
                    ay = y_ball + dy_ab
                    az = az_base + (0.0 if MODE != 'skeleton' else 0.006) * (1.0 - s0)
                elif u < PEEL_START:
                    wfoot = 0.0
                    ay = y_ball + dy_ab
                    az = az_base
                else:
                    sp_peel = smoothstep(PEEL_START, RUN_STANCE, u)
                    peel = PEEL_RUN * sp_peel
                    wfoot = -peel
                    rad = math.radians(peel)
                    ay = y_ball + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    az = (az_base - dz_ab) + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                return (sign * stance_x, ay, az), wfoot
            else:
                rad_end = math.radians(PEEL_RUN)
                y_ball_end = y_ball_0 + stride_run * RUN_STANCE
                y0 = y_ball_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = (az_base - dz_ab) + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)
                y1 = y_ball_0 + dy_ab
                z1 = az_base + (0.0 if MODE != 'skeleton' else 0.006)

                sf = (u - RUN_STANCE) / (1.0 - RUN_STANCE)
                if sf < 0.55:
                    k = smoothstep(0.0, 0.55, sf)
                    ay = y0 * (1.0 - k) + (hip_y_rest + 0.07) * k
                    az = z0 * (1.0 - k) + (az_base + tuck_h) * k
                    wfoot = -PEEL_RUN * (1.0 - k) - 18.0 * k
                else:
                    k = smoothstep(0.55, 1.0, sf)
                    drive_arch = math.sin(math.pi * k)
                    ay = (hip_y_rest + 0.07) * (1.0 - k) + y1 * k - 0.06 * drive_arch
                    az = (az_base + tuck_h) * (1.0 - k) + z1 * k + (0.015 if MODE == 'mystic' else 0.05) * drive_arch
                    wfoot = -18.0 * (1.0 - k) + 8.0 * k
                return (sign * stance_x, ay, az), wfoot

        for sp, u_s in (('L', t), ('R', (t + 0.5) % 1.0)):
            tgt, wfoot = run_leg_target(sp, u_s)
            solve_two_bone_leg_ik(arm, sp, tgt, foot_world_deg=wfoot, toe_out_deg=6.0)

    # 4. JumpStart (8f), JumpAir (16f), JumpLand (8f)
    def pose_jump_start(t):
        crouch = math.sin(math.pi * min(1.0, t * 1.5)) if t < 0.55 else 0.0
        launch = smoothstep(0.45, 1.0, t)
        c_depth = 0.08 if MODE == 'wooden' else 0.11
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 8.0 * crouch - 3.0 * launch)],
                          loc_world=(0.0, 0.0, -c_depth * crouch + 0.07 * launch))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 7.0 * crouch - 3.0 * launch)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -9.0 * crouch)])
        if MODE == 'skeleton':
            set_tpose_arm(arm, 'L', drop_deg=70.0 - 14.0 * launch, fwd_deg=-16.0 * crouch + 16.0 * launch, elbow_deg=62.0, in_deg=12.0)
            set_tpose_arm(arm, 'R', drop_deg=70.0 - 14.0 * launch, fwd_deg=-16.0 * crouch + 16.0 * launch, elbow_deg=62.0, in_deg=12.0)
        elif MODE == 'wooden':
            set_down_arm(arm, 'L', fwd_deg=-14.0 * crouch + 18.0 * launch, out_deg=12.0, elbow_deg=44.0)
            set_down_arm(arm, 'R', fwd_deg=-10.0, out_deg=14.0, elbow_deg=6.0)
        else:
            set_down_arm(arm, 'L', fwd_deg=8.0 * launch, out_deg=8.0, elbow_deg=12.0)
            set_down_arm(arm, 'R', fwd_deg=8.0 * launch, out_deg=8.0, elbow_deg=12.0)
        if launch < 0.15:
            solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest + 0.01, ankle_z_flat), 0.0)
            solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.01, ankle_z_flat), 0.0)
        else:
            tuck = 0.12 if MODE != 'skeleton' else 0.18
            solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest - 0.08 * launch, ankle_z_flat + tuck * launch), -14.0 * launch)
            solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.06 * launch, ankle_z_flat + tuck * 0.65 * launch), -14.0 * launch)

    def pose_jump_air(t):
        ang = 2.0 * math.pi * t
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 5.0)], loc_world=(0.0, 0.0, 0.07 + 0.02 * math.sin(ang)))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 3.0)])
        if MODE == 'skeleton':
            set_tpose_arm(arm, 'L', drop_deg=56.0 + 4.0 * math.sin(ang), fwd_deg=14.0, elbow_deg=66.0, in_deg=14.0)
            set_tpose_arm(arm, 'R', drop_deg=56.0 + 4.0 * math.sin(ang), fwd_deg=14.0, elbow_deg=66.0, in_deg=14.0)
        elif MODE == 'wooden':
            set_down_arm(arm, 'L', fwd_deg=18.0 + 4.0 * math.sin(ang), out_deg=18.0, elbow_deg=48.0)
            set_down_arm(arm, 'R', fwd_deg=4.0 - 4.0 * math.sin(ang), out_deg=20.0, elbow_deg=14.0)
        else:
            set_down_arm(arm, 'L', fwd_deg=14.0, out_deg=18.0 + 3.0 * math.sin(ang), elbow_deg=28.0)
            set_down_arm(arm, 'R', fwd_deg=14.0, out_deg=18.0 + 3.0 * math.sin(ang), elbow_deg=28.0)
        tuck_l = 0.24 if MODE == 'skeleton' else (0.14 if MODE == 'wooden' else 0.10)
        tuck_r = 0.16 if MODE == 'skeleton' else (0.09 if MODE == 'wooden' else 0.07)
        solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest - 0.09 - 0.02 * math.sin(ang), ankle_z_side['L'] + tuck_l), -18.0)
        solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.07 + 0.02 * math.sin(ang), ankle_z_side['R'] + tuck_r), -18.0)

    def pose_jump_land(t):
        impact = math.sin(math.pi * t)
        c_depth = 0.08 if MODE == 'wooden' else 0.10
        world_rot_to_pose(arm.pose.bones['Hip'], [((1, 0, 0), 8.0 * impact)], loc_world=(0.0, 0.0, -0.008 - c_depth * impact))
        world_rot_to_pose(arm.pose.bones['Spine01'], [((1, 0, 0), 6.0 * impact)])
        world_rot_to_pose(arm.pose.bones['Head'],    [((1, 0, 0), -6.0 * impact)])
        if MODE == 'skeleton':
            set_tpose_arm(arm, 'L', drop_deg=68.0 - 8.0 * impact, fwd_deg=6.0, elbow_deg=46.0 + 14.0 * impact, in_deg=12.0)
            set_tpose_arm(arm, 'R', drop_deg=68.0 - 8.0 * impact, fwd_deg=6.0, elbow_deg=46.0 + 14.0 * impact, in_deg=12.0)
        elif MODE == 'wooden':
            set_down_arm(arm, 'L', fwd_deg=8.0 * impact, out_deg=10.0, elbow_deg=26.0 + 14.0 * impact)
            set_down_arm(arm, 'R', fwd_deg=-8.0, out_deg=12.0, elbow_deg=6.0 + 4.0 * impact)
        else:
            set_down_arm(arm, 'L', fwd_deg=4.0 * impact, out_deg=6.0, elbow_deg=10.0)
            set_down_arm(arm, 'R', fwd_deg=4.0 * impact, out_deg=6.0, elbow_deg=10.0)
        solve_two_bone_leg_ik(arm, 'L', (+stance_x, hip_y_rest + 0.004, ankle_z_flat), 0.0)
        solve_two_bone_leg_ik(arm, 'R', (-stance_x, hip_y_rest + 0.022, ankle_z_flat), 0.0)

    create_action(arm, "Idle",      48, pose_idle)
    create_action(arm, "Walk",      24, make_walk_pose(stride_walk))
    create_action(arm, "CoastWalk", 22, make_walk_pose(stride_coast))
    create_action(arm, "Run",       16, pose_run)
    create_action(arm, "JumpStart",  8, pose_jump_start)
    create_action(arm, "JumpAir",   16, pose_jump_air)
    create_action(arm, "JumpLand",   8, pose_jump_land)

    arm.animation_data.use_nla = True
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False

    return {'Walk': stride_walk, 'CoastWalk': stride_coast, 'Run': stride_run * 1.12}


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
        export_jpeg_quality=80,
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
        'rigFamily': f'tripo-{MODE}',
        'coastWalkRate': 1.24 if MODE == 'wooden' else 1.16,
        'coastRunRate': 1.28 if MODE == 'wooden' else 1.22,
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
