"""Street architecture for Starsail Harbour: shared details, three row houses and the clock hall."""
import math
import random

import bmesh
from mathutils import Matrix, Vector

import harbour_kit as hk
from harbour_kit import ak

PI, TAU = math.pi, math.tau
CREAM, STONE, OAK, BRASS, TEAL, CORAL, IRON = "f3e6c8", "ead7b4", "a8693a", "f2c14e", "2f8f8a", "e2684a", "34464a"


def kit():
    p = hk.Paint()
    m = dict(stone=p("stone", STONE), cream=p("plain", CREAM), oak=p("wood", OAK), door=p("wood", "b5523a", turn=True),
             brass=p("brass", BRASS), glass=p("glass"), glow=p("glow", "ffd98a"), awn=p("awning"), dark=p("dark", IRON),
             leaf=p("leaf", "5c9a3c"), bloom=p("plain", "f2799a"), teal=p("wood", TEAL), tealp=p("plain", TEAL),
             clay=p("plain", "c8704a"))
    return p, m, bmesh.new()


def local(origin, yaw):
    r, o = Matrix.Rotation(yaw, 4, "Z"), Vector(origin)
    return lambda x, y, z: o + r @ Vector((x, y, z))


def prism(bm, outline, y0, y1, mat, origin=(0, 0, 0), yaw=0.0, scale=.35):
    """Extrude an (x, z) outline between two depths, texturing it in its own frame."""
    f = local(origin, yaw)
    a = [bm.verts.new(f(x, y0, z)) for x, z in outline]
    b = [bm.verts.new(f(x, y1, z)) for x, z in outline]
    n = len(a)
    made = [bm.faces.new(a), bm.faces.new(b[::-1])]
    made += [bm.faces.new((a[(i + 1) % n], a[i], b[i], b[(i + 1) % n])) for i in range(n)]
    bmesh.ops.recalc_face_normals(bm, faces=made)
    ak.paint_faces(bm, made, mat, uv_scale=scale)
    uv, inv = bm.loops.layers.uv.verify(), Matrix.Rotation(-yaw, 4, "Z")
    for g in made:
        nrm = inv @ g.normal
        for l in g.loops:
            q = inv @ (l.vert.co - Vector(origin))
            if abs(nrm.y) > .5:
                l[uv].uv = (q.x * scale, q.z * scale)
            elif abs(nrm.x) > abs(nrm.z):
                l[uv].uv = (q.y * scale, q.z * scale)
            else:
                l[uv].uv = (q.x * scale, q.y * scale)
    caps = [g for g in made[:2] if len(g.verts) > 4]
    if caps:
        bmesh.ops.triangulate(bm, faces=caps)


def star(bm, at, r0, r1, depth, yaw, mat, points=5):
    out = []
    for i in range(points * 2):
        a, r = PI / 2 + i * PI / points, r0 if i % 2 == 0 else r1
        out.append((math.cos(a) * r, math.sin(a) * r))
    prism(bm, out, -depth / 2, depth / 2, mat, at, yaw)


def shutter(bm, m, at, w, h, yaw, mat):
    f = local(at, yaw)
    for s in (-1, 1):
        ak.add_box(bm, f(s * w * .73, -.06, -h * .06), (w * .38, .06, h * .80), mat, bevel=.01, rot_euler=(0, 0, yaw + s * .12))
        for k in range(4):
            ak.add_box(bm, f(s * w * .73, -.10, -h * .06 + (k - 1.5) * h * .18), (w * .27, .03, .04), mat, rot_euler=(.3, 0, yaw + s * .12))


def window(bm, m, at, w, h, yaw=0.0, planter=False, shut=None):
    ak.add_arched_window(bm, at, w, h, yaw, m["cream"], m["glass"], m["cream"], planter=planter, flower_mat=m["bloom"], leaf_mat=m["leaf"])
    if shut is not None:
        shutter(bm, m, at, w, h, yaw, shut)


