"""A great helm, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/greathelm.py -- assets/models/greathelm.json

Riveted steel plates that lap over each other, a keel down the front, and a gilt
cross whose arms frame the slits for the eyes. In the space of the head, in metres.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

STEEL, BRASS = 0, 1
MATERIALS = [('steel', 1, 0.3), ('brass', 1, 0.34)]
# The helm by height: half its width, and how far it reaches forward and back.
ROWS = np.array([(1.340, .138, .150, .138), (1.42, .149, .159, .154), (1.54, .155, .161, .168), (1.61, .154, .156, .168),
                 (1.68, .141, .140, .153), (1.718, .127, .125, .137), (1.745, .100, .099, .108), (1.762, .045, .045, .048), (1.766, 0, 0, 0)])
line = lambda d, w: np.exp(-(d / w) ** 2)
SLIT, EYES = 1.543, (0.10, 0.70)                      # height of the slits, and from where to where, in radians

TIGHT = np.linspace(ROWS[0, 0], ROWS[-1, 0], 400)
def profile(y, k):
    """The outline of the helm without corners, except at its crown."""
    p = np.interp(TIGHT, ROWS[:, 0], ROWS[:, k])
    pad = np.pad(p, 24, mode='reflect', reflect_type='odd')
    soft = np.convolve(pad, np.hanning(49) / np.hanning(49).sum(), 'valid')
    return np.interp(y, TIGHT, np.where(TIGHT < 1.68, soft, p + (soft - p) * smooth(1.705, 1.68, TIGHT)))

def skin(a, y, off):
    """A point of the helm at an angle from the front, `off` metres out."""
    x, front, back = (profile(y, k) for k in (1, 2, 3))
    # Front and back run into each other at the sides without a crease.
    z = back + (front - back) * smooth(-0.35, 0.35, np.cos(a))
    off = off + 0.009 * line(a, 0.16) * smooth(1.752, 1.68, y)
    return np.stack([np.sin(a) * (x + off * (x > 0)), y + 0 * a, np.cos(a) * (z + off * (z > 0))], -1)

def heads(a, y, spots, r=0.0046):
    """Rivets at (angle, height)."""
    z = np.zeros_like(a)
    for pa, py in spots: z = np.maximum(z, r * 0.8 * np.sqrt(np.clip(1 - (((a - pa) * 0.160) ** 2 + (y - py) ** 2) / r ** 2, 0, 1)))
    return z
row = lambda y, n, skip=0.0: [(b, y) for b in (np.arange(n) + 0.5) / n * 2 * np.pi - np.pi if abs(b) > skip]
# Holes to breathe through, in the shape of a cross on each cheek.
HOLES = [(s * (0.40 + i * 0.085), 1.445 + j * 0.0150) for s in (-1, 1) for i in range(-2, 3) for j in range(-2, 3) if i == 0 or j == 0]

def plate(low, high, out, spots, lip, dome=False):
    """A ring of plates between two heights; `lip` is the edge that lies over the next one: 'b', 't', or ''."""
    side = [] if dome else [(s * 1.70, q) for s in (-1, 1) for q in np.arange(low + 0.035, high - 0.03, 0.042)]
    def fn(u, v, fine):
        a, y = (u - 0.5) * 2 * np.pi, low + (high - low) * v
        off = np.full_like(y, out)
        if 'b' in lip: off = off - 0.007 * (v < 1e-7)
        if 't' in lip: off = off - 0.007 * (v > 1 - 1e-7)
        if fine:
            off = off + heads(a, y, spots)
            for s in (-1, 1):                         # the seam where front and back plates meet
                d = a - s * 1.62
                off = off + 0.0022 * smooth(-0.004, 0.004, d * s * 0.160) * smooth(0.12, 0.05, d * s * 0.160) * (not dome)
            if low < 1.4:
                for ha, hy in HOLES: off = off - 0.006 * smooth(0.0052, 0.0036, np.hypot((a - ha) * 0.160, y - hy))
                off = off + 0.0040 * np.sqrt(np.clip(1 - ((y - low - 0.007) / 0.007) ** 2, 0, 1))
            # Dents from old blows.
            # Beaten by hand: the steel is never quite even.
            off = off + 0.00055 * np.sin(a * 13 + y * 60) * np.sin(y * 95 - a * 7) * (1 - dome)
            if dome:                                  # flutes run up to the point
                off = off - 0.0034 * line(np.sin(a * 8) / 8 * 0.15, 0.0030) * smooth(1.692, 1.700, y) * smooth(1.753, 1.740, y)
            else:                                     # a line is cut along the edges, and rivets hold the side seams
                for e in ((low + 0.022,) if low < 1.4 else (1.660,)): off = off - 0.0016 * line(y - e, 0.0016)
                off = off + heads(a, y, side)
            for da, dy, r in ((0.95, 1.50, .020), (-0.8, 1.655, .017), (2.3, 1.60, .024), (-1.9, 1.47, .022)):
                off = off - 0.0022 * np.exp(-(((a - da) * 0.17) ** 2 + (y - dy) ** 2) / r ** 2)
        return skin(a, y, off)
    def zone(u, v):
        a, y = (u - 0.5) * 2 * np.pi, low + (high - low) * v
        return np.where((heads(a, y, [*spots, *side]) > 0) | ((low < 1.4) & (y < low + 0.013)) | (dome & (y < low + 0.0125)), BRASS, STEEL)
    def shade(u, v):
        a, y = (u - 0.5) * 2 * np.pi, low + (high - low) * v
        # Soot and shade gather low on each plate; the top of each is rubbed bright.
        dark = 0.10 * np.sin(a * 3 + y * 40) * np.sin(a * 5 - y * 25) + 0.14 * smooth(low + 0.05, low, y) - 0.10 * smooth(high - 0.06, high - 0.02, y)
        if low < 1.4:
            for ha, hy in HOLES: dark = np.maximum(dark, np.hypot((a - ha) * 0.160, y - hy) < 0.0048)
        # A scratch or two that caught the light.
        for sa, sy, turn in ((0.8, 1.40, 0.7), (-1.1, 1.62, -0.5), (1.4, 1.65, 0.9)):
            p, q = (a - sa) * 0.17, y - sy
            along, off = p * np.cos(turn) + q * np.sin(turn), -p * np.sin(turn) + q * np.cos(turn)
            dark = dark - 0.16 * ((np.abs(along) < 0.022) & (np.abs(off) < 0.0016))
        return dark
    return fn, zone, shade

AROUND = np.linspace(0, 1, 21); FEW = np.linspace(0, 1, 11)
at = lambda low, high, ys: [0, *((np.array(ys) - low) / (high - low)), 1]
solids = []
def ring(name, low, high, out, spots, lip, ys, far, px):
    fn, zone, shade = plate(low, high, out, spots, lip, name == 'crown')
    solids.append(Solid(name, fn, AROUND, at(low, high, ys), (FEW, at(low, high, far)), px, zone, shade, detail=(1300, 320)))
ring('lower', 1.340, 1.556, 0.0035, row(1.533, 16, 0.95), 'bt', (1.3425, 1.42, 1.535, 1.5535), (1.42,), (384, 84))
ring('upper', 1.545, 1.6880, 0.0, [], '', (1.61, 1.655), (1.61,), (384, 60))
ring('crown', 1.666, 1.766, 0.0035, row(1.685, 14), 'b', (1.6685, 1.718, 1.745), (1.718,), (300, 40))

# --- The cross: a bar down the keel, and arms along the slits. Both flare at their ends. ---
def wide(t):                                          # half the width of a bar, from its middle (0) to its end (1)
    return 0.0115 + 0.0135 * smooth(0.80, 0.95, t) * np.sqrt(np.clip(1 - ((t - 0.95) / 0.05) ** 2 * (t > 0.95), 0.12, 1))
def bar(u, v, fine):
    y = 1.355 + (1.712 - 1.355) * v
    side = (u - 0.5) * 2
    a = side * wide(np.abs(v - 0.5) * 2) / 0.165
    edge = (np.abs(side) > 1 - 1e-7) | (v < 1e-7) | (v > 1 - 1e-7)
    off = np.where(edge, -0.002, 0.0088)
    if fine:
        off = off + 0.0024 * line(np.abs(side) - 0.74, 0.16) - 0.0014 * line(side, 0.22) * (np.abs(v - 0.5) < 0.40)
        for t in (0.035, 0.24, 0.76, 0.965): off = off + 0.0036 * np.sqrt(np.clip(1 - ((side * 0.0115) ** 2 + ((v - t) * 0.357) ** 2) / 0.0052 ** 2, 0, 1))
    return skin(a, y, off)
def arms(u, v, fine):
    a = (u - 0.5) * 2 * 1.20
    side = (v - 0.5) * 2
    high = 0.0245 + 0.0100 * smooth(0.84, 0.95, np.abs(a) / 1.20) * np.sqrt(np.clip(1 - ((np.abs(a) / 1.20 - 0.95) / 0.05) ** 2 * (np.abs(a) / 1.20 > 0.95), 0.12, 1))
    y = SLIT + side * high
    edge = (np.abs(side) > 1 - 1e-7) | (u < 1e-7) | (u > 1 - 1e-7)
    off = np.where(edge, -0.001, 0.0070)
    if fine:
        off = off + 0.0022 * line(np.abs(side) - 0.80, 0.12)
        off = off + 0.0022 * line(np.abs(y - SLIT) - 0.0115, 0.0030) * slit(a, 0.05) - 0.010 * slit(a, 0) * smooth(0.0088, 0.0070, np.abs(y - SLIT))
        off = off + heads(a, y, [(s * p, SLIT + q) for s in (-1, 1) for p, q in ((0.79, 0.013), (0.79, -0.013), (1.11, 0))], 0.0050)
    return skin(a, y, off)
def slit(a, more): return smooth(EYES[0] - more - 0.02, EYES[0] - more, np.abs(a)) * smooth(EYES[1] + more + 0.02, EYES[1] + more, np.abs(a))
def dark(u, v):
    a, side = (u - 0.5) * 2.4, (v - 0.5) * 2
    return 3.0 * ((slit(a, 0) > 0.5) & (np.abs(side) * 0.0245 < 0.0080))
def eyes(u, v): return np.where(dark(u, v) > 0, STEEL, BRASS)
solids.append(Solid('arms', arms, [0, .004, .05, .10, .18, .28, .39, .5, .61, .72, .82, .90, .95, .996, 1], [0, .06, .94, 1], ([0, .25, .5, .75, 1], [0.02, .98]), (164, 22), eyes, dark, detail=(1100, 260)))
solids.append(Solid('bar', bar, [0, .1, .5, .9, 1], [0, .005, .05, .10, .22, .54, .74, .90, .95, .995, 1], ([.02, .98], [.005, .22, .54, .74, .995]), (12, 150), BRASS, detail=(120, 1400)))

kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.62, 0.62], solids)
