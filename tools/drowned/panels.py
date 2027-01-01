"""30 x 30 m of wall that repeats: plates, slats, pipes, windows, modelled and
lit in Blender. Red: under a hard light from the upper right. Green: under an
even sky. Blue: its paint. Bare wall is 0.72 in red and green, 0.5 in blue."""
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(os.path.dirname(HERE), 'shared'), HERE]
from sculpt import *  # noqa: E402,F403
import bpy  # noqa: E402

S, PX = 30., 2048
d = np.random.default_rng(41)
parts = []


def put(p, paint):
    p.col[:, :3] = paint
    parts.append(p)


def plate(x, y, w, h, out, paint, ch=.035):
    put(box(x, y, -.6, x + w, y + h, out, 0, min(ch, .2 * min(w, h))), paint)


def fill(x, y, w, h, deep):
    """Splits a piece of wall until it is small enough to be something."""
    if (w > 7.5 or h > 5 or (deep < 5 and d.random() < .3)) and min(w, h) > 1.2:
        if w / h > d.uniform(.7, 1.4):
            k = w * d.uniform(.28, .72)
            fill(x, y, k, h, deep + 1); fill(x + k, y, w - k, h, deep + 1)
        else:
            k = h * d.uniform(.28, .72)
            fill(x, y, w, k, deep + 1); fill(x, y + k, w, h - k, deep + 1)
        return
    g, paint = .035, float(np.clip(d.normal(.5, .13), .06, .7))
    if d.random() < .06:
        paint = .88
    if d.random() < .08:
        paint = .12
    base = float(d.choice([0, .03, .07, .13, .24], p=[.5, .25, .15, .07, .03]))
    k = d.random() if max(w, h) < 4.5 else d.uniform(.5, 1)
    x, y, w, h = x + g, y + g, w - 2 * g, h - 2 * g
    if k < .15 and w > .9 and h > .9:                     # window with bars
        plate(x, y, w, .16, base + .1, paint); plate(x, y + h - .16, w, .16, base + .1, paint); plate(x, y, .16, h, base + .06, paint); plate(x + w - .16, y, .16, h, base + .06, paint)
        put(box(x, y, -.9, x + w, y + h, -.5), .05)
        for u in np.arange(x + .3, x + w - .2, .24):
            put(sweep([(u, y, -.06), (u, y + h, -.06)], .025, 6), .25)
    elif k < .24 and h > .7:                              # slats
        plate(x, y, .09, h, base + .07, paint); plate(x + w - .09, y, .09, h, base + .07, paint)
        for v in np.arange(y + .08, y + h - .12, .17):
            put(box(x + .09, -.012, -.09, x + w - .09, .012, .09).turn('x', .6).move(0, v, -.02), paint * .9)
        put(box(x, y, -.9, x + w, y + h, -.22), .1)
    else:
        plate(x, y, w, h, base, paint)
        if k < .5:
            m = .16 * min(w, h)
            plate(x + m, y + m, w - 2 * m, h - 2 * m, base + float(d.choice([.05, .1, .2])), paint * d.uniform(.8, 1.1))
        elif k < .55:
            for u in np.arange(x + .18, x + w - .15, .34):
                plate(u, y + .1, .1, h - .2, base + .06, paint)
        elif k < .70:
            c, r = (x + w / 2, y + h / 2, base), min(w, h) * .33
            put(lathe([(r, -.2), (r, .09), (r * .8, .12), (r * .76, .02), (0, .02)], 28, 0, 'z', at=c, sharp=True), paint)
        if w > .8 and h > .8 and d.random() < .7:
            for u in (x + .1, x + w - .1):
                for v in np.linspace(y + .1, y + h - .1, max(2, int(h / .55))):
                    put(lathe([(.03, 0), (.03, .03), (.01, .04)], 6, 0, 'z', at=(u, v, base)), paint)


fill(0, 0, S, S, 0)
for _ in range(20):                                       # pipes, upright and level
    a, r, z = d.uniform(0, S), float(d.choice([.05, .08, .13, .2])), d.uniform(.25, .5)
    b, l = d.uniform(0, S), d.uniform(3, 14)
    up = d.random() < .7
    p = [(a, b, z), (a, b + l, z)] if up else [(b, a, z), (b + l, a, z)]
    put(sweep(p, r, 12), d.uniform(.15, .6))
    for q in np.arange(.6, l, 1.9):
        c = (a, b + q, z) if up else (b + q, a, z)
        put(box(-r - .05, -.05, -z, r + .05, .05, r + .03, ch=.01).turn('z', 0 if up else math.pi / 2).move(*c), .3)
for _ in range(9):
    a, b, l = d.uniform(0, S), d.uniform(0, S), d.uniform(3, 8)
    t = np.linspace(0, 1, 24)
    put(sweep(np.stack([a + l * t, b - .9 * np.sin(math.pi * t), np.full(24, .42)], 1), .028, 7), .1)

reset()
s = cycles(40)
s.cycles.use_denoising = True
o = make('wall', parts)
back = make('back', [box(-S, -S, -1.2, 2 * S, 2 * S, -.95)])
for i in (-1, 0, 1):
    for j in (-1, 0, 1):
        if i or j:
            q = bpy.data.objects.new('copy', o.data)
            q.location = (i * S, 0, j * S)
            s.collection.objects.link(q)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type, cam.data.ortho_scale = 'ORTHO', S
from mathutils import Vector  # noqa: E402
cam.location = (S / 2, -40, S / 2)
cam.rotation_euler = (math.pi / 2, 0, 0)
s.collection.objects.link(cam)
s.camera = cam
s.render.resolution_x = s.render.resolution_y = PX
s.view_settings.view_transform = 'Raw'
s.render.image_settings.file_format = 'OPEN_EXR'
s.render.image_settings.color_depth = '16'
s.world = bpy.data.worlds.new('w')
s.world.use_nodes = True
bg = s.world.node_tree.nodes['Background']
m = o.data.materials[0]
m.use_nodes = True
t = m.node_tree
for n in list(t.nodes):
    t.nodes.remove(n)
end, dif, emi, vc = (t.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfDiffuse', 'ShaderNodeEmission', 'ShaderNodeVertexColor'))
dif.inputs[0].default_value = (.5, .5, .5, 1)
vc.layer_name = 'Color'
t.links.new(vc.outputs[0], emi.inputs[0])


def shot(name):
    out = os.path.join(HERE, '.cache', name + '.exr')
    s.render.filepath = out
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(out)
    px = np.empty(PX * PX * 4, np.float32)
    im.pixels.foreach_get(px)
    return px.reshape(PX, PX, 4)[..., 0]


t.links.new(dif.outputs[0], end.inputs[0])
bg.inputs[1].default_value = .12
key = sun((.45, .62, .64), 3)
hard = shot('hard')
bpy.data.objects.remove(key)
bg.inputs[1].default_value = 1
even = shot('even')
bg.inputs[1].default_value = 0
t.links.new(emi.outputs[0], end.inputs[0])
paint = shot('paint')


def level(a):
    return np.clip(a * .72 / np.percentile(a, 62), 0, 1)


px = np.ones((PX, PX, 4), np.float32)
px[..., 0], px[..., 1], px[..., 2] = level(hard), level(even), np.clip(paint, 0, 1)
im = bpy.data.images.new('panels', PX, PX)
im.colorspace_settings.name = 'Non-Color'
im.pixels.foreach_set(px.ravel())
im.filepath_raw, im.file_format = os.path.join(HERE, '.cache', 'panels.png'), 'PNG'
im.save()
print('means', px[..., :3].mean((0, 1)), flush=True)
