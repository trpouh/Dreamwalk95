"""The observatory. Everything stands round the axis (x 0, z 0) at its real height;
angle 0 looks at the start, negative angles lie to the left, as in layout.ts."""
from sculpt import *

WALL, SHELL, GLASS, PAINT, ROCK, FIR, LENS, LAMP, FLOOR = range(9)
CREAM, TEAL, DARK, BRASS = (.86, .87, .80), (.42, .62, .62), (.10, .13, .15), (.62, .45, .20)


def polar(a, r, y):
    a, r, y = np.broadcast_arrays(np.asarray(a, float), np.asarray(r, float), np.asarray(y, float))
    return np.stack([np.sin(a) * r, y, np.cos(a) * r], -1)


def band(r0, y0, r1, y1, a0=-math.pi, a1=math.pi, kind=WALL, col=None, seed=0, back=False):
    """One strip of a round wall, or a round floor; uv in metres."""
    n = max(2, int(abs(a1 - a0) * max(r0, r1) / (3.2 if max(r0, r1) > 30 else .9)) + 1)
    a = np.linspace(a0, a1, n)
    rows = [polar(a, r0, y0), polar(a, r1, y1)]
    r = max(r0, r1)
    l = math.hypot(r1 - r0, y1 - y0)
    level = abs(y1 - y0) < .01
    uv = np.concatenate([np.stack([a * r, np.full(n, r0 if level else y0)], 1), np.stack([a * r, np.full(n, r1 if level else y0 + l)], 1)])
    return skin(rows, kind, False, False, col, True, uv, seed, flip=back)


def ribs(r, y0, y1, a0=-math.pi, a1=math.pi, step=2.6, out=.34, col=None):
    """A wall of long curved plates, each standing out a little over a dark joint."""
    n = max(1, round((y1 - y0) / step))
    h, o = (y1 - y0) / n, []
    for i in range(n):
        y, e = y0 + i * h, out * (1 + .35 * math.sin(i * 2.4 + r))
        o += [band(r, y, r, y + .22, a0, a1, WALL, (.45, .47, .5)), band(r, y + .22, r + e, y + .22, a0, a1, WALL, (.5, .5, .5)), band(r + e, y + .22, r + e * .8, y + h, a0, a1, WALL, col), band(r + e * .8, y + h, r, y + h, a0, a1, WALL, (1.15, 1.13, 1.1))]
    return o


def windows(r, y0, y1, seed, a0=-math.pi, a1=math.pi, depth=1.6, each=3.4):
    """A dark strip of glass set back under the storey above."""
    o = [band(r - depth, y0, r - depth, y1, a0, a1, GLASS, None, seed), band(r - depth, y1, r + .3, y1, a0, a1, WALL, (.4, .4, .42)), band(r + .2, y0, r - depth, y0, a0, a1, FLOOR)]
    for a in np.arange(a0, a1, each / r):
        o.append(post(a, r - depth + .5, y0, y1, .22, .5))
    return o


def post(a, r, y0, y1, w, d, kind=WALL, col=(.6, .62, .64)):
    return box(-w / 2, y0, -d / 2, w / 2, y1, d / 2, kind, 0, col).move(0, 0, r).turn('y', a)


def rim(r, y, gaps=(), high=.95, thick=.5):
    """The edge of a terrace: a low wall with openings."""
    o, cuts = [], [-math.pi]
    for a, w in sorted(gaps):
        cuts += [a - w, a + w]
    cuts.append(math.pi)
    for a0, a1 in zip(cuts[::2], cuts[1::2]):
        o += [band(r, y - 1.2, r, y + high, a0, a1, WALL, (1.06, 1.05, 1)), band(r, y + high, r - thick, y + high, a0, a1, WALL, (1.25, 1.2, 1.1)), band(r - thick, y + high, r - thick, y, a0, a1, WALL, (.85, .85, .85))]
        for a in (a0, a1):
            o.append(box(-.2, y - .2, -thick, .2, y + high + .12, .05, WALL, 0, (1.2, 1.16, 1.06)).move(0, 0, r).turn('y', a))
    return o


