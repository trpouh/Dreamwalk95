"""The horn station itself: every building, horn, mast and rail."""
import math
import random
import numpy as np
from kit import Part, SOLIDS, V, fbm, smooth, solid, unit, vnoise

R = random.Random(7)
TAU = math.tau

# lm gets a lightmap; vc carries its light per vertex (thin or huge things)
lm, vc = Part('lm'), Part('vc')
BEACONS = []  # x, y, z, kind (0 red, 1 amber), size
# a straight throat from the driver plate (z0) to zf, then the flare up to the mouth at z1
HORN = dict(y=37.5, z0=-3.9, zf=11.0, z1=30.0, r0=11.0, r1=22.0, power=1.3)


# ---------------- horns ----------------

def horn_r(z, h=HORN):
    t = np.clip((z - h['zf']) / (h['z1'] - h['zf']), 0, 1)
    return h['r0'] + (h['r1'] - h['r0']) * t ** h['power']


def horn(cx, k, detail):
    """Horn on the axis x = cx, scaled by k about its mouth plane's height."""
    cy, z1 = HORN['y'] - (1 - k) * 16, HORN['z1']
    N = 96 if detail else 72
    ang = np.linspace(0, TAU, N + 1)
    ring = lambda r, a, z: (cx + math.sin(a) * r * k, cy - math.cos(a) * r * k, z)
    away = lambda p: V(p[0] - cx, p[1] - cy, 0)
    into = lambda p: -away(p)
    zs = np.concatenate([np.linspace(HORN['z0'], HORN['zf'], 9)[:-1], np.linspace(HORN['zf'], z1, 18)])
    metre = lambda a, z: (a * 16 * k, z)
    lm.patch(lambda a, z: ring(horn_r(z), a, z), ang, zs, 'hornin', into, metre, True)
    out = lambda z: horn_r(z) + 0.75 + 0.5 * smooth(8, 0, z)
    lm.patch(lambda a, z: ring(out(z), a, z), ang, zs, 'hornout', away, metre, True)
    # rolled lip
    prof = [(horn_r(z1), 0), (horn_r(z1) + 0.12, 0.3), (horn_r(z1) + 0.5, 0.45), (horn_r(z1) + 1.0, 0.3), (horn_r(z1) + 1.15, -0.1), (horn_r(z1) + 1.0, -0.7), (out(z1 - 0.8), -0.8)]
    lm.patch(lambda a, i: ring(prof[int(i)][0], a, z1 + prof[int(i)][1]), ang, range(len(prof)), 'hornout', lambda p: V(0, 0, 1), lambda a, i: (a * 22 * k, i * 0.35), True)
    # stiffening rings, flanged
    for z in (1.5, 6.5, 11.5, 16.5, 21, 25.2):
        w, h = 0.16, 0.42 if z < 20 else 0.34
        r = out(z)
        for (ra, za, rb, zb, f) in ((r - .1, z - w, r + h, z - w, V(0, 0, -1)), (r + h, z - w, r + h, z + w, None), (r + h, z + w, r - .1, z + w, V(0, 0, 1))):
            lm.patch(lambda a, t: ring(ra + (rb - ra) * t, a, za + (zb - za) * t), ang, (0, 1), 'steel', (lambda p, f=f: f) if f is not None else away, lambda a, t: (a * 16, t * 0.4), True)
    # stringers between the rings
    for i in range(24 if detail else 18):
        a = (i + 0.5) / (24 if detail else 18) * TAU
        for z in np.arange(1.5, 26, 5):
            p, q = ring(out(z) + 0.14, a, z), ring(out(z + 5 if z < 24 else 29) + 0.14, a, z + 5 if z < 24 else 29)
            vc.tube(p, q, 0.11, 'steel', 4, 3)
    # walkway hoops around the rim
    posts = 80 if detail else 60
    hoop = [ring(horn_r(z1) + 2.0, i / posts * TAU, z1 - 0.4) for i in range(posts + 1)]
    hoop2 = [ring(horn_r(z1) + 1.55, i / posts * TAU, z1 - 1.3) for i in range(posts + 1)]
    for i in range(posts):
        a = i / posts * TAU
        vc.tube(ring(horn_r(z1) + 0.8, a, z1 - 0.4), hoop[i], 0.045, 'rail', 4)
        vc.tube(ring(horn_r(z1) + 0.6, a, z1 - 1.3), hoop2[i], 0.04, 'rail', 4)
        vc.tube(hoop[i], hoop[i + 1], 0.05, 'rail', 4)
        vc.tube(hoop2[i], hoop2[i + 1], 0.04, 'rail', 4)
    # pipes and cable runs along the outside
    for a, r in ((1.9, .2), (2.02, .12), (2.1, .12), (4.35, .2), (1.2, .14), (3.3, .16)):
        pts = [ring(out(z) + 0.62, a, z) for z in np.linspace(-6, 24, 12)]
        for p, q in zip(pts, pts[1:]):
            lm.tube(p, q, r * k, 'steel', 8, 1)
    # throat: the driver plate and its bracing
    zb = HORN['z0']
    door = 1.3 if detail else 0
    disc_r = np.linspace(0.02, HORN['r0'], 8)
    if detail:  # plate with the doorway left out: columns of quads
        xs = sorted(set([-door, door] + list(np.linspace(-10.9, 10.9, 29))))
        half = lambda x: math.sqrt(max(0, HORN['r0'] ** 2 - x * x))
        for x0, x1 in zip(xs, xs[1:]):
            m = (x0 + x1) / 2
            lo = (lambda x: 29.3 - cy) if abs(m) < door else (lambda x: -half(x))
            lm.patch(lambda x, t: (x, cy + lo(x) + (half(x) - lo(x)) * t, zb), (x0, x1), np.linspace(0, 1, 5), 'driver', lambda p: V(0, 0, 1), lambda x, t: (x, t * 22))
    else:
        lm.patch(lambda a, r: ring(r, a, zb), ang, disc_r, 'driver', lambda p: V(0, 0, 1), lambda a, r: (a * r, r), True)
    # the plate's back, where it stands out past the machine house
    lm.patch(lambda a, r: ring(r, a, zb - 0.1), np.linspace(.16, TAU - .16, N), (5, out(zb)), 'hornout', lambda p: V(0, 0, -1), lambda a, r: (a * 11, r))
    for r in (3.2, 6.0, 9.0):
        for i in range(48):
            a, b = i / 48 * TAU, (i + 1) / 48 * TAU
            if detail and r > 6 and (a < 0.3 or a > TAU - 0.3 or b < .3):
                continue
            vc.tube(ring(r, a, zb + 0.25), ring(r, b, zb + 0.25), 0.16, 'steel', 6)
    for i in range(12):
        a = (i + 0.5) / 12 * TAU
        vc.tube(ring(1.2, a, zb + 0.6), ring(10.9, a, zb + 0.35), 0.17, 'steel', 6, 4)
    lm.patch(lambda a, i: ring((1.9, 1.9, 1.2, 0.01)[int(i)], a, zb + (0, 0.9, 1.5, 1.6)[int(i)]), np.linspace(0, TAU, 33), range(4), 'hornout', lambda p: V(0, 0, 1), lambda a, i: (a * 1.9, i), True)


