"""
Builds Mushroom Hollow: models it, bakes its light with Cycles and writes the
files the game loads (public/models/hollow.glb and src/scenes/hollow/plan.json).

    sh tools/hollow/build.sh          # full quality
    sh tools/hollow/build.sh draft    # quick look
    ... geo                           # keeps the old light where the shapes still match

Light is baked per vertex as three layers, stored in R, G and B as
sqrt(value / range): the grey-green sky, the amber lamps and windows, and the
glow of the mycelium, which the game turns up and down.
"""
import base64
import json
import os
import sys
import time
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
from mesh import Part  # noqa: E402
import plan as P, terrain, village  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
DRAFT, GEO = '--draft' in sys.argv, '--geo' in sys.argv
RANGE = (1.6, 6.0, 3.0)
CACHE = os.path.join(HERE, '.cache')
os.makedirs(CACHE, exist_ok=True)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene

ALBEDO = dict(moss=.12, stone=.2, stem=.14, shingle=.16, dome=.09, gill=.4, archstone=.45, inwall=.4, deck=.2, root=.08, wood=.2, tin=.4, fungus=.6, cloth=.15, strap=.08, helmet=.5,
              visor=.03, thread=.6, bark=.08, stake=.3, mycel=.5, canopy=.03)
GLOW = dict(window=('warm', 26), lamp=('warm', 90), lantern=('warm', 1100))
mats, glows = {}, {'warm': [], 'glow': []}
for name in [*ALBEDO, *GLOW]:
    m = mats[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    if name in GLOW:
        s = n.new('ShaderNodeEmission')
        glows[GLOW[name][0]].append((s.inputs[1], GLOW[name][1]))
    else:
        s = n.new('ShaderNodeBsdfDiffuse')
        a = ALBEDO[name]
        s.inputs[0].default_value = (a, a, a, 1)
        if name in ('gill', 'mycel', 'thread', 'fungus'):   # what lights up at the end
            e, add = n.new('ShaderNodeEmission'), n.new('ShaderNodeAddShader')
            glows['glow'].append((e.inputs[1], dict(gill=1.6, mycel=5, thread=1, fungus=3)[name]))
            l.new(s.outputs[0], add.inputs[0])
            l.new(e.outputs[0], add.inputs[1])
            s = add
    l.new(s.outputs[0], out.inputs[0])

ground, walk = terrain.build(Part, DRAFT)
things, lamps = village.props(DRAFT)
parts = [ground, village.village(DRAFT), things]
objs = [p.build(mats) for p in parts]
print('triangles', {o.name: len(o.data.polygons) * 2 for o in objs}, 'vertices', {o.name: len(o.data.vertices) for o in objs}, flush=True)

# ---------------- trees: placed here, drawn by the game; cones stand in for their shade ----------------
import random  # noqa: E402
R = random.Random(8)
trees = []


def tree(x, z, h):
    trees.append([round(x, 2), round(float(terrain.base(np.array(x), np.array(z))) - .4, 2), round(z, 2), round(h, 1), round(R.uniform(0, 6.28), 2), R.randint(0, 2)])


# those of the picture
for px, d, h in ((60, 34, 46), (300, 45, 50), (440, 56, 45), (-170, 30, 40), (-20, 62, 54), (180, 72, 56), (500, 92, 46), (770, 112, 62), (955, 128, 66), (660, 125, 50), (1220, 150, 52), (1330, 165, 60), (1100, 170, 48), (2700, 26, 34), (2560, 40, 40), (2640, 40, 40)):
    c = P.at(px, 1040, d)
    tree(float(c[0]), float(c[2]), h)
for _ in range(4000):
    if len(trees) > 175:
        break
    x, z = R.uniform(-110, 130), R.uniform(-185, 52)
    inside = -27 < x < 66 and -98 < z < 12
    sight = z < 0 and (x / -z) > -.42 and (x / -z) < .8 and z > -135    # keep the view open
    if inside or sight or any(math_ < 5.2 for math_ in (np.hypot(x - t[0], z - t[2]) for t in trees)):
        continue
    if any(np.hypot(x - s.x, z - s.z) < s.R + 5 for s in P.SHROOMS):
        continue
    tree(x, z, R.uniform(24, 48))
shade = Part('shade')
for x, y, z, h, _, _ in trees:
    shade.lathe([(.05, h), (h * .07, h * .6), (h * .13, h * .16)], (x, y, z), 'canopy', 7)
shade_o = shade.build(mats)

# ---------------- light ----------------
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == 'METAL'
scene.cycles.device = 'GPU'
scene.cycles.samples = 48 if DRAFT else 256
scene.cycles.max_bounces = scene.cycles.diffuse_bounces = 3
scene.cycles.sample_clamp_indirect = 4
scene.render.bake.use_pass_direct = scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = False
world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
n, l = world.node_tree.nodes, world.node_tree.links
tc, dot, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeVectorMath'), n.new('ShaderNodeMapRange')
dot.operation = 'DOT_PRODUCT'
s = np.array([-.18, .86, -.42])      # the bright patch of fog: high, ahead of the start
s /= np.linalg.norm(s)
dot.inputs[1].default_value = (s[0], -s[2], s[1])
ramp.interpolation_type = 'SMOOTHSTEP'
ramp.inputs['From Min'].default_value, ramp.inputs['From Max'].default_value = -.2, 1.0
ramp.inputs['To Min'].default_value, ramp.inputs['To Max'].default_value = .1, 1.9
l.new(tc.outputs['Generated'], dot.inputs[0])
l.new(dot.outputs['Value'], ramp.inputs[0])
l.new(ramp.outputs[0], n['Background'].inputs[0])


def smoothed(o, c, times):
    """Takes the grain out: averages neighbouring vertices of the same surface."""
    e = np.empty(len(o.data.edges) * 2, np.int32)
    o.data.edges.foreach_get('vertices', e)
    a, b = e.reshape(-1, 2).T
    k = np.bincount(np.r_[a, b], minlength=len(c)) + 1.0
    for _ in range(times):
        c = (c + np.bincount(a, c[b], len(c)) + np.bincount(b, c[a], len(c))) / k
    return c


for o in objs:
    me, t0 = o.data, time.time()
    res = np.ones((len(me.vertices), 4), np.float32)
    kept = os.path.join(CACHE, o.name + ('-draft' if DRAFT else '') + '.npy')
    reuse = GEO and os.path.exists(kept) and len(np.load(kept)) == len(res)
    if reuse:
        res = np.load(kept)
    for k, layer in enumerate(() if reuse else ('sky', 'warm', 'glow')):
        n['Background'].inputs[1].default_value = 1.0 if layer == 'sky' else 0.0
        for key, sockets in glows.items():
            for sock, power in sockets:
                sock.default_value = power if key == layer else 0.0
        at = me.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = at
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='DIFFUSE', target='VERTEX_COLORS')
        px = np.empty(len(me.vertices) * 4, np.float32)
        me.color_attributes['bake'].data.foreach_get('color', px)
        res[:, k] = smoothed(o, px.reshape(-1, 4)[:, :3].mean(-1), 1 if k == 0 else 2)
        me.color_attributes.remove(me.color_attributes['bake'])
    print('baked', o.name, round(time.time() - t0, 1), 's  mean', res.mean(0)[:3].round(3), 'p99', np.percentile(res, 99, 0)[:3].round(2), flush=True)
    np.save(kept, res)
    if o.name == 'ground':     # hardly any light gets down between the cushions
        v = ground.v[0]
        res[:, 0] *= .1 + .9 * terrain.smooth(.0, .8, terrain.crown(v[:, 0], v[:, 2]))
    res[:, :3] = np.sqrt(np.clip(res[:, :3] / np.array(RANGE), 0, 1))
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = at
    at.data.foreach_set('color', res.ravel())

