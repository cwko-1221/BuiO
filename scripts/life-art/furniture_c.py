"""Extra pieces beyond the ten sets: sold at the island shop, given by neighbours or made at the workbench."""
from furniture_b import *

@piece('life-bed', (2, 3), 'bed', bed=[0, .62, .1, 0])
def framed_bed(p):
    for y, h in ((1.32, 1.25), (-1.32, .72)):
        p.slab(1.86, h - .2, .1, (0, y + .05, h / 2 + .12), rc=.24, c='oakl', rot=(90, 0, 0), grain='x')
        for x in (-.9, .9): p.cyl(.075, h, (x, y, 0), c='oak', n=14); p.ball(.095, (x, y, h + .05), c='oakl', mat='wood', n=12)
    for x in (-.88, .88): p.box(.08, 2.6, .2, (x, 0, .22), c='oak')
    p.box(1.7, 2.55, .08, (0, 0, .24), c='oakd'); p.soft(1.68, 2.52, .3, (0, 0, .3), c='white', r=.12, bulge=.03, n=9)
    p.soft(1.84, 1.78, .24, (0, -.36, .44), c='sage', mat='plush', r=.12, bulge=.05, n=10, wrinkle=.02); p.soft(1.86, .3, .17, (0, .48, .55), c='cream', r=.08, bulge=.03, n=8)
    p.pillow(1.1, .56, .3, (0, .98, .56), c='cream', rot=(16, 0, 0))

@piece('life-tv', (2, 1), 'decor', surf=1.5, switch=1, tv=1)
def retro_tv(p):
    legs(p, 1.3, .6, .5, r=.05, splay=.08); p.slab(1.5, .7, 1.0, (0, 0, .46), rc=.1, c='oak', r=.06, corner=4); p.box(1.3, .06, .8, (0, -.34, .56), c='cream', mat='paint', r=.05)
    p.slab(.94, .66, .05, (-.13, -.355, .96), rc=.14, c='black', mat='paint', rot=(90, 0, 0)); p.slab(.84, .57, .03, (-.13, -.388, .96), rc=.14, c='#8fd6e0', mat='glow', rot=(90, 0, 0), cuts=False)
    for z in (1.16, .98): p.lathe([(0, 0), (.06, 0), (.055, .04), (0, .045)], (.5, -.37, z), rot=(90, 0, 0), c='brass', mat='metal', n=14)
    for i in range(4): p.box(.16, .015, .018, (.5, -.375, .68 + i * .05), c='brown', mat='paint', r=.004, seg=1, cuts=False)
    for s in (-1, 1): p.tube([(0, .05, 1.46), (s * .34, .05, 1.92)], .014, c='grey', mat='metal', n=6, smooth=0); p.ball(.03, (s * .34, .05, 1.92), c='red', n=10)

@piece('life-gramophone', (1, 1), 'music', small=1, music=1, turn='disc', switch=1)
def gramophone(p):
    p.slab(.7, .7, .2, (0, 0, .02), rc=.07, c='walnut', r=.03); p.slab(.76, .76, .04, (0, 0, 0), rc=.08, c='walnutd', r=.015); p.slab(.74, .74, .035, (0, 0, .21), rc=.08, c='brown', r=.015)
    with p.part('disc', (0, -.05, .25)):
        p.cyl(.28, .025, (0, -.05, .25), c='black', mat='paint', n=34, b=.006); p.cyl(.1, .01, (0, -.05, .272), c='coral', mat='paint', n=20, b=.002); p.ball(.016, (0, -.05, .29), c='brass', mat='metal', n=8); p.box(.05, .02, .004, (.05, -.05, .281), c='cream', mat='paint', r=0, cuts=False)
    p.tube([(.26, .28, .24), (.26, .28, .5), (.18, .26, .62), (.04, .2, .66)], [.026, .026, .03, .045], c='brass', mat='metal', n=10); p.lathe([(.04, 0), (.08, .12), (.17, .26), (.32, .36), (.36, .37), (.33, .33), (.18, .22), (.06, .06), (0, .04)], (.05, .2, .64), rot=(52, 0, -12), c='brass', mat='metal', n=24, smooth=2)
    p.tube([(.26, .26, .3), (.24, .0, .33), (.12, -.05, .3)], .014, c='brass', mat='metal', n=6); p.tube([(.35, 0, .12), (.43, 0, .12), (.43, 0, .05), (.49, 0, .05)], .014, c='brass', mat='metal', n=6)

@piece('life-piano', (2, 1), 'music', surf=1.42, seat=[[0, .5, .62, 180]], piano=1, tall=1)
def piano(p):
    p.box(1.8, .42, 1.36, (0, .22, 0), c='walnut', r=.04); p.box(1.92, .52, .07, (0, .2, 1.35), c='brown', r=.03); p.box(1.8, .46, .1, (0, -.12, .6), c='walnut', r=.03)
    for x in (-.86, .86): p.box(.1, .44, .2, (x, -.12, .68), c='walnut', r=.03); p.lathe([(.06, 0), (.045, .1), (.06, .3), (.05, .6)], (x, -.28, 0), c='brown', mat='wood', n=12, smooth=2)
    for i in range(14): p.box(.108, .28, .04, (-.75 + i * .1155, -.17, .69), c='white', mat='paint', r=.008, seg=1, cuts=False, jitter=0)
    for i in range(13):
        if i % 7 not in (2, 6): p.box(.055, .16, .035, (-.692 + i * .1155, -.11, .725), c='black', mat='paint', r=.008, seg=1, cuts=False)
    p.box(.7, .03, .36, (0, -.04, .9), c='brown', r=.012, rot=(-14, 0, 0)); p.box(.3, .01, .3, (-.13, -.075, .94), c='white', mat='paint', r=.002, rot=(-14, 0, 0), cuts=False); p.box(.3, .01, .3, (.16, -.075, .94), c='cream', mat='paint', r=.002, rot=(-14, 0, 0), cuts=False)
    for x in (-.45, .45): p.tube([(x, 0, 1.12), (x, -.14, 1.12), (x, -.14, 1.18)], .018, c='brass', mat='metal', n=6); candle(p, .035, .16, (x, -.14, 1.18))

