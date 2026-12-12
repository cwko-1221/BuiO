"""blender -b --factory-startup -P olympus.py -- <out dir>

The Sky City: an Olympus of marble temples on floating rock above Moonbay Coast. orders.py holds the
classical vocabulary, olympus_land.py the rock, paths and bridges, olympus_textures.py the surfaces.
Trees and flowers are the town's own models, planted by the game at the spots listed in extras.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from orders import *  # noqa: E402,F403
from orders import (BLOCK, BLOCK2, BLUEM, BRONZE, GLOW, GOLD, P, PI, RED, ROOF, SAIL, TAU, TILE_B, TILE_D, TILE_G, TILE_R, TILE_S, TILE_W, W, WARM, WATER, WHITE, WOOD, WOOD2,  # noqa: E402
                    Matrix, Part, Vector, amphora, at, baluster, band, brazier, column, disc, entablature, fluted, gable_roof, local_wall, math, palmette, rays, rnd, round_band,
                    smooth, stand, stele, steps, steps_walk, up, waves)
from olympus_land import ISLES, PATHS, bridge, falls, height, island, near_path, ribbon, rim  # noqa: E402
from realm_kit import far_copy, out_dir  # noqa: E402


# ---------------------------------------------------------------- the temple mount
def terrace():
    """Walled platform of squared stone with a broad stair, under the great temple."""
    tx, tz, ty = 80, 59, 11.6
    hx, back, front, y0 = 12.5, -14.5, 13.0, 9.03
    z0, z1, mid, deep = 13.0, 19.4, (front + back) / 2, front - back
    floor = Part()
    floor.m = at(tx, 0, tz)
    up(floor.grid([[(-hx + 2 * hx * i / 10, -front + deep * j / 12, ty) for i in range(11)] for j in range(13)], BLOCK, False))
    ramp = Part()
    ramp.m = at(tx, 0, tz)
    up(ramp.grid([[(s * 4.6, y, z) for s in (-1, 1)] for y, z in ((-z0 + 1.2, ty + .012), (-z0 - .4, ty + .012), (-z1, y0), (-z1 - .8, y0 - .05))], WHITE))
    W.add("walk-terrace", floor, (tx, ty, tz), walk=True)
    W.add("walk-hidden-stair", ramp, (tx, ty, tz), walk=True, solid=False)
    p = Part()
    p.m = at(tx, 0, tz)
    p.box((0, -mid, (ty + 6.2) / 2 - .13), (2 * hx, deep, ty - 6.2 - .26), BLOCK)
    p.box((0, -mid, 9.15), (2 * hx + .5, deep + .5, .5), BLOCK2, .06)
    for s in (-1, 1):
        p.box((s * hx, -mid, ty - .12), (.7, deep + .7, .30), WHITE, .04)
        p.box((s * (hx + 4.6) / 2, -front, ty - .12), (hx - 4.6 + .7, .7, .30), WHITE, .04)
        for i in range(9):  # piers
            p.box((s * hx, -front + .8 + (deep - 1.6) * i / 8, (ty + 7) / 2), (.5, .8, ty - 7.2), BLOCK2, .04)
    p.box((0, -back, ty - .12), (2 * hx + .7, .7, .30), WHITE, .04)
    n = 18
    run = (z1 - z0) / n
    for i in range(n):
        y = y0 + (ty - y0) * (i + 1) / n
        p.box((0, -z1 + run * (i + .5) + .5, (y + 8.2) / 2 - .02), (9.2, run + 1.0, y - 8.2), WHITE if i % 3 else WARM, .012)
    for s in (-1, 1):  # stair cheeks with braziers on gilded blocks
        line = [(-z1 - .6, y0 + .8), (-z0 - .4, ty + .62), (-z0 + .9, ty + .62)]
        for a, b in zip(line, line[1:]):
            vs = [p.v(s * 5.1 + dx, yy, zz) for yy, zt in (a, b) for dx, zz in ((-.5, 8.2), (.5, 8.2), (.5, zt), (-.5, zt))]
            p.faces([tuple(vs[i] for i in q) for q in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0))], BLOCK, False)
        for yy, zz in ((-z1 - .55, y0 + .8), (-z0 + .25, ty + .62)):
            p.box((s * 5.1, yy, zz + .42), (1.15, 1.15, .84), WHITE, .04)
            p.box((s * 5.1, yy, zz + .90), (1.32, 1.32, .14), WARM, .03)
            for c, d in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p.ball((s * 5.1 + c * .58, yy + d * .58, zz + .45), .20, GOLD, 2, (.25 if c else 1, .25 if d else 1, 1))
            brazier(p, s * 5.1, yy, zz + .97, .85)
            W.wall(tx + s * 5.1, 8.6, tz - yy, 1.2, 4.5, 1.2, see=True)
    W.add("terrace", p, (tx, ty, tz), angle=30)
    q = Part()
    q.m = at(tx, 0, tz)
    e, f, b_ = hx - .15, -front + .15, -back - .15
    for a, b in (((-e, f), (-5.8, f)), ((5.8, f), (e, f)), ((-e, f), (-e, b_)), ((e, f), (e, b_)), ((-e, b_), (e, b_))):
        l, yaw = math.dist(a, b), math.atan2(b[1] - a[1], b[0] - a[0])
        c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        q.box((*c, ty + .07), (l + .3, .34, .14), WHITE, .02, (0, 0, yaw))
        q.box((*c, ty + .84), (l + .3, .36, .13), WHITE, .03, (0, 0, yaw))
        k = max(1, round(l / .42))
        for i in range(k + 1):
            x, y = a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k
            if i % 8 == 0 or i == k:
                q.box((x, y, ty + .48), (.36, .36, .96), WHITE, .03)
                q.ball((x, y, ty + 1.12), .19, WARM, 2)
            else:
                w = q.m @ Vector((x, y, ty + .12))
                W.put("baluster", w.x, w.z, -w.y)
    W.add("terrace-rail", q, (tx, ty, tz), angle=30)
    for s in (-1, 1):
        W.wall(tx + s * (hx - .1), ty - .2, tz + mid, .3, 1.2, deep, see=True)
        W.wall(tx + s * 9.1, ty - .2, tz + front - .1, 6.6, 1.2, .3, see=True)
    W.wall(tx, ty - .2, tz + back + .1, 2 * hx, 1.2, .3, see=True)


def great_temple():
    """Ionic temple of the sky, six columns by nine, with its doors open on a gilded sun."""
    cx, cz, y = 80, 57.2, 11.6
    w, d, h, f = 12.6, 18.4, 7.0, .9
    p = Part()
    p.m = at(cx, y, cz)
    steps(p, w + 1.6, d + 1.6)
    steps_walk("temple", cx, y, cz, 0, w + 1.6, d + 1.6)
    up(p.grid([[(-w / 2 - .5 + (w + 1) * i / 6, -d / 2 - .5 + (d + 1) * j / 9, f + .006) for i in range(7)] for j in range(10)], BLOCK2, False))
    for i in range(6):
        for s in (-1, 1):
            stand(p, "ionic", -w / 2 + w * i / 5, s * d / 2, f, 0, .52)
    for j in range(1, 8):
        for s in (-1, 1):
            stand(p, "ionic", s * w / 2, -d / 2 + d * j / 8, f, PI / 2, .52)
    iw, il = 7.4, 11.6
    fy, by = .4 - il / 2, .4 + il / 2  # front and back of the cella
    for s in (-1, 1):
        p.box((s * iw / 2, .4, f + h / 2), (.55, il, h), BLOCK)
        p.box((s * iw / 2, .4, f + .5), (.68, il + .12, 1.0), WHITE, .03)
        local_wall(p, s * iw / 2, .4, f, .6, 7, il, 0)
        wide = iw / 2 - 1.35 + .3
        p.box((s * (iw / 2 + 1.35) / 2, fy, f + h / 2), (wide, .55, h), BLOCK)
        local_wall(p, s * (iw / 2 + 1.35) / 2, fy, f, wide, 7, .6, 0)
        p.box((s * 1.50, fy - .06, f + 2.35), (.34, .74, 4.7), WHITE, .04)
        p.box((s * 1.27, fy + 1.02, f + 2.2), (.12, 1.5, 4.4), BRONZE, .02)  # door leaf, folded in
        for k in range(4):
            for u in (-.4, .4):
                p.ball((s * 1.20, fy + 1.02 + u, f + .7 + k * 1.05), .10, GOLD, 1, (.5, 1, 1))
    p.box((0, by, f + h / 2), (iw, .55, h), BLOCK)
    local_wall(p, 0, by, f, iw, 7, .6, 0)
    p.box((0, fy, f + 5.9), (2.9, .55, 2.2), BLOCK)
    p.box((0, fy - .08, f + 4.9), (3.9, .82, .42), WHITE, .05)
    band(p, (-1.9, fy - .5), (1.9, fy - .5), f + 5.15, f + 5.55, 0)
    p.box((0, 0, f + h - .08), (w, d, .16), WARM)
    for i in range(6):
        for j in range(10):  # coffers
            x, yy = -w / 2 + w * (i + .5) / 6, -d / 2 + d * (j + .5) / 10
            p.box((x, yy, f + h - .20), (1.45, 1.25, .10), BLUEM, .05)
            p.ball((x, yy, f + h - .26), .13, GOLD, 1, (1, 1, .5))
    top = entablature(p, w, d, f + h, 1.75, "ionic")
    gable_roof(p, w, d, top, 2.7, "sun")
    ay, az = by - 2.2, f + 2.75  # the sun-wheel on its altar
    p.box((0, ay, f + .3), (3.0, 2.0, .6), WHITE, .05)
    p.box((0, ay, f + .75), (2.3, 1.4, .4), WARM, .04)
    p.tube([(0, ay, f + .9), (0, ay, f + 1.4)], [.30, .16], 14, GOLD)
    p.ball((0, ay, az), .62, GLOW, 3)
    for r, t in ((1.0, .07), (1.55, .10)):
        p.tube([(math.cos(TAU * i / 40) * r, ay, az + math.sin(TAU * i / 40) * r) for i in range(41)], t, 8, GOLD, caps=False)
    for i in range(24):
        a, l = TAU * i / 24, 2.15 if i % 2 == 0 else 1.85
        p.tube([(math.cos(a) * .66, ay, az + math.sin(a) * .66), (math.cos(a) * l, ay, az + math.sin(a) * l)], [.06, .015], 5, GOLD)
    for s in (-1, 1):
        brazier(p, s * 2.4, ay - 1.0, f, .9)
        W.wall(cx + s * 2.4, y + f, cz - ay + 1.0, .9, 1.5, .9, round_=True, see=True)
    local_wall(p, 0, ay, f, 3.0, 4.2, 2.0, 0)
    W.extras["lights"] = [[cx, y + az, cz - ay + 1.4]]
    W.add("temple", p, (cx, y, cz), angle=32)


# ---------------------------------------------------------------- lesser buildings
def treasury(name, x, z, yaw, order):
    """Small votive temple: two columns between short walls."""
    y = height(x, z) - .05
    w, d, h, f = 4.2, 5.6, 3.9, .48
    p = Part()
    p.m = at(x, y, z, yaw)
    steps(p, w + .9, d + .9, 2, .24, .34)
    steps_walk(name, x, y, z, yaw, w + .9, d + .9, 2, .24, .34)
    for s in (-1, 1):
        p.box((s * w / 2, .3, f + h / 2), (.5, d - .4, h), BLOCK)
        local_wall(p, s * w / 2, .3, 0, .6, 4.4, d - .4, yaw)
        stand(p, "doric-small", s * .78, -d / 2 + .3, f, yaw, .31)
        p.box((s * 1.55, -.55, f + h / 2), (1.2, .4, h), BLOCK)
        for k in range(3):
            p.ball((s * .45, -.66, f + .6 + k * .85), .11, GOLD, 1, (1, .5, 1))
    local_wall(p, 0, -.55, 0, w, 4.4, .5, yaw)
    p.box((0, d / 2 - .2, f + h / 2), (w, .5, h), BLOCK)
    p.box((0, -.55, f + h - .5), (2.0, .4, 1.0), BLOCK)
    p.box((0, -.58, f + 1.45), (1.9, .12, 2.9), BRONZE, .02)
    p.box((0, 0, f + h - .06), (w, d, .12), WARM)
    gable_roof(p, w, d, entablature(p, w, d, f + h, 1.05, order), 1.25, "shield")
    W.add(name, p, (x, y, z), angle=32)


def propylaea():
    """Gateway across the path on the first island."""
    x, z, y = 80, 127.2, 7.0
    w, d, h = 9.6, 3.6, 5.2
    p = Part()
    p.m = at(x, y, z)
    for s in (-1, 1):
        p.box((s * 3.75, 0, .12), (3.2, d + 1.5, .55), WHITE, .04)
        for gx in (2.75, 4.8):
            for gy in (-1, 1):
                stand(p, "doric", s * gx, gy * d / 2, .38, 0, .42)
        p.box((s * 4.8, 0, .38 + h / 2), (.5, d - 1.2, h), BLOCK)
        W.wall(x + s * 4.8, y, z, .6, 5.5, d)
        p.box((s * 3.6, -d / 2 - 1.6, .45), (1.1, 1.1, .9), WHITE, .04)
        brazier(p, s * 3.6, -d / 2 - 1.6, .9, .95)
        W.wall(x + s * 3.6, y, z + d / 2 + 1.6, 1.1, 2.4, 1.1, see=True)
    gable_roof(p, w, d, entablature(p, w, d, .38 + h, 1.45, "doric"), 1.9, "sun")
    W.add("propylaea", p, (x, y, z), angle=32)


def winds():
    """Octagonal Tower of the Winds above the quay, a bronze Triton for its vane."""
    x, z = 140.6, 73.6
    y = height(x, z) - .1
    p = Part()
    p.m = at(x, y, z, .39)
    for i, (r, h) in enumerate(((4.1, .3), (3.7, .6), (3.3, .9))):
        p.lathe([(r, -.5), (r, h - .02), (r - .02, h), (0, h)], 8, WHITE if i % 2 else WARM, smooth_=False)
    p.lathe([(2.85, .9), (2.85, 1.25), (2.7, 1.32), (2.62, 1.35), (2.62, 8.0)], 8, BLOCK, smooth_=False)
    p.lathe([(2.70, 8.0), (2.76, 8.06), (2.76, 8.3), (2.64, 8.36), (2.64, 9.9), (2.82, 9.96), (3.15, 10.2), (3.15, 10.42), (2.9, 10.46)], 8, WHITE, smooth_=False)
    for i in range(8):
        q0, q1 = ((math.cos(a) * 2.64, math.sin(a) * 2.64) for a in (TAU * i / 8, TAU * (i + 1) / 8))
        band(p, q0, q1, 7.45, 7.9, .02)
        m = Vector(((q0[0] + q1[0]) / 2, (q0[1] + q1[1]) / 2, 0))
        n = m.normalized()
        t = Vector((-n.y, n.x, 0))
        for s in (-1, 1):  # a winged wind on every side
            for k in range(5):
                b = m + n * .05 + t * s * .16 + Vector((0, 0, 9.15))
                e = b + t * s * (.80 - .10 * k) + Vector((0, 0, .42 - .20 * k))
                p.tube([tuple(b), tuple(b.lerp(e, .5) + Vector((0, 0, .10))), tuple(e)], [.06, .075, .015], 5, GOLD, flat=.5)
        p.ball((m.x + n.x * .06, m.y + n.y * .06, 9.12), .24, GOLD, 2)
        if i % 4 != 2:
            p.box((m.x + n.x * .01, m.y + n.y * .01, 5.4), (.5, .16, 1.5), P("38506a"), rot=(0, 0, math.atan2(n.y, n.x) + PI / 2))
            p.box((m.x + n.x * .05, m.y + n.y * .05, 6.22), (.8, .3, .14), WHITE, .02, rot=(0, 0, math.atan2(n.y, n.x) + PI / 2))
    turned = lambda q, n_: (math.atan2(q.y, q.x) / TAU * 16, math.hypot(q.x, q.y))
    turned.turn = 16
    p.mapping = turned
    p.lathe([(3.22, 10.4), (2.2, 11.15), (1.1, 11.75), (.35, 12.0)], 48, ROOF)
    p.mapping = None
    p.lathe([(.42, 11.9), (.34, 12.3), (.50, 12.5), (.46, 12.7), (0, 12.72)], 16, WHITE)
    p.tube([(0, 0, 12.6), (0, 0, 13.4)], .05, 6, BRONZE)
    p.tube([(-.9, 0, 13.5), (-.4, 0, 13.35), (0, 0, 13.6), (.35, 0, 14.0), (.4, 0, 14.4)], [.04, .12, .17, .17, .10], 9, BRONZE)
    p.ball((.44, 0, 14.58), .15, BRONZE, 2)
    p.tube([(.35, 0, 14.2), (.85, 0, 14.0), (1.35, 0, 14.25)], [.07, .05, .03], 6, GOLD)
    for s in (-1, 1):
        p.tube([(-.9, 0, 13.5), (-1.25, 0, 13.5 + s * .28)], [.05, .10], 6, BRONZE, flat=.4)
    W.add("winds", p, (x, y, z), angle=32)
    W.wall(x, y - .4, z, 7.4, 11, 7.4, round_=True)


def stoa(x, z, yaw, n):
    """Open colonnade with painted shields along its back wall."""
    y, gap, f = height(x, z) - .08, 1.95, .44
    w, d, h = gap * (n - 1), 3.4, 3.9
    p = Part()
    p.m = at(x, y, z, yaw)
    steps(p, w + 1.1, d + 1.0, 2, .22, .34)
    steps_walk("stoa", x, y, z, yaw, w + 1.1, d + 1.0, 2, .22, .34)
    for i in range(n):
        stand(p, "doric-small", -w / 2 + gap * i, -d / 2, f, yaw, .31)
    p.box((0, d / 2, f + h / 2), (w + .5, .5, h), BLOCK)
    local_wall(p, 0, d / 2, 0, w + .5, 5, .6, yaw)
    for i in range(n - 1):
        xx = -w / 2 + gap * (i + .5)
        p.ball((xx, d / 2 - .28, f + 2.35), .52, BRONZE, 3, (1, .25, 1))
        p.star((xx, d / 2 - .40, f + 2.35), .36, .13, .08, GOLD, 8 if i % 2 else 6)
    p.box((0, 0, f + h - .06), (w, d, .12), WARM)
    top = entablature(p, w, d, f + h, .95, "doric")
    p.m = p.m @ Matrix.Rotation(PI / 2, 4, "Z")  # ridge along the colonnade
    gable_roof(p, d, w, top, 1.15)
    W.add("stoa", p, (x, y, z), angle=32)


def tholos():
    """Round temple over a spring."""
    cx, cz, _, y, _ = ISLES["garden"]
    f, h = .84, 5.6
    p = Part()
    disc(p, cx, cz, y + .04, [(6.9, TILE_W), (7.2, TILE_D)])
    waves(p, cx, cz, y + .045, 7.2, 8.1, 34, TILE_W, TILE_B)
    p.m = at(cx, y, cz)
    for i, (r, z) in enumerate(((6.0, .28), (5.6, .56), (5.2, .84))):
        p.lathe([(r, -.4), (r, z - .02), (r - .02, z), (3.2, z)], 72, WHITE if i % 2 else WARM, smooth_=False)
    s = Part()
    s.m = p.m
    up(s.grid([[(math.cos(TAU * i / 48) * r, math.sin(TAU * i / 48) * r, z) for i in range(48)] for r, z in ((3.0, .85), (5.25, .85), (6.5, -.06))], WHITE, False, wrap=True))
    W.add("walk-hidden-tholos", s, (cx, y, cz), walk=True, solid=False)
    for i in range(12):
        a = TAU * (i + .5) / 12
        stand(p, "ionic-mid", math.cos(a) * 4.65, math.sin(a) * 4.65, f, a + PI / 2, .40)
    z = f + h
    p.lathe([(4.15, z), (5.12, z), (5.12, z + .5), (5.18, z + .52), (5.18, z + .62), (5.08, z + .64), (5.08, z + 1.2), (5.25, z + 1.24), (5.62, z + 1.46), (5.62, z + 1.66), (5.4, z + 1.7)], 72, WHITE, smooth_=False)
    p.lathe([(4.15, z), (4.15, z + 1.3)], 72, WARM)
    round_band(p, 5.10, z + .68, z + 1.17)
    for i in range(72):
        a = TAU * i / 72
        p.box((math.cos(a) * 5.36, math.sin(a) * 5.36, z + 1.34), (.2, .17, .17), WHITE, rot=(0, 0, a))
    turned = lambda q, n_: (math.atan2(q.y, q.x) / TAU * 33.6, math.hypot(q.x, q.y) * 1.15)
    turned.turn = 33.6
    p.mapping = turned
    slope = ((5.72, z + 1.64), (4.4, z + 2.55), (2.9, z + 3.35), (1.3, z + 3.95), (.4, z + 4.15))
    p.lathe(slope, 72, ROOF)
    p.mapping = None
    for i in range(36):
        a = TAU * i / 36
        p.tube([(math.cos(a) * q, math.sin(a) * q, zz + .05) for q, zz in slope[:4]], [.11, .10, .08, .05], 5, ROOF)
        p.ball((math.cos(a) * 5.74, math.sin(a) * 5.74, z + 1.72), .12, WARM, 1)
    p.lathe([(.55, z + 4.05), (.40, z + 4.35), (.62, z + 4.6), (.2, z + 4.75)], 20, WHITE)
    for turn in (0, PI / 2):
        p.m = at(cx, y, cz, turn)
        palmette(p, (0, 0, z + 4.6), 1.25)
    p.m = at(cx, y, cz)
    p.lathe([(3.2, 0), (3.2, f + .42), (3.05, f + .50), (2.85, f + .50), (2.78, f + .10)], 60, WHITE, smooth_=False)
    p.lathe([(.75, f), (.55, f + .25), (.26, f + .45), (.22, f + 1.1), (.40, f + 1.25), (1.25, f + 1.55), (1.32, f + 1.68), (1.2, f + 1.66), (.2, f + 1.42)], 40, WHITE, lambda a, zz, r: r * (1 + (.03 * math.cos(a * 16) if zz > f + 1.2 else 0)))
    p.lathe([(.14, f + 1.4), (.10, f + 2.0), (.20, f + 2.1), (0, f + 2.2)], 14, GOLD)
    W.add("tholos", p, (cx, y, cz), angle=32)
    W.wall(cx, y - .3, cz, 6.4, 1.9, 6.4, round_=True, see=True)
    w = Part()
    w.m = at(cx, y, cz)
    w.lathe([(0, f + .34), (2.86, f + .34)], 40, WATER, smooth_=False)
    W.add("water-pool", w, (cx, y, cz), solid=False, ao=0)


def armillary():
    """Bronze and gold spheres of heaven, inside an old ring of votive columns."""
    cx, cz, _, y, _ = ISLES["rings"]
    p = Part()
    disc(p, cx, cz, y + .04, [(1.2, TILE_G), (3.9, TILE_D, 24, TILE_B), (4.2, TILE_G), (6.6, TILE_W)])
    waves(p, cx, cz, y + .045, 6.6, 7.6, 34, TILE_W, TILE_B)
    rays(p, cx, cz, y + .055, 12, 3.8, 1.5, TILE_G)
    p.m = at(cx, y, cz)
    p.lathe([(2.3, 0), (2.3, .3), (1.95, .3), (1.95, .6), (1.6, .6), (1.5, .7), (1.25, .75), (1.15, 1.9), (1.3, 2.0), (1.45, 2.15), (1.45, 2.35), (0, 2.38)], 48, WHITE, smooth_=False)
    round_band(p, 1.24, 1.2, 1.6, 60)
    for i in range(4):
        c, s = math.cos(TAU * i / 4 + PI / 4), math.sin(TAU * i / 4 + PI / 4)
        p.tube([(c * r, s * r, z) for r, z in ((1.1, 2.3), (1.9, 3.0), (3.2, 4.3), (4.05, 6.4))], [.16, .13, .11, .12], 8, BRONZE)
        p.ball((c * 4.05, s * 4.05, 6.5), .22, GOLD, 2)
    for i, hgt in enumerate((4.4, 4.4, 3.1, 4.4, 1.6, 4.4, 4.4, 2.4)):
        a = TAU * (i + .5) / 8
        x, yy = math.cos(a) * 8.9, math.sin(a) * 8.9
        if near_path(cx + x, cz - yy) < .9:
            continue
        p.m = at(cx, y, cz) @ Matrix.Translation((x, yy, -.05))
        p.lathe([(.62, 0), (.62, .18), (.50, .24)], 28, WHITE, smooth_=False)
        p.lathe([(.46, .2), (.44, hgt * .5), (.40, hgt)], 60, WHITE, fluted(20, .085))
        if hgt > 4:
            p.lathe([(.40, hgt), (.60, hgt + .24), (.60, hgt + .3)], 28, WHITE)
            p.box((0, 0, hgt + .4), (1.25, 1.25, .2), WHITE, .02)
            p.ball((0, 0, hgt + .92), .42, (GOLD, BRONZE)[i % 2], 3)
        else:  # broken off
            p.ball((0, 0, hgt), .40, BLOCK2, 2, (1, 1, .28), rough=.35, freq=3)
        W.wall(cx + x, y - .3, cz - yy, 1.1, 4.5, 1.1, round_=True, see=True)
    W.add("armillary", p, (cx, y, cz), angle=32)
    W.wall(cx, y - .3, cz, 4.4, 3, 4.4, round_=True, see=True)
    for k, (r, tilt, mat, wide) in enumerate(((3.85, .42, BRONZE, .30), (3.25, 1.3, GOLD, .24), (2.65, -.65, BRONZE, .22))):
        q = Part()
        q.m = at(cx, y + 6.4, cz) @ Matrix.Rotation(tilt, 4, "X")
        edge = ((.965, -wide / 2), (1, -wide / 2 - .02), (1.02, -wide / 2), (1.02, wide / 2), (1, wide / 2 + .02), (.965, wide / 2))
        q.grid([[(math.cos(TAU * i / 96) * r * s, math.sin(TAU * i / 96) * r * s, h) for s, h in edge] for i in range(97)], mat, True, wrap=True, fix=True)
        for i in range(24):  # degree marks
            q.ball((math.cos(TAU * i / 24) * r * 1.02, math.sin(TAU * i / 24) * r * 1.02, 0), .065 if i % 6 else .20, GOLD, 1 if i % 6 else 2)
        W.add(f"ring-{k}", q, (cx, y + 6.4, cz), solid=False, angle=40)
    s = Part()
    s.m = at(cx, y + 6.4, cz)
    s.ball((0, 0, 0), .95, GOLD, 4, rough=.02, freq=3)
    for i in range(16):
        c, t, l = math.cos(TAU * i / 16), math.sin(TAU * i / 16), 1.6 if i % 2 else 1.35
        s.tube([(c * .9, t * .9, 0), (c * l, t * l, 0)], [.10, .01], 6, GOLD)
    W.add("ring-sun", s, (cx, y + 6.4, cz), solid=False)


def victory():
    """Winged Victory alighting on a ship's prow. Like the one that has come down to us, she has no head or arms."""
    cx, cz, _, y, _ = ISLES["rest"]
    p = Part()
    disc(p, cx, cz, y + .04, [(4.3, TILE_W), (4.6, TILE_D)])
    waves(p, cx, cz, y + .045, 4.6, 5.3, 26, TILE_W, TILE_B)
    p.m = at(cx, y, cz - .6)
    p.box((0, .6, .35), (3.6, 5.2, .7), BLOCK, .03)
    p.box((0, .6, .80), (3.1, 4.7, .22), WHITE, .04)
    rows = []
    for i in range(13):  # prow, its bow towards the visitor
        t = i / 12
        yy, wide, lift = -2.3 + 4.7 * t, 1.25 * smooth(-.05, .75, t) ** .7 + .02, .55 * (1 - t) ** 2
        half = [(wide * .98, 2.55 + lift), (wide * 1.12, 2.2 + lift), (wide, 1.7 + lift * .6), (wide * .55, 1.15 + lift * .4)]
        rows.append([(-x, yy, z) for x, z in half] + [(0, yy - .15 * (1 - t), .92 + lift * .4)] + [(x, yy, z) for x, z in reversed(half)])
    p.grid(rows, BLUEM, True, fix=True)
    up(p.grid([[r[0], (0, r[0][1], r[0][2] + .02), r[-1]] for r in rows], WARM, False))
    p.faces([tuple(p.v(*q) for q in rows[-1])], BLUEM, False)
    for s in (-1, 1):
        p.tube([(s * abs(r[1][0]), r[1][1], r[1][2]) for r in rows], .10, 7, WHITE)
        p.tube([(s * abs(r[2][0]), r[2][1], r[2][2]) for r in rows], .05, 6, GOLD)
    p.tube([(0, -2.2, 2.9), (0, -2.75, 3.5), (0, -2.65, 4.1), (0, -2.2, 4.25)], [.18, .15, .12, .05], 8, WHITE)

    # Drapery: one body whose section leans, twists and breaks into folds.
    fz, H, n, lev = 2.75, 4.7, 96, 46
    bump = lambda v, c, w: math.exp(-((v - c) / w) ** 2)
    body = []
    for j in range(lev + 1):
        t = j / lev
        hem = 1 - t
        wx = .52 + .50 * hem ** 2.2 - .10 * bump(t, .60, .10) + .10 * bump(t, .80, .10)
        wy = .42 + .62 * hem ** 1.8 - .07 * bump(t, .60, .10) + .12 * bump(t, .81, .08)
        if t > .88:
            k = (t - .88) / .12
            wx, wy = wx * (1 - .58 * k ** 1.6), wy * (1 - .52 * k ** 1.6)
        ox, oy = .12 * math.sin(t * 3.2 + .4), .62 * hem ** 1.7 - .16 * t + .10 * math.sin(t * 3.4)
        row = []
        for i in range(n):
            a = TAU * i / n
            c, s = math.cos(a), math.sin(a)
            back = smooth(-.3, .9, s)
            swirl = a * 13 + 2.8 * t + 1.7 * math.sin(a * 2 + t * 3) + 1.1 * math.sin(a * 3 - t * 5)
            amp = (.030 + .115 * hem ** 1.2) * (1 + .9 * back * hem) * (1 - smooth(.86, 1.0, t))
            fold = (abs(math.sin(swirl / 2)) ** .55 - .55) * amp * 1.9 + .03 * math.sin(a * 29 + t * 9) * hem
            knee = .13 * bump(c, .42, .30) * bump(t, .32, .20) if s < 0 else 0
            q = fold + knee - .04 * bump(t, .655, .012)
            row.append((ox + c * (wx + q), oy + s * (wy + q) + .55 * back * hem ** 1.5, fz + H * t + (.05 * math.sin(a * 5) if j == 0 else 0)))
        body.append(row)
    p.grid(body, WHITE, True, wrap=True, fix=True)
    p.ball((.06, -.10, fz + H * .985), .23, BLOCK2, 2, (1, 1, .5), rough=.3, freq=3)
    for s in (-1, 1):
        p.ball((s * .50, -.06, fz + H * .875), .25, WHITE, 3, (1, .95, .95), rough=.06, freq=2)  # broken shoulders
        p.tube([(s * .50, -.06, fz + H * .88), (s * .74, -.14, fz + H * .82), (s * .80, -.2, fz + H * .76)], [.21, .17, .15], 14, WHITE)
        p.ball((s * .81, -.2, fz + H * .755), .155, BLOCK2, 2, (1, 1, .4), rough=.3, freq=4)
        # Wings: three tiers of overlapping feathers along a raised arm.
        root, elbow, tip = Vector((s * .30, .34, fz + H * .84)), Vector((s * 1.35, 1.25, fz + H * 1.16)), Vector((s * 2.35, 2.55, fz + H * 1.20))
        arm = lambda u: root.lerp(elbow, u * 2) if u < .5 else elbow.lerp(tip, u * 2 - 1)
        p.tube([tuple(arm(u)) for u in (0, .25, .5, .75, 1)], [.24, .25, .22, .16, .07], 10, WHITE, flat=1.3)
        for tier, (count, length, width, off) in enumerate(((15, 2.75, .25, .05), (13, 1.65, .24, .12), (11, .85, .20, .18))):
            for k in range(count):
                u = .04 + .95 * k / (count - 1)
                fan = u ** 1.2
                d = Vector((s * (.10 + .62 * fan), .42 + .95 * fan, -1.0 + .95 * fan ** 1.4)).normalized()
                l = length * (.62 + .50 * math.sin(PI * min(1, .25 + u * .62)))
                side = d.cross(Vector((s, -.75, .1))).normalized()
                nrm = side.cross(d).normalized()
                b = arm(u) + Vector((s * off * .6, -off * .9, 0))
                quill = []
                for q in range(6):
                    v = q / 5
                    w_ = width * math.sin(PI * (.16 + .80 * v)) ** .6 * (1 if v < .95 else .4)
                    c = b + d * l * v + Vector((0, 0, -.16 * l * v * v * (1 - fan)))
                    quill.append([tuple(c + side * w_ * i + nrm * z) for i, z in ((1, 0), (.5, .045), (0, .075), (-.5, .045), (-1, 0), (0, -.03))])
                p.grid(quill, WARM if tier == 1 else WHITE, True, wrap=True, fix=True)
                p.faces([tuple(p.v(*q) for q in quill[-1])], WHITE, True)
    W.add("victory", p, (cx, y, cz), angle=48, ao=.6)
    W.wall(cx, y - .3, cz - 1.2, 3.8, 9, 5.4)


