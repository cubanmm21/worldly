"""A flanged mace, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/mace.py -- assets/models/mace.json

Seven flanges on a steel head, a wooden haft held by riveted straps, a grip wound
in leather, and a turned brass pommel. Y runs along it, from the hand.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

STEEL, WOOD, BRASS, HIDE = 0, 1, 2, 3
MATERIALS = [('steel', 1, 0.32), ('wood', 0, 0.7), ('brass', 1, 0.36), ('hide', 0, 0.8)]
line = lambda d, w: np.exp(-(d / w) ** 2)
def ring(u, y, r): return np.stack([np.sin(2 * np.pi * u) * r, y + 0 * u, np.cos(2 * np.pi * u) * r], -1)

BLADES = 7
EDGE = np.array([0, 0.36, 0.44, 0.56, 0.64, 1])       # across one flange: the core, its foot, its two edges
def head(u, v, fine):
    """Core and flanges in one: a star with thin points that swells in the middle."""
    y = 0.372 + 0.150 * v
    core = np.interp(v, [0, .05, .14, .5, .86, .95, 1], [.016, .021, .019, .026, .019, .018, .012])
    blade = np.interp(v, [0, .08, .20, .42, .58, .80, .92, 1], [0, .002, .026, .046, .049, .024, .004, 0])
    p = u * BLADES % 1
    out = np.interp(p, EDGE, [0, 0.10, 1, 1, 0.10, 0])
    r = core + blade * out
    # Points of a flange lie nearly in one plane, so that it is as thin at its foot as at its edge.
    turn = np.floor(np.clip(u * BLADES, 0, BLADES - 1e-9)) + 0.5
    lean = (u * BLADES - turn) / BLADES * 2 * np.pi
    thin = np.where(out > 0.05, np.sign(lean) * np.minimum(np.abs(lean) * r, 0.0042) / r, lean)
    if fine:
        r = r - 0.0022 * line(np.hypot((out - 0.62) * blade, (v - 0.50) * 0.150) - 0.0085, 0.0018) * (out < 0.99)
        r = r + 0.0014 * line(v - 0.05, 0.016) - 0.0014 * line(v - 0.105, 0.010) + 0.0014 * line(v - 0.95, 0.016)
        for n, d in ((1.5, .30), (3.5, .62), (5.5, .45)):   # nicks in some edges
            r = r - 0.0035 * line(v - d, 0.018) * (out > 0.99) * (np.abs(u * BLADES - n) < 0.2)
    a = turn / BLADES * 2 * np.pi + thin
    return np.stack([np.sin(a) * r, y + 0 * a, np.cos(a) * r], -1)
def head_shade(u, v):
    p = u * BLADES % 1
    out = np.interp(p, EDGE, [0, 0.10, 1, 1, 0.10, 0])
    pierced = np.hypot((out - 0.62) * 0.046, (v - 0.50) * 0.150) < 0.0060
    return 0.55 * (pierced & (out > 0.1) & (out < 0.99)) - 0.26 * (out > 0.93) + 0.12 * (out < 0.12)

HAFT = (0.045, 0.384)
def haft(u, v, fine):
    y = HAFT[0] + (HAFT[1] - HAFT[0]) * v
    r = 0.0128 + 0.0012 * v
    if fine:
        r = r + 0.0004 * np.sin(u * 2 * np.pi * 9 + np.sin(v * 9) * 2) + 0.0018 * strap(u, v)
        for s in (0.62, 0.78, 0.92): r = r + 0.0030 * np.sqrt(np.clip(1 - ((side(u) * 0.085) ** 2 + ((v - s) * 0.339) ** 2) / 0.0042 ** 2, 0, 1))
        r = r + 0.0024 * line((v - 0.965) * 0.339, 0.006)
    return ring(u, y, r)
side = lambda u: np.abs((u * 2) % 1 - 0.5)            # how far from the middle of the nearest strap
strap = lambda u, v: (side(u) < 0.11) & (v > 0.55 + side(u) * 0.35)
def haft_zone(u, v):
    k = np.where(strap(u, v) | (v > 0.945), STEEL, WOOD)
    for s in (0.62, 0.78, 0.92): k = np.where((side(u) * 0.085) ** 2 + ((v - s) * 0.339) ** 2 < 0.0042 ** 2, BRASS, k)
    return k
def haft_shade(u, v): return 0.09 * np.sin(u * 2 * np.pi * 9 + np.sin(v * 9) * 2) * ~(strap(u, v) | (v > 0.945))

def grip(u, v, fine):
    r = 0.0135 + 0.0014 * line(v - 0.5, 0.25)
    if fine:
        r = r + 0.0012 * np.abs(np.sin(np.pi * (v * 13 + u))) ** 0.6
        for q in (0.03, 0.97): r = r + 0.0024 * np.exp(-((v - q) / 0.022) ** 4)
    else: r = r + 0.0018 * (np.abs(np.abs(v - 0.5) - 0.47) < 0.035)
    return ring(u, -0.098 + 0.152 * v, r)
def grip_zone(u, v): return np.where(np.abs(np.abs(v - 0.5) - 0.47) < 0.024, BRASS, HIDE)

def knob(low, high, rows, turned):
    """Something turned on a lathe: (height, radius) from bottom to top, with fine rings."""
    hs, rs = np.array(rows, float).T
    def fn(u, v, fine):
        r = np.interp(v, hs, rs)
        if fine:
            for q in turned: r = r - 0.0016 * line(v - q, 0.022)
        return ring(u, low + (high - low) * v, r)
    return fn

around = lambda n: np.linspace(0, 1, n + 1)
star = np.array(sorted({(i + e) / BLADES for i in range(BLADES) for e in EDGE}))
star = star[np.concatenate([[True], np.diff(star) > 1e-9])]
plain = np.array([(i + e) / BLADES for i in range(BLADES) for e in (0, 0.44)] + [1])
kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.60, 0.46, 0.60, 0.44], [
    Solid('head', head, star, [0, .10, .22, .42, .58, .80, .92, 1], (plain, [0, .20, .55, .85, 1]), (44, 64), STEEL, head_shade, copies=BLADES, closed=True, sharp=40, detail=(BLADES * 200, 400)),
    Solid('haft', haft, around(8), [0, .5, .94, 1], (around(4), [0, 1]), (56, 130), haft_zone, haft_shade, closed=True, detail=(240, 900)),
    Solid('grip', grip, around(8), [0, .065, .5, .935, 1], (around(4), [0, 1]), (56, 64), grip_zone, closed=True, detail=(200, 500)),
    Solid('knob', knob(-0.134, -0.094, [(0, 0), (.06, .006), (.14, .009), (.22, .009), (.40, .0195), (.62, .0215), (.80, .017), (1, .012)], (.62, .84)), around(8), [0, .14, .22, .40, .62, .80, 1], (around(4), [0, .5, 1]), (56, 26), BRASS, closed=True, detail=(200, 300)),
    Solid('finial', knob(0.516, 0.562, [(0, .012), (.10, .0155), (.22, .0155), (.30, .009), (.55, .0125), (.80, .008), (1, 0)], (.26, .55)), around(8), [0, .22, .30, .55, .80, 1], (around(4), [0, .3, 1]), (48, 26), BRASS, closed=True, detail=(200, 300)),
], hides=(WOOD, HIDE))
