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
        p.lathe([(0, .475), (.16, .47), (.278, .478)], 28, paint)
        for a, l in ((.4, .20), (1.3, .33), (2.1, .14), (4.0, .26), (5.2, .17)):
            p.tube([(math.cos(a) * .318, math.sin(a) * .318, .555), (math.cos(a) * .312, math.sin(a) * .312, .5), (math.cos(a) * (.312 - l * .14), math.sin(a) * (.312 - l * .14), .53 - l)], [.045, .036, .026], 7, paint)
        p.tube([(math.cos(t) * .30, .02, .53 + math.sin(t) * .28) for t in [PI * i / 10 for i in range(11)]], .013, 6, IRON)
        p.tube([(-.07, .02, .81), (.07, .02, .81)], .028, 8, WOOD2)
    return build


def plot(p):
    p.box((0, 0, .03), (1.0, 1.0, .06), P("6b4a33", vary=.3), .02)
    for k in range(4):
        pts = [(-.44 + i * .11, -.33 + k * .22, .07 + .012 * math.sin(i * 2.1 + k)) for i in range(9)]
        p.tube(pts, .06, 6, P("7d5a3f", vary=.35), flat=.7)
    for a in range(4):
        keep = rot(p, (a * PI / 2, "Z"))
        p.tube([(-.53, -.53, .07), (.53, -.53, .07)], .042, 7, WOOD2)
        p.cyl((-.53, -.53, -.1), (-.53, -.53, .17), .05, .045, 8, WOOD2)
        p.m = keep


def bell(p):
    for s in (-1, 1):
        p.cyl((s * .75, 0, -.2), (s * .72, 0, 2.1), .10, .085, 10, WOOD2)
        p.tube([(s * .72, 0, 1.45), (s * .38, 0, 2.02)], .05, 7, WOOD2)
    p.tube([(-1.0, 0, 2.08), (0, 0, 2.2), (1.0, 0, 2.08)], .09, 10, WOOD3)
    for s in (-1, 1):
        p.ball((s * 1.02, 0, 2.08), .12, GOLD, 2)


def bell_cup(p):
    # Hung from its own crown, so the game can swing it.
    p.lathe([(.04, 0), (.10, -.03), (.16, -.12), (.19, -.36), (.25, -.56), (.33, -.66), (.335, -.70), (.29, -.70), (.22, -.56), (.15, -.34), (.11, -.14), (0, -.10)], 28, GOLD)
    p.lathe([(.205, -.40), (.215, -.42), (.205, -.44)], 28, BRONZE)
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
    p.tube([(math.cos(a) * .15, 0, .55 + math.sin(a) * .15) for a in [TAU * i / 18 for i in range(19)]], .035, 8, GOLD, caps=False)
    p.cyl((0, 0, .40), (0, 0, 0), .032, .032, 10, GOLD)
    p.box((.07, 0, .05), (.13, .035, .06), GOLD, .008)
    p.box((.055, 0, .15), (.10, .035, .05), GOLD, .008)


def coin(p):
    keep = rot(p, (PI / 2, "X"))
    p.m = Matrix.Translation((0, 0, .30)) @ p.m
    p.lathe([(0, -.03), (.28, -.03), (.30, -.018), (.30, .018), (.28, .03), (0, .03)], 36, COPPER)
    p.lathe([(.23, .03), (.235, .04), (.25, .04), (.255, .03)], 36, COPPER)
    p.m = keep


def spoon(p):
    p.tube([(0, 0, 0), (0, .01, .25), (0, .0, .46)], [.03, .02, .022], 8, STEEL, flat=.5)
    p.ball((0, 0, .60), .16, STEEL, 3, (.78, .26, 1.1))


def nail(p):
    p.lathe([(0, 0), (.035, .10), (.035, .62), (.12, .63), (.12, .67), (0, .68)], 16, STEEL)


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
def recycling_bin(colour):
    def build(p):
        c = P(colour)
        p.box((0, 0, .56), (.86, .74, 1.0), c, .06)
        p.box((0, 0, 1.12), (.94, .82, .14), c, .05)
        p.box((0, -.40, .98), (.52, .06, .16), BLK, .03)
        p.box((0, -.385, .52), (.60, .02, .52), WHITE, .02)
        # Three arrows chasing one another.
        for k in range(3):
            a0 = TAU * k / 3 + .25
            pts = [(math.cos(a0 + t) * .15, -.402, .52 + math.sin(a0 + t) * .15) for t in (0, .4, .8, 1.2)]
            p.tube(pts, [.028, .028, .05, .004], 6, c, flat=.5)
        for x in (-.30, .30):
            p.cyl((x - .04, .30, .07), (x + .04, .30, .07), .09, .09, 14, BLK)
    return build


