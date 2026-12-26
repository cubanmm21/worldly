"""What every model script for Worldly shares: grids, baking, and the file.

A part is a grid: u across it and v up it, both 0 to 1. The same shape function
is built twice, very fine and in few triangles, and the relief and shade of the
fine one are baked onto the simple one as small pixel textures. What is written
is described in src/content/model.ts.

Depends on: Blender 5.3, numpy. Used by the other scripts in this folder, which
run inside Blender.
"""
import base64, bmesh, bpy, json, math
import numpy as np

LEAN = 2                                              # the steepest relief kept, as in model.ts

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def pack(a, kind):
    return base64.b64encode(np.asarray(a).astype(kind).tobytes()).decode()

def start():
    """An empty scene that bakes on the graphics card."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    pref = bpy.context.preferences.addons['cycles'].preferences
    pref.compute_device_type = 'OPTIX'; pref.get_devices()
    for d in pref.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
    sc.render.bake.margin = 3
    return sc

def grid(name, vs, us, fn, fine, size, rect=None, copies=1):
    """A mesh of fn(u, v, fine). With a rect it is laid out in the picture; copies share their pixels."""
    W, H = size
    V, U = np.meshgrid(vs, us, indexing='ij')
    P = fn(U, V, fine).reshape(-1, 3)
    n, m = len(vs), len(us)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m - 1), indexing='ij')
    a = (i * m + j).ravel()
    F = np.stack([a, a + 1, a + m + 1, a + m], -1)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(P)); me.vertices.foreach_set('co', P.astype(np.float32).ravel())
    me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', (np.arange(len(F)) * 4).astype(np.int32))
    if rect:
        x0, y0, x1, y1 = rect
        lay = me.uv_layers.new(name='uv')
        fu, fv = U.ravel()[F], V.ravel()[F]
        q = fu * copies - np.floor(fu.mean(1) * copies)[:, None]
        co = np.stack([(x0 + q * (x1 - x0)) / W, 1 - (y1 - fv * (y1 - y0)) / H], -1)
        lay.data.foreach_set('uv', co.astype(np.float32).ravel())
    me.update(calc_edges=True); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob

def tidy(ob, outward=True, sharp=None):
    """Merges corners that meet, and shades it smoothly. Open plates keep the side they face."""
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    if outward: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free()
    ob.data.shade_smooth()
    if sharp: ob.data.set_sharp_from_angle(angle=math.radians(sharp))

def bake(sc, lows, highs, size, alone=False, reach=0.012, lift=0.004):
    """Bakes each fine shape onto its simple one: how the surface faces, and how open it lies.

    `alone` keeps the other parts from shading a part, for parts that are not in their places: True, or the names of some."""
    W, H = size
    imgs = {k: bpy.data.images.new(k, W, H, float_buffer=True, is_data=True) for k in ('normal', 'ao')}
    mat = bpy.data.materials.new('part'); mat.use_nodes = True
    nt = mat.node_tree; tex = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = tex
    for low in lows: low.data.materials.append(mat)
    first = True
    for low, hi in zip(lows, highs):
        for o in bpy.context.selected_objects: o.select_set(False)
        hi.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
        for o in lows: o.hide_render = o is not low
        if alone:
            for o in highs: o.hide_render = o is not hi and (alone is True or low.name in alone)
        for what, samples in (('NORMAL', 16), ('AO', 96)):
            tex.image = imgs['normal' if what == 'NORMAL' else 'ao']
            sc.cycles.samples = samples
            bpy.ops.object.bake(type=what, use_selected_to_active=True, cage_extrusion=lift, max_ray_distance=reach, use_clear=first, margin=3)
        first = False
    px = lambda img: np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)[::-1]
    N, A = px(imgs['normal'])[..., :3] * 2 - 1, px(imgs['ao'])[..., 0]
    return N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-6), A

def curves(N):
    """Above 0 on ridges, below in grooves."""
    return np.gradient(N[..., 0], axis=1) - np.gradient(N[..., 1], axis=0)

def leans(N):
    """How far the surface leans, in height for each unit across and up: what the game's shader wants."""
    return np.clip(-N[..., :2] / np.maximum(N[..., 2:], 0.25), -LEAN, LEAN) / LEAN

def shape(ob, rect, size, axes=(0, 1, 2)):
    """The triangles of one part, with its corners merged where they agree."""
    W, H = size
    x0, y0, x1, y1 = rect
    me = ob.data; me.calc_loop_triangles()
    loops = np.array([l for t in me.loop_triangles for l in t.loops])
    co = np.array([me.vertices[me.loops[l].vertex_index].co for l in loops])
    no = np.array([me.corner_normals[l].vector for l in loops])
    uv = np.array([me.uv_layers[0].data[l].uv for l in loops])
    uv = np.stack([(uv[:, 0] * W - x0) / (x1 - x0), ((uv[:, 1] - 1) * H + y1) / (y1 - y0)], -1)
    rows = np.concatenate([co[:, axes], no[:, axes], uv], 1).round(5)
    one, index = np.unique(rows, axis=0, return_inverse=True)
    return {'points': pack(one[:, :3], '<f4'), 'normals': pack(np.round(one[:, 3:6] * 127), 'i1'),
            'places': pack(np.round(np.clip(one[:, 6:], 0, 1) * 65535), '<u2'), 'faces': pack(index.ravel(), '<u2')}

