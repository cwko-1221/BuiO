"""Render the default 5×4 room sprite layout and a catalogue portrait from a rigged GLB."""
import argparse
import math
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion, Vector


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    args.output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.source))
    scene = bpy.context.scene
    rig = next(obj for obj in scene.objects if obj.type == "ARMATURE")
    for track in rig.animation_data.nla_tracks:
        track.mute = True
    scene.render.engine = "BLENDER_WORKBENCH"
    shading = scene.display.shading
    shading.color_type = "TEXTURE"
    shading.light = "STUDIO"
    shading.show_shadows = False
    shading.show_cavity = False
    scene.display.render_aa = "16"
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    for material in bpy.data.materials:
        if material.use_nodes:
            color = next((node for node in material.node_tree.nodes if node.type == "TEX_IMAGE"
                          and node.image and node.image.colorspace_settings.name == "sRGB"), None)
            if color:
                material.node_tree.nodes.active = color

    points = [obj.matrix_world @ Vector(corner) for obj in scene.objects
              if obj.type == "MESH" for corner in obj.bound_box]
    low, high = [Vector(tuple(bound(p[axis] for p in points) for axis in range(3))) for bound in (min, max)]
    target = (low + high) / 2
    camera_data = bpy.data.cameras.new("Sprite camera")
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = max(high - low) * 1.30
    camera = bpy.data.objects.new("Sprite camera", camera_data)
    scene.collection.objects.link(camera)
    scene.camera = camera

    def set_camera(direction):
        camera.location = target + Vector(direction)
        camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()

    def render(name):
        scene.render.filepath = str(args.output / f"{name}.png")
        bpy.ops.render.render(write_still=True)

    def pose(action_name, phase):
        action = bpy.data.actions[action_name]
        rig.animation_data.action = action
        rig.animation_data.action_slot = action.slots[0]
        start, end = action.frame_range
        frame = start + (end - start) * phase
        scene.frame_set(math.floor(frame), subframe=frame % 1)

    walk_frames = (("Idle", .05), ("Walk", .10), ("Walk", .34), ("Walk", .60), ("Idle", .53))
    for row, direction in enumerate(((1.8, -3, 1.25), (-3.5, 0, .8), (-.5, 3.5, 1.0))):
        set_camera(direction)
        for column, (action, phase) in enumerate(walk_frames):
            pose(action, phase)
            render(f"cell_{row * 5 + column:02d}")

    set_camera((1.8, -3, 1.25))
    pose("Idle", .05)
    render("portrait")

    # The default fallback atlas includes five one-frame reactions.
    rig.animation_data.action = None
    body = rig.pose.bones["Body"]
    head = rig.pose.bones["Head"]
    rest_axis = body.bone.matrix_local.to_quaternion().inverted() @ Vector((1, 0, 0))
    head_axis = head.bone.matrix_local.to_quaternion().inverted() @ Vector((1, 0, 0))
    for index, (body_pitch, head_pitch, height_scale) in enumerate(
        ((0, .27, 1), (-.10, -.10, 1), (0, .15, .78), (-.08, .04, .86), (0, -.22, 1)), start=15
    ):
        for bone in rig.pose.bones:
            bone.matrix_basis.identity()
        body.rotation_mode = head.rotation_mode = "QUATERNION"
        body.rotation_quaternion = Quaternion(rest_axis, body_pitch)
        head.rotation_quaternion = Quaternion(head_axis, head_pitch)
        rig.scale.z = height_scale
        bpy.context.view_layer.update()
        render(f"cell_{index:02d}")


if __name__ == "__main__":
    main()