@piece('life-fridge', (1, 1), 'kitchen', open=1, surf=1.72, tall=1)
def fridge(p):
    p.slab(.86, .74, 1.68, (0, .04, .04), rc=.16, c='mint', mat='paint', r=.05); [p.cyl(.05, .06, (x, y, 0), c='greyd', mat='metal', n=10) for x in (-.3, .3) for y in (-.2, .3)]
    p.slab(.8, .44, .08, (0, -.33, 1.48), rc=.1, c='#c9ead6', mat='paint', r=.035, rot=(90, 0, 0))
    with p.part('door', (-.4, -.33, .7)): p.slab(.8, 1.1, .08, (0, -.33, .66), rc=.1, c='#c9ead6', mat='paint', r=.035, rot=(90, 0, 0)); p.tube([(.28, -.41, .9), (.28, -.46, .94), (.28, -.46, 1.1), (.28, -.41, 1.14)], .022, c='grey', mat='metal'); p.box(.12, .01, .13, (-.1, -.415, .86), c='yellow', mat='paint', r=.002, cuts=False, rot=(0, 5, 0)); p.ball((.03, .014, .03), (-.1, -.42, .99), c='red', n=8)
    p.tube([(.2, -.41, 1.35), (.2, -.45, 1.36), (.3, -.45, 1.36), (.3, -.41, 1.35)], .018, c='grey', mat='metal'); p.box(.2, .01, .05, (-.2, -.412, 1.52), c='grey', mat='metal', r=.004)

@piece('life-stove', (1, 1), 'kitchen', light=dict(y=.5, c='#ff9a4a', p=.5), switch=1, sound='cook')
def stove(p):
    p.box(.88, .78, .86, (0, .02, .04), c='cream', mat='paint', r=.05); p.box(.94, .84, .06, (0, .02, .88), c='greyd', mat='metal', r=.025); p.box(.9, .07, .2, (0, .4, .92), c='cream', mat='paint', r=.03)
    p.slab(.68, .42, .05, (0, -.37, .42), rc=.07, c='coral', mat='paint', rot=(90, 0, 0)); p.slab(.46, .24, .02, (0, -.415, .42), rc=.05, c='#ff9d4d', mat='glow', rot=(90, 0, 0), cuts=False); p.tube([(-.24, -.4, .67), (-.24, -.46, .67), (.24, -.46, .67), (.24, -.4, .67)], .02, c='brass', mat='metal')
    for i in range(4): p.lathe([(0, 0), (.045, 0), (.04, .04), (0, .045)], (-.27 + i * .18, -.375, .8), rot=(90, 0, 0), c='brass', mat='metal', n=12)
    for x, y in ((-.22, -.14), (.22, -.14), (-.22, .2), (.22, .2)): p.lathe([(.14, 0), (.14, .02), (.11, .025), (.1, .0)], (x, y, .94), c='black', mat='paint', n=18)
    p.lathe([(0, 0), (.17, 0), (.185, .02), (.185, .2), (.17, .2), (.165, .03), (0, .03)], (-.22, .2, .965), c='red', mat='paint', n=22); p.lathe([(.19, .0), (.18, .02), (.08, .06), (0, .065)], (-.22, .2, 1.165), c='red', mat='paint', n=22); p.ball(.03, (-.22, .2, 1.26), c='brass', mat='metal', n=10)

@piece('life-bath', (3, 2), 'bath', bed=[0, .3, 0, 90], steam=[0, .8, 0], sound='water', bath=1)
def bathtub(p):
    pr = [(0, .12), (.8, .12), (.98, .2), (1.08, .5), (1.14, .76), (1.2, .8), (1.2, .85), (1.14, .87), (1.07, .82), (1.0, .5), (.9, .26), (0, .2)]
    p.lathe(pr, c='white', mat='paint', n=40, squash=.62, smooth=2, sharp=180); p.lathe([(1.0, .66), (0, .66)], c='#8fd6ea', mat='water', n=36, squash=.6)
    for x in (-.7, .7):
        for y in (-.32, .32): p.lathe([(0, 0), (.06, 0), (.07, .04), (.05, .1), (.09, .24)], (x, y, 0), c='brass', mat='metal', n=12, smooth=2)
    p.tube([(1.12, 0, .3), (1.24, 0, .6), (1.22, 0, 1.12), (1.0, 0, 1.16), (.94, 0, 1.04)], .035, c='brass', mat='metal', n=10); [p.ball((.05, .05, .04), (1.2, y, .95), c='brass', mat='metal', n=10) for y in (-.12, .12)]; p.tube([(1.2, -.12, .95), (1.2, .12, .95)], .018, c='brass', mat='metal')
    rnd = random.Random(3); [p.ball(rnd.uniform(.05, .12), (math.cos(i * 2.4) * .8 * math.sqrt(i / 26), math.sin(i * 2.4) * .44 * math.sqrt(i / 26), .67), c='white', mat='plush', n=8) for i in range(26)]
    p.ball((.1, .08, .07), (-.35, -.1, .75), c='yellow', n=12); p.ball(.055, (-.41, -.12, .84), c='yellow', n=12); p.ball((.03, .02, .014), (-.47, -.135, .835), c='orange', n=8)

