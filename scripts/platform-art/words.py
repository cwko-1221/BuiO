"""One small picture for each word of the Phonics Express, from the same kit as the module pictures.

blender -b --factory-startup --python scripts/platform-art/words.py -- <out dir> <word,...|all> [samples]
No picture may show the spelling of its word: the pupil is to blend it."""
import os, sys, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)
from stage import *
from bpy_extras.object_utils import world_to_camera_view
from scenes import cube, letter_block, pencil_at, book
WORDS = {}
def word(*names, **cam):
    def deco(fn):
        for n in names: WORDS[n] = (fn, cam)
        return fn
    return deco
def P(**k): return dict(mat='paint', **k)
def heart(p, s, at, c='red', rot=(90, 0, 0)):
    pts = [(.062 * s * 16 * math.sin(t) ** 3 / 2, .062 * s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 2) for t in [2 * math.pi * i / 40 for i in range(40)]]
    p.prism(pts[::-1], .22 * s, at, c=c, mat='paint', r=.07 * s, seg=4, rot=rot)
def hand(p, c='skin', cuff='sky', spread=8):
    """An open hand standing upright, its palm towards us."""
    p.soft(.62, .24, .66, (0, 0, .62), c=c, mat='paint', r=.11, bulge=.05)
    for i, (x, l) in enumerate(((-.235, .46), (-.08, .56), (.08, .53), (.235, .4))):
        a = math.radians((i - 1.5) * spread); p.tube([(x, 0, 1.15), (x + math.sin(a) * l * .5, 0, 1.15 + math.cos(a) * l * .5), (x + math.sin(a) * l, 0, 1.15 + math.cos(a) * l)], [.095, .09, .075], c=c, mat='paint', n=14); p.ball(.08, (x + math.sin(a) * l, 0, 1.15 + math.cos(a) * l), c=c, n=16)
    p.tube([(.24, 0, .78), (.42, -.03, .93), (.54, -.03, 1.12)], [.12, .1, .08], c=c, mat='paint', n=14); p.ball(.085, (.54, -.03, 1.12), c=c, n=16)
    p.cyl(.2, .2, (0, 0, .48), c=c, mat='paint', n=24); p.cyl(.29, .42, (0, 0, .08), r2=.27, c=cuff, mat='cloth', n=28, b=.05)
def motion(p, x, z, s, c='yellow'):
    for a in (-32, 0, 32): r = math.radians(a); p.tube([(x + s * math.cos(r) * .12, 0, z + math.sin(r) * .3), (x + s * (.12 + .26 * math.cos(r)), 0, z + math.sin(r) * .62)], .045, c=c, mat='paint', n=10, smooth=0)
def wheel(p, x, z, r, w=.18, c='black', y=0, hub='grey'): p.cyl(r, w, (x, y + w / 2, z), c=c, mat='paint', n=32, b=.05, rot=(90, 0, 0)); p.cyl(r * .55, w + .04, (x, y + w / 2 + .02, z), c=hub, mat='paint', n=24, b=.03, rot=(90, 0, 0))
def cupcake(p, c='pink'):
    p.lathe([(0, 0), (.42, 0), (.6, .55), (.58, .6), (0, .6)], c='teal', mat='paint', n=20, sharp=20); p.lathe([(.66, .55), (.7, .68), (.6, .84), (.5, .86), (.52, .98), (.4, 1.12), (.3, 1.13), (.3, 1.24), (.1, 1.42), (0, 1.46)], c=c, n=40, smooth=3, sharp=180); p.ball(.15, (0, 0, 1.53), c='red', n=20)
    for i in range(16): a = i * 2.4; z = .72 + (i % 5) * .11; r = .68 - (i % 5) * .09; p.box(.09, .03, .03, (math.cos(a) * r, math.sin(a) * r, z), c=('yellow', 'sky', 'white', 'mint')[i % 4], mat='paint', r=.012, rot=(0, 0, math.degrees(a) + 40), cuts=False)

@word('sat')
def _(): piece('life-chair', (0, .1, 0), 0, 1.5); pet('star-cat', (0, -.05, .82), 8, 1.35)
@word('sit')
def _():
    piece('life-chair', (0, .1, 0), -24, 1.6)
    def arrow(p): p.prism([(-.12, .9), (-.12, .38), (-.32, .38), (0, 0), (.32, .38), (.12, .38), (.12, .9)], .16, (0, 0, 0), c='coral', mat='paint', r=.04, seg=3, rot=(90, 0, 0))
    make(arrow, (0, -.35, 1.25))
@word('pin')
def _():
    def f(p):
        p.cyl(.035, 1.0, (0, 0, 0), r2=.045, c='grey', mat='metal', n=16, b=.004); p.lathe([(0, .98), (.42, 1.0), (.44, 1.08), (.2, 1.2), (.17, 1.5), (.3, 1.62), (.32, 1.74), (0, 1.78)], c='red', n=40, smooth=3, sharp=180); p.transform(Matrix.Rotation(math.radians(24), 4, 'Y'))
    make(f)
