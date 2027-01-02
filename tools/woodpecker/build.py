"""The Woodpecker: the wall, the first tower, the cabin, the ruin and the receiver, out of Blender. See build.sh."""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'shared'), HERE]
from sculpt import *  # noqa: E402,F403
import steel as S  # noqa: E402
import stone as C  # noqa: E402

plan = json.load(open(os.path.join(HERE, '.cache', 'plan.json')))
reset()
cycles(24)
done = {}


def add(name, pieces, distance=0, others=()):
    o = done[name] = make(name, pieces)
    if distance:
        soft(o, distance, [done[k] for k in others])


add('block', C.block(plan))
add('root', S.root(plan))
add('cabin', C.cabin(plan))
for n, d, by in (('block', 6, ('root',)), ('root', 7, ('block', 'cabin')), ('cabin', 4, ('root',))):
    soft(done[n], d, [done[k] for k in by])
add('open', C.pier(0), 5)
add('walled', C.pier(1), 5)
L = plan['LATTICE']
add('tile', [S.sticks(L['steel'], S.STEEL, 4), S.sticks(L['wire'], S.WIRE, 3, 5)])
add('crown', S.crown())
add('flood', S.flood())
add('ruin', C.ruin(plan), 3)
for i in range(3):
    add(f'rubble{i}', C.rubble(20 + i))
    add(f'stump{i}', C.stump(30 + i))
add('desk', C.desk(plan), .8)
add('reel', C.reel())
add('radio', C.radio(), .06)
add('needle', C.needle())
add('hand', C.hand(), .08, ('radio',))
export(os.path.join(HERE, '.cache', 'raw.glb'), list(done.values()))
