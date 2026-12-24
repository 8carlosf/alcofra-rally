"""The line and the width of every road in tools/area.json: a smooth curve through the OpenStreetMap points, moved onto the tarmac in the aerial photo. Roads meet exactly where they join."""

import json, numpy as np
from pyproj import Transformer
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from get import AREA, photos
from line import spline, resample

# Narrowest and widest a road may be on the photo, and in the game.
WIDTHS = {"secondary": (5, 8.6, 5.4, 6.8), "tertiary": (4.2, 8, 4.6, 6.4), "lane": (2.6, 6.4, 3, 4.2)}
F = Transformer.from_crs(4326, 3763, always_xy=True)
ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def points():
    """Each road as the points of the map: what comes first stays put where others join it."""
    at = {}
    for w in json.load(open(".cache/area/osm.json"))["elements"]:
        if w["type"] == "way" and "highway" in w.get("tags", {}):
            at.update(zip(w["nodes"], w["geometry"]))
    rank = {"secondary": 0, "tertiary": 1}
    order = sorted(AREA["roads"], key=lambda r: (r["id"] != "r00", rank.get(r["kind"], 2), -r["length"]))
    return [(r, np.array([F.transform(at[n]["lon"], at[n]["lat"]) for n in r["nodes"]])) for r in order]


def first(P):
    keep = [0]
    for i in range(1, len(P)):
        if np.hypot(*(P[i] - P[keep[-1]])) > 1.5 or i == len(P) - 1:
            keep.append(i)
    if len(keep) > 2 and np.hypot(*(P[keep[-1]] - P[keep[-2]])) < 1.5:
        keep.pop(-2)
    P = P[keep]
    return resample(spline(P) if len(P) > 2 else P, 2.0)[0]


def warp(C, moves):
    """Moves places on a line to where they should be, and the 30 m on either side a little less and less."""
    for _ in range(4):
        l = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
        for k, to in moves:
            C = C + (to - C[k]) * (1 - ss(np.abs(l - l[k]), 0, 30))[:, None]
    return C


def bend(C):
    """How much a line turns at each of its points, in radians per metre, looked at over 8 m."""
    k = np.arange(len(C))
    a, b, c = C[np.maximum(k - 2, 0)], C, C[np.minimum(k + 2, len(C) - 1)]
    turn = np.abs(np.angle(np.exp(1j * (np.arctan2(*(c - b).T[::-1]) - np.arctan2(*(b - a).T[::-1])))))
    turn[[0, 1, -2, -1]] = 0
    return turn / 4


def ease(C):
    """Rounds corners tighter than a car can take, which the few points of the map make too sharp. The ends stay."""
    for _ in range(40):
        a = gaussian_filter1d((bend(C) > 1 / 6.5).astype(float), 2, mode="constant")[:, None]
        if a.max() < 0.05:
            break
        G = C.copy()
        G[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
        C = C + (G - C) * np.minimum(a * 2, 1)
    return resample(C, 2.0)[0]


if __name__ == "__main__":
    from fit import fit

    roads = points()
    photos([first(P) for _, P in roads])
    out, joined = {}, {}
    for r, P in roads:
        narrow, wide, least, most = WIDTHS.get(r["kind"], WIDTHS["lane"])
        line = first(P)
        C, w, seen = fit(line, narrow, wide)
        off = cKDTree(resample(line, 0.2)[0]).query(C)[0]
        # Under trees and between houses the photo shows too little, and the map is the better guess.
        if r["id"] != "r00" and seen < 0.3:
            C, w = line, np.full(len(line), (least + most) / 2 + 0.5)
        moves = []
        for n, p in zip(r["nodes"], P):
            here = cKDTree(C).query(p)[1]
            if n == r["nodes"][0]:
                here = 0
            elif n == r["nodes"][-1]:
                here = len(C) - 1
            if n in joined:
                moves.append((here, joined[n]))
        if moves:
            C = warp(C, moves)
        if r["id"] != "r00" and len(C) > 8:
            old = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
            C = ease(C)
            w = np.interp(np.linspace(0, old[-1], len(C)), old, w)
        for n, p in zip(r["nodes"], P):
            fine = resample(C, 0.1)[0]
            joined.setdefault(n, fine[cKDTree(fine).query(p)[1]])
        # The paint of the edge line and the dust beside it are not tarmac to drive on.
        W = np.clip(w - 0.5, *((5.4, 6.6) if r["id"] == "r00" else (least, most)))
        k = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
        if r["id"] != "r00":
            W = W + gaussian_filter1d(np.clip(bend(C) * 14 - 0.7, 0, 1.5), 3)  # lanes are wider in their corners
        C, _ = resample(C, 2.0)
        out[r["id"]] = np.c_[C, np.interp(np.linspace(0, k[-1], len(C)), k, W)]
        print(r["id"], r["kind"], len(C) * 2, "m, seen %.2f, off the map %.1f mean %.1f most, width %.1f" % (seen, off.mean(), off.max(), np.median(w)), len(moves), "joins", flush=True)
    np.savez(".cache/roads.npz", **out)
    json.dump({n: p.tolist() for n, p in joined.items()}, open(".cache/joined.json", "w"))
    # The middle of the map stays the middle of the first track.
    json.dump((np.round(out["r00"][:, :2].mean(0) / 10) * 10).tolist(), open(".cache/origin.json", "w"))
