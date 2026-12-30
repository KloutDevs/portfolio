"""Models for the games, exports games.glb. Run: blender -b -P model/games.py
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

def noise(n, cells):
    g = rng.random((cells + 1, cells + 1)); x = np.linspace(0, cells, n, endpoint=False)
    i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f)
    a = g[np.ix_(i, i)]; b = g[np.ix_(i, i + 1)]; c = g[np.ix_(i + 1, i)]; d = g[np.ix_(i + 1, i + 1)]
    return (a * (1 - f) + b * f) * (1 - f[:, None]) + (c * (1 - f) + d * f) * f[:, None]

def rgbv(h): return np.array([((h >> s) & 255) / 255 for s in (16, 8, 0)])

def planks(name, base, rows=8, n=1024):
    y, x = np.mgrid[0:n, 0:n]; row = (y * rows // n)
    tone = rng.uniform(.82, 1.14, rows)[row]
    grain = noise(n, 6) * .12 + np.sin((y + noise(n, 9) * 90) * .22) * .035 + noise(n, 200) * .08
    img = rgbv(base)[None, None, :] * (tone * (.86 + grain))[..., None]
    img[(y % (n // rows)) < 3] *= .45
    off = rng.integers(0, n, rows)[row]; img[((x + off) % (n // 2)) < 3] *= .5
    return image(name, img)

def bricks(name, n=1024):
    y, x = np.mgrid[0:n, 0:n]; bh, bw = 64, 160
    row = y // bh; xx = (x + (row % 2) * bw // 2) % n; colm = xx // bw
    tone = rng.uniform(.8, 1.15, (n // bh + 1, n // bw + 2))[row, colm]
    img = rgbv(0x6b4a44)[None, None, :] * (tone * (.85 + noise(n, 64) * .3))[..., None]
    mortar = ((y % bh) < 6) | ((xx % bw) < 6)
    img[mortar] = rgbv(0x8d8078) * .72
    return image(name, img)

def soil(name, n=1024):
    base = rgbv(0x9c3d1e)[None, None, :] * (.72 + noise(n, 12) * .4 + noise(n, 180) * .2)[..., None]
    g = np.clip((noise(n, 7) - .52) * 6, 0, 1)[..., None]
    grass = rgbv(0x2f5d2c)[None, None, :] * (.7 + noise(n, 140) * .6)[..., None]
    return image(name, base * (1 - g) + grass * g)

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

def cube_uv(bm, scale=.25):
    uv = bm.loops.layers.uv.verify(); bm.normal_update()
    for f in bm.faces:
        a = max(range(3), key=lambda i: abs(f.normal[i]))
        i, j = [k for k in range(3) if k != a]
        for l in f.loops: l[uv].uv = (l.vert.co[i] * scale, l.vert.co[j] * scale)

def box(x, y, z, w, h, d, m, parent=None, bevel=.04, rot=(0, 0, 0), sub=0, uv=.25):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    cube_uv(bm, uv)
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


skin = mat("skin", 0xc98e68, .6); hair = mat("hair", 0x2a1a12, .7); eye = mat("eye", 0x141414, .3)
jersey = mat("jersey", 0x75aadb, .7); shorts = mat("shorts", 0x1b2440, .8); shoe = mat("shoe", 0xf4f1ea, .5)

def pivot(name, x, y, z, parent):
    e = group(name, x, y, z); e.parent = parent; return e

# ---- volleyball player, faces +x, feet at y 0
player = group("player")
body = pivot("body", 0, 0, 0, player)
box(0, 1.38, 0, .46, .72, .74, jersey, body, .2)
box(0, 1.0, 0, .44, .26, .68, shorts, body, .1)
cyl((0, 1.68, 0), (0, 1.86, 0), .11, skin, body)
ball_mesh(.02, 2.08, 0, .31, skin, body, 4, (.95, 1.05, .95))
ball_mesh(-.04, 2.2, 0, .32, hair, body, 4, (1, .72, 1.02))
for z in (-.11, .11): ball_mesh(.3, 2.1, z, .035, eye, body, 2)
box(.31, 1.97, 0, .02, .025, .12, eye, body, .008)
torus(0, 2.2, 0, .3, .03, mat("band", 0xf2c230, .6), body, "y")
for side, z in (("r", .46), ("l", -.46)):
    arm = pivot("arm_" + side, 0, 1.62, z, body)
    cyl((0, 0, 0), (0, -.3, 0), .115, jersey, arm); cyl((0, -.28, 0), (0, -.72, 0), .085, skin, arm)
    ball_mesh(0, -.79, 0, .11, skin, arm, 3)
for side, z in (("r", .18), ("l", -.18)):
    leg = pivot("leg_" + side, 0, .98, z, body)
    cyl((0, 0, 0), (0, -.42, 0), .15, shorts, leg); cyl((0, -.4, 0), (0, -.88, 0), .1, skin, leg)
    box(0, -.57, 0, .24, .14, .24, white, leg, .05)
    box(.08, -.9, 0, .46, .16, .26, shoe, leg, .07)

# ---- beach court, 18 x 9, net across x = 0, top at y 2.8
court = group("court")
sand = mat("sand", 0xd9b37a, 1); line = mat("line", 0x1f5f99, .7); post = mat("post", 0xc23a2a, .4, .2)
box(0, -.3, 0, 60, .6, 40, sand, court, 0)
for z in (-4.5, 4.5): box(0, .02, z, 18.2, .04, .14, line, court, 0)
for x in (-9, 0, 9): box(x, .02, 0, .14, .04, 9, line, court, 0)
for z in (-4.9, 4.9):
    cyl((0, 0, z), (0, 3.05, z), .12, post, court); ball_mesh(0, 3.1, z, .16, chrome, court)
tape = mat("tape", 0xf7f4ea, .6); cord = mat("cord", 0x22252c, .8)
box(0, 2.74, 0, .08, .14, 9.8, tape, court, .02); box(0, 1.62, 0, .05, .08, 9.8, tape, court, .01)
for k in range(46): cyl((0, 1.62, -4.7 + k * .209), (0, 2.7, -4.7 + k * .209), .009, cord, court, seg=6, bevel=0)
for k in range(5): cyl((0, 1.8 + k * .2, -4.85), (0, 1.8 + k * .2, 4.85), .009, cord, court, seg=6, bevel=0)

# ---- palm, used by both games
palm = group("palm")
leaf = mat("leaf", 0x2c7a3d, .7); trunk = mat("trunk", 0x6a4428, .85)
tube([(0, 0, 0), (.2, 2.4, 0), (.65, 4.4, 0)], .17, trunk, palm)
def frond(a, length, droop):
    bm = bmesh.new(); ex, ez = math.cos(a), math.sin(a); rows = []; n = 14
    for i in range(n + 1):
        t = i / n; w = .55 * math.sin(math.pi * min(.96, t * .9 + .06)) * (1 if i % 2 else .62)
        cx, cy, cz = .65 + ex * length * t, 4.4 + 1.1 * t - droop * t * t, ez * length * t
        rows.append([bm.verts.new(P(cx - ez * w, cy - w * .35, cz + ex * w)), bm.verts.new(P(cx, cy, cz)), bm.verts.new(P(cx + ez * w, cy - w * .35, cz - ex * w))])
    for i in range(n):
        for j in range(2): bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    finish("frond", bm, leaf, palm, smooth=False)
for k in range(9): frond(k / 9 * math.tau, 2.5 + (k % 3) * .25, 2.0 + (k % 2) * .7)
for dx, dz in ((.2, .15), (-.15, -.1), (.05, -.22)): ball_mesh(.65 + dx, 4.2, dz, .2, trunk, palm, 3)

def interp(x, keys):
    if x <= keys[0][0]: return keys[0][1:]
    for (x0, *a), (x1, *b) in zip(keys, keys[1:]):
        if x <= x1:
            t = (x - x0) / (x1 - x0); return [u + (v - u) * t for u, v in zip(a, b)]
    return keys[-1][1:]

def loft(name, xs, ring, mats, pick, parent):
    """ring(x) gives the +z half of a section as (z, y) from bottom to top; it is mirrored and closed."""
    bm = bmesh.new(); rings = []
    for x in xs:
        half = ring(x); loop = half + [(-z, y) for z, y in half[-2::-1]]
        rings.append([bm.verts.new(P(x, y, z)) for z, y in loop])
    n = len(rings[0])
    for i in range(len(xs) - 1):
        for j in range(n):
            f = bm.faces.new((rings[i][j], rings[i + 1][j], rings[i + 1][(j + 1) % n], rings[i][(j + 1) % n]))
            f.material_index = pick((xs[i] + xs[i + 1]) / 2, j, n)
    for end in (rings[0], rings[-1]): bm.faces.new(end)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = finish(name, bm, mats[0], parent)
    for m in mats[1:]: o.data.materials.append(m)
    o.data.set_sharp_from_angle(angle=math.radians(35))
    return o

trim = mat("trim", 0x121317, .55, .1)
# ---- first person cockpit, coordinates relative to the rider's eyes (looking towards -z)
cockpit = group("cockpit")
red_paint = mat("tankpaint", 0x9e0f19, .2, .5); stripe = mat("stripe", 0xeae6dc, .2, .3); alu = mat("alu", 0xaab0b8, .3, 1.0)
gold = mat("gold", 0xc99a3c, .28, 1.0); anod = mat("anod", 0x1c1e24, .34, .8); carbon = mat("carbon", 0x15161a, .3, .5)
leather = mat("glove", 0x1b1b1f, .5); armor = mat("armor", 0x0d0d10, .28, .4); accent = mat("accent", 0xb3141c, .42)
jacket = mat("jacket", 0x202c2b, .72); screen = mat("windscreen", 0x6d8495, .03, .6); mirror = mat("mirror", 0x9fc4dd, .03, 1.0)

def active(o):
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o

def melt(parts, voxel, keep, m, parent, noise_strength=0.0):
    """Joins rough capsules into one soft surface: hands and sleeves stop looking like separate pipes."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join(); o = bpy.context.view_layer.objects.active
    active(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    md = o.modifiers.new("remesh", "REMESH"); md.mode = "VOXEL"; md.voxel_size = voxel; md.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier="remesh")
    if noise_strength:
        tex = bpy.data.textures.new("folds", "CLOUDS"); tex.noise_scale = .085
        md = o.modifiers.new("folds", "DISPLACE"); md.texture = tex; md.strength = noise_strength; md.mid_level = .5; bpy.ops.object.modifier_apply(modifier="folds")
    md = o.modifiers.new("smooth", "SMOOTH"); md.iterations = 4; md.factor = .5; bpy.ops.object.modifier_apply(modifier="smooth")
    md = o.modifiers.new("decimate", "DECIMATE"); md.ratio = keep; bpy.ops.object.modifier_apply(modifier="decimate")
    bm = bmesh.new(); bm.from_mesh(o.data); cube_uv(bm, 6); bm.to_mesh(o.data); bm.free()
    o.data.materials.clear(); o.data.materials.append(m)
    for f in o.data.polygons: f.use_smooth = True; f.material_index = 0
    o.parent = parent
    return o

