"""Ground of the Sky City: floating limestone, paths, bridges and falling water."""
from orders import *  # noqa: F403
from orders import BLOCK, BLOCK2, CLIFF, GOLD, GRASS, PI, TAU, W, WARM, WATER, WHITE, Matrix, Part, Vector, at, bmesh, fbm, math, mix, noise, rnd, smooth, up

# id: (x, z, radius, height, seed)
ISLES = {
    "arrival": (80, 133, 10.5, 7.0, 3), "main": (80, 75, 31, 9.0, 11), "tree": (27, 71, 17, 10.5, 23),
    "port": (134, 82, 16, 8.2, 31), "rings": (119, 33, 13, 14.0, 47), "garden": (42, 29, 14, 12.5, 59), "rest": (81, 18, 8.5, 14.2, 67),
}
FLAT = [(80, 88, 11), (80, 59, 18), (80, 133, 7), (27, 71, 7), (134, 82, 9), (119, 33, 9), (42, 29, 9), (81, 18, 6)]
PATHS = []


def rim(isle, a):
    x, z, r, _, seed = ISLES[isle]
    return r * (1 + .07 * math.sin(2 * a + seed) + .045 * math.sin(3 * a + seed * 1.7) + .03 * math.sin(7 * a + seed * .6) + .016 * math.sin(13 * a + seed))


def height(x, z):
    """Walking height of whichever island lies here, or None over open sky."""
    for name, (cx, cz, r, y, seed) in ISLES.items():
        d, a = math.hypot(x - cx, z - cz), math.atan2(z - cz, x - cx)
        edge = rim(name, a)
        if d <= edge:
            swell = .6 * fbm(x * .13 + seed, z * .13) * smooth(0, 5, edge - d)
            for fx, fz, fr in FLAT:
                swell *= smooth(fr - 1, fr + 4, math.hypot(x - fx, z - fz))
            return y + swell - .35 * (1 - smooth(0, 1.6, edge - d))
    return None


def near_path(x, z):
    best = 99
    for a, b, w in PATHS:
        dx, dz = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
        best = min(best, math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - w / 2)
    return best