def horn_carrier(cx, k, base, detail):
    """Turntable drum and the leaning machine house that holds a horn."""
    cy = HORN['y'] - (1 - k) * 16
    zc = -14.0
    # drum
    rd = 9 * k
    cut = math.asin(1.3 / rd) if detail else 0
    N = 64
    top = base + 3.2
    ring = lambda r, a, y: (cx + math.sin(a) * r, y, zc + math.cos(a) * r)
    away = lambda p: V(p[0] - cx, 0, p[2] - zc)
    metre = lambda a, y: (a * rd, y)
    if detail:
        lm.patch(lambda a, y: ring(rd, a, y), np.linspace(cut, TAU - cut, N), (base, base + 2.7), 'concrete', away, metre, True)
        lm.patch(lambda a, y: ring(rd, a, y), np.linspace(0, TAU, N + 1), (base + 2.7, top), 'concrete', away, metre, True)
        for i in range(48):  # collision: a ring of small boxes, open at the door
            a = i / 48 * TAU
            x, _, z = ring(rd - 0.5, a, 0)
            if not (abs(x - cx) < 1.95 and z > zc):
                solid(x - .6, base, z - .6, x + .6, top + 8, z + .6)
    else:
        lm.patch(lambda a, y: ring(rd, a, y), np.linspace(0, TAU, N + 1), (base, top), 'concrete', away, metre, True)
    for y, r, h in ((base + 0.0, rd + .35, .35), (top, rd + 1.5, .4), (top + .4, rd + .4, .8)):
        a0 = cut * 1.1 if detail and y == base else 0
        A = np.linspace(a0, TAU - a0, N)
        lm.patch(lambda a, t: ring(r, a, y + t), A, (0, h), 'concrete', away, metre, True)
        lm.patch(lambda a, q: ring(q, a, y + h), A, (rd - 2.5, r), 'concrete', lambda p: V(0, 1, 0), lambda a, q: (a * r, q))
        lm.patch(lambda a, q: ring(q, a, y), A, (rd - 2.5, r), 'concrete', lambda p: V(0, -1, 0), lambda a, q: (a * r, q))
    pts = [ring(rd + 1.4, i / 40 * TAU, top + .4) for i in range(41)]
    vc.rail(pts, walk=False, gap=2)

    # machine house: a side profile (z, y) extruded across x
    Y = lambda y: cy + (y - 36) * k
    b = top + 1.2
    prof = [(-6.5, b), (-6.5, Y(22)), (-4.2, Y(27)), (-4.2, Y(46)), (-8.5, Y(50.5)), (-20, Y(50.5)), (-25.5, Y(46)), (-27.5, Y(38)), (-27.5, Y(31)), (-20.5, Y(20.5)), (-19.5, b)]
    W = 8.6 * k
    cen = V(cx, Y(36), -15)
    for (za, ya), (zb, yb) in zip(prof, prof[1:] + prof[:1]):
        if (za, zb) == (-19.5, -6.5):
            continue
        L = math.hypot(zb - za, yb - ya)
        n = V(0, -(zb - za), yb - ya) / L  # outward for this winding
        n = -n if np.dot(n, V(0, (ya + yb) / 2, (za + zb) / 2) - V(0, cen[1], cen[2])) < 0 else n
        # the front has a hole for the passage to the throat
        cols = [(cx - W, cx + W, 0, 1)]
        if detail and za > -7 and zb > -7:
            cut = [float(np.clip((y - ya) / (yb - ya), 0, 1)) for y in (26.5, 29.3)]
            cols = [(-W, -1.3, 0, 1), (1.3, W, 0, 1)] + [(-1.3, 1.3, *c) for c in ((0, cut[0]), (cut[1], 1)) if c[1] > c[0] + 1e-6]
        for xa, xb, ta, tb in cols: lm.patch(lambda x, t: (x, ya + (yb - ya) * t, za + (zb - za) * t), np.linspace(xa, xb, 3), np.linspace(ta, tb, 3), 'concrete', lambda p, n=n: n, lambda x, t, L=L, ya=ya: (x, ya + t * L))
    # sides, sliced by height
    def span(y):
        zs = []
        for (za, ya), (zb, yb) in zip(prof, prof[1:] + prof[:1]):
            if min(ya, yb) <= y <= max(ya, yb) and ya != yb:
                zs.append(za + (zb - za) * (y - ya) / (yb - ya))
        return min(zs), max(zs)
    ys = sorted({y for _, y in prof} | set(np.linspace(b, Y(50.5), 8)))
    for s in (-1, 1):
        lm.patch(lambda t, y: (cx + s * W, y, span(y)[0] + (span(y)[1] - span(y)[0]) * t), np.linspace(0, 1, 5), ys, 'concrete', lambda p: V(s, 0, 0), lambda t, y: (span(y)[0] + (span(y)[1] - span(y)[0]) * t, y))
    # decks around the sides and the back
    for y in (Y(31), Y(35), Y(39), Y(43)):
        zb, zf = span(y)
        o, zf = 1.7 * k, zf - 3.5
        x0, x1 = cx - W - o, cx + W + o
        lm.box(x0, y - .28, zb - o, x1, y, zf, 'concrete', walk=False)
        vc.rail([(x0 + .1, y, zf), (x0 + .1, y, zb - o + .1), (x1 - .1, y, zb - o + .1), (x1 - .1, y, zf)], walk=False)
        for s in (-1, 1):
            for z in np.arange(zb + 1, zf - 1, 2.6):
                vc.tube((cx + s * W, y - 1.3, z), (cx + s * (W + o - .3), y - .28, z), .07, 'steel', 4)
        # a strip of small windows behind the rail
        if y in (Y(31), Y(39)):
            for s in (-1, 1):
                for z in np.arange(zb + 2.2, zf - 2, 2.2):
                    lit = R.random() < (.12 if detail else .06)
                    lm.rect('x', cx + s * (W + .03), z, y + 1.1, z + 1.5, y + 2.3, 'winlit' if lit else 'windark', s)
                    lm.box(cx + s * (W + .1) - .1, y + 2.3, z - .1, cx + s * (W + .1) + .1, y + 2.42, z + 1.6, 'steel', walk=False)
    # cabin and clutter on top
    y = Y(50.5)
    for x0, z0, x1, z1, h in ((-5, -18.5, 4, -10.5, 3.4), (-3.4, -17, 1, -12, 5.6)):
        lm.box(cx + x0 * k, y, z0, cx + x1 * k, y + h * k, z1, 'concrete', 'd', walk=False)
        lm.box(cx + x0 * k - .4, y + h * k, z0 - .4, cx + x1 * k + .4, y + h * k + .25, z1 + .4, 'concrete', walk=False)
    for z in np.arange(-17.8, -11.5, 1.6):
        lm.rect('x', cx + 4 * k + .03, z, y + 1.2 * k, z + 1.2, y + 2.5 * k, 'winlit' if detail and z < -15 else 'windark', 1)
    vc.rail([(cx - W + .1, y, -8.6), (cx + W - .1, y, -8.6), (cx + W - .1, y, -19.9), (cx - W + .1, y, -19.9), (cx - W + .1, y, -8.6)], walk=False)
    antenna(cx + 3 * k, y, -19, 7 * k)
    antenna(cx - 5 * k, y, -19.3, 4.5 * k)
    lattice(cx + 5.5 * k, y, -13, 6 * k, .35)
    vc.tube((cx - 1.5, y + 5.8 * k, -14.5), (cx - 1.5, y + 7.5 * k, -14.5), .3, 'steel', 8, 3)
    # struts from the house to the horn
    for a in (-.75, .75, 2.2, -2.2):
        for z, zz in ((-5, 9), (-8, 4)):
            r = horn_r(zz) + .8
            p = (cx + math.sin(a) * r * k, cy - math.cos(a) * r * k, zz)
            q = (cx + math.copysign(W - .3, math.sin(a)), cy - math.cos(a) * 9.5 * k, z)
            lm.tube(q, p, .3 * k, 'steel', 8, 1)
    # pipes down the side
    for z, r in ((-10, .22), (-10.7, .14), (-16.5, .28)):
        lm.tube((cx + W + .3, b, z), (cx + W + .3, Y(31) - .3, z), r * k, 'steel', 8, 1)


