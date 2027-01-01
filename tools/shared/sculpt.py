"""Sculpting kit for the worlds built in Blender. Everything is made in game
coordinates (metres, x right, y up, z towards the viewer) as pieces of numpy
geometry, then turned into Blender objects whose materials carry the number of
the surface ("k5" or "k12s3": kind 5, kind 12 with seed 3). Vertex colours hold
whatever the game's shader wants; alpha is soft shadow, baked at the end."""
import math
import os
import sys
import bpy
import numpy as np

sys.path.append(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'horns'))
from kit import fbm, smooth, vnoise  # noqa: E402,F401

UP = np.array([0., 1, 0])


def A(*a):
    return np.array(a, float)


def unit(a):
    a = np.asarray(a, float)
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def noise3(p, f=1.0, seed=0, octaves=3):
    """Smooth noise in space, 0..1, from three flat ones."""
    p = np.asarray(p, float) * f + 100
    return (fbm(p[:, 0], p[:, 1], octaves, seed) + fbm(p[:, 1] + 31, p[:, 2], octaves, seed + 5) + fbm(p[:, 2] + 57, p[:, 0], octaves, seed + 9)) / 3


class P:
    """A piece: points, faces, kind, seed, uv, colour (rgba), and whether it is rounded."""

    def __init__(self, v, f, kind=0, uv=None, col=None, round_=True, seed=0):
        self.v = np.asarray(v, float).reshape(-1, 3)
        self.f = [tuple(int(i) for i in q) for q in f]
        self.kind, self.seed, self.round = kind, seed, round_
        self.n = None       # own normals, for leaves that should be lit like the whole crown
        n = len(self.v)
        self.uv = np.zeros((n, 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2)
        self.col = np.ones((n, 4))
        if col is not None:
            self.paint(col)

    def paint(self, col):
        """A colour, colours per point, or a function of the points."""
        c = np.asarray(col(self.v) if callable(col) else col, float)
        if c.ndim == 1:
            c = np.tile(c, (len(self.v), 1))
        if c.shape[1] == 1:
            c = np.repeat(c, 3, 1)
        self.col[:, :c.shape[1]] = c
        return self

    def move(self, x=0, y=0, z=0):
        self.v = self.v + A(x, y, z)
        return self

    def scale(self, x, y=None, z=None):
        s = A(x, x if y is None else y, x if z is None else z)
        self.v = self.v * s
        if s.prod() < 0:
            self.f = [q[::-1] for q in self.f]
        return self

    def turn(self, axis, angle, about=(0, 0, 0)):
        self.v = (self.v - about) @ rot(axis, angle).T + about
        return self

    def copy(self):
        q = P(self.v.copy(), self.f, self.kind, self.uv.copy(), self.col.copy(), self.round, self.seed)
        return q


def rot(axis, a):
    x, y, z = unit({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}.get(axis, axis) if isinstance(axis, str) else axis)
    c, s, t = math.cos(a), math.sin(a), 1 - math.cos(a)
    return np.array([[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]])


def spline(points, n):
    """n points on a smooth curve through rows of numbers."""
    p = np.asarray(points, float)
    if len(p) == 2:
        t = np.linspace(0, 1, n)[:, None]
        return p[0] * (1 - t) + p[1] * t
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    t = np.linspace(0, len(p) - 1 - 1e-9, n)
    i = t.astype(int)
    f = (t - i)[:, None]
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def skin(rows, kind=0, caps=True, closed=True, col=None, round_=True, uv=None, seed=0, flip=False):
    """A surface through rings of points: rows[i][j]. uv: x round it 0..1, y along it 0..1."""
    rows = np.asarray(rows, float)
    m, s = rows.shape[:2]
    if closed:
        rows = np.concatenate([rows, rows[:, :1]], 1)
        s += 1
    v = rows.reshape(-1, 3)
    u, w = np.meshgrid(np.linspace(0, 1, s), np.linspace(0, 1, m))
    t = np.stack([u.ravel(), w.ravel()], 1) if uv is None else np.asarray(uv, float).reshape(-1, 2)
    f = [(i * s + j, i * s + j + 1, (i + 1) * s + j + 1, (i + 1) * s + j) for i in range(m - 1) for j in range(s - 1)]
    if caps and closed:
        for i, back in ((0, True), (m - 1, False)):
            k = len(v)
            v = np.vstack([v, rows[i, :-1].mean(0)])
            t = np.vstack([t, [.5, t[i * s][1]]])
            f += [((i * s + j + 1, i * s + j, k) if back else (i * s + j, i * s + j + 1, k)) for j in range(s - 1)]
    if flip:
        f = [q[::-1] for q in f]
    return P(v, f, kind, t, col, round_, seed)


def sweep(path, r, sides=8, kind=0, n=None, col=None, caps=True, up=None, round_=True, seed=0, square=2.0):
    """A limb or pipe along a path. r: number, or per point (r) or (across, along up). square > 2 makes it boxier."""
    path = np.asarray(path, float)
    pair = isinstance(r, tuple)
    r = np.asarray(r, float)
    if r.ndim == 0 or pair:
        r = np.tile(r, (len(path), 2))
    elif r.ndim == 1:
        r = np.stack([r, r], 1)
    if n:
        both = spline(np.hstack([path, r]), n)
        path, r = both[:, :3], np.maximum(both[:, 3:], 1e-4)
    d = unit(np.gradient(path, axis=0))
    u = np.asarray(up if up is not None else (UP if abs(d[0][1]) < .9 else A(0, 0, 1)), float)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    ca, sa = np.cos(a), np.sin(a)
    k = (np.abs(ca) ** square + np.abs(sa) ** square) ** (-1 / square)
    rows = []
    for p, t, q in zip(path, d, r):
        side = np.cross(t, u)
        if np.linalg.norm(side) < 1e-3:
            side = np.cross(t, A(1, 0, 0))
        side = unit(side)
        u = unit(np.cross(side, t))
        rows.append(p + np.outer(ca * k * q[0], side) + np.outer(sa * k * q[1], u))
    return skin(rows, kind, caps, True, col, round_, seed=seed)


def ball(c, r, n=14, kind=0, axis=None, angle=0, col=None):
    r = np.broadcast_to(np.asarray(r, float), (3,))
    t = np.linspace(0, math.pi, n)
    a = np.linspace(0, 2 * math.pi, n * 2, endpoint=False)
    rows = [np.stack([np.sin(q) * np.cos(a), np.full_like(a, -math.cos(q)), np.sin(q) * -np.sin(a)], 1) * r for q in np.clip(t, 1e-3, math.pi - 1e-3)]
    p = skin(rows, kind, False, True, col)
    if axis is not None:
        p.turn(axis, angle)
    return p.move(*c)


def box(x0, y0, z0, x1, y1, z1, kind=0, ch=0.0, col=None, seed=0, off=(0, 0), skip=''):
    """A block with chamfered edges; uv in metres on every side. skip: of 'e w u d s n'."""
    c = min(ch, .45 * min(x1 - x0, y1 - y0, z1 - z0))
    v, f, uv = [], [], []
    lo, hi = A(x0, y0, z0), A(x1, y1, z1)

    def quad(pts, t):
        k = len(v)
        v.extend(pts)
        uv.extend(t)
        f.append((k, k + 1, k + 2, k + 3) if len(pts) == 4 else (k, k + 1, k + 2))
    names = {(0, 1): 'e', (0, -1): 'w', (1, 1): 'u', (1, -1): 'd', (2, 1): 's', (2, -1): 'n'}
    for ax in range(3):
        b, d = (ax + 1) % 3, (ax + 2) % 3
        for s in (1, -1):
            if names[(ax, s)] in skip:
                continue
            pts = []
            for i, j in ((0, 0), (1, 0), (1, 1), (0, 1)):
                p = np.zeros(3)
                p[ax] = hi[ax] if s > 0 else lo[ax]
                p[b] = hi[b] - c if i else lo[b] + c
                p[d] = hi[d] - c if j else lo[d] + c
                pts.append(p)
            if s < 0:
                pts.reverse()
            quad(pts, [metres(p, ax, s, off) for p in pts])
    if c > 0 and not skip:
        for ax in range(3):
            b, d = (ax + 1) % 3, (ax + 2) % 3
            for sb in (1, -1):
                for sd in (1, -1):
                    def at(t, on_b):
                        p = np.zeros(3)
                        p[ax] = (hi[ax] - c) if t else (lo[ax] + c)
                        p[b] = (hi[b] if sb > 0 else lo[b]) - sb * (0 if on_b else c)
                        p[d] = (hi[d] if sd > 0 else lo[d]) - sd * (c if on_b else 0)
                        return p
                    q = [at(0, True), at(1, True), at(1, False), at(0, False)]
                    if sb * sd < 0:
                        q.reverse()
                    if sb * sd > 0:
                        q.reverse()
                        q = q[::-1]
                    n = np.cross(q[1] - q[0], q[2] - q[0])
                    out = np.zeros(3)
                    out[b], out[d] = sb, sd
                    if np.dot(n, out) < 0:
                        q.reverse()
                    quad(q, [metres(p, b, sb, off) for p in q])
        for sx in (1, -1):
            for sy in (1, -1):
                for sz in (1, -1):
                    s = A(sx, sy, sz)
                    o = np.where(s > 0, hi, lo)
                    q = [o - s * c * (1 - np.eye(3)[i]) for i in range(3)]
                    if np.dot(np.cross(q[1] - q[0], q[2] - q[0]), s) < 0:
                        q.reverse()
                    quad(q, [metres(p, 1, 1, off) for p in q])
    return P(v, f, kind, uv, col, False, seed)


def metres(p, ax, s, off=(0, 0)):
    u = p[2] * s * -1 if ax == 0 else p[0] * (s if ax == 2 else 1)
    return (u + off[0], (p[1] if ax != 1 else p[2]) + off[1])


def lathe(profile, sides=24, kind=0, axis='y', col=None, at=(0, 0, 0), sharp=False, seed=0):
    """Turned on a lathe: rows of (radius, height)."""
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    rows = [np.stack([np.cos(a) * max(r, 1e-4), np.full_like(a, h), -np.sin(a) * max(r, 1e-4)], 1) for r, h in profile]
    p = skin(rows, kind, True, True, col, not sharp, seed=seed)
    if axis == 'x':
        p.turn('z', -math.pi / 2)
    elif axis == 'z':
        p.turn('x', math.pi / 2)
    return p.move(*at)


# ---------------- Blender ----------------

def reset():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for c in (bpy.data.meshes, bpy.data.materials):
        for m in list(c):
            c.remove(m)


def to_blender(v):
    v = np.asarray(v, float)
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def from_blender(v):
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def material(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
    return m


def raw(pieces, name='raw'):
    """Pieces as one plain object, for modifiers."""
    v, f, n = [], [], 0
    for p in pieces:
        v.append(p.v)
        f += [tuple(i + n for i in q) for q in p.f]
        n += len(p.v)
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_blender(np.vstack(v)).tolist(), [], f)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def taken(o, kind=0, col=None, seed=0):
    """What the modifiers of an object make of it, as a piece. Removes the object."""
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    f = [tuple(q.vertices) for q in me.polygons]
    e.to_mesh_clear()
    bpy.data.objects.remove(o)
    return P(from_blender(v.reshape(-1, 3)), f, kind, None, col, True, seed)


def flesh(pieces, voxel, soft=6, kind=0, col=None, shrink=0.0, keep=1.0, seed=0):
    """Melts overlapping shapes into one skin, like clay."""
    o = raw(pieces)
    m = o.modifiers.new('r', 'REMESH')
    m.mode, m.voxel_size = 'VOXEL', voxel
    if soft:
        s = o.modifiers.new('s', 'SMOOTH')
        s.factor, s.iterations = .5, soft
    if shrink:
        d = o.modifiers.new('d', 'DISPLACE')
        d.strength, d.mid_level = shrink, 0
    if keep < 1:
        o.modifiers.new('k', 'DECIMATE').ratio = keep
    return taken(o, kind, col, seed)


def normals(p):
    n = np.zeros_like(p.v)
    for q in p.f:
        a, b, c = p.v[q[0]], p.v[q[1]], p.v[q[2]]
        k = np.cross(b - a, c - a)
        for i in q:
            n[i] += k
    return unit(n)


def rough(p, amount, f, seed=0, octaves=3, push=None):
    """Pushes the surface in and out with noise."""
    p.v = p.v + normals(p) * ((noise3(p.v, f, seed, octaves) - .5) * 2 * amount * (1 if push is None else push(p.v)))[:, None]
    return p


def make(name, pieces):
    """One output object: surfaces by kind, uv, colours, rounded or flat."""
    v, f, mi, sm, n, mats = [], [], [], [], 0, []
    for p in pieces:
        m = f'k{p.kind}s{p.seed}' if p.seed else f'k{p.kind}'
        if m not in mats:
            mats.append(m)
        v.append(p.v)
        f += [tuple(i + n for i in q) for q in p.f]
        mi += [mats.index(m)] * len(p.f)
        sm += [p.round] * len(p.f)
        n += len(p.v)
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_blender(np.vstack(v)).tolist(), [], f)
    for m in mats:
        me.materials.append(material(m))
    me.polygons.foreach_set('material_index', mi)
    me.polygons.foreach_set('use_smooth', sm)
    loop = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', loop)
    uv = np.vstack([p.uv for p in pieces])[loop] * (1, -1) + (0, 1)    # the exporter turns v round
    me.uv_layers.new(name='uv').data.foreach_set('uv', uv.astype(np.float32).ravel())
    if any(p.n is not None for p in pieces):
        me.update()
        own = np.vstack([normals(p) if p.n is None else p.n for p in pieces])
        me.normals_split_custom_set_from_vertices(to_blender(own).tolist())
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.vstack([p.col for p in pieces]).astype(np.float32).ravel())
    me.color_attributes.active_color = at
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    print('made', name, len(me.vertices), 'points', flush=True)
    return o


