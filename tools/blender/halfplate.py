"""The Royal Army's officers' half-plate, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/halfplate.py -- assets/models/halfplate.json

A breastplate in three makes (plain with drawn lines, chased with a crest, and one
that has seen service), a back, hoops and layered plates over the hips, a high
collar open at the throat, a shoulder in many layers, a forearm, and an officer's
belt, sun brooch, and pin of rank. Every plate is laid flat, as in plate.py, and
made for the wearer's left; the game mirrors it.
Depends on: kit.py, laid.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import smooth
from laid import Plate, border, make, rivets

STEEL, TRIM, CLOTH, GOLD, HIDE = 0, 1, 2, 3, 4
MATERIALS = [('steel', 1, 0.34), ('trim', 1, 0.38), ('cloth', 0, 0.9), ('gold', 1, 0.3), ('hide', 0, 0.8)]
TORSO, ARM = 0.14, 0.055                              # how far one radian reaches, as in wrap.ts
HALF = np.pi * TORSO
line = lambda d, w: np.exp(-(d / w) ** 2)

def path(points, x, y):
    """How far (x, y) is from a line through some points."""
    best = np.full(np.shape(x), 9.0)
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        dx, dy = bx - ax, by - ay
        t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - t * dx, y - ay - t * dy))
    return best
def bend(a, b, c, n=9):
    """Points on a curve from a to c, drawn towards b."""
    t = np.linspace(0, 1, n)[:, None]
    return [tuple(p) for p in (1 - t) ** 2 * np.array(a) + 2 * t * (1 - t) * np.array(b) + t ** 2 * np.array(c)]

# --- The breast. X is 0 at the front, and grows to the wearer's left. ---
SIDE = 1.52 * TORSO
def breast_top(x):
    neck = 1.262 + 0.026 * smooth(0.02, 0.085, x)
    return neck - 0.150 * smooth(0.098, 0.178, x) ** 0.8
def breast_low(x): return 0.968 - 0.036 * np.exp(-(x / 0.030) ** 1.3)       # drawn down to a point in the middle
swell = lambda x, y: 0.005 + 0.013 * np.exp(-((y - 1.120) / 0.090) ** 2) * np.cos(np.clip(x / SIDE, 0, 1) * np.pi / 2)
keel = lambda x, y: 0.0080 * np.exp(-(x / 0.014) ** 1.4) * smooth(1.250, 1.19, y)
FLANK = bend((0.128, 1.196), (0.060, 1.075), (0.082, 0.962))
CHEST = bend((0.0, 1.190), (0.050, 1.196), (0.116, 1.228))
def inlay(x, y):
    """Two thin lines side by side: down the flank, and in a shallow V over the chest."""
    d = np.minimum(np.abs(path(FLANK, x, y) - 0.0040), np.abs(path(CHEST, x, y) - 0.0040))
    return d < 0.0018
def side_strap(x, y, d): return (np.abs(y - 1.045) < 0.0105) & (d['r'] < 0.036)
def side_buckle(x, y, d):
    a, c = np.abs(d['r'] - 0.024), np.abs(y - 1.045)
    return (a < 0.0100) & (c < 0.0145) & ~((a < 0.0052) & (c < 0.0085)) | (a < 0.0100) & (c < 0.0016)

# The crest: a rising sun over two spreading branches, half of it.
BRANCH = [bend((0.004, 1.088), (0.052, 1.082), (0.060, 1.130)), bend((0.004, 1.100), (0.036, 1.098), (0.040, 1.137)), bend((0.004, 1.075), (0.044, 1.052), (0.074, 1.090))]
CURL = [bend((0.060, 1.130), (0.060, 1.146), (0.049, 1.141)), bend((0.074, 1.090), (0.083, 1.104), (0.071, 1.110))]
SPIKE = [(0.0, 1.018), (0.0, 1.110)]
def crest(x, y):
    """How high the crest stands at a point, 0 where there is none."""
    z = np.zeros_like(x)
    for stem in BRANCH:
        k = path(stem, x, y); z = np.maximum(z, np.sqrt(np.clip(1 - (k / 0.0052) ** 2, 0, 1)))
    for stem in CURL:
        k = path(stem, x, y); z = np.maximum(z, 0.8 * np.sqrt(np.clip(1 - (k / 0.0036) ** 2, 0, 1)))
    taper = 0.0095 * smooth(1.016, 1.075, y)
    z = np.maximum(z, np.sqrt(np.clip(1 - (path(SPIKE, x, y) / np.maximum(taper, 1e-4)) ** 2, 0, 1)) * (y < 1.112))
    r, a = np.hypot(x, y - 1.138), np.arctan2(x, y - 1.138)
    z = np.maximum(z, 1.15 * np.sqrt(np.clip(1 - (r / 0.0135) ** 2, 0, 1)))
    ray = np.abs((a / (np.pi / 7)) % 1 - 0.5) * 2      # 0 in the middle of each ray
    reach = 0.034 - 0.010 * (np.floor(a / (np.pi / 7)) % 2)
    wide = np.clip(1 - (r - 0.016) / (reach - 0.016), 0, 1) * 0.62
    return np.maximum(z, 0.85 * np.clip(1 - ray / np.maximum(wide, 1e-4), 0, 1) ** 0.5 * (r > 0.0165) * (r < reach))

DENTS = [(0.052, 1.150, .020, .0042), (0.140, 1.090, .017, .0040), (0.036, 1.030, .015, .0034), (0.160, 1.010, .020, .0040), (0.095, 1.205, .013, .0030)]
CUTS = [((0.020, 1.166), (0.074, 1.128)), ((0.100, 1.120), (0.128, 1.176)), ((0.062, 1.006), (0.120, 1.030)), ((0.012, 1.098), (0.030, 1.060)), ((0.132, 1.052), (0.172, 1.064)), ((0.044, 1.212), (0.066, 1.226)), ((0.150, 1.120), (0.186, 1.108))]
def breast(name, chased=False, served=False):
    def fine(x, y, d):
        z = 0.0010 * inlay(x, y) - 0.0014 * line(np.minimum(np.abs(path(FLANK, x, y) - 0.0040), np.abs(path(CHEST, x, y) - 0.0040)) - 0.0026, 0.0008)
        z = z - 0.0016 * line(d['t'] - 0.0155, 0.0014) - 0.0014 * line(d['b'] - 0.0125, 0.0013)
        z = z + 0.0024 * side_strap(x, y, d) + 0.0026 * side_buckle(x, y, d)
        if chased: z = z + 0.0050 * crest(x, y)
        if served:
            for px, py, r, deep in DENTS: z = z - deep * np.exp(-((x - px) ** 2 + (y - py) ** 2) / r ** 2)
            for cut in CUTS: z = z - 0.0018 * line(path(cut, x, y), 0.0010)
        return z
    def zone(x, y, d):
        k = np.where(border(d, 't', 0, 0.0145) | border(d, 'b', 0, 0.0115) | inlay(x, y), TRIM, STEEL)
        k = np.where(side_strap(x, y, d), HIDE, k)
        if chased: k = np.where(crest(x, y) > 0.05, GOLD, k)
        return np.where(side_buckle(x, y, d), GOLD, k)
    def shade(x, y, d):
        s = 0 * x
        if chased: s = s + 0.22 * line(path(BRANCH[0], x, y), 0.013) * (crest(x, y) < 0.05)
        if served:                                    # paler where it was hammered out, bright in the cuts
            for px, py, r, _ in DENTS: s = s - 0.10 * line(np.hypot(x - px, y - py) - r, 0.005)
            for cut in CUTS: s = s - 0.34 * line(path(cut, x, y), 0.0012)
            s = s + 0.10 * np.sin(x * 60 + y * 25) * np.sin(y * 70 - x * 20)
        return s
    return Plate(name, lambda v: (0 * v, 0 * v + SIDE), lambda u: (breast_low(u * SIDE), breast_top(u * SIDE)),
                 dict(r=0, t=0.0050, b=0.0040), lambda x, y: swell(x, y) + keel(x, y), 8, 6, fine, zone, shade, far=(4, 4), dense=1.4 if chased else 1)
plates = [breast('breast'), breast('breastChased', chased=True), breast('breastServed', served=True)]

BACK0 = 1.40 * TORSO
def back_top(x):
    a = HALF - x
    return 1.292 - 0.135 * smooth(0.112, 0.200, a) ** 0.8 - 0.012 * np.exp(-(a / 0.05) ** 2)
def back_fine(x, y, d):
    a = HALF - x
    z = -0.0035 * line(a, 0.006) * smooth(1.27, 1.22, y) - 0.0016 * line(d['t'] - 0.0155, 0.0014)
    for q in (0.055, 0.110): z = z - 0.0022 * line(a - q * (0.55 + 1.9 * np.abs(y - 1.05)), 0.0040) * smooth(0.022, 0.036, d['t']) * smooth(0.975, 1.0, y)
    return z
plates.append(Plate('back', lambda v: (0 * v + BACK0, 0 * v + HALF), lambda u: (0 * u + 0.950, back_top(BACK0 + u * (HALF - BACK0))),
    dict(l=0, t=0.0050), lambda x, y: 0.0045 + 0.004 * np.exp(-((y - 1.19) / 0.07) ** 2), 5, 4, back_fine,
    lambda x, y, d: np.where(border(d, 't', 0, 0.0145), TRIM, STEEL), far=(4, 3)))

# --- Hips: a hoop worn twice, and a plate over the thigh that is made of three. ---
hoop_studs = rivets([(x, 0.044) for x in (0.07, 0.19, 0.31, 0.41)], 0.0040)
plates.append(Plate('hoop', lambda v: (0 * v, 0 * v + HALF), lambda u: (-0.012 * np.exp(-(u * HALF / 0.026) ** 2), 0 * u + 0.056),
    dict(b=0.0042), lambda x, y: 0.0058 * smooth(0.055, 0.0, y), 8, 1,
    lambda x, y, d: hoop_studs(x, y) - 0.0014 * line(d['b'] - 0.0105, 0.0013), lambda x, y, d: np.where(border(d, 'b', 0, 0.0095), TRIM, np.where(hoop_studs(x, y) > 0, GOLD, STEEL)),
    lambda x, y, d: 0.7 * smooth(0.043, 0.056, y), far=(6, 1)))
LAPS = (-0.062, -0.122)
tw = lambda v: 0.062 + 0.010 * (1 - v)
strapped = lambda x, y: (np.abs(np.abs(x) - 0.034) < 0.0085) & (y > -0.026)
buckled = lambda x, y: (np.abs(np.abs(x) - 0.034) < 0.0125) & (np.abs(y + 0.018) < 0.0085) & ~((np.abs(np.abs(x) - 0.034) < 0.0070) & (np.abs(y + 0.018) < 0.0040))
tasset_studs = rivets([(s * 0.052, q) for s in (-1, 1) for q in (-0.074, -0.134)], 0.0040)
def tasset_fine(x, y, d):
    z = np.zeros_like(x)
    for q in LAPS: z = z + 0.0036 * smooth(q - 0.0035, q, y) * smooth(q + 0.030, q, y)      # each lies over the next
    for q in (*LAPS, None):
        edge = d['b'] if q is None else y - q
        z = z - 0.0012 * line(edge - 0.0095, 0.0012)
    return z + 0.0022 * strapped(x, y) + 0.0026 * buckled(x, y) + tasset_studs(x, y) - 0.0012 * line(np.minimum(d['l'], d['r']) - 0.0095, 0.0012)
def tasset_zone(x, y, d):
    k = np.where(border(d, 'lrb', 0, 0.0080), TRIM, STEEL)
    for q in LAPS: k = np.where((y > q) & (y < q + 0.0080), TRIM, k)
    return np.where(buckled(x, y) | (tasset_studs(x, y) > 0), GOLD, np.where(strapped(x, y), HIDE, k))
def tasset_shade(x, y, d):
    s = 0.5 * smooth(-0.012, -0.002, y)
    for q in LAPS: s = s + 0.45 * smooth(q - 0.014, q - 0.001, y) * (y < q)
    return s
plates.append(Plate('tasset', lambda v: (-tw(v), tw(v)), lambda u: (-0.182 + 0.014 * np.abs(2 * u - 1) ** 3, 0 * u),
    dict(l=0.0036, r=0.0036, b=0.0040), lambda x, y: 0.004 + 0.007 * np.cos(np.clip(x / 0.075, -1, 1) * np.pi / 2), 4, [0.32, 0.345, 0.65, 0.675], tasset_fine, tasset_zone, tasset_shade, far=(2, 2)))

# --- A high collar. It is open at the throat, with square corners. ---
GAP0 = 0.052
def gorget_low(x): return -0.020 * np.exp(-((x - GAP0) / 0.07) ** 2)
def gorget_top(x): return 0.106 + 0.010 * smooth(0.10, 0.30, x)
def gorget_fine(x, y, d):
    z = 0.0032 * smooth(0.041, 0.036, y) * smooth(0.012, 0.036, y)
    return z - 0.0014 * line(np.minimum(np.minimum(d['t'], d['l']), d['b']) - 0.0100, 0.0013) + rivets([(0.16, 0.022), (0.27, 0.022), (0.38, 0.022)], 0.0042)(x, y)
plates.append(Plate('gorget', lambda v: (0 * v + GAP0, 0 * v + HALF), lambda u: (gorget_low(GAP0 + u * (HALF - GAP0)), gorget_top(GAP0 + u * (HALF - GAP0))),
    dict(l=0.0040, t=0.0044, b=0.0040), lambda x, y: 0.002 + 0.006 * smooth(0.07, 0.11, y), 7, 3, gorget_fine,
    lambda x, y, d: np.where(border(d, 'tl', 0, 0.0088) | border(d, 'b', 0, 0.0095), TRIM, np.where(rivets([(0.16, 0.022), (0.27, 0.022), (0.38, 0.022)], 0.0042)(x, y) > 0, GOLD, STEEL)), far=(5, 2)))

# --- The arm. X is 0 outwards from the body, Y is 0 at the shoulder joint. ---
CAP = 2.05 * ARM
def cap_fine(x, y, d):
    z = 0.0036 * line(x, 0.0050) * smooth(0.085, 0.06, y) * (d['b'] > 0.014)
    z = z + 0.0034 * smooth(0.034, 0.030, y) * smooth(0.006, 0.030, y)                     # an upper plate over a lower one
    return z - 0.0014 * line(d['b'] - 0.0120, 0.0013) - 0.0012 * line(np.abs(y - 0.0375) - 0.0045, 0.0010)
plates.append(Plate('cap', lambda v: (0 * v - CAP, 0 * v + CAP), lambda u: (-0.030 + 0.018 * np.abs(2 * u - 1) ** 2, 0 * u + 0.104),
    dict(l=0, r=0, b=0.0046), lambda x, y: 0.0045 + 0.0060 * np.exp(-((y - 0.012) / 0.034) ** 2), 7, 4, cap_fine,
    lambda x, y, d: np.where(border(d, 'b', 0, 0.0108) | (np.abs(y - 0.0375) < 0.0040), TRIM, STEEL),
    lambda x, y, d: 0.30 * smooth(0.020, 0.032, y) * (y < 0.032), far=(6, 3)))
LAME = 1.95 * ARM
plates.append(Plate('lame', lambda v: (0 * v - LAME, 0 * v + LAME), lambda u: (0.008 * np.abs(2 * u - 1) ** 2, 0 * u + 0.042),
    dict(l=0, r=0, b=0.0036), lambda x, y: 0.0042 * smooth(0.04, 0.0, y), 6, 1,
    lambda x, y, d: 0.0026 * line(x, 0.0045) - 0.0012 * line(d['b'] - 0.0090, 0.0012) + rivets([(-0.080, 0.028), (0.080, 0.028)], 0.0038)(x, y),
    lambda x, y, d: np.where(border(d, 'b', 0, 0.0080), TRIM, np.where(rivets([(-0.080, 0.028), (0.080, 0.028)], 0.0038)(x, y) > 0, GOLD, STEEL)),
    lambda x, y, d: 0.7 * smooth(0.030, 0.041, y), far=(5, 1)))

TUBE = np.pi * ARM
arm_strap = lambda x, y: np.any(np.stack([(np.abs(y - q) < 0.0075) & (np.abs(np.abs(x) - TUBE * 0.80) < 0.026) for q in (-0.300, -0.375)]), 0)
arm_buckle = lambda x, y: np.any(np.stack([(np.abs(x - TUBE * 0.74) < 0.0080) & (np.abs(y - q) < 0.0115) & ~((np.abs(x - TUBE * 0.74) < 0.0038) & (np.abs(y - q) < 0.0064)) for q in (-0.300, -0.375)]), 0)
runs = lambda x, y: np.abs(np.abs(x) - 0.022 - 0.10 * (y + 0.42) ** 1.0 * (y > -0.42)) < 0.0014
plates.append(Plate('vambrace', lambda v: (0 * v - TUBE, 0 * v + TUBE), lambda u: (0 * u - 0.436, -0.262 + 0.022 * np.cos((2 * u - 1) * np.pi / 2) ** 3),
    dict(t=0.0038, b=0.0036), lambda x, y: 0.0045 + 0.006 * smooth(-0.330, -0.262, y), 9, 2,
    lambda x, y, d: 0.0032 * line(x, 0.0050) * (d['t'] > 0.012) + 0.0008 * runs(x, y) + 0.0022 * arm_strap(x, y) + 0.0024 * arm_buckle(x, y) - 0.0012 * line(np.minimum(d['t'], d['b']) - 0.0100, 0.0012),
    lambda x, y, d: np.where(arm_buckle(x, y), GOLD, np.where(arm_strap(x, y), HIDE, np.where(border(d, 'tb', 0, 0.0088) | runs(x, y), TRIM, STEEL))), far=(5, 2)))

# --- A belt with a round buckle, a brooch in the shape of the sun, and a pin of rank. ---
def oval(x, y): return np.hypot(x / 0.031, (y - 0.0165) / 0.0235)
petals = lambda x, y: 0.5 + 0.5 * np.cos(np.arctan2(x, y - 0.0165) * 10)
def belt_fine(x, y, d):
    k = oval(x, y)
    z = -0.0012 * line(np.minimum(d['b'], d['t']) - 0.0050, 0.0010) * (k > 1)
    z = z + (k < 1) * (0.0040 + 0.0022 * line(k - 0.90, 0.09) - 0.0020 * line(k - 0.70, 0.06) + 0.0018 * petals(x, y) * (k < 0.64) * (k > 0.24) + 0.0030 * np.sqrt(np.clip(1 - (k / 0.24) ** 2, 0, 1)))
    return z + rivets([(0.060 + 0.040 * i, 0.0165) for i in range(9)], 0.0036)(x, y)
plates.append(Plate('belt', lambda v: (0 * v, 0 * v + HALF), lambda u: (-0.007 * np.exp(-(u * HALF / 0.028) ** 4), 0.033 + 0.007 * np.exp(-(u * HALF / 0.028) ** 4)),
    dict(b=0, t=0), lambda x, y: 0.0045 + 0.004 * (np.abs(x) < 0.028), [0.066, 0.075, 0.21, 0.36, 0.52, 0.68, 0.84], 1, belt_fine,
    lambda x, y, d: np.where((oval(x, y) < 1) | (rivets([(0.060 + 0.040 * i, 0.0165) for i in range(9)], 0.0036)(x, y) > 0), GOLD, HIDE),
    lambda x, y, d: 0.35 * line(oval(x, y) - 1.05, 0.08), far=(6, 1), dense=1.3))

def disc(name, r, fine, shade=None):
    """A round plate, drawn out of a square one."""
    half = lambda t: r * np.sqrt(np.clip(1 - 0.80 * (2 * t - 1) ** 2, 0, 1))
    return Plate(name, lambda v: (-half(v), half(v)), lambda u: (-half(u), half(u)), dict(l=0, r=0, b=0, t=0),
                 lambda x, y: 0.0045 * np.clip(1 - (x * x + y * y) / r ** 2, 0, 1) + 0.002, 4, 4, fine, lambda x, y, d: np.full(np.shape(x), GOLD), shade, far=(2, 2), dense=2.4)
def sun(x, y):
    """A face of plain gold in a ring of long and short rays."""
    r, a = np.hypot(x, y) / 0.030, np.arctan2(x, y) / (2 * np.pi) * 16
    ray = np.abs(a % 1 - 0.5) * 2
    long = np.where(np.floor(a) % 2 == 0, 1.02, 0.84)
    return r, np.clip(1 - ray / np.maximum(np.clip((long - r) / (long - 0.42), 0, 1) * 0.95, 1e-3), 0, 1) * (r > 0.44) * (r < long)
def sun_fine(x, y, d):
    r, ray = sun(x, y)
    return 0.0040 * ray ** 0.6 + 0.0055 * np.sqrt(np.clip(1 - (r / 0.40) ** 2, 0, 1)) + 0.0018 * line(r - 0.44, 0.035)
def sun_shade(x, y, d):
    r, ray = sun(x, y)
    return 0.50 * ((ray < 0.05) & (r > 0.46)) - 0.12 * (r < 0.36)
plates.append(disc('sun', 0.030, sun_fine, sun_shade))
# The pin of rank: a short bar with a point at each end, and a bead in its middle.
plates.append(Plate('pin', lambda v: (0 * v - 0.021, 0 * v + 0.021), lambda u: (-0.0072 * (1 - 0.72 * np.abs(2 * u - 1) ** 2), 0.0072 * (1 - 0.72 * np.abs(2 * u - 1) ** 2)),
    dict(l=0, r=0, b=0, t=0), lambda x, y: 0.0040 + 0 * x, 4, 1, lambda x, y, d: 0.0034 * np.sqrt(np.clip(1 - (np.hypot(x, y) / 0.0056) ** 2, 0, 1)) - 0.0014 * line(np.minimum(d['b'], d['t']) - 0.0022, 0.0008),
    lambda x, y, d: np.full(np.shape(x), GOLD), far=(2, 1), dense=2))

make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.60, 0.60, 0.5, 0.62, 0.42], plates, hides=(CLOTH, HIDE))