# ---------------- masts ----------------

def antenna(x, y, z, h):
    vc.tube((x, y, z), (x, y + h, z), .07, 'steel', 5, 3, .025)
    for q in (.45, .6, .75, .88):
        w = (1 - q) * 1.6 + .2
        a = R.random() * 3
        vc.tube((x - math.cos(a) * w, y + h * q, z - math.sin(a) * w), (x + math.cos(a) * w, y + h * q, z + math.sin(a) * w), .025, 'steel', 4)


def lattice(x, y, z, h, w, light=None):
    """Square lattice mast; `light` puts a lamp on top."""
    c = [(-w, -w), (w, -w), (w, w), (-w, w)]
    n = max(2, round(h / (w * 2.4)))
    for i, (a, b) in enumerate(c):
        a2, b2 = c[(i + 1) % 4]
        vc.tube((x + a, y, z + b), (x + a * .55, y + h, z + b * .55), .05 + w * .05, 'steel', 5, n)
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            s0, s1 = 1 - .45 * t0, 1 - .45 * t1
            vc.tube((x + a * s0, y + h * t0, z + b * s0), (x + a2 * s1, y + h * t1, z + b2 * s1), .025 + w * .03, 'steel', 4)
            vc.tube((x + a * s1, y + h * t1, z + b * s1), (x + a2 * s1, y + h * t1, z + b2 * s1), .025 + w * .03, 'steel', 4)
    if light is not None:
        vc.tube((x, y + h, z), (x, y + h + .5, z), .12, 'steel', 6, 2)
        vc.tube((x, y + h + .5, z), (x, y + h + 1.15, z), .26, 'amber' if light else 'beacon', 10)
        BEACONS.append([x, y + h + .85, z, light, 1.0])


# ---------------- buildings ----------------