def stairs(s):
    a0, a1, y0, y1, r0, r1, land = (s[k] for k in ('a0', 'a1', 'y0', 'y1', 'r0', 'r1', 'land'))
    o, n = [], round((y1 - y0) / .26)
    da = (a1 - a0) / n
    for i in range(n):
        a, y = a0 + da * i, y0 + (i + 1) * (y1 - y0) / n
        b = a + da
        lo, hi = min(a, b), max(a, b)
        o += [band(r0, y, r1, y, lo, hi, FLOOR, (1.1, 1.08, 1)), *[P([polar(a, r0, y - .30), polar(a, r1, y - .30), polar(a, r1, y), polar(a, r0, y)], [(0, 1, 2, 3)], FLOOR, [(0, 0), (3, 0), (3, .3), (0, .3)], (.6, .62, .64), False)]]
    m = max(8, n // 4)
    a = np.linspace(a0, a1, m + 1)
    y = y0 + (y1 - y0) * np.linspace(0, 1, m + 1)
    a, y = np.append(a, a1 + land), np.append(y, y1)
    wall = [(r1, -2.2), (r1, 1.05), (r1 - .28, 1.05), (r1 - .28, -.1)]
    rows = [polar(a, r, np.maximum(y + h, y0 - .5)) for r, h in wall]
    uv = np.concatenate([np.stack([a * r1, y + h], 1) for r, h in wall])
    o.append(skin(rows, WALL, False, False, (1.05, 1.03, .98), False, uv, flip=a1 < a0))
    lo, hi = min(a1, a1 + land), max(a1, a1 + land)
    o += [band(r0 - .6, y1, r1, y1, lo, hi, FLOOR, (1.1, 1.08, 1)), band(r1, y1 - 1, r0, y1 - 1.6, lo, hi, WALL, (.5, .5, .5))]
    o.append(post(a1 + land, (r0 + r1) / 2, y1 - 1.6, y1 + 1.05, .3, r1 - r0))
    return o


def house(p):
    S, T1, B, R, ST, E = p['SKIRT'], p['TIER1'], p['TIER2'], p['ROOF'], p['STAIRS'], p['ENTRANCE']
    gap = lambda s: (s['a1'] + s['land'] / 2, abs(s['land']) / 2)  # noqa: E731
    o = []
    # the foot, which goes far down the slope on the right
    o += ribs(S['r1'] - .4, 18, 48) + windows(S['r1'], 48, 52.5, 1) + ribs(S['r1'] - .4, 52.5, S['y'] - .6)
    o += [band(S['r1'], S['y'], S['r0'] - 2, S['y'], kind=FLOOR), *rim(S['r1'], S['y'], [(p['GATE']['a'], p['GATE']['w'])])]
    for i in range(3):                       # steps up from the hill
        o.append(band(S['r1'] + 2.4 - i * .8, S['y'] - .75 + i * .25, S['r1'] - .1, S['y'] - .75 + i * .25, p['GATE']['a'] - .08, p['GATE']['a'] + .08, FLOOR))
        o.append(band(S['r1'] + 2.4 - i * .8, S['y'] - 2, S['r1'] + 2.4 - i * .8, S['y'] - .75 + i * .25, p['GATE']['a'] - .08, p['GATE']['a'] + .08, FLOOR, (.7, .7, .7)))
    # first storey, with the entrance under its long lintel
    e0, e1, top = E['a'] - E['w'], E['a'] + E['w'], S['y'] + E['high']
    o += ribs(T1['r1'] - .4, S['y'], T1['y'] - .6, e1, e0 + 2 * math.pi) + ribs(T1['r1'] - .4, top + 1.4, T1['y'] - .6, e0, e1)
    o += [band(T1['r1'] - 7, S['y'], T1['r1'] - 7, top, e0, e1, GLASS, None, 2), band(T1['r1'] - 7, top, T1['r1'] + 2.2, top, e0, e1, WALL, (.30, .32, .34)), band(T1['r1'] + 2.2, top, T1['r1'] + 2.2, top + 1.4, e0 - .01, e1 + .01, WALL, (1.1, 1.08, 1)), band(T1['r1'] + 2.2, top + 1.4, T1['r1'] - .5, top + 1.4, e0 - .01, e1 + .01, WALL, (1.2, 1.15, 1.05)), band(T1['r1'], S['y'] + .01, T1['r1'] - 7, S['y'] + .01, e0, e1, FLOOR, (.8, .8, .8))]
    for a in (e0, e1):
        o.append(post(a, T1['r1'] - 2.6, S['y'], top + 1.4, .7, 9.4))
    for a in np.linspace(e0, e1, 13)[1:-1]:
        o.append(post(a, T1['r1'] - 6.5, S['y'], top, .3, .9))
    for a in (e0 + .16, e1 - .16):
        o.append(post(a, T1['r1'] + 1.2, S['y'], top, .7, .9))
    o += [band(T1['r1'], T1['y'], T1['r0'] - 1, T1['y'], kind=FLOOR), *rim(T1['r1'], T1['y'], [gap(ST[0])])]
    # second storey, a broad strip of windows, the drum
    o += ribs(B['r1'] - .4, T1['y'], B['y'] - .6) + [band(B['r1'], B['y'], B['r0'] - 1, B['y'], kind=FLOOR), *rim(B['r1'], B['y'], [gap(ST[1])])]
    o += windows(R['r1'], B['y'], B['y'] + 4.6, 3, depth=1.1) + ribs(R['r1'] - .4, B['y'] + 4.6, R['y'] - .6)
    o += [band(R['r1'], R['y'], R['r0'] - 1.2, R['y'], kind=FLOOR), *rim(R['r1'], R['y'], [gap(ST[2])])]
    for s in ST:
        o += stairs(s)
    # the towers at the right, one behind the other
    def drum(x, z, r, y0, y1, step=2.6):
        q = ribs(r - .3, y0, y1, step=step, out=.26) + [band(r, y1 - .5, r, y1, col=(1.1, 1.08, 1)), lathe([(r, y1), (0, y1 + .1)], 48, FLOOR)]
        return [k.move(x, 0, z) for k in q]
    o += drum(45, -6, 12, B['y'], 113) + drum(50, 7, 9.5, B['y'], 100) + drum(61, -3, 7.5, T1['y'], 97)
    o += [box(63, T1['y'], 2, 71, 93, 9, WALL, .2), box(52, 96, 4, 69, 98.2, 8, WALL, .2), box(40, 104, 5.8, 50, 107, 7, GLASS, 0, seed=4)]
    for y in (74, 78, 82, 86):
        o.append(box(62.8, y, 9, 71.2, y + .5, 9.5, WALL, 0, (.6, .6, .62)))
    # a loading arm on its pillar
    o += [box(85, 24, 3, 89.5, 78, 8, WALL, .3, (.62, .64, .66)), box(73, 76.2, 3.6, 89.5, 78, 7.4, WALL, .2, (.8, .8, .8)), box(73, 69.8, 3.9, 85.2, 70.8, 7.1, WALL, .1, (.5, .52, .55))]
    for i in range(5):
        x = 74 + i * 2.4
        for z in (4.2, 6.8):
            o.append(sweep([(x, 70.4, z), (x + 2.4, 76.6, z)], .17, 5, PAINT, col=(.26, .31, .33)))
            o.append(sweep([(x + 2.4, 70.4, z), (x + 2.4, 76.6, z)], .15, 5, PAINT, col=(.26, .31, .33)))
    # balconies like open drawers at the left
    for r, y, a, l, w, h in ((41.3, 107.6, -1.42, 9, 6, 3.4), (56.8, 88.2 - 6, -1.25, 8.5, 6, 3.4), (74.8, 66.2, -1.36, 7, 5, 3)):
        for yy in (y, y + h):
            o.append(box(-w / 2, yy, -1, w / 2, yy + .5, l, WALL, .08, (1.05, 1.03, 1)).move(0, 0, r).turn('y', a))
        for x in (-w / 2, w / 2 - .5):
            o.append(box(x, y, l - .6, x + .5, y + h, l, WALL, 0, (1.0, 1, .97)).move(0, 0, r).turn('y', a))
    # mast
    o += [sweep([(-20, 113, -26), (-20, 150, -26)], [(.45, .45), (.24, .24)], 6, PAINT, 8, col=(.72, .74, .68)), sweep([(-20, 149, -26), (-20, 164, -26)], .17, 5, PAINT, col=(.80, .80, .74))]
    for y in (122, 131, 140):
        o.append(box(-21.2, y, -26.1, -18.8, y + .14, -25.9, PAINT, 0, (.6, .62, .6)))
    # the vault on the roof: an arch with a round back
    V = p['VAULT']
    s = V['size']
    arch = [(-s, 0)] + [(-s * math.cos(t), 8 + s * math.sin(t)) for t in np.linspace(0, math.pi, 21)] + [(s, 0)]
    rows, k = [], []
    for z, q in ((-4 - s * .8, .25), (-4 - s * .55, .66), (-4 - s * .25, .90), (-4, 1), (6, 1)):
        rows.append([(x * q, R['y'] + y * (1 - (1 - q) * .55), z) for x, y in arch])
    k.append(skin(rows, SHELL, False, False))
    k[0].f = [q[::-1] for q in k[0].f]
    c = np.array(rows[-1])
    k.append(P(np.vstack([c * A(.90, 1, 1) + A(0, -.6, -.7)]), [tuple(range(len(c)))], SHELL, None, (.72, .78, .80), False))
    k.append(skin([c, c * A(.90, 1, 1) + A(0, -.6, 0)], WALL, False, False, (1.2, 1.15, 1.05), False))
    k.append(skin([c * A(.90, 1, 1) + A(0, -.6, 0), c * A(.90, 1, 1) + A(0, -.6, -.7)], WALL, False, False, (.5, .5, .5), False))
    va = V['a']
    o += [q.turn('y', -.30).move(math.sin(va) * V['r'], 0, math.cos(va) * V['r']) for q in k]
    # small things that say how large it is: vents, tanks, rails
    d = np.random.default_rng(4)
    for r0, r1, y, n in ((T1['r0'], T1['r1'], T1['y'], 10), (B['r0'], B['r1'], B['y'], 9)):
        for _ in range(n):
            a, r = d.uniform(.2, 2.6), d.uniform(r0 + 5, r1 - 3)
            w, h = d.uniform(.8, 2), d.uniform(.8, 2.6)
            o.append(box(-w, y, -w * .7, w, y + h, w * .7, WALL, .08, (.8, .82, .82)).move(0, 0, r).turn('y', a))
    # the wall of the dome's room, with its door
    D, Q = p['DOME'], p['DOOR']
    d0, d1, y, r = Q['a'] - Q['w'], Q['a'] + Q['w'] - 2 * math.pi, R['y'], D['r']
    o += ribs(r, y, y + D['wall'], Q['a'] + Q['w'], d0 + 2 * math.pi, 1.7, .22) + [band(r - 1, y + D['wall'], r - 1, y, Q['a'] + Q['w'], d0 + 2 * math.pi, WALL, (.5, .5, .52))]
    o += ribs(r, y + 3.4, y + D['wall'], d0, Q['a'] + Q['w'], 1.6, .22) + [band(r - 1, y + 3.4, r + .3, y + 3.4, d0, Q['a'] + Q['w'], WALL, (.5, .5, .5)), band(r - 1, y + D['wall'], r - 1, y + 3.4, d0, Q['a'] + Q['w'], WALL, (.5, .5, .52)), band(r + .5, y + D['wall'], r - 1, y + D['wall'], col=(1.2, 1.15, 1.05))]
    for a in (d0, Q['a'] + Q['w']):
        o.append(post(a, r - .4, y, y + 3.6, .45, 1.9, WALL, (1.15, 1.12, 1.02)))
    for a in (d0 - .02, Q['a'] + Q['w'] + .02):
        o.append(post(a, r + .55, y + 2.5, y + 2.9, .3, .3, LAMP))
    return o


def small_dome(p):
    S, y = p['SMALL'], p['TIER1']['y']
    R, w = S['size'], S['wall']
    o = ribs(R - .9, y, y + w - 1.4, step=1.7, out=.25) + [band(R - 1.6, y + w - 1.4, R - 1.6, y + w, kind=GLASS, seed=5), band(R - 1.5, y + w, R + .3, y + w, col=(.5, .5, .5))]
    t = np.linspace(0, math.pi / 2, 26)
    o.append(lathe([((R + .3) * math.cos(q), y + w + R * 1.12 * math.sin(q)) for q in t], 96, SHELL))
    return [q.move(math.sin(S['a']) * S['r'], 0, math.cos(S['a']) * S['r']) for q in o]


def cap(p, x0, x1, t0, t1, R, nx, nt, col=None, back=False, kind=SHELL):
    """Part of the great dome between two upright cuts (x) and from t0 to t1 on the way over the top (0 front, pi back)."""
    D = p['DOME']
    y = p['ROOF']['y'] + D['wall']
    f = np.linspace(math.acos(min(1, x0 / R)), math.acos(min(1, x1 / R)), nx)
    t = np.linspace(t0, t1, nt)
    rows = [np.stack([np.full(nt, R * math.cos(a)), y + R * math.sin(a) * np.sin(t) * D['squash'], R * math.sin(a) * np.cos(t)], 1) for a in f]
    return skin(rows, kind, False, False, col, flip=back)


def shell(p):
    D = p['DOME']
    R, s = D['r'] + .5, D['slit']
    o = []
    for k in (1, -1):
        for r, col, back in ((R, None, False), (R - .9, (.34, .42, .46), True)):
            q = cap(p, s, R, 0, math.pi, r, 22, 64, col, back)
            if k < 0:
                q.scale(-1, 1, 1)
            o.append(q)
        q = cap(p, 0, s, 1.9, math.pi, R, 3, 26)
        o.append(q if k > 0 else q.scale(-1, 1, 1))
        # the lip of the slit
        t = np.linspace(0, 1.9, 40)
        y = p['ROOF']['y'] + D['wall']
        for x in (s,):
            rr = math.sqrt(R * R - s * s)
            rows = [np.stack([np.full(40, k * e), y + (rr + h) * np.sin(t) * D['squash'], (rr + h) * np.cos(t)], 1) for e, h in ((x, -1), (x, .55), (x + .7, .55), (x + .7, 0))]
            o.append(skin(rows, WALL, False, False, (1.1, 1.06, .98), False, flip=k < 0))
    # ribs inside
    for a in np.linspace(.25, math.pi - .25, 9):
        for k in (1, -1):
            f = np.linspace(.35, 1.38, 14)
            rr = R - 1.2
            o.append(sweep(np.stack([k * rr * np.cos(f), p['ROOF']['y'] + D['wall'] + rr * np.sin(f) * math.sin(a) * D['squash'], rr * np.sin(f) * math.cos(a)], 1), (.22, .4), 4, PAINT, col=(.24, .32, .35)))
    return o


def shutter(p, k):
    D = p['DOME']
    o = []
    for r, col, back in ((D['r'] + 1.35, None, False), (D['r'] + 1.05, (.4, .48, .5), True)):
        q = cap(p, 0, D['slit'] + .5, 0, 1.95, r, 4, 34, col, back)
        o.append(q if k > 0 else q.scale(-1, 1, 1))
    return o


def room(p):
    y, r = p['ROOF']['y'], p['DOME']['r']
    o = [band(r + .6, y + .02, 0.02, y + .02, kind=FLOOR, col=(.62, .66, .68))]
    for q in (9.5, 9.9, 20, 20.4):
        o.append(band(q + .12, y + .05, q, y + .05, kind=PAINT, col=BRASS))
    d = np.random.default_rng(8)
    for a in np.arange(.5, 5.0, .34):                     # cupboards, charts, things under sheets
        h, w = d.uniform(.9, 2.9), d.uniform(1.2, 2.4)
        o.append(box(-w, y, -.5, w, y + h, .5, PAINT, .06, tuple(A(.28, .36, .38) * d.uniform(.7, 1.3))).move(0, 0, r - 2.1).turn('y', a))
        if d.random() < .5:
            o.append(box(-w * .6, y + h * .5, -.56, w * .2, y + h * .8, -.5, GLASS, 0, seed=6).move(0, 0, r - 2.1).turn('y', a))
    for a in (-.2, 1.9, 4.0):
        o += [post(a, r - 1.3, y + 3.6, y + 4.0, .8, .3, LAMP)]
    return o


def mount():
    """Fork and pier, from the floor to the axle at 7 m."""
    o = [lathe([(3.6, 0), (3.6, .5), (3.0, .7), (2.3, .8), (1.9, 2.6), (2.1, 3.0), (2.1, 3.4), (0, 3.5)], 32, PAINT, col=(.34, .46, .47), sharp=True)]
    for s in (-1, 1):
        o += [sweep([(0, 3.2, 0), (s * 1.5, 3.8, 0), (s * 2.2, 5.2, 0), (s * 2.2, 7.6, 0)], [(.7, .9), (.6, .9), (.45, .9), (.4, .7)], 10, PAINT, 18, col=(.38, .51, .51), square=4), lathe([(0, -.35), (1.0, -.35), (1.0, .35), (0, .35)], 24, PAINT, 'x', col=BRASS, sharp=True).move(s * 2.3, 7, 0)]
    for i in range(10):
        a = i * math.pi / 5
        o.append(lathe([(.13, .5), (.13, .62), (0, .64)], 8, PAINT, col=BRASS).move(math.cos(a) * 3.3, 0, math.sin(a) * 3.3))
    return o


def tube():
    """The telescope about its axle, looking along +z."""
    prof = [(.0, -7.2), (.30, -7.2), (.30, -6.3), (.62, -6.2), (.62, -5.4), (1.15, -5.2), (1.2, -1.2), (1.45, -1.1), (1.45, 1.1), (1.25, 1.2), (1.5, 9.2), (1.75, 9.3), (1.75, 11.6), (1.5, 11.6), (1.45, 9.6), (0, 9.5)]
    o = [lathe(prof, 32, PAINT, 'z', col=(.74, .78, .70), sharp=True)]
    for z, r in ((-5.1, 1.24), (-1.2, 1.5), (1.15, 1.5), (5, 1.42), (9.2, 1.6)):
        o.append(lathe([(r, -.12), (r + .1, -.1), (r + .1, .1), (r, .12)], 32, PAINT, 'z', col=BRASS, sharp=True).move(0, 0, z))
    o += [lathe([(.16, -5.6), (.16, 2.4), (.24, 2.5), (.24, 3.4), (0, 3.4)], 12, PAINT, 'z', col=BRASS).move(1.0, 1.25, 0), lathe([(0, 10.0), (1.45, 10.0)], 32, LENS, 'z')]
    for a in range(3):
        o.append(lathe([(.34, -.05), (.42, -.05), (.42, .05), (.34, .05)], 18, PAINT, 'z', col=BRASS).move(math.cos(a * 2.1) * .9, math.sin(a * 2.1) * .9, -5.2))
    return o


def desk():
    """Where the lenses go: three brass rings on a stand, a wheel, a lamp."""
    o = [box(-1.3, 0, -.5, 1.3, .9, .5, PAINT, .05, (.30, .41, .42)), P([(-1.35, .9, .5), (1.35, .9, .5), (1.35, 1.25, -.5), (-1.35, 1.25, -.5), (-1.35, .88, -.5), (1.35, .88, -.5)], [(0, 1, 2, 3), (2, 5, 4, 3), (1, 5, 2), (0, 3, 4)], PAINT, None, (.44, .56, .55), False)]
    for i in (-1, 0, 1):
        o += [lathe([(.25, -.05), (.33, -.05), (.33, .05), (.25, .05), (.25, -.05)], 28, PAINT, 'z', col=BRASS, sharp=True).move(i * .78, 1.62, -.1), sweep([(i * .78, 1.05, -.1), (i * .78, 1.32, -.1)], .05, 8, PAINT, col=BRASS)]
    o += [lathe([(.30, -.03), (.36, -.03), (.36, .03), (.30, .03), (.30, -.03)], 24, PAINT, 'x', col=(.25, .2, .16)).move(1.42, .7, 0), box(-.1, 1.12, .02, .1, 1.18, .2, LAMP)]
    return o


def lens():
    o = [lathe([(.24, -.035), (.28, -.035), (.28, .035), (.24, .035), (.24, -.035)], 28, PAINT, 'z', col=(.80, .60, .28), sharp=True)]
    o.append(lathe([(0, -.05), (.10, -.045), (.18, -.028), (.24, 0), (.18, .028), (.10, .045), (0, .05)], 24, LENS, 'z'))
    return o
