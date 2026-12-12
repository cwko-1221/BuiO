"""blender -b --factory-startup -P build-in-blender.py -- <out dir> [atlas] [model ...]

Landmarks and props for Starsail Harbour; houses.py holds the street architecture.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import harbour_kit as hk  # noqa: E402
from harbour_kit import ak  # noqa: E402
from houses import PI, TAU, harbour_hall, kit, local, pot, prism, row_house, star, window  # noqa: E402


def on_ring(a, r, z):
    return (math.cos(a) * r, math.sin(a) * r, z)


def lighthouse():
    p, m, bm = kit()
    white, coral, roof = p("stucco", "fbf3e2"), p("stucco", "e8694c"), p("shingle", "2f7f80", wraps=True)
    m["door"] = p("wood", "2c7f86", turn=True)
    # Keeper's drum at the foot.
    ak.add_lathe(bm, [(4.05, 0), (4.05, .34), (3.92, .42), (3.92, .5), (3.4, .5)], 32, m["stone"])
    ak.add_lathe(bm, [(3.55, .5), (3.55, 3.15)], 32, white, uv_scale=.35)
    ak.add_lathe(bm, [(3.55, 3.05), (3.78, 3.12), (3.78, 3.3), (3.6, 3.36)], 32, m["cream"])
    ak.add_lathe(bm, [(4.02, 3.18), (3.1, 3.78), (2.1, 4.16)], 32, roof, uv_scale=.5)
    for i in range(16):
        a = TAU * i / 16
        ak.add_cyl(bm, on_ring(a, 4.0, 3.24), on_ring(a, 3.1, 3.84), .05, .05, 6, m["brass"])
        ak.add_cyl(bm, on_ring(a, 3.1, 3.84), on_ring(a, 2.2, 4.18), .05, .04, 6, m["brass"])
    for i in range(12):
        a = -PI / 2 + TAU * (i + .5) / 12
        ak.add_box(bm, on_ring(a, 3.57, 1.8), (.16, .34, 2.6), m["cream"], bevel=.02, rot_euler=(0, 0, a))
    ak.add_arched_door(bm, (0, -3.60, .5), 1.35, 2.2, 0, m["door"], m["cream"], m["brass"])
    ak.add_box(bm, (0, -4.1, .16), (2.3, .9, .32), m["stone"], bevel=.03)
    ak.add_scalloped_awning(bm, (0, -3.72, 3.12), 2.1, .78, .34, 0, m["awn"], m["oak"], scallops=5)
    for s in (-1, 1):
        ak.add_wall_lantern(bm, (s * 1.12, -3.42, 2.0), 0, m["dark"], m["glow"])
        pot(bm, m, s * 1.5, -3.95)
    for a in (-1.05, 1.05, PI * .62, -PI * .62, PI):
        window(bm, m, (math.sin(a) * 3.57, -math.cos(a) * 3.57, 1.95), 1.0, 1.4, a, abs(a) < 1.1)
    # Tower with a gentle taper and alternating bands.
    def R(z):
        return 2.32 - .86 * (max(0, z - 3.6) / 9.9) ** .82
    edges = [3.6 + i * 9.9 / 7 for i in range(8)]
    for i in range(7):
        a, b = edges[i], edges[i + 1]
        ak.add_lathe(bm, [(R(a), a), (R((a + b) / 2), (a + b) / 2), (R(b), b)], 32, white if i % 2 == 0 else coral, uv_scale=.35)
        if i:
            ak.add_lathe(bm, [(R(a) + .005, a - .05), (R(a) + .055, a - .03), (R(a) + .055, a + .03), (R(a) + .005, a + .05)], 32, m["cream"])
    for i, a in enumerate((0, 1.75, 3.5, 5.25)):
        z = 5.4 + i * 2.1
        window(bm, m, (math.sin(a) * R(z), -math.cos(a) * R(z), z), .72, 1.12, a)
    # Gallery.
    g = 13.5
    ak.add_lathe(bm, [(1.48, g - .75), (1.62, g - .5), (2.2, g - .12), (2.42, g - .06), (2.42, g + .12), (1.2, g + .12)], 32, m["cream"])
    for i in range(16):
        a, b = TAU * i / 16, TAU * (i + 1) / 16
        ak.add_cyl(bm, on_ring(a, 1.5, g - .78), on_ring(a, 2.22, g - .16), .07, .07, 6, m["cream"])
        ak.add_cyl(bm, on_ring(a, 2.28, g + .1), on_ring(a, 2.28, g + .92), .038, .038, 6, m["dark"])
        ak.add_sphere(bm, on_ring(a, 2.28, g + .98), .075, (1, 1, 1), 1, m["brass"])
        for z in (.36, .64, .90):
            ak.add_cyl(bm, on_ring(a, 2.28, g + z), on_ring(b, 2.28, g + z), .025, .025, 5, m["dark"])
    # Lantern room; the beam is added by the game once the class has earned it.
    ak.add_lathe(bm, [(1.32, g + .1), (1.32, g + .55), (1.42, g + .58), (1.42, g + .68), (1.1, g + .7)], 24, m["tealp"])
    ak.add_lathe(bm, [(1.16, g + .68), (1.16, g + 2.12)], 16, m["glass"], uv_scale=.5)
    for i in range(8):
        a = TAU * (i + .5) / 8
        ak.add_cyl(bm, on_ring(a, 1.2, g + .62), on_ring(a, 1.2, g + 2.16), .05, .05, 6, m["brass"])
    ak.add_lathe(bm, [(1.2, g + 2.08), (1.56, g + 2.1), (1.56, g + 2.24), (1.4, g + 2.3)], 24, m["cream"])
    ak.add_ribbed_dome(bm, (0, 0, g + 2.26), 1.42, 1.18, m["tealp"], m["brass"], 24, 6, 8)
    ak.add_cyl(bm, (0, 0, g + 3.3), (0, 0, g + 4.0), .07, .04, 8, m["brass"])
    ak.add_sphere(bm, (0, 0, g + 3.62), .17, (1, 1, 1), 2, m["brass"])
    star(bm, (0, 0, g + 4.2), .34, .15, .08, 0, m["brass"])
    return bm, p


def windmill():
    p, m, bm = kit()
    white, roof = p("stucco", "fbf0d8"), p("shingle", "b4583c", wraps=True)
    m["door"] = p("wood", "35618a", turn=True)
    ak.add_lathe(bm, [(3.0, 0), (2.92, 1.5)], 24, m["stone"], uv_scale=.35)
    ak.add_lathe(bm, [(2.92, 1.46), (3.06, 1.5), (3.06, 1.64), (2.8, 1.7)], 24, m["cream"])
    ak.add_lathe(bm, [(2.80, 1.66), (2.36, 4.2), (2.0, 6.9)], 24, white, uv_scale=.35)
    ak.add_lathe(bm, [(2.0, 6.8), (2.22, 6.9), (2.22, 7.08), (2.05, 7.12)], 24, m["cream"])
    ak.add_lathe(bm, [(2.34, 7.06), (2.22, 7.65), (1.78, 8.35), (1.02, 8.95), (0, 9.22)], 24, roof, uv_scale=.5)
    ak.add_lathe(bm, [(2.28, 6.98), (2.44, 7.04), (2.44, 7.16), (2.28, 7.2)], 24, m["oak"])
    ak.add_cyl(bm, (0, 0, 9.1), (0, 0, 9.75), .07, .04, 8, m["brass"])
    ak.add_sphere(bm, (0, 0, 9.42), .16, (1, 1, 1), 2, m["brass"])
    z = 3.55  # timber stage
    ak.add_lathe(bm, [(2.3, z - .10), (3.45, z - .10), (3.45, z + .06), (2.3, z + .06)], 24, m["oak"], uv_scale=1.2)
    for i in range(16):
        a, b = TAU * i / 16, TAU * (i + 1) / 16
        ak.add_cyl(bm, on_ring(a, 3.36, z), on_ring(a, 3.36, z + .86), .05, .05, 6, m["oak"])
        for h in (.45, .84):
            ak.add_cyl(bm, on_ring(a, 3.36, z + h), on_ring(b, 3.36, z + h), .04, .04, 5, m["oak"])
        if i % 2 == 0:
            ak.add_cyl(bm, on_ring(a, 2.55, z - 1.05), on_ring(a, 3.3, z - .08), .08, .08, 6, m["oak"])
    ak.add_arched_door(bm, (0, -3.04, .12), 1.3, 2.1, 0, m["door"], m["cream"], m["brass"])
    ak.add_box(bm, (0, -2.75, 1.2), (1.75, .5, 2.3), m["cream"], bevel=.02)
    ak.add_box(bm, (0, -3.42, .10), (2.1, .8, .2), m["stone"], bevel=.03)
    for s in (-1, 1):
        ak.add_wall_lantern(bm, (s * 1.08, -2.62, 2.1), 0, m["dark"], m["glow"])
    for a in (PI / 2, -PI / 2, PI):
        window(bm, m, (math.sin(a) * 2.68, -math.cos(a) * 2.68, 2.52), .92, 1.25, a)
    for a in (0, PI / 2, -PI / 2, PI):
        window(bm, m, (math.sin(a) * 2.18, -math.cos(a) * 2.18, 5.35), .82, 1.2, a)
    ak.add_cyl(bm, (0, -1.4, 7.75), (0, -2.75, 7.75), .20, .17, 12, m["oak"])
    return bm, p


def windmill_sails():
    p, m, bm = kit()
    cloth, stripe = p("plain", "fdf3dc"), p("plain", "e8694c")
    R = 4.15
    ak.add_cyl(bm, (0, .24, 0), (0, -.20, 0), .40, .34, 16, m["oak"])
    ak.add_sphere(bm, (0, -.24, 0), .24, (1, .7, 1), 2, m["brass"])
    for k in range(4):
        rot = Matrix.Rotation(k * PI / 2 + PI / 4, 4, "Y")
        e = rot.to_euler()

        def part(at, size, mat, bevel=0.0):
            ak.add_box(bm, rot @ Vector(at), size, mat, bevel=bevel, rot_euler=e)
        part((0, 0, R / 2), (.17, .15, R), m["oak"], .015)
        part((1.16, -.02, 2.52), (.08, .07, 3.2), m["oak"])
        for i in range(8):
            part((.58, -.02, .95 + i * .45), (1.20, .06, .07), m["oak"])
        for i, (z0, z1) in enumerate(((.98, 1.82), (1.88, 2.72), (2.78, 3.62), (3.68, 4.10))):
            part((.60, .045, (z0 + z1) / 2), (1.02, .03, z1 - z0), cloth if i % 2 == 0 else stripe)
    return bm, p


def harbour_gate():
    p, m, bm = kit()
    board, text = p("wood", "2c7f86"), p("plain", "fff3cf")
    X = 3.15
    for s in (-1, 1):
        ak.add_box(bm, (s * X, 0, .30), (1.25, 1.25, .60), m["stone"], bevel=.05)
        ak.add_box(bm, (s * X, 0, 1.95), (.92, .92, 2.8), m["stone"], bevel=.04)
        ak.add_box(bm, (s * X, 0, 3.42), (1.20, 1.20, .20), m["cream"], bevel=.04)
        ak.add_lathe(bm, [(.30, 3.5), (.16, 3.62), (.16, 3.7), (.44, 3.95), (.50, 4.2), (.36, 4.5), (0, 4.6)], 16, m["glow"], (s * X, 0, 0))
        ak.add_lathe(bm, [(.52, 4.42), (.20, 4.66), (.05, 4.9), (0, 4.92)], 16, m["brass"], (s * X, 0, 0))
        for y in (-1, 1):
            star(bm, (s * X, y * .50, 2.35), .30, .13, .06, 0, m["brass"])
        pot(bm, m, s * (X + .95), -.35, .28)
    ak.add_curved_arch_extrude(bm, X - .42, 3.15, 1.75, .40, .30, 24, m["oak"])
    prism(bm, [(-2.05, 3.72), (2.05, 3.72), (2.25, 4.32), (2.05, 4.92), (-2.05, 4.92), (-2.25, 4.32)], -.34, .34, m["oak"])
    prism(bm, [(-1.95, 3.84), (1.95, 3.84), (2.12, 4.32), (1.95, 4.80), (-1.95, 4.80), (-2.12, 4.32)], -.39, .39, board)
    ak.add_cyl(bm, (0, 0, 4.9), (0, 0, 5.2), .07, .07, 8, m["brass"])
    star(bm, (0, 0, 5.45), .52, .22, .16, 0, m["brass"])
    for yaw in (0, PI):
        for body, size, z in (("星帆港", .66, 4.44), ("STARSAIL HARBOUR", .22, 3.99)):
            cu = bpy.data.curves.new("t", "FONT")
            cu.body, cu.size, cu.extrude, cu.resolution_u, cu.space_character = body, size, .03, 2, 1.12
            cu.align_x = cu.align_y = "CENTER"
            cu.font = bpy.data.fonts.load("C:/Windows/Fonts/msjhbd.ttc")
            o = bpy.data.objects.new("t", cu)
            bpy.context.scene.collection.objects.link(o)
            bpy.context.view_layer.update()
            me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
            f = local((0, 0, z), yaw)
            vs = [bm.verts.new(f(v.co.x, -.41 - v.co.z, v.co.y)) for v in me.vertices]
            fs = []
            for q in me.polygons:
                try:
                    fs.append(bm.faces.new([vs[i] for i in q.vertices]))
                except ValueError:
                    pass
            bmesh.ops.recalc_face_normals(bm, faces=fs)
            ak.paint_faces(bm, fs, text)
            bpy.data.objects.remove(o)
    return bm, p


def hoop(bm, R, r, cz, y0, mat, n, k):
    """Upright torus facing the front."""
    uv = bm.loops.layers.uv.verify()
    grid = [[bm.verts.new((math.cos(TAU * i / n) * (R + r * math.cos(TAU * j / k)), y0 + r * math.sin(TAU * j / k),
                           cz + math.sin(TAU * i / n) * (R + r * math.cos(TAU * j / k)))) for j in range(k)] for i in range(n)]
    faces = []
    for i in range(n):
        for j in range(k):
            f = bm.faces.new((grid[i][j], grid[(i + 1) % n][j], grid[(i + 1) % n][(j + 1) % k], grid[i][(j + 1) % k]))
            faces.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    ak.paint_faces(bm, faces, mat, smooth=True)
    for index, f in enumerate(faces):
        i, j = divmod(index, k)
        for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
            l[uv].uv = (a * .16, b * .05)


def ship_wheel():
    """Plaza monument: a gilded ship's wheel over a compass-rose pedestal."""
    p, m, bm = kit()
    blue, slab = p("plain", "2f7f9c"), p("plain", "e6d0ab")
    ak.add_lathe(bm, [(2.1, 0), (2.1, .22), (2.04, .28), (1.75, .28), (1.75, .48), (1.69, .55), (1.35, .55), (1.22, .70), (0, .70)], 8, slab, smooth_side=False)
    ak.add_lathe(bm, [(1.02, .55), (.78, .95), (.70, 1.5), (.92, 1.72), (.92, 1.86), (0, 1.88)], 16, m["cream"])
    ak.add_lathe(bm, [(.93, 1.75), (.965, 1.77), (.965, 1.82), (.93, 1.84)], 16, m["brass"])
    cz = 3.25
    for s in (-1, 1):
        ak.add_box(bm, (s * .30, 0, 2.15), (.16, .34, .62), m["oak"], bevel=.03)
    ak.add_box(bm, (0, 0, 2.62), (.22, .22, .9), m["oak"], bevel=.02)
    ak.add_cyl(bm, (0, -.22, cz), (0, .22, cz), .34, .34, 20, m["brass"])
    ak.add_cyl(bm, (0, -.28, cz), (0, .28, cz), .17, .17, 14, blue)

    def spoke(a, r, y=0.0):
        return (math.cos(a) * r, y, cz + math.sin(a) * r)
    hoop(bm, 1.05, .17, cz, 0, m["oak"], 40, 10)
    for y in (-.15, .15):
        hoop(bm, 1.05, .06, cz, y, m["brass"], 40, 6)
    for i in range(8):
        a = TAU * i / 8
        ak.add_cyl(bm, spoke(a, .3), spoke(a, 1.1), .065, .055, 8, m["oak"])
        ak.add_cyl(bm, spoke(a, 1.12), spoke(a, 1.48), .05, .085, 8, m["oak"])
        ak.add_sphere(bm, spoke(a, 1.50), .09, (1, 1, 1), 1, m["brass"])
        ak.add_box(bm, on_ring(a, 1.55, .56), (.34, .12, .08), m["brass"], bevel=.01, rot_euler=(0, 0, a))
    return bm, p


