"""Generate the landscape: height, habitats, tidal creeks, relief, waves and noise."""

import gzip

import cv2
import numpy as np
from scipy import ndimage as nd

from common import out, write_binary

N = 1536
CELL = 4.0
rng = np.random.default_rng(5)


def fbm(L, seed, oct=4, gain=0.5, N=N, cell=CELL, tile=False):
    r = np.random.default_rng(seed)
    out = np.zeros((N, N))
    a = 1
    s = 0
    for o in range(oct):
        l = L / 2**o / cell
        if tile:
            k = max(1, round(N / l))
            g = r.normal(size=(k, k))
            g = np.pad(g, 2, mode="wrap")
            big = nd.zoom(g, (N / k), order=3)[int(round(2 * N / k)) :][:N, int(round(2 * N / k)) :][:, :N]
        else:
            k = int(N / l) + 4
            g = r.normal(size=(k, k))
            yy, xx = np.mgrid[0:N, 0:N] / l + 1.0
            big = nd.map_coordinates(g, [yy, xx], order=3)
        out += a * big
        s += a * a
        a *= gain
    return out / np.sqrt(s) / 0.62


ax = (np.arange(N) + 0.5) * CELL - N * CELL / 2
X, Z = np.meshgrid(ax, ax)  # row=z
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
wob = fbm(260, 1, 3) * 14
cx = -330 + 150 * np.sin(Z / 430 + 0.6) + 90 * np.sin(Z / 910 + 2.1) + np.where(Z > 500, (Z - 500) * 0.10, 0)
hw = 20 + 10 * sm(-2500, 200, Z) + 260 * sm(700, 2100, Z) ** 1.5 + 1500 * sm(1900, 3000, Z) ** 1.4
dr = np.abs(X - cx + wob) - hw + wob * 0.5  # distance from river edge (m), negative in water
# tidal creeks through the mangrove
cr = np.zeros((N, N), np.uint8)


def path(p, ang, L, w, depth):
    p = np.array(p, float)
    for i in range(int(L / 6)):
        ang += rng.normal(0, 0.16)
        q = p + 6 * np.array([np.cos(ang), np.sin(ang)])
        t = i * 6 / L
        ww = w * (1 - 0.8 * t)
        cv2.line(
            cr,
            tuple(int(v) for v in (p / CELL + N / 2) * 16),
            tuple(int(v) for v in (q / CELL + N / 2) * 16),
            255,
            max(1, int(round(ww / CELL))),
            cv2.LINE_AA,
            4,
        )
        p = q
        if depth and rng.random() < 0.018 * 6 / (4):
            path(p, ang + rng.choice([-1, 1]) * rng.uniform(0.6, 1.2), L * (1 - t) * 0.6, ww * 0.6, depth - 1)


for z, s in [(820, 1), (1010, -1), (1180, 1), (1400, -1), (1530, 1), (1760, -1), (1900, 1), (2050, -1)]:
    c = -330 + 150 * np.sin(z / 430 + 0.6) + 90 * np.sin(z / 910 + 2.1) + (z - 500) * 0.10
    path(
        (c, z),
        0 if s > 0 else np.pi,
        900 + rng.uniform(0, 300) + (260 * float(sm(700, 2100, z)) ** 1.5),
        26,
        2,
    )
