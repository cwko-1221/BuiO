"""blender -b --factory-startup -P undersea.py -- <out dir>

The Undersea World: one sandy basin lit by glowing coral, around a palace grown from shells.
"""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from realm_kit import *  # noqa: E402,F403
from realm_kit import PI, TAU, at, fbm, lin, mix, smooth  # noqa: E402

reset()
rnd = random.Random(20261213)
P = Palette()
W = World("undersea", P, "123a7a", ao=.68, reach=3.4)

PEARL, PEARL2 = P("fbf1ea", mat="marble"), P("f0d3d0", mat="marble")
LILAC, AQUA, ROSE = P("ad93c9", mat="shell"), P("7dbdb8", mat="shell"), P("e0929a", mat="shell")
GOLD, GLOW, CYAN = P("fff0d8", mat="gold"), P("ffe2a0", .95), P("74fff0", .9)
PINKGLOW, VIOLET = P("ff8ae0", .85), P("b68cff", .85)
SAND, ROCK = P("e9d7ad", mat="sand"), P("c4ccca", mat="reefrock")
WOOD, WOOD2, WOOD3 = P("c79c78", ao=.7, mat="shipwood"), P("8f6f5a", ao=.6, mat="shipwood"), P("dcb994", ao=.7, mat="shipwood")
KELP, STONE, BRONZE = P("33794a", top="b9bf52", span=(0, 9), mat="weed"), P("dfe4da", mat="ashlar"), P("ffffff", mat="bronze")
CORAL, TIP = P("ffffff", mat="coral"), P("ffffff", .14, mat="coral")


def turned(r, pitch=3.0):
    """Texture wound round an upright axis: whole repeats to the turn, metres up the side."""
    whole = max(1, round(TAU * r / pitch)) * pitch
    f = lambda p, n: (math.atan2(p.y, p.x) / TAU * whole, p.z)
    f.turn = whole
    return f


along_z = lambda p, n: (p.z, math.atan2(p.x, p.y) * .45)
CX, CZ, R = 80, 80, 62
EDGE = 4.5

FLATS = [(80, 94, 12, 3.4), (80, 55, 16.5, 6.4), (80, 133, 8.5, 4.4), (127, 92, 12, 2.4), (34, 94, 9, 3.2), (122, 48, 9, 5.0), (38, 46, 9, 1.8)]
ROUTES = [((80, 133), (78, 121)), ((78, 121), (80, 105)), ((80, 105), (80, 94)), ((80, 94), (80, 78)), ((80, 78), (80, 70)), ((80, 94), (58, 98)), ((58, 98), (36, 94)), ((80, 94), (102, 98)), ((102, 98), (118, 97)),
          ((118, 97), (114.5, 87)), ((114.5, 87), (126, 76)), ((126, 76), (123, 56)), ((123, 56), (104, 55)), ((104, 55), (92, 64)), ((36, 94), (30, 72)), ((30, 72), (37, 53)), ((37, 53), (45, 55)), ((45, 55), (54, 52)), ((54, 52), (66, 63.5)), ((66, 63.5), (79, 71)), ((92, 64), (95, 65)), ((95, 65), (81, 71))]


def route_distance(x, z):
    best = 99
    for a, b in ROUTES:
        dx, dz = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
        # A wandering edge, so the path looks swept by the current.
        best = min(best, math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) + .5 * fbm(x * .5, z * .5))
    return best


def height(x, z):
    d = math.hypot(x - CX, z - CZ)
    y = 3.9 + 1.5 * fbm(x * .035, z * .035, 4) * 2 + .35 * math.sin(x * .33 + 2.2 * fbm(x * .06, z * .06)) * math.sin(z * .12 + 1)
    for fx, fz, r, h in FLATS:
        w = 1 - smooth(r * .72, r * 1.45, math.hypot(x - fx, z - fz))
        y += (h - y) * w
    y = y * 1.0
    near = route_distance(x, z)
    y -= .16 * (1 - smooth(.8, 2.4, near))
    # Level with the open sea floor at its edge, which the game carries on from there.
    return y + (EDGE - y) * smooth(R - 14, R - .5, d)


def seabed():
    step = 1.6
    n = int(172 / step) + 1
    floor = Part()
    for part, inside in ((floor, True),):
        rows = []
        for j in range(n):
            row = []
            for i in range(n):
                x, z = -6 + i * step, -6 + j * step
                d = math.hypot(x - CX, z - CZ)
                keep = d < R + 1.4 if inside else R - .9 < d < 88
                row.append((x, -z, height(x, z)) if keep else None)
            rows.append(row)
        for f in part.grid(rows, SAND if inside else ROCK):
            if f.normal.z < 0:
                f.normal_flip()

    def tone(p, n, c, m):
        x, z = p.x, -p.y
        near, d = route_distance(x, z), math.hypot(x - CX, z - CZ)
        t = fbm(x * .11, z * .11, 3)
        sand = mix(lin("c9cfc4"), lin("efe3c4"), .5 + t * 1.4)
        sand = mix(sand, lin("a3bfc2"), smooth(.0, .5, fbm(x * .06 + 9, z * .06, 1) + .1) * .55)
        sand = mix(sand, lin("fff3d6"), (1 - smooth(.9, 2.2, near)) * .9)
        deep = 1 - smooth(8, 17, math.hypot(x - 38, z - 46))
        sand = mix(sand, lin("8d84c4"), deep * .75)
        rock = mix(lin("a9b8bc"), lin("7f8ea6"), .5 + .5 * math.sin(p.z * 1.1 + t * 5))
        rock = mix(rock, lin("a592b4"), smooth(.05, .5, fbm(x * .09, p.z * .2, z * .09)) * .6)
        return mix(sand, rock, smooth(.60, .9, 1 - n.z + .5))

    def slope(p):
        # The game carries this floor on outwards: shade it from the surface itself, so no seam shows.
        x, z, e = p.x, -p.y, .8
        return Vector((height(x - e, z) - height(x + e, z), height(x, z + e) - height(x, z - e), 2 * e)).normalized()
    W.add("walk-seabed", floor, (80, 4, 80), walk=True, colour=tone, normal=slope, ao=.8)


# ---------------------------------------------------------------- shells
def spire(p, h, r, turns, main, band, segs=24, rows=48, tip=.06):
    """A turret shell: whorls winding up to a point."""
    table = []
    for k in range(rows + 1):
        t = k / rows
        row = []
        for i in range(segs):
            a = TAU * i / segs
            whorl = (t * turns - i / segs) % 1
            swell = math.sin(PI * min(1, whorl * 1.06)) ** .55
            q = (r * (1 - t) ** .86 + tip) * (.82 + .26 * swell)
            row.append((math.cos(a) * q, math.sin(a) * q, h * t))
        table.append(row)
    p.mapping = turned(r * .8)
    p.grid(table, main, True, wrap=True, fix=True)
    p.mapping = None
    p.ball((0, 0, h + .12), tip * 2.6, GLOW, 2)


def scallop(p, r, spread, ribs, main, band, cup=.22, thick=.22):
    """Upright fan shell, opening towards the front, hinge at the origin."""
    n, rings = ribs * 6, 14
    p.mapping = lambda q, n_: (math.atan2(q.x, q.z) * r * .7, math.hypot(q.x, q.z))
    for side in (0, 1):
        rows = []
        for k in range(rings + 1):
            s = .06 + .94 * k / rings
            row = []
            for i in range(n + 1):
                f = i / n
                a = PI / 2 + (f - .5) * 2 * spread
                wave = abs(math.cos(PI * ribs * f))
                rr = r * s * (1 + .055 * s * wave) * (.93 + .07 * math.cos((f - .5) * 2.2))
                y = r * cup * (s ** 2.2) * -1 + r * .035 * wave * s + (thick if side else 0)
                row.append((math.cos(a) * rr, y, math.sin(a) * rr))
            rows.append(row)
        made = p.grid([q[::-1] for q in rows] if side == 0 else rows, main, True)
        for idx, f in enumerate(made):
            k = idx // n
            f.material_index = band if k in (3, 7, 10, 13) else main
        if side == 0:
            front = rows
        else:
            p.grid([front[-1], rows[-1]], GOLD, True, fix=True)
            p.grid([[q[0] for q in front], [q[0] for q in rows]], GOLD, True, fix=True)
            p.grid([[q[-1] for q in front], [q[-1] for q in rows]], GOLD, True, fix=True)
    p.mapping = None


def porthole(p, x, y, z, r, yaw, rim=GOLD, glass=GLOW):
    keep = p.m
    p.m = keep @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(PI / 2, 4, "X")
    p.lathe([(r, -.1), (r * 1.3, -.06), (r * 1.34, .1), (r * 1.1, .2), (r, .12)], 18, rim)
    p.lathe([(0, .14), (r * .7, .11), (r, .02)], 18, glass)
    p.m = keep


