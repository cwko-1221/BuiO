"""The nine towers of the Future City, each with a figure of its own. city.py lends the palette and the drawing helpers.

A tower is drawn about its own foot: x right, -y towards the middle of the city, z up, in metres above the deck.
"""
import math

import bmesh
from mathutils import Matrix, Vector

PI, TAU = math.pi, math.tau


def lend(colours, **tools):
    globals().update(colours)
    globals().update(tools)


def wrapped(p, r, pitch, lift=0.0):
    """Measure a turned surface round its girth, a whole number of `pitch` metres so that no seam shows."""
    girth = max(1, round(TAU * r / pitch)) * pitch
    p.mapping = lambda q, n: (math.atan2(q.y, q.x) / TAU * girth, q.z - lift) if abs(n.z) < .8 else (q.x, q.y)
    p.mapping.turn = girth


def podium(p, outline, h=1.2):
    grown = lambda k: [(x * k, y * k) for x, y in outline]
    slab(p, grown(1.02), 0, .25, STEEL)
    slab(p, outline, .25, h, WHITE, DECK2)
    slab(p, grown(1.006), h * .62, h * .62 + .09, CYAN)


def door(p, y, hue, w=3.0, h=3.2):
    """The way in, on the front."""
    p.box((0, y - .12, h / 2 + .1), (w + .5, .5, h + .4), STEEL, .08)
    p.box((0, y - .4, h / 2), (w, .1, h), NIGHT)
    p.box((0, y - .46, h + .22), (w + .5, .08, .12), hue)
    p.box((0, y - 1.0, h + .42), (w + 1.6, 1.9, .16), WHITE, .05)


def twist(p):
    """A square tower that turns a quarter on the way up."""
    H = 58.0

    def section(z):
        t = max(0, z - 5) / (H - 5)
        k, a = 6.9 * (1 - .24 * t), math.radians(82) * t
        return [(math.cos(a + PI / 4 + PI / 2 * i - PI) * k, math.sin(a + PI / 4 + PI / 2 * i - PI) * k) for i in range(4)]

    podium(p, square(12.6, 12.6, 2.4))
    zs = [1.2] + [5 + (H - 5) * i / 18 for i in range(19)]
    shell(p, section, zs, lambda k: GLASS if k % 2 else ICE)
    for k in range(4):
        fin = [(*[c * 1.02 for c in section(z)[k]], z) for z in zs]
        p.tube(fin, .34, 5, WHITE)
        p.tube([(x * 1.04, y * 1.04, z) for x, y, z in fin], .08, 3, CYAN, caps=False)
    for z in (5, 24, 42):
        slab(p, [(x * 1.07, y * 1.07) for x, y in section(z)], z - .25, z + .35, SNOW)
    top = section(H)
    slab(p, [(x * 1.05, y * 1.05) for x, y in top], H, H + .9, WHITE)
    for x, y in top:
        p.tube([(x * .98, y * .98, H + .8), (x * .55, y * .55, H + 7)], [.28, .08], 5, WHITE)
    p.ball((0, 0, H + 4), 1.15, CYAN, 2)
    door(p, -5.0, CYAN)


