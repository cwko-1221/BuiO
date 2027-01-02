"""Furniture, sets 6 to 10."""
from furniture_a import *

def planter(p, x, w, d, h, c='oakl'):
    for z in (0, h / 2):
        p.box(w, d, h / 2 - .01, (x, 0, z), c=c, r=.018, jitter=.06)
    for sx in (-1, 1):
        for sy in (-1, 1): p.box(.08, .08, h + .03, (x + sx * (w / 2 - .02), sy * (d / 2 - .02), 0), c='oak', r=.02)
    p.box(w - .1, d - .1, .03, (x, 0, h - .015), c='soil', mat='stone', r=.01)

def flower(p, at, c, r=.07, h=.2, petals=6, eye='yellow', tilt=0, yaw=0):
    x, y, z = at; q = (x + math.cos(yaw) * tilt, y + math.sin(yaw) * tilt, z + h)
    p.tube([at, ((x + q[0]) / 2, (y + q[1]) / 2, z + h * .6), q], .009, c='leafd', mat='leaf', smooth=2, n=5, caps=False)
    for i in range(petals): p.leaf(r, r * .8, q, c=c, yaw=i * 360 / petals + yaw * 57, pitch=24, droop=36, n=3, shape='petal', fold=.1, jitter=.08)
    p.ball((r * .3, r * .3, r * .2), (q[0], q[1], q[2] + r * .12), c=eye, mat='plush', n=8)

# ---- 6  candy-workshop: green -------------------------------------------------------
@piece('candy-workshop-1', (3, 1), 'seat', seat=[[-.45, .5, 0, 0], [.45, .5, 0, 0]])
def planter_bench(p):
    for x in (-1.12, 1.12): planter(p, x, .62, .74, .56)
    for y in (-.2, 0, .2): p.box(1.66, .17, .07, (0, y, .42), c='oakl', r=.02, jitter=.06)
    p.box(1.6, .5, .07, (0, 0, .34), c='oak', r=.02)
    rnd = random.Random(4)
    for x, cols, n in ((-1.12, ('white', 'white', 'yellow'), 9), (1.12, ('lilac', 'lilac', 'pink'), 10)):
        for i in range(n): a = i * 2.4; r = .06 + .19 * math.sqrt(i / n); flower(p, (x + math.cos(a) * r, math.sin(a) * r * 1.1, .55), cols[i % 3], h=rnd.uniform(.16, .32), r=.085, yaw=a, tilt=.05)
        leaves(p, (x, 0, .54), 16, .34, .1, seed=int(x * 10) + 20, pitch=(20, 70), droop=(50, 90))

@piece('candy-workshop-2', (4, 3), 'rug', layer='rug')
def leaf_rug(p): rug(p, 3.8, 2.8, 'rug-leaf', edge='cream', rc=.14)

@piece('candy-workshop-3', (1, 1), 'plant', small=1)
def succulent(p):
    pot(p, .24, .34, r0=.7)
    for k, (n, L, pi) in enumerate(((9, .32, 14), (8, .29, 34), (7, .24, 54), (5, .18, 72))):
        for i in range(n):
            a = math.radians(i * 360 / n + k * 20); dx, dy = math.cos(a), math.sin(a)
            b = p.lathe([(0, 0), (.035, .02), (.062, L * .45), (.05, L * .78), (.012, L), (0, L * 1.01)], (dx * .03, dy * .03, .33 + k * .02), c=['sage', '#9cc3a0', '#a9d3ad', '#c0e2bd'][k], mat='leaf', n=8, smooth=2, scale=(.45, 1, 1), rot=(0, 90 - pi, math.degrees(a)), sharp=180)
            p.paint(b, lambda co, nn, c, L=L: tuple(a0 + (b2 - a0) * min(1, max(0, (math.sqrt(co.x ** 2 + co.y ** 2 + (co.z - .33) ** 2) / L - .8) * 4)) for a0, b2 in zip(c, col('pink'))))

@piece('candy-workshop-4', (1, 1), 'plant')
def palm(p):
    basket(p, .32, .46); p.lathe([(.28, .4), (0, .43)], c='soil', mat='stone', n=18)
    rnd = random.Random(2)
    for i in range(11):
        a = i * 137.5; t = i / 10; L = .95 - .15 * t; pitch = 50 + 34 * t; ar = math.radians(a); pts = []; q = Vector((0, 0, .42)); an = math.radians(pitch)
        for s in range(7): pts.append(tuple(q)); q = q + Vector((math.cos(an) * math.cos(ar), math.cos(an) * math.sin(ar), math.sin(an))) * L / 6; an -= math.radians(13)
        p.tube(pts, [.016] * 5 + [.01, .005], c='leafd', mat='leaf', n=5, smooth=1, caps=False)
        for s in range(2, 7):
            P = pts[s]; k = 1 - abs(s - 4) / 5
            for side in (-1, 1): p.leaf(.36 * k + .1, .075, P, c='leaf', yaw=a + side * (62 - s * 5), pitch=20 - s * 4, droop=46, n=3, shape='blade', jitter=.14, fold=.3)
        p.leaf(.24, .06, pts[-1], c='leafl', yaw=a, pitch=math.degrees(an), droop=30, n=3, shape='blade')

@piece('candy-workshop-5', (1, 1), 'plant', sound='water')
def watering_can(p):
    legs(p, .56, .56, .42, r=.045, inset=.08, splay=.05); p.cyl(.33, .07, (0, 0, .4), c='oakl', n=30)
    z = .47; p.lathe([(0, 0), (.21, 0), (.225, .02), (.215, .32), (.2, .34), (.14, .345), (.13, .3), (0, .3)], (0, 0, z), c='#a9c3cf', mat='metal', n=28)
    for h in (.08, .27): p.tube([(math.cos(a) * .223, math.sin(a) * .223, z + h) for a in [i / 20 * 6.2832 for i in range(20)]], .009, c='#a9c3cf', mat='metal', closed=True, smooth=1, n=5)
    p.tube([(-.2, 0, z + .08), (-.34, 0, z + .16), (-.45, 0, z + .36)], [.05, .035, .028], c='#a9c3cf', mat='metal', n=10); p.lathe([(.028, 0), (.075, .07), (.08, .09), (0, .1)], (-.45, 0, z + .34), rot=(0, -38, 0), c='#a9c3cf', mat='metal', n=16)
    p.tube([(.19, 0, z + .28), (.34, 0, z + .3), (.36, 0, z + .14), (.21, 0, z + .06)], .02, c='#a9c3cf', mat='metal'); p.tube([(-.13, 0, z + .33), (-.1, 0, z + .5), (.1, 0, z + .5), (.15, 0, z + .33)], .02, c='#a9c3cf', mat='metal')

@piece('candy-workshop-6', (2, 1), 'plant', tall=1)
def plant_shelf(p):
    for s in (-1, 1):
        for y in (-.3, .3): p.box(.07, .07, 1.5, (s * .84, y, 0), c='oak', r=.02)
        for z in (.2, .84, 1.36): p.box(.05, .56, .05, (s * .84, 0, z), c='oak', r=.014)
    for z in (.24, .88): p.box(1.76, .66, .06, (0, 0, z), c='oakl', r=.018)
    p.box(1.8, .7, .06, (0, 0, 1.42), c='oakl', r=.02)
    items = [(-.58, .3, 'cream', 'leaf', 16, .3, 1), (0, .3, 'terra', 'leafd', 14, .26, 2), (.58, .3, 'sage', 'leafl', 14, .28, 3), (-.55, .94, 'terra', 'leafl', 14, .28, 4), (.04, .94, 'cream', 'leaf', 12, .24, 5), (.6, .94, 'cream', 'leafd', 16, .3, 6), (-.5, 1.48, 'cream', 'leaf', 18, .4, 7), (.5, 1.48, 'terra', 'leafl', 16, .34, 8)]
    for x, z, pc, lc, n, L, sd in items: pot(p, .15, .22, (x, 0, z), c=pc); leaves(p, (x, 0, z + .19), n, L, .12, c=lc, seed=sd, droop=(50, 110))
    p.lathe([(0, 0), (.1, .02), (.13, .14), (.12, .28), (.06, .36), (0, .37)], (0, 0, 1.6), c='leaf', mat='plush', n=12, smooth=2); pot(p, .14, .2, (0, 0, 1.48), c='sky')

