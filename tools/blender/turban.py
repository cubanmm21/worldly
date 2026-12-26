"""A turban, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/turban.py -- assets/models/turban.json

Four rolls of pleated linen wound over a ribbed cap, each tilted its own way, with a
woven stripe, and a jewel in front. In the space of the head, in metres. Its loose end
is made by the game, since it swings (src/ui/stage/figure/pieces/headwear.ts).
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

LINEN, CAP, GOLD, GEM = 0, 1, 2, 3
line = lambda d, w: np.exp(-(d / w) ** 2)
# Height, radius, thickness, tilt back, and lean to the side of each roll.
ROLLS = [(1.640, .148, .034, .10, .16), (1.668, .142, .036, .16, -.24), (1.700, .130, .036, .05, .24), (1.738, .106, .034, .14, -.14)]
PLEATS = 4

def pleat(u, v, k):
    """Where a point lies in its pleat, 0 to 1. Pleats run along the roll, and slowly around it."""
    wander = 0.10 * np.sin(u * 4 * np.pi + k * 1.7) + 0.05 * np.sin(u * 12 * np.pi + k)
    return (v * PLEATS + (1 if k % 2 else -1) * 2 * u + wander) % 1
def roll(k):
    y0, radius, thick, back, lean = ROLLS[k]
    def fn(u, v, fine):
        a, t = (u - 0.5) * 2 * np.pi, (v - 0.5) * np.pi
        r = np.full_like(u, thick)
        if fine:
            p = pleat(u, v, k)
            r = r + 0.0042 * (p ** 0.8 - 0.55) * (1 - smooth(0.86, 1.0, p)) - 0.0018 * smooth(0.86, 1.0, p)
            r = r + 0.0016 * np.sin(u * 2 * np.pi * 8 + v * 5) * np.sin(v * 9 + k)
        out = np.cos(t) * r
        front = smooth(-0.35, 0.35, np.cos(a))
        x, y, z = np.sin(a) * (radius + out - 0.010), np.sin(t) * r * 1.02, np.cos(a) * (radius + out + 0.004 - 0.010 * front)
        # Tilted back about X, then to the side about Z, as a wearer winds it.
        y, z = y * np.cos(back) + z * np.sin(back), z * np.cos(back) - y * np.sin(back)
        x, y = x * np.cos(lean) - y * np.sin(lean), x * np.sin(lean) + y * np.cos(lean)
        return np.stack([x, y + y0, z - 0.006], -1)
    # The woven border of the cloth shows along one pleat.
    stripe = lambda u, v: (np.abs(pleat(u, v, k) - 0.66) < 0.13) & (np.abs(v - (0.32 if k % 2 else 0.62)) < 0.13)
    def shade(u, v):
        p = pleat(u, v, k)
        return 0.06 * smooth(0.80, 1.0, p) - 0.06 * line(p - 0.74, 0.10) + 0.05 * np.sin(u * 4 * np.pi * 3 + v * 11 + k)
    return Solid(f'roll{k + 1}', fn, np.linspace(0, 1, 15), [0, .20, .50, .80, 1], (np.linspace(0, 1, 9), [0, .5, 1]), (332, 40), lambda u, v: np.where(stripe(u, v), CAP, LINEN), shade, detail=(1400, 260))

DOME = [(1.652, .146, .144, .156), (1.715, .120, .120, .130), (1.770, .100, .100, .108), (1.808, .072, .072, .078), (1.834, .042, .042, .046), (1.850, .012, .012, .012), (1.852, 0, 0, 0)]
def dome(u, v, fine):
    a = (u - 0.5) * 2 * np.pi; t = np.linspace(0, 1, len(DOME))
    y, x, f, b = (np.interp(v, t, np.array(DOME)[:, i]) for i in range(4))
    rib = np.abs((u * 12) % 1 - 0.5) * 2                # 1 on the seams
    k = 1 + (0.030 * np.sqrt(np.clip(1 - rib ** 2, 0, 1)) - 0.02 - 0.012 * (np.abs((v * 14) % 1 - 0.5) < 0.09) if fine else 0)
    return np.stack([np.sin(a) * x * k, y + 0 * a, np.cos(a) * (b + (f - b) * smooth(-0.35, 0.35, np.cos(a))) * k - 0.002], -1)

JX, JY, JZ = 0.021, 0.027, 0.190
def jewel(u, v, fine):
    a = (u - 0.5) * 2 * np.pi; r = 1 - v
    z = 0.0125 * np.sqrt(np.clip(1 - r ** 2.6, 0, 1)) - 0.004
    if fine:
        z = z + 0.0026 * np.abs(np.sin(a * 8)) ** 0.7 * line(r - 0.80, 0.12)                    # beads around the stone
        z = np.where(r < 0.52, z + 0.0030 - 0.0018 * smooth(0.30, 0.50, r) * np.abs(np.cos(a * 3)), z - 0.0016 * line(r - 0.58, 0.05))
    return np.stack([np.sin(a) * r * JX, 1.700 - np.cos(a) * r * JY, JZ + z - 0.010 * (r > 1 - 1e-6)], -1)
def jewel_shade(u, v):
    a, r = (u - 0.5) * 2 * np.pi, 1 - v
    x, y = np.sin(a) * r, -np.cos(a) * r
    return -0.40 * (np.hypot(x + 0.16, y - 0.20) < 0.12) - 0.18 * ((np.hypot(x - 0.14, y + 0.22) < 0.16)) + 0.06 * (r < 0.52)

around = lambda n: np.linspace(0, 1, n + 1)
kit.make(sys.argv[sys.argv.index('--') + 1], [('linen', 0, 0.92), ('cap', 0, 0.86), ('gold', 1, 0.34), ('gem', 0.6, 0.16)], [0.66, 0.52, 0.58, 0.46], [
    *[roll(k) for k in range(4)],
    Solid('dome', dome, around(12), [0, .34, .5, .67, .84, 1], (around(6), [0, .5, 1]), (260, 76), CAP, detail=(900, 300)),
    Solid('jewel', jewel, around(10), [0, .10, .45, 1], (around(5), [0, 1]), (64, 18), lambda u, v: np.where(1 - v < 0.52, GEM, GOLD), jewel_shade, detail=(500, 120)),
], hides=(LINEN,), seed=3)
