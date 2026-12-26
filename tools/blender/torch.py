"""An unlit torch, made for Worldly in Blender 5.3. The game adds the flame.

    blender -b --factory-startup --python tools/blender/torch.py -- assets/models/torch.json

A rough branch with knots and scraps of bark, and rags soaked in pitch, wound round its
end, tied crosswise with cord above an iron collar, and charred at the top. Y runs up
it from the hand.
Depends on: kit.py, rods.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth
from rods import around, grain, lathe, line

WOOD, IRON, RAG, CORD = 0, 1, 2, 3
MATERIALS = [('wood', 0, 0.75), ('iron', 1, 0.45), ('rag', 0, 0.9), ('cord', 0, 0.8)]

LOW, LONG = -0.160, 0.370
KNOTS = [(0.10, 0.2), (0.24, 0.7), (0.74, 0.45), (0.86, 0.9)]   # clear of the hand
def bark(u, v): return smooth(0.1, 0.25, np.sin(2 * np.pi * (u * 2 + v * 1.4)) * np.sin(2 * np.pi * (v * 2.6 + 0.15) + np.sin(u * 2 * np.pi) * 1.2) - 0.25)
def haft(u, v, fine):
    a = 2 * np.pi * u
    r = 0.0150 + 0.0008 * np.sin(v * 19)
    r = r * np.sqrt(np.clip(1 - np.clip((0.03 - v) / 0.03, 0, 1) ** 2 * 0.5, 0, 1)) * (v > 0)
    for q, b in KNOTS: r = r + 0.0040 * line(v - q, 0.030) * np.clip(np.cos(a - 2 * np.pi * b), 0, 1) ** 2
    if fine:
        r = r + grain(u, v, 2, 0.0006) + 0.0011 * bark(u, v)
        for q, b in KNOTS:
            d = np.hypot((v - q) * LONG, ((u - b + 0.5) % 1 - 0.5) * 0.094)
            r = r - 0.0026 * line(d, 0.0045)
    lean = 0.004 * np.sin(np.pi * 1.6 * (v - 0.44)) * smooth(0.12, 0.3, np.abs(v - 0.44))   # crooked, but true at the hand
    return np.stack([np.sin(a) * r + lean, LOW + LONG * v, np.cos(a) * r], -1)
def haft_shade(u, v):
    d = np.min([np.hypot((v - q) * LONG, ((u - b + 0.5) % 1 - 0.5) * 0.094) for q, b in KNOTS], 0)
    return 0.17 * bark(u, v) + 0.18 * line(d, 0.005) + 0.07 * np.sin(2 * np.pi * u * 7 + 2 * np.sin(v * 13)) + 0.20 * smooth(0.86, 1, v) - 0.10 * (v < 0.02)

# --- The rags. ---
TURNS = 5
def ties(u, v):
    """How far it is to the nearest cord: two that cross on their way round, and one round the foot."""
    p, q = (u * 3 + v * 2.2) % 1, (u * 3 - v * 2.2 + 0.2) % 1
    cross = np.minimum(np.minimum(p, 1 - p), np.minimum(q, 1 - q)) / 3 * 0.23
    return np.where((v > .12) & (v < .84), cross * 0.8, 1)
def head(u, v, fine):
    a = 2 * np.pi * u
    r = np.interp(v, [0, .06, .22, .42, .62, .80, .90, 1], [.018, .026, .036, .0415, .0405, .035, .027, 0])
    y = 0.196 + np.interp(v, [0, .90, 1], [0, .113, .119])
    if fine:
        lap = (v * TURNS + u) % 1                     # each turn of the rag lies over the one below
        r = r + (0.0032 * lap ** 1.5 - 0.0012 + 0.0007 * np.sin(2 * np.pi * (u * 9 + v * 11))) * smooth(1, .85, v) * smooth(0, .05, v)
        r = r + 0.0026 * np.sqrt(np.clip(1 - (ties(u, v) / 0.0032) ** 2, 0, 1))
        y = y + 0.004 * np.sin(2 * np.pi * u * 4) * smooth(.75, .9, v) * (1 - v) * 8
    return np.stack([np.sin(a) * r, y, np.cos(a) * r], -1)
def head_zone(u, v): return np.where(ties(u, v) < 0.0031, CORD, RAG)
def head_shade(u, v):
    lap = (v * TURNS + u) % 1
    weave = ((np.floor(u * 128) + np.floor(v * 72)) % 2) * 0.05
    return 0.16 * (lap < 0.12) + weave - 0.05 + 0.34 * smooth(.62, .92, v + 0.05 * np.sin(2 * np.pi * u * 5)) - 0.07 * np.sin(2 * np.pi * (u * 2 + v))
collar = lathe(0.184, 0.214, [(0, .0165), (.08, .0235), (.30, .0220), (.72, .0265), (.94, .0300), (1, .0260)])(
    lambda u, v: 0.0012 * line(np.abs(v - .5) - .36, .05) + 0.0024 * np.sqrt(np.clip(1 - ((np.abs(u * 4 % 1 - .5) * .036) ** 2 + ((v - .5) * .030) ** 2) / .0044 ** 2, 0, 1)))

kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.66, 0.52, 0.58, 0.62], [
    Solid('haft', haft, around(8), [0, .001, .035, .10, .17, .24, .32, .64, .74, .80, .86, 1], (around(4), [0, .01, .5, 1]), (60, 220), WOOD, haft_shade, closed=True, detail=(240, 1100)),
    Solid('head', head, around(12), [0, .06, .22, .42, .62, .80, .90, 1], (around(6), [0, .22, .7, 1]), (128, 76), head_zone, head_shade, closed=True, detail=(700, 500)),
    Solid('collar', collar, around(12), [0, .08, .30, .94, 1], (around(6), [0, 1]), (84, 20), IRON, closed=True, detail=(400, 160)),
], hides=(WOOD, RAG), seed=19)
