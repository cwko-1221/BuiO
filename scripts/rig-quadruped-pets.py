"""Migrate BuiO's nine shipped quadrupeds without re-exporting their textures or geometry.

Run with Blender --background --python-exit-code 1 --python scripts/rig-quadruped-pets.py
  -- --source pet-app/src/coast/assets --output <staging directory> --manifest <fit manifest>
"""

import argparse
from dataclasses import dataclass
import json
import math
from pathlib import Path
import struct
import sys

from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sunny_golden_walk import (  # noqa: E402
    BACK, RIGHT, UP, add_pad_joints, append_accessor, accessor_layout, read_accessor,
    read_glb, rest_bones, set_leg, settle_paw, smooth_edge, sole_points,
)


LEGS = ("Fore.L", "Fore.R", "Hind.L", "Hind.R")
SOCKETS = {"HatSocket": "Head", "FaceSocket": "Head", "NeckSocket": "Body",
           "BackSocket": "Body", "ChestSocket": "Body"}
SCHEMA = 2
RUN_STYLE = "paired-bound"
RUN_DURATION = 17 / 24
RUN_RATE = 1.25


@dataclass(frozen=True)
class Anatomy:
    # Shoulder, hip, wrist, and hock heights in the GLB's original scale.
    pivots: tuple
    # Room stride, coast stride, cycle, fore/hind stance, hind-to-fore delay.
    walk: tuple
    # Reference sprint stride and cycle used to retain each pet's travel speed.
    run: tuple
    lift: tuple
    sway: float
    # Ear pivot (offset from head centre), Tail root (absolute x, y, z), and minimum Tail y.
    ears: tuple | None = None
    tail: tuple | None = None


PROFILES = {
    "star-cat": Anatomy((.56,.60,.225,.235), (.55,.89,.83,.64,.59,.23), (1.14,.63), (.064,.071), .018,
                        tail=(.0,.761,-.409,.64)),
    "blue-puppy": Anatomy((.54,.55,.205,.215), (.53,.85,.85,.65,.61,.20), (1.10,.65), (.066,.077), .017,
                         tail=(.02,.53,-.44,.32)),
    "golden-pup": Anatomy((.62,.63,.245,.253), (.61,.94,.85,.64,.59,.19), (1.26,.64), (.069,.078), .019,
                         tail=(.0,.80,-.43,.60)),
    "sunny-golden": Anatomy((.66,.68,.28,.29), (.76,.90,.82,.64,.58,.19), (1.34,.62), (.071,.086), .015),
    "pig": Anatomy((.478,.50,.176,.193), (.45,.74,.91,.69,.64,.21), (.98,.69), (.051,.053), .022,
                   ears=(.238,1.28,.20,.23,.91,1.52,.43), tail=(.0,.59,-.51,.44)),
    "rabbit": Anatomy((.50,.53,.215,.217), (.46,.76,.86,.64,.59,.28), (1.16,.68), (.048,.080), .013,
                      ears=(.258,1.26,.19,.22,.63,1.54,.37), tail=(0,.479,-.44,.32)),
    "goat": Anatomy((.577,.57,.235,.242), (.54,.83,.81,.63,.58,.22), (1.06,.60), (.071,.077), .012,
                    ears=(.179,1.055,.24,.155,.82,1.19,.385), tail=(.0,.65,-.39,.50)),
    "turtle": Anatomy((.405,.372,.153,.138), (.40,.56,1.03,.72,.69,.25), (.67,.83), (.040,.045), .027),
    "kitten": Anatomy((.53,.52,.212,.221), (.50,.80,.84,.64,.59,.22), (1.04,.62), (.063,.071), .016,
                      ears=(.185,1.12,.29,.13,.99,1.54,.47), tail=(.12,.66,-.313,.44)),
}


def tuples(matrix):
    return tuple(matrix[row][column] for column in range(4) for row in range(4))


def matrix(values):
    return Matrix([values[i:i + 4] for i in range(0, 16, 4)]).transposed()


