"""What stands in Amber Hills: the tower, the singing stones, posts, trees.
TOWER and DOOR are those of src/scenes/amber/layout.ts."""
from creatures import *

TOWERK, FRAME = 0, 1
X, Z, R0, RT, TOP = 66., -205., 52., 45., 320.
FRONT = math.atan2(-.31, .951)
BASE = 18.74            # the ground before the door


def around(a, r, y):
    a, r, y = np.broadcast_arrays(np.asarray(a, float), r, y)
    return np.stack([X + np.sin(a) * r, y, Z + np.cos(a) * r], -1)


def radius(a, y):
    """The bare wall: narrower upwards, wide at the foot, never quite round."""
    a, y = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float))
    t = np.clip(y / TOP, 0, 1)
    flare = 5 * np.exp(-np.maximum(0, y - 14) / 9)
    f = fbm((np.sin(a) * 3 + 109).ravel(), (np.cos(a) * 3 + y * .05 + 100).ravel(), 3, 4).reshape(a.shape)
    return R0 + (RT - R0) * t + flare + (f - .5) * 3.2 * (1 - t * .6)


COURSES = (30, 74, 122, 172, 226, 282)
PIERS = 18


def piers(a, y):
    """Flat ribs between the string courses, and walls that fell in here and there."""
    k = np.cos((a - FRONT) * PIERS)
    inside = np.zeros_like(y)
    for lo, hi in zip(COURSES, COURSES[1:] + (316,)):
        arch = hi - 4 - 5 * np.clip(-k, 0, 1) ** 2        # round heads between the ribs
        inside = np.maximum(inside, (y > lo + 2) * (y < arch) * 1.)
    bay = -1.1 * smooth(.25, .05, k) * inside
    a2 = (np.asarray(a) % (2 * math.pi)) * 50
    hole = smooth(.63, .69, fbm(a2.ravel() * .05 + 300, y.ravel() * .035 + 300, 4, 17).reshape(a.shape))
    return bay - 1.0 * hole


def block(a, y, w, h, out, r, kind=TOWERK, tint=1., ch=.10, lean=0.):
    """One dressed stone on the wall."""
    p = box(-w / 2, 0, -1.2, w / 2, h, out, kind, ch)
    if lean:
        p.turn('z', lean)
    p.turn('y', a)
    return p.move(X + math.sin(a) * r, y, Z + math.cos(a) * r).paint((tint, tint, tint))


