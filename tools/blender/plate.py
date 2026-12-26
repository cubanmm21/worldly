"""A knight's suit of plate, made for Worldly in Blender 5.3.

    blender -b --factory-startup --python tools/blender/plate.py -- assets/models/plate.json

Every plate is modelled flat, as if the body were unrolled: X runs around it, Y
up it, and Z off it, in metres. The game lays each one around the body, arm, or
leg of whoever wears it (src/ui/stage/figure/wrap.ts), so one suit fits everyone.
Plates that come in pairs or in halves are made once and mirrored.

A plate is an outline, a curve, and small things: rolled rims, flutes, rivets,
gilt borders, straps. To make another kind of armour, write another list.
Depends on: kit.py.
"""
import os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import smooth

T0 = time.time()
OUT = sys.argv[sys.argv.index('--') + 1]
FINE = 420                                            # pixels for each metre: like the longsword
GAP = 6                                               # pixels between parts while baking
STEEL, GILT, HIDE = 0, 1, 2
MATERIALS = [('steel', 1, 0.28), ('gilt', 1, 0.34), ('hide', 0, 0.8)]
TORSO, ARM, LEG, FOOT = 0.14, 0.055, 0.07, 0.05       # how far one radian reaches, as in wrap.ts
rng = np.random.default_rng(11)
line = lambda d, w: np.exp(-(d / w) ** 2)
const = lambda c: (lambda t: np.full_like(t, c))

class Plate:
    """`across` and `up` give the two ends of each row and column, in metres.

    rims: how thick the rolled edge is on each side (l, r, b, t), 0 for a plain cut edge, None for no edge.
    curve(x, y): how the whole plate swells. fine(x, y, d): small relief. zone(x, y, d): what each pixel is.
    d holds how far a point is from each edge. shade: what covers part of it, 1 where hidden."""
    def __init__(self, name, across, up, rims, curve, cols, rows, fine=None, zone=None, shade=None, far=(3, 3)):
        self.name, self.across, self.up, self.rims, self.curve = name, across, up, rims, curve
        self.cols, self.rows, self.fine, self.zone, self.shade, self.far = cols, rows, fine, zone, shade, far
        self.net = None
        s = np.linspace(0, 1, 41)
        self.wide = float(np.mean(across(s)[1] - across(s)[0])); self.high = float(np.max(up(s)[1] - up(s)[0]))

    def place(self, u, v):
        l, r = self.across(v); b, t = self.up(u)
        x, y = l + (r - l) * u, b + (t - b) * v
        if self.net is not None:
            # The fine shape keeps the straight sides of the simple one, so that nothing slips when baked.
            us, vs, X, Y = self.net
            i = np.clip(np.searchsorted(us, u, 'right') - 1, 0, len(us) - 2); j = np.clip(np.searchsorted(vs, v, 'right') - 1, 0, len(vs) - 2)
            p, q = (u - us[i]) / (us[i + 1] - us[i]), (v - vs[j]) / (vs[j + 1] - vs[j])
            mix = lambda G: (G[j, i] * (1 - p) + G[j, i + 1] * p) * (1 - q) + (G[j + 1, i] * (1 - p) + G[j + 1, i + 1] * p) * q
            x, y = mix(X), mix(Y)
        return x, y, dict(l=u * (r - l), r=(1 - u) * (r - l), b=v * (t - b), t=(1 - v) * (t - b))

    def __call__(self, u, v, fine):
        x, y, d = self.place(u, v)
        z = self.curve(x, y)
        for side, rim in self.rims.items():
            if rim is None: continue
            k = d[side]
            if rim: z = z + rim * np.sqrt(np.clip(1 - ((k - rim) / rim) ** 2, 0, 1)) * (k < 2 * rim)
            z = np.where(k < 1e-7, z - 0.004, z)      # the cut edge turns in, and shows how thick it is
        if fine and self.fine: z = z + self.fine(x, y, d)
        return np.stack([x, y, z], -1)

    def settle(self):
        """Chooses the points of the simple shape."""
        us, vs = self.nodes(self.wide, 'l', 'r', self.cols), self.nodes(self.high, 'b', 't', self.rows)
        X, Y, _ = self.place(*np.meshgrid(us, vs))
        self.net = (us, vs, X, Y)

    def nodes(self, long, low, high, count):
        """Places of the simple shape: some for each rim, the rest evenly between."""
        def edge(side):
            rim = self.rims.get(side)
            if rim is None: return [0]
            return [0, rim / long, 2.1 * rim / long] if rim else [0, 0.0025 / long]
        a, b = edge(low), edge(high)
        middle = np.linspace(a[-1], 1 - b[-1], count + 1)[1:-1]
        return np.array([*a, *middle, *(1 - np.array(b))[::-1]])

