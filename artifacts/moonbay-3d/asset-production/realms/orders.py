"""The classical vocabulary shared by every building of the Sky City (see olympus.py)."""
import random

from realm_kit import *  # noqa: F403
from realm_kit import PI, TAU, Matrix, Part, Palette, Vector, World, at, bmesh, fbm, math, noise, reset, smooth

reset()
rnd = random.Random(1212)
P = Palette()
W = World("olympus", P, "6f6a78", ao=.74, reach=3.0)

WHITE, WARM, SHADE = P("ffffff", mat="marble"), P("f6ead6", mat="marble"), P("e2d6c4", mat="marble")
BLUEM = P("7f9dbd", mat="marble")
BLOCK, BLOCK2 = P("ffffff", mat="ashlar"), P("eadfcb", mat="ashlar")
GOLD, BRONZE = P("ffffff", mat="gold"), P("ffffff", mat="bronze")
ROOF, KEY = P("ffffff", mat="roof"), P("ffffff", mat="key")
CLIFF, GRASS = P("ffffff", mat="cliff"), P("ffffff", mat="grass")
TILE_W, TILE_B, TILE_G, TILE_R, TILE_D, TILE_S = (P(c, mat="mosaic") for c in ("fff6e4", "3f78a6", "e9b54e", "b5573c", "2c4a63", "ecd9b4"))
GLOW, EMBER = P("ffcf7a", .9), P("ff8a3c", .95)
WATER = P("7fd0dc")
WOOD, WOOD2, SAIL, RED = P("8d6240"), P("5f412c"), P("f4ead6"), P("a8402f")
CLAY, INK_ = P("c8703f"), P("2b211d")


def up(faces):
    for f in faces:
        f.normal_update()
        if f.normal.z < 0:
            f.normal_flip()
    return faces


# ---------------------------------------------------------------- floors
def disc(part, cx, cz, y, rings):
    """Mosaic floor, inside out: (radius, material) or (radius, a, sectors, b)."""
    part.m = at(cx, y, cz)
    inner = 0
    for radius, mat, *alt in rings:
        if alt:
            k, other = alt
            for i in range(k):
                a0, a1 = TAU * i / k, TAU * (i + 1) / k
                up(part.grid([[(math.cos(a0 + (a1 - a0) * t / 4) * q, math.sin(a0 + (a1 - a0) * t / 4) * q, 0) for t in range(5)] for q in (max(inner, .01), radius)], mat if i % 2 else other, False))
        else:
            n = max(36, int(radius * 8))
            up(part.grid([[(math.cos(TAU * i / n) * q, math.sin(TAU * i / n) * q, 0) for i in range(n)] for q in (max(inner, .01), radius)], mat, False, wrap=True))
        inner = radius
    part.m = Matrix.Identity(4)


def waves(part, cx, cz, y, r0, r1, count, a, b):
    """Running-wave border."""
    part.m = at(cx, y, cz)
    up(part.grid([[(math.cos(TAU * i / 120) * q, math.sin(TAU * i / 120) * q, 0) for i in range(120)] for q in (r0, r1)], a, False, wrap=True))
    h, step = r1 - r0, TAU / count
    outline = ((0, .12), (.30, .20), (.55, .44), (.72, .74), (.60, .90), (.42, .86), (.36, .70), (.47, .62), (.52, .72), (.60, .70), (.50, .48), (.30, .40), (.12, .60), (0, .88), (-.12, .6), (-.10, .3))
    for i in range(count):
        c = TAU * i / count
        up(part.faces([tuple(part.v(math.cos(c + step * u) * (r0 + h * v), math.sin(c + step * u) * (r0 + h * v), .012) for u, v in outline)], b, False, fix=False))
    part.m = Matrix.Identity(4)


def rays(part, cx, cz, y, count, r0, r1, mat):
    part.m = at(cx, y, cz)
    for k in range(count):
        a, o = TAU * k / count, PI / count
        up(part.faces([tuple(part.v(x, yy, 0) for x, yy in ((math.cos(a) * r0, math.sin(a) * r0), (math.cos(a + o) * r1, math.sin(a + o) * r1), (0, 0), (math.cos(a - o) * r1, math.sin(a - o) * r1)))], mat, False, fix=False))
    part.m = Matrix.Identity(4)


# ---------------------------------------------------------------- columns
def fluted(n, deep):
    return lambda a, z, r: r * (1 - deep * abs(math.sin(a * n / 2)) ** .8)


