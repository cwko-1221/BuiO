"""blender -b --factory-startup -P rides.py -- <out dir>: what is ridden and raced in the Snow Kingdom: the electric
snowmobile, a pair of skis, the lift's chair, and the race's starting seats, lamps, checkpoints and stars. Each part
stands about its own origin, front towards the game's +z; what is white in PAINT or GLOWTINT takes its user's colour.

Surfaces by name: gloss (lacquer), chrome (bare metal), glass (smoked screen), snow; without one, plain satin.
"""
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent), str(Path(__file__).resolve().parent.parent / "realms")]
from realm_kit import *  # noqa: E402,F403
from realm_kit import PI, TAU, Matrix, Palette, Part, World, far_copy, math, out_dir, reset  # noqa: E402
from bodywork import BOX, between, block, curve, rod, skin, solid, spring, wheel  # noqa: E402

reset()
P = Palette()
PAINT, WHITE_G, BLACK_G = P("ffffff", mat="gloss"), P("f4f7fb", mat="gloss"), P("12161d", mat="gloss")
METAL, STEEL_D = P("c9d2dd", mat="chrome"), P("6f7a88", mat="chrome")
SMOKE = P("8fc4dd", mat="glass")
CARBON, RUBBER, SEAT, STITCH = P("242b36"), P("15181e"), P("2b2a2e"), P("c9ced8")
LAMP, TAIL, CELL, AMBER = P("fff6d8", .95), P("ff3a2c", .95), P("49e0ff", .95), P("ffb02e", .95)
GLOWTINT = P("ffffff", .8)
RED, LEATHER, OAK = P("d03030"), P("a8342f"), P("a9713f")
SNOW = P("f8fbff", mat="snow")
W = World("snow-rides", P, "55698f", ao=.55, reach=.9)


def add(name, p, angle=40, pivot=(0, 0, 0), ao=None):
    W.add(name, p, pivot=pivot, angle=angle, solid=False, ao=ao)


# ---------------------------------------------------------------- the snowmobile, 3 m long; -y is its front
paint, body = Part(), Part()
HOOD = [(-1.46, [(0, .425), (.085, .425), (.13, .455), (.145, .50), (.12, .545), (.07, .575), (0, .58)]),
        (-1.30, [(0, .345), (.17, .345), (.275, .41), (.30, .50), (.245, .585), (.13, .645), (0, .655)]),
        (-1.00, [(0, .30), (.23, .30), (.385, .405), (.415, .525), (.335, .67), (.17, .765), (0, .775)]),
        (-.64, [(0, .30), (.25, .30), (.425, .42), (.455, .565), (.365, .765), (.20, .885), (0, .895)]),
        (-.30, [(0, .32), (.24, .32), (.405, .44), (.43, .605), (.335, .855), (.205, .985), (0, .985)]),
        (.00, [(0, .37), (.20, .37), (.33, .46), (.35, .60), (.275, .82), (.175, .94), (0, .925)])]