def hesperides():
    """Garden of the golden tree: ring bench, fallen apples. The tree itself is planted by the game."""
    cx, cz, _, y, _ = ISLES["tree"]
    p = Part()
    waves(p, cx, cz, y + .05, 5.2, 6.2, 30, TILE_W, TILE_B)
    disc(p, cx, cz, y + .04, [(5.2, TILE_W, 24, TILE_S)])
    p.m = at(cx, y, cz)
    p.lathe([(3.0, 0), (3.0, .45), (2.95, .50), (2.35, .50), (2.3, .42), (2.3, .2)], 60, WHITE, smooth_=False)
    round_band(p, 3.02, .08, .38, 72)
    p.lathe([(0, .30), (2.35, .34)], 40, P("7a5b3d"), smooth_=False)
    for i in range(26):
        a, q = rnd.random() * TAU, rnd.uniform(1.2, 2.2)
        p.ball((math.cos(a) * q, math.sin(a) * q, .46), .15, GOLD, 2)
    W.wall(cx, y - .3, cz, 6.1, 1.0, 6.1, round_=True, see=True)
    W.add("hesperides", p, (cx, y, cz), angle=32)


def trireme():
    """War galley rigged for the sky; the game moors it at the quay. Bow along +x."""
    p = Part()
    L, n = 11.5, 30
    rows = []
    for i in range(n + 1):
        t = i / n
        e = abs(2 * t - 1)
        w = 1.75 * math.sin(PI * (.05 + .90 * t)) ** .55
        sheer, keel = 1.25 + 3.6 * max(0, e - .55) ** 1.3, -1.0 + 7.6 * max(0, e - .72) ** 1.5
        rows.append([(-L + 2 * L * t, math.sin(a) * w, sheer - (sheer - keel) * max(0, math.cos(a)) ** .62) for a in (-PI / 2 + PI * k / 12 for k in range(13))])
    for flip in (0, 1):
        for idx, f in enumerate(p.grid([r[::-1] for r in rows] if flip else rows, WOOD, True)):
            k = idx % 12
            f.material_index = RED if k in (1, 10) else WOOD2 if k % 3 == 0 else WOOD
    for k in (0, 12):
        p.tube([r[k] for r in rows], .11, 6, GOLD)
    p.tube([r[6] for r in rows], .13, 6, WOOD2)
    up(p.grid([[(r[0][0], r[0][1] * .95, r[0][2] - .35), (r[0][0], 0, r[0][2] - .28), (r[0][0], r[12][1] * .95, r[0][2] - .35)] for r in rows[2:-2]], P("b98a5c"), False))
    for s in (-1, 1):
        x = rows[n - 4][3][0]
        p.ball((x, s * 1.02, .85), .34, P("f6ecd8"), 2, (1, .2, .62))  # the painted eye
        p.ball((x + .02, s * 1.09, .85), .17, P("1f4f7a"), 2, (1, .25, 1))
        for i in range(13):
            for bank in range(2):
                ox, oz = -7.0 + i * 1.08 + bank * .36, .95 - bank * .55
                p.tube([(ox, s * 1.45, oz), (ox - .5, s * 3.1, oz - 1.15), (ox - .95, s * 4.5, oz - 2.1)], [.04, .04, .035], 5, P("caa473"))
                p.ball((ox - 1.03, s * 4.75, oz - 2.28), .34, P("e6d3ac"), 1, (.35, 1, .5), rot=(s * .62, 0, 0))
        for i in range(9):
            p.ball((-5.8 + i * 1.45, s * 1.80, 1.45), .42, BRONZE, 2, (1, .22, 1))
            p.ball((-5.8 + i * 1.45, s * 1.90, 1.45), .14, GOLD, 1)
        for ex in (-5, 5.8):
            p.tube([(.6, 0, 9.1), (ex, s * 1.6, 1.5)], .025, 4, WOOD2)
    p.tube([(L - .2, 0, 1.0), (L + 1.2, 0, .55), (L + 2.3, 0, .6)], [.45, .34, .14], 10, BRONZE)  # ram
    for q in (-1, 0, 1):
        p.box((L + 2.2, 0, .6 + q * .16), (.6, .7, .07), BRONZE, .02)
    p.tube([(-L + .2, 0, 2.6), (-L - .9, 0, 3.9), (-L - .6, 0, 5.2), (-L + .5, 0, 5.7), (-L + 1.1, 0, 5.2)], [.26, .22, .18, .13, .05], 9, GOLD)
    for k in range(5):
        p.tube([(-L - .7, 0, 4.4 + k * .16), (-L - 1.5 + k * .28, 0, 5.4 + k * .30)], [.07, .015], 5, GOLD)
    p.tube([(L - .4, 0, 2.5), (L + .35, 0, 3.6), (L + .1, 0, 4.5), (L - .4, 0, 4.4)], [.24, .18, .12, .05], 9, GOLD)
    p.tube([(.6, 0, 0), (.6, 0, 9.4)], [.20, .12], 10, WOOD2)
    p.tube([(.75, -4.3, 8.4), (.75, 0, 8.6), (.75, 4.3, 8.4)], [.08, .14, .08], 8, WOOD2)
    sail = [[(.85 + 1.5 * math.sin(PI * v * .86) * (1 - .75 * u * u), u * (4.1 - .5 * v), 8.35 - 5.4 * v) for u in (-1 + i / 8 for i in range(17))] for v in (j / 11 for j in range(12))]
    for flip in (0, 1):
        for idx, f in enumerate(p.grid([r[::-1] for r in sail] if flip else sail, SAIL)):
            i, j = idx % 16, idx // 16
            if j in (0, 10) or i in (0, 15):
                f.material_index = P("2f6288")
    p.m = Matrix.Translation((0, 0, 5.6)) @ Matrix.Rotation(PI / 2, 4, "Z")  # a gilded sun on either side of the sail
    for x in (-2.44, -2.18):
        p.star((0, x, 0), 1.35, .62, .05, GOLD, 16)
        p.ball((0, x, 0), .52, GOLD, 2, (1, .12, 1))
        p.tube([(math.cos(TAU * i / 32) * 1.6, x, math.sin(TAU * i / 32) * 1.6) for i in range(33)], .05, 6, GOLD, caps=False)
    p.m = Matrix.Identity(4)
    W.add("trireme", p, (0, 0, 0), angle=38, solid=False)


