"""Models the garage and exports garage.glb. Run: blender -b -P model/garage.py
All coordinates are given in three.js space (x right, y up, z towards the viewer)."""
import bpy, bmesh, math, random, pathlib, sys
import numpy as np
from mathutils import Vector, Matrix
HERE = pathlib.Path(__file__).resolve().parent
random.seed(4); rng = np.random.default_rng(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
col = bpy.context.scene.collection
P = lambda x, y, z: Vector((x, -z, y))

def lin(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c]

def mat(name, color, rough=.6, metal=0.0, emit=0.0, tex=None, scale=1.0):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(color), 1)
    b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*lin(color), 1); b.inputs["Emission Strength"].default_value = emit
    if tex is not None:
        t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = tex
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    return m

# ---- textures generated here, so nothing is downloaded
def image(name, rgb):
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels = np.dstack([np.clip(rgb, 0, 1), np.ones((h, w))]).astype(np.float32).ravel()
    img.pack(); return img

def rgbv(h): return np.array([((h >> s) & 255) / 255 for s in (16, 8, 0)])

# Block look: 64x64 texels over 4 units (16 per block). Each texel is 16 px, so JPEG keeps it crisp.
TEXELS = 64
def texels(name, rgb): return image(name, np.kron(rgb, np.ones((16, 16, 1))))
def speckle(low, high): return rng.choice(np.linspace(low, high, 5), (TEXELS, TEXELS))

