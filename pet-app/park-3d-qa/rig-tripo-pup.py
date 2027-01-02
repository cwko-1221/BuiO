"""Fit the preview's puppy skeleton to a Tripo GLB and preserve its textured mesh."""
import sys
from argparse import ArgumentParser
from heapq import heapify, heappop, heappush
from math import atan2, exp, inf, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.kdtree import KDTree


PAW_HEIGHT = .175
ANKLE_HEIGHT = .232
WALK_SWING = .38

folder = Path(__file__).parent
parser = ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path)
parser.add_argument("destination", type=Path)
parser.add_argument("--preserve-shape", action="store_true", help="Keep the source puppy's proportions")
parser.add_argument("--stride-length", type=float, help="Paw travel with a constant-speed ground stroke")
parser.add_argument("--pig-head", action="store_true", help="Fit the pig's neck and bind its face to one bone")
parser.add_argument("--species", choices=("turtle", "kitten", "rabbit"), help="Fit the head for a specific pet shape")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
if args.stride_length is not None and not 0 < args.stride_length < 1.53:
    parser.error("--stride-length must be between zero and the normalized puppy height")

# Each neck height rises toward the back, where the head blends into the torso.
HEAD_FITS = {
    "pig": ((0, -.255, .76), (.665, .235, -.34, .245), (.29, .48)),
    "turtle": ((0, -.37, .84), (.735, .36, -.48, .02), (.045, .24)),
    "kitten": ((.125, -.25, .68), (.655, .27, -.32, .15), (.09, .25)),
    "rabbit": ((0, -.24, .73), (.65, .26, -.34, .14), (.24, .43)),
}
head_fit = HEAD_FITS.get("pig" if args.pig_head else args.species)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(folder / "golden-pup.glb"))
rig = next(obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE")
rig.data.pose_position = "REST"
proxy_meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]


def limits(coordinates):
    return (
        Vector(tuple(min(point[axis] for point in coordinates) for axis in range(3))),
        Vector(tuple(max(point[axis] for point in coordinates) for axis in range(3))),
    )


samples = []
for mesh in proxy_meshes:
    for vertex in mesh.data.vertices:
        weights = [(mesh.vertex_groups[group.group].name, group.weight) for group in vertex.groups]
        samples.append((mesh.matrix_world @ vertex.co, weights))
proxy_low, proxy_high = limits([point for point, _ in samples])

before_import = set(bpy.context.scene.objects)
bpy.ops.import_scene.gltf(filepath=str(args.source))
imported = set(bpy.context.scene.objects) - before_import
pet_meshes = [obj for obj in imported if obj.type == "MESH"]
if not pet_meshes:
    raise ValueError("The Tripo file contains no mesh")
points = [mesh.matrix_world @ vertex.co for mesh in pet_meshes for vertex in mesh.data.vertices]
low, high = limits(points)
base = Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))
size = 1.53 / (high.z - low.z)
target_low, target_high = ((bound - base) * size for bound in (low, high))


def fit(point):
    return Vector(tuple(
        target_low[axis] + (point[axis] - proxy_low[axis]) / (proxy_high[axis] - proxy_low[axis])
        * (target_high[axis] - target_low[axis]) for axis in range(3)
    ))


def smooth_range(low, high, value):
    weight = max(0, min(1, (value - low) / (high - low)))
    return weight * weight * (3 - 2 * weight)


def foot_stroke(step, stride_length):
    if stride_length is None:
        swing = .40
        travel = .5 - smooth_range(0, swing, step) + smooth_range(swing, 1, step)
        return .22 * travel, .11 * sin(pi * min(1, step / swing)) ** 2, 0

    swing = WALK_SWING
    stance = 1 - swing
    if step >= swing:
        return stride_length * ((step - swing) / stance - .5), 0, 0

    t = step / swing
    # Match the ground stroke velocity at both ends of the swing.
    travel = .5 - smooth_range(0, 1, t) + (swing / stance) * t * (1 - t) * (1 - 2 * t)
    lift = (.09 + .10 * stride_length) * sin(pi * t) ** 2
    pitch = radians(24) * stride_length * sin(2 * pi * t) * sin(pi * t)
    return stride_length * travel, lift, pitch


