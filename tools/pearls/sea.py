"""What lies and floats in the bay."""
import math
import numpy as np
from sculpt import *  # noqa: F403
from kinds import *  # noqa: F403
from land import craggy, tint, corinthian


def valve(up, sides=72, rings=9):
    """Half an oyster, hinge at the origin, opening towards +z. 1 wide. Inside is mother of pearl."""
    a = np.linspace(-.03 * math.pi, 1.03 * math.pi, sides)
    out = []
    for inner in (False, True):
        rows, cols = [], []
        for t in np.linspace(0, 1, rings):
            r = t * (.52 + .030 * np.cos(a * 18) * t)
            h = .20 * (1 - t ** 2.3) * np.clip(t * 4, 0, 1) ** .5 + .016 * np.cos(a * 18) * t
            if inner:
                h = h - .022
            rows.append(np.stack([np.cos(a) * r * 1.02, h if up else -h, .47 - .47 * np.cos(t * 0) + np.sin(a) * r * .95 - .47 * (1 - t)], 1))
            cols.append(np.tile(NACRE if inner else A(.60, .52, .44) * (.75 + .35 * (int(t * 9) % 2)), (sides, 1)))
        out.append(skin(rows, SHELL, False, False, None, True, flip=up == inner))
        out[-1].paint(np.vstack(cols))
    return out


def dish():
    """Half a giant clam, lying open like a bowl. 1 wide."""
    a = np.linspace(0, 2 * math.pi, 120, endpoint=False)
    out = []
    for inner in (False, True):
        rows, t_ = [], np.linspace(.02, 1, 14)
        for t in t_:
            r = .5 * t * (1 + .07 * t * np.cos(a * 11))
            rows.append(np.stack([np.cos(a) * r * 1.15, -.17 + .19 * t ** 2.4 + .030 * t ** 2 * np.cos(a * 11) + (.018 if inner else 0), -np.sin(a) * r * .9], 1))
        out.append(skin(rows, SHELL, False, True, NACRE if inner else (.66, .58, .48), True, flip=not inner))
    return out


def tholos(L):
    T, out = L['THOLOS'], []
    f = T['floor']
    for i in range(3):
        out.append(lathe([(.01, f + T['step'] * (i + 1) / 3), (5.6 - i * .45, f + T['step'] * (i + 1) / 3), (5.62 - i * .45, f - .4)], 56, MARBLE, sharp=True))
    y = f + T['step']
    for x, z in L['PILLARS']:
        for p in corinthian(T['column'], T['spring'] - .9 - y, None):
            out.append(p.move(x - T['x'], y, z - T['z']))
    s = T['spring']
    out.append(lathe([(3.35, s), (3.35, s - .9), (4.35, s - .9), (4.36, s - .62), (4.42, s - .6), (4.42, s - .3), (4.75, s - .18), (4.8, s), (4.5, s + .05)], 72, MARBLE, sharp=True))
    a = np.linspace(0, math.pi / 2, 16)
    h, k = T['top'] - s, T['top'] - .35 - s
    out.append(lathe([(T['outer'] * math.cos(q), s + h * math.sin(q)) for q in a], 72, MARBLE))
    inner = lathe([(T['inner'] * math.cos(q), s + k * math.sin(q)) for q in a], 72, MARBLE)
    inner.f = [q[::-1] for q in inner.f]
    out.append(inner)
    for i in range(12):                              # ribs under the dome
        b = 2 * math.pi * i / 12
        out.append(sweep([(math.cos(b) * (T['inner'] - .04) * math.cos(q), s + (k - .04) * math.sin(q), math.sin(b) * (T['inner'] - .04) * math.cos(q)) for q in a[:-1]], (.07, .05), 6, MARBLE))
    out.append(lathe([(.30, T['top'] - .05), (.34, T['top'] + .2), (.16, T['top'] + .35), (.24, T['top'] + .7), (.02, T['top'] + 1.1)], 20, MARBLE))
    out.append(lathe([(.55, y), (.55, y + .12), (.38, y + .2), (.34, y + .75), (.52, y + .85), (.52, y + .95), (.01, y + .95)], 32, MARBLE, sharp=True))
    for p in out:
        p.paint(tint(CREAM, 6, 1.1, .3))
    return out


