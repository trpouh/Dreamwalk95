"""Amber Hills: horse, traveller, tower, stones and trees, out of Blender. See build.sh."""
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'shared'), HERE]
from sculpt import *  # noqa: E402,F403
import creatures as C  # noqa: E402
import land as L  # noqa: E402

reset()
cycles(32)
d = np.random.default_rng(77)
done = []


def add(name, pieces, distance):
    o = make(name, pieces)
    if distance:
        soft(o, distance)
    done.append(o)


horse, rider = C.horse(), C.rider()
for n, p in horse.items():
    add(n, p, .25)
for n, p in rider.items():
    add(n, p, 0 if n == 'sail' else .18)
add('tower', L.tower(), 6)
add('singer', L.menhir(4.6, 1.05, .25, True, 9), 1)
add('last', L.menhir(3.4, .9, .2, False, 4), 1)
for i in range(4):
    add(f'stone{i}', L.menhir(1, .5, (-.14, .1, .2, -.05)[i], False, 20 + i), .5)
for i in range(3):
    add(f'post{i}', L.post(i), .4)
crown, wood = L.tree(d)
add('crown', crown, 1.2)
add('trunk', wood, 1)
add('bush', L.bush(d), .5)
export(os.path.join(HERE, '.cache', 'raw.glb'), done)