def fit_walk_stride(rig, paw_centers, stride_length):
    # The proxy's diagonal stride crosses the Tripo puppy's much larger paws.
    # Offset same-side steps and keep the supporting paws level against the ground.
    walk = bpy.data.actions["Walk"]
    channelbag = walk.layers[0].strips[0].channelbag(walk.slots[0])
    delay = .15 if stride_length is None else .16
    phases = {"Hind.L": 0, "Fore.L": delay, "Hind.R": .50, "Fore.R": .50 + delay}
    if args.species == "rabbit":
        phases = {"Hind.L": 0, "Hind.R": .025, "Fore.L": .31, "Fore.R": .335}
    legs = []
    for name, phase in phases.items():
        pair, side = name.split(".")
        upper = rig.pose.bones[name]
        paw = rig.pose.bones[f"{pair}Paw.{side}"]
        center = paw_centers[paw.name]
        axis = upper.bone.matrix_local.to_3x3().inverted() @ Vector((1, 0, 0))
        legs.append((upper, paw, axis, center, phase))

    paths = {bone.path_from_id(prop) for upper, paw, *_ in legs
             for bone in (upper, paw) for prop in ("rotation_quaternion", "location", "scale")}
    body = rig.pose.bones["Body"]
    if args.species == "rabbit":
        paths.add(body.path_from_id("location"))
    start, end = map(int, walk.frame_range)
    for curve in list(channelbag.fcurves):
        if curve.data_path in paths:
            channelbag.fcurves.remove(curve)

    scene = bpy.context.scene
    if stride_length is not None:
        seconds = (end - start) * scene.render.fps_base / scene.render.fps
        rig["walkGroundSpeed"] = stride_length / ((1 - WALK_SWING) * seconds)
    previous_action = rig.animation_data.action
    rig.animation_data.action = walk
    rig.animation_data.action_slot = walk.slots[0]
    for frame in range(start, end + 1):
        scene.frame_set(frame)
        phase = (frame - start) / (end - start)
        if args.species == "rabbit":
            lift = .085 * sin(pi * min(1, phase / .67)) ** 2
            body.location = body.bone.matrix_local.to_3x3().inverted() @ Vector((0, 0, lift))
            body.keyframe_insert(data_path="location", frame=frame, group="Body")
            bpy.context.view_layer.update()
        for upper, paw, axis, center, delay in legs:
            step = (phase - delay) % 1
            stride, lift, pitch = foot_stroke(step, stride_length)
            spacing = .065 if upper.name.startswith("Hind") else -.055
            if args.species == "rabbit":
                spacing *= .4
            offset = Vector((.014 if paw.name.endswith(".R") else -.014, stride + spacing, lift))

            upper_rest = upper.bone.matrix_local
            paw_rest = paw.bone.matrix_local
            angle = atan2(offset.y, upper_rest.translation.z - center.z)
            upper.rotation_quaternion = Quaternion(axis, angle)
            parent = upper.parent
            upper_pose = parent.matrix @ parent.bone.matrix_local.inverted() @ upper_rest
            upper_pose @= upper.rotation_quaternion.to_matrix().to_4x4()
            paw_pose = Matrix.Translation(center + offset) @ Matrix.Rotation(pitch, 4, "X")
            paw_pose @= Matrix.Translation(-center) @ paw_rest
            basis = paw.bone.convert_local_to_pose(
                paw_pose, paw_rest,
                parent_matrix=upper_pose, parent_matrix_local=upper_rest, invert=True,
            )
            paw.location = basis.to_translation()
            paw.rotation_quaternion = basis.to_quaternion()
            upper.keyframe_insert(data_path="rotation_quaternion", frame=frame, group=upper.name)
            paw.keyframe_insert(data_path="location", frame=frame, group=paw.name)
            paw.keyframe_insert(data_path="rotation_quaternion", frame=frame, group=paw.name)

    for curve in channelbag.fcurves:
        if curve.data_path in paths:
            for point in curve.keyframe_points:
                point.interpolation = "LINEAR"
    rig.animation_data.action = previous_action
    scene.frame_set(start)


def compact_body(point):
    # Blender Y runs from muzzle to tail. Bring the hips forward.
    result = point.copy()
    result.y -= .27 * smooth_range(-.28, .46, point.y)
    result.y += .135
    return result


def shape_point(point):
    return point.copy() if args.preserve_shape else compact_body(point)


def paw_weights(point):
    # The two pairs are visibly separated near floor height. Match the
    # actual Tripo feet before blending back into the shoulders and hips.
    right = smooth_range(-.16, .16, point.x)
    hind = smooth_range(.016, .191, point.y)
    paw = 1 - smooth_range(.13, .32, point.z)
    return {
        suffix: side * limb * amount
        for letter, side in (("L", 1 - right), ("R", right))
        for name, limb in (("Fore", 1 - hind), ("Hind", hind))
        for suffix, amount in ((f"{name}.{letter}", 1 - paw), (f"{name}Paw.{letter}", paw))
    }


