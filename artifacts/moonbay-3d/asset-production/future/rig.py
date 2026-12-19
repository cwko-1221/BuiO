"""blender -b --factory-startup -P rig.py -- <work dir> <mech-red|mech-blue> [check dir]

A skeleton of seventeen bones, armour plates bound rigidly to it with a narrow blend at each joint, and two clips:
Idle (aboard, engines running) and Walk (one cycle; a planted foot moves back at one steady speed, so that in the game
it stays where it was put down). Everything is in body heights: the game scales the robot to its size.
"""
import math
import sys
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
work, name = Path(args[0]).resolve(), args[1]
bpy.ops.wm.open_mainfile(filepath=str(work / f"{name}.blend"))
scene = bpy.context.scene
mesh = next(o for o in scene.objects if o.type == "MESH")
for o in [o for o in scene.objects if o != mesh]:
    bpy.data.objects.remove(o)
# The skin the red robot came with tells its plates apart better than any plane could.
MIXAMO = {"Hips": "hips", "Spine": "spine", "Spine1": "spine", "Spine2": "chest", "Neck": "chest", "Head": "head", "Shoulder": "chest", "Arm": "arm", "ForeArm": "forearm",
          "UpLeg": "thigh", "Leg": "shin", "Foot": "foot", "ToeBase": "foot"}
came = {}
for g in mesh.vertex_groups:
    n = g.name.split(":")[-1]
    s = "L" if n.startswith("Left") else "R" if n.startswith("Right") else ""
    n = n.removeprefix("Left").removeprefix("Right")
    k = MIXAMO.get(n, "hand" if n.startswith("Hand") else None)
    came[g.index] = k + "." + s if s and k != "chest" else k
skin = [{} for _ in mesh.data.vertices]
for v in mesh.data.vertices:
    for g in v.groups:
        k = came.get(g.group)
        if k:
            skin[v.index][k] = skin[v.index].get(k, 0) + g.weight
mesh.vertex_groups.clear()
bpy.ops.object.select_all(action="DESELECT")
mesh.select_set(True)
bpy.context.view_layer.objects.active = mesh
FPS = 30
scene.render.fps = FPS

# ---- the bodies: joints (x to the robot's left, y backwards, z up)
if name == "mech-red":
    H = .877  # it stands this tall in its own file
    J = dict(hips=(0, 0, .482), spine=(0, 0, .56), chest=(0, 0, .64), neck=(0, -.02, .76), head=(0, -.06, .80), top=(0, -.06, .90),
             L=dict(hip=(.072, -.002, .47), knee=(.146, -.05, .290), ankle=(.196, -.005, .085), toe=(.22, -.09, .02),
                    shoulder=(.175, -.02, .69), elbow=(.275, -.02, .50), wrist=(.335, -.12, .385), tip=(.335, -.22, .27)),
             R=dict(hip=(-.068, -.002, .47), knee=(-.142, -.05, .290), ankle=(-.192, -.005, .085), toe=(-.21, -.09, .02),
                    shoulder=(-.17, -.02, .69), elbow=(-.27, -.02, .50), wrist=(-.315, -.09, .41), tip=(-.36, -.22, .26)))
else:
    H = 1.0
    J = dict(hips=(0, .07, .55), spine=(0, .08, .61), chest=(0, .08, .69), neck=(0, .01, .80), head=(0, -.01, .83), top=(0, -.01, .95),
             L=dict(hip=(.125, .09, .52), knee=(.215, .085, .325), ankle=(.235, .205, .090), toe=(.26, .08, .02),
                    shoulder=(.235, .05, .80), elbow=(.335, .055, .655), wrist=(.415, .03, .505), tip=(.36, -.14, .25)),
             R=dict(hip=(-.125, .06, .52), knee=(-.175, -.03, .345), ankle=(-.20, .015, .085), toe=(-.215, -.10, .02),
                    shoulder=(-.235, .05, .80), elbow=(-.24, .03, .635), wrist=(-.32, -.08, .585), tip=(-.34, -.42, .55)))

