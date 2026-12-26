"""Things that run along a bent line: the bars of a hilt, the limb of a bow, a staff, a haft.

`rod` gives the shape function of a Solid in kit.py. Points are in the space the
game holds things in: X to the wearer's left, Y up the handle, Z the way the
knuckles point. `wound` and `grain` are the relief of cord and of wood.
Depends on: numpy. Used by the weapons in this folder.
"""
import numpy as np

line = lambda d, w: np.exp(-(d / w) ** 2)
around = lambda n: np.linspace(0, 1, n + 1)

def curve(points, loop=False, skip=0, steps=400):
    """A smooth line through points, evenly spaced, and which way it runs. `skip` leaves out the first stretches."""
    p = np.array(points, float); n = len(p)
    at = (lambda i: p[i % n]) if loop else (lambda i: p[min(max(i, 0), n - 1)])
    out, t = [], np.linspace(0, 1, steps, endpoint=False)[:, None]
    for i in range(skip, n if loop else n - 1):
        a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    q = np.concatenate(out + [at(n if loop else n - 1)[None]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    way = np.gradient(q, axis=0)
    if loop: way[0] = way[-1] = way[0] + way[-1]
    return s / s[-1], q, way / np.linalg.norm(way, axis=1, keepdims=True)

def rod(points, size, side=(1, 0, 0), loop=False, skip=0, lying=False):
    """A bar along a line. size(s, a, fine) gives half its thickness along `side` and across it,
    s along the bar and a around it, both 0 to 1. `lying` runs u along it, so that `copies` repeat along it."""
    where, spots, ways = curve(points, loop, skip)
    def fn(u, v, fine):
        s, a = (u, v) if lying else (v, u)
        pick = lambda table: np.stack([np.interp(s, where, table[:, i]) for i in range(3)], -1)
        p, t = pick(spots), pick(ways)
        t = t / np.linalg.norm(t, axis=-1, keepdims=True)
        x = np.array(side, float) - t * (t @ np.array(side, float))[..., None]
        x = x / np.linalg.norm(x, axis=-1, keepdims=True)
        y = np.cross(t, x)
        rx, ry = size(s, a, fine)
        c, n = np.cos(2 * np.pi * a), np.sin(2 * np.pi * a)
        c, n = np.where(np.abs(c) < 1e-9, 0, c), np.where(np.abs(n) < 1e-9, 0, n)
        return p + x * (c * rx)[..., None] + y * (n * ry)[..., None]
    return fn

def lathe(low, high, rows):
    """Something turned on a lathe along Y: rows of (height 0 to 1, radius); relief(u, v) is added to the fine one."""
    hs, rs = np.array(rows, float).T
    def shaped(relief=None):
        def fn(u, v, fine):
            r = np.interp(v, hs, rs)
            if fine and relief: r = np.maximum(r + relief(u, v) * np.minimum(1, r / 0.004), 0)
            a = 2 * np.pi * u
            return np.stack([np.sin(a) * r, low + (high - low) * v + 0 * a, np.cos(a) * r], -1)
        return fn
    return shaped

def wound(a, s, turns, deep):
    """The relief of a cord wound around something."""
    return deep * np.abs(np.sin(np.pi * (s * turns + a))) ** 0.6

def grain(a, s, runs=3, deep=0.0004):
    """The relief of split wood: fibres along it, that swing a whole number of times so that the picture can repeat."""
    swing = 0.9 * np.sin(2 * np.pi * (s * runs + 0.1)) + 0.6 * np.sin(2 * np.pi * (s * (runs + 2) + 0.4))
    return deep * (np.sin(2 * np.pi * a * 7 + swing) + 0.6 * np.sin(2 * np.pi * a * 12 - swing * 1.7))
