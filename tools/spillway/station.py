"""The station over the abyss, its bridges, and everything you can put a hand on."""
from shaft import *  # noqa: F401,F403
from shaft import CONCRETE, PAINT, WINDOW, LAMP, DARK, STEEL, RUST, RAIL, paint, tone, pipe_run
from sculpt import math, np, A, box, skin, sweep, lathe, spline, ball

EIGHT = math.tan(math.pi / 8)
INNER = (.30, .29, .25)


def ring8(a, y, n=8):
    """Corners of an eight-sided ring with flat faces to +x, -x, +z, -z; a: from the middle to a face."""
    r = a / math.cos(math.pi / 8)
    t = np.arange(8) * math.pi / 4 + math.pi / 8
    return np.stack([np.sin(t) * r, np.full(8, y), np.cos(t) * r], 1)


def shell(profile, t=.8, rust=.2, caps=True):
    rows = np.array([ring8(a, y) for a, y in profile])
    p = skin(rows, CONCRETE, caps, True, None, False)
    k = np.tile(np.arange(9), len(rows))
    w = np.repeat([2 * a * EIGHT for a, _ in profile], 9)
    p.uv[:len(k)] = np.stack([k * 5.0 + w * 0, np.repeat(np.cumsum([0] + [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(profile, profile[1:])]), 9)], 1)
    return tone(p, t, rust)


def face(ps, k, a):
    """Puts pieces drawn on a wall at z = 0 onto side k."""
    return [p.move(0, 0, a).turn('y', k * math.pi / 4) for p in ps]


def panel(x0, y0, x1, y1, thick, kind=CONCRETE, t=.75, ch=.03):
    p = box(x0, y0, -thick, x1, y1, 0, kind, ch)
    return tone(p, t, .25)