bars = group("bars", 0, -.66, -1.22); bars.parent = cockpit
def onbar(o):
    o.parent = bars; o.location = o.location - bars.location; return o

# tank: glossy shell with a centre stripe, chrome filler cap and seams
def tank_ring(x):
    w, top = interp(x, [(0, .09, -.9), (.16, .23, -.8), (.42, .34, -.735), (.72, .3, -.79), (.95, .16, -.9)])
    return [(w * .72, top - .34), (w, top - .19), (w * .94, top - .085), (w * .68, top - .022), (w * .2, top + .004), (0, top + .006)]
o = loft("tank", [.95 * i / 40 for i in range(41)], tank_ring, [red_paint, stripe], lambda x, j, n: 1 if j in (4, n - 6) else 0, cockpit)
o.rotation_euler = (0, 0, math.pi / 2); o.location = P(0, -.02, -.55)
cyl((0, -.765, -1.02), (0, -.742, -1.02), .085, alu, cockpit, seg=40); cyl((0, -.742, -1.02), (0, -.73, -1.02), .062, anod, cockpit, seg=40)
for k in range(6):
    a = k / 6 * math.tau; cyl((math.cos(a) * .072, -.744, -1.02 + math.sin(a) * .072), (math.cos(a) * .072, -.736, -1.02 + math.sin(a) * .072), .007, anod, cockpit, seg=8, bevel=0)

