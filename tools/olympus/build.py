"""Empty Olympus: hall, rocks, gods and their things, out of Blender. See build.sh."""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
sys.path[:0] = [os.path.join(TOOLS, 'shared'), HERE, os.path.join(TOOLS, 'amber')]
from sculpt import *  # noqa: E402,F403
import hall as H  # noqa: E402
import gods as G  # noqa: E402
from land import leaves  # noqa: E402  (the bushes of Amber Hills; leaves are kind 3 there too)

L = json.load(open(os.path.join(HERE, '.cache', 'plan.json')))
reset()
cycles(20)
done = {}


def add(name, pieces, distance, others=()):
    o = done[name] = make(name, pieces)
    if distance:
        soft(o, distance, [done[k] for k in others])


add('column', H.column(L['HALL']['under'], L['HALL']['r']), 0)
add('stump', H.column(18, L['STUMP']['r'], L['STUMP']['top']), 0)
add('roof', H.roof(L), 0)
add('dais', H.dais(L), 1.2)
add('rocks', H.rocks(L), 2.5)
add('ruins', H.ruins(L), 1.2)
for i in range(3):
    add(f'slab{i}', H.slab(L, 40 + i), 1.2)
add('stone', H.stones(3, 1.9, 0), 0)
add('islet', H.stones(8, L['ISLET']['r'] * 1.06, 0), 0)
d = np.random.default_rng(5)
add('bush', leaves(d, [((0, 1.5, 0), (1.5, 1.5, 1.3)), ((1.1, 1.0, .3), (1.0, 1.0, .9)), ((-.9, .9, .3), (1.0, .9, .9)), ((.3, 2.7, -.1), (1.0, 1.0, .9)), ((.9, 2.1, -.2), (.8, .8, .8))], 2600, .26), 1)
add('shrub', leaves(d, [((0, .22, 0), (.50, .36, .46)), ((.4, .15, .2), (.34, .26, .32))], 150, .13), 0)
for i, f in enumerate((G.hermes, G.athena, G.apollo, G.poseidon, G.zeus)):
    add(f'god{i}', G.with_plinth(f, i + 1), .35)
for n, p in G.things().items():
    add(n, p, .06)
add('wing', G.wings(), 0)
export(os.path.join(HERE, '.cache', 'raw.glb'), list(done.values()))
if '--look' in sys.argv:
    for i in range(5):
        look(os.path.join(HERE, '.cache', f'god{i}.png'), [done[f'god{i}']], (0.7, 1.45, 3.6), (0, 1.05, 0), (420, 760), 58, (-.8, .5, .45))
    for i, n in enumerate(('sandals', 'owl', 'lyre', 'trident', 'bolt')):
        c = {'trident': (0, 1.0, 0), 'bolt': (0, 0, 0), 'lyre': (0, .25, 0), 'owl': (0, .17, 0)}.get(n, (0, .08, 0))
        look(os.path.join(HERE, '.cache', f'{n}.png'), [done[n]], (c[0] + .5, c[1] + .4, 1.3 if n != 'trident' else 4), c, (420, 420), 62)
