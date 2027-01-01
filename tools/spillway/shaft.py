"""The shaft: walls, the great pipe, the walkway. Drawn flat (s along the wall, y up, z towards the axis), then bent round."""
from sculpt import *  # noqa: F401,F403
from sculpt import math, np, A, P, box, skin, sweep, lathe, spline, noise3, UP

CONCRETE, PAINT, WINDOW, LAMP, DARK = range(5)
R = 57.0
RAD = math.pi / 180
STEEL, RUST, RAIL = (.085, .108, .118), (.24, .13, .08), (.19, .235, .25)


def bend(ps, r=R):
    """From the flat drawing to the round wall of radius r."""
    for p in ps:
        a, q = p.v[:, 0] / R, r - p.v[:, 2]
        p.v = np.stack([-q * np.cos(a), p.v[:, 1], -q * np.sin(a)], 1)
    return ps


def s_of(deg):
    return deg * RAD * R


def paint(p, c):
    p.kind = PAINT
    return p.paint(c)


def tone(p, t, rust=0.0):
    """Concrete: how light it is, and how much rust runs down it."""
    return p.paint((t, rust, 0.))


def slab(d, s0, y0, s1, y1, out, t, rust=0, ch=.14, back=-1.2):
    o = (float(d.uniform(0, 30)), float(d.uniform(0, 30)))
    return tone(box(s0, y0, back, s1, y1, out, CONCRETE, ch, off=o, skip=''), t, rust)


def pipe_run(pts, r, c=STEEL, sides=8):
    return paint(sweep(pts, r, sides), c)


def clutter(d, s, y, z, n=5):
    """Boxes, conduits and a lamp: what collects on a wall over the years."""
    ps = []
    for _ in range(n):
        w, h = d.uniform(.3, 1.6), d.uniform(.3, 2.2)
        a, b = s + d.uniform(-2, 2), y + d.uniform(-2, 2)
        ps.append(tone(box(a, b, z - .3, a + w, b + h, z + d.uniform(.15, .7), CONCRETE, .04, off=(a * 3, b)), d.uniform(.45, .9), d.uniform(0, .5)))
    for _ in range(2):
        a = s + d.uniform(-2, 2)
        ps.append(pipe_run([(a, y - d.uniform(3, 9), z + .18), (a, y + d.uniform(2, 8), z + .18)], d.uniform(.05, .13)))
    return ps


def cells(d, s0, y0, s1, y1, big, leaf, deep=0):
    """Splits a wall into slabs of all sizes."""
    w, h = s1 - s0, y1 - y0
    if (w > big or h > big * 1.5 or (deep < 4 and d.random() < .32)) and min(w, h) > 2.6:
        if w / h > d.uniform(.45, 1.1):
            m = s0 + w * d.uniform(.3, .7)
            cells(d, s0, y0, m, y1, big, leaf, deep + 1); cells(d, m, y0, s1, y1, big, leaf, deep + 1)
        else:
            m = y0 + h * d.uniform(.3, .7)
            cells(d, s0, y0, s1, m, big, leaf, deep + 1); cells(d, s0, m, s1, y1, big, leaf, deep + 1)
        return
    leaf(s0, y0, s1, y1)


