"""The mushrooms, the hall, the balcony house, the arcade, and what people left."""
import math
import random
import numpy as np
from mesh import Part, curve, TAU
from terrain import fbm, smooth, base, height, STONE_Y
import plan as P

HAT = [(0, .60), (.13, .575), (.28, .45), (.48, .27), (.72, .12), (.92, .02), (1, -.1), (.98, -.19), (.9, -.25), (.8, -.25), (.6, -.205), (.38, -.155), (.345, -.17), (.34, -.31)]
BUN = [(0, .47), (.3, .44), (.6, .33), (.84, .13), (.97, -.08), (1, -.2), (.95, -.32), (.84, -.37), (.64, -.33), (.44, -.27), (.40, -.29), (.395, -.42)]
FLAT = [(0, .5), (.3, .46), (.6, .33), (.85, .12), (.985, -.06), (1, -.16), (.94, -.24), (.82, -.265), (.6, -.21), (.40, -.14), (.365, -.16), (.36, -.30)]
LID = [(0, .44), (.2, .40), (.45, .26), (.75, .1), (.95, -.03), (1, -.12), (.95, -.19), (.84, -.215), (.6, -.17), (.39, -.12), (.355, -.14), (.35, -.27)]


def wave(seed, amp, R):
    """Hand-made, slightly sagging outline."""
    def f(A, r, y):
        k = smooth(.15, 1, r / R)
        x, z = np.cos(A), np.sin(A)
        n = fbm(x * 1.6 + seed, z * 1.6 + 9, 3, seed) - .5
        n2 = fbm(x * 7 + seed, z * 7 + y * .3, 3, seed + 5) - .5
        return r * (1 + n * amp * k) + n2 * .012 * R * k, y + n * amp * R * .55 * k
    return f