def storey(x0, z0, x1, z1, y0, y1, sill, head, sides='ensw', lit=.7, seed=1, walk=True, bay=3.2):
    """A floor with a recessed band of windows on the given sides."""
    d = .55
    lm.box(x0, y0, z0, x1, sill, z1, 'concrete', 'd', walk=False)
    lm.box(x0, head, z0, x1, y1 - .3, z1, 'concrete', 'u', walk=False)
    ex = [x0 - (.45 if 'w' in sides else 0), z0 - (.45 if 'n' in sides else 0), x1 + (.45 if 'e' in sides else 0), z1 + (.45 if 's' in sides else 0)]
    lm.box(ex[0], y1 - .3, ex[1], ex[2], y1, ex[3], 'roof', walk=False)
    if walk:
        solid(x0, y0, z0, x1, y1, z1)
        solid(ex[0], y1 - .3, ex[1], ex[2], y1, ex[3])
    for side in 'ensw':
        along_z = side in 'ew'
        a0, a1 = (z0, z1) if along_z else (x0, x1)
        at = {'e': x1, 'w': x0, 's': z1, 'n': z0}[side]
        s = 1 if side in 'es' else -1
        ax = 'x' if along_z else 'z'
        if side not in sides:
            continue
        n = max(1, round((a1 - a0) / bay))
        w = (a1 - a0) / n
        for i in range(n):
            q0, q1 = a0 + i * w, a0 + (i + 1) * w
            on = vnoise(i * .37 + seed * 9.1, seed * 3.3) + R.random() * .35 < lit * 1.15
            lm.rect(ax, at - s * d, q0, sill, q1, head, 'winlit' if on else 'windark', s)
            def bar(p, half, depth, y0=sill, y1=head):
                lo, hi = sorted((at - s * d, at - s * (d - depth)))
                if along_z: lm.box(lo, y0, p - half, hi, y1, p + half, 'steel', 'ud' + ('w' if s > 0 else 'e'), walk=False)
                else: lm.box(p - half, y0, lo, p + half, y1, hi, 'steel', 'ud' + ('n' if s > 0 else 's'), walk=False)
            bar(q0, .16 if i % 2 == 0 else .07, .5 if i % 2 == 0 else .16)
            bar(q0 + w / 2, .035, .12)
            lo, hi = sorted((at - s * d, at - s * (d - .1)))
            ym = sill + (head - sill) * .68
            if along_z: lm.box(lo, ym - .03, q0, hi, ym + .03, q1, 'steel', 'ns', walk=False)
            else: lm.box(q0, ym - .03, lo, q1, ym + .03, hi, 'steel', 'ew', walk=False)


def unit_box(x, y, z, w, h, d):
    """Roof machinery: a cased unit with a louvred face."""
    lm.box(x, y + .15, z, x + w, y + h, z + d, 'panel', walk=False)
    solid(x, y, z, x + w, y + h, z + d)
    for k in np.arange(y + .4, y + h - .25, .16):
        lm.box(x + w, k, z + .15, x + w + .05, k + .07, z + d - .15, 'steel', 'w', walk=False)


def stairs(x0, x1, z, y0, y1, dz):
    """Straight flight from (z, y0) climbing towards dz * n."""
    n = round((y1 - y0) / .2)
    rise, go = (y1 - y0) / n, .36 * dz
    for i in range(n):
        a, b = sorted((z + go * i, z + go * (i + 1)))
        y = y0 + rise * (i + 1)
        lm.box(x0, y - .06, a - .03, x1, y, b + .03, 'grate', walk=False)
        solid(x0, y - .5, a, x1, y, b)
    end = z + go * n
    for x in (x0, x1):
        lm.tube((x, y0 - .1, z), (x, y1 - .1, end), .13, 'steel', 4, 1)
        for q in np.linspace(0, 1, 8):
            p = V(x, y0 + (y1 - y0) * q, z + (end - z) * q)
            vc.tube(p, p + V(0, 1.1, 0), .032, 'rail', 4)
        for h in (.55, 1.1):
            vc.tube((x, y0 + h, z), (x, y1 + h, end), .034, 'rail', 4, 4)
    lo, hi = sorted((z + go * 3, end))
    for x in (x0, x1):
        solid(x - .04, y0 + .8, lo, x + .04, y1 + 1, hi)
    return end


