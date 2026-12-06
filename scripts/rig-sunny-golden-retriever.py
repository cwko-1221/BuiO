"""
Rig and animate the Golden Retriever GLB for Moonbay Coast 3D & Pet Paradise.

Input:  Unrigged Tripo Golden Retriever GLB
Output: Rigged & animated GLB at pet-app/src/coast/assets/sunny-golden.glb
        with 14-bone quadruped armature (matching golden-pup.glb / pet-model.ts),
        watertight UV-preserving vertex welding, smooth cleaned skin weights,
        optimized textures (1024 basecolor, 512 rm/normal),
        and 6 animation clips: Idle, Walk, Run, JumpStart, JumpAir, JumpLand.
"""
import bpy
import bmesh
import math
import mathutils
import os
import sys
import tempfile

argv = sys.argv[sys.argv.index("--") + 1:]
in_glb = argv[0]
out_glb = argv[1]
preview_dir = argv[2] if len(argv) > 2 else None

TARGET_HEIGHT = 1.53
FPS = 24


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def smoothstep(edge0, edge1, x):
    if edge1 == edge0:
        return 1.0 if x >= edge1 else 0.0
    t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def optimize_textures():
    """Downscale 4096 Tripo textures to tablet-friendly resolution (1024 basecolor, 512 aux)."""
    tmp_dir = tempfile.mkdtemp(prefix="sunny_golden_tex_")
    for img in list(bpy.data.images):
        # Force Blender to decode packed glTF image buffer so size & pixels are loaded
        try:
            img.pixels[0]
        except Exception:
            continue
        w, h = img.size[0], img.size[1]
        if w == 0 or h == 0:
            continue
        name_l = img.name.lower()
        is_base = "basecolor" in name_l or "albedo" in name_l or "diffuse" in name_l
        target = 1024 if is_base else 512
        if max(w, h) > target:
            img.scale(target, target)
        ext = ".jpg" if is_base or "rm" in name_l else ".png"
        out_path = os.path.join(tmp_dir, os.path.splitext(img.name)[0] + ext)
        img.filepath_raw = out_path
        img.file_format = 'JPEG' if ext == ".jpg" else 'PNG'
        img.save()
        img.pack()
        print(f"Texture {img.name}: {w}x{h} -> {img.size[0]}x{img.size[1]} ({img.file_format})")


def weld_uv_seams(mesh_obj):
    """
    Weld coincident split vertices from Tripo glTF import while 100% preserving per-loop UVs.
    Eliminates UV-seam mesh tearing during skeletal deformation!
    """
    before = len(mesh_obj.data.vertices)
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(mesh_obj.data)
    bm.free()
    mesh_obj.data.update()
    # Set smooth shading so welded surface looks soft and organic
    for p in mesh_obj.data.polygons:
        p.use_smooth = True
    after = len(mesh_obj.data.vertices)
    print(f"Welded split UV-seam vertices: {before} -> {after} verts")


def normalize_mesh(mesh_obj):
    """Apply transforms, align facing -Y symmetrically, scale height to 1.53, ground Z=0."""
    bpy.context.view_layer.objects.active = mesh_obj
    mesh_obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    weld_uv_seams(mesh_obj)

    verts = [v.co.copy() for v in mesh_obj.data.vertices]
    min_z = min(v.z for v in verts)
    max_z = max(v.z for v in verts)
    z_span = max_z - min_z

    # Measure fore vs hind paw midpoints to remove slight yaw in source scan
    paw_verts = [v for v in verts if v.z < min_z + z_span * 0.14]
    y_mid = (min(v.y for v in paw_verts) + max(v.y for v in paw_verts)) * 0.5
    fore_paws = [v for v in paw_verts if v.y < y_mid]
    hind_paws = [v for v in paw_verts if v.y >= y_mid]
    fx = sum(v.x for v in fore_paws) / len(fore_paws)
    fy = sum(v.y for v in fore_paws) / len(fore_paws)
    hx = sum(v.x for v in hind_paws) / len(hind_paws)
    hy = sum(v.y for v in hind_paws) / len(hind_paws)

    # Vector from hind to fore is (dx, dy) with dy < 0 (pointing toward -Y).
    # Rotating by +theta around Z sends (0, -1) -> (+sin(theta), -cos(theta)).
    # To bring (dx, dy) onto (0, -L), rotate by -atan2(dx, -dy) = +atan2(hx - fx, -(fy - hy)).
    dx = fx - hx
    dy = fy - hy  # negative
    yaw_err = math.atan2(dx, -dy)  # negative when fore is to -X relative to hind
    corr_yaw = -yaw_err * 0.75     # positive CCW rotation moves fore +X, hind -X!
    print(f"Detected body yaw={math.degrees(yaw_err):.2f} deg, applying {math.degrees(corr_yaw):+.2f} deg")

    rot_m = mathutils.Matrix.Rotation(corr_yaw, 4, 'Z')
    for v in mesh_obj.data.vertices:
        v.co = rot_m @ v.co

    # Recompute center from paws + crown (excluding asymmetric curled tail)
    verts = [v.co.copy() for v in mesh_obj.data.vertices]
    min_z = min(v.z for v in verts)
    max_z = max(v.z for v in verts)
    scale = TARGET_HEIGHT / (max_z - min_z)
    z_span = max_z - min_z

    paw_verts = [v for v in verts if v.z < min_z + z_span * 0.14]
    crown_verts = [v for v in verts if v.z > min_z + z_span * 0.90]
    cx = (sum(v.x for v in paw_verts) / len(paw_verts) * 0.65 +
          sum(v.x for v in crown_verts) / len(crown_verts) * 0.35)
    body_verts = [v for v in verts if v.z < min_z + z_span * 0.45]
    cy = (min(v.y for v in body_verts) + max(v.y for v in body_verts)) * 0.5

    for v in mesh_obj.data.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - min_z) * scale

    mesh_obj.data.update()
    mesh_obj.name = "SunnyGoldenRetriever"
    mesh_obj.data.name = "SunnyGoldenRetrieverMesh"
    return measure_landmarks(mesh_obj)


