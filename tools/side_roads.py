"""The other roads and tracks near the ones to drive on. They are only there to look at."""

import numpy as np, json
from get import AREA
from line import spline, resample
from pyproj import Transformer

F = Transformer.from_crs(4326, 3763, always_xy=True)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
OSM = json.load(open(".cache/area/osm.json"))["elements"]
DRIVEN = {frozenset(e) for r in AREA["roads"] for e in zip(r["nodes"], r["nodes"][1:])}
xy = lambda e: np.array([F.transform(q["lon"], q["lat"]) for q in e["geometry"]])
WIDE = {"secondary": 6.4, "tertiary": 5.4, "residential": 4.4, "unclassified": 4.6, "service": 4, "track": 2.8}


def side_ways(C, tree):
    out = []
    for e in OSM:
        t = e.get("tags", {}).get("highway")
        if e["type"] != "way" or t not in WIDE:
            continue
        # The stretches that are not one of the roads to drive on.
        free = np.nonzero([frozenset(p) not in DRIVEN for p in zip(e["nodes"], e["nodes"][1:])])[0]
        for run in np.split(free, np.nonzero(np.diff(free) > 1)[0] + 1) if len(free) else ():
            P = xy(e)[run[0] : run[-1] + 2]
            P = P[np.r_[True, np.hypot(*np.diff(P, axis=0).T) > 0.8]]
            if len(P) < 2:
                continue
            Q = resample(spline(P, 1.0), 2.0)[0] if len(P) > 2 else resample(P, 2.0)[0]
            if len(Q) < 3:
                continue
            l = np.arange(len(Q)) * 2.0
            for i, way in ((0, l), (-1, l[::-1])):  # an end on a road moves to where the photo shows that road
                d, k = tree.query(Q[i])
                if d < 7:
                    Q = Q + (C[k] - Q[i]) * (1 - ss(way, 0, min(30, l[-1])))[:, None]
            near = np.nonzero(tree.query(Q)[0] < (300 if t == "track" else 800))[0]
            for part in np.split(near, np.nonzero(np.diff(near) > 1)[0] + 1):
                if len(part) > 4:
                    out.append((Q[part], WIDE[t], t == "track"))
    return out
