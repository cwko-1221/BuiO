"""blender -b --factory-startup -P fir.py -- <out dir> [bake]: the Snow Kingdom's firs.

Two boughs are modelled needle by needle, loaded with snow, and baked from above into one picture with its relief; the
trees are then put together bough by bough from bent cards that wear it. `fir-0` and `fir-1` stand close by, `fir-mid`
further off: the same boughs, laid round as skirts.
"""
import json
import math
import random
import shutil
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "_shared"))
from foliage_bakery import bake_sprig_atlas  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(args[0]).resolve()
rng = random.Random(77)
PI, TAU = math.pi, math.tau

# In the picture (-1..1 each way): a broad bough, a slender one, and a strip of bark and one of deep shade.
BROAD, SLIM = (-.98, .16), (.20, .74)
BARK, SHADE = (.80, .87), (.91, .98)


def material(name, colour, rough=.7):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    return m


def scene(sc):
    greens = [material(f"needle{i}", c) for i, c in enumerate(((.012, .062, .048), (.020, .092, .064), (.040, .135, .088), (.075, .19, .12)))]
    wood, snow, shade = material("wood", (.075, .042, .026)), material("snow", (.86, .90, .97)), material("shade", (.010, .040, .034))
    made = []

    def mesh(name, mats, bm):
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        for m in mats:
            me.materials.append(m)
        for p in me.polygons:
            p.use_smooth = True
        o = bpy.data.objects.new(name, me)
        sc.collection.objects.link(o)
        made.append(o)
        return o

    needles, stems = bmesh.new(), bmesh.new()
    lumps = []

    def needle(base, way, long, tone):
        way = way.normalized()
        side = way.cross(Vector((0, 0, 1)))
        if side.length < 1e-3:
            side = Vector((1, 0, 0))
        side = side.normalized() * .0062
        up = side.cross(way).normalized() * .005
        a, b = needles.verts.new(base - side), needles.verts.new(base + side)
        c, d = needles.verts.new(base + way * long * .6 - side * .8 + up), needles.verts.new(base + way * long * .6 + side * .8 + up)
        e = needles.verts.new(base + way * long)
        for f in ((a, b, d, c), (c, d, e)):
            needles.faces.new(f).material_index = tone

    def stem(a, b, r0, r1):
        d = (b - a)
        s = d.cross(Vector((0, 0, 1))).normalized()
        u = s.cross(d).normalized()
        rings = [[stems.verts.new(p + (s * math.cos(t) + u * math.sin(t)) * r) for t in (0, TAU / 5, TAU * .4, TAU * .6, TAU * .8)] for p, r in ((a, r0), (b, r1))]
        for i in range(5):
            j = (i + 1) % 5
            stems.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))

    def dress(a, b, thick, reach, load):
        """A twig: needles all round it, longest in the middle, and snow lying along the top."""
        d = b - a
        long = d.length
        fwd = d / long
        side = fwd.cross(Vector((0, 0, 1))).normalized()
        count = int(long / .0060)
        for i in range(count):
            t = (i + rng.random()) / count
            p = a + d * t
            for _ in range(3):
                ang = rng.uniform(-1, 1) * 1.45
                out = side * math.copysign(math.cos(ang), rng.random() - .5) + Vector((0, 0, math.sin(ang) * .55))
                needle(p, out * .85 + fwd * rng.uniform(.55, 1.0), reach * rng.uniform(.75, 1.15) * (1 - .35 * t), min(3, int(rng.random() ** 1.5 * 3 + t * 1.6)))
        for _ in range(9):
            needle(b, fwd + side * rng.uniform(-.5, .5) + Vector((0, 0, rng.uniform(-.2, .3))), reach * rng.uniform(.8, 1.1), 3)
        steps = max(2, int(long / .035))
        for i in range(steps + 1):
            t = i / steps
            if rng.random() > load or t > .93:
                continue
            r = thick * (1 - .45 * t) * rng.uniform(.75, 1.25)
            p = a + d * t + side * rng.uniform(-.25, .25) * r + Vector((0, 0, .035 + r * .18))
            lumps.append((p, r, fwd))

    for (x0, x1), twigs, spread, load in ((BROAD, 15, 1.0, .60), (SLIM, 12, .94, .62)):
        cx, half = (x0 + x1) / 2, (x1 - x0) / 2
        root, tip = Vector((cx, -.97, 0)), Vector((cx + .01, .86, .02))
        way = lambda t: root.lerp(tip, t) + Vector((math.sin(t * 5) * .02, 0, math.sin(t * PI) * .05))
        for i in range(14):
            stem(way(i / 14), way((i + 1) / 14), .020 * (1 - i / 15), .020 * (1 - (i + 1) / 15))
        dress(way(.04), way(1), .075 * half / .57, .085, load)
        for i in range(twigs):
            t = .07 + .86 * i / (twigs - 1)
            for s in (-1, 1):
                a = way(min(1, t + .02 * s))
                wide = half * spread * (.45 + .75 * math.sin(min(1, (t + .12) * 1.12) * PI) ** .8) * (1 - .42 * t) * rng.uniform(.88, 1.04)
                ang = math.radians(rng.uniform(40, 54) - 10 * t)
                wide = min(wide, half * .93) / math.sin(math.radians(50))
                b = a + Vector((s * math.sin(ang) * wide, math.cos(ang) * wide * .82, rng.uniform(-.03, .02)))
                b.y = min(b.y, .965)
                stem(a, b, .009, .003)
                dress(a, b, .044 * half / .57, .074, load)
                # And twigs upon the twigs.
                for k in (.34, .62):
                    if wide < half * .45:
                        continue
                    p = a.lerp(b, k)
                    q = p + Vector((s * math.sin(ang * .35), math.cos(ang * .35), -.02)) * wide * .30
                    dress(p, q, .038 * half / .57, .056, load * .8)
    for x0, x1, m in ((*BARK, wood), (*SHADE, shade)):
        bm = bmesh.new()
        cols, rows = 8, 120
        grid = [[bm.verts.new((x0 - .03 + (x1 - x0 + .06) * i / cols, -1 + 2 * j / rows, .03 * noise.noise(Vector((i * .9, j * .22, x0 * 9))))) for i in range(cols + 1)] for j in range(rows + 1)]
        for j in range(rows):
            for i in range(cols):
                bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        mesh("strip", [m], bm)
    mesh("needles", greens, needles)
    mesh("stems", [wood], stems)
    heap = bmesh.new()
    for p, r, fwd in lumps:
        got = bmesh.ops.create_icosphere(heap, subdivisions=2, radius=1)["verts"]
        side = fwd.cross(Vector((0, 0, 1))).normalized()
        seed = rng.random() * 50
        for v in got:
            d = v.co.copy()
            k = 1 + .34 * noise.noise(d * 1.7 + Vector((seed, 0, 0)))
            v.co = p + (fwd * d.x * 1.25 + side * d.y * .92 + Vector((0, 0, 1)) * d.z * .55) * r * k
    o = mesh("snow", [snow], heap)
    melt = o.modifiers.new("melt", "REMESH")  # the lumps run together into one load
    melt.mode, melt.voxel_size, melt.use_smooth_shade = "VOXEL", .0085, True
    soft = o.modifiers.new("soft", "SMOOTH")
    soft.factor, soft.iterations = .5, 4
    # What the camera sees from above is lit evenly: the game brings its own sun.
    w = bpy.data.worlds.new("w")
    sc.world = w
    return made


