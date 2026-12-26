"""The longsword, made for Worldly in Blender 5.3.

Builds the same shapes twice, very fine and in few triangles, and bakes the
relief and shade of the fine one onto the simple one as small pixel textures.

    blender -b --factory-startup --python tools/blender/longsword.py -- assets/models/longsword.json

What it writes is described in src/content/model.ts: simple shapes, and for each
pixel its material, tone, and relief. The game adds the colours.
Depends on: Blender, numpy.
"""
import base64, bmesh, bpy, json, math, sys, time
import numpy as np
OUT = sys.argv[sys.argv.index('--') + 1]
T0 = time.time()
LONG, WIDE, GUARD, GRIP = 0.86, 0.036, 0.125, 0.15   # the same as `longsword` in weapons.ts
W, H = 192, 384                                       # texture, in pixels
LEAN = 2                                              # the steepest relief kept, as in model.ts
MATERIALS = ['steel', 'brass', 'hide']
smooth = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
rng = np.random.default_rng(7)

# Every part is a grid: v along it (0..1), u around it (0..1). fine=True adds the small things.
def blade(u, v, fine):
    z = 0.052 + v * (LONG + 0.008)
    tip = np.clip((v - 0.86) / 0.14, 0, 1)
    w = WIDE * (1 - 0.30 * v) * np.sqrt(np.clip(1 - tip ** 1.9, 0, 1))
    side = np.cos(2 * np.pi * u)                      # 1 at one edge, -1 at the other
    x = np.sign(side) * np.abs(side) ** 0.9
    a = np.abs(x)
    thick = 0.0052 * (1 - 0.45 * v)
    prof = np.where(a < 0.78, 1 - 0.42 * (a / 0.78) ** 1.6, 0.58 * (1 - (a - 0.78) / 0.22))
    if fine:
        run = 1 - smooth(0.60, 0.68, v)
        groove = 1 - smooth(0.20, 0.30, a)
        prof = prof - 0.55 * groove * run
        lip = np.exp(-((a - 0.32) / 0.035) ** 2) * run
        prof = prof + 0.06 * lip
        nick = np.zeros_like(v)
        for p, s, d in [(0.31, 1, .05), (0.47, -1, .07), (0.55, 1, .04), (0.72, -1, .05), (0.78, 1, .06)]:
            nick += d * np.exp(-((v - p) / 0.004) ** 2) * (x * s > 0.7)
        w = w * (1 - nick)
    y = np.sign(np.sin(2 * np.pi * u)) * thick * np.clip(prof, 0, None) * np.clip(1 - tip ** 3, 0.02, 1)
    y = np.where(np.abs(np.sin(2 * np.pi * u)) < 1e-6, 0, y)
    w = np.maximum(w, 0.0007)
    return np.stack([x * w, y, z], -1)

def guard(u, v, fine):
    s = (v - 0.5) * 2
    a = np.abs(s)
    x = s * GUARD
    z = 0.050 + 0.018 * a ** 2.2
    r = 0.0078 - 0.0022 * smooth(0.0, 0.6, a) + 0.0042 * smooth(0.72, 0.93, a)
    r = r * np.sqrt(np.clip(1 - np.clip((a - 0.955) / 0.045, 0, 1) ** 2, 0, 1))
    block = 1 - smooth(0.10, 0.17, a)
    ry, rz = r * (1 + 0.55 * block), r * (1 + 0.35 * block)
    c, n = np.cos(2 * np.pi * u), np.sin(2 * np.pi * u)
    p = 5.0 if fine else 4.0                          # a square section with soft corners
    k = (np.abs(c) ** p + np.abs(n) ** p) ** (-1 / p)
    k = np.minimum(k, 1.22)
    if fine:
        for q in (0.70, 0.74):                        # two turned rings before each end
            k = k * (1 + 0.16 * np.exp(-((a - q) / 0.011) ** 2))
        k = k * (1 - 0.13 * np.exp(-((a - 0.72) / 0.008) ** 2))
        face = np.abs(c) > 0.80
        k = k * (1 - 0.10 * face * (np.exp(-((a - 0.115) / 0.010) ** 2)))   # a cut line round the block
        k = k * (1 - 0.12 * face * block * (np.abs(np.abs(s) * 9 + np.abs(n) * 1.1 - 0.62) < 0.13))  # a lozenge
    return np.stack([x, c * k * ry, z + n * k * rz], -1)

