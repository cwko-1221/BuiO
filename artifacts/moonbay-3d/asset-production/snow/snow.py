"""blender -b --factory-startup -P snow.py -- <dir with heights.npy and land.json, also the out dir>: what stands in the
Snow Kingdom. Places are in metres from the middle of the isle, as in land.py; parts are modelled in Blender's frame
(x right, -y front, z up) and put in their place with at().
"""
import json
import random
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parent.parent / "realms")]
from realm_kit import *  # noqa: E402,F403
from realm_kit import PI, TAU, Matrix, Palette, Part, Vector, World, at, far_copy, math, noise, np, out_dir, reset  # noqa: E402
import castle as ice_castle  # noqa: E402
import works  # noqa: E402

out = out_dir()
heights = np.load(out / "heights.npy")
land = json.loads((out / "land.json").read_text("utf8"))
HX, HZ = -land["low"][0], -land["low"][1]
FLAT = land["flats"]


def Y(x, z):
    u, v = (x + HX) / .5, (z + HZ) / .5
    i, j = max(0, min(int(u), heights.shape[1] - 2)), max(0, min(int(v), heights.shape[0] - 2))
    u, v = min(1, u - i), min(1, v - j)
    return float((heights[j, i] * (1 - u) + heights[j, i + 1] * u) * (1 - v) + (heights[j + 1, i] * (1 - u) + heights[j + 1, i + 1] * u) * v)


def steep(x, z, r=1.0):
    return math.hypot(Y(x + r, z) - Y(x - r, z), Y(x, z + r) - Y(x, z - r)) / (2 * r)


def coast(x, z):
    c, e = land["coast"], max(0.0, x)
    xx = x - c["east"][0] * e * e / (e + c["east"][1])
    side = c["north"] if z < 0 else c["south"]
    zz = z / c["squash"] / (1 + side[0] * e / (e + side[1]))
    a = math.atan2(zz, xx)
    return c["r"] + sum(q * math.sin(k * a + f) for k, q, f in c["waves"]) - math.hypot(xx, zz)


reset()
P = Palette()
SNOW, SNOW2 = P("f7faff", mat="snow"), P("e3edfb", mat="snow")
ICE, ICE_D, ICE_L = P("d4efff", mat="ice"), P("86c4ec", mat="ice"), P("ffffff", .10, mat="ice")
LOG, LOG_D, PLANK = P("a5714a", mat="shipwood", vary=.12), P("6d4630", mat="shipwood"), P("c08a5a", mat="shipwood", vary=.1)
STONE, STONE_D = P("b9c0cc", mat="ashlar"), P("8c94a4", mat="ashlar")
GOLD = P("ffffff", .05, mat="gold")
# The castle's ice: blue at the foot, clear towards the tips.
ICE_C, ICE_CD = P("dcf1ff", top="ffffff", span=(18, 44), mat="ice"), P("97cdf0", top="dff3ff", span=(20, 56), mat="ice")
WARM = P("ffd08a", .6)
GLOW, GLOW2, AQUA = P("ffbe62", .95), P("ffe3a6", .95), P("7fe6ff", .95)
RED, BLUE, GREEN, CREAM, IRON = P("c93a3a"), P("2f6fb8"), P("2f7a55"), P("f4ead8"), P("4a5261")
# Lacquer, bare metal and glass, for the lift, the garage and the race.
WORKS = dict(SNOW=SNOW, ICE=ICE, STONE=STONE, PLANK=PLANK, LOG_D=LOG_D, WHITE_G=P("f4f7fb", mat="gloss"), RED_G=P("c8262a", mat="gloss"), BLACK_G=P("141922", mat="gloss"), METAL=P("c9d2dd", mat="chrome"),
             STEEL_D=P("6f7a88", mat="chrome"), PANE=P("a9d4ea", mat="glass"), WARM=P("ffd9a0", .9), WARM_WALL=P("e8b878", .35), CYAN=P("49e0ff", .95), SIGNAL=P("ff9a2e", .95), SIGNAL_P=P("f2c21c"), SEAT=P("2b2a2e"), BLUE_P=P("1f55c4", mat="gloss"))
NEEDLE, NEEDLE_L, BARK = P("1f5145", vary=.2), P("2f6b55", vary=.2), P("5a4132")
ROCK, WHITE, CARROT = P("c3c9d6", vary=.15, mat="cliff"), P("ffffff"), P("f08a2c")
POWDER, POWDER2 = P("f3f7ff"), P("dfe9fa")
W = World("snow", P, "4d6796", ao=.62, reach=3.0)
rng = random.Random(1219)


def put(x, z, yaw=0.0, y=None, s=1.0):
    return at(x, Y(x, z) if y is None else y, z, yaw, s)


def facing(x, z, tx, tz):
    return math.atan2(tx - x, tz - z)


def lump(p, x, y, z, rx, ry, rz, mat=None, sub=2):
    """A cushion of snow."""
    p.ball((x, y, z), 1, SNOW if mat is None else mat, sub, (rx, ry, rz), rough=.10, freq=1.7, seed=rng.random() * 9)


def icicles(p, x0, x1, y, z, step=.34, long=.5):
    n = int(abs(x1 - x0) / step)
    for i in range(n + 1):
        if rng.random() < .25:
            continue
        x = x0 + (x1 - x0) * (i + rng.uniform(-.2, .2)) / max(1, n)
        p.tube([(x, y, z + .05), (x, y, z - long * rng.uniform(.35, 1.1))], [.045, 0], 4, ICE, caps=False)


# ---------------------------------------------------------------- houses
smoke = []


def window(p, x, y, z, w, h, paint, back=False):
    s = -1 if not back else 1
    p.box((x, y + s * .02, z), (w, .1, h), GLOW)
    p.box((x, y + s * .09, z), (.07, .06, h), PLANK)
    p.box((x, y + s * .09, z), (w, .06, .07), PLANK)
    for k in (-1, 1):
        p.box((x + k * (w / 2 + .05), y + s * .08, z), (.1, .12, h + .2), PLANK)
        p.box((x + k * (w / 2 + .32), y + s * .06, z), (.40, .07, h + .1), paint, .02)
    p.box((x, y + s * .12, z - h / 2 - .08), (w + .3, .26, .1), PLANK)
    lump(p, x, y + s * .14, z - h / 2, w * .58, .15, .10, sub=1)


