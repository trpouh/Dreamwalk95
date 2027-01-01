"""The horse and the traveller of Amber Hills. Both face -z. Every part has its
joint at the origin and hangs from it, so the game can move it. Kinds are those
of src/scenes/amber/look.ts; the colour only tints them."""
from sculpt import *

STONE, LEAF, BARK, HORSE, MANE, CLOTH, SKIN, LEATHER, TROUSER, HOOF, GLOW, WING = 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13


def locks(d, roots, aims, length, r, n=7, kind=MANE, fall=.45):
    """Strands of hair: from roots, towards aims, falling."""
    out = []
    for p, a in zip(roots, aims):
        l = length * d.uniform(.75, 1.15)
        t = np.linspace(0, 1, n)[:, None]
        path = p + a * l * t + A(0, -1, 0) * (fall * l * t ** 2) + d.normal(0, .07 * l, 3) * np.sin(t * 3.2) * t
        q = r * d.uniform(.7, 1.2)
        out.append(sweep(path, np.stack([q * (1 - t[:, 0] ** 2.2 * .92), q * .45 * (1 - t[:, 0] ** 2.2 * .9)], 1), 5, kind, col=np.ones(3) * d.uniform(.75, 1.5)))
    return out


def horse():
    """name -> pieces"""
    d = np.random.default_rng(3)
    S = (-1, 1)
    trunk = flesh([
        sweep([(0, 1.38, .93), (0, 1.38, .76), (0, 1.34, .45), (0, 1.28, .10), (0, 1.27, -.26), (0, 1.31, -.58), (0, 1.34, -.80)], [(.11, .13), (.23, .25), (.265, .30), (.285, .315), (.275, .325), (.22, .31), (.13, .20)], 22, n=40),
        *[ball((s * .125, 1.33, .66), (.155, .25, .27)) for s in S], *[ball((s * .115, 1.24, .80), (.11, .22, .14)) for s in S],
        *[ball((s * .135, 1.24, -.56), (.115, .25, .19), axis='x', angle=.35) for s in S], ball((0, 1.20, -.78), (.17, .15, .13)), ball((0, 1.36, -.80), (.15, .20, .15)),
        ball((0, 1.52, -.52), (.075, .13, .24)), ball((0, 1.55, .58), (.13, .10, .26)),
    ], .020, 5, HORSE)
    tack = [
        # a cloth under the saddle; uv 1 keeps the wind out of it
        skin([np.stack([np.sin(a) * (.335 + .012 * math.sin(z * 20)), 1.285 + np.cos(a) * .372, np.full(26, z)], 1) for z in np.linspace(.42, -.36, 18) for a in [np.linspace(-1.75, 1.75, 26)]], CLOTH, False, False, uv=np.ones((18 * 26, 2)), flip=True),
    ]
    blanket = tack[0]
    edge = (np.abs(blanket.v[:, 2] - .03) > .345) | (blanket.v[:, 1] < 1.27)
    blanket.paint(np.where(edge[:, None], A(.62, .30, .18), A(.95, .90, .80)))
    saddle = flesh([ball((0, 1.665, .05), (.20, .045, .30)), sweep([(-.17, 1.68, .30), (0, 1.79, .36), (.17, 1.68, .30)], [(.05, .035), (.06, .05), (.05, .035)], 10, n=18), sweep([(-.10, 1.66, -.22), (0, 1.80, -.27), (.10, 1.66, -.22)], [(.045, .04), (.05, .045), (.045, .04)], 10, n=14),
                    *[sweep([(s * .15, 1.66, .0), (s * .30, 1.52, .0), (s * .345, 1.28, -.03)], [(.025, .20), (.025, .19), (.022, .13)], 12, n=16, up=A(0, 0, 1)) for s in S]], .014, 4, LEATHER)
    saddle.uv[:] = (.5, .02)
    tack.append(saddle)
    strap = []
    for z, r0, r1 in ((-.10, .315, .345), (-.03, .315, .345)):
        t = np.linspace(0, 2 * math.pi, 40)
        strap.append(sweep(np.stack([np.sin(t) * r0, 1.275 + np.cos(t) * r1, np.full(40, z)], 1), (.022, .009), 5, LEATHER, up=A(0, 0, 1)))
    t = np.linspace(-1.25, 1.25, 24)
    strap.append(sweep(np.stack([np.sin(t) * .285, 1.30 - .05 * np.cos(t), -.35 - np.cos(t) * .58], 1), (.022, .010), 5, LEATHER))
    strap.append(sweep(np.stack([np.sin(t) * .27, 1.34 - .03 * np.cos(t), .36 + np.cos(t) * .63], 1), (.022, .010), 5, LEATHER))
    for s in S:
        strap.append(sweep([(s * .35, 1.50, -.02), (s * .365, 1.10, -.03)], (.016, .006), 4, LEATHER))
        a = np.linspace(0, 2 * math.pi, 18)
        strap.append(sweep(np.stack([np.full(18, s * .37), 1.02 + np.cos(a) * .085, -.03 + np.sin(a) * .06], 1), .010, 6, HOOF, col=(2.6, 2.3, 1.7)))
        # bags with lids and buckles
        strap += [box(s * .36 - .075, 1.22, .22, s * .36 + .075, 1.50, .52, LEATHER, .035), box(s * .37 - .085, 1.40, .205, s * .37 + .085, 1.525, .535, LEATHER, .03, col=(.75, .70, .66)), box(s * .455 - .006, 1.35, .35, s * .455 + .006, 1.43, .39, HOOF, col=(4.5, 3.6, 1.8))]
    for q in strap:
        q.uv[:] = (.5, .02)
    tack += strap
    # a rolled blanket behind the saddle
    t = np.linspace(0, 5 * math.pi, 50)
    roll = lathe([(.02, -.36), (.085, -.36), (.10, -.34), (.10, .34), (.085, .36), (.02, .36)], 20, CLOTH, 'x', at=(0, 1.77, .53))
    roll.uv[:] = 1
    tack.append(roll.paint(lambda v: np.where((np.abs(v[:, :1] * 9 % 1 - .5) < .16), A(.68, .36, .22), A(.92, .85, .70))))
    for s in S:
        tack.append(lathe([(.108, -.018), (.108, .018)], 18, LEATHER, 'x', at=(s * .18, 1.77, .53)))
        tack[-1].uv[:] = (.5, .02)
    # neck: origin at the withers
    neck = flesh([sweep([(0, -.10, .14), (0, .16, -.04), (0, .44, -.24), (0, .70, -.43), (0, .88, -.57)], [(.170, .31), (.140, .245), (.102, .172), (.082, .128), (.07, .10)], 20, n=36), ball((0, -.06, -.02), (.185, .25, .24)), ball((0, -.13, -.12), (.15, .17, .13)),
                  sweep([(0, .22, .10), (0, .52, -.12), (0, .80, -.38), (0, .93, -.54)], [(.045, .05), (.04, .045), (.035, .04), (.03, .03)], 10, n=24), *[sweep([(s * .09, -.08, -.10), (s * .085, .30, -.24), (s * .055, .66, -.46)], .055, 10, n=18) for s in S]], .018, 4, HORSE)
    crest = spline([(0, .22, .15), (0, .50, -.06), (0, .78, -.31), (0, .95, -.50)], 34)
    roots, aims = [], []
    for p in crest:
        for _ in range(3):
            s = d.choice([1, 1, 1, -1])
            roots.append(p + d.normal(0, .012, 3))
            aims.append(unit(A(s * .80, .22, .10) + d.normal(0, .10, 3)))
    neckparts = [neck, *locks(d, roots, aims, .30, .030, fall=1.0), sweep(crest + A(0, .0, .01), (.028, .05), 8, MANE)]
    # head: origin at the poll
    head = flesh([sweep([(0, .02, .07), (0, -.01, -.08), (0, -.09, -.24), (0, -.19, -.40), (0, -.275, -.53)], [(.07, .09), (.088, .125), (.066, .100), (.050, .072), (.052, .060)], 18, n=34), *[ball((s * .052, -.085, -.10), (.045, .11, .125)) for s in S],
                  ball((0, -.295, -.555), (.060, .062, .060)), ball((0, -.345, -.545), (.042, .028, .050)), *[ball((s * .036, -.275, -.575), (.028, .034, .032)) for s in S], *[ball((s * .070, .018, -.115), (.026, .024, .036)) for s in S],
                  *[sweep([(s * .05, .08, .04), (s * .068, .17, .035), (s * .066, .25, .015)], [(.030, .020), (.034, .016), (.006, .005)], 10, n=14) for s in S]], .0105, 3, HORSE)
    nose = smooth(-.49, -.57, head.v[:, 2])[:, None]
    head.paint(1 - nose * .62)
    hole = np.min([np.linalg.norm((head.v - A(s * .056, -.268, -.604)) * A(1, .8, 1), axis=1) for s in S], 0)
    head.v -= normals(head) * (.012 * smooth(.026, .008, hole))[:, None]
    head.col[:, :3] *= (1 - .7 * smooth(.024, .010, hole))[:, None]
    blaze = smooth(.030, .016, np.abs(head.v[:, 0]) + .35 * np.maximum(0, head.v[:, 1] + .06)) * (normals(head)[:, 1] > .2) * smooth(-.50, -.44, head.v[:, 2]) * smooth(-.03, -.08, head.v[:, 2])
    head.col[:, :3] += blaze[:, None] * A(1.7, 2.9, 3.6)
    parts = [head]
    for s in S:
        parts.append(ball((s * .083, .012, -.120), (.017, .019, .023), 12, HOOF, col=(.6, .5, .45)))
        parts.append(ball((s * .0985, .020, -.128), .0042, 6, CLOTH))
        parts[-1].uv[:] = 1
        parts.append(sweep([(s * .080, .020, -.150), (s * .096, .035, -.120), (s * .085, .020, -.088)], .0065, 6, HORSE, 9, col=(.5, .5, .5)))
    parts += locks(d, [A(x, .07, .0) for x in np.linspace(-.045, .045, 12)], [unit(A(x * 3, -.35, -1)) for x in np.linspace(-.1, .1, 12)], .20, .017)
    bridle = []
    for y, z, w, h, tilt in ((-.205, -.395, .064, .086, .55), (-.005, -.045, .100, .140, .15)):
        a = np.linspace(0, 2 * math.pi, 34)
        q = np.stack([np.cos(a) * w, np.sin(a) * h, np.zeros(34)], 1) @ rot('x', -tilt).T + A(0, y, z)
        bridle.append(sweep(q, (.011, .0055), 5, LEATHER, up=A(0, 0, 1)))
    for s in S:
        bridle.append(sweep([(s * .090, .06, .01), (s * .094, -.05, -.17), (s * .066, -.20, -.39), (s * .062, -.275, -.50)], (.010, .0045), 5, LEATHER, 16))
        a = np.linspace(0, 2 * math.pi, 14)
        bridle.append(sweep(np.stack([np.full(14, s * .066), -.285 + np.sin(a) * .026, -.505 + np.cos(a) * .026], 1), .0055, 5, HOOF, col=(4.5, 3.8, 2.2)))
    for q in bridle:
        q.uv[:] = (.5, .02)
    # tail: origin at its root
    roots, aims = [], []
    for _ in range(64):
        a, k = d.uniform(0, 2 * math.pi), d.uniform(0, 1) ** .5
        roots.append(A(math.cos(a) * .035 * k, -.02 - .10 * d.random(), .05 + math.sin(a) * .03 * k))
        aims.append(unit(A(math.cos(a) * .10 * k, -.75, .30 + .10 * math.sin(a) * k)))
    tail = [sweep([(0, .03, -.05), (0, .0, .05), (0, -.14, .13), (0, -.34, .17)], [(.055, .05), (.06, .055), (.055, .05), (.03, .03)], 10, MANE, 14), *locks(d, roots, aims, .78, .034, 9)]
    out = {'horse': [trunk], 'tack': tack, 'neck': neckparts, 'head': parts, 'bridle': bridle, 'tail': tail}
    for front in (True, False):
        k = 'F' if front else 'B'
        if front:
            up = [sweep([(0, .16, .0), (0, -.10, .01), (0, -.34, 0), (0, -.54, 0)], [(.085, .15), (.078, .115), (.052, .066), (.046, .052)], 16, n=26, up=A(0, 0, 1)), ball((0, -.12, .05), (.065, .17, .07)), ball((0, -.53, -.004), (.050, .058, .056))]
        else:
            up = [sweep([(0, .14, -.02), (0, -.12, .0), (0, -.36, .07), (0, -.54, .12)], [(.10, .21), (.088, .165), (.050, .078), (.042, .055)], 16, n=26, up=A(0, 0, 1)), ball((0, -.16, -.03), (.072, .17, .11)), sweep([(0, -.34, .13), (0, -.50, .175)], [(.018, .02), (.028, .03)], 8, n=8), ball((0, -.53, .125), (.046, .062, .060))]
        u = flesh(up, .013, 3, HORSE)
        u.paint(1 - .45 * smooth(-.30, -.56, u.v[:, 1])[:, None])
        b = 0 if front else .03
        low = flesh([sweep([(0, .03, 0), (0, -.09, 0), (0, -.28, -b * .6), (0, -.42, -b), (0, -.50, -b - .035)], [(.046, .054), (.033, .041), (.029, .037), (.040, .046), (.036, .040)], 14, n=28, up=A(0, 0, 1)), sweep([(0, -.06, .034), (0, -.38, .036 - b)], .013, 8, n=10), ball((0, -.425, .012 - b), (.038, .036, .040))], .0095, 2, MANE)
        low.paint(lambda v: np.where(v[:, 1:2] < -.34, A(7.6, 8.9, 7.6), A(1.5, 1.3, 1.2)) if not front else np.ones((len(v), 3)) * 1.35)
        y, z = -.50, -b - .04
        hoof = skin([np.stack([np.cos(a) * r, np.full(18, h), z + o - np.sin(a) * r * 1.12], 1) for a in [np.linspace(0, 2 * math.pi, 18, endpoint=False)] for r, h, o in ((.040, -.49, 0), (.046, -.505, 0), (.050, -.515, -.006), (.066, -.605, -.030), (.064, -.612, -.030))], HOOF, flip=True)
        feather = locks(d, [A(math.cos(a) * .036, -.44, .012 - b - math.sin(a) * .036) for a in np.linspace(math.pi * .95, math.pi * 2.05, 12)], [unit(A(math.cos(a) * .35, -1, -math.sin(a) * .5)) for a in np.linspace(math.pi * .95, math.pi * 2.05, 12)], .085, .013, 5)
        for f in feather:
            f.col[:, :3] = 1.4 if front else A(7.2, 8.3, 7.0)
        out['upper' + k], out['lower' + k] = [u], [low, hoof, *feather]
    return out


