"""Builds the filling station and renders the site's pictures with Cycles.

blender -b --factory-startup --python art/station.py -- ASSETS OUT SHOT STATE [WIDTH] [SAMPLES]

SHOT is hero, phone or night. STATE is nofunder, wallet, or the drops made so far (0 to 3).
CREDITS.md lists the models, materials and light that ASSETS must hold.
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1 :]
ASSETS, OUT, SHOT, STATE = Path(args[0]), Path(args[1]), args[2], args[3]
WIDTH = int(args[4]) if len(args) > 4 else 1600
SAMPLES = int(args[5]) if len(args) > 5 else 64
DIRECT = STATE == "wallet"
# Wallets A, B and C stand in bays 0, 1 and 2. The example night pays B, then A, then C.
ORDER = (1, 0, 2)
PAID = () if DIRECT else ORDER if STATE == "nofunder" else ORDER[: int(STATE)]
NIGHT = SHOT == "night"
PHONE = SHOT == "phone"
BAYS = (3, 9, 15)
PUMP = -2.12
CAR = 0.79
rng = random.Random(4)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# Materials -----------------------------------------------------------------

def image(path, colour=True):
    picture = bpy.data.images.load(str(path), check_existing=True)
    if not colour:
        picture.colorspace_settings.name = "Non-Color"
    return picture


class Shader:
    """A material with a principled shader and short ways to wire nodes into it."""

    def __init__(self, name, **values):
        self.material = bpy.data.materials.new(name)
        self.material.use_nodes = True
        self.nodes = self.material.node_tree.nodes
        self.link = self.material.node_tree.links.new
        self.bsdf = next(n for n in self.nodes if n.type == "BSDF_PRINCIPLED")
        for key, value in values.items():
            self.bsdf.inputs[key.replace("_", " ")].default_value = value

    def add(self, kind, **settings):
        node = self.nodes.new(kind)
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def mapping(self, scale, space="Object"):
        node = self.add("ShaderNodeMapping")
        node.inputs["Scale"].default_value = scale if isinstance(scale, tuple) else (scale,) * 3
        self.link(self.add("ShaderNodeTexCoord").outputs[space], node.inputs["Vector"])
        return node.outputs[0]

    def scan(self, name, kind, vector):
        node = self.add("ShaderNodeTexImage", image=image(ASSETS / f"tex/{name}_{kind}.jpg", kind == "Diffuse"), projection="BOX", projection_blend=0.2)
        self.link(vector, node.inputs["Vector"])
        return node.outputs["Color"]

    def noise(self, vector, scale, detail=6.0, low=0.4, high=0.6):
        node = self.add("ShaderNodeTexNoise")
        node.inputs["Scale"].default_value = scale
        node.inputs["Detail"].default_value = detail
        self.link(vector, node.inputs["Vector"])
        return self.span(node.outputs["Fac"], low, high, 0, 1)

    def span(self, value, a, b, c, d):
        node = self.add("ShaderNodeMapRange")
        for index, number in enumerate((a, b, c, d), 1):
            node.inputs[index].default_value = number
        self.link(value, node.inputs[0])
        return node.outputs[0]

    def mix(self, factor, a, b, blend="MIX"):
        node = self.add("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        for socket, value in ((node.inputs[0], factor), (node.inputs[6], a), (node.inputs[7], b)):
            if isinstance(value, bpy.types.NodeSocket):
                self.link(value, socket)
            else:
                socket.default_value = value
        return node.outputs[2]

    def bump(self, height, strength, distance=0.02, normal=None):
        node = self.add("ShaderNodeBump")
        node.inputs["Distance"].default_value = distance
        if isinstance(strength, bpy.types.NodeSocket):
            self.link(strength, node.inputs["Strength"])
        else:
            node.inputs["Strength"].default_value = strength
        self.link(height, node.inputs["Height"])
        if normal:
            self.link(normal, node.inputs["Normal"])
        return node.outputs[0]

    def set(self, **sockets):
        for key, value in sockets.items():
            self.link(value, self.bsdf.inputs[key.replace("_", " ")])
        return self.material


def grey(value, alpha=1.0):
    return (value, value * 1.01, value * 1.03, alpha)


def worn(name, colour, metallic, rough, spread=0.12, coat=0.0, scan="metal_plate", dirt=0.8):
    """Painted or bare metal whose shine changes with grime and handling."""
    s = Shader(name, Base_Color=colour, Metallic=metallic, Coat_Weight=coat, Coat_Roughness=0.12)
    vector = s.mapping(0.7)
    grime = s.scan(scan, "Rough", vector)
    streaks = s.noise(s.mapping((2.2, 2.2, 0.25)), 2.4, low=0.45, high=0.85)
    stained = s.mix(streaks, colour, tuple(c * dirt for c in colour[:3]) + (1,))
    return s.set(Roughness=s.span(grime, 0.2, 0.8, rough - spread, rough + spread), Base_Color=stained, Normal=s.bump(grime, 0.05, 0.004))


def brushed(name, value, rough):
    s = Shader(name, Base_Color=grey(value), Metallic=1.0, Anisotropic=0.55)
    lines = s.noise(s.mapping((1.2, 1.2, 90)), 3, 8, 0.3, 0.7)
    hands = s.noise(s.mapping(1), 1.7, 8, 0.4, 0.68)
    drips = s.noise(s.mapping((5, 5, 0.18)), 1.6, 6, 0.5, 0.72)
    base = s.mix(drips, grey(value), grey(value * 0.78))
    level = s.mix(hands, grey(rough - 0.03), grey(rough + 0.08))
    return s.set(Base_Color=base, Roughness=level, Normal=s.bump(lines, 0.06, 0.002))


def glow(name, colour, strength):
    return Shader(name, Base_Color=(0, 0, 0, 1), Emission_Color=colour, Emission_Strength=strength).material


def picture(name, path, strength):
    s = Shader(name, Roughness=0.08, Base_Color=(0.004, 0.004, 0.005, 1), Emission_Strength=strength, Coat_Weight=1.0)
    node = s.add("ShaderNodeTexImage", image=image(path))
    s.link(s.add("ShaderNodeTexCoord").outputs["UV"], node.inputs["Vector"])
    return s.set(Emission_Color=node.outputs[0])


def ground_material(name, scan, size, tint, joints=False):
    """Scanned ground with rain on it: damp where it is high, still water where it is low."""
    s = Shader(name, Specular_IOR_Level=0.5)
    vector = s.mapping(1 / size)
    world = s.mapping(1)
    height = s.scan(scan, "Displacement", vector)
    pools = s.noise(world, 0.32, 3, *((0.52, 0.6) if NIGHT else (0.4, 0.49)))
    damp = s.noise(world, 0.9, 6, 0.3, 0.7)
    colour = s.mix(1.0, s.scan(scan, "Diffuse", vector), tint, "MULTIPLY")
    colour = s.mix(pools, colour, s.mix(1.0, colour, grey(0.45), "MULTIPLY"))
    dry = s.span(s.scan(scan, "Rough", vector), 0.2, 1, *((0.16, 0.5) if NIGHT else (0.07, 0.26)))
    rough = s.mix(pools, s.mix(damp, dry, grey(0.13 if NIGHT else 0.06)), grey(0.02))
    if joints:
        brick = s.add("ShaderNodeTexBrick", offset=0.0)
        for key, value in {"Scale": 1, "Mortar Size": 0.012, "Mortar Smooth": 0.4, "Brick Width": 3, "Row Height": 3}.items():
            brick.inputs[key].default_value = value
        s.link(world, brick.inputs["Vector"])
        colour = s.mix(brick.outputs["Fac"], colour, grey(0.012))
    return s.set(Base_Color=colour, Roughness=rough, Normal=s.bump(height, s.span(pools, 0, 1, 0.55, 0.015), 0.03))


steel = brushed("steel", 0.55, 0.27)
dark_steel = worn("dark steel", grey(0.12), 0.8, 0.42)
fascia = worn("fascia", grey(0.62), 0.1, 0.36, 0.08, 0.3, dirt=0.9)
soffit = worn("soffit", grey(0.5), 0.0, 0.5)
cabinet = worn("cabinet", grey(0.035), 0.2, 0.34, 0.12, 0.4)
trim = Shader("trim", Base_Color=grey(0.012), Roughness=0.42).material
rubber = Shader("rubber", Base_Color=grey(0.01), Roughness=0.62).material
glass = Shader("glass", Base_Color=(0.9, 0.94, 0.94, 1), Roughness=0.0, IOR=1.45, Transmission_Weight=1.0).material
concrete = ground_material("forecourt", "concrete_floor_worn_001", 3.2, grey(0.55), True)
asphalt = ground_material("asphalt", "asphalt_02", 2.6, grey(0.5))
kerb = worn("kerb", grey(0.3), 0.0, 0.7, 0.12, scan="concrete_floor_worn_001")
wall = worn("wall", grey(0.12), 0.0, 0.7, scan="concrete_wall_008")
orange_hose = Shader("orange hose", Base_Color=(0.95, 0.165, 0.012, 1), Roughness=0.36, Coat_Weight=0.25, Coat_Roughness=0.3).material
white_hose = Shader("white hose", Base_Color=(0.74, 0.75, 0.76, 1), Roughness=0.38, Coat_Weight=0.2).material


# Shapes --------------------------------------------------------------------

def place(data, name, material, at=(0, 0, 0), parent=None):
    item = bpy.data.objects.new(name, data)
    scene.collection.objects.link(item)
    item.location = at
    item.parent = parent
    if material:
        data.materials.append(material)
    return item


def smooth(item, angle=0.6):
    for polygon in item.data.polygons:
        polygon.use_smooth = True
    item.data.set_sharp_from_angle(angle=angle)
    return item


def box(size, at, material, bevel=0.012, parent=None):
    x, y, z = (side / 2 for side in size)
    corners = [(sx * x, sy * y, sz * z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    mesh = bpy.data.meshes.new("box")
    mesh.from_pydata(corners, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    item = place(mesh, "box", material, at, parent)
    if bevel:
        edge = item.modifiers.new("bevel", "BEVEL")
        edge.width, edge.segments, edge.harden_normals = min(bevel, min(size) * 0.45), 4, True
        smooth(item, 1.2)
    return item


def screen(size, at, material, parent=None):
    x, z = size[0] / 2, size[1] / 2
    mesh = bpy.data.meshes.new("screen")
    mesh.from_pydata([(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z)], [], [(0, 1, 2, 3)])
    layer = mesh.uv_layers.new()
    for loop, uv in zip(layer.data, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop.uv = uv
    return place(mesh, "screen", material, at, parent)


def lathe(profile, at, material, steps=96, parent=None):
    points = [(r * math.cos(a), r * math.sin(a), z) for r, z in profile for a in (math.tau * i / steps for i in range(steps))]
    faces = [(j * steps + i, j * steps + (i + 1) % steps, (j + 1) * steps + (i + 1) % steps, (j + 1) * steps + i) for j in range(len(profile) - 1) for i in range(steps)]
    mesh = bpy.data.meshes.new("lathe")
    mesh.from_pydata(points, [], faces)
    return smooth(place(mesh, "lathe", material, at, parent), 0.7)


def rod(a, b, radius, material, parent=None, bevel=0.004):
    a, b = Vector(a), Vector(b)
    length = (b - a).length
    edge = min(bevel, radius * 0.4)
    item = lathe([(0.0001, 0), (radius - edge, 0), (radius, edge), (radius, length - edge), (radius - edge, length), (0.0001, length)], a, material, 40, parent)
    item.rotation_mode = "QUATERNION"
    item.rotation_quaternion = (b - a).to_track_quat("Z", "Y")
    return item


def tube(points, radius, material, tight=False):
    curve = bpy.data.curves.new("tube", "CURVE")
    curve.dimensions, curve.bevel_depth, curve.bevel_resolution, curve.resolution_u, curve.use_fill_caps = "3D", radius, 8, 24, True
    line = curve.splines.new("BEZIER")
    line.bezier_points.add(len(points) - 1)
    for knot, point in zip(line.bezier_points, points):
        knot.co = point
        knot.handle_left_type = knot.handle_right_type = "VECTOR" if tight else "AUTO"
    item = place(curve, "tube", material)
    if not tight:
        # A hose lies on the ground and never sinks into it.
        bpy.context.view_layer.update()
        for knot in line.bezier_points:
            before, after = knot.handle_left.copy(), knot.handle_right.copy()
            knot.handle_left_type = knot.handle_right_type = "FREE"
            before.z, after.z = max(before.z, radius + 0.012), max(after.z, radius + 0.012)
            knot.handle_left, knot.handle_right = before, after
    return item


def scanned(name, at, turn=0.0, size=1.0):
    """One model from Poly Haven, stood on the ground."""
    with bpy.data.libraries.load(str(ASSETS / f"mod/{name}/{name}.blend")) as (source, target):
        target.objects = source.objects
    parts = [o for o in target.objects if o and o.type == "MESH" and "LOD" not in o.name.upper().replace("LOD0", "")]
    root = bpy.data.objects.new(name, None)
    scene.collection.objects.link(root)
    for part in target.objects:
        if part and (part in parts or part.type == "EMPTY"):
            scene.collection.objects.link(part)
            if part.parent is None:
                part.parent = root
    root.location, root.rotation_euler, root.scale = at, (0, 0, turn), (size,) * 3
    return root


# Cars ----------------------------------------------------------------------

def load_car():
    """Mike Pan's CC0 coupe without its badges, with our own paint, as a collection to instance."""
    brand = ("Roundel", "MStreak", "kidneyChrome", "TireRoundel")
    with bpy.data.libraries.load(str(ASSETS / "car/coupe.blend")) as (source, target):
        target.objects = [n for n in source.objects if n not in ("Floor", "Light", "1M", "carController") and not n.startswith(("Camera", "carRig"))]
    whole, wheel, brake = (bpy.data.collections.new(n) for n in ("car", "wheel", "brake"))
    for part in target.objects:
        if part.name.startswith(brand):
            continue
        home = brake if part.name in ("brakeAssembly", "Cube") else wheel if part.name.startswith("Tire") and part.type == "MESH" else whole
        if part.type == "EMPTY":
            part.instance_collection = brake if part.name.startswith("Brake") else wheel
        home.objects.link(part)
    for spot in (wheel, brake):
        spot.instance_offset = (1.62, -0.05, 0.45)
    paint = Shader("paint", Metallic=0.55, Coat_Weight=1.0, Coat_Roughness=0.025)
    colour = paint.add("ShaderNodeAttribute", attribute_name="paint", attribute_type="INSTANCER").outputs["Color"]
    split = paint.add("ShaderNodeSeparateXYZ")
    paint.link(paint.add("ShaderNodeNewGeometry").outputs["Position"], split.inputs[0])
    splash = paint.mix(1.0, paint.span(split.outputs[2], 0.18, 0.75, 0.75, 0), paint.noise(paint.mapping(1), 5, 8, 0.35, 0.7), "MULTIPLY")
    paint.set(Base_Color=paint.mix(splash, colour, (0.05, 0.045, 0.04, 1)), Roughness=paint.span(splash, 0, 1, 0.34, 0.75))
    shell = bpy.data.objects["carShell"]
    shell.data.materials[0] = paint.material
    window = Shader("tinted glass", Base_Color=(0.12, 0.13, 0.14, 1), Roughness=0.0, IOR=1.45, Transmission_Weight=0.9).material
    bpy.data.objects["Window"].data.materials[0] = window
    for name in ("plate",):
        for slot in range(len(bpy.data.objects[name].data.materials)):
            bpy.data.objects[name].data.materials[slot] = trim
    return whole