def grip(u, v, fine):
    z = -GRIP + 0.004 + v * (GRIP + 0.040)
    r = 0.0122 + 0.0022 * np.exp(-((v - 0.52) / 0.16) ** 2) - 0.0012 * v
    if fine:
        turns = 17
        ph = (v * turns + u) % 1
        r = r + 0.0011 * np.abs(np.sin(np.pi * ph)) ** 0.6      # the leather cord
        for q in (0.03, 0.50, 0.97):
            r = r + 0.0021 * np.exp(-((v - q) / 0.014) ** 4)    # raised bands
            r = r + 0.0004 * (np.abs(v - q) < 0.014) * np.sin(u * 2 * np.pi * 14 + v * 700)
    else:
        for q in (0.03, 0.50, 0.97): r = r + 0.0014 * (np.abs(v - q) < 0.02)
    return np.stack([np.cos(2 * np.pi * u) * r * 1.12, np.sin(2 * np.pi * u) * r * 0.92, z], -1)

def pommel(u, v, fine):                               # a wheel, seen from the flat side
    cz, R = -GRIP - 0.020, 0.0245
    h = np.array([0, .35, .62, .80, .95, 1, 1, .95, .80, .62, .35, 0]) ; d = np.array([1.12, 1.12, 1.0, .72, .62, .34, -.34, -.62, -.72, -1.0, -1.12, -1.12])
    t = v * 11
    rr, dd = np.interp(t, np.arange(12), h), np.interp(t, np.arange(12), d)
    if fine:
        out = np.sign(dd)
        dd = dd - out * 0.20 * (np.abs(rr - 0.40) < 0.09) * (np.abs(dd) > .9)          # a sunk ring
        star = np.abs(((u * 8) % 1) - 0.5) * 2
        dd = dd - out * 0.17 * (rr < 0.27) * (rr > 0.06) * (star < rr * 0.0 + 0.32)    # a small cut star
        rr = rr * (1 + 0.012 * np.sin(u * 2 * np.pi * 36) * (rr > .97))
    return np.stack([np.cos(2 * np.pi * u) * rr * R, dd * 0.0125, cz + np.sin(2 * np.pi * u) * rr * R], -1)

def nut(u, v, fine):
    z = -GRIP - 0.043 - v * 0.007
    r = np.where(v < 0.55, 0.0052, 0.0052 * np.sqrt(np.clip(1 - ((v - 0.55) / 0.45) ** 2, 0, 1)))
    return np.stack([np.cos(2 * np.pi * u) * r, np.sin(2 * np.pi * u) * r, z], -1)

# name, shape, rows/around when plain, rows/around when fine, rectangle in the texture (pixels), copies around, kind
low_v = np.array([0, .2, .42, .64, .86, .93, .975, 1.0])
PARTS = [
    ('blade', blade, low_v, 8, 900, 128, (2, 2, 58, 380), 2, 'steel'),
    ('guard', guard, np.array([0, .03, .11, .15, .28, .415, .45, .55, .585, .72, .85, .89, .97, 1.0]), 8, 700, 160, (64, 2, 126, 190), 1, 'brass'),
    ('grip', grip, np.array([0, .055, .25, .475, .525, .75, .945, 1.0]), 8, 700, 160, (64, 196, 126, 380), 1, 'hide'),
    ('pommel', pommel, np.array([0, 2, 3, 4, 5, 6, 7, 8, 9, 11]) / 11, 14, 440, 360, (130, 2, 190, 190), 1, 'brass'),
    ('nut', nut, np.array([0, .5, .85, 1]), 6, 40, 48, (130, 196, 160, 220), 1, 'brass'),
]