def arch(L):
    q = L['ARCH']
    y, w, h = L['ARCH_Y'], q['leg'], q['h']
    t = np.linspace(0, math.pi, 13)
    return [craggy([((math.cos(k) * w, y - .3 + math.sin(k) * h, .3 * math.sin(k * 3)), (1.15 + .15 * math.sin(k * 5), 1.0, 1.15)) for k in t] + [((-w - .7, y, .5), (1.3, 1.0, 1.2)), ((w + .8, y, -.4), (1.4, 1.1, 1.3))], .10, 8, .34).paint(tint((.55, .52, .46), 6))]


def hull(broken=False):
    """A fishing boat, 5.4 long, the water at y = 0."""
    n, m = 40, 15
    out = []
    for inner in (False, True):
        rows = []
        for u in np.linspace(-1, 1, n):
            w = .72 * (1 - abs(u) ** 2.6) + .02 - (.05 if inner else 0)
            top = .42 + .38 * abs(u) ** 2.6
            keel = -.38 + .55 * abs(u) ** 4 + (.05 if inner else 0)
            k = np.linspace(-1, 1, m)
            rows.append(np.stack([np.full(m, u * (2.7 - (.06 if inner else 0))), keel + (top - keel) * np.abs(k) ** 2.2, np.sign(k) * np.abs(k) ** .7 * max(w, .01)], 1))
        p = skin(rows, WOOD, False, False, None, True, flip=inner)
        if broken:
            c = p.v[np.array([list(f) for f in p.f])].mean(1)
            gone = (np.hypot(c[:, 0] - .5, c[:, 1] - .1) < .62 + .2 * np.sin(c[:, 0] * 23)) * (c[:, 2] > .05) + (c[:, 0] > 2.0 + .2 * np.sin(c[:, 1] * 19))
            p.f = [f for f, g in zip(p.f, gone) if not g]
        out.append(p)
    for s in (-1, 1):
        u = np.linspace(-.985, .74 if broken else .985, 30)
        out.append(sweep(np.stack([u * 2.7, .43 + .38 * np.abs(u) ** 2.6, s * (.72 * (1 - np.abs(u) ** 2.6) + .01)], 1), (.045, .03), 6, WOOD))
    for x in ((-1.5, -.4) if broken else (-1.5, -.2, 1.3)):
        w = .72 * (1 - abs(x / 2.7) ** 2.6)
        out.append(box(x - .13, .24, -w * .84, x + .13, .29, w * .84, WOOD, .01))
    for x in np.linspace(-2.1, 2.1, 11):
        w = .60 * (1 - abs(x / 2.7) ** 2.6)
        k = np.linspace(-1, 1, 13)
        if not (broken and -.2 < x < 1.2):
            out.append(sweep(np.stack([np.full(13, x), -.32 + .70 * np.abs(k) ** 2.2, np.sign(k) * np.abs(k) ** .7 * w], 1), .022, 5, WOOD))
    if broken:
        out.append(sweep([(.1, -.2, 0), (-.6, 1.4, .5), (-1.3, 2.9, 1.1)], [.06, .05, .035], 8, WOOD, 10))
    else:
        out.append(sweep([(1.9, .2, 0), (1.95, 1.0, 0), (2.0, 1.75, 0)], .025, 6, WOOD, 6))
        out.append(sweep([(2.0, 1.72, 0), (2.25, 1.74, 0)], .012, 5, WOOD, 3))
    for p in out:
        p.paint(tint(PLANK if not broken else (.44, .40, .32), 4, 2.4, .5))
    if not broken:
        out.append(lathe([(.001, 1.68), (.05, 1.66), (.075, 1.60), (.075, 1.46), (.05, 1.42), (.001, 1.42)], 10, EMBER, at=(2.25, 0, 0), col=(1, .78, .36)))
    return out


def raft(L):
    R, d, out = L['RAFT'], np.random.default_rng(5), []
    for i in range(9):
        z = -R['b'] + .18 + i * (2 * R['b'] - .36) / 8
        out.append(sweep([(-R['a'] + d.uniform(-.1, .1), R['y'] - .17, z), (R['a'] + d.uniform(-.1, .1), R['y'] - .17, z)], .17, 12, WOOD, 6))
    for x in (-1.5, 1.5):
        out.append(sweep([(x, R['y'] + .01, -R['b']), (x, R['y'] + .01, R['b'])], .05, 7, WOOD, 5))
    out.append(sweep([(-1.9, R['y'] - .1, -1.2), (-1.9, R['y'] + 1.7, -1.2)], .035, 7, WOOD, 6))
    for p in out:
        p.paint(tint(PLANK, 2, 2, .5))
    out.append(lathe([(.001, .28), (.05, .26), (.08, .20), (.08, .04), (.05, 0), (.001, 0)], 10, EMBER, at=(-1.9, R['y'] + 1.7, -1.2), col=(1, .78, .36)))
    return out


