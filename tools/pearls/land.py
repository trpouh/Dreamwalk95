"""Rock, stones, temple, palms and plants, and the pavilion across the bay."""
import math
import numpy as np
from sculpt import *  # noqa: F403
from kinds import *  # noqa: F403


def tint(base, seed, f=1.4, amount=.35):
    return lambda v: A(*base) * (1 - amount / 2 + amount * noise3(v, f, seed, 3))[:, None]


def craggy(balls, voxel, seed, amount, keep=1.0, f=1.3):
    p = flesh([ball(c, r, 12) for c, r in balls], voxel, 2, ROCK, keep=keep)
    rough(p, amount, f, seed, 4)
    # beds of stone, lying a little askew
    h = p.v[:, 1] * 2.3 + p.v[:, 0] * .9 + 5 * noise3(p.v, .6, seed + 3, 3)
    p.v += normals(p) * (amount * .30 * np.abs(h % 1 - .5) * 2)[:, None]
    # and clefts, from above
    k = np.abs(noise3(p.v * A(1, .25, 1), 1.5, seed + 7, 3) - .5)
    p.v -= normals(p) * (amount * .9 * smooth(.045, 0, k))[:, None]
    return p


def rock(L):
    """The one she stands on, with a ledge for the fire."""
    x, y, z = L['LEILA']['x'], L['LEILA']['y'], L['LEILA']['z']
    fx, fy, fz = L['FIRE']['x'], L['FIRE']['y'], L['FIRE']['z']
    p = craggy([((x, .6, z - .1), (1.5, 1.45, 1.35)), ((x + 1.3, .3, z - .3), (1.5, 1.25, 1.3)), ((x + .5, .2, z + .7), (1.4, 1.0, 1.0)), ((x - .9, .2, z + .1), (1.3, 1.1, 1.2)), ((fx, .1, fz), (1.2, 1.0, 1.0)), ((fx - 1, -.1, fz + .2), (1.0, .65, .8)), ((x + 2.3, .1, z - .6), (1.2, .9, 1.2))], .055, 4, .24)
    for cx, cy, cz, r in ((x, y, z, .85), (fx, fy, fz, .62)):
        d = np.hypot(p.v[:, 0] - cx, p.v[:, 2] - cz)
        k = smooth(r * 1.35, r * .8, d) * (p.v[:, 1] > cy - .75)
        p.v[:, 1] += (cy - p.v[:, 1]) * k
    return [p.paint(tint(STONE, 2))]


def stones(L):
    """What the fishermen lean on, and a few along the water."""
    d = np.random.default_rng(6)
    balls = []
    for (x, z, *_), y in zip(L['FISHERS'], L['FISHER_Y']):
        balls += [((x - .25, y - .1, z - .45), (.75, .55, .5)), ((x + .4, y - .15, z - .6), (.5, .42, .42))]
    out = [craggy(balls, .05, 9, .13, f=2)]
    for x, z, r in ((-6.6, .6, .9), (-7.6, 1.4, .7), (-9, .4, .5), (3.2, 7.4, .32), (3.9, 6.9, .42), (4.5, 7.6, .55), (4.1, 8.5, .28), (5.1, 4.5, .7), (-11, 8, .8), (-12, 9.2, .5), (-3.2, -2.2, .6), (4.0, 3.2, .6)):
        out.append(craggy([((x, .15, z), (r, r * .75, r * .85)), ((x + r * .5, .1, z + r * .3), (r * .6, r * .5, r * .6))], max(.035, r * .07), int(d.integers(99)), r * .16, f=2.2 / max(r, .4)))
    for p in out:
        p.paint(tint(STONE, 7))
    return out


def fluted(r, h, n=20, sides=100, top=.86):
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    rows = []
    for t in np.concatenate([[0, .01], np.linspace(.04, .96, 12), [.99, 1]]):
        q = r * (1 - (1 - top) * t ** 1.6) * (1 - .055 * np.abs(np.sin(a * n / 2)) * (.02 < t < .98))
        rows.append(np.stack([np.cos(a) * q, np.full(sides, t * h), -np.sin(a) * q], 1))
    return skin(rows, MARBLE, True)


