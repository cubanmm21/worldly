"""A rapier with a swept hilt, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/rapier.py -- assets/models/rapier.json

A narrow blade with a short fuller, a cross guard, a knuckle guard, rings beside the
blade and a bar that sweeps from one to the other, a grip wound in wire, and a
faceted pommel. Y runs along it from the hand, Z the way the knuckles point.
Depends on: kit.py, rods.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth
from rods import around, lathe, line, rod

STEEL, BRASS, HIDE = 0, 1, 2
MATERIALS = [('steel', 1, 0.3), ('brass', 1, 0.36), ('hide', 0, 0.8)]

LOW, LONG = 0.058, 0.884
FULLER = 0.34
def blade(u, v, fine):
    tip = np.clip((v - 0.93) / 0.07, 0, 1)
    w = 0.0145 * (1 - 0.62 * v) * (1 - tip ** 1.6)
    side = np.cos(2 * np.pi * u)
    z = np.sign(side) * np.abs(side) ** 0.9
    a = np.abs(z)
    thick = 0.0052 * (1 - 0.5 * v)
    prof = np.where(a < 0.72, 1 - 0.36 * (a / 0.72) ** 1.5, 0.64 * (1 - (a - 0.72) / 0.28))
    block = 1 - smooth(0.06, 0.07, v)                 # the unsharpened stretch inside the rings
    prof = prof * (1 - block) + block * np.where(a < 0.86, 0.90, 0.90 * (1 - (a - 0.86) / 0.14))
    if fine:
        run = smooth(0.075, 0.095, v) * (1 - smooth(FULLER - 0.03, FULLER, v))
        prof = prof - 0.5 * (1 - smooth(0.16, 0.28, a)) * run
        for p, s, d in [(0.36, 1, .10), (0.52, -1, .13), (0.66, 1, .09), (0.80, -1, .10)]:
            w = w * (1 - d * line(v - p, 0.0035) * (z * s > 0.7))
    n = np.sin(2 * np.pi * u)
    x = np.where(np.abs(n) < 1e-6, 0, np.sign(n) * thick * np.clip(prof, 0, None) * np.clip(1 - tip ** 3, 0.02, 1))
    return np.stack([x, LOW + v * LONG, z * np.maximum(w, 0.0006)], -1)
def blade_shade(u, v):
    a = np.abs(np.cos(2 * np.pi * u)) ** 0.9
    run = (v > 0.085) & (v < FULLER)
    return -(0.28 * (a > 0.74) * (v > 0.065) + 0.03) + 0.20 * ((a < 0.22) & run) + 0.10 * (v < 0.065)

# --- The bars of the hilt. ---
def bar(r, bands=(), ends=0.0, flat=1.0):
    """Round bars that swell at `bands`, each with a turned ring beside it, and in a knob at their ends."""
    def size(s, a, fine):
        k = np.full(np.shape(s), float(r))
        if ends:
            e = np.abs(s - 0.5) * 2
            k = k + ends * np.sqrt(np.clip(1 - ((e - 0.94) / 0.055) ** 2, 0, 1))
            k = np.where(e > 0.94, (r + ends) * np.sqrt(np.clip(1 - ((e - 0.94) / 0.06) ** 2, 0, 1)), k)
            if fine: k = k + 0.0014 * line(e - 0.83, 0.014) - 0.0010 * line(e - 0.79, 0.010)
        for q, w in bands:
            k = k + 0.0016 * line(s - q, w)
            if fine: k = k + 0.0011 * line(np.abs(s - q) - w * 1.25, w * 0.22) - 0.0009 * line(s - q, w * 0.20)
        return k * flat, k
    return size
quillons = rod([(0, .053, -.102), (0, .0575, -.05), (0, .057, 0), (0, .0575, .05), (0, .053, .102)], bar(0.0056, [(0.5, 0.06)], ends=0.0034))
knuckle = rod([(0, .057, .032), (0, .042, .058), (0, .010, .0665), (0, -.030, .060), (0, -.062, .034), (0, -.074, .010)], bar(0.0045, [(0.47, 0.045)]))
# Rings around the blade: seen from its point they are ovals, and one half is the other turned about.
ring = rod([(0, .060, .046), (.034, .071, .033), (.050, .076, 0), (.034, .071, -.033), (0, .060, -.046), (-.034, .071, -.033), (-.050, .076, 0), (-.034, .071, .033)],
           bar(0.0043, [(0.25, 0.022), (0.75, 0.022)]), side=(0, 1, 0), loop=True, lying=True)
small = rod([(0, .100, .017), (.023, .107, .013), (.033, .110, 0), (.023, .107, -.013), (0, .100, -.017), (-.023, .107, -.013), (-.033, .110, 0), (-.023, .107, .013)],
            bar(0.0037, [(0.25, 0.03), (0.75, 0.03)]), side=(0, 1, 0), loop=True, lying=True)
arch = rod([(0, .058, .038), (0, .078, .037), (0, .096, .024), (0, .102, 0), (0, .096, -.024), (0, .078, -.037), (0, .058, -.038)], bar(0.0042))
sweep = rod([(.046, .073, .018), (.036, .054, .042), (.017, .034, .058), (0, .024, .0655), (-.017, .034, .058), (-.036, .054, .042), (-.046, .073, .018)], bar(0.0038))

TURNS = 11
def grip(u, v, fine):
    r = 0.0112 + 0.0014 * line(v - 0.55, 0.30)
    if fine:
        r = r + 0.0013 * np.sqrt(np.clip(1 - ((((v * TURNS + u) % 1) - 0.5) / 0.24) ** 2, 0, 1)) * (0.8 + 0.2 * np.sin(2 * np.pi * (u * 22 + v * 60)))
        for q in (0.03, 0.97): r = r + 0.0020 * np.exp(-((v - q) / 0.026) ** 4)
    else: r = r + 0.0008
    a = 2 * np.pi * u
    return np.stack([np.sin(a) * r, -0.062 + 0.114 * v, np.cos(a) * r * 1.08], -1)
def grip_zone(u, v):
    wire = np.abs(((v * TURNS + u) % 1) - 0.5) < 0.23
    return np.where(np.abs(np.abs(v - 0.5) - 0.47) < 0.024, BRASS, np.where(wire, STEEL, HIDE))
def grip_shade(u, v): return 0.05 + 0.10 * (np.sin(2 * np.pi * (u * 22 + v * 60)) < -0.3) * (grip_zone(u, v) == STEEL)

pommel = lathe(-0.100, -0.058, [(0, 0), (.05, .0045), (.16, .0055), (.24, .0105), (.42, .0185), (.60, .0195), (.80, .0145), (.90, .0125), (1, .0125)])(
    lambda u, v: 0.0014 * (np.abs(np.sin(np.pi * u * 8)) - 0.6) * smooth(.24, .36, v) * smooth(.84, .72, v) - 0.0012 * line(v - .51, .022) + 0.001 * line(v - .92, .04))

kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.62, 0.57, 0.42], [
    Solid('blade', blade, around(8), [0, .07, .36, .93, .97, 1], (around(4), [0, .93, 1]), (40, 330), STEEL, blade_shade, copies=2, closed=True, sharp=38, detail=(128, 900)),
    Solid('quillons', quillons, around(6), [0, .025, .075, .16, .40, .5, .60, .84, .925, .975, 1], (around(3), [0, .1, .9, 1]), (26, 150), BRASS, closed=True, detail=(72, 500)),
    Solid('knuckle', knuckle, around(5), [0, .13, .27, .40, .47, .54, .67, .82, 1], (around(3), [0, .25, .5, .8, 1]), (24, 110), BRASS, closed=True, detail=(72, 500)),
    Solid('ring', ring, around(16), around(4), (around(6), around(3)), (92, 22), BRASS, copies=2, closed=True, detail=(801, 72)),
    Solid('small', small, around(10), around(4), (around(4), around(3)), (56, 20), BRASS, copies=2, closed=True, detail=(601, 72)),
    Solid('arch', arch, around(4), [0, .16, .32, .5, .68, .84, 1], (around(3), [0, .3, .7, 1]), (22, 84), BRASS, closed=True, detail=(72, 400)),
    Solid('sweep', sweep, around(4), [0, .17, .34, .5, .66, .83, 1], (around(3), [0, .5, 1]), (20, 96), BRASS, closed=True, detail=(72, 400)),
    Solid('grip', grip, around(8), [0, .3, .7, 1], (around(4), [0, 1]), (60, 96), grip_zone, grip_shade, closed=True, detail=(240, 700)),
    Solid('pommel', pommel, around(8), [0, .16, .24, .42, .60, .80, 1], (around(4), [0, .5, 1]), (60, 34), BRASS, closed=True, detail=(300, 240)),
], hides=(HIDE,), seed=5)
