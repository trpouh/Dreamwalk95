"""
Builds and lights the clouds round Empty Olympus: half a horizon as one strip,
which the game mirrors for the other half.

    blender -b --factory-startup -P tools/olympus/clouds.py -- [--draft]

Made like the Reading Room's (tools/reading/clouds.py): spheres grown on
spheres, one skin, rendered with Cycles in three lights: the sun on the left
(R), the sky alone (G), and a sun high behind them for the end (B). Outline in
alpha. One unit is a thousandth of a radian; x 1571 is straight ahead.
Output: public/models/olympus-clouds.webp
"""
import math
import os
import random
import subprocess
import sys
import tempfile
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'public/models')
args = sys.argv[sys.argv.index('--') + 1:]
DRAFT = '--draft' in args
if '--out' in args:
    OUT = args[args.index('--out') + 1]
X0, X1, Y0, Y1 = 0, 3142, -50, 850
SEED = 8

# The large shapes, as in the painting: (x, height, radius, depth towards the viewer)
BLOBS = [
    # far left: a low bank with two heads
    (640, 210, 90, 30), (760, 285, 74, 10), (835, 250, 95, 40), (720, 150, 130, 90), (900, 160, 120, 100), (985, 330, 58, 0), (1030, 290, 70, 20), (1010, 190, 110, 80), (880, 50, 150, 150),
    # the first tower leans to the right, bright along its left side
    (1262, 455, 62, 0), (1225, 400, 78, 20), (1310, 410, 78, 10), (1180, 320, 80, 40), (1275, 320, 105, 50), (1370, 350, 84, 20), (1150, 220, 92, 80), (1260, 210, 125, 110), (1390, 240, 115, 90), (1130, 90, 120, 130), (1270, 70, 150, 180), (1420, 90, 140, 170),
    # the great one, its top under the roof
    (1690, 640, 90, -10), (1610, 560, 88, 20), (1740, 560, 110, 20), (1560, 470, 84, 30), (1660, 460, 120, 60), (1790, 450, 125, 50), (1540, 360, 100, 70), (1660, 330, 140, 110), (1810, 320, 140, 120), (1560, 220, 125, 130), (1700, 190, 160, 180), (1860, 190, 140, 180), (1580, 70, 150, 190), (1760, 50, 170, 230),
    # and the one behind it, in shadow
    (2010, 590, 95, -30), (2090, 530, 90, -20), (1930, 500, 105, -20), (2040, 440, 125, 20), (2150, 420, 95, 0), (1980, 330, 130, 70), (2110, 300, 120, 60), (2030, 190, 150, 130), (1940, 60, 160, 210), (2130, 80, 140, 170),
    # right: broken heads in front of each other
    (2290, 400, 62, 0), (2350, 360, 72, 10), (2240, 310, 74, 30), (2330, 260, 100, 50), (2430, 280, 76, 10), (2270, 160, 110, 110), (2400, 150, 120, 110), (2260, 40, 130, 170), (2420, 30, 130, 180),
    # towards the sides, lower; these meet their mirror image
    (40, 300, 110, 0), (-40, 380, 90, 0), (60, 150, 150, 80), (190, 260, 80, 10), (210, 110, 120, 90), (330, 180, 90, 20), (420, 120, 90, 50), (520, 110, 100, 60), (330, 20, 130, 130), (540, 10, 120, 140), (80, 10, 150, 170),
    (2560, 200, 84, 10), (2640, 270, 90, 0), (2720, 220, 100, 30), (2600, 90, 110, 90), (2760, 90, 130, 110), (2880, 330, 110, -10), (2960, 410, 105, -20), (3060, 340, 120, 0), (2900, 190, 130, 70), (3040, 160, 150, 90), (3180, 280, 130, 0), (2980, 20, 150, 170), (3140, 30, 150, 150), (2580, 0, 110, 130),
]
S = .01  # Blender units per unit
rnd = random.Random(SEED)

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene

# ---------------- the heap ----------------
pts, level = [], [(x, y, r, z) for x, y, r, z in BLOBS]
for depth, (count, lo, hi) in enumerate(((9, .4, .62), (9, .32, .52), (6, .3, .46))):
    pts += level
    nxt = []
    for x, y, r, z in level:
        if r < 9:
            continue
        for _ in range(count):
            # mostly on the top and on the viewer's side
            a = np.array([rnd.gauss(0, 1), rnd.gauss(.3, 1), rnd.gauss(.55, .9)])
            a /= np.linalg.norm(a)
            k = r * rnd.uniform(lo, hi)
            d = r * rnd.uniform(.72, .95)
            nxt.append((x + a[0] * d, y + a[1] * d, k, z + a[2] * d))
    level = nxt
