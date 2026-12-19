"""blender -b --factory-startup -P city.py -- <out dir>: the Future City, on a platform in the bay south-west of the village.

Places are given from the middle of the city: how far out, and at what angle from the bridge (degrees, clockwise seen
from above). Parts are modelled in Blender's frame (x right, -y front, z up) and stand facing the middle.
"""
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "realms"))
from realm_kit import *  # noqa: E402,F403
from realm_kit import PI, TAU, Matrix, Palette, Part, Vector, World, at, bmesh, far_copy, math, out_dir, reset  # noqa: E402


sys.path.insert(0, str(Path(__file__).resolve().parent))
import towers as tower_shapes  # noqa: E402

reset()
P = Palette()
C = dict(
    WHITE=P("f2f6fa", mat="panel"), SNOW=P("ffffff", mat="panel"), STEEL=P("dfe8f2", mat="steel"), DARK=P("8793a2", mat="steel"),
    GLASS=P("ffffff", mat="glass"), ICE=P("c9f1ff", mat="glass"), NIGHT=P("93b4d8", mat="glass"),
    DECK=P("eef3f8", mat="deck", vary=.05), DECK2=P("b9c8d6", mat="deck"), ROAD=P("ffffff", mat="road", vary=.08),
    CYAN=P("45e0ff", .95), PINK=P("ff62c4", .95), LIME=P("8dffb0", .95), AMBER=P("ffbe4a", .95), BLUE=P("5b8dff", .95),
    CHROME=P("dbe6ee"), SIGNAL=P("ffd23f"), GREEN=P("5fae58", vary=.25), LEAF=P("86cf6a", vary=.25), SOIL=P("6a5140"))
globals().update(C)
W = World("future", P, "44566e", ao=.62, reach=3.2)

DECK_Y, SEA = 4.0, -7.0
CITY, LAND = (22.0, 238.0), (83.0, 167.0)
GATE = math.atan2(LAND[0] - CITY[0], LAND[1] - CITY[1])
LAND_R = math.hypot(LAND[0] - CITY[0], LAND[1] - CITY[1])


def spot(r, deg):
    a = GATE - math.radians(deg)
    return math.sin(a) * r, math.cos(a) * r, a


def stand(r, deg, y=DECK_Y, turn=0.0):
    """Facing the middle."""
    x, z, a = spot(r, deg)
    return at(x, y, z, a + PI + turn)


def wall(r, deg, w, h, d, y=DECK_Y, round_=False, see=False, side=0.0, out=0.0):
    x, z, a = spot(r + out, deg)
    W.wall(x + math.cos(a) * side, y, z - math.sin(a) * side, w, h, d, a + PI, round_, see)


# ---------------------------------------------------------------- helpers
def face_up(faces):
    for f in faces:
        if f.normal.z < 0:
            f.normal_flip()
    return faces


def shell(p, section, zs, mat, skip=()):
    """Walls between horizontal sections; each side's surface is measured along that side, so floors and bays stay true."""
    n = len(section(zs[0]))
    first = section(zs[0])
    middle = Vector((sum(q[0] for q in first) / n, sum(q[1] for q in first) / n, 0))
    turn = p.m.to_3x3().inverted()
    for k in range(n):
        if k in skip:
            continue

        def flat(q, _n, k=k):
            s = section(max(zs[0], min(zs[-1], q.z)))
            a, b = Vector((*s[k], 0)), Vector((*s[(k + 1) % n], 0))
            d = b - a
            return (Vector((q.x, q.y, 0)) - (a + b) / 2).dot(d.normalized() if d.length > 1e-6 else Vector((1, 0, 0))), q.z

        p.mapping = flat
        rows = []
        for z in zs:
            s = section(z)
            rows.append([(*s[k], z), (*s[(k + 1) % n], z)])
        for f in p.grid(rows, mat if not callable(mat) else mat(k), False):
            c = p.m.inverted() @ f.calc_center_median()
            if (turn @ f.normal).dot(Vector((c.x, c.y, 0)) - middle) < 0:
                f.normal_flip()
    p.mapping = None


def ngon(n, r, turn=0.0):
    return [(math.cos(turn + TAU * i / n) * r, math.sin(turn + TAU * i / n) * r) for i in range(n)]


def slab(p, outline, z0, z1, mat, top=None, inset=0.0):
    """A plate with the given outline; the rim may lean in by inset."""
    n = len(outline)
    c = (sum(q[0] for q in outline) / n, sum(q[1] for q in outline) / n)
    shrink = [(c[0] + (x - c[0]) * (1 - inset), c[1] + (y - c[1]) * (1 - inset)) for x, y in outline]
    shell(p, lambda z: outline if z <= z0 + 1e-6 else shrink, [z0, z1], mat)
    turn = p.m.to_3x3().inverted()
    for ring, z, up in ((outline, z0, False), (shrink, z1, True)):
        vs = [p.v(x, y, z) for x, y in ring]
        for f in p.faces([tuple(vs)], top if up and top is not None else mat, False, fix=False):
            if ((turn @ f.normal).z > 0) != up:
                f.normal_flip()