@word('tap')
def _():
    def f(p):
        p.cyl(.42, .12, (0, .62, 1.3), c='grey', mat='metal', n=36, rot=(90, 0, 0)); p.tube([(0, .6, 1.3), (0, 0, 1.3), (0, -.45, 1.25), (0, -.62, .98), (0, -.62, .8)], .17, c='grey', mat='metal', n=24, smooth=5); p.cyl(.21, .12, (0, -.62, .72), c='grey', mat='metal', n=28)
        p.cyl(.1, .3, (0, -.05, 1.42), c='grey', mat='metal', n=20)
        for a in (0, 90): p.tube([(-.38, 0, 0), (.38, 0, 0)], .075, at=(0, -.05, 1.76), rot=(0, 0, a + 20), c='red', mat='paint', n=16, smooth=0)
        for a in range(4): r = math.radians(a * 90 + 20); p.ball(.11, (math.cos(r) * .38, -.05 + math.sin(r) * .38, 1.76), c='red', n=18)
        p.lathe([(0, 0), (.1, .03), (.13, .13), (.05, .3), (0, .4)], (0, -.62, .16), c='#5fb4ee', n=24, smooth=3, sharp=180)
        p.transform(Matrix.Rotation(math.radians(38), 4, 'Z'))
    make(f)
@word('pat')
def _():
    pet('golden-pup', (0, .2, 0), 14, 1.6)
    def f(p): hand(p, spread=5); p.transform(Matrix.Rotation(math.radians(118), 4, 'Y'))
    make(f, (-1.35, -.1, 2.5), 0, .85); make(lambda p: motion(p, 0, 0, 1), (.75, 0, 1.95))
@word('nap')
def _():
    make(lambda p: p.soft(2.3, 1.5, .34, c='sky', mat='cloth', r=.14, bulge=.08)); 
    def f(p):
        p.pillow(1.5, 1.1, .4, (-.55, 0, .32), c='white'); p.ball((.55, .5, .48), (-.5, -.05, .85), c='birch', n=40); p.soft(1.3, 1.35, .62, (.6, 0, .3), c='coral', mat='cloth', r=.2, bulge=.1); p.soft(.3, 1.4, .1, (.02, 0, .86), c='cream', mat='cloth', r=.04)
        for s in (-1, 1):
            p.ball((.17, .1, .3), (-.5 + s * .4, .1, 1.22), c='brown', n=24, rot=(0, s * 28, 0)); p.tube([(-.5 + s * .3, -.5, .9), (-.5 + s * .2, -.53, .84), (-.5 + s * .1, -.52, .9)], .028, c='brownd', mat='paint', n=10); p.ball((.09, .04, .06), (-.5 + s * .33, -.47, .74), c='pink', n=16)
        p.ball((.07, .05, .05), (-.5, -.55, .78), c='brownd', n=16)
    make(f, yaw=12)
    for i, s in enumerate((.32, .44, .58)): text('Z', (.72 + i * .3, 0, 1.15 + i * .42), s, 'plum', roll=10, depth=.05, bevel=.02)
@word('mat', eye=(.4, -8, 6))
def _():
    def f(p):
        p.slab(2.5, 1.6, .1, rc=.14, c='coral', mat='cloth', r=.04); p.slab(2.05, 1.15, .1, (0, 0, .015), rc=.1, c='cream', mat='cloth', r=.04); p.slab(1.8, .9, .1, (0, 0, .03), rc=.08, c='teal', mat='cloth', r=.04)
        for s in (-1, 1):
            for i in range(11): p.tube([(s * 1.24, -.7 + i * .14, .06), (s * 1.42, -.7 + i * .14, .03)], .03, c='cream', mat='rope', n=8, smooth=0)
    make(f, yaw=-18)
@word('dog')
def _(): pet('golden-pup', yaw=14, height=2)
@word('cat')
def _(): pet('star-cat', yaw=14, height=2)
@word('rabbit')
def _(): pet('rabbit', yaw=14, height=2)
@word('cup')
def _():
    def f(p):
        p.lathe([(0, 0), (.5, 0), (.6, .1), (.66, 1.05), (.7, 1.1), (.6, 1.1), (.55, .9), (0, .88)], c='coral', n=48, smooth=2, sharp=180); p.lathe([(0, .9), (.56, .9), (0, .93)], c='brownd', n=40); p.tube([(.62, 0, .92), (.98, 0, .9), (1.02, 0, .5), (.6, 0, .26)], .085, c='coral', mat='paint', n=18, smooth=6)
        p.lathe([(.645, .42), (.665, .42), (.68, .68), (.655, .68)], c='cream', n=48, sharp=180)
    make(f, yaw=-14)
@word('red')
def _():
    def f(p): p.ball((.95, .95, .8), (0, 0, .78), c='red', n=48); [p.leaf(.5, .22, (0, 0, 1.55), c='green', yaw=a, pitch=12, droop=50) for a in range(0, 360, 60)]; p.tube([(0, 0, 1.5), (.03, 0, 1.68), (.1, 0, 1.8)], .06, c='green', mat='leaf', n=12)
    make(f)
@word('duck')
def _():
    def f(p):
        p.ball((.95, .66, .55), (.1, 0, .55), c='yellow', n=40); p.blob((.3, .3, .3), (.95, 0, .85), c='yellow', mat='paint', amp=0); p.ball(.5, (-.55, 0, 1.4), c='yellow', n=40); p.ball((.34, .26, .1), (-1.05, 0, 1.3), c='orange', n=28)
        for s in (-1, 1): p.ball((.5, .13, .32), (.25, s * .62, .68), c='gold', n=28, rot=(0, 14, 0)); p.ball(.075, (-.88, s * .3, 1.53), c='black', n=18)
        p.transform(Matrix.Rotation(math.radians(24), 4, 'Z'))
    make(f)