BONES = [("hips", None, J["hips"], J["spine"]), ("spine", "hips", J["spine"], J["chest"]), ("chest", "spine", J["chest"], J["neck"]), ("head", "chest", J["head"], J["top"])]
for s in "LR":
    j = J[s]
    BONES += [(f"thigh.{s}", "hips", j["hip"], j["knee"]), (f"shin.{s}", f"thigh.{s}", j["knee"], j["ankle"]), (f"foot.{s}", f"shin.{s}", j["ankle"], j["toe"]),
              (f"arm.{s}", "chest", j["shoulder"], j["elbow"]), (f"forearm.{s}", f"arm.{s}", j["elbow"], j["wrist"]), (f"hand.{s}", f"forearm.{s}", j["wrist"], j["tip"])]
ORDER = [b[0] for b in BONES]

arm = bpy.data.armatures.new("rig")
rig = bpy.data.objects.new("rig", arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
for label, parent, a, b in BONES:
    e = arm.edit_bones.new(label)
    e.head, e.tail, e.roll = a, b, 0
    if parent:
        e.parent = arm.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")

# ---- which plate belongs to which bone: cut across each joint, not by distance, since armour does not stretch
co = np.empty(len(mesh.data.vertices) * 3, np.float32)
mesh.data.vertices.foreach_get("co", co)
co = co.reshape(-1, 3)
x, y, z = co.T
owner = np.full(len(co), ORDER.index("chest"))


def give(where, label):
    owner[where] = ORDER.index(label)


def beyond(a, b, t=0.0):
    """On the far side of the plane through b, seen from a (t of the way further on)."""
    a, b = np.array(a), np.array(b)
    d = (b - a) / np.linalg.norm(b - a)
    return (co - (b + d * t)) @ d > 0


if name == "mech-blue":
    waist, belly, crotch = .545, .64, .40
    give(z < belly, "spine")
    give((z < waist + .02) & (np.abs(x) < .2), "hips")
    give((np.abs(x) < .062) & (z > .78) & (z < .94) & (y < .055), "head")
    leg = {"L": (x > .075 - .25 * np.clip(.50 - z, 0, .2)) & (z < .615) & (x < .31), "R": (x < -.075 + .25 * np.clip(.50 - z, 0, .2)) & (z < .615) & (x > -.31)}
    # The hip armour rises beside the waist; inside it is the belly.
    for s, k in (("L", 1), ("R", -1)):
        leg[s] &= ~((z > .53) & (x * k < .095))
    arms = {"L": (x > .205) & (z < .915) & ((z > .615) | (x > .31)), "R": (x < -.205) & (z < .915) & ((z > .615) | (x < -.29) | ((z > .44) & (y < -.06) & (x < -.2)))}
    sword = (x > .285) & (z < .47) & (y < .085) & ((z > .125) | (y < -.03)) | (x > .22) & (z < .30) & (y < -.085)
    arms["L"] |= sword
    # Near the ground there is nothing but the feet and the tip of the sword.
    arms["L"] &= (z > .20) | sword
    arms["R"] &= z > .20
    leg["L"] = (leg["L"] | (z < .20) & (x > .02)) & ~sword
    leg["R"] |= (z < .20) & (x < -.02)
    gun = (x < -.2) & (y < -.10) & (z > .42)
    arms["R"] |= gun
    leg["R"] &= ~gun
    # The missile pods and the back guns stand on the chest, not on the shoulders.
    back = (z > .895) | ((y > .135) & (z > .68)) | ((y > .19) & (z > .60))
    for s in "LR":
        arms[s] &= ~back
else:
    for i, parts in enumerate(skin):
        if parts:
            owner[i] = ORDER.index(max(parts, key=parts.get))
    # What rides on the shoulders and back stays with the chest.
    give((z > .74) & ~((np.abs(x) < .055) & (y < -.05) & (z < .88)), "chest")

for s in "LR" if name == "mech-blue" else "":
    j = J[s]
    for where, chain in ((leg[s], ("thigh", "shin", "foot")), (arms[s], ("arm", "forearm", "hand"))):
        a, b, c = (j["hip"], j["knee"], j["ankle"]) if chain[0] == "thigh" else (j["shoulder"], j["elbow"], j["wrist"])
        give(where, f"{chain[0]}.{s}")
        # The far side of a joint is cut halfway between the directions of its two bones.
        def cut(p, q, r, t=0.0):
            p, q, r = map(np.array, (p, q, r))
            d = (q - p) / np.linalg.norm(q - p) + (r - q) / np.linalg.norm(r - q)
            d /= np.linalg.norm(d)
            return (co - q) @ d > t
        give(where & cut(a, b, c), f"{chain[1]}.{s}")
        if chain[0] == "thigh":
            give(where & (z < c[2] + .012), f"foot.{s}")
        else:
            give(where & cut(a, b, c) & beyond(b, c), f"hand.{s}")
if name == "mech-blue":
    give(sword, "hand.L")
    give(gun, "forearm.R")
    give(arms["R"] & (owner == ORDER.index("hand.R")), "forearm.R")

# Stray scraps of a plate go with what surrounds them, then a narrow blend where two plates meet.
bm = bmesh.new()
bm.from_mesh(mesh.data)
bm.verts.ensure_lookup_table()
twin = {}
for v in bm.verts:
    twin.setdefault(tuple(round(c, 4) for c in v.co), []).append(v.index)
near = [[] for _ in bm.verts]
for group in twin.values():
    ring = {e.other_vert(bm.verts[i]).index for i in group for e in bm.verts[i].link_edges} | set(group)
    for i in group:
        near[i] = list(ring)
bm.free()
for _ in range(6):
    votes = np.zeros((len(co), len(ORDER)))
    for i, ring in enumerate(near):
        for k in ring:
            votes[i, owner[k]] += 1
        votes[i, owner[i]] += 1.2
    owner = votes.argmax(1)
weight = np.eye(len(ORDER))[owner]
for _ in range(3):
    weight = np.stack([weight[ring + [i, i]].mean(0) for i, ring in enumerate(near)])
weight[weight < .04] = 0
# Four at most, as the graphics card takes them.
kept = np.argsort(-weight, 1)[:, :4]
slim = np.zeros_like(weight)
np.put_along_axis(slim, kept, np.take_along_axis(weight, kept, 1), 1)
weight = slim / slim.sum(1, keepdims=True)
for k, label in enumerate(ORDER):
    g = mesh.vertex_groups.new(name=label)
    for i in np.nonzero(weight[:, k])[0]:
        g.add([int(i)], float(weight[i, k]), "REPLACE")
mesh.parent = rig
mesh.modifiers.new("rig", "ARMATURE").object = rig
print("SKIN", sum(not p for p in skin))
print("BOUND", {label: int((owner == k).sum()) for k, label in enumerate(ORDER)})

# ---- motion
REST = {b.name: b.matrix_local.copy() for b in arm.bones}
V = lambda p: Vector(p)


def turn(rx=0, ry=0, rz=0):
    return Matrix.Rotation(rz, 3, "Z") @ Matrix.Rotation(ry, 3, "Y") @ Matrix.Rotation(rx, 3, "X")


def frame(direction, side):
    d = direction.normalized()
    s = (side - d * side.dot(d)).normalized()
    return Matrix((s, d, s.cross(d))).transposed()


def leg_bend(hip, ankle, l1, l2, knee_hint):
    d = ankle - hip
    far = min(d.length, (l1 + l2) * .999)
    d.normalize()
    ankle = hip + d * far
    a = (l1 * l1 - l2 * l2 + far * far) / (2 * far)
    h = math.sqrt(max(0, l1 * l1 - a * a))
    out = (knee_hint - d * knee_hint.dot(d)).normalized()
    return hip + d * a + out * h, ankle


def pose(clip, t):
    """World turn R and place of every bone at phase t, from which the pose matrices follow."""
    tau = math.tau
    R, P = {}, {}
    walk = clip == "Walk"
    stride, duty, lift = .30 * H, .62, .085 * H
    width = {"L": abs(J["L"]["ankle"][0]) * .86, "R": abs(J["R"]["ankle"][0]) * .86}
    feet = {}
    for s, offset in (("L", 0.0), ("R", .5)):
        sgn = 1 if s == "L" else -1
        j = J[s]
        if walk:
            p = (t + offset) % 1
            if p < duty:
                k = p / duty
                dy, up = -stride / 2 + stride * k, 0.0
                pitch = -.16 * max(0, 1 - k / .12) + .50 * max(0, (k - .80) / .20) ** 1.6
                up = .030 * H * max(0, (k - .80) / .20) ** 1.6
            else:
                k = (p - duty) / (1 - duty)
                e = k * k * (3 - 2 * k)
                # Leaves the ground at the pace it was carried back at, hangs, then comes down hard.
                dy = stride / 2 - stride * e + stride * .10 * math.sin(tau * k) * -1
                up = lift * math.sin(math.pi * k ** .80) ** 1.1 + .030 * H * (1 - k) ** 3
                pitch = .50 * (1 - k) ** 2 - .16 * k ** 3 + .12 * math.sin(math.pi * k)
            feet[s] = (V((sgn * width[s], J["hips"][1] - .01 * H + dy, j["ankle"][2] + up)), pitch)
        else:
            feet[s] = (V(j["ankle"]), 0.0)
    if walk:
        # Weight falls on each foot as it lands, the body sinks, then is carried up over it.
        bob = -.020 * H - .016 * H * math.cos(2 * tau * (t - .07))
        sway = .030 * H * math.sin(tau * (t + .04))
        root = V(J["hips"]) + V((sway, -.012 * H, bob))
        hips = turn(.05, .055 * math.sin(tau * (t + .02)), -.13 * math.cos(tau * t))
        spine = turn(.07, -.02 * math.sin(tau * t), .02 * math.cos(tau * t))
        chest = turn(.085 + .02 * math.cos(2 * tau * (t - .12)), -.035 * math.sin(tau * (t + .02)), .15 * math.cos(tau * (t - .03)))
        head = turn(.02, 0, .03 * math.cos(tau * t))
    else:
        breath = math.sin(tau * t)
        root = V(J["hips"]) + V((.004 * H * math.sin(tau * t), 0, -.010 * H + .004 * H * breath))
        hips, spine = turn(0, .006 * breath, 0), turn(.012 * breath, 0, 0)
        chest, head = turn(.022 * breath, 0, .012 * math.sin(tau * t + 1)), turn(-.015 * breath, 0, .07 * math.sin(tau * t))
    R["hips"], P["hips"] = hips, root
    R["spine"] = spine
    P["spine"] = root + hips @ (V(J["spine"]) - V(J["hips"]))
    R["chest"] = chest
    P["chest"] = P["spine"] + spine @ (V(J["chest"]) - V(J["spine"]))
    R["head"], P["head"] = head, P["chest"] + chest @ (V(J["head"]) - V(J["chest"]))
    for s, sgn in (("L", 1), ("R", -1)):
        j = J[s]
        hip0, knee0, ankle0 = V(j["hip"]), V(j["knee"]), V(j["ankle"])
        hip = root + hips @ (hip0 - V(J["hips"]))
        goal, pitch = feet[s]
        hint = V((sgn * .22, -1, .1))
        knee, ankle = leg_bend(hip, goal, (knee0 - hip0).length, (ankle0 - knee0).length, hint)
        side = V((1, sgn * .22, 0))
        R[f"thigh.{s}"] = frame(knee - hip, side) @ frame(knee0 - hip0, V((1, 0, 0))).transposed()
        R[f"shin.{s}"] = frame(ankle - knee, side) @ frame(ankle0 - knee0, V((1, 0, 0))).transposed()
        R[f"foot.{s}"] = turn(pitch, 0, sgn * .04 if walk else 0)
        P[f"thigh.{s}"], P[f"shin.{s}"], P[f"foot.{s}"] = hip, knee, ankle
        # Arms swing against the legs, the heavier end a little behind.
        ph = t + (.5 if s == "L" else 0)
        # For the sword hand and the gun the swing stays small, so nothing drags through a leg.
        big = .17 if name == "mech-red" else (.12 if s == "L" else .10)
        swing = -big * math.cos(tau * (ph - .02)) if walk else .02 * math.sin(tau * t + sgn)
        open_ = sgn * (.07 if walk else .02 + .012 * math.sin(tau * t))
        a = chest @ turn(swing, -open_, 0)
        f = a @ turn(-(.10 + .07 * math.cos(tau * (ph - .09))) if walk else -.03, 0, 0)
        R[f"arm.{s}"], R[f"forearm.{s}"], R[f"hand.{s}"] = a, f, f
        P[f"arm.{s}"] = P["chest"] + chest @ (V(j["shoulder"]) - V(J["chest"]))
        P[f"forearm.{s}"] = P[f"arm.{s}"] + a @ (V(j["elbow"]) - V(j["shoulder"]))
        P[f"hand.{s}"] = P[f"forearm.{s}"] + f @ (V(j["wrist"]) - V(j["elbow"]))
    return {b: Matrix.Translation(P[b]) @ (R[b] @ REST[b].to_3x3()).to_4x4() for b in ORDER}


def record(clip, frames):
    rig.animation_data_create()
    action = bpy.data.actions.new(clip)
    rig.animation_data.action = action
    last = {}
    for f in range(frames + 1):
        world = pose(clip, f / frames)
        for b in rig.pose.bones:
            b.rotation_mode = "QUATERNION"
            parent = b.parent
            rest = (REST[parent.name].inverted() @ REST[b.name]) if parent else REST[b.name]
            local = rest.inverted() @ ((world[parent.name].inverted() @ world[b.name]) if parent else world[b.name])
            place, q, _ = local.decompose()
            if b.name in last and last[b.name].dot(q) < 0:
                q.negate()
            last[b.name] = q
            b.location, b.rotation_quaternion = place, q
            b.keyframe_insert("rotation_quaternion", frame=f)
            if b.name == "hips":
                b.keyframe_insert("location", frame=f)
    track = rig.animation_data.nla_tracks.new()
    track.name = clip
    track.strips.new(clip, 0, action)
    rig.animation_data.action = None


WALK, IDLE = 57, 120
record("Idle", IDLE)
record("Walk", WALK)
rig["strideSpeed"] = .30 * H / (.62 * WALK / FPS) / H  # body heights a second at which a planted foot stays put
rig["height"] = H

if len(args) > 2:
    # A look at the gait from the side and the front.
    check = Path(args[2])
    nt = mesh.data.materials[0].node_tree
    nt.nodes.clear()
    o, p = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(p.outputs[0], o.inputs[0])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(work / f"{name}-color.png"))
    nt.links.new(tex.outputs[0], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = .5
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = scene.render.resolution_y = 420
    w = bpy.data.worlds.new("w")
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.8, .85, .9, 1)
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    sun.data.energy, sun.rotation_euler = 3, (.7, .2, .5)
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.data.type, cam.data.ortho_scale = "ORTHO", 1.15
    scene.collection.objects.link(cam)
    scene.camera = cam
    for track in rig.animation_data.nla_tracks:
        track.mute = track.name != "Walk"
    for view, d in (("side", Vector((1, -.15, .08))), ("front", Vector((.12, -1, .08)))):
        cam.location = Vector((0, 0, .48)) + d * 3
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        for i in range(8):
            scene.frame_set(round(WALK * i / 8))
            scene.render.filepath = str(check / f"{name}-{view}-{i}.png")
            bpy.ops.render.render(write_still=True)
    for track in rig.animation_data.nla_tracks:
        track.mute = False

# ---- out: the mesh in three degrees of detail, with its rig and clips; the pictures go separately
mesh.data.materials.clear()
shapes = []
for level, ratio in ((0, 1), (1, .40), (2, .12)):
    o = mesh.copy()
    o.data = mesh.data.copy()
    o.name = f"body-{level}"
    scene.collection.objects.link(o)
    if ratio < 1:
        m = o.modifiers.new("thin", "DECIMATE")
        m.ratio = ratio
        bpy.ops.object.select_all(action="DESELECT")
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        while o.modifiers[0] != m:
            bpy.ops.object.modifier_move_up(modifier=m.name)
        bpy.ops.object.modifier_apply(modifier=m.name)
    shapes.append(o)
    print("LEVEL", level, len(o.data.polygons))
bpy.data.objects.remove(mesh)
bpy.ops.object.select_all(action="DESELECT")
for o in shapes + [rig]:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(work / f"{name}.glb"), export_format="GLB", use_selection=True, export_animations=True, export_animation_mode="NLA_TRACKS",
                          export_tangents=False, export_materials="NONE", export_skins=True, export_extras=True, export_force_sampling=True, export_optimize_animation_size=True)
print("RIGGED", name)
