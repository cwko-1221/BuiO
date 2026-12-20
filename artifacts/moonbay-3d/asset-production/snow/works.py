"""The machinery of the Snow Kingdom's mountain: the lift's stations with their control cabin, the snowmobiles' garage and
the gantry over the race's start. Each is drawn about its own middle in the part's frame, its front towards -y; `c` holds
the palette (snow.py).
"""
import math
import random
import sys
from pathlib import Path

from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bodywork import BOX, block, curve, rod, solid  # noqa: E402

PI, TAU = math.pi, math.tau
rng = random.Random(5)


def snow_on(p, c, x, y, z, rx, ry, rz, sub=2):
    p.ball((x, y, z), 1, c["SNOW"], sub, (rx, ry, rz), rough=.09, freq=1.6, seed=rng.random() * 9)


def vault(p, c, half, y0, y1, z, rise, thick, under, over, snow=.34):
    """A curved roof: timber beneath, lacquer along its edge, a blanket of snow rounded off towards the eaves."""
    n = 14
    xs = [(-1 + 2 * i / n) for i in range(n + 1)]
    high = lambda q: z + rise * (1 - q * q)
    for mat, lo, hi, grow in ((under, 0, .05, 0), (over, .05, thick, .05)):
        vs = [(q * (half + grow), y, high(q) + k) for y in (y0 - grow, y1 + grow) for k in (lo, hi) for q in xs]
        m = n + 1
        fs = [(i, i + 1, i + 1 + m, i + m) for i in range(n)] + [(2 * m + i + m, 2 * m + i + 1 + m, 2 * m + i + 1, 2 * m + i) for i in range(n)]
        fs += [(m + i, m + i + 1, 3 * m + i + 1, 3 * m + i) for i in range(n)] + [(2 * m + i, 2 * m + i + 1, i + 1, i) for i in range(n)]
        fs += [(0, m, 3 * m, 2 * m), (2 * m + n, 3 * m + n, m + n, n)]
        solid(p, vs, fs, mat, bevel=.015, segments=1)
    rows = []
    for j in range(9):
        t = j / 8
        edge = min(1, 5.2 * t, 5.2 * (1 - t)) ** .5 if 0 < t < 1 else 0
        row = []
        for q in xs:
            side = max(0, 1 - abs(q) ** 7)
            row.append((q * half * .985, y0 + (y1 - y0) * (.012 + .976 * t), high(q) + thick - .02 + snow * edge * side ** .5 * (1 + .13 * math.sin(q * 5 + j))))
        rows.append(row)
    for f in p.grid(rows, c["SNOW"], True):
        if f.normal.z < 0:
            f.normal_flip()


def icicle_row(p, c, x0, x1, y, z):
    n = int(abs(x1 - x0) / .3)
    for i in range(n + 1):
        if rng.random() < .35:
            continue
        x = x0 + (x1 - x0) * (i + rng.uniform(-.3, .3)) / max(1, n)
        p.tube([(x, y, z + .04), (x, y, z - rng.uniform(.10, .42))], [.034, 0], 5, c["ICE"], caps=False)


def louvres(p, c, x, y, z, w, h, n, face=-1):
    block(p, (x, y, z), (w, .05, h), c["BLACK_G"], .015)
    for k in range(n):
        block(p, (x, y + face * .03, z - h / 2 + h * (k + .6) / (n + .2)), (w * .88, .05, .022), c["METAL"], .004, (.6 * -face, 0, 0), 1)