car = load_car()


def park(x, y, colour, facing=1):
    """A car whose nose points right (1) or left (-1). Returns the place of its fuel flap."""
    item = bpy.data.objects.new("parked", None)
    scene.collection.objects.link(item)
    item.instance_type, item.instance_collection = "COLLECTION", car
    # Mirrored, not turned, so the side with the flap always faces the camera.
    item.scale = (-facing * CAR, CAR, CAR)
    item.location = (x, y, -0.005)
    item["paint"] = colour
    return Vector((x - facing * 1.55, y - 0.93, 0.93))


def nozzle(flap, turn=True):
    """A fuel nozzle seated in a flap. Returns where the hose leaves it."""
    root = bpy.data.objects.new("nozzle", None)
    scene.collection.objects.link(root)
    root.location = flap
    root.rotation_euler = (math.radians(-28), 0, math.radians(-34 if turn else 16))
    rod((0, 0.12, 0), (0, -0.1, 0), 0.014, steel, root)
    rod((0, -0.08, 0), (0, -0.13, 0), 0.04, rubber, root)
    box((0.06, 0.26, 0.085), (0, -0.25, 0), trim, 0.028, root)
    box((0.045, 0.2, 0.05), (0, -0.46, 0.0), trim, 0.022, root)
    box((0.022, 0.24, 0.014), (0, -0.4, -0.11), steel, 0.005, root)
    box((0.022, 0.014, 0.1), (0, -0.52, -0.065), steel, 0.005, root)
    box((0.02, 0.2, 0.014), (0, -0.38, -0.065), steel, 0.005, root)
    lathe([(0.0001, -0.002), (0.11, -0.002), (0.115, 0.003), (0.11, 0.008), (0.0001, 0.008)], flap + Vector((-0.0, 0.03, 0)), rubber).rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.view_layer.update()
    return root.matrix_world @ Vector((0, -0.55, 0))