def island(name):
    cx, cz, r, y, seed = ISLES[name]
    segs, rings = max(64, int(r * 5)), max(10, int(r / .9))
    top, under = Part(), Part()

    def spot(a, k):
        q = rim(name, a) * k / rings
        return cx + math.cos(a) * q, cz + math.sin(a) * q
    rows = []
    for k in range(rings + 1):
        row = []
        for i in range(segs):
            x, z = spot(TAU * i / segs, k * .9999)
            row.append((x, -z, height(x, z) or y - .35))
        rows.append(row)
    top.grid(rows, GRASS, True, wrap=True)
    bmesh.ops.remove_doubles(top.bm, verts=top.bm.verts, dist=.004)
    up(top.bm.faces)

    def grass(p, n, c, m):
        x, z = p.x, -p.y
        t = fbm(x * .12 + 4, z * .12, seed, 3)
        d = rim(name, math.atan2(z - cz, x - cx)) - math.hypot(x - cx, z - cz)
        c = mix((.92, .95, .90), (.76, .86, .58), .5 + t * 1.3)
        c = mix(c, (1, .93, .70), .55 * (1 - smooth(.2, 2.6, d)))
        return mix(c, (1, .90, .70), .45 * (1 - smooth(0, 1.1, near_path(x, z))))
    W.add("walk-" + name, top, (cx, y, cz), walk=True, colour=grass, ao=.7)

    # Beds of limestone stepping in towards the root: each bed is a shelf with a broken face.
    n, depth = max(56, int(r * 4.4)), r * 1.02 + 4
    beds = max(8, int(depth / 1.9))
    # Beds thicken, thin, tilt and break off: no two sides of an island read alike.
    lie = [rnd.uniform(.55, 1.6) for _ in range(beds)]
    lie = [sum(lie[:b]) / sum(lie) for b in range(beds + 1)]
    rows = [[(cx + math.cos(a) * rim(name, a) * q, -(cz + math.sin(a) * rim(name, a) * q), y + dz) for a in (TAU * i / n for i in range(n))] for q, dz in ((1.0, -.34), (1.012, -.50))]
    for b in range(beds):
        t0, t1 = lie[b], lie[b + 1]
        for u, out in ((.06, -.2), (.5, 1.0), (.90, .1)):
            t_ = t0 + (t1 - t0) * u
            row = []
            for i in range(n):
                a = TAU * i / n
                c, s = math.cos(a), math.sin(a)
                t = max(.004, min(.985, t_ + .10 * fbm(c * 1.6 + seed, s * 1.6, 3.0, 2) * smooth(0, .3, t_) * (1 - t_)))
                body = (1 - t ** 1.55) * (.98 - .10 * t)
                shelf = 1 + .052 * out * max(0, .35 + 1.7 * fbm(c * 4.2 + b * 2.7, s * 4.2, seed, 2))
                clefts = -.16 * max(0, 1 - abs(fbm(c * 3.4 + seed * 2, s * 3.4, t * .5, 2)) * 11) * smooth(.02, .2, t)
                buttress = .46 * fbm(c * 2.4 + seed, s * 2.4, t * .6, 2) + .26 * fbm(c * 6 + seed, s * 6, t * 1.6, 2) + .10 * fbm(c * 15, s * 15, t * 6 + seed, 2)
                q = rim(name, a) * max(.02, body * shelf * (1 + clefts + buttress * smooth(0, .16, t)))
                row.append((cx + c * q, -(cz + s * q), y - .5 - depth * t + .55 * fbm(c * 5, s * 5, b * 1.7 + seed) * smooth(0, .2, t)))
            rows.append(row)
    wrap = TAU * r * .72
    bound = lambda p, n_: (math.atan2(p.y + cz, p.x - cx) / TAU * wrap, p.z) if abs(n_.z) < .85 else (p.x, p.y)
    bound.turn = wrap
    under.mapping = bound
    under.grid(rows, CLIFF, True, wrap=True, fix=True)
    under.mapping = None
    for i in range(int(r * .5)):  # roots of rock
        a, q = rnd.random() * TAU, r * rnd.uniform(.2, .7)
        long_ = rnd.uniform(.22, .42) * depth
        under.m = at(cx + math.cos(a) * q, y - depth * (.30 + .5 * (1 - q / r)), cz + math.sin(a) * q, rnd.random() * 6)
        under.lathe([(.0, -long_), (rnd.uniform(.3, .6), -long_ * .6), (rnd.uniform(.9, 1.6), -long_ * .15), (rnd.uniform(1.2, 2), 1.2), (.4, 2.6)], 9, CLIFF,
                    lambda a_, z_, q_: q_ * (1 + .22 * math.sin(a_ * 2 + z_) + .13 * math.sin(a_ * 5 - z_ * 2)))
        under.m = Matrix.Identity(4)

    def stone(p, n, c, m):
        t = (y - p.z) / depth
        c = mix((1, .98, .94), (.66, .65, .70), smooth(.05, .9, t))
        mossy = smooth(.35, .9, n.z) * (1 - smooth(.1, .5, t)) + (1 - smooth(.2, 1.3, y - p.z + .7 * fbm(p.x * .6, p.y * .6)))
        return mix(c, (.50, .66, .33), min(1, mossy) * .75)
    W.add("rock-" + name, under, (cx, y, cz), angle=46, colour=stone, ao=.8)


def ribbon(part, pts, width, mat, edge, lift=.035):
    """Paving that follows the ground, with a marble kerb."""
    dense = []
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.dist(a, b) / .8))
        dense += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
    dense.append(pts[-1])
    rows = []
    for i, (x, z) in enumerate(dense):
        p, q = dense[max(0, i - 1)], dense[min(len(dense) - 1, i + 1)]
        l = math.hypot(q[0] - p[0], q[1] - p[1])
        sx, sz = -(q[1] - p[1]) / l, (q[0] - p[0]) / l
        rows.append([(x + sx * k * width / 2, -(z + sz * k * width / 2), (height(x + sx * k * width / 2, z + sz * k * width / 2) or height(x, z) or 0) + lift) for k in (-1, -.82, -.4, 0, .4, .82, 1)])
    for (lo, hi), m in (((0, 2), edge), ((1, 6), mat), ((5, 7), edge)):
        up(part.grid([r[lo:hi] for r in rows], m))