def quay():
    """Marble mole carried out over the clouds on arches."""
    x, z0, z1 = 134.0, 93.5, 111.0
    yq, mid, l = height(x, z0) + .05, (z0 + z1) / 2, z1 - z0
    deck = Part()
    up(deck.grid([[(x - 2.7 + 5.4 * i / 4, -(z0 + l * j / 12), yq) for i in range(5)] for j in range(13)], BLOCK2, False))
    up(deck.grid([[(x + s * 2.7, -t, y) for s in (-1, 0, 1)] for t, y in ((z0 - 1.5, yq - .2), (z0, yq))], BLOCK2, False))
    W.add("walk-quay", deck, (x, yq, z0), walk=True)
    p = Part()
    for s in (-1, 1):
        p.box((x + s * 2.75, -mid, yq - .10), (.5, l + .5, .34), WHITE, .04)
    p.box((x, -z1 - .02, yq - .10), (6.0, .5, .34), WHITE, .04)
    p.box((x, -mid, yq - .62), (5.2, l, .7), BLOCK)
    bays = [z0 + 1.2 + i * (l - 2.4) / 3 for i in range(4)]
    for z in bays:
        p.box((x, -z, yq - 2.1), (4.4, 1.1, 2.6), BLOCK, .03)
        p.box((x, -z, yq - 3.5), (4.0, .8, .3), WHITE, .05)
    for a, b in zip(bays, bays[1:]):
        p.m = at(x, yq - 2.6, (a + b) / 2, PI / 2)
        p.arch((b - a) / 2 - .55, .1, 1.35, 4.2, .42, 18, BLOCK2)
        p.m = Matrix.Identity(4)
    for i, (s, z) in enumerate(((-1, 96.5), (1, 96.5), (-1, 103.2), (-1, 110.2), (1, 110.2))):
        p.box((x + s * 2.35, -z, yq + .45), (.62, .62, .9), WHITE, .04)
        if i % 2 == 0:
            brazier(p, x + s * 2.35, -z, yq + .9, .62)
        else:
            p.ball((x + s * 2.35, -z, yq + 1.15), .30, GOLD, 3)
        W.wall(x + s * 2.35, yq - .2, z, .65, 2, .65, see=True)
    W.add("quay", p, (x, yq, z0), angle=32)


