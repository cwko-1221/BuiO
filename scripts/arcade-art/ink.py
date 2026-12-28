"""墨彩大作戰: heroes seen from above and in front, their paint gear, the arenas, the ink monster and everything to pick up."""
from sprite import *
import sprite as S
T = 50                                                                    # camera height in degrees, the same for all
DEEP = 1 / math.sin(math.radians(T))                                      # ground depth is stretched so that a cell is square on screen
TEAM = {1: ('#ff7a10', '#c24a00'), 2: ('#1f6cff', '#0c3aa8'), 3: ('#ff3c96', '#a80f58'), 4: ('#1fbf4c', '#08702a')}
PETS_ = ['golden-pup', 'kitten', 'panda', 'penguin', 'rabbit', 'hamster']
DIRS = {'s': 0, 'se': 45, 'e': 90, 'ne': 135, 'n': 180}                  # the other three are mirror images
HIGH = {'golden-pup': 1.5, 'kitten': 1.5, 'panda': 1.45, 'penguin': 1.4, 'rabbit': 1.75, 'hamster': 1.35}
RUN = 6
def hero_art(look, d, step):
    name = PETS_[look]
    def draw(): pet(name, (0, 0, 0), DIRS[d], HIGH[name], 'Idle' if step is None else 'Run', .2 if step is None else (step + .5) / RUN)
    return draw
for look in range(6):
    for d in DIRS:
        for step in [None, *range(RUN)]: sprite(f'hero-{look}-{d}-{"i" if step is None else step}', 224, 224, 2.6, look=(0, 0, .72), tilt=T, samples=40)(hero_art(look, d, step))

# ------------------------------------------------------------------ paint gear: a tank for the back and four tools, facing -y
def gear(name, wide=2.6, size=224, z=.72):
    """Each piece is drawn for five directions in four team colours."""
    def deco(fn):
        for team in TEAM:
            for d, yaw in DIRS.items():
                def draw(team=team, yaw=yaw): make(lambda p: fn(p, *TEAM[team]), yaw=yaw)
                sprite(f'{name}-{team}-{d}', size, size, wide, look=(0, 0, z), tilt=T, samples=40)(draw)
        return fn
    return deco
@gear('pack')
def _(p, c, dark):
    at = (0, .42, .82)
    p.lathe([(0, -.34), (.2, -.34), (.27, -.27), (.28, 0), (.27, .27), (.2, .36), (.09, .4), (0, .4)], at, c=c, mat='paint', n=24)
    for z in (-.2, .2): p.lathe([(.27, -.045), (.315, -.045), (.325, 0), (.315, .045), (.27, .045)], (at[0], at[1], at[2] + z), c='#fdf6e6', mat='paint', n=24)
    p.cyl(.12, .1, (0, .42, 1.2), c='brass', mat='metal'); p.ball(.075, (0, .42, 1.35), c='brass', mat='metal')
    for s in (-1, 1): p.tube([(s * .16, .22, 1.1), (s * .24, .0, 1.02), (s * .26, -.12, .75)], .04, c='#5a3420', mat='cloth')
@gear('spray')
def _(p, c, dark):
    x = -.62; z = .62
    p.box(.24, .62, .3, (x, -.1, z - .1), c='#fdf6e6', mat='paint', r=.09, cuts=False); p.box(.27, .3, .13, (x, .02, z + .08), c=c, mat='paint', r=.05, cuts=False)
    p.cyl(.095, .52, (x, -.38, z + .06), c=c, mat='paint', rot=(90, 0, 0)); p.cyl(.15, .14, (x, -.86, z + .06), c='brass', mat='metal', rot=(90, 0, 0), r2=.11)
    p.ball((.15, .15, .2), (x, .04, z + .32), c=c, mat='glow'); p.cyl(.06, .08, (x, .04, z + .16), c='brass', mat='metal'); p.box(.12, .14, .3, (x, .14, z - .34), c='#5a3420', mat='wood', r=.05, rot=(-14, 0, 0))
@gear('cannon')
def _(p, c, dark):
    x = -.62; z = .66; tilt = 66
    p.lathe([(0, -.36), (.16, -.36), (.27, -.24), (.29, 0), (.25, .3), (.25, .46), (.31, .5), (.31, .6), (.22, .6), (.2, .3), (0, .28)], (x, -.12, z), c=c, mat='paint', n=28, rot=(tilt, 0, 0))
    for d in (-.14, .16): p.lathe([(.27, -.04), (.325, -.03), (.325, .03), (.27, .04)], (x, -.12 - d * math.sin(math.radians(tilt)), z + d * math.cos(math.radians(tilt))), c='brass', mat='metal', n=28, rot=(tilt, 0, 0))
    p.ball(.17, (x, -.12 - .5 * math.sin(math.radians(tilt)), z + .5 * math.cos(math.radians(tilt))), c=c, mat='glow'); p.box(.3, .36, .16, (x, .02, z - .4), c='#5a3420', mat='wood', r=.05)
@gear('roller', wide=3.4, size=292)
def _(p, c, dark):
    y = -.98
    p.cyl(.24, 1.5, (-.75, y, .25), c=c, mat='plush', rot=(0, 90, 0), n=28)
    for s in (-1, 1): p.cyl(.17, .08, (s * .79 - .04, y, .25), c='#fdf6e6', mat='paint', rot=(0, 90, 0))
    p.tube([(.84, y, .25), (.92, y + .12, .34), (.86, y + .3, .46), (.3, y + .36, .5), (0, y + .42, .54), (-.1, -.3, .66)], .045, c='brass', mat='metal', smooth=5); p.tube([(-.1, -.36, .64), (-.2, -.02, .74)], .075, c='#5a3420', mat='wood')
@gear('brush')
def _(p, c, dark):
    a = Vector((-.55, .3, 1.15)); b = Vector((-.3, -.92, .16)); d = b - a; at = lambda t: tuple(a + d * t)
    p.tube([at(0), at(.3), at(.62)], [.06, .075, .085], c='#b5432f', mat='paint', n=14); p.ball(.075, at(-.02), c='brass', mat='metal'); p.tube([at(.6), at(.7)], .11, c='brass', mat='metal', n=14)
    p.tube([at(.69), at(.8), at(.92), at(1.04)], [.11, .19, .16, .02], c=c, mat='plush', n=16); p.tube([at(.88), at(.96), at(1.05)], [.17, .13, .015], c=dark, mat='plush', n=16)

# ------------------------------------------------------------------ the arenas' furniture. prop(kind, cells wide, cells deep, tallest)
PROP = {}; CELL = 56; STANDING = []
def prop(kind, w, d, h):
    def deco(fn):
        PROP[kind] = (fn, w, d, h); W = int((w + 1.4) * CELL); H = int((d + 1.2 + h * math.cos(math.radians(T))) * CELL)
        sprite(f'prop-{kind}', W, H, W / CELL, look=(0, 0, h / 2), tilt=T, samples=72, strength=.75)(lambda: make(lambda p: fn(p, w, d * DEEP, h))); return fn
    return deco
def sprinkles(p, n, place, colours, r=.09, l=.3):
    for i in range(n):
        (x, y, z), (rx, rz) = place(i); p.tube([(-l / 2, 0, 0), (l / 2, 0, 0)], r, c=colours[i % len(colours)], mat='paint', at=(x, y, z), rot=(0, rx, rz), n=8, smooth=0)
SWEETS = ['#ff6f91', '#ffd23f', '#4cc9f0', '#7bd35a', '#fff6e4', '#b388ff']

