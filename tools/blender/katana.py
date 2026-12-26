"""A katana, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/katana.py -- assets/models/katana.json

A ridged, single-edged blade with a waving temper line, a brass collar, a pierced
guard, and a grip of cord wrapped in diamonds over ray skin. In the space of the
hand, in metres: Y runs along the grip to the blade, Z to the edge, X through it.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

STEEL, BRASS, WRAP, RAY, HARD = 0, 1, 2, 3, 4
MATERIALS = [('steel', 1, 0.26), ('brass', 1, 0.36), ('cord', 0, 0.82), ('ray skin', 0, 0.55),
             ('hardened steel', 0.3, 0.5)]                 # clouded, so it stays pale where the steel mirrors the ground
line = lambda d, w: np.exp(-(d / w) ** 2)
turn = lambda u: 2 * np.pi * u

# --- The blade. Around it from the edge: ridge, back, and the same on the other side. ---
START, LONG = 0.056, 0.788                            # where it leaves the guard, and how long it is
YOKOTE = 0.945                                        # where the point begins, as a share of the length
bend = lambda y: 0.045 * np.clip((y - START) / LONG, 0, 1) - 0.077 * np.clip((y - START) / LONG, 0, 1) ** 2
SECTION = np.array([(0.00, 1.00, 0.00), (0.29, -0.30, 1.00), (0.44, -0.90, 0.74), (0.50, -1.00, 0.00), (0.56, -0.90, -0.74), (0.71, -0.30, -1.00), (1.00, 1.00, 0.00)])
def blade(u, v, fine):
    y = START + v * LONG
    tip = np.clip((v - YOKOTE) / (1 - YOKOTE), 0, 1)
    half = 0.0205 - 0.0045 * v
    a, side = (np.interp(u, SECTION[:, 0], SECTION[:, k]) for k in (1, 2))
    # At the point the edge curves up to the back.
    reach = 1 - 1.96 * (1 - np.sqrt(np.clip(1 - tip ** 2, 0, 1))) ** 0.85
    w = -1 + (a + 1) * (reach + 1) / 2
    thick = 0.0050 * (1 - 0.28 * v) * np.clip((reach + 1) / 2 * 1.3, 0.02, 1)
    if fine:
        thick = thick * (1 + 0.05 * line(a + 0.30, 0.05) - 0.06 * line(a + 0.30, 0.20))          # the ridge stands sharp
        thick = thick * (1 - 0.18 * line((v - YOKOTE) * LONG, 0.0012))                           # the line where the point begins
    return np.stack([side * thick, y, bend(y) + w * half], -1)
def temper(u, v):
    """How far a point is from the edge (1) to the back (-1), and where the hard steel begins."""
    a = np.interp(u, SECTION[:, 0], SECTION[:, 1]); y = v * LONG
    wave = 0.42 + 0.11 * np.sin(y * 150) + 0.07 * np.sin(y * 247 + 1.3) + 0.05 * np.sin(y * 61)
    return a, y, np.where(v > YOKOTE, 0.46, wave)
def blade_shade(u, v):
    """A pale edge with a waving border, a darker flat, and a polished ridge and back."""
    a, y, wave = temper(u, v)
    hard = a > wave
    mist = np.abs(a - wave) < 0.10
    grain = 0.05 * np.sin(y * 90 + a * 9 + 2 * np.sin(y * 34)) * (~hard)                        # the steel's own grain
    return -(0.10 * hard + 0.10 * mist * ~hard - 0.13 * ((a > -0.24) & ~hard) + 0.10 * (a < -0.34)) + grain

def blade_zone(u, v):
    a, _, wave = temper(u, v)
    return np.where(a > wave, HARD, STEEL)

def collar(u, v, fine):                                # wraps the foot of the blade
    y = 0.0545 + v * 0.0255
    k = np.abs(np.cos(turn(u))) ** 0.75 * np.sign(np.cos(turn(u))); n = np.sign(np.sin(turn(u))) * np.abs(np.sin(turn(u))) ** 0.6
    shut = 1 - 0.10 * smooth(0.90, 1.0, v)
    out = 1 + (0.05 * line(v - 0.12, 0.05) - 0.07 * line(v - 0.24, 0.03) + 0.04 * np.sin(v * 9 + k * 3) * (v > 0.3) if fine else 0)
    return np.stack([n * 0.0066 * shut * out, y, bend(y) + k * 0.0222 * shut], -1)

# --- The guard: a rounded, four-lobed plate with washers, from the hand's side out and round. ---
GUARD = np.array([(0.0, 0.0400), (0.42, 0.0400), (0.46, 0.0425), (0.88, 0.0425), (0.94, 0.0410), (1.0, 0.0425), (1.0, 0.0490), (0.94, 0.0505), (0.88, 0.0490), (0.46, 0.0490), (0.42, 0.0545), (0.0, 0.0545)])
GAPS = len(GUARD) - 1
def guard(u, v, fine):
    far, y = (np.interp(v * GAPS, np.arange(GAPS + 1), GUARD[:, k]) for k in (0, 1))
    a = turn(u)
    lobes = 1 + 0.045 * np.cos(4 * a) * smooth(0.5, 0.9, far)
    washer = far < 0.45
    if fine:
        out = np.sign(y - 0.0457)
        y = y - out * 0.0016 * hole(a, far) + out * 0.0006 * wave(a, far) + out * 0.0006 * washer * np.sin(a * 24)
    return np.stack([np.sin(a) * far * 0.0345 * lobes * np.where(washer, 0.80, 1), y, np.cos(a) * far * 0.0385 * lobes], -1)
def hole(a, far):                                      # two openings beside the blade
    return smooth(0.42, 0.34, np.abs(np.abs(np.sin(a / 1.0)) - 1.0) * 3) * smooth(0.52, 0.56, far) * smooth(0.82, 0.78, far)
def wave(a, far):                                      # waves cut into the rest
    return np.clip(np.sin(far * 34 + 1.6 * np.abs(np.sin(a * 5))), 0, 1) * (far > 0.50) * (far < 0.86) * (1 - hole(a, far))
def guard_shade(u, v):
    far = np.interp(v * GAPS, np.arange(GAPS + 1), GUARD[:, 0]); a = turn(u)
    return 0.34 * (hole(a, far) > 0.5) + 0.02 * ((far > 0.45) & (far < 0.88)) - 0.08 * (far > 0.9)

# --- The grip, a little flat, and drawn in at its waist. ---
LOW, HIGH = -0.176, 0.042
CAPS = (0.075, 0.915)                                 # between these shares of it lies the wrapping
DIAMONDS = 9
def cross(u, v):
    """Where the two bands of cord lie: how deep into each, and which is on top."""
    t = (2 * u + 0.5) % 1; p = np.abs(t - 0.5) * 2                  # 0 in the middle of a flat side, 1 along edge and back
    s = np.where(t > 0.5, 1, -1) * p
    q = (v - CAPS[0]) / (CAPS[1] - CAPS[0]) * DIAMONDS
    half = 0.245 + 0.27 * p ** 1.8
    near = lambda t: 1 - np.abs((t + 0.5) % 1 - 0.5) / half
    return near(q - s * 0.5), near(q + s * 0.5), np.floor(q + 0.5) % 2 == 0, p, q
def ornament(p, q):                                    # a small brass dragon, or near enough, under the cord on each side
    return ((p / 0.30) ** 2 + ((q - 5.9) / 0.95) ** 2) < 1
def grip(u, v, fine):
    y = LOW + v * (HIGH - LOW)
    r = 1 - 0.07 * np.sin(np.pi * np.clip(v, 0, 1)) + 0.05 * smooth(0.06, 0, v)
    cap = (v < CAPS[0]) | (v > CAPS[1])
    off = 0.0010 * cap
    if fine:
        a, b, over, p, q = cross(u, v)
        band = lambda d, up: (0.0017 + 0.0009 * up) * np.clip(d * 5, 0, 1) ** 0.5 * (d > 0) + 0.0003 * np.cos(d * 16) * (d > 0)
        cord = np.maximum(band(a, over), band(b, ~over))
        skin = 0.0007 * np.clip(np.sin(p * 21) * np.sin(q * 19), 0, 1) + 0.0019 * ornament(p, q)
        off = np.where(cap, 0.0020 - 0.0007 * line((v - 0.045) * 0.218, 0.0013) - 0.0007 * line((v - 0.945) * 0.218, 0.0011), np.maximum(cord, skin))
    end = np.sqrt(np.clip(1 - (np.clip(0.035 - v, 0, 1) / 0.035) ** 2, 0, 1))
    c = np.cos(turn(u) + np.pi / 2); n = np.sin(turn(u) + np.pi / 2)
    # Flat sides face X; edge and back lie along Z.
    return np.stack([n * (0.0112 * r + off) * end * 1.0, y, c * (0.0152 * r + off) * end - 0.12 * np.clip(-y, 0, 1) ** 2], -1)
def grip_zone(u, v):
    a, b, _, p, q = cross(u, v)
    return np.where((v < CAPS[0]) | (v > CAPS[1]), BRASS, np.where((a > 0) | (b > 0), WRAP, np.where(ornament(p, q), BRASS, RAY)))
def grip_shade(u, v):                                  # worn pale where the hands go, dirty beside the cord
    a, b, over, p, q = cross(u, v)
    cord = (a > 0) | (b > 0)
    edge = np.where(over, b, a) * 0 + np.minimum(np.abs(a), np.abs(b))
    return 0.12 * (cord & (edge < 0.12)) - 0.06 * smooth(0.2, 0, np.abs(v - 0.8)) * cord

around = lambda n: np.linspace(0, 1, n + 1)
SIX = SECTION[:, 0]
kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.62, 0.56, 0.50, 0.70, 0.88], [
    Solid('blade', blade, SIX, [0, .2, .4, .6, .8, YOKOTE, .97, .99, 1], ([0, .29, .5, .71, 1], [0, .35, .7, YOKOTE, 1]), (84, 380), blade_zone, blade_shade, sharp=24, detail=(280, 900)),
    Solid('collar', collar, around(8), [0, .9, 1], (around(4), [0, 1]), (52, 14), BRASS, closed=True, sharp=40, detail=(160, 80)),
    Solid('guard', guard, around(16), np.array([1, 2, 3, 5, 6, 8, 9, 10]) / GAPS, (around(8), np.array([1, 5, 6, 10]) / GAPS), (108, 58), BRASS, guard_shade, closed=True, sharp=38, detail=(420, 400)),
    Solid('grip', grip, around(10), [0, .012, .035, CAPS[0], .3, .5, .7, CAPS[1], 1], (around(5), [0, .035, 1]), (64, 164), grip_zone, grip_shade, closed=True, detail=(260, 900)),
], hides=(WRAP,), seed=5)
