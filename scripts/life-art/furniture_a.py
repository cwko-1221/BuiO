"""Furniture, sets 1 to 5. Units are floor cells; the front faces -y."""
from lib import *
PIECES = {}
def piece(id, fp, cat, layer='furniture', **meta):
    def deco(fn):
        PIECES[id] = (fn, dict(fp=list(fp), cat=cat, layer=layer, **meta)); return fn
    return deco

# ---- shared parts ------------------------------------------------------------
def legs(p, w, d, h, r=.055, inset=.12, c='oak', splay=.05, r2=None, b=.02):
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * (w / 2 - inset), sy * (d / 2 - inset)
            p.tube([(x + sx * splay, y + sy * splay, 0), (x, y, h)], [(r2 or r * .72), r], c=c, smooth=2, n=10)

def knob(p, at, c='oakl', r=.045, mat='wood'):
    p.ball(r, (at[0], at[1] - r * .7, at[2]), c=c, mat=mat, n=10)
    p.cyl(r * .5, r, (at[0], at[1] + .01, at[2]), rot=(90, 0, 0), c=c, mat=mat, n=8, b=.004)

def front(p, w, h, at, c='oak', d=.045, mat='wood', knobs=1, kc='oakd', r=.03):
    """A drawer or door front standing proud of the carcass."""
    p.box(w, d, h, at, c=c, mat=mat, r=r, grain='x')
    z = at[2] + h / 2; y = at[1] - d / 2
    if knobs == 1: knob(p, (at[0], y, z), c=kc)
    elif knobs == 2: knob(p, (at[0] - w * .25, y, z), c=kc); knob(p, (at[0] + w * .25, y, z), c=kc)

def pot(p, r, h, at=(0, 0, 0), c='terra', rim=True, soil=True, mat='paint', r0=.72):
    pr = [(0, 0), (r * r0 - .02, 0), (r * r0, .02), (r * .96, h * .78)]
    if rim: pr += [(r * 1.08, h * .78), (r * 1.1, h * .81), (r * 1.1, h * .97), (r * 1.06, h), (r * .95, h), (r * .92, h * .88), (0, h * .88)]
    else: pr += [(r, h - .02), (r * .97, h), (r * .9, h), (r * .87, h * .88), (0, h * .88)]
    p.lathe(pr, at, c=c, mat=mat, n=22)
    if soil: p.lathe([(r * .92, h * .86), (r * .6, h * .9), (0, h * .93)], at, c='soil', mat='stone', n=16)

def leaves(p, at, n, length, width, c='leaf', pitch=(35, 75), droop=(40, 90), shape='leaf', jitter=.16, seed=1, yaw0=0, fold=.25, n_seg=4):
    rnd = random.Random(seed)
    for i in range(n):
        t = i / max(1, n - 1)
        p.leaf(length * rnd.uniform(.82, 1.12), width * rnd.uniform(.88, 1.1), at, c=c, yaw=yaw0 + i * 137.5 + rnd.uniform(-12, 12),
               pitch=pitch[0] + (pitch[1] - pitch[0]) * t, droop=rnd.uniform(*droop), shape=shape, jitter=jitter, n=n_seg, fold=fold)

def bush(p, at, r, n=9, c='leaf', seed=1, leaf=.16):
    """A clump of small leaves on a dark core."""
    rnd = random.Random(seed); p.blob(r * .72, (at[0], at[1], at[2]), c='leafd', amp=.1, sub=2)
    for i, d in enumerate(hemisphere(n * 3)):
        q = Vector((d.x, d.y, d.z * 1.05 - .1)) * r * .8
        p.leaf(leaf * rnd.uniform(.8, 1.2), leaf * .62, (at[0] + q.x, at[1] + q.y, at[2] + q.z), c=[c, 'leafl', 'leaf'][i % 3], yaw=math.degrees(math.atan2(d.y, d.x)) + rnd.uniform(-30, 30), pitch=rnd.uniform(0, 55), droop=50, n=3, jitter=.12)

def shade(p, r0, r1, h, at, c='#fff0c8', n=28):
    """A lit fabric shade: glows when the lamp is on."""
    p.lathe([(r0, 0), (r0 + .012, .012), (r1 + .012, h - .012), (r1, h), (r1 - .02, h - .012), (r0 - .02, .012), (r0, 0)], at, c=c, mat='glow', n=n)

def book(p, w, d, h, at, c, rot=None, band=None):
    p.box(w, d, h, at, c=c, mat='cloth', r=.016, seg=2, rot=rot, cuts=False)
    if band: pass

def books_row(p, x0, x1, y, z, h, d=.22, seed=1, lean=True):
    rnd = random.Random(seed); x = x0; cols = ['red', 'green', 'blue', 'yellow', 'terra', 'teal', 'cream', 'navy', 'sage', 'plum']
    while x < x1 - .05:
        t = rnd.uniform(.05, .09); hh = h * rnd.uniform(.72, .98)
        if x + t > x1: break
        p.box(t - .006, d, hh, (x + t / 2, y, z), c=rnd.choice(cols), mat='cloth', r=.012, seg=1, cuts=False, jitter=.1)
        x += t

def candle(p, r, h, at, c='cream'):
    p.lathe([(0, 0), (r, 0), (r, h - .02), (r * .92, h), (r * .7, h - .015), (0, h - .03)], at, c=c, mat='paint', n=16)
    p.cyl(.008, .04, (at[0], at[1], at[2] + h - .03), c='black', mat='paint', n=6, b=.002)
    p.lathe([(0, 0), (.024, .03), (.02, .06), (0, .12)], (at[0], at[1], at[2] + h + .005), c='#ffd676', mat='flame', n=10, smooth=3)

def rug(p, w, d, name, edge='cream', rc=.12, fringe=None, disc=False):
    if disc:
        p.cyl(w / 2, .045, c=edge, mat='cloth', n=48, b=.018)
        p.decal(w * .97, d * .97, name, (0, 0, .0465), rot=(-90, 0, 0), round_=1, n=48)
    else:
        p.slab(w, d, .045, rc=rc, c=edge, mat='cloth', r=.018, cuts=False)
        p.decal(w - .1, d - .1, name, (0, 0, .0465), rot=(-90, 0, 0))
    if fringe:
        n = int(d / .085) if not disc else int(math.pi * w / .1)
        for i in range(n):
            if disc:
                a = 2 * math.pi * i / n; x, y, yaw = math.cos(a) * w / 2, math.sin(a) * w / 2, math.degrees(a)
                p.box(.14, .045, .02, (x + math.cos(a) * .05, y + math.sin(a) * .05, .006), c=fringe, mat='cloth', r=.008, seg=1, rot=(0, 0, yaw), cuts=False)
            else:
                for s in (-1, 1): p.box(.12, .045, .02, (s * (w / 2 + .04), -d / 2 + (i + .5) * d / n, .006), c=fringe, mat='cloth', r=.008, seg=1, cuts=False)

def plaid(co, n, c, a='cream', b='sage', s=.16):
    return None

