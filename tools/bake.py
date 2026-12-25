"""Builds everything the game loads: heights, land cover, plants, houses and roads, into public/data. The map comes in squares of 1 km, so that a track loads only those it needs."""

import glob, json, os, shutil, sys
from multiprocessing import get_context
import numpy as np, shapely
from scipy.ndimage import gaussian_filter1d as gf, uniform_filter
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from shapely.geometry import Polygon
from get import AREA
import hills, motorway, pack
from junctions import KINDS as TOPS, NEAR, mesh, mouths, spread, surfaces
from line import resample
from photo import mosaic, R as PIXEL
from side_roads import side_ways, OSM, xy, F, ss
from survey import NOTES, along

OUT = "public/data"
ONLY = sys.argv[1:]  # names of squares, to rebuild just those after a small change
if not ONLY:
    shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT + "/squares", exist_ok=True)
O = np.array(json.load(open(".cache/origin.json")))
base = hills.fit(hills.official())

# Where the first road has open field or bushes instead of trees, from docs/road-notes.md: from, to, left 1 or right -1, letter.
OPEN_SIDES = [
    (1500, 1800, -1, "F"), (1900, 2200, -1, "F"), (2250, 2600, 1, "b"), (2250, 2600, -1, "F"), (3400, 3800, -1, "b"),
    (3950, 4600, 1, "F"), (3950, 4600, -1, "F"), (4600, 5000, 1, "b"), (4600, 5000, -1, "b"), (5000, 5800, -1, "F"),
    (7050, 7400, 1, "b"), (7850, 8600, 1, "b"), (7850, 8600, -1, "b"), (8600, 9000, 1, "b"),
]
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
    (3115, 3165, 1, 2, 1),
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


class Road:
    """A road to drive on. The earlier in the list, the more the others give way to it."""

    def __init__(self, id, line):
        self.id = id
        self.C, self.W = line[:, :2], line[:, 2]
        self.n = len(line)
        self.step = float(np.hypot(*np.diff(self.C, axis=0).T).mean())
        self.length = (self.n - 1) * self.step
        d = np.gradient(self.C, axis=0)
        self.d = d / np.hypot(*d.T)[:, None]
        self.N = np.c_[-self.d[:, 1], self.d[:, 0]]
        self.tree = cKDTree(self.C)
        self.box = self.C.min(0), self.C.max(0)
        self.sides, banks, growth = along(NOTES.get(id), self.length, np.median(self.W) < 5.2)
        if id == "r00":
            # The first road has its notes in src/world/roadside.ts.
            self.sides, banks, growth = None, CUTS, OPEN_SIDES
        surface = np.zeros(self.n) if id == "r00" else np.array([next((p["fresh"] for p in self.sides["paint"] if s < p["to"]), 0) for s in np.arange(self.n) * self.step])
        self.kind = {-1: 1, -2: 2}.get(float(np.median(surface)), 0)
        self.Hs, self.Sl = np.zeros((2, self.n)), np.ones((2, self.n))
        sm = np.arange(self.n) * self.step
        for a, b, side, high, steep in banks:
            k = 0 if side > 0 else 1
            v = high * ss(sm, a - 12, a + 12) * (1 - ss(sm, b - 12, b + 12))
            m = v > self.Hs[k]
            self.Hs[k][m], self.Sl[k][m] = v[m], steep
        # What grows beside it, on the left and on the right.
        self.grow = np.full((2, self.n), " ")
        for a, b, side, letter in growth:
            self.grow[0 if side > 0 else 1, (sm >= a) & (sm < b)] = letter

    def near(self, P, reach=95):
        """Of the points within reach: which, how far along in samples, how far to the left, how far from the middle, the height of the road's surface and half its width there, and the closest sample."""
        lo, hi = self.box
        m = ((P > lo - reach) & (P < hi + reach)).all(1)
        dist, i = self.tree.query(P[m], distance_upper_bound=reach)
        ok = np.isfinite(dist)
        m[m] = ok
        j = i[ok]
        v = P[m] - self.C[j]
        u, a = (v * self.N[j]).sum(1), (v * self.d[j]).sum(1) / self.step
        t, k = np.clip(j + a, 0, self.n - 1), np.arange(self.n)
        return m, t, u, np.hypot(u, np.maximum(np.abs(a) - 1, 0) * self.step), np.interp(t, k, self.h), np.interp(t, k, self.W) / 2, j


lines = np.load(".cache/roads.npz")
ROADS = [Road(k, lines[k]) for k in lines]
first = np.r_[0, np.cumsum([r.n for r in ROADS])]
C, W, N = (np.concatenate([getattr(r, k) for r in ROADS]) for k in "CWN")
which = np.repeat(np.arange(len(ROADS)), np.diff(first))
tree = cKDTree(C)

# Heights: smooth along each road, as the 30 m heights include tree tops, and the same where roads meet or lie side by side.
wish = base(C)
rows, cols, vals, right, eq = [], [], [], [], 0


def equation(k, v, to, weight):
    """Adds equations: the sum of heights k times v should be `to`."""
    global eq
    m = len(k)
    rows.append(np.repeat(np.arange(eq, eq + m), k.shape[1]))
    cols.append(k.ravel())
    vals.append((np.broadcast_to(v, k.shape) * weight).ravel())
    right.append(np.broadcast_to(to, m) * weight)
    eq += m


everything = np.arange(len(C))
equation(everything[:, None], 1, wish, 1)
for a, b in zip(first, first[1:]):
    k = np.arange(a, b - 2)
    equation(np.c_[k, k + 1, k + 2], np.array([1, -2, 1]), 0, (45 / 1.177) ** 2)  # as smooth as an average over 90 m
# The first road stays as it was.
equation(everything[: first[1], None], 1, gf(wish[: first[1]], 45, mode="nearest"), 1e3)
for a, r in zip(first, ROADS):
    r.hidden = np.zeros(r.n, bool)
for i, a in enumerate(ROADS):
    for j in range(i + 1, len(ROADS)):
        b = ROADS[j]
        if (a.box[0] > b.box[1] + 9).any() or (b.box[0] > a.box[1] + 9).any():
            continue
        dist, k = a.tree.query(b.C, distance_upper_bound=9)
        m = np.nonzero(np.isfinite(dist))[0]
        m = m[dist[m] < (a.W[k[m]] + b.W[m]) / 2 + 0.5]
        if not len(m):
            continue
        t = np.clip(k[m] + ((b.C[m] - a.C[k[m]]) * a.d[k[m]]).sum(1) / a.step, 0, a.n - 1.001)
        p, f = t.astype(int), t % 1
        equation(np.c_[first[j] + m, first[i] + p, first[i] + p + 1], np.c_[np.ones(len(m)), f - 1, -f], 0, 100)
        # The lesser road is not drawn by itself where it meets a greater one.
        reach = round(8 / b.step)
        for q in m:
            b.hidden[max(q - reach, 0) : q + reach + 1] = True
E = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (eq, len(C))).tocsc()
h = spsolve((E.T @ E).tocsc(), E.T @ np.concatenate(right))
for a, b, r in zip(first, first[1:], ROADS):
    r.h = h[a:b]
    k = np.nonzero(~r.hidden)[0]
    runs = np.split(k, np.nonzero(np.diff(k) > 1)[0] + 1) if len(k) else []
    # One sample more at each end lies over the shape of the junction, a little higher.
    r.part = [(max(q[0] - 1, 0), min(q[-1] + 1, r.n - 1)) for q in runs if len(q) > 2]
    shown = np.zeros(r.n, bool)
    for p, q in r.part:
        shown[p : q + 1] = True
    r.hidden = ~shown
steep = sorted(((np.abs(np.gradient(r.h)) / r.step * 100).max().round(1), r.id) for r in ROADS)[::-1]
print("roads", len(ROADS), "km", round(sum(r.length for r in ROADS) / 1000, 1), "height", h.min().round(1), h.max().round(1), "steepest %", steep[:8])


def soft(a, b):
    return np.minimum(a * a / (a + 0.5), b) - 0.25 * np.clip(1 - np.abs(a - b) / 1.0, 0, 1) ** 2


def surface(P):
    """Height of the nearest roads, the closest counting most, and how far it is to the nearest edge."""
    z, w, e = np.zeros(len(P)), np.zeros(len(P)), np.full(len(P), 1e3)
    for r in ROADS:
        m, _, _, off, road, half, _ = r.near(P)
        k = np.maximum(off - half, 0)
        v = (k + 0.3) ** -3
        z[m] += v * road
        w[m] += v
        e[m] = np.minimum(e[m], off - half)
    return z / np.maximum(w, 1e-12), e


def ground_main(P):
    """The hills, shaped by the roads to drive on, and how far it is to the edge of the nearest."""
    g = base(P)
    change, w, e = np.zeros(len(P)), np.zeros(len(P)), np.full(len(P), 1e3)
    for r in ROADS:
        m, t, u, off, road, half, j = r.near(P)
        if not m.any():
            continue
        edge = np.clip(off - half - 1.5, 0, None)
        slope = np.clip(g[m] - road, -0.5 * edge, 0.6 * edge)
        k = (u < 0).astype(int)
        rough = 1 + 0.18 * np.sin(t * 0.9 + off * 0.7) + 0.12 * np.sin(t * 2.3)
        slope = slope + soft(edge * r.Sl[k, j], r.Hs[k, j] * rough) * (1 - ss(edge, 8, 45))
        near = 1 - ss(edge, 25, 85) + 1e-9
        v = near * (np.maximum(off - half, 0) + 0.3) ** -3
        change[m] += v * near * (road + slope - g[m])
        w[m] += v
        e[m] = np.minimum(e[m], off - half)
    return g + change / np.maximum(w, 1e-30), e


# Bus stops on the map. The first road has its own list.
for e in OSM:
    if e.get("tags", {}).get("highway") == "bus_stop":
        p = np.array(motorway.F.transform(e["lon"], e["lat"]))
        far, i, r = min(((*r.tree.query(p), r) for r in ROADS[1:]), key=lambda v: v[0])
        if far < 9:
            r.sides.setdefault("signs", []).append({"at": round(float(i * r.step), 1), "side": "left" if (p - r.C[i]) @ r.N[i] > 0 else "right", "kind": "bus"})
ways = side_ways(C, tree)

# Rivers and streams: they only ever run down, in a bed of their own.
STREAM = {"river": 6.5, "stream": 2.2}
rivers = []
for e in OSM:
    t = e.get("tags", {})
    if e["type"] != "way" or t.get("waterway") not in STREAM or t.get("intermittent") == "yes" or len(e["nodes"]) < 2:
        continue
    P = xy(e)
    if tree.query(P)[0].min() > 900:
        continue
    rivers.append((e["nodes"], P, STREAM[t["waterway"]] if t["waterway"] == "stream" or "Couto" not in t.get("name", "") else 4.5, t.get("tunnel")))
# Pieces of the same river follow each other, so the level at the end of one is the start of the next.
level_at, runs = {}, []
pools = [Polygon(xy(e)) for e in OSM if e.get("tags", {}).get("natural") == "water" and len(e.get("nodes", [])) > 3]
for nodes, P, wide, tunnel in rivers:
    P = P[np.r_[True, np.hypot(*np.diff(P, axis=0).T) > 0.5]]
    if len(P) > 1:
        Q = resample(P, 2.0)[0]
        g = np.gradient(Q, axis=0)
        g /= np.maximum(np.hypot(*g.T), 1e-9)[:, None]
        across = np.c_[-g[:, 1], g[:, 0]]
        half, pond = np.full(len(Q), wide / 2), np.full(len(Q), -1)
        for k, pool in enumerate(pools if wide > 3 else []):
            for i in np.nonzero(shapely.contains_xy(pool, *Q.T))[0]:
                # As wide as the pool is here, and in its middle.
                cut = min(shapely.get_parts(pool.intersection(shapely.LineString([Q[i] - across[i] * 25, Q[i] + across[i] * 25]))), key=lambda s: s.distance(shapely.Point(Q[i])))
                a, b = np.array(cut.coords)[[0, -1]]
                Q[i], half[i], pond[i] = (a + b) / 2, max(np.hypot(*(b - a)) / 2, wide / 2), k
        half = gf(half, 1.5, mode="nearest")
        Q = np.c_[gf(Q[:, 0], 1, mode="nearest"), gf(Q[:, 1], 1, mode="nearest")] if (pond >= 0).any() else Q
        low = gf(np.min([base(Q + across * o) for o in (-14, -7, 0, 7, 14)], 0), 10, mode="nearest") - 0.8
        for k in set(pond) - {-1}:
            low[pond == k] = low[pond == k].min()
        runs.append([nodes[0], nodes[-1], Q, half, low])
