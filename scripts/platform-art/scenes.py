"""What stands on the stage for each module. A pet leads every picture; the props name the subject."""
from stage import *
SCENES = {}
def scene(name, floor, wall, **cam):
    def deco(fn): SCENES[name] = (fn, floor, wall, cam); return fn
    return deco

def cube(p, x, y, z, s, c, **k): p.box(s, s, s, (x, y, z), c=c, mat='paint', r=s * .13, seg=4, cuts=False, **k)
def letter_block(ch, x, y, z, s, c, ink='white', yaw=0):
    make(lambda p: cube(p, 0, 0, 0, s, c), (x, y, z), yaw)
    a = math.radians(yaw); text(ch, (x + math.sin(a) * s * .5, y - math.cos(a) * s * .5, z + s * .2), s * .82, ink, yaw, depth=.012, bevel=.012)
def pencil(p, at, l=1.3, c='yellow', rot=None, r=.085):
    p.cyl(r, l, at, c=c, mat='paint', n=6, b=.01, rot=rot) if not rot else None
def pencil_at(at, yaw=0, tilt=0, l=1.3, c='yellow', scale=1):
    def f(p):
        p.cyl(.085, l, (0, 0, .24), c=c, mat='paint', n=6, b=.008, grain='z', sharp=20); p.cyl(.03, .16, (0, 0, .09), r2=.085, c='birch', n=14, b=.004); p.cyl(.004, .09, (0, 0, 0), r2=.03, c='black', mat='paint', n=10, b=.001)
        p.cyl(.09, .1, (0, 0, .24 + l), c='grey', mat='metal', n=16, b=.01); p.cyl(.088, .14, (0, 0, .34 + l), c='pink', mat='paint', n=16, b=.04)
        p.transform(Matrix.Rotation(math.radians(tilt), 4, 'Y'))
    make(f, at, yaw, scale)
def book(w, d, h, c, at, yaw=0):
    def f(p):
        p.box(w - .05, d - .07, h - .07, (.02, 0, .035), c='cream', mat='paint', r=.01, cuts=False)
        for z in (0, h - .045): p.box(w, d, .045, (0, 0, z), c=c, mat='cloth', r=.02, cuts=False, jitter=0)
        p.box(.05, d, h, (-w / 2 + .01, 0, 0), c=c, mat='cloth', r=.022, cuts=False, jitter=0)
    make(f, at, yaw)
def plate(p, w, h, at, c, mat='paint', r=.12, t=.06): p.slab(w, h, t, at, rc=r, c=c, mat=mat, r=.02, rot=(90, 0, 0), cuts=False, jitter=0)

@scene('math', '#fbdc9c', '#ffedc6')
def maths(s):
    pet('hamster', (-1.95, -.35, 0), 18, 1.75)
    def abacus(p):
        for x in (-1.25, 1.25): p.box(.16, .3, 2.0, (x, 0, 0), c='oak', r=.05)
        for z in (.08, 1.86): p.box(2.76, .34, .17, (0, 0, z), c='oakl', r=.05)
        for i, (c, n) in enumerate((('coral', 4), ('yellow', 6), ('teal', 3), ('blue', 5))):
            z = .52 + i * .37; p.cyl(.022, 2.5, (-1.25, 0, z), c='brass', mat='metal', n=8, rot=(0, 90, 0))
            for k in range(7): p.ball((.125, .17, .17), ((-1.05 + k * .24) if k < n else (1.05 - (6 - k) * .24), 0, z), c=c, n=18)
    make(abacus, (.75, .75, 0), -6)
    letter_block('7', -.45, -1.05, 0, .74, 'coral', yaw=12); letter_block('+', .5, -1.3, 0, .62, 'cream', 'coral', yaw=-8); letter_block('5', 1.4, -1.1, 0, .74, 'teal', yaw=-14)
    pencil_at((2.55, -.15, .02), 20, 14, 1.35, 'yellow')

@scene('science-lab', '#9fdccb', '#c4ece0')
def lab(s):
    pet('penguin', (-1.9, -.3, 0), 20, 1.8)
    def bench(p): p.slab(4.0, 1.5, .16, (0, 0, .0), rc=.3, c='birch', r=.05)
    make(bench, (.95, .15, 0))
    def flask(p, c, h=.5):
        out = [(0, .02), (.5, .02), (.56, .1), (.5, .3), (.17, .95), (.15, 1.35), (.2, 1.4)]
        p.lathe(out, c='#eefaff', mat='glass', n=40, smooth=3, sharp=180); p.lathe([(0, .06), (.47, .06), (.51, .12), (.46, .3), (.46 - h * .45, .3 + h * .8), (0, .3 + h * .8)], c=c, mat='paint', n=36, sharp=60)
    make(lambda p: flask(p, '#8b6be0', .42), (.15, .1, .16), 0, 1.05)
    def beaker(p):
        p.lathe([(0, .02), (.4, .02), (.44, .07), (.44, 1.0), (.49, 1.06)], c='#eefaff', mat='glass', n=40, sharp=180); p.lathe([(0, .06), (.4, .06), (.41, .3), (0, .3)], c='coral', mat='paint', n=36); p.lathe([(0, .3), (.41, .3), (.41, .52), (0, .52)], c='yellow', mat='paint', n=36); p.lathe([(0, .52), (.41, .52), (.41, .76), (0, .76)], c='#53c3b1', mat='paint', n=36)
    make(beaker, (1.25, -.05, .16))
    def rack(p):
        for z in (.12, .62): p.slab(1.25, .4, .08, (0, 0, z), rc=.06, c='oak')
        for x in (-.58, .58): p.box(.08, .4, .72, (x, 0, 0), c='oakd')
        for x, c, h in ((-.36, '#ff8d79', .5), (0, '#5fa8ea', .66), (.36, '#f7cb4d', .4)):
            p.lathe([(0, .16), (.09, .18), (.12, .28), (.12, 1.1), (.15, 1.13)], (x, 0, 0), c='#f3fbff', mat='glass', n=22, sharp=180); p.lathe([(0, .19), (.075, .21), (.1, .3), (.1, .3 + h), (0, .3 + h)], (x, 0, 0), c=c, mat='paint', n=20)
    make(rack, (2.35, .2, .16), -10)
    for x, z, r in ((.12, 1.95, .1), (.34, 2.25, .15), (-.1, 2.45, .08), (.2, 2.72, .1)): make(lambda p: p.ball(r, (0, 0, 0), c='#b79bff', n=22), (x, .1, z))
    def atom(p):
        p.ball(.2, (0, 0, 0), c='yellow', n=22)
        for a in (0, 60, 120): p.tube([(math.cos(math.radians(t)) * .72, 0, math.sin(math.radians(t)) * .26) for t in range(0, 360, 20)], .026, c='coral', mat='paint', n=8, closed=True, smooth=2, rot=(0, a, 0))
        for a in (20, 80, 140): p.ball(.075, (math.cos(math.radians(a)) * .62, -.05, -math.sin(math.radians(a)) * .62), c='teal', n=14)
    make(atom, (1.95, 1.25, 1.95))