def rivets(places, r=0.0046):
    """Round heads at (x, y)."""
    def at(x, y):
        z = np.zeros_like(x)
        for px, py in places: z = np.maximum(z, r * 0.8 * np.sqrt(np.clip(1 - ((x - px) ** 2 + (y - py) ** 2) / r ** 2, 0, 1)))
        return z
    return at

def border(d, sides, start, wide):
    """1 in a band that runs along some edges."""
    near = np.min(np.stack([d[s] for s in sides]), 0)
    return (near > start) & (near < start + wide)

RIM = 0.0052
plates = []

# --- The trunk. X is 0 at the front, and grows to the wearer's left. ---
def breast_top(x):
    neck = 1.268 + 0.022 * smooth(0.02, 0.085, x)
    return neck - 0.150 * smooth(0.098, 0.178, x) ** 0.8
SIDE = 1.52 * TORSO
swell = lambda x, y: 0.004 + 0.011 * np.exp(-((y - 1.125) / 0.085) ** 2) * np.cos(np.clip(x / SIDE, 0, 1) * np.pi / 2)
keel = lambda x, y: 0.0075 * np.exp(-(x / 0.016) ** 1.4) * smooth(1.262, 1.21, y)
strap_at = [1.050]
def straps(x, y, d, edge):
    s = np.zeros_like(x)
    for q in strap_at: s = np.maximum(s, (np.abs(y - q) < 0.0105) * (d[edge] < 0.040))
    return s > 0
def buckles(x, y, d, edge):
    b = np.zeros_like(x, bool)
    for q in strap_at:
        a, c = np.abs(d[edge] - 0.026), np.abs(y - q)
        b |= (a < 0.0105) & (c < 0.0145) & ~((a < 0.0055) & (c < 0.0085)) | (a < 0.0105) & (c < 0.0016)
    return b
def breast_fine(x, y, d):
    z = np.zeros_like(x)
    # Flutes fan out from the waist.
    for a in (0.34, 0.64, 0.98):
        px = np.tan(a * 0.62) * (y - 0.985) + 0.012
        run = smooth(1.075, 1.12, y) * smooth(1.238, 1.200, y) * smooth(0.026, 0.040, d['t'])
        z = z - 0.0036 * line(x - px, 0.0048) * run + 0.0014 * line(x - px - 0.0090, 0.0040) * run
    z = z - 0.0016 * line(d['t'] - 0.0265, 0.0016)     # the line under the gilt border
    z = z + 0.0010 * border(d, 't', 0.0125, 0.0115) * (np.abs(((x + y) / 0.0125) % 1 - 0.5) < 0.25)
    z = z + 0.0024 * straps(x, y, d, 'r') + 0.0026 * buckles(x, y, d, 'r')
    return z + rivets([(SIDE - 0.044, 1.050)])(x, y)
def breast_zone(x, y, d):
    k = np.where(border(d, 't', 0.0, 0.025), GILT, STEEL)
    k = np.where(straps(x, y, d, 'r'), HIDE, k)
    return np.where(buckles(x, y, d, 'r') | (rivets([(SIDE - 0.044, 1.050)])(x, y) > 0), GILT, k)
plates.append(Plate('breast', lambda v: (0 * v, 0 * v + SIDE), lambda u: (0 * u + 0.985, breast_top(u * SIDE)),
    dict(r=0, t=RIM), lambda x, y: swell(x, y) + keel(x, y), 7, 6, breast_fine, breast_zone,
    lambda x, y, d: 0.8 * smooth(1.055, 1.035, y) * (x < 0.10), far=(4, 4)))

