"""Straw sandals over split-toed socks, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/sandals.py -- assets/models/sandals.json

The wearer's left foot, in the space of a leg: X to the outside, Y up, Z to the toes,
in metres. Everyone's feet have the same size (FOOT in src/ui/stage/figure/body.ts).
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

STRAW, SOCK = 0, 1
line = lambda d, w: np.exp(-(d / w) ** 2)
dome = lambda q: np.sqrt(np.clip(1 - q, 0, 1))
# From heel to toe: place, half width, height, and middle, as in body.ts.
FOOT = np.array([(-0.066, 0, .050, 0), (-0.064, .020, .066, 0), (-0.058, .031, .078, 0), (-0.045, .038, .096, 0), (-0.020, .042, .112, 0), (.030, .044, .104, .002), (.080, .052, .074, .005), (.130, .050, .058, .005), (.165, .032, .046, .001), (.180, 0, .030, 0)])
SOLE = 0.016                                           # how high the foot stands on the straw
CLEFT = -0.012                                         # the gap beside the big toe, which is on the inside

def foot_at(z):
    return tuple(np.interp(z, FOOT[:, 0], FOOT[:, k]) for k in (1, 2, 3))
ROPES = [(0.100, 0.018), (0.028, -0.010)]              # where the ropes cross the foot, and how much they slant to the ankle
def rope(x, z):
    """How deep a point is in a rope over the foot, and how far along it."""
    d = np.min([np.abs(z - at - lean * np.abs(x) / 0.045) for at, lean in ROPES], 0)
    thong = np.where((z > 0.098) & (z < 0.158), np.abs(x - CLEFT * smooth(0.10, 0.125, z)), 1.0)      # from between the toes to the first rope
    return np.minimum(d, thong)
def sock(u, v, fine):
    z = np.interp(v, np.linspace(0, 1, len(FOOT)), FOOT[:, 0]); a = (u - 0.5) * 2 * np.pi
    half, high, mid = foot_at(z)
    s, c = np.sin(a), np.cos(a)
    lift = np.where(half <= 0, 0.6, np.where(c > 0, 0.35 + 0.65 * c, 0.35 * (1 + c * 1.6)))
    x = mid + s * half
    y = np.maximum(SOLE * 0.8, lift * (high + SOLE * 0.4) + SOLE * 0.55 * smooth(0.5, -0.2, c))
    y = np.where(half <= 0, 0.7 * high, y)             # heel and toe each end in one point
    if fine:
        top = smooth(-0.1, 0.3, c)
        y = y - 0.0090 * line(x - CLEFT, 0.0036) * smooth(0.112, 0.135, z) * top                       # the split toe
        y = y + 0.0062 * dome((rope(x, z) / 0.0062) ** 2) * top
        y = y + 0.0012 * np.sin((x * 0.8 + z) * 900) * (rope(x, z) < 0.0060) * top                    # twisted
        y = y - 0.0010 * line(x - 0.004, 0.0016) * (z < 0.09) * (rope(x, z) > 0.007) * top              # a seam down the middle
    return np.stack([x, y, z], -1)
def sock_zone(u, v):
    z = np.interp(v, np.linspace(0, 1, len(FOOT)), FOOT[:, 0]); a = (u - 0.5) * 2 * np.pi
    half, _, mid = foot_at(z)
    return np.where((rope(mid + np.sin(a) * half, z) < 0.0062) & (np.cos(a) > -0.05), STRAW, SOCK)
def sock_shade(u, v):
    z = np.interp(v, np.linspace(0, 1, len(FOOT)), FOOT[:, 0]); a = (u - 0.5) * 2 * np.pi
    half, _, mid = foot_at(z); x = mid + np.sin(a) * half
    r = rope(x, z)
    return 0.32 * (line(x - CLEFT, 0.0030) * (z > 0.118) * (r > 0.006)) + 0.16 * smooth(0.0110, 0.0062, r) * (r > 0.0062) + 0.10 * (np.cos(a) < 0.1) + 0.12 * (np.sin((x * 0.8 + z) * 900) < -0.2) * (r < 0.0062)

def sole(u, v, fine):
    """A mat of plaited straw with a rolled edge. u runs around it, v from its middle below, out, and to its middle above."""
    a = (u - 0.5) * 2 * np.pi
    long, wide = 0.127, 0.0525
    far, y = np.interp(v, [0, .30, .46, .54, .62, .70, 1], [0, .96, 1.03, 1.05, 1.03, .96, 0]), np.interp(v, [0, .30, .46, .54, .62, .70, 1], [.0015, .0015, .004, .010, .0165, .0195, .0185])
    c, s = np.cos(a), np.sin(a)
    z = 0.057 + c * long * far
    w = wide * (1 + 0.10 * c) * np.abs(s) ** 0.85 * np.sign(s)
    x = 0.004 + w * far
    if fine:
        plait = np.abs(np.sin(z * 330 + 1.2 * np.sin(x * 260)))
        y = y + 0.0014 * plait * (v > 0.62)
        grow = 0.0022 * np.abs(np.sin(a * 24 + v * 9)) * line(v - 0.54, 0.13)
        x, z = x + s * grow, z + c * grow
    return np.stack([x, y, z], -1)
def sole_shade(u, v): return 0.16 * smooth(0.5, 0.3, v) + 0.10 * (np.sin((u - 0.5) * 2 * np.pi * 48) > 0.5) * (v > 0.35) * (v < 0.70)

def loops(side):
    """The rope from the side of the sole up to the ropes over the foot, and on to the ankle."""
    path = np.array([(side * .050 + .004, .012, .070), (side * .0475 + .003, .036, .048), (side * .046, .062, .016), (side * .043, .084, -.014), (side * .034, .098, -.036), (0, .103, -.055)])
    def fn(u, v, fine):
        p = np.stack([np.interp(v * 5, np.arange(6), path[:, k]) for k in range(3)], -1)
        f = np.stack([np.interp(np.clip(v * 5 + .3, 0, 5), np.arange(6), path[:, k]) - np.interp(np.clip(v * 5 - .3, 0, 5), np.arange(6), path[:, k]) for k in range(3)], -1)
        f = f / np.linalg.norm(f, axis=-1, keepdims=True)
        m = np.cross(f, np.array([side * 1.0, 0.2, 0.0])); m = m / np.linalg.norm(m, axis=-1, keepdims=True); n = np.cross(m, f)
        r = 0.0062 + (0.0012 * np.sin(2 * np.pi * (v * 26 + u * 2)) if fine else 0); q = 2 * np.pi * u
        return p + m * (np.cos(q) * r)[..., None] + n * (np.sin(q) * r)[..., None]
    return fn

even = lambda n: np.linspace(0, 1, n + 1)
kit.make(sys.argv[sys.argv.index('--') + 1], [('straw', 0, 0.85), ('sock', 0, 0.85)], [0.60, 0.74], [
    Solid('sock', sock, even(12), even(9), (even(6), [0, .222, .444, .667, .889, 1]), (112, 108), sock_zone, sock_shade, closed=True, detail=(500, 600)),
    Solid('sole', sole, even(14), [.30, .46, .62, .72], (even(8), [.30, .62, .72]), (190, 30), STRAW, sole_shade, detail=(900, 240)),
    Solid('outer', loops(1), even(5), even(5), ([0, .5, 1], [0, .5, 1]), (18, 66), STRAW, closed=True, detail=(60, 400)),
    Solid('inner', loops(-1), even(5), even(5), ([0, .5, 1], [0, .5, 1]), (18, 66), STRAW, closed=True, detail=(60, 400)),
], hides=(STRAW, SOCK), seed=9)
