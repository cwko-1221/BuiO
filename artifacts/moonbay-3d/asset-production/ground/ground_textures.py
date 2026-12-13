"""python ground_textures.py <out dir>

Seamless surfaces for the ground of Moonbay Coast: meadow, trodden earth, cobbles and cut stone, and one fine
grain shared by every wall. Colour is stored as it is; the second image holds the slope in red and green and the
height in blue, so that grass can stand over a kerb and pebbles show through it.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "realms"))
from surface_kit import *  # noqa: E402,F403

OUT = Path(sys.argv[-1])


def store(name, colour, height, depth):
    """height runs 0..1; depth scales the slope."""
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * depth * N / 512
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * depth * N / 512
    inv = 1 / np.sqrt(gx * gx + gy * gy + 1)
    packed = np.stack([-gx * inv * .5 + .5, -gy * inv * .5 + .5, np.clip(height, 0, 1)], -1)
    for kind, a in (("color", colour), ("relief", packed)):
        (OUT / f"{name}-{kind}.rgb").write_bytes((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8).tobytes())
    print(name)


def unit(a):
    lo, hi = np.percentile(a, 1), np.percentile(a, 99)
    return np.clip((a - lo) / (hi - lo), 0, 1)


def cells(n, seed, jitter=.8, bend=None):
    """Nearest and second nearest of n x n scattered points, a number for each cell, and the way to its middle."""
    r = np.random.default_rng(seed)
    px, py, tag = r.uniform(.5 - jitter / 2, .5 + jitter / 2, (n, n)), r.uniform(.5 - jitter / 2, .5 + jitter / 2, (n, n)), r.uniform(0, 1, (n, n))
    bx, by = bend if bend else (0, 0)
    u, v = ((X + bx) % 1) * n, ((Y + by) % 1) * n
    gx, gy = np.floor(u).astype(int), np.floor(v).astype(int)
    pts = []
    for dy in (-2, -1, 0, 1, 2):
        for dx in (-2, -1, 0, 1, 2):
            a, b = (gx + dx) % n, (gy + dy) % n
            pts.append((u - gx - dx - px[b, a], v - gy - dy - py[b, a], tag[b, a]))
    d = np.stack([np.hypot(p[0], p[1]) for p in pts])
    order = np.argsort(d, 0)[:2]
    pick = lambda k, f: np.take_along_axis(np.stack([p[f] for p in pts]), order[k][None], 0)[0]
    ax, ay, bx_, by_ = pick(0, 0), pick(0, 1), pick(1, 0), pick(1, 1)
    # True distance to the border between the two, so joints keep one width.
    border = ((bx_ ** 2 + by_ ** 2) - (ax ** 2 + ay ** 2)) / (2 * np.hypot(ax - bx_, ay - by_) + 1e-6)
    return np.take_along_axis(d, order[:1], 0)[0], border, pick(0, 2), ax, ay


rng = np.random.default_rng(2026)

# ---- meadow: tens of thousands of separate blades laid over one another. 3 m
tall = np.full(N * N, -1.0)
tone = np.zeros((N * N, 3))
drift = noise(301, 2.8, 1, 8)
thick = noise(302, 2.4, 2, 30)
greens = np.array([col(c) for c in ("46652a", "54782f", "668c38", "7ba043", "93b452", "aebf63", "c3bd77")])
for layer, (count, length, width, lift) in enumerate(((26000, 30, 2.6, .0), (26000, 36, 2.4, .22), (22000, 42, 2.1, .45), (9000, 50, 1.7, .62))):
    x0, y0 = rng.uniform(0, N, count), rng.uniform(0, N, count)
    here = drift[y0.astype(int), x0.astype(int)]
    way = rng.uniform(0, 2 * np.pi, count) * .75 + here * .8
    bend, size = rng.normal(0, .9, count), length * rng.uniform(.55, 1.25, count) * (1 + .12 * thick[y0.astype(int), x0.astype(int)])
    shade = np.clip(layer * .95 + rng.normal(1.0, .95, count) + here * .45, 0, 5.99)
    shade = np.where(rng.uniform(0, 1, count) < .035, 6, shade)
    k = shade.astype(int)
    base = greens[k] + (greens[np.minimum(k + 1, 6)] - greens[k]) * (shade - k)[:, None] * (k < 6)[:, None]
    up = lift + rng.uniform(0, .30, count)
    for t in np.linspace(0, 1, int(length * 1.6)):
        a = way + bend * t
        cx, cy = x0 + np.cos(a) * size * t, y0 + np.sin(a) * size * t
        w = width * (1 - t) ** .6
        for s in (-1, -.5, 0, .5, 1):
            ix, iy = (cx - np.sin(a) * w * s).astype(int) % N, (cy + np.cos(a) * w * s).astype(int) % N
            at = iy * N + ix
            h = up + .26 * np.sin(np.pi * min(1, t * .9 + .1)) - abs(s) * .05
            order = np.argsort(h)
            at, hh = at[order], h[order]
            top = hh > tall[at]
            at, hh, who = at[top], hh[top], order[top]
            tall[at] = hh
            # Paler along the midrib and towards the tip.
            tone[at] = base[who] * (.74 + .34 * t + .10 * (s == 0))
tall = tall.reshape(N, N)
grass_h = unit(np.where(tall < 0, 0, tall))
meadow = tone.reshape(N, N, 3)
meadow = np.where((tall < 0)[..., None], col("3c4a22"), meadow)
meadow *= (.62 + .46 * grass_h)[..., None]
# Clover in the shorter patches.
d, _, who, ax, ay = cells(30, 303, .9)
turn = np.arctan2(ay, ax) + who * 6.28
leaf = (d < .30 * (.62 + .38 * np.abs(np.cos(turn * 1.5)))) & (who > .74) & (thick < .5)
meadow = np.where(leaf[..., None], mix(flat("5f8f42"), flat("a4c47c"), smooth(.03, .0, np.abs(d - .15))) * (.8 + .25 * who)[..., None], meadow)
grass_h = np.where(leaf, np.maximum(grass_h, .72), grass_h)
store("meadow", meadow, grass_h, 2.4)

# ---- earth: trodden clay, fine grit, and pebbles pressed into it. 3 m
bed, fine, grit = noise(311, 2.9, 2, 90), noise(312, 1.5, 20, 400), noise(313, .7, 120, 500)
earth = mix(flat("b98d62"), flat("8f6a48"), smooth(-1.3, 1.6, bed + .3 * fine))
earth = mix(earth, flat("d3ab7c"), smooth(.3, 1.8, noise(314, 2.6, 1, 40)) * .55)
earth *= (1 + .075 * grit + .03 * fine)[..., None]
h = .34 + .085 * bed + .030 * fine + .014 * grit
crack = np.exp(-np.abs(noise(315, 2.8, 4, 60)) / .028) * smooth(.2, 1.4, noise(316, 2.4, 1, 10))
earth = mix(earth, flat("5f4630"), crack * .55)
h -= crack * .10
for n, seed, keep, big in ((15, 317, .70, .34), (34, 318, .62, .36), (70, 319, .55, .38)):
    d, _, who, ax, ay = cells(n, seed, .8, (fine * .0007, grit * .0003))
    size = big * (.45 + .75 * ((who * 97) % 1))
    r = np.hypot(ax, ay * (1 + .5 * ((who * 31) % 1))) / size
    on = (who > keep) & (r < 1)
    dome = np.sqrt(np.clip(1 - r * r, 0, 1))
    stone = mix(mix(flat("cdbfa8"), flat("9d8f80"), (who * 53) % 1), flat("c79a78"), ((who * 17) % 1 > .7) * .6)
    stone *= (.70 + .38 * dome + .05 * fine)[..., None]
    earth = np.where(on[..., None], stone, earth * (1 - .40 * smooth(1.45, 1.0, r) * (who > keep))[..., None])
    h = np.where(on, .42 + dome * (7.5 / n) * .62, h)
store("earth", earth, np.clip(h, 0, 1), 2.6)

# ---- cobbles: worn fieldstones set close, with sand and moss between. 3 m
soft = (noise(321, 2.4, 2, 20) * .006, noise(322, 2.4, 2, 20) * .006)
d, border, who, ax, ay = cells(9, 323, .70, soft)
grain, pock = noise(324, 1.4, 20, 400), noise(325, 2.0, 6, 120)
edge = border + .010 * grain + .012 * pock
face = smooth(.030, .17, edge)
crown = np.clip(1 - (d / .62) ** 2, 0, 1)
tint = [flat(c) for c in ("e2cfae", "d2b88f", "c8b59c", "e9dcc2", "bfa98c", "d8bd9e")]
pickc = (who * 5.999).astype(int)
stone = np.zeros((N, N, 3))
for i, c in enumerate(tint):
    stone = np.where((pickc == i)[..., None], c, stone)
stone *= (.90 + .16 * ((who * 41) % 1) + .045 * grain + .04 * pock)[..., None]
stone = mix(stone, flat("a58f72"), smooth(.7, 2.0, noise(326, 2.2, 3, 160)) * .5)
joint = mix(flat("a98f68"), flat("7c8350"), smooth(-.2, .9, noise(327, 2.4, 2, 30)) * .75) * (.78 + .12 * noise(328, 1.0, 60, 500))[..., None]
cob = mix(joint, stone * (.80 + .24 * face)[..., None], smooth(.018, .055, edge))
store("cobble", cob, np.clip(.16 + face * .46 + crown * .22 * face + .022 * grain + .020 * pock, 0, 1), 3.0)

# ---- slab: one broad face of honed limestone, for paving whose joints the game draws itself. 2 m
cloud, line = noise(331, 2.8, 1, 60), noise(332, 2.2, 2, 200, (.5, 1.8))
pit = smooth(1.5, 2.6, noise(333, 1.3, 12, 260))
slab = mix(flat("f3e6d2"), flat("cdb898"), smooth(-1.5, 1.8, cloud * .7 + line * .5))
slab = mix(slab, flat("b59a78"), smooth(.9, 2.2, noise(334, 2.4, 1, 90)) * .45)
slab *= (1 + .035 * noise(335, .8, 80, 500))[..., None]
slab = mix(slab, flat("7d6a54"), pit * .6)
store("slab", slab, np.clip(.60 + .050 * cloud + .030 * line + .018 * noise(336, .9, 60, 500) - .30 * pit, 0, 1), 2.6)

# ---- grain for walls: trowelled plaster and dressed stone. 2 m. Blue is how light or dark it has weathered.
trowel, sandy = noise(341, 2.3, 3, 120, (1.5, .8)), noise(342, .9, 40, 420)
chip = smooth(1.5, 2.3, noise(343, 2.0, 4, 120))
wall = np.clip(.60 + .060 * trowel + .030 * sandy - .22 * chip, 0, 1)
gx, gy = np.roll(wall, -1, 1) - np.roll(wall, 1, 1), np.roll(wall, -1, 0) - np.roll(wall, 1, 0)
age = np.clip(.5 + .16 * noise(344, 2.4, 1, 60) + .07 * trowel + .035 * sandy - .28 * chip, 0, 1)
(OUT / "grain-relief.rgb").write_bytes((np.clip(np.stack([.5 - gx * 5.5, .5 - gy * 5.5, age], -1), 0, 1) * 255 + .5).astype(np.uint8).tobytes())
print("grain")
