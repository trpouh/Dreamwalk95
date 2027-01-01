"""Towers, spires, ridges on arches and roofs, and the court."""
from gothic import *  # noqa: F401,F403
from sculpt import math, np, A, P, box, skin, sweep, lathe, rough, noise3, ball, spline
import gothic as G


def spire(r=4.9, h=40.0):
    """An eight-sided spire: ribs, leaves, bands, little windows in gables."""
    a = np.arange(8) / 8 * 2 * math.pi + math.pi / 8
    ring = lambda t: r * (1 - t) ** .93 + .06
    rows = [np.stack([np.sin(a) * ring(t), np.full(8, h * t), np.cos(a) * ring(t)], 1) for t in np.linspace(0, 1, 13)]
    ps = [skin(rows, STONE, False, True, None, False)]
    for e in a:
        d = A(math.sin(e), 0, math.cos(e))
        ps.append(sweep([UP * h * t + d * ring(t) for t in np.linspace(0, 1, 9)], np.linspace(.2, .07, 9), 5, caps=False))
        n = 22
        for i in range(n):
            t = (i + .7) / n * .97
            ps.append(crocket(UP * h * t + d * (ring(t) + .1), d, .46 * (1.05 - .62 * t)))
    for t in (.17, .36, .55, .73):
        q = ring(t)
        ps.append(lathe([(q + .02, -.34), (q + .28, -.18), (q + .28, .05), (q - .05, .3)], 8, sharp=True).turn('y', math.pi / 8).move(0, h * t, 0))
    # lucarnes, and slits that let the wind through
    for t, w, off in ((.01, 2.5, 0), (.19, 1.5, 1), (.38, 1.05, 0), (.57, .7, 1)):
        q = ring(t) * math.cos(math.pi / 8)
        for k in range(4):
            b = k * math.pi / 2 + off * math.pi / 4
            hh = w * 1.9
            one = [box(-w * .5, 0, -w * .9, w * .5, hh, .12, ch=.05)]
            one += [p.move(0, .15, .12) for p in window(w * .5, hh * .9, 1, .2, False)]
            one += [p.move(0, hh, .1) for p in gablet(0, 0, 0, w * 1.15, w * 1.5, 0, .16, 4)]
            one += [sheet((-w * .55, 0, -w * 1.2), (-w * .55, 0, .1), (0, w * 1.45, .1), (0, w * 1.45, -w * 1.2)).move(0, hh, 0), sheet((w * .55, 0, .1), (w * .55, 0, -w * 1.2), (0, w * 1.45, -w * 1.2), (0, w * 1.45, .1)).move(0, hh, 0)]
            ps += [p.move(0, h * t, q - .1).turn('y', b) for p in one]
    for t in (.28, .46, .65):
        q = ring(t) * math.cos(math.pi / 8)
        for k in range(8):
            line = ogive(.9 * (1 - t), 2.6 * (1 - t) + .5, 4)
            s = skin([line * (1, 0, 1), line], GLASS, False, False, None, False).turn('x', -.115).move(0, h * t, q + .03)
            ps.append(s.turn('y', k * math.pi / 4))
    return ps + finial(0, h * .985, 0, 1.25)