# ================================================================= compose
links = [("gate", (80, 124.2), (80, 103.2), 4.2, 1.7), ("tree", (51.5, 79.5), (42.0, 75), 3.2, .8), ("port", (108.5, 82), (120.5, 82), 3.4, .9),
         ("rings", (130, 68.5), (122.8, 43.5), 3.0, .8), ("garden", (31.5, 56.5), (37.8, 41), 3.0, .8), ("rest-w", (53.5, 25.5), (75, 18.8), 3.0, 1.3), ("rest-e", (87, 18.8), (108.5, 28.2), 3.0, 1.3)]
PATHS += [((80, 134), (80, 124), 4.2), ((80, 104), (80, 97), 4.4), ((72, 88), (51, 79.5), 3), ((88, 87), (109, 82), 3), ((42, 75), (33, 73), 3), ((120, 82), (134, 82), 3),
          ((134, 82), (130, 68), 2.8), ((134, 82), (134, 94), 4.2), ((31.5, 57), (30, 65), 2.8), ((122.8, 43.5), (120.8, 40), 2.8), ((37.8, 41), (40.6, 36), 2.8), ((49.5, 27), (54, 25.4), 2.8), ((108, 28), (112, 30), 2.8)]
baluster()
column("ionic", 7.0, .50, "ionic")
column("ionic-mid", 5.6, .40, "ionic")
column("doric", 5.2, .46, "doric")
column("doric-small", 3.9, .34, "doric")
amphora()
stele()
for name in ISLES:
    island(name)