if "bake" in args or not (OUT / "fir-albedo.png").exists():
    work = OUT / "fir-bake"
    albedo, normal = bake_sprig_atlas(scene, str(work), size=1024, ortho_scale=2.0, samples_albedo=20, ao_distance=.12, ao_strength=.62)
    shutil.copy(albedo, OUT / "fir-albedo.png")
    shutil.copy(normal, OUT / "fir-normal.png")

# ---------------------------------------------------------------- trees out of cards
UV = 64  # the packer keeps places in the picture in 1/256ths: sixty-four to the width leaves them exact


def uv(x, y):
    return ((x + 1) / 2 * UV, (y + 1) / 2 * UV)


class Tree:
    def __init__(self):
        self.pos, self.nrm, self.col, self.uv, self.tri = [], [], [], [], []

    def grid(self, points, places, tones, axis):
        """points[row][col]; normals lean out from the trunk and up, as light falls on a whole tree rather than a leaf."""
        base, cols = len(self.pos), len(points[0])
        for row, place, tone in zip(points, places, tones):
            for p, at_, c in zip(row, place, tone):
                out = Vector((p.x, p.y, 0))
                out = out.normalized() if out.length > .02 else Vector((0, 0, 1))
                n = (out * .75 + Vector((0, 0, .82)) + axis * .25).normalized()
                self.pos.append((p.x, p.z, -p.y))
                self.nrm.append((n.x, n.z, -n.y))
                self.col.append((*c, 0))
                self.uv.append(at_)
        for j in range(len(points) - 1):
            for i in range(cols - 1):
                a = base + j * cols + i
                b, d, e = a + 1, a + cols, a + cols + 1
                for t in ((a, b, e), (a, e, d)):
                    p, q, r = (Vector(self.pos[k]) for k in t)
                    self.tri.append(t if (q - p).cross(r - p).y >= 0 else t[::-1])

    def entry(self, name, blob):
        e = dict(name=name, pivot=(0, 0, 0), walk=False, verts=len(self.pos), tris=len(self.tri), at=len(blob), uv=True)
        for a, t in ((self.pos, np.float32), (self.nrm, np.float32), (self.col, np.float32), (self.tri, np.uint32), (self.uv, np.float32)):
            blob.extend(np.array(a, t).tobytes())
        print(f"{name}: {len(self.tri)} triangles in all")
        return e