@prop('book', 9, 5, 1.7)
def _(p, w, d, h):
    p.slab(w, d, .16, (0, 0, 0), .3, '#c8432f', 'paint'); p.slab(w - .5, d - .35, .5, (.15, 0, .16), .1, '#fbf1d8', 'cloth', stripe=(2, 0, .07, '#e4d3ad')); p.slab(w, d, .16, (0, 0, .66), .3, '#d8503a', 'paint'); p.cyl(.42, d, (-w / 2 + .12, d / 2, .41), c='#c8432f', mat='paint', rot=(90, 0, 0))
    p.slab(w * .8, d * .82, .13, (.5, .1, .82), .3, '#2f7f8c', 'paint', rot=(0, 0, 5)); p.slab(w * .76, d * .76, .42, (.6, .1, .95), .1, '#fdf6e2', 'cloth', rot=(0, 0, 5)); p.slab(w * .8, d * .82, .14, (.5, .1, 1.37), .3, '#3a96a3', 'paint', rot=(0, 0, 5))
    p.slab(w * .42, d * .3, .05, (.5, .9, 1.51), .25, '#ffe9b8', 'paint', rot=(0, 0, 5)); p.lathe([(0, 0), (.62, 0), (.62, .05), (0, .05)], (.6, -1.1, 1.51), c='#ffcf4d', n=30)
    p.tube([(1.9, -d * .42, .9), (1.95, -d * .5, .7), (2, -d * .56, .1)], .13, c='#ffcf4d', mat='cloth')
@prop('pencil', 13, 2, 1.7)
def _(p, w, d, h):
    r = .92; z = r * .9
    def hexa(x0, x1, r0, r1, c, mat='paint', n=6): p.lathe([(0, 0), (r0, 0), (r1, x1 - x0), (0, x1 - x0)], (x0, 0, z), c=c, mat=mat, n=n, rot=(0, 90, 0), sharp=25)
    hexa(-w / 2 + 2.1, w / 2 - 1.7, r, r, '#ffb81f'); hexa(w / 2 - 1.7, w / 2 - .9, r * .98, r * .98, '#c9ced4', 'metal', 28); hexa(w / 2 - .9, w / 2, r * .92, r * .86, '#ff8fa3', 'paint', 28)
    for i in (0, .28): p.lathe([(r * .99, 0), (r * 1.05, .05), (r * .99, .1)], (w / 2 - 1.55 + i, 0, z), c='#eef1f4', mat='metal', n=28, rot=(0, 90, 0))
    p.lathe([(0, 0), (.24, .5), (r * .98, 2.12), (0, 2.12)], (-w / 2, 0, z), c='#f0cf9c', mat='wood', n=28, rot=(0, 90, 0)); p.lathe([(0, -.02), (.3, .62), (0, .62)], (-w / 2 - .02, 0, z), c='#3c4252', mat='paint', n=20, rot=(0, 90, 0))
@prop('tube', 3, 6, 1.7)
def _(p, w, d, h):
    p.tube([(0, d / 2 - .1, .16), (0, d / 2 - 1.2, .55), (0, 0, .82), (0, -d / 2 + 2, .95)], [.3, .8, 1.15, 1.2], c='#eef2f5', mat='paint', n=26); p.box(2.7, .5, .3, (0, d / 2 - .3, .02), c='#c9d1d8', mat='metal', r=.08)
    p.tube([(0, .9, .78), (0, -1.1, .9)], [1.19, 1.24], c='#9a5cff', mat='paint', n=26); p.lathe([(1.2, 0), (.95, .5), (.5, .72), (0, .74)], (0, -d / 2 + 2, .95), c='#eef2f5', mat='paint', rot=(90, 0, 0), n=26); p.cyl(.62, .95, (0, -d / 2 + 1.35, .95), c='#7a3ff0', mat='paint', rot=(90, 0, 0), n=18, r2=.5)
@prop('eraser', 6, 3, 1.6)
def _(p, w, d, h):
    p.box(w, d, 1.35, c='#fff4f4', mat='paint', r=.28, seg=4); p.box(w * .6, d + .1, 1.42, (.85, 0, -.02), c='#2f6bd8', mat='paint', r=.12); p.box(w * .6, d * .34, 1.47, (.85, 0, -.02), c='#ffffff', mat='paint', r=.08); p.box(.5, d + .12, 1.44, (-.72, 0, -.02), c='#ffcf4d', mat='paint', r=.08)
@prop('cup', 4, 4, 5.4)
def _(p, w, d, h):
    p.lathe([(0, 0), (1.55, 0), (1.7, .15), (1.86, 2.4), (1.95, 2.55), (1.8, 2.6), (1.66, 2.3), (0, 2.2)], c='#49b6b0', n=40); p.lathe([(1.72, .9), (1.79, .92), (1.83, 1.5), (1.77, 1.52)], c='#fff4dc', n=40)
    for i, (x, y, c, top) in enumerate([(-.8, .3, '#e2543f', '#ff8a1f'), (.1, .6, '#f3c14b', '#2f7bff'), (.9, .1, '#5a7bd8', '#ff4fa0'), (-.2, -.5, '#8c5a34', '#2fc65a'), (.6, -.6, '#d86aa0', '#ffd23d')]):
        a = Vector((x * .8, y * .8, 1.6)); b = a + Vector((x * .55, y * .4, 3.1 + (i % 3) * .4)); p.tube([tuple(a), tuple(b)], .13, c=c, mat='paint', n=10); e = b + (b - a).normalized() * .9; m = b + (b - a).normalized() * .35; p.tube([tuple(b - (b - a).normalized() * .15), tuple(b)], .17, c='brass', mat='metal', n=12); p.tube([tuple(b), tuple(m), tuple(e)], [.17, .24, .03], c=top, mat='plush', n=12)
@prop('tape', 5, 4, 1.7)
def _(p, w, d, h):
    p.lathe([(1.15, 0), (2.35, 0), (2.42, .06), (2.42, 1.3), (2.35, 1.36), (1.15, 1.36), (1.1, 1.3), (1.1, .06), (1.15, 0)], c='#ffd76a', n=48, squash=1.05); p.lathe([(1.08, -.01), (1.32, -.01), (1.32, 1.4), (1.08, 1.4), (1.08, -.01)], c='#b98552', mat='wood', n=40, squash=1.05); p.lathe([(2.43, .25), (2.45, .3), (2.45, 1.05), (2.43, 1.1)], c='#ff8f6b', n=48, squash=1.05)
@prop('sharp', 3, 3, 1.9)
def _(p, w, d, h):
    p.box(2.8, d * .82, 1.5, c='#35b36a', mat='paint', r=.3, seg=4, taper=(.82, .92)); p.box(1.5, d * .5, .1, (.2, -.1, 1.48), c='#dfe6ec', mat='metal', r=.03, rot=(0, 0, 14)); p.cyl(.16, .08, (.2, -.1, 1.57), c='#8f9aa5', mat='metal'); p.cyl(.62, .1, (0, -d * .41, .75), c='#1a2b22', mat='paint', rot=(90, 0, 0)); p.lathe([(.6, 0), (.75, 0), (.75, .1), (.6, .1)], (0, -d * .4, .75), c='#62d391', rot=(90, 0, 0))
@prop('blocks', 4, 5, 3.4)
def _(p, w, d, h):
    def cube(x, y, z, c, letter, yaw=0, s=1.9):
        p.box(s, s, s * .86, (x, y, z), c=c, mat='paint', r=.16, seg=3, rot=(0, 0, yaw)); q = math.radians(yaw)
        if STANDING: return
        text(letter, (x + math.sin(q) * s * .52, y - math.cos(q) * s * .52, z + .3), 1.35, '#fffdf4', yaw=yaw, depth=.05, bevel=.015)
        text(letter, (x, y - .45, z + s * .87), 1.25, '#fffdf4', yaw=yaw, pitch=0, depth=.04, bevel=.012)
    cube(-.98, 1.6, 0, '#f0564a', 'A', 4); cube(1.0, 1.7, 0, '#f7b92f', 'B', -6); cube(-.95, -1.7, 0, '#3f8ff0', 'C', -5); cube(1.0, -1.6, 0, '#45b85c', 'D', 7); cube(.05, -.1, 1.62, '#a05cf0', '*', 12)

