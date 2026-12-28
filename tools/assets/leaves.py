"""Compose the 4 x 4 atlas of leaf sprays from single photographed leaves."""

import math

import cv2
import numpy as np
from scipy import ndimage as nd

from common import AMBIENTCG, out

rng = np.random.default_rng(7)


def load(a):
    b = str(AMBIENTCG / a / f"{a}_2K-JPG_")
    return [cv2.imread(b + k + ".jpg").astype(np.float32) / 255 for k in ("Color", "NormalGL")] + [
        cv2.imread(b + "Opacity.jpg", 0).astype(np.float32) / 255
    ]


SETS = {}


def leaf(a, box, rot=0, flip=False):
    if a not in SETS:
        SETS[a] = load(a)
    x, y, w, h, _ = box
    c, n, o = [i[y : y + h, x : x + w].copy() for i in SETS[a]]
    n = n[:, :, ::-1] * 2 - 1
    if rot:
        c, n, o = [cv2.rotate(i, cv2.ROTATE_90_COUNTERCLOCKWISE) for i in (c, n, o)]
        n = np.dstack([-n[:, :, 1], n[:, :, 0], n[:, :, 2]])
    m = o > 0.5
    c = c**2.2
    idx = nd.distance_transform_edt(~m, return_distances=False, return_indices=True)
    c = c[idx[0], idx[1]]
    n = n[idx[0], idx[1]]
    mean = c[m].mean(0)
    c = c / mean  # relative reflectance
    c = np.clip(c.mean(2, keepdims=True) * 0.35 + c * 0.65, 0, 3)
    n = n.copy()
    n[:, :, :2] *= 1.0
    S = (192, 448)
    return (
        cv2.resize(c, S, interpolation=cv2.INTER_AREA),
        cv2.resize(n, S, interpolation=cv2.INTER_AREA),
        cv2.resize(o, S, interpolation=cv2.INTER_AREA),
    )


B22 = [
    (212, 61, 370, 872, 0),
    (834, 78, 374, 872, 0),
    (1524, 112, 331, 816, 0),
    (1466, 1073, 382, 876, 0),
    (140, 1094, 377, 881, 0),
    (846, 1100, 358, 872, 0),
]
E22 = [leaf("LeafSet022", B22[i]) for i in (1, 2, 5, 3)]
E18 = [leaf("LeafSet018", b) for b in [(78, 28, 543, 944, 0), (752, 60, 499, 888, 0)]]
E03 = [
    leaf("LeafSet003", b)
    for b in [(1303, 106, 313, 821, 0), (1308, 1042, 362, 930, 0), (369, 1074, 405, 904, 0)]
]
E24 = [
    leaf("LeafSet024", b)
    for b in [
        (799, 8, 451, 652, 0),
        (95, 13, 500, 658, 0),
        (1473, 14, 472, 649, 0),
        (108, 705, 465, 637, 0),
        (797, 721, 463, 632, 0),
    ]
]
E23 = [
    leaf("LeafSet023", b, 1) for b in [(1073, 43, 962, 618, 0), (48, 73, 916, 518, 0), (73, 745, 896, 571, 0)]
]


def warp(lf, taper=0, base=0, blunt=0):
    # reshape outline: taper narrows the tip into a drip tip; base widens the lower half
    c, n, o = lf
    h, w = o.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    t = 1 - yy / h
    s = (
        1
        - taper * np.clip((t - 0.72) / 0.28, 0, 1) ** 0.8 * (1 - 0.25 * np.clip((t - 0.9) / 0.1, 0, 1))
        + base * np.exp(-(((t - 0.3) / 0.2) ** 2))
    )
    mx = (xx - w / 2) / np.clip(s, 0.12, 3) + w / 2
    return tuple(
        cv2.remap(i, mx.astype(np.float32), yy, cv2.INTER_LINEAR, borderValue=0 if i.ndim == 2 else (0, 0, 0))
        for i in (c, n, o)
    )


OK = [warp(l, 0.75, 0.12) for l in E22]  # okoume leaflet: ovate-oblong, acuminate
DR = [warp(l, 0.7, 0) for l in E22 + E18]  # drip tip understorey leaf
SS = 2
C = 512 * SS


