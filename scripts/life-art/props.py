"""The island: houses, trees, flowers, tools, and everything that can be caught, dug up or picked."""
from furniture_c import *
def prop(id, **m): return piece(id, m.pop('fp', (1, 1)), m.pop('cat', 'prop'), layer=m.pop('layer', 'prop'), **m)

# ---- buildings --------------------------------------------------------------------------
def gable(p, w, d, h, z, c, over=.28, rows=6, thick=.09):
    """A roof of overlapping, slightly uneven shingles with the ridge running along x."""
    L = math.hypot(d / 2 + over, h); ang = math.degrees(math.atan2(h, d / 2 + over)); rnd = random.Random(int(w * 100))
    for s in (-1, 1):
        for k in range(rows):
            t = (k + .5) / rows; n = int((w + over * 2) / .42)
            y = s * (d / 2 + over) * (1 - t); zz = z + h * t
            for i in range(n):
                ww = (w + over * 2) / n; x = -(w + over * 2) / 2 + ww * (i + .5)
                p.box(ww * .985, L / rows * 1.28, thick, (x + rnd.uniform(-.006, .006), y, zz + rnd.uniform(-.006, .006)), c=c, mat='wood', r=.028, rot=(-s * (ang - 5), 0, 0), jitter=.075, cuts=False, seg=1)
    p.cyl(.1, w + over * 2 + .06, (-(w / 2 + over + .03), 0, z + h + .06), rot=(0, 90, 0), c=c, mat='wood', n=12)
    p.prism([(-d / 2, 0), (d / 2, 0), (0, h * d / (d + 2 * over))], w - .02, (-w / 2 + .01, 0, z), rot=(90, 0, 90), c=getattr(p, 'wallc', 'cream'), mat='paint', r=.0, seg=1)

def window(p, x, y, z, w=.62, h=.66, c='white', box=None):
    p.slab(w + .16, h + .16, .1, (x, y + .02, z), rc=.06, c=c, mat='paint', r=.025, rot=(90, 0, 0)); p.box(w, .03, h, (x, y - .085, z - h / 2), c='#ffe6a8', mat='glow', r=.01, cuts=False)
    p.box(.045, .05, h, (x, y - .1, z - h / 2), c=c, mat='paint', r=.01); p.box(w, .05, .045, (x, y - .1, z - .02), c=c, mat='paint', r=.01); p.box(w + .26, .16, .07, (x, y - .08, z - h / 2 - .1), c=c, mat='paint', r=.025)
    if box:
        p.box(w + .1, .2, .17, (x, y - .17, z - h / 2 - .23), c='oak', r=.025)
        for i in range(5): flower(p, (x - w / 2 + .06 + i * w / 4.4, y - .17, z - h / 2 - .08), box[i % len(box)], r=.07, h=.12, yaw=i * 1.7, tilt=.03)

def cottage(p, wall, roof, door, trim='white', w=3.6, d=2.9, chimney=True, box=('coral', 'white')):
    p.wallc = wall; H = 2.0; p.box(w + .24, d + .24, .22, c='stone', mat='stone', r=.05); p.box(w, d, H, (0, 0, .18), c=wall, mat='paint', r=.05, jitter=0)
    for k in range(9): p.box(w + .02, d + .02, .012, (0, 0, .38 + k * .2), c='#00000000'[:7] if False else tuple(v * .86 for v in col(wall)), mat='paint', r=0, cuts=False, jitter=0)
    for x in (-1, 1):
        for y in (-1, 1): p.box(.16, .16, H + .04, (x * (w / 2), y * (d / 2), .18), c=trim, mat='paint', r=.03)
    p.box(w + .1, d + .1, .1, (0, 0, H + .12), c=trim, mat='paint', r=.03); gable(p, w, d, 1.35, H + .2, roof)
    # door with a step, a round pane and a lamp
    y = -d / 2; p.slab(1.02, 1.62, .1, (0, y - .0, 1.03), rc=.4, c=trim, mat='paint', r=.03, rot=(90, 0, 0)); p.slab(.82, 1.48, .09, (0, y - .05, .98), rc=.36, c=door, r=.025, rot=(90, 0, 0), grain='y'); p.cyl(.17, .03, (0, y - .12, 1.36), rot=(90, 0, 0), c='#ffe6a8', mat='glow', n=22, b=.004); p.lathe([(.17, 0), (.215, 0), (.215, .035), (.17, .035)], (0, y - .12, 1.36), rot=(90, 0, 0), c='brass', mat='metal', n=22); p.ball(.045, (.28, y - .17, .92), c='brass', mat='metal', n=10)
    p.box(1.3, .62, .12, (0, y - .36, 0), c='stone', mat='stone', r=.04); p.box(.9, .4, .03, (0, y - .38, .12), c='terra', mat='cloth', r=.01)
    p.tube([(.72, y - .02, 1.62), (.72, y - .2, 1.7), (.72, y - .2, 1.6)], .02, c='iron', mat='metal'); p.lathe([(.05, 0), (.09, .04), (.08, .2), (0, .22)], (.72, y - .2, 1.38), c='#ffdf9a', mat='glow', n=12); p.lathe([(.11, 0), (.02, .1), (0, .1)], (.72, y - .2, 1.58), c='iron', mat='metal', n=12)
    window(p, -1.22, y, 1.12, box=box); window(p, 1.22, y, 1.12, box=box); p.cyl(.26, .06, (0, y + .0, 2.62), rot=(90, 0, 0), c=trim, mat='paint', n=24); p.cyl(.2, .02, (0, y - .055, 2.62), rot=(90, 0, 0), c='#ffe6a8', mat='glow', n=22, b=.003)
    if chimney: p.box(.46, .46, 1.0, (1.05, .55, 2.55), c='terra', mat='stone', r=.03); p.box(.56, .56, .1, (1.05, .55, 3.5), c='stone', mat='stone', r=.03); p.cyl(.13, .16, (1.05, .55, 3.58), c='clay', mat='paint', n=14)

for name, a in dict(home=('cream', 'coral', 'sky'), mint=('#dcebd8', '#4f8f95', 'coral'), rose=('#f7dcd8', '#8a6fa8', 'yellow'), sun=('#f8e6b4', '#5d8f5c', 'terra')).items():
    prop('house-' + name, fp=(4, 4), chimney=[1.05, 3.8, -.55])(lambda p, a=a: cottage(p, *a))

