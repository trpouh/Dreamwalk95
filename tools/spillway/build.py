"""The Spillway: shaft, great pipe, walkway, station and what you use, out of Blender. See build.sh."""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'shared'), HERE]
from sculpt import *  # noqa: E402,F403
import shaft as H  # noqa: E402
import station as S  # noqa: E402

plan = json.load(open(os.path.join(HERE, '.cache', 'plan.json')))
reset()
cycles(24)
done = {}


def add(name, pieces, distance, others=()):
    o = done[name] = make(name, pieces)
    if distance:
        soft(o, distance, [done[k] for k in others])


add('wall', H.wall(plan), 0)
add('pipe', H.pipe(plan), 0)
add('walk', H.walkway(plan), 0)
add('low', H.low_wall(plan), 5)
for a, b in (('wall', ('pipe', 'walk')), ('pipe', ('wall', 'walk')), ('walk', ('pipe', 'wall', 'low'))):
    soft(done[a], 6, [done[k] for k in b])
add('station', S.station(plan), 0)
add('inside', S.inside(plan), 2.2, ('station',))
soft(done['station'], 2.5, [done['inside']])
add('bridges', S.bridges(plan), 1.5, ('station',))
add('portal', S.portal(plan), 5)
add('blade', H.blade(plan), 1)
add('wheel', S.wheel(), .2)
add('stand', S.stand(), .6)
box_, handle = S.switch()
add('switch', box_, .5)
add('handle', handle, .2)
add('lever', S.lever(), .2)
export(os.path.join(HERE, '.cache', 'raw.glb'), list(done.values()))