def main_building():
    # lower floor; its roof is the terrace
    storey(-30, -95, 20, 8, 4, 8, 5.1, 7.1, 'ensw', .85, 1)
    lm.box(-31, 2, -96, 21, 4.15, 9, 'concrete', 'd', walk=False)
    solid(-31, 2, -96, 21, 4.15, 9)
    # upper floor: south block, the watch room (built by hand), back, north block
    storey(-26, -34, 11, 4, 8, 12, 9.1, 11.2, 'esw', .9, 2)
    storey(-26, -62, -2, -34, 8, 12, 9.1, 11.2, 'w', .3, 3)
    storey(-26, -95, 11, -62, 8, 12, 9.1, 11.2, 'enw', .85, 4)
    storey(-20, -92, 3, -67, 12, 15.6, 13.1, 14.9, 'ensw', .6, 5)
    # horn B stands on its own plinth
    storey(-62, -32, -30, 3, 3, 9.5, 5.2, 7.4, 'nsw', .3, 6)

    xt = 19.9
    e0 = stairs(20.9, 23.1, -4, 4.1, 8, -1)       # shore -> terrace
    lm.box(20, 7.7, e0 - 2.2, 23.1, 8, e0, 'grate')
    vc.rail([(23.05, 8, e0), (23.05, 8, e0 - 2.15), (20.4, 8, e0 - 2.15)])
    vc.rail([(xt, 8, 7.9), (xt, 8, e0)])
    vc.rail([(xt, 8, e0 - 2.2), (xt, 8, -94.9), (11.6, 8, -94.9)])
    vc.rail([(xt, 8, 7.9), (-29.9, 8, 7.9), (-29.9, 8, 4)])
    for z in (e0, e0 - 2.15):
        for x in (20.6, 23):
            lm.tube((x, 3.6, z), (x, 7.8, z), .1, 'steel', 6)
    e1 = stairs(11.9, 14, -6, 8, 12, -1)          # terrace -> roof
    lm.box(11, 11.7, e1 - 2.2, 14, 12, e1, 'grate')
    vc.rail([(13.95, 12, e1), (13.95, 12, e1 - 2.15), (11.4, 12, e1 - 2.15)])
    for z in (e1, e1 - 2.1):
        lm.tube((13.8, 8, z), (13.8, 11.8, z), .1, 'steel', 6)
    x = 11.35
    vc.rail([(x, 12, 4.35), (x, 12, e1)])
    vc.rail([(x, 12, e1 - 2.2), (x, 12, -94.9)])
    vc.rail([(x, 12, 4.35), (-25.9, 12, 4.35), (-25.9, 12, -62)])
    vc.rail([(x, 12, -94.9), (-26, 12, -94.9)])
    vc.rail([(-20.3, 15.6, -66.7), (3.3, 15.6, -66.7), (3.3, 15.6, -92.3), (-20.3, 15.6, -92.3), (-20.3, 15.6, -66.7)], walk=False)

    # masts
    for a in ((5.5, 12, -58, 14.5, .7, 1), (7.5, 12, -75, 12, .5, 0), (6.5, 12, -87, 14, .5, 0), (-9, 15.6, -84, 17, .6, 0)):
        lattice(*a)
        solid(a[0] - a[4], a[1], a[2] - a[4], a[0] + a[4], a[1] + a[3], a[2] + a[4])
    for x, y, z, h in ((8.8, 12, -52, 9), (2, 12, -63.5, 8), (9, 12, -68, 6.5), (8.5, 12, -81, 9), (9.5, 12, -92, 7), (-3, 15.6, -72, 9), (1, 15.6, -78, 7), (-14, 15.6, -70, 11), (-1, 15.6, -89, 10), (17.5, 8, -90, 7), (18, 8, -70, 5)):
        antenna(x, y, z, h)
        solid(x - .1, y, z - .1, x + .1, y + h, z + .1)
    # guy wires
    for (bx, by, bz, h) in ((5.5, 12, -58, 14), (-9, 15.6, -84, 16)):
        for dx, dz in ((5, 5), (-6, 5), (5, -6), (-6, -5)):
            vc.tube((bx, by + h, bz), (bx + dx, 12.1 if by < 15 else 15.7, bz + dz), .018, 'steel', 3, 3)

    # roof machinery, ducts, tanks
    for a in ((-20, 12, -40, 3, 2.2, 4), (-14, 12, -52, 2.4, 1.8, 3), (-20, 12, -56, 4, 2.6, 3), (3, 12, -44, 2, 1.5, 2.6), (-6, 12, -39, 3.4, 2, 2.2), (4, 12, -30, 1.8, 1.4, 2.2),
              (15.5, 8, -28, 1.8, 1.7, 3), (15.8, 8, -60, 1.6, 1.4, 2.4), (15.8, 8, -66, 1.6, 1.4, 2.4), (-29, 8, -48, 2.2, 2, 5), (-28.6, 8, -70, 2, 1.8, 3), (15.5, 8, 2, 2.2, 1.5, 3)):
        unit_box(*a)
    for x, z0, z1, y in ((-9, -60, -30, 12.6), (-8.2, -60, -30, 12.6), (18.9, -58, -30, 8.35), (18.4, -58, -30, 8.35)):
        lm.tube((x, y, z0), (x, y, z1), .2, 'steel', 8, 6)
        solid(x - .2, y - .4, z0, x + .2, y + .2, z1)
        for z in np.arange(z0 + 1, z1, 4):
            lm.box(x - .3, y - .62 if y > 12 else y - .35, z, x + .3, y - .15, z + .2, 'concrete', 'd', walk=False)
    for x, z in ((-23, -20), (-23, -14)):
        lm.patch(lambda a, t: (x + math.cos(a) * 1.7, 12 + t, z + math.sin(a) * 1.7), np.linspace(0, TAU, 25), (0, 3.6), 'panel', lambda p: V(p[0] - x, 0, p[2] - z), lambda a, t: (a * 1.7, t), True)
        lm.patch(lambda a, r: (x + math.cos(a) * r, 15.6 + (1.7 - r) * .3, z + math.sin(a) * r), np.linspace(0, TAU, 25), (.02, 1.7), 'panel', lambda p: V(0, 1, 0), lambda a, r: (a * r, r), True)
        solid(x - 1.5, 12, z - 1.5, x + 1.5, 16, z + 1.5)
    # small lamps over the terrace stairs and on the walls
    for x, y, z in ((20.15, 7.35, -8), (11.15, 11.5, -37), (11.15, 11.5, -43), (20.15, 7.35, -40), (20.15, 7.35, -70), (11.15, 11.5, -14)):
        lm.box(x, y, z - .25, x + .18, y + .14, z + .25, 'lamp', 'w', walk=False)


