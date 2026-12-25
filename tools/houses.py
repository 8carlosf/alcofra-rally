"""Finds buildings by their orange roofs in the aerial photo, adds those from OpenStreetMap, from Microsoft and the ones read off by eye, and moves them clear of the roads."""

import gzip, os, numpy as np, json, shapely
from multiprocessing import get_context
from pyproj import Transformer
from rasterio.features import shapes
from rasterio.transform import from_origin
from scipy.ndimage import binary_opening, binary_closing, binary_dilation, uniform_filter
from scipy.spatial import cKDTree, ConvexHull
from shapely import STRtree
from shapely.geometry import Polygon
from marks import MARKS, MORE
from photo import mosaic, R
from seen_houses import GONE, LOOKS, SEEN
from survey import NOTES, WALLS

F = Transformer.from_crs(4326, 3763, always_xy=True)
ROADS = {k: v for k, v in np.load(".cache/roads.npz").items()}
A = np.vstack(list(ROADS.values()))
C, W = A[:, :2], A[:, 2]
T = cKDTree(C)
O = np.array(json.load(open(".cache/origin.json")))
co = np.load(".cache/cos.npy")
cj = json.load(open(".cache/cos.json"))
towns = binary_dilation(np.isin(co, [k + 1 for k, c in enumerate(cj["codes"]) if c[0] == "1"]), iterations=8)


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


poly = lambda h: Polygon(
    [
        (h[0] + a * h[2] / 2 * np.cos(h[4]) - b * h[3] / 2 * np.sin(h[4]), h[1] + a * h[2] / 2 * np.sin(h[4]) + b * h[3] / 2 * np.cos(h[4]))
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ]
)


def rects(P):
    """The rectangles that cover the outline of a building: two or three for one shaped like an L or a T."""
    full, c, d, p, q = rect(P)
    shape = Polygon(P).buffer(0)
    if full < 45 or shape.area > 0.82 * full or shape.geom_type != "Polygon":
        return [(c, d, p, q)]
    e, best = np.array([-d[1], d[0]]), None
    for a, b_, size in ((d, e, p), (e, d, q)):
        for t in ((P - c) @ a)[:-1]:
            if abs(t) < size / 2 - 2.5:
                sides = []
                for s in (1, -1):
                    m, w = c + a * t, a * s
                    sides.append(shape.intersection(Polygon([m - b_ * 99, m + b_ * 99, m + b_ * 99 + w * 99, m - b_ * 99 + w * 99])))
                if any(s.geom_type != "Polygon" or s.area < 12 for s in sides):
                    continue
                boxes = [np.array(s.exterior.coords) for s in sides]
                total = sum(rect(x)[0] for x in boxes)
                if best is None or total < best[0]:
                    best = total, boxes
    if best is None or best[0] > 0.92 * full:
        return [(c, d, p, q)]
    return [r for x in best[1] for r in rects(x)]


def cover(s, loss=1.3):
    """Rectangles inside a roof that is no plain rectangle, or several that touch: the largest that fits, then the largest in what is left."""
    P = np.array(s.exterior.coords)
    v = np.diff(P, axis=0)
    long, turn = np.hypot(*v.T), np.arctan2(v[:, 1], v[:, 0])
    a = np.angle((long**2 * np.exp(4j * turn)).sum()) / 4  # the way most of its edges run
    e, f, step = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)]), 0.6
    u, w = np.arange((P @ e).min(), (P @ e).max(), step), np.arange((P @ f).min(), (P @ f).max(), step)
    U, V = np.meshgrid(u, w)
    # What a rectangle gains inside the roof and loses outside it.
    gain = np.where(shapely.contains_xy(s.buffer(0.3), *(U.ravel()[:, None] * e + V.ravel()[:, None] * f).T).reshape(U.shape), 1.0, -loss)
    thin = int(np.ceil(3.4 / step))
    while True:
        best = (0,)
        for top in range(len(w) - thin + 1):
            # The best run of columns for each number of rows from here down.
            total = np.pad(np.cumsum(gain[top:], 0)[thin - 1 :].cumsum(1), ((0, 0), (1, 0)))
            low = np.minimum.accumulate(total[:, : -thin or None], 1)
            more = total[:, thin:] - low
            if not more.size:
                return
            r, k = np.unravel_index(more.argmax(), more.shape)
            if more[r, k] > best[0]:
                best = more[r, k], int(total[r, : k + 1].argmin()), k + thin, top, top + thin + r
        if best[0] * step**2 < 16:
            return
        _, i, k, j, l = best
        gain[j:l, i:k] = -loss
        yield e * (u[0] + (i + k - 1) / 2 * step) + f * (w[0] + (j + l - 1) / 2 * step), e, (k - i) * step, (l - j) * step