def bough(tree, z, a, long, pitch, sag, strip, tone, rows=4, cols=3, upright=False, out=0.0):
    """One card: out from the trunk, up a little, then bent down by its load; its edges hang."""
    x0, x1 = strip
    half = (x1 - x0) / 2 * long * .56 / .57 * (1 if strip is BROAD else 1.12)
    c, s = math.cos(a), math.sin(a)
    roll = rng.uniform(-.16, .16)
    points, places, tones = [], [], []
    for j in range(rows):
        t = j / (rows - 1)
        d = long * t * (1 - .16 * sag * t)
        h = z + long * (pitch * t - sag * t ** 1.7)
        row, place, tint = [], [], []
        for i in range(cols):
            q = i / (cols - 1) * 2 - 1
            w = q * half
            drop = -abs(q) ** 1.4 * half * (.30 + .40 * t) + q * half * roll
            if upright:
                d, h, drop = 0, z + long * t, 0
                w *= .8
            row.append(Vector((c * (d + .04 + out) - s * w, s * (d + .04 + out) + c * w, h + drop)))
            place.append(uv(x0 + (x1 - x0) * (q + 1) / 2, -1 + 2 * t * .985))
            k = tone * (.60 + .40 * t)
            tint.append((k, k, k * 1.01))
        points.append(row)
        places.append(place)
        tones.append(tint)
    tree.grid(points, places, tones, Vector((c, s, 0)))


def trunk(tree, high, r0, segs=6):
    rows = [[Vector((math.cos(TAU * i / segs) * r, math.sin(TAU * i / segs) * r, z)) for i in range(segs + 1)] for z, r in ((-.6, r0 * 1.25), (.35, r0), (high * .5, r0 * .6), (high * .97, .02))]
    mid = (BARK[0] + BARK[1]) / 2
    places = [[uv(BARK[0] + (BARK[1] - BARK[0]) * i / segs, -1 + 2 * k / 3) for i in range(segs + 1)] for k in range(4)]
    tree.grid(rows, places, [[(.9, .9, .9)] * (segs + 1)] * 4, Vector((0, 0, 0)))
    return mid


