"""Stack ground and bark photographs into tiles, and encode the sky."""

import cv2
import numpy as np

from common import POLYHAVEN, out


def rd(a, k):
    return cv2.imread(str(POLYHAVEN / f"{a}_{k}.jpg"), 1).astype(np.float32) / 255


def stack(names, name, S=1024):
    D = []
    N = []
    for a in names:
        d = cv2.resize(rd(a, "Diffuse"), (S, S), interpolation=cv2.INTER_AREA)
        n = cv2.resize(rd(a, "nor_gl"), (S, S), interpolation=cv2.INTER_AREA)
        arm = cv2.resize(rd(a, "arm"), (S, S), interpolation=cv2.INTER_AREA)
        ao = arm[:, :, 2:3]
        d = d * (0.45 + 0.55 * ao)
        D.append(d)
        N.append(np.dstack([arm[:, :, 1], n[:, :, 1], n[:, :, 2]]))  # B=rough,G=ny,R=nx (bgr)
    cv2.imwrite(out(name + "_d.webp"), (np.vstack(D) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 80])
    cv2.imwrite(out(name + "_n.webp"), (np.vstack(N) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])


stack(
    [
        "forest_leaves_03",
        "leaves_forest_ground",
        "brown_mud",
        "mud_forest",
        "damp_sand",
        "brown_mud_leaves_01",
    ],
    "ground",
)
stack(
    [
        "bark_willow_02",
        "japanese_camphor_bark",
        "bark_brown_02",
        "jolcham_oak_bark_01",
        "palm_bark",
        "bark_platanus",
    ],
    "bark",
)
h = cv2.imread(str(POLYHAVEN / "kloofendal_48d_partly_cloudy_puresky.hdr"), cv2.IMREAD_UNCHANGED)[
    :, :, ::-1
].astype(np.float64)
H = h.shape[0]
c = np.minimum(h, 14)  # the sun is drawn by the shader, so clip it here
# keep the zenith down to just below the horizon, compressed to 8 bits; js/common.js inverts this curve
u = c[: int(H * 0.53125)]
e = (u / (1 + u)) ** (1 / 2.2)
e += (np.random.default_rng(1).random(e.shape) - 0.5) / 255
im = (np.clip(e, 0, 1) * 255).round().astype(np.uint8)[:, :, ::-1]
cv2.imwrite(out("sky.webp"), im, [cv2.IMWRITE_WEBP_QUALITY, 88])