@piece('life-sink', (1, 1), 'bath', sound='water', surf_area=[-.4, -.2, .4, .3])
def basin(p):
    p.box(.8, .62, .74, (0, .06, .04), c='sage', mat='paint', r=.03); [front(p, .35, .58, (x, -.26, .1), c='#b3c097', mat='paint', kc='brass') for x in (-.185, .185)]
    p.slab(.92, .74, .06, (0, .04, .78), rc=.08, c='white', mat='paint', r=.02); p.lathe([(0, 0), (.16, .01), (.27, .1), (.3, .16), (.28, .165), (.24, .1), (.14, .04), (0, .035)], (0, 0, .83), c='white', mat='paint', n=26, smooth=2)
    p.tube([(0, .32, .84), (0, .32, 1.12), (0, .2, 1.17), (0, .12, 1.08)], .025, c='brass', mat='metal'); [p.ball((.04, .04, .03), (x, .32, .87), c='brass', mat='metal', n=8) for x in (-.12, .12)]
    p.cyl(.05, .1, (-.36, .28, .84), c='mint', mat='paint', n=14); [p.tube([(-.36, .28, .9), (-.36 + a, .28, 1.05)], .009, c=c, mat='paint', n=5, smooth=0) for a, c in ((-.04, 'coral'), (.04, 'blue'))]

@piece('life-fireplace', (2, 1), 'light', surf=1.32, light=dict(y=.55, c='#ff9a4a', p=1.5, z=.3), switch=1, sound='fire', tall=1)
def fireplace(p):
    rnd = random.Random(8); cols = ['#c98f74', '#b97a60', '#d3a288', '#a86b55']
    for x in (-.72, .72):
        for k in range(6): p.box(.44, .7, .18, (x, .08, .1 + k * .19), c=cols[(k + (x > 0)) % 4], mat='stone', r=.03, jitter=.08)
    for k in range(5): p.box(.36, .66, .24, (-.72 + k * .36, .1, 1.02), c=cols[k % 4], mat='stone', r=.035, jitter=.08)
    p.box(1.1, .1, 1.05, (0, .4, .05), c='#5a4440', mat='stone', r=.01); p.box(1.96, .84, .1, (0, .03, 0), c='stoned', mat='stone', r=.03); p.box(2.0, .84, .11, (0, .04, 1.24), c='oak', r=.035)
    for i, (x, y, z, r) in enumerate(((-.05, .02, .2, 6), (.04, .16, .2, -9), (0, .09, .32, 24))): p.cyl(.075, .66, (x - .33, y, z), rot=(0, 90, r), c=['brown', 'oakd', 'brown'][i], mat='bark', n=10)
    for x, h, r, c in ((0, .5, .17, '#ff9a35'), (-.17, .36, .12, '#ff8a2a'), (.18, .34, .12, '#ff8a2a'), (0, .32, .1, '#ffe07a')): p.lathe([(0, 0), (r, h * .25), (r * .7, h * .6), (0, h)], (x, .06 - (.05 if c == '#ffe07a' else 0), .26), c=c, mat='flame', n=12, smooth=3)
    candle(p, .06, .2, (-.7, .05, 1.35)); candle(p, .05, .13, (-.56, -.02, 1.35), 'coral'); pot(p, .1, .16, (.68, .04, 1.35), c='sage'); leaves(p, (.68, .04, 1.5), 9, .2, .1, seed=5)

@piece('life-fishtank', (2, 1), 'decor', light=dict(y=.9, c='#8fdcff', p=.5), switch=1, tank=1)
def fish_tank(p):
    p.box(1.7, .7, .56, (0, 0, .04), c='oakl', r=.03); [front(p, .78, .42, (x, -.36, .11), c='oak') for x in (-.41, .41)]; p.box(1.76, .76, .06, (0, 0, .58), c='oak', r=.02)
    p.box(1.58, .6, .06, (0, 0, .64), c='greyd', mat='paint', r=.015); p.box(1.5, .52, .1, (0, 0, .68), c='#e8d3a0', mat='stone', r=.03); p.box(1.58, .6, .66, (0, 0, .68), c='white', mat='glass', r=.02); p.box(1.6, .62, .06, (0, 0, 1.33), c='greyd', mat='paint', r=.015); p.box(1.3, .3, .02, (0, 0, 1.31), c='#d9f5ff', mat='glow', r=.0, cuts=False)
    for x, c in ((-.5, 'leafl'), (.55, 'leaf'), (.35, 'leafd')):
        for i in range(5): p.leaf(.42, .06, (x + (i - 2) * .035, .05, .76), c=c, yaw=i * 72, pitch=80, droop=12, n=5, shape='blade', fold=.2)
    p.blob((.15, .11, .1), (.1, .06, .8), c='stone', mat='stone', sub=2, amp=.2, sharp=40); p.lathe([(.09, 0), (.1, .1), (.05, .16), (.06, .2), (.05, .2)], (-.12, .04, .78), rot=(0, 62, 20), c='terra', mat='paint', n=14)
    for i, (x, z, c) in enumerate(((-.3, 1.08, 'orange'), (.2, .98, 'yellow'), (.45, 1.16, 'coral'))):
        with p.part(f'fish{i}', (x, -.08, z)): p.ball((.085, .03, .055), (x, -.08, z), c=c, n=12); p.prism([(0, 0), (.07, .05), (.05, 0), (.07, -.05)], .012, (x + .07, -.074, z), rot=(90, 0, 0), c='white', mat='paint', r=.002, seg=1); [p.ball(.01, (x - .055, -.08 + s * .024, z + .012), c='black', n=6) for s in (-1, 1)]