@scene('science-inquiry', '#b9cf97', '#d8e6bd')
def inquiry(s):
    pet('rabbit', (-1.75, -.25, 0), 16, 2.0)
    def camera(p):
        p.box(1.3, .5, .86, (0, 0, 0), c='cream', mat='paint', r=.12, seg=4, cuts=False); p.box(1.32, .52, .4, (0, 0, .2), c='teal', mat='cloth', r=.05, cuts=False); p.box(.44, .4, .18, (0, 0, .82), c='cream', mat='paint', r=.06, cuts=False)
        for r, y, c, m in ((.36, -.24, 'grey', 'metal'), (.31, -.42, 'black', 'paint')): p.cyl(r, .24, (0, y, .44), c=c, mat=m, n=36, rot=(90, 0, 0), b=.03)
        p.ball((.23, .08, .23), (0, -.65, .44), c='#3d6a8f', n=26); p.ball(.045, (-.07, -.73, .52), c='white', n=12); p.cyl(.09, .1, (.42, 0, .84), c='coral', mat='paint', n=18); p.ball(.05, (.48, -.26, .7), c='yellow', n=12)
    def tripod(p):
        for a in (90, 210, 330): p.tube([(0, 0, 1.0), (math.cos(math.radians(a)) * .55, math.sin(math.radians(a)) * .5, 0)], .05, c='oak', n=10, smooth=0)
        p.cyl(.16, .1, (0, 0, .96), c='brass', mat='metal', n=20)
    make(tripod, (.35, .35, 0)); make(camera, (.35, .35, 1.06), -10)
    def pot(p):
        p.lathe([(0, 0), (.36, 0), (.4, .04), (.48, .5), (.54, .52), (.54, .66), (.46, .66), (.44, .58), (0, .58)], c='terra', mat='paint', n=30); p.lathe([(0, .6), (.45, .6)], c='soil', mat='stone', n=26)
        p.tube([(0, 0, .58), (.03, 0, .95), (0, 0, 1.3)], .045, c='leaf', mat='leaf', n=10)
        for y, z, l in ((20, 1.28, .62), (165, 1.28, .62), (95, 1.0, .4), (-60, 1.05, .42)): p.leaf(l, .24, (0, 0, z), c='leafl' if z > 1.1 else 'leaf', yaw=y, pitch=48, droop=80, n=8)
    make(pot, (1.5, .2, 0), 0, 1.05)
    def glass_(p):
        p.tube([(math.cos(math.radians(t)) * .5, 0, math.sin(math.radians(t)) * .5) for t in range(0, 360, 20)], .07, c='brass', mat='metal', n=12, closed=True, smooth=2); p.cyl(.46, .03, (0, .015, 0), c='#e9f8ff', mat='glass', n=36, rot=(90, 0, 0), b=.01); p.cyl(.08, .85, (0, 0, -.56), c='walnut', n=16, rot=(180, 0, 0))
        p.transform(Matrix.Rotation(math.radians(-38), 4, 'Y'))
    make(glass_, (2.15, -1.15, .92), -12, .85)
    piece('bloom-cosmos-white', (-.6, -1.25, 0), 0, .9); piece('bloom-cosmos-yellow', (.75, -1.2, 0), 0, .9)

@scene('online-homework', '#a9d3ee', '#cfe7f7')
def online(s):
    pet('kitten', (-1.95, -.2, 0), 18, 1.8)
    def tablet(p):
        plate(p, 2.5, 1.75, (0, 0, .95), 'navy', r=.2, t=.12); p.slab(2.26, 1.52, .02, (0, -.12, .95), rc=.12, c='#fffaf0', mat='paint', r=.004, rot=(90, 0, 0), cuts=False, jitter=0)
        y = -.15
        for i, c in enumerate(('teal', 'coral', 'yellow')):
            z = 1.38 - i * .43; p.slab(.28, .28, .035, (-.82, y, z), rc=.08, c=c, r=.01, mat='paint', rot=(90, 0, 0), cuts=False, jitter=0); p.slab((1.25, 1.0, 1.15)[i], .13, .03, (-.5 + (1.25, 1.0, 1.15)[i] / 2, y, z), rc=.06, c='#c9d3e2', r=.008, mat='paint', rot=(90, 0, 0), cuts=False, jitter=0)
            if i < 2: p.tube([(-.9, y - .04, z), (-.84, y - .04, z - .06), (-.73, y - .04, z + .08)], .022, c='white', mat='paint', n=8, smooth=0)
        p.transform(Matrix.Rotation(math.radians(-10), 4, 'X'))
    make(tablet, (.75, .55, .05), -7)
    book(1.3, .95, .24, 'coral', (2.55, .2, 0), 14); book(1.15, .85, .2, 'teal', (2.5, .2, .24), -4); piece('fruit-apple', (2.5, .15, .44), 0, 1.0)
    def cup(p): p.lathe([(0, 0), (.3, 0), (.32, .03), (.32, .6), (.28, .6), (.27, .06), (0, .06)], c='cream', mat='paint', n=30)
    make(cup, (-.6, 1.1, 0), 0, 1.2); pencil_at((-.72, 1.1, .1), 0, -9, 1.05, 'yellow'); pencil_at((-.5, 1.15, .1), 0, 12, .95, 'sky'); pencil_at((.0, -1.15, .09), 14, 86, 1.25, 'coral')

@scene('ai-chat', '#c3b6ec', '#e1daf8')
def ai_chat(s):
    pet('star-cat', (-1.95, -.2, 0), 18, 1.85)
    def laptop(p):
        p.slab(2.5, 1.55, .12, (0, -.35, 0), rc=.16, c='cream', mat='paint', r=.04); p.slab(2.1, .72, .03, (0, -.2, .12), rc=.07, c='#cfd6e2', mat='paint', r=.008, cuts=False, jitter=0); p.slab(.7, .3, .02, (0, -.83, .12), rc=.05, c='#dfe4ec', mat='paint', r=.006, cuts=False, jitter=0)
        for j in range(3):
            for i in range(9): p.slab(.17, .15, .04, (-.88 + i * .22, .04 - j * .22, .14), rc=.03, c='white', mat='paint', r=.01, cuts=False, jitter=0)
        plate(p, 2.5, 1.65, (0, .48, .95), 'cream', r=.16, t=.1); p.slab(2.24, 1.4, .02, (0, .38, .95), rc=.1, c='navy', mat='paint', r=.004, rot=(90, 0, 0), cuts=False, jitter=0)
        for i, (w, x, c) in enumerate(((1.1, -.42, 'white'), (.9, .52, 'teal'), (1.3, -.32, 'white'))): p.slab(w, .26, .03, (x, .35, 1.38 - i * .4), rc=.12, c=c, mat='paint', r=.008, rot=(90, 0, 0), cuts=False, jitter=0)
    make(laptop, (.75, .5, 0), -7)
    def bubble(c, dots, side):
        def f(p):
            plate(p, 1.35, .86, (0, 0, .55), c, r=.3, t=.24); p.ball((.15, .11, .15), (side * .42, 0, .1), c=c, n=22); p.ball((.075, .07, .075), (side * .56, 0, -.08), c=c, n=18)
            for i in range(3): p.ball(.085, (-.3 + i * .3, -.25, .55), c=dots, n=18)
        return f
    make(bubble('coral', 'white', -1), (2.5, .1, 1.35), -8, .95); make(bubble('white', 'teal', 1), (-.75, .2, 1.72), 6, .72)
    book(1.05, .8, .2, 'teal', (2.65, -.35, 0), 12); book(.95, .7, .18, 'yellow', (2.62, -.35, .2), -5); pencil_at((-.35, -1.25, .09), 12, 86, 1.2, 'coral')

