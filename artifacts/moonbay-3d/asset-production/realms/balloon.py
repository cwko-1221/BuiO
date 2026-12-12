"""blender -b --factory-startup -P balloon.py -- <out dir>: the hot-air balloon."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from realm_kit import *  # noqa: E402,F403
from realm_kit import PI, TAU, Palette, Part, World, math, out_dir, reset, smooth  # noqa: E402

reset()
P = Palette()
GOLD, GLOW, WOOD2 = P("ffc64a", .12), P("ffd977", .95), P("7d4630")


def balloon_parts(p, stripes, basket=True):
    R = 3.0
    prof = []
    for i in range(15):
        t = i / 14
        z = 2.9 + 6.4 * t
        r = R * math.sin(PI * (.5 + .5 * t)) ** .5 if t > .45 else .75 + (R * math.sin(PI * (.5 + .5 * .45)) ** .5 - .75) * smooth(0, .46, t) ** .85
        prof.append((max(r, 0 if i == 14 else .05), z))
    made = p.lathe(prof, 32, stripes[0], lambda a, z, r: r * (1 + .03 * abs(math.sin(a * 8))))
    for f in made:
        c = p.m.inverted() @ f.calc_center_median()
        k = int((math.atan2(c.y, c.x) % TAU) / TAU * 16)
        f.material_index = stripes[k % len(stripes)]
        if 5.35 < c.z < 5.95:
            f.material_index = GOLD
    p.lathe([(.80, 2.75), (.86, 2.85), (.80, 3.0)], 20, GOLD)
    p.ball((0, 0, 9.35), .2, GOLD, 1)
    if basket:
        wick, rim_ = P("c98a4f"), P("8a5230")
        p.lathe([(0, .12), (.72, .12), (.86, .9), (.92, 1.0), (.92, 1.12), (.80, 1.12), (.74, .25), (0, .25)], 16, wick, smooth_=False)
        for z, r in ((.35, .78), (.62, .83), (1.06, .93)):
            p.tube([(math.cos(TAU * i / 20) * r, math.sin(TAU * i / 20) * r, z) for i in range(21)], .05, 5, rim_, caps=False)
        for i in range(6):
            a = TAU * i / 6
            p.cyl((math.cos(a) * .86, math.sin(a) * .86, 1.1), (math.cos(a) * .78, math.sin(a) * .78, 2.8), .028, .028, 4, rim_)
            p.ball((math.cos(a + .5) * .98, math.sin(a + .5) * .98, .62), .16, P("e8cf95"), 1, (.8, .8, 1.3))
        p.ball((0, 0, 2.05), .24, GLOW, 2, (1, 1, 1.5))
        p.cyl((0, 0, 1.55), (0, 0, 1.8), .18, .22, 8, GOLD)


W = World("sky-balloon", P, "6f6a78", ao=.5)
b = Part()
balloon_parts(b, [P("b8483a"), P("f3e6c8"), P("2f5f86"), P("f3e6c8")])
for s in (-1, 1):
    b.tube([(s * .9, -.2, .95), (s * 1.5, -.35, .5), (s * 1.9, -.4, .02)], .035, 4, P("8a5230"))
    b.box((s * 1.95, -.4, .06), (.14, .14, .34), WOOD2)
W.add("balloon", b, angle=50)
W.export(out_dir())
