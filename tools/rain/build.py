"""The Rain Gate: the ring and its roots, rocks, the slab, cairns, bowls and ferns, out of Blender. See build.sh."""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'shared'), HERE]
from sculpt import *  # noqa: E402,F403
import stone as S  # noqa: E402
import green as G  # noqa: E402

plan = json.load(open(os.path.join(HERE, '.cache', 'plan.json')))
reset()
cycles(24)
done = {}


def add(name, pieces, distance, others=()):
    o = done[name] = make(name, pieces)
    if distance:
        soft(o, distance, [done[k] for k in others])


add('ring', S.ring(plan['RING']), 3)
add('roots', G.roots(plan['RING']), 0)
for i, shape in enumerate(S.ROCKS):
    add(f'rock{i}', [S.rock(i, *shape)], .6)
add('slab', S.slab(plan['SLAB']), 2.5)
for i in range(3):
    add(f'cairn{i}', S.cairn(i), .4)
add('bowl', S.bowl(), .5)
for i in range(3):
    add(f'fern{i}', G.fern(i), .5)
export(os.path.join(HERE, '.cache', 'raw.glb'), list(done.values()))
if 'look' in sys.argv:
    at = {'ring': (0, 7, 0), 'slab': (0, 1.5, 0)}
    for n in ('ring', 'slab', 'rock0', 'rock1', 'rock3', 'cairn0', 'bowl', 'fern0'):
        r = {'ring': 36, 'slab': 11, 'bowl': 1.8}.get(n, 3.6)
        look(os.path.join(HERE, '.cache', f'{n}.png'), [done[n]] + ([done['roots']] if n == 'ring' else []), (r * .45, at.get(n, (0, .4, 0))[1] + r * .25, r), at.get(n, (0, .4, 0)), (600, 480))
