"""Modelling kit for the island-life art. Run inside Blender: see build.py.

Every piece is built from soft, bevelled parts, one unit to a floor cell, front facing -y.
A part carries a surface name (which picks a shared material in the game), a colour and its own
grain-aligned UVs. The finished piece gets baked ambient occlusion and is written as a small GLB.
"""
import bpy, bmesh, json, math, random, struct
from mathutils import Vector, Matrix, Quaternion, noise
from mathutils.bvhtree import BVHTree

UV_UNIT = 512  # UVs are stored as whole numbers of 1/512

def hexc(s):
    s = s.lstrip('#')
    v = [int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v)

C = dict(
    oak='#d29a5c', oakl='#e6bd86', oakd='#a96f3b', walnut='#7d4a2b', walnutd='#5a3420', birch='#efd6ac',
    cream='#f6ecd8', white='#fbf7ee', sage='#9fae82', saged='#74865c', green='#4b8458', greend='#33613f', mint='#b9dcc4',
    coral='#ef8f78', pink='#f4a8a8', red='#d9483b', orange='#f0933c', yellow='#f7cb4d', gold='#f0bd4c', brass='#e0ae58',
    sky='#8fc6e6', blue='#3f7fb8', navy='#2c4470', plum='#7c2f66', plumd='#5a1f4c', lilac='#bfa4e8', teal='#3f8f8c',
    grey='#9aa0a3', greyd='#5b6165', black='#44464b', iron='#5a5a62', terra='#d4764a', clay='#c0643c', soil='#6b4630',
    leaf='#5fa84a', leafd='#3d7f3a', leafl='#93c95a', moss='#7f9c3f', stone='#a7a49a', stoned='#7f7c76', rope='#e2cda2',
    straw='#dcae67', strawd='#bd8b48', skin='#f3c9a0', brown='#9a6238', brownd='#6d4226', bear='#b87f4a',
)

def col(c):
    if isinstance(c, str):
        return hexc(C.get(c, c))
    return c