for link in links:
    bridge(*link)

paving = Part()
for a, b, w in PATHS:
    ribbon(paving, [a, b], w, BLOCK2, WHITE)
disc(paving, 80, 88, 9.06, [(1.0, TILE_G), (2.9, TILE_D, 16, TILE_B), (3.2, TILE_G), (5.6, TILE_W, 32, TILE_S), (5.9, TILE_R), (7.6, TILE_W)])
waves(paving, 80, 88, 9.065, 7.6, 8.8, 36, TILE_W, TILE_B)
rays(paving, 80, 88, 9.075, 8, 5.4, .9, TILE_W)
rays(paving, 80, 88, 9.085, 16, 2.8, .55, TILE_G)
disc(paving, 80, 133, 7.05, [(1.2, TILE_G), (3.6, TILE_W, 24, TILE_R), (3.9, TILE_D)])
waves(paving, 80, 133, 7.055, 3.9, 4.9, 24, TILE_W, TILE_B)
disc(paving, 134, 82, 8.26, [(1.6, TILE_D), (4.2, TILE_W, 16, TILE_B), (4.5, TILE_G), (6.2, TILE_W)])
rays(paving, 134, 82, 8.275, 8, 4.0, .7, TILE_G)
W.add("paving", paving, (80, 9, 80), solid=False, ao=.6)

