import bpy, bmesh, math, random, pathlib
from mathutils import Vector, Matrix

HERE = pathlib.Path(__file__).resolve().parent
OUTPUT = HERE.parent / "src/assets/models/volley.glb"
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
collection = bpy.context.scene.collection


def P(x, y, z):
    return Vector((x, -z, y))


def linear(color):
    channels = [((color >> shift) & 255) / 255 for shift in (16, 8, 0)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in channels]


def material(name, color, rough=.6, metal=0.0, double=False):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    made.use_backface_culling = not double
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*linear(color), 1)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    return made


def group(name, x=0, y=0, z=0):
    empty = bpy.data.objects.new(name, None)
    empty.location = P(x, y, z)
    collection.objects.link(empty)
    return empty


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def add_mesh(name, bm, mat, parent=None, bevel=0.0, angle=40):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    if bevel:
        activate(obj)
        modifier = obj.modifiers.new("bevel", "BEVEL")
        modifier.width, modifier.segments, modifier.limit_method = bevel, 2, "ANGLE"
        bpy.ops.object.modifier_apply(modifier="bevel")
    for face in obj.data.polygons:
        face.use_smooth = True
    obj.data.set_sharp_from_angle(angle=math.radians(angle))
    obj.parent = parent
    return obj


def box(x, y, z, w, h, d, mat, parent=None, bevel=.02, turn=0.0, tilt=0.0, roll=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    obj = add_mesh("box", bm, mat, parent, bevel)
    obj.rotation_euler = (tilt, roll, turn)
    obj.location = P(x, y, z)
    return obj


def cylinder(a, b, radius, mat, parent=None, end=None, segments=16):
    start, stop = P(*a), P(*b)
    direction = stop - start
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius if end is None else end, depth=direction.length)
    obj = add_mesh("cylinder", bm, mat, parent)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
    obj.location = (start + stop) / 2
    return obj


