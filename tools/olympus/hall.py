"""The hall of Empty Olympus: columns, the broken roof, the dais, rocks and ruins.
Positions come from src/scenes/olympus/layout.ts."""
import math
import numpy as np
from sculpt import *  # noqa: F403
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

STONE, ROCK, CREAM, LEAF, STATUE, THING, FEATHER, BARK = range(8)


def column(top, r, cut=None):
    """Small courses, never quite even. cut: a broken top at about that height."""
    d = np.random.default_rng(3)
    a = np.linspace(0, 2 * math.pi, 64, endpoint=False)
    rows = []
    for y in np.linspace(-2, top + 1, 70 if not cut else 26):
        q = r * (1 + .035 * math.exp(-max(0, y) / 5)) + (fbm(np.cos(a) * 2.2 + 9, np.sin(a) * 2.2 + y * .22 + 9, 3, 5) - .5) * .34 + d.normal(0, .035, 64)
        yy = np.full(64, y)
        if cut:
            yy = np.minimum(yy, cut + 1.5 * (fbm(np.cos(a) * 1.6 + 4, np.sin(a) * 1.6 + 4, 3, 8) - .62) * 2)
        rows.append(np.stack([np.cos(a) * q, yy, -np.sin(a) * q], 1))
    return [skin(rows, STONE, bool(cut), uv=np.stack([np.tile(np.linspace(0, 2 * math.pi * r, 65), len(rows)), np.repeat([w[:, 1].mean() for w in rows], 65)], 1))]


def outline(corners, d, step, deep):
    """A broken edge: square bites along each side."""
    out = []
    for p, q in zip(corners, np.roll(corners, -1, 0)):
        p, q = A(*p), A(*q)
        l = np.linalg.norm(q - p)
        t, n = (q - p) / l, A((q - p)[1], -(q - p)[0]) / l
        s = 0
        while s < l:
            w = d.uniform(.4, 1.6) * step
            o = d.choice([0, 0, .25, .5, 1, -.35]) * deep * d.uniform(.6, 1.2)
            e = min(l, s + w)
            out += [p + t * s + n * o, p + t * (e - .01) + n * (o + d.uniform(-.1, .1) * deep)]
            s = e
    return np.array(out)


def roof(L):
    d = np.random.default_rng(12)
    y0, y1, h = L['HALL']['under'], L['HALL']['top'], L['HOLE']
    edge = outline(np.array(L['ROOF'], float), d, 6.5, 3.2)
    c = A(h['x'], h['z'])
    hole = outline(c + np.array([(-h['a'], -h['b']), (h['a'], -h['b']), (h['a'], h['b']), (-h['a'], h['b'])]), d, 1.6, -.7)
    flat = np.vstack([edge, hole])
    tri = tessellate_polygon([[Vector((*p, 0)) for p in edge], [Vector((*p, 0)) for p in hole]])
    out = []
    for y, up in ((y0, False), (y1, True)):
        v = np.column_stack([flat[:, 0], np.full(len(flat), y), flat[:, 1]])
        f = []
        for t in tri:
            n = np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]])[1]
            f.append(tuple(t) if (n > 0) == up else tuple(t)[::-1])
        out.append(P(v, f, STONE, flat, None, False, 2 if up else 1))
    for ring, back in ((edge, False), (hole, True)):
        v, f, uv, s = [], [], [], 0
        for p, q in zip(ring, np.roll(ring, -1, 0)):
            k, l = len(v), np.linalg.norm(q - p)
            v += [(p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1])]
            uv += [(s, y0), (s + l, y0), (s + l, y1), (s, y1)]
            f.append((k, k + 1, k + 2, k + 3)[::1 if back else -1])
            s += l
        out.append(P(v, f, STONE, uv, None, False))
    # what still lies about up there
    for _ in range(46):
        x, z = d.uniform(-88, 88), d.uniform(-30, 92)
        if math.hypot(x - h['x'], z - h['z']) < 11 or math.hypot(x - L['BOLT']['x'], z - L['BOLT']['z']) < 9:
            continue
        w, q, t = d.uniform(.5, 2.4), d.uniform(.4, 1.6), d.uniform(.15, .62)
        out.append(box(-w, -.3, -q, w, t, q, STONE, .06).turn('y', d.uniform(0, 3)).move(x, y1, z))
    return out


