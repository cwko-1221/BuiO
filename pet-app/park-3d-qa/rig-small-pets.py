"""Bind the park's upright pets and seal while preserving their textured surfaces."""

import sys
from argparse import ArgumentParser
from math import pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector


UPRIGHT = {
    "panda": {"neck": .77, "feet": (-.225, .16), "step": .41, "sole": .115},
    "blue": {"neck": .83, "feet": (-.265, .21), "step": .39, "sole": .084},
    "hamster": {"neck": .69, "feet": (-.25, .22), "step": .32},
    "penguin": {"neck": .79, "feet": (-.218, .208), "step": .28, "sole": .075},
}
STANCE = .62
FPS = 24


def smooth(low, high, value):
    t = min(1, max(0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


parser = ArgumentParser(description=__doc__)
parser.add_argument("pet", choices=[*UPRIGHT, "seal"])
parser.add_argument("source", type=Path)
parser.add_argument("destination", type=Path)
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
pet = args.pet
profile = UPRIGHT.get(pet)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(args.source))
scene = bpy.context.scene
meshes = [obj for obj in scene.objects if obj.type == "MESH"]
points = [obj.matrix_world @ v.co for obj in meshes for v in obj.data.vertices]
low = Vector(tuple(min(p[i] for p in points) for i in range(3)))
high = Vector(tuple(max(p[i] for p in points) for i in range(3)))
origin = Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))
scale = 1.53 / (high.z - low.z)

armature = bpy.data.armatures.new(f"{pet.title()} Skeleton")
rig = bpy.data.objects.new(f"{pet.title()} Rig", armature)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")


def add_bone(name, head, tail, parent=None):
    bone = armature.edit_bones.new(name)
    bone.head, bone.tail = head, tail
    if parent:
        bone.parent = armature.edit_bones[parent]
    return bone


add_bone("Body", (0, 0, .25), (0, 0, .65))
head_y = -.13 if profile else -.41
neck = profile["neck"] if profile else .59
add_bone("Head", (0, head_y, neck), (0, head_y, 1.33), "Body")
add_bone("HatSocket", (0, head_y, 1.50), (0, head_y, 1.62), "Head").use_deform = False
if profile:
    for side, x in zip(("L", "R"), profile["feet"]):
        add_bone(f"Foot.{side}", (x, -.015, .24), (x, -.13, .055), "Body")
    if pet in ("panda", "penguin"):
        for side, sign in (("L", -1), ("R", 1)):
            shoulder, tip = ((.39, .65), (.54, .35)) if pet == "penguin" else ((.29, .68), (.39, .34))
            add_bone(f"Arm.{side}", (sign * shoulder[0], -.005, shoulder[1]),
                     (sign * tip[0], -.035, tip[1]), "Body")
    if pet == "blue":
        # The pearl and both hands share the torso so their contact is stable.
        add_bone("Tail", (0, .18, .27), (.33, .49, .29), "Body")
else:
    for side, sign in (("L", -1), ("R", 1)):
        add_bone(f"Flipper.{side}", (sign * .36, -.31, .17), (sign * .68, -.64, .09), "Body")
    add_bone("Tail", (0, .32, .21), (0, .82, .09), "Body")
bpy.ops.object.mode_set(mode="OBJECT")