def update_pivots(doc, binary, fit, profile):
    names, parents, rest = rest_bones(doc)
    sole = sole_points(doc, binary, names, "Paw.")
    pos = {}
    center = rest["Body"].translation
    pos["Body"] = Vector((fit["torsoCenterX"], .66 * fit["backZ"] + .34 * fit["bellyZ"], center.z))
    shoulder, hip, wrist, hock = profile.pivots
    for leg in LEGS:
        front = leg.startswith("Fore")
        anchor = sole[leg][0]
        upper = rest[leg].translation
        pos[leg] = Vector((.70 * upper.x + .30 * anchor.x, shoulder if front else hip, upper.z))
        pos[leg.replace(".", "Paw.")] = Vector((anchor.x, wrist if front else hock,
                                                 anchor.z - (.086 if front else .128)))
    if profile.ears:
        x, y, z, *_ = profile.ears
        for side, sign in (("L", -1), ("R", 1)):
            pos[f"Ear.{side}"] = Vector((fit["headCenterX"] + x * sign, y, z))
    if profile.tail:
        pos["Tail"] = Vector(profile.tail[:3])

    adjusted = {name: transform.copy() for name, transform in rest.items()}
    for name, location in pos.items():
        adjusted[name].translation = location
    for name, i in names.items():
        parent = parents.get(name)
        if parent:
            location = adjusted[parent].inverted() @ adjusted[name].translation
        else:
            shift = adjusted[name].translation - rest[name].translation
            node = doc["nodes"][i]
            local_rotation = Quaternion((node["rotation"][3], *node["rotation"][:3])) if "rotation" in node else Quaternion()
            parent_basis = rest[name].to_quaternion() @ local_rotation.inverted()
            location = Vector(node.get("translation", (0, 0, 0))) + parent_basis.inverted() @ shift
        doc["nodes"][i]["translation"] = list(location)

    skin = doc["skins"][0]
    inverses = read_accessor(doc, binary, skin["inverseBindMatrices"])
    for k, name in enumerate(names):
        inverses[k] = tuples(adjusted[name].inverted() @ rest[name] @ matrix(inverses[k]))
    skin["inverseBindMatrices"] = append_accessor(doc, binary, inverses, "MAT4")


def refine_weights(doc, binary, fit, profile):
    names, _, _ = rest_bones(doc)
    skin = doc["skins"][0]["joints"]
    joint = {name: skin.index(i) for name, i in names.items()}
    attrs = doc["meshes"][0]["primitives"][0]["attributes"]
    vertices = read_accessor(doc, binary, attrs["POSITION"])
    jl, jstart, jstride, jcount = accessor_layout(doc, attrs["JOINTS_0"])
    wl, wstart, wstride, wcount = accessor_layout(doc, attrs["WEIGHTS_0"])
    if jcount != len(vertices) or wcount != jcount or wl.format != "<ffff":
        raise ValueError("Unexpected quadruped skin layout")

    def move(weights, origin, dest, amount):
        moved = weights.get(origin, 0) * amount
        if moved > 0:
            weights[origin] -= moved
            weights[dest] = weights.get(dest, 0) + moved

    for i, (x, y, z) in enumerate(vertices):
        jo, wo = jstart + jstride * i, wstart + wstride * i
        weights = {j: w for j, w in zip(jl.unpack_from(binary, jo), wl.unpack_from(binary, wo)) if w > 0}
        for leg in LEGS:
            upper, lower = joint[leg], joint[leg.replace(".", "Paw.")]
            combined = weights.get(upper, 0) + weights.get(lower, 0)
            height = profile.pivots[2 if leg.startswith("Fore") else 3]
            if combined > 0:
                upper_share = smooth_edge((y - height + .072) / .165)
                weights[upper], weights[lower] = combined * upper_share, combined * (1 - upper_share)
            if fit["hasShell"] and z < .14:
                shell = smooth_edge((y - .36) / .12)
                move(weights, upper, joint["Body"], shell)
                move(weights, lower, joint["Body"], shell)

        if profile.ears:
            _, _, _, side_width, y0, y1, z1 = profile.ears
            axis = x - fit["headCenterX"]
            side = "R" if axis > 0 else "L"
            mask = smooth_edge((abs(axis) - side_width) / .13) * smooth_edge((y - y0) / .12)
            mask *= (1 - smooth_edge((y - y1) / .080)) * (1 - smooth_edge((z - z1) / .12))
            move(weights, joint["Head"], joint[f"Ear.{side}"], .80 * mask)
        if profile.tail:
            tx, _, tz, min_y = profile.tail
            length = .09 if tz < -.35 else .13
            mask = smooth_edge((tz - z) / length) * smooth_edge((y - min_y) / .12)
            if tx:
                mask *= 1 - smooth_edge((abs(x - tx) - .26) / .15)
            move(weights, joint["Body"], joint["Tail"], mask)

        influences = sorted(((j, w) for j, w in weights.items() if w > 1e-5), key=lambda jw: -jw[1])[:4]
        total = sum(w for _, w in influences)
        packed = [(j, w / total) for j, w in influences] + [(0, 0)] * (4 - len(influences))
        jl.pack_into(binary, jo, *(j for j, _ in packed))
        wl.pack_into(binary, wo, *(w for _, w in packed))


