"""Houses and steeples of the city, the bell, and the people."""
from gothic import *  # noqa: F401,F403
from sculpt import math, np, A, P, box, skin, sweep, lathe, rough, noise3, ball, spline, flesh
from church import dormer, slope


def house(i, d):
    """One wide, one long, walls one high, the ridge at 2.1. Built at 11 x 13 x 18 m, then shrunk."""
    W, H, L, R = 5.5, 13.0, 9.0, 27.3
    rf = .9
    ps = [box(-W, 0, -L, W, H, L, skip='ud')]
    for s in (-1, 1):
        q = slope(-L - .4, L + .4, s, W + .6, H - .9, R * rf + H * (1 - rf), .02, .5, 1 + i)
        ps.append(q.turn('y', math.pi / 2))
        top = R * rf + H * (1 - rf)
        ps.append(sheet((-W, H, 0), (W, H, 0), (.02, top, 0), (-.02, top, 0)).move(0, 0, L).turn('y', 0 if s > 0 else math.pi))
        for y in np.arange(2.2, H - 1.5, 3.3):
            for x in (-3.3, 0, 3.3):
                w = [sheet((-.5, 0, .05), (.5, 0, .05), (.5, 1.8, .05), (-.5, 1.8, .05), GLASS), box(-.7, -.2, 0, .7, -.05, .22)]
                ps += [p.move(x, y, L).turn('y', 0 if s > 0 else math.pi) for p in w]
            for z in np.arange(-6.6, 7, 3.3):
                w = [sheet((-.5, 0, .05), (.5, 0, .05), (.5, 1.8, .05), (-.5, 1.8, .05), GLASS), box(-.7, -.2, 0, .7, -.05, .22)]
                ps += [p.move(z, y, W).turn('y', s * math.pi / 2) for p in w]
        for z in ((-5, 0, 5), (-3, 4), (-6, -1.5, 3))[i]:
            ps += [p.move(z, H + 1.6, W - 1.1).turn('y', s * math.pi / 2) for p in dormer(1.8, 1.6, 2)]
    for x, z in (((1.5, 4), (-1.2, -6)), ((-1.6, 0),), ((1.2, -3), (1.2, 6.5), (-2, 2)))[i]:
        ps += [box(x - .6, 18, z - .45, x + .6, R - .6, z + .45), box(x - .75, R - 1, z - .6, x + .75, R - .7, z + .6)]
    return [p.scale(1 / 11, 1 / 13, 1 / 18) for p in ps]


def far_house():
    ps = [box(-.5, 0, -.5, .5, 1, .5, skip='ud')]
    for s in (-1, 1):
        a = sheet((.56, .9, .52), (.56, .9, -.52), (0, 1.98, -.52), (0, 1.98, .52), ROOF)
        g = sheet((-.5, 1, .5), (.5, 1, .5), (.001, 1.95, .5), (-.001, 1.95, .5))
        ps += [a, g] if s > 0 else [a.turn('y', math.pi), g.turn('y', math.pi)]
    return ps


def steeple(rich):
    ps = [box(-3, 0, -3, 3, 27, 3, skip='d', ch=.1 if rich else 0), box(-3.45, 26.2, -3.45, 3.45, 27.6, 3.45, ch=.15 if rich else 0)]
    if rich:
        for k in range(4):
            side = [p.move(0, 15.5, 3) for p in window(2.4, 9, 2, .35)] + [p.move(0, 4, 3) for p in window(1.6, 8, 1, .3, False)]
            side += [box(-3.2, y, 3, 3.2, y + .4, 3.35) for y in (13.5, 2)] + gablet(0, 27.5, 3.0, 4.6, 5, 0, .25, 5)
            for x in (-2.7, 2.7):
                side += [box(x - .5, 0, 3, x + .5, 24, 3.7), sheet((x - .5, 24, 3.7), (x + .5, 24, 3.7), (x + .5, 25.4, 3.05), (x - .5, 25.4, 3.05))]
            ps += turned(side, k)
            a = k * math.pi / 2 + math.pi / 4
            ps += pinnacle(math.sin(a) * 4.1, 27.5, math.cos(a) * 4.1, .55, 2, 5, 5)
        ps += pyramid(0, 27.5, 0, 2.95, 34, 8, 13, ribs=True)
    else:
        ps += [skin([np.stack([np.sin(a) * r, np.full(8, y), np.cos(a) * r], 1) for r, y in ((2.95, 27.5), (.05, 61.5))], STONE, False, True, None, False) for a in [np.arange(8) / 8 * 2 * math.pi]]
        for x in (-2.9, 2.9):
            for z in (-2.9, 2.9):
                ps.append(skin([np.stack([x + np.sin(a) * r, np.full(4, y), z + np.cos(a) * r], 1) for r, y in ((.7, 27.5), (.02, 35))], STONE, False, True, None, False) if (a := np.arange(4) / 4 * 2 * math.pi) is not None else None)
    return ps


