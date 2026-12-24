"""Builds everything the demo loads: heights, land cover, plants, houses and side roads, into public/data."""

import numpy as np, json, os
from pyproj import Transformer
from scipy.ndimage import map_coordinates, gaussian_filter1d as gf, gaussian_filter, uniform_filter
from scipy.spatial import cKDTree
from shapely.geometry import Polygon
import shapely, rasterio
from rasterio.windows import from_bounds
from line import spline, resample
from side_roads import side_ways, OSM, xy, F, ss
from junctions import surfaces, mesh, mouths, NEAR

OUT = "public/data"
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(5)
C = np.load(".cache/line1.npy")
W = np.clip(np.load(".cache/width.npy") - 0.5, 5.4, 7.6)
n = len(C)
STEP = float(np.hypot(*(C[1:] - C[:-1]).T).mean())
O = np.round(C.mean(0) / 10) * 10
LL = Transformer.from_crs(3763, 4326, always_xy=True)
with rasterio.open(".cache/glo30.tif") as d:
    w = from_bounds(-8.42, 40.45, -7.96, 40.80, d.transform).round_offsets().round_lengths()
    G = d.read(1, window=w).astype(float)
    T = d.window_transform(w)
G = gaussian_filter(G, 1.0)
# The 30 m heights include tree tops. The official 25 m contours do not, so pull the heights towards them within about 100 m.
a, b = np.zeros(G.shape), np.zeros(G.shape)
for f in json.load(open(".cache/altimetria_curvas_nivel.json"))["features"]:
    g = f["geometry"]
    for l in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
        l = shapely.get_coordinates(shapely.segmentize(shapely.LineString([p[:2] for p in l]), 2e-4))
        c, r = (l[:, 0] - T.c) / T.a - 0.5, (l[:, 1] - T.f) / T.e - 0.5
        e = f["properties"]["h_ortometr"] - map_coordinates(G, [r, c], order=1, mode="nearest")
        k = (np.abs(e) < 40) & (c > 0) & (r > 0) & (c < G.shape[1] - 1) & (r < G.shape[0] - 1)
        i = (r[k].round().astype(int), c[k].round().astype(int))
        np.add.at(a, i, e[k])
        np.add.at(b, i, 1)
g = (100 / 30.9, 100 / 23.5)
G += gaussian_filter(a, g) / (gaussian_filter(b, g) + 0.005)


def base(P):
    lo, la = LL.transform(P[:, 0], P[:, 1])
    c = (lo - T.c) / T.a - 0.5
    r = (la - T.f) / T.e - 0.5
    return map_coordinates(G, [r, c], order=3, mode="nearest")


h = gf(base(C), 45, mode="nearest")
bank = np.zeros(n)  # 90 m: the 30 m surface model includes tree tops
d = np.gradient(C, axis=0)
d /= np.hypot(*d.T)[:, None]
N = np.c_[-d[:, 1], d[:, 0]]
tree = cKDTree(C)
print(
    "height", h.min().round(1), h.max().round(1), "grade max %", (np.abs(np.gradient(h)) / STEP * 100).max().round(1), "climb", np.diff(h).clip(0).sum().round()
)
# Cuttings seen in Street View that 30 m data cannot show: from, to, side (1 left), height, steepness. Judged by eye.
CUTS = [
    (0, 120, 1, 1.6, 0.9),
    (130, 330, 1, 1, 1),
    (740, 900, 1, 1.2, 0.9),
    (930, 1100, 1, 3.2, 1.6),
    (1330, 1420, 1, 3, 0.8),
    (1520, 1630, 1, 2.2, 0.9),
    (2380, 2480, 1, 3.2, 0.9),
    (2700, 2860, 1, 2.6, 0.8),
    (2960, 3040, 1, 2.4, 0.8),
    (3700, 3860, 1, 2.6, 1.7),
    (4350, 4450, 1, 1.5, 0.8),
    (4740, 4880, 1, 3.8, 1.4),
    (5560, 5680, 1, 1.8, 1),
    (5930, 6060, 1, 3.4, 1.1),
    (6480, 6700, 1, 2.6, 1.4),
    (6520, 6660, -1, 2, 1),
    (7130, 7330, -1, 3.4, 1.7),
    (7900, 8100, 1, 3, 1.7),
    (7950, 8290, -1, 3.2, 1.7),
    (8130, 8260, 1, 3.6, 1.7),
    (8340, 8500, -1, 3, 1.7),
    (8540, 8680, -1, 3.2, 1.7),
    (8730, 8880, -1, 4.4, 1.7),
    (8960, 9060, 1, 2.2, 1.7),
    (8960, 9050, -1, 2, 1.7),
    (9330, 9480, 1, 4.2, 1.7),
    (9340, 9470, -1, 3.4, 1.7),
]
Hs = np.zeros((2, n))
Sl = np.ones((2, n))
sm = np.arange(n) * STEP
for a, b, sd, H_, sl in CUTS:
    k = 0 if sd > 0 else 1
    v = H_ * ss(sm, a - 12, a + 12) * (1 - ss(sm, b - 12, b + 12))
    m = v > Hs[k]
    Hs[k][m] = v[m]
    Sl[k][m] = sl


