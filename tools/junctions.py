"""Where side roads meet the route: one flat surface with rounded corners, and the gaps they leave in the verge."""

import numpy as np
import shapely
from shapely.geometry import LineString, MultiPoint, Polygon

NEAR = 40  # metres from the route within which side roads are surfaces, not ribbons
ROUND = 5  # radius of the corners


def surfaces(C, N, W, ways):
    """The paved and the earth surfaces beside the route, and points spread over the rounded corners."""
    L, R = C + N * W[:, None] / 2, C - N * W[:, None] / 2
    main = shapely.union_all([Polygon(np.vstack([L[i : i + 12], R[i : i + 12][::-1]])).buffer(0.01) for i in range(0, len(C) - 1, 11)])
    near = shapely.simplify(LineString(C), 0.5).buffer(NEAR)
    bands = [LineString(Q).buffer(wd / 2) for Q, wd, *_ in ways]
    ends = MultiPoint([Q[e] for Q, *_ in ways for e in (0, -1)]).buffer(18)
    out, corners = [], []
    for track in (False, True):
        mine = shapely.union_all([b for b, way in zip(bands, ways) if way[2] == track])
        both = main.union(mine)
        # Growing and then shrinking the outline rounds the corners. It also bridges roads side by side, so keep it to where roads end.
        fill = both.buffer(ROUND).buffer(-ROUND).difference(both).intersection(ends).intersection(near)
        corners.append(fill)
        # It reaches a little way under the route, which hides the seam.
        out.append(mine.union(fill.buffer(0.05)).intersection(near).difference(main.buffer(-0.4)).buffer(0))
    out[1] = out[1].difference(out[0].buffer(-0.2))
    fill = shapely.union_all(corners)
    x0, y0, x1, y1 = fill.bounds
    X, Y = np.meshgrid(np.arange(x0, x1, 1.2), np.arange(y0, y1, 1.2))
    shapely.prepare(fill)
    m = shapely.contains_xy(fill, X, Y)
    return *out, np.c_[X[m], Y[m]]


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


def mouths(C, N, W, paved, earth, step):
    """Stretches of verge a side road crosses: from, to, side (1 left), and whether it is paved."""
    out = []
    for side in (1, -1):
        P = C + N * side * (W[:, None] / 2 + 0.4)
        for area, hard in ((paved, 1), (earth, 0)):
            k = np.nonzero(shapely.contains_xy(area, P[:, 0], P[:, 1]))[0]
            for run in np.split(k, np.nonzero(np.diff(k) > 2)[0] + 1):
                if len(run):
                    out.append([round(float(run[0] - 0.5) * step, 1), round(float(run[-1] + 0.5) * step, 1), side, hard])
    return sorted(out)