def station(plan):
    """Around (0, 0, 0) = its middle at the height of the bridge."""
    S, ps = plan['STATION'], []
    a, b, up = S['a'], S['b'], S['high'] - S['low']
    wa, wb = a * EIGHT, b * EIGHT
    for k in range(8):
        side = []
        if k in (2, 6):            # doors, towards the bridges
            side += [panel(-wa, 0, -.75, up - .28, .35), panel(.75, 0, wa, up - .28, .35), panel(-.75, 2.35, .75, up - .28, .35)]
            for e in (-1, 1):
                side.append(paint(box(e * .8 - .09, 0, -.42, e * .8 + .09, 2.4, .12, 0, .02), (.55, .20, .07)))
            side += [paint(box(-.9, 2.3, -.42, .9, 2.5, .14, 0, .02), (.55, .20, .07)), box(-.35, 2.62, .0, .35, 2.76, .1, LAMP)]
        else:
            side += [panel(-wa, 0, wa, 1.15, .35), panel(-wa, 2.45, wa, up - .28, .35), panel(-wa, 1.15, -wa + .55, 2.45, .35), panel(wa - .55, 1.15, wa, 2.45, .35), panel(-.12, 1.15, .12, 2.45, .35)]
            side += [box(-wa + .5, 1.1, -.2, -.1, 2.5, -.16, WINDOW), box(.1, 1.1, -.2, wa - .5, 2.5, -.16, WINDOW)]
            side += [tone(box(-wa + .2 + i * 1.1, .15, 0, -wa + 1.0 + i * 1.1, .9, .12 + .1 * (i % 2), CONCRETE, .03, off=(i, k)), .7, .5) for i in range(4)]
        ps += face(side, k, a)
        # upstairs: glass all round
        side = [panel(-wb, 0, wb, .95, .25, t=.7), panel(-wb, 2.45, wb, 3.0, .25, t=.7)]
        for x in (-wb + .1, -wb / 3, wb / 3, wb - .1):
            side.append(paint(box(x - .07, .95, -.26, x + .07, 2.45, .04, 0, .015), STEEL))
        side.append(box(-wb + .1, .95, -.14, wb - .1, 2.45, -.11, WINDOW, seed=1))
        ps += [p.move(0, up, 0) for p in face(side, k, b)]
    # between the floors: a skirt with a pale upper edge; the roof
    ps += [shell([(a + .02, up - .55), (a + .55, up - .45), (a + .6, up - .25), (b + .15, up + .12)], .95, .1, False)]
    ps += [shell([(b - .1, up + 2.95), (b + .75, up + 2.85), (b + .8, up + 3.05), (b - .6, up + 4.3), (b - 1.3, up + 4.45), (.1, up + 4.5)], 1.05, .15)]
    ps.append(shell([(b - .1, up + 2.95), (.1, up + 2.96)], .5, 0, False))
    # the belly: machinery down to a point nobody cleans
    ps += [shell([(a - .7, -7.6), (a + .15, -4.6), (a + .15, -.15), (a, 0)], .72, .45), shell([(a + .3, -.5), (a + .42, -.42), (a + .42, -.12), (a + .3, -.05)], .9, .2, False), shell([(2.4, -10.2), (3.4, -9.6), (a - 1.2, -7.6)], .55, .5)]
    d = np.random.default_rng(4)
    for k in range(8):
        side = []
        for _ in range(7):
            x, y, w, h = d.uniform(-wa + .1, wa - 1.3), d.uniform(-4.4, -1.3), d.uniform(.4, 1.3), d.uniform(.3, 1.3)
            side.append(tone(box(x, y, 0, x + w, y + h, d.uniform(.22, .5), CONCRETE, .03, off=(x * 5, y)), d.uniform(.5, .95), d.uniform(0, .8)))
        for x in (-wa + .2, wa - .3):
            side.append(pipe_run([(x, -4.6, .3), (x, -.1, .3)], .07))
        if k in (0, 3, 7):
            side += [box(-.5, -2.6, .16, .5, -2.45, .25, LAMP)]
        ps += face(side, k, a)
    for _ in range(22):            # cables and rods hang from it
        t, r, l = d.uniform(0, 2 * math.pi), d.uniform(1, 5.2), d.uniform(1, 7)
        x, z = math.sin(t) * r, math.cos(t) * r
        ps.append(pipe_run([(x, -7.5, z), (x + .05, -7.5 - l, z)] if d.random() < .6 else spline([(x, -7.5, z), (x + .8, -8.5 - l * .5, z), (x + 1.8, -7.4, z + .6)], 9), d.uniform(.02, .07), STEEL, 5))
    ps += [paint(box(-.5, -12.0, -.5, .5, -10.0, .5, 0, .08), STEEL), paint(box(-.25, -13.3, -.2, .2, -12, .2, 0, .04), RUST)]
    # the roof: masts, a dish, a hatch, handrail
    r0 = up + 4.45
    for x, z, h in ((-3.1, .4, 6.5), (-1.2, 1.6, 4.2), (-.9, 1.4, 3.1), (.6, -.8, 2.3), (3.2, .6, 2.6), (-2.6, -1.8, 1.8)):
        ps += [pipe_run([(x, r0 - .3, z), (x, r0 + h, z)], .035, STEEL, 5), paint(box(x - .14, r0 - .1, z - .14, x + .14, r0 + .35, z + .14, 0, .02), STEEL)]
    ps += [paint(lathe([(.1, 0), (.55, .18), (.8, .5), (.74, .5), (.5, .24), (0, .1)], 18, axis='z').move(.9, r0 + .8, 1.2), (.30, .34, .35)), tone(box(-1.0, r0 - .1, -.6, .5, r0 + .75, .9, CONCRETE, .06), .9, .3), tone(box(1.4, r0 - .2, -1.6, 2.6, r0 + .45, -.5, CONCRETE, .06), .8, .5)]
    # a balcony to hang your washing on
    ps += [paint(box(-2, -.12, a, 2, 0, a + 1.3, 0, .02), STEEL).turn('y', -math.pi / 4)]
    for h in (.55, 1.05):
        ps.append(pipe_run([(-2, h, a), (-2, h, a + 1.3), (2, h, a + 1.3), (2, h, a)], .03, RAIL, 5).turn('y', -math.pi / 4))
    return [p.move(S['x'], S['low'], S['z']) for p in ps]