def planks(name, base, row_px=8):
    y, x = np.mgrid[0:TEXELS, 0:TEXELS]; row = y // row_px; rows = TEXELS // row_px
    streak = np.repeat(rng.choice([.9, .96, 1.0, 1.05], (TEXELS, TEXELS // 4)), 4, axis=1)
    img = rgbv(base)[None, None, :] * (rng.uniform(.9, 1.1, rows)[row] * streak * speckle(.97, 1.03))[..., None]
    off = (np.arange(rows) * 13 + rng.integers(0, 6, rows))[row]
    img[(y % row_px) == 0] *= .62
    img[((x + off) % 32) == 0] *= .66
    return texels(name, img)

def bricks(name):
    y, x = np.mgrid[0:TEXELS, 0:TEXELS]; row = y // 4; xx = (x + (row % 2) * 4) % TEXELS
    tone = rng.choice([.84, .93, 1.0, 1.08], (TEXELS // 4, TEXELS // 8))[row, xx // 8]
    img = rgbv(0x94503f)[None, None, :] * (tone * speckle(.93, 1.05))[..., None]
    img[(y % 4) == 3] *= 1.12
    mortar = ((y % 4) == 0) | ((xx % 8) == 0)
    img[mortar] = (rgbv(0xa8988a)[None, None, :] * (speckle(.8, .92))[..., None])[mortar]
    return texels(name, img)

wood = mat("floor", 0xffffff, .55, tex=planks("planks", 0xa9753f))
top = mat("benchwood", 0xffffff, .42, tex=planks("oak", 0xb8814f))
dark_wood = mat("darkwood", 0xffffff, .5, tex=planks("walnut", 0x57351f))
brick = mat("brick", 0xffffff, .9, tex=bricks("brickwall"))
steel = mat("steel", 0x8d939c, .32, 1.0); black = mat("black", 0x17181c, .45, .2)
rubber = mat("rubber", 0x0e0e10, .85); chrome = mat("chrome", 0xd8dde3, .14, 1.0)
red = mat("paint", 0xb01822, .18, .55); white = mat("white", 0xece7dc, .4); cream = mat("cream", 0xf5ead2, .6)
felt = mat("felt", 0x14533c, .98); leather = mat("leather", 0x3b2318, .55); plastic = mat("plastic", 0x22252c, .38)

# ---- geometry helpers
def link(o, parent=None):
    if o.name not in col.objects: col.objects.link(o)
    if parent: o.parent = parent
    return o

def finish(name, bm, m, parent, bevel=0.0, smooth=True, sub=0):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.materials.append(m)
    o = bpy.data.objects.new(name, me); link(o, parent)
    if smooth:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(40))
    if bevel:
        md = o.modifiers.new("bevel", "BEVEL"); md.width = bevel; md.segments = 3; md.limit_method = "ANGLE"
    if sub:
        md = o.modifiers.new("sub", "SUBSURF"); md.levels = md.render_levels = sub
    return o

def cube_uv(bm, scale=.25, at=(0, 0, 0)):
    uv = bm.loops.layers.uv.verify(); bm.normal_update()
    for f in bm.faces:
        a = max(range(3), key=lambda i: abs(f.normal[i]))
        i, j = [k for k in range(3) if k != a]
        for l in f.loops: l[uv].uv = ((l.vert.co[i] + at[i]) * scale, (l.vert.co[j] + at[j]) * scale)

def box(x, y, z, w, h, d, m, parent=None, bevel=.04, rot=(0, 0, 0), sub=0, uv=.25, world=False):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    cube_uv(bm, uv, P(x, y, z) if world else (0, 0, 0))
    if sub: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)
    o = finish("box", bm, m, parent, bevel, sub=sub)
    o.location = P(x, y, z); o.rotation_euler = (rot[0], -rot[2], rot[1]); return o

def cyl(a, b, r, m, parent=None, r2=None, seg=32, bevel=.012):
    a, b = P(*a), P(*b); d = b - a; bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    o = finish("cyl", bm, m, parent, bevel)
    o.location = (a + b) / 2; o.rotation_mode = "QUATERNION"; o.rotation_quaternion = d.to_track_quat("Z", "Y"); return o

def tube(points, r, m, parent=None):
    cu = bpy.data.curves.new("tube", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 5; cu.use_fill_caps = True
    s = cu.splines.new("BEZIER"); s.bezier_points.add(len(points) - 1)
    for bp, p in zip(s.bezier_points, points):
        bp.co = P(*p); bp.handle_left_type = bp.handle_right_type = "AUTO"
    cu.materials.append(m)
    o = bpy.data.objects.new("tube", cu); return link(o, parent)

def torus(x, y, z, R, r, m, parent=None, axis="z", seg=64):
    bm = bmesh.new(); vs = []
    for i in range(seg):
        a = i / seg * math.tau; ring = []
        for j in range(20):
            b = j / 20 * math.tau; q = R + r * math.cos(b)
            p = Vector((q * math.cos(a), r * math.sin(b), q * math.sin(a)))
            if axis == "y": p = Vector((p.x, p.z, p.y))
            if axis == "x": p = Vector((p.y, p.x, p.z))
            ring.append(bm.verts.new(p))
        vs.append(ring)
    for i in range(seg):
        for j in range(20):
            bm.faces.new((vs[i][j], vs[(i + 1) % seg][j], vs[(i + 1) % seg][(j + 1) % 20], vs[i][(j + 1) % 20]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = finish("torus", bm, m, parent); o.location = P(x, y, z); return o

def lathe(x, y, z, profile, m, parent=None, seg=48):
    bm = bmesh.new(); rings = []
    for i in range(seg):
        a = i / seg * math.tau
        rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), h)) for r, h in profile])
    for i in range(seg):
        for j in range(len(profile) - 1):
            bm.faces.new((rings[i][j], rings[(i + 1) % seg][j], rings[(i + 1) % seg][j + 1], rings[i][j + 1]))
    o = finish("lathe", bm, m, parent); o.location = P(x, y, z); return o

def ball_mesh(x, y, z, r, m, parent=None, sub=3, squash=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=(squash[0], squash[2], squash[1]), verts=bm.verts)
    o = finish("ball", bm, m, parent); o.location = P(x, y, z); return o

def group(name, x=0, y=0, z=0):
    e = bpy.data.objects.new(name, None); e.location = P(x, y, z); return link(e)

# ---- room
room = group("room")
# The floor is one block thick and sits in the island that template.html builds around it.
box(0, -.5, 0, 15, 1, 13, wood, room, .02, world=True)
# back wall with a window opening (x 0.6..5.4, y 2.6..5.6)
for cx, cy, w, h in [(-3.6, 3.5, 7.8 + .6, 7), (6.45, 3.5, 2.1, 7), (3, 1.3, 4.8, 2.6), (3, 6.3, 4.8, 1.4)]:
    box(cx, cy, -6.75, w, h, .5, brick, room, .02, world=True)
box(-7.75, 3.5, -.25, .5, 7, 13.5, brick, room, .02, world=True)
for x, y, w, h in [(3, 2.6, 5.1, .18), (3, 5.6, 5.1, .18), (.55, 4.1, .18, 3.1), (5.45, 4.1, .18, 3.1), (3, 4.1, .08, 3), (3, 4.1, 4.8, .08)]:
    box(x, y, -6.55, w, h, .22, dark_wood, room, .03)
box(3, 2.45, -6.4, 5.4, .14, .55, top, room, .04)
# skirting and ceiling beams
box(0, .12, -6.45, 15, .24, .1, dark_wood, room); box(-7.45, .12, 0, .1, .24, 13, dark_wood, room)
box(0, 6.95, -6.4, 15.2, .28, .35, dark_wood, room); box(-7.4, 6.95, 0, .35, .28, 13, dark_wood, room)

leaf = mat("leaf", 0x2c7a3d, .7); leaf2 = mat("leaf2", 0x1d5a31, .75)

# ---- rug, plant, flag, pegboard, shelf
box(1.8, .03, 1.2, 6.4, .05, 4.8, mat("rug", 0x2c3e66, 1), room, .02)
box(1.8, .045, 1.2, 5.7, .05, 4.1, mat("rug2", 0xb9602f, 1), room, .02)
box(1.8, .058, 1.2, 5.1, .05, 3.5, mat("rug", 0x2c3e66, 1), room, .02)
lathe(6.4, 0, -5.4, [(.01, 0), (.38, 0), (.55, .85), (.6, .9), (.5, .9), (.01, .82)], mat("clay", 0xb4623c, .8), room)
for k in range(11):
    a = k * 2.4; r = .25 + (k % 3) * .28
    tube([(6.4, .8, -5.4), (6.4 + math.cos(a) * r * .5, 1.5 + k * .08, -5.4 + math.sin(a) * r * .5), (6.4 + math.cos(a) * r, 1.7 + k * .09, -5.4 + math.sin(a) * r)], .025, leaf2, room)
    ball_mesh(6.4 + math.cos(a) * r, 1.7 + k * .09, -5.4 + math.sin(a) * r, .22, leaf, room, 2, (1, .25, .65))
def cloth(x, y, z0, width, height, m):
    bm = bmesh.new(); n = 40; rows = []
    for j in (0, 1):
        rows.append([bm.verts.new(P(x + math.sin(i / n * 9) * .05, y - j * height, z0 + i / n * width)) for i in range(n + 1)])
    for i in range(n): bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
    finish("cloth", bm, m, room)
for i, c in enumerate((0x75aadb, 0xf7f7f2, 0x75aadb)):
    cloth(-7.42, 5.9 - i * .55, -3.4, 2.9, .55, mat(f"flag{i}", c, .85))
cyl((-7.4, 5.08, -1.95), (-7.36, 5.08, -1.95), .19, mat("sun", 0xf6b40e, .5), room)
box(-3.9, 4.55, -6.42, 3.0, 1.9, .1, mat("peg", 0x6d5138, .8), room)
for i, x in enumerate((-5.0, -4.55, -4.1)):
    cyl((x, 3.95, -6.3), (x, 4.95 - i * .1, -6.3), .05, steel, room); torus(x, 5.08 - i * .1, -6.3, .12, .05, steel, room)
cyl((-3.45, 3.9, -6.3), (-3.45, 4.9, -6.3), .06, dark_wood, room); box(-3.45, 4.98, -6.3, .5, .2, .18, steel, room, .05)
box(-2.9, 4.4, -6.3, .12, .9, .06, chrome, room); box(-2.9, 3.85, -6.3, .2, .35, .12, red, room, .06)
for y in (4.9, 3.7):
    box(-7.3, y, 3.6, .7, .1, 2.8, top, room)
    z = 2.4
    for k in range(9):
        w = random.uniform(.12, .24); h = random.uniform(.55, .9)
        box(-7.28, y + .05 + h / 2, z + w / 2, .5, h, w, mat(f"book{k%5}", (0x8a2f2f, 0x2f5d8a, 0xd1a13b, 0x2f7a55, 0xded3bd)[k % 5], .7), room, .015); z += w + .03

# ---- workbench and computer
pc = group("pc")
box(-2.6, 2.05, -5.25, 5.2, .22, 2.0, top, pc, .05)
for x in (-5.0, -.2):
    for z in (-6.0, -4.45): box(x, .97, z, .16, 1.94, .16, black, pc)
    box(x, .35, -5.22, .1, .1, 1.55, black, pc)
box(-.95, 1.55, -5.2, 1.35, .75, 1.7, plastic, pc, .06)
for y in (1.75, 1.38): box(-.95, y, -4.32, .6, .06, .06, chrome, pc, .02)
# desk mat
box(-2.6, 2.172, -5.0, 3.5, .022, 1.25, mat("deskmat", 0x2a2d35, .95), pc, .008)
# monitor: aluminium slab, black glass, angled stand. The page draws on "display" (16:10).
alu = mat("aluminium", 0xc4c8ce, .34, 1.0); glass = mat("glass", 0x07080a, .08, .1)
box(-2.6, 3.55, -5.56, 3.06, 1.975, .11, alu, pc, .05)
box(-2.6, 3.55, -5.502, 3.02, 1.935, .012, glass, pc, .004)
def display(x, y, z, w, h):
    bm = bmesh.new(); uv = bm.loops.layers.uv.verify()
    cs = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    f = bm.faces.new([bm.verts.new((cx, 0, cy)) for cx, cy in cs])
    for l, t in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]): l[uv].uv = t
    o = finish("display", bm, mat("display", 0x1d3b66, .2, 0, 1.0), pc, smooth=False); o.location = P(x, y, z); return o
