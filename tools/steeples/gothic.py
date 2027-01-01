"""Gothic masonry by the yard: arches, tracery, crockets, pinnacles, gables. Kinds as in look.ts."""
from sculpt import *  # noqa: F401,F403
from sculpt import math, np, A, P, box, skin, sweep, lathe, unit, UP

STONE, SNOW, ROOF, COAT, BRONZE, FLOOR, GLASS, WOOD = range(8)
Z = (0, 0, 1)


def sheet(a, b, c, d, kind=STONE, nu=1, nv=1, seed=0):
    """A flat face, anticlockwise from outside, in nu x nv fields."""
    a, b, c, d = (np.asarray(q, float) for q in (a, b, c, d))
    rows = [[(a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v for u in np.linspace(0, 1, nu + 1)] for v in np.linspace(0, 1, nv + 1)]
    return skin(rows, kind, False, False, None, False, seed=seed)


def ogive(w, h, n=6, legs=True, x=0, y=0, z=0):
    """A pointed arch as a line: w wide, h to the point."""
    a = np.linspace(0, math.pi / 3, n)
    s = h - w * .866
    left = np.stack([w / 2 - w * np.cos(a), s + w * np.sin(a)], 1)
    line = np.vstack([left, (left * (-1, 1))[::-1][1:]])
    if legs and s > 0:
        line = np.vstack([[-w / 2, 0], line, [w / 2, 0]])
    return np.column_stack([line[:, 0] + x, line[:, 1] + y, np.full(len(line), z)])


def rib(line, across, deep, sides=4, kind=STONE, square=8):
    return sweep(line, (across, deep), sides, kind, up=Z, round_=sides > 5, square=square if sides == 4 else 2)


def above(w, h, top, z, n=6, y=0, x=0, back=False, half=None):
    """The wall over an arch, up to a level line, or under a gable if top is a function of x."""
    line = ogive(w, h, n, False, x, y, z)
    f = top if callable(top) else (lambda q: top)
    up = np.array([[p[0], f(p[0]), z] for p in line])
    return skin([line, up], STONE, False, False, None, False, flip=back)


def crocket(p, out, s, up=UP):
    """A stone leaf curling away from an edge."""
    p, out = np.asarray(p, float), unit(out)
    return sweep([p - out * s * .3, p + out * s * .75 + up * s * .35, p + out * s * 1.0 + up * s * 1.15, p + out * s * .62 + up * s * 1.3], [s * .42, s * .36, s * .34, s * .10], 4, STONE, round_=False, caps=False)


def finial(x, y, z, s, cross=True):
    out = [lathe([(.10, 0), (.13, .35), (.30, .5), (.13, .64), (.09, 1.0), (.22, 1.15), (.06, 1.35), (.05, 2.1), (0, 2.15)], 6, at=(0, 0, 0), sharp=True).scale(s)]
    for k in range(4):
        a = k * math.pi / 2
        out.append(crocket((0, .95 * s, 0), (math.sin(a), 0, math.cos(a)), s * .36))
    if cross:
        out.append(box(-.42 * s, 1.62 * s, -.055 * s, .42 * s, 1.75 * s, .055 * s))
        for e in (-1, 1):
            out.append(box(e * .42 * s - .09 * s, 1.58 * s, -.07 * s, e * .42 * s + .09 * s, 1.79 * s, .07 * s))
    return [p.move(x, y, z) for p in out]


def pyramid(x, y, z, r, h, sides=4, leaves=6, hollow=.94, cross=False, ribs=False, turn=0.0):
    """A small spire with leaves up its edges."""
    a = np.arange(sides) / sides * 2 * math.pi + math.pi / sides + turn
    ring = lambda t: r * (1 - t) * (hollow + (1 - hollow) * (1 - 2 * min(t, .5))) + .02
    rows = [np.stack([x + np.sin(a) * ring(t), np.full(sides, y + h * t), z + np.cos(a) * ring(t)], 1) for t in (0, .25, .5, .75, 1)]
    out = [skin(rows, STONE, False, True, None, False)]
    s = r * .24
    for e in a:
        d = A(math.sin(e), 0, math.cos(e))
        for i in range(leaves):
            t = (i + .6) / (leaves + .2)
            out.append(crocket(A(x, y + h * t, z) + d * ring(t), d, s * (1.1 - .55 * t)))
        if ribs:
            out.append(sweep([A(x, y + h * t, z) + d * (ring(t) + .01) for t in (0, .33, .66, 1)], r * .035, 4, STONE, caps=False, round_=False))
    return out + finial(x, y + h * .97, z, max(.25, r * .62), cross)


def gablet(x, y, z, w, h, out_, deep=.12, leaves=3):
    """A small gable with an arch in it, on a face looking along out_ (0 s, 1 e, 2 n, 3 w)."""
    ps = [sheet((-w / 2, 0, 0), (w / 2, 0, 0), (.01, h, 0), (-.01, h, 0))]
    for s in (-1, 1):
        ps.append(sweep([(s * w * .55, -.02 * h, 0), (0, h * 1.03, 0)], (w * .06, deep), 4, up=Z, round_=False, square=8))
        for i in range(leaves):
            t = (i + .5) / leaves
            ps.append(crocket((s * w * .55 * (1 - t), h * t + w * .03, 0), (s * h, w * .55, 0), w * .10))
    ps.append(rib(ogive(w * .52, h * .62, 4, False, 0, 0, deep * .5), w * .035, deep * .6))
    ps += finial(0, h, 0, w * .22, False)
    return [p.turn('y', out_ * math.pi / 2).move(x, y, z) for p in ps]


def pinnacle(x, y, z, r, shaft, h, leaves=6, cross=False):
    """Square shaft, four gablets, spire."""
    ps = [box(x - r, y, z - r, x + r, y + shaft, z + r, ch=r * .16), box(x - r * 1.18, y + shaft * .0, z - r * 1.18, x + r * 1.18, y + r * .3, z + r * 1.18, ch=r * .1)]
    for k in range(4):
        a = k * math.pi / 2
        ps += gablet(x + math.sin(a) * r * 1.03, y + shaft - r * .5, z + math.cos(a) * r * 1.03, r * 2, r * 2.1, k, r * .14, 2)
        if shaft > r * 3:
            q = rib(ogive(r * 1.1, shaft * .72, 4), r * .09, r * .10).turn('y', a)
            ps.append(q.move(x + math.sin(a) * r, y + r * .5, z + math.cos(a) * r))
    return ps + pyramid(x, y + shaft, z, r * 1.18, h, 4, leaves, cross=cross)


def window(w, h, lights=2, deep=.35, rose=True, glass=.04):
    """A traceried window on a wall at z = 0, its sill at y = 0."""
    line = ogive(w, h, 7)
    ps = [skin([line * (1, 0, 1) + (0, 0, glass), line + (0, 0, glass)], GLASS, False, False, None, False)]
    ps += [rib(ogive(w + .24, h + .2, 7, True, 0, 0, deep * .5), .16, deep * .55), rib(ogive(w + .9, h + .62, 7, True, 0, 0, deep * .22), .10, deep * .5)]
    s, one = h - w * .866, w / lights
    for i in range(lights):
        ps.append(rib(ogive(one, s + one * .3, 5, True, -w / 2 + one * (i + .5), 0, glass + deep * .25), .055, deep * .25))
    if rose:
        r = w * .215
        a = np.linspace(0, 2 * math.pi, 13)
        c = s + w * .36
        ps.append(rib(np.stack([np.cos(a) * r, c + np.sin(a) * r, np.full(13, glass + deep * .25)], 1), .05, deep * .25))
        for k in range(4):
            b = k * math.pi / 2 + math.pi / 4
            q = np.linspace(b - 1.9, b + 1.9, 7)
            ps.append(rib(np.stack([np.cos(b) * r * .5 + np.cos(q) * r * .42, c + np.sin(b) * r * .5 + np.sin(q) * r * .42, np.full(7, glass + deep * .22)], 1), .035, deep * .2))
    ps.append(box(-w / 2 - .55, -.34, 0, w / 2 + .55, -.02, deep * 1.5, ch=.08))
    return ps


def turned(ps, k, x=0, y=0, z=0):
    return [p.turn('y', k * math.pi / 2).move(x, y, z) for p in ps]