def shift_weights(weights, accepts, strength, destination="Body"):
    for name in tuple(weights):
        if name != destination and accepts(name):
            shifted = weights[name] * strength
            weights[destination] = weights.get(destination, 0) + shifted
            weights[name] -= shifted


def normalize(weights):
    total = sum(weights.values())
    return {name: value / total for name, value in weights.items() if value > .00001}


def foot_islands(positions, adjacency, height):
    remaining = {index for index, point in enumerate(positions) if point.z <= height}
    feet = []
    while remaining:
        start = remaining.pop()
        island = [start]
        for index in island:
            connected = adjacency[index] & remaining
            remaining.difference_update(connected)
            island.extend(connected)
        if len(island) < 20:
            continue
        if not any(positions[index].z <= .085 for index in island):
            continue
        foot = [positions[index] for index in island if positions[index].z <= PAW_HEIGHT]
        if not foot:
            continue
        center = sum(foot, Vector()) / len(foot)
        feet.append((center, island))
    return feet


def paw_islands(positions, adjacency):
    # The cat's front legs meet just above the paws. Try the lower cut when
    # the higher cut includes mesh that connects two legs.
    for height in (ANKLE_HEIGHT, PAW_HEIGHT):
        feet = sorted(foot_islands(positions, adjacency, height), key=lambda foot: foot[0].y)
        if len(feet) == 4 and feet[2][0].y - feet[1][0].y > .10:
            paws = {}
            for leg, pair in (("Fore", feet[:2]), ("Hind", feet[2:])):
                # The mesh center can be offset by a lopsided tail or accessory.
                for side, (center, island) in zip(("L", "R"), sorted(pair, key=lambda foot: foot[0].x)):
                    paws[f"{leg}Paw.{side}"] = (f"{leg}.{side}", center, island)
            return paws, height
    raise ValueError("Expected four separate paws below the ankles")


def hold_paw(weights, owner, height):
    if owner is None:
        return weights
    if args.stride_length is not None:
        return {owner[0]: 1} if height <= PAW_HEIGHT else weights
    strength = 1 - smooth_range(PAW_HEIGHT, ANKLE_HEIGHT, height)
    paw, leg = owner
    calf = smooth_range(PAW_HEIGHT, .27, height)
    corrected = {name: value * (1 - strength) for name, value in weights.items()}
    corrected[paw] = corrected.get(paw, 0) + strength * (1 - calf)
    corrected[leg] = corrected.get(leg, 0) + strength * calf
    return corrected


def skin_topology(mesh):
    # glTF repeats some positions at UV seams. Share their neighborhood so
    # texture boundaries cannot move apart when the puppy changes pose.
    by_position = {}
    position_ids = []
    positions = []
    for vertex in mesh.vertices:
        coordinate = vertex.co
        key = tuple(round(axis, 5) for axis in coordinate)
        index = by_position.get(key)
        if index is None:
            index = len(positions)
            by_position[key] = index
            positions.append(coordinate.copy())
        position_ids.append(index)

    adjacency = [set() for _ in positions]
    for edge in mesh.edges:
        a, b = (position_ids[index] for index in edge.vertices)
        if a != b:
            adjacency[a].add(b)
            adjacency[b].add(a)

    return position_ids, positions, adjacency


def guide_stride_skin(positions, adjacency, owners, weights, belly_span):
    # Follow the connected leg surface out of each paw. On a wide swing,
    # blending by a vertex's left/right coordinate alone pulls the inner calf
    # in the direction of the opposite foot.
    top = .48
    distances = {}
    for owner in sorted(set(owners.values())):
        starts = [index for index, foot in owners.items() if foot == owner and positions[index].z <= PAW_HEIGHT]
        path = dict.fromkeys(starts, 0)
        queue = [(0, index) for index in starts]
        heapify(queue)
        while queue:
            distance, index = heappop(queue)
            if distance != path[index]:
                continue
            for other in adjacency[index]:
                if positions[other].z >= top:
                    continue
                length = distance + (positions[other] - positions[index]).length
                if length < path.get(other, inf):
                    path[other] = length
                    heappush(queue, (length, other))
        distances[owner] = path

    for index, point in enumerate(positions):
        if belly_span and index not in owners and point.z <= PAW_HEIGHT:
            fore, hind = belly_span
            if fore < point.y < hind:
                weights[index] = {"Body": 1}
        if not PAW_HEIGHT < point.z < top:
            continue
        paths = [(owner, path[index]) for owner, path in distances.items() if index in path]
        if not paths:
            continue
        shortest = min(length for _, length in paths)
        likelihoods = [(owner, exp((shortest - length) / .07)) for owner, length in paths]
        total = sum(value for _, value in likelihoods)
        guide = 1 - smooth_range(.30, top, point.z)
        calf = smooth_range(PAW_HEIGHT, .34, point.z)
        guided = {name: value * (1 - guide) for name, value in weights[index].items()}
        for (paw, leg), likelihood in likelihoods:
            influence = guide * likelihood / total
            guided[paw] = guided.get(paw, 0) + influence * (1 - calf)
            guided[leg] = guided.get(leg, 0) + influence * calf
        if belly_span:
            fore, hind = belly_span
            belly = smooth_range(fore - .13, fore + .13, point.y)
            belly *= 1 - smooth_range(hind - .13, hind + .13, point.y)
            shift_weights(guided, is_limb, belly)
        weights[index] = guided