pts += level
print('spheres', len(pts), flush=True)

me = bpy.data.meshes.new('heap')
me.from_pydata([((x - X0) * S, -z * S, y * S) for x, y, r, z in pts], [], [])
at = me.attributes.new('size', 'FLOAT', 'POINT')
at.data.foreach_set('value', np.array([p[2] * S for p in pts], np.float32))
o = bpy.data.objects.new('heap', me)
scene.collection.objects.link(o)

g = bpy.data.node_groups.new('skin', 'GeometryNodeTree')
g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
N, L = g.nodes, g.links


def node(kind, **values):
    n = N.new(kind)
    for k, v in values.items():
        setattr(n, k, v)
    return n


def math_(op, a, b):
    n = node('ShaderNodeMath', operation=op)
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            L.new(v, n.inputs[i])
    return n.outputs[0]


gi, go = N.new('NodeGroupInput'), N.new('NodeGroupOutput')
size = node('GeometryNodeInputNamedAttribute', data_type='FLOAT')
size.inputs['Name'].default_value = 'size'
points = N.new('GeometryNodeMeshToPoints')
L.new(gi.outputs[0], points.inputs['Mesh'])
L.new(size.outputs['Attribute'], points.inputs['Radius'])
vol = N.new('GeometryNodePointsToVolume')
for i in vol.inputs:
    print('p2v', i.name, i.type)
VOX = .045 if DRAFT else .026
try:
    vol.inputs['Resolution Mode'].default_value = 'Size'
except Exception:
    vol.resolution_mode = 'VOXEL_SIZE'
vol.inputs['Voxel Size'].default_value = VOX
vol.inputs['Density'].default_value = 1
L.new(points.outputs[0], vol.inputs['Points'])
L.new(size.outputs['Attribute'], vol.inputs['Radius'])
skin = N.new('GeometryNodeVolumeToMesh')
skin.inputs['Threshold'].default_value = .1
L.new(vol.outputs[0], skin.inputs['Volume'])
# cauliflower: rounded bumps in three sizes, and a little plain noise
bump = 0.0
for scale, amount in ((3.1, .08), (7, .036), (15, .015), (31, .007)):
    v = node('ShaderNodeTexVoronoi', feature='SMOOTH_F1')
    v.inputs['Scale'].default_value = scale
    v.inputs['Smoothness'].default_value = .25
    bump = math_('ADD', bump, math_('MULTIPLY', math_('SUBTRACT', .45, v.outputs['Distance']), amount * 2))
no = node('ShaderNodeTexNoise')
no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 7, 6
bump = math_('ADD', bump, math_('MULTIPLY', math_('SUBTRACT', no.outputs[0], .5), .05))
nrm = N.new('GeometryNodeInputNormal')
vm = node('ShaderNodeVectorMath', operation='SCALE')
L.new(nrm.outputs[0], vm.inputs[0])
L.new(bump, vm.inputs['Scale'])
sp = N.new('GeometryNodeSetPosition')
L.new(skin.outputs[0], sp.inputs['Geometry'])
L.new(vm.outputs[0], sp.inputs['Offset'])
ss = N.new('GeometryNodeSetShadeSmooth')
L.new(sp.outputs[0], ss.inputs[0])
mat = bpy.data.materials.new('cloud')
sm = node('GeometryNodeSetMaterial')
sm.inputs['Material'].default_value = mat
L.new(ss.outputs[0], sm.inputs['Geometry'])
L.new(sm.outputs[0], go.inputs[0])
o.modifiers.new('skin', 'NODES').node_group = g

