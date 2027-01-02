import argparse
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


PACK = Path(__file__).resolve().parent
PETS = ("sunny-golden", "blue-puppy", "golden-pup", "star-cat", "rabbit", "goat", "pig", "kitten", "turtle")
DESIGNS = {
    "01": ("Coastal explorer cap", "fit"),
    "02": ("Crescent leaf crown", "fit"),
    "03": ("Sea-glass goggles", "goggles"),
    "04": ("Moon brow mask", "fit"),
    "05": ("Coastal bandana", "fit"),
    "06": ("Moon pendant collar", "fit"),
    "07": ("Coastal double-button chest panel", "chest"),
    "08": ("Starlight short vest", "fit"),
    "09": ("Twin coastal saddlebags", "fit"),
    "10": ("Lunar short wings", "fit"),
}
ORBIT_DESIGNS = {"11": "11-aura-coast-shell", "12": "12-aura-moon-star"}
CLIPS = ("Idle", "Walk", "CoastWalk", "Run")
SAMPLES = 12


def geometry(obj):
    obj.data.calc_loop_triangles()
    return [obj.matrix_world @ v.co for v in obj.data.vertices], [
        tuple(tri.vertices) for tri in obj.data.loop_triangles
    ]


def bounds(vertices):
    minimum = Vector([min(v[i] for v in vertices) for i in range(3)])
    maximum = Vector([max(v[i] for v in vertices) for i in range(3)])
    return (minimum + maximum) * 0.5, maximum - minimum


def glb_geometry(path, yaw):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    graph = bpy.context.evaluated_depsgraph_get()
    rotation = Matrix.Rotation(math.radians(yaw), 3, "Z")
    points = []
    triangles = []
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        vertices, faces = geometry(obj.evaluated_get(graph))
        offset = len(points)
        points.extend(rotation @ point for point in vertices)
        triangles.extend(tuple(offset + i for i in face) for face in faces)
    if not triangles:
        raise ValueError("GLB contains no triangles.")
    center, size = bounds(points)
    if any(s < 1e-7 or not math.isfinite(s) for s in size):
        raise ValueError("GLB must have a finite three-dimensional bounding box.")
    return [v - center for v in points], triangles, size, center, rotation.to_4x4()


def setup_mount(glb, design, pet_id):
    name, variant = DESIGNS[design]
    reference = PACK if variant == "fit" else PACK.parent / "universal-fit-v1"
    file = reference / "models" / f"{pet_id}-{variant}.blend"
    bpy.ops.wm.open_mainfile(filepath=str(file))
    scene = bpy.context.scene
    rig = next(o for o in scene.objects if o.type == "ARMATURE")
    pet = next(o for o in rig.children if o.type == "MESH" and o.vertex_groups)
    group = bpy.data.collections[name]
    group.hide_viewport = False
    rig.animation_data.action = None
    scene.frame_set(0)
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    reference_points = []
    sockets = {obj.parent_bone for obj in group.objects}
    if len(sockets) != 1 or "" in sockets:
        raise ValueError(f"Missing shared mounting bone in {file}.")
    for obj in group.objects:
        actual = obj.evaluated_get(graph)
        reference_points.extend(actual.matrix_world @ v.co for v in actual.data.vertices)
    center, size = bounds(reference_points)
    points, triangles, source_size, source_center, rotation = glb
    scale = Vector([size[i] / source_size[i] for i in range(3)])
    fitted = [Vector([v[i] * scale[i] for i in range(3)]) + center for v in points]
    fit_transform = (
        Matrix.Translation(center)
        @ Matrix.Diagonal((*scale, 1))
        @ Matrix.Translation(-source_center)
        @ rotation
    )

    mesh = bpy.data.meshes.new("Smart Mesh geometry")
    mesh.from_pydata(fitted, [], triangles)
    mesh.update()
    candidate = bpy.data.objects.new(f"Tripo candidate · {name}", mesh)
    scene.collection.objects.link(candidate)
    candidate.parent = rig
    candidate.parent_type = "BONE"
    candidate.parent_bone = sockets.pop()
    bpy.context.view_layer.update()
    candidate.matrix_parent_inverse = candidate.matrix_world.inverted()
    group.hide_render = True
    group.hide_viewport = True
    bpy.context.view_layer.update()
    return scene, rig, pet, candidate, fitted, [float(x) for x in size], fit_transform


def save_textured_fit(scene, candidate, source_file, fit_transform, preview_path):
    existing = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source_file))
    imported = [obj for obj in scene.objects if obj not in existing]
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in imported:
        if obj.type != "MESH":
            continue
        actual = obj.evaluated_get(graph)
        mesh = bpy.data.meshes.new_from_object(actual, preserve_all_data_layers=True, depsgraph=graph)
        mesh.transform(fit_transform @ actual.matrix_world)
        preview = bpy.data.objects.new(obj.name + " · Fit", mesh)
        scene.collection.objects.link(preview)
        preview.parent = candidate.parent
        preview.parent_type = candidate.parent_type
        preview.parent_bone = candidate.parent_bone
        preview.matrix_parent_inverse = candidate.matrix_parent_inverse.copy()
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.objects.remove(candidate, do_unlink=True)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(preview_path))