@prop('cart', 6, 4, 4.2)
def _(p, w, d, h):
    p.box(5.4, d * .62, 1.7, (0, 0, .5), c='#ff9ebb', mat='paint', r=.25, seg=3); p.box(5.7, d * .7, .22, (0, 0, 2.1), c='#fff6e4', mat='paint', r=.09); p.box(5.42, d * .63, .35, (0, 0, .75), c='#fff6e4', mat='paint', r=.05)
    for x in (-1.9, 1.9): p.cyl(.72, .22, (x, -d * .3, .72), c='#7a4a2c', mat='wood', rot=(90, 0, 0), n=28); p.cyl(.2, .3, (x, -d * .3, .72), c='brass', mat='metal', rot=(90, 0, 0))
    for x in (-2.4, 2.4): p.cyl(.09, 1.7, (x, d * .22, 2.2), c='brass', mat='metal'); p.cyl(.09, 1.4, (x, -d * .26, 2.2), c='brass', mat='metal')
    for i in range(8): x = -2.62 + i * .75; p.box(.74, d * .74, .16, (x, 0, 3.66), c='#fff6e4' if i % 2 else '#ff5c7d', mat='cloth', r=.05, rot=(12, 0, 0)); p.ball((.37, .12, .3), (x, -d * .37, 3.16), c='#fff6e4' if i % 2 else '#ff5c7d', mat='cloth')
    for i, c in enumerate(['#fff1c9', '#b7e4c7', '#ffb3c6', '#c9b1ff']): p.ball((.5, .5, .4), (-1.8 + i * 1.2, -.25, 2.42), c=c, mat='plush')
@prop('candy', 12, 2, 1.7)
def _(p, w, d, h):
    n = 22; r = .84
    for i in range(n): x0 = -w / 2 + .85 + i * (w - 1.7) / n; p.tube([(x0, 0, .86), (x0 + (w - 1.7) / n + .02, 0, .86)], r, c=['#ff4d6d', '#fff8ef', '#fff8ef', '#57c785'][i % 4] if i % 4 else '#ff4d6d', mat='paint', n=26, smooth=0, caps=i in (0, n - 1))
    for s in (-1, 1): p.ball((.5, .95, .95), (s * (w / 2 - .7), 0, .86), c='#ffd23f'); [p.box(.5, .24, .5, (s * (w / 2 - .22), y, .62), c='#ffd23f', mat='cloth', r=.1) for y in (-.5, 0, .5)]
@prop('donut', 5, 5, 1.8)
def _(p, w, d, h):
    ring = lambda R, r, z, c, mat, sq=1: p.lathe([(R + r * math.cos(a), z + r * .78 * math.sin(a)) for a in [math.tau * i / 22 for i in range(23)]], c=c, mat=mat, n=56, squash=1.22)
    ring(1.52, .98, .78, '#e0a05a', 'cloth'); p.lathe([(1.52 + 1.02 * math.cos(a), .84 + .82 * math.sin(a)) for a in [math.pi * i / 16 for i in range(17)]], c='#ff8fc0', n=56, squash=1.22); 
    for i in range(11): a = i * math.tau / 11; R = 2.5; p.ball((.3, .3, .34), (math.cos(a) * R, math.sin(a) * R * 1.22, .74 - (i % 3) * .06), c='#ff8fc0')
    def place(i): a = i * 2.399; R = 1.52 + math.sin(i * 1.7) * .62; return (math.cos(a) * R, math.sin(a) * R * 1.22, .86 + math.sqrt(max(0, 1 - ((R - 1.52) / 1.02) ** 2)) * .8), (0, i * 47)
    sprinkles(p, 40, place, SWEETS)
@prop('planter', 5, 4, 2.4)
def _(p, w, d, h):
    p.slab(4.8, d * .95, .8, c='#fff0dc', mat='paint', rc=.7, r=.12); p.slab(4.3, d * .84, .15, (0, 0, .76), c='#8a5a3c', mat='cloth', rc=.6)
    for i in range(15): a = i * 2.4; R = math.sqrt(i / 15) * 1.8; x, y = math.cos(a) * R, math.sin(a) * R * 1.05; p.blob(.5, (x, y, 1.1), c=['#4fae5a', '#6cc46a', '#3d9450'][i % 3], sub=3); p.ball((.3, .3, .22), (x + .12, y - .2, 1.62 + (i % 3) * .1), c=['#ff6f91', '#ffd23f', '#fff6e4', '#b388ff'][i % 4], mat='plush')
@prop('popcorn', 4, 4, 3.2)
def _(p, w, d, h):
    for i in range(8): p.box(.45, d * .74, 2.1, (-1.575 + i * .45, 0, 0), c='#fff8ef' if i % 2 else '#f2455c', mat='paint', r=.04, taper=(1, 1.08))
    for i in range(46): a = i * 2.4; R = math.sqrt(i / 46) * 1.75; p.blob(.34, (math.cos(a) * R, math.sin(a) * R * 1.05, 2.25 + (1 - i / 46) * .72), c=['#fff3cf', '#ffe59a', '#fffaf0'][i % 3], mat='plush', sub=2, amp=.3, freq=4)
@prop('bench', 7, 2, 2)
def _(p, w, d, h):
    for y, z in ((-.7, .95), (-.2, .97), (.3, .97)): p.box(6.8, .42, .16, (0, y, z), c='#7fd1c7', mat='wood', r=.05)
    for z in (1.35, 1.78): p.box(6.8, .16, .34, (0, .82, z), c='#7fd1c7', mat='wood', r=.05)
    for x in (-2.8, 0, 2.8): p.box(.2, 1.9, .95, (x, 0, 0), c='#fff0dc', mat='paint', r=.06); p.box(.2, .18, 1.2, (x, .92, .9), c='#fff0dc', mat='paint', r=.05)
@prop('lolly', 2, 2, 4.4)
def _(p, w, d, h):
    p.cyl(.9, .35, c='#fff0dc', mat='paint'); p.cyl(.13, 2.6, (0, 0, .3), c='#fffaf0', mat='paint')
    for k in range(5): p.lathe([(0, 0), (1.12 - k * .22, 0), (1.12 - k * .22, .3 + k * .035), (0, .3 + k * .035)], (0, .15 - k * .001, 3.25), c=['#ff4d6d', '#fff8ef', '#4cc9f0', '#fff8ef', '#ffd23f'][k], mat='paint', rot=(90, 0, 0), n=40)
    for s in (-1, 1): p.ball((.34, .16, .2), (s * .3, -.12, 2.1), c='#ffd23f', mat='cloth')
@prop('cone', 3, 3, 2.6)
def _(p, w, d, h):
    p.ball((1.35, 1.6, .5), (0, -.1, .1), c='#ffe1ec', mat='paint', n=28); p.ball((1.15, 1.3, 1.05), (0, 0, .8), c='#ffb3cd', mat='plush', n=28); p.lathe([(1.02, 0), (.62, .9), (.05, 1.7), (0, 1.72)], (.1, .1, 1.05), c='#e2a75f', mat='wicker', n=28, rot=(-8, 10, 0)); p.lathe([(1.0, -.05), (1.12, 0), (1.12, .16), (1.0, .2)], (.1, .1, 1.05), c='#c98a45', mat='wicker', n=28, rot=(-8, 10, 0))

@prop('chimney', 3, 3, 3.4)
def _(p, w, d, h):
    p.box(2.5, d * .82, .4, c='#8c97b8', mat='stone', r=.08)
    for r_ in range(6):
        for i in range(4): p.box(.56, d * .72, .38, (-.87 + i * .58 + (r_ % 2) * .0, 0, .4 + r_ * .4), c=['#c96f5a', '#b85c4c', '#d6806a'][(i + r_) % 3], mat='stone', r=.05)
    p.box(2.7, d * .86, .3, (0, 0, 2.8), c='#9ba6c6', mat='stone', r=.08); p.box(1.4, d * .4, .12, (0, 0, 3.08), c='#1c2238', mat='paint', r=.02)