def plack_top(x): return 1.052 + 0.075 * np.exp(-(np.abs(x) / 0.030) ** 0.9) + 0.008 * np.cos(np.clip(x / 0.1, 0, 1) * np.pi * 3) * (x > 0.02)
def plack_fine(x, y, d):
    z = np.zeros_like(x)
    for a in (0.22, 0.56, 0.90):
        px = 0.010 + a * 0.13 * (0.75 + 1.6 * (y - 0.96))
        z = z - 0.0032 * line(x - px, 0.0042) * smooth(0.016, 0.028, d['t']) * smooth(0.962, 0.985, y)
    z = z - 0.0014 * line(d['t'] - 0.0155, 0.0014)
    return z + rivets([(0.018, 1.075), (SIDE - 0.012, 1.022), (SIDE - 0.012, 0.978)])(x, y)
plates.append(Plate('plackart', lambda v: (0 * v, 0 * v + SIDE + 0.004), lambda u: (0 * u + 0.948, plack_top(u * SIDE)),
    dict(r=0, t=0.0036), lambda x, y: 0.0085 + 0.007 * smooth(0.95, 1.06, y) * np.cos(np.clip(x / SIDE, 0, 1) * np.pi / 2) + 0.006 * np.exp(-(x / 0.016) ** 1.4), 8, 4,
    plack_fine, lambda x, y, d: np.where(border(d, 't', 0.0, 0.0145) | (rivets([(0.018, 1.075), (SIDE - 0.012, 1.022), (SIDE - 0.012, 0.978)])(x, y) > 0), GILT, STEEL), far=(4, 2)))

BACK0, BACK1 = 1.40 * TORSO, np.pi * TORSO
def back_top(x):
    a = (BACK1 - x)                                    # from the middle of the back
    return 1.292 - 0.135 * smooth(0.112, 0.200, a) ** 0.8 - 0.012 * np.exp(-(a / 0.05) ** 2)
def back_fine(x, y, d):
    a = BACK1 - x
    z = -0.0035 * line(a, 0.007) * smooth(1.27, 1.22, y)
    for q in (0.045, 0.085, 0.125):
        z = z - 0.0030 * line(a - q * (0.55 + 1.9 * np.abs(y - 1.05)), 0.0046) * smooth(0.022, 0.036, d['t']) * smooth(0.975, 1.0, y)
    for q in (1.030, 1.075): z = z - 0.0030 * smooth(0.0, -0.004, y - q - 0.018 * np.cos(a * 14)) * smooth(-0.022, -0.004, y - q - 0.018 * np.cos(a * 14))
    return z + 0.0024 * straps(x, y, d, 'l') - 0.0016 * line(d['t'] - 0.0205, 0.0016)
plates.append(Plate('back', lambda v: (0 * v + BACK0, 0 * v + BACK1), lambda u: (0 * u + 0.948, back_top(BACK0 + u * (BACK1 - BACK0))),
    dict(l=0, t=RIM), lambda x, y: 0.0045 + 0.004 * np.exp(-((y - 1.19) / 0.07) ** 2), 6, 4, back_fine,
    lambda x, y, d: np.where(border(d, 't', 0.0, 0.019), GILT, np.where(straps(x, y, d, 'l'), HIDE, STEEL)), far=(4, 3)))

# A hoop around the hips. The same one is worn three times, each over the one above.
HALF = np.pi * TORSO
hoop_rivets = [(x, 0.044) for x in (0.05, 0.16, 0.27, 0.38)]
plates.append(Plate('hoop', lambda v: (0 * v, 0 * v + HALF), lambda u: (0.010 * np.exp(-(u * HALF / 0.028) ** 2), 0 * u + 0.058),
    dict(b=RIM), lambda x, y: 0.0062 * smooth(0.055, 0.0, y), 8, 1,
    lambda x, y, d: -0.0016 * line(d['b'] - 0.0135, 0.0014) + rivets(hoop_rivets)(x, y),
    lambda x, y, d: np.where(border(d, 'b', 0, 0.0125) | (rivets(hoop_rivets)(x, y) > 0), GILT, STEEL),
    lambda x, y, d: 0.9 * smooth(0.043, 0.056, y), far=(6, 1)))