def drum(p):
    """Round, with a ribbon of light climbing it."""
    H, R = 42.0, 5.4
    podium(p, ngon(16, 6.6, PI / 16), 1.0)
    wrapped(p, R, 8)
    p.lathe([(R, 1.0), (R, 14), (R, 28), (R, H)], 24, GLASS)
    p.lathe([(R * .72, H + 1.0), (R * .70, H + 5)], 20, ICE)
    p.mapping = None
    for z in (1.0, 9, 17, 25, 33, H):
        p.lathe([(R - .1, z - .3), (R + .42, z - .18), (R + .42, z + .18), (R - .1, z + .3)], 24, SNOW, smooth_=False)
    p.lathe([(R + .4, H + .3), (R + .2, H + 1.0), (0, H + 1.0)], 24, WHITE)
    p.lathe([(R * .78, H + 5), (R * .80, H + 5.4), (R * .5, H + 6.6), (.5, H + 7.2), (0, H + 7.2)], 20, WHITE)
    helix = [(math.cos(TAU * 2.35 * i / 64 - 1.2) * (R + .34), math.sin(TAU * 2.35 * i / 64 - 1.2) * (R + .34), 2 + (H - 3.5) * i / 64) for i in range(65)]
    p.tube(helix, .26, 5, WHITE)
    p.tube([(x * 1.045, y * 1.045, z) for x, y, z in helix], .12, 4, PINK)
    p.tube([(0, 0, H + 7), (0, 0, H + 13)], [.16, .03], 5, CHROME)
    p.ball((0, 0, H + 13), .3, PINK, 1)
    door(p, -R, PINK)


def terraces(p):
    """Discs of garden, each a little off the one below."""
    podium(p, ngon(18, 6.9), 1.0)
    z = 1.0
    for i, (r, dx, dy, h) in enumerate(((5.6, 0, 0, 6), (6.1, .9, .3, 5), (5.5, -.8, .5, 5), (5.8, .5, -.5, 5), (4.9, -.5, .2, 5), (4.3, .4, .3, 5), (3.4, 0, 0, 4))):
        keep = p.m.copy()
        p.m = p.m @ Matrix.Translation((dx, dy, 0))
        wrapped(p, r - 1.1, 4)
        p.lathe([(r - 1.1, z), (r - 1.1, z + h - .55)], 18, ICE if i % 2 else GLASS)
        p.mapping = None
        p.lathe([(r - 1.1, z + h - .9), (r, z + h - .62), (r + .12, z + h - .1), (r, z + h + .16), (r - .35, z + h + .16), (r - .4, z + h), (0, z + h)], 20, SNOW, smooth_=False)
        p.lathe([(r + .06, z + h - .5), (r + .14, z + h - .42), (r + .14, z + h - .34), (r + .06, z + h - .26)], 20, LIME, smooth_=False)
        n = int(r * 2.1)
        puffs(p, [(math.cos(TAU * k / n + i) * (r - .75), math.sin(TAU * k / n + i) * (r - .75), z + h) for k in range(n)], .52, (GREEN, LEAF), 10 + i)
        z += h
        p.m = keep
    puffs(p, [(0, 0, z + .2), (1.3, .4, z), (-1.0, .9, z), (.2, -1.2, z)], 1.15, (GREEN, LEAF), 5)
    door(p, -4.7, LIME)


def blades(p):
    """Two shells, one taller, with light between them."""
    podium(p, square(13, 9.4, 2))
    for s, H, mat in ((-1, 66.0, GLASS), (1, 54.0, NIGHT)):
        def section(z, s=s, H=H):
            k = math.sqrt(max(.02, 1 - max(0.0, (z - 1.2) / (H - 1.2)) ** 2.6))
            return [(s * (.55 + math.cos(a) * 4.6 * (.55 + .45 * k)), math.sin(a) * 4.1 * k) for a in (-PI / 2 + PI * i / 6 for i in range(7))]
        zs = [1.2 + (H - 1.2) * (i / 12) ** .85 for i in range(13)]
        shell(p, section, zs, lambda k, mat=mat: WHITE if k == 6 else mat)
        for k in (0, 6):
            p.tube([(*section(z)[k], z) for z in zs], .26, 5, WHITE)
        p.tube([(*[c * 1.03 for c in section(z)[3]], z) for z in zs], .20, 4, WHITE)
    p.box((0, 0, 27), (.30, 5.6, 51), BLUE)
    for z in range(8, 50, 7):
        p.box((0, 0, z), (1.3, 7.2, .4), STEEL)
    door(p, -4.2, BLUE)