def weights(point):
    x, y, z = point
    head = smooth(neck - .09, neck + .105, z)
    side = "L" if x < 0 else "R"
    if profile:
        inner, outer = (.008, .095) if "sole" in profile else (.025, .16)
        foot = (1 - smooth(.085, .33, z)) * smooth(inner, outer, abs(x))
        if pet == "blue":
            pearl = (1 - smooth(-.49, -.31, y)) * (1 - smooth(.72, .84, z))
            head *= 1 - pearl
        remaining = 1 - head
        if pet == "blue":
            tail = smooth(.18, .43, y) * (1 - smooth(.34, .48, z))
            result = {"Tail": tail}
            foot *= 1 - tail
            remaining -= tail
        elif pet in ("panda", "penguin"):
            inner, outer = (.35, .52) if pet == "penguin" else (.24, .43)
            arm = smooth(inner, outer, abs(x)) * smooth(.24, .39, z)
            arm *= (1 - smooth(.64, .79, z)) * (1 - smooth(.10, .29, y))
            result = {f"Arm.{side}": arm}
            remaining -= arm
        else:
            result = {}
        result.update({"Head": head, f"Foot.{side}": foot * remaining, "Body": (1 - foot) * remaining})
    else:
        head *= 1 - smooth(-.09, .29, y)
        tail = smooth(.32, .68, y) * (1 - smooth(.22, .42, z))
        flipper = smooth(.32, .64, abs(x)) * (1 - smooth(.14, .33, z))
        flipper *= 1 - smooth(-.34, -.08, y)
        result = {"Head": head, "Tail": tail, f"Flipper.{side}": flipper,
                  "Body": 1 - head - tail - flipper}
    filtered = {name: value for name, value in result.items() if value > 1e-5}
    total = sum(filtered.values())
    return {name: value / total for name, value in filtered.items()}


def foot_surfaces(adjacency, height):
    regions = []
    unseen = {point for point in adjacency if point[2] <= height}
    while unseen:
        region = [unseen.pop()]
        for point in region:
            neighbors = adjacency[point] & unseen
            unseen.difference_update(neighbors)
            region.extend(neighbors)
        if len(region) >= 20 and min(p[2] for p in region) < .04:
            regions.append(region)
    if len(regions) != 2:
        raise ValueError("Expected one connected surface per foot near the ground")
    regions.sort(key=lambda region: sum(p[0] for p in region) / len(region))
    return {point: f"Foot.{side}" for region, side in zip(regions, ("L", "R")) for point in region}


def bind_upright_feet(mesh, height):
    # Smooth weight transitions around each sole on the welded topology.
    # Vertices at UV seams keep their separate texture coordinates.
    positions = [tuple(round(c, 5) for c in v.co) for v in mesh.vertices]
    adjacency = {position: set() for position in positions}
    for edge in mesh.edges:
        a, b = (positions[i] for i in edge.vertices)
        if a != b:
            adjacency[a].add(b)
            adjacency[b].add(a)
    soles = foot_surfaces(adjacency, height)
    skin = {point: {soles[point]: 1} if point in soles else weights(point) for point in adjacency}
    ankle = [point for point, links in adjacency.items() if point[2] < .36 and point not in soles and links]
    for _ in range(18):
        updated = skin.copy()
        for point in ankle:
            links = adjacency[point]
            blend = .85 * (1 - smooth(.24, .36, point[2]))
            weight = {name: value * (1 - blend) for name, value in skin[point].items()}
            for neighbor in links:
                for name, value in skin[neighbor].items():
                    weight[name] = weight.get(name, 0) + value * blend / len(links)
            updated[point] = weight
        skin = updated
    return [skin[point] for point in positions]


for mesh in meshes:
    world = mesh.matrix_world.copy()
    mesh.parent = rig
    mesh.matrix_world = Matrix.Identity(4)
    groups = {bone.name: mesh.vertex_groups.new(name=bone.name) for bone in armature.bones if bone.use_deform}
    for vertex in mesh.data.vertices:
        vertex.co = (world @ vertex.co - origin) * scale
    skin = bind_upright_feet(mesh.data, profile["sole"]) if profile and "sole" in profile else [weights(v.co) for v in mesh.data.vertices]
    for vertex, influence in zip(mesh.data.vertices, skin):
        strongest = sorted(influence.items(), key=lambda item: item[1], reverse=True)[:4]
        total = sum(value for _, value in strongest)
        for name, value in strongest:
            groups[name].add([vertex.index], value / total, "REPLACE")
    modifier = mesh.modifiers.new("Park pet skeleton", "ARMATURE")
    modifier.object = rig


