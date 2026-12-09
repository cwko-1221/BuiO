"""
Optimize, clean, reorient, and animate the Ice Dragon GLB for Moonbay Coast 3D & Pet Paradise.

Input:  Tripo rigged Ice Dragon GLB (78 bones, sculpted mid-flight, faces +X!)
Output: Optimized & animated GLB at pet-app/src/coast/assets/ice-dragon.glb
        - Rotated -90 deg around Z so it faces -Y (glTF +Z forward!)
        - Normalized height ~1.50m hovering cleanly above Z=0.22m so claws/tail never clip ground
        - Welded UV seams + decimation (~10.5k tris), 1024 basecolor + 512 rm/normal JPEG, doubleSided=True
        - Clean 62-bone skeleton (forelimb claw sub-bones merged)
        - 100% airborne soaring dragon animations:
          Idle (majestic hover), Walk/CoastWalk (serene cruise flight), Run (aerodynamic power-soar),
          JumpStart (wing-thrust climb), JumpAir (thermal glide), JumpLand (wing-flare hover brake)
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

TARGET_HEIGHT = 1.50
HOVER_CLEARANCE = 0.24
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
    # Only pick actual skinned meshes in view_layer (exclude glTF importer's icosphere bone shapes!)
    meshes = [
        o for o in bpy.context.view_layer.objects
        if o.type == "MESH" and (any(m.type == "ARMATURE" for m in o.modifiers) or len(o.vertex_groups) > 0)
    ]
    if not meshes:
        meshes = sorted(
            [o for o in bpy.context.view_layer.objects if o.type == "MESH"],
            key=lambda o: len(o.data.vertices),
            reverse=True,
        )[:1]
    if not arm or not meshes:
        raise RuntimeError(f"Expected armature + skinned mesh in {path}")
    if len(meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
    mesh = meshes[0]
    # Remove any leftover bone-shape helper meshes so they aren't exported
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o != mesh:
            bpy.data.objects.remove(o, do_unlink=True)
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

    # Auto-orient so Head faces -Y (glTF +Z forward) and Left Wing is +X
    arm.rotation_mode = "XYZ"
    mesh.rotation_mode = "XYZ"
    head_pos = arm.data.bones["tripo::Head_4"].head_local.copy()
    tail_pos = arm.data.bones["tripo::Tail_6"].head_local.copy()
    fwd = head_pos - tail_pos
    fwd.z = 0.0
    if fwd.length > 1e-4:
        cur_angle = math.atan2(fwd.y, fwd.x)
        target_angle = -math.pi / 2.0  # -Y axis
        delta_z = target_angle - cur_angle
        snap_z = round(delta_z / (math.pi / 2.0)) * (math.pi / 2.0)
        if abs(snap_z) > 1e-3:
            print(f"Auto-rotating IceDragon by {math.degrees(snap_z):.1f} deg around Z to face -Y")
            arm.rotation_euler = (0.0, 0.0, snap_z)
            bpy.context.view_layer.update()
            bpy.ops.object.select_all(action="DESELECT")
            arm.select_set(True)
            mesh.select_set(True)
            bpy.context.view_layer.objects.active = arm
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            bpy.context.view_layer.update()

    # Measure world bounds after rotation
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
    arm.location = (-cx * scale, -cy * scale, -min_z * scale + HOVER_CLEARANCE)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.context.view_layer.update()

    mw = mesh.matrix_world
    xs = [(mw @ v.co).x for v in mesh.data.vertices]
    ys = [(mw @ v.co).y for v in mesh.data.vertices]
    zs = [(mw @ v.co).z for v in mesh.data.vertices]
    head_y = arm.data.bones["tripo::Head_4"].head_local.y
    tail_y = arm.data.bones["tripo::Tail_6"].head_local.y
    lw_x = arm.data.bones["bone_48"].head_local.x
    rw_x = arm.data.bones["bone_37"].head_local.x
    print(
        f"Normalized IceDragon X=[{min(xs):.3f},{max(xs):.3f}] "
        f"Y=[{min(ys):.3f},{max(ys):.3f}] Z=[{min(zs):.3f},{max(zs):.3f}] "
        f"(head_y={head_y:+.3f}, tail_y={tail_y:+.3f}, lw_x={lw_x:+.3f}, rw_x={rw_x:+.3f})"
    )
    if not (head_y < -0.25 and tail_y > 0.25 and lw_x > 0.08 and rw_x < -0.08):
        raise RuntimeError(f"IceDragon facing check failed! head_y={head_y}, tail_y={tail_y}, lw_x={lw_x}, rw_x={rw_x}")
    return scale


def optimize_mesh_and_textures(mesh):
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh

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
    print(f"Optimized IceDragon mesh: {len(mesh.data.vertices)} verts, {final_tris} tris")

    for mat in mesh.data.materials:
        if mat:
            mat.use_backface_culling = False

    for img in list(bpy.data.images):
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        name_l = img.name.lower()
        is_base = ("base" in name_l) or ("color" in name_l) or ("albedo" in name_l)
        target_res = 1024 if is_base else 512
        old_w, old_h = img.size[0], img.size[1]
        if old_w > target_res or old_h > target_res:
            img.scale(target_res, target_res)
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
            tmp_path = tmp.name
        try:
            scene = bpy.context.scene
            scene.render.image_settings.file_format = "JPEG"
            scene.render.image_settings.quality = 84 if is_base else 76
            img.save_render(tmp_path, scene=scene)
            img.filepath = tmp_path
            img.reload()
            img.pack()
        finally:
            if os.path.exists(tmp_path):
                os.remove(tmp_path)
        print(f"Texture {img.name}: {old_w}x{old_h} -> {img.size[0]}x{img.size[1]} (JPEG)")


def clean_skeleton(arm, mesh):
    """Merge tiny forelimb claw sub-bones into hand/claw root bones."""
    merge_map = {}
    for i in range(16, 24):
        merge_map[f"bone_{i}"] = "bone_15"
    for i in range(28, 36):
        merge_map[f"bone_{i}"] = "bone_27"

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

    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)

    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    removed = 0
    for src_name in list(merge_map.keys()):
        b = eb.get(src_name)
        if b:
            eb.remove(b)
            removed += 1
    bpy.ops.object.mode_set(mode="OBJECT")
    print(f"Merged {removed} claw bones; final bone count = {len(arm.data.bones)}")


def build_rest_cache(arm):
    cache = {}
    for b in arm.data.bones:
        cache[b.name] = {
            "head": b.head_local.copy(),
            "tail": b.tail_local.copy(),
            "mat": b.matrix_local.to_3x3().copy(),
            "mat_inv": b.matrix_local.to_3x3().inverted(),
        }
    return cache


def world_rot_to_local_quat(rest_cache, bone_name, rx=0.0, ry=0.0, rz=0.0):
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


def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def pose_wings(arm, rest_cache, flap_sh, flap_el, flap_wr, flap_tip, sweep_rad=0.0, asym=0.0):
    """
    Multi-joint realistic aerodynamic dragon wingbeat with built-in symmetry neutralization!
    Rest model has Right Wing sculpted ~18-24cm higher than Left Wing, so apply:
      - Right shoulder bias = -0.20 rad (-11.5 deg down)
      - Left shoulder bias  = +0.16 rad (+9.2 deg up)
    so rear chase-camera silhouette is regal and balanced!
    """
    r_sh = flap_sh - 0.20 + asym
    l_sh = flap_sh + 0.16 - asym

    # Right wing (-X)
    set_bone_world_rot(arm, rest_cache, "bone_36", rx=0.10 * sweep_rad, ry=+r_sh, rz=-sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_37", ry=+flap_el - 0.08, rz=-0.32 * sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_38", ry=+flap_wr - 0.05, rz=-0.20 * sweep_rad)
    for fn in ("bone_39", "bone_41", "bone_43", "bone_45"):
        set_bone_world_rot(arm, rest_cache, fn, ry=+0.55 * flap_tip, rz=-0.12 * sweep_rad)
    for fn in ("bone_40", "bone_42", "bone_44", "bone_46"):
        set_bone_world_rot(arm, rest_cache, fn, ry=+0.45 * flap_tip)

    # Left wing (+X)
    set_bone_world_rot(arm, rest_cache, "bone_47", rx=0.10 * sweep_rad, ry=-l_sh, rz=+sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_48", ry=-flap_el - 0.06, rz=+0.32 * sweep_rad)
    set_bone_world_rot(arm, rest_cache, "bone_49", ry=-flap_wr - 0.04, rz=+0.20 * sweep_rad)
    for fn in ("bone_50", "bone_52", "bone_54", "bone_56"):
        set_bone_world_rot(arm, rest_cache, fn, ry=-0.55 * flap_tip, rz=+0.12 * sweep_rad)
    for fn in ("bone_51", "bone_53", "bone_55", "bone_57"):
        set_bone_world_rot(arm, rest_cache, fn, ry=-0.45 * flap_tip)


def pose_tail(arm, rest_cache, phase, yaw_amp=0.12, pitch_amp=0.06, uncurl=0.10):
    """Fluid traveling wave through all 10 tail segments; uncurl relaxes the scorpion upward C-hook."""
    tail_bones = [
        "bone_68", "bone_69", "bone_70",
        "tripo::Tail_0", "tripo::Tail_1", "tripo::Tail_2",
        "tripo::Tail_3", "tripo::Tail_4", "tripo::Tail_5", "tripo::Tail_6",
    ]
    for i, bname in enumerate(tail_bones):
        lag = i * 0.48
        gain = 0.55 + 0.11 * i
        yaw = yaw_amp * gain * math.sin(phase - lag)
        # Distal Tail_2..6 curl sharply upward in rest pose; -rx pitches +Y tail downward/straight back!
        uncurl_seg = -uncurl * (1.0 if i >= 5 else 0.25)
        pitch = uncurl_seg + pitch_amp * gain * math.cos(phase - lag * 0.85)
        set_bone_world_rot(arm, rest_cache, bname, rx=pitch, rz=yaw)


def pose_limbs_flight(arm, rest_cache, ph, tuck_strength=0.15):
    """Aerodynamic trailing & tucking of all 4 limbs (+rx sweeps -Z limbs cleanly REARWARD toward +Y!)."""
    w = math.sin(ph - 0.6)
    w2 = math.cos(ph - 0.4)
    # Left Forelimb (bone_12..15) & Right Forelimb (bone_24..27)
    for sh, up, lo, ha, sgn in [
        ("bone_12", "bone_13", "bone_14", "bone_15", +1.0),
        ("bone_24", "bone_25", "bone_26", "bone_27", -1.0),
    ]:
        set_bone_world_rot(arm, rest_cache, sh, rx=+0.24 * tuck_strength + 0.06 * w, ry=sgn * 0.05 * w2)
        set_bone_world_rot(arm, rest_cache, up, rx=+0.58 * tuck_strength + 0.10 * w)
        set_bone_world_rot(arm, rest_cache, lo, rx=-0.38 * tuck_strength - 0.07 * w)
        set_bone_world_rot(arm, rest_cache, ha, rx=+0.30 * tuck_strength)

    # Left Hindleg (bone_58..62) & Right Hindleg (bone_63..67)
    for b0, b1, b2, b3, b4 in [
        ("bone_58", "bone_59", "bone_60", "bone_61", "bone_62"),
        ("bone_63", "bone_64", "bone_65", "bone_66", "bone_67"),
    ]:
        set_bone_world_rot(arm, rest_cache, b0, rx=+0.66 * tuck_strength + 0.09 * w)
        set_bone_world_rot(arm, rest_cache, b1, rx=-0.26 * tuck_strength - 0.06 * w)
        set_bone_world_rot(arm, rest_cache, b2, rx=+0.42 * tuck_strength + 0.06 * w2)
        set_bone_world_rot(arm, rest_cache, b3, rx=+0.26 * tuck_strength)
        set_bone_world_rot(arm, rest_cache, b4, rx=+0.18 * tuck_strength)


def pose_spine_head(arm, rest_cache, body_pitch=0.0, body_roll=0.0, body_yaw=0.0, neck_pitch=0.0, neck_yaw=0.0, jaw_open=0.0):
    # Counter-yaw +0.10 rad on base neck to center rest head offset (-0.16m X -> ~0.0m X)
    set_bone_world_rot(arm, rest_cache, "tripo::Spine_0", rx=0.35 * body_pitch, ry=0.40 * body_roll, rz=0.35 * body_yaw)
    set_bone_world_rot(arm, rest_cache, "tripo::Spine_1", rx=0.35 * body_pitch, ry=0.35 * body_roll, rz=0.35 * body_yaw)
    set_bone_world_rot(arm, rest_cache, "tripo::Spine_2", rx=0.30 * body_pitch, ry=0.25 * body_roll, rz=0.30 * body_yaw)
    set_bone_world_rot(arm, rest_cache, "tripo::Head_0", rx=0.35 * neck_pitch, rz=-0.10 + 0.35 * neck_yaw)
    set_bone_world_rot(arm, rest_cache, "tripo::Head_1", rx=0.35 * neck_pitch, rz=-0.06 + 0.35 * neck_yaw)
    set_bone_world_rot(arm, rest_cache, "tripo::Head_2", rx=0.30 * neck_pitch, rz=0.30 * neck_yaw)
    if jaw_open != 0.0:
        set_bone_world_rot(arm, rest_cache, "bone_9", rx=jaw_open)


def build_action(arm, rest_cache, name, frames, pose_fn):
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


def make_animations(arm, rest_cache):
    actions = {}

    # 1. Idle (44 frames, 1.83s) — Majestic mid-air hover with wide, sweeping aerodynamic wingbeats
    # Note: Ice Dragon's rest pose already has wings angled up ~40 deg, so bias downward (-0.24 rad)
    # for a dramatic wide wingspan and use sin(ph) so frame 0 portrait is wide-spread & heroic!
    def pose_idle(u):
        ph = 2.0 * math.pi * u
        # With sin(ph): upstroke peaks at pi/2, downstroke drives lift peaking near 3*pi/2 (-sin(ph - 0.6))
        hover_z = 0.06 + 0.090 * (-math.sin(ph - 0.60))
        sway_x = 0.025 * math.sin(ph)
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dx=sway_x, dy=0.0, dz=hover_z)

        body_pitch = 0.05 + 0.06 * math.cos(ph)
        body_roll = 0.04 * math.sin(ph)
        pose_spine_head(
            arm, rest_cache,
            body_pitch=body_pitch,
            body_roll=body_roll,
            neck_pitch=-0.05 - 0.05 * math.cos(ph - 0.4),
            neck_yaw=0.14 * math.sin(ph),
            jaw_open=0.06 * (0.5 + 0.5 * math.sin(ph - 0.8)),
        )

        # Deep, wide wingbeat arc centered lower (+42 deg upstroke down to -30 deg deep downstroke!)
        f_sh  = -0.34 + 0.32 * math.sin(ph)
        f_el  = -0.20 + 0.22 * math.sin(ph - 0.55)
        f_wr  = -0.14 + 0.18 * math.sin(ph - 1.05)
        f_tip = -0.08 + 0.22 * math.sin(ph - 1.45)
        sweep = 0.08 + 0.14 * math.cos(ph)
        pose_wings(arm, rest_cache, f_sh, f_el, f_wr, f_tip, sweep_rad=sweep)

        pose_tail(arm, rest_cache, phase=ph, yaw_amp=0.12, pitch_amp=0.055, uncurl=0.14)
        pose_limbs_flight(arm, rest_cache, ph, tuck_strength=0.16)

    actions["Idle"] = build_action(arm, rest_cache, "Idle", 44, pose_idle)

    # 2. Walk & CoastWalk (36 frames, 1.50s) — Graceful cruising flight over Moonbay Coast
    WALK_FRAMES = 36
    WALK_STRIDE = 1.95

    def pose_cruise(u):
        ph = 2.0 * math.pi * u
        hover_z = 0.14 + 0.095 * (-math.sin(ph - 0.60))
        sway_x = 0.020 * math.sin(ph)
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dx=sway_x, dy=0.0, dz=hover_z)

        body_pitch = +0.14 + 0.06 * math.cos(ph)
        body_roll = 0.05 * math.sin(ph)
        pose_spine_head(
            arm, rest_cache,
            body_pitch=body_pitch,
            body_roll=body_roll,
            neck_pitch=-0.12 - 0.05 * math.cos(ph - 0.4),
            neck_yaw=0.06 * math.sin(ph),
        )

        # Centered lower so downstroke plunges decisively below horizontal (-30 deg)!
        f_sh  = -0.36 + 0.36 * math.sin(ph)
        f_el  = -0.22 + 0.26 * math.sin(ph - 0.55)
        f_wr  = -0.15 + 0.20 * math.sin(ph - 1.05)
        f_tip = -0.08 + 0.25 * math.sin(ph - 1.45)
        sweep = 0.16 + 0.18 * math.cos(ph)
        pose_wings(arm, rest_cache, f_sh, f_el, f_wr, f_tip, sweep_rad=sweep, asym=0.02 * math.sin(ph))

        pose_tail(arm, rest_cache, phase=ph, yaw_amp=0.14, pitch_amp=0.06, uncurl=0.22)
        pose_limbs_flight(arm, rest_cache, ph, tuck_strength=0.35)

    actions["Walk"] = build_action(arm, rest_cache, "Walk", WALK_FRAMES, pose_cruise)
    actions["CoastWalk"] = build_action(arm, rest_cache, "CoastWalk", WALK_FRAMES, pose_cruise)

    # 3. Run (26 frames, 1.083s) — Fast, unmistakable aerodynamic Frost-Dive / Power Soar!
    RUN_FRAMES = 26
    RUN_STRIDE = 3.05

    def pose_run(u):
        ph = 2.0 * math.pi * u
        hover_z = 0.26 + 0.11 * (-math.sin(ph - 0.55))
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dx=0.0, dy=0.0, dz=hover_z)

        # Aggressive sleek horizontal dart (+0.38 rad forward spine pitch + extended level head!)
        body_pitch = +0.38 + 0.08 * math.cos(ph)
        pose_spine_head(
            arm, rest_cache,
            body_pitch=body_pitch,
            body_roll=0.04 * math.sin(ph),
            neck_pitch=-0.30 - 0.05 * math.cos(ph - 0.3),
            neck_yaw=0.02 * math.sin(ph),
            jaw_open=0.12,
        )

        # Deep, sweeping power-strokes pushing below chest level!
        f_sh  = -0.40 + 0.44 * math.sin(ph)
        f_el  = -0.26 + 0.30 * math.sin(ph - 0.55)
        f_wr  = -0.18 + 0.24 * math.sin(ph - 1.05)
        f_tip = -0.10 + 0.28 * math.sin(ph - 1.45)
        sweep = 0.36 + 0.22 * math.cos(ph)
        pose_wings(arm, rest_cache, f_sh, f_el, f_wr, f_tip, sweep_rad=sweep)

        # Fully uncurled streaming high-speed tail banner + deeply tucked rearward talons!
        pose_tail(arm, rest_cache, phase=ph, yaw_amp=0.16, pitch_amp=0.08, uncurl=0.38)
        pose_limbs_flight(arm, rest_cache, ph, tuck_strength=1.05)

    actions["Run"] = build_action(arm, rest_cache, "Run", RUN_FRAMES, pose_run)

    # 4. JumpStart (10 frames) — Powerful upward wing-thrust climb
    def pose_jump_start(u):
        s = smoothstep(0.0, 1.0, u)
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dz=0.08 + 0.24 * s)
        pose_spine_head(arm, rest_cache, body_pitch=-0.18 * s, neck_pitch=0.10 * s, jaw_open=0.14 * s)
        f = -0.05 - 0.65 * s
        pose_wings(arm, rest_cache, f, -0.18 - 0.25 * s, -0.12 - 0.18 * s, -0.08 - 0.20 * s, sweep_rad=0.14)
        pose_tail(arm, rest_cache, phase=u * math.pi, yaw_amp=0.08, pitch_amp=0.06, uncurl=0.16)
        pose_limbs_flight(arm, rest_cache, u * math.pi, tuck_strength=0.65)

    actions["JumpStart"] = build_action(arm, rest_cache, "JumpStart", 10, pose_jump_start)

    # 5. JumpAir (24 frames) — High-altitude thermal glide with wide spread frost wings
    def pose_jump_air(u):
        ph = 2.0 * math.pi * u
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dz=0.30 + 0.05 * math.sin(ph))
        pose_spine_head(arm, rest_cache, body_pitch=+0.12 + 0.04 * math.cos(ph), neck_pitch=-0.10)
        pose_wings(
            arm, rest_cache,
            -0.36 + 0.16 * math.sin(ph),
            -0.22 + 0.12 * math.sin(ph - 0.5),
            -0.14 + 0.10 * math.sin(ph - 1.0),
            -0.08 + 0.12 * math.sin(ph - 1.3),
            sweep_rad=0.14,
        )
        pose_tail(arm, rest_cache, phase=ph, yaw_amp=0.10, pitch_amp=0.04, uncurl=0.26)
        pose_limbs_flight(arm, rest_cache, ph, tuck_strength=0.72)

    actions["JumpAir"] = build_action(arm, rest_cache, "JumpAir", 24, pose_jump_air)

    # 6. JumpLand (12 frames) — Flared-wing aerial brake into hover
    def pose_jump_land(u):
        s = smoothstep(0.0, 1.0, u)
        flare = math.sin(math.pi * s)
        set_bone_world_delta_pos(arm, rest_cache, "tripo::Root", dz=0.22 * (1.0 - s) + 0.06)
        pose_spine_head(arm, rest_cache, body_pitch=-0.16 * flare, neck_pitch=+0.12 * flare)
        pose_wings(arm, rest_cache, -0.32 + 0.18 * flare, -0.18 + 0.10 * flare, -0.12 + 0.08 * flare, -0.06 + 0.08 * flare, sweep_rad=-0.08 * flare)
        pose_tail(arm, rest_cache, phase=u * math.pi, yaw_amp=0.08, pitch_amp=0.05, uncurl=0.12)
        pose_limbs_flight(arm, rest_cache, u * math.pi, tuck_strength=0.18)

    actions["JumpLand"] = build_action(arm, rest_cache, "JumpLand", 12, pose_jump_land)

    return actions, WALK_STRIDE, RUN_STRIDE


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

    with open(out_path, "rb") as f:
        data = f.read()
    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    json_len, json_type = struct.unpack_from("<I4s", data, 12)
    gltf = json.loads(data[20:20 + json_len].decode("utf-8"))
    bin_rest = data[20 + json_len:]

    gltf.setdefault("extras", {})["quadrupedRig"] = {
        "species": "ice-dragon",
        "coastWalkRate": 1.0,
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
    arm.name = "IceDragonArmature"
    mesh.name = "IceDragonMesh"
    normalize_rig_and_mesh(arm, mesh)
    optimize_mesh_and_textures(mesh)
    clean_skeleton(arm, mesh)
    rest_cache = build_rest_cache(arm)
    actions, walk_stride, run_stride = make_animations(arm, rest_cache)
    setup_nla_and_export(arm, actions, out_glb, walk_stride, run_stride)


if __name__ == "__main__":
    main()