@word('fin')
def _():
    def f(p):
        p.slab(3.0, 1.5, .16, rc=.7, c='#5fb4ee', mat='paint', r=.06); p.prism([(-.75, 0), (.75, 0), (.62, .35), (.6, .85), (.72, 1.4), (.2, 1.2), (-.3, .72)], .24, (0, .12, .14), c='greyd', mat='paint', r=.09, seg=4, rot=(90, 0, 0))
        for r in (.95, 1.25): p.tube([(math.cos(math.radians(t)) * r, math.sin(math.radians(t)) * r * .42, .17) for t in range(0, 360, 24)], .028, c='white', mat='paint', n=8, closed=True)
    make(f)
@word('lip')
def _():
    def f(p):
        p.tube([(-.95, 0, .5), (-.5, -.08, .74), (-.17, -.14, .86), (0, -.13, .76), (.17, -.14, .86), (.5, -.08, .74), (.95, 0, .5)], [.03, .16, .21, .19, .21, .16, .03], c='red', mat='paint', n=24, smooth=6); p.tube([(-.92, 0, .48), (-.45, -.1, .27), (0, -.16, .19), (.45, -.1, .27), (.92, 0, .48)], [.03, .2, .26, .2, .03], c='red', mat='paint', n=24, smooth=6); p.ball((.55, .05, .13), (0, .06, .52), c='white', n=30)
    make(f)
@word('jam')
def _():
    def f(p):
        p.lathe([(0, 0), (.55, 0), (.64, .1), (.64, .86), (.52, 1.02), (0, 1.02)], c='#c22b3a', n=44, smooth=2, sharp=180); p.cyl(.56, .22, (0, 0, 1.02), c='cream', mat='cloth', n=40, b=.06); p.slab(.7, .5, .05, (0, -.62, .45), rc=.1, c='cream', mat='paint', r=.02, rot=(90, 0, 0)); p.tube([(math.cos(t * .4) * .58, math.sin(t * .4) * .58, 1.05) for t in range(16)], .03, c='gold', mat='rope', n=10, closed=True)
        p.ball((.13, .06, .15), (0, -.68, .45), c='red', n=20); p.lathe([(0, 0), (.16, .12), (.27, .36), (.2, .5), (0, .54)], (.95, -.35, 0), c='red', n=28, smooth=3, sharp=180); [p.leaf(.24, .12, (.95, -.35, .52), c='green', yaw=a, pitch=10, droop=40) for a in range(0, 360, 60)]
    make(f)
@word('van')
def _():
    def f(p):
        p.box(2.5, 1.15, .62, (0, 0, .32), c='teal', mat='paint', r=.16, seg=5, cuts=False); p.box(2.3, 1.1, .78, (.08, 0, .8), c='cream', mat='paint', r=.2, seg=5, cuts=False)
        for x, w in ((-.68, .5), (.02, .6), (.74, .6)): p.box(w, .05, .42, (x, -.56, .98), c='#8fd0f0', mat='paint', r=.02, cuts=False)
        p.box(.05, .85, .42, (-1.06, 0, .98), c='#8fd0f0', mat='paint', r=.02, cuts=False); p.box(.1, 1.1, .14, (-1.26, 0, .34), c='grey', mat='paint', r=.04)
        for s in (-1, 1): p.ball(.12, (-1.24, s * .38, .64), c='yellow', n=20)
        for x in (-.75, .78): wheel(p, x, .32, .32, y=-.48); wheel(p, x, .32, .32, y=.48)
    make(f, yaw=24)
@word('web')
def _():
    def f(p):
        N = 8
        for i in range(N): a = 2 * math.pi * i / N; p.tube([(0, 0, 1.1), (math.cos(a) * 1.15, 0, 1.1 + math.sin(a) * 1.15)], .03, c='greyd', mat='paint', n=8, smooth=0)
        for r in (.32, .62, .94):
            for i in range(N): a, b = 2 * math.pi * i / N, 2 * math.pi * (i + 1) / N; m = (a + b) / 2; p.tube([(math.cos(a) * r, 0, 1.1 + math.sin(a) * r), (math.cos(m) * r * .82, 0, 1.1 + math.sin(m) * r * .82), (math.cos(b) * r, 0, 1.1 + math.sin(b) * r)], .024, c='greyd', mat='paint', n=8, smooth=4)
        p.ball((.2, .16, .24), (.34, -.12, .86), c='black', n=24); p.ball(.13, (.34, -.14, 1.12), c='black', n=20)
        for s in (-1, 1):
            p.ball(.035, (.34 + s * .05, -.25, 1.15), c='white', n=12)
            for k in range(4): p.tube([(.34, -.1, .95), (.34 + s * .3, -.16, 1.1 - k * .08), (.34 + s * .42, -.06, .98 - k * .17)], .022, c='black', mat='paint', n=8)
    make(f)
@word('yes')
def _(): make(lambda p: (p.cyl(1, .22, (0, 0, 1), c='green', mat='paint', n=56, b=.08, rot=(90, 0, 0)), p.tube([(-.45, -.3, .98), (-.12, -.3, .64), (.5, -.3, 1.36)], .12, c='white', mat='paint', n=20, smooth=0)))
@word('ship')
def _():
    def f(p):
        p.prism([(-1.5, .8), (-1.25, .05), (1.2, .05), (1.35, .8)], .9, (0, .45, 0), c='navy', mat='paint', r=.06, seg=3, rot=(90, 0, 0)); p.box(2.9, .92, .1, (-.06, 0, .76), c='red', mat='paint', r=.03, cuts=False); p.box(1.9, .7, .42, (.1, 0, .84), c='white', mat='paint', r=.06, cuts=False); p.box(1.3, .58, .36, (.2, 0, 1.24), c='white', mat='paint', r=.06, cuts=False)
        for x in (-.1, .5): p.cyl(.18, .56, (x, 0, 1.56), c='red', mat='paint', n=28); p.cyl(.185, .13, (x, 0, 1.98), c='black', mat='paint', n=28)
        for i in range(6): p.cyl(.085, .05, (-.62 + i * .29, -.33, 1.06), c='#8fd0f0', mat='paint', n=20, rot=(90, 0, 0))
        for i in range(6): p.ball((.34, .2, .12), (-1.35 + i * .54, -.42, .05), c='#5fb4ee', n=24)
    make(f, yaw=-14)