def near_road(P, reach=95):
    dist, i = tree.query(P, distance_upper_bound=reach)
    m = np.isfinite(dist)
    j = i[m]
    v = P[m] - C[j]
    u = (v * N[j]).sum(1)
    along = (v * d[j]).sum(1) / STEP
    t = np.clip(j + along, 0, n - 1)
    k = np.arange(n)
    return (
        m,
        t,
        u,
        np.hypot(u, np.maximum(np.abs(along) - 1, 0) * STEP),
        np.interp(t, k, h) + np.interp(t, k, bank) * np.clip(u, -4, 4),
        np.interp(t, k, W) / 2,
        j,
    )


def soft(a, b):
    return np.minimum(a * a / (a + 0.5), b) - 0.25 * np.clip(1 - np.abs(a - b) / 1.0, 0, 1) ** 2


def ground_main(P):
    q = base(P)
    m, t, u, off, road, half, j = near_road(P)
    edge = np.clip(off - half - 1.5, 0, None)
    g = q[m]
    slope = np.clip(g - road, -0.5 * edge, 0.6 * edge)
    k = (u < 0).astype(int)
    H_ = Hs[k, j]
    s = Sl[k, j]
    rough = 1 + 0.18 * np.sin(t * 0.9 + off * 0.7) + 0.12 * np.sin(t * 2.3)
    slope = slope + soft(edge * s, H_ * rough) * (1 - ss(edge, 8, 45))
    far = ss(edge, 25, 85)
    q[m] = (road + slope) * (1 - far) + g * far
    return q, m, off, half


ways = side_ways(C, tree, spline, resample)
SP = []
SH = []
SW = []
Zs = [gf(ground_main(Q)[0], 5, mode="nearest") for Q, _, _ in ways]
LS = [np.arange(len(Q)) * 2.0 for Q, _, _ in ways]
# Side roads that share an end meet at one height.
ends = [(k, e) for k in range(len(ways)) for e in (0, -1)]
EP = np.array([ways[k][0][e] for k, e in ends])
EZ = np.array([Zs[k][e] for k, e in ends])
et = cKDTree(EP)
fix = [EZ[et.query_ball_point(p, 1.5)].mean() - z for p, z in zip(EP, EZ)]
for (k, e), dz in zip(ends, fix):
    l = LS[k] if e == 0 else LS[k][::-1]
    Zs[k] = Zs[k] + dz * (1 - ss(l, 0, min(40, l.max())))
# One that ends partway along another meets it there.
for k, e in ends:
    for j in range(len(ways)):
        d_ = np.hypot(*(ways[j][0] - ways[k][0][e]).T)
        i = d_.argmin()
        if j != k and d_[i] < 3 and 2 < i < len(d_) - 3:
            l = LS[k] if e == 0 else LS[k][::-1]
            Zs[k] = Zs[k] + (Zs[j][i] - Zs[k][e]) * (1 - ss(l, 0, min(40, l.max())))