def quoins(bm, m, x, y, z0, z1):
    n = max(2, round((z1 - z0) / .42))
    step = (z1 - z0) / n
    for i in range(n):
        s = .50 if i % 2 else .36
        ak.add_box(bm, (x, y, z0 + (i + .5) * step), (s, s * .96, step * .93), m["cream"], bevel=.025)


def plinth(bm, m, w, d, h, steps=None):
    ak.add_box(bm, (0, 0, h / 2), (w + .30, d + .30, h), m["stone"], bevel=.03)
    ak.add_box(bm, (0, 0, h + .02), (w + .40, d + .40, .09), m["cream"], bevel=.02)
    if steps:
        x, sw = steps
        ak.add_box(bm, (x, -d / 2 - .46, h * .27), (sw + .5, .80, h * .54), m["stone"], bevel=.025)
        ak.add_box(bm, (x, -d / 2 - .30, h * .68), (sw + .2, .50, h * .34), m["stone"], bevel=.02)


def shop_window(bm, m, x, y, z, w, h, frame):
    ak.add_box(bm, (x, y - .02, z + h / 2), (w, .10, h), m["glass"])
    for s in (-1, 1):
        ak.add_box(bm, (x + s * w / 2, y - .07, z + h / 2), (.15, .22, h + .1), frame, bevel=.015)
        ak.add_box(bm, (x + s * w * .17, y - .08, z + h / 2), (.06, .10, h), frame)
    ak.add_box(bm, (x, y - .07, z + h + .04), (w + .24, .24, .16), frame, bevel=.015)
    ak.add_box(bm, (x, y - .11, z - .05), (w + .30, .34, .15), frame, bevel=.02)
    ak.add_box(bm, (x, y - .08, z + h * .72), (w, .10, .06), frame)
    ak.add_box(bm, (x, y - .05, z - .33), (w + .05, .12, .42), frame, bevel=.015)


def trellis(bm, m, x, y, z0, z1, rnd):
    """Climbing roses on a timber frame, for the side walls people walk past."""
    s = 1 if x > 0 else -1
    for k in (-.55, 0, .55):
        ak.add_box(bm, (x + s * .05, y + k, (z0 + z1) / 2), (.05, .06, z1 - z0), m["oak"])
    for i in range(5):
        ak.add_box(bm, (x + s * .05, y, z0 + .25 + i * (z1 - z0 - .4) / 4), (.05, 1.3, .06), m["oak"])
    for i in range(34):
        t = i / 33
        p = Vector((x + s * rnd.uniform(.10, .17), y + rnd.uniform(-.62, .62) * (1 - .35 * t), z0 + .1 + t * (z1 - z0 - .05)))
        ak.add_sphere(bm, p, rnd.uniform(.12, .19), (.55, 1, .85), 1, m["leaf"])
        if i % 3 == 0:
            ak.add_sphere(bm, p + Vector((s * .10, rnd.uniform(-.1, .1), .05)), .062, (1, 1, 1), 1, m["bloom"])


def hanging_sign(bm, m, at, colour, kind):
    x, y, z = at
    ak.add_box(bm, (x, y - .42, z), (.05, .84, .05), m["dark"])
    ak.add_cyl(bm, (x, y - .02, z - .34), (x, y - .50, z - .02), .022, .022, 6, m["dark"])
    ak.add_cyl(bm, (x - .05, y - .52, z - .42), (x + .05, y - .52, z - .42), .31, .31, 20, colour, smooth=False)
    for s in (-1, 1):
        ak.add_cyl(bm, (x + s * .055, y - .52, z - .42), (x + s * .075, y - .52, z - .42), .25, .25, 20, m["cream"], smooth=False)
        if kind == "star":
            star(bm, (x + s * .09, y - .52, z - .42), .19, .085, .03, PI / 2, m["brass"])
        else:
            ak.add_sphere(bm, (x + s * .08, y - .52, z - .42), .13, (.25, 1, .8), 2, m["brass"])


def chimney(bm, m, x, y, z0, z1, s=.62):
    ak.add_box(bm, (x, y, (z0 + z1) / 2), (s, s, z1 - z0), m["stone"], bevel=.03)
    ak.add_box(bm, (x, y, z1), (s + .18, s + .18, .14), m["cream"], bevel=.02)
    for k in (-.14, .14):
        ak.add_cyl(bm, (x + k, y, z1 + .05), (x + k, y, z1 + .36), .10, .085, 10, m["clay"])


