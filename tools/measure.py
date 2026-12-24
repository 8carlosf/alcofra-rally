"""How the built road compares with its sources."""

import numpy as np, json
from pyproj import Transformer
from scipy.spatial import cKDTree

D = "public/data/"
w = json.load(open(D + "world.json"))
R = np.fromfile(D + "road.bin", "<f4").reshape(-1, 5)
B = np.c_[R[:, 0] + w["origin"][0], w["origin"][1] - R[:, 2]]
h = R[:, 1]
from line import resample

osm = np.load(".cache/nodes.npy")
A = resample(osm, 0.1)[0]
fit = resample(np.load(".cache/line_fit.npy"), 0.1)[0]
p = lambda n, d: print(n, "mean %.2f  median %.2f  95%% %.2f  max %.2f m" % (d.mean(), np.median(d), np.percentile(d, 95), d.max()))
print(
    "built length, flat %.0f" % w["length"],
    "along the slope %.0f" % np.hypot(np.hypot(*np.diff(B, axis=0).T), np.diff(h)).sum(),
    "| OSM polyline %.0f" % np.hypot(*np.diff(osm, axis=0).T).sum(),
)
p("sideways from the aerial photo fit", cKDTree(fit).query(B)[0])
p("sideways from OSM", cKDTree(A).query(B)[0])
F = Transformer.from_crs(4326, 3763, always_xy=True)
e = []
T = cKDTree(B)
from shapely.geometry import shape, LineString
import shapely

L = LineString(B)
for f in json.load(open(".cache/altimetria_curvas_nivel.json"))["features"]:
    H = f["properties"]["h_ortometr"]
    if not 440 < H < 840:
        continue
    g = shapely.transform(shape(f["geometry"]), lambda a: np.c_[F.transform(a[:, 0], a[:, 1])][:, :2]).intersection(L)
    for q in getattr(g, "geoms", [g]):
        if not q.is_empty:
            c = np.array(q.centroid.coords)[0]
            i = T.query(c)[1]
            e.append((i * 2, H, h[i] - H))
e = sorted(e)
print("official contour crossings", len(e))
print(" ".join(f"{s}m:{H:.0f}{x:+.1f}" for s, H, x in e))
x = np.array([a[2] for a in e])
print("height error vs contours: mean %.1f, mean size %.1f, worst %.1f" % (x.mean(), np.abs(x).mean(), x[np.abs(x).argmax()]))