# ---- 1  sunny-oak: sleep ------------------------------------------------------
@piece('sunny-oak-1', (3, 2), 'bed', bed=[0, .34, .05, 90])
def pet_bed(p):
    ring = [(math.cos(t) * (1.16 if abs(math.cos(t)) > .3 else 1.16), math.sin(t) * .72) for t in [i / 28 * 2 * math.pi for i in range(28)]]
    def sup(a, b, e=.62): return [(math.copysign(abs(math.cos(t)) ** e, math.cos(t)) * a, math.copysign(abs(math.sin(t)) ** e, math.sin(t)) * b) for t in [i / 32 * 2 * math.pi for i in range(32)]]
    p.prism(sup(1.3, .84), .16, c='saged', mat='cloth', r=.06, seg=3)
    pts = []
    for (x, y) in sup(1.16, .7):
        dip = .17 * math.exp(-((x) ** 2) / .28) if y < 0 else 0
        pts.append((x, y, .32 - dip))
    p.tube(pts, [.2 - (.045 if q[2] < .28 else 0) for q in pts], c='sage', mat='cloth', n=14, closed=True, smooth=2)
    p.tube([(x * .93, y * .9, z + .075) for x, y, z in pts], .13, c='cream', mat='plush', n=12, closed=True, smooth=2)
    p.soft(2.02, 1.12, .24, (0, 0, .12), c='saged', r=.12, bulge=.05, n=9, dimple=.03)
    for x, y in ((-.55, .2), (0, .22), (.55, .2), (-.28, -.18), (.28, -.18)): p.ball((.035, .035, .018), (x, y, .365), c='sage', mat='cloth', n=8)
    # folded blanket over the rim
    b = p.soft(.62, .62, .09, (.74, -.42, .4), c='cream', r=.045, bulge=.01, n=9, rot=(-24, 8, 12))
    p.paint(b, lambda co, n, c: None)
    p.soft(.6, .6, .07, (.72, -.4, .455), c='sage', r=.035, bulge=.01, n=5, rot=(-24, 8, 12))
    p.pillow(.66, .5, .26, (-.62, .2, .36), c='cream', rot=(18, 0, 14))

@piece('sunny-oak-2', (4, 3), 'rug', layer='rug')
def plain_rug(p): rug(p, 3.8, 2.8, 'rug-plain', edge='#cdbfa9', fringe='#e6dcc8')

@piece('sunny-oak-3', (1, 1), 'table', surf=.86)
def bedside(p):
    legs(p, .8, .74, .24, r=.07, inset=.1, splay=.0, r2=.055)
    p.box(.8, .72, .56, (0, 0, .2), r=.04)
    p.slab(.92, .84, .09, (0, 0, .76), rc=.12, r=.035, seg=3, c='oakl')
    front(p, .64, .36, (0, -.36, .3), c='oakl')

@piece('sunny-oak-4', (1, 1), 'seat', seat=[[0, .46, 0, 0]])
def footstool(p):
    legs(p, .72, .72, .2, r=.075, inset=.12, r2=.055, splay=.03)
    p.cyl(.39, .07, (0, 0, .16), n=28, c='oak')
    b = p.lathe([(0, 0), (.36, 0), (.42, .05), (.44, .13), (.42, .21), (.34, .27), (.18, .3), (0, .305)], (0, 0, .21), c='sage', mat='cloth', n=32, smooth=3)
    p.tube([(math.cos(a) * .435, math.sin(a) * .435, .24) for a in [i / 24 * 6.2832 for i in range(24)]], .018, c='saged', mat='cloth', closed=True, smooth=1, n=6)
    p.ball((.04, .04, .02), (0, 0, .512), c='saged', mat='cloth', n=10)

@piece('sunny-oak-5', (1, 1), 'light', small=1, light=dict(y=.78, c='#ffd79a', p=1), switch=1)
def bedside_lamp(p):
    p.cyl(.19, .05, c='oak', n=24)
    p.lathe([(.1, .05), (.13, .07), (.215, .17), (.225, .27), (.17, .38), (.08, .44), (.055, .47), (.055, .5), (0, .5)], c='sage', mat='paint', n=28, smooth=3)
    p.cyl(.03, .16, (0, 0, .48), c='brass', mat='metal', n=10)
    shade(p, .34, .2, .4, (0, 0, .58)); p.tube([(math.cos(a) * .345, math.sin(a) * .345, .585) for a in [i / 24 * 6.2832 for i in range(24)]], .014, c='cream', mat='cloth', closed=True, smooth=1, n=6)
    p.ball(.04, (0, 0, 1.0), c='oak', mat='wood', n=10)

@piece('sunny-oak-6', (2, 1), 'storage', surf=.96)
def dresser(p):
    legs(p, 1.76, .8, .2, r=.07, inset=.12, splay=0, r2=.055)
    p.box(1.76, .8, .7, (0, 0, .17), r=.045)
    p.slab(1.88, .9, .09, (0, 0, .87), rc=.12, r=.035, seg=3, c='oakl')
    for sx in (-1, 1):
        for z in (.24, .55): front(p, .8, .27, (sx * .425, -.4, z), c='oakl')

def clock(p, r, rim, face, hand='walnut'):
    p.cyl(r, .12, (0, 0, 0), rot=(90, 0, 0), c=rim, n=36, b=.04)
    p.lathe([(r * .99, .1), (r * .97, .15), (r * .88, .16), (r * .84, .12), (0, .12)], rot=(90, 0, 0), c=rim, mat='wood', n=36)
    p.decal(r * 1.68, r * 1.68, face, (0, -.124, 0), round_=1, n=32)
    with p.part('hour', (0, -.135, 0)): p.box(.05, .016, r * .46, (0, -.135, -.03), c=hand, mat='paint', r=.007, seg=1, cuts=False)
    with p.part('minute', (0, -.15, 0)): p.box(.036, .014, r * .68, (0, -.15, -.03), c=hand, mat='paint', r=.006, seg=1, cuts=False)
    p.cyl(.036, .04, (0, -.125, 0), rot=(90, 0, 0), c=hand, mat='paint', n=12, b=.01)

@piece('sunny-oak-7', (1, 1), 'decor', layer='wall', clock=1)
def wall_clock(p): clock(p, .43, 'oak', 'clock')

def folded(p, w, d, h, z, c, mat='plush', layers=3, stripe=None, dx=0):
    t = h / layers
    for i in range(layers):
        p.soft(w * (1 - .015 * i), d, t * 1.05, (dx + (i % 2) * .008, 0, z + i * t), c=c, mat=mat, r=t * .5, bulge=.008, n=5, jitter=.04)
    p.tube([(dx - w / 2 + .02, -d / 2 + .03, z + h * .5), (dx, -d / 2 - .02, z + h * .5), (dx + w / 2 - .02, -d / 2 + .03, z + h * .5)], h * .46, c=c, mat=mat, n=10, smooth=3)

@piece('sunny-oak-8', (1, 1), 'decor', small=1)
def blankets(p):
    folded(p, .8, .62, .22, 0, 'terra', mat='cloth'); folded(p, .78, .6, .2, .22, 'saged'); folded(p, .75, .58, .22, .42, 'cream', layers=2)

@piece('sunny-oak-9', (1, 1), 'decor', small=1)
def pillow_set(p):
    p.pillow(.78, .74, .32, (.08, .2, .02), c='sage', rot=(68, 0, -6)); p.pillow(.62, .5, .28, (-.1, -.12, .0), c='cream', rot=(58, 0, 12), stripe=(0, -.31, .62 / 6, 'coral'))