@prop('skylight', 8, 5, 2)
def _(p, w, d, h):
    p.box(7.8, d * .97, .7, c='#6f7fa8', mat='paint', r=.12); D = d * .9
    for s in (-1, 1): p.box(7.3, D * .56, .1, (0, s * D * .235, 1.12), c='#ffdf8a', mat='glow', r=.02, rot=(s * -21, 0, 0))
    for i in range(5): x = -3.65 + i * 1.825; [p.box(.16, D * .57, .2, (x, s * D * .235, 1.1), c='#dfe7fb', mat='paint', r=.04, rot=(s * -21, 0, 0)) for s in (-1, 1)]
    p.box(7.6, .28, .22, (0, 0, 1.72), c='#dfe7fb', mat='paint', r=.06); [p.box(7.5, .24, .25, (0, s * D * .5, .62), c='#dfe7fb', mat='paint', r=.05) for s in (-1, 1)]
@prop('tank', 5, 5, 4.4)
def _(p, w, d, h):
    for x, y in ((-1.4, -1.6), (1.4, -1.6), (-1.4, 1.6), (1.4, 1.6)): p.box(.3, .3, 1.0, (x, y, 0), c='#7a86ab', mat='metal', r=.04)
    p.lathe([(0, .9), (2.15, .9), (2.3, 1.0), (2.3, 3.1), (0, 3.1)], c='#c58a55', mat='wood', n=44, squash=1.12)
    for i in range(22): a = i * math.tau / 22; p.box(.1, .1, 2.15, (math.cos(a) * 2.31, math.sin(a) * 2.31 * 1.12, .95), c='#8d5b34', mat='wood', r=.02, rot=(0, 0, math.degrees(a)))
    for z in (1.3, 2.7): p.lathe([(2.3, 0), (2.4, .03), (2.4, .19), (2.3, .22)], (0, 0, z), c='#dfe7fb', mat='metal', n=44, squash=1.12)
    p.lathe([(0, 0), (2.55, 0), (2.5, .12), (.3, 1.25), (0, 1.3)], (0, 0, 3.1), c='#e0705a', mat='paint', n=44, squash=1.12); p.ball(.2, (0, 0, 4.42), c='brass', mat='metal')
@prop('vent', 6, 3, 2)
def _(p, w, d, h):
    p.box(5.8, d * .92, 1.55, c='#e6ecfa', mat='paint', r=.14)
    for s in (-1, 1):
        p.lathe([(.98, 0), (1.18, 0), (1.18, .14), (.98, .14)], (s * 1.45, 0, 1.52), c='#8fa0cc', mat='metal', n=32); p.cyl(1.0, .04, (s * 1.45, 0, 1.52), c='#27304f', mat='paint', n=32)
        for k in range(5): p.box(.9, .3, .05, (s * 1.45 + math.cos(k * 1.257) * .48, math.sin(k * 1.257) * .48, 1.57), c='#b9c6e8', mat='metal', r=.02, rot=(18, 0, math.degrees(k * 1.257)))
    for i in range(6): p.box(5.0, .06, .09, (0, -d * .465, .25 + i * .2), c='#a9b6da', mat='metal', r=.02)