def blob(x, y, z, radius, mat, parent=None, squash=(1, 1, 1), detail=3, tilt=0.0, roll=0.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
    bmesh.ops.scale(bm, vec=(squash[0], squash[2], squash[1]), verts=bm.verts)
    obj = add_mesh("blob", bm, mat, parent)
    obj.rotation_euler = (tilt, roll, 0)
    obj.location = P(x, y, z)
    return obj


def limb(points, mat, segments=20):
    parts = []
    for (a, ra), (b, rb) in zip(points, points[1:]):
        parts.append(cylinder(a, b, ra, mat, None, rb, segments))
    for position, radius in points:
        parts.append(blob(*position, radius, mat, None, (1, 1, 1), 3))
    return parts


def join(parts, name):
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    merged = bpy.context.view_layer.objects.active
    merged.name = merged.data.name = name
    return merged


def melt(parts, voxel, triangles, mat, name, smoothing=4):
    obj = join(parts, name)
    modifier = obj.modifiers.new("remesh", "REMESH")
    modifier.mode, modifier.voxel_size, modifier.use_smooth_shade = "VOXEL", voxel, True
    bpy.ops.object.modifier_apply(modifier="remesh")
    modifier = obj.modifiers.new("smooth", "SMOOTH")
    modifier.iterations, modifier.factor = smoothing, .5
    bpy.ops.object.modifier_apply(modifier="smooth")
    modifier = obj.modifiers.new("decimate", "DECIMATE")
    modifier.ratio = min(1, triangles / (len(obj.data.polygons) * 2))
    bpy.ops.object.modifier_apply(modifier="decimate")
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth, face.material_index = True, 0
    return obj


def armature(name, bones, parent=None):
    data = bpy.data.armatures.new(name)
    rig = bpy.data.objects.new(name, data)
    collection.objects.link(rig)
    activate(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    for bone_name, head, tail, parent_name in bones:
        bone = data.edit_bones.new(bone_name)
        bone.head, bone.tail = P(*head), P(*tail)
        if parent_name:
            bone.parent = data.edit_bones[parent_name]
    bpy.ops.object.mode_set(mode="OBJECT")
    rig.parent = parent
    return rig


def distance_to(point, start, end):
    along = end - start
    t = max(0, min(1, (point - start).dot(along) / along.length_squared))
    return (point - start - along * t).length


def skin_smooth(obj, rig, sharpness, allowed=None):
    segments = [(b.name, b.head_local.copy(), b.tail_local.copy()) for b in rig.data.bones]
    groups = {name: obj.vertex_groups.new(name=name) for name, _, _ in segments}
    for vertex in obj.data.vertices:
        usable = [s for s in segments if allowed is None or allowed(vertex.co, s[0])]
        weights = sorted(((1 / max(.004, distance_to(vertex.co, a, b)) ** sharpness, name) for name, a, b in usable), reverse=True)[:4]
        total = sum(w for w, _ in weights)
        for weight, name in weights:
            if weight / total > .01:
                groups[name].add([vertex.index], weight / total, "REPLACE")
    bind(obj, rig)


def skin_rigid(obj, rig, bone):
    obj.vertex_groups.clear()
    obj.vertex_groups.new(name=bone).add(range(len(obj.data.vertices)), 1, "REPLACE")
    bind(obj, rig)


def bind(obj, rig):
    obj.parent = rig
    obj.modifiers.new("armature", "ARMATURE").object = rig


def shell(source, name, mat, inflate, cuts, drape=0):
    obj = source.copy()
    obj.data = source.data.copy()
    obj.name = obj.data.name = name
    collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for _ in range(drape):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    for vertex in bm.verts:
        vertex.co += vertex.normal * inflate
    for point, normal in cuts:
        geometry = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geometry, plane_co=P(*point), plane_no=P(*normal), clear_outer=True)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


skin = material("skin", 0xc68a62, .58)
jersey = material("jersey", 0x1f6fb5, .72, 0, True)
shorts = material("shorts", 0x1b2440, .8, 0, True)
trim = material("trim", 0xf4f1ea, .6, 0, True)
hair = material("hair", 0x2a1a12, .75)
eye_white = material("eyewhite", 0xf4f1ea, .3)
eye_dark = material("eyedark", 0x1a120e, .2)
lips = material("lips", 0x9c5a48, .6)
cap = material("cap", 0xf2efe6, .7)

SHOULDER = (.19, 1.42, 0)
SPREAD = math.sqrt(.5)


def along_arm(distance, side, dy=0.0, dz=0.0):
    return (side * (SHOULDER[0] + distance * SPREAD + dy * SPREAD), SHOULDER[1] - distance * SPREAD + dy * SPREAD, dz)


def hide_under_clothes(body):
    bm = bmesh.new()
    bm.from_mesh(body.data)
    covered = []
    for face in bm.faces:
        x, height = abs(face.calc_center_median().x), face.calc_center_median().z
        if (.69 < height <= 1.0 and x < .25) or (1.0 < height < 1.41 and x < .14 - .2 * (height - 1.42)):
            covered.append(face)
    bmesh.ops.delete(bm, geom=covered, context="FACES")
    bm.to_mesh(body.data)
    bm.free()


def build_player():
    root = group("athlete")
    bones = [
        ("hips", (0, .94, 0), (0, 1.08, 0), None), ("spine", (0, 1.08, 0), (0, 1.25, 0), "hips"), ("chest", (0, 1.25, 0), (0, 1.46, 0), "spine"),
        ("neck", (0, 1.46, 0), (0, 1.56, 0), "chest"), ("head", (0, 1.56, 0), (0, 1.8, 0), "neck"),
    ]
    for side, tag in ((1, "l"), (-1, "r")):
        bones += [
            (f"arm_{tag}", along_arm(0, side), along_arm(.28, side), "chest"), (f"fore_{tag}", along_arm(.28, side), along_arm(.53, side), f"arm_{tag}"), (f"hand_{tag}", along_arm(.53, side), along_arm(.71, side), f"fore_{tag}"),
            (f"thigh_{tag}", (side * .098, .93, 0), (side * .11, .5, .012), "hips"), (f"shin_{tag}", (side * .11, .5, .012), (side * .115, .085, -.02), f"thigh_{tag}"), (f"foot_{tag}", (side * .115, .085, -.02), (side * .125, .03, .15), f"shin_{tag}"),
        ]
    rig = armature("athlete_rig", bones, root)
    parts = [
        blob(0, .98, -.005, .15, skin, None, (1.08, .86, .8)), blob(0, 1.12, 0, .13, skin, None, (.98, 1.15, .72)), blob(0, 1.3, -.005, .168, skin, None, (1.08, .98, .72)),
        blob(.075, 1.345, .06, .085, skin, None, (1.05, .75, .7)), blob(-.075, 1.345, .06, .085, skin, None, (1.05, .75, .7)), blob(0, 1.445, -.02, .1, skin, None, (1.65, .6, .75)),
        blob(.07, .95, -.055, .1, skin, None, (.95, .95, .95)), blob(-.07, .95, -.055, .1, skin, None, (.95, .95, .95)),
        *limb([((0, 1.42, -.02), .076), ((0, 1.5, -.012), .062), ((0, 1.6, 0), .058)], skin),
        blob(0, 1.69, -.005, .1, skin, None, (.86, 1.12, 1.02), 4), blob(0, 1.622, .03, .068, skin, None, (.9, .85, .95), 4), blob(0, 1.592, .058, .028, skin, None, (1.15, .75, .8)),
        blob(0, 1.668, .1, .017, skin, None, (.85, 1.35, 1.15)), blob(0, 1.652, .108, .017, skin, None, (1.2, .75, .9)), blob(0, 1.715, .084, .03, skin, None, (1.9, .45, .5)),
    ]
    for side in (1, -1):
        parts += [blob(side * .088, 1.675, -.01, .026, skin, None, (.42, 1.2, .8)), blob(*along_arm(.02, side), .073, skin, None, (1, 1, .95))]
        parts += limb([(along_arm(.02, side), .058), (along_arm(.13, side, 0, .006), .053), (along_arm(.28, side), .039), (along_arm(.35, side, 0, .004), .043), (along_arm(.52, side), .027)], skin)
        parts += [blob(*along_arm(.585, side), .047, skin, None, (.78, .78, .98), 3)]
        for finger in range(4):
            offset = (finger - 1.5) * .023
            parts += limb([(along_arm(.6, side, 0, offset), .0135), (along_arm(.655, side, -.004, offset * 1.15), .0125), (along_arm(.7 - abs(finger - 1.6) * .008, side, -.016, offset * 1.2), .0105)], skin, 10)
        parts += limb([(along_arm(.56, side, 0, .03), .017), (along_arm(.605, side, -.012, .068), .0145), (along_arm(.64, side, -.02, .078), .012)], skin, 10)
        parts += limb([((side * .092, .9, 0), .096), ((side * .1, .75, .01), .083), ((side * .11, .5, .012), .055), ((side * .113, .36, -.018), .058), ((side * .115, .1, -.02), .034)], skin)
        parts += [blob(side * .11, .5, .035, .043, skin, None, (1, 1.15, .8)), blob(side * .114, .37, -.045, .045, skin, None, (.95, 1.7, .8))]
        parts += [blob(side * .115, .05, -.045, .042, skin, None, (.95, 1.05, 1.15)), blob(side * .12, .04, .06, .046, skin, None, (.98, .7, 1.8)), blob(side * .126, .028, .135, .042, skin, None, (1.1, .55, .95))]
    body = melt(parts, .0085, 6200, skin, "athlete_body", 3)

    def reachable(co, bone):
        side = "l" if co.x >= 0 else "r"
        if bone[-2:] in ("_l", "_r") and not bone.endswith(side):
            return False
        on_arm = co.z > .7 and abs(co.x) - .2 > (1.42 - co.z) * .55
        if bone.startswith(("thigh", "shin", "foot")):
            return co.z < 1.0 and not on_arm
        if bone.startswith(("fore", "hand")):
            return on_arm
        if bone.startswith("arm"):
            return abs(co.x) > .1 and co.z > 1.0
        return not on_arm or bone == "chest"

    skin_smooth(body, rig, 5, reachable)
    shell(body, "athlete_jersey", jersey, .02, [((0, .975, 0), (0, -1, 0)), ((0, 1.475, 0), (0, 1, .35)), ((.168, 1.42, 0), (1, .2, 0)), ((-.168, 1.42, 0), (-1, .2, 0))], 9)
    shell(body, "athlete_shorts", shorts, .023, [((0, .64, 0), (0, -1, 0)), ((0, 1.035, 0), (0, 1, 0)), ((.27, .9, 0), (1, 0, 0)), ((-.27, .9, 0), (-1, 0, 0))], 4)
    for side, tag in ((1, "l"), (-1, "r")):
        a, b = Vector(along_arm(.455, side)), Vector(along_arm(.505, side))
        direction = (b - a).normalized()
        shell(body, f"athlete_band_{tag}", trim, .007, [(tuple(a), tuple(-direction)), (tuple(b), tuple(direction)), ((side * .4, 1, 0), (-side, 0, 0))])
    hide_under_clothes(body)

    face = []
    for side in (1, -1):
        face += [blob(side * .034, 1.688, .0815, .0145, eye_white, None, (1.25, .62, .7), 3), blob(side * .034, 1.688, .0895, .0075, eye_dark, None, (1, 1, .5), 2)]
        face += [box(side * .036, 1.711, .093, .031, .007, .01, hair, None, .003, side * .3, 0, -side * .1)]
    face += [blob(0, 1.622, .096, .013, lips, None, (1.75, .4, .5), 3)]
    skin_rigid(join(face, "athlete_face"), rig, "head")

    short = [blob(0, 1.735, -.022, .101, hair, None, (.93, .84, 1.02), 4), blob(0, 1.69, -.052, .088, hair, None, (.98, 1.05, .74), 4)]
    short += [blob(.025 * k, 1.796 - abs(k) * .006, .045, .03, hair, None, (1, .6, 1.3), 2) for k in range(-2, 3)]
    skin_rigid(melt(short, .008, 700, hair, "hair_short"), rig, "head")
    tail = [blob(0, 1.735, -.022, .101, hair, None, (.92, .8, 1.0), 4), blob(0, 1.69, -.05, .088, hair, None, (.97, 1.0, .74), 4), blob(0, 1.77, -.12, .034, hair, None, (1, 1, 1))]
    tail += limb([((0, 1.77, -.125), .026), ((0, 1.73, -.175), .036), ((0, 1.64, -.185), .032), ((0, 1.55, -.165), .012)], hair)
    skin_rigid(melt(tail, .008, 900, hair, "hair_tail"), rig, "head")
    visor = [blob(0, 1.74, -.012, .104, cap, None, (.95, .78, 1.03), 4), blob(0, 1.735, .115, .075, cap, None, (1.0, .13, 1.0), 4)]
    cap_mesh = melt(visor, .007, 900, cap, "hair_cap")
    skin_rigid(cap_mesh, rig, "head")
    fringe = [blob(0, 1.695, -.034, .1, hair, None, (.93, 1.02, .9), 4)]
    skin_rigid(join(fringe, "hair_cap_under"), rig, "head")


def build_arm(side, tag):
    root = group(f"view_arm_{tag}")
    finger_heads = [(-.031, -.082, .052), (-.0105, -.087, .058), (.0105, -.084, .054), (.03, -.076, .043)]
    bones = [("upper", (0, 0, 0), (0, 0, -.29), None), ("fore", (0, 0, -.29), (0, 0, -.55), "upper"), ("hand", (0, 0, -.55), (0, 0, -.635), "fore")]
    for index, (x, z, length) in enumerate(finger_heads):
        x *= side
        first, second = -.55 + z, -.55 + z - length * .86
        bones += [(f"finger{index}_a", (x, 0, first), (x * 1.24, 0, second), "hand"), (f"finger{index}_b", (x * 1.24, 0, second), (x * 1.38, -.002, second - length * .72), f"finger{index}_a")]
    bones += [("thumb_a", (-side * .03, -.008, -.575), (-side * .062, -.014, -.612), "hand"), ("thumb_b", (-side * .062, -.014, -.612), (-side * .078, -.016, -.65), "thumb_a")]
    rig = armature(f"view_rig_{tag}", [(f"view_{name}_{tag}", head, tail, above and f"view_{above}_{tag}") for name, head, tail, above in bones], root)
    parts = limb([((0, 0, .03), .049), ((0, .004, -.12), .046), ((0, 0, -.27), .038)], skin, 28)
    parts += limb([((0, 0, -.28), .038), ((0, .002, -.36), .041), ((0, 0, -.46), .032), ((0, 0, -.545), .0255)], skin, 28)
    parts += [blob(-side * .008, .003, -.35, .04, skin, None, (.95, .85, 1.7)), blob(0, 0, -.548, .029, skin, None, (1.18, .72, 1.1))]
    parts += [blob(0, .001, -.597, .043, skin, None, (.98, .4, 1.12), 4), blob(side * .024, -.004, -.59, .024, skin, None, (.8, .62, 1.5)), blob(-side * .024, -.007, -.585, .0245, skin, None, (.95, .66, 1.35))]
    for index, (x, z, length) in enumerate(finger_heads):
        x *= side
        knuckle, middle, tip = -.55 + z, -.55 + z - length * .86, -.55 + z - length * 1.58
        width = .0098 if index < 3 else .0086
        parts += limb([((x * .92, .002, knuckle + .03), width * 1.1), ((x, .003, knuckle), width * 1.14), ((x * 1.12, .001, (knuckle + middle) / 2), width), ((x * 1.24, .001, middle), width * 1.04), ((x * 1.31, 0, (middle + tip) / 2), width * .92), ((x * 1.38, -.002, tip), width * .82)], skin, 14)
    parts += limb([((-side * .024, -.007, -.57), .0165), ((-side * .046, -.012, -.594), .0135), ((-side * .062, -.014, -.612), .0122), ((-side * .078, -.016, -.65), .0094)], skin, 14)
    mesh = melt(parts, .0032, 7000, skin, f"view_skin_{tag}", 3)

    def reachable(co, tagged):
        bone, forward = tagged[5:-2], co.y
        if forward < .5 and bone.startswith(("finger", "thumb")):
            return False
        if forward > .56 and bone in ("upper", "fore"):
            return False
        if bone.startswith("finger"):
            if forward < .612:
                return False
            nearest = min(range(4), key=lambda i: abs(co.x - side * finger_heads[i][0] * 1.05))
            return bone[6] == str(nearest)
        return not (bone == "hand" and forward > .665 and abs(co.x) < .055)

    skin_smooth(mesh, rig, 4, reachable)
    nails = []
    nail = material("nail", 0xe2b096, .32)
    for index, (x, z, length) in enumerate(finger_heads):
        tip = -.55 + z - length * 1.52
        made = blob(side * x * 1.37, .0062, tip, .0058, nail, None, (.95, .32, 1.25), 2)
        bpy.ops.object.select_all(action="DESELECT")
        activate(made)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        skin_rigid(made, rig, f"view_finger{index}_b_{tag}")
        made.name = f"view_nail_{tag}{index}"
    a, b = (0, 0, -.455), (0, 0, -.515)
    shell(mesh, f"view_band_{tag}", trim, .0065, [(a, (0, 0, 1)), (b, (0, 0, -1))])
    shell(mesh, f"view_stripe_{tag}", jersey, .0078, [((0, 0, -.478), (0, 0, 1)), ((0, 0, -.492), (0, 0, -1))])


def build_ball():
    root = group("match_ball")
    steps, radius = 24, .15
    colors = [material("ballyellow", 0xf5c325, .5), material("ballblue", 0x1c5fae, .5), material("ballwhite", 0xf6f3ea, .5)]
    bm = bmesh.new()
    faces = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 1, 0), (0, 0, 1), (1, 0, 0)), ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (0, 1, 0), (1, 0, 0))]
    for index, (normal, u, v) in enumerate(faces):
        normal, u, v = Vector(normal), Vector(u), Vector(v)
        grid = []
        for i in range(steps + 1):
            row = []
            for j in range(steps + 1):
                s, t = 2 * i / steps - 1, 2 * j / steps - 1
                direction = (normal + u * math.tan(s * math.pi / 4) + v * math.tan(t * math.pi / 4)).normalized()
                seam = min(1 - abs(s), abs(abs(t) - 1 / 3), 1 - abs(t))
                row.append(bm.verts.new(direction * (radius - .0042 * math.exp(-(seam / .045) ** 2))))
            grid.append(row)
        for i in range(steps):
            for j in range(steps):
                made = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
                made.material_index = (j * 3 // steps + index // 2) % 3
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = add_mesh("match_ball_mesh", bm, colors[0], root, 0, 80)
    for color in colors[1:]:
        obj.data.materials.append(color)


wood = material("wood", 0x9a6b42, .8)
wood_dark = material("wooddark", 0x6b4528, .85)
paint_white = material("paintwhite", 0xf1ece0, .55)
paint_red = material("paintred", 0xc8402f, .5)
paint_teal = material("paintteal", 0x1f8a8c, .5)
paint_yellow = material("paintyellow", 0xf0b63a, .55)
metal = material("metal", 0xb6bcc4, .35, .9)
rubber = material("rubber", 0x1a1b1f, .8)
webbing = material("webbing", 0x1f5fa8, .7)
cord = material("cord", 0x23262e, .85)
tape = material("tape", 0xf6f3ea, .65)
thatch = material("thatch", 0xb08d4f, .95)


def tidy(name, build, *args):
    root = group(name)
    before = set(bpy.data.objects)
    build(None, *args)
    parts = [o for o in bpy.data.objects if o not in before]
    merged = join(parts, name + "_mesh")
    merged.parent = root
    return root


def court_frame(parent):
    for side in (-1, 1):
        x = side * 4.75
        cylinder((x, -.2, 0), (x, 2.6, 0), .055, metal, parent, segments=24)
        cylinder((x, .02, 0), (x, 1.85, 0), .15, paint_teal, parent, segments=28)
        for y in (.3, 1.0, 1.7):
            cylinder((x, y, 0), (x, y + .05, 0), .154, paint_white, parent, segments=28)
        cylinder((x, 2.6, 0), (x, 2.64, 0), .07, rubber, parent, segments=20)
        box(x + side * .09, 1.25, 0, .1, .2, .1, metal, parent, .015)
        cylinder((x + side * .15, 1.25, -.02), (x + side * .15, 1.25, .14), .018, metal, parent, segments=10)
        for y in (2.39, 1.47):
            cylinder((x, y, 0), (side * 4.35, y, 0), .009, cord, parent, segments=8)
        cylinder((x + side * .05, 2.4, 0), (x + side * 2.1, .02, 0), .01, cord, parent, segments=8)
        cylinder((x + side * 2.1, -.05, 0), (x + side * 2.13, .14, 0), .03, paint_yellow, parent, segments=10)
        for k in range(9):
            cylinder((side * 4.0, 1.43 + k * .2, .025), (side * 4.0, 1.63 + k * .2, .025), .012, paint_red if k % 2 else paint_white, parent, segments=10)


def ribbon(points, width, mat, parent):
    bm = bmesh.new()
    rows = [(bm.verts.new(P(x, y - width / 2, z)), bm.verts.new(P(x, y + width / 2, z))) for x, y, z in points]
    for a, b in zip(rows, rows[1:]):
        bm.faces.new((a[0], b[0], b[1], a[1]))
    obj = add_mesh("ribbon", bm, mat, parent)
    activate(obj)
    modifier = obj.modifiers.new("solid", "SOLIDIFY")
    modifier.thickness, modifier.offset = .012, 0
    bpy.ops.object.modifier_apply(modifier="solid")
    return obj


def strand(points, radius, mat, parent):
    bm = bmesh.new()
    rings = []
    for index, point in enumerate(points):
        here = P(*point)
        ahead = P(*points[min(index + 1, len(points) - 1)]) - P(*points[max(index - 1, 0)])
        frame = ahead.to_track_quat("Z", "Y")
        rings.append([bm.verts.new(here + frame @ Vector((math.cos(a) * radius, math.sin(a) * radius, 0))) for a in (.78, 2.35, 3.92, 5.5)])
    for a, b in zip(rings, rings[1:]):
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    return add_mesh("strand", bm, mat, parent, 0, 180)


def net(parent):
    span = [-4.35 + 8.7 * i / 40 for i in range(41)]
    ribbon([(x, 2.39, 0) for x in span], .085, tape, parent)
    ribbon([(x, 1.46, 0) for x in span], .06, tape, parent)
    for side in (-4.33, 4.33):
        strand([(side, 1.45 + .94 * i / 4, 0) for i in range(5)], .014, tape, parent)
    for row in range(1, 9):
        strand([(x, 1.46 + row * .1033, 0) for x in span], .0036, cord, parent)
    for column in range(1, 84):
        strand([(-4.35 + column * 8.7 / 84, 1.48 + .88 * i / 6, 0) for i in range(7)], .0036, cord, parent)


def lines(parent):
    def strip(a, b):
        length = math.dist(a, b)
        count = max(2, int(length / .5))
        bm = bmesh.new()
        dx, dz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        rows = []
        for i in range(count + 1):
            x, z = a[0] + (b[0] - a[0]) * i / count, a[1] + (b[1] - a[1]) * i / count
            wobble = random.uniform(-.006, .006)
            rows.append([bm.verts.new(P(x - dz * w + dz * wobble, h, z + dx * w + dx * wobble)) for w, h in ((-.03, .012), (-.026, .026), (.026, .026), (.03, .012))])
        for first, second in zip(rows, rows[1:]):
            for k in range(3):
                bm.faces.new((first[k], first[k + 1], second[k + 1], second[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        add_mesh("strip", bm, webbing, parent, 0, 30)
    corners = [(-4, -8), (4, -8), (4, 8), (-4, 8)]
    for a, b in zip(corners, corners[1:] + corners[:1]):
        strip(a, b)
    for x, z in corners:
        cylinder((x, .0, z), (x, .034, z), .06, metal, parent, segments=16)


def referee_chair(parent):
    for x in (-.42, .42):
        for z in (-.5, .5):
            cylinder((x * 1.25, 0, z * 1.3), (x * .8, 1.7, z * .7), .035, paint_white, parent, segments=10)
    for k in range(5):
        y = .28 + k * .3
        spread = 1.25 - .45 * y / 1.7
        cylinder((-.42 * spread, y, .5 * (1.3 - .6 * y / 1.7)), (.42 * spread, y, .5 * (1.3 - .6 * y / 1.7)), .022, wood, parent, segments=10)
    box(0, 1.72, 0, .82, .07, .78, wood, parent)
    box(0, 2.05, -.36, .8, .6, .05, wood, parent, .02, 0, -.12)
    for x in (-.4, .4):
        box(x, 1.98, 0, .06, .05, .7, wood, parent)
        cylinder((x, 1.75, .3), (x, 1.98, .3), .02, metal, parent, segments=8)


def bleacher(parent):
    for step in range(4):
        y, z = .45 + step * .42, -step * .8
        for plank in range(3):
            box(0, y, z - plank * .15, 9, .05, .135, wood, parent, .01)
        box(0, y - .3, z + .28, 9, .04, .34, wood_dark, parent, .01)
        for x in (-4.3, -1.45, 1.45, 4.3):
            cylinder((x, 0, z - .15), (x, y - .03, z - .15), .035, metal, parent, segments=8)
    for x in (-4.3, -1.45, 1.45, 4.3):
        cylinder((x, .2, .35), (x, 1.75, -2.75), .03, metal, parent, segments=8)
        cylinder((x, 0, -2.75), (x, 2.8, -2.75), .035, metal, parent, segments=8)
    for y in (2.25, 2.5, 2.78):
        cylinder((-4.3, y, -2.75), (4.3, y, -2.75), .025, metal, parent, segments=8)


def fan(parent):
    shirt, pants = material("fanshirt", 0xffffff, .8), material("fanpants", 0x3c4a68, .85)
    blob(0, .3, 0, .17, shirt, parent, (1.05, 1.5, .72), 2)
    blob(0, .5, 0, .13, shirt, parent, (1.5, .6, .8), 2)
    blob(0, .73, .01, .105, skin, parent, (.9, 1.1, 1), 2)
    blob(0, .775, -.02, .108, hair, parent, (.95, .85, 1.0), 2)
    cylinder((0, .52, 0), (0, .66, 0), .045, skin, parent, segments=8)
    for side in (-1, 1):
        cylinder((side * .085, .08, 0), (side * .11, .09, .4), .075, pants, parent, .06, 8)
        cylinder((side * .11, .09, .4), (side * .11, -.36, .42), .055, skin, parent, .04, 8)
        blob(side * .11, -.38, .47, .05, trim, parent, (.9, .6, 1.8), 1)
        cylinder((side * .19, .5, 0), (side * .25, .26, .1), .05, shirt, parent, .04, 8)
        cylinder((side * .25, .26, .1), (side * .13, .2, .32), .036, skin, parent, .03, 8)


def parasol(parent):
    cylinder((0, -.1, 0), (0, 2.5, 0), .028, paint_white, parent, segments=12)
    ribs = 16
    for k in range(ribs):
        bm = bmesh.new()
        a, b = k / ribs * math.tau, (k + 1) / ribs * math.tau
        rings = []
        for radius, height in ((.02, 2.55), (.55, 2.46), (1.1, 2.24), (1.5, 1.95), (1.5, 1.8)):
            sag = .035 if radius > .5 else 0
            middle = (a + b) / 2
            rings.append([bm.verts.new(P(math.cos(a) * radius, height, math.sin(a) * radius)), bm.verts.new(P(math.cos(middle) * radius * .985, height - sag, math.sin(middle) * radius * .985)), bm.verts.new(P(math.cos(b) * radius, height, math.sin(b) * radius))])
        for low, high in zip(rings, rings[1:]):
            for j in range(2):
                bm.faces.new((low[j], low[j + 1], high[j + 1], high[j]))
        canopy = material("canopya", 0xd9482f, .8, 0, True) if (k // 2) % 2 else material("canopyb", 0xf7f1e2, .8, 0, True)
        add_mesh("canopy", bm, canopy, parent)
    blob(0, 2.58, 0, .04, paint_yellow, parent)


def lounger(parent):
    for x in (-.3, .3):
        cylinder((x, .3, -.55), (x, .3, .95), .028, paint_white, parent, segments=10)
        cylinder((x, .3, -.5), (x, .86, -1.02), .028, paint_white, parent, segments=10)
        for z in (-.45, .85):
            cylinder((x, 0, z), (x, .3, z), .025, paint_white, parent, segments=8)
    for k in range(10):
        box(0, .33, -.42 + k * .145, .62, .025, .11, paint_teal, parent, .008)
    for k in range(5):
        box(0, .39 + k * .105, -.6 - k * .098, .62, .025, .11, paint_teal, parent, .008, 0, .82)
    box(0, .72, -.86, .42, .07, .2, paint_white, parent, .03, 0, .82)


def lifeguard_tower(parent):
    for x in (-1.1, 1.1):
        for z in (-1.0, 1.0):
            cylinder((x * 1.18, -.3, z * 1.18), (x, 2.2, z), .08, wood_dark, parent, segments=10)
        cylinder((x * 1.12, .4, -1.1), (x, 2.1, 1.0), .04, wood_dark, parent, segments=8)
        cylinder((x * 1.12, .4, 1.1), (x, 2.1, -1.0), .04, wood_dark, parent, segments=8)
    for k in range(11):
        box(0, 2.22, -1.5 + k * .3, 2.9, .07, .28, wood, parent, .012)
    for x in range(11):
        box(-1.1 + x * .22, 2.95, -.95, .205, 1.4, .05, paint_red, parent, .01)
        if x not in (4, 5, 6):
            box(-1.1 + x * .22, 2.62, .75, .205, .75, .05, paint_red, parent, .01)
    for side in (-1.13, 1.13):
        for k in range(8):
            box(side, 2.62 if k > 1 else 2.95, -.85 + k * .21, .05, .75 if k > 1 else 1.4, .195, paint_white, parent, .01)
        cylinder((side, 2.25, .75), (side, 3.75, .75), .05, paint_white, parent, segments=8)
    for side in (-1, 1):
        box(side * .72, 3.95, -.05, 1.62, .07, 2.6, paint_teal, parent, .015, 0, 0, side * .3)
    for x in (-1.4, 1.4):
        for z in (-.2, 1.42):
            cylinder((x, 2.25, z), (x, 3.0, z), .03, paint_white, parent, segments=8)
        cylinder((x, 3.0, -.2), (x, 3.0, 1.42), .03, paint_white, parent, segments=8)
    for k in range(8):
        box(0, .2 + k * .27, 2.55 - k * .14, .85, .05, .2, wood, parent, .01)
    for x in (-.45, .45):
        cylinder((x, 0, 2.65), (x, 2.25, 1.5), .045, wood_dark, parent, segments=8)
    cylinder((1.25, 3.9, -1.0), (1.25, 5.4, -1.0), .025, metal, parent, segments=8)
    box(1.65, 5.12, -1.0, .8, .45, .02, paint_yellow, parent, .005)
    torus_points = [(math.cos(k / 24 * math.tau) * .27, math.sin(k / 24 * math.tau) * .27) for k in range(25)]
    for index, (a, b) in enumerate(zip(torus_points, torus_points[1:])):
        cylinder((-.85 + a[0], 2.62 + a[1], .84), (-.85 + b[0], 2.62 + b[1], .84), .06, paint_red if (index // 3) % 2 else paint_white, parent, segments=8)


def beach_bar(parent):
    for x in (-2.6, 2.6):
        for z in (-1.7, 1.7):
            cylinder((x, -.2, z), (x, 2.75, z), .085, wood_dark, parent, segments=10)
    for k in range(24):
        box(-2.53 + k * .22, .55, 1.6, .2, 1.1, .06, paint_teal if k % 2 else paint_white, parent, .01)
    box(0, 1.14, 1.68, 5.5, .08, .6, wood, parent, .02)
    box(0, 1.5, -1.6, 5.1, 2.6, .08, wood_dark, parent, .01)
    for shelf in (1.35, 1.85, 2.3):
        box(0, shelf, -1.42, 4.6, .05, .28, wood, parent, .01)
        for k in range(16):
            tint = (paint_red, paint_yellow, paint_teal, paint_white)[(k * 7 + int(shelf * 10)) % 4]
            height = .2 + (k * 5 % 3) * .05
            cylinder((-2.15 + k * .285, shelf + .02, -1.42), (-2.15 + k * .285, shelf + .02 + height, -1.42), .045, tint, parent, .025, 8)
    layers = 7
    for layer in range(layers):
        t = layer / layers
        width, depth, y = 3.7 * (1 - t) + .25, 2.75 * (1 - t) + .2, 2.55 + t * 1.75
        blades = int(26 * (1 - t) + 8)
        bm = bmesh.new()
        outline = []
        for k in range(blades * 4):
            f = k / blades
            edge, u = int(f), (f - int(f)) * 2 - 1
            outline.append([(u, -1), (1, u), (-u, 1), (-1, -u)][edge])
        for k in range(len(outline)):
            (ax, az), (bx, bz) = outline[k], outline[(k + 1) % len(outline)]
            drop, reach = random.uniform(.0, .16), random.uniform(1.0, 1.07)
            top = 1 - 1.55 / layers / max(.2, 1 - t)
            top = max(.05, top)
            quad = [P(ax * width * reach, y - .16 - drop, az * depth * reach), P(bx * width * reach, y - .16 - drop * .6, bz * depth * reach), P(bx * width * top, y + .34, bz * depth * top), P(ax * width * top, y + .34, az * depth * top)]
            bm.faces.new([bm.verts.new(q) for q in quad])
        add_mesh("thatch", bm, material("thatchb", 0x957339, .95, 0, True) if layer % 2 else material("thatcha", 0xb8955a, .95, 0, True), parent, 0, 5)
    for x in (-1.6, 0, 1.6):
        cylinder((x, 0, 2.5), (x, .72, 2.5), .04, metal, parent, segments=8)
        cylinder((x, .72, 2.5), (x, .79, 2.5), .19, paint_yellow, parent, segments=18)
    box(0, 2.45, 1.95, 3.4, .55, .06, wood, parent, .02)


def palm(parent):
    points = [(0, -.3, 0), (.12, 1.2, .02), (.38, 2.7, .05), (.8, 4.2, .08), (1.35, 5.6, .1)]
    for index, (a, b) in enumerate(zip(points, points[1:])):
        for k in range(5):
            t, u = k / 5, (k + 1) / 5
            start = tuple(p + (q - p) * t for p, q in zip(a, b))
            stop = tuple(p + (q - p) * u for p, q in zip(a, b))
            radius = .2 - .025 * (index + t)
            cylinder(start, stop, radius * .9, material("trunk", 0x8a6a4a, .9), parent, radius * 1.08, 10)
    crown = Vector(points[-1])
    leaf_a, leaf_b = material("leafa", 0x3c7a2f, .7, 0, True), material("leafb", 0x5c9238, .7, 0, True)
    for k in range(15):
        angle, length = k * 2.4 + random.uniform(-.15, .15), random.uniform(2.3, 3.0)
        lift, droop = random.uniform(.5, 1.5) if k > 4 else random.uniform(1.6, 2.3), random.uniform(2.1, 3.2)
        cos, sin = math.cos(angle), math.sin(angle)
        bm = bmesh.new()

        def spine(t):
            return Vector((crown.x + cos * length * t, crown.y + lift * t - droop * t * t, crown.z + sin * length * t))
        leaflets = 22
        for i in range(leaflets):
            t = .08 + .9 * i / leaflets
            base, ahead = spine(t), spine(min(1, t + .045))
            size = .85 * math.sin(math.pi * min(.97, t * .86 + .1))
            for hand in (-1, 1):
                tip = spine(min(1.08, t + .12)) + Vector((-sin * hand * size, -size * random.uniform(.45, .7), cos * hand * size))
                middle = (base + tip) / 2 + Vector((0, size * .1, 0))
                bm.faces.new([bm.verts.new(P(*v)) for v in (base, ahead, middle + (ahead - base) * .7, tip, middle)])
        add_mesh("frond", bm, leaf_a if k % 3 else leaf_b, parent, 0, 180)
        cylinder(tuple(spine(0)), tuple(spine(.35)), .028, leaf_b, parent, .018, 6)
        cylinder(tuple(spine(.35)), tuple(spine(.8)), .018, leaf_b, parent, .006, 5)
    for k in range(5):
        a = k / 5 * math.tau
        blob(crown.x + math.cos(a) * .2, crown.y - .18, crown.z + math.sin(a) * .2, .13, material("coconut", 0x5b3b22, .7), parent, (1, 1.15, 1), 2)


def surfboard(parent):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=1)
    for vertex in bm.verts:
        x, y, z = vertex.co
        vertex.co = Vector((x * .27 * (1 - .18 * z), y * .045 + z * z * .05, z * 1.05 + 1.0))
    obj = add_mesh("board", bm, paint_yellow, parent)
    obj.data.materials.append(paint_white)
    for face in obj.data.polygons:
        face.material_index = 1 if abs(face.center.x) < .055 or abs(face.center.z - 1.35) < .07 else 0


def cooler(parent):
    box(0, .24, 0, .75, .42, .45, paint_red, parent, .04)
    box(0, .5, 0, .78, .11, .48, paint_white, parent, .035)
    for x in (-.4, .4):
        box(x, .33, 0, .03, .05, .22, paint_white, parent, .01)


def rocks(parent):
    stone = material("stone", 0x6d655c, .95)
    for x, z, size in ((0, 0, 1.3), (1.6, .5, .9), (-1.5, .4, .8), (.7, 1.3, .55), (2.6, -.3, .6)):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=size)
        for vertex in bm.verts:
            n = vertex.co.normalized()
            ridge = 1 + .16 * math.sin(n.x * 5 + size * 9) + .13 * math.sin(n.y * 7 + n.z * 4) + .06 * math.sin(n.z * 15 + n.x * 11)
            vertex.co *= ridge
            vertex.co.z *= .7
        add_mesh("rock", bm, stone, parent, 0, 28).location = P(x, .1, z)


def floodlight(parent):
    cylinder((0, -.3, 0), (0, 7.2, 0), .11, metal, parent, .07, 14)
    cylinder((0, -.1, 0), (0, .35, 0), .24, paint_teal, parent, .2, 16)
    lamp = material("lamp", 0xf4f1e6, .35)
    for row, height in enumerate((6.75, 7.25)):
        box(0, height, .1, 1.9, .07, .07, metal, parent, .01)
        for x in (-.66, 0, .66):
            box(x, height, .24, .52, .4, .2, wood_dark, parent, .03, 0, .5)
            box(x, height - .055, .345, .44, .32, .02, lamp, parent, .005, 0, .5)
    for step in range(9):
        cylinder((-.2, 1.2 + step * .6, 0), (.2, 1.2 + step * .6, 0), .018, metal, parent, segments=6)


def boat(parent):
    bm = bmesh.new()
    rows = []
    for i in range(25):
        t = i / 24
        x = -2.4 + 4.8 * t
        width = .85 * math.sin(math.pi * (.16 + .84 * (1 - t))) ** .6 * (1 if t < .97 else .4)
        sheer = .62 + .5 * t ** 3
        rows.append([bm.verts.new(P(x, y, z)) for y, z in ((sheer, -width), (.25, -width * .8), (0, -width * .25), (0, width * .25), (.25, width * .8), (sheer, width))])
    for a, b in zip(rows, rows[1:]):
        for k in range(5):
            bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
    bm.faces.new(rows[0])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    hull = add_mesh("hull", bm, paint_white, parent, 0, 30)
    activate(hull)
    modifier = hull.modifiers.new("solid", "SOLIDIFY")
    modifier.thickness = .07
    bpy.ops.object.modifier_apply(modifier="solid")
    hull.data.materials.append(paint_teal)
    for face in hull.data.polygons:
        face.material_index = 0 if face.center.z > .36 else 1
    for x in (-1.4, -.2, 1.0):
        box(x, .48, 0, .3, .05, 1.4, wood, parent, .01)


build_player()
for direction, label in ((-1, "l"), (1, "r")):
    build_arm(direction, label)
build_ball()
for label, builder in (("frame", court_frame), ("net", net), ("lines", lines), ("chair", referee_chair), ("bleacher", bleacher), ("fan", fan), ("parasol", parasol), ("lounger", lounger), ("tower", lifeguard_tower), ("bar", beach_bar), ("palm_tree", palm), ("surfboard", surfboard), ("cooler", cooler), ("rocks", rocks), ("boat", boat), ("floodlight", floodlight)):
    tidy(label, builder)

bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format="GLB", export_apply=False, export_yup=True, export_skins=True, export_animations=False, export_texcoords=False)
print("EXPORTED", OUTPUT.stat().st_size)
for obj in bpy.data.objects:
    if obj.type == "MESH":
        print(obj.name, sum(len(f.vertices) - 2 for f in obj.data.polygons))
