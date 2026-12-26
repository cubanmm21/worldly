"""A riding sabre, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/sabre.py -- assets/models/sabre.json

A curved blade with one edge, a fuller, and a broader last third; a cross guard with
drooping, beaded ends and a leaf along the blade; a grip that turns forward into a cap
with a ring. X runs through the blade, Y along it, and Z towards the edge, as the hand holds it.
Depends on: kit.py.
"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import Solid, smooth

STEEL, BRASS, HIDE = 0, 1, 2
LOW, LONG, WIDE, THICK = 0.050, 0.715, 0.0265, 0.0050  # where the blade starts, its length, half its width, half its back
line = lambda d, w: np.exp(-(d / w) ** 2)
# How far it swings from a straight line, by height: a little forward, then well back.
BEND = np.polyfit([0.05, 0.16, 0.26, 0.36, 0.46, 0.62, 0.765], [0, 0.012, 0.018, 0.017, 0.008, -0.036, -0.112], 4)
turn = lambda u: (np.cos(2 * np.pi * u), np.sin(2 * np.pi * u))

def blade(u, v, fine):
    y = LOW + v * LONG
    c, n = turn(u)                                     # c: 1 at the edge, -1 at the back
    x = np.sign(c) * np.abs(c) ** 0.9
    tip = np.clip((v - 0.80) / 0.20, 0, 1)
    w = WIDE * (1 + 0.22 * smooth(0.45, 0.76, v)) * np.sqrt(np.clip(1 - tip ** 1.7, 0, 1))
    prof = np.interp(x, [-1, -0.94, -0.3, 0.45, 1], [0.70, 1.0, 0.86, 0.60, 0.0])
    if fine:
        run = 1 - smooth(0.60, 0.68, v)
        prof = prof - 0.36 * smooth(-0.76, -0.66, x) * smooth(-0.02, -0.12, x) * run          # the wide fuller
        prof = prof + 0.10 * line(x + 0.01, 0.04) * run - 0.25 * line(x + 0.86, 0.035) * (v < 0.74)
        nick = sum(d * line(v - p, 0.004) for p, d in ((.36, .06), (.52, .05), (.58, .08), (.71, .05))) * (x > 0.7)
        w = w * (1 - nick)
    slope = np.polyval(np.polyder(BEND), y); k = 1 / np.sqrt(1 + slope ** 2)
    off = x * np.maximum(w, 0.0007) - 0.55 * (WIDE * 1.22 - w) * tip                          # the point lies near the back
    thick = THICK * (1 - 0.45 * v) * np.clip(1 - tip ** 3, 0.02, 1)
    side = np.where(np.abs(n) < 1e-6, 0, np.sign(n)) * thick * np.clip(prof, 0, None)
    return np.stack([side, y - off * slope * k, np.polyval(BEND, y) + off * k], -1)
def blade_shade(u, v):
    c, _ = turn(u); x = np.sign(c) * np.abs(c) ** 0.9
    run = v < 0.63
    # A line of watered steel wanders along the edge.
    wave = 0.66 + 0.05 * np.sin(v * 60) + 0.03 * np.sin(v * 143 + 1)
    return -(0.30 * (x > wave) + 0.05 * (x <= wave) - 0.20 * ((x > -0.70) & (x < -0.08) & run) + 0.12 * ((np.abs(x + 0.01) < 0.05) & run) + 0.10 * (x < -0.9))

def guard(u, v, fine):
    s = (v - 0.5) * 2; a = np.abs(s); c, n = turn(u)
    r = 0.0080 - 0.0026 * smooth(0.0, 0.55, a) + 0.0044 * smooth(0.76, 0.88, a)
    r = r * np.sqrt(np.clip(1 - np.clip((a - 0.90) / 0.10, 0, 1) ** 2, 0, 1))
    k = np.minimum((np.abs(c) ** 4 + np.abs(n) ** 4) ** -0.25, 1.2)
    if fine:
        for q in (0.70, 0.75): k = k * (1 + 0.18 * line(a - q, 0.014))
        k = k * (1 - 0.14 * line(a - 0.725, 0.010)) * (1 - 0.09 * (a > 0.80) * (np.abs(np.sin(u * 2 * np.pi * 4)) < 0.25))
        k = k * (1 - 0.10 * (np.abs(c) > 0.8) * (np.abs(np.abs(n) * 0.9 - 0.30) < 0.09) * (a < 0.62) * (a > 0.22))
    return np.stack([c * k * r * 1.15, 0.0575 - 0.0120 * a ** 2.4 + n * k * r, s * 0.074], -1)

def leaf(u, v, fine):
    """The lozenge over the middle of the guard, on both faces, that grips the blade."""
    c, n = turn(u); s = (v - 0.5) * 2
    w = np.clip(1 - np.abs(s), 0, 1) ** 0.75
    z = np.sign(c) * np.abs(c) ** 0.8 * 0.0170 * w
    x = np.sign(n) * np.abs(n) ** 0.5 * 0.0128 * w ** 0.45
    if fine:
        edge = w * (1 - np.abs(c) ** 0.8)
        x = x * (1 - 0.12 * line(edge - 0.22, 0.05) - 0.14 * (np.hypot(z / 0.0044, s * 0.034 / 0.0062) < 1) * (np.hypot(z / 0.0026, s * 0.034 / 0.0040) > 1))
    return np.stack([np.where(np.abs(n) < 1e-6, 0, x), 0.0600 + s * 0.034, z], -1)

def spine(t):
    """The middle of the grip, from the guard (0) to where the cap ends (1), and the way it runs."""
    y = np.interp(t, [0, .5, .72, .86, 1], [0.048, -0.014, -0.044, -0.062, -0.072])
    z = 0.034 * smooth(0.50, 1.10, t) * 1.25
    return y, z
def handle(u, t, r_x, r_z):
    c, n = turn(u); y, z = spine(t); y1, z1 = spine(np.clip(t + 0.01, 0, 1.01)); y0, z0 = spine(t - 0.01)
    dy, dz = y1 - y0, z1 - z0; k = np.hypot(dy, dz) + 1e-9
    return np.stack([n * r_x, y + c * r_z * dz / k * -1 * -1, z - c * r_z * dy / k], -1)
def grip(u, v, fine):
    t = v * 0.80
    r = 0.0122 + 0.0016 * line(v - 0.5, 0.25)
    if fine:
        r = r + 0.0011 * np.abs(np.sin(np.pi * ((v * 11 + u) % 1))) ** 0.6
        for q in (0.03, 0.97): r = r + 0.0018 * line(v - q, 0.018)
    return handle(u, t, r, r * 1.16)
def cap(u, v, fine):
    t = 0.76 + v * 0.24
    r = np.interp(v, [0, .12, .2, .55, .8, .93, 1], [.0145, .0152, .0138, .0158, .0140, .0085, 0])
    if fine:
        r = r * (1 - 0.10 * line(v - 0.17, 0.03) + 0.06 * line(v - 0.07, 0.03))
        r = r * (1 - 0.07 * (np.abs(np.sin(u * 2 * np.pi * 4)) < 0.22) * (v > 0.28) * (v < 0.88))
    return handle(u, t, r, r * 1.12)
RING = (-0.0835, 0.0440, 0.0098)                        # middle: height and forward; radius
def ring(u, v, fine):
    a = v * 2 * np.pi; c, n = turn(u); r = 0.0027 * (1 + (0.12 * np.sin(a * 14) if fine else 0))
    return np.stack([n * r, RING[0] + np.cos(a) * (RING[2] + c * r), RING[1] + np.sin(a) * (RING[2] + c * r)], -1)

around = lambda n: np.linspace(0, 1, n + 1)
# The blade and the leaf already face outwards. They are too thin for Blender to tell, so they are not `closed`.
kit.make(sys.argv[sys.argv.index('--') + 1], [('steel', 1, 0.3), ('brass', 1, 0.36), ('hide', 0, 0.8)], [0.64, 0.58, 0.48], [
    Solid('blade', blade, around(8), [0, .14, .28, .42, .54, .65, .76, .86, .94, .98, 1], (around(4), [0, .3, .55, .78, 1]), (96, 306), STEEL, blade_shade, sharp=38, detail=(200, 900)),
    Solid('guard', guard, around(6), [0, .035, .10, .15, .32, .5, .68, .85, .90, .965, 1], (around(4), [0, .12, .5, .88, 1]), (56, 78), BRASS, closed=True, sharp=50, detail=(160, 700)),
    Solid('leaf', leaf, around(6), [0, .25, .5, .75, 1], (around(4), [0, .5, 1]), (52, 34), BRASS, sharp=40, detail=(240, 240)),
    Solid('grip', grip, around(8), [0, .3, .6, .82, 1], (around(4), [0, .6, 1]), (54, 52), HIDE, closed=True, detail=(160, 500)),
    Solid('cap', cap, around(8), [0, .14, .22, .55, .82, 1], (around(4), [0, .6, 1]), (54, 26), BRASS, closed=True, sharp=50, detail=(240, 200)),
    Solid('ring', ring, around(4), around(8), (around(3), around(4)), (12, 40), BRASS, closed=True, detail=(60, 300)),
], hides=(HIDE,), seed=9)