def pot(bm, m, x, y, r=.26):
    ak.add_lathe(bm, [(r * .62, 0), (r * .95, .34), (r * 1.08, .36), (r * 1.08, .44), (r * .9, .44)], 14, m["clay"], (x, y, 0))
    ak.add_sphere(bm, (x, y, .62), .30, (1, 1, .95), 2, m["leaf"])
    rnd = random.Random(int(x * 91 + y * 17))
    for _ in range(9):
        a, e = rnd.uniform(0, TAU), rnd.uniform(.1, 1.2)
        ak.add_sphere(bm, (x + math.cos(a) * math.cos(e) * .29, y + math.sin(a) * math.cos(e) * .29, .62 + math.sin(e) * .27), .055, (1, 1, 1), 1, m["bloom"])


LOOK = {  # wall, roof, shutters, door, ground-floor band
    "a": ("f08c6c", "45617c", "2f8f8a", "2c7f86", "f7b79c"),
    "b": ("f7d584", "c5553a", "3d7fb0", "a8452f", "fbe7b4"),
    "c": ("a9d0c0", "b4583c", "d9694c", "35618a", "d8ebe0"),
}


def row_house(v):
    p, m, bm = kit()
    wall_hex, roof_hex, shut_hex, door_hex, band_hex = LOOK[v]
    wall, roof, shut = p("stucco", wall_hex), p("shingle", roof_hex), p("wood", shut_hex, turn=True)
    front_trim, band = p("wood", shut_hex), p("stucco", band_hex)
    m["door"] = p("wood", door_hex, turn=True)
    W, D, B, EAVE = 5.2, 5.9, .40, 6.15 if v == "c" else 5.9
    F = -D / 2
    plinth(bm, m, W, D, B, (-1.35, 1.35))
    ak.add_box(bm, (0, 0, (B + EAVE) / 2), (W, D, EAVE - B), wall, bevel=.02)
    ak.add_box(bm, (0, 0, 3.18), (W + .16, D + .16, .16), m["cream"], bevel=.03)
    ak.add_box(bm, (0, F - .012, 1.78), (W - .62, .05, 2.6), band)
    for sx in (-1, 1):
        for sy in (-1, 1):
            quoins(bm, m, sx * (W / 2 - .06), sy * (D / 2 - .06), B + .1, EAVE - .05)
        for y in (-1.25, 1.3):
            window(bm, m, (sx * (W / 2 + .02), y, 4.42), .98, 1.45, sx * PI / 2, False, shut)
        window(bm, m, (sx * (W / 2 + .02), 1.3, 1.95), .98, 1.45, sx * PI / 2, False, shut)
        trellis(bm, m, sx * (W / 2 + .05), -1.2, B + .1, 2.95, random.Random(ord(v) + sx))
        window(bm, m, (sx * 1.28, F - .02, 4.42), 1.02, 1.52, 0, True, shut)
        window(bm, m, (sx * 1.2, -F + .02, 4.35), .98, 1.45, PI)
    ak.add_arched_door(bm, (-1.35, F - .02, B), 1.15, 2.15, 0, m["door"], m["cream"], m["brass"])
    ak.add_arched_door(bm, (0, -F + .02, B), 1.05, 2.0, PI, m["door"], m["cream"], m["brass"])
    shop_window(bm, m, 1.02, F, B + .72, 2.05, 1.36, front_trim)
    ak.add_scalloped_awning(bm, (1.02, F - .05, 2.96), 2.65, .92, .42, 0, m["awn"], m["oak"], scallops=6)
    ak.add_wall_lantern(bm, (-2.18, F - .02, 2.25), 0, m["dark"], m["glow"])
    pot(bm, m, -2.18, F - .52)
    hanging_sign(bm, m, (-.42, F, 2.98), front_trim, "bun" if v == "b" else "star")
    if v == "c":
        long_roof(bm, m, W, D, F, EAVE, wall, roof)
    else:
        gabled_front(bm, m, v, W, D, F, EAVE, wall, roof)
    return bm, p