def wall(plan):
    """Above the walkway, all the way round and up into the light."""
    d, ps = np.random.default_rng(12), []

    def leaf(s0, y0, s1, y1):
        g, w, h = .05, s1 - s0, y1 - y0
        deg = (s0 + s1) / 2 / R / RAD
        fine = -75 < deg < 135
        out = float(d.choice([0, .12, .3, .6, 1.3, 2.4], p=[.34, .26, .18, .12, .07, .03]))
        t, rust = float(np.clip(d.normal(.8, .14), .45, 1.2)), float(max(0, d.normal(.12, .28)))
        if fine and h > 7 and w < 4.5 and d.random() < .30:       # a slot that goes in, dark, with something in it
            ps.append(slab(d, s0 + g, y0 + g, s0 + w * .22, y1 - g, out + .2, t)); ps.append(slab(d, s1 - w * .22, y0 + g, s1 - g, y1 - g, out + .2, t))
            b = box(s0, y0, -2.2, s1, y1, -1.1, DARK)
            ps.append(b)
            for _ in range(3):
                x = d.uniform(s0 + w * .3, s1 - w * .3)
                ps.append(pipe_run([(x, y0, -.5), (x, y1, -.5)], d.uniform(.06, .2)))
            return
        ps.append(slab(d, s0 + g, y0 + g, s1 - g, y1 - g, out, t, rust))
        if not fine:
            return
        k = d.random()
        if k < .22 and min(w, h) > 2:                              # a plate on the plate
            m = .18 * min(w, h)
            ps.append(slab(d, s0 + m, y0 + m, s1 - m, y1 - m, out + d.uniform(.08, .3), t * 1.06, rust, .06, out - .1))
        elif k < .40 and h > 3:                                    # ribs
            for x in np.arange(s0 + .5, s1 - .4, .9):
                ps.append(slab(d, x, y0 + .4, x + .28, y1 - .4, out + .22, t, rust, .05, out - .1))
        elif k < .52:
            ps.extend(clutter(d, (s0 + s1) / 2, (y0 + y1) / 2, out))
        elif k < .60 and w > 3:                                    # a row of small windows; somebody left a light on
            for x in np.arange(s0 + .6, s1 - .9, 1.1):
                ps.append(box(x, (y0 + y1) / 2, out - .1, x + .6, (y0 + y1) / 2 + .9, out + .03, WINDOW if d.random() < .2 else DARK))
        elif k < .68 and h > 5:
            x = (s0 + s1) / 2
            for e in (-.25, .25):
                ps.append(pipe_run([(x + e, y0 + .3, out + .25), (x + e, y1 - .3, out + .25)], .03, RAIL, 5))
            for y in np.arange(y0 + .5, y1 - .4, .36):
                ps.append(pipe_run([(x - .25, y, out + .25), (x + .25, y, out + .25)], .018, RAIL, 4))

    full = 2 * math.pi * R
    s0 = s_of(-75)
    for a, b, big in ((0, s_of(210), 9), (s_of(210), full, 17)):
        cells(d, s0 + a, 20.5, s0 + b, 62, big, leaf)
        cells(d, s0 + a, 62, s0 + b, 132, big * 1.9, leaf)
        cells(d, s0 + a, -1.2, s0 + b, 7.4, big * .8, leaf)
        cells(d, s0 + a, 7.4, s0 + b, 20.5, big * 1.6, leaf)
    # a drum that hangs down the wall, as wide as a house
    for deg, r, y0, y1 in ((82, 5.2, 30, 131), (19, 3.0, 36, 131)):
        q, rows, y = s_of(deg), [(r * .3, y0 - 3.5), (r * .8, y0 - 1.5), (r, y0)], y0
        while y < y1:
            n = d.uniform(5, 11)
            rows += [(r, y + n - .5), (r + .35, y + n - .4), (r + .35, y + n), (r, y + n + .1)]
            y += n
        p = tone(lathe(rows, 22, CONCRETE, at=(q, 0, 1.2), sharp=True), .95, .15)
        p.uv = np.stack([p.uv[:, 0] * 2 * math.pi * r, p.v[:, 1]], 1)
        ps.append(p)
        ps.extend(clutter(d, q, y0 + 6, r + 1.0, 4))
    # girders over the opening: they cut the light from above into beams
    over = []
    for k in range(-4, 5):
        over.append(tone(box(-60, 125, k * 12.5 - 2.3, 60, 130, k * 12.5 + 2.3, CONCRETE, .3, off=(k, 0)), .8, .3))
    for x in (-34, -10, 16, 40):
        over.append(tone(box(x - 1.6, 126, -60, x + 1.6, 129.5, 60, CONCRETE, .2, off=(0, x)), .7, .3))
    return bend(ps) + over


def octagon(r, n=8):
    a = np.arange(n) / n * 2 * math.pi + math.pi / n
    return np.cos(a) * r, np.sin(a) * r


def tube(s0, s1, y, z, r, t=.8, rust=0.0, inside=False, n=32, step=3.0):
    """A length of the pipe, along s."""
    cy, cz = octagon(r, n)
    rows = np.array([np.stack([np.full(n, s), y + cy, z + cz], 1) for s in np.linspace(s0, s1, max(2, int((s1 - s0) / step) + 1))])
    p = skin(rows, CONCRETE, False, True, None, False, flip=inside)
    side = 2 * r * math.sin(math.pi / n)
    k = np.tile(np.arange(n + 1), len(rows))
    p.uv = np.stack([p.v[:, 0], k * side], 1)
    return tone(p, t, rust)


