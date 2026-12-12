"""blender -b --factory-startup -P penguin.py -- <out dir>: the lighthouse keeper, a vertex-coloured penguin."""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import harbour_kit as hk  # noqa: E402
from harbour_kit import ak, srgb  # noqa: E402
from houses import star  # noqa: E402

TAU = math.tau
OUT = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
NAVY, WHITE, ORANGE, COAT, BLUSH, INK, GOLD = (srgb(c) for c in ("2d4763", "fffaf0", "f59a36", "f6c53d", "f7a6a0", "17212e", "ffcf57"))
ak.reset_scene()
bm = bmesh.new()
# Layers first: adding one later reallocates every element.
bm.loops.layers.uv.verify()
bm.loops.layers.color.verify()
paint_layer = bm.loops.layers.float_color.new("Color")


def own(faces, paint, smooth=True):
    for f in faces:
        f.smooth = smooth
        for l in f.loops:
            l[paint_layer] = (*(paint(l.vert.co) if callable(paint) else paint), 1)


def mix(a, b, t):
    t = max(0, min(1, t))
    t = t * t * (3 - 2 * t)
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def ball(at, r, scale, paint, sub=3, rot=None):
    m = Matrix.Translation(Vector(at)) @ (rot or Matrix()) @ Matrix.Diagonal((*scale, 1))
    verts = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r, matrix=m)["verts"]
    own({f for v in verts for f in v.link_faces}, paint)


def lathe(profile, segs, paint, at=(0, 0, 0), squash=1.0, smooth=True, tilt=None):
    rings = []
    for r, z in profile:
        ring = [Vector((r * math.sin(TAU * i / segs), -r * math.cos(TAU * i / segs) * squash, z)) for i in range(segs)] if r > 1e-5 else [Vector((0, 0, z))]
        rings.append([bm.verts.new(Vector(at) + (tilt @ p if tilt else p)) for p in ring])
    faces = []
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            q = [a[0], b[j], b[i]] if len(a) == 1 else [a[i], a[j], b[0]] if len(b) == 1 else [a[i], a[j], b[j], b[i]]
            faces.append(bm.faces.new(q))
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    own(faces, paint, smooth)