# A plate over each thigh, hung from the last hoop.
tw = lambda v: 0.070 - 0.020 * smooth(0.45, 0.0, v) ** 1.5
def tasset_fine(x, y, d):
    z = 0.0035 * line(x, 0.005) * (d['b'] > 0.012)
    for q in (-0.030, 0.030): z = z - 0.0030 * line(x - q * (0.45 + 0.55 * smooth(-0.185, -0.05, y)), 0.0026) * smooth(-0.168, -0.150, y) * smooth(-0.03, -0.045, y)
    z = z - 0.0016 * line(np.minimum(np.minimum(d['l'], d['r']), d['b']) - 0.0155, 0.0014)
    return z + 0.0022 * tstrap(x, y) + 0.0026 * tbuckle(x, y)
tstrap = lambda x, y: (np.abs(np.abs(x) - 0.036) < 0.0085) & (y > -0.034)
tbuckle = lambda x, y: (np.abs(np.abs(x) - 0.036) < 0.0125) & (np.abs(y + 0.022) < 0.0085) & ~((np.abs(np.abs(x) - 0.036) < 0.0070) & (np.abs(y + 0.022) < 0.0040))
plates.append(Plate('tasset', lambda v: (-tw(v), tw(v)), lambda u: (-0.190 + 0.050 * np.abs(2 * u - 1) ** 2.2, 0 * u),
    dict(l=0.0042, r=0.0042, b=RIM), lambda x, y: 0.004 + 0.007 * np.cos(np.clip(x / 0.075, -1, 1) * np.pi / 2), 4, 4, tasset_fine,
    lambda x, y, d: np.where(tbuckle(x, y), GILT, np.where(tstrap(x, y), HIDE, np.where(border(d, 'lrb', 0, 0.0145), GILT, STEEL))),
    lambda x, y, d: 0.7 * smooth(-0.014, -0.002, y), far=(2, 3)))

# The collar of plates around the neck.
def gorget_fine(x, y, d):
    z = np.zeros_like(x)
    for q in (0.036, 0.062): z = z + 0.0034 * smooth(q + 0.005, q, y) * smooth(q - 0.020, q, y)
    return z + rivets([(0.20, 0.028), (0.26, 0.028), (0.20, 0.054)])(x, y) - 0.0016 * line(d['b'] - 0.0135, 0.0014)
plates.append(Plate('gorget', lambda v: (0 * v, 0 * v + HALF), lambda u: (-0.016 * np.exp(-(u * HALF / 0.07) ** 2), 0 * u + 0.092),
    dict(t=0.0048, b=0.0042), lambda x, y: 0 * x + 0.002, 7, 2, gorget_fine,
    lambda x, y, d: np.where(border(d, 't', 0, 0.0095) | border(d, 'b', 0, 0.0125) | (rivets([(0.20, 0.028), (0.26, 0.028), (0.20, 0.054)])(x, y) > 0), GILT, STEEL), far=(5, 2)))

# --- The arm. X is 0 outwards from the body, Y is 0 at the joint each piece belongs to. ---
CAP = 2.05 * ARM
def cap_fine(x, y, d):
    z = 0.0040 * line(x, 0.0055) * smooth(0.085, 0.06, y)
    for q in (0.024, 0.047, 0.070):
        for s in (-1, 1): z = z - 0.0032 * line(x - s * q, 0.0040) * smooth(0.078, 0.055, y) * smooth(0.020, 0.030, d['b'])
    return z - 0.0016 * line(d['b'] - 0.0205, 0.0015) + 0.0010 * border(d, 'b', 0.0115, 0.0085) * (np.abs((x / 0.0125) % 1 - 0.5) < 0.25)
plates.append(Plate('cap', lambda v: (0 * v - CAP, 0 * v + CAP), lambda u: (-0.034 + 0.020 * np.abs(2 * u - 1) ** 2, 0 * u + 0.104),
    dict(l=0, r=0, b=RIM), lambda x, y: 0.0045 + 0.0055 * np.exp(-((y - 0.012) / 0.034) ** 2), 7, 4, cap_fine,
    lambda x, y, d: np.where(border(d, 'b', 0, 0.019), GILT, STEEL), far=(6, 3)))
