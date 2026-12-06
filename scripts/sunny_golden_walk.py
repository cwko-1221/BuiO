"""Bake the Sunny Golden Retriever's room and coast walks into its GLB.

blender --background --python scripts/sunny_golden_walk.py -- input.glb output.glb
"""

import json
import math
from pathlib import Path
import struct
import sys

from mathutils import Matrix, Quaternion, Vector


DURATION = 0.82
# Forward distance per cycle in the original 1.53-unit rig.
STRIDES = {"Walk": 0.76, "CoastWalk": 0.90}
SAMPLES = 51
# Touchdown phase, fraction of the cycle on the ground, and swing clearance.
LEGS = {
    "Hind.L": (0.0, 0.58, 0.075), "Fore.L": (0.19, 0.64, 0.062),
    "Hind.R": (0.50, 0.58, 0.075), "Fore.R": (0.69, 0.64, 0.062),
}
UP = Vector((0, 1, 0))
RIGHT = Vector((1, 0, 0))
BACK = Vector((0, 0, -1))


def read_glb(path):
    data = Path(path).read_bytes()
    magic, version, size, json_size, json_tag = struct.unpack_from("<4sIII4s", data)
    bin_offset = 20 + json_size
    bin_size, bin_tag = struct.unpack_from("<I4s", data, bin_offset)
    if (magic, version, size, json_tag, bin_tag) != (b"glTF", 2, len(data), b"JSON", b"BIN\0"):
        raise ValueError("Expected a GLB 2.0 file with one binary chunk")
    if bin_offset + 8 + bin_size != size:
        raise ValueError("Invalid GLB binary length")
    return json.loads(data[20:bin_offset]), data[bin_offset + 8:]


def accessor_layout(doc, index):
    accessor = doc["accessors"][index]
    view = doc["bufferViews"][accessor["bufferView"]]
    width = {"VEC3": 3, "VEC4": 4, "MAT4": 16}[accessor["type"]]
    component = {5121: "B", 5123: "H", 5126: "f"}[accessor["componentType"]]
    layout = struct.Struct("<" + component * width)
    stride = view.get("byteStride", layout.size)
    start = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    return layout, start, stride, accessor["count"]


def read_accessor(doc, data, index):
    layout, start, stride, count = accessor_layout(doc, index)
    return [layout.unpack_from(data, start + i * stride) for i in range(count)]


def append_accessor(doc, binary, values, kind):
    flat = [component for row in values for component in row]
    encoded = struct.pack(f"<{len(flat)}f", *flat)
    views, accessors = doc["bufferViews"], doc["accessors"]
    accessor = {"bufferView": len(views), "componentType": 5126, "count": len(values), "type": kind}
    if kind == "SCALAR":
        accessor.update(min=[flat[0]], max=[flat[-1]])
    views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(encoded)})
    accessors.append(accessor)
    binary.extend(encoded)
    return len(accessors) - 1


def rest_bones(doc):
    nodes = doc["nodes"]
    indices = doc["skins"][0]["joints"]
    parents = {child: i for i, node in enumerate(nodes) for child in node.get("children", ())}
    parents_by_name = {nodes[i]["name"]: nodes[parents[i]]["name"] for i in indices[1:]}

    def world(i):
        node = nodes[i]
        if "matrix" in node:
            local = Matrix([node["matrix"][j:j + 4] for j in range(0, 16, 4)]).transposed()
        else:
            x, y, z, w = node.get("rotation", (0, 0, 0, 1))
            local = Matrix.LocRotScale(Vector(node.get("translation", (0, 0, 0))), Quaternion((w, x, y, z)),
                                       Vector(node.get("scale", (1, 1, 1))))
        return world(parents[i]) @ local if i in parents else local

    names = {nodes[i]["name"]: i for i in indices}
    return names, parents_by_name, {name: world(i) for name, i in names.items()}