class Piece:
    def __init__(self, name):
        self.name = name
        self.bms = []          # (bmesh, material, sharp angle)
        self.extras = {}
        self.node = 'main'     # moving parts (a lid, a clock hand) are separate nodes
        self.pivots = {'main': (0, 0, 0)}

    def part(self, name, pivot):
        self.node = name; self.pivots[name] = pivot
        return self

    def __enter__(self): return self
    def __exit__(self, *a): self.node = 'main'

    # ---- assembly -------------------------------------------------------
    def add(self, bm, mat, color, at=(0, 0, 0), rot=None, uv='box', grain=None, sharp=42, jitter=0.0, scale=None, stripe=None):
        c = col(color)
        if jitter:
            k = 1 + random.uniform(-jitter, jitter)
            c = tuple(min(1, v * k) for v in c)
        layer = bm.loops.layers.float_color.new('c')
        for f in bm.faces:
            f.smooth = True
            for l in f.loops:
                l[layer] = (*c, 1)
        if stripe:  # crisp woven bands: (axis, first, width, other colour)
            ax, first, width, other = stripe; o = col(other)
            for f in bm.faces:
                if int((f.calc_center_median()[ax] - first) // width) % 2:
                    for l in f.loops: l[layer] = (*o, 1)
        if uv == 'box':
            self._box_uv(bm, grain)
        m = Matrix.Translation(Vector(at))
        if rot:
            m = m @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
        if scale:
            m = m @ Matrix.Diagonal((*scale, 1))
        bm.transform(m)
        if m.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        self.bms.append((bm, mat, sharp, self.node))
        return bm

    def _box_uv(self, bm, grain):
        uvl = bm.loops.layers.uv.verify()
        lo = Vector((1e9,) * 3); hi = -lo
        for v in bm.verts:
            for k in range(3):
                lo[k] = min(lo[k], v.co[k]); hi[k] = max(hi[k], v.co[k])
        size = hi - lo
        g = {'x': 0, 'y': 1, 'z': 2}.get(grain, max(range(3), key=lambda k: size[k]))
        off = (random.random() * 3, random.random() * 3)
        bm.normal_update()
        for f in bm.faces:
            n = max(range(3), key=lambda k: abs(f.normal[k]))
            axes = [k for k in range(3) if k != n]
            if g in axes:
                a, b = g, [k for k in axes if k != g][0]
            else:
                a, b = axes
            for l in f.loops:
                l[uvl].uv = (l.vert.co[a] + off[0], l.vert.co[b] + off[1] + (l.vert.co[n] * .5))

    def paint(self, bm, fn, hard=False):
        """Recolour by position: fn(co, normal, colour) -> colour. hard=True colours whole faces."""
        layer = bm.loops.layers.float_color['c']
        bm.normal_update()
        for f in bm.faces:
            for l in f.loops:
                r = fn(f.calc_center_median() if hard else l.vert.co, f.normal if hard else l.vert.normal, l[layer][:3])
                if r is not None:
                    l[layer] = (*col(r), 1)

    # ---- parts ------------------------------------------------------------
    def box(self, w, d, h, at=(0, 0, 0), c='oak', mat='wood', r=.035, seg=2, rot=None, taper=None, grain=None, jitter=.03, cuts=True, **k):
        """A bevelled board or block standing on `at` (its bottom centre)."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        r = min(r, w * .49, d * .49, h * .49)
        for v in bm.verts:
            v.co = Vector((v.co.x * w, v.co.y * d, (v.co.z + .5) * h))
            if taper and v.co.z > h * .5:
                v.co.x *= taper[0]; v.co.y *= taper[1]
        if r > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        if cuts: self._cuts(bm)
        return self.add(bm, mat, c, at, rot, grain=grain, jitter=jitter, **k)

    def _cuts(self, bm, step=.42):
        for axis in range(3):
            lo = min(v.co[axis] for v in bm.verts); hi = max(v.co[axis] for v in bm.verts)
            n = int((hi - lo) / step)
            for i in range(1, n + 1):
                co = [0, 0, 0]; no = [0, 0, 0]
                co[axis] = lo + (hi - lo) * i / (n + 1); no[axis] = 1
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no)

    def slab(self, w, d, h, at=(0, 0, 0), rc=.2, c='oak', mat='wood', r=.03, seg=2, corner=5, rot=None, grain=None, cuts=True, jitter=.03, **k):
        """A board with rounded corners (a table top, a rug, a screen)."""
        bm = bmesh.new()
        rc = min(rc, w / 2 - 1e-4, d / 2 - 1e-4)
        pts = []
        for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for i in range(corner + 1):
                a = math.radians(a0 + 90 * i / corner)
                pts.append((cx * (w / 2 - rc) + math.cos(a) * rc, cy * (d / 2 - rc) + math.sin(a) * rc))
        self._prism(bm, pts, h, r, seg)
        if cuts: self._cuts(bm)
        return self.add(bm, mat, c, at, rot, grain=grain, jitter=jitter, **k)

    def prism(self, pts, h, at=(0, 0, 0), c='oak', mat='wood', r=.02, seg=2, rot=None, **k):
        bm = bmesh.new(); self._prism(bm, pts, h, r, seg)
        return self.add(bm, mat, c, at, rot, **k)

    def _prism(self, bm, pts, h, r, seg):
        vs = [bm.verts.new((x, y, 0)) for x, y in pts]
        f = bm.faces.new(vs)
        f.normal_update()
        if f.normal.z > 0: f.normal_flip()
        ret = bmesh.ops.extrude_face_region(bm, geom=[f])
        top = [e for e in ret['geom'] if isinstance(e, bmesh.types.BMVert)]
        for v in top: v.co.z += h
        bm.normal_update()
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        r = min(r, h * .49)
        if r > 0:
            rim = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
            bmesh.ops.bevel(bm, geom=rim, offset=r, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        caps = [f for f in bm.faces if len(f.verts) > 4]
        for f in caps:
            bmesh.ops.poke(bm, faces=[f])

    def cyl(self, r, h, at=(0, 0, 0), r2=None, c='oak', mat='wood', b=.025, n=20, rot=None, grain='z', **k):
        """A round post or drum. r2 is the radius at the top."""
        r2 = r if r2 is None else r2
        b = min(b, h * .45, r * .9, r2 * .9 if r2 > .02 else b)
        prof = [(0, 0), (r - b, 0), (r - b * .3, b * .3), (r, b), (r2, h - b), (r2 - b * .3, h - b * .3), (r2 - b, h), (0, h)]
        if h > .6:
            m = [(r + (r2 - r) * t, b + (h - 2 * b) * t) for t in [i / (int(h / .4) + 1) for i in range(1, int(h / .4) + 1)]]
            prof[4:4] = m
        return self.lathe(prof, at, c=c, mat=mat, n=n, rot=rot, grain=grain, **k)

    def lathe(self, prof, at=(0, 0, 0), c='oak', mat='paint', n=24, rot=None, uv='lathe', grain=None, smooth=None, squash=None, sharp=42, **k):
        """Turned round the upright. prof: (radius, height) from the bottom up."""
        if smooth: prof = spline(prof, smooth)
        bm = bmesh.new(); rings = []
        for r, z in prof:
            if r < 1e-4:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((math.cos(2 * math.pi * i / n) * r, math.sin(2 * math.pi * i / n) * r * (squash or 1), z)) for i in range(n)])
        uvl = bm.loops.layers.uv.verify()
        length = 0; avg = max(.05, sum(p[0] for p in prof) / len(prof)); reps = max(1, round(2 * math.pi * avg))
        for k0 in range(len(rings) - 1):
            a, b = rings[k0], rings[k0 + 1]
            dl = math.hypot(prof[k0 + 1][0] - prof[k0][0], prof[k0 + 1][1] - prof[k0][1])
            for i in range(n):
                j = (i + 1) % n
                u0, u1 = i / n * reps, (i + 1) / n * reps
                if len(a) == 1 and len(b) == 1: continue
                if len(a) == 1: vs, uvs = [a[0], b[j], b[i]], [(u0, length), (u1, length + dl), (u0, length + dl)]
                elif len(b) == 1: vs, uvs = [a[i], a[j], b[0]], [(u0, length), (u1, length), (u0, length + dl)]
                else: vs, uvs = [a[i], a[j], b[j], b[i]], [(u0, length), (u1, length), (u1, length + dl), (u0, length + dl)]
                f = bm.faces.new(vs)
                for l, q in zip(f.loops, uvs):
                    l[uvl].uv = (q[1], q[0]) if mat == 'wood' else q
            length += dl
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.normal_update()
        if mat == 'wood':  # a table top is a board, not a wheel of splinters
            ox, oy = random.random() * 3, random.random() * 3
            for f in bm.faces:
                if abs(f.normal.z) > .75:
                    for l in f.loops: l[uvl].uv = (l.vert.co.x + ox, l.vert.co.y + oy)
        return self.add(bm, mat, c, at, rot, uv=uv, sharp=sharp, **k)

    def ball(self, r, at=(0, 0, 0), c='white', mat='paint', n=16, rot=None, **k):
        r = (r, r, r) if not isinstance(r, tuple) else r
        prof = [(math.sin(math.pi * i / (n // 2)), -math.cos(math.pi * i / (n // 2))) for i in range(n // 2 + 1)]
        prof[0] = (0, -1); prof[-1] = (0, 1)
        return self.lathe(prof, at, c=c, mat=mat, n=n, rot=rot, scale=r, **k)

    def tube(self, pts, r=.04, c='oak', mat='wood', n=8, at=(0, 0, 0), rot=None, closed=False, smooth=4, caps=True, **k):
        """A bent rod through the points; r may be a list along it."""
        rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
        path = [(*p, q) for p, q in zip(pts, rs)]
        if smooth: path = spline(path, smooth, closed)
        P = [Vector(p[:3]) for p in path]; R = [p[3] for p in path]
        bm = bmesh.new(); uvl = bm.loops.layers.uv.verify(); rings = []
        N = len(P); up = None
        for i in range(N):
            t = (P[(i + 1) % N] - P[i - 1]) if closed or 0 < i < N - 1 else (P[1] - P[0] if i == 0 else P[-1] - P[-2])
            t.normalize()
            if up is None:
                up = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0))
            s = t.cross(up).normalized(); up = s.cross(t).normalized()
            rings.append([bm.verts.new(P[i] + (s * math.cos(2 * math.pi * j / n) + up * math.sin(2 * math.pi * j / n)) * R[i]) for j in range(n)])
        length = 0
        for i in range(N if closed else N - 1):
            a, b = rings[i], rings[(i + 1) % N]; dl = (P[(i + 1) % N] - P[i]).length
            for j in range(n):
                q = (j + 1) % n
                f = bm.faces.new([a[j], b[j], b[q], a[q]])
                for l, uv in zip(f.loops, [(length, j / n * .5), (length + dl, j / n * .5), (length + dl, (j + 1) / n * .5), (length, (j + 1) / n * .5)]):
                    l[uvl].uv = uv
            length += dl
        if caps and not closed:
            for ring, i, s in ((rings[0], 0, -1), (rings[-1], N - 1, 1)):
                d = (P[1] - P[0]).normalized() * -1 if s < 0 else (P[-1] - P[-2]).normalized()
                tip = bm.verts.new(P[i] + d * R[i] * .7)
                mid = [bm.verts.new(P[i] + d * R[i] * .5 + (v.co - P[i]) * .72) for v in ring]
                for j in range(n):
                    q = (j + 1) % n
                    bm.faces.new([ring[j], ring[q], mid[q], mid[j]]); bm.faces.new([mid[j], mid[q], tip])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(bm, mat, c, at, rot, uv='own', sharp=60, **k)

    def soft(self, w, d, h, at=(0, 0, 0), c='cream', mat='cloth', r=.12, bulge=.05, n=7, rot=None, dimple=0, sag=None, wrinkle=0, **k):
        """A stuffed block: rounded box whose faces swell. Cushions, mattresses, plush."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=n, use_grid_fill=True)
        r = min(r, w * .5, d * .5, h * .5)
        half = Vector((w / 2, d / 2, h / 2)); inner = half - Vector((r, r, r))
        for v in bm.verts:
            u = v.co.copy()
            # push grid lines toward the edges so the rounding gets the vertices
            u = Vector([math.copysign(abs(x) ** .8, x) for x in u])
            p = Vector((u.x * half.x, u.y * half.y, u.z * half.z))
            q = Vector([max(-inner[i], min(inner[i], p[i])) for i in range(3)])
            dirn = p - q
            if dirn.length > 1e-6: p = q + dirn.normalized() * r
            ux, uy, uz = (min(1, abs(p[i]) / half[i]) for i in range(3))
            p.z += math.copysign(bulge * (1 - ux ** 2) * (1 - uy ** 2) * uz ** 3, p.z)
            p.x += math.copysign(bulge * .7 * (1 - uz ** 2) * (1 - uy ** 2) * ux ** 3, p.x)
            p.y += math.copysign(bulge * .7 * (1 - uz ** 2) * (1 - ux ** 2) * uy ** 3, p.y)
            if dimple and p.z > 0: p.z -= dimple * math.exp(-((p.x / half.x) ** 2 + (p.y / half.y) ** 2) * 9)
            if sag and p.z > 0: p.z -= sag * (1 - ux ** 2) * (1 - uy ** 2)
            if wrinkle: p += Vector((noise.noise(p * 5), noise.noise(p * 5 + Vector((9, 0, 0))), noise.noise(p * 5 + Vector((0, 9, 0))))) * wrinkle
            v.co = p + Vector((0, 0, h / 2))
        return self.add(bm, mat, c, at, rot, sharp=180, **k)

    def pillow(self, w, d, h, at=(0, 0, 0), c='cream', mat='cloth', rot=None, n=12, **k):
        """Two sheets sewn at the rim, corners drawn out."""
        bm = bmesh.new(); grid = {}
        for side in (1, -1):
            for i in range(n + 1):
                for j in range(n + 1):
                    u, v = i / n * 2 - 1, j / n * 2 - 1
                    rim = i in (0, n) or j in (0, n)
                    if side < 0 and rim: grid[side, i, j] = grid[1, i, j]; continue
                    x = u * w / 2 * (1 - .10 * (1 - v * v) * abs(u) ** 2); y = v * d / 2 * (1 - .10 * (1 - u * u) * abs(v) ** 2)
                    z = h / 2 * max(0, (1 - u ** 4) * (1 - v ** 4)) ** .55
                    grid[side, i, j] = bm.verts.new((x, y, side * z + h / 2))
            for i in range(n):
                for j in range(n):
                    q = [grid[side, i, j], grid[side, i + 1, j], grid[side, i + 1, j + 1], grid[side, i, j + 1]]
                    bm.faces.new(q if side > 0 else q[::-1])
        return self.add(bm, mat, c, at, rot, sharp=180, **k)

    def blob(self, r, at=(0, 0, 0), c='leaf', mat='leafy', sub=2, amp=.12, freq=2.5, rot=None, flat=None, **k):
        """A lumpy ball: foliage, rocks, moss."""
        r = (r, r, r) if not isinstance(r, tuple) else r
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        o = Vector((random.random() * 9, random.random() * 9, random.random() * 9))
        for v in bm.verts:
            v.co *= 1 + noise.noise(v.co * freq * .5 + o) * amp * 2
            if flat is not None and v.co.z < -flat: v.co.z = -flat
        return self.add(bm, mat, c, at, rot, scale=r, sharp=k.pop('sharp', 180), **k)

    def leaf(self, length, width, at=(0, 0, 0), c='leaf', yaw=0, pitch=45, droop=60, n=5, fold=.25, mat='leaf', shape='leaf', tip=None, roll=0, **k):
        """One bent blade, thick enough to be seen from both sides."""
        bm = bmesh.new(); uvl = bm.loops.layers.uv.verify(); rows = []
        p = Vector((0, 0, 0)); a = math.radians(pitch); step = length / n
        for i in range(n + 1):
            t = i / n
            wd = {'leaf': math.sin(math.pi * min(1, t * .92 + .06)) ** .8, 'blade': (1 - t) ** .6 * min(1, t * 6 + .5), 'round': math.sqrt(max(0, 1 - (t * 2 - 1) ** 2)) * .98 + .02, 'petal': math.sin(math.pi * min(1, t * .75 + .06)) ** .7}[shape] * width / 2
            if i == n: wd = width * (.02 if shape != 'petal' else .28)
            up = Vector((-math.sin(a), 0, math.cos(a)))
            rows.append([bm.verts.new(p + Vector((0, s * wd, 0)) + up * abs(s) * wd * fold) for s in (-1, 0, 1)])
            p = p + Vector((math.cos(a), 0, math.sin(a))) * step; a -= math.radians(droop) / n
        for i in range(n):
            for j in (0, 1):
                f = bm.faces.new([rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]])
                for l, uv in zip(f.loops, [(i / n, j / 2), ((i + 1) / n, j / 2), ((i + 1) / n, (j + 1) / 2), (i / n, (j + 1) / 2)]): l[uvl].uv = uv
        bm.normal_update()
        r = self.add(bm, mat, c, at, (roll, 0, yaw), uv='own', sharp=180, **k)
        return r

    def decal(self, w, h, name, at=(0, 0, 0), rot=None, c=(1, 1, 1), round_=0, n=28, curve=0):
        """A flat picture facing -y (or as turned), UV 0..1. round_=1 makes a disc."""
        bm = bmesh.new(); uvl = bm.loops.layers.uv.verify()
        if round_:
            ctr = bm.verts.new((0, 0, 0)); ring = [bm.verts.new((math.cos(2 * math.pi * i / n) * w / 2, 0, math.sin(2 * math.pi * i / n) * h / 2)) for i in range(n)]
            faces = [bm.faces.new([ctr, ring[i], ring[(i + 1) % n]]) for i in range(n)]
        else:
            m = 8 if curve else 1; cols = []
            for i in range(m + 1):
                x = (i / m - .5) * w
                cols.append([bm.verts.new((x, curve * ((2 * i / m - 1) ** 2), z)) for z in (-h / 2, h / 2)])
            faces = [bm.faces.new([cols[i][0], cols[i + 1][0], cols[i + 1][1], cols[i][1]]) for i in range(m)]
        for f in faces:
            for l in f.loops: l[uvl].uv = (l.vert.co.x / w + .5, l.vert.co.z / h + .5)
        bm.normal_update()
        for f in bm.faces:
            if f.normal.y > 0: f.normal_flip()
        return self.add(bm, 'decal-' + name, c, at, rot, uv='own', sharp=180)

    def mirror(self, fn, axis=0):
        for s in (-1, 1): fn(s)

    # ---- finish -------------------------------------------------------------
    def transform(self, m):
        for bm, *_ in self.bms: bm.transform(m)

    def finish(self, path, ao_reach=.7, ground=True, ao=True, budget=None):
        meshes = []
        for bm, mat, sharp, node in self.bms:
            bm.normal_update()
            me = bpy.data.meshes.new('part'); bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='BEAUTY'); bm.to_mesh(me); bm.free()
            me.shade_smooth()
            if sharp < 180: me.set_sharp_from_angle(angle=math.radians(sharp))
            ob = bpy.data.objects.new('part', me); bpy.context.collection.objects.link(ob)
            if sharp < 180:
                w = ob.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
            dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg); m2 = ev.to_mesh()
            normals = [tuple(n.vector) for n in m2.corner_normals]
            uv = m2.uv_layers.active.data if m2.uv_layers.active else None
            colr = m2.color_attributes['c'].data
            tris = []
            for poly in m2.polygons:
                tri = []
                for li in poly.loop_indices:
                    v = m2.loops[li].vertex_index
                    tri.append((tuple(m2.vertices[v].co), normals[li], tuple(uv[li].uv) if uv else (0, 0), tuple(colr[li].color)[:3]))
                tris.append(tri)
            meshes.append((mat, tris, node)); ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        self.bms = []
        # occlusion against the whole piece and the floor it stands on
        vs, fs = [], []
        for mat, tris, node in meshes:
            if mat in ('glass', 'flame', 'halo'): continue
            for t in tris:
                fs.append((len(vs), len(vs) + 1, len(vs) + 2)); vs += [Vector(q[0]) for q in t]
        tree = BVHTree.FromPolygons(vs, fs) if fs else None
        rays = hemisphere(40); cache = {}
        def occl(p, n):
            key = (round(p[0], 3), round(p[1], 3), round(p[2], 3), round(n[0], 1), round(n[1], 1), round(n[2], 1))
            if key in cache: return cache[key]
            P, N = Vector(p), Vector(n).normalized(); q = Vector((0, 0, 1)).rotation_difference(N)
            hit = 0
            for d in rays:
                dr = q @ d; o = P + N * .006 + dr * .002
                loc, _, _, dist = tree.ray_cast(o, dr, ao_reach)
                if ground and dr.z < -1e-3:
                    g = -o.z / dr.z
                    if g > 0 and (dist is None or g < dist): dist = g if g < ao_reach else dist
                if dist is not None: hit += (1 - dist / ao_reach) ** .8
            a = 1 - hit / len(rays); a = max(.12, min(1, a * 1.12)); cache[key] = a
            return a
        nodes = {}; lo = [1e9] * 3; hi = [-1e9] * 3; ntri = 0
        for mat, tris, node in meshes:
            look, verts, idx = nodes.setdefault(node, {}).setdefault(mat, ({}, [], []))
            pv = self.pivots[node]; pg = (pv[0], pv[2], -pv[1])
            for t in tris:
                ntri += 1
                for p, n, uv, c in t:
                    a = occl(p, n) if ao and tree and mat not in ('glass', 'flame', 'halo') else 1
                    gp = (p[0], p[2], -p[1]); gn = (n[0], n[2], -n[1])
                    for k in range(3): lo[k] = min(lo[k], gp[k]); hi[k] = max(hi[k], gp[k])
                    gp = tuple(gp[k] - pg[k] for k in range(3))
                    key = (tuple(round(v, 4) for v in gp), tuple(round(v, 2) for v in gn), tuple(round(v, 3) for v in uv), tuple(round(v, 3) for v in c))
                    i = look.get(key)
                    if i is None:
                        i = look[key] = len(verts); verts.append((gp, gn, uv, c, a))
                    idx.append(i)
        write_glb(path, nodes, {n: (p[0], p[2], -p[1]) for n, p in self.pivots.items()}, self.extras)
        return dict(tris=ntri, lo=[round(v, 3) for v in lo], hi=[round(v, 3) for v in hi], mats=sorted({m for n in nodes.values() for m in n}))

