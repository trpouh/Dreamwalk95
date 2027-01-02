"""Leila under her veil, Nadir with his arms up, and the fishermen by the fire."""
import math
import sys
import numpy as np
from sculpt import *  # noqa: F403
from kinds import *  # noqa: F403
import gods as G

S = (-1, 1)


def as_(pieces, kind, col):
    for p in pieces:
        p.kind = kind
        p.paint(col)
    return pieces


def swathe(path, w, seed, folds=7, n=110):
    """A band of cloth laid along a path, in soft folds, clear of what is under it."""
    path = spline(path, n)
    d = unit(np.gradient(path, axis=0))
    u, rows = np.linspace(-1, 1, folds * 9), []
    for p, t, k in zip(path, d, np.linspace(0, 1, n)):
        out = unit(p * A(1, 0, 1) + A(0, 0, .02))
        side = unit(np.cross(t, out))
        fold = .5 + .5 * np.sin(u * math.pi * folds / 2 + seed + k * 1.5 + .8 * math.sin(k * 7 + seed))
        rows.append(p + np.outer(u * w * (1 + .07 * math.sin(k * 11 + seed)), side) + np.outer(.016 + (.016 * fold) * (1 - u ** 4) - .020 * u ** 8, out))
    return skin(rows, CLOTH, False, False)


def face(skin_, brow, lip, woman=False):
    """A head with eyes that look, brows and a mouth: the marble ones of Olympus have none of it."""
    out = as_(G.head(woman), SKIN, skin_)
    for p in out[1:]:
        p.paint((.80, .75, .68))
    c = A(0, 1.735, .012)
    for s in S:
        x = s * .0315
        out.append(ball(c + A(x, .0045, .0872), (.0068, .0072, .0042), 10, SKIN, col=(.10, .07, .06)))
        arc = [c + A(x + k * .0180, .0045 + .0105 * (1 - k * k) - (.002 if k * s > 0 else .001), .0870 - .0070 * k * k) for k in np.linspace(-1, 1, 7)]
        out.append(sweep(arc, [(.0012, .0016), (.0026, .0024), (.0032, .0028), (.0034, .0030), (.0032, .0028), (.0026, .0024), (.0012, .0016)], 6, HAIR, 14, col=(.10, .07, .07)))
        out.append(sweep([c + A(s * .012, .028, .097), c + A(s * .030, .036, .093), c + A(s * .053, .027, .074)], [(.0030, .0030), (.0042, .0034), (.0012, .0014)], 6, HAIR, 12, col=brow))
    w = .0235 if woman else .025
    out.append(sweep([c + A(-w, -.0570, .0795), c + A(-w * .35, -.0535, .0905), c + A(0, -.0550, .0915), c + A(w * .35, -.0535, .0905), c + A(w, -.0570, .0795)], [(.0012, .0014), (.0034, .0034), (.0028, .0032), (.0034, .0034), (.0012, .0014)], 7, SKIN, 16, col=lip))
    out.append(sweep([c + A(-w * .8, -.0590, .0800), c + A(0, -.0655, .0895), c + A(w * .8, -.0590, .0800)], [(.0012, .0014), (.0044, .0042), (.0012, .0014)], 7, SKIN, 14, col=tuple(k * 1.12 for k in lip)))
    return out