@piece('life-workbench', (2, 1), 'diy', surf=None, diy=1)
def workbench(p):
    legs(p, 1.7, .78, .78, r=.075, splay=.0, inset=.14); p.box(1.6, .62, .06, (0, 0, .24), c='oakd', r=.02); p.box(1.86, .86, .11, (0, 0, .76), c='oakl', r=.03); p.box(1.8, .05, .62, (0, .4, .84), c='oak', r=.02)
    for x, c in ((-.7, 'red'), (-.5, 'blue')): p.box(.05, .03, .2, (x, .36, 1.12), c=c, mat='paint', r=.015); p.box(.022, .02, .16, (x, .36, .97), c='grey', mat='metal', r=.004)
    p.box(.26, .05, .1, (-.12, .36, 1.27), c='grey', mat='metal', r=.02); p.box(.045, .04, .34, (-.12, .355, .95), c='oakd', r=.015); p.prism([(0, 0), (.44, .02), (.44, .12), (0, .15)], .014, (.2, .362, 1.08), rot=(90, 0, 0), c='grey', mat='metal', r=.002, seg=1); p.box(.13, .04, .2, (.68, .35, 1.06), c='terra', r=.03)
    p.cyl(.07, .5, (.25, -.12, .94), rot=(0, 90, 14), c='brown', mat='bark', n=10); p.box(.16, .22, .13, (.62, .02, .87), c='grey', mat='metal', r=.02); p.box(.4, .26, .012, (-.5, -.14, .872), c='#cfe3f0', mat='paint', r=.002, rot=(0, 0, 8), cuts=False); p.box(.3, .24, .22, (-.4, 0, .3), c='red', mat='paint', r=.03); p.box(.34, .3, .26, (.3, .02, .3), c='oakl', r=.02)

@piece('life-guitar', (1, 1), 'music', music=1)
def guitar(p):
    for s in (-1, 1): p.tube([(s * .24, -.16, 0), (s * .1, .06, .3), (0, .12, .56)], .022, c='oakd', n=8)
    p.tube([(0, .34, 0), (0, .12, .56)], .022, c='oakd', n=8); p.tube([(-.2, -.12, .1), (.2, -.12, .1)], .022, c='oakd', n=8)
    out = [(0, -.36), (.2, -.34), (.31, -.18), (.27, 0), (.18, .1), (.2, .22), (.15, .34), (0, .38)]; pts = spline(out, 3); pts = pts + [(-x, y) for x, y in pts[-2:0:-1]]
    p.prism(pts, .13, (0, .0, .52), rot=(80, 0, 0), c='orange', r=.025, sharp=40); m = Matrix.Rotation(math.radians(-10), 4, 'X')
    p.cyl(.085, .012, (0, -.135, .56), rot=(80, 0, 0), c='walnutd', mat='paint', n=20, b=.002); p.box(.2, .03, .045, (0, -.115, .34), c='walnut', r=.01, rot=(-10, 0, 0)); p.box(.075, .045, .74, (0, -.09, .8), c='walnut', r=.015, rot=(-10, 0, 0)); p.box(.12, .04, .2, (0, .05, 1.5), c='oakd', r=.02, rot=(-10, 0, 0))
    for i in range(4): p.tube([(-.024 + i * .016, -.148, .36), (-.024 + i * .016, .02, 1.5)], .003, c='cream', mat='metal', n=4, smooth=0, caps=False)
    for s in (-1, 1): [p.ball(.02, (s * .085, .06 + k * .012, 1.54 + k * .07), c='brass', mat='metal', n=6) for k in range(2)]

@piece('life-fan', (1, 1), 'decor', small=1, turn='blades', switch=1, breeze=1)
def desk_fan(p):
    p.lathe([(0, 0), (.19, 0), (.2, .03), (.08, .07), (.035, .12), (.035, .36), (0, .36)], c='sky', mat='paint', n=26, smooth=1); p.cyl(.085, .16, (0, .12, .5), rot=(90, 0, 0), c='sky', mat='paint', n=18, b=.03)
    with p.part('blades', (0, -.08, .5)):
        for i in range(4): p.leaf(.24, .2, (0, -.08, .5), c='white', mat='paint', yaw=0, pitch=0, droop=8, n=4, shape='petal', roll=0) if False else p.slab(.12, .2, .012, (math.sin(i * 1.571) * .13, -.08, .5 + math.cos(i * 1.571) * .13), rc=.055, c='white', mat='paint', r=.004, rot=(78, i * 90, 0), cuts=False)
        p.ball((.05, .04, .05), (0, -.1, .5), c='coral', n=12)
    for y, r in ((-.17, .16), (-.12, .29), (0, .31)): p.tube([(math.cos(a) * r, y, .5 + math.sin(a) * r) for a in [i / 24 * 6.2832 for i in range(24)]], .011, c='grey', mat='metal', closed=True, smooth=0, n=5)
    for i in range(12): a = i / 12 * 6.2832; p.tube([(math.cos(a) * .05, -.19, .5 + math.sin(a) * .05), (math.cos(a) * .18, -.17, .5 + math.sin(a) * .18), (math.cos(a) * .3, -.09, .5 + math.sin(a) * .3), (math.cos(a) * .31, 0, .5 + math.sin(a) * .31)], .006, c='grey', mat='metal', n=4, smooth=1, caps=False)

@piece('life-telescope', (1, 1), 'decor', telescope=1)
def telescope(p):
    for i in range(3): a = math.radians(i * 120 - 90); p.tube([(math.cos(a) * .42, math.sin(a) * .42, 0), (math.cos(a) * .05, math.sin(a) * .05, .92)], [.026, .036], c='oak', n=8, smooth=2); p.ball(.036, (math.cos(a) * .42, math.sin(a) * .42, .02), c='brass', mat='metal', n=8)
    p.cyl(.07, .1, (0, 0, .9), c='brass', mat='metal', n=16); R = (-58, 0, 0); d = Vector((0, -math.sin(math.radians(58)) * -1, math.cos(math.radians(58)))); d = Matrix.Rotation(math.radians(-58), 3, 'X') @ Vector((0, 0, 1)); o = Vector((0, 0, 1.08))
    p.cyl(.1, .62, tuple(o - d * .18), rot=R, c='navy', mat='paint', n=22); p.cyl(.125, .12, tuple(o + d * .4), rot=R, c='brass', mat='metal', n=22); p.cyl(.07, .26, tuple(o - d * .4), rot=R, c='navy', mat='paint', n=18); p.cyl(.05, .1, tuple(o - d * .49), rot=R, c='brass', mat='metal', n=14); p.cyl(.112, .05, tuple(o - d * .1), rot=R, c='brass', mat='metal', n=22)