def tower():
    d = np.random.default_rng(12)
    S, out = PIERS * 22, []
    ys = np.unique(np.concatenate([np.linspace(0, 1, 90) ** 1.2 * TOP, *[[c + 2, c + 2.05] for c in COURSES], *[np.linspace(h - 9.2, h - 3.8, 7) for h in COURSES[1:] + (316,)]]))
    a = np.linspace(0, 2 * math.pi, S + 1)
    AA, YY = np.meshgrid(a, ys)
    rows = around(AA, radius(AA, YY) + piers(AA, YY), YY)
    out.append(skin(rows, TOWERK, False, False))
    # string courses on corbels, broken in places
    for c in COURSES:
        i = 0
        while i < 120:
            n = int(d.integers(3, 12))
            a0, a1 = 2 * math.pi * i / 120, 2 * math.pi * min(120, i + n) / 120
            i += n
            if d.random() < .14:
                continue
            q = np.linspace(a0 + .0012, a1 - .0012, n * 2 + 1)
            r = radius(q, c)
            sec = ((-1.3, -.2), (1.3, -.2), (1.7, .5), (1.7, 1.3), (.9, 2.0), (-1.3, 2.3))
            rows = [around(q, r + o, c + h) for o, h in sec]
            e = skin(rows, TOWERK, False, False, round_=False, col=(1.5, 1.48, 1.5))
            out.append(e)
            for s in (0, -1):
                pts = np.array([w[s] for w in rows])
                out.append(P(pts, [tuple(range(6)), tuple(range(6))[::-1]][:1], TOWERK, None, (1.3, 1.3, 1.3), False))
        for k in range(PIERS * 4):
            b = 2 * math.pi * k / (PIERS * 4)
            if d.random() < .88:
                out.append(block(b, c - 1.7, .9, 1.6, 1.15, float(radius(b, c)), tint=1.25))
    # single stones: a rough coat at the foot, stray ones higher, more where the wall fell in
    for _ in range(1500):
        b = d.uniform(0, 2 * math.pi)
        y = 9 + 60 * d.random() ** 2.2 if d.random() < .6 else d.uniform(40, 310)
        r = float(radius(b, y) + piers(np.array([b]), np.array([y]))[0])
        out.append(block(b, y, d.uniform(1.0, 3.2), d.uniform(.7, 1.5), d.uniform(.10, .45), r, tint=d.uniform(1.0, 1.75), ch=.12, lean=d.normal(0, .02)))
    # three buttresses, each in steps, with a cap on every step
    for b, w, deep, high in ((1.12, 5, 9, 74), (2.6, 6, 8, 56), (4.4, 5, 10, 92)):
        steps = 4
        for i in range(steps):
            y0, y1 = (0 if i == 0 else 10 + (high - 10) * i / steps), 10 + (high - 10) * (i + 1) / steps
            o, ww = deep * (1 - i / steps * .72), w * (1 - i * .07)
            r = R0 - 1
            u, v = A(math.sin(b), 0, math.cos(b)), A(math.cos(b), 0, -math.sin(b))
            def at(s, y, q, u=u, v=v, r=r):
                return A(X, y, Z) + u * (r + q) + v * s
            o0, o1 = o + 5.5 * (1 - i / steps), o + 4.0 * (1 - i / steps)
            n = max(3, int((y1 - y0) / 2.2))
            for j in range(n):           # course by course, every stone a little off
                ya, yb = y0 + (y1 - y0) * j / n, y0 + (y1 - y0) * (j + 1) / n
                q0 = o0 + (o1 - o0) * j / n
                cuts = np.concatenate([[-ww], np.sort(d.uniform(-ww * .75, ww * .75, 2)), [ww]])
                for s0, s1 in zip(cuts, cuts[1:]):
                    if s1 - s0 < .5:
                        continue
                    k = box(s0 + .03, ya + .03, -6, s1 - .03, yb - .03, q0 + d.uniform(-.18, .18), TOWERK, .14)
                    t = d.uniform(.9, 1.5)
                    k.paint((t, t, t)).turn('y', b)
                    out.append(k.move(X + math.sin(b) * r, 0, Z + math.cos(b) * r))
            top = P([at(-ww - .3, y1, o1 + .5), at(ww + .3, y1, o1 + .5), at(ww + .3, y1 + 3.4, -2), at(-ww - .3, y1 + 3.4, -2), at(-ww - .3, y1 - .7, o1 + .5), at(ww + .3, y1 - .7, o1 + .5), at(ww + .3, y1 - .7, -2), at(-ww - .3, y1 - .7, -2)],
                    [(0, 1, 2, 3), (4, 5, 1, 0), (5, 6, 2, 1), (7, 4, 0, 3), (7, 6, 5, 4)], TOWERK, None, (1.55, 1.5, 1.5), False)
            out.append(top)
    # windows with pointed heads; the ones in front light up, one for every stone that sings
    def window(b, y, w, h, seed):
        r = float(radius(b, y + h / 2)) + .25
        place = lambda p: p.turn('y', b).move(X + math.sin(b) * r, y, Z + math.cos(b) * r)  # noqa: E731
        q = np.linspace(0, 1, 9)
        arc = [(-w + w * math.sin(t * math.pi / 2), h + 1.35 * w * (1 - math.cos(t * math.pi / 2)) ** .85 if False else h + 1.35 * w * math.sin(t * math.pi / 2)) for t in q]
        line = [(-w, 0)] + arc + [(-x, yy) for x, yy in arc[::-1][1:]] + [(w, 0)]
        L = np.array(line)
        glow = P(np.column_stack([L * A(.98, 1), np.full(len(L), .05)]), [tuple(range(len(L)))[::-1]], GLOW, L, None, False, seed)
        parts = [glow]
        for rr, o in ((.20, .75), (.42, .45)):
            parts.append(sweep(np.column_stack([L * A(1 + rr / w, 1), np.full(len(L), o - .2)]), (rr * .9, .42), 4, FRAME, up=A(0, 0, 1), round_=False, square=6))
        parts.append(box(-w * 1.75, -.62, -1, w * 1.75, 0, 1.25, FRAME, .10))
        parts.append(box(-w * 1.35, -1.05, -1, w * 1.35, -.62, .85, FRAME, .10))
        parts.append(box(-.09, 0, -.5, .09, h + w * .9, .42, FRAME, .03))
        for v in np.arange(h * .34, h, h * .33):
            parts.append(box(-w, v - .07, -.5, w, v + .07, .36, FRAME, .03))
        out.extend(place(p) for p in parts)
    for i, (b, y) in enumerate(((-.95, 108), (1.16, 78), (-.35, 62), (.42, 128), (.05, 178))):
        window(FRONT + b, y, 1.25, 5.2, 5 + i)
    for i in range(11):
        window(FRONT + 2 + i * .37, 50 + ((i * 53) % 120), 1.05, 4.6, 11)
    # the door: three arches, one in the other, on columns, with steps before it
    r = float(radius(FRONT, BASE + 5)) + .6
    place = lambda p: p.turn('y', FRONT).move(X + math.sin(FRONT) * r, BASE, Z + math.cos(FRONT) * r)  # noqa: E731
    parts = []
    L = np.array([(-3.4, -2), (-3.4, 6.5)] + [(-3.4 * math.cos(t), 6.5 + 3.9 * math.sin(t)) for t in np.linspace(0, math.pi, 21)[1:-1]] + [(3.4, 6.5), (3.4, -2)])
    parts.append(P(np.column_stack([L, np.full(len(L), 1.)]), [tuple(range(len(L)))[::-1]], GLOW, L, None, False, 10))
    for ri, re, o in ((3.4, 4.5, 1.7), (4.55, 5.7, 2.5), (5.75, 6.7, 3.2)):
        n = 15 + int(ri)
        for i in range(n):                                       # wedge stones
            a0, a1 = math.pi * i / n + .008, math.pi * (i + 1) / n - .008
            e = d.uniform(-.05, .07)
            pr = []
            for zz, c in ((-4, 0), (o + e - .10, 0), (o + e, .10)):
                pr.append([(-math.cos(t) * q, 6.5 + math.sin(t) * q * 1.15, zz) for t, q in ((a0 + c * .2, ri + c), (a0 + c * .2, re - c), (a1 - c * .2, re - c), (a1 - c * .2, ri + c))])
            t = d.uniform(.85, 1.2)
            parts.append(skin(pr, STONE, True, True, round_=False, col=(t, t, t), flip=True))
        m = (ri + re) / 2
        for s in (-1, 1):
            parts.append(box(s * m - .62, -3, -4, s * m + .62, .5, o + .25, STONE, .10))
            parts.append(lathe([(.50, .5), (.60, .6), (.60, .78), (.40, .95), (.38, 5.5), (.44, 5.6), (.60, 6.05), (.66, 6.15), (.66, 6.5)], 16, STONE, at=(s * m, 0, o - .55)))
            parts.append(box(s * m - .55, .5, -4, s * m + .55, 6.5, o - .6, STONE, .05))
    for i in range(5):                                          # steps
        w, z = 5.2 + i * .9, 3.2 + i * 1.0
        for s in np.linspace(-w, w, 6)[:-1]:
            parts.append(box(s + .03, -4, -2, s + w / 2.5 - .03, -.05 - i * .36 + d.uniform(-.03, .03), z + d.uniform(-.06, .06), STONE, .07))
    for s in (-1, 1):                                            # lanterns long cold
        parts += [box(s * 8.2 - .8, -4, 2.4, s * 8.2 + .8, 1.4, 4.0, STONE, .12), lathe([(.45, 1.4), (.30, 1.7), (.26, 4.2), (.55, 4.5), (.62, 4.7), (.62, 4.9)], 12, STONE, at=(s * 8.2, 0, 3.2), sharp=True), lathe([(.5, 4.9), (.42, 5.9), (.72, 5.95), (.05, 7.0), (0, 7.3)], 8, STONE, at=(s * 8.2, 0, 3.2), sharp=True)]
    out += [place(p) for p in parts]
    # the rim of the roof, stone by stone; a field nobody has mown lies inside
    n = 84
    for i in range(n):
        b = 2 * math.pi * (i + .5) / n
        w = 2 * math.pi * RT / n
        h = .72 + (d.uniform(0, .45) if d.random() < .4 else 0)
        p = box(-w / 2 + .03, -2.2, -1.6, w / 2 - .03, h, 1.35 + d.uniform(-.1, .15), STONE, .10)
        out.append(p.turn('y', b + d.normal(0, .008)).move(X + math.sin(b) * RT, TOP, Z + math.cos(b) * RT))
        if i % 2:
            out.append(block(b, TOP - 4.1, 1.2, 1.9, 1.5, RT, STONE))
    # a round hut where the stairs come out
    hut = []
    for j in range(9):
        y, m = j * .5, 17
        for i in range(m):
            b = 2 * math.pi * (i + .5 * (j % 2)) / m
            if abs(math.atan2(math.sin(b), math.cos(b))) < .42 and y < 2.9:
                continue
            w = 2 * math.pi * 3.3 / m
            t = d.uniform(.85, 1.2)
            hut.append(box(-w / 2 + .012, y + .012, -.55, w / 2 - .012, y + .49, .10 + d.uniform(-.03, .04), STONE, .05, col=(t, t, t)).turn('y', b).move(math.sin(b) * 3.3, 0, math.cos(b) * 3.3))
    for s in (-1, 1):
        hut.append(box(s * 1.28 - .22, 0, 2.5, s * 1.28 + .22, 2.75, 3.62, STONE, .05))
    hut += [box(-1.7, 2.75, 2.5, 1.7, 3.2, 3.72, STONE, .07), box(-1.05, 0, 2.5, 1.05, 2.75, 2.85, GLOW, 0, seed=10), lathe([(3.1, 0), (3.1, 4.4)], 24, TOWERK)]
    for j in range(8):                                           # shingles
        t = j / 8
        rr, y = 4.05 * (1 - t) + .25, 4.35 + 3.3 * t
        m = max(7, int(rr * 6.5))
        for i in range(m):
            b = 2 * math.pi * (i + .5 * (j % 2)) / m
            w = 2 * math.pi * rr / m
            q = d.uniform(.7, 1.5)
            hut.append(box(-w / 2 + .01, -.03, -.62, w / 2 - .01, .035, .10 + d.uniform(-.03, .05), BARK, .015, col=(q, q, q * 1.1)).turn('x', .70).turn('y', b).move(math.sin(b) * rr, y, math.cos(b) * rr))
    hut.append(lathe([(.22, 7.5), (.12, 7.9), (.20, 8.1), (.05, 8.4), (.0, 9.2)], 10, STONE))
    out += [q.move(X, TOP, Z - 16) for q in hut]
    return out