def part(name, material, rect, tones, lean, near, far, zones=None):
    """One part as it stands in the file. The game counts rows from the bottom."""
    x0, y0, x1, y1 = rect
    cut = lambda a: a[y0:y1, x0:x1][::-1]
    return {'name': name, 'material': material, 'width': x1 - x0, 'height': y1 - y0,
            'tones': pack(np.round(cut(tones) * 255), 'u1'), 'leans': pack(np.round(cut(lean) * 127), 'i1'),
            **({} if zones is None else {'zones': pack(cut(zones), 'u1')}), 'near': near, 'far': far}

def paint(rng, long, curve, open_, zone, base, hides=()):
    """Tones from what was baked: dark in hollows, bright on ridges, faint polishing marks, uneven hides."""
    t = np.choose(zone, base) + np.clip(curve * 0.85, -0.30, 0.28) - (1 - open_) * 0.70 + (long - 0.5) * 0.06
    for k in hides: t = np.where(zone == k, t + (rng.random(t.shape) - 0.5) * 0.14, t)
    # Dirt gathers along every step between two materials, as it does behind a border.
    step = (np.abs(np.gradient(zone.astype(float), axis=0)) + np.abs(np.gradient(zone.astype(float), axis=1))) > 0
    return np.where(step & ~np.isin(zone, hides) & (zone == 0), t - 0.22, t)

def streaks(rng, size, run=24):
    """Polishing marks that run up a part."""
    return np.repeat(rng.random((size[1] // run + 1, size[0])), run, 0)[:size[1]]

class Solid:
    """A part of something that keeps its shape: a helmet, a shield, a weapon.

    fn(u, v, fine) gives its points in the space the game holds it in, X to the wearer's left, Y up, Z forward.
    us, vs: where the simple shape has points; far: the same from afar. pixels: size of its picture.
    zone(u, v): the material of each pixel, or one number. copies: how often the picture repeats along u.
    closed: whether it has an inside; an open plate shows the side from which u runs right and v up.
    alone: other parts do not shade it, as they would shade every copy of a picture that repeats."""
    def __init__(self, name, fn, us, vs, far, pixels, zone=0, shade=None, copies=1, closed=False, sharp=None, detail=(400, 200), alone=False):
        self.name, self.fn, self.us, self.vs, self.far, self.pixels = name, fn, np.array(us, float), np.array(vs, float), far, pixels
        self.zone, self.shade, self.copies, self.closed, self.sharp, self.detail, self.alone = zone, shade, copies, closed, sharp, detail, alone

def make(path, materials, base, solids, hides=(), seed=11, alone=False):
    """Builds, bakes, and paints solids, and writes them as one model. `base`: how bright each material is.

    `alone`: the parts are not in their places, so they do not shade each other."""
    rng = np.random.default_rng(seed)
    gap, W, x, y, row, rects = 6, 512, 6, 6, 0, {}
    for p in sorted(solids, key=lambda p: -p.pixels[1]):
        w, h = p.pixels
        if x + w + gap > W: x, y, row = gap, y + row + gap, 0
        rects[p.name] = (x, y, x + w, y + h); x += w + gap; row = max(row, h)
    size = (W, y + row + gap)
    sc = start(); lows, highs = [], []
    for p in solids:
        low = grid(p.name, p.vs, p.us, p.fn, False, size, rects[p.name], p.copies)
        hi = grid(p.name + '-fine', np.linspace(0, 1, p.detail[1]), np.linspace(0, 1, p.detail[0]), p.fn, True, size)
        for ob in (low, hi): tidy(ob, outward=p.closed)
        if p.sharp: low.data.set_sharp_from_angle(angle=math.radians(p.sharp))
        lows.append(low); highs.append(hi)
    N, A = bake(sc, lows, highs, size, alone=alone or {p.name for p in solids if p.alone}, reach=0.024, lift=0.010)
    curve, lean, long = curves(N), leans(N), streaks(rng, size)
    tones = np.zeros(size[::-1]); zones = np.zeros(size[::-1], np.uint8); parts = []
    for p, low in zip(solids, lows):
        x0, y0, x1, y1 = rects[p.name]
        uu, vv = np.meshgrid((np.arange(x1 - x0) + 0.5) / (x1 - x0) / p.copies, 1 - (np.arange(y1 - y0) + 0.5) / (y1 - y0))
        zone = np.asarray(p.zone(uu, vv) if callable(p.zone) else np.full(uu.shape, p.zone)).astype(np.uint8)
        cut = np.s_[y0:y1, x0:x1]
        t = paint(rng, long[cut], curve[cut], A[cut], zone, base, hides)
        if p.shade: t = t - p.shade(uu, vv)
        tones[cut] = np.clip(t, 0, 1); zones[cut] = zone
        far = grid(p.name + '-far', np.array(p.far[1], float), np.array(p.far[0], float), p.fn, False, size, rects[p.name], p.copies)
        tidy(far, outward=p.closed)
        kind = int(np.bincount(zone.ravel()).argmax())
        parts.append(part(p.name, kind, rects[p.name], tones, lean, shape(low, rects[p.name], size), shape(far, rects[p.name], size), zones))
        print(f'{p.name:10s}', p.pixels, len(low.data.loop_triangles), 'near', len(far.data.loop_triangles), 'far')
    write(path, materials, parts)

def write(path, materials, parts):
    made = {'materials': [{'name': n, 'metal': m, 'rough': r} for n, m, r in materials], 'parts': parts}
    with open(path, 'w', newline='\n') as f: json.dump(made, f, indent=1); f.write('\n')
    count = lambda k: sum(len(base64.b64decode(p[k]['faces'])) // 6 for p in parts)
    print('DONE near', count('near'), 'far', count('far'), 'pixels', sum(p['width'] * p['height'] for p in parts))