def long_roof(bm, m, W, D, F, EAVE, wall, roof):
    """Timber-framed storey, ridge along the street and two dormers."""
    ridge = EAVE + 2.25
    for s in (-1, 1):
        prism(bm, [(-D / 2, EAVE - .05), (D / 2, EAVE - .05), (0, ridge - .16)], -.12, .12, wall, (s * (W / 2 - .12), 0, 0), PI / 2)
    for z in (3.36, 5.98):
        ak.add_box(bm, (0, F - .05, z), (W - .5, .10, .17), m["oak"], bevel=.012)
    for x in (-2.28, 0, 2.28):
        ak.add_box(bm, (x, F - .05, 4.65), (.17, .10, 2.6), m["oak"], bevel=.012)
    ak.add_tiled_gable_roof(bm, (0, 0), W + .75, D + 1.1, EAVE - .18, ridge, roof, m["oak"], roof, "X", 6, 9, .18, .18)
    for x in (-1.25, 1.25):
        ak.add_box(bm, (x, -1.62, 7.02), (1.16, 1.5, 1.24), wall, bevel=.015)
        prism(bm, [(-.58, 7.62), (.58, 7.62), (0, 8.22)], -2.36, -1.5, wall, (x, 0, 0))
        window(bm, m, (x, -2.39, 7.02), .74, 1.02)
        ak.add_tiled_gable_roof(bm, (x, -1.45), 2.15, 1.56, 7.52, 8.32, roof, m["oak"], roof, "Y", 3, 4, .1, .12)
    chimney(bm, m, 1.9, 1.1, 6.8, 8.95)


def gabled_front(bm, m, v, W, D, F, EAVE, wall, roof):
    ridge, half_w = EAVE + 2.55, W / 2
    ak.add_tiled_gable_roof(bm, (0, .12), D - .10, W + .62, EAVE - .12, ridge, roof, m["oak"], roof, "Y", 6, 9, .14, .14)
    if v == "a":  # crow-stepped gable
        half, caps = [(half_w + .10, EAVE - .1)], []
        for i in range(4):
            x, z = half_w + .10 - .6 * i, EAVE + .52 + .655 * i
            half += [(x, z), (x - .6, z)]
            caps.append((x - .28, z + .05, .74))
        half += [(.70, EAVE + 3.02)]
        outline = half + [(-x, z) for x, z in half[::-1]]
    else:  # bell gable
        half = [(half_w + .10, EAVE - .1), (half_w + .10, EAVE + .34)]
        for i in range(1, 7):
            t = i / 6 * PI / 2
            half.append((half_w + .10 - 1.15 * math.sin(t), EAVE + .34 + 1.15 * (1 - math.cos(t))))
        half.append((1.46, EAVE + 2.02))
        for i in range(1, 7):
            t = i / 7 * PI / 2
            half.append((1.46 * math.cos(t), EAVE + 2.02 + 1.05 * math.sin(t)))
        outline = half + [(0, EAVE + 3.07)] + [(-x, z) for x, z in half[::-1]]
    prism(bm, outline, F - .06, F + .30, wall)
    if v == "a":
        for x, z, w in caps:
            for s in (-1, 1):
                ak.add_box(bm, (s * x, F + .12, z), (w, .52, .12), m["cream"], bevel=.025)
        ak.add_box(bm, (0, F + .12, EAVE + 3.07), (1.62, .54, .14), m["cream"], bevel=.03)
        ak.add_cyl(bm, (0, F + .12, EAVE + 3.1), (0, F + .12, EAVE + 3.35), .05, .05, 8, m["brass"])
        star(bm, (0, F + .12, EAVE + 3.55), .40, .17, .12, 0, m["brass"])
    else:
        rim = outline[1:-1]
        for (x0, z0), (x1, z1) in zip(rim, rim[1:]):
            dx, dz = x1 - x0, z1 - z0
            ak.add_box(bm, ((x0 + x1) / 2, F + .12, (z0 + z1) / 2 + .03), (math.hypot(dx, dz) + .07, .50, .13), m["cream"], bevel=.015,
                       rot_euler=(0, -math.atan2(dz, dx), 0))
        ak.add_sphere(bm, (0, F + .12, EAVE + 3.36), .21, (1, 1, 1), 2, m["brass"])
        for s in (-1, 1):
            x = s * (half_w - .04)
            ak.add_cyl(bm, (x, F + .12, EAVE + .42), (x, F + .12, EAVE + .80), .13, .10, 10, m["cream"])
            ak.add_sphere(bm, (x, F + .12, EAVE + .93), .17, (1, 1, 1), 2, m["cream"])
    ak.add_round_window(bm, (0, F - .09, EAVE + 1.28), .52, 0, m["cream"], m["glass"])
    ak.add_round_window(bm, (0, -F + .10, EAVE + 1.1), .42, PI, m["cream"], m["glass"])
    prism(bm, [(-half_w, EAVE - .05), (half_w, EAVE - .05), (0, ridge - .14)], -F - .22, -F, wall)
    chimney(bm, m, 1.25, 1.4, 6.8, 8.75)


