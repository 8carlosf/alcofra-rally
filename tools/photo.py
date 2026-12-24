"""The aerial photo on a grid of 0.4 m, put together from the downloaded squares."""

import os, numpy as np
from functools import lru_cache
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import map_coordinates

W = Transformer.from_crs(3763, 4326, always_xy=True)
G = Transformer.from_crs(4326, 3857, always_xy=True)
R = 0.4
n = 750


@lru_cache(60)
def square(i, j):
    f = f".cache/photos/{i}_{j}.png"
    if not os.path.exists(f):
        return np.zeros((n, n, 3), np.uint8)
    im = np.asarray(Image.open(f).convert("RGB"), np.float32)
    x0, y0 = G.transform(*W.transform(i * 300 - 3, j * 300 - 3))
    x1, y1 = G.transform(*W.transform(i * 300 + 303, j * 300 + 303))
    g = (np.arange(n) + 0.5) * R
    mx, my = G.transform(*W.transform(*np.meshgrid(i * 300 + g, (j + 1) * 300 - g)))
    c = (mx - x0) / (x1 - x0) * im.shape[1] - 0.5
    r = (y1 - my) / (y1 - y0) * im.shape[0] - 0.5
    return np.stack([map_coordinates(im[..., k], [r, c], order=1, mode="nearest") for k in range(3)], -1).astype(np.uint8)


def mosaic(x0, y0, x1, y1):
    """Pixels of the squares that cover a rectangle, and the west and north edge. Black where there is no photo."""
    i0, i1, j0, j1 = int(x0 // 300), int(x1 // 300), int(y0 // 300), int(y1 // 300)
    return np.vstack([np.hstack([square(i, j) for i in range(i0, i1 + 1)]) for j in range(j1, j0 - 1, -1)]), i0 * 300, (j1 + 1) * 300