face = lambda x, z, tx, tz: math.atan2(tx - x, tz - z)
terrace()
great_temple()
propylaea()
for i, (x, z) in enumerate(((60.5, 91.5), (99.5, 91.5), (57.5, 73.0), (102.5, 73.0))):
    treasury(f"treasury-{i}", x, z, face(x, z, 80, 88), "doric" if i % 2 else "ionic")
winds()
stoa(125.6, 73.0, .55, 5)
tholos()
armillary()
victory()
hesperides()
quay()
trireme()
falls()

# ---------------------------------------------------------------- planting
plants = W.extras["plants"] = []


def plant(kind, x, z, s=1.0, wall=0.0, y=None, yaw=None):
    y = height(x, z) if y is None else y
    if y is None:
        return
    plants.append([kind, round(x, 2), round(y - .05, 2), round(z, 2), round(rnd.random() * TAU if yaw is None else yaw, 2), round(s, 2)])
    if wall:
        W.wall(x, y - .3, z, wall, 2.6, wall, round_=True, see=True)


plant("gold-tree", 27, 71, 2.15, 1.6, ISLES["tree"][3] + .35, 0)
for x, z in ((74, 97.5), (86, 97.5), (74, 101.5), (86, 101.5), (70.5, 80.5), (89.5, 80.5), (66.4, 75.5), (93.6, 75.5), (72.4, 133), (72.8, 138.6)):
    plant("pine", x, z, rnd.uniform(.85, 1.12), .5)
