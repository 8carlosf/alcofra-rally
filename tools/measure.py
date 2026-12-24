"""How close the built roads are to their sources."""

import glob, json
import numpy as np, shapely
from pyproj import Transformer
from scipy.spatial import cKDTree
from shapely.geometry import LineString, shape
from line import resample

w = json.load(open("public/data/world.json"))
data = np.fromfile("public/data/roads.bin", "<f4").reshape(-1, 5)
parts = np.split(data, np.cumsum(w["counts"])[:-1])
F = Transformer.from_crs(4326, 3763, always_xy=True)
at = {}
for e in json.load(open(".cache/area/osm.json"))["elements"]:
    if e["type"] == "way" and "highway" in e.get("tags", {}):
        at.update(zip(e["nodes"], e["geometry"]))
area = {r["id"]: r for r in json.load(open("tools/area.json"))["roads"]}
contours = {f["id"]: f for n in glob.glob(".cache/area/contours_*.json") for f in json.load(open(n))["features"]}
contours = [(f["properties"]["h_ortometr"], shapely.transform(shape(f["geometry"]), lambda a: np.c_[F.transform(a[:, 0], a[:, 1])])) for f in contours.values()]
side, high = [], []
print("road   m built   on the map   sideways mean, most   height against contours")
for r, p in zip(w["roads"], parts):
    C = np.c_[p[:, 0] + w["origin"][0], w["origin"][1] - p[:, 2]]
    osm = np.array([F.transform(at[n]["lon"], at[n]["lat"]) for n in area[r["id"]]["nodes"]])
    d = cKDTree(resample(osm, 0.1)[0]).query(C)[0]
    L, T, e = LineString(C), cKDTree(C), []
    for H, g in contours:
        for q in shapely.get_parts(g.intersection(L)):
            if q.is_empty:
                continue
            e.append(p[T.query(np.array(q.centroid.coords)[0])[1], 1] - H)
    side.append(d)
    high += e
    if r["length"] > 1000:
        print(r["id"], round(r["length"]), round(np.hypot(*np.diff(osm, axis=0).T).sum()), "%.1f %.1f" % (d.mean(), d.max()), "%.1f in %d places" % (np.abs(e).mean(), len(e)) if e else "")
side, high = np.concatenate(side), np.array(high)
print("all roads: sideways from OpenStreetMap %.1f m on average, 95%% within %.1f, most %.1f" % (side.mean(), np.percentile(side, 95), side.max()))
print("height against %d contour crossings: %.1f m on average, 95%% within %.1f, most %.1f" % (len(high), np.abs(high).mean(), np.percentile(np.abs(high), 95), np.abs(high).max()))