def chalet(x, z, yaw, w, d, h, rise, paint, name, porch=True, chimney=1):
    """Logs below, a steep roof deep in snow, warm windows."""
    p = Part()
    y = min(Y(x + a, z + b) for a in (-2, 0, 2) for b in (-2, 0, 2))
    p.m = at(x, y, z, yaw)
    p.box((0, 0, .1), (w + .5, d + .5, .9), STONE, .06)
    p.box((0, 0, .5 + h / 2), (w - .12, d - .12, h), LOG_D)
    rows = int(h / .42)
    for k in range(rows):
        q = .5 + (k + .5) * h / rows
        for s in (-1, 1):
            p.tube([(-w / 2 - .28, s * d / 2, q), (w / 2 + .28, s * d / 2, q)], .225, 7, LOG)
            p.tube([(s * w / 2, -d / 2 - .28, q + .2), (s * w / 2, d / 2 + .28, q + .2)], .225, 7, LOG)
    top, over = .5 + h, .95
    p.prism([(-w / 2, top), (w / 2, top), (0, top + rise)], -d / 2 + .08, d / 2 - .08, PLANK)
    slope, run = math.atan2(rise, w / 2), math.hypot(rise, w / 2)
    for s in (-1, 1):
        long = run + over
        mx, mz = s * (w / 4 + math.cos(slope) * over / 2), top + rise / 2 - math.sin(slope) * over / 2
        p.box((mx, 0, mz + .10), (long, d + 1.5, .16), LOG_D, .03, (0, s * slope, 0))
        # The snow on it: thick, thinning at the eaves.
        section = []
        for k in range(8):
            t = k / 7
            section.append((t * long, .55 * (1 - .75 * max(0, t - .72) / .28) * (.8 + .2 * math.sin(t * 5 + s))))

        def snow_at(yy, t, thick, end):
            px, pz = s * math.cos(slope) * t, top + rise - math.sin(slope) * t
            q = .18 + thick * end * (1 + .12 * math.sin(yy * 2.1 + t))
            return px + s * math.sin(slope) * q * .75, yy, pz + math.cos(slope) * q + .05

        ends = (-d / 2 - .85, -d / 2 - .6, -d / 4, 0, d / 4, d / 2 + .6, d / 2 + .85)
        p.grid([[snow_at(yy, t, thick, .25 if abs(yy) > d / 2 + .7 else 1) for t, thick in section] for yy in ends], SNOW, True, fix=True)
        for yy in (ends[0], ends[-1]):
            p.grid([[(s * math.cos(slope) * t, yy, top + rise - math.sin(slope) * t + .12), snow_at(yy, t, thick, .25)] for t, thick in section], SNOW, True, fix=True)
        ex, ez = s * (math.cos(slope) * long), top + rise - math.sin(slope) * long
        keep, p.m = p.m, p.m @ Matrix.Rotation(PI / 2, 4, "Z")
        icicles(p, -d / 2 - .5, d / 2 + .5, -ex, ez + .08)
        p.m = keep
    p.tube([(0, -d / 2 - .9, top + rise + .62), (0, d / 2 + .9, top + rise + .62)], .30, 8, SNOW)
    # Front: door, windows, a round light in the gable.
    f = -d / 2 - .2
    p.box((0, f - .05, 1.55), (1.35, .16, 2.2), paint, .04)
    p.box((0, f - .02, 1.6), (1.65, .14, 2.45), PLANK)
    p.ball((.42, f - .18, 1.5), .07, GOLD, 1)
    p.box((0, f - .15, 2.15), (.6, .06, .42), GLOW)
    for s in (-1, 1):
        if w > 5:
            window(p, s * w * .31, f, 1.95, .95, 1.1, paint)
        window(p, s * w * .22, d / 2 + .2, 1.95, .9, 1.0, paint, back=True)
    p.prism([(math.cos(TAU * i / 10) * .48, top + rise * .42 + math.sin(TAU * i / 10) * .48) for i in range(10)], -d / 2 - .02, -d / 2 + .1, GLOW)
    p.star((0, -d / 2 - .06, top + rise * .42), .5, .12, .06, PLANK, 4, 0)
    if porch:
        p.box((0, f - .95, .42), (w * .72, 1.8, .16), PLANK, .02)
        for s in (-1, 1):
            p.tube([(s * w * .33, f - 1.7, .4), (s * w * .33, f - 1.7, 2.95)], .11, 6, LOG)
            p.box((s * w * .26, f - 1.75, 1.2), (w * .16, .08, .1), LOG)
        p.box((0, f - .95, 3.05), (w * .78, 2.1, .12), LOG_D, .02, (.12, 0, 0))
        lump(p, 0, f - .95, 3.2, w * .40, 1.08, .26)
        for k in range(2):
            p.box((0, f - 2.05 - .34 * k, .28 - .16 * k), (1.6, .36, .16), PLANK)
    for k in range(chimney):
        cx, cy = w * .24, d * (.18 - .3 * k)
        p.box((cx, cy, top + rise * .72), (.85, .85, rise * .95 + .9), STONE, .04)
        p.box((cx, cy, top + rise * 1.2 + .45), (1.05, 1.05, .16), STONE_D, .03)
        lump(p, cx, cy, top + rise * 1.2 + .58, .52, .52, .16, sub=1)
    # Drifts against the walls.
    for s in (-1, 1):
        lump(p, s * (w / 2 + .25), d * .1, .15, .8, d * .42, .65)
    lump(p, -w * .34, d / 2 + .3, .15, w * .3, .8, .75)
    W.add(name, p, angle=48)
    W.wall(x, y, z, w + .5, top + rise * .6, d + .5, yaw)
    c, s_ = math.cos(yaw), math.sin(yaw)
    spot = lambda a, b: (x + a * c - b * s_, z - a * s_ - b * c)  # a to the right, b to the back, in the house's own frame
    if porch:
        for s in (-1, 1):
            px, pz = spot(s * w * .33, f - 1.7)
            W.wall(px, y, pz, .3, 3, .3, yaw, False, True)
    sx, sz = spot(w * .24, d * .18)
    smoke.append([round(sx, 2), round(y + top + rise * 1.2 + .9, 2), round(sz, 2)])


VX, VZ = FLAT["village"][0], FLAT["village"][1]
for name, x, z, w, d, h, rise, paint, porch, ch in (
        ("house-lodge", -101.5, 44, 10.5, 7.5, 3.4, 4.2, RED, True, 2), ("house-red", -77, 58.5, 6.4, 5.8, 2.7, 3.4, RED, True, 1),
        ("house-blue", -97, 12.5, 6.2, 5.6, 2.6, 3.3, BLUE, True, 1), ("house-green", -54.5, 47, 6.2, 5.6, 2.6, 3.5, GREEN, False, 1)):
    chalet(x, z, facing(x, z, VX - 2, VZ - 1), w, d, h, rise, paint, name, porch, ch)