@word('chat')
def _():
    def b(p, c, s): p.box(1.5, .3, .95, (0, 0, .3), c=c, mat='paint', r=.14, seg=6, cuts=False); p.prism([(-.15, 0), (.3, .4), (-.25, .4)], .24, (s * .38, .12, 0), c=c, mat='paint', r=.03, rot=(90, 0, 0)); [p.ball((.11, .07, .11), (x, -.16, .78), c='white', n=20) for x in (-.36, 0, .36)]
    make(lambda p: b(p, 'teal', -1), (-.5, 0, .75)); make(lambda p: b(p, 'coral', 1), (.55, -.45, 0))
@word('thin')
def _():
    for c, w, x in (('grey', .85, -.55), ('coral', .15, .4)): make(lambda p: (p.box(w - .06, 1.0, 1.42, (0, 0, .04), c='cream', mat='paint', r=.01, cuts=False), [p.box(.05, 1.08, 1.5, (s * (w / 2 - .025), 0, 0), c=c, mat='cloth', r=.02, cuts=False, jitter=0) for s in (-1, 1)], p.box(w, .06, 1.5, (0, -.53, 0), c=c, mat='cloth', r=.025, cuts=False, jitter=0), [p.box(w + .005, .065, .06, (0, -.535, z), c='gold', mat='paint', r=.01, cuts=False) for z in (.25, 1.15)]), (x, 0, 0), 16)
    def a(p): p.prism([(-.09, .75), (-.09, .32), (-.25, .32), (0, 0), (.25, .32), (.09, .32), (.09, .75)], .14, c='yellow', mat='paint', r=.035, seg=3, rot=(90, 0, 0))
    make(a, (.38, -.2, 1.65))
@word('ring')
def _():
    def f(p): p.tube([(math.cos(math.radians(t)) * .72, 0, .8 + math.sin(math.radians(t)) * .72) for t in range(0, 360, 15)], .1, c='gold', mat='metal', n=24, closed=True); p.lathe([(0, 0), (.36, .36), (.26, .52), (0, .54)], (0, 0, 1.5), c='#7fd6ff', mat='paint', n=8, sharp=10); p.cyl(.16, .14, (0, 0, 1.46), r2=.24, c='gold', mat='metal', n=24)
    make(f, yaw=24)
@word('fish')
def _(): make(lambda p: __import__('props').fish(p, L=2.2, H=1.05, W=.55, c='orange', belly='cream', eye=.1, top=.5), yaw=0)
@word('much')
def _():
    rnd = random.Random(4)
    def f(p):
        for i in range(46): r = rnd.random() ** .6 * 1.25; a = rnd.random() * 6.3; p.cyl(.27, .085, (math.cos(a) * r, math.sin(a) * r * .75, max(0, (1.25 - r) * .95 * rnd.random() ** .3)), c='gold', mat='metal', n=28, b=.02, rot=(rnd.uniform(-28, 28), rnd.uniform(-28, 28), 0))
    make(f)