def watch_room():
    """The room you can walk into: x -2..11, z -62..-34, y 8..12."""
    x0, x1, z0, z1, y0, y1 = -2, 11, -62, -34, 8.02, 11.55
    d0, d1 = -41.2, -38.8  # door
    lm.rect('y', y0, x0, z0, x1 - .1, z1, 'floor', 1)
    lm.rect('y', y1, x0, z0, x1 - .3, z1, 'iwall', -1)
    lm.rect('x', x0, z0, y0, z1, y1, 'iwall', 1)
    lm.rect('z', z0, x0, y0, x1, y1, 'iwall', 1)
    lm.rect('z', z1, x0, y0, x1, y1, 'iwall', -1)
    solid(x0 - 1, 8, z0, x0, 12, z1)
    lm.box(x0 - .2, 11.7, z0, x1 + .45, 12, z1, 'roof', walk=False)
    solid(x0 - .2, 11.7, z0, x1 + .45, 12, z1)
    for a, b in ((z0, d0), (d1, z1)):
        lm.box(x1 - .4, 8, a, x1, 9, b, 'concrete', 'd', walk=False)
        solid(x1 - .4, 8, a, x1, 12, b)
        lm.box(x1 - .4, 11.2, a, x1, 11.7, b, 'concrete', 'u', walk=False)
        n = max(1, round((b - a) / 2.33))
        for i in range(n + 1):
            z = a + (b - a) * i / n
            lm.box(x1 - .32, 9, z - .06, x1 - .1, 11.2, z + .06, 'steel', 'ud', walk=False)
        lm.rect('x', x1 - .2, a, 9, b, 11.2, 'glass', 1)
    lm.box(x1 - .5, 10.5, d0 - .06, x1 + .1, 11.7, d1 + .06, 'concrete', 'u', walk=False)
    for z in (d0, d1):
        lm.box(x1 - .5, 8, z - .1, x1 + .1, 10.5, z + .1, 'steel', 'd', walk=False)
        solid(x1 - .5, 8, z - .1, x1 + .1, 11, z + .1)
    # ceiling lamps, pipes and beams
    for z in np.arange(z0 + 3, z1 - 1, 5.5):
        for x in (2, 7):
            lm.box(x - .12, 11.38, z - .9, x + .12, 11.46, z + .9, 'lamp', walk=False)
            lm.box(x - .2, 11.46, z - 1, x + .2, y1, z + 1, 'steel', 'u', walk=False)
        lm.box(x0, 11.2, z + 2.6, x1 - .4, y1, z + 2.85, 'steel', 'u', walk=False)
    for x in (-1.4, -1.1, -.75):
        lm.tube((x, 11.2, z0), (x, 11.2, z1), .1, 'steel', 8, 1)
    # consoles under the windows
    for i, z in enumerate((-59.5, -56, -52.5, -49, -45.5)):
        lm.box(8.9, 8, z - 1.45, 10.3, 8.78, z + 1.45, 'desk', 'd', walk=False)
        solid(8.6, 8, z - 1.45, 10.6, 9.3, z + 1.45)
        # sloping panel
        lm.patch(lambda q, t: (8.75 + t * .75, 8.72 + t * .32, q), (z - 1.45, z + 1.45), (0, 1), 'panelboard', lambda p: V(-1, 1, 0), lambda q, t: (q, t * .8))
        lm.box(9.5, 8.78, z - 1.45, 10.3, 9.04, z + 1.45, 'desk', 'dw', walk=False)
        for s in (-.72, .72):
            lm.box(9.72, 9.12, z + s - .48, 10.2, 9.86, z + s + .48, 'desk', walk=False)
            lm.rect('x', 9.71, z + s - .4, 9.2, z + s + .4, 9.78, 'screen', -1)
        chair(7.7, z + R.uniform(-.4, .4), R.uniform(-.6, .6))
    # racks along the back wall
    for z in np.arange(-60.5, -44, 1.25):
        h = 10.3 if R.random() < .8 else 9.9
        lm.box(-1.9, 8, z, -.95, h, z + 1.15, 'desk', 'dw', walk=False)
        lm.rect('x', -.94, z + .1, 8.2, z + 1.05, h - .12, 'rack', 1)
    solid(-2, 8, -60.5, -.95, 10.4, -44)
    # chart table
    lm.box(2, 8.86, -55, 4.6, 8.95, -50.4, 'desk', walk=False)
    lm.rect('y', 8.955, 2.2, -54.7, 4.4, -50.7, 'chart', 1)
    for x in (2.15, 4.45):
        for z in (-54.8, -50.6):
            lm.box(x - .05, 8, z - .05, x + .05, 8.86, z + .05, 'steel', 'ud', walk=False)
    solid(2, 8, -55, 4.6, 8.95, -50.4)
    # lockers, bench, crates near the door
    for z in np.arange(-43, -36.5, .62):
        lm.box(-1.95, 8, z, -1.35, 10, z + .58, 'panel', 'dw', walk=False)
    solid(-2, 8, -43, -1.35, 10, -36.5)
    lm.box(1.5, 8.42, -35.1, 4.5, 8.5, -34.5, 'desk', walk=False)
    for x in (1.7, 4.3):
        lm.box(x - .04, 8, -35, x + .04, 8.42, -34.6, 'steel', 'ud', walk=False)
    solid(1.5, 8, -35.1, 4.5, 8.5, -34.5)
    lm.box(7.5, 8, -35.6, 8.7, 8.8, -34.5, 'panel', 'd')
    lm.box(7.7, 8.8, -35.4, 8.5, 9.3, -34.7, 'panel', 'd', walk=False)
    # the signal desk: a pedestal with the lever
    lm.box(5.6, 8, -47.6, 6.3, 8.95, -46.4, 'desk', 'd')
    lm.box(5.52, 8.95, -47.68, 6.38, 9.02, -46.32, 'steel', walk=False)
    lm.box(5.75, 9.02, -46.75, 6.15, 9.08, -46.5, 'amber', 'd', walk=False)


