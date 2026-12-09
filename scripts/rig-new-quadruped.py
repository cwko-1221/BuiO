"""Bind and animate a prepared one-mesh quadruped using measured landmarks."""
import argparse
import json
import math
from pathlib import Path
import sys

from mathutils import Matrix, Quaternion, Vector

# Import the existing production contact solver from the CLI module.
from runpy import run_path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from sunny_golden_walk import accessor_layout, append_accessor, read_accessor, read_glb, smooth_edge, sole_points

gait = run_path(str(Path(__file__).with_name("rig-quadruped-pets.py")))
LEGS = gait["LEGS"]
SOCKETS = gait["SOCKETS"]


def normalize_mesh(doc, binary, attributes, fit):
    yaw, pitch = map(math.radians, fit["rotation"])
    rotation = Quaternion((1, 0, 0), pitch) @ Quaternion((0, 1, 0), yaw)
    points = [rotation @ Vector(point) for point in read_accessor(doc, binary, attributes["POSITION"])]
    low, high = [Vector(tuple(bound(p[axis] for p in points) for axis in range(3))) for bound in (min, max)]
    center = Vector(((low.x + high.x) / 2, low.y, (low.z + high.z) / 2))
    scale = 1.53 / (high.y - low.y)
    return [(point - center) * scale for point in points], rotation


def write_vectors(doc, binary, index, values):
    layout, start, stride, count = accessor_layout(doc, index)
    if len(values) != count:
        raise ValueError("Mesh vector count changed during skinning")
    for vertex, vector in enumerate(values):
        layout.pack_into(binary, start + vertex * stride, *vector)
    accessor = doc["accessors"][index]
    if "min" in accessor:
        accessor["min"], accessor["max"] = [
            [bound(value[axis] for value in values) for axis in range(3)] for bound in (min, max)
        ]


def bind_weights(points, legs, fit):
    def limb_distance(point, leg):
        upper, wrist, pad = leg
        t = smooth_edge((point.y - wrist.y) / (upper.y - wrist.y))
        axis = pad.lerp(wrist, smooth_edge((point.y - pad.y) / (wrist.y - pad.y))) if t == 0 else wrist.lerp(upper, t)
        return math.hypot(point.x - axis.x, point.z - axis.z)

    owners = [min(legs, key=lambda name: limb_distance(point, legs[name])) for point in points]
    floors = {name: min(point.y for point, owner in zip(points, owners) if owner == name) for name in legs}
    for point, owner in zip(points, owners):
        point.y -= floors[owner] * (1 - smooth_edge((point.y - .09) / .14))
        upper, wrist, _ = legs[owner]
        distance = limb_distance(point, legs[owner])
        influence = (1 - smooth_edge((point.y - fit["legFade"][0]) / fit["legFade"][1]))
        influence *= 1 - smooth_edge((distance - .092) / .135)
        # Keep the hoof rigid while sharing weight across the wrist and upper leg.
        pad = 1 - smooth_edge((point.y - .056) / .10)
        leg = smooth_edge((point.y - wrist.y + .035) / .115)
        head = smooth_edge((point.z - fit["neckBlend"][0]) / fit["neckBlend"][1])
        head *= smooth_edge((point.y - .28) / .20)
        tail = smooth_edge((fit["tail"][2] - point.z) / .105)
        tail *= 1 - smooth_edge((abs(point.x - fit["tail"][0]) - .07) / .09)
        side = "L" if point.x < fit["head"][0] else "R"
        ear_x, ear_y, ear_z = fit["ears"][side]
        ear = head * smooth_edge((abs(point.x) - abs(ear_x)) / .16)
        ear *= smooth_edge((point.y - ear_y + .05) / .16) * smooth_edge((point.z - ear_z + .12) / .16)
        free = (1 - influence) * (1 - tail)
        entries = {
            owner: influence * (1 - pad) * leg,
            owner.replace(".", "Paw."): influence * (1 - pad) * (1 - leg),
            owner.replace(".", "Pad."): influence * pad,
            "Head": free * (head - ear), f"Ear.{side}": free * ear,
            "Body": free * (1 - head), "Tail": (1 - influence) * tail,
        }
        yield sorted(((bone, w) for bone, w in entries.items() if w > 1e-6), key=lambda pair: -pair[1])[:4]