def inside(plan):
    """Floors, stairs, a bunk, a desk, shelves, the board with four lamps."""
    S, T, ps = plan['STATION'], plan['STAIRS'], []
    X, Z, lo, hi, a, b = S['x'], S['z'], S['low'], S['high'], S['a'], S['b']
    wood, cloth_, tin = (.26, .15, .08), (.30, .10, .07), (.24, .27, .25)
    f = ring8(a - .1, 0)
    p = paint(skin(np.array([f * (.02, 1, .02), f]), PAINT, False, True, None, False, flip=True), (.16, .15, .135))
    ps.append(p.move(X, lo + .01, Z))
    ps.append(paint(skin(np.array([f * (.02, 1, .02), f]), PAINT, False, True, None, False), (.12, .12, .11)).move(X, hi - .32, Z))
    # the upper floor, with a hole for the stairs
    x1 = T['x0'] + T['steps'] * T['run']
    for q in ((X - b + .2, T['z1'], X + b - .2, Z + b - .2), (x1, T['z0'] - .2, X + b - 1.2, T['z1'])):
        ps.append(paint(box(q[0], hi - .3, q[1], q[2], hi, q[3], 0, .02), (.17, .155, .135)))
    for i in range(T['steps']):
        y, x = lo + (hi - lo) * (i + 1) / T['steps'], T['x0'] + i * T['run']
        ps.append(paint(box(x, y - .07, T['z0'], x + T['run'] + .03, y, T['z1'], 0, .01), (.16, .18, .18)))
    for z in (T['z0'] + .03, T['z1'] - .03):
        ps.append(paint(sweep([(T['x0'] - .2, lo + .1, z), (x1, hi - .1, z)], (.13, .03), 4, square=8, round_=False), STEEL))
    for h in (.5, 1.0):
        ps.append(pipe_run([(T['x0'] - .1, hi + h, T['z1'] + .04), (x1 - .1, hi + h, T['z1'] + .04)], .028, RAIL, 6))
    for x in np.linspace(T['x0'] - .1, x1 - .1, 6):
        ps.append(pipe_run([(x, hi, T['z1'] + .04), (x, hi + 1, T['z1'] + .04)], .024, RAIL, 6))
    # below: bunk, stove, lockers, the hook the wheel hangs on
    k = [paint(box(X + 1.2, lo + .35, Z + 4.0, X + 3.5, lo + .5, Z + 5.0, 0, .03), STEEL), paint(box(X + 1.25, lo + .5, Z + 4.05, X + 3.45, lo + .68, Z + 4.95, 0, .07), cloth_), paint(box(X + 2.9, lo + .66, Z + 4.1, X + 3.4, lo + .8, Z + 4.9, 0, .06), (.45, .43, .36))]
    k += [paint(box(x, lo, Z + 4.05, x + .06, lo + .4, Z + 4.11), STEEL) for x in (X + 1.25, X + 3.4)]
    k += [paint(lathe([(.34, .12), (.36, .2), (.36, .95), (.3, 1.05), (.09, 1.1), (.09, 3.3)], 16, sharp=True).move(X + 4.5, lo, Z + 2.9), (.09, .09, .09)), box(X + 4.2, lo + .4, Z + 2.68, X + 4.24, lo + .62, Z + 2.95, LAMP)]
    k += [paint(box(X - 1.0 + i * .62, lo, Z + 5.2, X - .42 + i * .62, lo + 1.9, Z + 5.7, 0, .02), (.16, .24, .23)) for i in range(3)]
    k += [paint(lathe([(.035, 0), (.035, .3)], 8, axis='z').move(plan['SPARE'][0], plan['SPARE'][1], plan['SPARE'][2] - .32), STEEL)]
    k += [paint(box(plan['SPARE'][0] - .5, plan['SPARE'][1] - .6, plan['SPARE'][2] - .02, plan['SPARE'][0] + .5, plan['SPARE'][1] + .6, plan['SPARE'][2] + .05, 0, .02), wood)]
    k += [paint(box(X + 3.4, lo, Z - 4.6, X + 4.3, lo + .9, Z - 3.6, 0, .03), wood), paint(box(X - 5.0, lo, Z + 2.6, X - 4.2, lo + .8, Z + 3.5, 0, .03), wood)]
    # above: the long desk under the windows, the board, a chair, a lamp, mugs, papers
    L = plan['LEVER']
    for e in (-1, 1):
        k += [paint(box(L[0] - .15, hi, Z + e * 1.3 - .9, L[0] + .85, hi + .82, Z + e * 1.3 + .9, 0, .03), (.15, .20, .20))]
        for i in range(9):
            for j in range(3):
                k.append(paint(lathe([(.028, 0), (.028, .03), (.0, .035)], 7, sharp=True).move(L[0] + .08 + j * .16, hi + .82, Z + e * 1.3 - .7 + i * .17), [(.6, .22, .08), (.45, .45, .38), (.18, .38, .36)][(i * 2 + j) % 3]))
        k.append(box(L[0] + .6, hi + .86, Z + e * 1.3 - .7, L[0] + .7, hi + 1.0, Z + e * 1.3 + .7, LAMP, seed=7))
    k += [paint(box(L[0] - .1, hi, Z - .35, L[0] + .85, hi + .95, Z + .35, 0, .03), (.34, .30, .10)), paint(box(L[0] + .02, hi + .95, Z - .05, L[0] + .62, hi + .97, Z + .05), (.02, .02, .02))]
    G = plan['LOG']
    k += [paint(box(G[0] - 1.1, hi + .72, G[2] - .05, G[0] + 1.1, hi + .78, G[2] + .7, 0, .02), wood)] + [paint(box(G[0] + x, hi, G[2] + z, G[0] + x + .07, hi + .72, G[2] + z + .07), wood) for x in (-1.05, .98) for z in (0, .6)]
    k += [paint(box(G[0] - .28, hi + .78, G[2] + .1, G[0] + .28, hi + .81, G[2] + .46, 0, .01), (.62, .58, .46)), paint(box(G[0] - .32, hi + .775, G[2] + .07, G[0] + .32, hi + .79, G[2] + .49), (.20, .08, .06)), paint(lathe([(.05, 0), (.05, .11), (.043, .11), (.04, .02)], 12).move(G[0] + .6, hi + .78, G[2] + .3), (.5, .48, .4))]
    k += [pipe_run(spline([(G[0] - .8, hi + .78, G[2] + .45), (G[0] - .8, hi + 1.15, G[2] + .4), (G[0] - .62, hi + 1.28, G[2] + .28)], 8), .016, STEEL, 6), paint(lathe([(.13, 0), (.05, .12), (.03, .14)], 14).move(G[0] - .58, hi + 1.17, G[2] + .25), (.16, .24, .18)), box(G[0] - .62, hi + 1.15, G[2] + .21, G[0] - .54, hi + 1.17, G[2] + .29, LAMP)]
    k += [paint(box(G[0] - .25, hi + .42, G[2] - .75, G[0] + .25, hi + .48, G[2] - .3, 0, .02), cloth_), paint(box(G[0] - .25, hi + .48, G[2] - .8, G[0] + .25, hi + 1.0, G[2] - .74, 0, .02), cloth_), paint(lathe([(.03, 0), (.03, .44)], 8).move(G[0], hi, G[2] - .5), STEEL), paint(lathe([(.25, 0), (.25, .04)], 5, sharp=True).move(G[0], hi, G[2] - .5), STEEL)]
    # a board that shows the four gates: lamps 0..3, hung from the ceiling over the desk
    k += [paint(box(L[0] + .5, hi + 2.25, Z - 1.3, L[0] + .62, hi + 2.85, Z + 1.3, 0, .02), (.07, .085, .085))]
    k += [box(L[0] + .46, hi + 2.42, Z - .95 + i * .55, L[0] + .5, hi + 2.68, Z - .95 + i * .55 + .26, LAMP, seed=10 + i) for i in range(4)]
    for x, z, y in ((X, Z + .5, hi + 2.9), (X - 1, Z + 1.5, hi - .33)):
        k += [paint(lathe([(.02, -.5), (.02, 0)], 6).move(x, y, z), STEEL), paint(lathe([(.24, -.62), (.06, -.5)], 14).move(x, y, z), (.12, .17, .15)), box(x - .07, y - .66, z - .07, x + .07, y - .58, z + .07, LAMP)]
    return ps + k