skin(paint, HOOD, PAINT, 2, crease_rows=(3, 4), pick=lambda j, i: CARBON if i < 2 else BLACK_G if i == 2 else PAINT, tail=CARBON)
# A raised spine down the hood.
solid(paint, [(-.055, -1.22, .655), (.055, -1.22, .655), (.10, -.62, .885), (-.10, -.62, .885), (-.035, -1.18, .698), (.035, -1.18, .698), (.07, -.60, .930), (-.07, -.60, .930)], BOX, BLACK_G, bevel=.012)
for s in (-1, 1):
    for k in range(4):
        block(body, (s * (.398 - .004 * k), -.86 + .115 * k, .50 + .014 * k), (.03, .075, .085), CARBON, .006, (.5, 0, s * .06))
        block(body, (s * (.410 - .004 * k), -.845 + .115 * k, .515 + .014 * k), (.02, .018, .085), METAL, .003, (.5, 0, s * .06))
    # Lamps: a blade of light over a deep housing.
    block(body, (s * .135, -1.318, .548), (.19, .10, .078), BLACK_G, .02, (.12, 0, s * -.62))
    block(body, (s * .170, -1.378, .562), (.165, .034, .022), LAMP, .006, (.12, 0, s * -.62))
    for q in (-.038, .038):
        block(body, (s * .168 + q * .81, -1.374 + s * q * .58, .532), (.044, .030, .024), LAMP, .008, (.12, 0, s * -.62))
    # Skirts along the battery, with a line of light that tells the charge.
    solid(paint, [(s * .30, -.18, .34), (s * .335, .10, .33), (s * .335, 1.16, .35), (s * .29, 1.32, .45), (s * .27, 1.30, .60), (s * .29, .30, .615), (s * .30, -.12, .60)], [(0, 1, 2, 3, 4, 5, 6)], PAINT, bevel=.02, segments=3, thick=.055)
    block(body, (s * .362, .50, .435), (.018, 1.06, .052), BLACK_G, .008)
    block(body, (s * .372, .50, .435), (.012, .98, .020), CELL, .004)
    # Running boards: a tread with holes and a raised edge.
    block(body, (s * .425, .40, .245), (.21, 1.26, .032), STEEL_D, .008)
    for k in range(9):
        block(body, (s * .425, -.12 + k * .13, .264), (.135, .060, .012), RUBBER, .004, segments=1)
    rod(body, curve([(s * .53, -.26, .30), (s * .535, -.10, .262), (s * .535, .90, .262), (s * .50, 1.06, .31)], 3), .016, METAL, 7)
    # Two arms, an upright and a coil-over for each ski.
    for z0, z1, r in ((.375, .235, .019), (.515, .355, .017)):
        for y0 in (-1.02, -.66):
            rod(body, [(s * .22, y0, z0), (s * .505, -.84, z1)], r, METAL, 7)
        body.ball((s * .505, -.84, z1), .032, CARBON, 1)
    rod(body, [(s * .525, -.845, .12), (s * .512, -.84, .25), (s * .498, -.835, .40)], [.034, .030, .022], STEEL_D, 8)
    top, foot = (s * .285, -.80, .735), (s * .468, -.835, .300)
    rod(body, [top, between(top, foot, .55)], .026, METAL, 8)
    rod(body, [between(top, foot, .45), foot], .015, STEEL_D, 7)
    spring(paint, between(top, foot, .12), between(top, foot, .86), .043, 6, .0085, PAINT)
    block(body, (s * .275, -.795, .750), (.07, .07, .05), CARBON, .012)
    # Mirrors on thin stalks.
    rod(body, curve([(s * .30, -.40, .90), (s * .40, -.38, 1.02), (s * .43, -.36, 1.10)], 3), .010, CARBON, 6)
    block(body, (s * .455, -.35, 1.125), (.135, .035, .075), BLACK_G, .016, (0, 0, s * .25))
    block(body, (s * .453, -.330, 1.125), (.112, .010, .056), METAL, .004, (0, 0, s * .25))
    for k in range(3):
        body.ball((s * .364, -.02 + .60 * k, .565), .011, METAL, 1)
# Nose loop, belly pan, snowflake badge.
rod(body, curve([(-.235, -1.14, .345), (-.19, -1.42, .40), (-.09, -1.545, .435), (.09, -1.545, .435), (.19, -1.42, .40), (.235, -1.14, .345)], 4), .021, METAL, 8)
block(body, (0, -.80, .285), (.46, .95, .06), CARBON, .02)
for k in range(3):
    block(body, (0, -1.452, .505), (.074, .012, .010), CELL, .002, (0, k * PI / 3, 0), 1)
# The screen: smoked, curved, on a dark rim.
rows = []
for k in range(5):
    t = k / 4
    rows.append([(math.sin(a) * (.375 - .085 * t * t), -.66 + .30 * t - math.cos(a) * (.15 - .05 * t), .865 + .345 * t) for a in (-1.25, -.84, -.42, 0, .42, .84, 1.25)])