def wheel(p):
    """A ring one can look through."""
    R, r, up, n, m = 11.2, 2.75, 16.2, 44, 10
    podium(p, square(13, 9, 2), 1.3)
    p.box((0, 0, 2.6), (9.2, 6.4, 3.0), WHITE, .7)
    point = lambda i, k, rr=r: (math.cos(TAU * i / n) * (R + math.cos(TAU * k / m) * rr), math.sin(TAU * k / m) * rr * 1.05, up + math.sin(TAU * i / n) * (R + math.cos(TAU * k / m) * rr))
    vs = [[p.v(*point(i, k)) for k in range(m)] for i in range(n)]
    for i in range(n):
        for k in range(m):
            ai, ak = TAU * (i + .5) / n, TAU * (k + .5) / m

            def lap(q, _n, ai=ai, ak=ak):
                a, d = math.atan2(q.z - up, q.x), math.atan2(q.y, math.hypot(q.x, q.z - up) - R)
                turn = lambda v, about: about + math.atan2(math.sin(v - about), math.cos(v - about))
                return turn(d, ak) / TAU * 16, turn(a, ai) / TAU * 72
            p.mapping = lap
            p.faces([(vs[i][k], vs[(i + 1) % n][k], vs[(i + 1) % n][(k + 1) % m], vs[i][(k + 1) % m])], WHITE if k in (2, 7) else GLASS, False, fix=False)
    p.mapping = None
    bmesh.ops.recalc_face_normals(p.bm, faces=list({f for row in vs for v in row for f in v.link_faces}))
    for i in range(0, n, 2):
        p.tube([point(i, k, r + .16) for k in range(m + 1)], .17, 4, SNOW, caps=False)
    p.tube([(math.cos(TAU * i / n) * (R - r - .1), 0, up + math.sin(TAU * i / n) * (R - r - .1)) for i in range(n + 1)], .16, 4, AMBER, caps=False)
    door(p, -3.2, AMBER)


def bud(p):
    """A tall bud in a net."""
    H = 44.0
    radius = lambda z: max(.3, 6.1 * max(0, math.sin(PI * min(1, .18 + .82 * z / H))) ** .62)
    podium(p, ngon(16, 6.6), 1.0)
    zs = [1.0 + (H - 1.0) * i / 14 for i in range(15)]
    wrapped(p, 5.1, 8)
    p.lathe([(radius(z), z) for z in zs], 22, ICE)
    p.mapping = None
    for s in (-1, 1):
        for k in range(7):
            p.tube([(math.cos(TAU * k / 7 + s * z / H * 2.5) * (radius(z) + .1), math.sin(TAU * k / 7 + s * z / H * 2.5) * (radius(z) + .1), z) for z in zs], .17, 4, SNOW, caps=False)
    for z in (12, 26):
        p.lathe([(radius(z) + .06, z - .14), (radius(z) + .34, z), (radius(z) + .06, z + .14)], 22, CYAN, smooth_=False)
    p.tube([(0, 0, H - 1), (0, 0, H + 7)], [.4, .05], 6, WHITE)
    door(p, -5.0, CYAN)


def tubes(p):
    """Three hexagonal shafts of falling height."""
    podium(p, ngon(18, 6.9), 1.1)
    for k, (H, hue) in enumerate(((54, CYAN), (45, PINK), (36, AMBER))):
        a = TAU * k / 3 + .55
        cx, cy = math.cos(a) * 3.0, math.sin(a) * 3.0
        out = lambda q: [(cx + x * q, cy + y * q) for x, y in ngon(6, 2.95, a)]
        shell(p, lambda z, o=out(1): o, [1.1, 12, 24, H], GLASS if k != 1 else NIGHT)
        for x, y in out(1):
            p.box((x, y, (H + 1.1) / 2), (.26, .26, H - 1.1), SNOW)
        slab(p, out(1.12), H, H + 1.0, WHITE, inset=.12)
        slab(p, out(1.03), H - 1.3, H - .9, hue)
        p.tube([(cx, cy, H + 1), (cx, cy, H + 4.5)], [.5, .12], 6, STEEL)
        p.ball((cx, cy, H + 4.8), .42, hue, 1)
    for z in (11, 23):
        slab(p, ngon(9, 5.2, .2), z, z + .5, SNOW)
    door(p, -5.4, AMBER)