def bell():
    """For a bell of radius 1 at the lip; hangs from y = 0."""
    out = [(1.02, -2.9), (1.03, -2.84), (.97, -2.70), (.93, -2.66), (.93, -2.60), (.86, -2.45), (.76, -2.15), (.68, -1.8), (.655, -1.74), (.655, -1.68), (.63, -1.62), (.58, -1.25), (.565, -1.19), (.565, -1.13), (.54, -1.08), (.50, -.92), (.38, -.80), (.1, -.75), (0, -.75)]
    ins = [(0, -.9), (.36, -.95), (.46, -1.2), (.6, -2.0), (.78, -2.5), (.93, -2.88), (1.02, -2.9)]
    ps = [lathe(out, 40, BRONZE), lathe(ins, 40, BRONZE)]
    ps[1].f = [q[::-1] for q in ps[1].f]
    ps += [lathe([(.045, -2.5), (.05, -.9)], 8, BRONZE), ball((0, -2.75, 0), (.17, .22, .17), 8, BRONZE), lathe([(.06, -3.15), (.05, -2.9)], 8, BRONZE)]
    for k in range(4):      # the crown it hangs by
        a = k * math.pi / 2 + .4
        d = A(math.sin(a), 0, math.cos(a))
        ps.append(sweep([d * .1 - UP * .78, d * .3 - UP * .62, d * .28 - UP * .42, d * .08 - UP * .36], .055, 6, BRONZE, 9))
    ps += [box(-1.05, -.42, -.2, 1.05, .08, .2, WOOD, ch=.05), box(-.75, .08, -.16, .75, .26, .16, WOOD, ch=.05)]
    for x in (-.55, -.2, .2, .55):
        ps.append(box(x - .035, -.46, -.23, x + .035, .29, .23, BRONZE, ch=.01))
    for s in (-1, 1):
        ps.append(lathe([(.07, 0), (.07, .3)], 10, BRONZE, 'x', at=(s * 1.05 - (.3 if s < 0 else 0), -.12, 0)))
    return ps


def cloth(rows, sides=40, folds=7, seed=0, blow=0.0, kind=COAT):
    """A cloak: rows of (height, half width, half depth, shift back, depth of folds). Red: how freely it hangs."""
    rows = spline(rows, 26)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    out, free = [], []
    top, low = rows[0][0], rows[-1][0]
    for y, w, d, back, deep in rows:
        t = (top - y) / (top - low)
        f = 1 + deep * (np.sin(a * folds + 1.3 * np.sin(a * 2 + seed) + seed) * .6 + np.sin(a * (folds * 2 - 3) + seed * 2 + t * 2) * .4)
        hem = .05 * np.sin(a * 3 + seed) * t ** 6
        out.append(np.stack([np.sin(a) * w * f + blow * t ** 2.2 * .5, np.full(sides, y) + hem, np.cos(a) * d * f + back + blow * t ** 2.4], 1))
        free.append(np.full(sides + 1, max(0., t - .22) ** 1.5))
    p = skin(out, kind, False, True, flip=True)
    return p.paint(np.stack([np.concatenate(free)] * 3, 1))


def still(ps):
    for p in ps:
        p.paint((0., 0., 0.))
    return ps


def man():
    """Hat, collar, a long cloak in the wind. He looks along -z; the ground is y = 0."""
    cloak = [cloth([(1.60, .085, .085, .015, 0), (1.545, .15, .12, .02, .01), (1.47, .235, .15, .03, .03), (1.30, .265, .185, .04, .05), (1.0, .27, .22, .06, .09), (.6, .31, .28, .09, .13), (.24, .37, .34, .13, .16)], seed=1, blow=.13)]
    cape = cloth([(1.585, .10, .10, .02, 0), (1.53, .185, .14, .02, .02), (1.42, .27, .185, .035, .05), (1.22, .31, .225, .05, .08), (1.04, .325, .24, .065, .10)], folds=6, seed=4)
    cape.paint(cape.col[:, :3] * .35)
    cloak += [cape] + still([lathe([(.10, 1.53), (.125, 1.6), (.135, 1.70), (.128, 1.715), (.11, 1.66), (.09, 1.55)], 18, COAT, at=(0, 0, .015)), ball((0, 1.5, .0), (.1, .09, .09), 8, COAT)])
    skull = [ball((0, 1.735, -.005), (.078, .108, .092), 12, COAT), ball((0, 1.72, -.095), (.014, .024, .02), 5, COAT), ball((0, 1.665, -.05), (.045, .035, .045), 7, COAT)]
    hat = [lathe([(.10, 1.785), (.205, 1.772), (.222, 1.786), (.215, 1.797), (.118, 1.802), (.113, 1.86), (.108, 1.925), (.092, 1.945), (.04, 1.93), (0, 1.932)], 26, COAT)]
    b = hat[0].v
    b[:, 1] += np.where(np.hypot(b[:, 0], b[:, 2]) > .15, (b[:, 0] / .22) ** 2 * .03 - .014 * (b[:, 2] < 0), 0)
    hat.append(lathe([(.121, 1.803), (.1205, 1.828)], 26, COAT))
    leg = [sweep([(0, .06, 0), (0, -.34, -.015), (0, -.44, -.005), (0, -.82, .012)], [.088, .066, .062, .045], 10, COAT, 12), sweep([(0, -.52, .0), (0, -.80, .012), (0, -.86, 0)], [.062, .056, .05], 10, COAT), sweep([(0, -.85, .05), (0, -.845, -.05), (0, -.868, -.16), (0, -.878, -.215)], [(.046, .045), (.05, .05), (.046, .034), (.026, .016)], 10, COAT)]
    return cloak, still(skull + hat), still(leg)


def monk():
    """The ones who come out to listen: a hood and a cloak to the ground. Cheap, there are many."""
    c = cloth([(1.47, .10, .1, .01, 0), (1.38, .2, .145, .02, .02), (1.1, .25, .19, .05, .06), (.6, .29, .25, .09, .12), (.03, .38, .36, .17, .15)], 22, 5, 2, .2)
    c.v, c.f = c.v, c.f
    hood = ball((0, 1.59, .015), (.115, .165, .135), 8, COAT)
    hood.v[:, 2] += np.where(hood.v[:, 1] > 1.6, (hood.v[:, 1] - 1.6) * .45, 0)
    return [c] + still([hood, ball((0, 1.575, -.07), (.06, .08, .05), 5, COAT)])
