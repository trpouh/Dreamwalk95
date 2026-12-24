"""Snow-covered shore: a height field, and broken ice along the water's edge."""
import math
import random
import numpy as np
from kit import Part, V, fbm, smooth, vnoise

COAST = [(-120, 22), (-88, 30), (-60, 27), (-20, 25), (8, 27), (24, 21), (33, 21), (37, 34), (38, 50), (38, 66), (38, 80), (46, 91), (70, 94), (90, 80), (120, 60),
         (135, 0), (130, -90), (110, -170), (20, -260), (-160, -260), (-240, -120), (-220, 0)]
FLAT = [(-31, -96, 21, 9), (-62, -32, -30, 3)]
RIDGE = [(64, 58), (55, 44), (54, 22), (49, -2), (47, -26), (50, -55)]
# walkable part, sampled every metre
X0, X1, Z0, Z1 = -104, 92, -116, 94


def dist_poly(x, z, pts):
    d = np.full(x.shape, 1e9)
    inside = np.zeros(x.shape, bool)
    for (ax, az), (bx, bz) in zip(pts, pts[1:] + pts[:1]):
        ex, ez = bx - ax, bz - az
        t = np.clip(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1)
        d = np.minimum(d, np.hypot(x - ax - ex * t, z - az - ez * t))
        cross = (az > z) != (bz > z)
        with np.errstate(divide='ignore', invalid='ignore'):
            xi = ax + (z - az) * ex / (ez if ez else 1e-9)
        inside ^= cross & (x < xi)
    return np.where(inside, d, -d)


def dist_line(x, z, pts):
    d = np.full(x.shape, 1e9)
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        ex, ez = bx - ax, bz - az
        t = np.clip(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1)
        d = np.minimum(d, np.hypot(x - ax - ex * t, z - az - ez * t))
    return d


def height(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float)
    d = dist_poly(x, z, COAST)
    d = d + (fbm(x * .05, z * .05, 3, 3) - .5) * 12 + (fbm(x * .3, z * .3, 3, 9) - .5) * 4
    # an undercut lip of old ice at the water, then drifts
    h = np.where(d < 0, np.maximum(-7, d * .8), smooth(0, 1.3, d) * 1.0 + smooth(1, 24, d) * 3.0)
    lumps = 1 - np.abs(fbm(x * .16, z * .16, 5, 21) * 2 - 1)
    soft = fbm(x * .045 + 3, z * .075, 4, 5) - .5
    h = h + smooth(2, 14, d) * (soft * 2.6 + (fbm(x * .55, z * .55, 3, 40) - .5) * .35)
    r = dist_line(x, z, RIDGE)
    ridge = np.exp(-(r / 8.5) ** 2) * smooth(1, 10, d)
    h = h + ridge * (2.2 + (lumps - .55) * 6.5 + (fbm(x * .5, z * .5, 4, 77) - .5) * 1.9)
    # ploughed and blown clear around the buildings
    b = np.full(x.shape, 1e9)
    for x0, z0, x1, z1 in FLAT:
        b = np.minimum(b, np.hypot(np.maximum(np.maximum(x0 - x, x - x1), 0), np.maximum(np.maximum(z0 - z, z - z1), 0)))
    k = smooth(15, 3, b)
    h = h * (1 - k) + k * (4.0 + (fbm(x * .2, z * .2, 3, 60) - .5) * .5 * smooth(0, 3, b))
    # the station's shore falls away less steeply; far land rises into the fog
    far = np.maximum(np.maximum(x - 92, -104 - x), np.maximum(-116 - z, 0))
    return h + smooth(0, 60, far) * smooth(4, 20, d) * (9 + 8 * fbm(x * .03, z * .03, 3, 8))


def axis(lo, hi, a, b, step):
    core = np.arange(a, b + .5, 1.0)
    left = [a]
    s = 1.5
    while left[-1] > lo:
        left.append(left[-1] - s)
        s = min(12, s * 1.25)
    right = [b]
    s = 1.5
    while right[-1] < hi:
        right.append(right[-1] + s)
        s = min(12, s * 1.25)
    return np.concatenate([left[:0:-1], core, right[1:]])