# ---------------------------------------------------------------- the bridge from the summer side
X0, X1, BZ = -188.6, -105.5, 27.0  # from the village's shore to the isle's landing
DECK0, DECK1 = 2.32, FLAT["landing"][3]


def deck_y(x):
    t = (x - X0) / (X1 - X0)
    return DECK0 + (DECK1 - DECK0) * t + 3.1 * math.sin(PI * t) ** 1.2


lamps = []
deck, span = Part(), Part()
n = 64
step_x = lambda i: X0 + (X1 - X0) * i / n
deck.mapping = lambda q, _n: (q.y, q.x)
for f in deck.grid([[(step_x(i), -BZ + s * 2.35, deck_y(step_x(i))) for s in (-1, 1)] for i in range(n + 1)], PLANK, False):
    if f.normal.z < 0:
        f.normal_flip()
W.add("walk-bridge", deck, walk=True, solid=False)
for i in range(n):
    xa, xb = step_x(i), step_x(i + 1)
    ya, yb = deck_y(xa), deck_y(xb)
    for s in (-1, 1):
        span.tube([(xa, -BZ + s * 2.4, ya - .12), (xb, -BZ + s * 2.4, yb - .12)], .16, 5, LOG, caps=False)
    # Snow creeps in from the edges, more and more of it towards the isle.
    t = (i + .5) / n
    if t > .28:
        for s in (-1, 1):
            lump(span, (xa + xb) / 2, -BZ + s * 2.2, (ya + yb) / 2 - .03, .85, (t - .25) * rng.uniform(.5, 1.15), .05 + .13 * t, sub=1)
posts = 24
for i in range(posts + 1):
    x = X0 + .9 + (X1 - X0 - 1.8) * i / posts
    y, t = deck_y(x), i / posts
    for s in (-1, 1):
        span.tube([(x, -BZ + s * 2.4, y - .9), (x, -BZ + s * 2.4, y + 1.15)], .12, 6, LOG)
        if t > .2:
            lump(span, x, -BZ + s * 2.4, y + 1.18, .17, .17, .07 + .08 * t, sub=1)
        if i < posts:
            x2 = X0 + .9 + (X1 - X0 - 1.8) * (i + 1) / posts
            for up, r in ((.98, .045), (.55, .035)):
                span.tube([(x + (x2 - x) * q, -BZ + s * 2.4, y + (deck_y(x2) - y) * q + up - .18 * math.sin(PI * q)) for q in (0, .33, .67, 1)], r, 4, CREAM, caps=False)
        if i % 4 == 2:
            span.tube([(x, -BZ + s * 2.4, y + 1.1), (x, -BZ + s * 2.4, y + 2.4), (x, -BZ + s * 2.0, y + 2.55)], [.07, .055, .045], 5, IRON)
            span.box((x, -BZ + s * 1.95, y + 2.25), (.26, .26, .36), GLOW, .04)
            lamps.append([round(x, 2), round(y + 2.25, 2), round(BZ - s * 1.95, 2)])
            span.box((x, -BZ + s * 1.95, y + 2.47), (.36, .36, .07), IRON)
    if i % 4 == 0:
        ice = t > .45
        for s in (-1, 1):
            span.tube([(x, -BZ + s * 2.0, y - .2), (x, -BZ + s * 2.25, -2), (x, -BZ + s * 2.5, -11)], [.28, .34, .42], 7, ICE if ice else STONE)
            if ice:
                lump(span, x, -BZ + s * 2.25, .05, .95, .95, .22, SNOW2, 1)
        span.box((x, -BZ, y - .45), (.34, 5.0, .3), LOG_D)
for i in range(0, n, 2):
    xa, xb = step_x(i), step_x(i + 2)
    for s in (-1, 1):
        W.wall((xa + xb) / 2, min(deck_y(xa), deck_y(xb)) - .5, BZ + s * 2.48, xb - xa + .1, 1.75, .22, 0, False, True)
W.add("bridge", span)

# The gate at its end.
GATE_I, GATE_D = P("a9dbfb", top="f2faff", span=(4, 15), mat="crystal"), P("5aa9e6", top="d9f1ff", span=(5, 16), mat="crystal")
gate = Part()
GX, GZ, gy = -101.0, 27.0, Y(-101, 27)
gate.m = at(GX, gy, GZ, -PI / 2)
for s in (-1, 1):
    keep, gate.m = gate.m, gate.m @ Matrix.Translation((s * 3.7, 0, 0))
    gate.lathe([(1.15, -.5), (1.15, .4), (.85, .6), (.74, 4.6), (1.0, 4.9), (1.0, 5.4)], 6, GATE_I, smooth_=False)
    gate.lathe([(.82, 5.4), (.45, 7.0), (0, 9.4)], 6, GATE_D, smooth_=False)
    for k in range(6):
        a = TAU * (k + .5) / 6
        gate.tube([(math.cos(a) * .95, math.sin(a) * .95, 5.2), (math.cos(a) * 1.15, math.sin(a) * 1.15, 6.3 + .4 * (k % 2))], [.17, 0], 4, GATE_I)
    lump(gate, 0, 0, .1, 1.7, 1.6, .55)
    gate.ball((0, -1.05, 3.6), .26, GLOW2, 1)
    lamps.append([GX - 1.05, round(gy + 3.6, 2), round(GZ + s * 3.7, 2)])
    gate.m = keep
gate.arch(2.75, 4.6, 2.3, .75, .62, 12, GATE_I)
gate.arch(2.95, 4.75, 2.45, .5, .9, 12, GATE_D)
for i in range(9):
    a = PI * (i + .5) / 9
    gate.tube([(-math.cos(a) * 3.6, 0, 4.75 + math.sin(a) * 3.1), (-math.cos(a) * 4.0, 0, 4.75 + math.sin(a) * (3.9 + .8 * math.sin(a)))], [.2, 0], 4, GATE_I)
W.add("gate", gate)
for s in (-1, 1):
    W.wall(GX, gy, GZ + s * 3.7, 2.1, 7, 2.1, 0, True)

