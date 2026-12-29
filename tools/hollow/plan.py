"""Where things stand. Positions are read off the reference picture: `at` turns a
pixel and a distance into a place in the world, for the camera the picture implies."""
import math
import numpy as np

W, H, FOV, PITCH, EYE = 2470, 1392, 52, .236, 1.65
F = H / 2 / math.tan(math.radians(FOV / 2))


def at(px, py, d):
    x, y = (px - W / 2) / F, (H / 2 - py) / F
    c, s = math.cos(PITCH), math.sin(PITCH)
    up, back = y * c + s, y * s - c
    k = d / -back
    return np.array([x * k, EYE + up * k, -d])


def size(px, d):
    return px / F * d


class Shroom:
    def __init__(self, name, px, rim, half, d, base, trunk):
        self.name = name
        self.c = at(px, rim, d)      # middle of the cap, at rim height
        self.R = size(half, d)
        self.base = base             # ground height
        self.r = trunk
        self.x, self.y, self.z = self.c


NEAR = Shroom('near', 1100, 600, 278, 56, 1.5, 2.45)
FAR = Shroom('far', 906, 845, 133, 100, 1.4, 1.9)
HALL = Shroom('hall', 1500, 400, 292, 82, 9.9, 8.2)
GREAT = Shroom('great', 1652, 245, 390, 104, 13.0, 12.5)
HOUSE = Shroom('house', 1812, 590, 224, 58, 7.6, 4.6)
ARCADE = Shroom('arcade', 2155, 285, 246, 86, 17.6, 5.2)
SHROOMS = [NEAR, FAR, HALL, GREAT, HOUSE, ARCADE]

HALL_FLOOR = 9.9
HALL_R = 7.4                 # inside of the hall
# middle of each arch as an angle from south (+ = east), half width in metres, height
FACE = math.atan2(-HALL.x * .55, 40)
ARCHES = [(FACE - .62, 1.15, 5.8), (FACE, 1.65, 8.0), (FACE + .62, 1.15, 5.8)]
DECK = 13.4                  # balcony floor
DECK_R = 7.6
ROOM_R = 3.9
HANGING, LAMP_R, LAMP_Y = (-.85, .95), 4.65, 16.1
DOOR = -.55                  # house door, angle from south
# one flight outside the balcony, on the side away from the start, and a landing
STAIR = dict(a0=1.0, a1=2.2, land=2.48, r0=7.65, r1=9.35)

FIGURES = [(at(305, 1255, 11.3), 2.75), (at(625, 1113, 31), 2.9)]
BIGTRUNK = at(2500, 1000, 14.5)

CAMP = (-10.5, 5.5)
STAKES = [(3.5, -31), (7.2, -35.5), (10.2, -40.5), (13.6, -45)]
ARCADE_ROW = [(ARCADE.x - 5.5 + i * 1.5, ARCADE.z + 9.2) for i in range(6)]

# flat stones: x, z, radius
STONES = [(-3.2, -19, 2.0), (1.5, -26, 1.7), (-9.5, -27, 1.9), (8.6, -29, 1.8), (4.4, -41, 2.2), (-3.5, -45.5, 2.1), (9.5, -51, 2.0), (12.8, -61, 2.6), (15.5, -38, 1.7),
          (18.5, -47.5, 2.1), (31, -50, 2.2), (36, -61, 2.1), (42, -67, 2.0), (47.5, -72, 2.4), (-12, -58, 1.9), (-14, -76, 2.2), (-6.5, 2.5, 1.8), (2, -8, 1.5), (26, -31, 2.0), (3, -68, 2.0)]
