"""python undersea_textures.py <out dir>

Seamless surfaces for the Undersea World: rippled sand, reef rock, coral, mother-of-pearl, ship's timber and weed.
Colours stay close to white, for the models bring their own in their vertices.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from surface_kit import *  # noqa: E402,F403

# Slow drifts only: anything finer would fray the edges they bend.
w1, w2, w3, w4 = noise(101, 3.0, 1, 9), noise(102, 3.0, 1, 9), noise(103, 2.4, 2, 22), noise(104, 2.4, 2, 22)


def cells(n, seed, jitter=.8, sx=0.0, sy=0.0):
    """Nearest and second nearest of n x n scattered points, in cell widths, and a number for each cell."""
    r = np.random.default_rng(seed)
    px, py, tag = r.uniform(.5 - jitter / 2, .5 + jitter / 2, (n, n)), r.uniform(.5 - jitter / 2, .5 + jitter / 2, (n, n)), r.uniform(0, 1, (n, n))
    u, v = ((X + sx) % 1) * n, ((Y + sy) % 1) * n
    gx, gy = np.floor(u).astype(int), np.floor(v).astype(int)
    d1, d2, who = np.full((N, N), 9.0), np.full((N, N), 9.0), np.zeros((N, N))
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            a, b = (gx + dx) % n, (gy + dy) % n
            d = np.hypot(u - gx - dx - px[b, a], v - gy - dy - py[b, a])
            closer = d < d1
            d2 = np.where(closer, d1, np.minimum(d2, d))
            who = np.where(closer, tag[b, a], who)
            d1 = np.where(closer, d, d1)
    return d1, d2, who


# ---- sand: ripples combed by the swell, coarse grains, crumbs of shell. 4 m
phase = Y * 13 + w1 * .42 + w3 * .16
saw = (phase + .13 * np.sin(phase * 2 * np.pi)) % 1
ripple = np.where(saw < .66, saw / .66, (1 - saw) / .34)
ripple = ripple * ripple * (3 - 2 * ripple) * (.55 + .45 * smooth(-1.1, .9, noise(106, 2.6, 1, 9)))
grain, coarse = noise(107, .5, 120, 500), noise(108, 1.2, 40, 400)
sand = mix(flat("cfc4b0"), flat("fff6e2"), np.clip(ripple * .85 + .12 + coarse * .06, 0, 1))
sand *= (1 + .060 * grain)[..., None]
sand = mix(sand, flat("b3a58d"), smooth(.4, 2.0, noise(109, 2.6, 1, 30)) * .40)
d1, _, who = cells(34, 110, .9)
crumb = smooth(.17, .11, d1 + coarse * .015) * (who > .80)
sand = mix(sand, np.where((who > .93)[..., None], flat("f7c9b4"), np.where((who > .87)[..., None], flat("8d8473"), flat("fffdf4"))), crumb * .85)
save("sand", sand, ripple * 2.6 + grain * .045 + coarse * .05 + crumb * .45, 2.0, np.clip(.86 + .05 * coarse - .25 * crumb, .4, 1))

# ---- reef rock: pitted limestone with crusts of pink and ochre weed. 3 m
lump, fine = noise(121, 3.0, 2, 120), noise(122, 1.8, 16, 300)
knob1, knob2, _ = cells(9, 128, .95, .0)
knob = smooth(.75, .0, knob1 + w3 * .06) + .5 * smooth(.6, .0, cells(21, 129, .95)[0])
pit1, pit2, _ = cells(22, 123, .9)
pits = smooth(.36, .08, pit1 + fine * .07 + lump * .05) * smooth(-.6, .8, noise(124, 2.2, 1, 12))
crust = smooth(.2, .7, noise(125, 3.0, 2, 60) + fine * .06)
crust2 = smooth(.7, 1.2, noise(126, 3.0, 2, 70) + fine * .06)
rock = mix(flat("d8d4cb"), flat("8d8b88"), smooth(-1.4, 1.6, lump + .3 * fine))
rock *= (.66 + .30 * np.clip(knob, 0, 1.2))[..., None]
rock = mix(rock, flat("e3a9b4"), crust * .62)
rock = mix(rock, flat("d9bf7c"), crust2 * .60)
rock = mix(rock, flat("7fa07a"), smooth(.7, 1.6, noise(127, 2.2, 2, 120)) * .55)
rock = mix(rock, flat("3f4246"), pits * .80)
rock *= (1 + .06 * fine)[..., None]
save("reefrock", rock, lump * 1.5 + knob * 3.2 + fine * .10 - pits * 2.0 + crust * .35 + crust2 * .3, 1.6, np.clip(.82 + .06 * lump - .12 * crust, .45, 1))

# ---- coral: cups of polyps, each with its star of ridges. 1 m
d1, d2, who = cells(24, 131, .62)
wall_ = smooth(.30, .03, d2 - d1)
cup = smooth(.42, .12, d1)
ray = noise(132, 1.0, 60, 300)
coral = mix(flat("f4f0ea"), flat("ffffff"), wall_)
coral = mix(coral, flat("a69a98"), cup * .72)
coral = mix(coral, flat("fffef6"), smooth(.11, .05, d1) * .55)
coral *= (.93 + .10 * who)[..., None]
coral *= (1 + .045 * ray)[..., None]
save("coral", coral, wall_ * .75 - cup * .70 + smooth(.12, .04, d1) * .35 + ray * .05, 1.5, np.clip(.60 + .10 * cup + .04 * ray, .3, .95))

# ---- shell: growth lines across, fine ribs along, clouds of nacre. 2 m
line = noise(141, 1.5, 3, 260, (4, .22))
band = noise(142, 2.6, 1, 60, (3, .3))
rib = np.abs(np.sin(np.pi * 20 * X + w3 * .10)) ** .7
cloud = noise(143, 3.0, 1, 12)
chalk = smooth(.8, 2.0, noise(144, 2.0, 2, 160))
nacre = mix(flat("fff8f0"), flat("e6d3cf"), smooth(-1.2, 1.5, band + .35 * line))
nacre = mix(nacre, flat("d7e6ea"), smooth(.1, 1.6, cloud) * .55)
nacre = mix(nacre, flat("f7dfe6"), smooth(.1, 1.6, -cloud) * .55)
nacre = mix(nacre, flat("b7ab9e"), np.clip(smooth(.9, 2.2, line) * .55 + chalk * .40, 0, 1))
nacre *= (.90 + .10 * rib)[..., None]
save("shell", nacre, rib * .55 + line * .16 + band * .30 + chalk * .12, 1.0, np.clip(.26 + .05 * line + .34 * chalk, .14, .85))

# ---- ship's timber, long under water: six planks to 3 m, the grain along u
rows = 6
rng = np.random.default_rng(151)
v = (Y + .0022 * w1) % 1 * rows
r = np.floor(v).astype(int) % rows
off, tone = rng.uniform(0, 1, rows)[r], rng.uniform(-1, 1, rows)[r]
long_ = noise(152, 1.9, 1, 420, (3.2, .28))
streak = warp(long_, off * .5, off * .37)
ring = np.sin((noise(153, 2.6, 1, 60, (2.4, .34)) * 2.6 + off * 9) * 2.4)
seam = smooth(.035, .0, np.minimum(v % 1, 1 - v % 1))
butt = smooth(.0032, .0, np.abs((X + off) % 1 - .5)) * (1 - seam)
rot = smooth(.5, 1.8, noise(154, 2.3, 1, 120, (1.8, .7)))
wood = mix(flat("f2e3cd"), flat("a98d70"), smooth(-1.5, 1.7, streak + .45 * ring))
wood *= (1 + .10 * tone)[..., None]
wood = mix(wood, flat("8fa58c"), smooth(.3, 1.7, noise(155, 2.4, 1, 60)) * .42)
wood = mix(wood, flat("6a5a4c"), rot * .50)
wood = mix(wood, flat("2c241f"), np.clip(seam * .92 + butt * .9, 0, 1))
d1, _, who = cells(26, 156, .9)
barn = (who > .84) * smooth(.8, 1.5, noise(157, 2.2, 1, 12) + 1.0)
ringb, hole = smooth(.36, .28, d1) * barn, smooth(.15, .09, d1) * barn
wood = mix(wood, flat("e9e4d8"), ringb * .9)
wood = mix(wood, flat("4c443d"), hole * .9)
nail = smooth(.006, .003, np.hypot(((X + off) % 1 - .5) / 1 - np.sign((X + off) % 1 - .5) * .018, (v % 1 - .5) / rows * .9))
wood = mix(wood, flat("5b4c43"), nail * .9)
save("shipwood", wood, streak * .30 + ring * .12 - seam * 2.2 - butt * 1.8 - rot * .45 + ringb * 1.6 - hole * 2.2, 1.4, np.clip(.72 + .07 * streak + .12 * rot, .4, 1))

# ---- weed: soft ribs along the blade, blotches, the odd nibble of pale crust. 1 m
vein = np.abs(np.sin(np.pi * 12 * X + w3 * .5)) ** .35
fibre = noise(161, 1.4, 4, 400, (1, .10))
weed = mix(flat("b9bd9c"), flat("fffff0"), np.clip(vein * .8 + .1 * fibre, 0, 1))
weed = mix(weed, flat("96804f"), smooth(.5, 2.2, noise(162, 2.8, 2, 60)) * .45)
weed = mix(weed, flat("f4efe0"), smooth(1.6, 2.3, noise(163, 1.6, 10, 200)) * .8)
save("weed", weed, vein * .9 + fibre * .10, .9, np.clip(.46 + .06 * fibre, .25, .8))