def collar(s0, s1, y, z, r0, r1, t=.85, n=48):
    ps = [tube(s0, s1, y, z, r1, t, .1, n=n), tube(s0, s1, y, z, r0, t * .35, 0, True, n=n)]
    a = np.linspace(0, 2 * math.pi, n + 1) + math.pi / n
    for s, flip in ((s0, True), (s1, False)):
        rows = np.array([np.stack([np.full(n + 1, s), y + np.cos(a) * r, z + np.sin(a) * r], 1) for r in (r0, r1)])
        p = skin(rows, CONCRETE, False, False, None, False, flip=flip)
        p.uv = np.stack([np.tile(a * r1, 2), np.repeat([0., r1 - r0], n + 1)], 1)
        ps.append(tone(p, t * 1.15, .15))
    return ps


def pipe(plan):
    """The great pipe: heavy collars, and gaps where a gate can come down."""
    d, ps, q = np.random.default_rng(3), [], plan['PIPE']
    y, r, z = q['y'], q['radius'], R - q['r']
    cuts = [s_of(g) for g in plan['GATE_AT']]
    ends = [s_of(-80)] + [v for c in cuts for v in (c - q['gap'] / 2, c + q['gap'] / 2)] + [s_of(200)]
    for a, b in zip(ends[::2], ends[1::2]):
        ps += [tube(a, b, y, z, r, .74, .2), tube(max(a, b - 9), b, y, z, r - .5, .25, 0, True), tube(a, min(b, a + 9), y, z, r - .5, .25, 0, True)]
        for s in np.arange(a + 7, b - 5, 7.5):         # saddles, seams, hatches, lines along the top
            ps.append(tube(s, s + .5, y, z, r + .22, .7, .3))
            if d.random() < .6:
                k = d.integers(3)
                h = [tone(box(-1.3, -.9, -.3, 1.3, .9, .45, CONCRETE, .08, off=(s, 2)), .9, .5), paint(box(-.8, -.5, .4, .8, .5, .55, 0, .05), STEEL)]
                e = (-.6, .18, .95)[k] + math.pi / 8
                ps += [p.move(0, 0, r * .985).turn('x', -e + .3).move(s + 3.4, y, z) for p in h]
            ps.append(tone(box(s - .5, y - r - 1.5, z - 7, s + 1.0, y - r + 1.2, z + 2.6, CONCRETE, .15), .6, .5))
        for off, rr in ((.5, .16), (.95, .1), (1.3, .22)):
            line = [(s, y + r + .2, z + 1.2 * off) for s in np.linspace(a + 2, b - 2, 12)]
            ps.append(pipe_run(line, rr, STEEL, 6))
    for c in cuts:
        for s, w in ((c - q['gap'] / 2 - 2.4, 2.9), (c + q['gap'] / 2 - .5, 2.9)):
            ps += collar(s, s + w, y, z, r - .45, r + 2.3)
            for k in range(8):                          # blocks round the collar
                h = [tone(box(.3, -.7, 0, w - .3, .7, .6, CONCRETE, .08, off=(k * 3, s)), .8, .35)]
                ps += [p.move(0, 0, r + 2.15).turn('x', -(k * math.pi / 4)).move(s, y, z) for p in h]
        # the frame the gate slides in
        for s in (c - .55, c + .35):
            for e in (-1, 1):
                ps.append(paint(box(s, y - 2, z + e * (r + .5) - .35, s + .2, y + 2 * r + 9, z + e * (r + .5) + .35, 0, .03), STEEL))
        ps.append(tone(box(c - 1.4, y + 2 * r + 8.6, z - r - 1.6, c + 1.4, y + 2 * r + 10.4, z + r + 1.4, CONCRETE, .15), .8, .5))
        for e in (-2.5, 2.5):
            ps.append(paint(lathe([(.9, -1.6), (1.1, -1.4), (1.1, 1.4), (.9, 1.6)], 14, axis='x', sharp=True).move(c, y + 2 * r + 11.2, z + e), RUST))
    return bend(ps)


