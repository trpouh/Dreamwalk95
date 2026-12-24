"""
Builds the horn station: models it, bakes its light with Cycles and writes the
files the game loads.

    sh tools/horns/build.sh          # everything, stages in parallel
    sh tools/horns/build.sh draft    # quick, rough light
    sh tools/horns/build.sh geo      # shapes and collision only, keeps the old light

Stages (`-- --stage=...`): `geo` writes the model and plan.json, `lm` and `snow`
the two light maps, `vc` the per-vertex light, which `geo` picks up from .cache.

Light is baked as three separate layers into R, G and B: the grey sky, the warm
lamps and windows, and the red beacons. The game tints and pulses each layer.
Outputs: public/models/horns.glb, horns-light.webp, horns-snow.webp and
src/scenes/horns/plan.json (collision, ground heights, lamp positions).
"""
import base64
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import kit, station, terrain  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
MODELS, CODE = os.path.join(ROOT, 'public/models'), os.path.join(ROOT, 'src/scenes/horns')
DRAFT = '--draft' in sys.argv
SIZE, SNOW, SAMPLES = (1024, 1024, 48) if DRAFT else (4096, 2048, 48)
# brightest value each layer can hold; stored as sqrt(v / max)
RANGE = (1.6, 6.0, 3.0)
TMP = tempfile.mkdtemp()
STAGE = next(a.split('=')[1] for a in sys.argv if a.startswith('--stage='))
CACHE = os.path.join(HERE, '.cache')
os.makedirs(CACHE, exist_ok=True)

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
scene = bpy.context.scene

# ---------------- materials (only as much as the bake needs) ----------------
ALBEDO = dict(concrete=.3, roof=.45, hornin=.4, hornout=.22, steel=.12, driver=.05, rail=.15, panel=.3, dish=.25, grate=.15, floor=.2, iwall=.38,
              desk=.2, seat=.06, panelboard=.15, rack=.08, chart=.6, screen=.03, windark=.03, snow=.8, ice=.6)
GLOW = dict(winlit=('warm', 3.2), lamp=('warm', 16), amber=('warm', 160), beacon=('red', 130))
mats, glows = {}, {}
for name in [*ALBEDO, *GLOW, 'glass']:
    m = mats[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out = n.new('ShaderNodeOutputMaterial')
    if name in GLOW:
        s = n.new('ShaderNodeEmission')
        glows.setdefault(GLOW[name][0], []).append((s, GLOW[name][1]))
    elif name == 'glass':
        s = n.new('ShaderNodeBsdfTransparent')
        s.inputs[0].default_value = (.8, .8, .8, 1)
    else:
        s = n.new('ShaderNodeBsdfDiffuse')
        a = ALBEDO[name]
        s.inputs[0].default_value = (a, a, a, 1)
    l.new(s.outputs[0], out.inputs[0])
    img = n.new('ShaderNodeTexImage')
    img.name = 'target'

lm, vc, moving = station.build()
land, ice, heights = terrain.build()
lm_o, vc_o, land_o, ice_o = (p.build(mats) for p in (lm, vc, land, ice))
moving = [p.build(mats) for p in moving]
for o in moving:
    o.hide_render = True
print('triangles', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (lm_o, vc_o, land_o, ice_o)})

sea = bpy.data.meshes.new('sea')
sea.from_pydata([(-900, -900, 0), (900, -900, 0), (900, 900, 0), (-900, 900, 0)], [], [(0, 1, 2, 3)])
sm = mats['sea'] = bpy.data.materials.new('sea')
sm.use_nodes = True
sm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.02, .03, .035, 1)
sea.materials.append(sm)
sea_o = bpy.data.objects.new('sea', sea)
scene.collection.objects.link(sea_o)

# ---------------- second UV sets ----------------

