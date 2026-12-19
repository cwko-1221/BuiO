"""python textures.py <out dir>: seamless surfaces of the Future City (Blender's own python has numpy).

panel   white composite cladding with seams, hatches and vents          4 m a repeat
glass   curtain wall: two floors, four bays; red channel of orm = pane   8 m
deck    hexagonal ceramic paving                                          6 m
road    fine dark surfacing                                               4 m
steel   dark machined metal with panel lines                              3 m
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "realms"))
import surface_kit as kit  # noqa: E402
from surface_kit import N, X, Y, flat, mix, noise, smooth, np  # noqa: E402

grain, soft, dirt = noise(1, .8, 40), noise(2, 2.6), noise(3, 2.2, 2, 120)
drip = noise(4, 2.0, 1, 200, (2.6, .25))


def save(name, colour, height, depth, rough, metal=None, mask=None):
    kit.save(name, colour, height, depth, rough, metal)
    if mask is not None:
        p = kit.OUT / f"{name}-orm.rgb"
        a = np.frombuffer(p.read_bytes(), np.uint8).reshape(N, N, 3).copy()
        a[..., 0] = (np.clip(mask, 0, 1) * 255).astype(np.uint8)
        p.write_bytes(a.tobytes())


def seam(u, at, w=.0022):
    """Distance to a line across the tile at u = at, as a groove 1 in the middle."""
    d = np.abs((u - at + .5) % 1 - .5)
    return 1 - smooth(w * .55, w * 1.6, d)


def plate(x0, y0, x1, y1, w=.0022):
    """Groove round a rectangle, and what lies inside it."""
    inx, iny = (X > x0) & (X < x1), (Y > y0) & (Y < y1)
    g = np.maximum(np.maximum(seam(X, x0, w), seam(X, x1, w)) * ((Y > y0 - w) & (Y < y1 + w)), np.maximum(seam(Y, y0, w), seam(Y, y1, w)) * ((X > x0 - w) & (X < x1 + w)))
    return g, (inx & iny).astype(float)


# ---- panel
rng = np.random.default_rng(5)
groove = np.maximum.reduce([seam(Y, .0, .003), seam(Y, .5, .003), seam(X, .0, .003) * (Y < .5), seam(X, .5, .003) * (Y < .5), seam(X, .25, .003) * (Y >= .5), seam(X, .75, .003) * (Y >= .5)])
tone = np.where(Y < .5, np.where(X < .5, .3, -.4), np.where((X > .25) & (X < .75), -.1, .5))
relief = -groove * 1.1
shade = np.zeros((N, N))
for x0, y0, x1, y1 in ((.07, .08, .20, .17), (.62, .30, .92, .42), (.34, .60, .46, .86), (.80, .58, .95, .66)):
    g, inside = plate(x0, y0, x1, y1)
    groove = np.maximum(groove, g * .8)
    relief += inside * .35 - g * .9
    shade += inside * .6
vents, inside = plate(.55, .70, .70, .90, .002)
slats = smooth(.25, .45, np.abs((Y * 60) % 1 - .5) * 2)
relief += inside * (slats - 1) * 1.2 - vents
bolts = np.zeros((N, N))
for bx, by in [(x + dx, y + dy) for x, y in ((.0, .0), (.5, .0), (.25, .5), (.75, .5)) for dx in (.02, -.02) for dy in (.02, -.02)]:
    d = np.hypot((X - bx + .5) % 1 - .5, (Y - by + .5) % 1 - .5)
    bolts = np.maximum(bolts, 1 - smooth(.0028, .0046, d))
relief += bolts * .5
c = mix(flat("eef3f7"), flat("e2e9ef"), smooth(-1.4, 1.8, soft))
c *= (1 + .022 * tone + .012 * grain)[..., None]
c = mix(c, flat("cfdae3"), np.clip(shade, 0, 1) * .5)
c = mix(c, flat("8593a1"), np.clip(groove, 0, 1) * .80)
c = mix(c, flat("5b6672"), inside * (1 - slats) * .8)
c = mix(c, flat("98a4ae"), smooth(1.6, 3.2, drip) * .05 + bolts * .4)
save("panel", c, relief + grain * .02, .9, np.clip(.36 + .05 * dirt + .2 * groove, .2, .8), np.clip(.10 + bolts * .6, 0, 1))

# ---- glass: floors 4 m, bays 2 m
fy, fx = (Y * 2) % 1, (X * 4) % 1
spandrel = smooth(.0, .006, fy) * (1 - smooth(.17, .185, fy))
mull = np.maximum(1 - smooth(.022, .034, np.minimum(fx, 1 - fx)), np.maximum(1 - smooth(.006, .013, np.abs(fy - .185)), 1 - smooth(.006, .013, np.minimum(fy, 1 - fy))))
rail = (1 - smooth(.004, .008, np.abs(fy - .47)))
pane = (1 - np.clip(mull + spandrel, 0, 1)) * (1 - rail * .8)
bay, floor = np.floor(X * 4).astype(int), np.floor(Y * 2).astype(int)
tone = rng.uniform(-1, 1, (2, 4))[floor, bay]
sky = smooth(.18, 1.0, fy)
g = mix(flat("16405c"), flat("5fa6c8"), sky * .62 + .10 * soft + .14 * tone)
g = mix(g, flat("a9dcee"), smooth(.35, 1.6, np.sin((X * 4 + Y * 1.2) * np.pi * 2) + soft * .4) * .16)
g = mix(g, flat("24506b"), spandrel)
g = mix(g, flat("cfd9e1"), np.clip(mull, 0, 1))
g = mix(g, flat("9fb4c2"), rail * .7 * (1 - spandrel))
save("glass", g, mull * 1.3 + spandrel * .25 + rail * .3, 1.1, np.clip(.10 + .34 * mull + .22 * spandrel + .03 * dirt, .06, .7), np.clip(.55 * (1 - mull) + .35 * mull, 0, 1), pane)

# ---- deck: hexagons, four across and the rows to match, so the tile closes
cols, rows = 6, 4
hx, hy = X * cols, Y * rows * np.sqrt(3) * (cols / rows / np.sqrt(3))  # squashed a hair so whole hexagons fit


def hexes(u, v):
    s = np.array([1.0, 1.0])
    best, key = None, None
    for k, (ox, oy) in enumerate(((0, 0), (.5, .5))):
        a, b = np.round(u - ox) + ox, np.round(v - oy) + oy
        du, dv = np.abs(u - a), np.abs(v - b)
        d = np.maximum(du + dv * .5, dv * 1.0 + du * .0) if False else np.maximum(du, du * .5 + dv * .866)
        if best is None:
            best, ka, kb = d, a, b
        else:
            t = d < best
            best, ka, kb = np.where(t, d, best), np.where(t, a, ka), np.where(t, b, kb)
    return best, ka, kb


u, v = X * 6, Y * 4
# Distance to the edge of a hexagonal cell: centres at (i, j) and (i+.5, j+.5) with rows sqrt(3) apart.
best1 = best2 = None
for ox, oy in ((0, 0), (.5, .5)):
    a, b = np.round(u - ox) + ox, np.round(v - oy) + oy
    d = np.hypot(u - a, (v - b) * np.sqrt(3) * .9)
    if best1 is None:
        best1, ka, kb, best2 = d, a, b, np.full_like(d, 9)
    else:
        t = d < best1
        best2 = np.where(t, best1, np.minimum(best2, d))
        ka, kb, best1 = np.where(t, a, ka), np.where(t, b, kb), np.where(t, d, best1)
for ox, oy in ((0, 0), (.5, .5)):
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            a, b = np.round(u - ox) + ox + i, np.round(v - oy) + oy + j
            same = (np.abs(a - ka) < .1) & (np.abs(b - kb) < .1)
            best2 = np.where(same, best2, np.minimum(best2, np.hypot(u - a, (v - b) * np.sqrt(3) * .9)))
edge = best2 - best1
joint = 1 - smooth(.018, .05, edge)
bevel = smooth(.03, .16, edge)
kind = np.sin((ka % 6) * 12.9898 + (kb % 4) * 78.233) * 43758.5453
kind = kind - np.floor(kind)
c = mix(flat("c3ccd4"), flat("a7b3bd"), kind)
c = mix(c, flat("8fa0ae"), (kind > .82) * .8)
c *= (1 + .03 * soft + .02 * grain)[..., None]
c = mix(c, flat("7d858c"), smooth(.8, 2.2, dirt) * .25)
c = mix(c, flat("39424b"), joint * .85)
save("deck", c, bevel * .9 + grain * .03, 1.0, np.clip(.42 + .08 * dirt + .2 * joint, .25, .85), np.zeros((N, N)) + .05)

# ---- road
fleck = noise(21, .3, 90)
c = mix(flat("3a4149"), flat("2c3238"), smooth(-1, 1.6, soft))
c *= (1 + .05 * fleck + .03 * grain)[..., None]
c = mix(c, flat("565f68"), smooth(1.9, 2.8, fleck) * .5)
save("road", c, fleck * .12 + soft * .05, .9, np.clip(.72 + .06 * dirt, .5, .95))

# ---- steel
groove = np.maximum.reduce([seam(X, 0, .003), seam(Y, 0, .003), seam(Y, .62, .003), seam(X, .38, .003) * (Y < .62), seam(X, .7, .003) * (Y >= .62)])
brush = noise(31, .9, 20, 400, (.12, 2.4))
tone = np.where(Y < .62, np.where(X < .38, .5, -.3), np.where(X < .7, -.6, .3))
relief = -groove * 1.5 + brush * .03
for x0, y0, x1, y1 in ((.08, .10, .30, .24), (.50, .12, .62, .50), (.12, .72, .58, .90)):
    g_, inside = plate(x0, y0, x1, y1)
    groove = np.maximum(groove, g_ * .8)
    relief += inside * .4 - g_ * .8
c = flat("5d6a77") * (1 + .10 * tone + .05 * brush + .04 * soft)[..., None]
c = mix(c, flat("232a31"), np.clip(groove, 0, 1) * .85)
c = mix(c, flat("8e9aa6"), smooth(1.2, 2.4, dirt) * .35)
save("steel", c, relief, .9, np.clip(.40 + .07 * brush + .05 * dirt, .2, .8), np.clip(.82 - .4 * groove, 0, 1))