display(-2.6, 3.55, -5.492, 2.9, 1.8125)
ball_mesh(-2.6, 4.495, -5.494, .009, mat("lens", 0x1b2a44, .1, .6), pc, 2)
box(-2.6, 2.72, -5.73, .62, 1.06, .07, alu, pc, .03, (-.16, 0, 0))
box(-2.6, 2.2, -5.62, 1.02, .034, .68, alu, pc, .014)
box(-2.6, 3.0, -5.63, .5, .26, .08, alu, pc, .03)
# keyboard: thin aluminium tray, keys with the real widths of each row
kx, kz, unit = -2.78, -4.72, .112
box(kx, 2.2, kz, 1.74, .036, .7, alu, pc, .016)
cap = mat("keycap", 0xf1f2f4, .42)
rows = [[1.5] + [1] * 12 + [1.5], [1] * 13 + [2], [1.6] + [1] * 12 + [1.4], [1.9] + [1] * 11 + [2.1], [2.4] + [1] * 10 + [2.6], [1.25, 1.25, 1.25, 1.4, 5.2, 1.4, 1.25, 1, 1]]
for r, row in enumerate(rows):
    x = kx - sum(row) * unit / 2; d = .06 if r == 0 else .097
    z = kz - .285 + (0 if r == 0 else .086 + (r - 1) * .108) + (0 if r else .006)
    for w in row:
        box(x + w * unit / 2, 2.228, z, w * unit - .014, .024, d, cap, pc, .009); x += w * unit
