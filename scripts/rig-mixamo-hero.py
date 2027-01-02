"""
Optimize, clean, re-rig, and animate Mixamo T-pose 3D heroines for Moonbay Coast 3D & Pet Paradise:
  --mode angelic  -> Angelic Valkyrie (baked feminine curled hands, clean Wing.L/Wing.R swept behind
                     torso, lifted silk gown >= +4cm, symmetric tabard with zero knee-tenting,
                     ball-of-foot stiletto ToeBase roll, silky early-peak runway walk + iconic
                     aerodynamic angelic hover-glide Run)
  --mode foxgirl  -> Crimson Fox Maiden (baked cute curled hands, dedicated Tail.001/002 fox tail,
                     gravity-draped furisode Sleeve.L/Sleeve.R, relaxed silk Ribbon.L/Ribbon.R detached
                     from legs, multi-ring smooth bare-knee skinning, true rigid-body platform geta
                     walk + nimble Genshin-style shrine-maiden Run with exact matched stride)

Usage:
  blender --background --python scripts/rig-mixamo-hero.py -- <mode> <in.glb> <out.glb>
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
TARGET_TRIS = 13500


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
    print(f"Normalized {MODE} X=[{min(p.x for p in pts2):.3f},{max(p.x for p in pts2):.3f}] "
          f"Y=[{min(p.y for p in pts2):.3f},{max(p.y for p in pts2):.3f}] "
          f"Z=[{min(p.z for p in pts2):.3f},{max(p.z for p in pts2):.3f}]")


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


def bake_relaxed_feminine_fingers(arm, mesh):
    """
    Pose the 30 Mixamo finger bones BEFORE deleting them into a soft, relaxed, graceful
    feminine anime hand (closed gentle finger adduction + progressive curl + soft opposed thumb),
    permanently bake ONLY those finger vertex positions into the bind mesh, then reset pose.
    Zero extra runtime bones, ZERO splayed zombie/mannequin hands across every single clip!
    """
    finger_tokens = ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb')
    finger_vg_ids = {vg.index for vg in mesh.vertex_groups if any(t in vg.name for t in finger_tokens)}
    if not finger_vg_ids:
        return

    reset_pose(arm)
    # In Mixamo T-pose, Left fingers point along +X (palm faces -Z), Right fingers along -X (palm faces -Z).
    # Rotating Left finger around world +Y by +deg curls +X -> -Z (into palm!).
    # Rotating Right finger around world +Y by -deg curls -X -> -Z (into palm!).
    curl_spec = {
        'Index1': (18.0,  +4.5), 'Index2': (22.0, 0.0), 'Index3': (16.0, 0.0),
        'Middle1': (24.0, +1.0), 'Middle2': (28.0, 0.0), 'Middle3': (20.0, 0.0),
        'Ring1': (32.0,  -3.5), 'Ring2': (34.0, 0.0), 'Ring3': (24.0, 0.0),
        'Pinky1': (40.0, -7.5), 'Pinky2': (38.0, 0.0), 'Pinky3': (26.0, 0.0),
    }
    for side, sign in (('Left', +1.0), ('Right', -1.0)):
        for fname, (curl_deg, adduct_z) in curl_spec.items():
            pb = arm.pose.bones.get(f'mixamorig:{side}Hand{fname}')
            if pb:
                world_rot_to_pose(pb, [
                    ((0, 0, 1), sign * adduct_z),
                    ((0, 1, 0), sign * curl_deg),
                ])
        # Soft opposed thumb tucked gracefully inward toward index/palm
        th1 = arm.pose.bones.get(f'mixamorig:{side}HandThumb1')
        th2 = arm.pose.bones.get(f'mixamorig:{side}HandThumb2')
        th3 = arm.pose.bones.get(f'mixamorig:{side}HandThumb3')
        if th1:
            world_rot_to_pose(th1, [((0, 0, 1), sign * 22.0), ((0, 1, 0), sign * 20.0)])
        if th2:
            world_rot_to_pose(th2, [((0, 1, 0), sign * 18.0), ((1, 0, 0), -10.0)])
        if th3:
            world_rot_to_pose(th3, [((0, 1, 0), sign * 14.0)])

    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = mesh.evaluated_get(dg)
    em = ev.to_mesh()
    baked = 0
    for i, v in enumerate(mesh.data.vertices):
        if any(g.group in finger_vg_ids and g.weight > 1e-4 for g in v.groups):
            v.co = em.vertices[i].co.copy()
            baked += 1
    ev.to_mesh_clear()
    reset_pose(arm)
    mesh.data.update()
    bpy.context.view_layer.update()
    print(f"Baked relaxed feminine finger curl onto {baked} hand vertices ({MODE})")


def weld_and_build_clean_rig(arm, mesh):
    # Step 1: Weld duplicate vertices FIRST (prevents Decimate holes & enables exact connected island detection)
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(mesh.data)
    bm.free()
    mesh.data.update()

    # Step 2: Bake graceful curled feminine fingers BEFORE removing the 30 finger bones!
    bake_relaxed_feminine_fingers(arm, mesh)

    # Step 3: Merge finger/end vertex groups & edit skeleton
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

    removed = []
    for b in list(arm.data.bones):
        if any(tok in b.name for tok in finger_tokens) or b.name.endswith('_End'):
            if 'LeftHand' in b.name:
                transfer_vg(b.name, 'mixamorig:LeftHand')
            elif 'RightHand' in b.name:
                transfer_vg(b.name, 'mixamorig:RightHand')
            elif 'LeftToe' in b.name:
                transfer_vg(b.name, 'mixamorig:LeftToeBase')
            elif 'RightToe' in b.name:
                transfer_vg(b.name, 'mixamorig:RightToeBase')
            removed.append(b.name)

    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    ebones = arm.data.edit_bones
    for bname in removed:
        eb = ebones.get(bname)
        if eb:
            ebones.remove(eb)

    if MODE == "angelic":
        sp2 = ebones['mixamorig:Spine2']
        # 2-bone articulated feathered archangel wings (Wing -> WingTip) for lush living feather follow-through!
        for side, sign in (('L', +1.0), ('R', -1.0)):
            wb = ebones.new(f'Wing.{side}')
            wb.parent = sp2
            wb.use_connect = False
            wb.head = mathutils.Vector((sign * 0.07, sp2.head.y + 0.16, sp2.head.z + 0.06))
            wb.tail = mathutils.Vector((sign * 0.36, sp2.head.y + 0.28, sp2.head.z + 0.26))
            wb.roll = 0.0
            wt = ebones.new(f'WingTip.{side}')
            wt.parent = wb
            wt.use_connect = True
            wt.head = wb.tail.copy()
            wt.tail = mathutils.Vector((sign * 0.74, sp2.head.y + 0.38, sp2.head.z - 0.45))
            wt.roll = 0.0
        # Align ToeBase edit bones to the true ball-of-foot on her stiletto armor boots (y=-0.155, z=0.018)
        for side in ('Left', 'Right'):
            foot_eb = ebones[f'mixamorig:{side}Foot']
            toe_eb = ebones[f'mixamorig:{side}ToeBase']
            ball = mathutils.Vector((foot_eb.head.x, -0.155, 0.018))
            foot_eb.tail = ball.copy()
            toe_eb.head = ball.copy()
            toe_eb.tail = mathutils.Vector((foot_eb.head.x, -0.232, 0.014))
            toe_eb.roll = 0.0
    else:
        hips_eb = ebones['mixamorig:Hips']
        # Real 2-bone fox tail parented to Hips
        t1 = ebones.new('Tail.001')
        t1.parent = hips_eb
        t1.use_connect = False
        t1.head = mathutils.Vector((0.004, 0.145, 0.780))
        t1.tail = mathutils.Vector((0.055, 0.330, 0.620))
        t1.roll = 0.0
        t2 = ebones.new('Tail.002')
        t2.parent = t1
        t2.use_connect = True
        t2.head = t1.tail.copy()
        t2.tail = mathutils.Vector((0.120, 0.470, 0.400))
        t2.roll = 0.0
        # Gravity-draped furisode kimono sleeve helper bones parented to LeftArm/RightArm
        for side, mside, sign in (('L', 'Left', +1.0), ('R', 'Right', -1.0)):
            arm_eb = ebones[f'mixamorig:{mside}Arm']
            sb = ebones.new(f'Sleeve.{side}')
            sb.parent = arm_eb
            sb.use_connect = False
            sb.head = mathutils.Vector((sign * 0.28, 0.055, 1.070))
            sb.tail = mathutils.Vector((sign * 0.34, 0.055, 0.650))
            sb.roll = 0.0
        # Dedicated soft-flowing crimson obi side ribbon bones parented to Hips (zero leg/ankle clipping!)
        for side, sign in (('L', +1.0), ('R', -1.0)):
            rb = ebones.new(f'Ribbon.{side}')
            rb.parent = hips_eb
            rb.use_connect = False
            rb.head = mathutils.Vector((sign * 0.16, 0.085, 0.730))
            rb.tail = mathutils.Vector((sign * 0.17, 0.145, 0.240))
            rb.roll = 0.0

    bpy.ops.object.mode_set(mode='OBJECT')

    # Step 4: Connected island analysis on welded mesh
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bm.verts.ensure_lookup_table()
    visited = set()
    islands = []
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
        vids = {v.index for cf in comp for v in cf.verts}
        cpts = [mesh.data.vertices[i].co for i in vids]
        islands.append({
            'faces': len(comp),
            'vids': vids,
            'min_x': min(p.x for p in cpts), 'max_x': max(p.x for p in cpts),
            'min_y': min(p.y for p in cpts), 'max_y': max(p.y for p in cpts),
            'min_z': min(p.z for p in cpts), 'max_z': max(p.z for p in cpts),
            'cx': sum(p.x for p in cpts) / len(cpts),
        })
    bm.free()

    def clear_vert_weights(vidx):
        v = mesh.data.vertices[vidx]
        for g in list(v.groups):
            mesh.vertex_groups[g.group].remove([vidx])

    def get_vg(name):
        return mesh.vertex_groups.get(name) or mesh.vertex_groups.new(name=name)

    hips_vg = get_vg('mixamorig:Hips')
    sp2_vg = get_vg('mixamorig:Spine2')
    lu_vg = get_vg('mixamorig:LeftUpLeg')
    ru_vg = get_vg('mixamorig:RightUpLeg')
    ll_vg = get_vg('mixamorig:LeftLeg')
    rl_vg = get_vg('mixamorig:RightLeg')
    lf_vg = get_vg('mixamorig:LeftFoot')
    rf_vg = get_vg('mixamorig:RightFoot')
    lt_vg = get_vg('mixamorig:LeftToeBase')
    rt_vg = get_vg('mixamorig:RightToeBase')

    if MODE == "angelic":
        wl_vg = get_vg('Wing.L')
        wr_vg = get_vg('Wing.R')
        wtl_vg = get_vg('WingTip.L')
        wtr_vg = get_vg('WingTip.R')
        wing_verts = set()
        skirt_verts = set()
        hair_verts = set()
        tab_verts = set()
        boot_verts = set()

        for isl in islands:
            # 1) ALL wing feather islands (main 2286/2280 + any tiny sub-feather islands behind back)
            #    Smoothly graded Spine2 -> Wing (inner arch) -> WingTip (outer primary feathers) along |x|!
            is_main_wing = (isl['faces'] > 800 and isl['min_y'] > 0.03 and isl['max_z'] > 1.20 and max(abs(isl['min_x']), abs(isl['max_x'])) > 0.50)
            is_sub_wing = (isl['min_y'] > 0.055 and isl['min_z'] > 0.25 and isl['max_z'] < 1.52 and max(abs(isl['min_x']), abs(isl['max_x'])) > 0.22 and isl['faces'] < 800)
            if is_main_wing or is_sub_wing:
                is_left = isl['cx'] >= 0.0
                inner_vg = wl_vg if is_left else wr_vg
                tip_vg = wtl_vg if is_left else wtr_vg
                for vi in isl['vids']:
                    co = mesh.data.vertices[vi].co
                    ax = abs(co.x)
                    clear_vert_weights(vi)
                    if ax < 0.15:
                        root_blend = clamp((ax - 0.055) / 0.095, 0.25, 1.0)
                        inner_vg.add([vi], root_blend, 'REPLACE')
                        if root_blend < 0.995:
                            sp2_vg.add([vi], 1.0 - root_blend, 'ADD')
                    elif ax < 0.30:
                        inner_vg.add([vi], 1.0, 'REPLACE')
                    elif ax < 0.52:
                        # Silky cosine smooth transition from inner wing arch to outer primary feathers
                        t_w = (ax - 0.30) / (0.52 - 0.30)
                        w_tip = 0.5 - 0.5 * math.cos(math.pi * t_w)
                        tip_vg.add([vi], w_tip, 'REPLACE')
                        inner_vg.add([vi], 1.0 - w_tip, 'ADD')
                    else:
                        tip_vg.add([vi], 1.0, 'REPLACE')
                    wing_verts.add(vi)
            # 2) Long outer parted white-gold gown skirt island (2077 faces): X=[-0.58,+0.58], Z=[0.00,0.92]
            elif isl['faces'] > 1000 and isl['min_z'] < 0.05 and isl['max_z'] > 0.75 and isl['max_z'] < 1.05 and max(abs(isl['min_x']), abs(isl['max_x'])) > 0.40:
                for vi in isl['vids']:
                    v = mesh.data.vertices[vi]
                    co = v.co
                    # Lift outer train hem smoothly (+0.088m taper below z=0.46) AND softly tailor wide dragging corners
                    # inward so the entire white-gold gown floats cleanly >= +0.035m above Y=0 across ALL frames!
                    if co.z < 0.46:
                        t_hem = 1.0 - smoothstep(0.0, 0.46, co.z)
                        co.z += 0.088 * t_hem
                        if abs(co.x) > 0.28:
                            co.x -= math.copysign((abs(co.x) - 0.28) * 0.28 * t_hem, co.x)
                    clear_vert_weights(vi)
                    ax = abs(co.x)
                    if ax < 0.065:
                        hips_vg.add([vi], 0.92, 'REPLACE')
                        lu_vg.add([vi], 0.04, 'ADD')
                        ru_vg.add([vi], 0.04, 'ADD')
                    else:
                        # Royal damped silk drape: 82% Hips + 18% gentle same-side UpLeg (ZERO underground drop!)
                        w_leg = 0.18 * smoothstep(0.055, 0.22, ax) * smoothstep(0.92, 0.45, co.z)
                        hips_vg.add([vi], 1.0 - w_leg, 'REPLACE')
                        (lu_vg if co.x >= 0.0 else ru_vg).add([vi], w_leg, 'ADD')
                    skirt_verts.add(vi)
            # 3) Long blonde hair island (6838 faces): strip stray 555 UpLeg verts -> Spine2!
            elif isl['faces'] > 3000 and isl['max_z'] > 1.38 and isl['min_z'] > 0.50:
                leg_ids = {lu_vg.index, ru_vg.index, ll_vg.index, rl_vg.index}
                for vi in isl['vids']:
                    v = mesh.data.vertices[vi]
                    bleed = sum(g.weight for g in v.groups if g.group in leg_ids)
                    if bleed > 1e-4:
                        for g in list(v.groups):
                            if g.group in leg_ids:
                                mesh.vertex_groups[g.group].remove([vi])
                        sp2_vg.add([vi], bleed, 'ADD')
                        hair_verts.add(vi)
            # 4) Central bodice + front-center gold tabard island (f=3789: Z=[0.23,1.28]) & waist drape (f=624: Z=[0.60,0.93])
            #    CRITICAL: Scope tabard re-weighting ONLY to these torso/tabard islands — NEVER touch leg/knee armor (f=969/f=258)!
            elif (isl['faces'] > 2500 and 0.18 < isl['min_z'] < 0.32 and isl['max_z'] > 1.15) or (500 < isl['faces'] < 800 and 0.55 < isl['min_z'] < 0.66 and isl['max_z'] < 0.98):
                leg_ids = {lu_vg.index, ru_vg.index, ll_vg.index, rl_vg.index}
                for vi in isl['vids']:
                    v = mesh.data.vertices[vi]
                    co = v.co
                    if co.z < 0.84:
                        lw = sum(g.weight for g in v.groups if g.group in leg_ids)
                        if lw > 0.05:
                            for g in list(v.groups):
                                if g.group in leg_ids:
                                    mesh.vertex_groups[g.group].remove([vi])
                            # Strictly symmetric silk center tabard: 86% Hips + 7% LeftUpLeg + 7% RightUpLeg
                            # Eliminates ALL asymmetric Right-knee polygon tenting!
                            hips_vg.add([vi], lw * 0.86, 'ADD')
                            lu_vg.add([vi], lw * 0.07, 'ADD')
                            ru_vg.add([vi], lw * 0.07, 'ADD')
                            tab_verts.add(vi)
            # 5) Stiletto armor boot & toe-cap islands (f=397, f=66)
            elif isl['min_z'] < 0.05 and isl['max_z'] < 0.22 and max(abs(isl['min_x']), abs(isl['max_x'])) < 0.24:
                is_left = isl['cx'] >= 0.0
                f_vg = lf_vg if is_left else rf_vg
                t_vg = lt_vg if is_left else rt_vg
                l_vg = ll_vg if is_left else rl_vg
                for vi in isl['vids']:
                    co = mesh.data.vertices[vi].co
                    clear_vert_weights(vi)
                    if co.z > 0.115:
                        w_shin = smoothstep(0.115, 0.155, co.z)
                        l_vg.add([vi], w_shin, 'REPLACE')
                        f_vg.add([vi], 1.0 - w_shin, 'ADD')
                    else:
                        w_toe = smoothstep(-0.142, -0.172, co.y) * (1.0 - smoothstep(0.055, 0.095, co.z))
                        if w_toe > 0.01:
                            t_vg.add([vi], w_toe, 'REPLACE')
                            f_vg.add([vi], 1.0 - w_toe, 'ADD')
                        else:
                            f_vg.add([vi], 1.0, 'REPLACE')
                    boot_verts.add(vi)

        # Keep knee-guard armor & leg armor smooth across knee joint (z=0.510) without tearing
        print(f"Angelic clean rig: wings={len(wing_verts)}, gown={len(skirt_verts)}, hair={len(hair_verts)}, tabard={len(tab_verts)}, boots={len(boot_verts)}")

    else:  # MODE == "foxgirl"
        t1_vg = get_vg('Tail.001')
        t2_vg = get_vg('Tail.002')
        sl_vg = get_vg('Sleeve.L')
        sr_vg = get_vg('Sleeve.R')
        rlb_vg = get_vg('Ribbon.L')
        rrb_vg = get_vg('Ribbon.R')

        tail_verts = set()
        sleeve_verts = set()
        bare_leg_verts = set()
        geta_verts = set()
        ribbon_verts = set()

        for isl in islands:
            # 1) Fluffy white fox tail island (1624 faces): Y=[+0.136,+0.499], Z=[0.286,0.899]
            if isl['faces'] > 800 and isl['min_y'] > 0.11 and isl['max_y'] > 0.40:
                for vi in isl['vids']:
                    co = mesh.data.vertices[vi].co
                    clear_vert_weights(vi)
                    if co.y < 0.19:
                        w1 = smoothstep(0.135, 0.19, co.y)
                        hips_vg.add([vi], 1.0 - w1, 'REPLACE')
                        t1_vg.add([vi], w1, 'ADD')
                    elif co.y < 0.34:
                        w2 = smoothstep(0.19, 0.34, co.y)
                        t1_vg.add([vi], 1.0 - w2, 'REPLACE')
                        t2_vg.add([vi], w2, 'ADD')
                    else:
                        t2_vg.add([vi], 1.0, 'REPLACE')
                    tail_verts.add(vi)
            # 2) Hanging furisode kimono sleeves (f=961, f=960) AND red sleeve tassels (f=203, f=203)
            elif isl['min_z'] > 0.45 and isl['min_z'] < 0.82 and isl['max_z'] < 1.26 and max(abs(isl['min_x']), abs(isl['max_x'])) > 0.42:
                is_left = isl['cx'] >= 0.0
                s_vg = sl_vg if is_left else sr_vg
                for vi in isl['vids']:
                    v = mesh.data.vertices[vi]
                    co = v.co
                    w_slv = smoothstep(1.10, 0.94, co.z)
                    if w_slv > 0.01:
                        orig = [(g.group, g.weight) for g in v.groups if g.weight > 1e-5]
                        clear_vert_weights(vi)
                        s_vg.add([vi], w_slv, 'REPLACE')
                        rem = 1.0 - w_slv
                        if rem > 1e-4 and orig:
                            tot = sum(w for _, w in orig) or 1.0
                            for gi, w in orig:
                                mesh.vertex_groups[gi].add([vi], (w / tot) * rem, 'ADD')
                        sleeve_verts.add(vi)
            # 3) BARE LEGS & INNER SKIRT ISLAND (f=2575: Z=[0.218, 0.851]):
            #    Smooth multi-ring cosine bare-knee weight transition (z=0.435..0.605) centered right on knee Z=0.523
            #    so exposed bare knees curve organically without a pointy patella or pinched V-collapse!
            elif isl['faces'] > 1500 and isl['min_z'] > 0.18 and isl['max_z'] < 0.92 and isl['min_x'] < -0.18 and isl['max_x'] > 0.18:
                for vi in isl['vids']:
                    co = mesh.data.vertices[vi].co
                    # Below z=0.64 and |x|<=0.175 -> pure bare thighs/knees/shins!
                    if co.z < 0.64 and abs(co.x) <= 0.175:
                        is_left = co.x >= 0.0
                        u_vg = lu_vg if is_left else ru_vg
                        l_vg = ll_vg if is_left else rl_vg
                        clear_vert_weights(vi)
                        if co.z <= 0.435:
                            l_vg.add([vi], 1.0, 'REPLACE')
                        elif co.z >= 0.605:
                            u_vg.add([vi], 1.0, 'REPLACE')
                        else:
                            # Broad 17cm cosine smooth blend across the patella & popliteal crease!
                            t_kn = (co.z - 0.435) / (0.605 - 0.435)
                            w_up = 0.5 - 0.5 * math.cos(math.pi * t_kn)
                            u_vg.add([vi], w_up, 'REPLACE')
                            l_vg.add([vi], 1.0 - w_up, 'ADD')
                        bare_leg_verts.add(vi)
                    else:
                        # Upper skirt/pelvis transition (smooth blend across z=0.64..0.78 -> zero seam rip!)
                        clear_vert_weights(vi)
                        if abs(co.x) < 0.05:
                            hips_vg.add([vi], 0.92, 'REPLACE')
                            lu_vg.add([vi], 0.04, 'ADD')
                            ru_vg.add([vi], 0.04, 'ADD')
                        else:
                            w_th = 0.65 * smoothstep(0.78, 0.63, co.z) * smoothstep(0.24, 0.14, abs(co.x))
                            hips_vg.add([vi], 1.0 - w_th, 'REPLACE')
                            if w_th > 1e-4:
                                (lu_vg if co.x >= 0.0 else ru_vg).add([vi], w_th, 'ADD')
            # 4) Platform wooden geta sandals + frilly white socks (f=1286, f=1284 + strap/bow sub-islands)
            elif isl['max_z'] < 0.28 and max(abs(isl['min_x']), abs(isl['max_x'])) < 0.20:
                is_left = isl['cx'] >= 0.0
                f_vg = lf_vg if is_left else rf_vg
                l_vg = ll_vg if is_left else rl_vg
                for vi in isl['vids']:
                    co = mesh.data.vertices[vi].co
                    clear_vert_weights(vi)
                    if co.z < 0.155:
                        f_vg.add([vi], 1.0, 'REPLACE')
                    elif co.z < 0.205:
                        w_shin = smoothstep(0.158, 0.205, co.z)
                        l_vg.add([vi], w_shin, 'REPLACE')
                        f_vg.add([vi], 1.0 - w_shin, 'ADD')
                    else:
                        l_vg.add([vi], 1.0, 'REPLACE')
                    geta_verts.add(vi)
            # 5) Main body + kimono + CRIMSON SIDE OBI RIBBONS & DARK-GOLD REAR OBI TAILS (f=7952, Z=[0.148,1.459]):
            #    EVERY vertex of f=7952 below z=0.82 is kimono skirt / crimson side ribbon / rear obi panel
            #    (completely separate from bare legs f=2575!). Detach 100% from leg/arm/sleeve bones up to z=0.82,
            #    and also strip stray UpLeg bleed from long white hair & upper kimono above z=0.82!
            elif isl['faces'] > 4000 and isl['min_z'] < 0.22 and isl['max_z'] > 1.30:
                leg_ids = {lu_vg.index, ru_vg.index, ll_vg.index, rl_vg.index}
                for vi in isl['vids']:
                    v = mesh.data.vertices[vi]
                    co = v.co
                    if co.z < 0.82:
                        if co.z < 0.74:
                            t_drape = smoothstep(0.74, 0.18, co.z)
                            # Relax overly splayed sideways ribbons (|x| > 0.175) smoothly inward toward gravity
                            # and softly curve lower ribbon tips slightly backward (+0.048m) so they NEVER slice ankle socks!
                            if abs(co.x) > 0.175:
                                co.x -= math.copysign((abs(co.x) - 0.175) * 0.56 * t_drape, co.x)
                            if co.z < 0.56:
                                co.y += 0.048 * smoothstep(0.56, 0.16, co.z)
                            if co.z < 0.30:
                                co.z += 0.025 * (1.0 - smoothstep(0.14, 0.30, co.z))
                        clear_vert_weights(vi)
                        w_rib = smoothstep(0.74, 0.58, co.z)
                        if w_rib < 0.02 or abs(co.x) < 0.045:
                            hips_vg.add([vi], 1.0, 'REPLACE')
                        else:
                            rb_vg = rlb_vg if co.x >= 0.0 else rrb_vg
                            rb_vg.add([vi], w_rib, 'REPLACE')
                            hips_vg.add([vi], 1.0 - w_rib, 'ADD')
                        ribbon_verts.add(vi)
                    else:
                        # Strip stray UpLeg/Leg bleed from long white hair & upper torso above z=0.82 -> Spine2!
                        bleed = sum(g.weight for g in v.groups if g.group in leg_ids)
                        if bleed > 1e-4:
                            for g in list(v.groups):
                                if g.group in leg_ids:
                                    mesh.vertex_groups[g.group].remove([vi])
                            sp2_vg.add([vi], bleed, 'ADD')

        print(f"Foxgirl clean rig: tail={len(tail_verts)}, sleeves={len(sleeve_verts)}, bare_legs={len(bare_leg_verts)}, geta={len(geta_verts)}, ribbons={len(ribbon_verts)}")

    # Step 5: Enforce ZERO cross-L/R leg bleed on actual legs below crotch (z < 0.68) for BOTH characters!
    l_leg_ids = {lu_vg.index, ll_vg.index, lf_vg.index, lt_vg.index}
    r_leg_ids = {ru_vg.index, rl_vg.index, rf_vg.index, rt_vg.index}
    lr_fixed = 0
    for v in mesh.data.vertices:
        if v.co.z >= 0.68 or abs(v.co.x) < 0.030:
            continue
        # Preserve intentionally symmetric angelic center tabard
        if MODE == 'angelic' and v.index in tab_verts:
            continue
        is_left = v.co.x > 0.0
        bad_ids = r_leg_ids if is_left else l_leg_ids
        good_up = lu_vg if is_left else ru_vg
        good_lg = ll_vg if is_left else rl_vg
        bleed = sum(g.weight for g in v.groups if g.group in bad_ids)
        if bleed > 0.02:
            for g in list(v.groups):
                if g.group in bad_ids:
                    mesh.vertex_groups[g.group].remove([v.index])
            (good_up if v.co.z > 0.50 else good_lg).add([v.index], bleed, 'ADD')
            lr_fixed += 1
    if lr_fixed:
        print(f"Eliminated cross-L/R leg weight bleed on {lr_fixed} vertices ({MODE})")

    mesh.data.update()
    print(f"Cleaned skeleton ({MODE}): removed {len(removed)} finger/end bones; final count = {len(arm.data.bones)}")


def optimize_mesh_and_materials(mesh):
    cur_tris = len(mesh.data.polygons)
    if cur_tris > TARGET_TRIS:
        bpy.ops.object.select_all(action='DESELECT')
        mesh.select_set(True)
        bpy.context.view_layer.objects.active = mesh
        dec = mesh.modifiers.new(name="Decimate", type='DECIMATE')
        dec.decimate_type = 'COLLAPSE'
        dec.ratio = clamp(TARGET_TRIS / float(cur_tris), 0.12, 0.95)
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_move_to_index(modifier=dec.name, index=0)
        bpy.ops.object.modifier_apply(modifier=dec.name)

    # Purge any mixed L/R leg-bridge faces below mid-thigh
    l_leg_ids = {mesh.vertex_groups[n].index for n in ('mixamorig:LeftUpLeg', 'mixamorig:LeftLeg', 'mixamorig:LeftFoot', 'mixamorig:LeftToeBase') if n in mesh.vertex_groups}
    r_leg_ids = {mesh.vertex_groups[n].index for n in ('mixamorig:RightUpLeg', 'mixamorig:RightLeg', 'mixamorig:RightFoot', 'mixamorig:RightToeBase') if n in mesh.vertex_groups}
    vert_side = {}
    for v in mesh.data.vertices:
        if v.co.z >= 0.56:
            continue
        lw = sum(g.weight for g in v.groups if g.group in l_leg_ids)
        rw = sum(g.weight for g in v.groups if g.group in r_leg_ids)
        if lw > rw + 0.25:
            vert_side[v.index] = 'L'
        elif rw > lw + 0.25:
            vert_side[v.index] = 'R'
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bm.verts.ensure_lookup_table()
    mixed_faces = [f for f in bm.faces if {'L', 'R'}.issubset({vert_side.get(v.index) for v in f.verts})]
    if mixed_faces:
        bmesh.ops.delete(bm, geom=mixed_faces, context='FACES')
        print(f"Purged {len(mixed_faces)} mixed L/R leg-bridge faces")
    bm.to_mesh(mesh.data)
    bm.free()

    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)

    for p in mesh.data.polygons:
        p.use_smooth = True
    mesh.data.validate(clean_customdata=False)
    mesh.data.update()
    print(f"Optimized {MODE} mesh: {len(mesh.data.vertices)} verts, {len(mesh.data.polygons)} tris")

    for mat in mesh.data.materials:
        if mat:
            mat.use_backface_culling = False

    tmp_dir = tempfile.mkdtemp(prefix=f"{MODE}_tex_")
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

    cname = "AngelicWarrior" if MODE == "angelic" else "AnimeFoxGirl"
    mesh.name = cname
    mesh.data.name = cname + "Mesh"


def set_graceful_arm(arm, side, drop_deg=66.0, fwd_deg=0.0, elbow_deg=18.0, in_deg=8.0, hand_in_deg=14.0, sleeve_sway_deg=0.0):
    sign = +1.0 if side == 'Left' else -1.0
    sh_pb = arm.pose.bones[f'mixamorig:{side}Shoulder']
    up_pb = arm.pose.bones[f'mixamorig:{side}Arm']
    fore_pb = arm.pose.bones[f'mixamorig:{side}ForeArm']
    hand_pb = arm.pose.bones[f'mixamorig:{side}Hand']

    u_rest = (fore_pb.bone.head_local - up_pb.bone.head_local).normalized()
    f_rest = (hand_pb.bone.head_local - fore_pb.bone.head_local).normalized()

    def arm_frame(bone_dir):
        fwd = mathutils.Vector((0.0, -1.0, 0.0))
        up_ref = bone_dir.cross(fwd)
        if up_ref.length < 1e-5:
            up_ref = mathutils.Vector((0.0, 0.0, 1.0))
        up_ref.normalize()
        if side == 'Left' and up_ref.z < 0:
            up_ref = -up_ref
        elif side == 'Right' and up_ref.z > 0:
            up_ref = -up_ref
        fwd_ortho = up_ref.cross(bone_dir).normalized()
        return mathutils.Matrix((bone_dir, fwd_ortho, up_ref)).transposed()

    out_rad = math.radians(max(8.0, 90.0 - drop_deg))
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
    R_sh_world = (arm.matrix_world.to_3x3() @ sh_pb.matrix.to_3x3() @ sh_pb.bone.matrix_local.to_3x3().inverted())

    bm_up = up_pb.bone.matrix_local.to_3x3()
    up_pb.rotation_mode = 'QUATERNION'
    up_pb.rotation_quaternion = (bm_up.inverted() @ R_sh_world.inverted() @ R_up_world @ bm_up).to_quaternion()

    bm_fore = fore_pb.bone.matrix_local.to_3x3()
    fore_pb.rotation_mode = 'QUATERNION'
    fore_pb.rotation_quaternion = (bm_fore.inverted() @ R_up_world.inverted() @ R_fore_world @ bm_fore).to_quaternion()

    # Soft feminine inward wrist cup (sleek neutral pitch — zero upturned floating paw!)
    R_hand_world = (
        mathutils.Matrix.Rotation(math.radians(sign * hand_in_deg), 3, 'Y')
        @ mathutils.Matrix.Rotation(math.radians(2.0), 3, 'X')
        @ R_fore_world
    )
    bm_hand = hand_pb.bone.matrix_local.to_3x3()
    hand_pb.rotation_mode = 'QUATERNION'
    hand_pb.rotation_quaternion = (bm_hand.inverted() @ R_fore_world.inverted() @ R_hand_world @ bm_hand).to_quaternion()

    # Gravity-draped furisode kimono sleeve counter-rotation
    slv_pb = arm.pose.bones.get('Sleeve.L' if side == 'Left' else 'Sleeve.R')
    if slv_pb:
        R_slv_world = (
            mathutils.Matrix.Rotation(math.radians(-sleeve_sway_deg), 3, 'X')
            @ mathutils.Matrix.Rotation(math.radians(sign * 6.0), 3, 'Y')
        )
        bm_slv = slv_pb.bone.matrix_local.to_3x3()
        slv_pb.rotation_mode = 'QUATERNION'
        slv_pb.rotation_quaternion = (bm_slv.inverted() @ R_up_world.inverted() @ R_slv_world @ bm_slv).to_quaternion()


def set_leg_fk(arm, side, thigh_fwd, knee_bend, foot_pitch=0.0, splay=0.0):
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


def solve_two_bone_leg_ik(arm, side, target_ankle_world, foot_world_deg=0.0, toe_pitch=0.0, toe_out_deg=3.0):
    up_pb = arm.pose.bones[f'mixamorig:{side}UpLeg']
    leg_pb = arm.pose.bones[f'mixamorig:{side}Leg']
    foot_pb = arm.pose.bones[f'mixamorig:{side}Foot']
    toe_pb = arm.pose.bones.get(f'mixamorig:{side}ToeBase')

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
    dist_c = clamp(D.length, abs(L1 - L2) + 0.04, (L1 + L2) * 0.996)
    d_hat = D.normalized()
    cos_alpha = clamp((L1 * L1 + dist_c * dist_c - L2 * L2) / (2.0 * L1 * dist_c), -1.0, 1.0)
    alpha = math.acos(cos_alpha)

    sign = +1.0 if side == 'Left' else -1.0
    pole = mathutils.Vector((sign * 0.035, -1.0, 0.0)).normalized()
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

    hips_pb = arm.pose.bones['mixamorig:Hips']
    R_parent_world = (arm.matrix_world.to_3x3() @ hips_pb.matrix.to_3x3() @ hips_pb.bone.matrix_local.to_3x3().inverted())

    bm_up = up_pb.bone.matrix_local.to_3x3()
    up_pb.rotation_mode = 'QUATERNION'
    up_pb.rotation_quaternion = (bm_up.inverted() @ R_parent_world.inverted() @ R_up_world @ bm_up).to_quaternion()

    bm_leg = leg_pb.bone.matrix_local.to_3x3()
    leg_pb.rotation_mode = 'QUATERNION'
    leg_pb.rotation_quaternion = (bm_leg.inverted() @ R_up_world.inverted() @ R_leg_world @ bm_leg).to_quaternion()

    R_foot_world = (
        mathutils.Matrix.Rotation(math.radians(-sign * toe_out_deg), 3, 'Z')
        @ mathutils.Matrix.Rotation(math.radians(-foot_world_deg), 3, 'X')
    )
    bm_foot = foot_pb.bone.matrix_local.to_3x3()
    foot_pb.rotation_mode = 'QUATERNION'
    foot_pb.rotation_quaternion = (bm_foot.inverted() @ R_leg_world.inverted() @ R_foot_world @ bm_foot).to_quaternion()

    if toe_pb and abs(toe_pitch) > 1e-4:
        world_rot_to_pose(toe_pb, [((1, 0, 0), -toe_pitch)])


def pose_wings(arm, sweep_back_deg=12.0, lift_deg=0.0, tip_sweep_deg=0.0, tip_fold_deg=0.0):
    """
    2-bone articulated feathered archangel wingbeat (`Wing.L/R` -> `WingTip.L/R`):
    - Inner `Wing`: broad regal wingspan strictly BEHIND torso (`sweep_back` in [5, 26] deg, never
      collapsing into thin blades behind her spine!) with true avian UP-arch lift (`lift` in [-3.5, +28] deg,
      never scissoring down into her legs!).
    - Outer `WingTip`: true phase-lagged primary-feather follow-through — drapes softly downward (`+tip_fold`)
      during upstroke recovery, then flares WIDE & UPWARD (`-tip_fold`) catching the wind on power downstroke!
    """
    if 'Wing.L' not in arm.pose.bones:
        return
    sb = clamp(sweep_back_deg, 5.0, 26.0)
    ld = clamp(lift_deg, -3.5, 28.0)
    world_rot_to_pose(arm.pose.bones['Wing.L'], [((0, 0, 1), +sb), ((0, 1, 0), -ld)])
    world_rot_to_pose(arm.pose.bones['Wing.R'], [((0, 0, 1), -sb), ((0, 1, 0), +ld)])
    if 'WingTip.L' in arm.pose.bones:
        world_rot_to_pose(arm.pose.bones['WingTip.L'], [((0, 0, 1), +tip_sweep_deg), ((0, 1, 0), +tip_fold_deg)])
        world_rot_to_pose(arm.pose.bones['WingTip.R'], [((0, 0, 1), -tip_sweep_deg), ((0, 1, 0), -tip_fold_deg)])


def pose_fox_tail(arm, wag_deg=0.0, bob_deg=0.0, tip_lag_deg=0.0):
    t1 = arm.pose.bones.get('Tail.001')
    t2 = arm.pose.bones.get('Tail.002')
    if not t1 or not t2:
        return
    world_rot_to_pose(t1, [((0, 0, 1), wag_deg), ((1, 0, 0), bob_deg)])
    world_rot_to_pose(t2, [((0, 0, 1), wag_deg * 0.7 + tip_lag_deg), ((1, 0, 0), bob_deg * 0.6)])


def pose_ribbons(arm, trail_back_deg=4.0, sway_l_deg=0.0, sway_r_deg=0.0):
    """Soft phase-lagged silk flow on foxgirl's crimson side obi ribbons (always clear of calves/ankles!)."""
    rl = arm.pose.bones.get('Ribbon.L')
    rr = arm.pose.bones.get('Ribbon.R')
    if not rl or not rr:
        return
    # Positive +X rotation moves -Z (downward ribbon) toward +Y (trailing gracefully backward!)
    world_rot_to_pose(rl, [((1, 0, 0), trail_back_deg + sway_l_deg), ((0, 1, 0),  1.5)])
    world_rot_to_pose(rr, [((1, 0, 0), trail_back_deg + sway_r_deg), ((0, 1, 0), -1.5)])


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
                pb.location.copy() if pb.name == 'mixamorig:Hips' else None,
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
    hip_rest_l   = arm.data.bones['mixamorig:LeftUpLeg'].head_local
    knee_rest_l  = arm.data.bones['mixamorig:LeftLeg'].head_local
    ankle_rest_l = arm.data.bones['mixamorig:LeftFoot'].head_local
    L_leg_total  = (knee_rest_l - hip_rest_l).length + (ankle_rest_l - knee_rest_l).length
    hip_y_rest   = hip_rest_l.y
    ankle_y_rest = ankle_rest_l.y
    ankle_z_flat = ankle_rest_l.z

    is_angel = (MODE == 'angelic')
    if is_angel:
        pivot_y_rest = -0.155
        pivot_z_rest = 0.018
        stance_x = 0.064
        toe_out = 3.0
        arm_drop_idle = 67.0
        arm_drop_walk = 68.0
        stride_walk   = 0.84
        stride_coast  = 0.88
        lift_h        = 0.036
        peel_max      = 16.0
        contact_deg   = 4.5
        use_toe_flex  = True
    else:
        pivot_y_rest = -0.032
        pivot_z_rest = 0.002
        stance_x = 0.068
        toe_out = 2.0
        arm_drop_idle = 62.0
        arm_drop_walk = 62.0
        stride_walk   = 0.68
        stride_coast  = 0.72
        lift_h        = 0.028
        peel_max      = 9.0
        contact_deg   = 2.2
        use_toe_flex  = False

    dy_ab = ankle_y_rest - pivot_y_rest
    dz_ab = ankle_z_flat - pivot_z_rest
    print(f"{MODE} graceful leg geom: L_leg={L_leg_total:.4f} hip_y={hip_y_rest:+.4f} ankle=({ankle_y_rest:+.4f},{ankle_z_flat:.4f}) dy_ab={dy_ab:.4f} dz_ab={dz_ab:.4f}")

    # 1. Idle (48f = 2.0s)
    def pose_idle(t):
        ang = 2.0 * math.pi * t
        breath = math.sin(ang)
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'],
                          [((0, 0, 1), 2.2 * breath), ((0, 1, 0), 1.0 * breath)],
                          loc_world=(0.007 * breath, 0.0, -0.004 + 0.003 * breath))
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0), -0.8 + 0.8 * breath)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), -1.0 + 1.0 * breath)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -0.8 + 0.8 * breath)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0),  0.6 - 0.8 * breath), ((0, 0, 1), 3.0 * breath)])
        set_graceful_arm(arm, 'Left',  drop_deg=arm_drop_idle - 1.5 * breath, fwd_deg=-2.0 + 1.5 * breath, elbow_deg=17.0 + 2.0 * breath, in_deg=8.0, hand_in_deg=14.0, sleeve_sway_deg=2.0 * breath)
        set_graceful_arm(arm, 'Right', drop_deg=arm_drop_idle + 1.5 * breath, fwd_deg=-2.0 - 1.5 * breath, elbow_deg=17.0 - 2.0 * breath, in_deg=8.0, hand_in_deg=14.0, sleeve_sway_deg=-2.0 * breath)
        pose_wings(arm,
                   sweep_back_deg=11.0 + 1.8 * breath,
                   lift_deg=2.0 + 1.5 * breath,
                   tip_sweep_deg=1.8 * math.sin(ang - 0.7),
                   tip_fold_deg=1.4 * math.sin(ang - 0.7))
        pose_fox_tail(arm, wag_deg=7.5 * breath, bob_deg=3.0 * math.sin(2.0 * ang), tip_lag_deg=5.0 * math.cos(ang))
        pose_ribbons(arm, trail_back_deg=4.0, sway_l_deg=1.5 * breath, sway_r_deg=-1.5 * breath)
        solve_two_bone_leg_ik(arm, 'Left',  (+stance_x + 0.012, ankle_y_rest - 0.010, ankle_z_flat), 0.0, 0.0, toe_out)
        solve_two_bone_leg_ik(arm, 'Right', (-stance_x - 0.012, ankle_y_rest + 0.012, ankle_z_flat), 0.0, 0.0, toe_out)

    # 2. Walk & CoastWalk: True Biomechanical Early-Peak Runway Glide-Walk!
    #    - Peak knee flexion & lift happens at mid-swing (s=0.35..0.45 -> u=0.68..0.73 = Frames 3 & 7),
    #    - By terminal swing (s=0.75 -> u=0.875 = Frames 4 & 8), knee descends smoothly and shin reaches
    #      gracefully forward (+3..+6 deg ahead of knee, flexion ~17-20 deg) for a silky touch-down (ZERO stair-step!).
    def make_walk_pose(stride_len):
        y_center = ankle_y_rest
        y_piv_start = y_center - dy_ab - 0.25 * stride_len
        V = stride_len

        def leg_target(side, u):
            sign = +1.0 if side == 'Left' else -1.0
            u = u % 1.0
            if u <= 0.50:
                y_piv = y_piv_start + V * u
                if u < 0.09:
                    s0 = smoothstep(0.0, 0.09, u)
                    wfoot = contact_deg * (1.0 - s0)
                    ankle_y = y_piv + dy_ab
                    ankle_z = ankle_z_flat + 0.002 * (1.0 - s0)
                    tp = 0.0
                elif u < 0.33:
                    wfoot = 0.0
                    ankle_y = y_piv + dy_ab
                    ankle_z = ankle_z_flat
                    tp = 0.0
                else:
                    # Progressive silky heel unweighting starting subtly at u=0.33 (3-4 deg by u=0.375 -> full peel at u=0.50)
                    s_peel = smoothstep(0.33, 0.50, u)
                    peel_deg = peel_max * (s_peel ** 1.15)
                    wfoot = -peel_deg
                    rad = math.radians(peel_deg)
                    ankle_y = y_piv + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    ankle_z = pivot_z_rest + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                    tp = peel_deg if use_toe_flex else 0.0
                return (sign * stance_x, ankle_y, ankle_z), wfoot, tp
            else:
                rad_end = math.radians(peel_max)
                y_piv_end = y_piv_start + V * 0.50
                y0 = y_piv_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = pivot_z_rest + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)
                y1 = y_piv_start + dy_ab
                z1 = ankle_z_flat + 0.002

                s = (u - 0.50) / 0.50
                # Advance forward cleanly through mid-swing (s^0.78) so by s=0.75 (u=0.875) the shin is ALREADY
                # reaching smoothly forward ahead of the knee (zero late stair-step drop or snap!)
                sy = smoothstep(0.0, 1.0, s ** 0.78)
                ankle_y = y0 + (y1 - y0) * sy
                # Early-peaked airy arc: peaks around s=0.36 (u=0.68), already 65% descended by s=0.75 (u=0.875)!
                lift = (math.sin(math.pi * (s ** 0.65))) ** 1.45
                z_base = z0 + (z1 - z0) * smoothstep(0.0, 0.85, s)
                ankle_z = z_base + lift_h * lift

                if s < 0.25:
                    wfoot = -peel_max - 1.5 * smoothstep(0.0, 0.25, s)
                    tp = (peel_max * (1.0 - smoothstep(0.0, 0.22, s))) if use_toe_flex else 0.0
                elif s < 0.72:
                    wfoot = (-peel_max - 1.5) + (peel_max + 0.5) * smoothstep(0.25, 0.72, s)
                    tp = 0.0
                else:
                    wfoot = -1.0 + (contact_deg + 1.0) * smoothstep(0.72, 1.0, s)
                    tp = 0.0
                return (sign * (stance_x + 0.008 * math.sin(math.pi * s)), ankle_y, ankle_z), wfoot, tp

        def pose_walk(t):
            ang = 2.0 * math.pi * t
            c = math.cos(ang)
            s = math.sin(ang)

            # Tall poised mid-stance (11-14 deg graceful knee) + silky 1.6cm floating glide!
            bounce = (-0.010 - 0.008 * math.cos(2.0 * ang)) if is_angel else (-0.009 - 0.007 * math.cos(2.0 * ang))
            yaw_h  = -5.2 if is_angel else -4.6
            roll_h = -2.2 if is_angel else -1.8
            sway_x = 0.013 if is_angel else 0.010

            world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [
                ((0, 0, 1), yaw_h * c),
                ((0, 1, 0), roll_h * s),
            ], loc_world=(sway_x * s, 0.0, bounce))

            targets = {
                'Left':  leg_target('Left',  t),
                'Right': leg_target('Right', (t + 0.5) % 1.0),
            }
            bpy.context.view_layer.update()
            max_z_drop = 0.0
            for sp, u_s in (('Left', t % 1.0), ('Right', (t + 0.5) % 1.0)):
                if u_s <= 0.50:
                    tgt = targets[sp][0]
                    hip_w = arm.matrix_world @ arm.pose.bones[f'mixamorig:{sp}UpLeg'].head
                    horiz = math.hypot(tgt[0] - hip_w.x, tgt[1] - hip_w.y)
                    safe_reach = L_leg_total * 0.995
                    max_dz = math.sqrt(max(0.01, safe_reach * safe_reach - horiz * horiz))
                    z_limit = tgt[2] + max_dz
                    if hip_w.z > z_limit:
                        max_z_drop = min(max_z_drop, z_limit - hip_w.z)
            if max_z_drop < -1e-5:
                world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [
                    ((0, 0, 1), yaw_h * c),
                    ((0, 1, 0), roll_h * s),
                ], loc_world=(sway_x * s, 0.0, bounce + max_z_drop))

            world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0),  0.5), ((0, 0, 1),  2.6 * c), ((0, 1, 0), 1.0 * s)])
            world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), -1.2), ((0, 0, 1),  2.8 * c), ((0, 1, 0), 0.7 * s)])
            world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -1.0), ((0, 0, 1),  2.0 * c)])
            world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0),  0.6), ((0, 0, 1), -2.4 * c), ((0, 1, 0), 0.9 * s)])

            # Graceful feminine arm flow with soft 18-26 deg elbows & relaxed inward wrists
            c_lag = math.cos(ang - 0.65)
            arm_sw = (10.5 if is_angel else 9.0) * c
            set_graceful_arm(arm, 'Left',  drop_deg=arm_drop_walk, fwd_deg=-4.0 - arm_sw, elbow_deg=18.0 + 10.0 * max(0.0, -c_lag), in_deg=9.0, hand_in_deg=14.0, sleeve_sway_deg=-4.0 - 7.0 * c_lag)
            set_graceful_arm(arm, 'Right', drop_deg=arm_drop_walk, fwd_deg=-4.0 + arm_sw, elbow_deg=18.0 + 10.0 * max(0.0,  c_lag), in_deg=9.0, hand_in_deg=14.0, sleeve_sway_deg=-4.0 + 7.0 * c_lag)
            # Calm, regal feathered poise while walking (ultra-gentle 1x/stride breathing even at 1.47x coast rate!)
            pose_wings(arm,
                       sweep_back_deg=12.5 + 1.8 * math.cos(ang),
                       lift_deg=2.0 + 1.2 * math.sin(ang),
                       tip_sweep_deg=2.0 * math.cos(ang - 0.9),
                       tip_fold_deg=1.6 * math.sin(ang - 0.9))
            pose_fox_tail(arm, wag_deg=10.0 * s, bob_deg=4.5 * math.sin(2.0 * ang), tip_lag_deg=-8.0 * c)
            # Soft phase-lagged trailing silk flow on crimson side ribbons (clear of calves & ankles!)
            pose_ribbons(arm, trail_back_deg=6.0, sway_l_deg=4.0 * math.sin(ang - 0.8), sway_r_deg=-4.0 * math.sin(ang - 0.8))

            for sp in ('Left', 'Right'):
                tgt, wfoot, tp = targets[sp]
                solve_two_bone_leg_ik(arm, sp, tgt, foot_world_deg=wfoot, toe_pitch=tp, toe_out_deg=toe_out)
        return pose_walk

    # 3. Run:
    #    - Angelic Valkyrie (32f = 1.333s): Iconic Slow-Motion Celestial Hover-Glide!
    #      True avian UP-and-WIDE 2-bone archangel wingbeat (broad radiant silhouette from EVERY angle,
    #      draping outer feathers on upstroke & flaring wide under air pressure on power downstroke!).
    def pose_run_angelic(t):
        ang = 2.0 * math.pi * t
        s = math.sin(ang)
        c = math.cos(ang)
        # Synchronized celestial lift: body rises gently through power downstroke (t=0.35..0.75)!
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [
            ((1, 0, 0), 15.0 + 1.4 * s),
            ((0, 0, 1), 2.2 * c),
            ((0, 1, 0), 1.5 * c),
        ], loc_world=(0.0, 0.0, 0.20 - 0.034 * math.sin(ang - 0.40)))
        # Noble lifted chest S-arch keeping her gaze & halo proud forward!
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0), -2.5)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), -5.0)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -5.5)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0), -2.5), ((0, 1, 0), 1.8 * c)])
        # Regal swept-back celestial flight arms (clear of chest & wings, soft elbows, curled hands!)
        set_graceful_arm(arm, 'Left',  drop_deg=48.0 - 3.0 * s, fwd_deg=-28.0 + 4.0 * c, elbow_deg=26.0 + 3.0 * c, in_deg=4.0, hand_in_deg=16.0)
        set_graceful_arm(arm, 'Right', drop_deg=48.0 - 3.0 * s, fwd_deg=-28.0 - 4.0 * c, elbow_deg=26.0 - 3.0 * c, in_deg=4.0, hand_in_deg=16.0)
        # True 2-bone avian archangel cruising stroke (lift -1.5..+21.5 deg, broad 10..20 deg sweep, flexing primary tips!):
        pose_wings(arm,
                   sweep_back_deg=15.0 - 5.0 * math.sin(ang - 0.45),
                   lift_deg=10.0 + 11.5 * s,
                   tip_sweep_deg=5.5 * c,
                   tip_fold_deg=11.0 * c)
        # Iconic staggered trailing angelic flight legs (graceful curved Left knee, extended trailing Right leg!)
        set_leg_fk(arm, 'Left',  thigh_fwd=  8.0 + 3.0 * s, knee_bend=34.0 + 4.0 * s, foot_pitch=-26.0, splay=-1.2)
        set_leg_fk(arm, 'Right', thigh_fwd=-14.0 - 3.0 * s, knee_bend=16.0 - 3.0 * s, foot_pitch=-28.0, splay= 1.2)

    #    - Anime Fox Girl (16f = 0.6667s, capped at 1.35x in pet-model.ts -> crisp nimble ~240 spm anime sprint!):
    #      True Athletic Genshin-Style Shrine-Maiden Sprint (ZERO fast-walk gliding, ZERO ice-skating slide!):
    #      - Short springy stance (RUN_STANCE = 0.27 -> 46% TRUE AIRBORNE FLIGHT PHASE with both geta clearly off ground!)
    #      - True 7.2cm vertical running bounce (-4.4cm mid-stance compression -> +2.8cm airborne flight apex!)
    #      - Iconic anime rear heel kick-up (+21cm high behind skirt, ~86 deg folded rear knee) + smooth wheel-like
    #        recovery & clean athletic forward knee drive (zero awkward 85-deg vertical front march!)
    #      - Dynamic ~18 deg forward sprint lean, brisk 74-90 deg bent athletic runner arms with world-gravity
    #        wind-streaming furisode sleeves, billowing crimson ribbons, and bouncy streaming fox tail!
    FOXGIRL_RUN_STRIDE = 1.62

    def pose_run_foxgirl(t):
        ang = 2.0 * math.pi * t
        c = math.cos(ang)
        s = math.sin(ang)
        # Smooth, buoyant 4.5cm athletic running spring: poised ~28 deg mid-stance compression (u=0.125/0.625 -> -3.0cm),
        # soaring cleanly to airborne flight apex (u=0.375/0.875 -> +1.4cm) with ZERO IK lockout!
        dz_pelvis = -0.008 - 0.022 * math.sin(2.0 * ang)
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [
            ((1, 0, 0), 16.5 + 2.0 * math.sin(2.0 * ang)),
            ((0, 0, 1), -12.0 * c),
            ((0, 1, 0), -3.2 * s),
        ], loc_world=(0.012 * s, 0.0, dz_pelvis))

        RUN_STANCE = 0.27
        y_piv_0 = ankle_y_rest - dy_ab - 0.105 * FOXGIRL_RUN_STRIDE
        PEEL_RUN = 14.0

        def run_leg_target(sp, u):
            sign = +1.0 if sp == 'Left' else -1.0
            u = u % 1.0
            if u <= RUN_STANCE:
                y_piv = y_piv_0 + FOXGIRL_RUN_STRIDE * u
                if u < 0.06:
                    s0 = smoothstep(0.0, 0.06, u)
                    wfoot = 4.0 * (1.0 - s0)
                    ay = y_piv + dy_ab
                    az = ankle_z_flat + 0.002 * (1.0 - s0)
                elif u < 0.16:
                    wfoot = 0.0
                    ay = y_piv + dy_ab
                    az = ankle_z_flat
                else:
                    sp_peel = smoothstep(0.16, RUN_STANCE, u)
                    peel = PEEL_RUN * sp_peel
                    wfoot = -peel
                    rad = math.radians(peel)
                    ay = y_piv + dy_ab * math.cos(rad) - dz_ab * math.sin(rad)
                    az = pivot_z_rest + dy_ab * math.sin(rad) + dz_ab * math.cos(rad)
                return (sign * stance_x, ay, az), wfoot
            else:
                rad_end = math.radians(PEEL_RUN)
                y_piv_end = y_piv_0 + FOXGIRL_RUN_STRIDE * RUN_STANCE
                y0 = y_piv_end + dy_ab * math.cos(rad_end) - dz_ab * math.sin(rad_end)
                z0 = pivot_z_rest + dy_ab * math.sin(rad_end) + dz_ab * math.cos(rad_end)
                y1 = y_piv_0 + dy_ab
                z1 = ankle_z_flat + 0.002

                sf = (u - RUN_STANCE) / (1.0 - RUN_STANCE)
                # True wide-scissor circular anime running wheel (ZERO stacked thighs, ZERO 92-deg crush, ZERO IK lockout!):
                #  - Early swing (sf 0..0.38): foot trails FAR BACK (+33cm behind hip!) with lively +16cm rear heel kick
                #    so rear thigh stays cleanly BEHIND vertical (~65 deg rounded rear knee — iconic wide scissor!)
                #  - Mid swing (sf 0.45..0.72): gathers smoothly beneath hip into clean rounded ~54-58 deg forward drive
                #  - Airborne flight reach (sf=0.829 / u=0.875): holds +7.0cm airborne height -> 92% max leg reach = springy 25 deg knee!
                sy = smoothstep(0.0, 1.0, sf ** 1.48)
                back_trail = 0.175 * math.sin(math.pi * sf) * ((1.0 - sf) ** 1.08)
                ay = y0 + (y1 - y0) * sy + back_trail
                lift = (math.sin(math.pi * (sf ** 0.64))) ** 1.35 * 0.136 + 0.032 * math.sin(math.pi * smoothstep(0.60, 1.0, sf))
                z_base = z0 + (z1 - z0) * smoothstep(0.0, 0.92, sf)
                az = z_base + lift
                if sf < 0.34:
                    wfoot = -PEEL_RUN - 18.0 * smoothstep(0.0, 0.34, sf)
                elif sf < 0.78:
                    wfoot = (-PEEL_RUN - 18.0) + (PEEL_RUN + 16.0) * smoothstep(0.34, 0.78, sf)
                else:
                    wfoot = -2.0 + 6.0 * smoothstep(0.78, 1.0, sf)
                return (sign * (stance_x + 0.006 * math.sin(math.pi * sf)), ay, az), wfoot

        run_targets = {
            'Left':  run_leg_target('Left', t),
            'Right': run_leg_target('Right', (t + 0.5) % 1.0),
        }
        bpy.context.view_layer.update()
        max_z_drop = 0.0
        for sp, u_s in (('Left', t % 1.0), ('Right', (t + 0.5) % 1.0)):
            if u_s <= RUN_STANCE:
                tgt = run_targets[sp][0]
                hip_w = arm.matrix_world @ arm.pose.bones[f'mixamorig:{sp}UpLeg'].head
                horiz = math.hypot(tgt[0] - hip_w.x, tgt[1] - hip_w.y)
                safe_reach = L_leg_total * 0.992
                max_dz = math.sqrt(max(0.01, safe_reach * safe_reach - horiz * horiz))
                z_limit = tgt[2] + max_dz
                if hip_w.z > z_limit:
                    max_z_drop = min(max_z_drop, z_limit - hip_w.z)
        if max_z_drop < -1e-5:
            world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [
                ((1, 0, 0), 16.5 + 2.0 * math.sin(2.0 * ang)),
                ((0, 0, 1), -12.0 * c),
                ((0, 1, 0), -3.2 * s),
            ], loc_world=(0.012 * s, 0.0, dz_pelvis + max_z_drop))

        world_rot_to_pose(arm.pose.bones['mixamorig:Spine'],  [((1, 0, 0),  2.5), ((0, 0, 1),  5.5 * c)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0),  0.5), ((0, 0, 1),  6.5 * c)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -1.5), ((0, 0, 1),  4.5 * c)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0), -14.5), ((0, 0, 1), -6.0 * c)])

        # Sleek tucked Genshin shrine-maiden runner arms (drop 66 deg close to waist, 48..60 deg bent elbows,
        # fwd -36..+4 deg) + wrist-tracking Sleeve.L/R (+11 deg forward under forward wrist, -24 deg back on trailing arm
        # -> ZERO diagonal red clothesline stretch & ZERO outward sleeve flare in back-3/4 view!)
        c_lag = math.cos(ang - 0.35)
        arm_sw = 20.0 * c
        set_graceful_arm(arm, 'Left',  drop_deg=66.0, fwd_deg=-16.0 - arm_sw, elbow_deg=48.0 + 12.0 * max(0.0, -c_lag), in_deg=16.0, hand_in_deg=14.0, sleeve_sway_deg=-6.0 - 18.0 * c_lag)
        set_graceful_arm(arm, 'Right', drop_deg=66.0, fwd_deg=-16.0 + arm_sw, elbow_deg=48.0 + 12.0 * max(0.0,  c_lag), in_deg=16.0, hand_in_deg=14.0, sleeve_sway_deg=-6.0 + 18.0 * c_lag)
        pose_fox_tail(arm, wag_deg=16.0 * s, bob_deg=20.0 + 9.0 * math.sin(2.0 * ang - 0.5), tip_lag_deg=-14.0 * c)
        pose_ribbons(arm, trail_back_deg=32.0 + 5.0 * math.sin(2.0 * ang - 0.6), sway_l_deg=7.0 * c, sway_r_deg=-7.0 * c)

        for sp in ('Left', 'Right'):
            tgt, wfoot = run_targets[sp]
            solve_two_bone_leg_ik(arm, sp, tgt, foot_world_deg=wfoot, toe_out_deg=toe_out)

    # 4. JumpStart (8f), JumpAir (32f angelic / 16f foxgirl), JumpLand (8f)
    def pose_jump_start(t):
        crouch = math.sin(math.pi * min(1.0, t * 1.5)) if t < 0.55 else 0.0
        launch = smoothstep(0.45, 1.0, t)
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [((1, 0, 0), 6.0 * crouch - 2.0 * launch)],
                          loc_world=(0.0, 0.0, -0.075 * crouch + 0.08 * launch))
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), 5.0 * crouch - 3.0 * launch)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0), -6.0 * crouch)])
        set_graceful_arm(arm, 'Left',  drop_deg=arm_drop_walk - 14.0 * launch, fwd_deg=-10.0 * crouch - 10.0 * launch, elbow_deg=24.0, in_deg=8.0, hand_in_deg=14.0, sleeve_sway_deg=-10.0 * launch)
        set_graceful_arm(arm, 'Right', drop_deg=arm_drop_walk - 14.0 * launch, fwd_deg=-10.0 * crouch - 10.0 * launch, elbow_deg=24.0, in_deg=8.0, hand_in_deg=14.0, sleeve_sway_deg=-10.0 * launch)
        pose_wings(arm, sweep_back_deg=12.0 + 6.0 * launch, lift_deg=2.0 + 18.0 * launch, tip_sweep_deg=6.0 * launch, tip_fold_deg=10.0 * launch)
        pose_fox_tail(arm, wag_deg=0.0, bob_deg=-8.0 * crouch + 12.0 * launch)
        pose_ribbons(arm, trail_back_deg=6.0 + 14.0 * launch)
        if launch < 0.15:
            solve_two_bone_leg_ik(arm, 'Left',  (+stance_x, ankle_y_rest, ankle_z_flat), 0.0, 0.0, toe_out)
            solve_two_bone_leg_ik(arm, 'Right', (-stance_x, ankle_y_rest, ankle_z_flat), 0.0, 0.0, toe_out)
        else:
            set_leg_fk(arm, 'Left',  thigh_fwd=10.0 * launch, knee_bend=26.0 * launch, foot_pitch=(-20.0 if is_angel else -8.0) * launch)
            set_leg_fk(arm, 'Right', thigh_fwd=-8.0 * launch, knee_bend=14.0 * launch, foot_pitch=(-20.0 if is_angel else -8.0) * launch)

    def pose_jump_air(t):
        ang = 2.0 * math.pi * t
        s = math.sin(ang)
        c = math.cos(ang)
        # Grand, buoyant 32-frame (1.333s) archangel flight cycle (plays at 1.10x climbing = 1.21s/beat, 0.58x gliding = 2.30s/beat!)
        # Synchronized celestial lift: rises gently through the power downstroke!
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [((1, 0, 0), 10.0 + 1.8 * s)], loc_world=(0.0, 0.0, 0.16 - 0.042 * math.sin(ang - 0.40)))
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), -4.5)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine2'], [((1, 0, 0), -4.5)])
        set_graceful_arm(arm, 'Left',  drop_deg=48.0 - 4.0 * s, fwd_deg=-20.0 + 4.0 * c, elbow_deg=26.0, in_deg=5.0, hand_in_deg=16.0, sleeve_sway_deg=-18.0)
        set_graceful_arm(arm, 'Right', drop_deg=48.0 - 4.0 * s, fwd_deg=-20.0 - 4.0 * c, elbow_deg=26.0, in_deg=5.0, hand_in_deg=16.0, sleeve_sway_deg=-18.0)
        # True majestic 2-bone avian archangel wingbeat:
        #   - Upstroke (c>0): inner arch lifts HIGH & WIDE (-3 -> +26 deg) while outer primary feathers drape softly (+13.5 deg)
        #   - Apex (s=+1): towering radiant archangel silhouette wide open above her halo!
        #   - Power Downstroke (c<0): inner wings sweep powerfully down (+26 -> -3 deg) while outer feathers flare WIDE & UP (-13.5 deg) catching the air!
        pose_wings(arm,
                   sweep_back_deg=13.5 - 6.0 * math.sin(ang - 0.45),
                   lift_deg=11.5 + 14.5 * s,
                   tip_sweep_deg=6.5 * c,
                   tip_fold_deg=13.5 * c)
        pose_fox_tail(arm, wag_deg=10.0 * s, bob_deg=12.0 + 5.0 * c)
        pose_ribbons(arm, trail_back_deg=18.0 + 4.0 * s)
        fp = -24.0 if is_angel else -10.0
        set_leg_fk(arm, 'Left',  thigh_fwd=10.0 + 3.5 * s, knee_bend=34.0, foot_pitch=fp, splay=-0.8)
        set_leg_fk(arm, 'Right', thigh_fwd=-11.0 - 3.5 * s, knee_bend=16.0, foot_pitch=fp, splay= 0.8)

    def pose_jump_land(t):
        impact = math.sin(math.pi * t)
        world_rot_to_pose(arm.pose.bones['mixamorig:Hips'], [((1, 0, 0), 4.5 * impact)], loc_world=(0.0, 0.0, -0.008 - 0.065 * impact))
        world_rot_to_pose(arm.pose.bones['mixamorig:Spine1'], [((1, 0, 0), 4.0 * impact)])
        world_rot_to_pose(arm.pose.bones['mixamorig:Head'],   [((1, 0, 0), -4.0 * impact)])
        set_graceful_arm(arm, 'Left',  drop_deg=arm_drop_walk - 10.0 * impact, fwd_deg=-4.0, elbow_deg=18.0 + 10.0 * impact, in_deg=8.0, hand_in_deg=14.0, sleeve_sway_deg=6.0 * impact)
        set_graceful_arm(arm, 'Right', drop_deg=arm_drop_walk - 10.0 * impact, fwd_deg=-4.0, elbow_deg=18.0 + 10.0 * impact, in_deg=8.0, hand_in_deg=14.0, sleeve_sway_deg=6.0 * impact)
        pose_wings(arm, sweep_back_deg=12.0 + 12.0 * impact, lift_deg=6.0 * impact, tip_sweep_deg=8.0 * impact, tip_fold_deg=5.0 * impact)
        pose_fox_tail(arm, wag_deg=0.0, bob_deg=-6.0 * impact)
        pose_ribbons(arm, trail_back_deg=6.0 + 6.0 * impact)
        solve_two_bone_leg_ik(arm, 'Left',  (+stance_x, ankle_y_rest - 0.008, ankle_z_flat), 0.0, 0.0, toe_out)
        solve_two_bone_leg_ik(arm, 'Right', (-stance_x, ankle_y_rest + 0.010, ankle_z_flat), 0.0, 0.0, toe_out)

    create_action(arm, "Idle",      48, pose_idle)
    create_action(arm, "Walk",      24, make_walk_pose(stride_walk))
    create_action(arm, "CoastWalk", 22, make_walk_pose(stride_coast))
    if is_angel:
        create_action(arm, "Run",   32, pose_run_angelic)
    else:
        create_action(arm, "Run",   16, pose_run_foxgirl)
    create_action(arm, "JumpStart",  8, pose_jump_start)
    create_action(arm, "JumpAir",   32 if is_angel else 16, pose_jump_air)
    create_action(arm, "JumpLand",   8, pose_jump_land)

    arm.animation_data.use_nla = True
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False

    return {'Walk': stride_walk, 'CoastWalk': stride_coast, 'Run': 2.85 if is_angel else FOXGIRL_RUN_STRIDE}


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
        'rigFamily': f'mixamo-{MODE}',
        'preserveIK': True,
        'coastWalkRate': 1.12 if MODE == 'angelic' else 1.16,
        'coastRunRate': 1.12 if MODE == 'angelic' else 1.18,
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
    weld_and_build_clean_rig(arm, mesh)
    optimize_mesh_and_materials(mesh)
    stride_map = build_animations(arm)
    export_glb(out_glb, stride_map)


if __name__ == "__main__":
    main()