@piece('sunny-oak-10', (1, 1), 'decor', small=1, sound='ring', clock=1)
def alarm(p):
    for s in (-1, 1):
        p.tube([(s * .2, 0, .02), (s * .12, 0, .16)], [.03, .038], c='brass', mat='metal', smooth=1)
        p.lathe([(.13, 0), (.125, .04), (.09, .09), (.03, .115), (0, .12)], (s * .17, 0, .56), rot=(0, s * 32, 0), c='saged', mat='metal', n=20, smooth=2)
        p.ball(.02, (s * .235, 0, .67), c='brass', mat='metal', n=8)
    p.cyl(.28, .2, (0, .1, .34), rot=(90, 0, 0), c='sage', mat='paint', n=32, b=.05)
    p.lathe([(.285, 0), (.285, .02), (.25, .03), (.24, 0)], (0, -.1, .34), rot=(90, 0, 0), c='brass', mat='metal', n=32)
    p.decal(.48, .48, 'clock', (0, -.106, .34), round_=1)
    with p.part('hour', (0, -.115, .34)): p.box(.026, .01, .12, (0, -.115, .33), c='walnut', mat='paint', r=.004, seg=1, cuts=False)
    with p.part('minute', (0, -.125, .34)): p.box(.02, .01, .18, (0, -.125, .33), c='walnut', mat='paint', r=.004, seg=1, cuts=False)
    p.tube([(-.13, 0, .66), (-.1, 0, .78), (.1, 0, .78), (.13, 0, .66)], .018, c='brass', mat='metal'); p.ball(.035, (0, 0, .67), c='brass', mat='metal', n=10)

# ---- 2  cloud-loft: living ----------------------------------------------------
def sofa(p, w, d, c, seats, arm=.3, seat_h=.42, back_h=.92, leg='oakd', cushion=None, mat='cloth'):
    cushion = cushion or c
    legs(p, w - .1, d - .1, .14, r=.07, inset=.12, c=leg, r2=.05, splay=.0)
    p.soft(w - .08, d - .1, .26, (0, .02, .12), c=c, mat=mat, r=.08, bulge=.01, n=7)
    inner = w - arm * 2
    p.soft(inner + .16, .34, back_h - .2, (0, d / 2 - .2, .2), c=c, mat=mat, r=.15, bulge=.03, n=8)
    for s in (-1, 1):
        x = s * (w / 2 - arm / 2)
        p.soft(arm, d - .06, .42, (x, -.02, .14), c=c, mat=mat, r=.09, bulge=.015, n=7)
        p.tube([(x, -d / 2 + .06, .6), (x, d / 2 - .1, .62)], arm * .56, c=c, mat=mat, n=18, smooth=5)
        p.cyl(arm * .4, .03, (x, -d / 2 + .02, .6), rot=(90, 0, 0), c=c, mat=mat, n=20, b=.012)
    sw = inner / seats
    for i in range(seats):
        x = -inner / 2 + sw * (i + .5)
        p.soft(sw - .012, d - .42, .2, (x, -.12, seat_h - .13), c=cushion, mat=mat, r=.075, bulge=.035, n=8)
        p.soft(sw - .02, .24, .5, (x, d / 2 - .42, seat_h + .04), c=cushion, mat=mat, r=.1, bulge=.05, n=8, rot=(-10, 0, 0))

@piece('cloud-loft-1', (3, 2), 'seat', seat=[[-.58, .5, .12, 0], [.58, .5, .12, 0]])
def sofa2(p):
    sofa(p, 2.86, 1.46, 'cream', 2)
    p.pillow(.6, .58, .24, (-.86, .14, .58), c='sage', rot=(70, 0, 14)); p.pillow(.6, .58, .24, (.86, .14, .58), c='coral', rot=(70, 0, -14))

@piece('cloud-loft-2', (4, 3), 'rug', layer='rug')
def striped_rug(p): rug(p, 3.8, 2.8, 'rug-stripe', edge='cream', fringe='cream')

@piece('cloud-loft-3', (2, 2), 'table', surf=.62)
def coffee_table(p):
    for a in (90, 210, 330):
        x, y = math.cos(math.radians(a)), math.sin(math.radians(a))
        p.tube([(x * .68, y * .68, 0), (x * .46, y * .46, .54)], [.06, .085], c='oak', smooth=1, n=12)
    p.cyl(.6, .07, (0, 0, .46), c='oakd', n=36); p.cyl(.88, .1, (0, 0, .52), c='oakl', n=48, b=.04, grain='x')

@piece('cloud-loft-4', (2, 2), 'seat', seat=[[0, .5, .1, 0]])
def armchair(p): sofa(p, 1.66, 1.46, 'sage', 1, arm=.32, back_h=1.12)

@piece('cloud-loft-5', (1, 1), 'light', light=dict(y=1.9, c='#ffd79a', p=1.3), switch=1)
def floor_lamp(p):
    p.cyl(.25, .06, c='oak', n=28); p.cyl(.035, 1.7, (0, 0, .05), c='oakl', n=12); shade(p, .34, .3, .42, (0, 0, 1.62)); p.ball(.035, (0, 0, 2.07), c='oak', mat='wood', n=8)
    p.tube([(.16, 0, 1.64), (.16, 0, 1.38)], .007, c='brass', mat='metal', smooth=0, n=5); p.ball(.028, (.16, 0, 1.36), c='brass', mat='metal', n=8)

@piece('cloud-loft-6', (3, 1), 'storage', surf=.7)
def media(p):
    legs(p, 2.7, .84, .16, r=.06, inset=.16, splay=0)
    p.slab(2.76, .86, .56, (0, 0, .13), rc=.12, r=.05, seg=3)
    p.box(1.22, .03, .4, (-.63, -.425, .21), c='cream', mat='paint', r=.012); p.box(1.22, .03, .4, (.63, -.425, .21), c='sage', mat='paint', r=.012)
    for x in (-1.12, 1.12): p.cyl(.05, .02, (x, -.435, .41), rot=(90, 0, 0), c='oakd', n=14, b=.006)

def frame(p, w, h, c='oak', t=.09, d=.07, mat='wood'):
    p.box(w, d, t, (0, -d / 2, h / 2 - t), c=c, mat=mat, r=.02); p.box(w, d, t, (0, -d / 2, -h / 2), c=c, mat=mat, r=.02)
    for s in (-1, 1): p.box(t, d, h - t * 1.6, (s * (w / 2 - t / 2), -d / 2, -h / 2 + t * .8), c=c, mat=mat, r=.02)
    p.box(w - .04, .02, h - .04, (0, -.012, -h / 2 + .02), c='cream', mat='paint', r=.004, cuts=False)

@piece('cloud-loft-7', (1, 1), 'decor', layer='wall')
def painting(p): frame(p, .86, 1.1); p.decal(.7, .94, 'painting', (0, -.026, 0))