LAME = 1.95 * ARM
lame_rivets = [(-0.080, 0.031), (0.080, 0.031), (0.0, 0.031)]
plates.append(Plate('lame', lambda v: (0 * v - LAME, 0 * v + LAME), lambda u: (0.008 * np.abs(2 * u - 1) ** 2, 0 * u + 0.042),
    dict(l=0, r=0, b=0.0040), lambda x, y: 0.0040 * smooth(0.04, 0.0, y), 6, 1,
    lambda x, y, d: 0.0030 * line(x, 0.0050) - 0.0014 * line(d['b'] - 0.0105, 0.0013) + rivets(lame_rivets, 0.0040)(x, y),
    lambda x, y, d: np.where(border(d, 'b', 0, 0.0095) | (rivets(lame_rivets, 0.0040)(x, y) > 0), GILT, STEEL),
    lambda x, y, d: 0.9 * smooth(0.030, 0.041, y), far=(5, 1)))

TUBE = np.pi * ARM
def tube_plate(name, y0, y1, curve, rows, rims, extra=None, gilt=0.0095, buckled=(), spots=(), ring=TUBE, cols=10, far=(5, 1)):
    """A plate that closes all the way round, with its seam on the inside of the limb."""
    strap = lambda x, y: np.any(np.stack([(np.abs(y - q) < 0.0085) & (np.abs(np.abs(x) - ring * 0.80) < 0.026) for q in buckled] or [np.zeros_like(x, bool)]), 0)
    buck = lambda x, y: np.any(np.stack([(np.abs(x - ring * 0.74) < 0.0085) & (np.abs(y - q) < 0.0125) & ~((np.abs(x - ring * 0.74) < 0.0040) & (np.abs(y - q) < 0.0070)) for q in buckled] or [np.zeros_like(x, bool)]), 0)
    studs = rivets(list(spots), 0.0040)
    def fine(x, y, d):
        z = 0.0036 * line(x, 0.0050) * (d['t'] > gilt + 0.004) * (d['b'] > gilt + 0.004)
        for s in 'bt':
            if rims.get(s): z = z - 0.0014 * line(d[s] - gilt - 0.001, 0.0013)
        if extra: z = z + extra(x, y, d)
        return z + 0.0022 * strap(x, y) + 0.0024 * buck(x, y) + studs(x, y)
    sides = ''.join(s for s in 'bt' if rims.get(s))
    zone = lambda x, y, d: np.where(buck(x, y) | (studs(x, y) > 0), GILT, np.where(strap(x, y), HIDE, np.where(border(d, sides, 0, gilt) if sides else False, GILT, STEEL)))
    return Plate(name, lambda v: (0 * v - ring, 0 * v + ring), lambda u: (0 * u + y0, 0 * u + y1), rims, curve, cols, rows, fine, zone, far=far)
flute = lambda qs, w=0.0038, h=0.0030: (lambda x, y, d: sum(-h * line(np.abs(x) - q, w) for q in qs) * (np.minimum(d['b'], d['t']) > 0.016))
plates.append(tube_plate('rerebrace', -0.196, -0.110, lambda x, y: 0.0035 + 0 * x, 1, dict(b=0.0038, t=0), flute((0.034,)), buckled=(-0.150,)))
plates.append(tube_plate('vambrace', -0.405, -0.268, lambda x, y: 0.0035 + 0 * x, 2, dict(t=0.0040), flute((0.028,)), buckled=(-0.300, -0.350), far=(5, 2)))
plates.append(tube_plate('cuff', -0.462, -0.368, lambda x, y: 0.0045 + 0.019 * smooth(-0.425, -0.368, y) ** 1.2, 2, dict(b=0, t=0.0042), flute((0.016, 0.034, 0.052)), gilt=0.0120, far=(5, 2)))

