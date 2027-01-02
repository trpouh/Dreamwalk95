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
# --try leila veil: only these, as pictures, without touching the game's file
quick = sys.argv[sys.argv.index('--try') + 1:] if '--try' in sys.argv else []


def add(name, pieces, distance=0, others=()):
    if quick and name not in quick:
        return
    o = done[name] = make(name, pieces())
    if distance and not quick:
        soft(o, distance, [done[k] for k in others])


d = np.random.default_rng(5)
add('rock', lambda: N.rock(L), 1.2)
add('stones', lambda: N.stones(L), .8)
add('temple', lambda: N.temple(L), 1.5)
add('palms', lambda: N.palms(L))
add('agave', lambda: N.blades(d, 22, 1.0, GREEN, .060, 1.1))
add('broad', lambda: N.blades(d, 13, 1.0, DEEP, .17, .9))
add('fern', lambda: N.fern(d))
add('cape', lambda: N.cape(L))
add('leila', lambda: H.leila(), .25)
add('veil', lambda: H.veil())
add('nadir', lambda: H.nadir(), .25)
add('nadirArms', lambda: H.nadir_arms(), .12)
for k in range(3):
    add(f'fisher{k}', lambda: H.fisher(k), .25)
add('lower', lambda: W.valve(False))
add('upper', lambda: W.valve(True))
add('dish', lambda: W.dish(), .3)
add('pearl', lambda: [ball((0, 0, 0), .5, 16, PEARL, col=(1, .97, .92))])
add('tholos', lambda: W.tholos(L), 1.6)
add('arch', lambda: W.arch(L), 1.5)
add('boat', lambda: W.hull(), .6)
add('wreck', lambda: W.hull(True), .6)
add('raft', lambda: W.raft(L), .4)
add('weight', lambda: W.weight())
for k in range(3):
    add(f'coral{k}', lambda: W.coral(k), .3)
add('weed', lambda: W.weed())
add('fish', lambda: W.fish())
add('fire', lambda: W.fire())
if not quick:
    export(os.path.join(HERE, '.cache', 'raw.glb'), list(done.values()))
# pictures of the work, only of what is named: build.sh --look leila land
only = sys.argv[sys.argv.index('--look') + 1:] if '--look' in sys.argv else quick


def view(name, objects, *how):
    if name in only and all(k in done for k in objects):
        look(os.path.join(HERE, '.cache', f'{name}.png'), [done[k] for k in objects], *how)


view('leila', ('leila', 'veil'), (.6, 1.7, 4.2), (-.15, 1.15, 0), (600, 760), 55, (-.6, .55, .6))
if 'nadirArms' in done:
    done['nadirArms'].location.z = 1.46
view('nadir', ('nadir', 'nadirArms'), (.9, 1.6, -4), (0, 1.05, 0), (600, 760), 55, (-.6, .6, -.5))
for k in range(3):
    view(f'fisher{k}', (f'fisher{k}',), (.9, 1.0, 2.6), (0, .55, .1), (460, 460), 50, (-.6, .6, .6))
view('land', ('rock', 'stones', 'temple', 'palms'), (0, 2.2, 12.5), (1.2, 2.6, 0), (1100, 760), 30, (-.6, .6, .5))
view('tholos', ('tholos',), (0, -8, 15), (0, -8.5, 0), (600, 600), 45, (-.6, .6, .5))
view('boat', ('boat',), (2, 2, 5), (0, .3, 0), (600, 400), 45, (-.6, .6, .5))