def station(p, c, h, gauge):
    """Bull wheel and drive under a vaulted roof, the control cabin behind. The chairs come round in front (-y)."""
    # ---- two curved ribs a side carry the roof
    for s in (-1, 1):
        rod(p, curve([(s * 3.15, 2.9, -.6), (s * 3.18, 2.75, h * .45), (s * 3.05, 2.1, h * .9), (s * 2.95, .6, h + 1.28), (s * 2.9, -2.9, h + 1.42)], 6), .13, c["WHITE_G"], 12)
        rod(p, curve([(s * 3.15, 2.2, -.6), (s * 3.10, 1.8, h * .35), (s * 2.98, .9, h * .8), (s * 2.92, -.6, h + 1.30)], 5), .075, c["RED_G"], 10)
        block(p, (s * 3.15, 2.62, .10), (.62, 1.25, .26), c["STONE"], .05)
        for q in (2.25, 2.98):
            p.cyl((s * 3.15 + .20, q, .22), (s * 3.15 + .20, q, .30), .04, .04, 6, c["METAL"])
            p.cyl((s * 3.15 - .20, q, .22), (s * 3.15 - .20, q, .30), .04, .04, 6, c["METAL"])
        snow_on(p, c, s * 3.15, 3.0, .12, .95, .75, .30)
    for y, z in ((2.1, h * .9 + .12), (.0, h + 1.28), (-1.6, h + 1.34), (-2.8, h + 1.36)):
        rod(p, [(-3.0, y, z), (3.0, y, z)], .07, c["STEEL_D"], 9)
    vault(p, c, 3.95, -3.25, 3.15, h + 1.42, .62, .20, c["PLANK"], c["WHITE_G"])
    for s in (-1, 1):
        block(p, (s * 1.9, -.2, h + 1.62), (.10, 5.4, .05), c["WARM"], .01, segments=1)
        icicle_row(p, c, s * .4, s * 3.7, -3.28, h + 1.74 - .3)
    # ---- the drive: motor and gearbox slung beneath the roof, its shaft down to the wheel
    solid(p, [(-.80, -1.15, h + .52), (.80, -1.15, h + .52), (.80, 1.25, h + .52), (-.80, 1.25, h + .52), (-.62, -.95, h + 1.28), (.62, -.95, h + 1.28), (.62, 1.25, h + 1.28), (-.62, 1.25, h + 1.28)], BOX, c["RED_G"], bevel=.09, segments=4)
    block(p, (0, .05, h + .60), (1.66, 2.46, .10), c["BLACK_G"], .03)
    for s in (-1, 1):
        for k in range(5):
            block(p, (s * .735, -.45 + .26 * k, h + .95), (.06, .15, .30), c["BLACK_G"], .012, (0, s * -.22, 0), 1)
    louvres(p, c, 0, -1.06, h + .92, .74, .40, 5)
    p.lathe([(.30, h + .12), (.30, h + .52), (.22, h + .56)], 18, c["METAL"])
    # The wheel: a grooved rim on eight spokes.
    p.lathe([(gauge - .14, h - .13), (gauge + .05, h - .13), (gauge + .10, h - .07), (gauge - .01, h - .02), (gauge - .01, h + .02), (gauge + .10, h + .07), (gauge + .05, h + .13), (gauge - .14, h + .13), (gauge - .14, h - .13)], 40, c["STEEL_D"])
    p.lathe([(gauge - .145, h - .10), (gauge - .145, h + .10)], 40, c["RED_G"])
    for k in range(8):
        a = TAU * k / 8
        rod(p, [(math.cos(a) * .25, math.sin(a) * .25, h + .06), (math.cos(a) * (gauge - .12), math.sin(a) * (gauge - .12), h)], [.085, .055], c["RED_G"], 9)
    p.lathe([(0, h - .20), (.20, h - .20), (.34, h - .10), (.34, h + .14), (.26, h + .20)], 20, c["METAL"])
    cabin(p, c, 4.45)


