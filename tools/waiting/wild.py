"""Rocks with flat faces as a painter sees them, crags, and firs."""
from house import *


def chunk(d, size, cuts=13, n=13, upright=0.):
    """A ball cut by planes."""
    p = ball((0, 0, 0), 1, n, ROCK)
    o = unit(p.v)
    N = unit(d.normal(0, 1, (cuts, 3)) * A(1, 1 - upright * .6, 1))
    D = d.uniform(.55, .95, cuts)
    q = o @ N.T
    r = np.min(np.where(q > .02, D / np.maximum(q, .02), 9), 1)
    p.v = o * np.minimum(r, 1.15)[:, None] * size
    p.round = False
    p.uv = np.stack([p.v[:, 0] + p.v[:, 2] * .6, p.v[:, 1]], 1)
    return p


def rock(seed):
    """About one metre in half width; sits in the ground."""
    d = np.random.default_rng(40 + seed)
    o = [chunk(d, A(.72, .52, .6)).turn('y', d.uniform(0, 6)).move(0, .12, 0)]
    for i in range(4 + seed % 3):
        a, s = d.uniform(0, 6.3), d.uniform(.22, .48)
        o.append(chunk(d, A(1, d.uniform(.5, .9), .8) * s, 10, 9).turn('y', d.uniform(0, 6)).turn('z', d.uniform(-.4, .4)).move(math.cos(a) * .72, d.uniform(0, .12), math.sin(a) * .55))
    return [q.paint((1, 1, 1) if i == 0 else tuple(A(1, 1, 1) * d.uniform(.8, 1.15))) for i, q in enumerate(o)]


def crag(seed):
    """A broken face of leaning slabs, about 20 m wide."""
    d = np.random.default_rng(70 + seed)
    o = []
    for i in range(20):
        x, z = d.uniform(-9, 9), d.uniform(-5, 5)
        h = d.uniform(3, 8) * (1 - abs(x) / 15) * (1 - z / 14)
        o.append(chunk(d, A(d.uniform(1.8, 3.6), h, d.uniform(1.6, 3)), 12, 11, .5).turn('z', d.uniform(-.35, .1)).turn('y', d.uniform(-.6, .6)).move(x, h * .25 - 1.2, z).paint(tuple(A(1, 1, 1) * d.uniform(.75, 1.2))))
    return o


def fir(seed):
    """One metre of width belongs to three of height; 1 high, scaled by the game. uv: along the bough, across it -1..1."""
    d = np.random.default_rng(90 + seed)
    o = [sweep([(0, -.06, 0), (0, .5, 0), (0, .98, 0)], [(.018, .018), (.011, .011), (.002, .002)], 6, PAINT, 6, col=(.15, .11, .10))]
    V, F, T, n = [], [], [], 0
    y = .07
    while y < .97:
        t = (y - .07) / .9
        l = (.27 * (1 - t) ** .85 + .015) * d.uniform(.8, 1.12)
        m = max(4, int(9 - 4 * t))
        a0 = d.uniform(0, 6)
        for i in range(m):
            a, q = a0 + i * 2 * math.pi / m + d.normal(0, .15), l * d.uniform(.72, 1.15)
            u, s = A(math.cos(a), 0, math.sin(a)), A(-math.sin(a), 0, math.cos(a))
            w, drop = q * .40 + .012, q * d.uniform(.25, .55)
            for tilt in (0, 1):
                e = s * w if not tilt else A(0, w * .62, 0) + s * w * .2
                p0, p1, p2 = A(0, y, 0), A(0, y - drop * .25, 0) + u * q * .55, A(0, y - drop + q * .12, 0) + u * q
                V += [p0 - e * .5, p0 + e * .5, p1 - e, p1 + e, p2 - e * .35, p2 + e * .35]
                T += [(0, 0), (0, 1), (.55, 0), (.55, 1), (1, 0), (1, 1)]
                F += [(n, n + 1, n + 3, n + 2), (n + 2, n + 3, n + 5, n + 4)]
                n += 6
        y += .028 + .030 * (1 - t) * d.uniform(.8, 1.2)
    p = P(V, F, FIR, T)
    c = p.v * A(1, 0, 1)
    p.n = unit(unit(c + 1e-4) + A(0, .5, 0))
    p.paint(lambda v: np.ones((len(v), 1)) * np.clip(.5 + np.linalg.norm(v * A(1, 0, 1), axis=1) * 3, 0, 1.2)[:, None])
    return o + [p]