# triple clamp, fork tubes, steering nut and key
onbar(box(0, -.69, -1.25, .5, .05, .15, alu, None, .022))
for sx in (-1, 1):
    onbar(cyl((sx * .19, -.715, -1.25), (sx * .19, -.645, -1.25), .052, gold, seg=32)); onbar(cyl((sx * .19, -.645, -1.25), (sx * .19, -.632, -1.25), .03, anod, seg=6))
    tube([(sx * .19, -.72, -1.25), (sx * .2, -1.1, -1.45), (sx * .2, -1.6, -1.7)], .04, gold, cockpit)
onbar(cyl((0, -.67, -1.25), (0, -.635, -1.25), .036, anod, seg=8)); onbar(cyl((0, -.67, -1.17), (0, -.648, -1.17), .022, alu, seg=20)); onbar(box(0, -.628, -1.165, .012, .04, .03, anod, None, .004))

# dashboard housing (the screen itself is painted by the game) and windscreen
box(0, -.505, -1.4, .5, .25, .07, carbon, cockpit, .035, (-.3, 0, 0))
for sx in (-1, 1): tube([(sx * .2, -.6, -1.38), (sx * .2, -.68, -1.3)], .016, anod, cockpit)
def visor(x):
    w, lift = interp(x, [(0, .36, 0), (.1, .29, .07), (.2, .16, .125)])
    return [(w, -.5 + lift * .2), (w * .9, -.45 + lift * .55), (w * .66, -.43 + lift * .8), (w * .34, -.415 + lift), (0, -.41 + lift)]
