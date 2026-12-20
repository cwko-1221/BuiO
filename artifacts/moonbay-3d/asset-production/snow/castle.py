"""The ice castle of the Snow Kingdom (snow.py sets it on its shelf): pointed windows with tracery, buttressed towers under
tall ribbed spires, a gatehouse, a great hall with a rose window in the shape of a snowflake, and crystals that grow out
of the rock around it. Modelled about the middle of the court: x right, -y towards the gate, z up."""
import math

from bodywork import block, curve
from realm_kit import PI, TAU, Matrix, Vector, noise

COURT = 19.0  # metres from the middle to the edge of the floor


class Castle:
    def __init__(self, parts, palette, base, rng, lump):
        self.body, self.trim, self.floor = parts
        self.c, self.base, self.rng, self.lump = palette, base, rng, lump
        self.walls, self.lamps = [], []

    def at(self, p, x, y, z=0.0, turn=0.0):
        p.m = self.base @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, "Z")

    def wall(self, x, y, w, h, d, turn=0.0, round_=False):
        self.walls.append((x, y, w, h, d, turn, round_))

    # ---- pointed arches
    @staticmethod
    def lancet(half, z0, spring, rise, n=5):
        """Up the left side, over the point and down the right."""
        c = (rise * rise - half * half) / (2 * half)
        r, end = c + half, math.acos(max(-1, min(1, -c / (c + half))))
        left = [(c + r * math.cos(PI + (end - PI) * i / n), spring + r * math.sin(PI + (end - PI) * i / n)) for i in range(n + 1)]
        return [(-half, z0), *left, *[(-x, z) for x, z in left[-2::-1]], (half, z0)]

    def pane(self, p, outline, y, mat):
        """One flat face, looking to the front."""
        return p.faces([[p.v(x, y, z) for x, z in reversed(outline)]], mat, False, fix=False)

    def order(self, p, half, z0, spring, rise, y, depth, thick, mat, n=5):
        """A moulding round a pointed opening: `depth` deep from y to the back, standing out to the front."""
        a, b = self.lancet(half, z0, spring, rise, n), self.lancet(half + thick, z0, spring, rise + thick * 1.35, n)
        p.grid([[(xi, y + depth, zi), (xi, y, zi), (xo, y, zo), (xo, y + depth, zo)] for (xi, zi), (xo, zo) in zip(a, b)], mat, False, fix=True)

    def window(self, p, half, z0, tall, y, glow, rich=True):
        """Light behind tracery: a mullion, two small points and an eye over them."""
        c, rise = self.c, half * 1.75
        self.pane(p, self.lancet(half, z0, z0 + tall, rise, 4), y - .015, glow)
        self.order(p, half, z0 - half * .15, z0 + tall, rise, y - half * .34, half * .40, half * .24, c["LIGHT"], 4)
        p.box((0, y - half * .14, z0 - half * .24), (half * 3.0, half * .62, half * .24), c["LIGHT"])
        if not rich:
            return
        w = half * .11
        p.box((0, y - half * .12, z0 + tall * .5), (w, half * .16, tall), c["LIGHT"])
        for s in (-1, 1):
            p.tube([(s * half, y - half * .10, z0 + tall * .96), (s * half * .55, y - half * .12, z0 + tall + half * .62), (0, y - half * .12, z0 + tall * .98)], w * .75, 4, c["LIGHT"], caps=False)
        p.star((0, y - half * .12, z0 + tall + half * .98), half * .30, half * .12, half * .14, c["LIGHT"], 6)

    def flake(self, p, x, y, z, r, depth, mat, branches=(.42, .68), width=.085):
        """A snowflake standing upright, its face to the front."""
        keep = p.m
        for k in range(6):
            p.m = keep @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(TAU * k / 6, 4, "Y")
            p.prism([(-width * r, 0), (width * r, 0), (width * r * .8, r * .86), (0, r), (-width * r * .8, r * .86)], -depth / 2, depth / 2, mat)
            for b in branches:
                for s in (-1, 1):
                    long = r * (.40 if b < .55 else .27)
                    a = Vector((0, r * b))
                    d, n = Vector((s * math.sin(PI / 3), math.cos(PI / 3))), Vector((math.cos(PI / 3), -s * math.sin(PI / 3)))
                    w = width * r * .7
                    p.prism([tuple(a - n * w), tuple(a + n * w), tuple(a + d * long + n * w * .5), tuple(a + d * long * 1.12), tuple(a + d * long - n * w * .5)], -depth * .42, depth * .42, mat)
        p.m = keep

    def icicles(self, p, spots, long):
        for x, y, z in spots:
            if self.rng.random() < .22:
                continue
            q = long * self.rng.uniform(.3, 1.15)
            p.tube([(x, y, z + .06), (x, y, z - q)], [.035 + q * .055, 0], 4, self.c["LIGHT"], caps=False)

    def shard(self, p, x, y, h, r, lean, way, mat, z=-.6, sides=6):
        """A crystal: six faces, broader towards its shoulder, ground to a point a little off its middle."""
        d = Vector((math.cos(way) * math.sin(lean), math.sin(way) * math.sin(lean), math.cos(lean)))
        a = Vector((x, y, z))
        p.tube([a, a + d * h * .74, a + d * h + Vector((r * .22, -r * .16, 0))], [r * .80, r, 0], sides, mat, caps=False, smooth_=False)

    # ---- towers
    def tower(self, x, y, r, h, roof, sides=8, storeys=2, lit=2):
        c, p, rng = self.c, self.body, self.rng
        self.at(p, x, y)
        near = math.cos(PI / sides)
        corner = [(math.cos(TAU * k / sides), math.sin(TAU * k / sides)) for k in range(sides)]
        shaft = lambda z: r * (1 - .08 * z / h)
        p.lathe([(r * 1.36, -1.6), (r * 1.36, .30), (r * 1.26, .52), (r * 1.26, 1.0), (r * 1.10, 1.45), (r * 1.0, 1.55)], sides, c["DEEP"], smooth_=False)
        p.lathe([(r, 1.5), (shaft(h), h)], sides, c["CLEAR"], smooth_=False)
        for q in ((.36, .69) if storeys > 1 else (.5,)):
            z = h * q
            p.lathe([(shaft(z) * .99, z - .20), (shaft(z) * 1.075, z - .04), (shaft(z) * 1.075, z + .09), (shaft(z) * .98, z + .20)], sides, c["LIGHT"], smooth_=False)
        for cx, cy in corner:  # a slender buttress up every corner, with a pinnacle above the gallery
            p.tube([(cx * r * 1.12, cy * r * 1.12, .7), (cx * r * 1.03, cy * r * 1.03, 2.0), (cx * shaft(h) * 1.03, cy * shaft(h) * 1.03, h + .1)], [r * .13, r * .085, r * .07], 5, c["LIGHT"], caps=False, smooth_=False)
            p.tube([(cx * r * 1.22, cy * r * 1.22, h + .3), (cx * r * 1.22, cy * r * 1.22, h + .95 + r * .12), (cx * r * 1.22, cy * r * 1.22, h + 1.5 + r * .55)], [r * .085, r * .10, 0], 4, c["LIGHT"], caps=False, smooth_=False)
        top = h + .62 + r * 1.25
        for k in range(sides):
            a = TAU * (k + .5) / sides
            keep, p.m = p.m, p.m @ Matrix.Rotation(a + PI / 2, 4, "Z")
            if k % lit == 0:
                for j in range(storeys):
                    z0 = h * ((j + .30) / storeys) + (.7 if j == 0 else 0)
                    self.window(p, r * .155, z0, min(r * .80, h / storeys * .34), -shaft(z0) * near, c["WARM"], r > 1.8)
                self.window(p, r * .12, h + .78, r * .46, -r * .80 * near, c["WARM"], False)
            else:
                for j in range(storeys):
                    z0 = h * ((j + .30) / storeys) + (.7 if j == 0 else 0)
                    self.order(p, r * .13, z0, z0 + r * .62, r * .24, -shaft(z0) * near - .035, .10, r * .045, c["LIGHT"], 3)
            half = r * 1.25 * math.tan(PI / sides)
            for q in (-.5, .5):  # what carries the gallery
                p.tube([(q * half, -shaft(h) * near + .04, h - .30 - r * .30), (q * half, -r * 1.20 * near, h + .10)], [.02, r * .10], 4, c["LIGHT"], caps=False)
            for q, up in ((-.5, .62), (0, 1.0), (.5, .62)):  # and the lace round it
                p.tube([(q * half, -r * 1.22 * near, h + .55), (q * half, -r * 1.22 * near, h + .62 + up * (.45 + r * .22))], [r * .085, 0], 4, c["CLEAR"], caps=False, smooth_=False)
            self.icicles(p, [(half * q, -r * 1.29 * near, h + .26) for q in (-.86, -.52, -.18, .18, .52, .86)], .22 + r * .22)
            p.m = keep
        p.lathe([(shaft(h) * .98, h - .12), (r * 1.26, h + .22), (r * 1.32, h + .30), (r * 1.32, h + .56), (r * .82, h + .58)], sides, c["LIGHT"], smooth_=False)
        p.lathe([(r * .80, h + .5), (r * .78, top)], sides, c["CLEAR"], smooth_=False)
        p.lathe([(r * .78, top - .10), (r * .96, top + .06), (r * .96, top + .20), (r * .86, top + .24)], sides, c["GOLD"], smooth_=False)
        # A spire that draws in quickly and then runs up fine, a rib on every edge with buds of ice along it.
        line = [(r * .90 * (1 - t) ** 1.32, top + .2 + roof * t) for t in (0, .10, .24, .42, .64, .84)]
        p.lathe([*line, (0, top + .2 + roof)], sides, c["SPIRE"], smooth_=False)
        for cx, cy in corner:
            p.tube([(cx * q * 1.02, cy * q * 1.02, z) for q, z in line], [r * .055 * (1 - .13 * i) for i in range(len(line))], 4, c["LIGHT"], caps=False, smooth_=False)
            for t in (.17, .33, .52) if r > 1.8 else (.22, .46):
                q, z = r * .90 * (1 - t) ** 1.32, top + .2 + roof * t
                p.tube([(cx * q, cy * q, z - .05), (cx * (q + r * .17), cy * (q + r * .17), z + r * .10), (cx * (q + r * .19), cy * (q + r * .19), z + r * .34)], [r * .06, r * .05, 0], 4, c["LIGHT"], caps=False)
        wave = lambda a, z, q: q * (1 + .05 * math.sin(a * 5 + x) + .03 * math.sin(a * 11 + y))
        p.lathe([(r * 1.31, h + .55), (r * 1.24, h + .72), (r * 1.00, h + .80), (r * .78, h + .95)], sides * 2, c["SNOW"], wave)
        p.lathe([(r * 1.00, top + .18), (r * .95, top + .38), (r * .74, top + .42 + roof * .12)], sides * 2, c["SNOW"], wave)
        p.lathe([(r * 1.62, -.2), (r * 1.45, .22), (r * 1.22, .42)], sides * 2, c["SNOW"], wave)
        g = self.trim
        g.m = p.m.copy()
        tip = top + .2 + roof
        g.tube([(0, 0, tip - roof * .07), (0, 0, tip + r * .35)], [r * .055, .025], 6, c["GOLD"], caps=False)
        g.ball((0, 0, tip + r * .05), r * .13, c["GOLD"], 1)
        g.star((0, 0, tip + r * .35 + r * .34), r * .46, r * .13, r * .10, c["GOLD"], 6)

    # ---- curtain walls
    def curtain(self, x, y, long, turn, high=5.4):
        c, p = self.c, self.body
        self.at(p, x, y, 0, turn)
        p.box((0, 0, high / 2 - .5), (long, 1.15, high + 1), c["CLEAR"])
        for z, w, t in ((.42, 1.62, .9), (high * .60, 1.30, .12), (high - .05, 1.72, .26)):
            p.box((0, 0, z), (long, w, t), c["LIGHT"] if t < .5 else c["DEEP"], .04)
        bays = max(1, round(long / 2.15))
        wide = long / bays
        for way in (0, PI):
            keep, p.m = p.m, p.m @ Matrix.Rotation(way, 4, "Z")
            for k in range(bays):
                q = (k + .5) * wide - long / 2
                inner, p.m = p.m, p.m @ Matrix.Translation((q, 0, 0))
                self.pane(p, self.lancet(wide * .27, 1.0, 2.35, wide * .40, 4), -.583, c["DEEP"])
                self.order(p, wide * .27, 1.0, 2.35, wide * .40, -.70, .14, wide * .055, c["LIGHT"], 4)
                p.star((0, -.60, high * .77), wide * .22, wide * .075, .14, c["LIGHT"], 6)
                p.m = inner
                for e in (-.5, .5) if k == 0 else (.5,):
                    p.box((q + e * wide, -.62, high * .46), (.17, .22, high * .92), c["LIGHT"])
                for e in (-.3, .1, .4):
                    p.tube([(q + e * wide, -.56, high - .62), (q + e * wide, -.80, high - .16)], [.03, .11], 4, c["LIGHT"], caps=False)
            self.icicles(p, [(q / 100 * long, -.83, high - .16) for q in range(-47, 48, max(3, int(42 / long)))], .62)
            p.m = keep
        teeth = round(long / .78)
        for k in range(teeth + 1):
            q, up = (k / teeth - .5) * (long - .3), (1.15, .62)[k % 2]
            for s in (-1, 1):
                p.tube([(q, s * .70, high), (q, s * .70, high + .12 + up)], [.17, 0], 4, c["CLEAR"] if k % 2 else c["LIGHT"], caps=False, smooth_=False)
        self.lump(p, 0, 0, high + .10, long / 2 - .1, .60, .24)
        for s in (-1, 1):
            self.lump(p, long * .1 * s, s * .85, -.05, long * .40, .55, .42, sub=1)

    # ---- all of it
    def build(self):
        c, p, g, f, rng = self.c, self.body, self.trim, self.floor, self.rng
        # The floor, one great snowflake laid into it.
        self.at(f, 0, 0)
        f.lathe([(COURT, .35), (0, .35)], 40, c["FLOOR"], smooth_=False)
        f.lathe([(COURT + 1.9, -.04), (COURT, .35)], 40, c["DEEP"], smooth_=False)
        self.at(p, 0, 0)
        p.lathe([(COURT + .9, -2.6), (COURT + .5, .12), (COURT, .345)], 40, c["DEEP"], smooth_=False)
        for r, w in ((17.4, .34), (16.6, .12), (4.6, .22)):
            p.lathe([(r, .350), (r, .372), (r - w, .372), (r - w, .350)], 48, c["CLEAR"], smooth_=False)
        p.m = self.base @ Matrix.Translation((0, 0, .36)) @ Matrix.Rotation(-PI / 2, 4, "X")
        self.flake(p, 0, 0, 0, 16.0, .03, c["DEEP"], (.36, .56, .76), .022)
        self.at(p, 0, 0)
        for k in range(3):
            block(p, (0, -COURT - .2 - .55 * k, .20 - .12 * k), (7.5, .78, .14), c["LIGHT"], .03)
        # Towers round the court, walls between them.
        ring = [(-11.5, -11.8), (-16.4, 1.5), (-11.0, 13.2), (11.0, 13.2), (16.4, 1.5), (11.5, -11.8)]
        size = [(1.85, 9.5, 8.5), (2.1, 11.5, 10), (2.3, 14, 12), (2.3, 14, 12), (2.1, 11.5, 10), (1.85, 9.5, 8.5)]
        for (x, y), (r, h, roof) in zip(ring, size):
            self.tower(x, y, r, h, roof)
            self.wall(x, y, r * 2.75, h, r * 2.75, 0, True)
        for (xa, ya), (xb, yb), (ra, *_), (rb, *_) in zip(ring, ring[1:], size, size[1:]):
            whole, turn = math.hypot(xb - xa, yb - ya), math.atan2(yb - ya, xb - xa)
            long, mid = whole - ra - rb + .5, (whole + ra - rb) / 2
            mx, my = xa + (xb - xa) * mid / whole, ya + (yb - ya) * mid / whole
            self.curtain(mx, my, long, turn)
            self.wall((xa + xb) / 2, (ya + yb) / 2, whole - 2.5, 6.4, 1.7, turn)
        self.gatehouse()
        self.hall()
        self.court()
        self.growth()

    def gatehouse(self):
        c, p, g = self.c, self.body, self.trim
        for s in (-1, 1):
            self.tower(s * 4.9, -16.0, 1.55, 11.5, 9.5)
            self.wall(s * 4.9, -16.0, 4.2, 9, 4.2, 0, True)
            self.curtain(s * 8.35, -14.05, 3.9, s * .52)
            self.wall(s * 8.2, -14.0, 5.4, 6, 1.7, s * .52)
        self.at(p, 0, -16.0)
        # Three mouldings, one inside the other, then the teeth of a gate of icicles.
        for k, (t, mat) in enumerate((("CLEAR", .62), ("LIGHT", .30), ("DEEP", .34))):
            self.order(p, 2.72 + (0, .62, .92)[k], .3, 4.0, 3.5 + (0, .84, 1.24)[k], -(.95 + (.0, .14, .0)[k]), 1.9 + (0, .28, 0)[k], mat, c[t], 8)
        for k in range(9):
            q = (k - 4) / 4.6
            z = 4.0 + 3.5 * (1 - abs(q) ** 1.7)
            p.tube([(q * 2.7, 0, z + .1), (q * 2.7, 0, z - .75 - .45 * ((k * 5) % 3))], [.13, 0], 5, c["LIGHT"], caps=False)
        # The wall over it, and a gable with a snowflake in a ring.
        arch, crown = self.lancet(3.98, .3, 4.0, 5.2, 8)[1:-1], 11.2
        rows = [[(x, y, z) for y, z in ((-.80, z), (-.80, crown), (.80, crown), (.80, z))] for x, z in arch]
        p.grid(rows, c["CLEAR"], False, fix=True)
        p.box((0, 0, crown + .08), (8.4, 2.05, .30), c["LIGHT"], .05)
        for k in range(9):
            p.tube([((k - 4) * .92, -.72, crown - .62), ((k - 4) * .92, -1.0, crown - .02)], [.04, .13], 4, c["LIGHT"], caps=False)
        p.prism([(-3.3, crown + .2), (3.3, crown + .2), (0, crown + 5.2)], -.62, .62, c["CLEAR"])
        for s in (-1, 1):
            p.tube([(s * 3.5, -.0, crown + .15), (0, 0, crown + 5.5)], .30, 4, c["LIGHT"], caps=False, smooth_=False)
            for t in (.14, .34, .54, .74):
                x, z = s * 3.5 * (1 - t), crown + .15 + 5.35 * t
                p.tube([(x, 0, z), (x + s * .32, 0, z + .22), (x + s * .30, 0, z + .72)], [.13, .12, 0], 5, c["LIGHT"], caps=False)
            self.lump(p, s * 2.6, 0, crown + .28, 1.3, .9, .22)
        g.m = p.m.copy()
        for way in (0, PI):
            p.m = self.base @ Matrix.Translation((0, -16.0, 0)) @ Matrix.Rotation(way, 4, "Z")
            for k in range(9):  # a row of little arches over the great one, stepping up with it
                x = (k - 4) * .86
                low = 9.75 - .50 * abs(k - 4) + .12
                inner, p.m = p.m, p.m @ Matrix.Translation((x, 0, 0))
                self.pane(p, self.lancet(.27, low, 10.05, .42, 4), -.815, c["WARM"] if k % 2 == 0 else c["DEEP"])
                self.order(p, .27, low, 10.05, .42, -.95, .16, .075, c["LIGHT"], 4)
                p.m = inner
            for part in (p, g):
                part.m = self.base @ Matrix.Translation((0, -16.0, 0)) @ Matrix.Rotation(way, 4, "Z")
            disc = [(math.cos(TAU * k / 20) * 1.22, crown + 1.95 + math.sin(TAU * k / 20) * 1.22) for k in range(20)]
            self.pane(p, disc[::-1], -.64, c["AQUA"])
            p.grid([[(math.cos(a) * r, y, crown + 1.95 + math.sin(a) * r) for r, y in ((1.20, -.62), (1.20, -.80), (1.46, -.80), (1.46, -.62))] for a in [TAU * k / 20 for k in range(21)]], c["LIGHT"], False, fix=True)
            self.flake(g, 0, -.72, crown + 1.95, 1.18, .10, c["GOLD"])
            self.order(g, 2.50, .3, 4.0, 3.22, -1.02, .14, .13, c["GOLD"], 8)
        self.at(g, 0, -16.0)
        g.tube([(0, 0, crown + 5.1), (0, 0, crown + 6.5)], [.11, .04], 6, c["GOLD"], caps=False)
        g.star((0, 0, crown + 7.0), .78, .22, .16, c["GOLD"], 6)
        # Long banners down the gate towers.
        for s in (-1, 1):
            self.at(g, s * 4.9, -16.0)
            sway = lambda x, z: -1.80 - .06 * math.sin(z * 1.4 + x * 2 + s) - .05 * math.cos(x * 3)
            rows = [[(x, sway(x, z) - .02 * (x * x), z - (.55 * (1 - abs(x) / .62) if j == 7 else 0)) for x in (-.62, -.31, 0, .31, .62)] for j, z in enumerate([8.3 - .62 * j for j in range(8)])]
            g.grid(rows, c["BANNER"], True, fix=False)
            g.grid([[q for q in reversed(row)] for row in rows], c["BANNER"], True, fix=False)
            g.tube([(-.80, -1.82, 8.36), (.80, -1.82, 8.36)], .055, 6, c["GOLD"])
            for e in (-.80, .80):
                g.ball((e, -1.82, 8.36), .10, c["GOLD"], 1)
            self.flake(g, 0, -1.98, 6.6, .50, .05, c["GOLD"])

    def hall(self):
        c, p, g = self.c, self.body, self.trim
        for x, y, r, h, roof, sides in ((0, 12.0, 3.1, 25, 21, 8), (-5.9, 9.4, 1.95, 17.5, 14, 8), (5.9, 9.4, 1.95, 17.5, 14, 8), (-3.7, 15.2, 1.7, 22, 14, 6), (3.7, 15.2, 1.7, 22, 14, 6)):
            self.tower(x, y, r, h, roof, sides, 3 if h > 20 else 2, 2 if sides == 8 else 1)
        self.wall(0, 11.4, 14.4, 18, 9.0)
        # The hall's front: a tall gable between the towers.
        self.at(p, 0, 6.6)
        wide, eave, peak = 3.95, 12.6, 18.6
        p.prism([(-wide, -.5), (wide, -.5), (wide, eave), (0, peak), (-wide, eave)], 0, 5.0, c["CLEAR"])
        for s in (-1, 1):
            p.tube([(s * wide, -.12, .3), (s * wide, -.12, eave), (s * wide, -.12, eave + 2.6)], [.36, .30, 0], 5, c["LIGHT"], caps=False, smooth_=False)
            p.tube([(s * wide * 1.02, -.06, eave - .1), (0, -.06, peak + .35)], .26, 4, c["LIGHT"], caps=False, smooth_=False)
            for k in range(6):
                t = (k + .6) / 6.4
                x, z = s * wide * (1 - t), eave + (peak - eave) * t + .15
                p.tube([(x, -.06, z), (x + s * .34, -.06, z + .18), (x + s * .34, -.06, z + .74)], [.12, .11, 0], 5, c["LIGHT"], caps=False)
            # Flying buttresses out to the towers of the wall.
            p.tube(curve([(s * 4.6, 5.0, 13.4), (s * 6.6, 5.6, 12.4), (s * 8.6, 6.2, 9.6), (s * 10.0, 6.6, 6.2)], 4), .24, 5, c["LIGHT"], caps=False)
            p.tube(curve([(s * 4.6, 5.0, 10.4), (s * 6.4, 5.6, 9.6), (s * 8.2, 6.1, 7.4), (s * 9.6, 6.5, 5.0)], 4), .17, 5, c["CLEAR"], caps=False)
        p.box((0, -.05, 8.35), (wide * 2, .34, .30), c["LIGHT"], .04)
        # The great door: four mouldings about a light that fills the court.
        self.pane(p, self.lancet(2.1, .3, 4.1, 3.2, 8), -.02, c["GLOW2"])
        for k, (grow, out, mat) in enumerate(((0, .22, "GOLD"), (.18, .50, "LIGHT"), (.52, .78, "CLEAR"), (.92, 1.02, "LIGHT"))):
            self.order(p, 2.1 + grow, .3, 4.1, 3.2 + grow * 1.35, -out, out + .02, (.18, .34, .40, .22)[k], c[mat], 8)
        p.box((0, -.10, 2.7), (.14, .12, 4.8), c["GOLD"])
        for s in (-1, 1):
            p.m = self.base @ Matrix.Translation((s * 1.05, 6.6, 0))
            self.order(p, .80, .5, 3.2, 1.5, -.14, .10, .08, c["GOLD"], 5)
            self.at(p, 0, 6.6)
        # The rose window.
        z, r = 11.75, 2.35
        disc = [(math.cos(TAU * k / 28) * r, z + math.sin(TAU * k / 28) * r) for k in range(28)]
        self.pane(p, disc[::-1], -.03, c["ROSE"])
        for r0, r1, out, mat in ((r * .96, r * 1.10, .34, "LIGHT"), (r * 1.10, r * 1.17, .22, "GOLD"), (r * .50, r * .56, .18, "LIGHT")):
            p.grid([[(math.cos(a) * q, y, z + math.sin(a) * q) for q, y in ((r0, 0), (r0, -out), (r1, -out), (r1, 0))] for a in [TAU * k / 28 for k in range(29)]], c[mat], False, fix=True)
        self.flake(p, 0, -.12, z, r * .98, .20, c["LIGHT"], (.40, .66), .07)
        for k in range(12):
            a = TAU * (k + .5) / 12
            p.tube([(math.cos(a) * r * .54, -.08, z + math.sin(a) * r * .54), (math.cos(a) * r * .97, -.08, z + math.sin(a) * r * .97)], .05, 4, c["LIGHT"], caps=False)
        self.at(g, 0, 6.6)
        g.tube([(0, -.06, peak + .2), (0, -.06, peak + 1.5)], [.10, .04], 6, c["GOLD"], caps=False)
        g.star((0, -.06, peak + 1.95), .68, .20, .14, c["GOLD"], 6)
        self.throne()

    def throne(self):
        c, p, g = self.c, self.body, self.trim
        self.at(p, 0, 5.2)
        for k, (w, d, z) in enumerate(((7.2, 3.9, .50), (5.8, 3.0, .72), (4.4, 2.2, .94))):
            block(p, (0, -1.7 + k * .18, z), (w, d, .24), c["LIGHT"] if k % 2 else c["DEEP"], .05)
        y = -1.15
        block(p, (0, y - .12, 1.42), (1.72, 1.25, .74), c["CLEAR"], .08)
        for s in (-1, 1):
            block(p, (s * .92, y - .12, 1.86), (.26, 1.35, .22), c["LIGHT"], .06)
            p.tube([(s * .92, y - .74, 1.05), (s * .92, y - .74, 1.86)], [.14, .11], 6, c["LIGHT"])
            self.shard(p, s * .92, y + .42, 2.6, .20, .12, 0 if s > 0 else PI, c["LIGHT"], 1.9)
        for k in range(9):  # a fan of crystals for its back
            a = (k - 4) * .17
            self.shard(p, math.sin(a) * .9, y + .52 + .05 * (k % 2), 3.3 - abs(k - 4) * .30 + .35 * (k % 2), .25, abs(a) * 1.25, 0 if a > 0 else PI, c["CLEAR"] if k % 2 else c["LIGHT"], 1.2)
        block(p, (0, y - .16, 1.86), (1.46, 1.08, .18), c["CUSHION"], .07, segments=3)
        self.at(g, 0, 5.2)
        self.flake(g, 0, y + .16, 3.35, .52, .07, c["GOLD"])
        self.wall(0, 3.7, 7.2, 1.2, 4.0)

    def court(self):
        c, p, g = self.c, self.body, self.trim
        # A fountain caught by the frost in the middle of its play.
        self.at(p, 0, -5.2)
        p.lathe([(3.15, .3), (3.25, .62), (3.05, .70), (3.05, 1.00), (3.22, 1.08), (3.22, 1.22), (2.78, 1.22), (2.70, .92), (0, .92)], 12, c["LIGHT"], smooth_=False)
        p.lathe([(2.72, .95), (0, .97)], 12, c["AQUA_ICE"], smooth_=False)
        p.lathe([(.78, .9), (.52, 1.25), (.34, 1.5), (.30, 2.2), (.50, 2.45), (1.45, 2.78), (1.62, 2.98), (1.50, 3.05), (.4, 2.92)], 12, c["CLEAR"], smooth_=False)
        p.lathe([(.30, 2.9), (.20, 3.6), (.32, 3.8), (.80, 4.02), (.90, 4.16), (.82, 4.2), (0, 4.12)], 12, c["CLEAR"], smooth_=False)
        for n, r0, z0, r1, z1, thick in ((16, 1.55, 2.98, 2.35, .95, .075), (10, .86, 4.14, 1.30, 3.0, .05)):
            for k in range(n):
                a = TAU * (k + .3 * math.sin(k * 2.2)) / n
                way = curve([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((r0 * .92, z0), (r0 + (r1 - r0) * .42, z0 + .08), (r0 + (r1 - r0) * .80, (z0 + z1) / 2), (r1, z1))], 3)
                p.tube(way, [thick * (1 + .55 * math.sin(i * 2.1 + k)) for i in range(len(way))], 5, c["LIGHT"], caps=False)
        for k in range(7):
            a = TAU * k / 7
            self.shard(p, math.cos(a) * .16, math.sin(a) * .16, 1.25 + .5 * (k % 3), .13, .12 + .30 * (k % 2), a, c["AQUA_ICE"] if k % 2 else c["LIGHT"], 4.05, 5)
        self.wall(0, -5.2, 6.4, 1.2, 6.4, 0, True)
        # Lamps down both sides: ice branches that hold a light.
        for k in range(6):
            s, q = (1 if k % 2 else -1), k // 2
            x, y = s * 4.9, -12.2 + q * 4.6
            self.at(p, x, y)
            p.lathe([(.50, .3), (.44, .56), (.26, .66), (.22, .95), (.12, 1.1), (.10, 2.7), (.17, 2.82), (.09, 2.95)], 6, c["LIGHT"], smooth_=False)
            for j in range(4):
                a = TAU * (j + .5) / 4
                p.tube(curve([(0, 0, 2.85), (math.cos(a) * .30, math.sin(a) * .30, 2.95), (math.cos(a) * .36, math.sin(a) * .36, 3.40), (math.cos(a) * .14, math.sin(a) * .14, 3.86)], 2), [.05, .05, .045, .04, .03, .02, .0], 4, c["LIGHT"], caps=False)
            p.ball((0, 0, 3.30), .25, c["AQUA"] if q % 2 else c["GLOW2"], 2)
            self.lamps.append((x, y, 3.3))
            self.wall(x, y, .8, 3, .8, 0, True)
        # Two taller ones before the steps.
        for s in (-1, 1):
            self.at(p, s * 5.4, -COURT - 2.3)
            p.lathe([(.95, -1.2), (.95, .25), (.72, .42), (.60, .60), (.42, 3.4), (.58, 3.6), (.58, 3.8), (.3, 3.9)], 6, c["CLEAR"], smooth_=False)
            for j in range(6):
                a = TAU * j / 6
                self.shard(p, math.cos(a) * .34, math.sin(a) * .34, 1.35, .13, .34, a, c["LIGHT"], 3.7, 5)
            p.ball((0, 0, 4.45), .34, c["AQUA"], 2)
            self.lump(p, 0, 0, -.05, 1.35, 1.3, .42)
            self.lamps.append((s * 5.4, -COURT - 2.3, 4.45))
            self.wall(s * 5.4, -COURT - 2.3, 1.7, 4, 1.7, 0, True)

    def growth(self):
        """Crystals as tall as houses, out of the rock behind and beside the walls."""
        c, p, rng = self.c, self.body, self.rng
        self.at(p, 0, 0)
        for deg, r, size in ((62, 21.5, 1.35), (90, 20.6, 1.75), (118, 21.5, 1.35), (36, 21.6, .85), (144, 21.6, .85), (8, 21.4, 1.05), (172, 21.4, 1.05), (-22, 21.2, .72), (202, 21.2, .72)):
            a = math.radians(deg)
            x, y = math.cos(a) * r, math.sin(a) * r
            for k in range(7):
                b = a + (k - 3) * .33 + rng.uniform(-.1, .1)
                big = (1.0, .62, .80)[k % 3] * (1 - abs(k - 3) * .10)
                off = abs(k - 3) * .62 * size
                self.shard(p, x - math.sin(a) * (k - 3) * .72 * size + math.cos(a) * .3 * (k % 2), y + math.cos(a) * (k - 3) * .72 * size + math.sin(a) * .3 * (k % 2), 8.4 * size * big, (.62 + .20 * (k % 3 == 0)) * size * (1 - .05 * off), .10 + .13 * abs(k - 3), b, c[("DEEP", "CLEAR", "LIGHT")[(k + int(deg)) % 3]], -1.5)
            self.lump(p, x, y, -.2, 2.6 * size, 2.6 * size, .55 * size)
            self.wall(x, y, 4.4 * size, 4, 2.4 * size, a + PI / 2)