for k, (Q, wd, tr) in enumerate(ways):
    z = Zs[k]
    mm, t, u, of, road, hf, _ = near_road(Q)
    a = 1 - ss(of - hf, 0.5, 14)
    z[mm] = z[mm] * (1 - a) + road * a
    # Next to the main road they lean with it.
    g = np.gradient(Q, axis=0)
    g /= np.hypot(*g.T)[:, None]
    side = np.c_[-g[:, 1], g[:, 0]] * wd / 2
    lean = np.zeros(len(Q))
    l, r = (np.interp(q[1], np.arange(n), h) for q in (near_road(Q[mm] + side[mm], 120), near_road(Q[mm] - side[mm], 120)))
    lean[mm] = (l - r) / 2 * a
    ways[k] = (Q, wd, tr, z, lean)
    SP.append(Q)
    SH.append(z)
    SW.append(np.full(len(Q), wd / 2))
SP = np.vstack(SP)
SH = np.concatenate(SH)
SW = np.concatenate(SW)
stree = cKDTree(SP)
print("side roads", len(ways), "km", round(len(SP) * 2 / 1000, 1))
paved, earth, fill = surfaces(C, N, W, ways)


def side_height(P):
    """Height of the side roads: they meet the edge of the main road level with it."""
    d_, i = stree.query(P, k=4)
    w = 1 / (d_ + 0.2) ** 2
    z = (SH[i] * w).sum(1) / w.sum(1)
    m, _, _, off, road, half, _ = near_road(P)
    a = 1 - ss(off - half, 0, 12)
    z[m] = z[m] * (1 - a) + road * a
    return z


# The rounded corners are road too, for the ground and the plants.
if len(fill):
    z = side_height(fill)
    SP, SH, SW = np.vstack([SP, fill]), np.r_[SH, z], np.r_[SW, np.full(len(fill), 0.8)]
    stree = cKDTree(SP)


# Every corner of a 1 m cell of ground that a junction touches.
under = shapely.union_all([paved, earth]).buffer(1.5)
shapely.prepare(under)


def height(P, sink=True, cell=1.0):
    """Height of the ground. `cell` is how far apart its points are: wide ones need a wider dip, or the ground would cut through the side roads."""
    q, m, off, half = ground_main(P)
    ds, i = stree.query(P, k=3, distance_upper_bound=24)
    s = np.isfinite(ds[:, 2])
    w = 1 / (ds[s] + 0.3) ** 2
    level = (SH[i[s]] * w).sum(1) / w.sum(1)
    i, ds = i[s, 0], ds[:, 0]
    cell = np.broadcast_to(cell, len(P))[s]
    e = ds[s] - SW[i] - cell * 1.4
    a = 1 - ss(e, 0, 5)
    full = np.full(len(P), 1e3)
    full[m] = off - half
    a = a * ss(full[s], 0, 1.5)
    # Next to the main road the ground stays up to hold its verge, except where the side road itself comes in.
    verge = np.where((full[s] < 3.8) & (e > 0), q[s] - 0.15, -1e3)
    q[s] = q[s] * (1 - a) + (level - ((0.12 + 0.07 * cell) * (e < 0) if sink else 0)) * a
    q[s] = np.maximum(q[s], verge)
    if sink:
        u = shapely.contains_xy(under, P[:, 0], P[:, 1])
        q[u] = np.minimum(q[u], side_height(P[u]) - 0.15)
        q[m] -= 0.35 * np.clip((0.7 - (off - half)) / 0.5, 0, 1)
    return q


CELLS = 32
tiles = []


def dist(x, y, s):
    p = np.clip(C[::4], [x, y], [x + s, y + s])
    return np.hypot(*(p - C[::4]).T).min()


def split(x, y, s):
    k = dist(x, y, s)
    side = s > 64 and stree.query([x + s / 2, y + s / 2])[0] < s * 0.71 + 6
    if s > 32 and k < (6 if s == 64 else s * 0.6) or side and (s > 256 or s > 128 and k < 500 or k < 90):
        for a in (0, s / 2):
            for b in (0, s / 2):
                split(x + a, y + b, s / 2)
    elif k < 12000:
        tiles.append((x, y, s))