def belfry():
    """Where a bell hangs: four legs, arches, gables, corner pinnacles."""
    ps = []
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * 4.9, sz * 4.9
            ps.append(box(x - 1.0, 0, z - 1.0, x + 1.0, 11, z + 1.0, ch=.12))
            for y0, y1, g in ((0, .55, 1.28), (.55, .8, 1.16), (4.7, 4.95, 1.12), (8.9, 9.3, 1.2)):
                ps.append(box(x - g, y0, z - g, x + g, y1, z + g, ch=.1))
            # slender shafts on the corners and the inner faces
            for ox, oz in ((-1, -1), (1, -1), (-1, 1), (1, 1), (-sx * 1.06, 0), (0, -sz * 1.06)):
                ps.append(lathe([(.17, 0), (.17, .5), (.12, .62), (.12, 8.2), (.22, 8.55), (.22, 8.8)], 8, at=(x + ox * .98, .4, z + oz * .98)))
            # niches outside, each with a gable, one with a saint
            for k, (ox, oz) in {0: (0, 1), 1: (1, 0), 2: (0, -1), 3: (-1, 0)}.items():
                if ox != sx and oz != sz:
                    continue
                n = [p for p in gablet(0, 3.1, .12, 1.25, 1.5, 0, .14, 3)] + [rib(ogive(.95, 2.3, 5, True, 0, .9, .1), .07, .12), box(-.5, .75, 0, .5, .95, .35, ch=.05)]
                n += [lathe([(.24, .95), (.2, 1.5), (.25, 2.05), (.1, 2.25), (.13, 2.4), (.11, 2.58), (0, 2.66)], 8, at=(0, 0, .12)).scale(1, 1, .8)]
                n += [p.move(0, 5.2, .0) for p in window(.8, 3.2, 1, .2, False)]
                ps += [p.move(0, 0, 1.0).turn('y', k * math.pi / 2).move(x, 0, z) for p in n]
            ps += pinnacle(x + sx * .45, 11, z + sz * .45, 1.0, 3.4, 8.2, 9, True)
            # a beast to spit the rain out
            d = A(sx, 0, sz) / math.sqrt(2)
            ps.append(sweep([A(x, 10.7, z) + d * 1.1, A(x, 10.9, z) + d * 2.0, A(x, 11.15, z) + d * 2.9, A(x, 11.1, z) + d * 3.4], [.3, .26, .2, .08], 6))
            ps += [crocket(A(x, 11.0, z) + d * 2.6 + UP * .1, d, .28), crocket(A(x, 10.9, z) + d * 1.7 + UP * .1, d, .34)]
    for k in range(4):
        side = [rib(ogive(7.7, 9.5, 9, False), .26, .72), rib(ogive(7.1, 9.0, 9, False), .12, .5, 6), rib(ogive(8.3, 10.0, 9, False), .12, .9)]
        top = lambda x: 16.6 - abs(x) * 1.62
        side += [above(8.0, 9.7, top, .62, 9), above(8.0, 9.7, top, -.62, 9, back=True)]
        for s in (-1, 1):
            side.append(sweep([(s * 4.6, 9.15, 0), (0, 16.75, 0)], (.17, .85), 4, up=Z, round_=False, square=8))
            for i in range(8):
                t = (i + .5) / 8
                for z in (-.5, .5):
                    side.append(crocket((s * 4.6 * (1 - t), 9.3 + 7.5 * t, z), (s * 7.6, 4.6, 0), .36))
        # a rose over the arch
        a = np.linspace(0, 2 * math.pi, 17)
        ring = lambda q: np.stack([np.cos(a) * q, 12.4 + np.sin(a) * q, np.full(17, .66)], 1)
        side += [rib(ring(1.35), .11, .16), rib(ring(.42), .07, .12), skin([ring(1.3) - (0, 0, .02), np.tile([[0, 12.4, .64]], (17, 1))], GLASS, False, False, None, False)]
        for i in range(8):
            b = i * math.pi / 4
            side.append(sweep([(math.cos(b) * .4, 12.4 + math.sin(b) * .4, .68), (math.cos(b) * 1.3, 12.4 + math.sin(b) * 1.3, .68)], .05, 4, round_=False))
        side += finial(0, 16.6, 0, .9)
        ps += [p.move(0, 0, 4.9).turn('y', k * math.pi / 2) for p in side]
    for y0, y1, g in ((9.6, 11.3, 4.7), (11.3, 11.7, 5.25), (11.7, 12.1, 5.0)):
        ps.append(box(-g, y0, -g, g, y1, g, ch=.12))
    for s in (-1, 1):
        ps.append(box(-4.4, 6.98, s * .55 - .16, 4.4, 7.34, s * .55 + .16, WOOD, ch=.04))
    return ps