def build():
    p = Part('terrain')
    xs, zs = axis(-250, 230, X0, X1, 1), axis(-250, 130, Z0, Z1, 1)
    gx, gz = np.meshgrid(xs, zs)
    H = height(gx, gz)
    nx, nz = len(xs), len(zs)
    p.v = list(np.stack([gx.ravel(), H.ravel(), gz.ravel()], 1))
    p._m('snow')
    under = [(-29, -94, 19, 7), (-60, -30, -32, 1)]
    for j in range(nz - 1):
        for i in range(nx - 1):
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if any(a < cx < c and b < cz < d for a, b, c, d in under):
                continue
            q = [H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]]
            if max(q) < -3.5:
                continue
            a = j * nx + i
            f = [a, a + nx, a + nx + 1, a + 1]
            p.f.append(f)
            p.uv.extend((p.v[k][0], p.v[k][2]) for k in f)
            p.mat.append(0)
            p.sm.append(True)
    # drop vertices nobody uses
    used = sorted({k for f in p.f for k in f})
    remap = {k: i for i, k in enumerate(used)}
    p.v = [p.v[k] for k in used]
    p.f = [[remap[k] for k in f] for f in p.f]

    a, b = np.arange(X0, X1 + .5), np.arange(Z0, Z1 + .5)
    A, B = np.meshgrid(a, b)
    return p, ice(), np.round(height(A, B) * 100).astype('<i2')


def ice():
    """Slabs and blocks of broken shore ice."""
    r = random.Random(3)
    p = Part('ice')
    n, tries = 0, 0
    while n < 230 and tries < 60000:
        tries += 1
        x, z = r.uniform(-70, 92), r.uniform(-30, 92)
        h = float(height(V(x), V(z))[0])
        s = r.uniform(.2, 1.0) ** 3 * .7 + .1
        if not (-.8 < h < 1.3) and not (h < -1.5 and r.random() < .012 and s < 1.4):
            continue
        n += 1
        afloat = h < -.8
        y = -.05 if afloat else max(h, -.1) + s * .08
        yaw, tilt = r.uniform(0, 6.28), r.uniform(-.1, .1) if afloat else r.uniform(-.5, .5)
        k = r.randint(5, 8)
        rim = [(math.cos(i / k * 6.283 + r.uniform(-.25, .25)) * s * r.uniform(.7, 1.1), math.sin(i / k * 6.283) * s * r.uniform(.7, 1.1)) for i in range(k)]
        t = s * (.18 if afloat else r.uniform(.3, .55))
        def at(q, up, inset=1.0):
            a, b = q[0] * inset, q[1] * inset
            y2 = up * t + a * math.sin(tilt)
            c, d = math.cos(yaw), math.sin(yaw)
            return V(x + a * c - b * d, y + y2, z + a * d + b * c)
        cen = V(x, y, z)
        for i in range(k):
            u, w = rim[i], rim[(i + 1) % k]
            for lo, hi, ia, ib in ((-1, .6, 1, 1), (.6, 1, 1, .86)):
                P = [at(u, lo, ia), at(w, lo, ia), at(w, hi, ib), at(u, hi, ib)]
                p.patch(lambda a, b: P[0] * (1 - a) * (1 - b) + P[1] * a * (1 - b) + P[2] * a * b + P[3] * (1 - a) * b, (0, 1), (0, 1), 'ice', lambda q: q - cen, lambda a, b: (a * s, b * s))
            P = [at((0, 0), 1), at(u, 1, .86), at(w, 1, .86)]
            base = len(p.v)
            p.v.extend(P)
            m = np.cross(P[1] - P[0], P[2] - P[0])
            p.f.append([base, base + 1, base + 2] if m[1] > 0 else [base, base + 2, base + 1])
            p.uv.extend([(0, 0), (s, 0), (s, s)])
            p.mat.append(p._m('snow'))
            p.sm.append(False)
    return p