def steps(p):
    """Blocks stepping back, with gardens on the ledges and the big screen on the front."""
    podium(p, square(13, 12, 1.6))
    z = 1.2
    for i, (w, d, h, dx) in enumerate(((10.4, 9.6, 18, 0), (8.6, 8.2, 14, -.7), (6.4, 6.6, 12, -1.3), (4.0, 4.4, 7, -1.9))):
        out = [(x + dx, y + .5) for x, y in square(w, d, .7)]
        grown = lambda k: [(dx + (x - dx) * k, .5 + (y - .5) * k) for x, y in out]
        shell(p, lambda q, o=out: o, [z, z + h], lambda k: GLASS if k % 2 == 0 else WHITE)
        slab(p, grown(1.035), z + h - .2, z + h + .5, SNOW, DECK2)
        slab(p, grown(1.02), z + h - .55, z + h - .3, AMBER if i % 2 else CYAN)
        if i < 3:
            puffs(p, [(w * .42 + dx, y, z + h + .4) for y in (-2.2, 0, 2.2)], .7, (GREEN, LEAF), 30 + i)
        z += h
    p.tube([(-1.9, .5, z), (-1.9, .5, z + 9)], [.3, .04], 5, WHITE)
    p.box((0, -4.72, 13.6), (8.6, .5, 10.2), STEEL, .12)
    door(p, -4.3, CYAN)


def spire(p):
    """The heart of the city: three legs that meet, a lookout, and a star to be held in rings."""
    podium(p, ngon(18, 8.2), 1.3)
    ways = ((7.2, 1.0, 1.35), (5.6, 8, 1.2), (3.9, 17, 1.05), (2.5, 28, .9), (1.7, 40, .75), (1.25, 54, .6), (.9, 66, .35))
    for k in range(3):
        a = TAU * k / 3 - PI / 6
        p.tube([(math.cos(a) * q, math.sin(a) * q, z) for q, z, _ in ways], [w for *_, w in ways], 8, WHITE)
        p.tube([(math.cos(a) * (q + w * .98), math.sin(a) * (q + w * .98), z) for q, z, w in ways], .14, 4, CYAN)
    wrapped(p, 2.5, 8)
    p.lathe([(2.6, 1.3), (2.2, 14), (1.5, 30), (1.0, 46), (.7, 62)], 14, GLASS)
    p.mapping = None
    p.lathe([(1.6, 29.6), (5.4, 31.4), (6.6, 32.4), (6.7, 33.0)], 28, SNOW)
    wrapped(p, 6.4, 8, 33)
    p.lathe([(6.5, 33.0), (6.1, 36.6)], 28, ICE)
    p.mapping = None
    p.lathe([(6.4, 36.6), (6.5, 37.0), (4.2, 38.3), (1.2, 39.0)], 28, SNOW)
    p.lathe([(6.72, 32.5), (6.95, 32.7), (6.72, 32.9)], 28, CYAN, smooth_=False)
    p.tube([(0, 0, 60), (0, 0, 69.5)], [.8, .5], 8, STEEL)
    p.lathe([(.4, 69), (1.5, 70.2), (1.2, 70.5), (.2, 70.0)], 12, WHITE)
    p.ball((0, 0, 73.6), 2.1, CYAN, 3)
    door(p, -6.2, CYAN, 3.4, 3.6)


TOWERS = dict(twist=twist, drum=drum, terraces=terraces, blades=blades, wheel=wheel, bud=bud, tubes=tubes, steps=steps, spire=spire)
