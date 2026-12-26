"""A bearded axe, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/axe.py -- assets/models/axe.json

A forged head with a knot of brass let into its cheek, a bright edge welded on, and
langets riveted down the haft; an ash haft with a wedge in its end, a grip bound
in crossed leather, and a brass butt. Y runs along it from the hand, Z to the edge.
`head` is the left half; the game mirrors it (`axe` in pieces/weapons.ts).
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

STEEL, WOOD, BRASS, HIDE = 0, 1, 2, 3
MATERIALS = [('steel', 1, 0.32), ('wood', 0, 0.68), ('brass', 1, 0.36), ('hide', 0, 0.8)]
line = lambda d, w: np.exp(-(d / w) ** 2)
def ring(u, y, r, flat=1.0): return np.stack([np.sin(2 * np.pi * u) * r * flat, y + 0 * u, np.cos(2 * np.pi * u) * r], -1)

# The head, from the edge back to the poll: how far across the picture, Z, half thickness, top, and bottom.
HEAD = np.array([(0, .188, 0, .540, .262), (.075, .172, .0032, .529, .272), (.09, .169, .0046, .527, .274), (.36, .113, .0068, .500, .345), (.62, .060, .0098, .484, .398),
                 (.76, .030, .0150, .481, .405), (.82, .018, .0215, .486, .392), (.96, -.020, .0215, .486, .392), (.97, -.029, .0185, .483, .396), (1, -.029, 0, .483, .396)])
CAP = 0.035                                           # the share of the picture that the top and the bottom have
def lay(u, v):
    z, thick, top, low = (np.interp(u, HEAD[:, 0], HEAD[:, k]) for k in range(1, 5))
    t = np.clip((v - CAP) / (1 - 2 * CAP), 0, 1)
    # The edge is a curve, fuller towards its middle.
    z = z + 0.020 * np.sin(np.pi * t) * smooth(0.55, 0, u)
    return z, low + (top - low) * t, thick, t
# The knot: two cords along the edge that cross again and again, with a dot in every eye.
def knot(u, v):
    z, y, _, t = lay(u, v)
    span, turns = (0.13, 0.87), 4
    k = (t - span[0]) / (span[1] - span[0])
    middle = 0.128 + 0.020 * np.sin(np.pi * t) * 0.8
    swing = 0.0150 * np.sin(k * turns * np.pi)
    a, b = np.abs(z - middle - swing), np.abs(z - middle + swing)
    over = np.cos(k * turns * np.pi) > 0
    cord = np.where(over, np.where(a < 0.0046, a, b), np.where(b < 0.0046, b, a))
    inside = (k > 0) & (k < 1)
    eye = np.hypot(z - middle, ((k * turns) % 1 - 0.5) / turns * (span[1] - span[0]) * 0.24)
    return np.where(inside, np.minimum(cord - 0.0030, eye - 0.0034), 0.02)
def rays(u, v):
    """Three lines filed across the neck."""
    z = lay(u, v)[0]
    return np.min([np.abs(z - q) for q in (0.047, 0.055, 0.063)], axis=0)
NICKS = ((.30, .0035), (.57, .0025), (.80, .0040))
def head(u, v, fine):
    z, y, x, t = lay(u, v)
    shut = (v <= 0) | (v >= 1)
    if fine:
        d = knot(u, v)
        x = x + (x > 0.003) * (0.0010 * smooth(0.0006, -0.0008, d) - 0.0012 * line(d - 0.0016, 0.0011) - 0.0014 * line(rays(u, v), 0.0011))
        x = x + 0.0002 * np.sin(z * 210 + y * 90) * np.sin(y * 170 - z * 60) * smooth(0.10, 0.2, u) * (u < 0.95)
        x = x - 0.0012 * line(u - 0.088, 0.006)       # where the hard edge is welded to the cheek
        for q, deep in NICKS: z = z - deep * line(t - q, 0.008) * smooth(0.05, 0, u)
    return np.stack([np.where(shut, 0, np.maximum(x, 0)), y, z], -1)
def head_zone(u, v): return np.where(knot(u, v) < 0, BRASS, STEEL)
def head_shade(u, v):
    z, y, _, t = lay(u, v)
    d = knot(u, v)
    scratch = sum(0.10 * (np.abs(np.sin(z * 34 * k + y * 47 + q)) < 0.02) for k, q in ((1, .4), (-1.3, 2.0)))
    return -0.30 * (u < 0.075) + 0.06 * (u > 0.09) + 0.22 * ((d > 0) & (d < 0.0026)) + 0.16 * (rays(u, v) < 0.0014) + 0.12 * smooth(0.70, 0.80, u) * (u < 0.83) \
        - scratch * (u > 0.09) + 0.07 * np.sin(z * 60) * np.sin(y * 45 + 1)

HAFT = (0.080, 0.522)
side = lambda u: np.abs((u * 2) % 1 - 0.5)            # how far from the middle of the nearest langet, at +X and -X
def langet(u, v):
    y = HAFT[0] + (HAFT[1] - HAFT[0]) * v
    return (side(u) < 0.115 * smooth(0.268, 0.290, y)) & (y < 0.41)
RIVETS = (0.300, 0.335, 0.370)
def rivet(u, v):
    y = HAFT[0] + (HAFT[1] - HAFT[0]) * v
    return np.min([np.hypot(side(u) * 0.095, y - q) for q in RIVETS], axis=0)
def haft(u, v, fine):
    y = HAFT[0] + (HAFT[1] - HAFT[0]) * v
    r = np.interp(v, [0, .5, .96, 1], [.0145, .0145, .0152, 0])
    if fine:
        r = r + 0.0005 * np.sin(u * 2 * np.pi * 8 + np.sin(y * 21) * 2) * (v < 0.96)
        r = r + 0.0016 * langet(u, v) + 0.8 * np.sqrt(np.clip(0.0040 ** 2 - rivet(u, v) ** 2, 0, None))
        r = r + 0.0026 * smooth(0.0085, 0.0070, np.abs(y - 0.232)) - 0.0016 * line(y - 0.232, 0.0018)
    top = HAFT[0] + (HAFT[1] - HAFT[0]) * np.minimum(v, 0.965)
    return ring(u, top, r, 0.94)
def haft_zone(u, v):
    y = HAFT[0] + (HAFT[1] - HAFT[0]) * v
    k = np.where(langet(u, v), STEEL, WOOD)
    k = np.where((np.abs(y - 0.232) < 0.008) | (rivet(u, v) < 0.0040), BRASS, k)
    # The wedge that holds the head shows as a line across the end.
    return np.where((v > 0.965) & (np.abs(np.sin(2 * np.pi * u)) < 0.25), STEEL, k)
def haft_shade(u, v):
    y = HAFT[0] + (HAFT[1] - HAFT[0]) * v
    grain = np.sin(u * 2 * np.pi * 8 + np.sin(y * 21) * 2) + 0.7 * np.sin(u * 2 * np.pi * 17 + np.sin(y * 13 + 1) * 3)
    return 0.07 * grain * (haft_zone(u, v) == WOOD) + 0.20 * smooth(0.018, 0, np.abs(y - 0.388)) + 0.10 * smooth(0.11, 0.08, y)

GRIP = (-0.100, 0.084)
def cross(u, v):
    """Two thongs wound against each other: how high each stands, and which lies on top."""
    y = GRIP[0] + (GRIP[1] - GRIP[0]) * v
    f = y / 0.040
    band = lambda q: np.abs((q + 0.5) % 1 - 0.5) * 0.040
    one, two = band(f + u), band(f - u)
    high = lambda d: smooth(0.0098, 0.0070, d)
    over = np.sin((u * 2) * 2 * np.pi) > 0
    return high(one), high(two), over
def grip(u, v, fine):
    y = GRIP[0] + (GRIP[1] - GRIP[0]) * v
    r = 0.0152 + 0.0008 * line(v - 0.5, 0.3)
    end = np.abs(np.abs(v - 0.5) - 0.468)
    if fine:
        a, b, over = cross(u, v)
        r = r - 0.0012 + 0.0013 * np.maximum(a, b) + 0.0007 * np.where(over, a, b)
        r = r + (end < 0.028) * (0.0024 + 0.0008 * np.abs(np.sin(v * np.pi * 70)))   # bound off with cord
    else: r = r + 0.0018 * (end < 0.033)
    return ring(u, y, r)
def grip_shade(u, v):
    a, b, over = cross(u, v)
    end = np.abs(np.abs(v - 0.5) - 0.468) < 0.028
    return (0.26 * (np.maximum(a, b) < 0.4) + 0.12 * (np.where(over, a, b) < 0.4)) * ~end - 0.10 * end

BUTT = (-0.214, -0.096)
def butt(u, v, fine):
    r = np.interp(v, [0, .07, .16, .30, .34, 1], [0, .0150, .0178, .0168, .0145, .0145])
    if fine:
        r = r + 0.0005 * np.sin(u * 2 * np.pi * 8 + v * 3) * (v > 0.34)
        for q in (.14, .27): r = r - 0.0013 * line(v - q, 0.014)
    return ring(u, BUTT[0] + (BUTT[1] - BUTT[0]) * v, r)
def butt_shade(u, v): return 0.08 * np.sin(u * 2 * np.pi * 8 + v * 3) * (v > 0.34) + 0.20 * line(v - 0.36, 0.03)

around = lambda n: np.linspace(0, 1, n + 1)
kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.68, 0.50, 0.64, 0.46], [
    Solid('head', head, [0, .075, .36, .76, .82, .96, 1], [0, CAP, .27, .5, .73, 1 - CAP, 1], ([0, .09, .82, 1], [0, .5, 1]), (128, 150), head_zone, head_shade, sharp=42, detail=(1000, 1000)),
    Solid('haft', haft, around(6), [0, .96, 1], (around(3), [0, 1 - .04]), (52, 176), haft_zone, haft_shade, closed=True, detail=(240, 1300)),
    Solid('grip', grip, around(7), [0, .065, .935, 1], (around(3), [0, 1]), (56, 92), HIDE, grip_shade, closed=True, detail=(260, 800)),
    Solid('butt', butt, around(6), [0, .07, .16, .30, .34, 1], (around(3), [0, .16, 1]), (48, 50), lambda u, v: np.where(v < 0.33, BRASS, WOOD), butt_shade, closed=True, detail=(200, 400)),
], hides=(WOOD, HIDE))
