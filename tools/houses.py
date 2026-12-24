"""Finds buildings by their orange roofs in the aerial photo, adds those from OpenStreetMap and the ones read off by eye, and moves them clear of the tarmac."""

import numpy as np, json, glob
from PIL import Image
from pyproj import Transformer
from scipy.ndimage import label, binary_opening, binary_closing, binary_dilation, map_coordinates, find_objects
from scipy.spatial import cKDTree, ConvexHull
from shapely.geometry import Polygon

W = Transformer.from_crs(3763, 4326, always_xy=True)
G = Transformer.from_crs(4326, 3857, always_xy=True)
F = Transformer.from_crs(4326, 3763, always_xy=True)
C = np.load(".cache/line1.npy")
T = cKDTree(C)
R = 0.4
n = int(300 / R)
keys = [tuple(map(int, f.split("/")[-1][:-4].split("_"))) for f in glob.glob(".cache/photos/*.png")]
i0 = min(k[0] for k in keys)
j1 = max(k[1] for k in keys) + 1
w = max(k[0] for k in keys) + 1 - i0
h = j1 - min(k[1] for k in keys)
M = np.zeros((h * n, w * n, 3), np.uint8)
g = (np.arange(n) + 0.5) * R
for i, j in keys:
    im = np.asarray(Image.open(f".cache/photos/{i}_{j}.png").convert("RGB"), np.float32)
    x0, y0 = G.transform(*W.transform(i * 300 - 3, j * 300 - 3))
    x1, y1 = G.transform(*W.transform(i * 300 + 303, j * 300 + 303))
    X, Y = np.meshgrid(i * 300 + g, (j + 1) * 300 - g)
    mx, my = G.transform(*W.transform(X, Y))
    c = (mx - x0) / (x1 - x0) * im.shape[1] - 0.5
    r = (y1 - my) / (y1 - y0) * im.shape[0] - 0.5
    M[(j1 - j - 1) * n : (j1 - j) * n, (i - i0) * n : (i - i0 + 1) * n] = np.stack(
        [map_coordinates(im[..., k], [r, c], order=1, mode="nearest") for k in range(3)], -1
    )
np.save(".cache/mosaic.npy", M)
json.dump({"x0": i0 * 300, "y1": j1 * 300, "r": R}, open(".cache/mosaic.json", "w"))
Mf = M.astype(np.float32)
r, g_, b = Mf[..., 0], Mf[..., 1], Mf[..., 2]
bright = (r > 105) & (r > 1.42 * b) & (r > 1.27 * g_)
co = np.load(".cache/cos.npy")
cj = json.load(open(".cache/cos.json"))
yy = ((cj["y1"] - (j1 * 300 - (np.arange(h * n) + 0.5) * R)) / cj["rs"]).astype(int)
xx = ((i0 * 300 + (np.arange(w * n) + 0.5) * R - cj["x0"]) / cj["rs"]).astype(int)
built = binary_dilation(np.isin(co, [k + 1 for k, c in enumerate(cj["codes"]) if c[0] == "1"]), iterations=8)[np.ix_(yy, xx)]
m = bright | (built & (r > 84) & (r > 1.27 * b) & (r > 1.2 * g_))
m = binary_opening(binary_closing(m, iterations=1), iterations=2)
L, k = label(m)
H = []


def rect(P):
    h = P[ConvexHull(P).vertices]
    best = None
    for a, b_ in zip(h, np.roll(h, -1, 0)):
        e = (b_ - a) / np.hypot(*(b_ - a))
        f = np.array([-e[1], e[0]])
        u = h @ e
        v = h @ f
        A = np.ptp(u) * np.ptp(v)
        if best is None or A < best[0]:
            c = e * (u.min() + u.max()) / 2 + f * (v.min() + v.max()) / 2
            best = (A, c, e, np.ptp(u), np.ptp(v))
    return best


for t, s in enumerate(find_objects(L)):
    rr, cc = np.nonzero(L[s] == t + 1)
    a = len(rr) * R * R
    if a < 28 or a > 900:
        continue
    P = np.c_[i0 * 300 + (cc + s[1].start + 0.5) * R, j1 * 300 - (rr + s[0].start + 0.5) * R]
    A, c, e, p, q = rect(P)
    if a / A < (0.52 if bright[s][L[s] == t + 1].mean() > 0.5 else 0.66) or min(p, q) < 3.5:
        continue
    if p < q:
        e, p, q = np.array([-e[1], e[0]]), q, p
    H.append([*c, p, q, float(np.arctan2(e[1], e[0])), 1])
print("roofs", len(H))
poly = lambda h: Polygon(
    [
        (h[0] + a * h[2] / 2 * np.cos(h[4]) - b * h[3] / 2 * np.sin(h[4]), h[1] + a * h[2] / 2 * np.sin(h[4]) + b * h[3] / 2 * np.cos(h[4]))
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ]
)
from seen_houses import LOOKS, SEEN

O = np.round(np.load(".cache/line1.npy").mean(0) / 10) * 10
S = [[x + O[0], O[1] - z, l, w, float(np.radians(a)), k] for x, z, l, w, a, k in SEEN]
SP = [poly(h) for h in S]
H = [h for h in H if not any(poly(h).intersection(q).area > 0.25 * poly(h).area for q in SP)] + S
PP = [poly(h) for h in H]
add = 0
for e in json.load(open(".cache/osm.json"))["elements"]:
    if "building" not in e.get("tags", {}) or "geometry" not in e or len(e["geometry"]) < 4:
        continue
    P = np.array([F.transform(q["lon"], q["lat"]) for q in e["geometry"]])
    if T.query(P)[0].min() > 300:
        continue
    A, c, d, p, q = rect(P)
    if p < q:
        d, p, q = np.array([-d[1], d[0]]), q, p
    h = [*c, p, q, float(np.arctan2(d[1], d[0])), 0 if e["tags"]["building"] == "industrial" or p * q > 500 else 1]
    if any(poly(h).intersection(x).area > 8 for x in PP):
        continue
    H.append(h)
    PP.append(poly(h))
    add += 1
print("osm added", add)
# Some houses stand right on the edge of the road. Any that would touch the tarmac move back until they do not.
W_ = np.load(".cache/width.npy")
K = []
for h in H:
    for _ in range(12):
        b_ = np.array(poly(h).exterior.segmentize(1).coords)
        d, i = T.query(b_)
        gap = d - W_[i] / 2
        k = gap.argmin()
        if gap[k] >= 1:
            break
        way = np.array(h[:2]) - C[i[k]]
        h[:2] = (np.array(h[:2]) + way / np.hypot(*way) * (1.05 - gap[k])).tolist()
    if gap[k] < 1:
        print("left out, on the road at", i[k] * 2)
        continue
    K.append(h)
D = T.query(np.array([h[:2] for h in K]))[0]
print("kept", len(K), "within 60 m", (D < 60).sum())
# What each house looks like, for the ones seen from the road.
P = cKDTree(np.array([[h[0] - O[0], O[1] - h[1]] for h in K]))
for x, z, storeys, wall in LOOKS:
    d, i = P.query([x, z])
    if d > 7 or len(K[i]) > 6:
        print("no house of its own at", x, z, round(d))
    else:
        K[i] += [storeys, wall]
json.dump(K, open(".cache/houses.json", "w"))