@piece('candy-workshop-7', (1, 1), 'plant', layer='wall')
def hanging_vine(p):
    p.box(.1, .16, .1, (0, -.08, .6), c='oak', r=.02); p.tube([(0, -.14, .66), (0, -.3, .68), (0, -.32, .6)], .018, c='brass', mat='metal')
    for a in (30, 150, 270): p.tube([(0, -.32, .6), (math.cos(math.radians(a)) * .17, -.32 + math.sin(math.radians(a)) * .17, .16)], .009, c='rope', mat='cloth', smooth=0, n=5)
    p.lathe([(0, 0), (.1, .01), (.17, .1), (.19, .2), (.175, .21), (.16, .16), (0, .16)], (0, -.32, .0), c='cream', mat='paint', n=24, smooth=2); rnd = random.Random(5)
    for i in range(9):
        a = i / 9 * 6.28 + .3; L = rnd.uniform(.35, .95); x, y = math.cos(a), math.sin(a)
        if y > .4: L *= .5
        pts = [(x * .12, -.32 + y * .12, .2), (x * .24, -.32 + y * .2, .2), (x * .29, -.32 + y * .24, .05), (x * .3, -.32 + y * .24, .1 - L)]; p.tube(pts, .008, c='leafd', mat='leaf', n=4, smooth=3, caps=False)
        path = spline(pts, 5)
        for k, q in enumerate(path[2:]): p.leaf(.13, .105, q, c=['leaf', 'leafl'][k % 2], yaw=math.degrees(a) + (55 if k % 2 else -55), pitch=6, droop=70, n=3, jitter=.12)
    leaves(p, (0, -.32, .18), 12, .24, .11, seed=6)

@piece('candy-workshop-8', (1, 1), 'plant', small=1)
def terrarium(p):
    p.lathe([(0, .01), (.24, .01), (.27, .05), (.27, .42), (.24, .5), (.17, .55), (.165, .62)], c='#d8f0f0', mat='glass', n=30, smooth=2)
    p.lathe([(0, .03), (.24, .03), (.245, .1), (.2, .13), (0, .15)], c='soil', mat='stone', n=22); p.cyl(.18, .09, (0, 0, .61), c='oak', n=24)
    for x, y, r in ((-.09, -.06, .1), (.09, .05, .11), (.05, -.12, .07), (-.12, .08, .08)): p.blob((r, r, r * .7), (x, y, .14), c='moss', mat='leafy', sub=2, amp=.1)
    p.blob((.07, .06, .05), (.14, -.08, .16), c='stone', mat='stone', sub=2, amp=.12); p.tube([(-.12, 0, .14), (0, .02, .26), (.12, 0, .38)], [.02, .016, .01], c='brown', n=6); leaves(p, (-.05, .05, .16), 12, .22, .07, seed=9, pitch=(40, 85))

@piece('candy-workshop-9', (1, 1), 'plant', small=1)
def bonsai(p):
    p.slab(.64, .44, .15, (0, 0, .04), rc=.12, c='teal', mat='paint', r=.03, seg=3, cuts=False); [p.box(.09, .3, .05, (s * .2, 0, 0), c='teal', mat='paint', r=.012) for s in (-1, 1)]
    p.slab(.56, .36, .03, (0, 0, .175), rc=.1, c='moss', mat='leafy', r=.012, cuts=False)
    p.tube([(.05, 0, .18), (-.06, .0, .34), (.07, .02, .5), (-.02, 0, .66), (.03, 0, .84)], [.075, .06, .05, .036, .02], c='brown', n=10); p.tube([(-.04, 0, .36), (-.2, -.02, .44), (-.28, 0, .5)], [.035, .026, .015], c='brown'); p.tube([(.06, 0, .5), (.2, .02, .58), (.28, .02, .62)], [.032, .024, .014], c='brown')
    for x, y, z, r in ((-.28, 0, .53, .17), (.29, .02, .66, .17), (.03, 0, .9, .2), (-.12, .03, .74, .13), (.12, -.04, .8, .12)):
        p.blob((r, r * .85, r * .48), (x, y, z), c='leafd', mat='leafy', sub=3, amp=.16, freq=6); p.blob((r * .82, r * .7, r * .36), (x - .01, y - .01, z + r * .2), c='leaf', mat='leafy', sub=3, amp=.18, freq=7)

@piece('candy-workshop-10', (1, 1), 'plant')
def garden_tools(p):
    b = p.soft(.6, .4, .8, (-.04, .06, 0), c='cream', mat='cloth', r=.09, bulge=.05, n=9, wrinkle=.03); p.paint(b, lambda co, n, c: 'green' if co.z > .66 or co.z < .12 else None, hard=True)
    p.box(.6, .16, .1, (-.04, .06, .76), c='green', mat='cloth', r=.03); p.decal(.4, .4, 'sprout', (-.04, -.195, .4))
    p.tube([(.3, -.2, .46), (.33, -.25, .7)], [.035, .045], c='orange', mat='paint', smooth=1, n=10); p.tube([(.29, -.185, .47), (.26, -.15, .34)], .014, c='greyd', mat='metal', smooth=0, n=6)
    p.leaf(.34, .2, (.265, -.155, .36), c='grey', mat='metalleaf', yaw=95, pitch=-72, droop=0, n=4, fold=.4)
    pot(p, .15, .2, (-.32, -.3, 0), c='terra'); leaves(p, (-.32, -.3, .18), 5, .16, .09, c='leafl', seed=2)

# ---- 7  lava-den: light ----------------------------------------------------------------
def tablelamp(p, x, y, z, body, sh='#fff0c8', k=1):
    p.cyl(.12 * k, .03, (x, y, z), c='oak', n=20); p.lathe([(.06, .02), (.13, .08), (.145, .15), (.1, .24), (.035, .29), (.03, .34), (0, .34)], (x, y, z), c=body, mat='paint', n=24, smooth=3, scale=(k, k, k)); shade(p, .22 * k, .15 * k, .26 * k, (x, y, z + .32 * k), c=sh)

@piece('lava-den-1', (3, 1), 'light', surf=.52, light=dict(y=1.0, c='#ffd79a', p=1.2), switch=1)
def display_bench(p):
    for s in (-1, 1): p.tube([(s * 1.16, -.26, 0), (s * 1.04, -.16, .42)], [.055, .075], c='oak', smooth=0, n=10); p.tube([(s * 1.16, .26, 0), (s * 1.04, .16, .42)], [.055, .075], c='oak', smooth=0, n=10)
    p.slab(2.8, .76, .11, (0, 0, .41), rc=.12, c='oakl', r=.04, seg=3); tablelamp(p, -1.0, .06, .52, 'sage', k=1.25); tablelamp(p, 1.0, .06, .52, 'coral', k=1.25)

@piece('lava-den-2', (3, 3), 'rug', layer='rug')
def sunburst(p): rug(p, 2.9, 2.9, 'rug-sun', edge='coral', disc=True)

@piece('lava-den-3', (1, 1), 'light', light=dict(y=.7, c='#ffcf85', p=1.1), switch=1)
def paper_lantern(p):
    for a in (45, 135, 225, 315): p.tube([(math.cos(math.radians(a)) * .22, math.sin(math.radians(a)) * .22, 0), (math.cos(math.radians(a)) * .17, math.sin(math.radians(a)) * .17, .12)], .035, c='walnut', smooth=0)
    p.cyl(.2, .06, (0, 0, .11), c='walnut', n=24); pr = []
    for i in range(29): t = i / 28; r = .2 + .17 * math.sin(math.pi * t) ** .7; pr.append((r - (.008 if i % 2 else 0), .17 + t * .95))
    p.lathe(pr, c='#ffeab8', mat='glow', n=30, sharp=180)
    for i in range(2, 28, 4): t = i / 28; r = .2 + .17 * math.sin(math.pi * t) ** .7; p.tube([(math.cos(a) * r, math.sin(a) * r, .17 + t * .95) for a in [k / 24 * 6.2832 for k in range(24)]], .006, c='#d9b277', mat='wood', closed=True, smooth=1, n=4)
    p.cyl(.2, .07, (0, 0, 1.11), c='walnut', n=24)

@piece('lava-den-4', (1, 1), 'light', small=1, light=dict(y=.5, c='#ffbf6b', p=.8), switch=1)
def candles(p):
    p.lathe([(0, 0), (.42, 0), (.45, .02), (.45, .07), (.42, .075), (.4, .045), (0, .045)], c='oak', mat='wood', n=36)
    candle(p, .115, .42, (-.1, .1, .045), 'cream'); candle(p, .1, .28, (.17, .04, .045), 'coral'); candle(p, .085, .15, (.02, -.2, .045), 'cream')
    for i, a in enumerate((190, 220, 250, 330, 350, 20)): p.leaf(.2, .12, (math.cos(math.radians(a)) * .24, math.sin(math.radians(a)) * .24, .06), c='saged', yaw=a, pitch=22, droop=30, n=3)