@scene('homework', '#f6bfa6', '#fbdccb')
def homework(s):
    pet('golden-pup', (-1.9, -.25, 0), 18, 1.85)
    def board(p):
        plate(p, 1.75, 2.35, (0, 0, 1.2), 'oakl', 'wood', r=.14, t=.09); plate(p, 1.5, 1.95, (0, -.1, 1.1), 'white', r=.05, t=.03); p.slab(.7, .22, .14, (0, -.12, 2.24), rc=.08, c='grey', mat='metal', rot=(90, 0, 0), r=.03, cuts=False); p.ball(.09, (0, -.18, 2.4), c='grey', mat='metal', n=16)
        for i in range(4):
            z = 1.75 - i * .4; done = i < 3; p.slab(.25, .25, .03, (-.5, -.125, z), rc=.06, c='teal' if done else '#d9dfe6', mat='paint', rot=(90, 0, 0), r=.01, cuts=False, jitter=0)
            if done: p.tube([(-.57, -.17, z), (-.51, -.17, z - .06), (-.41, -.17, z + .08)], .02, c='white', mat='paint', n=8, smooth=0)
            p.slab((.82, .62, .74, .56)[i], .11, .025, (-.27 + (.82, .62, .74, .56)[i] / 2, -.125, z), rc=.05, c='#c8cdd6', mat='paint', rot=(90, 0, 0), r=.006, cuts=False, jitter=0)
        p.transform(Matrix.Rotation(math.radians(-9), 4, 'X'))
    make(board, (.35, .5, 0), -5)
    def bag(p):
        p.box(1.25, .72, 1.35, (0, 0, 0), c='blue', mat='cloth', r=.26, seg=5, cuts=False); p.box(.95, .25, .62, (0, -.38, .14), c='#5596cf', mat='cloth', r=.11, seg=4, cuts=False); p.box(1.27, .5, .42, (0, -.14, .95), c='#326a9f', mat='cloth', r=.14, seg=4, cuts=False)
        for x in (-.32, .32): p.box(.13, .06, .34, (x, -.42, .68), c='walnut', mat='cloth', r=.02, cuts=False); p.box(.17, .05, .12, (x, -.44, .76), c='brass', mat='metal', r=.02, cuts=False)
        p.tube([(-.2, .1, 1.3), (-.16, .1, 1.58), (.16, .1, 1.58), (.2, .1, 1.3)], .045, c='walnut', mat='cloth', n=10)
    make(bag, (2.3, .1, 0), -14); book(1.0, .75, .2, 'yellow', (1.05, -1.05, 0), 10); book(.9, .68, .17, 'sage', (1.08, -1.05, .2), -6); pencil_at((-.5, -1.3, .09), -10, 86, 1.2, 'coral')

@scene('phonics', '#b8b2ea', '#dad6f7', eye=(-.1, -13, 5.2), look=(-.1, 0, 1.12), lens=62)
def train(s):
    def rails(p):
        for y in (-.42, .42): p.box(9, .07, .08, (0, y, .07), c='grey', mat='metal', r=.02)
        for i in range(17): p.box(.17, 1.25, .07, (-4 + i * .5, 0, 0), c='oakd', r=.02)
    make(rails, (0, .05, 0))
    def wheels(p, xs, r=.24):
        for x in xs:
            for y in (-.5, .5): p.cyl(r, .11, (x, y + .05, r + .13), c='yellow', mat='paint', n=26, rot=(90, 0, 0), b=.03); p.cyl(r * .42, .14, (x, y + .07, r + .13), c='brown', mat='paint', n=18, rot=(90, 0, 0), b=.02)
    def engine(p):
        p.box(1.75, .86, .18, (0, 0, .4), c='navy', mat='paint', r=.06, cuts=False); p.cyl(.4, 1.05, (-.85, 0, .95), c='coral', mat='paint', n=36, rot=(0, 90, 0), b=.06); p.cyl(.42, .08, (-.5, 0, .95), c='brass', mat='metal', n=36, rot=(0, 90, 0)); p.cyl(.42, .08, (-.05, 0, .95), c='brass', mat='metal', n=36, rot=(0, 90, 0)); p.cyl(.28, .06, (-.9, 0, .95), c='cream', mat='paint', n=30, rot=(0, 90, 0))
        p.lathe([(.12, 0), (.12, .35), (.22, .5), (.22, .56), (.1, .56)], (-.58, 0, 1.28), c='navy', mat='paint', n=24); p.ball(.15, (-.12, 0, 1.38), c='brass', mat='metal', n=22)
        p.box(.72, .9, 1.02, (.5, 0, .55), c='red', mat='paint', r=.07, cuts=False); p.slab(.92, 1.1, .12, (.5, 0, 1.55), rc=.18, c='navy', mat='paint'); p.slab(.4, .4, .03, (.5, -.455, 1.15), rc=.1, c='#ffe9b0', mat='glow', rot=(90, 0, 0), cuts=False); wheels(p, (-.55, 0, .55), .27)
        p.prism([(0, -.42), (-.3, -.3), (-.3, .3), (0, .42)], .2, (-.9, 0, .14), c='brass', mat='metal')
    make(engine, (-2.35, .05, 0), 0, 1.12)
    def car(c):
        def f(p): p.box(1.12, .86, .52, (0, 0, .42), c=c, mat='paint', r=.09, cuts=False); p.box(1.2, .94, .1, (0, 0, .9), c='cream', mat='paint', r=.035, cuts=False); wheels(p, (-.32, .32)); p.box(.36, .08, .07, (-.72, 0, .48), c='grey', mat='metal', r=.02)
        return f
    for x, c, ch, k in ((-.4, 'teal', 's', 'yellow'), (1.02, 'yellow', 'u', 'coral'), (2.44, 'sky', 'n', 'cream')): make(car(c), (x, .05, 0)); letter_block(ch, x, .02, .98, .74, k, 'white' if k != 'cream' else 'teal', yaw=0)
    pet('blue-puppy', (-.75, -1.45, 0), 10, 1.15); 
    for x, z, r in ((-2.95, 2.3, .17), (-2.72, 2.58, .22), (-2.38, 2.82, .16)): make(lambda p: p.blob(r, (0, 0, 0), c='white', mat='paint', sub=4, amp=.06), (x, .05, z))

@scene('pet', '#ecc79a', '#f8ecd6')
def room(s):
    pet('star-cat', (-.35, -.75, .06), 8, 1.85)
    piece('life-rug-paw', (-.1, -.55, 0), 0, 1.15); piece('sunny-oak-1', (2.15, .55, 0), -14, 1.05)
    ids = furniture_a.PIECES
    piece('life-planter', (-2.2, 1.35, 0), 8, .95); piece('life-snowglobe', (1.35, -1.3, 0), 0, .8) if 'life-snowglobe' in ids else None
    piece('cloud-loft-1', (-9, 9, 0))
    def ball(p): p.ball(.27, (0, 0, .27), c='coral', n=26); p.tube([(math.cos(math.radians(t)) * .268, math.sin(math.radians(t)) * .268, .27) for t in range(0, 360, 20)], .02, c='cream', mat='paint', n=8, closed=True, smooth=2)
    make(ball, (-1.75, -1.2, 0), 0, 1.1)

