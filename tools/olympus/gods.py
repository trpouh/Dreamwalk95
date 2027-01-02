"""The five, 1.9 high, facing +z, and what belongs to them. The same figures stand
on the dais as statues and out among the clouds as themselves."""
import math
import numpy as np
from sculpt import *  # noqa: F403
from hall import STATUE, THING, FEATHER

S = (-1, 1)


def robe(rings, folds, seed, sides=150, n=60, deep=.030, hang=None):
    """Cloth in folds. rings: (height, half width, half depth, lean z). Folds are sharp outside, round inside, and wander."""
    d = np.random.default_rng(seed)
    a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    own = d.uniform(.5, 1.3, folds)
    rows = []
    q = spline(rings, n)
    lo, hi = q[0][0], q[-1][0]
    for y, w, z, lean in q:
        t = (y - lo) / (hi - lo)
        b = a * folds / (2 * math.pi) + .55 * fbm(np.cos(a) * 1.5 + 7, np.sin(a) * 1.5 + t * 1.2 + 7, 2, seed)
        k = np.floor(b).astype(int) % folds
        f = (np.abs((b % 1) - .5) * 2) ** .7 * own[k]
        r = 1 - deep / max(w, .05) * f * (1.0 - .55 * t)
        rows.append(np.stack([np.cos(a) * w * r, np.full(sides, y), lean - np.sin(a) * z * r], 1))
    return skin(rows, STATUE, True)


def drape(path, w, seed, folds=7):
    """A band of cloth that lies along a path."""
    path = spline(path, 46)
    d = unit(np.gradient(path, axis=0))
    rows = []
    for p, t, k in zip(path, d, np.linspace(0, 1, 46)):
        out = unit(p * A(1, 0, 1) - A(0, 0, -.02))
        side = unit(np.cross(t, out))
        u = np.linspace(-1, 1, folds * 6)
        lift = .016 * np.abs(np.sin(u * math.pi * folds / 2 + seed + k * 1.5)) * (1 - u ** 4) + .012 * (1 - u ** 6)
        rows.append(p + np.outer(u * w, side) + np.outer(lift, out))
    p = skin(rows, STATUE, False, False)
    return p


def arm(path, side, size=1.0):
    """Shoulder, elbow, wrist, hand. Returns what melts into the body, and the fingers."""
    s, e, w, h = (A(*p) for p in path)
    r = size * A(.068, .064, .054, .047, .049, .034, .029)
    pts = [s, s * .6 + e * .4, s * .1 + e * .9, e, e * .7 + w * .3, w * .9 + e * .1, w]
    limb = [sweep(pts, r, 14, STATUE, 24), ball(s + A(side * .012, -.006, 0), (.080 * size, .078 * size, .074 * size), 12), ball(s * .72 + e * .28, (.066 * size,) * 3, 10), sweep([w, w * .45 + h * .55, h], [(.030, .026), (.044, .022), (.036, .018)], 12, STATUE, 10)]
    limb.append(sweep([(0, 1.56, -.020), A(s[0] * .45, 1.525, -.012), s + A(0, .030, -.004)], [(.050, .050), (.050, .045), (.056, .052)], 12, STATUE, 14))
    fingers = []
    k = unit(h - w)
    x = unit(np.cross(k, UP) if abs(k[1]) < .9 else A(1, 0, 0))
    for i in range(4):
        b = h - k * .015 + x * (i - 1.5) * .019
        fingers.append(sweep([b, b + k * .035 - UP * .004, b + k * .060 - UP * .020], [.0115, .0105, .008], 7, STATUE, 8))
    t = (w + h) / 2 + x * side * .034
    fingers.append(sweep([t, t + k * .03 + x * side * .012, t + k * .058], [.013, .012, .009], 7, STATUE, 8))
    return limb, fingers


def body(left, right, female=False):
    """Shoulders, chest and both arms in one skin."""
    (a, fa), (b, fb) = left, right
    core = [sweep([(0, 1.02, 0), (0, 1.22, .004), (0, 1.36, .006), (0, 1.46, -.004)], [(.128, .086), (.138, .090), (.158, .094), (.135, .080)], 20, n=24)] if female else chest()
    return [flesh(core + a + b, .0115, 3, STATUE), *fa, *fb]