def measure_landmarks(mesh_obj):
    verts = [v.co for v in mesh_obj.data.vertices]

    def avg_box(cond, fallback):
        pts = [v for v in verts if cond(v)]
        if not pts:
            return mathutils.Vector(fallback)
        return mathutils.Vector((
            sum(p.x for p in pts) / len(pts),
            sum(p.y for p in pts) / len(pts),
            sum(p.z for p in pts) / len(pts),
        ))

    lm = {}
    for key, x_sign, y_sign in [
        ("FL", -1, -1), ("FR", 1, -1), ("HL", -1, 1), ("HR", 1, 1)
    ]:
        def q_cond(v, z0, z1, xs=x_sign, ys=y_sign, k=key):
            if not (z0 <= v.z <= z1):
                return False
            if xs < 0 and v.x >= -0.02:
                return False
            if xs > 0 and v.x <= 0.02:
                return False
            if ys < 0 and v.y >= 0.02:
                return False
            if ys > 0 and v.y <= 0.05:
                return False
            if k == "HR" and v.y > 0.52 and v.z > 0.45:
                return False
            return True

        lm[f"{key}_paw"] = avg_box(lambda v: q_cond(v, 0.00, 0.14), (x_sign * 0.18, y_sign * 0.35, 0.05))
        lm[f"{key}_mid"] = avg_box(lambda v: q_cond(v, 0.20, 0.34), (x_sign * 0.17, y_sign * 0.32, 0.27))
        lm[f"{key}_top"] = avg_box(lambda v: q_cond(v, 0.52, 0.68), (x_sign * 0.17, y_sign * 0.30, 0.60))

    crown = avg_box(lambda v: v.z > 1.44, (0.0, -0.45, 1.50))
    crown.z = max(v.z for v in verts)
    lm["crown"] = crown
    lm["ear_l"] = avg_box(lambda v: v.x < -0.18 and v.y < -0.10 and v.z > 0.96, (-0.25, -0.38, 1.20))
    lm["ear_r"] = avg_box(lambda v: v.x >  0.18 and v.y < -0.10 and v.z > 0.96, ( 0.25, -0.38, 1.20))
    lm["tail_root"] = avg_box(lambda v: 0.46 <= v.y <= 0.62 and v.z > 0.68, (0.04, 0.52, 0.84))
    lm["tail_tip"] = avg_box(lambda v: v.y > 0.72 and v.z > 0.55, (0.28, 0.82, 0.76))

    for k, val in lm.items():
        print(f"  LM {k:10s}: ({val.x:+.3f}, {val.y:+.3f}, {val.z:+.3f})")
    return lm