# One that ends partway along another comes down to its level there.
into, first_at = {}, {}
for a, (*_, Q, _, _) in enumerate(runs):
    for b, (*_, line, _, _) in enumerate(runs):
        d_ = np.hypot(*(line - Q[-1]).T)
        if a != b and d_.min() < 2.5 and 0 < d_.argmin() < len(line) - 1:
            into[a] = b, d_.argmin()
for _ in range(60):  # downhill from piece to piece
    moved = 0
    for a, run in enumerate(runs):
        z = np.minimum.accumulate(np.minimum(run[4], level_at.get(run[0], np.inf)))
        # Both come down to the lower one where they meet.
        meet = first_at.get(run[1], np.inf)
        if a in into:
            other, at = runs[into[a][0]][4], into[a][1]
            meet = min(meet, other[at])
            other[at:] = np.minimum(other[at:], z[-1])
        # Mountain streams fall steeply: a gentler limit would dig them into the hill.
        z = np.minimum(z, meet + 1.5 * np.arange(len(z))[::-1])
        first_at[run[0]] = min(first_at.get(run[0], np.inf), z[0])
        moved = max(moved, np.abs(z - run[4]).max())
        run[4] = z
        if z[-1] < level_at.get(run[1], np.inf):
            level_at[run[1]] = z[-1]
    if moved < 0.01:
        break
RP, RH, RW = np.vstack([r[2] for r in runs]), np.concatenate([r[4] for r in runs]), np.concatenate([r[3] for r in runs])
rtree = cKDTree(RP)
print("rivers", len(runs), "km", round(len(RP) * 2 / 1000, 1))
# Bridges, where a road that is seen goes over one.
bridges = []
for *_, Q, wide, z in runs:
    line = shapely.LineString(Q)
    for r in ROADS:
        if (r.box[0] > Q.max(0) + 9).any() or (Q.min(0) > r.box[1] + 9).any():
            continue
        for p in shapely.get_parts(line.intersection(shapely.LineString(r.C))):
            if p.geom_type != "Point":
                continue
            p = np.array(p.coords)[0]
            i, j = r.tree.query(p)[1], cKDTree(Q).query(p)[1]
            flow = Q[min(j + 2, len(Q) - 1)] - Q[max(j - 2, 0)]
            slant = max(abs(r.d[i, 0] * flow[1] - r.d[i, 1] * flow[0]) / np.hypot(*flow), 0.4)
            if r.h[i] - z[j] > 1.2:
                bridges.append((p, {"x": round(float(p[0] - O[0]), 2), "z": round(float(O[1] - p[1]), 2), "y": round(float(r.h[i]), 2), "dx": round(float(r.d[i, 0]), 3), "dz": round(float(-r.d[i, 1]), 3), "half": round(float(r.W[i] / 2 + 1.25), 2), "span": round(float(wide[j]) * 2 / slant, 1), "water": round(float(z[j]), 2)}))
def beside_bridge(P, z, half, long):
    """The lines of what stands on both sides of a bridge, along the road over it."""
    d = np.gradient(P, axis=0)
    n = np.c_[-d[:, 1], d[:, 0]] / np.hypot(*d.T)[:, None]
    k = np.linspace(0, len(P) - 1, max(round(long / 2), 2) + 1)
    at = lambda v: np.interp(k, np.arange(len(P)), v)
    return [[[round(float(x - O[0]), 2), round(float(O[1] - y), 2), round(float(h), 2)] for x, y, h in zip(at(P[:, 0] + s * half * n[:, 0]), at(P[:, 1] + s * half * n[:, 1]), at(z))] for s in (1, -1)]


# What stands along the bridges, from Street View: road, about how far from its start, railing or parapet, how long. The others have nothing.
RAILS = [("r04", 2644, "yellow", 26), ("r07", 8256, "blue", 26), ("r07", 8534, "blue", 14), ("r03", 9490, "metal", 18), ("r32", 378, "metal", 9), ("r03", 5598, "metal", 7), ("r03", 5302, "plaster", 6), ("r03", 6064, "plaster", 6)]
for id, s, role, long in RAILS:
    r = next(r for r in ROADS if r.id == id)
    i = int(s / r.step)
    near = min(bridges, key=lambda b: np.hypot(*(b[0] - r.C[i])))
    assert np.hypot(*(near[0] - r.C[i])) < 12, (id, s)
    i = r.tree.query(near[0])[1]
    k = i - round(long / 2 / r.step), i + round(long / 2 / r.step) + 1
    # The notes about walls beside the road end where the bridge begins.
    a, b = i * r.step - long / 2 - 1, i * r.step + long / 2 + 1
    for kind in ("walls", "hedges", "barriers"):
        r.sides[kind] = [{**e, "from": max(e["from"], u), "to": min(e["to"], v)} for e in r.sides[kind] for u, v in ((0, a), (b, 1e6)) if min(e["to"], v) - max(e["from"], u) > 1]
    near[1].update(rail=role, rails=beside_bridge(r.C[slice(*k)], r.h[slice(*k)], near[1]["half"], long))
print("bridges", len(bridges))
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
SP, SH, SW = [], [], []
for k, (Q, wd, tr) in enumerate(ways):
    road, e = surface(Q)
    a = 1 - ss(e, 0.5, 14)
    z = Zs[k] * (1 - a) + road * a
    # Next to a road they lean with it.
    g = np.gradient(Q, axis=0)
    g /= np.hypot(*g.T)[:, None]
    side = np.c_[-g[:, 1], g[:, 0]] * wd / 2
    m = e < 14
    lean = np.zeros(len(Q))
    lean[m] = (surface(Q[m] + side[m])[0] - surface(Q[m] - side[m])[0]) / 2 * a[m]
    ways[k] = (Q, wd, tr, z, lean)
    SP.append(Q)
    SH.append(z)
    SW.append(np.full(len(Q), wd / 2))