@prop('boxes', 9, 2, 1.9)
def _(p, w, d, h):
    for i in range(3):
        x = -3 + i * 3; p.box(2.85, d * .9, .9, (x, 0, 0), c='#b9794a', mat='wood', r=.07); p.box(2.5, d * .72, .12, (x, 0, .82), c='#5a3a2a', mat='cloth', r=.03)
        for k in range(8): X = x - 1.0 + (k % 4) * .66; Y = (-.42, .45)[k // 4]; p.blob(.36, (X, Y, 1.12), c=['#58b35e', '#7cc95f', '#3f9a58'][(k + i) % 3], sub=2); (i != 1 or k % 2) and p.ball(.17, (X + .1, Y - .16, 1.42), c=['#ff5a4d', '#ffd23f', '#ff8fc0'][i], mat='paint')
@prop('dish', 4, 4, 3.4)
def _(p, w, d, h):
    p.cyl(1.7, .4, c='#7886ad', mat='stone', n=32); p.cyl(.24, 1.5, (0, 0, .35), c='#dfe7fb', mat='metal'); p.lathe([(0, 0), (.7, .08), (1.35, .4), (1.85, .95), (1.93, .93), (1.4, .3), (.7, -.04), (0, -.1)], (0, .1, 1.8), c='#f3f6ff', mat='paint', n=44, rot=(38, 0, 0)); p.tube([(0, -.02, 1.9), (0, -.85, 2.95)], .06, c='#8fa0cc', mat='metal'); p.ball(.2, (0, -.9, 3.0), c='#ff5a4d', mat='glow')
@prop('hut', 6, 5, 4.2)
def _(p, w, d, h):
    p.box(5.4, d * .84, 3.0, c='#e9d8c4', mat='stone', r=.1); p.box(6.0, d * .96, .35, (0, 0, 3.0), c='#c8584a', mat='paint', r=.12); p.box(5.4, d * .85, .2, (0, 0, 3.34), c='#e88468', mat='paint', r=.08)
    p.box(1.7, .16, 2.3, (-1.1, -d * .42, 0), c='#c8503c', mat='wood', r=.05); p.ball(.1, (-.5, -d * .42 - .14, 1.1), c='brass', mat='metal'); p.box(1.3, .1, 1.1, (1.35, -d * .42, 1.1), c='#ffdf8a', mat='glow', r=.03); [p.box(.1, .14, 1.1, (1.35 + s, -d * .42 - .03, 1.1), c='#fffaf0', mat='paint', r=.02) for s in (-.65, 0, .65)]; p.box(1.5, .5, .12, (-1.1, -d * .47, 2.4), c='#ffcf4d', mat='cloth', r=.04, rot=(18, 0, 0)); p.cyl(.3, 1.0, (1.8, 1, 3.5), c='#8fa0cc', mat='metal')
@prop('pipe', 2, 9, 1.6)
def _(p, w, d, h):
    p.tube([(0, d / 2 - .4, .85), (0, -d / 2 + .5, .85)], .72, c='#9fb2e6', mat='metal', n=28, smooth=0)
    for i in range(6): y = -d / 2 + .7 + i * (d - 1.4) / 5; p.lathe([(.7, 0), (.88, .04), (.88, .26), (.7, .3)], (0, y + .15, .85), c='#dfe7fb', mat='metal', n=28, rot=(90, 0, 0)); p.box(1.7, .3, .35, (0, y, 0), c='#6f7fa8', mat='stone', r=.05)

# ------------------------------------------------------------------ things that move or sit on the floor
@sprite('mover', 420, 300, 7, look=(0, 0, .8), tilt=T)
def _():
    def f(p):
        d = 3 * DEEP; p.box(5, d, 1.0, c='#2b3350', mat='cloth', r=.22, seg=3); p.box(5.05, d * 1.01, .5, (0, 0, .85), c='#ff8a5c', mat='paint', r=.2, seg=3); p.box(3.2, d * .42, .16, (0, 0, 1.3), c='#fff4dc', mat='paint', r=.06)
        for s in (-1, 1): p.ball((.34, .3, .34), (s * .7, -d * .2, 1.5), c='#ffffff'); p.ball((.17, .15, .19), (s * .7, -d * .2 - .2, 1.6), c='#20263c')
        for s in (-1, 1): p.tube([(s * 1.4, d * .1, 1.35), (s * 1.0, d * .1, 1.75), (0, d * .1, 1.9)] if s < 0 else [(0, d * .1, 1.9), (1.0, d * .1, 1.75), (1.4, d * .1, 1.35)], .12, c='#fff4dc', mat='paint')
    make(f)
@sprite('pad', 250, 250, 3.55, look=(0, 0, .2), tilt=T)
def _():
    def f(p):
        p.lathe([(0, 0), (1.45, 0), (1.5, .1), (1.5, .3), (1.28, .42), (1.2, .34), (0, .3)], c='#ffcf4d', n=48, squash=DEEP); p.lathe([(0, .33), (1.18, .35), (0, .42)], c='#3a4a9c', mat='cloth', n=48, squash=DEEP)
        for k in range(12): a = k * math.tau / 12; p.ball(.09, (math.cos(a) * 1.4, math.sin(a) * 1.4 * DEEP, .42), c='#ff5c7d', mat='glow')
        p.lathe([(.5, .4), (.62, .44), (.62, .46), (.5, .46)], c='#ffffff', n=40, squash=DEEP)
    make(f)
for team, (c, dark) in TEAM.items():
    def base(c=c, dark=dark):
        def f(p):
            p.lathe([(0, 0), (2.0, 0), (2.1, .06), (2.1, .16), (1.9, .24), (0, .24)], c='#fff6e4', n=60, squash=DEEP); p.lathe([(0, .24), (1.7, .24), (1.66, .32), (0, .32)], c=c, mat='paint', n=60, squash=DEEP); p.lathe([(0, .32), (.9, .32), (.88, .37), (0, .37)], c='#fffaf0', n=44, squash=DEEP)
            for k in range(8): a = (k + .5) * math.tau / 8; p.ball((.2, .2, .16), (math.cos(a) * 1.94, math.sin(a) * 1.94 * DEEP, .26), c=c, mat='paint')
            p.prism([(math.cos(i * math.pi / 5 + math.pi / 2) * (.62 if i % 2 == 0 else .27), math.sin(i * math.pi / 5 + math.pi / 2) * (.62 if i % 2 == 0 else .27) * DEEP) for i in range(10)], .06, (0, 0, .37), c=c, mat='paint')
        make(f)
    sprite(f'base-{team}', 320, 330, 5.12, look=(0, 0, .1), tilt=T)(base)

# ------------------------------------------------------------------ living ink: small blots and the monster
INKY = ('#4b2a86', '#2b1259', '#7a4fd0')
def eyes(p, x, y, z, s, look=(0, -.1), angry=0, c='#ffffff'):
    for k in (-1, 1):
        p.ball((s, s * .7, s * 1.2), (k * x, y, z), c=c); p.ball((s * .5, s * .4, s * .66), (k * x + look[0] * s, y - s * .5, z + look[1] * s), c='#1a0d30'); p.ball(s * .18, (k * x + s * .2, y - s * .85, z + s * .3), c='#ffffff')
        if angry: p.box(s * 2.1, s * .5, s * .42, (k * x, y - s * .55, z + s * .82), c=INKY[1], mat='paint', r=.05, rot=(0, -k * angry, 0))
def blot(k, big):
    q = math.tau * k / 4; s = 1 + math.sin(q) * .09; r = 1.35 if big else 1
    def f(p):
        a, b, c = (INKY if not big else ('#2f6a5c', '#123b36', '#5fc0a0')); w = r * (2 - s) ; p.ball((.98 * w, .98 * w, .2), (0, 0, .1), c=b, n=44)
        p.lathe([(0, 0), (.8 * w, 0), (.92 * w, .18), (.8 * w, .62 * s * r), (.5 * w, 1.02 * s * r), (.18 * w, 1.24 * s * r), (.03, 1.5 * s * r), (0, 1.52 * s * r)], c=a, n=36, smooth=4)
        for i in range(6): t = i * math.tau / 6 + q * .15; p.ball((.26 * r, .26 * r, .14), (math.cos(t) * .98 * w, math.sin(t) * .98 * w, .08), c=a)
        p.ball((.16 * r, .1, .1 * r), (-.34 * w, -.52 * w, .9 * s * r), c=c); eyes(p, .3 * r, -.62 * w, .56 * s * r, .2 * r, (math.sin(q) * .25, 0), 14 if big else 0); p.tube([(-.15 * r, -.86 * w, .26 * r), (0, -.9 * w, .2 * r), (.15 * r, -.86 * w, .26 * r)], .035 * r, c='#1a0d30', mat='paint')
    make(f)
for k in range(4): sprite(f'blot-{k}', 200, 200, 2.8, look=(0, 0, .6), tilt=T)(lambda k=k: blot(k, False)); sprite(f'clot-{k}', 260, 260, 3.8, look=(0, 0, .8), tilt=T)(lambda k=k: blot(k, True))
def king(pose, k, level):
    """The ink monster: a crowned octopus of living ink. pose: idle, up (arms raised), open (mouth open), air."""
    q = math.tau * k / 4; b = math.sin(q) * .06; a, dark, light = INKY if level == 1 else ('#8a1f3f', '#4a0c22', '#e0587a'); lift = .5 if pose == 'air' else 0
    def f(p):
        w = 1.62 * (1 - b) * (.9 if pose == 'air' else 1); h = (2.75 + b * 4) * (1.12 if pose == 'air' else 1)
        p.lathe([(0, .1), (w * .72, .12), (w * .95, .5), (w * 1.02, h * .42), (w * .92, h * .68), (w * .6, h * .9), (w * .2, h), (0, h * 1.01)], (0, .15, lift), c=a, n=52, smooth=4)
        for i in range(7): t = i * 2.4; p.ball((.2 + (i % 3) * .07, .12, .17 + (i % 2) * .07), (math.cos(t) * w * .72, .15 - w * .66 + (i % 3) * .06, lift + h * (.62 + .1 * math.sin(i * 2)) + (i % 3) * .15 - .1), c=light) if i in (0, 3, 5) else None
        for i in range(8):
            t = -math.pi / 2 + (.13 + .74 * i / 7 + .0) * math.tau; s = 1 if math.cos(t) > 0 else -1; wave = math.sin(q + i * 1.3) * .16; front = math.sin(t) < 0
            if pose == 'up' and i in (0, 2, 5, 7): pts = [(math.cos(t) * 1.2, math.sin(t) * 1.1, .7), (math.cos(t) * 2.1, math.sin(t) * 1.5, 1.5), (math.cos(t) * 2.5, math.sin(t) * 1.6, 2.6 + wave), (math.cos(t) * 2.2, math.sin(t) * 1.4 - .3, 3.5 + wave), (math.cos(t) * 1.75, math.sin(t) * 1.2 - .6, 3.6)]
            elif pose == 'air': pts = [(math.cos(t) * 1.0, math.sin(t) * .9, .9), (math.cos(t) * 1.5, math.sin(t) * 1.3, .5), (math.cos(t) * 1.6, math.sin(t) * 1.4, -.05 + wave), (math.cos(t) * 1.3, math.sin(t) * 1.1, -.4), (math.cos(t) * 1.5, math.sin(t) * 1.3, -.6)]
            else: pts = [(math.cos(t) * 1.15, math.sin(t) * 1.15, .55), (math.cos(t) * 1.9, math.sin(t) * 1.9, .42 + abs(wave)), (math.cos(t + wave) * 2.5, math.sin(t + wave) * 2.6, .26), (math.cos(t + wave * 2) * 2.95, math.sin(t + wave * 2) * 3.0, .24), (math.cos(t + wave * 3 + .12) * 3.1, math.sin(t + wave * 3 + .12) * 3.2, .55)]
            p.tube(pts, [.44, .38, .29, .2, .07], c=a if i % 2 else dark, mat='paint', n=16)
            for m in range(3): u = Vector(pts[1]).lerp(Vector(pts[3]), m / 2.4); p.ball((.13 - m * .02,) * 3, (u.x, u.y - .24, u.z + .1), c=light)
        eyes(p, .6, .15 - w * .88, lift + h * .56, .37, (0, -.15), 20 if pose != 'idle' or level > 1 else 12, '#fff3b0' if level == 1 else '#ffd0d0')
        if pose == 'open': p.ball((.55, .22, .5), (0, .1 - w * .98, lift + h * .3), c='#1a0512'); p.ball((.32, .12, .16), (0, .02 - w * 1.05, lift + h * .21), c='#ff6f91'); [p.lathe([(.09, 0), (0, -.2)], (s, -.02 - w * 1.0, lift + h * .42), c='#fffaf0') for s in (-.24, .24)]
        else: p.tube([(-.34, -.02 - w * .98, lift + h * .33), (-.12, -.06 - w * 1.0, lift + h * .29), (.12, -.06 - w * 1.0, lift + h * .29), (.34, -.02 - w * .98, lift + h * .33)], .06, c='#1a0512', mat='paint')
        z = lift + h * .93; p.lathe([(.62, 0), (.76, .02), (.8, .3), (.72, .32), (.64, .1)], (0, .15, z), c='gold', mat='metal', n=40)
        for i in range(7): t = i * math.tau / 7 + .2; p.lathe([(.2, 0), (.13, .28), (0, .52)], (math.cos(t) * .74, .15 + math.sin(t) * .74, z + .24), c='gold', mat='metal', n=10); p.ball(.09, (math.cos(t) * .74, .15 + math.sin(t) * .74, z + .78), c='#ff5c7d' if i % 2 else '#4cc9f0', mat='glow')
    make(f)
for level in (1, 2):
    for pose, n in (('idle', 4), ('up', 2), ('open', 2), ('air', 1)):
        for k in range(n): sprite(f'king{level}-{pose}-{k}', 460, 400, 7.4, look=(0, 0, 1.35), tilt=T)(lambda pose=pose, k=k, level=level: king(pose, k, level))

# ------------------------------------------------------------------ pictures for buttons, upgrade cards and things to pick up
def ui(name, **o): return lambda fn: sprite('ui-' + name, 180, 180, 2.6, look=(0, 0, 0), tilt=o.get('tilt', 16), yaw=o.get('yaw', 0), samples=64)(lambda: make(fn))
C1, C2 = '#ff8a1f', '#2f7bff'
def drop(p, at, s, c, mat='paint'): p.lathe([(0, -.5 * s), (.3 * s, -.42 * s), (.43 * s, -.12 * s), (.3 * s, .22 * s), (.1 * s, .55 * s), (0, .72 * s)], at, c=c, mat=mat, n=30, smooth=4)
def star5(p, at, s, c, h=.3, rot=(90, 0, 0)): p.prism([(math.cos(i * math.pi / 5 + math.pi / 2) * s * (1 if i % 2 == 0 else .46), math.sin(i * math.pi / 5 + math.pi / 2) * s * (1 if i % 2 == 0 else .46)) for i in range(10)], h, at, c=c, mat='paint', r=.08, seg=3, rot=rot)
@ui('tank')
def _(p): p.lathe([(0, -.95), (.55, -.95), (.68, -.82), (.7, 0), (.68, .55), (.42, .78), (.24, .84), (0, .84)], c=C1, mat='paint', n=36); [p.lathe([(.68, -.08), (.76, -.06), (.76, .06), (.68, .08)], (0, 0, z), c='#fdf6e6', n=36) for z in (-.6, .3)]; p.cyl(.26, .22, (0, 0, .82), c='brass', mat='metal'); p.ball((.1, .05, .34), (-.4, -.56, .0), c='#ffffff', mat='glow')
@ui('star')
def _(p): star5(p, (0, .15, 0), 1.08, '#ffc31f', .34); star5(p, (0, -.16, 0), .62, '#ffe27a', .06)
@ui('rain')
def _(p):
    for x, y, z, r in ((-.55, 0, .35, .5), (.0, -.05, .58, .62), (.58, 0, .32, .5), (.1, -.2, .22, .5)): p.ball(r, (x, y, z), c='#7fb4ff', mat='plush', n=28)
    for x, z in ((-.62, -.42), (-.1, -.62), (.45, -.4), (.15, -.98), (-.42, -.98)): drop(p, (x, -.2, z), .42, C2)
@ui('ball')
def _(p):
    p.ball(1.0, c='#ff4fa0', n=44, stripe=(2, -1, .34, '#ffd23d')); p.ball((.2, .1, .26), (-.42, -.84, .38), c='#ffffff', mat='glow'); [p.ball((.24, .24, .1), (x, -.1, -1.02), c='#ff4fa0') for x in (-.8, .85)]
@ui('burst')
def _(p):
    p.ball((1.05, 1.05, .16), (0, 0, -.92), c=C2)
    for i in range(7): a = (i - 3) * .36; p.tube([(math.sin(a) * .16, 0, -.8), (math.sin(a) * .5, -.05, .1), (math.sin(a) * 1.05, -.1, .5 - abs(a) * .3)], [.22, .17, .06], c=C2 if i % 2 else '#6fb0ff', n=14); drop(p, (math.sin(a) * 1.05, -.12, .78 - abs(a) * .45), .3, C2)
@ui('wide')
def _(p): p.cyl(.24, .9, (0, .1, -.95), c='#fdf6e6', mat='paint'); p.lathe([(.24, 0), (.36, .1), (1.02, .72), (1.08, .8), (.98, .84), (.3, .22), (0, .2)], (0, .1, -.12), c=C1, n=40); [drop(p, (x, -.1, .92 - abs(x) * .1), .3, C1) for x in (-.62, 0, .62)]
@ui('reach')
def _(p): p.tube([(-1.0, 0, -.7), (.62, 0, .52)], .21, c='#fdf6e6', mat='paint', n=22, smooth=0); [p.tube([(-1 + 1.62 * t, 0, -.7 + 1.22 * t), (-1 + 1.62 * (t + .07), 0, -.7 + 1.22 * (t + .07))], .27, c='brass', mat='metal', n=22, smooth=0) for t in (.1, .5, .9)]; drop(p, (.98, -.05, .8), .5, C2)
@ui('save')
def _(p): p.tube([(-1.05, 0, -.45), (1.05, 0, -.45)], .28, c='#c9d3dd', mat='metal', n=24, smooth=0); p.cyl(.15, .7, (0, 0, -.3), c='brass', mat='metal'); [p.tube([(math.cos(i * math.tau / 3) * .12, math.sin(i * math.tau / 3) * .1, .42), (math.cos(i * math.tau / 3) * .7, math.sin(i * math.tau / 3) * .6, .46)], .13, c='#f0564a', mat='paint', n=12) for i in range(3)]; p.ball(.2, (0, 0, .46), c='brass', mat='metal'); drop(p, (.1, -.35, -1.0), .32, C1)
@ui('shoes')
def _(p):
    for s, y in ((-.42, .3), (.36, -.25)): p.tube([(s - .55, y, -.62), (s + .05, y, -.62), (s + .55, y, -.66)], [.16, .18, .15], c='#fffaf0', n=18); p.ball((.42, .3, .34), (s + .3, y, -.38), c=C1, n=24); p.lathe([(.3, 0), (.32, .4), (.36, .62), (.28, .62), (.2, .1)], (s - .28, y, -.52), c=C1, n=26); p.ball((.16, .1, .12), (s + .3, y - .27, -.28), c='#fffaf0'); [p.tube([(s - .62, y, z), (s - 1.0 + z * .2, y, z + .05)], .045, c='#8fd0ff', mat='glow') for z in (-.4, -.1)]
    star5(p, (.35, -.4, .55), .4, '#ffc31f', .16)
@ui('coat')
def _(p): p.lathe([(.98, -.95), (1.02, -.88), (.62, .35), (.4, .5), (.3, .4), (0, .3)], c='#ffd23d', n=40, squash=.7); p.ball((.5, .42, .5), (0, .05, .62), c='#ffd23d', n=28); p.ball((.34, .2, .36), (0, -.26, .6), c='#7a4a2c', n=24); [p.ball(.075, (0, -.52 - z * .16, -z), c='#c24a00') for z in (.0, .35, .7)]; [p.tube([(s * .55, 0, .25), (s * .98, -.1, -.4)], [.24, .2], c='#ffc31f', n=18) for s in (-1, 1)]
@ui('quick')
def _(p): p.prism([(-.2, 1.05), (.55, 1.05), (.18, .25), (.72, .25), (-.42, -1.1), (-.1, -.12), (-.62, -.12)], .36, (0, .18, 0), c='#ffc31f', mat='paint', r=.07, seg=3, rot=(90, 0, 0)); [drop(p, (x, -.1, z), .3, C1) for x, z in ((-.85, .5), (.92, -.45))]
@ui('battery')
def _(p): p.lathe([(0, -.95), (.6, -.95), (.66, -.88), (.66, .7), (.6, .78), (0, .78)], c='#3a4a9c', n=36); p.cyl(.26, .2, (0, 0, .76), c='brass', mat='metal'); p.lathe([(.66, -.12), (.72, -.1), (.72, .1), (.66, .12)], (0, 0, .5), c='brass', mat='metal', n=36); star5(p, (0, -.6, -.2), .52, '#ffc31f', .14)
@ui('trail')
def _(p):
    for x, z, s in ((-.42, -.45, 1), (.45, .42, .92)): p.ball((.34 * s, .12, .32 * s), (x, 0, z), c=C2, n=24); [p.ball((.15 * s, .1, .17 * s), (x + dx * s, -.02, z + dz * s), c=C2, n=16) for dx, dz in ((-.38, .34), (-.13, .52), (.15, .52), (.4, .33))]
@ui('boom')
def _(p):
    p.ball(.62, c=C1, n=36)
    for i in range(11): a = i * math.tau / 11; r = .98 + (i % 3) * .1; p.tube([(math.cos(a) * .4, 0, math.sin(a) * .4), (math.cos(a) * r, -.05, math.sin(a) * r)], [.24, .09], c=C1, n=12); p.ball(.11 + (i % 2) * .05, (math.cos(a) * r, -.06, math.sin(a) * r), c=C1)
    p.ball((.16, .06, .22), (-.22, -.58, .24), c='#ffffff', mat='glow')
@ui('shield')
def _(p): p.prism([(-.82, .72), (0, 1.02), (.82, .72), (.78, -.1), (.42, -.72), (0, -1.05), (-.42, -.72), (-.78, -.1)], .3, (0, .15, 0), c='#fdf6e6', mat='paint', r=.1, seg=3, rot=(90, 0, 0)); p.prism([(-.6, .54), (0, .76), (.6, .54), (.57, -.06), (.3, -.52), (0, -.78), (-.3, -.52), (-.57, -.06)], .1, (0, -.14, 0), c='#39c5e8', mat='paint', r=.05, rot=(90, 0, 0)); drop(p, (0, -.24, -.05), .72, '#ffffff')
@ui('map')
def _(p): [p.box(.68, .06, 1.5, (x, y, -.75), c=c, mat='paint', r=.02, rot=(0, 0, yw)) for x, y, c, yw in ((-.66, 0, '#ffe9b8', 12), (0, 0, '#fff6e0', -12), (.66, 0, '#ffe9b8', 12))]; p.ball((.26, .06, .26), (.1, -.14, .15), c=C1); p.ball((.2, .06, .2), (-.55, -.1, -.3), c=C2)
for kind, what in (('fast', 'shoe'), ('big', 'nozzle'), ('star', 'star'), ('ink', 'drop')):
    def item(what=what):
        def f(p):
            if what == 'shoe': p.ball((.42, .3, .32), (.14, -.05, -.1), c='#ff5c7d', n=24); p.tube([(-.45, -.05, -.36), (.0, -.05, -.36), (.5, -.05, -.38)], .13, c='#fffaf0', n=16); p.lathe([(.28, 0), (.32, .55), (.24, .55), (.2, .1)], (-.26, -.05, -.24), c='#ff5c7d', n=24)
            if what == 'nozzle': p.cyl(.16, .5, (0, 0, -.6), c='#fdf6e6', mat='paint'); p.lathe([(.16, 0), (.56, .5), (.5, .54), (.16, .16), (0, .14)], (0, 0, -.12), c='#ff8a1f', n=36)
            if what == 'star': star5(p, (0, .1, 0), .66, '#ffc31f', .24)
            if what == 'drop': drop(p, (0, 0, -.08), 1.02, '#8a5cff')
        make(f)
    sprite(f'item-{kind}', 150, 150, 1.9, look=(0, 0, .02), tilt=24)(item)

# ------------------------------------------------------------------ whole arena floors, with the shadows of everything that stands on them
MAPS = json.load(open(os.path.join(HOME, '../../arcade-app/art/ink/maps.json'), encoding='utf8')) if os.path.exists(os.path.join(HOME, '../../arcade-app/art/ink/maps.json')) else {}
AREA = [96, 60]                # the arena being drawn; smaller ones have their own floor
def at(x, y): return (x - AREA[0] / 2, (AREA[1] / 2 - y) * DEEP)
def stand(id):
    """Everything on the arena, there only to throw its shadow."""
    before = set(bpy.data.objects); STANDING.append(id)
    for thing in MAPS[id]['props']:
        fn, w, d, h = PROP[thing['kind']]; x, y = at(thing['x'] + thing['w'] / 2, thing['y'] + thing['h'] / 2); make(lambda p: fn(p, w, d * DEEP, h), (x, y, 0))
    STANDING.clear()
    for o in set(bpy.data.objects) - before: o.visible_camera = False
def plate(p, x, y, w, h, z, c, rc=.2, mat='paint', thick=.05, rot=0, **k): X, Y = at(x + w / 2, y + h / 2); p.slab(w, h * DEEP, thick, (X, Y, z), rc, c, mat, r=.02, rot=(0, 0, rot), cuts=False, **k)
def disc(p, x, y, r0, r1, z, c, mat='paint', n=90): X, Y = at(x, y); p.lathe([(r0, z), (r0, z + .03), (r1, z + .03), (r1, z)] if r0 else [(0, z + .03), (r1, z + .03), (r1, z)], (X, Y, 0), c=c, mat=mat, n=n, squash=DEEP)
def stud(f):
    def draw(id): AREA[:] = [MAPS[id]['w'], MAPS[id]['h']]; make(lambda p: f(p, id, *AREA)); stand(id)
    def deco(kind):
        for id in MAPS:
            if id.split('-')[0] == kind: sprite('floor-' + id, MAPS[id]['w'] * 30, MAPS[id]['h'] * 30, MAPS[id]['w'], look=(0, 0, 0), tilt=T, sun=3.1, strength=.9, samples=96)(lambda id=id: draw(id))
        return f
    return deco
def studio(p, id, W, H):
    k = W / 96                 # drawn for the largest arena; papers and mat shrink with it
    def plate(p, x, y, w, h, z, c, rc=.2, **o): globals()['plate'](p, x * k, y * k, w * k, h * k, z, c, rc, **o)
    for i in range(13): p.box(W + 1, H / 12 * DEEP - .06, .3, (0, (i - 6) * H / 12 * DEEP, -.3), c=['#dcb183', '#d3a676', '#e2ba8d'][i % 3], mat='wood', r=.05, grain='x')
    for x, y, w, h, r in ((2, 2, 27, 18, 0), (67, 2, 27, 18, 0), (2, 40, 27, 18, 0), (67, 40, 27, 18, 0), (33, 1.5, 30, 14, 0), (33, 44.5, 30, 14, 0), (2, 22, 13, 16, 0), (81, 22, 13, 16, 0)): plate(p, x, y, w, h, 0, '#fdf8ec', .4)
    for x, y, w, h in ((2, 2, 27, 18), (67, 2, 27, 18), (2, 40, 27, 18), (67, 40, 27, 18)):
        for i in range(1, 9): plate(p, x + .6, y + i * 2, w - 1.2, .07, .05, '#c9dcf0', 0, thick=.01)
        plate(p, x + 2.6, y + .4, .08, h - .8, .05, '#f3b8b8', 0, thick=.01)
    for x, y in ((33, 1.5), (33, 44.5)):
        for i in range(1, 15): plate(p, x + i * 2, y + .5, .06, 13, .05, '#d5e8d4', 0, thick=.01)
        for i in range(1, 7): plate(p, x + .5, y + i * 2, 29, .06, .05, '#d5e8d4', 0, thick=.01)
    plate(p, 22, 17.5, 52, 25, .02, '#cbc4dc', 1.2, thick=.1); plate(p, 23, 18.5, 50, 23, .12, '#dcd6e8', .8, thick=.02)
    for i in range(24): plate(p, 24 + i * 2.08, 18.8, .05, 22.4, .14, '#c6bedb', 0, thick=.008)
    for i in range(11): plate(p, 23.4, 20 + i * 2.05, 49.2, .05, .14, '#c6bedb', 0, thick=.008)
    for r, c in ((9.2, '#ffffff'), (5.2, '#ffffff')): disc(p, W / 2, H / 2, r * k - .18, r * k, .14, c)
    for x, a, b in MAPS[id]['movers']:
        a, b = min(a, b) - 2.6, max(a, b) + 2.6; n = int((b - a - 1) / 2.2); globals()['plate'](p, x - 2.6, a, 5.2, b - a, .16, '#ffe08a', .5, thick=.03)
        for i in range(n): globals()['plate'](p, x - 2.2, a + 1 + i * (b - a - 2) / n, 4.4, .5, .19, '#fff4cc', .1, thick=.01)
    for x, y, r in ((28.5, 1.4, -20), (66, 1.6, 24), (28.5, 57.6, 18), (66, 57.4, -22), (1.8, 20.6, 40), (93, 20.6, -40)): plate(p, x, y, 2.6, .9, .06, '#8fc6ff', .05, thick=.02, rot=r)
stud(studio)('studio')
def park(p, id, W, H):
    nx, ny = round(W / 3), round(H / 3); tx, ty = W / nx, H / ny; k = W / 96; cx, cy = W / 2, H / 2
    p.box(W + 1, (H + 1) * DEEP, .3, (0, 0, -.32), c='#f3c9b4', mat='stone', r=.02, cuts=False)
    for j in range(ny):
        for i in range(nx):
            c = ['#fff1e0', '#ffe3d6'][(i + j) % 2]
            if (i % 8, j % 6) in ((3, 2), (6, 5)): c = '#ffd3e2'
            if (i % 8, j % 6) in ((1, 4), (7, 1)): c = '#d8f3ea'
            plate(p, i * tx + .06, j * ty + .06, tx - .12, ty - .12, 0, c, .35, mat='stone', thick=.06)
    disc(p, cx, cy, 0, 12.4 * k, .06, '#fff8ec'); disc(p, cx, cy, 12.4 * k - .7, 12.4 * k, .09, '#ff9ebb'); disc(p, cx, cy, 7.8 * k - .6, 7.8 * k, .09, '#8fdccf')
    for i in range(16): a = i * math.tau / 16; disc(p, cx + math.cos(a) * 9.7 * k, cy + math.sin(a) * 9.7 * k, 0, .75 * k, .09, SWEETS[i % 6])
    for x, y, w, h, dx, dy in MAPS[id]['belts']: plate(p, x - .4, y - .4, w + .8, h + .8, .05, '#e8a7c0', .5, thick=.14); plate(p, x, y, w, h, .19, '#8d7bb8', .2, thick=.02)
stud(park)('park')
def roof(p, id, W, H):
    nx, ny = round(W / 4), round(H / 4); tx, ty = W / nx, H / ny; k = W / 96; cx, cy = W / 2, H / 2
    p.box(W + 1, (H + 1) * DEEP, .3, (0, 0, -.32), c='#686280', mat='stone', r=.02, cuts=False)
    for j in range(ny):
        for i in range(nx): plate(p, i * tx + .05, j * ty + .05, tx - .1, ty - .1, 0, ['#aaa4b8', '#9f99ae', '#b5afc2'][(i * 5 + j * 3) % 3], .12, mat='stone', thick=.06)
    for x, y in [(round(q[0] * k), round(q[1] * H / 60)) for q in ((24, 20), (56, 20), (24, 33), (56, 33))]: plate(p, x + 1, y - 3 if y < cy else y + 3, 14 * k, 7, .05, '#5f4636', .1, thick=.05); [plate(p, x + 1.1, (y - 3 if y < cy else y + 3) + .1 + i * .98, 14 * k - .2, .88, .1, ['#a97f5e', '#9d7354', '#b58a68'][i % 3], .05, mat='wood', thick=.04) for i in range(7)]
    disc(p, cx, cy, 0, 9.6 * k, .06, '#6f6790'); disc(p, cx, cy, 0, 9.0 * k, .1, '#d6cde6'); disc(p, cx, cy, 6.6 * k - .4, 6.6 * k, .14, '#e8b84a')
    for i in range(8): a = i * math.tau / 8; X, Y = at(cx + math.cos(a) * 7.8 * k, cy + math.sin(a) * 7.8 * k); p.prism([(math.cos(k * math.pi / 5) * (.8 if k % 2 == 0 else .36), math.sin(k * math.pi / 5) * (.8 if k % 2 == 0 else .36) * DEEP) for k in range(10)], .04, (X, Y, .13), c='#e8b84a', mat='paint')
    for x in (0, W - 1): plate(p, x, 0, 1, H, .05, '#7d7598', .1, thick=.3)
    for y in (0, H - 1): plate(p, 0, y, W, 1, .05, '#7d7598', .1, thick=.3)
stud(roof)('roof')

# ------------------------------------------------------------------ the rain cloud, one for each team
def cloud(c, dark):
    r, g, b = (int(c[i:i + 2], 16) for i in (1, 3, 5)); pale = '#%02x%02x%02x' % tuple(int(255 - (255 - v) * .42) for v in (r, g, b))
    def draw(p):
        for x, y, z, s in ((-1.25, .1, -.1, .62), (-.62, .2, .32, .78), (.12, .15, .5, .92), (.86, .15, .24, .74), (1.38, .05, -.12, .54), (-.75, -.45, -.12, .62), (.02, -.55, -.08, .74), (.78, -.45, -.16, .6)): p.ball(s, (x, y, z), c=pale, mat='plush', n=36)
        for x, y in ((-.9, -.2), (-.3, -.5), (.35, -.45), (.95, -.15), (.05, .1)): p.ball((.42, .36, .2), (x, y, -.62), c=c, mat='paint', n=28)
        for x in (-.3, .3): p.ball((.09, .05, .13), (x, -1.24 + abs(x) * .05, .02), c='#2a2450', mat='paint')
        p.tube([(-.14, -1.27, -.2), (0, -1.29, -.27), (.14, -1.27, -.2)], .035, c='#2a2450', mat='paint', n=10)
        for x in (-.52, .52): p.ball((.13, .04, .08), (x, -1.14, -.14), c='#ff9fb4', mat='paint')
    return draw
for team, (c, dark) in TEAM.items(): sprite(f'cloud-{team}', 420, 290, 4.3, look=(0, 0, -.05), tilt=T, samples=64)(lambda c=c, dark=dark: make(cloud(c, dark)))