# The station ---------------------------------------------------------------

def build_ground():
    bpy.ops.mesh.primitive_plane_add(size=600)
    bpy.context.object.data.materials.append(asphalt)
    box((20.4, 13, 0.02), (9.05, 1.6, 0.0), concrete, 0.004)
    chalk = worn("road paint", grey(0.55), 0.0, 0.55, scan="asphalt_02")
    for x in (0, 6, 12, 18):
        box((0.1, 4.6, 0.004), (x, -2.4, 0.0115), chalk, 0)
    for x in (6, 12):
        box((0.5, 0.5, 0.01), (x + 1.4, -3.3, 0.009), dark_steel, 0.004)
        for i in range(7):
            box((0.42, 0.03, 0.012), (x + 1.4, -3.5 + i * 0.066, 0.01), trim, 0.003)


def build_roof():
    for i in range(6):
        box((3.008, 0.06, 0.62), (1.55 + i * 3.016, -0.5, 4.86), fascia, 0.012)
    for x in (0.02, 18.12):
        box((0.06, 6, 0.62), (x, 2.5, 4.86), fascia, 0.012)
    box((18.0, 6, 0.4), (9.07, 2.52, 4.86), trim, 0)
    for i in range(18):
        for j in range(6):
            box((0.996, 0.996, 0.03), (0.57 + i, 0.05 + j, 4.6), soffit, 0.004)
    lamp = glow("led", (0.93, 0.965, 1, 1) if NIGHT else (1, 0.83, 0.62, 1), 32 if NIGHT else 52)
    for x in BAYS:
        for y in (0.55, 3.55):
            for dx in (-1.5, 0, 1.5):
                box((0.74, 0.74, 0.03), (x + dx, y, 4.575), steel, 0.01)
                box((0.62, 0.62, 0.012), (x + dx, y, 4.557), lamp, 0)
    box((18.1, 0.05, 0.05), (9.07, -0.5, 4.53), trim, 0.01)
    for x in (0.5, 6, 12, 17.6):
        box((0.34, 0.34, 4.55), (x, 2.0, 2.28), steel, 0.03)
        box((0.5, 0.5, 0.05), (x, 2.0, 0.035), dark_steel, 0.01)
    letters = bpy.data.curves.new("name", "FONT")
    letters.font = bpy.data.fonts.load(str(ASSETS / "sign/red-hat-display.ttf"))
    letters.body, letters.size, letters.extrude, letters.bevel_depth, letters.bevel_resolution = "Nofunder", 0.44, 0.018, 0.004, 3
    sign = place(letters, "name", glow("sign", (1, 0.95, 0.88, 1), 1.4), (0.4, -0.556, 4.71))
    # Light from the letters on their own panel reads as blur at screen size.
    sign.visible_diffuse = sign.visible_glossy = False
    sign.rotation_euler = (math.pi / 2, 0, 0)