# ---------------------------------------------------------------- the ice castle
CX, CZ, CY = FLAT["castle"][0], FLAT["castle"][1], FLAT["castle"][3]
CYAW = math.atan2(-24, 20)
castle, crown, floor = Part(), Part(), Part()
CRYSTAL = lambda foot, tip, glow=0.0, lo=16, hi=62: P(foot, glow, top=tip, span=(lo, hi), mat="crystal")
keep_ = ice_castle.Castle((castle, crown, floor), dict(
    CLEAR=CRYSTAL("a9dbfb", "eef9ff"), DEEP=CRYSTAL("4f9fdc", "a8dcfb"), LIGHT=CRYSTAL("e9f7ff", "ffffff", .06), SPIRE=CRYSTAL("5aa9e6", "d9f1ff", 0, 26, 66), FLOOR=P("a6d6f4", mat="ice"), AQUA_ICE=CRYSTAL("59cdea", "b8f2ff", .22),
    SNOW=SNOW, GOLD=GOLD, WARM=P("ffc871", .72), GLOW2=P("ffdf9a", .85), AQUA=AQUA, ROSE=P("8fe0ff", .72), BANNER=P("24489c"), CUSHION=P("b8242c")), at(CX, CY, CZ, CYAW), rng, lump)
keep_.build()
for x, y, w, h, d, turn, round_ in keep_.walls:
    c, s = math.cos(CYAW), math.sin(CYAW)
    W.wall(CX + x * c - y * s, CY, CZ - x * s - y * c, w, h, d, CYAW + turn, round_)
for x, y, z in keep_.lamps:
    c, s = math.cos(CYAW), math.sin(CYAW)
    lamps.append([round(CX + x * c - y * s, 2), CY + z, round(CZ - x * s - y * c, 2)])
W.add("walk-castle", floor, walk=True)
W.add("castle", castle, angle=30)
W.add("crown", crown)

# ---------------------------------------------------------------- the frozen fall over the lake
fall = Part()
lx, lz, ly = FLAT["lake"][0], FLAT["lake"][1], FLAT["lake"][3]
for k, (a0, wide) in enumerate(((-.62, 6.5), (-1.0, 4.2), (-.2, 3.6))):
    ux, uz = math.cos(a0), math.sin(a0)
    run = [(lx + ux * q, lz + uz * q) for q in np.arange(13.5, 34, .8)]
    ys = [Y(*q) for q in run]
    top = next((i for i in range(len(ys)) if ys[i] > 33), len(ys) - 1)
    run, rows = run[:top + 1], []
    for i, (x, z) in enumerate(run):
        t, row = i / max(1, len(run) - 1), []
        for j in range(15):
            s = (j / 14 - .5) * wide * (1.15 - .45 * t)
            rib = .75 * abs(math.sin(j * 2.1 + k)) + .5 * noise.noise(Vector((j * .7, i * .25, k * 3)))
            rim = 1 - abs(j / 7 - 1) ** 3
            px, pz, lift = x - uz * s, z + ux * s, (.15 + rib * .9) * rim
            row.append((px - ux * lift, -(pz - uz * lift), max(Y(px, pz), ly - .4) + lift * .75 - (1 - rim) * .5))
        rows.append(row)
    for f in fall.grid(rows, ICE, True):
        if f.normal.dot(Vector((-ux, uz, .5))) < 0:
            f.normal_flip()
W.add("icefall", fall, angle=60)

# ---------------------------------------------------------------- the lift from the village to the summit
BOTTOM = (-73.5, 13.5)
TOP = (land["runs"]["dragon"]["path"][0][0] - 12.5, land["runs"]["dragon"]["path"][0][2] - .5)
line = Part()
long = math.hypot(TOP[0] - BOTTOM[0], TOP[1] - BOTTOM[1])
ux, uz = (TOP[0] - BOTTOM[0]) / long, (TOP[1] - BOTTOM[1]) / long
LYAW, GAUGE, SAG = math.atan2(ux, uz), 1.75, 1.1
masts, boards = [], []
for t in (0, .11, .22, .33, .44, .55, .66, .77, .88, 1):
    if 0 < t < 1:  # no mast on a run: to the nearest place beside it
        free_ = lambda q: all(min(math.hypot(BOTTOM[0] + ux * long * q - w[0], BOTTOM[1] + uz * long * q - w[2]) for w in r["path"]) > r["width"] / 2 + 1.6 for r in land["runs"].values())
        t = min((t + k * .004 for k in range(-20, 21) if free_(t + k * .004)), key=lambda q: abs(q - t))
    x, z = BOTTOM[0] + ux * long * t, BOTTOM[1] + uz * long * t
    masts.append([x, z, Y(x, z) + (4.25 if t in (0, 1) else 8.0)])
for _ in range(140):  # no mast far below the line between its neighbours, and the land everywhere well beneath the chairs
    for a, b, c in zip(masts, masts[1:], masts[2:]):
        b[2] = max(b[2], (a[2] + c[2]) / 2 - 2.2)
    for i, (a, b) in enumerate(zip(masts, masts[1:])):
        for q in np.linspace(.12, .88, 9):
            need = Y(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q) + 5.9 - (a[2] + (b[2] - a[2]) * q)
            if need > 0:
                if i > 0:
                    a[2] += need * .6
                if i + 1 < len(masts) - 1:
                    b[2] += need * .6
for i, (x, z, y) in enumerate(masts):
    g = Y(x, z)
    line.m = at(x, g, z, LYAW)
    h = y - g
    if 0 < i < len(masts) - 1:
        line.tube([(0, 0, -.8), (0, 0, h - .2)], [.42, .24], 8, IRON)
        line.box((0, 0, h - .15), (GAUGE * 2 + .5, .34, .3), RED, .04)
        for s in (-1, 1):
            for q in (-.5, 0, .5):
                line.ball((s * GAUGE, q, h - .12), .17, IRON, 1, (.4, 1, 1))
        lump(line, 0, 0, .05, .95, .95, .4, sub=1)
        lump(line, 0, 0, h + .05, GAUGE, .2, .12, sub=1)
        W.wall(x, g, z, .9, 6, .9, 0, True, True)
        continue
    # A station faces the way the chairs go; its cabin stands behind.
    turn = 0 if i == 0 else PI
    line.m = at(x, g, z, LYAW + turn)
    works.station(line, WORKS, h, GAUGE)
    c, s_ = math.cos(LYAW + turn), math.sin(LYAW + turn)
    for sx, b, w, hh, d in ((-3.15, 2.65, 1.2, 4, 1.6), (3.15, 2.65, 1.2, 4, 1.6), (0, 4.45, 3.5, 3.0, 2.4), (1.98, 2.45, .3, 1.3, .3), (-2.35, 1.98, .14, 1, 1.7), (2.35, 1.98, .14, 1, 1.7)):
        W.wall(x + sx * c - b * s_, g, z - sx * s_ - b * c, w, hh, d, LYAW + turn, False, hh < 2)
    W.wall(x, g + h + 1.30, z, 8.2, 1.15, 6.8, LYAW + turn)
    fx_, fz_ = x - 2.79 * s_, z - 2.79 * c  # over the cabin's brim
    boards.append([round(fx_, 3), round(g + 3.18, 3), round(fz_, 3), round(LYAW + turn, 4)])
    lamps.append([round(fx_, 2), round(g + 2.5, 2), round(fz_, 2)])
