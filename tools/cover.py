"""Draws the official land cover map onto a grid of 4 m cells."""

import glob, json, numpy as np, shapely
from pyproj import Transformer
from rasterio.features import rasterize
from rasterio.transform import from_origin
from shapely.geometry import shape

F = Transformer.from_crs(4326, 3763, always_xy=True)
O = json.load(open(".cache/origin.json"))
RS, WIDE, HIGH = 4, 2600, 3300
RX0, RY1 = O[0] - 5200, O[1] + 8900
feats = {}
for f in glob.glob(".cache/area/cover_*.json"):
    for x in json.load(open(f))["features"]:
        feats[x["id"]] = x
cov = [(shapely.transform(shape(x["geometry"]), lambda a: np.c_[F.transform(a[:, 0], a[:, 1])]), x["properties"]["cos25v1_n4_c"]) for x in feats.values()]
codes = sorted({c for _, c in cov})
cos = rasterize([(g, codes.index(c) + 1) for g, c in cov], (HIGH, WIDE), transform=from_origin(RX0, RY1, RS, RS))
np.save(".cache/cos.npy", cos)
json.dump({"codes": codes, "x0": RX0, "y1": RY1, "rs": RS}, open(".cache/cos.json", "w"))
