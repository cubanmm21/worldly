"""A kettle helm, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/kettlehelm.py -- assets/models/kettlehelm.json

A beaten bowl with a comb from front to back, a riveted band, and a wide brim with a
rolled edge. In the space of the head, in metres.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

STEEL = 0
line = lambda d, w: np.exp(-(d / w) ** 2)
# From the brow under the brim, out to its edge, and over the bowl to the top: height, half width, front, back.
UNDER = [(1.640, .150, .150, .160), (1.594, .214, .222, .228)]
BRIM = [(1.594, .214, .222, .228), (1.592, .219, .227, .233), (1.599, .222, .230, .236), (1.606, .218, .226, .232), (1.628, .188, .194, .202), (1.647, .167, .170, .180)]
BOWL = [(1.645, .1640, .1665, .1775), (1.670, .1615, .1630, .1745), (1.715, .152, .153, .165), (1.755, .127, .129, .140), (1.785, .088, .092, .101), (1.803, .045, .050, .055), (1.808, 0, 0, 0)]
def skin(rows, u, v, off):
    t = np.linspace(0, 1, len(rows)); a = (u - 0.5) * 2 * np.pi
    y, x, front, back = (np.interp(v, t, np.array(rows)[:, k]) for k in range(4))
    z = back + (front - back) * smooth(-0.35, 0.35, np.cos(a))
    return np.stack([np.sin(a) * (x + off * (x > 0)), y + 0 * a, np.cos(a) * (z + off * (z > 0))], -1), a, y
def heads(a, off, n, r=0.0052, reach=0.165):
    """A row of rivets; `off` is how far a point is from the row."""
    d = (a / (2 * np.pi) * n) % 1 - 0.5
    return r * 0.8 * np.sqrt(np.clip(1 - ((d / n * 2 * np.pi * reach) ** 2 + off ** 2) / r ** 2, 0, 1))
comb = lambda a, y: line(np.sin(a) * 0.15, 0.0085) * smooth(1.672, 1.690, y)
def bowl(u, v, fine):
    _, a, y = skin(BOWL, u, v, 0)
    band = smooth(1.6755, 1.6735, y)
    off = 0.0065 * comb(a, y) + (0.0032 * band if fine else 0.0022 * (y < 1.6705))
    if fine:
        off = off + heads(a, y - 1.659, 16)
        off = off + 0.0007 * np.sin(a * 11 + y * 70) * np.sin(y * 110 - a * 8) * (1 - band)       # beaten by hand
        off = off - 0.0018 * line(np.abs(np.sin(a)) * 0.15 - 0.0150, 0.0018) * smooth(1.676, 1.690, y)  # a line on both sides of the comb
        for da, y0, r in ((0.8, 1.72, .020), (-1.3, 1.70, .016), (2.4, 1.73, .022)): off = off - 0.0024 * np.exp(-(((a - da) * 0.15) ** 2 + (y - y0) ** 2) / r ** 2)
    return skin(BOWL, u, v, off)[0]
def bowl_shade(u, v):
    _, a, y = skin(BOWL, u, v, 0)
    return 0.10 * np.sin(a * 3 + y * 40) * np.sin(a * 5 - y * 25) - 0.16 * (comb(a, y) > 0.75) - 0.10 * (heads(a, y - 1.659, 16) > 0) + 0.24 * line(y - 1.678, 0.0022)
def brim(u, v, fine):
    p, a, y = skin(BRIM, u, v, 0)
    if fine:
        out = (v - 0.6) / 0.4                          # 0 where the rolled edge ends, 1 at the bowl
        p[..., 1] += 0.0016 * line(out - 0.10, 0.07) - 0.0014 * line(out - 0.22, 0.05) + heads(a, (out - 0.62) * 0.05, 12, 0.0044, 0.195) * (out > 0.3)
        p[..., 1] += 0.0010 * np.sin(a * 9) * np.sin(a * 4 + 1) * smooth(0, 0.4, out)
    return p
def brim_shade(u, v):
    a = (u - 0.5) * 2 * np.pi
    return -0.14 * ((v > 0.25) & (v < 0.62)) + 0.20 * smooth(0.90, 1.0, v) + 0.08 * np.sin(a * 7) * np.sin(a * 3 + 2) * (v > 0.62)
def under(u, v, fine): return skin(UNDER, u, v, 0)[0]

AROUND, FEW = np.linspace(0, 1, 23), np.linspace(0, 1, 11)
kit.make(sys.argv[sys.argv.index('--') + 1], [('steel', 1, 0.34)], [0.60], [
    Solid('bowl', bowl, np.sort(np.append(AROUND, [0.475, 0.525])), [0, .15, .185, .334, .50, .667, .834, 1], (FEW, [0, .334, .667, 1]), (380, 78), STEEL, bowl_shade, detail=(1300, 420)),
    Solid('brim', brim, AROUND, [0, .2, .4, .6, 1], (FEW, [0, .4, 1]), (440, 34), STEEL, brim_shade, detail=(1300, 260)),
    Solid('under', under, AROUND, [0, 1], (FEW, [0, 1]), (160, 12), STEEL, lambda u, v: 0.30 + 0 * u, detail=(300, 20)),
])