def blade(plan):
    """A gate, a round shield of steel; the pipe runs along x."""
    r = plan['PIPE']['radius'] - .1
    ps = [paint(lathe([(r, -.22), (r, .22)], 32, axis='x', sharp=True), (.20, .22, .22))]
    for e in (-1, 1):
        ps.append(paint(lathe([(r, 0), (r, .16), (r - .5, .16), (r - .5, 0)], 32, axis='x', sharp=True).move(e * .22 - (.16 if e < 0 else 0), 0, 0), RUST))
        for k in range(-2, 3):
            h = math.sqrt(r * r - (k * 1.9) ** 2) - .3
            ps.append(paint(box(e * .3 - .13, -h, k * 1.9 - .16, e * .3 + .13, h, k * 1.9 + .16, 0, .03), STEEL))
        for k in (-3, 0, 3):
            h = math.sqrt(r * r - k * k) - .4
            ps.append(paint(box(e * .28 - .12, k - .18, -h, e * .28 + .12, k + .18, h, 0, .03), RUST))
    for z in (-2.5, 2.5):
        ps.append(paint(sweep([(0, r - .6, z), (0, r + 30, z)], .07, 5), STEEL))
    return ps


def walkway(plan):
    """Concrete deck, parapet with a steel rail, sloping ribs below it rust has run down."""
    W, d, ps = plan['WALK'], np.random.default_rng(9), []
    a, b, zb = s_of(W['from']), s_of(W['to']), plan['BRIDGE']['z']
    inner = R - W['r0']
    gap = lambda s, m=0: abs(-W['r0'] * math.sin(s / R) - zb) < 1.7 + m and abs(s / R) < 1.2
    for s in np.arange(a, b, 2.4):
        e = min(s + 2.4, b)
        ps.append(tone(box(s + .02, -.7, 1.0, e - .02, 0, inner + .05, CONCRETE, .03, off=(0, s)), .72 + .12 * d.random(), .1))
        ps.append(tone(box(s + .02, -.02, 1.9, e - .02, .14, 2.3, CONCRETE, .03), .6, .2))
        m = (s + e) / 2
        if gap(m, .2):
            continue
        t = .84 + .1 * d.random()
        ps.append(tone(box(s + .03, -.6, inner - .05, e - .03, .78, inner + .32, CONCRETE, .05, off=(s, 3)), t, .25))
        if not gap(m, 2.2):     # sloping slabs outside, each a little different
            o, rust = d.uniform(-.05, .08), float(max(0, d.normal(.38, .22)))
            sl = [(inner + .3, .62 + o), (inner + 2.6, -2.1 + o), (inner + 3.9, -4.6 + o), (inner + 3.9, -5.4), (inner + 1.5, -5.2), (inner + .3, -1)]
            rows = [[(x, y, z) for z, y in sl] for x in (s + .07, e - .07)]
            p = skin(rows, CONCRETE, True, True, None, False)
            run = np.cumsum([0] + [math.hypot(q[0] - v[0], q[1] - v[1]) for v, q in zip(sl, sl[1:] + sl[:1])])
            p.uv[:14] = [(x, 40 - v) for x in (s, e) for v in run]
            ps.append(tone(p, t * 1.08, rust))
        ps.append(paint(box(m - .035, .7, inner + .09, m + .035, 1.16, inner + .16, 0), RAIL))
    line = [s for s in np.arange(a, b + .1, 1.2)]
    runs, cur = [], []
    for s in line:
        if gap(s, .1):
            if len(cur) > 1:
                runs.append(cur)
            cur = []
        else:
            cur.append(s)
    runs.append(cur)
    for q in runs:
        ps += [pipe_run([(s, 1.16, inner + .125) for s in q], .045, RAIL, 7), pipe_run([(s, .96, inner + .125) for s in q], .028, RAIL, 5)]
    # the wall beside you: a rail, pipes at the foot, lamps in cages, doors, alcoves with a light in them
    for y, r in ((.35, .14), (.62, .08), (5.9, .2), (6.35, .12), (6.6, .07)):
        ps.append(pipe_run([(s, y, 1.45 if y < 3 else 1.9) for s in np.arange(a, b + 1, 1.5)], r, RUST if r == .14 else STEEL, 8))
    for deg in (-30, -14, 14, 29, 56, 62, 76, 90, 101):
        s = s_of(deg)
        w = 2.2
        ps += [box(s - w, .1, -1.1, s + w, 4.6, 1.33, DARK, .02)]
        for e in (-1, 1):
            ps.append(tone(box(s + e * w - .35, -.1, 0, s + e * w + .35, 5.2, 2.0, CONCRETE, .08, off=(s, 0)), .75, .3))
            ps.append(pipe_run([(s + e * 1.35, .1, 1.7), (s + e * 1.35, 4.7, 1.7)], .13, RUST, 8))
            ps.append(paint(lathe([(.24, 0), (.24, .12)], 10, sharp=True).move(s + e * 1.35, 1.9, 1.7), STEEL))
        ps.append(tone(box(s - w - .6, 4.6, 0, s + w + .6, 5.4, 2.3, CONCRETE, .1, off=(s, 9)), .8, .4))
        ps += [box(s - .12, 3.7, 1.5, s + .12, 4.1, 1.72, LAMP), paint(box(s - .2, 4.1, 1.35, s + .2, 4.22, 1.85), STEEL)]
        for k in range(3):
            x = s + d.uniform(-1, .6)
            ps.append(paint(box(x, .4 + k * 1.1, 1.3, x + d.uniform(.4, .9), 1.2 + k * 1.1, 1.3 + d.uniform(.1, .35), 0, .03), (.10, .09, .08)))
    for s, e in ((a, -1), (b, 1)):       # both ends are shut
        ps += [tone(box(s - .5 if e > 0 else s - .7, -.6, .8, s + .7 if e > 0 else s + .5, 5.4, inner + .5, CONCRETE, .1), .8, .5), paint(box(s - .62 if e > 0 else s + .45, 0, 3.4, s - .45 if e > 0 else s + .62, 2.6, 5.4, 0, .04), RUST)]
    # pipes that climb over the parapet
    for deg in (-34, 8, 58, 92):
        s = s_of(deg)
        for k in range(3):
            x = s + k * .36
            ps.append(pipe_run(spline([(x, 5.9, 1.9), (x, 5.95, 3.5), (x, 5.9, inner + .4), (x, 4.9, inner + .9), (x, 0, inner + .9), (x, -9 - 3 * k, inner + 1.9)], 18), .07 + .03 * k, STEEL, 7))
    return bend(ps)


