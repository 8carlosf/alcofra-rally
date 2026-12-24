"""Takes the jitter of a pixel or so out of the fitted line."""

import numpy as np
from line import resample
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial import cKDTree

F = np.load(".cache/line_fit.npy")
P = np.vstack([2 * F[0] - F[20:0:-1], F, 2 * F[-1] - F[-2:-22:-1]])
C, L = resample(gf(P, 2.2, axis=0)[20:-20], 2.0)
d, _ = cKDTree(resample(F, 0.1)[0]).query(C)
w = np.interp(np.linspace(0, 1, len(C)), np.linspace(0, 1, len(F)), np.load(".cache/width_fit.npy"))
np.save(".cache/line1.npy", C)
np.save(".cache/width.npy", w)
h = np.unwrap(np.arctan2(*np.gradient(C, axis=0).T))
k = np.abs(np.gradient(h)) / 2
print("length", L, "moved max", d.max(), "mean", d.mean(), "tightest radius", 1 / k.max(), "at", k.argmax() * 2)