def column(name, h, r, order):
    """Instanced column standing on the origin."""
    p = Part()
    if order == "doric":
        cap = h - r * 1.05
        p.lathe([(r * (1 - .22 * t ** 1.5), cap * t) for t in (0, .16, .33, .5, .66, .83, 1)], 60, WHITE, fluted(20, .085))
        for k in range(3):
            z = cap - .05 - k * .14 * r
            p.lathe([(r * .80, z), (r * .815, z + .012), (r * .815, z + .03), (r * .80, z + .042)], 40, SHADE)
        p.lathe([(r * .78, cap), (r * .90, cap + r * .12), (r * 1.16, cap + r * .36), (r * 1.28, cap + r * .52), (r * 1.22, cap + r * .60)], 40, WHITE)
        p.box((0, 0, cap + r * .82), (r * 2.62, r * 2.62, r * .46), WHITE, .02)
        W.proto(name, p, angle=32, ao=.55)
        return
    p.box((0, 0, r * .14), (r * 2.7, r * 2.7, r * .28), WHITE, .015)
    p.lathe([(r * 1.28, r * .28), (r * 1.36, r * .38), (r * 1.28, r * .5), (r * 1.10, r * .55), (r * 1.06, r * .66), (r * 1.16, r * .74), (r * 1.20, r * .82), (r * 1.10, r * .92), (r, r * .95)], 40, WHITE)
    z0, cap = r * .95, h - r * 1.15
    p.lathe([(r * (1 - .15 * t ** 1.4), z0 + (cap - z0) * t) for t in (0, .03, .2, .4, .6, .8, .97, 1)], 72, WHITE, fluted(24, .095))
    p.lathe([(r * .86, cap - .02), (r * .95, cap + .03), (r * .95, cap + .08), (r * .86, cap + .1)], 32, GOLD)
    p.lathe([(r * .84, cap + .08), (r * .98, cap + r * .22), (r * 1.10, cap + r * .40), (r * 1.02, cap + r * .5)], 36, WHITE)
    for sy in (-1, 1):
        for sx in (-1, 1):  # volutes
            cx, cz = sx * r * 1.12, cap + r * .40
            pts, rad = [], []
            for i in range(27):
                t = i / 26
                a = PI / 2 - sx * t * TAU * 2.1
                q = r * .46 * (1 - t) ** .9 + r * .05
                pts.append((cx + math.cos(a) * q, sy * r * .98, cz + math.sin(a) * q))
                rad.append(r * (.105 - .05 * t))
            p.tube(pts, rad, 6, WHITE)
            p.ball((cx, sy * r * 1.02, cz), r * .11, GOLD, 1, (1, .6, 1))
        p.tube([(-r * 1.12, sy * r * .98, cap + r * .90), (0, sy * r * .98, cap + r * .80), (r * 1.12, sy * r * .98, cap + r * .90)], r * .10, 6, WHITE)
        for k in range(-3, 4):  # egg and dart
            p.ball((k * r * .22, sy * r * .99, cap + r * .56), r * .09, WARM, 1, (.8, .7, 1.2))
    for sx in (-1, 1):
        p.tube([(sx * r * 1.12, yy * r * .98, cap + r * .40) for yy in (-1, 0, 1)], [r * .44, r * .30, r * .44], 14, WARM)
    p.box((0, 0, cap + r * 1.02), (r * 2.3, r * 2.3, r * .24), WHITE, .02)
    W.proto(name, p, angle=32, ao=.55)


def stand(p, kind, x, y, f, yaw, r):
    """Put a column where a building (modelled in p's frame) wants one."""
    c = p.m @ Vector((x, y, f))
    W.put(kind, c.x, c.z, -c.y, yaw)
    W.wall(c.x, c.z - .3, -c.y, r * 2.1, 5, r * 2.1, round_=True, see=True)


def local_wall(p, x, y, f, w, h, d, yaw):
    c = p.m @ Vector((x, y, f))
    W.wall(c.x, c.z - .2, -c.y, w, h, d, yaw)


# ---------------------------------------------------------------- ornament
def band(p, a, b, z0, z1, off, mat=KEY):
    """Painted key pattern on the straight face from a to b, standing off to the right-hand side."""
    d = Vector((b[0] - a[0], b[1] - a[1], 0))
    o = Vector((d.y, -d.x, 0)).normalized() * off
    h, start = z1 - z0, Vector((a[0], a[1], 0))
    units = max(1, round(d.length / h / 2))
    keep, dd = p.mapping, d.length_squared
    p.mapping = lambda q, n: ((q - start).dot(d) / dd * units, (q.z - z0) / h)
    p.grid([[tuple(Vector((a[0], a[1], z)) + o), tuple(Vector((b[0], b[1], z)) + o)] for z in (z0, z1)], mat, False)
    p.mapping = keep