@piece('cloud-loft-8', (1, 1), 'seat', seat=[[0, .56, 0, 0]])
def woven_stool(p):
    for sx in (-1, 1):
        for sy in (-1, 1): p.tube([(sx * .33, sy * .33, 0), (sx * .28, sy * .28, .56)], [.055, .06], c='oak', smooth=1, n=10); p.ball((.075, .075, .06), (sx * .275, sy * .275, .56), c='oak', mat='wood', n=12)
    for z in (.2, .34):
        for s in (-1, 1):
            p.tube([(-.3, s * .3, z), (.3, s * .3, z)], .03, c='oakl', smooth=0); p.tube([(s * .3, -.3, z + .05), (s * .3, .3, z + .05)], .03, c='oakl', smooth=0)
    p.soft(.62, .62, .13, (0, 0, .46), c='rope', mat='wicker', r=.06, bulge=-.01, n=7, sag=.035)

@piece('cloud-loft-9', (1, 1), 'storage')
def magazines(p):
    p.box(.8, .5, .05, (0, 0, .08), c='oak')
    for s in (-1, 1):
        p.box(.06, .54, .66, (s * .4, 0, 0), c='oakl', r=.025); p.box(.78, .035, .09, (0, s * .22, .44), c='oak', r=.014)
        for i in range(6): p.cyl(.018, .36, (-.3 + i * .12, s * .22, .1), c='oak', n=6, b=.004)
    for i, (c, h, x) in enumerate((('navy', .66, -.1), ('cream', .6, .04), ('coral', .54, -.05), ('sage', .5, .1))): p.box(.5, .035, h, (x, .13 - i * .08, .13), c=c, mat='paint', r=.006, seg=1, rot=(-5, 0, 0), cuts=False)

@piece('cloud-loft-10', (1, 1), 'seat', seat=[[0, .3, 0, 0]])
def floor_cushion(p):
    p.soft(.9, .9, .3, c='cream', r=.13, bulge=.04, n=9, dimple=.05)
    for z in (.07, .23):
        q = [(math.copysign(abs(math.cos(t)) ** .4, math.cos(t)) * .435, math.copysign(abs(math.sin(t)) ** .4, math.sin(t)) * .435, z) for t in [i / 32 * 6.2832 for i in range(32)]]
        p.tube(q, .014, c='#e2d2b4', mat='cloth', closed=True, smooth=1, n=5)
    p.ball((.04, .04, .018), (0, 0, .29), c='#e2d2b4', mat='cloth', n=10)

# ---- 3  ocean-cabin: study ------------------------------------------------------
def chair(p, at, c='green', wood='oak', yaw=0, back=True):
    n0 = len(p.bms)
    legs(p, .62, .6, .42, r=.045, inset=.05, c=wood, splay=.02)
    p.slab(.66, .62, .07, (0, 0, .4), rc=.1, c=wood, r=.025); p.soft(.56, .52, .09, (0, 0, .46), c=c, r=.04, bulge=.015, n=5)
    if back:
        for s in (-1, 1): p.tube([(s * .28, .27, .42), (s * .27, .33, 1.0)], .035, c=wood, smooth=1)
        p.slab(.62, .3, .05, (0, .355, .72), rc=.1, c=wood, r=.02, rot=(84, 0, 0)); p.soft(.46, .2, .05, (0, .3, .74), c=c, r=.025, bulge=.01, n=4, rot=(84, 0, 0))
    m = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
    for bm, *_ in p.bms[n0:]: bm.transform(m)

@piece('ocean-cabin-1', (3, 2), 'table', surf=.92, surf_area=[-1.4, -.85, 1.4, .1], seat=[[-.35, .56, .48, 180]])
def desk(p):
    y = .42
    p.slab(2.8, 1.0, .09, (0, y, .84), rc=.08, c='oakl', r=.035, seg=3)
    p.box(.78, .86, .8, (.94, y, .04), c='oak', r=.03)
    for z in (.1, .36, .6): front(p, .64, .2, (.94, y - .43, z), c='green', mat='paint', kc='brass')
    for sy in (-1, 1): p.box(.1, .1, .84, (-1.28, y + sy * .38, 0), c='oak', r=.025)
    p.box(.06, .72, .08, (-1.28, y, .24), c='oak', r=.02); p.box(1.8, .05, .3, (-.38, y + .4, .5), c='oak', r=.015)
    p.slab(1.0, .56, .018, (-.38, y - .1, .93), rc=.05, c='greend', mat='cloth', r=.006, cuts=False)
    chair(p, (-.35, -.52, 0), yaw=180)

@piece('ocean-cabin-2', (4, 3), 'rug', layer='rug')
def study_rug(p): rug(p, 3.8, 2.8, 'rug-study', edge='greend', rc=.2)

@piece('ocean-cabin-3', (1, 1), 'seat', seat=[[0, .56, .04, 0]], spin=1)
def desk_chair(p):
    for i in range(5):
        a = math.radians(i * 72 + 90); x, y = math.cos(a), math.sin(a)
        p.tube([(x * .05, y * .05, .16), (x * .36, y * .36, .1)], [.04, .028], c='black', mat='paint', smooth=1); p.ball((.05, .05, .055), (x * .37, y * .37, .055), c='black', mat='paint', n=10)
    p.cyl(.035, .3, (0, 0, .12), c='greyd', mat='metal', n=12)
    p.soft(.74, .7, .17, (0, -.02, .4), c='green', r=.08, bulge=.03, n=8); p.soft(.66, .16, .68, (0, .34, .62), c='green', r=.08, bulge=.03, n=8, rot=(-8, 0, 0))
    p.tube([(0, .3, .42), (0, .42, .56), (0, .42, .75)], .035, c='black', mat='paint')
    for s in (-1, 1): p.tube([(s * .36, .16, .46), (s * .43, .14, .6), (s * .43, 0, .72), (s * .42, -.18, .72)], .03, c='black', mat='paint'); p.soft(.1, .36, .07, (s * .42, -.06, .72), c='green', r=.03, n=3, bulge=.0)

@piece('ocean-cabin-4', (1, 1), 'decor', small=1)
def book_stack(p):
    z = 0
    for i, (c, w, h, r) in enumerate((('yellow', .74, .13, 4), ('green', .7, .11, -6), ('brown', .72, .12, 5), ('blue', .68, .11, -3), ('red', .64, .12, 8), ('greend', .62, .12, -7))):
        d = w * .74; m = (0, 0, r)
        p.box(w - .04, d - .05, h - .035, (.012, 0, z + .0175), c='#f3e8cd', mat='paint', r=.004, seg=1, rot=m, cuts=False)
        for zz in (z, z + h - .022): p.box(w, d, .022, (0, 0, zz), c=c, mat='cloth', r=.008, seg=1, rot=m, cuts=False)
        q = math.radians(r); p.box(.03, d, h, (-math.cos(q) * (w / 2 - .008), -math.sin(q) * (w / 2 - .008), z), c=c, mat='cloth', r=.012, seg=2, rot=m, cuts=False); z += h

@piece('ocean-cabin-5', (1, 1), 'light', small=1, light=dict(y=.62, c='#d9f0a8', p=.9), switch=1)
def banker(p):
    p.lathe([(0, 0), (.24, 0), (.25, .025), (.23, .05), (.13, .075), (.06, .1), (.03, .14), (0, .14)], c='brass', mat='metal', n=28)
    p.cyl(.028, .52, (0, 0, .1), c='brass', mat='metal', n=12); p.ball(.045, (0, 0, .3), c='brass', mat='metal', n=10)
    pr = []
    b = p.tube([(-.33, 0, .62), (.33, 0, .62)], .16, c='#2f9a4c', mat='glow', n=24, smooth=4)
    for v in b.verts:
        if v.co.z < .6: v.co.z = .6 - (.6 - v.co.z) * .06
    for s in (-1, 1): p.ball(.035, (s * .46, 0, .64), c='brass', mat='metal', n=10)
    p.tube([(.2, -.06, .6), (.2, -.06, .42)], .006, c='brass', mat='metal', smooth=0, n=5); p.ball(.022, (.2, -.06, .41), c='brass', mat='metal', n=8)