def build_pump(x, paid):
    y = 0.35
    box((1.7, 1.5, 0.16), (x + 0.05, y, 0.08), kerb, 0.03)
    box((1.72, 1.52, 0.03), (x + 0.05, y, 0.145), steel, 0.01)
    for side in (-0.68, 0.78):
        rod((x + side, y - 0.55, 0.16), (x + side, y - 0.55, 0.95), 0.05, steel, bevel=0.02)
    box((0.98, 0.6, 0.86), (x, y, 0.6), cabinet, 0.02)
    box((0.86, 0.02, 0.7), (x, y - 0.3, 0.6), steel, 0.008)
    box((0.1, 0.02, 0.025), (x + 0.3, y - 0.315, 0.86), trim, 0.006)
    box((0.9, 0.5, 0.12), (x, y, 1.08), trim, 0.01)
    box((1.04, 0.62, 1.24), (x, y, 1.75), cabinet, 0.035)
    box((0.9, 0.03, 0.72), (x, y - 0.31, 1.95), trim, 0.012)
    screen((0.82, 0.6), (x, y - 0.3275, 1.965), picture(f"amount {x}", ASSETS / f"sign/{'s0020' if paid else 's0000'}.png", 2.6))
    box((0.2, 0.03, 0.24), (x - 0.26, y - 0.31, 1.36), dark_steel, 0.01)
    for row in range(4):
        for column in range(3):
            box((0.034, 0.02, 0.034), (x - 0.31 + column * 0.05, y - 0.33, 1.44 - row * 0.05), steel, 0.006)
    box((0.34, 0.03, 0.2), (x + 0.2, y - 0.31, 1.37), trim, 0.01)
    box((0.22, 0.04, 0.012), (x + 0.2, y - 0.325, 1.37), steel, 0.004)
    box((0.14, 0.34, 0.5), (x + 0.57, y - 0.05, 1.45), trim, 0.03)
    rod((x + 0.55, y, 2.24), (x + 0.75, y, 2.24), 0.045, steel)


