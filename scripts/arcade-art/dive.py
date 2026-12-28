"""深海尋寶隊: submarine, sea creatures, treasure and the five kinds of sea bed."""
from sprite import *
TAU = math.tau
def rot(axis, deg): return Matrix.Rotation(math.radians(deg), 4, axis)

# ------------------------------------------------------------------ helpers: clean edges between colours, turning a finished model
def cut(bm, *planes):
    """Slices a piece along planes ((point), (normal)), so that a colour can end exactly there."""
    for co, no in planes: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=1e-5)
def bands(p, bm, axis, edges, colours):
    """Colours a piece in bands along an axis with clean edges: colours has one more entry than edges."""
    n = tuple(1 if k == axis else 0 for k in range(3)); cut(bm, *[(tuple(e if k == axis else 0 for k in range(3)), n) for e in edges]); cs = [lib.col(c) for c in colours]
    p.paint(bm, lambda q, nn, c: cs[sum(q[axis] > e for e in edges)], hard=True)
def soft(a, b, t): t = max(0, min(1, t)); t = t * t * (3 - 2 * t); return tuple(x * (1 - t) + y * t for x, y in zip(a, b))
def turned(deg, axis='Z', about=(0, 0, 0)):
    m = Matrix.Translation(Vector(about)) @ rot(axis, deg) @ Matrix.Translation(-Vector(about))
    for o in bpy.data.objects:
        if o.type == 'MESH': o.matrix_world = m @ o.matrix_world