def low_wall(plan):
    """Under the walkway, down into the mist."""
    d, ps = np.random.default_rng(21), []
    z0 = R - plan['SHAFT']['low'] - .8

    def leaf(s0, y0, s1, y1):
        w, h = s1 - s0, y1 - y0
        out = z0 + float(d.choice([0, .1, .25, .6, 1.2], p=[.45, .25, .16, .1, .04]))
        t = float(np.clip(d.normal(.72, .15), .4, 1.1))
        ps.append(slab(d, s0 + .05, y0 + .05, s1 - .05, y1 - .05, out, t, max(0, d.normal(.2, .3)), .12, z0 - 1))
        k = d.random()
        if k < .2:
            for x in np.arange(s0 + .5, s1 - .4, .8):
                ps.append(slab(d, x, y0 + .3, x + .22, y1 - .3, out + .2, t, .3, .04, out - .1))
        elif k < .34 and y1 > -50:
            ps.extend(clutter(d, (s0 + s1) / 2, (y0 + y1) / 2, out, 4))
    cells(d, s_of(-75), -58, s_of(125), -5.0, 9, leaf)
    cells(d, s_of(-75), -112, s_of(125), -58, 18, leaf)
    cells(d, s_of(125), -112, s_of(285), -.5, 20, leaf)
    for deg in np.arange(103, 322, 5.0):        # a ledge where nobody walks
        ps.append(slab(d, s_of(deg), -5.6, s_of(deg + 5) - .05, -.6 + d.uniform(-.1, .1), z0 + .3, d.uniform(.6, .9), .3, .12, -1))
    for deg in (2, 52, 66):        # tall ribs
        s = s_of(deg)
        ps.append(tone(box(s - 1.3, -112, z0 - 1, s + 1.3, -6, z0 + 2.2, CONCRETE, .25), .8, .5))
    return bend(ps)
