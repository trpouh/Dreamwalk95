"""Concrete and what people left: the block, the piers, the ruin, the cabin with its desk, the receiver in your hand."""
from sculpt import *  # noqa: F401,F403
from sculpt import math, np, A, P, box, lathe, skin, rough, ball, sweep
from steel import CONCRETE, STEEL, PANEL, LAMP, DECKING, DARK, RADIO, GAUGE, EARTH, sticks, rails, sloped, grate


def slab(b, t=.9, rust=.2, off=(0, 0), ch=.07):
    return box(*b, CONCRETE, ch, (t, rust, 1), off=off)


def lean(x0, z0, x1, z1, w0, w1, h, t=.9, kind=CONCRETE):
    """A pier whose front comes forward at the foot: from x0 - w0 (foot) and x0 - w1 (head) back to x1."""
    v = [(x0 - w0, 0, z0), (x1, 0, z0), (x1, 0, z1), (x0 - w0, 0, z1), (x0 - w1, h, z0), (x1, h, z0), (x1, h, z1), (x0 - w1, h, z1)]
    V, F, T = [], [], []
    for q, ax in (((3, 2, 6, 7), 0), ((1, 0, 4, 5), 0), ((0, 3, 7, 4), 2), ((2, 1, 5, 6), 2), ((7, 6, 5, 4), 1)):
        k = len(V)
        V += [v[i] for i in q]
        T += [(v[i][ax if ax != 1 else 0], v[i][1] if ax != 1 else v[i][2]) for i in q]
        F.append((k, k + 1, k + 2, k + 3))
    return P(V, F, kind, T, (t, .25, 1), False)


def split(b, d, size=5.5, **k):
    """A wall as the plates it was cast in, each a little different."""
    x0, y0, z0, x1, y1, z1 = b
    along = 0 if x1 - x0 > z1 - z0 else 2
    lo, hi = b[along], b[along + 3]
    n = max(1, round((hi - lo) / size))
    out = []
    for i in range(n):
        q = list(b)
        q[along], q[along + 3] = lo + (hi - lo) * i / n + .012, lo + (hi - lo) * (i + 1) / n - .012
        out.append(slab(q, d.uniform(.72, 1.1), d.uniform(0, .6), (d.uniform(0, 9), d.uniform(0, 9)), **k))
    return out


def block(plan):
    d = np.random.default_rng(2)
    O, roof, out = plan['OUTER'], plan['ROOF'], []
    for b in plan['BLOCK']:
        out.append(slab(b, .85, .3))
    # plates on its faces, taller and shallower ones, with a ledge between
    for x in np.arange(-3, 27, 5):
        for y0, y1 in ((0, 6.2), (6.35, 10.9)):
            k = d.uniform(.05, .28)
            out.append(slab((x + .05, y0, -.1, x + 4.95, y1, k), d.uniform(.7, 1.15), d.uniform(0, .7), (x, y0 * 3)))
    for z in np.arange(-19, 0, 4.75):
        for y0, y1 in ((0, 6.2), (6.35, 10.9)):
            k = d.uniform(.05, .4)
            out.append(slab((-3 - k, y0, z + .05, -2.9, y1, z + 4.7), d.uniform(.7, 1.15), d.uniform(0, .7), (z, y0 * 3)))
            out.append(slab((26.9, y0, z + .05, 27 + k, y1, z + 4.7), d.uniform(.7, 1.1), d.uniform(0, .7), (z, y0 * 3)))
    out += [lean(-2.9, -19.4, 0, -17.2, 2.6, .2, 10.6, .95), lean(-1, -30.9, 2, -28.6, 2.2, .1, 10.4, .8), lean(-3, -1.9, 0, .05, 1.7, .2, 10.9, .9)]
    out += [slab((-1.3, 6.5, -28.4, -.9, 7.2, -19.1), 1.1, .5), slab((-1.25, 8.6, -28.4, -.95, 10.7, -24), .8, .6), slab((-1.35, 7.6, -23.6, -.95, 10.9, -19.3), 1, .2)]
    # rim of the roof and what stands on it, out of the way
    for b in ((-3, roof, -.35, 23, roof + .14, 0), (25.3, roof, -.35, 27, roof + .14, 0), (-3, roof, -19, -2.65, roof + .14, 0), (26.65, roof, -19, 27, roof + .14, 0), (24.65, roof, -31, 25, roof + .14, -19), (-1, roof, -31, 25, roof + .14, -30.65)):
        out.append(slab(b, 1, .2, ch=.03))
    out += [slab((22.5, roof, -16, 25.5, roof + 2.3, -12.5), .9, .4), slab((23, roof, -9, 24.6, roof + 1.2, -6.5), .8, .7), slab((18, roof, -28, 21, roof + .9, -26.4), .75, .5)]
    s = [(24.5, roof, -14, 24.6, roof + 6, -14, .05), (23.3, roof, -13, 23.3, roof + 4, -13, .04), (26.4, roof, -3, 26.4, roof + 3.4, -3, .05), (26.4, roof + 3, -3.8, 26.4, roof + 3, -2.2, .04)]
    for z in (-3.6, -2.4):
        out.append(box(25.9, roof + 2.8, z - .3, 26.9, roof + 3.5, z + .3, PANEL, .05, (.18, .18, .17)))
    # the steps up its end
    for i, b in enumerate(plan['STEPS']['outer']):
        out.append(box(*b, CONCRETE, .03, (d.uniform(.8, 1), .3, 1)) if i == O['n'] else grate((b[0], b[4] - .07, b[2], b[3], b[4], b[5]), .5))
    e = O['x'] + O['n'] * O['run']
    s += sloped(O['x'], 0, e, roof, O['z1']) + sloped(O['x'], 0, e, roof, .42)
    for x in np.arange(O['x'] + 3, e, 3.2):
        y = (x - O['x']) / O['run'] * O['rise']
        s += [(x, 0, 1.7, x, y - .1, 1.7, .07), (x, y - .2, .1, x, y - .2, 1.8, .06)]
    out.append(sticks(s, seed=4))
    return out