def cabin(p, c, y):
    """Where the lift is watched: lacquered panels, glass on three sides, a lit desk within."""
    W, D, H = 3.1, 2.1, 2.75
    f, b = y - D / 2, y + D / 2
    block(p, (0, y, .05), (W + .36, D + .36, .42), c["STONE"], .06)
    block(p, (0, y, .28), (W + .10, D + .10, .10), c["BLACK_G"], .02)
    # Lower walls: red lacquer with a white waist, joints and rivets.
    for x, yy, w, d in ((0, f, W, .12), (-W / 2, y, .12, D), (W / 2, y, .12, D)):
        block(p, (x, yy, .74), (w, d, .86), c["RED_G"], .03, segments=3)
        block(p, (x, yy, 1.185), (w + .05, d + .05, .075), c["WHITE_G"], .02, segments=3)
        block(p, (x, yy, .355), (w + .035, d + .035, .07), c["BLACK_G"], .015)
    for k in range(4):
        x = -W / 2 + W * (k + .5) / 4
        block(p, (x, f - .066, .76), (W / 4 - .10, .022, .62), c["RED_G"], .02, segments=3)
        for e in (-1, 1):
            for z in (.50, 1.02):
                p.ball((x + e * (W / 8 - .10), f - .080, z), .014, c["METAL"], 1)
    block(p, (0, b, 1.56), (W, .12, 2.5), c["RED_G"], .03, segments=3)
    louvres(p, c, .85, b + .07, 1.15, .8, .7, 7, 1)
    # Posts, glass and sills above.
    for x in (-W / 2, -W / 6, W / 6, W / 2):
        block(p, (x, f, 1.98), (.085, .10, 1.58), c["BLACK_G"], .02)
    for s in (-1, 1):
        block(p, (s * W / 2, y, 1.98), (.10, .085, 1.58), c["BLACK_G"], .02)
        block(p, (s * W / 2, b, 1.98), (.11, .11, 1.58), c["BLACK_G"], .02)
        for yy in (y - D / 4, y + D / 4):
            block(p, (s * W / 2, yy, 1.96), (.016, D / 2 - .09, 1.46), c["PANE"], .002, segments=1)
        block(p, (s * W / 2, y, 2.735), (.13, D + .02, .10), c["WHITE_G"], .02)
    for k in range(3):
        block(p, (-W / 3 + k * W / 3, f, 1.96), (W / 3 - .09, .016, 1.46), c["PANE"], .002, segments=1)
    block(p, (0, f, 2.735), (W + .02, .13, .10), c["WHITE_G"], .02)
    # Within: a warm back wall, the desk with its screens, a lever, a chair, a pennant.
    block(p, (0, b - .09, 2.0), (W - .24, .02, 1.46), c["WARM_WALL"], .004, segments=1)
    block(p, (0, y, 2.66), (W - .5, D - .5, .03), c["WARM"], .004, segments=1)
    solid(p, [(-1.25, f + .18, .34), (1.25, f + .18, .34), (1.25, f + .62, .34), (-1.25, f + .62, .34), (-1.25, f + .14, 1.16), (1.25, f + .14, 1.16), (1.25, f + .82, 1.04), (-1.25, f + .82, 1.04)], BOX, c["WHITE_G"], bevel=.03, segments=3)
    for x, w, m in ((-.82, .62, "CYAN"), (-.06, .74, "CYAN"), (.74, .58, "WARM")):
        block(p, (x, f + .34, 1.46), (w + .07, .05, .46), c["BLACK_G"], .02, (-.16, 0, 0))
        block(p, (x, f + .372, 1.465), (w, .012, .38), c[m], .006, (-.16, 0, 0), 1)
        block(p, (x, f + .34, 1.20), (.06, .06, .14), c["STEEL_D"], .01)
        for k in range(4):
            block(p, (x - w * .3 + w * .2 * k, f + .60, 1.115), (.05, .05, .025), c[("WARM", "CYAN", "SIGNAL", "WARM")[k]], .008, segments=1)
    rod(p, [(1.06, f + .58, 1.08), (1.06, f + .50, 1.42)], .018, c["METAL"], 7)
    p.ball((1.06, f + .49, 1.45), .05, c["RED_G"], 2)
    for m, zz, s3 in (("SEAT", .86, (.46, .44, .10)), ("SEAT", 1.18, (.44, .08, .46))):
        block(p, (-.35, y + (.25 if zz < 1 else .50), zz), s3, c[m], .04, segments=3)
    rod(p, [(-.35, y + .25, .34), (-.35, y + .25, .82)], .03, c["METAL"], 8)
    # The door, round on the side.
    block(p, (W / 2 + .075, y + .18, 1.42), (.05, .86, 2.12), c["WHITE_G"], .03, segments=3)
    block(p, (W / 2 + .095, y + .18, 1.92), (.03, .60, .78), c["PANE"], .01)
    rod(p, curve([(W / 2 + .10, y - .12, 1.12), (W / 2 + .17, y - .12, 1.16), (W / 2 + .17, y - .12, 1.40), (W / 2 + .10, y - .12, 1.44)], 3), .016, c["METAL"], 7)
    for k in range(2):
        block(p, (W / 2 + .42 + .26 * k, y + .18, .20 - .14 * k), (.34, 1.0, .10), c["STEEL_D"], .015)
    # Roof: a deep white brim with a line of light, snow, icicles, a beacon, a dish and two horns.
    solid(p, [(-W / 2 - .42, f - .62, H), (W / 2 + .42, f - .62, H), (W / 2 + .42, b + .34, H), (-W / 2 - .42, b + .34, H), (-W / 2 - .30, f - .50, H + .26), (W / 2 + .30, f - .50, H + .26), (W / 2 + .30, b + .26, H + .20), (-W / 2 - .30, b + .26, H + .20)], BOX, c["WHITE_G"], bevel=.05, segments=4)
    block(p, (0, f - .615, H + .075), (W + .66, .03, .045), c["CYAN"], .006)
    block(p, (0, f - .30, H - .012), (W - .2, .12, .02), c["WARM"], .004, segments=1)
    snow_on(p, c, 0, y - .12, H + .20, W / 2 + .34, D / 2 + .48, .30, 3)
    icicle_row(p, c, -W / 2 - .3, W / 2 + .3, f - .60, H + .02)
    rod(p, [(-1.15, b - .2, H + .2), (-1.15, b - .2, H + 1.55)], [.030, .016], c["METAL"], 7)
    keep, p.m = p.m, p.m @ Matrix.Translation((-1.15, b - .34, H + .98)) @ Matrix.Rotation(1.05, 4, "X")
    p.lathe([(0, 0), (.14, .012), (.26, .05), (.34, .11), (.335, .125), (.25, .065), (0, .02)], 20, c["WHITE_G"])
    rod(p, [(0, 0, .01), (0, 0, .24)], .012, c["METAL"], 6)
    p.m = keep
    p.lathe([(.10, H + .42), (.12, H + .44), (.12, H + .50), (.085, H + .52)], 14, c["BLACK_G"])
    p.ball((0, y - .12, H + .52), .02, c["SIGNAL"], 1)
    keep, p.m = p.m, p.m @ Matrix.Translation((1.20, f - .10, H + .38))
    p.lathe([(.085, -.02), (.10, .02), (.10, .07), (.085, .09)], 14, c["BLACK_G"])
    p.lathe([(.078, .08), (.078, .17), (.05, .215), (0, .225)], 14, c["SIGNAL"])
    p.m = keep
    for s in (-1, 1):
        rod(p, [(s * .95, f - .52, H + .30), (s * .95, f - .78, H + .27)], [.035, .10], c["BLACK_G"], 12)
    # Wall lamps, and the post with the red stop button before the window.
    for s in (-1, 1):
        block(p, (s * (W / 2 - .02), f - .10, 1.42), (.10, .09, .22), c["BLACK_G"], .02)
        block(p, (s * (W / 2 - .02), f - .13, 1.42), (.065, .06, .15), c["WARM"], .015)
    px, py = 1.98, f - .95
    rod(p, [(px, py, -.2), (px, py, .95)], .05, c["METAL"], 10)
    block(p, (px, py - .01, 1.08), (.26, .20, .32), c["SIGNAL_P"], .035, segments=3)
    keep, p.m = p.m, p.m @ Matrix.Translation((px, py - .11, 1.10)) @ Matrix.Rotation(PI / 2, 4, "X")
    p.lathe([(.05, 0), (.05, .035), (.085, .045), (.085, .065), (0, .085)], 16, c["RED_G"])
    p.m = keep
    # Rails that lead to the seats, with arrows of light.
    for s in (-1, 1):
        x = s * 2.35
        rod(p, curve([(x, f - .60, -.2), (x, f - .60, .56), (x, f - .74, .74), (x, f - 2.10, .74), (x, f - 2.24, .56), (x, f - 2.24, -.2)], 4), .036, c["METAL"], 9)
        rod(p, [(x, f - .60, .36), (x, f - 2.24, .36)], .022, c["METAL"], 7)
        for k in range(3):
            block(p, (x, f - .98 - .36 * k, .55), (.03, .20, .05), c["CYAN"], .008, (.7, 0, 0), 1)