def build(name, vs, us, fn, fine, rect=None, copies=1):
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
        uu = U.ravel()
        # Copies share their pixels: the two flats of a blade are painted once.
        lay = me.uv_layers.new(name='uv')
        fu, fv = uu[F], V.ravel()[F]
        base = np.floor(fu.mean(1) * copies)[:, None]
        q = (fu * copies - base)
        co = np.stack([(x0 + q * (x1 - x0)) / W, 1 - (y1 - fv * (y1 - y0)) / H], -1)
        lay.data.foreach_set('uv', co.astype(np.float32).ravel())
    me.update(calc_edges=True); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
pref = bpy.context.preferences.addons['cycles'].preferences
pref.compute_device_type = 'OPTIX'; pref.get_devices()
for d in pref.devices: d.use = d.type == 'OPTIX'
sc.cycles.device = 'GPU'
sc.render.bake.margin = 3

imgs = {k: bpy.data.images.new(k, W, H, float_buffer=True, is_data=True) for k in ('normal', 'ao')}
mat = bpy.data.materials.new('sword'); mat.use_nodes = True
nt = mat.node_tree; tex = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = tex
lows = []; kinds = np.full((H, W), -1)
for k, (name, fn, lv, la, hr, ha, rect, copies, kind) in enumerate(PARTS):
    low = build(name, lv, np.linspace(0, 1, la + 1), fn, False, rect, copies)
    hi = build(name + '-fine', np.linspace(0, 1, hr), np.linspace(0, 1, ha + 1), fn, True)
    for ob in (low, hi):
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(ob.data); bm.free()
        ob.data.shade_smooth()
    if name in ('blade', 'guard', 'pommel'): low.data.set_sharp_from_angle(angle=math.radians(38))
    low.data.materials.append(mat); low['fine'] = hi.name; lows.append(low)
    x0, y0, x1, y1 = rect
    kinds[y0 - 1:y1 + 1, x0 - 1:x1 + 1] = {'steel': 0, 'brass': 1, 'hide': 2}[kind]

first = True
for low in lows:
    hi = bpy.data.objects[low['fine']]
    # Parts are baked one by one, with the others there to shade them.
    for o in bpy.context.selected_objects: o.select_set(False)
    hi.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
    for o in lows: o.hide_render = o is not low
    # The blade's second flat shares pixels with the first, so only one of them is baked.
    for what, samples in (('NORMAL', 16), ('AO', 96)):
        tex.image = imgs['normal' if what == 'NORMAL' else 'ao']
        sc.cycles.samples = samples
        bpy.ops.object.bake(type=what, use_selected_to_active=True, cage_extrusion=0.004, max_ray_distance=0.012, use_clear=first, margin=3)
    first = False
def px(img): return np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)[::-1]
N, A = px(imgs['normal'])[..., :3] * 2 - 1, px(imgs['ao'])[..., 0]
N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-6)