def leila():
    d = np.random.default_rng(12)
    dark = (.15, .10, .10)
    band = lambda y0, y1: (lambda v: np.where(((v[:, 1] > y0) & (v[:, 1] < y1) & (noise3(v * A(1, 2.2, 1), 26, 5, 1) > .47))[:, None], A(.34, .30, .36), A(*WHITE)))
    # wide trousers, gathered at the ankle, one foot before the other
    out = []
    for s, z in ((-1, .075), (1, -.015)):
        leg = G.robe([(.085, .060, .062, z), (.115, .098, .096, z), (.17, .128, .124, z), (.34, .140, .136, z * .8), (.62, .140, .138, z * .4), (.86, .132, .135, 0), (1.00, .110, .118, 0)], 11, 5 + s, n=70, deep=.046).move(s * .088)
        rough(leg, .007, 9, 3 + s)
        as_([leg], CLOTH, band(.12, .22))
        out.append(leg)
    out += as_([G.robe([(.74, .214, .166, .004), (.86, .206, .160, 0), (.98, .176, .134, 0), (1.06, .152, .114, 0)], 19, 2, n=34, deep=.030), G.robe([(1.04, .148, .112, 0), (1.18, .152, .114, .004), (1.30, .176, .132, .010), (1.37, .172, .126, .008), (1.41, .160, .104, 0)], 17, 5, n=34, deep=.016)], CLOTH, WHITE)
    # the front of the bodice crosses, up to one shoulder
    out += as_([swathe([(-.13, 1.08, .085), (-.03, 1.22, .128), (.09, 1.37, .128), (.155, 1.475, .045), (.13, 1.45, -.07)], .060, 2, 5).scale(1.05, 1, 1.08)], CLOTH, WHITE)
    sash = as_([G.robe([(.955, .190, .150, 0), (1.00, .186, .146, 0), (1.06, .170, .130, 0), (1.10, .158, .120, 0)], 8, 7, n=20, deep=.022), swathe([(-.12, 1.02, .125), (-.15, .88, .175), (-.13, .68, .200), (-.16, .50, .215)], .055, 4, 4).scale(1.03, 1, 1.07)], CLOTH, lambda v: np.where((noise3(v * A(1, 2.4, 1), 20, 9, 1) > .56)[:, None], A(.27, .24, .32), np.where((noise3(v, 15, 4, 1) > .60)[:, None], A(.80, .48, .30), A(.90, .86, .78))))
    for p in sash:
        rough(p, .005, 18, 4)
    out += sash
    shoes = G.feet()
    for p, z in zip(shoes, (.075, -.015)):
        p.move(0, 0, z)
    out += as_(shoes, CLOTH, (.62, .36, .24))
    neck = sweep([(0, 1.44, -.006), (0, 1.52, -.004), (.004, 1.60, .006), (.008, 1.65, .012)], [(.088, .060), (.056, .053), (.050, .051), (.046, .048)], 18, n=14)
    left = G.arm([(-.180, 1.455, 0), (-.40, 1.63, .05), (-.215, 1.835, .01), (-.150, 1.880, -.02)], 1, .82)
    left[0].append(neck)
    out += as_(G.body(left, G.arm([(.180, 1.455, 0), (.37, 1.68, .02), (.19, 1.945, .03), (.11, 1.985, .03)], -1, .82), True), SKIN, FAIR)
    top = face(FAIR, dark, (.66, .17, .15), True)
    cap = flesh([ball((0, 1.752, -.004), (.093, .102, .100)), ball((0, 1.690, -.055), (.080, .085, .060))], .009, 2, HAIR, dark)
    cap.v[:, 2] -= smooth(.030, .072, cap.v[:, 2]) * smooth(1.790, 1.756, cap.v[:, 1]) * .07
    top.append(cap)
    for i in range(54):                            # loose hair, most of it behind, some over the shoulder
        t = i / 53
        x = -.088 + .176 * t
        over = False
        end = A(x * 2.2 - .05 + d.uniform(-.05, .05), d.uniform(1.10, 1.24), -.17 + d.uniform(-.03, .02))
        mid = A(x * 1.5, 1.52, -.115)
        if over:
            s = 1 if t > .5 else -1
            mid, end = A(s * .100, 1.55, .035), A(s * d.uniform(.09, .15), d.uniform(1.26, 1.36), .115)
        top.append(sweep([A(x * .8, 1.835 - 3 * x * x, -.02), A(x * 1.12, 1.73, -.062 + .02 * abs(x) * 10), A(x * 1.3, 1.63, -.088 if not over else -.02), mid, (mid + end) / 2 + A(d.uniform(-.02, .02), 0, 0), end], [.010, .014, .015, .014, .011, .002], 6, HAIR, 26, col=tuple(c * d.uniform(.75, 1.35) for c in dark)))
    for p in top:
        p.turn('y', -.28, (0, 1.6, 0)).turn('z', .13, (0, 1.6, 0))
    out += top
    for at, k in ((A(-.235, 1.812, .014), A(.185, .205, -.04)), (A(.205, 1.925, .030), A(-.18, .265, .01))):     # bracelets
        k = unit(k)
        e = unit(np.cross(k, A(0, 0, 1)))
        a = np.linspace(0, 2 * math.pi, 18)
        out.append(sweep(at + np.outer(np.cos(a), e) * .036 + np.outer(np.sin(a), np.cross(k, e)) * .036, .0095, 7, SHELL, col=GOLD))
    return out


