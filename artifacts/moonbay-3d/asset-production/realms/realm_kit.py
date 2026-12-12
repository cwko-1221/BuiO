"""Modelling kit for the two places reached from Moonbay Coast: the Sky City and the Undersea World.

Every surface has a palette colour, a painted gradient and baked contact shade in its vertex colours;
those given a `mat` are also mapped in metres for one of the game's seamless textures.
Vertex alpha says how strongly a surface glows.

World positions are written the game's way, (x, y up, z towards the viewer). Parts are modelled
in Blender's frame (x right, -y front, z up) and moved into place with at().
"""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

PI, TAU = math.pi, math.tau


def lin(c):
    c = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(p + (q - p) * t for p, q in zip(a, b))


def smooth(lo, hi, n):
    t = max(0.0, min(1.0, (n - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)


def fbm(x, y, z=0.0, octaves=3):
    v, a, total = 0.0, 1.0, 0.0
    for _ in range(octaves):
        v += a * noise.noise(Vector((x, y, z)))
        total += a
        x, y, z, a = x * 2.03 + 7.1, y * 2.03 + 3.7, z * 2.03 + 1.9, a * .5
    return v / total


def at(x, y, z, yaw=0.0, scale=1.0):
    """Blender-frame matrix for a game position. yaw turns the front (game +z) towards +x."""
    return Matrix.Translation((x, -z, y)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Diagonal((scale, scale, scale, 1))


class Palette:
    """Surfaces: a base colour, how it glows, and optionally a second colour it grades to with height."""
    def __init__(self):
        self.items, self.names = [], {}

    def __call__(self, colour, glow=0.0, top=None, span=None, ao=1.0, vary=0.0, mat=""):
        key = (colour, glow, top, span, ao, vary, mat)
        if key not in self.names:
            self.names[key] = len(self.items)
            self.items.append(dict(c=lin(colour), glow=glow, top=lin(top) if top else None, span=span, ao=ao, vary=vary, mat=mat))
        return self.names[key]


class Part:
    """A bmesh that remembers a transform, so pieces can be modelled about their own origin."""
    def __init__(self):
        self.bm = bmesh.new()
        self.m = Matrix.Identity(4)
        self.hub = self.bm.faces.layers.int.new("hub")
        self.hubs = [None]
        # Textured surfaces are mapped in metres in the frame a piece was modelled in.
        self.frame = self.bm.faces.layers.int.new("frame")
        self.frames, self.mapping = [], None

    def mark(self, faces, mapping=None):
        """Remember the modelling frame, and a special mapping (local point, local normal) -> metres."""
        m = mapping or self.mapping
        if not self.frames or self.frames[-1][0] != self.m or self.frames[-1][1] is not m:
            self.frames.append((self.m.copy(), m))
        for f in faces:
            f[self.frame] = len(self.frames)
        return faces

    def v(self, *p):
        return self.bm.verts.new(self.m @ Vector(p))

    def faces(self, loops, mat, smooth_=True, fix=True):
        made = []
        for loop in loops:
            try:
                f = self.bm.faces.new(loop)
            except ValueError:
                continue
            f.material_index, f.smooth = mat, smooth_
            f.normal_update()
            made.append(f)
        if fix and made:
            bmesh.ops.recalc_face_normals(self.bm, faces=made)
        return self.mark(made)

    # ---- solids
    def lathe(self, profile, segs, mat, flute=None, smooth_=True, arc=TAU, fix=True):
        """profile [(r, z)] bottom to top; flute(angle, z, r) -> radius."""
        rings, closed = [], abs(arc - TAU) < 1e-6
        for r, z in profile:
            if r <= 1e-5:
                rings.append([self.v(0, 0, z)])
                continue
            ring = []
            for i in range(segs if closed else segs + 1):
                a = arc * i / segs
                q = flute(a, z, r) if flute else r
                ring.append(self.v(math.cos(a) * q, math.sin(a) * q, z))
            rings.append(ring)
        loops = []
        for a, b in zip(rings, rings[1:]):
            n = max(len(a), len(b))
            for i in range(n if closed else n - 1):
                j = (i + 1) % n
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    loops.append((a[0], b[j], b[i]))
                elif len(b) == 1:
                    loops.append((a[i], a[j], b[0]))
                else:
                    loops.append((a[i], a[j], b[j], b[i]))
        made = self.faces(loops, mat, smooth_, fix)
        if not self.mapping:
            round_ = max(1, round(TAU * max(q for q, _ in profile) / 3.0)) * 3.0
            turned = lambda p, n: (math.atan2(p.y, p.x) / TAU * round_, p.z) if abs(n.z) < .8 else (p.x, p.y)
            turned.turn = round_
            self.mark(made, turned)
        return made

    def box(self, centre, size, mat, bevel=0.0, rot=(0, 0, 0)):
        m = self.m @ Matrix.Translation(centre) @ Euler(rot).to_matrix().to_4x4()
        before = set(self.bm.faces)
        ret = bmesh.ops.create_cube(self.bm, size=1.0)
        for v in ret["verts"]:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if bevel:
            edges = list({e for v in ret["verts"] for e in v.link_edges})
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=1, profile=.5, affect="EDGES", clamp_overlap=True)
        made = [f for f in self.bm.faces if f not in before]
        for v in {v for f in made for v in f.verts}:
            v.co = m @ v.co
        for f in made:
            f.material_index, f.smooth = mat, False
            f.normal_update()
            if (f.calc_center_median() - m.translation).dot(f.normal) < 0:
                f.normal_flip()
        return self.mark(made)

    def tube(self, pts, radii, segs, mat, caps=True, flat=1.0, smooth_=True):
        pts = [Vector(p) for p in pts]
        if not hasattr(radii, "__len__"):
            radii = [radii] * len(pts)
        rings, side = [], None
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if side is None:
                side = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
            side = (side - d * side.dot(d)).normalized()
            up = d.cross(side)
            if radii[i] < 1e-4:
                rings.append([self.v(*p)])
            else:
                rings.append([self.v(*(p + side * math.cos(TAU * k / segs) * radii[i] + up * math.sin(TAU * k / segs) * radii[i] * flat)) for k in range(segs)])
        loops = []
        for a, b in zip(rings, rings[1:]):
            for k in range(segs):
                j = (k + 1) % segs
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(b) == 1:
                    loops.append((a[k], a[j], b[0]))
                elif len(a) == 1:
                    loops.append((a[0], b[j], b[k]))
                else:
                    loops.append((a[k], a[j], b[j], b[k]))
        if caps:
            for ring in (rings[0], rings[-1]):
                if len(ring) > 2:
                    loops.append(tuple(ring))
        return self.faces(loops, mat, smooth_)

    def cyl(self, a, b, r0, r1, segs, mat, caps=True):
        made = self.tube([a, b], [r0, r1], segs, mat, caps)
        return made

    def ball(self, centre, r, mat, sub=2, scale=(1, 1, 1), rough=0.0, freq=1.0, seed=0.0, rot=(0, 0, 0), puff=False):
        """puff: shade as a perfect ball, however few facets it has."""
        ret = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=1)
        e = Euler(rot).to_matrix()
        for v in ret["verts"]:
            d = v.co.copy()
            k = 1 + rough * fbm(d.x * freq + seed, d.y * freq - seed, d.z * freq + seed * .7, 2) * 2
            v.co = self.m @ (Vector(centre) + e @ Vector((d.x * scale[0], d.y * scale[1], d.z * scale[2])) * r * k)
        made = list({f for v in ret["verts"] for f in v.link_faces})
        for f in made:
            f.material_index, f.smooth = mat, True
        bmesh.ops.recalc_face_normals(self.bm, faces=made)
        if puff:
            self.hubs.append((self.m @ Vector(centre), scale))
            for f in made:
                f[self.hub] = len(self.hubs) - 1
        return self.mark(made)

    def prism(self, outline, y0, y1, mat, caps=True):
        a = [self.v(x, y0, z) for x, z in outline]
        b = [self.v(x, y1, z) for x, z in outline]
        n = len(a)
        loops = [(a[(i + 1) % n], a[i], b[i], b[(i + 1) % n]) for i in range(n)]
        if caps:
            loops += [tuple(a), tuple(b[::-1])]
        made = self.faces(loops, mat, False)
        big = [f for f in made if len(f.verts) > 4]
        if big:
            for f in bmesh.ops.triangulate(self.bm, faces=big)["faces"]:
                f.material_index = mat
        return made

    def grid(self, rows, mat, smooth_=True, wrap=False, fix=False):
        """Quads through a table of points; a None leaves a hole."""
        vs = [[None if p is None else self.v(*p) for p in row] for row in rows]
        loops = []
        for a, b in zip(vs, vs[1:]):
            n = len(a)
            for i in range(n if wrap else n - 1):
                j = (i + 1) % n
                q = (a[i], a[j], b[j], b[i])
                if None not in q:
                    loops.append(q)
        return self.faces(loops, mat, smooth_, fix)

    def star(self, at_, r0, r1, depth, mat, points=5, rot=0.0):
        out = []
        for i in range(points * 2):
            a, r = PI / 2 + rot + i * PI / points, r0 if i % 2 == 0 else r1
            out.append((at_[0] + math.cos(a) * r, at_[2] + math.sin(a) * r))
        return self.prism(out, at_[1] - depth / 2, at_[1] + depth / 2, mat)

    def arch(self, half, spring, rise, depth, thick, segs, mat, y=0.0):
        rows = []
        for i in range(segs + 1):
            a = PI * i / segs
            c, s = -math.cos(a), math.sin(a)
            ring = [(c * (half + k * thick), y + d * depth / 2, spring + s * (rise + k * thick)) for k, d in ((0, -1), (1, -1), (1, 1), (0, 1))]
            rows.append(ring)
        return self.grid(rows, mat, False, wrap=True, fix=True)

    def arch_fill(self, half, z0, spring, rise, y, depth, mat, segs=10):
        out = [(-half, z0), (half, z0)]
        out += [(math.cos(PI * i / segs) * half, spring + math.sin(PI * i / segs) * rise) for i in range(segs + 1)]
        return self.prism(out, y - depth / 2, y + depth / 2, mat)


class World:
    def __init__(self, name, palette, shade_tint, ao=.6, reach=2.6, floor=None):
        self.name, self.pal, self.tint = name, palette, lin(shade_tint)
        self.ao, self.reach, self.floor = ao, reach, floor
        self.meshes, self.protos, self.instances, self.boxes = [], {}, {}, []
        self.extras = {}

    def add(self, name, part, pivot=(0, 0, 0), walk=False, angle=42, solid=True, ao=None, colour=None, normal=None):
        """pivot is a game position; the mesh is exported relative to it. normal(p) overrides shading."""
        self.meshes.append(dict(name=name, part=part, pivot=pivot, walk=walk, angle=angle, solid=solid, ao=ao, colour=colour, normal=normal))

    def proto(self, name, part, angle=42, ao=None, colour=None):
        self.protos[name] = dict(name=name, part=part, pivot=(0, 0, 0), walk=False, angle=angle, solid=False, ao=ao, colour=colour)
        self.instances[name] = []

    def put(self, name, x, y, z, yaw=0.0, scale=1.0, tint=(1, 1, 1), stretch=1.0):
        self.instances[name].append([x, y, z, yaw, scale, scale * stretch, *tint])

    def wall(self, x, y, z, w, h, d, yaw=0.0, round_=False, see=False):
        """Something to walk around: centre x/z, foot y."""
        self.boxes.append(dict(x=round(x, 3), y=round(y + h / 2, 3), z=round(z, 3), w=w, h=h, d=d, yaw=round(yaw, 4),
                               **({"shape": "round"} if round_ else {}), **({"noCamera": True} if see else {})))

    def bake(self, item, tree):
        bm = item["part"].bm
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        me = bpy.data.meshes.new(item["name"])
        bm.to_mesh(me)
        me.set_sharp_from_angle(angle=math.radians(item["angle"]))
        me.calc_loop_triangles()
        normals = np.empty(len(me.loops) * 3, np.float32)
        me.corner_normals.foreach_get("vector", normals)
        normals = normals.reshape(-1, 3)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        loop_v = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get("vertex_index", loop_v)
        mats = np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get("material_index", mats)
        hubs = np.zeros(len(me.polygons), np.int32)
        if "hub" in me.attributes:
            me.attributes["hub"].data.foreach_get("value", hubs)
        for poly in me.polygons:
            if hubs[poly.index]:
                c, s = item["part"].hubs[hubs[poly.index]]
                for li in poly.loop_indices:
                    d = Vector(co[loop_v[li]]) - c
                    normals[li] = Vector((d.x / s[0], d.y / s[1], d.z / s[2])).normalized()
        if item.get("normal"):
            known = [item["normal"](Vector(c)) for c in co]
            for li, v in enumerate(loop_v):
                normals[li] = known[v]
        own = tree or BVHTree.FromPolygons([tuple(c) for c in co], [tuple(p.vertices) for p in me.polygons])
        dirs = np.random.default_rng(5).normal(size=(22, 3))
        dirs = [Vector(d) for d in dirs / np.linalg.norm(dirs, axis=1)[:, None]]
        reach, strength = self.reach, self.ao if item["ao"] is None else item["ao"]
        cache, colours = {}, np.empty((len(me.loops), 4), np.float32)

        def occluded(p, n):
            key = (*(round(c, 2) for c in p), *(round(c, 1) for c in n))
            if key not in cache:
                origin, dark, total = p + n * .05, 0.0, 0.0
                for d in dirs:
                    w = d.dot(n)
                    if w <= .06:
                        continue
                    total += w
                    hit = own.ray_cast(origin, d, reach)
                    if hit[0] is not None:
                        dark += w * max(0.0, 1 - hit[3] / reach) ** .6
                cache[key] = dark / max(total, 1e-4)
            return cache[key]

        for poly in me.polygons:
            s = self.pal.items[mats[poly.index]]
            for li in poly.loop_indices:
                p, n = Vector(co[loop_v[li]]), Vector(normals[li])
                c = s["c"]
                if s["top"]:
                    c = mix(c, s["top"], smooth(s["span"][0], s["span"][1], p.z))
                if s["vary"]:
                    c = tuple(x * (1 + s["vary"] * fbm(p.x * .45, p.y * .45, p.z * .45, 2) * 2) for x in c)
                if item["colour"]:
                    c = item["colour"](p, n, c, mats[poly.index])
                if strength and s["glow"] < .9 and s["ao"]:
                    k = strength * s["ao"] * min(1.0, occluded(p, n) * 1.25)
                    c = tuple(x * (1 - k) + x * t * k for x, t in zip(c, self.tint))
                colours[li] = (*c, s["glow"])
        uv = None
        if any(i["mat"] for i in self.pal.items) and item["part"].frames:
            uv = np.zeros((len(me.loops), 2), np.float32)
            frame = np.zeros(len(me.polygons), np.int32)
            me.attributes["frame"].data.foreach_get("value", frame)
            frames = [(m.inverted(), m.to_3x3().inverted().transposed().inverted(), g) for m, g in item["part"].frames]
            for poly in me.polygons:
                k = frame[poly.index]
                if not k:
                    continue
                inv, nm, g = frames[k - 1]
                n = (nm @ poly.normal).normalized()
                pts = [inv @ Vector(co[loop_v[li]]) for li in poly.loop_indices]
                if g:
                    got = [g(p, n) for p in pts]
                    turn, top = getattr(g, "turn", 0), max(a[0] for a in got)
                    if turn and abs(n.z) < .8 and top - min(a[0] for a in got) > turn / 2:  # across the seam of a turned surface
                        got = [(a[0] + turn if top - a[0] > turn / 2 else a[0], a[1]) for a in got]
                else:
                    ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
                    got = [(p.x, p.y) if az >= ax and az >= ay else (p.y, p.z) if ax >= ay else (p.x, p.z) for p in pts]
                # 72 m holds a whole number of every texture, so shifting by it leaves no seam.
                u0, v0 = (math.floor(min(a[k] for a in got) / 72) * 72 for k in (0, 1))
                for li, a in zip(poly.loop_indices, got):
                    uv[li] = (a[0] - u0, a[1] - v0)
        tri = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get("loops", tri)
        pos = co[loop_v]
        px, py, pz = item["pivot"]
        pos = np.stack([pos[:, 0] - px, pos[:, 2] - py, -pos[:, 1] - pz], 1)
        nrm = np.stack([normals[:, 0], normals[:, 2], -normals[:, 1]], 1)
        loop_m = np.repeat(mats, [len(p.loop_indices) for p in me.polygons])
        self.last = (uv, loop_m)
        bpy.data.meshes.remove(me)
        return pos.astype(np.float32), nrm.astype(np.float32), np.clip(colours, 0, 1), tri

    def export(self, out):
        out = Path(out)
        out.mkdir(parents=True, exist_ok=True)
        verts, polys = [], []
        for item in self.meshes:
            if not item["solid"]:
                continue
            bm = item["part"].bm
            bm.verts.ensure_lookup_table()
            bm.verts.index_update()
            base = len(verts)
            verts += [v.co.copy() for v in bm.verts]
            polys += [tuple(base + v.index for v in f.verts) for f in bm.faces]
        tree = BVHTree.FromPolygons(verts, polys)
        blob, doc, total = bytearray(), dict(meshes=[], protos=[], boxes=self.boxes, extras=self.extras), 0

        def store(item, use):
            nonlocal total
            pos, nrm, col, tri = self.bake(item, use)
            uv, loop_m = self.last
            if uv is not None:
                return split(item, pos, nrm, col, tri, uv, loop_m)
            entry = dict(name=item["name"], pivot=item["pivot"], walk=item["walk"], verts=len(pos), tris=len(tri) // 3, at=len(blob))
            for a in (pos, nrm, col.astype(np.float32), tri.astype(np.uint32)):
                blob.extend(a.tobytes())
            print(f"  {item['name']:<22} {len(tri) // 3:>6} tris")
            return entry

        def split(item, pos, nrm, col, tri, uv, loop_m):
            """One mesh per textured surface, so each is a single draw with its own material."""
            kinds = [i["mat"] for i in self.pal.items]
            tris = tri.reshape(-1, 3)
            entries = []
            for kind in sorted(set(kinds)):
                keep = np.isin(loop_m[tris[:, 0]], [i for i, k in enumerate(kinds) if k == kind])
                if not keep.any():
                    continue
                used, index = np.unique(tris[keep], return_inverse=True)
                entry = dict(name=item["name"] + ("@" + kind if kind else ""), pivot=item["pivot"], walk=item["walk"], verts=len(used), tris=int(keep.sum()), at=len(blob), uv=True)
                for a in (pos[used], nrm[used], col[used].astype(np.float32), index.astype(np.uint32), uv[used].astype(np.float32)):
                    blob.extend(a.tobytes())
                print(f"  {entry['name']:<26} {entry['tris']:>6} tris")
                entries.append(entry)
            return entries

        listed = lambda e: e if isinstance(e, list) else [e]
        for item in self.meshes:
            for entry in listed(store(item, tree if item["solid"] else None)):
                total += entry["tris"]
                doc["meshes"].append(entry)
        for name, item in self.protos.items():
            for entry in listed(store(item, None)):
                entry["instances"] = [[round(float(v), 4) for v in row] for row in self.instances[name]]
                total += entry["tris"] * len(entry["instances"])
                print(f"     x {len(entry['instances'])}")
                doc["protos"].append(entry)
        (out / f"{self.name}.bin").write_bytes(blob)
        (out / f"{self.name}.json").write_text(json.dumps(doc), "utf8")
        print(f"{self.name}: {total} triangles in all, {len(self.boxes)} obstacles")


def far_copy(world, name, ratios, out):
    """The same place seen from a long way off: chosen parts thinned out and joined, one mesh per surface."""
    joined = {}
    for item in world.meshes:
        ratio = next((r for key, r in ratios.items() if item["name"].startswith(key)), None)
        if ratio is None or "hidden" in item["name"]:
            continue
        me = bpy.data.meshes.new("far")
        item["part"].bm.to_mesh(me)
        for _ in world.pal.items:
            me.materials.append(None)
        obj = bpy.data.objects.new("far", me)
        bpy.context.scene.collection.objects.link(obj)
        obj.modifiers.new("thin", "DECIMATE").ratio = ratio
        bpy.context.view_layer.update()
        thin = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        part = Part()
        part.bm.from_mesh(thin)
        part.frame = part.bm.faces.layers.int.get("frame")
        part.hubs, part.frames = item["part"].hubs, item["part"].frames
        pos, nrm, col, tri = world.bake(dict(item, part=part, pivot=(0, 0, 0), normal=None), None)
        uv, loop_m = world.last
        uv = np.zeros((len(pos), 2), np.float32) if uv is None else uv
        kinds = np.array([k["mat"] for k in world.pal.items])[loop_m]
        tris = tri.reshape(-1, 3)
        for kind in set(kinds):
            used, index = np.unique(tris[kinds[tris[:, 0]] == kind], return_inverse=True)
            got = joined.setdefault(str(kind), [[], [], [], [], [], 0])
            for k, v in enumerate((pos[used], nrm[used], col[used], index.ravel() + got[5], uv[used])):
                got[k].append(v)
            got[5] += len(used)
        bpy.data.objects.remove(obj)
    blob, meshes = bytearray(), []
    for kind, (pos, nrm, col, tri, uv, count) in sorted(joined.items()):
        tri = np.concatenate(tri).astype(np.uint32)
        meshes.append(dict(name=f"{name}@{kind}", pivot=(0, 0, 0), walk=False, verts=count, tris=len(tri) // 3, at=len(blob), uv=True))
        for a in (np.concatenate(pos).astype(np.float32), np.concatenate(nrm).astype(np.float32), np.concatenate(col).astype(np.float32), tri, np.concatenate(uv).astype(np.float32)):
            blob.extend(a.tobytes())
    (Path(out) / f"{name}.bin").write_bytes(blob)
    (Path(out) / f"{name}.json").write_text(json.dumps(dict(meshes=meshes, protos=[], boxes=[], extras={})), "utf8")
    print(f"{name}: {sum(m['tris'] for m in meshes)} triangles in all")


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def out_dir():
    return Path(sys.argv[sys.argv.index("--") + 1]).resolve()