def dais(L):
    D, d = L['DAIS'], np.random.default_rng(4)
    prof = [(0, D['top']), (7.2, D['top']), (7.24, D['top'] - .06), (7.9, D['top'] - .06), (7.94, D['top'])]
    r, y = D['r'], D['top']
    for i in range(D['steps']):
        prof += [(r - .03, y), (r, y - .03), (r, y - D['rise'] + .02)]
        y -= D['rise']
        r += D['run']
        prof.append((r - D['run'] + .0, y))
    prof += [(r - .03, y), (r, -1)]
    a = np.linspace(0, 2 * math.pi, 144, endpoint=False)
    rows = [np.stack([np.cos(a) * max(q, 1e-3), np.full(144, h), -np.sin(a) * max(q, 1e-3)], 1) for q, h in prof[::-1]]
    p = skin(rows, CREAM, False, round_=False)
    p.uv = np.stack([p.v[:, 0], p.v[:, 2]], 1)
    out = [p]
    R = D['r'] + D['steps'] * D['run']
    for k in range(4):
        b = k * math.pi / 2
        parts = [box(-6.6, -1, D['r'] - .9, -4.55, D['top'] + .34, R + 1.3, CREAM, .12), box(4.55, -1, D['r'] - .9, 6.6, D['top'] + .34, R + 1.3, CREAM, .12)]
        for q in parts:
            rough(q, .05, .6, k)
            out.append(q.turn('y', b))
    # steps that broke away
    for _ in range(18):
        b, q = d.uniform(0, 6.28), d.uniform(R - 2, R + 3)
        w = d.uniform(.3, .9)
        out.append(box(-w, -.3, -.35, w, d.uniform(.12, .34), .35, CREAM, .05).turn('y', d.uniform(0, 3)).move(math.sin(b) * q, 0, math.cos(b) * q))
    return out


def boulder(d, r, n=12, cuts=15, lean=None):
    """A ball with planes cut off it: hard faces and sharp ridges, as a knife leaves them in paint."""
    r = np.broadcast_to(np.asarray(r, float), (3,))
    p = ball((0, 0, 0), 1, n, ROCK)
    # most faces belong to two families, as in real rock
    grain = unit(d.normal(0, 1, 3) + UP * .4)
    for i in range(cuts):
        k = unit(d.normal(0, 1, 3) + (grain * d.choice([-1.6, 1.6]) if i % 2 else 0))
        over = p.v @ k - d.uniform(.42, .80)
        p.v = p.v - np.outer(np.maximum(over, 0), k)
    f = noise3(p.v, 2.6, int(d.integers(99)), 3)
    p.v *= (1 + (np.abs(f - .5) * 2 - .25)[:, None] * .22)
    p.v = p.v / np.abs(p.v).max(0) * r
    p.round = False
    t = d.uniform(.8, 1.15)
    return p.paint((t, t, t))


def crag(d, r, h):
    """The dark one by the knoll: a few tall splinters that lean against each other, towards the light."""
    out = []
    for x, z, w, q, t, lean, turn in ((.6, 0, 3.0, 2.3, 1.0, .34, .2), (-1.7, .6, 2.9, 2.2, .82, .30, 1.1), (-3.6, .2, 2.6, 2.2, .56, .22, 2.3), (2.0, 1.0, 2.0, 1.8, .50, .30, .7), (-.4, 2.0, 2.6, 1.8, .46, .1, 1.9), (3.0, -.4, 1.8, 1.7, .28, .1, .4), (-5.0, 1.4, 2.4, 2.0, .34, 0, 1.4)):
        p = boulder(d, (w, h * t * .62, q), 20, 22).turn('y', turn)
        p.v[:, 0] += p.v[:, 1] * lean
        p.v[:, 1] += p.v[:, 0] * .18
        out.append(p.move(x, h * t * .42, z))
    return out