@scene('game', '#c3a9e6', '#e3d5f8', eye=(.1, -12.6, 5.2), look=(.1, 0, 1.3), lens=66)
def games(s):
    def step(w, h, top, side):
        def f(p): p.slab(w, 1.15, h, (0, 0, 0), rc=.24, c=side, mat='paint', r=.06, cuts=False); p.slab(w + .1, 1.25, .16, (0, 0, h - .08), rc=.28, c=top, mat='leafy', r=.07, cuts=False)
        return f
    for x, y, w, h, top, side in ((-2.55, .1, 1.2, .5, '#8cc06f', '#e8c89a'), (-1.35, .35, 1.2, .98, '#7db765', '#dfb985'), (-.1, .6, 1.3, 1.46, '#6fae5c', '#d6ab74')): make(step(w, h, top, side), (x, y, 0))
    pet('goat', (-.22, .5, 1.54), 10, 1.35)
    def flag(p): p.cyl(.035, 1.5, (0, 0, 0), c='cream', mat='paint', n=12); p.prism([(0, 0), (.72, -.22), (0, -.46)], .05, (.03, .02, 1.45), c='coral', mat='paint', rot=(90, 0, 0), r=.015); p.ball(.07, (0, 0, 1.52), c='brass', mat='metal', n=14)
    make(flag, (.36, .85, 1.52))
    def cup(p):
        p.lathe([(0, 0), (.42, 0), (.44, .05), (.42, .2), (.3, .24)], c='walnut', mat='wood', n=32); p.lathe([(.2, .24), (.1, .36), (.09, .5), (.2, .62), (.42, .85), (.5, 1.25), (.54, 1.3), (.48, 1.3), (.42, 1.1), (0, .8)], c='gold', mat='metal', n=40, smooth=3, sharp=180)
        for s_ in (-1, 1): p.tube([(s_ * .47, 0, 1.18), (s_ * .78, 0, 1.12), (s_ * .72, 0, .8), (s_ * .36, 0, .74)], .045, c='gold', mat='metal', n=12, smooth=6)
    make(cup, (1.95, -.35, 0), 0, 1.12); text('1', (1.95, -.9, .98), .42, 'coral', depth=.02, bevel=.015)
    def gem(p, c='#58cfd0'): p.lathe([(0, 0), (.3, .42), (.22, .62), (0, .62)], c=c, mat='paint', n=6, sharp=10)
    make(gem, (.75, -1.35, 0), 10, .95); make(lambda p: gem(p, '#ff8fa0'), (-2.45, .0, .58), 24, .7); make(lambda p: gem(p, '#f7cb4d'), (2.95, .7, 0), 0, .9)
    for x, y, c in ((-1.75, -1.4, 'coral'), (-1.35, -1.5, 'yellow')): letter_block('?' if c == 'coral' else 'A', x if c == 'coral' else x + .45, y, 0, .6, c, yaw=10 if c == 'coral' else -8)

@scene('buzzer', '#f3a08c', '#fbd0c3', look=(.2, 0, 1.1))
def buzzer(s):
    pet('seal', (-1.75, -.2, 0), 18, 1.6)
    def big(p):
        p.lathe([(0, 0), (1.05, 0), (1.12, .06), (1.05, .42), (.92, .5), (0, .5)], c='cream', mat='paint', n=48); p.lathe([(.86, .48), (.86, .56), (.78, .62), (.7, .6)], c='brass', mat='metal', n=48); p.lathe([(0, .5), (.72, .5), (.74, .72), (.66, .9), (.45, 1.04), (0, 1.1)], c='red', mat='paint', n=48, smooth=3, sharp=180)
    make(big, (.95, -.1, 0), 0, 1.15)
    for a, l in ((200, .5), (160, .5), (90, .55), (45, .5), (0, .5), (-25, .45)):
        x, z = math.cos(math.radians(a)), math.sin(math.radians(a)); make(lambda p: p.tube([(x * 1.3, 0, 1.05 + z * .6), (x * (1.3 + l * .7), 0, 1.05 + z * (.6 + l * .7))], .055, c='yellow', mat='paint', n=12, smooth=0), (.95, .9, .35)) if z >= 0 else None
    def bell(p): p.lathe([(0, .9), (.12, .9), (.3, .75), (.4, .3), (.56, .1), (.56, .04), (0, .04)], c='gold', mat='metal', n=36, smooth=3, sharp=180); p.ball(.1, (0, 0, .97), c='gold', mat='metal', n=14)
    make(bell, (2.8, .35, 0), 0, 1.0); letter_block('1', -.35, -1.3, 0, .52, 'teal', yaw=10); letter_block('2', 2.5, -1.15, 0, .52, 'yellow', yaw=-14)

@scene('multiplication-checklist', '#f3c777', '#fbe3b2')
def tables(s):
    pet('pig', (-1.95, -.25, 0), 18, 1.6)
    def tray(p):
        p.slab(2.7, 2.1, .16, (0, 0, 0), rc=.25, c='oakl', r=.06)
        for i in range(4):
            for j in range(3): p.ball((.24, .24, .2), (-.93 + i * .62, -.62 + j * .62, .3), c=('coral', 'teal', 'yellow')[j], n=22)
        p.transform(Matrix.Rotation(math.radians(34), 4, 'X'))
    make(tray, (.8, .55, .72), -4)
    letter_block('3', -.35, -1.3, 0, .62, 'coral', yaw=10); text('x', (.42, -1.35, .08), .72, 'white', depth=.08, bevel=.03); letter_block('4', 1.2, -1.35, 0, .62, 'teal', yaw=-6); letter_block('=', 1.95, -1.2, 0, .5, 'cream', 'coral', yaw=-10); letter_block('12', 2.75, -.85, 0, .74, 'blue', yaw=-16)

@scene('whiteboard', '#85c6c1', '#bfe3df')
def board(s):
    pet('panda', (-1.95, -.3, 0), 18, 1.75)
    def easel(p):
        for x in (-1.2, 1.2): p.tube([(x, .1, 2.3), (x * 1.12, 0, 0)], .06, c='oak', n=12, smooth=0)
        p.tube([(0, .2, 2.2), (0, 1.0, 0)], .06, c='oakd', n=12, smooth=0); plate(p, 3.1, 1.95, (0, 0, 1.5), 'oakl', 'wood', r=.12, t=.1); plate(p, 2.86, 1.72, (0, -.1, 1.5), 'white', r=.06, t=.03); p.box(2.6, .22, .07, (0, -.12, .46), c='oak', r=.02)
        y = -.15; p.tube([(-1.1, y, 1.2), (-.75, y, 1.85), (-.4, y, 1.2)], .028, c='coral', mat='paint', n=8, smooth=0); p.tube([(-1.1, y, 1.2), (-.4, y, 1.2)], .028, c='coral', mat='paint', n=8, smooth=0)
        p.tube([(.2 + math.cos(math.radians(t)) * .33, y, 1.6 + math.sin(math.radians(t)) * .33) for t in range(0, 360, 24)], .028, c='blue', mat='paint', n=8, closed=True, smooth=2); p.tube([(.75, y, 1.3), (.95, y, 1.65), (1.1, y, 1.5), (1.3, y, 1.95)], .03, c='teal', mat='paint', n=8, smooth=5); p.tube([(-.4, y, .95), (.0, y, 1.02), (.4, y, .92), (1.1, y, 1.0)], .024, c='yellow', mat='paint', n=8, smooth=5)
        for x, c in ((-.8, 'coral'), (-.35, 'teal'), (.1, 'blue')): p.cyl(.05, .34, (x, -.14, .58), c=c, mat='paint', n=14, rot=(0, 90, 0))
    make(easel, (.95, .5, 0), -7); letter_block('?', 2.75, -.95, 0, .6, 'yellow', yaw=-14); pencil_at((-.4, -1.25, .09), 8, 86, 1.1, 'coral')