screen = Part()
solid(screen, [q for r in rows for q in r], [(j * 7 + i, j * 7 + i + 1, j * 7 + i + 8, j * 7 + i + 7) for j in range(4) for i in range(6)], SMOKE, subsurf=1, thick=.010)
add("sled-glass", screen, 60, ao=0)
rim = curve([rows[0][0], rows[2][0], rows[4][0]], 3) + curve([rows[4][0], rows[4][2], rows[4][4], rows[4][6]], 3)[1:] + curve([rows[4][6], rows[2][6], rows[0][6]], 3)[1:]
rod(body, rim, .009, CARBON, 6)
# Tunnel, seat and what is behind it.
solid(body, [(-.225, -.10, .40), (.225, -.10, .40), (.225, 1.40, .42), (-.225, 1.40, .42), (-.205, -.10, .635), (.205, -.10, .635), (.205, 1.42, .650), (-.205, 1.42, .650)], BOX, CARBON, bevel=.03, segments=3)
SEATS = [(-.16, .115, .70, .80), (.02, .155, .62, .845), (.30, .175, .60, .825), (.62, .185, .60, .815), (.90, .180, .62, .86), (1.06, .155, .66, .90), (1.12, .10, .72, .90)]
skin(body, [(y, [(0, z0 - .03), (w * .85, z0 - .03), (w, z0 + (z1 - z0) * .35), (w * .86, z0 + (z1 - z0) * .85), (w * .5, z1), (0, z1 - .006)]) for y, w, z0, z1 in SEATS], SEAT, 2)
for s in (-1, 1):
    rod(body, curve([(s * .105, -.14, .785), (s * .140, .02, .822), (s * .158, .30, .806), (s * .166, .62, .797), (s * .160, .90, .835), (s * .12, 1.06, .885)], 4), .006, STITCH, 5)
for y in (.12, .30, .48, .66):
    rod(body, curve([(-.150, y, .797), (-.08, y, .824), (0, y, .821), (.08, y, .824), (.150, y, .797)], 2), .0045, STITCH, 4)
solid(body, [(-.155, 1.10, .80), (.155, 1.10, .80), (.155, 1.19, .80), (-.155, 1.19, .80), (-.135, 1.19, 1.16), (.135, 1.19, 1.16), (.135, 1.26, 1.15), (-.135, 1.26, 1.15)], BOX, SEAT, bevel=.035, segments=3)
for s in (-1, 1):
    rod(body, curve([(s * .10, 1.22, .70), (s * .12, 1.27, .90), (s * .10, 1.275, 1.10)], 3), .014, METAL, 7)
    rod(body, curve([(s * .17, 1.02, .665), (s * .185, 1.10, .735), (s * .19, 1.46, .745), (s * .12, 1.56, .735), (0, 1.58, .735)], 4), .015, METAL, 7)
    block(body, (s * .115, 1.452, .585), (.15, .032, .042), TAIL, .008)
block(body, (0, 1.442, .585), (.43, .045, .075), BLACK_G, .015)
block(body, (0, 1.460, .585), (.06, .020, .016), AMBER, .004)
solid(body, [(-.20, 1.42, .52), (.20, 1.42, .52), (.22, 1.60, .20), (-.22, 1.60, .20)], [(0, 1, 2, 3)], RUBBER, thick=.022, bevel=.006)
for x in (-.12, 0, .12):
    rod(body, [(x, 1.12, .742), (x, 1.54, .742)], .009, METAL, 6)
# The belt's rails and wheels.
for s in (-1, 1):
    block(body, (s * .105, .42, .125), (.032, 1.30, .062), STEEL_D, .012)
    for y, z, r in ((-.28, .185, .115), (.02, .085, .058), (.34, .085, .058), (.66, .085, .058), (.96, .10, .070), (1.18, .185, .135)):
        wheel(body, s * .165, y, z, r, .05, CARBON, METAL)
    rod(body, [(s * .105, .10, .15), (s * .13, .30, .42)], .018, METAL, 7)
    spring(body, (s * .105, .72, .16), (s * .12, .56, .42), .034, 5, .008, AMBER)
add("sled-paint", paint, 46)
add("sled-body", body, 44)

bars = Part()
bars.m = Matrix.Translation((0, -.40, .93))
rod(bars, [(0, -.03, -.12), (0, .04, .10)], .030, CARBON, 10)
block(bars, (0, .05, .125), (.12, .07, .05), STEEL_D, .014)
rod(bars, curve([(-.43, .205, .105), (-.30, .165, .155), (-.12, .075, .150), (.12, .075, .150), (.30, .165, .155), (.43, .205, .105)], 3), .0155, METAL, 8)
for s in (-1, 1):
    rod(bars, [(s * .290, .163, .154), (s * .325, .176, .142), (s * .435, .209, .102)], [.027, .023, .025], RUBBER, 10)
    rod(bars, curve([(s * .27, .13, .150), (s * .33, .095, .135), (s * .42, .135, .100)], 3), .007, METAL, 6)
    solid(bars, [(s * .245, .075, .195), (s * .37, .060, .165), (s * .485, .130, .105), (s * .475, .150, .030), (s * .36, .085, .065), (s * .26, .095, .095)], [(0, 1, 2, 3, 4, 5)], PAINT, bevel=.008, thick=.014)
