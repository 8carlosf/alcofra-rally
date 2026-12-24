"""Unrolls the aerial photo along the road: one row per sample, 16 m to each side."""

import numpy as np
from pyproj import Transformer
from PIL import Image
from scipy.ndimage import map_coordinates

W = Transformer.from_crs(3763, 4326, always_xy=True)
G = Transformer.from_crs(4326, 3857, always_xy=True)
HW = 16
DU = 0.2
U = np.arange(-HW, HW + 0.01, DU)


def frame(C):
    d = np.gradient(C, axis=0)
    d /= np.hypot(d[:, 0], d[:, 1])[:, None]
    return np.c_[-d[:, 1], d[:, 0]]  # left normal


def strip(C):
    N = frame(C)
    X = C[:, None, 0] + N[:, None, 0] * U
    Y = C[:, None, 1] + N[:, None, 1] * U
    out = np.zeros(X.shape + (3,), np.float32)
    I = (X // 300).astype(int)
    J = (Y // 300).astype(int)
    lo, la = W.transform(X, Y)
    mx, my = G.transform(lo, la)
    for i, j in set(zip(I.ravel(), J.ravel())):
        im = np.asarray(Image.open(f".cache/photos/{i}_{j}.png").convert("RGB"), np.float32)
        x0, y0 = G.transform(*W.transform(i * 300 - 3, j * 300 - 3))
        x1, y1 = G.transform(*W.transform(i * 300 + 303, j * 300 + 303))
        m = (I == i) & (J == j)
        c = (mx[m] - x0) / (x1 - x0) * im.shape[1] - 0.5
        r = (y1 - my[m]) / (y1 - y0) * im.shape[0] - 0.5
        for k in range(3):
            out[m, k] = map_coordinates(im[..., k], [r, c], order=1, mode="nearest")
    return out