def menhir(h, w, lean, carved, seed):
    """A standing stone; with a spiral cut into both faces, when it can sing."""
    d = np.random.default_rng(seed)
    ny, na = (150, 190) if carved else (44, 46)
    f = d.uniform(0, 50)

    def size(t):
        q = spline([(1.0, .55), (1.05, .60), (1.02, .58), (.90, .52), (.74, .44), (.50, .34)], 200)
        i = np.clip(t * 199, 0, 199).astype(int)
        return q[i, 0] * w, q[i, 1] * w
    a = np.linspace(0, 2 * math.pi, na, endpoint=False)
    rows = []
    for t in np.linspace(0, 1, ny):
        hw, hd = size(np.array([t]))
        ca, sa = np.cos(a), np.sin(a)
        k = (np.abs(ca) ** 2.9 + np.abs(sa) ** 2.9) ** (-1 / 2.9)
        y = -1 + (h + 1) * t
        rows.append(np.stack([ca * k * hw + lean * (max(0, y) / h) ** 1.4, np.full(na, y) - .10 * w * (ca * k) ** 2 * (t > .97), -sa * k * hd], 1))
    for s, dy in ((.75, .07), (.4, .11), (.05, .12)):
        c = rows[ny - 1].mean(0)
        rows.append((rows[ny - 1] - c) * A(s, 1, s) + c + A(0, dy * w, 0))
    p = skin(rows, STONE)
    n = normals(p)
    chips = noise3(p.v, 2.1 / w, int(f), 4) - .5
    p.v = p.v + n * (chips * .22 * w + .05 * w * (np.floor(noise3(p.v, 1.2 / w, int(f) + 3, 2) * 6) / 6 - .5))[:, None]
    p.paint(lambda v: np.ones((len(v), 1)) * (.86 + .3 * noise3(v, 3, 2))[:, None])
    out = [p]
    if carved:
        cy = h * .60
        j = np.linspace(0, 46, 420)
        an, r = j * .42, .07 + j * .0128
        for s in (-1, 1):
            line = np.stack([s * np.cos(an) * r + lean * .45, cy + np.sin(an) * r], 1)
            front = np.where(n[:, 2] * s > .25)[0]
            q = p.v[front]
            dist = np.full(len(q), 9.)
            for k in range(0, 420, 2):
                dist = np.minimum(dist, np.hypot(q[:, 0] - line[k, 0], q[:, 1] - line[k, 1]))
            # the light lies in the groove
            surf = np.array([q[np.argmin(np.hypot(q[:, 0] - x, q[:, 1] - y)), 2] for x, y in line])
            surf = np.convolve(np.pad(surf, 4, mode='edge'), np.ones(9) / 9, 'valid')
            p.v[front, 2] -= s * .045 * smooth(.055, .03, dist)
            p.col[front, :3] *= (1 - .35 * smooth(.075, .045, dist))[:, None]
            out.append(sweep(np.column_stack([line, surf - s * .012]), (.030, .016), 5, GLOW, up=A(0, 0, 1)))
    return out