def cop(name, reach, high, out, ring, cols, rows, folds):
    """A cup over an elbow or knee, with a ridge across it and lames above and below."""
    def curve(x, y): return 0.0035 + out * np.sqrt(np.clip(1 - (y / (high * 0.98)) ** 2, 0, 1)) * (0.42 + 0.58 * np.exp(-(x / (ring * 0.95)) ** 2))
    def fine(x, y, d):
        z = 0.0042 * line(y, 0.0050) * np.exp(-(x / (ring * 1.1)) ** 2)
        for q in folds: z = z - 0.0030 * smooth(0.0, 0.0040, np.abs(y) - q) * smooth(0.016, 0.0040, np.abs(y) - q)
        for s in (-1, 1): z = z - 0.0028 * line(x - s * (0.018 + 0.6 * np.abs(y)), 0.0028) * (np.abs(y) < folds[0] - 0.003)
        return z + spots(x, y)
    spots = rivets([(s * reach * 0.86, t * high * 0.62) for s in (-1, 1) for t in (-1, 1)], 0.0042)
    return Plate(name, lambda v: (0 * v - reach, 0 * v + reach), lambda u: (0 * u - high, 0 * u + high), dict(l=0, r=0, b=0.0036, t=0.0036), curve, cols, rows, fine,
                 lambda x, y, d: np.where(border(d, 'bt', 0, 0.0085) | (spots(x, y) > 0), GILT, STEEL), far=(5, 3))
plates.append(cop('couter', 2.5 * ARM, 0.050, 0.019, ARM, 7, 3, (0.026,)))

def fan(name, w, h):
    """The wing beside an elbow or knee: three lobes with a rivet at the root."""
    lobe = lambda t: 1 + 0.10 * np.cos(t * 6)
    # A round plate, drawn out of a square one.
    def across(v): q = 2 * v - 1; r = w * np.sqrt(np.clip(1 - 0.86 * q ** 2, 0, 1)); return -r, r
    def up(u): q = 2 * u - 1; r = h * np.sqrt(np.clip(1 - 0.60 * q ** 2, 0, 1)); return -r, r
    def fine(x, y, d):
        t = np.arctan2(y, x + w * 0.9); z = np.zeros_like(x)
        for q in (-0.62, -0.31, 0.0, 0.31, 0.62): z = z - 0.0034 * line((t - q) * np.hypot(x + w * 0.9, y), 0.0028) * smooth(0.010, 0.020, np.hypot(x + w * 0.35, y)) * (np.minimum(np.minimum(d['l'], d['r']), np.minimum(d['b'], d['t'])) > 0.008)
        return z + rivets([(-w * 0.35, 0.0)], 0.0062)(x, y)
    return Plate(name, across, up, dict(l=0.0034, r=0.0034, b=0.0034, t=0.0034), lambda x, y: 0.007 * np.clip(1 - (x / w) ** 2 * 0.8 - (y / h) ** 2 * 0.8, -1, 1), 2, 2, fine,
                 lambda x, y, d: np.where(border(d, 'lrbt', 0, 0.0075) | (rivets([(-w * 0.35, 0.0)], 0.0062)(x, y) > 0), GILT, STEEL), far=(2, 2))
plates.append(fan('elbowFan', 0.034, 0.038))

# The back of the hand: a plate to the knuckles, with a gilt row over them.
def hand_fine(x, y, d):
    z = np.zeros_like(x)
    for q in (0.030, 0.052): z = z - 0.0026 * smooth(0, 0.0035, y - q) * smooth(0.014, 0.0035, y - q)
    for k in (-0.0310, -0.0105, 0.0110, 0.0325): z = z + 0.0050 * np.exp(-(((x - k) / 0.0082) ** 2 + ((y - 0.0100) / 0.0078) ** 2) ** 2)
    return z + 0.0024 * line(x, 0.0035) * (y > 0.024)
plates.append(Plate('knuckles', lambda v: (-0.043 + 0.009 * v, 0.043 - 0.009 * v), lambda u: (0 * u, 0 * u + 0.080),
    dict(l=0, r=0, b=0.0030, t=0), lambda x, y: 0.0035 * np.cos(np.clip(x / 0.05, -1, 1) * np.pi / 2), 4, 3, hand_fine,
    lambda x, y, d: np.where((y < 0.0195), GILT, STEEL), far=(2, 1)))