@scene('report', '#93bde2', '#c9def1')
def report(s):
    pet('turtle', (-1.95, -.3, 0), 18, 1.6)
    def bars(p):
        p.slab(3.2, 1.0, .16, (0, 0, 0), rc=.2, c='cream', mat='paint')
        for i, (h, c) in enumerate(((.65, 'coral'), (1.05, 'yellow'), (.85, 'sage'), (1.5, 'teal'), (1.95, 'blue'))): p.box(.42, .42, h, (-1.2 + i * .6, .05, .14), c=c, mat='paint', r=.07, seg=4, cuts=False)
        p.tube([(-1.2, -.05, 1.15), (-.6, -.05, 1.5), (0, -.05, 1.35), (.6, -.05, 1.95), (1.2, -.05, 2.42)], .04, c='white', mat='paint', n=10, smooth=0)
        for x, z in ((-1.2, 1.15), (-.6, 1.5), (0, 1.35), (.6, 1.95), (1.2, 2.42)): p.ball(.09, (x, -.05, z), c='white', n=16)
    make(bars, (.8, .35, 0), -6)
    def pie(p):
        for a0, a1, c in ((0, 150, 'coral'), (150, 260, 'yellow'), (260, 360, 'teal')): p.prism([(0, 0)] + [(math.cos(math.radians(a)) * .55, math.sin(math.radians(a)) * .55) for a in range(a0, a1 + 1, 10)], .16, c=c, mat='paint')
        p.transform(Matrix.Rotation(math.radians(20), 4, 'X'))
    make(pie, (2.35, -1.05, .18), 20); pencil_at((-.4, -1.25, .09), 8, 86, 1.1, 'yellow')

@scene('chinese', '#d9b98c', '#f0dfc2')
def chinese(s):
    pet('panda', (-1.9, -.3, 0), 18, 1.75)
    def scroll(p):
        plate(p, 1.7, 1.9, (0, 0, 1.35), 'cream', 'cloth', r=.03, t=.04)
        for z in (.34, 2.34): p.cyl(.09, 2.05, (-1.02, 0, z), c='walnut', n=18, rot=(0, 90, 0))
    make(scroll, (.55, .7, -.24), -5); book(1.3, .95, .26, 'red', (2.35, .1, 0), 12); book(1.15, .85, .22, 'teal', (2.35, .1, .26), -6)
    def ink(p): p.slab(.95, .7, .16, (0, 0, 0), rc=.12, c='black', mat='stone'); p.cyl(.22, .02, (0, .02, .15), c='#22232c', mat='paint', n=24)
    make(ink, (.7, -1.15, 0), 8); make(lambda p: (p.cyl(.05, 1.25, (0, 0, .3), c='oakl', n=12), p.lathe([(0, 0), (.06, .12), (.07, .22), (.05, .32)], c='black', mat='plush', n=14)), (1.35, -1.0, .0), 0); 
    m = bpy.data.fonts.load('C:/Windows/Fonts/msjhbd.ttc'); t = text('學', (.62, .6, .62), 1.15, '#8f2f22', -5, depth=.01, bevel=.004); t.data.font = m
    piece('fruit-orange', (2.35, .1, .5)) if 'fruit-orange' in furniture_a.PIECES else None

@scene('english', '#f2c36f', '#fbe0ae')
def english(s):
    pet('blue', (-1.95, -.25, 0), 18, 1.7)
    letter_block('A', -.2, .1, 0, .95, 'coral', yaw=10); letter_block('B', .95, .25, 0, .95, 'teal', yaw=-4); letter_block('C', .4, .2, .95, .95, 'blue', yaw=6)
    book(1.4, 1.0, .28, 'red', (2.4, .1, 0), -12); book(1.25, .9, .24, 'sage', (2.4, .1, .28), 5); book(1.05, .8, .2, 'yellow', (2.4, .1, .52), -8); pencil_at((.3, -1.25, .09), 8, 86, 1.2, 'yellow')

def cloud(at, s=1, seed=1):
    r = random.Random(seed)
    def f(p):
        for x, z, q in ((-.62, .2, .3), (-.25, .36, .43), (.2, .42, .5), (.62, .24, .35), (.95, .14, .2), (-.95, .12, .19)): p.ball((q, q * .8, q), (x, r.uniform(-.08, .08), z), c='#ffffff', mat='paint', n=28)
        p.ball((1.0, .34, .2), (0, 0, .14), c='#ffffff', mat='paint', n=28)
    make(f, at, 0, s)
def tree_at(at, s=1, c='#6fb35c', trunk='oak'):
    def f(p):
        p.cyl(.1, .62, (0, 0, 0), r2=.075, c=trunk, mat='bark', n=14)
        for x, y, z, r, k in ((0, 0, 1.02, .5, c), (-.3, -.06, .82, .34, c), (.32, -.05, .86, .33, c), (.05, -.22, .8, .34, c), (.05, 0, 1.42, .33, c)): p.ball(r, (x, y, z), c=k, mat='leaf', n=26)
    make(f, at, 0, s)
def flower(at, c, s=1):
    def f(p):
        p.cyl(.02, .22, (0, 0, 0), c='green', mat='paint', n=8)
        for i in range(5): t = math.radians(i * 72); p.ball((.06, .06, .035), (math.cos(t) * .075, math.sin(t) * .075, .24), c=c, n=12)
        p.ball(.05, (0, 0, .26), c='yellow', n=12)
    make(f, at, 0, s)
WHITE, GREEN, BLUE, RAIL = '#fbfaf4', '#a5ddb0', '#62b6e2', '#3f9f7c'
def window(p, x, z, w, h, y=.5):
    p.box(w, .06, h, (x, y, z), c='white', mat='paint', r=.015, cuts=False); n = max(1, round(w / .24)); q = (w - .05) / n
    for i in range(n): p.box(q - .035, .04, h - .08, (x - w / 2 + .025 + q * (i + .5), y - .035, z + .04), c='#8fd0ea', mat='paint', r=.01, cuts=False)
def door(p, x, z, h=.56, y=.5):
    p.box(.36, .06, h + .04, (x, y, z), c='white', mat='paint', r=.015, cuts=False); p.box(.3, .05, h, (x, y - .03, z), c='#3f8fd0', mat='paint', r=.015, cuts=False); p.box(.12, .03, .14, (x, y - .055, z + h * .58), c='#bfe6f5', mat='paint', r=.01, cuts=False); p.ball(.018, (x + .1, y - .07, z + h * .45), c='gold', mat='metal', n=10)
def rails(p, a, b, z, y=0, h=.24):
    for k in range(3): p.cyl(.014, b - a, (a, y, z + h * (k + 1) / 3), c=RAIL, mat='paint', n=8, b=.003, rot=(0, 90, 0))
    n = max(2, round((b - a) / .3))
    for i in range(n + 1): p.cyl(.013, h, (a + (b - a) * i / n, y, z), c=RAIL, mat='paint', n=8, b=.003)
def main_wing(p):
    """Two open corridors behind white columns, the name on the wall above, a plain end block on the right."""
    a, b, e = -1.36, 2.72, 3.78; w, m = b - a, (a + b) / 2
    p.box(e - a, .9, 2.98, ((a + e) / 2, .98, 0), c=WHITE, mat='paint', r=.02, cuts=False)
    p.box(w, .56, .5, (m, .28, 0), c=WHITE, mat='paint', r=.02, cuts=False); p.box(w, .56, .34, (m, .28, 1.16), c=WHITE, mat='paint', r=.02, cuts=False); p.box(w, .56, .84, (m, .28, 2.14), c=WHITE, mat='paint', r=.025, cuts=False)
    p.box(e - b, .62, 2.98, ((b + e) / 2, .28, 0), c=WHITE, mat='paint', r=.03, cuts=False)
    for z in (.5, 1.5):
        rails(p, a + .02, b, z)
        for x in (-.32, .68, 1.7): p.cyl(.085, .68, (x, .1, z), c=WHITE, mat='paint', n=24, b=.01)
    for x in (-.98, .02, 1.04, 2.06): window(p, x, 1.74, .44, .32); door(p, x + .42, 1.5)
    for x in (-.98, 2.28): window(p, x, .74, .5, .32)
    door(p, -.5, .5); door(p, 1.84, .5)
    p.box(w + .16, .2, .1, (m - .02, -.08, 2.12), c=BLUE, mat='paint', r=.02, cuts=False)
    for z in (1.62, 1.8, 1.98): p.box(.84, .1, .06, (3.27, -.06, z), c=BLUE, mat='paint', r=.012, cuts=False)
    p.box(.36, .03, .4, (3.27, -.03, 1.63), c='#3d6f8c', mat='paint', r=.01, cuts=False)
    p.box(.86, .8, .42, (3.32, .7, 2.96), c=WHITE, mat='paint', r=.02, cuts=False); p.box(1.0, .96, .2, (3.32, .66, 3.34), c=GREEN, mat='paint', r=.03, cuts=False)
    for i in range(12): p.cyl(.012, .34, (a + .12 + i * .345, .1, 2.96), c='#9fb2b5', mat='paint', n=6, b=.002)
    for z in (3.12, 3.28): p.cyl(.008, w - .1, (a + .1, .1, z), c='#9fb2b5', mat='paint', n=6, b=.002, rot=(0, 90, 0))