def move(name, rotation=(0, 0, 0), offset=(0, 0, 0)):
    bone = rig.pose.bones[name]
    basis = bone.bone.matrix_local.to_quaternion()
    bone.rotation_quaternion = basis.inverted() @ Euler(rotation).to_quaternion() @ basis
    bone.location = basis.inverted() @ Vector(offset)


def walk_upright(phase):
    side_sway = sin(2 * pi * phase)
    hop = sin(2 * pi * phase) ** 2
    roll = radians(4.4 if pet == "penguin" else 2.3)
    move("Body", (radians(3), roll * side_sway, 0), (.017 * side_sway, 0, .022 * hop))
    move("Head", (-radians(2), -radians(1.5) * side_sway, radians(2) * side_sway))
    bpy.context.view_layer.update()
    for side, shift in (("L", 0), ("R", .5)):
        step = (phase + shift) % 1
        stroke = profile["step"]
        if step < STANCE:
            travel, lift = step / STANCE - .5, 0
        else:
            t = (step - STANCE) / (1 - STANCE)
            travel = .5 - smooth(0, 1, t)
            travel += (1 - STANCE) / STANCE * t * (1 - t) * (1 - 2 * t)
            lift = (.076 if pet == "hamster" else .095) * sin(pi * t) ** 2
        foot = rig.pose.bones[f"Foot.{side}"]
        rest = foot.bone.matrix_local
        desired = Matrix.Translation((0, stroke * travel, lift)) @ rest
        foot.matrix_basis = foot.bone.convert_local_to_pose(
            desired, rest, parent_matrix=foot.parent.matrix,
            parent_matrix_local=foot.parent.bone.matrix_local, invert=True,
        )
        if pet in ("panda", "penguin"):
            move(f"Arm.{side}", (radians(12) * sin(2 * pi * step), 0, 0))
    if pet == "blue":
        move("Tail", (0, 0, radians(9) * side_sway))


def swim_on_land(phase):
    wave = sin(phase * 2 * pi)
    paddle = sin(phase * 2 * pi + .55)
    move("Body", (radians(3.25) * wave, 0, 0), (0, 0, .036 + .030 * wave))
    move("Head", (radians(4) * paddle, 0, 0))
    move("Tail", (radians(-10) * paddle, 0, radians(3) * wave))
    for side, sign in (("L", -1), ("R", 1)):
        move(f"Flipper.{side}", (radians(9) * wave, 0, sign * radians(16) * paddle),
             (0, .085 * paddle, .03 * max(0, wave)))


def make_clip(name, frames):
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    for frame in range(1, frames + 2):
        phase = (frame - 1) / frames
        scene.frame_set(frame)
        for bone in rig.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
        if name == "Idle":
            breath = .006 * (1 - sin(2 * pi * phase + pi / 2))
            move("Body", offset=(0, 0, breath))
            move("Head", (radians(1.5) * sin(2 * pi * phase), 0, 0))
        elif profile:
            walk_upright(phase)
        else:
            swim_on_land(phase)
        for bone in rig.pose.bones:
            if bone.bone.use_deform:
                for prop in ("location", "rotation_quaternion"):
                    bone.keyframe_insert(data_path=prop, frame=frame, group=bone.name)
    for curve in action.layers[0].strips[0].channelbag(action.slots[0]).fcurves:
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 1, action)
    track.mute = True


scene.render.fps = FPS
rig.animation_data_create()
walk_frames = FPS if profile else 28
rig["walkGroundSpeed"] = profile["step"] * FPS / (STANCE * walk_frames) if profile else 1.0
make_clip("Idle", 2 * FPS)
make_clip("Walk", walk_frames)
for track in rig.animation_data.nla_tracks:
    track.mute = False
scene.frame_set(1)
bpy.ops.export_scene.gltf(
    filepath=str(args.destination), export_format="GLB", export_animations=True,
    export_animation_mode="NLA_TRACKS", export_extras=True, export_image_format="AUTO",
)