def relax_skin(positions, adjacency, owners, initial, belly_span):
    if args.stride_length is not None:
        guide_stride_skin(positions, adjacency, owners, initial, belly_span)
    weights = [hold_paw(seed, owners.get(index), positions[index].z) for index, seed in enumerate(initial)]
    for _ in range(10):
        updated = []
        for index, (seed, neighbors) in enumerate(zip(weights, adjacency)):
            point = positions[index]
            ankle = smooth_range(.06, .16, point.z)
            face = 1 - .70 * smooth_range(1.01, 1.24, point.z)
            blend = (.10 + ankle * .58) * face
            if not neighbors:
                updated.append(seed)
                continue
            result = {name: value * (1 - blend) for name, value in seed.items()}
            factor = blend / len(neighbors)
            for other in neighbors:
                for name, value in weights[other].items():
                    result[name] = result.get(name, 0) + value * factor
            updated.append(hold_paw(result, owners.get(index), point.z))
        weights = updated
    return weights


def is_limb(name):
    return name.startswith(("Fore", "Hind"))


def bind_head_shape(weights, point):
    # Lock the face and ears to the head while fading into the torso at the neck.
    _, (neck_height, rise, front, rear), back_edge = head_fit
    neck = neck_height + rise * smooth_range(front, rear, point.y)
    weight = smooth_range(neck - .15, neck, point.z)
    weight *= 1 - smooth_range(*back_edge, point.y)
    if args.species == "turtle":
        shell = smooth_range(-.38, -.15, point.y) * smooth_range(.30, .57, point.z)
        shift_weights(weights, lambda name: name != "Body", shell)
    if args.species == "rabbit":
        ear = smooth_range(.42, .55, abs(point.x)) * smooth_range(.49, .61, point.z)
        weight = max(weight, ear)
    shift_weights(weights, lambda name: name != "Head", weight, "Head")


prepared_meshes = []
paw_centers = {}
for mesh in pet_meshes:
    world = mesh.matrix_world.copy()
    mesh.parent = None
    mesh.matrix_world.identity()
    mesh.vertex_groups.clear()
    for vertex in mesh.data.vertices:
        vertex.co = (world @ vertex.co - base) * size

    position_ids, positions, adjacency = skin_topology(mesh.data)
    paws, foot_height = paw_islands(positions, adjacency)
    owners = {}
    compact_positions = [shape_point(point) for point in positions]
    for paw, (leg, center, island) in paws.items():
        compact_center = shape_point(center)
        paw_centers[paw] = compact_center
        offset = compact_center.y - center.y
        for index in island:
            point = positions[index]
            blend = smooth_range(PAW_HEIGHT, ANKLE_HEIGHT, point.z)
            # Translate the whole paw by the same amount. Blend the body
            # correction back in over the ankle above the paw.
            compact = compact_positions[index]
            compact.y = (point.y + offset) * (1 - blend) + compact.y * blend
            owners[index] = (paw, leg)
    belly_span = None
    if foot_height == PAW_HEIGHT or args.species == "rabbit":
        # A low abdomen lies close to short legs in mesh distance. Keep its
        # center attached to the torso while the neighboring paws push off.
        fore = max(compact_positions[index].y for index, (paw, _) in owners.items() if paw.startswith("Fore"))
        hind = min(compact_positions[index].y for index, (paw, _) in owners.items() if paw.startswith("Hind"))
        if fore < hind:
            belly_span = (fore, hind)
    prepared_meshes.append((mesh, position_ids, positions, compact_positions, adjacency, owners, belly_span))

tree = KDTree(len(samples))
for index, (point, _) in enumerate(samples):
    tree.insert(fit(point), index)
tree.balance()

bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
to_local = rig.matrix_world.inverted()
for bone in rig.data.edit_bones:
    bone.head = to_local @ shape_point(fit(rig.matrix_world @ bone.head))
    bone.tail = to_local @ shape_point(fit(rig.matrix_world @ bone.tail))

if head_fit:
    head = rig.data.edit_bones["Head"]
    offset = to_local @ Vector(head_fit[0]) - head.head
    head.head += offset
    head.tail += offset

for letter in ("L", "R"):
    for name in ("Fore", "Hind"):
        hind = name == "Hind"
        foot = paw_centers[f"{name}Paw.{letter}"]
        upper = rig.data.edit_bones[f"{name}.{letter}"]
        lower = rig.data.edit_bones[f"{name}Paw.{letter}"]
        upper_root = rig.matrix_world @ upper.head
        upper_root.x = foot.x * .86
        upper_root.y = foot.y + (.035 if hind else .016)
        joint = Vector((foot.x, foot.y + (-.041 if hind else .025), .29))
        upper.head = to_local @ upper_root
        upper.tail = to_local @ joint
        lower.head = to_local @ joint
        lower.tail = to_local @ Vector((foot.x, foot.y, .089))

crown = [point for point in points if point.z >= high.z - .045 and abs(point.x - base.x) < .17]
hat = rig.data.edit_bones.get("HatSocket")
if hat and crown:
    fit_y = (sum(point.y for point in crown) / len(crown) - base.y) * size
    hat.head = to_local @ shape_point(Vector((0, fit_y, 1.53)))
    hat.tail = to_local @ shape_point(Vector((0, fit_y, 1.67)))
bpy.ops.object.mode_set(mode="OBJECT")

for mesh, position_ids, positions, compact_positions, adjacency, owners, belly_span in prepared_meshes:
    groups = {}
    initial = []
    for coordinate, compact in zip(positions, compact_positions):
        weights = {}
        for _, index, distance in tree.find_n(coordinate, 14):
            adjustment = 1 / (distance + .021) ** 2
            for name, influence in samples[index][1]:
                weights[name] = weights.get(name, 0) + influence * adjustment
        weights = normalize(weights)
        shift_weights(weights, is_limb, smooth_range(.44, .74, compact.z))
        direct = 1 - smooth_range(.29, .65, compact.z)
        if direct > 0:
            weights = {name: value * (1 - direct) for name, value in weights.items()}
            for name, value in paw_weights(compact).items():
                weights[name] = weights.get(name, 0) + value * direct
        tail_base = smooth_range(.25, .42, compact.y) * smooth_range(.33, .53, compact.z)
        tail_base *= 1 - smooth_range(.07, .23, abs(compact.x))
        belly = (1 - smooth_range(.04, .21, abs(compact.x))) * smooth_range(.14, .35, compact.z)
        shift_weights(weights, is_limb, max(tail_base, belly))
        face = smooth_range(.76, 1.04, compact.z) * (1 - smooth_range(.12, .34, compact.y))
        shift_weights(weights, lambda name: is_limb(name) or name in ("Body", "Tail"), face, "Head")
        initial.append(normalize(weights))

    skin = relax_skin(compact_positions, adjacency, owners, initial, belly_span)
    if head_fit:
        for point, weights in zip(compact_positions, skin):
            bind_head_shape(weights, point)
    for vertex, index in zip(mesh.data.vertices, position_ids):
        vertex.co = compact_positions[index]
        weights = skin[index]
        strongest = sorted(weights.items(), key=lambda pair: pair[1], reverse=True)[:4]
        total = sum(value for _, value in strongest)
        for name, value in strongest:
            if name not in groups:
                groups[name] = mesh.vertex_groups.new(name=name)
            groups[name].add([vertex.index], value / total, "REPLACE")
    mesh.name = "Tripo Golden Puppy"
    mesh.parent = rig
    mesh.matrix_parent_inverse = rig.matrix_world.inverted()
    armature = mesh.modifiers.new("Preview puppy skeleton", "ARMATURE")
    armature.object = rig
    for polygon in mesh.data.polygons:
        polygon.use_smooth = True

for obj in [*proxy_meshes, *(obj for obj in imported if obj.type != "MESH")]:
    bpy.data.objects.remove(obj, do_unlink=True)

rig.data.pose_position = "POSE"
fit_walk_stride(rig, paw_centers, args.stride_length)
print("Preview skeleton and actions:",
      [bone.name for bone in rig.data.bones], [action.name for action in bpy.data.actions])
bpy.ops.export_scene.gltf(
    filepath=str(args.destination),
    export_format="GLB",
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_extras=True,
    export_image_format="AUTO",
)