dc = nd.distance_transform_edt(cr < 128) * CELL - 1
# masks
mang = sm(560, 860, Z + fbm(300, 3, 3) * 70) * (
    1 - sm(620, 900, np.abs(X - cx) - hw * 0.9 + fbm(240, 4, 3) * 110)
)
sx, sz = -700, -330
sd = np.hypot((X - sx) / 1.15, (Z - sz) / 1.0) + fbm(330, 6, 4) * 85
swamp = 1 - sm(300, 430, sd)
swamp = np.maximum(
    swamp, (1 - sm(40, 150, dr + fbm(170, 8, 3) * 35)) * (1 - mang) * sm(-3000, -2600, Z) * 0.8 * (X < cx)
)
swamp *= 1 - mang
up = sm(20, 340, dr) * (1 - swamp) * (1 - mang)
hill = (
    np.clip(22 + 20 * fbm(620, 9, 5, 0.48) + 10 * fbm(230, 10, 3), 3, None)
    + 70
    * sm(900, 3000, np.hypot(X * 0.9, Z + 400))
    * np.clip(1 + 0.8 * fbm(1100, 12, 3), 0, 3)
    * (1 - sm(300, 1900, Z))
    + 40 * sm(1100, 2800, X) * np.clip(1 + fbm(900, 13, 3), 0, 2.5)
)
d0 = np.hypot(X - 0, Z - 0)
hill = hill + 16 * np.exp(-((d0 / 260) ** 2))
hill = np.where(hill > 70, 70 + 90 * (1 - np.exp(-(hill - 70) / 90)), hill)
h = 1.3 + up * hill * (0.25 + 0.75 * sm(100, 700, dr))
h = h * (1 - swamp) + swamp * (-0.10 + 0.16 * fbm(60, 14, 3))
pool = sm(0.75, 1.5, fbm(95, 15, 3) + 0.5 * fbm(40, 16, 2))
h -= swamp * pool * 1.5  # open blackwater pools
h = h * (1 - mang) + mang * (0.16 + 0.16 * fbm(70, 17, 3))
h = np.where(
    mang > 0.05, np.minimum(h, h * 0 + (-2.0 + sm(0, 16, dc) * 2.4) * mang + h * (1 - mang) + (0)), h
)
bed = -2.2 - 3.0 * sm(0, 60, -dr) - 3 * sm(200, 900, -dr)
h = np.where(dr < 14, h * sm(-6, 14, dr) + bed * (1 - sm(-6, 14, dr)), h)
# mudflats at the estuary edge
h = nd.gaussian_filter(h, 0.8)
forest = np.where(h > -0.55, 1.0, 0)
forest *= 1 - swamp * sm(-0.25, -0.6, h)
forest = np.clip(nd.gaussian_filter(forest, 1.6), 0, 1)
forest = np.where(h < -0.8, forest * 0.6, forest)
hi = np.clip(np.sign(h) * np.sqrt(np.abs(h)) * 800, -32767, 32767).astype(
    "<i2"
)  # sqrt coding, mm precision near the waterline
dl = np.diff(hi, axis=1, prepend=0).astype("<i2")
b = dl.view(np.uint8).reshape(N, N, 2)
ms = [(np.clip(m, 0, 1) * 255).round().astype(np.uint8)[::2, ::2] for m in (forest, swamp, mang)]
raw = (
    b[..., 0].tobytes()
    + b[..., 1].tobytes()
    + b"".join(np.diff(m, axis=1, prepend=0).astype(np.uint8).tobytes() for m in ms)
)
z = gzip.compress(raw, 9, mtime=0)
write_binary("map", z)
# tiling detail relief 512 @ .25 m
d = fbm(9, 21, 5, 0.55, 512, 0.25, True)
d2 = fbm(30, 22, 2, 0.5, 512, 0.25, True)
d = d * 0.7 + d2 * 0.7
write_binary("detail", np.clip(d * 40 + 128, 0, 255).astype(np.uint8).tobytes())
# ocean spectrum tile -> slope map
M = 512
k = np.fft.fftfreq(M) * M
KX, KY = np.meshgrid(k, k)
K = np.hypot(KX, KY)
K[0, 0] = 1
g = rng.normal(size=(M, M)) + 1j * rng.normal(size=(M, M))
Lw = 5.5
c = np.maximum(0, (KX * 0.93 + KY * 0.36) / K)
P = np.exp(-((Lw / K) ** 2)) / K**4 * (0.12 + c**2) * np.exp(-((K / 150) ** 2))
P[0, 0] = 0
hh = np.fft.ifft2(g * np.sqrt(P)).real
sx_ = np.fft.ifft2(1j * KX * np.fft.fft2(hh)).real
sy_ = np.fft.ifft2(1j * KY * np.fft.fft2(hh)).real
s = np.sqrt((sx_**2 + sy_**2).mean())
hh /= hh.std()
im = np.dstack([hh * 30 + 128, sy_ / s * 42 + 128, sx_ / s * 42 + 128])
cv2.imwrite(out("wave.png"), np.clip(im, 0, 255).astype(np.uint8))
# isotropic noise texture (rg: smooth, b: finer, a unused)
n = np.dstack(
    [
        fbm(8, 33, 4, 0.5, 512, 0.25, True),
        fbm(16, 32, 5, 0.5, 512, 0.25, True),
        fbm(40, 31, 6, 0.55, 512, 0.25, True),
    ]
)
cv2.imwrite(out("noise.png"), np.clip(n * 45 + 128, 0, 255).astype(np.uint8))