def stair_tower(p):
    """The green frame round the blue stairs."""
    l, o, r = -3.78, -3.12, -1.36; g = r - .5
    p.box(r - l, .5, 3.3, ((l + r) / 2, 1.2, 0), c=WHITE, mat='paint', r=.02, cuts=False); p.box(g - o + .1, .06, 3.2, ((o + g) / 2, .94, 0), c='#3b8fc4', mat='paint', r=.01, cuts=False)
    p.box(o - l, 1.1, 3.42, ((l + o) / 2, .52, 0), c=WHITE, mat='paint', r=.03, cuts=False)
    p.box(r - o + .02, 1.12, .44, ((o + r) / 2, .5, 2.94), c=GREEN, mat='paint', r=.03, cuts=False); p.box(r - g, 1.12, 3.0, ((g + r) / 2, .5, 0), c=GREEN, mat='paint', r=.03, cuts=False)
    for z, drop in ((2.0, .52), (1.02, .5)):
        k = o + .5; p.prism([(o - .06, z), (k, z), (g + .02, z - drop), (g + .02, z - drop + .48), (k, z + .48), (o - .06, z + .48)], .1, (0, .03, 0), c=BLUE, mat='paint', r=.02, rot=(90, 0, 0))
        for h in (.08, .15): p.tube([(o - .04, -.02, z + .48 + h), (k, -.02, z + .48 + h), (g, -.02, z - drop + .48 + h)], .014, c=RAIL, mat='paint', n=8, smooth=0)
        for x, dz in ((o - .02, 0), (o + .24, 0), (k, 0), (k + .24, -drop * .32), (k + .5, -drop * .66)): p.cyl(.012, .17, (x, -.02, z + .46 + dz), c=RAIL, mat='paint', n=6, b=.002)
        p.box(.5, .7, .05, (o + .28, .5, z), c=WHITE, mat='paint', r=.01, cuts=False)
    door(p, o + .16, 1.06, .44, .9); door(p, o + .16, 2.04, .5, .9)
    p.box(.56, .06, .66, (o + .3, .5, .24), c='#2c5f86', mat='paint', r=.02, cuts=False); p.box(.68, .1, .66, (g - .3, .1, 0), c='#e9ecec', mat='paint', r=.02, cuts=False); p.box(.02, .02, .6, (g - .3, .04, .02), c='#b9c4c6', mat='paint', r=.004, cuts=False)
    for i in range(3): p.box(.66, .2 * (3 - i), .08, (o + .3, -.1 * (3 - i) + .06, i * .08), c='#93a9b8', mat='stone', r=.012, cuts=False)
    for x, h in ((-3.5, .62), (-3.24, .78)): p.cyl(.012, h, (x, .5, 3.4), c='#8a9a9f', mat='metal', n=6, b=.002)
    for z in (3.86, 3.94): p.cyl(.008, .26, (-3.63, .5, z), c='#8a9a9f', mat='metal', n=6, b=.002, rot=(0, 90, 0))
def bops(at):
    """Bui O Public School, from the playground."""
    x0, y0, z0 = at; make(main_wing, at); make(stair_tower, at); on = lambda x, y, z: (x0 + x, y0 + y, z0 + z)
    shield = [(0, 0), (.21, .13), (.21, .6), (-.21, .6), (-.21, .13)]
    make(lambda p: p.prism(shield, .05, (0, 0, 0), c='white', mat='paint', r=.008, rot=(90, 0, 0)), on(-.42, -.0, 2.32)); picture(os.path.join(ROOT, 'math-app/public/images/logo.png'), .39, .55, on(-.42, -.056, 2.345))
    text('杯澳公立學校', on(1.0, -.02, 2.6), .34, '#23262e', depth=.012, bevel=.003, font='kaiu.ttf', space=1.16); text('Bui O Public School', on(1.0, -.02, 2.35), .27, '#23262e', depth=.008, bevel=.001, font='MTCORSVA.TTF')
    for ch, x, c in (('B', -.98, '#3a9fd8'), ('O', -.58, '#f6b92f'), ('P', -.18, '#ea5b4f'), ('S', .2, '#4fae62')): text(ch, on(x, -.03, .1), .42, c, depth=.03, bevel=.014)
    def banner(p):
        p.box(2.5, .1, .44, (.68, -.04, 1.12), c=BLUE, mat='paint', r=.02, cuts=False); p.box(2.16, .04, .38, (.68, -.1, 1.15), c='#ffd9c2', mat='paint', r=.012, cuts=False)
        for x, w, c in ((-.03, .6, '#ee6fa0'), (.7, .78, '#6cc070'), (1.4, .5, '#6fc3ee')): p.slab(w, .26, .02, (x, -.12, 1.34), rc=.12, c=c, mat='paint', r=.008, rot=(90, 0, 0), cuts=False, jitter=0)
        p.box(1.0, .06, .58, (.68, .02, .56), c='#2b3036', mat='paint', r=.015, cuts=False); p.box(.94, .03, .52, (.68, -.02, .59), c='#ff9d3c', mat='glow', r=.005, cuts=False)
        for i in range(12):
            t, u = math.radians(i * 30), math.radians(i * 30 + 15); q = lambda t: (max(-.46, min(.46, math.cos(t) * .7)), max(-.25, min(.25, math.sin(t) * .7)))
            p.prism([(0, 0), q(t), q(u)], .006, (.68, -.036, .85), c='#ffe27a' if i % 2 else '#ff6f61', mat='glow', r=0, rot=(90, 0, 0))
    make(banner, at)
    for s, x in (('Respect', -.03), ('Responsibility', .7), ('Care', 1.4)): text(s, on(x, -.142, 1.3), .115, 'white', depth=.003, bevel=.001)
    text('Welcome!', on(.68, -.05, .79), .2, 'white', depth=.006, bevel=.004)

