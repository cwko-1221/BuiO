"""Modelling with Blender's own modifiers, for lacquered bodywork, moulded seats and machinery (rides.py, snow.py)."""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "realms"))
from realm_kit import PI, TAU  # noqa: E402


def solid(p, verts, faces, mat, subsurf=0, bevel=0.0, segments=2, thick=0.0, mirror=False, crease=(), mats=None):
    """A cage refined by modifiers, then taken into the part: how lacquered bodywork and moulded seats get their curves."""
    me = bpy.data.meshes.new("cage")
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    for _ in range(max([mat, *(mats or [])]) + 1):
        me.materials.append(None)
    for i, poly in enumerate(me.polygons):
        poly.material_index, poly.use_smooth = (mats[i] if mats else mat), True
    ob = bpy.data.objects.new("cage", me)
    bpy.context.scene.collection.objects.link(ob)
    if crease:
        a = me.attributes.new("crease_edge", "FLOAT", "EDGE")
        sharp = {tuple(sorted(e)) for e in crease}
        for i, e in enumerate(me.edges):
            if tuple(sorted(e.vertices)) in sharp:
                a.data[i].value = .85
    if mirror:
        m = ob.modifiers.new("mirror", "MIRROR")
        m.use_clip, m.merge_threshold = True, .002
    if thick:
        m = ob.modifiers.new("thick", "SOLIDIFY")
        m.thickness, m.offset = thick, 0
    if bevel:
        m = ob.modifiers.new("bevel", "BEVEL")
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, segments, "ANGLE", math.radians(28)
    if subsurf:
        m = ob.modifiers.new("soft", "SUBSURF")
        m.levels = m.render_levels = subsurf
    bpy.context.view_layer.update()
    got = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    vs = [p.v(*v.co) for v in got.vertices]
    made = []
    for poly in got.polygons:
        try:
            f = p.bm.faces.new([vs[i] for i in poly.vertices])
        except ValueError:
            continue
        f.material_index, f.smooth = poly.material_index, True
        made.append(f)
    bmesh.ops.recalc_face_normals(p.bm, faces=made)
    bpy.data.objects.remove(ob)
    return p.mark(made)


BOX = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]


def block(p, c, s, mat, bevel=.01, rot=(0, 0, 0), segments=2, taper=1.0):
    """A box with rounded edges; `taper` narrows its top."""
    x, y, z = (q / 2 for q in s)
    m = Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4()
    vs = [m @ Vector((sx * x * (taper if sz > 0 else 1), sy * y * (taper if sz > 0 else 1), sz * z)) for sz in (-1, 1) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return solid(p, vs, BOX, mat, bevel=bevel, segments=segments)


def skin(p, sections, mat, subsurf=2, crease_rows=(), pick=None, tail=None):
    """Bodywork over half-sections [(y, [(x, z), ...])], bottom middle to top middle, mirrored and softened."""
    n = len(sections[0][1])
    vs = [(x, y, z) for y, s in sections for x, z in s]
    fs, ms = [], []
    for j in range(len(sections) - 1):
        for i in range(n - 1):
            a = j * n + i
            fs.append((a, a + 1, a + n + 1, a + n))
            ms.append(pick(j, i) if pick else mat)
    for j in (0, len(sections) - 1):
        mid = len(vs)
        y, s = sections[j]
        vs.append((0, y, sum(q[1] for q in s) / n))
        for i in range(n - 1):
            fs.append((j * n + i, mid, j * n + i + 1))
            ms.append((pick(j, i) if j == 0 else tail if tail is not None else mat) if pick else mat)
    crease = [(j * n + i, (j + 1) * n + i) for i in crease_rows for j in range(len(sections) - 1)]
    return solid(p, vs, fs, mat, subsurf=subsurf, mirror=True, crease=crease, mats=ms)


def rod(p, pts, r, mat, segs=8, caps=True):
    return p.tube(pts, r, segs, mat, caps)


def curve(pts, n):
    """More points along a bent tube, so that it bends rather than kinks."""
    q = [Vector(v) for v in pts]
    q = [q[0] * 2 - q[1]] + q + [q[-1] * 2 - q[-2]]
    out = []
    for i in range(1, len(q) - 2):
        for k in range(n):
            t = k / n
            out.append(.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t ** 2 + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3))
    return [tuple(v) for v in out] + [tuple(q[-2])]


def between(a, b, t):
    return tuple(Vector(a).lerp(Vector(b), t))


def spring(p, a, b, r, turns, thick, mat):
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    u = d.cross(Vector((0, 1, 0))).normalized()
    v = d.cross(u)
    n = turns * 9
    p.tube([a + (b - a) * (i / n) + (u * math.cos(TAU * i / 9) + v * math.sin(TAU * i / 9)) * r for i in range(n + 1)], thick, 5, mat)


def wheel(p, x, y, z, r, w, tyre, hub):
    keep, p.m = p.m, p.m @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(PI / 2, 4, "Y")
    p.lathe([(r * .45, -w / 2), (r * .92, -w / 2), (r, -w * .32), (r, w * .32), (r * .92, w / 2), (r * .45, w / 2)], 18, tyre)
    p.lathe([(0, -w * .56), (r * .34, -w * .56), (r * .45, -w * .42), (r * .45, w * .42), (r * .34, w * .56), (0, w * .56)], 12, hub)
    p.m = keep