def head(female, turn=0.0, tilt=0.0):
    """A classical head: one line from brow to nose, deep eyes, a small full mouth."""
    c = A(0, 1.735, .012)
    f = flesh([ball(c, (.083, .108, .094)), ball(c + A(0, -.048, .024), (.066, .068, .068)), ball(c + A(0, -.097, .054), (.030, .024, .026)),
               sweep([c + A(0, .035, .092), c + A(0, .004, .108), c + A(0, -.022, .113), c + A(0, -.030, .096)], [(.013, .010), (.012, .011), (.015, .012), (.012, .008)], 10, n=14),
               sweep([c + A(-.052, .024, .070), c + A(0, .034, .094), c + A(.052, .024, .070)], .0115, 8, n=12),
               *[ball(c + A(s * .040, -.030, .068), (.022, .024, .018)) for s in S], ball(c + A(0, -.057, .0835), (.019, .0045, .008)), ball(c + A(0, -.067, .0805), (.015, .005, .008)),
               *[ball(c + A(s * .081, -.008, -.004), (.010, .030, .018)) for s in S], sweep([A(0, 1.49, -.01), A(0, 1.58, .002), A(0, 1.66, .012)], [(.064, .062), (.052, .052), (.054, .056)], 16, n=12)], .0062, 2, STATUE)
    eye = np.min([np.linalg.norm((f.v - (c + A(s * .032, .006, .088))) * A(.8, 1.2, 1), axis=1) for s in S], 0)
    f.v -= normals(f) * (.0055 * smooth(.024, .006, eye))[:, None]
    out = [f] + [ball(c + A(s * .032, .005, .0775), (.0175, .0100, .0125), 10, STATUE) for s in S]
    return out


def curls(d, at, r, out_, size):
    """Locks as sculptors cut them: short commas, each with its own turn."""
    p, o = A(*at), unit(out_)
    t = unit(np.cross(o, d.normal(0, 1, 3)))
    b = np.cross(o, t)
    a = np.linspace(0, 4.4, 9)
    q = size * (1 - a / 6.0)
    return sweep([p + o * (.004 + .010 * k / 4.4) + t * math.cos(k) * w + b * math.sin(k) * w for k, w in zip(a, q)], [size * .40 * (1 - k / 6) for k in a], 6, STATUE)


def hair(d, kind):
    c, out = A(0, 1.752, -.004), []
    cap = flesh([ball(c, (.094, .104, .102)), ball(c + A(0, -.055, -.050), (.078, .075, .060))], .010, 2, STATUE)
    cap.v[:, 2] -= smooth(.035, .075, cap.v[:, 2]) * smooth(1.800, 1.760, cap.v[:, 1]) * .07
    out.append(cap)
    for _ in range(170):
        o = unit(d.normal(0, 1, 3) + A(0, .25, -.15))
        if o[2] > .55 and o[1] < .50 or o[1] < -.75:
            continue
        out.append(curls(d, c + o * A(.090, .104, .100), 0, o, d.uniform(.013, .021)))
    if kind == 'long':
        for i in range(11):
            x = -.085 + i * .017
            out.append(sweep([A(x, 1.72, -.07), A(x * 1.25, 1.62, -.085), A(x * 1.5, 1.50, -.115), A(x * 1.4, 1.38 - .02 * (i % 3), -.135)], [.016, .017, .015, .006], 7, STATUE, 18))
    return out


def beard(d, long):
    out = [flesh([ball((0, 1.645, .055), (.060, .046, .046)), ball((0, 1.590 - long * .03, .070), (.046, .060 + long * .03, .040)), ball((-.050, 1.680, .030), (.022, .045, .034)), ball((.050, 1.680, .030), (.022, .045, .034))], .009, 2, STATUE)]
    for i in range(64):
        x, y = d.uniform(-.062, .062), d.uniform(0, 1)
        out.append(curls(d, A(x * (1 - y * .55), 1.672 - y * (.10 + long * .06), .085 + .020 * math.cos(x * 20) - .035 * abs(x) * 14 * (1 - y) - y * .006), 0, A(x * 7, -.3, 1), d.uniform(.011, .017)))
    for s in S:
        out.append(sweep([(0, 1.690, .116), (s * .024, 1.682, .110), (s * .046, 1.662, .092)], [(.009, .008), (.010, .009), (.004, .004)], 7, STATUE, 10))
    return out