def base():
    """What the belfry stands on: down to the street."""
    ps = [box(-7, -2.4, -7, 7, -.05, 7, ch=.18), box(-7.25, -1.15, -7.25, 7.25, -.75, 7.25, ch=.1), box(-6.2, -72, -6.2, 6.2, -2.4, 6.2, skip='ud')]
    for k in range(4):
        side = []
        for x in (-5.6, 5.6):
            for y0, y1, g in ((-26, -3.2, .0), (-46, -26, .7), (-72, -46, 1.4)):
                side += [box(x - .75, y0, 0, x + .75, y1, 1.0 + g, ch=.1), sheet((x - .75, y1 - .1, 1.0 + g), (x + .75, y1 - .1, 1.0 + g), (x + .75, y1 + 1.3, .2), (x - .75, y1 + 1.3, .2))]
        for y, h in ((-23, 17), (-44, 16)):
            for x in (-2.3, 2.3):
                side += [p.move(x, y, 0) for p in window(2.6, h, 2, .4)]
        for y in (-24.4, -45.4):
            side.append(box(-6.2, y, 0, 6.2, y + .4, .4, ch=.1))
        for x in np.arange(-6.3, 6.5, 1.05):
            side.append(box(x - .2, -3.0, .2, x + .2, -2.4, .78, ch=.06))
        ps += [p.move(0, 0, 6.2).turn('y', k * math.pi / 2) for p in side]
    return ps


def rail(open_):
    """One side of the parapet, seen from inside along +z; 14 m, with a gap of 3.2 m where a ridge arrives."""
    ps, runs = [], [(-7, -1.6), (1.6, 7)] if open_ else [(-7, 7)]
    for a, b in runs:
        ps += [box(a, -.1, -.24, b, .2, .24, ch=.04), box(a, .95, -.27, b, 1.15, .27, ch=.05)]
        n = round((b - a) / .62)
        w = (b - a) / n
        for i in range(n):
            x = a + w * (i + .5)
            ps.append(rib(ogive(w * .8, .76, 4, True, x, .2, 0), .05, .13))
        for x in (a + .2, b - .2):
            ps.append(box(x - .2, -.1, -.3, x + .2, 1.28, .3, ch=.05))
    if open_:
        for x in (-1.85, 1.85):
            ps += pinnacle(x, 1.2, 0, .2, .5, 1.1, 3)
    return ps


def turret():
    """The two spires of the photograph: eight sides, a wreath of pinnacles, then the spire."""
    ps = [lathe([(1.12, -64), (1.12, 1.6), (1.2, 1.75), (1.36, 2.0), (1.36, 2.35), (1.24, 2.5), (1.24, 3.4), (1.42, 3.62), (1.42, 3.85), (1.1, 4.0)], 8, sharp=True).turn('y', math.pi / 8)]
    for y in (-3, -9, -18, -30):
        ps.append(lathe([(1.12, y - .2), (1.3, y), (1.3, y + .16), (1.1, y + .4)], 8, sharp=True).turn('y', math.pi / 8))
    for k in range(8):
        a = k * math.pi / 4
        d, e = A(math.sin(a), 0, math.cos(a)), A(math.sin(a + math.pi / 8), 0, math.cos(a + math.pi / 8))
        f = [rib(ogive(.6, 1.0, 4, True, 0, 2.4, 0), .04, .06), rib(ogive(.62, 3.4, 5, True, 0, -2.5, 0), .05, .07), rib(ogive(.62, 4.8, 5, True, 0, -8.4, 0), .05, .07)]
        ps += [p.move(0, 0, 1.06).turn('y', a) for p in f[1:]] + [f[0].move(0, 0, 1.17).turn('y', a)]
        ps += gablet(0, 0, 0, .95, 1.15, 0, .09, 3) and [p.move(0, 3.9, 1.2).turn('y', a) for p in gablet(0, 0, 0, .9, 1.25, 0, .08, 3)]
        ps.append(sweep([e * 1.24 - UP * 30, e * 1.24 + UP * 2.2], .085, 6))
        ps += pinnacle(e[0] * 1.42, 2.1, e[2] * 1.42, .13, 1.9, 1.9, 5)
    a = np.arange(8) / 8 * 2 * math.pi + math.pi / 8
    h, ring = 9.5, lambda t: 1.06 * (1 - t) ** .94 + .03
    ps.append(skin([np.stack([np.sin(a) * ring(t), np.full(8, 3.9 + h * t), np.cos(a) * ring(t)], 1) for t in np.linspace(0, 1, 7)], STONE, False, True, None, False))
    for e in a:
        d = A(math.sin(e), 0, math.cos(e))
        ps.append(sweep([UP * (3.9 + h * t) + d * ring(t) for t in np.linspace(0, 1, 5)], np.linspace(.055, .025, 5), 4, caps=False))
        ps += [crocket(UP * (3.9 + h * t) + d * (ring(t) + .02), d, .15 * (1.05 - .5 * t)) for t in (np.arange(15) + .7) / 15 * .96]
    return ps + finial(0, 3.9 + h * .98, 0, .42)


