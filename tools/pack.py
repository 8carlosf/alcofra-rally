"""Makes the map small to download. src/world/pack.ts undoes it."""

import json, numpy as np


def split(v):
    """Whole numbers up to 65535, all their low bytes first, which gzip packs far better."""
    return v.astype("<u2").view(np.uint8).reshape(-1, 2).T.tobytes()


def heights(Z):
    """Tiles of heights in metres, to 1 cm: the lowest and the range of each, and how far every point is from what those beside it suggest."""
    low = np.floor(Z.min(1) * 100) / 100  # whole centimetres, so that tiles meet exactly
    step = np.maximum((Z.max(1) - low) / 65535, 0.01)
    q = np.round((Z - low[:, None]) / step[:, None]).astype(np.int64)
    q[:, 0] += q.max(1) == 0  # flat ones still need a range
    n = int(round(Z.shape[1] ** 0.5))
    d = np.diff(np.diff(q.reshape(-1, n, n), axis=2, prepend=0), axis=1, prepend=0)
    return low, q.max(1) * step, split((d % 65536).ravel())


def plants(x, high, z, look, size):
    """Places from the corner of a square, as shares of its size, in groups that are close together."""
    low = high.min() if len(high) else 0
    v = np.stack([np.floor(x / size * 65536), np.floor((high - low) * 100), np.floor(z / size * 65536), np.floor(look * 256)]).clip(0, 65535).astype(np.int64)
    return float(low), split(v[:, np.lexsort((v[2] >> 10, v[0] >> 10))].ravel())


def mesh(P, index):
    """Points and triangles, with the points in the order they are used. A corner is 0 for a new point, or else how long ago it was new."""
    seen, corners = {}, []
    for i in np.ravel(index).tolist():
        corners.append(len(seen) - seen[i] if i in seen else 0)
        seen.setdefault(i, len(seen))
    q = np.round(np.asarray(P)[list(seen)] * [100, 100, 1000]).astype(np.int64)
    return {"points": np.diff(q, axis=0, prepend=0).ravel().tolist(), "index": corners}


if __name__ == "__main__":
    low, rise, data = heights(np.array([[7, 8, 9, 10, 11, 10, 17, 7, 12.0]]))
    assert low[0] == 7 and abs(rise[0] - 10) < 1e-9
    print(list(data))
    print(list(plants(np.array([250.0, 750]), np.array([503.215, 500]), np.array([500.0, 0]), np.array([3.5, 1]), 1000)[1]))
    print(json.dumps(mesh([[9, 9, 9], [1.5, -2, 0.125], [2, -2.25, 0.5], [1, 1, 0], [3, 3, 1]], [1, 2, 3, 3, 2, 4]), separators=(",", ":")))