def chest():
    return [sweep([(0, .98, 0), (0, 1.10, 0), (0, 1.24, .002), (0, 1.38, 0), (0, 1.47, -.006), (0, 1.55, -.012)], [(.150, .105), (.142, .098), (.176, .116), (.206, .120), (.185, .092), (.072, .062)], 24, n=30), *[ball((s * .078, 1.375, .078), (.080, .058, .044)) for s in S],
                   *[ball((s * .030, y, .092), (.030, .026, .016)) for s in S for y in (1.25, 1.185, 1.12)], *[ball((s * .125, 1.47, -.004), (.085, .050, .062)) for s in S], *[ball((s * .125, 1.28, -.02), (.055, .10, .07)) for s in S]]


def feet():
    out = []
    for s in S:
        x = s * .095
        out.append(flesh([sweep([(x, .10, -.03), (x, .045, .0), (x + s * .008, .030, .10), (x + s * .012, .020, .155)], [(.040, .040), (.040, .036), (.042, .026), (.040, .016)], 12, n=16, up=UP)], .009, 2, STATUE))
    return out


def plinth():
    return [box(-.34, -.20, -.32, .34, -.06, .34, STATUE, .012), box(-.29, -.06, -.27, .29, .0, .29, STATUE, .010)]


SKIRT = [(.03, .235, .195, .01), (.25, .215, .175, .005), (.55, .200, .165, 0), (.85, .190, .150, 0), (1.03, .165, .122, 0), (1.08, .150, .110, 0)]
GOWN = [(.02, .250, .215, .01), (.30, .215, .180, .005), (.70, .190, .155, 0), (.98, .170, .130, 0), (1.10, .142, .108, 0), (1.18, .150, .112, .004), (1.32, .180, .128, .008), (1.44, .165, .095, 0), (1.50, .085, .068, -.004)]


def hermes():
    d = np.random.default_rng(1)
    out = [robe([(.56, .190, .160, 0), (.74, .185, .150, 0), (.95, .165, .125, 0), (1.06, .142, .106, 0), (1.18, .150, .110, 0), (1.34, .182, .124, 0), (1.45, .160, .092, 0), (1.51, .082, .066, 0)], 22, 1, n=44, deep=.022)]
    for s in S:
        out.append(flesh([sweep([(s * .092, .66, 0), (s * .096, .50, .012), (s * .094, .46, .018), (s * .095, .33, -.006), (s * .095, .12, -.018), (s * .095, .05, -.01)], [.088, .066, .060, .058, .036, .036], 14, n=30)], .011, 2, STATUE))
    out += feet()
    out += body(arm([(-.205, 1.46, 0), (-.36, 1.60, .05), (-.36, 1.86, .09), (-.355, 1.95, .10)], 1), arm([(.205, 1.46, 0), (.30, 1.22, .03), (.33, 1.06, .20), (.335, 1.05, .28)], -1))
    # his staff with two snakes
    out.append(sweep([(.335, .62, .30), (.335, 1.52, .26)], .011, 8, STATUE, 12))
    for s in S:
        t = np.linspace(0, 1, 40)
        out.append(sweep(np.stack([.335 + s * np.sin(t * 9.4) * .050 * (.5 + t * .6), 1.10 + t * .36, .28 - t * .02 + s * np.cos(t * 9.4) * .022], 1), .0085, 6, STATUE))
        for i in range(5):
            out.append(sweep([(.335 + s * .01, 1.47, .262), (.335 + s * (.06 + i * .015), 1.50 + i * .018, .258), (.335 + s * (.13 - i * .010), 1.47 + i * .034, .252)], [(.010, .004), (.013, .004), (.003, .002)], 6, STATUE, 10))
    # the travelling hat, with wings
    out += head(False) + hair(d, 'short')
    out.append(lathe([(.001, 1.872), (.060, 1.862), (.098, 1.825), (.106, 1.792), (.165, 1.782), (.168, 1.776), (.100, 1.778)], 40, STATUE))
    for s in S:
        for i in range(7):
            out.append(sweep([(s * .098, 1.80 + i * .004, .01), (s * (.150 + i * .006), 1.86 + i * .020, -.01 - i * .006), (s * (.185 - i * .008), 1.90 + i * .038, -.05 - i * .010)], [(.016, .006), (.022, .006), (.004, .003)], 7, STATUE, 12))
    out.append(drape([(.20, 1.10, .13), (.10, 1.34, .140), (.0, 1.48, .110), (-.12, 1.52, .03), (-.13, 1.42, -.10), (-.02, 1.20, -.155), (.10, .95, -.18), (.13, .70, -.19)], .085, 2))
    return out


