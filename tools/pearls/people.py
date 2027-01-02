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


def leila():
    d = np.random.default_rng(12)
    dark = (.16, .12, .13)
    out = as_([G.robe([(.05, .24, .20, .02), (.10, .30, .25, .02), (.32, .285, .235, .01), (.66, .225, .185, 0), (.94, .185, .140, 0), (1.06, .155, .115, 0)], 26, 2, deep=.045), G.robe([(1.04, .152, .114, 0), (1.18, .152, .114, .004), (1.32, .178, .130, .008), (1.44, .165, .100, 0), (1.49, .120, .082, -.002)], 15, 5, n=30, deep=.012)], CLOTH, WHITE)
    out += as_([G.robe([(.94, .196, .152, 0), (1.00, .190, .146, 0), (1.08, .166, .126, 0)], 9, 7, n=16, deep=.018), G.drape([(.10, 1.02, .145), (.14, .85, .19), (.13, .62, .215), (.16, .42, .24)], .045, 4, 3)], CLOTH, (.72, .70, .72))
    out += as_(G.feet(), SKIN, BROWN)
    out += as_(G.body(G.arm([(-.185, 1.46, 0), (-.41, 1.66, .03), (-.25, 1.88, .05), (-.175, 1.93, .04)], 1, .86), G.arm([(.185, 1.46, 0), (.39, 1.70, .0), (.25, 1.95, .03), (.17, 2.0, .03)], -1, .86), True), SKIN, FAIR)
    out += as_(G.head(True), SKIN, FAIR) + as_(G.hair(d, 'long'), HAIR, dark)
    for s in S:                                     # bracelets
        a = np.linspace(0, 2 * math.pi, 16)
        out.append(sweep(np.stack([s * .30 + np.cos(a) * .043, 1.83 + np.sin(a) * .03, .04 + np.sin(a) * .043], 1), .009, 6, SHELL, col=GOLD))
    lips = ball((0, 1.672, .097), (.018, .007, .006), 8, SKIN, col=(.70, .22, .20))
    return out + [lips]


def veil():
    """A sheet held over her head; the wind has the loose end. uv.y grows with how free it is."""
    nu, nv = 120, 44
    top = spline([(-1.02, 1.70, -.16), (-.78, 2.02, -.14), (-.46, 2.10, -.08), (-.18, 1.97, .02), (.0, 2.02, -.02), (.17, 2.04, .02), (.38, 1.98, -.02), (.50, 1.70, -.06), (.47, 1.42, -.05)], nu)
    low = spline([(-.98, 1.52, -.24), (-.84, 1.10, -.34), (-.62, .74, -.36), (-.42, .52, -.34), (-.12, .50, -.36), (.14, .44, -.34), (.36, .40, -.24), (.50, .48, -.12), (.52, .72, -.04)], nu)
    u, rows, uv = np.linspace(0, 1, nu), [], []
    for t in np.linspace(0, 1, nv):
        belly = math.sin(math.pi * t) * .16
        fold = np.sin(u * 62 + 1.8 * np.sin(t * 2 + u * 5)) * .5 + np.sin(u * 23 + t * 2.4) * .5
        r = top * (1 - t) + low * t
        r[:, 2] += -belly + fold * (.012 + .050 * t)
        r[:, 0] += -belly * .7 * (1 - u) + np.cos(u * 41 + t) * .016 * t
        rows.append(r)
        free = t * (.35 + .65 * np.abs(u - .55) * 2)
        uv.append(np.stack([u, free], 1))
    return [skin(rows, VEIL, False, False, WHITE, True, np.array(uv))]


def turban(at, col, tail=False):
    x, y, z = at
    out = []
    for i in range(5):
        a = np.linspace(0, 2 * math.pi, 26)
        t = .25 * math.sin(i * 2.1)
        out.append(sweep(np.stack([x + np.cos(a) * (.098 - i * .008), y + .012 + i * .024 + t * .10 * np.cos(a), z + np.sin(a) * (.106 - i * .008)], 1), (.030, .021), 8, CLOTH, col=col))
    out.append(ball((x, y + .09, z), (.075, .05, .08), 10, CLOTH, col=col))
    if tail:
        out.append(G.drape([(x, y + .06, z - .11), (x + .05, y - .08, z - .135), (x + .07, y - .22, z - .15), (x + .05, y - .34, z - .145)], .045, 3, 3))
        as_(out[-1:], CLOTH, (.95, .84, .62))
    return out


