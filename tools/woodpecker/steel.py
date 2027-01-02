"""Steel: sticks by the thousand, railings, stairs, the first tower and the platforms at the top."""
from sculpt import *  # noqa: F401,F403
from sculpt import math, np, A, P, box, unit, UP

CONCRETE, STEEL, PANEL, LAMP, DECKING, DARK, RADIO, GAUGE, EARTH, WIRE = range(10)


def sticks(rows, kind=STEEL, sides=4, seed=3):
    """Rows of (x0 y0 z0 x1 y1 z1 r) as prisms. uv: radius, metres along; red: a number of its own, so that some can be missing."""
    s = np.asarray(rows, float)
    d = np.random.default_rng(seed)
    a, b, r = s[:, :3], s[:, 3:6], s[:, 6]
    t = unit(b - a)
    u = np.where(np.abs(t[:, 1:2]) < .9, UP, A(1, 0, 0))
    m = unit(np.cross(t, u))
    w = np.cross(m, t)
    V, T, n = [], [], len(s)
    for end, p in ((0, a), (1, b)):
        for k in range(sides):
            q = 2 * math.pi * (k + .5) / sides
            V.append(p + (m * math.cos(q) + w * math.sin(q)) * r[:, None] * (1.25 if sides < 5 else 1))
            T.append(np.stack([r, np.linalg.norm(b - a, axis=1) * end], 1))
    F = [(k * n + i, ((k + 1) % sides) * n + i, (sides + (k + 1) % sides) * n + i, (sides + k) * n + i) for i in range(n) for k in range(sides)]
    F = [q[::-1] for q in F]
    V, T = np.vstack(V), np.vstack(T)
    c = np.tile(d.random(n), sides * 2)
    return P(V, F, kind, T, np.stack([c, c * 0 + 1, c * 0 + 1], 1), True)


def rails(plan, rows=None, h=1.1, bent=.03):
    d = np.random.default_rng(8)
    out = []
    for x0, z0, x1, z1, y in (plan['RAILS'] if rows is None else rows):
        n = max(1, int(round(math.hypot(x1 - x0, z1 - z0) / 1.5)))
        for i in range(n + 1):
            x, z = x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n
            out.append((x, y, z, x + d.normal(0, bent), y + h, z + d.normal(0, bent), .025))
        for q in (.38, .74, 1):
            out.append((x0, y + h * q, z0, x1, y + h * q, z1, .022))
    return out


def sloped(x0, y0, x1, y1, z):
    n = max(1, int(abs(x1 - x0) / 1.4))
    out = [(x0, y0 + q, z, x1, y1 + q, z, .022) for q in (.45, .8, 1.1)] + [(x0, y0 - .12, z, x1, y1 - .12, z, .07)]
    for i in range(n + 1):
        x, y = x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n
        out.append((x, y - .1, z, x, y + 1.1, z, .025))
    return out


def grate(b, t=.5):
    return box(*b, DECKING, .02, (t, t, t))


def meets(s, b):
    """Does a stick cross a box?"""
    a, e = np.array(s[:3]), np.array(s[3:6])
    q = a + (e - a) * np.linspace(0, 1, 30)[:, None]
    return bool(np.any(np.all((q > np.array(b[:3]) - s[6]) & (q < np.array(b[3:]) + s[6]), 1)))


