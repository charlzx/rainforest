"""Simplify the plant scans and pack them into one mesh file and one atlas."""

import json

import cv2
import fast_simplification as fs
import numpy as np
from scipy.spatial import cKDTree

from common import POLYHAVEN, out, write_binary, write_json


def load(a, names):
    g = json.load(open(POLYHAVEN / a / f"{a}.gltf"))
    buf = [open(POLYHAVEN / a / b["uri"], "rb").read() for b in g["buffers"]]

    def acc(i):
        c = g["accessors"][i]
        v = g["bufferViews"][c["bufferView"]]
        T = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[c["componentType"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[c["type"]]
        off = v.get("byteOffset", 0) + c.get("byteOffset", 0)
        st = v.get("byteStride")
        if st and st != n * np.dtype(T).itemsize:
            return np.stack([np.frombuffer(buf[v["buffer"]], T, n, off + k * st) for k in range(c["count"])])
        return np.frombuffer(buf[v["buffer"]], T, c["count"] * n, off).reshape(-1, n)

    r = []
    for nm in names:
        nd = [n for n in g["nodes"] if n.get("name") == nm][0]
        p = g["meshes"][nd["mesh"]]["primitives"][0]
        A = p["attributes"]
        r.append(
            (
                acc(A["POSITION"]).astype(np.float32),
                acc(A["NORMAL"]).astype(np.float32),
                acc(A["TEXCOORD_0"]).astype(np.float32),
                acc(p["indices"]).reshape(-1, 3).astype(np.int64),
            )
        )
    m = g["materials"][0]
    im = lambda t: str(POLYHAVEN / a / g["images"][g["textures"][t["index"]]["source"]]["uri"])
    return r, im(m["pbrMetallicRoughness"]["baseColorTexture"]), im(m["normalTexture"])


S = 1024
D = np.zeros((2 * S, 2 * S, 4), np.uint8)
N = np.zeros((2 * S, 2 * S, 3), np.uint8)
records = []
blob = b""
for k, (a, names, mx, gain) in enumerate(
    [
        ("fern_02", ["fern_02_a", "fern_02_b", "fern_02_d"], 2400, 1),
        ("calathea_orbifolia_01", [f"calathea_orbifolia_01_{c}" for c in "abd"], 2600, 0.85),
        ("weed_plant_02", [f"weed_plant_02_{c}_LOD0" for c in "ac"], 2200, 0.8),
        ("anthurium_botany_01", ["anthurium_botany_01_c", "anthurium_botany_01_a"], 3400, 0.9),
    ]
):
    ms, d, n = load(a, names)
    di = cv2.imread(d, -1)
    ni = cv2.imread(n, 1)
    di = cv2.resize(di, (S, S))
    ni = cv2.resize(ni, (S, S))
    y, x = (k // 2) * S, (k % 2) * S
    al = cv2.resize(cv2.imread(str(POLYHAVEN / a / "alpha.png"), 0), (S, S))
    di = np.dstack([di[..., :3], al])
    di[..., :3] = di[..., :3] * gain
    D[y : y + S, x : x + S] = di
    N[y : y + S, x : x + S] = ni
    for nm, (P, NN, U, I) in zip(names, ms):
        P = P.copy()
        c = (P.min(0) + P.max(0)) / 2
        P[:, 0] -= c[0]
        P[:, 2] -= c[2]
        P[:, 1] -= P[:, 1].min() * 0.6
        if len(I) > mx:
            pts, fc, col = fs.simplify(
                P, I.astype(np.int32), target_reduction=1 - mx / len(I), return_collapses=True
            )
            _, _, idx = fs.replay_simplification(P, I.astype(np.int32), col)
            first = np.full(len(pts), -1)
            for i in range(len(P) - 1, -1, -1):
                j = idx[i]
                if j >= 0:
                    first[j] = i
            # use nearest original vertex for uv/normal
            nn = np.where(first >= 0, first, cKDTree(P).query(pts)[1])
            P, NN, U, I = pts.astype(np.float32), NN[nn], U[nn], fc
        uv = (np.mod(U, 1) * S + np.array([x, y])) / (2 * S)
        sc = np.abs(P).max()
        b = (
            (P / sc * 32767).round().astype("<i2").tobytes()
            + (NN * 127).round().astype("i1").tobytes()
            + (uv * 65535).round().astype("<u2").tobytes()
        )
        b += b"\0" * (-len(b) % 4)
        records.append(
            dict(
                name=nm,
                nv=len(P),
                ni=int(I.size),
                scale=float(sc),
                off=len(blob),
                h=float(P[:, 1].max()),
                r=float(np.hypot(P[:, 0], P[:, 2]).max()),
            )
        )
        b += I.astype("<u2").tobytes()
        b += b"\0" * (-len(b) % 4)
        blob += b
cv2.imwrite(out("plant_d.webp"), D, [cv2.IMWRITE_WEBP_QUALITY, 82])
cv2.imwrite(out("plant_n.webp"), N, [cv2.IMWRITE_WEBP_QUALITY, 82])
write_binary("plants", blob)
write_json("plants.json", records)
