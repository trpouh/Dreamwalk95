"""The place: towers, the ring, lamps, piers, posts, shore, plants, birds.
Kind 17 is wall: colour = (sun reaches it, sky it sees, metres below the edge above / 10, soft shadow)."""
from sculpt import *
from boat import PAINT, LENS, METAL, mixc, worn

RING, WOOD, LEAF, EYE, FRONT, MUD, RIM, TUBE, WALL, RECESS = 9, 3, 4, 5, 9, 12, 15, 16, 17, 6

# x0, x1, z0, z1, storeys (bottom, top, how far it stands out, ledge), seed
TOWERS = [
    (47.2, 78, -63, -44, [(-3, 5.7, 0), (5.75, 7.8, -.6), (8.7, 12.5, 0), (13.4, 19.3, .3, 1), (20.3, 23.7, .3, 1), (24.3, 30.5, 1.6), (31.5, 42, 3.2), (43, 52, 2.2), (53, 75, 4.5)], 3),
    (84, 116, -76, -50, [(-3, 6, 0), (7, 14, .6, 1), (15, 19, -.5), (20, 29, 1.2, 1), (30, 41, .4), (42, 70, 2.8)], 7),
    (-80, -54, -84, -62, [(-3, 7, 0), (8, 18, .5, 1), (19, 23, -.6), (24, 37, 1.5, 1), (38, 60, 3)], 11),
    (-124, -92, -74, -50, [(-3, 5, 0), (6, 9, -.7), (10, 20, .6, 1), (21, 27, 0), (28, 55, 2.4)], 19),
]