def case(p, w, d, h, shelves, c='oak', back='oakd', t=.07, base=.08, crown=True):
    for s in (-1, 1): p.box(t, d, h, (s * (w / 2 - t / 2), 0, 0), c=c, r=.02)
    p.box(w - t, .04, h - .08, (0, d / 2 - .04, .06), c=back, r=.006)
    for z in shelves: p.box(w - t * 1.6, d - .05, .055, (0, .01, z), c=c, r=.014)
    p.box(w - t, d - .03, base, (0, .01, 0), c=c, r=.02)
    if crown: p.slab(w + .08, d + .06, .08, (0, 0, h - .03), rc=.05, c='oakl', r=.03, seg=3)
    else: p.box(w, d, t, (0, 0, h - t), c=c, r=.02)

@piece('ocean-cabin-6', (2, 1), 'storage', surf=2.1, tall=1)
def bookshelf(p):
    case(p, 1.8, .74, 2.08, (.52, 1.04, 1.54), c='oak')
    for s in (-1, 1): front(p, .8, .4, (s * .42, -.35, .1), c='oakl', kc='brass')
    books_row(p, -.8, .8, -.05, .575, .42, d=.42, seed=3); books_row(p, -.8, .3, -.05, 1.095, .4, d=.42, seed=5); books_row(p, -.35, .8, -.05, 1.595, .4, d=.42, seed=9)
    p.ball(.14, (.55, -.08, 1.25), c='sky', mat='paint', n=18); p.cyl(.09, .04, (.55, -.08, 1.09), c='brass', mat='metal', n=14)
    pot(p, .11, .16, (-.6, -.1, 1.595), c='cream'); leaves(p, (-.6, -.1, 1.72), 12, .26, .1, seed=4)

@piece('ocean-cabin-7', (1, 1), 'decor', layer='wall')
def pinboard(p): frame(p, 1.0, .82, t=.07); p.decal(.88, .7, 'pinboard', (0, -.026, 0)); [p.ball(.02, q, c=c, mat='paint', n=8) for q, c in (((-.27, -.04, .27), 'red'), ((.2, -.04, .25), 'yellow'), ((.02, -.04, -.02), 'green'), ((.33, -.04, .06), 'blue'))]

@piece('ocean-cabin-8', (1, 1), 'decor', small=1, turn='globe')
def globe(p):
    p.lathe([(0, 0), (.22, 0), (.23, .03), (.2, .06), (.07, .09), (.045, .14), (.06, .17), (.03, .2), (0, .2)], c='walnut', mat='wood', n=24)
    arc = [(math.cos(a) * .335, 0, .52 + math.sin(a) * .335) for a in [math.radians(-100 + i * 20) for i in range(10)]]
    p.tube(arc, .02, c='brass', mat='metal', n=8, smooth=2)
    with p.part('globe', (0, 0, .52)):
        b = p.lathe([(math.sin(math.pi * i / 14) * .285 if 0 < i < 14 else 0, -math.cos(math.pi * i / 14) * .285) for i in range(15)], (0, 0, .52), c=(1, 1, 1), mat='decal-globe', n=28, rot=(0, 18, 0), uv='lathe')
        uvl = b.loops.layers.uv.active
        for f in b.faces:
            us = []
            for l in f.loops:
                q = Matrix.Rotation(math.radians(-18), 3, 'Y') @ (l.vert.co - Vector((0, 0, .52)))
                u = math.atan2(q.y, q.x) / 6.28318 + .5; us.append(u); l[uvl].uv = (u, math.asin(max(-1, min(1, q.z / .285))) / math.pi + .5)
            if max(us) - min(us) > .5:
                for l in f.loops:
                    if l[uvl].uv.x < .5: l[uvl].uv.x += 1

@piece('ocean-cabin-9', (1, 1), 'decor', small=1)
def pencil_pot(p):
    p.lathe([(0, 0), (.17, 0), (.19, .03), (.2, .34), (.185, .36), (.17, .34), (.165, .1), (0, .1)], c='sage', mat='paint', n=26)
    for i, (c, a, t) in enumerate((('red', 0, 1), ('blue', 70, 1), ('yellow', 140, 1), ('green', 210, 1), ('oakl', 280, 0), ('oakl', 330, 0))):
        x, y = math.cos(math.radians(a)) * .09, math.sin(math.radians(a)) * .09; tip = (x * 2.0, y * 2.0, .68 + (i % 3) * .05)
        p.tube([(x, y, .1), tip], .024, c=c, mat='paint', smooth=0, n=6, caps=False)
        d = Vector((tip[0] - x, tip[1] - y, tip[2] - .1)).normalized()
        if t: p.tube([tip, tuple(Vector(tip) + d * .07)], [.024, .004], c='birch', smooth=0, n=6)
        else: p.tube([tip, tuple(Vector(tip) + d * .05), tuple(Vector(tip) + d * .14)], [.03, .036, .006], c='walnut', mat='plush', smooth=2, n=8)

@piece('ocean-cabin-10', (1, 1), 'storage', small=1)
def file_box(p):
    p.box(.74, .56, .4, c='cream', mat='paint', r=.02); p.box(.8, .62, .16, (0, 0, .36), c='green', mat='paint', r=.03)
    p.box(.26, .02, .13, (0, -.285, .12), c='brass', mat='metal', r=.008, seg=1); p.box(.2, .02, .08, (0, -.292, .145), c='cream', mat='paint', r=.004, seg=1)
    for s in (-1, 1): p.box(.1, .1, .1, (s * .34, -.25, 0), c='brass', mat='metal', r=.02); p.box(.09, .09, .06, (s * .37, -.28, .42), c='brass', mat='metal', r=.02)

# ---- 4  forest-treehouse: play -----------------------------------------------------
@piece('forest-treehouse-1', (3, 2), 'bed', bed=[0, .2, .05, 90])
def play_mat(p):
    def sup(a, b, e=.45): return [(math.copysign(abs(math.cos(t)) ** e, math.cos(t)) * a, math.copysign(abs(math.sin(t)) ** e, math.sin(t)) * b) for t in [i / 36 * 2 * math.pi for i in range(36)]]
    p.soft(2.6, 1.6, .2, c='cream', r=.09, bulge=.02, n=9)
    b = p.tube([(x, y, .2) for x, y in sup(1.22, .74)], .19, c='green', mat='cloth', n=14, closed=True, smooth=2)
    p.paint(b, lambda co, n, c: 'mint' if int((math.atan2(co.y / .74, co.x / 1.22) + math.pi) / (2 * math.pi) * 22) % 2 else 'saged', hard=True)
    p.ball(.13, (.6, -.1, .33), c='orange', mat='paint', n=18)
    for x in (-.17, .17):
        for s in (-1, 1): p.ball((.085, .085, .06), (-.35 + x, .22 + s * .055, .26), c='green', mat='plush', n=12)
    p.soft(.34, .12, .1, (-.35, .22, .21), c='green', mat='plush', r=.05, n=4)
    p.pillow(.62, .46, .24, (-.72, -.12, .2), c='sage', rot=(0, 0, 24))