def garage(p, c, bays, pitch, colours):
    """Open bays under one vaulted roof: a charger, a lit number and a rack for each snowmobile."""
    half = bays * pitch / 2
    for k in range(bays + 1):
        x = -half + k * pitch
        rod(p, curve([(x, 2.45, -.6), (x, 2.42, 1.4), (x, 2.2, 2.7), (x, 1.2, 3.35), (x, -2.2, 3.62)], 5), .085, c["WHITE_G"], 10)
        block(p, (x, 2.45, .08), (.34, .42, .26), c["STONE"], .04)
    for y, z in ((2.2, 2.72), (.8, 3.44), (-.8, 3.54), (-2.1, 3.60)):
        rod(p, [(-half - .25, y, z), (half + .25, y, z)], .055, c["STEEL_D"], 8)
    block(p, (0, 2.50, 1.25), (half * 2 + .1, .10, 2.3), c["PLANK"], .02)
    for k in range(9):
        block(p, (0, 2.435, .25 + .25 * k), (half * 2 + .08, .02, .016), c["LOG_D"], .002, segments=1)
    for k in range(bays):
        x = -half + (k + .5) * pitch
        block(p, (x, 2.40, 1.55), (1.75, .07, 1.25), c["BLACK_G"], .05, segments=3)
        block(p, (x, 2.365, 1.55), (1.62, .03, 1.12), colours[k], .04, segments=3)
        block(p, (x, 2.34, 2.06), (1.45, .02, .05), c["WARM"], .004, segments=1)
        # Charger: a slim post, its lead coiled.
        block(p, (x + .92, 2.02, .62), (.30, .26, 1.30), c["WHITE_G"], .05, segments=3)
        block(p, (x + .92, 1.885, .98), (.19, .02, .26), c["CYAN"], .01)
        rod(p, curve([(x + .92, 1.88, .70), (x + .86, 1.70, .46), (x + .74, 1.66, .34), (x + .62, 1.74, .50), (x + .70, 1.84, .74)], 5), .018, c["BLACK_G"], 6)
        block(p, (x, .1, .02), (1.75, 4.0, .05), c["STEEL_D"], .015)
        for s in (-1, 1):
            block(p, (x + s * .84, .1, .055), (.05, 3.9, .03), c["CYAN"], .008)
    vault(p, c, half + .55, -2.65, 2.85, 3.62, .45, .18, c["PLANK"], c["WHITE_G"], .40)
    block(p, (0, -2.72, 3.80), (half * 2 + .6, .03, .05), c["CYAN"], .006)
    for k in range(bays):
        block(p, (-half + (k + .5) * pitch, -.3, 3.80), (1.3, .10, .04), c["WARM"], .008, segments=1)
    icicle_row(p, c, -half, half, -2.68, 3.86)
    snow_on(p, c, -half - .6, 1.6, .02, .8, 1.5, .5)
    snow_on(p, c, half + .6, 1.4, .02, .8, 1.7, .55)