def read_triangles(doc, data):
    index = doc["meshes"][0]["primitives"][0]["indices"]
    acc = doc["accessors"][index]
    view = doc["bufferViews"][acc["bufferView"]]
    fmt = struct.Struct("<H" if acc["componentType"] == 5123 else "<I")
    offset = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    values = [v[0] for v in fmt.iter_unpack(data[offset:offset + fmt.size * acc["count"]])]
    return [tuple(values[i:i + 3]) for i in range(0, len(values), 3)]


def mesh_surface(doc, binary):
    attrs = doc["meshes"][0]["primitives"][0]["attributes"]
    vertices = [Vector(p) for p in read_accessor(doc, binary, attrs["POSITION"])]
    return BVHTree.FromPolygons(vertices, read_triangles(doc, binary), all_triangles=True)


def transverse_section(surface, y, z):
    left, _, _, _ = surface.ray_cast(Vector((-2, y, z)), RIGHT, 4)
    right, _, _, _ = surface.ray_cast(Vector((2, y, z)), -RIGHT, 4)
    if left is None or right is None:
        return None
    return left.x, right.x


def fit_sunny(doc, surface):

    def hit(origin, direction):
        p, _, _, _ = surface.ray_cast(Vector(origin), Vector(direction), 2.5)
        if p is None:
            raise ValueError(f"Sunny garment landmark missed the model from {origin}")
        return p

    _, _, rest = rest_bones(doc)
    fore = (rest["Fore.L"].translation + rest["Fore.R"].translation) * .5
    hind = (rest["Hind.L"].translation + rest["Hind.R"].translation) * .5
    cx = (fore.x + hind.x) / 2
    z = fore.z * .40 + hind.z * .60
    hat = hit((0, 2, .645), -UP)
    face = hit((0, 1.20, 2), BACK)
    neck = Vector((cx, .861, fore.z + .02))
    back = hit((cx, 1.34, z), -UP)
    chest = hit((cx, .535, 2), BACK)
    belly = hit((cx, .0, z), UP)
    torso_right = hit((1, (back.y + belly.y) * .50, z), -RIGHT)
    torso_left = hit((-1, (back.y + belly.y) * .50, z), RIGHT)
    skull_left, skull_right = transverse_section(surface, hat.y - .122, hat.z)
    face_left, face_right = transverse_section(surface, face.y, face.z - .18)
    sockets = dict(zip(SOCKETS, (hat, face, neck, back, chest)))
    return {
        "version": SCHEMA, "rigFamily": "quadruped", "pet": "sunny-golden", "hasShell": False,
        "torsoCenterX": cx, "headCenterX": hat.x, "foreY": -fore.z, "hindY": -hind.z,
        "torsoLength": fore.z - hind.z, "torsoWidth": torso_right.x - torso_left.x,
        "backZ": back.y, "bellyZ": belly.y,
        "skullWidth": skull_right - skull_left, "faceWidth": face_right - face_left,
        "shoulderSpan": abs(rest["Fore.L"].translation.x - rest["Fore.R"].translation.x),
        "hipSpan": abs(rest["Hind.L"].translation.x - rest["Hind.R"].translation.x),
        "socketsThree": {name: [round(v, 4) for v in p] for name, p in sockets.items()},
    }


