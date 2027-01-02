"""What Is Waiting: observatory, telescope, walkers, dog, rocks and firs, out of Blender. See build.sh."""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'shared'), HERE]
from sculpt import *  # noqa: E402,F403
import house as H  # noqa: E402
import walkers as W  # noqa: E402
import wild as N  # noqa: E402

plan = json.load(open(os.path.join(HERE, '.cache', 'plan.json')))
reset()
cycles(24)
done = {}


def add(name, pieces, distance, others=()):
    o = done[name] = make(name, pieces)
    if distance:
        soft(o, distance, [done[k] for k in others])


add('house', H.house(plan), 7)
add('round', H.small_dome(plan), 6, ('house',))
add('shell', H.shell(plan), 0)
for s, n in ((-1, 'shutterL'), (1, 'shutterR')):
    add(n, H.shutter(plan, s), 0)
add('room', H.room(plan), 3)
add('mount', H.mount(), 2)
add('tube', H.tube(), 1.5)
add('desk', H.desk(), .5)
add('lens', H.lens(), 0)
for who in ('you', 'other'):
    for n, p in W.walker(who).items():
        add(f'{who}-{n}', p, .2)
for n, p in W.dog().items():
    add(f'dog-{n}', p, .12)
for i in range(5):
    add(f'rock{i}', N.rock(i), .5)
for i in range(3):
    add(f'crag{i}', N.crag(i), 5)
for i in range(3):
    add(f'fir{i}', N.fir(i), 0)
export(os.path.join(HERE, '.cache', 'raw.glb'), list(done.values()))
if 'look' in sys.argv:
    C = os.path.join(HERE, '.cache')
    show = lambda ns: [done[n] for n in ns]  # noqa: E731
    look(f'{C}/house.png', show(['house', 'round', 'shell', 'shutterL', 'shutterR']), (-60, 60, 330), (0, 90, 0), (1100, 700), 60)
    look(f'{C}/you.png', show([n for n in done if n.startswith('you-') and 'thigh' not in n and 'shin' not in n and 'arm' not in n]), (.6, 1.9, 3.4), (0, 1.25, 0), (700, 700), 60)
