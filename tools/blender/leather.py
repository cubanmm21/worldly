"""The hard parts of leather gear, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/leather.py -- assets/models/leather.json

A buckle with its tongue and a turned stud, which every belt, strap, and pouch shares, and
the splinted shin guards and knee caps of the greaves. All lie flat: X runs around the body
to the wearer's left, Y up it, and Z off it, in metres, and the game bends them around the wearer.
Buckle, stud, and knee cap have their middle at 0; the shin stands at its height above the ground.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

METAL, HIDE = 0, 1
LEG = 0.07                                            # how far one radian reaches, as in wrap.ts
line = lambda d, w: np.exp(-(d / w) ** 2)
arch = lambda t: np.sqrt(np.clip(1 - t ** 2, 0, 1))   # a round bar, for t from -1 to 1

def rounded(u, v, wide, high, k):
    """A square made rounder: 0 leaves its corners, 0.5 makes a circle. Gives x, y, and how far in from the edge."""
    p, q = 2 * u - 1, 2 * v - 1
    x, y = wide * p * np.sqrt(1 - k * q * q), high * q * np.sqrt(1 - k * p * p)
    return x, y, np.minimum((1 - np.abs(p)) * wide, (1 - np.abs(q)) * high)

# --- The buckle: a frame of round bar, a tongue across it, and the strap seen through it. ---
BAR = 0.0066
def tongue(x, y): return (np.abs(y) < 0.0030 - 0.0010 * smooth(0, 0.020, x)) & (x > -0.0195) & (x < 0.0185)
def buckle(u, v, fine):
    x, y, d = rounded(u, v, 0.0205, 0.0235, 0.20)
    if not fine: z = 0.0052 - 0.0072 * (d < 1e-6)
    else:
        z = np.where(d < BAR, 0.0020 + 0.0042 * arch((d - BAR / 2) / (BAR / 2)), 0.0008)
        z = z + 0.0008 * line(np.abs(y) - 0.0165, 0.0011) * (d < BAR)          # filed rings on the bar
        t = 0.0034 + 0.0030 * smooth(0.004, 0.014, x) + 0.0014 * arch(y / 0.0030)
        z = np.where(tongue(x, y), np.maximum(z, t), z) - 0.004 * (d < 1e-6)
    return np.stack([x, y, z], -1)
def buckle_zone(u, v):
    x, y, d = rounded(u, v, 0.0205, 0.0235, 0.20)
    return np.where((d < BAR) | tongue(x, y), METAL, HIDE)
def buckle_shade(u, v):
    x, y, d = rounded(u, v, 0.0205, 0.0235, 0.20)
    return 0.22 * (buckle_zone(u, v) == HIDE) - 0.10 * smooth(0, 0.02, y) * (d < BAR)

# --- The stud: a turned foot with a round head. ---
def stud(u, v, fine):
    x, y, _ = rounded(u, v, 0.0095, 0.0095, 0.5)
    r = np.hypot(x, y) / 0.0095
    z = 0.0014 + 0.0050 * arch(r / 0.62) if fine else 0.0052 * (r < 0.9)
    if fine: z = z + 0.0012 * line(r - 0.82, 0.09)
    return np.stack([x, y, z - 0.002 * (r > 0.999)], -1)

# --- The shin: seven upright splints riveted to leather, held by two bands. ---
SPLINTS, SPAN, LOW = 7, 1.42 * LEG, 0.098
top = lambda x: 0.336 + 0.026 * np.cos(np.clip(x / SPAN, -1, 1) * np.pi / 2)
def shin_at(u, v):
    x = (2 * u - 1) * SPAN * (0.90 + 0.10 * smooth(0, 0.5, v))
    high = top(x) - LOW
    y = LOW + high * v
    t = (u * SPLINTS) % 1 * 2 - 1                      # -1 to 1 across each splint
    ends = np.minimum(v, 1 - v) * high
    return x, y, t, ends
def bands(y): return np.minimum(np.abs(y - 0.158), np.abs(y - 0.286))
def plated(t, ends): return (np.abs(t) < 0.80) & (ends > 0.0085 + 0.006 * np.abs(t) ** 2.5)
def rivet(t, y, ends):
    """Heads where a band or an end is riveted to a splint."""
    across = t * SPAN / SPLINTS
    r, off = 0.0032, np.minimum(bands(y), np.abs(ends - 0.0165))
    return 0.0024 * arch(np.minimum(1, np.hypot(across, off) / r))
def shin(u, v, fine):
    x, y, t, ends = shin_at(u, v)
    side = np.minimum(u, 1 - u) * 2 * SPAN
    if not fine: z = np.full_like(x, 0.0050)
    else:
        z = np.where(plated(t, ends), 0.0034 + 0.0030 * arch(t * 0.95) + 0.0010 * line(t, 0.16), 0.0012)
        z = np.where(bands(y) < 0.0075, 0.0064 + 0.0008 * line(bands(y) - 0.0060, 0.0010), z)
        z = z + rivet(t, y, ends)
        z = z + 0.0022 * line(np.minimum(ends, side) - 0.0028, 0.0022)         # the rolled leather edge
        for dx, dy, r in ((-0.03, 0.22, .012), (0.025, 0.19, .010), (0.01, 0.31, .011)): z = z - 0.0012 * np.exp(-((x - dx) ** 2 + (y - dy) ** 2) / r ** 2)
    z = z - 0.007 * (np.minimum(ends, side) < 1e-6)
    return np.stack([x, y, z], -1)
def shin_zone(u, v):
    x, y, t, ends = shin_at(u, v)
    metal = (plated(t, ends) & (bands(y) > 0.0075)) | (rivet(t, y, ends) > 0)
    return np.where(metal, METAL, HIDE)
def shin_shade(u, v):
    x, y, t, ends = shin_at(u, v)
    return 0.10 * np.sin(y * 90 + np.floor(u * SPLINTS) * 2.4) * (shin_zone(u, v) == METAL) + 0.16 * line(bands(y) - 0.0095, 0.0020)

# --- The knee: a beaten cap with a ridge and a rolled rim. ---
def knee(u, v, fine):
    x, y, d = rounded(u, v, 0.066, 0.050, 0.36)
    r = np.clip(np.hypot(x / 0.066, y / 0.050), 0, 1)
    z = 0.004 + 0.013 * (1 - r ** 2)
    if fine:
        z = z + 0.0030 * line(d - 0.0040, 0.0030) - 0.0018 * line(d - 0.0105, 0.0016)
        z = z + 0.0032 * line(x, 0.0045) * smooth(1.0, 0.55, r)
        for k in (-1, 1): z = z - 0.0020 * line(np.abs(x) - 0.020 - 0.012 * np.abs(y) / 0.05, 0.0024) * smooth(0.95, 0.6, r)
        for px in (-0.052, 0.052): z = z + 0.0026 * arch(np.minimum(1, np.hypot(x - px, y) / 0.0036))
    return np.stack([x, y, z - 0.008 * (d < 1e-6)], -1)

even = lambda n: np.linspace(0, 1, n)
kit.make(sys.argv[sys.argv.index('--') + 1], [('metal', 1, 0.36), ('hide', 0, 0.74)], [0.58, 0.46], [
    Solid('buckle', buckle, [0, .10, .5, .90, 1], [0, .10, .5, .90, 1], ([.05, .95], [.05, .95]), (22, 26), buckle_zone, buckle_shade, detail=(260, 300)),
    Solid('stud', stud, [0, .2, .8, 1], [0, .2, .8, 1], ([.1, .9], [.1, .9]), (14, 14), METAL, detail=(140, 140)),
    Solid('shin', shin, [0, .02, .14, .28, .42, .58, .72, .86, .98, 1], [0, .015, .33, .66, .985, 1], ([.02, .26, .5, .74, .98], [.015, .5, .985]), (84, 104), shin_zone, shin_shade, detail=(700, 800)),
    Solid('knee', knee, [0, .05, .27, .5, .73, .95, 1], [0, .06, .28, .5, .72, .94, 1], ([.05, .5, .95], [.05, .5, .95]), (56, 42), METAL, detail=(400, 320)),
], hides=(HIDE,), alone=True)