def check_poses(glb, design, pet_id, save_dir, source_file):
    scene, rig, pet, candidate, points, size, fit_transform = setup_mount(glb, design, pet_id)
    failures = []
    poses = 0
    for label in ("Bind", *CLIPS):
        frames = [0.0]
        if label != "Bind":
            action = bpy.data.actions[label]
            rig.animation_data.action = action
            rig.animation_data.action_slot = action.slots[0]
            start, end = action.frame_range
            frames = [start + (end - start) * n / SAMPLES for n in range(SAMPLES)]
        for frame in frames:
            scene.frame_set(math.floor(frame), subframe=frame % 1.0)
            graph = bpy.context.evaluated_depsgraph_get()
            body, faces = geometry(pet.evaluated_get(graph))
            body_tree = BVHTree.FromPolygons(body, faces, all_triangles=True)
            world = candidate.evaluated_get(graph).matrix_world
            accessory_tree = BVHTree.FromPolygons([world @ v for v in points], glb[1], all_triangles=True)
            overlap = accessory_tree.overlap(body_tree)
            if overlap:
                failures.append({"clip": label, "frame": frame, "trianglePairs": len(overlap)})
            poses += 1
    if save_dir:
        rig.animation_data.action = None
        scene.frame_set(0)
        save_textured_fit(scene, candidate, source_file, fit_transform, save_dir / f"{pet_id}-{design}-tripo-fit.blend")
    return {"pet": pet_id, "poses": poses, "dimensionsBlender": size, "intersections": failures}


def check_orbit(glb, design, pets, fixed_radius):
    prototype = json.loads((PACK / "fit-checks.json").read_text(encoding="utf-8-sig"))
    points, _, source_size, _, _ = glb
    results = []
    for pet_id in pets:
        record = prototype["checks"][pet_id][ORBIT_DESIGNS[design]]
        orbit = record["orbit"]
        dimensions = record["dimensions"]
        scale = Vector([length / extent for length, extent in zip(dimensions, source_size)])
        sphere = max(Vector([v[i] * scale[i] for i in range(3)]).length for v in points)
        sampled_hull = orbit["radius"] - orbit["particleSphere"] - orbit["minimumRadialGap"]
        minimum_radius = sampled_hull + sphere + orbit["minimumRadialGap"]
        radius = fixed_radius if fixed_radius is not None else max(orbit["radius"], minimum_radius)
        results.append({
            "pet": pet_id, "poses": orbit["boundSampleCount"],
            "dimensionsBlender": dimensions, "center": orbit["center"],
            "particleSphere": sphere, "minimumRadius": minimum_radius,
            "radiusToUse": radius, "originalRadius": orbit["radius"],
            "pass": radius + 1e-7 >= minimum_radius,
        })
    return results


def main():
    parser = argparse.ArgumentParser(description="Check a Tripo GLB on the BuiO pets after reference-bound fitting.")
    parser.add_argument("--design", choices=(*DESIGNS, *ORBIT_DESIGNS), required=True)
    parser.add_argument("--glb", required=True, type=Path)
    parser.add_argument("--yaw", type=float, default=0, help="Degrees to turn the GLB toward Blender -Y, with +Z up.")
    parser.add_argument("--pets", choices=PETS, nargs="+", default=PETS)
    parser.add_argument("--report", required=True, type=Path)
    parser.add_argument("--save-blends", type=Path, help="Optional textured Blender files for visual inspection.")
    parser.add_argument("--orbit-radius", type=float, help="Optional fixed orbit radius for designs 11 and 12, in Blender units.")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    is_orbit = args.design in ORBIT_DESIGNS
    if is_orbit and args.save_blends:
        parser.error("Use the orbit report to mount particles. --save-blends applies to designs 01–10.")
    if args.orbit_radius is not None and (
        not is_orbit or not math.isfinite(args.orbit_radius) or args.orbit_radius <= 0
    ):
        parser.error("--orbit-radius requires design 11 or 12 and a positive finite radius.")
    if args.save_blends:
        args.save_blends.mkdir(parents=True, exist_ok=True)
    source_file = args.glb.resolve()
    glb = glb_geometry(source_file, args.yaw)
    if is_orbit:
        results = check_orbit(glb, args.design, args.pets, args.orbit_radius)
        passed = all(result["pass"] for result in results)
        coverage = "Full circular orbit at the reported center, dimensions and radius, against the conservative hull of the sampled poses."
    else:
        results = [check_poses(glb, args.design, pet, args.save_blends, source_file) for pet in args.pets]
        passed = all(not result["intersections"] for result in results)
        coverage = "Surface intersections at sampled poses. Visual seating, eye and leg openings and materials require separate examination."
    report = {
        "geometryGatePass": passed,
        "design": args.design,
        "source": str(args.glb.resolve()),
        "sourceDimensionsBlender": list(glb[2]),
        "yawDegrees": args.yaw,
        "coverage": coverage,
        "pets": results,
    }
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"TRIPO_FIT {'PASS' if passed else 'REJECT'} {sum(r['poses'] for r in results)} poses: {args.report}")
    if not passed:
        raise RuntimeError("Candidate failed the requested fit check. See the report.")


if __name__ == "__main__":
    main()