def bridge(name, a, b, width=3.4, rise=1.6):
    ya, yb = height(*a), height(*b)
    n = max(16, int(math.dist(a, b) / 1.0))
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    sx, sz = -dz / length, dx / length
    h = width / 2

    def spot(t, side, lift=0.0):
        y = ya + (yb - ya) * (smooth(0, 1, t) + t) / 2 + rise * math.sin(PI * t) ** 1.5 + .04
        return (a[0] + dx * t + sx * side, -(a[1] + dz * t + sz * side), y + lift)
    across = lambda q: (q.x - a[0]) * sx + (-q.y - a[1]) * sz
    along = lambda q: ((q.x - a[0]) * dx + (-q.y - a[1]) * dz) / length
    deck, p = Part(), Part()
    deck.mapping = lambda q, n_: (across(q), along(q))
    up(deck.grid([[spot(k / n, s) for s in (-h, -h * .5, 0, h * .5, h)] for k in range(n + 1)], BLOCK2, False))
    for t, way in ((0, -1), (1, 1)):  # a ramp out of the turf, so no lip stops a slow walker
        rows = []
        for out, drop in ((0, 0), (1.3, -.16)):
            rows.append([(x + dx / length * out * way, y - dz / length * out * way, z + drop) for x, y, z in (spot(t, s) for s in (-h, -h * .5, 0, h * .5, h))])
        up(deck.grid(rows, BLOCK2, False))
    W.add("walk-bridge-" + name, deck, (a[0], ya, a[1]), walk=True)

    flank = lambda q, n_: (along(q), q.z) if abs(n_.z) < .7 else (across(q), along(q))
    p.mapping = flank
    arches = max(2, round(length / 5.5))
    fine = arches * 12
    low = []
    for i in range(fine + 1):
        u, e = abs(((i / fine * arches) % 1) * 2 - 1), abs(2 * i / fine - 1)
        low.append(-.60 - (1 - math.sqrt(max(0, 1 - min(1, u * 1.12) ** 2))) * 2.0 - .5 * e)
    for s in (-1, 1):
        p.grid([[spot(i / n, s * (h + o), u) for o, u in ((-.02, -.01), (-.02, .16), (.30, .16), (.34, .06), (.30, -.06), (.22, -.10))] for i in range(n + 1)], WHITE, False, fix=True)
        for o in (.22, -.16):
            made = p.grid([[spot(i / fine, s * (h + o), u) for u in (-.08, -.35, low[i])] for i in range(fine + 1)], BLOCK, False)
            want = Vector((sx, -sz, 0)) * (s if o > 0 else -s)
            for f in made:
                if f.normal.dot(want) < 0:
                    f.normal_flip()
        p.grid([[spot(i / fine, s * (h + o), low[i] + u) for o, u in ((.27, .02), (.27, .26), (.18, .26), (.18, .02))] for i in range(fine + 1)], WHITE, False, wrap=True, fix=True)
        posts = max(4, int(length / .46))
        for i in range(posts + 1):
            t = .02 + .96 * i / posts
            x, y, z = spot(t, s * (h + .12), .15)
            if i % 9 == 0 or i == posts:
                p.mapping, p.m = None, Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.atan2(-dz, dx), 4, "Z")
                p.box((0, 0, .46), (.40, .34, .94), WHITE, .03)
                p.box((0, 0, .97), (.50, .44, .10), WARM, .02)
                p.ball((0, 0, 1.18), .17, GOLD if i % 18 == 0 else WHITE, 2)
                p.mapping, p.m = flank, Matrix.Identity(4)
            else:
                W.put("baluster", x, z, -y)
        p.grid([[spot(.02 + .96 * i / n, s * (h + .12) + o, u) for o, u in ((-.15, .80), (-.17, .88), (-.10, .94), (.10, .94), (.17, .88), (.15, .80))] for i in range(n + 1)], WHITE, False, wrap=True, fix=True)
    for f in p.grid([[spot(i / fine, side, low[i] + .02) for side in (-h - .05, 0, h + .05)] for i in range(fine + 1)], BLOCK2, False):
        if f.normal.z > 0:
            f.normal_flip()
    W.add("bridge-" + name, p, (a[0], ya, a[1]), angle=32)


def falls():
    """Spring water leaving the rock. Red runs from the lip (0) to the mist (1); the game animates the sheet."""
    for k, (x, z, yaw, width, drop, y) in enumerate(((50.6, 66.0, -PI / 2 - .2, 5.2, 34, 8.7), (109.4, 66.0, PI / 2 + .2, 5.2, 34, 8.7), (28.4, 25.0, -PI / 2 - .2, 4.4, 36, 12.2), (21.5, 87.2, -.32, 4.2, 34, 10.2))):
        p = Part()
        p.m = at(x, y, z, yaw)
        side = (-1, -.6, -.2, .2, .6, 1)
        rows = [[(s * width / 2 * .9, 2.6, .12) for s in side]]
        for i in range(25):
            t = i / 24
            out = 2.0 * (1 - math.exp(-t * 5)) + .3
            rows.append([((s * width / 2) * (1 + .6 * t), -out - .35 * (1 - s * s) * (1 - t), .10 - drop * t ** 1.4) for s in side])
        p.grid(rows, WATER)
        W.add(f"fall-{k}", p, (x, y, z), solid=False, ao=0, colour=lambda pt, n, c, m, y=y, drop=drop: (max(0, min(1, (y - pt.z) / drop)), 0, 0))
