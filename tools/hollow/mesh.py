"""Mesh kit for the hollow: grids of points in game coordinates (metres, x east,
y up, z south), turned into one Blender object per part."""
import bpy
import numpy as np

TAU = 2 * np.pi


def curve(pts, n):
    """Catmull-Rom through 2D/3D points, n samples evenly spaced along its length."""
    p = np.asarray(pts, float)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = q[i:i + 4]
        t = np.linspace(0, 1, 24, endpoint=False)[:, None]
        out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    s = np.vstack([*out, p[-1:]])
    l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s, axis=0), axis=1))]
    g = np.linspace(0, l[-1], n)
    return np.stack([np.interp(g, l, s[:, k]) for k in range(s.shape[1])], 1)


class Part:
    def __init__(self, name):
        self.name, self.v, self.f, self.uv, self.mi, self.mats, self.n = name, [], [], [], [], [], 0

    def grid(self, P, uv, mat, flip=False, keep=None):
        """P: (rows, columns, 3). `keep` (rows-1, columns-1) drops quads."""
        P, uv = np.asarray(P, float), np.asarray(uv, float)
        h, w = P.shape[:2]
        i = self.n + np.arange(h * w).reshape(h, w)
        q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1)
        q = q[keep] if keep is not None else q.reshape(-1, 4)
        self._add(P.reshape(-1, 3), uv.reshape(-1, 2), q[:, ::-1] if flip else q, mat)

    def _add(self, v, uv, q, mat):
        if mat not in self.mats:
            self.mats.append(mat)
        self.v.append(v)
        self.uv.append(uv)
        self.f.append(q)
        self.mi.append(np.full(len(q), self.mats.index(mat)))
        self.n += len(v)

    def tube(self, pts, r, mat, sides=6, wobble=0, seed=0, caps=False):
        """Round tube along points; `r` is one radius or one per point."""
        p = np.asarray(pts, float)
        r = np.broadcast_to(np.asarray(r, float), (len(p),))
        d = np.gradient(p, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None] + 1e-9
        up = np.array([0, 1., 0]) if abs(d[:, 1]).mean() < .8 else np.array([1., 0, 0])
        s = np.cross(d, up)
        s /= np.linalg.norm(s, axis=1)[:, None]
        t = np.cross(d, s)
        a = np.linspace(0, TAU, sides + 1)
        rr = r[:, None] * (1 + wobble * np.sin(a * 3 + np.arange(len(p))[:, None] * .7 + seed)) if wobble else r[:, None] * np.ones_like(a)
        P = p[:, None] + (s[:, None] * np.cos(a)[:, None] + t[:, None] * np.sin(a)[:, None]) * rr[..., None]
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
        self.grid(P, np.stack(np.broadcast_arrays(a[None] * r.max(), l[:, None]), -1), mat, flip=True)
        if caps:
            for k, fl in ((0, True), (-1, False)):
                self.grid(np.stack([P[k], np.repeat(p[k][None], sides + 1, 0)]), np.zeros((2, sides + 1, 2)), mat, flip=fl)

    def box(self, c, size, mat, yaw=0.0):
        x, y, z = np.asarray(size, float) / 2
        cs, sn = np.cos(yaw), np.sin(yaw)
        for ax in range(3):
            for sg in (-1, 1):
                q = np.zeros((2, 2, 3))
                a, b = [(1, 2), (2, 0), (0, 1)][ax]
                h = (x, y, z)
                q[..., ax] = sg * h[ax]
                q[..., a] = np.array([[-h[a], h[a]]] * 2)
                q[..., b] = np.array([[-h[b]] * 2, [h[b]] * 2])
                uv = np.stack([q[..., a], q[..., b]], -1)
                w = np.stack([q[..., 0] * cs + q[..., 2] * sn, q[..., 1], -q[..., 0] * sn + q[..., 2] * cs], -1)
                self.grid(w + np.asarray(c, float), uv, mat, flip=sg < 0)

    def lathe(self, prof, c, mat, cols=96, local=False, wave=None, keep=None, flip=False, a0=0.0, a1=TAU):
        """Turns (radius, height) points around a vertical axis at c.
        local: uv = position relative to the axis, otherwise (arc, height) in metres."""
        prof = np.asarray(prof, float)
        a = np.linspace(a0, a1, cols + 1)
        r, y = np.repeat(prof[:, :1], cols + 1, 1), np.repeat(prof[:, 1:], cols + 1, 1)
        A = np.repeat(a[None], len(prof), 0)
        if wave:
            r, y = wave(A, r, y)
        P = np.stack([c[0] + r * np.sin(A), c[1] + y, c[2] + r * np.cos(A)], -1)
        uv = P[..., [0, 2]] - np.array([c[0], c[2]]) if local else np.stack([A * prof[:, 0].max(), np.repeat((np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])[:, None], cols + 1, 1)], -1)
        k = None
        if keep is not None:
            k = keep((A[:-1, :-1] + A[1:, 1:]) / 2, (y[:-1, :-1] + y[1:, 1:]) / 2)
        # the profile runs top to bottom
        self.grid(P, uv, mat, flip=not flip, keep=k)

    def build(self, mats):
        me = bpy.data.meshes.new(self.name)
        v = np.vstack(self.v)
        q = np.vstack(self.f)
        me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], q.tolist())
        for m in self.mats:
            me.materials.append(mats[m])
        me.polygons.foreach_set('material_index', np.concatenate(self.mi).astype(np.int32))
        me.polygons.foreach_set('use_smooth', np.ones(len(q), bool))
        me.uv_layers.new(name='metres').data.foreach_set('uv', np.vstack(self.uv)[q.ravel()].astype(np.float32).ravel())
        me.update()
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        return o