def wish_lantern():
    """Crook post for the letter lanterns; the glowing lantern itself is drawn by the game."""
    p, m, bm = kit()
    ak.add_lathe(bm, [(.34, 0), (.34, .16), (.24, .22), (.20, .40), (.11, .46)], 12, p("plain", "e6d0ab"))
    ak.add_lathe(bm, [(.085, .40), (.065, 2.3)], 10, m["dark"])
    ak.add_lathe(bm, [(.08, 1.2), (.12, 1.24), (.12, 1.32), (.08, 1.36)], 10, m["brass"])
    pts = [(.55 - .55 * math.cos(t), 2.3 + .62 * math.sin(t)) for t in (i * PI / 10 for i in range(9))]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        ak.add_cyl(bm, (x0, 0, z0), (x1, 0, z1), .06, .055, 8, m["dark"])
    x, z = pts[-1][0], pts[-1][1]
    ak.add_sphere(bm, (x, 0, z - .04), .085, (1, 1, 1), 1, m["brass"])
    ak.add_cyl(bm, (x, 0, z - .04), (x, 0, z - .24), .018, .018, 6, m["dark"])
    paper = p("glow", "ffb765")
    ak.add_lathe(bm, [(.13, -.58), (.25, -.50), (.315, -.36), (.315, -.28), (.25, -.14), (.13, -.06)], 16, paper, (x, 0, z - .20))
    for k in (-.58, -.06):
        ak.add_lathe(bm, [(0, k - .035), (.15, k - .035), (.15, k + .035), (0, k + .035)], 14, m["door"], (x, 0, z - .20))
    ak.add_cyl(bm, (x, 0, z - .80), (x, 0, z - 1.02), .035, .012, 6, m["bloom"])
    return bm, p


MODELS = {
    "harbour-house-a": (lambda: row_house("a"), -.55), "harbour-house-b": (lambda: row_house("b"), -.55),
    "harbour-house-c": (lambda: row_house("c"), -.55), "lighthouse": (lighthouse, -.4), "harbour-hall": (harbour_hall, -.5),
    "windmill": (windmill, -.5), "windmill-sails": (windmill_sails, -.35), "harbour-gate": (harbour_gate, -.35),
    "ship-wheel": (ship_wheel, -.45), "wish-lantern": (wish_lantern, -.4),
}
args = sys.argv[sys.argv.index("--") + 1:]
OUT = Path(args[0]).resolve()
OUT.mkdir(parents=True, exist_ok=True)
ATLAS = OUT / "atlas"
ak.reset_scene()
if "atlas" in args or not (ATLAS / "harbour-color.png").exists():
    hk.make_atlas(ATLAS)
for name in [a for a in args[1:] if a in MODELS] or MODELS:
    ak.reset_scene()
    make, yaw = MODELS[name]
    bm, paint = make()
    obj = hk.finish(bm, name, paint, OUT, ATLAS)
    hk.preview(obj, OUT / f"{name}.png", yaw)