@piece('life-screen', (2, 1), 'decor', tall=1)
def folding_screen(p):
    for i, (x, r) in enumerate(((-.62, 16), (0, -16), (.62, 16))):
        a = math.radians(r); ux, uy = math.cos(a), math.sin(a)
        for s in (-1, 1): p.box(.05, .05, 1.7, (x + ux * s * .31, uy * s * .31, 0), c='oakd', r=.012, rot=(0, 0, r))
        for z in (.12, .62, 1.12, 1.62): p.box(.6, .04, .045, (x, 0, z), c='oakd', r=.01, rot=(0, 0, r))
        p.box(.58, .018, 1.5, (x, 0, .14), c='cream', mat='cloth', r=.003, rot=(0, 0, r))
        for k in range(5): h = .36 + .17 * k; p.tube([(x + ux * (-.2 + k * .1), uy * (-.2 + k * .1) - .018, .16), (x + ux * (-.18 + k * .1), uy * (-.18 + k * .1) - .018, .16 + h)], .011, c='sage', mat='paint', n=5, smooth=0); [p.leaf(.17, .05, (x + ux * (-.18 + k * .1), uy * (-.18 + k * .1) - .022, .1 + h * q), c='saged', yaw=r + (0 if q > .7 else 180), pitch=38, droop=30, n=3, shape='blade') for q in (.62, .84, 1)]

@piece('life-kotatsu', (3, 3), 'table', surf=.6, light=dict(y=.25, c='#ffb46b', p=.4), seat=[[0, .12, 1.2, 180], [0, .12, -1.2, 0], [1.2, .12, 0, 270], [-1.2, .12, 0, 90]])
def kotatsu(p):
    bm = bmesh.new(); uvl = bm.loops.layers.uv.verify(); N = 56; rows = []
    for t, z, k in ((0, .5, .86), (.35, .49, 1.0), (.6, .3, 1.12), (.85, .1, 1.3), (1, .03, 1.46)):
        row = []
        for i in range(N):
            a = i / N * 2 * math.pi; e = .5; x = math.copysign(abs(math.cos(a)) ** e, math.cos(a)); y = math.copysign(abs(math.sin(a)) ** e, math.sin(a)); w = 1 + .05 * t * math.sin(a * 14); row.append(bm.verts.new((x * k * w * .84, y * k * w * .84, z)))
        rows.append(row)
    for i in range(4):
        for j in range(N):
            f = bm.faces.new([rows[i + 1][j], rows[i + 1][(j + 1) % N], rows[i][(j + 1) % N], rows[i][j]])
            for l, q in zip(f.loops, ((j, i + 1), (j + 1, i + 1), (j + 1, i), (j, i))): l[uvl].uv = (q[0] * .12, q[1] * .28)
    b = p.add(bm, 'plush', 'terra', uv='own', sharp=180); p.paint(b, lambda co, n, c: 'cream' if int((math.atan2(co.y, co.x) + math.pi) / (2 * math.pi) * 28) % 4 == 0 else None, hard=True)
    p.slab(1.56, 1.56, .09, (0, 0, .5), rc=.12, c='oakl', r=.03); p.lathe([(0, 0), (.16, .0), (.24, .1), (.22, .1), (.14, .03), (0, .03)], (0, 0, .59), c='sage', mat='paint', n=22); [p.ball((.085, .085, .07), (x, y, z), c='orange', mat='paint', n=12) for x, y, z in ((-.08, 0, .67), (.08, .04, .67), (0, -.08, .67), (0, .02, .77))]
    for x, y in ((0, 1.2), (0, -1.2), (1.2, 0), (-1.2, 0)): p.soft(.62, .62, .12, (x, y, .0), c='sage', r=.055, bulge=.03, n=6)

@piece('life-tree', (2, 2), 'light', light=dict(y=1.3, c='#ffd98a', p=1.0), switch=1, sparkle=1, tall=1, season='winter')
def festive_tree(p):
    p.cyl(.3, .34, c='red', mat='paint', n=24, r2=.34); p.cyl(.35, .07, (0, 0, .29), c='gold', mat='metal', n=24); p.cyl(.09, .5, (0, 0, .2), c='brown', mat='bark', n=12)
    rnd = random.Random(9)
    for k, (z, r, h) in enumerate(((.5, .82, .72), (.92, .66, .66), (1.32, .5, .6), (1.7, .33, .52))):
        b = p.lathe([(0, .06), (r * .7, .02), (r, -.04), (r * .98, .03), (r * .5, h * .5), (.03, h), (0, h)], (0, 0, z), c=['#3f7d4c', '#468855', '#4d9159', '#569b60'][k], mat='leafy', n=26, smooth=2)
        for v in b.verts:
            a = math.atan2(v.co.y, v.co.x); d = math.hypot(v.co.x, v.co.y); v.co.z += math.sin(a * 9 + k) * .045 * (d / r); v.co.x *= 1 + math.sin(a * 9 + k) * .05; v.co.y *= 1 + math.sin(a * 9 + k) * .05
        for i in range(8 - k): a = i / (8 - k) * 6.283 + k * .7; t = rnd.uniform(.55, .9); q = r * t; c = rnd.choice(['red', 'gold', 'sky', 'pink']); p.ball(.055, (math.cos(a) * q * 1.03, math.sin(a) * q * 1.03, z + h * (1 - t) * .95 + .02), c=c, mat='metal' if c == 'gold' else 'paint', n=10)
        for i in range(9 - k): a = i / (9 - k) * 6.283 + k; q = r * .82; p.ball(.026, (math.cos(a) * q * 1.04, math.sin(a) * q * 1.04, z + h * .2 + .03), c='#ffe9a0', mat='glow', n=6)
    st = [(math.cos(math.radians(90 + i * 36)) * (.2 if i % 2 == 0 else .09), math.sin(math.radians(90 + i * 36)) * (.2 if i % 2 == 0 else .09)) for i in range(10)]; p.prism(st, .06, (0, .03, 2.32), rot=(90, 0, 0), c='#ffdf6a', mat='glow', r=.02)
    for x, y, w, c, d in ((.5, -.4, .3, 'sky', 'white'), (-.46, -.45, .26, 'gold', 'red'), (.12, -.62, .22, 'mint', 'coral')): p.box(w, w, w * .8, (x, y, 0), c=c, mat='paint', r=.02); p.box(w * 1.02, .05, w * .82, (x, y, 0), c=d, mat='cloth', r=.006); p.box(.05, w * 1.02, w * .82, (x, y, 0), c=d, mat='cloth', r=.006); [p.ball((.06, .03, .035), (x + s * .05, y, w * .84), c=d, mat='cloth', n=8) for s in (-1, 1)]