bm = bmesh.new(); rows = []
for i in range(9):
    x = .2 * i / 8; half = visor(x); line = half + [(-z, y) for z, y in half[-2::-1]]
    rows.append([bm.verts.new(P(z, y, -1.5 - x * .2 + z * z * .5)) for z, y in line])
for i in range(8):
    for j in range(len(rows[0]) - 1): bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
finish("visor", bm, screen, cockpit)
tube([(-.36, -.5, -1.43), (-.2, -.42, -1.48), (0, -.4, -1.5), (.2, -.42, -1.48), (.36, -.5, -1.43)], .012, carbon, cockpit)
# fairing shoulders beside the dash
for sx in (-1, 1):
    ball_mesh(sx * .33, -.66, -1.5, .15, red_paint, cockpit, 5, (1.05, .72, 1.3))
    box(sx * .33, -.575, -1.42, .1, .02, .14, carbon, cockpit, .008)

for sx in (-1, 1):
    # bar, grip, switch block, reservoir, lever
    onbar(tube([(sx * .19, -.665, -1.25), (sx * .34, -.61, -1.23), (sx * .52, -.565, -1.175), (sx * .82, -.565, -1.115)], .024, anod))
    onbar(cyl((sx * .56, -.565, -1.168), (sx * .8, -.565, -1.12), .046, rubber, seg=40))
    for k in range(5): onbar(torus(sx * (.585 + k * .045), -.565, -1.163 + k * .0089, .046, .0035, black, None, "x", 32))
    onbar(cyl((sx * .8, -.565, -1.12), (sx * .835, -.565, -1.113), .036, alu, seg=32))
    onbar(box(sx * .5, -.565, -1.185, .085, .095, .095, carbon, None, .028))
    onbar(ball_mesh(sx * .5, -.512, -1.17, .019, accent if sx > 0 else alu, None, 3, (1, .6, 1)))
    onbar(cyl((sx * .42, -.54, -1.225), (sx * .42, -.49, -1.225), .042, anod, seg=24)); onbar(cyl((sx * .42, -.49, -1.225), (sx * .42, -.478, -1.225), .046, alu, seg=24))
    onbar(tube([(sx * .47, -.53, -1.23), (sx * .56, -.525, -1.3), (sx * .68, -.53, -1.29), (sx * .79, -.545, -1.245)], .012, alu))
    onbar(ball_mesh(sx * .79, -.545, -1.245, .019, alu, None, 3))
    onbar(tube([(sx * .42, -.57, -1.24), (sx * .26, -.64, -1.34), (sx * .1, -.76, -1.42)], .01, black))
    # mirror
    onbar(tube([(sx * .55, -.53, -1.215), (sx * .7, -.4, -1.3), (sx * .86, -.28, -1.34)], .013, anod))
    onbar(ball_mesh(sx * .93, -.25, -1.36, .075, carbon, None, 4, (1.6, .92, .55)))
    onbar(ball_mesh(sx * .93, -.25, -1.322, .062, mirror, None, 4, (1.65, .9, .18)))

    # glove: palm, four curled fingers and thumb melted together
    parts = [ball_mesh(sx * .675, -.522, -1.09, .066, leather, None, 4, (1.55, .8, 1.1)), ball_mesh(sx * .7, -.548, -1.045, .058, leather, None, 4, (1.2, .9, 1.2))]
    for k in range(4):
        fx = sx * (.6 + k * .045); short = .012 if k == 3 else 0
        parts.append(tube([(fx, -.528, -1.075), (fx, -.488, -1.13 + short), (fx, -.515, -1.19 + short), (fx, -.578, -1.2 + short)], .0215 - k * .0008, leather))
    parts.append(tube([(sx * .665, -.565, -1.055), (sx * .59, -.612, -1.11), (sx * .565, -.6, -1.165)], .027, leather))
    parts.append(tube([(sx * .7, -.55, -1.055), (sx * .73, -.615, -.975)], .058, leather))
    onbar(melt(parts, .0075, .22, leather, None))
    for k in range(4):
        fx = sx * (.6 + k * .045)
        onbar(ball_mesh(fx, -.473, -1.124, .02, armor, None, 3, (.95, .55, 1.25)))
        onbar(tube([(fx, -.492, -1.165), (fx, -.503, -1.19)], .013, armor))
    onbar(tube([(sx * .6, -.49, -1.075), (sx * .67, -.476, -1.068), (sx * .74, -.49, -1.078)], .009, accent))
    # cuff with strap, then the sleeve
    onbar(tube([(sx * .722, -.6, -1.0), (sx * .752, -.665, -.915)], .074, armor))
    onbar(tube([(sx * .73, -.615, -.978), (sx * .737, -.63, -.96)], .08, accent))
    parts = [tube([(sx * .748, -.655, -.93), (sx * .8, -.79, -.75)], .08, jacket), tube([(sx * .79, -.77, -.78), (sx * .85, -.99, -.55)], .105, jacket), ball_mesh(sx * .85, -1.02, -.52, .14, jacket, None, 4), tube([(sx * .85, -1.0, -.53), (sx * .72, -1.2, -.3)], .12, jacket)]
    onbar(melt(parts, .014, .28, jacket, None, .02))