class Cell:
    def __init__(s):
        s.L = []
        s.tw = []

    def add(s, lf, p, u, n, L, W, col):
        u = np.array(u, float)
        u /= np.linalg.norm(u)
        n = np.array(n, float)
        n -= u * (n @ u)
        n /= np.linalg.norm(n) + 1e-9
        if n[2] < 0:
            n = -n
        s.L.append((np.array(p, float), u, n, L, W, np.array(col, float), lf))

    def twig(s, a, b, r0, r1, col=(0.05, 0.042, 0.03)):
        s.tw.append((np.array(a, float), np.array(b, float), r0, r1, col))

    def fit(s):
        P = []
        for p, u, n, L, W, _, _ in s.L:
            r = np.cross(u, n) * W / 2
            P += [
                p - r,
                p + r,
                p + u * L - r * 0.6,
                p + u * L + r * 0.6,
                p + u * L * 0.5 - r,
                p + u * L * 0.5 + r,
            ]
        P = np.array(P)
        x = np.abs(P[:, 0]).max()
        lo = min(P[:, 1].min(), 0 if s.tw else 9)
        hi = P[:, 1].max()
        k = min(0.485 / x, 0.97 / (hi - lo))
        T = lambda p: np.array([p[0] * k, (p[1] - lo) * k + 0.012, p[2] * k])
        s.L = [(T(p), u, n, L * k, W * k, c, l) for p, u, n, L, W, c, l in s.L]
        s.tw = [(T(a), T(b), r0 * k, r1 * k, c) for a, b, r0, r1, c in s.tw]

    def render(s):
        s.fit()
        col = np.zeros((C, C, 3), np.float32)
        nor = np.zeros((C, C, 3), np.float32)
        al = np.zeros((C, C), np.float32)
        items = [("l", l[0][2] + l[1][2] * l[3] * 0.5, l) for l in s.L] + [
            ("t", (t[0][2] + t[1][2]) / 2, t) for t in s.tw
        ]
        items.sort(key=lambda i: i[1])
        zs = [i[1] for i in items]
        z0, z1 = min(zs), max(zs) + 1e-6
        px = lambda p: ((p[0] + 0.5) * C, (1 - p[1]) * C)
        for k, z, it in items:
            ao = 0.62 + 0.38 * ((z - z0) / (z1 - z0))
            if k == "t":
                a, b, r0, r1, cc = it
                ax, ay = px(a)
                bx, by = px(b)
                d = np.hypot(bx - ax, by - ay) + 1e-6
                nx, ny = -(by - ay) / d, (bx - ax) / d
                pts = np.array(
                    [
                        [ax + nx * r0 * C, ay + ny * r0 * C],
                        [bx + nx * r1 * C, by + ny * r1 * C],
                        [bx - nx * r1 * C, by - ny * r1 * C],
                        [ax - nx * r0 * C, ay - ny * r0 * C],
                    ]
                )
                m = np.zeros((C, C), np.uint8)
                cv2.fillConvexPoly(m, (pts * 16).astype(np.int32), 255, cv2.LINE_AA, 4)
                m = m.astype(np.float32) / 255
                M = m[..., None]
                col = col * (1 - M) + M * np.array(cc) * ao
                nor = nor * (1 - M) + M * np.array([0, 0, 1.0])
                al = np.maximum(al, m)
                continue
            p, u, n, L, W, cc, lf = it
            r = np.cross(u, n)
            c, nn, o = lf
            h, w = o.shape
            P0 = p - r * W / 2
            src = np.float32([[0, h], [w, h], [0, 0]])
            dst = np.float32([px(P0), px(P0 + r * W), px(P0 + u * L)])
            A = cv2.getAffineTransform(src, dst)
            x0, y0 = np.floor(np.minimum(dst.min(0), np.array(px(P0 + r * W + u * L)))).astype(int) - 2
            x1, y1 = np.ceil(np.maximum(dst.max(0), np.array(px(P0 + r * W + u * L)))).astype(int) + 2
            x0, y0 = max(x0, 0), max(y0, 0)
            x1, y1 = min(x1, C), min(y1, C)
            if x1 - x0 < 3 or y1 - y0 < 3:
                continue
            A[0, 2] -= x0
            A[1, 2] -= y0
            sz = (x1 - x0, y1 - y0)
            f = lambda i: cv2.warpAffine(i, A, sz, flags=cv2.INTER_AREA)
            M = np.clip((f(o) - 0.35) / 0.3, 0, 1)[..., None]
            cw = f(c) * cc * ao
            nw = f(nn)
            wn = nw[..., :1] * r * 0.8 + nw[..., 1:2] * u * 0.8 + np.clip(nw[..., 2:], 0.2, 1) * n
            sl = np.s_[y0:y1, x0:x1]
            # contact shadow beneath each leaf
            sh = cv2.GaussianBlur(M[..., 0], (0, 0), 7 * SS)[..., None] * 0.35
            col[sl] *= 1 - sh
            col[sl] = col[sl] * (1 - M) + cw * M
            nor[sl] = nor[sl] * (1 - M) + wn * M
            al[sl] = np.maximum(al[sl], M[..., 0])
        return col, nor, al