def rider():
    d = np.random.default_rng(8)
    S = (-1, 1)
    # the cloak: open in front, folds that open towards the hem. uv.y 0 at the hem, 1 at the neck
    n, rows, uv = 110, [], []
    a = np.linspace(-math.pi + .0, math.pi, n)            # 0 = back (+z)
    prof = np.array([(.40, .395, .36, .045), (.62, .345, .305, .035), (.88, .292, .25, .022), (1.12, .264, .212, .012), (1.30, .250, .180, .004), (1.40, .185, .140, 0), (1.465, .098, .090, 0)])
    for i, (y, w, q, f) in enumerate(spline(prof, 44)):
        t = (1.465 - y) / 1.065
        gap = .10 + .42 * max(0, t) ** 1.5
        b = a * (math.pi - gap) / math.pi
        fold = f * (np.sin(b * 9 + .7 * np.sin(b * 2.3)) + .45 * np.sin(b * 17 + 2))
        rows.append(np.stack([np.sin(b) * (w + fold), y - .05 * t ** 2 * np.cos(b) * (1 - .4 * np.cos(b * 2)) + .012 * t * np.sin(b * 9), .005 + np.cos(b) * (q + fold)], 1))
        uv.append(np.stack([np.linspace(0, 1, n), np.full(n, 1 - t)], 1))
    cloak = skin(rows, CLOTH, False, False, uv=np.vstack(uv), flip=True)
    o = raw([cloak])
    # a short cape over the shoulders and the hood, lying on the back
    rows = []
    for y, w, q in spline([(1.20, .300, .245), (1.28, .290, .222), (1.37, .235, .182), (1.445, .135, .125), (1.485, .088, .092)], 16):
        b = np.linspace(-math.pi + .16, math.pi - .16, 72)
        rows.append(np.stack([np.sin(b) * (w + .008 * np.sin(b * 11)), np.full(72, y) - .03 * (1.485 - y) * 3 * np.cos(b) ** 2 + .01 * np.sin(b * 11) * (1.485 - y) * 3, .005 + np.cos(b) * (q + .008 * np.sin(b * 11))], 1))
    bpy.data.objects.remove(o)
    cape = skin(rows, CLOTH, False, False, uv=np.stack([np.tile(np.linspace(0, 1, 72), 16), np.ones(16 * 72)], 1), flip=True)
    hem = smooth(1.235, 1.222, cape.v[:, 1] + .09 * (1.485 - 1.20) * 0)[:, None]
    cape.paint(1 - hem * (1 - A(.78, .57, .20)))
    hood = flesh([sweep([(-.115, 1.47, -.03), (-.13, 1.475, .07), (-.06, 1.46, .155), (.06, 1.46, .155), (.13, 1.475, .07), (.115, 1.47, -.03)], [(.03, .03), (.04, .045), (.05, .06), (.05, .06), (.04, .045), (.03, .03)], 12, n=40), sweep([(0, 1.45, .15), (0, 1.36, .20), (0, 1.24, .215)], [(.11, .05), (.085, .05), (.02, .02)], 14, n=18)], .012, 3, CLOTH)
    rough(hood, .010, 14, 3)
    hood.uv[:] = 1
    clasp = lathe([(.0, -.008), (.022, -.008), (.026, 0), (.018, .008), (0, .012)], 14, HOOF, 'z', at=(0, 1.435, -.128), col=(5.5, 4.4, 2.0))
    # tunic, belt, straps
    tunic = flesh([sweep([(0, .80, 0), (0, .95, 0), (0, 1.12, 0), (0, 1.30, 0), (0, 1.40, 0)], [(.150, .125), (.135, .105), (.155, .110), (.175, .108), (.10, .075)], 20, n=30), sweep([(0, .60, .01), (0, .84, 0)], [(.20, .165), (.15, .125)], 20, n=10)], .014, 3, TROUSER)
    rough(tunic, .008, 12, 2)
    belt = [lathe([(.143, .895), (.152, .90), (.152, .945), (.143, .95)], 26, LEATHER).scale(1, 1, .80), box(-.028, .89, -.134, .028, .955, -.118, HOOF, .006, col=(5, 4, 1.9)), box(.10, .80, -.13, .17, .90, -.075, LEATHER, .015), box(-.17, .82, -.12, -.11, .91, -.07, LEATHER, .015)]
    for q in belt:
        q.uv[:] = (.5, .02)
    # head, made looking along +x
    K = lambda y: y + 1.0  # noqa: E731
    h = flesh([ball((.010, 1.685, 0), (.090, .100, .077)), ball((.035, 1.628, 0), (.068, .070, .058)), ball((.070, 1.583, 0), (.026, .022, .027)), sweep([(.086, 1.675, 0), (.103, 1.645, 0), (.113, 1.625, 0), (.096, 1.617, 0)], [(.008, .010), (.010, .010), (.014, .011), (.009, .008)], 10, n=14),
               sweep([(.081, 1.683, -.042), (.095, 1.688, 0), (.081, 1.683, .042)], .0095, 8, n=12), *[ball((.060, 1.634, s * .038), (.024, .022, .018)) for s in S], ball((.093, 1.601, 0), (.011, .006, .021)), ball((.090, 1.591, 0), (.011, .006, .017)),
               *[ball((.0, 1.655, s * .078), (.017, .028, .009)) for s in S], sweep([(-.010, 1.40, 0), (-.005, 1.52, 0), (.010, 1.60, 0)], [(.056, .054), (.047, .046), (.046, .048)], 14, n=14)], .0062, 2, SKIN)
    sock = np.min([np.linalg.norm(h.v - A(.089, 1.664, s * .031), axis=1) for s in S], 0)
    h.v -= normals(h) * (.006 * smooth(.020, .006, sock))[:, None]
    h.col[:, :3] *= (1 - .45 * smooth(.022, .012, sock))[:, None]
    lips = smooth(.017, .010, np.linalg.norm((h.v - A(.100, 1.596, 0)) * A(1, 1.3, .6), axis=1))
    h.paint(h.col[:, :3] * (1 - lips[:, None] * A(.08, .20, .18)))
    face = [h]
    for s in S:
        e = ball((.0790, 1.664, s * .031), (.0125, .0070, .0135), 10, CLOTH)
        e.uv[:] = 1
        face += [e, ball((.0900, 1.664, s * .0305), (.0036, .0066, .0064), 8, HOOF), sweep([(.084, 1.6815, s * .014), (.088, 1.6855, s * .032), (.074, 1.680, s * .052)], [(.005, .004), (.005, .004), (.002, .002)], 5, MANE, 8), sweep([(.0865, 1.6735, s * .018), (.0885, 1.6755, s * .031), (.079, 1.670, s * .046)], .0026, 5, MANE, 8)]
    cap = flesh([ball((-.004, 1.697, 0), (.101, .102, .089)), ball((-.050, 1.645, 0), (.055, .075, .072)), sweep([(-.05, 1.73, 0), (-.105, 1.745, 0), (-.13, 1.735, 0)], [(.05, .04), (.03, .028), (.022, .022)], 10, n=10)], .009, 2, MANE)
    front = smooth(.028, .050, cap.v[:, 0]) * smooth(1.744, 1.724, cap.v[:, 1])
    cap.v[:, 0] -= front * .055
    hair = [cap, lathe([(.020, -.008), (.028, -.006), (.028, .006), (.020, .008)], 12, LEATHER, 'x', at=(-.125, 1.737, 0))]
    roots = [A(-.135, 1.735, 0) + d.normal(0, .010, 3) for _ in range(16)]
    hair += locks(d, roots, [unit(A(-1, -.1, 0) + d.normal(0, .22, 3)) for _ in range(16)], .21, .016)
    roots, aims = [], []
    for z in np.linspace(-.072, .072, 15):                 # a fringe, parted, and strands before the ears
        roots.append(A(.035 - abs(z) * .5, 1.782 - abs(z) * .35, z))
        aims.append(unit(A(.9 - abs(z) * 6, -.25, np.sign(z + .012) * .70)))
    hair += locks(d, roots, aims, .088, .017, 7, fall=.9)
    for s in S:
        hair += locks(d, [A(.045 - i * .014, 1.715, s * .077) for i in range(4)], [unit(A(.10, -1, s * .05))] * 4, .10, .011, 6)
    headparts = [q.turn('y', math.pi / 2) for q in face + hair]
    # on the back: a bedroll and a quiver of arrows
    roll = lathe([(.01, -.26), (.07, -.26), (.082, -.245), (.082, .245), (.07, .26), (.01, .26)], 22, CLOTH, 'x', col=(.70, .52, .34)).turn('z', 1.05).move(0, 1.10, .305)
    roll.uv[:] = 1
    pack = [roll]
    for s in S:
        pack.append(lathe([(.088, -.014), (.088, .014)], 20, LEATHER, 'x').turn('z', 1.05).move(s * .075, 1.10 + s * .13, .305))
    pack.append(sweep([(.13, .92, .33), (.155, 1.42, .30)], [(.040, .040), (.052, .052)], 14, LEATHER))
    pack.append(sweep([(.16, 1.38, .25), (.10, 1.44, .06), (-.02, 1.38, -.145), (-.13, 1.14, -.12)], (.018, .006), 5, LEATHER, 22))
    for q in pack[1:]:
        q.uv[:] = (.5, .02)
    for i in range(5):
        x, z = .155 + .022 * math.cos(i * 1.3), .30 + .022 * math.sin(i * 1.3)
        l = 1.60 + .03 * (i % 3)
        pack.append(sweep([(x, 1.35, z), (x + .01, l, z)], .0045, 5, BARK, col=(1.6, 1.6, 1.5)))
        for q in (0, 2.1, 4.2):
            f = box(0, l - .075, -.0015, .022, l - .008, .0015, CLOTH, col=(.80, .32, .22)).turn('y', q).move(x + .01, 0, z)
            f.uv[:] = 1
            pack.append(f)
    top = [cape, hood, clasp, tunic, *belt, *headparts, *pack]
    # an arm hangs from the shoulder: a wide sleeve, a wrapped wrist, a hand
    out = {'cloak': [cloak], 'top': top}
    for s, name in ((-1, 'armL'), (1, 'armR')):
        rows = []
        for y, z, r in spline([(.02, 0, .050), (-.02, 0, .068), (-.14, -.010, .062), (-.30, -.024, .066), (-.44, -.040, .078), (-.50, -.046, .084)], 26):
            b = np.linspace(0, 2 * math.pi, 26, endpoint=False)
            rr = r * (1 + .05 * np.sin(b * 5 + y * 20) + .05 * math.sin(y * 60))
            rows.append(np.stack([np.cos(b) * rr, np.full(26, y), z - np.sin(b) * rr], 1))
        sl = skin(rows, WING, False, flip=True)
        sl.uv[:] = (.5, .5)
        sl.paint(lambda v: 1 - smooth(-.455, -.470, v[:, 1])[:, None] * (1 - A(.78, .57, .20)))
        wrist = sweep([(0, -.40, -.036), (0, -.535, -.055)], [(.034, .034), (.030, .029)], 12, LEATHER, 8)
        hand = [sweep([(0, -.50, -.05), (0, -.56, -.060), (0, -.605, -.068)], [(.021, .027), (.019, .037), (.016, .036)], 12, n=12, up=A(0, 0, 1))]
        for i in range(4):
            z = -.040 - i * .0185
            hand.append(sweep([(0, -.60, z), (-s * .004, -.640, z - .004), (-s * .020, -.668, z - .006)], [(.0088, .0088), (.0082, .0082), (.006, .006)], 7, n=8))
        hand.append(sweep([(0, -.55, -.090), (-s * .012, -.585, -.112), (-s * .018, -.615, -.114)], [(.011, .011), (.0095, .0095), (.007, .007)], 7, n=8))
        out[name] = [sl, wrist, flesh(hand, .0052, 2, SKIN)]
    thigh = flesh([sweep([(0, .05, 0), (0, -.10, -.005), (0, -.28, -.004), (0, -.42, 0)], [(.088, .095), (.082, .090), (.064, .070), (.056, .060)], 16, n=24)], .011, 3, TROUSER)
    rough(thigh, .007, 15, 4)
    shin = flesh([sweep([(0, .02, 0), (0, -.10, .012), (0, -.24, .008), (0, -.36, 0)], [(.056, .058), (.056, .064), (.044, .048), (.040, .046)], 16, n=22), ball((0, -.385, .012), (.040, .040, .050)), sweep([(0, -.385, .02), (0, -.395, -.07), (0, -.405, -.155)], [(.040, .036), (.044, .030), (.036, .020)], 14, n=16, up=UP)], .0085, 2, LEATHER)
    shin.uv = np.stack([np.zeros(len(shin.v)), shin.v[:, 1] * 2.3], 1)
    cuff = lathe([(.060, -.035), (.068, -.030), (.070, .010), (.062, .016)], 20, LEATHER)
    cuff.uv[:] = (.5, .02)
    sole = [box(-.040, -.430, -.172, .040, -.412, .060, HOOF, .008)]
    out['thigh'], out['shin'] = [thigh], [shin, cuff, *sole]
    # a wooden flute, held to the lips
    p0, p1 = A(0, 1.565, -.105), A(0, 1.36, -.43)
    flute = [sweep([p0, p0 * .97 + p1 * .03, p0 * .5 + p1 * .5, p1], [(.008, .008), (.013, .013), (.0125, .0125), (.015, .015)], 12, BARK, 20, col=(1.9, 1.7, 1.4))]
    for t in (.16, .88):
        c = p0 * (1 - t) + p1 * t
        k = unit(p1 - p0) * .012
        flute.append(sweep([c - k, c + k], .0165, 12, HOOF, col=(5, 4, 1.9)))
    for t in np.linspace(.32, .78, 6):
        flute.append(ball(p0 * (1 - t) + p1 * t + A(0, .0125, -.0078), .0048, 6, HOOF))
    out['flute'] = flute
    # the cloak as a sail between both hands, on thin ribs
    nu, nv = 73, 25
    U, V = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(0, 1, nv), indexing='ij')
    u, v = U.ravel(), V.ravel()
    ab = np.abs(u)
    lobes = .13 * np.abs(np.sin(u * math.pi * 2.5)) * (1 - v)
    puff = .10 * np.abs(np.sin(u * math.pi * 2.5)) * np.sin(v * math.pi)
    z = .10 + ab * .35 + (1 - v) * (1.25 * (1 - ab ** 2.2) + .12 - lobes)
    pos = lambda u_, v_, up_=0.: (u_ * 1.75, .42 * (1 - abs(u_) ** 1.8) + (1 - v_) * .1 + up_, .10 + abs(u_) * .35 + (1 - v_) * (1.25 * (1 - abs(u_) ** 2.2) + .12))  # noqa: E731
    f = [(i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1) for i in range(nu - 1) for j in range(nv - 1)]
    sail = P(np.stack([u * 1.75, .42 * (1 - ab ** 1.8) + (1 - v) * .1 + puff, z], 1), f, WING, np.stack([(u + 1) / 2, v], 1))
    hem = smooth(.10, .06, v) * (1 - ab ** 6)
    sail.paint(1 - hem[:, None] * (1 - A(.78, .57, .20)))
    out['sail'] = [sail]
    for u0 in (-.8, -.6, -.4, -.2, 0, .2, .4, .6, .8):
        r = sweep([pos(u0, q, -.006) for q in np.linspace(.02, 1, 9)], .009, 5, WING, 14)
        r.uv[:] = (.5, .5)
        out['sail'].append(r.paint((.50, .36, .22)))
    e = sweep([pos(q, 1) for q in np.linspace(-1, 1, 31)], .016, 7, WING)
    e.uv[:] = (.5, .5)
    out['sail'].append(e.paint((.50, .36, .22)))
    return out