W.add("lift", line)
cable = Part()
for s in (-1, 1):
    pts = []
    for a, b in zip(masts, masts[1:]):
        for q in (0, .25, .5, .75):
            pts.append((a[0] + (b[0] - a[0]) * q + uz * s * GAUGE, -(a[1] + (b[1] - a[1]) * q - ux * s * GAUGE), a[2] + (b[2] - a[2]) * q - SAG * 4 * q * (1 - q)))
    last = masts[-1]
    pts.append((last[0] + uz * s * GAUGE, -(last[1] - ux * s * GAUGE), last[2]))
    cable.tube(pts, .045, 4, IRON, caps=False)
W.add("cable", cable, solid=False, ao=0)

# ---------------------------------------------------------------- the village green, the sled stands, the meadow
green = Part()
fx, fz = -84, 37
green.m = put(fx, fz)
for k in range(11):
    a = TAU * k / 11
    green.ball((math.cos(a) * 1.15, math.sin(a) * 1.15, .12), .30, ROCK, 1, (1, 1, .8), rough=.1)
for k in range(5):
    a = TAU * k / 5
    green.tube([(math.cos(a) * .85, math.sin(a) * .85, .12), (-math.cos(a) * .12, -math.sin(a) * .12, .95)], .12, 6, BARK)
for k in range(4):
    a = TAU * k / 4 + .5
    keep, green.m = green.m, green.m @ Matrix.Translation((math.cos(a) * 3.1, math.sin(a) * 3.1, 0)) @ Matrix.Rotation(a + PI / 2, 4, "Z")
    green.tube([(-1.0, 0, .34), (1.0, 0, .34)], .32, 8, LOG)
    lump(green, .2, 0, .62, .7, .22, .08, sub=1)
    green.m = keep
    W.wall(fx + math.cos(a) * 3.1, Y(fx, fz), fz - math.sin(a) * 3.1, 2.0, .7, .7, a + PI / 2, False, True)
W.wall(fx, Y(fx, fz), fz, 2.5, .9, 2.5, 0, True, True)
# The great fir: boughs from fir.py, hung with glass, gold and lights, presents round its foot.
tx, tz = -90, 25
green.m = put(tx, tz)
W.wall(tx, Y(tx, tz), tz, 4.6, 8, 4.6, 0, True, True)
tips = json.loads((out / "xmas.json").read_text("utf8"))
BALLS = [P(q, mat="gloss") for q in ("c4161c", "e8b21e", "1d4fb8", "d8dee8", "0f7a4a", "b01868")]
BULBS = [P(q, 1.0) for q in ("ffd27a", "ff6a5a", "7fe6ff", "ffe9b0", "8dff9a")]
for i, (x, y, z, r) in enumerate(tips["balls"]):
    green.ball((x, y, z), r, BALLS[i * 7 % 6], 2)
    green.cyl((x, y, z + r * .92), (x, y, z + r * 1.22), r * .26, r * .22, 6, GOLD)
for i, (x, y, z) in enumerate(tips["bulbs"]):
    green.ball((x, y, z), .062, BULBS[i % 5], 1)
for way in tips["garlands"]:
    green.tube(way, [.052 + .022 * (i % 2) for i in range(len(way))], 5, GOLD, caps=False)
for x, y, z, a in tips["bows"]:
    keep, green.m = green.m, green.m @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(a + PI / 2, 4, "Z")
    for s in (-1, 1):
        green.tube([(0, 0, 0), (s * .16, -.05, .11), (s * .30, -.02, .06), (s * .27, 0, -.07), (0, 0, 0)], [.03, .07, .08, .06, .03], 5, BALLS[0], caps=False)
        green.tube([(0, 0, 0), (s * .10, -.03, -.22), (s * .17, 0, -.42)], [.03, .055, .05], 4, BALLS[0])
    green.ball((0, -.03, 0), .06, BALLS[1], 1)
    green.m = keep
TOP_ = tips["top"]
for k, (n, r0, r1, deep) in enumerate(((5, 1.02, .40, .10), (5, .78, .30, .30))):
    green.star((0, 0, TOP_ + .62), r0, r1, deep, (GOLD, GLOW2)[k], n)
for k in range(10):
    a = PI / 2 + TAU * (k + .5) / 10
    green.tube([(math.cos(a) * .42, 0, TOP_ + .62 + math.sin(a) * .42), (math.cos(a) * (1.15 + .25 * (k % 2)), 0, TOP_ + .62 + math.sin(a) * (1.15 + .25 * (k % 2)))], [.045, 0], 4, GOLD, caps=False)
for k in range(11):
    a, r = TAU * k / 11 + .2 * math.sin(k * 3), 2.35 + .42 * (k % 3)
    w, h = .55 + .16 * (k * 5 % 4), .42 + .14 * (k * 3 % 4)
    keep, green.m = green.m, green.m @ Matrix.Translation((math.cos(a) * r, math.sin(a) * r, 0)) @ Matrix.Rotation(a * 1.7 + k, 4, "Z")
    works.block(green, (0, 0, h / 2), (w, w * .86, h), BALLS[(k * 5 + 1) % 6], .03)
    works.block(green, (0, 0, h + .02), (w + .06, w * .86 + .06, .12), BALLS[(k * 5 + 1) % 6], .02)
    rib = BALLS[(k * 5 + 4) % 6] if k % 2 else GOLD
    green.box((0, 0, h / 2 + .035), (.10, w * .86 + .075, h + .09), rib)
    green.box((0, 0, h / 2 + .035), (w + .075, .10, h + .09), rib)
    for s in (-1, 1):
        green.tube([(0, 0, h + .08), (s * .13, 0, h + .24), (s * .24, 0, h + .16), (0, 0, h + .08)], [.025, .05, .045, .025], 5, rib, caps=False)
    if k % 3 == 0:
        lump(green, .05, 0, h + .08, w * .42, w * .34, .05, sub=1)
    green.m = keep