def post(seed):
    d = np.random.default_rng(seed)
    a = np.linspace(0, 2 * math.pi, 12, endpoint=False)
    top = 1.55 + .22 * np.abs(np.sin(a * 2 + seed))
    rows = []
    for t in np.linspace(0, 1, 9):
        r = (.095 - .02 * t) * (1 + .12 * np.sin(a * 3 + seed))
        rows.append(np.stack([np.cos(a) * r + .03 * math.sin(t * 4 + seed), -.6 + (top + .6) * t, -np.sin(a) * r], 1))
    out = [skin(rows, BARK)]
    for y in (1.05, 1.13):
        t = np.linspace(0, 2 * math.pi, 14)
        out.append(sweep(np.stack([np.cos(t) * .098, y + .01 * np.sin(t), np.sin(t) * .098], 1), .016, 5, BARK, col=(1.9, 1.7, 1.3)))
    return out


def leaves(d, balls, count, size, lift=.0):
    """A crown: soft lumps with leaves all over them, lit as one round thing."""
    lumps = flesh([ball(c, r, 12) for c, r in balls], .16 if size > .2 else .07, 2, LEAF)
    rough(lumps, .10 if size > .2 else .05, 1.6 if size > .2 else 4, 4)
    mid = np.mean([c for c, _ in balls], 0)
    w = np.array([np.prod(np.broadcast_to(r, 3)) ** (2 / 3) for _, r in balls])
    V, F, N, n = [], [], [], 0
    for _ in range(count):
        i = d.choice(len(balls), p=w / w.sum())
        c, r = np.asarray(balls[i][0], float), np.broadcast_to(balls[i][1], 3)
        o = unit(d.normal(0, 1, 3))
        q = c + o * r * d.uniform(.92, 1.12)
        if any(np.linalg.norm((q - np.asarray(c2)) / np.broadcast_to(r2, 3)) < .86 for c2, r2 in balls):
            continue
        t = unit(np.cross(o, d.normal(0, 1, 3)))
        b = unit(np.cross(o, t) + o * .35 - A(0, .25, 0))
        l = size * d.uniform(.6, 1.3)
        V += [q - t * l * .32, q + b * l * .35 - t * l * .0 - b * l * .75, q + t * l * .32, q + b * l * .8]
        F.append((n, n + 1, n + 2, n + 3))
        m = unit(o * .7 + unit(q - mid) * .6)
        N += [m] * 4
        n += 4
    p = P(V, F, LEAF)
    p.n = np.array(N)
    return [lumps, p]