def athena():
    d = np.random.default_rng(2)
    out = [robe(GOWN, 24, 2, deep=.034), robe([(.84, .212, .176, .004), (.95, .196, .156, .004), (1.08, .160, .124, .004), (1.14, .156, .118, .004)], 20, 9, n=22, deep=.026)] + feet()
    out += [ball((s * .070, 1.325, .098), (.062, .060, .052), 14, STATUE) for s in S]
    out += body(arm([(-.185, 1.46, 0), (-.27, 1.24, .08), (-.345, 1.245, .32), (-.36, 1.245, .40)], 1, .9), arm([(.185, 1.46, 0), (.34, 1.34, .03), (.43, 1.47, .16), (.435, 1.50, .215)], -1, .9), True)
    out.append(sweep([(.445, .0, .22), (.445, 2.28, .20)], .0125, 8, STATUE, 16))
    out.append(lathe([(.001, .24), (.030, .07), (.034, .04), (.014, .0), (.018, -.05)], 4, STATUE, at=(.445, 2.30, .20), sharp=True))
    # the aegis: scales and a hem of snakes
    cape = robe([(1.20, .215, .168, .006), (1.34, .208, .150, .006), (1.45, .170, .110, .002), (1.515, .078, .070, -.004)], 9, 5, n=20, deep=.010)
    rough(cape, .010, 34, 3)
    out += [cape, ball((0, 1.36, .158), (.040, .046, .022), 12, STATUE)]
    for i in range(18):
        a = 2 * math.pi * i / 18
        b = A(math.cos(a) * .215, 1.20, .006 - math.sin(a) * .168)
        k = A(math.cos(a), 0, -math.sin(a))
        out.append(sweep([b, b + k * .020 - UP * .030, b + k * .006 - UP * .055, b + k * .028 - UP * .070], [.010, .010, .009, .004], 6, STATUE, 12))
    # helmet, pushed back, with its crest
    out += head(True) + hair(d, 'long')
    helm = lathe([(.001, 1.895), (.055, 1.880), (.098, 1.835), (.110, 1.780), (.106, 1.735), (.100, 1.735)], 36, STATUE, at=(0, .012, -.016))
    out.append(helm)
    out.append(sweep([(-.060, 1.800, .085), (0, 1.835, .115), (.060, 1.800, .085)], [(.030, .010), (.040, .010), (.030, .010)], 8, STATUE, 14))
    t = np.linspace(-.9, 2.5, 30)
    for s, w in ((0, .020),):
        rows = [np.stack([A(-w, -w, w, w), 1.800 + A(.105, .205, .205, .105) * math.cos(k) + .0 * k, -.020 + A(.105, .205, .205, .105) * -math.sin(k)], 1) for k in t]
        crest = skin(rows, STATUE, True)
        rough(crest, .010, 30, 4)
        out.append(crest)
    return out