lump(green, 0, 0, -.12, 3.5, 3.4, .42)
for a, z, r in ((.3, 1.5, 3.1), (2.4, 2.3, 2.9), (4.5, 1.8, 3.0), (1.3, 4.2, 2.1), (3.5, 4.8, 1.9), (5.6, 4.4, 2.0), (.9, 7.0, 1.2), (3.9, 7.4, 1.1)):
    lamps.append([round(tx + math.cos(a) * r, 2), round(Y(tx, tz) + z, 2), round(tz - math.sin(a) * r, 2)])
lamps.append([tx, round(Y(tx, tz) + TOP_ + .6, 2), tz])
W.add("green", green)

# The snowmobiles' garage on the summit, behind the starting seats: whoever comes up by the lift finds them there.
(AX, AY, AZ), (BX, _, BZ_) = land["runs"]["dragon"]["path"][0], land["runs"]["dragon"]["path"][2]
DOWN = math.atan2(BX - AX, BZ_ - AZ)
ux_, uz_ = math.sin(DOWN), math.cos(DOWN)
SX, SZ, PITCH = AX - ux_ * 6.4, AZ - uz_ * 6.4, 2.6
shed, sleds = Part(), []
shed.m = put(SX, SZ, DOWN)
works.garage(shed, WORKS, 4, PITCH, (RED, BLUE, GREEN, P("f2a51c")))
sled_at = lambda a, b: (SX + a * uz_ - b * ux_, SZ - a * ux_ - b * uz_)  # a to the right, b to the back
for k in range(4):
    x, z = sled_at((k - 1.5) * PITCH, .1)
    sleds.append([round(x, 3), round(z, 3), round(DOWN, 4)])
    x, z = sled_at((k - 1.5) * PITCH + .92, 2.02)
    W.wall(x, Y(SX, SZ), z, .4, 1.4, .4, DOWN, False, True)
    lamps.append([round(SX + (k - 1.5) * PITCH * uz_, 2), round(Y(SX, SZ) + 3.7, 2), round(SZ - (k - 1.5) * PITCH * ux_, 2)])
x, z = sled_at(0, 2.5)
W.wall(x, Y(SX, SZ), z, 4 * PITCH + .5, 3.2, .5, DOWN)
# Its roof: nothing walks up there, but the camera must not sink into the snow on it.
x, z = sled_at(0, .1)
W.wall(x, Y(SX, SZ) + 3.50, z, 4 * PITCH + 1.4, 1.25, 5.9, DOWN)
W.add("shed", shed)

# A snowman twice as tall as a house door, to show what can be done.
big = Part()
bx, bz = -33, 92
big.m = put(bx, bz, facing(bx, bz, -44, 78))
for z, r in ((1.35, 1.6), (3.55, 1.18), (5.2, .86)):
    big.ball((0, 0, z), r, SNOW, 3, (1, 1, .94), rough=.03, freq=2, seed=z)
big.tube([(0, -.78, 5.2), (0, -1.75, 5.12)], [.17, .02], 8, CARROT)
for s in (-1, 1):
    big.ball((s * .30, -.76, 5.48), .11, IRON, 1)
    big.tube([(s * 1.05, 0, 3.8), (s * 1.9, -.2, 4.5), (s * 2.5, -.3, 4.9)], [.09, .07, .04], 5, BARK)
    big.tube([(s * 2.0, -.22, 4.55), (s * 2.25, -.1, 5.1)], [.05, .02], 4, BARK)
for k in range(5):
    a = (k - 2) * .24
    big.ball((math.sin(a) * .5, -.80 + abs(a) * .1, 4.98 + abs(a) * .35), .065, IRON, 1)
for k in range(3):
    big.ball((0, -1.15 + .04 * k, 3.1 + .42 * k), .11, IRON, 1)
big.lathe([(.98, 4.28), (1.06, 4.45), (.9, 4.6)], 16, RED)
big.box((.55, -.98, 3.95), (.36, .14, .95), RED, .05, (.12, 0, .25))
big.lathe([(1.15, 5.86), (1.18, 5.94), (.80, 6.0), (.76, 6.9), (0, 6.95)], 16, IRON)
big.lathe([(.81, 6.02), (.80, 6.28)], 16, RED)
W.add("great-snowman", big)
W.wall(bx, Y(bx, bz), bz, 3.0, 6, 3.0, 0, True, True)

for k, (x, z) in enumerate(((-62, 88), (-70, 76))):
    ig = Part()
    ig.m = put(x, z, facing(x, z, -42, 82))
    for j in range(6):
        t0, t1, r = j / 6 * PI / 2, (j + 1) / 6 * PI / 2, 2.3
        ig.lathe([(r * math.cos(t0), r * .92 * math.sin(t0)), (r * math.cos(t1) + .06, r * .92 * math.sin(t1) - .05), (max(0, r * math.cos(t1) - .02), r * .92 * math.sin(t1))], 18, SNOW if j % 2 else SNOW2, smooth_=False)
    ig.arch(.75, .7, .7, 1.9, .28, 8, SNOW, y=-2.5)
    ig.arch_fill(.74, 0, .7, .68, -1.9, .1, IRON, 8)
    ig.ball((0, -3.2, 1.95), .14, GLOW, 1)
    lump(ig, 0, .2, 0, 2.9, 2.8, .35)
    W.add(f"igloo-{k}", ig)
    W.wall(x, Y(x, z), z, 4.8, 2.4, 4.8, 0, True, True)


# ---------------------------------------------------------------- along the runs
def legs(path):
    total = 0
    for a, b in zip(path, path[1:]):
        d = math.hypot(b[0] - a[0], b[2] - a[2])
        yield total, a, b, d
        total += d


def on(path, s):
    for total, a, b, d in legs(path):
        if total + d >= s:
            t = (s - total) / d
            return a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, math.atan2(b[0] - a[0], b[2] - a[2])
    raise ValueError(s)