def veil():
    """A sheet gathered in both hands over her head; the wind has the loose end. uv.y grows with how free it is."""
    nu, nv = 210, 74
    hands = [A(-.155, 1.90, -.045), A(.115, 2.00, .010)]
    top = spline([(-1.00, 1.60, -.10), (-.88, 1.86, -.16), (-.66, 2.03, -.13), (-.42, 2.05, -.05), (-.155, 1.99, .00), (.0, 2.045, .035), (.115, 2.055, .045), (.27, 1.98, .00), (.38, 1.80, -.03), (.42, 1.55, -.02)], nu)
    low = spline([(-.96, 1.44, -.22), (-.78, 1.16, -.34), (-.60, .92, -.36), (-.44, .74, -.33), (-.26, .84, -.30), (.0, .92, -.28), (.20, .76, -.25), (.33, .60, -.16), (.42, .66, -.04), (.45, .98, .02)], nu)
    u, rows, uv = np.linspace(0, 1, nu), [], []
    for t in np.linspace(0, 1, nv):
        r = top * (1 - t) + low * t
        r[:, 2] -= math.sin(math.pi * t) * .17
        r[:, 0] -= math.sin(math.pi * t) * .10 * (1 - u)
        # folds run away from the hands, and are sharp along the ridge
        fold = np.zeros(nu)
        for k, h in enumerate(hands):
            e = r - h
            far = np.hypot(e[:, 0], e[:, 1])
            a = np.arctan2(e[:, 0], -e[:, 1]) * (5.5 + k * 1.5) + 2.6 * noise3(r, 1.5, 4 + k, 2)
            near = 1 / (.08 + np.linalg.norm(r - hands[k], axis=1)) / sum(1 / (.08 + np.linalg.norm(r - q, axis=1)) for q in hands)
            fold += near * (.5 - .5 * np.cos(a * math.pi) ** 2 * (1 + .5 * np.sin(a * 1.7)) - .25) * np.minimum(.15, far * .30) * (.45 + 1.1 * noise3(r, 2.6, 11 + k, 2))
        fold += (noise3(r, 3.2, 8, 2) - .5) * .09 * (.3 + t)
        fold = np.convolve(np.pad(fold, 4, 'edge'), np.hanning(11)[1:-1] / np.hanning(11).sum(), 'valid')
        r[:, 2] += fold
        r[:, 0] += fold * .25
        rag = (noise3(np.stack([u * 9, u * 0, u * 0], 1), 1, 3, 2) - .5) * .30 * t ** 3
        r[:, 1] += rag
        rows.append(r)
        uv.append(np.stack([u, (.10 + .9 * t) * (.30 + .70 * np.abs(u - .58) * 1.9)], 1))
    return [skin(rows, VEIL, False, False, WHITE, True, np.array(uv))]