def corinthian(r, h, d):
    """Base, shaft, and a capital of two rows of acanthus."""
    c = r * 1.9
    out = [box(-r * 1.4, 0, -r * 1.4, r * 1.4, r * .35, r * 1.4, MARBLE, .02), lathe([(r * 1.34, r * .35), (r * 1.40, r * .50), (r * 1.30, r * .65), (r * 1.12, r * .72), (r * 1.22, r * .88), (r * 1.02, r * 1.0)], 40, MARBLE), fluted(r, h - c - r, 20).move(0, r)]
    y = h - c
    out.append(lathe([(r * .90, y - .03), (r * .98, y), (r * .86, y + .03), (r * .84, y + c * .5), (r * 1.10, y + c * .82)], 32, MARBLE))
    for row, n, tall, lean in ((0, 8, .42, .30), (1, 8, .72, .42)):
        for i in range(n):
            a = 2 * math.pi * (i + row * .5) / n
            k, s = A(math.cos(a), 0, math.sin(a)), c * tall
            out.append(sweep([k * r * .86 + UP * y, k * r * 1.0 + UP * (y + s * .6), k * r * (1.0 + lean * .6) + UP * (y + s), k * r * (1.0 + lean) + UP * (y + s * .86)], [(r * .30, .03), (r * .34, .03), (r * .24, .03), (r * .05, .02)], 8, MARBLE, 12, up=k))
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        k = A(math.cos(a), 0, math.sin(a))
        t = np.linspace(0, 5, 18)
        b = k * r * 1.25 + UP * (y + c * .74)
        out.append(sweep([b + k * math.cos(q) * r * .22 * (1 - q / 7) + UP * math.sin(q) * r * .22 * (1 - q / 7) for q in t], [.035 * (1 - q / 8) for q in t], 6, MARBLE))
    out.append(box(-r * 1.38, y + c * .84, -r * 1.38, r * 1.38, y + c, r * 1.38, MARBLE, .02))
    return out


def beam(x0, z0, x1, z1, y, w=.52):
    """Architrave, frieze, teeth and cornice, along x or z."""
    out = []
    for lo, hi, o in ((0, .30, 0), (.30, .55, .03), (.55, .60, .09), (.60, 1.05, 0), (1.05, 1.12, .10), (1.32, 1.50, .42), (1.50, 1.62, .50)):
        out.append(box(x0 - w - o, y + lo, z0 - w - o, x1 + w + o, y + hi, z1 + w + o, MARBLE, .015))
    long = x1 - x0 > z1 - z0
    n = int(max(x1 - x0, z1 - z0) / .26)
    for i in range(n + 1):
        for s in (-1, 1):
            t = -w + (max(x1 - x0, z1 - z0) + 2 * w) * (i + .5) / (n + 1)
            x, z = (x0 + t, (z1 if s > 0 else z0) + s * (w + .10)) if long else ((x1 if s > 0 else x0) + s * (w + .10), z0 + t)
            out.append(box(x - .07, y + 1.12, z - .10, x + .07, y + 1.32, z + .10, MARBLE))
    return out