def tree(d):
    balls = [((-.5, 4.7, 0), (1.65, 1.15, 1.5)), ((-1.9, 4.35, .5), (1.15, .80, 1.05)), ((.75, 4.15, -.5), (1.15, .80, 1.05)), ((-.9, 5.5, -.3), (1.1, .78, 1.0)), ((-2.7, 4.75, -.4), (.8, .55, .75)), ((-.2, 4.2, 1.1), (.8, .5, .7)), ((.1, 5.2, .7), (.8, .6, .7))]
    wood = flesh([sweep([(0, -.7, 0), (.04, .2, 0), (.06, 1.0, 0), (-.06, 2.0, .02), (-.28, 3.1, 0), (-.6, 4.5, 0)], [(.34, .34), (.24, .24), (.19, .19), (.17, .17), (.14, .14), (.08, .08)], 12, n=34),
                  sweep([(-.03, 1.9, 0), (.22, 2.9, -.18), (.68, 4.1, -.45)], [(.11, .11), (.08, .08), (.05, .05)], 9, n=16), sweep([(-.15, 2.5, 0), (-.8, 3.4, .22), (-1.8, 4.3, .48)], [(.11, .11), (.08, .08), (.05, .05)], 9, n=18), sweep([(-.25, 3.0, 0), (-.25, 3.6, .5), (-.2, 4.2, 1.0)], [(.07, .07), (.05, .05), (.04, .04)], 8, n=12),
                  *[sweep([(0, .05, 0), (math.cos(b) * .30, -.10, math.sin(b) * .30), (math.cos(b) * .62, -.45, math.sin(b) * .62)], [(.13, .13), (.10, .09), (.05, .05)], 8, n=10) for b in (.4, 1.8, 3.1, 4.3, 5.5)]], .045, 2, BARK)
    rough(wood, .03, 5, 3)
    return leaves(d, balls, 900, .36), [wood]


def bush(d):
    return leaves(d, [((0, .30, 0), (.72, .56, .70)), ((.6, .2, .2), (.52, .38, .50)), ((-.55, .15, -.1), (.48, .36, .46)), ((.05, .2, -.5), (.45, .32, .4))], 190, .17)