# ---- vehicles, all face +x. Bodies are lofted cross-sections, wheel arches come from the floor line.
paint = mat("carpaint", 0xd9a12b, .22, .45); glass = mat("glass", 0x141d28, .04, .7)
lens = mat("carlight", 0xfff3c4, .1, 0, 2.2); tail = mat("cartail", 0xd81818, .25, 0, 1.6)
amber = mat("amber", 0xff9a1a, .25, 0, 1.0); plate = mat("plate", 0xe9ecef, .5); cargo = mat("cargo", 0xdedbd2, .5, .15)

def vehicle(name, length, width, floor, belt_keys, roof_keys, roof_span, pillars, wheel_x, r):
    root = group(name); half = length / 2; n = int(length / .09)
    xs = [-half + length * i / n for i in range(n + 1)]
    def body(x):
        top, w = interp(x, belt_keys); w *= width / 2
        yb = floor + max(0, abs(x) - half + .35) * .55
        for wx in wheel_x:
            arch = r + .07
            if abs(x - wx) < arch: yb = max(yb, r + math.sqrt(arch ** 2 - (x - wx) ** 2))
        h = top - yb
        return [(w * .8, yb), (w * .97, yb + h * .14), (w, yb + h * .55), (w * .965, top - h * .2), (w * .9, top - .03), (w * .66, top + .015), (0, top + .035)]
    loft(name + "_body", xs, body, [paint, trim], lambda x, j, total: 1 if j in (0, total - 1, total - 2) else 0, root)
    r0, r1 = roof_keys[0][0], roof_keys[-1][0]; m = int((r1 - r0) / .07)
    cx = [r0 + (r1 - r0) * i / m for i in range(m + 1)]
    def cabin(x):
        top = interp(x, roof_keys)[0]; base, w = interp(x, belt_keys); w *= width / 2; base -= .02; top = max(top, base + .02); h = top - base
        return [(w * .9, base), (w * .83, base + h * .45), (w * .74, base + h * .9), (w * .64, top), (w * .36, top + .03), (0, top + .04)]
    def pick(x, j, total):
        side = j in (0, 1) or j in (total - 2, total - 3); edge = j in (2, total - 4)
        if side: return 0 if any(abs(x - px) < .06 for px in pillars) else 1
        if edge: return 0
        return 0 if roof_span[0] < x < roof_span[1] else 1
    loft(name + "_cabin", cx, cabin, [paint, glass], pick, root)
    for wx in wheel_x:
        box(wx, r + .04, 0, r * 1.7, r * 1.1, width - .62, trim, root, .05)
    nose, rear = half, -half; ny = interp(half - .1, belt_keys)[0]; ry = interp(-half + .1, belt_keys)[0]; w = width / 2
    box(nose - .02, floor + .2, 0, .1, .2, width * .9, trim, root, .05); box(rear + .02, floor + .22, 0, .1, .22, width * .9, trim, root, .05)
    box(nose - .02, ny - .16, 0, .05, .14, width * .34, trim, root, .02)
    for k in range(3): box(nose + .01, ny - .2 + k * .045, 0, .012, .012, width * .3, chrome, root, 0)
    for z in (-w * .56, w * .56):
        box(nose - .012, ny - .13, z, .06, .12, .3, lens, root, .04)
        box(rear + .004, ry - .15, z * 1.04, .06, .16, .26, tail, root, .03); box(rear + .004, ry - .27, z * 1.04, .06, .05, .2, amber, root, .02)
    box(rear + .0, ry - .2, 0, .02, .14, .4, plate, root, .01)
    for k in range(5): box(rear - .012, ry - .2, -.14 + k * .07, .004, .075, .035, trim, root, 0)
    mx = roof_span[1] + .42
    for z in (-w - .1, w + .1):
        my = interp(mx, belt_keys)[0] + .12
        box(mx, my, z, .12, .12, .2, paint, root, .05); box(mx - .062, my, z, .01, .09, .16, mat("mirrorglass", 0x8fb0c8, .05, 1.0), root, .005)
        cyl((mx + .02, my - .05, z), (mx + .08, my - .1, z - .13 * (1 if z > 0 else -1)), .025, trim, root, seg=8)
    for z in (-w - .004, w + .004):
        for x in pillars: box(x, floor + (ny - floor) * .55, z * .992, .012, (ny - floor) * .72, .012, trim, root, 0)
        for x in pillars[:2]: box(x + .28, ny - .13, z, .17, .035, .02, chrome, root, .008)
    return root

