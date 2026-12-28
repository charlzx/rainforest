"""Grow the tree skeletons by space colonisation and place their leaf sprays."""

import math
import struct

import numpy as np
from scipy.spatial import cKDTree

from common import write_binary, write_json


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def clumps(rng, n, R, y0, y1, cr, flat=1, shape=1.0, pts=70, top=False):
    """crown = dome of leafy lumps; attraction points sit on the upper shells of the lumps"""
    P = []
    C = []
    for i in range(n):
        t = (i + 0.5) / n
        a = i * 2.39996 + rng.normal(0, 0.3)
        r = R * math.sqrt(t) * rng.uniform(0.82, 1.05)
        u = r / R
        y = y0 + (y1 - y0) * (math.sqrt(max(0, 1 - (u * 0.97) ** 2)) ** shape) * rng.uniform(0.82, 1.0)
        c = np.array([r * math.cos(a), y, r * math.sin(a)])
        C.append(c)
        q = cr * rng.uniform(0.75, 1.25)
        d = unit(rng.normal(size=(pts, 3)))
        d[:, 1] = np.where(d[:, 1] < -0.25, -d[:, 1], d[:, 1])
        P.append(c + d * np.array([q, q * flat, q]) * rng.uniform(0.6, 1, (pts, 1)) ** 0.5)
    return np.vstack(P), np.array(C)


def grow(rng, trunk, A, step=0.7, infl=9, kill=1.3, it=140, grav=0.0, start=1):
    N = [np.array(p, float) for p in trunk]
    par = [-1] + list(range(len(trunk) - 1))
    A = A.copy()
    for _ in range(it):
        if len(A) < 4:
            break
        X = np.array(N[start:])
        d, i = cKDTree(X).query(A)
        ok = d < infl
        new = []
        if not ok.any():
            ok = d <= np.sort(d)[min(8, len(d) - 1)]
        S = {}
        for a, j in zip(A[ok], i[ok]):
            S.setdefault(int(j), []).append(a)
        for j, v in S.items():
            p = X[j]
            g = unit(unit(np.array(v) - p).sum(0) + rng.normal(0, 0.12, 3) + np.array([0, grav, 0]))
            jj = j + start
            prev = N[jj] - N[par[jj]]
            g = unit(g + unit(prev) * 0.55)
            q = p + g * step
            new.append((q, jj))
        if not new:
            break
        T = cKDTree(X)
        k = 0
        for q, jj in new:
            if T.query(q)[0] > step * 0.35:
                N.append(q)
                par.append(jj)
                k += 1
        if not k:
            break
        A = A[cKDTree(np.array(N)).query(A)[0] > kill]
    return np.array(N), np.array(par)


def radii(N, par, tip, rbase, exp=2.35):
    n = len(N)
    ch = np.zeros(n)
    r = np.zeros(n)
    order = list(range(n))
    for i in reversed(order):
        r[i] = max(tip, ch[i] ** (1 / exp))
        if par[i] >= 0:
            ch[par[i]] += r[i] ** exp
    # rescale so that trunk base matches while tips stay
    k = math.log(rbase / tip) / math.log(r[0] / tip)
    return tip * (r / tip) ** k


def smooth(N, par, it=2, fix=1):
    ch = {}
    [ch.setdefault(p, []).append(i) for i, p in enumerate(par)]
    for _ in range(it):
        M = N.copy()
        for i in range(fix, len(N)):
            c = ch.get(i)
            if c and par[i] >= 0:
                M[i] = N[i] * 0.5 + 0.25 * (N[par[i]] + np.mean(N[c], 0))
        N = M
    return N


