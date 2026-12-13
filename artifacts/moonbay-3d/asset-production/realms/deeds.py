"""blender -b --factory-startup -P deeds.py -- <out dir>

Things to carry, turn and set down in the learning quests of Moonbay Coast. Each is its own small model about
its own foot; the game sets copies of them out and moves them about.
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
W = World("deeds", P, "4a4038", ao=.55, reach=.9)

WOOD, WOOD2, WOOD3 = P("c8a07a", mat="shipwood"), P("8d6c53", mat="shipwood"), P("e2c39c", mat="shipwood")
MARBLE, ASHLAR, GOLD, BRONZE = P("fbf3ea", mat="marble"), P("efe6d6", mat="ashlar"), P("fff0d8", mat="gold"), P("f3e4cf", mat="bronze")
ROCK, SHELL, CORAL = P("d2cfc6", mat="reefrock"), P("f3e6e4", mat="shell"), P("ffffff", mat="coral")
IRON, STEEL, COPPER = P("4b5258"), P("b9c2c8"), P("c9814e")
BRIGHT, BRASS, PENNY = P("aebccb", mat="metal"), P("e0a02c", mat="metal"), P("cf7a45", mat="metal")
WHITE, CREAM, INK, RED, YEL, BLU, GRN, BLK = P("f6f3ea"), P("f0e2c4"), P("2a3036"), P("cf4437"), P("f0b92f"), P("2f6fc4"), P("3f9a58"), P("33363c")


def thing(name, build, angle=40, colour=None, ao=None):
    p = Part()
    build(p)
    W.add(name, p, (0, 0, 0), solid=False, angle=angle, colour=colour, ao=ao)


def rot(p, *turns):
    """p.m turned for the pieces that follow; returns the old frame."""
    keep = p.m
    for a, axis in turns:
        p.m = p.m @ Matrix.Rotation(a, 4, axis)
    return keep


# ---------------------------------------------------------------- freight, paint, planting
def crate(p):
    s = .78
    p.box((0, 0, s / 2), (s * .92, s * .92, s * .92), WOOD2)
    for z in (.07, s - .07):
        for a in range(4):
            keep = rot(p, (a * PI / 2, "Z"))
            p.box((0, -s / 2, z), (s, .07, .13), WOOD3, .012)
            p.m = keep
    for a in range(4):
        keep = rot(p, (a * PI / 2, "Z"))
        p.box((-s / 2 + .05, -s / 2 - .005, s / 2), (.12, .075, s), WOOD3, .012)
        for k in range(4):
            p.box((0, -s / 2 + .025, .17 + k * .148), (s - .2, .045, .13), WOOD, .01)
        for x in (-s / 2 + .05, s / 2 - .05):
            for z in (.07, s - .07):
                p.ball((x, -s / 2 - .045, z), .018, IRON, 1)
        p.m = keep
    for k in range(5):
        p.box((-s / 2 + .10 + k * .145, 0, s - .01), (.135, s - .06, .05), WOOD, .01)


def bucket(colour):
    def build(p):
        p.lathe([(.22, 0), (.23, .03), (.30, .50), (.315, .52), (.315, .56), (.285, .56), (.275, .50)], 28, STEEL)
        for z, r in ((.12, .247), (.40, .290)):
            p.lathe([(r, z - .02), (r + .014, z), (r, z + .02)], 28, IRON)
        paint = P(colour, .10)
        p.lathe([(0, .05), (.20, .05), (.235, .06), (.272, .40), (.278, .50)], 28, paint)
        for a, l in ((.4, .20), (1.3, .33), (2.1, .14), (4.0, .26), (5.2, .17)):
            p.tube([(math.cos(a) * .318, math.sin(a) * .318, .555), (math.cos(a) * .312, math.sin(a) * .312, .5), (math.cos(a) * (.312 - l * .14), math.sin(a) * (.312 - l * .14), .53 - l)], [.045, .036, .026], 7, paint)
        for s in (-1, 1):
            p.cyl((s * .285, 0, .50), (s * .335, 0, .50), .034, .034, 12, IRON)
    return build


def bucket_handle(p):
    # Hinged along its own origin, so it can hang, lie on the rim or swing as the bucket tips.
    p.tube([(math.cos(t) * .318, 0, math.sin(t) * .30) for t in [PI * i / 16 for i in range(17)]], .013, 8, IRON)
    p.tube([(-.085, 0, .298), (0, 0, .303), (.085, 0, .298)], .030, 10, WOOD2)


def bucket_paint(p):
    # The level of the paint inside; the game gives it its colour and lets it sink as it is poured.
    p.lathe([(0, 0), (.16, -.004), (.262, 0), (.274, .010)], 32, WHITE)


def plot(p):
    # Raked soil: four soft furrows, crumbled all over, pale on the ridges and damp in between.
    def height(x, y):
        return .100 + .024 * math.cos((y + .5) * TAU * 2) + .050 * fbm(x * 5 + 3, y * 5, 1.7, 4) + .034 * fbm(x * 17, y * 17 + 5, .3, 2)
    n = 26
    soil = P("7a5235", vary=.22)
    p.grid([[(-.5 + i / n, -.5 + j / n, max(.05, height(-.5 + i / n, -.5 + j / n))) for i in range(n + 1)] for j in range(n + 1)][::-1], soil, True, fix=False)
    p.box((0, 0, -.06), (1.0, 1.0, .12), P("3c2619"), .01)
    for a in range(4):
        keep = rot(p, (a * PI / 2, "Z"))
        p.tube([(-.53, -.53, .07), (.53, -.53, .07)], .042, 7, WOOD2)
        p.cyl((-.53, -.53, -.1), (-.53, -.53, .17), .05, .045, 8, WOOD2)
        p.m = keep


def sprout(p):
    # A seedling: a short stem, two seed leaves and a pair of true ones above.
    stem, leaf, tip = P("8fc05a", .04), P("6db043", .05, vary=.2), P("a9d86a", .06)
    p.tube([(0, 0, 0), (.015, .01, .12), (0, 0, .24)], [.018, .015, .010], 7, stem)
    for a, z, l, lift, c in ((.3, .12, .17, .05, leaf), (.3 + PI, .12, .17, .05, leaf), (1.9, .21, .14, .09, tip), (1.9 + PI, .21, .14, .09, tip)):
        ca, sa = math.cos(a), math.sin(a)
        rows = []
        for i in range(6):
            t = i / 5
            w = .055 * math.sin(PI * min(1, .08 + t * .92)) ** .8
            rows.append([(ca * l * t - sa * w * u, sa * l * t + ca * w * u, z + lift * math.sin(t * PI * .75) - .02 * abs(u)) for u in (-1, 0, 1)])
        p.grid(rows, c, fix=False)
        p.grid([r[::-1] for r in rows], c, fix=False)


def bell(p):
    for s in (-1, 1):
        p.cyl((s * .75, 0, -.2), (s * .72, 0, 2.1), .10, .085, 10, WOOD2)
        p.tube([(s * .72, 0, 1.45), (s * .38, 0, 2.02)], .05, 7, WOOD2)
    p.tube([(-1.0, 0, 2.08), (0, 0, 2.2), (1.0, 0, 2.08)], .09, 10, WOOD3)
    for s in (-1, 1):
        p.ball((s * 1.02, 0, 2.08), .12, GOLD, 2)


def bell_cup(p):
    # Hung from its own crown, so the game can swing it.
    p.lathe([(.04, 0), (.10, -.03), (.16, -.12), (.19, -.36), (.25, -.56), (.33, -.66), (.335, -.70), (.29, -.70), (.22, -.56), (.15, -.34), (.11, -.14), (0, -.10)], 40, BRASS)
    p.lathe([(.205, -.40), (.215, -.42), (.205, -.44)], 36, P("c98a24"))
    p.cyl((0, 0, -.2), (0, 0, -.70), .014, .014, 6, IRON)
    p.ball((0, 0, -.72), .065, IRON, 2)
    p.tube([(0, 0, -.76), (0, 0, -1.02)], .012, 5, P("d9b98a"))
    p.ball((0, 0, -1.05), .045, RED, 2)


# ---------------------------------------------------------------- the circuit
def battery(p):
    p.box((0, 0, .20), (1.15, .70, .10), WOOD2, .02)
    keep = p.m
    for k, x in enumerate((-.30, .30)):
        p.m = keep @ Matrix.Translation((x, 0, .25))
        p.lathe([(.23, 0), (.24, .02), (.24, .52), (.23, .54)], 28, P("d2473a"))
        p.lathe([(.24, .54), (.243, .56), (.243, .80), (.23, .82), (.09, .83), (.085, .90), (0, .905)], 28, COPPER)
        p.lathe([(.245, .30), (.248, .31), (.248, .45), (.245, .46)], 28, P("f4e6c2"))
    p.m = keep
    p.tube([(-.30, 0, 1.14), (0, 0, 1.26), (.30, 0, 1.14)], .022, 7, BLK)
    for s in (-1, 1):
        for d in (-1, 1):
            p.box((s * .5, d * .28, .08), (.12, .12, .16), WOOD2, .01)


def clip(p):
    """A post with a brass spring clip; two of them hold one thing between them."""
    p.lathe([(.16, 0), (.16, .05), (.10, .08), (.07, .12), (.06, .70), (.09, .74)], 16, WOOD2)
    p.lathe([(.10, .74), (.11, .78), (.07, .82)], 16, GOLD)
    for s in (-1, 1):
        p.grid([[(x, s * (.055 - .025 * math.sin(PI * t)), .80 + t * .26) for x in (-.07, .07)] for t in (0, .25, .5, .75, 1)], GOLD, fix=True)
        p.grid([[(x, s * (.067 - .025 * math.sin(PI * t)), .80 + t * .26) for x in (.07, -.07)] for t in (0, .25, .5, .75, 1)], GOLD, fix=True)


def bulb(p):
    p.box((0, 0, .06), (.62, .62, .12), WOOD2, .02)
    p.lathe([(.16, .12), (.16, .30), (.13, .32), (.13, .42)], 22, GOLD)
    for k in range(4):
        p.lathe([(.13, .42 + k * .03), (.145, .435 + k * .03), (.13, .45 + k * .03)], 22, COPPER)
    p.tube([(-.05, 0, .52), (-.06, 0, .78), (-.03, 0, .84), (0, 0, .76), (.03, 0, .84), (.06, 0, .78), (.05, 0, .52)], .008, 5, IRON)


def bulb_glass(p):
    p.lathe([(.12, .53), (.14, .60), (.24, .78), (.265, .92), (.24, 1.06), (.15, 1.16), (0, 1.19)], 28, P("ffffff", .0))


def key(p):
    p.tube([(math.cos(a) * .15, 0, .55 + math.sin(a) * .15) for a in [TAU * i / 18 for i in range(19)]], .035, 8, BRASS, caps=False)
    p.cyl((0, 0, .40), (0, 0, 0), .032, .032, 10, BRASS)
    p.box((.07, 0, .05), (.13, .035, .06), BRASS, .008)
    p.box((.055, 0, .15), (.10, .035, .05), BRASS, .008)


def coin(p):
    keep = rot(p, (PI / 2, "X"))
    p.m = Matrix.Translation((0, 0, .30)) @ p.m
    p.lathe([(0, -.03), (.28, -.03), (.30, -.018), (.30, .018), (.28, .03), (0, .03)], 36, PENNY)
    for side in (1, -1):
        z = lambda h: side * h
        # A beaded rim, and a star struck on each face.
        p.lathe([(.262, z(.028)), (.268, z(.044)), (.290, z(.044)), (.298, z(.020))][::side], 40, PENNY)
        for k in range(28):
            a = TAU * k / 28
            p.ball((math.cos(a) * .240, math.sin(a) * .240, z(.031)), .011, PENNY, 1)
        star = [(math.cos(PI / 2 + PI * k / 5) * (.165 if k % 2 == 0 else .070), math.sin(PI / 2 + PI * k / 5) * (.165 if k % 2 == 0 else .070)) for k in range(10)]
        for k in range(10):
            q, r = star[k], star[(k + 1) % 10]
            tri = [p.v(q[0], q[1], z(.031)), p.v(r[0], r[1], z(.031)), p.v(0, 0, z(.062))]
            p.faces([tuple(tri[::side])], PENNY, False, fix=False)
    p.m = keep


def spoon(p):
    p.tube([(0, 0, 0), (0, .01, .25), (0, .0, .46)], [.03, .02, .022], 8, BRIGHT, flat=.5)
    p.ball((0, 0, .60), .16, BRIGHT, 3, (.78, .26, 1.1))


def nail(p):
    p.lathe([(0, 0), (.035, .10), (.035, .62), (.12, .63), (.12, .67), (0, .68)], 16, BRIGHT)


def stick(p):
    p.tube([(0, 0, 0), (.03, .01, .22), (-.01, 0, .44), (.02, 0, .68)], [.05, .045, .04, .03], 8, P("8a6240"))
    p.tube([(-.005, 0, .40), (.12, 0, .52)], [.025, .012], 6, P("8a6240"))
    p.ball((.14, 0, .55), .06, P("6fae4a"), 1, (1.4, .3, .8))


def eraser(p):
    p.box((0, 0, .22), (.34, .16, .44), P("f2f0ea"), .04)
    p.box((0, 0, .14), (.36, .18, .28), P("3a6fc0"), .02)


def ruler(p):
    p.box((0, 0, .36), (.15, .025, .72), P("f7c24a"), .004)
    for k in range(13):
        p.box((-.045 if k % 5 else -.03, -.014, .04 + k * .053), (.04 if k % 5 else .07, .004, .007), INK)


def marble_ball(p):
    p.ball((0, 0, .26), .25, P("7fd0d8"), 4)
    p.tube([(math.cos(t * 3) * .15, math.sin(t * 3) * .15, .10 + t * .16) for t in [i * .2 for i in range(11)]], .03, 6, P("e85a6a"))


# ---------------------------------------------------------------- tidying up
def recycling_bin(colour, waste=False):
    def build(p):
        c = P(colour)
        p.box((0, 0, .56), (.86, .74, 1.0), c, .06)
        p.box((0, 0, 1.12), (.94, .82, .14), c, .05)
        p.box((0, -.40, .98), (.52, .06, .16), BLK, .03)
        p.box((0, -.385, .52), (.60, .02, .52), WHITE, .02)
        # Three arrows chasing one another.
        if waste:
            # A plain sack, tied at the neck.
            p.ball((0, -.402, .48), .135, BLK, 3, (1, .16, 1.05))
            p.tube([(-.05, -.405, .62), (0, -.405, .60), (.05, -.405, .62)], .022, 6, BLK, flat=.5)
            p.tube([(-.07, -.405, .70), (0, -.405, .61), (.07, -.405, .70)], [.004, .024, .004], 6, BLK, flat=.5)
        for k in range(0 if waste else 3):
            a0 = TAU * k / 3 + .2
            pts = [(math.cos(a0 + t) * .165, -.402, .52 + math.sin(a0 + t) * .165) for t in (0, .25, .5, .75, 1.0, 1.25)]
            p.tube(pts, .030, 6, c, flat=.5)
            e, g = a0 + 1.22, a0 + 1.78
            p.cyl((math.cos(e) * .165, -.402, .52 + math.sin(e) * .165), (math.cos(g) * .150, -.402, .52 + math.sin(g) * .150), .072, .002, 10, c)
        for x in (-.30, .30):
            p.cyl((x - .04, .30, .07), (x + .04, .30, .07), .09, .09, 14, BLK)
    return build


def newspaper(p):
    # Folded once across and tied: the fold stands proud, pages fan a little, and there is print on the front.
    for k in range(7):
        p.box((.004 * (k % 3), -.006 * k, .018 + k * .022), (.58, .42 - .006 * k, .016), (WHITE, CREAM, P("e6dfcc"))[k % 3], .004)
    p.tube([(-.29, .21, .085), (0, .216, .088), (.29, .21, .085)], .076, 10, WHITE, flat=.9)
    z = .168
    p.box((0, .125, z), (.50, .050, .004), INK)
    p.box((0, .083, z), (.50, .006, .004), INK)
    p.box((.13, -.03, z), (.22, .15, .004), P("9aa1a8"))
    p.box((.10, -.06, z + .002), (.10, .07, .004), P("5d6a74"))
    for col, x in ((0, -.17), (1, -.055)):
        for k in range(8):
            p.box((x - (.012 if k % 3 == 2 else 0), .050 - k * .026, z), (.10 - (.024 if k % 3 == 2 else 0), .010, .003), INK)
    for k in range(3):
        p.box((.13, -.125 - k * .022, z), (.22 - .05 * (k == 2), .009, .003), INK)
    string = P("c9a15a")
    for s in (1,):
        p.tube([(-.10, -.225, .0), (-.10, -.222, .176), (-.10, .0, .180), (-.10, .222, .176), (-.10, .226, 0)], .010, 6, string)


def carton(p):
    p.box((0, 0, .19), (.52, .40, .38), P("c69a63"), .01)
    for s in (-1, 1):
        keep = p.m
        p.m = p.m @ Matrix.Translation((s * .26, 0, .38)) @ Matrix.Rotation(s * .55, 4, "Y")
        p.box((s * .11, 0, 0), (.22, .40, .012), P("d6ad78"))
        p.m = keep
    p.box((0, 0, .381), (.07, .40, .006), P("a67c48"))


def can(p):
    p.lathe([(.12, 0), (.14, .02), (.15, .05), (.15, .40), (.13, .44), (.125, .455), (.115, .45), (0, .445)], 26, STEEL)
    p.lathe([(.1515, .08), (.153, .09), (.153, .37), (.1515, .38)], 26, P("d8443a"))
    p.ball((.04, 0, .452), .03, IRON, 1, (1.5, 1, .25))


def tin(p):
    p.lathe([(.18, 0), (.19, .015), (.18, .03), (.18, .34), (.19, .355), (.18, .37)], 26, STEEL)
    p.lathe([(.182, .06), (.184, .07), (.184, .30), (.182, .31)], 26, P("3f9a58"))
    p.m = Matrix.Translation((.13, 0, .42)) @ Matrix.Rotation(-.9, 4, "Y")
    p.lathe([(0, 0), (.17, 0), (.178, .006), (.17, .012), (0, .012)], 24, STEEL)


def bottle(p):
    body = P("8fd0e6")
    p.lathe([(.10, 0), (.13, .02), (.135, .10), (.12, .13), (.135, .16), (.12, .20), (.135, .24), (.13, .36), (.06, .50), (.05, .54)], 24, body)
    p.lathe([(.06, .53), (.062, .60), (0, .605)], 18, P("2f6fc4"))
    p.lathe([(.1365, .25), (.138, .26), (.138, .34), (.1365, .35)], 24, WHITE)


def shampoo(p):
    p.ball((0, 0, .24), .24, P("e58ac0"), 3, (.75, .5, 1.0))
    p.box((0, 0, .03), (.28, .18, .06), P("e58ac0"), .02)
    p.cyl((0, 0, .46), (0, 0, .56), .05, .05, 14, WHITE)
    p.tube([(0, 0, .56), (0, 0, .64), (0, -.12, .65)], .025, 8, WHITE)


def jar(p):
    p.lathe([(.16, 0), (.18, .02), (.185, .30), (.15, .36), (.15, .40)], 26, P("a9dcc4"))
    p.lathe([(.16, .39), (.165, .40), (.165, .47), (0, .475)], 26, YEL)


def tissue(p):
    p.ball((0, 0, .14), .17, WHITE, 3, (1.1, 1, .85), rough=.55, freq=2.6, seed=4)


def pizza_box(p):
    p.box((0, 0, .035), (.64, .64, .07), P("cda46c"), .01)
    p.m = Matrix.Translation((0, .32, .07)) @ Matrix.Rotation(-1.15, 4, "X")
    p.box((0, -.32, .01), (.64, .64, .02), P("d9b47e"), .005)
    p.m = Matrix.Identity(4)
    for x, y, r in ((-.12, -.06, .10), (.14, .08, .07), (.02, -.18, .05)):
        p.ball((x, y, .072), r, P("a8702f"), 2, (1, .8, .05))


# ---------------------------------------------------------------- heavens
def globe(name, r, build_tone, ring=None, tilt=0.0):
    p = Part()
    p.m = Matrix.Translation((0, 0, r)) @ Matrix.Rotation(tilt, 4, "Y")
    p.ball((0, 0, 0), r, WHITE, 5)
    if ring:
        for a, b, c in ring:
            rr = [[(math.cos(TAU * i / 64) * q, math.sin(TAU * i / 64) * q, 0) for i in range(64)] for q in (a, b)]
            p.grid(rr, P(c), wrap=True)
            p.grid(rr[::-1], P(c), wrap=True)
    back = p.m.inverted()

    def tone(q, n, c, m):
        return build_tone(back @ q / r) if m == WHITE else c
    W.add(name, p, (0, 0, 0), solid=False, angle=80, colour=tone, ao=0)


def blotch(a, b, c, f, lo=.0, hi=.35):
    def tone(d):
        n = fbm(d.x * f, d.y * f, d.z * f, 4)
        return mix(mix(lin(a), lin(b), smooth(lo, hi, n + .15)), lin(c), smooth(.15, .45, fbm(d.x * f * 2.3 + 5, d.y * f * 2.3, d.z * f * 2.3, 3)) * .6)
    return tone


def bands(cols, warp=.05, f=2.0):
    def tone(d):
        z = d.z + warp * fbm(d.x * f, d.y * f, d.z * f * 2, 3) * 2
        t = (z + 1) / 2 * (len(cols) - 1)
        i = max(0, min(len(cols) - 2, int(t)))
        return mix(lin(cols[i]), lin(cols[i + 1]), smooth(.25, .75, t - i))
    return tone


def jupiter(d):
    c = bands(["8a6a4c", "c9a27a", "efe0c4", "b9774a", "f2e6cf", "d9b48a", "a9633c", "efdcbc", "c08a5c", "e8d3b0", "94704f"], .07, 3)(d)
    spot = math.hypot((math.atan2(d.y, d.x) + 1.4) * 1.0, (d.z + .28) * 1.9)
    return mix(lin("c4452c"), c, smooth(.20, .30, spot))


def earth(d):
    land = fbm(d.x * 1.7 + 2, d.y * 1.7, d.z * 1.7, 4)
    c = mix(lin("1f5fb8"), lin("2f86d0"), smooth(-.3, .1, land))
    c = mix(c, mix(lin("4f9a48"), lin("b79a5c"), smooth(-.1, .3, fbm(d.x * 3, d.y * 3, d.z * 3 + 4))), smooth(.06, .12, land))
    c = mix(c, lin("f6fbff"), smooth(.78, .88, abs(d.z)))
    return mix(c, lin("ffffff"), smooth(.12, .3, fbm(d.x * 2.6 + 9, d.y * 2.6, d.z * 5, 4)) * .85)


def stand(p):
    p.lathe([(.46, 0), (.46, .07), (.40, .10), (.36, .12), (.24, .16), (.19, .26), (.17, .62), (.20, .72), (.30, .80), (.36, .84), (.36, .90), (.30, .90), (.25, .86), (0, .84)], 32, MARBLE, lambda a, z, r: r * (1 - .05 * abs(math.cos(a * 8))) if .25 < z < .65 else r)
    p.lathe([(.365, .855), (.375, .87), (.365, .885)], 32, GOLD)


# ---------------------------------------------------------------- treasure and words
def chest(p):
    p.box((0, 0, .24), (1.15, .72, .44), WOOD, .03)
    for s in (-1, 1):
        p.box((0, s * .335, .50), (1.15, .05, .16), WOOD, .01)
        p.box((s * .55, 0, .50), (.05, .66, .16), WOOD, .01)
    for x in (-.46, 0, .46):
        for s in (-1, 1):
            p.box((x, s * .368, .30), (.11, .03, .58), GOLD, .01)
    for s in (-1, 1):
        p.box((0, s * .36, .585), (1.2, .06, .05), GOLD, .01)
        p.box((s * .575, 0, .585), (.06, .72, .05), GOLD, .01)
    # Heaped gold: a lumpy core, coins lying every way, goblet stems and stones among them.
    p.ball((-.06, 0, .46), .46, P("f2b53a", .10), 4, (1.05, .64, .56), rough=.30, freq=5)
    for i in range(120):
        a, d = rnd.random() * TAU, .44 * rnd.random() ** .6
        keep = p.m
        p.m = Matrix.Translation((math.cos(a) * d * 1.12, math.sin(a) * d * .66, .735 - d * d * 1.0 + rnd.uniform(-.02, .03))) @ Euler((rnd.uniform(-1.1, 1.1), rnd.uniform(-1.1, 1.1), 0)).to_matrix().to_4x4()
        p.lathe([(0, -.011), (.066, -.011), (.072, 0), (.066, .011), (0, .011)], 14, P(("ffc93c", "f7b02a", "ffe07a")[i % 3], .12), smooth_=False)
        p.m = keep
    for x, y, z, r, c in ((-.27, -.09, .70, .078, "e0203f"), (.24, .05, .71, .07, "2f7fe8"), (.04, -.17, .70, .06, "25b06e"), (-.05, .10, .77, .055, "a64fe0"), (.36, -.12, .62, .05, "e0203f")):
        p.ball((x, y, z), r, P(c, .22), 1)


def chest_lid(p):
    # Hinged along its own origin, opening backwards.
    arc = [(-math.cos(PI * i / 12) * .36 - .36, math.sin(PI * i / 12) * .30) for i in range(13)]
    for x0, x1, m, k in ((-.575, .575, WOOD3, 1.0), (-.515, -.405, GOLD, 1.06), (-.055, .055, GOLD, 1.06), (.405, .515, GOLD, 1.06)):
        out = [[(x, -.36 + (y + .36) * k, z * k) for y, z in arc] for x in (x0, x1)]
        p.grid(out, m, True, fix=False)
        p.grid([r[::-1] for r in out], m, True, fix=False)
        for x in (x0, x1):
            c = p.v(x, -.36, 0)
            ring = [p.v(x, -.36 + (y + .36) * k, z * k) for y, z in arc]
            p.faces([(ring[i], ring[i + 1], c) for i in range(12)], m, False, fix=False)
    p.box((0, -.74, .0), (.16, .05, .20), GOLD, .02)


def flag(p):
    p.lathe([(.22, 0), (.20, .08), (.06, .14)], 14, ROCK)
    p.cyl((0, 0, 0), (0, 0, 2.1), .035, .025, 9, WOOD3)
    p.ball((0, 0, 2.13), .055, GOLD, 2)


def hole(p):
    # Earth thrown up round a pit; the pit itself is dark enough to look deep.
    soil, deep = P("9a7350", vary=.4), P("33241a", vary=.2)
    p.lathe([(.0, .025), (.22, .027), (.36, .032), (.43, .06)], 30, deep)
    # Spoil: lumps on lumps, dark and damp by the pit, dry and broken where it meets the grass.
    damp, dry, turf = P("6d4c33", vary=.45), P("a3805c", vary=.45), P("7f9a3f", vary=.4)
    for k in range(64):
        a = TAU * k / 64 + rnd.uniform(-.06, .06)
        ring = k % 4
        r = (.46, .54, .62, .74)[ring] * (1 + .10 * math.sin(a * 3 + 1) + rnd.uniform(-.06, .06))
        p.ball((math.cos(a) * r, math.sin(a) * r, (.05, .07, .05, .0)[ring]), rnd.uniform(.085, .14) * (.75 if ring == 3 else 1), (damp, damp, soil, dry)[ring], 2, (1, 1, .8), rough=.55, freq=4.5, seed=k)
    for k in range(26):
        a, r = rnd.random() * TAU, rnd.uniform(.72, 1.02)
        p.ball((math.cos(a) * r, math.sin(a) * r, .0), rnd.uniform(.025, .06), dry, 1, (1, 1, .8), rough=.5, freq=4, seed=k + 90)
    for k in range(14):
        a, r = rnd.random() * TAU, rnd.uniform(.56, .80)
        x, y = math.cos(a) * r, math.sin(a) * r
        for j in range(4):
            t = rnd.random() * TAU
            p.tube([(x, y, .05), (x + math.cos(t) * .04, y + math.sin(t) * .04, .13), (x + math.cos(t) * .10, y + math.sin(t) * .10, .17)], [.012, .010, .003], 4, turf, flat=.4)


def mound(p):
    p.ball((0, 0, -.12), .62, P("b98d62", vary=.4), 4, (1, 1, .55), rough=.35, freq=2.2, seed=2)
    for a in (PI / 4, -PI / 4):
        keep = rot(p, (a, "Z"))
        p.box((0, 0, .235), (.78, .13, .035), RED, .01)
        p.m = keep


def slab(p):
    """A standing stone that a word is written on."""
    out = [(-.55, 0), (.55, 0), (.57, .62), (.46, .86), (.20, .98), (-.14, 1.0), (-.44, .88), (-.58, .60)]
    p.prism(out, -.11, .11, ASHLAR)
    p.prism([(x * .84, .07 + z * .86) for x, z in out], -.135, -.105, MARBLE)
    p.box((0, 0, .03), (1.35, .50, .10), ROCK, .03)


def leaf_stand(p):
    # A lotus growing at the water's edge: pebbles, two small leaves, a bud, and the stem that holds the big leaf up.
    green, pale = P("4f8f3c", vary=.2), P("86b65a", vary=.2)
    for k in range(9):
        a = TAU * k / 9 + rnd.uniform(-.2, .2)
        p.ball((math.cos(a) * .30, math.sin(a) * .24, .03), rnd.uniform(.07, .12), ROCK, 2, (1.15, 1, .7), rough=.25, freq=2.5, seed=k)
    p.tube([(0, .10, 0), (.03, .12, .30), (0, .08, .62), (0, .04, .74)], [.040, .034, .030, .026], 9, green)
    for x, y, z, r, t in ((-.42, .06, .14, .22, .25), (.40, .10, .20, .19, -.3)):
        p.tube([(x * .3, y, 0), (x * .8, y, z * .7), (x, y, z)], .014, 6, green)
        keep = p.m
        p.m = p.m @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(t, 4, "Y")
        p.lathe([(0, 0), (r * .6, .012), (r, .045)], 20, pale, lambda a, z_, rr: rr * (1 + .05 * math.sin(a * 7)))
        p.m = keep
    p.tube([(.16, .12, 0), (.30, .14, .34), (.34, .12, .60)], [.020, .016, .014], 7, green)
    bud = P("f29ac0", .06, top="ffd9e8", span=(.58, .86))
    p.ball((.34, .12, .70), .10, bud, 3, (.8, .8, 1.35))
    for k in range(5):
        a = TAU * k / 5
        p.ball((.34 + math.cos(a) * .055, .12 + math.sin(a) * .055, .66), .065, bud, 2, (.7, .7, 1.4))


def leaf_face(p):
    # The big leaf, facing the front, about its own middle: green and frilled outside, cream where the word goes.
    p.m = Matrix.Rotation(PI / 2, 4, "X")
    frill = lambda a, z, r: r * (1 + (.030 * math.sin(a * 11) + .035 * math.sin(a * 3 + 1) - .30 * math.exp(-((a - 1.2 * PI) / .10) ** 2)) * min(1, max(0, (r - .40) / .15)))
    p.lathe([(0, -.030), (.40, -.022), (.60, .010), (.66, .050), (.655, .062), (.60, .030), (.50, .004)], 54, P("4f9440", vary=.30), frill)
    for k in range(11):
        a = TAU * k / 11
        p.tube([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((.49, .012), (.56, .026), (.63, .052))], [.012, .009, .004], 5, P("a9d07a"))
    p.lathe([(.505, .0), (.49, .018), (.475, .010)], 54, GOLD)
    p.lathe([(.48, .006), (.30, .010), (0, .012)], 54, P("fbf4da", .05))


def step(p):
    p.lathe([(.60, -1.5), (.80, -.35), (.93, -.10), (.95, -.02), (.90, .0), (0, .0)], 22, ROCK, lambda a, z, r: r * (1 + .05 * math.sin(a * 3 + 1) + .03 * math.sin(a * 7)))
    p.lathe([(.66, -.005), (.66, .012), (0, .012)], 26, MARBLE)
    p.lathe([(.66, .0), (.70, .016), (.74, .0)], 26, GOLD)


def lotus_stage(p):
    p.lathe([(1.9, -1.6), (2.2, -.4), (2.45, -.1), (2.45, .0), (2.3, .06), (0, .06)], 48, MARBLE, lambda a, z, r: r * (1 + .03 * abs(math.cos(a * 8))) if z > -.5 else r)
    p.lathe([(2.0, .055), (2.0, .075), (1.8, .075), (1.8, .055)], 48, GOLD)
    for k in range(16):
        a = TAU * k / 16
        c, s = math.cos(a), math.sin(a)
        rows = [[(c * (2.3 + .62 * t) - s * w * u, s * (2.3 + .62 * t) + c * w * u, -.12 + .34 * t * t + .05 * (u * u)) for u in (-1, -.5, 0, .5, 1)] for t, w in ((0, .30), (.4, .40), (.75, .28), (1, .02))]
        p.grid(rows, P("e79ab4", .06, mat="shell"), fix=False)
        p.grid([r[::-1] for r in rows], P("f0b9c9", .04, mat="shell"), fix=False)


def petal(p):
    # One petal standing on its foot; the game leans six or twelve of them open.
    rows = []
    for i in range(9):
        t = i / 8
        w = .34 * math.sin(PI * min(1, .10 + t * .90)) ** .8
        rows.append([(u * w, -.10 * math.sin(PI * t) + .16 * u * u * (1 - t * .4), t * 1.05) for u in (-1, -.6, -.2, .2, .6, 1)])
    tip = P("f6a8c4", .16, top="fff0f4", span=(0, 1))
    p.grid(rows, tip, fix=False)
    p.grid([r[::-1] for r in rows], tip, fix=False)


# ---------------------------------------------------------------- fire, sea, finery
def brazier(p):
    for k in range(3):
        a = TAU * k / 3 + PI / 6
        c, s = math.cos(a), math.sin(a)
        p.tube([(c * .34, s * .34, 0), (c * .24, s * .24, .35), (c * .16, s * .16, .62), (c * .30, s * .30, .95)], [.05, .032, .03, .035], 8, BRONZE)
        p.ball((c * .35, s * .35, .05), .075, BRONZE, 2, (1.2, 1.2, .8))
    p.lathe([(.0, .78), (.12, .80), (.30, .90), (.46, 1.06), (.50, 1.12), (.50, 1.16), (.44, 1.14), (.30, 1.02), (0, .98)], 30, BRONZE)
    p.lathe([(.155, .60), (.175, .62), (.155, .64)], 20, GOLD)
    p.ball((0, 0, 1.02), .34, P("3a2f2a"), 3, (1, 1, .28), rough=.5, freq=3)


def seaweed(p):
    for k in range(6):
        a = TAU * k / 6
        x, y = math.cos(a) * .10, math.sin(a) * .10
        rows = [[(x * (1 + t * 1.6) + (u * .075 * math.sin(PI * min(1, .15 + t * .85))) * -math.sin(a), y * (1 + t * 1.6) + (u * .075 * math.sin(PI * min(1, .15 + t * .85))) * math.cos(a) + .05 * math.sin(t * 7 + k), t * (.62 + .08 * (k % 3))) for u in (-1, 0, 1)] for t in (0, .2, .4, .6, .8, 1)]
        for r in (rows, [q[::-1] for q in rows]):
            p.grid(r, P("2f8f5a", .05, top="a8d060", span=(0, .7)))


def shrimp(p):
    pts = [(math.cos(a) * .22, 0, .30 + math.sin(a) * .20) for a in [2.9 - i * .42 for i in range(8)]]
    p.tube(pts, [.05, .085, .10, .10, .09, .075, .06, .035], 12, P("f08a62", .05))
    for s in (-1, 1):
        p.tube([(pts[0][0], s * .03, pts[0][2]), (-.42, s * .10, .56), (-.30, s * .16, .74)], [.012, .008, .004], 5, P("c9523a"))
        p.ball((pts[0][0] - .02, s * .05, pts[0][2] + .05), .022, INK, 1)
        for k in range(4):
            q = pts[2 + k]
            p.tube([(q[0] * .7, s * .05, q[2] - .06), (q[0] * .5, s * .10, q[2] - .17)], [.012, .006], 5, P("c9523a"))
    p.grid([[(pts[-1][0] - .02, -.09, pts[-1][2] - .02), (pts[-1][0] - .02, .09, pts[-1][2] - .02)], [(pts[-1][0] - .14, -.13, pts[-1][2] - .06), (pts[-1][0] - .14, .13, pts[-1][2] - .06)]], P("e06a48"), fix=True)


def finned(name, long_, deep, wide, back, belly, stripes=None, fins="", dorsal=.5, snout=0.0):
    """A fish about its own middle, nose to -y: a deep body, rayed fins, gills, a mouth and eyes that look somewhere."""
    p = Part()
    p.m = Matrix.Translation((0, 0, deep + .10))
    skin, fin, dark = P("f6f3ea", mat="fish"), P(fins or back, .04, mat="fish"), P("22303a", mat="fish")
    prof = lambda t: (math.sin(PI * min(1, .05 + t * .93)) ** (.62 if not snout else .70)) * (1 - (.62 if not snout else .74) * t ** 1.25)
    mid = lambda t: deep * (.10 * math.sin(t * 3) - (.10 * t if snout else 0))
    n = 26
    p.grid([[(math.cos(TAU * k / 24) * max(.008, wide * prof(i / n)), -long_ + 2 * long_ * i / n, mid(i / n) + math.sin(TAU * k / 24) * max(.010, deep * prof(i / n)) * (1.0 if math.sin(TAU * k / 24) > 0 else .92)) for k in range(24)] for i in range(n + 1)], skin, True, wrap=True, fix=True)

    def sheet(edge, root, lift=0.0, rays=7):
        """A fin between its root and its edge, both given as points from front to back, with a little thickness of line."""
        rows = [[tuple(root[j][c] + (edge[j][c] - root[j][c]) * t + (lift * math.sin(PI * t) if c == 0 else 0) for c in range(3)) for j in range(len(root))] for t in (0, .35, .7, 1)]
        p.grid(rows, fin, fix=False)
        p.grid([r[::-1] for r in rows], fin, fix=False)
        for j in range(0, len(root), 2):
            p.tube([root[j], edge[j]], [.010 * (1 + long_), .003], 4, dark if stripes is None else fin, flat=.6)

    L, D = long_, deep
    # Tail: two lobes on the end of the body.
    sheet([(0, L * 1.46, D * 1.05), (0, L * 1.30, D * .62), (0, L * 1.18, D * .10), (0, L * 1.16, -D * .05), (0, L * 1.22, -D * .42), (0, L * 1.34, -D * (.80 if not snout else .55))], [(0, L * .90, D * .10), (0, L * .91, D * .06), (0, L * .92, D * .03), (0, L * .92, -D * .03), (0, L * .91, -D * .06), (0, L * .90, -D * .10)])
    if snout:
        sheet([(0, L * .02, D * 1.02), (0, L * .08, D * 1.62), (0, L * .14, D * 1.72), (0, L * .20, D * 1.15)], [(0, -L * .16, D * .78), (0, -L * .02, D * .80), (0, L * .10, D * .72), (0, L * .20, D * .62)])
        sheet([(0, L * .66, D * .52), (0, L * .70, D * .58), (0, L * .74, D * .36)], [(0, L * .56, D * .28), (0, L * .62, D * .24), (0, L * .68, D * .20)])
    else:
        sheet([(0, -L * .26, D * 1.00), (0, -L * .06, D * (1.10 + dorsal * .5)), (0, L * .16, D * (1.05 + dorsal * .4)), (0, L * .36, D * .92), (0, L * .54, D * .62)], [(0, -L * .30, D * .86), (0, -L * .08, D * .92), (0, L * .14, D * .78), (0, L * .34, D * .56), (0, L * .52, D * .34)])
        sheet([(0, L * .16, -D * 1.18), (0, L * .34, -D * 1.02), (0, L * .52, -D * .60)], [(0, L * .06, -D * .78), (0, L * .26, -D * .58), (0, L * .46, -D * .34)])
    reach = .62 if snout else .40
    for s in (-1, 1):
        w = wide
        sheet([(s * (w * .8 + L * reach * .7), -L * .10, -D * .62), (s * (w * .8 + L * reach), L * .10, -D * .78), (s * (w * .8 + L * reach * .5), L * .14, -D * .62)], [(s * w * .84, -L * .34, -D * .22), (s * w * .86, -L * .20, -D * .30), (s * w * .80, -L * .08, -D * .32)])
        # The eye: white, iris, pupil, and a lid that keeps it from staring.
        ey, ez, r = -L * (.70 if not snout else .66), D * .22, (.115 * D + .016) * (1.25 if not snout else .80)
        t = (ey + L) / (2 * L)
        ex = s * wide * prof(t) * .90
        out = Vector((s, -.28, .10)).normalized()
        p.ball((ex, ey, ez + mid(t)), r, P("fbf8ee", .10, mat="fish"), 3, (.62, 1, 1))
        for size, push, col in ((.68, .42, P("e0a22c" if not snout else "7d94a0", .12, mat="fish")), (.40, .60, P("10161b", mat="fish"))):
            p.ball((ex + out.x * r * push, ey + out.y * r * push, ez + mid(t) + out.z * r * push), r * size, col, 2, (.45, 1, 1))
        p.ball((ex + out.x * r * .80, ey + out.y * r * .8 - r * .16, ez + mid(t) + r * .26), r * .15, P("ffffff", .9, mat="fish"), 1)
        # Gills, and the line of the mouth.
        for g in range(5 if snout else 1):
            gy = -L * (.40 if snout else .44) + g * L * .055
            gt = (gy + L) / (2 * L)
            gw, gd = wide * prof(gt) * 1.005, D * prof(gt)
            bow = (.0, .05, .06, .05, .0)
            p.tube([(s * gw * math.cos(q) * 1.0, gy + L * (bow[j] if not snout else .02), mid(gt) + gd * math.sin(q) * .96) for j, q in enumerate((.55, .25, -.05, -.35, -.62))], (.006 + .006 * L) * (1.0 if snout else 1.3), 5, dark, flat=.7)
        mouth = []
        for j in range(5):
            my = -L * (.985 - j * (.065 if not snout else .085))
            mt = (my + L) / (2 * L)
            drop = -.30 - .10 * j * (1 if snout else .55)
            mouth.append((s * wide * prof(mt) * math.cos(math.asin(max(-.95, drop))) * 1.01, my, mid(mt) + D * prof(mt) * drop))
        p.tube(mouth, .007 + .007 * L, 5, dark)
    z0 = D + .10

    def tone(q, nn, c, m):
        if m != skin:
            return c
        z = (q.z - z0) / D
        out = mix(lin(belly), lin(back), smooth(-.30 if not snout else -.12, .16 if not snout else .04, z + .10 * fbm(q.y * 6 / L, q.z * 6, q.x * 6, 3)))
        out = mix(out, lin("ffffff"), .10 * smooth(.2, .6, fbm(q.y * 22 / L, q.z * 26, 2.0, 2)))
        if stripes:
            y = q.y / L
            for at_, w in ((-.42, .085), (.10, .10), (.62, .07)):
                out = mix(out, lin(stripes), (1 - smooth(w * .72, w, abs(y - at_ + .05 * math.sin(z * 4)))))
        elif snout:
            out = mix(out, lin("3c4d5a"), .45 * smooth(.25, .5, fbm(q.y * 5, q.z * 9, 7.0, 3)) * smooth(0, .3, z))
        return out
    W.add(name, p, (0, 0, 0), solid=False, angle=70, colour=tone, ao=0)


def crab(p):
    p.ball((0, 0, .24), .26, P("d8553a"), 3, (1.25, .9, .62))
    for s in (-1, 1):
        p.tube([(s * .10, -.20, .34), (s * .11, -.24, .47)], .016, 6, P("d8553a"))
        p.ball((s * .11, -.24, .49), .035, INK, 2)
        p.tube([(s * .26, -.12, .24), (s * .42, -.26, .30), (s * .36, -.40, .34)], [.05, .05, .06], 8, P("d8553a"))
        p.ball((s * .33, -.46, .35), .10, P("e87a52"), 2, (.7, 1.1, .7))
        for k in range(3):
            p.tube([(s * .24, -.02 + k * .10, .20), (s * .46, .0 + k * .14, .26), (s * .54, .02 + k * .16, .0)], [.03, .025, .008], 6, P("c24a32"))


def pennant_pole(p):
    p.lathe([(.16, 0), (.15, .10), (.07, .16)], 12, ROCK)
    p.cyl((0, 0, 0), (0, 0, 4.6), .06, .045, 12, P("7d5a40"))
    p.ball((0, 0, 4.66), .10, GOLD, 2)


def lamp_bead(p):
    p.lathe([(.045, 0), (.05, -.04), (.04, -.07)], 10, BRONZE)
    p.ball((0, 0, -.16), .10, P("ffffff", 1.0), 2)


def pinwheel(p):
    p.lathe([(.20, 0), (.19, .06), (.10, .10)], 16, ROCK)
    p.cyl((0, 0, 0), (0, 0, 1.9), .032, .026, 10, BRIGHT)
    p.cyl((0, .02, 1.9), (0, -.12, 1.9), .030, .030, 12, BRIGHT)
    for z, s in ((.55, 1), (.85, -1)):
        keep = p.m
        p.m = p.m @ Matrix.Translation((s * .02, 0, z)) @ Matrix.Rotation(s * .9, 4, "Y")
        p.lathe([(0, 0), (.02, .02), (.075, .16), (.05, .30), (0, .34)], 10, P("6fb84e"))
        p.m = keep


def pinwheel_sails(p):
    # Eight petals cut from bottles and cans, cupped to catch the wind, round a bottle top.
    cols = [P(c, .05) for c in ("e8503e", "ffc233", "3f9fe0", "5cc46a")]
    for k in range(8):
        a = TAU * k / 8
        ca, sa = math.cos(a), math.sin(a)
        rows = []
        for i in range(6):
            t = i / 5
            r = .06 + .50 * t
            w = .15 * math.sin(PI * min(1, .18 + t * .78)) ** .7
            rows.append([(ca * r - sa * w * u, -.10 - .10 * (u + 1) / 2 * math.sin(PI * min(1, t + .1)), sa * r + ca * w * u) for u in (-1, -.3, .4, 1)])
        p.grid(rows, cols[k % 4], fix=False)
        p.grid([r[::-1] for r in rows], cols[k % 4], fix=False)
    p.cyl((0, -.06, 0), (0, -.19, 0), .075, .060, 16, P("f6f3ea"))


def wing(p):
    # One butterfly wing lying flat, hinged at x = 0.
    out = [(0, -.02), (.07, -.16), (.19, -.22), (.27, -.16), (.25, -.04), (.17, .02), (.22, .10), (.19, .19), (.10, .20), (.02, .10)]
    c = [p.v(x, y, 0) for x, y in out]
    d = [p.v(x, y, 0) for x, y in out[::-1]]
    p.faces([tuple(c)], WHITE, False, fix=False)
    p.faces([tuple(d)], WHITE, False, fix=False)


thing("crate", crate)
for n, c in (("red", "d8342c"), ("yellow", "f6c21f"), ("blue", "2458c8"), ("white", "fbfaf5"), ("black", "26262b")):
    thing("bucket-" + n, bucket(c), 50)
thing("hole", hole, 60)
thing("pinwheel", pinwheel, 50)
thing("pinwheel-sails", pinwheel_sails, 70, ao=0)
thing("sprout", sprout, 60, ao=0)
thing("leaf-stand", leaf_stand, 60)
thing("leaf-face", leaf_face, 60, ao=0)
thing("bucket-handle", bucket_handle, 60)
thing("bucket-paint", bucket_paint, 80, ao=0)
def soil_tone(q, n, c, m):
    if q.z > .19 or abs(q.x) > .495 or abs(q.y) > .495 or m == WOOD2:
        return c
    k = smooth(.055, .145, q.z)
    return mix(mix(lin("6a4830"), lin("b08158"), k), lin("cda27a"), smooth(.35, .7, fbm(q.x * 11, q.y * 11, 4.2, 3)) * k * .7)


thing("plot", plot, 70, colour=soil_tone, ao=.12)
thing("bell", bell, 50)
thing("bell-cup", bell_cup, 60)
for n, f in dict(battery=battery, clip=clip, bulb=bulb, key=key, coin=coin, spoon=spoon, nail=nail, stick=stick, eraser=eraser, ruler=ruler, newspaper=newspaper, carton=carton, can=can, tin=tin, bottle=bottle, shampoo=shampoo, jar=jar, tissue=tissue, chest=chest, flag=flag, mound=mound, slab=slab, step=step, seaweed=seaweed, shrimp=shrimp, crab=crab, stand=stand, brazier=brazier, pole=pennant_pole, bead=lamp_bead, wing=wing).items():
    thing(n, f, 45)
thing("bulb-glass", bulb_glass, 80, ao=0)
thing("glass-marble", marble_ball, 80, ao=0)
thing("pizza-box", pizza_box)
thing("chest-lid", chest_lid, 40)
thing("lotus-stage", lotus_stage, 45)
thing("petal", petal, 80, ao=0)
for n, c in (("blue", "2f6fc4"), ("yellow", "f0b92f"), ("brown", "9a5b34"), ("green", "3f9a58"), ("grey", "6d757c")):
    thing("bin-" + n, recycling_bin(c, n == "grey"))
globe("sun", .62, lambda d: mix(lin("ffb52e"), lin("fff0a0"), smooth(-.2, .4, fbm(d.x * 2.4, d.y * 2.4, d.z * 2.4, 4))))
globe("mercury", .24, blotch("8d8580", "b9afa6", "6b6460", 3.2))
globe("venus", .33, bands(["d9a85c", "f3d596", "e8bd74", "f7e2b0", "dba860"], .16, 2.2))
globe("earth", .35, earth)
globe("mars", .29, blotch("b5502e", "d9784a", "7d3622", 2.4))
globe("jupiter", .62, jupiter)
globe("saturn", .50, bands(["c9a868", "ead29a", "f5e6bd", "dcbb7c", "f0dcae", "c7a566"], .03, 2), [(.66, .82, "b79a68"), (.84, 1.02, "e8d3a0"), (1.05, 1.14, "a98d60")], .42)
globe("uranus", .42, bands(["7fc8d0", "a9e2e6", "8fd4da"], .03), None, 1.4)
globe("neptune", .41, blotch("2a55c8", "4a7fe8", "a9c8ff", 1.8, .1, .5))
finned("small-fish", .34, .19, .095, "f58a1f", "ffc060", "fffaf0", "e0701a")
finned("big-fish", .62, .31, .165, "2f7fc0", "e8f2ee", "f2c94c", "235f94")
finned("shark", 1.05, .34, .27, "5d7383", "eef2f2", None, "4c6170", 1.0, 1.0)
W.export(out_dir())