@piece('lava-den-5', (1, 1), 'light', light=dict(y=2.0, c='#ffe0ac', p=1.3), switch=1)
def torchiere(p):
    p.lathe([(0, 0), (.24, 0), (.25, .03), (.2, .06), (.05, .09), (.03, .13), (.03, 1.7), (.06, 1.74), (.03, 1.78), (0, 1.78)], c='brass', mat='metal', n=26, sharp=70); p.ball(.05, (0, 0, .9), c='brass', mat='metal', n=12)
    p.lathe([(.04, 0), (.12, .05), (.3, .2), (.36, .27), (.35, .28), (.28, .21), (.1, .07), (0, .06)], (0, 0, 1.76), c='#fff0c8', mat='glow', n=32, smooth=2)

@piece('lava-den-6', (2, 1), 'light', surf=1.96, tall=1, light=dict(y=1.0, c='#ffdca0', p=.9, z=.5), switch=1)
def display_cabinet(p):
    legs(p, 1.72, .72, .16, r=.06, inset=.1, splay=0); n0 = len(p.bms); case(p, 1.72, .72, 1.78, (.55, 1.1), c='oak', back='oakl'); [bm.transform(Matrix.Translation((0, 0, .14))) for bm, *_ in p.bms[n0:]]
    p.box(1.5, .02, 1.5, (0, .3, .26), c='#ffe9b8', mat='glow', r=.004, cuts=False)
    for s in (-1, 1):
        x = s * .41
        for a in (-1, 1): p.box(.075, .05, 1.56, (x + a * .365, -.35, .24), c='oakl', r=.016)
        for z in (.24, 1.72): p.box(.78, .05, .085, (x, -.35, z), c='oakl', r=.016)
        p.box(.66, .012, 1.42, (x, -.345, .32), c='#dff2f0', mat='glass', r=.002, seg=1, cuts=False); knob(p, (x - s * .33, -.375, 1.0), c='brass', mat='metal')
    for x, z, c in ((-.45, .74, 'coral'), (.45, .74, 'sage'), (-.45, 1.29, 'sky'), (.45, .24, 'yellow')): p.lathe([(0, 0), (.08, 0), (.13, .1), (.11, .22), (.05, .28), (.065, .34), (.05, .34), (0, .3)], (x, 0, z), c=c, mat='paint', n=20, smooth=2)
    bear(p, .42, at=(.42, 0, 1.29)); pot(p, .1, .13, (-.42, 0, .26), c='cream'); leaves(p, (-.42, 0, .38), 10, .2, .09, seed=3)

@piece('lava-den-7', (1, 1), 'light', layer='wall', light=dict(y=0, c='#ffd890', p=.7, z=.3), switch=1)
def fairy(p):
    w = 2.0; pts = [(-w / 2 + w * i / 10, -.05 - .02 * (i % 2), .3 - .42 * (1 - ((i - 5) / 5) ** 2)) for i in range(11)]; p.tube(pts, .012, c='greend', mat='cloth', n=5, smooth=3)
    for x in (-w / 2, w / 2): p.ball(.035, (x, -.04, .3), c='brass', mat='metal', n=8)
    for i, q in enumerate(spline(pts, 1)):
        if 0 < i < 10: p.cyl(.02, .05, (q[0], q[1], q[2] - .06), c='greend', mat='paint', n=8, b=.004); p.lathe([(0, 0), (.04, .03), (.045, .07), (.02, .115), (0, .12)], (q[0], q[1], q[2] - .17), c=['#ffe59a', '#ffc98a', '#fff0c0'][i % 3], mat='glow', n=12, smooth=2)

@piece('lava-den-8', (1, 1), 'light', small=1, light=dict(y=.62, c='#ffd79a', p=.9), switch=1)
def table_lamp(p): tablelamp(p, 0, 0, 0, 'yellow', k=1.35)

@piece('lava-den-9', (1, 1), 'light', small=1, light=dict(y=.5, c='#ff8fb0', p=.8), switch=1, lava=1)
def lava_lamp(p):
    p.lathe([(0, 0), (.16, 0), (.165, .02), (.075, .17), (.075, .2), (.13, .3), (0, .3)], c='grey', mat='metal', n=26); p.lathe([(.125, .29), (.145, .38), (.13, .6), (.085, .84), (0, .84)], c='#ff7fc0', mat='jelly', n=26, smooth=3)
    for i, (z, r, x) in enumerate(((.38, .085, .01), (.52, .062, -.04), (.65, .05, .035), (.75, .034, -.01))):
        with p.part(f'blob{i}', (x, 0, z)): p.ball((r, r, r * 1.25), (x, 0, z), c='#ffdf5a', mat='glow', n=14)
    p.lathe([(.088, .83), (.06, .98), (.03, 1.02), (0, 1.02)], c='grey', mat='metal', n=22, smooth=2)

@piece('lava-den-10', (1, 1), 'light', small=1, light=dict(y=.8, c='#e6d4ff', p=.7), switch=1, turn='ball', sparkle=1)
def mirror_ball(p):
    p.cyl(.2, .05, c='grey', mat='metal', n=26); p.cyl(.03, .36, (0, 0, .04), c='grey', mat='metal', n=10)
    with p.part('ball', (0, 0, .66)):
        n, m, R = 22, 11, .29; cols = ['#dfe6f5', '#c4cfe8', '#f4d9ea', '#cdeaf0', '#e9e0ff', '#fff3cf', '#aebbd8']; rnd = random.Random(3); bm = bmesh.new(); cl = {}
        for i in range(m):
            for j in range(n):
                def pt(a, b): t = math.pi * (a + .02) / m * .998; f = 2 * math.pi * b / n; return (math.sin(t) * math.cos(f) * R, math.sin(t) * math.sin(f) * R, .66 - math.cos(t) * R)
                g = .06; q = [pt(i + g, j + g), pt(i + g, j + 1 - g), pt(i + 1 - g, j + 1 - g), pt(i + 1 - g, j + g)]; bm.faces.new([bm.verts.new(v) for v in q]); cl[len(bm.faces) - 1] = rnd.choice(cols)
        bm.normal_update(); b = p.add(bm, 'mirror', 'white', sharp=1); lay = b.loops.layers.float_color['c']; b.faces.ensure_lookup_table()
        for k, f in enumerate(b.faces):
            f.smooth = False
            for l in f.loops: l[lay] = (*col(cl[k]), 1)
        p.ball(.282, (0, 0, .66), c='greyd', mat='metal', n=20)

# ---- 8  aurora-observatory: eating ----------------------------------------------------------
def stool(p, at, c='sage', h=.46, r=.27, wood='oak'):
    x, y, z = at
    for a in (45, 135, 225, 315): p.tube([(x + math.cos(math.radians(a)) * r * .95, y + math.sin(math.radians(a)) * r * .95, 0), (x + math.cos(math.radians(a)) * r * .62, y + math.sin(math.radians(a)) * r * .62, h)], [.035, .045], c=wood, smooth=0)
    p.cyl(r, .06, (x, y, h - .02), c=wood, n=28); p.lathe([(0, 0), (r * .92, 0), (r, .04), (r * .95, .08), (r * .6, .105), (0, .11)], (x, y, h + .035), c=c, mat='cloth', n=28, smooth=2)

@piece('aurora-observatory-1', (3, 2), 'table', surf=.82, surf_area=[-1.35, -.35, 1.35, .85], seat=[[-.6, .58, .66, 180], [.6, .58, .66, 180]])
def dining(p):
    y = .28
    for sx in (-1, 1):
        for sy in (-1, 1): p.box(.13, .13, .74, (sx * 1.16, y + sy * .4, 0), c='cream', mat='paint', r=.03, taper=(1.15, 1.15))
    p.box(2.4, .86, .12, (0, y, .64), c='cream', mat='paint', r=.02); p.slab(2.74, 1.18, .09, (0, y, .74), rc=.16, c='oakl', r=.035, seg=3); stool(p, (-.6, -.62, 0)); stool(p, (.6, -.62, 0))

@piece('aurora-observatory-2', (4, 3), 'rug', layer='rug')
def kitchen_mat(p): rug(p, 3.8, 2.8, 'rug-check', edge='sage', rc=.18)