def harbour_hall():
    p, m, bm = kit()
    wall, roof, flag = p("stucco", "fbe6bd"), p("shingle", "2f7f80"), p("plain", CORAL)
    m["door"] = p("wood", "8a4a2c", turn=True)
    W, D, B, EAVE = 11.2, 6.4, .55, 4.75
    F = -D / 2
    plinth(bm, m, W, D, B)
    ak.add_box(bm, (0, 0, (B + EAVE) / 2), (W, D, EAVE - B), wall, bevel=.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            quoins(bm, m, sx * (W / 2 - .06), sy * (D / 2 - .06), B + .1, EAVE - .1)
        prism(bm, [(-D / 2, EAVE - .05), (D / 2, EAVE - .05), (0, EAVE + 2.0)], -.12, .12, wall, (sx * (W / 2 - .12), 0, 0), PI / 2)
        ak.add_round_window(bm, (sx * (W / 2 + .05), 0, EAVE + .72), .42, sx * PI / 2, m["cream"], m["glass"])
        for y in (-1.35, 1.35):
            window(bm, m, (sx * (W / 2 + .02), y, 2.55), 1.1, 1.9, sx * PI / 2)
        for x in (2.75, 4.35):
            window(bm, m, (sx * x, F - .02, 2.62), 1.12, 2.05, 0, True)
            window(bm, m, (sx * x, -F + .02, 2.62), 1.12, 2.05, PI)
    window(bm, m, (0, -F + .02, 2.62), 1.12, 2.05, PI)
    ak.add_tiled_gable_roof(bm, (0, 0), W + .9, D + 1.15, EAVE - .12, EAVE + 2.2, roof, m["oak"], roof, "X", 6, 16, .16, .2)
    # Clock tower standing proud of the front.
    T, ty, top = 3.3, F + 1.2, 9.7
    front = ty - T / 2
    ak.add_box(bm, (0, ty, B / 2), (T + .5, T + .5, B), m["stone"], bevel=.03)
    ak.add_box(bm, (0, ty, (B + top) / 2), (T, T, top - B), wall, bevel=.02)
    for sx in (-1, 1):
        quoins(bm, m, sx * (T / 2 - .05), front + .05, B, top - .1)
        quoins(bm, m, sx * (T / 2 - .05), ty + T / 2 - .05, 6.4, top - .1)
    for z in (4.9, 7.15, top):
        ak.add_box(bm, (0, ty, z), (T + .34, T + .34, .20), m["cream"], bevel=.04)
    ak.add_arched_door(bm, (0, front - .02, B), 1.75, 2.75, 0, m["door"], m["cream"], m["brass"])
    for w, d, z in ((3.1, 1.35, .14), (2.7, .95, .30), (2.3, .55, .46)):
        ak.add_box(bm, (0, front - d / 2, z), (w, d, .18), m["stone"], bevel=.02)
    window(bm, m, (0, front - .02, 5.98), 1.15, 1.6, 0, True)
    for s in (-1, 1):
        ak.add_wall_lantern(bm, (s * 1.32, front - .02, 2.55), 0, m["dark"], m["glow"])
        ak.add_box(bm, (s * 1.98, F - .12, 3.0), (.55, .05, 2.1), flag, bevel=.01)
        star(bm, (s * 1.98, F - .17, 3.2), .20, .09, .04, 0, m["brass"])
        pot(bm, m, s * 2.1, F - 1.0, .30)
    for k in range(4):
        a = k * PI / 2
        f = local((0, ty, 8.45), a)
        face = -T / 2
        ak.add_cyl(bm, f(0, face + .02, 0), f(0, face - .10, 0), .98, .98, 32, m["tealp"], smooth=False)
        ak.add_cyl(bm, f(0, face - .10, 0), f(0, face - .14, 0), .86, .86, 32, m["cream"], smooth=False)
        ak.add_cyl(bm, f(0, face - .14, 0), f(0, face - .21, 0), .07, .07, 10, m["brass"])
        turn = Matrix.Rotation(a, 4, "Z")
        for i in range(12):
            t, big = TAU * i / 12, i % 3 == 0
            e = (turn @ Matrix.Rotation(t, 4, "Y")).to_euler()
            ak.add_box(bm, f(math.sin(t) * .70, face - .15, math.cos(t) * .70), (.10 if big else .055, .04, .17 if big else .10), m["brass"], rot_euler=e)
        for t, length, w in ((-1.05, .42, .085), (.95, .60, .06)):
            e = (turn @ Matrix.Rotation(t, 4, "Y")).to_euler()
            ak.add_box(bm, f(math.sin(t) * length / 2, face - .17, math.cos(t) * length / 2), (w, .035, length), m["dark"], rot_euler=e)
    # Open belfry and tall cap.
    for sx in (-1, 1):
        for sy in (-1, 1):
            ak.add_box(bm, (sx * 1.18, ty + sy * 1.18, top + .75), (.40, .40, 1.4), m["cream"], bevel=.03)
    for k in range(4):
        f = local((0, ty, 0), k * PI / 2)
        ak.add_curved_arch_extrude(bm, .86, top + .72, .62, .36, .22, 12, m["cream"], rot_z=k * PI / 2, offset=f(0, -1.18, 0))
    ak.add_lathe(bm, [(.50, top + .42), (.44, top + .50), (.34, top + .85), (.24, top + 1.06), (0, top + 1.12)], 18, m["brass"], (0, ty, 0))
    ak.add_box(bm, (0, ty, top + 1.50), (T + .2, T + .2, .20), m["cream"], bevel=.04)
    s0, uv = T / 2 + .28, bm.loops.layers.uv.verify()
    profile = [(s0, top + 1.60), (s0 * .62, top + 2.35), (s0 * .30, top + 3.35), (.05, top + 4.35)]
    for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
        for k in range(4):
            f = local((0, ty, 0), k * PI / 2)
            face = bm.faces.new([bm.verts.new(f(*q)) for q in ((-r0, -r0, z0), (r0, -r0, z0), (r1, -r1, z1), (-r1, -r1, z1))])
            face.normal_update()
            ak.paint_faces(bm, [face], roof)
            for l, (u, w) in zip(face.loops, ((-r0, z0), (r0, z0), (r1, z1), (-r1, z1))):
                l[uv].uv = (u * .5, w * .45)
            ak.add_cyl(bm, f(-r0, -r0, z0), f(-r1, -r1, z1), .07, .05, 6, m["brass"])
    ak.add_cyl(bm, (0, ty, top + 4.2), (0, ty, top + 4.95), .06, .035, 8, m["brass"])
    ak.add_sphere(bm, (0, ty, top + 4.5), .15, (1, 1, 1), 2, m["brass"])
    star(bm, (0, ty, top + 5.1), .32, .14, .08, 0, m["brass"])
    chimney(bm, m, 4.2, 1.5, 5.3, 7.5, .7)
    return bm, p
