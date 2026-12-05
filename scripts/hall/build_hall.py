"""
Builds the museum's entrance hall in Blender and renders it as a panorama.

The hall is a round rotunda with six arched doorways around its far half, one into each room in
date order from left to right, and a pillar in the middle carrying the handprint and a model of
the museum. The camera stands in front of the pillar and renders a central-cylindrical strip, so
the doors fan across the image and the visitor pans left and right.

Run through Blender (it brings its own Python):

  blender -b --factory-startup -P scripts/hall/build_hall.py -- out=DIR [res=5600] [samples=512]
      [variants=base,1,2,3,4,5,6] [save=hall.blend]

It writes DIR/base.png, DIR/lit-N.png (room N's door pouring light) and DIR/hall-meta.json
(where each door, sign and the handprint land in the image). finish_hall.py turns those into the
web assets.
"""

import bpy
import bmesh
import json
import math
import os
import sys
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, 'art')

args = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []))
OUT = os.path.abspath(args.get('out', os.path.join(HERE, 'render')))
RES = int(args.get('res', 1400))
SAMPLES = int(args.get('samples', 64))
VARIANTS = args.get('variants', 'base').split(',')
os.makedirs(OUT, exist_ok=True)

manifest = json.load(open(os.path.join(ART, 'manifest.json')))

# ---------------------------------------------------------------------------------------------
# Dimensions, in metres. Angles are degrees from straight back (+Y), positive to the right (+X).

R = 7.5  # the rotunda's inner radius
WALL_T = 0.6
WALL_H = 10.4  # up to the dome's springing
CORNICE_Z = 7.0
DOOR_W = 2.2
DOOR_RECT_H = 3.2  # the doorway's straight sides; the arch adds DOOR_W / 2
DOOR_H = DOOR_RECT_H + DOOR_W / 2
PLAQUE_W, PLAQUE_H, PLAQUE_Z = 1.7, 0.95, 5.35
ROOM_HALF = 14  # each room's half-angle
ROOM_OUT = 17.0
ROOM_H = 5.6
DOORS = [-75 + 30 * i for i in range(6)]

CAM = Vector((0, -3.0, 1.6))
U_RANGE = math.radians(80)  # the strip runs this far either side of straight ahead
V_MIN, V_MAX = -0.75, 0.85  # tan of the lowest and highest elevation shown
ASPECT = (2 * U_RANGE) / (V_MAX - V_MIN)

WALL_COLOURS = {
    'stone': '#7a6a58',
    'green': '#2c4436',
    'crimson': '#4a1a1e',
    'blue': '#22324a',
    'ochre': '#9b7a4c',
    'white': '#e7e3dc',
}


def lin(hex_colour, alpha=1.0):
    h = hex_colour.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*c, alpha)


def radial(deg, r, z=0.0):
    a = math.radians(deg)
    return Vector((r * math.sin(a), r * math.cos(a), z))


# ---------------------------------------------------------------------------------------------
# Scene

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


def link(obj):
    col.objects.link(obj)
    return obj


def mesh_obj(name, bm, mat=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me))
    if mat:
        me.materials.append(mat)
    return obj


def smooth(obj, angle=35):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    obj.select_set(False)


