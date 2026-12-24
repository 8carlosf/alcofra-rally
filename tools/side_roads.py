"""The other roads and tracks near the route."""

import numpy as np, json
from pyproj import Transformer

F = Transformer.from_crs(4326, 3763, always_xy=True)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
OSM = json.load(open(".cache/osm.json"))["elements"]
ROUTE = {1033556280, 1462851916, 1033556279, 1033556281, 101815681, 1463752574, 159568200, 159568207, 159561038, 1463752547, 1535963933}
xy = lambda e: np.array([F.transform(q["lon"], q["lat"]) for q in e["geometry"]])
WIDE = {"secondary": 6.4, "tertiary": 5.4, "residential": 4.4, "unclassified": 4.6, "service": 4, "track": 2.8}


def side_ways(C, tree, spline, resample):
    out = []
    for e in OSM:
        t = e.get("tags", {}).get("highway")
        if e["type"] != "way" or t not in WIDE or e["id"] in ROUTE:
            continue
        P = xy(e)
        keep = np.r_[True, np.hypot(*np.diff(P, axis=0).T) > 0.8]
        P = P[keep]
        if len(P) < 2:
            continue
        Q = resample(spline(P, 1.0), 2.0)[0] if len(P) > 2 else resample(P, 2.0)[0]
        l = np.arange(len(Q)) * 2.0
        for i, way in ((0, l), (-1, l[::-1])):  # an end on the route moves to where the photo shows the route
            d, k = tree.query(Q[i])
            if d < 7:
                Q = Q + (C[k] - Q[i]) * (1 - ss(way, 0, min(30, l[-1])))[:, None]
        near = tree.query(Q)[0] < (300 if t == "track" else 800)
        idx = np.nonzero(near)[0]
        for run in np.split(idx, np.nonzero(np.diff(idx) > 1)[0] + 1):
            if len(run) > 4:
                out.append((Q[run], WIDE[t], t == "track"))
    return out