def span(x0, x1, y, z, half, hang=True, seed=1):
    """A footbridge of steel: two girders, grating, rails, cables underneath."""
    d, ps = np.random.default_rng(seed), []
    for e in (-1, 1):
        ps += [paint(box(x0, y - .62, z + e * half - .09, x1, y - .5, z + e * half + .09), STEEL), paint(box(x0, y - .14, z + e * half - .09, x1, y - .02, z + e * half + .09), STEEL), paint(box(x0, y - .5, z + e * half - .02, x1, y - .14, z + e * half + .02), (.055, .07, .078))]
        for h, r in ((1.08, .035), (.72, .02), (.38, .02)):
            ps.append(pipe_run([(x0, y + h, z + e * half), (x1, y + h, z + e * half)], r, (.30, .36, .37) if h > 1 else RAIL, 6))
        n = round((x1 - x0) / 1.9)
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            ps.append(paint(box(x - .03, y - .1, z + e * half - .03, x + .03, y + 1.08, z + e * half + .03), RAIL))
    n = round((x1 - x0) / .34)
    for i in range(n):
        x = x0 + (x1 - x0) * i / n
        ps.append(paint(box(x + .02, y - .06, z - half, x + .28, y, z + half), (.17, .20, .205) if i % 6 else (.28, .33, .34)))
    if hang:
        for _ in range(5):
            x, w, s = d.uniform(x0 + 2, x1 - 5), d.uniform(1.5, 4), d.uniform(.5, 1.6)
            ps.append(pipe_run(spline([(x, y - .55, z + .7), (x + w * .5, y - .6 - s, z + .8), (x + w, y - .55, z + .7)], 11), .025, STEEL, 5))
    return ps


