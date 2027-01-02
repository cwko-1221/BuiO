"""Prepare an unrigged GLB for skinning in Blender without touching the source."""

import argparse
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--triangles", type=int, default=24000)
    parser.add_argument("--turn", type=float, default=0, help="Yaw about the up axis, in degrees")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if args.source.resolve() == args.output.resolve() or args.triangles < 1000:
        parser.error("Use a separate output and a triangle budget of at least 1000")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.source))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes or any(obj.type == "ARMATURE" or obj.animation_data for obj in bpy.context.scene.objects):
        raise ValueError("Expected a static model with at least one mesh")

    faces = {}
    for obj in meshes:
        obj.data.calc_loop_triangles()
        faces[obj] = len(obj.data.loop_triangles)
    ratio = min(1, args.triangles / sum(faces.values()))
    yaw = Matrix.Rotation(math.radians(args.turn), 4, "Z")
    for obj in meshes:
        bpy.context.view_layer.objects.active = obj
        if obj.data.users > 1:
            obj.data = obj.data.copy()
        transform = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(yaw @ transform)
        # Imported split normals become stale when the mesh collapses.
        if ratio < 1 and obj.data.has_custom_normals:
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
        if ratio < 1 and faces[obj] > 100:
            reduce = obj.modifiers.new("Pet triangle budget", "DECIMATE")
            reduce.ratio = max(ratio, 100 / faces[obj])
            reduce.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier=reduce.name)
        obj.data.calc_loop_triangles()

    for image in bpy.data.images:
        width, height = image.size
        budget = 1024 if image.colorspace_settings.name == "sRGB" else 512
        if max(width, height) <= budget:
            continue
        factor = budget / max(width, height)
        image.scale(max(1, round(width * factor)), max(1, round(height * factor)))
        image.pack()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(args.output), export_format="GLB", use_selection=True,
                              export_animations=False, export_jpeg_quality=88)
    print(f"Triangles: {sum(faces.values())} -> {sum(len(obj.data.loop_triangles) for obj in meshes)}")


if __name__ == "__main__":
    main()