def create_armature(lm):
    arm_data = bpy.data.armatures.new("SunnyGoldenArmature")
    arm_obj = bpy.data.objects.new("SunnyGolden", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, deform=True):
        b = eb.new(name)
        b.head = mathutils.Vector(head)
        b.tail = mathutils.Vector(tail)
        b.use_deform = deform
        if parent:
            b.parent = eb[parent]
        return b

    fore_top_z = 0.66
    fore_mid_z = 0.28
    hind_top_z = 0.68
    hind_mid_z = 0.29

    # Body spine root
    body_y_back = (lm["HL_top"].y + lm["HR_top"].y) * 0.5 * 0.55
    body_y_front = (lm["FL_top"].y + lm["FR_top"].y) * 0.5 * 0.85
    add_bone("Body", (0.0, body_y_back, 0.78), (0.0, body_y_front, 0.84), parent=None)

    # Head & neck
    neck_y = (lm["FL_top"].y + lm["FR_top"].y) * 0.5 - 0.04
    add_bone("Head", (0.0, neck_y, 0.98), (lm["crown"].x * 0.5, lm["crown"].y - 0.04, 1.38), parent="Body")

    # Floppy ears
    add_bone("Ear.L", (lm["ear_l"].x + 0.07, lm["ear_l"].y, 1.36), (lm["ear_l"].x - 0.04, lm["ear_l"].y, 1.02), parent="Head")
    add_bone("Ear.R", (lm["ear_r"].x - 0.07, lm["ear_r"].y, 1.36), (lm["ear_r"].x + 0.04, lm["ear_r"].y, 1.02), parent="Head")

    # HatSocket (non-deforming)
    add_bone("HatSocket", (lm["crown"].x * 0.5, lm["crown"].y, TARGET_HEIGHT),
             (lm["crown"].x * 0.5, lm["crown"].y, TARGET_HEIGHT + 0.22), parent="Head", deform=False)

    # Tail (follows actual curled fluffy tail)
    tr = lm["tail_root"]
    tt = lm["tail_tip"]
    add_bone("Tail", (tr.x * 0.30, min(tr.y, 0.50), clamp(tr.z, 0.78, 0.88)),
             (tt.x, tt.y, tt.z), parent="Body")

    # Forelegs & ForePaws
    for side, key in [("L", "FL"), ("R", "FR")]:
        top = lm[f"{key}_top"]
        mid = lm[f"{key}_mid"]
        paw = lm[f"{key}_paw"]
        hip_p = (top.x, (top.y + mid.y) * 0.5, fore_top_z)
        mid_p = (mid.x, mid.y, fore_mid_z)
        paw_tip = (paw.x, paw.y - 0.04, 0.02)
        add_bone(f"Fore.{side}", hip_p, mid_p, parent="Body")
        add_bone(f"ForePaw.{side}", mid_p, paw_tip, parent=f"Fore.{side}")

    # Hindlegs & HindPaws
    for side, key in [("L", "HL"), ("R", "HR")]:
        top = lm[f"{key}_top"]
        mid = lm[f"{key}_mid"]
        paw = lm[f"{key}_paw"]
        hip_p = (top.x, (top.y + mid.y) * 0.5, hind_top_z)
        mid_p = (mid.x, mid.y, hind_mid_z)
        paw_tip = (paw.x, paw.y - 0.03, 0.02)
        add_bone(f"Hind.{side}", hip_p, mid_p, parent="Body")
        add_bone(f"HindPaw.{side}", mid_p, paw_tip, parent=f"Hind.{side}")

    for b in eb:
        bvec = (b.tail - b.head).normalized()
        world_x = mathutils.Vector((1.0, 0.0, 0.0))
        if abs(bvec.dot(world_x)) < 0.95:
            z_target = world_x.cross(bvec).normalized()
            b.align_roll(z_target)

    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_obj