@piece('life-chair', (1, 1), 'seat', seat=[[0, .52, .02, 0]])
def dining_chair(p):
    legs(p, .74, .72, .46, r=.05, splay=.03, inset=.1); p.slab(.76, .74, .07, (0, 0, .44), rc=.14, c='oakl', r=.025); p.soft(.64, .6, .1, (0, -.01, .5), c='coral', r=.045, bulge=.02, n=6)
    for x in (-.28, .28): p.tube([(x, .3, .46), (x, .34, .8), (x * .96, .4, 1.14)], .042, c='oak', n=10)
    for z in (.72, .88): p.tube([(-.28, .335 + (z - .72) * .1, z), (0, .37 + (z - .72) * .1, z), (.28, .335 + (z - .72) * .1, z)], .024, c='oak', n=8)
    p.slab(.7, .22, .06, (0, .42, 1.1), rc=.1, c='oakl', r=.025, rot=(78, 0, 0))

@piece('life-table', (2, 2), 'table', surf=.82)
def round_table(p):
    p.cyl(.92, .09, (0, 0, .73), c='oakl', n=44); p.lathe([(.5, 0), (.5, .05), (.16, .12), (.1, .3), (.12, .5), (.26, .73)], c='oak', mat='wood', n=26, smooth=2)

@piece('life-sunflower', (1, 1), 'plant', small=1)
def sunflowers(p):
    p.lathe([(0, 0), (.13, 0), (.19, .14), (.15, .32), (.11, .38), (.14, .42), (.12, .42), (.09, .38), (0, .36)], c='sky', mat='paint', n=24, smooth=2)
    for i, (x, y, h) in enumerate(((0, -.06, .56), (-.15, .04, .46), (.16, .05, .42))):
        q = (x * 1.4, y * 1.4 - .04, .38 + h); p.tube([(x * .2, y * .2, .36), (x, y, .36 + h * .6), q], .016, c='leafd', mat='leaf', n=6, smooth=2)
        for j in range(14): a = j / 14 * 6.283; r = .13 if j % 2 else .15; p.ball((.045, .016, r * .55), (q[0] + math.sin(a) * r, q[1] - .01, q[2] + math.cos(a) * r), c=['yellow', '#ffb936'][j % 2], mat='leaf', n=8, rot=(0, math.degrees(a), 0))
        p.ball((.085, .045, .085), (q[0], q[1] - .015, q[2]), c='brownd', mat='plush', n=14)
    leaves(p, (0, 0, .42), 8, .26, .14, seed=3, pitch=(10, 45))

@piece('life-radio', (1, 1), 'music', small=1, music=1, switch=1)
def radio(p):
    p.slab(.7, .28, .44, (0, 0, .03), rc=.1, c='coral', mat='paint', r=.04); p.slab(.36, .34, .02, (-.13, -.14, .25), rc=.05, c='cream', mat='cloth', rot=(90, 0, 0)); [p.box(.3, .012, .014, (-.13, -.165, .13 + i * .055), c='brown', mat='paint', r=.003, seg=1, cuts=False) for i in range(5)]
    p.slab(.18, .1, .02, (.2, -.145, .35), rc=.02, c='#fff0b8', mat='glow', rot=(90, 0, 0), cuts=False); p.lathe([(0, 0), (.06, 0), (.055, .035), (0, .04)], (.2, -.14, .19), rot=(90, 0, 0), c='brass', mat='metal', n=16)
    p.tube([(-.28, 0, .46), (-.26, 0, .57), (.26, 0, .57), (.28, 0, .46)], .02, c='brown', mat='cloth'); p.tube([(.26, .06, .46), (.46, .06, .82)], .008, c='grey', mat='metal', n=5, smooth=0)

@piece('life-counter', (2, 1), 'kitchen', surf_area=[-.95, -.4, .1, .4], surf=.94, sound='water')
def kitchen_sink(p):
    p.box(1.86, .74, .8, (0, .04, .04), c='cream', mat='paint', r=.025); [front(p, .56, .62, (x, -.33, .14), c='white', mat='paint', kc='brass') for x in (-.61, 0, .61)]; p.box(1.96, .86, .08, (0, .02, .85), c='oakl', r=.025)
    p.slab(.66, .5, .035, (.48, 0, .92), rc=.08, c='grey', mat='metal', r=.012); p.slab(.54, .38, .02, (.48, 0, .945), rc=.07, c='#8ea6ad', mat='water', r=.005, cuts=False); p.tube([(.48, .3, .94), (.48, .3, 1.24), (.48, .18, 1.32), (.48, .06, 1.22)], .026, c='brass', mat='metal'); [p.ball(.032, (.48 + s * .13, .3, .96), c='brass', mat='metal', n=8) for s in (-1, 1)]
    p.cyl(.05, .16, (.86, .26, .93), c='mint', mat='paint', n=14); p.ball((.09, .06, .035), (.12, .2, .96), c='yellow', mat='plush', n=10)