def palace():
    x0, z0, y = 80, 55, 6.4
    p = Part()
    p.m = at(x0, y, z0)
    for r, z1, m in ((13.4, .35, STONE), (12.2, .75, PEARL2), (11.0, 1.15, PEARL)):
        p.lathe([(r, -1.2), (r, z1 - .1), (r - .12, z1), (0, z1)], 64, m, lambda a, z, q: q * (1 + .018 * abs(math.cos(a * 10))), smooth_=False)
    # Scallop rising behind everything.
    p.m = at(x0, y + 1.0, z0 - 4.6)
    scallop(p, 16.5, 1.32, 13, PEARL2, ROSE, .18, .35)
    p.m = at(x0, y, z0)
    # Domed hall with fluted walls.
    p.lathe([(6.6, 1.1), (6.5, 1.6), (6.15, 1.8), (6.0, 5.6), (6.5, 5.9), (6.5, 6.3), (6.1, 6.45)], 60, PEARL, lambda a, z, r: r * (1 + (.022 * math.cos(a * 20) if 1.7 < z < 5.7 else 0)))
    p.lathe([(6.52, 5.95), (6.6, 6.0), (6.6, 6.2), (6.52, 6.25)], 60, GOLD)
    prof = [(6.15 * math.cos(PI / 2 * i / 12) ** .85, 6.4 + 4.9 * math.sin(PI / 2 * i / 12)) for i in range(12)] + [(0, 11.3)]
    made = p.lathe(prof, 72, AQUA, lambda a, z, r: r * (1 + .05 * abs(math.cos(a * 9))))
    for idx, f in enumerate(made):
        if idx // 72 in (3, 6, 9):
            f.material_index = LILAC
    p.lathe([(1.0, 11.1), (1.35, 11.4), (.8, 11.7), (.55, 12.3), (1.15, 12.7), (1.25, 12.95), (.9, 12.9)], 20, GOLD)
    p.ball((0, 0, 13.6), 1.0, P("fff4fb", .42), 3)
    for i in range(10):
        a = -PI / 2 + TAU * (i + .5) / 10
        porthole(p, math.cos(a) * 6.02, math.sin(a) * 6.02, 3.9, .62, a + PI / 2)
        porthole(p, math.cos(a + .31) * 5.15, math.sin(a + .31) * 5.15, 8.4, .34, a + .31 + PI / 2, PEARL, CYAN)
    # Gate: a shell-hooded arch.
    p.box((0, -6.2, 2.9), (4.4, 1.5, 3.6), PEARL, .06)
    p.arch(1.35, 3.1, 1.35, .6, .3, 16, GOLD, -7.0)
    p.arch_fill(1.35, 1.15, 3.1, 1.35, -7.0, .18, P("9fd0c8", mat="bronze"), 14)
    for s in (-1, 1):
        p.box((s * 1.5, -7.0, 2.1), (.32, .6, 2.0), GOLD)
        p.box((s * .66, -7.08, 2.3), (1.05, .10, 2.2), P("c8e4dc", mat="bronze"), .03)
        p.ball((s * .2, -7.18, 2.2), .12, GOLD, 1)
        for k in range(5):
            p.ball((s * (2.15 + .04 * k), -7.0, 1.5 + k * .62), .24, PEARL, 2)
    p.m = at(x0, y + 4.6, z0 + 7.1)
    scallop(p, 2.7, 1.25, 7, ROSE, PEARL, -.06, .14)
    p.ball((0, -.35, .35), .42, P("fff4fb", .42), 2)

    # Spiral towers.
    for x, z, h, r, c, b in ((-9.3, 4.0, 13.5, 2.35, LILAC, PEARL), (9.3, 4.0, 13.5, 2.35, LILAC, PEARL), (-6.4, -5.6, 19.5, 2.5, AQUA, PEARL), (6.4, -5.6, 17.0, 2.4, AQUA, PEARL), (-12.6, -3.2, 9.5, 1.8, ROSE, PEARL), (12.6, -3.2, 9.5, 1.8, ROSE, PEARL)):
        p.m = at(x0 + x, y, z0 + z)
        p.lathe([(r * 1.2, -1), (r * 1.2, 1.5), (r * 1.05, 1.8), (r * .98, 4.4), (r * 1.22, 4.7), (r * 1.22, 5.0), (r, 5.05)], 28, PEARL, lambda a, zz, q: q * (1 + (.03 * math.cos(a * 10) if 1.8 < zz < 4.5 else 0)))
        p.lathe([(r * 1.23, 4.74), (r * 1.28, 4.78), (r * 1.28, 4.92), (r * 1.23, 4.96)], 28, GOLD)
        for a in (-PI / 2, -PI / 2 + 1.5, -PI / 2 - 1.5):
            porthole(p, math.cos(a) * r, math.sin(a) * r, 3.2, .42, a + PI / 2)
        keep = p.m
        p.m = p.m @ Matrix.Translation((0, 0, 4.95))
        spire(p, h - 5, r * 1.12, 5.5, c, b)
        p.m = keep
        W.wall(x0 + x, y - 1, z0 + z, r * 2.5, 12, r * 2.5, round_=True)
    W.add("palace", p, (x0, y, z0), angle=46)
    W.wall(x0, y - 1, z0, 13.2, 11, 13.2, round_=True)
    W.wall(x0, y - 1, z0 + 6.3, 5.0, 6, 2.4)
    # The steps carry the paws too.
    s = Part()
    s.m = at(x0, 0, z0)
    n = 64
    rows = [[(math.cos(TAU * i / n) * q * (1 + .018 * abs(math.cos(TAU * i / n * 10))), math.sin(TAU * i / n) * q * (1 + .018 * abs(math.cos(TAU * i / n * 10))), h) for i in range(n)]
            for q, h in ((.02, y + 1.16), (10.9, y + 1.16), (11.6, y + .76), (12.1, y + .76), (12.8, y + .36), (13.3, y + .36), (14.3, y - .25))]
    for f in s.grid(rows, PEARL, wrap=True):
        if f.normal.z < 0:
            f.normal_flip()
    W.add("walk-hidden-steps", s, (x0, y, z0), walk=True, solid=False)