def sole_points(doc, data, names, joint_part):
    """Locate each paw's contact point from its lowest weighted vertices."""
    primitive = doc["meshes"][0]["primitives"][0]["attributes"]
    positions = read_accessor(doc, data, primitive["POSITION"])
    joints = read_accessor(doc, data, primitive["JOINTS_0"])
    weights = read_accessor(doc, data, primitive["WEIGHTS_0"])
    skin = doc["skins"][0]["joints"]
    bone_names = [doc["nodes"][i]["name"] for i in skin]
    soles = {}
    for leg in LEGS:
        joint = skin.index(names[leg.replace(".", joint_part)])
        samples = [(Vector(p), [(bone_names[j], w) for j, w in zip(js, ws) if w > 0])
                   for p, js, ws in zip(positions, joints, weights)
                   if p[1] < 0.045 and any(j == joint and w > 0.5 for j, w in zip(js, ws))]
        if not samples:
            raise ValueError(f"No contact vertices found for {leg}")
        center = sum((p for p, _ in samples), Vector()) / len(samples)
        soles[leg] = center, min(p.y for p, _ in samples), samples
    return soles


def add_pad_joints(doc, binary, blend_height=(0.050, 0.143)):
    names, _, rest = rest_bones(doc)
    if all(leg.replace(".", "Pad.") in names for leg in LEGS):
        return

    skin = doc["skins"][0]
    inverses = read_accessor(doc, binary, skin["inverseBindMatrices"])
    soles = sole_points(doc, binary, names, "Paw.")
    transfers = {}
    for leg in LEGS:
        paw = leg.replace(".", "Paw.")
        center, _, _ = soles[leg]
        pivot = Vector((center.x, 0.073, center.z - 0.025))
        local_position = rest[paw].inverted() @ pivot
        index = len(doc["nodes"])
        doc["nodes"].append({"name": leg.replace(".", "Pad."), "translation": list(local_position)})
        doc["nodes"][names[paw]].setdefault("children", []).append(index)
        transfers[skin["joints"].index(names[paw])] = len(skin["joints"])
        skin["joints"].append(index)
        inverse = (rest[paw] @ Matrix.Translation(local_position)).inverted()
        inverses.append(tuple(inverse[r][c] for c in range(4) for r in range(4)))
    skin["inverseBindMatrices"] = append_accessor(doc, binary, inverses, "MAT4")

    # A bind-pose pad inherits the original paw transform, so splitting its weights preserves the other clips.
    primitive = doc["meshes"][0]["primitives"][0]["attributes"]
    positions = read_accessor(doc, binary, primitive["POSITION"])
    jl, jstart, jstride, jc = accessor_layout(doc, primitive["JOINTS_0"])
    wl, wstart, wstride, wc = accessor_layout(doc, primitive["WEIGHTS_0"])
    if len(positions) != jc or jc != wc or wl.format != "<ffff":
        raise ValueError("Unexpected Sunny Golden Retriever skin layout")
    solid, fade = blend_height
    for i, (_, y, _) in enumerate(positions):
        mix = 1 - smooth_edge((y - solid) / (fade - solid))
        if mix == 0:
            continue
        jo, wo = jstart + jstride * i, wstart + wstride * i
        joints, weights = list(jl.unpack_from(binary, jo)), list(wl.unpack_from(binary, wo))
        main = max(range(4), key=lambda c: weights[c])
        pad = transfers.get(joints[main])
        if pad is None:
            continue
        if mix == 1:
            joints[main] = pad
        elif 0 in weights:
            free = weights.index(0)
            joints[free], weights[free] = pad, weights[main] * mix
            weights[main] -= weights[free]
        jl.pack_into(binary, jo, *joints)
        wl.pack_into(binary, wo, *weights)


