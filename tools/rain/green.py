"""What grows: roots that hang into the ring, and ferns. A frond is a strip; the shader cuts its leaves out (uv: across, along)."""
from sculpt import *

ROOT, FERN = 2, 3


def roots(p):
    d = np.random.default_rng(12)
    out = []
    for i in range(120):
        a = math.pi / 2 + d.normal(0, .62)
        long = d.uniform(.3, 1.3) + (d.uniform(1, 3.2) if d.random() < .22 else 0)
        if i < 9:                       # one thick bundle on the right
            a, long = .42 + d.normal(0, .025), d.uniform(2.5, 6.0)
        x, y, z = math.cos(a) * (p['r'] + .35), p['y'] + math.sin(a) * (p['r'] + .35), d.uniform(-1, 1) * p['half'] * .92
        t = np.linspace(0, 1, 7)
        sway = np.cumsum(d.normal(0, .05, (7, 2)), 0) * long ** .5
        path = np.stack([x + sway[:, 0], y - t * long, z + sway[:, 1]], 1)
        w = d.uniform(.014, .035) * (1.5 if i < 9 else 1)
        out.append(sweep(path, (w * (1.15 - t)), 4, ROOT, n=10))
        for _ in range(int(long * 3)):  # hairs
            s = d.uniform(.1, .95)
            at = np.array([np.interp(s, t, path[:, k]) for k in range(3)])
            l = d.uniform(.15, .6)
            out.append(sweep([at, at + A(d.normal(0, .12), -l * .6, d.normal(0, .12)), at + A(d.normal(0, .16), -l, d.normal(0, .16))], .008, 3, ROOT))
    return out


def fern(seed):
    d = np.random.default_rng(seed + 3)
    out, n = [], (11, 8, 14)[seed]
    for i in range(n):
        a, long, lift = 2 * math.pi * i / n + d.normal(0, .2), d.uniform(.75, 1.15), d.uniform(.5, 1.0) if i % 3 else d.uniform(.9, 1.35)
        t = np.linspace(0, 1, 7)
        r, y = long * np.sin(t * 1.5) * (1.12 - .25 * lift), long * (lift * np.sin(t * 1.9) * .62 - t ** 2.2 * .30)
        u, v = A(math.cos(a), 0, -math.sin(a)), A(math.sin(a), 0, math.cos(a))
        twist, w = d.normal(0, .25), .20 * long * (.6 + .8 * np.sin(np.clip(t * 1.12 + .1, 0, 1) * math.pi))
        rows = [[u * rr + A(0, yy, 0) + v * s * ww + A(0, (-.28 * abs(s) + twist * s) * ww, 0) for s in (-1, 0, 1)] for rr, yy, ww in zip(r, y, w)]
        q = skin(rows, FERN, False, False)
        q.n = np.tile(unit(u * .35 + UP), (len(q.v), 1))
        q.paint(lambda p: np.stack([np.full(len(p), d.uniform(.7, 1.15)), np.clip(p[:, 1] * 1.3 + .25, 0, 1), np.ones(len(p))], 1))
        out.append(q)
    return out