def bridges(plan):
    B, ps = plan['BRIDGE'], []
    y, z = B['y'], B['z']
    ps += span(B['x0'], B['x1'] - .3, y, z, B['half']) + span(B['x2'] + .1, B['x3'], y, z, B['half'], seed=2)
    # the head of the bridge: a pier, steps down, a frame of pipes, an orange light
    ps += [tone(box(-46.6, -60, z - 1.9, -43, -.02, z + 1.9, CONCRETE, .1, off=(3, 1)), .8, .5), tone(box(-43.2, -60, z - 2.1, -38.2, y - .02, z + 2.1, CONCRETE, .12, off=(9, 1)), .85, .6)]
    for i in range(6):
        ps.append(tone(box(-43 + i * .75, y - .1, z - 1.3, -43 + (i + 1) * .75, -.5 * (i + 1), z + 1.3, CONCRETE, .02, off=(i, i)), .85, .1))
    for e in (-1, 1):
        if e > 0:
            ps.append(tone(box(-44.2, -1, z + 1.32, -43, .9, z + 1.88, CONCRETE, .05), .8, .4))
        ps += [pipe_run([(-43, 1.0, z + e * 1.45), (-38.5, -1.9, z + e * 1.45), (-38.4, -1.92, z + e)], .04, RAIL, 6)]
        for x in (-42.6, -38.9):
            ps.append(pipe_run([(x, -3.2, z + e * 1.9), (x, 4.6, z + e * 1.9)], .11, STEEL, 8))
            for h in np.arange(-2.6, 4.4, .42):
                ps.append(pipe_run([(x, h, z + e * 1.9), (x + .5, h, z + e * 1.9)], .02, RAIL, 4))
            ps.append(pipe_run([(x + .5, -3.2, z + e * 1.9), (x + .5, 4.6, z + e * 1.9)], .05, STEEL, 6))
        ps.append(pipe_run([(-42.6, 4.6, z + e * 1.9), (-38.4, 4.6, z + e * 1.9)], .07, STEEL, 6))
    for x in (-42.6, -38.9):
        ps.append(pipe_run([(x, 4.6, z - 1.9), (x, 4.6, z + 1.9)], .11, STEEL, 8))
    ps += [box(-39.0, 3.9, z - .5, -38.8, 4.2, z + .5, LAMP), paint(box(-43.0, -2.9, z - 2.0, -42.6, -.6, z - 1.35, 0, .03), (.55, .17, .06))]
    return ps


def portal(plan):
    """What the water hides: a round gate as tall as a church, and a landing."""
    Q, B = plan['PORTAL'], plan['BRIDGE']
    r, ps = Q['r'], []
    a = np.linspace(0, 2 * math.pi, 49)
    for r0, r1, x0, x1, t in ((r, r + 3.2, -1.5, 5, .9), (r + 3.0, r + 5, .2, 5, .75)):
        rows = [[(x, math.cos(q) * s, math.sin(q) * s) for q in a] for x, s in ((x1, r0), (x0 + .5, r0), (x0, r0 + .5), (x0, r1 - .4), (x0 + .4, r1), (x1, r1))]
        p = skin(rows, CONCRETE, False, False, None, False)
        run = np.repeat([0, x1 - x0, x1 - x0 + .7, x1 - x0 + r1 - r0, x1 - x0 + r1 - r0 + .6, 2 * (x1 - x0) + r1 - r0], 49)
        p.uv = np.stack([np.tile(a * r1, 6), run], 1)
        ps.append(tone(p, t, .4))
    for k in range(24):
        ps += [tone(box(-.35, r + 1.0, -.7, .1, r + 2.6, .7, CONCRETE, .06, off=(k, k)).move(-1.4, 0, 0).turn('x', k * math.pi / 12), .95, .5)]
    ps = [p.turn('y', Q['turn']).move(Q['x'], Q['y'], Q['z']) for p in ps]
    F = plan['FALL']
    lip = lathe([(14, F['top'] - 16), (26, F['top'] - 13), (30, F['top'] - 5), (30, F['top'] - 1), (27, F['top'] - 1), (26, F['top'] - 4)], 40, CONCRETE, sharp=True)
    lip.uv = np.stack([lip.uv[:, 0] * 180, lip.v[:, 1]], 1)
    ps.append(tone(lip, .8, .8).move(F['x'], 0, F['z']))
    for k in range(40):
        ps.append(tone(box(-.6, F['top'] - 12, 24, .6, F['top'] - .4, 31.2, CONCRETE, .2, off=(k, 2)), .8, .6).turn('y', k * math.pi / 20).move(F['x'], 0, F['z']))
    floor = B['y']
    ps.append(tone(box(B['x3'] - .2, floor - 1.5, Q['z'] - 8, B['x3'] + 13, floor, Q['z'] + 8, CONCRETE, .08, off=(1, 1)), 1.0, .2))
    return ps