def turban(at, col, tail=False):
    x, y, z = at
    out = []
    for i in range(5):
        a = np.linspace(0, 2 * math.pi, 26)
        t = .25 * math.sin(i * 2.1)
        out.append(sweep(np.stack([x + np.cos(a) * (.098 - i * .008), y + .012 + i * .024 + t * .10 * np.cos(a), z + np.sin(a) * (.106 - i * .008)], 1), (.036, .026), 9, CLOTH, col=col))
        rough(out[-1], .007, 22, i)
    out.append(ball((x, y + .055, z), (.108, .085, .114), 10, CLOTH, col=col))
    if tail:
        out.append(swathe([(x, y + .06, z - .11), (x + .05, y - .08, z - .135), (x + .07, y - .22, z - .15), (x + .05, y - .34, z - .145)], .045, 3, 3))
        as_(out[-1:], CLOTH, (.95, .84, .62))
    return out


def nadir():
    out, night = [], (.20, .165, .17)
    hose = (.36, .22, .20)
    # walking up to her: the left leg carries him, the right is still behind
    for s, z in ((-1, .10), (1, -.17)):
        knee, foot = z * .55 + .03, z
        lift = .035 if z < 0 else 0
        out.append(flesh([sweep([(s * .09, .82, 0), (s * .10, .54, knee), (s * .102, .47, knee + .004), (s * .108, .34, (knee + foot) / 2 - .035), (s * .112, .13 + lift, foot - .03), (s * .112, .06 + lift, foot - .02)], [.088, .064, .060, .062, .036, .034], 16, n=34), sweep([(s * .112, .10 + lift, foot - .035), (s * .112, .045 + lift, foot), (s * .124, .030 + lift * .3, foot + .09), (s * .130, .018, foot + .155)], [(.040, .040), (.042, .034), (.042, .024), (.028, .012)], 12, n=16, up=UP)], .010, 2, CLOAK, lambda v: np.where((v[:, 1] < .085)[:, None], A(.34, .17, .12), A(*hose))))
        puff = G.robe([(.55, .072, .072, knee * .8), (.58, .118, .116, knee * .75), (.66, .158, .156, knee * .5), (.78, .162, .160, knee * .2), (.90, .130, .135, 0), (.97, .10, .11, 0)], 9, 3 + s, n=40, deep=.050).move(s * .082)
        rough(puff, .010, 9, 2)
        out += as_([puff], CLOAK, WINE)
    out += as_([G.robe([(.84, .195, .150, 0), (.94, .182, .138, 0), (1.05, .160, .118, 0), (1.20, .176, .126, 0), (1.36, .212, .134, 0), (1.47, .190, .104, -.004), (1.54, .085, .072, -.012)], 13, 4, n=50, deep=.024)], CLOAK, night)
    out += as_([G.robe([(.96, .188, .146, 0), (1.01, .182, .140, 0), (1.06, .170, .126, 0)], 7, 7, n=12, deep=.016)], CLOTH, (.62, .36, .22))
    out += as_([swathe([(-.16, 1.50, .05), (-.15, 1.53, -.06), (-.04, 1.46, -.125), (.08, 1.42, -.135), (.15, 1.50, -.07), (.16, 1.50, .05)], .085, 2, 5)], CLOTH, WHITE)
    out += face(BROWN, INKY, (.46, .24, .20)) + turban((0, 1.775, -.004), WHITE, True)
    # a short cloak off one shoulder
    cape = swathe([(-.10, 1.50, .06), (-.20, 1.50, -.02), (-.17, 1.38, -.13), (-.13, 1.10, -.19), (-.14, .80, -.24), (-.17, .52, -.27)], .135, 6, 7)
    rough(cape, .034, 6, 3)
    out += as_([cape], CLOAK, (.30, .12, .11))
    return out


