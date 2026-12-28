"""Optimize the 8 quadruped pet rigs for Route A garment wrap-baking and multi-slot 3D wearables.

Adds/updates 5 standardized non-deforming socket bones on each quadruped GLB:
  - HatSocket   (parent: Head) -> true skull crown between ears/horns
  - FaceSocket  (parent: Head) -> eye-line front face surface
  - NeckSocket  (parent: Body) -> throat / collar center
  - BackSocket  (parent: Body) -> open dorsal back surface behind head/ears and ahead of tail
  - ChestSocket (parent: Body) -> front chest surface between forelegs

Also records per-pet torso/head fit landmarks in `rig["garmentFit"]` (GLB extras) and
writes `pet-app/park-3d-qa/quadruped-rig-manifest.json` for Blender Route A auto-wrapping.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
import struct

import bpy
from mathutils import Vector

ASSETS_DIR = Path("pet-app/src/coast/assets")
MANIFEST_PATH = Path("pet-app/park-3d-qa/quadruped-rig-manifest.json")

QUADRUPED_PETS = (
    "golden-pup",
    "blue-puppy",
    "star-cat",
    "kitten",
    "rabbit",
    "pig",
    "goat",
    "turtle",
)

# Per-species tuning where automatic geometry slicing needs anatomical guidance
# (e.g. tall backward-sweeping horns on goat, upturned tail on golden-pup/star-cat, shell on turtle).
SPECIES_PROFILE = {
    "golden-pup": {"back_t": 0.62, "back_max_z": 1.02, "eye_lift": 0.18, "has_shell": False},
    "blue-puppy": {"back_t": 0.78, "back_max_z": 0.92, "eye_lift": 0.11, "has_shell": False},
    "star-cat": {"back_t": 0.78, "back_max_z": 0.90, "eye_lift": 0.10, "has_shell": False},
    "kitten": {"back_t": 0.68, "back_max_z": 0.78, "eye_lift": 0.12, "has_shell": False},
    "rabbit": {"back_t": 0.94, "back_max_z": 0.90, "eye_lift": 0.12, "has_shell": False},
    "pig": {"back_t": 0.96, "back_max_z": 0.94, "eye_lift": 0.17, "has_shell": False},
    "goat": {"back_t": 0.72, "back_max_z": 0.90, "eye_lift": 0.08, "has_shell": False},
    "turtle": {"back_t": 0.58, "back_max_z": 1.15, "eye_lift": 0.06, "has_shell": True},
}

SOCKET_DEFS = (
    ("HatSocket", "Head"),
    ("FaceSocket", "Head"),
    ("NeckSocket", "Body"),
    ("BackSocket", "Body"),
    ("ChestSocket", "Body"),
)


def percentile(sorted_vals: list[float], q: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = min(len(sorted_vals) - 1, max(0, int(round((len(sorted_vals) - 1) * q))))
    return sorted_vals[idx]


def compute_landmarks(pet_name: str, rig, mesh) -> dict:
    profile = SPECIES_PROFILE[pet_name]
    inv_m = mesh.matrix_world.inverted()
    vg_head = mesh.vertex_groups["Head"].index
    vg_body = mesh.vertex_groups["Body"].index
    vg_tail = mesh.vertex_groups["Tail"].index

    head_pts: list[Vector] = []
    all_pts: list[Vector] = []
    no_tail_pts: list[Vector] = []

    for v in mesh.data.vertices:
        p = mesh.matrix_world @ v.co
        all_pts.append(p)
        weights = {g.group: g.weight for g in v.groups}
        if weights.get(vg_head, 0.0) > 0.50:
            head_pts.append(p)
        if weights.get(vg_tail, 0.0) < 0.25:
            no_tail_pts.append(p)

    fore_l = rig.matrix_world @ rig.data.bones["Fore.L"].head_local
    fore_r = rig.matrix_world @ rig.data.bones["Fore.R"].head_local
    hind_l = rig.matrix_world @ rig.data.bones["Hind.L"].head_local
    hind_r = rig.matrix_world @ rig.data.bones["Hind.R"].head_local
    head_bone = rig.matrix_world @ rig.data.bones["Head"].head_local

    torso_cx = 0.25 * (fore_l.x + fore_r.x + hind_l.x + hind_r.x)
    fore_y = 0.5 * (fore_l.y + fore_r.y)
    hind_y = 0.5 * (hind_l.y + hind_r.y)

    # 1. Head centerline and FaceSocket (eye-line front surface)
    min_hy = min(p.y for p in head_pts)
    min_hz = min(p.z for p in head_pts)
    max_hz = max(p.z for p in head_pts)
    front_band = [p for p in head_pts if p.y < min_hy + 0.14]
    face_x = sum(p.x for p in front_band) / len(front_band)
    muzzle_z = sum(p.z for p in front_band) / len(front_band)
    eye_z = muzzle_z + profile["eye_lift"] * (max_hz - min_hz)

    ray_dir_f = (inv_m.to_3x3() @ Vector((0, 1, 0))).normalized()
    hit_f, loc_f, _, _ = mesh.ray_cast(inv_m @ Vector((face_x, -2.0, eye_z)), ray_dir_f)
    face_pos = (mesh.matrix_world @ loc_f) if hit_f else Vector((face_x, min_hy, eye_z))

    # Measure face width at eye height
    eye_band = [p for p in head_pts if abs(p.z - eye_z) < 0.06 and p.y < head_bone.y]
    face_width = (max(p.x for p in eye_band) - min(p.x for p in eye_band)) if eye_band else 0.5

    # 2. HatSocket (true skull crown between ears/horns along face_x centerline)
    crown_band = [
        p for p in head_pts
        if abs(p.x - face_x) < 0.055 and (head_bone.y - 0.16) <= p.y <= (head_bone.y + 0.12)
    ]
    crown_band.sort(key=lambda p: p.z)
    if crown_band:
        crown_z = percentile([p.z for p in crown_band], 0.96)
        top_cluster = [p for p in crown_band if p.z >= crown_z - 0.04]
        crown_y = sum(p.y for p in top_cluster) / len(top_cluster)
    else:
        crown_z = max_hz
        crown_y = head_bone.y
    hat_pos = Vector((face_x, crown_y, crown_z))

    skull_band = [p for p in head_pts if abs(p.z - (crown_z - 0.12)) < 0.05]
    skull_width = (max(p.x for p in skull_band) - min(p.x for p in skull_band)) if skull_band else face_width

    # 3. BackSocket (exact dorsal surface raycast at back_y below overhanging head)
    back_y = fore_y + profile["back_t"] * (hind_y - fore_y)
    ray_dir_d = (inv_m.to_3x3() @ Vector((0, 0, -1))).normalized()
    hit_b, loc_b, _, _ = mesh.ray_cast(
        inv_m @ Vector((torso_cx, back_y, profile["back_max_z"])),
        ray_dir_d,
    )
    if hit_b:
        back_z = (mesh.matrix_world @ loc_b).z
    else:
        back_band = [
            p for p in no_tail_pts
            if abs(p.y - back_y) < 0.06 and abs(p.x - torso_cx) < 0.10 and 0.40 <= p.z <= profile["back_max_z"]
        ]
        back_z = max(p.z for p in back_band) if back_band else 0.80
    back_pos = Vector((torso_cx, back_y, back_z))

    # Torso belly height & mid-width around back_y (or mid torso)
    mid_y = fore_y + 0.55 * (hind_y - fore_y)
    belly_band = [p for p in no_tail_pts if abs(p.y - mid_y) < 0.10 and abs(p.x - torso_cx) < 0.12 and p.z > 0.12]
    belly_z = min(p.z for p in belly_band) if belly_band else 0.25
    mid_z = 0.5 * (belly_z + back_z)
    width_band = [p for p in no_tail_pts if abs(p.y - mid_y) < 0.12 and abs(p.z - mid_z) < 0.12]
    torso_width = (max(p.x for p in width_band) - min(p.x for p in width_band)) if width_band else 0.5

    # 4. ChestSocket (front chest surface below chin and between forelegs)
    chest_z = belly_z + 0.48 * max(0.25, back_z - belly_z)
    hit_c, loc_c, _, _ = mesh.ray_cast(inv_m @ Vector((torso_cx, -2.0, chest_z)), ray_dir_f)
    if hit_c:
        chest_pos = mesh.matrix_world @ loc_c
    else:
        chest_pts = [p for p in no_tail_pts if abs(p.x - torso_cx) < 0.15 and belly_z <= p.z <= back_z]
        chest_pos = min(chest_pts, key=lambda p: p.y)

    # 5. NeckSocket (throat / collar anchor between chest front and head chin/base)
    neck_y = 0.55 * fore_y + 0.45 * chest_pos.y
    neck_z = min(back_z + 0.04, max(chest_pos.z + 0.12, min_hz + 0.06))
    neck_pos = Vector((torso_cx, neck_y, neck_z))

    return {
        "hat": hat_pos,
        "face": face_pos,
        "neck": neck_pos,
        "back": back_pos,
        "chest": chest_pos,
        "fit": {
            "torsoCenterX": round(torso_cx, 4),
            "headCenterX": round(face_x, 4),
            "foreY": round(fore_y, 4),
            "hindY": round(hind_y, 4),
            "torsoLength": round(hind_y - fore_y, 4),
            "torsoWidth": round(torso_width, 4),
            "backZ": round(back_z, 4),
            "bellyZ": round(belly_z, 4),
            "skullWidth": round(skull_width, 4),
            "faceWidth": round(face_width, 4),
            "shoulderSpan": round(abs(fore_r.x - fore_l.x), 4),
            "hipSpan": round(abs(hind_r.x - hind_l.x), 4),
            "hasShell": profile["has_shell"],
        },
    }


def to_three_coords(v: Vector) -> list[float]:
    # glTF Y-up export maps Blender (x, y, z) -> (x, z, -y)
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]


def optimize_pet(pet_name: str, dry_run: bool = False) -> dict:
    glb_path = ASSETS_DIR / f"{pet_name}.glb"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))

    rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    mesh = next(o for o in bpy.context.scene.objects if o.type == "MESH")

    landmarks = compute_landmarks(pet_name, rig, mesh)
    rig_inv = rig.matrix_world.inverted()

    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    edit_bones = rig.data.edit_bones

    socket_map = {
        "HatSocket": landmarks["hat"],
        "FaceSocket": landmarks["face"],
        "NeckSocket": landmarks["neck"],
        "BackSocket": landmarks["back"],
        "ChestSocket": landmarks["chest"],
    }

    for bone_name, parent_name in SOCKET_DEFS:
        world_pos = socket_map[bone_name]
        bone = edit_bones.get(bone_name)
        if bone is None:
            bone = edit_bones.new(bone_name)
        bone.parent = edit_bones[parent_name]
        bone.use_connect = False
        bone.use_deform = False
        bone.head = rig_inv @ world_pos
        bone.tail = rig_inv @ (world_pos + Vector((0.0, 0.0, 0.12)))
        bone.roll = 0.0

    bpy.ops.object.mode_set(mode="OBJECT")

    fit_payload = {
        "version": 1,
        "rigFamily": "quadruped",
        "pet": pet_name,
        **landmarks["fit"],
        "socketsBlender": {
            name: [round(v, 4) for v in socket_map[name]] for name, _ in SOCKET_DEFS
        },
        "socketsThree": {
            name: to_three_coords(socket_map[name]) for name, _ in SOCKET_DEFS
        },
    }
    rig["garmentFit"] = json.dumps(fit_payload)

    if not dry_run:
        bpy.ops.export_scene.gltf(
            filepath=str(glb_path),
            export_format="GLB",
            export_animations=True,
            export_animation_mode="ACTIONS",
            export_extras=True,
            export_image_format="AUTO",
            export_def_bones=False,
        )

    return fit_payload


def main() -> None:
    import sys

    dry_run = "--dry-run" in sys.argv
    for pet in QUADRUPED_PETS:
        with (ASSETS_DIR / f"{pet}.glb").open("rb") as asset:
            header = asset.read(20)
            json_size = struct.unpack_from("<I", header, 12)[0]
            rig_version = json.loads(asset.read(json_size)).get("extras", {}).get("quadrupedRig", {}).get("version", 1)
        if rig_version >= 2:
            raise SystemExit("The coast assets use quadruped v2. Use scripts/rig-quadruped-pets.py to stage a fitted rig.")
    manifest = {"version": 1, "rigFamily": "quadruped", "pets": {}}
    for pet in QUADRUPED_PETS:
        entry = optimize_pet(pet, dry_run=dry_run)
        manifest["pets"][pet] = entry
        print(
            f"[{'DRY' if dry_run else 'OK'}] {pet:11s} | "
            f"Hat={entry['socketsBlender']['HatSocket']} "
            f"Face={entry['socketsBlender']['FaceSocket']} "
            f"Neck={entry['socketsBlender']['NeckSocket']} "
            f"Back={entry['socketsBlender']['BackSocket']} "
            f"Chest={entry['socketsBlender']['ChestSocket']}"
        )

    if not dry_run:
        MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"Wrote manifest to {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
