"""What the Royal Army carries besides its armour, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/regalia.py -- assets/models/regalia.json

A commander's baton, a close helm that can be worn or carried, a sword in its
scabbard with a plain hilt, and the gilt hilt and mounts of a dress sword. The
baton runs along Y from the hand, the helm is in the space of the head, and the
swords hang down -Y from the belt with Z forward.
Depends on: kit.py, rods.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth
from rods import around, lathe, line, rod

STEEL, TRIM, HIDE = 0, 1, 2
MATERIALS = [('steel', 1, 0.34), ('trim', 1, 0.32), ('hide', 0, 0.62)]

# --- The baton: dark wood with gold at both ends and two rings between. ---
RINGS = (0.275, 0.300, 0.700, 0.725)
STAVE = lathe(-0.125, 0.285, [(0, 0), (.004, .010), (.018, .0165), (.034, .0165), (.040, .0128), (.085, .0132), (.092, .0118), (.5, .0122), (.908, .0118), (.915, .0132), (.955, .0128), (.962, .0170), (.978, .0185), (.994, .011), (1, 0)])
def stave_relief(u, v):
    z = sum(0.0022 * np.exp(-((v - q) / 0.0065) ** 4) for q in RINGS)
    ends = (v < 0.085) | (v > 0.915)
    return z + 0.0009 * np.cos(2 * np.pi * u * 8) * ends * (v > 0.045) * (v < 0.95) - 0.0010 * line(v - 0.045, 0.004) - 0.0010 * line(v - 0.950, 0.004)
def stave_zone(u, v):
    ring = np.min(np.abs(np.stack([v - q for q in RINGS])), 0) < 0.0075
    return np.where((v < 0.090) | (v > 0.910) | ring, TRIM, HIDE)

# --- The close helm. Height, half width, front, back. ---
ROWS = [(1.330, .118, .128, .128), (1.352, .098, .116, .108), (1.385, .104, .134, .112), (1.430, .142, .162, .146), (1.500, .160, .184, .164), (1.545, .164, .196, .172), (1.590, .164, .178, .176),
        (1.640, .160, .162, .175), (1.700, .142, .143, .157), (1.752, .106, .108, .120), (1.785, .058, .060, .068), (1.797, 0, 0, 0)]
HIGH = np.array([r[0] for r in ROWS]); PLACE = np.linspace(0, 1, len(ROWS))
def skin(u, v, off):
    a = (u - 0.5) * 2 * np.pi
    y, x, front, back = (np.interp(v, PLACE, np.array(ROWS)[:, k]) for k in range(4))
    ahead = np.cos(a)
    # The visor comes to a blunt point in the middle.
    z = back + (front - back) * smooth(-0.35, 0.35, ahead)
    beak = 0.016 * np.clip(ahead, 0, 1) ** 8 * line(y - 1.530, 0.055)
    return np.stack([np.sin(a) * (x + off * (x > 0)), y + 0 * a, np.cos(a) * (z + off * (z > 0) + beak)], -1), a, y
visor = lambda a, y: smooth(1.45, 1.40, np.abs(a)) * smooth(1.452, 1.460, y) * smooth(1.640, 1.632, y)
slit = lambda a, y: (np.abs(np.abs(a) - 0.46) < 0.36) * (np.abs(y - 1.578) < 0.0058)
def holes(a, y):
    s = (np.abs(a) - 0.16) / 0.13; t = (y - 1.478) / 0.017
    odd = np.floor(t) % 2 * 0.5
    d = np.hypot(((s + odd) % 1 - 0.5) * 0.13 * 0.19, (t % 1 - 0.5) * 0.017)
    return (d < 0.0036) & (np.abs(a) > 0.16) & (np.abs(a) < 0.86) & (y > 1.478) & (y < 1.546)
comb = lambda a, y: line(np.sin(a) * 0.15, 0.0075) * smooth(1.655, 1.690, y)
def heads(a, off, n, r=0.0044, reach=0.165):
    d = (a / (2 * np.pi) * n) % 1 - 0.5
    return r * 0.8 * np.sqrt(np.clip(1 - ((d / n * 2 * np.pi * reach) ** 2 + off ** 2) / r ** 2, 0, 1))
pivot = lambda a, y: np.hypot((np.abs(a) - 1.50) * 0.164, y - 1.602)
def helm(u, v, fine):
    _, a, y = skin(u, v, 0)
    off = 0.0085 * comb(a, y)
    if fine:
        off = off + 0.0036 * visor(a, y) - 0.0060 * slit(a, y) - 0.0040 * holes(a, y)
        off = off + 0.0016 * line(np.abs(y - 1.578) - 0.0095, 0.0022) * (np.abs(a) < 0.95) + heads(a, y - 1.352, 14)
        off = off + 0.0050 * np.sqrt(np.clip(1 - (pivot(a, y) / 0.0115) ** 2, 0, 1)) + 0.0020 * line(y - 1.337, 0.006)
        for da, y0, r in ((0.95, 1.70, .020), (-1.9, 1.66, .018), (2.7, 1.71, .022), (0.5, 1.51, .012)): off = off - 0.0024 * np.exp(-(((a - da) * 0.15) ** 2 + (y - y0) ** 2) / r ** 2)
    return skin(u, v, off)[0]
def helm_zone(u, v):
    _, a, y = skin(u, v, 0)
    return np.where((y < 1.345) | (pivot(a, y) < 0.0115) | (heads(a, y - 1.352, 14) > 0) | (np.abs(a) < 0.95) & (np.abs(np.abs(y - 1.578) - 0.0095) < 0.0022), TRIM, STEEL)
def helm_shade(u, v):
    _, a, y = skin(u, v, 0)
    edge = np.abs(np.gradient(visor(a, y), axis=0)) + np.abs(np.gradient(visor(a, y), axis=1))
    return 0.75 * slit(a, y) + 0.60 * holes(a, y) + 0.30 * np.clip(edge * 6, 0, 1) - 0.16 * (comb(a, y) > 0.75) + 0.08 * np.sin(a * 3 + y * 40) * np.sin(a * 5 - y * 25) * (y > 1.65)
def lining(u, v, fine):
    """What is seen of the inside from below: a dark bowl a little way up the neck."""
    a = -(u - 0.5) * 2 * np.pi
    r = 0.096 * (1 - v) + 0.0
    return np.stack([np.sin(a) * (r + 0.020 * (1 - v)), 1.332 + 0.10 * v + 0 * a, np.cos(a) * (r + 0.028 * (1 - v))], -1)

# --- A sword in its scabbard. Y 0 is the mouth of the scabbard, and it hangs down. ---
LONG = 0.640
def flat(rows):
    """A flat, two-edged shape along Y: rows of (0 to 1, half thickness, half width)."""
    hs, rx, rz = np.array(rows, float).T
    def shaped(low, high, relief=None):
        def fn(u, v, fine):
            a = 2 * np.pi * u
            x, z = np.interp(v, hs, rx), np.interp(v, hs, rz)
            more = relief(u, v) if fine and relief else 0
            c, s = np.cos(a), np.sin(a)
            return np.stack([np.sign(s) * np.abs(s) ** 0.8 * (x + more), low + (high - low) * v + 0 * a, np.sign(c) * np.abs(c) ** 0.95 * (z + more)], -1)
        return fn
    return shaped
def sheath_relief(rich):
    def relief(u, v):
        m = v * LONG
        z = 0.0018 * smooth(0.082, 0.078, m) + 0.0018 * smooth(LONG - 0.062, LONG - 0.058, m) + 0.0016 * (np.abs(m - LONG * 0.74) < 0.012)
        z = z + 0.0012 * line(np.abs(np.sin(2 * np.pi * u)) - 1, 0.05)               # the ridge down the middle
        if rich:
            z = z + 0.0012 * np.sin(m * 330 + 2.2 * np.sin(2 * np.pi * u * 2)) * ((m < 0.075) | (m > LONG - 0.054))
        return z
    return relief
def sheath_zone(u, v):
    m = v * LONG
    return np.where((m < 0.080) | (m > LONG - 0.060) | (np.abs(m - LONG * 0.74) < 0.012), TRIM, HIDE)
SHEATH = flat([(0, 0, 0), (.004, .004, .008), (.05, .0085, .0165), (.25, .0100, .0220), (.98, .0125, .0275), (1, .0115, .0265)])
def bar(r, ends):
    def size(s, a, fine):
        e = np.abs(s - 0.5) * 2
        k = r + ends * np.sqrt(np.clip(1 - ((e - 0.92) / 0.08) ** 2, 0, 1)) + 0.0020 * line(s - 0.5, 0.10)
        if fine: k = k + 0.0010 * line(e - 0.78, 0.02)
        return k * 1.15, k
    return size
guard = rod([(0, .012, -.092), (0, .021, -.045), (0, .022, 0), (0, .021, .045), (0, .012, .092)], bar(0.0062, 0.0038))
def grip(u, v, fine):
    r = 0.0125 + 0.0018 * line(v - 0.45, 0.30) + (0.0012 * np.abs(np.sin(np.pi * (v * 12 + u))) ** 0.6 if fine else 0.0008)
    a = 2 * np.pi * u
    return np.stack([np.sin(a) * r * 0.9, 0.026 + 0.112 * v, np.cos(a) * r * 1.12], -1)
pommel = lathe(0.134, 0.176, [(0, .010), (.10, .0125), (.22, .0125), (.38, .0215), (.62, .0225), (.84, .0145), (.94, .006), (1, 0)])(lambda u, v: 0.0014 * line(v - 0.5, 0.05) - 0.0012 * line(v - 0.15, 0.03))
# The dress sword: a swept bow over the knuckles, a shell beside the blade, and a crowned pommel.
bow = rod([(0, .020, .050), (0, .046, .073), (0, .090, .074), (0, .128, .050), (0, .146, .016)], lambda s, a, fine: ((0.0050 + 0.0022 * line(s - 0.45, 0.07) + (0.0010 * line(np.abs(s - 0.45) - 0.09, 0.016) if fine else 0)),) * 2)
def shell(u, v, fine):
    a, r = 2 * np.pi * u, v
    lobes = 1 + 0.07 * np.cos(a * 8) * smooth(0.6, 1, v)
    z = 0.006 * (1 - v ** 2) + (0.0016 * np.cos(a * 8) * smooth(0.3, 0.8, v) if fine else 0)
    return np.stack([np.cos(a) * 0.034 * r * lobes, 0.014 + z, -np.sin(a) * 0.050 * r * lobes], -1)
crown = lathe(0.132, 0.186, [(0, .010), (.08, .0130), (.18, .0130), (.30, .0190), (.52, .0235), (.70, .0205), (.80, .0110), (.88, .0095), (.94, .0110), (1, 0)])(
    lambda u, v: 0.0018 * (np.abs(np.sin(np.pi * u * 8)) - 0.6) * smooth(.24, .36, v) * smooth(.80, .68, v) - 0.0012 * line(v - .13, .03))

FULL = np.linspace(0, 1, 21)
shape = [q for q in PLACE]
kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.60, 0.60, 0.44], [
    Solid('baton', STAVE(stave_relief), around(8), [0, .004, .018, .034, .040, .085, .092, .5, .908, .915, .955, .962, .978, .994, 1], (around(5), [0, .02, .98, 1]), (40, 200), stave_zone, closed=True, detail=(160, 900)),
    Solid('helm', helm, np.sort(np.append(FULL, [0.48, 0.52])), shape, (np.linspace(0, 1, 11), [0, PLACE[1], PLACE[3], PLACE[5], PLACE[7], PLACE[9], 1]), (330, 150), helm_zone, helm_shade, detail=(1300, 700)),
    Solid('lining', lining, np.linspace(0, 1, 13), [0, 1], (np.linspace(0, 1, 7), [0, 1]), (40, 8), HIDE, lambda u, v: 0.30 + 0 * u, detail=(60, 10)),
    Solid('sheath', SHEATH(-LONG, 0, lambda u, v: sheath_relief(False)(u, 1 - v)), around(8), [0, .05, .25, .6, .98, 1], (around(4), [0, .3, 1]), (44, 230), lambda u, v: sheath_zone(u, 1 - v), closed=True, sharp=50, detail=(200, 1000)),
    Solid('guard', guard, around(6), [0, .05, .12, .30, .5, .70, .88, .95, 1], (around(3), [0, .5, 1]), (30, 90), STEEL, closed=True, detail=(80, 500)),
    Solid('grip', grip, around(8), [0, .4, 1], (around(4), [0, 1]), (48, 56), HIDE, closed=True, detail=(160, 500)),
    Solid('pommel', pommel, around(8), [0, .22, .38, .62, .84, 1], (around(4), [0, .5, 1]), (56, 26), STEEL, closed=True, detail=(200, 200)),
    Solid('dressSheath', SHEATH(-LONG, 0, lambda u, v: sheath_relief(True)(u, 1 - v)), around(8), [0, .05, .25, .6, .98, 1], (around(4), [0, .3, 1]), (52, 270), lambda u, v: sheath_zone(u, 1 - v), closed=True, sharp=50, detail=(240, 1100)),
    Solid('bow', bow, around(6), [0, .15, .30, .45, .60, .80, 1], (around(3), [0, .3, .6, 1]), (28, 110), TRIM, closed=True, detail=(80, 500)),
    Solid('shell', shell, around(16), [0, .5, 1], (around(8), [0, 1]), (110, 26), TRIM, closed=False, detail=(400, 120)),
    Solid('crown', crown, around(10), [0, .18, .30, .52, .70, .80, .94, 1], (around(5), [0, .5, 1]), (66, 34), TRIM, closed=True, detail=(300, 240)),
], hides=(HIDE,), seed=7, alone=True)