solid(bars, [(-.125, -.045, .125), (.125, -.045, .125), (.125, -.005, .155), (-.125, -.005, .155), (-.11, .075, .262), (.11, .075, .262), (.11, .105, .245), (-.11, .105, .245)], BOX, BLACK_G, bevel=.012)
for x, w, h, d, m in ((-.050, .080, .060, 0, CELL), (.052, .060, .016, .022, LAMP), (.052, .060, .016, -.010, AMBER)):
    block(bars, (x, .062 + d * .77, .212 + d * .64), (w, h, .006), m, .001, (.69, 0, 0), 1)
add("sled-bars", bars, 42, (0, .93, .40))
for s, name in ((-1, "l"), (1, "r")):
    ski = Part()
    ski.m = Matrix.Translation((s * .525, -.84, 0))
    rows = [(.56, .058, .050), (.40, .076, .040), (0, .086, .038), (-.42, .086, .040), (-.60, .078, .062), (-.75, .058, .135), (-.84, .030, .225)]
    vs = [(x * w, y, z + (.012 if abs(x) < .5 else 0)) for y, w, z in rows for x in (-1, -.33, .33, 1)]
    solid(ski, vs, [(j * 4 + i, j * 4 + i + 1, j * 4 + i + 5, j * 4 + i + 4) for j in range(6) for i in range(3)], PAINT, subsurf=1, thick=.022)
    rod(ski, curve([(0, .48, .022), (0, 0, .014), (0, -.50, .028)], 3), .011, METAL, 6)
    rod(ski, curve([(0, -.80, .225), (0, -.66, .265), (0, -.46, .205), (0, -.30, .075)], 4), .012, BLACK_G, 7)
    for q in (-1, 1):
        solid(ski, [(q * .032, -.17, .055), (q * .032, .17, .055), (q * .032, .06, .165), (q * .032, -.06, .165)], [(0, 1, 2, 3)], STEEL_D, thick=.014, bevel=.004)
    rod(ski, [(-.052, 0, .130), (.052, 0, .130)], .020, METAL, 9)
    block(ski, (0, 0, .062), (.085, .30, .030), RUBBER, .010)
    add("sled-ski-" + name, ski, 44, (s * .525, 0, .84))
# The belt: a loop, and the lugs that run round it (moved by the game).
belt, HALF, R = Part(), .76, .165
loop = []
for k in range(44):
    q = k / 44 * (HALF * 4 + TAU * R)
    if q < HALF * 2:
        loop.append((-HALF + q, 0))
    elif q < HALF * 2 + PI * R:
        a = (q - HALF * 2) / R
        loop.append((HALF + math.sin(a) * R, R - math.cos(a) * R))
    elif q < HALF * 4 + PI * R:
        loop.append((HALF - (q - HALF * 2 - PI * R), R * 2))
    else:
        a = (q - HALF * 4 - PI * R) / R
        loop.append((-HALF - math.sin(a) * R, R + math.cos(a) * R))
n = len(loop)
solid(belt, [(x, y + .44, z + .022) for y, z in loop for x in (-.205, .205)], [(i * 2, i * 2 + 1, (i + 1) % n * 2 + 1, (i + 1) % n * 2) for i in range(n)], RUBBER, thick=.020)
add("sled-belt", belt, ao=.25)
cleat = Part()
for x, w in ((-.135, .10), (0, .13), (.135, .10)):
    block(cleat, (x, 0, 0), (w, .020, .052), RUBBER, .005, (0, 0, .18 if x else 0), 1, .8)
block(cleat, (0, .022, .012), (.40, .018, .018), CARBON, .004, segments=1)
add("sled-cleat", cleat, ao=0)