@piece('forest-treehouse-2', (4, 3), 'rug', layer='rug')
def road_rug(p): rug(p, 3.8, 2.8, 'rug-road', edge='green', rc=.2)

@piece('forest-treehouse-3', (1, 2), 'toy', seat=[[0, .78, -.05, 0]], rock=1)
def horse(p):
    for s in (-1, 1):
        p.tube([(s * .25, -.86, .2), (s * .26, -.5, .06), (s * .26, 0, .03), (s * .26, .5, .06), (s * .25, .86, .2)], .045, c='walnut', n=10)
        for y, k in ((-.34, -.08), (.38, .1)): p.tube([(s * .24, y + k, .08), (s * .17, y, .5)], [.055, .085], c='oakl', smooth=1, n=10)
    for y in (-.5, .5): p.tube([(-.26, y, .08), (.26, y, .08)], .03, c='walnut', smooth=0)
    p.soft(.44, 1.0, .42, (0, .03, .42), c='oakl', mat='wood', r=.2, bulge=.03, n=7)
    p.tube([(0, -.34, .68), (0, -.52, .92), (0, -.6, 1.16)], [.2, .17, .15], c='oakl', n=14); p.soft(.27, .46, .27, (0, -.72, 1.06), c='oakl', mat='wood', r=.12, n=6, rot=(24, 0, 0)); p.soft(.22, .14, .19, (0, -.95, 1.0), c='birch', mat='wood', r=.08, n=5, rot=(24, 0, 0))
    for s in (-1, 1):
        p.lathe([(0, 0), (.05, .02), (.04, .1), (0, .17)], (s * .1, -.52, 1.31), rot=(0, s * 14, 0), c='oakl', mat='wood', n=10, smooth=2); p.ball((.025, .035, .04), (s * .138, -.72, 1.24), c='black', mat='paint', n=10)
        p.tube([(s * .26, -.02, .72), (s * .27, .0, .5)], .014, c='brass', mat='metal', smooth=0); p.tube([(s * .2, -.56, 1.0), (s * .33, -.56, 1.0)], .025, c='walnut', smooth=0)
    for i in range(7): t = i / 6; p.ball((.05, .1, .11), (0, -.5 + t * .2, 1.38 - t * .52), c='walnut', mat='plush', n=10)
    p.ball((.06, .1, .08), (0, -.62, 1.36), c='walnut', mat='plush', n=10); p.tube([(0, .5, .74), (0, .7, .7), (0, .78, .46)], [.05, .09, .03], c='walnut', mat='plush', n=10)
    p.soft(.5, .46, .1, (0, .02, .78), c='green', r=.05, n=6, sag=.04); p.soft(.56, .3, .34, (0, .02, .5), c='green', r=.05, n=4, bulge=.0)

@piece('forest-treehouse-4', (2, 2), 'seat', seat=[[0, .5, .12, 0]])
def beanbag(p):
    b = p.lathe([(0, 0), (.52, 0), (.74, .09), (.8, .28), (.74, .52), (.56, .8), (.34, 1.02), (.16, 1.14), (.08, 1.2), (0, 1.21)], c='green', mat='cloth', n=36, smooth=4)
    for v in b.verts:
        a = math.atan2(v.co.y, v.co.x); z = v.co.z
        g = math.exp(-((v.co.x / .5) ** 2 + ((v.co.y + .5) / .52) ** 2 + ((z - .82) / .42) ** 2)); v.co.y += g * .5; v.co.z -= g * .22
        k = 1 + .022 * math.sin(a * 8) * min(1, z * 2.4) * (1 - z / 1.3); v.co.x *= k; v.co.y *= k
        v.co.y += max(0, z - .5) * .28

@piece('forest-treehouse-5', (1, 1), 'toy', spin=1)
def ring_toss(p):
    p.cyl(.43, .09, c='oak', n=36, b=.03); p.cyl(.06, .82, (0, 0, .08), r2=.045, c='oakl', n=14); p.ball(.09, (0, 0, .96), c='oakl', mat='wood', n=14)
    def ring(at, r, c, rot): p.tube([(math.cos(a) * r, math.sin(a) * r, 0) for a in [i / 20 * 6.2832 for i in range(20)]], .036, c=c, mat='paint', closed=True, smooth=1, n=10, at=at, rot=rot)
    ring((0, 0, .13), .22, 'blue', (0, 0, 0)); ring((.02, 0, .23), .21, 'yellow', (8, 6, 0)); ring((0, .02, .36), .2, 'red', (-10, 8, 0)); ring((-.02, 0, .5), .19, 'blue', (6, -12, 0)); ring((.3, -.22, .14), .17, 'green', (0, 12, 0))

@piece('forest-treehouse-6', (2, 1), 'toy', open='lid')
def toy_chest(p):
    p.box(1.7, .8, .52, (0, 0, .04), c='oak', r=.03); p.box(1.42, .03, .34, (0, -.405, .12), c='green', mat='paint', r=.012)
    for s in (-1, 1):
        for sy in (-1, 1): p.box(.13, .13, .6, (s * .81, sy * .36, 0), c='oakl', r=.025)
    p.box(1.5, .6, .02, (0, 0, .5), c='brownd', r=.004)
    with p.part('lid', (0, .4, .58)):
        p.box(1.78, .86, .1, (0, 0, .57), c='oakl', r=.035); p.box(1.6, .7, .06, (0, 0, .65), c='oak', r=.025)
        p.box(.16, .04, .16, (0, -.43, .52), c='brass', mat='metal', r=.015)
    p.ball(.16, (.12, -.1, .46), c='white', mat='paint', n=16); p.ball(.15, (-.5, 0, .46), c='bear', mat='plush', n=16); p.ball(.14, (.52, .02, .46), c='green', mat='plush', n=14)

@piece('forest-treehouse-7', (1, 1), 'toy', layer='wall', sound='bounce')
def hoop(p):
    p.slab(1.04, .8, .06, (0, 0, 0), rc=.18, c='green', mat='paint', r=.02, rot=(90, 0, 0)); p.slab(.94, .7, .02, (0, -.055, 0), rc=.14, c='white', mat='paint', r=.006, rot=(90, 0, 0))
    for a, b in (((-.22, -.03), (.22, -.03)), ((-.22, .24), (.22, .24)), ((-.22, -.03), (-.22, .24)), ((.22, -.03), (.22, .24))): p.tube([(a[0], -.08, a[1]), (b[0], -.08, b[1])], .014, c='green', mat='paint', smooth=0, n=6)
    p.box(.16, .1, .1, (0, -.1, -.24), c='red', mat='paint', r=.02); ring = [(math.cos(a) * .23, -.38 + math.sin(a) * .23, -.18) for a in [i / 24 * 6.2832 for i in range(24)]]
    p.tube(ring, .025, c='red', mat='paint', closed=True, smooth=1, n=8)
    for i in range(12):
        a = i / 12 * 6.2832
        for s in (-1, 1): p.tube([(math.cos(a) * .22, -.38 + math.sin(a) * .22, -.19), (math.cos(a + s * .4) * .16, -.38 + math.sin(a + s * .4) * .16, -.36), (math.cos(a) * .13, -.38 + math.sin(a) * .13, -.52)], .008, c='white', mat='cloth', smooth=2, n=4, caps=False)