R = 16384
split(O[0] - R / 2, O[1] - R / 2, R)
P = np.vstack([np.c_[X.ravel(), Y.ravel()] for x, y, s in tiles for g in [np.arange(-1, CELLS + 2) * s / CELLS] for X, Y in [np.meshgrid(x + g, y + s - g)]])
Z = height(P, cell=np.repeat([t[2] / CELLS for t in tiles], (CELLS + 3) ** 2)).reshape(len(tiles), -1)
lo = Z.min(1)
rg = np.maximum(Z.max(1) - lo, 0.01)
np.round((Z - lo[:, None]) / rg[:, None] * 65535).astype("<u2").tofile(OUT + "/ground.bin")
np.stack([C[:, 0] - O[0], h, O[1] - C[:, 1], bank, W], 1).astype("<f4").tofile(OUT + "/road.bin")
# land cover
KINDS = ["grass", "dry", "earth", "litter", "heath", "field", "rock", "vine", "woods"]


def kind(c):
    for p, k in (
        ("1.1", "dry"),
        ("1", "earth"),
        ("2.2.1", "vine"),
        ("2.2", "dry"),
        ("2", "field"),
        ("3", "grass"),
        ("5", "litter"),
        ("6", "heath"),
        ("7.1.2", "rock"),
        ("7", "heath"),
    ):
        if c.startswith(p):
            return KINDS.index(k)
    return 1


cos = np.load(".cache/cos.npy")
cj = json.load(open(".cache/cos.json"))
codes = [""] + cj["codes"]
RS, RX0, RY1 = cj["rs"], cj["x0"], cj["y1"]


def cover(Q):
    r = np.clip(((RY1 - Q[:, 1]) / RS).astype(int), 0, 2199)
    c = np.clip(((Q[:, 0] - RX0) / RS).astype(int), 0, 2199)
    return cos[r, c]


lut = np.array([KINDS.index("woods")] + [kind(c) for c in codes[1:]], np.uint8)
S2 = CELLS + 3
Q = P.reshape(len(tiles), S2, S2, 2)[:, 1:-1, 1:-1].reshape(-1, 2)
K = lut[cover(Q)]
size = np.repeat([t[2] for t in tiles], 33 * 33)
K[(K == KINDS.index("litter")) & (size >= 512)] = KINDS.index("woods")
ds, i = stree.query(Q)
K[ds < SW[i] + 0.6] = KINDS.index("dry")
hs = json.load(open(".cache/houses.json"))
K.tofile(OUT + "/kinds.bin")
# plants
M = np.load(".cache/mosaic.npy")
mj = json.load(open(".cache/mosaic.json"))
lum = M.astype(np.float32).mean(2)
has = lum > 0
L5 = uniform_filter(lum, 5)
R5 = uniform_filter(M[..., 0].astype(np.float32) - M[..., 1], 5)


def photo(Q):
    r = ((mj["y1"] - Q[:, 1]) / mj["r"]).astype(int)
    c = ((Q[:, 0] - mj["x0"]) / mj["r"]).astype(int)
    ok = (r >= 0) & (c >= 0) & (r < lum.shape[0]) & (c < lum.shape[1])
    r[~ok] = 0
    c[~ok] = 0
    ok &= has[r, c]
    return np.where(ok, L5[r, c], np.nan), R5[r, c]


poly = [
    Polygon(
        [
            (
                q[0] + a * (q[2] / 2 + 1.5) * np.cos(q[4]) - b * (q[3] / 2 + 1.5) * np.sin(q[4]),
                q[1] + a * (q[2] / 2 + 1.5) * np.sin(q[4]) + b * (q[3] / 2 + 1.5) * np.cos(q[4]),
            )
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ]
    )
    for q in hs
]
houses = shapely.union_all(poly)
shapely.prepare(houses)
EUC, PINE, OAK, OLIVE, CORK, BUSH, HEATHER, BRACKEN, TUFT, ROCK = range(10)


def scatter(step, a, b):
    x0, y0 = C.min(0) - b
    x1, y1 = C.max(0) + b
    X, Y = np.meshgrid(np.arange(x0, x1, step), np.arange(y0, y1, step))
    Q = np.c_[X.ravel(), Y.ravel()] + rng.uniform(-0.42, 0.42, (X.size, 2)) * step
    D, i = tree.query(Q, distance_upper_bound=b)
    m = np.isfinite(D) & (D >= a)
    return Q[m], D[m], i[m]