def hemisphere(n):
    out = []
    for i in range(n):
        u = (i + .5) / n; phi = i * 2.399963
        r = math.sqrt(u); out.append(Vector((r * math.cos(phi), r * math.sin(phi), math.sqrt(1 - u))))
    return out

def spline(pts, per, closed=False):
    """Catmull-Rom through the points."""
    pts = [tuple(p) for p in pts]; n = len(pts); out = []
    for i in range(n if closed else n - 1):
        p0 = pts[(i - 1) % n] if closed or i > 0 else pts[0]; p1 = pts[i]; p2 = pts[(i + 1) % n]; p3 = pts[(i + 2) % n] if closed or i + 2 < n else pts[-1]
        for s in range(per):
            t = s / per
            out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    if not closed: out.append(pts[-1])
    return out

def write_glb(path, nodes, pivots, extras):
    blob = bytearray(); views = []; acc = []; mats = []; gnodes = []; meshes = []
    def view(data, target, stride=None):
        while len(blob) % 4: blob.append(0)
        v = dict(buffer=0, byteOffset=len(blob), byteLength=len(data), target=target)
        if stride: v['byteStride'] = stride
        blob.extend(data); views.append(v); return len(views) - 1
    def mid_of(mat):
        for i, m in enumerate(mats):
            if m['name'] == mat: return i
        mats.append(dict(name=mat)); return len(mats) - 1
    for node in nodes:
        prims = nodes[node]; plist = []
        lo = [min(v[0][k] for m in prims.values() for v in m[1]) for k in range(3)]
        hi = [max(v[0][k] for m in prims.values() for v in m[1]) for k in range(3)]
        mid = [(a + b) / 2 for a, b in zip(lo, hi)]; half = max(1e-4, max((b - a) / 2 for a, b in zip(lo, hi)))
        for mat in sorted(prims):
            _, verts, idx = prims[mat]
            q = [[max(-32767, min(32767, round((p[k] - mid[k]) / half * 32767))) for k in range(3)] for p, *_ in verts]
            pos = b''.join(struct.pack('<4h', *v, 0) for v in q)
            nor = b''.join(struct.pack('<4b', *(max(-127, min(127, round(c * 127))) for c in n), 0) for _, n, *_ in verts)
            uvs = b''.join(struct.pack('<2h', *(max(-32767, min(32767, round(c * UV_UNIT))) for c in v[2])) for v in verts)
            cols = b''.join(struct.pack('<4B', *(max(0, min(255, round((max(0, c) ** (1 / 2.2)) * 255))) for c in v[3]), round(v[4] * 255)) for v in verts)
            a0 = len(acc)
            acc.append(dict(bufferView=view(pos, 34962, 8), componentType=5122, normalized=True, count=len(verts), type='VEC3', min=[min(v[k] for v in q) for k in range(3)], max=[max(v[k] for v in q) for k in range(3)]))
            acc.append(dict(bufferView=view(nor, 34962, 4), componentType=5120, normalized=True, count=len(verts), type='VEC3'))
            acc.append(dict(bufferView=view(uvs, 34962, 4), componentType=5122, count=len(verts), type='VEC2'))
            acc.append(dict(bufferView=view(cols, 34962, 4), componentType=5121, normalized=True, count=len(verts), type='VEC4'))
            big = len(verts) > 65535
            acc.append(dict(bufferView=view(b''.join(struct.pack('<I' if big else '<H', i) for i in idx), 34963), componentType=5125 if big else 5123, count=len(idx), type='SCALAR'))
            plist.append(dict(attributes=dict(POSITION=a0, NORMAL=a0 + 1, TEXCOORD_0=a0 + 2, COLOR_0=a0 + 3), indices=a0 + 4, material=mid_of(mat)))
        meshes.append(dict(primitives=plist))
        pv = pivots[node]
        gnodes.append(dict(name=node, mesh=len(meshes) - 1, translation=[mid[k] for k in range(3)], scale=[half] * 3, extras=dict(pivot=pv)))
    while len(blob) % 4: blob.append(0)
    doc = dict(asset=dict(version='2.0', generator='BuiO life-art'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'],
               scene=0, scenes=[dict(nodes=list(range(len(gnodes))), extras=extras)], nodes=gnodes,
               meshes=meshes, materials=mats, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