def chair(x, z, yaw):
    c, s = math.cos(yaw), math.sin(yaw)
    p = lambda a, b, y: (x + a * c - b * s, y, z + a * s + b * c)
    lm.tube((x, 8, z), (x, 8.45, z), .04, 'steel', 6)
    for i in range(5):
        a = i / 5 * TAU
        lm.tube((x, 8.08, z), (x + math.cos(a) * .3, 8.04, z + math.sin(a) * .3), .03, 'steel', 4)
    for (a0, b0, y0, a1, b1, y1) in ((-.24, -.24, 8.45, .24, .24, 8.53), (-.3, -.22, 8.65, -.24, .22, 9.1)):
        q = [p(a, b, y) for a, b, y in ((a0, b0, y0), (a1, b0, y0), (a1, b1, y0), (a0, b1, y0), (a0, b0, y1), (a1, b0, y1), (a1, b1, y1), (a0, b1, y1))]
        cen = sum(np.array(k) for k in q) / 8
        for f in ((0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            k = [np.array(q[i]) for i in f]
            lm.patch(lambda u, v: k[0] * (1 - u) * (1 - v) + k[1] * u * (1 - v) + k[2] * u * v + k[3] * (1 - u) * v, (0, 1), (0, 1), 'seat', lambda _, m=sum(k) / 4: m - cen, lambda u, v: (u * .5, v * .5))
    solid(x - .2, 8, z - .2, x + .2, 9.1, z + .2)


LIFT = dict(z0=-18.2, z1=-15.8, half=1.2, low=12.02, high=26.52)


def lift_ways():
    """Passages from the drum door to the lift, and from the lift to the throat."""
    for y, za, zb, h in ((12.02, -15.6, -4.9, 2.68), (26.52, -15.6, HORN['z0'] + .02, 2.78)):
        w = 1.3
        lm.rect('y', y, -w, za, w, zb, 'floor', 1)
        lm.rect('y', y + h, -w, za, w, zb, 'iwall', -1)
        for s in (-1, 1):
            lm.rect('x', s * w, za, y, zb, y + h, 'iwall', -s)
            solid(min(s * w, s * (w + 1.2)), y - .5, za - 3, max(s * w, s * (w + 1.2)), y + h, zb)
            lm.tube((s * (w - .12), y + h - .25, za), (s * (w - .12), y + h - .25, zb), .07, 'steel', 6)
            vc.tube((s * (w - .08), y + 1, za + .5), (s * (w - .08), y + 1, zb - .4), .03, 'rail', 5, 3)
        solid(-w, y - .4, za - .3, w, y, zb)
        # frame around the lift door
        for s in (-1, 1):
            lm.box(min(s * .95, s * w), y, za - .02, max(s * .95, s * w), y + 2.3, za + .12, 'steel', 'ud', walk=False)
            solid(min(s * .95, s * w), y, za - .1, max(s * .95, s * w), y + 2.3, za + .12)
        lm.box(-w, y + 2.3, za - .02, w, y + h, za + .12, 'steel', 'u', walk=False)
        lm.box(-.35, y + h - .1, (za + zb) / 2 - .5, .35, y + h - .02, (za + zb) / 2 + .5, 'lamp', 'u', walk=False)
    solid(-2, 11, -20, 2, 40, -18.3)  # back of the shaft
    # threshold in the throat, and hand lines along the horn floor
    lm.box(-1.45, 26.3, HORN['z0'] - .05, 1.45, 26.53, HORN['z0'] + .6, 'grate', walk=False)
    # guard rail just inside the mouth
    z = 27.6
    r, cy = horn_r(z), HORN['y']
    for q in range(-14, 14):
        a, b = q / 14 * .95, (q + 1) / 14 * .95
        p, n = V(math.sin(a) * r, cy - math.cos(a) * r, z), V(math.sin(b) * r, cy - math.cos(b) * r, z)
        up, un = V(-math.sin(a), math.cos(a), 0) * 1.1, V(-math.sin(b), math.cos(b), 0) * 1.1
        vc.tube(p, p + up, .04, 'rail', 4)
        for k in (.5, 1):
            vc.tube(p + up * k, n + un * k, .035, 'rail', 4)
    # red work lamps deep in the throat
    for a in (1.9, -1.9):
        p = V(math.sin(a) * 10.7, cy - math.cos(a) * 10.7, -1.8)
        lm.box(p[0] - .2, p[1] - .2, p[2] - .2, p[0] + .2, p[1] + .2, p[2] + .2, 'beacon', walk=False)


# ---------------- the lattice tower and the dish behind ----------------

def tower():
    cx, cz = -80, -16
    H = 168
    half = lambda y: 21 - 9 * float(np.clip(y / 95, 0, 1))
    lv = [1.5, 16, 30, 43, 55, 66, 76, 86, 97, 109, 121, 133, 145, 157, H]
    C = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    at = lambda i, y, k=1.0: V(cx + C[i][0] * half(y) * k, y, cz + C[i][1] * half(y) * k)
    for i in range(4):
        for a, b in zip(lv, lv[1:]):
            vc.tube(at(i, a), at(i, b), 1.05 if a < 95 else .8, 'steel', 10, 4)
            for k, r in ((.86, .42),):
                vc.tube(at(i, a, k), at(i, b, k), r, 'steel', 6, 3)
                m = (a + b) / 2
                for y in np.linspace(a, b, 6):
                    vc.tube(at(i, y), at(i, y, k), .16, 'steel', 4)
        lm.box(at(i, 0)[0] - 3, -2, at(i, 0)[2] - 3, at(i, 0)[0] + 3, 5.2, at(i, 0)[2] + 3, 'concrete', 'd')
        j = (i + 1) % 4
        for n, (a, b) in enumerate(zip(lv, lv[1:])):
            p, q, s, t = at(i, a), at(j, a), at(i, b), at(j, b)
            vc.tube(p, t, .46, 'steel', 7, 8)
            vc.tube(q, s, .46, 'steel', 7, 8)
            vc.tube(s, t, .5, 'steel', 7, 8)
            c, mid = (p + q + s + t) / 4, (s + t) / 2
            # secondary members
            for e, f in ((p, q), (s, t), (p, s), (q, t)):
                vc.tube((e + f) / 2, (c + e) / 2, .2, 'steel', 5, 3)
                vc.tube((e + f) / 2, (c + f) / 2, .2, 'steel', 5, 3)
            vc.tube(mid, c, .22, 'steel', 5, 3)
            # inner diaphragm
            if n % 2:
                vc.tube(s, at((i + 2) % 4, b), .3, 'steel', 6, 6)
                vc.tube((s + t) / 2, (at(j, b) + at((j + 1) % 4, b)) / 2, .3, 'steel', 6, 6)
    # lift column, stairs and pipes up the middle
    for dx, dz in ((-2, -2), (2, -2), (2, 2), (-2, 2)):
        vc.tube((cx + dx, 2, cz + dz), (cx + dx, H, cz + dz), .24, 'steel', 5, 30)
    for k, y in enumerate(np.arange(4, H - 4, 4)):
        s = 1 if k % 2 else -1
        for d in (-2, 2):
            vc.tube((cx - 2 * s, y, cz + d), (cx + 2 * s, y + 4, cz + d), .13, 'steel', 4)
            vc.tube((cx - 2, y, cz + d), (cx + 2, y, cz + d), .13, 'steel', 4)
            vc.tube((cx + d, y, cz - 2), (cx + d, y, cz + 2), .13, 'steel', 4)
    for x, z, r in ((3.4, 0, .5), (3.4, 1.3, .32), (0, 3.2, .4)):
        vc.tube((cx + x, 2, cz + z), (cx + x, H, cz + z), r, 'steel', 8, 30)
    # platforms with sheds
    for y, k, h in ((66, 1.22, 3), (97, 1.35, 5), (133, 1.3, 4)):
        w = half(y) * k
        vc.box(cx - w, y - .5, cz - w, cx + w, y, cz + w, 'steel', walk=False, cell=3)
        vc.rail([(cx - w, y, cz - w), (cx + w, y, cz - w), (cx + w, y, cz + w), (cx - w, y, cz + w), (cx - w, y, cz - w)], walk=False, h=1.5, bars=(.7, 1.5), gap=2.5)
        for x, z, a, b in ((-.7, .2, .5, .7), (.1, -.8, .7, .5), (.3, .4, .5, .4)):
            vc.box(cx + x * w, y, cz + z * w, cx + (x + a) * w, y + h * (.7 + a), cz + (z + b * .7) * w, 'panel', 'd', walk=False, cell=3)
        for q in np.linspace(-1, 1, 9):
            for s in (-1, 1):
                vc.tube((cx + q * w, y - .5, cz + s * w), (cx + q * half(y), y - 5, cz + s * half(y)), .18, 'steel', 4, 2)
                vc.tube((cx + s * w, y - .5, cz + q * w), (cx + s * half(y), y - 5, cz + q * half(y)), .18, 'steel', 4, 2)
    for dx, dz, y in ((-1, 1, 97), (1, 1, 97), (1, 1, 66), (1, -1, 133)):
        k = 1.35 if y == 97 else 1.22
        w = half(y) * k
        BEACONS.append([cx + dx * w, y + 2.2, cz + dz * w, 0, 1.3])
        vc.tube((cx + dx * w, y, cz + dz * w), (cx + dx * w, y + 2.6, cz + dz * w), .35, 'beacon', 6)
    # legs block the way
    for i in range(4):
        p = at(i, 5)
        solid(p[0] - 1.4, 0, p[2] - 1.4, p[0] + 1.4, 20, p[2] + 1.4)


DISH = dict(c=(8, 188, -222), n=(.13, .06, .99), r=212.0, depth=52.0)


def dish():
    c, n, RD, D = V(*DISH['c']), unit(V(*DISH['n'])), DISH['r'], DISH['depth']
    u = unit(np.cross(V(0, 1, 0), n))
    w = np.cross(n, u)
    at = lambda a, r, off=0: c + (u * math.sin(a) - w * math.cos(a)) * r + n * (D * (r / RD) ** 2 - D + off)
    A = np.linspace(0, TAU, 193)
    vc.patch(at, A, np.linspace(3, RD, 72), 'dish', lambda p: n, lambda a, r: (a / TAU * 96, r), True)
    # deep box rim with a walkway
    N = 192
    P = [(RD, 0), (RD + .3, 1.2), (RD + 3.2, 1.2), (RD + 3.2, -4), (RD - 1, -4)]
    ring = lambda a, i: c + (u * math.sin(a) - w * math.cos(a)) * P[int(i)][0] + n * P[int(i)][1]
    for i in range(4):
        f = (lambda p: c - p) if i == 0 else (lambda p: n) if i == 1 else (lambda p: p - c) if i == 2 else (lambda p: -n)
        vc.patch(ring, A, (i, i + 1), 'panel', f, lambda a, q: (a * RD, q * 3))
    for i in range(N):
        a, b = i / N * TAU, (i + 1) / N * TAU
        o = lambda a, r, h: c + (u * math.sin(a) - w * math.cos(a)) * r + n * h
        for h in (2.2, 3.2):
            vc.tube(o(a, RD + 3, h), o(b, RD + 3, h), .11, 'steel', 4)
        vc.tube(o(a, RD + 3, 1.2), o(a, RD + 3, 3.2), .1, 'steel', 4)
        # backing truss, seen past the edge
        vc.tube(o(a, RD + 3, -4), o(b, RD - 2, -14), .3, 'steel', 5, 3)
        vc.tube(o(b, RD + 3, -4), o(a, RD - 2, -14), .3, 'steel', 5, 3)
        vc.tube(o(a, RD - 2, -14), o(b, RD - 2, -14), .4, 'steel', 5)
        if i % 2 == 0:
            vc.tube(o(a, RD - 2, -14), o(a, RD - 40, -36), .35, 'steel', 5, 3)
    for a, r in ((.62, RD + 3), (1.05, RD + 3), (1.5, RD + 3)):
        p = c + (u * math.sin(a) - w * math.cos(a)) * r + n * 3.4
        BEACONS.append([*p, 0, 1.3])


# ---------------- moving parts ----------------

def movers():
    """Separate nodes, modelled around their own origin. Lit in the game."""
    out = []
    cab = Part('lift')
    h, a, b = 1.2, -1.2, 1.2
    cab.rect('y', 0, -h, a, h, b, 'floor', 1)
    cab.rect('y', 2.5, -h, a, h, b, 'iwall', -1)
    cab.rect('x', -h, a, 0, b, 2.5, 'iwall', 1)
    cab.rect('x', h, a, 0, b, 2.5, 'iwall', -1)
    cab.rect('z', a, -h, 0, h, 2.5, 'iwall', 1)
    for s in (-1, 1):
        cab.box(min(s * .95, s * h), 0, b - .1, max(s * .95, s * h), 2.5, b, 'steel', 'ud', walk=False)
    cab.box(-.95, 2.3, b - .1, .95, 2.5, b, 'steel', 'u', walk=False)
    cab.box(-.45, 2.44, -.45, .45, 2.49, .45, 'lamp', 'u', walk=False)
    for y in (.95, 1.0):
        cab.tube((-h + .1, y, a), (-h + .1, y, b - .1), .03, 'rail', 5)
        cab.tube((h - .1, y, a), (h - .1, y, b - .1), .03, 'rail', 5)
        cab.tube((-h, y, a + .1), (h, y, a + .1), .03, 'rail', 5)
    cab.box(.98, 1.1, b - .16, 1.15, 1.5, b - .1, 'panelboard', walk=False)
    out.append(cab)
    leaf = Part('leaf')
    leaf.box(0, 0, -.04, .96, 2.3, .04, 'panel', walk=False)
    leaf.box(.9, .9, -.07, .94, 1.3, .07, 'rail', walk=False)
    leaf.box(.1, .12, -.05, .84, 1.0, .05, 'desk', walk=False)
    out.append(leaf)
    glass = Part('glassleaf')
    for y0, y1, z0, z1 in ((0, .3, 0, 1.2), (2.35, 2.5, 0, 1.2), (.3, 2.35, 0, .1), (.3, 2.35, 1.1, 1.2)):
        glass.box(-.05, y0, z0, .05, y1, z1, 'steel', walk=False)
    glass.rect('x', .0, .1, .3, 1.1, 2.35, 'glass', 1)
    out.append(glass)
    lever = Part('lever')
    lever.tube((0, 0, 0), (0, .42, 0), .022, 'rail', 8)
    lever.tube((0, .4, 0), (0, .52, 0), .045, 'beacon', 10)
    out.append(lever)
    return out


def build():
    horn(0, 1.0, True)
    horn(-46, .84, False)
    horn_carrier(0, 1.0, 12.0, True)
    horn_carrier(-46, .84, 9.5, False)
    main_building()
    watch_room()
    lift_ways()
    tower()
    dish()
    return lm, vc, movers()
