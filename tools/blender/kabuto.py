"""A samurai's helmet, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/kabuto.py -- assets/models/kabuto.json

A bowl of narrow plates with raised seams and small rivets, a brim, a laced neck
guard whose front ends turn back, and gilt horns around a crest. `wing` and `horn`
are the wearer's left ones; the game mirrors them. In the space of the head, in metres.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

IRON, LACE, GOLD = 0, 1, 2
MATERIALS = [('iron', 1, 0.42), ('lace', 0, 0.78), ('gold', 1, 0.32)]
line = lambda d, w: np.exp(-(d / w) ** 2)
dome = lambda q: np.sqrt(np.clip(1 - q, 0, 1))         # the height of a round head, where q is the distance squared

# --- The bowl: 32 plates, each with a raised seam and a row of rivets. ---
PLATES, FOOT, CROWN = 32, 1.632, 1.812
def bowl_at(a, v, off):
    t = v * np.pi / 2 * 0.985
    k = np.cos(t) ** 0.80
    z = 0.184 + (0.166 - 0.184) * smooth(-0.35, 0.35, np.cos(a))
    return np.stack([np.sin(a) * (0.169 * k + off * np.cos(t)), FOOT + (CROWN - FOOT) * np.sin(t) + off * np.sin(t), np.cos(a) * (z * k + off * np.cos(t))], -1)
def across(a):                                         # the place within a plate, -0.5 to 0.5; its seam is at 0
    return (a / (2 * np.pi) * PLATES + 0.5) % 1 - 0.5
wide = lambda v: 2 * np.pi * 0.172 / PLATES * np.cos(v * np.pi / 2 * 0.985) ** 0.80      # how wide a plate is at a height
ROWS = [(0.15, 0.0042), (0.27, 0.0039), (0.39, 0.0035), (0.51, 0.0030), (0.62, 0.0025)]
def studs(a, v):
    far = ((across(a) + 0.5) % 1 - 0.5) * wide(v)
    return np.max([r * dome((far ** 2 + ((v - q) * 0.255) ** 2) / r ** 2) for q, r in ROWS], 0)
SPEARS = [(0.0, 0.78), (-0.36, 0.56), (0.36, 0.56)]    # gilt strips down the front: where, and how far up they begin to end
def spear(a, v):
    s = np.zeros_like(a, bool)
    for at, _ in SPEARS:
        half = 0.0100 * smooth(0.135, 0.24, v) + 0.0035
        s |= (np.abs(a - at) * 0.17 * np.cos(v * 1.5) ** 0.8 < half * np.where(v < 0.24, 1 - 0.0 * v, 1)) & (v > 0.13) & (v < 0.86)
    return s
def bowl(u, v, fine):
    a = (u - 0.5) * 2 * np.pi
    band = smooth(0.115, 0.105, v)
    off = 0.0030 * band
    if fine:
        d = across(a) * wide(v); fade = smooth(0.90, 0.80, v)
        gilt = spear(a, v)
        seam = 0.0036 * line(d, 0.0016) + 0.0012 * smooth(0, 0.004, d) * smooth(0.5 * wide(v), 0.1 * wide(v), d)
        off = off + (1 - band) * fade * np.where(gilt, 0.0024 + 0.0012 * line(d, 0.0020), seam + studs(a, v))
        off = off + band * (-0.0012 * line(v - 0.055, 0.010) + 0.0026 * dome(((((a / (2 * np.pi) * 20) % 1 - 0.5) * 0.054) ** 2 + ((v - 0.055) * 0.28) ** 2) / 0.0044 ** 2))
    return bowl_at(a, v, off)
def bowl_zone(u, v):
    a = (u - 0.5) * 2 * np.pi
    return np.where((v < 0.112) | spear(a, v), GOLD, IRON)
def bowl_shade(u, v):
    a = (u - 0.5) * 2 * np.pi
    return 0.05 * np.sin(a * 3 + v * 9) * np.sin(a * 5 - v * 6) - 0.10 * (np.abs(across(a) * wide(v)) < 0.0016) - 0.08 * (studs(a, v) > 0.0015) + 0.18 * line(v - 0.125, 0.014)

# The gilt collar around the hole at the top.
RING = np.array([(0.036, 1.8030), (0.034, 1.8100), (0.029, 1.8145), (0.022, 1.8165), (0.017, 1.8215), (0.011, 1.8205), (0.008, 1.8120), (0, 1.8110)])
def ring(u, v, fine):
    r, y = (np.interp(v * 7, np.arange(8), RING[:, k]) for k in (0, 1)); a = (u - 0.5) * 2 * np.pi
    if fine: r = r * (1 + 0.09 * np.abs(np.sin(a * 8)) * (v < 0.42)); y = y - 0.0015 * line(v - 0.45, 0.03)
    return np.stack([np.sin(a) * r, y, np.cos(a) * r - 0.006], -1)

# --- The brim over the brow. ---
def brim(u, v, fine):
    a = (u - 0.5) * 2 * 1.12
    out = (1 - v) * 0.050 * np.cos(a * 0.80) ** 0.5
    y = 1.643 - 0.020 * (1 - v) ** 1.3 - 0.010 * np.abs(a) ** 2 * (1 - v)
    edge = v < 1e-7
    y = y - 0.004 * edge
    if fine:
        y = y + 0.0034 * dome(((1 - v - 0.93) / 0.075) ** 2) - 0.0014 * line(v - 0.20, 0.025)
        for q in (-0.62, 0, 0.62): y = y + 0.0036 * dome((((a - q) * 0.185) ** 2 + ((v - 0.58) * 0.05) ** 2) / 0.0062 ** 2)
    return np.stack([np.sin(a) * (0.1665 + out * 0.6), y, np.cos(a) * (0.1645 + out)], -1)
def brim_zone(u, v):
    a = (u - 0.5) * 2 * 1.12
    knob = np.any([(((a - q) * 0.185) ** 2 + ((v - 0.58) * 0.05) ** 2) < 0.0062 ** 2 for q in (-0.62, 0, 0.62)], 0)
    return np.where((v < 0.15) | knob, GOLD, IRON)

# --- The neck guard. From its foot up: height, how far out, and which of three plates. ---
OPEN = (0.86, 0.97)                                    # half the opening at the face, at its foot and at its top, in radians
GUARD = np.array([(1.449, .2590), (1.508, .2260), (1.511, .2320), (1.565, .2010), (1.568, .2070), (1.638, .1690)])
LEAPS = np.array([0, .335, .355, .665, .685, 1])
CORDS = 88
def guard_angle(u, v): return np.pi + (u - 0.5) * 2 * (np.pi - (OPEN[0] + (OPEN[1] - OPEN[0]) * v))
def lame(v):
    """0 at the foot of each plate, 1 where it goes under the next."""
    k = np.clip(np.searchsorted(LEAPS, v, 'right') - 1, 0, 4)
    return np.where(k % 2 == 0, (v - LEAPS[k]) / (LEAPS[k + 1] - LEAPS[k]), 1.0)
LIP, FRONT = 0.24, 0.016                               # the bare share of each plate, and how wide its gilt ends are, in shares of the whole
def is_lace(u, v):
    t = lame(v); return (t > LIP) & (np.minimum(u, 1 - u) > FRONT)
def stitch(u, t, v):                                   # crossed stitches along the lowest plate
    p = (u * CORDS / 6) % 1 - 0.5
    return (v < LEAPS[1]) & (np.abs(np.abs(p) * 0.060 - np.abs(t - 0.13) * 0.072) < 0.0022) & (np.abs(t - 0.13) < 0.085)
def neck(u, v, fine):
    y, r = (np.interp(v, LEAPS, GUARD[:, k]) for k in (0, 1)); a = guard_angle(u, v)
    r = r - 0.005 * (v < 1e-7)
    if fine:
        t = lame(v); s = (u * CORDS) % 1 - 0.5
        cord = 0.0024 * dome((s / 0.46) ** 2) + 0.0002 * np.sin(2 * np.pi * (t * 9 + np.abs(s) + 0.5 * (np.floor(u * CORDS) % 2))) * (np.abs(s) < 0.4)
        bare = 0.0030 * dome(((t - 0.055) / 0.055) ** 2) + 0.0018 * stitch(u, t, v)
        r = r + np.where(is_lace(u, v), cord * smooth(LIP, LIP + 0.08, t) * smooth(1.0, 0.9, t), bare) + 0.0024 * dome(((np.minimum(u, 1 - u) - FRONT / 2) / (FRONT / 2)) ** 2)
    return np.stack([np.sin(a) * r, y, np.cos(a) * (r + 0.004)], -1)
def neck_zone(u, v):
    t = lame(v)
    gilt = (np.minimum(u, 1 - u) < FRONT) | ((v < LEAPS[1]) & (t < 0.055))
    k = np.floor(np.minimum(u, 1 - u) * CORDS)
    return np.where(gilt, GOLD, np.where(is_lace(u, v) | stitch(u, t, v), LACE, IRON))
def neck_shade(u, v):
    t = lame(v)
    return 0.22 * (((u * CORDS) % 1 < 0.25) & is_lace(u, v)) + 0.26 * smooth(0.80, 1.0, t) + 0.05 * (1 - v) - 0.10 * ((t < 0.09) & (v > LEAPS[1]))

# --- Its front ends turn back beside the brow. Patterned leather in a gilt frame, with a small crest. ---
def wing(u, v, fine):
    curl = u * 1.45
    q = (v - 0.5) * 2
    edge = np.minimum(np.minimum(1 - u, 1.0) * 0.060, np.minimum(v, 1 - v) * 0.092)
    cut = (edge < 1e-7)
    high = 0.046 * (1 - 0.16 * u * np.abs(q))
    z = 0.108 + u * 0.026 - 0.013 * (1 - np.cos(curl)) - 0.004 * cut
    if fine:
        z = z + 0.0030 * dome(((edge - 0.0032) / 0.0032) ** 2) * (edge < 0.0064) - 0.0010 * line(edge - 0.0085, 0.0011)
        z = z + 0.0020 * badge(u, v) + 0.0008 * (np.sin(u * 40) * np.sin(v * 58) > 0.35) * (edge > 0.010)
    return np.stack([0.154 + np.sin(curl) * 0.060, 1.606 + q * high + 0.010 * u, z], -1)
def badge(u, v):
    x, y = (u - 0.52) * 0.060, (v - 0.5) * 0.092
    a, far = np.arctan2(x, y), np.hypot(x, y)
    return (far < 0.0145 * (0.62 + 0.38 * np.abs(np.cos(2.5 * a)) ** 0.7)) & (far > 0.0028)
def wing_zone(u, v):
    edge = np.minimum((1 - u) * 0.060, np.minimum(v, 1 - v) * 0.092)
    return np.where((edge < 0.0066) | badge(u, v), GOLD, LACE)

# --- A horn: a flat gilt blade that sweeps up and in. ---
PATH = np.array([(.006, 1.668, .174), (.040, 1.684, .182), (.076, 1.716, .192), (.101, 1.758, .198), (.114, 1.808, .199), (.115, 1.860, .191), (.105, 1.908, .180), (.086, 1.950, .169)])
def smoothly(k, v):                                    # a soft curve through the path
    x = np.arange(len(PATH)); p = np.polynomial.Polynomial.fit(x, PATH[:, k], 5)
    return p(np.asarray(v) * (len(PATH) - 1))
def horn(u, v, fine):
    p = np.stack([smoothly(k, v) for k in range(3)], -1); e = 0.01
    f = np.stack([smoothly(k, np.clip(v + e, 0, 1)) - smoothly(k, np.clip(v - e, 0, 1)) for k in range(3)], -1)
    f = f / np.linalg.norm(f, axis=-1, keepdims=True)
    side = np.stack([f[..., 1], -f[..., 0], 0 * v], -1); side = side / np.linalg.norm(side, axis=-1, keepdims=True)
    face = np.cross(side, f)
    c, n = np.cos(2 * np.pi * u), np.sin(2 * np.pi * u)
    w = 0.0185 * (0.62 + 0.38 * smooth(0, 0.18, v)) * (1 - 0.60 * smooth(0.25, 1.0, v)) * np.sqrt(np.clip(1 - smooth(0.90, 1.0, v) ** 2, 0.0004, 1))
    a = np.sign(c) * np.abs(c) ** 0.8
    t = 0.0042 * np.sign(n) * (1 - np.abs(a) ** 3 * 0.72) * (np.abs(n) > 1e-6)
    if fine: t = t * (1 - 0.30 * line(np.abs(a) - 0.62, 0.08) + 0.10 * line(a, 0.08))
    return p + side * (a * w)[..., None] + face * t[..., None]

# The crest between them: a round shield with a flower.
def crest(u, v, fine):
    a = (0.5 - u) * 2 * np.pi                         # the other way round, since v runs inwards
    prof = np.array([(1.0, -0.014), (1.0, 0.004), (0.90, 0.0075), (0.60, 0.0085), (0.0, 0.0100)])
    far, z = (np.interp(v * 4, np.arange(5), prof[:, k]) for k in (0, 1))
    if fine:
        petal = far < 0.36 + 0.36 * np.abs(np.cos(2.5 * a)) ** 0.7
        z = z + 0.0030 * (petal & (far > 0.15)) + 0.0022 * line(far - 0.90, 0.06) + 0.0030 * (far < 0.13)
    return np.stack([np.sin(a) * far * 0.031, 1.682 + np.cos(a) * far * 0.031, 0.180 + z], -1)
def crest_shade(u, v):
    a = (u - 0.5) * 2 * np.pi; far = np.interp(v * 4, np.arange(5), [1, 1, .9, .6, 0])
    petal = (far < 0.36 + 0.36 * np.abs(np.cos(2.5 * a)) ** 0.7) & (far > 0.15)
    return 0.26 * (~petal & (far < 0.84) & (far > 0.13))

even = lambda n: np.linspace(0, 1, n + 1)
kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.50, 0.56, 0.64], [
    Solid('bowl', bowl, even(18), [0, .10, .118, .36, .64, .89], (even(10), [0, .118, .45, .89]), (448, 92), bowl_zone, bowl_shade, detail=(1700, 420)),
    Solid('ring', ring, even(8), np.array([0, 2, 5, 7]) / 7, (even(5), [0, 1]), (64, 18), GOLD, detail=(200, 80)),
    Solid('brim', brim, even(10), [0, .15, 1], (even(4), [0, 1]), (150, 22), brim_zone, detail=(700, 140)),
    Solid('neck', neck, even(16), LEAPS, (even(8), [0, .335, .665, 1]), (CORDS * 4, 84), neck_zone, neck_shade, detail=(1760, 420)),
    Solid('wing', wing, [0, .4, .8, 1], [0, .06, .94, 1], ([0, 1], [0, 1]), (28, 42), wing_zone, detail=(200, 300)),
    Solid('horn', horn, even(4), [0, .16, .33, .50, .68, .86, 1], ([0, .5, 1], [0, .33, .66, 1]), (44, 150), GOLD, closed=True, sharp=50, detail=(120, 500)),
    Solid('crest', crest, even(10), np.array([0, 1, 2, 4]) / 4, (even(6), [0, 1]), (84, 26), GOLD, crest_shade, detail=(300, 120)),
], hides=(LACE,), seed=3)
