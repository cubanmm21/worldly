"""A spear, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/spear.py -- assets/models/spear.json

A leaf-shaped blade with a midrib on a riveted socket, a tassel of ribbons tied below
it, a haft of ash bound in leather at the hand, and an iron butt. The picture of the
haft repeats along it. Y runs up it from the hand, and the blade is widest along Z.
Depends on: kit.py, rods.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth
from rods import around, grain, lathe, line, rod, wound

WOOD, STEEL, RIBBON, HIDE = 0, 1, 2, 3
MATERIALS = [('wood', 0, 0.65), ('steel', 1, 0.32), ('ribbon', 0, 0.85), ('hide', 0, 0.8)]
COPIES = 4

def haft_size(s, a, fine):
    r = 0.0143 - 0.0010 * smooth(0.085, 0.06, np.abs(s - 0.532)) + 0 * a
    if fine: r = r + grain(a, s * COPIES, 1, 0.0005)
    return r, r
haft = rod([(0, -.96, 0), (0, -.36, 0), (0, .24, 0), (0, .84, 0)], haft_size, lying=True)
def haft_shade(u, v):
    q = u * COPIES % 1
    swing = 0.9 * np.sin(2 * np.pi * (q + 0.1)) + 0.6 * np.sin(2 * np.pi * (q * 3 + 0.4))
    return 0.08 * np.sin(2 * np.pi * v * 7 + swing) + 0.02

LOW, LONG = 0.872, 0.250
def leaf(v):
    """Half the width of the blade: narrow at the socket, widest a third of the way up, and a long point."""
    return np.interp(v, np.linspace(0, 1, 11), [.0115, .0165, .034, .0465, .0495, .0465, .0400, .0315, .0220, .0115, .0004])
def blade(u, v, fine):
    w = leaf(v)
    if fine:
        w = sum(leaf(np.clip(v + d, 0, 1)) for d in (-.03, 0, .03)) / 3 * (v < .95) + leaf(v) * (v >= .95)
        for p, s, d in [(0.36, 1, .05), (0.58, -1, .07), (0.74, 1, .08)]: w = w * (1 - d * line(v - p, 0.010) * (np.cos(2 * np.pi * u) * s > 0.7))
    side = np.cos(2 * np.pi * u)
    z = np.sign(side) * np.abs(side) ** 0.9
    a = np.abs(z)
    rib = 0.0100 * (1 - 0.72 * v)                     # the midrib runs out of the socket to the point
    prof = np.interp(a, [0, .16, .80, 1], [1, .50, .30, 0])
    if fine:
        round_ = np.sqrt(np.clip(1 - (a / .17) ** 2, 0, 1))
        prof = np.maximum(round_, np.interp(a, [0, .20, .30, .78, .82, 1], [.42, .40, .36, .34, .30, 0]))
    n = np.sin(2 * np.pi * u)
    x = np.where(np.abs(n) < 1e-6, 0, np.sign(n) * rib * prof * np.clip((1 - v) / 0.06, 0.03, 1))
    return np.stack([x, LOW + v * LONG, z * np.maximum(w, 0.0006)], -1)
def blade_shade(u, v):
    a = np.abs(np.cos(2 * np.pi * u)) ** 0.9
    return -(0.30 * (a > 0.80) + 0.10 * (a < 0.12)) + 0.12 * (np.abs(a - 0.22) < 0.05) * (v > 0.1)

side = lambda u: np.abs((u * 2) % 1 - 0.5)
bolt = lambda u, v, at: np.sqrt(np.clip(1 - ((side(u) * 0.058) ** 2 + ((v - at) * 0.13) ** 2) / 0.0042 ** 2, 0, 1))
socket = lathe(0.768, 0.898, [(0, .0165), (.03, .0212), (.13, .0212), (.17, .0192), (.74, .0150), (.78, .0170), (.88, .0170), (.92, .0140), (1, .0105)])(
    lambda u, v: 0.0024 * bolt(u, v, .32) - 0.0011 * line(v - .08, .012) - 0.0010 * line(v - .83, .012) + 0.0007 * np.sin(2 * np.pi * u * 8) * smooth(.18, .30, v) * smooth(.72, .62, v))

# --- The tassel: strips of ribbon under two turns of cord. ---
STRIPS = 14
def fringe(u): return 0.10 * np.abs(np.sin(np.pi * u * 5 + 0.4)) + 0.07 * np.abs(np.sin(np.pi * u * STRIPS))
def tassel(u, v, fine):
    r = np.interp(v, [0, .10, .45, .78, .84, .96, 1], [.040, .0455, .0360, .0215, .0245, .0245, .0150])
    y = 0.668 + 0.118 * v
    if fine:
        cloth = smooth(.80, .70, v)
        r = r * (1 + cloth * (0.13 * np.abs(np.sin(np.pi * u * STRIPS)) ** 0.7 - 0.09 + 0.03 * np.sin(2 * np.pi * (u * 5 + v * 1.3))))
        r = r + 0.0012 * np.abs(np.sin(np.pi * (v - .80) / .10)) * (v > .80) * (v < .98)
        y = y + 0.012 * fringe(u) * smooth(.35, 0, v) * 4
    a = 2 * np.pi * u
    return np.stack([np.sin(a) * r, y, np.cos(a) * r], -1)
def tassel_zone(u, v): return np.where((v > .81) & (v < .985), HIDE, RIBBON)
def tassel_shade(u, v):
    cleft = np.abs(np.sin(np.pi * u * STRIPS)) < 0.28
    return (v < .78) * (0.20 * cleft + 0.10 * np.sin(np.floor(u * STRIPS) * 2.4) + 0.08 * smooth(.3, .78, v))

def under(u, v, fine):                                # closes the tassel from below
    a, r = 2 * np.pi * u, 0.040 + (0.013 - 0.040) * v
    return np.stack([np.sin(a) * r, 0.668 + 0.045 * v ** 0.7, np.cos(a) * r], -1)

def grip(u, v, fine):
    y = -0.115 + 0.230 * v
    r = np.where(np.abs(v - 0.5) > 0.492, 0.0135, 0.0149)
    if fine: r = 0.0143 + wound(u, v, 15, 0.0010) + 0.0018 * np.exp(-((np.abs(v - 0.5) - 0.468) / 0.018) ** 4)
    a = 2 * np.pi * u
    return np.stack([np.sin(a) * r, y + 0 * a, np.cos(a) * r], -1)
def grip_shade(u, v): return -0.12 * (np.abs(np.abs(v - 0.5) - 0.468) < 0.02)

butt = lathe(-1.000, -0.912, [(0, 0), (.06, .0045), (.40, .0125), (.46, .0165), (.86, .0170), (.90, .0185), (.98, .0185), (1, .0140)])(
    lambda u, v: 0.0012 * line(v - .46, .025) - 0.0011 * line(v - .86, .02) + 0.0022 * np.sqrt(np.clip(1 - ((side(u) * .054) ** 2 + ((v - .68) * .088) ** 2) / .0040 ** 2, 0, 1)))

kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.68, 0.62, 0.60, 0.48], [
    Solid('haft', haft, around(4), around(6), ([0, 1], around(3)), (190, 44), WOOD, haft_shade, copies=COPIES, closed=True, alone=True, detail=(1601, 120)),
    Solid('blade', blade, sorted({0, .06, .19, .25, .31, .44, .5, .56, .69, .75, .81, .94, 1}), [0, .1, .2, .3, .4, .5, .7, .9, 1], (around(4), [0, .1, .4, .7, 1]), (72, 150), STEEL, blade_shade, copies=2, closed=True, sharp=38, detail=(240, 600)),
    Solid('socket', socket, around(8), [0, .03, .15, .74, .80, .90, 1], (around(4), [0, .1, 1]), (60, 78), STEEL, closed=True, detail=(240, 500)),
    Solid('tassel', tassel, around(12), [0, .10, .45, .78, .84, .97, 1], (around(6), [0, .1, .78, 1]), (128, 72), tassel_zone, tassel_shade, closed=False, detail=(700, 400)),
    Solid('under', under, around(12), [0, 1], (around(6), [0, 1]), (32, 12), RIBBON, lambda u, v: 0.2 + 0 * u, copies=4, detail=(200, 40)),
    Solid('grip', grip, around(8), [0, .01, .99, 1], (around(4), [0, 1]), (56, 130), HIDE, grip_shade, closed=True, detail=(200, 700)),
    Solid('butt', butt, around(8), [0, .06, .43, .47, .88, 1], (around(4), [0, .45, 1]), (54, 52), STEEL, closed=True, detail=(240, 300)),
], hides=(WOOD, HIDE), seed=17)