@prop('house-shop', fp=(5, 4))
def shop(p):
    p.wallc = '#f3e3c3'; w, d, H = 4.4, 3.0, 2.15; p.box(w + .24, d + .24, .2, c='stone', mat='stone', r=.05); p.box(w, d, H, (0, 0, .16), c='#f3e3c3', mat='paint', r=.05, jitter=0)
    for x in (-w / 2, -.62, .62, w / 2): p.box(.17, .14, H, (x, -d / 2 - .02, .16), c='oak', r=.03)
    p.box(w + .1, d + .1, .12, (0, 0, H + .12), c='oak', r=.03); gable(p, w, d, 1.4, H + .22, '#5f9a86'); y = -d / 2
    for x in (-1.4, 1.4): p.box(1.2, .05, 1.0, (x, y - .02, .75), c='#ffe9b8', mat='glow', r=.02, cuts=False); p.box(1.3, .12, .09, (x, y - .05, .68), c='oakl', r=.02); p.box(.05, .08, 1.0, (x, y - .05, .75), c='oakl', r=.01); p.box(1.3, .12, .09, (x, y - .05, 1.72), c='oakl', r=.02)
    for x in (-.29, .29): p.box(.56, .06, 1.55, (x, y - .03, .2), c='oakd', r=.02); p.box(.4, .03, .8, (x, y - .07, .85), c='#ffe9b8', mat='glow', r=.02, cuts=False); p.box(.04, .06, .3, (x * .25, y - .09, .8), c='brass', mat='metal', r=.012)
    n = 14
    for i in range(n): x = -w / 2 + .16 + (w - .32) * (i + .5) / n; p.box((w - .32) / n, .95, .05, (x, y - .42, 1.98), c=['coral', 'cream'][i % 2], mat='cloth', r=.015, rot=(20, 0, 0), jitter=0); p.lathe([(0, 0), ((w - .32) / n / 2, 0), (0, .0)], (x, y - .87, 1.86), c='cream', mat='cloth', n=8) if False else p.ball(((w - .32) / n / 2, .025, .1), (x, y - .87, 1.8), c=['coral', 'cream'][i % 2], mat='cloth', n=10)
    p.slab(1.7, .52, .1, (0, y - .1, 2.72), rc=.12, c='oakl', r=.03, rot=(90, 0, 0)); p.leaf(.34, .26, (-.05, y - .2, 2.6), c='leaf', pitch=88, yaw=0, droop=6, n=5) if False else p.ball((.17, .03, .13), (0, y - .17, 2.72), c='leaf', mat='paint', n=14, rot=(0, -28, 0)); [p.ball((.07, .02, .07), (x, y - .17, 2.72), c='coral', n=12) for x in (-.5, .5)]
    p.box(1.4, .6, .12, (0, y - .34, 0), c='stone', mat='stone', r=.04)
    for x, c in ((-1.75, 'red'), (-1.15, 'orange')): p.box(.52, .42, .3, (x, y - .55, .02), c='oakl', r=.02); [p.ball(.085, (x - .15 + (i % 3) * .15, y - .65 + (i // 3) * .17, .35), c=c, n=10) for i in range(6)]
    pot(p, .22, .34, (1.75, y - .5, 0), c='sky'); bush(p, (1.75, y - .5, .5), .34, seed=3)

@prop('market', fp=(3, 2))
def market(p):
    for x in (-1.2, 1.2):
        for y in (-.7, .6): p.cyl(.05, 2.0 + (.25 if y > 0 else 0), (x, y, 0), c='oak', n=10)
    n = 12
    for i in range(n): p.box(2.76 / n, 1.75, .04, (-1.38 + 2.76 / n * (i + .5), -.08, 2.1), c=['sage', 'cream'][i % 2], mat='cloth', r=.012, rot=(9, 0, 0), jitter=0); p.ball((1.38 / n, .025, .11), (-1.38 + 2.76 / n * (i + .5), -.95, 1.93), c=['sage', 'cream'][i % 2], mat='cloth', n=10)
    p.box(2.5, .8, .78, (0, -.2, 0), c='oakl', r=.03); p.box(2.66, .96, .07, (0, -.2, .78), c='oak', r=.025); p.box(.5, .4, .22, (-.8, -.2, .85), c='oakl', r=.02); [p.ball(.09, (-.95 + (i % 3) * .15, -.3 + (i // 3) * .17, 1.1), c='red', n=10) for i in range(6)]; pot(p, .13, .2, (0, -.3, .85), c='coral'); leaves(p, (0, -.3, 1.03), 9, .24, .1, seed=5); p.cyl(.13, .2, (.7, -.2, .85), c='sky', mat='paint', n=18); p.pillow(.4, .36, .2, (.95, -.05, .86), c='pink')

# ---- plants ---------------------------------------------------------------------------------
def clump(p, at, r, c, sub=3, seed=0, flat=.86):
    """A cloud of foliage: rounded, faintly lobed, lighter on top."""
    b = p.blob((r, r, r * flat), at, c=c, mat='leafy', sub=sub, amp=.09, freq=3.2 / r)
    base = col(c); p.paint(b, lambda co, n, k: tuple(v * (.72 + .36 * min(1, max(0, (co.z - at[2]) / r * .5 + .5))) for v in base)); return b

@prop('tree', tall=1)
def round_tree(p):
    p.lathe([(0, 0), (.42, 0), (.3, .08), (.22, .3), (.19, .8), (.22, 1.3), (0, 1.4)], c='#8a5f3f', mat='bark', n=14, smooth=2)
    for a in (.3, 2.4, 4.5): p.tube([(math.cos(a) * .12, math.sin(a) * .12, .22), (math.cos(a) * .34, math.sin(a) * .34, .04), (math.cos(a) * .5, math.sin(a) * .5, -.04)], [.11, .08, .03], c='#8a5f3f', mat='bark', n=8)
    with p.part('crown', (0, 0, 1.2)): clump(p, (0, 0, 2.05), 1.12, 'white'); clump(p, (.55, -.3, 1.72), .62, 'white', seed=1); clump(p, (-.58, -.18, 1.78), .6, 'white', seed=2); clump(p, (.05, .45, 1.8), .7, 'white', seed=3); clump(p, (-.1, -.55, 1.66), .5, 'white', seed=4)

@prop('pine', tall=1)
def pine(p):
    p.lathe([(0, 0), (.36, 0), (.22, .14), (.17, .6), (.16, 1.0), (0, 1.0)], c='#7a5136', mat='bark', n=14, smooth=2)
    with p.part('crown', (0, 0, .6)):
        for k, (z, r, h) in enumerate(((.62, 1.02, .95), (1.2, .84, .9), (1.76, .64, .84), (2.28, .42, .78))):
            b = p.lathe([(0, .08), (r * .7, .03), (r, -.05), (r * .97, .05), (r * .5, h * .5), (.03, h), (0, h)], (0, 0, z), c='white', mat='leafy', n=30, smooth=2)
            for v in b.verts:
                a = math.atan2(v.co.y, v.co.x); d = math.hypot(v.co.x, v.co.y); v.co.z += math.sin(a * 10 + k) * .06 * (d / r); s = 1 + math.sin(a * 10 + k) * .06; v.co.x *= s; v.co.y *= s
            p.paint(b, lambda co, n, c, z=z, r=r: tuple(v * (.7 + .34 * min(1, max(0, (co.z - z) / .5))) for v in (1, 1, 1)))

@prop('palm-tree', tall=1)
def palm_tree(p):
    p.tube([(0, 0, -.05), (.05, 0, .7), (.2, 0, 1.6), (.46, 0, 2.5)], [.24, .17, .14, .12], c='#b58a5c', mat='bark', n=12, smooth=5)
    with p.part('crown', (.46, 0, 2.5)):
        for i in range(9):
            a = i * 40; ar = math.radians(a); q = Vector((.46, 0, 2.52)); an = math.radians(38 - 12 * (i % 2)); pts = []
            for s in range(6): pts.append(tuple(q)); q = q + Vector((math.cos(an) * math.cos(ar), math.cos(an) * math.sin(ar), math.sin(an))) * .3; an -= math.radians(19)
            p.tube(pts, [.03, .028, .024, .02, .014, .006], c='#5c8f43', mat='leaf', n=5, smooth=1, caps=False)
            for s in range(1, 6):
                for side in (-1, 1): p.leaf(.62 - abs(s - 3) * .07, .16, pts[s], c='#6aa84c', yaw=a + side * (58 - s * 5), pitch=6 - s * 5, droop=40, n=3, shape='blade', jitter=.12, fold=.35)
        [p.ball(.12, (.46 + math.cos(i * 2.1) * .16, math.sin(i * 2.1) * .16, 2.36), c='#8a5a34', mat='bark', n=12) for i in range(3)]

@prop('stump', seat=[[0, .34, 0, 0]])
def stump(p): p.lathe([(0, 0), (.42, 0), (.3, .08), (.27, .3), (0, .32)], c='#8a5f3f', mat='bark', n=16, smooth=1); p.decal(.5, .5, 'rings', (0, 0, .325), rot=(-90, 0, 0), round_=1)
@prop('bush')
def shrub(p): clump(p, (0, 0, .36), .46, 'white', sub=3); clump(p, (.3, -.12, .26), .3, 'white', sub=2); clump(p, (-.3, -.08, .28), .32, 'white', sub=2)
for i, (s, sq, seed) in enumerate(((.62, .82, 1), (.44, .7, 5))):
    @prop('rock-%d' % (i + 1))
    def rock(p, s=s, sq=sq, seed=seed): p.blob((s, s * .9, s * sq), (0, 0, s * .42), c='#a9aaa6', mat='stone', sub=3, amp=.2, freq=2.1, sharp=36); p.blob((s * .5, s * .45, s * .3), (s * .62, -s * .5, s * .12), c='#999a97', mat='stone', sub=2, amp=.2, sharp=36)
@prop('tuft')
def tuft(p):
    for i in range(9): p.leaf(.3, .055, (math.cos(i * 2.4) * .07, math.sin(i * 2.4) * .07, 0), c='white', yaw=i * 137.5, pitch=76, droop=34, n=3, shape='blade', fold=.15)
@prop('clover')
def clover(p):
    for i in range(8):
        x, y = math.cos(i * 2.4) * .06 * i ** .8, math.sin(i * 2.4) * .06 * i ** .8
        for j in range(3): p.leaf(.09, .1, (x, y, .05), c='white', yaw=j * 120 + i * 30, pitch=18, droop=16, n=3, shape='petal', fold=.1)
BLOOMS = dict(red='#e2554a', white='#fbf7ee', yellow='#f7c93f', pink='#f29bb0', orange='#f2934a', purple='#a78bdc', blue='#7fa8e8')
def tulip(p, c):
    p.tube([(0, 0, 0), (.01, 0, .3)], .018, c='leafd', mat='leaf', n=6, smooth=1)
    for i in range(6): a = i * 60; r = math.radians(a); p.ball((.055, .026, .1), (math.cos(r) * .05, math.sin(r) * .05, .39), c=c, mat='leaf', n=8, rot=(0, 10, a + 90))
    for a in (20, 200): p.leaf(.3, .09, (0, 0, .02), c='leaf', yaw=a, pitch=66, droop=32, n=4)
def cosmos(p, c):
    for x, y, h in ((0, 0, .42), (.13, .06, .3)): flower(p, (x * .4, y * .4, 0), c, r=.13, h=h, petals=8, tilt=math.hypot(x, y) * .6, yaw=.4)
    leaves(p, (0, 0, 0), 5, .2, .06, seed=2, pitch=(40, 70))
def pansy(p, c):
    for x, y, h in ((0, -.05, .24), (-.13, .06, .2), (.13, .07, .22)): flower(p, (x, y, 0), c, r=.11, h=h, petals=5, eye='brownd', yaw=x * 9)
    leaves(p, (0, 0, 0), 9, .17, .1, seed=4, pitch=(10, 50))
def rose(p, c):
    p.tube([(0, 0, 0), (.0, 0, .32)], .016, c='leafd', mat='leaf', n=6, smooth=1); p.ball((.075, .075, .07), (0, 0, .4), c=c, mat='leaf', n=12)
    for k, (n, r, z, pi) in enumerate(((5, .12, .36, 20), (4, .09, .4, 58))): [p.leaf(r, r * 1.15, (math.cos(i * 6.283 / n) * .03, math.sin(i * 6.283 / n) * .03, z), c=c, yaw=i * 360 / n + k * 40, pitch=pi, droop=-30, n=3, shape='petal', fold=.1, jitter=.1) for i in range(n)]
    [p.leaf(.17, .1, (0, 0, z), c='leafd', yaw=a, pitch=30, droop=40, n=3) for a, z in ((30, .1), (190, .16), (300, .06))]
for kind, fn, cols in (('tulip', tulip, 'red white yellow pink orange purple'), ('cosmos', cosmos, 'red white yellow pink orange'), ('pansy', pansy, 'red white yellow blue orange purple'), ('rose', rose, 'red white yellow pink orange blue')):
    for c in cols.split(): prop('bloom-%s-%s' % (kind, c))(lambda p, fn=fn, c=c: fn(p, BLOOMS[c]))
@prop('sprout')
def sprout(p): [p.leaf(.16, .08, (0, 0, .06), c='leafl', yaw=a, pitch=36, droop=30, n=3) for a in (20, 200)]; p.tube([(0, 0, 0), (0, 0, .08)], .014, c='leafl', mat='leaf', n=6, smooth=0); p.ball((.13, .13, .03), (0, 0, 0), c='soil', mat='soil', n=12)

# ---- fittings --------------------------------------------------------------------------------------
@prop('fence')
def fence(p):
    for x in (-.5, .5): p.box(.1, .1, .62, (x, 0, 0), c='oakl', r=.025); p.ball(.07, (x, 0, .66), c='oakl', mat='wood', n=8)
    for z in (.2, .42): p.box(.94, .055, .1, (0, 0, z), c='oak', r=.02)
@prop('sign')
def sign(p): p.cyl(.055, 1.0, c='oakd', n=10); p.box(.9, .07, .46, (0, -.05, .62), c='oakl', r=.035); p.prism([(0, 0), (.3, 0), (.3, -.07), (.42, .05), (.3, .17), (.3, .1), (0, .1)], .02, (-.2, -.085, .8), rot=(90, 0, 0), c='cream', mat='paint', r=.004, seg=1)
@prop('mailbox')
def mailbox(p):
    p.cyl(.05, .82, c='oakd', n=10); p.box(.34, .5, .2, (0, 0, .8), c='sky', mat='paint', r=.03); p.cyl(.17, .5, (0, .25, 1.0), rot=(90, 0, 0), c='sky', mat='paint', n=20, b=.03); p.box(.18, .02, .025, (0, -.255, .96), c='navy', mat='paint', r=.004)
    with p.part('flag', (.19, .05, .98)): p.box(.02, .035, .24, (.19, .05, .96), c='red', mat='paint', r=.005, cuts=False); p.box(.02, .13, .09, (.19, 0, 1.12), c='red', mat='paint', r=.008, cuts=False)
@prop('notice', fp=(2, 1))
def notice(p):
    for x in (-.72, .72): p.box(.1, .1, 1.5, (x, 0, 0), c='oakd', r=.025)
    p.box(1.5, .07, .9, (0, -.02, .5), c='oakl', r=.02); p.decal(1.36, .78, 'pinboard', (0, -.058, .95)); [p.box(.96, .5, .06, (s * .4, 0, 1.52), c='coral', r=.02, rot=(0, s * 24, 0)) for s in (-1, 1)]
@prop('streetlamp', light=dict(y=2.0, c='#ffdca0', p=1.4))
def street(p):
    p.lathe([(0, 0), (.16, 0), (.17, .06), (.07, .2), (.045, .3), (.04, 1.75), (.09, 1.8), (0, 1.82)], c='iron', mat='metal', n=14); p.lathe([(.08, 1.82), (.15, 2.06), (0, 2.08)], c='#ffe6ac', mat='glow', n=6, sharp=20); p.lathe([(.2, 2.06), (.06, 2.2), (.03, 2.28), (0, 2.29)], c='iron', mat='metal', n=6, sharp=20)
@prop('dock', fp=(2, 4))
def dock(p):
    for i in range(12): p.box(1.7, .3, .08, (0, -1.9 + i * .34, .34), c='#c69a68', r=.02, jitter=.09)
    for x in (-.8, .8):
        for y in (-1.8, 0, 1.6): p.cyl(.1, 1.7, (x, y, -1.0), c='#a87a4e', mat='bark', n=10); p.cyl(.115, .06, (x, y, .56), c='rope', mat='rope', n=10)
@prop('bridge', fp=(2, 5))
def bridge(p):
    n = 15
    for i in range(n): t = i / (n - 1) * 2 - 1; p.box(1.75, .32, .09, (0, t * 2.3, .42 * (1 - t * t) + .02), c='#c69a68', r=.02, rot=(math.degrees(math.atan(-.84 * t / 2.3 * 1.0)), 0, 0), jitter=.09)
    for x in (-.86, .86):
        p.tube([(x, t * 2.3, .42 * (1 - t * t) + .6) for t in (-1, -.5, 0, .5, 1)], .055, c='oakl', n=10); [p.cyl(.05, .62, (x, t * 2.3, .42 * (1 - t * t)), c='oak', n=8) for t in (-1, -.5, 0, .5, 1)]
@prop('boat', fp=(2, 3))
def boat(p):
    out = []; N = 13; bm = bmesh.new(); uvl = bm.loops.layers.uv.verify(); g = []
    for i in range(N):
        t = i / (N - 1) * 2 - 1; w = .62 * (1 - abs(t) ** 2.6) ** .6 + .02; row = []
        for j in range(9): a = (j / 8 - .5) * math.pi; row.append(bm.verts.new((math.sin(a) * w, t * 1.35, .52 - math.cos(a) * (.5 - .12 * t * t) + .16 * t * t)))
        g.append(row)
    for i in range(N - 1):
        for j in range(8):
            f = bm.faces.new([g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]])
            for l, q in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[uvl].uv = (q[0] * .22, q[1] * .16)
    rim = [tuple(r[-1].co) for r in g] + [tuple(r[0].co) for r in g][::-1]; bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.05); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); b = p.add(bm, 'wood', '#e8efe9', uv='own', sharp=50); p.paint(b, lambda co, n, c: '#4f93b8' if co.z < .3 else None, hard=True)
    p.tube(rim, .045, c='oak', closed=True, n=8, smooth=0); [p.box(1.0, .24, .05, (0, y, .38), c='oakl', r=.015) for y in (-.45, .5)]
@prop('balloon')
def balloon(p):
    p.lathe([(0, 0), (.05, .02), (.26, .26), (.32, .5), (.24, .72), (0, .82)], (0, 0, .8), c='red', mat='paint', n=20, smooth=2); p.lathe([(.05, 0), (0, .05)], (0, 0, .76), c='red', mat='paint', n=8); p.tube([(0, 0, .38), (.02, 0, .6), (0, 0, .78)], .008, c='cream', mat='rope', n=5, smooth=3)
    p.box(.38, .38, .3, c='sky', mat='paint', r=.02); p.box(.39, .07, .31, c='white', mat='cloth', r=.005); p.box(.07, .39, .31, c='white', mat='cloth', r=.005)
@prop('snowball')
def snowball(p): p.ball(.4, (0, 0, 0), c='white', mat='snow', n=22)

# ---- tools: held at the origin, business end up ---------------------------------------------------
@prop('tool-net')
def net(p):
    p.cyl(.03, 1.2, (0, 0, -.2), c='oakl', n=10); p.tube([(math.cos(a) * .27, 0, 1.28 + math.sin(a) * .27) for a in [i / 20 * 6.283 for i in range(20)]], .022, c='grey', mat='metal', closed=True, smooth=0, n=6); p.cyl(.036, .24, (0, 0, -.2), c='coral', mat='cloth', n=10)
    p.lathe([(.265, 0), (.24, .16), (.16, .34), (0, .44)], (0, 0, 1.28), rot=(-90, 0, 0), c='white', mat='jelly', n=20, smooth=2)
@prop('tool-rod')
def rod(p): p.cyl(.034, .34, (0, 0, -.18), c='brown', mat='cloth', n=10); p.tube([(0, 0, .14), (0, -.05, .8), (0, -.22, 1.45)], [.024, .016, .008], c='oakl', n=8, smooth=4); p.cyl(.065, .06, (-.03, -.03, .2), rot=(0, 90, 0), c='grey', mat='metal', n=14)
@prop('tool-shovel')
def shovel(p): p.cyl(.032, .95, (0, 0, -.2), c='oakl', n=10); p.tube([(-.09, 0, -.22), (.09, 0, -.22)], .035, c='oakd', n=8, smooth=0); p.box(.28, .035, .36, (0, 0, .72), c='#b9c6cc', mat='metal', r=.016, taper=(.9, 1)); p.prism([(-.14, 0), (.14, 0), (0, .12)], .03, (0, .015, 1.07), rot=(90, 0, 0), c='#b9c6cc', mat='metal', r=.008, seg=1)
@prop('tool-axe')
def axe(p): p.cyl(.034, .95, (0, 0, -.25), c='oakl', n=10); p.cyl(.04, .22, (0, 0, -.25), c='sage', mat='cloth', n=10); p.prism([(-.07, -.09), (.1, -.09), (.3, -.18), (.34, 0), (.3, .18), (.1, .09), (-.07, .09)], .07, (0, .035, .62), rot=(90, 0, 0), c='#b9c6cc', mat='metal', r=.02)
@prop('tool-can')
def can(p):
    p.lathe([(0, 0), (.16, 0), (.17, .02), (.15, .26), (.1, .28), (0, .27)], c='coral', mat='paint', n=20); p.tube([(0, -.14, .06), (0, -.28, .16), (0, -.36, .32)], [.035, .026, .022], c='coral', mat='paint', n=8); p.lathe([(.022, 0), (.06, .05), (0, .06)], (0, -.36, .31), rot=(40, 0, 0), c='cream', mat='paint', n=12); p.tube([(0, .13, .24), (0, .26, .24), (0, .26, .1), (0, .15, .05)], .018, c='cream', mat='paint', n=8); p.tube([(0, -.08, .27), (0, 0, .4), (0, .1, .26)], .016, c='cream', mat='paint', n=8)
@prop('bobber')
def bobber(p): b = p.ball(.085, (0, 0, .02), c='white', n=14); p.paint(b, lambda co, n, c: 'red' if co.z > .02 else None, hard=True); p.cyl(.012, .1, (0, 0, .08), c='red', mat='paint', n=6)

# ---- things to carry --------------------------------------------------------------------------------
@prop('thing-wood')
def wood(p): [p.cyl(.09, .5, (-.25, y, z), rot=(0, 90, 0), c=c, mat='bark', n=10) for y, z, c in ((-.1, .09, 'brown'), (.1, .09, 'oakd'), (0, .24, 'brown'))]; [p.cyl(.07, .01, (s * .25, y, z), rot=(0, 90, 0), c='birch', mat='paint', n=10, b=.002) for s in (-1, 1) for y, z in ((-.1, .09), (.1, .09), (0, .24))]
@prop('thing-stone')
def stone(p): p.blob((.2, .17, .14), (0, 0, .12), c='stone', mat='stone', sub=2, amp=.18, sharp=36)
@prop('thing-iron')
def iron(p): p.blob((.18, .16, .15), (0, 0, .13), c='#8b8f98', mat='stone', sub=2, amp=.2, sharp=30); [p.blob(.05, (math.cos(a) * .13, math.sin(a) * .12, .13 + math.sin(a * 2) * .06), c='#e6c08a', mat='metal', sub=1, amp=.15, sharp=20) for a in (0, 1.3, 2.7, 4, 5.2)]
@prop('thing-clay')
def clay(p): p.blob((.2, .17, .12), (0, 0, .1), c='clay', mat='stone', sub=3, amp=.08)
@prop('thing-gold')
def gold(p): p.blob((.17, .15, .14), (0, 0, .12), c='gold', mat='metal', sub=2, amp=.2, sharp=30)
@prop('thing-twig')
def twig(p): p.tube([(-.26, 0, .04), (0, .03, .06), (.24, -.03, .04)], [.03, .026, .014], c='brown', mat='bark', n=6); p.tube([(-.02, .03, .06), (.1, .15, .07)], [.018, .008], c='brown', mat='bark', n=5); p.leaf(.12, .07, (.1, .15, .07), c='leaf', yaw=40, pitch=20)
@prop('thing-weed')
def weeds(p): leaves(p, (0, 0, 0), 9, .3, .07, c='leafl', seed=9, pitch=(40, 80), shape='blade')
@prop('thing-petals')
def petals(p): [p.leaf(.12, .1, (math.cos(i * 2.4) * .07 * math.sqrt(i), math.sin(i * 2.4) * .07 * math.sqrt(i), .02), c=['pink', '#f8c4cf', 'white'][i % 3], yaw=i * 70, pitch=16, n=3, shape='petal') for i in range(9)]
@prop('thing-snow')
def flake(p):
    for i in range(6): a = i * 60; r = math.radians(a); p.box(.04, .05, .24, (0, .025, .28), c='#bfe6fa', mat='crystal', r=.012, rot=(0, a, 0)); [p.box(.028, .04, .09, (math.sin(r) * .15, .02, .28 + math.cos(r) * .15), c='#d9f2fd', mat='crystal', r=.008, rot=(0, a + s * 50, 0)) for s in (-1, 1)]
@prop('thing-acorn')
def acorn(p): p.lathe([(0, 0), (.03, .02), (.11, .12), (.1, .22), (0, .24)], c='#c98a4b', mat='paint', n=14, smooth=2); p.lathe([(.125, .19), (.12, .25), (.05, .3), (0, .3)], c='brownd', mat='plush', n=14, smooth=1); p.cyl(.014, .07, (0, 0, .29), c='brownd', n=6)
def fruit(p, c, kind):
    if kind == 'pear': b = p.lathe([(0, 0), (.1, .01), (.17, .12), (.12, .26), (.07, .36), (0, .38)], c=c, mat='paint', n=18, smooth=2)
    elif kind == 'cherry':
        for x in (-.1, .1): p.ball(.1, (x, 0, .1), c=c, n=14); p.tube([(x, 0, .18), (x * .5, 0, .32), (0, 0, .4)], .009, c='leafd', mat='leaf', n=5)
        p.leaf(.16, .09, (0, 0, .4), c='leaf', yaw=20, pitch=10); return
    else: p.lathe([(0, .03), (.06, .0), (.15, .05), (.18, .16), (.13, .27), (.05, .29), (0, .26)], c=c, mat='paint' if kind != 'peach' else 'plush', n=20, smooth=2)
    p.tube([(0, 0, .26 if kind != 'pear' else .37), (.02, 0, .36 if kind != 'pear' else .45)], .011, c='brownd', n=5, smooth=0); p.leaf(.14, .08, (.01, 0, .33 if kind != 'pear' else .43), c='leaf', yaw=-20, pitch=20)
for k, c in dict(apple='#e0483c', orange='#f2973c', pear='#f0cb48', peach='#f7a999', cherry='#d23a48').items(): prop('fruit-' + k)(lambda p, k=k, c=c: fruit(p, c, k))
# shells
@prop('shell-scallop')
def scallop(p):
    for i in range(9): a = math.radians(-60 + i * 15); L = .34 - abs(i - 4) * .012; p.ball((.032, L / 2, .04), (math.sin(a) * L * .5, math.cos(a) * L * .5 - .14, .05), c=['#ffcdb8', '#f7a993'][i % 2], mat='paint', n=8, rot=(0, 0, -math.degrees(a)))
@prop('shell-conch')
def conch(p):
    for i in range(8): t = i / 7; p.ball(((.15 * (1 - t) + .02),) * 3, (-.12 + t * .36, 0, .13 - t * .05), c=['#f7dcc0', '#eab88f'][i % 2], mat='paint', n=12)
    p.ball((.17, .09, .1), (-.14, -.1, .1), c='#f59f94', mat='paint', n=14)
@prop('shell-spiral')
def spiral(p): p.tube([(math.cos(i * .5) * .17 * (1 - i / 30), math.sin(i * .5) * .17 * (1 - i / 30), .06 + i * .008) for i in range(28)], [.075 * (1 - i / 32) for i in range(28)], c='#d9c3e8', mat='paint', n=9, smooth=1)
@prop('shell-star')
def star(p): p.prism([(math.cos(math.radians(90 + i * 36)) * (.24 if i % 2 == 0 else .1), math.sin(math.radians(90 + i * 36)) * (.24 if i % 2 == 0 else .1)) for i in range(10)], .08, (0, 0, .01), c='#f28d5c', mat='plush', r=.035); [p.ball(.014, (math.cos(a) * .1, math.sin(a) * .1, .09), c='#ffd2b0', n=6) for a in [math.radians(90 + i * 72) for i in range(5)]]
@prop('shell-coral')
def coral(p):
    def br(a, L, r, d, yaw): 
        b = (a[0] + math.cos(yaw) * L * .5, a[1] + math.sin(yaw) * L * .2, a[2] + L); p.tube([a, b], [r, r * .8], c='#f07f78', mat='stone', n=7, smooth=2)
        if d: br(b, L * .72, r * .75, d - 1, yaw + .5); br(b, L * .7, r * .75, d - 1, yaw + 2.6)
    br((0, 0, 0), .13, .035, 3, .6)
# fossils
def bone(p, a, b, r): p.tube([a, b], r, c='#e9dcc0', mat='stone', n=8, smooth=0); [p.ball(r * 1.5, tuple(Vector(q) + Vector((o, 0, o * .4)) * r), c='#e9dcc0', mat='stone', n=8) for q in (a, b) for o in (-1, 1)]
@prop('fossil-ammonite')
def ammonite(p): p.tube([(math.cos(i * .42) * .24 * (1 - i / 40), .0, .26 + math.sin(i * .42) * .24 * (1 - i / 40)) for i in range(36)], [.085 * (1 - i / 42) for i in range(36)], c='#c9a878', mat='stone', n=9, smooth=1)
@prop('fossil-skull')
def skull(p): p.blob((.3, .2, .2), (.06, 0, .26), c='#e9dcc0', mat='stone', sub=3, amp=.06); p.blob((.24, .13, .11), (-.24, 0, .2), c='#e9dcc0', mat='stone', sub=3, amp=.06); p.blob((.22, .12, .05), (-.2, 0, .06), c='#dccca8', mat='stone', sub=2, amp=.06); [p.ball((.055, .04, .06), (0, s * .175, .32), c='#4a3a2c', n=10) for s in (-1, 1)]; [p.lathe([(.018, 0), (0, .06)], (-.4 + i * .07, s * .09, .15), rot=(180, 0, 0), c='white', mat='paint', n=6) for i in range(5) for s in (-1, 1)]
@prop('fossil-leaf')
def fern_fossil(p): p.blob((.32, .26, .07), (0, 0, .06), c='#b9a98c', mat='stone', sub=3, amp=.12, sharp=40); p.tube([(-.2, 0, .13), (.2, 0, .13)], .011, c='#7d6a4c', mat='stone', n=5, smooth=1); [p.leaf(.1, .045, (-.14 + i * .055, 0, .125), c='#7d6a4c', mat='stone', yaw=s * 60, pitch=4, droop=6, n=2) for i in range(6) for s in (-1, 1)]
@prop('fossil-foot')
def footprint(p): p.blob((.3, .3, .07), (0, 0, .06), c='#c2ad88', mat='stone', sub=3, amp=.1, sharp=40); p.ball((.1, .1, .02), (0, .04, .125), c='#7d6a4c', mat='stone', n=12); [p.ball((.04, .1, .02), (x, -.1 + abs(x) * .3, .125), c='#7d6a4c', mat='stone', n=8, rot=(0, 0, x * 160)) for x in (-.13, 0, .13)]
@prop('fossil-bone')
def leg_bone(p): bone(p, (-.24, 0, .1), (.24, 0, .16), .055)
@prop('fossil-amber')
def amber(p): p.blob((.17, .14, .16), (0, 0, .16), c='#f0a030', mat='gem', sub=2, amp=.12); p.ball((.03, .05, .02), (0, -.135, .19), c='brownd', n=8)

# ---- fish: head towards -x --------------------------------------------------------------------------
def fish(p, L=.6, H=.24, W=.13, c='grey', belly='cream', mark=None, tail='fork', tc=None, top=.5, dorsal=(.1, .55, .1), nose=.32, eye=.026, eyec='black', bulge=.42, y=0):
    N, M = 22, 14; bm = bmesh.new(); uvl = bm.loops.layers.uv.verify(); g = []
    def prof(t): return max(.02, (math.sin(math.pi * min(1, t / (2 * bulge))) if t < bulge else (1 - ((t - bulge) / (1 - bulge)) ** 1.7 * .82)) ** (nose * 2 if t < bulge else 1))
    zc = H * .75
    for i in range(N + 1):
        t = i / N; k = prof(t) if i else .05; g.append([bm.verts.new((-L / 2 + t * L * .84, math.cos(2 * math.pi * j / M) * W / 2 * k, zc + math.sin(2 * math.pi * j / M) * H / 2 * k)) for j in range(M)])
    for i in range(N):
        for j in range(M):
            f = bm.faces.new([g[i][j], g[i + 1][j], g[i + 1][(j + 1) % M], g[i][(j + 1) % M]])
            for l in f.loops: l[uvl].uv = (l.vert.co.x * 2, l.vert.co.z * 2)
    bm.faces.new(g[0]); bm.faces.new(g[-1][::-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    b = p.add(bm, 'gem' if False else 'paint', c, uv='own', sharp=180); base, bel = col(c), col(belly)
    def shade(co, n, k):
        q = (co.z - zc) / (H / 2); t = (co.x + L / 2) / L
        if mark:
            m = mark(t, q)
            if m: return m
        s = min(1, max(0, (q + top) * 1.6)); return tuple(a + (bb - a) * (1 - s) for a, bb in zip(base, bel))
    p.paint(b, shade); x1 = L * .33; tc = tc or c
    tl = dict(fork=[(0, .03), (.2, .17), (.14, .0), (.2, -.17), (0, -.03)], round=[(0, .05), (.13, .11), (.18, .06), (.19, 0), (.18, -.06), (.13, -.11), (0, -.05)], fan=[(0, .04), (.16, .22), (.28, .16), (.22, 0), (.28, -.18), (.14, -.2), (0, -.04)], cres=[(0, .03), (.08, .14), (.2, .26), (.12, 0), (.2, -.26), (.08, -.14), (0, -.03)], thin=[(0, .02), (.1, .04), (.1, -.04), (0, -.02)])[tail]
    k = H / .24; p.prism([(a * k, q * k) for a, q in tl], .02, (x1, .01, zc), rot=(90, 0, 0), c=tc, mat='leaf', r=.004, seg=1)
    if dorsal: a, b2, h = dorsal; p.prism([(L * (a - .5), 0), (L * (a - .4), h), (L * (b2 - .52), h * .8), (L * (b2 - .42), 0)], .016, (0, .008, zc + H * .4), rot=(90, 0, 0), c=tc, mat='leaf', r=.003, seg=1)
    p.prism([(0, 0), (.09 * k, -.06 * k), (.05 * k, -.1 * k)], .014, (-L * .02, .007, zc - H * .4), rot=(90, 0, 0), c=tc, mat='leaf', r=.003, seg=1)
    for s in (-1, 1): p.leaf(.13 * k, .09 * k, (-L * .14, s * W * .46, zc - H * .1), c=tc, yaw=s * 24, pitch=-20, droop=10, n=3, shape='petal'); ex = -L * .5 + L * .15; w = W / 2 * prof(.18) * .86; p.ball((eye * 1.35, eye * .6, eye * 1.35), (ex, s * w, zc + H * .1), c='white', n=10); p.ball((eye, eye * .6, eye), (ex - .004, s * (w + eye * .32), zc + H * .1), c=eyec, n=10)
F = lambda id, **k: prop('fish-' + id, cat='fish')(lambda p: fish(p, **k))
F('crucian', L=.5, H=.24, c='#8a9a6b', belly='#e6e2c2'); F('carp', L=.72, H=.27, c='#7a7a4e', belly='#e3d9a8', tail='fork'); F('goldfish', L=.36, H=.22, W=.16, c='#f2702f', belly='#ffd49a', tail='fan', tc='#ff9b5a')
F('koi', L=.74, H=.26, c='white', belly='white', mark=lambda t, q: '#e8502e' if q > -.35 and (abs(t - .2) < .09 or abs(t - .5) < .12 or abs(t - .78) < .05) else None, tc='#fbe5da')
F('bass', L=.68, H=.27, c='#5f7d4c', belly='#eee9cf', mark=lambda t, q: '#3f5636' if abs(q - .05) < .13 and .2 < t < .82 else None, nose=.28); F('trout', L=.68, H=.23, c='#6f8d6b', belly='#f1ead8', mark=lambda t, q: '#e8808a' if abs(q) < .16 and t > .22 else ('#3d4f3c' if q > .3 and int(t * 26 + q * 6) % 4 == 0 else None))
F('salmon', L=.84, H=.27, c='#7f8fa0', belly='#f4efe8', tail='fork', mark=lambda t, q: '#d9675f' if .25 < t < .8 and abs(q) < .4 else None); F('clown', L=.36, H=.2, W=.12, c='#f2762c', belly='#f2762c', tail='round', mark=lambda t, q: 'white' if abs(t - .24) < .05 or abs(t - .5) < .06 or abs(t - .76) < .04 else None)
F('tang', L=.44, H=.3, W=.1, c='#2f6fd0', belly='#2f6fd0', tail='fork', tc='#ffd23f', mark=lambda t, q: '#1b2550' if (.3 < t < .74 and .25 < q < .7) else None, dorsal=(.12, .8, .06)); F('butterfly', L=.4, H=.34, W=.09, c='#ffd84d', belly='#fff3c0', tail='round', nose=.62, mark=lambda t, q: '#3a3a44' if abs(t - .17) < .035 or (abs(t - .72) < .05) else None, dorsal=(.2, .85, .09))
F('seabass', L=.92, H=.3, c='#74838c', belly='#f0f0ea'); F('snapper', L=.72, H=.36, W=.16, c='#e8605a', belly='#ffd8cc', tail='fork', dorsal=(.16, .8, .11)); F('tuna', L=1.15, H=.42, W=.3, c='#2f4f7a', belly='#dfe6ea', tail='cres', top=.1, dorsal=(.3, .56, .13))
F('sunfish', L=.8, H=.62, W=.2, c='#93a3ad', belly='#dfe5e6', tail='thin', nose=.5, bulge=.5, dorsal=(.6, .86, .3)); F('barred', L=.6, H=.36, W=.13, c='#c8ccd0', belly='#eef0f0', tail='round', mark=lambda t, q: '#3f444c' if int(t * 10) % 2 and .1 < t < .85 else None); F('sweetfish', L=.5, H=.15, W=.09, c='#8fa06a', belly='#f4f0d8', mark=lambda t, q: '#ffd84d' if abs(t - .27) < .035 and abs(q) < .3 else None)
@prop('fish-shark', cat='fish')
def shark(p):
    fish(p, L=1.5, H=.44, W=.36, c='#6f8494', belly='white', tail='cres', top=.15, dorsal=None, nose=.3, eye=.032); z = .33; p.prism([(0, 0), (.2, .26), (.26, .24), (.24, 0)], .04, (-.18, .02, z + .18), rot=(90, 0, 0), c='#6f8494', mat='paint', r=.01, seg=1); [p.leaf(.36, .2, (-.2, s * .14, z - .06), c='#6f8494', mat='paint', yaw=s * 60, pitch=-14, droop=6, n=3) for s in (-1, 1)]; p.tube([(-.6, -.1, z - .1), (-.68, 0, z - .1), (-.6, .1, z - .1)], .012, c='#8b4b4b', mat='paint', n=5)
@prop('fish-catfish', cat='fish')
def catfish(p): fish(p, L=.78, H=.2, W=.2, c='#5b5a5e', belly='#cfc8b4', tail='round', nose=.24, dorsal=(.3, .46, .08), bulge=.3); [p.tube([(-.34, s * .06, .12), (-.44, s * .16, .1), (-.42, s * .24, .02)], [.01, .008, .003], c='#4a494d', mat='leaf', n=5) for s in (-1, 1)]
@prop('fish-puffer', cat='fish')
def puffer(p):
    b = p.ball((.22, .2, .2), (0, 0, .24), c='#e6c25c', n=20); p.paint(b, lambda co, n, c: 'white' if co.z < .2 else None); rnd = random.Random(2)
    for i in range(34): u = 1 - 2 * (i + .5) / 34; a = i * 2.4; r = math.sqrt(1 - u * u); d = Vector((r * math.cos(a), r * math.sin(a), u)); p.lathe([(.012, 0), (0, .06)], (d.x * .21, d.y * .19, .24 + d.z * .19), rot=(0, math.degrees(math.acos(u)), math.degrees(a)), c='#b88f34', mat='paint', n=5)
    for s in (-1, 1): p.ball((.045, .03, .045), (-.13, s * .14, .3), c='white', n=10); p.ball((.028, .02, .028), (-.14, s * .165, .305), c='black', n=8); p.leaf(.12, .1, (.02, s * .18, .22), c='#f0d27a', yaw=s * 50, pitch=-10, n=3, shape='petal')
    p.prism([(0, .04), (.12, .08), (.12, -.08), (0, -.04)], .018, (.2, .009, .24), rot=(90, 0, 0), c='#f0d27a', mat='leaf', r=.003, seg=1); p.ball((.02, .03, .018), (-.215, 0, .22), c='#c96f5a', n=8)
@prop('fish-seahorse', cat='fish')
def seahorse(p):
    pts = [(-.1, 0, .5), (.0, 0, .54), (.05, 0, .44), (.0, 0, .32), (.04, 0, .2), (.06, 0, .1), (0, 0, .05), (-.05, 0, .1), (-.02, 0, .14)]; p.tube(pts, [.045, .07, .05, .075, .055, .035, .026, .02, .01], c='#f2b04a', mat='stone', n=10, smooth=4); p.tube([(-.12, 0, .5), (-.22, 0, .47)], [.03, .022], c='#f2b04a', mat='stone', n=8, smooth=1); [p.ball(.02, (-.03, s * .062, .55), c='black', n=8) for s in (-1, 1)]; [p.ball(.022, (.05 + math.sin(i) * .02, 0, .6 - i * .075), c='#e08a35', n=6) for i in range(5)]
@prop('fish-squid', cat='fish')
def squid(p):
    p.lathe([(0, 0), (.09, .02), (.11, .16), (.08, .34), (0, .44)], (-.02, 0, .16), rot=(0, 90, 0), c='#f3ded6', mat='slime', n=18, smooth=2); p.prism([(0, .15), (.12, 0), (0, -.15), (-.1, 0)], .02, (.33, 0, .16), c='#eac4bb', mat='slime', r=.004, seg=1); [p.ball(.032, (-.07, s * .075, .19), c='black', n=10) for s in (-1, 1)]; [p.tube([(-.06, math.cos(i) * .05, .16 + math.sin(i) * .05), (-.22, math.cos(i) * .09, .13 + math.sin(i) * .08), (-.36, math.cos(i) * .06, .1 + math.sin(i) * .12)], [.024, .018, .007], c='#eac4bb', mat='slime', n=6) for i in range(8)]
@prop('fish-octopus', cat='fish')
def octopus(p):
    p.ball((.19, .18, .22), (0, 0, .34), c='#e2604e', mat='slime', n=22); [p.tube([(math.cos(a) * .1, math.sin(a) * .1, .18), (math.cos(a) * .26, math.sin(a) * .26, .06), (math.cos(a) * .4, math.sin(a) * .4, .05), (math.cos(a + .2) * .44, math.sin(a + .2) * .44, .13)], [.065, .05, .034, .012], c='#e2604e', mat='slime', n=8) for a in [i * .785 + .4 for i in range(8)]]
    for s in (-1, 1): p.ball((.045, .03, .05), (s * .08, -.16, .32), c='white', n=10); p.ball((.022, .02, .032), (s * .08, -.186, .32), c='black', n=8)
@prop('fish-eel', cat='fish')
def eel(p): p.tube([(-.42, 0, .1), (-.25, .1, .09), (0, -.06, .09), (.24, .08, .09), (.46, 0, .09)], [.06, .07, .066, .05, .012], c='#6d6248', mat='slime', n=12, smooth=5); [p.ball(.014, (-.44, s * .04, .135), c='black', n=8) for s in (-1, 1)]
@prop('fish-boot', cat='junk')
def boot(p): p.lathe([(0, 0), (.13, 0), (.125, .3), (.15, .34), (.12, .34), (.1, .1), (0, .1)], (.08, 0, .04), c='#7f6a4a', mat='cloth', n=18); p.ball((.2, .115, .1), (-.06, 0, .1), c='#7f6a4a', mat='cloth', n=16); p.box(.42, .22, .05, (-.03, 0, 0), c='#4d4030', mat='paint', r=.024)

# ---- insects: seen from above, head towards -y ------------------------------------------------------
def body(p, c, L=.22, r=.03, head=.034, z=.06, feel=True):
    p.ball((r, L * .3, r), (0, .06, z), c=c, mat='plush', n=10); p.ball((r * 1.15, r * 1.5, r * 1.1), (0, -.05, z + .006), c=c, mat='plush', n=10); p.ball(head, (0, -.12, z + .01), c=c, n=10); [p.ball(head * .42, (s * head * .7, -.135, z + .022), c='black', n=6) for s in (-1, 1)]
    if feel: [p.tube([(s * .012, -.14, z + .02), (s * .05, -.22, z + .07), (s * .08, -.25, z + .08)], [.005, .004, .007], c='black', mat='paint', n=4) for s in (-1, 1)]
def wings(p, c, edge, spot=None, z=.075, S=1.0, tails=False, up=22):
    for s in (-1, 1):
        with p.part('wing' + 'lr'[s > 0], (s * .015, -.02, z)):
            for (cx, cy, rx, ry, a) in ((.16, -.09, .17, .12, -28), (.12, .09, .12, .11, 30)):
                for k, (g, cc, dz) in enumerate(((1.0, edge, 0), (.8, c, .006))): p.ball((rx * g * S, ry * g * S, .006), (s * (cx * S + .0), cy * S, z + dz + cx * S * math.tan(math.radians(up))), c=cc, mat='leaf', n=16, rot=(0, -s * up, s * a))
                if spot: p.ball((.03 * S, .03 * S, .006), (s * cx * S * 1.3, cy * S, z + .014 + cx * S * 1.3 * math.tan(math.radians(up))), c=spot, mat='leaf', n=8, rot=(0, -s * up, 0))
            if tails: p.ball((.02, .07, .006), (s * .14 * S, .22 * S, z + .05), c=edge, mat='leaf', n=8, rot=(0, -s * up, s * 16))
B = lambda id, c, edge, spot=None, **k: prop('bug-' + id, cat='bug')(lambda p: (body(p, '#4a3f3a'), wings(p, c, edge, spot, **k)))
B('white', '#fdfbf3', '#e8e4d4', '#6b6b6b', S=.9); B('yellow', '#ffe04d', '#f2b92f', '#d9832f', S=.9); B('swallowtail', '#fff0a8', '#33302e', '#e2703a', S=1.25, tails=True); B('bluebottle', '#5fd3d8', '#25323a', None, S=1.15, tails=True); B('monarch', '#f5923a', '#33302e', 'white', S=1.2); B('emperor', '#5a6fe0', '#26243c', '#dfe6ff', S=1.3); B('moth', '#cdb597', '#8d7658', '#f2e4c4', S=1.1, up=8)
def dragonfly(p, c):
    p.tube([(0, -.04, .07), (0, .16, .075), (0, .36, .08)], [.026, .017, .013], c=c, mat='paint', n=8); p.ball((.035, .05, .035), (0, -.06, .075), c=c, n=10); [p.ball(.03, (s * .022, -.13, .08), c='#3a5a3a', n=10) for s in (-1, 1)]
    for s in (-1, 1):
        with p.part('wing' + 'lr'[s > 0], (s * .015, -.03, .09)): [p.ball((.17, .034, .005), (s * .18, y, .095), c='#cfeaf2', mat='jelly', n=12, rot=(0, 0, s * a)) for y, a in ((-.08, -10), (.03, 12))]
prop('bug-reddragon', cat='bug')(lambda p: dragonfly(p, '#d9433a')); prop('bug-bluedragon', cat='bug')(lambda p: dragonfly(p, '#4f8fd0'))
def beetle(p, c, L=.16, W=.1, H=.085, horn=None, mat='paint', leg='black', spots=None, split=True):
    p.ball((W, L, H), (0, .05, .07), c=c, mat=mat, n=18); p.ball((W * .85, W * .55, H * .8), (0, -L * .72, .066), c=c if not spots else 'black', mat=mat, n=14); p.ball((W * .5, W * .4, H * .5), (0, -L * 1.05, .055), c=leg, mat=mat, n=10)
    if split: p.box(.006, L * 1.5, .004, (0, .07, .07 + H * .96), c=leg, mat='paint', r=0, cuts=False)
    for s in (-1, 1):
        for i, y in enumerate((-.08, .03, .12)): p.tube([(s * W * .7, y, .05), (s * (W + .06), y + (i - 1) * .05, .07), (s * (W + .1), y + (i - 1) * .1, 0)], [.012, .01, .006], c=leg, mat='paint', n=5, smooth=2)
        if horn == 'jaw': p.tube([(s * .03, -L * 1.2, .06), (s * .11, -L * 1.2 - .1, .07), (s * .05, -L * 1.2 - .2, .08)], [.018, .018, .006], c=leg, mat=mat, n=7)
    if horn == 'horn': p.tube([(0, -L * 1.1, .07), (0, -L * 1.1 - .13, .12), (0, -L * 1.1 - .2, .2)], [.024, .02, .014], c=c, mat=mat, n=8); [p.tube([(0, -L * 1.1 - .19, .19), (s * .05, -L * 1.1 - .23, .24)], [.014, .006], c=c, mat=mat, n=6) for s in (-1, 1)]
    if spots: [p.ball((.02, .02, .006), (x, y, .07 + H * math.sqrt(max(0, 1 - (x / W) ** 2 - ((y - .05) / L) ** 2)) * .99), c=spots, n=8) for x, y in ((-.045, 0), (.045, 0), (-.05, .1), (.05, .1), (0, -.04))]
BT = lambda id, c, **k: prop('bug-' + id, cat='bug')(lambda p: beetle(p, c, **k))
BT('rhino', '#6b3a22', L=.17, horn='horn', leg='#3a2015'); BT('stag', '#3b3230', L=.17, horn='jaw', leg='#2a2322'); BT('jewel', '#37b06a', L=.17, W=.075, mat='metal', leg='#2b4a38'); BT('ladybug', '#e2453a', L=.1, W=.095, H=.08, spots='black'); BT('scarab', '#e0a93a', L=.13, W=.1, mat='metal', leg='#6b4a18')
@prop('bug-firefly', cat='bug')
def firefly(p): beetle(p, '#3c3a38', L=.12, W=.055, H=.05); p.ball((.05, .06, .045), (0, .16, .065), c='#d8ff6a', mat='glow', n=12)
@prop('bug-cicada', cat='bug')
def cicada(p): beetle(p, '#6f7a3c', L=.15, W=.075, H=.07, split=False); [p.ball((.055, .17, .006), (s * .07, .1, .12), c='#e6efd0', mat='jelly', n=12, rot=(0, s * 24, s * 12)) for s in (-1, 1)]; [p.ball(.024, (s * .055, -.16, .075), c='#b8443a', n=8) for s in (-1, 1)]
def hopper(p, c, long=.2):
    p.ball((.045, .17, .05), (0, .03, .09), c=c, n=14); p.ball((.045, .055, .055), (0, -.13, .105), c=c, n=12); [p.ball(.018, (s * .04, -.15, .125), c='black', n=8) for s in (-1, 1)]
    for s in (-1, 1): p.tube([(s * .04, .06, .09), (s * .09, .16, .22), (s * .1, .24, 0)], [.03, .018, .008], c=c, mat='paint', n=6, smooth=2); p.tube([(s * .035, -.06, .07), (s * .1, -.1, 0)], [.012, .007], c=c, mat='paint', n=5, smooth=1); p.tube([(s * .015, -.17, .14), (s * .07, -.17 - long * .6, .2), (s * .1, -.17 - long, .18)], [.006, .004, .002], c=c, mat='paint', n=4)
prop('bug-hopper', cat='bug')(lambda p: hopper(p, '#7fb84a')); prop('bug-cricket', cat='bug')(lambda p: hopper(p, '#6b4a32', .3))
@prop('bug-mantis', cat='bug')
def mantis(p):
    p.ball((.045, .16, .04), (0, .12, .1), c='#86bf52', n=14); p.tube([(0, 0, .1), (0, -.12, .18), (0, -.18, .22)], [.03, .024, .02], c='#86bf52', mat='paint', n=8); p.ball((.05, .03, .035), (0, -.2, .24), c='#86bf52', n=10); [p.ball(.017, (s * .042, -.215, .25), c='#33402a', n=8) for s in (-1, 1)]
    for s in (-1, 1): p.tube([(s * .02, -.13, .18), (s * .09, -.22, .13), (s * .06, -.3, .26), (s * .05, -.24, .2)], [.014, .022, .014, .005], c='#86bf52', mat='paint', n=6, smooth=2); [p.tube([(s * .03, y, .09), (s * .12, y + .02, .13), (s * .16, y + .04, 0)], .008, c='#6ea33f', mat='paint', n=5) for y in (.04, .16)]
@prop('bug-bee', cat='bug')
def bee(p):
    b = p.ball((.075, .11, .075), (0, .04, .11), c='yellow', mat='plush', n=20); p.paint(b, lambda co, n, c: '#3a322c' if int((co.y + 1) / .045) % 2 else None, hard=True); p.ball(.055, (0, -.085, .115), c='yellow', mat='plush', n=12); [p.ball(.016, (s * .032, -.13, .13), c='black', n=8) for s in (-1, 1)]
    for s in (-1, 1):
        with p.part('wing' + 'lr'[s > 0], (s * .02, .0, .17)): p.ball((.09, .05, .005), (s * .1, .02, .2), c='#e6f6fb', mat='jelly', n=12, rot=(0, -s * 24, s * 18))
@prop('bug-snail', cat='bug')
def snail(p): p.tube([(0, -.2, .1), (0, -.13, .045), (0, .06, .035), (0, .22, .02)], [.034, .04, .045, .012], c='#e6cba0', mat='slime', n=10); p.tube([(0, .02 + math.cos(i * .5) * .11 * (1 - i / 26), .15 + math.sin(i * .5) * .11 * (1 - i / 26)) for i in range(24)], [.055 * (1 - i / 27) for i in range(24)], c='#b87a4a', mat='paint', n=9, smooth=1); [p.tube([(s * .015, -.21, .12), (s * .04, -.25, .2)], [.009, .006], c='#e6cba0', mat='slime', n=5, smooth=1) for s in (-1, 1)]; [p.ball(.013, (s * .04, -.25, .21), c='black', n=6) for s in (-1, 1)]
@prop('bug-spider', cat='bug')
def spider(p): p.ball((.075, .09, .07), (0, .07, .1), c='#5a4a5e', mat='plush', n=14); p.ball((.05, .05, .045), (0, -.05, .09), c='#6d5a72', mat='plush', n=12); [p.ball(.013, (s * .02, -.095, .1), c='white', n=6) for s in (-1, 1)]; [p.tube([(s * .04, -.03, .09), (s * .13, -.12 + i * .08, .16), (s * .2, -.18 + i * .12, 0)], .009, c='#4a3c4e', mat='paint', n=5) for s in (-1, 1) for i in range(4)]
