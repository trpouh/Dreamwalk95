"""
Builds, lights and paints the Reading Room's clouds.

    blender -b --factory-startup -P tools/reading/clouds.py -- <name> [--draft]

Each cloud is a heap of spheres grown on spheres, turned into one skin and
roughened, then rendered three times with Cycles: lit by a sun on the left, by
the sky alone, and by a low sun on the right. Those go into R, G and B of one
picture, with the outline in alpha, so the game can light the clouds for any
hour. Output: public/models/reading-<name>.webp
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
NAME, DRAFT = args[0], '--draft' in args
if '--out' in args:
    OUT = args[args.index('--out') + 1]

# Blobs as (x, height above the horizon, radius, depth towards the viewer),
# frame as (x0, x1, y0, y1). One unit is roughly a thousandth of a radian.
CLOUDS = {
    'massif': dict(seed=5, frame=(560, 2000, -40, 920), blobs=[
        (1120, 775, 84, 0), (1035, 735, 92, 10), (1190, 725, 80, -20), (1000, 660, 105, 30), (1130, 640, 125, 50), (1215, 610, 85, 0),
        (880, 570, 84, 20), (930, 480, 125, 60), (1070, 510, 150, 90), (1190, 500, 105, 60), (860, 420, 84, 40), (940, 350, 135, 90),
        (1130, 370, 165, 130), (1080, 250, 170, 170), (900, 230, 150, 150), (1000, 110, 190, 200), (760, 120, 130, 120),
        (1310, 440, 95, 40), (1400, 420, 72, 0), (1290, 330, 140, 150), (1420, 320, 115, 100), (1240, 190, 160, 230), (1420, 190, 160, 220),
        (1590, 450, 74, 40), (1655, 430, 62, 20), (1570, 370, 74, 60), (1640, 330, 92, 80), (1560, 240, 125, 160), (1710, 240, 105, 120),
        (1620, 100, 150, 220), (1790, 130, 115, 160), (1300, 60, 180, 260), (1480, 50, 160, 270), (1860, 50, 90, 160)]),
    'hump': dict(seed=11, frame=(560, 1180, -40, 460), blobs=[
        (780, 300, 74, 0), (870, 285, 84, 20), (950, 290, 60, 0), (720, 235, 66, 20), (820, 210, 115, 60), (940, 215, 90, 50), (1000, 190, 70, 10),
        (690, 140, 74, 60), (800, 110, 110, 110), (930, 110, 110, 90), (1040, 90, 70, 40), (650, 60, 56, 90), (740, 50, 80, 130), (860, 30, 90, 150), (1000, 30, 90, 110), (1090, 30, 56, 60)]),
    'tower': dict(seed=23, frame=(1860, 2560, -40, 740), blobs=[
        (2110, 585, 66, 0), (2060, 530, 78, 20), (2170, 560, 76, 0), (2250, 590, 80, -10), (2000, 460, 72, 20), (2090, 430, 105, 50), (2210, 460, 110, 30), (2340, 520, 95, 0),
        (2010, 350, 78, 50), (2110, 300, 120, 90), (2260, 320, 130, 80), (2390, 380, 100, 40), (2060, 190, 110, 120), (2200, 170, 140, 140), (2360, 190, 140, 110),
        (1990, 80, 90, 130), (2120, 60, 120, 170), (2290, 50, 130, 170), (2440, 80, 90, 90)]),
    'puffs': dict(seed=31, frame=(0, 1300, -40, 340), blobs=[
        (180, 215, 56, 0), (140, 165, 58, 20), (225, 170, 58, 20), (170, 100, 84, 50), (90, 80, 56, 40), (260, 85, 66, 40), (40, 30, 44, 40), (150, 20, 80, 80), (290, 20, 60, 60),
        (400, 75, 46, 10), (460, 60, 50, 20), (380, 20, 48, 50), (480, 10, 56, 60), (560, 90, 48, 0), (620, 130, 58, 0), (690, 110, 54, 20), (600, 50, 70, 50), (700, 40, 70, 60),
        (790, 60, 48, 20), (840, 25, 52, 50), (900, 105, 44, 0), (950, 80, 60, 20), (930, 20, 64, 60), (1030, 50, 50, 30), (1080, 15, 48, 50), (1150, 60, 40, 10), (1200, 20, 46, 30)]),
}
C = CLOUDS[NAME]
X0, X1, Y0, Y1 = C['frame']
S = .01  # Blender units per unit
rnd = random.Random(C['seed'])

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene

# ---------------- the heap ----------------
pts, level = [], [(x, y, r, z) for x, y, r, z in C['blobs']]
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
VOX = .032 if DRAFT else .019     # finer needs over 8 GB for the largest cloud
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
cy.samples = 24 if DRAFT else 40
cy.use_denoising = True
cy.max_bounces = cy.diffuse_bounces = 5
scene.render.film_transparent = True
k = .6 if DRAFT else 1.8
scene.render.resolution_x, scene.render.resolution_y = int(W * k) // 2 * 2, int(H * k) // 2 * 2
scene.view_settings.view_transform = 'Raw'
scene.render.image_settings.file_format = 'OPEN_EXR'
scene.render.image_settings.color_depth = '32'
scene.render.image_settings.color_mode = 'RGBA'
from mathutils import Vector  # noqa: E402

tmp = tempfile.mkdtemp()
layers = []
for i, (to_sun, power, sky) in enumerate((((-.8, .56, .1), 3.0, 0), (None, 0, 1.0), ((.93, .24, .1), 3.0, 0))):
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
subprocess.run(['cwebp', '-quiet', '-q', '84', '-alpha_q', '90', '-exact', '-sharp_yuv', '-m', '6', png, '-o', os.path.join(OUT, f'reading-{NAME}.webp')], check=True)
if '--out' in args:
    os.replace(png, os.path.join(OUT, NAME + '.png'))
print('done', NAME, ww, hh)