def pier(wall):
    """Under one bay; origin: its middle, on the ground."""
    d = np.random.default_rng(3 + wall)
    out, top = [], 7.75
    for z in (-9, 9):
        out += [lean(0, z - 1.5, 25, z + 1.5, 2.3, .25, 5.4, d.uniform(.8, 1)), lean(-.1, z - 1.15, 0, z + 1.15, 2.5, .35, 7.2, d.uniform(.85, 1.1))]
    out += [slab((0, 5.4, -15.5, 25, top, 15.5), .8, .4)]
    for z in np.arange(-15.5, 15.4, 5.1667):
        k = d.uniform(.04, .3)
        out.append(slab((-k, 5.5 + d.uniform(0, .25), z + .05, .1, top - d.uniform(0, .2), z + 5.1), d.uniform(.7, 1.15), d.uniform(0, .7), (z, 1)))
    if wall:
        out += split((.9, 0, -7.5, 1.5, 5.4, 7.5), d) + split((1.1, 0, 10.5, 1.6, 5.4, 15.5), d)
    else:
        out += split((.9, 0, 10.6, 1.4, 4.2, 15.5), d)
    return out


def ruin(plan):
    R, d = plan['RUIN'], np.random.default_rng(6)
    out = []
    for i, b in enumerate(plan['RUINS'][:-1]):
        out += split(b, d, 3.4) if max(b[3] - b[0], b[5] - b[2]) > 4 and b[4] - b[1] > 2 else [slab(b, .85, .4)]
    x0, y0, z0, x1, y1, z1 = plan['RUINS'][-1]
    # a roof of slabs; two have come down at one corner
    for i, x in enumerate(np.linspace(x0, x1, 8)[:-1]):
        if i != 1:
            out.append(slab((x + .02, y0, z0, x + (x1 - x0) / 7 - .02, y1 + (i == 4) * .12, z1), d.uniform(.75, 1.05), .3, (i * 3, 0)))
    w = (x1 - x0) / 7
    out.append(slab((0, 0, 0, w, .4, 5.4), .9, .4).turn('x', .62).move(x0 + w, .1, z0 + 5.0))
    # earth banked against its side, and a hump further on
    def bank(cx, cz, rx, rz, h, seed):
        t, a = np.linspace(0, 1, 14), np.linspace(0, 2 * math.pi, 40, endpoint=False)
        rows = [np.stack([cx + np.cos(a) * rx * max(k, .01), np.full(40, h * (1 - k ** 2) ** 1.4 - .15), cz - np.sin(a) * rz * max(k, .01)], 1) for k in t[::-1]]
        return rough(skin(rows, EARTH, False, True), .28, .5, seed)
    out += [bank(-47.5, -61, 8.5, 5, 2.4, 2), bank(-82, -66, 11, 6, 2.2, 4)]
    out += [slab((-86, 0, -74, -76, 2.6, -66), .7, .5), slab((-70.5, y1, -62, -67.5, y1 + .8, -58.5), .8, .5)]
    # a table, a crate, a dead set
    out += [box(-60.5, .75, -62.2, -58.3, .83, -60.9, PANEL, .01, (.16, .13, .10)), box(-60.2, .83, -61.9, -59.2, 1.35, -61.2, RADIO, .03, (.17, .19, .17)), box(-72.6, 0, -63, -71.4, .8, -61.8, PANEL, .03, (.20, .16, .11))]
    out.append(sticks([(x, 0, z, x, .75, z, .03) for x in (-60.4, -58.4) for z in (-62.1, -61)] + [(-59.5, 1.3, -61.5, -59.1, 2.9, -61.2, .012)] + [(-66 + i * .9, y1, -60 + i % 2, -66 + i * .9 + .1, y1 + 1 + i % 3, -60, .02) for i in range(4)]))
    return out


