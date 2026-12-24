"""Smooth curves through points."""

import numpy as np


def spline(P, step=0.25, a=0.5):
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    o = []
    for i in range(1, len(Q) - 2):
        p = Q[i - 1 : i + 3]
        t = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T) ** a)])
        n = max(2, int(np.hypot(*(p[2] - p[1])) / step))
        u = np.linspace(t[1], t[2], n, endpoint=False)[:, None]
        A = [(t[j + 1] - u) / (t[j + 1] - t[j]) * p[j] + (u - t[j]) / (t[j + 1] - t[j]) * p[j + 1] for j in range(3)]
        B = [(t[j + 2] - u) / (t[j + 2] - t[j]) * A[j] + (u - t[j]) / (t[j + 2] - t[j]) * A[j + 1] for j in range(2)]
        o.append((t[2] - u) / (t[2] - t[1]) * B[0] + (u - t[1]) / (t[2] - t[1]) * B[1])
    return np.vstack(o + [P[-1:]])


def resample(C, step):
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(C, axis=0).T))])
    n = int(round(s[-1] / step))
    q = np.linspace(0, s[-1], n + 1)
    return np.c_[np.interp(q, s, C[:, 0]), np.interp(q, s, C[:, 1])], s[-1]
