"""Draws the official land cover map onto a grid of 4 m cells."""

import glob, json, numpy as np, shapely
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_origin
from shapely.geometry import shape

F = Transformer.from_crs(4326, 3763, always_xy=True)
C = np.load(".cache/line1.npy")
O = np.round(C.mean(0) / 10) * 10
RS = 4
RX0, RY1 = O[0] - 4400, O[1] + 4400
feats = {}
for f in glob.glob(".cache/cos_*.json"):
    for x in json.load(open(f))["features"]:
        feats[x["id"]] = x
cov = [(shapely.transform(shape(x["geometry"]), lambda a: np.c_[F.transform(a[:, 0], a[:, 1])]), x["properties"]["cos25v1_n4_c"]) for x in feats.values()]
codes = sorted({c for _, c in cov})
cos = rasterize([(g, codes.index(c) + 1) for g, c in cov], (2200, 2200), transform=from_origin(RX0, RY1, RS, RS))
np.save(".cache/cos.npy", cos)
json.dump({"codes": codes, "x0": RX0, "y1": RY1, "rs": RS}, open(".cache/cos.json", "w"))