def clam():
    """The plaza's giant clam. Its lid is a separate model, so it can breathe."""
    cx, cz, y = 80, 94, 3.4
    p = Part()
    p.m = at(cx, y, cz)
    disc = [(1.0, P("f0c468", mat="mosaic")), (5.2, P("cfe6df", mat="mosaic")), (5.6, P("f0c468", mat="mosaic")), (8.4, P("fbf0e2", mat="mosaic")), (8.9, P("3f8f9c", mat="mosaic"))]
    inner = .02
    for r, m in disc:
        k = 48
        fs = p.grid([[(math.cos(TAU * i / k) * q, math.sin(TAU * i / k) * q, .05) for i in range(k)] for q in (inner, r)], m, False, wrap=True)
        for idx, f in enumerate(fs):
            if f.normal.z < 0:
                f.normal_flip()
            if m == disc[3][1] and (idx // 3) % 2:
                f.material_index = P("e2a0a4", mat="mosaic")
            if m == disc[1][1] and (idx // 6) % 2:
                f.material_index = P("7fbcc0", mat="mosaic")
        inner = r
    for i in range(16):
        a = TAU * i / 16
        p.ball((math.cos(a) * 7.0, math.sin(a) * 7.0, .06), .16, CYAN if i % 2 else PINKGLOW, 1, (1, 1, .4))

    def half(part, sign):
        n, rings = 72, 12
        part.mapping = lambda q, n_: (math.atan2(q.x, -q.y) * 2.6, math.hypot(q.x, q.y))
        for side in (0, 1):
            rows = []
            for k in range(rings + 1):
                s = .02 + .98 * k / rings
                row = []
                for i in range(n + 1):
                    f = i / n
                    a = PI + PI * f  # fan out towards the front
                    wave = math.cos(TAU * 5 * f)
                    rr = 3.5 * s * (1 + .07 * wave * s) * (1 - .12 * abs(math.cos(a)) ** 3)
                    bowl = 1.25 * (1 - s ** 2.1)
                    z = sign * (-bowl + .28 * wave * s ** 4) + (sign * .16 if side else 0)
                    row.append((math.cos(a) * rr * 1.08, math.sin(a) * rr, z))
                rows.append(row)
            m = (P("a9b4cf", mat="shell"), P("f6cdd6", .05, mat="shell"))[side]
            part.grid(rows, m, True)
            part.grid([q[::-1] for q in rows], m, True)
            if side:
                part.grid([last, rows[-1]], P("bfeee6", .22), True, fix=True)
            last = rows[-1]
        part.mapping = None
    p.m = at(cx, y + 1.55, cz - 1.5)
    half(p, 1)
    p.ball((0, -1.75, -.25), .98, P("fff6fc", .50), 3)
    for i in range(9):  # plush mantle
        a = PI + PI * (i + .5) / 9
        p.ball((math.cos(a) * 2.35, math.sin(a) * 2.2, -.42), .55, P("b9587f", .10), 2, (1, 1, .62))
    p.m = at(cx, y, cz)
    p.lathe([(2.7, 0), (2.4, .35), (1.5, .6), (1.2, .7)], 24, ROCK, lambda a, z, r: r * (1 + .08 * math.sin(a * 5)))
    W.add("clam", p, (cx, y, cz), angle=70)
    W.wall(cx, y - .5, cz - .4, 5.4, 4, 5.4, round_=True, see=True)
    q = Part()
    q.m = at(cx, y + 1.6, cz - 1.5)
    half(q, -1)
    W.add("clam-lid", q, (cx, y + 1.6, cz - 1.5), solid=False, angle=70)


def wreck():
    """An old galleon resting on her side."""
    cx, cz, y = 128, 89.5, 2.4
    p = Part()
    keep = p.m = at(cx, y + .75, cz, .95) @ Matrix.Rotation(.40, 4, "Y") @ Matrix.Rotation(-.06, 4, "X")
    # Local frame: bow towards -y, so the hull runs along y.
    L = 9.5
    ribs = 15

    def section(t, k):  # t 0 stern .. 1 bow, k -1..1 round the girth
        w = 3.1 * math.sin(PI * (.20 + .80 * (1 - t) ** .82 * .985)) ** .55 if t > .3 else 3.1 - .5 * (1 - t / .3)
        if t > .97:
            w = .25
        sheer = 2.3 + 1.6 * (2 * t - 1) ** 2 + (.9 if t < .22 else 0)
        a = k * PI / 2
        return (math.sin(a) * w * (1 - .10 * (1 - abs(k))), (.5 - t) * 2 * L, -1.7 + (1 - math.cos(a) ** .8) * (sheer + 1.7) if abs(k) < .999 else sheer)
    girth = [-1 + 2 * i / 16 for i in range(17)]
    skin = []
    for i in range(ribs * 2 + 1):
        t = i / (ribs * 2)
        row = []
        for j, k in enumerate(girth):
            # Holes where the planking has gone.
            hole = (.34 < t < .52 and 11 <= j <= 14) or (.66 < t < .76 and 2 <= j <= 4) or (.56 < t < .64 and j >= 15)
            row.append(None if hole else section(t, k))
        skin.append(row)
    p.mapping = lambda q, n: (q.y, math.atan2(q.x, 2.4 - q.z) * 3.0)
    for flip in (False, True):
        made = p.grid([r[::-1] for r in skin] if flip else skin, WOOD, True)
        for f in made:
            c = keep.inverted() @ f.calc_center_median()
            strake = int((math.atan2(c.x, 2.4 - c.z) + PI) * 5.1)
            f.material_index = (WOOD, WOOD, WOOD3, WOOD)[strake % 4] if not flip else WOOD2
    p.mapping = lambda q, n: (q.y, q.x + q.z)
    for i in range(ribs + 1):  # ribs, showing through the holes
        t = .02 + .95 * i / ribs
        pts = [section(t, k) for k in [-1 + 2 * j / 12 for j in range(13)]]
        p.tube([(x * .93, yy, z * .95 + .12) for x, yy, z in pts], .12, 5, WOOD2)
    for k in (-1, 1):
        p.tube([section(i / 24, k) for i in range(25)], .17, 6, GOLD)
        p.tube([tuple(Vector(section(i / 24, k * .86)) * 1.012) for i in range(25)], .10, 5, WOOD3)
    p.tube([section(i / 24, 0) for i in range(25)], .22, 6, WOOD2)
    # Decks: main and quarter.
    p.mapping = lambda q, n: (q.y, q.x)
    for t0, t1, dz in ((.24, .93, -.75), (.0, .24, .55)):
        rows = []
        for i in range(13):
            t = t0 + (t1 - t0) * i / 12
            a, b = section(t, -1), section(t, 1)
            rows.append([(a[0] * .93 + (b[0] - a[0]) * .93 * u, a[1], 2.3 + dz) for u in (0, .25, .5, .75, 1)])
        for flip in (False, True):
            for idx, f in enumerate(p.grid([r[::-1] for r in rows] if flip else rows, WOOD3, False)):
                f.material_index = WOOD if idx % 3 == 0 else WOOD3
    # Stern castle and its lit windows.
    p.mapping = None
    p.box((0, L + .05, 2.2), (4.6, .5, 2.6), WOOD, .05)
    for x in (-1.5, 0, 1.5):
        p.box((x, L + .33, 2.3), (.95, .12, 1.2), GOLD)
        p.box((x, L + .36, 2.3), (.72, .12, .96), GLOW)
    for x in (-2.2, 2.2):
        p.ball((x, L + .3, 3.9), .3, GLOW, 2)
    p.mapping = along_z
    # Masts: one standing with a ragged sail, one snapped across the rail.
    p.tube([(0, 1.2, -.5), (.1, 1.1, 6), (.0, 1.0, 11.5)], [.34, .28, .16], 9, WOOD2)
    p.tube([(-3.4, 1.05, 7.6), (0, 1.0, 7.8), (3.4, 1.05, 7.6)], [.10, .17, .10], 7, WOOD2)
    p.tube([(-2.2, 1.05, 10.4), (0, 1.0, 10.5), (2.2, 1.05, 10.4)], [.08, .13, .08], 7, WOOD2)
    p.mapping = None
    for (w, top, foot, rag) in ((3.2, 7.6, 3.6, 1.3), (2.0, 10.4, 8.1, .7)):
        rows = []
        for j in range(8):
            v = j / 7
            rows.append([(u * w * (1 - .08 * v), 1.0 - 1.1 * math.sin(PI * v * .8) * (1 - u * u * .6), top - (top - foot) * v - (rag * (.5 + .5 * math.sin(u * 9 + w)) if j == 7 else 0)) for u in [-1 + 2 * i / 10 for i in range(11)]])
        for flip in (False, True):
            for idx, f in enumerate(p.grid([r[::-1] for r in rows] if flip else rows, P("d2d2bf", mat="weed"))):
                if (idx % 10) in (2, 5, 8):
                    f.material_index = P("a9605c", mat="weed")
    p.tube([(.4, -4.2, 1.2), (1.6, -4.6, 3.4), (4.6, -5.4, 4.2), (8.2, -6.4, 2.1)], [.28, .27, .22, .14], 8, WOOD2)
    p.tube([(0, -L * .98, 3.4), (0, -L - 2.2, 4.4), (0, -L - 4.0, 5.0)], [.24, .18, .10], 8, WOOD2)  # bowsprit
    for s in (-1, 1):
        for i in range(4):
            c = Vector(section(.34 + .12 * i, s * .74))
            p.cyl(c * .96, c * .96 + Vector((s * 1.0, 0, .05)), .20, .23, 9, P("9aa8a4", mat="bronze"))
    W.add("wreck", p, (cx, y, cz), angle=34)
    f = Vector((math.sin(.95), math.cos(.95)))
    for d, w in ((-7, 4.2), (-3.5, 6.4), (0, 7), (3.5, 7), (7, 6.4)):
        W.wall(cx + f.x * d, y - 1, cz + f.y * d, w, 5.5, w, round_=True)
    # Spilled treasure.
    t = Part()
    t.m = at(120.6, 2.45, 99.2, -.5)
    t.box((0, 0, .42), (1.5, .95, .84), WOOD, .04)
    for x in (-.55, 0, .55):
        t.box((x, 0, .42), (.13, 1.0, .88), GOLD, .01)
    t.m = t.m @ Matrix.Translation((0, .45, .86)) @ Matrix.Rotation(-1.15, 4, "X")
    lid = [(math.cos(PI * i / 8) * .48 - .48, math.sin(PI * i / 8) * .42) for i in range(9)]
    t.grid([[(x, yy, z) for yy, z in lid] for x in (-.75, .75)], WOOD3, True, fix=True)
    t.grid([[(x, yy, z) for yy, z in lid][::-1] for x in (-.75, .75)], WOOD2, True)
    t.m = at(120.6, 2.45, 99.2, -.5)
    t.ball((0, 0, .78), .62, P("ffe9b0", .06, mat="gold"), 2, (1.05, .62, .42), rough=.12, freq=4)
    for i in range(46):
        a, d = rnd.random() * TAU, rnd.uniform(.2, 2.0)
        inside = i < 18
        q = (rnd.uniform(-.6, .6), rnd.uniform(-.35, .35), .92 + rnd.random() * .16) if inside else (math.cos(a) * d * 1.1, -abs(math.sin(a)) * d - .3, .05)
        keep = t.m
        t.m = keep @ Matrix.Translation(q) @ Euler((rnd.uniform(-.6, .6), rnd.uniform(-.6, .6), 0)).to_matrix().to_4x4()
        t.lathe([(0, -.018), (.12, -.018), (.12, .018), (0, .018)], 9, P("ffe9b0", .06, mat="gold"), smooth_=False)
        t.m = keep
    for q, c in (((.3, -.1, 1.12), PINKGLOW), ((-.35, .05, 1.1), CYAN), ((-.9, -1.0, .12), VIOLET)):
        t.ball(q, .14, c, 1)
    W.add("treasure", t, (120.6, 2.45, 99.2), angle=40)
    W.wall(120.6, 2.2, 99.2, 1.6, 1.2, 1.1, -.5, see=True)


def ruins():
    """A drowned colonnade beside the kelp, and the moon gate on the way in."""
    p = Part()
    cx, cz, y = 34, 94, 3.2
    p.m = at(cx, y, cz)
    p.lathe([(7.4, -.8), (7.4, .16), (7.2, .22), (0, .22)], 40, STONE, smooth_=False)
    p.lathe([(5.0, .20), (5.0, .25), (4.6, .25), (4.6, .20)], 40, GOLD, smooth_=False)
    p.lathe([(2.2, .20), (2.2, .26), (0, .26)], 30, P("6fb3b8", mat="mosaic"), smooth_=False)
    tall = (4.9, 4.9, 2.2, 4.9, 3.1, 4.9, 4.9, 1.4, 4.0)
    for i, h in enumerate(tall):
        a = PI * .18 + TAU * i / 9
        x, yy = math.cos(a) * 6.1, math.sin(a) * 6.1
        p.m = at(cx, y, cz) @ Matrix.Translation((x, yy, .2))
        p.lathe([(.62, 0), (.62, .22), (.46, .34), (.44, .4), (.38, h)] + ([(0, h + .12)] if h < 4.9 else [(.6, h + .25), (.6, h + .4)]), 20, STONE, lambda b, z, r: r * (1 - .07 * abs(math.sin(b * 5))) if .38 < z < h + .01 else r)
        if h >= 4.9:
            p.box((0, 0, h + .5), (1.25, 1.25, .22), STONE, .03)
        p.lathe([(.47, 1.0), (.50, 1.06), (.50, 1.16), (.46, 1.2)], 20, BRONZE)
        W.wall(cx + x, y, cz - yy, 1.1, 5, 1.1, round_=True, see=True)
    p.m = at(cx, y, cz)
    a0, a1 = PI * .18, PI * .18 + TAU / 9
    for a in (a0, PI * .18 + TAU * 5 / 9):
        b = a + TAU / 9
        m = ((math.cos(a) + math.cos(b)) * 3.05, (math.sin(a) + math.sin(b)) * 3.05, 6.1)
        p.box(m, (4.6, 1.0, .75), STONE, .05, (0, 0, (a + b) / 2 + PI / 2))
        p.box((m[0], m[1], 6.56), (4.9, 1.2, .18), PEARL2, .02, (0, 0, (a + b) / 2 + PI / 2))
    # A bronze sea-horse in the middle, on a marble drum, facing the path.
    p.lathe([(1.15, .22), (1.15, .42), (.95, .52), (.90, .95), (1.05, 1.05), (1.05, 1.18), (0, 1.18)], 32, PEARL)
    curve = [(-.02, 1.52), (.20, 1.36), (.42, 1.48), (.44, 1.74), (.22, 1.90), (.02, 1.78), (.06, 1.62)]  # the tail, curled up before it
    spine = [(.60, 1.34), (.66, 1.62), (.52, 2.02), (.30, 2.40), (.10, 2.84), (.04, 3.28), (.16, 3.68), (.34, 3.98), (.38, 4.28), (.20, 4.52), (-.02, 4.56)]
    girth = [.15, .20, .27, .36, .46, .47, .38, .26, .23, .27, .24]

    def along(pts, n):
        """A smooth line through the points (Catmull-Rom)."""
        out = []
        q = [pts[0]] + list(pts) + [pts[-1]]
        for k in range(len(pts) - 1):
            a, b, c, d = (Vector(v) for v in q[k:k + 4])
            for t in (m / n for m in range(n)):
                out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        return out + [Vector(pts[-1])]
    fine, thick = along(spine, 8), along([(g, 0) for g in girth], 8)
    # Bony rings from the tail to the neck.
    p.tube([(0, -v.x, v.y) for v in fine], [w.x * (1 + (.085 * math.cos(k * PI / 2) if k < 58 else 0)) for k, w in enumerate(thick)], 20, BRONZE, flat=.80)
    tail = along([(.60, 1.34), (.46, 1.22)] + [(a - .10, b - .02) for a, b in curve[1:]], 6)
    p.tube([(0, -v.x, v.y) for v in tail], [.15 * (1 - .78 * k / (len(tail) - 1)) for k in range(len(tail))], 12, BRONZE)
    # Head, muzzle, crown, eyes and fins.
    p.ball((0, -.02 + .0, 4.50), .30, BRONZE, 3, (.80, 1.12, .95))
    p.tube([(0, -.18, 4.46), (0, -.50, 4.30), (0, -.82, 4.17), (0, -.92, 4.14)], [.19, .105, .10, .14], 14, BRONZE)
    for k in range(5):
        a = -.5 + k * .35
        p.tube([(0, .06 + math.sin(a) * .22, 4.62 + math.cos(a) * .12), (0, .10 + math.sin(a) * .46, 4.66 + math.cos(a) * .36)], [.075, .015], 7, BRONZE)
    for k in range(9):
        v = fine[14 + k * 5]
        p.tube([(0, -v.x + thick[14 + k * 5].x * .75, v.y), (0, -v.x + thick[14 + k * 5].x * 1.22 + .12, v.y + .12)], [.085, .012], 6, BRONZE)
    for s in (-1, 1):
        p.ball((s * .22, -.12, 4.55), .062, P("1d2c3c"), 2)
        p.grid([[(s * (.30 + .42 * t), .02 + .34 * u * (.4 + t) + .20 * t, 3.20 + .34 * u * (1 - .3 * t) + .05 * math.cos(u * 9)) for u in (-1, -.6, -.2, .2, .6, 1)] for t in (0, .35, .7, 1)], BRONZE)
    W.wall(cx, y, cz, 1.6, 4, 1.6, round_=True, see=True)
    W.add("ruins", p, (cx, y, cz), angle=40)
    s = Part()
    s.m = at(cx, y, cz)
    for f in s.grid([[(math.cos(TAU * i / 36) * r, math.sin(TAU * i / 36) * r, h) for i in range(36)] for r, h in ((.02, .23), (7.1, .23), (8.2, -.2))], STONE, wrap=True):
        if f.normal.z < 0:
            f.normal_flip()
    W.add("walk-hidden-ruins", s, (cx, y, cz), walk=True, solid=False)

    g = Part()  # living arch over the path
    gx, gz = 79, 114
    gy = height(gx, gz)
    g.m = at(gx, gy, gz, .08)
    pts = [(math.cos(PI * i / 18) * 6.4, .5 * math.sin(i * 1.3), math.sin(PI * i / 18) * 7.6 - .8) for i in range(19)]
    rows = []
    for i, c in enumerate(pts):
        a = PI * i / 18
        rr = 1.55 - .35 * math.sin(a) + .28 * math.sin(i * 2.1)
        rows.append([(c[0] + math.cos(a) * math.cos(b) * rr * (1 + .16 * fbm(c[0] + math.cos(b) * 2, c[2], math.sin(b) * 2) * 2), c[1] + math.sin(b) * rr * 1.15, c[2] + math.sin(a) * math.cos(b) * rr) for b in (TAU * k / 14 for k in range(14))])
    g.grid(rows, ROCK, True, wrap=True, fix=True)
    for i, c in enumerate(pts[2:-2]):
        for k in range(13):
            a = PI * (i + 2) / 18
            b = rnd.uniform(-1.1, 1.1)
            q = Vector((c[0] + math.cos(a) * 1.4 * math.cos(b), c[1] + math.sin(b) * 1.6, c[2] + math.sin(a) * 1.4 * math.cos(b)))
            g.ball(q, rnd.uniform(.12, .32), rnd.choice([P("d8707e", mat="coral"), P("dc9450", mat="coral"), P("8a6cb4", mat="coral"), P("e8c878", mat="coral"), P("e6a2b0", mat="coral"), P("5fa898", mat="coral")]), 2, (1, 1, .9), puff=True)
    for k, i in enumerate((6, 9, 12)):
        c = Vector(pts[i]) - Vector((math.cos(PI * i / 18), 0, math.sin(PI * i / 18))) * 1.1
        g.cyl(c, c - Vector((0, 0, 1.0 + .3 * (k == 1))), .03, .03, 4, WOOD2)
        g.ball(c - Vector((0, 0, 1.35 + .3 * (k == 1))), .36, GLOW, 4)

    def tone(q, n, c, m):
        return c if m != ROCK else mix(mix(lin("8f9cb0"), lin("cfdad0"), smooth(-.4, .9, n.z)), lin("b4b0bc"), smooth(0, .5, fbm(q.x * .5, q.y * .5, q.z * .5)) * .6)
    W.add("moon-gate", g, (gx, gy, gz), angle=70, colour=tone)
    for s in (-1, 1):
        W.wall(gx + s * 6.4, gy - 1, gz, 3.2, 6, 3.2, round_=True)


def crystals():
    cx, cz, y = 38, 46, 1.8
    p = Part()
    p.m = at(cx, y, cz)

    def shard(x, yy, h, r, lean, turn, mat):
        keep = p.m
        p.m = keep @ Matrix.Translation((x, yy, -.4)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Rotation(lean, 4, "X")
        p.lathe([(r * .72, 0), (r, h * .18), (r * .86, h * .78), (0, h)], 6, mat, smooth_=False)
        p.m = keep
    glows = [P("59d8f0", .24, mat="crystal"), P("b07aea", .24, mat="crystal"), P("ee84c0", .24, mat="crystal"), P("6f95ea", .24, mat="crystal")]
    for k in range(5):
        a = TAU * k / 5 + .7
        bx, by = math.cos(a) * 7.2, math.sin(a) * 7.2
        if abs(math.atan2(math.sin(a + PI / 2), math.cos(a + PI / 2))) < .45:
            continue
        for j in range(8):
            b, d = rnd.random() * TAU, rnd.uniform(.2, 2.0)
            shard(bx + math.cos(b) * d, by + math.sin(b) * d, rnd.uniform(1.6, 5.8) * (1.15 - d * .3), rnd.uniform(.34, .72), rnd.uniform(.05, .42), b + PI / 2, glows[(k + (j % 3 == 0)) % 4])
        W.wall(cx + bx, y - .5, cz - by, 3.2, 4, 3.2, round_=True, see=True)
    shard(0, 0, 8.2, 1.15, .06, 0, glows[0])
    for j in range(7):
        b = TAU * j / 7
        shard(math.cos(b) * 1.5, math.sin(b) * 1.5, rnd.uniform(2.4, 5.2), rnd.uniform(.45, .75), .32, b + PI / 2, glows[1 + j % 3])
    W.wall(cx, y - .5, cz, 4.2, 6, 4.2, round_=True)
    W.add("crystals", p, (cx, y, cz), angle=12, ao=.35)


# ---------------------------------------------------------------- growing things (instanced)
def branch_coral():
    q, p = random.Random(8), Part()
    body = CORAL

    def grow(a, d, length, r, depth):
        b = a + d * length
        p.tube([a, a.lerp(b, .5) + Vector((q.uniform(-.05, .05), q.uniform(-.05, .05), 0)), b], [r, r * .86, r * .72], 7, body, caps=False)
        if depth == 0:
            p.ball(b, r * 1.05, TIP, 1, (1, 1, 1.3), puff=True)
            return
        for k in range(2):
            t = q.random() * TAU
            grow(b, (d + Vector((math.cos(t), math.sin(t), .25)) * .72).normalized(), length * .78, r * .72, depth - 1)
    for k in range(3):
        t = TAU * k / 3
        grow(Vector((math.cos(t) * .12, math.sin(t) * .12, -.1)), Vector((math.cos(t) * .5, math.sin(t) * .5, 1)).normalized(), .55, .13, 3)
    W.proto("coral-branch", p, angle=70, ao=.5)


def fan_coral():
    q, p = random.Random(4), Part()
    body = CORAL

    def grow(a, ang, length, r, depth):
        b = (a[0] + math.sin(ang) * length, a[1] + q.uniform(-.05, .05), a[2] + math.cos(ang) * length)
        p.tube([a, b], [r, r * .74], 5, body, caps=depth == 0, flat=.6)
        if depth:
            for s in (-1, 0, 1) if depth % 2 else (-1, 1):
                grow(b, ang + s * q.uniform(.3, .5), length * .80, r * .70, depth - 1)
    grow((0, 0, -.1), 0, .5, .12, 4)
    W.proto("coral-fan", p, angle=70, ao=.2)


def tube_coral():
    q, p = random.Random(12), Part()
    for i in range(8):
        a, d = TAU * i / 8 + q.random() * .5, q.uniform(.12, .52)
        x, y, h, r = math.cos(a) * d, math.sin(a) * d, q.uniform(.6, 1.7), q.uniform(.13, .22)
        keep = p.m
        p.m = Matrix.Translation((x, y, -.1)) @ Matrix.Rotation(q.uniform(0, .22), 4, (-math.sin(a), math.cos(a), 0))
        p.lathe([(r * .7, 0), (r * .85, h * .5), (r * 1.1, h * .94), (r * 1.22, h), (r * .8, h - .1)], 14, CORAL)
        p.lathe([(0, h - .14), (r * .84, h - .14)], 14, P("8a6a5c"), smooth_=False)
        p.m = keep
    W.proto("coral-tube", p, angle=60, ao=.4)


def brain_coral():
    p = Part()
    made = p.ball((0, 0, .25), .95, CORAL, 4, (1, 1, .74))
    for v in {v for f in made for v in f.verts}:
        d = v.co - Vector((0, 0, .25))
        g = math.sin(8.5 * (d.x + .55 * fbm(d.x * 2, d.y * 2, d.z * 2) * 2) + 3 * math.sin(d.y * 4.2 + d.z * 3))
        v.co += d.normalized() * .055 * g

    def tone(q, n, c, m):
        d = (q - Vector((0, 0, .25)))
        g = math.sin(8.5 * (d.x + .55 * fbm(d.x * 2, d.y * 2, d.z * 2) * 2) + 3 * math.sin(d.y * 4.2 + d.z * 3))
        return tuple(x * (.52 + .48 * smooth(-.8, .6, g)) for x in c)
    W.proto("coral-brain", p, angle=80, colour=tone, ao=.2)


def table_coral():
    p = Part()
    p.lathe([(.34, -.1), (.2, .4), (.24, .8), (.6, 1.0)], 14, CORAL)
    for z, r, x in ((.95, 1.25, 0), (1.35, .85, .3), (.62, .7, -.6)):
        p.m = Matrix.Translation((x, x * .4, 0))
        p.lathe([(.1, z - .12), (r * .8, z - .05), (r, z + .05), (r * .97, z + .12), (0, z + .08)], 40, CORAL, lambda a, zz, q: q * (1 + .06 * math.sin(a * 7) + .03 * math.sin(a * 17)))
        for i in range(18):
            a = TAU * i / 18
            p.ball((math.cos(a) * r * .96, math.sin(a) * r * .96, z + .1), .07, TIP, 1)
    W.proto("coral-table", p, angle=50, ao=.5)


def anemone():
    q, p = random.Random(21), Part()
    p.lathe([(.52, -.1), (.42, .25), (.55, .42), (.3, .46), (0, .4)], 18, CORAL)
    for i in range(26):
        a, d = i * 2.4, .48 * math.sqrt((i + .5) / 26)
        c, s, l = math.cos(a), math.sin(a), q.uniform(.5, .8)
        lean = .35 + d * 1.1
        p.tube([(c * d, s * d, .38), (c * (d + lean * l * .35), s * (d + lean * l * .35), .38 + l * .62), (c * (d + lean * l * .85), s * (d + lean * l * .85), .38 + l)], [.065, .052, .045], 6, P("ffffff", .05), caps=False)
        p.ball((c * (d + lean * l * .85), s * (d + lean * l * .85), .38 + l), .07, P("ffffff", .34), 1)
    W.proto("anemone", p, angle=80, ao=.3)


def kelp():
    q, p = random.Random(2), Part()
    for s in range(2):
        pts = [(math.sin(i * .9 + s * 2) * .16 + s * .3, math.cos(i * .7 + s) * .14, i * 1.0 - .2) for i in range(10 - s * 2)]
        p.tube(pts, [.07 * (1 - i / 13) for i in range(len(pts))], 5, KELP, caps=False)
        for i in range(1, len(pts) * 2 - 1):
            c = Vector(pts[i // 2]).lerp(Vector(pts[min(len(pts) - 1, i // 2 + 1)]), (i % 2) * .5)
            a = i * 2.3 + s
            d, side = Vector((math.cos(a), math.sin(a), .55)).normalized(), Vector((-math.sin(a), math.cos(a), 0))
            l, w = q.uniform(1.3, 1.9), .30
            rows = [[tuple(c + d * l * t - Vector((0, 0, .5 * t * t)) + side * w * k * math.sin(PI * min(1, .12 + t * .95)) + Vector((0, 0, .05 * k * math.sin(t * 9 + i)))) for k in (-1, -.4, .4, 1)] for t in (0, .16, .34, .52, .70, .86, 1)]
            p.mapping = lambda q, n, c=c, d=d, side=side: ((q - c).dot(side) * 1.4, (q - c).dot(d))
            p.grid(rows, KELP)
            p.mapping = None
            if i % 4 == 0:
                p.ball(c + d * .14, .12, P("d9c45a", .12), 1)
    W.proto("kelp", p, angle=80, ao=0)


def seagrass():
    q, p = random.Random(6), Part()
    m = P("3c8258", top="b4cf7a", span=(0, .9), mat="weed")
    for i in range(10):
        a, d, h = q.random() * TAU, q.uniform(0, .28), q.uniform(.5, 1.05)
        x, y, c, s = math.cos(a) * d, math.sin(a) * d, math.cos(a * 3), math.sin(a * 3)
        p.grid([[(x - s * w + c * b, y + c * w + s * b, z), (x + s * w + c * b, y - c * w + s * b, z)] for w, b, z in ((.040, 0, -.05), (.048, .02, h * .3), (.044, .07, h * .6), (.030, .14, h * .85), (.004, .21, h))], m)
    W.proto("seagrass", p, ao=0)


def rock_props():
    for k, seed in enumerate((3, 14)):
        p = Part()
        p.ball((0, 0, .25), 1.0, ROCK, 3, (1.15, .95, .8), rough=.42, freq=1.4, seed=seed)

        def tone(q, n, c, m):
            return mix(mix(lin("8794a4"), lin("cdd3ca"), smooth(-.5, .6, n.z)), lin("bcd0a4"), smooth(.55, .95, n.z) * .6)
        W.proto(f"rock-{k}", p, angle=30, colour=tone, ao=.4)


def mushrooms():
    p = Part()
    for x, y, h, r in ((0, 0, 1.5, .62), (.55, .2, .95, .42), (-.4, .42, .7, .34)):
        p.m = Matrix.Translation((x, y, 0))
        p.lathe([(.11, -.1), (.08, h * .5), (.12, h)], 8, P("d8ecf0", .16))
        p.lathe([(.1, h - .04), (r * .9, h - .1), (r, h), (r * .82, h + r * .34), (r * .4, h + r * .54), (0, h + r * .58)], 24, P("ffffff", .30))
        for i in range(6):
            a = TAU * i / 6
            p.ball((math.cos(a) * r * .62, math.sin(a) * r * .62, h + r * .42), .07, P("ffffff", .95), 1)
    W.proto("glowcap", p, angle=60, ao=0)


def shells():
    p = Part()
    n, rows = 12, []
    for k in range(4):
        s = .05 + .95 * k / 3
        rows.append([(math.cos(PI * i / n) * .3 * s * (1 + .05 * math.cos(i * PI / 2)), -math.sin(PI * i / n) * .3 * s, .03 + .11 * (1 - s * s) + .012 * math.cos(i * PI / 2)) for i in range(n + 1)])
    p.grid(rows, P("ffffff", mat="shell"), True, fix=False)
    p.grid([r[::-1] for r in rows], P("ffffff", mat="shell"), True, fix=False)
    W.proto("shell", p, ao=0)
    p = Part()
    out = []
    for i in range(10):
        a, r = TAU * i / 10, .34 if i % 2 == 0 else .14
        out.append((math.cos(a) * r, math.sin(a) * r))
    c = p.v(0, 0, .12)
    ring = [p.v(x, y, .02) for x, y in out]
    p.faces([(ring[i], ring[(i + 1) % 10], c) for i in range(10)], P("e88a50", mat="coral"), False)
    W.proto("starfish", p, ao=0)


def lantern():
    p = Part()
    p.tube([(0, 0, -.2), (.06, 0, .8), (-.02, 0, 1.7), (.18, 0, 2.3), (.5, 0, 2.45), (.72, 0, 2.25)], [.16, .10, .08, .06, .045, .03], 8, P("d8e4dc", mat="bronze"))
    p.lathe([(.34, -.15), (.26, .1), (.12, .22)], 10, ROCK)
    p.ball((.72, 0, 1.92), .28, GLOW, 4)
    W.proto("lantern", p, angle=60, ao=0)


# ---------------------------------------------------------------- creatures (modelled facing +z in the game)
def loft(p, rings, segs, mat):
    """rings: (y along the body, half width, half height, height of centre)."""
    return p.grid([[(math.cos(TAU * k / segs) * w, y, c + math.sin(TAU * k / segs) * h) for k in range(segs)] for y, w, h, c in rings], mat, True, wrap=True, fix=True)


def fin(p, root, tip, w0, w1, sweep, mat, thick=.12):
    """Flattened blade from root to tip; sweep pushes the tip back along +y."""
    root, tip = Vector(root), Vector(tip)
    up = Vector((0, 1, 0)).cross(tip - root).normalized()
    rows = []
    for i in range(7):
        t = i / 6
        c = root.lerp(tip, t) + Vector((0, sweep * t * t, 0))
        w = (w0 + (w1 - w0) * t) * (1 if i < 6 else .25)
        h = thick * (1 - t * .8)
        rows.append([tuple(c + Vector((0, math.cos(TAU * k / 10) * w, 0)) + up * math.sin(TAU * k / 10) * h) for k in range(10)])
    p.grid(rows, mat, True, wrap=True, fix=True)
    p.faces([tuple(p.v(*q) for q in rows[-1])], mat)


def whale():
    back, belly = P("3f6fb8"), P("e8f2f4")
    p = Part()
    body = [(-6.0, .02, .02, -.1), (-5.9, .7, .55, -.1), (-5.3, 1.35, 1.1, -.08), (-4.2, 1.85, 1.6, 0), (-2.6, 2.1, 1.95, .05), (-.6, 2.0, 1.95, .05), (1.4, 1.6, 1.6, .1), (3.4, 1.0, 1.05, .25), (5.2, .5, .58, .45), (6.6, .24, .30, .62), (7.2, .05, .08, .68)]
    dense = []
    for a, b in zip(body, body[1:]):
        for i in range(3):
            t = i / 3
            dense.append(tuple(x + (y - x) * t for x, y in zip(a, b)))
    dense.append(body[-1])
    loft(p, dense, 28, back)
    for s in (-1, 1):
        fin(p, (s * 1.6, -2.6, -.8), (s * 4.6, -1.3, -1.9), .95, .35, 1.4, back, .20)
        fin(p, (s * .1, 6.6, .62), (s * 2.5, 7.2, .95), .55, .22, .9, back, .12)
        p.ball((s * 1.60, -4.35, -.25), .17, P("101b34"), 2)
        p.ball((s * 1.70, -4.43, -.18), .055, P("ffffff", .8), 1)
        p.tube([(s * .25, -5.92, -.38), (s * 1.2, -5.2, -.42), (s * 1.78, -4.2, -.62), (s * 1.9, -3.4, -.48)], [.03, .05, .05, .02], 5, P("27488a"))
    fin(p, (0, 2.0, 1.6), (0, 3.0, 2.6), .7, .2, .6, back, .12)

    def tone(q, n, c, m):
        if m != back:
            return c
        y, z = -q.y, q.z
        under = 1 - smooth(-.75, -.45, z / 2 - .02 * 0) if abs(q.x) < 2.2 else 0
        groove = .84 + .16 * smooth(-.3, .5, math.sin(q.x * 13)) if y > -1.0 else 1
        dark = mix(lin("2e5fae"), lin("5fb0d8"), smooth(.2, -1.0, z / 2))
        spot = fbm(q.x * 1.7, q.y * 1.7, q.z * 1.7)
        dark = mix(dark, lin("a8ecf4"), smooth(.26, .36, spot) * .8)
        return mix(dark, tuple(v * groove for v in lin("eaf4f2")), under)
    W.add("whale", p, (0, 0, 0), solid=False, angle=80, colour=tone, ao=.25)


def manta():
    p = Part()
    rows = []
    for i in range(25):
        u = -1 + 2 * i / 24
        front = -1.25 * (1 - abs(u) ** 1.5) - .1 + .35 * abs(u)
        back = .95 * (1 - abs(u)) ** 1.3 + .55 * abs(u)
        thick = .34 * (1 - abs(u)) ** 1.3 + .015
        rows.append([(u * 2.9, front + (back - front) * (.5 - .5 * math.cos(TAU * k / 12)), math.sin(TAU * k / 12) * thick) for k in range(12)])
    p.grid(rows, P("35498e"), True, wrap=True, fix=True)
    p.tube([(0, .8, 0), (0, 2.2, .05), (0, 4.0, 0)], [.09, .04, .01], 5, P("35498e"))
    for s in (-1, 1):
        p.tube([(s * .42, -1.15, 0), (s * .48, -1.55, -.08), (s * .34, -1.78, -.1)], [.12, .10, .03], 6, P("35498e"))
        p.ball((s * .62, -1.05, .06), .07, P("ffffff", .9), 1)

    def tone(q, n, c, m):
        if n.z < -.2:
            return lin("dcecf4")
        d = fbm(q.x * 2, q.y * 2, 0)
        edge = abs(q.x) / 2.9
        return mix(lin("2c3f8a"), lin("6fe6f0"), max(smooth(.2, .3, d) * .85, smooth(.8, 1, edge) * .6))
    W.add("manta", p, (0, 0, 0), solid=False, angle=80, colour=tone, ao=0)


def turtle():
    p = Part()
    shell_, skin = P("3f8f6a"), P("9fd27a")
    p.ball((0, 0, .1), 1.0, shell_, 3, (.86, 1.08, .46))
    p.ball((0, 0, -.02), .97, P("f0e2a8"), 2, (.84, 1.05, .3))
    p.ball((0, -1.35, .12), .34, skin, 2, (.85, 1.1, .85))
    p.cyl((0, -.85, .03), (0, -1.25, .1), .24, .20, 10, skin)
    for s in (-1, 1):
        fin(p, (s * .62, -.62, 0), (s * 1.75, -.35, -.1), .30, .12, .55, skin, .08)
        fin(p, (s * .5, .78, 0), (s * .95, 1.25, -.05), .20, .09, .2, skin, .06)
        p.ball((s * .24, -1.52, .22), .065, P("14233c"), 1)
    p.cyl((0, 1.0, 0), (0, 1.35, 0), .09, .01, 6, skin)

    def tone(q, n, c, m):
        if m != shell_:
            return c
        # Hexagon scutes.
        u, v = q.x * 2.2, q.y * 1.9
        best = sorted(math.hypot(u - (i + .5 * (j % 2)), v - j * .87) for i in range(-3, 4) for j in range(-3, 4))
        return mix(lin("e0d886"), mix(lin("2f7d62"), lin("5fb06a"), best[0] * 1.2), smooth(.05, .2, best[1] - best[0]))
    W.add("turtle", p, (0, 0, 0), solid=False, angle=60, colour=tone, ao=.2)


def jelly():
    p = Part()
    bell = P("ffffff", .38)
    prof = [(1.0, 0), (1.04, .12), (.98, .38), (.80, .66), (.5, .86), (.2, .95), (0, .97)]
    p.lathe(prof, 24, bell, lambda a, z, r: r * (1 + (.05 * math.cos(a * 8) if z < .2 else 0)))
    p.lathe([(0, .55), (.6, .42), (.9, .05), (1.0, 0)], 24, P("ffffff", .7))
    p.ball((0, 0, .42), .34, P("ffffff", .95), 2, (1, 1, .7))
    for i in range(8):
        a = TAU * i / 8
        c, s = math.cos(a), math.sin(a)
        p.tube([(c * .92, s * .92, .02), (c * .98, s * .98, -.8), (c * .80, s * .80, -1.6), (c * .92, s * .92, -2.5)], [.03, .024, .018, .006], 4, P("ffffff", .6), caps=False)
    for i in range(4):
        a = TAU * i / 4 + .4
        c, s = math.cos(a), math.sin(a)
        rows = [[(c * (.22 + .07 * math.sin(k * 1.5)) - s * w, s * (.22 + .07 * math.sin(k * 1.5)) + c * w, .25 - k * .28) for w in (-.12 * (1 - k / 9), .12 * (1 - k / 9))] for k in range(8)]
        p.grid(rows, P("ffffff", .5))
    W.proto("jelly", p, angle=80, ao=0)


def fish():
    # White bodies; the game tints each school. Faces +z (Blender -y).
    for name, deep, long_, tail in (("fish-a", .34, .62, .30), ("fish-b", .52, .52, .26), ("fish-c", .2, .78, .22)):
        p = Part()
        loft(p, [(-long_, .01, .01, 0), (-long_ * .8, .09, deep * .5, 0), (-long_ * .35, .15, deep * .92, 0), (0, .16, deep, 0), (long_ * .45, .10, deep * .66, 0), (long_ * .85, .035, deep * .22, 0), (long_, .02, deep * .2, 0)], 10, P("ffffff", .38))
        yellow = P("ffe9a0", .25)
        for flip in (0, 1):
            t = [(0, long_ * .92, .04), (0, long_ + tail, deep * .85), (0, long_ + tail * .6, 0), (0, long_ + tail, -deep * .85), (0, long_ * .92, -.04)]
            f1 = [(0, -long_ * .3, deep * .86), (0, long_ * .1, deep * 1.5), (0, long_ * .6, deep * .5)]
            f2 = [(0, -long_ * .1, -deep * .9), (0, long_ * .25, -deep * 1.4), (0, long_ * .6, -deep * .5)]
            for g in (t, f1, f2):
                p.faces([tuple(p.v(*q) for q in (g[::-1] if flip else g))], yellow, False, fix=False)
        for s in (-1, 1):
            p.ball((s * .095, -long_ * .66, deep * .14), .052, P("0d1830"), 1)
            p.faces([tuple(p.v(*q) for q in o) for o in ([(s * .15, -.12, -.04), (s * .42, .14, -.16), (s * .34, .16, .06)], [(s * .34, .16, .06), (s * .42, .14, -.16), (s * .15, -.12, -.04)])], yellow, False, fix=False)

        def tone(q, n, c, m, long_=long_):
            return tuple(v * (1 - .65 * smooth(.6, .8, math.sin(q.y * 9 / long_ * .62 + 1.0))) for v in c) if m == P("ffffff", .38) else c
        W.proto(name, p, angle=70, colour=tone, ao=0)


def dive_bell(p):
    """Brass diving bell with round windows, left on the sand. Floor at the origin."""
    brass, teal = P("ffe6b8", mat="bronze"), P("b4dcd0", mat="bronze")
    p.lathe([(1.35, .0), (1.5, .12), (1.5, .42), (1.35, .5)], 32, brass)
    p.lathe([(1.32, .45), (1.36, 1.3), (1.26, 2.1), (.95, 2.75), (.5, 3.08), (.3, 3.12)], 32, teal)
    for z, r in ((1.12, 1.37), (2.08, 1.28)):
        p.lathe([(r, z - .07), (r + .07, z - .03), (r + .07, z + .03), (r, z + .07)], 32, brass)
    for i in range(8):
        a = TAU * i / 8
        p.tube([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((1.36, .45), (1.40, 1.3), (1.30, 2.1), (.98, 2.77), (.5, 3.12))], .05, 5, brass)
        for z in (.62, .95):
            b = a + TAU / 16
            p.ball((math.cos(b) * 1.36, math.sin(b) * 1.36, z), .05, brass, 1)
    for a in (-PI / 2, -PI / 2 + PI / 2, -PI / 2 - PI / 2, PI / 2):
        porthole(p, math.cos(a) * 1.28, math.sin(a) * 1.28, 1.62, .44, a + PI / 2, brass)
    p.lathe([(.34, 3.08), (.34, 3.3), (.2, 3.36), (.2, 3.5), (0, 3.5)], 14, brass)
    ring = [(math.cos(TAU * i / 16) * .28, 0, 3.75 + math.sin(TAU * i / 16) * .28) for i in range(17)]
    p.tube(ring, .06, 6, brass, caps=False)
    for s in (-1, 1):
        p.cyl((s * 1.35, -.5, 2.5), (s * 1.35, -.95, 2.5), .16, .22, 10, brass)
        p.ball((s * 1.35, -.98, 2.5), .17, GLOW, 2, (1, .4, 1))
        p.box((s * 1.2, 0, 2.5), (.4, .12, .12), brass)
        p.cyl((s * 1.62, .2, .6), (s * 1.62, .2, 1.7), .2, .2, 10, P("e8a08a", mat="bronze"))
        p.ball((s * 1.62, .2, 1.7), .2, P("e8a08a", mat="bronze"), 2)


# ================================================================= compose
seabed()
palace()
clam()
wreck()
ruins()
crystals()
branch_coral(); fan_coral(); tube_coral(); brain_coral(); table_coral(); anemone(); kelp(); seagrass(); rock_props(); mushrooms(); shells(); lantern()
whale(); manta(); turtle(); jelly(); fish()
bell = Part()
bell.m = at(87, 4.42, 135.2, -.6)
dive_bell(bell)
W.add("bell", bell, (87, 4.42, 135.2))
W.wall(87, 4, 135.2, 3.4, 3.6, 3.4, round_=True, see=True)

blocked = [(b["x"], b["z"], max(b["w"], b["d"]) / 2) for b in W.boxes] + [(80, 94, 9.2), (80, 55, 14.5), (80, 130.5, 4.5), (34, 94, 7.6), (120.6, 99.2, 2.6)]
COLOURS = {"pink": (.93, .46, .52), "orange": (.95, .54, .28), "violet": (.60, .46, .84), "yellow": (.93, .77, .38), "teal": (.36, .74, .68), "red": (.86, .30, .27), "blue": (.40, .55, .88), "rose": (.95, .68, .73)}


def room(x, z, margin, road=1.7):
    return math.hypot(x - CX, z - CZ) < R - .5 and route_distance(x, z) > road + margin * .55 and all(math.hypot(x - a, z - b) > r + margin for a, b, r in blocked)


def sow(kind, x, z, s, tint=None, stretch=1.0, sink=.05, wall=0.0, keep=None):
    y = height(x, z)
    c = COLOURS[tint] if tint else (1, 1, 1)
    j = rnd.uniform(.86, 1.08)
    W.put(kind, x, y - sink * s, z, rnd.random() * TAU, s, tuple(v * j for v in c), stretch)
    if wall and math.hypot(x - CX, z - CZ) < R:
        W.wall(x, y - .4, z, wall * s, 2.2 * s, wall * s, round_=True, see=True)
    blocked.append((x, z, keep if keep is not None else max(wall * .5, .3) * s))


# Reef gardens: clumps that grade from big table corals to small tubes at their edges.
BEDS = [(122, 48, 11, 46), (99, 112, 7, 17), (61, 112, 7, 17), (62, 80, 6, 13), (99, 80, 6, 13), (66, 126, 6, 12), (96, 127, 6, 12), (110, 64, 6, 14), (136, 70, 6, 14), (52, 66, 6, 12), (24, 80, 5, 10), (104, 40, 6, 13), (58, 38, 6, 12), (80, 32, 8, 14), (112, 114, 6, 11), (46, 112, 6, 10), (137, 104, 5, 9), (64, 71, 5, 12), (96, 71, 5, 12), (70, 108, 4, 8), (91, 107, 4, 8)]
for bx, bz, br, count in BEDS:
    hues = rnd.sample(list(COLOURS), 4)
    made = tries = 0
    while made < count and tries < 500:
        tries += 1
        a, d = rnd.random() * TAU, br * rnd.random() ** .7
        x, z = bx + math.cos(a) * d, bz + math.sin(a) * d
        big = d < br * .55
        kind = rnd.choice(["coral-table", "coral-branch", "coral-fan", "coral-brain", "coral-branch"] if big else ["coral-tube", "coral-brain", "anemone", "coral-branch", "coral-tube"])
        s = rnd.uniform(1.0, 1.9) if big else rnd.uniform(.6, 1.1)
        if not room(x, z, .75 * s):
            continue
        sow(kind, x, z, s, rnd.choice(hues), wall=.8 if kind != "anemone" else 0, keep=.62 * s)
        made += 1
# Kelp forest behind the ruins and tall stands along the wall.
for _ in range(1500):
    if len(W.instances["kelp"]) >= 92:
        break
    if rnd.random() < .62:
        x, z = rnd.gauss(27, 9), rnd.gauss(100, 12)
    else:
        a = rnd.random() * TAU
        x, z = CX + math.cos(a) * rnd.uniform(50, 61), CZ + math.sin(a) * rnd.uniform(50, 61)
    if room(x, z, 1.0, 2.6) and math.hypot(x - 80, z - 133) > 15:
        sow("kelp", x, z, rnd.uniform(.85, 1.35), stretch=rnd.uniform(.8, 1.3), wall=.3, keep=.7)
for _ in range(26):
    a = rnd.random() * TAU
    d = rnd.uniform(5, 14)
    x, z = 38 + math.cos(a) * d, 46 + math.sin(a) * d
    if room(x, z, .6):
        sow("glowcap", x, z, rnd.uniform(.8, 1.7), rnd.choice(["teal", "violet", "pink", "blue"]), wall=.3)
for _ in range(120):
    a, d = rnd.random() * TAU, R * math.sqrt(rnd.random())
    x, z = CX + math.cos(a) * d, CZ + math.sin(a) * d
    s = rnd.uniform(.6, 1.0) if d < 48 else rnd.uniform(1.2, 2.8)
    if room(x, z, 1.1 * s):
        sow(f"rock-{rnd.randrange(2)}", x, z, s, wall=1.9, stretch=rnd.uniform(.7, 1.3), sink=.2)
    if len(W.instances["rock-0"]) + len(W.instances["rock-1"]) > 52:
        break
for _ in range(900):
    a, d = rnd.random() * TAU, R * math.sqrt(rnd.random())
    x, z = CX + math.cos(a) * d, CZ + math.sin(a) * d
    if fbm(x * .08, z * .08, 5) > -.02 and room(x, z, .2, 1.4):
        sow("seagrass", x, z, rnd.uniform(.8, 1.7), keep=.1)
    if len(W.instances["seagrass"]) > 330:
        break
for _ in range(400):
    a, d = rnd.random() * TAU, (R - 4) * math.sqrt(rnd.random())
    x, z = CX + math.cos(a) * d, CZ + math.sin(a) * d
    if room(x, z, .2, .6):
        sow(rnd.choice(["shell", "shell", "starfish"]), x, z, rnd.uniform(.7, 1.3), rnd.choice(["rose", "yellow", "orange", "violet"]), sink=0, keep=.2)
    if len(W.instances["shell"]) + len(W.instances["starfish"]) > 110:
        break
# Lanterns lead along the paths.
for a, b in ROUTES:
    length = math.dist(a, b)
    for k in range(max(1, int(length / 9))):
        t = (k + .5) / max(1, int(length / 9))
        nx, nz = -(b[1] - a[1]) / length, (b[0] - a[0]) / length
        s = 1 if (k + int(a[0])) % 2 else -1
        x, z = a[0] + (b[0] - a[0]) * t + nx * 2.6 * s, a[1] + (b[1] - a[1]) * t + nz * 2.6 * s
        if all(math.hypot(x - q, z - w) > r + .4 for q, w, r in blocked):
            y = height(x, z)
            W.put("lantern", x, y, z, math.atan2(nx * -s, nz * -s) - PI / 2, 1.0)
            W.wall(x, y - .3, z, .3, 2, .3, round_=True, see=True)
# Moving things are placed by the game; one instance each carries the shape and its tint.
for i in range(26):
    W.put("jelly", 0, -50, 0, 0, 1, COLOURS[("pink", "violet", "teal", "blue", "rose")[i % 5]])
for name, count in (("fish-a", 70), ("fish-b", 46), ("fish-c", 90)):
    for i in range(count):
        W.put(name, 0, -50, 0, 0, 1, COLOURS[{"fish-a": ("orange", "yellow"), "fish-b": ("blue", "violet", "yellow"), "fish-c": ("teal", "rose")}[name][(i // 23) % (3 if name == "fish-b" else 2)]])

names = {"arrival": (80, 130.5), "a1": (78, 121), "a2": (80, 105), "plaza": (80, 99.5), "pw": (74, 94), "pe": (86, 94), "pn": (80, 86.5), "s1": (80, 78), "palace": (80, 70.5), "w1": (58, 98), "w2": (43.5, 95.2), "kelp": (38.2, 95.4), "kb": (44, 87), "kn": (34.5, 84), "w3": (30, 72), "w4": (37, 57.5),
         "crystal": (39, 52.5), "c1": (45, 55), "c2": (54, 52), "c3": (66, 63.5), "e1": (102, 98), "wreck": (118.6, 93.6), "e15": (114.5, 87), "e2": (126, 76), "coral": (123, 57), "e3": (104, 55), "e4": (95, 65)}
W.extras = dict(
    spawn=[80, 129.5],
    places={k: list(names[k]) for k in ("arrival", "plaza", "palace", "kelp", "crystal", "wreck", "coral")},
    nodes={k: list(v) for k, v in names.items()},
    links=[["arrival", "a1"], ["a1", "a2"], ["a2", "plaza"], ["plaza", "pw"], ["plaza", "pe"], ["pw", "pn"], ["pe", "pn"], ["pn", "s1"], ["s1", "palace"], ["pw", "w1"], ["plaza", "w1"], ["w1", "w2"], ["w2", "kelp"], ["w2", "kb"], ["kb", "kn"], ["kn", "w3"], ["w3", "w4"], ["w4", "crystal"], ["crystal", "c1"], ["c1", "c2"], ["c2", "c3"], ["c3", "palace"],
           ["pe", "e1"], ["plaza", "e1"], ["e1", "wreck"], ["wreck", "e15"], ["e1", "e15"], ["e15", "e2"], ["e2", "coral"], ["coral", "e3"], ["e3", "e4"], ["e4", "palace"]],
)
W.export(out_dir())