@piece('aurora-observatory-3', (1, 1), 'seat', seat=[[0, .7, 0, 0]])
def round_stool(p): stool(p, (0, 0, 0), 'pink', h=.58, r=.36); p.tube([(math.cos(a) * .3, math.sin(a) * .3, .22) for a in [i / 24 * 6.2832 for i in range(24)]], .02, c='oak', closed=True, smooth=1, n=6)

def teapot(p, at, c, k=1):
    n0 = len(p.bms); p.lathe([(0, 0), (.08, 0), (.13, .05), (.135, .1), (.09, .17), (.05, .18), (0, .18)], c=c, mat='paint', n=22, smooth=2); p.lathe([(.055, 0), (.03, .03), (0, .035)], (0, 0, .175), c=c, mat='paint', n=16); p.ball(.018, (0, 0, .22), c='oak', mat='wood', n=8)
    p.tube([(-.11, 0, .06), (-.18, 0, .1), (-.21, 0, .17)], [.03, .02, .014], c=c, mat='paint'); p.tube([(.11, 0, .13), (.2, 0, .14), (.19, 0, .05), (.11, 0, .04)], .014, c=c, mat='paint')
    for bm, *_ in p.bms[n0:]: bm.transform(Matrix.Translation(Vector(at)) @ Matrix.Scale(k, 4))

def cup(p, at, c, r=.05): p.lathe([(0, 0), (r * .7, 0), (r, .05), (r * 1.02, .08), (r * .9, .08), (r * .8, .03), (0, .025)], at, c=c, mat='paint', n=16); p.tube([(at[0] + r, at[1], at[2] + .065), (at[0] + r * 1.7, at[1], at[2] + .055), (at[0] + r, at[1], at[2] + .02)], .008, c=c, mat='paint', n=5)

def jar(p, at, fill, r=.08, h=.2): p.lathe([(0, .005), (r, .005), (r, h * .8), (r * .8, h)], at, c='#e6f5f3', mat='glass', n=18); p.cyl(r * .86, h * .62, (at[0], at[1], at[2] + .01), c=fill, mat='stone', n=14); p.cyl(r * .85, .04, (at[0], at[1], at[2] + h - .01), c='oak', n=16, b=.01)

@piece('aurora-observatory-4', (2, 1), 'kitchen', surf=.94)
def tea_trolley(p):
    for sx in (-1, 1):
        for sy in (-1, 1): p.tube([(sx * .74, sy * .28, .12), (sx * .74, sy * .28, .98)], .03, c='mint', mat='paint', smooth=0); p.cyl(.09, .05, (sx * .74, sy * .28 + .025, .09), rot=(90, 0, 0), c='black', mat='paint', n=18, b=.015)
        p.tube([(sx * .74, -.28, .96), (sx * .74, -.28, 1.08), (sx * .74, .28, 1.08), (sx * .74, .28, .96)], .028, c='mint', mat='paint')
    for z in (.28, .86): p.slab(1.56, .66, .06, (0, 0, z), rc=.08, c='oakl', r=.02)
    teapot(p, (-.4, .02, .92), 'cream', 1.4); cup(p, (0, -.1, .92), 'pink', .07); cup(p, (.2, .1, .92), 'sky', .07)
    p.lathe([(0, 0), (.06, 0), (.09, .08), (.06, .17), (.07, .2), (.05, .2), (0, .15)], (.5, .02, .92), c='sage', mat='paint', n=16, smooth=2); [flower(p, (.5, .02, 1.08), 'white', h=.2, r=.07, yaw=i * 2.1, tilt=.09) for i in range(4)]
    for i, f in enumerate(('orange', 'pink', 'brown', 'yellow')): jar(p, (-.5 + i * .33, 0, .34), f, .11, .3)

@piece('aurora-observatory-5', (1, 1), 'kitchen', sound='water')
def dispenser(p):
    p.box(.56, .54, 1.0, (0, 0, .03), c='white', mat='paint', r=.06, seg=3); p.box(.42, .03, .4, (0, -.265, .46), c='#d6dde0', mat='paint', r=.02); p.box(.4, .12, .04, (0, -.28, .44), c='grey', mat='paint', r=.012)
    for x, c in ((-.09, 'red'), (.09, 'blue')): p.box(.07, .1, .07, (x, -.31, .74), c=c, mat='paint', r=.015); p.cyl(.018, .06, (x, -.33, .69), c='grey', mat='metal', n=8)
    p.lathe([(0, 0), (.1, 0), (.1, .05), (.22, .12), (.24, .16), (.24, .26), (.225, .29), (.24, .32), (.24, .46), (.2, .52), (0, .53)], (0, 0, 1.01), c='#9fd2f2', mat='glass', n=28, sharp=60); p.lathe([(0, .02), (.09, .02), (.2, .13), (.215, .2), (.215, .4), (0, .4)], (0, 0, 1.01), c='#5fb1e6', mat='water', n=22)

@piece('aurora-observatory-6', (2, 1), 'kitchen', surf=.94)
def kitchen_cup(p):
    p.box(1.74, .8, .78, (0, .02, .1), c='saged', mat='paint', r=.03); p.box(1.66, .7, .12, (0, .03, 0), c='brownd', r=.01); p.slab(1.9, .92, .09, (0, 0, .86), rc=.06, c='oakl', r=.03, seg=3)
    for s in (-1, 1): p.box(.78, .04, .64, (s * .42, -.38, .17), c='sage', mat='paint', r=.02); p.box(.58, .025, .46, (s * .42, -.4, .26), c='saged', mat='paint', r=.012); knob(p, (s * .12, -.41, .5), c='oakl')
    p.lathe([(0, 0), (.1, 0), (.12, .03), (.12, .24), (.1, .24), (.1, .05), (0, .05)], (-.6, .1, .95), c='cream', mat='paint', n=20)
    for i in range(3): a = i * 2; p.tube([(-.6, .1, 1.05), (-.6 + math.cos(a) * .1, .1 + math.sin(a) * .06, 1.36)], .014, c='oakl', smooth=0, n=6); p.ball((.04, .02, .06), (-.6 + math.cos(a) * .11, .1 + math.sin(a) * .066, 1.39), c='oakl', mat='wood', n=10)
    pot(p, .13, .18, (0, .12, .95), c='white'); bush(p, (0, .12, 1.2), .17, 8, seed=3, leaf=.12); p.lathe([(0, 0), (.11, 0), (.13, .03), (.13, .17), (.11, .2), (.05, .22), (0, .22)], (.55, .1, .95), c='pink', mat='paint', n=20); p.ball(.028, (.55, .1, 1.19), c='pink', mat='paint', n=8)

@piece('aurora-observatory-7', (1, 1), 'kitchen', layer='wall')
def jar_shelf(p):
    p.box(1.5, .3, .06, (0, -.15, -.12), c='oakl', r=.018)
    for s in (-1, 1): p.prism([(0, 0), (.24, 0), (.2, -.05), (.05, -.2), (0, -.22)], .05, (s * .56 - .025, 0, -.12), c='oak', r=.012, rot=(90, 0, -90))
    for i, f in enumerate(('green', 'orange', 'brown', 'yellow', 'red')): jar(p, (-.56 + i * .28, -.16, -.06), f, .1, .27)

@piece('aurora-observatory-8', (1, 1), 'kitchen', small=1)
def fruit_bowl(p):
    p.lathe([(0, .0), (.17, 0), (.18, .03), (.08, .06), (.08, .1), (.2, .14), (.36, .3), (.38, .38), (.36, .385), (.32, .3), (.16, .18), (0, .17)], c='cream', mat='paint', n=32, sharp=60)
    p.ball((.15, .15, .14), (.03, -.13, .4), c='red', mat='paint', n=18); p.ball(.13, (.2, .06, .4), c='orange', mat='paint', n=18); p.ball((.14, .14, .13), (-.04, .14, .42), c='leafl', mat='paint', n=18)
    for i in range(3): p.tube([(-.28, -.04 + i * .07, .56), (-.27, -.05 + i * .06, .42), (-.14, -.05 + i * .05, .34 + i * .03), (.0, -.02 + i * .04, .38)], [.02, .055, .058, .02], c='yellow', mat='paint', n=10)
    for i in range(9): a = i * 2.4; p.ball(.05, (.12 + math.cos(a) * .075, .12 + math.sin(a) * .07, .53 - (i % 3) * .035), c='plum', mat='paint', n=10)
    p.tube([(.03, -.13, .52), (.05, -.13, .59)], .01, c='brown', smooth=0, n=5); p.leaf(.1, .055, (.05, -.13, .56), yaw=20, pitch=30, n=3)