@scene('school', '#7fc6dc', '#dcf0f1', eye=(0, -15, 7.2), look=(0, .1, 1.75), lens=70)
def school(s):
    """Bui O Public School in the round: the building, the playground and the hills of Lantau behind, with the pets out at play."""
    def ground(p):
        p.slab(8.9, 5.3, .3, (0, .1, 0), rc=.6, c='#e9dcc0', mat='stone', r=.07, cuts=False, jitter=0); p.slab(8.7, 5.1, .1, (0, .1, .26), rc=.52, c='#8ac468', mat='paint', r=.04, cuts=False, jitter=0)
        p.slab(7.9, 3.5, .05, (0, -.65, .335), rc=.3, c='#b9584c', mat='paint', r=.012, cuts=False, jitter=0)
        p.slab(6.9, 3.0, .02, (.3, -.72, .375), rc=.75, c='#6cbfe6', mat='paint', r=.006, cuts=False, jitter=0); p.slab(6.55, 2.65, .02, (.3, -.72, .383), rc=.62, c='#fff0c2', mat='paint', r=.006, cuts=False, jitter=0); p.slab(6.49, 2.59, .02, (.3, -.72, .388), rc=.6, c='#3f9d80', mat='paint', r=.006, cuts=False, jitter=0)
        p.box(.03, 2.58, .006, (.3, -.72, .406), c='#fff0c2', mat='paint', r=.002, cuts=False); p.tube([(.3 + math.cos(math.radians(t)) * .72, -.72 + math.sin(math.radians(t)) * .72, .406) for t in range(0, 360, 10)], .016, c='#fff0c2', mat='paint', n=8, closed=True, smooth=2)
    make(ground)
    def hills(p):
        for x, y, w, d, h, c in ((-2.75, 3.05, 2.5, .5, 4.75, '#3f8a4c'), (.35, 3.3, 3.3, .5, 5.05, '#5aa65a'), (3.1, 3.05, 2.2, .5, 4.6, '#468f50'), (-1.1, 3.15, 1.9, .5, 4.6, '#4f9b54')):
            p.lathe([(0, h), (w * .16, h * .985), (w * .34, h * .92), (w * .55, h * .79), (w * .74, h * .62), (w * .9, h * .38), (w, 0)], (x, y, -.9), c=c, mat='leaf', n=64, smooth=3, sharp=180, squash=d / w)
    make(hills); bops((0, .95, .36))
    for x, y, k, c in ((3.95, .3, .72, '#4f9a50'), (4.0, -.55, .62, '#63ad58'), (-4.1, 1.0, .7, '#63ad58')): tree_at((x, y, .34), k, c)
    def hoop(p):
        p.box(.5, .4, .12, (0, .1, 0), c='#3a4048', mat='paint', r=.03, cuts=False); p.tube([(0, .1, .1), (0, .1, 1.1), (0, -.12, 1.42)], .035, c='#3f7fd0', mat='paint', n=12, smooth=2)
        p.box(.66, .04, .44, (0, -.16, 1.24), c='white', mat='paint', r=.015, cuts=False); p.box(.26, .02, .18, (0, -.185, 1.3), c='#ea5b4f', mat='paint', r=.004, cuts=False); p.box(.22, .02, .14, (0, -.19, 1.32), c='white', mat='paint', r=.004, cuts=False)
        ring = lambda r, z: [(math.cos(math.radians(t)) * r, -.36 + math.sin(math.radians(t)) * r, z) for t in range(0, 360, 20)]
        p.tube(ring(.14, 1.3), .016, c='#f08a3c', mat='paint', n=8, closed=True, smooth=2)
        for a, b in zip(ring(.14, 1.29), ring(.09, 1.08)): p.tube([a, b], .005, c='white', mat='paint', n=5, smooth=0)
    make(hoop, (3.3, .35, .38), -24)
    def fence(p):
        for i in range(9): p.box(.05, .34, .5, (0, -.36 * i, 0), c='#5fb4e4', mat='paint', r=.012, cuts=False)
        p.box(.07, 3.2, .05, (0, -1.44, .5), c='#4aa0d4', mat='paint', r=.012, cuts=False)
        for i in range(8): p.ball((.09, .09, .08), (.02, -.12 - .38 * i, .66 - .05 * math.sin(i * 2.4)), c=('#ea5b4f', '#f6b92f', '#4fae62', '#ee6fa0', '#8a78d8')[i % 5], n=18)
    make(fence, (-4.22, .75, .36))
    for i, (x, y, c) in enumerate(((-3.62, .1, '#6fc3ee'), (-3.62, -.28, '#f6b92f'), (-3.62, -.66, '#ee6fa0'), (-3.62, -1.04, '#6fc3ee'), (-3.62, -1.42, '#8fd08a'))): make(lambda p: p.cyl(.16, .012, (0, 0, 0), c=c, mat='paint', n=28, b=.003), (x, y, .386)); text(str(5 - i), (x, y - .08, .4), .2, 'white', pitch=0, depth=.002, bevel=.001)
    cloud((-4.75, 2.9, 2.75), .62, 2); cloud((4.75, 3.0, 2.95), .5, 4)
    pet('star-cat', (.35, -1.62, .4), 0, 1.2); pet('penguin', (-1.1, -1.35, .4), 12, 1.05); pet('rabbit', (1.72, -1.2, .4), -12, 1.28); pet('hamster', (-2.35, -1.62, .4), 18, 1.02); pet('blue-puppy', (2.9, -1.62, .4), -18, 1.05)
    make(lambda p: p.ball(.16, (0, 0, .16), c='#f08a3c', n=30), (-.42, -1.85, .4))

@scene('climb', '#8fd0ee', '#e4f3f7', eye=(.1, -12.6, 4.2), look=(.05, 0, 2.05), lens=61)
def climb(s):
    """唔好望落嚟: from ledge to ledge, up to the flag."""
    def ledge(w, d, h, c='#c99a63'):
        def f(p):
            p.lathe([(0, -h), (w * .2, -h * .86), (w * .3, -h * .5), (w * .46, -h * .16), (w * .5, 0)], c=c, mat='stone', n=11, sharp=20, squash=d / w); p.lathe([(0, .14), (w * .47, .14), (w * .54, .08), (w * .55, -.04), (w * .5, -.08), (0, -.08)], c='#83c25f', mat='leaf', n=40, smooth=2, sharp=180, squash=d / w)
        return f
    make(ledge(1.9, 1.35, .95), (-2.3, 0, .82)); make(ledge(1.55, 1.2, .8), (-.35, .25, 1.72)); make(ledge(2.1, 1.5, 1.7), (1.75, .5, 2.5))
    pet('hamster', (-.45, .1, 1.86), 24, 1.2); pet('penguin', (-2.3, -.1, .96), 26, 1.15)
    def flag(p): p.cyl(.04, 1.5, (0, 0, 0), c='cream', mat='paint', n=14); p.prism([(0, 0), (.85, -.26), (0, -.54)], .05, (.03, .02, 1.45), c='coral', mat='paint', rot=(90, 0, 0), r=.018); p.ball(.075, (0, 0, 1.53), c='gold', mat='metal', n=16)
    make(flag, (1.95, .5, 2.6)); tree_at((1.2, .75, 2.6), .62)
    cloud((-1.1, -1.0, -.05), 1.15, 2); cloud((1.75, -.8, .02), 1.3, 4); cloud((-3.1, 1.9, 2.9), .75, 6); cloud((3.4, 2.0, 1.55), .8, 7)
    def star(p):
        pts = [((.3 if i % 2 == 0 else .15) * math.sin(math.pi * i / 5), (.3 if i % 2 == 0 else .15) * math.cos(math.pi * i / 5)) for i in range(10)]; p.prism(pts[::-1], .12, c='#ffc933', mat='paint', r=.04, seg=3, rot=(90, 0, 0))
    for x, z in ((-1.35, 2.75), (.55, 3.35)): make(star, (x, -.1, z), 0, .8)