def captain(name, at, yaw, height, nod=0, look=0, tilt=0, frame=.25, action='Idle'):
    """A pet with its head turned: the bones are posed before the kit freezes it."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(stage.PETS, name + '.glb')); new = [o for o in bpy.data.objects if o not in before]; arm = next(o for o in new if o.type == 'ARMATURE')
    arm.animation_data_clear()
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)
    for b in arm.pose.bones: b.rotation_mode = 'XYZ'
    head = arm.pose.bones['Head']; m = head.bone.matrix_local.to_3x3().inverted(); turn = Matrix.Rotation(math.radians(look), 3, 'Z') @ Matrix.Rotation(math.radians(nod), 3, 'X') @ Matrix.Rotation(math.radians(tilt), 3, 'Y'); head.rotation_euler = (m @ turn @ m.inverted()).to_euler('XYZ')
    for e, s in (('Ear.L', 1), ('Ear.R', -1)):
        if e in arm.pose.bones: arm.pose.bones[e].rotation_euler = (math.radians(-nod * .8), 0, 0)
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); parts = []
    for o in [o for o in new if o.type == 'MESH' and not o.name.startswith('Icosphere')]:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); q = bpy.data.objects.new('pet', me); q.matrix_world = o.matrix_world.copy(); parts.append(q)
    rest = [o.matrix_world @ v.co for o in new if o.type == 'MESH' and not o.name.startswith('Icosphere') for v in o.data.vertices]
    for o in new: bpy.data.objects.remove(o)
    lo = Vector([min(q[k] for q in rest) for k in range(3)]); hi = Vector([max(q[k] for q in rest) for k in range(3)]); s = height / (hi.z - lo.z)      # measured at rest, so that it never changes size
    m = Matrix.Translation(Vector(at)) @ rot('Z', yaw) @ Matrix.Scale(s, 4) @ Matrix.Translation(Vector((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
    for q in parts:
        q.matrix_world = m @ q.matrix_world; bpy.context.collection.objects.link(q)
        for mt in q.data.materials:
            b = mt and mt.use_nodes and next((n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if b: b.inputs['Roughness'].default_value = .72; b.inputs['Sheen Weight'].default_value = .25; b.inputs['Metallic'].default_value = 0

# ------------------------------------------------------------------ submarine: pet captain under a glass dome
CREW = [('golden-pup', '#f6b62f', '#e8543f', 1.12), ('star-cat', '#ff7f6b', '#fff1d8', 1.1), ('panda', '#28b3a4', '#ffd85c', 1.12), ('penguin', '#4a8fe8', '#ffb43e', 1.12), ('rabbit', '#f58fb8', '#7a5cc9', 1.16), ('hamster', '#8cc152', '#f27f3d', 1.06)]
SUBLOOK = dict(look=(-.06, 0, .34), tilt=7)
def screw(p, spin):
    """The propeller: three broad blades in plain sight behind the fins."""
    p.lathe([(0, -.2), (.1, -.17), (.15, -.06), (.15, .08), (.11, .16), (0, .2)], (-1.7, 0, 0), c='brass', mat='metal', n=22, rot=(0, -90, 0), smooth=3, sharp=180)
    for k in range(3):
        blade = p.prism([(-.09, .08), (-.2, .3), (-.19, .55), (-.05, .69), (.12, .62), (.2, .36), (.1, .08)], .05, c='#ffd98a', mat='metal', r=.02); blade.transform(Matrix.Translation((-1.72, 0, 0)) @ rot('X', k * 120 + spin) @ rot('Z', 34) @ rot('X', 90) @ Matrix.Translation((0, 0, -.025)))
def submarine(who, spin=0, tier=0, yaw=0, propeller=True, **pose):
    pup, hull, trim, tall = who; seat = Vector((.44, 0, .36)); seat.z += pose.pop('up', 0); captain(pup, seat, 58, tall, **pose)
    def body(p):
        prof = [(0, -1.5), (.2, -1.46), (.42, -1.2), (.66, -.7), (.76, -.1), (.76, .5), (.66, .98), (.42, 1.28), (.2, 1.38), (0, 1.41)]
        bm = p.lathe(prof, c=hull, mat='paint', n=128, smooth=9, sharp=180, rot=(0, 90, 0)); bands(p, bm, 2, (-.31, -.2), ('#fff3dc', trim, hull))
        p.lathe([(.60, -.12), (.70, -.12), (.72, .06), (.69, .13), (.60, .13)], (.46, 0, .56), c='brass', mat='metal', n=56, sharp=60)
        for x in (-.18, -.72):
            for s in (-1, 1): p.lathe([(.13, 0), (.2, 0), (.215, .035), (.2, .07), (.13, .07)], (x, s * (.7 if x > -.5 else .58), .02), c='brass', mat='metal', n=32, rot=(90 * s, 0, 0)); p.ball((.135, .04, .135), (x, s * (.72 if x > -.5 else .6), .02), c='#bff2ff', mat='glow', n=24)
        p.lathe([(0, 0), (.24, 0), (.25, .03), (.23, .3), (.26, .33), (.26, .39), (0, .42)], (-.5, 0, .64), c=trim, n=36); p.tube([(-.5, 0, 1.0), (-.5, 0, 1.34), (-.36, 0, 1.4)], .055, c='brass', mat='metal', n=14); p.ball(.075, (-.33, 0, 1.4), c='#bff2ff', mat='glow', n=16)
        for a in (90, -90, 0, 180): fin = p.prism([(-1.52, .16), (-1.5, .74), (-1.36, .86), (-1.14, .8), (-.9, .36), (-.86, .2)], .07, (0, 0, 0), c=trim, mat='paint', r=.03); fin.transform(rot('X', a) @ Matrix.Translation((0, 0, -.035)))
        p.lathe([(.2, 0), (.24, .02), (.24, .1), (.2, .12)], (-1.54, 0, 0), c='brass', mat='metal', n=30, rot=(0, 90, 0))
        big = 1 + tier * .22; p.cyl(.15 * big, .2, (1.12, -.2, -.42), c='brass', mat='metal', n=28, rot=(0, 98, 0), b=.03); p.ball((.05, .125 * big, .125 * big), (1.32, -.2, -.445), c='#fff6cf', mat='flame', n=24)
        p.tube([(.75, -.5, -.5), (1.0, -.62, -.78), (1.32, -.6, -.72)], .055 + tier * .014, c='brass', mat='metal', n=12); p.ball(.085 + tier * .02, (1.0, -.62, -.78), c=trim, n=16)
        for s in (-1, 1): p.tube([(1.32, -.6, -.72), (1.44, -.6, -.72 + s * .13), (1.6, -.6, -.72 + s * .05)], [.045, .045, .018], c='brass', mat='metal', n=10)
        for x in range(9): p.ball(.022, (-.95 + x * .235, -.02 - .74 * math.cos(math.radians(24)), -.255), c='brass', mat='metal', n=8)
        if tier:                                                   # the shipyard's work shows: air bottles, a ram and a bigger lamp; then armour, jets and a flag
            for s in (-1, 1): p.lathe([(0, -.5), (.1, -.47), (.15, -.36), (.15, .3), (.08, .42), (.05, .5), (0, .52)], (-.42, s * .7, .36), c='#ffb52e' if trim != '#ffb43e' else '#ff7058', n=26, rot=(0, 90, 0), smooth=3, sharp=180); [p.lathe([(.152, 0), (.17, 0), (.17, .07), (.152, .07)], (x, s * .7, .36), c='brass', mat='metal', n=26, rot=(0, 90, 0)) for x in (-.72, -.3)]
            p.lathe([(.46, 1.1), (.585, 1.11), (.6, 1.16), (.565, 1.23), (.44, 1.24)], c='brass', mat='metal', n=64, rot=(0, 90, 0), sharp=50)      # the ram sits in a collar
            p.lathe([(.36, 1.24), (.44, 1.2), (.3, 1.42), (.12, 1.56), (0, 1.6)], c='brass', mat='metal', n=36, rot=(0, 90, 0), sharp=50)
        if tier > 1:
            for x in (-.98, -.02): bm = p.lathe([(.5 if x < -.5 else .775, -.07), (.56 if x < -.5 else .81, -.05), (.6 if x < -.5 else .81, .05), (.6 if x < -.5 else .775, .07)], (x, 0, 0), c='gold', mat='metal', n=64, rot=(0, 90, 0), sharp=50)
            for s in (-1, 1): p.lathe([(0, .4), (.16, .36), (.22, .1), (.22, -.3), (.16, -.46), (.12, -.46), (.12, -.3), (0, -.3)], (-.62, s * .72, -.5), c=trim, n=30, rot=(0, 90, 0), sharp=50); p.ball((.04, .11, .11), (-1.06, s * .72, -.5), c='#7ef0ff', mat='flame', n=18)
            p.tube([(-.66, 0, 1.02), (-.72, 0, 1.68)], .025, c='brass', mat='metal', n=8, smooth=0); p.prism([(-.73, 1.66), (-1.24, 1.56), (-1.08, 1.46), (-1.22, 1.34), (-.7, 1.36)], .03, c='gold', mat='cloth', r=.01, rot=(90, 0, 0), at=(0, .015, 0))
        if propeller: screw(p, spin)
    make(body)
    make(lambda p: p.lathe([(.62, 0), (.67, .16), (.66, .44), (.55, .72), (.33, .9), (.12, .97), (0, .98)], (.46, 0, .66), c='#eefcff', mat='glass', n=48, smooth=3, sharp=180))
    if yaw: turned(-yaw)
# classmates and small pictures: four frames with the propeller in them
for i, who in enumerate(CREW):
    for k in range(4): sprite(f'sub-{i}-{k}', 300, 236, 4.1, **SUBLOOK)(lambda w=who, s=k * 30: submarine(w, s, look=-8, nod=0))
    for k, yaw in enumerate((24, 48, 72, 90)): sprite(f'sub-{i}-t{k}', 300, 236, 4.1, **SUBLOOK)(lambda w=who, y=yaw: submarine(w, 30, 0, y, look=-8))
# one's own: a captain who looks about, cheers and ducks, a real turn, and three stages of shipyard work; the propeller is drawn over it
POSES = {**{f'i{k}': dict(look=-10 + 16 * math.sin(k / 8 * TAU), nod=5 * math.cos(k / 8 * TAU), tilt=4 * math.sin(k / 8 * TAU + 1), up=.012 * math.sin(k / 8 * TAU)) for k in range(8)}, 'h0': dict(look=-22, nod=-14, up=.05), 'h1': dict(look=-26, nod=-20, tilt=10, up=.1), 'h2': dict(look=-22, nod=-12, tilt=-10, up=.05), 'o0': dict(look=6, nod=22, tilt=-12, up=-.05), 'o1': dict(look=-4, nod=16, tilt=12, up=-.03)}
for i, who in enumerate(CREW):
    for tier in range(3):
        for name, pose in POSES.items(): sprite(f'hero-{i}-{tier}-{name}', 300, 236, 4.1, **SUBLOOK)(lambda w=who, t=tier, q=pose: submarine(w, 0, t, propeller=False, **dict(q)))
        for k, yaw in enumerate((24, 48, 72, 90)): sprite(f'hero-{i}-{tier}-t{k}', 300, 236, 4.1, **SUBLOOK)(lambda w=who, t=tier, y=yaw: submarine(w, 0, t, y, look=-10))
for k in range(8): sprite(f'fx-screw-{k}', 300, 236, 4.1, **SUBLOOK)(lambda s=k * 15: make(lambda p: screw(p, s)))

# ------------------------------------------------------------------ creatures, facing right, six frames of swimming
def eye(p, at, r=.09, look=(.4, 0, 0), white=True):
    for s in (-1, 1):
        x, y, z = at
        if white: p.ball((r, r * .6, r), (x, s * y, z), c='white', n=16)
        p.ball((r * .62, r * .4, r * .62), (x + look[0] * r * .6, s * (y + r * .34), z + look[2] * r), c='black', n=14); p.ball(r * .2, (x + look[0] * r * .6 + r * .2, s * (y + r * .68), z + r * .28), c='white', n=8)
def swim(phase, amount=.16, start=.2, speed=1.6):
    def f(q):
        t = max(0, start - q.x); return (q.x, q.y + math.sin(phase * TAU - q.x * speed * 1.6) * amount * t, q.z + math.cos(phase * TAU - q.x * speed) * amount * .25 * t)
    return f
def fin(p, pts, c, y=0, t=.05, r=.02): 
    bm = p.prism(pts, t, c=c, mat='paint', r=r); bm.transform(Matrix.Translation((0, y + t / 2, 0)) @ rot('X', 90)); return bm

def jelly(k):
    def f(p):
        s = 1 + .13 * math.sin(k * TAU); h = 1 - .12 * math.sin(k * TAU)
        p.lathe([(0, 1.0 * h), (.3 * s, .95 * h), (.62 * s, .66 * h), (.78 * s, .28), (.74 * s, .05), (.62 * s, .0), (.5 * s, .1), (0, .3)], c='#ff8fd0', mat='glow', n=40, smooth=4, sharp=180)
        for i in range(10): a = i / 10 * TAU; p.ball((.15, .15, .12), (math.cos(a) * .7 * s, math.sin(a) * .7 * s, .06), c='#ffc4e8', mat='glow', n=12)
        for i in range(9):
            a = i / 9 * TAU + .2; r = .46; x, y = math.cos(a) * r, math.sin(a) * r; w = lambda j: math.sin(k * TAU + j * 1.2 + i) * .1
            p.tube([(x + w(j) * j * .4, y, .1 - j * .3) for j in range(6)], [.05, .05, .045, .04, .03, .012], c='#ffb3e0' if i % 2 else '#c89bff', mat='glow', n=8)
        eye(p, (.42, .62, .36), .13); p.tube([(.5, -.72, .2), (.42, -.76, .15), (.33, -.77, .2)], .022, c='#a83a7c', n=6, mat='paint')
    make(f)
def puffer(k, big, r=None):
    r = r or (1.0 if big else .62); grown = (r - .62) / .38; big = grown > .3
    def f(p):
        bm = p.ball((r * 1.05, r * .92, r), c='#ffc24b', n=130); belly = lib.col('#fff6e2'); spot = lib.col('#e88a2e')
        base = lib.col('#ffc24b'); p.paint(bm, lambda q, n, c: soft(belly, soft(base, spot, (noise.noise(q * 3.4 / r) - .16) * 7), (q.z / r + .26) * 6))
        for i in range(90 if big else 34):
            z = 1 - 2 * (i + .5) / (90 if big else 34); a = i * 2.39996; s = math.sqrt(1 - z * z); d = Vector((math.cos(a) * s, math.sin(a) * s * .9, z))
            if d.x > .72: continue
            q = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4(); L = .1 + .2 * grown; cone = p.cyl(.05 if big else .035, L, r2=.004, c='#fff0c8', n=8, b=.001, mat='paint'); cone.transform(Matrix.Translation(d * r * .97) @ q)
        eye(p, (.62 * r, .56 * r, .28 * r), .2 * (1 if big else .8)); p.lathe([(.05, 0), (.13, .01), (.13, .07), (.05, .09)], (r * .98, 0, -.05), c='#ff8a70', n=18, rot=(0, 90, 0))
        w = math.sin(k * TAU) * .22
        for s in (-1, 1): bm = fin(p, [(0, 0), (-.3, .2), (-.42, 0), (-.3, -.2)], '#ff9c3a', 0); bm.transform(Matrix.Translation((.05, s * r * .9, 0)) @ rot('Z', s * (30 + w * 90)))
        fin(p, [(-r * .92, 0), (-r * .95 - .36, .28 + w * .3), (-r * .95 - .28, 0), (-r * .95 - .36, -.28 + w * .3)], '#ff9c3a', w * .3); fin(p, [(-.25 * r, r * .9), (-.5 * r, r * 1.3), (-.65 * r, r * .7)], '#ff9c3a')
    make(f)
def barracuda(k):
    def f(p):
        bm = p.lathe([(0, -1.5), (.1, -1.45), (.2, -.9), (.29, -.1), (.28, .55), (.2, 1.0), (.1, 1.38), (.03, 1.5), (0, 1.5)], c='#8fb7c9', n=96, smooth=18, sharp=180, rot=(0, 90, 0), squash=.8, mat='paint'); belly, back, stripe = lib.col('#eef7f5'), lib.col('#3f6f8c'), lib.col('#2d5470')
        side = lib.col('#8fb7c9'); p.paint(bm, lambda q, n, c: soft(belly, soft(soft(side, back, (q.z - .06) * 9), stripe, (math.sin(q.x * 13) - .3) * 4 * min(1, max(0, (q.z - .0) * 14))), (q.z + .09) * 16))
        fin(p, [(-1.42, 0), (-1.95, .48), (-1.72, 0), (-1.95, -.48)], '#3f6f8c'); fin(p, [(-.2, .24), (-.65, .58), (-.75, .2)], '#3f6f8c'); fin(p, [(-.35, -.22), (-.75, -.52), (-.8, -.18)], '#3f6f8c')
        eye(p, (.95, .165, .08), .085, (.6, 0, 0)); p.tube([(1.45, -.1, -.02), (1.15, -.17, -.05), (.92, -.2, -.02)], .012, c='#24414f', n=6, mat='paint')
        for i in range(6): p.cyl(.02, .075, (1.42 - i * .08, -.09 - i * .014, -.03), r2=.002, c='white', n=6, b=.001, rot=(180, 0, 0))
        bend(p, swim(k, .13, .5, 2))
    make(f)
def moray(k):
    out = (0, .25, .6, 1, 1, .55)[k]
    def f(p):
        n = 14; L = 1.1 + out * 1.25; pts = [(-1.6 + i / n * L, 0, math.sin(i * .6 + k * .5) * .13 * (1 - out * .7)) for i in range(n + 1)]; r = [.2 + .06 * math.sin(i / n * math.pi) for i in range(n)] + [.25]
        bm = p.tube(pts, r, c='#8ac24a', mat='paint', n=44, smooth=9); yellow = lib.col('#f5e04e'); dark = lib.col('#4f8a35'); p.paint(bm, lambda q, nn, c: yellow if q.z < -.06 else dark if noise.noise(q * 5) > .18 else None)
        x, _, z = pts[-1]; gape = 14 + out * 26
        for s in (1, -1):
            jaw = p.ball((.42, .24, .15), (.24, 0, s * .06), c='#8ac24a' if s > 0 else '#f5e04e', n=24); jaw.transform(Matrix.Translation((x, 0, z)) @ rot('Y', -s * gape))
            for i in range(5): t = p.cyl(.028, .13, (.3 + i * .07, -.13 + i * .015, s * .0), r2=.002, c='white', n=7, b=.001, rot=(180 if s > 0 else 0, 0, 0)); t.transform(Matrix.Translation((x, 0, z)) @ rot('Y', -s * gape))
        p.ball((.3, .17, .15), (x + .2, 0, z), c='#b8323f', n=18); q = lib.Piece('e'); eye(q, (.18, .19, .19), .085); [b[0].transform(Matrix.Translation((x, 0, z)) @ rot('Y', -gape)) for b in q.bms]; p.bms += q.bms
        fin(p, [(a, b + .2) for a, _, b in pts[1:-1]] + [(a, b + .42) for a, _, b in reversed(pts[2:-2])], '#4f8a35', 0, .04)
    make(f)
def squid(k):
    def f(p):
        bm = p.lathe([(0, -1.35), (.12, -1.2), (.34, -.7), (.46, -.1), (.44, .35), (.36, .55), (0, .62)], c='#a86be0', n=72, smooth=10, sharp=180, rot=(0, 90, 0)); spot = lib.col('#7d3fc0'); p.paint(bm, lambda q, n, c: spot if noise.noise(q * 4.5) > .22 else None)
        w = math.sin(k * TAU) * .14
        for s in (1, -1): fin(p, [(-1.3, 0), (-1.25, s * (.5 + w)), (-.85, s * (.62 + w)), (-.5, s * .3)], '#c99bf2', 0, .06)
        p.ball((.36, .38, .36), (.62, 0, 0), c='#b87cec', n=26); eye(p, (.68, .33, .1), .15)
        fin(p, [(.45, .3), (.95, .42), (.92, .34), (.5, .22)], '#5a2b8a', -.36, .04)         # a cross brow: this one is a thief
        for i in range(8):
            a = i / 8 * TAU; y, z = math.cos(a) * .2, math.sin(a) * .2; spread = .3 + .22 * math.sin(k * TAU)
            p.tube([(.8 + j * .22, y * (1 + j * spread * .5), z * (1 + j * spread * .5) + math.sin(k * TAU + j) * .05 * j) for j in range(6)], [.085, .08, .07, .055, .04, .02], c='#c48bf4' if i % 2 else '#a86be0', mat='paint', n=9)
    make(f)
def angler(k):
    def f(p):
        bm = p.blob((.95, .62, .78), c='#8468b8', mat='paint', sub=6, amp=.05, freq=2.5); belly, skin, dark = lib.col('#c9a6d8'), lib.col('#8468b8'), lib.col('#5d4694'); p.paint(bm, lambda q, n, c: soft(belly, soft(skin, dark, (noise.noise(q * 3.2) - .1) * 5), (q.z + .42) * 5)); [p.ball(.05, (-.62 + i * .24, -.5 + .02 * i * i * .4, -.02 - .05 * math.sin(i)), c='#aefcff', mat='glow', n=12) for i in range(4)]
        gape = .06 * math.sin(k * TAU); p.ball((.5, .5, .34), (.52, 0, -.2), c='#2a1838', n=26)
        for s, z in ((1, .05 + gape), (-1, -.48 - gape)):
            p.tube([(.36, -.5, z), (.86, -.36, z), (1.04, 0, z), (.86, .36, z), (.36, .5, z)], .085, c='#9a7cd0', mat='paint', n=10)
            for i in range(9): a = -1.25 + i * .31; p.cyl(.036, .2 + (i % 2) * .09, (.42 + math.cos(a) * .6, math.sin(a) * .42, z), r2=.003, c='#f8f3df', n=7, b=.001, rot=(180 if s > 0 else 0, 0, 0))
        eye(p, (.42, .5, .36), .15); b = math.sin(k * TAU) * .06
        p.tube([(.1, 0, .72), (.35, 0, 1.18), (.85, 0, 1.3 + b), (1.2, 0, 1.08 + b)], [.05, .035, .028, .022], c='#9a7cd0', mat='paint', n=9); p.ball(.13, (1.23, 0, 1.0 + b), c='#aefcff', mat='flame', n=20)
        w = math.sin(k * TAU) * .2; fin(p, [(-.85, 0), (-1.4, .42 + w * .4), (-1.28, 0), (-1.4, -.42 + w * .4)], '#b094e4', w * .3); fin(p, [(-.1, .68), (-.45, 1.02), (-.7, .5)], '#b094e4'); bm = fin(p, [(0, 0), (-.4, .2), (-.46, -.12)], '#b094e4'); bm.transform(Matrix.Translation((-.1, -.66, -.12)) @ rot('Z', 24 + w * 60) @ rot('X', -12))
    make(f)
def eel(k):
    def f(p):
        n = 18; pts = [(-1.75 + i * 3.1 / n, 0, math.sin(i * .62 - k * TAU) * .24 * (1 - i / n * .6)) for i in range(n + 1)]; r = [.04 + .17 * min(1, i / 7) for i in range(n + 1)]; bm = p.tube(pts, r, c='#2c5fa8', mat='paint', n=36, smooth=14); y, blue = lib.col('#ffe95e'), lib.col('#2c5fa8'); p.paint(bm, lambda q, nn, c: soft(blue, y, (math.sin(q.x * 9) - .55) * 4))
        x, _, z = pts[-1]; p.ball((.33, .24, .25), (x + .08, 0, z), c='#3a75c9', n=24); eye(p, (x + .2, .2, z + .08), .085); fine = lib.spline(pts, 5); m = len(fine); veil = lambda i: math.sin(max(0, min(1, (i - 8) / (m - 20))) * math.pi) ** .5; fin(p, [(a, b + .08) for a, _, b in fine[8:-12]] + [(fine[i][0], fine[i][2] + .1 + .28 * veil(i)) for i in range(m - 13, 7, -1)], '#ffd84a', 0, .035); fin(p, [(a, b - .08) for a, _, b in fine[8:-20]] + [(fine[i][0], fine[i][2] - .1 - .2 * veil(i)) for i in range(m - 21, 7, -1)], '#ffd84a', 0, .035)
        for i in (4, 8, 12, 16): p.ball(.05, (pts[i][0], -.2, pts[i][2]), c='#fff7b0', mat='flame', n=10)
    make(f)
def shark(k):
    def f(p):
        bm = p.lathe([(0, -1.7), (.09, -1.62), (.2, -1.15), (.44, -.4), (.56, .3), (.5, .85), (.3, 1.32), (.1, 1.6), (0, 1.64)], c='#6f8ea8', n=110, smooth=18, sharp=180, rot=(0, 90, 0), squash=.8, mat='paint'); belly = lib.col('#f2f5f4'); grey = lib.col('#6f8ea8'); p.paint(bm, lambda q, n, c: soft(belly, grey, (q.z + .15 - .06 * math.sin(q.x * 2)) * 14))
        fin(p, [(.25, .45), (-.25, 1.12), (-.42, .4)], '#587690', 0, .07); fin(p, [(-1.55, 0), (-2.15, .75), (-1.85, .05), (-2.05, -.5)], '#587690', 0, .07); fin(p, [(-1.0, .2), (-1.25, .44), (-1.3, .16)], '#587690')
        for s in (-1, 1): bm = fin(p, [(.45, 0), (-.25, -.8), (-.1, -.02)], '#587690', 0, .06); bm.transform(Matrix.Translation((.1, s * .38, -.18)) @ rot('X', s * -38))
        eye(p, (1.02, .33, .12), .1, (.5, 0, 0)); fin(p, [(.86, .3), (1.22, .2), (1.2, .27), (.9, .38)], '#3e566b', -.37, .04)
        p.tube([(1.45, -.12, -.16), (1.2, -.33, -.24), (.85, -.4, -.12)], .03, c='#5a2530', n=8, mat='paint')
        for i in range(7): t = i / 6; p.cyl(.036, .11, (1.42 - t * .5, -.16 - .24 * min(1, t * 1.6), -.17 - .06 * math.sin(t * 3)), r2=.003, c='white', n=6, b=.001, rot=(180, 0, 0))
        for i in range(3): p.tube([(.42 - i * .12, -.44, .12), (.38 - i * .12, -.455, -.08)], .014, c='#48627a', n=6, mat='paint')
        bend(p, swim(k, .15, .4, 1.3))
    make(f)
def turtle(k):
    def f(p):
        bm = p.ball((.95, .8, .5), (0, 0, .05), c='#4f9e5b', n=200); y, g, under = lib.col('#b9e27c'), lib.col('#4f9e5b'), lib.col('#f2e3b0'); p.paint(bm, lambda q, n, c: soft(under, soft(y, g, (min(abs(math.sin(q.x * 4.2)), abs(math.sin(q.y * 4.2 + q.x))) - .1) * 6), (q.z + .1) * 18)); p.lathe([(.96, -.03), (1.0, 0), (.96, .05), (.9, .05)], (0, 0, 0), c='#d9e59a', n=64, scale=(1, .84, 1), sharp=180)
        p.ball((.34, .27, .28), (1.18, 0, .12), c='#b9de7a', n=24); p.tube([(.7, 0, .05), (1.1, 0, .1)], .19, c='#a8d06c', mat='paint', n=14); eye(p, (1.3, .22, .2), .09); p.tube([(1.42, -.14, .03), (1.32, -.23, 0), (1.22, -.25, .03)], .014, c='#4e6a2c', n=6, mat='paint')
        w = math.sin(k * TAU)
        for x, s, L in ((.55, -1, 1), (.55, 1, 1), (-.7, -1, .6), (-.7, 1, .6)): bm = fin(p, [(0, .08), (-.35 * L, .7 * L), (-.62 * L, .82 * L), (-.4 * L, .2 * L), (-.2 * L, -.1)], '#b9de7a', 0, .09); bm.transform(Matrix.Translation((x, s * .5, -.05)) @ rot('X', (150 if s < 0 else 210) + s * w * 34))
    make(f)
def mine(k):
    def f(p):
        p.ball(.7, c='#4a4d58', n=34, mat='metal'); p.lathe([(.71, -.07), (.74, -.05), (.74, .05), (.71, .07)], c='#c0392f', mat='paint', n=36)
        for i in range(16): z = 1 - 2 * (i + .5) / 16; a = i * 2.39996; s = math.sqrt(1 - z * z); d = Vector((math.cos(a) * s, math.sin(a) * s, z)); q = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4(); c = p.cyl(.085, .24, r2=.06, c='#6b6f7c', mat='metal', n=12, b=.02); c.transform(Matrix.Translation(d * .66) @ q); t = p.ball(.075, c='#ff5a48', mat='glow' if k % 2 else 'paint', n=10); t.transform(Matrix.Translation(d * .92))
    make(f)
SWIMMERS = [('jelly', jelly, 200, 264, 2.5, (0, 0, -.38)), ('puffer', lambda k: puffer(k, False), 200, 176, 2.3, (-.1, 0, 0)), ('puffed', lambda k: puffer(k, True), 250, 236, 3.0, (-.1, 0, 0)), ('barracuda', barracuda, 300, 120, 3.75, (-.2, 0, 0)), ('squid', squid, 280, 160, 3.6, (.22, 0, 0)), ('angler', angler, 280, 240, 3.05, (-.08, 0, .24)), ('eel', eel, 300, 124, 3.7, (-.05, 0, 0)), ('shark', shark, 400, 224, 4.25, (-.22, 0, .1)), ('turtle', turtle, 250, 170, 2.75, (.2, 0, 0))]
for name, fn, w, h, wide, look in SWIMMERS:
    for k in range(6): sprite(f'{name}-{k}', w, h, wide, look=look, tilt=10)(lambda fn=fn, k=k: fn(k / 6))
for k in range(6): sprite(f'moray-{k}', 320, 130, 3.43, look=(-.1, 0, .04), tilt=8)(lambda k=k: moray(k))
for k in range(3): sprite(f'puff-{k}', 250, 236, 3.0, look=(-.1, 0, 0), tilt=10)(lambda k=k: puffer(k / 6, True, (.72, .83, .93)[k]))
for k in range(2): sprite(f'mine-{k}', 150, 150, 2.15)(lambda k=k: mine(k))

# ------------------------------------------------------------------ guardians: a body with real joints and a pose for everything they do
def face_down(deg, about=(0, 0, 0)): turned(deg, 'Y', about)
def crab(k=0, claws=((-1.62, .3, 14, 16), (1.62, .3, 14, 16)), sink=0, lean=0, mouth=0, eyes='angry', legs=1, reach=0):
    """claws: for the left and the right one: x and height of the wrist, how far the claw leans out, how far it opens."""
    def f(p):
        bm = p.ball((1.25, .85, .72), (0, 0, .1), c='#e2503c', n=170); red, dark, light = lib.col('#e9553f'), lib.col('#b5332a'), lib.col('#ffd9ad'); p.paint(bm, lambda q, n, c: soft(light, soft(red, dark, (noise.noise(q * 3) - .12) * 6), (q.z + .22) * 12))
        for i in range(9): a = math.pi * (i + .5) / 9; p.cyl(.12, .3, (math.cos(a) * 1.08, -.2, .1 + math.sin(a) * .62), r2=.01, c='#ffe0a8', n=14, b=.01, rot=(0, 90 - math.degrees(a), 0))
        for x in (-.42, 0, .42): p.cyl(.14, .4 if x == 0 else .28, (x, -.05, .78), r2=.03, c='gold', mat='metal', n=5, b=.02); p.ball(.055, (x, -.05, 1.19 if x == 0 else 1.07), c='#ff5a6e', mat='glow', n=12)
        p.lathe([(.6, 0), (.66, 0), (.7, .2), (.62, .2)], (0, 0, .62), c='gold', mat='metal', n=48); p.ball(.1, (0, -.68, .73), c='#5ad7ff', mat='glow', n=14)
        for s in (-1, 1): p.tube([(s * .4, -.62, .34), (s * .5, -.8, .7)], .085, c='#e2503c', mat='paint', n=12)
        for s in (-1, 1):
            c = (s * .5, -.82, .82); p.ball(.23, c, c='white', n=28)
            if eyes == 'shut': [p.tube([(c[0] - .13, c[1] - .2, c[2] + d * .1), (c[0] + s * -.02, c[1] - .24, c[2]), (c[0] + .13, c[1] - .2, c[2] + d * -.02)], .026, c='#3a1418', n=6, mat='paint') for d in (1, -1)]
            elif eyes == 'dizzy': p.tube([(c[0] + math.cos(t * .7) * t * .013, c[1] - .235, c[2] + math.sin(t * .7) * t * .013) for t in range(12)], .018, c='#3a1418', n=6, mat='paint')
            else: p.ball((.12, .08, .13), (c[0] - s * .04, c[1] - .17, c[2] - .02), c='black', n=16); p.ball(.035, (c[0] - s * .04 + .05, c[1] - .25, c[2] + .05), c='white', n=8); lid = p.prism([(-.27, .02), (.27, .02), (.24, .2), (-.24, .2)], .1, c='#8d2219', r=.03, rot=(90, 0, 0)); lid.transform(Matrix.Translation((c[0], c[1] - .16, c[2] + .05)) @ rot('Y', s * -20))
        if mouth: p.ball((.3, .1, .06 + .14 * mouth), (0, -.86, -.02), c='#4a0f14', n=24); [p.cyl(.05, .12, (x, -.93, .1 - .02 * abs(x) * 10 + .02), r2=.004, c='white', n=8, b=.001, rot=(180, 0, 0)) for x in (-.16, 0, .16)]
        else: p.tube([(-.34, -.83, -.08), (-.16, -.9, .04), (.16, -.9, .04), (.34, -.83, -.08)], .036, c='#5d1512', n=10, mat='paint'); [p.cyl(.05, .13, (x, -.9, .06), r2=.004, c='white', n=8, b=.001, rot=(180, 0, 0)) for x in (-.2, .2)]
        for s in (-1, 1):
            for i in range(3):
                b = .16 * math.sin(k * TAU + i * 2.1 + s) * legs; hip, knee, toe = (s * (.86 - i * .12), -.1 + i * .3, -.22), (s * (1.52 - i * .12), -.2 + i * .35, .02 + b + (1 - legs) * .5), (s * ((1.86 if legs else 1.2) - i * .16), -.25 + i * .4, -.76 + b * .4 + (1 - legs) * 1.5)
                p.tube([hip, knee], [.12, .1], c='#d1432f', mat='paint', n=12, smooth=0); p.ball(.125, knee, c='#b5332a', n=16); p.tube([knee, tuple((Vector(knee) + Vector(toe)) / 2 + Vector((s * .05, 0, .04))), toe], [.1, .085, .02], c='#e2503c', mat='paint', n=12)
            wx, wz, out, wide = claws[0 if s < 0 else 1]; shoulder, elbow, wrist = Vector((s * .98, -.42, .2)), Vector((s * (1.02 + abs(wx)) * .56 + s * .16, -.74, min(.1, wz - .3))), Vector((wx, -.7 - reach, wz))
            p.ball(.2, tuple(shoulder), c='#b5332a', n=18); p.tube([tuple(shoulder), tuple(elbow)], [.16, .17], c='#d1432f', mat='paint', n=14, smooth=0); p.ball(.2, tuple(elbow), c='#b5332a', n=18); p.tube([tuple(elbow), tuple(wrist)], [.17, .2], c='#d1432f', mat='paint', n=14, smooth=0); p.ball(.21, tuple(wrist), c='#b5332a', n=18)
            place = Matrix.Translation(wrist) @ rot('Y', s * out)
            palm = p.ball((.33, .27, .34), (0, 0, .28), c='#ea5a42', n=32); palm.transform(place)
            for side, turn, L, r in ((-s, -s * wide, .62, .2), (s, s * wide * .4, .74, .24)):      # the inner finger moves, the outer one is part of the palm
                pts = [(side * .13, 0, .36), (side * .3, 0, .36 + L * .45), (side * .24, 0, .36 + L * .85), (side * .03, 0, .36 + L * 1.1)]; bm = p.tube(pts, [r, r * .95, r * .62, .02], c='#ea5a42' if side == s else '#f4775a', mat='paint', n=18); bm.transform(place @ Matrix.Translation((0, 0, .32)) @ rot('Y', turn) @ Matrix.Translation((0, 0, -.32)))
                for j in range(3): t = p.ball(.05, (side * (.13 - .0 * j), -.03, .56 + j * .13 * L * 1.4), c='#fff0d0', n=10); t.transform(place @ Matrix.Translation((0, 0, .32)) @ rot('Y', turn) @ Matrix.Translation((0, 0, -.32)))
            for j in range(3): b = p.ball(.05, (s * (-.1 + j * .1), -.26, .24 + (j % 2) * .1), c='#ffd9ad', n=10); b.transform(place)
        p.transform(Matrix.Translation((0, 0, -sink)))
    make(f)
    if lean: face_down(lean, (0, 0, 0))
def octopus(k=0, arms='idle', eyes='angry', mouth=0, squash=1, lean=0, hat=0):
    def f(p):
        bm = p.lathe([(0, .9 + squash), (.4, .9 + .94 * squash), (.86, .9 + .55 * squash), (.98 / squash ** .5, .9), (.8, .35), (.72, .1), (.8, -.1), (0, -.2)], c='#5f7bd8', n=150, smooth=14, sharp=180); skin, spot, low = lib.col('#6583e6'), lib.col('#9ab8ff'), lib.col('#4a5fc0'); p.paint(bm, lambda q, n, c: soft(low, soft(skin, spot, (noise.noise(q * 2.6 + Vector((4, 0, 0))) - .22) * 6), (q.z + .1) * 1.6 + .3))
        for s in (-1, 1):
            c = (s * .37, -.72, .54); p.ball((.27, .17, .29), c, c='#fff7c9' if eyes == 'angry' else '#fff3d8', mat='glow' if eyes == 'angry' else 'paint', n=28)
            if eyes == 'angry': p.ball((.09, .07, .21), (c[0] - s * .03, c[1] - .15, c[2]), c='#1d1738', n=16); p.ball(.035, (c[0] + .04, c[1] - .21, c[2] + .1), c='white', n=8)
            elif eyes == 'shut': [p.tube([(c[0] - .15, c[1] - .13, c[2] + d * .1), (c[0], c[1] - .19, c[2]), (c[0] + .15, c[1] - .13, c[2] - d * .02)], .028, c='#1d1738', n=6, mat='paint') for d in (1, -1)]
            else: p.tube([(c[0] + math.cos(t * .7) * t * .015, c[1] - .185, c[2] + math.sin(t * .7) * t * .015) for t in range(12)], .02, c='#1d1738', n=6, mat='paint')
            if eyes == 'angry': bm = p.slab(.6, .12, .17, (0, 0, 0), rc=.05, c='#33449a', mat='paint', r=.05, cuts=False); bm.transform(Matrix.Translation((c[0], c[1] - .13, c[2] + .26)) @ rot('Y', s * -20))
        if mouth: p.lathe([(.1, 0), (.2, .02), (.2 + mouth * .06, .16), (.13 + mouth * .06, .17), (.08, .04)], (0, -.76, .08), c='#4a5fc0', n=26, rot=(96, 0, 0)); p.ball((.1 + mouth * .05, .03, .1 + mouth * .05), (0, -.86, .07), c='#1d1738', n=18)
        else: p.tube([(-.2, -.8, .1), (0, -.84, .17), (.2, -.8, .1)], .03, c='#26326e', n=8, mat='paint')
        q = lib.Piece('hat'); q.lathe([(.5, 0), (.95, -.03), (1.0, .06), (.64, .12), (.58, .54), (0, .58)], (0, 0, 0), c='#2a2440', mat='cloth', n=48); q.lathe([(.6, .1), (.66, .1), (.65, .22), (.6, .22)], (0, 0, 0), c='gold', mat='metal', n=48)
        q.ball((.14, .06, .14), (0, -.62, .36), c='white', n=18); [q.ball((.035, .03, .045), (x, -.68, .37), c='#1d1738', n=10) for x in (-.05, .05)]; [q.slab(.44, .05, .08, (0, -.63, .2), rc=.03, c='white', mat='paint', rot=(0, a, 0), cuts=False) for a in (28, -28)]; q.tube([(.5, -.1, .3), (.95, -.1, .75), (1.3, .05, .7)], [.05, .13, .03], c='#ff5a6e', mat='cloth', n=12)
        q.transform(Matrix.Translation((hat * .3, 0, 1.0 + .54 * squash + hat * .3)) @ rot('Y', hat * 12)); p.bms += q.bms; q.bms = []
        for i in range(8):
            a = math.pi * (i + .5) / 8; dx, dy = math.cos(a), -math.sin(a) * .55 + .1; q = k * TAU + i * 1.3; front = .25 < abs(dx) < .98; side = 1 if dx > 0 else -1
            if arms == 'raise' and front and i % 2 == (dx > 0): pts = [(dx * .5 + side * (.3 * math.sin(j / 7 * 2.4) + j * .1), dy * .5 - .25 - j * .02, -.05 + j * .3 + .08 * math.sin(q + j)) for j in range(8)]
            elif arms == 'dig' and front: pts = [(dx * (.45 + .24 * j) , dy * .6 - .2, -.05 + .5 * math.sin(min(1, j / 3) * math.pi) * .6 - max(0, j - 2) * .3) for j in range(8)]
            elif arms == 'spin': b = i / 8 * TAU + k * TAU / 8; pts = [(math.cos(b + j * .13) * (.35 + j * .29), -.35 - .02 * j, .05 + math.sin(b + j * .13) * (.3 + j * .22)) for j in range(8)]
            elif arms == 'limp': pts = [(dx * (.4 + j * .26), dy * (.5 + j * .1) - .1, -.05 - .13 * j + .04 * math.sin(q + j)) for j in range(8)]
            else: pts = [(dx * (.4 + j * .33), dy * (.5 + j * .1) - .1, -.05 - .45 * math.sin(min(1, j / 4) * 1.5) + (j / 6) ** 2 * (.5 + .28 * math.sin(q)) + .07 * math.sin(q + j)) for j in range(8)]
            p.tube(pts, [.25, .23, .21, .18, .145, .11, .07, .03], c='#5a76dc' if i % 2 else '#7490ee', mat='paint', n=18)
            for j in range(1, 7): x, y, z = pts[j]; p.ball((.066 - j * .005, .04, .066 - j * .005), (x, y - (.235 - j * .028), z - (.04 if arms != 'raise' else 0)), c='#ffc6de', n=12)
    make(f)
    if lean: face_down(lean, (0, 0, .4))
def guardian(k=0, eyes=1, mouth=0, lean=0, crack=0, drop=0):
    def f(p):
        w = math.sin(k * TAU) * .07; stone, dark = '#9dbfb4', '#5b7f77'; jaw = -.06 - mouth * .2
        bm = p.box(1.76, 1.0, 1.35, (0, 0, -.15), c=stone, mat='stone', r=.2, seg=4, taper=(.88, .92)); p.box(1.6, .94, .52, (0, 0, -.62 + jaw), c=stone, mat='stone', r=.16, seg=4, taper=(1.05, 1.02)); p.box(2.05, 1.14, .3, (0, 0, .98), c=dark, mat='stone', r=.08)
        for s in (-1, 1): bm = p.box(.72, .26, .2, (0, 0, 0), c=dark, mat='stone', r=.07); bm.transform(Matrix.Translation((s * .4, -.56, .6)) @ rot('Y', s * -15))
        for s in (-1, 1):
            p.box(.5, .16, .32, (s * .4, -.5, .24), c='#17302f', mat='stone', r=.06)
            if eyes > .05: p.ball((.19 * min(1.15, eyes), .09, .12 * min(1.5, eyes)), (s * .4, -.58, .4), c='#6bffe2' if eyes <= 1.05 else '#d8fff6', mat='flame', n=22)
        p.box(.32, .36, .6, (0, -.52, -.08), c=stone, mat='stone', r=.1, seg=3); p.box(1.05, .2, .2 + mouth * .22, (0, -.42, -.3 - mouth * .2), c='#17302f', mat='stone', r=.05)
        if mouth > .4: p.ball((.34, .06, .1 * mouth), (0, -.5, -.29), c='#6bffe2', mat='flame', n=20)
        for i in range(5): p.box(.15, .1, .13, (-.36 + i * .18, -.56, -.17), c='#e6f0e2', mat='stone', r=.03, cuts=False); p.box(.15, .1, .12, (-.36 + i * .18, -.54, -.31 + jaw), c='#e6f0e2', mat='stone', r=.03, cuts=False)
        for i in range(5): x = -.76 + i * .38; p.prism([(-.15, 0), (.15, 0), (0, .56 if i == 2 else .38)], .16, c='gold', mat='metal', r=.03, rot=(90, 0, 0), at=(x, -.38, 1.28)); p.ball(.07, (x, -.55, 1.37), c='#ff6f61', mat='glow', n=12)
        [p.tube([(x, -.42, -.42 + jaw), (x * 1.04, -.52, -.72 + jaw), (x * .9 + w * .8, -.46, -.94 - L + jaw)], [.15, .15, .05], c=stone if j % 2 else dark, mat='stone', n=16) for j, (x, L) in enumerate(((-.62, 0), (-.32, .18), (0, .3), (.32, .18), (.62, 0)))]
        for s in (-1, 1): p.lathe([(.12, 0), (.28, 0), (.28, .14), (.12, .14)], (s * .9, 0, .2), c='gold', mat='metal', n=28, rot=(0, 90 * s, 0)); p.ball((.05, .11, .11), (s * 1.03, 0, .2), c='#6bffe2', mat='glow', n=14)
        for x, y, z, r in ((-.72, -.42, 1.2, .2), (.66, -.52, .06, .13), (-.8, -.45, -.3, .15), (.5, -.34, 1.3, .17)): p.blob((r, r * .7, r * .5), (x, y, z), c='moss', mat='leafy', sub=3)
        if crack: [p.tube([(x, -.55, z), (x + .12, -.57, z - .16), (x + .02, -.56, z - .3), (x + .16, -.55, z - .5 * crack)], .022, c='#1b3432', n=6, mat='paint', smooth=0) for x, z in ((-.7, .75), (.42, .9), (-.05, .35))]
        p.transform(Matrix.Translation((0, 0, -drop)))
    make(f)
    if lean: face_down(lean, (0, 0, 0))
@sprite('guardian-hand', 200, 200, 1.75, look=(0, 0, .05), tilt=8)
def _():
    def f(p):
        p.box(.7, .55, .62, (0, 0, -.42), c='#9dbfb4', mat='stone', r=.16, seg=4); p.lathe([(.2, 0), (.33, 0), (.33, .16), (.2, .16)], (0, 0, -.62), c='gold', mat='metal', n=30)
        for i in range(4): x = -.27 + i * .18; p.box(.17, .3, .34, (x, -.06, .14), c='#8fb3a8', mat='stone', r=.07, seg=3); p.box(.16, .28, .26, (x, -.14, .4 - abs(i - 1.6) * .05), c='#9dbfb4', mat='stone', r=.07, seg=3)
        bm = p.box(.17, .26, .4, (0, 0, 0), c='#8fb3a8', mat='stone', r=.07, seg=3); bm.transform(Matrix.Translation((.27, -.1, -.3)) @ rot('Y', 40)); p.lathe([(0, 0), (.13, 0), (.13, .03), (0, .05)], (0, -.27, -.12), c='#6bffe2', mat='glow', n=24, rot=(90, 0, 0))
    make(f)
@sprite('guardian-fist', 200, 200, 1.75, look=(0, 0, .05), tilt=8)
def _():
    def f(p):
        p.box(.78, .6, .64, (0, 0, -.32), c='#9dbfb4', mat='stone', r=.17, seg=4); p.lathe([(.2, 0), (.35, 0), (.35, .18), (.2, .18)], (0, 0, -.52), c='gold', mat='metal', n=30)
        for i in range(4): x = -.3 + i * .2; p.box(.19, .4, .36, (x, -.2, .0), c='#8fb3a8', mat='stone', r=.08, seg=3)
        bm = p.box(.19, .28, .46, (0, 0, 0), c='#9dbfb4', mat='stone', r=.08, seg=3); bm.transform(Matrix.Translation((.24, -.42, -.12)) @ rot('Y', -76))
    make(f)
up, low, wide_ = (-1.5, 1.0, 6, 34), (-1.7, -.1, 26, 10), (-1.95, .5, 40, 36)
def both(c): return (c, (-c[0], *c[1:]))
CRAB = {**{f'{k}': (lambda k=k: crab(k / 6, claws=tuple((s * (1.62 + .04 * math.sin(k / 6 * TAU)), .3 + .14 * s * math.sin(k / 6 * TAU), 14 + 6 * math.sin(k / 6 * TAU + 1), 16 + 12 * math.sin(k / 6 * TAU)) for s in (-1, 1)))) for k in range(6)},
        'wind-0': lambda: crab(.1, both((-1.8, .55, 30, 34)), .1, 0, .3), 'wind-1': lambda: crab(.2, both((-1.86, .72, 38, 46)), .2, 0, .5), 'dash-0': lambda: crab(.3, ((-.72, .16, 60, 6), (1.95, .16, 78, 40)), -.05, 8, .9, reach=.12), 'dash-1': lambda: crab(.7, ((-.6, .1, 60, 6), (2.0, .22, 84, 16)), -.05, 8, .9, reach=.12),
        'spit-0': lambda: crab(.2, both((-1.84, .5, 34, 30)), .05, 0, .7), 'spit-1': lambda: crab(.5, both((-1.9, .58, 38, 40)), -.04, 0, 1.2), 'slam-0': lambda: crab(.1, both((-1.4, 1.02, -4, 40)), -.1, 0, .4), 'slam-1': lambda: crab(.2, both((-1.66, -.42, 24, 4)), .16, 0, 1),
        'hurt-0': lambda: crab(.4, both((-1.5, .62, -14, 40)), .1, -5, .8, 'shut'), 'down-0': lambda: crab(.4, both((-1.7, .6, 30, 44)), 0, -24, 1, 'shut'), 'down-1': lambda: crab(.4, both((-1.3, .3, 20, 30)), 0, -78, 1, 'dizzy', .5), 'down-2': lambda: crab(.4, both((-1.5, .5, 20, 30)), 0, -140, .8, 'dizzy', 0), 'down-3': lambda: crab(.4, both((-1.35, .62, 0, 20)), 0, -178, .6, 'dizzy', 0)}
OCTO = {**{f'{k}': (lambda k=k: octopus(k / 6)) for k in range(6)}, 'raise-0': lambda: octopus(.1, 'raise', mouth=0), 'raise-1': lambda: octopus(.3, 'raise', mouth=.4, squash=1.04), 'dig-0': lambda: octopus(.1, 'dig', squash=.93), 'dig-1': lambda: octopus(.4, 'dig', squash=.96), 'ink-0': lambda: octopus(.2, mouth=.6, squash=1.08), 'ink-1': lambda: octopus(.4, mouth=1.6, squash=.9),
        **{f'spin-{k}': (lambda k=k: octopus(k / 3, 'spin', mouth=.5)) for k in range(3)}, 'hurt-0': lambda: octopus(.4, 'idle', 'shut', .9, .92, -6, .35), 'down-0': lambda: octopus(.2, 'idle', 'shut', .9, .94, -14, .8), 'down-1': lambda: octopus(.4, 'limp', 'dizzy', .5, .86, -26, 1.6), 'down-2': lambda: octopus(.6, 'limp', 'dizzy', .4, .78, -48, 2.4), 'down-3': lambda: octopus(.8, 'limp', 'dizzy', .3, .74, -70, 3)}
RUIN = {**{f'{k}': (lambda k=k: guardian(k / 4, 1 + .05 * math.sin(k / 4 * TAU), .12 + .12 * math.sin(k / 4 * TAU))) for k in range(4)}, 'roar-0': lambda: guardian(0, 1.3, .7), 'roar-1': lambda: guardian(.3, 1.5, 1), 'beam-0': lambda: guardian(0, 1.6, .2), 'beam-1': lambda: guardian(.2, 2.2, .5), 'spit-0': lambda: guardian(0, 1.1, .9), 'spit-1': lambda: guardian(.4, 1.2, 1.25), 'throw-0': lambda: guardian(0, 1.3, .4, 6), 'throw-1': lambda: guardian(0, 1.3, .4, -6), 'call-0': lambda: guardian(0, 1.7, .5, drop=.1), 'call-1': lambda: guardian(.3, 1.9, .8, drop=-.08),
        'hurt-0': lambda: guardian(.4, .5, .7, -7, 1), 'down-0': lambda: guardian(.4, .5, .9, -9, 1), 'down-1': lambda: guardian(.4, .25, 1, -20, 1.2, .1), 'down-2': lambda: guardian(.4, .06, 1.1, -34, 1.4, .25), 'down-3': lambda: guardian(.4, 0, 1.2, -46, 1.6, .4)}
for name, poses, w, h, wide, look in (('crab', CRAB, 740, 660, 7.243, (0, 0, .15)), ('octopus', OCTO, 640, 600, 6.66, (0, 0, .72)), ('guardian', RUIN, 330, 380, 3.38, (0, 0, .2))):
    for pose, fn in poses.items(): sprite(f'{name}-{pose}', w, h, wide, look=look, tilt=8)(fn)

# ------------------------------------------------------------------ treasure
def item(name, look=(0, 0, .5), wide=1.5, size=132, tilt=16, prefix='item-'):
    def deco(fn): sprite(prefix + name, size, size, wide, look=look, tilt=tilt)(lambda: make(fn, yaw=-16)); return fn
    return deco
GOLD = dict(c='gold', mat='metal')
def coin(p, at, r=.2, rot=None): p.lathe([(0, .012), (r * .72, .012), (r * .8, .035), (r, .035), (r, -.035), (r * .8, -.035), (r * .72, -.012), (0, -.012)], at, n=26, rot=rot, **GOLD)
@item('shell', (0, 0, .5), 2.1)
def _(p):
    for i in range(9): a = -72 + i * 18; bm = p.ball((.13, .1, .52), (0, 0, .5), c='#ffb7a0' if i % 2 else '#ffe0cc', n=18); bm.transform(rot('Y', a) @ Matrix.Diagonal((1, 1, .92, 1)))
    p.ball((.26, .15, .12), (0, 0, .06), c='#ff9d86', n=18)
@item('pearl', (0, 0, .4), 1.35)
def _(p):
    for s, c in ((0, '#8f7bb8'), (1, '#a892d0')): bm = p.lathe([(0, 0), (.4, .05), (.6, .2), (.62, .26), (.56, .24), (.36, .12), (0, .1)], c=c, n=40, squash=.8, smooth=3, sharp=180); bm.transform(Matrix.Translation((0, .1 if s else 0, .5 if s else 0)) @ rot('X', 118 if s else 0))
    p.ball(.23, (0, -.1, .34), c='#fff6f2', n=30)
@item('coin', (0, 0, .36), 1.2)
def _(p):
    q = lib.Piece('c'); q.lathe([(0, .03), (.3, .03), (.33, .075), (.4, .07), (.42, .04), (.42, -.04), (.4, -.07), (0, -.07)], n=60, sharp=40, **GOLD); q.tube([(0, .19, .06), (0, -.13, .06)], .03, c='#fff0a8', mat='metal', n=8, smooth=0); q.tube([(-.17, -.02, .055), (-.12, -.14, .055), (0, -.18, .055), (.12, -.14, .055), (.17, -.02, .055)], .028, c='#fff0a8', mat='metal', n=8); q.tube([(-.1, .11, .055), (.1, .11, .055)], .024, c='#fff0a8', mat='metal', n=8, smooth=0); q.lathe([(.03, 0), (.07, 0), (.07, .03), (.03, .03)], (0, .22, .04), c='#fff0a8', mat='metal', n=20)
    for i in range(28): a = i / 28 * TAU; q.ball(.022, (math.cos(a) * .365, math.sin(a) * .365, .08), c='#fff0a8', mat='metal', n=8)
    q.transform(Matrix.Translation((0, 0, .4)) @ rot('Z', 16) @ rot('X', 74)); p.bms += q.bms; q.bms = []
@item('bottle', (0, 0, .5), 1.4)
def _(p):
    p.lathe([(0, 0), (.26, 0), (.3, .05), (.3, .55), (.12, .78), (.11, .98), (.15, 1.0), (.15, 1.06)], c='#9fe8c8', mat='glass', n=36, smooth=2, sharp=180); p.cyl(.1, .18, (0, 0, .94), c='oak', n=16); p.cyl(.13, .48, (0, 0, .09), c='#fff0cf', mat='cloth', n=18); p.lathe([(.135, 0), (.15, 0), (.15, .07), (.135, .07)], (0, 0, .3), c='coral', n=22)
@item('cup', (0, 0, .48), 1.4)
def _(p):
    p.lathe([(0, 0), (.3, 0), (.32, .05), (.1, .14), (.08, .34), (.2, .42), (.36, .62), (.4, .95), (.36, .95), (.3, .62), (0, .5)], c='#dfe6ee', mat='metal', n=36, smooth=2)
    for s in (-1, 1): p.tube([(s * .36, 0, .86), (s * .58, 0, .8), (s * .52, 0, .56), (s * .28, 0, .52)], .04, c='#dfe6ee', mat='metal', n=10)
    for i in range(6): a = i * 60; p.ball(.055, (math.cos(math.radians(a)) * .37, math.sin(math.radians(a)) * .37, .76), c='#5aa7ff', n=12)
@item('purse', (0, 0, .42), 1.4)
def _(p):
    p.lathe([(0, 0), (.36, .02), (.46, .22), (.36, .5), (.16, .62), (.24, .78), (.2, .8), (0, .72)], c='#b5673a', mat='cloth', n=26, smooth=3, sharp=180); p.tube([(math.cos(a) * .18, math.sin(a) * .18, .63) for a in [i * TAU / 10 for i in range(10)]], .035, c='yellow', mat='rope', closed=True, n=8)
    for x, y, r in ((-.42, -.3, 12), (.4, -.34, -20), (.05, -.52, 5)): coin(p, (x, y, .05), .17, (r, 0, 0))
    coin(p, (0, -.44, .32), .15, (80, 0, 0))
@item('compass', (0, 0, .4), 1.3)
def _(p):
    p.lathe([(0, 0), (.42, 0), (.46, .05), (.46, .14), (.4, .16), (.38, .1), (0, .1)], (0, .06, .42), c='brass', mat='metal', n=40, rot=(74, 0, 0)); p.cyl(.38, .02, (0, -.045, .45), c='#fff6de', mat='paint', n=36, rot=(74, 0, 0), b=.002)
    for s, c in ((1, 'red'), (-1, 'navy')): bm = p.prism([(-.07, 0), (.07, 0), (0, .3 * s)], .03, c=c, mat='paint', r=.005); bm.transform(Matrix.Translation((0, -.1, .46)) @ rot('X', 74) @ rot('Z', -28))
    p.lathe([(.07, 0), (.11, 0), (.11, .04), (.07, .04)], (0, .1, .94), c='brass', mat='metal', n=18, rot=(90, 0, 0))
@item('vase', (0, 0, .5), 1.4)
def _(p):
    bm = p.lathe([(0, 0), (.2, 0), (.22, .05), (.42, .42), (.38, .66), (.16, .84), (.15, .94), (.23, 1.0), (.19, 1.0), (.1, .9), (0, .88)], c='#fbfdff', n=64, smooth=6, sharp=180); blue = lib.col('#2d5fc4'); p.paint(bm, lambda q, n, c: blue if (.12 < q.z < .17 or .7 < q.z < .74 or .95 < q.z or (.22 < q.z < .62 and math.sin(math.atan2(q.y, q.x) * 6) * math.sin(q.z * 16) > .35)) else None)
@item('spyglass', (0, 0, .4), 1.5)
def _(p):
    for r, L, x, c, m in ((.2, .42, 0, 'walnut', 'wood'), (.165, .36, .42, 'brass', 'metal'), (.13, .34, .78, 'walnut', 'wood')): p.cyl(r, L, (x - .56, 0, 0), c=c, mat=m, n=26, rot=(0, 90, 0), b=.03)
    for r, x in ((.225, -.6), (.215, -.17), (.18, .2), (.155, .54)): p.lathe([(r - .06, 0), (r, 0), (r + .015, .04), (r, .08), (r - .06, .08)], (x, 0, 0), c='gold', mat='metal', n=26, rot=(0, 90, 0))
    p.transform(Matrix.Translation((0, 0, .42)) @ rot('Z', 24) @ rot('Y', -32))
@item('gem', (0, 0, .42), 1.25)
def _(p): p.lathe([(0, 0), (.46, .5), (.32, .74), (0, .74)], c='#ff4f86', mat='paint', n=8, sharp=10); p.lathe([(0, .02), (.3, .34), (0, .34)], (0, 0, .4), c='#ffb1cb', mat='glow', n=8, sharp=10)
@item('idol', (0, 0, .55), 1.5)
def _(p):
    p.box(.62, .5, .14, (0, 0, 0), c='gold', mat='metal', r=.03, cuts=False); p.box(.46, .36, .4, (0, 0, .14), c='gold', mat='metal', r=.08, seg=4, cuts=False); p.box(.56, .42, .46, (0, 0, .52), c='#ffcf5a', mat='metal', r=.12, seg=4, cuts=False); p.box(.7, .2, .1, (0, 0, .92), c='gold', mat='metal', r=.03, cuts=False)
    for s in (-1, 1): p.ball((.08, .05, .06), (s * .13, -.21, .78), c='#3ff0d8', mat='glow', n=14); p.tube([(s * .24, -.05, .44), (s * .36, -.16, .3), (s * .16, -.24, .24)], .06, c='gold', mat='metal', n=10); p.prism([(0, 0), (.16 * s, .12), (.05 * s, .3)], .08, at=(s * .22, .04, .98), c='gold', mat='metal', rot=(90, 0, 0))
    p.box(.2, .05, .05, (0, -.21, .62), c='#8a5a10', mat='metal', r=.01, cuts=False)
@item('crown', (0, 0, .4), 1.4)
def _(p):
    p.lathe([(.4, 0), (.5, 0), (.52, .08), (.5, .2), (.42, .2), (.4, 0)], (0, 0, .12), n=44, **GOLD); p.lathe([(0, 0), (.4, 0), (.38, .34), (0, .42)], (0, 0, .14), c='#c23b52', mat='cloth', n=30, smooth=2)
    for i in range(8): a = i * TAU / 8; bm = p.prism([(-.12, 0), (.12, 0), (0, .34)], .05, r=.015, **GOLD); bm.transform(rot('Z', math.degrees(a)) @ Matrix.Translation((.5, 0, .28)) @ rot('Z', 90) @ rot('X', 84)); p.ball(.055, (math.cos(a) * .54, math.sin(a) * .54, .66), c='#fff6f2', n=12); p.ball(.055, (math.cos(a + .39) * .52, math.sin(a + .39) * .52, .23), c=('#44b9ff', '#ff5a7a')[i % 2], n=12)
@item('orb', (0, 0, .45), 1.35)
def _(p):
    p.ball(.36, (0, 0, .58), c='#7df5ff', mat='glow', n=36); p.ball(.13, (-.12, -.28, .7), c='white', mat='glow', n=14)
    for i in range(3): a = i * TAU / 3 + .5; p.tube([(math.cos(a) * .16, math.sin(a) * .16, 0), (math.cos(a) * .42, math.sin(a) * .42, .2), (math.cos(a) * .4, math.sin(a) * .4, .52)], [.06, .05, .02], n=10, **GOLD)
    p.lathe([(.12, 0), (.26, 0), (.26, .08), (.12, .08)], n=26, **GOLD)
@item('anchor', (0, 0, .5), 1.5)
def _(p):
    p.cyl(.07, .86, (0, 0, .12), n=16, **GOLD); p.tube([(-.46, 0, .36), (-.36, 0, .13), (0, 0, .03), (.36, 0, .13), (.46, 0, .36)], .07, n=14, **GOLD); p.box(.56, .1, .1, (0, 0, .72), r=.03, cuts=False, **GOLD); p.lathe([(.1, -.03), (.17, -.03), (.17, .03), (.1, .03)], (0, 0, 1.06), n=22, rot=(90, 0, 0), **GOLD)
    for s in (-1, 1): p.prism([(-.12, 0), (.12, 0), (0, .2)], .08, at=(s * .47, .04, .3), rot=(90, 0, 0), **GOLD)
    p.tube([(.05, -.1, 1.0), (.3, -.14, .86), (.12, -.14, .6), (-.16, -.12, .44), (.1, -.14, .24)], .04, c='rope', mat='rope', n=8)
@item('tablet', (0, 0, .5), 1.4)
def _(p):
    p.slab(.8, 1.0, .14, (0, .08, .52), rc=.16, c='#9fb7a8', mat='stone', r=.04, rot=(78, 0, 0), cuts=False)
    for i, w in enumerate((.42, .5, .34)): p.box(w, .03, .06, (0, -.03 - .04 * (2 - i), .74 - i * .17), c='#5cffe0', mat='glow', r=.01, rot=(-12, 0, 0), cuts=False)
    p.ball(.08, (0, .03, .95), c='#5cffe0', mat='glow', n=14)

# relics: six for each site, shown in the class museum
RELIC = dict(prefix='relic-', size=168)
@item('reef-0', (0, 0, .5), 1.5, **RELIC)
def _(p):      # coral harp
    p.tube([(-.3, 0, .05), (-.44, 0, .5), (-.2, 0, .98), (.2, 0, .9), (.42, 0, 1.05)], .075, c='#ff7f73', n=14); p.tube([(-.3, 0, .05), (.1, 0, .16), (.42, 0, 1.05)], .06, c='#ff9d8c', n=14)
    for i in range(6): t = (i + 1) / 7; p.tube([(-.3 + t * .55, 0, .06 + t * .32), (-.36 + t * .62, 0, .72 + math.sin(t * 3) * .22)], .012, n=6, smooth=0, **GOLD)
@item('reef-1', (0, 0, .5), 1.5, **RELIC)
def _(p):      # mermaid's mirror
    p.lathe([(.32, 0), (.42, 0), (.43, .05), (.32, .08)], (0, .02, .7), n=40, rot=(90, 0, 0), **GOLD); p.cyl(.34, .03, (0, .02, .7), c='#c9f4ff', mat='metal', n=36, rot=(90, 0, 0), b=.003); p.cyl(.06, .42, (0, 0, -.1), n=16, **GOLD)
    for a in range(0, 360, 45): p.ball(.055, (math.cos(math.radians(a)) * .42, -.02, .7 + math.sin(math.radians(a)) * .42), c='#fff6f2', n=12)
    p.ball((.12, .07, .08), (0, -.02, .3), c='#ff9d86', n=14)
@item('reef-2', (0, 0, .45), 1.5, **RELIC)
def _(p):      # conch horn
    p.lathe([(0, -.62), (.05, -.6), (.12, -.42), (.1, -.38), (.22, -.2), (.19, -.15), (.36, .08), (.32, .14), (.42, .3), (.3, .52), (.12, .6), (0, .6)], (0, 0, .46), c='#ffc79a', n=40, smooth=4, sharp=180, rot=(0, 78, 0)); p.ball((.3, .1, .2), (.14, -.34, .42), c='#ff8a80', n=20); p.lathe([(.06, 0), (.11, 0), (.11, .1), (.06, .1)], (-.68, 0, .34), n=18, rot=(0, 78, 0), **GOLD)
@item('reef-3', (0, 0, .5), 1.5, **RELIC)
def _(p):      # star map lantern
    for z in (.08, .84): p.lathe([(0, 0), (.36, 0), (.38, .05), (.3, .1), (0, .1)], (0, 0, z), n=8, **GOLD)
    for i in range(4): a = i * TAU / 4 + .4; p.cyl(.03, .7, (math.cos(a) * .3, math.sin(a) * .3, .16), n=8, **GOLD)
    p.ball(.2, (0, 0, .5), c='#ffe98a', mat='flame', n=20); p.lathe([(.28, .16), (.29, .5), (.28, .84)], c='#d8fbff', mat='glass', n=30, sharp=180); p.lathe([(.08, -.02), (.12, -.02), (.12, .02), (.08, .02)], (0, 0, 1.05), n=16, rot=(90, 0, 0), **GOLD)
@item('reef-4', (0, 0, .5), 1.5, **RELIC)
def _(p):      # turtle seal in jade
    p.box(.6, .6, .3, (0, 0, .02), c='#5fc79a', mat='paint', r=.05, cuts=False); p.ball((.34, .28, .22), (0, 0, .5), c='#4fb98a', n=30); p.ball(.13, (.36, -.08, .58), c='#6fd6a8', n=18)
    for x in (-.2, .2): p.ball((.1, .1, .08), (x, -.26, .37), c='#6fd6a8', n=12)
    p.box(.62, .62, .06, (0, 0, .1), c='gold', mat='metal', r=.01, cuts=False)
@item('reef-5', (0, 0, .5), 1.5, **RELIC)
def _(p):      # crab king's sceptre
    p.cyl(.055, .8, (0, 0, -.05), c='coral', n=16); p.ball(.09, (0, 0, -.05), n=14, **GOLD); p.lathe([(.05, 0), (.14, .04), (.05, .1)], (0, 0, .68), n=20, **GOLD); p.ball(.17, (0, 0, .92), c='#5ad7ff', mat='glow', n=24)
    for s in (-1, 1): p.tube([(s * .06, 0, .74), (s * .3, 0, .86), (s * .26, 0, 1.16), (s * .1, 0, 1.2)], [.06, .07, .05, .015], c='red', n=12, mat='paint')
@item('wreck-0', (0, 0, .5), 1.5, **RELIC)
def _(p):      # ship's bell
    p.lathe([(.44, 0), (.4, .02), (.3, .3), (.26, .6), (.16, .76), (0, .8)], (0, 0, .12), n=40, smooth=3, sharp=180, **GOLD); p.lathe([(.44, 0), (.47, .02), (.45, .07), (.42, .07)], (0, 0, .1), c='brass', mat='metal', n=40); p.ball(.1, (0, 0, .1), c='greyd', mat='metal', n=16); p.lathe([(.07, -.03), (.13, -.03), (.13, .03), (.07, .03)], (0, 0, 1.0), n=18, rot=(90, 0, 0), **GOLD)
@item('wreck-1', (0, 0, .5), 1.5, **RELIC)
def _(p):      # steering wheel
    p.tube([(math.cos(a) * .36, 0, .5 + math.sin(a) * .36) for a in [i * TAU / 24 for i in range(24)]], .055, c='walnut', closed=True, n=12, smooth=2)
    for i in range(8): bm = p.cyl(.032, .56, c='oak', n=10); bm.transform(Matrix.Translation((0, 0, .5)) @ rot('Y', i * 45))
    p.cyl(.11, .16, (0, .08, .5), n=20, rot=(90, 0, 0), **GOLD)
@item('wreck-2', (0, 0, .45), 1.5, **RELIC)
def _(p):      # ship in a bottle
    p.lathe([(0, -.52), (.26, -.5), (.34, -.4), (.34, .2), (.14, .42), (.12, .6), (.15, .62)], (0, 0, .42), c='#d6fbff', mat='glass', n=36, smooth=3, sharp=180, rot=(0, 90, 0)); p.cyl(.11, .14, (.56, 0, .42), c='oak', n=14, rot=(0, 90, 0)); p.prism([(-.3, .02), (-.22, -.1), (.12, -.1), (.2, .04)], .12, (-.06, .06, .36), c='walnut', rot=(90, 0, 0)); p.cyl(.012, .34, (-.08, 0, .38), c='oak', n=8)
    p.prism([(0, 0), (.2, .02), (.02, .28)], .02, (-.06, 0, .42), c='white', mat='cloth', rot=(90, 0, 0)); p.prism([(0, 0), (-.16, .02), (-.01, .24)], .02, (-.1, 0, .42), c='coral', mat='cloth', rot=(90, 0, 0)); p.box(1.0, .4, .08, (0, 0, 0), c='walnut', r=.03); 
    for x in (-.3, .22): p.box(.08, .36, .12, (x, 0, .06), c='walnut', r=.02)
@item('wreck-3', (0, 0, .45), 1.5, **RELIC)
def _(p):      # captain's hat
    p.lathe([(0, .0), (.3, .02), (.34, .3), (.24, .46), (0, .5)], (0, 0, .22), c='#2c3350', mat='cloth', n=30, smooth=3); bm = p.prism([(-.62, .02), (-.4, .34), (0, .5), (.4, .34), (.62, .02), (.3, .12), (0, .06), (-.3, .12)], .1, (0, -.22, .2), c='#2c3350', mat='cloth', rot=(82, 0, 0), r=.03); p.tube([(-.6, -.36, .22), (-.38, -.42, .54), (0, -.44, .7), (.38, -.42, .54), (.6, -.36, .22)], .03, n=8, **GOLD); p.ball((.12, .05, .12), (0, -.42, .46), c='white', n=16)
    for s in (-1, 1): p.ball((.035, .03, .04), (s * .045, -.465, .47), c='black', n=8)
@item('wreck-4', (0, 0, .5), 1.5, **RELIC)
def _(p):      # sextant
    p.tube([(-.42, 0, .2), (-.2, 0, .06), (.2, 0, .06), (.42, 0, .2)], .055, c='brass', mat='metal', n=12)
    for x in (-.42, .42): p.tube([(x, 0, .2), (0, 0, 1.0)], .04, c='brass', mat='metal', n=10, smooth=0)
    p.tube([(0, -.08, 1.0), (.14, -.08, .1)], .035, n=10, smooth=0, **GOLD); p.cyl(.09, .1, (0, .02, 1.0), n=18, rot=(90, 0, 0), **GOLD); p.cyl(.08, .4, (-.34, -.12, .56), c='navy', mat='metal', n=18, rot=(0, 68, 0)); p.box(.16, .03, .2, (.12, -.12, .72), c='#bff2ff', mat='metal', r=.01, cuts=False)
@item('wreck-5', (0, 0, .45), 1.5, **RELIC)
def _(p):      # octopus captain's black pearl
    p.lathe([(0, 0), (.4, 0), (.44, .08), (.3, .2), (.34, .3), (.3, .3), (0, .22)], n=36, **GOLD); p.ball(.32, (0, 0, .56), c='#2b2742', mat='metal', n=36)
    for i in range(6): a = i * TAU / 6; p.tube([(math.cos(a) * .34, math.sin(a) * .34, .12), (math.cos(a) * .46, math.sin(a) * .46, .4), (math.cos(a) * .3, math.sin(a) * .3, .66)], [.06, .05, .02], c='#7a8fe8', n=10, mat='paint')
@item('temple-0', (0, 0, .5), 1.5, **RELIC)
def _(p):      # trident
    p.cyl(.045, .72, (0, 0, -.12), n=14, **GOLD); p.tube([(-.34, 0, 1.0), (-.32, 0, .68), (0, 0, .58), (.32, 0, .68), (.34, 0, 1.0)], .05, n=12, **GOLD); p.cyl(.05, .5, (0, 0, .58), n=12, **GOLD)
    for x, z in ((-.34, .98), (0, 1.08), (.34, .98)): p.cyl(.1, .22, (x, 0, z), r2=.005, n=12, b=.005, **GOLD)
    p.ball(.1, (0, -.03, .58), c='#3ff0d8', mat='glow', n=18)
@item('temple-1', (0, 0, .5), 1.5, **RELIC)
def _(p):      # golden mask
    p.ball((.42, .26, .52), (0, .06, .5), n=44, **GOLD); p.box(.62, .1, .1, (0, -.14, .72), c='#1c8f8a', mat='paint', r=.03, cuts=False)
    for s in (-1, 1): p.ball((.1, .04, .055), (s * .16, -.19, .58), c='#123b3b', n=14); p.ball(.075, (s * .42, 0, .36), c='#1c8f8a', n=14)
    p.box(.09, .12, .24, (0, -.2, .38), r=.04, cuts=False, **GOLD); p.ball((.13, .05, .04), (0, -.18, .26), c='#a8641a', mat='metal', n=14)
    for i in range(7): a = math.pi * (i + .5) / 7; bm = p.prism([(-.07, 0), (.07, 0), (0, .3)], .05, r=.01, **GOLD); bm.transform(Matrix.Translation((math.cos(a) * .36, .08, .62 + math.sin(a) * .36)) @ rot('Y', 90 - math.degrees(a)) @ rot('X', 90))
@item('temple-2', (0, 0, .5), 1.5, **RELIC)
def _(p):      # hourglass
    for z in (0, .92): p.slab(.66, .66, .1, (0, 0, z), rc=.2, r=.03, cuts=False, **GOLD)
    p.lathe([(.26, .1), (.27, .34), (.05, .51), (.27, .68), (.26, .92)], c='#e8fdff', mat='glass', n=34, smooth=4, sharp=180); p.lathe([(0, .1), (.23, .1), (.2, .24), (0, .36)], c='#5cd9ff', mat='glow', n=28); p.lathe([(0, .56), (.1, .6), (.2, .7), (0, .72)], c='#5cd9ff', mat='glow', n=28)
    for i in range(3): a = i * TAU / 3 + .3; p.cyl(.035, .84, (math.cos(a) * .28, math.sin(a) * .28, .09), n=10, **GOLD)
@item('temple-3', (0, 0, .5), 1.5, **RELIC)
def _(p):      # sea horse statue
    p.box(.5, .4, .12, (0, 0, 0), c='stone', mat='stone', r=.03, cuts=False); p.tube([(.06, 0, .16), (-.1, 0, .14), (-.12, 0, .3), (.1, 0, .42), (.16, 0, .66), (.0, 0, .9), (-.1, 0, .96)], [.03, .05, .08, .14, .15, .11, .11], c='#35c2ad', mat='paint', n=18, smooth=6); p.tube([(-.12, 0, .95), (-.42, 0, .86)], [.07, .045], c='#35c2ad', mat='paint', n=14, smooth=0)
    for i in range(5): p.prism([(0, 0), (.14, .06), (0, .12)], .03, (.12 + .04 * math.sin(i), .015, .46 + i * .1), rot=(90, 0, 0), r=.008, **GOLD)
    p.ball(.035, (-.16, -.1, 1.0), c='white', n=10)
@item('temple-4', (0, 0, .5), 1.5, **RELIC)
def _(p):      # armillary sphere
    for r in ((90, 0, 0), (90, 0, 90), (25, 0, 0)): p.lathe([(.36, -.03), (.41, -.03), (.41, .03), (.36, .03)], (0, 0, .62), n=44, rot=r, **GOLD)
    p.ball(.16, (0, 0, .62), c='#3f9fff', mat='glow', n=22); p.lathe([(0, 0), (.28, 0), (.3, .05), (.08, .12), (.06, .22), (0, .22)], n=30, **GOLD)
@item('temple-5', (0, 0, .5), 1.5, **RELIC)
def _(p):      # heart of the sea
    bm = p.ball((.4, .2, .4), (0, 0, .52), c='#2fb8ff', mat='glow', n=64)
    for v in bm.verts: x, z = v.co.x / .4, (v.co.z - .52) / .4; v.co.z += .16 * abs(x) ** .8 - .07; v.co.x *= 1.06 if z > 0 else 1 - .42 * z * z
    p.tube([(-.2, 0, .98), (-.3, .02, 1.16), (0, .04, 1.24), (.3, .02, 1.16), (.2, 0, .98)], .025, n=8, **GOLD); p.lathe([(.3, 0), (.36, 0), (.36, .05), (.3, .05)], (0, 0, .02), n=30, **GOLD); p.ball(.09, (-.15, -.19, .68), c='white', mat='glow', n=12)

def chest(angle, big=False, giant=False):
    """angle: how far the lid is open, in degrees."""
    def f(p):
        body, band = ('#7a4a8c', 'gold') if big else ('#a3602e', 'brass')
        if giant: body, band = '#2f6f8f', 'gold'
        p.box(1.3, .85, .62, (0, 0, 0), c=body, r=.05)
        for x in (-.5, 0, .5): p.box(.14, .89, .66, (x, 0, -.01), c=band, mat='metal', r=.02, cuts=False)
        for z in ((.02, .52) if giant else ()): p.box(1.34, .88, .08, (0, 0, z), c=band, mat='metal', r=.02, cuts=False)
        lid = lib.Piece('lid')
        for r0, r1, c, m in ((.0, .42, body, 'wood'), (0, .37, '#3b2030', 'wood')): lid.lathe([(0, -.65 if r1 > .4 else -.6), (r1, -.65 if r1 > .4 else -.6), (r1, .65 if r1 > .4 else .6), (0, .65 if r1 > .4 else .6)], c=c, mat=m, n=48, rot=(0, 90, 0), sharp=30)
        for x in (-.5, 0, .5): lid.lathe([(.36, -.075), (.45, -.075), (.45, .075), (.36, .075)], (x, 0, 0), c=band, mat='metal', n=48, rot=(0, 90, 0))
        lid.box(1.24, .06, .04, (0, -.4, .0), c=band, mat='metal', r=.01, cuts=False)
        for n, (bm, *_) in enumerate(lid.bms):
            if n < 5: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0 if n != 1 else -.004), plane_no=(0, 0, 1), clear_inner=True); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
            bm.transform(Matrix.Translation((0, .42, .62)) @ rot('X', -angle) @ Matrix.Translation((0, -.42, 0)))
        p.bms += lid.bms
        if angle:
            p.box(1.16, .7, .05, (0, 0, .6), c='#c98a1c', mat='metal', r=.01, cuts=False); rnd = random.Random(5)
            for i in range(34): coin(p, (rnd.uniform(-.52, .52), rnd.uniform(-.32, .28), .63 + rnd.uniform(0, .13)), .13, (rnd.uniform(-40, 60), rnd.uniform(-40, 40), 0))
            p.ball(.13, (.24, -.12, .8), c='#ff4f86', n=9); p.ball(.11, (-.24, -.14, .78), c='#5ad7ff', n=9); p.lathe([(0, .0), (.1, .1), (0, .24)], (.02, -.2, .74), c='#7dffb0', mat='glow', n=6, sharp=8)
        p.box(.3, .1, .3, (0, -.43, .32), c='gold', mat='metal', r=.05, cuts=False)
        if not angle: p.box(.22, .09, .16, (0, -.44, .56), c='gold', mat='metal', r=.04, cuts=False); p.ball((.055, .04, .055), (0, -.5, .5), c='#5a2a12', n=12); p.box(.05, .05, .13, (0, -.49, .38), c='#5a2a12', mat='paint', r=.01, cuts=False)
        if giant:
            for s in (-1, 1): p.tube([(s * .66, -.1, .3), (s * .8, -.1, .22), (s * .8, .1, .22), (s * .66, .1, .3)], .035, c='gold', mat='metal', n=10)
            for x in (-.62, .62):      # gold caps on the front corners
                for z in (.0, .5): p.box(.2, .2, .15, (x, -.4, z), c='gold', mat='metal', r=.035, cuts=False)
    make(f, yaw=-14)
CHEST = dict(look=(0, .1, .72), tilt=16)
for name, angle in (('shut', 0), ('a', 24), ('b', 50), ('open', 74)):
    sprite('chest-' + name, 210, 220, 1.95, **CHEST)(lambda a=angle: chest(a)); sprite('hoard-' + name, 270, 283, 1.95, **CHEST)(lambda a=angle: chest(a, True)); sprite('giant-' + name, 520, 545, 1.95, **CHEST)(lambda a=angle: chest(a, True, True))
@sprite('giant-lock', 120, 140, 1.2, look=(0, 0, .58), tilt=8)
def _():
    def f(p): p.tube([(-.24, 0, .5), (-.24, 0, .82), (0, 0, 1.04), (.24, 0, .82), (.24, 0, .5)], .065, c='#dfe6ee', mat='metal', n=14); p.slab(.8, .22, .58, (0, 0, .02), rc=.1, c='gold', mat='metal', r=.05, cuts=False); p.lathe([(0, 0), (.13, 0), (.13, .03), (0, .03)], (0, -.12, .36), c='#7a3a10', n=20, rot=(90, 0, 0)); p.box(.08, .05, .2, (0, -.13, .12), c='#7a3a10', mat='paint', r=.01, cuts=False)
    make(f, yaw=-10)
# mounds that things grow out of, one for each sea bed
for bed, (cs, green) in dict(coral=(('#e8cfa8', '#d8a98f', '#f2dfba'), '#e88fa0'), kelp=(('#b8b07a', '#8f9a5e', '#cdc68e'), '#6fae4a'), wreck=(('#d8cba2', '#b3a888', '#e6dcb8'), '#8fa07a'), abyss=(('#6a5a9c', '#54478a', '#8a78bc'), '#67c8d8'), temple=(('#cfd2a8', '#a9b894', '#e0dfc0'), '#7fae5c')).items():
    @sprite('tuft-' + bed, 200, 80, 2.2, look=(0, 0, .2), tilt=9)
    def _(cs=cs, green=green):
        def f(p):
            rnd = random.Random(bed_seed(cs[0])); p.blob((.92, .5, .26), (0, 0, .0), c=cs[0], mat='stone', sub=4, amp=.16, freq=3)
            for i in range(9): a = rnd.uniform(-1, 1); p.blob((rnd.uniform(.07, .17),) * 3, (a * .86, -rnd.uniform(.2, .46), .06 + (1 - a * a) * .12), c=cs[rnd.randrange(3)], mat='stone', sub=3, amp=.14)
            for i in range(14): a = rnd.uniform(-1, 1); p.leaf(rnd.uniform(.16, .34), .05, (a * .84, -.3, .06 + (1 - a * a) * .14), c=green, yaw=rnd.choice((0, 180)) + rnd.uniform(-40, 40), pitch=rnd.uniform(50, 85), droop=30, shape='blade', n=5)
        make(f)
def bed_seed(c): return int(c[1:], 16)
for j, (body, fins) in enumerate((('#ffb63d', '#ff7a4d'), ('#5fd0e8', '#2f8fd0'), ('#f58fc0', '#a565d8'))):
    for k in range(4):
        @sprite(f'fish-{j}-{k}', 84, 56, 2.7, look=(-.1, 0, 0), tilt=6)
        def _(body=body, fins=fins, k=k):
            def f(p):
                bm = p.lathe([(0, -.9), (.16, -.8), (.42, -.2), (.46, .2), (.3, .7), (0, .92)], c=body, n=40, smooth=6, sharp=180, rot=(0, 90, 0), squash=.55); a, b = lib.col(body), lib.col('#fff4dc'); p.paint(bm, lambda q, n, c: soft(b, a, (q.z + .2) * 5)); w = math.sin(k / 4 * TAU)
                fin(p, [(-.78, 0), (-1.3, .42 + w * .08), (-1.12, 0), (-1.3, -.42 + w * .08)], fins, 0, .06); fin(p, [(.15, .4), (-.3, .72), (-.45, .3)], fins, 0, .05); eye(p, (.5, .17, .1), .1); bend(p, swim(k / 4, .2, .2, 2))
            make(f)
@sprite('fx-pillar', 170, 760, 1.9, look=(0, 0, 4.0), tilt=4)
def _():
    def f(p):
        p.box(1.3, 1.1, .4, (0, 0, 0), c='#8fb3a8', mat='stone', r=.06); bm = p.lathe([(.5, 0), (.46, .3), (.45, 3.4), (.42, 6.9)], (0, 0, .4), c='#c6d8cc', mat='stone', n=70, smooth=5)
        for v in bm.verts: a = math.atan2(v.co.y, v.co.x); q = 1 - .09 * abs(math.sin(a * 7)) ** .5; v.co.x *= q; v.co.y *= q
        for z in (1.6, 3.6, 5.6): p.lathe([(.44, 0), (.52, .03), (.52, .2), (.44, .23)], (0, 0, z), c='gold', mat='metal', n=44)
        p.lathe([(.42, 0), (.62, .2), (.62, .32), (0, .32)], (0, 0, 7.2), c='#a9c6bb', mat='stone', n=36); p.box(1.4, 1.1, .3, (0, 0, 7.5), c='#8fb3a8', mat='stone', r=.05); p.lathe([(0, 0), (.2, 0), (.2, .04), (0, .06)], (0, -.52, 7.65), c='#6bffe2', mat='glow', n=24, rot=(90, 0, 0)); p.blob((.4, .3, .18), (-.4, -.4, 7.8), c='moss', mat='leafy', sub=3)
    make(f)
@item('torpedo', (0, 0, 0), 1.5, 110, 8, 'fx-')
def _(p):
    p.lathe([(0, -.55), (.12, -.52), (.16, -.4), (.17, .3), (.1, .52), (0, .58)], c='#ff6a4d', n=28, smooth=3, sharp=180, rot=(0, 90, 0)); p.lathe([(.172, 0), (.18, 0), (.18, .1), (.172, .1)], (.1, 0, 0), c='cream', n=28, rot=(0, 90, 0))
    for a in range(0, 360, 90): bm = p.box(.24, .03, .2, (-.42, 0, .1), c='yellow', mat='paint', r=.01, cuts=False); bm.transform(rot('X', a + 45))
    p.transform(rot('Z', 16))

# ------------------------------------------------------------------ what the sea events and the cards bring
for k in range(4):
    @sprite(f'gold-{k}', 120, 84, 2.75, look=(-.1, 0, 0), tilt=6)
    def _(k=k):
        def f(p):
            bm = p.lathe([(0, -.9), (.16, -.8), (.44, -.2), (.48, .2), (.32, .7), (0, .92)], c='#ffc52e', mat='metal', n=44, smooth=8, sharp=180, rot=(0, 90, 0), squash=.55); w = math.sin(k / 4 * TAU)
            fin(p, [(-.78, 0), (-1.36, .5 + w * .1), (-1.14, 0), (-1.36, -.5 + w * .1)], '#ff9d2e', 0, .06); fin(p, [(.25, .42), (-.1, .8), (-.5, .3)], '#ff9d2e', 0, .05); fin(p, [(.1, -.4), (-.2, -.7), (-.35, -.32)], '#ff9d2e', 0, .05); eye(p, (.5, .2, .1), .12); bend(p, swim(k / 4, .24, .22, 2))
        make(f)
def curvy(points, n=7):
    out = []
    for i in range(len(points)):
        a, b, c, d = (points[(i + j) % len(points)] for j in (-1, 0, 1, 2))
        for q in range(n):
            t = q / n; out.append(tuple(.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3) for m in (0, 1)))
    return out
for k in range(6):
    @sprite(f'whale-{k}', 900, 480, 9.0, look=(-.4, 0, .1), tilt=6)
    def _(k=k):
        def f(p):
            top, low = lib.col('#4f8fc9'), lib.col('#e6f3f6'); bm = p.lathe([(0, -3.1), (.22, -2.9), (.42, -2.1), (.95, -1.0), (1.38, .3), (1.5, 1.5), (1.4, 2.4), (1.14, 3.02), (.78, 3.36), (.4, 3.53), (0, 3.58)], c='#4f8fc9', n=140, smooth=16, sharp=180, rot=(0, 90, 0), squash=.86)
            p.paint(bm, lambda q, n, c: soft(low, soft(top, lib.col('#75b4e0'), (noise.noise(q * 1.1) - .15) * 4), (q.z + .42 - .12 * q.x) * 5 + (.5 * max(0, abs(math.sin(q.z * 11)) - .8) * 5 if q.z < -.62 and q.x > -.6 else 0)))
            w = math.sin(k / 6 * TAU)
            for s in (-1, 1): p.prism(curvy([(0, .3 * s), (.75, .55 * s), (1.5, 1.3 * s), (1.95, 2.0 * s), (1.0, 1.75 * s), (.2, 1.05 * s), (-.25, .3 * s), (-.25, 0), (.25, 0)][::s]), .2, (0, 0, 0), c='#4482bb', mat='paint', r=.06).transform(Matrix.Translation((-2.75, 0, .04)) @ rot('X', 40) @ rot('Y', 10 + 14 * w) @ rot('Z', 180) )
            p.prism(curvy([(0, .1), (.62, -.1), (.35, -.95), (-.45, -1.6), (-.72, -1.3), (-.35, -.55)]), .16, (0, 0, 0), c='#4482bb', mat='paint', r=.06).transform(Matrix.Translation((.85, -1.18, -.62)) @ rot('X', -28 - 14 * w) @ rot('X', 90))
            eye(p, (2.35, 1.14, -.02), .17); p.tube([(3.36, -.5, -.42), (2.9, -.92, -.56), (2.35, -1.16, -.48), (2.02, -1.26, -.3)], .035, c='#2b557f', n=8, mat='paint'); p.ball((.16, .05, .1), (2.2, -1.3, -.34), c='#ff9fb0', n=16)
            for x, y, r in ((.6, -.5, .12), (.85, -.62, .08), (.35, -.68, .09), (2.7, -.3, .08), (2.5, -.45, .1)): p.lathe([(r, 0), (r * .75, r * .8), (r * .4, r * .8), (0, r * .5)], (x, y, 1.1 if x < 2 else .92), c='#f0e2cf', n=14)
            bend(p, swim(k / 6, .2, .12, 1))
        make(f)
for name, k, w, h, wide in (('drone-0', 0, 110, 90, 2.5), ('drone-1', 1, 110, 90, 2.5), ('card-drone', 0, 200, 200, 2.3)):
    @sprite(name, w, h, wide, look=(-.12, 0, .05), tilt=7)
    def _(k=k):
        def f(p):
            p.lathe([(0, -.75), (.3, -.62), (.52, -.1), (.52, .3), (.36, .66), (0, .74)], c='#f3f7fa', n=40, smooth=6, sharp=180, rot=(0, 90, 0)); p.lathe([(.525, 0), (.56, .02), (.56, .16), (.525, .18)], (-.2, 0, 0), c='#28b3a4', n=44, rot=(0, 90, 0)); p.ball((.17, .12, .2), (.42, -.4, .08), c='#14304a', n=24); p.ball((.075, .05, .1), (.45, -.51, .12), c='#7ef0ff', mat='glow', n=16)
            fin(p, [(-.68, 0), (-1.1, .36), (-1.02, 0), (-1.1, -.36)], '#28b3a4', .1 if k else -.1, .07); p.tube([(-.05, 0, .5), (-.05, 0, .82)], .03, c='#dfe6ee', mat='metal', n=8); p.ball(.09, (-.05, 0, .88), c='#ff6f61', mat='glow', n=14)
            for s in (-1, 1): p.tube([(.3, -.3, -.42), (.55, -.42 + s * .05, -.62), (.76, -.42 + s * .13, -.52)], [.05, .045, .02], c='brass', mat='metal', n=8)
        make(f)
@item('gem', (0, 0, .5), 1.35, 96, 4, 'fx-')
def _(p): p.lathe([(0, 0), (.44, .56), (.34, .8), (0, .84)], c='#ff4a3d', mat='glow', n=7, sharp=6); p.lathe([(.452, .54), (.46, .57), (.35, .8), (.33, .8)], c='#ffb35c', mat='glow', n=7, sharp=6)
@item('pearl', (0, 0, .45), 1.35, 80, 4, 'fx-')
def _(p): p.ball(.42, (0, 0, .45), c='#fff2f6', mat='glaze', n=40)
@item('lava', (0, 0, .5), 1.75, 150, 6, 'fx-')
def _(p):
    bm = p.blob((.62, .56, .58), (0, 0, .5), c='#54404a', mat='stone', sub=5, amp=.16, freq=3); hot, dark = lib.col('#ff8a2e'), lib.col('#4c3a46'); p.paint(bm, lambda q, n, c: soft(hot, dark, abs(noise.noise(q * 2.6)) * 9 - .3))
@item('magnet', (0, 0, .62), 1.7, 200, 8, 'card-')
def _(p): p.tube([(-.4, 0, .45), (-.4, 0, .85), (-.28, 0, 1.12), (0, 0, 1.24), (.28, 0, 1.12), (.4, 0, .85), (.4, 0, .45)], .17, c='#ef4b42', mat='paint', n=24); [p.cyl(.172, .28, (x, 0, .16), c='#e9eef4', mat='metal', n=28, b=.02) for x in (-.4, .4)]; [p.tube([(x * 1.0, 0, .02), (x * 1.12, 0, -.1)], [.035, .02], c='#ffd84a', mat='glow', n=8) for x in (-.62, 0, .62)]
@item('swift', (0, 0, .6), 1.7, 200, 8, 'card-')
def _(p): p.prism([(.1, 1.3), (-.42, .56), (-.06, .56), (-.2, -.1), (.46, .76), (.08, .76), (.34, 1.3)], .2, c='#ffd23e', mat='paint', r=.05, rot=(90, 0, 0), at=(0, .1, 0)); [p.tube([(-.72, 0, z), (-.44 - z * .06, 0, z)], [.02, .05], c='#8feaff', mat='glow', n=8) for z in (.25, .55, .85)]
@item('rocket', (0, 0, .6), 1.8, 200, 8, 'card-')
def _(p):
    p.lathe([(0, 1.35), (.12, 1.25), (.28, .9), (.3, .5), (.22, .16), (0, .16)], c='#f6f8fb', n=40, smooth=6, sharp=60); p.lathe([(0, 1.36), (.125, 1.255), (.225, 1.04), (0, 1.04)], c='#ef4b42', n=40, smooth=3); p.lathe([(0, 0), (.13, 0), (.13, .05), (0, .06)], (0, -.27, .74), c='#7ad8ff', mat='glow', n=24, rot=(90, 0, 0)); [p.prism([(.18, .5), (.5, .16), (.5, -.06), (.18, .2)], .07, c='#ef4b42', r=.02, rot=(90, 0, a), at=(0, 0, 0)) for a in (0, 120, 240)]; p.lathe([(0, .14), (.17, .1), (.12, -.12), (0, -.34)], c='#ffb02e', mat='flame', n=24, smooth=3); p.transform(rot('Y', 28))
@item('gambler', (0, 0, .55), 1.7, 200, 14, 'card-')
def _(p):
    for i in range(5): coin(p, (-.18 + .03 * (i % 2), 0, .08 + i * .13), .36, (0, 0, 0))
    for i in range(3): coin(p, (.4 - .03 * (i % 2), -.12, .08 + i * .13), .32, (0, 0, 0))
    p.lathe([(0, 0), (.24, .3), (.18, .44), (0, .46)], (-.16, 0, .78), c='#ff4f86', mat='glow', n=7, sharp=6)
@item('triple', (0, 0, .5), 1.8, 200, 8, 'card-')
def _(p):
    for i, z in enumerate((.12, .5, .88)):
        q = lib.Piece('t'); q.lathe([(0, -.55), (.1, -.5), (.13, -.36), (.13, .3), (.08, .5), (0, .56)], c='#ff6a4d', n=28, smooth=3, sharp=180, rot=(0, 90, 0)); q.lathe([(.132, 0), (.142, 0), (.142, .1), (.132, .1)], (.1, 0, 0), c='cream', n=28, rot=(0, 90, 0)); [q.box(.2, .03, .17, (-.44, 0, .08), c='yellow', mat='paint', r=.01, cuts=False).transform(rot('X', a + 45)) for a in range(0, 360, 90)]; q.transform(Matrix.Translation((.16 if i == 1 else -.04, -.1 * i, z)) @ rot('Y', -12)); p.bms += q.bms; q.bms = []
@item('hunter', (0, 0, .6), 1.7, 200, 6, 'card-')
def _(p):
    for r, y, c in ((.6, 0, '#ef4b42'), (.44, -.03, '#fff6e6'), (.28, -.06, '#ef4b42')): p.lathe([(0, 0), (r, 0), (r, .1), (0, .1)], (0, y, .6), c=c, n=56, rot=(90, 0, 0), sharp=40)
    p.lathe([(0, 0), (.2, .26), (.15, .38), (0, .4)], (0, -.3, .4), c='#7dffb0', mat='glow', n=7, sharp=6)
@item('bubble', (0, 0, .6), 1.7, 200, 6, 'card-')
def _(p): p.ball(.6, (0, 0, .6), c='#c9f4ff', mat='glass', n=56); p.lathe([(.57, 0), (.63, .02), (.63, .07), (.57, .09)], (0, .045, .6), c='#8feaff', mat='glow', n=60, rot=(90, 0, 0)); p.prism([(0, .0), (.27, .2), (.27, .52), (0, .62), (-.27, .52), (-.27, .2)], .12, c='#4a9fe8', mat='paint', r=.04, rot=(90, 0, 0), at=(0, .06, .28)); p.ball((.1, .05, .1), (0, -.1, .66), c='white', n=16)
@item('gills', (0, 0, .62), 1.7, 200, 8, 'card-')
def _(p):
    for s in (-1, 1): p.lathe([(0, 0), (.22, .02), (.25, .1), (.25, .8), (.16, .98), (.08, 1.02), (0, 1.02)], (s * .27, 0, .02), c='#3fb7e8' if s < 0 else '#2f9fd8', n=36, smooth=3, sharp=180); p.lathe([(.252, 0), (.266, 0), (.266, .08), (.252, .08)], (s * .27, 0, .3), c='#ffe08a', mat='metal', n=36); p.cyl(.07, .12, (s * .27, 0, 1.04), c='brass', mat='metal', n=20)
    p.tube([(-.27, 0, 1.18), (0, 0, 1.24), (.27, 0, 1.18)], .05, c='brass', mat='metal', n=12)
@item('combo', (0, 0, .6), 1.7, 200, 6, 'card-')
def _(p): p.lathe([(0, 0), (.32, .06), (.44, .32), (.34, .68), (.14, 1.0), (0, 1.3)], c='#ff7a2e', mat='paint', n=48, smooth=7, squash=.6, sharp=180); [p.lathe([(0, 0), (.14, .1), (.17, .28), (0, .72)], (s * .36, 0, .16), c='#ff9d3a', mat='paint', n=28, smooth=5, sharp=180, rot=(0, s * 12, 0)) for s in (-1, 1)]; p.lathe([(0, 0), (.2, .08), (.25, .26), (0, .74)], (0, -.18, .04), c='#ffe25a', mat='flame', n=32, smooth=5, sharp=180, squash=.6)
@item('lucky', (0, 0, .6), 1.7, 200, 6, 'card-')
def _(p): p.prism([(math.sin(i * math.pi / 5) * (.66 if i % 2 == 0 else .31), .6 + math.cos(i * math.pi / 5) * (.66 if i % 2 == 0 else .31)) for i in range(10)], .24, c='#ffcf3a', mat='metal', r=.07, rot=(90, 0, 0), at=(0, .12, 0)); [p.ball((.05, .03, .08), (s * .15, -.14, .68), c='#6b3a10', n=14) for s in (-1, 1)]; p.tube([(-.12, -.14, .5), (0, -.15, .44), (.12, -.14, .5)], .025, c='#6b3a10', mat='paint', n=8)
@item('ghost', (0, 0, .62), 1.7, 200, 6, 'card-')
def _(p):
    bm = p.lathe([(0, 1.2), (.26, 1.12), (.44, .86), (.48, .5), (.54, .06), (.44, .1), (0, .16)], c='#dff3ff', n=70, smooth=8, sharp=180)
    for v in bm.verts:
        if v.co.z < .45: v.co.z += .09 * math.sin(math.atan2(v.co.y, v.co.x) * 6) * (.45 - v.co.z) / .4
    [p.ball((.07, .04, .11), (s * .15, -.41, .82), c='#24365c', n=16) for s in (-1, 1)]; p.ball((.05, .03, .06), (0, -.46, .6), c='#24365c', n=14); [p.ball((.08, .02, .045), (s * .27, -.38, .68), c='#ffb3c6', n=12) for s in (-1, 1)]

# ------------------------------------------------------------------ what pupils fire at one another, and what they buy against it
@item('harpoon', (0, 0, 0), 1.7, 150, 6, 'arm-')
def _(p):
    p.tube([(-.62, 0, 0), (.4, 0, 0)], .06, c='#e3e9ef', mat='metal', n=16, smooth=0); p.lathe([(0, .36), (.17, .3), (.09, .52), (0, .82)], c='#ffcf4a', mat='metal', n=20, rot=(0, 90, 0), sharp=30); [p.prism([(.42, .08), (.14, .32), (.26, .08)], .05, c='#ffcf4a', mat='metal', r=.01, rot=(90 + a, 0, 0), at=(0, .025 if a == 0 else -.025, 0)) for a in (0, 180)]; p.lathe([(.05, 0), (.1, .02), (.1, .12), (.05, .14)], (-.62, 0, 0), c='#ef4b42', n=20, rot=(0, 90, 0)); p.tube([(-.6, 0, 0), (-.72, 0, .14), (-.62, 0, .22), (-.52, 0, .12)], .022, c='rope', mat='rope', n=8)
@item('missile', (0, 0, 0), 1.7, 150, 6, 'arm-')
def _(p):
    p.lathe([(0, -.6), (.16, -.56), (.24, -.36), (.25, .2), (.16, .56), (0, .72)], c='#8d5be0', n=40, smooth=5, sharp=180, rot=(0, 90, 0)); p.lathe([(.252, 0), (.262, 0), (.262, .1), (.252, .1)], (-.18, 0, 0), c='#ffe08a', n=40, rot=(0, 90, 0)); eye(p, (.32, .2, .08), .1); p.tube([(.5, -.16, -.08), (.42, -.21, -.12), (.32, -.23, -.1)], .02, c='#3a1b66', n=8, mat='paint')
    for a in (45, 135, 225, 315): p.box(.28, .045, .24, (-.52, 0, .14), c='#ffb52e', mat='paint', r=.015, cuts=False).transform(rot('X', a))
@item('ink', (0, 0, .1), 1.5, 150, 6, 'arm-')
def _(p):
    p.ball(.5, (0, 0, 0), c='#2b2350', mat='glaze', n=48); p.lathe([(.12, 0), (.17, .02), (.17, .14), (.1, .16)], (0, 0, .46), c='brass', mat='metal', n=24); p.tube([(0, 0, .6), (.08, 0, .74), (.2, 0, .78)], .03, c='rope', mat='rope', n=8); p.ball(.07, (.23, 0, .79), c='#ffd84a', mat='flame', n=14); p.lathe([(0, 0), (.13, .07), (.15, .17), (0, .4)], (0, -.47, -.16), c='#8f7bff', mat='glow', n=26, smooth=4, squash=.4)
@item('net', (0, 0, 0), 1.7, 170, 6, 'arm-')
def _(p):
    R = .64
    for k in range(4): a = math.radians(k * 45); p.tube([(math.cos(a) * R * t, -.24 * (1 - t * t), math.sin(a) * R * t) for t in (-1, -.6, -.2, .2, .6, 1)], .024, c='#fff0c4', mat='rope', n=8)
    for r in (.24, .45, .64): p.tube([(math.cos(i / 16 * TAU) * r, -.24 * (1 - (r / R) ** 2), math.sin(i / 16 * TAU) * r) for i in range(17)], .024, c='#fff0c4', mat='rope', n=8)
    for k in range(8): a = math.radians(k * 45); p.ball(.075, (math.cos(a) * R, 0, math.sin(a) * R), c='#ef4b42', n=16)
@item('decoy', (0, 0, .02), 1.6, 150, 6, 'arm-')
def _(p):
    p.lathe([(0, -.55), (.24, -.44), (.36, -.05), (.33, .32), (0, .55)], c='#ffc24a', n=40, smooth=6, sharp=180, rot=(0, 90, 0)); p.lathe([(.2, 0), (.27, .03), (.27, .1), (.2, .12)], (.12, 0, .28), c='brass', mat='metal', n=26); p.ball((.21, .21, .2), (.12, 0, .42), c='#dff6ff', mat='glaze', n=30); [p.prism([(-.38, .1), (-.66, .4), (-.72, .16)], .06, c='#ef4b42', r=.02, rot=(90, 0, 0), at=(0, .03, 0)).transform(rot('X', a)) for a in (0, 180)]; p.tube([(-.12, -.36, .1), (.02, -.4, .1), (.02, -.4, -.02), (-.05, -.39, -.06)], .03, c='white', n=8, mat='paint'); p.ball(.035, (-.05, -.4, -.17), c='white', n=10)
@item('mirror', (0, 0, .02), 1.6, 150, 6, 'arm-')
def _(p):
    p.prism([(0, -.66), (.42, -.32), (.52, .34), (.3, .46), (0, .62), (-.3, .46), (-.52, .34), (-.42, -.32)], .12, c='gold', mat='metal', r=.05, rot=(90, 0, 0), at=(0, .06, 0)); p.prism([(0, -.52), (.32, -.25), (.4, .27), (.22, .36), (0, .48), (-.22, .36), (-.4, .27), (-.32, -.25)], .08, c='#bfefff', mat='glaze', r=.02, rot=(90, 0, 0), at=(0, -.02, 0)); p.prism([(-.24, -.1), (.12, .32), (.22, .32), (-.2, -.2)], .02, c='white', mat='glow', rot=(90, 0, 0), at=(0, -.1, 0))
@item('battery', (0, 0, .5), 1.6, 150, 8, 'arm-')
def _(p):
    p.lathe([(0, 0), (.36, 0), (.36, .86), (0, .86)], c='#2f9f6b', n=44, sharp=40); p.lathe([(.362, 0), (.375, 0), (.375, .14), (.362, .14)], (0, 0, .72), c='#ffe08a', mat='metal', n=44); p.cyl(.13, .13, (0, 0, .86), c='#e3e9ef', mat='metal', n=28, b=.02); p.prism([(.06, .3), (-.2, -.03), (-.02, -.03), (-.08, -.32), (.2, .06), (.02, .06), (.12, .3)], .05, c='#ffe25a', mat='glow', rot=(90, 0, 0), at=(0, -.36, .4))

# ------------------------------------------------------------------ sea bed: five kinds of rock, the same five shapes in each
BEDS = dict(coral=('#b08f9c', ('#f2a07f', '#f4c67a', '#e27a9b', '#c9b48f')), kelp=('#7d8a6a', ('#7fae4c', '#a4c85a', '#5b8f45', '#93a862')), wreck=('#7c8794', ('#cdbf98', '#b7ab8c', '#8f9f8c', '#ddcfa6')),
            abyss=('#5a5480', ('#8a62c8', '#6a7de0', '#4f4a86', '#a56fd6')), temple=('#7aa89e', ('#8fc27a', '#b9cf8a', '#cdb878', '#6fa886')))
SHAPES = dict(wall=(460, 640, 4.0, lambda p, c, t, n: (rough(p, (1.35, .95, 1.9), (.0, 0, -.55), c, 6, .2, .85, n, t), rough(p, (1.05, .8, 1.2), (.25, .1, 1.35), c, 5, .2, 1.1, n + 5, t), rough(p, (.8, .7, .75), (-.85, -.35, -1.5), c, 5, .2, 1.4, n + 9, t))),
              ledge=(660, 320, 5.6, lambda p, c, t, n: (rough(p, (2.25, 1.0, .78), (0, 0, -.12), c, 6, .17, .95, n, t, flat_top=.42), rough(p, (1.0, .8, .62), (-.9, -.2, -.5), c, 5, .2, 1.3, n + 4, t), rough(p, (.8, .7, .5), (1.1, -.1, -.42), c, 5, .2, 1.4, n + 7, t))),
              shelf=(440, 270, 3.8, lambda p, c, t, n: (rough(p, (1.55, .9, .62), (0, 0, 0), c, 6, .18, 1.1, n, t, flat_top=.36), rough(p, (.7, .6, .45), (.5, -.2, -.45), c, 5, .2, 1.5, n + 3, t))),
              boulder=(330, 300, 2.8, lambda p, c, t, n: (rough(p, (1.1, .85, .92), (0, 0, 0), c, 6, .2, 1.2, n, t), rough(p, (.5, .45, .4), (.75, -.4, -.6), c, 5, .2, 1.8, n + 6, t))),
              floor=(1180, 340, 9.83, lambda p, c, t, n: [rough(p, (1.6, 1.1, .8 + .18 * math.sin(i * 2.3 + n)), (-3.1 + i * 1.24, .15 * (i % 2), -.35), c, 6, .17, .95, n + i * 3, t, flat_top=.5) for i in range(6)]))
for i, (bed, (stone, tops)) in enumerate(BEDS.items()):
    for j, (shape, (w, h, wide, fn)) in enumerate(SHAPES.items()): sprite(f'rock-{bed}-{shape}', w, h, wide, tilt=10, fill=1.5)(lambda fn=fn, c=stone, t=tops, n=i * 11 + j * 2 + 1: make(lambda p: fn(p, c, t, n)))

def decor(name, w, h, wide, look=(0, 0, .8), tilt=9, **k):
    def deco(fn): sprite('decor-' + name, w, h, wide, look=look, tilt=tilt, **k)(lambda: make(fn)); return fn
    return deco
def branches(p, at, d, L, r, c, tip, depth, seed):
    rnd = random.Random(seed)
    def grow(a, v, L, r, k):
        b = a + v * L; p.tube([tuple(a), tuple((a + b) / 2 + Vector((rnd.uniform(-.05, .05), rnd.uniform(-.05, .05), .02))), tuple(b)], [r, r * .88, r * .74], c=c, mat='paint', n=10)
        if k == 0: p.ball(r * .95, tuple(b), c=tip, n=12); return
        for s in range(rnd.choice((2, 2, 3))): grow(b, (v + Vector((rnd.uniform(-.75, .75), rnd.uniform(-.5, .3), rnd.uniform(-.05, .5)))).normalized(), L * rnd.uniform(.62, .86), r * .72, k - 1)
    grow(Vector(at), Vector(d), L, r, depth)
@decor('branch', 210, 210, 2.3)
def _(p): [branches(p, (x, 0, 0), (x * .7, 0, 1), .5, .13, '#ff6f7d', '#ffd0c4', 2, i + 3) for i, x in enumerate((-.35, .05, .4))]
@decor('stag', 210, 210, 2.3)
def _(p): [branches(p, (x, 0, 0), (x * .7, 0, 1), .46, .11, '#ffb23f', '#fff0b8', 3, i + 13) for i, x in enumerate((-.3, .25))]
@decor('fan', 230, 220, 2.4)
def _(p):
    p.tube([(0, 0, 0), (0, 0, .4)], .08, c='#8d4fc4', mat='paint', n=10)
    for i in range(13): a = math.radians(-75 + i * 12.5); p.tube([(math.sin(a) * .25 * t, .02 * math.sin(i), .3 + math.cos(a) * .25 * t + math.sin(t * 2 + i) * .012) for t in range(1, 6)], [.05, .042, .034, .026, .014], c='#b26be6' if i % 2 else '#c98af2', mat='paint', n=8)
    for r in (.45, .72, .98, 1.16): p.tube([(math.sin(math.radians(a)) * r, 0, .3 + math.cos(math.radians(a)) * r) for a in range(-76, 77, 12)], .022, c='#a45ddd', mat='paint', n=6)
@decor('brain', 190, 150, 2.1, (0, 0, .42))
def _(p):
    bm = p.lathe([(0, .85), (.4, .78), (.74, .5), (.82, .2), (.7, 0), (0, 0)], c='#f5d25f', n=200, smooth=26, sharp=180); d, y = lib.col('#c98f35'), lib.col('#f8d968')
    for v in bm.verts: v.co *= 1 + .03 * min(1, abs(math.sin(v.co.x * 9 + 2.2 * noise.noise(v.co * 4)) + math.sin(v.co.z * 9 + v.co.y * 7)))
    p.paint(bm, lambda q, n, c: soft(d, y, abs(math.sin(q.x * 9 + 2.2 * noise.noise(q * 4)) + math.sin(q.z * 9 + q.y * 7)) * 1.5 - .15))
@decor('sponge', 180, 210, 2.0)
def _(p):
    for x, y, h, r, c in ((-.45, 0, .9, .2, '#ff9b54'), (0, .1, 1.35, .24, '#ffb070'), (.42, -.05, 1.05, .21, '#ff8a4a'), (.15, -.3, .6, .17, '#ffa45f')): p.lathe([(r * .8, 0), (r, h * .5), (r * 1.15, h), (r * .8, h), (r * .6, h * .7), (0, h * .7)], (x, y, 0), c=c, n=26, smooth=4)
@decor('anemone', 180, 150, 1.9, (0, 0, .5))
def _(p):
    p.cyl(.42, .35, r2=.5, c='#d9578c', n=26)
    for i in range(44): a = i * 2.39996; r = .07 * math.sqrt(i); L = .62 - r * .3; p.tube([(math.cos(a) * r, math.sin(a) * r, .3), (math.cos(a) * r * 1.35, math.sin(a) * r * 1.35, .3 + L * .6), (math.cos(a) * (r * 1.7 + .08), math.sin(a) * (r * 1.7 + .08), .3 + L)], [.045, .042, .035], c='#ff9ec4' if i % 3 else '#ffd0e0', mat='paint', n=7); p.ball(.05, (math.cos(a) * (r * 1.7 + .08), math.sin(a) * (r * 1.7 + .08), .3 + L), c='#fff0a8', n=8)
@decor('kelp', 170, 560, 1.75, (0, 0, 2.75))
def _(p):
    for x, y, H, s in ((-.2, 0, 5.3, 1), (.25, .1, 4.3, 2), (.0, -.1, 3.4, 3)):
        path = [(x + math.sin(i * .8 + s) * .11, y, i * H / 14) for i in range(15)]; p.tube(path, [.045] * 12 + [.035, .025, .012], c='#5e7a2c', mat='paint', n=8)
        for i in range(1, 15): X, Y, Z = path[i]; p.leaf(.62 - i * .012, .19, (X, Y, Z), c='#8fb43c' if (i + s) % 3 else '#6f9a34', yaw=(12 if i % 2 else 168) + random.uniform(-25, 25), pitch=48, droop=50, n=7); p.ball(.055, (X, Y - .03, Z), c='#c2d160', n=8)
@decor('grass', 190, 170, 2.0, (0, 0, .75))
def _(p):
    for i in range(34): p.leaf(random.uniform(.8, 1.4), .1, (random.uniform(-.7, .7), random.uniform(-.2, .2), 0), c=random.choice(('#6fae4a', '#93c95a', '#4f8f42')), yaw=random.choice((0, 180)) + random.uniform(-40, 40), pitch=random.uniform(66, 88), droop=random.uniform(10, 40), shape='blade', n=7)
@decor('bow', 680, 500, 7.2, (.1, 0, 2.2), 8)
def _(p):      # the front half of a sunken galleon
    for j in range(8):
        z = j * .36; r = 1.0 + j * .1; pts = [(-3.0, -.9 - j * .03, z + .1 * j * .1), (-1.2, -1.0 - j * .04, z - .02), (.6, -.9 - j * .03, z + .05), (1.9, -.5, z + .22), (2.5 + j * .09, 0, z + .42)]
        if j == 3: pts = pts[1:]
        for s in (1, -1): 
            path = lib.spline([(x, y * s + .1, zz) for x, y, zz in pts], 6)
            for a, b in zip(path, path[1:]): d = Vector(b) - Vector(a); bm = p.box(d.length + .02, .1, .34, (0, 0, 0), c='#7a5a42' if j % 2 else '#8d6a4c', r=.02, cuts=False, jitter=.12); bm.transform(Matrix.Translation((Vector(a) + Vector(b)) / 2) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4())
    p.box(4.2, 1.9, .12, (-.8, .1, 2.5), c='#9a7a58', r=.02); p.tube([(1.9, .1, 2.6), (3.1, .1, 3.3)], [.13, .07], c='#6e4e38', n=10, smooth=0); p.tube([(-1.2, .1, 2.5), (-1.55, .1, 4.4)], [.15, .11], c='#6e4e38', n=12, smooth=0); p.tube([(-2.3, .1, 3.7), (-.5, .1, 4.05)], .06, c='#6e4e38', n=8, smooth=0)
    for x in (-2.3, -1.1, .1): p.box(.42, .1, .42, (x, -1.18, 1.35), c='#1d1a22', mat='paint', r=.03, cuts=False); p.box(.52, .06, .52, (x, -1.14, 1.3), c='#b48a5a', r=.02, cuts=False); p.cyl(.12, .5, (x, -1.0, 1.55), c='greyd', mat='metal', n=16, rot=(98, 0, 0), b=.03)
    for x, z in ((-2.6, 2.6), (-.2, 2.62), (1.6, 2.7), (.8, .3)): p.blob((.3, .25, .16), (x, -.7, z), c='moss', mat='leafy')
@decor('mast', 260, 470, 3.0, (0, 0, 2.65))
def _(p):
    p.tube([(0, 0, 0), (.25, 0, 5.2)], [.16, .1], c='#7a5a42', n=14, smooth=0); p.tube([(-1.1, 0, 3.6), (1.35, 0, 4.0)], .07, c='#6e4e38', n=10, smooth=0); bm = p.prism([(-.95, 3.62), (1.2, 3.96), (1.0, 2.4), (.62, 2.0), (.2, 2.4), (-.2, 1.7), (-.62, 2.3), (-1.0, 2.2)], .05, c='#d8c9a4', mat='cloth', rot=(90, 0, 0), at=(0, -.08, 0)); p.lathe([(.2, 0), (.42, .05), (.46, .5), (.4, .5), (.36, .1), (0, .08)], (.2, 0, 4.4), c='#8d6a4c', mat='wood', n=20)
    for s in (-1, 1): p.tube([(s * 1.0, 0, .1), (.2, 0, 4.4)], .025, c='rope', mat='rope', n=6, smooth=0)
@decor('cannon', 220, 140, 2.3, (0, 0, .5))
def _(p):
    p.lathe([(0, -.05), (.26, 0), (.28, .3), (.2, .9), (.18, 1.35), (.25, 1.42), (.25, 1.52), (.14, 1.52), (.13, 1.2), (0, 1.2)], (-.75, 0, .5), c='#4b5560', mat='metal', n=28, rot=(0, 78, 0)); p.box(1.0, .5, .24, (-.3, 0, .16), c='walnut', r=.04)
    for x in (-.65, .1): p.cyl(.2, .1, (x, -.27, .2), c='oakd', n=20, rot=(90, 0, 0))
@decor('barrel', 130, 150, 1.35, (0, 0, .5))
def _(p):
    p.lathe([(0, 0), (.36, 0), (.45, .5), (.36, 1.0), (0, 1.0)], c='#9a6a42', mat='wood', n=24, smooth=3)
    for z, r in ((.12, .405), (.86, .405), (.38, .45), (.62, .45)): p.lathe([(r - .02, 0), (r + .012, 0), (r + .012, .07), (r - .02, .07)], (0, 0, z), c='#6b5d4a', mat='metal', n=28)
@decor('crystal', 200, 210, 2.2)
def _(p):
    for i, (x, h, r, a) in enumerate(((0, 1.45, .24, 0), (-.38, 1.0, .19, -20), (.4, 1.1, .2, 18), (-.66, .6, .14, -36), (.7, .66, .15, 34), (.16, .72, .16, 8))): p.lathe([(r * .7, 0), (r, h * .7), (0, h)], (x, -.12 * (i % 3), 0), c=('#7de8ff', '#a58bff', '#6fb8ff')[i % 3], mat='glow', n=6, rot=(0, a, 0), sharp=8)
@decor('vent', 230, 260, 2.5, (0, 0, 1.0))
def _(p):
    for x, h, r in ((0, 1.7, .5), (-.65, 1.05, .36), (.62, .9, .34)):
        bm = p.lathe([(r * 1.5, 0), (r * 1.1, h * .3), (r * .75, h * .7), (r * .66, h), (r * .42, h), (r * .36, h * .8), (0, h * .8)], (x, 0, 0), c='#5b4f68', mat='stone', n=30, smooth=5, sharp=180)
        for v in bm.verts: v.co *= 1 + noise.noise(v.co * 5) * .09
        p.cyl(r * .5, .04, (x, 0, h * .9), c='#ff8a3c', mat='flame', n=16, b=.005)
    for i, (x, h) in enumerate(((-.95, .34), (-.72, .5), (-.5, .3), (.28, .3), (.5, .46), (.76, .58), (.98, .34))):
        p.tube([(x, -.5, 0), (x + .04, -.54, h * .6), (x + .02 * (i % 3), -.56, h)], [.075, .065, .07], c='#d9b8c8', n=12, mat='paint'); [p.leaf(.2, .09, (x + .02 * (i % 3), -.56, h), c='#ff7a8c' if j % 2 else '#ffa0a8', yaw=j * 51, pitch=62, droop=60, shape='petal', n=5, mat='paint') for j in range(7)]
@decor('shroom', 190, 200, 2.1)
def _(p):
    for x, h, r in ((0, 1.1, .5), (-.55, .7, .34), (.55, .8, .37)): p.tube([(x, 0, 0), (x * 1.05, 0, h)], [.1, .075], c='#d9d2ff', n=12, mat='paint'); p.lathe([(0, .34), (r * .6, .28), (r, .04), (r * .9, 0), (0, .06)], (x * 1.05, 0, h - .05), c='#67e8d8', mat='glow', n=30, smooth=3)
@decor('column', 170, 440, 1.9, (0, 0, 2.3))
def _(p):
    p.box(1.2, 1.2, .3, (0, 0, 0), c='#c9d8c6', mat='stone', r=.05); n = 14
    prof = [(.45, 0), (.42, .2), (.4, 2.0), (.38, 3.6)]
    bm = p.lathe(prof, (0, 0, .3), c='#d8e4d2', mat='stone', n=56, smooth=4)
    for v in bm.verts: a = math.atan2(v.co.y, v.co.x); k = 1 - .09 * abs(math.sin(a * 7)) ** .5; v.co.x *= k; v.co.y *= k
    p.lathe([(.38, 0), (.6, .2), (.6, .3), (0, .3)], (0, 0, 3.9), c='#c9d8c6', mat='stone', n=30); p.box(1.3, 1.2, .24, (0, 0, 4.18), c='#d8e4d2', mat='stone', r=.04); p.blob((.4, .4, .2), (-.4, -.35, 4.4), c='moss', mat='leafy'); p.blob((.3, .3, .14), (.4, -.5, .3), c='moss', mat='leafy')
@decor('ruin', 280, 260, 3.2, (.3, 0, 1.2))
def _(p):
    p.box(1.2, 1.2, .3, (0, 0, 0), c='#c9d8c6', mat='stone', r=.05); bm = p.lathe([(.45, 0), (.42, .2), (.4, 1.6), (0, 1.75)], (0, 0, .3), c='#d8e4d2', mat='stone', n=56, smooth=3)
    for v in bm.verts:
        a = math.atan2(v.co.y, v.co.x); k = 1 - .09 * abs(math.sin(a * 7)) ** .5; v.co.x *= k; v.co.y *= k
        if v.co.z > 1.7: v.co.z += noise.noise(v.co * 4) * .3
    p.lathe([(0, 0), (.4, 0), (.4, .7), (0, .7)], (.65, -.5, .36), c='#d8e4d2', mat='stone', n=30, rot=(0, 90, 20)); p.blob((.3, .3, .16), (-.3, -.5, .3), c='moss', mat='leafy')
@decor('statue', 300, 420, 3.2, (0, 0, 2.15))
def _(p):      # the sea god, half buried
    c, d = '#a9c9bd', '#7ea598'; p.box(2.0, 1.3, .5, (0, 0, 0), c=d, mat='stone', r=.06); p.lathe([(.8, 0), (.62, .8), (.5, 1.4), (.72, 2.0), (.4, 2.4), (0, 2.45)], (0, 0, .5), c=c, mat='stone', n=36, smooth=4, squash=.75); p.ball((.42, .38, .5), (0, -.02, 3.25), c=c, mat='stone', n=30)
    for i in range(7): x = -.3 + i * .1; p.tube([(x, -.32, 3.1), (x * 1.3, -.46, 2.7), (x * .8, -.42, 2.25 - .1 * (3 - abs(i - 3)))], [.08, .09, .03], c=d, mat='stone', n=10)
    for s in (-1, 1): p.tube([(s * .62, 0, 2.35), (s * 1.0, -.1, 1.8), (s * .95, -.35, 1.9 if s > 0 else 1.2)], [.2, .17, .13], c=c, mat='stone', n=14); p.ball((.07, .04, .05), (s * .15, -.38, 3.34), c='#6bffe2', mat='glow', n=10)
    p.tube([(1.0, -.42, .5), (1.0, -.42, 3.5)], .06, c='gold', mat='metal', n=10, smooth=0)
    for x in (.76, 1.0, 1.24): p.cyl(.05, .5, (x, -.42, 3.5), r2=.01, c='gold', mat='metal', n=8)
    p.box(.56, .08, .08, (1.0, -.42, 3.46), c='gold', mat='metal', r=.02, cuts=False)
    for i in range(5): p.cyl(.05, .24, (-.28 + i * .14, 0, 3.62), r2=.01, c='gold', mat='metal', n=8)
@decor('urn', 130, 160, 1.4, (0, 0, .58))
def _(p):
    bm = p.lathe([(0, 0), (.2, 0), (.24, .06), (.44, .55), (.36, .85), (.18, 1.0), (.26, 1.12), (.2, 1.12), (0, 1.0)], c='#d08a54', n=50, smooth=5, sharp=180); k = lib.col('#6b3a24'); p.paint(bm, lambda q, n, c: k if .5 < q.z < .56 or .72 < q.z < .76 or (.58 < q.z < .7 and math.sin(math.atan2(q.y, q.x) * 9) > 0) else None)
    for s in (-1, 1): p.tube([(s * .36, 0, .82), (s * .52, 0, .98), (s * .22, 0, 1.06)], .04, c='#d08a54', n=8, mat='paint')

def ship(p, main, keel, roof, star):      # a mother ship in its team's colour, seen from the side, floating at z = 0
    hull = [(-3.6, .9), (-3.2, -.55), (2.7, -.65), (3.5, .2), (4.05, 1.25)]; pts = lib.spline(hull, 6)
    for s in (0,):
        body = p.prism([(x, z) for x, z in pts] + [(-3.6, 1.0)], 1.9, c='#f4efe2', mat='paint', rot=(90, 0, 0), at=(0, .95, 0), r=.12, seg=3); red, blue = lib.col(keel), lib.col(main); bmesh.ops.bisect_plane(body, geom=body.verts[:] + body.edges[:] + body.faces[:], plane_co=(0, 0, .02), plane_no=(0, 0, 1)); bmesh.ops.bisect_plane(body, geom=body.verts[:] + body.edges[:] + body.faces[:], plane_co=(0, 0, .62), plane_no=(0, 0, 1)); p.paint(body, lambda q, n, c: red if q.z < .02 else blue if q.z < .62 else None, hard=True)
    p.box(6.9, 1.7, .1, (.05, 0, 1.0), c='#c99a62', r=.02); p.box(2.1, 1.35, 1.0, (1.55, 0, 1.08), c='white', mat='paint', r=.14, seg=3, cuts=False); p.box(1.5, 1.2, .85, (1.75, 0, 2.06), c='white', mat='paint', r=.14, seg=3, cuts=False); p.box(1.8, 1.4, .12, (1.75, 0, 2.9), c=roof, mat='paint', r=.05, cuts=False)
    for i in range(3): p.box(.36, .06, .42, (1.25 + i * .48, -.6, 2.3), c='#8fdcff', mat='glow', r=.05, cuts=False)
    for i in range(3): p.lathe([(.12, 0), (.19, 0), (.19, .06), (.12, .06)], (.9 + i * .62, -.67, 1.6), c='brass', mat='metal', n=24, rot=(90, 0, 0)); p.cyl(.13, .03, (.9 + i * .62, -.67, 1.6), c='#8fdcff', mat='glow', n=20, rot=(90, 0, 0), b=.004)
    p.cyl(.24, .8, (.9, .1, 2.05), c=main, mat='paint', n=24); p.lathe([(.25, 0), (.27, 0), (.27, .16), (.25, .16)], (.9, .1, 2.5), c='white', n=24)
    p.box(.5, .5, .9, (-1.75, 0, 1.08), c='#f7cb4d', mat='paint', r=.08, cuts=False); p.tube([(-1.75, -.1, 1.9), (-2.6, -.1, 3.6), (-3.6, -.1, 3.9)], [.13, .11, .08], c='#f7cb4d', mat='paint', n=12, smooth=0); p.tube([(-3.55, -.1, 3.85), (-3.55, -.1, 2.4)], .03, c='greyd', mat='metal', n=6, smooth=0); p.tube([(-3.55, -.1, 2.4), (-3.42, -.1, 2.2), (-3.6, -.1, 2.06), (-3.7, -.1, 2.2)], .05, c='greyd', mat='metal', n=8)
    for x in [-3.4 + i * .55 for i in range(5)] + [3.0, 3.5]: p.cyl(.03, .42, (x, -.82, 1.06), c='white', mat='paint', n=8)
    p.tube([(-3.4, -.82, 1.45), (-1.2, -.82, 1.45)], .025, c='white', mat='paint', n=6, smooth=0)
    p.tube([(1.75, 0, 2.95), (1.75, 0, 4.75)], .055, c='greyd', mat='metal', n=8, smooth=0); p.ball((.09, .09, .09), (1.75, 0, 4.78), c='brass', mat='metal', n=14); p.prism([(0, 0), (.75, .1), (1.55, -.02), (1.32, .5), (1.55, 1.0), (.75, 1.12), (0, 1.02)], .05, (1.78, .02, 3.6), c=main, mat='cloth', rot=(90, 0, 0))
    if star: p.prism([(math.sin(k * math.pi / 5) * (.33 if k % 2 == 0 else .14), math.cos(k * math.pi / 5) * (.33 if k % 2 == 0 else .14)) for k in range(10)], .05, (2.42, -.03, 4.14), c='white', rot=(90, 0, 0))
    else: p.lathe([(.17, -.03), (.31, -.03), (.31, .03), (.17, .03), (.17, -.03)], (2.42, -.03, 4.14), c='white', n=30, rot=(90, 0, 0))
    for x in (-.6, -1.0): p.box(.55, .6, .42, (x, .1 + x * .2, 1.08), c='#b98350', r=.03)
    p.lathe([(.14, -.05), (.26, -.05), (.26, .05), (.14, .05)], (-2.6, -.93, .8), c='#ff7a4a', mat='paint', n=26, rot=(90, 0, 0))
for _name, _look in (('red', ('#e04a3a', '#a82c2c', '#f0933c', True)), ('blue', ('#2f7be0', '#1c3a72', '#f7cb4d', False))): decor('ship-' + _name, 760, 540, 8.6, (.1, 0, 2.15), 6)(lambda p, look=_look: ship(p, *look))
for i, blobs in enumerate((((-1.4, 0, .5), (-.6, .2, .8), (.4, .3, .95), (1.3, .1, .6)), ((-.9, 0, .5), (0, .2, .75), (.9, 0, .5)))):
    sprite(f'decor-cloud{i}', 420, 210, 5.0, look=(0, 0, .72), tilt=2, world='#eaf4ff', strength=1.1, key=.6)(lambda b=blobs: make(lambda p: [p.ball((r * 1.25, r * .9, r), (x, 0, r * .55 + z * .4), c='white', mat='plush', n=30) for x, z, r in b]))

# ------------------------------------------------------------------ tools and upgrades
UI = dict(prefix='ui-', size=150, tilt=14)
@item('tank', (0, 0, .5), 1.4, **UI)
def _(p):
    for x, c in ((-.2, '#ffb43e'), (.2, '#ff8a3c')): p.lathe([(0, 0), (.17, .02), (.2, .1), (.2, .72), (.12, .88), (0, .9)], (x, 0, 0), c=c, n=28, smooth=2, sharp=180); p.cyl(.06, .12, (x, 0, .88), c='brass', mat='metal', n=14)
    p.box(.86, .44, .1, (0, 0, .3), c='#3b4a63', mat='cloth', r=.04, cuts=False); p.tube([(-.2, 0, 1.0), (0, -.02, 1.12), (.2, 0, 1.0)], .035, c='#3b4a63', mat='paint', n=8)
@item('engine', (0, 0, .5), 1.4, **UI)
def _(p):
    p.lathe([(.46, -.1), (.54, -.08), (.54, .08), (.46, .1), (.46, -.1)], (0, 0, .5), c='brass', mat='metal', n=40, rot=(90, 0, 0)); p.lathe([(0, -.16), (.13, -.12), (.14, .1), (0, .12)], (0, 0, .5), c='coral', n=24, rot=(90, 0, 0))
    for k in range(4): bm = p.slab(.2, .36, .05, (0, 0, 0), rc=.09, c='#ffe7a6', mat='metal', r=.015, cuts=False, jitter=0); bm.transform(Matrix.Translation((0, 0, .5)) @ rot('Y', k * 90 + 20) @ Matrix.Translation((0, 0, .26)) @ rot('Z', 30) @ rot('X', 90))
@item('hull', (0, 0, .5), 1.4, **UI)
def _(p):
    for k, c, t in ((1, 'brass', 0), (.82, '#4a8fe8', -.08)): p.prism([(-.44 * k, .36 * k), (0, .5 * k), (.44 * k, .36 * k), (.4 * k, -.12 * k), (0, -.52 * k), (-.4 * k, -.12 * k)], .12, (0, t, .52), c=c, mat='metal' if t == 0 else 'paint', rot=(90, 0, 0), r=.04, seg=3)
    for x, z in ((-.33, .82), (.33, .82), (0, .13), (-.3, .44), (.3, .44)): p.ball(.045, (x, -.14, z), c='#fff3dc', mat='metal', n=10)
@item('hold', (0, 0, .5), 1.5, **UI)
def _(p):
    p.box(.86, .62, .6, (0, 0, .02), c='#b98350', r=.03, cuts=False)
    for z in (.04, .42): p.box(.9, .66, .12, (0, 0, z), c='#8a5a32', r=.02, cuts=False)
    for x in (-.38, .38): p.box(.12, .67, .58, (x, 0, .03), c='#8a5a32', r=.02, cuts=False)
    p.ball(.18, (-.2, 0, .74), c='#ff4f86', n=8); coin(p, (.12, -.05, .76), .2, (60, 0, 20)); p.ball(.13, (.3, .05, .7), c='#fff6f2', n=20)
@item('lamp', (0, 0, .5), 1.4, **UI)
def _(p):
    p.lathe([(0, -.3), (.16, -.28), (.24, -.05), (.4, .2), (.42, .28), (.36, .28)], (-.08, 0, .55), c='brass', mat='metal', n=34, smooth=3, sharp=180, rot=(0, 90, 0)); p.ball((.09, .33, .33), (.18, 0, .55), c='#fff6b0', mat='flame', n=30); p.box(.12, .3, .3, (-.12, 0, .05), c='#3b4a63', mat='paint', r=.03, cuts=False); p.box(.5, .4, .1, (-.12, 0, 0), c='#3b4a63', mat='paint', r=.03, cuts=False)
    p.transform(rot('Z', -34))
@item('claw', (0, 0, .5), 1.4, **UI)
def _(p):
    p.tube([(-.4, 0, .05), (-.3, 0, .5), (.05, 0, .64)], [.1, .085, .08], c='brass', mat='metal', n=14); p.ball(.13, (-.3, 0, .5), c='coral', n=18); p.ball(.13, (.06, 0, .64), c='coral', n=18)
    for z in (1, -1): p.tube([(.08, 0, .64), (.28, 0, .64 + z * .26), (.54, 0, .64 + z * .1)], [.08, .075, .03], c='#ffe7a6', mat='metal', n=12)
    p.box(.44, .4, .12, (-.4, 0, 0), c='#3b4a63', mat='paint', r=.04, cuts=False)
@item('sonar', (0, 0, .5), 1.4, **UI)
def _(p):
    bm = p.lathe([(0, 0), (.3, .05), (.46, .2), (.5, .32), (.45, .32), (.26, .13), (0, .08)], c='#4fd3e0', n=40, smooth=3, sharp=180); bm.transform(Matrix.Translation((0, .1, .56)) @ rot('X', 58)); p.tube([(0, .1, .6), (0, -.22, .8)], .025, c='brass', mat='metal', n=8, smooth=0); p.ball(.07, (0, -.24, .81), c='#ff5a48', mat='glow', n=14); p.cyl(.1, .42, (0, .16, .06), r2=.06, c='#3b4a63', mat='paint', n=18); p.cyl(.28, .08, (0, .16, 0), c='#3b4a63', mat='paint', n=26)
@item('shield', (0, 0, .5), 1.4, **UI)
def _(p): p.ball(.5, (0, 0, .52), c='#c9fbff', mat='glass', n=44); p.lathe([(.5, -.02), (.53, -.02), (.53, .02), (.5, .02)], (0, 0, .52), c='#7de8ff', mat='glow', n=48, rot=(70, 0, 20)); p.lathe([(.5, -.02), (.53, -.02), (.53, .02), (.5, .02)], (0, 0, .52), c='#7de8ff', mat='glow', n=48, rot=(70, 0, 110)); p.ball(.17, (0, 0, .52), c='#ffd85c', mat='glow', n=24)
@item('balloon', (0, 0, .55), 1.5, **UI)
def _(p):
    p.lathe([(0, .3), (.1, .34), (.42, .62), (.46, .84), (.3, 1.08), (0, 1.16)], c='#ff7a5c', n=36, smooth=5, sharp=180); p.box(.3, .3, .2, (0, 0, 0), c='#b98350', r=.03, cuts=False)
    for x, y in ((-.12, -.12), (.12, -.12), (-.12, .12), (.12, .12)): p.tube([(x, y, .18), (x * .5, y * .5, .36)], .015, c='rope', mat='rope', n=6, smooth=0)

# ------------------------------------------------------------------ what the bosses throw
@sprite('fx-tentacle', 170, 720, 2.0, look=(0, 0, 4.2), tilt=0)
def _():
    def f(p):
        pts = [(math.sin(i * .8) * .22 * (i / 12), 0, i * .68) for i in range(13)]; p.tube(pts, [.62 - i * .043 for i in range(13)], c='#4a63e8', mat='paint', n=26)
        for i in range(12):
            r = .62 - i * .043
            for s in (-1, 1): p.ball(r * .24, (pts[i][0] + s * r * .42, -r * .84, pts[i][2] + .3), c='#ffb9d6', n=14)
    make(f)
@sprite('fx-fist', 150, 150, 1.7, look=(0, 0, .1), tilt=6)
def _():
    def f(p):
        p.box(1.0, .7, .62, (0, 0, 0), c='#5f8f8c', mat='stone', r=.14)
        for i in range(4): p.box(.23, .4, .4, (-.38 + i * .25, -.3, -.02), c='#7fb0aa', mat='stone', r=.08)
        p.lathe([(.3, 0), (.42, 0), (.42, .16), (.3, .16)], (0, 0, .3), c='gold', mat='metal', n=24)
    make(f)

# ------------------------------------------------------------------ the same pieces, large, for the cover picture
for name, w, h, wide, fn, options in list(SPRITES):
    if name in ('shark-1', 'giant-open', 'hero-0-1-h0', 'hero-3-0-i0', 'fx-screw-1', 'crab-dash-1', 'fish-0-1', 'gold-1', 'arm-net', 'item-coin', 'item-pearl', 'item-gem', 'decor-stag', 'decor-branch', 'decor-fan', 'decor-anemone', 'decor-kelp', 'decor-brain', 'jelly-2', 'rock-coral-ledge', 'rock-coral-boulder', 'rock-coral-floor', 'turtle-1'): SPRITES.append(('cover-' + name, int(w * 2.6), int(h * 2.6), wide, fn, options))