def face(nu, nv, d, style):
    """How far each half metre of a storey stands out."""
    D = np.zeros((nu, nv))

    def rect(i, j, w, h, v):
        D[max(1, i):min(nu - 1, i + w), max(1, j):min(nv - 1, j + h)] = v
    if style == 0 and nv > 5:                       # tall slots in groups
        h = max(2, int(nv * d.uniform(.4, .65)))
        j, i = int(nv * .22), 2
        while i < nu - 3:
            for _ in range(d.integers(2, 6)):
                rect(i, j, 1, h, -.75)
                i += 2
            i += d.integers(5, 16)
        rect(1, j + h + 1, nu, 1, .22)
    elif style == 1:                                # pilasters
        step = int(d.integers(9, 15))
        for i in range(1, nu, step):
            rect(i, 0, 1, nv, .25)
            if d.random() < .25:
                rect(i + 1, 1, step - 1, max(1, nv // 2), -.35)
    elif style == 2:                                # slats
        for i in range(2, nu - 5, 9):
            if d.random() < .3:
                for j in range(2, nv - 2, 2):
                    rect(i, j, 6, 1, .18)
    elif style == 3 and nv > 6:                     # a dark hall behind columns
        k = int(d.integers(2, max(3, nu - 14)))
        for i in range(k, k + 11):
            if (i - k) % 4 < 3:
                rect(i, 2, 1, nv - 5, -1.5)
        rect(k - 1, nv - 3, 13, 1, .3)
    for _ in range(int(nu * nv / 130)):             # boxes, hatches, plates
        w, h = int(d.integers(1, 5)), int(d.integers(1, 3))
        rect(int(d.integers(1, nu)), int(d.integers(1, nv)), w, h, float(d.choice([.1, .16, .28, .5, -.3], p=[.3, .3, .2, .1, .1])))
    return D


def wall(x0, y0, z0, x1, y1, z1, d, plain=False, ch=.06):
    """A storey. Front and both sides are worked, the rest is plain."""
    out, h = [], y1 - y0
    off = (float(d.uniform(0, 30)), float(d.uniform(0, 30)))
    if plain:
        p = box(x0, y0, z0, x1, y1, z1, WALL, ch, off=off)
        p.col[:, 2] = np.clip((y1 - p.v[:, 1]) / 10, 0, 1)
        return [p]
    lids = box(x0, y0, z0, x1, y1, z1, WALL, 0, off=off, skip='ewsn')
    lids.col[:, 2] = .1
    out.append(lids)
    nv = max(3, round(h / .5))
    for w, place in ((x1 - x0, lambda u, v, q: np.stack([x0 + u, y0 + v, z1 + q], 1)),
                     (z1 - z0, lambda u, v, q: np.stack([x0 - q, y0 + v, z0 + u], 1)),
                     (z1 - z0, lambda u, v, q: np.stack([x1 + q, y0 + v, z1 - u], 1))):
        nu = max(4, round(w / .5))
        p = relief(face(nu, nv, d, int(d.integers(0, 4))), w / nu, h / nv, place, WALL, off)
        p.col[:, 2] = np.clip((y1 - p.v[:, 1]) / 10, 0, 1)
        out.append(p)
    return out


def strands(d, n, x0, x1, y, z, long):
    """Moss that hangs from an edge."""
    out = []
    spots = d.uniform(x0, x1, max(1, n // 14))
    for _ in range(n):
        x, l = float(np.clip(d.choice(spots) + d.normal(0, .8), x0, x1)), long * d.uniform(.25, 1) ** 2
        t = np.linspace(0, 1, 5)
        wide = d.uniform(.05, .22) * (1 - t ** 2 * .9)
        drift = np.cumsum(d.normal(0, .05, 5))
        rows = [np.stack([x + drift + s * wide, y + .05 - l * t, z + .03 + .05 * t], 1) for s in (-1, 0, 1)]
        rows[1][:, 2] += .05
        p = skin(rows, LEAF, False, False, uv=np.stack([np.repeat([0, .5, 1], 5), np.tile(t * .35, 3)], 1), flip=True)
        out.append(p)
    return out


def tower(x0, x1, z0, z1, storeys, seed):
    d, out = np.random.default_rng(seed), []
    for i, (y0, y1, o, *ledge) in enumerate(storeys):
        a, b, c, e = x0 - o, x1 + o, z0 - o, z1 + o
        out += wall(a, y0, c, b, y1, e, d)
        if i:
            prev = storeys[i - 1][1]
            core = box(a + 1.6, prev, c + 1.6, b - 1.6, y0, e - 1.6, WALL, 0, seed=1)
            core.col[:, 2] = 0
            out.append(core)
            for x in np.arange(a + .8, b - .5, 3.1):      # stubs that carry the storey above
                out.append(box(x, prev - .05, e - 1.0, x + .55, y0 + .05, e - 1.5, WALL, seed=1))
        if ledge:
            out += wall(a - 1, y0 - .42, c - 1, b + 1, y0, e + 1, d, True)
            for x in np.arange(a - .4, b + .6, 2.4):      # brackets
                k = P([(x, y0 - .42, e + .9), (x, y0 - .42, e), (x, y0 - 1.5, e), (x + .22, y0 - .42, e + .9), (x + .22, y0 - .42, e), (x + .22, y0 - 1.5, e)], [(0, 1, 2), (5, 4, 3), (0, 2, 5, 3)], WALL, None, None, False)
                out.append(k)
            for h in (.5, 1.0):
                out.append(sweep([(a - .8, y0 + h, e + .85), ((a + b) / 2, y0 + h - .05, e + .85), (b + .8, y0 + h, e + .85)], .04, 5, METAL, 12))
                out.append(sweep([(a - .85, y0 + h, c), (a - .85, y0 + h, e + .85)], .04, 5, METAL))
            for x in np.arange(a - .8, b + .9, 1.6):
                if d.random() < .88:
                    out.append(sweep([(x, y0, e + .85), (x + d.normal(0, .03), y0 + 1.0, e + .85)], .035, 5, METAL))
            for z in np.arange(c, e + .5, 1.9):
                out.append(sweep([(a - .85, y0, z), (a - .85, y0 + 1.0, z)], .035, 5, METAL))
            out += strands(d, int((b - a) * 1.5), a - 1, b + 1, y0 - .38, e + 1, 2.6)
        # pipes that climb the front and the sides, cables that sag
        if y1 - y0 > 4:
            for _ in range(int(d.integers(2, 6))):
                x, r = d.uniform(a + 1, b - 1), d.choice([.06, .09, .16])
                bend = d.uniform(-2, 2)
                m = d.uniform(y0 + 1, y1 - 1)
                out.append(sweep([(x, y0, e + .55), (x, m - .3, e + .55), (x + bend * .15, m, e + .55), (x + bend * .85, m, e + .55), (x + bend, m + .3, e + .55), (x + bend, y1, e + .55)], r, 7, METAL))
            for s, q in ((-1, a - .55), (1, b + .55)):
                for _ in range(2):
                    z = d.uniform(c + 2, e - 1)
                    out.append(sweep([(q, y0, z), (q, y1, z)], d.choice([.07, .13]), 7, METAL))
        if i > 1 and d.random() < .8:
            xa, xb = a + d.uniform(0, 6), b - d.uniform(0, 6)
            t = np.linspace(0, 1, 16)
            out.append(sweep(np.stack([xa + (xb - xa) * t, y1 - .2 - 2.2 * np.sin(math.pi * t) * d.uniform(.4, 1), np.full(16, e + .7)], 1), .035, 5, METAL))
        if y1 - y0 > 3:
            out += strands(d, int((b - a) * .8), a, b, y0, e, 1.8)
    return out


def ring(R):
    """In its own space: middle at 0, front at z 0. uv in metres: round it, and across."""
    inner, outer, deep = R['inner'], R['outer'], R['deep']
    d, out, B = np.random.default_rng(5), [], 11.3
    tau = 2 * math.pi

    def arc(a0, a1, r0, r1, z0, z1, kind, n, ch, across):
        """A bent block, chamfered towards us. across(r, z) -> uv.y"""
        a = np.linspace(a0, a1, n)
        prof = [(r1, z0), (r1, z1 - ch), (r1 - ch, z1), (r0 + ch, z1), (r0, z1 - ch), (r0, z0)]
        for (ra, za), (rb, zb) in zip(prof, prof[1:]):
            rows = [np.stack([np.cos(a) * q, np.sin(a) * q, np.full(n, w)], 1) for q, w in ((ra, za), (rb, zb))]
            uv = np.vstack([np.stack([a * inner, np.full(n, across(q, w))], 1) for q, w in ((ra, za), (rb, zb))])
            out.append(skin(rows, kind, False, False, uv=uv, round_=False, seed=1 if kind == FRONT else 0))
        for s, e in ((a0, 1), (a1, -1)):
            pts = np.array([[math.cos(s) * q, math.sin(s) * q, w] for q, w in prof])
            out.append(P(pts, [tuple(range(6))[::e]], kind, [(s * inner, across(q, w)) for q, w in prof], None, False, 1 if kind == FRONT else 0))
    around = tau * inner
    edges = [(i - .37) * B / inner for i in range(int(around / B) + 2)]
    for s, e in zip(edges, edges[1:]):
        if s * inner >= around - .37 * B:
            break
        e = min(e, edges[0] + tau)
        parts = [0, 1] if d.random() < .5 else [0, .28, 1]
        for p, q in zip(parts, parts[1:]):
            x, y = s + (e - s) * p, s + (e - s) * q
            lift = d.uniform(-.10, .14)
            cut = d.choice([0, 0, .35, .8])
            arc(x + .0016, y - .0016, inner + cut, outer, -14, lift, FRONT, max(4, int((y - x) * inner / 1.0)), .09, lambda r, z: outer - r)
            if d.random() < .5:     # a smaller plate bolted on
                w = (y - x) * d.uniform(.2, .5)
                k = x + (y - x) * d.uniform(.1, .4)
                arc(k, k + w, inner + 1.1, outer - .7, 0, lift + .16, FRONT, 6, .05, lambda r, z: outer - r)
    # what the blocks sit on
    arc(0, tau, inner + .1, outer - .15, -13, -.35, FRONT, 220, .02, lambda r, z: outer - r)
    # the inner edge: plates that broke off here and there
    N = 190
    for row, (t0, t1) in enumerate(((.02, .46), (.50, .98))):
        i = 0
        while i < N:
            n = int(d.integers(1, 5))
            a0, a1 = tau * i / N, tau * min(N, i + n) / N
            i += n
            if d.random() < .16:
                continue
            up = d.uniform(0, .20)
            a = np.linspace(a0 + .0009, a1 - .0009, n * 2 + 1)
            cut = d.uniform(0, .25) if d.random() < .4 else 0
            g = [(t0 + cut, up), (t1, up)]
            pts = []
            for t, u in [(g[0][0], -.25), g[0], g[1], (g[1][0], -.25)]:
                pts.append((inner - .85 * t - .9 * u, -1.8 * t + .42 * u, 1.99 * t))
            rows = [np.stack([np.cos(a) * r, np.sin(a) * r, np.full(len(a), z)], 1) for r, z, _ in pts]
            out.append(skin(rows, RIM, False, False, uv=np.vstack([np.stack([a * inner, np.full(len(a), w)], 1) for *_, w in pts]), round_=False))
    a = np.linspace(0, tau, 221)
    out.append(skin([np.stack([np.cos(a) * r, np.sin(a) * r, np.full(221, z)], 1) for r, z in ((inner + .2, .0), (inner - .62, -1.85))], RIM, False, False, uv=np.vstack([np.stack([a * inner, np.full(221, w)], 1) for w in (0, 1.99)])))
    # the long way in: sheets, ribs, pipes
    r0 = inner - .85
    nu, nv = 250, 92
    D = np.zeros((nu, nv))
    for _ in range(170):
        i, j, w, h = int(d.integers(0, nu)), int(d.integers(0, nv)), int(d.integers(1, 5)), int(d.integers(2, 9))
        D[i:i + w, j:j + h] = d.choice([.1, .2, .3, -.25])
    D[:, 12::20] = .4
    D[-1], D[:, 0] = D[0], 0
    cw, ch = tau * inner / nu, (deep - 1.8) / nv
    out.append(relief(D, cw, ch, lambda u, v, q: np.stack([np.cos(u / inner) * (r0 - q), np.sin(u / inner) * (r0 - q), -1.8 - v], 1), TUBE))
    for _ in range(26):
        s, z0 = d.uniform(0, tau), d.uniform(2, 40)
        z1 = z0 + d.uniform(10, 50)
        z = np.linspace(z0, z1, 9)
        p = sweep(np.stack([np.full(9, math.cos(s) * (r0 - .7)), np.full(9, math.sin(s) * (r0 - .7)), -z], 1), d.choice([.12, .2, .3]), 6, TUBE)
        p.uv = np.stack([np.arctan2(p.v[:, 1], p.v[:, 0]) * inner, -p.v[:, 2] - 1.8], 1)
        out.append(p)
    return out


def eye():
    """A stone eye: ridged glass in a heavy frame with a hood."""
    rows = [(1.3 * t, .10 * (1 - t * t) + .035 * (i % 2)) for i, t in enumerate(np.linspace(0, 1, 17))]
    g = lathe([(r, h) for r, h in rows[::-1]], 48, EYE, 'z')
    g.uv = g.v[:, :2] / 2.6 + .5
    out = [g, lathe([(1.28, -.25), (1.28, .14), (1.36, .22), (1.52, .22), (1.60, .12), (1.62, -.25)], 48, METAL, 'z', sharp=True)]
    for i in range(12):
        a = i * math.pi / 6
        out.append(lathe([(.075, 0), (.075, .05), (.04, .07)], 6, METAL, 'z', at=(math.cos(a) * 1.44, math.sin(a) * 1.44, .22), sharp=True))
    a = np.linspace(.35, math.pi - .35, 22)
    out.append(skin([np.stack([np.cos(a) * r, np.sin(a) * r, np.full(22, z)], 1) for r, z in ((1.60, .05), (1.70, .62), (1.62, .62), (1.54, .05))], METAL, False, False, round_=False))
    for s in (-1, 1):
        out.append(box(s * 1.62 - .16, -.45, -.2, s * 1.62 + .16, .45, .2, METAL, .04))
    return out


def frame(base):
    """What carries a lamp: two braced legs each side, and an axle."""
    H, out = 7.2, []
    for z in (-1.05, 1.05):
        for s in (-1, 1):
            out.append(sweep([(s * 1.35, base, z), (s * .12, H - .1, z)], [(.15, .11), (.11, .09)], 4, METAL, round_=False, square=5))
            out.append(lathe([(.26, 0), (.26, .07), (.15, .10)], 12, METAL, at=(s * 1.35, base, z), sharp=True))
        for t in (.30, .62):
            w, y = 1.35 * (1 - t) + .12 * t, base + (H - .1 - base) * t
            out.append(sweep([(-w, y, z), (w, y, z)], .06, 6, METAL))
        w0, w1, y0, y1 = 1.35 * .7, 1.35 * .38 + .07, base + (H - base) * .30, base + (H - base) * .62
        for s in (-1, 1):
            out.append(sweep([(-s * w0, y0, z + .05), (s * w1, y1, z + .05)], .04, 5, METAL))
        out.append(lathe([(.30, -.09), (.30, .09)], 18, METAL, 'z', at=(0, H, z), sharp=True))
    for s in (-1, 1):
        for t in (.30, .62):
            w, y = 1.35 * (1 - t) + .12 * t, base + (H - .1 - base) * t
            out.append(sweep([(s * w, y, -1.05), (s * w, y, 1.05)], .05, 6, METAL))
    out.append(sweep([(0, H, -1.35), (0, H, 1.35)], .15, 14, METAL))
    out.append(lathe([(.42, -.05), (.42, .05)], 16, METAL, 'z', at=(0, H, 1.38), sharp=True))    # the wheel it is turned with
    out.append(sweep([(.33, H, 1.42), (.33, H, 1.72)], .05, 8, METAL))
    return out


def head():
    """The drum, lying along x; the glass at x 1.45 looks along +x."""
    prof = [(.16, -1.42), (.30, -1.40), (.34, -1.18), (.66, -1.02)]
    for i in range(6):
        y = -.92 + i * .17
        prof += [(.80, y), (.93, y + .02), (.93, y + .07), (.80, y + .09)]
    prof += [(.84, .20), (.90, .92), (1.06, .96), (1.08, 1.20), (1.00, 1.24), (.94, 1.22), (.90, 1.02)]
    out = [lathe(prof, 40, METAL, 'x', sharp=True)]
    for i in range(14):
        a = i * 2 * math.pi / 14
        out.append(lathe([(.045, 0), (.045, .05)], 6, METAL, 'x', at=(1.20, math.sin(a) * 1.02, math.cos(a) * 1.02), sharp=True))
    for s in (-1, 1):
        out.append(box(1.22, -1.0, s * .36 - .02, 1.50, 1.0, s * .36 + .02, METAL, .008))
    out.append(lathe([(.16, 0), (.13, .28), (.22, .30), (.22, .36), (.02, .46)], 14, METAL, at=(-.3, .86, 0), sharp=True))
    out.append(sweep([(-.5, .84, .35), (-.5, 1.16, .2), (-.5, 1.16, -.2), (-.5, .84, -.35)], .035, 6, METAL, 12))
    return out


def lens():
    rows = [(.94 * t, .30 * (1 - t * t) + (.030 if i % 2 else 0)) for i, t in enumerate(np.linspace(1, 0, 15))]
    g = lathe(rows, 40, LENS, 'x', at=(1.12, 0, 0))
    g.uv = np.stack([g.v[:, 2] / 1.9 + .5, g.v[:, 1] / 1.9 + .5], 1)
    return [g]


def pier(x, z, d):
    out = []
    for i, (y0, y1, w) in enumerate(((-5, -.2, 2.05), (-.16, 1.1, 1.92), (1.14, 2.55, 1.78), (2.6, 2.95, 2.1))):
        for sx in (-1, 1):
            for sz in (-1, 1):
                o = d.uniform(-.05, .05, 2)
                out += wall(min(0, sx * w) + x + o[0] + .012, y0, min(0, sz * w) + z + o[1] + .012, max(0, sx * w) + x + o[0] - .012, y1, max(0, sz * w) + z + o[1] - .012, d, True, .09)
    t = np.linspace(0, 2 * math.pi, 18)
    for sx in (-1, 1):
        out.append(sweep(np.stack([x + sx * .9 + .2 * np.cos(t), 1.75 + .2 * np.sin(t), np.full(18, z + 1.90)], 1), .035, 6, METAL))
    return out + strands(d, 16, x - 2, x + 2, 2.6, z + 2.1, 1.5)


def raft(d):
    out = [box(-2.5 + j * .72, .05 + d.uniform(0, .05), -1.75 + d.uniform(-.12, .12), -2.5 + j * .72 + .66, .43 + d.uniform(0, .04), 1.75 + d.uniform(-.12, .12), WOOD, .05) for j in range(7)]
    for z in (-1.2, 1.2):
        out.append(sweep([(-2.6, .47, z), (0, .50, z), (2.6, .47, z)], .06, 7, WOOD, 10))
    for q in out:
        q.uv = np.stack([q.v[:, 0] * .6 + q.v[:, 1], q.v[:, 2]], 1)
    return out


def stump(x, z, r, h, lean, d, fine=False):
    """A post that broke: splinters at the top, cracks down its sides."""
    S, T = (64, 30) if fine else (34, 18)
    a = np.linspace(0, 2 * math.pi, S, endpoint=False)
    f = d.uniform(0, 6)
    cracks = np.abs(np.sin(a * 2.5 + f)) ** .35 * .5 + .5
    split = .52 + .48 * np.abs(np.sin(a * 6.5 + f) * np.sin(a * 2 + f * 2)) ** 1.1 + .05 * d.random(S)
    rows = []
    for t in np.linspace(0, 1, T):
        k = 1 - (1 - split) * max(0, (t - .6) / .4)
        y = -3 + (h + 3) * t * k
        w = r * (1.2 - .62 * t) * (1 + .10 * np.sin(a * 5 + x) * (.4 + .6 * t) + .05 * np.sin(a * 13 + x * 3 + y)) * (1 - .22 * (1 - cracks) * smooth(.1, .7, t)) * (1 - .22 * (t > .97))
        rows.append(np.stack([x + np.cos(a) * w + lean * np.maximum(0, y) + .05 * r * np.sin(y * 2 + f), y, z - np.sin(a) * w], 1))
    inside = rows[-1].copy()
    c = inside.mean(0)
    rows.append((inside - c) * A(.62, 1, .62) + c - A(0, .10 * h, 0))
    rows.append((inside - c) * A(.05, .1, .05) + c - A(0, .22 * h, 0))
    out = [skin(rows, WOOD, False, uv=None)]
    out[0].uv[:, 0] += f
    if not fine and d.random() < .4:
        t = np.linspace(0, 3 * 2 * math.pi, 50)
        y = .35 * h + t * .012
        out.append(sweep(np.stack([x + np.cos(t) * r * 1.08 + lean * y, y, z - np.sin(t) * r * 1.08], 1), .03 + .03 * r, 5, WOOD))
    return out


def bank(x, z, r, h, d):
    n = 30
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    rows = []
    for t in np.linspace(0, 1, 9):
        q = np.stack([x + np.cos(a) * r * math.cos(t * math.pi / 2), np.full(n, -1.6 + (h + 1.6) * math.sin(t * math.pi / 2)), z - np.sin(a) * r * .34 * math.cos(t * math.pi / 2)], 1)
        q[:, 1] += (fbm(q[:, 0] * .9 + 200, q[:, 2] * 1.6 + 200, 3, 4) - .5) * .5 * (t > .3)
        rows.append(q)
    out = [skin(rows, MUD)]
    for _ in range(int(d.integers(0, 4))):       # what was washed up
        s = d.uniform(-.6, .6)
        w = d.uniform(.5, 2.2)
        out.append(box(-w / 2, -.12, -.15, w / 2, .12, .15, WALL, .03).turn('z', d.normal(0, .25)).turn('y', d.normal(0, .5)).move(x + s * r, h * .8, z + .2 * r))
    return out


def vine(d, H):
    """One of the tangles on the lamp; in the lamp's own space."""
    out = []
    for _ in range(9):
        x, z = d.uniform(-1.4, 1.4), d.uniform(-1, 1.25)
        y, l = H + 1.1 - d.uniform(0, .5), d.uniform(1.6, 3.6)
        t = np.linspace(0, 1, 12)
        w = np.cumsum(d.normal(0, .07, (12, 2)), 0)
        path = np.stack([x + w[:, 0], y - l * t, z + w[:, 1]], 1)
        s = sweep(path, np.linspace(.035, .008, 12), 5, LEAF)
        s.uv = np.stack([np.full(len(s.v), .45), np.clip((y - s.v[:, 1]) / 7, 0, 1)], 1)
        out.append(s)
        for p in path[1:]:
            for _ in range(3):
                b, k = d.uniform(0, 6.28), d.uniform(.12, .26)
                u = np.linspace(0, 1, 5)
                rows = [np.stack([u * k, -.5 * k * u ** 1.6 + (.12 * k if s == 0 else 0), s * k * .42 * np.sin(np.clip(u * 1.15, 0, 1) * math.pi) ** .8], 1) for s in (-1, 0, 1)]
                f = skin(rows, LEAF, False, False, uv=np.stack([np.repeat([0, .45, 1], 5), np.full(15, min(1, (y - p[1]) / 7))], 1))
                out.append(f.turn('y', b).turn('z', d.normal(-.3, .4)).move(*p))
    return out


def blade(front):
    """One leaf of reed, a metre tall, folded along its middle and bent."""
    t = np.linspace(0, 1, 13)
    w = .05 * ((1 - t) ** .75 * (.75 + .9 * t) if front else 1 - t ** 1.8) + .0008
    bend = (.13 if front else .22) * t * t
    rows = [np.stack([s * w + bend, t - .05 * t ** 4, .018 * (s == 0) * (1 - t) + .10 * t ** 2.4], 1) for s in (-1, 0, 1)]
    return [skin(rows, LEAF, False, False, uv=np.stack([np.repeat([0, .45, 1], 13), np.tile(t, 3)], 1), seed=front)]


def bird():
    """An egret, 0.8 m long, x forward, wings spread. Small, but there are many."""
    body = sweep([(-.24, .01, 0), (-.12, .0, 0), (.04, .0, 0), (.16, .03, 0), (.24, .075, 0), (.285, .085, 0), (.33, .08, 0), (.43, .065, 0)], [(.02, .016), (.052, .05), (.066, .064), (.045, .045), (.025, .026), (.032, .030), (.014, .012), (.002, .002)], 10, PAINT, 22)
    out = [body]
    for i in range(5):
        a = (i - 2) * .16
        out.append(P([(-.20, .012, 0), (-.44 * math.cos(a), .005, .24 * math.sin(a) - .022), (-.45 * math.cos(a), .012, .24 * math.sin(a) + .022)], [(0, 1, 2)], PAINT))
    for s in (-1, 1):
        q = [(.13, .03, 0), (.16, .045, .18), (.11, .045, .36), (.02, .035, .56), (-.10, .025, .74)]
        lead = spline(q, 15)
        for i in range(14):
            a, b = lead[i], lead[i + 1]
            l = .25 - .07 * (i / 13) + (.05 if i > 8 else 0)
            back = A(-1, -.02, .55 * (i / 13) ** 1.5)
            f = [a, b, b + back * l, (a + b) / 2 + back * (l + .03), a + back * l * .97]
            f = np.array(f) * A(1, 1, s)
            out.append(P(f, [(0, 1, 2, 3, 4)[::s]], PAINT))
    return out