vehicle("car", 4.4, 1.82, .3,
    [(-2.2, .86, .84), (-2.0, 1.0, .94), (-1.3, 1.06, 1.0), (.9, .98, 1.0), (1.7, .88, .96), (2.2, .72, .84)],
    [(-1.55, 1.06), (-.85, 1.46), (-.25, 1.52), (.3, 1.47), (1.15, .99)], (-.85, .3), [-.3, .5, -1.05], (-1.35, 1.38), .34)
vehicle("suv", 4.3, 1.92, .42,
    [(-2.15, 1.14, .9), (-1.9, 1.2, .99), (.8, 1.14, 1.0), (1.7, 1.05, .96), (2.15, .9, .86)],
    [(-2.1, 1.22), (-1.95, 1.78), (-1.2, 1.88), (.35, 1.82), (1.1, 1.15)], (-1.95, .35), [-.55, .35, -1.45], (-1.35, 1.35), .4)
pickup = vehicle("pickup", 5.1, 1.92, .44,
    [(-2.55, 1.12, .95), (-.55, 1.12, .99), (1.4, 1.16, 1.0), (2.1, 1.08, .97), (2.55, .9, .86)],
    [(-.45, 1.14), (-.35, 1.78), (.35, 1.84), (.8, 1.78), (1.45, 1.17)], (-.35, .8), [.15, 1.0, -.3], (-1.6, 1.7), .42)