for x, z in ((73.4, 94.6), (86.6, 94.6)):
    W.put("stele", x, height(x, z) - .03, z, face(x, z, 80, 88))
    W.wall(x, height(x, z) - .2, z, .9, 2.4, .7, see=True)
blocked = [(b["x"], b["z"], max(b["w"], b["d"]) / 2) for b in W.boxes] + [(87.4, 136.2, 3.6)]
CLEAR = ((80, 88, 9.2), (80, 133, 5.4), (134, 82, 6.6), (119, 33, 8), (42, 29, 8.4), (81, 18, 5.5), (27, 71, 6.5))


def free(x, z, margin):
    return all(math.hypot(x - a, z - b) > r + margin for a, b, r in (*blocked, *CLEAR)) and near_path(x, z) > margin and \
        not (abs(x - 80) < 13.6 + margin and 43 < z < 72.6 + margin) and not (abs(x - 80) < 6.2 and 70 < z < 81) and not (abs(x - 134) < 3.8 and z > 91) and not (abs(x - 80) < 6 and 124 < z < 130)


def sow(name, count, kinds, margin, sizes, wall=0.0, inner=0.0, outer=1.2):
    cx, cz, *_ = ISLES[name]
    made = tries = 0
    while made < count and tries < 1400:
        tries += 1
        a, d = rnd.random() * TAU, math.sqrt(rnd.uniform(inner, 1))
        edge = rim(name, a)
        x, z = cx + math.cos(a) * edge * d, cz + math.sin(a) * edge * d
        if edge * (1 - d) < outer or not free(x, z, margin):
            continue
        plant(rnd.choice(kinds), x, z, rnd.uniform(*sizes), wall)
        blocked.append((x, z, margin * .62))
        made += 1