def bind_and_clean_weights(mesh_obj, arm_obj, lm):
    """Bind watertight welded mesh with automatic weights, then apply smooth anatomical guards."""
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    vgroups = {vg.name: vg for vg in mesh_obj.vertex_groups}
    for b in arm_obj.data.bones:
        if b.use_deform and b.name not in vgroups:
            vgroups[b.name] = mesh_obj.vertex_groups.new(name=b.name)

    idx_to_name = {vg.index: vg.name for vg in mesh_obj.vertex_groups}
    leg_anchors = {
        "Fore.L": lm["FL_paw"], "Fore.R": lm["FR_paw"],
        "Hind.L": lm["HL_paw"], "Hind.R": lm["HR_paw"],
    }

    mesh = mesh_obj.data
    tail_root_y = min(lm["tail_root"].y, 0.50)

    for v in mesh.vertices:
        p = v.co
        w = {}
        for g in v.groups:
            n = idx_to_name.get(g.group)
            if n and g.weight > 1e-5:
                w[n] = g.weight

        # 1. Smooth tail isolation: keep Tail off Hind.R and keep Hind.R off the fluffy tail
        tail_mask = smoothstep(tail_root_y - 0.03, tail_root_y + 0.12, p.y) * smoothstep(0.42, 0.58, p.z)
        if tail_mask > 0.5:
            w = {"Tail": tail_mask, "Body": 1.0 - tail_mask}
        elif tail_mask < 0.05:
            w.pop("Tail", None)

        # 2. Prevent cross-side and fore/hind leg bleeding everywhere on the body
        if p.x < -0.05:
            for bad in ("Fore.R", "ForePaw.R", "Hind.R", "HindPaw.R"):
                w.pop(bad, None)
        elif p.x > 0.05:
            for bad in ("Fore.L", "ForePaw.L", "Hind.L", "HindPaw.L"):
                w.pop(bad, None)

        if p.y < -0.05:
            for bad in ("Hind.L", "HindPaw.L", "Hind.R", "HindPaw.R"):
                w.pop(bad, None)
        elif p.y > 0.08:
            for bad in ("Fore.L", "ForePaw.L", "Fore.R", "ForePaw.R"):
                w.pop(bad, None)

        # 3. Clean lower legs (Z < 0.36): strictly belong to nearest leg + paw
        if tail_mask <= 0.5 and p.z < 0.36:
            best_leg = min(leg_anchors.keys(), key=lambda k: (p.x - leg_anchors[k].x)**2 + (p.y - leg_anchors[k].y)**2)
            paw_name = best_leg.replace(".", "Paw.")
            paw_w = 1.0 - smoothstep(0.18, 0.34, p.z)
            w = {paw_name: paw_w, best_leg: 1.0 - paw_w}

        # 4. Keep paw bones off upper torso/chest
        if p.z > 0.45:
            for paw in ("ForePaw.L", "ForePaw.R", "HindPaw.L", "HindPaw.R"):
                w.pop(paw, None)

        # 5. Clean head & floppy ears
        if p.z > 0.96 and p.y < -0.15:
            for bad in ("Fore.L", "ForePaw.L", "Fore.R", "ForePaw.R", "Hind.L", "HindPaw.L", "Hind.R", "HindPaw.R", "Tail"):
                w.pop(bad, None)
            if p.y < -0.58:
                w.pop("Ear.L", None)
                w.pop("Ear.R", None)
            if p.x > -0.10:
                w.pop("Ear.L", None)
            if p.x < 0.10:
                w.pop("Ear.R", None)

        if not w or sum(w.values()) < 1e-5:
            w = {"Body": 1.0}

        items = sorted(w.items(), key=lambda kv: -kv[1])[:4]
        total = sum(val for _, val in items)
        for vg in mesh_obj.vertex_groups:
            vg.remove([v.index])
        for bname, val in items:
            if bname in vgroups and val / total > 1e-4:
                vgroups[bname].add([v.index], val / total, 'REPLACE')

    # Smooth weights cleanly across the watertight manifold mesh
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.5, repeat=4, expand=0.0)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    bpy.ops.object.mode_set(mode='OBJECT')


def key_all_bones(arm_obj, frame):
    for pb in arm_obj.pose.bones:
        if pb.name == "HatSocket":
            continue
        pb.keyframe_insert(data_path="location", frame=frame)
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)


def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def build_action(arm_obj, name, frame_end, pose_fn):
    act = bpy.data.actions.new(name=name)
    act.use_fake_user = True
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = act
    if hasattr(act, "slots") and len(act.slots) == 0:
        slot = act.slots.new(id_type='OBJECT', name=arm_obj.name)
        arm_obj.animation_data.action_slot = slot
    elif hasattr(act, "slots") and len(act.slots) > 0:
        arm_obj.animation_data.action_slot = act.slots[0]

    span = max(1, frame_end - 1)
    for f in range(1, frame_end + 1):
        t = (f - 1) / span
        reset_pose(arm_obj)
        pose_fn(arm_obj, t)
        key_all_bones(arm_obj, f)

    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, act)
    strip.action_frame_start = 1
    strip.action_frame_end = frame_end
    return act


def verify_body_axes(arm_obj):
    pb = arm_obj.pose.bones["Body"]
    mat = pb.bone.matrix_local.to_3x3()
    up_local = mat.inverted() @ mathutils.Vector((0.0, 0.0, 1.0))
    fwd_local = mat.inverted() @ mathutils.Vector((0.0, -1.0, 0.0))

    tpb = arm_obj.pose.bones["Tail"]
    tmat = tpb.bone.matrix_local.to_3x3()
    wag_axis_tail = (tmat.inverted() @ mathutils.Vector((0.0, 0.0, 1.0))).normalized()
    pitch_body = (mat.inverted() @ mathutils.Vector((1.0, 0.0, 0.0))).normalized()
    hmat = arm_obj.pose.bones["Head"].bone.matrix_local.to_3x3()
    pitch_head = (hmat.inverted() @ mathutils.Vector((1.0, 0.0, 0.0))).normalized()
    yaw_head = (hmat.inverted() @ mathutils.Vector((0.0, 0.0, 1.0))).normalized()
    roll_head = (hmat.inverted() @ mathutils.Vector((0.0, -1.0, 0.0))).normalized()

    return {
        "up_body": up_local,
        "fwd_body": fwd_local,
        "pitch_body": pitch_body,
        "pitch_head": pitch_head,
        "yaw_head": yaw_head,
        "roll_head": roll_head,
        "wag_tail": wag_axis_tail,
        "pitch_tail": (tmat.inverted() @ mathutils.Vector((1.0, 0.0, 0.0))).normalized(),
    }