@piece('aurora-observatory-9', (1, 1), 'kitchen', sound='munch')
def bowls(p):
    p.slab(.94, .56, .03, rc=.12, c='mint', mat='paint', r=.012, cuts=False)
    for x, c, f, m in ((-.22, 'pink', 'brown', 'stone'), (.22, 'sky', '#6fc0ee', 'water')):
        p.lathe([(0, 0), (.21, 0), (.215, .02), (.17, .14), (.15, .15), (.13, .13), (0, .12)], (x, 0, .03), c=c, mat='paint', n=28); p.cyl(.135, .012, (x, 0, .148), c=f, mat=m, n=20, b=.003)
        if m == 'stone': [p.ball((.03, .03, .022), (x + math.cos(i * 2.4) * .035 * math.sqrt(i), math.sin(i * 2.4) * .035 * math.sqrt(i), .168), c=['brown', 'brownd', 'orange'][i % 3], mat='paint', n=8) for i in range(12)]

@piece('aurora-observatory-10', (1, 1), 'kitchen', small=1, steam=[0, .78], sound='boil')
def kettle(p):
    p.box(.56, .5, .16, (0, 0, 0), c='saged', mat='paint', r=.03); p.cyl(.05, .03, (.16, -.25, .08), rot=(90, 0, 0), c='brass', mat='metal', n=14, b=.008); p.cyl(.2, .03, (0, 0, .15), c='black', mat='metal', n=24)
    for i in range(10): a = i / 10 * 6.28; p.lathe([(0, 0), (.02, .015), (0, .06)], (math.cos(a) * .13, math.sin(a) * .13, .175), c='#7fc4ff', mat='flame', n=8)
    p.lathe([(0, 0), (.2, 0), (.25, .05), (.25, .14), (.17, .28), (.1, .32), (0, .32)], (0, 0, .22), c='pink', mat='paint', n=30, smooth=2); p.lathe([(.1, 0), (.08, .03), (0, .045)], (0, 0, .535), c='pink', mat='paint', n=20); p.ball(.03, (0, 0, .6), c='oak', mat='wood', n=10)
    p.tube([(-.2, 0, .32), (-.33, 0, .4), (-.38, 0, .52)], [.06, .04, .028], c='pink', mat='paint', n=12); p.tube([(-.18, 0, .46), (-.17, 0, .7), (.17, 0, .7), (.18, 0, .46)], .02, c='pink', mat='paint'); p.cyl(.036, .2, (-.1, 0, .715), rot=(0, 90, 0), c='oak', n=12)

# ---- 9  bamboo-room: fantasy ------------------------------------------------------------------
@piece('bamboo-room-1', (3, 2), 'bed', bed=[0, .3, 0, 90])
def hoard(p):
    rnd = random.Random(8); p.lathe([(0, 0), (1.32, 0), (1.3, .1), (1.12, .34), (.96, .42), (.8, .3), (.6, .2), (0, .18)], c='gold', mat='metal', n=36, squash=.68)
    p.soft(1.62, 1.02, .2, (0, 0, .16), c='cream', mat='plush', r=.095, bulge=.05, n=9, sag=.03)
    for i in range(150):
        a = rnd.random() * 6.283; k = rnd.uniform(.68, 1.0); x, y = math.cos(a) * 1.34 * k, math.sin(a) * .92 * k; z = .02 + .42 * (1 - abs(k - .78) / .3) * rnd.uniform(.75, 1.08) if k > .7 else .3
        z = max(.02, min(.5, z)); p.cyl(.095, .028, (x, y, z), c=rnd.choice(['gold', 'yellow', '#e8b53f']), mat='metal', n=12, b=.008, rot=(rnd.uniform(-34, 34), rnd.uniform(-34, 34), 0))
    for x, y, z, c in ((-1.05, -.45, .32, 'red'), (.9, -.56, .28, 'blue'), (1.12, .1, .4, 'green'), (-.5, .72, .45, 'plum'), (-.3, -.82, .16, '#4fc3d9')): p.blob(.075, (x, y, z), c=c, mat='gem', sub=1, amp=.02, sharp=10)
    n0 = len(p.bms); p.lathe([(.15, 0), (.17, .02), (.16, .05), (.17, .12), (.155, .12), (.145, .02)], c='yellow', mat='metal', n=24)
    for i in range(6): a = i / 6 * 6.283; p.lathe([(.04, 0), (0, .11)], (math.cos(a) * .162, math.sin(a) * .162, .11), c='yellow', mat='metal', n=8); p.ball(.02, (math.cos(a) * .162, math.sin(a) * .162, .23), c='red', mat='gem', n=8)
    for bm, *_ in p.bms[n0:]: bm.transform(Matrix.Translation((-.86, .5, .46)) @ Matrix.Rotation(math.radians(18), 4, 'Y'))

@piece('bamboo-room-2', (3, 3), 'rug', layer='rug')
def moon_rug(p): rug(p, 2.8, 2.8, 'rug-moon', edge='gold', disc=True, fringe='gold')

@piece('bamboo-room-3', (1, 1), 'kitchen', steam=[0, .95], boil=1, light=dict(y=.25, c='#ff9a4a', p=.6), sound='boil')
def cauldron(p):
    for a in (90, 210, 330): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); p.tube([(c * .42, s * .42, 0), (c * .36, s * .36, .06), (c * .3, s * .3, .36), (c * .3, s * .3, .48)], .028, c='iron', mat='metal', n=8)
    p.tube([(math.cos(a) * .3, math.sin(a) * .3, .4) for a in [i / 20 * 6.2832 for i in range(20)]], .025, c='iron', mat='metal', closed=True, smooth=1, n=8)
    p.lathe([(0, 0), (.16, .01), (.31, .12), (.36, .27), (.31, .42), (.28, .46), (.32, .5), (.31, .53), (.27, .52), (.25, .44), (0, .42)], (0, 0, .38), c='black', mat='metal', n=32, smooth=2); p.cyl(.265, .02, (0, 0, .83), c='#6fd04a', mat='slime', n=26, b=.005)
    for i, (x, y, r) in enumerate(((.08, .05, .06), (-.1, -.02, .045), (.02, -.12, .035))):
        with p.part(f'bubble{i}', (x, y, .85)): p.ball(r, (x, y, .855), c='#a6ee72', mat='slime', n=12)
    for s in (-1, 1): p.tube([(s * .3, 0, .86), (s * .42, 0, .84), (s * .41, 0, .7), (s * .35, 0, .68)], .018, c='iron', mat='metal')
    for i in range(3): a = i * 60; p.tube([(math.cos(math.radians(a)) * .2, math.sin(math.radians(a)) * .2, .04), (-math.cos(math.radians(a)) * .2, -math.sin(math.radians(a)) * .2, .07)], .04, c='brownd', smooth=0)
    for i in range(6): a = i; r = .11 * (i > 0); p.lathe([(0, 0), (.06, .06), (.045, .14), (0, .28 - .03 * (i % 3))], (math.cos(a) * r, math.sin(a) * r, .06), c=['#ffcf4a', '#ff9a3c'][i % 2], mat='flame', n=10, smooth=3)

@piece('bamboo-room-4', (2, 2), 'seat', seat=[[0, .6, .1, 0]])
def velvet(p):
    for sx in (-1, 1):
        for sy in (-1, 1): p.tube([(sx * .6, sy * .5, .2), (sx * .64, sy * .54, .1), (sx * .6, sy * .52, 0)], [.06, .05, .035], c='walnut', n=10)
    p.soft(1.5, 1.24, .34, (0, 0, .16), c='plumd', r=.1, n=8, bulge=.02); p.soft(1.0, .98, .2, (0, -.12, .44), c='plum', r=.08, bulge=.05, n=9)
    b = p.soft(1.42, .3, 1.42, (0, .5, .42), c='plum', r=.14, bulge=.05, n=12, rot=(-7, 0, 0))
    for v in b.verts:
        t = max(0, (v.co.z - 1.2) / .7); v.co.x *= 1 - .22 * t ** 2; v.co.z += .16 * max(0, 1 - (v.co.x / .7) ** 2) * min(1, t * 1.5)
    for z, xs in ((.86, (-.3, 0, .3)), (1.12, (-.15, .15)), (1.38, (-.3, 0, .3)), (1.62, (-.15, .15))):
        for x in xs: p.ball((.035, .025, .035), (x, .33 + (z - .86) * .12, z), c='plumd', mat='cloth', n=8)
    for s in (-1, 1):
        w = p.soft(.2, .62, .72, (s * .66, .28, .86), c='plum', r=.09, bulge=.02, n=7)
        for v in w.verts: v.co.y += max(0, v.co.z - 1.1) * .25
        p.soft(.24, 1.0, .3, (s * .63, -.06, .4), c='plum', r=.08, n=6, bulge=.01); p.tube([(s * .63, -.54, .78), (s * .63, .3, .8)], .14, c='plum', mat='cloth', n=16, smooth=4); p.cyl(.1, .025, (s * .63, -.565, .78), rot=(90, 0, 0), c='brass', mat='metal', n=18, b=.01)