def build_shop():
    y = 9.0
    box((20, 0.3, 4.4), (9.4, y + 5, 2.2), wall, 0)
    for x in (-0.6, 19.4):
        box((0.3, 5, 3.7), (x, y + 2.5, 1.85), wall, 0.01)
    box((20.6, 5.6, 0.32), (9.4, y + 2.4, 3.72), fascia, 0.02)
    box((20.2, 0.3, 0.75), (9.4, y, 3.2), dark_steel, 0.02)
    box((20, 0.24, 0.42), (9.4, y, 0.21), wall, 0.01)
    box((19.6, 5, 0.04), (9.4, y + 2.5, 0.1), soffit, 0)
    for i in range(11):
        box((0.07, 0.12, 2.5), (-0.4 + i * 1.96, y, 1.6), trim, 0.008)
    box((19.7, 0.02, 2.44), (9.4, y + 0.02, 1.6), glass, 0)
    lamp = glow("shop light", (1, 0.93, 0.84, 1), 14 if NIGHT else 20)
    for i in range(6):
        box((2.2, 0.18, 0.04), (1.4 + i * 3.2, y + 1.6, 3.0), lamp, 0)
        box((2.2, 0.18, 0.04), (1.4 + i * 3.2, y + 3.6, 3.0), lamp, 0)
    goods = [Shader(f"goods {i}", Base_Color=c, Roughness=0.4).material for i, c in enumerate((grey(0.35), grey(0.14), grey(0.05), (0.2, 0.13, 0.09, 1), (0.08, 0.12, 0.17, 1), (0.26, 0.23, 0.17, 1), (0.1, 0.14, 0.1, 1)))]
    for row, depth in ((1.3, 3), (3.2, 4), (4.6, 5)):
        for unit in range(8):
            x0 = 0.6 + unit * 2.3 + (row == 3.2) * 0.4
            box((1.96, 0.04, 1.5 + depth * 0.1), (x0 + 0.9, y + row + 0.2, 0.9), dark_steel, 0.005)
            for shelf in range(depth):
                z = 0.42 + shelf * 0.36
                box((1.96, 0.36, 0.025), (x0 + 0.9, y + row, z), steel, 0.004)
                x = x0
                while x < x0 + 1.75:
                    kind, w, h = rng.choice(goods), rng.uniform(0.06, 0.16), rng.uniform(0.14, 0.31)
                    if rng.random() > 0.04:
                        for copy in range(rng.randint(1, 3)):
                            if x + w < x0 + 1.85:
                                box((w * 0.94, 0.2, h), (x + w / 2, y + row - 0.04, z + 0.013 + h / 2), kind, 0.01)
                                x += w
                    x += 0.03