def curve(keys, n):
    """Smooth profile through (radius, height) keys."""
    out = []
    for i, (p1, p2) in enumerate(zip(keys, keys[1:])):
        p0, p3 = keys[max(0, i - 1)], keys[min(len(keys) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    return [(max(0, r), z) for r, z in out] + [keys[-1]]


def coat(p):
    """Navy back, cream belly and the two rounded lobes of a penguin's face."""
    front = -p.y
    if front < 0:
        return NAVY
    belly = 1 - ((p.x / .335) ** 2 + ((p.z - .40) / .40) ** 2)
    face = max(1 - (((abs(p.x) - .125) / .165) ** 2 + ((p.z - 1.005) / .165) ** 2), 1 - ((p.x / .20) ** 2 + ((p.z - .90) / .12) ** 2))
    colour = mix(NAVY, WHITE, max(belly, face) * 5 + .5)
    cheek = 1 - (((abs(p.x) - .235) / .062) ** 2 + ((p.z - .915) / .045) ** 2)
    return mix(colour, BLUSH, cheek * 1.4) if cheek > 0 else colour


lathe(curve([(0, .03), (.24, .05), (.385, .20), (.435, .42), (.385, .64), (.315, .79), (.345, .92), (.345, 1.06), (.265, 1.22), (0, 1.31)], 5), 44, coat, squash=.93)
for s in (-1, 1):
    ball((s * .455, .01, .50), .20, (.28, .62, 1.25), NAVY, 3, Matrix.Rotation(s * -.42, 4, "Y"))
    ball((s * .17, -.16, .045), .13, (1.0, 1.35, .36), ORANGE, 2)
    for k in (-1, 0, 1):
        ball((s * .17 + k * .072, -.315, .04), .05, (.85, 1.2, .72), ORANGE, 1)
    ball((s * .125, -.312, 1.035), .066, (.80, .42, 1.12), INK, 3)
    ball((s * .105, -.342, 1.062), .020, (1, .5, 1), (1, 1, 1), 2)
    ball((s * .140, -.338, 1.005), .010, (1, .5, 1), (1, 1, 1), 1)
ball((0, -.335, .945), .075, (1.12, 1.25, .52), ORANGE, 3)
ball((0, -.33, .918), .055, (1.0, 1.1, .42), mix(ORANGE, (.6, .16, .03), .55), 2)
ball((0, .40, .16), .10, (.9, 1.0, .55), NAVY, 2)
# Sou'wester-yellow scarf with a knotted tail.
lathe(curve([(.322, .725), (.385, .735), (.405, .79), (.375, .835), (.318, .84)], 3), 32, COAT, squash=.95)
ball((.13, -.365, .775), .062, (1, .7, 1), COAT, 2)
for x, z, r in ((.165, .64, .20), (.09, .62, -.12)):
    ak_verts = bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((x, -.415, z)) @ Matrix.Rotation(r, 4, "Y") @ Matrix.Diagonal((.095, .035, .25, 1)))["verts"]
    own({f for v in ak_verts for f in v.link_faces}, mix(COAT, (.8, .35, .02), .18), False)
# Keeper's cap, worn at a slight tilt.
tilt = Matrix.Rotation(-.10, 3, "X") @ Matrix.Rotation(.10, 3, "Y")
cap = (0, .015, 1.20)
lathe([(.262, -.01), (.268, .075), (.262, .08)], 40, INK, cap, .96, True, tilt)
lathe([(.270, .022), (.276, .030), (.276, .042), (.270, .05)], 40, GOLD, cap, .96, True, tilt)
lathe(curve([(.262, .075), (.345, .125), (.335, .175), (.20, .205), (0, .212)], 3), 32, WHITE, cap, .96, True, tilt)
ball((0, -.275, 1.175), .165, (1.05, .72, .11), INK, 3, Matrix.Rotation(.30, 4, "X"))
before = set(bm.faces)
star(bm, (0, -.292, 1.275), .058, .026, .03, 0, 0)
own(set(bm.faces) - before, GOLD, False)
# Brass hand lantern on the right flipper.
at = Vector((-.585, -.10, .20))
lathe([(0, 0), (.085, 0), (.085, .028), (.06, .034)], 14, GOLD, at)
lathe([(.06, .03), (.074, .09), (.06, .155)], 14, srgb("fff0a8"), at)
lathe([(.088, .15), (.088, .172), (.03, .215), (0, .22)], 14, GOLD, at)
for i in range(10):
    a, b = math.pi * i / 10, math.pi * (i + 1) / 10
    p, q = (at + Vector((math.cos(t) * .062, 0, .20 + math.sin(t) * .085)) for t in (a, b))
    before = set(bm.faces)
    ak.add_cyl(bm, p, q, .011, .011, 6, 0)
    own(set(bm.faces) - before, GOLD)

bm.normal_update()
mesh = bpy.data.meshes.new("penguin-keeper")
bm.to_mesh(mesh)
for extra in [a for a in mesh.color_attributes if a.name != "Color"]:
    mesh.color_attributes.remove(extra)
mesh.uv_layers.remove(mesh.uv_layers[0])
mesh.color_attributes.active_color = mesh.color_attributes["Color"]
mesh.color_attributes.render_color_index = 0
mat = bpy.data.materials.new("Keeper")
mat.use_nodes = True
nt = mat.node_tree
attr = nt.nodes.new("ShaderNodeVertexColor")
attr.layer_name = "Color"
bsdf = nt.nodes["Principled BSDF"]
nt.links.new(attr.outputs[0], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = .62
mesh.materials.append(mat)
obj = bpy.data.objects.new("penguin-keeper", mesh)
bpy.context.scene.collection.objects.link(obj)
obj.select_set(True)
mesh.calc_loop_triangles()
print("PENGUIN tris", len(mesh.loop_triangles), tuple(obj.dimensions))
bpy.ops.export_scene.gltf(filepath=str(OUT / "penguin-keeper.glb"), export_format="GLB", use_selection=True, export_apply=True,
                          export_materials="EXPORT", export_vertex_color="ACTIVE")
hk.preview(obj, OUT / "penguin-keeper.png", -.42, .16)
