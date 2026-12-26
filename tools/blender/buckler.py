"""A buckler, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/buckler.py -- assets/models/buckler.json

A small round shield of beaten steel: a rolled rim, a gilt band and a ring of
rivets, shallow flutes, a riveted boss, and behind it a bar for the fist, wound in
leather. X across, Y up, Z out from the hand.
Depends on: kit.py, rods.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth
from rods import around, line, rod, wound

STEEL, BRASS, HIDE = 0, 1, 2
MATERIALS = [('steel', 1, 0.33), ('brass', 1, 0.36), ('hide', 0, 0.8)]
R, MIDDLE = 0.158, 0.076                              # to the rolled rim, and how far the middle is from the hand: room for a fist in a gauntlet
dish = lambda r: MIDDLE - 0.012 * (r / R) ** 2
QUARTERS, STUDS, BOLTS = 4, 16, 8

def disc(u, r, z, behind=False):
    a = 2 * np.pi * u * (-1 if behind else 1)
    return np.stack([np.sin(a) * r, np.cos(a) * r, z], -1)
def stud(u, r, many, at, big):
    """How far a ring of round heads stands out."""
    turn = (np.abs((u * many) % 1 - 0.5)) / many * 2 * np.pi * at
    return np.sqrt(np.clip(1 - (turn ** 2 + (r - at) ** 2) / big ** 2, 0, 1)) * big * 0.7

# --- The plate, from under the boss outwards, and around the rolled rim. ---
ROLL = 0.0062
FLAT = 0.80                                           # how much of the picture is the plate; the rest is the rim
def plate_at(v):
    t = np.clip((v - FLAT) / (1 - FLAT), 0, 1)
    turn = np.pi * (0.92 - 1.35 * t)                  # from inside the roll, over it, and behind
    r = np.where(v < FLAT, 0.050 + (R - 0.052) * v / FLAT * (R - 0.0545) / (R - 0.052), R + np.cos(turn) * ROLL)
    z = np.where(v < FLAT, dish(r), dish(R) + np.sin(turn) * ROLL)
    return r, z
band = lambda r: smooth(.122, .124, r) * smooth(.146, .144, r)
CUTS = [(0.60, .104, -0.8, .019)]
def cut(u, r):
    """Marks of blades, in one quarter."""
    q, d = u * QUARTERS % 1, 0
    for cu, cr, turn, long in CUTS:
        x, y = (q - cu) / QUARTERS * 2 * np.pi * r, r - cr
        d = np.maximum(d, line(-x * np.sin(turn) + y * np.cos(turn), 0.0012) * smooth(long, long * 0.4, np.abs(x * np.cos(turn) + y * np.sin(turn))))
    return d
def plate(u, v, fine):
    r, z = plate_at(v)
    if fine:
        inside = v < FLAT
        flute = np.abs(np.sin(np.pi * u * 24)) ** 0.7 - 0.6
        z = z + inside * (0.0022 * flute * smooth(.080, .090, r) * smooth(.120, .110, r) + 0.0016 * band(r)
                          + 0.0014 * line(r - .1195, .0016) + 0.0014 * line(r - .1485, .0016) - 0.0018 * cut(u, r))
        z = z + inside * stud(u, r, STUDS, .134, .0052)
        r = r + ~inside * 0.0012 * np.sign(np.cos(np.pi * (0.92 - 1.35 * (v - FLAT) / (1 - FLAT)))) * np.sin(2 * np.pi * (u * 60 + (v - FLAT) * 6)) * 0.35
    return disc(u, r, z)
def plate_zone(u, v):
    r, _ = plate_at(v)
    return np.where((v < FLAT) & (band(r) > 0.5) & (stud(u, r, STUDS, .134, .0052) <= 0), BRASS, STEEL)
def plate_shade(u, v):
    r, _ = plate_at(v)
    beaten = np.sin(u * 2 * np.pi * 20 + np.sin(r * 160) * 2) * np.sin(r * 330 + np.sin(u * 2 * np.pi * 12) * 2)
    return 0.04 * beaten * (r < .121) + 0.12 * smooth(.088, .076, r) + 0.09 * smooth(.108, .121, r) * (r < .1215) - 0.12 * cut(u, r) - 0.10 * (v > FLAT + .04) * (v < .95)

# --- The boss. ---
def boss_at(v):
    """From its button down the dome to the flange."""
    r = np.interp(v, [0, .06, .10, .16, .30, .46, .60, .70, .76, .95, 1], [0, .008, .0105, .0095, .030, .046, .054, .0575, .061, .080, .081])
    z = np.interp(v, [0, .06, .10, .16, .30, .46, .60, .70, .76, .95, 1], [.064, .063, .059, .051, .046, .034, .018, .006, .0045, .0040, 0])
    return r, dish(r) + z
def boss(u, v, fine):
    r, z = boss_at(v)
    if fine:
        z = z + stud(u, r, BOLTS, .0705, .0058) + 0.0014 * line(r - .0775, .0014)
        ridge = np.abs(np.sin(np.pi * u * BOLTS)) ** 0.5 - 0.7
        swell = smooth(.014, .026, r) * smooth(.056, .046, r)
        r, z = r + 0.0016 * ridge * swell, z + 0.0016 * ridge * swell
    return disc(u, r, z)
def boss_zone(u, v):
    r, _ = boss_at(v)
    return np.where((stud(u, r, BOLTS, .0705, .0058) > 0) | (v < .125), BRASS, STEEL)
def boss_shade(u, v): return 0.16 * line(v - .73, .025) + 0.12 * line(v - .15, .02)

def back(u, v, fine):
    r = R * 0.985 * v
    z = dish(r) - 0.0035
    if fine:
        z = z - stud(u, r, STUDS, .134, .0042) - stud(u, r, BOLTS, .0705, .0046)
        z = z + 0.0005 * np.sin(u * 2 * np.pi * 8 + r * 40) * np.sin(r * 130) * smooth(.01, .05, r) - 0.0012 * line(r - .150, .0018)
    return disc(u, r, z, True)
def back_zone(u, v): return np.where(stud(u, R * 0.985 * v, BOLTS, .0705, .0046) > 0, BRASS, STEEL)
def back_shade(u, v): return 0.02 + 0.05 * (1 - v)

# --- The bar: it leaves the plate above and below the fist. ---
def bar(s, a, fine):
    e = np.abs(s - 0.5) * 2
    foot = smooth(0.80, 0.98, e)
    x, z = 0.0125 + 0.0065 * foot, 0.0125 - 0.0085 * foot
    if fine:
        k = wound(a, s, 26, 0.0010) * (e < 0.60) + 0.0016 * line(e - 0.62, 0.020)
        x, z = x + k, z + k
    return x, z
END = dish(.108) - 0.004
grip = rod([(0, -.112, END), (0, -.092, END - .010), (0, -.064, .012), (0, -.030, 0), (0, 0, -.001), (0, .030, 0), (0, .064, .012), (0, .092, END - .010), (0, .112, END)], bar)
def grip_zone(u, v):
    e = np.abs(v - 0.5) * 2
    return np.where(e < 0.60, HIDE, np.where(e < 0.645, BRASS, STEEL))

kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.58, 0.57, 0.44], [
    Solid('plate', plate, around(24), [0, FLAT, FLAT + .05, .90, 1], (around(12), [0, FLAT, 1]), (190, 112), plate_zone, plate_shade, copies=QUARTERS, alone=True, detail=(QUARTERS * 480, 520)),
    Solid('boss', boss, around(16), [0, .10, .16, .30, .46, .60, .72, .95, 1], (around(8), [0, .16, .46, .72, 1]), (112, 88), boss_zone, boss_shade, copies=2, detail=(960, 500)),
    Solid('back', back, around(24), [0, .5, 1], (around(12), [0, 1]), (110, 70), back_zone, back_shade, copies=QUARTERS, alone=True, detail=(960, 400)),
    Solid('grip', grip, around(6), [0, .07, .17, .28, .5, .72, .83, .93, 1], (around(4), [0, .2, .8, 1]), (48, 170), grip_zone, closed=True, detail=(160, 800)),
], hides=(HIDE,), seed=3)
