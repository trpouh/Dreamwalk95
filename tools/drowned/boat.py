"""The boat and its ferryman. The boat points along +x, its origin at the
waterline amidships; kind 18 carries its own paint in the vertex colours."""
from sculpt import *

PAINT, LENS, METAL = 18, 14, 11
L, SOLE = 4.7, .12


def mixc(a, b, t):
    t = np.clip(np.asarray(t, float), 0, 1)[:, None]
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def worn(base, light, f=9, seed=1):
    return lambda v: mixc(base, light, smooth(.42, .72, noise3(v * A(1, 2.5, 1), f, seed, 4)))


def hull_at(u, a, t=0.0):
    """u -1..1 along, a 0..pi round from one edge under the keel to the other, t thickness inwards."""
    u, a = np.broadcast_arrays(np.asarray(u, float), np.asarray(a, float))
    tip = np.abs(u) ** 4.6
    rise = tip * np.where(u > 0, .78, 1.35)
    w = np.maximum(.02, .66 * (1 - np.abs(u) ** 2.3) - t)
    top = .36 + rise + .10 * u * u
    keel = top - .60 * (1 - np.abs(u) ** 7) - .07 + t * 1.6 * (1 - np.abs(u) ** 7)
    return np.stack([u * L * (1 - t * .2), top - (top - keel) * np.sin(a) ** .75, np.cos(a) * w], -1)


def half(x, y, t=.05):
    """How wide the boat is inside at a height."""
    a = np.linspace(0, math.pi / 2, 60)
    p = hull_at(np.full(60, x / L), a, t)
    return float(np.interp(-y, -p[:, 1], p[:, 2]))