def cycles(samples=48, gpu=True):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    if gpu:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'METAL'
        p.get_devices()
        for d in p.devices:
            d.use = True
    s.cycles.device = 'GPU' if gpu else 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    return s


def bake(o, what, distance=1.5, others=()):
    """Light per point: 'soft' (how open it lies) or 'sun' (needs a sun in the scene). Only `o` and `others` cast shadows."""
    s = bpy.context.scene
    show = {o, *others}
    was = {q: q.hide_render for q in s.objects}
    for q in s.objects:
        if q.type == 'MESH':
            q.hide_render = q not in show
    if not s.world:
        s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = distance
    me = o.data
    for m in me.materials:
        if not m.use_nodes:
            m.use_nodes = True
    at = me.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = at
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    b = s.render.bake
    b.use_pass_direct, b.use_pass_indirect, b.use_pass_color = True, False, False
    bpy.ops.object.bake(type='AO' if what == 'soft' else 'DIFFUSE', target='VERTEX_COLORS')
    px = np.empty(len(me.vertices) * 4, np.float32)
    me.color_attributes['bake'].data.foreach_get('color', px)
    me.color_attributes.remove(me.color_attributes['bake'])
    me.color_attributes.active_color = me.color_attributes['Color']
    for q, h in was.items():
        q.hide_render = h
    return px.reshape(-1, 4)[:, 0]