def round_band(p, r, z0, z1, segs=72, mat=KEY):
    h = z1 - z0
    units = max(1, round(TAU * r / h / 2))
    g = lambda q, n: (math.atan2(q.y, q.x) / TAU * units, (q.z - z0) / h)
    g.turn = units
    keep, p.mapping = p.mapping, g
    p.grid([[(math.cos(TAU * i / segs) * r, math.sin(TAU * i / segs) * r, z) for i in range(segs)] for z in (z0, z1)], mat, True, wrap=True, fix=True)
    p.mapping = keep


def palmette(p, at_, size, mat=GOLD):
    """Gilded honeysuckle standing on a roof corner; its plane runs across x."""
    x, y, z = at_
    for k in range(-3, 4):
        a, l = k * .36, size * (1 - .07 * abs(k))
        pts = [(x + math.sin(a * (.6 + .5 * t)) * l * t, y, z + math.cos(a * (.6 + .5 * t)) * l * t + size * .1) for t in (0, .35, .7, 1)]
        p.tube(pts, [size * .05, size * .085, size * .095, size * .02], 6, mat, flat=.5)
    for s in (-1, 1):
        p.tube([(x + s * size * .42 * math.sin(t * 4.4) * (1 - t * .6), y, z + size * .12 + size * .16 * (1 - math.cos(t * 4.4)) * (1 - t * .5)) for t in (0, .2, .4, .6, .8, 1)], size * .045, 5, mat)
    p.ball((x, y, z + size * .12), size * .11, mat, 1)


def brazier(p, x, y, z0, s=1.0):
    """Bronze fire bowl on three legs; the game lights the flame."""
    for i in range(3):
        a = TAU * i / 3 + .5
        c, q = math.cos(a) * s, math.sin(a) * s
        p.tube([(x + c * .42, y + q * .42, z0), (x + c * .30, y + q * .30, z0 + .35 * s), (x + c * .36, y + q * .36, z0 + .85 * s), (x + c * .28, y + q * .28, z0 + 1.1 * s)], [.05 * s, .035 * s, .04 * s, .05 * s], 6, BRONZE)
        p.ball((x + c * .42, y + q * .42, z0 + .05 * s), .085 * s, BRONZE, 1)
    keep = p.m
    p.m = keep @ Matrix.Translation((x, y, z0))
    p.lathe([(r * s, z * s) for r, z in ((.12, 1.02), (.34, 1.10), (.52, 1.30), (.56, 1.46), (.60, 1.48), (.60, 1.54), (.50, 1.52), (.44, 1.36))], 24, BRONZE)
    p.lathe([(r * s, z * s) for r, z in ((.605, 1.485), (.625, 1.50), (.625, 1.52), (.605, 1.535))], 24, GOLD)
    p.lathe([(.46 * s, 1.40 * s), (.25 * s, 1.50 * s), (0, 1.53 * s)], 14, EMBER, lambda a, zz, r: r * (1 + .1 * math.sin(a * 5)))
    c = p.m @ Vector((0, 0, 1.5 * s))
    W.extras.setdefault("fires", []).append([round(c.x, 2), round(c.z, 2), round(-c.y, 2), s])
    p.m = keep


# ---------------------------------------------------------------- roofs and beams
def tiles(p, x0, x1, y0, y1, z0, z1):
    """Roof slope rising from the eave x0 to the ridge x1, with real cover tiles."""
    run = math.hypot(x1 - x0, z1 - z0)
    keep = p.mapping
    p.mapping = lambda q, n: (q.y, (q.x - x0) / (x1 - x0) * run)
    up(p.grid([[(x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t) for y in (y0, y1)] for t in (i / 6 for i in range(7))], ROOF, False))
    nx, nz = (z0 - z1) / run, (x1 - x0) / run
    if nz < 0:
        nx, nz = -nx, -nz
    k = max(2, round((y1 - y0) / .48))
    for i in range(k + 1):
        y = y0 + (y1 - y0) * i / k
        rows = [[(cx + nx * .115 * math.sin(PI * u / 4), y + .105 * math.cos(PI * u / 4), cz + nz * .115 * math.sin(PI * u / 4)) for u in range(5)] for cx, cz in ((x0, z0), (x1, z1))]
        for f in p.grid(rows, ROOF, True):
            c = p.m.inverted() @ f.calc_center_median()
            t = (c.x - x0) / (x1 - x0)
            axis = Vector((c.x, y, z0 + (z1 - z0) * t))
            if (p.m.to_3x3() @ (c - axis)).dot(f.normal) < 0:
                f.normal_flip()
        p.ball((x0 + nx * .05, y, z0 + nz * .05 + .02), .115, WARM, 1, (.5, 1, 1.2))
    p.mapping = keep