def core(tree, high, wide, segs=7):
    """Deep shade inside, so that the sky does not show through the middle of the tree."""
    rows = [[Vector((math.cos(TAU * i / segs) * r, math.sin(TAU * i / segs) * r, z)) for i in range(segs + 1)] for z, r in ((1.1, wide * .20), (high * .5, wide * .13), (high * .86, .02))]
    places = [[uv(SHADE[0] + (SHADE[1] - SHADE[0]) * (i % 2), -.9 + .8 * k) for i in range(segs + 1)] for k in range(3)]
    tree.grid(rows, places, [[(.8, .8, .8)] * (segs + 1)] * 3, Vector((0, 0, 0)))


blob, entries = bytearray(), []
for name, high, wide, tiers, round_ in (("fir-0", 7.5, 1.75, 15, 7), ("fir-1", 6.7, 2.05, 13, 7)):
    tree = Tree()
    trunk(tree, high, .21)
    core(tree, high, wide)
    turn = rng.random() * 6
    for k in range(tiers):
        t = k / (tiers - 1)
        z = 1.35 + (high - 2.05) * t
        long = wide * ((1 - t) ** .92 * .86 + .24) * rng.uniform(.95, 1.05)
        n = max(5, round(round_ * (1 - .30 * t)))
        turn += 2.4
        for j in range(n):
            a = turn + TAU * (j + rng.uniform(-.17, .17)) / n
            pitch, sag = .12 + .10 * t + rng.uniform(-.06, .06), (.66 - .06 * t) * rng.uniform(.84, 1.16)
            bough(tree, z + rng.uniform(-.10, .10), a, long * rng.uniform(.84, 1.12), pitch, sag, SLIM if t > .93 or rng.random() < .16 else BROAD, .80 + .26 * t + rng.uniform(-.05, .05))
    for j in range(3):  # the leader
        bough(tree, high - .95, j * TAU / 3, 1.12, 1.0, 0, SLIM, 1.1, upright=True)
    entries.append(tree.entry(name, blob))

tree = Tree()
trunk(tree, 7.0, .2, 4)
core(tree, 7.0, 2.0, 5)
for k in range(10):
    t, n = k / 9, 6 if k < 6 else 5
    z, long = 1.4 + 4.9 * t, 1.95 * ((1 - t) ** .92 * .84 + .25)
    for j in range(n):
        bough(tree, z, k * 2.4 + TAU * j / n, long, .14, .66 - .06 * t, BROAD if t < .9 else SLIM, .82 + .22 * t, rows=2 if k % 2 else 3, cols=3)
bough(tree, 6.0, 1, 1.1, 1, 0, SLIM, 1.05, rows=2, cols=3, upright=True)
bough(tree, 6.0, 2.6, 1.1, 1, 0, SLIM, 1.05, rows=2, cols=3, upright=True)
entries.append(tree.entry("fir-mid", blob))

tree = Tree()
core(tree, 7.0, 2.2, 4)
for k in range(6):
    t = k / 5
    for j in range(5):
        bough(tree, 1.5 + 4.6 * t, k * 2.4 + TAU * j / 5, 2.05 * ((1 - t) * .82 + .28), .14, .64, BROAD, .95 + .15 * t, rows=2, cols=3)
bough(tree, 5.9, 1, 1.3, 1, 0, SLIM, 1.05, rows=2, cols=2, upright=True)
entries.append(tree.entry("fir-far", blob))