DRAGON = land["runs"]["dragon"]["path"]
WHOLE = sum(d for *_, d in legs(DRAGON))
arches, seats, lights = {}, [], []
x, z, yaw = on(DRAGON, 11.5)
p = Part()
p.m = put(x, z, yaw + PI)
HALF, HIGH = 6.9, 5.5
works.gantry(p, WORKS, HALF, HIGH)
W.add("arch-start", p)
arches["start"] = [round(x, 3), round(Y(x, z), 3), round(z, 3), round(yaw, 4), 11.5, HIGH - .86, .09]
for q in (-1, 1):
    W.wall(x + math.cos(yaw) * q * HALF, Y(x, z) - 1, z - math.sin(yaw) * q * HALF, 1.2, 7, 1.2, 0, False, True)
for k in range(5):
    a, b = (k - 2) * .62, .27
    lights.append([round(x - math.cos(yaw) * a - math.sin(yaw) * b, 3), round(Y(x, z) + HIGH - 1.62, 3), round(z + math.sin(yaw) * a - math.cos(yaw) * b, 3), round(yaw + PI, 4)])
x, z, yaw = on(DRAGON, 5.0)
for k in range(4):  # from the left of whoever looks down the run
    a = (1.5 - k) * 2.85
    px, pz = x + math.cos(yaw) * a, z - math.sin(yaw) * a
    seats.append([round(px, 3), round(Y(px, pz), 3), round(pz, 3), round(yaw, 4)])
x, z, yaw = on(DRAGON, WHOLE - 13)
p = Part()
p.m = put(x, z, yaw + PI)
for q in (-1, 1):
    p.tube([(q * 6.2, 0, -.8), (q * 6.2, 0, 6.3)], .24, 8, LOG)
    lump(p, q * 6.2, 0, 0, .95, .95, .5, sub=1)
    lump(p, q * 6.2, 0, 6.35, .3, .3, .15, sub=1)
    W.wall(x + math.cos(yaw) * q * 6.2, Y(x, z) - 1, z - math.sin(yaw) * q * 6.2, .6, 6, .6, 0, True, True)
p.box((0, 0, 6.05), (12.6, .22, .24), LOG)
p.box((0, 0, 5.25), (11.6, .10, 1.35), RED)
lump(p, 0, 0, 6.2, 6.2, .2, .14, sub=2)
W.add("arch-finish", p)
arches["finish"] = [round(x, 3), round(Y(x, z), 3), round(z, 3), round(yaw, 4), round(WHOLE - 13, 2), 5.25, .07]


# ---------------------------------------------------------------- strewn about: firs, rocks, crystals, lamps, markers
def clear_of_runs(x, z, more):
    return all(min(math.hypot(x - q[0], z - q[2]) for q in r["path"]) >= r["width"] / 2 + more for r in land["runs"].values())


def segment(x, z, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
    return math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)


def clear_of_paths(x, z, r):
    return all(segment(x, z, a, b) > r for path in land["paths"] for a, b in zip(path, path[1:])) and segment(x, z, BOTTOM, TOP) > 2.4 + r * .5


built = [(b["x"], b["z"], math.hypot(b["w"], b["d"]) / 2) for b in W.boxes]
free = lambda x, z, room: all(math.hypot(x - a, z - b) >= r + room for a, b, r in built)
for label in ("fir-0", "fir-1", "fir-mid"):
    mark = Part()
    mark.tube([(0, 0, 0), (0, 0, 1)], [.1, 0], 3, BARK, caps=False)
    W.proto(label, mark, ao=0)

trees, tries = [], 0
while len(trees) < 360 and tries < 90000:
    tries += 1
    x, z = rng.uniform(-118, 250), rng.uniform(-150, 140)
    y = Y(x, z)
    if coast(x, z) < 8 or y > 104 or steep(x, z, 1.5) > .86 or not clear_of_runs(x, z, 2.6) or not clear_of_paths(x, z, 2.6):
        continue
    if segment(x, z, (CX + math.sin(CYAW) * 18, CZ + math.cos(CYAW) * 18), (CX + math.sin(CYAW) * 52, CZ + math.cos(CYAW) * 52)) < 11:
        continue  # the castle's front is seen from afar
    if any(math.hypot(x - f[0], z - f[1]) < f[2] + (1 if k != "landing" else 2) for k, f in FLAT.items()) or not free(x, z, 1.4):
        continue
    if noise.noise(Vector((x * .045, z * .045, 4))) < -.16 + (y / 104) * .34 or any(math.hypot(x - a, z - b) < 2.7 for a, b in trees):
        continue
    trees.append((x, z))
    s = rng.uniform(.78, 1.35) * (1 - .30 * max(0, y - 30) / 74)
    yaw, q = rng.random() * TAU, rng.uniform(.9, 1.12)
    W.put(f"fir-{rng.randrange(2)}", x, y - .12, z, yaw, s, (q, q, q), rng.uniform(.95, 1.2))
    W.put("fir-mid", x, y - .12, z, yaw, s)
    W.wall(x, y - .5, z, .62 * s, 4, .62 * s, 0, True, True)
print("firs", len(trees))

boulder = Part()
boulder.ball((0, 0, .25), 1, ROCK, 2, (1.1, .9, .8), rough=.32, freq=1.3, seed=3)
boulder.ball((.02, .04, .52), .92, SNOW, 2, (1.0, .82, .62), rough=.10, freq=1.6, seed=5)
crystal = Part()
for k in range(6):
    a, lean = TAU * k / 6, .16 + .5 * (k % 2)
    high, c, s = 1.5 - .8 * (k % 2) - .12 * k, math.cos(a), math.sin(a)
    crystal.tube([(c * .18, s * .18, -.2), (c * (.18 + lean * .75), s * (.18 + lean * .75), high * .78), (c * (.18 + lean), s * (.18 + lean), high)], [.17, .15, 0], 5, (P("b5e2ff", mat="crystal"), P("5fb0ea", mat="crystal"))[k % 2], smooth_=False)
floe = Part()
floe.m = Matrix.Rotation(PI / 2, 4, "X")
floe.prism([(math.cos(TAU * k / 7) * (1.5 + .35 * math.sin(k * 2.4)), math.sin(TAU * k / 7) * (1.2 + .3 * math.cos(k * 1.7))) for k in range(7)], -.1, .16, ICE)
lamp = Part()
lamp.tube([(0, 0, -.3), (0, 0, 2.7), (0, -.35, 3.0)], [.10, .07, .05], 6, IRON)
lamp.box((0, -.42, 2.68), (.30, .30, .42), GLOW, .05)
lamp.box((0, -.42, 2.93), (.42, .42, .08), IRON, .02)
lump(lamp, 0, -.42, 3.0, .22, .22, .12, sub=1)
lump(lamp, 0, 0, 0, .36, .36, .18, sub=1)
marker = Part()
marker.tube([(0, 0, -.4), (0, 0, 1.75)], .05, 5, CREAM)
marker.box((0, 0, 1.45), (.10, .11, .5), WHITE)
gatepole = Part()
gatepole.tube([(0, 0, -.4), (0, 0, 1.9)], .045, 5, CREAM)
for back in (0, 1):
    cloth = gatepole.grid([[(0, .01 * back, 1.85), (.5, .05 + .01 * back, 1.78), (.95, -.04 + .01 * back, 1.82)], [(0, .01 * back, 1.15), (.5, .05 + .01 * back, 1.12), (.95, -.04 + .01 * back, 1.18)]], WHITE, False)
    for f in cloth:
        if (f.normal.y > 0) != bool(back):
            f.normal_flip()
