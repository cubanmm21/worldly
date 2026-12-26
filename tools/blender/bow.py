"""A recurve bow, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/bow.py -- assets/models/bow.json

One wooden limb with bindings of cord and a tip of horn, notched for the string, and
a grip wound in leather. The game puts the limb on twice, the second time turned
about, and makes the string and the arrow itself, because they move. Y runs up the
bow, Z away from the archer.
Depends on: kit.py, rods.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth
from rods import around, grain, line, rod, wound

WOOD, CORD, HIDE, HORN = 0, 1, 2, 3
MATERIALS = [('wood', 0, 0.62), ('cord', 0, 0.75), ('hide', 0, 0.8), ('horn', 0, 0.42)]
BOUND = [(0.105, 0.016), (0.520, 0.022), (0.865, 0.014)]   # where cord is wound round it, and half how far
NOCK = 0.955                                          # where the string sits
TIP = 0.885                                           # where the horn begins

def limb_size(s, a, fine):
    x, z = 0.0165 * (1 - 0.55 * s), 0.0125 * (1 - 0.40 * s)
    end = np.sqrt(np.clip(1 - np.clip((s - 0.975) / 0.025, 0, 1) ** 2, 0, 1))
    sleeve = 0.0012 * smooth(TIP - 0.004, TIP + 0.004, s)
    k = np.ones_like(s)
    if fine:
        c, n = np.abs(np.cos(2 * np.pi * a)), np.abs(np.sin(2 * np.pi * a))
        k = (c ** 2.8 + n ** 2.8) ** (-1 / 2.8)       # flatter than round
        off = grain(a, s, 4, 0.00045) * (s < TIP)
        for at, half in BOUND:
            on = np.abs(s - at) < half
            off = np.where(on, 0.0010 + wound(a, (s - at) / half, 4, 0.0011), off)
        off = off + sleeve - 0.0032 * line(s - NOCK, 0.0050) + 0.0012 * line(s - NOCK + 0.018, 0.006) + 0.0010 * line(s - TIP - 0.006, 0.004)
        return (x * k + off) * end, (z * k + off) * end
    for at, half in BOUND: sleeve = sleeve + 0.0012 * (np.abs(s - at) < half)
    return (x * 1.03 + sleeve) * end, (z * 1.03 + sleeve) * end
limb = rod([(0, -.2, -.02), (0, 0, 0), (0, .2, -.02), (0, .42, -.1), (0, .58, -.125), (0, .62, -.085)], limb_size, skip=1)
def limb_zone(u, v):
    k = np.where(v > TIP, HORN, WOOD)
    for at, half in BOUND: k = np.where(np.abs(v - at) < half, CORD, k)
    return k
def limb_shade(u, v):
    """Pale sapwood on the back of the bow, dark heartwood towards the archer, and dark where hands wear it."""
    wood = limb_zone(u, v) == WOOD
    back = np.sin(2 * np.pi * u)                      # -1 away from the archer
    fibre = np.sin(2 * np.pi * u * 7 + 0.9 * np.sin(2 * np.pi * (v * 4 + 0.1)) + 0.6 * np.sin(2 * np.pi * (v * 6 + 0.4)))
    horn = np.sin(v * 160 + np.sin(2 * np.pi * u) * 2)
    return wood * (0.07 * np.sign(back - 0.15) + 0.06 * fibre + 0.10 * line(v, 0.2)) + (v > TIP) * (0.06 * horn - 0.16 * smooth(0.965, 1, v)) + 0.18 * line(v - NOCK, 0.004)

def grip(u, v, fine):
    y = (v - 0.5) * 2
    r = np.where(np.abs(y) > 0.98, 0.9, 1.0) * (1 + 0.05 * line(y, 0.6))
    x, z = 0.0168 * r, 0.0130 * r
    if fine:
        off = wound(u, v, 11, 0.0011) * (np.abs(y) < 0.90) + 0.0016 * line(np.abs(y) - 0.94, 0.03)
        x, z = x + off, z + off
    else: x, z = x + 0.0007, z + 0.0007
    a = 2 * np.pi * u
    return np.stack([np.sin(a) * x, 0.062 * y, np.cos(a) * z - 0.0030 * y ** 2], -1)
def grip_zone(u, v): return np.where(np.abs(np.abs(v - 0.5) - 0.47) < 0.024, CORD, HIDE)

kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.68, 0.64, 0.48, 0.60], [
    Solid('limb', limb, around(8), [0, .14, .28, .42, .54, .64, .74, .82, TIP - .005, TIP + .005, .91, .935, .96, .985, 1], (around(3), [0, .35, .65, .88, 1]), (48, 330), limb_zone, limb_shade, closed=True, detail=(160, 1400)),
    Solid('grip', grip, around(8), [0, .04, .5, .96, 1], (around(4), [0, 1]), (60, 88), grip_zone, closed=True, detail=(200, 600)),
], hides=(WOOD, HIDE), seed=9)
