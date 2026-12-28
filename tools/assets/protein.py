"""Extract one LHCII trimer and its central chlorophyll a from PDB entry 1RWT."""

import gzip

import numpy as np
from scipy.spatial import cKDTree

from common import PDB, write_binary, write_json

at = []
for l in gzip.open(PDB / "1RWT.pdb.gz", "rt"):
    if l[:6] in ("ATOM  ", "HETATM") and l[16] in " A":
        rn = l[17:20].strip()
        if rn == "HOH":
            continue
        at.append(
            (
                l[21],
                rn,
                int(l[22:26]),
                l[12:16].strip(),
                l[76:78].strip(),
                float(l[30:38]),
                float(l[38:46]),
                float(l[46:54]),
            )
        )
ch = sorted({a[0] for a in at})
X = {c: np.array([a[5:] for a in at if a[0] == c]) for c in ch}
T = {c: cKDTree(X[c]) for c in ch}
con = {(a, b): sum(len(k) for k in T[a].query_ball_tree(T[b], 5)) for a in ch for b in ch if a < b}
best = max(
    ((a, b, c) for a in ch for b in ch for c in ch if a < b < c),
    key=lambda t: min(con[t[0], t[1]], con[t[1], t[2]], con[t[0], t[2]]),
)
A = [a for a in at if a[0] in best]
P = np.array([a[5:] for a in A])
c0 = np.mean([X[c].mean(0) for c in best], 0)
v = np.cross(X[best[1]].mean(0) - X[best[0]].mean(0), X[best[2]].mean(0) - X[best[0]].mean(0))
v /= np.linalg.norm(v)
u = X[best[0]].mean(0) - c0
u -= v * (u @ v)
u /= np.linalg.norm(u)
w = np.cross(u, v)
R = np.stack([u, v, w])
Q = (P - c0) @ R.T
# kind: 0 protein backbone 1 sidechain 2 chl a 3 chl b 4 carotenoid 5 lipid ; elem C N O S MG P
E = ["C", "N", "O", "S", "MG", "P", "NA", "HG"]
ps = dict(CLA=2, CHL=3, LUT=4, NEX=4, XAT=4, LHG=5, DGD=5)
clas = sorted({(a[0], a[2]) for a in A if a[1] == "CLA"})
full = [k for k in clas if sum(1 for a in A if (a[0], a[2]) == k) == 65]
mgp = {k: Q[[i for i, a in enumerate(A) if (a[0], a[2]) == k and a[3] == "MG"][0]] for k in full}
ringn = {k: None for k in full}
for k in full:
    ii = [i for i, a in enumerate(A) if (a[0], a[2]) == k and a[3] in ("NA", "NB", "NC", "ND")]
    pp = Q[ii] - Q[ii].mean(0)
    ringn[k] = np.linalg.svd(pp)[2][2]
focus = max(full, key=lambda k: np.hypot(mgp[k][0], mgp[k][2]))
buf = bytearray()
for a, p in zip(A, Q):
    if a[1] in ("BNG", "NA", "HG"):
        continue
    kind = ps.get(a[1], 0 if a[3] in ("N", "CA", "C", "O") else 1)
    el = E.index(a[4]) if a[4] in E else 0
    foc = 128 if (a[0], a[2]) == focus else 0
    buf += np.array((p * 300).round(), "<i2").tobytes() + bytes([kind | foc, el])
write_binary("lhcii", bytes(buf))
# focus molecule with bonds
F = [(a[3], a[4], p.tolist()) for a, p in zip(A, Q) if (a[0], a[2]) == focus]
bonds = []
rad = dict(C=0.77, N=0.7, O=0.66, MG=1.35)
for i in range(len(F)):
    for j in range(i):
        d = np.linalg.norm(np.array(F[i][2]) - F[j][2])
        if d < (rad[F[i][1]] + rad[F[j][1]]) * 1.22:
            bonds.append((j, i))
write_json(
    "chl.json",
    dict(
        atoms=[[n, e] + [round(float(x), 3) for x in p] for n, e, p in F],
        bonds=bonds,
        mg=mgp[focus].round(3).tolist(),
        normal=ringn[focus].round(4).tolist(),
    ),
)