@piece('bamboo-room-5', (1, 1), 'light', light=dict(y=1.5, c='#ffbf6b', p=1.2), switch=1)
def candelabra(p):
    for a in (90, 210, 330): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); p.tube([(0, 0, .2), (c * .14, s * .14, .16), (c * .26, s * .26, .04), (c * .33, s * .33, .06)], .024, c='iron', mat='metal', n=8)
    p.cyl(.03, 1.1, (0, 0, .15), c='iron', mat='metal', n=10); [p.ball((.05, .05, .035), (0, 0, z), c='iron', mat='metal', n=12) for z in (.3, .7, 1.05)]
    for i in range(4): a = math.radians(i * 90 + 45); c, s = math.cos(a), math.sin(a); p.tube([(0, 0, .95), (c * .16, s * .16, .86), (c * .33, s * .33, .95), (c * .34, s * .34, 1.1)], .02, c='iron', mat='metal', n=8); p.lathe([(0, 0), (.07, .02), (.08, .05), (.04, .04), (0, .04)], (c * .34, s * .34, 1.08), c='iron', mat='metal', n=14); candle(p, .04, .24, (c * .34, s * .34, 1.12))
    p.lathe([(0, 0), (.07, .02), (.08, .05), (.04, .04), (0, .04)], (0, 0, 1.24), c='iron', mat='metal', n=14); candle(p, .045, .3, (0, 0, 1.28))

@piece('bamboo-room-6', (2, 1), 'storage', surf=1.5, tall=1)
def potion_cabinet(p):
    legs(p, 1.76, .72, .16, r=.07, inset=.12, c='walnutd', splay=0); n0 = len(p.bms); case(p, 1.76, .72, 1.34, (.34, .84), c='walnut', back='walnutd', crown=False); p.slab(1.88, .82, .09, (0, 0, 1.28), rc=.07, c='walnut', r=.03, seg=3)
    for i in range(4): front(p, .38, .2, (-.63 + i * .42, -.34, .1), c='brown', kc='brass')
    for z in (.42, .63): front(p, .4, .17, (.62, -.34, z), c='brown', kc='brass'); front(p, .4, .17, (-.62, -.34, z + .48), c='brown', kc='brass')
    for bm, *_ in p.bms[n0:]: bm.transform(Matrix.Translation((0, 0, .13)))
    def flask(x, y, z, c, k=1): p.lathe([(0, 0), (.07, 0), (.1, .07), (.07, .15), (.03, .18), (.03, .25), (.04, .26), (0, .26)], (x, y, z), c=c, mat='gem', n=16, smooth=2, scale=(k, k, k)); p.cyl(.03 * k, .05 * k, (x, y, z + .25 * k), c='oak', n=8)
    for x, z, c in ((-.55, .53, '#d84f9a'), (-.28, .53, '#5fc46a'), (0, .53, '#58a7e6'), (.24, .53, '#f0a63c'), (-.15, 1.04, '#9a6be0'), (.12, 1.04, '#f06a5a'), (.42, 1.04, '#55d0c4'), (.66, 1.04, '#f7cb4d')): flask(x, -.08, z, c)
    flask(.5, .0, 1.5, '#7f6bf0', 1.4); candle(p, .06, .22, (-.05, .05, 1.5)); pot(p, .12, .16, (-.62, 0, 1.5), c='iron'); leaves(p, (-.62, 0, 1.64), 14, .32, .1, seed=8, droop=(70, 130))

@piece('bamboo-room-7', (1, 1), 'decor', layer='wall')
def moon_mirror(p):
    p.decal(.74, .74, 'mirror', (.05, -.03, .02), round_=1, n=36); p.cyl(.4, .03, (.05, 0, .02), rot=(90, 0, 0), c='gold', mat='metal', n=36, b=.01)
    pts = []; rs = []
    for i in range(25): a = math.radians(50 + i * 260 / 24); t = i / 24; pts.append((.0 + math.cos(a) * .44 * 1.02, -.05, .02 + math.sin(a) * .44 * 1.02)); rs.append(.02 + .085 * math.sin(math.pi * t) ** .8)
    p.tube(pts, rs, c='gold', mat='metal', n=12, smooth=1)
    for i, (x, l) in enumerate(((-.22, .16), (0, .24), (.22, .16))): p.tube([(x, -.05, -.42 - abs(x) * -.3), (x, -.05, -.46 - l)], .006, c='gold', mat='metal', smooth=0, n=5); p.blob((.035, .035, .055), (x, -.05, -.5 - l), c='#7f7bf0', mat='gem', sub=1, amp=0, sharp=10)

@piece('bamboo-room-8', (1, 1), 'plant', small=1, light=dict(y=.55, c='#9fb8ff', p=.8), switch=1)
def glow_mushroom(p):
    pot(p, .24, .3, c='clay'); [p.blob(.09, (math.cos(i) * .13, math.sin(i) * .13, .28), c='moss', sub=2, amp=.1) for i in range(6)]
    for x, y, h, r, c in ((0, 0, .5, .26, '#8f7cf2'), (-.16, -.1, .22, .13, '#6fb7ff'), (.17, -.06, .28, .14, '#d58cf0')):
        p.tube([(x * .6, y * .6, .26), (x * .9, y * .9, .26 + h * .5), (x, y, .27 + h)], [.05 * r / .2, .036 * r / .2, .032 * r / .2], c='#dfe6ff', mat='glow', n=12); p.lathe([(0, -.02), (r * .5, -.01), (r * .95, -.03), (r, .01), (r * .86, .5 * r), (r * .5, .8 * r), (0, .92 * r)], (x, y, .27 + h), c=c, mat='glow', n=26, smooth=2)
        for i in range(6): a = i * 2.4; k = .35 + .1 * (i % 4); p.ball((r * .1, r * .1, r * .06), (x + math.cos(a) * r * k * 1.4, y + math.sin(a) * r * k * 1.4, .27 + h + r * .92 * math.sqrt(max(.05, 1 - (k * 1.4) ** 2)) * .94), c='white', mat='glow', n=8)

@piece('bamboo-room-9', (1, 1), 'decor', light=dict(y=.5, c='#ff9a3c', p=.8), hatch=1)
def dragon_egg(p):
    rnd = random.Random(5); pr = [(0, 0), (.22, .02), (.34, .16), (.36, .34), (.31, .56), (.2, .76), (.09, .86), (0, .88)]; p.lathe(pr, (0, 0, .085), c='#ff9a35', mat='glow', n=26, smooth=3, scale=(.985, .985, .99))
    path = spline(pr, 8); rows = 12
    for k in range(rows):
        z = .05 + .8 * k / rows; r = max(q[0] for q in path if abs(q[1] - z) < .06); n = max(7, int(r * 38))
        for i in range(n):
            a = (i + .5 * (k % 2)) / n * 6.283; crack = abs(math.sin(a * 1.0 + 1.6 + .5 * math.sin(z * 11))) < .13 and .16 < z < .7
            if crack: continue
            d = Vector((math.cos(a), math.sin(a), .22)); q = p.ball((.078, .022, .078), (math.cos(a) * (r + .004), math.sin(a) * (r + .004), z + .09), c=rnd.choice(['#3f8f8c', '#2f7a80', '#4fa596', '#37687e']), mat='paint', n=8, rot=(-14 + 52 * max(0, z - .45), 0, math.degrees(a) - 90))
    for i in range(10): a = i * .63; p.blob((.12, .11, .1), (math.cos(a) * .36, math.sin(a) * .36, .06), c=['stoned', '#6b6470'][i % 2], mat='stone', sub=2, amp=.2, sharp=30)
    for i in range(6): a = i * 1.05 + .4; p.blob((.08, .07, .04), (math.cos(a) * .4, math.sin(a) * .4, .1), c='moss', sub=2, amp=.1)