def entablature(p, w, d, z, h, order):
    """Beam, frieze and cornice round a rectangle w by d, carried by columns that end at z. Returns the top."""
    a, f, c, t = h * .36, h * .36, h * .28, .5
    hx, hy = w / 2, d / 2
    for s in (-1, 1):
        for x, y, sx, sy in ((0, s * hy, w + t * 2, t * 2), (s * hx, 0, t * 2, d - t * 2)):
            p.box((x, y, z + a / 2), (sx, sy, a), WHITE, .012)
            p.box((x, y, z + a * .97), (sx + .09, sy + .09, a * .13), WARM, .012)
            p.box((x, y, z + a + f / 2), (sx - .05, sy - .05, f), WHITE if order == "ionic" else BLUEM, .01)
    e = t - .025
    sides = (("x", hx, hy), ("y", hy, hx))
    if order == "ionic":
        corners = ((-hx - e, -hy - e), (hx + e, -hy - e), (hx + e, hy + e), (-hx - e, hy + e))
        for i in range(4):
            band(p, corners[i], corners[(i + 1) % 4], z + a * 1.04 + .03, z + a + f - .03, .03)
    else:  # triglyphs with gilded discs between
        for along, half, other in sides:
            k = max(2, round((half + t) * 2 / 1.15))
            for i in range(k + 1):
                u = -(half + t) + (half + t) * 2 * i / k
                for s in (-1, 1):
                    for g in (-1, 0, 1):
                        q = u + g * .145
                        p.box((q, s * (other + t), z + a + f / 2) if along == "x" else (s * (other + t), q, z + a + f / 2), (.10, .12, f * .94) if along == "x" else (.12, .10, f * .94), WHITE, .02)
                    if i < k:
                        m = u + (half + t) / k
                        p.ball((m, s * (other + t), z + a + f / 2) if along == "x" else (s * (other + t), m, z + a + f / 2), f * .30, GOLD, 2, (1, .22, 1) if along == "x" else (.22, 1, 1))
    top = z + a + f
    p.box((0, 0, top + c * .18), (w + t * 2 + .22, d + t * 2 + .22, c * .36), WARM, .012)
    for along, half, other in sides:  # dentils
        k = int((half + t) * 2 / .27)
        for i in range(k + 1):
            u = -(half + t) + (half + t) * 2 * i / k
            for s in (-1, 1):
                p.box((u, s * (other + t + .17), top + c * .22) if along == "x" else (s * (other + t + .17), u, top + c * .22), (.13, .16, c * .34), WHITE)
    p.box((0, 0, top + c * .68), (w + t * 2 + .95, d + t * 2 + .95, c * .62), WHITE, .035)
    return top + c


def gable_roof(p, w, d, z, rise, relief=None):
    """Ridge along y, pediments facing both ends."""
    hx, hy = w / 2 + .98, d / 2 + .98
    for s in (-1, 1):
        tiles(p, s * hx, 0, -hy + .30, hy - .30, z + .10, z + rise + .10)
        p.prism([(-hx + .5, z), (hx - .5, z), (0, z + rise - .20)], s * (hy - .62) - .10, s * (hy - .62) + .10, BLUEM)
        ang, l = math.atan2(rise, hx), math.hypot(hx, rise)
        for side in (-1, 1):
            p.box((side * hx / 2, s * (hy - .22), z + rise / 2 + .06), (l + .12, .62, .26), WHITE, .03, (0, side * ang, 0))
            p.box((side * hx / 2, s * (hy - .16), z + rise / 2 + .24), (l + .2, .72, .10), WARM, .02, (0, side * ang, 0))
            palmette(p, (side * (hx - .1), s * (hy - .2), z + .28), .20 + .24 * rise)
        palmette(p, (0, s * (hy - .2), z + rise + .25), .35 + .33 * rise)
        y = s * (hy - .50)  # relief standing proud of the pediment
        if relief == "sun":
            q, c = rise * .30, (0, y, z + rise * .36)
            p.ball(c, q * .52, GOLD, 3, (1, .35, 1))
            for i in range(16):
                a, l = TAU * i / 16, q * (1.5 if i % 2 == 0 else 1.1)
                p.tube([(math.cos(a) * q * .55, y, c[2] + math.sin(a) * q * .55), (math.cos(a) * l, y, c[2] + math.sin(a) * l)], [.07, .012], 5, GOLD)
            for side in (-1, 1):  # laurel sprays filling the corners
                stem = [(side * (q * 1.6 + (hx - 2.2 - q * 1.6) * t), y, z + .30 + rise * .16 * (1 - t) + .10 * math.sin(t * 6)) for t in (i / 10 for i in range(11))]
                p.tube(stem, [.05 * (1 - .06 * i) for i in range(11)], 5, GOLD)
                for i, (x, yy, zz) in enumerate(stem[:-1]):
                    for u in (-1, 1):
                        l = .42 * (1 - .05 * i)
                        p.ball((x + side * l * .4, yy, zz + u * l * .45), l * .5, GOLD, 1, (1, .28, .40), rot=(0, -side * u * .7, 0))
        elif relief == "shield":
            p.ball((0, y, z + rise * .38), rise * .22, BRONZE, 3, (1, .35, 1))
            p.star((0, y, z + rise * .38), rise * .17, rise * .06, rise * .22, GOLD, 8)


