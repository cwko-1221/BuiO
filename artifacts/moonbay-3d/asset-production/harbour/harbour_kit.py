"""Shared kit for Starsail Harbour (the Moonbay extension).

Every model is authored with the same architectural helpers as the rest of the town
(_shared/arch_kit.py) but shares ONE texture atlas and ONE material, so a whole house is a
single draw call. Colour comes from vertex tints multiplied over near-white atlas cells.
"""
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "_shared"))
import arch_kit as ak  # noqa: E402

CELL, GUTTER, COLS, ROWS = 512, 32, 4, 2
INNER = CELL - 2 * GUTTER
# name: (column, row from the bottom, quadrant or None)
CELLS = {
    "stone": (0, 0, None), "stucco": (1, 0, None), "wood": (2, 0, None), "shingle": (3, 0, None),
    "awning": (0, 1, None), "glass": (1, 1, None), "plain": (2, 1, None),
    "brass": (3, 1, (0, 0)), "glow": (3, 1, (1, 0)), "leaf": (3, 1, (0, 1)), "dark": (3, 1, (1, 1)),
}


def srgb(c):
    if isinstance(c, str):
        c = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


class Paint:
    """Logical materials: an atlas cell and a tint (stored linear)."""
    def __init__(self):
        self.items = []

    def __call__(self, cell, tint="ffffff", turn=False, tile=1.0, wraps=None):
        # Separate planks and roof tiles need no texture continuity, so they are never cut.
        self.items.append((cell, srgb(tint), turn, tile, cell not in ("wood", "shingle") if wraps is None else wraps))
        return len(self.items) - 1


