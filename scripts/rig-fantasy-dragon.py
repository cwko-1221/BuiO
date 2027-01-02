"""
Optimize, clean, and animate the Fantasy Dragon GLB for Moonbay Coast 3D & Pet Paradise.

Input:  Tripo rigged Fantasy Dragon GLB (86 bones, winged silver/white quadruped, faces -Y)
Output: Optimized & animated GLB at pet-app/src/coast/assets/fantasy-dragon.glb
        - Normalized height = 1.60m, paws grounded at Z = 0, facing -Y (glTF +Z)
        - Welded UV seams + decimation (~10.5k tris), 1024 basecolor JPEG, doubleSided=True
        - Clean skeleton (paw claw sub-bones merged; flank/wing-root bones reparented cleanly)
        - Grounded diagonal-gait quadruped Walk/CoastWalk with 2-bone analytical leg IK
        - Majestic low-altitude dragon flight for Run, plus Idle, JumpStart, JumpAir, JumpLand
        - 7 zero-seam animation clips (frame 0..N)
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

TARGET_HEIGHT = 1.60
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


def import_glb(path):
    bpy.ops.import_scene.gltf(filepath=path)
    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not arm or not meshes:
        raise RuntimeError(f"Expected armature + mesh in {path}")
    if len(meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
    mesh = next(o for o in bpy.data.objects if o.type == "MESH")
    return arm, mesh


def normalize_rig_and_mesh(arm, mesh):
    bpy.context.view_layer.update()
    # Preserve imported world transforms before unparenting from GLB root EMPTYs!
    arm_mw = arm.matrix_world.copy()
    mesh_mw = mesh.matrix_world.copy()
    arm.parent = None
    arm.matrix_world = arm_mw
    mesh.parent = arm
    mesh.matrix_world = mesh_mw
    for obj in list(bpy.data.objects):
        if obj.type == "EMPTY":
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.view_layer.update()

    # Auto-orient so Head faces -Y (glTF +Z forward) and Left is +X
    head_pos = arm.data.bones["tripo::Head_4"].head_local.copy()
    tail_pos = arm.data.bones["bone_75"].head_local.copy()
    fwd = head_pos - tail_pos
    fwd.z = 0.0
    if fwd.length > 1e-4:
        cur_angle = math.atan2(fwd.y, fwd.x)
        target_angle = -math.pi / 2.0  # -Y axis
        delta_z = target_angle - cur_angle
        # Snap to nearest 90 degrees if close
        snap_z = round(delta_z / (math.pi / 2.0)) * (math.pi / 2.0)
        if abs(snap_z) > 1e-3:
            print(f"Auto-rotating FantasyDragon by {math.degrees(snap_z):.1f} deg around Z to face -Y")
            arm.rotation_euler = (0.0, 0.0, snap_z)
            bpy.context.view_layer.update()
            bpy.ops.object.select_all(action="DESELECT")
            arm.select_set(True)
            mesh.select_set(True)
            bpy.context.view_layer.objects.active = arm
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            bpy.context.view_layer.update()

    # Compute world bounds
    mw = mesh.matrix_world
    xs = [(mw @ v.co).x for v in mesh.data.vertices]
    ys = [(mw @ v.co).y for v in mesh.data.vertices]
    zs = [(mw @ v.co).z for v in mesh.data.vertices]

    min_z, max_z = min(zs), max(zs)
    height = max_z - min_z
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    scale = TARGET_HEIGHT / height

    arm.scale = (scale, scale, scale)
    arm.location = (-cx * scale, -cy * scale, -min_z * scale)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.view_layer.update()

    # Verify normalized bounds & facing
    mw = mesh.matrix_world
    xs = [(mw @ v.co).x for v in mesh.data.vertices]
    ys = [(mw @ v.co).y for v in mesh.data.vertices]
    zs = [(mw @ v.co).z for v in mesh.data.vertices]
    head_y = arm.data.bones["tripo::Head_4"].head_local.y
    tail_y = arm.data.bones["bone_75"].head_local.y
    lf_x = arm.data.bones["tripo::0_Left_Limb_3"].head_local.x
    rf_x = arm.data.bones["tripo::0_Right_Limb_3"].head_local.x
    print(
        f"Normalized FantasyDragon X=[{min(xs):.3f},{max(xs):.3f}] "
        f"Y=[{min(ys):.3f},{max(ys):.3f}] Z=[{min(zs):.3f},{max(zs):.3f}] "
        f"(head_y={head_y:+.3f}, tail_y={tail_y:+.3f}, lf_x={lf_x:+.3f}, rf_x={rf_x:+.3f})"
    )
    if not (head_y < tail_y and lf_x > rf_x):
        raise RuntimeError("FantasyDragon orientation check failed!")
    return scale


def optimize_mesh_and_textures(mesh):
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh

    # Weld split vertices while keeping UV seams clean
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bm.to_mesh(mesh.data)
    bm.free()

    tri_count = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    if tri_count > TARGET_TRIS:
        ratio = TARGET_TRIS / float(tri_count)
        mod = mesh.modifiers.new(name="Decimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        bpy.ops.object.modifier_apply(modifier=mod.name)

    mesh.data.validate(clean_customdata=False)
    for p in mesh.data.polygons:
        p.use_smooth = True

    final_tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    print(f"Optimized FantasyDragon mesh: {len(mesh.data.vertices)} verts, {final_tris} tris")

    # Double-sided materials for thin wing membranes + clean JPEG resize
    for mat in mesh.data.materials:
        if mat:
            mat.use_backface_culling = False

    for img in list(bpy.data.images):
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        name_l = img.name.lower()
        is_base = ("base" in name_l) or ("color" in name_l) or ("albedo" in name_l) or (len(bpy.data.images) == 1)
        target_res = 1024 if is_base else 512
        old_w, old_h = img.size[0], img.size[1]
        if old_w > target_res or old_h > target_res:
            img.scale(target_res, target_res)
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
            tmp_path = tmp.name
        try:
            scene = bpy.context.scene
            scene.render.image_settings.file_format = "JPEG"
            scene.render.image_settings.quality = 84 if is_base else 78
            img.save_render(tmp_path, scene=scene)
            img.filepath = tmp_path
            img.reload()
            img.pack()
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        print(f"Texture {img.name}: {old_w}x{old_h} -> {img.size[0]}x{img.size[1]} (JPEG)")


def clean_skeleton(arm, mesh):
    """Merge paw claw sub-bones into paws, reparent loose Root flank bones onto spine."""
    merge_map = {
        # Right Foreleg claws -> 0_Right_Limb_3
        "bone_15": "tripo::0_Right_Limb_3",
        "bone_16": "tripo::0_Right_Limb_3",
        "bone_17": "tripo::0_Right_Limb_3",
        "bone_18": "tripo::0_Right_Limb_3",
        "tripo::0_Right_Limb_4": "tripo::0_Right_Limb_3",
        "tripo::0_Right_Limb_5": "tripo::0_Right_Limb_3",
        "bone_21": "tripo::0_Right_Limb_3",
        "bone_22": "tripo::0_Right_Limb_3",
        # Left Foreleg claws -> 0_Left_Limb_3
        "bone_27": "tripo::0_Left_Limb_3",
        "bone_28": "tripo::0_Left_Limb_3",
        "tripo::0_Left_Limb_4": "tripo::0_Left_Limb_3",
        "tripo::0_Left_Limb_5": "tripo::0_Left_Limb_3",
        "bone_31": "tripo::0_Left_Limb_3",
        "bone_32": "tripo::0_Left_Limb_3",
        "bone_33": "tripo::0_Left_Limb_3",
        # Right Hindleg claws -> 1_Right_Limb_3
        "tripo::1_Right_Limb_4": "tripo::1_Right_Limb_3",
        "tripo::1_Right_Limb_5": "tripo::1_Right_Limb_3",
        "bone_58": "tripo::1_Right_Limb_3",
        "bone_59": "tripo::1_Right_Limb_3",
        "bone_60": "tripo::1_Right_Limb_3",
        "bone_61": "tripo::1_Right_Limb_3",
        # Left Hindleg claws -> 1_Left_Limb_3
        "bone_66": "tripo::1_Left_Limb_3",
        "bone_67": "tripo::1_Left_Limb_3",
        "tripo::1_Left_Limb_4": "tripo::1_Left_Limb_3",
        "tripo::1_Left_Limb_5": "tripo::1_Left_Limb_3",
        "bone_70": "tripo::1_Left_Limb_3",
        "bone_71": "tripo::1_Left_Limb_3",
        # Loose flank / rib / root helper bones -> spine
        "bone_79": "tripo::Spine_0",
        "bone_80": "tripo::Spine_0",
        "bone_85": "tripo::Spine_0",
    }

    # Merge vertex weights
    vgs = mesh.vertex_groups
    for src_name, dst_name in merge_map.items():
        src_vg = vgs.get(src_name)
        if not src_vg:
            continue
        dst_vg = vgs.get(dst_name) or vgs.new(name=dst_name)
        src_idx = src_vg.index
        for v in mesh.data.vertices:
            w = 0.0
            for g in v.groups:
                if g.group == src_idx:
                    w = g.weight
                    break
            if w > 0.0:
                dst_vg.add([v.index], w, "ADD")
        vgs.remove(src_vg)

    # Sanitize Tripo auto-rig rogue cross-body weights:
    # Any low paw/leg vertex (z < 0.45) must NEVER be weighted to Head_* (fixes 25cm forepaw spike!)
    head_vgs = {vg.index for vg in vgs if vg.name.startswith("tripo::Head_")}
    rf_vg = vgs.get("tripo::0_Right_Limb_3")
    lf_vg = vgs.get("tripo::0_Left_Limb_3")
    rh_vg = vgs.get("tripo::1_Right_Limb_3")
    lh_vg = vgs.get("tripo::1_Left_Limb_3")
    sanitized = 0
    for v in mesh.data.vertices:
        if v.co.z < 0.45:
            bad_w = 0.0
            bad_indices = []
            for g in v.groups:
                if g.group in head_vgs and g.weight > 0.0:
                    bad_w += g.weight
                    bad_indices.append(g.group)
            if bad_w > 0.0:
                for gi in bad_indices:
                    vgs[gi].remove([v.index])
                dst = (rf_vg if v.co.x < 0 else lf_vg) if v.co.y < 0 else (rh_vg if v.co.x < 0 else lh_vg)
                if dst:
                    dst.add([v.index], bad_w, "ADD")
                sanitized += 1
    if sanitized:
        print(f"Sanitized {sanitized} rogue Head_* weights on low paw vertices")

    # Limit to 4 bone influences per vertex and normalize
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    # Remove merged bones & reparent lower wing-membrane trailing bones (bone_81->Left Wing, bone_83->Right Wing)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones

    if "bone_81" in eb and "bone_43" in eb:
        eb["bone_81"].parent = eb["bone_43"]
        eb["bone_81"].use_connect = False
    if "bone_83" in eb and "bone_34" in eb:
        eb["bone_83"].parent = eb["bone_34"]
        eb["bone_83"].use_connect = False

    removed = 0
    for src_name in list(merge_map.keys()):
        b = eb.get(src_name)
        if b:
            eb.remove(b)
            removed += 1

    bpy.ops.object.mode_set(mode="OBJECT")
    print(f"Merged {removed} sub-bones; final bone count = {len(arm.data.bones)}")


# ---------------------------------------------------------------------------
# World-space rotation & exact 2-bone analytical IK helpers
# ---------------------------------------------------------------------------
def build_rest_cache(arm):
    cache = {}
    for b in arm.data.bones:
        cache[b.name] = {
            "head": b.head_local.copy(),
            "tail": b.tail_local.copy(),
            "mat": b.matrix_local.to_3x3().copy(),
            "mat_inv": b.matrix_local.to_3x3().inverted(),
            "parent": b.parent.name if b.parent else None,
        }
    return cache


def world_rot_to_local_quat(rest_cache, bone_name, rx=0.0, ry=0.0, rz=0.0):
    """Compose world-axis Euler delta (X, Y, Z) via left-multiplication and map to bone local quaternion."""
    R = mathutils.Matrix.Identity(3)
    if rx != 0.0:
        R = mathutils.Matrix.Rotation(rx, 3, "X") @ R
    if ry != 0.0:
        R = mathutils.Matrix.Rotation(ry, 3, "Y") @ R
    if rz != 0.0:
        R = mathutils.Matrix.Rotation(rz, 3, "Z") @ R
    bm = rest_cache[bone_name]["mat"]
    bm_inv = rest_cache[bone_name]["mat_inv"]
    return (bm_inv @ R @ bm).to_quaternion()


def set_bone_world_rot(arm, rest_cache, name, rx=0.0, ry=0.0, rz=0.0):
    pb = arm.pose.bones.get(name)
    if not pb:
        return
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = world_rot_to_local_quat(rest_cache, name, rx, ry, rz)


def set_bone_world_delta_pos(arm, rest_cache, name, dx=0.0, dy=0.0, dz=0.0):
    pb = arm.pose.bones.get(name)
    if not pb:
        return
    bm_inv = rest_cache[name]["mat_inv"]
    pb.location = bm_inv @ mathutils.Vector((dx, dy, dz))


def solve_two_bone_ik_world(p_root, p_mid, p_end, target, pole_dir):
    """Return world 3x3 rotations (R_upper, R_lower) moving p_end to target cleanly."""
    v1_0 = p_mid - p_root
    v2_0 = p_end - p_mid
    L1 = v1_0.length
    L2 = v2_0.length
    if L1 < 1e-5 or L2 < 1e-5:
        I = mathutils.Matrix.Identity(3)
        return I, I

    to_t = target - p_root
    dist = clamp(to_t.length, abs(L1 - L2) + 1e-4, (L1 + L2) - 1e-4)
    dir_t = to_t.normalized()

    # Project pole perpendicular to dir_t
    pole = pole_dir - dir_t * pole_dir.dot(dir_t)
    if pole.length < 1e-5:
        pole = mathutils.Vector((0.0, 1.0, 0.0))
        pole = pole - dir_t * pole.dot(dir_t)
    pole.normalize()

    cos_a = clamp((L1 * L1 + dist * dist - L2 * L2) / (2.0 * L1 * dist), -1.0, 1.0)
    sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))

    new_mid = p_root + (dir_t * cos_a + pole * sin_a) * L1
    new_v1 = (new_mid - p_root).normalized()
    new_v2 = (target - new_mid).normalized()

    q1 = v1_0.normalized().rotation_difference(new_v1)
    R1 = q1.to_matrix()

    v2_after_1 = (R1 @ v2_0).normalized()
    q2 = v2_after_1.rotation_difference(new_v2)
    R2 = q2.to_matrix()
    return R1, R2


def apply_leg_ik(arm, rest_cache, upper_name, lower_name, end_name, target_world, pole_dir, parent_R=None, parent_t=None):
    """Apply exact 2-bone IK to upper_name -> lower_name -> end_name in world space."""
    pb_u = arm.pose.bones[upper_name]
    pb_l = arm.pose.bones[lower_name]
    pb_e = arm.pose.bones[end_name]
    pb_u.rotation_mode = "QUATERNION"
    pb_l.rotation_mode = "QUATERNION"
    pb_e.rotation_mode = "QUATERNION"

    # Evaluate current world positions of upper head (after parent transforms)
    bpy.context.view_layer.update()
    p_root = pb_u.head.copy()

    # Current world rotation of upper's parent
    p_parent_mat = pb_u.parent.matrix.to_3x3() if pb_u.parent else mathutils.Matrix.Identity(3)
    p_parent_rest_inv = rest_cache[pb_u.parent.name]["mat_inv"] if pb_u.parent else mathutils.Matrix.Identity(3)
    R_parent_delta = p_parent_mat @ p_parent_rest_inv

    v1_0 = R_parent_delta @ (rest_cache[lower_name]["head"] - rest_cache[upper_name]["head"])
    v2_0 = R_parent_delta @ (rest_cache[end_name]["head"] - rest_cache[lower_name]["head"])
    p_mid_0 = p_root + v1_0
    p_end_0 = p_mid_0 + v2_0

    R1, R2 = solve_two_bone_ik_world(p_root, p_mid_0, p_end_0, target_world, pole_dir)

    # Map world delta R1 into upper bone local quaternion
    # Total world orientation desired for upper bone: R1 @ R_parent_delta @ rest_u
    # Since pb_u.matrix_3x3 = R_parent_delta @ rest_u @ local_u => local_u = rest_u^-1 @ R_parent_delta^-1 @ R1 @ R_parent_delta @ rest_u
    ru = rest_cache[upper_name]["mat"]
    ru_inv = rest_cache[upper_name]["mat_inv"]
    rl = rest_cache[lower_name]["mat"]
    rl_inv = rest_cache[lower_name]["mat_inv"]

    R_u_world_rel = R_parent_delta.inverted() @ R1 @ R_parent_delta
    pb_u.rotation_quaternion = (ru_inv @ R_u_world_rel @ ru).to_quaternion()

    R_l_world_rel = (R1 @ R_parent_delta).inverted() @ R2 @ (R1 @ R_parent_delta)
    pb_l.rotation_quaternion = (rl_inv @ R_l_world_rel @ rl).to_quaternion()

    # Keep end paw horizontal / level by cancelling cumulative X pitch from upper+lower
    R_cum = R2 @ R1 @ R_parent_delta
    re = rest_cache[end_name]["mat"]
    re_inv = rest_cache[end_name]["mat_inv"]
    # Partial counter-rotation so paw stays flat on ground
    pb_e.rotation_quaternion = (re_inv @ R_cum.inverted() @ re).to_quaternion()


def measure_paw_rest_z(arm, mesh, rest_cache):
    """Find each paw's rest ankle/wrist position and minimum ground vertex clearance."""
    paw_bones = [
        "tripo::0_Right_Limb_3",
        "tripo::0_Left_Limb_3",
        "tripo::1_Right_Limb_3",
        "tripo::1_Left_Limb_3",
    ]
    info = {}
    for bname in paw_bones:
        vg = mesh.vertex_groups.get(bname)
        min_z = 999.0
        if vg:
            idx = vg.index
            for v in mesh.data.vertices:
                for g in v.groups:
                    if g.group == idx and g.weight > 0.35:
                        if v.co.z < min_z:
                            min_z = v.co.z
                        break
        head = rest_cache[bname]["head"].copy()
        if min_z > 900.0:
            min_z = 0.0
        info[bname] = {"head": head, "min_z": min_z}
        print(f"Paw {bname}: head=({head.x:+.3f},{head.y:+.3f},{head.z:+.3f}) min_z={min_z:.4f}")
    return info