def weight():
    """A diving stone: a bored boulder with a loop of rope for the foot."""
    s = craggy([((0, .17, 0), (.20, .17, .15))], .022, 3, .025, f=5).paint(tint(STONE, 2, 6))
    return [s, sweep([(0, .30, 0), (-.06, .48, .02), (-.11, .66, 0), (0, .80, 0), (.11, .66, 0), (.06, .48, -.02), (0, .30, 0)], .016, 6, WOOD, 30, col=(.80, .68, .46))]


def coral(k):
    d = np.random.default_rng(70 + k)
    col = ((.80, .42, .32), (.78, .66, .46), (.56, .42, .56))[k]
    out = []
    if k == 1:
        b = ball((0, .16, 0), (.42, .34, .40), 20, CORAL)
        b.v += normals(b) * (.030 * np.sin(noise3(b.v, 5, 3, 2) * 42))[:, None]
        return [b.paint(tint(col, 4, 6))]

    def grow(p, aim, r, n):
        q = p + aim * r * d.uniform(5, 7.5)
        out.append(sweep([p, (p + q) / 2 + d.normal(0, r * .4, 3), q], [r, r * .85, r * .72], 7, CORAL, 7, col=tuple(c * (1 + .12 * (4 - n)) for c in col)))
        if n:
            for _ in range(2 if d.random() < .7 else 3):
                grow(q, unit(aim + d.normal(0, .55, 3) * A(1, .5, 1 if k == 0 else .15) + UP * .25), r * .74, n - 1)
    for a in (0, 2.2, 4.1):
        grow(A(math.cos(a) * .06, -.05, math.sin(a) * .06), unit(A(math.cos(a) * .5, 1, math.sin(a) * .5)), .050, 4)
    return out


def weed():
    V, F, T = [], [], []
    d = np.random.default_rng(9)
    for i in range(7):
        a, h, k = i * 2.4, d.uniform(.55, 1), len(V)
        b, s = A(math.cos(a) * .10, 0, math.sin(a) * .10), A(math.sin(a), 0, -math.cos(a))
        for j, t in enumerate(np.linspace(0, 1, 11)):
            c = b * (1 + t * 1.5) + UP * h * t + A(math.sin(t * 7 + i), 0, math.cos(t * 6 + i)) * .045 * t
            w = .021 * math.sin(math.pi * (.15 + .83 * t)) * (1 + .35 * math.sin(t * 26))
            V += [c - s * w, c + s * w]
            T += [(0, t * h), (1, t * h)]
            if j:
                q = k + j * 2
                F.append((q - 2, q - 1, q + 1, q))
    return [P(V, F, WEED, T, (.42, .58, .36), True)]


def fish():
    b = sweep([(0, 0, .20), (0, .004, .13), (0, .006, .02), (0, 0, -.10), (0, 0, -.16)], [(.004, .006), (.026, .046), (.032, .066), (.014, .026), (.007, .016)], 10, FISH, 16)
    b.paint(lambda v: np.where(v[:, 1:2] > .02, A(.34, .42, .44), A(.94, .92, .84)))
    fin = P([(0, .01, -.15), (0, .085, -.25), (0, 0, -.215), (0, -.075, -.25), (0, .060, .05), (0, .105, -.03), (0, .045, -.06)], [(0, 1, 2), (0, 2, 3), (4, 5, 6)], FISH, None, (.48, .52, .50))
    return [b, fin]


def fire():
    out = [sweep([(math.cos(a) * .34, .02, math.sin(a) * .34), (-math.cos(a) * .10, .20, -math.sin(a) * .10)], [.045, .035], 7, WOOD, 5, col=(.30, .20, .15)) for a in np.arange(7) * .9]
    out.append(ball((0, .0, 0), (.24, .08, .24), 10, EMBER, col=(1, .42, .14)))
    return out