# The great fir in the village: boughs no longer than the others', set further and further out from its trunk, and a
# list of where they end, for what hangs there (snow.py).
tree, HIGH, WIDE, TIERS = Tree(), 11.4, 3.45, 21
trunk(tree, HIGH, .34, 8)
rows = [[Vector((math.cos(TAU * i / 12) * r, math.sin(TAU * i / 12) * r, z)) for i in range(13)] for z, r in ((1.0, WIDE * .50), (3.2, WIDE * .46), (6.5, WIDE * .25), (HIGH * .90, .05))]
tree.grid(rows, [[uv(SHADE[0] + (SHADE[1] - SHADE[0]) * (i % 2), -.9 + .5 * k) for i in range(13)] for k in range(4)], [[(.7, .7, .7)] * 13] * 4, Vector((0, 0, 0)))
ends = []
turn = 0.0
for k in range(TIERS):
    t = k / (TIERS - 1)
    z = 1.35 + (HIGH - 2.35) * t ** .94
    reach = WIDE * ((1 - t) ** .95 * .93 + .13)
    turn += 2.4
    for layer in (0, 1):
        long = min(1.95, reach * .92) * (1 if layer == 0 else .92)
        out_ = max(0, reach - long) * (1 if layer == 0 else .55)
        n = max(5, round(TAU * (reach * (.80 if layer == 0 else .5)) / .98))
        if layer and reach < 1.9:
            continue
        for j in range(n):
            a = turn + layer * .4 + TAU * (j + rng.uniform(-.14, .14)) / n
            size, pitch, sag = long * rng.uniform(.90, 1.10), .10 + .12 * t + rng.uniform(-.05, .05), (.60 - .10 * t) * rng.uniform(.88, 1.12)
            h = z + rng.uniform(-.10, .10) + layer * .10
            bough(tree, h, a, size, pitch, sag, SLIM if t > .94 else BROAD, .82 + .24 * t - .12 * layer, out=out_)
            if layer == 0:
                d = out_ + size * (1 - .16 * sag)
                ends.append((a % TAU, d, h + size * (pitch - sag), k, t))
for j in range(4):
    bough(tree, HIGH - 1.15, j * TAU / 4, 1.2, 1.0, 0, SLIM, 1.1, upright=True)
entries.append(tree.entry("fir-xmas", blob))
balls, bulbs, bows = [], [], []
for i, (a, d, h, k, t) in enumerate(ends):
    c, s = math.cos(a), math.sin(a)
    if i % 3 == 0 and t < .95:
        r = .195 - .075 * t + .03 * (i % 2)
        balls.append([round(c * (d - .10), 3), round(s * (d - .10), 3), round(h - r * .9, 3), round(r, 3)])
    elif i % 11 == 1 and t < .85:
        bows.append([round(c * (d - .02), 3), round(s * (d - .02), 3), round(h + .10, 3), round(a, 3)])
    for q, side in ((.02, .0), (.42, .24), (.42, -.24)):
        if (i + int(side * 50)) % 2 == 0:
            bulbs.append([round(c * (d - q) - s * side, 3), round(s * (d - q) + c * side, 3), round(h + .10 + q * .34, 3)])


def skin(a, z):
    """How far out the boughs reach at a height."""
    t = max(0, min(1, (z - .75) / (HIGH - 2.35))) ** (1 / .94)
    return WIDE * ((1 - t) ** .95 * .93 + .13) * .93


garlands = []
for start in (0, PI):
    way, n = [], 150
    for i in range(n + 1):
        q = i / n
        a, z = start + q * TAU * 3.1, 1.25 + (HIGH - 2.9) * q
        z -= .17 * abs(math.sin(a * 4.5)) * (1 - .5 * q)
        r = skin(a, z) + .04
        way.append([round(math.cos(a) * r, 3), round(math.sin(a) * r, 3), round(z, 3)])
    garlands.append(way)
(OUT / "xmas.json").write_text(json.dumps(dict(balls=balls, bulbs=bulbs, bows=bows, garlands=garlands, top=HIGH - .05)), "utf8")
print("hung:", len(balls), "balls", len(bulbs), "lights", len(bows), "bows")
(OUT / "snow-firs.bin").write_bytes(blob)
(OUT / "snow-firs.json").write_text(json.dumps(dict(meshes=entries, protos=[], boxes=[], extras={})), "utf8")