@piece('life-rug-star', (3, 3), 'rug', layer='rug')
def star_rug(p): rug(p, 2.8, 2.8, 'rug-star', edge='cream', disc=True)

@piece('life-rug-paw', (4, 3), 'rug', layer='rug')
def paw_rug(p): rug(p, 3.8, 2.8, 'rug-paw', edge='coral', rc=.3)

@piece('life-gifts', (1, 1), 'decor', small=1)
def gift_pile(p):
    def gift(x, y, z, w, d, h, c, r, yaw=0):
        p.box(w, d, h, (x, y, z), c=c, mat='paint', r=.02, rot=(0, 0, yaw)); p.box(w * 1.02, .06, h * 1.02, (x, y, z), c=r, mat='cloth', r=.006, rot=(0, 0, yaw)); p.box(.06, d * 1.02, h * 1.02, (x, y, z), c=r, mat='cloth', r=.006, rot=(0, 0, yaw))
        for s in (-1, 1): p.tube([(x, y, z + h), (x + s * .1, y, z + h + .1), (x + s * .13, y, z + h + .02), (x, y, z + h)], .018, c=r, mat='cloth', n=6)
    gift(-.12, .08, 0, .5, .46, .4, 'coral', 'cream', 6); gift(.26, -.18, 0, .32, .3, .26, 'mint', 'gold', -14); gift(-.1, .08, .41, .32, .3, .24, 'sky', 'white', 22)

@piece('life-snowglobe', (1, 1), 'toy', small=1, sparkle=1)
def snow_globe(p):
    p.lathe([(0, 0), (.2, 0), (.22, .04), (.18, .1), (.17, .13), (0, .13)], c='walnut', mat='wood', n=26); p.lathe([(.168, .12), (.15, .16), (0, .18)], c='white', mat='plush', n=20)
    p.box(.11, .09, .08, (-.04, 0, .16), c='red', mat='paint', r=.008); p.prism([(-.075, 0), (.075, 0), (0, .07)], .11, (-.04, .055, .24), rot=(90, 0, 0), c='white', mat='plush', r=.008, seg=1)
    for z, r in ((.17, .055), (.22, .042), (.265, .028)): p.lathe([(r, 0), (0, .075)], (.08, .02, z), c='leafd', mat='leafy', n=10)
    p.ball(.195, (0, 0, .3), c='white', mat='glass', n=26)

@piece('life-wreath', (1, 1), 'decor', layer='wall')
def wreath(p):
    rnd = random.Random(4); p.tube([(math.cos(a) * .32, -.05, math.sin(a) * .32) for a in [i / 24 * 6.2832 for i in range(24)]], .055, c='brown', mat='bark', closed=True, n=8, smooth=0)
    for i in range(46): a = i * 2.399; r = .32 + rnd.uniform(-.06, .06); p.leaf(.17, .1, (math.cos(a) * r, -.09, math.sin(a) * r), c=['leafd', 'leaf', 'sage'][i % 3], yaw=rnd.uniform(200, 340), pitch=rnd.uniform(-60, 60), droop=20, n=3)
    for i in range(9): a = i * .7 + .3; p.ball(.036, (math.cos(a) * .33, -.13, math.sin(a) * .33), c='red', n=8)
    for s in (-1, 1): p.tube([(0, -.13, -.3), (s * .13, -.15, -.22), (s * .16, -.15, -.32), (0, -.13, -.32)], .032, c='coral', mat='cloth', n=8); p.tube([(0, -.13, -.32), (s * .1, -.14, -.5)], [.034, .02], c='coral', mat='cloth', n=8, smooth=2)

# ---- made at the workbench ------------------------------------------------------------------
@piece('life-campfire', (1, 1), 'light', light=dict(y=.45, c='#ff9a4a', p=1.3), switch=1, sound='fire')
def campfire(p):
    for i in range(9): a = i / 9 * 6.283; p.blob((.12, .1, .09), (math.cos(a) * .37, math.sin(a) * .37, .05), c=['stone', 'stoned'][i % 2], mat='stone', sub=2, amp=.16, sharp=40)
    for i in range(4): a = i * 45; p.cyl(.055, .56, (-.28 * math.cos(math.radians(a)), -.28 * math.sin(math.radians(a)), .06 + i * .03), rot=(0, 80, a), c=['brown', 'brownd'][i % 2], mat='bark', n=8)
    for x, y, h, r, c in ((0, 0, .62, .17, '#ff9a35'), (-.12, .04, .4, .11, '#ff8a2a'), (.12, -.03, .38, .11, '#ff8a2a'), (0, -.05, .36, .09, '#ffe07a')): p.lathe([(0, 0), (r, h * .25), (r * .7, h * .6), (0, h)], (x, y, .16), c=c, mat='flame', n=12, smooth=3)

@piece('life-logstool', (1, 1), 'seat', seat=[[0, .42, 0, 0]])
def log_stool(p):
    p.lathe([(0, 0), (.36, 0), (.35, .06), (.32, .2), (.32, .38), (.3, .4), (0, .4)], c='brown', mat='bark', n=20); p.cyl(.29, .02, (0, 0, .395), c='birch', mat='paint', n=24, b=.004); p.decal(.56, .56, 'rings', (0, 0, .418), rot=(-90, 0, 0), round_=1)