def build_tank(at, size=1.0, piped=True):
    root = bpy.data.objects.new("tank", None)
    scene.collection.objects.link(root)
    root.location, root.scale = at, (size,) * 3
    profile = [(0.0001, 0.52)]
    profile += [(math.sin(a) ** 0.75, 0.98 - 0.46 * math.cos(a)) for a in (i * math.pi / 2 / 24 for i in range(2, 25))]
    profile += [(1, z) for z in (1.4, 1.42, 2.2, 2.9, 3.3, 3.52)]
    profile += [(math.cos(a) ** 0.75, 3.54 + 0.5 * math.sin(a)) for a in (i * math.pi / 2 / 24 for i in range(1, 24))]
    lathe(profile + [(0.0001, 4.04)], (0, 0, 0), steel, 160, root)
    for z in (1.0, 2.26, 3.52):
        lathe([(0.998, z - 0.012), (1.006, z - 0.006), (1.008, z), (1.006, z + 0.006), (0.998, z + 0.012)], (0, 0, 0), dark_steel if z == 2.26 else steel, 160, root)
    for a in (math.pi / 4 + i * math.pi / 2 for i in range(4)):
        x, y = 0.8 * math.cos(a), 0.8 * math.sin(a)
        rod((x, y, 0.03), (x, y, 1.0), 0.07, steel, root)
        box((0.3, 0.3, 0.03), (x, y, 0.02), dark_steel, 0.006, root)
    box((2.6, 2.4, 0.12), (0, 0, 0.03), kerb, 0.02, root)
    # The badge follows the wall of the tank, like a plate riveted to it.
    s = picture("near", ASSETS / "sign/near.png", 0.16)
    shader = next(n for n in s.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    s.node_tree.links.new(next(n for n in s.node_tree.nodes if n.type == "TEX_IMAGE").outputs[0], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = 0.3
    shader.inputs["Coat Weight"].default_value = 0.4
    n, wide, tall, middle = 24, 0.62, 0.62, -math.pi / 2 - 0.22
    ring = [(middle - wide / 2 + wide * i / n) for i in range(n + 1)]
    mesh = bpy.data.meshes.new("badge")
    mesh.from_pydata([(1.012 * math.cos(a), 1.012 * math.sin(a), z) for z in (2.52, 2.52 + tall) for a in ring], [], [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)])
    layer = mesh.uv_layers.new()
    for polygon in mesh.polygons:
        for loop, (u, v) in zip(polygon.loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))):
            layer.data[loop].uv = ((polygon.index + u) / n, v)
    place(mesh, "badge", s, parent=root)
    # The sight glass: two fittings, a tube, and what is left in it.
    gx, gy = 0.52, -0.96
    level = 0.0 if DIRECT else 1 - 0.21 * len(PAID)
    for z in (1.35, 3.25):
        box((0.12, 0.2, 0.1), (gx, gy + 0.03, z), dark_steel, 0.015, root)
    rod((gx, gy - 0.02, 1.38), (gx, gy - 0.02, 3.22), 0.036, glass, root)
    box((0.15, 0.03, 1.8), (gx, gy + 0.05, 2.3), trim, 0.01, root)
    if level:
        rod((gx, gy - 0.02, 1.4), (gx, gy - 0.02, 1.4 + 1.8 * level), 0.027, glow("level", (0.95, 0.98, 1, 1), 2.2), root)
    lathe([(0.0001, 0), (0.26, 0), (0.26, 0.05), (0.3, 0.05), (0.3, 0.09), (0.0001, 0.09)], (0, 0, 4.0), steel, 64, root)
    if piped:
        x, y, _ = at
        tube([(x, y, 4.05), (x, y, 4.3), (x + 0.12, y, 4.42), (0.6, y, 4.42), (16.6, y, 4.42)], 0.05, steel)
        for bay in BAYS:
            tube([(bay + PUMP, y, 4.42), (bay + PUMP, y - 0.12, 4.4), (bay + PUMP, y - 0.25, 4.2), (bay + PUMP, y - 0.25, 2.3)], 0.045, steel, True)
            rod((bay + PUMP - 0.09, y, 4.42), (bay + PUMP + 0.09, y, 4.42), 0.075, dark_steel)
    return root