def J(c, s=0.16):
    return np.clip(
        np.array(c) * (1 + rng.normal(0, s)) * (1 + rng.normal(0, s * 0.35, 3)), 0.004, 1
    )  # linear BGR


G = dict(
    ok=(0.028, 0.115, 0.052),
    okl=(0.03, 0.15, 0.075),
    br=(0.022, 0.085, 0.036),
    dk=(0.018, 0.058, 0.028),
    yl=(0.03, 0.17, 0.10),
    um=(0.035, 0.125, 0.062),
    rh=(0.028, 0.115, 0.058),
    av=(0.045, 0.09, 0.055),
    ua=(0.026, 0.10, 0.045),
    li=(0.024, 0.10, 0.04),
)
pick = lambda l: l[rng.integers(len(l))]


def rot(v, a):
    c, s = math.cos(a), math.sin(a)
    return np.array([v[0] * c - v[1] * s, v[0] * s + v[1] * c])


def okoume():
    e = Cell()
    for ang in np.linspace(-1.25, 1.25, 8) + rng.normal(0, 0.07, 8):
        d = rot((0, 1), ang)
        z = rng.uniform(-0.25, 0.45)
        b = np.array([0, 0.06, 0])
        R = rng.uniform(0.40, 0.52)
        prev = b
        nl = 5
        for i in range(1, nl + 2):
            t = i / (nl + 1)
            q = (
                b
                + np.array([d[0], d[1], z * (t - 0.4 * t * t)]) * R * t
                + np.array([0, -0.10 * t * t * abs(d[0]), 0])
            )
            e.twig(prev, q, 0.0035, 0.0028, (0.03, 0.06, 0.035))
            prev = q
            if i == 1:
                continue
            for sd in (-1, 1):
                if i == nl + 1 and sd == 1:
                    continue
                a = sd * rng.uniform(0.95, 1.25) if i <= nl else 0
                u = rot(d, a)
                uz = rng.uniform(-0.45, 0.15)
                L = rng.uniform(0.16, 0.215)
                e.add(
                    pick(OK),
                    q + np.array([u[0], u[1], 0]) * 0.018,
                    (u[0], u[1] - 0.15, uz),
                    (rng.normal(0, 0.35), rng.normal(0, 0.35), 1),
                    L,
                    L * 0.42,
                    J(G["ok"] if rng.random() < 0.8 else G["okl"]),
                )
    e.twig((0, 0, 0), (0, 0.1, 0), 0.008, 0.006)
    return e


def spray(S, colr, n=22, L=(0.15, 0.21), asp=0.45, br=5, droop=0):
    e = Cell()
    for bi, ang in enumerate(np.linspace(-1.1, 1.1, br) + rng.normal(0, 0.08, br)):
        d = rot((0, 1), ang)
        z = rng.uniform(-0.3, 0.4)
        b = np.array([0, 0.03 + 0.05 * rng.random(), 0])
        R = rng.uniform(0.5, 0.68) * (1 - 0.18 * abs(ang))
        prev = b
        k = n // br + 2
        for i in range(1, k + 1):
            t = i / k
            q = b + np.array([d[0], d[1], z * t]) * R * t + np.array([0, -droop * t * t, 0])
            e.twig(prev, q, 0.006 * (1 - t) + 0.0025, 0.0025)
            prev = q
            if t < 0.25:
                continue
            for sd in ((-1, 1) if i < k else (0,)):
                u = rot(d, sd * rng.uniform(0.6, 1.15))
                l = rng.uniform(*L)
                e.add(
                    pick(S),
                    q,
                    (u[0], u[1] - droop, rng.uniform(-0.55, 0.35)),
                    (rng.normal(0, 0.45), rng.normal(0, 0.45), 1),
                    l,
                    l * asp * rng.uniform(0.85, 1.1),
                    J(colr, 0.18),
                )
    e.twig((0, 0, 0), (0, 0.08, 0), 0.009, 0.007)
    return e