def square(w, d, bevel=0.0):
    if not bevel:
        return [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    b = bevel
    return [(-w / 2 + b, -d / 2), (w / 2 - b, -d / 2), (w / 2, -d / 2 + b), (w / 2, d / 2 - b), (w / 2 - b, d / 2), (-w / 2 + b, d / 2), (-w / 2, d / 2 - b), (-w / 2, -d / 2 + b)]


def arc_band(p, r0, r1, a0, a1, z, mat, segs):
    """A flat piece of ring on the floor, in game angles about the origin of p.m."""
    rows = [[(math.sin(a) * r, -math.cos(a) * r, z) for a in (a0 + (a1 - a0) * i / segs for i in range(segs + 1))] for r in (r0, r1)]
    return face_up(p.grid(rows, mat, False))


PAINT = DECK_Y + .035


def strip(p, r0, d0, r1, d1, width, mat, z=PAINT):
    """A painted or glowing line on the floor."""
    (x0, z0, _), (x1, z1, _) = spot(r0, d0), spot(r1, d1)
    a, b = Vector((x0, -z0, z)), Vector((x1, -z1, z))
    n = (b - a).normalized().cross(Vector((0, 0, 1))) * width / 2
    face_up(p.grid([[a - n, a + n], [b - n, b + n]], mat, False))


def ring_strip(p, r, width, d0, d1, mat, z=PAINT, about=(0, 0)):
    keep, p.m = p.m, Matrix.Translation((about[0], -about[1], 0))
    arc_band(p, r - width / 2, r + width / 2, GATE - math.radians(d1), GATE - math.radians(d0), z, mat, max(2, int(abs(d1 - d0) / (5 if r > 12 else 10))))
    p.m = keep


def puffs(p, spots, r, mats, seed=1):
    rng = random.Random(seed)
    for x, y, z in spots:
        s = r * rng.uniform(.8, 1.25)
        p.ball((x, y, z + s * .5), s, rng.choice(mats), 1, (1, 1, .8), rough=.12, freq=2.2, seed=rng.random() * 9, rot=(0, 0, rng.random() * 6), puff=True)


tower_shapes.lend(C, shell=shell, slab=slab, square=square, ngon=ngon, puffs=puffs)

# ---------------------------------------------------------------- the platform
deck = Part()
SEG = 96
rings = [0, 3.2, 8, 13, 19, 25.2, 25.5, 26.4, 26.8, 35.2, 35.6, 36.5, 41, 47, 53.3, 54.0]
kinds = [DECK2, DECK, DECK, DECK, DECK, CYAN, DECK2, DECK2, ROAD, DECK2, DECK2, DECK, DECK, DECK, WHITE]
for r0, r1, mat in zip(rings, rings[1:], kinds):
    if r0 == 0:
        rim = lambda i: deck.v(math.sin(TAU * i / 48) * r1, -math.cos(TAU * i / 48) * r1, DECK_Y)
        face_up(deck.faces([(deck.v(0, 0, DECK_Y), rim(i), rim(i + 1)) for i in range(48)], mat, False, fix=False))
    else:
        arc_band(deck, r0, r1, 0, TAU, DECK_Y, mat, 48 if r1 < 14 else SEG)
W.add("walk-deck", deck, walk=True, ao=.75)

hull = Part()
hull.mapping = lambda q, n: (math.atan2(q.y, q.x) * 54, q.z)
hull.mapping.turn = TAU * 54
for mat, prof in ((WHITE, [(54.0, 4.0), (54.35, 3.8), (54.35, 2.7)]), (CYAN, [(54.2, 2.7), (54.2, 2.45)]), (WHITE, [(54.35, 2.45), (54.35, 1.2), (53.4, .4)]),
                  (STEEL, [(53.4, .4), (52.4, -1.5), (50.5, SEA)]), (DARK, [(46, SEA), (45, -15), (47, -25)])):
    hull.lathe(prof, 72 if prof[0][0] > 50 else 24, mat, smooth_=False)
hull.mapping = None
for i in range(24):
    a = TAU * i / 24 + .13
    hull.m = at(math.sin(a) * 54.2, 0, math.cos(a) * 54.2, a)
    hull.box((0, -.2, 1.0), (1.5, 1.1, 4.8), STEEL, .18)
    hull.box((0, -.78, 1.6), (.5, .1, 1.6), AMBER if i % 3 == 0 else CYAN)
hull.m = Matrix.Identity(4)
W.add("hull", hull, solid=False)
for i in range(40):
    a = TAU * (i + .5) / 40
    deg = (math.degrees(GATE - a) + 540) % 360 - 180
    if abs(deg) >= 5 and abs(deg + 38) >= 6.5:
        W.wall(math.sin(a) * 54.2, SEA, math.cos(a) * 54.2, 8.7, 11.9, 1.2, a, see=True)

# ---- the bridge to the village, and a ramp down into the water
LINE = [(53.4, DECK_Y), (57, 3.98), (64, 3.84), (72, 3.62), (80, 3.36), (88, 3.1), (LAND_R - .6, 2.98), (LAND_R + 2.2, 2.55)]
SLOPE = [(52.8, DECK_Y), (54.2, 3.96), (58, 2.75), (64, .85), (72, -1.7)]


def level(line, r):
    return next(z0 + (z1 - z0) * (r - r0) / (r1 - r0) for (r0, z0), (r1, z1) in zip(line, line[1:]) if r0 <= r <= r1)


def along(part, x0, x1, mat, line):
    face_up(part.grid([[(x0, -r, z), (x1, -r, z)] for r, z in line], mat, False))


def beam_of(part, line, x0, x1, lo, hi, mat, ends=False):
    """A bar of even section that follows a line."""
    for (r0, z0), (r1, z1) in zip(line, line[1:]):
        vs = [part.v(x, -r, z + h) for r, z in ((r0, z0), (r1, z1)) for x, h in ((x0, lo), (x1, lo), (x1, hi), (x0, hi))]
        part.faces([(vs[i], vs[(i + 1) % 4], vs[4 + (i + 1) % 4], vs[4 + i]) for i in range(4)] + ([tuple(vs[:4]), tuple(vs[4:])] if ends else []), mat, False)


bridge = Part()
bridge.m = at(0, 0, 0, GATE)  # the front (-y) runs out along the bridge
along(bridge, -2.35, 2.35, ROAD, LINE)
for s in (-1, 1):
    along(bridge, s * 2.35, s * 2.55, CYAN, LINE)
    along(bridge, s * 2.55, s * 3.3, DECK2, LINE)
W.add("walk-bridge", bridge, walk=True, ao=.5)

span = Part()
span.m = at(0, 0, 0, GATE)
for s in (-1, 1):
    beam_of(span, LINE[:-1], *sorted((s * 3.16, s * 3.46)), -.02, .34, WHITE)
    beam_of(span, LINE[:-1], *sorted((s * 3.0, s * 3.5)), -.75, -.02, STEEL)
    span.tube([(s * 3.32, -r, z + 1.05) for r, z in LINE[:-1]], .06, 6, CHROME)
    for i in range(19):
        r = 54.5 + i * 2.05
        span.box((s * 3.32, -r, level(LINE, r) + .68), (.07, .07, .74), CHROME)
span.grid([[(x, -r, z + h) for x, h in ((-3.0, -.75), (-1.6, -1.35), (1.6, -1.35), (3.0, -.75))] for r, z in LINE[:-2]], DARK, False, fix=True)
for r in (64, 76, 87):
    z = level(LINE, r)
    span.tube([(0, -r, -6), (0, -r, z - 2.4), (0, -r, z - 1.2)], [1.1, .8, 1.3], 8, WHITE)
# Hoops of light over the road, leaning the way one travels.
for r in (59, 67.5, 76, 84.5):
    z = level(LINE, r)
    hoop = [(math.cos(PI * t / 14) * 4.0, -r + 1.6 * math.sin(PI * t / 14), z - .6 + math.sin(PI * t / 14) ** .8 * 6.2) for t in range(15)]
    span.tube(hoop, [.34 - .16 * math.sin(PI * t / 14) for t in range(15)], 6, WHITE)
    span.tube([(x * .945, y - .02, (q - z) * .955 + z) for x, y, q in hoop], .08, 4, CYAN)
W.add("span", span, angle=40)
for s in (-1, 1):
    for i in range(5):
        wall(57.5 + i * 8.0, 0, .5, 3.6, 8.1, y=1.9, see=True, side=s * 3.45)

RAMP = -38
ramp = Part()
ramp.m = at(0, 0, 0, GATE - math.radians(RAMP))
along(ramp, -4.6, 4.6, DECK2, SLOPE)
W.add("walk-ramp", ramp, walk=True, ao=.4)
slip = Part()
slip.m = ramp.m.copy()
for s in (-1, 1):
    beam_of(slip, SLOPE[1:], *sorted((s * 4.55, s * 5.05)), -1.6, .3, STEEL, ends=True)
    slip.box((s * 4.8, -55.0, 4.4), (.5, .5, 1.6), SIGNAL, .06)
    slip.box((s * 4.8, -55.0, 5.25), (.3, .3, .2), AMBER)
for i in range(5):
    r = 56 + i * 1.7
    slip.box((0, -r, level(SLOPE, r) + .02), (8.6, .16, .05), SIGNAL if i % 2 else CHROME, rot=(.31, 0, 0))
W.add("slip", slip, angle=40)

# ---- railing round the rim, open at the bridge and the ramp
rail = Part()
for d0, d1 in ((4.2, 316.4), (327.2, 355.8)):
    n = max(2, int((d1 - d0) / 5))
    ds = [d0 + (d1 - d0) * i / n for i in range(n + 1)]
    pts = [(spot(53.5, d)[0], -spot(53.5, d)[1]) for d in ds]
    rail.tube([(x, y, DECK_Y + 1.08) for x, y in pts], .06, 5, CHROME)
    rail.tube([(x, y, DECK_Y + .62) for x, y in pts], .025, 4, CHROME)
    rail.grid([[(x, y, DECK_Y + h) for x, y in pts] for h in (.10, .16)], CYAN, False)
    for d in ds:
        rail.m = stand(53.5, d)
        rail.box((0, 0, .54), (.12, .20, 1.08), WHITE)
    rail.m = Matrix.Identity(4)
W.add("rail", rail, solid=False, ao=0)

# ---- light in the floor: a runway from the bridge, and spokes to the robots
PADS = (115, -115)
lines = Part()
off = lambda x, r: math.degrees(math.asin(x / r))  # the angle that lies x metres beside the axis
for s in (-1, 1):
    strip(lines, 53, s * off(2.45, 53), 35.6, s * off(2.45, 35.6), .16, CYAN)
    strip(lines, 25, s * off(2.45, 25), 6.6, s * off(2.45, 6.6), .16, CYAN)
    for i in range(6):
        # Arrow heads that point into the city.
        r = 23.5 - i * 2.9
        strip(lines, r, 0, r + 1.5, s * off(1.5, r + 1.5), .42, BLUE)
for i in range(1, 36):
    ring_strip(lines, 31.2, .14, i * 10 - 2.6, i * 10 + 2.6, CHROME)
for r in (27.3, 34.7):
    ring_strip(lines, r, .10, 6, 354, CHROME)
# The emblem in the middle: a pet's paw within a ring.
ring_strip(lines, 6.2, .22, 0, 360, CYAN)
ring_strip(lines, 5.5, .07, 0, 360, BLUE)


def blot(x, y, rx, ry, turn=0.0):
    """x across and y away from someone arriving over the bridge."""
    g = Matrix.Rotation(GATE + PI, 3, "Z")
    vs = []
    for i in range(20):
        u, v = math.cos(TAU * i / 20) * rx, math.sin(TAU * i / 20) * ry
        vs.append(lines.v(*(g @ Vector((x + u * math.cos(turn) - v * math.sin(turn), -(y + u * math.sin(turn) + v * math.cos(turn)), PAINT)))))
    face_up(lines.faces([tuple(vs)], CYAN, False, fix=False))


# Seen by someone walking in, the toes are the far side.
blot(0, -1.35, 2.15, 1.65)
for x, y, t in ((-2.75, .95, .5), (-1.05, 2.45, .15), (1.05, 2.45, -.15), (2.75, .95, -.5)):
    blot(x, y, .78, 1.08, t)
for d in PADS:
    x, z, _ = spot(16, d)
    ring_strip(lines, 6.9, .20, 0, 360, AMBER, about=(x, z))
W.add("lines", lines, solid=False, ao=0)

# ---- where the robots stand: a low launch pad, and a cradle behind it
pads = Part()
for d, hue in zip(PADS, (PINK, CYAN)):
    x, z, _ = spot(16, d)
    pads.m = at(x, DECK_Y, z, GATE)
    pads.lathe([(6.2, 0), (6.0, .16), (5.2, .16)], 40, STEEL, smooth_=False)
    pads.lathe([(5.2, .16), (4.9, .16)], 40, hue, smooth_=False)
    pads.lathe([(4.9, .16), (2.0, .16), (0, .16)], 40, DARK, smooth_=False)
    for i in range(12):
        t = TAU * (i + .5) / 12
        pads.box((math.cos(t) * 5.6, math.sin(t) * 5.6, .175), (.9, .34, .03), SIGNAL, rot=(0, 0, t + PI / 2 + .5))
    # Two ribs that curve up behind the robot and hold lamps on it.
    for s in (-1, 1):
        rib = [(s * 7.6, 6.4, 0), (s * 8.2, 7.0, 5), (s * 8.0, 7.2, 11), (s * 6.9, 6.8, 16.5), (s * 5.2, 6.0, 20.5)]
        pads.tube(rib, [.95, .8, .68, .52, .30], 8, WHITE)
        pads.tube([(q[0] - s * .62 * k, q[1] - .55 * k, q[2]) for q, k in zip(rib, (1.2, 1.05, .95, .8, .5))], .10, 4, hue)
        for h, reach in ((6.5, 2.2), (12.5, 2.4)):
            pads.box((s * (8.0 - reach / 2), 6.6, h), (reach, .42, .36), STEEL, .06)
            pads.box((s * (8.0 - reach), 6.2, h), (.5, .9, .8), SIGNAL, .08)
            pads.box((s * (7.9 - reach), 5.72, h), (.34, .06, .5), hue)
        pads.box((s * 7.6, 6.4, .45), (2.2, 2.2, .9), STEEL, .25)
        q = pads.m @ Vector((s * 7.6, 6.4, 0))
        W.wall(q.x, DECK_Y, -q.y, 2.0, 18, 2.0, GATE, see=True)
W.add("pads", pads, angle=40)
W.extras["robots"] = [[*[round(v, 3) for v in spot(16, d)[:2]], round(GATE, 4)] for d in PADS]

# ---------------------------------------------------------------- the towers
solid = []
for name, (r, deg, foot, high) in dict(spire=(44.5, 180, 8.2, 40), twist=(45.2, 156, 6.6, 40), blades=(45.2, -156, 6.8, 40), drum=(45.0, 131, 6.6, 40), tubes=(45.0, -131, 6.9, 40),
                                       wheel=(45.4, 105, 6.6, 8), steps=(45.2, -105, 6.8, 40), bud=(45.0, 79, 6.6, 40), terraces=(45.0, -79, 6.9, 38)).items():
    p = Part()
    p.m = stand(r, deg)
    tower_shapes.TOWERS[name](p)
    W.add("tower-" + name, p, angle=38)
    wall(r, deg, foot * 2, high, foot * 2, round_=True)
    x, z, _ = spot(r, deg)
    solid.append([round(x, 2), round(z, 2), foot])

# The spire's rings turn, so they are parts of their own.
STAR = 73.6
sx, sz, _ = spot(44.5, 180)
for i, (r, w, mat) in enumerate(((4.6, .30, SNOW), (6.2, .24, CHROME), (7.9, .34, SNOW))):
    q = Part()
    q.m = Matrix.Translation((sx, -sz, DECK_Y + STAR))
    for half, m2, rad in ((0, mat, w), (w * 1.02, CYAN, .07)):
        q.tube([(math.cos(TAU * k / 48) * (r - half), math.sin(TAU * k / 48) * (r - half), 0) for k in range(49)], rad, 4 if half else 6, m2, caps=False)
    for k in range(3):
        q.ball((math.cos(TAU * k / 3) * r, math.sin(TAU * k / 3) * r, 0), w * 2.1, CYAN if k else AMBER, 1)
    W.add(f"orbit-{i}", q, pivot=(sx, DECK_Y + STAR, sz), solid=False, ao=0)

# Enclosed walks between the towers.
walks = Part()
for (r0, d0), (r1, d1), y in (((45.2, 156), (45, 131), 24), ((45.2, -156), (45, -131), 28), ((45.0, 131), (45.4, 105), 16), ((45, -131), (45.2, -105), 20)):
    (x0, z0, _), (x1, z1, _) = spot(r0, d0), spot(r1, d1)
    a, b = Vector((x0, -z0, DECK_Y + y)), Vector((x1, -z1, DECK_Y + y))
    d = (b - a).normalized()
    a, b, n = a + d * 4.4, b - d * 4.4, 6
    pts = [a + (b - a) * i / n + Vector((0, 0, .9 * math.sin(PI * i / n))) for i in range(n + 1)]
    walks.mapping = lambda q, _n, a=a, d=d: ((q - a).dot(d), q.z * 1.6)
    walks.tube(pts, 1.25, 8, ICE, caps=False)
    walks.mapping = None
    for q in pts:
        walks.tube([q - d * .16, q + d * .16], 1.42, 8, SNOW)
    walks.tube([q - Vector((0, 0, 1.4)) for q in pts], .16, 4, CYAN)
W.add("walks", walks, solid=False, ao=.2)

# ---------------------------------------------------------------- the sky rail outside the towers, over the water
TRACK, TRACK_Y, D0, D1 = 58.6, 11.5, 40, 316
track = Part()
n, rows = 60, []
for i in range(n + 1):
    x, z, a = spot(TRACK, D0 + (D1 - D0) * i / n)
    out = Vector((math.sin(a), -math.cos(a), 0))
    rows.append([Vector((x, -z, TRACK_Y)) + out * u + Vector((0, 0, v)) for u, v in ((-.55, -.55), (.55, -.55), (.7, 0), (.45, .35), (-.45, .35), (-.7, 0))])
track.grid(rows, WHITE, False, wrap=True, fix=True)
for j, k in ((2, 5), (5, 2)):
    track.grid([[r[j] + (r[j] - r[k]) * .015 + Vector((0, 0, h)) for r in rows] for h in (-.10, .02)], CYAN, False)
for i in range(0, n + 1, 5):
    x, z, a = spot(TRACK, D0 + (D1 - D0) * i / n)
    track.m = at(x, 0, z, a)
    track.tube([(0, 0, -9), (0, 0, 3), (0, 0, 8.6), (0, 0, TRACK_Y - .6)], [1.0, .75, .5, .95], 8, WHITE)
    track.lathe([(.80, 1.6), (.92, 1.75), (.80, 1.9)], 10, CYAN, smooth_=False)
# A stop at either end of the line, with a lift shaft beside it.
for d in (D0 + 4, D1 - 4):
    track.m = stand(TRACK, d, 0)
    track.box((0, 2.6, TRACK_Y - .4), (13, 3.2, .4), STEEL, .08)
    track.box((0, 2.6, TRACK_Y - .12), (13, 3.3, .14), DECK2)
    track.box((0, 4.1, TRACK_Y + .5), (13, .08, .9), CHROME)
    for x in (-5.4, 0, 5.4):
        track.tube([(x, 3.9, TRACK_Y), (x, 3.6, TRACK_Y + 3.0), (x, .4, TRACK_Y + 3.9)], [.16, .14, .08], 5, WHITE)
    for lift, xs in ((0, (-6.6, 6.6)), (-.12, (6.6, -6.6))):
        track.grid([[(x, y, z + lift) for x in xs] for y, z in ((4.3, TRACK_Y + 2.9), (2.2, TRACK_Y + 3.75), (-.8, TRACK_Y + 4.0))], SNOW, False)
    track.box((0, -.82, TRACK_Y + 3.95), (13.2, .12, .12), AMBER)
    track.box((0, 4.9, TRACK_Y / 2 + 1.4), (2.4, 2.0, TRACK_Y + .4), WHITE, .1)
track.m = Matrix.Identity(4)
W.add("track", track, solid=False, ao=0)
W.extras["track"] = dict(r=TRACK, y=TRACK_Y + .4, start=D0 + 6, end=D1 - 6)

for label, nose in (("train-nose", True), ("train-car", False)):
    t = Part()
    L = 5.6

    def hoop(y, k=1.0, drop=0.0):
        return [(x * k, y, .12 + z * (1 - .55 * (1 - k)) - drop) for x, z in ((-1.0, .0), (-1.22, .55), (-1.18, 1.55), (-.85, 2.15), (0, 2.35), (.85, 2.15), (1.18, 1.55), (1.22, .55), (1.0, .0), (0, -.15))]
    rows = [hoop(-L / 2 - 1.9, .16, -.28), hoop(-L / 2 - 1.5, .55), hoop(-L / 2 - .7, .86), hoop(-L / 2 + .3)] if nose else [hoop(-L / 2 + .1, .97)]
    rows += [hoop(0), hoop(L / 2 - .1, .97)]
    for f in t.grid(rows, SNOW, True, wrap=True, fix=True):
        c = f.calc_center_median()
        if .75 < c.z < 1.75 and abs(c.x) > .6 and c.y > -L / 2 - .5 or nose and c.y < -L / 2 - .3 and c.z > 1.0:
            f.material_index = NIGHT
    for y in ((L / 2 - .1,) if nose else (-L / 2 + .1, L / 2 - .1)):
        t.faces([tuple(t.v(*q) for q in hoop(y, .97))], STEEL, False)
    for s in (-1, 1):
        t.tube([(s * 1.235, -L / 2 + .3, .62), (s * 1.235, L / 2 - .2, .62)], .06, 4, PINK)
        if nose:
            t.box((s * .42, -L / 2 - 1.62, .66), (.3, .2, .12), AMBER)
    W.add(label, t, solid=False, ao=0, angle=50)

# A little craft that flies along the lanes over the city.
pod = Part()
pod.ball((0, 0, 0), 1.0, SNOW, 2, (1.0, 1.75, .52))
pod.ball((0, -.35, .26), .78, NIGHT, 2, (.9, 1.35, .62))
for s in (-1, 1):
    pod.tube([(s * .8, .4, 0), (s * 1.35, .75, .05)], [.2, .12], 6, SNOW)
    pod.ball((s * 1.42, .8, .05), .34, STEEL, 1, (1, 1.4, .7))
    pod.ball((s * 1.42, 1.28, .05), .2, PINK, 1)
    pod.box((s * .5, -1.62, -.04), (.28, .16, .1), AMBER)
pod.box((0, 1.7, .02), (.9, .1, .08), PINK)
W.add("pod", pod, solid=False, ao=0)

# ---------------------------------------------------------------- the gate at the end of the bridge
gate = Part()
gate.m = stand(50.6, 0, turn=PI)
for s in (-1, 1):
    leg = [(s * 5.4, 0, 0), (s * 5.9, 0, 4), (s * 5.5, 0, 8.4), (s * 3.9, 0, 11.6), (s * 1.4, 0, 12.9), (0, 0, 13.1)]
    gate.tube(leg, [1.05, .9, .72, .6, .55, .55], 8, WHITE)
    for y in (-.5, .5):
        gate.tube([(x * .87, y, z * .95) for x, _, z in leg], .09, 4, CYAN)
    gate.box((s * 5.4, 0, .5), (2.8, 2.8, 1.0), STEEL, .3)
    wall(50.6, 0, 2.4, 8, 2.4, side=s * 5.5)
    x, z, a = spot(50.6, 0)
    solid.append([round(x + math.cos(a) * 5.5 * s, 2), round(z - math.sin(a) * 5.5 * s, 2), 1.2])
gate.box((0, 0, 10.3), (8.4, .34, 2.1), STEEL, .1)
W.add("gate", gate)

# ---------------------------------------------------------------- the car port: three bays by the ring road
port = Part()
BAYS = (20, 31, 42)
for d in BAYS:
    port.m = stand(40.2, d)
    port.box((0, 0, .03), (3.6, 6.4, .06), DARK)
    for x, y, w, l in ((-1.85, 0, .12, 6.6), (1.85, 0, .12, 6.6), (0, 3.25, 3.8, .12)):
        port.box((x, y, .07), (w, l, .05), CYAN)
    for s in (-1, 1):
        port.tube([(s * 2.5, 3.9, 0), (s * 2.5, 3.6, 2.6), (s * 1.5, 1.6, 3.5), (0, -1.0, 3.8)], [.24, .2, .16, .08], 6, WHITE)
    port.grid([[(-2.7, 3.9, 2.75), (2.7, 3.9, 2.75)], [(-2.5, 1.4, 3.65), (2.5, 1.4, 3.65)], [(-1.5, -1.3, 3.9), (1.5, -1.3, 3.9)]], ICE, False)
    port.box((0, 4.0, .8), (1.0, .5, 1.6), SNOW, .12)
    port.box((0, 3.72, 1.15), (.6, .05, .5), LIME)
    wall(40.2, d, 5.4, 2.4, .7, out=3.9)
W.add("carport", port)
W.extras["cars"] = [[*[round(v, 3) for v in spot(40.2, d)[:2]], round(spot(40.2, d)[2] + PI, 4)] for d in BAYS]

# ---------------------------------------------------------------- a dome of green across from the cars, kiosks, street things
dome = Part()
dome.m = stand(44, -57)
dome.lathe([(5.2, 0), (5.2, .7), (4.8, .8), (4.8, .5)], 24, SNOW, smooth_=False)
dome.lathe([(4.8, .52), (0, .52)], 12, GREEN, smooth_=False)
for k in range(8):
    a = TAU * k / 8
    dome.tube([(math.cos(a) * 5.0 * math.cos(t), math.sin(a) * 5.0 * math.cos(t), .7 + 5.4 * math.sin(t)) for t in (0, .35, .7, 1.05, 1.35, PI / 2)], .12, 5, SNOW)
for t in (.42, .9):
    dome.tube([(math.cos(TAU * i / 24) * 5.0 * math.cos(t), math.sin(TAU * i / 24) * 5.0 * math.cos(t), .7 + 5.4 * math.sin(t)) for i in range(25)], .08, 4, LIME if t < .5 else SNOW, caps=False)
puffs(dome, [(1.8, .6, .5), (-1.6, 1.3, .5), (.2, -1.9, .5), (-2.4, -1.2, .5), (2.5, -1.6, .5), (.3, 2.6, .5)], .9, (GREEN, LEAF), 77)
dome.tube([(0, 0, .5), (.1, 0, 2.2)], [.26, .16], 6, SOIL)
puffs(dome, [(0, 0, 2.2), (.8, .3, 1.9), (-.7, -.3, 1.9)], 1.1, (GREEN, LEAF), 78)
W.add("dome", dome)
wall(44, -57, 10.6, 5, 10.6, round_=True)
solid.append([round(spot(44, -57)[0], 2), round(spot(44, -57)[1], 2), 5.2])

kiosk = Part()
kiosk.lathe([(1.5, 0), (1.65, .3), (1.65, 1.0), (1.5, 1.05)], 12, SNOW, smooth_=False)
kiosk.lathe([(1.35, 1.05), (1.35, 2.5)], 12, NIGHT)
kiosk.lathe([(1.4, 2.45), (2.3, 2.65), (2.35, 2.8), (1.2, 3.3), (0, 3.45)], 12, SNOW, smooth_=False)
kiosk.lathe([(2.36, 2.66), (2.42, 2.72), (2.36, 2.79)], 12, PINK, smooth_=False)
kiosk.box((0, -1.6, 1.2), (2.0, .7, .12), STEEL, .03)
kiosk.ball((0, 0, 3.9), .42, AMBER, 1)
lamp = Part()
lamp.tube([(0, 0, 0), (0, .02, 2.4), (0, -.1, 4.0), (0, -.65, 4.7), (0, -1.35, 4.85)], [.12, .09, .075, .06, .05], 6, SNOW)
lamp.box((0, -1.25, 4.77), (.22, .8, .05), CYAN)
lamp.lathe([(.22, 0), (.22, .25), (.12, .4)], 8, STEEL)
bench = Part()
bench.tube([(-.95, 0, .42), (.95, 0, .42)], .20, 6, SNOW, flat=.45)
for x in (-.65, .65):
    bench.box((x, 0, .2), (.12, .3, .4), STEEL)
bench.box((0, 0, .30), (1.6, .06, .05), CYAN)
planter = Part()
planter.lathe([(.75, 0), (1.05, .55), (1.0, .62), (.9, .5), (0, .5)], 10, SNOW, smooth_=False)
puffs(planter, [(0, 0, .45), (.4, .2, .4), (-.35, .25, .4), (.05, -.4, .4)], .42, (GREEN, LEAF), 91)
for label, part in (("kiosk", kiosk), ("lamp", lamp), ("bench", bench), ("planter", planter)):
    W.proto(label, part, ao=.3)


def put(label, r, deg, box, turn=0.0):
    x, z, a = spot(r, deg)
    W.put(label, x, DECK_Y, z, a + PI + turn)
    W.wall(x, DECK_Y, z, *box, a + PI + turn, round_=box[0] == box[2], see=True)


for d in (9.5, 53, 66, 92, 118, 143.5, 168, -168, -143.5, -118, -92, -68, -24, -10):
    put("lamp", 37.4, d, (.4, 4, .4))
for d in (13, -15, -30, 60):
    put("planter", 38.5, d, (1.9, 1, 1.9))
for d in (92, 118, 143.5, 168, -168, -143.5, -118, -92):
    put("planter", 39.6, d, (1.9, 1, 1.9))
    put("bench", 38.1, d + 2.6, (1.9, .6, .5))
for d in (-26, 62, -19):
    put("bench", 50.6, d, (1.9, .6, .5), PI)
for d in (55, -22, 64):
    put("kiosk", 43.5, d, (3.3, 3.2, 3.3))
W.extras["trees"] = []
for k, (kind, r, d) in enumerate((("pink-tree", 47.5, 12), ("pink-tree", 47.5, -13), ("green-tree", 48, -31), ("pink-tree", 48, 51), ("green-tree", 49.5, 60), ("green-tree", 48.5, -68), ("pink-tree", 49.5, 92),
                                  ("green-tree", 49.5, 118), ("green-tree", 49.5, -92), ("pink-tree", 49.5, -118), ("pink-tree", 49.5, 143.5), ("green-tree", 49.5, -143.5))):
    x, z, _ = spot(r, d)
    W.extras["trees"].append([kind, round(x, 2), DECK_Y, round(z, 2), k * 1.3, round(.62 + .1 * (k % 3), 2)])
    W.wall(x, DECK_Y, z, .7, 3, .7, 0, True, True)

x, z, a = spot(45.2, -105)
W.extras.update(solid=solid, gate=round(GATE, 5), deck=DECK_Y, star=[round(sx, 3), DECK_Y + STAR, round(sz, 3)],
                screen=[round(x, 3), round(z, 3), round(a + PI, 5)], links=[], nodes={}, places={}, spawn=[0, 0])

out = out_dir()
W.export(out)
# Thin things, the hoops over the bridge above all, must stay whole: thinned out they fall into loose triangles.
far_copy(W, "future-far", {"tower-": .5, "hull": .5, "walk-deck": .5, "walk-bridge": 1, "span": 1, "walks": .5, "track": .7, "gate": 1, "pads": .6}, out)
print("GATE", GATE, "LAND", LAND_R)