def lattice(a, b, n, r, out, width=.9):
    """A strut made of four thin ones and a zigzag."""
    a, b = np.array(a, float), np.array(b, float)
    t = unit(b - a)
    u = unit(np.cross(t, UP if abs(t[1]) < .95 else A(1, 0, 0)))
    w = np.cross(u, t)
    c = [(u * i + w * j) * width / 2 for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    for q in c:
        out.append((*(a + q), *(b + q), r))
    for i in range(n):
        p, e = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        for k in range(4):
            out.append((*(p + c[k]), *(e + c[(k + 1) % 4]), r * .5))


def root(plan):
    """The foot of the first tower: spread legs, drawn in under the cabin, with the stairs inside."""
    d = np.random.default_rng(5)
    D, roof, I, C, G = plan['DECK'], plan['ROOF'], plan['INNER'], plan['CABIN'], plan['GALLERY']
    free = [(I['west'] - .5, roof, I['z0'] - .5, I['east'] + .5, D + 3, I['z1'] + .5), (1, roof - .2, -18, 9, roof + 2.4, -4), (3, D, -26, 22, D + 2.6, -15), (C['x0'], D - .3, C['z0'], C['x1'], C['top'], C['z1']), (5, D, -40, 9, D + 2.6, -26)]
    s, keep = [], lambda q: not any(meets(q, b) for b in free)
    foot = {(0, 0): (.5, -2.2), (1, 0): (23.5, -2.2), (0, 1): (.5, -28.8), (1, 1): (23.5, -28.8)}
    waist = {(0, 0): (5.5, -8), (1, 0): (18.5, -8), (0, 1): (4.5, -24), (1, 1): (18.5, -24)}
    top = {(0, 0): (2, -10.5), (1, 0): (23, -10.5), (0, 1): (2, -20.5), (1, 1): (23, -20.5)}

    def leg(k, y):
        a, b = np.array(foot[k]), np.array(waist[k])
        t = np.clip((y - roof) / (D - 3 - roof), 0, 1)
        x, z = a + (b - a) * t ** .62
        return x, y, z
    for k in foot:
        for o in (-.55, .55):
            ys = np.linspace(roof, D - .4, 7)
            for y0, y1 in zip(ys, ys[1:]):
                p, q = leg(k, y0), leg(k, y1)
                s.append((p[0] + o, p[1], p[2] + o, q[0] + o * .7, q[1], q[2] + o * .7, .24))
                s.append((p[0] + o, p[1], p[2] + o, q[0] - o * .7, q[1], q[2] - o * .7, .09))
        # on from the deck to where the regular steel begins
        w, t = waist[k], top[k]
        y0 = D if k[1] else C['top']
        for o in (-.4, .4):
            s.append((w[0] + o, y0, w[1] + o, t[0] + o * .5, 44, t[1] + o * .5, .24))
            s.append((w[0] + o, y0, w[1], t[0] - o * 3, 44, t[1], .1))
    ring = ((0, 0), (1, 0), (1, 1), (0, 1))
    levels = np.linspace(roof, D - .6, 5)
    for j, (k, m) in enumerate(zip(ring, ring[1:] + ring[:1])):
        for y0, y1 in zip(levels, levels[1:]):
            for a, b, r in ((leg(k, y0), leg(m, y1), .14), (leg(m, y0), leg(k, y1), .14), (leg(k, y1), leg(m, y1), .17)):
                s.append((*a, *b, r))
            # and the smaller ones between, never quite the same
            for _ in range(7):
                u, v = d.random(2)
                a, b = np.array(leg(k, y0)), np.array(leg(m, y0))
                e, f = np.array(leg(k, y1)), np.array(leg(m, y1))
                s.append((*(a + (b - a) * u), *(e + (f - e) * np.clip(u + d.choice([-.18, .18]), 0, 1)), d.uniform(.04, .09)))
        mid = np.linspace(C['top'] if j < 1 else D + 2.7, 44, 5)
        for y0, y1 in zip(mid, mid[1:]):
            def on(k, y):
                w, t = np.array(waist[k]), np.array(top[k])
                f = (y - D) / (44 - D)
                x, z = w + (t - w) * f
                return x, y, z
            for a, b, r in ((on(k, y0), on(m, y1), .12), (on(m, y0), on(k, y1), .12), (on(k, y1), on(m, y1), .15)):
                s.append((*a, *b, r))
            for u in np.linspace(.1, .9, 7):
                a, b, e, f = (np.array(on(q, y)) for q, y in ((k, y0), (m, y0), (k, y1), (m, y1)))
                s.append((*(a + (b - a) * u), *(e + (f - e) * (u + d.choice([-.08, .08]))), .06))
    # the inner frame that carries the stairs
    for x in (I['west'] - .25, I['east'] + .25):
        for z in (I['z0'] - .25, I['z1'] + .25):
            s.append((x, roof, z, x, D - .3, z, .13))
    for y in np.linspace(roof + 3.75, D - .5, 4):
        for z in (I['z0'] - .25, I['z1'] + .25):
            s.append((I['west'] - .25, y, z, I['east'] + .25, y, z, .09))
    s = [q for q in s if keep(q) or q[6] == .13]
    # trusses under the cabin, out to its end
    for z in (C['z0'] + .8, C['z1'] - .8):
        lattice((C['x0'] + .5, D - 1.1, z), (C['x1'] - .5, D - 1.1, z), 22, .09, s, 1.2)
        s += [(5.5, 20, z, C['x0'] + 9, D - 1.6, z, .17), (17.5, 18.5, z, 19.4, D - 1.6, z, .16)]
    for x in np.arange(C['x0'] + 1, C['x1'], 2.2):
        s.append((x, D - .6, C['z0'], x, D - .6, C['z1'], .11))
        s.append((x, D - 1.7, C['z0'] + .8, x + 2.2, D - .5, C['z1'] - .8, .06))
    out = [sticks(s, sides=6)]
    # stairs and their rails
    steps = plan['STEPS']
    out += [grate(b, .55) for b in steps['inner']]
    r = []
    for f in range(4):
        y0, y1 = roof + 3.75 * f, roof + 3.75 * (f + 1)
        xa, xb = (I['x0'], I['x1']) if f % 2 == 0 else (I['x1'], I['x0'])
        za, zb = (I['zm'] + .03, I['z1']) if f % 2 == 0 else (I['z0'], I['zm'] - .03)
        r += sloped(xa, y0, xb, y1, za) + sloped(xa, y0, xb, y1, zb)
    for y, x in ((14.75, I['east']), (18.5, I['west']), (22.25, I['east'])):
        q = I['x1'] if x > 12 else I['x0']
        r += rails(plan, [(x, I['z0'], x, I['z1'], y), (x, I['z0'], q, I['z0'], y), (x, I['z1'], q, I['z1'], y)])
    # decks and the gallery with its brackets
    for b in plan['DECKS']:
        out.append(grate(b, .5))
    r += rails(plan)
    for z in np.arange(G['end'] + 1, G['z1'], 4.0):
        r += [(5.6, D - .28, z, 8.4, D - .28, z, .07), (5.8, D - .3, z, 2.2, D - 2.4, z, .06)]
    r += [(x, D - .25, G['z1'], x, D - .25, G['end'], .08) for x in (6, 8)]
    # platforms that stick out to the right, one above the other
    for y, x1, z0, z1 in ((18.6, 29, -10, -3), (25.4, 27, -12, -6), (29.6, 29, -12, -6), (41, 30.5, -15, -9)):
        out.append(grate((17 if y < 20 else 20, y - .25, z0, x1, y, z1), .4))
        r += rails(plan, [(22.3, z1, x1, z1, y), (x1, z1, x1, z0, y), (22.3, z0, x1, z0, y)], bent=.05)
        r += [(x1 - .5, y - .2, z, 21.5, y - 3.2, z, .09) for z in (z0 + .4, z1 - .4)] + [(x1, y - .3, z, 20, y - .3, z, .1) for z in (z0 + .2, z1 - .2)]
    # a wide one under the cabin, on the side you come from
    out.append(grate((3, 18.3, -6.6, 22, 18.6, -1.4), .35))
    r += rails(plan, [(3, -1.4, 22, -1.4, 18.6), (3, -1.4, 3, -6, 18.6)], bent=.05)
    # a mast and cables on the right
    r += [(25.5, 11, -4, 25.5, 62, -5, .13), (25.5, 62, -5, 23, 64, -10, .1), (27.5, 11, -3, 24.5, 44, -9, .03), (24.5, 44, -9, 24, 18, -2, .025)]
    out.append(sticks(r, sides=4, seed=6))
    return out


def crown():
    """A platform at the top edge; origin: top of the steel, middle of the bay. It reaches out over the front."""
    s, out = [], [grate((-10.3, -.12, -1.1, 4, -.04, 1.1), .4)]
    s += rails(None, [(-10.5, -3.6, -10.5, 3.6, 0), (-10.5, -3.6, 2, -3.6, 0), (-10.5, 3.6, 2, 3.6, 0)], 1.3, .08)
    for z in (-3.4, 0, 3.4):
        s += [(-10.5, -.35, z, 23, -.35, z, .14), (-10.5, -1.9, z, 3, -1.9, z, .1), (-10.3, -1.9, z, 2, -8.5, z, .13), (-5, -1.9, z, 2, -5, z, .09)]
        for i in range(8):
            s.append((-10.5 + i * 1.6, -.35 if i % 2 else -1.9, z, -8.9 + i * 1.6, -1.9 if i % 2 else -.35, z, .05))
    for x in np.arange(-10.5, 3, 1.6):
        s += [(x, -.35, -3.4, x, -.35, 3.4, .07), (x, -1.9, -3.4, x + 1.6, -1.9, 3.4, .04)]
    for z, x, h in ((-2.5, -3, 4.5), (2, 1, 7), (0, 9, 3.5), (3, 16, 6), (-3, 23, 5)):
        s.append((x, 0, z, x + .2, h, z, .05))
    for z in (-15, -10, 10, 15):      # broken ends of uprights
        for x in (2, 23):
            s.append((x, 0, z, x, 1.2 + abs(z) % 3, z, .09))
    out.append(sticks(s, sides=4, seed=9))
    return out


def flood():
    """A bracket with two lamps; origin between them, they look along the wall and down."""
    s = [(4.6, -.1, 0, .2, -.1, 0, .07), (4.6, -2, 0, .6, -.15, 0, .05), (-1.3, .25, -.1, 4.6, .25, -.1, .06)]
    out = [sticks(s)]
    for x in (-1, 1):
        for p in (lathe([(.12, .35), (.3, .1), (.42, 0), (.42, -.08)], 14, PANEL, 'x', (.3, .28, .25)), lathe([(.38, -.02), (.1, -.06)], 14, LAMP, 'x')):
            out.append(p.turn('z', .3).turn('y', math.pi / 2).move(x, 0, 0))
    return out


from sculpt import lathe  # noqa: E402
