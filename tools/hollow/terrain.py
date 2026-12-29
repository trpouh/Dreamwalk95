"""The ground: a smooth sheet through measured points, with moss cushions on it."""
import os
import sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'horns'))
from kit import fbm, smooth, _hash  # noqa: E402
import plan as P  # noqa: E402

X0, X1, Z0, Z1 = -46, 84, -118, 26

# x, distance north, height
CONTROL = [(0, -26, -.3), (0, 0, 0), (-7.3, 11, .1), (-13.6, 31, .1), (-10, 20, .15), (0, 22, -1.0), (3, 9, -.25), (0, 13, -.6), (-3, 17, -.4), (6, 26, -.4), (-5, 40, -.1), (0, 40, 0), (-5, 56, 1.5), (-23, 100, 1.4), (14, 72, 9.6), (15, 82, 9.9), (25, 57, 7.6), (12, 58, 5.2),
           (55, 86, 17.6), (55, 74, 17.2), (30, 104, 13), (15, 39, 2.6), (25, 39, 5), (11.5, 14.5, 1.5), (8, 7, .4), (22, 22, 4.4), (40, 40, 9.5), (62, 60, 17), (75, 40, 20), (45, 10, 11), (30, -10, 6), (70, 0, 20),
           (-17, 8, -3.0), (-23, 32, -4.5), (-32, 20, -9), (-40, 50, -9), (-20, 62, -1.8), (-34, 78, -3), (-14, -8, -2.2), (-30, -14, -7), (-10, -5, -1.2), (-12, 120, 4), (-45, 110, 1), (90, 110, 28), (60, 118, 22), (20, 125, 15), (-46, 0, -10), (85, 80, 25), (10, -26, 1)]


def spline():
    c = np.array(CONTROL, float)
    n = len(c)

    def k(r2):
        return np.where(r2 > 0, r2 * np.log(r2 + 1e-9), 0) * .5
    d = ((c[:, None, :2] - c[None, :, :2]) ** 2).sum(-1)
    A = np.zeros((n + 3, n + 3))
    A[:n, :n] = k(d) + np.eye(n) * 1.2
    A[:n, n], A[:n, n + 1:], A[n, :n], A[n + 1:, :n] = 1, c[:, :2], 1, c[:, :2].T
    w = np.linalg.solve(A, np.r_[c[:, 2], 0, 0, 0])

    def f(x, z):
        out = w[n] + w[n + 1] * x - w[n + 2] * z
        for (a, b, _), q in zip(c, w):
            out = out + q * k((x - a) ** 2 + (z + b) ** 2)
        return out
    return f


SHEET = spline()
FLATS = [(P.HALL.x, P.HALL.z, 10.5, 5, P.HALL_FLOOR - .35), (P.HOUSE.x, P.HOUSE.z, 9.7, 3, P.HOUSE.base), (P.ARCADE.x, P.ARCADE.z + 3, 10, 5, P.ARCADE.base), (P.CAMP[0], P.CAMP[1], 2.6, 2.5, -1.35), (0, 0, .7, 1.6, 0), (-7.3, -11.3, .8, 2.5, .12)]


def base(x, z):
    """The ground without cushions; what the player walks on, more or less."""
    h = SHEET(x, z) + (fbm(x * .09, z * .09, 4, 5) - .5) * .8
    for a, b, r, soft, y in FLATS:
        k = smooth(r + soft, r, np.hypot(x - a, z - b))
        h = h * (1 - k) + y * k
    for i, (a, b, r) in enumerate(P.STONES):
        k = smooth(r + 1.6, r, np.hypot(x - a, z - b))
        h = h * (1 - k) + STONE_Y[i] * k if STONE_Y else h
    return h


STONE_Y = []
STONE_Y = [float(base(np.array(a, float), np.array(b, float))) for a, b, _ in P.STONES]


def path(x, z):
    """1 on the trodden ridge path."""
    pts = [(-1.5, 3), (-4, -4), (-7.6, -11), (-10.5, -20), (-13.4, -31), (-11.5, -42), (-9, -50)]
    d = np.full(np.shape(x), 1e9)
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        ex, ez = bx - ax, bz - az
        t = np.clip(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1)
        d = np.minimum(d, np.hypot(x - ax - ex * t, z - az - ez * t))
    return smooth(1.5, .5, d + (fbm(x * .6, z * .6, 3, 8) - .5) * 1.2)


def crown(x, z):
    """0 in the gaps between cushions, 1 on top of them; 1 where there are none."""
    c, k = cushions(x, z, True)
    return 1 - k + np.minimum(c / .8, k)


def cushions(x, z, parts=False):
    """Rounded domes that shoulder against each other, in two sizes."""
    out = 0
    for cell, amp, seed in ((2.5, 1.05, 1), (1.2, .42, 2)):
        gx, gz = x / cell + (fbm(x * .3, z * .3, 2, 70) - .5), z / cell + (fbm(x * .3, z * .3, 2, 71) - .5)
        ix, iz = np.floor(gx), np.floor(gz)
        best = np.zeros(np.shape(x))
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                a, b = ix + i, iz + j
                px, pz = a + .22 + .56 * _hash(a, b, seed), b + .22 + .56 * _hash(a, b, seed + 9)
                r = .46 + .26 * _hash(a, b, seed + 20)
                q = 1 - ((gx - px) ** 2 + (gz - pz) ** 2) / r ** 2
                best = np.maximum(best, np.clip(q, 0, 1) ** .62 * (.45 + .8 * r))
        out = out + best * amp
    k = .72 + .28 * smooth(.36, .6, fbm(x * .055, z * .055, 3, 33))
    k = k * (1 - path(x, z) * .93)
    # low along the ridge, so the two walkers can be seen from the start
    k = k * (.16 + .84 * smooth(-3.5, 2.5, x + smooth(-6, -34, z) * 9 + smooth(-36, -44, z) * 40))
    for a, b, r, soft, _ in FLATS:
        k = k * smooth(r - .5, r + 2.5, np.hypot(x - a, z - b))
    for a, b, r in P.STONES:
        k = k * smooth(r - .3, r + .8, np.hypot(x - a, z - b))
    return (out * k, k) if parts else out * k


def height(x, z):
    fine = (fbm(x * 1.3, z * 1.3, 3, 12) - .5) * .16
    return base(x, z) + cushions(x, z) + fine


def axis(lo, hi, a, b, step):
    core = np.arange(a, b + step / 2, step)
    l, r, s = [], [], step
    v = a
    while v > lo:
        s = min(5, s * 1.18)
        v -= s
        l.append(v)
    v, s = b, step
    while v < hi:
        s = min(5, s * 1.18)
        v += s
        r.append(v)
    return np.r_[l[::-1], core, r]


def build(Part, draft):
    p = Part('ground')
    st = .55 if draft else .32
    xs, zs = axis(-150, 170, -30, 62, st), axis(-210, 70, -92, 12, st)
    X, Z = np.meshgrid(xs, zs)
    Y = height(X, Z)
    far = np.maximum.reduce([X - 84, -46 - X, -118 - Z, Z - 26, np.zeros_like(X)])
    Y = Y * (1 - smooth(0, 60, far)) + smooth(0, 60, far) * np.clip(Y, -10, 26)
    p.grid(np.stack([X, Y, Z], -1), np.stack([X, Z], -1), 'moss', flip=True)
    A, B = np.meshgrid(np.arange(X0, X1 + .5), np.arange(Z0, Z1 + .5))
    walk = base(A, B) + cushions(A, B) * .55
    return p, np.round(walk * 100).astype('<i2')