for name, count, kinds in (("main", 13, ["green-tree", "green-tree", "pine"]), ("tree", 8, ["green-tree", "gold-tree"]), ("garden", 6, ["pink-tree", "green-tree", "pine"]),
                           ("port", 6, ["pine", "green-tree"]), ("rings", 6, ["pine"]), ("rest", 3, ["pine"]), ("arrival", 1, ["green-tree"])):
    r = ISLES[name][2]
    sow(name, count, kinds, 2.0, (.62, .95), .55, .35, 1.9)
    sow(name, int(r * .75), ["shrub", "lavender", "lavender"], .8, (.8, 1.2))
    sow(name, int(r * 1.1), ["lavender", "daisy", "hydrangea", "daisy"], .45, (.7, 1.1), outer=.8)
for x, z, n in ((70.6, 77, 3), (89.4, 77, 3), (36.4, 66.5, 4), (20.4, 64.2, 3), (128.6, 88.2, 3), (48.5, 35.5, 2), (75.2, 14.2, 2)):
    for i in range(n):
        xx, zz = x + rnd.uniform(-.9, .9), z + rnd.uniform(-.9, .9)
        if height(xx, zz) is not None and near_path(xx, zz) > .5:
            W.put("amphora", xx, height(xx, zz) - .03, zz, rnd.random() * TAU, rnd.uniform(.75, 1.15))

names = {"arrival": (80, 133), "gate": (80, 128), "g1": (80, 124), "g2": (80, 103), "south": (80, 98.5), "plaza": (80, 92.5), "pw": (72.4, 88), "pe": (87.6, 87.4), "west": (51.5, 79.5), "t1": (42, 75), "tree": (33, 73),
         "east": (108.5, 82), "p1": (120.5, 82), "hub": (134, 85.4), "q1": (134, 93), "port": (134, 104), "r1": (130, 68.5), "r2": (122.8, 43.5), "rings": (120.8, 40.4),
         "n1": (32.2, 64), "n2": (31.5, 56.5), "n3": (37.8, 41), "garden": (40.8, 36.8), "g4": (49.2, 32), "g5": (53.5, 25.5), "s1": (75, 18.8), "rest": (81, 22.6), "s2": (87, 18.8), "r3": (108.5, 28.2), "r4": (112, 36.8),
         "stairs": (80, 79.4), "palace": (80, 70.2), "inside": (80, 60.5)}
chain = ("arrival gate g1 g2 south plaza pw west t1 tree n1 n2 n3 garden g4 g5 s1 rest s2 r3 r4 rings r2 r1 hub p1 east pe plaza", "hub q1 port", "pw stairs palace inside", "pe stairs")
W.extras.update(
    spawn=[80, 131],
    places={k: list(names[k]) for k in ("arrival", "plaza", "palace", "tree", "port", "rings", "garden", "rest")},
    nodes={k: list(v) for k, v in names.items()},
    links=[[a, b] for line in chain for a, b in zip(line.split(), line.split()[1:])],
    isles=[[x, z, r] for x, z, r, _, _ in ISLES.values()],
)
W.export(out_dir())
# What the town sees of it from far below.
far_copy(W, "olympus-far", {"walk-bridge": .5, "bridge": .07, "walk": .12, "rock": .28, "temple": .06, "terrace": .2, "tholos": .07, "propylaea": .08, "treasury": .07, "winds": .1, "stoa": .06, "victory": .12}, out_dir())