def set_axis_rot(arm_obj, bone_name, axis_angles, loc=(0, 0, 0)):
    pb = arm_obj.pose.bones[bone_name]
    pb.rotation_mode = 'QUATERNION'
    pb.location = mathutils.Vector(loc)
    q = mathutils.Quaternion((1.0, 0.0, 0.0, 0.0))
    for axis, deg in axis_angles:
        q = q @ mathutils.Quaternion(axis, math.radians(deg))
    pb.rotation_quaternion = q


def create_animations(arm_obj):
    ax = verify_body_axes(arm_obj)

    leg_pitch = {}
    for bname in ["Fore.L", "ForePaw.L", "Fore.R", "ForePaw.R", "Hind.L", "HindPaw.L", "Hind.R", "HindPaw.R", "Ear.L", "Ear.R"]:
        bm = arm_obj.pose.bones[bname].bone.matrix_local.to_3x3()
        leg_pitch[bname] = (bm.inverted() @ mathutils.Vector((1.0, 0.0, 0.0))).normalized()

    def test_leg_sign(bname, child_name):
        reset_pose(arm_obj)
        pb = arm_obj.pose.bones[bname]
        cpb = arm_obj.pose.bones[child_name]
        bpy.context.view_layer.update()
        y0 = (arm_obj.matrix_world @ cpb.tail).y
        pb.rotation_quaternion = mathutils.Quaternion(leg_pitch[bname], math.radians(20.0))
        bpy.context.view_layer.update()
        y1 = (arm_obj.matrix_world @ cpb.tail).y
        reset_pose(arm_obj)
        bpy.context.view_layer.update()
        return 1.0 if y1 < y0 else -1.0

    f_sign = test_leg_sign("Fore.L", "ForePaw.L")
    h_sign = test_leg_sign("Hind.L", "HindPaw.L")
    print(f"Axis-verified leg signs: fore={f_sign:+.0f}, hind={h_sign:+.0f}")

    ear_flap = {}
    for bname in ["Ear.L", "Ear.R"]:
        bm = arm_obj.pose.bones[bname].bone.matrix_local.to_3x3()
        ear_flap[bname] = (bm.inverted() @ mathutils.Vector((0.0, -1.0, 0.0))).normalized()

    def leg_cycle(phase, amp_deg, paw_flex_deg, sign, is_hind=False):
        ang = math.sin(phase * 2.0 * math.pi)
        swing_lift = max(0.0, math.cos(phase * 2.0 * math.pi))
        leg_deg = ang * amp_deg * sign
        if is_hind:
            paw_deg = (-ang * amp_deg * 0.45 - swing_lift * paw_flex_deg) * sign
        else:
            paw_deg = (-ang * amp_deg * 0.40 - swing_lift * paw_flex_deg) * sign
        return leg_deg, paw_deg

    # 1. IDLE (49 frames = 2.0s @ 24fps)
    def pose_idle(arm, t):
        s1 = math.sin(t * 2.0 * math.pi)
        s2 = math.sin(t * 4.0 * math.pi)
        bob = ax["up_body"] * (0.012 * (0.5 - 0.5 * math.cos(t * 4.0 * math.pi)))
        set_axis_rot(arm, "Body", [(ax["pitch_body"], 0.8 * s2)], loc=bob)
        set_axis_rot(arm, "Head", [
            (ax["pitch_head"], 2.2 * s1),
            (ax["yaw_head"], 3.5 * s1),
            (ax["roll_head"], 2.0 * math.sin(t * 2.0 * math.pi + 0.5)),
        ])
        set_axis_rot(arm, "Ear.L", [(ear_flap["Ear.L"], 2.5 * s2), (leg_pitch["Ear.L"], 1.5 * s1)])
        set_axis_rot(arm, "Ear.R", [(ear_flap["Ear.R"], -2.5 * s2), (leg_pitch["Ear.R"], 1.5 * s1)])
        set_axis_rot(arm, "Tail", [
            (ax["wag_tail"], 16.0 * math.sin(t * 4.0 * math.pi)),
            (ax["pitch_tail"], 4.0 * s2),
        ])

    # 2. WALK (25 frames = 1.0s @ 24fps): diagonal trot
    def pose_walk(arm, t):
        fl_d, flp_d = leg_cycle(t, 15.5, 14.0, f_sign, is_hind=False)
        fr_d, frp_d = leg_cycle((t + 0.5) % 1.0, 15.5, 14.0, f_sign, is_hind=False)
        hr_d, hrp_d = leg_cycle((t + 0.06) % 1.0, 15.5, 15.0, h_sign, is_hind=True)
        hl_d, hlp_d = leg_cycle((t + 0.56) % 1.0, 15.5, 15.0, h_sign, is_hind=True)

        bob_h = 0.024 * (0.5 - 0.5 * math.cos(t * 4.0 * math.pi))
        body_pitch = 2.0 * math.sin(t * 4.0 * math.pi)
        set_axis_rot(arm, "Body", [(ax["pitch_body"], body_pitch)], loc=ax["up_body"] * bob_h)
        set_axis_rot(arm, "Head", [
            (ax["pitch_head"], -2.5 * math.sin(t * 4.0 * math.pi + 0.4)),
            (ax["yaw_head"], 2.2 * math.sin(t * 2.0 * math.pi)),
        ])
        ear_bounce = 4.5 * math.sin(t * 4.0 * math.pi - 0.5)
        set_axis_rot(arm, "Ear.L", [(ear_flap["Ear.L"], ear_bounce), (leg_pitch["Ear.L"], 2.5 * math.sin(t * 2.0 * math.pi))])
        set_axis_rot(arm, "Ear.R", [(ear_flap["Ear.R"], -ear_bounce), (leg_pitch["Ear.R"], -2.5 * math.sin(t * 2.0 * math.pi))])
        set_axis_rot(arm, "Tail", [
            (ax["wag_tail"], 18.0 * math.sin(t * 2.0 * math.pi)),
            (ax["pitch_tail"], 5.0 * math.sin(t * 4.0 * math.pi)),
        ])

        set_axis_rot(arm, "Fore.L", [(leg_pitch["Fore.L"], fl_d)])
        set_axis_rot(arm, "ForePaw.L", [(leg_pitch["ForePaw.L"], flp_d)])
        set_axis_rot(arm, "Fore.R", [(leg_pitch["Fore.R"], fr_d)])
        set_axis_rot(arm, "ForePaw.R", [(leg_pitch["ForePaw.R"], frp_d)])
        set_axis_rot(arm, "Hind.L", [(leg_pitch["Hind.L"], hl_d)])
        set_axis_rot(arm, "HindPaw.L", [(leg_pitch["HindPaw.L"], hlp_d)])
        set_axis_rot(arm, "Hind.R", [(leg_pitch["Hind.R"], hr_d)])
        set_axis_rot(arm, "HindPaw.R", [(leg_pitch["HindPaw.R"], hrp_d)])

    # 3. RUN (17 frames = 0.67s @ 24fps): lively gallop
    def pose_run(arm, t):
        ang = t * 2.0 * math.pi
        fl_d, flp_d = leg_cycle(t, 26.0, 20.0, f_sign, is_hind=False)
        fr_d, frp_d = leg_cycle((t + 0.12) % 1.0, 26.0, 20.0, f_sign, is_hind=False)
        hl_d, hlp_d = leg_cycle((t + 0.50) % 1.0, 26.0, 22.0, h_sign, is_hind=True)
        hr_d, hrp_d = leg_cycle((t + 0.62) % 1.0, 26.0, 22.0, h_sign, is_hind=True)

        bob_h = 0.08 * max(0.0, math.sin(ang)) - 0.02 * max(0.0, -math.sin(ang))
        pitch = 7.0 * math.cos(ang)
        set_axis_rot(arm, "Body", [(ax["pitch_body"], pitch)], loc=ax["up_body"] * bob_h)
        set_axis_rot(arm, "Head", [(ax["pitch_head"], -pitch * 0.65 + 2.0)])
        ear_b = 10.0 * math.sin(ang - 0.6)
        set_axis_rot(arm, "Ear.L", [(ear_flap["Ear.L"], 6.0 + ear_b), (leg_pitch["Ear.L"], -7.0)])
        set_axis_rot(arm, "Ear.R", [(ear_flap["Ear.R"], -6.0 - ear_b), (leg_pitch["Ear.R"], -7.0)])
        set_axis_rot(arm, "Tail", [
            (ax["wag_tail"], 14.0 * math.sin(ang)),
            (ax["pitch_tail"], -7.0 + 5.0 * math.cos(ang)),
        ])

        set_axis_rot(arm, "Fore.L", [(leg_pitch["Fore.L"], fl_d)])
        set_axis_rot(arm, "ForePaw.L", [(leg_pitch["ForePaw.L"], flp_d)])
        set_axis_rot(arm, "Fore.R", [(leg_pitch["Fore.R"], fr_d)])
        set_axis_rot(arm, "ForePaw.R", [(leg_pitch["ForePaw.R"], frp_d)])
        set_axis_rot(arm, "Hind.L", [(leg_pitch["Hind.L"], hl_d)])
        set_axis_rot(arm, "HindPaw.L", [(leg_pitch["HindPaw.L"], hlp_d)])
        set_axis_rot(arm, "Hind.R", [(leg_pitch["Hind.R"], hr_d)])
        set_axis_rot(arm, "HindPaw.R", [(leg_pitch["HindPaw.R"], hrp_d)])

    # 4. JUMP START (9 frames)
    def pose_jump_start(arm, t):
        if t < 0.45:
            k = smoothstep(0.0, 0.45, t)
            drop = -0.08 * k
            pitch = -6.0 * k
            fore_a = -14.0 * k * f_sign
            fore_p = 18.0 * k * f_sign
            hind_a = 16.0 * k * h_sign
            hind_p = -18.0 * k * h_sign
        else:
            k = smoothstep(0.45, 1.0, t)
            drop = -0.08 * (1.0 - k) + 0.06 * k
            pitch = -6.0 * (1.0 - k) + 12.0 * k
            fore_a = (-14.0 * (1.0 - k) + 25.0 * k) * f_sign
            fore_p = (18.0 * (1.0 - k) - 20.0 * k) * f_sign
            hind_a = (16.0 * (1.0 - k) - 26.0 * k) * h_sign
            hind_p = (-18.0 * (1.0 - k) + 16.0 * k) * h_sign

        set_axis_rot(arm, "Body", [(ax["pitch_body"], pitch)], loc=ax["up_body"] * drop)
        set_axis_rot(arm, "Head", [(ax["pitch_head"], -pitch * 0.45)])
        set_axis_rot(arm, "Ear.L", [(ear_flap["Ear.L"], 8.0 * t)])
        set_axis_rot(arm, "Ear.R", [(ear_flap["Ear.R"], -8.0 * t)])
        set_axis_rot(arm, "Tail", [(ax["pitch_tail"], -9.0 * t)])
        for s in ("L", "R"):
            set_axis_rot(arm, f"Fore.{s}", [(leg_pitch[f"Fore.{s}"], fore_a)])
            set_axis_rot(arm, f"ForePaw.{s}", [(leg_pitch[f"ForePaw.{s}"], fore_p)])
            set_axis_rot(arm, f"Hind.{s}", [(leg_pitch[f"Hind.{s}"], hind_a)])
            set_axis_rot(arm, f"HindPaw.{s}", [(leg_pitch[f"HindPaw.{s}"], hind_p)])

    # 5. JUMP AIR (17 frames loop)
    def pose_jump_air(arm, t):
        s = math.sin(t * 2.0 * math.pi)
        set_axis_rot(arm, "Body", [(ax["pitch_body"], 6.0 + 3.0 * s)], loc=ax["up_body"] * (0.055 + 0.015 * s))
        set_axis_rot(arm, "Head", [(ax["pitch_head"], -3.0 - 1.5 * s)])
        set_axis_rot(arm, "Ear.L", [(ear_flap["Ear.L"], 12.0 + 4.0 * s)])
        set_axis_rot(arm, "Ear.R", [(ear_flap["Ear.R"], -12.0 - 4.0 * s)])
        set_axis_rot(arm, "Tail", [(ax["wag_tail"], 14.0 * s), (ax["pitch_tail"], 8.0)])
        set_axis_rot(arm, "Fore.L", [(leg_pitch["Fore.L"], (24.0 + 4.0 * s) * f_sign)])
        set_axis_rot(arm, "ForePaw.L", [(leg_pitch["ForePaw.L"], -20.0 * f_sign)])
        set_axis_rot(arm, "Fore.R", [(leg_pitch["Fore.R"], (24.0 - 4.0 * s) * f_sign)])
        set_axis_rot(arm, "ForePaw.R", [(leg_pitch["ForePaw.R"], -20.0 * f_sign)])
        set_axis_rot(arm, "Hind.L", [(leg_pitch["Hind.L"], (-24.0 + 4.0 * s) * h_sign)])
        set_axis_rot(arm, "HindPaw.L", [(leg_pitch["HindPaw.L"], 16.0 * h_sign)])
        set_axis_rot(arm, "Hind.R", [(leg_pitch["Hind.R"], (-24.0 - 4.0 * s) * h_sign)])
        set_axis_rot(arm, "HindPaw.R", [(leg_pitch["HindPaw.R"], 16.0 * h_sign)])

    # 6. JUMP LAND (9 frames)
    def pose_jump_land(arm, t):
        k = smoothstep(0.0, 0.4, t) if t < 0.4 else (1.0 - smoothstep(0.4, 1.0, t))
        drop = -0.075 * k
        pitch = -5.5 * k
        set_axis_rot(arm, "Body", [(ax["pitch_body"], pitch)], loc=ax["up_body"] * drop)
        set_axis_rot(arm, "Head", [(ax["pitch_head"], -3.5 * k)])
        set_axis_rot(arm, "Ear.L", [(ear_flap["Ear.L"], -6.0 * k)])
        set_axis_rot(arm, "Ear.R", [(ear_flap["Ear.R"], 6.0 * k)])
        set_axis_rot(arm, "Tail", [(ax["pitch_tail"], 6.0 * k)])
        for s in ("L", "R"):
            set_axis_rot(arm, f"Fore.{s}", [(leg_pitch[f"Fore.{s}"], 12.0 * k * f_sign)])
            set_axis_rot(arm, f"ForePaw.{s}", [(leg_pitch[f"ForePaw.{s}"], -12.0 * k * f_sign)])
            set_axis_rot(arm, f"Hind.{s}", [(leg_pitch[f"Hind.{s}"], -10.0 * k * h_sign)])
            set_axis_rot(arm, f"HindPaw.{s}", [(leg_pitch[f"HindPaw.{s}"], 10.0 * k * h_sign)])

    bpy.context.scene.render.fps = FPS
    build_action(arm_obj, "Idle", 49, pose_idle)
    build_action(arm_obj, "Walk", 25, pose_walk)
    build_action(arm_obj, "Run", 17, pose_run)
    build_action(arm_obj, "JumpStart", 9, pose_jump_start)
    build_action(arm_obj, "JumpAir", 17, pose_jump_air)
    build_action(arm_obj, "JumpLand", 9, pose_jump_land)

    arm_obj.animation_data.action = None
    reset_pose(arm_obj)