def make_atlas(out):
    out.mkdir(parents=True, exist_ok=True)
    grey = lambda v: (v, v, v)
    made = {
        "stone": ak.make_stone_textures(out, "a-stone", (1.0, .97, .93), (.70, .64, .57), rows=6, cols=5, seed=811),
        "stucco": ak.make_stucco_textures(out, "a-stucco", grey(.99), (.93, .89, .84), seed=812),
        "wood": ak.make_wood_textures(out, "a-wood", grey(1.0), grey(.60), planks=6, seed=813),
        "shingle": ak.make_shingle_textures(out, "a-shingle", grey(1.0), (.82, .80, .80), rows=6, cols=8, seed=815),
        "awning": ak.make_striped_awning_textures(out, "a-awning", (.22, .60, .58), (.98, .95, .87), stripes=8.0),
        "glass": ak.make_stained_glass_textures(out, "a-glass", (.10, .30, .36), (.30, .62, .66), seed=819),
    }
    H, W = ROWS * CELL, COLS * CELL
    col, orm, emi = (np.ones((H, W, 4), np.float32) for _ in range(3))
    emi[..., :3] = 0
    orm[..., 1], orm[..., 2] = .72, 0

    def pixels(img):
        a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
        img.pixels.foreach_get(a)
        return a.reshape(img.size[1], img.size[0], 4)

    def wrapped(a):
        idx = (np.arange(INNER) * a.shape[0] / INNER).astype(int)
        return np.pad(a[idx][:, idx], ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0)), mode="wrap")

    for name, (c, r, quad) in CELLS.items():
        x0, y0 = c * CELL, r * CELL
        if quad is None:
            ys, xs = slice(y0, y0 + CELL), slice(x0, x0 + CELL)
            if name == "plain":
                tile = np.ones((INNER, INNER, 4), np.float32)
                tile[..., :3] = (.975 + .018 * ak._smooth_grid(INNER, INNER, 5, 3))[..., None]
                col[ys, xs] = wrapped(tile)
                orm[ys, xs, 1] = .62
                continue
            tint, rough = made[name]
            art = wrapped(pixels(tint))
            if name == "stucco":  # its trowel pattern reads as a lattice across a whole wall
                art[..., :3] = art[..., :3].mean((0, 1)) * .72 + art[..., :3] * .28
            col[ys, xs] = art
            orm[ys, xs, 1] = np.clip(wrapped(pixels(rough))[..., 1], .12, 1)
            if name == "glass":
                orm[ys, xs, 1], orm[ys, xs, 2] = .16, .15
                emi[ys, xs, :3] = col[ys, xs, :3] * .10
        else:
            q = CELL // 2
            ys = slice(y0 + quad[1] * q, y0 + (quad[1] + 1) * q)
            xs = slice(x0 + quad[0] * q, x0 + (quad[0] + 1) * q)
            col[ys, xs, :3] = 1
            orm[ys, xs, 1], orm[ys, xs, 2] = {"brass": (.27, .60), "glow": (.3, 0), "leaf": (.5, 0), "dark": (.5, .25)}[name]
            if name == "glow":
                emi[ys, xs, :3] = (.95, .68, .30)
    col[..., 3] = orm[..., 3] = 1
    quarter = lambda a: a.reshape(H // 4, 4, W // 4, 4, 4).mean((1, 3))
    ak.make_packed_image(out, "harbour-color", W, H, col, "sRGB")
    ak.make_packed_image(out, "harbour-orm", W // 4, H // 4, quarter(orm), "Non-Color")
    ak.make_packed_image(out, "harbour-emissive", W // 4, H // 4, quarter(emi), "sRGB")


def atlas_material(atlas):
    mat = bpy.data.materials.new("HarbourAtlas")
    mat.use_nodes = True
    nt = mat.node_tree
    b = nt.nodes["Principled BSDF"]

    def tex(name, space):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(str(atlas / f"{name}.png"), check_existing=True)
        n.image.colorspace_settings.name = space
        return n.outputs[0]

    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs[0].default_value = 1
    nt.links.new(tex("harbour-color", "sRGB"), mix.inputs[6])
    nt.links.new(attr.outputs[0], mix.inputs[7])
    nt.links.new(mix.outputs[2], b.inputs["Base Color"])
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex("harbour-orm", "Non-Color"), sep.inputs[0])
    nt.links.new(sep.outputs[1], b.inputs["Roughness"])
    nt.links.new(sep.outputs[2], b.inputs["Metallic"])
    nt.links.new(tex("harbour-emissive", "sRGB"), b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 1
    return mat


def _clip(poly, axis, value, keep_low):
    out = []
    for i, a in enumerate(poly):
        b = poly[(i + 1) % len(poly)]
        da, db = a[1][axis] - value, b[1][axis] - value
        if not keep_low:
            da, db = -da, -db
        if da <= 1e-6:
            out.append(a)
        if (da < -1e-6 and db > 1e-6) or (da > 1e-6 and db < -1e-6):
            t = da / (da - db)
            out.append(tuple(a[k] + (b[k] - a[k]) * t for k in range(3)))
    return out


def _slice(poly, wraps=True):
    if not wraps:
        low = Vector(min(v[1][a] for v in poly) for a in (0, 1))
        size = Vector(max(v[1][a] for v in poly) for a in (0, 1)) - low
        # Nudge the piece inside one repeat; varied by position so neighbours differ.
        room = [max(0.0, 1 - s) * ((poly[0][0].x * 7.31 + poly[0][0].y * 3.77 + poly[0][0].z * 5.13) % 1) for s in size]
        poly = [(p, uv - low + Vector(room), n) for p, uv, n in poly]
    pieces = [poly]
    for axis in (0, 1):
        cut = []
        for p in pieces:
            lo, hi = min(v[1][axis] for v in p), max(v[1][axis] for v in p)
            first = math.floor(lo + 1e-5)
            for k in range(first, max(first + 1, math.ceil(hi - 1e-5))):
                q = p
                if lo < k - 1e-5:
                    q = _clip(q, axis, k, False)
                if q and hi > k + 1 + 1e-5:
                    q = _clip(q, axis, k + 1, True)
                if len(q) >= 3:
                    cut.append(q)
        pieces = cut
    return pieces


def finish(bm, name, paint, out, atlas, ao=.62, reach=1.5):
    """Bake tint, contact shading and atlas UVs into one single-material mesh, then export it."""
    bm.normal_update()
    src = bpy.data.meshes.new(name + "-src")
    bm.to_mesh(src)
    bm.free()
    uvs = src.uv_layers.active.data
    tree = BVHTree.FromPolygons([v.co for v in src.vertices], [tuple(p.vertices) for p in src.polygons])
    normals = [Vector(n.vector) for n in src.corner_normals]
    dirs = np.random.default_rng(7).normal(size=(28, 3))
    dirs = [Vector(d) for d in dirs / np.linalg.norm(dirs, axis=1)[:, None]]
    verts, faces, out_uv, out_col, out_nrm, cache = [], [], [], [], [], {}

    def shade(p, n):
        key = (round(p.x, 2), round(p.y, 2), round(p.z, 2), round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if key not in cache:
            origin, dark, total = p + n * .03, 0.0, 0.0
            for d in dirs:
                w = d.dot(n)
                if w <= .08:
                    continue
                total += w
                hit = tree.ray_cast(origin, d, reach)
                if hit[0] is not None:
                    dark += w * max(0, 1 - hit[3] / reach) ** .7
                elif origin.z + d.z * reach < 0:
                    dark += w * .35
            cache[key] = 1 - ao * dark / max(total, 1e-4)
        return cache[key]

    for poly in src.polygons:
        cell, tint, turn, tile, wraps = paint.items[poly.material_index]
        centre, face_n = poly.center.copy(), poly.normal.copy()
        # Drop faces buried inside other parts: nothing but solid within a hand's breadth.
        if cell != "glow" and poly.area < .45 and all(
                (hit := tree.ray_cast(q + face_n * .004, face_n, .5))[0] is not None and hit[3] < .5 and hit[1].dot(face_n) > 0
                for q in [centre] + [src.vertices[i].co.lerp(centre, .06) for i in poly.vertices]):
            continue
        c, r, quad = CELLS[cell]
        corners = []
        for li in poly.loop_indices:
            uv = uvs[li].uv
            uv = Vector((uv.y, uv.x) if turn else (uv.x, uv.y)) * tile
            corners.append((src.vertices[src.loops[li].vertex_index].co.copy(), uv, normals[li]))
        flat = quad is not None or cell == "plain"
        for piece in ([corners] if flat else _slice(corners, wraps)):
            mid = sum((p[1] for p in piece), Vector((0, 0))) / len(piece)
            middle = sum((p[0] for p in piece), Vector((0, 0, 0))) / len(piece)
            base = Vector((math.floor(mid.x), math.floor(mid.y)))
            start = len(verts)
            for p, uv, n in piece:
                n = n.normalized() if n.length > 1e-6 else poly.normal.copy()
                verts.append(p)
                out_nrm.append(tuple(n))
                if quad is not None:
                    u, v = (c + .25 + .5 * quad[0]) / COLS, (r + .25 + .5 * quad[1]) / ROWS
                elif cell == "plain":
                    u, v = (c + .5) / COLS, (r + .5) / ROWS
                else:
                    f = uv - base
                    u = (c * CELL + GUTTER + min(1, max(0, f.x)) * INNER) / (COLS * CELL)
                    v = (r * CELL + GUTTER + min(1, max(0, f.y)) * INNER) / (ROWS * CELL)
                out_uv.append((u, v))
                inward = middle - p
                inset = p + inward * min(.45, .85 / max(inward.length, 1e-3))
                s = 1.0 if cell == "glow" else shade(inset, n)
                out_col.append((tint[0] * s, tint[1] * s, tint[2] * s, 1))
            faces.append(tuple(range(start, len(verts))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(out_uv, np.float32).ravel())
    layer = mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    layer.data.foreach_set("color", np.array(out_col, np.float32).ravel())
    mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
    mesh.normals_split_custom_set(out_nrm)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    lo = [min(v[i] for v in verts) for i in range(3)]
    hi = [max(v[i] for v in verts) for i in range(3)]
    mesh.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    mesh.update()
    mesh.calc_loop_triangles()
    print(f"BOUNDS {name} size:[{hi[0]-lo[0]:.2f},{hi[1]-lo[1]:.2f},{hi[2]-lo[2]:.2f}] "
          f"shift=({(lo[0]+hi[0])/2:.2f},{(lo[1]+hi[1])/2:.2f},{lo[2]:.2f}) tris={len(mesh.loop_triangles)}")
    # Geometry only: the game supplies the shared atlas material once.
    stub = bpy.data.materials.new("HarbourAtlasStub")
    stub.use_nodes = True
    mesh.materials.append(stub)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out / f"{name}.glb"), export_format="GLB", use_selection=True,
                              export_apply=True, export_materials="EXPORT", export_vertex_color="ACTIVE",
                              export_all_vertex_colors=False)
    mesh.materials[0] = atlas_material(atlas)
    return obj


def preview(obj, path, yaw=-.55, lift=.32, res=(900, 900)):
    """Quick check render under a sun and sky close to the game's."""
    sc = bpy.context.scene
    size = obj.dimensions
    c = Vector((0, 0, size.z * .48))
    d = max(size.x, size.z) * 2.1 + size.y * .4
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 60
    cam.location = c + Vector((math.sin(yaw) * d, -math.cos(yaw) * d, lift * d))
    cam.rotation_euler = (c - cam.location).to_track_quat("-Z", "Y").to_euler()
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.color = 3.6, (1, .93, .82)
    sun.rotation_euler = Vector((.45, .62, -1)).to_track_quat("-Z", "Y").to_euler()
    ground = bpy.data.meshes.new("g")
    ground.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
    gm = bpy.data.materials.new("g")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.62, .48, .34, 1)
    ground.materials.append(gm)
    extras = (cam, sun, bpy.data.objects.new("g", ground))
    for o in extras:
        sc.collection.objects.link(o)
    sc.camera = cam
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (.50, .72, .92, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = .85
    sc.world = w
    sc.render.engine = "BLENDER_EEVEE_NEXT"
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    for o in extras:
        bpy.data.objects.remove(o)