def inlet(at, size):
    """The filling port at the foot of the tank."""
    x, y, _ = at
    a = Vector((x - 0.5 * size, y - 0.75 * size, 1.05 * size))
    b = a + Vector((-0.12, -0.24, 0))
    rod(a, b, 0.05, steel)
    rod(b, b + (b - a) * 0.3, 0.07, dark_steel)
    return b + (b - a) * 0.3


# Payments ------------------------------------------------------------------

def fuel(bay, flap):
    x = bay + PUMP
    end = nozzle(flap)
    return tube([(x + 0.75, 0.35, 2.24), (x + 0.86, 0.2, 2.1), (x + 0.8, -0.2, 1.3), (x + 0.46, -1.0, 0.38), (x + 0.72, -2.05, 0.16), (end.x - 0.12, end.y - 0.12, 0.45), end], 0.034, orange_hose)


def hang(bay):
    """A pump at rest: the hose hangs and the nozzle sits in its holster."""
    x = bay + PUMP
    box((0.07, 0.1, 0.32), (x + 0.665, 0.2, 1.5), trim, 0.025)
    tube([(x + 0.75, 0.35, 2.24), (x + 0.88, 0.3, 2.1), (x + 0.98, 0.16, 1.2), (x + 0.86, 0.05, 0.5), (x + 0.74, 0.08, 0.75), (x + 0.68, 0.16, 1.35)], 0.034, orange_hose if not DIRECT else rubber)


def lay(start, flap, i):
    """A white hose along the ground from your car to a new wallet."""
    out, end = nozzle(start), nozzle(flap)
    if PHONE:
        x = 8.0 + i * 0.35
        along = [(out.x + 0.6, -12.5 - i * 0.2, 0.05), (x - 0.5, -11.9 - i * 0.2, 0.05), (x, -9.2, 0.05), ((x + end.x) / 2, -6.2 + i * 0.5, 0.05)]
    else:
        lane = -4.4 + i * 0.42
        along = [(out.x + 0.5, (out.y + lane) / 2 - 0.1, 0.05)] + [(out.x + (end.x - out.x) * t, lane + 0.1 * math.sin(5 * t + lane), 0.05) for t in (0.2, 0.5, 0.8)]
    return tube([out, (out.x + 0.12, out.y - 0.25, 0.35), *along, (end.x - 0.4, end.y - 0.55, 0.05), (end.x - 0.03, end.y - 0.3, 0.42), end], 0.036, white_hose)


build_ground()
build_roof()
build_shop()
for i, bay in enumerate(BAYS):
    build_pump(bay + PUMP, i in PAID)
flaps = [park(bay + 0.95, -0.75, colour) for bay, colour in zip(BAYS, ((0.16, 0.17, 0.185), (0.035, 0.038, 0.044), (0.33, 0.34, 0.355)))]
you_at = (5.0, -10.4) if PHONE else (-5.75, -0.95)
yours = park(*you_at, (0.68, 0.69, 0.7) if NIGHT else (0.4, 0.41, 0.42), -1)
tank_at, tank_size = ((11.3, -8.4, 0), 0.62) if PHONE else ((-1.5, 0.75, 0), 1.0)
build_tank(tank_at, tank_size, not PHONE)
payments = []
if DIRECT:
    for i, flap in enumerate(flaps):
        hang(BAYS[i])
        payments.append(lay(yours, flap, i))
else:
    for i, flap in enumerate(flaps):
        payments.append(fuel(BAYS[i], flap)) if i in PAID else hang(BAYS[i])
    start, end = nozzle(yours), inlet(tank_at, tank_size)
    tube([start, (start.x + 0.15, start.y - 0.25, 0.4), (start.x + 0.55, start.y - 0.3, 0.045), ((start.x + end.x) / 2 + 0.2, start.y - 0.1, 0.045), (end.x - 0.4, end.y - 0.7, 0.05), (end.x - 0.12, end.y - 0.35, 0.3 * tank_size + 0.1), end], 0.04, white_hose)

scanned("metal_trash_can", (6.75, 1.7, 0.01), 0.3)
scanned("korean_fire_extinguisher_01", (12.42, 1.75, 0.01), 0.4)
scanned("exterior_aircon_unit", (-1.6, 9.6, 0), 0.0)
for x, y in ((-14, 17), (24, 15), (33, 26), (-26, 30)):
    rod((x, y, 0), (x, y, 6.6), 0.07, dark_steel)
    rod((x, y, 6.55), (x, y - 1.5, 6.75), 0.045, dark_steel)
    box((0.3, 0.75, 0.09), (x, y - 1.8, 6.76), dark_steel, 0.03)
    box((0.2, 0.5, 0.02), (x, y - 1.8, 6.71), glow("street light", (1, 0.9, 0.78, 1), 40), 0)
    bpy.ops.object.light_add(type="SPOT", location=(x, y - 1.8, 6.6))
    lamp = bpy.context.object.data
    lamp.energy, lamp.shadow_soft_size, lamp.color, lamp.spot_size, lamp.spot_blend = 900, 0.2, (1, 0.9, 0.78), 2.3, 0.8