def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def pose_wings(arm, rest_cache, flap_rad, sweep_rad, fold_rad, tip_lag_rad, asym=0.0):
    """
    Animate both dragon wings cleanly WITHOUT sweeping forward across the head or pinching membranes!
    Right wing (-X): bone_34 (shoulder) -> bone_35 (elbow) -> bone_36 (wrist) -> fingers 37..42, trailing 83..84
    Left wing  (+X): bone_43 (shoulder) -> bone_44 (elbow) -> bone_45 (wrist) -> fingers 46..51, trailing 81..82
    - World Y rot lifts/lowers wingtip: Right +ry UP / -ry DOWN; Left -ry UP / +ry DOWN.
    - World Z rot sweeps wingtip back (+Y): Right -rz BACK; Left +rz BACK.
    - Keep inner-wing twist (rx) at 0 so membrane never crumples or self-intersects!
    """
    r_flap = flap_rad + asym
    l_flap = flap_rad - asym

    set_bone_world_rot(arm, rest_cache, "bone_34", rx=0.0, ry=+r_flap, rz=-sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_35", rx=0.0, ry=+0.34 * tip_lag_rad - 0.16 * fold_rad, rz=-0.22 * sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_36", rx=0.0, ry=+0.26 * tip_lag_rad - 0.12 * fold_rad, rz=-0.16 * sweep_rad)
    for fn in ("bone_37", "bone_39", "bone_41"):
        set_bone_world_rot(arm, rest_cache, fn, ry=+0.22 * tip_lag_rad, rz=-0.12 * sweep_rad)
    for fn in ("bone_38", "bone_40", "bone_42"):
        set_bone_world_rot(arm, rest_cache, fn, ry=+0.16 * tip_lag_rad)
    set_bone_world_rot(arm, rest_cache, "bone_83", ry=+0.22 * tip_lag_rad, rz=-0.14 * sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_84", ry=+0.18 * tip_lag_rad)

    set_bone_world_rot(arm, rest_cache, "bone_43", rx=0.0, ry=-l_flap, rz=+sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_44", rx=0.0, ry=-0.34 * tip_lag_rad + 0.16 * fold_rad, rz=+0.22 * sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_45", rx=0.0, ry=-0.26 * tip_lag_rad + 0.12 * fold_rad, rz=+0.16 * sweep_rad)
    for fn in ("bone_46", "bone_48", "bone_50"):
        set_bone_world_rot(arm, rest_cache, fn, ry=-0.22 * tip_lag_rad, rz=+0.12 * sweep_rad)
    for fn in ("bone_47", "bone_49", "bone_51"):
        set_bone_world_rot(arm, rest_cache, fn, ry=-0.16 * tip_lag_rad)
    set_bone_world_rot(arm, rest_cache, "bone_81", ry=-0.22 * tip_lag_rad, rz=+0.14 * sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_82", ry=-0.18 * tip_lag_rad)


def pose_tail(arm, rest_cache, phase, yaw_amp=0.14, pitch_amp=0.045, pitch_lift=0.14, center_yaw=0.17):
    """
    Traveling sine wave along the 7-segment dragon tail (bone_72..78).
    Rest tail curls sharply toward +X (left) and droops down to Z~0, so apply:
      - pitch_lift (+rx lifts +Y tail UP so tip clears ground >= 0.25m!)
      - center_yaw (+rz rotates +Y tail from +X back toward X=0 center!)
    """
    tail_bones = ["bone_72", "bone_73", "bone_74", "bone_75", "bone_76", "bone_77", "bone_78"]
    for i, bname in enumerate(tail_bones):
        lag = i * 0.52
        gain = 0.65 + 0.12 * i
        # Straighten rest left-hook cleanly across bone_72..76 so tail sways symmetrically over X=0
        unhook = center_yaw * (1.0 if i <= 4 else 0.45)
        lift = pitch_lift * (1.0 if i <= 4 else 0.65)
        yaw = unhook + yaw_amp * gain * math.sin(phase - lag)
        pitch = lift + pitch_amp * gain * math.cos(phase - lag * 0.85)
        set_bone_world_rot(arm, rest_cache, bname, rx=pitch, rz=yaw)


def pose_neck_head(arm, rest_cache, pitch=0.0, yaw=0.0, roll=0.0):
    set_bone_world_rot(arm, rest_cache, "tripo::Spine_2", rx=0.28 * pitch, ry=0.25 * roll, rz=0.25 * yaw)
    set_bone_world_rot(arm, rest_cache, "tripo::Head_0", rx=0.32 * pitch, ry=0.35 * roll, rz=0.35 * yaw)
    set_bone_world_rot(arm, rest_cache, "tripo::Head_1", rx=0.40 * pitch, ry=0.40 * roll, rz=0.40 * yaw)


def build_action(arm, rest_cache, name, frames, pose_fn):
    """Sample pose_fn(u) at frame 0..frames with NLA disabled (prevents frame-0 overwrite bug)."""
    arm.animation_data_create()
    arm.animation_data.use_nla = False
    arm.animation_data.action = None

    snapshots = []
    for fi in range(frames + 1):
        u = 0.0 if fi == frames else (fi / float(frames))
        reset_pose(arm)
        pose_fn(u)
        bpy.context.view_layer.update()
        snap = {}
        for pb in arm.pose.bones:
            snap[pb.name] = (pb.location.copy(), pb.rotation_quaternion.copy())
        snapshots.append(snap)

    act = bpy.data.actions.new(name=name)
    arm.animation_data.action = act
    for fi, snap in enumerate(snapshots):
        for bname, (loc, quat) in snap.items():
            pb = arm.pose.bones[bname]
            pb.location = loc
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = quat
            if bname == "tripo::Root" or loc.length > 1e-6:
                pb.keyframe_insert(data_path="location", frame=fi)
            pb.keyframe_insert(data_path="rotation_quaternion", frame=fi)

    for fc in act.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"

    act.use_fake_user = True
    return act


def quadruped_paw_offset(u_leg, stride, lift_h, stance_frac=0.60):
    """
    Returns (dy, dz) for a quadruped paw in Blender world coords (-Y is forward!).
    - Stance [0, stance_frac]: linear sweep from -stride/2 (fwd) to +stride/2 (back) at dz = 0.
    - Swing  [stance_frac, 1]: smooth arc from +stride/2 to -stride/2 with parabolic lift dz.
    """
    u = u_leg % 1.0
    if u < stance_frac:
        s = u / stance_frac
        dy = (-0.5 + s) * stride
        dz = 0.0
    else:
        s = (u - stance_frac) / (1.0 - stance_frac)
        ease = 0.5 - 0.5 * math.cos(math.pi * s)
        dy = (0.5 - ease) * stride
        dz = lift_h * (math.sin(math.pi * s) ** 1.15)
    return dy, dz


def make_animations(arm, rest_cache, paw_info):
    actions = {}

    # 1. Idle (64 frames, 2.67s) — regal grounded dragon breath, slow wing heave & sinuous tail
    def pose_idle(u):
        ph = 2.0 * math.pi * u
        breath = math.sin(ph)
        sway = math.sin(ph * 0.5 + 0.4)  # wait: must be integer harmonics for exact loop!
        sway = math.sin(ph)
        sway2 = math.sin(2.0 * ph)

        # Keep paws locked to ground while torso breathes softly
        bob = 0.012 * breath
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dx=0.008 * math.cos(ph), dy=0.0, dz=bob)
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_0", rx=0.025 * breath, rz=0.025 * sway)
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_1", rx=0.032 * breath, rz=0.020 * math.cos(ph))
        pose_neck_head(
            arm, rest_cache,
            pitch=0.06 * math.sin(ph - 0.4),
            yaw=0.14 * math.sin(ph),
            roll=0.04 * math.cos(ph),
        )
        # Gentle slow wing breathing
        flap = -0.10 + 0.08 * math.sin(ph - 0.3)
        tip = 0.07 * math.sin(ph - 0.8)
        pose_wings(arm, rest_cache, flap_rad=flap, sweep_rad=0.16 + 0.04 * breath, fold_rad=0.14, tip_lag_rad=tip)
        pose_tail(arm, rest_cache, phase=ph, yaw_amp=0.11, pitch_amp=0.03, pitch_lift=0.12, center_yaw=0.16)

        # Keep all 4 paws planted cleanly on the ground via IK (bring asymmetric LH inward toward +0.40)
        for side, u_b, l_b, e_b, paw_b, pole, x_fix in [
            ("RF", "tripo::0_Right_Limb_1", "tripo::0_Right_Limb_2", "tripo::0_Right_Limb_3", "tripo::0_Right_Limb_3", mathutils.Vector((0.0, +1.0, 0.25)),  0.00),
            ("LF", "tripo::0_Left_Limb_1",  "tripo::0_Left_Limb_2",  "tripo::0_Left_Limb_3",  "tripo::0_Left_Limb_3",  mathutils.Vector((0.0, +1.0, 0.25)),  0.00),
            ("RH", "tripo::1_Right_Limb_0", "tripo::1_Right_Limb_1", "tripo::1_Right_Limb_2", "tripo::1_Right_Limb_3", mathutils.Vector((0.0, -1.0, 0.20)),  0.00),
            ("LH", "tripo::1_Left_Limb_0",  "tripo::1_Left_Limb_1",  "tripo::1_Left_Limb_2",  "tripo::1_Left_Limb_3",  mathutils.Vector((0.0, -1.0, 0.20)), -0.14),
        ]:
            tgt = rest_cache[e_b]["head"].copy()
            tgt.x += x_fix
            tgt.z -= paw_info[paw_b]["min_z"] * 0.90
            apply_leg_ik(arm, rest_cache, u_b, l_b, e_b, tgt, pole)

    actions["Idle"] = build_action(arm, rest_cache, "Idle", 64, pose_idle)

    # 2. Walk & CoastWalk (26 frames, 1.083s) — Regal, wide-striding grounded quadruped dragon prowl
    rf_l1 = (rest_cache["tripo::0_Right_Limb_2"]["head"] - rest_cache["tripo::0_Right_Limb_1"]["head"]).length
    rf_l2 = (rest_cache["tripo::0_Right_Limb_3"]["head"] - rest_cache["tripo::0_Right_Limb_2"]["head"]).length
    rh_l1 = (rest_cache["tripo::1_Right_Limb_1"]["head"] - rest_cache["tripo::1_Right_Limb_0"]["head"]).length
    rh_l2 = (rest_cache["tripo::1_Right_Limb_2"]["head"] - rest_cache["tripo::1_Right_Limb_1"]["head"]).length
    fore_reach = rf_l1 + rf_l2
    hind_reach = rh_l1 + rh_l2
    print(f"FantasyDragon reaches: fore={fore_reach:.3f}m (L1={rf_l1:.3f},L2={rf_l2:.3f}), hind={hind_reach:.3f}m (L1={rh_l1:.3f},L2={rh_l2:.3f})")

    # Generous regal stride using scapula reach + exact matching fore/hind sweep:
    # PAW_SWEEP = 0.44m over STANCE_FRAC = 0.54 => model contactStrideLength = 0.815m (scaled 0.94m in Coast3D!)
    PAW_SWEEP = 0.44
    STANCE_FRAC = 0.54
    WALK_FRAMES = 26  # 1.083s cycle
    WALK_CONTACT_STRIDE = PAW_SWEEP / STANCE_FRAC
    LIFT_H = 0.125
    print(f"FantasyDragon Walk: paw_sweep={PAW_SWEEP:.3f}m, contact_stride={WALK_CONTACT_STRIDE:.3f}m, lift={LIFT_H:.3f}m")

    def make_walk_pose(u):
        ph = 2.0 * math.pi * u
        bob = 0.016 * math.sin(2.0 * ph - 0.5) - 0.022  # subtle crouch keeps all 4 paws inside lush IK reach!
        sway_x = 0.024 * math.sin(ph)
        roll_y = 0.038 * math.sin(ph)
        yaw_z = 0.055 * math.cos(ph)

        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dx=sway_x, dy=0.0, dz=bob)
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_0", rx=0.022 * math.sin(2.0 * ph), ry=roll_y, rz=yaw_z)
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_1", rx=0.025 * math.cos(2.0 * ph), ry=-0.6 * roll_y, rz=-1.2 * yaw_z)

        # Scapula reach swings foreleg shoulder slightly forward/back in phase with each forepaw
        rf_dy_0, _ = quadruped_paw_offset(u + 0.00, PAW_SWEEP, LIFT_H, STANCE_FRAC)
        lf_dy_0, _ = quadruped_paw_offset(u + 0.50, PAW_SWEEP, LIFT_H, STANCE_FRAC)
        set_bone_world_rot(arm, rest_cache, "tripo::0_Right_Limb_0", rx=+0.30 * (rf_dy_0 / PAW_SWEEP))
        set_bone_world_rot(arm, rest_cache, "tripo::0_Left_Limb_0",  rx=+0.30 * (lf_dy_0 / PAW_SWEEP))

        pose_neck_head(
            arm, rest_cache,
            pitch=-0.03 + 0.045 * math.sin(2.0 * ph - 0.6),
            yaw=-0.06 * math.cos(ph),
            roll=-0.03 * math.sin(ph),
        )

        # Visibly breathing, swaying wings in Walk
        wing_flap = -0.14 + 0.14 * math.sin(2.0 * ph - 0.4)
        wing_tip = 0.14 * math.sin(2.0 * ph - 1.0)
        pose_wings(
            arm, rest_cache,
            flap_rad=wing_flap,
            sweep_rad=0.22 + 0.06 * math.sin(2.0 * ph),
            fold_rad=0.16,
            tip_lag_rad=wing_tip,
            asym=0.04 * math.sin(ph),
        )
        # Lifted, centered, symmetrically swaying tail (never drags or clips floor!)
        pose_tail(arm, rest_cache, phase=ph, yaw_amp=0.14, pitch_amp=0.035, pitch_lift=0.15, center_yaw=0.18)

        # Exact-matched 4-leg diagonal gait (RF=0.00, LH=0.06; LF=0.50, RH=0.56)
        legs = [
            ("RF", 0.00, "tripo::0_Right_Limb_1", "tripo::0_Right_Limb_2", "tripo::0_Right_Limb_3", "tripo::0_Right_Limb_3", mathutils.Vector((0.0, +1.0, 0.22)),  0.00, -0.006),
            ("LF", 0.50, "tripo::0_Left_Limb_1",  "tripo::0_Left_Limb_2",  "tripo::0_Left_Limb_3",  "tripo::0_Left_Limb_3",  mathutils.Vector((0.0, +1.0, 0.22)),  0.00,  0.000),
            ("RH", 0.56, "tripo::1_Right_Limb_0", "tripo::1_Right_Limb_1", "tripo::1_Right_Limb_2", "tripo::1_Right_Limb_3", mathutils.Vector((0.0, -1.0, 0.18)),  0.00,  0.000),
            ("LH", 0.06, "tripo::1_Left_Limb_0",  "tripo::1_Left_Limb_1",  "tripo::1_Left_Limb_2",  "tripo::1_Left_Limb_3",  mathutils.Vector((0.0, -1.0, 0.18)), -0.16,  0.000),
        ]
        for side, ph_off, u_b, l_b, e_b, paw_b, pole, x_fix, z_fix in legs:
            dy, dz = quadruped_paw_offset(u + ph_off, PAW_SWEEP, LIFT_H, STANCE_FRAC)
            tgt = rest_cache[e_b]["head"].copy()
            tgt.x += x_fix
            tgt.y += dy
            tgt.z += dz - paw_info[paw_b]["min_z"] * 0.92 + z_fix
            apply_leg_ik(arm, rest_cache, u_b, l_b, e_b, tgt, pole)
            if side in ("RH", "LH"):
                # Keep cannon bone vertical so hind paw velocity matches hock target velocity 1:1!
                set_bone_world_rot(arm, rest_cache, paw_b, rx=0.0)

    actions["Walk"] = build_action(arm, rest_cache, "Walk", WALK_FRAMES, make_walk_pose)
    actions["CoastWalk"] = build_action(arm, rest_cache, "CoastWalk", WALK_FRAMES, make_walk_pose)

    # 3. Run (26 frames, 1.083s) — High-clearance majestic soaring Dragon Flight!
    RUN_FRAMES = 26
    RUN_STRIDE = 2.75

    def pose_run(u):
        ph = 2.0 * math.pi * u
        # Deep sweeping power downstroke below chest level while staying cleanly behind neck/head!
        # Flap arcs from +0.16 (clean open V) down to -0.80 (deep chest-level power downstroke!)
        flap = -0.32 + 0.48 * math.cos(ph)
        tip_lag = 0.36 * math.cos(ph - 0.75)
        sweep = 0.30 + 0.12 * math.sin(ph)

        # High cruise altitude (+0.68..0.88m) so tail & tucked claws soar well clear of ground!
        hover_z = 0.72 + 0.11 * (-math.cos(ph - 0.55))
        pitch_x = +0.16 + 0.05 * math.sin(ph)
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dx=0.0, dy=0.0, dz=hover_z)
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_0", rx=pitch_x)
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_1", rx=+0.05 + 0.04 * math.cos(ph))
        pose_neck_head(arm, rest_cache, pitch=-0.16 - 0.04 * math.sin(ph), yaw=0.03 * math.sin(ph))

        pose_wings(arm, rest_cache, flap_rad=flap, sweep_rad=sweep, fold_rad=-0.04, tip_lag_rad=tip_lag)
        pose_tail(arm, rest_cache, phase=ph, yaw_amp=0.14, pitch_amp=0.05, pitch_lift=0.20, center_yaw=0.18)

        # Smooth sleek rearward tuck of all 4 legs (gentle wrist/paw angles + symmetrical LH adduction!)
        for b_sc, b_sh, b_el, b_pa in [
            ("tripo::0_Right_Limb_0", "tripo::0_Right_Limb_1", "tripo::0_Right_Limb_2", "tripo::0_Right_Limb_3"),
            ("tripo::0_Left_Limb_0",  "tripo::0_Left_Limb_1",  "tripo::0_Left_Limb_2",  "tripo::0_Left_Limb_3"),
        ]:
            set_bone_world_rot(arm, rest_cache, b_sc, rx=+0.22)
            set_bone_world_rot(arm, rest_cache, b_sh, rx=+0.64 + 0.06 * math.sin(ph))
            set_bone_world_rot(arm, rest_cache, b_el, rx=-0.26)
            set_bone_world_rot(arm, rest_cache, b_pa, rx=+0.14)
        for b_hi, b_kn, b_ho, b_pa, y_sym in [
            ("tripo::1_Right_Limb_0", "tripo::1_Right_Limb_1", "tripo::1_Right_Limb_2", "tripo::1_Right_Limb_3",  0.00),
            ("tripo::1_Left_Limb_0",  "tripo::1_Left_Limb_1",  "tripo::1_Left_Limb_2",  "tripo::1_Left_Limb_3", -0.18),
        ]:
            set_bone_world_rot(arm, rest_cache, b_hi, rx=+0.68 + 0.06 * math.sin(ph), ry=y_sym)
            set_bone_world_rot(arm, rest_cache, b_kn, rx=-0.25)
            set_bone_world_rot(arm, rest_cache, b_ho, rx=+0.45)
            set_bone_world_rot(arm, rest_cache, b_pa, rx=+0.25)

    actions["Run"] = build_action(arm, rest_cache, "Run", RUN_FRAMES, pose_run)

    # 4. JumpStart (10 frames) — crouch + powerful wing launch
    def pose_jump_start(u):
        crouch = math.sin(math.pi * min(u * 1.4, 1.0))
        launch = smoothstep(0.45, 1.0, u)
        dz = -0.08 * crouch + 0.36 * launch
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dz=dz)
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_0", rx=+0.12 * crouch - 0.18 * launch)
        pose_neck_head(arm, rest_cache, pitch=-0.10 * launch + 0.08 * crouch)
        flap = 0.25 - 0.72 * launch
        pose_wings(arm, rest_cache, flap_rad=flap, sweep_rad=0.28, fold_rad=-0.05, tip_lag_rad=0.25 * (1.0 - launch))
        pose_tail(arm, rest_cache, phase=u * math.pi, yaw_amp=0.10, pitch_amp=0.05, pitch_lift=0.16, center_yaw=0.18)

    actions["JumpStart"] = build_action(arm, rest_cache, "JumpStart", 10, pose_jump_start)

    # 5. JumpAir (24 frames) — gliding/soaring mid-air
    def pose_jump_air(u):
        ph = 2.0 * math.pi * u
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dz=0.58 + 0.06 * math.sin(ph))
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_0", rx=+0.08 + 0.04 * math.cos(ph))
        pose_neck_head(arm, rest_cache, pitch=-0.08)
        pose_wings(arm, rest_cache, flap_rad=-0.12 + 0.28 * math.cos(ph), sweep_rad=0.30, fold_rad=-0.05, tip_lag_rad=0.26 * math.cos(ph - 0.7))
        pose_tail(arm, rest_cache, phase=ph, yaw_amp=0.12, pitch_amp=0.04, pitch_lift=0.18, center_yaw=0.18)
        for b_sh, b_el in [("tripo::0_Right_Limb_1", "tripo::0_Right_Limb_2"), ("tripo::0_Left_Limb_1", "tripo::0_Left_Limb_2")]:
            set_bone_world_rot(arm, rest_cache, b_sh, rx=+0.55)
            set_bone_world_rot(arm, rest_cache, b_el, rx=-0.35)

    actions["JumpAir"] = build_action(arm, rest_cache, "JumpAir", 24, pose_jump_air)

    # 6. JumpLand (12 frames) — wing-flare touchdown & recovery
    def pose_jump_land(u):
        impact = math.sin(math.pi * smoothstep(0.0, 0.75, u))
        settle = 1.0 - smoothstep(0.0, 0.55, u)
        dz = 0.24 * settle - 0.06 * impact
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dz=dz)
        set_bone_world_rot(arm, rest_cache, "tripo::Spine_0", rx=-0.12 * settle + 0.08 * impact)
        pose_neck_head(arm, rest_cache, pitch=+0.08 * impact)
        pose_wings(arm, rest_cache, flap_rad=0.22 * settle - 0.14, sweep_rad=0.22, fold_rad=0.14 * (1.0 - settle), tip_lag_rad=0.18 * settle)
        pose_tail(arm, rest_cache, phase=u * math.pi, yaw_amp=0.08, pitch_amp=0.04, pitch_lift=0.15, center_yaw=0.18)

    actions["JumpLand"] = build_action(arm, rest_cache, "JumpLand", 12, pose_jump_land)

    return actions, WALK_CONTACT_STRIDE, RUN_STRIDE