mat.use_nodes = True
n, l = mat.node_tree.nodes, mat.node_tree.links
n.clear()
d, t, m, out = n.new('ShaderNodeSubsurfaceScattering'), n.new('ShaderNodeBsdfTranslucent'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeOutputMaterial')
d.inputs[0].default_value = t.inputs[0].default_value = (.93, .93, .93, 1)
d.inputs['Scale'].default_value = .032
d.inputs['Radius'].default_value = (1, 1, 1)
m.inputs[0].default_value = .12
l.new(d.outputs[0], m.inputs[1])
l.new(t.outputs[0], m.inputs[2])
l.new(m.outputs[0], out.inputs[0])

# ---------------- light and camera ----------------
W, H = X1 - X0, Y1 - Y0
cam = bpy.data.cameras.new('c')
cam.type = 'ORTHO'
cam.ortho_scale = max(W, H) * S
cam.clip_end = 100
co = bpy.data.objects.new('c', cam)
co.location = (W / 2 * S, -30, (Y0 + Y1) / 2 * S)
co.rotation_euler = (math.pi / 2, 0, 0)
scene.collection.objects.link(co)
scene.camera = co
sun = bpy.data.lights.new('sun', 'SUN')
sun.angle = .06
so = bpy.data.objects.new('sun', sun)
scene.collection.objects.link(so)
so.rotation_mode = 'QUATERNION'
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs[0].default_value = (1, 1, 1, 1)

scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for dv in prefs.devices:
    dv.use = dv.type == 'METAL'
cy = scene.cycles
cy.device = 'GPU'
cy.samples = 16 if DRAFT else 40
cy.use_denoising = True
cy.max_bounces = cy.diffuse_bounces = 5
scene.render.film_transparent = True
k = .5 if DRAFT else 1.3036
scene.render.resolution_x, scene.render.resolution_y = int(W * k) // 2 * 2, int(H * k) // 2 * 2
scene.view_settings.view_transform = 'Raw'
scene.render.image_settings.file_format = 'OPEN_EXR'
scene.render.image_settings.color_depth = '32'
scene.render.image_settings.color_mode = 'RGBA'
from mathutils import Vector  # noqa: E402

tmp = tempfile.mkdtemp()
layers = []
for i, (to_sun, power, sky) in enumerate((((-.86, .50, .02), 3.0, 0), (None, 0, 1.0), ((.18, .80, -.57), 3.0, 0))):
    sun.energy = power
    if to_sun:
        x, y, z = to_sun
        so.rotation_quaternion = Vector((x, -z, y)).to_track_quat('Z', 'Y')
    bg.inputs[1].default_value = sky
    f = os.path.join(tmp, f'{i}.exr')
    scene.render.filepath = f
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(f)
    img.colorspace_settings.name = 'Non-Color'
    a = np.empty(len(img.pixels), np.float32)
    img.pixels.foreach_get(a)
    layers.append(a.reshape(img.size[1], img.size[0], 4))
alpha = layers[0][..., 3]
rgb = np.stack([q[..., :3].mean(-1) / np.maximum(alpha, 1e-3) for q in layers], -1)
print('99%', np.percentile(rgb[alpha > .9], 99, axis=0), 'median', np.median(rgb[alpha > .9], axis=0), flush=True)
rgb = np.clip(rgb / np.array([1.05, 1.0, 1.05]), 0, 1) ** .5


def blur(a, r):
    for ax in (0, 1):
        p = np.concatenate([np.repeat(np.take(a, [0], ax), r + 1, ax), a, np.repeat(np.take(a, [-1], ax), r, ax)], ax)
        c = np.cumsum(p, ax, dtype=np.float64)
        n_ = a.shape[ax]
        a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n_), ax) - np.take(c, range(n_), ax)) / (2 * r + 1)).astype(np.float32)
    return a


# spread colour past the outline, so the edge never darkens
w = (alpha > .5).astype(np.float32)
fill, weight = rgb * w[..., None], w
for r in (2, 6, 16, 40):
    b, q = blur(fill, r), blur(weight, r)
    miss = (weight < .5) & (q > 1e-4)
    fill[miss] = (b[miss] / q[miss][:, None])
    weight = np.maximum(weight, miss)
# strokes stand out a little more than light alone makes them
rgb = np.where(w[..., None] > 0, rgb, fill)
rgb = np.clip(rgb + (rgb - blur(blur(rgb, 2), 2)) * .7, 0, 1)
png = os.path.join(tmp, 'o.png')
hh, ww = alpha.shape
img = bpy.data.images.new('o', ww, hh, alpha=True, is_data=True)
img.pixels.foreach_set(np.concatenate([rgb, alpha[..., None]], -1).astype(np.float32).ravel())
img.filepath_raw, img.file_format = png, 'PNG'
img.save()
subprocess.run(['cwebp', '-quiet', '-q', '84', '-alpha_q', '90', '-exact', '-sharp_yuv', '-m', '6', png, '-o', os.path.join(OUT, 'olympus-clouds.webp')], check=True)
print('done', ww, hh)