SP, SH, SW = np.vstack(SP), np.concatenate(SH), np.concatenate(SW)
stree = cKDTree(SP)
print("side roads", len(ways), "km", round(len(SP) * 2 / 1000, 1))
# The lanes have bridges too, over the rivers but not over every stream.
for *_, line, wide, level_ in runs:
    if wide.min() < 2:
        continue
    for Q, wd, _, z, _ in ways:
        d_ = cKDTree(line).query(Q)[0]
        i = d_.argmin()
        if d_[i] > 1.5 or not 0 < i < len(Q) - 1 or tree.query(Q[i])[0] > 900:
            continue
        j = np.hypot(*(line - Q[i]).T).argmin()
        way, flow = Q[i + 1] - Q[i - 1], line[min(j + 2, len(line) - 1)] - line[max(j - 2, 0)]
        way, flow = way / np.hypot(*way), flow / np.hypot(*flow)
        slant = max(abs(way[0] * flow[1] - way[1] * flow[0]), 0.4)
        k = round((float(wide[j]) * 2 / slant + 5) / 4)  # lanes have a point every 2 m
        if z[i] - level_[j] > 1.2 and not any(np.hypot(*(Q[i] - p)) < 12 for p, _ in bridges):
            bridges.append((Q[i], {"x": round(float(Q[i, 0] - O[0]), 2), "z": round(float(O[1] - Q[i, 1]), 2), "y": round(float(z[i]), 2), "dx": round(float(way[0]), 3), "dz": round(float(-way[1]), 3), "half": round(wd / 2 + 1, 2), "span": round(float(wide[j]) * 2 / slant, 1), "water": round(float(level_[j]), 2), **({"rail": "granite", "rails": beside_bridge(Q[max(i - k, 0) : i + k + 1], z[max(i - k, 0) : i + k + 1], wd / 2 + 1, 4 * k)} if wide[j] * 2 / slant > 3.3 else {})}))
print("bridges with those of the lanes", len(bridges))
A25, crossings = motorway.build(base, [(r.C, r.h, True) for r in ROADS] + [(w[0], w[3], False) for w in ways])
print("motorway", len(A25), "sides, crossed over by", len(crossings), "roads")
(paved, setts, earth), bands = surfaces(ROADS, [w[:3] for w in ways])
flat = shapely.union_all([paved, setts, earth])
shapely.prepare(flat)


def level(P):
    """Height of the junctions and the side roads."""
    z, e = surface(P)
    d_, i = stree.query(P, k=4)
    w = 1 / (d_ + 0.2) ** 2
    way = (SH[i] * w).sum(1) / w.sum(1)
    a, b = (np.maximum(e, 0) + 0.3) ** -3, (np.maximum(d_[:, 0] - SW[i[:, 0]], 0) + 0.3) ** -3
    return (z * a + way * b) / (a + b)


# Every corner of a 1 m cell of ground that a junction touches.
under = flat.buffer(1.5)
shapely.prepare(under)


def height(P, sink=True, cell=1.0, yards=True):
    """Height of the ground, level round the houses if `yards`. `cell` is how far apart its points are: wide ones need a wider dip, or the ground would cut through the side roads."""
    q, full = ground_main(P)
    ds, i = stree.query(P, k=3, distance_upper_bound=24)
    s = np.isfinite(ds[:, 2])
    w = 1 / (ds[s] + 0.3) ** 2
    way = (SH[i[s]] * w).sum(1) / w.sum(1)
    i, ds = i[s, 0], ds[:, 0]
    size = np.broadcast_to(cell, len(P))
    cell = size[s]
    e = ds[s] - SW[i] - cell * 1.4
    a = (1 - ss(e, 0, 5)) * ss(full[s], 0, 1.5)
    # Next to a road the ground stays up to hold its verge, except where a side road itself comes in.
    verge = np.where((full[s] < 3.8) & (e > 0), q[s] - 0.15, -1e3)
    q[s] = q[s] * (1 - a) + (way - ((0.12 + 0.07 * cell) * (e < 0) if sink else 0)) * a
    q[s] = np.maximum(q[s], verge)
    # The motorway cuts through the hills, also under the bridges over it, but its banks leave the roads free.
    free = np.minimum(full, np.where(np.isfinite(ds), ds - SW[stree.query(P)[1]], 99))
    before = q.copy()
    q = motorway.ground(P, q, A25, size)
    q = np.where(free < 1.5 + size, np.minimum(q, before), q)
    # The bed of the rivers and their banks, up to the walls of the bridges.
    dr, j = rtree.query(P, distance_upper_bound=60)
    m = np.isfinite(dr)
    c = size[m]
    out = dr[m] - RW[j[m]] - c * 0.8
    bed = RH[j[m]] + np.where(out < 0, -0.7, -0.7 + out * 0.75)
    way = np.where(np.isfinite(ds[m]), ds[m] - SW[stree.query(P[m])[1]], 99)
    # The banks end short of the roads, but at a bridge the river comes right up to its stones.
    gap = np.full(m.sum(), 3.5)
    for p, k in bridges:
        u, v = P[m, 0] - p[0], P[m, 1] - p[1]
        along, off = np.abs(u * k["dx"] - v * k["dz"]), np.abs(u * k["dz"] + v * k["dx"])
        n = (along < k["span"] / 2 + 4) & (off < k["half"] + 6)
        gap[n] = 0.9 + 2.6 * ss(along[n] - k["span"] / 2, 1, 4)
    keep = ss(np.minimum(full[m] - gap, way - 1.2), 0, 0.6)
    q[m] = q[m] * (1 - keep) + np.minimum(q[m], bed) * keep
    if yards:
        free[m] = np.minimum(free[m], out - 1)
        q = level_yards(P, q, np.minimum(full, free - size))
    if sink:
        u = shapely.contains_xy(under, P[:, 0], P[:, 1])
        if u.any():
            # The lowest within a metre, as the paving is flat between its points.
            q[u] = np.minimum(q[u], level(P[u]) - 0.15)
            u = shapely.contains_xy(flat, P[:, 0], P[:, 1])
            for d in ([1, 0], [-1, 0], [0, 1], [0, -1]):
                R = P[u] + d
                q[u] = np.where(shapely.contains_xy(flat, R[:, 0], R[:, 1]), np.minimum(q[u], level(R) - 0.1), q[u])
        q -= 0.35 * np.clip((0.7 - full) / 0.5, 0, 1)
    return q


# Houses stand level: the ground is cut away above them and filled up below. On a steep slope they have a lower storey that opens downhill.
STOREY = 2.7
hs = json.load(open(".cache/houses.json"))
HB = np.array([h[:5] for h in hs])
HE = np.c_[np.cos(HB[:, 4]), np.sin(HB[:, 4])]
HF = np.c_[-HE[:, 1], HE[:, 0]]
htree = cKDTree(HB[:, :2])
sides = np.array([(a, b) for a in (-1, 0, 1) for b in (-1, 0, 1)]) / 2
HP = HB[:, None, :2] + HE[:, None] * (sides[:, :1] * HB[:, None, 2:3]) + HF[:, None] * (sides[:, 1:] * HB[:, None, 3:4])
HZ = height(HP.reshape(-1, 2), False, yards=False).reshape(-1, 9)
FLOOR, CELLAR = np.zeros((2, len(hs)))
for i, h in enumerate(hs):
    low, high = HZ[i].min(), HZ[i].max()
    if isinstance(h[5], str) or not h[5] or high - low < 2.4:  # churches and halls are level too, or stand on a base
        FLOOR[i] = (low + high) / 2
        CELLAR[i] = FLOOR[i] - (max(high - low - 5, 0) if h[5] else 0)
        continue
    FLOOR[i] = high - max(high - low - STOREY, 0) / 2
    CELLAR[i] = FLOOR[i] - STOREY
    if len(h) > 6:
        # The storeys were counted from the road, which may run below the house.
        side = HZ[i][[1, 3, 5, 7]][np.argmin(tree.query(HP[i][[1, 3, 5, 7]])[0])]
        if side < (FLOOR[i] + CELLAR[i]) / 2:
            if h[6] > 1:
                h[6] -= 1
            else:
                FLOOR[i] = CELLAR[i]