# mouse on the mat, low and rounded
box(-1.42, 2.215, -4.72, .25, .066, .4, mat("mousetop", 0xf4f5f7, .16), pc, .03, sub=2)
box(-1.42, 2.19, -4.72, .235, .02, .385, alu, pc, .008)
# a pair of small speakers
for x in (-4.42, -.78):
    box(x, 2.45, -5.62, .3, .56, .3, plastic, pc, .08)
    cyl((x, 2.54, -5.475), (x, 2.54, -5.455), .085, rubber, pc); torus(x, 2.54, -5.455, .09, .009, alu, pc)
    cyl((x, 2.32, -5.475), (x, 2.32, -5.455), .045, rubber, pc)
cyl((-4.9, 2.16, -5.15), (-4.9, 2.24, -5.15), .24, black, pc)
tube([(-4.9, 2.2, -5.15), (-5.12, 3.25, -5.35), (-4.85, 3.95, -5.2), (-4.6, 3.88, -5.0)], .035, chrome, pc)
lathe(-4.55, 3.58, -4.92, [(.3, 0), (.27, .06), (.13, .27), (.055, .31)], mat("lampred", 0xc23a2a, .25, .4), pc)
ball_mesh(-4.55, 3.64, -4.92, .1, mat("bulb", 0xffd9a0, .4, 0, 8), pc)
lathe(-.45, 2.16, -4.9, [(.01, 0), (.17, 0), (.17, .42), (.145, .42), (.145, .06), (.01, .06)], white, pc)
# chair
chair = group("chair"); chair.parent = pc
for a in range(5):
    t = a / 5 * math.tau; tube([(-2.6, .42, -3.4), (-2.6 + math.cos(t) * .8, .18, -3.4 + math.sin(t) * .8)], .06, black, chair)
    ball_mesh(-2.6 + math.cos(t) * .8, .12, -3.4 + math.sin(t) * .8, .11, rubber, chair)