@scene('tower-defense', '#7f79c9', '#cfc8f2', eye=(.1, -12.6, 5.6), look=(.1, 0, 1.3), lens=66)
def defence(s):
    """晶核守衛戰: the crystal in the middle, its towers around it."""
    def ground(p):
        p.lathe([(0, 0), (3.5, 0), (3.6, .1), (3.55, .3), (3.4, .36), (0, .36)], c='#8fc872', mat='leaf', n=64, sharp=30, squash=.52)
        p.tube([(-3.3, -.55, .37), (-2.0, -.95, .37), (-.8, -1.0, .37), (.2, -1.15, .37), (1.6, -1.1, .37), (3.2, -.5, .37)], .26, c='#ecd3a2', mat='paint', n=16, smooth=6)
    make(ground)
    def core(p):
        p.lathe([(0, 0), (.85, 0), (.85, .16), (.68, .22), (.6, .42), (.72, .5), (0, .5)], c='#e9e1f5', mat='stone', n=8, sharp=20)
        p.lathe([(0, .62), (.46, 1.35), (.4, 1.6), (0, 2.45)], c='#4fd6dc', mat='paint', n=6, sharp=10)
        for t, h in ((40, .8), (160, .62), (280, .72)): x, y = math.cos(math.radians(t)) * .56, math.sin(math.radians(t)) * .56; p.lathe([(0, 0), (.15, .3), (.12, .42), (0, h)], (x, y, .5), c='#8fe9ea', mat='paint', n=6, sharp=10)
    make(core, (.1, .35, .34), 14, 1.05)
    def tower(c, dark):
        def f(p):
            p.lathe([(.56, 0), (.48, .12), (.42, .3), (.4, 1.0), (.54, 1.12), (.54, 1.3), (0, 1.3)], c='#efe3cf', mat='stone', n=28, sharp=25)
            for i in range(8): t = math.radians(i * 45 + 22); p.box(.17, .12, .18, (math.cos(t) * .46, math.sin(t) * .46, 1.28), c='#efe3cf', mat='stone', r=.025, rot=(0, 0, i * 45 + 112), cuts=False)
            p.ball(.33, (0, 0, 1.42), c=c, n=30); p.lathe([(0, 0), (.21, .02), (.17, .55), (.17, .62)], (0, -.1, 1.48), c=c, mat='paint', n=30, rot=(74, 0, 0), sharp=40); p.lathe([(.17, .58), (.23, .6), (.23, .76), (.15, .76), (.14, .64)], (0, -.1, 1.48), c='cream', mat='paint', n=30, rot=(74, 0, 0), sharp=40); p.lathe([(0, .65), (.15, .65)], (0, -.1, 1.48), c=dark, mat='paint', n=30, rot=(74, 0, 0))
            p.prism([(-.15, .62), (.15, .62), (.15, .2), (0, .08), (-.15, .2)], .05, (0, -.4, .28), c=c, mat='cloth', r=.01, rot=(90, 0, 0))
        return f
    make(tower('coral', '#9c3f31'), (-1.75, .3, .34), -26, 1.05); make(tower('#f7b93e', '#9a6a10'), (2.0, .3, .34), 28, 1.05)
    pet('kitten', (1.2, -1.1, .5), -20, 1.3)
    tree_at((-2.9, .5, .34), .7, '#5fa653'); tree_at((3.0, .55, .34), .66, '#5fa653')
    for x, y, c in ((-1.0, -1.45, '#ff9aa8'), (-2.5, -.55, '#ffffff'), (2.5, -.95, '#f7cb4d')): flower((x, y, .36), c)

@scene('quiz', '#f2b35c', '#fde6b8', eye=(.1, -12.6, 4.6), look=(.1, 0, 1.45), lens=66)
def quiz(s):
    """問答模式: four answers on the big screen, the class on its stands."""
    def screen(p):
        plate(p, 4.3, 2.5, (0, 0, 2.05), '#23414a', 'paint', r=.2, t=.2); plate(p, 4.06, 2.26, (0, -.09, 2.05), '#fffaf0', 'paint', r=.14, t=.06)
        for x in (-1.3, 1.3): p.box(.16, .16, .9, (x, .1, 0), c='#23414a', mat='paint', r=.03, cuts=False)
    make(screen, (.1, 1.2, 0))
    for ch, x, z, c in (('A', -.86, 2.62, '#d8475c'), ('B', 1.06, 2.62, '#2b7fd0'), ('C', -.86, 1.58, '#e6a31c'), ('D', 1.06, 1.58, '#2f9e6b')):
        make(lambda p: plate(p, 1.78, .92, (0, 0, 0), c, 'paint', r=.16, t=.14), (x, 1.04, z)); text(ch, (x, .84, z - .27), .74, 'white', depth=.02, bevel=.015)
    for x, c, h in ((-1.95, '#d8475c', .42), (.1, '#2b7fd0', .3), (2.15, '#2f9e6b', .42)):
        make(lambda p: (p.lathe([(0, 0), (.72, 0), (.74, .05), (.7, h - .06), (.66, h), (0, h)], c='#fff6e6', mat='paint', n=44, sharp=40), p.lathe([(.715, h * .35), (.735, h * .4), (.725, h * .62), (.7, h * .66)], c=c, mat='paint', n=44, sharp=40)), (x, -.75, 0))
    pet('panda', (-1.95, -.75, .42), 16, 1.35); pet('golden-pup', (.1, -.75, .3), 0, 1.2); pet('rabbit', (2.15, -.75, .42), -16, 1.5)
    rnd = random.Random(4)
    def bits(p):
        for i in range(26): p.box(.11, .02, .07, (rnd.uniform(-3.3, 3.5), rnd.uniform(-.6, .6), rnd.uniform(2.2, 3.7)), c=('#d8475c', '#2b7fd0', '#f7cb4d', '#2f9e6b', 'white')[i % 5], mat='paint', r=.008, rot=(rnd.uniform(0, 90), rnd.uniform(0, 180), 0), cuts=False)
    make(bits)

@scene('class-games', '#8fcfc4', '#cdebe4')
def class_games(s):
    """老師的遊戲: a tablet with a sum and four answers on it, and somebody to play it."""
    pet('golden-pup', (-1.95, -.2, 0), 18, 1.6)
    def tablet(p):
        plate(p, 3.3, 2.35, (0, 0, 1.3), 'cream', r=.22, t=.16); p.slab(2.95, 2.0, .02, (0, -.1, 1.3), rc=.12, c='#fffaf0', mat='paint', r=.004, rot=(90, 0, 0), cuts=False, jitter=0)
        p.box(1.5, .5, .14, (0, .42, 0), c='teal', mat='paint', r=.05, cuts=False); p.box(.5, .16, .8, (0, .34, .1), c='teal', mat='paint', r=.05, cuts=False)
        for x, z, c in ((-.72, 1.12, '#d8475c'), (.72, 1.12, '#2b7fd0'), (-.72, .62, '#e6a31c'), (.72, .62, '#2f9e6b')): p.slab(1.3, .4, .07, (x, -.13, z), rc=.12, c=c, mat='paint', r=.02, rot=(90, 0, 0), cuts=False, jitter=0)
    make(tablet, (.85, .5, 0), 0); text('3 × 5', (.85, .36, 1.62), .56, 'teal', depth=.02, bevel=.012)
    def play(p): p.lathe([(0, 0), (.5, 0), (.54, .05), (.54, .14), (.5, .19), (0, .19)], c='coral', mat='paint', n=44, sharp=40); p.prism([(-.15, -.22), (.25, 0), (-.15, .22)], .06, (0, 0, .19), c='white', mat='paint', r=.02)
    make(lambda p: (play(p), p.transform(Matrix.Rotation(math.radians(78), 4, 'X'))), (2.85, -.2, .56), -10, 1.0)
    for ch, x, y, c, a in (('1', -.55, -1.35, 'yellow', 10), ('5', .15, -1.45, 'coral', -8)): letter_block(ch, x, y, 0, .54, c, yaw=a)