def temple(L):
    T, d = L['TEMPLE'], np.random.default_rng(8)
    x, z, w, e, y, h = (T[k] for k in ('x', 'z', 'w', 'd', 'y', 'h'))
    out = [box(x - 1.0 - i * .45, -3 if i == 3 else y - .3 * (i + 1) - .01, z - e - 1, x + w + 1, y - .3 * i, z + 1.0 + i * .45, MARBLE, .02) for i in range(4)]
    spots = [(x + w * i / 3, z) for i in range(4)] + [(x, z - e / 2), (x, z - e)]
    for i, (a, b) in enumerate(spots):
        for p in corinthian(.44, h, d):
            out.append(p.turn('y', i * .7).move(a, y, b))
    out += beam(x, z, x + w * .78, z, y + h) + beam(x, z - e, x, z - 1.05, y + h)
    # a head at the corner, and what is left of the gable
    out += [sweep([(x - .9, y + h + 1.6, z + .9), (x - 1.0, y + h + 2.0, z + 1.0), (x - .75, y + h + 2.35, z + .75), (x - 1.05, y + h + 2.3, z + 1.05)], [.16, .20, .13, .04], 10, MARBLE, 18)]
    out.append(craggy([((x + w * .55, y + h + 1.75, z), (2.1, .34, .5)), ((x + w * .3, y + h + 1.7, z - .1), (1.2, .28, .4))], .09, 3, .10))
    out[-1].kind = MARBLE
    # the cella behind, mostly fallen
    for i in range(7):
        for j in range(8 - abs(i - 2)):
            out.append(box(x + 2.3 + i * .95, y + j * .55, z - e - .2, x + 3.22 + i * .95, y + .53 + j * .55, z - e + .35, MARBLE, .03).move(0, 0, d.uniform(-.03, .03)))
    for p in fluted(.46, 1.75, 20), lathe([(.02, 1.75), (.40, 1.74), (.44, 1.70)], 30, MARBLE):       # the stump beside her
        out.append(p.move(3.7, .35, -4.2))
    out.append(fluted(.44, 2.2, 20).turn('z', 1.5).turn('y', .5).move(3.4, 1.0, -7.5))
    for p in out:
        p.paint(tint(CREAM, 5, .9, .22))
    return out


def frond(d, at, aim, length, droop, n=30, col=PALM, wide=.72):
    """One leaf of a palm: a rib that bends under its weight, and leaflets along both sides."""
    aim = unit(aim)
    t = np.linspace(0, 1, n)
    rib = at + aim * (t * length)[:, None] - UP * (droop * t ** 2.1)[:, None]
    along = unit(np.gradient(rib, axis=0))
    out = [sweep(rib[::3], np.linspace(.040, .006, len(rib[::3])), 5, LEAF, col=tuple(c * .9 for c in col))]
    out[0].uv[:, 1] = np.repeat(t[::3], 6).tolist() + [0, 1] if len(out[0].v) == len(rib[::3]) * 6 + 2 else out[0].uv[:, 1]
    V, F, T, C = [], [], [], []
    for i in range(3, n):
        for s in (-1, 1):
            side = unit(np.cross(along[i], UP)) * s
            l = wide * math.sin(math.pi * (.12 + .84 * t[i]) ** .8) * d.uniform(.82, 1.1)
            dirn = unit(side * .86 + along[i] * .62 - UP * d.uniform(.05, .38))
            b, w = rib[i], along[i] * .035
            m, e = b + dirn * l * .5 - UP * l * .05, b + dirn * l - UP * l * d.uniform(.18, .42)
            k = len(V)
            V += [b - w, b + w, m - w * 1.3, m + w * 1.3, e]
            F += [(k, k + 1, k + 3, k + 2), (k + 2, k + 3, k + 4)]
            T += [(0, t[i]), (1, t[i]), (0, t[i]), (1, t[i]), (.5, t[i])]
            g = d.uniform(.75, 1.15)
            C += [[c * g * q for c in col] for q in (.7, .7, 1, 1, 1.2)]
    out.append(P(V, F, LEAF, T, np.clip(C, 0, 1.2), True))
    return out


def palm(d, x, y, z, h, lx, lz, turn, n=24, fine=30):
    t = np.linspace(0, 1, 60)
    path = np.stack([x + lx * t ** 1.5, y - .4 + (h + .4) * t, z + lz * t ** 1.5], 1)
    r = (.17 - .075 * t + .13 * np.exp(-t * 14)) * (1 + .07 * (np.arange(60) % 2))
    out = [sweep(path, r, 12, BARK).paint(tint(TRUNK, 3, 3))]
    top = path[-1]
    for i in range(n):
        a = turn + i * 2.399
        up = 1.25 - 1.75 * (i / n)
        out += frond(d, top, A(math.cos(a), up, math.sin(a)), d.uniform(2.5, 3.2), d.uniform(1.1, 1.9) + (.5 if up > .6 else 0), fine, tuple(c * (1.15 - .35 * i / n) for c in PALM))
    out += [ball(top + A(math.cos(a) * .17, -.14, math.sin(a) * .17), .11, 8, BARK, col=TRUNK) for a in (0, 1.6, 3.2, 4.7)]
    return out