def apollo():
    d = np.random.default_rng(3)
    out = [robe(SKIRT, 21, 3, deep=.034)] + feet()
    out += body(arm([(.205, 1.46, 0), (.34, 1.22, .03), (.30, 1.10, .20), (.285, 1.11, .27)], -1), arm([(-.205, 1.46, 0), (-.26, 1.20, .10), (-.06, 1.20, .28), (.01, 1.225, .29)], 1))
    out.append(drape([(-.15, 1.02, .10), (.02, 1.16, .14), (.14, 1.36, .135), (.19, 1.51, .02), (.15, 1.42, -.12), (.10, 1.15, -.16), (.06, .80, -.18), (.05, .45, -.19)], .080, 3))
    out += head(False) + hair(d, 'long')
    for i in range(26):                            # laurel
        a = math.pi * (.12 + 1.76 * i / 25) - math.pi / 2
        b = A(math.cos(a) * .104, 1.792, -math.sin(a) * -.110)
        k = unit(A(-math.sin(a), 0, math.cos(a)) * (1 if i > 12 else -1))
        out.append(sweep([b, b + k * .022 + UP * .018 * (1 if i % 2 else -.4) + unit(b * A(1, 0, 1)) * .012, b + k * .048 + UP * .022 * (1 if i % 2 else -.4)], [(.003, .003), (.012, .003), (.002, .002)], 6, STATUE, 8))
    # rays, for the sun goes about with him
    for i in range(11):
        a = math.pi * (i / 10)
        out.append(sweep([(math.cos(a) * .125, 1.80 + math.sin(a) * .105, -.05), (math.cos(a) * (.27 + .05 * (i % 2)), 1.80 + math.sin(a) * (.25 + .05 * (i % 2)), -.07)], [.010, .002], 5, STATUE, 6))
    return out


def poseidon():
    d = np.random.default_rng(4)
    out = [robe([(y, w * 1.06, z * 1.05, l) for y, w, z, l in SKIRT], 19, 6, deep=.036)] + feet()
    out += body(arm([(.210, 1.46, 0), (.40, 1.32, .06), (.50, 1.44, .22), (.515, 1.475, .262)], -1, 1.08), arm([(-.210, 1.46, 0), (-.34, 1.20, -.01), (-.27, 1.00, .10), (-.22, .98, .145)], 1, 1.08))
    out.append(drape([(.17, 1.00, .09), (.0, 1.05, .145), (-.14, 1.12, .11), (-.20, 1.24, .0), (-.16, 1.38, -.10), (.02, 1.46, -.12), (.17, 1.50, -.03), (.235, 1.30, .05), (.25, 1.0, .04), (.26, .72, .03)], .070, 5))
    out += head(False) + hair(d, 'long') + beard(d, 1)
    return out


def zeus():
    d = np.random.default_rng(5)
    out = [robe([(y, w * 1.08, z * 1.08, l) for y, w, z, l in SKIRT], 20, 8, deep=.036)] + feet()
    out += body(arm([(-.210, 1.47, 0), (-.47, 1.53, .02), (-.565, 1.79, .08), (-.575, 1.855, .095)], 1, 1.1), arm([(.210, 1.46, 0), (.44, 1.36, .05), (.64, 1.33, .20), (.70, 1.33, .245)], -1, 1.1))
    out.append(drape([(-.17, 1.02, .10), (.0, 1.12, .145), (.13, 1.32, .140), (.20, 1.52, .03), (.19, 1.48, -.09), (.08, 1.30, -.14), (-.06, 1.05, -.16), (-.12, .8, -.17)], .092, 7))
    out += head(False) + hair(d, 'long') + beard(d, .6)
    for i in range(22):                            # an oak wreath
        a = math.pi * (i / 21)
        b = A(math.cos(a) * .106, 1.800, math.sin(a) * .100 - .002)
        out.append(ball(b + UP * (.008 if i % 2 else -.004), (.014, .010, .008), 6, STATUE, 'y', a))
    return out


def with_plinth(f, seed):
    out = plinth() + f()
    for p in out:
        p.kind, p.seed = STATUE, seed
    return out


# ---------------- what they lost ----------------

GOLD, DARK, PALE = (1, .80, .40), (.42, .30, .18), (1, .97, .88)


