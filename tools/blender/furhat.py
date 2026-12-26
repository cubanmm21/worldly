"""The crown of a rider's fur hat, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/furhat.py -- assets/models/furhat.json

Six panels of felt with piped seams and an embroidered cloud on each, under a turned
brass knob. In the space of the head, in metres. The fur around it is made by the game
(src/ui/stage/figure/pieces/headwear.ts).
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

FELT, FUR, GOLD = 0, 1, 2
PANELS = 6
line = lambda d, w: np.exp(-(d / w) ** 2)
CROWN = [(1.640, .150, .150, .162), (1.690, .141, .141, .153), (1.735, .127, .127, .139), (1.775, .102, .103, .112), (1.810, .076, .078, .085), (1.845, .049, .051, .055), (1.872, .027, .028, .029), (1.892, .012, .012, .012)]
def at(u, v):
    a = (u - 0.5) * 2 * np.pi; t = np.linspace(0, 1, len(CROWN))
    y, x, f, b = (np.interp(v, t, np.array(CROWN)[:, i]) for i in range(4))
    q = (u * PANELS) % 1 - 0.5                          # -0.5 to 0.5 across a panel, seams at the ends
    return a, y, x, b + (f - b) * smooth(-0.35, 0.35, np.cos(a)), q
def seam(q, x): return (0.5 - np.abs(q)) * 2 * np.pi * np.maximum(x, 0.01) / PANELS   # metres to the nearest seam
def cloud(q, x, y):
    """Thread in the shape of a cloud: two curls that meet, on a stalk. 1 on the thread."""
    px, py = np.abs(q) * 2 * np.pi * x / PANELS, y - 1.752
    r, t = np.hypot(px - 0.0150, py), np.arctan2(py, px - 0.0150)
    curl = np.abs(r - (0.0112 - 0.0052 * ((t / (2 * np.pi)) % 1))) < 0.0015
    stalk = (np.abs(px - 0.0035 * smooth(0.0, 0.030, py)) < 0.0015) & (py > -0.006) & (py < 0.034)
    drop = np.hypot(px, (py - 0.040) * 0.7) < 0.0040
    line_low = np.abs(y - 1.7225) < 0.0016
    return curl | stalk | drop | line_low
def crown(u, v, fine):
    a, y, x, z, q = at(u, v); d = seam(q, x)
    off = 0.0040 * np.sin(np.pi * np.clip(d / 0.03, 0, 1) / 2) - 0.002
    if fine:
        off = off + 0.0050 * np.sqrt(np.clip(1 - (d / 0.0034) ** 2, 0, 1)) * (1 + 0.12 * np.sin(y * 2 * np.pi / 0.0055)) - 0.0016 * line(d - 0.0050, 0.0014)
        off = off + 0.0017 * cloud(q, x, y) * (1 + 0.2 * np.sin((y + x * q) * 2 * np.pi / 0.0042)) * (d > 0.004)
        off = off + 0.0010 * np.sin(q * 9 + y * 60) * np.sin(y * 47)                              # felt is never quite even
    else: off = off + 0.0010
    k = 1 + off / np.maximum(x, 0.02)
    return np.stack([np.sin(a) * x * k, y, np.cos(a) * z * k], -1)
def crown_zone(u, v):
    _, y, x, _, q = at(u, v); d = seam(q, x)
    return np.where((d < 0.0034) | cloud(q, x, y), GOLD, FELT)
def crown_shade(u, v):
    _, y, x, _, q = at(u, v)
    return 0.16 * smooth(1.725, 1.690, y) - 0.10 * smooth(1.78, 1.87, y) + 0.05 * np.sin(q * 7 + y * 90)

def knob(u, v, fine):
    a = (u - 0.5) * 2 * np.pi
    r = np.interp(v, [0, .10, .18, .26, .34, .50, .66, .80, .90, 1], [.0150, .0165, .0125, .0110, .0170, .0225, .0205, .0120, .0050, 0])
    y = 1.879 + v * 0.050
    if fine: r = r * (1 + 0.05 * np.abs(np.sin(a * 5)) * smooth(0.34, 0.42, v) * smooth(0.86, 0.74, v)) - 0.0008 * line(v - 0.30, 0.02)
    return np.stack([np.sin(a) * r, y, np.cos(a) * r], -1)

around = lambda n: np.linspace(0, 1, n + 1)
kit.make(sys.argv[sys.argv.index('--') + 1], [('felt', 0, 0.92), ('fur', 0, 0.8), ('gold', 1, 0.42)], [0.54, 0.5, 0.60], [
    Solid('crown', crown, around(12), [0, .29, .43, .65, 1], (around(6), [0, .43, 1]), (62, 128), crown_zone, crown_shade, copies=PANELS, detail=(1500, 500)),
    Solid('knob', knob, around(7), [0, .10, .24, .40, .54, .76, 1], (around(4), [0, .5, 1]), (56, 24), GOLD, closed=True, sharp=60, detail=(300, 200)),
], hides=(FELT,), seed=4)
