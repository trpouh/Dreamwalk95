"""Everything of stone: the ring, rocks, the leaning slab, cairns and bowls."""
import bmesh
from sculpt import *

ROCK, RING, BOWL = 0, 1, 4


def ring(p):
    """A hoop of thin beds of stone, laid round and round, each broken off at its own depth, with moss on its back."""
    d = np.random.default_rng(4)
    R, r, half = p['R'], p['r'], p['half']
    M, N, mid, deep = 104, 500, (R + r) / 2, (R - r) / 2
    a = np.linspace(0, 2 * math.pi, M, endpoint=False)
    k = (np.abs(np.cos(a)) ** 5 + np.abs(np.sin(a)) ** 5) ** (-1 / 5)
    u, w = np.cos(a) * k * deep, np.sin(a) * k * half            # out from the middle, and towards the viewer
    length = np.cumsum(np.hypot(np.diff(u, append=u[0]), np.diff(w, append=w[0])))
    bed = np.floor(length / length[-1] * 34).astype(int)
    T = np.linspace(0, 2 * math.pi, N, endpoint=False)
    depth = np.zeros((N, M))
    for b in range(34):
        at, back = d.uniform(0, 1), np.zeros(N)
        while at < 2 * math.pi + 1:
            n = d.uniform(.10, .75)
            back[(T >= at - 1) & (T < at - 1 + n)] = d.uniform(0, .34) + (.5 if d.random() < .06 else 0)
            at += n
        depth[:, bed == b] = back[:, None]
    groove = np.zeros(M)
    groove[np.diff(bed, prepend=bed[-1]) != 0] = .16
    depth += groove
    rows = []
    for i, t in enumerate(T):
        s = 1 - depth[i] / np.maximum(np.hypot(u, w), .1)
        rr = mid + u * s
        rows.append(np.stack([np.cos(t) * rr, p['y'] + np.sin(t) * rr, w * s], 1))
    q = skin(rows + [rows[0]], RING, False, True, flip=False)
    q.round = True
    n = normals(q)
    if np.dot(n[M // 2], q.v[M // 2] - A(mid, p['y'], 0)) < 0:
        q.f = [f[::-1] for f in q.f]
        n = -n
    big = noise3(q.v, .32, 7) - .5
    q.v = q.v + n * (big * 1.1 + (noise3(q.v, 1.7, 9) - .5) * .24)[:, None]
    # moss sits on whatever looks up, thick on the crown
    up = smooth(.15, .7, n[:, 1] + (noise3(q.v, .9, 3) - .5) * 1.3) * smooth(-3, 9, q.v[:, 1])
    crown = smooth(p['y'] + 8, p['y'] + 13, q.v[:, 1]) * smooth(.0, .6, n[:, 1])
    q.v = q.v + A(0, 1, 0) * (crown * (.25 + .9 * noise3(q.v, 1.1, 30) ** 2))[:, None]
    q.paint(np.stack([np.clip(up + crown, 0, 1), np.zeros(len(up)), np.ones(len(up))], 1))
    return [q]


# size, how blocky, moss
ROCKS = [((1.15, .55, .8), .9, .35), ((.8, .62, .7), .6, .1), ((1.7, .42, .75), 1., .5), ((.62, .9, .55), .8, .2), ((1.0, .8, .95), .3, .7)]


def hull(points):
    b = bmesh.new()
    for q in to_blender(points):
        b.verts.new(q)
    bmesh.ops.convex_hull(b, input=b.verts)
    bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS')
    b.verts.index_update()
    q = P(from_blender(np.array([v.co[:] for v in b.verts])), [tuple(v.index for v in f.verts) for f in b.faces])
    b.free()
    return q


def rock(seed, size, blocky, moss, kind=ROCK, voxel=.045):
    """Slate broken along its beds: a tilted block with pieces off its corners."""
    d = np.random.default_rng(seed + 60)
    pts = unit(d.normal(0, 1, (26, 3)))
    k = (np.abs(pts) ** 6).sum(1, keepdims=True) ** (-1 / 6)
    pts = pts * (1 - blocky + blocky * k) * d.uniform(.82, 1.05, (26, 1))
    q = hull(pts * A(*size))
    s = max(size)
    o = flesh([q], voxel * s, 2, kind)
    beds = np.floor(o.v[:, 1] / (.16 * s) + noise3(o.v, 1.3 / s, seed, 2) * 1.6)
    step = vnoise(beds * 7.3 + seed * 3 + 50, np.arctan2(o.v[:, 2], o.v[:, 0]) * 1.3 + beds + 50)
    n = normals(o)
    side = 1 - np.abs(n[:, 1:2])
    o.v = o.v - n * side * (.13 * s * step)[:, None] + n * ((noise3(o.v, 3.2 / s, seed, 4) - .5) * .10 * s)[:, None]
    o.turn('z', d.uniform(-.22, .22)).turn('x', d.uniform(-.18, .18))
    n = normals(o)
    o.paint(np.stack([smooth(.55, .95, n[:, 1] + (noise3(o.v, 2.5 / s, 2) - .5) * .8 + moss - .5), np.zeros(len(n)), np.ones(len(n))], 1))
    return o


def slab(p):
    """One great plate leaning on two others: a dry place below."""
    d = np.random.default_rng(9)
    top = rock(21, (3.9, .5, 4.0), 1., .9, voxel=.03).turn('z', .24).move(.4, p['y'] + .75, 0)
    out = [top]
    for i, (x, z, w, h, t) in enumerate(((2.9, -1.8, 1.0, 2.75, .1), (2.7, 1.9, 1.1, 2.75, .3), (-2.2, -2.9, .7, 1.95, -.2))):
        out.append(rock(30 + i, (w, h, w * .9), .9, .2, voxel=.04).turn('y', t).move(x, h * .55 - .2, z))
    for i in range(7):
        a = d.uniform(0, 6.3)
        out.append(rock(40 + i, tuple(d.uniform(.18, .5, 3)), .8, .2, voxel=.09).move(math.cos(a) * 2.9 + .8, .1, math.sin(a) * 2.9))
    return out


def cairn(seed):
    """Flat stones, one on the other, the smallest on top."""
    d = np.random.default_rng(seed + 5)
    out, y, w = [], -.1, .48
    for i in range(7):
        h = d.uniform(.07, .13) * (1.35 if i == 0 else 1)
        out.append(rock(70 + seed * 9 + i, (w, h, w * d.uniform(.75, .95)), .8, .25, voxel=.075).turn('y', d.uniform(0, 6)).move(d.normal(0, .025), y + h, d.normal(0, .025)))
        y += h * 1.72
        w *= d.uniform(.74, .92)
    return out


def bowl():
    """Turned by hand from one stone, worn at the rim, with a band cut round it."""
    line = [(.0, .02), (.26, 0), (.33, .03), (.44, .12), (.535, .24), (.575, .335), (.56, .345), (.56, .375), (.58, .385), (.59, .44), (.585, .475), (.555, .492), (.52, .478), (.50, .42), (.455, .28), (.35, .17), (.18, .125), (.0, .12)]
    q = lathe([(max(r, .001), h) for r, h in line], 64, BOWL)
    q.v = q.v * (1 + (noise3(q.v, 3, 8) - .5) * .05)[:, None] + normals(q) * ((noise3(q.v, 14, 5) - .5) * .018)[:, None]
    return [q.paint((.1, 0, 1))]
