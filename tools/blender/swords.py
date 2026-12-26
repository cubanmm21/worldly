"""Straight swords, made for Worldly in Blender 5.3: a double-edged blade, a cross guard, a wound grip, a wheel pommel.

    blender -b --factory-startup --python tools/blender/swords.py -- assets/models/longsword.json

The name of the file picks the sword from SWORDS. A new one is a new line there.
Shapes are written with X across the blade, Y through it, and Z along it; `held`
turns them the way the game holds them. Lengths are in metres from the hand.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

# long, wide: the blade; taper: how much narrower it gets; groove: how far the fuller runs, 0 to 1
# guard: half its width; rise: how far its arms bend to the blade; grip: how far it reaches below the hand
# point, sharp: where the blade starts to narrow to its point, and how straight it does (1 is straight)
# turns: of the cord; pommel: its radius; pixels: along the blade
SWORDS = {
    'longsword': dict(long=0.86, wide=0.036, taper=0.30, groove=0.64, guard=0.125, rise=0.018, grip=0.15, turns=17, pommel=0.0245, pixels=378),
    'armingsword': dict(long=0.66, wide=0.037, taper=0.40, groove=0.74, guard=0.095, rise=0.010, grip=0.066, turns=10, pommel=0.0225, pixels=290),
    'dagger': dict(long=0.272, wide=0.0235, taper=0.24, groove=0.50, point=0.50, sharp=1.5, guard=0.052, rise=0.010, grip=0.055, turns=9, pommel=0.0185, pixels=132),
}
OUT = sys.argv[sys.argv.index('--') + 1]
S = SWORDS[os.path.splitext(os.path.basename(OUT))[0]]
STEEL, BRASS, HIDE = 0, 1, 2
POINT, SHARP = S.get('point', 0.86), S.get('sharp', 1.9)
MATERIALS = [('steel', 1, 0.3), ('brass', 1, 0.36), ('hide', 0, 0.8)]
held = lambda x, y, z: np.stack([y, z, x], -1)

def blade(u, v, fine):
    z = 0.052 + v * (S['long'] + 0.008)
    tip = np.clip((v - POINT) / (1 - POINT), 0, 1)
    w = S['wide'] * (1 - S['taper'] * v) * np.sqrt(np.clip(1 - tip ** SHARP, 0, 1))
    side = np.cos(2 * np.pi * u)                      # 1 at one edge, -1 at the other
    x = np.sign(side) * np.abs(side) ** 0.9
    a = np.abs(x)
    thick = 0.0052 * (1 - 0.45 * v)
    prof = np.where(a < 0.78, 1 - 0.42 * (a / 0.78) ** 1.6, 0.58 * (1 - (a - 0.78) / 0.22))
    if fine:
        run = 1 - smooth(S['groove'] - 0.04, S['groove'] + 0.04, v)
        prof = prof - 0.55 * (1 - smooth(0.20, 0.30, a)) * run + 0.06 * np.exp(-((a - 0.32) / 0.035) ** 2) * run
        nick = np.zeros_like(v)
        for p, s, d in [(0.31, 1, .05), (0.47, -1, .07), (0.55, 1, .04), (0.72, -1, .05), (0.78, 1, .06)]:
            nick += d * np.exp(-((v - p) / 0.004) ** 2) * (x * s > 0.7)
        w = w * (1 - nick)
    n = np.sin(2 * np.pi * u)
    y = np.sign(n) * thick * np.clip(prof, 0, None) * np.clip(1 - tip ** 3, 0.02, 1)
    return held(x * np.maximum(w, 0.0007), np.where(np.abs(n) < 1e-6, 0, y), z)
def blade_shade(u, v):
    """A bright ground edge, a calm flat, and a dark fuller."""
    a = np.abs(np.cos(2 * np.pi * u)) ** 0.9
    run = v < S['groove']
    return -(0.31 * (a > 0.80) + 0.04 * (a <= 0.80) - 0.18 * ((a < 0.24) & run) + 0.12 * ((np.abs(a - 0.31) < 0.05) & run))

def guard(u, v, fine):
    s = (v - 0.5) * 2
    a = np.abs(s)
    r = 0.0078 - 0.0022 * smooth(0.0, 0.6, a) + 0.0042 * smooth(0.72, 0.93, a)
    r = r * np.sqrt(np.clip(1 - np.clip((a - 0.955) / 0.045, 0, 1) ** 2, 0, 1))
    block = 1 - smooth(0.10, 0.17, a)
    ry, rz = r * (1 + 0.55 * block), r * (1 + 0.35 * block)
    c, n = np.cos(2 * np.pi * u), np.sin(2 * np.pi * u)
    p = 5.0 if fine else 4.0                          # a square section with soft corners
    k = np.minimum((np.abs(c) ** p + np.abs(n) ** p) ** (-1 / p), 1.22)
    if fine:
        for q in (0.70, 0.74): k = k * (1 + 0.16 * np.exp(-((a - q) / 0.011) ** 2))      # turned rings before each end
        k = k * (1 - 0.13 * np.exp(-((a - 0.72) / 0.008) ** 2))
        face = np.abs(c) > 0.80
        k = k * (1 - 0.10 * face * np.exp(-((a - 0.115) / 0.010) ** 2))                  # a cut line round the block
        k = k * (1 - 0.12 * face * block * (np.abs(np.abs(s) * 9 + np.abs(n) * 1.1 - 0.62) < 0.13))  # a lozenge
    return held(s * S['guard'], c * k * ry, 0.050 + S['rise'] * a ** 2.2 + n * k * rz)

def grip(u, v, fine):
    z = -S['grip'] + 0.004 + v * (S['grip'] + 0.040)
    r = 0.0122 + 0.0022 * np.exp(-((v - 0.52) / 0.16) ** 2) - 0.0012 * v
    if fine:
        r = r + 0.0011 * np.abs(np.sin(np.pi * ((v * S['turns'] + u) % 1))) ** 0.6       # the leather cord
        for q in (0.03, 0.50, 0.97):                                                     # raised bands
            r = r + 0.0021 * np.exp(-((v - q) / 0.014) ** 4) + 0.0004 * (np.abs(v - q) < 0.014) * np.sin(u * 2 * np.pi * 14 + v * 700)
    else:
        for q in (0.03, 0.50, 0.97): r = r + 0.0014 * (np.abs(v - q) < 0.02)
    return held(np.cos(2 * np.pi * u) * r * 1.12, np.sin(2 * np.pi * u) * r * 0.92, z)

def pommel(u, v, fine):                               # a wheel, seen from the flat side
    R = S['pommel']
    h = np.array([0, .35, .62, .80, .95, 1, 1, .95, .80, .62, .35, 0]); d = np.array([1.12, 1.12, 1.0, .72, .62, .34, -.34, -.62, -.72, -1.0, -1.12, -1.12])
    rr, dd = np.interp(v * 11, np.arange(12), h), np.interp(v * 11, np.arange(12), d)
    if fine:
        out = np.sign(dd)
        dd = dd - out * 0.20 * (np.abs(rr - 0.40) < 0.09) * (np.abs(dd) > .9)            # a sunk ring
        star = np.abs(((u * 8) % 1) - 0.5) * 2
        dd = dd - out * 0.17 * (rr < 0.27) * (rr > 0.06) * (star < 0.32)                 # a small cut star
        rr = rr * (1 + 0.012 * np.sin(u * 2 * np.pi * 36) * (rr > .97))
    return held(np.cos(2 * np.pi * u) * rr * R, dd * R * 0.51, -S['grip'] - R * 0.82 + np.sin(2 * np.pi * u) * rr * R)

def nut(u, v, fine):
    r = np.where(v < 0.55, 0.0052, 0.0052 * np.sqrt(np.clip(1 - ((v - 0.55) / 0.45) ** 2, 0, 1)))
    return held(np.cos(2 * np.pi * u) * r, np.sin(2 * np.pi * u) * r, -S['grip'] - R_NUT - v * 0.007)
R_NUT = S['pommel'] * 1.755

around = lambda n: np.linspace(0, 1, n + 1)
kit.make(OUT, MATERIALS, [0.62, 0.55, 0.45], [
    Solid('blade', blade, around(8), [0, .2, .42, .64, .86, .93, .975, 1] if POINT > 0.8 else [0, .25, POINT, .70, .84, .94, .985, 1], (around(4), [0, .5, .86, 1]), (56, S['pixels']), STEEL, blade_shade, copies=2, closed=True, sharp=38, detail=(128, 900)),
    Solid('guard', guard, around(8), [0, .03, .11, .15, .28, .415, .45, .55, .585, .72, .85, .89, .97, 1], (around(4), [0, .3, .7, 1]), (62, round(1504 * S['guard'])), BRASS, closed=True, sharp=38, detail=(160, 700)),
    Solid('grip', grip, around(8), [0, .055, .25, .475, .525, .75, .945, 1], (around(5), [0, 1]), (62, round(968 * (S['grip'] + 0.04))), HIDE, closed=True, detail=(160, 700)),
    Solid('pommel', pommel, around(14), np.array([0, 2, 3, 4, 5, 6, 7, 8, 9, 11]) / 11, (around(7), np.array([0, 3, 8, 11]) / 11), (60, 188), BRASS, closed=True, sharp=38, detail=(360, 440)),
    Solid('nut', nut, around(6), [0, .5, .85, 1], (around(3), [0, 1]), (30, 24), BRASS, closed=True, detail=(48, 40)),
], hides=(HIDE,), seed=7)