def gantry(p, c, half, high):
    """Two lattice towers and a deep lattice beam over the start, hung with lamps and horns; a board for the name."""
    def lattice(a, b, u, v, size, mat, step=.62):
        a, b = Vector(a), Vector(b)
        u, v = Vector(u) * size / 2, Vector(v) * size / 2
        corners = [u + v, u - v, -u - v, -u + v]
        for q in corners:
            rod(p, [a + q, b + q], .045, mat, 8)
        n = max(1, round((b - a).length / step))
        for k in range(n):
            s, t = a.lerp(b, k / n), a.lerp(b, (k + 1) / n)
            for i in range(4):
                q, r = corners[i], corners[(i + 1) % 4]
                rod(p, [s + (q if k % 2 else r), t + (r if k % 2 else q)], .020, c["STEEL_D"], 5, False)
    for s in (-1, 1):
        x = s * half
        block(p, (x, 0, .12), (1.15, 1.15, .50), c["STONE"], .06)
        lattice((x, 0, .3), (x, 0, high + .30), (1, 0, 0), (0, 1, 0), .58, c["WHITE_G"])
        block(p, (x, 0, high + .42), (.86, .86, .18), c["RED_G"], .04, segments=3)
        snow_on(p, c, x, 0, high + .50, .42, .42, .17)
        snow_on(p, c, x, 0, .18, 1.0, 1.0, .34)
        # Speakers and a string of light up each tower.
        for z in (1.75, 2.45):
            block(p, (x, -.44, z), (.44, .30, .58), c["BLACK_G"], .05, segments=3)
            for zz, r in ((-.10, .145), (.16, .075)):
                keep, p.m = p.m, p.m @ Matrix.Translation((x, -.595, z + zz)) @ Matrix.Rotation(PI / 2, 4, "X")
                p.lathe([(r, 0), (r * .92, .022), (r * .35, -.02), (0, .0)], 16, c["STEEL_D"])
                p.m = keep
        block(p, (x - s * .315, -.315, high * .5 + .3), (.035, .035, high - .8), c["CYAN"], .01, segments=1)
        # Flags.
        rod(p, [(x, 0, high + .45), (x, 0, high + 2.1)], [.030, .018], c["METAL"], 7)
        for back in (0, 1):
            rows = [[(x + .04 + .30 * k, .05 * math.sin(k * 1.5) + .004 * back, high + 2.02 - .62 * j - .03 * k) for k in range(5)] for j in range(2)]
            p.grid(rows if back else [r[::-1] for r in rows], c["RED_G"] if s < 0 else c["BLUE_P"], True)
    lattice((-half, 0, high), (half, 0, high), (0, 1, 0), (0, 0, 1), .58, c["WHITE_G"])
    block(p, (0, 0, high - .86), (half * 2 - 1.3, .16, 1.05), c["BLACK_G"], .05, segments=3)
    for z in (high - .37, high - 1.35):
        block(p, (0, 0, z), (half * 2 - 1.34, .19, .035), c["CYAN"], .006)
    block(p, (0, 0, high - 1.62), (3.5, .30, .50), c["BLACK_G"], .08, segments=4)
    for k in range(5):
        keep, p.m = p.m, p.m @ Matrix.Translation(((k - 2) * .62, -.15, high - 1.62)) @ Matrix.Rotation(PI / 2, 4, "X")
        p.lathe([(.225, -.01), (.245, .02), (.245, .11), (.215, .11), (.205, .02)], 20, c["STEEL_D"])
        p.m = keep
    for x in (-half * .62, -half * .2, half * .25, half * .66):
        snow_on(p, c, x, 0, high + .33, half * .24, .34, .10)
