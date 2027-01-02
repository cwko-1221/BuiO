"""Build the local golden puppy prototype as an animated, Y-up GLB."""
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree


bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, roughness=0.74):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    shader = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = mat.diffuse_color
    shader.inputs["Roughness"].default_value = roughness
    return mat


gold = material("Honey fur", (0.72, 0.305, 0.066))
ginger = material("Toasted ears", (0.53, 0.189, 0.037))
cream = material("Cream fur", (0.98, 0.78, 0.49))
dark = material("Nose and pupils", (0.025, 0.012, 0.008), 0.36)
brown = material("Warm iris", (0.15, 0.057, 0.018), 0.43)
glint = material("Eye glint", (0.98, 0.91, 0.78), 0.4)
pink = material("Tongue", (0.86, 0.20, 0.20))

rig_data = bpy.data.armatures.new("Puppy skeleton")
rig = bpy.data.objects.new("GoldenPup", rig_data)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")


def bone(name, head, tail, parent=None):
    result = rig_data.edit_bones.new(name)
    result.head, result.tail = head, tail
    if parent:
        result.parent = rig_data.edit_bones[parent]


bone("Body", (0, 0.10, 0.70), (0, -0.38, 0.70))
bone("Head", (0, -0.43, 0.82), (0, -0.43, 1.25), "Body")
bone("Ear.L", (-0.30, -0.42, 1.24), (-0.49, -0.47, 0.88), "Head")
bone("Ear.R", (0.30, -0.42, 1.24), (0.49, -0.47, 0.88), "Head")
bone("Tail", (0, 0.56, 0.70), (0, 0.94, 1.06), "Body")
bone("HatSocket", (0, -0.55, 1.54), (0, -0.55, 1.68), "Head")

legs = []
for x, side in ((-0.22, "L"), (0.22, "R")):
    for y, limb in ((-0.38, "Fore"), (0.38, "Hind")):
        name = f"{limb}.{side}"
        lower = f"{limb}Paw.{side}"
        knee_y = y + (0.012 if limb == "Fore" else -0.048)
        bone(name, (x, y, 0.58), (x, knee_y, 0.29), "Body")
        bone(lower, (x, knee_y, 0.29), (x, y, 0.10), name)
        legs.append((x, y, knee_y, name, lower))

bpy.ops.object.mode_set(mode="OBJECT")
pieces = []


def oval(name, origin, size, surface, bind, tilt=(0, 0, 0)):
    segments, rings = (16, 10) if max(size) < .18 else (24, 14)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=origin)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    obj.rotation_euler = tuple(map(radians, tilt))
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(surface)
    for face in obj.data.polygons:
        face.use_smooth = True
    group = obj.vertex_groups.new(name=bind)
    group.add([vertex.index for vertex in obj.data.vertices], 1.0, "REPLACE")
    pieces.append(obj)


