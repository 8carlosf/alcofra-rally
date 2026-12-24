"""Moves the curve sideways onto the tarmac in the aerial photo, and measures its width. Finds the best path of tarmac-coloured strips from start to end, so trees over the road are bridged."""

import numpy as np
from scipy.ndimage import gaussian_filter1d as gf, median_filter, uniform_filter1d
from strip import strip, frame, U, DU
from line import resample

def track(S, lim, narrow, wide):
    lum = S.mean(2)
    ch = (S - lum[..., None]) / (lum[..., None] + 20)
    mid = np.abs(U) < 1.6
    bright = np.median(lum[:, mid], 1)
    ref = median_filter(np.percentile(lum[:, mid], 70, axis=1), 101)  # sunlit tarmac nearby
    rc = np.median(ch[bright > 0.85 * ref][:, mid].reshape(-1, 3), 0)
    d = np.sqrt(((ch - rc) ** 2).sum(2))
    p = (
        np.exp(-((d / 0.05) ** 2))
        * np.exp(-(np.clip((ref[:, None] * 0.8 - lum) / ref[:, None] / 0.15, 0, 9) ** 2))
        * np.exp(-(np.clip((lum / ref[:, None] - 1.35) / 0.2, 0, 9) ** 2))
    )
    p = uniform_filter1d(p, 5, axis=0)
    cum = np.c_[np.zeros(len(p)), np.cumsum(p, 1)]
    cs = np.arange(-lim, lim + 0.01, 0.2)
    ws = np.arange(narrow, wide + 0.01, 0.2)
    at = lambda x: np.clip(np.round((x - U[0]) / DU).astype(int), 0, len(U))
    E = np.zeros((len(p), len(cs), len(ws)), np.float32)
    for j, w in enumerate(ws):
        l, r = at(cs - w / 2), at(cs + w / 2)
        n = 7
        inside = (cum[:, r] - cum[:, l]) * DU
        out = ((cum[:, l] - cum[:, np.maximum(l - n, 0)]) + (cum[:, np.minimum(r + n, len(U))] - cum[:, r])) * DU
        E[:, :, j] = inside - 1.15 * out - 0.25 * w
    F = E[0] - 0.4 * np.abs(cs)[:, None]
    B = []
    for t in range(1, len(p)):
        best = F
        arg = np.zeros(F.shape, int)
        for dc, dw, pen in ((1, 0, 0.25), (-1, 0, 0.25), (0, 1, 0.6), (0, -1, 0.6)):
            G = np.full(F.shape, -1e9)
            a = [slice(max(0, dc), F.shape[0] + min(0, dc)), slice(max(0, dw), F.shape[1] + min(0, dw))]
            b = [slice(max(0, -dc), F.shape[0] + min(0, -dc)), slice(max(0, -dw), F.shape[1] + min(0, -dw))]
            G[a[0], a[1]] = F[b[0], b[1]] - pen
            mm = G > best
            best = np.where(mm, G, best)
            arg[mm] = {(1, 0): 1, (-1, 0): 2, (0, 1): 3, (0, -1): 4}[(dc, dw)]
        F = best + E[t]
        B.append(arg.astype(np.int8))
    i, j = np.unravel_index(F.argmax(), F.shape)
    o = [(i, j)]
    for a in B[::-1]:
        k = a[i, j]
        i -= {1: 1, 2: -1}.get(k, 0)
        j -= {3: 1, 4: -1}.get(k, 0)
        o.append((i, j))
    o = np.array(o[::-1])
    q = np.array([cum[t, at(cs[i] + ws[j] / 2)] - cum[t, at(cs[i] - ws[j] / 2)] for t, (i, j) in enumerate(o)]) * DU / ws[o[:, 1]]
    return cs[o[:, 0]], ws[o[:, 1]], q


def fit(C, narrow=5.0, wide=8.6):
    """The curve on the tarmac, its width, and how much of it the photo shows."""
    S = strip(C)
    for it, lim in enumerate((5, 2)):
        c, w, q = track(S, lim, narrow, wide)
        wt = np.clip(q, 0.03, 1)
        sm = lambda x, s: gf(x * wt, s, mode="nearest") / gf(wt, s, mode="nearest")
        C = C + frame(C) * sm(c, 3 if it == 0 else 4)[:, None]
        C, L = resample(C, 2.0)
        S = strip(C)
        w = sm(w, 8)
    return *smooth(C, np.interp(np.linspace(0, 1, len(C)), np.linspace(0, 1, len(w)), w)), (q > 0.5).mean()


def smooth(F, w):
    """Takes the jitter of a pixel or so out of the fitted line."""
    k = min(20, len(F) - 1)
    P = np.vstack([2 * F[0] - F[k:0:-1], F, 2 * F[-1] - F[-2 : -2 - k : -1]])
    C, _ = resample(gf(P, 2.2, axis=0)[k:-k], 2.0)
    return C, np.interp(np.linspace(0, 1, len(C)), np.linspace(0, 1, len(F)), w)