def colours(o, channel=None, values=None):
    at = o.data.color_attributes['Color'].data
    c = np.empty(len(at) * 4, np.float32)
    at.foreach_get('color', c)
    c = c.reshape(-1, 4)
    if channel is not None:
        c[:, channel] = values
        at.foreach_set('color', c.ravel())
    return c


def soft(o, distance=1.5, others=(), low=0.0):
    """Bakes soft shadow into alpha."""
    colours(o, 3, np.clip(low + (1 - low) * bake(o, 'soft', distance, others), 0, 1))


def export(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, use_selection=True, export_materials='EXPORT', export_image_format='NONE',
                              export_animations=False, export_skins=False, export_morph=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_apply=False)
    print('points', sum(len(o.data.vertices) for o in objects), 'written', path, flush=True)


def look(path, objects, eye, at, size=(900, 700), lens=50, sun=(-.9, .5, .5), tint=True):
    """A quick picture of the work, to check it by eye."""
    s = cycles(24)
    s.cycles.use_denoising = True
    was = {q: q.hide_render for q in s.objects}
    for q in s.objects:
        if q.type == 'MESH':
            q.hide_render = q not in objects
    for m in bpy.data.materials:
        m.use_nodes = True
        t = m.node_tree
        b = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b and tint and not t.nodes.get('vc'):
            a = t.nodes.new('ShaderNodeVertexColor')
            a.name = 'vc'
            a.layer_name = 'Color'
            t.links.new(a.outputs[0], b.inputs['Base Color'])
            b.inputs['Roughness'].default_value = .8
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    lamp = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    for o in (cam, lamp):
        s.collection.objects.link(o)
    from mathutils import Vector
    e, t, d = (Vector(to_blender(np.array([q], float))[0]) for q in (eye, at, sun))
    cam.location = e
    cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    cam.data.clip_end = 2000
    lamp.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    lamp.data.energy = 3
    if not s.world:
        s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes.get('Background')
    bg.inputs[0].default_value, bg.inputs[1].default_value = (.6, .7, .8, 1), .5
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = 'Standard'
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
    bpy.data.objects.remove(lamp)
    for q, h in was.items():
        q.hide_render = h