def apply_modifiers(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    bpy.data.meshes.remove(old)


def box(name, size, loc, mat, rot_z_deg=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    obj = mesh_obj(name, bm, mat)
    obj.location = loc
    obj.rotation_euler = (0, 0, -math.radians(rot_z_deg))
    return obj


def lathe(name, profile, mat, steps=256, closed=False):
    """Spins a profile of (radius, z) points around the Z axis."""
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in profile]
    for a, b in zip(vs, vs[1:] + ([vs[0]] if closed else [])):
        bm.edges.new((a, b))
    obj = mesh_obj(name, bm, mat)
    mod = obj.modifiers.new('screw', 'SCREW')
    mod.axis = 'Z'
    mod.angle = 2 * math.pi
    mod.steps = steps
    mod.render_steps = steps
    mod.use_merge_vertices = True
    mod.use_normal_calculate = True
    apply_modifiers(obj)
    return obj


def arch_outline(w, rect_h, bottom=0.0, segs=32):
    pts = [(-w / 2, bottom), (-w / 2, rect_h)]
    for i in range(1, segs):
        t = math.pi - math.pi * i / segs
        pts.append((w / 2 * math.cos(t), rect_h + w / 2 * math.sin(t)))
    pts += [(w / 2, rect_h), (w / 2, bottom)]
    return pts


def prism(name, outline, y0, y1, mat=None):
    """An outline in the XZ plane, extruded from y0 to y1."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y0, z)) for x, z in outline]
    face = bm.faces.new(front)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    moved = [g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, y1 - y0, 0), verts=moved)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, mat)


def place_radial(obj, deg, r):
    """Moves an object built facing +Y at the origin out to radius r at angle deg."""
    obj.matrix_world = Matrix.Rotation(-math.radians(deg), 4, 'Z') @ Matrix.Translation((0, r, 0)) @ obj.matrix_world


# ---------------------------------------------------------------------------------------------
# Materials


def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], out.inputs['Surface'])
    return m, nt, bsdf


def plain(name, colour, rough=0.6, metal=0.0, coat=0.0):
    m, nt, b = new_mat(name)
    b.inputs['Base Color'].default_value = lin(colour) if isinstance(colour, str) else colour
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    return m


def emissive(name, colour, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = lin(colour)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m


class N:
    """Tiny helpers for wiring shader math."""

    def __init__(self, nt):
        self.nt = nt

    def math(self, op, a, b=0.0, clamp=False):
        n = self.nt.nodes.new('ShaderNodeMath')
        n.operation = op
        n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.nt.links.new(v, n.inputs[i])
        return n.outputs[0]

    def mix(self, fac, a, b):
        n = self.nt.nodes.new('ShaderNodeMix')
        n.data_type = 'RGBA'
        for sock, v in ((n.inputs[0], fac), (n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(v, (int, float)):
                sock.default_value = v
            elif isinstance(v, tuple):
                sock.default_value = v
            else:
                self.nt.links.new(v, sock)
        return n.outputs[2]

    def xyz(self, space='Object'):
        tc = self.nt.nodes.new('ShaderNodeTexCoord')
        sep = self.nt.nodes.new('ShaderNodeSeparateXYZ')
        self.nt.links.new(tc.outputs[space], sep.inputs[0])
        return sep.outputs[0], sep.outputs[1], sep.outputs[2]

    def noise(self, scale, detail=6.0, space='Object'):
        tc = self.nt.nodes.new('ShaderNodeTexCoord')
        n = self.nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        self.nt.links.new(tc.outputs[space], n.inputs['Vector'])
        return n.outputs['Fac']

    def between(self, v, lo, hi):
        return self.math('MULTIPLY', self.math('GREATER_THAN', v, lo), self.math('LESS_THAN', v, hi))


def floor_material():
    m, nt, b = new_mat('floor')
    n = N(nt)
    x, y, _ = n.xyz()
    r = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', x, x), n.math('MULTIPLY', y, y)))
    a = n.math('ARCTAN2', y, x)
    cream, rose, dark, sand = lin('#ece3d2'), lin('#c9a48c'), lin('#5b4436'), lin('#d9c7ab')

    def wedges(count, c1, c2):
        f = n.math('FLOORED_MODULO', n.math('FLOOR', n.math('MULTIPLY', a, count / math.pi)), 2)
        return n.mix(f, c1, c2)

    # A thin inlaid line partway out, in the open field.
    field = n.mix(n.between(r, 3.6, 3.66), cream, rose)
    c = n.mix(n.math('LESS_THAN', r, 1.9), field, wedges(16, cream, rose))
    c = n.mix(n.between(r, 1.9, 2.15), c, dark)
    c = n.mix(n.between(r, 5.25, 5.5), c, dark)
    c = n.mix(n.math('GREATER_THAN', r, 5.5), c, wedges(48, rose, cream))
    c = n.mix(n.math('GREATER_THAN', r, 7.0), c, dark)
    # Marble clouding.
    veins = n.noise(1.6, 8)
    c = n.mix(n.math('MULTIPLY', veins, 0.25), c, lin('#a08a76'))
    nt.links.new(c, b.inputs['Base Color'])
    rough = n.math('ADD', 0.22, n.math('MULTIPLY', n.noise(4.0, 4), 0.12))
    nt.links.new(rough, b.inputs['Roughness'])
    return m


def wall_material():
    m, nt, b = new_mat('rotunda wall')
    n = N(nt)
    _, _, z = n.xyz('Object')
    plaster = n.mix(n.math('MULTIPLY', n.noise(3.0, 5), 0.25), lin('#7c4a3c'), lin('#875443'))
    c = n.mix(n.math('LESS_THAN', z, 1.05), plaster, lin('#4a2f25'))
    c = n.mix(n.math('GREATER_THAN', z, CORNICE_Z + 0.9), c, lin('#e3d6bf'))
    # The faces cut through the wall's thickness (door and window reveals) are dressed stone.
    x, y, _ = n.xyz('Object')
    r = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', x, x), n.math('MULTIPLY', y, y)))
    c = n.mix(n.between(r, R + 0.03, R + WALL_T - 0.03), c, lin('#e8dcc6'))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.75
    return m


def dome_material(z0):
    m, nt, b = new_mat('dome')
    n = N(nt)
    x, y, z = n.xyz()
    az = n.math('ARCTAN2', y, x)
    rr = n.math('SQRT', n.math('ADD', n.math('MULTIPLY', x, x), n.math('MULTIPLY', y, y)))
    el = n.math('ARCTAN2', n.math('SUBTRACT', z, z0), rr)
    u = n.math('MULTIPLY', az, 32 / (2 * math.pi))
    v = n.math('MULTIPLY', el, 7 / (math.pi / 2))
    fu = n.math('ABSOLUTE', n.math('SUBTRACT', n.math('FRACT', u), 0.5))
    fv = n.math('ABSOLUTE', n.math('SUBTRACT', n.math('FRACT', v), 0.5))
    edge = n.math('MAXIMUM', fu, fv)
    rib = n.math('GREATER_THAN', edge, 0.36)
    c = n.mix(rib, lin('#d4c3a6'), lin('#efe6d5'))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.8
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.6
    bump.inputs['Distance'].default_value = 0.08
    height = n.math('MINIMUM', n.math('MULTIPLY', edge, 4), 1.44)
    nt.links.new(height, bump.inputs['Height'])
    nt.links.new(bump.outputs[0], b.inputs['Normal'])
    return m


def wood_material():
    m, nt, b = new_mat('parquet')
    n = N(nt)
    x, y, _ = n.xyz('Object')
    plank = n.math('FRACT', n.math('MULTIPLY', n.math('ADD', x, n.math('MULTIPLY', y, 0.0)), 5))
    c = n.mix(n.math('MULTIPLY', n.noise(6, 6), 1.0), lin('#6e4a2e'), lin('#8a5d38'))
    c = n.mix(n.math('LESS_THAN', plank, 0.03), c, lin('#3e2818'))
    nt.links.new(c, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.35
    return m


def image_material(name, path):
    m, nt, b = new_mat(name)
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(path)
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55
    return m


M_FLOOR = floor_material()
M_WALL = wall_material()
M_STONE = plain('stone', '#e8dcc6', 0.55)
M_STONE_DARK = plain('dark stone', '#6b5245', 0.4)
M_PLAQUE = plain('plaque', '#f1e8d6', 0.6)
M_GILT = plain('gilt', '#b8913f', 0.35, metal=1.0)
M_FRAME_DARK = plain('dark frame', '#2a1d15', 0.4)
M_CEILING = plain('room ceiling', '#efebe4', 0.8)
M_WOOD = wood_material()
M_DOME = dome_material(WALL_H)
M_SKY = emissive('window glow', '#dfe8f2', 3.0)
M_BOARD = plain('model board', '#d8ccb6', 0.7)
M_MODEL_WALL = plain('model wall', '#f5efe4', 0.7)

# ---------------------------------------------------------------------------------------------
# The rotunda

floor = lathe('floor', [(0.0, 0.0), (R + 0.05, 0.0)], M_FLOOR, steps=192)
smooth(floor)

wall = lathe('wall', [(R, -0.05), (R + WALL_T, -0.05), (R + WALL_T, WALL_H), (R, WALL_H)], M_WALL, closed=True)
cutters = []
for deg in DOORS:
    c = prism('door cut', arch_outline(DOOR_W, DOOR_RECT_H, bottom=-0.2), -1.0, 1.0)
    place_radial(c, deg, R + WALL_T / 2)
    cutters.append(c)
for k in range(12):
    deg = -75 + 30 * k
    if k >= 6:
        continue  # the windows behind the camera are never seen
    c = prism('window cut', arch_outline(0.9, CORNICE_Z + 2.05, bottom=CORNICE_Z + 1.75), -1.0, 1.0)
    place_radial(c, deg, R + WALL_T / 2)
    cutters.append(c)
cut_col = bpy.data.collections.new('cutters')
for c in cutters:
    col.objects.unlink(c)
    cut_col.objects.link(c)


def cut_doors(obj):
    mod = obj.modifiers.new('cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.operand_type = 'COLLECTION'
    mod.collection = cut_col
    mod.solver = 'EXACT'
    apply_modifiers(obj)


cut_doors(wall)
smooth(wall, 30)

# Skirting and dado rail, spun around the wall and stopped at the doors.
cut_doors(lathe('skirting', [(R + 0.01, -0.01), (R - 0.06, -0.01), (R - 0.06, 0.18), (R - 0.03, 0.22), (R + 0.01, 0.22)], M_STONE_DARK, closed=True))
cut_doors(lathe('dado rail', [(R + 0.01, 1.0), (R - 0.05, 1.02), (R - 0.07, 1.07), (R - 0.04, 1.12), (R + 0.01, 1.12)], M_STONE, closed=True))
for c in cutters:
    bpy.data.objects.remove(c)
# The entablature runs all the way round on top of the pilasters' capitals and juts out past
# them, so they carry it: a plain band, a frieze, then a cornice with a deep overhang.
E0 = CORNICE_Z - 0.06
lathe('entablature', [
    (R + 0.01, E0), (R - 0.34, E0), (R - 0.34, E0 + 0.32), (R - 0.38, E0 + 0.36), (R - 0.24, E0 + 0.4),
    (R - 0.24, E0 + 0.74), (R - 0.32, E0 + 0.78), (R - 0.36, E0 + 0.84), (R - 0.5, E0 + 0.9),
    (R - 0.62, E0 + 0.94), (R - 0.64, E0 + 1.06), (R + 0.01, E0 + 1.06),
], M_STONE, closed=True)
lathe('dome ring', [(R + 0.01, WALL_H - 0.25), (R - 0.18, WALL_H - 0.25), (R - 0.2, WALL_H), (R + 0.01, WALL_H)], M_STONE)

# Pilasters between the doors (and on round to the front, out of shot).
for k in range(12):
    deg = -90 + 30 * k
    box('pilaster', (0.7, 0.24, CORNICE_Z - 0.2), radial(deg, R - 0.06, (CORNICE_Z - 0.2) / 2), M_STONE, deg)
    box('pilaster base', (0.84, 0.32, 0.32), radial(deg, R - 0.08, 0.16), M_STONE, deg)
    box('capital', (0.9, 0.34, 0.22), radial(deg, R - 0.1, CORNICE_Z - 0.17), M_STONE, deg)
    box('capital', (0.8, 0.3, 0.1), radial(deg, R - 0.08, CORNICE_Z - 0.3), M_STONE, deg)

# Window recesses: a deep reveal with glowing glass behind.
for k in range(6):
    deg = -75 + 30 * k
    g = box('window glass', (1.0, 0.05, 1.2), radial(deg, R + WALL_T - 0.05, CORNICE_Z + 2.35), M_SKY, deg)

# The dome, coffered, with an oculus.
OCULUS = 1.3
z0 = WALL_H
prof = []
el_max = math.acos(OCULUS / R)
for i in range(49):
    t = el_max * i / 48
    prof.append((R * math.cos(t), z0 + R * math.sin(t) * 0.75))
dome = lathe('dome', prof, M_DOME, steps=256)
smooth(dome, 60)
lathe('oculus ring', [(OCULUS, z0 + R * math.sin(el_max) * 0.75 - 0.05), (OCULUS - 0.15, z0 + R * math.sin(el_max) * 0.75 + 0.1),
                      (OCULUS + 0.3, z0 + R * math.sin(el_max) * 0.75 + 0.15)], M_STONE)

# ---------------------------------------------------------------------------------------------
# Doors: architraves, signs, and the rooms behind


rooms = manifest['rooms']
for i, deg in enumerate(DOORS):
    room = rooms[i]
    # Architrave around the doorway.
    outline = arch_outline(DOOR_W + 0.36, DOOR_RECT_H, bottom=0.0, segs=40)
    # A touch narrower than the cut in the wall, so the two reveals don't fight.
    inner = arch_outline(DOOR_W - 0.06, DOOR_RECT_H - 0.03, bottom=0.0, segs=40)  # same count as outline
    bm = bmesh.new()
    rings = []
    for pts, y in ((outline, -0.1), (inner, -0.1), (inner, 0.04), (outline, 0.04)):
        rings.append([bm.verts.new((x, y, z)) for x, z in pts])
    for a, b in ((0, 1), (1, 2), (3, 0)):
        ra, rb = rings[a], rings[b]
        for k in range(len(ra) - 1):
            bm.faces.new((ra[k], ra[k + 1], rb[k + 1], rb[k]))
    # Bend it round the wall's curve (x runs along the wall, y out from it), so it sits flush.
    for v in bm.verts:
        x, y, z = v.co
        a = math.radians(deg) + x / R
        v.co = (( R - 0.02 + y) * math.sin(a), (R - 0.02 + y) * math.cos(a), z)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    arch = mesh_obj('architrave', bm, M_STONE)
    smooth(arch, 40)
    # A stone sill across the threshold, under the wall's thickness.
    box('sill', (DOOR_W + 0.1, WALL_T + 0.3, 0.04), radial(deg, R + WALL_T / 2, -0.015), M_STONE_DARK, deg)
    # Keystone.
    box('keystone', (0.34, 0.2, 0.5), radial(deg, R - 0.1, DOOR_H + 0.08), M_STONE, deg)

    # The sign over the door: a frame with a pale tablet, lettered in the page.
    box('plaque frame', (PLAQUE_W + 0.16, 0.14, PLAQUE_H + 0.16), radial(deg, R - 0.04, PLAQUE_Z), M_STONE_DARK, deg)
    box('plaque', (PLAQUE_W, 0.16, PLAQUE_H), radial(deg, R - 0.05, PLAQUE_Z), M_PLAQUE, deg)

    # The room: a wedge with a flat back wall, open toward the rotunda.
    wall_mat = plain(f'room wall {i + 1}', WALL_COLOURS[room['wall']], 0.85)
    r_in = R + WALL_T - 0.05
    a0, a1 = math.radians(deg - ROOM_HALF), math.radians(deg + ROOM_HALF)
    back_r = ROOM_OUT / math.cos(math.radians(ROOM_HALF))
    plan = [
        (r_in * math.sin(a0), r_in * math.cos(a0)),
        (back_r * math.sin(a0), back_r * math.cos(a0)),
        (back_r * math.sin(a1), back_r * math.cos(a1)),
        (r_in * math.sin(a1), r_in * math.cos(a1)),
    ]
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, 0)) for x, y in plan]
    hi = [bm.verts.new((x, y, ROOM_H)) for x, y in plan]
    walls = []
    for k in range(3):  # left side, back, right side; the front stays open
        walls.append(bm.faces.new((lo[k], lo[k + 1], hi[k + 1], hi[k])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    room_obj = mesh_obj(f'room {i + 1}', bm, wall_mat)
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, 0.001)) for x, y in plan]
    bm.faces.new(lo)
    mesh_obj(f'room floor {i + 1}', bm, M_WOOD)
    bm = bmesh.new()
    hi = [bm.verts.new((x, y, ROOM_H)) for x, y in plan]
    bm.faces.new(hi)
    mesh_obj(f'room ceiling {i + 1}', bm, M_CEILING)
    # Paintings.
    works = room['works']
    centre_back = Vector((ROOM_OUT * math.sin(math.radians(deg)), ROOM_OUT * math.cos(math.radians(deg)), 0))
    side = Vector((math.cos(math.radians(deg)), -math.sin(math.radians(deg)), 0))  # to the right, facing the back wall

    def hang(work, centre, facing_deg, height):
        w, h = work['width'], work['height']
        scale = height / h
        pw, ph = w * scale, height
        frame_mat = M_GILT if sum(map(ord, work['file'])) % 3 else M_FRAME_DARK
        b = box('frame', (pw + 0.12, 0.07, ph + 0.12), centre, frame_mat, facing_deg)
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
        bmesh.ops.scale(bm, vec=(pw, 1, ph), verts=bm.verts)
        uv = bm.loops.layers.uv.new()
        for f in bm.faces:
            for loop in f.loops:
                x, _, z = loop.vert.co
                loop[uv].uv = (x / pw + 0.5, z / ph + 0.5)
        img = mesh_obj('painting', bm, image_material(work['file'], os.path.join(ART, work['file'])))
        img.location = centre - Vector((math.sin(math.radians(facing_deg)), math.cos(math.radians(facing_deg)), 0)) * 0.04
        img.rotation_euler = (0, 0, -math.radians(facing_deg))
        # Facing deg is the direction the wall faces away from; the painting looks back down -facing.
        return b

    # Salon style, like the room itself: rows of frames filling the back wall, the biggest at
    # eye level, sizes varying along each row. The side walls stay bare.
    usable = 2 * ROOM_OUT * math.tan(math.radians(ROOM_HALF)) - 0.8
    rows = [(2.75, 1.2), (1.35, 0.9), (4.05, 0.85)]  # (centre height, frame height), filled in this order
    queue = list(works)
    toward = Vector((math.sin(math.radians(deg)), math.cos(math.radians(deg)), 0))
    for zc, rh in rows:
        row = []
        width = 0.0
        while queue:
            w = queue[0]
            h = rh * (0.8 if len(row) % 2 else 1.0)
            pw = h * w['width'] / w['height']
            if row and width + pw + 0.2 * len(row) > usable:
                break
            row.append((queue.pop(0), h, pw))
            width += pw
        if not row:
            continue
        gap = min(0.45, (usable - width) / max(len(row) - 1, 1))
        x = -(width + gap * (len(row) - 1)) / 2
        for w, h, pw in row:
            c = centre_back + side * (x + pw / 2) - toward * 0.05
            c.z = zc
            hang(w, c, deg, h - 0.12)
            x += pw + gap

# ---------------------------------------------------------------------------------------------
# The pillar in the middle, with the handprint and the model of the museum

PILLAR_W = 1.2
PILLAR_TOP = 1.02
box('pillar foot', (PILLAR_W + 0.3, PILLAR_W + 0.3, 0.14), (0, 0, 0.07), M_STONE)
box('pillar foot 2', (PILLAR_W + 0.16, PILLAR_W + 0.16, 0.1), (0, 0, 0.19), M_STONE)
box('pillar shaft', (PILLAR_W, PILLAR_W, PILLAR_TOP - 0.3), (0, 0, 0.24 + (PILLAR_TOP - 0.3) / 2), M_STONE)
box('pillar cap', (PILLAR_W + 0.18, PILLAR_W + 0.18, 0.1), (0, 0, PILLAR_TOP - 0.02), M_STONE)

ent = manifest['entrance']
PIECE_H = 0.42
PIECE_W = PIECE_H * ent['width'] / ent['height']
PIECE_Z = 0.6
box('piece frame', (PIECE_W + 0.1, 0.04, PIECE_H + 0.1), (0, -PILLAR_W / 2 - 0.02, PIECE_Z), M_FRAME_DARK)
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'X'))
bmesh.ops.scale(bm, vec=(PIECE_W, 1, PIECE_H), verts=bm.verts)
uv = bm.loops.layers.uv.new()
for f in bm.faces:
    for loop in f.loops:
        x, _, z = loop.vert.co
        loop[uv].uv = (x / PIECE_W + 0.5, z / PIECE_H + 0.5)
piece = mesh_obj('handprint', bm, image_material('handprint', os.path.join(ART, ent['file'])))
piece.location = (0, -PILLAR_W / 2 - 0.045, PIECE_Z)

# The model: a half-round board, tilted toward the visitor, with the rooms fanned out behind a
# little antechamber, in their wall colours.
model = bpy.data.objects.new('model', None)
link(model)
MB = 0.62
bm = bmesh.new()
pts = [(MB * math.cos(math.radians(t)), MB * math.sin(math.radians(t))) for t in range(0, 181, 6)]
vs = [bm.verts.new((x, y, 0)) for x, y in pts]
f = bm.faces.new(vs)
ext = bmesh.ops.extrude_face_region(bm, geom=[f])
bmesh.ops.translate(bm, vec=(0, 0, -0.035), verts=[g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
board = mesh_obj('model board', bm, M_BOARD)
board.parent = model
for i, room in enumerate(rooms):
    t0, t1 = 180 - 30 * i - 1.5, 180 - 30 * (i + 1) + 1.5
    r0, r1 = 0.16, 0.56
    bm = bmesh.new()
    arc = [math.radians(t0 + (t1 - t0) * k / 6) for k in range(7)]
    outer = [bm.verts.new((r1 * math.cos(a), r1 * math.sin(a), 0.004)) for a in arc]
    inner = [bm.verts.new((r0 * math.cos(a), r0 * math.sin(a), 0.004)) for a in reversed(arc)]
    bm.faces.new(outer + inner)
    coords = [tuple(v.co) for v in outer + inner]
    m = plain(f'model room {i + 1}', WALL_COLOURS[room['wall']], 0.6)
    o = mesh_obj('model room', bm, m)
    o.parent = model
    # Low walls around each room.
    bm = bmesh.new()
    ring = [bm.verts.new(c) for c in coords]
    face = bm.faces.new(ring)
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(0, 0, 0.035), verts=[g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)])
    bmesh.ops.delete(bm, geom=[face], context='FACES_ONLY')
    top = [g for g in ext['geom'] if isinstance(g, bmesh.types.BMFace)]
    bmesh.ops.inset_region(bm, faces=top, thickness=0.012)
    ext = bmesh.ops.extrude_face_region(bm, geom=top)
    sunk = [g for g in ext['geom'] if isinstance(g, bmesh.types.BMFace)]
    bmesh.ops.translate(bm, vec=(0, 0, -0.034), verts=list({v for f in sunk for v in f.verts}))
    bmesh.ops.delete(bm, geom=sunk, context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=top, context='FACES_ONLY')
    o = mesh_obj('model walls', bm, M_MODEL_WALL)
    o.parent = model
bm = bmesh.new()
vs = [bm.verts.new((0.14 * math.cos(math.radians(t)), 0.14 * math.sin(math.radians(t)), 0.005)) for t in range(0, 181, 10)]
bm.faces.new(vs)
o = mesh_obj('model antechamber', bm, M_MODEL_WALL)
o.parent = model
# The board's flat edge faces the visitor (-Y); room 1 is on the left.
model.location = (0, -0.3, PILLAR_TOP + 0.04)
model.rotation_euler = (math.radians(34), 0, 0)

# ---------------------------------------------------------------------------------------------
# Light

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = lin('#9fb8d8')
bg.inputs['Strength'].default_value = 1.2


# A warm cove light hidden on top of the cornice washes the attic and dome.
cove = lathe('cove', [(R - 0.55, CORNICE_Z + 1.01), (R - 0.05, CORNICE_Z + 1.01)], emissive('cove', '#ffd9a8', 2.5))
cove.visible_camera = False

fill_data = bpy.data.lights.new('fill', 'AREA')
fill_data.shape = 'DISK'
fill_data.size = 9
fill_data.energy = 900
fill_data.color = lin('#ffe9cf')[:3]
fill = link(bpy.data.objects.new('fill', fill_data))
fill.location = (0, -1.0, CORNICE_Z + 0.3)
fill.visible_camera = False

# A soft light behind the camera, so the pillar's face isn't in shadow.
front_data = bpy.data.lights.new('front', 'AREA')
front_data.size = 3
front_data.energy = 120
front_data.color = lin('#ffe6c8')[:3]
front = link(bpy.data.objects.new('front', front_data))
front.location = (0, -5.5, 3.0)
front.rotation_euler = (Vector((0, 0, 0.6)) - front.location).to_track_quat('-Z', 'Y').to_euler()
front.visible_camera = False

room_lights = []
spill_lights = []
for i, deg in enumerate(DOORS):
    ld = bpy.data.lights.new(f'room light {i + 1}', 'AREA')
    ld.shape = 'RECTANGLE'
    ld.size, ld.size_y = 4.0, 6.0
    ld.energy = 900
    ld.color = lin('#fff0dc')[:3]
    lo = link(bpy.data.objects.new(f'room light {i + 1}', ld))
    lo.location = radial(deg, (R + ROOM_OUT) / 2 + 1.5, ROOM_H - 0.05)
    lo.rotation_euler = (0, 0, -math.radians(deg))
    room_lights.append(ld)

    sd = bpy.data.lights.new(f'spill {i + 1}', 'AREA')
    sd.shape = 'RECTANGLE'
    sd.size, sd.size_y = 3.0, 4.0
    sd.energy = 0
    sd.color = lin('#ffcf8a')[:3]
    so = link(bpy.data.objects.new(f'spill {i + 1}', sd))
    so.location = radial(deg, R + WALL_T + 2.4, 3.6)
    target = radial(deg, R - 3.5, 0)
    so.rotation_euler = (target - so.location).to_track_quat('-Z', 'Y').to_euler()
    spill_lights.append(sd)

# ---------------------------------------------------------------------------------------------
# Camera and render

cam_data = bpy.data.cameras.new('camera')
cam_data.type = 'PANO'
cam_data.panorama_type = 'CENTRAL_CYLINDRICAL'
cam_data.central_cylindrical_range_u_min = -U_RANGE
cam_data.central_cylindrical_range_u_max = U_RANGE
cam_data.central_cylindrical_range_v_min = V_MIN
cam_data.central_cylindrical_range_v_max = V_MAX
cam_data.clip_start = 0.05
cam = link(bpy.data.objects.new('camera', cam_data))
cam.location = CAM
cam.rotation_euler = (math.pi / 2, 0, 0)
scene.camera = cam

scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            break
    except TypeError:
        continue
for d in prefs.devices:
    d.use = d.type != 'CPU'
scene.cycles.device = 'GPU'
scene.cycles.samples = SAMPLES
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.01
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.seed = 7
scene.cycles.max_bounces = 8
scene.cycles.sample_clamp_indirect = 8.0
scene.cycles.caustics_reflective = False
scene.cycles.caustics_refractive = False
scene.render.resolution_x = RES
scene.render.resolution_y = round(RES / ASPECT)
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '16'
scene.view_settings.view_transform = 'AgX'
try:
    scene.view_settings.look = 'AgX - Medium High Contrast'
except TypeError:
    pass
scene.view_settings.exposure = float(args.get('exposure', 0.0))

for name in filter(None, args.get('hide', '').split(',')):
    for o in scene.objects:
        if o.name.startswith(name):
            o.hide_render = True

if 'save' in args:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args['save']))

# ---------------------------------------------------------------------------------------------
# Where things land in the image


def project(p):
    d = p - CAM
    rho = math.hypot(d.x, d.y)
    theta = math.atan2(d.x, d.y)
    h = d.z / rho
    x = (theta + U_RANGE) / (2 * U_RANGE)
    y = 1 - (h - V_MIN) / (V_MAX - V_MIN)  # from the top
    return [round(x, 5), round(y, 5)]


def on_wall(deg, x, z, inset=0.0):
    """A point on the rotunda's inner face, x metres along the wall from the door's centre line."""
    a = math.radians(deg) + x / R
    return Vector((R * math.sin(a), R * math.cos(a), z)) + Vector((-math.sin(a), -math.cos(a), 0)) * inset


meta = {'width': scene.render.resolution_x, 'height': scene.render.resolution_y, 'doors': [], 'piece': None}
for i, deg in enumerate(DOORS):
    door = [project(on_wall(deg, x, z)) for x, z in arch_outline(DOOR_W, DOOR_RECT_H, bottom=0.0, segs=16)]
    sign = [project(on_wall(deg, x, z, 0.13)) for x, z in (
        (-PLAQUE_W / 2, PLAQUE_Z + PLAQUE_H / 2), (PLAQUE_W / 2, PLAQUE_Z + PLAQUE_H / 2),
        (PLAQUE_W / 2, PLAQUE_Z - PLAQUE_H / 2), (-PLAQUE_W / 2, PLAQUE_Z - PLAQUE_H / 2))]
    meta['doors'].append({'room': rooms[i]['id'], 'door': door, 'sign': sign})
py = -PILLAR_W / 2 - 0.045
meta['piece'] = [project(Vector(p)) for p in (
    (-PIECE_W / 2, py, PIECE_Z + PIECE_H / 2), (PIECE_W / 2, py, PIECE_Z + PIECE_H / 2),
    (PIECE_W / 2, py, PIECE_Z - PIECE_H / 2), (-PIECE_W / 2, py, PIECE_Z - PIECE_H / 2))]
# The rooms on the model, so the page can light them up under the pointer.
bpy.context.view_layer.update()
meta['model'] = []
for i in range(6):
    t0, t1 = 180 - 30 * i - 1.5, 180 - 30 * (i + 1) + 1.5
    arc = [math.radians(t0 + (t1 - t0) * k / 6) for k in range(7)]
    local = [(0.57 * math.cos(a), 0.57 * math.sin(a)) for a in arc] + [(0.15 * math.cos(a), 0.15 * math.sin(a)) for a in reversed(arc)]
    meta['model'].append([project(model.matrix_world @ Vector((x, y, 0.02))) for x, y in local])
json.dump(meta, open(os.path.join(OUT, 'hall-meta.json'), 'w'), indent=1)

# ---------------------------------------------------------------------------------------------
# Render each variant

# A little haze in front of each door, only there while its light pours out, so the beam shows.
haze_mat = bpy.data.materials.new('haze')
haze_mat.use_nodes = True
hn = haze_mat.node_tree
hn.nodes.clear()
vol = hn.nodes.new('ShaderNodeVolumePrincipled')
vol.inputs['Density'].default_value = float(args.get('haze', 0))
vol.inputs['Color'].default_value = lin('#fff3e0')
hn.links.new(vol.outputs[0], hn.nodes.new('ShaderNodeOutputMaterial').inputs['Volume'])
hazes = []
for deg in DOORS:
    h = box('haze', (3.0, 4.3, 4.6), radial(deg, R - 2.35, 2.3), haze_mat, deg)
    h.hide_render = True
    hazes.append(h)

BASE_ROOM = 900
for v in [v for v in VARIANTS if v != 'model']:
    for k in range(6):
        room_lights[k].energy = BASE_ROOM
        spill_lights[k].energy = 0
        hazes[k].hide_render = True
    name = 'base'
    if v != 'base':
        k = int(v) - 1
        room_lights[k].energy = BASE_ROOM * 1.3
        spill_lights[k].energy = float(args.get('spill', 6000))
        hazes[k].hide_render = not float(args.get('haze', 0))
        name = f'lit-{v}'
    scene.render.filepath = os.path.join(OUT, f'{name}.png')
    bpy.ops.render.render(write_still=True)
    print('wrote', scene.render.filepath)

# ---------------------------------------------------------------------------------------------
# The model on its own, for the map shown inside the rooms: lifted out of the hall, laid flat,
# lit from above and rendered on a transparent background (the page adds a soft shadow).

if 'model' in VARIANTS:
    from bpy_extras.object_utils import world_to_camera_view

    kids = set(model.children)
    for o in scene.objects:
        if o.type in ('MESH', 'LIGHT') and o not in kids:
            o.hide_render = True
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.6
    LIFT = 30.0
    model.location = (0, 0, LIFT)
    model.rotation_euler = (0, 0, 0)

    def lamp(name, kind, energy, loc, size, colour='#fff4e6'):
        d = bpy.data.lights.new(name, kind)
        d.energy = energy
        d.color = lin(colour)[:3]
        if kind == 'AREA':
            d.size = size
        o = link(bpy.data.objects.new(name, d))
        o.location = Vector(loc) + Vector((0, 0, LIFT))
        o.rotation_euler = (Vector((0, 0.25, LIFT)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        return o

    lamp('model key', 'AREA', 60, (-0.9, -0.6, 1.6), 1.2)
    lamp('model fill', 'AREA', 25, (1.2, -0.9, 0.9), 1.5, '#e8eeff')
    lamp('model top', 'AREA', 30, (0, 0.3, 2.0), 2.0)

    mcam_data = bpy.data.cameras.new('model camera')
    mcam_data.lens = 50
    mcam = link(bpy.data.objects.new('model camera', mcam_data))
    target = Vector((0, 0.24, LIFT))
    mcam.location = target + Vector((0, -1.75, 1.7))
    mcam.rotation_euler = (target - mcam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = mcam
    scene.render.film_transparent = True
    scene.render.resolution_x = int(args.get('model_res', 1800))
    scene.render.resolution_y = round(scene.render.resolution_x * 0.62)
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    bpy.context.view_layer.update()

    def view(local):
        p = world_to_camera_view(scene, mcam, model.matrix_world @ Vector(local))
        return [round(p.x, 5), round(1 - p.y, 5)]

    rooms_meta = []
    for i in range(6):
        t0, t1 = 180 - 30 * i - 1.5, 180 - 30 * (i + 1) + 1.5
        arc = [math.radians(t0 + (t1 - t0) * k / 8) for k in range(9)]
        poly = [view((0.56 * math.cos(a), 0.56 * math.sin(a), 0.02)) for a in arc]
        poly += [view((0.16 * math.cos(a), 0.16 * math.sin(a), 0.02)) for a in reversed(arc)]
        mid = math.radians((t0 + t1) / 2)
        rooms_meta.append({'room': rooms[i]['id'], 'floor': poly, 'label': view((0.39 * math.cos(mid), 0.39 * math.sin(mid), 0.04))})
    ante = [view((0.14 * math.cos(math.radians(t)), 0.14 * math.sin(math.radians(t)), 0.01)) for t in range(0, 181, 15)]
    json.dump({'rooms': rooms_meta, 'entrance': ante}, open(os.path.join(OUT, 'model-meta.json'), 'w'), indent=1)
    scene.render.filepath = os.path.join(OUT, 'model.png')
    bpy.ops.render.render(write_still=True)
    print('wrote', scene.render.filepath)
