"""The hills without trees: a 30 m model of bare ground, bent to go through the official contours and spot heights."""

import glob, json
import numpy as np, rasterio, shapely
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates, spline_filter
from scipy.sparse import coo_matrix, diags, identity, kron
from scipy.sparse.linalg import splu
from get import BOX

CELL = 20.0
# The 30 m model lies this far off, east and north. Streams, and the contours, agree with each other and not with it.
OFF = np.array([-16.0, 10.0])
F, LL = Transformer.from_crs(4326, 3763, always_xy=True), Transformer.from_crs(3763, 4326, always_xy=True)


def official():
    """Points with a known height: x, y, height, and how much each counts."""
    out = []
    for name, weight in (("contours", 1), ("spots", 20)):
        for f in {f["id"]: f for n in glob.glob(f".cache/area/{name}_*.json") for f in json.load(open(n))["features"]}.values():
            for g in shapely.get_parts(shapely.geometry.shape(f["geometry"])):
                p = shapely.get_coordinates(g)
                p = np.c_[F.transform(p[:, 0], p[:, 1])]
                p = shapely.get_coordinates(shapely.segmentize(shapely.LineString(p), 15)) if len(p) > 1 else p
                out.append(np.c_[p, np.full(len(p), f["properties"]["h_ortometr"]), np.full(len(p), weight)])
    out = np.vstack(out)
    # Contours run on far outside the box that was asked for, but there others are missing.
    w, s, e, n = (float(v) for v in BOX.split(","))
    return out[(out[:, :2] > F.transform(w, s)).all(1) & (out[:, :2] < F.transform(e, n)).all(1)]


def fit(known):
    """A function that gives the height of the hills at points."""
    with rasterio.open(".cache/gedtm.tif") as d:
        G, T = d.read(1).astype(float), d.transform
    west, north = F.transform(T.c, T.f)
    east, south = F.transform(T.c + T.a * G.shape[1], T.f + T.e * G.shape[0])
    x, y = np.arange(west, east, CELL), np.arange(south, north, CELL)
    lo, la = LL.transform(*(v.ravel() for v in np.meshgrid(x + OFF[0], y + OFF[1])))
    Z = map_coordinates(G, [(la - T.f) / T.e - 0.5, (lo - T.c) / T.a - 0.5], order=3, mode="nearest").reshape(len(y), len(x))

    # Only the part with contours, and a kilometre more for the change to fade away in.
    pad = round(1000 / CELL)
    i0, j0 = ((known[:, :2].min(0) - [x[0], y[0]]) / CELL).astype(int) - pad
    i1, j1 = ((known[:, :2].max(0) - [x[0], y[0]]) / CELL).astype(int) + pad
    part = Z[j0:j1, i0:i1]
    m, n = part.shape
    c, r = (known[:, 0] - x[i0]) / CELL, (known[:, 1] - y[j0]) / CELL
    i, j = c.astype(int), r.astype(int)
    a, b, k = c - i, r - j, np.arange(len(known))
    A = coo_matrix((np.r_[(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b], (np.r_[k, k, k, k], np.r_[j * n + i, j * n + i + 1, j * n + n + i, j * n + n + i + 1])), (len(k), m * n)).tocsr()
    # The change is small, smooth and close to what is known.
    D = lambda size, *steps: diags(steps, range(len(steps)), (size - len(steps) + 1, size))
    bends = [kron(identity(m), D(n, 1.0, -2.0, 1.0)), kron(D(m, 1.0, -2.0, 1.0), identity(n)), kron(identity(m), D(n, -1.0, 1.0)), kron(D(m, -1.0, 1.0), identity(n))]
    W = diags(known[:, 3])
    M = A.T @ W @ A + sum(3 * (b.T @ b) for b in bends) + 1e-4 * identity(m * n)
    change = splu(M.tocsc(), permc_spec="MMD_AT_PLUS_A", options={"SymmetricMode": True}).solve(A.T @ (W @ (known[:, 2] - A @ part.ravel())))
    edge = np.minimum.outer(np.minimum(np.arange(m), np.arange(m)[::-1]), np.minimum(np.arange(n), np.arange(n)[::-1])) / pad
    Z[j0:j1, i0:i1] += change.reshape(m, n) * np.clip(edge * 1.2, 0, 1)
    Z = spline_filter(Z, mode="nearest")
    return lambda P: map_coordinates(Z, [(P[:, 1] - y[0]) / CELL, (P[:, 0] - x[0]) / CELL], order=3, mode="nearest", prefilter=False)


if __name__ == "__main__":
    # Leaves out a fifth of the contours, in squares of 400 m, and of the spot heights, and looks how far off the hills are there.
    K = official()
    cell = (K[:, :2] // 400).astype(int)
    out = (cell[:, 0] * 7349 + cell[:, 1] * 9151) % 5 == 0
    e = fit(K[~out])(K[out, :2]) - K[out, 2]
    for name, w in (("contours", 1), ("spot heights", 20)):
        q = np.abs(e[K[out, 3] == w])
        print("height at %d %s left out: %.1f m off on average, 95%% within %.1f" % (len(q), name, q.mean(), np.percentile(q, 95)))