def wing(at, s, size, n=9, col=PALE):
    """Feathers in two rows, from the root outwards and back."""
    x, y, z = at
    out = []
    for row, l in ((0, 1.0), (1, .58)):
        for i in range(n - row * 2):
            t = i / (n - 1)
            tip = A(s * (.35 + .25 * t), .35 + .75 * t, -.95 + .25 * t) * size * l
            mid = tip * .5 + A(s * .10, .10, 0) * size
            b = A(x, y + t * .03, z + t * .01 + row * .004)
            out.append(sweep([b, b + mid, b + tip], [(.012, .004), (.085 * size, .010 * size), (.010 * size, .003)], 7, FEATHER, 12, col=col))
    return out


def sandals():
    out = []
    for s in S:
        x = s * .105
        sole = sweep([(x, .012, -.095), (x, .012, 0), (x + s * .010, .012, .10), (x + s * .012, .012, .185)], [(.036, .012), (.040, .012), (.050, .012), (.022, .010)], 14, THING, 20, col=GOLD, up=UP)
        out.append(sole)
        for z, h in ((.11, .062), (.05, .085), (-.005, .105)):
            out.append(sweep([(x - .047, .015, z), (x - .036, h * .8, z - .008), (x, h, z - .012), (x + .036, h * .8, z - .008), (x + .047, .015, z)], (.011, .004), 6, THING, 16, col=GOLD))
        out.append(sweep([(x, .085, .10), (x, .105, .04), (x, .125, -.02), (x, .16, -.05)], (.010, .004), 6, THING, 12, col=GOLD))
        for y in (.13, .17):
            a = np.linspace(0, 2 * math.pi, 22)
            out.append(sweep(np.stack([x + np.cos(a) * .047, np.full(22, y), -.035 + np.sin(a) * .050], 1), (.005, .012), 6, THING, col=GOLD))
        out += wing((x + s * .046, .12, -.055), s, .20)
    return out


def owl():
    C, W = (.62, .50, .36), (.95, .90, .78)
    b = flesh([ball((0, .135, 0), (.078, .125, .078)), ball((0, .262, .008), (.072, .064, .066)), ball((0, .055, -.055), (.045, .030, .060))], .011, 3, FEATHER)
    b.paint(lambda v: np.where((smooth(.0, .05, v[:, 2]) * smooth(.26, .20, v[:, 1]) > .4)[:, None], W, C) * (.75 + .5 * noise3(v, 46, 3, 2))[:, None])
    out = [b]
    for s in S:
        out.append(sweep([(s * .070, .20, .005), (s * .088, .13, -.015), (s * .066, .04, -.060), (s * .030, -.005, -.105)], [(.018, .040), (.020, .050), (.014, .036), (.004, .010)], 10, FEATHER, 16, up=A(0, 0, 1), col=tuple(c * .72 for c in C)))
        out.append(sweep([(s * .042, .305, .026), (s * .056, .345, .012)], [(.016, .010), (.002, .002)], 6, FEATHER, 6, col=C))
    return out


def owl_head():
    """Turns on its own; the origin is the neck."""
    C, W = (.66, .54, .38), (1, .95, .82)
    h = flesh([ball((0, .030, .006), (.076, .062, .068)), ball((0, .0, 0), (.060, .040, .056))], .010, 3, FEATHER)
    h.paint(lambda v: np.ones((len(v), 1)) * A(*C) * (.75 + .5 * noise3(v, 46, 3, 2))[:, None])
    out = [h]
    for s in S:
        out.append(lathe([(.001, .010), (.022, .008), (.036, .000), (.037, -.006)], 20, FEATHER, 'z', W, (s * .031, .034, .066)).turn('y', s * .25))
        out.append(ball((s * .033, .034, .074), (.016, .016, .010), 10, THING, col=(1, .74, .16)))
        out.append(ball((s * .034, .034, .0835), (.0085, .0085, .004), 8, THING, col=(.02, .02, .02)))
        out.append(sweep([(s * .046, .078, .020), (s * .064, .122, .006)], [(.017, .011), (.002, .002)], 6, FEATHER, 8, col=C))
    out.append(sweep([(0, .030, .078), (0, .016, .090), (0, .000, .084)], [(.008, .008), (.007, .007), (.001, .001)], 7, THING, 8, col=DARK))
    return out