@word('stop')
def _():
    def f(p):
        o = [(math.cos(math.radians(22.5 + 45 * i)), math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]; p.cyl(.07, 1.3, (0, .1, 0), c='grey', mat='metal', n=18); p.prism(o, .1, (0, .05, 2), c='white', mat='paint', r=.03, rot=(90, 0, 0)); p.prism([(x * .9, y * .9) for x, y in o], .1, (0, -.03, 2), c='red', mat='paint', r=.03, rot=(90, 0, 0))
    make(f); make(lambda p: hand(p, 'white', 'white', 5), (0, -.2, 1.1), 0, .85)
@word('frog')
def _():
    def f(p):
        p.ball((.85, .7, .62), (0, 0, .6), c='leaf', n=40); p.ball((.62, .4, .42), (0, -.38, .5), c='leafl', n=36); p.ball((.74, .6, .44), (0, -.12, 1.18), c='leaf', n=40)
        for s in (-1, 1):
            p.ball(.25, (s * .4, -.18, 1.58), c='leaf', n=28); p.ball(.17, (s * .4, -.33, 1.61), c='white', n=24); p.ball(.095, (s * .4, -.46, 1.62), c='black', n=20); p.ball((.42, .46, .3), (s * .78, .05, .34), c='leafd', n=30); p.ball((.3, .32, .09), (s * .82, -.5, .08), c='leafl', n=24); p.ball((.18, .24, .08), (s * .32, -.78, .07), c='leafl', n=22)
        p.tube([(-.42, -.64, 1.14), (0, -.76, 1.02), (.42, -.64, 1.14)], .028, c='greend', mat='paint', n=10, smooth=6)
    make(f)
@word('clap')
def _():
    def f(p, s): hand(p, spread=4); p.mirror(lambda *_: None) if False else None; p.transform(Matrix.Rotation(math.radians(s * 24), 4, 'Y') @ Matrix.Rotation(math.radians(s * 58), 4, 'Z'))
    make(lambda p: f(p, 1), (-.62, 0, 0)); make(lambda p: (hand(p, spread=4), p.transform(Matrix.Rotation(math.radians(-24), 4, 'Y') @ Matrix.Rotation(math.radians(-58), 4, 'Z') @ Matrix.Diagonal((-1, 1, 1, 1)))), (.62, 0, 0))
    make(lambda p: [p.tube([(math.sin(a) * .3, 0, math.cos(a) * .3), (math.sin(a) * .6, 0, math.cos(a) * .6)], .045, c='yellow', mat='paint', n=10, smooth=0) for a in (-.9, -.3, .3, .9)], (0, 0, 1.85))
@word('drum')
def _():
    def f(p):
        p.cyl(.95, 1.0, c='red', mat='paint', n=56, b=.03); p.cyl(1.0, .14, (0, 0, -.02), c='gold', mat='paint', n=56); p.cyl(1.0, .14, (0, 0, .9), c='gold', mat='paint', n=56); p.cyl(.9, .06, (0, 0, 1.01), c='cream', mat='paint', n=56)
        for i in range(16): a, b = 2 * math.pi * i / 16, 2 * math.pi * (i + 1) / 16; z = (.13, .9)[i % 2]; y = (.9, .13)[i % 2]; p.tube([(math.cos(a) * .97, math.sin(a) * .97, z), (math.cos(b) * .97, math.sin(b) * .97, y)], .028, c='white', mat='rope', n=8, smooth=0)
        for s in (-1, 1): p.tube([(s * 1.25, -.5, 1.75), (s * .18, -.05, 1.2)], .055, c='oakl', mat='wood', n=14, smooth=0); p.ball(.13, (s * .18, -.05, 1.2), c='oakl', mat='wood', n=20)
    make(f)
@word('flag')
def _():
    def f(p):
        p.cyl(.07, 2.4, c='oakl', n=20); p.ball(.12, (0, 0, 2.43), c='gold', n=20); bm = bmesh.new(); N = 16; g = [[bm.verts.new((.05 + i / N * 1.6, math.sin(i / N * 6) * .14 * (i / N) ** .5 + y, 1.3 + j * .98)) for j in (0, 1)] for i in range(N + 1) for y in (-.03,)]
        for a, b in zip(g, g[1:]): bm.faces.new([a[0], b[0], b[1], a[1]])
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.05); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); p.add(bm, 'cloth', 'red'); p.cyl(.45, .14, (0, 0, -.04), c='green', mat='paint', n=36, b=.06)
    make(f)
@word('step', eye=(.4, -7, 9))
def _():
    def shoe(p, s):
        p.prism([(math.cos(t) * (.27 + .05 * math.cos(t * 2)), math.sin(t) * .55) for t in [2 * math.pi * i / 30 for i in range(30)]], .1, c='brown', mat='paint', r=.04, seg=3); p.box(.4, .3, .1, (0, -.8, 0), c='brown', mat='paint', r=.045, cuts=False)
    for x, y, a in ((-.62, -.9, 8), (.5, -.1, -4), (-.5, 1.05, 8), (.62, 1.9, -4)): make(lambda p: (shoe(p, 1), p.transform(Matrix.Diagonal((1, 1.5, 1, 1)))), (x, y * 1.5, 0), a)
@word('name')
def _():
    def f(p): p.slab(2.3, 1.45, .12, (0, 0, .95), rc=.2, c='coral', mat='paint', r=.04, rot=(90, 0, 0)); p.slab(2.05, .85, .08, (0, -.07, .82), rc=.08, c='white', mat='paint', r=.02, rot=(90, 0, 0)); [p.slab(w, .1, .04, (x, -.16, z), rc=.05, c=c, mat='paint', r=.01, rot=(90, 0, 0)) for w, x, z, c in ((1.0, .32, 1.0, 'navy'), (.75, .2, .74, 'grey'))]; p.cyl(.27, .05, (-.62, -.12, .84), c='sky', mat='paint', n=32, rot=(90, 0, 0)); p.ball((.1, .05, .1), (-.62, -.19, .93), c='cream', n=20); p.ball((.17, .05, .1), (-.62, -.18, .73), c='cream', n=20); p.box(.35, .1, .26, (0, -.02, 1.62), c='grey', mat='metal', r=.03)
    make(f, yaw=-10)
@word('cake')
def _():
    def f(p):
        p.cyl(1.25, .08, c='white', mat='paint', n=56); p.cyl(1.0, .62, (0, 0, .08), c='pink', mat='paint', n=56, b=.1); p.cyl(.62, .5, (0, 0, .68), c='cream', mat='paint', n=48, b=.09)
        for r, z, n, c in ((1.0, .12, 26, 'cream'), (.62, .72, 17, 'coral'), (.95, .7, 22, 'white')): [p.ball(.09, (math.cos(2 * math.pi * i / n) * r, math.sin(2 * math.pi * i / n) * r, z), c=c, n=16) for i in range(n)]
        for x, c in ((-.3, 'sky'), (0, 'yellow'), (.3, 'mint')): p.cyl(.05, .42, (x, -.1, 1.16), c=c, mat='paint', n=16); p.lathe([(0, 0), (.06, .06), (.03, .17), (0, .23)], (x, -.1, 1.6), c='#ffb23e', mat='glow', n=14, smooth=2)
    make(f)
