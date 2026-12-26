"""A gnarled staff, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/staff.py -- assets/models/staff.json

A crooked stick with knots, a shoe and collar of metal, a grip bound in leather, and
a head of twisted roots that curls over like a fern around a ball of metal. The picture
of the stick repeats along it. Y runs up it from the hand.
Depends on: kit.py, rods.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth
from rods import around, grain, lathe, line, rod, wound

WOOD, BAND, HIDE = 0, 1, 2
MATERIALS = [('wood', 0, 0.7), ('band', 1, 0.38), ('hide', 0, 0.8)]
COPIES = 3
PATH = [(.004, -.98, 0), (-.006, -.5, .004), (0, 0, 0), (.006, .36, -.004), (0, .6, 0)]
HAND = 0.98 / 1.58                                    # where along it the hand is

def stick_size(s, a, fine):
    r = 0.0135 + 0.005 * s + 0.0012 * np.sin(s * 31)
    r = r - 0.0022 * smooth(0.14, 0.09, np.abs(s - HAND))                                # slimmer beneath the leather
    turn = np.cos(2 * np.pi * a - s * 40)
    for q in (0.17, 0.335, 0.42, 0.80, 0.90): r = r + 0.0042 * line(s - q, 0.012) * (0.55 + 0.45 * turn)   # knots
    if fine:
        q = s * COPIES
        r = r + grain(a, q, 2, 0.0007)
        for k, b in ((0.22, 0.3), (0.55, 0.75), (0.83, 0.15)):                           # eyes where twigs were
            d = np.hypot((q % 1 - k) * 0.527, ((a - b + 0.5) % 1 - 0.5) * 0.10)
            r = r + 0.0016 * line(d - 0.0085, 0.0030) - 0.0018 * line(d, 0.0045)
    return r, r
stick = rod(PATH, stick_size, lying=True)
def stick_shade(u, v):
    q = u * COPIES % 1
    d = np.min([np.hypot((q - k) * 0.527, ((v - b + 0.5) % 1 - 0.5) * 0.10) for k, b in ((0.22, 0.3), (0.55, 0.75), (0.83, 0.15))], 0)
    swing = 0.9 * np.sin(2 * np.pi * (q * 2 + 0.1)) + 0.6 * np.sin(2 * np.pi * (q * 4 + 0.4))
    return 0.08 * np.sin(2 * np.pi * v * 7 + swing) + 0.16 * line(d, 0.005) + 0.03

# --- The head: three roots twisted together, that thin out towards the curl. ---
def head_size(s, a, fine):
    r = (0.0200 - 0.0095 * s) * np.sqrt(np.clip(1 - np.clip((s - 0.955) / 0.045, 0, 1) ** 2, 0, 1))
    if fine:
        r = r * (0.93 + 0.17 * np.abs(np.sin(np.pi * (a * 3 + s * 4.2))) ** 0.55) + 0.0005 * np.sin(2 * np.pi * (a * 15 + s * 21))
    return r, r
head = rod([(0, .58, 0), (0, .70, .012), (0, .785, .055), (0, .775, .115), (0, .718, .126), (0, .692, .100), (0, .714, .070)], head_size)
def head_shade(u, v): return 0.07 * np.sin(2 * np.pi * (u * 15 + v * 21)) - 0.10 * smooth(0.75, 1, v) + 0.03

shoe = lathe(-1.000, -0.900, [(0, 0), (.03, .008), (.12, .0125), (.30, .0165), (.80, .0170), (.86, .0190), (.97, .0190), (1, .0150)])(
    lambda u, v: 0.0012 * line(v - .30, .025) - 0.0012 * line(v - .80, .02) + 0.0022 * np.sqrt(np.clip(1 - ((np.abs(u * 2 % 1 - .5) * .053) ** 2 + ((v - .58) * .1) ** 2) / .0042 ** 2, 0, 1)))
collar = lathe(0.560, 0.622, [(0, .0185), (.05, .0225), (.20, .0225), (.28, .0208), (.72, .0208), (.80, .0232), (.95, .0232), (1, .0185)])(
    lambda u, v: 0.0014 * (np.abs((v - .5) * 4.6) + np.abs((u * 6 % 1 - .5) * 2.2) < 0.95) - 0.0010 * line(np.abs(v - .5) - .375, .02))
def grip(u, v, fine):
    y = -0.115 + 0.215 * v
    r = np.where(np.abs(v - 0.5) > 0.492, 0.0150, 0.0168)
    if fine:
        r = 0.0163 + wound(u, v, 13, 0.0011) + 0.0022 * np.exp(-((np.abs(v - 0.5) - 0.465) / 0.020) ** 4)
    else: r = r + 0.0012 * (np.abs(np.abs(v - 0.5) - 0.465) < 0.028)
    a, x = 2 * np.pi * u, 0.002 * np.minimum(y, 0) / 0.115
    return np.stack([np.sin(a) * r + x * 0.6, y, np.cos(a) * r], -1)
def grip_zone(u, v): return np.where(np.abs(np.abs(v - 0.5) - 0.465) < 0.024, BAND, HIDE)
def ball(u, v, fine):
    t, a = (v - 0.5) * np.pi, 2 * np.pi * u
    r = 0.0185
    if fine: r = r - 0.0014 * line(np.abs(v - 0.5) - 0.12, 0.02) + 0.0012 * (np.abs(np.sin(a * 4)) - 0.5) * (np.abs(v - 0.5) > 0.16) - 0.0012 * line(v - 0.5, 0.012)
    return np.stack([np.sin(a) * np.cos(t) * r, 0.731 + np.sin(t) * r * 1.08, 0.072 + np.cos(a) * np.cos(t) * r], -1)

kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.66, 0.58, 0.48], [
    Solid('stick', stick, sorted({0, .06, .17, .25, 1 / 3, .42, .5, .57, 2 / 3, .72, .80, .90, 1}), around(6), ([0, 1 / 3, 2 / 3, 1], around(3)), (236, 50), WOOD, stick_shade, copies=COPIES, closed=True, alone=True, detail=(2401, 120)),
    Solid('head', head, around(7), [0, .16, .28, .38, .47, .56, .65, .74, .83, .92, .97, 1], (around(4), [0, .28, .45, .6, .75, 1]), (62, 190), WOOD, head_shade, closed=True, detail=(240, 900)),
    Solid('shoe', shoe, around(8), [0, .12, .30, .80, .86, 1], (around(4), [0, .3, 1]), (54, 58), BAND, closed=True, sharp=50, detail=(240, 300)),
    Solid('collar', collar, around(8), [0, .05, .24, .76, .95, 1], (around(4), [0, .1, 1]), (66, 40), BAND, closed=True, detail=(300, 240)),
    Solid('grip', grip, around(8), [0, .01, .5, .99, 1], (around(4), [0, 1]), (60, 130), grip_zone, closed=True, detail=(200, 700)),
    Solid('ball', ball, around(8), around(6), (around(4), around(3)), (56, 34), BAND, closed=True, detail=(240, 160)),
], hides=(WOOD, HIDE), seed=13)
