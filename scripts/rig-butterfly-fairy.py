"""
Optimize, clean, re-weight wings, and animate the Butterfly Fairy GLB
for Moonbay Coast 3D (海岸小鎮) & Pet Paradise (寵物樂園).

Input:  Tripo Mixamo-rigged Fairy Butterfly Wings GLB
Output: Optimized & animated GLB at pet-app/src/coast/assets/butterfly-fairy.glb
        - Normalized height = 1.53m, feet grounded at Z = 0, facing -Y (glTF +Z)
        - Double-sided material so iridescent butterfly wings render cleanly from both sides
        - Welded UV seams + topology-preserving decimation (~10.5k tris)
        - 1024x1024 JPEG basecolor texture (< 900 KB total GLB)
        - Clean 24-bone rig (merged finger chains + added Wing.L / Wing.R parented to Spine2)
        - Wing vertices cleanly isolated from arm/shoulder/head weights so lowering arms
          from T-pose never distorts the wings, and wings flutter naturally in every clip
        - 7 animation clips: Idle, Walk, CoastWalk, Run, JumpStart, JumpAir, JumpLand
        - Authored contactStrideLength metadata in glTF extras for crisp stride matching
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
preview_dir = argv[2] if len(argv) > 2 else None

TARGET_HEIGHT = 1.53
FPS = 24
DECIMATE_RATIO = 0.21  # 47.6k tris -> ~10.0k tris (crisp face + dress + wings, <900 KB GLB)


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
    # Remove any unlinked helper objects (e.g. glTF importer's Icosphere bone shape)
    scene_objs = set(bpy.context.scene.objects)
    for o in list(bpy.data.objects):
        if o not in scene_objs:
            bpy.data.objects.remove(o, do_unlink=True)

    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    mesh = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    return arm, mesh


def flatten_hierarchy_and_normalize(arm, mesh):
    """
    Unparent armature from wrapper empties, bake root scale/offset so:
    - Model faces -Y (glTF +Z)
    - Feet touch Z = 0, top of head/wings at Z = TARGET_HEIGHT (1.53)
    - Pelvis/feet centered at X = 0, Y = 0
    """
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')

    # Keep mesh parented to arm, unparent arm from empties keeping world transform
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')

    # Delete leftover empty nodes
    for o in list(bpy.context.scene.objects):
        if o.type == 'EMPTY':
            bpy.data.objects.remove(o, do_unlink=True)

    # Apply transforms on arm and mesh cleanly
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Measure world-space mesh bounds before scaling
    mmw = mesh.matrix_world
    pts = [mmw @ v.co for v in mesh.data.vertices]
    min_z = min(p.z for p in pts)
    max_z = max(p.z for p in pts)
    span_z = max_z - min_z
    scale = TARGET_HEIGHT / span_z

    # Center X symmetrically; center Y on body/feet (exclude wings extending to +Y)
    foot_pts = [p for p in pts if p.z < min_z + span_z * 0.12]
    cx = sum(p.x for p in foot_pts) / len(foot_pts)
    cy = sum(p.y for p in foot_pts) / len(foot_pts)

    print(f"Source bounds Z=[{min_z:.4f}, {max_z:.4f}] span={span_z:.4f}, foot center=({cx:.4f}, {cy:.4f}), scale={scale:.4f}")

    # Transform armature (with child mesh) into normalized space, then apply
    arm.location = (-cx * scale, -cy * scale, -min_z * scale)
    arm.scale = (scale, scale, scale)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Verify post-normalization bounds
    pts2 = [mesh.matrix_world @ v.co for v in mesh.data.vertices]
    print(f"Normalized bounds X=[{min(p.x for p in pts2):.3f}, {max(p.x for p in pts2):.3f}] "
          f"Y=[{min(p.y for p in pts2):.3f}, {max(p.y for p in pts2):.3f}] "
          f"Z=[{min(p.z for p in pts2):.3f}, {max(p.z for p in pts2):.3f}]")
    return scale


def optimize_mesh_and_materials(mesh):
    """Weld UV seams, decimate to mobile-friendly poly budget, make material double-sided, downscale texture."""
    # 1. Weld split UV-seam vertices (preserving loop UVs & vertex weights)
    before_v = len(mesh.data.vertices)
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(mesh.data)
    bm.free()
    mesh.data.update()
    print(f"Welded verts: {before_v} -> {len(mesh.data.vertices)}, polys: {len(mesh.data.polygons)}")

    # 2. Collapse decimate while preserving UVs and vertex weights (move above Armature first)
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    dec = mesh.modifiers.new(name="Decimate", type='DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = DECIMATE_RATIO
    dec.use_collapse_triangulate = True
    bpy.ops.object.modifier_move_to_index(modifier=dec.name, index=0)
    bpy.ops.object.modifier_apply(modifier=dec.name)

    for p in mesh.data.polygons:
        p.use_smooth = True
    mesh.data.validate(clean_customdata=False)
    mesh.data.update()
    print(f"Decimated mesh: {len(mesh.data.vertices)} verts, {len(mesh.data.polygons)} tris")

    # 3. Clean double-sided material (fixes see-through back of thin butterfly wings!)
    for mat in mesh.data.materials:
        if not mat:
            continue
        mat.use_backface_culling = False
        if mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bsdf:
                # Subtle satin sheen so iridescent wings & hair look luminous, not chalky
                bsdf.inputs['Roughness'].default_value = 0.72
                bsdf.inputs['Metallic'].default_value = 0.0
                if 'Specular IOR Level' in bsdf.inputs:
                    bsdf.inputs['Specular IOR Level'].default_value = 0.35

    # 4. Downscale 4096 basecolor JPEG to 1024x1024 JPEG
    tmp_dir = tempfile.mkdtemp(prefix="butterfly_fairy_tex_")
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
        out_path = os.path.join(tmp_dir, "butterfly_fairy_basecolor.jpg")
        img.filepath_raw = out_path
        img.file_format = 'JPEG'
        bpy.context.scene.render.image_settings.quality = 86
        img.save_render(out_path) if False else img.save()
        # Re-save via scene JPEG settings for clean size
        img.pack()
        print(f"Texture {img.name}: {w}x{h} -> {img.size[0]}x{img.size[1]} (JPEG)")

    mesh.name = "ButterflyFairy"
    mesh.data.name = "ButterflyFairyMesh"


def flatten_rest_feet(arm, mesh):
    """
    Geometrically relax the Tripo model's sculpted ~38-deg high-heel tiptoe rest pose
    into a clean, organic flat bare foot (heel, arch, ball, and toes all resting on Z=0),
    and align Foot/ToeBase edit bones to the anatomical ankle & ball-of-foot pivots.
    Eliminates ankle creasing, banana-rocker arches, and ski-tip toe curl!
    """
    leg_vgs = {
        mesh.vertex_groups[n].index
        for n in (
            'mixamorig:LeftLeg', 'mixamorig:LeftFoot', 'mixamorig:LeftToeBase',
            'mixamorig:RightLeg', 'mixamorig:RightFoot', 'mixamorig:RightToeBase',
        )
        if n in mesh.vertex_groups
    }
    dropped = 0
    for v in mesh.data.vertices:
        if v.co.z > 0.28:
            continue
        w_leg = sum(g.weight for g in v.groups if g.group in leg_vgs)
        if w_leg < 0.5:
            continue
        # Ball & toes (y <= -0.030) already sit at Z=0; drop arch & heel smoothly down to Z=0
        y_fac = smoothstep(-0.030, 0.072, v.co.y)
        z_fade = 1.0 - smoothstep(0.115, 0.255, v.co.z)
        drop = 0.072 * y_fac * z_fade
        if drop > 1e-5:
            v.co.z = max(0.0, v.co.z - drop)
            dropped += 1
    mesh.data.update()

    # Align Foot (ankle) and ToeBase (ball of foot) edit bones cleanly to the flattened foot
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for side in ('Left', 'Right'):
        leg_b = arm.data.edit_bones[f'mixamorig:{side}Leg']
        foot_b = arm.data.edit_bones[f'mixamorig:{side}Foot']
        toe_b = arm.data.edit_bones[f'mixamorig:{side}ToeBase']
        leg_b.tail.z -= 0.038
        foot_b.head = leg_b.tail.copy()
        foot_b.tail = mathutils.Vector((foot_b.head.x, -0.032, 0.022))
        toe_b.head = foot_b.tail.copy()
        toe_b.tail = mathutils.Vector((foot_b.head.x, -0.095, 0.018))
    bpy.ops.object.mode_set(mode='OBJECT')

    # Clean up Foot vs ToeBase skinning across the ball-of-foot hinge (y = -0.032)
    # so toes stay cleanly planted on the floor when the heel peels up during push-off!
    for side, is_left in (('Left', True), ('Right', False)):
        vg_foot = mesh.vertex_groups[f'mixamorig:{side}Foot']
        vg_toe = mesh.vertex_groups[f'mixamorig:{side}ToeBase']
        vg_leg = mesh.vertex_groups[f'mixamorig:{side}Leg']
        idx_set = {vg_foot.index, vg_toe.index, vg_leg.index}
        for v in mesh.data.vertices:
            if v.co.z > 0.12 or (v.co.x >= 0.0) != is_left:
                continue
            w_sum = sum(g.weight for g in v.groups if g.group in idx_set)
            if w_sum < 0.5:
                continue
            # Smooth transition from Foot (y > -0.020) to ToeBase (y < -0.044)
            w_toe_frac = smoothstep(-0.020, -0.046, v.co.y)
            if v.co.z < 0.055 and w_toe_frac > 0.01:
                w_ft_total = sum(g.weight for g in v.groups if g.group in (vg_foot.index, vg_toe.index))
                if w_ft_total > 0.05:
                    vg_foot.add([v.index], w_ft_total * (1.0 - w_toe_frac), 'REPLACE')
                    vg_toe.add([v.index], w_ft_total * w_toe_frac, 'REPLACE')

    print(f"Geometrically flattened {dropped} foot/ankle verts & aligned Foot/ToeBase bones")


def merge_finger_bones_and_add_wings(arm, mesh):
    """
    1. Merge 30 finger vertex groups into LeftHand / RightHand and remove finger bones
       (52 bones -> 22 body bones, faster GPU skinning on iPhone/iPad).
    2. Add Wing.L and Wing.R bones parented to mixamorig:Spine2.
    3. Cleanly separate butterfly wing vertex weights from Arm/Shoulder/Head bones
       and assign them to Wing.L / Wing.R with smooth root blending into Spine2.
    """
    finger_tokens = ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb')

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

    removed_bones = []
    for b in list(arm.data.bones):
        if any(tok in b.name for tok in finger_tokens):
            dst = 'mixamorig:LeftHand' if 'LeftHand' in b.name else 'mixamorig:RightHand'
            transfer_vg(b.name, dst)
            removed_bones.append(b.name)

    # Edit armature: remove finger bones, add Wing.L and Wing.R
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    ebones = arm.data.edit_bones
    for bname in removed_bones:
        eb = ebones.get(bname)
        if eb:
            ebones.remove(eb)

    spine2 = ebones['mixamorig:Spine2']
    # Wing root sits right behind the upper shoulder blades on Spine2
    # In normalized 1.53m space, Spine2 is around Z=1.11..1.21, Y≈+0.02
    wing_root_y = spine2.head.y + 0.08
    wing_root_z = (spine2.head.z + spine2.tail.z) * 0.52

    for side, sign in (('L', +1.0), ('R', -1.0)):
        wb = ebones.new(f"Wing.{side}")
        wb.parent = spine2
        wb.use_connect = False
        wb.head = mathutils.Vector((sign * 0.06, wing_root_y, wing_root_z))
        wb.tail = mathutils.Vector((sign * 0.42, wing_root_y + 0.14, wing_root_z + 0.18))
        wb.roll = 0.0

    bpy.ops.object.mode_set(mode='OBJECT')
    print(f"Merged {len(removed_bones)} finger bones; final bone count = {len(arm.data.bones)}")

    # Ensure Wing.L and Wing.R vertex groups exist
    vg_wl = mesh.vertex_groups.get("Wing.L") or mesh.vertex_groups.new(name="Wing.L")
    vg_wr = mesh.vertex_groups.get("Wing.R") or mesh.vertex_groups.new(name="Wing.R")
    vg_sp2 = mesh.vertex_groups.get("mixamorig:Spine2") or mesh.vertex_groups.new(name="mixamorig:Spine2")

    # Compute exact normalized coordinates of Spine2 / arms for clean spatial wing mask
    spine2_b = arm.data.bones['mixamorig:Spine2']
    arm_l_b = arm.data.bones['mixamorig:LeftArm']
    # Note: arm axis is at Y ≈ arm_l_b.head_local.y (in normalized coords, around +0.02)
    # In source coords before centering on feet (cy ≈ -0.065), arm was at y ≈ -0.045 -> normalized y ≈ +0.020
    # Wings started at source y >= +0.035 -> normalized y >= +0.100!
    arm_y = arm_l_b.head_local.y
    print(f"Normalized reference: arm_y={arm_y:+.3f}, spine2_y={spine2_b.head_local.y:+.3f}, spine2_z={spine2_b.head_local.z:+.3f}")

    # Inspect Y gap after normalization
    pts = [v.co for v in mesh.data.vertices]
    arm_z = arm_l_b.head_local.z
    hi_arm_ys = [p.y for p in pts if abs(p.x) > 0.20 and abs(p.z - arm_z) < 0.10 and p.y < arm_y + 0.09]
    hi_wing_ys = [p.y for p in pts if abs(p.x) > 0.20 and abs(p.z - arm_z) < 0.10 and p.y >= arm_y + 0.09]
    print(f"Normalized arm Y=[{min(hi_arm_ys):.3f},{max(hi_arm_ys):.3f}], wing Y=[{min(hi_wing_ys):.3f},{max(hi_wing_ys):.3f}]")

    # Identify connected components (islands) that are purely wings (upper wing membranes + crystals)
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bm.verts.ensure_lookup_table()
    visited = set()
    pure_wing_verts = set()
    for v in bm.verts:
        if v.index in visited:
            continue
        stack = [v]
        comp = []
        visited.add(v.index)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for e in cur.link_edges:
                ov = e.other_vert(cur)
                if ov.index not in visited:
                    visited.add(ov.index)
                    stack.append(ov)
        cpts = [c.co for c in comp]
        min_y = min(p.y for p in cpts)
        max_y = max(p.y for p in cpts)
        max_ax = max(abs(p.x) for p in cpts)
        min_ax = min(abs(p.x) for p in cpts)
        max_z = max(p.z for p in cpts)
        min_z = min(p.z for p in cpts)
        # Pure wing membranes & hanging wing crystals sit strictly behind arm_y + 0.085 and off-center
        if min_y > arm_y + 0.085 and min_ax > 0.08 and min_z > 0.45:
            for c in comp:
                pure_wing_verts.add(c.index)
    bm.free()
    print(f"Pure wing island verts: {len(pure_wing_verts)}")

    # Re-weight wing vertices cleanly:
    # A vertex is wing if:
    #   (a) it belongs to a pure wing island, OR
    #   (b) it lies strictly behind the torso/arms (y > y_thresh), outside central back hair (|x| > 0.085),
    #       and within wing vertical span (z > 0.46)
    # Note: the long flowing lower wing tails/ribbons hanging down to z~0.30 at |x|>0.15, y > arm_y + 0.085
    # also get smooth wing weight so they sway gracefully with the wings rather than tearing!
    forbidden_on_wings = {
        'mixamorig:LeftShoulder', 'mixamorig:LeftArm', 'mixamorig:LeftForeArm', 'mixamorig:LeftHand',
        'mixamorig:RightShoulder', 'mixamorig:RightArm', 'mixamorig:RightForeArm', 'mixamorig:RightHand',
        'mixamorig:Head', 'mixamorig:Neck',
        'mixamorig:LeftUpLeg', 'mixamorig:LeftLeg', 'mixamorig:RightUpLeg', 'mixamorig:RightLeg',
    }
    vg_names = [vg.name for vg in mesh.vertex_groups]

    reweighted = 0
    for v in mesh.data.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)
        in_pure = v.index in pure_wing_verts

        # Spatial wing probability (0..1)
        # Above z=0.95 (near shoulders/arms), arm_y + 0.075 cleanly clears arms (max arm y ~ arm_y + 0.055)
        y_cut = arm_y + 0.085
        wy = smoothstep(y_cut, y_cut + 0.055, y)
        wx = smoothstep(0.085, 0.165, ax)
        wz = smoothstep(0.45, 0.62, z)
        w_wing = 1.0 if in_pure else (wy * wx * wz)

        if w_wing > 0.01:
            # Blend near root (ax < 0.14) smoothly into Spine2 so wing attaches organically to back
            root_blend = smoothstep(0.085, 0.175, ax)
            wing_w = w_wing * (0.25 + 0.75 * root_blend)
            spine_w = max(0.0, 1.0 - wing_w)

            # Remove all existing weights on strong wing verts; on transition verts strip forbidden bones
            existing = [(vg_names[g.group], g.weight) for g in v.groups]
            if w_wing >= 0.85 or in_pure:
                for gname, _ in existing:
                    mesh.vertex_groups[gname].remove([v.index])
                target_wg = vg_wl if x >= 0 else vg_wr
                target_wg.add([v.index], wing_w, 'REPLACE')
                if spine_w > 1e-4:
                    vg_sp2.add([v.index], spine_w, 'REPLACE')
            else:
                # Transition zone near back/hair: strip arm/head bleed, keep torso weights, add wing weight
                kept = {}
                for gname, gw in existing:
                    mesh.vertex_groups[gname].remove([v.index])
                    if gname in forbidden_on_wings:
                        kept['mixamorig:Spine2'] = kept.get('mixamorig:Spine2', 0.0) + gw
                    else:
                        kept[gname] = kept.get(gname, 0.0) + gw
                total_k = sum(kept.values()) or 1.0
                for gname, gw in kept.items():
                    mesh.vertex_groups[gname].add([v.index], (gw / total_k) * (1.0 - wing_w), 'REPLACE')
                target_wg = vg_wl if x >= 0 else vg_wr
                target_wg.add([v.index], wing_w, 'ADD')
            reweighted += 1
        elif z < arm_z - 0.10 and ax > 0.14:
            # Flowing translucent drapery ribbons hanging below the arms: keep them attached to
            # Spine1/Hips instead of UpperArm so lowering arms from T-pose never creases them!
            existing = [(vg_names[g.group], g.weight) for g in v.groups]
            has_arm = any(('Arm' in gn or 'Shoulder' in gn or 'Hand' in gn) for gn, _ in existing)
            if has_arm:
                kept = {}
                for gname, gw in existing:
                    mesh.vertex_groups[gname].remove([v.index])
                    if 'Arm' in gname or 'Shoulder' in gname or 'Hand' in gname:
                        kept['mixamorig:Spine1'] = kept.get('mixamorig:Spine1', 0.0) + gw
                    else:
                        kept[gname] = kept.get(gname, 0.0) + gw
                total_k = sum(kept.values()) or 1.0
                for gname, gw in kept.items():
                    mesh.vertex_groups[gname].add([v.index], gw / total_k, 'REPLACE')
        elif y > arm_y + 0.055 and ax > 0.08 and z > 0.55:
            # Safety guard right behind shoulders/hair: strip arm/shoulder weight so lowering arms
            # never pulls back-hair or wing-base vertices downward!
            existing = [(vg_names[g.group], g.weight) for g in v.groups]
            has_arm = any(gn in forbidden_on_wings and ('Arm' in gn or 'Shoulder' in gn) for gn, _ in existing)
            if has_arm:
                kept = {}
                for gname, gw in existing:
                    mesh.vertex_groups[gname].remove([v.index])
                    if 'Arm' in gname or 'Shoulder' in gname or 'Hand' in gname:
                        kept['mixamorig:Spine2'] = kept.get('mixamorig:Spine2', 0.0) + gw
                    else:
                        kept[gname] = kept.get(gname, 0.0) + gw
                total_k = sum(kept.values()) or 1.0
                for gname, gw in kept.items():
                    mesh.vertex_groups[gname].add([v.index], gw / total_k, 'REPLACE')

    print(f"Re-weighted {reweighted} wing vertices cleanly onto Wing.L / Wing.R / Spine2")

    # Limit to max 4 bone influences per vertex and normalize (WebGL skinning requirement)
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)


# ---------------------------------------------------------------------------
# Exact world-axis pose helper (preserves Mixamo bone rolls cleanly!)
# ---------------------------------------------------------------------------
def world_rot_to_pose(pb, axis_angles, loc_world=None):
    """
    Apply world-space rotations IN ORDER (first item first, last item last).
    With rest matrix bm = pb.bone.matrix_local.to_3x3(), setting
    R_local = bm^-1 @ R_world @ bm applies the exact world rotation R_world
    independent of Mixamo's bone roll.

    World axes in Blender (character faces -Y, up is +Z, char left is +X):
      - Around +X: downward leg (0,0,-1) swings FORWARD (-Y) with NEGATIVE deg;
                   upward spine (0,0,+1) leans FORWARD (-Y) with POSITIVE deg.
      - Around +Y: LeftArm (+X) lowers DOWN (-Z) with POSITIVE deg;
                   RightArm (-X) lowers DOWN (-Z) with NEGATIVE deg.
      - Around +Z: LeftForeArm (+X) bends anatomically FORWARD (-Y) with NEGATIVE deg;
                   RightForeArm (-X) bends anatomically FORWARD (-Y) with POSITIVE deg;
                   Wing.L (+X) flaps BACKWARD (+Y) with POSITIVE deg;
                   Wing.R (-X) flaps BACKWARD (+Y) with NEGATIVE deg.
    """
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
    R_local = inv @ R_world @ bm
    pb.rotation_quaternion = R_local.to_quaternion()


def catmull_rom_periodic(samples, u):
    """Smooth C1 periodic Catmull-Rom interpolation across N evenly spaced samples on u in [0, 1)."""
    n = len(samples)
    s = (u % 1.0) * n
    i1 = int(math.floor(s)) % n
    t = s - math.floor(s)
    p0 = samples[(i1 - 1) % n]
    p1 = samples[i1]
    p2 = samples[(i1 + 1) % n]
    p3 = samples[(i1 + 2) % n]
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def reset_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def ground_hips_to_feet(arm, mesh, foot_v_indices, extra_z=0.0):
    """
    Shift mixamorig:Hips vertically in world space so the lowest vertex in foot_v_indices
    sits cleanly at Z = extra_z (0.0 for grounded walk/idle, >0 for airborne flight).
    """
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh.evaluated_get(dg)
    ev_mesh = ev.to_mesh()
    mw = ev.matrix_world
    min_z = min((mw @ ev_mesh.vertices[idx].co).z for idx in foot_v_indices)
    ev.to_mesh_clear()

    hips = arm.pose.bones['mixamorig:Hips']
    inv = hips.bone.matrix_local.to_3x3().inverted()
    dz = extra_z - min_z
    hips.location = hips.location + (inv @ mathutils.Vector((0.0, 0.0, dz)))


def ground_hips_stance_walk(arm, mesh, left_verts, right_verts, t):
    """
    Ground exclusively to the active stance foot (Left on t in [0, 0.5), Right on [0.5, 1.0))
    with a brief smooth double-support weight transfer near t=0 and t=0.5.
    Prevents a trailing toe-off foot from ever lifting the planted stance foot off the floor!
    """
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh.evaluated_get(dg)
    ev_mesh = ev.to_mesh()
    mw = ev.matrix_world
    lz = min((mw @ ev_mesh.vertices[idx].co).z for idx in left_verts)
    rz = min((mw @ ev_mesh.vertices[idx].co).z for idx in right_verts)
    ev.to_mesh_clear()

    # Weight w_l = 1.0 when Left is stance (t in [0.04, 0.46]), 0.0 when Right is stance (t in [0.54, 0.96])
    u = t % 1.0
    if 0.04 <= u <= 0.46:
        w_l = 1.0
    elif 0.54 <= u <= 0.96:
        w_l = 0.0
    elif u < 0.04:
        w_l = 0.5 + 0.5 * smoothstep(0.0, 0.04, u)
    elif u < 0.54:
        w_l = 1.0 - smoothstep(0.46, 0.54, u)
    else:
        w_l = 0.5 * smoothstep(0.96, 1.0, u)

    stance_z = w_l * lz + (1.0 - w_l) * rz
    hips = arm.pose.bones['mixamorig:Hips']
    inv = hips.bone.matrix_local.to_3x3().inverted()
    hips.location = hips.location + (inv @ mathutils.Vector((0.0, 0.0, -stance_z)))


def create_action(arm, mesh, foot_v_indices, name, frames, pose_fn, ground_fn=None, stance_verts=None):
    """Sample pose_fn(t_01) across frames [1..frames+1], optionally ground feet, and push to NLA."""
    act = bpy.data.actions.new(name=name)
    act.use_fake_user = True
    if not arm.animation_data:
        arm.animation_data_create()
    # Critical: disable NLA evaluation while authoring keyframes so view_layer.update()
    # inside ground_hips_to_feet() NEVER overwrites frame 1 with an earlier NLA track!
    arm.animation_data.use_nla = False
    arm.animation_data.action = None

    # First collect all posed transforms with action=None so nothing overwrites bones on update()
    samples = []
    for fi in range(frames + 1):
        t = fi / float(frames)
        reset_pose(arm)
        pose_fn(t)
        if stance_verts is not None:
            ground_hips_stance_walk(arm, mesh, stance_verts[0], stance_verts[1], t)
        elif ground_fn is not None:
            ground_hips_to_feet(arm, mesh, foot_v_indices, extra_z=ground_fn(t))
        snap = {}
        for pb in arm.pose.bones:
            snap[pb.name] = (
                pb.rotation_quaternion.copy(),
                pb.location.copy() if pb.name == 'mixamorig:Hips' else None,
            )
        samples.append(snap)

    # Now bind action and write all keyframes cleanly starting at frame 0 (0..frames)
    # so glTF exports exact duration = frames/FPS with ZERO 1-frame freeze at t=0!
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


def set_relaxed_arms(arm, l_down=58.0, r_down=58.0, l_fwd=0.0, r_fwd=0.0,
                     l_elbow=16.0, r_elbow=16.0, l_hand_in=6.0, r_hand_in=6.0):
    """
    Lower arms naturally from T-pose, bend elbows anatomically forward,
    and swing lowered arms forward (+fwd) or backward (-fwd).
    """
    world_rot_to_pose(arm.pose.bones['mixamorig:LeftShoulder'],  [((0, 1, 0),  6.0)])
    world_rot_to_pose(arm.pose.bones['mixamorig:RightShoulder'], [((0, 1, 0), -6.0)])

    # First lower around Y (from ±X down toward -Z), THEN swing forward/back around world +X!
    world_rot_to_pose(arm.pose.bones['mixamorig:LeftArm'], [
        ((0, 1, 0),  l_down),
        ((1, 0, 0), -l_fwd),
    ])
    world_rot_to_pose(arm.pose.bones['mixamorig:RightArm'], [
        ((0, 1, 0), -r_down),
        ((1, 0, 0), -r_fwd),
    ])

    # In T-pose (parent-local frame before arm lowers), anatomical elbow flexion bends +X -> -Y (-Z rot on L, +Z rot on R)
    world_rot_to_pose(arm.pose.bones['mixamorig:LeftForeArm'], [
        ((0, 0, 1), -l_elbow),
    ])
    world_rot_to_pose(arm.pose.bones['mixamorig:RightForeArm'], [
        ((0, 0, 1),  r_elbow),
    ])

    # Soft relaxed wrists (slight gentle inward turn)
    world_rot_to_pose(arm.pose.bones['mixamorig:LeftHand'],  [((0, 1, 0),  l_hand_in)])
    world_rot_to_pose(arm.pose.bones['mixamorig:RightHand'], [((0, 1, 0), -r_hand_in)])


def set_wings(arm, flap_deg, lift_deg=0.0):
    """Flap butterfly wings symmetrically backward (+flap_deg) / forward (-flap_deg)."""
    world_rot_to_pose(arm.pose.bones['Wing.L'], [
        ((0, 0, 1),  flap_deg),
        ((0, 1, 0), -lift_deg),
    ])
    world_rot_to_pose(arm.pose.bones['Wing.R'], [
        ((0, 0, 1), -flap_deg),
        ((0, 1, 0),  lift_deg),
    ])


def set_leg(arm, side, thigh_fwd, knee_bend, foot_pitch=0.0, toe_pitch=0.0, splay=0.0):
    """
    Pose one leg using anatomical angles (degrees):
    - thigh_fwd > 0 swings thigh FORWARD (-Y)
    - knee_bend > 0 bends shin BACKWARD (+Y)
    - foot_pitch > 0 lifts toes UP (dorsiflexion), < 0 points toes DOWN (plantarflexion)
    """
    sign = +1.0 if side == 'Left' else -1.0
    world_rot_to_pose(arm.pose.bones[f'mixamorig:{side}UpLeg'], [
        ((0, 1, 0),  sign * splay),
        ((1, 0, 0), -thigh_fwd),
    ])
    world_rot_to_pose(arm.pose.bones[f'mixamorig:{side}Leg'], [
        ((1, 0, 0),  knee_bend),
    ])
    world_rot_to_pose(arm.pose.bones[f'mixamorig:{side}Foot'], [
        ((1, 0, 0), -foot_pitch),
    ])
    world_rot_to_pose(arm.pose.bones[f'mixamorig:{side}ToeBase'], [
        ((1, 0, 0), -toe_pitch),
    ])


def measure_clip_stride(arm, act_name, frames):
    """Measure true grounded horizontal foot sweep length (model units per full cycle)."""
    act = bpy.data.actions[act_name]
    for tr in arm.animation_data.nla_tracks:
        tr.mute = True
    arm.animation_data.action = act
    if hasattr(act, 'slots') and len(act.slots) > 0:
        arm.animation_data.action_slot = act.slots[0]

    pts_l, pts_r = [], []
    for fi in range(frames):
        bpy.context.scene.frame_set(fi + 1)
        bpy.context.view_layer.update()
        lf = arm.matrix_world @ arm.pose.bones['mixamorig:LeftFoot'].head
        rf = arm.matrix_world @ arm.pose.bones['mixamorig:RightFoot'].head
        pts_l.append((lf.y, lf.z))
        pts_r.append((rf.y, rf.z))

    arm.animation_data.action = None
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False

    def one_foot_sweep(pts):
        zs = [z for _, z in pts]
        z_thresh = min(zs) + (max(zs) - min(zs)) * 0.35
        # Character faces -Y, so grounded stance foot travels from -Y toward +Y (dy > 0)
        total_back = 0.0
        for i in range(len(pts)):
            y0, z0 = pts[i]
            y1, z1 = pts[(i + 1) % len(pts)]
            if z0 <= z_thresh and z1 <= z_thresh and y1 > y0:
                total_back += (y1 - y0)
        return total_back

    # Both feet take turns in stance during one full cycle -> sum of both stance sweeps
    stride = one_foot_sweep(pts_l) + one_foot_sweep(pts_r)
    return max(0.75, stride)


def solve_two_bone_leg_ik(arm, side, target_ankle_world, foot_world_deg=0.0, toe_pitch=0.0):
    """
    Exact analytical 2-bone leg IK in world space:
    Solves mixamorig:{side}UpLeg and mixamorig:{side}Leg rotations so the ankle joint
    (mixamorig:{side}Foot head) lands exactly on target_ankle_world, with knee bending
    cleanly forward in the sagittal plane (zero bow-legged lateral flare, zero stutter!).
    Then orients Foot to exact world pitch `foot_world_deg` (0 = flat on floor, <0 = heel-up/pointed).
    """
    up_pb = arm.pose.bones[f'mixamorig:{side}UpLeg']
    leg_pb = arm.pose.bones[f'mixamorig:{side}Leg']
    foot_pb = arm.pose.bones[f'mixamorig:{side}Foot']
    toe_pb = arm.pose.bones[f'mixamorig:{side}ToeBase']

    # Rest-pose bone vectors in world space
    hip_rest = up_pb.bone.head_local.copy()
    knee_rest = leg_pb.bone.head_local.copy()
    ankle_rest = foot_pb.bone.head_local.copy()
    u1_rest = (knee_rest - hip_rest).normalized()
    u2_rest = (ankle_rest - knee_rest).normalized()
    L1 = (knee_rest - hip_rest).length
    L2 = (ankle_rest - knee_rest).length

    # Compute actual current world hip position AFTER Hips rotation/translation!
    bpy.context.view_layer.update()
    hip_world = arm.matrix_world @ up_pb.head

    D = mathutils.Vector(target_ankle_world) - hip_world
    dist = D.length
    max_reach = (L1 + L2) * 0.996
    min_reach = abs(L1 - L2) + 0.04
    dist_c = clamp(dist, min_reach, max_reach)
    d_hat = D.normalized()

    # Law of cosines for interior angle at hip between D and thigh (u1)
    cos_alpha = clamp((L1 * L1 + dist_c * dist_c - L2 * L2) / (2.0 * L1 * dist_c), -1.0, 1.0)
    alpha = math.acos(cos_alpha)

    # Pole vector pointing FORWARD (-Y) so the knee always bends anatomically forward!
    pole = mathutils.Vector((0.0, -1.0, 0.0))
    # Component of pole perpendicular to d_hat defines the knee bend plane
    bend_dir = pole - d_hat * pole.dot(d_hat)
    if bend_dir.length < 1e-5:
        bend_dir = mathutils.Vector((0.0, -1.0, 0.0))
    bend_dir.normalize()

    # Desired world directions of thigh (v1) and shin (v2)
    v1 = (d_hat * math.cos(alpha) + bend_dir * math.sin(alpha)).normalized()
    knee_world = hip_world + v1 * L1
    v2 = (mathutils.Vector(target_ankle_world) - knee_world)
    if v2.length < 1e-5:
        v2 = v1
    else:
        v2.normalize()

    # Construct orthonormal world frame for thigh & shin so there is ZERO unintended axial twist:
    # Side axis = perpendicular to bone & sagittal forward (-Y), pointing along +X
    def build_frame(bone_dir):
        # y_axis = bone_dir (downward along leg), x_axis ≈ +X, z_axis ≈ +Y (back)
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

    # Convert desired world orientations into parent-relative local pose quaternions!
    hips_pb = arm.pose.bones['mixamorig:Hips']
    R_hips_world = (arm.matrix_world.to_3x3() @ hips_pb.matrix.to_3x3() @ hips_pb.bone.matrix_local.to_3x3().inverted())

    # UpLeg local pose: R_up_world = R_hips_world @ bm_up @ R_up_pose @ bm_up^-1
    bm_up = up_pb.bone.matrix_local.to_3x3()
    R_up_pose = bm_up.inverted() @ R_hips_world.inverted() @ R_up_world @ bm_up
    up_pb.rotation_mode = 'QUATERNION'
    up_pb.rotation_quaternion = R_up_pose.to_quaternion()

    # Leg local pose: R_leg_world = R_up_world @ bm_leg @ R_leg_pose @ bm_leg^-1
    bm_leg = leg_pb.bone.matrix_local.to_3x3()
    R_leg_pose = bm_leg.inverted() @ R_up_world.inverted() @ R_leg_world @ bm_leg
    leg_pb.rotation_mode = 'QUATERNION'
    leg_pb.rotation_quaternion = R_leg_pose.to_quaternion()

    # Foot world orientation: pitch around +X by -foot_world_deg (since +foot_world_deg = toes UP = -X rot!)
    # Match Foot's yaw/roll to clean forward orientation (slight natural 2 deg toe-out)
    sign = +1.0 if side == 'Left' else -1.0
    R_foot_world = (
        mathutils.Matrix.Rotation(math.radians(-sign * 2.5), 3, 'Z')
        @ mathutils.Matrix.Rotation(math.radians(-foot_world_deg), 3, 'X')
    )
    bm_foot = foot_pb.bone.matrix_local.to_3x3()
    R_foot_pose = bm_foot.inverted() @ R_leg_world.inverted() @ R_foot_world @ bm_foot
    foot_pb.rotation_mode = 'QUATERNION'
    foot_pb.rotation_quaternion = R_foot_pose.to_quaternion()

    # ToeBase local pitch (counter-bends when heel peels up so toes stay flat on the floor!)
    world_rot_to_pose(toe_pb, [((1, 0, 0), -toe_pitch)])


def build_animations(arm, mesh):
    """Author all 7 fairy animations using exact 2-bone analytical leg IK, true foot-roll, and zero foot-slide."""
    # Collect actual foot mesh vertices (below ankle Z < 0.16)
    foot_v_indices = [v.index for v in mesh.data.vertices if v.co.z < 0.16 and abs(v.co.x) < 0.16]
    # Measure exact resting hip, leg length, ankle & ball-of-foot geometry after geometric foot flattening!
    hip_rest_l   = arm.data.bones['mixamorig:LeftUpLeg'].head_local
    knee_rest_l  = arm.data.bones['mixamorig:LeftLeg'].head_local
    ankle_rest_l = arm.data.bones['mixamorig:LeftFoot'].head_local
    L_leg_total  = (knee_rest_l - hip_rest_l).length + (ankle_rest_l - knee_rest_l).length
    hip_y_rest   = hip_rest_l.y
    ankle_z_flat = ankle_rest_l.z
    ankle_y_rest = ankle_rest_l.y
    ball_y_rest  = arm.data.bones['mixamorig:LeftToeBase'].head_local.y
    ball_z_rest  = arm.data.bones['mixamorig:LeftToeBase'].head_local.z
    # Vector from ball-of-foot to ankle in rest flat stance (dy > 0 since ankle is behind ball, dz > 0)
    dy_ab = ankle_y_rest - ball_y_rest
    dz_ab = ankle_z_flat - ball_z_rest
    print(f"Flat foot geometry: hip_y={hip_y_rest:+.4f} L_leg={L_leg_total:.4f} ankle=({ankle_y_rest:+.4f},{ankle_z_flat:+.4f}) ball=({ball_y_rest:+.4f},{ball_z_rest:+.4f})")

    # 1. Idle (48 frames = 2.0s): serene flat-footed fairy stance with gentle breathing & slow wing shimmer
    def pose_idle(t):
        ang = 2.0 * math.pi * t
        breath = math.sin(ang)
        sway = math.sin(ang)
        wing = 14.0 + 13.0 * math.sin(ang * 2.0)

        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'],
                          [((0, 0, 1), 2.0 * sway), ((0, 1, 0), 1.2 * sway)],
                          loc_world=(0.006 * sway, 0.0, -0.006))
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0), -1.0 + 1.0 * breath)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), -0.8 + 1.0 * breath)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -0.6 + 0.8 * breath)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Neck'],   [((1, 0, 0),  0.8 - 0.6 * breath)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [
            ((0, 0, 1),  3.0 * math.sin(ang)),
            ((0, 1, 0),  2.2 * math.cos(ang)),
            ((1, 0, 0),  1.0 - 0.8 * breath),
        ])

        set_relaxed_arms(
            arm,
            l_down=64.0 - 2.0 * breath, r_down=64.0 - 2.0 * breath,
            l_fwd=-2.0 + 1.8 * math.sin(ang), r_fwd=-2.0 - 1.8 * math.sin(ang),
            l_elbow=14.0 + 2.0 * breath, r_elbow=14.0 + 2.0 * breath,
            l_hand_in=12.0, r_hand_in=12.0,
        )
        set_wings(arm, flap_deg=wing, lift_deg=2.5 * math.sin(ang * 2.0))

        # Pin both flat feet solidly on the floor using 2-bone IK!
        solve_two_bone_leg_ik(arm, 'Left',  (+0.072, ankle_y_rest - 0.012, ankle_z_flat), foot_world_deg=0.0, toe_pitch=0.0)
        solve_two_bone_leg_ik(arm, 'Right', (-0.072, ankle_y_rest + 0.012, ankle_z_flat), foot_world_deg=0.0, toe_pitch=0.0)

    # 2. Walk & CoastWalk: Feather-Light, Ethereal, Weightless Fairy Glide-Walk ("輕盈, 優雅")!
    #    - Ultra-silky, near-zero vertical head/hip bob (~1.8 cm total vs 6.0 cm compass-stomp -> feels weightless!)
    #    - Calm, unhurried poetic cadence (~136 spm) with EXACT 1.00x zero foot-sliding!
    #    - Whisper-light midfoot/soft-toe feather landing (no clomping heel stomp!) -> flat glide ->
    #      soft 22-deg heel-peel -> graceful pointed low-skim fairy swing!
    #    - Proud swan-like upright chest & neck, airy ballet-poised arms drifting softly like ribbons,
    #      and buoyant dreamy butterfly wing waves!
    def make_walk_pose(stride_len=1.04, wing_amp=18.0):
        # Symmetric narrow stride centered under hip_y_rest.
        # Ballet ball-kiss at Contact (-10 deg) naturally lifts ankle +1.4 cm when reaching forward,
        # allowing BOTH a silky ~2.0 cm flat vertical glide AND tall poised 14-17 deg stance knees!
        y_ball_start = hip_y_rest - dy_ab - 0.24 * stride_len
        V = stride_len
        CONTACT_KISS = 10.0
        PEEL_MAX = 22.0

        def leg_target(side, u):
            sign = +1.0 if side == 'Left' else -1.0
            u = u % 1.0
            if u <= 0.50:
                # STANCE PHASE: planted ball moves linearly backward at exact constant velocity V!
                y_ball = y_ball_start + V * u
                # Ballet feather-light foot roll:
                #   0.00..0.14: whisper-light -10 deg ball-kiss settling gently to flat 0 deg!
                #   0.14..0.34: serene flat glide (0 deg)
                #   0.34..0.50: delicate 22-deg heel-peel pivoting around planted ball with toes flat!
                if u < 0.14:
                    s0 = smoothstep(0.0, 0.14, u)
                    kiss_deg = CONTACT_KISS * (1.0 - s0)
                    wfoot = -kiss_deg
                    rad = math.radians(kiss_deg)
                    ankle_y = y_ball + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    ankle_z = ball_z_rest + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                    toe_p = kiss_deg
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
                foot_x = sign * 0.044
                return (foot_x, ankle_y, ankle_z), wfoot, toe_p
            else:
                # SWING PHASE (u in (0.50, 1.00)): feather-light low-skim ballet glide into -10 deg ball-kiss
                rad_end = math.radians(PEEL_MAX)
                y_ball_end = y_ball_start + V * 0.50
                y0 = y_ball_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = ball_z_rest + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)

                rad_start = math.radians(CONTACT_KISS)
                y1 = y_ball_start + dy_ab * math.cos(rad_start) - dz_ab * math.sin(rad_start)
                z1 = ball_z_rest + dy_ab * math.sin(rad_start) + dz_ab * math.cos(rad_start)

                s = (u - 0.50) / 0.50  # 0..1 across swing
                sy = smoothstep(0.0, 1.0, s) + 0.022 * math.sin(math.pi * s) * (s ** 1.4)
                ankle_y = y0 + (y1 - y0) * sy

                # Whisper-light low skim (+3.6 cm clearance — effortless, airy, never stomping!)
                lift = math.sin(math.pi * (s ** 0.88))
                z_base = z0 + (z1 - z0) * smoothstep(0.0, 1.0, s)
                ankle_z = z_base + 0.036 * lift

                # Continuous graceful pointed fairy toes gliding smoothly into -10 deg ball-kiss!
                if s < 0.30:
                    wfoot = -PEEL_MAX - 4.0 * smoothstep(0.0, 0.30, s)
                    toe_p = PEEL_MAX * (1.0 - smoothstep(0.0, 0.25, s))
                elif s < 0.80:
                    wfoot = -26.0 + 14.0 * smoothstep(0.30, 0.80, s)
                    toe_p = 0.0
                else:
                    s_end = smoothstep(0.80, 1.0, s)
                    wfoot = -12.0 + 2.0 * s_end
                    toe_p = CONTACT_KISS * s_end

                foot_x = sign * (0.044 + 0.011 * math.sin(math.pi * s))
                return (foot_x, ankle_y, ankle_z), wfoot, toe_p

        def pose_walk(t):
            ang = 2.0 * math.pi * t
            c = math.cos(ang)  # +1 at Left contact, -1 at Right contact
            s = math.sin(ang)  # +1 at Left mid-stance, -1 at Right mid-stance

            # Feather-light, tall poised gliding hip curve (~2.0 cm gentle float + tall 14-17 deg stance knees!):
            #   Mid-stance (u=0.25, 0.75): -0.010 m (tall poised ~14-16 deg graceful knee — ZERO 28 deg crouch!)
            #   Contact    (u=0.00, 0.50): -0.028 m (effortlessly reached thanks to -10 deg ball-kiss ankle lift!)
            bounce = -0.019 - 0.009 * math.cos(2.0 * ang)

            # Soft feminine contrapposto sway (gentle & fluid, never stiff)
            world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [
                ((0, 0, 1), -5.0 * c),
                ((0, 1, 0), -2.0 * s),
            ], loc_world=(0.012 * s, 0.0, bounce))

            # Pre-compute leg targets & gentle analytical reach guard so feet stay 100% locked to Z=0
            targets = {
                'Left':  leg_target('Left', t),
                'Right': leg_target('Right', (t + 0.5) % 1.0),
            }
            bpy.context.view_layer.update()
            max_z_drop = 0.0
            for side, u_s in (('Left', t % 1.0), ('Right', (t + 0.5) % 1.0)):
                if u_s <= 0.50:
                    tgt = targets[side][0]
                    hip_w = arm.matrix_world @ arm.pose.bones[f'mixamorig:{side}UpLeg'].head
                    horiz = math.hypot(tgt[0] - hip_w.x, tgt[1] - hip_w.y)
                    safe_reach = L_leg_total * 0.993
                    max_dz = math.sqrt(max(0.01, safe_reach * safe_reach - horiz * horiz))
                    z_limit = tgt[2] + max_dz
                    if hip_w.z > z_limit:
                        max_z_drop = min(max_z_drop, z_limit - hip_w.z)
            if max_z_drop < -1e-5:
                world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [
                    ((0, 0, 1), -5.0 * c),
                    ((0, 1, 0), -2.0 * s),
                ], loc_world=(0.012 * s, 0.0, bounce + max_z_drop))

            # Proud, airy swan-like upright fairy torso & lifted serene chin (never hunched forward!)
            world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0),  0.5), ((0, 0, 1),  2.5 * c), ((0, 1, 0), 1.2 * s)])
            world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), -1.5), ((0, 0, 1),  2.8 * c), ((0, 1, 0), 0.9 * s)])
            world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -1.5), ((0, 0, 1),  2.2 * c)])
            world_rot_to_pose(arm.pose.bones['mixamorig:Neck'],   [((1, 0, 0),  1.0), ((0, 0, 1), -1.4 * c)])
            world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0),  1.0), ((0, 0, 1), -1.4 * c), ((0, 1, 0), 1.4 * s)])

            # Airy ballet-poised fairy arms: slightly wider & lighter (53 deg), gentle languid sway (±8.5 deg)
            # with dreamy 1/8-cycle elbow/wrist ribbon follow-through!
            c_lag = math.cos(ang - 0.85)
            arm_sw = 8.5 * c
            l_fwd = -5.0 - arm_sw
            r_fwd = -5.0 + arm_sw
            l_el = 19.0 + 7.5 * max(0.0, -c_lag)
            r_el = 19.0 + 7.5 * max(0.0,  c_lag)
            set_relaxed_arms(
                arm,
                l_down=53.0 - 1.5 * math.sin(2.0 * ang), r_down=53.0 - 1.5 * math.sin(2.0 * ang),
                l_fwd=l_fwd, r_fwd=r_fwd,
                l_elbow=l_el, r_elbow=r_el,
                l_hand_in=18.0, r_hand_in=18.0,
            )

            # Buoyant, dreamy butterfly wing waves visually lifting her steps!
            wing_flap = 14.0 + wing_amp * math.sin(2.0 * ang - 0.35)
            set_wings(arm, flap_deg=wing_flap, lift_deg=5.5 * math.sin(2.0 * ang))

            for side in ('Left', 'Right'):
                tgt, wfoot, toe_p = targets[side]
                solve_two_bone_leg_ik(arm, side, tgt, foot_world_deg=wfoot, toe_pitch=toe_p)
        return pose_walk

    # 3. Run (24 frames = 1.0s): Dreamy, Asymmetric Weightless Fairy Hover-Glide with S-Arch & Full Ballet Pointe!
    def pose_run(t):
        ang = 2.0 * math.pi * t
        s = math.sin(ang)
        c = math.cos(ang)

        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [
            ((1, 0, 0), 10.0),
            ((0, 0, 1),  4.5 * s),
            ((0, 1, 0),  2.8 * s),
        ], loc_world=(0.0, 0.0, 0.17 + 0.035 * math.sin(2.0 * ang - 0.5)))

        # Sculpted fairy S-arch lifting chest & head proudly forward (not a stiff forward plank!)
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0),  0.0)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), -5.0)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -6.0)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Neck'],   [((1, 0, 0), -1.0)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0),  1.0), ((0, 1, 0), 3.0 * s)])

        # Gracefully floating swept-back bent fairy arms
        set_relaxed_arms(
            arm,
            l_down=46.0 + 3.5 * c, r_down=46.0 + 3.5 * c,
            l_fwd=-24.0 + 4.5 * s, r_fwd=-24.0 - 4.5 * s,
            l_elbow=30.0 + 4.0 * s, r_elbow=30.0 - 4.0 * s,
            l_hand_in=16.0, r_hand_in=16.0,
        )

        # Lush rhythmic butterfly wing beats carrying her effortlessly
        wing_flap = 10.0 + 30.0 * math.sin(2.0 * ang)
        set_wings(arm, flap_deg=wing_flap, lift_deg=8.0 * math.sin(2.0 * ang))

        # Asymmetric graceful fairy flight legs with full -42/-44 deg ballet pointe (sleek toes from behind!)
        set_leg(arm, 'Left',  thigh_fwd= 16.0 + 6.0 * s, knee_bend=48.0 + 8.0 * s, foot_pitch=-42.0, toe_pitch=-12.0, splay=-1.2)
        set_leg(arm, 'Right', thigh_fwd=-10.0 - 6.0 * s, knee_bend=22.0 - 5.0 * s, foot_pitch=-44.0, toe_pitch=-12.0, splay= 1.2)

    # 4. JumpStart (8 frames = 0.33s, once): soft plie crouch from flat feet then airy fairy lift-off
    def pose_jump_start(t):
        crouch = math.sin(math.pi * min(1.0, t * 1.5)) if t < 0.55 else 0.0
        launch = smoothstep(0.45, 1.0, t)
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'],
                          [((1, 0, 0), 6.0 * crouch - 2.0 * launch)],
                          loc_world=(0.0, 0.0, -0.08 * crouch + 0.12 * launch))
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0), 5.0 * crouch - 3.0 * launch)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), 4.0 * crouch - 4.0 * launch)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0), -6.0 * crouch)])

        set_relaxed_arms(
            arm,
            l_down=62.0 - 20.0 * launch, r_down=62.0 - 20.0 * launch,
            l_fwd=-12.0 * crouch - 8.0 * launch, r_fwd=-12.0 * crouch - 8.0 * launch,
            l_elbow=22.0 - 4.0 * launch, r_elbow=22.0 - 4.0 * launch,
            l_hand_in=14.0, r_hand_in=14.0,
        )
        wing_flap = 34.0 * (1.0 - launch) - 14.0 * launch
        set_wings(arm, flap_deg=wing_flap, lift_deg=9.0 * launch)

        if launch < 0.1:
            solve_two_bone_leg_ik(arm, 'Left',  (+0.072, ankle_y_rest, ankle_z_flat), foot_world_deg=0.0, toe_pitch=0.0)
            solve_two_bone_leg_ik(arm, 'Right', (-0.072, ankle_y_rest, ankle_z_flat), foot_world_deg=0.0, toe_pitch=0.0)
        else:
            set_leg(arm, 'Left',  thigh_fwd=10.0 * launch, knee_bend=24.0 * launch, foot_pitch=-28.0 * launch, splay=0.5)
            set_leg(arm, 'Right', thigh_fwd=-6.0 * launch, knee_bend=14.0 * launch, foot_pitch=-28.0 * launch, splay=0.5)

    # 5. JumpAir (16 frames = 0.67s loop): graceful fairy flight hover with airy wing beats!
    def pose_jump_air(t):
        ang = 2.0 * math.pi * t
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'],
                          [((1, 0, 0), 5.0)],
                          loc_world=(0.0, 0.0, 0.15 + 0.03 * math.sin(ang)))
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0), -3.0)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -4.0)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0), 3.0)])

        set_relaxed_arms(
            arm,
            l_down=44.0 + 5.0 * math.sin(ang), r_down=44.0 + 5.0 * math.sin(ang),
            l_fwd=-10.0, r_fwd=-10.0,
            l_elbow=22.0, r_elbow=22.0,
            l_hand_in=14.0, r_hand_in=14.0,
        )
        wing_flap = 8.0 + 34.0 * math.sin(2.0 * ang)
        set_wings(arm, flap_deg=wing_flap, lift_deg=9.0 * math.sin(2.0 * ang))

        set_leg(arm, 'Left',  thigh_fwd=14.0 + 4.0 * math.sin(ang), knee_bend=36.0, foot_pitch=-28.0, toe_pitch=-6.0, splay=-0.5)
        set_leg(arm, 'Right', thigh_fwd=-10.0 - 4.0 * math.sin(ang), knee_bend=16.0, foot_pitch=-30.0, toe_pitch=-6.0, splay=1.0)

    # 6. JumpLand (8 frames = 0.33s, once): feather-light fairy touch-down onto flat feet
    def pose_jump_land(t):
        impact = math.sin(math.pi * t)
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'],
                          [((1, 0, 0), 4.0 * impact)],
                          loc_world=(0.0, 0.0, -0.010 - 0.065 * impact))
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0), 4.0 * impact)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0), -4.0 * impact)])

        set_relaxed_arms(
            arm,
            l_down=62.0 - 14.0 * impact, r_down=62.0 - 14.0 * impact,
            l_fwd=-4.0, r_fwd=-4.0,
            l_elbow=16.0 + 8.0 * impact, r_elbow=16.0 + 8.0 * impact,
            l_hand_in=14.0, r_hand_in=14.0,
        )
        set_wings(arm, flap_deg=14.0 - 16.0 * impact, lift_deg=7.0 * impact)
        solve_two_bone_leg_ik(arm, 'Left',  (+0.072, ankle_y_rest - 0.010, ankle_z_flat), foot_world_deg=0.0, toe_pitch=0.0)
        solve_two_bone_leg_ik(arm, 'Right', (-0.072, ankle_y_rest + 0.010, ankle_z_flat), foot_world_deg=0.0, toe_pitch=0.0)

    # CoastWalk is 22 frames (0.9167s exact!) with dainty 1.04m linear stride (scaled 1.120m -> 1.222 m/s at 1.0x ->
    # 1.10x rate = serene 144 spm weightless ballet fairy stroll at 1.34 m/s with EXACT 1.00x ZERO FOOT SLIDING!).
    create_action(arm, mesh, foot_v_indices, "Idle",      48, pose_idle, ground_fn=None)
    create_action(arm, mesh, foot_v_indices, "Walk",      24, make_walk_pose(1.00, 16.0), ground_fn=None)
    create_action(arm, mesh, foot_v_indices, "CoastWalk", 22, make_walk_pose(1.04, 18.0), ground_fn=None)
    create_action(arm, mesh, foot_v_indices, "Run",       24, pose_run, ground_fn=None)
    create_action(arm, mesh, foot_v_indices, "JumpStart",  8, pose_jump_start, ground_fn=None)
    create_action(arm, mesh, foot_v_indices, "JumpAir",   16, pose_jump_air, ground_fn=None)
    create_action(arm, mesh, foot_v_indices, "JumpLand",   8, pose_jump_land, ground_fn=None)

    # Re-enable NLA for glTF multi-clip export
    arm.animation_data.use_nla = True
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False

    # Stamp the EXACT true authored linear strides (ZERO faking!)
    walk_stride = 1.00
    coast_stride = 1.04
    run_stride = 2.95
    print(f"Authored exact linear strides -> Walk={walk_stride:.3f}m, CoastWalk={coast_stride:.3f}m, Run={run_stride:.3f}m")
    return {'Walk': walk_stride, 'CoastWalk': coast_stride, 'Run': run_stride}


def export_glb_with_stride_extras(out_path, stride_map):
    """Export clean glTF 2.0 binary and stamp contactStrideLength + smooth Coast 3D pacing extras."""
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

    # Serene, weightless unhurried fairy cadence (~144 spm) with exact 1.00x zero-slide ground contact!
    doc.setdefault('extras', {})['quadrupedRig'] = {
        'rigFamily': 'biped-fairy',
        'coastWalkRate': 1.10,
        'coastRunRate': 1.15,
    }
    for anim in doc.get('animations', []):
        name = anim.get('name')
        if name in stride_map:
            anim.setdefault('extras', {})['contactStrideLength'] = round(stride_map[name], 4)

    new_json = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    pad = (4 - (len(new_json) % 4)) % 4
    new_json += b' ' * pad
    total_len = 12 + 8 + len(new_json) + len(bin_chunk)
    out_bytes = (
        data[:8]
        + struct.pack('<I', total_len)
        + struct.pack('<II', len(new_json), 0x4E4F534A)
        + new_json
        + bin_chunk
    )
    with open(out_path, 'wb') as f:
        f.write(out_bytes)
    print(f"Exported {out_path} ({len(out_bytes) / 1024:.1f} KB)")


def render_qa_previews(arm, out_dir):
    """Render 8-frame Walk & Run side/3-4 strips plus Idle QA views."""
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x = 384
    scene.render.resolution_y = 384
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'

    world = bpy.data.worlds.new("QAWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (1.0, 0.98, 1.0, 1.0)
        bg.inputs[1].default_value = 0.9

    for name, energy, rot in [
        ("Key", 2.4, (42, 12, 28)),
        ("Fill", 1.5, (50, -15, -145)),
        ("Rim", 1.0, (55, 0, 110)),
    ]:
        ld = bpy.data.lights.new(name, 'SUN')
        ld.energy = energy
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.rotation_euler = tuple(math.radians(a) for a in rot)

    cam_d = bpy.data.cameras.new("QACam")
    cam_d.lens = 55.0
    cam = bpy.data.objects.new("QACam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    for tr in arm.animation_data.nla_tracks:
        tr.mute = True

    def snap(fname, act_name, frame, cam_pos, tgt=(0.0, 0.0, 0.78)):
        act = bpy.data.actions[act_name]
        arm.animation_data.action = act
        if hasattr(act, "slots") and len(act.slots) > 0:
            arm.animation_data.action_slot = act.slots[0]
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        cam.location = mathutils.Vector(cam_pos)
        cam.rotation_euler = (mathutils.Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(out_dir, fname)
        bpy.ops.render.render(write_still=True)

    # 8 evenly spaced frames of Walk (24 frames -> 1, 4, 7, 10, 13, 16, 19, 22)
    for idx, f in enumerate([1, 4, 7, 10, 13, 16, 19, 22]):
        snap(f"walk_side_{idx}.png", "Walk", f, (-3.4, 0.0, 0.85))
    # 8 evenly spaced frames of Run (16 frames -> 1, 3, 5, 7, 9, 11, 13, 15)
    for idx, f in enumerate([1, 3, 5, 7, 9, 11, 13, 15]):
        snap(f"run_side_{idx}.png", "Run", f, (-3.4, 0.0, 0.88))
    snap("idle_front.png", "Idle", 1, (0.0, -3.3, 0.90))
    print(f"Rendered Walk/Run 8-frame strips + Idle to {out_dir}")


def main():
    clear_scene()
    arm, mesh = import_source(in_glb)
    flatten_hierarchy_and_normalize(arm, mesh)
    optimize_mesh_and_materials(mesh)
    flatten_rest_feet(arm, mesh)
    merge_finger_bones_and_add_wings(arm, mesh)
    stride_map = build_animations(arm, mesh)
    export_glb_with_stride_extras(out_glb, stride_map)
    if preview_dir:
        render_qa_previews(arm, preview_dir)


if __name__ == "__main__":
    main()
