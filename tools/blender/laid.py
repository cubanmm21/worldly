"""Armour laid flat: plates that the game wraps around whoever wears them.

A plate is modelled as if the body were unrolled: X runs around it, Y up it, and
Z off it, in metres (see src/ui/stage/figure/wrap.ts). It is an outline, a curve,
and small things on it. `make` lays a list of plates out in a picture, bakes the
fine shapes onto the simple ones, paints them, and writes the model.

The same way of working as plate.py, as something other sets can use.
Depends on: kit.py. Used by samurai.py and halfplate.py, inside Blender.
"""
import numpy as np
import kit

GAP = 6                                               # pixels between parts while baking

class Plate:
    """`across(v)` and `up(u)` give the two ends of each row and column, in metres.

    rims: how thick the rolled edge is on each side (l, r, b, t), 0 for a plain cut edge, None for no edge.
    curve(x, y): how the whole plate swells. fine(x, y, d): small relief. zone(x, y, d): the material of each pixel.
    d holds how far a point is from each edge. shade(x, y, d): how much darker something above it makes it.
    cols, rows: how many strips of the simple shape lie between its rims, or a list of places from 0 to 1.
    far: the same for the shape seen from afar, rims left out. dense: how much finer than the rest it is painted."""
    def __init__(self, name, across, up, rims, curve, cols, rows, fine=None, zone=None, shade=None, far=(3, 3), dense=1):
        self.dense = dense
        self.name, self.across, self.up, self.rims, self.curve = name, across, up, rims, curve
        self.cols, self.rows, self.fine, self.zone, self.shade, self.far = cols, rows, fine, zone, shade, far
        self.net = None
        s = np.linspace(0, 1, 41)
        self.wide = float(np.mean(across(s)[1] - across(s)[0])); self.high = float(np.max(up(s)[1] - up(s)[0]))
        us, vs = self.nodes(self.wide, 'l', 'r', cols), self.nodes(self.high, 'b', 't', rows)
        X, Y, _ = self.place(*np.meshgrid(us, vs))
        self.net = (us, vs, X, Y)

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

    def nodes(self, long, low, high, count):
        """Places of the simple shape: some for each rim, the rest between."""
        def edge(side):
            rim = self.rims.get(side)
            if rim is None: return [0]
            return [0, rim / long, 2.1 * rim / long] if rim else [0, 0.0025 / long]
        a, b = edge(low), edge(high)
        middle = [q for q in count if a[-1] < q < 1 - b[-1]] if np.iterable(count) else np.linspace(a[-1], 1 - b[-1], count + 1)[1:-1]
        return np.array([*a, *middle, *(1 - np.array(b))[::-1]])

def rivets(places, r=0.0046):
    """Round heads at (x, y)."""
    def at(x, y):
        z = np.zeros_like(x)
        for px, py in places: z = np.maximum(z, r * 0.8 * np.sqrt(np.clip(1 - ((x - px) ** 2 + (y - py) ** 2) / r ** 2, 0, 1)))
        return z
    return at

def border(d, sides, start, wide):
    """True in a band that runs along some edges."""
    near = np.min(np.stack([d[s] for s in sides]), 0)
    return (near > start) & (near < start + wide)

def make(path, materials, base, plates, hides=(), fine=420, reach=0.02, lift=0.006, seed=11):
    """Lays plates out, builds, bakes, and paints them, and writes one model. `fine`: pixels for each metre."""
    rng = np.random.default_rng(seed)
    rects, W, x, y, row = {}, 512, GAP, GAP, 0
    for p in sorted(plates, key=lambda p: -p.high):
        w, h = (max(8, round(long * fine * p.dense)) for long in (p.wide, p.high))
        if x + w + GAP > W: x, y, row = GAP, y + row + GAP, 0
        rects[p.name] = (x, y, x + w, y + h); x += w + GAP; row = max(row, h)
    size = (W, y + row + GAP)
    sc = kit.start(); lows, highs = [], []
    count = lambda metres: int(min(900, max(60, metres * 2600)))
    for p in plates:
        lows.append(kit.grid(p.name, p.net[1], p.net[0], p, False, size, rects[p.name]))
        highs.append(kit.grid(p.name + '-fine', np.linspace(0, 1, count(p.high)), np.linspace(0, 1, count(p.wide)), p, True, size))
        for ob in (lows[-1], highs[-1]): kit.tidy(ob, outward=False)
    N, A = kit.bake(sc, lows, highs, size, alone=True, reach=reach, lift=lift)
    curve, lean, long = kit.curves(N), kit.leans(N), kit.streaks(rng, size)
    tones = np.zeros(size[::-1]); zones = np.zeros(size[::-1], np.uint8); parts = []
    for p, low in zip(plates, lows):
        x0, y0, x1, y1 = rects[p.name]; cut = np.s_[y0:y1, x0:x1]
        px, py, d = p.place(*np.meshgrid((np.arange(x1 - x0) + 0.5) / (x1 - x0), 1 - (np.arange(y1 - y0) + 0.5) / (y1 - y0)))
        zone = np.asarray(p.zone(px, py, d) if p.zone else np.zeros(px.shape)).astype(np.uint8)
        t = kit.paint(rng, long[cut], curve[cut], A[cut], zone, base, hides)
        if p.shade: t = t - p.shade(px, py, d)
        tones[cut] = np.clip(t, 0, 1); zones[cut] = zone
        # From afar the rims are left out; the ends stop just short of the cut edges.
        places = lambda n: np.linspace(1e-4, 1 - 1e-4, n + 1)
        far = kit.grid(p.name + '-far', places(p.far[1]), places(p.far[0]), lambda u, v, _, p=p: p(u, v, False), False, size, rects[p.name])
        kit.tidy(far, outward=False)
        main = int(np.bincount(zone.ravel()).argmax())
        parts.append(kit.part(p.name, main, rects[p.name], tones, lean, kit.shape(low, rects[p.name], size), kit.shape(far, rects[p.name], size), zones))
        print(f'{p.name:10s}', x1 - x0, 'x', y1 - y0, len(low.data.loop_triangles), 'near', len(far.data.loop_triangles), 'far')
    kit.write(path, materials, parts)
