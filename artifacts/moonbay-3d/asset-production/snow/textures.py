"""python textures.py <out dir>: seamless surfaces of the Snow Kingdom (Blender's own python has numpy).

snow   wind-packed powder: soft ripples, small drifts and grain      3 m a repeat
ice    clear blue ice with white flaws running through it            4 m
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "realms"))
import surface_kit as kit  # noqa: E402
from surface_kit import N, X, Y, flat, mix, noise, np, smooth, warp  # noqa: E402

drift, soft, grain, fine = noise(1, 3.0, 1, 24, (1.0, 2.6)), noise(2, 2.4, 3, 90), noise(3, .7, 60, 420), noise(4, 1.6, 12, 200)
ripple = np.sin((Y * 11 + .35 * warp(drift, .1, .2)) * 2 * np.pi)
ripple = np.where(ripple > 0, ripple ** .7, -np.abs(ripple) ** 1.4) * smooth(-.9, .8, soft)
height = drift * 1.5 + ripple * .75 + soft * .55 + fine * .22 + grain * .10
tone = np.clip(.5 + .16 * height, 0, 1)
kit.save("snow", mix(flat("dfe9f7"), flat("ffffff"), smooth(.15, .75, tone)) * (1 - .025 * np.maximum(0, grain - 1))[..., None], height, .62, np.clip(.86 - .10 * smooth(1.2, 2.4, grain), 0, 1))

# Flaws: the borders of irregular cells, some sharp and white, most faint.
rng = np.random.default_rng(12)


def borders(count, seed):
    r = np.random.default_rng(seed)
    points = r.random((count, 2))
    a, b = np.full((N, N), 9.0), np.full((N, N), 9.0)
    wx, wy = X + .012 * soft, Y + .012 * fine
    for px, py in points:
        d = np.hypot((wx - px + .5) % 1 - .5, (wy - py + .5) % 1 - .5)
        b = np.where(d < a, a, np.minimum(b, d))
        a = np.minimum(a, d)
    return b - a


big, small = borders(13, 5), borders(60, 6)
cloud = smooth(-.4, 1.6, noise(21, 2.6, 1, 30))
crack = (1 - smooth(.001, .009, big)) * smooth(-.8, .6, noise(22, 2, 1, 8)) + .45 * (1 - smooth(.0005, .005, small)) * smooth(-.1, 1, noise(23, 2, 1, 10))
deep = mix(flat("93cbea"), flat("c9e9f8"), smooth(-1.4, 1.4, noise(24, 2.8, 1, 40)))
bubbles = smooth(2.4, 3.0, noise(25, .9, 40, 200))
colour = mix(mix(deep, flat("ecf8fe"), cloud * .55), flat("ffffff"), np.clip(crack + bubbles * .5, 0, 1) * .85)
kit.save("ice", colour, noise(26, 3, 1, 30) * .8 - crack * .5 + fine * .05, .5, np.clip(.16 + .22 * cloud + .4 * crack, 0, 1))
