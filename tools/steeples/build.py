"""A Thousand Steeples: cathedral, court, city, bell and people, out of Blender. See build.sh."""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'shared'), HERE]
from sculpt import *  # noqa: E402,F403
import church as C  # noqa: E402
import town as T  # noqa: E402

plan = json.load(open(os.path.join(HERE, '.cache', 'plan.json')))
reset()
cycles(24)
d = np.random.default_rng(5)
done = []


def add(name, pieces, distance, others=()):
    o = make(name, pieces)
    if distance:
        soft(o, distance, others)
    done.append(o)
    return o


stone, snow = C.paths(plan)
walls, field = C.court(plan)
add('spire', C.spire(), 2)
add('belfry', C.belfry(), 3)
add('base', C.base(), 3)
add('rail', C.rail(False), .8)
add('gate', C.rail(True), .8)
add('turret', C.turret(), 1)
add('pinnacle', C.pinnacle(0, -1, 0, .42, 2.6, 4, 6, True), .8)
add('bay', C.bay(), 3)
add('span', C.span(), 3)
add('paths', stone, 1)
add('snow', snow, 0)
r = add('roofs', C.roofs(plan), 3)
c = add('court', walls, 4, (r,))
add('field', field, 3, (r, c))
for i in range(3):
    add(f'house{i}', [p.scale(11, 13, 18) for p in T.house(i, d)], 3)
add('house3', T.far_house(), 0)
add('steeple0', T.steeple(True), 3)
add('steeple1', T.steeple(False), 0)
add('bell', T.bell(), .6)
cloak, head, leg = T.man()
add('cloak', cloak, .25)
add('head', head, .12)
add('leg', leg, .12)
add('monk', T.monk(), .3)
export(os.path.join(HERE, '.cache', 'raw.glb'), done)