def bay():
    """Eight metres of church wall: its buttress with a pinnacle, and windows. y = 0 at the eaves, out of the wall is +z."""
    ps = []
    for y0, y1, g in ((-13, .6, 2.2), (-28, -13, 2.9), (-47, -28, 3.6)):
        ps += [box(-4.65, y0, -.2, -3.35, y1, g, ch=.1), sheet((-4.65, y1 - .05, g), (-3.35, y1 - .05, g), (-3.35, y1 + 1.6, g - .9), (-4.65, y1 + 1.6, g - .9))]
        ps.append(box(-4.8, y1 - .5, 0, -3.2, y1 - .2, g + .15, ch=.06))
    ps += pinnacle(-4, .6, 1.25, .72, 2.6, 5.6, 7)
    ps += [p.move(0, -11.4, 0) for p in window(4.2, 9.6, 3, .55)] + [p.move(0, -26, 0) for p in window(3.6, 10, 2, .5)]
    ps += [box(-3.4, -.55, 0, 4.65, -.1, .7, ch=.1), box(-3.4, -13.4, 0, 4.65, -13.0, .45, ch=.08)]
    for x in np.arange(-3, 4.5, .9):
        ps.append(box(x - .17, -1.1, 0, x + .17, -.55, .5, ch=.05))
    return ps


def span(w=9.0):
    """One arch of a wall that carries a path: pier at x = 0, arch to x = w. y = 0 is the path."""
    ps = [box(-.68, -75, -.72, .68, -.5, .72, ch=.14)]
    for y, g in ((-9.3, .16), (-9.0, .28), (-20, .2), (-34, .2)):
        ps.append(box(-.68 - g, y, -.72 - g, .68 + g, y + .3, .72 + g, ch=.06))
    for s in (-1, 1):
        ps.append(lathe([(.15, -32), (.15, -9.4)], 6, at=(0, 0, s * .8)))
    m, a = w / 2, w - 1.36
    at = -2.0 - (a * .866) - 1.0
    for e, d, g in ((0, .58, .2), (-.35, .40, .12), (.42, .72, .1)):
        ps.append(rib(ogive(a + e, a * .866 + 1.0 + e, 8, True, m, at, 0), g, d, 4))
    for z, b in ((.5, False), (-.5, True)):
        ps.append(above(a, a * .866 + 1, -.5, z, 8, at, m, b))
        # a round eye in each spandrel
        t = np.linspace(0, 2 * math.pi, 11)
        for x in (1.75, w - 1.75):
            c = np.stack([x + np.cos(t) * .62, -2.1 + np.sin(t) * .62, np.full(11, z * 1.08)], 1)
            ps += [rib(c, .08, .1), skin([c, np.tile([[x, -2.1, z * 1.06]], (11, 1))], GLASS, False, False, None, False, flip=b)]
    ps.append(box(0, -.95, -.86, w, -.6, .86, ch=.08))
    for x in np.arange(.5, w, .8):
        for s in (-1, 1):
            ps.append(box(x - .13, -1.5, s * .7 - .16, x + .13, -.95, s * .7 + .16, ch=.04))
    return ps


def put(alongx, at, ps):
    """From (along, y, side) to the world."""
    for p in ps:
        if not alongx:
            p.turn('y', -math.pi / 2)      # along x becomes along z, side becomes -x
            p.move(at, 0, 0)
        else:
            p.move(0, 0, at)
    return ps