def smooth_edge(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def foot_target(sole, phase, stance, lift, stride):
    position = sole.copy()
    position.z += stride * (stance / 2 - phase) - 0.055 - 0.10 * (stride - STRIDES["Walk"])
    if phase <= stance:
        # Roll off the toes after unloading. The rest of stance stays nearly flat.
        pitch = 8 * smooth_edge((phase - stance + 0.12) / 0.12) - 4 * (1 - smooth_edge(phase / 0.09))
        return position, math.radians(pitch)
    swing = (phase - stance) / (1 - stance)
    position.z += stride * smooth_edge(swing)
    position.y += lift * math.sin(math.pi * swing) ** 2
    pitch = 8 - 12 * smooth_edge(swing) + 8 * math.sin(math.pi * swing) ** 2 * math.cos(math.pi * swing)
    return position, math.radians(pitch)


def set_leg(pose, rest, leg, sole, target, pad_pitch):
    paw = leg.replace(".", "Paw.")
    pad = leg.replace(".", "Pad.")
    hip = (pose["Body"] @ rest["Body"].inverted() @ rest[leg]).translation
    upper = rest[paw].translation - rest[leg].translation
    lower = rest[pad].translation - rest[paw].translation
    pad_rotation = Quaternion(RIGHT, pad_pitch)
    pad_target = target - pad_rotation @ (sole - rest[pad].translation)
    reach = pad_target - hip
    axis = reach.normalized()
    # Solve the knee within the plane of travel while preserving both rest lengths.
    distance = max(abs(upper.length - lower.length) + 0.0001, min(reach.length, upper.length + lower.length - 0.0001))
    projection = (distance ** 2 + upper.length_squared - lower.length_squared) / (2 * distance)
    bend = math.sqrt(max(0, upper.length_squared - projection ** 2))
    pole = (BACK - axis * BACK.dot(axis)).normalized()
    knee = hip + axis * projection + pole * bend
    ankle = hip + axis * distance
    upper_rotation = upper.rotation_difference(knee - hip) @ rest[leg].to_quaternion()
    lower_rotation = lower.rotation_difference(ankle - knee) @ rest[paw].to_quaternion()
    pose[leg] = Matrix.LocRotScale(hip, upper_rotation, None)
    pose[paw] = Matrix.LocRotScale(knee, lower_rotation, None)
    pose[pad] = Matrix.LocRotScale(ankle, pad_rotation @ rest[pad].to_quaternion(), None)


def settle_paw(pose, inverse_rest, pad, samples, target, target_floor):
    """Account for the pad rolling and blending across joints after the IK solve."""
    deformed = []
    for vertex, influences in samples:
        position = Vector()
        paw_weight = 0
        for name, weight in influences:
            position += (pose[name] @ inverse_rest[name] @ vertex) * weight
            if name == pad:
                paw_weight += weight
        deformed.append((position, paw_weight))

    displacement = pose[pad].translation
    weight = sum(w for _, w in deformed)
    displacement.x += (target.x * len(deformed) - sum(p.x for p, _ in deformed)) / weight
    displacement.y += max((target_floor - p.y) / w for p, w in deformed)
    displacement.z += (target.z * len(deformed) - sum(p.z for p, _ in deformed)) / weight
    pose[pad].translation = displacement


def walk_samples(doc, data, stride):
    names, parents, rest = rest_bones(doc)
    inverse_rest = {name: transform.inverted() for name, transform in rest.items()}
    soles = sole_points(doc, data, names, "Pad.")
    animated = [name for name in names if name != "HatSocket"]
    tracks = {(name, "rotation"): [] for name in animated}
    tracks["Body", "translation"] = []
    for leg in LEGS:
        tracks[leg.replace(".", "Pad."), "translation"] = []
    previous = {}

    for sample in range(SAMPLES - 1):
        cycle = sample / (SAMPLES - 1)
        angle = math.tau * cycle
        weight_shift = -math.cos(math.tau * (cycle - 0.39))
        bob = -0.035 - 0.06 * (stride - STRIDES["Walk"]) + 0.007 * math.sin(2 * angle - 0.50)
        pitch = math.radians(1.25 * math.cos(2 * angle - 0.65))
        roll = Quaternion(BACK, math.radians(1.25 * weight_shift))
        body = rest["Body"]
        offset = Vector((0.019 * weight_shift, bob, 0.008 * math.cos(2 * angle - 0.55)))
        pose = {"Body": Matrix.LocRotScale(body.translation + offset,
                                           roll @ Quaternion(RIGHT, pitch) @ body.to_quaternion(), None)}
        for name, axis, degrees in (
            ("Head", RIGHT, -math.degrees(pitch) * 0.72 + 0.4 * math.sin(2 * angle - 0.95)),
            ("Ear.L", BACK, 1.4 * math.sin(2 * angle - 0.75)),
            ("Ear.R", BACK, -1.4 * math.sin(2 * angle - 0.75)),
            ("Tail", UP, 6.5 * math.sin(angle - 0.6)),
        ):
            parent = parents[name]
            local = rest[parent].inverted() @ rest[name]
            axis_local = rest[name].to_quaternion().inverted() @ axis
            pose[name] = pose[parent] @ local @ Quaternion(axis_local, math.radians(degrees)).to_matrix().to_4x4()

        targets = {}
        for leg, (contact, stance, lift) in LEGS.items():
            phase = (cycle - contact) % 1
            sole, floor, samples = soles[leg]
            target, pad_pitch = foot_target(sole, phase, stance, lift, stride)
            set_leg(pose, rest, leg, sole, target, pad_pitch)
            targets[leg.replace(".", "Pad.")] = samples, target, floor + target.y - sole.y
        for pad, (samples, target, target_floor) in targets.items():
            settle_paw(pose, inverse_rest, pad, samples, target, target_floor)

        for name in animated:
            local = pose[parents[name]].inverted() @ pose[name] if name in parents else pose[name]
            rotation = local.to_quaternion().normalized()
            if name in previous and rotation.dot(previous[name]) < 0:
                rotation.negate()
            previous[name] = rotation
            tracks[name, "rotation"].append((rotation.x, rotation.y, rotation.z, rotation.w))
            if (name, "translation") in tracks:
                tracks[name, "translation"].append(tuple(local.translation))
    for values in tracks.values():
        values.append(values[0])
    return names, tracks


def bake_walk(input_path, output_path):
    doc, source = read_glb(input_path)
    binary = bytearray(source)
    animations = doc["animations"]
    walks = {animation["name"]: animation for animation in animations if animation["name"] in STRIDES}

    # Reuse the range appended by an earlier bake so rerunning is deterministic.
    old_accessors = {sampler[key] for walk in walks.values() if walk.get("extras", {}).get("contactStrideLength")
                     for sampler in walk["samplers"] for key in ("input", "output")}
    if old_accessors:
        start = min(old_accessors)
        start_view = doc["accessors"][start]["bufferView"]
        old_views = {doc["accessors"][i]["bufferView"] for i in old_accessors}
        if old_accessors == set(range(start, len(doc["accessors"]))) and old_views == set(range(start_view, len(doc["bufferViews"]))):
            del binary[doc["bufferViews"][start_view]["byteOffset"]:]
            del doc["bufferViews"][start_view:]
            del doc["accessors"][start:]

    add_pad_joints(doc, binary)
    time = append_accessor(doc, binary, [(i * DURATION / (SAMPLES - 1),) for i in range(SAMPLES)], "SCALAR")
    for index, (name, stride) in enumerate(STRIDES.items(), start=1):
        walk = walks.get(name)
        if walk is None:
            walk = {"name": name}
            animations.insert(index, walk)
        names, tracks = walk_samples(doc, binary, stride)
        channels, samplers = [], []
        for (bone, path), values in tracks.items():
            output = append_accessor(doc, binary, values, "VEC4" if path == "rotation" else "VEC3")
            channels.append({"sampler": len(samplers), "target": {"node": names[bone], "path": path}})
            samplers.append({"input": time, "output": output, "interpolation": "LINEAR"})
        walk.update(channels=channels, samplers=samplers, extras={"contactStrideLength": stride})

    doc["buffers"][0]["byteLength"] = len(binary)
    encoded = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    encoded += b" " * (-len(encoded) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, 28 + len(encoded) + len(binary), len(encoded), b"JSON")
    Path(output_path).write_bytes(header + encoded + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


if __name__ == "__main__":
    bake_walk(*sys.argv[sys.argv.index("--") + 1:])
