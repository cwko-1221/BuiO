"""python land.py <out dir>: the lie of the Snow Kingdom (Blender's own python has numpy).

Places are in metres from the middle of the isle: x east, z south, y up. The mountain is drawn as ridges, worn down by
running water, then the runs, the village, the castle's shelf and the lake are levelled into it. Written out:
heights.npy (half a metre a step, for modelling), land.bin (the game's own 1.5 m grid), shape.rgb and cover.rgb (slope,
shade, rock and groomed snow for the ground's material) and land.json (the runs and the places).
"""
import json
import math
import sys
from pathlib import Path

import numpy as np

OUT = Path(sys.argv[-1])
OUT.mkdir(parents=True, exist_ok=True)
# The isle reaches much further east, where the mountain stands, than west.
X0, X1, Z0, Z1, STEP = -132.0, 294.0, -171.0, 162.0, .5
xs, zs = np.arange(X0, X1 + .01, STEP), np.arange(Z0, Z1 + .01, STEP)
X, Z = np.meshgrid(xs, zs)
H, W = X.shape
rng = np.random.default_rng(20261219)


def smooth(lo, hi, v):
    t = np.clip((v - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def value_noise(scale, seed):
    """Smooth noise with features about `scale` metres across, between -1 and 1."""
    r = np.random.default_rng(seed)
    gx, gz = (X - X0) / scale, (Z - Z0) / scale
    ang = r.random((int(gz.max()) + 3, int(gx.max()) + 3)) * math.tau
    i, j = gx.astype(int), gz.astype(int)
    u, v = gx - i, gz - j

    def corner(di, dj):
        a = ang[j + dj, i + di]
        return np.cos(a) * (u - di) + np.sin(a) * (v - dj)
    fu, fv = u ** 3 * (u * (u * 6 - 15) + 10), v ** 3 * (v * (v * 6 - 15) + 10)
    return 1.5 * ((corner(0, 0) * (1 - fu) + corner(1, 0) * fu) * (1 - fv) + (corner(0, 1) * (1 - fu) + corner(1, 1) * fu) * fv)


def fbm(scale, seed, octaves=4, ridged=False):
    total, amp, whole = 0, 1.0, 0
    for k in range(octaves):
        n = value_noise(scale / 2 ** k, seed + k * 17)
        total = total + amp * ((1 - np.abs(n) * 2) if ridged else n)
        whole += amp
        amp *= .5
    return total / whole


# ---- the coast: the same sum is worked out in the game (snow/lie.ts)
COAST = dict(r=117.0, waves=[[2, 5.0, .7], [3, 4.2, 2.1], [5, 3.0, .4], [8, 1.7, 1.9], [13, .9, 4.0]], squash=.955, east=[.70, 60.0], north=[1.3, 110.0], south=[1.0, 110.0])


def coast_edge(x, z):
    """Metres in from the shore; below nothing out at sea. East of the middle the isle is drawn out, for the mountain."""
    e = np.maximum(x, 0)
    xx = x - COAST["east"][0] * e * e / (e + COAST["east"][1])
    zz = z / COAST["squash"] / (1 + np.where(z < 0, COAST["north"][0], COAST["south"][0]) * e / (e + COAST["north"][1]))
    a = np.arctan2(zz, xx)
    r = COAST["r"] + sum(amp * np.sin(k * a + phase) for k, amp, phase in COAST["waves"])
    return r - np.hypot(xx, zz)


def catmull(points, step=1.0):
    p = [np.array(q, float) for q in points]
    p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        n = max(2, int(np.linalg.norm(p[i + 1][:2] - p[i][:2]) / step))
        for k in range(n):
            t = k / n
            out.append(.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t ** 2 + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    out.append(p[-2])
    return np.array(out)


def along(line):
    """Distance to a line of x, z, y; the line's height there; metres along it; and which side (+ to the right going down)."""
    best, high, far, side = np.full(X.shape, 1e9), np.zeros(X.shape), np.zeros(X.shape), np.zeros(X.shape)
    s = 0.0
    for a, b in zip(line, line[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        long = math.hypot(dx, dz) or 1e-6
        near = np.hypot(X - (a[0] + b[0]) / 2, Z - (a[1] + b[1]) / 2) < best + long
        if near.any():
            t = np.clip(((X - a[0]) * dx + (Z - a[1]) * dz) / long ** 2, 0, 1)
            d = np.hypot(X - a[0] - dx * t, Z - a[1] - dz * t)
            m = d < best
            best, high, far = np.where(m, d, best), np.where(m, a[2] + (b[2] - a[2]) * t, high), np.where(m, s + long * t, far)
            side = np.where(m, np.sign(dz * -(X - a[0]) + dx * (Z - a[1])), side)
        s += long
    return best, high, far, side


SUMMIT_Y, PERCH_Y = 140.0, 55.5
# Down the great west face in two long slants and their hairpins, in sight of the village, to the ledge halfway.
UPPER = [(163, -46), (157, -32), (150, -16), (143, 0), (137, 16), (131, 33), (123, 48), (110, 54), (98, 47), (92, 31), (87, 13), (82, -6), (75, -25), (64, -38), (50, -39), (42, -26), (38, -9), (31, 6), (21, 17)]


def descend(points, top, foot, level=17.0):
    """Heights for a way drawn on the map: level at first, then down at an even pace with three gentler stretches."""
    way = catmull([(*q, 0) for q in points], 1.0)
    far = np.r_[0, np.cumsum(np.hypot(np.diff(way[:, 0]), np.diff(way[:, 1])))]
    made = []
    for x, z in points:
        s = far[np.argmin(np.hypot(way[:, 0] - x, way[:, 1] - z))]
        t = np.clip((s - level) / (far[-1] - level), 0, 1)
        made.append((x, z, float(top + (foot - top) * t + 1.5 * math.sin(math.tau * 3 * t))))
    return made


RUNS = {
    # Snow Dragon run: from the summit in two great slants to the ledge, then in four bends to the village.
    "dragon": dict(width=15, line=descend(UPPER, SUMMIT_Y, PERCH_Y) + [(3, 17, 47.5), (-13, 5, 39.5), (-13, -15, 31.8), (-30, -28, 24.5), (-49, -20, 18), (-55, 0, 12.2), (-63, 18, 8), (-72, 32, 5.6)]),
    # Snow Rabbit run: branches off halfway and idles round the south side to the meadow.
    "rabbit": dict(width=13, line=[(21, 17, 55.5), (29, 35, 48), (41, 53, 39), (43, 74, 30.5), (28, 90, 21.5), (6, 94, 14), (-16, 88, 8.6), (-34, 78, 6.4)]),
}
FLATS = [  # x, z, flat radius, y, how far it takes to blend in
    ("village", -78, 34, 24, 5.4, 14), ("meadow", -42, 82, 21, 6.0, 15), ("castle", -52, -62, 24, 17.5, 15), ("lake", -26, 45, 15, 9.4, 9),
    ("summit", 161, -45, 16, 140, 13), ("landing", -107, 27, 7, 4.2, 9), ("perch", 21, 17, 3.5, 55.5, 15)]

edge = coast_edge(X, Z)
wobble = fbm(46, 3, 3) * 7

# ---- crests
CRESTS = [[(-34, -98, 15), (-14, -86, 28), (12, -76, 44), (38, -74, 66), (66, -76, 88), (96, -78, 104), (126, -76, 120), (146, -70, 134)],
          [(204, -14, 206), (206, -34, 176), (204, -56, 160), (196, -80, 168), (176, -98, 112), (146, -116, 58), (134, -140, 18)],
          [(204, -14, 206), (199, 6, 170), (190, 24, 150), (180, 40, 160), (168, 56, 124), (158, 74, 90), (146, 96, 50), (134, 116, 16)],
          [(204, -14, 206), (226, -10, 138), (246, -6, 84), (266, -2, 26)], [(205, -44, 166), (226, -60, 106), (240, -74, 50), (252, -84, 14)], [(196, 12, 164), (218, 34, 108), (234, 56, 56), (244, 72, 14)],
          [(188, -22, 160), (176, -2, 146), (165, 15, 133)], [(146, -70, 134), (160, -76, 141), (178, -82, 152)], [(96, -78, 104), (88, -106, 58), (80, -134, 16)], [(104, 76, 84), (98, 98, 48), (92, 122, 14)], [(66, 62, 52), (70, 88, 34), (70, 114, 12)], [(62, 6, 78), (66, 22, 78)], [(116, -34, 116), (112, -10, 112), (116, 12, 112)]]


def run_line(run):
    """The height of a run: as drawn, without a bump where two stretches meet."""
    line = catmull(run["line"], 1.0)
    k = np.ones(13) / 13
    line[:, 2] = np.convolve(np.pad(line[:, 2], 6, mode="edge"), k, mode="valid")
    line[:, 2] = np.minimum.accumulate(line[:, 2])
    return line


for run in RUNS.values():
    run["path"] = run_line(run)
    run["fields"] = along(run["path"])


def level(y, wide, tight):
    """Bring the land to the runs and the flats: broadly before it wears down, closely after."""
    total, weight = np.zeros_like(y), np.zeros_like(y)
    for run in RUNS.values():
        d, high, far, _ = run["fields"]
        half = run["width"] / 2
        w = (1 - smooth(half * (.9 if tight else .6), half + wide, d)) ** (1 if tight else 1.5)
        total += high * w ** 3
        weight += w ** 3
    for name, fx, fz, r, fy, blend in FLATS:
        if name == "perch":  # only a name for a bend of the runs
            continue
        w = 1 - smooth(r, r + blend * (1 if tight else 1.7), np.hypot(X - fx, (Z - fz) * 1.02))
        total += fy * w ** 3 * 1.4
        weight += w ** 3 * 1.4
    k = np.clip(weight, 0, 1) ** (1 / 3)
    return y + (total / np.maximum(weight, 1e-6) - y) * np.where(weight > 1e-6, k, 0)


# ---- the mass of the mountain: one smooth skin through the runs, the flats, the crests and the shore
pins = []
for run in RUNS.values():
    pins += [tuple(q) for q in run["path"][::9]]
for name, fx, fz, r, fy, _ in FLATS:
    if name not in ("summit", "perch"):
        pins += [(fx, fz, fy)] + [(fx + math.cos(k / 7 * math.tau) * r, fz + math.sin(k / 7 * math.tau) * r, fy) for k in range(7)]
for line in CRESTS:
    pins += [tuple(q) for q in catmull(line, 7)]
for k in range(120):
    a = k / 120 * math.tau
    # A flat shore in the west; under the great mountain the land climbs straight out of the sea.
    for inland, high in ((5, 1.5), (15, 3.4)) if math.cos(a) < .25 else ((4, 2.5), (14, 15)):
        lo, hi = 0.0, 330.0
        for _ in range(30):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if coast_edge(np.array(math.cos(a) * m), np.array(math.sin(a) * m)) > inland else (lo, m)
        pins.append((math.cos(a) * lo, math.sin(a) * lo, high))
pins = np.array([q for k, q in enumerate(pins) if all(math.hypot(q[0] - o[0], q[1] - o[1]) > 3.5 for o in pins[:k])], float)
K = np.hypot(pins[:, None, 0] - pins[None, :, 0], pins[:, None, 1] - pins[None, :, 1])
K = np.sqrt(K ** 2 + 16)
pull = np.linalg.solve(np.block([[K + np.eye(len(pins)) * -.05, np.ones((len(pins), 1))], [np.ones((1, len(pins))), np.zeros((1, 1))]]), np.r_[pins[:, 2], 0])
y = np.full(X.shape, pull[-1])
for (px, pz, _), w in zip(pins, pull):
    y += w * np.sqrt((X - px) ** 2 + (Z - pz) ** 2 + 16)
clear = np.ones_like(y)
for run in RUNS.values():
    clear *= smooth(run["width"] / 2, run["width"] / 2 + 20, run["fields"][0])
for _, fx, fz, r, _, _ in FLATS:
    clear *= smooth(r, r + 16, np.hypot(X - fx, Z - fz))
warpx, warpz = value_noise(24, 61) * 5, value_noise(24, 67) * 5
EAST = smooth(28, 70, X)  # where the great mountain is
crag = fbm(34, 21, 5, True) * 9 + fbm(12, 43, 3, True) * 3 + EAST * (fbm(46, 23, 5, True) * 26 - 8)
y += (crag - 1.5) * smooth(9, 34, y) * clear * (1 + .35 * smooth(70, 130, y)) + 1.1 * fbm(34, 8, 3) * smooth(6, 26, edge) * clear
y = np.where(edge < 10, np.minimum(y, 1.2 + np.maximum(edge, -9) * 1.1 * (1 + 3 * EAST * (edge > 0)) + 1.2 * fbm(11, 77, 3)), y) * smooth(-6, 5, edge) + np.minimum(0, edge) * .42 * (1 - smooth(-6, 5, edge))
y = level(y, 14, False)


# ---- running water
def erode(y, drops, steps=46, inertia=.06, carry=3.2, wear=.34, settle=.28, dry=.025):
    y = y.copy()
    for batch in range(drops // 9000):
        px, pz = rng.random(9000) * (W - 3) + 1, rng.random(9000) * (H - 3) + 1
        vx = np.zeros(9000)
        vz, speed, water, load = vx.copy(), np.ones(9000), np.ones(9000), np.zeros(9000)
        alive = np.ones(9000, bool)
        for _ in range(steps):
            i, j = px.astype(int), pz.astype(int)
            u, v = px - i, pz - j
            a, b, c, d = y[j, i], y[j, i + 1], y[j + 1, i], y[j + 1, i + 1]
            gx, gz = (b - a) * (1 - v) + (d - c) * v, (c - a) * (1 - u) + (d - b) * u
            here = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
            vx, vz = vx * inertia - gx * (1 - inertia), vz * inertia - gz * (1 - inertia)
            n = np.hypot(vx, vz)
            alive &= n > 1e-5
            n = np.maximum(n, 1e-6)
            vx, vz = vx / n, vz / n
            qx, qz = np.clip(px + vx, 1, W - 3), np.clip(pz + vz, 1, H - 3)
            i2, j2 = qx.astype(int), qz.astype(int)
            u2, v2 = qx - i2, qz - j2
            there = (y[j2, i2] * (1 - u2) + y[j2, i2 + 1] * u2) * (1 - v2) + (y[j2 + 1, i2] * (1 - u2) + y[j2 + 1, i2 + 1] * u2) * v2
            dh = there - here
            cap = np.maximum(-dh, .008) * speed * water * carry
            drop = np.where(dh > 0, np.minimum(dh, load), np.where(load > cap, (load - cap) * settle, -np.minimum((cap - load) * wear, np.maximum(-dh, 0))))
            drop = np.where(alive & (here > .5), drop, 0)
            load = load - drop
            for dj, di, w in ((0, 0, (1 - u) * (1 - v)), (0, 1, u * (1 - v)), (1, 0, (1 - u) * v), (1, 1, u * v)):
                np.add.at(y, (j + dj, i + di), drop * w * .55)
            speed = np.sqrt(np.maximum(0, speed ** 2 - dh * 3.2))
            water *= 1 - dry
            px, pz = qx, qz
    return y


def blur(a, r):
    k = np.exp(-np.arange(-3 * r, 3 * r + 1) ** 2 / (2 * r * r))
    k /= k.sum()
    n = 3 * r
    a = np.apply_along_axis(lambda q: np.convolve(np.pad(q, n, mode="edge"), k, mode="valid"), 0, a)
    return np.apply_along_axis(lambda q: np.convolve(np.pad(q, n, mode="edge"), k, mode="valid"), 1, a)


worn = erode(y, 117000, wear=.26)
# Snow lies over what the water cut: drifts fill the hollows, the sharp places stay rock.
soft = blur(worn, 4) * (1 - EAST) + blur(worn, 7) * EAST
gx, gz = np.gradient(soft, STEP, axis=1), np.gradient(soft, STEP, axis=0)
steep = np.hypot(gx, gz)
drape = EAST * (.42 + .30 * np.exp(-(np.hypot(X - 168, Z + 58) / 34) ** 2))  # snow holds on steeper ground up here
bare = smooth(.92, 1.35, steep - drape + (.22 + .3 * EAST) * fbm(13, 91, 3) + .35 * EAST * fbm(38, 95, 3)) * smooth(1, 5, edge)
y = soft + (worn - soft) * (.15 + .85 * bare) * (1 - .5 * EAST)
# Beds of rock, tilted a little: ledges that hold a line of snow, steps between them.
bed = (y + .10 * X - .06 * Z + 2.6 * fbm(26, 171, 3)) / 4.2
frac = bed - np.floor(bed)
y += bare * 4.2 * .62 * (smooth(.25, .95, frac) - frac) + bare * .9 * fbm(6, 181, 3, True)
# Wind ripples and drifts in the open snow.
y += (1 - bare) * smooth(5, 16, edge) * (.34 * fbm(13, 131, 3) + .10 * np.sin((X * .8 + Z * .45) * .9 + 3 * value_noise(17, 5)))
y = level(y, 7.5, True)
PATHS = [[(-113, 27), (-104, 27), (-92, 30), (-78, 34)], [(-78, 34), (-68, 50), (-56, 66), (-42, 82)], [(-78, 34), (-84, 8), (-84, -18), (-78, -38), (-68.5, -48), (-60, -55)], [(-56, 66), (-51, 51), (-41, 46.5), (-31, 44)]]


def ramp(y, line, half=2.4, wide=8.0):
    """A path that climbs evenly from end to end, its sides eased into the hill."""
    way = catmull([(*q, 0) for q in line], 1.0)
    at_ = lambda x, z: y[int(round((z - Z0) / STEP)), int(round((x - X0) / STEP))]
    far = np.r_[0, np.cumsum(np.hypot(np.diff(way[:, 0]), np.diff(way[:, 1])))]
    t = far / far[-1]
    way[:, 2] = at_(*way[0, :2]) + (at_(*way[-1, :2]) - at_(*way[0, :2])) * (t * .5 + .5 * t * t * (3 - 2 * t))
    d, high, _, _ = along(way)
    w = 1 - smooth(half, half + wide, d)
    return y + (high - y) * w


# Each run in turn pressed to its own fall, so that neither pulls the other out of shape where they part.
for key in ("rabbit", "dragon"):
    d, high, _, _ = RUNS[key]["fields"]
    half = RUNS[key]["width"] / 2
    y = high + (y - high) * smooth(half - 1.5, half + 6.5, d)
# The second run leaves the first level with it, and only then falls away.
d, high, far, _ = RUNS["rabbit"]["fields"]
y = y + (high - y) * (1 - smooth(4.5, 11, d)) * smooth(-3, 9, far)
for name in ("village", "meadow", "summit"):
    _, fx, fz, r, fy, _ = next(f for f in FLATS if f[0] == name)
    y = fy + (y - fy) * smooth(r * .45, r + 5, np.hypot(X - fx, Z - fz))
y = ramp(y, [*PATHS[2][1:4], (-71, -45.4)])
y = ramp(y, PATHS[3][1:])
# The lake's ice lies level, a hand below its banks.
lake = next(f for f in FLATS if f[0] == "lake")
ice = np.hypot(X - lake[1], Z - lake[2]) + 1.6 * np.sin(3 * np.arctan2(Z - lake[2], X - lake[1]) + .6) + .7 * np.sin(5 * np.arctan2(Z - lake[2], X - lake[1]))
FROZEN = lake[4] - .3
y = np.where(ice < 13, FROZEN, np.where(ice < 15.5, FROZEN + (y - FROZEN) * smooth(13, 15.5, ice), y))
# Two low jumps on the Dragon run, with a soft lip and a long landing.
kick = []
path, (d, high, far, _) = RUNS["dragon"]["path"], RUNS["dragon"]["fields"]
turn = np.unwrap(np.arctan2(np.gradient(path[:, 0]), np.gradient(path[:, 1])))
metres_ = np.r_[0, np.cumsum(np.hypot(np.diff(path[:, 0]), np.diff(path[:, 1])))]
for want in (95.0, 190.0, 290.0, metres_[-1] - 52):
    # Where the run is straightest near by: nobody should take off into a bend.
    near = [i for i in range(len(path)) if abs(metres_[i] - want) < 16]
    bend = lambda i: abs(np.interp(metres_[i] + 14, metres_, turn) - np.interp(metres_[i] - 5, metres_, turn))
    at = float(metres_[min(near, key=bend)])
    print("jump at", round(at), "bend", round(math.degrees(min(bend(i) for i in near))))
    s = far - at
    y += 1.15 * np.where(s < 0, smooth(-9, 0, s), 1 - smooth(0, 6.0, s)) * (1 - smooth(2.4, 4.0, d))
    kick.append(at)
y = np.where((edge > 2) & (y < .7), .7, y)
y = np.where(edge < -3, np.minimum(y, -.6 + (edge + 3) * .45), y)
y = np.maximum(y, -9)

np.save(OUT / "heights.npy", y.astype(np.float32))

# ---- what the ground's material reads
fine = blur(y, 1)
gx, gz = np.gradient(fine, STEP, axis=1), np.gradient(fine, STEP, axis=0)
n = np.stack([-gx, np.ones_like(gx), -gz], -1)
n /= np.linalg.norm(n, axis=-1, keepdims=True)
shade = np.zeros_like(y)
for a in np.arange(0, math.tau, math.tau / 12):
    horizon = np.zeros_like(y)
    for r in (2, 5, 10, 20, 36):
        sx, sz = int(round(math.cos(a) * r)), int(round(math.sin(a) * r))
        shifted = np.roll(np.roll(fine, -sz, 0), -sx, 1)
        horizon = np.maximum(horizon, (shifted - fine) / (r * STEP))
    shade += 1 - np.clip(horizon / np.hypot(horizon, 1), 0, 1)
shade /= 12
groom, lane = np.zeros_like(y), np.full_like(y, .5)
for run in RUNS.values():
    d, _, far, side = run["fields"]
    half = run["width"] / 2
    # Behind the start the grooves run straight on, instead of turning about its first point.
    a, b = run["path"][0], run["path"][1]
    out = (((b[1] - a[1]) * -(X - a[0]) + (b[0] - a[0]) * (Z - a[1])) / math.hypot(b[0] - a[0], b[1] - a[1]))
    aside = np.where(far < .01, out, side * d)
    g = 1 - smooth(half - .6, half + .5, d)
    lane = np.where(g > groom, .5 + np.clip(aside / 20, -.5, .5), lane)
    groom = np.maximum(groom, g)
trod = np.zeros_like(y)
for line in PATHS:
    d, *_ = along(catmull([(*q, 0) for q in line], 2))
    trod = np.maximum(trod, 1 - smooth(1.3, 2.3, d + .5 * value_noise(4, 9)))
steep = np.hypot(gx, gz)
rock = smooth(.90, 1.22, steep - drape * 1.15 + .34 * fbm(9, 191, 4) + .45 * EAST * fbm(30, 195, 3)) * smooth(.5, 4, edge) * (1 - groom)
rock = np.maximum(rock, (1 - smooth(-1.5, .9, y + .5 * fbm(6, 55, 2))) * .9)
q8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
(OUT / "shape.rgb").write_bytes(np.stack([q8(n[..., 0] * .5 + .5), q8(n[..., 2] * .5 + .5), q8(shade)], -1).tobytes())
(OUT / "cover.rgb").write_bytes(np.stack([q8(rock), q8(lane), q8(np.maximum(groom, trod * .55))], -1).tobytes())

# ---- the game's own grid, in hundredths of a metre
cell = 1.5
gxs, gzs = np.arange(X0, X1 + .01, cell), np.arange(Z0, Z1 + .01, cell)
ii, jj = np.round((gxs - X0) / STEP).astype(int), np.round((gzs - Z0) / STEP).astype(int)
# Rock keeps its edges; snow is taken a little smoothed, so that no ripple is caught by one corner only.
grid = (fine * (1 - bare) + y * bare)[np.ix_(jj, ii)]
(OUT / "land.bin").write_bytes(np.clip(np.round(grid * 100), -32768, 32767).astype("<i2").tobytes())


def read(x, z):
    u, v = (x - X0) / STEP, (z - Z0) / STEP
    i, j = int(u), int(v)
    u, v = u - i, v - j
    return float((y[j, i] * (1 - u) + y[j, i + 1] * u) * (1 - v) + (y[j + 1, i] * (1 - u) + y[j + 1, i + 1] * u) * v)


info = dict(low=[X0, Z0], half=[(X1 - X0) / 2, (Z1 - Z0) / 2], middle=[(X0 + X1) / 2, (Z0 + Z1) / 2], cell=cell, size=[len(gxs), len(gzs)], map=[W, H], coast=COAST, kickers=kick,
            runs={k: dict(width=r["width"], path=[[round(float(q[0]), 2), round(read(q[0], q[1]), 2), round(float(q[1]), 2)] for q in r["path"][::2]]) for k, r in RUNS.items()},
            flats={f[0]: [f[1], f[2], f[3], f[4]] for f in FLATS}, paths=PATHS)
(OUT / "land.json").write_text(json.dumps(info), "utf8")

# ---- a picture to look at
sun = np.array([-.63, .73, .295])
lit = np.clip((n @ sun), 0, 1) * .75 + .25 * shade
col = np.stack([lit * .95, lit * .98, lit * 1.04], -1)
col = col * (1 - rock[..., None]) + rock[..., None] * lit[..., None] * np.array([.45, .46, .52])
col = np.where((groom > .5)[..., None], col * np.array([.86, .95, 1.06]), col)
col = np.where((trod > .5)[..., None], col * np.array([1, .9, .8]), col)
col = np.where((y < 0)[..., None], np.array([.15, .4, .6]), col)
(OUT / "look.rgb").write_bytes(q8(col).tobytes())
print("size", W, H, "highest", y.max(), "grid", len(gxs), len(gzs))
for k, r in RUNS.items():
    p = r["path"]
    slope = -np.gradient(p[:, 2]) / np.maximum(1e-6, np.hypot(np.gradient(p[:, 0]), np.gradient(p[:, 1])))
    print(k, "length", round(float(np.hypot(np.diff(p[:, 0]), np.diff(p[:, 1])).sum())), "steepest", round(math.degrees(math.atan(slope.max())), 1), "mean", round(math.degrees(math.atan(slope.mean())), 1))
