"""blender -b --factory-startup -P kit.py -- <out dir>: the parts of a snowman. Each part stands about its own origin, front
towards the game's +z; what is white in PAINT takes the colour chosen for it. What is ridden and raced is in rides.py.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "realms"))
from realm_kit import *  # noqa: E402,F403
from realm_kit import PI, TAU, Matrix, Palette, Part, World, math, out_dir, reset  # noqa: E402

reset()
P = Palette()
PAINT, WHITE, CELL = P("ffffff"), P("f1f5fa"), P("49e0ff", .95)
GLASS, WOOD, COAL, CARROT, HAY, RED = P("9fd8f2"), P("8a5a3a"), P("22262e"), P("f08a2c"), P("e6bd62"), P("c93a3a")
SNOW = P("f8fbff", mat="snow")
W = World("snow-kit", P, "55698f", ao=.5, reach=1.2)


def add(name, p, angle=40, pivot=(0, 0, 0)):
    W.add(name, p, pivot=pivot, angle=angle, solid=False)


# ---- a snowman's things, each about the middle of its head (or body, or the ground for the arms' height)
ball = Part()
ball.ball((0, 0, 0), 1, SNOW, 3, (1, 1, .96), rough=.035, freq=2.2, seed=2)
add("ball", ball, 60)
nose = Part()
nose.tube([(0, -.27, 0), (0, -.37, -.005), (0, -.51, -.012), (0, -.65, -.03)], [.055, .052, .034, .004], 8, CARROT)
add("nose", nose)
HEAD, LOW = .31, .42


def coals(p, spots, r):
    for a, b in spots:  # sideways and up, as angles on the head
        q = HEAD * .985
        p.ball((math.sin(a) * math.cos(b) * q, -math.cos(a) * math.cos(b) * q, math.sin(b) * q * .96), r, COAL, 1, (1, .6, 1))


for k, mouth in enumerate((
        [(a * .16, -.42 + .10 * abs(a / 2) ** 1.6) for a in (-2, -1, 0, 1, 2)],  # a smile
        [(math.sin(TAU * i / 6) * .13, -.42 + math.cos(TAU * i / 6) * .12) for i in range(6)],  # astonished
        [(a * .15, -.40 + .07 * a) for a in (-1, 0, 1, 2)])):  # a sly one
    face = Part()
    coals(face, [(-.36, .22), (.36, .22)] if k != 2 else [(-.36, .22)], .042)
    if k == 2:  # winking
        coals(face, [(.26, .20), (.36, .24), (.46, .20)], .022)
    coals(face, mouth, .022)
    add(f"face-{k}", face)
buttons = Part()
for b in (.42, .08, -.26):
    buttons.ball((0, -math.cos(b) * LOW * .985, math.sin(b) * LOW * .95), .034, COAL, 1, (1, .6, 1))
add("buttons", buttons)
arms = Part()
for s in (-1, 1):
    arms.tube([(s * .34, 0, .06), (s * .62, -.05, .24), (s * .86, -.10, .42)], [.030, .024, .012], 5, WOOD)
    arms.tube([(s * .66, -.06, .27), (s * .78, 0, .46)], [.016, .007], 4, WOOD)
    arms.tube([(s * .70, -.07, .30), (s * .90, -.16, .32)], [.014, .006], 4, WOOD)
add("arms", arms)
scarf = Part()
for z, r, t in ((-.245, .27, .055), (-.205, .262, .05)):
    scarf.tube([(math.cos(TAU * i / 18) * r, math.sin(TAU * i / 18) * r, z + .012 * math.sin(i)) for i in range(19)], t, 7, PAINT, caps=False)
scarf.box((.13, -.31, -.43), (.12, .045, .36), PAINT, .015, (.10, .10, .15))
scarf.box((.02, -.32, -.38), (.11, .04, .26), PAINT, .015, (.12, -.12, -.1))
add("scarf", scarf)
for k in range(5):
    hat = Part()
    if k == 0:  # a tall black one
        hat.lathe([(0, .20), (.34, .20), (.35, .225), (.225, .235), (.215, .52), (.22, .535), (0, .54)], 18, COAL)
        hat.lathe([(.229, .24), (.226, .315)], 18, RED)
    elif k == 1:  # a knitted cap with a bobble
        hat.lathe([(.30, .10), (.325, .13), (.325, .20), (.295, .22)], 18, WHITE)
        hat.lathe([(.295, .20), (.27, .34), (.16, .45), (0, .49)], 18, P("3f7fd0"))
        hat.ball((0, 0, .53), .085, WHITE, 2)
    elif k == 2:  # Father Christmas'
        hat.lathe([(.30, .12), (.335, .15), (.335, .21), (.30, .235)], 18, WHITE)
        hat.tube([(0, 0, .20), (.02, 0, .36), (.10, .02, .50), (.24, .05, .52), (.33, .06, .42)], [.285, .22, .13, .07, .03], 12, RED)
        hat.ball((.35, .06, .38), .07, WHITE, 2)
    elif k == 3:  # a straw hat from the summer side
        hat.lathe([(0, .19), (.44, .17), (.46, .185), (.235, .215), (.225, .36), (.18, .41), (0, .42)], 20, HAY)
        hat.lathe([(.242, .218), (.235, .275)], 20, RED)
    else:  # a crown of ice
        hat.lathe([(.255, .17), (.275, .19), (.27, .28), (.25, .28)], 14, CELL)
        for i in range(7):
            a = TAU * i / 7
            hat.tube([(math.cos(a) * .262, math.sin(a) * .262, .26), (math.cos(a) * .285, math.sin(a) * .285, .46 + .05 * (i % 2))], [.05, 0], 4, GLASS)
    add(f"hat-{k}", hat)

W.extras.update(links=[], nodes={}, places={}, spawn=[0, 0])
W.export(out_dir())