def level_yards(P, q, clear):
    """The ground with the yards of the houses in it. `clear` is how far it is to a road: the yards end before it."""
    d, i = htree.query(P, k=8, distance_upper_bound=45)
    m = np.isfinite(d[:, 0]) & (clear > 0.5)
    near, i, p = np.isfinite(d[m]), np.minimum(i[m], len(hs) - 1), P[m]
    v = p[:, None] - HB[i, :2]
    out = np.maximum(np.abs((v * HE[i]).sum(-1)) - HB[i, 2] / 2, np.abs((v * HF[i]).sum(-1)) - HB[i, 3] / 2)
    out = np.where(near & ~np.isin(i, OPEN), np.maximum(out - 1.5, 0), 99)
    w = (out + 0.3) ** -3.0
    change = np.clip(q[m][:, None], CELLAR[i], FLOOR[i]) - q[m][:, None]
    q = q.copy()
    q[m] += (change * w * (1 - ss(out, 0, 5))).sum(1) / w.sum(1) * ss(clear[m], 1.9, 4.5)
    return q


OPEN = [i for i, h in enumerate(hs) if h[5] in ("cemetery", "cross", "car", "shelter")]
CELLS, SQUARE, SPAN = 32, 1024, 32768
# Names on the map of all roads.
PLACES = ("Alcofra", "Cambra", "Carvalhal de Vermilhas", "Varzielas", "Espinho", "Mogueirães")
some = C[::3]


def dist(x, y, s, P=some):
    return np.hypot(*(np.clip(P, [x, y], [x + s, y + s]) - P).T).min()


def split(x, y, s, into):
    """Tiles of ground, smaller and smaller towards the roads. Squares that have smaller ones inside are cut up on their own."""
    k = dist(x, y, s)
    middle = [x + s / 2, y + s / 2]
    side = s > 64 and min(stree.query(middle)[0], rtree.query(middle)[0] if k < 900 else np.inf) < s * 0.71 + 6
    if s > 32 and k < (6 if s == 64 else s * 0.6) or side and (s > 256 or s > 128 and k < 500 or k < 90):
        if s == SQUARE and into is far:
            squares.append((x, y))
            far.append((x, y, s))
            return
        for a in (0, s / 2):
            for b in (0, s / 2):
                split(x + a, y + b, s / 2, into)
    elif k < 12000:
        into.append((x, y, s))


# land cover
KINDS = ["grass", "dry", "earth", "litter", "heath", "field", "rock", "vine", "woods", "paved"]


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
    r, c = ((RY1 - Q[:, 1]) / RS).astype(int), ((Q[:, 0] - RX0) / RS).astype(int)
    ok = (r >= 0) & (c >= 0) & (r < cos.shape[0]) & (c < cos.shape[1])
    return np.where(ok, cos[r * ok, c * ok], 0)


lut = np.array([KINDS.index("woods")] + [kind(c) for c in codes[1:]], np.uint8)




def ground(tiles):
    """Lowest point and range of each tile, its heights as shares of that, and the kind of ground."""
    P = np.vstack([np.c_[X.ravel(), Y.ravel()] for x, y, s in tiles for g in [np.arange(-1, CELLS + 2) * s / CELLS] for X, Y in [np.meshgrid(x + g, y + s - g)]])
    size = np.array([t[2] for t in tiles])
    Z = height(P, cell=np.repeat(size / CELLS, (CELLS + 3) ** 2)).reshape(len(tiles), -1)
    lo, rg, packed = pack.heights(Z)
    S2 = CELLS + 3
    Q = P.reshape(len(tiles), S2, S2, 2)[:, 1:-1, 1:-1].reshape(-1, 2)
    K = lut[cover(Q)]
    K[(K == KINDS.index("litter")) & (np.repeat(size, 33 * 33) >= 512)] = KINDS.index("woods")
    # Close to the roads the aerial photo says more than the map: yards and squares, green fields and dry grass.
    near = np.nonzero(np.repeat(size, 33 * 33) <= 128)[0]
    if len(near):
        M, left, top = mosaic(*Q[near].min(0) - 2, *Q[near].max(0) + 2)
        if M.any():
            S = np.stack([uniform_filter(M[..., k].astype(np.float32), 5) for k in range(3)], -1)
            r_, g_, b_ = S[((top - Q[near, 1]) / PIXEL).astype(int), ((Q[near, 0] - left) / PIXEL).astype(int)].T
            most = np.maximum(np.maximum(r_, g_), b_)
            grey = (most - np.minimum(np.minimum(r_, g_), b_)) / np.maximum(most, 1)
            woods = np.isin(K[near], [KINDS.index(k) for k in ("litter", "heath", "rock", "woods")])
            seen = np.select([most < 85, (grey < 0.14) & (most > 118) & (htree.query(Q[near])[0] < 45), g_ > r_ * 1.03, (r_ > 135) & (g_ > r_ * 0.8), r_ > g_ * 1.12], [255, 9, 0, 1, 2], 255)
            use = (seen < 255) & (~woods | (seen == 9))
            K[near[use]] = seen[use]
    ds, i = stree.query(Q)
    K[ds < SW[i] + 0.6] = KINDS.index("dry")
    list_ = [[x - O[0], O[1] - y - s, s, round(float(a), 3), round(float(b), 4)] for (x, y, s), a, b in zip(tiles, lo, rg)]
    return list_, packed, K


