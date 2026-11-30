"""Builds the whole couch-game scene in Blender and exports it as GLB.

Run with Blender's Python (bpy module or `blender -b -P build_scene.py`).
Blender coords: Z up, the man faces -Y (towards the game camera).
Nodes animated by the game: ArmRShoulder, ArmRElbow, HandR, HeadJoint, Belly, Can.
"""
import math
import os
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.join(HERE, "..", "assets", "scene.glb")
OUT_BLEND = os.path.join(HERE, "scene.blend")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------- helpers ----------
def mat(name, rgb, rough=0.7, metal=0.0, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 1.0
    return m


def finish(obj, name, material, parent=None, smooth=True):
    obj.name = name
    obj.data.materials.append(material)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if parent:
        attach(obj, parent)
    return obj


def attach(obj, parent):
    bpy.context.view_layer.update()
    obj.parent = parent
    obj.matrix_parent_inverse = parent.matrix_world.inverted()


def sphere(name, loc, scale, material, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=16, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = scale if isinstance(scale, (tuple, list)) else (scale,) * 3
    return finish(o, name, material, parent)


def box(name, loc, size, material, parent=None, bevel=0.03, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3
    return finish(o, name, material, parent, smooth=bool(bevel))


def cyl(name, loc, radius, depth, material, parent=None, rot=(0, 0, 0), verts=28):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.object, name, material, parent)


def limb(name, p0, p1, radius, material, parent=None):
    """Capsule between two points."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=radius, depth=d.length, location=(p0 + p1) / 2)
    o = bpy.context.object
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    finish(o, name, material, parent)
    sphere(name + "A", p0, radius * 1.04, material, parent)
    sphere(name + "B", p1, radius * 1.04, material, parent)
    return o


def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)
    if parent:
        attach(e, parent)
    return e


# ---------- materials ----------
SKIN = mat("Skin", (0.80, 0.56, 0.42), 0.6)
SHIRT = mat("TankTop", (0.93, 0.93, 0.90), 0.9)
BRIEF_BLUE = mat("BriefsBlue", (0.05, 0.22, 0.75), 0.8)
BRIEF_RED = mat("BriefsRed", (0.82, 0.05, 0.06), 0.8)
BRIEF_YEL = mat("BriefsYellow", (1.0, 0.80, 0.05), 0.6)
HAIR = mat("Hair", (0.12, 0.08, 0.06), 0.9)
WHITE = mat("White", (0.97, 0.97, 0.97), 0.4)
BLACK = mat("Black", (0.03, 0.03, 0.03), 0.4)
SOCK = mat("Sock", (0.9, 0.9, 0.88), 0.95)
COUCH = mat("Couch", (0.45, 0.22, 0.14), 0.9)
CUSHION = mat("Cushion", (0.55, 0.28, 0.17), 0.95)
PILLOW = mat("Pillow", (0.85, 0.65, 0.2), 0.95)
FLOOR = mat("Floor", (0.52, 0.36, 0.22), 0.6)
WALL = mat("Wall", (0.80, 0.85, 0.80), 0.95)
RUG = mat("Rug", (0.55, 0.12, 0.15), 1.0)
WOOD = mat("Wood", (0.30, 0.18, 0.09), 0.5)
METAL = mat("Metal", (0.75, 0.75, 0.78), 0.3, 1.0)
CAN = mat("Can", (0.1, 0.6, 0.25), 0.3, 0.6)
LAMP = mat("LampShade", (1.0, 0.9, 0.6), 0.8, emit=(1.0, 0.75, 0.35))
SKY = mat("WindowSky", (0.5, 0.75, 1.0), 0.5, emit=(0.45, 0.7, 1.0))
PIZZA_BOX = mat("PizzaBox", (0.75, 0.6, 0.4), 0.9)
CHIP = mat("Chips", (0.95, 0.75, 0.25), 0.8)
BOWL = mat("Bowl", (0.2, 0.45, 0.8), 0.4)
MOUTH = mat("Mouth", (0.35, 0.08, 0.08), 0.6)

# ---------- room ----------
room = empty("Room", (0, 0, 0))
box("Floor", (0, -3, -0.05), (14, 12, 0.1), FLOOR, room, bevel=0)
box("Wall", (0, 1.05, 3.4), (14, 0.1, 7), WALL, room, bevel=0)
box("Skirting", (0, 0.98, 0.07), (14, 0.05, 0.14), WHITE, room, bevel=0)
cyl("Rug", (0, -0.9, 0.01), 1.7, 0.02, RUG, room, verts=48)
cyl("RugInner", (0, -0.9, 0.015), 1.35, 0.02, PILLOW, room, verts=48)
cyl("RugCore", (0, -0.9, 0.02), 1.2, 0.02, RUG, room, verts=48)
# window
box("WindowFrame", (-1.75, 0.99, 1.95), (1.2, 0.08, 1.0), WHITE, room, bevel=0.01)
box("WindowGlass", (-1.75, 0.96, 1.95), (1.05, 0.04, 0.85), SKY, room, bevel=0)
box("WindowBarV", (-1.75, 0.94, 1.95), (0.05, 0.04, 0.85), WHITE, room, bevel=0)
box("WindowBarH", (-1.75, 0.94, 1.95), (1.05, 0.04, 0.05), WHITE, room, bevel=0)
# picture
box("PictureFrame", (1.5, 0.99, 2.0), (0.8, 0.05, 0.6), WOOD, room, bevel=0.01)
box("Picture", (1.5, 0.96, 2.0), (0.68, 0.02, 0.48), PILLOW, room, bevel=0)
sphere("PictureSun", (1.65, 0.95, 2.08), (0.09, 0.01, 0.09), BRIEF_RED, room)
# side table + lamp
box("SideTableTop", (1.85, 0.3, 0.55), (0.6, 0.6, 0.06), WOOD, room, bevel=0.015)
for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
    cyl(f"SideTableLeg{i}", (1.85 + sx * 0.24, 0.3 + sy * 0.24, 0.27), 0.025, 0.54, WOOD, room, verts=12)
cyl("LampBase", (1.9, 0.4, 0.6), 0.1, 0.04, METAL, room)
cyl("LampPole", (1.9, 0.4, 0.85), 0.015, 0.5, METAL, room, verts=12)
bpy.ops.mesh.primitive_cone_add(vertices=28, radius1=0.24, radius2=0.13, depth=0.3, location=(1.9, 0.4, 1.2))
finish(bpy.context.object, "LampShade", LAMP, room)
# chips bowl on the side table
sphere("ChipsBowl", (1.72, 0.15, 0.64), (0.15, 0.15, 0.07), BOWL, room)
for i in range(9):
    a = i * 2.4
    sphere(f"Chip{i}", (1.72 + math.cos(a) * 0.07, 0.15 + math.sin(a) * 0.07, 0.70 + (i % 3) * 0.012),
           (0.045, 0.035, 0.008), CHIP, room, rot=(a, a * 0.5, a))
# pizza box on the floor
box("PizzaBox", (-1.55, -0.75, 0.03), (0.55, 0.55, 0.06), PIZZA_BOX, room, bevel=0.008, rot=(0, 0, 0.4))
cyl("PizzaLogo", (-1.55, -0.75, 0.062), 0.15, 0.005, BRIEF_RED, room)

# ---------- couch ----------
couch = empty("Couch", (0, 0, 0))
box("CouchBase", (0, 0.1, 0.22), (2.3, 0.95, 0.36), COUCH, couch, bevel=0.05)
box("CouchBack", (0, 0.55, 0.72), (2.3, 0.28, 1.0), COUCH, couch, bevel=0.08)
box("CouchArmL", (1.25, 0.1, 0.42), (0.28, 1.0, 0.76), COUCH, couch, bevel=0.08)
box("CouchArmR", (-1.25, 0.1, 0.42), (0.28, 1.0, 0.76), COUCH, couch, bevel=0.08)
for i, x in enumerate((-0.74, 0, 0.74)):
    box(f"SeatCushion{i}", (x, 0.02, 0.44), (0.72, 0.8, 0.14), CUSHION, couch, bevel=0.05)
    box(f"BackCushion{i}", (x, 0.38, 0.86), (0.72, 0.16, 0.62), CUSHION, couch, bevel=0.06, rot=(-0.12, 0, 0))
box("Pillow", (-0.85, 0.1, 0.68), (0.42, 0.14, 0.42), PILLOW, couch, bevel=0.06, rot=(-0.35, 0.2, 0.3))
for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
    cyl(f"CouchFoot{i}", (sx * 1.2, 0.1 + sy * 0.38, 0.03), 0.045, 0.06, WOOD, couch, verts=12)
# TV remote on the couch
box("Remote", (-0.5, -0.15, 0.53), (0.06, 0.2, 0.025), BLACK, couch, bevel=0.008, rot=(0, 0, 0.5))
sphere("RemoteBtn", (-0.48, -0.1, 0.545), 0.012, BRIEF_RED, couch)

# ---------- the man ----------
man = empty("Man", (0, 0, 0))

# legs: spread wide, socks on
for side, sx in (("R", -1), ("L", 1)):
    hip = (sx * 0.14, -0.04, 0.62)
    knee = (sx * 0.42, -0.56, 0.64)
    ankle = (sx * 0.50, -0.66, 0.12)
    limb(f"Thigh{side}", hip, knee, 0.105, SKIN, man)
    limb(f"Shin{side}", knee, ankle, 0.075, SKIN, man)
    limb(f"SockLeg{side}", (ankle[0], ankle[1], 0.26), ankle, 0.08, SOCK, man)
    sphere(f"Foot{side}", (sx * 0.53, -0.76, 0.065), (0.085, 0.15, 0.065), SOCK, man, rot=(0, 0, sx * 0.35))

# superhero briefs (underwear only - nothing else is modelled)
sphere("Briefs", (0, 0.0, 0.63), (0.27, 0.22, 0.17), BRIEF_BLUE, man)
sphere("BriefsFront", (0, -0.13, 0.60), (0.13, 0.11, 0.11), BRIEF_BLUE, man)
bpy.ops.mesh.primitive_torus_add(major_radius=0.235, minor_radius=0.03, location=(0, 0.0, 0.735),
                                 major_segments=40, minor_segments=10)
band = finish(bpy.context.object, "Waistband", BRIEF_RED, man)
band.scale = (1.08, 0.92, 1.0)
# generic hero emblem: yellow diamond with a red star-ish core
box("Emblem", (0, -0.238, 0.615), (0.085, 0.012, 0.085), BRIEF_YEL, man, bevel=0.004, rot=(0, math.pi / 4, 0))
box("EmblemCore", (0, -0.246, 0.615), (0.04, 0.008, 0.04), BRIEF_RED, man, bevel=0.002, rot=(0, math.pi / 4, 0))

# torso: belly breathes
belly = empty("Belly", (0, 0.04, 0.9), man)
sphere("BellyMesh", (0, 0.0, 0.93), (0.30, 0.28, 0.24), SHIRT, belly)
sphere("BellySkin", (0, -0.03, 0.83), (0.27, 0.24, 0.13), SKIN, belly)
sphere("BellyButton", (0, -0.262, 0.80), 0.014, MOUTH, belly)
sphere("Chest", (0, 0.13, 1.14), (0.28, 0.2, 0.2), SHIRT, man)
limb("StrapR", (-0.13, 0.03, 1.2), (-0.15, 0.16, 1.31), 0.035, SHIRT, man)
limb("StrapL", (0.13, 0.03, 1.2), (0.15, 0.16, 1.31), 0.035, SHIRT, man)
sphere("Shoulders", (0, 0.17, 1.22), (0.31, 0.15, 0.12), SKIN, man)
cyl("Neck", (0, 0.17, 1.34), 0.07, 0.14, SKIN, man)

# head
head = empty("HeadJoint", (0, 0.17, 1.36), man)
hc = Vector((0, 0.14, 1.52))
sphere("Head", hc, (0.165, 0.17, 0.18), SKIN, head)
sphere("Jaw", hc + Vector((0, -0.03, -0.09)), (0.14, 0.13, 0.1), SKIN, head)
for sx in (-1, 1):
    sphere(f"Ear{sx}", hc + Vector((sx * 0.165, 0.02, -0.01)), (0.03, 0.04, 0.05), SKIN, head)
    sphere(f"Eye{sx}", hc + Vector((sx * 0.06, -0.145, 0.03)), (0.036, 0.022, 0.036), WHITE, head)
    sphere(f"Pupil{sx}", hc + Vector((sx * 0.06, -0.165, 0.022)), 0.014, BLACK, head)
    # heavy, half-closed eyelids
    sphere(f"Lid{sx}", hc + Vector((sx * 0.06, -0.146, 0.046)), (0.04, 0.026, 0.026), SKIN, head)
    box(f"Brow{sx}", hc + Vector((sx * 0.062, -0.158, 0.085)), (0.075, 0.02, 0.02), HAIR, head,
        bevel=0.006, rot=(0, sx * 0.15, 0))
    # side hair (balding)
    sphere(f"HairSide{sx}", hc + Vector((sx * 0.13, 0.05, 0.03)), (0.06, 0.12, 0.1), HAIR, head)
    box(f"Mustache{sx}", hc + Vector((sx * 0.04, -0.168, -0.062)), (0.085, 0.03, 0.03), HAIR, head,
        bevel=0.012, rot=(0, sx * 0.3, 0))
sphere("HairBack", hc + Vector((0, 0.1, 0.0)), (0.15, 0.1, 0.13), HAIR, head)
sphere("Nose", hc + Vector((0, -0.18, -0.02)), (0.035, 0.04, 0.04), SKIN, head)
sphere("Mouth", hc + Vector((0, -0.145, -0.105)), (0.04, 0.02, 0.014), MOUTH, head)
sphere("Chin", hc + Vector((0, -0.11, -0.15)), (0.07, 0.06, 0.05), SKIN, head)

# right arm (screen-left): the scratching arm, with joints for the game to animate
S, E, W = (-0.31, 0.12, 1.2), (-0.44, -0.14, 0.93), (-0.13, -0.27, 0.73)
sh = empty("ArmRShoulder", S, man)
limb("UpperArmR", S, E, 0.068, SKIN, sh)
el = empty("ArmRElbow", E, sh)
limb("ForearmR", E, W, 0.056, SKIN, el)
hand = empty("HandR", W, el)
sphere("HandRPalm", (-0.07, -0.285, 0.69), (0.07, 0.05, 0.06), SKIN, hand)
for i in range(4):
    limb(f"FingerR{i}", (-0.075 + i * 0.03, -0.30, 0.67), (-0.065 + i * 0.03, -0.295, 0.615), 0.014, SKIN, hand)

# left arm: resting on the knee holding a can
S2, E2, W2 = (0.31, 0.12, 1.2), (0.5, -0.1, 0.95), (0.47, -0.4, 0.8)
limb("UpperArmL", S2, E2, 0.068, SKIN, man)
limb("ForearmL", E2, W2, 0.056, SKIN, man)
sphere("HandL", (0.47, -0.44, 0.79), (0.06, 0.06, 0.065), SKIN, man)
can = empty("Can", (0.47, -0.46, 0.8), man)
cyl("CanBody", (0.47, -0.47, 0.84), 0.04, 0.15, CAN, can)
cyl("CanTop", (0.47, -0.47, 0.917), 0.036, 0.006, METAL, can)

# ---------- export ----------
bpy.context.view_layer.update()
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", export_apply=True, export_yup=True)
print("exported", OUT_GLB, len(bpy.data.objects), "objects")