def wheel():
    """A hand wheel, 0.9 m across, turning round z."""
    red = (.33, .07, .04)
    a = np.linspace(0, 2 * math.pi, 29)
    ps = [paint(sweep(np.stack([np.cos(a) * .44, np.sin(a) * .44, 0 * a], 1), .035, 8, caps=False), red), paint(lathe([(.09, -.06), (.09, .06), (.06, .09)], 12, axis='z', sharp=True), red)]
    for k in range(5):
        t = k * 2 * math.pi / 5
        ps.append(paint(sweep([(0, 0, .02), (math.cos(t) * .24, math.sin(t) * .24, .05), (math.cos(t) * .43, math.sin(t) * .43, 0)], .024, 6), red))
    return ps + [paint(lathe([(.03, 0), (.035, .13), (.02, .15)], 8, axis='z').move(.44, 0, .02), (.12, .1, .08))]


def stand():
    """What a wheel sits on: a box with a spindle, pipes up to the gate, and a lamp (seed 20: set by the game)."""
    ps = [tone(box(-.55, 0, -1.1, .55, .9, .0, CONCRETE, .05), .9, .4), paint(box(-.36, .55, -.9, .36, 1.75, .05, 0, .05), (.13, .19, .19)), paint(lathe([(.16, 0), (.12, .1), (.045, .12), (.045, .34)], 12, axis='z', sharp=True).move(0, 1.2, .05), STEEL)]
    ps += [pipe_run([(-.2, 1.7, -.5), (-.2, 5, -.5)], .09, RUST, 8), pipe_run([(.15, 1.7, -.55), (.15, 5, -.55)], .05, STEEL, 8), box(.16, 1.5, .05, .28, 1.62, .1, LAMP, seed=20), paint(box(-.3, 1.46, .05, .05, 1.66, .07), (.5, .46, .34))]
    return ps


def switch():
    """A breaker with a handle that swings down (`handle`), in a tin box."""
    ps = [paint(box(-.55, .9, -.35, .55, 2.3, 0, 0, .03), (.15, .21, .20)), paint(box(-.4, 1.05, 0, .4, 2.15, .03, 0, .01), (.07, .07, .07)), paint(box(-.3, 1.95, .03, .3, 2.1, .05), (.55, .45, .10)), box(.2, 1.15, .03, .32, 1.27, .08, LAMP, seed=21)]
    ps += [pipe_run([(x, 2.3, -.18), (x, 5.2, -.18)], .05, STEEL, 7) for x in (-.3, 0, .3)]
    return ps, [paint(sweep([(-.17, 0, .03), (-.17, .38, .12), (.17, .38, .12), (.17, 0, .03)], .025, 7), (.10, .1, .1)), paint(sweep([(-.19, .38, .12), (.19, .38, .12)], .045, 8), (.55, .10, .05))]


def lever():
    """The one that turns it off. Pivot at 0, standing up."""
    return [paint(sweep([(0, -.1, 0), (0, .62, 0)], (.03, .05), 4, square=8, round_=False), STEEL), paint(sweep([(0, .6, 0), (0, .9, 0)], .045, 10), (.60, .09, .04)), paint(ball((0, .9, 0), .06, 7), (.60, .09, .04)), paint(lathe([(.12, -.06), (.12, .06)], 14, axis='z', sharp=True), STEEL)]