def newspaper(p):
    for k in range(4):
        p.box((.01 * k, .008 * k, .03 + k * .045), (.56, .42, .04), WHITE if k % 2 else CREAM, .008)
    for k in range(5):
        p.box((-.10, -.14 + k * .06, .193), (.24, .018, .004), INK)
    p.box((.15, -.02, .193), (.16, .22, .004), P("8a8f96"))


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
    p.box((0, 0, .30), (1.15, .72, .56), WOOD, .03)
    for x in (-.46, 0, .46):
        p.box((x, 0, .30), (.11, .76, .60), GOLD, .015)
    p.box((0, 0, .57), (1.2, .77, .06), GOLD, .015)
    p.ball((0, 0, .50), .50, P("ffe9b0", .18, mat="gold"), 3, (1.0, .62, .34), rough=.14, freq=4)
    for i in range(34):
        a, d = rnd.random() * TAU, rnd.uniform(0, .42)
        keep = p.m
        p.m = Matrix.Translation((math.cos(a) * d * 1.1, math.sin(a) * d * .65, .66 - d * .18)) @ Euler((rnd.uniform(-.7, .7), rnd.uniform(-.7, .7), 0)).to_matrix().to_4x4()
        p.lathe([(0, -.012), (.075, -.012), (.075, .012), (0, .012)], 12, P("ffe9b0", .18, mat="gold"), smooth_=False)
        p.m = keep
    for x, y, c in ((-.25, -.05, "e0405a"), (.22, .06, "3f8fe0"), (.05, -.12, "4fc08a")):
        p.ball((x, y, .70), .075, P(c, .25), 1)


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
    for flip in (0, 1):
        rows = [[(.03 + u * .85, .06 * math.sin(u * 6), 2.02 - v * .52 + (.10 * u)) for u in [i / 8 for i in range(9)]] for v in (0, .5, 1)]
        p.grid([r[::-1] for r in rows] if flip else rows, RED)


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


def finned(name, long_, deep, wide, back, belly, spots=None, fins="", dorsal=.5, snout=0.0):
    p = Part()
    p.m = Matrix.Translation((0, 0, deep + .10))
    rings = []
    for i in range(15):
        t = i / 14
        prof = math.sin(PI * min(1, .06 + t * .92)) ** (.75 if not snout else .62) * (1 - .55 * t)
        rings.append((-long_ + 2 * long_ * t, max(.01, wide * prof), max(.012, deep * prof), deep * .10 * math.sin(t * 3)))
    p.grid([[(math.cos(TAU * k / 18) * w, y, c + math.sin(TAU * k / 18) * h) for k in range(18)] for y, w, h, c in rings], WHITE, True, wrap=True, fix=True)
    f = P(fins or back)
    for flip in (0, 1):
        for g in ([(0, long_ * .88, .04), (0, long_ * 1.42, deep * .95), (0, long_ * 1.18, 0), (0, long_ * 1.36, -deep * .75), (0, long_ * .88, -.04)],
                  [(0, -long_ * .18, deep * .72), (0, long_ * .12, deep * (.75 + dorsal)), (0, long_ * .42, deep * .45)]):
            p.faces([tuple(p.v(*q) for q in (g[::-1] if flip else g))], f, False, fix=False)
        for s in (-1, 1):
            g = [(s * wide * .7, -long_ * .30, -deep * .15), (s * (wide + long_ * .42), long_ * .12, -deep * .55), (s * wide * .65, long_ * .05, -deep * .25)]
            p.faces([tuple(p.v(*q) for q in (g[::-1] if flip else g))], f, False, fix=False)
    for s in (-1, 1):
        p.ball((s * wide * .62, -long_ * .66, deep * .22), .045 * (1 + long_), INK, 2)
        p.ball((s * wide * .66, -long_ * .68, deep * .26), .016 * (1 + long_), P("ffffff", .6), 1)
    z0 = deep + .10

    def tone(q, n, c, m):
        if m != WHITE:
            return c
        z = (q.z - z0) / deep
        out = mix(lin(belly), lin(back), smooth(-.35, .10, z))
        if spots:
            out = mix(out, lin(spots), smooth(.55, .75, math.sin(q.y * 11 / long_ * .5 + 1)) * smooth(-.5, 0, z))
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
thing("plot", plot, 50)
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
    thing("bin-" + n, recycling_bin(c))
globe("sun", .62, lambda d: mix(lin("ffb52e"), lin("fff0a0"), smooth(-.2, .4, fbm(d.x * 2.4, d.y * 2.4, d.z * 2.4, 4))))
globe("mercury", .24, blotch("8d8580", "b9afa6", "6b6460", 3.2))
globe("venus", .33, bands(["d9a85c", "f3d596", "e8bd74", "f7e2b0", "dba860"], .16, 2.2))
globe("earth", .35, earth)
globe("mars", .29, blotch("b5502e", "d9784a", "7d3622", 2.4))
globe("jupiter", .62, jupiter)
globe("saturn", .50, bands(["c9a868", "ead29a", "f5e6bd", "dcbb7c", "f0dcae", "c7a566"], .03, 2), [(.66, .82, "b79a68"), (.84, 1.02, "e8d3a0"), (1.05, 1.14, "a98d60")], .42)
globe("uranus", .42, bands(["7fc8d0", "a9e2e6", "8fd4da"], .03), None, 1.4)
globe("neptune", .41, blotch("2a55c8", "4a7fe8", "a9c8ff", 1.8, .1, .5))
finned("small-fish", .34, .17, .09, "f0932f", "ffe2a8", "ffffff", "d8701c")
finned("big-fish", .62, .30, .17, "3f7fb0", "e6eef0", "2c5f8c", "2f6690")
finned("shark", 1.05, .34, .27, "5d7383", "eef2f2", None, "4c6170", 1.0, 1.0)
W.export(out_dir())