@word('five')
def _(): text('5', (0, 0, 0), 2.6, 'coral', yaw=-12, depth=.22, bevel=.07)
@word('bike')
def _():
    def f(p):
        for x in (-.95, .95): p.tube([(x + math.cos(math.radians(t)) * .62, 0, .68 + math.sin(math.radians(t)) * .62) for t in range(0, 360, 15)], .06, c='black', mat='paint', n=14, closed=True); [p.tube([(x, 0, .68), (x + math.cos(a) * .6, 0, .68 + math.sin(a) * .6)], .012, c='grey', mat='metal', n=6, smooth=0) for a in [math.pi * k / 5 for k in range(10)]]; p.ball(.08, (x, 0, .68), c='grey', n=16)
        for a, b in (((-.95, .68), (-.4, 1.35)), ((-.95, .68), (0, .62)), ((-.4, 1.35), (0, .62)), ((-.4, 1.35), (.62, 1.35)), ((0, .62), (.66, 1.25)), ((.6, 1.62), (.95, .68)), ((-.45, 1.5), (-.4, 1.35))): p.tube([(a[0], 0, a[1]), (b[0], 0, b[1])], .052, c='coral', mat='paint', n=14, smooth=0)
        p.ball((.27, .14, .07), (-.47, 0, 1.54), c='brownd', n=24); p.tube([(.6, 0, 1.62), (.6, 0, 1.72)], .045, c='grey', mat='metal', n=12, smooth=0); p.tube([(.42, -.38, 1.72), (.62, -.2, 1.76), (.62, .2, 1.76), (.42, .38, 1.72)], .045, c='greyd', mat='paint', n=12); p.cyl(.16, .06, (0, -.03, .62), c='grey', mat='metal', n=24, rot=(90, 0, 0)); p.box(.22, .14, .05, (.1, -.2, .4), c='black', mat='paint', r=.02)
    make(f, yaw=-20)
@word('home')
def _(): piece('house-home' if 'house-home' in furniture_a.PIECES else next(k for k in furniture_a.PIECES if k.startswith('house-')), yaw=-22, scale=.6)
@word('cute')
def _():
    pet('star-cat', (0, 0, 0), 10, 1.9)
    for x, z, s in ((-.95, 1.55, .5), (1.0, 1.7, .62), (.85, 1.0, .36)): make(lambda p: heart(p, s, (0, 0, 0)), (x, -.2, z))
@word('rain')
def _():
    def f(p):
        for x, z, r in ((-.75, 1.75, .42), (-.25, 2.0, .58), (.4, 1.95, .52), (.85, 1.7, .38), (.05, 1.65, .5)): p.ball((r, r * .7, r), (x, 0, z), c='#dfeaf5', n=36)
        for i, x in enumerate((-.8, -.35, .1, .55, .95)): [p.lathe([(0, 0), (.08, .03), (.1, .1), (.04, .25), (0, .33)], (x - k * .12, 0, .85 - k * .6 + (i % 2) * .22), c='#4fa9ea', n=20, smooth=3, sharp=180, rot=(0, 14, 0)) for k in (0, 1)]
    make(f)
@word('feet')
def _():
    def f(p, s):
        p.soft(.62, .22, .95, (0, 0, .1), c='skin', mat='paint', r=.11, bulge=.05); p.ball((.36, .13, .3), (0, 0, .95), c='skin', n=28); p.ball((.3, .14, .3), (0, 0, .28), c='skin', n=28)
        for i, (r, z) in enumerate(((.15, 1.33), (.105, 1.36), (.1, 1.31), (.09, 1.24), (.08, 1.14))): p.ball((r, r * .9, r), (s * (.23 - (0, .235, .4, .54, .66)[i]), 0, z), c='skin', n=22)
    make(lambda p: f(p, -1), (.5, 0, 0), 0); make(lambda p: f(p, 1), (-.5, 0, 0), 0)
@word('boat')
def _():
    def f(p):
        p.prism([(-1.25, .62), (-.95, .05), (.9, .05), (1.25, .62)], .7, (0, .35, 0), c='red', mat='paint', r=.07, seg=3, rot=(90, 0, 0)); p.box(2.4, .74, .09, (0, 0, .56), c='cream', mat='paint', r=.03, cuts=False); p.cyl(.05, 2.0, (0, 0, .6), c='oakl', n=16); p.prism([(.1, 0), (1.05, 0), (.1, 1.6)], .05, (0, 0, .85), c='white', mat='cloth', r=.015, rot=(90, 0, 0)); p.prism([(-.1, 0), (-.1, 1.3), (-.85, 0)], .05, (0, 0, .85), c='sky', mat='cloth', r=.015, rot=(90, 0, 0))
        for i in range(5): p.ball((.34, .24, .12), (-1.05 + i * .54, -.3, .06), c='#5fb4ee', n=24)
    make(f, yaw=-12)
@word('moon')
def _():
    arc = list(range(42, 319, 12)); make(lambda p: p.tube([(math.cos(math.radians(t)) * (.62 + .13 * abs(t - 180) / 138), 0, 1.05 + math.sin(math.radians(t)) * (.72 + .13 * abs(t - 180) / 138)) for t in arc], [.02 + .33 * math.cos(math.radians((t - 180) / 138 * 90)) ** .8 if abs(t - 180) < 137 else .02 for t in arc], c='yellow', mat='paint', n=28, smooth=3, scale=(1, .7, 1), rot=(0, -14, 0)))
    for x, z, s in ((.75, 1.55, .26), (.45, .95, .18), (1.05, .8, .14)): make(lambda p: p.prism([(math.cos(math.radians(90 + 36 * i)) * (s if i % 2 == 0 else s * .48), math.sin(math.radians(90 + 36 * i)) * (s if i % 2 == 0 else s * .48)) for i in range(10)], .12, c='gold', mat='paint', r=.03, seg=3, rot=(90, 0, 0)), (x, 0, z))