box(-1.5, 1.135, 0, 1.9, .03, 1.62, trim, pickup, .01)
for z in (-.87, .87): box(-1.5, 1.2, z, 2.0, .12, .12, paint, pickup, .04)
box(-2.48, 1.2, 0, .12, .12, 1.78, paint, pickup, .04)
for z in (-.75, .75): tube([(-.55, 1.15, z), (-.75, 1.62, z), (-.8, 1.62, z * .5)], .035, chrome, pickup)

truck = group("truck")
def cab(x):
    top, w = interp(x, [(1.3, 2.75, 1.0), (2.45, 2.7, 1.0), (2.75, 2.3, .97), (2.9, 1.7, .92)])
    yb = .72 if x < 2.55 else .82
    return [(w * .9, yb), (w, yb + .2), (w, 1.65), (w * .97, max(1.7, top - .55)), (w * .9, top - .06), (w * .6, top + .03), (0, top + .05)]
loft("truck_cab", [1.3 + 1.6 * i / 24 for i in range(25)], cab, [paint, glass, trim],
    lambda x, j, total: 1 if (x > 2.45 and 2 <= j <= total - 4) or (1.95 < x < 2.5 and j in (2, total - 4)) else (2 if j in (0, total - 1, total - 2) else 0), truck)
box(-1.0, 2.05, 0, 4.3, 2.2, 2.14, cargo, truck, .06)
for k in range(17):
    for z in (-1.08, 1.08): box(-3.0 + k * .25, 2.05, z, .05, 2.06, .02, cargo, truck, .006)
for z in (-1.06, 1.06): box(-3.14, 2.05, z, .05, 2.2, .05, chrome, truck, .01)
for z in (-.54, 0, .54): box(-3.165, 2.05, z, .012, 2.05, .02, trim, truck, 0)
for z in (-.3, .3): cyl((-3.19, 1.1, z), (-3.19, 3.0, z), .018, chrome, truck, seg=8)
box(-.3, .82, 0, 5.9, .2, 1.2, trim, truck, .04)
for x in (-2.25, -1.25, 2.15): cyl((x, .5, -.9), (x, .5, .9), .08, trim, truck, seg=8)
box(2.9, .72, 0, .18, .32, 2.05, trim, truck, .07); box(-3.2, .62, 0, .1, .14, 1.9, chrome, truck, .03)
for z in (-.68, .68):
    box(2.93, .98, z, .06, .16, .32, lens, truck, .04); box(-3.17, .92, z, .06, .16, .34, tail, truck, .03); box(-3.17, .92, z * 1.38, .06, .16, .1, amber, truck, .02)
    box(-2.82, .5, z * 1.36, .04, .56, .5, trim, truck, .02)
for z in (-1.2, 1.2): box(2.55, 2.0, z, .1, .5, .2, trim, truck, .04); tube([(2.35, 2.3, z * .85), (2.55, 2.28, z)], .025, trim, truck)
box(-3.17, 1.25, 0, .02, .18, .5, plate, truck, .01)

# ---- wheel, radius 1, outer face towards +z; the game copies and spins it under every vehicle
wheel = group("wheel")
tyre = mat("tyre", 0x141416, .9); tread = mat("tread", 0x26262a, .95); rim = mat("rim", 0xc4c9d1, .25, 1.0); dish = mat("dish", 0x2a2d33, .5, .7); disc = mat("disc", 0x6f747c, .4, .9)
def spun(profile, m, seg):
    o = lathe(0, 0, 0, profile, m, wheel, seg); o.rotation_euler = (math.pi / 2, 0, 0); return o