def musanga():
    e = Cell()
    c = np.array([0, 0.5, 0])
    n = 15
    e.twig((0, 0, -0.05), c, 0.007, 0.006, (0.04, 0.09, 0.06))
    for i in range(n):
        a = (i / n) * 2 * math.pi + math.pi
        d = np.array([math.sin(a), math.cos(a)])
        L = 0.47 * (0.72 + 0.28 * math.cos(a))
        L = max(L, 0.3)
        e.add(
            warp(pick(E22), 0, 0),
            (c[0] + d[0] * 0.01, c[1] + d[1] * 0.01, 0.02 * (i % 2)),
            (d[0], d[1], -0.32 + rng.normal(0, 0.06)),
            (rng.normal(0, 0.12), rng.normal(0, 0.12), 1),
            L,
            L * 0.27,
            J(G["um"], 0.08),
        )
    return e


def rosette(S, colr, groups, nl, L, asp, up=0.4):
    e = Cell()
    for gx, gy, gz in groups:
        g = np.array([gx, gy, gz])
        e.twig((0, 0, -0.1), g, 0.008, 0.006)
        for i in range(nl):
            a = i * 2.39996 + rng.normal(0, 0.15)
            t = i / nl
            tilt = 0.95 - 0.75 * t  # outer flat, inner upright toward viewer
            d = np.array([math.sin(a), math.cos(a)])
            l = rng.uniform(*L) * (1 - 0.35 * t)
            e.add(
                pick(S),
                g + np.array([0, 0, 0.05 * t]),
                (d[0] * tilt, d[1] * tilt + up * 0.3, 0.25 + 0.8 * t),
                (
                    -d[0] * (0.2 + 0.5 * t) + rng.normal(0, 0.15),
                    -d[1] * (0.2 + 0.5 * t) + rng.normal(0, 0.15),
                    1,
                ),
                l,
                l * asp,
                J(colr if rng.random() < 0.93 else G["yl"], 0.13),
            )
    return e


def hanging():
    e = Cell()
    for s in range(5):
        x = (s - 2) * 0.17 + rng.normal(0, 0.03)
        prev = np.array([x * 0.4, 1, 0])
        T = rng.uniform(0.75, 0.98)
        for i in range(1, 12):
            t = i / 11
            q = np.array(
                [
                    x * (0.4 + 0.6 * min(1, t * 3)) + 0.025 * math.sin(t * 7 + s),
                    1 - T * t,
                    rng.uniform(-0.1, 0.1),
                ]
            )
            e.twig(prev, q, 0.004, 0.004)
            prev = q
            for sd in (-1, 1):
                l = rng.uniform(0.09, 0.135)
                e.add(
                    pick(E23),
                    q,
                    (sd * rng.uniform(0.5, 1), -rng.uniform(0.4, 1), rng.uniform(-0.2, 0.4)),
                    (rng.normal(0, 0.4), rng.normal(0, 0.4), 1),
                    l,
                    l * 0.66,
                    J(G["li"], 0.16),
                )
    return e


def floating():
    e = Cell()
    c = np.array([0, 0.5, 0])
    for i in range(16):
        a = i * 2.39996
        t = i / 16
        d = np.array([math.sin(a), math.cos(a)])
        l = 0.46 * (1 - 0.6 * t)
        e.add(
            warp(pick(E24), -0.5, -0.2),
            c + np.array([0, 0, 0.1 * t]),
            (d[0], d[1], 0.1 + 0.7 * t),
            (-d[0] * 0.5, -d[1] * 0.5, 1),
            l,
            l * 1.0,
            J((0.05, 0.2, 0.11), 0.06),
        )
    return e