bpy.data.objects.remove(shade_o)
bpy.ops.export_scene.gltf(filepath=os.path.join(CACHE, 'raw.glb'), export_format='GLB', export_yup=True, export_materials='EXPORT', export_image_format='NONE',
                          export_animations=False, export_skins=False, export_morph=False, export_vertex_color='NAME', export_vertex_color_name='Color', export_all_vertex_colors=False)

r2 = lambda *a: [round(float(q), 3) for q in a]
out = dict(
    ground=dict(x=terrain.X0, z=terrain.Z0, w=walk.shape[1], h=walk.shape[0], cm=base64.b64encode(walk.tobytes()).decode()),
    range=RANGE, trees=trees,
    stones=[r2(x, z, r, y + .30) for (x, z, r), y in zip(P.STONES, terrain.STONE_Y)],
    shrooms={s.name: r2(s.x, s.y, s.z, s.R, s.base, s.r) for s in P.SHROOMS},
    arches=[r2(*a) for a in P.ARCHES],
    hall=dict(y=P.HALL_FLOOR, r=P.HALL_R), hanging=[r2(P.HOUSE.x + np.sin(a) * P.LAMP_R, P.LAMP_Y, P.HOUSE.z + np.cos(a) * P.LAMP_R) for a in P.HANGING], deck=dict(y=P.DECK, r=P.DECK_R, room=P.ROOM_R, door=P.DOOR), stair={k: round(v, 3) for k, v in P.STAIR.items()},
    figures=[r2(c[0], c[2]) for c, _ in P.FIGURES], lanterns=lamps, trunk=r2(P.BIGTRUNK[0], P.BIGTRUNK[2], 1.75),
    camp=list(P.CAMP), stakes=[list(q) for q in P.STAKES], row=[r2(*q) for q in P.ARCADE_ROW],
)
code = os.path.join(ROOT, 'src/scenes/hollow')
os.makedirs(code, exist_ok=True)
with open(os.path.join(code, 'plan.json'), 'w') as f:
    json.dump(out, f, separators=(',', ':'))
print('trees', len(trees))
