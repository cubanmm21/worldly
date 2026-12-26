"""A northern helm with a guard around the eyes, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/norsehelm.py -- assets/models/norsehelm.json

An iron bowl of four plates under ridged brass bands, a riveted browband with a
twist engraved on it, a knob on top, and the guard: a nasal, and for each eye a
brow and a bow. In the space of the head, in metres. `brow` and `bow` are the left
ones; the game mirrors them (`norseHelm` in pieces/headwear.ts).
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

IRON, BRASS = 0, 1
MATERIALS = [('iron', 1, 0.40), ('brass', 1, 0.36)]
line = lambda d, w: np.exp(-(d / w) ** 2)
dome = lambda d, r: 0.8 * np.sqrt(np.clip(r * r - d * d, 0, None))          # the head of a rivet

# From inside the rim, over the browband, to the top: place in the picture, height, half width, front, back.
BOWL = np.array([(0, 1.613, .160, .158, .175), (.03, 1.613, .171, .169, .186), (.17, 1.649, .170, .168, .185), (.19, 1.651, .1635, .161, .178),
                 (.34, 1.690, .1535, .151, .1665), (.51, 1.730, .131, .1285, .142), (.70, 1.766, .093, .091, .101), (.87, 1.786, .049, .048, .053), (1, 1.793, 0, 0, 0)])
BAND = 0.0165                                         # half the width of the bands over the crown
def rounded(v, at, to, start):
    """Reads a value between points: straight up to `start`, and in one smooth curve from there on."""
    k = int(np.searchsorted(at, start)); x, y = np.asarray(at)[k:], np.asarray(to)[k:]
    slope = np.gradient(y, x)
    i = np.clip(np.searchsorted(x, v, side='right') - 1, 0, len(x) - 2)
    h = x[i + 1] - x[i]; t = np.clip((v - x[i]) / h, 0, 1)
    soft = (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * h * slope[i] + (3 * t ** 2 - 2 * t ** 3) * y[i + 1] + (t ** 3 - t ** 2) * h * slope[i + 1]
    return np.where(v < start, np.interp(v, at, to), soft)
def skin(u, v, off):
    a = (u - 0.5) * 2 * np.pi
    y, x, front, back = (rounded(v, BOWL[:, 0], BOWL[:, k], 0.19) for k in range(1, 5))
    z = back + (front - back) * smooth(-0.35, 0.35, np.cos(a))
    return np.stack([np.sin(a) * (x + off * (x > 0)), y + 0 * a, np.cos(a) * (z + off * (z > 0))], -1), a, y
def across(u, v):
    """How far a point is from the middle of the nearest band, and how far along it from the brow."""
    p, a, y = skin(u, v, 0)
    return np.minimum(np.abs(p[..., 0]), np.abs(p[..., 2])), a, y
def studs(u, v, n, r, wide=1.05):
    """Rivets around the middle of the browband."""
    s = (u * n + 0.5) % 1 - 0.5
    return dome(np.hypot(s / n * wide, (v - 0.10) * 0.257), r)
def twist(u, v, n=24, wide=1.05):
    """Two cords that wind around each other along the browband; above 0 on a cord."""
    t, y = u * n * np.pi, (v - 0.10) * 0.257
    one, two = y - 0.0062 * np.sin(t), y + 0.0062 * np.sin(t)
    over = np.cos(t) > 0
    a, b = 0.0030 - np.abs(one), 0.0030 - np.abs(two)
    return np.where(over, np.where(a > -0.0012, a, b), np.where(b > -0.0012, b, a))
SMALL = lambda y: np.min([np.abs(y - q) for q in (1.668, 1.694, 1.719, 1.742, 1.762)], axis=0)
def bowl(u, v, fine):
    d, a, y = across(u, v)
    up = smooth(1.650, 1.652, y)
    if not fine: return skin(u, v, 0.0068 * smooth(BAND, 0, d) * up)[0]
    on = smooth(BAND + 0.0006, BAND - 0.0006, d)
    off = up * on * (0.0030 + 0.0040 * smooth(0.0085, 0.0, d) - 0.0012 * line(d - 0.0098, 0.0011))
    off = off + up * dome(np.hypot(d - 0.0128, SMALL(y)), 0.0030)
    plate = up * (1 - on)
    off = off + plate * 0.0008 * np.sin(a * 13 + y * 90) * np.sin(y * 130 - a * 9)            # beaten by hand
    for da, y0, r in ((0.7, 1.70, .018), (-0.9, 1.69, .014), (2.3, 1.72, .020), (-2.2, 1.68, .015)):
        off = off - plate * 0.0026 * np.exp(-(((a - da) * 0.15) ** 2 + (y - y0) ** 2) / r ** 2)
    brow = (v > 0.03) * (1 - up)
    edge = np.minimum(v - 0.03, 0.17 - v) * 0.257
    off = off + brow * (0.0014 * smooth(0.0035, 0.0020, edge) + 0.0016 * smooth(-0.0004, 0.0012, twist(u, v)) + studs(u, v, 8, 0.0062))
    return skin(u, v, off)[0]
def bowl_zone(u, v):
    d, a, y = across(u, v)
    return np.where((v < 0.18) | (d < BAND), BRASS, IRON)
def bowl_shade(u, v):
    d, a, y = across(u, v)
    plate = (v > 0.19) & (d > BAND)
    dirt = 0.26 * plate * line(d - BAND, 0.0035) + 0.22 * line(v - 0.195, 0.012) * (v > 0.18)
    worn = 0.09 * np.sin(a * 3 + y * 40) * np.sin(a * 5 - y * 25) * plate - 0.16 * (d < 0.0022) * (v > 0.19)
    scratch = 0.0
    for k, q in ((38, 1.1), (-31, 2.9), (52, 4.4)): scratch = scratch - 0.14 * (np.abs(np.sin(a * 1.5 + y * k + q)) < 0.012) * plate
    return dirt + worn + scratch + 0.20 * ((v > 0.03) & (v < 0.17) & (twist(u, v) < -0.0006) & (studs(u, v, 8, 0.0062) <= 0) & (np.abs(v - 0.10) < 0.045))

# --- Bars: straps of brass that follow a path in front of the face. ---
def path(points):
    """A smooth line through points, and its direction."""
    p = np.array(points, float); n = len(p) - 1
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    def at(v):
        k = np.clip(v, 0, 1) * n; i = np.minimum(np.floor(k).astype(int), n - 1); t = (k - i)[..., None]
        a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)
    return at
FRONT = 0.56                                          # the share of the picture that the front of a bar has
def bar(points, wide, thick, relief, ridge=0.0):
    """A flat bar. Across it, u runs over its front, then round its back; ridge: how far its middle line stands out."""
    at = path(points)
    def fn(u, v, fine):
        p = at(v); f = at(v + 1e-3) - at(v - 1e-3); f = f / np.maximum(np.linalg.norm(f, axis=-1, keepdims=True), 1e-9)
        out = np.stack([p[..., 0], 0 * v, p[..., 2]], -1); out = out - f * (out * f).sum(-1, keepdims=True)
        out = out / np.linalg.norm(out, axis=-1, keepdims=True)
        side = np.cross(f, out)
        s = np.interp(u, [0, FRONT, FRONT + 0.08, 0.92, 1], [-1, 1, 1, -1, -1])
        o = np.interp(u, [0, FRONT, FRONT + 0.08, 0.92, 1], [1, 1, -1, -1, 1])
        w, t = wide(v), thick(v)
        front = (u <= FRONT) & (w > 1e-6)
        lift = ridge * (1 - np.abs(s)) * front
        if fine: lift = lift + relief(s, v) * front
        return p + side * (s * w)[..., None] + out * (o * t + lift)[..., None]
    return fn
s_of = lambda u: np.interp(u, [0, FRONT], [-1, 1])
border = lambda s: smooth(0.62, 0.72, np.abs(s))
def hatch(n): return lambda s, v: 0.0016 * border(s) + 0.0016 * smooth(-0.2, 0.5, np.sin((v * n - np.abs(s) * 0.55) * 2 * np.pi)) * (1 - border(s))
def beads(n): return lambda s, v: 0.0012 * border(s) + dome(np.hypot(s * 0.010, ((v * n) % 1 - 0.5) * 0.27 / n), 0.0040)
def nasal_relief(s, v):
    turn = np.sin(v * 5 * np.pi)
    return 0.0014 * border(s) + 0.0014 * smooth(0.26, 0.14, np.minimum(np.abs(s - 0.34 * turn), np.abs(s + 0.34 * turn)))
def engraved(relief, top): return lambda u, v: 0.20 * ((relief(s_of(u), v) < top * 0.25) & (u < FRONT)) + 0.12 * (u > FRONT)

BROW, BOW, NASAL = hatch(15), beads(19), nasal_relief
brow = bar([(.003, 1.596, .183), (.040, 1.617, .180), (.084, 1.619, .164), (.122, 1.600, .133), (.143, 1.577, .104)],
           lambda v: np.interp(v, [0, .12, .5, .9, 1], [.0085, .012, .0135, .0075, 0]), lambda v: np.interp(v, [0, .9, 1], [.0065, .005, 0]), BROW, 0.003)
bow = bar([(.009, 1.592, .174), (.013, 1.540, .175), (.031, 1.496, .170), (.070, 1.476, .154), (.111, 1.496, .123), (.135, 1.550, .100), (.143, 1.618, .093)],
          lambda v: 0.0098 + 0 * v, lambda v: 0.0045 + 0 * v, BOW)
nasal = bar([(0, 1.642, .168), (0, 1.590, .177), (0, 1.530, .183), (0, 1.466, .189)],
            lambda v: np.interp(v, [0, .3, .8, .94, 1], [.0125, .0115, .0165, .0175, 0]), lambda v: np.interp(v, [0, .94, 1], [.007, .006, 0]), NASAL, 0.004)

def knob(u, v, fine):
    r = np.interp(v, [0, .16, .22, .34, .62, .86, 1], [.024, .0225, .011, .0125, .0175, .010, 0])
    if fine: r = r - 0.0012 * line(v - 0.60, 0.025) + 0.0010 * np.sin(u * 2 * np.pi * 10) * (v > 0.36) * (v < 0.56)
    return np.stack([np.sin(2 * np.pi * u) * r, 1.786 + 0.046 * v, np.cos(2 * np.pi * u) * r - 0.004], -1)

quarter = np.array([0, .018, .09, .16, .232])
AROUND = np.append(np.concatenate([quarter + k / 4 for k in range(4)]), 1)
ACROSS = [0, FRONT / 2, FRONT, FRONT + .08, .92, 1]
FLAT = [0, FRONT, FRONT + .08, .92, 1]
kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.52, 0.60], [
    Solid('bowl', bowl, AROUND, BOWL[:, 0], (np.linspace(0, 1, 9), [.03, .19, .51, .87, 1]), (460, 104), bowl_zone, bowl_shade, detail=(1900, 620)),
    Solid('knob', knob, np.linspace(0, 1, 8), [0, .16, .22, .62, .86, 1], ([0, .33, .67, 1], [0, .62, 1]), (40, 24), BRASS, closed=True, detail=(200, 200)),
    Solid('nasal', nasal, ACROSS, [0, .3, .80, .94, 1], (FLAT, [0, .94]), (26, 84), BRASS, engraved(NASAL, 0.0014), closed=True, sharp=50, detail=(260, 800)),
    Solid('brow', brow, ACROSS, [0, .25, .5, .75, .9, 1], (FLAT, [0, .5, 1]), (26, 80), BRASS, engraved(BROW, 0.0016), closed=True, sharp=50, detail=(260, 900)),
    Solid('bow', bow, FLAT, np.array([0, .8, 1.6, 2.3, 3, 3.7, 4.4, 5.2, 6]) / 6, (FLAT, [0, .27, .5, .73, 1]), (20, 128), BRASS, engraved(BOW, 0.0012), closed=True, sharp=50, detail=(220, 1500)),
])