# ---------------------------------------------------------------- a ski: 1.5 m, turned up at the tip
ski = Part()
rows = [(.66, .062, .020), (.50, .070, .016), (.05, .062, .018), (-.45, .074, .018), (-.62, .078, .040), (-.74, .062, .098), (-.81, .030, .155)]
solid(ski, [(x * w, y, z) for y, w, z in rows for x in (-1, 0, 1)], [(j * 3 + i, j * 3 + i + 1, j * 3 + i + 4, j * 3 + i + 3) for j in range(6) for i in range(2)], WHITE_G, subsurf=1, thick=.014)
block(ski, (0, .42, .030), (.075, .26, .008), RED, .002, segments=1)
block(ski, (0, -.34, .030), (.075, .16, .008), RED, .002, segments=1)
block(ski, (0, .05, .044), (.098, .30, .030), CARBON, .009)
for y in (-.10, .20):
    block(ski, (0, y, .068), (.082, .07, .034), STEEL_D, .010)
add("ski", ski)

# ---------------------------------------------------------------- the lift's chair, hung from the cable at its origin
chair = Part()
# The clamp on the cable, and an arm that keeps well behind whoever sits there.
block(chair, (0, 0, .02), (.15, .42, .13), STEEL_D, .03)
for y in (-.13, .13):
    wheel(chair, 0, y, .085, .062, .075, CARBON, METAL)
block(chair, (0, 0, -.085), (.085, .20, .10), CARBON, .02)
rod(chair, curve([(0, 0, -.08), (0, .05, -.34), (0, .40, -.74), (0, .80, -1.12), (0, .94, -1.60), (0, .96, -2.46)], 5), .048, METAL, 12)
rod(chair, curve([(-.98, .95, -2.46), (-.55, .97, -2.42), (0, .97, -2.40), (.55, .97, -2.42), (.98, .95, -2.46)], 4), .036, METAL, 10)
block(chair, (0, .96, -2.42), (.16, .13, .16), STEEL_D, .03)
BACK, FRONT, PAN = .74, -.74, -3.20
for s in (-1, 1):
    rod(chair, curve([(s * .98, .95, -2.46), (s * 1.16, .93, -2.55), (s * 1.20, .88, -2.80), (s * 1.20, .80, -3.22), (s * 1.18, .60, -3.31), (s * 1.18, -.60, -3.31), (s * 1.17, -.80, -3.27)], 5), .034, METAL, 10)
    rod(chair, curve([(s * 1.20, .86, -2.83), (s * 1.21, .30, -2.80), (s * 1.21, -.34, -2.82), (s * 1.20, -.50, -2.94), (s * 1.18, -.52, -3.30)], 4), .027, METAL, 9)
    block(chair, (s * 1.21, .02, -2.775), (.10, .78, .06), OAK, .022)
for y in (-.58, .10, .66):
    rod(chair, [(-1.18, y, -3.31), (1.18, y, -3.31)], .026, STEEL_D, 8)
# Deep upholstery in two halves, and a high padded back with air between its rolls.
for s in (-1, 1):
    block(chair, (s * .56, 0, PAN - .035), (1.08, BACK - FRONT, .10), LEATHER, .045, segments=4)
    for y in (-.37, 0, .37):
        rod(chair, [(s * .09, y, PAN + .015), (s * 1.03, y, PAN + .015)], .0055, STITCH, 4)
    for k in range(3):
        z, lean = PAN + .23 + .225 * k, .045 * k
        block(chair, (s * .56, .80 + lean, z), (1.07, .115, .195), LEATHER, .045, (-.16, 0, 0), 4)
        rod(chair, [(s * .09, .741 + lean, z), (s * 1.03, .741 + lean, z)], .0055, STITCH, 4)
    rod(chair, [(s * .56, .88, PAN + .06), (s * .56, .99, PAN + .80)], .022, STEEL_D, 8)
block(chair, (0, 0, PAN - .105), (2.22, 1.46, .035), OAK, .012)
block(chair, (0, FRONT - .012, PAN - .045), (2.10, .016, .018), CELL, .004)
for x, w, h in ((-.62, .42, .05), (.05, .55, .06), (.70, .36, .045)):
    chair.ball((x, 1.0, PAN + .84), 1, SNOW, 2, (w, .10, h), rough=.1, freq=1.6, seed=x)
add("chair", chair, 44)