def add_skin(doc, binary, mesh_node, points, fit, legs, weights):
    joints, inverses = {}, []
    nodes = doc["nodes"]
    world = {}

    def add(name, position, parent=None):
        position = Vector(position)
        index = len(nodes)
        joints[name] = index
        world[name] = position
        local = position - world[parent] if parent else position
        nodes.append({"name": name, "translation": list(local)})
        if parent:
            nodes[joints[parent]].setdefault("children", []).append(index)
        inverses.append(gait["tuples"](Matrix.Translation(-position)))

    add("Body", fit["body"])
    add("Head", fit["head"], "Body")
    for side, position in fit["ears"].items():
        add(f"Ear.{side}", position, "Head")
    add("Tail", fit["tail"], "Body")
    for leg, (upper, wrist, pad) in legs.items():
        paw = leg.replace(".", "Paw.")
        add(leg, upper, "Body")
        add(paw, wrist, leg)
        add(leg.replace(".", "Pad."), pad, paw)
    inverse_accessor = append_accessor(doc, binary, inverses, "MAT4")
    doc["skins"] = [{"joints": list(joints.values()), "inverseBindMatrices": inverse_accessor, "skeleton": joints["Body"]}]
    doc["scenes"][0]["nodes"].append(joints["Body"])
    mesh_node.update(name="PetMesh", skin=0)

    skin_ids = {name: index for index, name in enumerate(joints)}
    data, vectors = bytearray(), []
    for row in weights:
        total = sum(value for _, value in row)
        pair = [(skin_ids[name], value / total) for name, value in row] + [(0, 0)] * (4 - len(row))
        data.extend(index for index, _ in pair)
        vectors.append(tuple(value for _, value in pair))
    view = len(doc["bufferViews"])
    doc["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(data), "target": 34962})
    binary.extend(data)
    attributes = doc["meshes"][0]["primitives"][0]["attributes"]
    attributes["JOINTS_0"] = len(doc["accessors"])
    doc["accessors"].append({"bufferView": view, "componentType": 5121, "count": len(points), "type": "VEC4"})
    attributes["WEIGHTS_0"] = append_accessor(doc, binary, vectors, "VEC4")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("profile", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if args.source.resolve() == args.output.resolve():
        parser.error("Use a separate output GLB")
    fit = json.loads(args.profile.read_text(encoding="utf-8"))
    doc, source = read_glb(args.source)
    binary = bytearray(source)
    if (len(doc.get("nodes", [])) != 1 or doc["scenes"][0]["nodes"] != [0]
            or set(doc["nodes"][0]) - {"mesh", "name"} or doc["nodes"][0].get("mesh") != 0
            or len(doc["meshes"][0]["primitives"]) != 1 or doc.get("skins") or doc.get("animations")):
        raise ValueError("Expected a prepared static GLB with one identity mesh node and one primitive")
    attributes = doc["meshes"][0]["primitives"][0]["attributes"]
    points, rotation = normalize_mesh(doc, binary, attributes, fit)
    legs = {name: tuple(map(Vector, fit["legs"][name])) for name in LEGS}
    weights = list(bind_weights(points, legs, fit))
    write_vectors(doc, binary, attributes["POSITION"], points)
    if "NORMAL" in attributes:
        normal = attributes["NORMAL"]
        write_vectors(doc, binary, normal, [rotation @ Vector(v) for v in read_accessor(doc, binary, normal)])
    if "TANGENT" in attributes:
        tangent = attributes["TANGENT"]
        write_vectors(doc, binary, tangent, [(*tuple(rotation @ Vector(v[:3])), v[3])
                                             for v in read_accessor(doc, binary, tangent)])
    add_skin(doc, binary, doc["nodes"][0], points, fit, legs, weights)
    names, _, _ = gait["rest_bones"](doc)
    sole_points(doc, binary, names, "Pad.")
    rig = {"rigFamily": "quadruped", "pet": fit["pet"], "socketsThree": fit["socketsThree"]}
    gait["add_sockets"](doc, binary, rig)
    gait["canonical_axes"](doc, binary, fit["pet"])
    walk, coast, cycle, front, hind, delay = fit["walk"]
    profile = gait["Anatomy"](
        tuple(legs[name][joint].y for name, joint in (("Fore.L", 0), ("Hind.L", 0), ("Fore.L", 1), ("Hind.L", 1))),
        fit["walk"], fit["run"], fit["lift"], fit["sway"],
    )
    clips = [("Idle", 2.4, None), ("Walk", cycle, walk), ("CoastWalk", cycle, coast),
             ("Run", gait["RUN_DURATION"], gait["run_stride"](profile)),
             ("JumpStart", .23, None), ("JumpAir", .68, None), ("JumpLand", .28, None)]
    bake = gait["bake_animation"]
    doc["animations"] = [bake(doc, binary, name, profile, duration, stride) for name, duration, stride in clips]
    rig.update(coastWalkRate=fit["coastWalkRate"], coastRunRate=gait["RUN_RATE"], runStyle=gait["RUN_STYLE"],
               coastSupport={leg: {"touchdown": phase, "stance": stance}
                             for leg, phase, stance in zip(LEGS, (delay, delay + .5, 0, .5), (front, front, hind, hind))})
    names, parents, rest = gait["rest_bones"](doc)
    rig["joints"] = [{"name": name, "parent": parents.get(name), "position": list(rest[name].translation),
                      "socket": name in SOCKETS} for name in names]
    doc.setdefault("extras", {})["quadrupedRig"] = rig
    gait["write_glb"](args.output, doc, gait["compact_streams"](doc, binary))
    print(f"{fit['pet']}: {len(names)} joints, {len(clips)} animation clips")


if __name__ == "__main__":
    main()