def litter():
    e = Cell()
    for i in range(26):
        a = rng.uniform(0, 6.28)
        r = 0.36 * math.sqrt(rng.random())
        l = rng.uniform(0.13, 0.2)
        e.add(
            pick(E22 + E18),
            (r * math.cos(a), 0.5 + r * math.sin(a), rng.random() * 0.2),
            (math.cos(a * 3), math.sin(a * 3), rng.normal(0, 0.2)),
            (rng.normal(0, 0.3), rng.normal(0, 0.3), 1),
            l,
            l * 0.42,
            J([(0.02, 0.045, 0.09), (0.015, 0.03, 0.055), (0.03, 0.07, 0.14)][i % 3], 0.2),
        )
    return e


RG = [(-0.24, 0.38, 0), (0.05, 0.62, 0.1), (0.27, 0.36, 0.02), (0, 0.28, 0.12)]
cells = [
    okoume(),
    okoume(),
    spray(E22 + E18, G["br"], 24, (0.17, 0.23), 0.46),
    spray(E22 + E03, G["dk"], 26, (0.16, 0.22), 0.46),
    spray(E24 + E03, G["ok"], 44, (0.10, 0.14), 0.58, 7),
    spray(E22, G["br"], 50, (0.095, 0.13), 0.42, 7),
    musanga(),
    rosette(
        [warp(l, -0.25, -0.1) for l in E22],
        G["ua"],
        [(-0.2, 0.4, 0), (0.2, 0.45, 0.05), (0, 0.7, 0.02)],
        12,
        (0.24, 0.32),
        0.5,
    ),
    rosette(E22, G["rh"], RG, 11, (0.2, 0.25), 0.45),
    rosette(
        E22,
        G["rh"],
        [(-0.2, 0.55, 0), (0.2, 0.62, 0.1), (0.02, 0.32, 0.05), (-0.28, 0.26, 0.1), (0.3, 0.28, 0)],
        10,
        (0.18, 0.24),
        0.45,
    ),
    spray(E22, G["av"], 52, (0.10, 0.14), 0.36, 7),
    hanging(),
    spray(DR, G["dk"], 16, (0.24, 0.32), 0.38, 4, 0.18),
    spray(DR, (0.03, 0.05, 0.12), 18, (0.17, 0.23), 0.4, 4, 0.15),
    litter(),
    floating(),
]
R = 512
D = np.zeros((2048, 2048, 4), np.uint8)
N = np.zeros((2048, 2048, 3), np.uint8)
cov = []
for i, e in enumerate(cells):
    c, n, a = e.render()
    ds = lambda im: cv2.resize(im, (R, R), interpolation=cv2.INTER_AREA)
    A = ds(a)
    pm = ds(c * a[..., None])
    nm = ds(n * a[..., None])
    c = pm / np.maximum(A, 1e-4)[..., None]
    n = nm / np.maximum(A, 1e-4)[..., None]
    m = A > 0.4
    m[:3] = m[-3:] = False
    m[:, :3] = m[:, -3:] = False
    A = A * np.pad(np.ones((R - 6, R - 6)), 3)
    idx = nd.distance_transform_edt(~m, return_distances=False, return_indices=True)
    blur = c[m].mean(0)
    dist = nd.distance_transform_edt(~m)
    w = np.clip(dist / 40, 0, 1)[..., None]
    c = c[idx[0], idx[1]] * (1 - w) + blur * w
    n = n[idx[0], idx[1]]
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
    y, x = (i // 4) * R, (i % 4) * R
    D[y : y + R, x : x + R, :3] = np.clip(c, 0, 1) ** (1 / 2.2) * 255
    D[y : y + R, x : x + R, 3] = np.clip(A, 0, 1) * 255
    N[y : y + R, x : x + R] = (n[:, :, ::-1] * 0.5 + 0.5) * 255
    cov.append(round(float((A > 0.5).mean()), 2))
print("coverage", cov)
cv2.imwrite(out("leaf_d.webp"), D, [cv2.IMWRITE_WEBP_QUALITY, 84])
cv2.imwrite(out("leaf_n.webp"), N, [cv2.IMWRITE_WEBP_QUALITY, 84])