def palms(L):
    d = np.random.default_rng(14)
    return [p for (x, z, h, lx, lz, t), y in zip(L['PALMS'], L['PALM_Y']) for p in palm(d, x, y, z, h, lx, lz, t)]


def blades(d, n, size, col, wide, up):
    """A plant that is all leaves from one point."""
    V, F, T, C = [], [], [], []
    for i in range(n):
        a = i * 2.399
        aim = unit(A(math.cos(a), up * (1.3 - i / n), math.sin(a)))
        l, side, k, g = size * d.uniform(.75, 1.15), unit(np.cross(aim, UP)), len(V), d.uniform(.75, 1.15)
        for j, t in enumerate(np.linspace(0, 1, 7)):
            c = aim * l * t - UP * l * .55 * t ** 2.4
            w = wide * size * math.sin(math.pi * (.10 + .88 * t)) + .002
            V += [c - side * w + UP * w * .4, c, c + side * w + UP * w * .4]
            T += [(0, t), (.5, t), (1, t)]
            C += [[q * g * (.62 + .5 * t) * e for q in col] for e in (1, .7, 1)]
            if j:
                b = k + j * 3
                F += [(b - 3, b - 2, b + 1, b), (b - 2, b - 1, b + 2, b + 1)]
    return [P(V, F, LEAF, T, C, True)]


def fern(d):
    out = []
    for i in range(9):
        a = i * 2.399
        out += frond(d, A(0, .05, 0), A(math.cos(a), 1.3, math.sin(a)), d.uniform(.9, 1.3), d.uniform(.5, .8), 18, GREEN, .27)
    return out


def cape(L):
    """A pavilion with a red awning and a dome, far enough away to be simple."""
    y, out = L['CAPE_Y'] - .3, []
    d = np.random.default_rng(3)
    out += [box(-21, y - 3, -78, -6, y + .5, -71, MARBLE, .05), box(-20.6, y + 4.6, -77.6, -6.4, y + 5.3, -71.4, MARBLE, .05), box(-20.9, y + 5.3, -77.9, -6.1, y + 5.55, -71.1, MARBLE, .03), box(-20.2, y + .5, -77.4, -9, y + 4.6, -75.2, MARBLE, .03)]
    for i in range(9):
        out.append(lathe([(.34, .5), (.34, .7), (.24, .75), (.20, 4.1), (.32, 4.5), (.34, 4.6)], 12, MARBLE, at=(-20 + i * 1.66, y, -71.9)))
    for i in range(22):
        out.append(lathe([(.10, 0), (.14, .2), (.06, .45), (.10, .6)], 7, MARBLE, at=(-20.5 + i * .66, y + 5.55, -71.4)))
    out.append(box(-20.8, y + 6.1, -71.7, -6.2, y + 6.25, -71.1, MARBLE))
    out.append(skin([[(x, y + 4.5 - .5 * k - .10 * abs(math.sin(x * 3)) * k, -71.3 + 1.7 * k) for x in np.linspace(-20.8, -11, 60)] for k in (0, .5, 1)], CLOTH, False, False, RED))
    out.append(box(-11, y + .5, -78.5, -5, y + 6.6, -73, MARBLE, .04))
    out.append(lathe([(2.3, 6.6), (2.3, 7.5), (2.45, 7.55), (2.35, 8.3), (1.9, 9.3), (1.1, 10.1), (.25, 10.6), (.10, 11.0), (.16, 11.3), (.01, 11.7)], 32, MARBLE, at=(-8, y, -75.6)))
    for p in out:
        if p.kind == MARBLE:
            p.paint(tint(tuple(c * .88 for c in CREAM), 4, .3, .25))
    out.append(craggy([((-25 + i * 5.2 + d.uniform(-1, 1), d.uniform(-.8, .3), -67.3 - 2.2 * math.sin(i * .9)), (3.4, d.uniform(1.4, 2.4), 2.2)) for i in range(10)], .35, 5, .5, f=.5).paint(tint(OLIVE, 3, .5)))
    for x, z, h in ((-3.5, -74, 8.5), (0, -73, 6.5), (-22.5, -75, 7), (6, -72, 7.5)):
        out += palm(d, x, y, z, h, d.uniform(-1, 1), .3, x, 15, 14)
    return out