spun([(.66, -.28), (.8, -.335), (.93, -.31), (.985, -.22), (1.0, -.1), (1.0, .1), (.985, .22), (.93, .31), (.8, .335), (.66, .28)], tyre, 36)
for k in range(30):
    a = k / 30 * math.tau
    for dz in (-.12, .12): box(math.cos(a) * .992, math.sin(a) * .992, dz, .035, .075, .17, tread, wheel, 0, (0, 0, a))
spun([(.6, .2), (.665, .29), (.7, .3), (.66, .33), (.59, .28), (.56, .14)], rim, 36)
spun([(.57, .14), (.5, .02), (.01, .02)], dish, 24)
spun([(.44, .05), (.2, .06)], disc, 24)
for k in range(5):
    a = k / 5 * math.tau
    for off in (-.11, .11): cyl((math.cos(a + off) * .14, math.sin(a + off) * .14, .24), (math.cos(a + off * .55) * .6, math.sin(a + off * .55) * .6, .28), .038, rim, wheel, r2=.03, seg=6, bevel=0)
    b = a + math.tau / 10; cyl((math.cos(b) * .13, math.sin(b) * .13, .24), (math.cos(b) * .13, math.sin(b) * .13, .29), .028, dish, wheel, seg=6, bevel=0)
box(.36, .2, .13, .2, .11, .09, mat("caliper", 0xc0151c, .35, .2), wheel, .02, (0, 0, .5))
spun([(.19, .2), (.17, .29), (.08, .32), (.01, .32)], rim, 20)

# ---- mate (pickup)
mate = group("mate")
lathe(0, 0, 0, [(.01, 0), (.2, .02), (.36, .2), (.37, .38), (.27, .56), (.3, .66), (.25, .66), (.23, .56), (.01, .54)], mat("gourd", 0x8a4a22, .3), mate)
torus(0, .65, 0, .28, .035, chrome, mate, "y")
tube([(0, .4, 0), (.1, .9, 0), (.26, 1.12, 0), (.48, 1.16, 0)], .035, chrome, mate)

# ---- the other riders online: seated on the garage motorbike, faces +x, ground at y 0, centred between the wheels
racer = group("racer")
suit, hat = mat("suit", 0x2557a7, .55, .1), mat("helmet", 0xece7dc, .22, .2)
leather, shade = mat("glove", 0x15161a, .5), mat("carglass", 0x0d1118, .08, .6)
def limb(points, r, m, voxel=.05, keep=.12):
    parts = [tube([points[i], points[i + 1]], r, m) for i in range(len(points) - 1)] + [ball_mesh(*p, r * 1.06, m) for p in points]
    return melt(parts, voxel, keep, m, racer)
torso = [ball_mesh(-.6, 2.28, 0, .34, suit, squash=(1.1, .9, 1.15)), tube([(-.6, 2.3, 0), (-.22, 2.85, 0)], .3, suit), ball_mesh(-.2, 2.9, 0, .42, suit, squash=(1, 1, 1.15)), ball_mesh(.08, 3.24, 0, .36, suit, squash=(.9, .8, 1.35))]
melt(torso, .06, .12, suit, racer)
for s in (1, -1):
    limb([(.08, 3.24, .42 * s), (.45, 2.72, .6 * s), (.98, 2.55, .6 * s)], .15, suit)
    limb([(-.6, 2.2, .24 * s), (.38, 2.14, .46 * s), (-.12, 1.15, .42 * s)], .19, suit)
    limb([(.96, 2.55, .6 * s), (1.12, 2.5, .62 * s)], .14, leather, .04, .2)
    limb([(-.14, 1.12, .42 * s), (.14, .98, .42 * s)], .16, leather, .04, .2)
ball_mesh(.34, 3.72, 0, .37, hat, racer, squash=(1.08, 1, .98))
ball_mesh(.5, 3.71, 0, .27, shade, racer, squash=(.95, .66, 1.12))

bpy.ops.export_scene.gltf(filepath=str(HERE.parent / "src/assets/models/games.glb"), export_format="GLB", export_apply=True, export_yup=True)
print("EXPORTED", (HERE / "games.glb").stat().st_size)