def nadir():
    out = []
    for s in S:
        out.append(flesh([sweep([(s * .09, .80, 0), (s * .105, .52, .012), (s * .11, .46, .018), (s * .12, .31, -.02), (s * .13, .12, -.025), (s * .13, .05, -.01)], [.088, .068, .062, .064, .038, .036], 14, n=30), sweep([(s * .13, .10, -.03), (s * .13, .045, .0), (s * .145, .030, .10), (s * .15, .020, .16)], [(.042, .042), (.042, .036), (.044, .026), (.034, .014)], 12, n=16, up=UP)], .010, 2, CLOAK, WINE))
        out += as_([G.robe([(.50, .100, .100, .01), (.56, .135, .125, .01), (.72, .145, .135, 0), (.90, .12, .12, 0)], 9, 3 + s, n=24, deep=.035).move(s * .09)], CLOTH, WINE)
    out += as_([G.robe([(.84, .195, .150, 0), (.94, .182, .138, 0), (1.05, .160, .118, 0), (1.20, .176, .126, 0), (1.36, .212, .134, 0), (1.47, .190, .104, -.004), (1.54, .085, .072, -.012)], 14, 4, n=50, deep=.016)], CLOTH, INKY)
    out += as_([G.robe([(.96, .188, .146, 0), (1.01, .182, .140, 0), (1.06, .170, .126, 0)], 7, 7, n=12, deep=.016)], CLOTH, (.62, .36, .22))
    out += as_([G.drape([(-.16, 1.50, .05), (-.15, 1.53, -.06), (-.04, 1.46, -.125), (.08, 1.42, -.135), (.15, 1.50, -.07), (.16, 1.50, .05)], .085, 2, 5)], CLOTH, WHITE)
    out += as_(G.head(False), SKIN, BROWN) + turban((0, 1.775, -.004), WHITE, True)
    return out


def nadir_arms():
    """Both arms, turning about the shoulders: the origin is between them, 1.46 up."""
    out = []
    for s in S:
        limb, fingers = G.arm([(s * .205, 1.46, 0), (s * .43, 1.60, .10), (s * .53, 1.87, .20), (s * .56, 1.97, .24)], -s, .96)
        skin_ = flesh(limb[:4], .011, 2, SKIN, BROWN)
        sleeve = flesh([sweep([(s * .15, 1.455, -.01), (s * .25, 1.485, .02), (s * .43, 1.60, .10), (s * .515, 1.82, .18)], [.092, .086, .070, .050], 14, n=30)], .013, 2, CLOAK, INKY)
        rough(sleeve, .012, 16, 5)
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
    coat = (INKY, OLIVE, WINE)[k]
    lean = (-.12, -.04, -.20)[k]
    knee = ((.46, .30), (.36, .44), (.40, .18))[k]
    body = [ball((0, .20, 0), (.27, .22, .25)), sweep([(0, .20, 0), (0, .50, lean * .6), (0, .80, lean)], [(.24, .20), (.23, .17), (.20, .13)], 16, n=14), ball((0, .86, lean), (.13, .08, .09))]
    for i, s in enumerate(S):
        h = knee[i]
        body += [sweep([(s * .12, .18, .05), (s * .20, h, .42), (s * .19, .10, .74 - h * .3)], [.13, .115, .075], 12, n=18), sweep([(s * .21, .80, lean), (s * .32, .52, lean + .12), (s * .17, h + .10, .34)], [.085, .078, .055], 12, n=18)]
    cloak = flesh(body, .020, 4, CLOAK, coat)
    rough(cloak, .030, 7, k + 2)
    fold = np.sin(cloak.v[:, 0] * 34 + cloak.v[:, 1] * 13 + 5 * noise3(cloak.v, 3, k, 2))
    cloak.v += normals(cloak) * (fold * .010)[:, None]
    hands = [ball((s * .16, knee[i] + .10, .38), (.045, .030, .055), 10, SKIN, col=BROWN) for i, s in enumerate(S)]
    feet = [ball((s * .19, .06, .80 - knee[i] * .3), (.045, .04, .10), 10, SKIN, col=BROWN) for i, s in enumerate(S)]
    top = as_(G.head(False), SKIN, BROWN) + as_(G.beard(d, (.4, .9, .1)[k]), HAIR, ((.80, .78, .74), (.20, .17, .16), (.55, .52, .50))[k])
    top += turban((0, 1.765, -.004), WHITE) + [lathe([(.080, 1.80), (.078, 1.90), (.062, 1.925), (.001, 1.925)], 24, CLOTH, col=RED)]
    for p in top:
        p.turn('y', (.25, -.3, .1)[k], (0, 1.6, 0)).turn('x', (-.12, -.05, -.2)[k], (0, 1.55, 0)).move(0, -.63, lean + .01)
    shawl = as_([G.drape([(-.20, .84, lean + .06), (-.14, .92, lean - .07), (.02, .94, lean - .10), (.16, .90, lean - .05), (.17, .76, lean + .12), (.08, .62, lean + .22)], .07, 2, 4)], CLOTH, WHITE)
    return [cloak, *hands, *feet, *top, *shawl]