def drawn(tiles, Q):
    """Height of the ground at some points as the game draws it: two triangles in each cell."""
    z = height(Q, False)
    for x, y, s in tiles:
        m = np.nonzero((Q[:, 0] >= x) & (Q[:, 0] < x + s) & (Q[:, 1] > y) & (Q[:, 1] <= y + s))[0]
        if not len(m):
            continue
        step = s / CELLS
        g = np.arange(CELLS + 1) * step
        X, Y = np.meshgrid(x + g, y + s - g)
        Z = height(np.c_[X.ravel(), Y.ravel()], cell=step).reshape(CELLS + 1, -1)
        u, v = (Q[m, 0] - x) / step, (y + s - Q[m, 1]) / step
        c, r = np.minimum(u.astype(int), CELLS - 1), np.minimum(v.astype(int), CELLS - 1)
        u, v = u - c, v - r
        a, b, e, f = Z[r, c], Z[r, c + 1], Z[r + 1, c], Z[r + 1, c + 1]
        # The lowest that either way of cutting the cell gives, so that nothing hangs in the air.
        z[m] = np.minimum(np.where(u + v < 1, a + (b - a) * u + (e - a) * v, f + (e - f) * (1 - u) + (b - f) * (1 - v)), np.where(u > v, a + (b - a) * u + (f - b) * v, a + (e - a) * v + (f - e) * u))
    return z


squares, far = [], []
split(O[0] - SPAN / 2, O[1] - SPAN / 2, SPAN, far)
farlist, heights, kinds = ground(far)
with open(OUT + "/far.bin", "wb") as f:
    f.write(heights)
    kinds.tofile(f)
print("far tiles", len(far), "squares", len(squares), flush=True)

# plants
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
# Nothing grows in the walls beside the roads either.
fences = []
for r in ROADS[1:]:
    for wall in r.sides["walls"]:
        k = np.arange(int(wall["from"] / r.step), min(int(wall["to"] / r.step) + 1, r.n))
        if len(k) > 1:
            fences.append(shapely.LineString(r.C[k] + r.N[k] * ((r.W[k] / 2 + wall.get("out", 1.55)) * (1 if wall["side"] == "left" else -1))[:, None]).buffer(1.2))
houses = shapely.union_all(poly + fences)
shapely.prepare(houses)
tops = shapely.union_all([flat, *bands[: len(ROADS)]]).buffer(0.3)
shapely.prepare(tops)
EUC, PINE, OAK, OLIVE, CORK, BUSH, HEATHER, BRACKEN, TUFT, ROCK = range(10)
codeof = lambda c: np.array([k[:1] or "0" for k in codes])[c]


GROW, BANK = np.hstack([r.grow for r in ROADS]), np.hstack([r.Hs for r in ROADS])


def beside(Q, i):
    """What the notes say grows on this side of the road at sample i, and how high the bank is there."""
    side = (((Q - C[i]) * N[i]).sum(1) < 0).astype(int)
    return GROW[side, i], BANK[side, i]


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


def plants(x0, y0):
    """The plants of one square: x, y, height, kind and size of each."""
    global rng
    rng = np.random.default_rng([5, int(x0 - O[0] + SPAN), int(y0 - O[1] + SPAN)])
    M, left, top = mosaic(x0, y0, x0 + SQUARE, y0 + SQUARE)
    lum = M.astype(np.float32).mean(2)
    has, L5 = lum > 0, uniform_filter(lum, 5)
    A = []

    def photo(Q):
        r, c = ((top - Q[:, 1]) / PIXEL).astype(int).clip(0, lum.shape[0] - 1), ((Q[:, 0] - left) / PIXEL).astype(int).clip(0, lum.shape[1] - 1)
        return np.where(has[r, c], L5[r, c], np.nan)

    def scatter(step, a, b):
        X, Y = np.meshgrid(np.arange(x0 + step / 2, x0 + SQUARE, step), np.arange(y0 + step / 2, y0 + SQUARE, step))
        Q = np.c_[X.ravel(), Y.ravel()] + rng.uniform(-0.42, 0.42, (X.size, 2)) * step
        D, i = tree.query(Q, distance_upper_bound=b)
        m = np.isfinite(D) & (D >= a)
        return Q[m], D[m], i[m]

    def clear(Q, D, i, gap):
        ds, k = stree.query(Q)
        dr, j = rtree.query(Q)
        off = np.min([a.tree.query(Q)[0] - a.half[a.tree.query(Q)[1]] for a in A25], 0) > 4 + gap
        open_ = off & (np.min([np.hypot(*(Q - p).T) - b["span"] / 2 for p, b in bridges], 0) > 10)  # nothing hides a bridge
        return open_ & (dr > RW[j] + 0.3 + gap / 2) & (D > W[i] / 2 + gap) & (ds > SW[k] + gap * 0.6) & ~shapely.contains_xy(houses, *Q.T) & ~shapely.contains_xy(tops, *Q.T)

    def put(Q, t, s):
        if len(Q):
            A.append(np.c_[Q, height(Q, False), t, s])

    for step, a, b, big in ((4.6, 0, 60, 1), (6.8, 60, 200, 1.12), (14, 200, 950, 1.7)):
        Q, D, i = scatter(step, a, b)
        m = clear(Q, D, i, 2.3)
        Q, D, i = Q[m], D[m], i[m]
        # No trees where the notes say field or bushes, up to 14 m from the road.
        m = (D > W[i] / 2 + 14) | ~np.isin(beside(Q, i)[0], ["F", "b"])
        Q, D, i = Q[m], D[m], i[m]
        c = cover(Q)
        l = photo(Q)
        k = codeof(c)
        forest = (k == "5") | (k == "0")
        dark = np.where(np.isnan(l), np.where(forest, 1, 0.05), np.where(k == "5", l < 92, np.where(np.isin(k, ["6", "7"]), 0.03, l < np.where(k == "1", 86, 78))))
        m = rng.random(len(Q)) < dark * np.where(forest, 0.93, 0.75)
        Q, D, c, i = Q[m], D[m], c[m], i[m]
        t = species(c, Q)
        t[(i > 1345) & (i < 1450) & (D < 22)] = CORK  # stripped cork oaks beside the first road, 2.7 to 2.9 km
        put(Q, t, rng.uniform(0.72, 1.2, len(Q)) * big)
    Q, D, i = scatter(2.6, 0, 24)
    m = clear(Q, D, i, 1.9)
    Q, D, i = Q[m], D[m], i[m]
    k = codeof(cover(Q))
    l = photo(Q)
    p = np.select([k == "5", np.isin(k, ["6", "7"]), k == "1"], [0.42, 0.8, 0.22], 0.15)
    p = np.where(l > 98, p * 0.25, p)
    # The notes know better than the photo, and the banks are never bare.
    grow, bank = beside(Q, i)
    close = D < W[i] / 2 + 14
    p = np.where(close & (grow == "b"), 0.7, np.where(close & (grow == "F"), 0.06, p))
    p = np.where((D < W[i] / 2 + 3 + bank * 1.5) & (bank > 0.7), np.maximum(p, 0.65), p)
    m = rng.random(len(Q)) < p
    Q, k = Q[m], k[m]
    r = rng.random(len(Q))
    t = np.where(np.isin(k, ["6", "7"]), np.where(r < 0.1, ROCK, np.where(r < 0.72, HEATHER, BUSH)), np.where(r < 0.38, BRACKEN, np.where(r < 0.5, HEATHER, BUSH)))
    put(Q, t, rng.uniform(0.6, 1.25, len(Q)))
    # Dry grass along both verges, but not in the lanes between houses.
    i = np.nonzero(((C >= [x0, y0]) & (C < [x0 + SQUARE, y0 + SQUARE])).all(1) & (np.array([r.kind for r in ROADS])[which] != 1))[0]
    for side in (1, -1):
        q = np.repeat(i, 3)[rng.random(len(i) * 3) < 0.72]
        o = side * (W[q] / 2 + 0.75 + rng.exponential(0.55, len(q)))
        Q = C[q] + N[q] * o[:, None] + np.c_[N[q][:, 1], -N[q][:, 0]] * rng.uniform(-1, 1, (len(q), 1))
        m = clear(Q, *tree.query(Q), 0.6)
        put(Q[m], np.full(m.sum(), TUFT), rng.uniform(0.6, 1.4, m.sum()))
    return np.vstack(A) if A else np.zeros((0, 5))