# Tones are painted here from what was baked: dark in the hollows, bright on worn edges.
slope = np.stack([np.gradient(N[..., 0], axis=1), np.gradient(N[..., 1], axis=0)], -1)
curve = slope[..., 0] - slope[..., 1]                 # above 0 on ridges, below in grooves
grain = rng.random((H, W))
tones = np.zeros((H, W)); yy, xx = np.mgrid[0:H, 0:W]
for k in range(3):
    m = kinds == k
    t = {0: 0.62, 1: 0.55, 2: 0.45}[k] + np.clip(curve * 0.9, -0.3, 0.3) - (1 - A) * 0.75
    streak = np.repeat(rng.random((H // 6 + 1, W)), 6, 0)[:H] if k == 0 else grain
    t = t + (streak - 0.5) * {0: 0.10, 1: 0.10, 2: 0.16}[k]
    if k == 0:
        # A bright ground edge, a calm flat, and a dark fuller, with long faint streaks from polishing.
        a = np.abs((xx + 0.5 - 2) / 56 * 2 - 1); a = np.sin(np.pi / 2 * a) ** 0.9
        streak = np.repeat(rng.random((H // 40 + 1, W)), 40, 0)[:H]
        run = yy > 135
        t = np.where(a > 0.80, 0.93, 0.66) + (streak - 0.5) * 0.05 - np.where((a < 0.24) & run, 0.18, 0) + np.where((np.abs(a - 0.31) < 0.05) & run, 0.12, 0) - (1 - A) * 0.5 + np.clip(curve, -0.4, 0) * 0.5 * (a > 0.7)
    tones[m] = np.clip(t, 0, 1)[m]

# How far the surface leans, in height for each unit across and up: what the game's shader wants.
lean = np.clip(-N[..., :2] / np.maximum(N[..., 2:], 0.25), -LEAN, LEAN) / LEAN
pack = lambda a, kind: base64.b64encode(np.asarray(a).astype(kind).tobytes()).decode()

def shape(ob, rect):
    """The triangles of one part, with its corners merged where they agree."""
    x0, y0, x1, y1 = rect
    me = ob.data; me.calc_loop_triangles()
    loops = np.array([l for t in me.loop_triangles for l in t.loops])
    verts = np.array([me.loops[l].vertex_index for l in loops])
    co = np.array([me.vertices[v].co for v in verts])
    no = np.array([me.corner_normals[l].vector for l in loops])
    uv = np.array([me.uv_layers[0].data[l].uv for l in loops])
    uv = np.stack([(uv[:, 0] * W - x0) / (x1 - x0), ((uv[:, 1] - 1) * H + y1) / (y1 - y0)], -1)
    # Blender's sword is wide along X and long along Z; in a hand it is wide along Z and long along Y.
    all_ = np.concatenate([co[:, [1, 2, 0]], no[:, [1, 2, 0]], uv], 1).round(5)
    one, index = np.unique(all_, axis=0, return_inverse=True)
    return {'points': pack(one[:, :3], '<f4'), 'normals': pack(np.round(one[:, 3:6] * 127), 'i1'),
            'places': pack(np.round(np.clip(one[:, 6:], 0, 1) * 65535), '<u2'), 'faces': pack(index.ravel(), '<u2')}

# From afar: the same parts with far fewer points, wearing the same pixels.
FAR = {'blade': ([0, .5, .86, 1.0], 4), 'guard': ([0, .3, .7, 1.0], 4), 'grip': ([0, 1.0], 5), 'pommel': (np.array([0, 3, 8, 11]) / 11, 7), 'nut': ([0, 1.0], 3)}
parts = []; count = 0
for low, (name, fn, lv, la, hr, ha, rect, copies, kind) in zip(lows, PARTS):
    x0, y0, x1, y1 = rect
    far = build(name + '-far', np.array(FAR[name][0]), np.linspace(0, 1, FAR[name][1] + 1), fn, False, rect, copies)
    bm = bmesh.new(); bm.from_mesh(far.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(far.data); bm.free(); far.data.shade_smooth()
    cut = lambda a: a[y0:y1, x0:x1][::-1]             # the game counts rows from the bottom
    parts.append({'name': name, 'material': MATERIALS.index(kind), 'width': x1 - x0, 'height': y1 - y0,
        'tones': pack(np.round(cut(tones) * 255), 'u1'), 'leans': pack(np.round(cut(lean) * 127), 'i1'),
        'near': shape(low, rect), 'far': shape(far, rect)})
    count += len(low.data.loop_triangles)
made = {'materials': [{'name': n, 'metal': m, 'rough': r} for n, m, r in (('steel', 1, 0.3), ('brass', 1, 0.36), ('hide', 0, 0.8))], 'parts': parts}
with open(OUT, 'w', newline='\n') as f: json.dump(made, f, indent=1); f.write('\n')
print('DONE triangles', count, 'far', sum(len(base64.b64decode(p['far']['faces'])) // 6 for p in parts), 'seconds', round(time.time() - T0, 1))