def add_sockets(doc, binary, fit):
    names, _, rest = rest_bones(doc)
    skin = doc["skins"][0]
    inverses = read_accessor(doc, binary, skin["inverseBindMatrices"])
    for name, parent in SOCKETS.items():
        world = Matrix.Translation(Vector(fit["socketsThree"][name]))
        translation, rotation, _ = (rest[parent].inverted() @ world).decompose()
        node = {"name": name, "translation": list(translation),
                "rotation": [rotation.x, rotation.y, rotation.z, rotation.w]}
        index = names.get(name)
        if index is None:
            index = len(doc["nodes"])
            doc["nodes"].append(node)
            doc["nodes"][names[parent]].setdefault("children", []).append(index)
            skin["joints"].append(index)
            inverses.append(tuples(world.inverted()))
        else:
            doc["nodes"][index].update(node)
            doc["nodes"][index].pop("scale", None)
            inverses[skin["joints"].index(index)] = tuples(world.inverted())
            for animation in doc.get("animations", ()):
                animation["channels"] = [c for c in animation["channels"] if c["target"].get("node") != index]
    skin["inverseBindMatrices"] = append_accessor(doc, binary, inverses, "MAT4")
    fit["socketsBlender"] = {name: [x, -z, y] for name, (x, y, z) in fit["socketsThree"].items()}
    fit.update(version=SCHEMA, socketParents=SOCKETS, socketAxes={"up": "+Y", "forward": "+Z"})


def canonical_axes(doc, binary, pet):
    names, parents, rest = rest_bones(doc)
    directs = {leg: leg.replace(".", "Paw.") for leg in LEGS}
    directs.update({leg.replace(".", "Paw."): leg.replace(".", "Pad.") for leg in LEGS})
    updated = {}
    for name, transform in rest.items():
        position = transform.translation
        if name in directs:
            direction = rest[directs[name]].translation - position
        elif name.startswith("Ear."):
            upright = pet in ("star-cat", "kitten")
            direction = Vector((-.40 if name.endswith(".L") else .40, .85 if upright else -.71, -.10))
        elif name == "Tail":
            direction = Vector((0, .28, -1))
        else:
            updated[name] = Matrix.Translation(position)
            continue
        y = direction.normalized()
        x = (RIGHT - y * RIGHT.dot(y)).normalized()
        z = x.cross(y).normalized()
        updated[name] = Matrix((x, y, z)).transposed().to_4x4()
        updated[name].translation = position

    deltas = {name: (rest[name].to_quaternion().inverted() @ world.to_quaternion()).normalized()
              for name, world in updated.items()}
    if pet == "sunny-golden":
        names_by_index = {i: name for name, i in names.items()}
        for clip in doc["animations"]:
            if clip["name"] not in ("Walk", "CoastWalk"):
                continue
            for channel in clip["channels"]:
                bone = names_by_index[channel["target"]["node"]]
                parent = deltas[parents[bone]].inverted() if bone in parents else Quaternion()
                sampler = dict(clip["samplers"][channel["sampler"]])
                samples = read_accessor(doc, binary, sampler["output"])
                if channel["target"]["path"] == "rotation":
                    rotations = [(parent @ Quaternion((w, x, y, z)) @ deltas[bone]).normalized()
                                 for x, y, z, w in samples]
                    values = [(q.x, q.y, q.z, q.w) for q in rotations]
                    sampler["output"] = append_accessor(doc, binary, values, "VEC4")
                elif channel["target"]["path"] == "translation":
                    values = [tuple(parent @ Vector(sample)) for sample in samples]
                    sampler["output"] = append_accessor(doc, binary, values, "VEC3")
                else:
                    continue
                channel["sampler"] = len(clip["samplers"])
                clip["samplers"].append(sampler)

    skin = doc["skins"][0]
    inverses = read_accessor(doc, binary, skin["inverseBindMatrices"])
    for k, (bone, i) in enumerate(names.items()):
        node = doc["nodes"][i]
        if bone in parents:
            local = updated[parents[bone]].inverted() @ updated[bone]
        else:
            x, y, z, w = node.get("rotation", (0, 0, 0, 1))
            old_local = Matrix.LocRotScale(Vector(node.get("translation", (0, 0, 0))), Quaternion((w, x, y, z)),
                                           Vector(node.get("scale", (1, 1, 1))))
            local = old_local @ rest[bone].inverted() @ updated[bone]
        offset, rotation, scale = local.decompose()
        node.update(translation=list(offset), rotation=[rotation.x, rotation.y, rotation.z, rotation.w], scale=list(scale))
        inverses[k] = tuples(updated[bone].inverted() @ rest[bone] @ matrix(inverses[k]))
    skin["inverseBindMatrices"] = append_accessor(doc, binary, inverses, "MAT4")