def rubble(seed):
    d = np.random.default_rng(seed)
    a = d.uniform(.4, .9, 3) * (1, .6, 1)
    p = ball((0, .12, 0), a, 7, CONCRETE, col=(.8, .2, 1))
    p.v = p.v + np.round(p.v * 2.2 + d.normal(0, .25, p.v.shape)) * .07
    p.round = False
    p.uv = p.v[:, [0, 2]] + p.v[:, 1:2]
    return [p]


def stump(seed):
    """What is left of a fence post or a pipe, and the bent iron in it."""
    d = np.random.default_rng(seed)
    h = d.uniform(.7, 1.9)
    p = box(-.22, -.3, -.18, .22, h, .18, CONCRETE, .05, (.6, .3, 1)).turn('z', d.normal(0, .16)).turn('x', d.normal(0, .1))
    s = [(d.uniform(-.1, .1), h - .1, d.uniform(-.1, .1), d.uniform(-.6, .6), h + d.uniform(.2, .8), d.uniform(-.4, .4), .014) for _ in range(4)]
    return [p, sticks(s)]


def cabin(plan):
    C, D, d = plan['CABIN'], plan['DECK'], np.random.default_rng(11)
    x0, x1, z0, z1, top, w = C['x0'], C['x1'], C['z0'], C['z1'], C['top'], .22
    paint = lambda: (d.uniform(.26, .34), d.uniform(.30, .36), d.uniform(.29, .33))  # noqa: E731
    out = [box(x0, D - .45, z0, x1, D, z1, DECKING, .03, (.34, .33, .30))]

    def wall(ax, at, a, b, holes, face):
        """A wall along x (ax 0) or z (ax 2) with openings (from, to, low, high); face: which way is outside."""
        cuts = sorted({a, b, *[q for h in holes for q in h[:2]], *np.arange(a, b, 1.9)})
        cuts = [q for i, q in enumerate(cuts) if i == 0 or q - cuts[i - 1] > .05]
        for p, q in zip(cuts, cuts[1:]):
            h = next((h for h in holes if h[0] - .03 <= p and q <= h[1] + .03), None)
            for lo, hi in ([(D, top)] if not h else [(D, h[2]), (h[3], top)]):
                if hi - lo < .05:
                    continue
                e = d.uniform(0, .05)
                o = (at - w * (face < 0) - e * (face < 0), at + w * (face > 0) + e * (face > 0))
                out.append(box(p, lo, o[0], q, hi, o[1], PANEL, .015, paint(), off=(d.uniform(0, 9), 0)) if ax == 0 else box(o[0], lo, p, o[1], hi, q, PANEL, .015, paint(), off=(d.uniform(0, 9), 0)))
    lo, hi = D + 1.05, D + 3.1
    west = [(-13.9, -11.6, lo, hi + .4), (-10.9, -9.1, lo, hi + .4), (-8.4, -6.1, lo, hi + .4)]
    wall(2, x0, z0, z1, west, -1)
    wall(0, z0, x0, x1, [(-12.5, -9.4, lo, hi), (-8.6, -5.5, lo, hi), (-4.7, -1.6, lo, hi), (*C['door'], D, D + 2.3)], -1)
    wall(0, z1, x0, x1, [(-12.6, -11.6, lo + .4, hi - .3), (-2.4, -1.5, lo + .4, hi - .3), (2.2, 2.9, lo + .4, hi - .3), (11, 11.9, lo + .4, hi - .3)], 1)
    wall(2, x1, z0, z1, [], 1)
    wall(2, C['wall'], z0 + .05, z1 - .05, [], 1)
    # the roof sags to one end; gutters, ribs
    out += [box(x0 - .5, top, z0 - .4, x1 + .3, top + .35, z1 + .5, PANEL, .05, (.15, .16, .16)), box(x0 + 4, top + .3, z0 + 1, x1 - 2, top + 1.2, z1 - 1, PANEL, .1, (.13, .14, .14))]
    for x in np.arange(x0 + .2, x1, 3.8):
        out.append(box(x - .09, D - .4, z1 + .2, x + .09, top, z1 + .36, PANEL, .02, (.17, .18, .17)))
    # a narrow ledge with a rail round the front, for whoever once cleaned the windows
    out += [grate((x0 - 1.1, D - .25, z1, x1, D - .05, z1 + 1.1), .4), grate((x0 - 1.1, D - .25, z0, x0, D - .05, z1), .4)]
    s = rails(plan, [(x0 - 1.1, z1 + 1.1, x1, z1 + 1.1, D - .05), (x0 - 1.1, z0, x0 - 1.1, z1 + 1.1, D - .05)], bent=.05)
    s += [(x, top + .3, z0 + 2, x + .1, top + h, z0 + 2, .04) for x, h in ((-10, 5), (-8.5, 3), (2, 6.5), (13, 4), (17, 7))]
    for z in (-13.5, -11.2, -10.7, -8.8, -8.2, -6.4):
        s.append((x0 - .05, lo, z, x0 - .05, hi + .4, z, .03))
    out.append(sticks(s, seed=12))
    # inside: cabinets along the south wall, a lamp, a chair pushed back
    for i, x in enumerate(np.arange(-7.5, 1.5, 1.15)):
        q = d.uniform(.75, 1.05)
        out += [box(x, D, z1 - 1.1, x + 1.08, D + 2.1, z1 - .1, RADIO, .03, (.17 * q, .20 * q, .19 * q))]
        out += [box(x + .15 + .28 * (k % 3), D + 1.7 - .22 * (k // 3), z1 - 1.14, x + .32 + .28 * (k % 3), D + 1.82 - .22 * (k // 3), z1 - 1.08, DARK, .01) for k in range(9) if d.random() < .8]
    out += [box(4, D, z1 - 1.3, 7.6, D + .8, z1 - .1, PANEL, .03, (.16, .14, .11)), box(6.2, D, -14.6, 8.8, D + 1.9, -14, PANEL, .03, (.16, .18, .17))]
    out += [lathe([(.02, .9), (.03, .1), (.22, 0), (.24, -.04)], 14, PANEL, col=(.2, .2, .18)).move(-10.9, D + 3.5, -10), lathe([(.16, 0), (.12, -.05)], 12, LAMP, seed=2).move(-10.9, D + 3.46, -10)]
    c = [(-10.7, D, z, -10.7, D + .95, z, .02) for z in (-10.6, -10)] + [(-11.2, D, z, -11.2, D + .46, z, .02) for z in (-10.6, -10)]
    out += [box(-11.25, D + .44, -10.65, -10.65, D + .5, -9.95, PANEL, .02, (.20, .13, .09)), box(-10.73, D + .7, -10.62, -10.66, D + .98, -9.98, PANEL, .02, (.20, .13, .09)), sticks(c)]
    return out


def desk(plan):
    x0, y0, z0, x1, y1, z1 = plan['DESK']
    out = [box(x0, y1 - .07, z0, x1, y1, z1, PANEL, .01, (.21, .17, .12)), box(x0, y0, z0 + .05, x1 - .1, y1 - .07, z0 + .9, RADIO, .02, (.15, .18, .17)), box(x0, y0, z1 - .9, x1 - .1, y1 - .07, z1 - .05, RADIO, .02, (.15, .18, .17))]
    # the transmitter: a sloping front with four reels, a gauge and a key
    m = box(-.3, 0, -1.25, .2, .62, 1.25, RADIO, .03, (.20, .23, .21)).turn('z', .22).move(x0 + .45, y1 - .02, -10)
    out.append(m)
    # dials, switches and a grille between and beside the reels
    for z in np.arange(-1.1, 1.11, .2):
        out.append(lathe([(.022, 0), (.022, .03), (.016, .035), (0, .035)], 10, RADIO, 'x', (.06, .06, .06), sharp=True).move(.2, .07, z).turn('z', .22).move(x0 + .45, y1 - .02, -10))
    for z in (-.585, 0, .585):
        out.append(box(.19, .12, z - .035, .215, .5, z + .035, DARK, .004).turn('z', .22).move(x0 + .45, y1 - .02, -10))
    out += [box(x1 - .42, y1, -10.16, x1 - .14, y1 + .05, -9.84, RADIO, .01, (.10, .10, .10)), lathe([(.05, .05), (.05, .1), (.02, .12)], 12, PANEL, col=(.5, .12, .06)).move(x1 - .24, y1, -10)]
    out += [box(x0 + .1, y1, z1 - .7, x0 + .5, y1 + .04, z1 - .3, PANEL, .005, (.5, .48, .42))]
    return out


def reel():
    """Lies in the plane y, z; origin in its middle; looks to +x."""
    out = [lathe([(.235, -.012), (.235, .0)], 28, RADIO, 'x', (.34, .35, .34), sharp=True), lathe([(.17, 0), (.17, .035), (.05, .036), (.05, .05), (0, .05)], 24, PANEL, 'x', (.16, .10, .07), sharp=True)]
    for k in range(3):
        out.append(box(.03, .07, -.03, .045, .225, .03, RADIO, .005, (.5, .5, .48)).turn('x', k * 2 * math.pi / 3))
    out.append(lathe([(.0, .05), (.022, .05), (.022, .07), (0, .07)], 8, LAMP, 'x', seed=10))
    return out


def radio():
    """Held before you; origin in its middle, the front towards +z, about 20 cm wide."""
    c = (.145, .165, .15)
    out = [box(-.10, -.065, -.035, .10, .065, .03, RADIO, .012, c), box(-.092, -.057, .028, .092, .057, .034, RADIO, .004, (.10, .115, .105))]
    out += [box(-.078, -.012, .032, .03, .048, .0365, GAUGE, 0), lathe([(.022, .034), (.022, .046), (.018, .05), (0, .05)], 18, RADIO, 'z', (.07, .07, .07), sharp=True).move(.062, -.022, 0), lathe([(.013, .034), (.013, .042), (0, .043)], 12, RADIO, 'z', (.07, .07, .07), sharp=True).move(.062, -.052, 0)]
    out.append(lathe([(.0095, .034), (.0095, .038), (.006, .042), (0, .0425)], 14, LAMP, 'z', seed=4).move(.062, .032, 0))
    for i in range(6):                              # the grille of its speaker
        out.append(box(-.074 + i * .018, -.05, .033, -.064 + i * .018, -.022, .0355, DARK, .001))
    # handle, aerial, and a strap with a hole worn into it
    out += [sweep([(-.085, .062, 0), (-.08, .088, 0), (.03, .09, 0), (.036, .062, 0)], .006, 8, RADIO, 18, (.08, .08, .08)), sweep([(.085, .06, -.015), (.088, .17, -.018), (.094, .46, -.03)], [.0038, .003, .0016], 8, PANEL, 12, (.5, .5, .48)), ball((.094, .463, -.03), .005, 8, PANEL, col=(.5, .5, .48))]
    return out


def needle():
    """Origin at its pivot; points up."""
    return [P([(-.0012, 0, 0), (.0012, 0, 0), (.0005, .047, 0), (-.0005, .047, 0)], [(0, 1, 2, 3)], LAMP, None, (1, 1, 1), False, 5)]


def hand():
    """A glove under the set: fingers in front, sleeve going down and back."""
    f = flesh([ball((0, -.085, -.01), (.05, .036, .045), 12), *[sweep([(x, -.10, -.03), (x, -.085, .022), (x * .96, -.055, .044), (x * .94, -.04, .042)], [.014, .0135, .012, .009], 9, n=14) for x in (-.042, -.016, .010, .035)],
               sweep([(0, -.09, -.02), (.03, -.16, .03), (.07, -.27, .12)], [.034, .042, .055], 12, n=12)], .0035, 5, PANEL, (.11, .10, .09))
    return [f]


from sculpt import flesh  # noqa: E402