@piece('bamboo-room-10', (1, 1), 'decor', small=1, light=dict(y=.55, c='#a78bff', p=.7), swirl=1)
def crystal_ball(p):
    for i in range(4): a = math.radians(i * 90 + 45); c, s = math.cos(a), math.sin(a); p.tube([(c * .28, s * .28, .03), (c * .2, s * .2, .12), (c * .24, s * .24, .24), (c * .27, s * .27, .36), (c * .22, s * .22, .47)], [.06, .05, .05, .035, .012], c='brass', mat='metal', n=10)
    p.lathe([(0, .1), (.2, .1), (.23, .14), (.2, .19), (0, .19)], c='brass', mat='metal', n=26); p.ball(.29, (0, 0, .47), c='#b9a4ff', mat='crystal', n=30)
    with p.part('swirl', (0, 0, .47)): [p.ball((.13 - .02 * i, .09, .1), (math.cos(i * 2.1) * .08, math.sin(i * 2.1) * .08, .47 + (i - 1) * .06), c=['#6f5bff', '#e27bff', '#5bc8ff'][i], mat='flame', n=14) for i in range(3)]

# ---- 10  moon-magic-attic: nature ---------------------------------------------------------------
@piece('moon-magic-attic-1', (3, 2), 'bed', bed=[0, .28, 0, 90])
def mossy_nest(p):
    rnd = random.Random(6); p.lathe([(0, 0), (1.12, 0), (1.24, .14), (1.2, .36), (1.0, .42), (.86, .26), (.6, .16), (0, .14)], c='brownd', n=34, squash=.68, mat='stone')
    for i in range(64):
        a = rnd.random() * 6.283; L = rnd.uniform(.5, 1.0); k = rnd.uniform(.9, 1.12); z = rnd.uniform(.05, .44); pts = [(math.cos(a + t * L) * 1.16 * k, math.sin(a + t * L) * .8 * k, z + rnd.uniform(-.06, .08)) for t in (0, .33, .66, 1)]
        p.tube(pts, [.045, .04, .034, .015], c=rnd.choice(['brown', 'brownd', '#8a5a36', 'oakd']), n=6, smooth=3)
    for i in range(13): a = i * .5; p.blob((.24, .15, .09), (math.cos(a) * .98, math.sin(a) * .66, .38), c=['moss', '#93ad4c'][i % 2], sub=2, amp=.14, freq=5)
    p.soft(1.66, 1.0, .2, (0, 0, .13), c='cream', mat='plush', r=.09, bulge=.05, n=9)
    for a in (.5, 2.3, 3.7, 5.2): x, y = math.cos(a) * 1.14, math.sin(a) * .78; flower(p, (x, y, .36), 'white', h=.12, r=.08); leaves(p, (x, y, .36), 5, .22, .11, seed=int(a * 9), c='leafl')

@piece('moon-magic-attic-2', (3, 3), 'rug', layer='rug')
def rope_mat(p):
    pts = []; turns = 11; n = turns * 26
    for i in range(n): t = i / n; r = .06 + 1.32 * t; a = t * turns * 6.283; pts.append((math.cos(a) * r, math.sin(a) * r, .045))
    p.cyl(1.36, .03, c='strawd', mat='cloth', n=48, b=.01); b = p.tube(pts, .062, c='rope', mat='rope', n=6, smooth=0)
    for v in b.verts: v.co.z = .02 + (v.co.z - .02) * .62

@piece('moon-magic-attic-3', (1, 1), 'table', surf=.68)
def stump(p):
    b = p.lathe([(0, 0), (.46, 0), (.41, .07), (.36, .22), (.35, .45), (.37, .62), (.36, .66), (0, .66)], c='brown', n=36, mat='bark')
    for v in b.verts:
        a = math.atan2(v.co.y, v.co.x); r = math.hypot(v.co.x, v.co.y)
        if r > .1: k = 1 + .045 * math.sin(a * 9 + v.co.z * 2) * (1 if v.co.z < .64 else .5) + .1 * max(0, 1 - v.co.z / .2) * max(0, math.sin(a * 5)); v.co.x *= k; v.co.y *= k
    p.decal(.68, .68, 'rings', (0, 0, .668), rot=(-90, 0, 0), round_=1, n=36)
    for z, a, r in ((.42, -.7, .13), (.3, -.45, .1), (.52, -.35, .08)): x, y = math.cos(a) * .37, math.sin(a) * .37; p.lathe([(0, 0), (r, .0), (r * 1.02, .02), (r * .7, .05), (0, .065)], (x, y, z), c='orange', mat='paint', n=18, smooth=2)
    leaves(p, (-.3, -.25, .02), 6, .22, .12, seed=4, c='leafl', pitch=(20, 50)); p.blob((.16, .1, .05), (-.36, .1, .05), c='moss', sub=2); p.blob((.14, .09, .05), (.28, -.26, .04), c='moss', sub=2)

@piece('moon-magic-attic-4', (2, 2), 'seat', seat=[[0, .54, .06, 0]])
def wicker_chair(p):
    for sx in (-1, 1):
        for sy in (-1, 1): p.tube([(sx * .6, sy * .52, 0), (sx * .56, sy * .48, .3)], .05, c='strawd', smooth=0)
    p.soft(1.36, 1.2, .24, (0, 0, .24), c='straw', mat='wicker', r=.1, n=7, bulge=.0)
    N, M = 28, 9; bm = bmesh.new(); uvl = bm.loops.layers.uv.verify(); g = []
    for i in range(N + 1):
        a = math.radians(-22 + 224 * i / N); top = .74 + .78 * max(0, math.sin(a)) ** 1.6; row = []
        for j in range(M + 1): t = j / M; k = 1 + .16 * t * t; row.append(bm.verts.new((math.cos(a) * .66 * k, math.sin(a) * .56 * k + .02, .34 + (top - .34) * t)))
        g.append(row)
    for i in range(N):
        for j in range(M):
            f = bm.faces.new([g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]])
            for l, q in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[uvl].uv = (q[0] * .11, q[1] * .13)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=.05); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); rim = [tuple(r[-1].co) for r in g]; p.add(bm, 'wicker', 'straw', uv='own', sharp=60); p.tube(rim, .062, c='strawd', mat='wicker', n=10, smooth=1)
    p.soft(1.0, .96, .17, (0, -.08, .42), c='cream', r=.075, bulge=.04, n=8); p.pillow(.62, .58, .24, (-.2, .2, .56), c='cream', rot=(66, 0, 8)); p.pillow(.54, .5, .22, (.24, .06, .56), c='white', rot=(62, 0, -16), stripe=(0, -.27, .09, 'blue'))

@piece('moon-magic-attic-5', (1, 1), 'light', light=dict(y=.95, c='#ffcf7a', p=1.1), switch=1)
def branch_lantern(p):
    [p.blob((r, r * .9, r * .6), (x, y, .05), c='stone', mat='stone', sub=2, amp=.16, sharp=40) for x, y, r in ((.12, .05, .2), (-.08, .1, .16), (.02, -.12, .15))]; p.blob((.14, .1, .06), (.0, .0, .16), c='moss', sub=2)
    p.tube([(.12, .02, .05), (.2, .03, .4), (.12, .02, .8), (.24, 0, 1.2), (.08, 0, 1.5), (-.16, 0, 1.52), (-.24, 0, 1.44)], [.085, .07, .06, .055, .045, .035, .02], c='brown', n=10, mat='bark'); p.tube([(.2, 0, 1.15), (.38, 0, 1.4), (.4, 0, 1.6)], [.04, .03, .012], c='brown', mat='bark'); p.tube([(.14, 0, .75), (.0, 0, .92), (-.02, 0, 1.02)], [.035, .025, .01], c='brown', mat='bark')
    leaves(p, (.4, 0, 1.58), 6, .16, .09, seed=1, c='leafl'); leaves(p, (-.02, 0, 1.0), 5, .14, .08, seed=2)
    x = -.22; p.tube([(x, 0, 1.45), (x, 0, 1.3)], .012, c='iron', mat='metal', smooth=0, n=6); p.lathe([(.17, 0), (.09, .1), (.04, .13), (0, .14)], (x, 0, 1.17), c='iron', mat='metal', n=8); p.cyl(.15, .04, (x, 0, .77), c='iron', mat='metal', n=8)
    p.lathe([(.11, 0), (.125, .1), (.125, .28), (.11, .36)], (x, 0, .81), c='#ffd98a', mat='glow', n=16)
    for i in range(4): a = math.radians(i * 90 + 45); p.tube([(x + math.cos(a) * .14, math.sin(a) * .14, .8), (x + math.cos(a) * .14, math.sin(a) * .14, 1.18)], .012, c='iron', mat='metal', smooth=0, n=5)

