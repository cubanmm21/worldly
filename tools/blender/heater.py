"""A heater shield, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/heater.py -- assets/models/heater.json

A curved board with a painted face in raised gesso, an iron rim set with studs, a
quilted pad behind, and a strap for the hand. X across, Y up, Z out from the hand.
The first two materials are the paint of the field and of the arms on it, so an
item's colours make the coat of arms.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

FIELD, ARMS, IRON, HIDE = 0, 1, 2, 3
MATERIALS = [('field', 0, 0.55), ('arms', 0, 0.45), ('iron', 1, 0.36), ('hide', 0, 0.8)]
WIDE, LOW, TALL = 0.205, -0.3, 0.53
BACK, FRONT = 0.086, 0.100                            # how far the back and the face are from the hand: room for a gauntlet and its cuff
line = lambda d, w: np.exp(-(d / w) ** 2)
half = lambda v: np.where(v > 0.62, WIDE, WIDE * np.power(np.clip(np.sin(np.clip(v / 0.62, 0, 1) * np.pi / 2), 0, 1), 0.72))
bend = lambda x: -1.15 * x * x                        # it wraps around whoever stands behind it

def spots(x, y, places, r):
    z = np.zeros_like(x)
    for px, py in places: z = np.maximum(z, r * 0.8 * np.sqrt(np.clip(1 - ((x - px) ** 2 + (y - py) ** 2) / r ** 2, 0, 1)))
    return z
BOLTS = [(s * 0.030, y) for s in (-1, 1) for y in (-0.115, 0.075)]

def flat(u, v): return (u - 0.5) * 2 * half(v), LOW + 0.02 + TALL * v
def chevron(x, y): return np.abs(y - (0.028 - np.abs(x) * 0.80)) - 0.036     # below 0 inside it
def star(x, y):
    """An eight-pointed star above the chevron."""
    x, y = x, y - 0.150
    r, t = np.hypot(x, y), np.arctan2(x, y)
    return r - (0.020 + 0.016 * np.abs(np.cos(t * 4)) ** 3)
def crescents(x, y):
    """Two small roundels at the sides of the star."""
    return np.hypot(np.abs(x) - 0.115, y - 0.150) - 0.021
def arms(x, y): return np.minimum(np.minimum(chevron(x, y), star(x, y)), crescents(x, y))
def lattice(x, y):
    """The field is patterned with lozenges, a dot in each, as gesso was."""
    p, q = (x + y) / 0.040, (x - y) / 0.040
    near = np.minimum(np.abs(p - np.round(p)), np.abs(q - np.round(q))) * 0.040
    dot = np.hypot(p - np.floor(p) - 0.5, q - np.floor(q) - 0.5) * 0.040
    return near, dot
CUTS = [(-0.075, 0.095, 0.9, 0.045), (0.09, -0.02, -0.7, 0.050), (0.01, -0.145, 1.2, 0.030), (0.145, 0.105, 1.1, 0.026)]
def cut(x, y):
    d = np.zeros_like(x)
    for cx, cy, turn, long in CUTS:
        p, q = (x - cx) * np.cos(turn) + (y - cy) * np.sin(turn), -(x - cx) * np.sin(turn) + (y - cy) * np.cos(turn)
        d = np.maximum(d, line(q, 0.0020) * smooth(long, long * 0.5, np.abs(p)))
    return d

def face(u, v, fine):
    x, y = flat(u, v)
    z = FRONT + bend(x) + 0.008 * np.exp(-(x / 0.05) ** 2)
    if fine:
        d = arms(x, y); near, dot = lattice(x, y)
        field = smooth(0.004, 0.008, d)
        z = z + 0.0030 * smooth(0.0015, -0.0025, d) - 0.0012 * line(d + 0.0085, 0.0022)
        z = z - 0.0010 * line(near, 0.0022) * field + 0.0013 * smooth(0.0052, 0.0030, dot) * field
        z = z + spots(x, y, BOLTS, 0.0062) - 0.0022 * cut(x, y)
    return np.stack([x, y, z], -1)
def face_zone(u, v):
    x, y = flat(u, v)
    k = np.where(arms(x, y) < 0, ARMS, FIELD)
    k = np.where(cut(x, y) > 0.55, HIDE, k)           # blows went through the paint to the wood
    return np.where(spots(x, y, BOLTS, 0.0062) > 0, IRON, k)
def face_shade(u, v):
    x, y = flat(u, v)
    d, (near, dot) = arms(x, y), lattice(x, y)
    worn = 0.16 * smooth(0.024, 0.0, (WIDE - np.abs(x)) * (v > 0.5) + 1 * (v <= 0.5)) + 0.12 * smooth(0.35, 0.0, v)
    return worn - 0.10 * (dot < 0.0045) * (d > 0.006) + 0.07 * (near < 0.0016) * (d > 0.006) - 0.10 * (y - 0.0) + 0.25 * (np.abs(d - 0.0015) < 0.0016)

def back(u, v, fine):
    x, y = flat(1 - u, v)                             # seen from behind, right is left
    z = BACK + bend(x) + 0 * y
    if fine:
        board = (x + 0.0275) / 0.055
        z = z + 0.0022 * line((board - np.round(board)) * 0.055, 0.0022)
        px, py = np.abs(x) - 0.092, np.abs(y + 0.02) - 0.110
        pad = smooth(0.004, -0.010, np.maximum(px, py))
        seams = np.minimum(np.abs((x + y) / 0.045 % 1 - 0.5), np.abs((x - y) / 0.045 % 1 - 0.5)) * 0.045
        z = z - pad * (0.0085 - 0.0050 * line(seams, 0.0045)) - spots(x, y, BOLTS, 0.0070)
    return np.stack([x, y, z], -1)
def back_zone(u, v):
    x, y = flat(1 - u, v)
    pad = np.maximum(np.abs(x) - 0.092, np.abs(y + 0.02) - 0.110) < -0.003
    return np.where(spots(x, y, BOLTS, 0.0070) > 0, IRON, np.where(pad, FIELD, HIDE))

# --- The rim: up the left side, along the top, and down the right, in eighths that share one picture. ---
def edge(u):
    t = u * 8
    v = np.where(t < 3, t / 3, np.where(t < 5, 1.0, (8 - t) / 3))
    v = np.where((t < 3) | (t > 5), climb(np.clip(v, 0, 1)), v)
    x = np.where(t < 3, -half(v), np.where(t < 5, (t - 4) * WIDE, half(v)))
    return x, LOW + 0.02 + TALL * v
FINE_V = np.linspace(0, 1, 4000)
LONG = np.concatenate([[0], np.cumsum(np.hypot(np.diff(half(FINE_V)), TALL * np.diff(FINE_V)))])
climb = lambda s: np.interp(s * LONG[-1], LONG, FINE_V)   # evenly along the edge, not in height
def rim(u, v, fine):
    x, y = edge(u)
    e = 1e-4
    (x0, y0), (x1, y1) = edge(np.clip(u - e, 0, 1)), edge(np.clip(u + e, 0, 1))
    n = np.stack([y0 - y1, x1 - x0], -1); n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    corner = np.minimum(np.abs(u - 3 / 8), np.abs(u - 5 / 8)) < 2 * e
    grow = np.where(corner, 1.41, 1.0)
    turn = v * 2 * np.pi
    k = (np.abs(np.cos(turn)) ** 3 + np.abs(np.sin(turn)) ** 3) ** (-1 / 3)
    out, up = 0.0100 * np.cos(turn) * k, 0.0125 * np.sin(turn) * k
    if fine:
        s = u * 8 % 1
        for c in (0.25, 0.75):
            stud = np.clip(1 - (((s - c) * 0.2) ** 2 + (out * 1.0) ** 2) / 0.0062 ** 2, 0, 1)
            up = up + 0.0045 * np.sqrt(stud) * (np.sin(turn) > 0)
        up = up - 0.0018 * line((s - 0.5) * 0.2, 0.0022) * np.sin(turn)
    return np.stack([x + n[..., 0] * out * grow, y + n[..., 1] * out * grow, (BACK + FRONT) / 2 + bend(x) + up], -1)
def rim_shade(u, v): return 0.45 * (np.abs(u * 8 % 1 - 0.5) < 0.012)

def strap(u, v, fine):
    y = (v - 0.5) * 2 * 0.098
    lift = np.sqrt(np.clip(1 - np.abs(y / 0.098) ** 2.6, 0, 1))
    z = BACK - 0.004 - (BACK - 0.004) * lift
    turn = u * 2 * np.pi
    k = (np.abs(np.cos(turn)) ** 4 + np.abs(np.sin(turn)) ** 4) ** (-1 / 4)
    x, off = 0.0125 * np.cos(turn) * k, 0.0040 * np.sin(turn) * k
    if fine: off = off - 0.0012 * line(np.abs(x) - 0.0090, 0.0012) * np.sign(np.sin(turn)) * (np.sin(v * 2 * np.pi * 26) > -0.2)
    return np.stack([x, y - 0.0 * off, z + off], -1)

nodes = [i / 8 + j / 32 for i in (0, 1, 2) for j in range(4)] + [3 / 8, 7 / 16, 4 / 8, 9 / 16] + [i / 8 + j / 32 for i in (5, 6, 7) for j in range(4)] + [1]
FACE = ([0, .12, .30, .5, .70, .88, 1], [0, .03, .09, .20, .36, .62, 1])
solids = [
    Solid('face', face, *FACE, ([0, .5, 1], [0, .06, .25, .62, 1]), (140, 180), face_zone, face_shade, detail=(900, 1100)),
    Solid('back', back, [0, .2, .5, .8, 1], [0, .04, .16, .36, .62, 1], ([0, .5, 1], [0, .06, .25, .62, 1]), (90, 116), back_zone, detail=(600, 700)),
    Solid('rim', rim, nodes, np.linspace(0, 1, 6), ([0, 1 / 8, 2 / 8, 3 / 8, 5 / 8, 6 / 8, 7 / 8, 1], [0, 1 / 3, 2 / 3, 1]), (68, 22), IRON, rim_shade, copies=8, closed=True, detail=(2401, 90)),
    Solid('strap', strap, np.linspace(0, 1, 5), [0, .06, .18, .5, .82, .94, 1], ([0, .5, 1], [0, .2, .8, 1]), (22, 70), HIDE, closed=True, detail=(120, 700)),
]
kit.make(sys.argv[sys.argv.index('--') + 1], MATERIALS, [0.56, 0.62, 0.60, 0.44], solids, hides=(HIDE,))
