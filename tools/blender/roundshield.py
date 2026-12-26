"""A round shield, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/roundshield.py -- assets/models/roundshield.json

Seven planks painted in a whirl of two colours, chipped and cut down to the wood,
under an iron boss and a clamped iron rim; laths, a hollow for the fist, and a bound
grip behind. X across, Y up along the grip, Z out from the hand.
The first two materials are the two paints, so an item's colours choose them.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

ONE, TWO, IRON, WOOD = 0, 1, 2, 3
MATERIALS = [('one', 0, 0.62), ('two', 0, 0.62), ('iron', 1, 0.38), ('wood', 0, 0.76)]
SIZE = 0.300
BACK, FRONT = 0.078, 0.091                            # how far the back and the face are from the hand: room for the fist and a bracer
line = lambda d, w: np.exp(-(d / w) ** 2)
bend = lambda r: -0.42 * r * r                        # shallow, like a bowl, so that the forearm behind it is clear of the board
PLANK = 2 * SIZE / 7

def flat(u, v):
    """A square grid bent into a disc, which keeps planks and pixels nearly straight."""
    a, b = u * 2 - 1, v * 2 - 1
    return a * np.sqrt(1 - b * b / 2) * SIZE, b * np.sqrt(1 - a * a / 2) * SIZE
rough = np.random.default_rng(5).random((64, 64))
def noise(x, y, size):
    """Soft, uneven blotches about `size` metres wide, 0 to 1."""
    p, q = x / size + 20.3, y / size + 20.7
    i, j = np.floor(p).astype(int), np.floor(q).astype(int)
    f, g = p - i, q - j
    f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    at = lambda a, b: rough[a % 64, b % 64]
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g
def seam(x):
    """How far a point is from the nearest gap between planks, and which plank it is on."""
    k = (x + SIZE) / PLANK
    return np.abs(k - np.round(k)) * PLANK + (np.abs(np.round(k) - 3.5) > 3) * 1.0, np.clip(np.floor(k), 0, 6)
def whirl(x, y):
    """The painted arms: which paint, and how far the nearest border is."""
    r = np.hypot(x, y)
    k = (np.arctan2(y, x) + r * 3.0) / (2 * np.pi) * 8
    return np.floor(k) % 2, np.abs(k - np.round(k)) * 2 * np.pi / 8 * r
CUTS = [(-0.150, 0.130, 0.9, 0.055), (0.165, 0.075, -0.6, 0.050), (0.070, -0.185, 1.3, 0.045), (-0.120, -0.115, -0.9, 0.040), (0.045, 0.215, 0.2, 0.035)]
def cut(x, y):
    d = np.zeros_like(x)
    for cx, cy, turn, long in CUTS:
        p, q = (x - cx) * np.cos(turn) + (y - cy) * np.sin(turn), -(x - cx) * np.sin(turn) + (y - cy) * np.cos(turn)
        d = np.maximum(d, line(q, 0.0024) * smooth(long, long * 0.4, np.abs(p)))
    return d
def bare(x, y):
    """Above 0 where the paint is gone: along the rim, at the edges of planks, and in a few chips."""
    r, (gap, _) = np.hypot(x, y), seam(x)
    n = 0.62 * noise(x, y, 0.022) + 0.38 * noise(x, y, 0.009)
    wear = 0.24 * smooth(0.225, 0.292, r) + 0.15 * smooth(0.012, 0.001, gap) + 0.10 * smooth(0.112, 0.088, r)
    return n + wear - 0.80
NAILS = [(x, y) for y in (-0.150, 0.150) for x in (-0.170, -0.085, 0.085, 0.170)]
def nails(x, y, r):
    d = np.min([np.hypot(x - px, y - py) for px, py in NAILS], axis=0)
    return 0.8 * np.sqrt(np.clip(r * r - d * d, 0, None))

def face(u, v, fine):
    x, y = flat(u, v)
    z = FRONT + bend(np.hypot(x, y))
    if fine:
        gap, k = seam(x)
        z = z - 0.0028 * line(gap, 0.0016) + 0.0010 * (((k * 5) % 7) / 7 - 0.5)
        z = z + 0.0012 * smooth(0.012, -0.012, bare(x, y)) + 0.0004 * np.sin(x * 900 + np.sin(y * 30 + k) * 3) * (bare(x, y) > 0)
        z = z - 0.0010 * line(whirl(x, y)[1] - 0.0045, 0.0014) - 0.0026 * cut(x, y) + nails(x, y, 0.0068)
    return np.stack([x, y, z], -1)
def face_zone(u, v):
    x, y = flat(u, v)
    k = np.where(whirl(x, y)[0] > 0, TWO, ONE)
    k = np.where((bare(x, y) > 0) | (cut(x, y) > 0.5), WOOD, k)
    return np.where(nails(x, y, 0.0068) > 0, IRON, k)
def face_shade(u, v):
    x, y = flat(u, v); r = np.hypot(x, y); gap, k = seam(x); d = whirl(x, y)[1]
    paint = face_zone(u, v) < IRON
    grain = np.where(paint, 0.022, 0.06) * np.sin(x * 380 + np.sin(y * 24 + k * 2) * 2.5 + k)
    return 0.30 * line(gap, 0.0020) + 0.24 * line(d, 0.0022) * paint + grain - 0.10 * (((k * 3) % 7) / 7 - 0.4) - 0.35 * y \
        + 0.12 * (noise(x, y, 0.05) - 0.5) + 0.18 * smooth(0.112, 0.082, r) + 0.10 * smooth(0.26, 0.30, r)

HOLE = 0.062
def lath(x, y):
    """Three laths nailed across the planks; below 0 on one."""
    return np.min([np.abs(y - q) - 0.017 for q in (-0.150, 0.150)], axis=0)
def back(u, v, fine):
    x, y = flat(1 - u, v)                             # seen from behind, right is left
    r = np.hypot(x, y)
    z = BACK + bend(r)
    if fine:
        gap, k = seam(x)
        z = z + 0.0026 * line(gap, 0.0018) + 0.0004 * np.sin(x * 900 + np.sin(y * 30 + k) * 3)
        z = z - 0.0060 * smooth(0.0015, -0.0015, lath(x, y)) - nails(x, y, 0.0050)
        z = z + 0.0120 * smooth(HOLE, HOLE - 0.006, r)
    return np.stack([x, y, z], -1)
def back_zone(u, v):
    x, y = flat(1 - u, v)
    return np.where(nails(x, y, 0.0050) > 0, IRON, WOOD)
def back_shade(u, v):
    x, y = flat(1 - u, v); gap, k = seam(x); on = lath(x, y) < 0
    along = np.where(on, y * 760 + np.sin(x * 22) * 2, x * 620 + np.sin(y * 24 + k * 2) * 2.5 + k)
    return 0.05 * np.sin(along) + 0.34 * (np.hypot(x, y) < HOLE) - 0.12 * on - 0.10 * (((k * 3) % 7) / 7 - 0.4) + 0.24 * line(gap, 0.002) * ~on + 0.14 * (noise(x, y, 0.06) - 0.5)

# --- The rim: a gutter of iron in eighths, clamped where they meet. They share one picture. ---
def rim(u, v, fine):
    a, turn = u * 2 * np.pi, v * 2 * np.pi
    k = (np.abs(np.cos(turn)) ** 3 + np.abs(np.sin(turn)) ** 3) ** (-1 / 3)
    out, up = 0.0110 * np.cos(turn) * k, 0.0125 * np.sin(turn) * k
    if fine:
        s = np.abs((u * 8) % 1 - 0.5) * 2 * np.pi * SIZE / 8      # metres from the middle of an eighth
        clamp = smooth(0.0905, 0.0920, s)
        out, up = out * (1 + 0.17 * clamp), up * (1 + 0.17 * clamp)
        for q in (0.030, 0.068, 0.1050): up = up + 0.8 * np.sqrt(np.clip(0.0052 ** 2 - (s - q) ** 2 - out ** 2, 0, None)) * np.sign(np.sin(turn))
        up = up - 0.0010 * line(out + 0.0070, 0.0014) * np.sin(turn)
    r = SIZE - 0.001 + out
    return np.stack([np.sin(a) * r, np.cos(a) * r, (BACK + FRONT) / 2 + bend(SIZE) + up], -1)
def rim_shade(u, v):
    s = np.abs((u * 8) % 1 - 0.5) * 2 * np.pi * SIZE / 8
    return 0.34 * line(s - 0.0895, 0.0020) - 0.08 * (s > 0.0915) + 0.07 * np.sin(u * 8 * 2 * np.pi * 3) * np.sin(v * 2 * np.pi)

def rounded(v, at, to, start):
    """Reads a value between points: straight up to `start`, and in one smooth curve from there on."""
    k = int(np.searchsorted(at, start)); x, y = np.asarray(at)[k:], np.asarray(to)[k:]
    slope = np.gradient(y, x)
    i = np.clip(np.searchsorted(x, v, side='right') - 1, 0, len(x) - 2)
    h = x[i + 1] - x[i]; t = np.clip((v - x[i]) / h, 0, 1)
    soft = (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * h * slope[i] + (3 * t ** 2 - 2 * t ** 3) * y[i + 1] + (t ** 3 - t ** 2) * h * slope[i + 1]
    return np.where(v < start, np.interp(v, at, to), soft)
def boss(u, v, fine):
    a = -u * 2 * np.pi                                # seen from the front, u runs to the right along its top
    r = rounded(v, [0, .06, .30, .36, .48, .64, .82, .94, 1], [.0890, .0870, .0660, .0630, .0600, .0490, .0280, .0120, 0], 0.36)
    h = rounded(v, [0, .06, .30, .36, .48, .64, .82, .94, 1], [-.0040, .0020, .0050, .0110, .0250, .0400, .0500, .0535, .0600], 0.36)
    if fine:
        s = (u * 8) % 1 - 0.5
        flange = v < 0.30
        h = h + flange * 0.8 * np.sqrt(np.clip(0.0062 ** 2 - (s / 8 * 2 * np.pi * 0.077) ** 2 - (r - 0.077) ** 2, 0, None))
        h = h - 0.0012 * line(r - 0.0840, 0.0014) * flange
        r = r + 0.0012 * line(v - 0.42, 0.012) - 0.0014 * line(v - 0.46, 0.012) - 0.0012 * line(v - 0.78, 0.014)
        r = r + 0.0006 * np.sin(a * 8) * np.sin(v * 40) * (v > 0.48) * (v < 0.92)
    return np.stack([np.sin(a) * r, np.cos(a) * r, FRONT + bend(np.minimum(r, 0.08)) + h], -1)
def boss_shade(u, v): return 0.26 * line(v - 0.31, 0.030) + 0.06 * np.sin(u * 2 * np.pi * 8) * np.sin(v * 21) - 0.12 * (v > 0.93)

def grip(u, v, fine):
    """A bar from lath to lath, bowed out to the hand, bound in leather where it is held."""
    y = (v - 0.5) * 2 * 0.158
    k = np.abs(y / 0.158)
    lift = 1 - smooth(0.40, 0.92, k)
    z = (BACK + bend(np.abs(y)) - 0.006) * (1 - lift)
    turn = u * 2 * np.pi
    q = (np.abs(np.cos(turn)) ** 3 + np.abs(np.sin(turn)) ** 3) ** (-1 / 3)
    wide, thick = np.interp(k, [0, .45, .85, 1], [.0135, .0130, .0175, .0150]), np.interp(k, [0, .45, .85, 1], [.0125, .0110, .0060, .0050])
    if fine:
        held = k < 0.42
        wide, thick = (w + 0.0011 * np.abs(np.sin(np.pi * (y / 0.0105 + u))) ** 0.6 * held for w in (wide, thick))
        thick = thick + 0.8 * np.sqrt(np.clip(0.0055 ** 2 - (np.abs(y) - 0.140) ** 2 - (wide * np.cos(turn)) ** 2, 0, None)) * (np.sin(turn) < 0)
    return np.stack([wide * np.cos(turn) * q, y, z + thick * np.sin(turn) * q], -1)
def grip_zone(u, v):
    y = (v - 0.5) * 2 * 0.158
    return np.where((np.hypot(np.abs(y) - 0.140, 0.0165 * np.cos(u * 2 * np.pi)) < 0.0055) & (np.sin(u * 2 * np.pi) < 0), IRON, WOOD)
def grip_shade(u, v):
    k = np.abs(v - 0.5) * 2
    return 0.22 * (k < 0.42) * (0.55 - np.abs(np.sin(np.pi * ((v - 0.5) * 0.316 / 0.0105 + u)))) + 0.14 * (k < 0.42) - 0.06 * (k > 0.42)

step = lambda n: np.linspace(0, 1, n + 1)
kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.56, 0.58, 0.56, 0.50], [
    Solid('face', face, step(6), step(6), (step(3), step(3)), (172, 172), face_zone, face_shade, detail=(1100, 1100)),
    Solid('back', back, step(5), step(5), (step(3), step(3)), (112, 112), back_zone, back_shade, detail=(760, 760)),
    Solid('rim', rim, step(24), step(5), (step(8), [0, 1 / 3, 2 / 3, 1]), (84, 24), IRON, rim_shade, copies=8, closed=True, detail=(3201, 100)),
    Solid('boss', boss, step(12), [0, .06, .30, .36, .48, .64, .82, 1], (step(6), [0, .30, .64, 1]), (54, 56), IRON, boss_shade, copies=4, detail=(1601, 420)),
    Solid('grip', grip, step(6), [0, .10, .22, .32, .68, .78, .90, 1], (step(3), [0, .3, .7, 1]), (32, 112), grip_zone, grip_shade, closed=True, detail=(160, 1200)),
], hides=(WOOD,))