@piece('moon-magic-attic-6', (2, 1), 'storage', surf=.86, open='lid')
def log_chest(p):
    b = p.lathe([(0, 0), (.4, 0), (.41, .02), (.42, .5), (.41, 1.0), (.43, 1.5), (.42, 1.74), (.4, 1.76), (0, 1.76)], (-.88, 0, .42), rot=(0, 90, 0), c='brown', mat='bark', n=32)
    for v in b.verts:
        a = math.atan2(v.co.y, v.co.z - .42); r = math.hypot(v.co.y, v.co.z - .42)
        if r > .2: k = 1 + .04 * math.sin(a * 9 + v.co.x); v.co.y *= k; v.co.z = .42 + (v.co.z - .42) * k
        v.co.z = max(0, v.co.z)
    for s in (-1, 1): p.decal(.76, .76, 'rings', (s * .885, 0, .42), rot=(0, 0, s * 90), round_=1, n=32)
    p.box(1.1, .3, .4, (0, -.3, .16), c='walnutd', r=.02); p.box(.98, .04, .3, (0, -.445, .2), c='oak', r=.02); p.box(.14, .03, .14, (0, -.47, .34), c='brass', mat='metal', r=.015)
    for x, y in ((-.5, 0), (.1, .1), (.55, -.05), (-.1, -.12)): p.blob((.26, .2, .06), (x, y, .83), c=['moss', '#93ad4c'][x > 0], sub=2, amp=.15, freq=5)
    for x, y, r in ((.7, -.24, .08), (.62, -.32, .06)): p.cyl(.02, .12, (x, y, .66), c='cream', mat='paint', n=8); p.lathe([(r, 0), (r * .8, .05), (0, .08)], (x, y, .77), c='red', mat='paint', n=16, smooth=2)
    leaves(p, (-.62, -.1, .84), 7, .2, .11, seed=6, c='leafl')

@piece('moon-magic-attic-7', (1, 1), 'decor', layer='wall', turn='wheel')
def ship_wheel(p):
    with p.part('wheel', (0, -.08, 0)):
        p.tube([(math.cos(a) * .4, -.08, math.sin(a) * .4) for a in [i / 32 * 6.2832 for i in range(32)]], .055, c='walnut', closed=True, smooth=1, n=12); p.cyl(.11, .1, (0, -.03, 0), rot=(90, 0, 0), c='walnut', n=22); p.cyl(.07, .04, (0, -.12, 0), rot=(90, 0, 0), c='brass', mat='metal', n=20, b=.01)
        for i in range(8): a = i / 8 * 6.283; c, s = math.cos(a), math.sin(a); p.tube([(c * .08, -.08, s * .08), (c * .24, -.08, s * .24), (c * .38, -.08, s * .38), (c * .5, -.08, s * .5), (c * .58, -.08, s * .58), (c * .66, -.08, s * .66)], [.022, .035, .025, .022, .038, .026], c='brown', n=10); p.ball(.018, (c * .4, -.14, s * .4), c='brass', mat='metal', n=8)

@piece('moon-magic-attic-8', (1, 1), 'plant')
def fern(p):
    pot(p, .28, .38, c='brown', mat='bark', rim=False)
    for z, w in ((.1, .0), (.27, .4)): p.tube([(math.cos(a) * (.235 + z * .12), math.sin(a) * (.235 + z * .12), z + .03 * math.sin(a * 2 + w)) for a in [i / 20 * 6.2832 for i in range(20)]], .025, c='brownd', closed=True, smooth=1, n=6)
    for i in range(16):
        a = i * 137.5; t = i / 15; L = .82 - .2 * t; pitch = 34 + 46 * t; ar = math.radians(a); q = Vector((0, 0, .34)); an = math.radians(pitch); pts = []
        for s in range(9): pts.append(tuple(q)); q = q + Vector((math.cos(an) * math.cos(ar), math.cos(an) * math.sin(ar), math.sin(an))) * L / 8; an -= math.radians(12)
        p.tube(pts, [.012] * 6 + [.008, .006, .004], c='leafd', mat='leaf', n=4, smooth=1, caps=False)
        for s in range(1, 9):
            k = math.sin(math.pi * (s / 9.5) ** .7)
            for sd in (-1, 1): p.leaf(.19 * k + .03, .066, pts[s], c=['leaf', 'leafl'][i % 2], yaw=a + sd * 66, pitch=10, droop=34, n=2, shape='leaf', jitter=.1)

@piece('moon-magic-attic-9', (1, 1), 'toy', small=1)
def sailboat(p):
    for s in (-1, 1): p.box(.06, .3, .12, (s * .18, 0, 0), c='walnut', r=.015)
    b = p.soft(.86, .32, .24, (0, 0, .09), c='white', mat='paint', r=.06, n=10, bulge=0)
    for v in b.verts:
        t = v.co.x / .43; h = (v.co.z - .09) / .24; v.co.y *= max(.04, (1 - abs(t) ** 2.6)) * (.35 + .65 * h ** .6 if h > 0 else .35); v.co.x *= .78 + .22 * h; v.co.z += .05 * t * t * h
    p.paint(b, lambda co, n, c: 'blue' if co.z < .2 else ('oakl' if n.z > .8 else None))
    p.cyl(.016, .84, (0, 0, .28), c='oak', n=8); p.tube([(.0, 0, .4), (.38, 0, .4)], .012, c='oak', smooth=0, n=6)
    for sg, w, h, z in ((1, .37, .6, .42), (-1, .3, .5, .42)):
        bm = bmesh.new(); n = 6; g = {}
        for i in range(n + 1):
            for j in range(n + 1 - i): u, v = i / n, j / n; g[i, j] = bm.verts.new((sg * (.02 + u * w), -.07 * math.sin(math.pi * min(1, u + .15)) * (1 - v), z + v * h))
        for i in range(n):
            for j in range(n - i):
                bm.faces.new([g[i, j], g[i + 1, j], g[i, j + 1]] if sg > 0 else [g[i, j], g[i, j + 1], g[i + 1, j]])
                if j < n - i - 1: bm.faces.new([g[i + 1, j], g[i + 1, j + 1], g[i, j + 1]] if sg > 0 else [g[i + 1, j], g[i, j + 1], g[i + 1, j + 1]])
        p.add(bm, 'sail', 'white', sharp=180)
    p.leaf(.16, .1, (0, 0, 1.08), c='red', mat='leaf', yaw=180, pitch=6, droop=8, n=3, shape='blade', fold=0)

@piece('moon-magic-attic-10', (1, 1), 'decor', small=1)
def helmet(p):
    p.slab(.6, .5, .07, rc=.06, c='walnut', r=.02); p.lathe([(.16, .07), (.22, .1), (.36, .18), (.37, .24), (.26, .3), (.24, .34)], c='brass', mat='metal', n=32, sharp=60); [p.ball(.02, (math.cos(i * .785) * .32, math.sin(i * .785) * .32, .27), c='gold', mat='metal', n=8) for i in range(8)]
    p.ball((.3, .3, .31), (0, 0, .58), c='brass', mat='metal', n=30); p.lathe([(.1, 0), (.11, .05), (.06, .08), (0, .08)], (0, 0, .86), c='gold', mat='metal', n=18)
    def port(rot, off):
        n0 = len(p.bms); p.cyl(.15, .07, (0, -.25, 0), rot=(90, 0, 0), c='gold', mat='metal', n=24, b=.02); p.decal(.24, .24, 'porthole', (0, -.326, 0), round_=1, n=24)
        for k in (-1, 1): p.tube([(k * .05, -.335, -.11), (k * .05, -.335, .11)], .01, c='brass', mat='metal', smooth=0, n=5); p.tube([(-.11, -.335, k * .05), (.11, -.335, k * .05)], .01, c='brass', mat='metal', smooth=0, n=5)
        for bm, *_ in p.bms[n0:]: bm.transform(Matrix.Translation((0, 0, .58)) @ Matrix.Rotation(math.radians(rot), 4, 'Z'))
    port(0, 0); port(80, 0); port(-80, 0)