def setup_nla_and_export(arm, actions, out_path, walk_stride, run_stride):
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.frame_start = 0

    arm.animation_data_create()
    arm.animation_data.action = None
    for tr in list(arm.animation_data.nla_tracks):
        arm.animation_data.nla_tracks.remove(tr)

    for name, act in actions.items():
        tr = arm.animation_data.nla_tracks.new()
        tr.name = name
        strip = tr.strips.new(name, 0, act)
        strip.action_frame_start = 0
        strip.action_frame_end = act.frame_range[1]
        tr.mute = False

    arm.animation_data.use_nla = True

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=False,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_nla_strips=True,
        export_nla_strips_merged_animation_name="",
        export_optimize_animation_size=True,
        export_skins=True,
        export_all_influences=False,
        export_def_bones=False,
        export_frame_range=False,
        export_force_sampling=True,
        export_sampling_interpolation_fallback="LINEAR",
        export_yup=True,
    )

    # Patch glTF JSON extras with quadrupedRig & contactStrideLength metadata
    with open(out_path, "rb") as f:
        data = f.read()
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    json_len, json_type = struct.unpack_from("<I4s", data, 12)
    gltf = json.loads(data[20:20 + json_len].decode("utf-8"))
    bin_rest = data[20 + json_len:]

    gltf.setdefault("extras", {})["quadrupedRig"] = {
        "species": "fantasy-dragon",
        "coastWalkRate": 1.15,
        "coastRunRate": 1.0,
    }
    for anim in gltf.get("animations", []):
        aname = anim.get("name", "")
        if aname in ("Walk", "CoastWalk"):
            anim.setdefault("extras", {})["contactStrideLength"] = round(walk_stride, 4)
        elif aname == "Run":
            anim.setdefault("extras", {})["contactStrideLength"] = round(run_stride, 4)

    new_json = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    pad = (4 - (len(new_json) % 4)) % 4
    new_json += b" " * pad
    new_total = 12 + 8 + len(new_json) + len(bin_rest)
    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sII", magic, version, new_total))
        f.write(struct.pack("<I4s", len(new_json), json_type))
        f.write(new_json)
        f.write(bin_rest)

    kb = os.path.getsize(out_path) / 1024.0
    print(f"Exported {out_path} ({kb:.1f} KB)")


def main():
    clear_scene()
    arm, mesh = import_glb(in_glb)
    arm.name = "FantasyDragonArmature"
    mesh.name = "FantasyDragonMesh"
    normalize_rig_and_mesh(arm, mesh)
    optimize_mesh_and_textures(mesh)
    clean_skeleton(arm, mesh)
    rest_cache = build_rest_cache(arm)
    paw_info = measure_paw_rest_z(arm, mesh, rest_cache)
    actions, walk_stride, run_stride = make_animations(arm, rest_cache, paw_info)
    setup_nla_and_export(arm, actions, out_glb, walk_stride, run_stride)


if __name__ == "__main__":
    main()