@piece('forest-treehouse-8', (1, 1), 'toy', small=1)
def blocks(p):
    p.box(.24, .24, .24, (-.3, 0, 0), c='cream', mat='paint', r=.025); p.box(.24, .24, .24, (-.3, 0, .24), c='red', mat='paint', r=.025)
    p.box(.24, .24, .24, (.0, 0, 0), c='yellow', mat='paint', r=.025); p.box(.24, .24, .24, (.3, .02, 0), c='green', mat='paint', r=.025)
    p.box(.52, .24, .13, (.1, 0, .24), c='blue', mat='paint', r=.02); p.box(.2, .2, .2, (.0, 0, .37), c='green', mat='paint', r=.02); p.box(.2, .2, .2, (-.02, 0, .57), c='yellow', mat='paint', r=.02, rot=(0, 0, 8))
    p.prism([(-.16, 0), (.16, 0), (0, .17)], .2, (-.02, .1, .77), c='red', mat='paint', r=.015, rot=(90, 0, 8)); p.cyl(.09, .24, (.27, 0, .37), c='yellow', mat='paint', n=20); p.lathe([(.11, 0), (0, .16)], (.27, 0, .61), c='orange', mat='paint', n=20)

def bear(p, k=1, c='bear', at=(0, 0, 0)):
    n0 = len(p.bms); m = 'plush'
    p.ball((.26, .22, .28), (0, .02, .3), c=c, mat=m, n=20); p.ball((.18, .08, .2), (0, -.16, .3), c='birch', mat=m, n=16); p.ball((.26, .23, .23), (0, 0, .72), c=c, mat=m, n=20)
    p.ball((.11, .1, .085), (0, -.2, .66), c='birch', mat=m, n=14); p.ball((.035, .025, .026), (0, -.295, .69), c='black', mat='paint', n=10)
    for s in (-1, 1):
        p.ball((.095, .06, .095), (s * .19, .02, .92), c=c, mat=m, n=14); p.ball((.055, .03, .055), (s * .19, -.035, .92), c='birch', mat=m, n=10); p.ball(.024, (s * .09, -.215, .76), c='black', mat='paint', n=8)
        p.tube([(s * .2, -.02, .48), (s * .32, -.08, .34), (s * .3, -.2, .24)], [.085, .09, .085], c=c, mat=m, n=12); p.tube([(s * .15, -.05, .12), (s * .25, -.28, .11)], [.12, .11], c=c, mat=m, n=12, smooth=2); p.ball((.1, .035, .1), (s * .26, -.38, .12), c='birch', mat=m, n=12)
        p.ball((.09, .04, .06), (s * .08, -.2, .515), c='green', mat='cloth', n=10)
    p.ball(.032, (0, -.225, .515), c='greend', mat='cloth', n=8)
    for bm, *_ in p.bms[n0:]: bm.transform(Matrix.Translation(Vector(at)) @ Matrix.Scale(k, 4))

@piece('forest-treehouse-9', (1, 1), 'toy', small=1, sound='squeak')
def teddy(p): bear(p, .95, at=(0, .08, 0))

@piece('forest-treehouse-10', (1, 1), 'toy', small=1, turn='top')
def top(p):
    p.cyl(.3, .08, c='oak', n=32)
    with p.part('top', (0, 0, .1)):
        for (r0, z0, r1, z1, c) in ((.02, .1, .17, .22, 'red'), (.17, .22, .27, .32, 'yellow'), (.27, .32, .29, .42, 'green'), (.29, .42, .26, .5, 'blue'), (.26, .5, .16, .57, 'yellow'), (.16, .57, .06, .61, 'red')): p.lathe([(r0, z0), ((r0 + r1) / 2 + .008, (z0 + z1) / 2), (r1, z1)], c=c, mat='paint', n=32)
        p.cyl(.045, .22, (0, 0, .59), c='oakl', n=14); p.ball(.058, (0, 0, .81), c='oakl', mat='wood', n=12)

# ---- 5  space-pod: storage --------------------------------------------------------
@piece('space-pod-1', (3, 1), 'storage', surf=.92)
def sideboard(p):
    legs(p, 2.7, .8, .2, r=.055, inset=.14, splay=.04); p.box(2.72, .8, .66, (0, 0, .18), c='oak', r=.035); p.slab(2.84, .88, .08, (0, 0, .84), rc=.08, c='oakl', r=.03)
    for i in (-1, 0, 1):
        p.box(.84, .04, .52, (i * .88, -.4, .25), c='oakl', r=.02); p.box(.64, .02, .34, (i * .88, -.415, .34), c='straw', mat='wicker', r=.006, cuts=False)
        p.cyl(.02, .14, (i * .88 + (.36 if i < 1 else -.36), -.44, .44), c='walnut', n=8)

@piece('space-pod-2', (4, 3), 'rug', layer='rug')
def jute(p): rug(p, 3.8, 2.8, 'rug-jute', edge='cream', rc=.06)

def basket(p, r, h, c='straw', at=(0, 0, 0), r0=.82, open_=True):
    p.lathe([(0, 0), (r * r0, 0), (r * (r0 + .06), .04), (r, h * .6), (r * 1.0, h - .02), (r * .97, h), (r * .9, h), (r * .9, h * .5), (r * r0 * .9, .06), (0, .06)] if open_ else [(0, 0), (r * r0, 0), (r, h * .6), (r, h), (0, h)], at, c=c, mat='wicker', n=30, sharp=70)
    p.tube([(at[0] + math.cos(a) * r * .97, at[1] + math.sin(a) * r * .97, at[2] + h) for a in [i / 26 * 6.2832 for i in range(26)]], .035, c=c, mat='wicker', closed=True, smooth=1, n=8)

@piece('space-pod-3', (1, 1), 'storage')
def storage_basket(p):
    basket(p, .42, .6)
    for s in (-1, 1): p.tube([(s * .38, -.12, .56), (s * .46, -.1, .74), (s * .47, 0, .79), (s * .46, .1, .74), (s * .38, .12, .56)], .032, c='strawd', mat='wicker', n=8)
    p.soft(.6, .56, .16, (0, 0, .44), c='cream', mat='plush', r=.07, bulge=.05, n=6, wrinkle=.06)

@piece('space-pod-4', (1, 1), 'seat', surf=.72)
def step_stool(p):
    for s in (-1, 1): p.tube([(s * .4, .3, 0), (s * .32, .22, .68)], .045, c='oak', smooth=0); p.tube([(s * .4, -.42, 0), (s * .33, .02, .68)], .045, c='oak', smooth=0)
    p.slab(.84, .4, .08, (0, .14, .66), rc=.06, c='oakl', r=.025); p.slab(.86, .34, .07, (0, -.28, .32), rc=.06, c='oakl', r=.025)