# What goes into the squares: everything belongs to the one its middle lies in.
rel = lambda p: [round(float(p[0] - O[0]), 2), round(float(O[1] - p[1]), 2)]
here = lambda p, x, y: x <= p[0] < x + SQUARE and y <= p[1] < y + SQUARE
# Where the ground beside a house is now, at its lowest.
low = height(HP.reshape(-1, 2), False).reshape(-1, 9).min(1)
low = np.where(np.isin(np.arange(len(hs)), OPEN), HZ.min(1), np.minimum(low, FLOOR))
top = np.where(np.isin(np.arange(len(hs)), OPEN), HZ.max(1), FLOOR)
H2 = [(q, [*rel(q[:2]), round(float(a), 2), round(float(b), 2), round(q[2], 1), round(q[3], 1), round(q[4], 3), *q[5:]]) for q, a, b in zip(hs, top, low)]
wires = []
for e in OSM:
    if e["type"] == "way" and e.get("tags", {}).get("power") == "minor_line":
        Q = xy(e)
        near = tree.query(Q)[0]
        if near.min() < 140:
            wires.append((Q[near.argmin()], [[*rel(p), round(float(v), 2)] for p, v, d in zip(Q, height(Q, False), near) if d < 500]))
ribbons = []
for Q, wd, tr, z, lean in ways:  # near the roads the surfaces take over
    k = np.arange(len(Q))
    d_, i = tree.query(Q)
    keep = np.nonzero((d_ > NEAR - 4) & ((d_ < 170) | (k % 3 == 0) | (k == len(Q) - 1)))[0]
    for run in np.split(keep, np.nonzero(np.diff(keep) > 3)[0] + 1):
        # In pieces of a few hundred metres, so that each lies in about one square.
        for a in range(0, len(run) - 1, 100):
            part = run[a : a + 101]
            ribbons.append((Q[part[len(part) // 2]], {"width": wd, "track": tr, "points": [[*rel(Q[i]), round(float(z[i]), 2), round(float(lean[i]), 2)] for i in part]}))
water = []
for *_, Q, wide, z in runs:
    near = tree.query(Q)[0]
    for a in range(0, len(Q) - 1, 60):
        k = np.arange(a, min(a + 61, len(Q)))
        if near[k].min() < 900:
            water.append((Q[k[len(k) // 2]], [[*rel(Q[i]), round(float(z[i]), 2), round(float(wide[i]) + 0.6, 2)] for i in k]))

# The motorway in pieces, and the bridges: its own, and those of the roads over it. A deck is a line with half its width.
carriageways, decks = [], []
for a in A25:
    for k in np.split(np.arange(len(a.C)), np.arange(40, len(a.C), 40)):
        k = np.r_[k, min(k[-1] + 1, len(a.C) - 1)]
        if tree.query(a.C[k])[0].min() < 1200:
            carriageways.append((a.C[k[len(k) // 2]], {"width": round(float(2 * a.half[k].mean()), 1), "points": [[*rel(a.C[i]), round(float(a.h[i]), 2), 0] for i in k]}))
    on = np.nonzero(a.bridge)[0]
    for k in np.split(on, np.nonzero(np.diff(on) > 1)[0] + 1):
        if len(k) > 1:
            decks.append((a.C[k[len(k) // 2]], {"half": round(float(a.half[k].max()) + 0.7, 2), "points": [[*rel(a.C[i]), round(float(a.h[i]), 2)] for i in k]}))
for p, Q, h, main in crossings:
    i = np.hypot(*(Q - p).T).argmin()
    k = np.arange(max(i - 40, 0), min(i + 41, len(Q)))
    z = np.interp(k, np.arange(len(Q)), next(r.h if m else r[3] for r, m in [(r, True) for r in ROADS] + [(w, False) for w in ways] if (r.C if m else r[0]) is Q))
    k, z = (v[z - height(Q[k], False) > 0.8] for v in (k, z))
    half = next((r.W[i] / 2 for r in ROADS if r.C is Q), 2.3) + 1.4
    if len(k) > 3 and not any(np.hypot(*(q - p)) < 40 for q, _ in decks):
        decks.append((Q[i], {"half": round(float(half), 2), "points": [[*rel(Q[j]), round(float(v), 2)] for j, v in zip(k, z)]}))
print("decks", len(decks))


def square(at):
    """Writes the files of one square and returns its name."""
    x, y = at
    name = f"{round((x - O[0]) / SQUARE)}_{round((O[1] - y - SQUARE) / SQUARE)}"
    if ONLY and name not in ONLY:
        return name
    tiles = []
    split(x, y, SQUARE, tiles)
    listed, heights, kinds = ground(tiles)
    P = plants(x, y)
    P = P[(P[:, 0] >= x) & (P[:, 0] < x + SQUARE) & (P[:, 1] >= y) & (P[:, 1] < y + SQUARE)]
    P[:, 2] = np.minimum(P[:, 2], drawn(tiles, P[:, :2]))
    low, trees = pack.plants(P[:, 0] - x, P[:, 2], y + SQUARE - P[:, 1], P[:, 3] + np.clip(P[:, 4] / 2.5, 0, 0.99), SQUARE)
    box = shapely.box(x, y, x + SQUARE, y + SQUARE)
    junctions = []
    for kind, area in enumerate((paved, setts, earth)):
        part = shapely.intersection(area, box)
        if part.area < 1:
            continue
        P_, index = mesh(part)
        junctions.append({"kind": kind, **pack.mesh(np.c_[P_[:, 0] - O[0], O[1] - P_[:, 1], level(P_)], index)})
    with open(f"{OUT}/squares/{name}.bin", "wb") as f:
        f.write(trees)
        f.write(heights)
        kinds.tofile(f)
    json.dump(
        {
            "tiles": listed,
            "plants": len(P),
            "low": round(low, 3),
            "junctions": junctions,
            "ways": [w for p, w in ribbons if here(p, x, y)],
            "water": [w for p, w in water if here(p, x, y)],
            "motorway": [m for p, m in carriageways if here(p, x, y)],
            "decks": [d for p, d in decks if here(p, x, y)],
            "bridges": [b for p, b in bridges if here(p, x, y)],
            "houses": [v for q, v in H2 if here(q, x, y)],
            "lines": [v for p, v in wires if here(p, x, y)],
        },
        open(f"{OUT}/squares/{name}.json", "w"),
        separators=(",", ":"),
    )
    print(name, len(tiles), "tiles", len(P), "plants", len(shapely.get_parts(shapely.intersection(flat, box))), "junctions", flush=True)
    return name


# The processes are copies of this one, so they have everything above.
with get_context("fork").Pool(min(6, os.cpu_count() // 2)) as pool:
    names = pool.map(square, squares, chunksize=1)

# The tracks: ways through the roads, as one line each.
joined = json.load(open(".cache/joined.json"))
byid = {r.id: k for k, r in enumerate(ROADS)}
tracks, samples = [], [np.c_[r.C, r.h, r.W] for r in ROADS]
for t in AREA["tracks"]:
    parts, line = [], []
    for id, a, b in t["parts"]:
        r = ROADS[byid[id]]
        p, q = (int(r.tree.query(joined[str(n)])[1]) for n in (a, b))
        if t["id"] == "alcofra":
            p, q = 0, r.n - 1
        parts.append([byid[id], round(min(p, q) * r.step, 1), round(max(p, q) * r.step, 1)])
        k = np.arange(p, q + 1) if q > p else np.arange(p, q - 1, -1)
        line.append(np.c_[r.C, r.h, r.W][k])
    # Round the corners where one road leaves another.
    seams = np.cumsum([len(l) for l in line])[:-1]
    L = np.vstack(line)
    if len(seams):
        soft_ = np.c_[gf(L[:, 0], 2.6, mode="nearest"), gf(L[:, 1], 2.6, mode="nearest")]
        a = np.max([1 - ss(np.abs(np.arange(len(L)) - k + 0.5), 4, 11) for k in seams], 0)[:, None]
        L[:, :2] = L[:, :2] * (1 - a) + soft_ * a
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(L[:, :2], axis=0).T))]
        q = np.linspace(0, s[-1], round(s[-1] / 2) + 1)
        L = np.stack([np.interp(q, s, v) for v in L.T], 1)
        z, e = surface(L[:, :2])
        L[:, 2] = z
    # Further off, the bare hills of far.bin look the same. Keep this above AWAY in src/car/ride.ts.
    need = [i for i, (x, y) in enumerate(squares) if dist(x, y, SQUARE, L[:, :2]) < 300]
    tracks.append({"id": t["id"], "name": t["name"], "about": t["about"], "from": t["places"][0], "to": t["places"][-1], "road": len(samples), "length": float(np.hypot(*np.diff(L[:, :2], axis=0).T).sum()), "parts": parts, "squares": need})
    samples.append(L)
    print("track", t["id"], round(np.hypot(*np.diff(L[:, :2], axis=0).T).sum()), "m", len(need), "squares")
np.vstack([np.stack([l[:, 0] - O[0], l[:, 2], O[1] - l[:, 1], np.zeros(len(l)), l[:, 3]], 1) for l in samples]).astype("<f4").tofile(OUT + "/roads.bin")
info = []
for k, r in enumerate(ROADS):
    others = [shapely.union_all([bands[j] for j in range(len(ROADS)) if j != k and not (ROADS[j].box[0] > r.box[1] + 9).any() and not (r.box[0] > ROADS[j].box[1] + 9).any()]), setts, earth]
    others[0] = others[0].union(paved)
    ref = next((a["ref"][0] for a in AREA["roads"] if a["id"] == r.id and a["ref"]), "")
    info.append({"id": r.id, "name": ref, "count": r.n, "length": r.length, "drawn": [[round(a * r.step, 1), round(b * r.step, 1)] for a, b in r.part], "mouths": mouths(r.C, r.N, r.W, others, r.step), "sides": r.sides})
# Pylons of the high voltage lines.
pylons = []
for e in OSM:
    if e["type"] == "way" and e.get("tags", {}).get("power") == "line":
        Q = xy(e)
        near = np.nonzero(tree.query(Q)[0] < 4000)[0]
        if len(near) > 1:
            Q = Q[near[0] : near[-1] + 1]
            pylons.append([[*rel(p), round(float(v), 1)] for p, v in zip(Q, height(Q, False))])
wind = []
for e in json.load(open(".cache/wind.json"))["elements"]:
    p = np.array([F.transform(e["lon"], e["lat"])])
    if tree.query(p)[0][0] < 8000:
        wind.append([*rel(p[0]), round(float(height(p)[0]), 1)])
json.dump(
    {
        "origin": O.tolist(),
        "cells": CELLS,
        "square": SQUARE,
        "far": farlist,
        "squares": names,
        "roads": info,
        "tracks": tracks,
        "counts": [len(l) for l in samples],
        "turbines": wind,
        "pylons": pylons,
        "places": [[e["tags"]["name"], *rel(F.transform(e["lon"], e["lat"]))] for e in OSM if e["type"] == "node" and e.get("tags", {}).get("name") in PLACES and "place" in e["tags"]],
    },
    open(OUT + "/world.json", "w"),
    separators=(",", ":"),
)
print("MB", round(sum(os.path.getsize(f) for f in glob.glob(OUT + "/**/*.*", recursive=True)) / 1e6, 1))