def relief(depth, cw, ch, place, kind=0, off=(0, 0), seed=0):
    """A wall of cells that stand out or lie back by `depth[i, j]` metres, with the sides in between.
    place(u, v, d) puts points into the world; u x v must point outwards. nan leaves a hole."""
    nu, nv = depth.shape
    V, F, T, key = [], [], [], {}

    def at(i, j, d):
        k = (i, j, round(float(d), 4))
        if k not in key:
            key[k] = len(V)
            V.append((i * cw, j * ch, d))
            T.append((i * cw, j * ch))
        return key[k]

    def own(pts):
        k = len(V)
        V.extend(pts)
        T.extend([(u + d, v + d) for u, v, d in pts])
        F.append((k, k + 1, k + 2, k + 3))
    for i in range(nu):
        for j in range(nv):
            d = depth[i, j]
            if np.isnan(d):
                continue
            F.append((at(i, j, d), at(i + 1, j, d), at(i + 1, j + 1, d), at(i, j + 1, d)))
            if i + 1 < nu and not np.isnan(depth[i + 1, j]) and abs(depth[i + 1, j] - d) > 1e-4:
                e, u, v0, v1 = depth[i + 1, j], (i + 1) * cw, j * ch, (j + 1) * ch
                own([(u, v0, e), (u, v1, e), (u, v1, d), (u, v0, d)])
            if j + 1 < nv and not np.isnan(depth[i, j + 1]) and abs(depth[i, j + 1] - d) > 1e-4:
                e, v, u0, u1 = depth[i, j + 1], (j + 1) * ch, i * cw, (i + 1) * cw
                own([(u0, v, e), (u0, v, d), (u1, v, d), (u1, v, e)])
    V = np.array(V)
    return P(place(V[:, 0], V[:, 1], V[:, 2]), F, kind, np.array(T) + off, None, False, seed)


def sun(direction, strength=math.pi):
    """One hard light in the scene, for bake(o, 'sun')."""
    from mathutils import Vector
    o = bpy.data.objects.new('key', bpy.data.lights.new('key', 'SUN'))
    o.data.energy, o.data.angle = strength, .01
    o.rotation_euler = Vector(to_blender(np.array([direction], float))[0]).to_track_quat('Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def seen(o, direction, others=()):
    """0..1 per point: whether that light reaches it, whatever way it faces."""
    lamp = sun(direction)
    got = bake(o, 'sun', 1, others)
    bpy.data.objects.remove(lamp)
    n = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('normal', n)
    nl = from_blender(n.reshape(-1, 3)) @ unit(direction)
    return np.where(nl > .08, np.clip(got / np.maximum(nl, .08), 0, 1), 1)
