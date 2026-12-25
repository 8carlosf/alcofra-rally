"""The A25, which cannot be driven on: both sides of it, with their own heights, and what crosses over and under."""

import numpy as np, shapely
from scipy.ndimage import gaussian_filter1d as gf
from scipy.sparse import diags
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from line import resample, spline
from side_roads import F, OSM, xy

STEP = 5.0
# From the tarmac of the motorway to that of a road over it, and of a road under it to that of the motorway.
OVER, UNDER = 6.8, 7.5


class Side:
    """One direction: points, heights, half width, and where it stands on a bridge."""

    def __init__(self, ways):
        P = np.vstack([xy(e)[(1 if k else 0) :] for k, e in enumerate(ways)])
        self.C = resample(spline(P, 1.0), STEP)[0]
        self.half, self.bridge = np.zeros(len(self.C)), np.zeros(len(self.C), bool)
        for e in ways:
            line = shapely.LineString(xy(e))
            d = shapely.distance(line, shapely.points(self.C))
            t = e["tags"]
            self.half[d < 3] = {"2": 5.8, "3": 7.3}.get(t.get("lanes"), 9)
            if "bridge" in t:
                # The end walls lean back, so the first metres have no earth under them either.
                self.bridge |= shapely.distance(line, shapely.points(self.C)) < 8
        self.half = gf(self.half, 6, mode="nearest")
        self.tree = cKDTree(self.C)
        self.bounds = {}


def chains(near):
    """The pieces in the order they are driven."""
    left = {e["nodes"][0]: e for e in OSM if e.get("tags", {}).get("highway") == "motorway" and near(xy(e)) < 1500}
    ends = {e["nodes"][-1] for e in left.values()}
    for first in [n for n in left if n not in ends]:
        out = []
        while first in left:
            out.append(left.pop(first))
            first = out[-1]["nodes"][-1]
        yield out


def build(base, roads):
    """Both sides, with heights that fit the hills and the roads they cross. `roads` are lines with heights, and whether they are the ones to drive on."""
    C = np.vstack([r for r, _, main in roads if main])
    tree = cKDTree(C)
    sides = [Side(c) for c in chains(lambda P: tree.query(P)[0].min())]
    over = []
    lifted = [shapely.LineString(xy(e)) for e in OSM if "bridge" in e.get("tags", {}) and "highway" in e["tags"] and e["tags"]["highway"][:8] != "motorway"]
    for a in sides:
        n = len(a.C)
        want, count = base(a.C), np.where(a.bridge, 0.0, 1.0)
        line = shapely.LineString(a.C)
        for Q, z, main in roads:
            for p in shapely.get_parts(shapely.LineString(Q).intersection(line)):
                if p.is_empty or p.geom_type != "Point":
                    continue
                at, k = np.array(p.coords)[0], a.tree.query(p.coords[0])[1]
                h = z[np.hypot(*(Q - at).T).argmin()]
                if a.bridge[k]:
                    a.bounds[k] = h + UNDER
                elif any(l.distance(p) < 12 for l in lifted):
                    want[k], count[k] = h - OVER, 1e4
                    over.append((at, Q, h, main))
        D = diags([1.0, -2.0, 1.0], [0, 1, 2], (n - 2, n))
        for _ in range(4):
            z = spsolve((diags(count) + 4e4 * (D.T @ D)).tocsc(), count * want)
            for k, low in a.bounds.items():
                if z[k] < low - 0.1:
                    want[k], count[k] = low, 1e4
        a.h = z
    # Both directions lie at one level.
    both = []
    for a in sides:
        z = a.h.copy()
        for b in sides:
            d, k = b.tree.query(a.C)
            z = np.where((d < 40) & (b is not a), (a.h + b.h[k]) / 2, z)
        both.append(gf(z, 4, mode="nearest"))
    for a, z in zip(sides, both):
        a.h = z
    return sides, over


def ground(P, q, sides, size):
    """The ground with the cuttings and banks of the motorway in it."""
    for a in sides:
        d, k = a.tree.query(P, distance_upper_bound=90)
        m = np.isfinite(d)
        if not m.any():
            continue
        k = k[m]
        i = np.clip(k, 1, len(a.C) - 2)
        way = a.C[i + 1] - a.C[i - 1]
        way /= np.hypot(*way.T)[:, None]
        v = P[m] - a.C[k]
        out = np.maximum(np.abs(v[:, 0] * way[:, 1] - v[:, 1] * way[:, 0]) - a.half[k] - 1 - size[m], 0)
        level = a.h[k] - 0.25 - 0.05 * size[m]
        # Under a bridge the ground stays as it is, but never comes up through it.
        q[m] = np.clip(q[m], np.where(a.bridge[k], -1e3, level - out * 0.6), np.where(a.bridge[k], a.h[k] - 2.5, level) + out * 0.75)
    return q
