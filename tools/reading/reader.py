"""
Models the reader on the bench: limbs are strings of spheres, melted into one
skin per garment and creased. He faces west (-x) with his hips at the origin.

    blender -b --factory-startup -P tools/reading/reader.py

Output: public/models/reading-reader.glb (compressed with gltfpack).
Coordinates are the game's: metres, x east, y up, z south.
"""
import os
import subprocess
import sys
import tempfile
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'public/models/reading-reader.glb')
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)


def limb(*knots):
    """Knots are (x, y, z, radius)."""
    res = []
    for a, b in zip(knots, knots[1:]):
        a, b = np.array(a), np.array(b)
        n = max(2, int(np.linalg.norm(a[:3] - b[:3]) / .012))
        res += [a + (b - a) * i / n for i in range(n + 1)]
    return res


def blob(c, s, n=500, seed=1):
    """Ellipsoid filled with spheres."""
    r = np.random.default_rng(seed)
    d = r.normal(size=(n, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    m = min(s)
    k = m * .5
    return [np.array([*(np.array(c) + q * (np.array(s) - k)), k]) for q in d] + [np.array([*c, m * .8])]


both = (1, -1)
shirt = blob((0, .10, 0), (.135, .12, .175)) + blob((.0, .30, 0), (.13, .20, .175)) + blob((-.045, .50, 0), (.13, .14, .2))
shirt += limb((-.05, .58, -.17, .062), (-.06, .61, 0, .07), (-.05, .58, .17, .062)) + limb((-.075, .63, -.03, .07), (-.095, .67, .0, .066), (-.075, .63, .03, .07))
for s in both:
    shirt += limb((-.05, .555, .19 * s, .075), (-.045, .42, .245 * s, .064), (-.09, .27, .255 * s, .056), (-.12, .255, .24 * s, .056), (-.25, .27, .17 * s, .049), (-.34, .295, .11 * s, .042))
# belt line and the shirt bunched over it
shirt += limb((.09, .06, -.13, .055), (.12, .06, 0, .055), (.09, .06, .13, .055))
trousers = blob((.0, .0, 0), (.16, .115, .185)) + blob((.06, .02, 0), (.12, .10, .17))
near, far = 1, -1
trousers += limb((-.02, .01, .095, .098), (-.25, .05, .11, .092), (-.45, .075, .12, .078), (-.49, .05, .12, .073), (-.56, -.14, .13, .064), (-.63, -.36, .135, .058), (-.635, -.40, .135, .064))
trousers += limb((-.02, .0, -.095, .098), (-.24, .03, -.11, .092), (-.42, .045, -.12, .078), (-.445, .01, -.12, .073), (-.40, -.18, -.13, .064), (-.36, -.37, -.135, .058), (-.36, -.405, -.135, .064))
shoes = []
for x, z in ((-.65, .135), (-.375, -.135)):
    shoes += limb((x + .055, -.47, z, .042), (x, -.462, z, .047), (x - .08, -.476, z, .043), (x - .155, -.488, z, .038), (x - .19, -.494, z, .029))
    shoes += limb((x + .02, -.43, z, .043), (x - .03, -.44, z, .043))
H = np.array([-.165, .80, 0])
tilt = .38


def head(x, y, z, r):
    """Head space: -x forward, bent over the book."""
    c, s = np.cos(tilt), np.sin(tilt)
    return np.array([H[0] + x * c + y * -s, H[1] + x * s + y * c, H[2] + z, r])


def hblob(c, s, n=500, seed=1):
    return [head(*p) for p in blob(c, s, n, seed)]


def hlimb(*k):
    return [head(*p) for p in limb(*k)]


skin = hblob((.0, .03, 0), (.092, .105, .072)) + hblob((-.035, -.03, 0), (.062, .075, .055), 400, 2)
skin += hlimb((-.078, -.085, -.012, .019), (-.082, -.085, .012, .019)) + hlimb((-.03, -.07, .04, .022), (-.07, -.085, .018, .02)) + hlimb((-.03, -.07, -.04, .022), (-.07, -.085, -.018, .02))
skin += hlimb((-.088, .02, 0, .010), (-.108, -.018, 0, .0125), (-.098, -.026, 0, .012)) + hlimb((-.082, .035, -.035, .013), (-.09, .032, 0, .012), (-.082, .035, .035, .013))
skin += hlimb((-.087, -.048, -.014, .0095), (-.091, -.048, 0, .0105), (-.087, -.048, .014, .0095)) + hlimb((-.083, -.062, -.012, .009), (-.085, -.062, .012, .009))
for s in both:
    skin += hlimb((.012, .03, .073 * s, .010), (.022, .012, .079 * s, .011), (.012, -.012, .073 * s, .009))
skin += limb((-.09, .64, 0, .054), (-.13, .74, 0, .052))
for s in both:
    skin += limb((-.34, .297, .11 * s, .03), (-.385, .31, .085 * s, .033), (-.42, .325, .07 * s, .03))
    for i in range(4):
        skin += limb((-.41 - i * .011, .335 - i * .014, .075 * s, .0115), (-.455 - i * .011, .352 - i * .016, .06 * s, .0105), (-.47 - i * .010, .345 - i * .016, .035 * s, .0095))
    skin += limb((-.385, .335, .07 * s, .0125), (-.42, .375, .055 * s, .0115), (-.445, .385, .042 * s, .0105))
hair = hblob((.012, .055, 0), (.096, .099, .078), 700, 4) + hblob((.055, .0, 0), (.055, .085, .066), 300, 5)
for s in both:
    hair += hlimb((-.02, .055, .066 * s, .016), (-.008, .005, .068 * s, .011), (-.012, -.02, .066 * s, .008))
hair += hlimb((-.055, .105, -.045, .026), (-.068, .112, 0, .028), (-.055, .105, .045, .026))
shoes_n = shoes


def skin_of(name, pts, voxel, crease, faces):
    pts = np.array(pts)
    me = bpy.data.meshes.new(name)
    me.from_pydata([(p[0], -p[2], p[1]) for p in pts], [], [])
    me.attributes.new('size', 'FLOAT', 'POINT').data.foreach_set('value', pts[:, 3].astype(np.float32))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    g = bpy.data.node_groups.new(name, 'GeometryNodeTree')
    g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N, L = g.nodes, g.links
    gi, go = N.new('NodeGroupInput'), N.new('NodeGroupOutput')
    size = N.new('GeometryNodeInputNamedAttribute')
    size.data_type = 'FLOAT'
    size.inputs['Name'].default_value = 'size'
    a, b, c = N.new('GeometryNodeMeshToPoints'), N.new('GeometryNodePointsToVolume'), N.new('GeometryNodeVolumeToMesh')
    b.inputs['Resolution Mode'].default_value = 'Size'
    b.inputs['Voxel Size'].default_value = voxel
    b.inputs['Density'].default_value = 1
    c.inputs['Threshold'].default_value = .1
    L.new(gi.outputs[0], a.inputs['Mesh'])
    L.new(size.outputs['Attribute'], b.inputs['Radius'])
    L.new(a.outputs[0], b.inputs['Points'])
    L.new(b.outputs[0], c.inputs['Volume'])
    L.new(c.outputs[0], go.inputs[0])
    o.modifiers.new('g', 'NODES').node_group = g
    sm = o.modifiers.new('s', 'SMOOTH')
    sm.factor, sm.iterations = .5, 6 if crease else 3
    if crease:
        # folds: ridged noise, stretched along the cloth
        t = bpy.data.textures.new(name, 'MUSGRAVE') if hasattr(bpy.types, 'MusgraveTexture') else bpy.data.textures.new(name, 'CLOUDS')
        if t.type == 'MUSGRAVE':
            t.musgrave_type, t.noise_scale, t.octaves = 'RIDGED_MULTIFRACTAL', .11, 2
        e = bpy.data.objects.new('e', None)
        e.scale = (.55, 1.1, 1.5)
        e.rotation_euler = (.5, .7, .3)
        bpy.context.scene.collection.objects.link(e)
        d = o.modifiers.new('d', 'DISPLACE')
        d.texture, d.texture_coords, d.texture_coords_object = t, 'OBJECT', e
        d.strength, d.mid_level = crease, .5
        s2 = o.modifiers.new('s2', 'SMOOTH')
        s2.factor, s2.iterations = .5, 2
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    n = len(o.evaluated_get(dg).data.polygons) * 2
    dc = o.modifiers.new('dc', 'DECIMATE')
    dc.ratio = min(1, faces / n)
    m2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    m2.polygons.foreach_set('use_smooth', [True] * len(m2.polygons))
    m2.materials.clear()
    m2.materials.append(bpy.data.materials.new(name))
    r = bpy.data.objects.new(name + '_', m2)
    bpy.data.objects.remove(o)
    bpy.context.scene.collection.objects.link(r)
    print(name, n, '->', len(m2.polygons), 'size', [round(v, 2) for v in r.dimensions])


skin_of('shirt', shirt, .009, .022, 9000)
skin_of('trousers', trousers, .009, .022, 8000)
skin_of('shoes', shoes_n, .006, 0, 2600)
skin_of('skin', skin, .0038, 0, 9000)
skin_of('hair', hair, .005, .008, 3000)
for o in list(bpy.data.objects):
    if o.type == 'EMPTY':
        bpy.data.objects.remove(o)
tmp = os.path.join(tempfile.mkdtemp(), 'raw.glb')
bpy.ops.export_scene.gltf(filepath=tmp, export_format='GLB', export_yup=True, export_materials='EXPORT', export_texcoords=False, export_animations=False)
subprocess.run(['npx', '--yes', 'gltfpack@0.24.0', '-i', tmp, '-o', OUT, '-cc', '-kn', '-km', '-vpf', '-vn', '8'], check=True)
print('bytes', os.path.getsize(OUT))