def cap(p, s, prof, mat, seed, cols, rows, amp=.13, gills=150):
    q = curve(np.array(prof) * s.R, rows)
    rim = int(np.argmax(q[:, 0]))
    r_in = q[-1, 0]
    w = wave(seed, amp, s.R)
    # rows of shingles overlap like roof slates
    if mat == 'shingle':
        l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        step = (l / .62) % 1
        up = smooth(s.R, s.R * .75, q[:, 0])[:, None] * np.where(np.arange(rows) < rim, 1, 0)[:, None]
        q = q + up * np.stack([step * .02, step * .10], 1)
    p.lathe(q[:rim + 6], s.c, mat, cols, local=True, wave=w)
    p.lathe(q[rim + 5:], s.c, 'gill', cols, local=True, wave=w)
    # gills: thin blades under the cap
    under = q[rim + 6:]
    under = under[:int(np.argmax(under[:, 0] < s.R * .45))]
    a = np.arange(gills) / gills * TAU
    for i, ang in enumerate(a):
        u = under if i % 2 == 0 else under[:max(4, int(len(under) * .55))]
        u = u[::max(1, len(u) // 9)]
        t = np.linspace(0, 1, len(u))
        drop = s.R * .035 * np.sin(np.pi * np.clip(t * .9 + .08, 0, 1)) ** .6
        A = np.full(len(u), ang)
        r, y = w(A, u[:, 0], u[:, 1])
        top = np.stack([s.x + r * np.sin(ang), s.y + y + .05, s.z + r * np.cos(ang)], 1)
        low = top - np.stack([0 * drop, drop + .05, 0 * drop], 1)
        P2 = np.stack([low, top])
        p.grid(P2, P2[..., [0, 2]] - np.array([s.x, s.z]), 'gill')
    return q, r_in


def trunk(p, s, top, r_top, r_base, mat='stem', cols=72, roots=7, seed=0, keep=None, spread=1.0, rows=None):
    n = rows or max(24, int((top - s.base) / .45))
    y = np.linspace(top, s.base - 2.2, n)
    t = np.clip((y - s.base) / (top - s.base), 0, 1)
    r = r_base + (r_top - r_base) * t ** .7 - .1 * r_base * np.sin(np.pi * np.clip(t, 0, 1))

    def w(A, rr, yy):
        t = np.clip((yy + s.y - s.base) / (top - s.base), 0, 1)
        low = (1 - t) ** 4
        lobes = np.abs(np.cos(A * roots / 2 + seed)) ** 3
        n1 = fbm(np.cos(A) * 2.2 + seed, np.sin(A) * 2.2 + yy * .12, 4, seed + 3) - .5
        n2 = fbm(A * 9, yy * .35, 3, seed + 4) - .5
        return rr * (1 + low * lobes * .38 * spread + n1 * .22) + n2 * .22, yy
    p.lathe(np.stack([r, y - s.y], 1), s.c, mat, cols, wave=w, keep=keep)


def windows(p, s, r, y, h, n, width, seed, gap=.35):
    """A drum of small bright windows between dark posts."""
    R = random.Random(seed)
    for i in range(n):
        a = i / n * TAU
        if R.random() < .16:
            continue
        hh = h * R.choice((1, 1, .82, .7))
        t = np.array((-1, -.96, -.55, 0, .55, .96, 1)) * width / 2
        arch = hh * np.array((.7, .74, .93, 1, .93, .74, .7))
        x, z = np.sin(a), np.cos(a)
        low = np.stack([s.x + x * r + z * t, np.full(7, y), s.z + z * r - x * t], 1)
        up = low + np.stack([0 * arch, arch, 0 * arch], 1)
        p.grid(np.stack([up, low]), np.stack([np.stack([t + i * 3, arch], 1), np.stack([t + i * 3, 0 * t], 1)]), 'window', flip=True)
    # posts
    for i in range(n):
        a = (i + .5) / n * TAU
        c = np.array([s.x + np.sin(a) * (r + .05), y + h / 2, s.z + np.cos(a) * (r + .05)])
        p.box(c, (TAU * r / n - width + .04, h * 1.25, .26), 'stem', yaw=a)


def ring(p, s, y, prof, mat, cols=72):
    p.lathe(np.array(prof, float), (s.x, y, s.z), mat, cols)


def tendrils(p, s, r0, r1, y, n, seed, long=(1, 4)):
    R = random.Random(seed)
    for _ in range(n):
        a, r, l = R.uniform(0, TAU), R.uniform(r0, r1), R.uniform(*long)
        x, z = s.x + math.sin(a) * r, s.z + math.cos(a) * r
        pts = [(x, y + .4, z)]
        for k in range(1, 5):
            pts.append((x + R.uniform(-.12, .12) * k, y - l * k / 4, z + R.uniform(-.12, .12) * k))
        p.tube(curve(pts, 7), np.linspace(.055, .012, 7), 'root', 4)


def ogive(t, w, h):
    """Height of a pointed arch at t (-1..1) across its half width."""
    return h * (.52 + .48 * (1 - np.abs(t) ** 1.7) ** .8)


def arch_frame(p, c, r, ang, w, h, y0, mat, depth, bands=3):
    """Nested mouldings around a pointed opening in a round wall."""
    for b in range(bands):
        ww, hh, rad = w + .16 + b * .3, h + .2 + b * .42, .17 + .03 * b
        t = np.linspace(-1, 1, 21)
        side = np.linspace(0, .5, 7)[:-1]
        pts = [(-1, k * hh) for k in side] + [(q, ogive(q, ww, hh)) for q in t] + [(1, k * hh) for k in side[::-1]]
        out = []
        for q, y in pts:
            a = ang + q * ww / r
            rr = r + depth - (bands - 1 - b) * .24
            out.append((c[0] + math.sin(a) * rr, y0 + y - .1, c[2] + math.cos(a) * rr))
        p.tube(out, rad, mat, 7)


def village(draft):
    v = Part('village')
    q = .6 if draft else 1
    n = lambda k: int(k * q)

    # ---- the near mushroom ----
    s = P.NEAR
    cap(v, s, HAT, 'shingle', 11, n(160), n(120), .1, 130)
    trunk(v, s, s.y - .30 * s.R + .3, s.r * 1.25, s.r * 1.02, seed=1, cols=56, roots=5)
    # the bowl that carries the windows
    ring(v, s, s.y - .30 * s.R, [(.41 * s.R, .1), (.42 * s.R, -.5), (.36 * s.R, -1.3), (.26 * s.R, -2.5), (s.r * 1.05, -4.2)], 'stem')
    windows(v, s, .36 * s.R, s.y - .285 * s.R, 1.05, 34, .4, 3)
    tendrils(v, s, .3 * s.R, .42 * s.R, s.y - .4 * s.R, 26, 3)
    tendrils(v, s, .9 * s.R, .98 * s.R, s.y - .2 * s.R, 34, 4, (.4, 1.8))

    # ---- the far one ----
    s = P.FAR
    cap(v, s, HAT, 'shingle', 23, n(90), n(70), .1, 80)
    trunk(v, s, s.y - .3 * s.R + .5, s.r * 1.3, s.r, seed=2, cols=36, roots=5)
    ring(v, s, s.y - .3 * s.R, [(.41 * s.R, .1), (.42 * s.R, -.5), (.34 * s.R, -1.5), (s.r * 1.1, -3)], 'stem', 40)
    windows(v, s, .36 * s.R, s.y - .285 * s.R, .95, 24, .4, 5)
    tendrils(v, s, .3 * s.R, .98 * s.R, s.y - .28 * s.R, 40, 6, (1, 4))

    # ---- the great dome ----
    s = P.GREAT
    cap(v, s, BUN, 'dome', 31, n(200), n(110), .1, 170)
    trunk(v, s, s.y - .40 * s.R, s.r * 1.02, s.r * 1.05, seed=3, cols=n(110), roots=9)
    windows(v, s, .42 * s.R, s.y - .40 * s.R, 2.2, 50, .8, 8)
    ring(v, s, s.y - .415 * s.R, [(s.r * .8, .4), (.47 * s.R, .25), (.475 * s.R, -.3), (.44 * s.R, -1.4), (s.r * 1.02, -3.4)], 'stem', 90)
    # lookout ring on its crown, and saplings of its own kind
    ring(v, s, s.y + .455 * s.R, [(3.0, 1.0), (6.6, .8), (6.9, .3), (6.6, -.8)], 'shingle', 80)
    windows(v, s, 6.95, s.y + .455 * s.R - .15, .5, 40, .5, 9)
    for a, r, h in ((-1.35, .62, 3.4), (1.2, .42, 4.6), (2.5, .5, 2.6), (.1, .8, 1.6)):
        x, z = s.x + math.sin(a) * r * s.R, s.z + math.cos(a) * r * s.R
        y = s.y + s.R * float(np.interp(r, [c[0] for c in BUN[:6]], [c[1] for c in BUN[:6]])) - .4
        v.tube([(x, y, z), (x + .15, y + h * .6, z), (x + .1, y + h, z)], .13, 'stem', 6)
        v.lathe(curve([(0, .4), (.5, .25), (1.0, -.05), (.7, -.12), (.1, -.05)], 9) * h / 3.4, (x + .1, y + h, z), 'dome', 14, local=True)

    # ---- the hall ----
    s = P.HALL
    cap(v, s, FLAT, 'dome', 41, n(170), n(96), .1, 150)
    top = s.y - .27 * s.R

    def open_(A, y, pad=.12):
        yy = y + s.y - P.HALL_FLOOR
        hole = np.zeros(A.shape, bool)
        for ang, w, h in P.ARCHES:
            t = ((A - ang + math.pi) % TAU - math.pi) * s.r / (w + pad)
            hole |= (np.abs(t) < 1) & (yy < ogive(np.clip(t, -1, 1), w, h + pad)) & (yy > -.3)
        return ~hole
    trunk(v, s, top, s.r * .98, s.r * 1.02, seed=5, cols=n(240), roots=0, keep=lambda A, y: open_(A, y), spread=0, rows=n(110))
    windows(v, s, .38 * s.R, s.y - .285 * s.R, 1.7, 44, .6, 12)
    ring(v, s, s.y - .31 * s.R, [(s.r * .9, .5), (.44 * s.R, .4), (.45 * s.R, 0), (.4 * s.R, -.7), (s.r * .96, -2.6)], 'stem', 90)
    tendrils(v, s, .42 * s.R, .97 * s.R, s.y - .26 * s.R, 60, 14, (1, 5))
    for ang, w, h in P.ARCHES:
        arch_frame(v, s.c, s.r, ang, w, h, P.HALL_FLOOR, 'archstone', .35)
    # buttress roots that reach out between the arches
    R = random.Random(4)
    mids = [P.FACE - .31, P.FACE + .31, P.FACE - 1.0, P.FACE + 1.0, P.FACE - 1.7, P.FACE + 1.75, P.FACE + 2.5, P.FACE - 2.5]
    for i, a in enumerate(mids):
        reach = (3.2, 3.4, 12, 6, 8, 7, 7, 7)[i]
        pts = []
        for k, (o, hh) in enumerate(((-.7, 15), (-.1, 9.5), (.22 * reach, 5.2), (.55 * reach, 1.9), (reach, -1.2))):
            aa = a + (R.uniform(-.05, .05) - (.14 * k / 4 if i == 2 else 0))
            x, z = s.x + math.sin(aa) * (s.r + o), s.z + math.cos(aa) * (s.r + o)
            g = float(base(np.array(x), np.array(z)))
            pts.append((x, max(g - .6, g + (hh if k > 2 else 0)) if k > 2 else P.HALL_FLOOR + hh, z))
        big = 1.0 if i > 1 else .62
        v.tube(curve(pts, 26), np.linspace(1.15, .55, 26) * big, 'stem', 16, wobble=.13, seed=i)
    # inside
    inner = np.linspace(11.5, -.3, n(70))
    v.lathe(np.stack([np.full(len(inner), P.HALL_R), inner + P.HALL_FLOOR - s.y], 1), s.c, 'inwall', n(200), keep=lambda A, y: open_(A, y), flip=True)
    for ang, w, h in P.ARCHES:   # the thickness of the wall
        t = np.linspace(-1, 1, 25)
        ed = [(-1, k) for k in np.linspace(0, .52 * h, 6)[:-1]] + [(u, ogive(u, w, h)) for u in t] + [(1, k) for k in np.linspace(.52 * h, 0, 6)[1:]]
        g = np.array([[(s.x + math.sin(ang + u * w / s.r) * rr, P.HALL_FLOOR + y, s.z + math.cos(ang + u * w / s.r) * rr) for u, y in ed] for rr in (P.HALL_R - .1, s.r + .45)])
        v.grid(g, np.stack([g[..., 0] + g[..., 2], g[..., 1]], -1), 'archstone', flip=True)
    # vault: ribs rise from the wall and meet in a boss
    vault = curve([(.5, 13.4), (2.5, 12.9), (5, 11.6), (P.HALL_R + .1, 8.7)], 18)
    v.lathe(np.stack([vault[:, 0], vault[:, 1] + P.HALL_FLOOR - s.y], 1), s.c, 'gill', 96, local=True, flip=True)
    for i in range(72):
        a = i / 72 * TAU
        u = vault if i % 2 == 0 else vault[8:]
        up = np.stack([s.x + u[:, 0] * math.sin(a), P.HALL_FLOOR + u[:, 1] + .05, s.z + u[:, 0] * math.cos(a)], 1)
        dn = up - np.array([0, .1, 0]) - np.outer(np.sin(np.linspace(.3, 2.9, len(u))), (0, .55, 0))
        g = np.stack([dn, up])
        v.grid(g, g[..., [0, 2]] - np.array([s.x, s.z]), 'gill')
    for i in range(16):
        a = P.FACE + (i + .5) / 16 * TAU
        if min(abs((a - g + math.pi) % TAU - math.pi) for g, _, _ in P.ARCHES) < .24:
            continue
        x, z = s.x + math.sin(a) * (P.HALL_R - .12), s.z + math.cos(a) * (P.HALL_R - .12)
        v.tube([(x, P.HALL_FLOOR - .1, z), (x, P.HALL_FLOOR + 4.5, z), (x, P.HALL_FLOOR + 9.2, z)], (.36, .24, .3), 'archstone', 8)
        xx, zz = s.x + math.sin(a) * (P.HALL_R - .5), s.z + math.cos(a) * (P.HALL_R - .5)
        v.lathe(curve([(0, .2), (.12, .15), (.17, 0), (.12, -.15), (0, -.2)], 9), (xx, P.HALL_FLOOR + 3.3, zz), 'lamp', 10)
    v.lathe([(P.HALL_R + 1.4, .0), (5.0, .0), (4.8, -.03), (4.75, -.5)][::-1], (s.x, P.HALL_FLOOR + .03, s.z), 'stone', 96, local=True, flip=True)
    v.lathe([(.001, -.12), (1.5, -.1), (3, -.1), (4.9, -.1)], (s.x, P.HALL_FLOOR + .02, s.z), 'mycel', 64, local=True)

    # ---- the balcony house ----
    s = P.HOUSE
    cap(v, s, HAT, 'shingle', 53, n(150), n(110), .1, 130)
    D = P.DECK - s.y

    def door(A, y):
        t = np.abs((A - P.DOOR + math.pi) % TAU - math.pi) * s.r
        return ~((t < .75) & (y > D - .05) & (y < D + 2.5))
    lid = s.y - .3 * s.R + .3
    trunk(v, s, lid, s.r * .98, s.r * .95, seed=7, cols=n(150), roots=0, spread=0, keep=door, rows=n(90))
    windows(v, s, .40 * s.R, s.y - .285 * s.R, .95, 34, .44, 17)
    ring(v, s, s.y - .3 * s.R, [(s.r * .8, .15), (.50 * s.R, .1), (.52 * s.R, -.2), (.47 * s.R, -.8), (s.r * 1.0, -1.7)], 'stem', 80)
    ring(v, s, P.DECK, [(s.r * .9, 0), (P.DECK_R, 0), (P.DECK_R + .1, -.12), (P.DECK_R - .1, -.45), (s.r * 1.25, -1.3), (s.r * .96, -2.8)], 'deck', 90)
    st = P.STAIR
    arc = np.linspace(st['land'], st['a1'] + TAU, 90)     # the rail leaves a gap at the landing
    for a in arc[::2]:
        x, z = s.x + math.sin(a) * (P.DECK_R - .12), s.z + math.cos(a) * (P.DECK_R - .12)
        v.tube([(x, P.DECK, z), (x, P.DECK + .5, z), (x, P.DECK + 1.02, z)], .035, 'root', 5)
    for y in (.55, 1.05):
        v.tube(np.stack([s.x + np.sin(arc) * (P.DECK_R - .12), np.full(90, P.DECK + y), s.z + np.cos(arc) * (P.DECK_R - .12)], 1), .05, 'root', 6)
    # the stairs
    count, rm, wide = 24, (st['r0'] + st['r1']) / 2 - .1, st['r1'] - st['r0'] + .3
    step = (st['a1'] - st['a0']) / count
    for i in range(count + round((st['land'] - st['a1']) / step)):
        a = st['a0'] + step * (i + .5)
        y = s.base + (P.DECK - s.base) * min(1, (i + 1) / count)
        v.box((s.x + math.sin(a) * rm, y - .1, s.z + math.cos(a) * rm), (step * rm + .16, .2, wide), 'deck', yaw=a)
    b = np.linspace(st['a0'], st['land'], 40)
    hy = s.base + (P.DECK - s.base) * np.minimum(1, (b - st['a0']) / (st['a1'] - st['a0']))

    def beam(r, lift, sel, thick):
        v.tube(np.stack([s.x + np.sin(b[sel]) * r, hy[sel] + lift, s.z + np.cos(b[sel]) * r], 1), thick, 'root', 6)
    inner = slice(4, int(np.searchsorted(b, st['a1'])))
    for r, sel in ((st['r1'], slice(None)), (st['r0'], inner)):
        beam(r, 1.0, sel, .05)
        beam(r, -.28, sel, .13)
        for i in range(40)[sel][::3]:
            x, z = s.x + math.sin(b[i]) * r, s.z + math.cos(b[i]) * r
            v.tube([(x, hy[i] - .2, z), (x, hy[i] + .4, z), (x, hy[i] + 1, z)], .032, 'root', 5)
    ends = [(s.x + math.sin(st['land']) * r, P.DECK + 1, s.z + math.cos(st['land']) * r) for r in (st['r1'], rm, P.DECK_R - .12)]
    v.tube(ends, .05, 'root', 6)
    for i in (14, 24, 32, 39):     # props under it
        for r in (st['r0'] + .1, st['r1'] - .1):
            x, z = s.x + math.sin(b[i]) * r, s.z + math.cos(b[i]) * r
            v.tube([(x, y, z) for y in np.linspace(s.base - .6, hy[i] - .25, 6)], .13, 'root', 7)
    for a in P.HANGING:   # the two lamps of the picture
        x, z = s.x + math.sin(a) * P.LAMP_R, s.z + math.cos(a) * P.LAMP_R
        v.tube([(x, P.LAMP_Y + 1.6, z), (x, P.LAMP_Y + .9, z), (x, P.LAMP_Y + .2, z)], .03, 'root', 5)
        v.lathe(curve([(0, .24), (.14, .16), (.2, 0), (.14, -.16), (0, -.24)], 9), (x, P.LAMP_Y, z), 'lamp', 12)
    # the room
    v.lathe([(P.ROOM_R, 3.0), (P.ROOM_R, 2), (P.ROOM_R, 1), (P.ROOM_R, 0)], (s.x, P.DECK, s.z), 'inwall', n(120), flip=True,
            keep=lambda A, y: ~((np.abs((A - P.DOOR + math.pi) % TAU - math.pi) * s.r < .75) & (y < 2.4)))
    v.lathe([(.01, 3.9), (2, 3.6), (P.ROOM_R + .05, 2.95)], (s.x, P.DECK, s.z), 'gill', 60, local=True, flip=True)
    v.lathe([(.001, .02), (2, .02), (s.r + .3, .02)], (s.x, P.DECK, s.z), 'deck', 60, local=True)
    for sg in (-1, 1):   # door posts
        a = P.DOOR + sg * .8 / s.r
        g = [(s.x + math.sin(a) * r, P.DECK + 1.22, s.z + math.cos(a) * r) for r in (P.ROOM_R, s.r + .35)]
        v.box(np.mean(g, 0), (.16, 2.5, 1.35), 'archstone', yaw=a)
    a = P.DOOR
    v.box((s.x + math.sin(a) * 4.45, P.DECK + 2.52, s.z + math.cos(a) * 4.45), (1.75, .2, 1.35), 'archstone', yaw=a)
    v.lathe([(.02, .06), (1.25, .06), (1.3, 0), (1.2, -.07), (.1, -.08)], (s.x, P.DECK + .78, s.z), 'wood', 40, local=True)
    v.tube([(s.x, P.DECK, s.z), (s.x, P.DECK + .4, s.z), (s.x, P.DECK + .75, s.z)], (.34, .16, .3), 'wood', 10)
    for i in range(6):
        a = i / 6 * TAU + .3
        x, z = s.x + math.sin(a) * .92, s.z + math.cos(a) * .92
        v.lathe([(.16, .02), (.1, .0), (0.01, .0)][::-1], (x, P.DECK + .85, z), 'tin', 14, local=True)
        x, z = s.x + math.sin(a) * 1.9, s.z + math.cos(a) * 1.9
        v.lathe(curve([(.01, .46), (.2, .45), (.27, .38), (.14, .28), (.1, .1), (.18, 0)], 10), (x, P.DECK, z), 'fungus', 14, local=True)
    v.tube([(s.x, P.DECK + 3.8, s.z), (s.x, P.DECK + 3, s.z), (s.x, P.DECK + 2.3, s.z)], .02, 'root', 4)
    v.lathe(curve([(0, .2), (.13, .14), (.18, 0), (.13, -.14), (0, -.2)], 9), (s.x, P.DECK + 2.1, s.z), 'lamp', 12)

    # ---- the arcade ----
    s = P.ARCADE
    cap(v, s, LID, 'shingle', 67, n(130), n(90), .1, 120)
    platform = P.at(2155, 345, 86)[1]
    trunk(v, s, s.y - .24 * s.R + .4, s.r * 1.1, s.r, seed=9, cols=60, roots=6)
    windows(v, s, .37 * s.R, s.y - .26 * s.R, 1.6, 36, .66, 21)
    ring(v, s, s.y - .275 * s.R, [(s.r * .8, .2), (.43 * s.R, .1), (.44 * s.R, -.3), (s.r * 1.02, -1.8)], 'stem', 80)
    ring(v, s, platform, [(3, .5), (10.4, .25), (11, -.1), (10.6, -.8), (8.6, -2.2), (s.r, -4)], 'stem', 90)
    for i in range(12):
        a, b2 = i / 12 * TAU, (i + 1) / 12 * TAU
        r = 9.3
        x, z = s.x + math.sin(a) * r, s.z + math.cos(a) * r
        g = float(base(np.array(x), np.array(z)))
        v.tube([(x, y, z) for y in np.linspace(g - 1, platform - 1, 12)], np.interp(np.linspace(0, 1, 12), [0, .1, .8, 1], [1.15, .8, .7, 1.0]), 'stone', 12, wobble=.06, seed=i)
        t = np.linspace(0, 1, 17)
        yy = platform - 7.4 + ogive(t * 2 - 1, 1, 6.2)
        for o in (0, .55):
            v.tube(np.stack([s.x + np.sin(a + (b2 - a) * t) * (r + o * .3), yy + o, s.z + np.cos(a + (b2 - a) * t) * (r + o * .3)], 1), .42, 'stone', 8, wobble=.05)
        ta = np.linspace(a, b2, 9)
        up = np.stack([s.x + np.sin(ta) * r, np.full(9, platform - .6), s.z + np.cos(ta) * r], 1)
        lo = up.copy()
        lo[:, 1] = platform - 7 + ogive(np.linspace(-1, 1, 9), 1, 6.2) + .3
        v.grid(np.stack([up, np.minimum(lo, up)]), np.stack([np.stack([ta * r, up[:, 1]], 1), np.stack([ta * r, lo[:, 1]], 1)]), 'stone', flip=True)
    tendrils(v, s, .3 * s.R, .98 * s.R, s.y - .2 * s.R, 40, 24, (.6, 3))
    return v


def helmet(p, c, yaw, r=.2, tilt=0.0, mat='helmet'):
    prof = curve([(0, 1.0), (.55, .85), (.93, .4), (1.0, -.05), (.92, -.5), (.72, -.82), (.78, -.95), (.7, -1.0)], 18) * r
    p.lathe(prof, c, mat, 26)
    # visor: a dark bubble at the front
    u = np.linspace(-1.05, 1.05, 15)
    w = np.linspace(.62, -.45, 9)
    g = np.array([[(c[0] + math.sin(yaw + a) * math.cos(b) * r * 1.03, c[1] + math.sin(b) * r * 1.03, c[2] + math.cos(yaw + a) * math.cos(b) * r * 1.03) for a in u] for b in w])
    p.grid(g, np.stack(np.meshgrid(u, w), -1), 'visor', flip=True)
    for k in (-1.12, 1.12):
        p.tube([(c[0] + math.sin(yaw + k) * math.cos(b) * r * 1.05, c[1] + math.sin(b) * r * 1.05, c[2] + math.cos(yaw + k) * math.cos(b) * r * 1.05) for b in np.linspace(.75, -.6, 9)], .016, mat, 5)


def lantern(p, c):
    x, y, z = c
    p.lathe(curve([(0, .085), (.05, .07), (.062, 0), (.05, -.07), (0, -.085)], 9), c, 'lantern', 10)
    for k in (-.1, .1):
        p.lathe([(.01, .025), (.07, .012), (.075, -.02), (.01, -.02)], (x, y + k, z), 'tin', 12)
    for a in range(4):
        q = a / 4 * TAU
        p.tube([(x + math.sin(q) * .07, y - .1, z + math.cos(q) * .07), (x + math.sin(q) * .072, y, z + math.cos(q) * .072), (x + math.sin(q) * .07, y + .1, z + math.cos(q) * .07)], .006, 'tin', 4)
    p.tube([(x - .06, y + .1, z), (x - .04, y + .18, z), (x, y + .2, z), (x + .04, y + .18, z), (x + .06, y + .1, z)], .006, 'tin', 4)


def figure(p, c, yaw, seed):
    """A walker's suit, still standing. `yaw` is the way it faces, from south."""
    f, s = np.array([math.sin(yaw), 0, math.cos(yaw)]), np.array([math.cos(yaw), 0, -math.sin(yaw)])
    o = np.array(c, float)
    W = lambda a, y, b: o + s * a + np.array([0, y, 0]) + f * b
    p.tube(curve([W(0, .82, 0), W(0, 1.0, .01), W(0, 1.2, .0), W(0, 1.38, .0), W(0, 1.5, .01)], 12), np.interp(np.linspace(0, 1, 12), [0, .2, .6, .85, 1], [.185, .19, .225, .2, .1]), 'cloth', 14, wobble=.05, seed=seed)
    p.tube([W(0, .8, 0), W(0, .86, 0), W(0, .92, 0)], (.18, .2, .2), 'strap', 14)
    for k, st in ((-1, .1), (1, -.13)):
        p.tube(curve([W(.1 * k, .92, 0), W(.12 * k, .5, st * .7 + .04), W(.12 * k, .22, st - .01), W(.12 * k, .06, st)], 12), np.interp(np.linspace(0, 1, 12), [0, .5, .8, 1], [.125, .095, .085, .095]), 'cloth', 10, wobble=.07, seed=seed + k)
        p.tube(curve([W(.12 * k, .07, st - .1), W(.12 * k, .07, st + .04), W(.12 * k, .05, st + .2)], 6), (.055, .085, .09, .085, .075, .04), 'strap', 9, caps=True)
        el = .1 if k > 0 else .0
        p.tube(curve([W(.2 * k, 1.38, 0), W(.29 * k, 1.12, -.02 + el * .3), W(.31 * k, .92, .05 + el)], 10), np.linspace(.085, .06, 10), 'cloth', 9, wobble=.07, seed=seed + 3 * k)
        p.tube([W(.31 * k, .92, .05 + el), W(.315 * k, .85, .07 + el), W(.315 * k, .79, .08 + el)], (.05, .058, .03), 'strap', 8, caps=True)
    p.box(W(0, 1.2, -.24), (.34, .44, .16), 'strap', yaw=yaw)
    p.tube([W(-.13, 1.42, -.24), W(0, 1.46, -.26), W(.13, 1.42, -.24)], .055, 'cloth', 8, caps=True)
    helmet(p, W(0, 1.66, .01), yaw, .19)
    l = W(-.33, .62, .1)
    lantern(p, l)
    # what holds it up
    R = random.Random(seed)
    for i in range(22):
        a = R.uniform(0, TAU)
        d, h = R.uniform(.35, .9), R.uniform(.3, 1.45)
        q = o + np.array([math.sin(a) * d, 0, math.cos(a) * d])
        g = float(base(np.array(q[0]), np.array(q[2])))
        e = o + np.array([math.sin(a) * .15, h, math.cos(a) * .15])
        p.tube(curve([(q[0], g - .05, q[2]), (q + e) / 2 + np.array([0, -.12, 0]), e], 7), np.linspace(.016, .006, 7), 'thread', 4)
    for i in range(9):
        a, h = R.uniform(0, TAU), R.uniform(.9, 1.6)
        e = o + np.array([math.sin(a) * .2, h, math.cos(a) * .2])
        r = R.uniform(.02, .05)
        p.lathe(curve([(0, .6), (.7, .35), (1, -.1), (.6, -.25), (.1, -.1)], 7) * r, e, 'fungus', 9, local=True)
    return l


def props(draft):
    p = Part('props')
    lamps = []
    R = random.Random(12)
    g = lambda x, z: float(base(np.array(float(x)), np.array(float(z))))
    for i, (c, yaw) in enumerate(P.FIGURES):
        lamps.append([round(float(q), 2) for q in figure(p, (c[0], g(c[0], c[2]), c[2]), yaw, i + 1)])

    # flat stones
    for i, (x, z, r) in enumerate(P.STONES):
        def w(A, rr, y, i=i, r=r):
            k = .82 + .34 * fbm(np.cos(A) * 1.4 + i * 3, np.sin(A) * 1.4, 3, i)
            return rr * k, y + (fbm(np.cos(A) * rr + i, np.sin(A) * rr, 3, i + 50) - .5) * .12
        p.lathe(curve([(.02, .24), (r * .5, .25), (r * .86, .2), (r * 1.0, .05), (r * 1.08, -.35), (r * 1.1, -.9)], 14), (x, STONE_Y[i] + .08, z), 'stone', 34, local=True, wave=w)

    # the camp: a tent folded flat, six cups around a dead stove
    x, z = P.CAMP
    y = g(x, z)
    for k in range(3):
        p.box((x - 1.2, y + .06 + k * .09, z - .6), (1.5 - k * .16, .1, .8 - k * .07), 'cloth', yaw=.5 + k * .06)
    p.tube([(x - 1.9, y + .35, z - .3), (x - 1.2, y + .38, z - .6), (x - .5, y + .35, z - .95)], .03, 'strap', 5)
    p.lathe([(.02, .3), (.16, .3), (.18, .26), (.17, .0)], (x + .5, y, z), 'tin', 14)
    for i in range(6):
        a = i / 6 * TAU
        p.lathe([(.03, .02), (.036, .03), (.045, .1), (.05, .1), (.042, 0)], (x + .5 + math.sin(a) * .8, y, z + math.cos(a) * .8), 'tin', 10)
    p.box((x + 1.7, y + .18, z - .9), (.7, .36, .5), 'wood', yaw=-.4)

    # measuring stakes
    for i, (x, z) in enumerate(P.STAKES):
        y = g(x, z)
        p.box((x, y + .75, z), (.07, 1.7, .05), 'stake', yaw=i * .5)
        p.box((x, y + 1.42, z + .04), (.26, .16, .02), 'tin', yaw=i * .5)

    # six helmets in a row
    for i, (x, z) in enumerate(P.ARCADE_ROW):
        y = g(x, z)
        p.box((x, y + .3, z), (.62, .6, .5), 'stone', yaw=.05 * i)
        helmet(p, (x, y + .79, z), .1 * (i % 3 - 1), .19)

    # little mushrooms everywhere, in families
    spots = []
    while len(spots) < (90 if draft else 210):
        x, z = R.uniform(-22, 58), R.uniform(-88, 8)
        if math.hypot(x, z) < 3 or any(math.hypot(x - s.x, z - s.z) < s.r + 1.5 for s in P.SHROOMS):
            continue
        spots.append((x, z))
    
    for x, z in spots:
        fam = R.randint(2, 6)
        big = R.random() ** 3
        for _ in range(fam):
            a, b = x + R.gauss(0, .3), z + R.gauss(0, .3)
            y = float(height(np.array(a), np.array(b))) - .03
            h = R.uniform(.07, .2) * (1 + big * .8)
            r = h * R.uniform(.22, .42)
            lx, lz = R.uniform(-.15, .15) * h, R.uniform(-.15, .15) * h
            p.tube(curve([(a, y, b), (a + lx * .3, y + h * .5, b + lz * .3), (a + lx, y + h, b + lz)], 5), np.linspace(.1, .06, 5) * h * .8, 'thread', 5)
            p.lathe(curve([(0, .55), (.6, .38), (1, -.1), (.7, -.2), (.12, -.05)], 7) * r, (a + lx, y + h, b + lz), 'fungus', 10, local=True)

    # the dark trunk at the edge of the picture
    c = P.BIGTRUNK
    gy = g(c[0], c[2])
    y = np.linspace(34, -1.6, 90)

    def bark(A, r, yy):
        low = np.clip(1 - (yy + 1) / 5, 0, 1) ** 2.4
        n = fbm(A * 5, yy * .16, 4, 90)
        ridge = np.abs(fbm(np.cos(A) * 5 + 9, np.sin(A) * 5 + yy * .06, 4, 91) - .5)
        return r * (1 + low * (.55 + .6 * np.abs(np.cos(A * 2.5)) ** 2) + (n - .5) * .16) - ridge * .3, yy
    p.lathe(np.stack([np.interp(y, [-1.6, 34], [.92, .6]), y], 1), (c[0], gy, c[2]), 'bark', 110, wave=bark)
    return p, lamps
