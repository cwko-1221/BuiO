"""Seamless textures from periodic noise: shared by the Sky City and the Undersea World."""
import sys
from pathlib import Path

import numpy as np

OUT = Path(sys.argv[-1])
OUT.mkdir(parents=True, exist_ok=True)
N = 1024
Y, X = np.mgrid[0:N, 0:N] / N


def noise(seed, beta=2.0, lo=1, hi=400, stretch=(1, 1)):
    """Periodic noise with a 1/f^beta spectrum, normalised to mean 0 and deviation 1."""
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(N) * N
    k = np.hypot(f[None, :] * stretch[0], f[:, None] * stretch[1])
    amp = np.where((k >= lo) & (k <= hi), np.maximum(k, 1e-6) ** (-beta / 2), 0)
    field = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * amp).real
    return (field - field.mean()) / field.std()


def warp(a, dx, dy):
    """Sample a periodic field displaced by dx, dy (in tiles), bilinear."""
    u, v = ((X + dx) % 1) * N, ((Y + dy) % 1) * N
    i, j = u.astype(int), v.astype(int)
    fu, fv = u - i, v - j
    i, j, i1, j1 = i % N, j % N, (i + 1) % N, (j + 1) % N
    return (a[j, i] * (1 - fu) + a[j, i1] * fu) * (1 - fv) + (a[j1, i] * (1 - fu) + a[j1, i1] * fu) * fv


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def col(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def flat(h):
    return np.ones((N, N, 1)) * col(h)


def save(name, colour, height, depth, rough, metal=None):
    """height in tiles-of-relief; depth scales the slope."""
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * depth * N / 512
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * depth * N / 512
    n = np.stack([-gx, gy, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    metal = np.zeros((N, N)) if metal is None else metal
    orm = np.stack([np.ones((N, N)), rough, metal], -1)
    for kind, a in (("color", colour), ("normal", n * .5 + .5), ("orm", orm)):
        (OUT / f"{name}-{kind}.rgb").write_bytes((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8).tobytes())
    print(name)