def nadir_arms():
    """Both arms, turning about the shoulders: the origin is between them, 1.46 up."""
    out = []
    for s in S:
        limb, fingers = G.arm([(s * .205, 1.46, 0), (s * .43, 1.60, .10), (s * .53, 1.87, .20), (s * .56, 1.97, .24)], -s, .96)
        skin_ = flesh(limb[:4], .011, 2, SKIN, BROWN)
        sleeve = flesh([sweep([(s * .15, 1.455, -.01), (s * .25, 1.485, .02), (s * .43, 1.60, .10), (s * .515, 1.82, .18)], [.092, .086, .070, .050], 14, n=30)], .013, 2, CLOAK, (.20, .165, .17))
        rough(sleeve, .020, 13, 5)
        out += [skin_, sleeve, *as_(fingers, SKIN, BROWN)]
        a = np.linspace(0, 2 * math.pi, 16)
        k = unit(A(s * .10, .27, .10))
        e = unit(np.cross(k, A(0, 0, 1)))
        out.append(sweep(A(s * .512, 1.815, .178) + np.outer(np.cos(a), e) * .052 + np.outer(np.sin(a), np.cross(k, e)) * .052, .014, 7, SHELL, col=GOLD))
    for p in out:
        p.move(0, -1.46)
    return out


def fisher(k):
    """Sitting against a stone, wrapped up, looking at her. Faces +z; the sand is y = 0."""
    d = np.random.default_rng(40 + k)
    coat = ((.20, .18, .21), (.30, .30, .17), (.36, .145, .125))[k]
    lean = (-.12, -.04, -.20)[k]
    knee = ((.46, .30), (.36, .44), (.40, .18))[k]
    body = [ball((0, .20, 0), (.27, .22, .25)), sweep([(0, .20, 0), (0, .50, lean * .6), (0, .80, lean)], [(.24, .20), (.23, .17), (.20, .13)], 16, n=14), ball((0, .86, lean), (.13, .08, .09))]
    for i, s in enumerate(S):
        h = knee[i]
        body += [sweep([(s * .12, .18, .05), (s * .20, h, .42), (s * .19, .10, .74 - h * .3)], [.13, .115, .075], 12, n=18), sweep([(s * .21, .80, lean), (s * .32, .52, lean + .12), (s * .17, h + .10, .34)], [.085, .078, .055], 12, n=18)]
    cloak = flesh(body, .0165, 3, CLOAK, coat)
    rough(cloak, .034, 6, k + 2)
    # cloth hangs from shoulders and knees in ridges that run down and across the lap
    v = cloak.v
    a = np.arctan2(v[:, 0], v[:, 2] - .05) * 4.2 + v[:, 1] * 5.5 + 2.6 * noise3(v, 3.2, k, 2)
    cloak.v = v + normals(cloak) * (((1 - np.abs(a % 2 - 1)) ** 1.4 - .4) * .034 * smooth(.03, .25, v[:, 1]))[:, None]
    hands = [ball((s * .16, knee[i] + .10, .38), (.045, .030, .055), 10, SKIN, col=BROWN) for i, s in enumerate(S)]
    feet = [ball((s * .19, .06, .80 - knee[i] * .3), (.045, .04, .10), 10, CLOAK, col=(.30, .18, .13)) for i, s in enumerate(S)]
    top = face(BROWN, (.30, .26, .24), (.44, .23, .19)) + as_(G.beard(d, (.4, .9, .1)[k]), HAIR, ((.80, .78, .74), (.20, .17, .16), (.55, .52, .50))[k])
    top += turban((0, 1.765, -.004), WHITE) + [lathe([(.080, 1.80), (.078, 1.90), (.062, 1.925), (.001, 1.925)], 24, CLOTH, col=RED)]
    for p in top:
        p.turn('y', (.25, -.3, .1)[k], (0, 1.6, 0)).turn('x', (-.12, -.05, -.2)[k], (0, 1.55, 0)).move(0, -.63, lean + .01)
    shawl = as_([swathe([(-.20, .84, lean + .06), (-.14, .92, lean - .07), (.02, .94, lean - .10), (.16, .90, lean - .05), (.17, .76, lean + .12), (.08, .62, lean + .22)], .07, 2, 4)], CLOTH, WHITE)
    return [cloak, *hands, *feet, *top, *shawl]