def clear(Q, D, i, gap):
    ds, k = stree.query(Q)
    return (D > W[i] / 2 + gap) & (ds > SW[k] + gap * 0.6) & ~shapely.contains_xy(houses, Q[:, 0], Q[:, 1])


def species(c, q):
    c = np.array(codes)[c]
    r = rng.random(len(c))
    t = np.full(len(c), OAK)
    for p, mix in (
        ("5.1.1.6", ((EUC, 0.86), (PINE, 0.94), (OAK, 1))),
        ("5.1.2", ((PINE, 0.68), (EUC, 0.9), (OAK, 1))),
        ("5.1.1.3", ((OAK, 0.9), (PINE, 1))),
        ("5.1.1.8", ((OAK, 0.62), (EUC, 0.85), (PINE, 1))),
        ("2.2.3", ((OLIVE, 1),)),
        ("6", ((PINE, 0.6), (EUC, 1))),
        ("7", ((PINE, 0.6), (EUC, 1))),
        ("1", ((OAK, 0.55), (OLIVE, 0.9), (PINE, 1))),
        ("2", ((OAK, 0.6), (OLIVE, 0.85), (EUC, 1))),
        ("3", ((OAK, 0.8), (PINE, 1))),
    ):
        m = np.char.startswith(c, p)
        lo_ = 0
        for k, hi in mix:
            t[m & (r >= lo_) & (r < hi)] = k
            lo_ = hi
    return t


A = []


def put(Q, t, s):
    A.append(np.c_[Q, height(Q, False), t, s])


codeof = lambda c: np.array([k[:1] or "0" for k in codes])[c]
for step, a, b, big in ((4.6, 0, 60, 1), (6.8, 60, 200, 1.12), (14, 200, 950, 1.7)):
    Q, D, i = scatter(step, a, b)
    m = clear(Q, D, i, 2.3)
    Q, D, i = Q[m], D[m], i[m]
    c = cover(Q)
    l, _ = photo(Q)
    k = codeof(c)
    forest = (k == "5") | (k == "0")
    dark = np.where(np.isnan(l), np.where(forest, 1, 0.05), np.where(k == "5", l < 92, np.where(np.isin(k, ["6", "7"]), 0.03, l < 76)))
    m = rng.random(len(Q)) < dark * np.where(forest, 0.93, 0.75)
    Q, D, c, i = Q[m], D[m], c[m], i[m]
    t = species(c, Q)
    s_ = i * STEP
    left = ((Q - C[i]) * N[i]).sum(1) > 0
    cork = (s_ > 2690) & (s_ < 2900) & (D < 22)
    t[cork] = CORK  # stripped cork oaks beside the road
    put(Q, t, rng.uniform(0.72, 1.2, len(Q)) * big)
    print("trees", step, len(Q))
Q, D, i = scatter(2.6, 0, 24)
m = clear(Q, D, i, 1.9)
Q, D, i = Q[m], D[m], i[m]
c = cover(Q)
k = codeof(c)
l, rg_ = photo(Q)
r = rng.random(len(Q))
p = np.select([k == "5", np.isin(k, ["6", "7"]), k == "1"], [0.42, 0.8, 0.1], 0.13)
p = np.where((l > 98), p * 0.25, p)
m = r < p
Q, D, k, i = Q[m], D[m], k[m], i[m]
r = rng.random(len(Q))
t = np.where(np.isin(k, ["6", "7"]), np.where(r < 0.1, ROCK, np.where(r < 0.72, HEATHER, BUSH)), np.where(r < 0.38, BRACKEN, np.where(r < 0.5, HEATHER, BUSH)))
put(Q, t, rng.uniform(0.6, 1.25, len(Q)))
print("bushes", len(Q))
for sd in (1, -1):  # dry grass along both verges
    s = np.arange(3, n * STEP - 3, 0.8)
    s = s + rng.uniform(-0.4, 0.4, len(s))
    k = np.arange(n) * STEP
    x = np.interp(s, k, C[:, 0])
    y = np.interp(s, k, C[:, 1])
    nx = np.interp(s, k, N[:, 0])
    ny = np.interp(s, k, N[:, 1])
    o = sd * (np.interp(s, k, W) / 2 + 0.75 + rng.exponential(0.55, len(s)))
    Q = np.c_[x + nx * o, y + ny * o]
    D, i = tree.query(Q)
    m = clear(Q, D, i, 0.6) & (rng.random(len(s)) < 0.85)
    Q = Q[m]
    put(Q, np.full(len(Q), TUFT), rng.uniform(0.6, 1.4, len(Q)))