box((400, 0.3, 1.3), (4, 40, 0.65), wall, 0.02)

# Light and camera ----------------------------------------------------------

world = bpy.data.worlds.new("dusk")
scene.world = world
world.use_nodes = True
nodes, link = world.node_tree.nodes, world.node_tree.links.new
back = next(n for n in nodes if n.type == "BACKGROUND")
sky = nodes.new("ShaderNodeTexEnvironment")
sky.image = image(ASSETS / "hdri/night_bridge.hdr")
turn = nodes.new("ShaderNodeMapping")
turn.inputs["Rotation"].default_value = (0, 0, math.radians(330 if NIGHT else 278))
link(nodes.new("ShaderNodeTexCoord").outputs["Generated"], turn.inputs[0])
link(turn.outputs[0], sky.inputs[0])
drain = nodes.new("ShaderNodeHueSaturation")
drain.inputs["Saturation"].default_value = 0.12
link(sky.outputs[0], drain.inputs["Color"])
cool = nodes.new("ShaderNodeMix")
cool.data_type, cool.blend_type = "RGBA", "MULTIPLY"
cool.inputs[0].default_value = 1
cool.inputs[7].default_value = (0.86, 0.95, 1.1, 1)
link(drain.outputs[0], cool.inputs[6])
link(cool.outputs[2], back.inputs[0])
back.inputs[1].default_value = 0.1 if NIGHT else 0.055

# One large soft key from the front left, as if from a tall forecourt lamp.
bpy.ops.object.light_add(type="AREA", location=(-10, -14, 11))
key = bpy.context.object
key.data.size, key.data.energy, key.data.color = 5, 500 if NIGHT else 750, (0.93, 0.96, 1)
key.visible_glossy = False
bpy.ops.object.light_add(type="AREA", location=(-17, -5, 5))
edge = bpy.context.object
edge.data.shape, edge.data.size, edge.data.size_y, edge.data.energy = "RECTANGLE", 2, 9, 260
edge.rotation_euler = (Vector((-2, 0, 2)) - edge.location).to_track_quat("-Z", "Y").to_euler()
key.rotation_euler = (Vector((-2, 0, 0.8)) - key.location).to_track_quat("-Z", "Y").to_euler()

camera = bpy.data.cameras.new("camera")
view = bpy.data.objects.new("camera", camera)
scene.collection.objects.link(view)
scene.camera = view
camera.sensor_width = 36
if NIGHT:
    view.location = (-6.6, -8.6, 1.75)
    view.rotation_euler = (Vector((4.6, 0.2, 1.75)) - view.location).to_track_quat("-Z", "Y").to_euler()
    camera.lens = 34
    camera.shift_y = 0.02
    camera.dof.focus_distance = 9.5
    camera.dof.aperture_fstop = 1.6
    shape = 2.5
else:
    # Seen flat on from far away, so one metre at the front of the roof is the same everywhere and a column of the table stands over its bay.
    left, right, low, high, eye, distance = (-1.0, 19.1, -5.7, 8.4, 4.3, 30) if PHONE else (-19.9, 30.1, -2.8, 8.2, 2.05, 32)
    across = right - left
    view.location = ((left + right) / 2, -0.53 - distance, eye)
    view.rotation_euler = (math.pi / 2, 0, 0)
    camera.lens = 36 * distance / across
    camera.shift_y = ((low + high) / 2 - eye) / across
    camera.dof.focus_distance = distance - (7 if PHONE else 0)
    camera.dof.aperture_fstop = 1.6 if PHONE else 0.5
    shape = across / (high - low)
camera.dof.use_dof = True

scene.render.engine = "CYCLES"
preferences = bpy.context.preferences.addons["cycles"].preferences
preferences.compute_device_type = "METAL"
preferences.get_devices()
for device in preferences.devices:
    device.use = True
scene.cycles.device = "GPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.denoising_prefilter = "ACCURATE"
scene.cycles.sample_clamp_indirect = 6
scene.render.resolution_x = WIDTH
scene.render.resolution_y = round(WIDTH / shape)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = 0.8
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = str(OUT / f"{SHOT}-{STATE}.png")
bpy.ops.render.render(write_still=True)

# Where each payment runs in the picture, in thousandths of its width, so the page can trace it.
if not NIGHT:
    traces = []
    for hose in payments:
        mesh = hose.data.copy()
        mesh.bevel_depth = 0
        line = bpy.data.meshes.new_from_object(place(mesh, "line", None))
        seen = [world_to_camera_view(scene, view, vertex.co) for vertex in line.vertices][::6]
        traces.append("M" + "L".join(f"{p.x * 1000:.1f} {(1 - p.y) * 1000 / shape:.1f}" for p in seen))
    (OUT / f"{SHOT}-{STATE}.json").write_text(json.dumps(traces))