@piece('space-pod-5', (1, 1), 'storage')
def coat_stand(p):
    p.cyl(.3, .07, c='walnut', n=28); p.cyl(.045, 1.8, (0, 0, .05), c='oak', n=12); p.ball(.07, (0, 0, 1.88), c='oak', mat='wood', n=12)
    for i, z in enumerate((1.66, 1.5, 1.34, 1.6)):
        a = i * 1.7 + .4; p.tube([(0, 0, z - .06), (math.cos(a) * .14, math.sin(a) * .14, z), (math.cos(a) * .26, math.sin(a) * .26, z + .12)], .03, c='oak', n=8)
    for k, (dx, h) in enumerate(((0, .82), (.07, .7))): p.box(.26, .06, h, (.24 + dx * .4, -.03 - dx, 1.62 - h), c='#7fa9c4', mat='cloth', r=.028, rot=(0, 3, -20)); [p.box(.264, .066, .05, (.24 + dx * .4 + z * .05, -.03 - dx, 1.62 - h + z), c='cream', mat='cloth', r=.02, rot=(0, 3, -20)) for z in (.05, .14)]

@piece('space-pod-6', (2, 1), 'storage', surf=1.74, tall=1)
def cubes(p):
    w, d, h = 1.7, .74, 1.7
    p.box(w, d, .08, (0, 0, 0), c='oak', r=.025); p.box(w, d, .08, (0, 0, h - .08), c='oakl', r=.025); p.box(w - .1, d - .02, .07, (0, 0, h / 2 - .035), c='oak', r=.02); p.box(w - .06, .04, h - .1, (0, d / 2 - .03, .05), c='oakd', r=.006)
    for x in (-w / 2 + .04, 0, w / 2 - .04): p.box(.08, d, h - .04, (x, 0, .02), c='oak', r=.025)
    p.box(.68, .6, .62, (-.41, -.04, .09), c='sage', mat='cloth', r=.03); p.slab(.24, .09, .02, (-.41, -.345, .5), rc=.04, c='greend', mat='cloth', r=.006, rot=(90, 0, 0), cuts=False)
    p.box(.68, .6, .62, (.41, -.04, .9), c='cream', mat='cloth', r=.03); p.slab(.24, .09, .02, (.41, -.345, 1.32), rc=.04, c='brownd', mat='cloth', r=.006, rot=(90, 0, 0), cuts=False)
    pot(p, .17, .24, (-.41, -.06, .9), c='cream'); leaves(p, (-.41, -.06, 1.1), 14, .34, .15, seed=8); books_row(p, .08, .5, -.06, .08, .56, d=.4, seed=12); pot(p, .12, .18, (.63, -.08, .08), c='terra'); leaves(p, (.63, -.08, .24), 12, .24, .1, c='leafl', seed=3)

@piece('space-pod-7', (1, 1), 'storage', layer='wall')
def hooks(p):
    p.slab(1.7, .2, .06, (0, 0, 0), rc=.06, c='oakl', r=.02, rot=(90, 0, 0))
    for i in range(5): x = -.66 + i * .33; p.cyl(.035, .03, (x, -.05, .02), rot=(90, 0, 0), c='iron', mat='metal', n=12); p.tube([(x, -.07, .02), (x, -.16, -.02), (x, -.18, -.1), (x, -.24, -.08), (x, -.26, .0)], .018, c='iron', mat='metal', n=8)

@piece('space-pod-8', (1, 1), 'storage', surf=.92)
def crates(p):
    for z, s, r in ((0, 1, 0), (.46, .92, 7)):
        w, d = .86 * s, .74 * s
        for zz in (0, .15, .3):
            for sy in (-1, 1): p.box(w, .045, .125, (0, 0, z + zz), c='oakl', r=.014, rot=(0, 0, r), jitter=.07); m = p.bms[-1][0]; m.transform(Matrix.Rotation(math.radians(r), 4, 'Z') @ Matrix.Translation((0, sy * d / 2, 0)) @ Matrix.Rotation(math.radians(-r), 4, 'Z'))
            for sx in (-1, 1): p.box(.045, d, .125, (0, 0, z + zz), c='oak', r=.014, rot=(0, 0, r), jitter=.07); m = p.bms[-1][0]; m.transform(Matrix.Rotation(math.radians(r), 4, 'Z') @ Matrix.Translation((sx * w / 2, 0, 0)) @ Matrix.Rotation(math.radians(-r), 4, 'Z'))
        p.box(w - .03, d - .03, .03, (0, 0, z + (.02 if z else .02)), c='oakd', r=.005, rot=(0, 0, r))
        for sx in (-1, 1):
            for sy in (-1, 1): p.box(.07, .07, .43, (0, 0, z), c='oak', r=.014); p.bms[-1][0].transform(Matrix.Rotation(math.radians(r), 4, 'Z') @ Matrix.Translation((sx * (w / 2 - .06), sy * (d / 2 - .06), 0)))
    p.soft(.62, .5, .22, (0, 0, .66), c='orange', mat='paint', r=.1, bulge=.06, n=4) if False else None
    for i in range(7): a = i * 2.4; r = .1 + .04 * i % .22; p.ball(.115, (math.cos(a) * r * 1.3, math.sin(a) * r, .82 + (i % 2) * .04), c=['red', 'red', 'leafl'][i % 3], mat='paint', n=14)

@piece('space-pod-9', (1, 1), 'storage')
def hamper(p):
    basket(p, .36, .82, r0=.86, open_=False); p.lathe([(.375, .72), (.39, .74), (.39, .84), (.37, .86)], c='cream', mat='cloth', n=30)
    p.lathe([(.4, 0), (.41, .03), (.38, .07), (.2, .1), (0, .11)], (0, 0, .86), c='straw', mat='wicker', n=30); p.tube([(-.1, 0, .95), (-.07, 0, 1.03), (.07, 0, 1.03), (.1, 0, .95)], .025, c='strawd', mat='wicker')
    for s in (-1, 1): p.ball((.07, .03, .045), (s * .055, -.4, .78), c='cream', mat='cloth', n=10)

def shoe(p, at, c, boot=0, sole='cream'):
    x, y, z = at; p.soft(.15, .36, .05, (x, y, z), c=sole, mat='paint', r=.024, n=4, bulge=0); p.soft(.15, .22, .13, (x, y - .07, z + .035), c=c, mat='paint', r=.06, n=5, bulge=.01); p.soft(.145, .16, .17 + boot, (x, y + .09, z + .035), c=c, mat='paint', r=.05, n=5, bulge=.0)

@piece('space-pod-10', (2, 1), 'storage', surf=.86)
def shoe_rack(p):
    for s in (-1, 1): p.box(.07, .56, .82, (s * .8, 0, 0), c='oak', r=.025)
    for z in (.12, .5): p.box(1.56, .5, .05, (0, 0, z), c='oakl', r=.015)
    p.slab(1.74, .62, .06, (0, 0, .8), rc=.06, c='oakl', r=.02)
    for i, (c, b, z) in enumerate((('white', 0, .55), ('red', 0, .55), ('blue', 0, .55), ('brown', 0, .17), ('yellow', .1, .17), ('green', .1, .17))):
        x = -.52 + (i % 3) * .52
        for s in (-1, 1): shoe(p, (x + s * .09, -.02, z), c, b, sole='cream' if c != 'yellow' else 'orange')