# --- The leg. X is 0 at the front. ---
CUISSE = 1.95 * LEG
def cuisse_fine(x, y, d):
    z = 0.0036 * line(x, 0.0055) * (d['t'] > 0.018)
    for q in (0.036, 0.074): z = z - 0.0032 * line(np.abs(x) - q * (0.75 + 1.6 * (y - 0.58)), 0.0048) * smooth(0.020, 0.034, d['t']) * smooth(0.555, 0.600, y)
    return z - 0.0016 * line(d['t'] - 0.0165, 0.0014) + rivets([(s * (CUISSE - 0.012), q) for s in (-1, 1) for q in (0.560, 0.660)])(x, y)
plates.append(Plate('cuisse', lambda v: (0 * v - CUISSE, 0 * v + CUISSE), lambda u: (0 * u + 0.488, 0.735 - 0.030 * (1 - np.abs(2 * u - 1) ** 2) * 0 + 0.020 * np.cos((2 * u - 1) * np.pi / 2)),
    dict(l=0, r=0, t=RIM), lambda x, y: 0.0040 + 0 * x, 7, 3, cuisse_fine,
    lambda x, y, d: np.where(border(d, 't', 0, 0.0155) | (rivets([(s * (CUISSE - 0.012), q) for s in (-1, 1) for q in (0.560, 0.660)])(x, y) > 0), GILT, STEEL),
    lambda x, y, d: 0.7 * smooth(0.502, 0.488, y), far=(5, 2)))
plates.append(cop('poleyn', 1.80 * LEG, 0.070, 0.026, LEG, 7, 3, (0.030, 0.050)))
plates.append(fan('kneeFan', 0.038, 0.044))
plates.append(tube_plate('greave', 0.100, 0.384, lambda x, y: 0.0035 + 0 * x, 3, dict(b=0.0042, t=0.0042), flute((0.050,), 0.0050), buckled=(0.180, 0.300), ring=np.pi * LEG, gilt=0.0110, far=(6, 3)))

# A sword belt with a buckle in front. It hangs a little low on the wearer's left.
bk = lambda x, y: (x < 0.0190) & (np.abs(y - 0.015) < 0.0185) & ~((x < 0.0115) & (np.abs(y - 0.015) < 0.0105)) | (x < 0.0022) & (np.abs(y - 0.015) < 0.0185)
belt_studs = [(0.045 + 0.031 * i, 0.015) for i in range(13)]
plates.append(Plate('belt', lambda v: (0 * v, 0 * v + HALF), lambda u: (0 * u, 0 * u + 0.030),
    dict(b=0, t=0), lambda x, y: 0.0045 + 0 * x, 8, 1,
    lambda x, y, d: -0.0012 * line(np.minimum(d['b'], d['t']) - 0.0048, 0.0011) + 0.0034 * bk(x, y) + rivets(belt_studs, 0.0044)(x, y),
    lambda x, y, d: np.where(bk(x, y) | (rivets(belt_studs, 0.0044)(x, y) > 0), GILT, HIDE), far=(6, 1)))

# The shoe: X runs over the foot from side to side, Y from the heel to the toe.
SHOE = 1.75 * FOOT
def shoe_fine(x, y, d):
    z = 0.0034 * line(x, 0.0045) * smooth(0.0, 0.02, y)
    for q in np.linspace(0.028, 0.142, 7): z = z + 0.0040 * smooth(q + 0.0036, q, y) * smooth(q - 0.017, q, y)
    return z
plates.append(Plate('sabaton', lambda v: (0 * v - SHOE, 0 * v + SHOE), lambda u: (0 * u - 0.058, 0 * u + 0.176),
    dict(l=0.0034, r=0.0034, t=0), lambda x, y: 0.0035 + 0 * x, 5, 6, shoe_fine,
    lambda x, y, d: np.where(border(d, 'lr', 0, 0.0080) | (d['t'] < 0.016), GILT, STEEL), far=(4, 3)))