cyl((-2.6, .4, -3.4), (-2.6, 1.25, -3.4), .09, chrome, chair)
box(-2.6, 1.34, -3.4, 1.3, .24, 1.2, leather, chair, .1); box(-2.6, 2.35, -2.82, 1.2, 1.45, .22, leather, chair, .1, (.1, 0, 0))
tube([(-2.6, 1.3, -2.95), (-2.6, 1.6, -2.75)], .07, black, chair)

# ---- truco table with mate and thermos
truco = group("truco")
cyl((3.0, 1.58, 1.5), (3.0, 1.76, 1.5), 1.75, dark_wood, truco, seg=64, bevel=.05)
cyl((3.0, 1.762, 1.5), (3.0, 1.79, 1.5), 1.55, felt, truco, seg=64)
torus(3.0, 1.77, 1.5, 1.66, .08, leather, truco, "y")
lathe(3.0, 0, 1.5, [(.01, 0), (.85, 0), (.85, .1), (.28, .22), (.16, .5), (.2, 1.3), (.45, 1.58), (.01, 1.58)], dark_wood, truco)
def card(x, z, ang, pip):
    y = 1.81 + random.random() * .006
    box(x, y, z, .48, .012, .74, cream, truco, .004, (0, ang, 0))
    box(x, y + .008, z, .4, .002, .65, mat("cardframe", 0xe7d6b0, .7), truco, 0, (0, ang, 0))
    cyl((x, y + .009, z), (x, y + .013, z), .11, mat(f"pip{pip:06x}", pip, .5), truco)
