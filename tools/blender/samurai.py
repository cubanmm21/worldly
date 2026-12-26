"""A samurai's armour, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/samurai.py -- assets/models/samurai.json

Lacquered plates held together by rows of silk cords, as in late medieval Japan:
a slim cuirass (do), hanging skirt panels (kusazuri), shoulder guards (sode),
shoulder straps, and a tied sash. Everything is laid flat; the game wraps it
around the wearer (src/ui/stage/figure/pieces/samurai.ts).
Depends on: kit.py, laid.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import laid
from kit import smooth
from laid import Plate, border, rivets

LACE, LACQUER, GOLD, SASH = 0, 1, 2, 3
MATERIALS = [('lace', 0, 0.78), ('lacquer', 0, 0.3), ('gold', 1, 0.34), ('silk', 0, 0.8)]
TORSO = 0.14                                          # how far one radian reaches, as in wrap.ts
FINE = 420                                            # pixels for each metre
CORD = 4 / FINE                                       # a cord and its gap: always whole pixels, so none is thinner
line = lambda d, w: np.exp(-(d / w) ** 2)
flat = lambda *ends: (lambda t: tuple(0 * t + e for e in ends))

class Rows:
    """Laced plates, one below another, between two heights.

    Each has a bare lacquered head that stands out over the cords above it. The cords come
    out of holes below the head and run down behind the head of the next one."""
    HEAD = 0.30                                       # the share of a plate that is bare
    STEP = 0.0034                                     # how far a head stands out
    def __init__(self, low, high, count, cord=CORD):
        self.low, self.high, self.count, self.tall, self.cord = low, high, count, (high - low) / count, cord
    def down(self, y):
        """0 at the top of each plate, 1 at its foot, and which plate it is, from the top."""
        k = np.clip((self.high - y) / self.tall, 0, self.count - 1e-6)
        return k - np.floor(k), np.floor(k)
    def step(self, y):
        t, _ = self.down(y)
        return self.STEP * (1 - 0.75 * smooth(self.HEAD, 1.0, t))
    def laced(self, y): return (self.down(y)[0] > self.HEAD) & (y > self.low) & (y < self.high)
    def fine(self, x, y):
        t, _ = self.down(y); s = (x / self.cord) % 1 - 0.5
        cord = 0.0021 * np.sqrt(np.clip(1 - (s / 0.46) ** 2, 0, 1))
        cord = cord + 0.0002 * np.sin(2 * np.pi * (y / 0.0072 + np.abs(s) * 1.1 + 0.5 * (np.floor(x / self.cord) % 2))) * (np.abs(s) < 0.4)          # the braid
        bevel = 0.0012 * smooth(0, 0.05, t) * smooth(self.HEAD, self.HEAD - 0.06, t)
        hole = -0.0016 * line(t - self.HEAD - 0.01, 0.030) * (np.abs(s) < 0.36)
        inside = (y > self.low) & (y < self.high)
        return np.where(self.laced(y), cord * smooth(self.HEAD - 0.01, self.HEAD + 0.10, t), bevel) * inside + hole * inside
    def shade(self, x, y):
        """Cords are darkest where they go behind the next head; the silk fades a little from top to bottom."""
        t, k = self.down(y); lace = self.laced(y)
        light = 0.20 * (((x / self.cord) % 1 < 0.25) & lace)                                                         # the gap between cords
        return light + (0.22 * smooth(0.86, 1.0, t) + 0.05 * k / max(1, self.count - 1)) * lace - 0.10 * ((t < 0.08) & ~lace)
    def zone(self, x, y): return np.where(self.laced(y), LACE, LACQUER)

def crosses(x, y, at, r=0.0060, pitch=6 * CORD):
    """Crossed stitches in a row, as on the lowest plate of anything laced."""
    p, q = (x / pitch) % 1 * pitch - pitch / 2, y - at
    return (np.abs(np.abs(p) - np.abs(q)) < 0.0021) & (np.abs(q) < r) & (np.abs(p) < r)

def flower(x, y, r):
    """A crest: five petals in a ring. Alike on both sides, so that two halves make one."""
    a, far = np.arctan2(x, y), np.hypot(x, y)
    petal = far < r * (0.34 + 0.34 * np.abs(np.cos(2.5 * a)) ** 0.7)
    return ((petal & (far > r * 0.13)) | (np.abs(far - r * 0.90) < r * 0.11))

plates = []
# --- The cuirass. One quarter of the laced plates serves front, back, left, and right. ---
QUARTER = np.pi / 2 * TORSO
LOW, TOP = 0.950, 1.140
body = Rows(LOW, TOP, 4, QUARTER / 23)                # 23 cords fill a quarter exactly
swell = lambda x, y: 0.0030 + 0.0060 * np.exp(-((y - 1.115) / 0.075) ** 2)
def nodes(rows, span):
    """Two places at each step from one plate to the next, so that the steps show from the side."""
    low, high = span
    at = [rows.high - k * rows.tall + e for k in range(1, rows.count) for e in (-0.0012, 0.0012)]
    return sorted((a - low) / (high - low) for a in at)
plates.append(Plate('laces', flat(0, QUARTER), flat(LOW, TOP), dict(b=0, t=0), lambda x, y: swell(x, y) + body.step(y), 5, nodes(body, (LOW, TOP)),
    lambda x, y, d: body.fine(x, y), lambda x, y, d: np.where(d['b'] < 0.005, GOLD, body.zone(x, y)), lambda x, y, d: body.shade(x, y), far=(3, 2)))

def hem(x, y, d):                                      # a gilt edge, and beside it a line pressed into the lacquer
    return -0.0014 * line(d['t'] - 0.0105, 0.0013)
def fitting(x, y, cx, cy):
    """A gilt mount with a rivet in its middle, notched like a cloud."""
    a, far = np.arctan2(y - cy, x - cx), np.hypot(x - cx, (y - cy) * 0.9)
    return far < 0.0125 * (0.80 + 0.20 * np.abs(np.cos(2 * a)))
def top_plate(name, top, crest, mount, start=TOP - 0.006):
    def fine(x, y, d):
        z = hem(x, y, d) + 0.0017 * fitting(x, y, *mount) + rivets([mount], 0.0050)(x, y)
        z = z + 0.0018 * smooth(1.156, 1.159, y) - 0.0012 * line(y - 1.164, 0.0012)                               # a ledge above the first cords
        return z + (0.0019 * flower(x, y - crest, 0.0245) if crest else 0)
    def zone(x, y, d):
        gilt = (d['t'] < 0.0085) | fitting(x, y, *mount)
        if crest: gilt = gilt | flower(x, y - crest, 0.0245)
        return np.where(gilt, GOLD, LACQUER)
    plates.append(Plate(name, flat(0, QUARTER), lambda u: (0 * u + start, top(u * QUARTER)), dict(t=0.0040),
        lambda x, y: swell(x, y) + 0.0008, 6, 3, fine, zone, lambda x, y, d: 0.14 * smooth(1.150, 1.138, y) + 0.05 * np.sin(x * 60) * np.sin(y * 70 + x * 30), far=(4, 2)))
top_plate('front', lambda x: 1.258 + 0.006 * smooth(0.02, 0.09, x) - 0.104 * smooth(0.100, 0.176, x) ** 0.8, 1.207, (0.078, 1.234))
top_plate('back', lambda x: 1.284 - 0.130 * smooth(0.106, 0.186, x) ** 0.8, 0, (0.070, 1.255))

# --- A panel of the skirt. Seven hang from the waist, each on free cords. ---
WIDE, LONG = 12 * CORD / 2, 0.322
skirt = Rows(-LONG + 0.044, -0.030, 4)
free = lambda y: y > -0.030
def edge_cord(x, wide):                                # white cords beside the edge, as was the custom
    k = np.floor((wide - np.abs(x)) / CORD); return (k == 1)
def panel_fine(rows, foot, wide):
    def fine(x, y, d):
        s = (x / CORD) % 1 - 0.5
        loose = 0.0024 * np.sqrt(np.clip(1 - (s / 0.44) ** 2, 0, 1)) + 0.0006 * np.sin(2 * np.pi * (y / 0.0072 + np.abs(s)))
        z = np.where((y > rows.high) & (wide == WIDE), loose, rows.fine(x, y))
        z = z + 0.0016 * crosses(x, y, foot) - 0.0014 * line(y - rows.low, 0.0014)
        return z
    return fine
def panel_zone(rows, foot, wide, loose):
    def zone(x, y, d):
        k = np.where(loose & (y > rows.high), LACE, rows.zone(x, y))
        k = np.where((k == LACE) & edge_cord(x, wide), SASH, k)
        k = np.where(crosses(x, y, foot), LACE, k)
        return np.where(border(d, 'lrb' if loose else 'lrbt', 0, 0.0062) & ~(loose & (y > rows.high)), GOLD, k)
    return zone
plates.append(Plate('kusazuri', flat(-WIDE, WIDE), flat(-LONG, 0), dict(l=0.0030, r=0.0030, b=0.0036), lambda x, y: 0.0030 + skirt.step(y) * (y < -0.030) * (y > skirt.low),
    2, 5, panel_fine(skirt, -LONG + 0.024, WIDE), panel_zone(skirt, -LONG + 0.024, WIDE, True), lambda x, y, d: skirt.shade(x, y) + 0.16 * smooth(-0.022, 0, y), far=(1, 2)))

# --- A shoulder guard: a lacquered crown plate, then laced rows. ---
HALF, TALL = 24 * CORD / 2, 0.250
guard = Rows(-TALL + 0.040, -0.036, 4)
def sode_fine(x, y, d):
    z = panel_fine(guard, -TALL + 0.021, HALF)(x, y, d) - 0.0014 * line(np.minimum(d['t'], np.minimum(d['l'], d['r'])) - 0.0085, 0.0013) * (y > guard.high)
    z = z + 0.0030 * smooth(guard.high, guard.high + 0.003, y)
    for s in (-1, 1): z = z + 0.0016 * fitting(x, y, s * 0.066, -0.018)
    return z + rivets([(-0.066, -0.018), (0.066, -0.018)], 0.0048)(x, y)
def sode_zone(x, y, d):
    k = panel_zone(guard, -TALL + 0.021, HALF, False)(x, y, d)
    return np.where(fitting(x, y, 0.066, -0.018) | fitting(x, y, -0.066, -0.018), GOLD, k)
plates.append(Plate('sode', flat(-HALF, HALF), flat(-TALL, 0), dict(l=0.0032, r=0.0032, b=0.0038, t=0.0038), lambda x, y: 0.0030 + guard.step(y) * (y < guard.high) * (y > guard.low),
    4, 5, sode_fine, sode_zone, lambda x, y, d: guard.shade(x, y), far=(3, 3)))

# --- A shoulder strap: Y runs from the chest over the shoulder to the back. ---
SPAN = 0.260
def strap_fine(x, y, d):
    z = -0.0014 * line(np.minimum(d['l'], d['r']) - 0.0070, 0.0012)
    for q in (0.030, 0.230): z = z + 0.0040 * np.sqrt(np.clip(1 - ((x / 0.0165) ** 2 + ((y - q) / 0.0060) ** 2), 0, 1))     # toggles
    for q in np.arange(0.062, 0.21, 0.023): z = z - 0.0022 * line(y - q, 0.0016) * (np.abs(x) < 0.013)                       # quilted between
    return z
def strap_zone(x, y, d):
    toggle = np.any([((x / 0.0165) ** 2 + ((y - q) / 0.0060) ** 2) < 1 for q in (0.030, 0.230)], 0)
    cord = np.any([(np.abs(y - q) < 0.0125) & (np.abs(np.abs(x) - 0.0045) < 0.0024) for q in (0.030, 0.230)], 0)
    return np.where(toggle, GOLD, np.where(cord, LACE, np.where(border(d, 'lrbt', 0, 0.0052), GOLD, LACQUER)))
plates.append(Plate('strap', flat(-0.0215, 0.0215), flat(0, SPAN), dict(l=0.0026, r=0.0026, b=0.0026, t=0.0026), lambda x, y: 0.0035 + 0 * x, 1, 6, strap_fine, strap_zone, far=(1, 4)))

# --- The sash: silk wound twice around, a knot, and an end that hangs. ---
def folds(x, y, high):
    """Wrinkles that run along a wound cloth and pull towards the knot."""
    z = 0.0007 * np.sin(y * 420 + 1.8 * np.sin(x * 17) + 14 * np.exp(-x / 0.05) * (y / high - 0.5))
    z = z + 0.0003 * np.sin(y * 760 - 2.4 * np.sin(x * 11 + 1))
    return z - 0.0026 * line(y - high * (0.52 + 0.10 * np.sin(x * 9)), 0.0022)
OBI = 0.050
plates.append(Plate('sash', flat(0, np.pi * TORSO), flat(0, OBI), dict(b=0, t=0), lambda x, y: 0.0030 + 0.0060 * np.sqrt(np.clip(1 - ((y / OBI - 0.5) * 2) ** 2, 0, 1)), 8, 3,
    lambda x, y, d: folds(x, y, OBI), lambda x, y, d: 0 * x + SASH, lambda x, y, d: 0.20 * smooth(0.010, 0, np.minimum(d['b'], d['t'])), far=(6, 1)))
KNOT = 0.027
pinch = lambda v: (-KNOT * (0.70 + 0.30 * np.abs(2 * v - 1) ** 1.5), KNOT * (0.70 + 0.30 * np.abs(2 * v - 1) ** 1.5))
plates.append(Plate('knot', pinch, flat(-0.031, 0.031), dict(l=0, r=0, b=0, t=0), lambda x, y: 0.0180 * np.sqrt(np.clip(1 - 0.7 * (x / KNOT) ** 2 - 0.5 * (y / 0.031) ** 2, 0, 1)), 2, 2,
    lambda x, y, d: 0.0008 * np.sin((x + 0.35 * y) * 560) - 0.004 * line(y - 0.5 * x, 0.0030), lambda x, y, d: 0 * x + SASH, lambda x, y, d: 0.22 * smooth(0.008, 0, np.minimum(np.minimum(d['l'], d['r']), np.minimum(d['b'], d['t']))), far=(1, 1)))
END = 0.200
plates.append(Plate('end', lambda v: (-0.024 + 0.011 * v, 0.024 - 0.011 * v), lambda u: (-END + 0.018 * u, 0 * u), dict(l=0, r=0, b=0), lambda x, y: 0.0030 + 0.0035 * np.cos(x * 130), 2, 3,
    lambda x, y, d: 0.0007 * np.sin(x * (420 - 700 * y) + 5 * np.sin(y * 22)) - 0.0012 * line(d['b'] - 0.012, 0.0014), lambda x, y, d: np.where((d['b'] > 0.014) & (d['b'] < 0.023), LACE, SASH),
    lambda x, y, d: 0.22 * smooth(-0.030, 0, y), far=(1, 2)))

laid.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.56, 0.42, 0.62, 0.62], plates, hides=(LACE, SASH), fine=FINE)