def write_glb(path, doc, binary):
    doc["buffers"][0]["byteLength"] = len(binary)
    data = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    data += b" " * (-len(data) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(data) + len(binary), len(data), b"JSON")
    path.write_bytes(header + data + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


def compact_streams(doc, binary):
    """Drop retired animation buffers and old inverse binds, retaining the referenced bytes."""
    accessor_refs = [(skin, "inverseBindMatrices") for skin in doc["skins"]]
    for mesh in doc["meshes"]:
        for primitive in mesh["primitives"]:
            accessor_refs.append((primitive, "indices"))
            accessor_refs.extend((primitive["attributes"], key) for key in primitive["attributes"])
            for target in primitive.get("targets", ()):
                accessor_refs.extend((target, key) for key in target)
    for animation in doc["animations"]:
        used = sorted({channel["sampler"] for channel in animation["channels"]})
        moved = {old: new for new, old in enumerate(used)}
        animation["samplers"] = [animation["samplers"][i] for i in used]
        for channel in animation["channels"]:
            channel["sampler"] = moved[channel["sampler"]]
        accessor_refs.extend((sampler, kind) for sampler in animation["samplers"] for kind in ("input", "output"))

    used = sorted({item[key] for item, key in accessor_refs})
    doc["accessors"] = [doc["accessors"][i] for i in used]
    move = {old: new for new, old in enumerate(used)}
    for item, key in accessor_refs:
        item[key] = move[item[key]]
    view_refs = [(item, "bufferView") for item in (*doc["accessors"], *doc["images"]) if "bufferView" in item]
    for item in doc["accessors"]:
        if "sparse" in item:
            view_refs.extend((item["sparse"][key], "bufferView") for key in ("indices", "values"))

    used = sorted({item[key] for item, key in view_refs})
    move = {old: new for new, old in enumerate(used)}
    doc["bufferViews"] = [doc["bufferViews"][i] for i in used]
    for item, key in view_refs:
        item[key] = move[item[key]]
    packed = bytearray()
    for view in doc["bufferViews"]:
        offset = view.get("byteOffset", 0)
        view["byteOffset"] = len(packed)
        length = view["byteLength"]
        packed.extend(binary[offset:offset + length])
        packed.extend(b"\0" * (-length % 4))
    return packed


def pose_body(pose, rest, parents, offset, pitch, roll, head_pitch, ear, tail):
    body = rest["Body"]
    rotation = Quaternion(BACK, roll) @ Quaternion(RIGHT, pitch) @ body.to_quaternion()
    pose["Body"] = Matrix.LocRotScale(body.translation + offset, rotation, None)
    for name, axis, amount in (
        ("Head", RIGHT, head_pitch), ("Ear.L", BACK, ear), ("Ear.R", BACK, -ear), ("Tail", UP, tail),
    ):
        parent = parents[name]
        local_axis = rest[name].to_quaternion().inverted() @ axis
        local = rest[parent].inverted() @ rest[name]
        pose[name] = pose[parent] @ local @ Quaternion(local_axis, amount).to_matrix().to_4x4()


def planted_target(profile, leg, rest, sole, stride, stance, phase, lift):
    target = sole.copy()
    z_bias = rest[leg].translation.z - sole.z + .018
    target.z += z_bias * .78 + stride * (stance / 2 - phase)
    if phase <= stance:
        pitch = 9 * smooth_edge((phase - stance + .105) / .105) - 3 * (1 - smooth_edge(phase / .09))
    else:
        swing = (phase - stance) / (1 - stance)
        target.z += stride * smooth_edge(swing)
        target.y += lift * math.sin(math.pi * swing) ** 2
        pitch = 9 - 12 * smooth_edge(swing) + 10 * math.sin(math.pi * swing) ** 2 * math.cos(math.pi * swing)
    if profile.pivots[0] < .43:
        pitch *= .68
    return target, math.radians(pitch)


def run_stride(profile):
    distance, duration = profile.run
    return distance / duration * 1.55 * RUN_DURATION / RUN_RATE


def run_swing_distance(swing, stance):
    """Match the backward ground stroke at takeoff and touchdown with a short reversal."""
    edge = .14
    ground = 1 - stance
    speed = (stance + edge * ground) / (1 - edge)
    if swing > 1 - edge:
        return stance - run_swing_distance(1 - swing, stance)
    if swing < edge:
        t = swing / edge
        return edge * (-ground * t + (speed + ground) * (t ** 3 - .5 * t ** 4))
    return .5 * edge * (speed - ground) + (swing - edge) * speed


def run_pose(profile, phase, rest, parents, soles):
    # The original Run pushed off with the rear pair, gathered all four paws in the air,
    # and landed with the front pair first. The paws still track the new rig's floor contacts.
    cycle = math.tau * phase
    in_air = min(1, max(0, (phase - .135) / .39))
    bound = math.sin(math.pi * in_air) ** 2
    amplitude = min(.153, profile.pivots[0] * .25)
    stride = run_stride(profile)
    pose = {}
    landing = math.cos(cycle - 2.70)
    offset = Vector((.007 * math.sin(cycle), -.050 + amplitude * bound, .023 * landing))
    pitch = .112 * landing
    pose_body(pose, rest, parents, offset, pitch, .011 * math.sin(cycle), -.67 * pitch,
              .105 * math.sin(cycle - .70), .108 * math.sin(cycle - .58))
    targets = {}
    for i, (leg, touchdown) in enumerate(zip(LEGS, (.485, .535, .87, .92))):
        stance = .32 if i < 2 else .25
        local = (phase - touchdown) % 1
        sole = soles[leg][0]
        target, rotation = planted_target(profile, leg, rest, sole, stride, stance, local, profile.lift[i // 2] * .60)
        if local > stance:
            swing = (local - stance) / (1 - stance)
            clearance = smooth_edge(swing / .16) * smooth_edge((1 - swing) / .16)
            target.z += stride * (run_swing_distance(swing, stance) + local - stance - smooth_edge(swing))
            target.y += amplitude * bound * clearance
        targets[leg] = target, rotation
    return pose, targets


def gait_pose(name, profile, phase, rest, parents, soles):
    cycle = math.tau * phase
    pose = {}
    if name == "Idle":
        pose_body(pose, rest, parents, Vector((0, .006 * math.sin(cycle), 0)),
                  .006 * math.sin(cycle), 0, .025 * math.sin(cycle - .4), .024 * math.sin(cycle),
                  .09 * math.sin(cycle * 2))
        targets = {leg: (sole.copy(), 0) for leg, (sole, _, _) in soles.items()}
        return pose, targets

    if name == "Run":
        return run_pose(profile, phase, rest, parents, soles)

    walk, coast, _, front, hind, delay = profile.walk
    stride = coast if name == "CoastWalk" else walk
    contacts = (delay, delay + .5, 0, .5)
    lift = profile.lift
    body_drop = .046 if name == "CoastWalk" else .034
    pitch = .025 * math.sin(2 * cycle - .37)
    roll = .018 * -math.cos(cycle - math.tau * (delay + .18))
    ear = .039 * math.sin(2 * cycle - .65)

    targets = {}
    for i, leg in enumerate(LEGS):
        front_leg = i < 2
        stance = front if front_leg else hind
        paw_phase = (phase - contacts[i]) % 1
        clearance = lift[0 if front_leg else 1]
        targets[leg] = planted_target(profile, leg, rest, soles[leg][0], stride, stance, paw_phase, clearance)

    body_y = -body_drop + .009 * math.sin(2 * cycle - .50)
    side = -profile.sway * math.cos(cycle - 2.3)
    offset = Vector((side, body_y, .009 * math.cos(2 * cycle - .42)))
    pose_body(pose, rest, parents, offset, pitch, roll, -.67 * pitch, ear,
              .09 * math.sin(cycle - .58))
    return pose, targets


def jump_pose(name, profile, phase, rest, parents, soles):
    pose = {}
    if name == "JumpStart":
        load = math.sin(math.pi * phase) ** 2
        tuck = smooth_edge((phase - .45) / .55) * .55
        body = -.078 * load + .032 * tuck
        pitch = -.078 * load - .12 * tuck
    elif name == "JumpAir":
        tuck = .61 + .17 * math.sin(math.tau * phase)
        body = .021 * tuck
        pitch = -.10 * tuck
    else:
        load = math.sin(math.pi * phase) ** 2
        tuck = 0
        body = -.070 * load
        pitch = .073 * load
    support = min(1, profile.pivots[0] / .58)
    pose_body(pose, rest, parents, Vector((0, body * support, 0)), pitch * support, 0,
              -pitch * .52, -.15 * tuck, .11 * tuck)

    targets = {}
    for leg, (sole, _, _) in soles.items():
        front = leg.startswith("Fore")
        target = sole.copy()
        target.y += tuck * (.167 if front else .142) * support
        target.z += tuck * (-.085 if front else .153) * support
        targets[leg] = target, tuck * (.48 if front else -.25)
    return pose, targets


def bake_animation(doc, binary, name, profile, duration, stride=None):
    names, parents, rest = rest_bones(doc)
    soles = sole_points(doc, binary, names, "Pad.")
    inverse_rest = {name: transform.inverted() for name, transform in rest.items()}
    animated = {bone: i for bone, i in names.items() if bone not in SOCKETS}
    tracks = {(bone, "rotation"): [] for bone in animated}
    for bone in animated:
        if bone == "Body" or "Pad." in bone:
            tracks[bone, "translation"] = []
    samples = math.ceil(duration * 50) + 1
    loops = name in ("Idle", "Walk", "CoastWalk", "Run", "JumpAir")
    last_rotations = {}
    for frame in range(samples - int(loops)):
        phase = frame / (samples - 1)
        if name.startswith("Jump"):
            pose, targets = jump_pose(name, profile, phase, rest, parents, soles)
        else:
            pose, targets = gait_pose(name, profile, phase, rest, parents, soles)
        for leg, (sole, _, _) in soles.items():
            target, pad_pitch = targets[leg]
            set_leg(pose, rest, leg, sole, target, pad_pitch)
        for leg, (sole, floor, vertices) in soles.items():
            target, _ = targets[leg]
            settle_paw(pose, inverse_rest, leg.replace(".", "Pad."), vertices, target, floor + target.y - sole.y)

        for bone in animated:
            local = pose[parents[bone]].inverted() @ pose[bone] if bone in parents else pose[bone]
            rotation = local.to_quaternion().normalized()
            if bone in last_rotations and rotation.dot(last_rotations[bone]) < 0:
                rotation.negate()
            last_rotations[bone] = rotation
            tracks[bone, "rotation"].append((rotation.x, rotation.y, rotation.z, rotation.w))
            if (bone, "translation") in tracks:
                tracks[bone, "translation"].append(tuple(local.translation))

    if loops:
        for values in tracks.values():
            values.append(values[0])
    time = append_accessor(doc, binary, [(i * duration / (samples - 1),) for i in range(samples)], "SCALAR")
    clip = {"name": name, "channels": [], "samplers": []}
    if stride is not None:
        clip["extras"] = {"contactStrideLength": stride}
    for (bone, path), values in tracks.items():
        output = append_accessor(doc, binary, values, "VEC4" if path == "rotation" else "VEC3")
        clip["channels"].append({"sampler": len(clip["samplers"]), "target": {"node": animated[bone], "path": path}})
        clip["samplers"].append({"input": time, "output": output, "interpolation": "LINEAR"})
    return clip


def migrate(asset, destination, fit):
    doc, source = read_glb(asset)
    binary = bytearray(source)
    name = asset.stem
    profile = PROFILES[name]
    previous = doc.get("extras", {}).get("quadrupedRig", {})
    if previous.get("version") == SCHEMA:
        if previous.get("runStyle") == RUN_STYLE:
            destination.write_bytes(asset.read_bytes())
        else:
            run = bake_animation(doc, binary, "Run", profile, RUN_DURATION, run_stride(profile))
            doc["animations"] = [run if clip["name"] == "Run" else clip for clip in doc["animations"]]
            previous.update(coastRunRate=RUN_RATE, runStyle=RUN_STYLE)
            write_glb(destination, doc, compact_streams(doc, binary))
        return previous

    surface = mesh_surface(doc, binary)
    sunny = name == "sunny-golden"
    if sunny:
        fit = fit_sunny(doc, surface)
    else:
        fit = dict(fit)
        update_pivots(doc, binary, fit, profile)
        refine_weights(doc, binary, fit, profile)
        pad_blend = {"turtle": (.124, .218), "blue-puppy": (.073, .167)}
        add_pad_joints(doc, binary, pad_blend.get(name, (.050, .143)))
    _, neck_y, neck_z = fit["socketsThree"]["NeckSocket"]
    section = transverse_section(surface, neck_y, neck_z)
    if section is None:
        raise ValueError(f"Could not fit the collar plane for {name}")
    fit["socketsThree"]["NeckSocket"] = [round(sum(section) / 2, 4), neck_y, neck_z]
    add_sockets(doc, binary, fit)
    canonical_axes(doc, binary, name)
    walk, coast_walk, walk_cycle, front, hind, delay = profile.walk
    clips = (
        ("Idle", 2.4, None), ("Walk", walk_cycle, walk), ("CoastWalk", walk_cycle, coast_walk),
        ("Run", RUN_DURATION, run_stride(profile)), ("JumpStart", .23, None), ("JumpAir", .68, None), ("JumpLand", .28, None),
    )
    retained = {c["name"]: c for c in doc["animations"] if sunny and c["name"] in ("Walk", "CoastWalk")}
    doc["animations"] = [retained.get(clip) or bake_animation(doc, binary, clip, profile, duration, stride)
                         for clip, duration, stride in clips]
    fit.update(coastWalkRate=1.12 if sunny else 1.45 if name == "turtle" else 1.30, coastRunRate=RUN_RATE, runStyle=RUN_STYLE,
               boneAxes={"bodyUp": "+Y", "bodyForward": "+Z", "limbAlong": "+Y", "limbAcross": "+X"})
    fit["coastSupport"] = {leg: {"touchdown": phase, "stance": stance}
                           for leg, phase, stance in zip(LEGS, (delay, delay + .5, 0, .5), (front, front, hind, hind))}

    names, parents, rest = rest_bones(doc)
    fit["joints"] = [{"name": bone, "parent": parents.get(bone),
                      "position": [round(v, 4) for v in rest[bone].translation], "socket": bone in SOCKETS}
                     for bone in names]
    doc.setdefault("extras", {})["quadrupedRig"] = fit
    write_glb(destination, doc, compact_streams(doc, binary))
    return fit


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path("pet-app/src/coast/assets"))
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, default=Path("pet-app/park-3d-qa/quadruped-rig-manifest.json"))
    parser.add_argument("--pet", choices=PROFILES, action="append")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    fit = json.loads(args.manifest.read_text(encoding="utf8"))["pets"]
    args.output.mkdir(parents=True, exist_ok=True)
    result = {}
    for name in args.pet or PROFILES:
        asset = args.source / f"{name}.glb"
        result[name] = migrate(asset, args.output / asset.name, fit.get(name))
        print(f"{name}: {len(result[name]['joints'])} joints, {len(SOCKETS)} sockets", flush=True)
    manifest = {"version": SCHEMA, "rigFamily": "quadruped", "socketParents": SOCKETS, "pets": result}
    (args.output / "quadruped-rig-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf8")


if __name__ == "__main__":
    main()