A = np.vstack(A)
D, i = tree.query(A[:, :2])
print("plants", len(A), np.bincount(A[:, 3].astype(int)), "closest trunk to tarmac edge", (D - W[i] / 2)[A[:, 3] < 5].min().round(2))
np.stack([A[:, 0] - O[0], A[:, 2], O[1] - A[:, 1], A[:, 3] + np.clip(A[:, 4] / 2.5, 0, 0.99)], 1).astype("<f4").tofile(OUT + "/plants.bin")
# things
rel = lambda p: [round(float(p[0] - O[0]), 2), round(float(O[1] - p[1]), 2)]
H2 = []
for q in hs:
    e = np.array([np.cos(q[4]), np.sin(q[4])])
    f = np.array([-e[1], e[0]])
    cor = np.array([np.array(q[:2]) + e * a * q[2] / 2 + f * b * q[3] / 2 for a in (-1, 0, 1) for b in (-1, 0, 1)])
    z = height(cor, False)
    H2.append([*rel(q[:2]), round(float(z.max()), 2), round(float(z.min()), 2), round(q[2], 1), round(q[3], 1), round(q[4], 3), *q[5:]])
lines = []
for e in OSM:
    if e["type"] == "way" and e.get("tags", {}).get("power") == "minor_line":
        Q = xy(e)
        z = height(Q, False)
        if tree.query(Q)[0].min() < 140:
            lines.append([[*rel(p), round(float(v), 2)] for p, v in zip(Q, z) if tree.query(p)[0] < 500])
wind = []
for e in json.load(open(".cache/wind.json"))["elements"]:
    p = np.array([F.transform(e["lon"], e["lat"])])
    if tree.query(p)[0][0] < 8000:
        wind.append([*rel(p[0]), round(float(height(p)[0]), 1)])
ribbons = []
for Q, wd, tr, z, lean in ways:  # near the route the surfaces take over
    k = np.arange(len(Q))
    d_ = tree.query(Q)[0]
    keep = np.nonzero((d_ > NEAR - 4) & ((d_ < 170) | (k % 3 == 0) | (k == len(Q) - 1)))[0]
    for run in np.split(keep, np.nonzero(np.diff(keep) > 3)[0] + 1):
        if len(run) > 1:
            ribbons.append({"width": wd, "track": tr, "points": [[*rel(Q[i]), round(float(z[i]), 2), round(float(lean[i]), 2)] for i in run]})
flat = []
for area, track in ((paved, False), (earth, True)):
    P_, index = mesh(area)
    z = side_height(P_)
    flat.append({"track": track, "points": [v for p, h_ in zip(P_, z) for v in (*rel(p), round(float(h_), 3))], "index": index.ravel().tolist()})
json.dump(
    {
        "length": (n - 1) * STEP,
        "origin": O.tolist(),
        "cells": CELLS,
        "tiles": [[x - O[0], O[1] - y - s, s, round(float(a), 3), round(float(b), 4)] for (x, y, s), a, b in zip(tiles, lo, rg)],
        "ways": ribbons,
        "junctions": flat,
        "mouths": mouths(C, N, W, paved, earth, STEP),
        "houses": H2,
        "lines": lines,
        "turbines": wind,
    },
    open(OUT + "/world.json", "w"),
    separators=(",", ":"),
)
print(
    len(tiles),
    "tiles",
    len(H2),
    "houses",
    len(lines),
    "lines",
    len(wind),
    "turbines",
    {f: round(os.path.getsize(OUT + "/" + f) / 1e6, 2) for f in os.listdir(OUT)},
)