def make(
    name,
    seed,
    H,
    bole,
    R,
    n,
    cr,
    cells,
    size,
    tip,
    rb,
    target,
    flat=1,
    shape=1,
    lean=0.35,
    step=0.7,
    pts=95,
    kill=1.0,
    stilts=None,
    y0=None,
    hang=0,
    up=0.5,
    cflat=0,
    low=0,
    buttress=0,
    aerial=0,
    lead=0.62,
):
    rng = np.random.default_rng(seed)
    y0 = y0 or bole + cr * 0.6
    A, C = clumps(rng, n, R - cr * 0.7, y0, H - cr * flat * 0.9, cr, flat, shape, pts)
    if low:
        A2, C2 = clumps(rng, low, R * 0.8, bole * 0.8, y0, cr * 0.8, flat, 1, pts // 2)
        A = np.vstack([A, A2])
        C = np.vstack([C, C2])
    T = []
    k = int(bole / step * 0.9) + 2
    lx, lz = rng.normal(0, lean, 2)
    w = rng.uniform(0, 6, 2)
    b0 = stilts["h"] if stilts else 0
    for i in range(k):
        t = i / (k - 1)
        T.append(
            [
                lx * t * t + 0.12 * math.sin(t * 4 + w[0]) * bole * 0.022,
                b0 + t * (bole - b0),
                lz * t * t + 0.12 * math.sin(t * 3 + w[1]) * bole * 0.022,
            ]
        )
    T = np.array(T)
    T[:, [0, 2]] -= T[0, [0, 2]]
    kb = len(T)
    m = int((H - cr * flat - bole) * lead / step)
    T = (
        np.vstack(
            [T]
            + [
                T[-1:]
                + np.array([[0.25 * math.sin(i * 0.8 + w[0]), i * step, 0.25 * math.cos(i * 0.7 + w[1])]])
                for i in range(1, m + 1)
            ]
        )
        if m > 0
        else T
    )
    N, par = grow(rng, T, A, step, kill=kill, start=max(1, int(kb * 0.85)))
    N = smooth(N, par)
    r = radii(N, par, tip, rb)
    r[:k] = np.maximum(r[:k], rb * np.linspace(1, 0.55, k)) if name != "x" else r[:k]
    kids = np.zeros(len(N), int)
    np.add.at(kids, par[par >= 0], 1)
    # leaf cards on thin wood
    cand = np.where((r < tip * 2.6) & (np.arange(len(N)) >= k))[0]
    ends = np.where(kids == 0)[0]
    ends = ends[ends >= k]
    L = []
    Cc = C
    crownc = np.array([T[kb - 1, 0], y0 - cr, T[kb - 1, 2]])
    rep = target / max(1, len(ends) * 2 + len(cand))

    def put(i, j=1.0):
        p = N[i]
        d = unit(p - N[par[i]])
        cc = Cc[((Cc - p) ** 2).sum(1).argmin()]
        o = unit(unit(p - cc + np.array([0, 0.3, 0])) * 0.6 + unit(p - crownc) * 0.6)
        dr = unit(d * 0.6 + o * 0.5 + rng.normal(0, 0.55, 3) + np.array([0, 0.1, 0]))
        nn = unit(o * 0.55 + np.array([0, up, 0]) + rng.normal(0, 0.38, 3))
        s = size * rng.uniform(0.8, 1.2)
        p = p + (N[par[i]] - p) * rng.uniform(0, 1.2)
        L.append((p + rng.normal(0, 0.2, 3) * size, dr, nn, s, cells[rng.integers(len(cells))], o))

    for i in ends:
        for _ in range(rng.poisson(rep * 2)):
            put(i)
    for i in cand:
        for _ in range(rng.poisson(rep)):
            put(i)
    if hang:
        big = np.where((np.arange(len(N)) >= k) & (r < rb * 0.35) & (r > tip * 2) & (N[:, 1] < y0 + cr * 2))[
            0
        ]
        for i in rng.choice(big, min(hang, len(big)), False):
            a = rng.uniform(0, 6.28)
            for q in range(rng.integers(1, 4)):
                L.append(
                    (
                        N[i] - np.array([0, q * 1.5, 0]) + rng.normal(0, 0.15, 3),
                        np.array([0, 1.0, 0]),
                        np.array([math.cos(a), 0.15, math.sin(a)]),
                        rng.uniform(1.5, 2.2),
                        11,
                        unit(N[i] - crownc),
                    )
                )
    P = np.array([l[0] for l in L])
    t = cKDTree(P)
    rad = max(2.2, R * 0.33)
    ao = []
    for p, nb in zip(P, t.query_ball_point(P, rad)):
        d = P[nb] - p
        ao.append((unit(d)[:, 1] > 0.35).sum())
    ao = np.array(ao) / np.percentile(ao, 92)
    ao = np.exp(-2.5 * ao)
    hy = (P[:, 1] - P[:, 1].min()) / (np.ptp(P[:, 1]))
    ao = np.clip(ao * (0.65 + 0.35 * hy) + 0.08, 0, 1)
    # prop roots
    X = []
    if stilts:
        m = stilts["n"]
        for i in range(m):
            a = i * 2.39996 + rng.normal(0, 0.25)
            h = stilts["h"] + stilts.get("up", 1.5) * (i / m) ** 1.2 * rng.uniform(0.6, 1.1)
            reach = stilts["r"] * (0.35 + 0.75 * (i / m)) * rng.uniform(0.75, 1.2)
            tb = T[np.abs(T[:, 1] - h).argmin()] if h > b0 else T[0]
            st = np.array([tb[0], h, tb[2]])
            rr = stilts["w"] * rng.uniform(0.65, 1.15)
            pts_ = []
            m2 = 11
            for j in range(m2 + 1):
                u = j / m2
                rx = reach * (1 - (1 - u) ** 1.75)
                y = h * (1 - u**2.3) - 0.75 * (u**6)
                pts_.append(
                    st * [1, 0, 1]
                    + np.array(
                        [
                            math.cos(a + u * 0.25) * rx,
                            y + 0.12 * math.sin(u * 3.1) * reach * 0.5,
                            math.sin(a + u * 0.25) * rx,
                        ]
                    )
                )
            base = len(N) + len(X)
            for j, p in enumerate(pts_):
                X.append((p, rr * (1.15 - 0.35 * j / m2), base + j - 1 if j else -1))
            if rng.random() < stilts.get("fork", 0.6):  # roots fork again before the mud
                j0 = rng.integers(5, 8)
                b2 = a + rng.choice([-1, 1]) * rng.uniform(0.5, 0.9)
                s0 = pts_[j0]
                rr2 = reach * rng.uniform(0.3, 0.5)
                b_ = len(N) + len(X)
                for j in range(7):
                    u = j / 6
                    X.append(
                        (
                            s0
                            + np.array(
                                [
                                    math.cos(b2) * rr2 * (1 - (1 - u) ** 1.8),
                                    -(s0[1] + 0.75) * u**1.8,
                                    math.sin(b2) * rr2 * (1 - (1 - u) ** 1.8),
                                ]
                            ),
                            rr * (0.8 - 0.15 * u),
                            b_ + j - 1 if j else -1,
                        )
                    )
    if aerial:  # straight aerial roots dropping from low branches
        lowb = np.where((np.arange(len(N)) >= k) & (r > tip * 1.6) & (N[:, 1] < bole + 4))[0]
        for i in rng.choice(lowb, min(aerial, len(lowb)), False):
            p = N[i]
            L_ = min(p[1] + 0.6, rng.uniform(2, p[1] + 1))
            b_ = len(N) + len(X)
            for j in range(5):
                u = j / 4
                X.append(
                    (
                        p + np.array([0.12 * math.sin(u * 4 + i), -L_ * u, 0.12 * math.cos(u * 3 + i)]),
                        0.022,
                        b_ + j - 1 if j else -1,
                    )
                )
    if X:
        N = np.vstack([N, [x[0] for x in X]])
        r = np.concatenate([r, [x[1] for x in X]])
        par = np.concatenate([par, [x[2] for x in X]])
    ix = rng.permutation(len(L))
    L = [L[i] for i in ix]
    ao = ao[ix]
    top = max(P[:, 1].max() + size * 0.6, H)
    rr = np.hypot(P[:, 0], P[:, 2]).max() + size * 0.6
    print(f"{name:12s} nodes {len(N)} tips {len(ends)} leaves {len(L)} top {top:.1f} R {rr:.1f} trunk k {k}")
    b = b"".join(
        struct.pack("<4hh", *(int(round(c * 500)) for c in p), int(round(min(q, 3) * 8000)), int(z))
        for p, q, z in zip(N, r, par)
    )
    b += b"".join(
        struct.pack(
            "<3h3b3b3bBBB",
            *(int(round(c * 500)) for c in l[0]),
            *(int(round(c * 127)) for c in l[1]),
            *(int(round(c * 127)) for c in l[2]),
            *(int(round(c * 127)) for c in l[5]),
            int(l[3] * 50),
            l[4],
            int(a * 255),
        )
        for l, a in zip(L, ao)
    )
    return (
        dict(
            name=name,
            nn=len(N),
            nl=len(L),
            k=k,
            top=round(float(top), 2),
            R=round(float(rr), 2),
            butt=buttress,
            rb=rb,
            bole=bole,
        ),
        b,
    )


T = []
T.append(
    make(
        "okoume",
        3,
        46,
        24,
        10.5,
        20,
        3.1,
        [0, 1],
        1.55,
        0.028,
        0.62,
        4600,
        flat=0.72,
        shape=0.9,
        hang=10,
        step=0.85,
        buttress=2.6,
    )
)
T.append(
    make(
        "okoume2",
        11,
        42,
        23,
        9.5,
        17,
        3.0,
        [0, 1],
        1.55,
        0.028,
        0.55,
        3900,
        flat=0.75,
        shape=0.8,
        hang=6,
        step=0.85,
        buttress=2.2,
    )
)
T.append(
    make(
        "broad",
        21,
        35,
        18,
        9.0,
        24,
        2.5,
        [2],
        1.45,
        0.024,
        0.5,
        4600,
        flat=0.85,
        shape=1.0,
        hang=12,
        step=0.8,
        buttress=1.6,
    )
)
T.append(
    make(
        "broad2",
        22,
        31,
        16,
        7.6,
        18,
        2.4,
        [2, 3],
        1.4,
        0.024,
        0.42,
        3700,
        flat=0.9,
        shape=1.1,
        hang=8,
        step=0.8,
        buttress=1.1,
    )
)
T.append(
    make(
        "dark",
        31,
        34,
        17,
        6.4,
        20,
        2.1,
        [3],
        1.3,
        0.022,
        0.42,
        3600,
        flat=1.0,
        shape=1.3,
        hang=8,
        step=0.75,
        buttress=1.4,
        low=4,
    )
)
T.append(
    make(
        "flat",
        41,
        40,
        25,
        11.0,
        26,
        2.5,
        [5, 4],
        1.45,
        0.024,
        0.55,
        4400,
        flat=0.42,
        shape=0.45,
        step=0.9,
        up=1.0,
        buttress=3.2,
    )
)
T.append(
    make(
        "mid",
        51,
        20,
        8,
        4.8,
        14,
        1.8,
        [4],
        1.15,
        0.018,
        0.2,
        2800,
        flat=1.0,
        shape=1.2,
        step=0.6,
        low=4,
        kill=1.1,
    )
)
T.append(
    make(
        "musanga",
        61,
        17,
        9,
        4.6,
        15,
        1.0,
        [6],
        1.25,
        0.035,
        0.17,
        300,
        flat=0.5,
        shape=0.7,
        step=0.8,
        pts=12,
        kill=1.6,
        up=1.1,
        stilts=dict(h=1.4, n=9, r=1.5, w=0.045, up=0.8),
    )
)
T.append(
    make(
        "uapaca",
        71,
        19,
        8.5,
        5.6,
        16,
        2.0,
        [7],
        1.25,
        0.022,
        0.3,
        2400,
        flat=0.8,
        shape=1.0,
        step=0.65,
        stilts=dict(h=2.0, n=16, r=2.6, w=0.085, up=1.6),
    )
)
T.append(
    make(
        "rhizo",
        81,
        17,
        7.5,
        5.0,
        16,
        1.7,
        [8, 9],
        1.05,
        0.018,
        0.17,
        3000,
        flat=0.9,
        shape=1.0,
        step=0.55,
        kill=1.0,
        low=3,
        stilts=dict(h=2.2, n=26, r=3.4, w=0.05, up=3.4, fork=0.8),
        aerial=9,
    )
)
T.append(
    make(
        "rhizo2",
        82,
        13,
        5.0,
        4.6,
        14,
        1.6,
        [8, 9],
        1.05,
        0.018,
        0.14,
        2600,
        flat=0.95,
        shape=1.0,
        step=0.55,
        kill=1.0,
        low=4,
        stilts=dict(h=1.7, n=24, r=3.2, w=0.045, up=2.6, fork=0.8),
        aerial=11,
    )
)
T.append(
    make(
        "avicennia",
        91,
        14,
        4.5,
        5.4,
        18,
        1.8,
        [10],
        1.15,
        0.018,
        0.24,
        2900,
        flat=0.95,
        shape=1.0,
        step=0.6,
        low=5,
    )
)
T.append(
    make(
        "treelet",
        101,
        6.2,
        2.6,
        1.7,
        7,
        0.75,
        [12],
        0.85,
        0.009,
        0.045,
        190,
        flat=0.5,
        shape=1,
        step=0.35,
        kill=0.6,
        lean=0.3,
        up=1.2,
        low=3,
    )
)
T.append(
    make(
        "treelet2",
        103,
        3.6,
        1.2,
        1.2,
        5,
        0.6,
        [12, 12, 12, 13],
        0.75,
        0.007,
        0.028,
        95,
        flat=0.5,
        shape=1,
        step=0.3,
        kill=0.55,
        lean=0.25,
        up=1.3,
        low=2,
    )
)
off = 0
blob = b""
for m, b in T:
    b += b"\0" * (-len(b) % 4)
    m["off"] = len(blob)
    blob += b
write_binary("trees", blob)
write_json("trees.json", [m for m, _ in T])