def join(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    return bpy.context.object


def smoothstep(low, high, value):
    t = max(0, min(1, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def painted_mesh(obj, material_name, color_at):
    colors = obj.data.color_attributes.new(name="Fur", type="BYTE_COLOR", domain="POINT")
    for vertex, color in zip(obj.data.vertices, colors.data):
        color.color = (*color_at(obj.matrix_world @ vertex.co), 1)
    mat = material(material_name, (1, 1, 1))
    nodes = mat.node_tree.nodes
    attribute = nodes.new("ShaderNodeVertexColor")
    attribute.layer_name = "Fur"
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    mat.node_tree.links.new(attribute.outputs["Color"], shader.inputs["Base Color"])
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def fur(xyz):
    x, y, z = xyz
    side = abs(x)
    stripe_width = 0.052 + 0.036 * smoothstep(1.29, 0.97, z)
    stripe = (1 - smoothstep(stripe_width - .018, stripe_width + .023, side)) * smoothstep(1.46, 1.32, z)
    chin = (1 - smoothstep(.17, .27, side)) * smoothstep(1.06, .90, z)
    face = max(stripe, chin) * smoothstep(-.69, -.82, y) * smoothstep(.79, .91, z)
    bib = (1 - smoothstep(.16 + .07 * (z - .6), .22 + .07 * (z - .6), side))
    bib *= smoothstep(-.41, -.56, y) * smoothstep(.40, .61, z) * smoothstep(1.02, .82, z)
    toes = smoothstep(.20, .135, z)
    cream_factor = max(face, bib, toes)
    tint = .87 + .13 * smoothstep(.12, 1.39, z)
    tint += .029 * sin(x * 70 + z * 8) * sin(y * 25 - z * 21)
    undercoat = Vector((.57, .218, .045))
    base = Vector(gold.diffuse_color[:3]).lerp(undercoat, smoothstep(-.01, .48, y) * .26)
    return base.lerp(Vector(cream.diffuse_color[:3]), cream_factor) * tint


def fuse_coat():
    samples = []
    for part in pieces:
        bind = part.vertex_groups[0].name
        samples += [(part.matrix_world @ vertex.co, bind) for vertex in part.data.vertices]
    tree = KDTree(len(samples))
    for index, (coordinate, _) in enumerate(samples):
        tree.insert(coordinate, index)
    tree.balance()
    obj = join(pieces)
    obj.name = "Continuous coat"
    obj.data.remesh_voxel_size = .028
    bpy.ops.object.voxel_remesh()
    smooth = obj.modifiers.new("Polish fused coat", "SMOOTH")
    smooth.factor = 1.15
    smooth.iterations = 6
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    decimate = obj.modifiers.new("Game mesh", "DECIMATE")
    decimate.ratio = .62
    bpy.ops.object.modifier_apply(modifier=decimate.name)
    obj.vertex_groups.clear()
    groups = {name: obj.vertex_groups.new(name=name) for name in dict.fromkeys(name for _, name in samples)}
    for vertex in obj.data.vertices:
        weights = {}
        for _, index, distance in tree.find_n(obj.matrix_world @ vertex.co, 14):
            name = samples[index][1]
            weights[name] = weights.get(name, 0) + 1 / (distance + .022) ** 2
        strongest = sorted(weights.items(), key=lambda pair: pair[1], reverse=True)[:4]
        total = sum(value for _, value in strongest)
        for name, value in strongest:
            groups[name].add([vertex.index], value / total, "REPLACE")
    for face in obj.data.polygons:
        face.use_smooth = True
    painted_mesh(obj, "Painted honey and cream coat", fur)
    pieces[:] = [obj]


def loft(name, rings, bind, paint):
    vertices, faces = [], []
    for index, (location, width, depth) in enumerate(rings):
        previous = Vector(rings[max(0, index - 1)][0])
        following = Vector(rings[min(index + 1, len(rings) - 1)][0])
        tangent = (following - previous).normalized()
        cross = Vector((1, 0, 0))
        cross = (cross - tangent * cross.dot(tangent)).normalized()
        other = tangent.cross(cross)
        for sector in range(20):
            angle = 2 * pi * sector / 20
            vertices.append(Vector(location) + cross * (cos(angle) * width) + other * (sin(angle) * depth))
            if index:
                start = index * 20
                after = (sector + 1) % 20
                faces.append((start - 20 + sector, start - 20 + after, start + after, start + sector))
    faces += [tuple(reversed(range(20))), tuple(range(len(vertices) - 20, len(vertices)))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for face in mesh.polygons:
        face.use_smooth = True
    group = obj.vertex_groups.new(name=bind)
    group.add(list(range(len(vertices))), 1, "REPLACE")
    bpy.context.view_layer.objects.active = obj
    refine = obj.modifiers.new("Soft fur edges", "SUBSURF")
    refine.levels = 1
    bpy.ops.object.modifier_apply(modifier=refine.name)
    painted_mesh(obj, name + " painted fur", paint)
    pieces.append(obj)


oval("Barrel", (0, 0.03, 0.59), (0.319, 0.60, 0.31), gold, "Body")
oval("Rump", (0, 0.37, 0.55), (0.325, 0.37, 0.326), gold, "Body")
oval("Chest", (0, -0.35, 0.64), (0.284, 0.31, 0.36), gold, "Body")
oval("Neck", (0, -0.43, 0.85), (0.25, 0.31, 0.25), gold, "Head")
oval("Head shape", (0, -0.54, 1.12), (0.393, 0.355, 0.388), gold, "Head")
oval("Swept crown", (-.05, -.559, 1.473), (.149, .162, .080), gold, "Head", (-7, -22, -22))
oval("Crown tip", (-.12, -.503, 1.486), (.109, .099, .049), gold, "Head", (12, -29, -14))
oval("Right crown", (.112, -.532, 1.444), (.102, .112, .055), gold, "Head", (0, 20, 15))
oval("Cheeks", (0, -0.65, 1.004), (0.345, 0.266, 0.269), gold, "Head")
oval("Muzzle", (0, -0.819, 0.978), (0.222, 0.165, 0.123), cream, "Head")

for x, y, knee_y, name, lower in legs:
    oval(name, (x, (y + knee_y) / 2, 0.435), (0.134, 0.161, 0.246), gold, name)
    oval(lower, (x, y - 0.022, 0.238), (0.106, 0.111, 0.174), gold, lower)
    oval(f"{lower} toes", (x, y - 0.071, 0.107), (0.128, 0.153, 0.114), cream, lower)

fuse_coat()
oval("Mouth", (0, -0.951, 0.932), (0.112, 0.032, 0.054), brown, "Head")
oval("Tongue", (0, -0.966, 0.906), (0.052, 0.023, 0.053), pink, "Head", (-14, 0, 0))
oval("Nose", (0, -0.97, 1.022), (0.075, 0.027, 0.042), dark, "Head")
oval("Nose light", (-0.019, -0.994, 1.036), (0.020, 0.006, 0.009), brown, "Head")

loft("Tapered tail coat", [
    ((0, .59, .66), .04, .053), ((0, .71, .75), .095, .10),
    ((0, .83, .88), .126, .14), ((.015, .86, 1.03), .124, .125),
    ((.052, .82, 1.15), .081, .084), ((.087, .78, 1.21), .037, .044),
    ((.102, .755, 1.244), .006, .006),
], "Tail", lambda p: Vector(gold.diffuse_color[:3]).lerp(Vector(cream.diffuse_color[:3]), smoothstep(.91, 1.18, p.z)))

for sign, side in ((-1, "L"), (1, "R")):
    loft(f"Draped ear {side}", [
        ((sign * .245, -.558, 1.388), .036, .062), ((sign * .329, -.563, 1.337), .070, .135),
        ((sign * .414, -.552, 1.225), .114, .156), ((sign * .468, -.557, 1.092), .143, .135),
        ((sign * .479, -.589, .975), .130, .116), ((sign * .435, -.617, .887), .082, .081),
        ((sign * .396, -.631, .844), .014, .015),
    ], f"Ear.{side}", lambda p: Vector(ginger.diffuse_color[:3]).lerp(
        Vector(gold.diffuse_color[:3]), .17 + .55 * smoothstep(-.75, -.54, p.y) + .10 * sin(p.z * 19)))
    oval(f"Iris {side}", (sign * .181, -.837, 1.159), (.098, .043, .107), brown, "Head",
         (-9, 0, sign * 20))
    oval(f"Pupil {side}", (sign * .181, -.871, 1.168), (.062, .023, .079), dark, "Head",
         (-9, 0, sign * 14))
    oval(f"Glint {side}", (sign * .181 - .021, -.889, 1.198), (.024, .008, .030), glint, "Head")
    oval(f"Small glint {side}", (sign * .181 + .025, -.885, 1.132), (.010, .006, .012), glint, "Head")

skin = join(pieces)
skin.name = "Puppy skin"
skin.parent = rig
modifier = skin.modifiers.new("Puppy skeleton", "ARMATURE")
modifier.object = rig

scene = bpy.context.scene
scene.render.fps = 24
scene.frame_end = 48
rig.animation_data_create()
for pose in rig.pose.bones:
    pose.rotation_mode = "XYZ"


def key(name, frame, rotation, lift=0):
    pose = rig.pose.bones[name]
    pose.rotation_euler = tuple(map(radians, rotation))
    pose.keyframe_insert(data_path="rotation_euler", frame=frame, group=name)
    if name == "Body":
        pose.location = pose.bone.matrix_local.to_3x3().inverted() @ Vector((0, 0, lift))
        pose.keyframe_insert(data_path="location", frame=frame, group=name)


def start_clip(name):
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    for pose in rig.pose.bones:
        pose.location = (0, 0, 0)
        pose.rotation_euler = (0, 0, 0)
    return action


def finish_clip(action):
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = action.name
    track.strips.new(action.name, 1, action)
    track.mute = True


idle = start_clip("Idle")
for frame, wag, lift in ((1, -9, 0), (13, 12, 0.009), (25, -9, 0), (37, 12, 0.009), (49, -9, 0)):
    key("Body", frame, (0, 0, 0), lift)
    key("Head", frame, (wag * 0.13, 0, wag * 0.22))
    key("Tail", frame, (0, 0, wag))
finish_clip(idle)

walk = start_clip("Walk")
for frame, swing, flex, lift in ((1, 19, 4, 0), (6, 0, -32, .035), (11, -19, 4, 0),
                                 (16, 0, 32, .035), (21, 19, 4, 0)):
    key("Body", frame, (0, 0, 0), lift)
    key("Head", frame, (swing * -.13, 0, 0))
    key("Tail", frame, (0, 0, swing * .6))
    key("Ear.L", frame, (swing * .37, 0, 0))
    key("Ear.R", frame, (-swing * .37, 0, 0))
    for _, _, _, name, lower in legs:
        direction = 1 if name in ("Fore.L", "Hind.R") else -1
        key(name, frame, (swing * direction, 0, 0))
        key(lower, frame, (min(0, flex * direction), 0, 0))
finish_clip(walk)

for track in rig.animation_data.nla_tracks:
    track.mute = False
scene.frame_set(1)
bpy.ops.export_scene.gltf(
    filepath=str(Path(__file__).with_name("golden-pup.glb")),
    export_format="GLB",
    export_animations=True,
    export_animation_mode="NLA_TRACKS",
    export_all_influences=False,
)
