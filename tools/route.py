"""The shortest way along main roads from the start to the finish, out of the OpenStreetMap road network."""

import json, heapq, math

d = json.load(open(".cache/osm.json"))["elements"]
W = [w for w in d if w["type"] == "way" and "highway" in w.get("tags", {}) and w["tags"]["highway"] not in ("footway", "path", "steps", "cycleway")]


def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111050, (a[1] - b[1]) * 111320 * math.cos(math.radians(40.62)))


g = {}
pos = {}
for w in W:
    n = w["nodes"]
    p = [(q["lat"], q["lon"]) for q in w["geometry"]]
    for i in range(len(n)):
        pos[n[i]] = p[i]
        if i:
            l = dist(p[i - 1], p[i])
            f = {"tertiary": 1, "secondary": 1, "primary": 1}.get(w["tags"]["highway"], 2.5)
            for a, b in ((n[i], n[i - 1]), (n[i - 1], n[i])):
                g.setdefault(a, []).append((b, l, l * f, w["id"]))
near = lambda q: min(g, key=lambda n: dist(pos[n], q))
A, B = near((40.6449669, -8.2019214)), near((40.59776, -8.180239))
print("snap", dist(pos[A], (40.6449669, -8.2019214)), dist(pos[B], (40.59776, -8.180239)))
Q = [(0, A)]
D = {A: 0}
P = {}
while Q:
    c, n = heapq.heappop(Q)
    if n == B:
        break
    if c > D[n]:
        continue
    for m, l, k, w in g[n]:
        if c + k < D.get(m, 1e18):
            D[m] = c + k
            P[m] = (n, l, w)
            heapq.heappush(Q, (c + k, m))
n = B
L = 0
r = [B]
ws = []
while n != A:
    p, l, w = P[n]
    L += l
    r.append(p)
    n = p
    if not ws or ws[-1][0] != w:
        ws.append([w, 0])
    ws[-1][1] += l
r.reverse()
print("len", L, "nodes", len(r))
T = {w["id"]: w["tags"] for w in W}
s = 0
for w, l in ws[::-1]:
    print(round(s), round(l), w, T[w])
    s += l
json.dump({"nodes": r, "pts": [pos[n] for n in r]}, open(".cache/route.json", "w"))