@word('book', eye=(.4, -8, 6))
def _():
    def f(p):
        for s in (-1, 1):
            p.box(1.15, 1.6, .07, (s * .58, 0, 0), c='teal', mat='cloth', r=.03, cuts=False)
            bm = bmesh.new(); N = 14; top = [(s * i / N * 1.08, .08 + .2 * math.sin(min(1, i / N * 1.25) * math.pi) ** .8 * (1 - i / N * .5) + .05) for i in range(N + 1)]
            v = [[bm.verts.new((x, y, z)) for y in (-.74, .74)] for x, z in top]; w = [[bm.verts.new((x, y, .06)) for y in (-.74, .74)] for x, z in top]
            for i in range(N): bm.faces.new([v[i][0], v[i + 1][0], v[i + 1][1], v[i][1]]); bm.faces.new([w[i][0], w[i + 1][0], v[i + 1][0], v[i][0]]); bm.faces.new([w[i][1], v[i][1], v[i + 1][1], w[i + 1][1]])
            bm.faces.new([w[N][0], w[N][1], v[N][1], v[N][0]]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); p.add(bm, 'paint', 'cream')
            for k in range(5): p.tube([(x, .5 - k * .24, z + .005) for x, z in top[3:(-1 if k < 4 else -5)]], .026, c=('coral' if k == 0 else 'grey'), mat='paint', n=8, smooth=0)
    make(f, yaw=-10)
@word('coin')
def _():
    def f(p): p.cyl(1, .2, (0, .1, 1), c='gold', mat='metal', n=64, b=.05, rot=(90, 0, 0)); p.tube([(math.cos(math.radians(t)) * .8, -.1, 1 + math.sin(math.radians(t)) * .8) for t in range(0, 360, 12)], .035, c='yellow', mat='metal', n=10, closed=True); p.prism([(math.cos(math.radians(90 + 36 * i)) * (.5 if i % 2 == 0 else .23), math.sin(math.radians(90 + 36 * i)) * (.5 if i % 2 == 0 else .23)) for i in range(10)], .1, (0, -.08, 1), c='yellow', mat='metal', r=.03, seg=3, rot=(90, 0, 0))
    make(f, yaw=-24)
@word('sunset')
def _():
    def f(p):
        p.cyl(.85, .2, (0, .3, .72), c='#ff9b3d', mat='paint', n=56, b=.07, rot=(90, 0, 0)); [p.tube([(math.cos(a) * 1.05, .2, .72 + math.sin(a) * 1.05), (math.cos(a) * 1.35, .2, .72 + math.sin(a) * 1.35)], .06, c='yellow', mat='paint', n=12, smooth=0) for a in [math.pi * k / 8 for k in range(1, 8)]]
        for i, (y, z, c) in enumerate(((.05, .5, '#3f7fb8'), (-.2, .3, '#5fb4ee'), (-.45, .1, '#8fd0f0'))): p.prism([(-1.5, -.7)] + [(-1.5 + k * .1, .1 * math.sin(k * .62 + i * 1.7)) for k in range(31)] + [(1.5, -.7)], .2, (0, y, z), c=c, mat='paint', r=.04, rot=(90, 0, 0))
    make(f)
@word('picnic')
def _():
    def f(p):
        for i in range(7):
            for j in range(5): p.box(.4, .4, .05, (-1.2 + i * .4, -.8 + j * .4, 0), c=('red', 'white')[(i + j) % 2], mat='cloth', r=.01, cuts=False)
        p.lathe([(0, 0), (.55, 0), (.68, .6), (.72, .66), (.6, .66), (.5, .1), (0, .1)], (-.35, .2, .05), c='straw', mat='wicker', n=36, squash=.72); p.tube([(-.95, .2, .66), (-.8, .2, 1.2), (-.35, .2, 1.42), (.1, .2, 1.2), (.25, .2, .66)], .05, c='strawd', mat='wood', n=12)
        p.ball(.2, (-.6, .1, .72), c='red', n=24); p.ball(.19, (-.15, .15, .74), c='leafl', n=24); p.tube([(-.3, .3, .7), (-.2, .4, 1.0)], .09, c='oakl', mat='paint', n=12)
        p.prism([(-.36, 0), (.36, 0), (0, .55)], .16, (.75, -.25, .06), c='birch', mat='paint', r=.04, rot=(90, 0, 20)); p.prism([(-.33, .03), (.33, .03), (0, .53)], .07, (.79, -.33, .06), c='leafl', mat='paint', r=.02, rot=(90, 0, 20))
    make(f, yaw=-14)
@word('napkin')
def _():
    def f(p):
        p.slab(1.7, 1.7, .05, rc=.06, c='cream', mat='cloth', r=.02, rot=(0, 0, 45)); p.cyl(.88, .06, (0, 0, .04), c='white', mat='paint', n=56, b=.03); p.lathe([(.86, .06), (1.0, .14), (1.02, .16), (.84, .1)], c='white', n=56, sharp=180)
        for s in (-1, 1): p.prism([(0, 0), (s * .62, .06), (s * .78, .95), (s * .3, .72), (0, 1.12)], .1, (0, .05 - s * .03, .12), c='coral', mat='cloth', r=.035, seg=3, rot=(90, 0, 0))
        p.prism([(-.46, 0), (.46, 0), (.3, .5), (0, .82), (-.3, .5)], .12, (0, -.05, .12), c='pink', mat='cloth', r=.04, seg=3, rot=(90, 0, 0)); p.tube([(math.cos(math.radians(t)) * .5, math.sin(math.radians(t)) * .17, .24) for t in range(0, 360, 20)], .06, c='gold', mat='metal', n=14, closed=True)
    make(f)
