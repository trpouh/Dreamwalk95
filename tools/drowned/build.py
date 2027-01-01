"""The Drowned Ring: every model of the world, out of Blender. See build.sh."""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'shared'), HERE]
from sculpt import *  # noqa: E402,F403
import boat as B  # noqa: E402
import works as W  # noqa: E402

plan = json.load(open(os.path.join(HERE, '.cache', 'plan.json')))
SUN = (-.90, .40, .16)
# in front, near the lens: dark and large. x, z, radius, height, lean
NEAR = [(30.9, 34, .52, 3.3, -.16), (21.1, 32, .15, .75, -.55), (26.0, 32, .17, 1.15, .62), (21.9, 18, .15, .7, -.6), (-9, 33, .3, 1.6, .4), (-28, 35, .5, 3.0, .2), (-43, 31, .2, 1.0, -.6), (-64, 34, .45, 2.7, -.18), (-83, 32, .25, 1.3, .5), (50, 33, .3, 1.5, .5), (70, 35, .55, 3.2, .14), (89, 32, .3, 1.5, -.5)]
reset()
cycles(32)
d = np.random.default_rng(29)
done = []


def add(name, pieces, distance=1.5, wall=False):
    o = make(name, pieces)
    soft(o, distance, low=.0)
    if wall:
        c = colours(o)
        colours(o, 0, seen(o, SUN))
        colours(o, 1, c[:, 3])
    done.append(o)
    return o


for i, t in enumerate(W.TOWERS):
    add(f'tower{i}', W.tower(*t), 3, True)
sill = []
for i in range(4):
    for s in (-1, 1):
        x0, x1 = (-44, -23 - i * 2) if s < 0 else (23 + i * 2, 44)
        for x in np.arange(x0, x1, 3.5):
            sill += W.wall(x + .02, -6, -54.5 + i * 1.5, min(x + 3.48, x1), -1.1 + i * .25 + d.uniform(-.04, .04), -51.5 + i * 1.5, d, True, .08)
for l in plan['LAMPS']:
    if l['trouble'] != 'adrift':
        sill += W.pier(l['x'], l['z'], d)
add('stone', sill, 1.5, True)
posts = []
for p in plan['STUMPS']:
    posts += W.stump(*p, d)
for p in NEAR:
    posts += W.stump(*p, d, True)
for l in plan['LAMPS']:
    if l['trouble'] == 'adrift':
        for e in (-3.4, 3.4):
            posts += W.stump(l['x'] + e, l['z'] - 1, .28, 2.9, 0, d)
add('posts', posts, .8)
banks = []
for i in range(46):
    x = -125 + i * 5.6 + d.uniform(0, 4)
    if abs(x) > 25:
        banks += W.bank(x, -33 - d.uniform(0, 8), 5 + d.uniform(0, 9), .14 + d.uniform(0, .34), d)
add('banks', banks, 1, True)
add('ring', W.ring(plan['RING']), 2.5)
add('eye', W.eye(), .6)
add('frame', W.frame(2.95), .8)
add('float', W.frame(.47) + W.raft(d), .8)
add('head', W.head(), .5)
add('lens', W.lens(), .3)
done.append(make('line', [sweep([(0, 0, 0), (0, 1, 0)], .03, 7, W.WOOD)]))
for i in range(4):
    add(f'vine{i}', W.vine(d, plan['LAMP_Y'] - i * .3), .6)
for i in (0, 1):
    done.append(make(f'blade{i}', W.blade(i)))
done.append(make('bird', W.bird()))
add('boat', B.boat(), .8)
add('glass', B.glass(), .3)
low, up, upper, fore = B.man()
for n, p in (('low', low), ('up', up), ('upper', upper), ('fore', fore), ('pole', B.pole())):
    add(n, p, .35)
export(os.path.join(HERE, '.cache', 'raw.glb'), done)
