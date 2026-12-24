"""Mesh kit for the horn station: geometry is collected in game coordinates
(metres, x east, y up, z south) with UVs in metres, then turned into Blender
objects. Boxes also leave a collision solid behind."""
import math
import bpy
import numpy as np

SOLIDS = []


def solid(x0, y0, z0, x1, y1, z1):
    SOLIDS.append([round(float(v), 3) for v in (x0, y0, z0, x1, y1, z1)])


# ---------------- noise ----------------

def _hash(ix, iy, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 974634777) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffffff) / 4294967296.0


def vnoise(x, y, seed=0):
    x, y = np.asarray(x, float), np.asarray(y, float)
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = _hash(ix, iy, seed), _hash(ix + 1, iy, seed)
    c, d = _hash(ix, iy + 1, seed), _hash(ix + 1, iy + 1, seed)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy


def fbm(x, y, octaves=4, seed=0):
    s, amp, norm, f = 0.0, 0.5, 0.0, 1.0
    for i in range(octaves):
        s = s + amp * vnoise(np.asarray(x) * f + i * 7.3, np.asarray(y) * f - i * 3.1, seed + i * 17)
        norm += amp
        amp *= 0.5
        f *= 2.03
    return s / norm


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------- vectors ----------------

def V(*a):
    return np.array(a, float)


def unit(a):
    return a / np.linalg.norm(a)


# ---------------- meshes ----------------

class Part:
    """One output object."""

    def __init__(self, name):
        self.name = name
        self.v, self.f, self.uv, self.mat, self.sm = [], [], [], [], []
        self.mats = []
        self.copies = []  # (vertex, vertex to take its light from)

    def _m(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def patch(self, fn, us, vs, mat, face, uv=None, smooth=False):
        """Grid of fn(u, v). `face(p)` gives the side it should be seen from."""
        nu, nv, base = len(us), len(vs), len(self.v)
        pts = [[np.asarray(fn(u, v), float) for u in us] for v in vs]
        for row in pts:
            self.v.extend(row)
        uv = uv or (lambda u, v: (u, v))
        a, b, c = pts[nv // 2 - 1 if nv > 2 else 0][nu // 2 - 1 if nu > 2 else 0], None, None
        j, i = (nv // 2 - 1 if nv > 2 else 0), (nu // 2 - 1 if nu > 2 else 0)
        n = np.cross(pts[j][i + 1] - a, pts[j + 1][i + 1] - a)
        flip = np.dot(n, face(a)) < 0
        mi = self._m(mat)
        for j in range(nv - 1):
            for i in range(nu - 1):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                if flip:
                    q.reverse()
                self.f.append([base + y * nu + x for x, y in q])
                self.uv.extend(uv(us[x], vs[y]) for x, y in q)
                self.mat.append(mi)
                self.sm.append(smooth)

    def rect(self, axis, at, a0, b0, a1, b1, mat, sign, cell=None):
        """Axis-aligned rectangle facing sign * axis. Along x: (z, y); y: (x, z); z: (x, y)."""
        n = (lambda l: max(1, int(math.ceil(l / cell)))) if cell else (lambda l: 1)
        us = np.linspace(a0, a1, n(a1 - a0) + 1)
        vs = np.linspace(b0, b1, n(b1 - b0) + 1)
        fn = {'x': lambda u, v: (at, v, u), 'y': lambda u, v: (u, at, v), 'z': lambda u, v: (u, v, at)}[axis]
        d = {'x': V(sign, 0, 0), 'y': V(0, sign, 0), 'z': V(0, 0, sign)}[axis]
        self.patch(fn, us, vs, mat, lambda p: d)

    def box(self, x0, y0, z0, x1, y1, z1, mat, skip='', walk=True, cell=None):
        """skip: faces to leave out, of 'e w u d s n'."""
        if 'e' not in skip: self.rect('x', x1, z0, y0, z1, y1, mat, 1, cell)
        if 'w' not in skip: self.rect('x', x0, z0, y0, z1, y1, mat, -1, cell)
        if 'u' not in skip: self.rect('y', y1, x0, z0, x1, z1, mat, 1, cell)
        if 'd' not in skip: self.rect('y', y0, x0, z0, x1, z1, mat, -1, cell)
        if 's' not in skip: self.rect('z', z1, x0, y0, x1, y1, mat, 1, cell)
        if 'n' not in skip: self.rect('z', z0, x0, y0, x1, y1, mat, -1, cell)
        if walk:
            solid(x0, y0, z0, x1, y1, z1)

    def tube(self, a, b, r, mat, sides=6, seg=1, r1=None):
        """Round bar. Its ends usually sit inside other parts, so with seg > 1
        they take their baked light from the next ring."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        r1 = r if r1 is None else r1
        L = np.linalg.norm(b - a)
        if L < 1e-4:
            return
        d = (b - a) / L
        s = unit(np.cross(d, V(0, 1, 0) if abs(d[1]) < 0.95 else V(1, 0, 0)))
        t = np.cross(d, s)
        base = len(self.v)
        ph = math.pi / 4 if sides == 4 else 0
        for k in range(seg + 1):
            q = k / seg
            for i in range(sides):
                w = ph + i / sides * 2 * math.pi
                self.v.append(a + (b - a) * q + (s * math.cos(w) + t * math.sin(w)) * (r + (r1 - r) * q))
        mi = self._m(mat)
        for k in range(seg):
            for i in range(sides):
                j = (i + 1) % sides
                self.f.append([base + k * sides + i, base + (k + 1) * sides + i, base + (k + 1) * sides + j, base + k * sides + j])
                c = 2 * math.pi * r / sides
                self.uv.extend([(i * c, k / seg * L), (i * c, (k + 1) / seg * L), ((i + 1) * c, (k + 1) / seg * L), ((i + 1) * c, k / seg * L)])
                self.mat.append(mi)
                self.sm.append(True)
        if seg > 1:
            for i in range(sides):
                self.copies.append((base + i, base + sides + i))
                self.copies.append((base + seg * sides + i, base + (seg - 1) * sides + i))

    def rail(self, pts, mat='rail', h=1.1, gap=1.6, walk=True, bars=(0.38, 0.74, 1.1)):
        """Handrail along a polyline of floor points."""
        for p, q in zip(pts, pts[1:]):
            p, q = np.asarray(p, float), np.asarray(q, float)
            n = max(1, round(np.linalg.norm(q - p) / gap))
            for k in range(n + 1):
                o = p + (q - p) * k / n
                self.tube(o, o + V(0, h, 0), 0.032, mat, 4)
            for y in bars:
                self.tube(p + V(0, y, 0), q + V(0, y, 0), 0.034 if y == bars[-1] else 0.02, mat, 4, max(1, int(n / 2)))
            if walk:
                lo, hi = np.minimum(p, q), np.maximum(p, q)
                solid(lo[0] - 0.04, lo[1], lo[2] - 0.04, hi[0] + 0.04, hi[1] + h, hi[2] + 0.04)

    def build(self, mats):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([(p[0], -p[2], p[1]) for p in self.v], [], self.f)
        for m in self.mats:
            me.materials.append(mats[m])
        me.polygons.foreach_set('material_index', self.mat)
        me.polygons.foreach_set('use_smooth', self.sm)
        layer = me.uv_layers.new(name='metres')
        layer.data.foreach_set('uv', np.asarray(self.uv, np.float32).ravel())
        me.validate()
        me.update()
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o