def render_pose_verification(arm_obj, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x = 420
    scene.render.resolution_y = 420
    scene.render.film_transparent = False

    world = bpy.data.worlds.new("VerifyWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.88, 0.91, 0.95, 1.0)
        bg.inputs[1].default_value = 1.1

    sun_d = bpy.data.lights.new("Sun", type='SUN')
    sun_d.energy = 3.2
    sun = bpy.data.objects.new("Sun", sun_d)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(48), math.radians(15), math.radians(32))

    cam_d = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    center = mathutils.Vector((0.0, 0.0, 0.72))
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = True

    shots = [
        ("walk_f07_side", "Walk", 7,  (2.7, -0.1, 0.85)),
        ("walk_f19_side", "Walk", 19, (2.7, -0.1, 0.85)),
        ("run_f04_side",  "Run",  4,  (2.7, -0.1, 0.85)),
        ("run_f12_side",  "Run",  12, (2.7, -0.1, 0.85)),
        ("jump_air_3q",   "JumpAir", 5, (2.0, -2.0, 1.05)),
        ("idle_front",    "Idle", 1,  (0.0, -2.7, 0.85)),
    ]

    for label, act_name, frame, cam_loc in shots:
        act = bpy.data.actions[act_name]
        arm_obj.animation_data.action = act
        if hasattr(act, "slots") and len(act.slots) > 0:
            arm_obj.animation_data.action_slot = act.slots[0]
        scene.frame_set(frame)
        bpy.context.view_layer.update()

        cam.location = mathutils.Vector(cam_loc)
        cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out_dir, f"{label}.png")
        bpy.ops.render.render(write_still=True)

    arm_obj.animation_data.action = None
    reset_pose(arm_obj)
    for tr in arm_obj.animation_data.nla_tracks:
        tr.mute = False
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.objects.remove(sun, do_unlink=True)


def main():
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=in_glb)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    assert len(meshes) == 1, f"Expected 1 mesh, got {len(meshes)}"
    mesh_obj = meshes[0]

    if mesh_obj.parent:
        mw = mesh_obj.matrix_world.copy()
        p = mesh_obj.parent
        mesh_obj.parent = None
        mesh_obj.matrix_world = mw
        bpy.data.objects.remove(p, do_unlink=True)

    optimize_textures()
    lm = normalize_mesh(mesh_obj)
    arm_obj = create_armature(lm)
    bind_and_clean_weights(mesh_obj, arm_obj, lm)
    create_animations(arm_obj)

    if preview_dir:
        render_pose_verification(arm_obj, preview_dir)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_all_influences=False,
        export_def_bones=False,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_nla_strips=True,
        export_optimize_animation_size=True,
        export_image_format='AUTO',
        export_jpeg_quality=85,
    )
    print(f"Exported rigged GLB -> {out_glb} ({os.path.getsize(out_glb)//1024} KB)")


if __name__ == "__main__":
    main()