def cloth(x0, x1, props, seed):
    """A blue cloth dropped over what lies there."""
    nx, nz = int((x1 - x0) / .035), 31
    X, S = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(-1, 1, nz), indexing='ij')
    e = hull_at(X.ravel() / L, np.where(S.ravel() > 0, 0., math.pi))
    arch = (1 - S.ravel() ** 2)
    v = np.stack([X.ravel(), e[:, 1] + .035 + .30 * arch, e[:, 2] * np.abs(S.ravel()) * 1.03 + .03 * np.sign(S.ravel()) * (np.abs(S.ravel()) > .99)], 1)
    v[:, 1] += .03 * (vnoise(v[:, 0] * 7, v[:, 2] * 7, seed) - .5)
    f = [(i * nz + j, i * nz + j + 1, (i + 1) * nz + j + 1, (i + 1) * nz + j) for i in range(nx - 1) for j in range(nz - 1)]
    under = raw(props, 'under')
    under.modifiers.new('c', 'COLLISION')
    under.collision.thickness_outer = .012
    under.collision.cloth_friction = 22
    o = raw([P(v, f, 0).copy()], 'cloth')
    hold = o.vertex_groups.new(name='hold')
    hold.add([i * nz + j for i in range(nx) for j in ((0, nz - 1) if i % 3 else (0, 1, nz - 2, nz - 1))], 1, 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH')
    m.settings.quality = 8
    m.settings.mass = .35
    m.settings.vertex_group_mass = 'hold'
    m.settings.bending_stiffness = .35
    m.settings.air_damping = 3
    m.collision_settings.use_self_collision = True
    m.collision_settings.distance_min = .01
    m.point_cache.frame_end = 46
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, 46
    for fr in range(1, 47):
        sc.frame_set(fr)
    sol = o.modifiers.new('t', 'SOLIDIFY')
    sol.thickness = .012
    p = taken(o, PAINT)
    bpy.data.objects.remove(under)
    sc.frame_set(1)
    return p.paint(lambda q: mixc((.04, .28, .34), (.12, .47, .53), noise3(q, 3, seed, 4) * .8 + .5 * (noise3(q, 22, 2) - .3)))


def boat():
    out = []
    # planks that overlap, each a little different
    U, V = 150, 113
    u = np.linspace(-1, 1, U)
    a = np.linspace(0, math.pi, V)
    N = 14
    rows, cols = [], []
    for x in u:
        p = hull_at(np.full(V, x), a)
        q = np.abs(a / math.pi * 2 - 1)          # 1 at the edges, 0 at the keel
        s = q * N / 2
        lap = (1 - (s % 1)) * .020 * (q > .04) * (1 - abs(x) ** 8)
        n = np.stack([np.zeros(V), -np.sin(a) * .5, np.cos(a)], 1)
        p = p + unit(n) * lap[:, None]
        rows.append(p)
        plank = np.floor(s)
        grain = vnoise(np.full(V, x * 30) + plank * 9, plank * 3 + s * 3, 3)
        tone = np.array([vnoise(np.array([k * 7.7 + np.floor(x * 2.2 + k * .37) * 3.1]), np.array([.5]), 8)[0] for k in plank])
        end = smooth(.58, .86, abs(x))
        c = mixc((.045, .085, .040), (.16, .21, .09), grain * .7 + tone * .5)
        teal = mixc((.03, .20, .28), (.09, .42, .50), grain * .7 + tone * .4)
        top = smooth(N / 2 - 1.02, N / 2 - .98, s)
        c = mixc(c, teal, np.maximum(top * .10, end * .10))
        c = mixc(c, (.34, .40, .30), smooth(.62, .82, vnoise(np.full(V, x * 60), s * 5, 12)) * .55)
        c = c * (1 - .55 * smooth(.80, .97, s % 1) * (q > .04))[:, None]
        cols.append(c)
    hull = skin(rows, PAINT, False, False)
    hull.col[:, :3] = np.vstack(cols)
    out.append(hull)
    inner = skin([hull_at(np.full(41, x), np.linspace(0, math.pi, 41), .05) for x in np.linspace(-.985, .985, 90)], PAINT, False, False, flip=True)
    out.append(inner.paint(lambda v: mixc(worn((.085, .105, .070), (.21, .22, .13), 6, 4)(v), worn((.03, .24, .33), (.10, .46, .55), 6, 5)(v), smooth(.5, .74, np.abs(v[:, 0] / L)))))
    # the edge, ribs, the floor, seats
    for s in (0, math.pi):
        e = hull_at(np.linspace(-.995, .995, 90), s)
        out.append(sweep(e + A(0, .012, 0), (.030, .024), 8, PAINT, square=4, col=worn((.30, .32, .20), (.62, .62, .46), 12, 6)))
        out.append(sweep(hull_at(np.linspace(-.9, .9, 70), abs(s - .30)) + A(0, 0, .022 if s == 0 else -.022), (.014, .016), 6, PAINT, col=worn((.10, .32, .36), (.24, .52, .52), 9, 7)))
    for x in np.linspace(-3.7, 3.7, 17):
        out.append(sweep(hull_at(np.full(17, x / L), np.linspace(.06, math.pi - .06, 17), .068), (.026, .020), 5, PAINT, col=worn((.13, .13, .08), (.28, .26, .15), 9, 8)))
    for i, x in enumerate(np.arange(-3.3, 3.3, .155)):
        w = half(x, SOLE) - .03
        if w > .1:
            out.append(box(x, SOLE - .03, -w, x + .145, SOLE + .006 * (i % 3), w, PAINT, .006, col=worn((.20, .16, .10), (.38, .31, .20), 7, i)))
    for x in (-3.55, -1.85, 1.72, 3.5):
        w = half(x, .33, .02)
        out.append(box(x - .11, .31, -w, x + .11, .35, w, PAINT, .010, col=worn((.24, .17, .10), (.46, .34, .21), 7, int(x * 9) + 50)))
    # two lidded baskets, woven
    for bx, r in ((.55, .235), (1.06, .215)):
        rows = []
        for j in range(25):
            t = j / 24
            th = np.linspace(0, 2 * math.pi, 48, endpoint=False)
            weave = .009 * np.sin(th * 12 + (j % 2) * math.pi)
            rr = r * (.90 + .16 * math.sin(t * math.pi * .8)) + weave
            rows.append(np.stack([bx + np.cos(th) * rr, np.full(48, SOLE + .34 * t), -np.sin(th) * rr], 1))
        out.append(skin(rows, PAINT, col=lambda v: mixc((.20, .13, .07), (.50, .37, .21), noise3(v * A(1, 5, 1), 14, 3))))
        out.append(lathe([(r * 1.07, .335), (r * 1.10, .36), (r * .95, .395), (.05, .42), (.045, .45), (0, .452)], 30, PAINT, at=(bx, SOLE, 0), col=worn((.26, .17, .09), (.52, .38, .22), 11, 5)))
    # rope, coiled behind them
    t = np.linspace(0, 5 * 2 * math.pi, 130)
    r = .15 + .012 * np.sin(t * .2) * 2
    out.append(sweep(np.stack([-.42 + np.cos(t) * r, SOLE + .03 + t * .0045, .16 + np.sin(t) * r], 1), .017, 6, PAINT, col=worn((.40, .32, .20), (.66, .56, .38), 25, 2)))
    # a steering blade at the stern, red below
    out.append(sweep([(-3.9, .98, .50), (-4.15, .30, .52), (-4.3, -.15, .52)], .022, 8, PAINT, 10, col=(.36, .24, .14)))
    out.append(box(-4.48, -.42, .505, -4.16, -.02, .535, PAINT, .01, col=worn((.42, .07, .05), (.66, .24, .17), 10, 3)))
    out.append(sweep([(-4.52, 1.60, 0), (-4.66, 1.78, 0), (-4.73, 1.95, 0), (-4.70, 2.06, 0), (-4.62, 2.09, 0)], [(.045, .05), (.042, .045), (.036, .04), (.03, .03), (.02, .02)], 10, PAINT, 16, col=worn((.05, .20, .28), (.14, .40, .47), 9, 2)))
    # the prow: a carved neck, and a heron's skull tied on, looking back
    out.append(sweep([(4.46, 1.00, 0), (4.68, 1.33, 0), (4.76, 1.66, 0), (4.73, 1.95, 0), (4.70, 2.08, 0)], [(.10, .10), (.07, .075), (.056, .06), (.062, .065), (.05, .05)], 14, PAINT, 40, col=worn((.36, .28, .21), (.66, .57, .46), 8, 9)))
    for y, x in ((1.40, 4.705), (1.50, 4.735), (1.60, 4.752), (1.92, 4.735), (1.97, 4.73)):
        out.append(lathe([(.062, -.014), (.086, 0), (.062, .014)], 16, PAINT, at=(x, y, 0), col=(.62, .50, .34)))
    bone = lambda v: mixc((.70, .66, .55), (.97, .95, .88), noise3(v, 16, 4) * 1.5 - .25)  # noqa: E731
    skull = flesh([ball((4.72, 2.235, 0), (.155, .115, .105)), ball((4.82, 2.21, 0), (.09, .085, .085)), ball((4.60, 2.215, 0), (.10, .07, .066)),
                   sweep([(4.62, 2.215, 0), (4.50, 2.20, 0), (4.38, 2.18, 0), (4.25, 2.14, 0)], [(.056, .058), (.036, .038), (.022, .024), (.007, .008)], 12, n=24),
                   sweep([(4.68, 2.155, 0), (4.50, 2.14, 0), (4.33, 2.12, 0)], [(.048, .024), (.026, .016), (.007, .006)], 10, n=18),
                   *[sweep([(4.64, 2.20, s * .075), (4.74, 2.17, s * .10), (4.83, 2.19, s * .075)], .016, 7, n=10) for s in (-1, 1)]], .0095, 3, PAINT, bone)
    d = np.min([np.linalg.norm((skull.v - A(4.675, 2.245, s * .088)) * A(1, 1, .8), axis=1) for s in (-1, 1)], 0)
    skull.v -= normals(skull) * (.035 * smooth(.055, .02, d))[:, None]
    skull.col[:, :3] *= (1 - .93 * smooth(.056, .036, d))[:, None]
    out.append(skull.move(0, -.05, 0))
    for i in range(7):
        g = i * .9
        out.append(sweep([(4.72 + .05 * math.cos(g), 2.09, .05 * math.sin(g)), (4.72 + .08 * math.cos(g), 1.98, .09 * math.sin(g)), (4.75 + .07 * math.cos(g), 1.84 - .03 * (i % 3), .10 * math.sin(g))], [(.014, .004), (.020, .004), (.003, .002)], 6, PAINT, 9, col=(.55, .10, .07) if i % 2 else (.80, .76, .66)))
    # cloths over the load at both ends
    props = lambda lumps: [skin([hull_at(np.full(25, x), np.linspace(0, math.pi, 25), .06) for x in np.linspace(-.95, .95, 50)], caps=False, closed=False), *lumps]  # noqa: E731
    out.append(cloth(-3.75, -1.95, props([box(-3.35, .1, -.22, -2.75, .55, .22, ch=.05), box(-2.7, .1, -.26, -2.1, .46, .24, ch=.05)]), 3))
    out.append(cloth(1.85, 4.25, props([box(2.0, .1, -.28, 2.6, .47, .27, ch=.05), ball((3.0, .35, 0), (.35, .26, .24)), box(3.3, .2, -.13, 3.85, .66, .13, ch=.04)]), 9))
    return out


def glass():
    """The lost lens: a thick glass with a brass edge, standing upright."""
    rows = [(0, -.10)] + [(r, -.10 * (1 - (r / .46) ** 2) - .018 * (i % 2)) for i, r in enumerate(np.linspace(.05, .46, 14))]
    g = lathe(rows + [(.46, 0)] + [(r, .05 * (1 - (r / .46) ** 2)) for r in np.linspace(.44, 0, 8)], 48, LENS, 'z', seed=4)
    g.uv = g.v[:, :2] / .92 + .5
    brass = lathe([(.455, -.05), (.50, -.055), (.515, -.02), (.515, .03), (.50, .055), (.455, .05), (.455, -.05)], 48, PAINT, 'z', worn((.34, .23, .09), (.72, .55, .26), 12, 4))
    bolts = [ball((math.cos(a) * .5, math.sin(a) * .5, .055), .02, 6, PAINT, col=(.62, .46, .2)) for a in np.linspace(0, 6.283, 12, endpoint=False)]
    return [g, brass, *bolts]


SKIN = lambda v: mixc((.20, .105, .060), (.35, .20, .125), noise3(v, 11, 3) * 1.2 - .1)  # noqa: E731


def shirt(v):
    """Dark stripes on worn cream, running down."""
    s = np.where(np.abs(v[:, 2]) < .13, v[:, 2], np.sign(v[:, 2]) * .13 + v[:, 0]) + .006 * np.sin(v[:, 1] * 19)
    c = mixc((.74, .66, .54), (.19, .055, .06), smooth(.36, .58, np.abs((s / .050) % 1 - .5) * 2))
    return c * (.72 + .5 * noise3(v, 12, 6))[:, None]


def sarong_paint(v):
    a = np.arctan2(v[:, 2], v[:, 0]) 
    q = np.stack([a * 15 / (2 * math.pi), v[:, 1] * 9], 1)
    row = np.floor(q[:, 1])
    f = np.stack([(q[:, 0] + .5 * (row % 2)) % 1, q[:, 1] % 1], 1) - .5
    flower = smooth(.27, .20, np.hypot(f[:, 0], f[:, 1]) * (1 + .22 * np.cos(np.arctan2(f[:, 1], f[:, 0]) * 5)))
    c = mixc((.66, .44, .06), (.90, .68, .15), noise3(v, 7, 2))
    c = mixc(c, (.60, .15, .05), flower)
    c = mixc(c, (.46, .10, .05), smooth(.53, .50, v[:, 1]))
    return c


def man():
    """Three groups: below the waist, above it (its origin at the waist, .95 up), and one arm in two parts that lie along +y."""
    low = []
    for s, x in ((-1, .10), (1, -.07)):
        z = s * .095
        low.append(flesh([sweep([(x, .07, z), (x - .005, .22, z), (x - .025, .34, z), (x - .01, .47, z * .95), (0, .62, z * .9), (0, .9, z * .8)], [(.036, .042), (.042, .050), (.052, .060), (.053, .058), (.070, .078), (.085, .095)], 14, n=40),
                          ball((x + .005, .055, z), (.05, .05, .042)), sweep([(x - .055, .035, z), (x + .05, .035, z), (x + .135, .024, z + s * .012)], [(.036, .032), (.044, .034), (.046, .018)], 12, n=16, up=UP),
                          *[ball((x + .165 - .008 * i, .016, z + s * (-.022 + .017 * i)), (.022, .013, .0095)) for i in range(5)]], .009, 3, PAINT, SKIN))
    # a long cloth, wrapped and knotted, with folds that deepen towards the hem
    n, rows = 170, []
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    for y in np.linspace(.47, 1.0, 46):
        t = (1.0 - y) / .53
        fold = (.020 * np.sin(a * 7 + .8 * np.sin(a * 2)) + .012 * np.sin(a * 13 + 1)) * t ** 1.2 + .03 * t * smooth(.35, 0, np.abs((a - .5) % (2 * math.pi) - .0))
        rx, rz = .172 + .074 * t ** .8, .182 + .043 * t ** .8
        low_hem = .035 * np.sin(a * 2 + 1) * t ** 3
        rows.append(np.stack([np.cos(a) * (rx + fold), np.full(n, y) + low_hem, np.sin(a) * (rz + fold)], 1))
    sar = skin(rows, PAINT, False, flip=True)
    o = raw([sar])
    o.modifiers.new('t', 'SOLIDIFY').thickness = .012
    sar = taken(o, PAINT)
    sar.paint(sarong_paint)
    low += [sar, flesh([ball((.15, .965, .06), (.05, .035, .05)), sweep([(.17, .95, .07), (.215, .86, .085), (.20, .74, .09)], [(.03, .014), (.045, .012), (.05, .010)], 10, n=14)], .008, 3, PAINT, (.86, .60, .10))]
    up = []
    torso = flesh([sweep([(0, -.04, 0), (0, .06, 0), (-.008, .2, 0), (-.005, .34, 0), (-.012, .43, 0), (-.01, .49, 0)], [(.165, .140), (.158, .130), (.170, .128), (.196, .130), (.180, .105), (.09, .075)], 26, n=50, up=A(1, 0, 0)),
                   *[ball((-.01, .415, s * .165), (.060, .062, .062)) for s in (-1, 1)], ball((.02, .07, 0), (.14, .1, .14))], .0105, 4, PAINT)
    v = torso.v
    crease = np.sin(v[:, 1] * 46 + 7 * v[:, 2] + 3 * np.sin(v[:, 0] * 16)) * smooth(.22, .0, v[:, 1]) * .006 + (noise3(v, 9, 4) - .5) * .022
    torso.v = v + normals(torso) * crease[:, None]
    up.append(torso.paint(shirt))
    up.append(lathe([(.172, -.07), (.186, -.055), (.178, -.035), (.165, -.02)], 30, PAINT, col=shirt).scale(.86, 1, 1))
    # the head: skull, brow, nose, cheeks, chin, ears
    h = flesh([ball((.02, .715, 0), (.098, .108, .082)), ball((.045, .655, 0), (.075, .075, .064)), ball((.085, .605, 0), (.034, .028, .034)), sweep([(.095, .705, 0), (.118, .672, 0), (.128, .648, 0), (.108, .638, 0)], [(.011, .012), (.014, .013), (.019, .014), (.013, .01)], 10, n=14),
               sweep([(.092, .708, -.05), (.108, .713, 0), (.092, .708, .05)], .0125, 8, n=12), *[ball((.072, .66, s * .046), (.028, .024, .02)) for s in (-1, 1)], *[ball((.108, .625, 0), (.014, .0075, .026)), ball((.105, .612, 0), (.014, .0075, .022))],
               *[ball((.01, .68, s * .084), (.02, .032, .01)) for s in (-1, 1)], sweep([(-.005, .47, 0), (.0, .56, 0), (.015, .63, 0)], [(.058, .060), (.048, .050), (.05, .055)], 14, n=14)], .0066, 2, PAINT, SKIN)
    eyes = np.min([np.linalg.norm(h.v - A(.098, .688, s * .033), axis=1) for s in (-1, 1)], 0)
    h.v -= normals(h) * (.007 * smooth(.022, .006, eyes))[:, None]
    h.col[:, :3] *= (1 - .75 * smooth(.02, .009, eyes))[:, None]
    beard = smooth(.645, .60, h.v[:, 1]) * smooth(.03, .07, h.v[:, 0]) * (h.v[:, 1] > .565)
    h.col[:, :3] = mixc(h.col[:, :3], (.30, .28, .26), beard * .7)
    up.append(h)
    # a cloth wound round and round the head, its end hanging
    for i in range(6):
        t = np.linspace(0, 2 * math.pi, 40)
        y = .742 + i * .0205 + .012 * np.sin(t + i * 1.9)
        r = .098 - .0035 * i * i * .55
        up.append(sweep(np.stack([.018 + np.cos(t) * r * 1.07, y, np.sin(t) * r * .93], 1), (.017, .016), 9, PAINT, col=lambda v, i=i: mixc((.52, .37, .13), (.80, .62, .29), noise3(v, 30, i) * 1.5 - .2) * np.where(np.sin(v[:, 2:3] * 90 + v[:, 0:1] * 60 + i * 2) > .72, .45, 1)))
    up.append(ball((.01, .835, 0), (.085, .035, .072), 12, PAINT, col=(.62, .46, .20)))
    up.append(sweep([(-.085, .765, .03), (-.125, .70, .035), (-.12, .60, .05), (-.135, .52, .045)], [(.03, .012), (.034, .008), (.036, .007), (.028, .005)], 10, PAINT, 18, col=(.66, .49, .22)))
    arm = flesh([ball((0, 0, 0), .058), sweep([(0, -.02, 0), (0, .10, 0), (0, .22, 0), (0, .30, 0)], [(.055, .057), (.055, .057), (.062, .062), (.070, .066)], 18, n=26)], .009, 3, PAINT)
    arm.v += normals(arm) * ((noise3(arm.v, 16, 8) - .5) * .018)[:, None]
    upper = [arm.paint(shirt), sweep([(0, .26, 0), (0, .36, 0)], (.040, .042), 12, PAINT, 6, col=SKIN)]
    # the hand closes round a pole that runs along z here
    hand = [ball((0, .300, 0), (.030, .046, .044))]
    for i in range(4):
        z = -.036 + i * .024
        hand.append(sweep([(.012, .325, z), (.036, .352, z), (.038, .385, z), (.008, .398, z), (-.022, .380, z)], .0112, 8, n=14))
    hand.append(sweep([(.0, .292, .042), (-.030, .328, .046), (-.036, .362, .036)], .0125, 8, n=10))
    fore = [flesh([sweep([(0, 0, 0), (0, .07, 0), (0, .16, 0), (0, .26, 0), (0, .30, 0)], [(.040, .042), (.043, .046), (.037, .039), (.026, .029), (.028, .034)], 14, n=30), *hand], .0066, 2, PAINT, SKIN)]
    return low, up, upper, fore


def pole():
    t = np.linspace(0, 4.25, 60)
    p = sweep(np.stack([.014 * np.sin(t * 1.7), t, .012 * np.cos(t * 2.3)], 1), .034 + .003 * np.sin(t * 9), 10, PAINT, col=lambda v: mixc((.52, .30, .12), (.84, .58, .30), noise3(v * A(1, .25, 1), 20, 2)))
    knots = [lathe([(.034, -.012), (.041, 0), (.034, .012)], 10, PAINT, at=(.014 * math.sin(y * 1.7), y, .012 * math.cos(y * 2.3)), col=(.38, .21, .09)) for y in np.arange(.35, 4.1, .46)]
    return [p, *knots]