for label, part, ao in (("boulder", boulder, .5), ("crystal", crystal, .2), ("floe", floe, 0), ("lamp", lamp, .2), ("marker", marker, 0), ("gatepole", gatepole, 0)):
    W.proto(label, part, ao=ao, angle=50 if label == "boulder" else 30)
done = 0
while done < 84:
    x, z = rng.uniform(-112, 250), rng.uniform(-150, 140)
    if coast(x, z) < 3 or not clear_of_runs(x, z, 1.8) or not clear_of_paths(x, z, 2.2) or Y(x, z) > 185 or steep(x, z) > .95 or not free(x, z, 1.2):
        continue
    if any(math.hypot(x - f[0], z - f[1]) < f[2] for f in FLAT.values()) or any(math.hypot(x - a, z - b) < 1.8 for a, b in trees):
        continue
    done += 1
    s = rng.uniform(.5, 1.9) if clear_of_paths(x, z, 5) else .5
    W.put("boulder", x, Y(x, z) - .25 * s, z, rng.random() * TAU, s)
    if s > .7:
        W.wall(x, Y(x, z) - .5, z, 1.9 * s, 1.3 * s, 1.9 * s, 0, True, True)
for k in range(16):  # round the castle's foot and the lake
    a, r = TAU * k / 16 + .13, 25.5 + rng.uniform(0, 2.5)
    x, z = CX + math.cos(a) * r, CZ + math.sin(a) * r
    if clear_of_paths(x, z, 3) and clear_of_runs(x, z, 2):
        W.put("crystal", x, Y(x, z) - .1, z, rng.random() * TAU, rng.uniform(1.1, 2.3))
for k in range(12):
    a = TAU * k / 12 + .3
    x, z = lx + math.cos(a) * 16.5, lz + math.sin(a) * 16.5
    W.put("crystal", x, Y(x, z) - .1, z, rng.random() * TAU, rng.uniform(.6, 1.3))
for k in range(64):
    a, r, off = TAU * k / 64 + rng.uniform(-.05, .05), 60, rng.uniform(4, 17)
    while coast(math.cos(a) * r, math.sin(a) * r) > -off:
        r += 1
    x, z = math.cos(a) * r, math.sin(a) * r
    if abs(z - BZ) > 6:
        W.put("floe", x, .0, z, rng.random() * TAU, rng.uniform(.6, 2.1))
for x, z, look in ((-105, 23.2, (-95, 27)), (-94.5, 33.5, (-84, 37)), (-70, 41.5, (-78, 34)), (-86.5, 12, (-84, 20)), (-81, -6, (-84, -8)), (-79.4, -24, (-84, -20)), (-74.5, -38, (-78, -36)),
                   (-66, 62, (-60, 60)), (-52, 74, (-46, 78)), (-80.5, 42.4, (-80, 34)), (-24, 62, (-26, 50)), (-75, -53, (-68, -48)), (AX - 12.5, AZ + 9.5, (AX - 6, AZ + 7))):
    turn = facing(x, z, *look)
    W.put("lamp", x, Y(x, z), z, turn)
    lamps.append([round(x + math.sin(turn) * .42, 2), round(Y(x, z) + 2.68, 2), round(z + math.cos(turn) * .42, 2)])
    W.wall(x, Y(x, z), z, .4, 3, .4, 0, True, True)

for key, tint in (("dragon", (.82, .12, .12)), ("rabbit", (.12, .32, .85))):
    r = land["runs"][key]
    whole, s = sum(d for *_, d in legs(r["path"])), 4.0
    while s < whole - 4:
        x, z, yaw = on(r["path"], s)
        for q in (-1, 1):
            mx, mz = x + math.cos(yaw) * q * (r["width"] / 2 + .5), z - math.sin(yaw) * q * (r["width"] / 2 + .5)
            # Not where one run opens out of the other, nor at the foot of the lift.
            if all(min(math.hypot(mx - p[0], mz - p[2]) for p in o["path"]) > o["width"] / 2 for k, o in land["runs"].items() if k != key) and free(mx, mz, .5):
                W.put("marker", mx, Y(mx, mz), mz, yaw, 1, tint)
        s += 11
gates = []
for k in range(18):
    x, z, yaw = on(DRAGON, 35 + k * (WHOLE - 60) / 17)
    off = 2.3 if k % 2 else -2.3
    gx, gz = x + math.cos(yaw) * off, z - math.sin(yaw) * off
    for q in (-1, 1):
        px, pz = gx + math.cos(yaw) * q * 2.3, gz - math.sin(yaw) * q * 2.3
        W.put("gatepole", px, Y(px, pz), pz, yaw + PI, 1, ((.85, .10, .12), (.10, .30, .85))[k % 2])
    gates.append([round(gx, 2), round(gz, 2), round(yaw, 4)])

W.extras.update(smoke=smoke, lamps=lamps, sleds=sleds, seats=seats, lights=lights, boards=boards, gates=gates, arches=arches, fire=[fx, round(Y(fx, fz), 2), fz], gate=[GX, round(gy, 2), GZ],
                lift=dict(masts=[[round(q, 3) for q in m] for m in masts], gauge=GAUGE, sag=SAG), castle=[CX, CY, CZ, round(CYAW, 4)], lodge=[-101.5, 44], tree=[tx, round(Y(tx, tz), 3), tz],
                links=[], nodes={}, places={}, spawn=[0, 0])
W.export(out)
far_copy(W, "snow-far", {"castle": .085, "crown": .10, "house-": .25, "walk-bridge": 1, "bridge": .22, "gate": .5, "lift": .10, "shed": .15, "arch-start": .12, "great-snowman": .2, "icefall": .5, "green": .12, "walk-castle": 1}, out)