@word('lunchbox')
def _():
    def f(p):
        p.box(2.3, 1.6, .5, c='coral', mat='paint', r=.16, seg=5, cuts=False); p.box(2.06, 1.36, .1, (0, 0, .44), c='cream', mat='paint', r=.05, cuts=False); p.box(.05, 1.3, .16, (.15, 0, .48), c='coral', mat='paint', r=.02); p.box(.88, .05, .16, (.6, .05, .48), c='coral', mat='paint', r=.02)
        for x, y in ((-.62, .28), (-.62, -.3)): p.prism([(-.32, -.24), (.32, -.24), (0, .3)], .2, (x, y, .53), c='white', mat='paint', r=.07, seg=4); p.box(.24, .2, .22, (x, y - .16, .53), c='greend', mat='paint', r=.02)
        for i in range(3): p.ball((.17, .17, .15), (.36 + i * .25, -.18 - (i % 2) * .22, .62), c='red', n=24)
        for i in range(3): p.blob((.18, .18, .17), (.36 + i * .25, .38, .64), c='leaf')
        p.ball((.16, .16, .1), (.75, -.5, .62), c='yellow', n=20)
    make(f, yaw=-12)
@word('cupcake')
def _(): make(cupcake)

# What the plain climber of "Don't Look Down" can wear on its head, not words.
@word('cap', eye=(.4, -9, 4.4))
def _():
    def f(p):
        p.lathe([(0, 0), (.56, 0), (.6, .06), (.54, .5), (0, .5)], c='navy', n=40); p.box(1.7, 1.7, .13, (0, 0, .5), c='navy', mat='paint', r=.05, rot=(0, 0, 45), cuts=False); p.ball(.1, (0, 0, .67), c='yellow', n=20)
        p.tube([(0, 0, .69), (.45, -.35, .67), (.8, -.62, .6), (.84, -.66, .3)], .04, c='yellow', mat='paint', n=12, smooth=4); p.cyl(.13, .34, (.84, -.66, -.02), r2=.06, c='yellow', mat='paint', n=20, b=.02)
    make(f)
@word('crown', eye=(.4, -9, 3.6))
def _():
    def f(p):
        p.lathe([(.7, 0), (.8, .03), (.8, .3), (.76, .34), (.68, .34), (.66, .03), (.7, 0)], c='#f5b92e', n=56)
        for i in range(8):
            a = i * math.pi / 4 - math.pi / 2; d = math.degrees(a) + 90; x, y = math.cos(a), math.sin(a)
            p.prism([(-.3, 0), (.3, 0), (0, .68)], .1, (x * .76, y * .76, .28), c='#f5b92e', mat='paint', r=.03, seg=3, rot=(90, 0, d)); p.ball(.1, (x * .73, y * .73, 1.0), c='#ffd65c', n=20)
            p.ball(.085, (x * .82, y * .82, .18), c=('red', 'sky')[i % 2], n=20)
    make(f)
@word('star', eye=(.4, -9, 1.4))
def _():
    def f(p):
        pts = [((.95 if i % 2 == 0 else .5) * math.sin(math.pi * i / 5), (.95 if i % 2 == 0 else .5) * math.cos(math.pi * i / 5)) for i in range(10)]
        p.prism(pts[::-1], .4, (0, 0, 0), c='#ffc933', mat='paint', r=.13, seg=5, rot=(90, 0, 0))
    make(f)
def main():
    a = sys.argv[sys.argv.index('--') + 1:]; out, names, n = a[0], a[1], int(a[2]) if len(a) > 2 else 64
    for name in (WORDS if names == 'all' else names.split(',')):
        t = time.time()
        try:
            reset(); random.seed(name); fn, cam = WORDS[name]; fn(); bpy.context.view_layer.update()
            pts = [o.matrix_world @ v.co for o in bpy.context.collection.objects if o.type == 'MESH' for v in list(o.data.vertices)[::max(1, len(o.data.vertices) // 4000)]]
            pts += [o.matrix_world @ Vector(c) for o in bpy.context.collection.objects if o.type == 'FONT' for c in o.bound_box]
            mid = sum((Vector([f(p[k] for p in pts) for k in range(3)]) for f in (min, max)), Vector()) / 2
            eye = mid + Vector(cam.get('eye', (.4, -9, 3.4))); d = (mid - eye).to_track_quat('-Z', 'Y').to_matrix().inverted(); q = [d @ (p - eye) for p in pts]
            xs, ys = [p.x / -p.z for p in q], [p.y / -p.z for p in q]; w = max(max(xs) - min(xs), max(ys) - min(ys)) * 1.1
            shoot(os.path.join(out, name + '.png'), 512, 512, eye=eye, look=mid, lens=36 / w, samples=n, alpha=True, strength=.75, shift=((max(xs) + min(xs)) / 2 / w, (max(ys) + min(ys)) / 2 / w)); print('SHOT', name, round(time.time() - t, 1), flush=True)
        except Exception: traceback.print_exc(); print('FAILED', name, flush=True)
main()