def roofs(x0, y0, size):
    """The roofs with their middle in a square of the map."""
    M, left, top = mosaic(x0 - 45, y0 - 45, x0 + size + 45, y0 + size + 45)
    if not M.any():
        return
    r, g_, b = (uniform_filter(M[..., k].astype(np.float32), 3) for k in range(3))
    yy = ((cj["y1"] - (top - (np.arange(M.shape[0]) + 0.5) * R)) / cj["rs"]).astype(int)
    xx = ((left + (np.arange(M.shape[1]) + 0.5) * R - cj["x0"]) / cj["rs"]).astype(int)
    built = towns[np.ix_(yy.clip(0, co.shape[0] - 1), xx.clip(0, co.shape[1] - 1))]
    # Tiles are redder than any field. Old brown ones only count inside the villages.
    red = (r > 105) & (r > 1.42 * b) & (r > 1.27 * g_) | built & (r > 74) & (r > 1.16 * g_) & (r > 1.22 * b)
    m = red | built & (r > 62) & (r > 1.1 * g_) & (r > 1.1 * b) & (g_ < 1.09 * b)
    m = binary_opening(binary_closing(m, iterations=1), iterations=2)
    for s, _ in shapes(m.astype(np.uint8), m, transform=from_origin(left, top, R, R)):
        s = Polygon(s["coordinates"][0], [h for h in s["coordinates"][1:] if Polygon(h).area > 40]).simplify(0.9)
        if not 20 < s.area < 6000:
            continue
        # A ploughed field can be as brown as a shaded roof, but has no red in it.
        a, b_, c, d = ((np.array(s.bounds) - [left, top, left, top]) / [R, -R, R, -R]).astype(int)
        if (red & m)[d : b_ + 1, a : c + 1].mean() < 0.06:
            continue
        whole = rect(np.array(s.exterior.coords))
        parts = [whole[1:]] if s.area > 0.8 * whole[0] and s.area < 500 else list(cover(s))
        if any(p * q > 420 for *_, p, q in parts):  # a whole row of houses: keep closer to the outline
            parts = list(cover(s, 5))
        for c, e, p, q in parts:
            if not (x0 <= c[0] < x0 + size and y0 <= c[1] < y0 + size) or min(p, q) < 3 or p * q > 1100:
                continue
            if p < q:
                e, p, q = np.array([-e[1], e[0]]), q, p
            yield [*c, p, q, float(np.arctan2(e[1], e[0])), 1]


def square(at):
    return list(roofs(*at, 900))