def rocks(L):
    out = []
    for i, (x, z, r, h) in enumerate(L['ROCKS']):
        d = np.random.default_rng(60 + i)
        if i == 0:
            heap = crag(d, r, h)
        else:
            heap = []
            for k in range(6 if r < 3 else 9):
                q = (d.random() ** .7) * r * .78 if k else 0
                b = d.uniform(0, 6.28)
                s = r * d.uniform(.24, .46) * (1.5 if k == 0 else 1)
                hh = max(.35, h * (1 - q / r * .8)) * d.uniform(.75, 1)
                heap.append(boulder(d, (s * d.uniform(.8, 1.3), hh * .62, s * d.uniform(.8, 1.3)), 9 if s > 1 else 7).turn('y', d.uniform(0, 3)).turn('z', d.normal(0, .18)).move(math.sin(b) * q, hh * .36, math.cos(b) * q))
        out += [p.move(x, ground(L, x, z), z) for p in heap]
    # the cracked shelf at the right of the picture, and the one below the crag
    d = np.random.default_rng(7)
    for x, z, w, q, h in ((8, 53, 3.6, 1.7, .9), (12.5, 51, 4.2, 1.9, 1.2), (16.5, 49, 3.6, 2.0, 1.1), (11, 47.5, 3.4, 1.3, .6), (17.5, 53, 3.8, 2.2, 1.7), (6, 56.5, 2.8, 1.4, .8), (12, 55.5, 3.4, 1.8, 1.3), (21, 50, 3.2, 2, 1.4), (-14, 57, 4.0, 2.2, 1.0), (-11, 54.5, 3.0, 1.6, .7), (-19, 55, 4, 2.6, 1.2)):
        t = d.normal(0, .25)
        for k in range(4):
            e = 1 - k * .16
            b = box(-w * e * d.uniform(.8, 1), -.5, -q * e, w * e * d.uniform(.8, 1), h * (k + 1) / 4, q * e, ROCK, .05)
            rough(b, .22, .7, int(d.integers(99)))
            b.v[:, 1] += b.v[:, 0] * .05
            out.append(b.turn('y', t + d.normal(0, .12)).move(x + d.normal(0, .35), ground(L, x, z) - .1, z + d.normal(0, .25)))
    return out


def ground(L, x, z):
    s = L['START']
    d = math.hypot((x - s['x'] + 3) / 17, (z - s['z'] - 5) / 17)
    t = min(1, max(0, 1 - d))
    return 4.4 * (t * t * (3 - 2 * t)) * 1.35


def drum(r, h, seed):
    """A piece of a small fluted column."""
    a = np.linspace(0, 2 * math.pi, 96, endpoint=False)
    k = r * (1 - .07 * np.abs(np.sin(a * 8)))
    rows = [np.stack([np.cos(a) * k * q, np.full(96, y) + (.10 * np.sin(a * 2 + seed) if y > h - .2 else 0), -np.sin(a) * k * q], 1) for q, y in ((1, -.8), (1, h - .16), (.97, h - .1), (.5, h - .1))]
    u = np.tile(np.linspace(0, 2 * math.pi * r, 97), len(rows)) + .01
    return skin(rows, STONE, uv=np.stack([u, np.repeat([w[:, 1].mean() for w in rows], 97)], 1))


def ruins(L):
    out, d = [], np.random.default_rng(21)
    for i, (x, h, z) in enumerate(L['PERCHES']):
        out.append(drum(.8, h, i).move(x, 0, z))
        for k in range(3):
            b = d.uniform(0, 6.28)
            out.append(drum(.8, .9, 9 + k).turn('x', math.pi / 2 + d.normal(0, .1)).turn('y', b).move(x + math.sin(b) * 2.6, .62, z + math.cos(b) * 2.6))
    # the sixth place: a stool like those of judges at the games
    s = L['SEAT']
    out.append(lathe([(.001, 0), (.52, 0), (.52, .07), (.40, .12), (.36, .36), (.48, .42), (.50, .50), (.46, .53), (.001, .50)], 36, CREAM, at=(s['x'], L['DAIS']['top'], s['z'])))
    for i, (x, z, a, b, t, top) in enumerate(L['RUINS']):
        out.append(rough(box(-a, -1, -b, a, top, b, STONE, .12), .05, .8, i).turn('y', t).move(x, 0, z))
        for _ in range(4):
            w = d.uniform(.3, 1.1)
            out.append(box(-w, -.3, -.5, w, d.uniform(.15, .5), .5, STONE, .05).turn('y', d.uniform(0, 3)).move(x + d.normal(0, a), 0, z + d.normal(0, b + 1.4)))
    return out


def slab(L, seed):
    s, d = L['SLAB'], np.random.default_rng(seed)
    top = box(-s['a'], -s['h'], -s['b'], s['a'], 0, s['b'], STONE, .10)
    under = [boulder(d, (d.uniform(.8, 1.6), d.uniform(.7, 1.5), d.uniform(.8, 1.4)), 7).move(d.uniform(-1.6, 1.6), -s['h'] - .2, d.uniform(-1, 1)) for _ in range(5)]
    return [rough(top, .06, .7, seed), *under]


def stones(seed, r, top):
    d = np.random.default_rng(seed)
    a = np.linspace(0, 2 * math.pi, 22, endpoint=False)
    w = r * (1 + .16 * np.sin(a * 3 + seed) + d.normal(0, .05, 22))
    rows = [np.stack([np.cos(a) * w * k, np.full(22, y), -np.sin(a) * w * k], 1) for k, y in ((.5, -3), (.95, -1.0), (1.03, -.2), (.94, -.02))]
    return [rough(skin(rows, ROCK, round_=False), .07, .8, seed)]