def paths(plan):
    """The stone you walk on, and the snow on it."""
    stone, snow = [], []
    for n, g in enumerate(plan['RIDGES']):
        h, a, b = g['w'] / 2, g['from'], g['to']
        steps = 1 if g['y0'] == g['y1'] else round(abs(g['y1'] - g['y0']) / .28)
        s_, w_ = [], []
        for i in range(steps):
            y = g['y0'] if steps == 1 else g['y0'] + (g['y1'] - g['y0']) * i / (steps - 1)
            u0, u1 = a + (b - a) * i / steps, a + (b - a) * (i + 1) / steps
            k = max(1, round((u1 - u0) / 2.3))
            for j in range(k):      # coping stones, each a little out of true
                p0, p1 = u0 + (u1 - u0) * j / k, u0 + (u1 - u0) * (j + 1) / k
                e = (noise3(np.array([[p0, n * 7., 0]]), .9, 4)[0] - .5) * .09
                s_.append(box(p0 + .012, y - .42, -h + e, p1 - .012, y - .03, h + e, ch=.05))
            s_.append(box(u0, y - .95, -h * .86, u1, y - .42, h * .86, skip='u'))
            # snow: a cushion, thin and ragged at the edges
            m = max(2, round((u1 - u0) / .3) + 1)
            t, q = np.linspace(u0, u1, m), np.linspace(-1, 1, 13)
            T, Q = np.meshgrid(t, q, indexing='ij')
            edge = np.array([[h - .04 - .26 * noise3(np.array([[v, s * 50. + n, 0]]), 1.2, 9)[0] for s in (-1, 1)] for v in t])
            E = np.where(Q < 0, edge[:, :1], edge[:, 1:])
            lump = noise3(np.stack([T.ravel(), Q.ravel() * h + n, T.ravel() * 0], 1), 1.5, 3).reshape(T.shape)
            rise = np.sqrt(np.clip(1 - np.abs(Q) ** 5, 0, 1))
            if steps > 1:
                rise = rise * np.clip(np.minimum(T - u0, u1 - T) / (u1 - u0) * 7, .0, 1)
            Y = y - .035 + rise * (.045 + .05 * lump)
            p = skin(np.stack([T, Y, Q * E], 2), SNOW, False, False, flip=False)
            p.paint(np.stack([(1 - np.abs(Q) ** 3).ravel()] * 3, 1))
            w_.append(p)
        stone += put(g['axis'] == 'x', g['at'], s_)
        snow += put(g['axis'] == 'x', g['at'], w_)
    for t in plan['TOWERS']:
        # blown in from every side, open in the middle where the bell hangs
        k, r = np.linspace(0, 2 * math.pi, 73), np.linspace(0, 1, 12)
        K, R = np.meshgrid(k, r, indexing='ij')
        sq = 1 / np.maximum(np.abs(np.sin(K)), np.abs(np.cos(K)))
        inner = 2.6 + 2.0 * noise3(np.stack([np.sin(K).ravel() * 2 + t['x'], np.cos(K).ravel() * 2, K.ravel() * 0], 1), 1.0, 2).reshape(K.shape)
        D = inner + (6.75 * sq - inner) * R
        L = noise3(np.stack([np.sin(K).ravel() * D.ravel(), np.cos(K).ravel() * D.ravel() + t['z'], K.ravel() * 0], 1), .8, 6).reshape(K.shape)
        Y = t['y'] - .01 + np.clip(R * 5, 0, 1) * (.03 + .10 * L * R)
        p = skin(np.stack([t['x'] + np.sin(K) * D, Y, t['z'] + np.cos(K) * D], 2), SNOW, False, False, flip=True)
        snow.append(p.paint(np.stack([np.clip(R * 3, 0, 1).ravel()] * 3, 1)))
        snow.append(sheet((t['x'] - 6.9, t['y'] - .02, t['z'] + 6.9), (t['x'] + 6.9, t['y'] - .02, t['z'] + 6.9), (t['x'] + 6.9, t['y'] - .02, t['z'] - 6.9), (t['x'] - 6.9, t['y'] - .02, t['z'] - 6.9), FLOOR, 6, 6))
    return stone, snow