def steps(p, w, d, count=3, rise=.30, tread=.42):
    for i in range(count):
        grow = (count - 1 - i) * tread * 2
        p.box((0, 0, rise * (i + .5) - .25), (w + grow, d + grow, rise + .5), WHITE if i % 2 else WARM, .025)


def steps_walk(name, x, y, z, yaw, w, d, count=3, rise=.30, tread=.42):
    """The same steps as paws feel them: one slope all round."""
    s = Part()
    s.m = at(x, y, z, yaw)
    rows = []
    for grow, h in ((.05, count * rise + .01), (count * tread + .10, -.06)):
        hx, hy = w / 2 + grow, d / 2 + grow
        rows.append([(-hx, -hy, h), (hx, -hy, h), (hx, hy, h), (-hx, hy, h)])
    up(s.faces([tuple(s.v(*q) for q in rows[0])], WHITE, False, fix=False))
    up(s.grid(rows, WHITE, False, wrap=True))
    W.add("walk-hidden-" + name, s, (x, y, z), walk=True, solid=False)


# ---------------------------------------------------------------- small things, instanced
def amphora():
    p = Part()
    prof = [(.16, 0), (.20, .05), (.10, .12), (.30, .42), (.43, .80), (.42, 1.02), (.26, 1.24), (.13, 1.36), (.12, 1.56), (.21, 1.64), (.21, 1.70), (.12, 1.70)]

    def girth(z):
        for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
            if z0 <= z <= z1 and z1 > z0:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0) + .006
        return .1
    p.lathe(prof, 28, CLAY)
    for a, b in ((.12, .34), (.86, 1.00), (1.18, 1.30)):
        p.lathe([(girth(a + (b - a) * t / 4), a + (b - a) * t / 4) for t in range(5)], 28, INK_)
    for i in range(14):
        a = TAU * i / 14
        p.box((math.cos(a) * .425, math.sin(a) * .425, .70), (.03, .10, .14), INK_, rot=(0, 0, a))
    for s in (-1, 1):
        p.tube([(s * .13, 0, 1.52), (s * .34, 0, 1.50), (s * .40, 0, 1.25), (s * .36, 0, 1.08)], .035, 6, INK_)
    W.proto("amphora", p, angle=40, ao=.4)


def baluster():
    p = Part()
    p.lathe([(.10, 0), (.10, .05), (.055, .10), (.11, .26), (.105, .34), (.045, .52), (.09, .60), (.10, .66)], 10, WHITE)
    W.proto("baluster", p, ao=.4)


def stele():
    """Marker stone with a gilded crown."""
    p = Part()
    p.box((0, 0, .18), (.95, .70, .36), WHITE, .03)
    p.box((0, 0, 1.15), (.62, .34, 1.7), BLOCK, .02)
    p.box((0, 0, 2.04), (.78, .46, .12), WHITE, .02)
    palmette(p, (0, 0, 2.08), .55)
    for i in range(12):
        a = TAU * i / 12
        p.ball((math.cos(a) * .18, -.19, 1.45 + math.sin(a) * .18), .05, GOLD, 1, (1, .5, 1.5), rot=(0, -a, 0))
    W.proto("stele", p, angle=40, ao=.4)