def select(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


uv = land_o.data.uv_layers.new(name='light')
co = np.empty(len(land_o.data.loops) * 2, np.float32)
land_o.data.uv_layers['metres'].data.foreach_get('uv', co)
co = co.reshape(-1, 2)
v = np.array(land.v)
SX0, SX1, SZ0, SZ1 = float(terrain.X0 - 46), float(terrain.X1 + 38), float(terrain.Z0 - 34), float(terrain.Z1 + 16)
snow_uv = np.stack([(co[:, 0] - SX0) / (SX1 - SX0), (SZ1 - co[:, 1]) / (SZ1 - SZ0)], 1)
uv.data.foreach_set('uv', snow_uv.astype(np.float32).ravel())
land_o.data.uv_layers.active = uv

def unwrap():
    uv = lm_o.data.uv_layers.new(name='light')
    lm_o.data.uv_layers.active = uv
    select(lm_o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    # the gap must stay wider than what the denoiser smears, or light leaks between pieces
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0016, margin_method='FRACTION', area_weight=0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    # the light map only fits a model unwrapped the same way
    co = np.empty(len(lm_o.data.loops) * 2, np.float32)
    lm_o.data.uv_layers['light'].data.foreach_get('uv', co)
    print('unwrap', hashlib.md5(np.round(co, 4).tobytes()).hexdigest()[:8], 'extent', co.min(), co.max(), flush=True)
    q = co.reshape(-1, 2)
    lo = [p.loop_start for p in lm_o.data.polygons]
    d = [np.linalg.norm(q[i + 1] - q[i]) * SIZE / max(1e-6, (lm_o.data.vertices[lm_o.data.loops[i + 1].vertex_index].co - lm_o.data.vertices[lm_o.data.loops[i].vertex_index].co).length) for i in lo]
    print('texels per metre', np.percentile(d, (5, 50, 95)).round(1), flush=True)


if STAGE in ('geo', 'lm'):
    unwrap()

# ---------------- baking ----------------
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == 'METAL'
# the vertex bake runs beside the other two and leaves the GPU to them
scene.cycles.device = 'CPU' if STAGE == 'vc' else 'GPU'
scene.cycles.samples = SAMPLES if STAGE != 'vc' else 12 if DRAFT else 64
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 4
scene.cycles.sample_clamp_indirect = 6
scene.render.bake.margin = 9
scene.render.bake.use_pass_direct = scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = False

# overcast sky, brightest towards the open sea in the south-west
world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
n, l = world.node_tree.nodes, world.node_tree.links
tc, dot, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeVectorMath'), n.new('ShaderNodeMapRange')
dot.operation = 'DOT_PRODUCT'
s = np.array([-.52, .42, .74])
s /= np.linalg.norm(s)
dot.inputs[1].default_value = (s[0], -s[2], s[1])
ramp.interpolation_type = 'SMOOTHSTEP'
ramp.inputs['From Min'].default_value, ramp.inputs['From Max'].default_value = -.7, 1.0
ramp.inputs['To Min'].default_value, ramp.inputs['To Max'].default_value = .16, 1.5
l.new(tc.outputs['Generated'], dot.inputs[0])
l.new(dot.outputs['Value'], ramp.inputs[0])
l.new(ramp.outputs[0], n['Background'].inputs[0])


def light(layer):
    n['Background'].inputs[1].default_value = 1.0 if layer == 'sky' else 0.0
    for k, list_ in glows.items():
        for node, strength in list_:
            node.inputs[1].default_value = strength if k == layer else 0.0


def denoise(px, size):
    """Runs a float image through OpenImageDenoise in the compositor."""
    img = bpy.data.images.new('noisy', size, size, float_buffer=True, is_data=True)
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.update()
    sc = bpy.data.scenes.new('comp')
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'Raw'
    sc.use_nodes = True
    t = sc.node_tree
    t.nodes.clear()
    i, d, o = t.nodes.new('CompositorNodeImage'), t.nodes.new('CompositorNodeDenoise'), t.nodes.new('CompositorNodeOutputFile')
    i.image = img
    o.base_path = TMP
    o.format.file_format = 'OPEN_EXR'
    o.format.color_depth = '32'
    o.file_slots[0].path = 'dn_'
    t.links.new(i.outputs[0], d.inputs[0])
    t.links.new(d.outputs[0], o.inputs[0])
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    bpy.ops.render.render(scene=sc.name)
    f = [os.path.join(TMP, x) for x in os.listdir(TMP) if x.startswith('dn_')][0]
    r = bpy.data.images.load(f)
    r.colorspace_settings.name = 'Non-Color'
    res = np.empty(size * size * 4, np.float32)
    r.pixels.foreach_get(res)
    bpy.data.images.remove(r)
    os.remove(f)
    bpy.data.scenes.remove(sc)
    bpy.data.images.remove(img)
    return res.reshape(size, size, 4)


def bake_image(o, size):
    res = np.zeros((size, size, 3), np.float32)
    for c, layer in enumerate(('sky', 'warm', 'red')):
        light(layer)
        img = bpy.data.images.new('bake', size, size, float_buffer=True, is_data=True)
        for m in mats.values():
            t = m.node_tree.nodes.get('target')
            if t:
                t.image = img
                m.node_tree.nodes.active = t
        select(o)
        print('bake', o.name, layer, flush=True)
        bpy.ops.object.bake(type='DIFFUSE', margin=9)
        px = np.empty(size * size * 4, np.float32)
        img.pixels.foreach_get(px)
        px = denoise(px, size)
        res[..., c] = px[..., :3].mean(-1)
        bpy.data.images.remove(img)
    return res


def encode(a):
    return np.sqrt(np.clip(a / np.array(RANGE), 0, 1))


def save(a, name, q):
    size = a.shape[0]
    img = bpy.data.images.new(name, size, size, is_data=True)
    img.pixels.foreach_set(np.concatenate([a, np.ones((size, size, 1), np.float32)], -1).astype(np.float32).ravel())
    f = os.path.join(TMP, name + '.png')
    img.filepath_raw = f
    img.file_format = 'PNG'
    img.save()
    subprocess.run(['cwebp', '-quiet', '-q', str(q), '-sharp_yuv', '-m', '6', f, '-o', os.path.join(MODELS, name + '.webp')], check=True)


def bake_vertices(o, part):
    me = o.data
    res = np.zeros((len(me.vertices), 4), np.float32)
    res[:, 3] = 1
    at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = at
    me.color_attributes.render_color_index = 0
    for c, layer in enumerate(('sky', 'warm', 'red')):
        light(layer)
        select(o)
        print('bake', o.name, layer, flush=True)
        bpy.ops.object.bake(type='DIFFUSE', target='VERTEX_COLORS')
        px = np.empty(len(me.vertices) * 4, np.float32)
        me.color_attributes['Color'].data.foreach_get('color', px)
        res[:, c] = px.reshape(-1, 4)[:, :3].mean(-1)
    if part.copies:
        a, b = np.array(part.copies).T
        res[a] = res[b]
    res[:, :3] = encode(res[:, :3])
    np.save(os.path.join(CACHE, 'vc.npy'), res)


os.makedirs(MODELS, exist_ok=True)
if STAGE == 'lm':
    save(encode(bake_image(lm_o, SIZE)), 'horns-light', 88)
elif STAGE == 'snow':
    save(encode(bake_image(land_o, SNOW)), 'horns-snow', 88)
elif STAGE == 'vc':
    bake_vertices(vc_o, vc)
if STAGE != 'geo':
    sys.exit(0)

# ---------------- files ----------------
f, n_v = os.path.join(CACHE, 'vc.npy'), len(vc_o.data.vertices)
col = np.load(f) if os.path.exists(f) else np.zeros((0, 4), np.float32)
if len(col) != n_v:
    print('NOTE: no matching vertex light yet, run the vc stage')
    col = np.tile(np.array([.5, .05, 0, 1], np.float32), (n_v, 1))
at = vc_o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
vc_o.data.color_attributes.active_color = at
at.data.foreach_set('color', col.ravel())
for o in (sea_o,):
    bpy.data.objects.remove(o)
for o in moving:
    o.hide_render = False
bpy.ops.export_scene.gltf(filepath=os.path.join(CACHE, 'raw.glb'), export_format='GLB', export_yup=True, export_materials='EXPORT', export_image_format='NONE',
                          export_animations=False, export_skins=False, export_morph=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_apply=False)
os.makedirs(CODE, exist_ok=True)
plan = dict(
    solids=kit.SOLIDS,
    ground=dict(x=terrain.X0, z=terrain.Z0, w=heights.shape[1], h=heights.shape[0], cm=base64.b64encode(heights.tobytes()).decode()),
    snow=[SX0, SX1, SZ0, SZ1],
    range=RANGE,
    horn=station.HORN,
    lift=station.LIFT,
    beacons=[[round(float(v), 2) for v in b] for b in station.BEACONS],
)
with open(os.path.join(CODE, 'plan.json'), 'w') as f:
    json.dump(plan, f, separators=(',', ':'))
print('solids', len(kit.SOLIDS))