card(2.45, 2.2, -.35, 0xb8342b); card(2.98, 2.34, 0, 0x2b5f9e); card(3.52, 2.2, .35, 0xc8931f); card(2.7, 1.2, .6, 0x2f7a46); card(3.1, 1.05, -.4, 0xb8342b)
gourd = mat("gourd", 0x5b3118, .35)
lathe(3.95, 1.79, 1.25, [(.01, 0), (.15, .01), (.26, .14), (.27, .27), (.2, .4), (.215, .47), (.18, .47), (.165, .4), (.01, .38)], gourd, truco)
torus(3.95, 2.255, 1.25, .2, .025, chrome, truco, "y")
cyl((3.95, 2.17, 1.25), (3.95, 2.21, 1.25), .17, mat("yerba", 0x6f8a32, 1), truco)
tube([(3.95, 2.0, 1.25), (4.03, 2.35, 1.22), (4.13, 2.6, 1.16), (4.3, 2.66, 1.08)], .022, chrome, truco)
thermos = mat("thermos", 0x23507a, .22, .75)
lathe(3.85, 1.79, .45, [(.01, 0), (.22, 0), (.23, .04), (.23, .85), (.16, .98), (.15, 1.02)], thermos, truco)
lathe(3.85, 1.79, .45, [(.165, 1.0), (.17, 1.04), (.16, 1.2), (.01, 1.22)], chrome, truco)
tube([(4.06, 2.65, .45), (4.3, 2.55, .45), (4.3, 2.2, .45), (4.07, 2.05, .45)], .04, black, truco)

# ---- motorbike
moto = group("moto")
def wheel(x):
    before = set(col.objects)
    torus(x, .9, 3.0, .7, .2, rubber, moto); torus(x, .9, 3.0, .52, .045, chrome, moto)
    cyl((x, .9, 2.82), (x, .9, 3.18), .12, steel, moto)
    for k in range(14):
        a = k / 14 * math.tau
        cyl((x, .9, 3.0 + (.1 if k % 2 else -.1)), (x + math.cos(a) * .5, .9 + math.sin(a) * .5, 3.0), .012, chrome, moto, seg=8, bevel=0)
    hub = group("wheel_front" if x > -4 else "wheel_rear", x, .9, 3.0)
    for o in set(col.objects) - before - {hub}: o.parent = hub; o.location = o.location - hub.location
    hub.parent = moto
wheel(-6.0); wheel(-2.6)
for s in (-.22, .22):
    tube([(-6.0, .9, 3 + s), (-5.0, 1.0, 3 + s), (-4.4, 1.55, 3 + s)], .06, black, moto)
    tube([(-2.6, .9, 3 + s), (-2.95, 1.75, 3 + s), (-3.25, 2.4, 3 + s)], .055, chrome, moto)
tube([(-5.6, 1.75, 3), (-4.7, 1.7, 3), (-3.9, 1.9, 3), (-3.3, 2.2, 3)], .08, black, moto)
tube([(-3.3, 2.2, 3), (-3.7, 1.1, 3), (-4.6, .8, 3), (-5.0, 1.0, 3)], .065, black, moto)
box(-4.3, 1.2, 3.0, .95, .75, .5, steel, moto, .12)
for k in range(6): box(-4.2, 1.42 + k * .085, 3.0, .68, .03, .66, chrome, moto, .01, (0, 0, -.25))
cyl((-4.55, 1.05, 2.68), (-4.55, 1.05, 3.32), .3, chrome, moto, bevel=.04)
o = box(-3.95, 2.08, 3.0, 1.35, .62, .74, red, moto, 0, (0, 0, .08), sub=3)
box(-5.0, 1.98, 3.0, 1.4, .2, .5, leather, moto, .09)
o = box(-5.95, 1.95, 3.0, .85, .3, .46, red, moto, 0, (0, 0, .18), sub=2)
box(-6.4, 1.86, 3.0, .08, .14, .26, mat("tail", 0xff2a2a, .3, 0, 3), moto, .02)
box(-5.0, 1.55, 3.0, .75, .45, .44, black, moto, .1)
tube([(-4.2, 1.0, 3.3), (-4.6, .62, 3.38), (-5.6, .66, 3.4), (-6.5, .82, 3.4)], .09, chrome, moto)
cyl((-5.7, .665, 3.4), (-6.65, .84, 3.4), .15, chrome, moto)
tube([(-3.25, 2.4, 2.35), (-3.35, 2.62, 2.6), (-3.22, 2.5, 3.0), (-3.35, 2.62, 3.4), (-3.25, 2.4, 3.65)], .045, chrome, moto)
for z in (2.35, 3.65): cyl((-3.24, 2.38, z - .12), (-3.24, 2.38, z + .12), .07, rubber, moto)
ball_mesh(-3.0, 2.2, 3.0, .3, chrome, moto, 3, (.8, 1, 1)); ball_mesh(-2.83, 2.2, 3.0, .22, mat("headlight", 0xfff3c4, .2, 0, 4), moto, 3, (.5, 1, 1))
torus(-2.6, .9, 3.0, .98, .05, red, moto) if False else None
tube([(-3.35, 1.6, 3), (-2.85, 1.95, 3), (-2.2, 1.8, 3)], .1, red, moto)
tube([(-4.7, .8, 2.75), (-4.85, .05, 2.4)], .04, black, moto)