def slope(u0, u1, s, half, eaves, top, edge, sag=.12, seed=0):
    """One side of a steep roof, along x, falling towards s * z. Old rafters sag."""
    nu, nv = max(2, round((u1 - u0) / 1.0)), 12
    U, V = np.meshgrid(np.linspace(u0, u1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij')
    z = half + (edge - half) * V
    y = eaves + (top - eaves) * V
    w = noise3(np.stack([U.ravel(), y.ravel(), U.ravel() * 0 + s * 9 + seed], 1), .16, 3).reshape(U.shape) - .5
    y = y + w * sag * 2 * np.sin(np.pi * np.clip(V, 0, 1)) - .25 * np.exp(-V * 14)
    return skin(np.stack([U, y, z * s], 2), ROOF, False, False, flip=s < 0, seed=seed)


def dormer(w=1.7, h=1.9, deep=3.4):
    """A roof window, sill at y = 0, looking along +z."""
    r = w * .95
    ps = [box(-w / 2, -1.2, -deep, w / 2, h, 0, ch=.04, skip='d'), sheet((-w / 2, h, 0), (w / 2, h, 0), (.01, h + r, 0), (-.01, h + r, 0))]
    ps += [sheet((-w * .32, .35, .03), (w * .32, .35, .03), (w * .32, h * .92, .03), (-w * .32, h * .92, .03), GLASS), box(-.05, .3, 0, .05, h * .95, .08), box(-w * .36, .2, 0, w * .36, .36, .16)]
    for s in (-1, 1):
        ps.append(box(s * w * .36 - .05, .3, 0, s * w * .36 + .05, h, .1))
        a, b = (s * (w / 2 + .22), h - .25, .32), (0, h + r + .1, .32)
        c, d = (0, h + r + .1, -deep - r * .8), (s * (w / 2 + .22), h - .25, -deep)
        ps.append(sheet(a, b, c, d, ROOF, 1, 3) if s > 0 else sheet(d, c, b, a, ROOF, 1, 3))
        ps.append(sweep([a, b], .07, 4, round_=False))
    return ps


def roofs(plan):
    """The steep roofs under the paths, and the wings around the court, with walls down to the street."""
    ps, C = [], plan['COURT']
    for g in plan['RIDGES']:
        if g['body'] != 'roof':
            continue
        a, b, lo, h = g['from'], g['to'], min(g['y0'], g['y1']), g['w'] / 2
        q = []
        for s in (-1, 1):
            q.append(slope(a, b, s, 10.6, lo - 17.4, lo - .72, h * .9))
            f = sheet((a, -64, 9.4), (b, -64, 9.4), (b, lo - 17, 9.4), (a, lo - 17, 9.4), STONE, 12, 6)
            q.append(f if s > 0 else f.turn('y', math.pi, ((a + b) / 2, 0, 0)))
            for r, (up, off) in enumerate(((.20, 0), (.52, 3.2))):
                for x in np.arange(a + 4 + off, b - 2.5, 8 if r == 0 else 9.6):
                    zz = 10.6 + (h * .9 - 10.6) * up
                    q += [p.move(0, 0, zz + .2).turn('y', 0 if s > 0 else math.pi).move(x, lo - 17.4 + 16.7 * up, 0) for p in dormer(1.9 - .5 * r, 1.9 - .5 * r, 3 - r)]
        for x, k in ((a, -1), (b, 1)):
            e = sheet((-9.6, -64, 0), (9.6, -64, 0), (9.6, lo - 17, 0), (-9.6, lo - 17, 0)), sheet((-9.9, lo - 17, 0), (9.9, lo - 17, 0), (h, lo - .7, 0), (-h, lo - .7, 0))
            q += [p.turn('y', k * math.pi / 2).move(x, 0, 0) for p in e]
        ps += put(g['axis'] == 'x', g['at'], q)
    for n, g in enumerate(plan['WINGS']):
        a, b, q = g['from'], g['to'], []
        for s in (-1, 1):
            q.append(slope(a - .3, b + .3, s, g['half'] + .55, g['eaves'] - .5, g['ridge'], .05, .35, 3 + n))
            w = [sheet((a, -64, 0), (b, -64, 0), (b, g['eaves'], 0), (a, g['eaves'], 0), STONE, 20, 8), box(a, g['eaves'] - .65, 0, b, g['eaves'] - .3, .42, ch=.08)]
            # two rows of windows with sills that catch the snow
            for y, hh in ((-22.6, 2.9), (-28.9, 3.0)):
                for x in np.arange(a + 11, b - 9, 4.1):
                    if abs(math.sin(x * 12.9 + n * 3 + y)) < .2:
                        continue
                    w += [p.move(x, y, 0) for p in (window(1.3, hh, 2, .25, False) if y > -25 else window(1.5, hh, 1, .3, False))]
                w.append(box(a, y - .95, 0, b, y - .75, .2, ch=.05))
            q += [p.move(0, 0, g['half']) if s > 0 else p.turn('y', math.pi, ((a + b) / 2, 0, 0)).move(0, 0, -g['half']) for p in w]
            for r, up in enumerate((.16, .50)):
                step = 6.4 if r == 0 else 8.1
                for i, x in enumerate(np.arange(a + 12 + 2.6 * r, b - 8, step)):
                    if g['axis'] == 'x' and n == 0 and s > 0 and abs(x + 36) < 4:
                        continue
                    zz = (g['half'] + .5) * (1 - up)
                    q += [p.move(0, 0, zz + .1).turn('y', 0 if s > 0 else math.pi).move(x, g['eaves'] - .5 + (g['ridge'] - g['eaves']) * up, 0) for p in dormer(1.7 - .5 * r, 1.5 - .35 * r, 2.6 - .8 * r)]
        for x, k in ((a, -1), (b, 1)):
            h = g['half']
            q += [p.turn('y', k * math.pi / 2).move(x, 0, 0) for p in (sheet((-h, -64, 0), (h, -64, 0), (h, g['eaves'], 0), (-h, g['eaves'], 0)), sheet((-h, g['eaves'], 0), (h, g['eaves'], 0), (.02, g['ridge'], 0), (-.02, g['ridge'], 0)))]
        q.append(sweep([(a, g['ridge'] + .05, 0), ((a + b) / 2, g['ridge'] - .06, 0), (b, g['ridge'] + .05, 0)], .2, 5))
        for i, x in enumerate(np.arange(a + 9, b - 6, 13.7)):
            z = (1.6, -2.2, .9)[i % 3]
            q += [box(x - .7, g['ridge'] - 4, z - .5, x + .7, g['ridge'] + 1.9, z + .5, ch=.05), box(x - .85, g['ridge'] + 1.5, z - .65, x + .85, g['ridge'] + 1.75, z + .65, ch=.05)]
        ps += put(g['axis'] == 'x', g['at'], q)
    return ps


def court(plan):
    """A gable with three crosses over the far side, the doors, steps and benches along the walls, and the snow."""
    C, ps = plan['COURT'], []
    f = C['y']
    gable = [box(-3.1, f, -2.5, 3.1, -14.2, .9, ch=.15)]
    gable += [p.move(0, -28.2, .9) for p in window(3.4, 8.6, 3, .5)] + [p.move(0, -18.6, .9) for p in window(2.2, 3.6, 2, .4)]
    gable += gablet(0, -14.3, .86, 5.4, 6.2, 0, .5, 6)
    gable += [sheet((-2.75, -14.3, .8), (0, -8.3, .8), (0, -8.3, -6), (-2.75, -14.3, -6), ROOF, 3, 2), sheet((2.75, -14.3, -6), (0, -8.3, -6), (0, -8.3, .8), (2.75, -14.3, .8), ROOF, 3, 2)]
    for x in (-3.0, 3.0):
        gable += [box(x - .6, f, .2, x + .6, -15, 1.7, ch=.1)] + pinnacle(x, -15, .95, .5, 2.9, 4.2, 6, True)
    gable += finial(0, -8.4, .86, 1.15)
    ps += [p.move(-36, 0, 2.0) for p in gable]
    for i, (x, z) in enumerate(plan['DOORS']):
        k = 0 if i == 0 else 2 if z > 44 else 1 if x < -40 else 3
        out = .95 if i == 0 else 0
        d = [skin([ogive(1.7, 3.3, 6) * (1, 0, 1) + (0, 0, .06), ogive(1.7, 3.3, 6) + (0, 0, .06)], GLASS, False, False, None, False), rib(ogive(2.0, 3.5, 6, True, 0, 0, .2), .16, .3), rib(ogive(2.7, 4.0, 6, True, 0, 0, .1), .14, .34)]
        d += gablet(0, 3.4, .25, 3.0, 2.6, 0, .3, 4) if i % 2 == 0 else [box(-1.9, 4.1, 0, 1.9, 4.4, .7, ch=.08)]
        d += [box(-1.9, 0, 0, 1.9, .14, 1.3, ch=.05), box(-1.5, .14, 0, 1.5, .28, .8, ch=.05)]
        ps += [p.move(0, f, out).turn('y', k * math.pi / 2).move(x, 0, z) for p in d]
    # a plinth all along, broken here and there
    dice = np.random.default_rng(8)
    for (x0, z0, x1, z1) in ((C['x0'], C['z0'], C['x1'], C['z0']), (C['x0'], C['z1'], C['x1'], C['z1']), (C['x0'], C['z0'], C['x0'], C['z1']), (C['x1'], C['z0'], C['x1'], C['z1'])):
        long, n = (x1 - x0) + (z1 - z0), 0
        t = 0.0
        while t < long - 1:
            w = dice.uniform(1.6, 5)
            x, z = (x0 + t, z0) if z0 == z1 else (x0, z0 + t)
            ins = 1 if (z0 if z0 == z1 else x0) in (C['z0'], C['x0']) else -1
            if all(math.hypot(x + (w / 2 if z0 == z1 else 0) - dx, z + (0 if z0 == z1 else w / 2) - dz) > w / 2 + 2.3 for dx, dz in plan['DOORS']) and dice.random() > .12:
                g, hh = dice.uniform(.5, 1.1), dice.uniform(.35, .6)
                q = (x, z if ins > 0 else z - g, x + w - .1, z + g if ins > 0 else z) if z0 == z1 else (x if ins > 0 else x - g, z, x + g if ins > 0 else x, z + w - .1)
                ps.append(box(q[0], f - .2, q[1], q[2], f + hh, q[3], ch=.08))
            t += w
    # round stair towers in two corners, a well, a beam someone left lying
    for x, z, r, top in ((-51, 3, 2.6, -13), (-11, 44, 2.9, -14)):
        ps.append(lathe([(r, f - 1), (r, top), (r + .35, top + .3), (r + .35, top + .7)], 10, sharp=True, at=(x, 0, z)))
        ps.append(lathe([(r + .5, top + .6), (r * .55, top + 4.4), (.05, top + 9.5)], 10, ROOF, sharp=True, at=(x, 0, z)))
        ps += finial(x, top + 9.3, z, .7)
        for k in range(5):
            ps += [p.move(0, f + 3 + 2.6 * k, r - .06).turn('y', .6 + k * .75).move(x, 0, z) for p in window(.5, 1.4, 1, .2, False)]
    ps.append(lathe([(1.25, f - .2), (1.25, f + .75), (1.4, f + .8), (1.4, f + .98), (1.0, f + .98), (.95, f - .1)], 10, sharp=True, at=(-24, 0, 14)))
    for s in (-1, 1):
        ps.append(box(-24 + s * 1.15 - .09, f, 13.9, -24 + s * 1.15 + .09, f + 2.5, 14.1, WOOD))
    ps += [box(-25.35, f + 2.4, 13.88, -22.65, f + 2.6, 14.12, WOOD), box(-50, f - .05, 9.2, -44.3, f + .2, 9.45, WOOD)]
    U, V = np.meshgrid(np.linspace(C['x0'] - .5, C['x1'] + .5, 90), np.linspace(C['z0'] - .5, C['z1'] + .5, 90), indexing='ij')
    e = np.minimum(np.minimum(U - C['x0'], C['x1'] - U), np.minimum(V - C['z0'], C['z1'] - V))
    m = noise3(np.stack([U.ravel(), V.ravel(), U.ravel() * 0], 1), .12, 5).reshape(U.shape)
    y = f + (m - .5) * .25 + .55 * np.exp(-np.clip(e, 0, 9) / 1.1) * np.clip(m * 2.6 - .8, 0, 1)
    p = skin(np.stack([U, y, V], 2), SNOW, False, False, flip=True)
    p.paint(np.stack([np.clip(.45 + e.ravel() / 2.2, 0, 1)] * 3, 1))
    return ps, [p]