def lyre():
    """A tortoise shell, two horns, a yoke, seven strings."""
    shell = ball((0, .095, 0), (.105, .115, .046), 16, THING, col=DARK)
    shell.v[:, 2] = np.minimum(shell.v[:, 2], .018)
    out = [shell, lathe([(.001, .0), (.090, .0), (.092, -.004)], 30, THING, 'z', PALE, (0, .095, .0215))]
    for s in S:
        out.append(sweep([(s * .070, .165, 0), (s * .125, .250, .006), (s * .120, .345, .004), (s * .085, .420, .010), (s * .105, .470, .024)], [.016, .015, .0125, .010, .004], 10, THING, 34, col=GOLD))
    out.append(sweep([(-.125, .405, .012), (.125, .405, .012)], .0095, 10, THING, 6, col=GOLD))
    out += [lathe([(.001, -.008), (.015, -.007), (.015, .007), (.001, .008)], 12, THING, 'x', GOLD, (s * .128, .405, .012)) for s in S]
    out.append(box(-.045, .055, .018, .045, .066, .034, THING, .003, col=GOLD))
    for i in range(7):
        x = (i - 3) / 3
        out.append(sweep([(x * .036, .060, .034), (x * .058, .405, .022)], .0016, 4, THING, 4, col=PALE))
    return out


def trident():
    out = [sweep([(0, 0, 0), (0, 1.78, 0)], .0145, 10, THING, 20, col=DARK)]
    for y in (.02, .9, 1.42, 1.60):
        out.append(lathe([(.016, -.030), (.022, -.022), (.018, 0), (.022, .022), (.016, .030)], 14, THING, at=(0, y, 0), col=GOLD))
    out.append(sweep([(-.145, 1.95, 0), (-.140, 1.83, 0), (-.085, 1.755, 0), (0, 1.74, 0), (.085, 1.755, 0), (.140, 1.83, 0), (.145, 1.95, 0)], .0155, 10, THING, 40, col=GOLD))
    out.append(sweep([(0, 1.70, 0), (0, 2.06, 0)], .0165, 10, THING, 8, col=GOLD))
    for x, y in ((-.145, 1.94), (.145, 1.94), (0, 2.05)):
        out.append(lathe([(.014, -.02), (.045, -.012), (.030, .030), (.001, .135)], 4, THING, at=(x, y, 0), col=GOLD, sharp=True).scale(1, 1, 1))
    return out


def bolt():
    """Two bundles of flame on one grip, and a jagged heart."""
    out = [lathe([(.016, -.07), (.032, -.055), (.022, 0), (.032, .055), (.016, .07)], 16, THING, col=GOLD)]
    for s in S:
        for i in range(6):
            a = 2 * math.pi * i / 6
            c, k = math.cos(a), math.sin(a)
            out.append(sweep([(c * .018, s * .06, k * .018), (c * .085, s * .15, k * .085), (c * .060, s * .27, k * .060), (c * .012, s * .36, k * .012)], [(.013, .010), (.017, .012), (.013, .010), (.002, .002)], 7, THING, 22, col=GOLD))
        out.append(sweep([(0, s * .06, 0), (.030, s * .16, 0), (-.028, s * .25, .01), (.020, s * .34, 0), (0, s * .50, 0)], [(.020, .014), (.018, .012), (.016, .010), (.012, .008), (.001, .001)], 5, THING, col=PALE, round_=False))
    return out


def things():
    got = {'sandals': sandals(), 'owl': owl(), 'owlHead': owl_head(), 'lyre': lyre(), 'trident': trident(), 'bolt': bolt()}
    for i, n in enumerate(('sandals', 'owl', 'lyre', 'trident', 'bolt')):
        for p in got[n]:
            p.seed = i + 1
    return got


def wings():
    """An open wing for the owl in flight: root at the origin, towards +x."""
    out = []
    for i in range(10):
        t = i / 9
        out.append(sweep([(0, 0, .03 - t * .05), (.10 + .09 * t, .012, .02 - t * .045), (.20 + .22 * (1 - t) ** .6, 0, .05 - .24 * t)], [(.016, .004), (.030, .004), (.006, .002)], 6, FEATHER, 10, col=(.70, .58, .42)))
    return out
