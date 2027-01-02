"""The Pearl Fishers, out of Blender. See build.sh."""
import json
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
sys.path[:0] = [HERE, os.path.join(TOOLS, 'shared'), os.path.join(TOOLS, 'olympus')]
from sculpt import *  # noqa: E402,F403
from kinds import *  # noqa: E402,F403
import land as N  # noqa: E402
import people as H  # noqa: E402
import sea as W  # noqa: E402

L = json.load(open(os.path.join(HERE, '.cache', 'plan.json')))
reset()
cycles(20)
done = {}


def add(name, pieces, distance=0, others=()):
    o = done[name] = make(name, pieces)
    if distance:
        soft(o, distance, [done[k] for k in others])


d = np.random.default_rng(5)
add('rock', N.rock(L), 1.2)
add('stones', N.stones(L), .8)
add('temple', N.temple(L), 1.5)
add('palms', N.palms(L))
add('agave', N.blades(d, 22, 1.0, GREEN, .060, 1.1))
add('broad', N.blades(d, 13, 1.0, DEEP, .17, .9))
add('fern', N.fern(d))
add('cape', N.cape(L))
add('leila', H.leila(), .25)
add('veil', H.veil())
add('nadir', H.nadir(), .25)
add('nadirArms', H.nadir_arms(), .12)
for k in range(3):
    add(f'fisher{k}', H.fisher(k), .25)
add('lower', W.valve(False))
add('upper', W.valve(True))
add('dish', W.dish(), .3)
add('pearl', [ball((0, 0, 0), .5, 16, PEARL, col=(1, .97, .92))])
add('tholos', W.tholos(L), 1.6)
add('arch', W.arch(L), 1.5)
add('boat', W.hull(), .6)
add('wreck', W.hull(True), .6)
add('raft', W.raft(L), .4)
add('weight', W.weight())
for k in range(3):
    add(f'coral{k}', W.coral(k), .3)
add('weed', W.weed())
add('fish', W.fish())
add('fire', W.fire())
export(os.path.join(HERE, '.cache', 'raw.glb'), list(done.values()))
# pictures of the work, only of what is named: build.sh --look leila land
only = sys.argv[sys.argv.index('--look') + 1:] if '--look' in sys.argv else []


def view(name, objects, *how):
    if name in only:
        look(os.path.join(HERE, '.cache', f'{name}.png'), [done[k] for k in objects], *how)


view('leila', ('leila', 'veil'), (.6, 1.7, 4.2), (-.15, 1.15, 0), (600, 760), 55, (-.6, .55, .6))
done['nadirArms'].location.z = 1.46
view('nadir', ('nadir', 'nadirArms'), (.9, 1.6, -4), (0, 1.05, 0), (600, 760), 55, (-.6, .6, -.5))
for k in range(3):
    view(f'fisher{k}', (f'fisher{k}',), (.9, 1.0, 2.6), (0, .55, .1), (460, 460), 50, (-.6, .6, .6))
view('land', ('rock', 'stones', 'temple', 'palms'), (0, 2.2, 12.5), (1.2, 2.6, 0), (1100, 760), 30, (-.6, .6, .5))
view('tholos', ('tholos',), (0, -8, 15), (0, -8.5, 0), (600, 600), 45, (-.6, .6, .5))
view('boat', ('boat',), (2, 2, 5), (0, .3, 0), (600, 400), 45, (-.6, .6, .5))
