"""python olympus_textures.py <out dir>  (Blender's own python has numpy; images are written as raw RGB for pack-textures.mjs)

Seamless surfaces for the Sky City: marble, ashlar, cliff, gilding, bronze, roof tile and mosaic.
Each gives colour, a normal from the same relief, and roughness / metalness.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from surface_kit import *  # noqa: E402,F403

# ---- polished marble: soft clouds, a web of grey veins and a few warm gold ones
w1, w2, w3, w4 = noise(1, 3.2), noise(2, 3.2), noise(3, 2.6), noise(4, 2.6)
base = noise(5, 2.6)
grain = noise(6, .8, 40)


def veins(seed, width, push):
    f = warp(noise(seed, 3.6, 1, 60), w1 * push + w3 * push * .35, w2 * push + w4 * push * .25)
    return np.exp(-np.abs(f) / width)


big, fine, gold = veins(11, .075, .035), veins(12, .05, .05), veins(13, .035, .045)
strength = smooth(-.6, 1.2, noise(14, 2.6, 1, 8))
marble = mix(flat("f3ede2"), flat("ded6c9"), smooth(-.8, 2.2, base))
marble = mix(marble, flat("fffaf0"), smooth(.2, 1.8, -base) * .7)
marble = mix(marble, flat("8f8c8a"), np.clip(big * (.25 + .75 * strength) * .85, 0, 1))
marble = mix(marble, flat("b9b1a6"), np.clip(fine * smooth(-.2, 1.3, noise(15, 2.4, 1, 9)) * .7, 0, 1))
marble = mix(marble, flat("cda566"), np.clip(gold * smooth(.5, 1.6, noise(16, 2.4, 1, 6)) * .75, 0, 1))
marble *= (1 + .012 * grain)[..., None]
save("marble", marble, base * .12 + grain * .035 - big * strength * .25, .55, np.clip(.36 + .06 * noise(17, 2) + .05 * big, .2, .7))

# ---- ashlar: the same stone cut into weathered blocks
rows, cols = 6, 4
rng = np.random.default_rng(21)
wob = noise(22, 2.4, 1, 60) * .0016
v = (Y + wob) % 1 * rows
r = np.floor(v).astype(int) % rows
u = ((X + warp(wob, .3, .1)) % 1 * cols + (r % 2) * .5 + np.array([.0, .13, -.08, .06, -.12, .03])[r]) % cols
c = np.floor(u).astype(int) % cols
du, dv = np.minimum(u % 1, 1 - u % 1) / cols, np.minimum(v % 1, 1 - v % 1) / rows
edge = np.minimum(du, dv) + noise(23, 1.8, 8, 200) * .0011
joint = smooth(.0012, .0052, edge)
tone = rng.uniform(-1, 1, (rows, cols))[r, c]
warm = rng.uniform(0, 1, (rows, cols))[r, c]
pits = smooth(1.25, 2.3, noise(24, 1.1, 20, 300))
ash = marble.copy()
ash = mix(ash * .965, flat("e6d7bd"), .30 + .25 * warm)
ash *= (1 + .055 * tone)[..., None]
stain = smooth(.3, 2.0, noise(25, 2.8, 1, 40, (2.2, .7)))
ash = mix(ash, flat("b29f80"), stain * .42)
ash = mix(ash, flat("93876f"), (1 - joint) * .78)
ash = mix(ash, flat("a59779"), pits * .5)
relief = joint * 1.5 + noise(26, 1.6, 4, 300) * .10 - pits * .45 + tone * .10 * joint
save("ashlar", ash, relief, 1.5, np.clip(.62 + .09 * noise(27, 1.6) + .16 * (1 - joint), .4, .95))

# ---- cliff: bedded limestone, cracked and lichened
bed = noise(31, 2.8, 1, 80, (1.6, .30))
crack = np.exp(-np.abs(warp(noise(32, 3.4, 1, 60, (.6, 1.3)), w1 * .04, w2 * .03)) / .07)
cleft = np.exp(-np.abs(warp(noise(37, 3.2, 2, 50, (.8, .8)), w3 * .02, w4 * .03)) / .045)
rough_ = noise(33, 2.7, 2, 400)
fine_ = noise(38, 1.6, 30, 400)
step = (Y * 5 + bed * .20 + w3 * .10) % 1
ledge = smooth(0, .12, step) * (1 - .55 * step)
cliff = mix(flat("cbbb9d"), flat("93897b"), smooth(-1.3, 1.5, rough_ * .6 + bed * .8))
cliff = mix(cliff, flat("e0d3b6"), smooth(.3, 1.7, noise(34, 2.6, 2, 90)) * .6)
cliff = mix(cliff, flat("b08a62"), smooth(.5, 1.9, noise(35, 2.8, 1, 30, (2.2, 1))) * .5)
cliff *= (.80 + .22 * ledge)[..., None]
cliff = mix(cliff, flat("4c463f"), np.clip(crack * .7 + cleft * .5, 0, .85))
cliff = mix(cliff, flat("808a55"), smooth(1.0, 2.2, noise(36, 2.2, 3, 160)) * .5)
cliff *= (1 + .03 * fine_)[..., None]
save("cliff", cliff, rough_ * 1.0 + bed * .7 + ledge * 1.6 - crack * 2.2 - cleft * 1.2 + fine_ * .05, 1.5, np.clip(.86 + .06 * rough_, .6, 1))

# ---- gilding and old bronze
beat = noise(41, 1.6, 6, 60)
wear = smooth(.7, 2.1, noise(42, 2.0, 2, 200))
goldc = mix(flat("f6c665"), flat("d9963a"), smooth(-1, 2, noise(43, 2.4, 1, 60)))
goldc = mix(goldc, flat("8a5a26"), wear * .55)
save("gold", goldc, beat * .16 - wear * .12, .55, np.clip(.27 + .07 * beat + .30 * wear, .16, .8), 1 - wear * .45)
verd = smooth(-.1, 1.3, noise(51, 2.2, 1, 120) + .5 * noise(52, 1.4, 10, 300))
bronze = mix(flat("9c6b3c"), flat("6d4627"), smooth(-1, 2, noise(53, 2)))
bronze = mix(bronze, mix(flat("5f9a86"), flat("86bda4"), smooth(-1, 1.5, noise(54, 1.6, 4))), verd * .72)
save("bronze", bronze, noise(55, 1.6, 4, 260) * .22 + verd * .25, .9, np.clip(.38 + .42 * verd, .2, .95), 1 - verd * .85)

# ---- roof: flat pans under rounded cover tiles; the tile rows run down the slope (v)
cn, rn = 5, 5
uu, vv = X * cn % 1, (Y + wob) * rn % 1
cell = rng.uniform(-1, 1, (rn, cn))[np.floor((Y + wob) % 1 * rn).astype(int) % rn, np.floor(X * cn).astype(int) % cn]
d = np.abs(uu - .5)
cover = np.sqrt(np.clip(1 - (d / .20) ** 2, 0, 1)) * .20
pan = np.where(d > .20, (d - .20) * .12, 0)
lap = smooth(0, .10, vv) * (1 - .35 * vv)
h = np.maximum(cover * 2.6, pan) + lap * .22
tile = mix(flat("c9744c"), flat("a95335"), smooth(-1, 1, cell + .4 * noise(61, 2)))
tile = mix(tile, flat("e0a27a"), smooth(.5, 1.9, noise(62, 2.0, 2, 120)) * .5)
tile = mix(tile, flat("6f5a48"), smooth(.9, 2.2, noise(63, 1.9, 2, 160)) * .55)
tile *= (.60 + .40 * smooth(0, .07, vv) * smooth(0, .05, np.abs(d - .20) + cover))[..., None]
save("roof", tile, h * 2.4 + noise(64, 1.6, 8, 300) * .05, 2.2, np.clip(.78 + .07 * noise(65, 1.6), .5, 1))

# ---- mosaic: small stones; colour comes from the model, this gives the tesserae
t = 40
jit = rng.uniform(-.14, .14, (t, t, 2))
gi, gj = np.floor(X * t).astype(int) % t, np.floor(Y * t).astype(int) % t
fu, fv = X * t % 1 + jit[gj, gi, 0] - .5, Y * t % 1 + jit[gj, gi, 1] - .5
stone = smooth(.5, .40, np.maximum(np.abs(fu), np.abs(fv)) + .02 * noise(71, 1.4, 20))
shade = rng.uniform(.80, 1.08, (t, t))[gj, gi]
mos = flat("ffffff") * shade[..., None]
mos = mix(flat("9a8d78"), mos, stone)
save("mosaic", mos, stone * .9 + rng.uniform(-.2, .2, (t, t))[gj, gi] * stone, 1.0, np.clip(.75 - .38 * stone, .25, 1))

# ---- a band of running key pattern, painted and gilded on marble: two units to the tile
key = ["............", "############", "............", ".##########.", ".#........#.", ".#.######.#.", ".#.#....#.#.", ".#.#.####.#.", ".#.#......#.", "##.########.", "............", "############"]
g = np.array([[ch == "#" for ch in row] for row in key], float)
gi, gj = (X * 24).astype(int) % 12, (Y * 12).astype(int) % 12
k1 = np.fft.fftfreq(N) * N
soft = np.real(np.fft.ifft2(np.fft.fft2(g[gj, gi]) * np.exp(-(k1[None, :] ** 2 + k1[:, None] ** 2) / 2 / 110 ** 2)))
lines = ((gj == 1) | (gj == 11)).astype(float)
fade = smooth(.9, 2.2, noise(81, 1.8, 3, 240))
shape = smooth(.35, .65, soft)
key_c = mix(marble, flat("1f4f7a"), shape * (1 - lines) * (1 - .75 * fade))
key_c = mix(key_c, goldc, shape * lines)
save("key", key_c, soft * .9 + grain * .03, .8, np.clip(.42 - .12 * soft * lines + .1 * fade, .2, .8), shape * lines * .95)