grid = [(x, y) for x in np.arange(C[:, 0].min() - 300, C[:, 0].max() + 300, 900) for y in np.arange(C[:, 1].min() - 300, C[:, 1].max() + 300, 900)]
with get_context("fork").Pool(min(6, os.cpu_count() // 2)) as pool:
    H = sum(pool.map(square, grid, chunksize=1), [])
print("roofs", len(H))
S = [[x + O[0], O[1] - z, l, w, float(np.radians(a)), k] for x, z, l, w, a, k in SEEN]
SAID = [h[:5] for h in S]
SP = [poly(h) for h in S]
OSM = [e for e in json.load(open(".cache/area/osm.json"))["elements"] if "building" in e.get("tags", {}) and len(e.get("geometry", [])) > 3]


def landmark(name, c, wide, deep, f):
    """Written like a house, with the width of the front as its length. The name takes the place of the kind of roof."""
    return [*c, wide, deep, float(np.arctan2(f[0], -f[1])), name, 1, "granite"]


facing = lambda a: np.array([np.sin(np.radians(a)), np.cos(np.radians(a))])
S += [landmark(name, F.transform(lon, lat), wide, deep, facing(a)) for name, lat, lon, wide, deep, a in MORE]
for e in OSM:
    if e["id"] not in MARKS and e["tags"].get("amenity") != "place_of_worship":
        continue
    P = np.array([F.transform(q["lon"], q["lat"]) for q in e["geometry"]])
    _, c, d, p, q = rect(P)
    name, a = MARKS.get(e["id"], ("carvalhal-church" if e["tags"]["building"] == "church" else "chapel", None))
    if a is None:  # the end nearest to a road
        long = d * p / 2 if p > q else np.array([-d[1], d[0]]) * q / 2
        f = min((long, -long), key=lambda v: T.query(c + v)[0]) / np.hypot(*long)
    else:
        f = max((d, -d, np.array([-d[1], d[0]]), np.array([d[1], -d[0]])), key=lambda v: v @ facing(a))
    S.append(landmark(name, c, *((q, p) if abs(f @ d) > 0.7 else (p, q)), f))
for e in json.load(open(".cache/area/osm.json"))["elements"]:
    t = e.get("tags", {})
    name = {"wayside_cross": "cross"}.get(t.get("historic")) or ("shelter" if t.get("shelter") == "yes" else None)
    if e["type"] == "node" and name:
        p = np.array(F.transform(e["lon"], e["lat"]))
        far, i = T.query(p)
        if far < 40:
            way = C[i] - p
            S.append(landmark(name, p, *{"cross": (1.8, 1.8), "shelter": (3, 1.5)}[name], way / np.hypot(*way)))
SP = [poly(h) for h in S]
H = [h for h in H if not any(poly(h).intersection(q).area > (0.02 if isinstance(s[5], str) else 0.25) * poly(h).area for q, s in zip(SP, S))] + S
PP = [poly(h) for h in H]
known = STRtree(PP)
add = 0
for e in OSM:
    P = np.array([F.transform(q["lon"], q["lat"]) for q in e["geometry"]])
    if T.query(P)[0].min() > 300:
        continue
    for c, d, p, q in rects(P):
        if p < q:
            d, p, q = np.array([-d[1], d[0]]), q, p
        h = [*c, p, q, float(np.arctan2(d[1], d[0])), 0 if e["tags"]["building"] == "industrial" or p * q > 500 else 1]
        if q < 2.5 or any(poly(h).intersection(PP[k]).area > min(8, 0.3 * p * q) for k in known.query(poly(h))):
            continue
        H.append(h)
        add += 1
print("osm added", add)


def outlines():
    """The buildings Microsoft found, near the roads."""
    lo, hi = C.min(0) - 500, C.max(0) + 500
    for l in gzip.open(".cache/buildings.csv.gz", "rt"):
        P = np.array(json.loads(l)["geometry"]["coordinates"][0])
        if -8.4 < P[0, 0] < -8 and 40.4 < P[0, 1] < 40.9:
            P = np.c_[F.transform(P[:, 0], P[:, 1])]
            if (P[0] > lo).all() and (P[0] < hi).all() and T.query(P[0])[0] < 450:
                yield Polygon(P)


def colour(s):
    """Red, green and blue of a building in the photo, 0 where there is no photo."""
    x0, y0, x1, y1 = s.bounds
    M, left, top = mosaic(x0, y0, x1, y1)
    x, y = np.meshgrid(np.arange(x0, x1, R), np.arange(y0, y1, R))
    m = shapely.contains_xy(s.buffer(-0.8), x, y)
    return M[((top - y[m]) / R).astype(int), ((x[m] - left) / R).astype(int)].mean(0) if m.any() else (0, 0, 0)


def roof(s):
    """What covers a building: 1 tiles, 2 dark, 0 metal. None for a tree."""
    r, g, b = colour(s)
    if r + g + b < 3:
        return 1  # no photo here
    if g > 1.04 * r and g > 1.04 * b:
        return None
    return 1 if r > 1.13 * b else 0 if r + g + b > 420 or s.area > 300 else 2


# Those outlines lie some metres off, differently from place to place. The houses that both know tell how far.
OUT = sorted(outlines(), key=lambda s: (s.centroid.x // 300, s.centroid.y))  # neighbours share a piece of the photo
known, middle = STRtree([poly(h) for h in H]), np.array([[s.centroid.x, s.centroid.y] for s in OUT])
have = cKDTree(np.array([h[:2] for h in H]))
d, i = have.query(middle)
size = np.array([H[k][2] * H[k][3] for k in i]) / np.array([s.area for s in OUT])
same = np.nonzero((d < 8) & (abs(np.log(size)) < 0.25))[0]
off = np.array([H[k][:2] for k in i[same]]) - middle[same]
_, k = cKDTree(middle[same]).query(middle, 12)
add, gone, found = 0, set(), len(H)
OUT = [shapely.affinity.translate(s, *v) for s, v in zip(OUT, np.median(off[k], 1))]
for s in OUT:
    at = [(int(k), poly(H[k]).intersection(s).area) for k in known.query(s)]
    # One that shows only small parts of a big roof gives way to the whole.
    parts = [k for k, a in at if a > 0.6 * H[k][2] * H[k][3] and not isinstance(H[k][5], str) and H[k][:5] not in SAID]
    if s.area < 14 or sum(a for _, a in at) > (0.45 * s.area if s.area > 60 and len(parts) == len([a for _, a in at if a > 2]) else min(0.25 * s.area, 12)):
        continue
    kind = roof(s)
    if kind is None:
        continue
    gone.update(parts)
    for c, d, p, q in rects(np.array(s.exterior.coords)):
        if q > p:
            d, p, q = np.array([-d[1], d[0]]), q, p
        if q > 2.5:
            H.append([*c, p, q, float(np.arctan2(d[1], d[0])), kind])
            add += 1
print("from Microsoft", add, "instead of", len(gone))
# Bare earth looks like a roof too. One that only its colour gave away has to be redder than that.
seen = STRtree(OUT)
for k, h in enumerate(H[:found]):
    s = poly(h)
    r, g, _ = colour(s)
    if len(h) == 6 and not isinstance(h[5], str) and h[:5] not in SAID and r < 1.18 * g and sum(OUT[j].intersection(s).area for j in seen.query(s)) < 0.1 * s.area:
        gone.add(k)
H = [h for k, h in enumerate(H) if k not in gone]
print("left out in all", len(gone))
# Some houses stand right on the edge of the road. Any that would touch it move back until they do not. Lanes run closer to their houses.
K = []
def clear(h):
    """Moves a building off the roads, and says whether there is room for it."""
    for _ in range(12):
        b_ = np.array(poly(h).exterior.segmentize(1).coords)
        d, i = T.query(b_)
        gap = d - W[i] / 2 - np.where(W[i] < 5.2, 0.4, 1)
        k = gap.argmin()
        if gap[k] >= 0:
            return True
        way = np.array(h[:2]) - C[i[k]]
        h[:2] = (np.array(h[:2]) + way / np.hypot(*way) * (0.05 - gap[k])).tolist()


for h in H:
    at, room = h[:4], clear(h)
    if not room:  # a little smaller, most fit
        for size in (0.9, 0.8, 0.7):
            h[:4] = [*at[:2], at[2] * size, at[3] * size]
            if clear(h):
                room = True
                break
    if not room:
        print("left out, on the road at", *(np.array(h[:2]) - O).round())
        continue
    if len(h) > 6 or isinstance(h[5], str) or min(np.hypot(h[0] - O[0] - x, O[1] - h[1] - z) for x, z in GONE) > 1.5:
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
found = missed = 0
middles = cKDTree(np.array([h[:2] for h in K]))
for road, notes in NOTES.items():
    line = ROADS[road][:, :2]
    for s, _, _, sides in notes:
        k = min(int(s / 2), len(line) - 2)
        way = line[k + 1] - line[k]
        left = np.array([-way[1], way[0]]) / np.hypot(*way)
        for side, words in sides.items():
            for letter, storeys, wall in words:
                if letter != "h":
                    continue
                # The nearest house on that side that has no look yet.
                near = [i for i in middles.query_ball_point(line[k], 40) if len(K[i]) == 6 and (K[i][:2] - line[k]) @ left * (1 if side == "left" else -1) > 0]
                if near:
                    i = min(near, key=lambda i: np.hypot(*(K[i][:2] - line[k])))
                    K[i] += [int(storeys or 1), WALLS.get(wall, "plaster")]
                    found += 1
                else:
                    missed += 1
print("looks from the survey", found, "without a house to match", missed)
# Long and narrow ones are sheds and stables.
for h in K:
    if len(h) == 6 and not isinstance(h[5], str) and max(h[2] / h[3], h[3] / h[2]) > 3:
        h.append(1)
json.dump(K, open(".cache/houses.json", "w"))