@piece('life-logbench', (2, 1), 'seat', seat=[[-.42, .46, 0, 0], [.42, .46, 0, 0]])
def log_bench(p):
    for x in (-.6, .6): p.cyl(.16, .62, (x, .31, .16), rot=(90, 0, 0), c='brown', mat='bark', n=12); p.cyl(.13, .01, (x, -.315, .16), rot=(90, 0, 0), c='birch', mat='paint', n=12, b=.002)
    p.cyl(.27, 1.76, (-.88, 0, .3), rot=(0, 90, 0), c='brown', mat='bark', n=16); p.box(1.74, .46, .05, (0, 0, .42), c='birch', r=.02)
    for s in (-1, 1): p.cyl(.23, .015, (s * .885 - (.0 if s > 0 else .012), 0, .3), rot=(0, 90, 0), c='birch', mat='paint', n=16, b=.003)

@piece('life-logtable', (2, 2), 'table', surf=.6)
def log_table(p):
    p.lathe([(0, 0), (.42, 0), (.36, .1), (.33, .4), (.38, .5)], c='brown', mat='bark', n=18); p.lathe([(0, .46), (.86, .46), (.9, .5), (.9, .57), (.87, .59), (0, .59)], c='brown', mat='bark', n=34); p.decal(1.72, 1.72, 'rings', (0, 0, .596), rot=(-90, 0, 0), round_=1, n=36)

@piece('life-shelllamp', (1, 1), 'light', small=1, light=dict(y=.3, c='#ffc9a8', p=.8), switch=1)
def shell_lamp(p):
    p.lathe([(0, 0), (.2, 0), (.21, .03), (.12, .07), (0, .08)], c='oakl', mat='wood', n=22)
    for i in range(9):
        a = math.radians(-64 + i * 16); L = .42 - abs(i - 4) * .014; p.ball((.045, .05, L / 2), (math.sin(a) * L * .5, 0, .08 + math.cos(a) * L * .5), c=['#ffd9c4', '#ffc2ad'][i % 2], mat='glow', n=10, rot=(0, math.degrees(a), 0))
    p.ball(.05, (0, -.08, .12), c='white', mat='paint', n=12); p.blob((.06, .05, .04), (-.13, -.07, .08), c='coral', mat='stone', sub=2)

@piece('life-shellrug', (2, 2), 'rug', layer='rug')
def shell_rug(p): rug(p, 1.9, 1.9, 'rug-shell', edge='#f7d9c8', disc=True)

@piece('life-planter', (2, 1), 'plant')
def flower_box(p):
    planter(p, 0, 1.7, .66, .42); rnd = random.Random(7)
    for i in range(13): x = -.72 + i * .12; flower(p, (x, rnd.uniform(-.18, .18), .41), ['pink', 'white', 'yellow', 'coral'][i % 4], h=rnd.uniform(.18, .32), r=.095, yaw=i * 2.1, tilt=.04)
    [leaves(p, (x, 0, .4), 9, .26, .1, seed=int(x * 20) + 30, pitch=(20, 65), droop=(50, 90)) for x in (-.55, 0, .55)]

@piece('life-birdhouse', (1, 1), 'decor')
def bird_house(p):
    p.cyl(.05, 1.1, c='oakd', n=10); p.cyl(.24, .05, c='oakd', n=18); p.box(.42, .4, .4, (0, 0, 1.08), c='sky', r=.02); p.cyl(.08, .012, (0, -.2, 1.3), rot=(90, 0, 0), c='brownd', mat='paint', n=16, b=.002); p.cyl(.02, .12, (0, -.19, 1.17), rot=(90, 0, 0), c='oakl', n=8)
    for s in (-1, 1): p.box(.06, .56, .4, (s * .155, 0, 1.41), c='red', r=.02, rot=(0, s * -46, 0)) if False else p.box(.4, .56, .05, (s * .15, 0, 1.52), c='coral', r=.02, rot=(0, s * 42, 0))

@piece('life-iceseat', (1, 1), 'seat', seat=[[0, .46, .02, 0]], season='winter')
def ice_stool(p):
    p.lathe([(0, 0), (.36, 0), (.38, .05), (.24, .16), (.24, .3), (.37, .4), (.37, .45), (0, .46)], c='#a9ddf5', mat='crystal', n=8, sharp=20); p.soft(.6, .6, .12, (0, 0, .43), c='white', mat='plush', r=.055, bulge=.04, n=7)

@piece('life-snowman', (1, 1), 'decor', season='winter')
def snowman(p):
    p.ball(.36, (0, 0, .32), c='white', mat='snow', n=22); p.ball(.27, (0, 0, .82), c='white', mat='snow', n=20); [p.ball(.03, (x, -.245, .88), c='black', n=8) for x in (-.09, .09)]; p.lathe([(.035, 0), (0, .2)], (0, -.25, .82), rot=(92, 0, 0), c='orange', mat='paint', n=10)
    p.tube([(math.cos(a) * .25, math.sin(a) * .25, .62) for a in [i / 18 * 6.283 for i in range(18)]], .06, c='red', mat='plush', closed=True, n=8, smooth=0); p.box(.12, .05, .3, (.12, -.28, .34), c='red', mat='plush', r=.025, rot=(8, 6, 0)); [p.ball(.03, (0, -.355, z), c='brownd', n=8) for z in (.3, .44)]
    p.lathe([(0, 0), (.27, 0), (.27, .03), (.18, .035), (.17, .22), (0, .23)], (0, 0, 1.03), rot=(4, 6, 0), c='navy', mat='cloth', n=22); [p.tube([(s * .3, 0, .52), (s * .52, -.02, .7), (s * .6, -.02, .84)], [.024, .02, .01], c='brown', mat='bark', n=6) for s in (-1, 1)]
