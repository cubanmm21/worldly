"""Armour of many small plates, made for Worldly in Blender 5.3: a coat of scales, and laced lamellar.

    blender -b --factory-startup --python tools/blender/rows.py -- assets/models/scale.json
    blender -b --factory-startup --python tools/blender/rows.py -- assets/models/lamellar.json

The name of the file picks the armour. Everything is laid flat, as in plate.py: X
runs around the body, Y up it, and Z off it, in metres. A part is a band of two
rows whose edge stands off the next band. The game stacks bands over the trunk,
the skirts, and the arms (src/ui/stage/figure/pieces/scales.ts). A band repeats a
short picture of a few modelled plates (`copies`), so the picture stays small.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

OUT = sys.argv[sys.argv.index('--') + 1]
KIND = os.path.splitext(os.path.basename(OUT))[0]
FINE = 420                                            # pixels for each metre, as in plate.py
TORSO, ARM = 0.14, 0.055                              # how far one radian reaches, as in wrap.ts
PLATE, HIDE, BRASS, CORD = 0, 1, 2, 3
TURN = 2 * np.pi * TORSO
LIP = 0.006                                           # how far the edge of a band turns in
line = lambda d, w: np.exp(-(d / w) ** 2)
spread = lambda n: np.linspace(0, 1, n + 1)
size = lambda wide, high: (round(wide * FINE), round(high * FINE))

def chance(i, r, salt=0):
    """A steady number from 0 to 1 for plate i of row r, the same in every copy of seven or so."""
    return np.modf(np.abs(np.sin(i * 12.9898 + r * 78.233 + salt * 37.719) * 43758.5453))[0]

def round_scales(x, y, S, P, many, T=0.0068):
    """Scales with round ends, each row over the one below. Gives height, shade, and rivets at a point."""
    def row(r):
        i = np.floor(x / S + 0.5 * (r % 2)); dx = x / S + 0.5 * (r % 2) - i - 0.5       # -0.5 to 0.5
        h = y - r * P; i = np.mod(i, many)
        R = 0.56 * S
        half = np.where(h < R, 0.485 * np.sqrt(np.clip(1 - (1 - h / R) ** 2, 0, 1)), 0.485)
        rim = np.minimum(half - np.abs(dx), 1) * S                                          # metres to its edge, below 0 outside
        k = np.clip(h / (2 * P), 0, 1)
        z = T * (1 - 0.72 * k) + 0.0022 * (1 - (dx / 0.5) ** 2) + 0.0013 * line(dx * S, 0.0022) * smooth(0.003, 0.010, h)
        z = z + 0.0014 * (chance(i, r % 2) - 0.5) + 0.0016 * (chance(i, r % 2, 1) - 0.5) * dx * 2 - 0.0012 * smooth(0.0022, 0.0, rim)
        dent = 0.0013 * np.exp(-((dx - 0.22 * (chance(i, r % 2, 2) - 0.5)) / 0.13) ** 2 - ((h - 0.38 * P) / 0.006) ** 2) * (chance(i, r % 2, 3) > 0.62)
        stud = 0.0024 * np.sqrt(np.clip(1 - ((dx * S) ** 2 + (h - 0.70 * P) ** 2) / 0.0031 ** 2, 0, 1))
        shade = 0.20 * smooth(0.55 * P, 1.15 * P, h) - 0.17 * smooth(0.0036, 0.0012, rim) * (h < 0.8 * P) + 0.16 * (chance(i, r % 2, 4) - 0.5)
        return h, rim, z - dent + stud, shade, stud > 0
    r = np.floor(y / P)
    top, under = row(r), row(r - 1)
    on = (top[1] > 0) & (top[0] >= 0)
    gap = (~on) & (under[1] <= 0)                                                          # the leather between two of them
    z = np.where(on, top[2], np.where(gap, 0.0004, under[2]))
    return z, np.where(on, top[3], under[3]), np.where(on, top[4], False), gap

def lamellae(x, y, S, P, many, T=0.0066):
    """Upright plates with round tops, laced side by side, each row over the foot of the one above."""
    def row(r):
        i = np.floor(x / S); dx = x / S - i - 0.5; h = y - r * P; i = np.mod(i, many)
        reach, R = 1.22 * P, 0.42 * S
        left = reach - h
        half = np.where(left < R, 0.475 * np.sqrt(np.clip(1 - (1 - left / R) ** 2, 0, 1)) ** 0.8, 0.475)
        rim = np.minimum(half - np.abs(dx), 1) * S
        rim = np.where(left < 0, -1, rim)
        z = T * (0.30 + 0.70 * h / reach) + 0.0021 * dx + 0.0014 * (1 - (dx / 0.5) ** 2) - 0.0012 * smooth(0.0020, 0.0, rim)
        z = z + 0.0012 * (chance(i, r % 2) - 0.5)
        # The lace: a stitch over each joint between neighbours, and one of coloured cord that holds the row above.
        side = (np.abs(np.abs(dx) - 0.5) < 0.22) & (np.abs(h - 0.60 * P + 0.0016 * np.sign(dx)) < 0.0026)
        up = (np.abs(dx) < 0.13) & (np.abs(h - 0.98 * P) < 0.0062)
        cord = side | up
        twist = 0.0005 * np.sin((x + y) * 2 * np.pi / 0.0046)
        hole = 0.0016 * (line(np.hypot((np.abs(dx) - 0.27) * S, h - 0.60 * P), 0.0016) + line(np.hypot(dx * S, h - 0.98 * P + 0.0080), 0.0016))
        shade = 0.20 * smooth(0.62 * P, 0.20 * P, h) - 0.18 * smooth(0.0034, 0.0012, rim) * (left < 0.4 * P) + 0.15 * (chance(i, r % 2, 4) - 0.5)
        return rim, z - hole + (0.0021 + twist) * cord, np.where(up, -0.04, np.where(side, 0.24, shade)), up & (rim > -0.004)
    r = np.floor(y / P)
    low, high = row(r - 1), row(r)
    on = low[0] > 0
    gap = ~on & (high[0] <= 0) & ~high[3]
    z = np.where(on, low[1], np.where(gap, 0.0004, high[1]))
    return z, np.where(on, low[2], high[2]), np.where(on, low[3], high[3]), gap

SMALL = round_scales if KIND == 'scale' else lamellae
MARK = BRASS if KIND == 'scale' else CORD             # what sits on the plates: rivets, or lace

def band(name, wide, plates, copies, P, cols, far, middle=False):
    """Two rows over `wide` metres. The edge that lies on top turns in, and shows how thick the plates are."""
    S, many, high = wide / plates, plates // copies, 2 * P + 0.004
    down = KIND == 'scale'                             # whether the lower edge is the one on top
    at = lambda u, v: ((u - 0.5) * wide, v * high)
    def fn(u, v, fine):
        x, y = at(u, v)
        t = np.clip(y / (2 * P), 0, 1)
        flat = 0.0070 - 0.0050 * t if down else 0.0024 + 0.0050 * t
        z = SMALL(x + wide / 2, y, S, P, many)[0] if fine else flat
        return np.stack([x, y, np.where(v < 1e-7 if down else v > 1 - 1e-7, z - LIP, z)], -1)
    def zone(u, v):
        x, y = at(u, v); _, _, mark, gap = SMALL(x + wide / 2, y, S, P, many)
        return np.where(mark, MARK, np.where(gap, HIDE, PLATE))
    shade = lambda u, v: SMALL(at(u, v)[0] + wide / 2, at(u, v)[1], S, P, many)[1]
    edge = 0.05
    vs = [0, edge, *([0.52] if middle else []), 1] if down else [0, *([0.48] if middle else []), 1 - edge, 1]
    return Solid(name, fn, spread(cols), vs, (spread(far), [0.002, 1] if down else [0, 0.998]), size(wide / copies, high), zone, shade, copies=copies,
                 detail=(int(min(2600, wide * 3000)), int(high * 3000)))

def bordered(name, half, y0, y1, cols, rows, far, S, P, rim, off, yoke=None):
    """A piece over the shoulder, with an edge bound all round (or below), and a leather yoke above `yoke`."""
    wide, high, many = 2 * half, y1 - y0, round(2 * half / S)
    sides = yoke is None
    # A bound shoulder guard has round lower corners.
    foot = (lambda u: y0 + 0.030 * np.abs(2 * u - 1) ** 3) if sides else (lambda u: y0 + 0.016 * np.abs(2 * u - 1) ** 2)
    at = lambda u, v: ((u - 0.5) * wide, foot(u) + v * (y1 - foot(u)))
    def edge(u, v):
        x, y = at(u, v); d = y - foot(u)
        return np.minimum(np.minimum(d, y1 - y), half - np.abs(x)) if sides else d
    def fn(u, v, fine):
        x, y = at(u, v); d = edge(u, v)
        z = off + 0.0045 + 0 * x
        if fine:
            z = off + SMALL(x + half, y - y0, S, P, many)[0]
            if yoke is not None:
                on = y > yoke - 0.007 * np.cos(x / S * 2 * np.pi)
                z = np.where(on, off + 0.0082 - 0.0018 * line(y - yoke - 0.014, 0.0012) + 0.0012 * (np.abs(y - yoke - 0.014) < 0.0012) * (np.modf(np.abs(x) / 0.0062)[0] < 0.6), z)
            roll = off + 0.0052 + 0.0042 * np.sqrt(np.clip(1 - ((d - rim / 2) / (rim / 2)) ** 2, 0, 1)) - 0.0016 * stitched(x, y, d)
            z = np.where(d < rim, roll, z)
        else:
            z = z + 0.0030 * ((d > 0.001) & (d < rim))
        return np.stack([x, y, np.where(d < 1e-7, z - LIP, z)], -1)
    def stitched(x, y, d): return (np.abs(d - rim * 0.72) < 0.0011) * (np.modf(np.abs(x + y) / 0.0062)[0] < 0.62)
    def zone(u, v):
        x, y = at(u, v); d = edge(u, v); _, _, mark, gap = SMALL(x + half, y - y0, S, P, many)
        k = np.where(mark, MARK, np.where(gap, HIDE, PLATE))
        if yoke is not None: k = np.where(y > yoke - 0.007 * np.cos(x / S * 2 * np.pi), HIDE, k)
        return np.where(d < rim, HIDE if KIND == 'scale' else CORD, k)
    def shade(u, v):
        x, y = at(u, v); d = edge(u, v)
        t = SMALL(x + half, y - y0, S, P, many)[1]
        if yoke is not None: t = np.where(y > yoke - 0.007 * np.cos(x / S * 2 * np.pi), -0.05, t)
        return np.where(d < rim, 0.02 - 0.20 * stitched(x, y, d), t) + 0.16 * line(d - rim - 0.002, 0.0026)
    e = rim / 2 / high; q = rim / 2 / wide
    vs = [0, e, *np.linspace(e, 1 - (e if sides else 0), rows + 1)[1:-1], *([1 - e] if sides else []), 1]
    us = [0, q, *np.linspace(q, 1 - q, cols + 1)[1:-1], 1 - q, 1] if sides else spread(cols)
    return Solid(name, fn, us, vs, (np.clip(spread(far[0]), 1e-3, 1 - 1e-3), np.clip(spread(far[1]), 1e-3, 1 - 1e-3)), size(wide, high), zone, shade, detail=(int(wide * 3000), int(high * 3000)))

def binding(high=0.022, long=TURN / 4):
    """A length of leather sewn over an edge. The game lays several end to end."""
    def stitch(u, v): return (np.abs(np.abs(v - 0.5) - 0.27) < 0.055) * (np.modf(u * 30)[0] < 0.6)
    def fn(u, v, fine):
        z = 0.0022 + 0.0062 * np.sin(np.pi * v) ** 0.7
        if fine: z = z - 0.0011 * line(np.abs(v - 0.5) - 0.27, 0.06) + 0.0016 * stitch(u, v) + 0.0005 * np.sin(u * 2 * np.pi * 7) * np.sin(u * 2 * np.pi * 3 + v * 4)
        return np.stack([u * long, (v - 0.5) * high, z], -1)
    return Solid('binding', fn, spread(5), [0, 0.5, 1], (spread(2), [0.1, 0.9]), size(long, high), HIDE if KIND == 'scale' else CORD,
                 lambda u, v: 0.04 - 0.22 * stitch(u, v) + 0.10 * (np.abs(v - 0.5) > 0.42), detail=(900, 90))

def clasp(wide=0.062, high=0.017):
    """A strap across the opening in front, with a brass toggle through a loop."""
    at = lambda u, v: ((u - 0.5) * wide, (v - 0.5) * high)
    toggle = lambda x, y: np.clip(1 - (x / 0.0052) ** 2 - np.clip((np.abs(y) - 0.0040) / 0.0045, 0, 1) ** 2, 0, 1) * (np.abs(y) < 0.0085)
    stud = lambda x, y: np.clip(1 - ((np.abs(x) - 0.0235) ** 2 + y ** 2) / 0.0040 ** 2, 0, 1)
    def fn(u, v, fine):
        x, y = at(u, v); z = 0.0035 + 0 * x
        if fine: z = z + 0.0058 * np.sqrt(toggle(x, y)) + 0.0028 * np.sqrt(stud(x, y)) - 0.0010 * line(np.abs(y) - 0.0062, 0.0010) * (np.abs(x) > 0.008)
        edge = np.minimum(np.minimum(u, 1 - u) * wide, np.minimum(v, 1 - v) * high)
        return np.stack([x * (1 - 0.0 * y), y * (1 - 0.30 * smooth(0.022, 0.031, np.abs(x))), np.where(edge < 1e-7, z - 0.0045, z)], -1)
    zone = lambda u, v: np.where((toggle(*at(u, v)) > 0) | (stud(*at(u, v)) > 0), BRASS, HIDE)
    return Solid('clasp', fn, [0, .06, .94, 1], [0, .14, .86, 1], (spread(1), [0, 1]), size(wide, high), zone, lambda u, v: 0 * u, detail=(300, 100))

def mirror(R=0.037):
    """A polished disc over the heart, with a rosette and a rope edge, tied on with four cords."""
    def polar(u, v):
        a = (u - 0.5) * 2 * np.pi
        return a, 1 - v
    def fn(u, v, fine):
        a, r = polar(u, v)
        z = 0.0040 + 0.0065 * (1 - r ** 2)
        if fine:
            z = z + 0.0024 * line(r - 0.90, 0.055) * (1 + 0.22 * np.sin(a * 26 + r * 30)) - 0.0012 * line(r - 0.76, 0.035)
            z = z + 0.0016 * (r < 0.66) * (r > 0.24) * (r < 0.45 + 0.21 * np.abs(np.cos(a * 4))) + 0.0030 * np.sqrt(np.clip(1 - (r / 0.17) ** 2, 0, 1))
        return np.stack([np.sin(a) * r * R, -np.cos(a) * r * R, np.where(r > 1 - 1e-7, z - 0.006, z)], -1)
    return Solid('mirror', fn, spread(12), [0, .06, .55, 1], (spread(6), [0, 1]), (110, 24), BRASS, lambda u, v: 0.10 * (np.abs(polar(u, v)[1] - 0.76) < 0.05) - 0.06 * (polar(u, v)[1] > 0.84), detail=(700, 160))

ROUND = 2 * np.pi * ARM
if KIND == 'scale':
    MATERIALS, BASE = [('scales', 1, 0.44), ('hide', 0, 0.82), ('rivets', 1, 0.40)], [0.53, 0.46, 0.62]
    P = 0.0375
    PARTS = [
        band('trunk', TURN, 28, 4, P, 20, 8, middle=True),
        band('skirt', TURN, 28, 4, P, 20, 8),
        band('sleeve', ROUND, 12, 2, 0.0320, 10, 6),
        bordered('cap', 2.05 * ARM, -0.044, 0.104, 7, 4, (5, 3), 4.10 * ARM / 8, 0.0310, 0.013, 0.004, yoke=0.052),
        binding(), clasp(),
    ]
else:
    MATERIALS, BASE = [('plates', 0, 0.46), ('hide', 0, 0.82), ('brass', 1, 0.36), ('cord', 0, 0.80)], [0.68, 0.40, 0.60, 0.58]
    P = 0.0460
    PARTS = [
        band('trunk', TURN, 36, 4, P, 20, 8, middle=True),
        band('skirt', TURN / 2, 18, 2, P, 10, 4),
        bordered('guard', 1.52 * ARM, -0.150, 0.086, 6, 4, (4, 3), 3.04 * ARM / 7, 0.0440, 0.011, 0.002),
        binding(), clasp(), mirror(),
    ]
kit.make(OUT, MATERIALS, BASE, PARTS, hides=(HIDE, CORD), seed=5, alone=True)