# ---------------------------------------------------------------- the race: a starting seat, its bar, the lamps, a checkpoint, a star
seat = Part()
PLATE = [(-.95, -1.95), (.95, -1.95), (1.05, -1.55), (1.05, 1.75), (.88, 1.95), (-.88, 1.95), (-1.05, 1.75), (-1.05, -1.55)]
solid(seat, [(x, y, -.05) for x, y in PLATE] + [(x * .955, y * .97, .055) for x, y in PLATE], [tuple(range(8, 16))] + [(i, (i + 1) % 8, (i + 1) % 8 + 8, i + 8) for i in range(8)], CARBON, bevel=.014)
for s in (-1, 1):
    block(seat, (s * .80, .10, .115), (.16, 3.20, .13), WHITE_G, .045, segments=3)
    block(seat, (s * .712, .10, .120), (.016, 3.00, .030), GLOWTINT, .004)
    block(seat, (s * .80, -1.62, .30), (.15, .20, .48), WHITE_G, .04, segments=3)
    block(seat, (s * .80, -1.728, .34), (.085, .016, .24), GLOWTINT, .004)
for k in range(7):
    block(seat, (0, -1.35 + .42 * k, .058), (1.18, .10, .010), STEEL_D, .003, segments=1)
rod(seat, curve([(-1.02, -1.30, 0), (-1.02, -1.30, .80), (-1.04, -1.26, 1.15)], 4), .040, METAL, 10)
block(seat, (-1.04, -1.26, 1.42), (.56, .07, .56), BLACK_G, .03, segments=3)
block(seat, (-1.04, -1.255, 1.42), (.61, .045, .61), GLOWTINT, .02)
for s in (-1, 1):
    block(seat, (s * .14, -1.80, .06), (.34, .05, .012), GLOWTINT, .003, (0, 0, s * -.7), 1)
add("seat", seat, 40)
bar = Part()
rod(bar, [(0, 0, 0), (1.62, 0, 0)], .038, WHITE_G, 10)
for k in range(5):
    rod(bar, [(.16 + .30 * k, 0, 0), (.31 + .30 * k, 0, 0)], .0405, RED, 10)
block(bar, (0, 0, 0), (.16, .13, .16), CARBON, .03)
block(bar, (.82, -.046, 0), (1.30, .012, .022), GLOWTINT, .003)
add("seat-bar", bar, 40)
lamp = Part()
lamp.m = Matrix.Rotation(PI / 2, 4, "X")
lamp.lathe([(0, 0), (.185, 0), (.20, .03), (.17, .07), (0, .10)], 20, GLOWTINT)
add("race-lamp", lamp, 40, ao=0)
ring = Part()
HIGH, HALFW = 3.3, 2.75
way = [(-HALFW, 0, -.1), (-HALFW, 0, HIGH - 1.75)] + [(-math.cos(PI * k / 22) * HALFW, 0, HIGH - 1.75 + math.sin(PI * k / 22) * 1.75) for k in range(1, 22)] + [(HALFW, 0, HIGH - 1.75), (HALFW, 0, -.1)]
rod(ring, way, .10, GLOWTINT, 8, False)
add("checkpoint", ring, 60, ao=0)
star = Part()
pts = [(math.cos(PI / 2 + k * PI / 5) * (.19 if k % 2 else .42), math.sin(PI / 2 + k * PI / 5) * (.19 if k % 2 else .42)) for k in range(10)]
solid(star, [(x, 0, z) for x, z in pts] + [(0, -.13, 0), (0, .13, 0)], [(i, (i + 1) % 10, 10) for i in range(10)] + [((i + 1) % 10, i, 11) for i in range(10)], AMBER, bevel=.018)
add("star", star, 30, ao=0)

W.extras.update(links=[], nodes={}, places={}, spawn=[0, 0])
W.export(out_dir())
# The same from further off, where springs and stitches are smaller than a pixel: one shape in its user's colour, one not.
far_copy(W, "sled-far-paint", {"sled-paint": .22, "sled-ski": .30}, out_dir())
far_copy(W, "sled-far-body", {"sled-body": .07, "sled-bars": .20, "sled-belt": .5, "sled-glass": .10}, out_dir())
far_copy(W, "chair-far", {"chair": .08}, out_dir())