# ---- tv with cabinet
tv = group("tv")
box(-6.65, .72, -1.7, 1.45, 1.2, 3.1, dark_wood, tv, .06)
for z in (-3.0, -.4):
    for x in (-7.2, -6.1): cyl((x, 0, z), (x, .14, z), .06, black, tv)
for z in (-2.45, -.95):
    box(-5.9, .72, z, .04, .9, 1.4, top, tv, .02); ball_mesh(-5.85, .72, z + (.5 if z < -1.7 else -.5), .05, chrome, tv)
box(-6.75, 2.45, -1.7, 1.15, 2.05, 2.75, mat("tvshell", 0x2b2f3a, .35, .3), tv, .22)
box(-6.15, 2.52, -1.85, .05, 1.55, 2.0, mat("tvscreen", 0x2a1c58, .15, 0, 1.0), tv, .08)
for i, c in enumerate((0x3fbf72, 0x3f7bff, 0xe0504a, 0xe8b23a)):
    box(-6.11, 2.48, -2.6 + i * .5, .02, .95, .4, mat(f"slot{i}", c, .3, 0, 1.3), tv, .05)
    ball_mesh(-6.08, 2.7, -2.6 + i * .5, .11, cream, tv); box(-6.09, 2.35, -2.6 + i * .5, .03, .3, .24, cream, tv, .06)
for y in (3.0, 2.6): cyl((-6.18, y, -.55), (-6.08, y, -.55), .09, chrome, tv)
for dz in (-.8, .8): tube([(-6.7, 3.45, -1.7), (-6.7, 4.2, -1.7 + dz)], .018, chrome, tv)
box(-5.75, 1.38, -2.3, .5, .1, .85, plastic, tv, .05); box(-5.75, 1.38, -1.1, .5, .1, .7, white, tv, .05)

# ---- volleyball
ball = group("volley", 5.6, .72, -2.6)
def ball_part(o): o.parent = ball; o.location = (0, 0, 0); return o
ball_part(ball_mesh(0, 0, 0, .7, mat("leatherwhite", 0xf2efe6, .45), None, 5))
for i, axis in enumerate(("x", "y", "z")):
    for off in (-.24, .24):
        o = torus(0, 0, 0, math.sqrt(.7 ** 2 - off ** 2), .016, mat("seam_y" if i % 2 else "seam_b", 0xf2c230 if i % 2 else 0x2557a7, .5), ball, axis)
        o.location = Vector((off if axis == "x" else 0, off if axis == "z" else 0, off if axis == "y" else 0))

# ---- pendant lamps
for x, z in ((3.0, 1.5), (-2.6, -2.0)):
    cyl((x, 7.6, z), (x, 5.9, z), .018, black, room)
    lathe(x, 5.45, z, [(.62, 0), (.58, .1), (.3, .36), (.08, .46)], mat("shade", 0x1f4b45, .25, .6), room)
    ball_mesh(x, 5.52, z, .17, mat("bulb", 0xffd9a0, .4, 0, 8), room)

bpy.ops.export_scene.gltf(filepath=str(HERE.parent / "src/assets/models/garage.glb"), export_format="GLB", export_apply=True, export_yup=True, export_image_format="JPEG", export_image_quality=82)
print("EXPORTED", (HERE.parent / "src/assets/models/garage.glb").stat().st_size)
