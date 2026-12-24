"""Where roads meet: one flat surface with rounded corners, and the gaps it leaves in the verge."""

import numpy as np
import shapely
from shapely.geometry import LineString, MultiPoint, Polygon

NEAR = 34  # metres from the roads within which the roads that only lead away are surfaces, not ribbons
ROUND = 5  # radius of the corners
KINDS = ("tarmac", "setts", "earth")


def band(C, N, W):
    """The shape of a road from above."""
    L, R = C + N * W[:, None] / 2, C - N * W[:, None] / 2
    return shapely.union_all([Polygon(np.vstack([L[i : i + 12], R[i : i + 12][::-1]])).buffer(0.01) for i in range(0, len(C) - 1, 11)])


def surfaces(roads, ways):
    """What lies between the drawn parts of the roads, by kind, and the rounded corners alone.

    A road has its line C, normals N, widths W, kind, and `part`: the runs of samples in which it is drawn by itself."""
    whole = [band(r.C, r.N, r.W) for r in roads] + [LineString(Q).buffer(wd / 2) for Q, wd, _ in ways]
    kinds = [r.kind for r in roads] + [2 if track else 0 for *_, track in ways]
    drawn = shapely.union_all([band(r.C[a : b + 1], r.N[a : b + 1], r.W[a : b + 1]) for r in roads for a, b in r.part])
    near = shapely.union_all([shapely.simplify(LineString(r.C), 0.5).buffer(NEAR) for r in roads])
    ends = shapely.union_all([MultiPoint([Q[e] for Q, *_ in ways for e in (0, -1)]).buffer(18)] + [MultiPoint(r.C[r.hidden]).buffer(14) for r in roads if r.hidden.any()])
    everything = shapely.union_all(whole)
    # Growing and then shrinking the outline rounds the corners. It also bridges roads side by side, so keep it to where roads end.
    fill = everything.buffer(ROUND).buffer(-ROUND).difference(everything).intersection(ends).intersection(near)
    out, below = [], drawn.buffer(-0.4)
    for kind in range(3):
        mine = shapely.union_all([b for b, k in zip(whole, kinds) if k == kind])
        # A corner belongs to the best road it touches. It reaches a little way under the roads, which hides the seam.
        parts = [p for p in shapely.get_parts(fill) if p.buffer(0.1).intersects(mine)]
        fill = shapely.union_all([p for p in shapely.get_parts(fill) if not p.buffer(0.1).intersects(mine)])
        area = shapely.union_all([mine, *(p.buffer(0.05) for p in parts)]).intersection(near).difference(below)
        out.append(shapely.difference(area, shapely.union_all(out).buffer(-0.1)).buffer(0) if out else area.buffer(0))
    return out, whole


def spread(area, step):
    """Points on a grid inside an area."""
    x0, y0, x1, y1 = area.bounds
    X, Y = np.meshgrid(np.arange(x0, x1, step), np.arange(y0, y1, step))
    shapely.prepare(area)
    m = shapely.contains_xy(area, X, Y)
    return np.c_[X[m], Y[m]]


def mesh(area, step=2.0):
    """Points and triangles over an area, with points close enough together to follow the hill."""
    points, index = [], []
    count = 0
    for part in shapely.get_parts(area):
        if part.area < 1:
            continue
        x0, y0, x1, y1 = part.bounds
        # Cutting it into squares gives it points in the middle.
        cells = [shapely.box(x, y, x + step, y + step) for x in np.arange(np.floor(x0 / step) * step, x1, step) for y in np.arange(np.floor(y0 / step) * step, y1, step)]
        for t in shapely.get_parts(shapely.constrained_delaunay_triangles(shapely.intersection(part, cells))):
            for t in shapely.get_parts(t):
                if t.geom_type == "Polygon" and t.area > 1e-4:
                    p = shapely.get_coordinates(shapely.orient_polygons(t, exterior_cw=False))[:3]
                    points.append(p)
                    index.append([count, count + 1, count + 2])
                    count += 3
    points = np.round(np.vstack(points), 2)
    points, at = np.unique(points, axis=0, return_inverse=True)
    return points, at.reshape(-1)[np.array(index)]


def mouths(C, N, W, areas, step):
    """Stretches of verge that something else crosses: from, to, side (1 left), and its kind."""
    out = []
    for side in (1, -1):
        P = C + N * side * (W[:, None] / 2 + 0.4)
        for kind, area in enumerate(areas):
            k = np.nonzero(shapely.contains_xy(area, P[:, 0], P[:, 1]))[0]
            for run in np.split(k, np.nonzero(np.diff(k) > 2)[0] + 1):
                if len(run):
                    out.append([round(max(float(run[0] - 0.5), 0) * step, 1), round(float(run[-1] + 0.5) * step, 1), side, kind])
    return sorted(out)