# --- Lay them out, build, bake, and paint. ---
rects = {}; x = y = GAP; row = 0; W = 512
for p in sorted(plates, key=lambda p: -p.high):
    w, h = max(8, round(p.wide * FINE)), max(8, round(p.high * FINE))
    if x + w + GAP > W: x, y, row = GAP, y + row + GAP, 0
    rects[p.name] = (x, y, x + w, y + h); x += w + GAP; row = max(row, h)
size = (W, y + row + GAP)
sc = kit.start(); lows, highs = [], []
for p in plates:
    p.settle()
    low = kit.grid(p.name, p.net[1], p.net[0], p, False, size, rects[p.name])
    count = lambda metres: int(min(900, max(60, metres * 2600)))
    hi = kit.grid(p.name + '-fine', np.linspace(0, 1, count(p.high)), np.linspace(0, 1, count(p.wide)), p, True, size)
    for ob in (low, hi): kit.tidy(ob, outward=False)
    lows.append(low); highs.append(hi)
N, A = kit.bake(sc, lows, highs, size, alone=True, reach=0.02, lift=0.006)
curve, lean = kit.curves(N), kit.leans(N)
H = size[1]; tones = np.zeros((H, W)); zones = np.zeros((H, W), np.uint8)
long = np.repeat(rng.random((H // 24 + 1, W)), 24, 0)[:H]      # polishing marks run up a plate
for p in plates:
    x0, y0, x1, y1 = rects[p.name]
    uu, vv = np.meshgrid((np.arange(x1 - x0) + 0.5) / (x1 - x0), 1 - (np.arange(y1 - y0) + 0.5) / (y1 - y0))
    px, py, d = p.place(uu, vv)
    zone = p.zone(px, py, d) if p.zone else np.zeros_like(uu)
    cut = np.s_[y0:y1, x0:x1]
    base = np.choose(zone, [0.64, 0.60, 0.42])
    t = base + np.clip(curve[cut] * 0.85, -0.30, 0.28) - (1 - A[cut]) * 0.70 + (long[cut] - 0.5) * 0.06
    t = np.where(zone == HIDE, t + (rng.random(t.shape) - 0.5) * 0.14, t)
    # Dirt gathers along every step between two materials, as it does behind a border.
    step = (np.abs(np.gradient(zone.astype(float), axis=0)) + np.abs(np.gradient(zone.astype(float), axis=1))) > 0
    t = np.where(step & (zone == STEEL), t - 0.22, t)
    if p.shade: t = t - 0.5 * p.shade(px, py, d)
    tones[cut] = np.clip(t, 0, 1); zones[cut] = zone
parts = []
for p, low in zip(plates, lows):
    far_v = np.linspace(0, 1, p.far[1] + 1); far_u = np.linspace(0, 1, p.far[0] + 1)
    far = kit.grid(p.name + '-far', far_v, far_u, lambda u, v, f, p=p: p(np.clip(u, 1e-4, 1 - 1e-4), np.clip(v, 1e-4, 1 - 1e-4), False), False, size, rects[p.name])
    kit.tidy(far, outward=False)
    parts.append(kit.part(p.name, STEEL, rects[p.name], tones, lean, kit.shape(low, rects[p.name], size), kit.shape(far, rects[p.name], size), zones))
    print(f'{p.name:10s}', rects[p.name][2] - rects[p.name][0], 'x', rects[p.name][3] - rects[p.name][1], len(low.data.loop_triangles), 'near', len(far.data.loop_triangles), 'far')
kit.write(OUT, MATERIALS, parts)
if '--look' in sys.argv:                              # a picture of the tones and zones, to check a bake by eye
    import bpy
    tint = np.array([[.72, .77, .82], [.86, .70, .36], [.45, .28, .16]])[zones] * tones[..., None]
    shot = np.concatenate([tint, (lean[..., :1] + 1) / 2 * np.ones(3)], 0)[::-1]
    img = bpy.data.images.new('look', W, shot.shape[0]); img.pixels = np.concatenate([shot, np.ones_like(shot[..., :1])], -1).astype(np.float32).ravel()
    img.filepath_raw = sys.argv[sys.argv.index('--look') + 1]; img.file_format = 'PNG'; img.save()
print('seconds', round(time.time() - T0, 1), 'picture', size)
