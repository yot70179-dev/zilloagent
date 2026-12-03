"""Builds the whole couch-game scene in Blender and exports it as GLB.

Run with Blender's Python (bpy module or `blender -b -P build_scene.py`).
Blender coords: Z up, characters face -Y (towards the game camera).

What the game reads from the GLB (all names are prefixed so they stay unique):
  <char>_Root / _Torso / _Belly / _Head / _Can and the limb segments
  <char>_{Thigh,Shin,UpperArm,Forearm}{R,L}; <char>_Emblem_<underwear>
  Room (living room) / Classroom (school table set, table top at z=0)
  Couch_<id>, TV_<id> (+ TV_<id>_Screen)
  PoseData.extras.poses: per-pose transforms for the torso and limb segments,
  already converted to glTF (Y-up) coordinates.
"""
import json
import math
import os
import bpy
from mathutils import Matrix, Vector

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


def attach(obj, parent):
    obj.parent = parent
    obj.matrix_parent_inverse = parent.matrix_world.inverted()


def finish(obj, name, material, parent=None, smooth=True):
    obj.name = name
    obj.data.materials.append(material)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if parent:
        attach(obj, parent)
    return obj


def sphere(name, loc, scale, material, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=loc, rotation=rot)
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
        mod.segments = 2
    return finish(o, name, material, parent, smooth=bool(bevel))


def cyl(name, loc, radius, depth, material, parent=None, rot=(0, 0, 0), verts=18):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.object, name, material, parent)


def cone(name, loc, r1, r2, depth, material, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=18, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    return finish(bpy.context.object, name, material, parent)


def torus(name, loc, major, minor, material, parent=None, rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, location=loc, rotation=rot,
                                     major_segments=28, minor_segments=8)
    o = finish(bpy.context.object, name, material, parent)
    o.scale = scale
    return o


def limb(name, p0, p1, radius, material, parent=None):
    """Capsule between two points."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=radius, depth=d.length, location=(p0 + p1) / 2)
    o = bpy.context.object
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    finish(o, name, material, parent)
    sphere(name + "A", p0, radius * 1.04, material, parent)
    sphere(name + "B", p1, radius * 1.04, material, parent)
    return o


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    scene.collection.objects.link(e)
    bpy.context.view_layer.update()
    if parent:
        attach(e, parent)
    return e


# ---------- shared materials ----------
BRIEF_MAIN = mat("BriefsMain", (0.05, 0.22, 0.75), 0.8)   # recoloured by the game
BRIEF_BAND = mat("BriefsBand", (0.82, 0.05, 0.06), 0.8)   # recoloured by the game
RED = mat("Red", (0.82, 0.05, 0.06), 0.7)
YELLOW = mat("Yellow", (1.0, 0.80, 0.05), 0.6)
PINK = mat("Pink", (1.0, 0.45, 0.65), 0.8)
WHITE = mat("White", (0.97, 0.97, 0.97), 0.4)
BLACK = mat("Black", (0.03, 0.03, 0.03), 0.4)
SOCK = mat("Sock", (0.9, 0.9, 0.88), 0.95)
GOLD = mat("Gold", (1.0, 0.72, 0.2), 0.3, 0.3)
WOOD = mat("Wood", (0.30, 0.18, 0.09), 0.5)
METAL = mat("Metal", (0.75, 0.75, 0.78), 0.3, 1.0)
CAN = mat("Can", (0.1, 0.6, 0.25), 0.3, 0.6)
MOUTH = mat("Mouth", (0.35, 0.08, 0.08), 0.6)
PITA = mat("Pita", (0.9, 0.78, 0.5), 0.75)
FOIL = mat("Foil", (0.86, 0.87, 0.9), 0.3, 0.7)
MEAT = mat("Meat", (0.6, 0.3, 0.12), 0.6)
VEG = mat("Veg", (0.3, 0.6, 0.25), 0.7)
PILLOW = mat("Pillow", (0.85, 0.65, 0.2), 0.95)
SCREEN = mat("Screen", (0.1, 0.3, 0.15), 0.3, emit=(0.1, 0.4, 0.2))

# ---------- room ----------
FLOOR = mat("Floor", (0.52, 0.36, 0.22), 0.6)
WALL = mat("Wall", (0.80, 0.85, 0.80), 0.95)
RUG = mat("Rug", (0.55, 0.12, 0.15), 1.0)
LAMP = mat("LampShade", (1.0, 0.9, 0.6), 0.8, emit=(1.0, 0.75, 0.35))
SKY = mat("WindowSky", (0.5, 0.75, 1.0), 0.5, emit=(0.45, 0.7, 1.0))
PIZZA_BOX = mat("PizzaBox", (0.75, 0.6, 0.4), 0.9)
CHIP = mat("Chips", (0.95, 0.75, 0.25), 0.8)
BOWL = mat("Bowl", (0.2, 0.45, 0.8), 0.4)

room = empty("Room")
box("Floor", (0, -3, -0.05), (14, 12, 0.1), FLOOR, room, bevel=0)
box("Wall", (0, 1.05, 3.4), (14, 0.1, 7), WALL, room, bevel=0)
box("Skirting", (0, 0.98, 0.07), (14, 0.05, 0.14), WHITE, room, bevel=0)
cyl("Rug", (0, -0.9, 0.01), 1.7, 0.02, RUG, room, verts=48)
cyl("RugInner", (0, -0.9, 0.015), 1.35, 0.02, PILLOW, room, verts=48)
cyl("RugCore", (0, -0.9, 0.02), 1.2, 0.02, RUG, room, verts=48)
box("WindowFrame", (-1.75, 0.99, 1.95), (1.2, 0.08, 1.0), WHITE, room, bevel=0.01)
box("WindowGlass", (-1.75, 0.96, 1.95), (1.05, 0.04, 0.85), SKY, room, bevel=0)
box("WindowBarV", (-1.75, 0.94, 1.95), (0.05, 0.04, 0.85), WHITE, room, bevel=0)
box("WindowBarH", (-1.75, 0.94, 1.95), (1.05, 0.04, 0.05), WHITE, room, bevel=0)
box("PictureFrame", (1.5, 0.99, 2.0), (0.8, 0.05, 0.6), WOOD, room, bevel=0.01)
box("Picture", (1.5, 0.96, 2.0), (0.68, 0.02, 0.48), PILLOW, room, bevel=0)
sphere("PictureSun", (1.65, 0.95, 2.08), (0.09, 0.01, 0.09), RED, room)
box("SideTableTop", (1.85, 0.3, 0.55), (0.6, 0.6, 0.06), WOOD, room, bevel=0.015)
for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
    cyl(f"SideTableLeg{i}", (1.85 + sx * 0.24, 0.3 + sy * 0.24, 0.27), 0.025, 0.54, WOOD, room, verts=10)
cyl("LampBase", (1.9, 0.4, 0.6), 0.1, 0.04, METAL, room)
cyl("LampPole", (1.9, 0.4, 0.85), 0.015, 0.5, METAL, room, verts=10)
cone("LampShade", (1.9, 0.4, 1.2), 0.24, 0.13, 0.3, LAMP, room)
sphere("ChipsBowl", (1.72, 0.15, 0.64), (0.15, 0.15, 0.07), BOWL, room)
for i in range(9):
    a = i * 2.4
    sphere(f"Chip{i}", (1.72 + math.cos(a) * 0.07, 0.15 + math.sin(a) * 0.07, 0.70 + (i % 3) * 0.012),
           (0.045, 0.035, 0.008), CHIP, room, rot=(a, a * 0.5, a))
box("PizzaBox", (-1.55, -0.75, 0.03), (0.55, 0.55, 0.06), PIZZA_BOX, room, bevel=0.008, rot=(0, 0, 0.4))
cyl("PizzaLogo", (-1.55, -0.75, 0.062), 0.15, 0.005, RED, room)


# ---------- classroom: the couch stands on a big school table whose top is at z=0 ----------
import random
random.seed(7)
F = -0.78                                                # classroom floor height
C_FLOOR = mat("Terrazzo", (0.78, 0.76, 0.72), 0.7)
C_SPECK = mat("TerrazzoSpeck", (0.25, 0.22, 0.2), 0.7)
C_WALL = mat("ClassWallMat", (0.93, 0.93, 0.9), 0.95)
C_BLUE = mat("ClassStripe", (0.04, 0.18, 0.62), 0.6)
C_CURTAIN = mat("Curtain", (0.62, 0.63, 0.66), 0.95)
C_CHAIR = mat("ChairGrey", (0.36, 0.39, 0.44), 0.6)
C_TABLE = mat("TableWhite", (0.95, 0.95, 0.93), 0.5)
C_FRAME = mat("WindowDark", (0.2, 0.13, 0.1), 0.6)
C_BOARD = mat("Board", (0.1, 0.3, 0.2), 0.9)
C_BALL = mat("Basketball", (0.85, 0.36, 0.08), 0.75)

cls = empty("Classroom")
box("ClassFloor", (0, -3, F - 0.05), (14, 12, 0.1), C_FLOOR, cls, bevel=0)
for i in range(90):
    x, y = random.uniform(-5, 5), random.uniform(-6, 0.9)
    cyl(f"Speck{i}", (x, y, F + 0.002), random.uniform(0.015, 0.04), 0.004,
        C_SPECK if i % 3 else C_WALL, cls, verts=6)
box("ClassWall", (0, 1.05, 3.4), (14, 0.1, 9), C_WALL, cls, bevel=0)
box("ClassStripe", (0, 0.99, F + 1.05), (14, 0.03, 0.15), C_BLUE, cls, bevel=0)
box("BoardFrame", (0, 0.99, 2.25), (3.1, 0.05, 1.15), WOOD, cls, bevel=0.01)
box("BoardGreen", (0, 0.96, 2.25), (2.95, 0.02, 1.0), C_BOARD, cls, bevel=0)
box("BoardChalk", (0.9, 0.9, 1.7), (0.5, 0.08, 0.03), WOOD, cls, bevel=0.005)
for i, x in enumerate((-3.2, 3.2)):
    box(f"ClassWindowFrame{i}", (x, 0.99, 1.75), (1.9, 0.08, 1.5), C_FRAME, cls, bevel=0.01)
    box(f"ClassWindowGlass{i}", (x, 0.96, 1.75), (1.75, 0.04, 1.35), SKY, cls, bevel=0)
    for j in range(6):                                    # pleated grey curtain over the inner half
        cx = x - math.copysign(0.95, x) + math.copysign(j * 0.15, x)
        cyl(f"Curtain{i}_{j}", (cx, 0.9, 1.72), 0.085, 1.75, C_CURTAIN, cls, verts=10)
    cyl(f"CurtainRod{i}", (x, 0.9, 2.62), 0.015, 2.1, BLACK, cls, rot=(0, math.pi / 2, 0), verts=8)


def school_table(name, loc, w, d, parent):
    x, y = loc
    box(name + "Top", (x, y, -0.03), (w, d, 0.06), C_TABLE, parent, bevel=0.012)
    for sx in (-1, 1):
        lx = x + sx * (w / 2 - 0.2)
        cyl(f"{name}Leg{sx}", (lx, y, F / 2 - 0.03), 0.025, -F - 0.06, BLACK, parent, verts=10)
        box(f"{name}Foot{sx}", (lx, y, F + 0.02), (0.05, d * 0.85, 0.04), BLACK, parent, bevel=0.008)
    box(name + "Rail", (x, y, -0.1), (w - 0.4, 0.04, 0.04), BLACK, parent, bevel=0.008)


def chair(name, loc, rz, parent, upside=False):
    e = empty(name)
    box(name + "Seat", (0, 0, 0.45), (0.44, 0.44, 0.05), C_CHAIR, e, bevel=0.02)
    box(name + "Back", (0, 0.22, 0.78), (0.44, 0.04, 0.36), C_CHAIR, e, bevel=0.02, rot=(-0.12, 0, 0))
    box(name + "Grip", (0, 0.2, 0.9), (0.14, 0.05, 0.04), BLACK, e, bevel=0.01, rot=(-0.12, 0, 0))
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        top = 0.62 if sy > 0 else 0.44
        cyl(f"{name}Leg{i}", (sx * 0.19, sy * 0.19, top / 2), 0.013, top, BLACK, e, verts=8)
    bpy.context.view_layer.update()
    e.location = loc
    e.rotation_euler = (math.pi if upside else 0, 0, rz)
    bpy.context.view_layer.update()
    attach(e, parent)


school_table("BigTable", (0, -0.33), 3.6, 2.4, cls)
for i, (x, y) in enumerate(((-3.6, -0.5), (3.6, -0.5))):
    school_table(f"Desk{i}", (x, y), 1.3, 0.7, cls)
    chair(f"DeskChair{i}", (x, y, 0.47), 0.3 if i else -0.3, cls, upside=True)
chair("ChairA", (-2.35, -0.9, F), -math.pi / 2 + 0.2, cls)
chair("ChairB", (2.35, -0.9, F), math.pi / 2 - 0.15, cls)
chair("ChairC", (-2.3, 0.35, F), -math.pi / 2 - 0.1, cls)
chair("ChairD", (2.3, 0.35, F), math.pi / 2 + 0.25, cls)
# the basketball on the table
sphere("Basketball", (0.95, -1.2, 0.125), 0.125, C_BALL, cls)
torus("BallSeam0", (0.95, -1.2, 0.125), 0.1255, 0.004, BLACK, cls)
torus("BallSeam1", (0.95, -1.2, 0.125), 0.1255, 0.004, BLACK, cls, rot=(math.pi / 2, 0, 0.5))
torus("BallSeam2", (0.95, -1.2, 0.125), 0.1255, 0.004, BLACK, cls, rot=(math.pi / 2, 0, 0.5 + math.pi / 2))


# ---------- couches (same seat geometry so every pose fits every couch) ----------
def build_couch(cid, base, cushion, pillow, feet, style=None):
    root = empty(f"Couch_{cid}")
    n = lambda s: f"Couch_{cid}_{s}"
    box(n("Base"), (0, 0.1, 0.22), (2.3, 0.95, 0.36), base, root, bevel=0.05)
    back_h = 1.25 if style == "royal" else 1.0
    box(n("Back"), (0, 0.55, 0.22 + back_h / 2), (2.3, 0.28, back_h), base, root, bevel=0.08)
    box(n("ArmL"), (1.25, 0.1, 0.42), (0.28, 1.0, 0.76), base, root, bevel=0.08)
    box(n("ArmR"), (-1.25, 0.1, 0.42), (0.28, 1.0, 0.76), base, root, bevel=0.08)
    for i, x in enumerate((-0.74, 0, 0.74)):
        box(n(f"Seat{i}"), (x, 0.02, 0.44), (0.72, 0.8, 0.14), cushion, root, bevel=0.05)
        box(n(f"BackCushion{i}"), (x, 0.38, 0.86), (0.72, 0.16, 0.62), cushion, root, bevel=0.06, rot=(-0.12, 0, 0))
    box(n("Pillow"), (0.98, 0.16, 0.7), (0.4, 0.14, 0.4), pillow, root, bevel=0.06, rot=(-0.3, -0.2, -0.25))
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        cyl(n(f"Foot{i}"), (sx * 1.2, 0.1 + sy * 0.38, 0.03), 0.045, 0.06, feet, root, verts=10)
    if style == "royal":
        for i, x in enumerate((-1.0, -0.5, 0, 0.5, 1.0)):
            sphere(n(f"Orb{i}"), (x, 0.55, 1.5 + (0.08 if i == 2 else 0)), 0.07 if i != 2 else 0.1, feet, root)
        for sx in (-1, 1):
            sphere(n(f"ArmOrb{sx}"), (sx * 1.25, -0.36, 0.82), 0.07, feet, root)
        box(n("Trim"), (0, -0.375, 0.22), (2.32, 0.03, 0.06), feet, root, bevel=0.01)
    if style == "gamer":
        for sx in (-1, 1):
            box(n(f"StripeArm{sx}"), (sx * 1.25, -0.4, 0.42), (0.06, 0.03, 0.7), feet, root, bevel=0.01)
            box(n(f"StripeBack{sx}"), (sx * 0.37, 0.4, 1.2), (0.04, 0.03, 0.3), feet, root, bevel=0.01)
        box(n("StripeBase"), (0, -0.38, 0.1), (2.2, 0.03, 0.04), feet, root, bevel=0.01)
    if style == "pink":
        for i, x in enumerate((-0.74, 0, 0.74)):
            sphere(n(f"Button{i}"), (x, 0.29, 0.9), 0.035, feet, root)
    return root


build_couch("brown", mat("CouchBrown", (0.45, 0.22, 0.14), 0.9), mat("CushionBrown", (0.55, 0.28, 0.17), 0.95),
            PILLOW, WOOD)
build_couch("pink", mat("CouchPink", (0.95, 0.45, 0.65), 1.0), mat("CushionPink", (1.0, 0.72, 0.82), 1.0),
            WHITE, WHITE, "pink")
build_couch("gamer", mat("CouchGamer", (0.05, 0.05, 0.06), 0.5), mat("CushionGamer", (0.12, 0.12, 0.14), 0.6),
            mat("GamerPillow", (0.1, 0.9, 0.3), 0.6), mat("Neon", (0.1, 1.0, 0.3), 0.4, emit=(0.1, 1.0, 0.3)), "gamer")
build_couch("royal", mat("CouchRoyal", (0.35, 0.08, 0.5), 0.6), mat("CushionRoyal", (0.55, 0.12, 0.2), 0.7),
            GOLD, GOLD, "royal")
build_couch("leather", mat("CouchLeather", (0.11, 0.11, 0.13), 0.3, 0.2), mat("CushLeather", (0.17, 0.17, 0.19), 0.3, 0.1),
            mat("LeatherPillow", (0.55, 0.1, 0.1), 0.6), BLACK)
build_couch("cloud", mat("CouchCloud", (0.95, 0.96, 1.0), 1.0), mat("CushCloud", (0.98, 0.98, 1.0), 1.0),
            mat("CloudPillow", (0.7, 0.85, 1.0), 1.0), WHITE)
build_couch("rainbow", mat("CouchRainbow", (0.85, 0.2, 0.3), 0.85), mat("CushRainbow", (0.2, 0.5, 0.9), 0.85),
            mat("RainPillow", (1.0, 0.8, 0.1), 0.8), mat("RainFeet", (0.2, 0.8, 0.3), 0.6))
build_couch("flower", mat("CouchFlower", (0.42, 0.72, 0.42), 0.95), mat("CushFlower", (0.55, 0.82, 0.5), 0.95),
            mat("FlowerPillow", (1.0, 0.5, 0.7), 0.9), WOOD)
build_couch("camo", mat("CouchCamo", (0.33, 0.38, 0.22), 0.9), mat("CushCamo", (0.4, 0.44, 0.26), 0.9),
            mat("CamoPillow", (0.25, 0.3, 0.16), 0.9), mat("CamoFeet", (0.2, 0.22, 0.14), 0.5))

# ---------- TVs (built at the origin facing -Y; the game places them) ----------
PLASTIC = mat("TVPlastic", (0.06, 0.06, 0.07), 0.4)


def screen(name, loc, w, h, parent):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=(math.pi / 2, 0, 0))
    o = bpy.context.object
    o.scale = (w, h, 1)
    return finish(o, name, SCREEN, parent, smooth=False)


tv = empty("TV_old")
box("TV_old_Stand", (0, 0, 0.2), (0.7, 0.45, 0.4), WOOD, tv, bevel=0.02)
box("TV_old_Body", (0, 0, 0.68), (0.78, 0.5, 0.56), mat("TVWood", (0.42, 0.26, 0.13), 0.5), tv, bevel=0.05)
box("TV_old_Bezel", (-0.07, -0.245, 0.68), (0.56, 0.03, 0.46), PLASTIC, tv, bevel=0.03)
screen("TV_old_Screen", (-0.07, -0.263, 0.68), 0.48, 0.38, tv)
for i in range(2):
    cyl(f"TV_old_Knob{i}", (0.3, -0.255, 0.78 - i * 0.14), 0.035, 0.03, METAL, tv, rot=(math.pi / 2, 0, 0), verts=12)
limb("TV_old_AntL", (0, 0, 0.96), (-0.25, 0, 1.4), 0.008, METAL, tv)
limb("TV_old_AntR", (0, 0, 0.96), (0.25, 0, 1.4), 0.008, METAL, tv)

tv = empty("TV_plasma")
box("TV_plasma_Console", (0, 0, 0.16), (1.7, 0.4, 0.32), mat("Console", (0.9, 0.9, 0.88), 0.4), tv, bevel=0.02)
box("TV_plasma_Foot", (0, 0, 0.34), (0.5, 0.22, 0.03), PLASTIC, tv, bevel=0.01)
box("TV_plasma_Neck", (0, 0.02, 0.42), (0.1, 0.05, 0.16), PLASTIC, tv, bevel=0.01)
box("TV_plasma_Body", (0, 0, 0.95), (1.6, 0.05, 0.92), PLASTIC, tv, bevel=0.015)
screen("TV_plasma_Screen", (0, -0.028, 0.95), 1.52, 0.84, tv)
for sx in (-1, 1):
    box(f"TV_plasma_Speaker{sx}", (sx * 0.7, -0.05, 0.16), (0.14, 0.14, 0.24), PLASTIC, tv, bevel=0.02)

# ---------- characters ----------
P0 = Vector((0, 0, 0.63))                 # torso pivot (pelvis) in the base pose
HIP = {"R": Vector((-0.14, -0.04, 0.62)), "L": Vector((0.14, -0.04, 0.62))}
SHOULDER = {"R": Vector((-0.31, 0.12, 1.2)), "L": Vector((0.31, 0.12, 1.2))}
L_UPPER, L_FORE, L_THIGH, L_SHIN = 0.397, 0.39, 0.59, 0.535
HEAD_C = Vector((0, 0.14, 1.52))


def build_character(cid, skin, shirt, hair, *, belly=1.0, arm=1.0, hair_style="balding", mustache=False,
                    beard=False, glasses=False, chain=False, alien=False, socks=True, pecs=False,
                    leg=None, foot=None, hat=False, shades=False, pacifier=False, crown=False,
                    sash=False, medal=False, clown=False, robot=False, ninja=False, grumpy=False):
    n = lambda s: f"{cid}_{s}"
    SKIN = mat(n("Skin"), skin, 0.4, 0.75) if robot else mat(n("Skin"), skin, 0.48)
    SHIRT = mat(n("Shirt"), shirt, 0.9) if shirt else SKIN
    HAIR = mat(n("Hair"), hair, 0.9)
    LEGM = mat(n("Leg"), leg, 0.8) if leg else SKIN          # trousers (the cop) or bare legs
    FOOT = mat(n("Shoe"), foot, 0.5) if foot else None
    BM = LEGM if leg else BRIEF_MAIN
    BB = BLACK if leg else BRIEF_BAND
    root = empty(n("Root"))

    # --- limb segments: built along +Z from the origin, posed afterwards ---
    segs = {}
    for side, sx in (("R", -1), ("L", 1)):
        s = empty(n(f"Thigh{side}"), parent=root)
        limb(n(f"Thigh{side}M"), (0, 0, 0), (0, 0, L_THIGH), 0.105, LEGM, s)
        sphere(n(f"HipCap{side}"), (0, 0, 0), 0.112, LEGM, s)          # smooth hip joint
        sphere(n(f"KneeTop{side}"), (0, 0, L_THIGH), 0.098, LEGM, s)   # smooth knee (thigh end)
        segs[f"Thigh{side}"] = s

        s = empty(n(f"Shin{side}"), parent=root)
        limb(n(f"Shin{side}M"), (0, 0, 0), (0, 0, L_SHIN), 0.075, LEGM, s)
        sphere(n(f"KneeCap{side}"), (0, 0, 0), 0.084, LEGM, s)         # smooth knee (shin start)
        foot_mat = FOOT or (SOCK if socks else SKIN)
        if socks and not FOOT:
            limb(n(f"Sock{side}"), (0, 0, L_SHIN - 0.15), (0, 0, L_SHIN), 0.081, SOCK, s)
        sphere(n(f"Foot{side}"), (0, 0.07, L_SHIN + 0.02), (0.085, 0.15, 0.065), foot_mat, s)
        segs[f"Shin{side}"] = s

        s = empty(n(f"UpperArm{side}"), parent=root)
        limb(n(f"UpperArm{side}M"), (0, 0, 0), (0, 0, L_UPPER), 0.068 * arm, SKIN, s)
        sphere(n(f"ShoulderCap{side}"), (0, 0, 0), 0.078 * arm, SKIN, s)   # smooth shoulder
        sphere(n(f"ElbowTop{side}"), (0, 0, L_UPPER), 0.064 * arm, SKIN, s)  # smooth elbow (upper end)
        segs[f"UpperArm{side}"] = s

        s = empty(n(f"Forearm{side}"), parent=root)
        limb(n(f"Forearm{side}M"), (0, 0, 0), (0, 0, L_FORE), 0.056 * arm, SKIN, s)
        sphere(n(f"ElbowCap{side}"), (0, 0, 0), 0.06 * arm, SKIN, s)   # smooth elbow (forearm start)
        # rounded cartoon hand: fat palm + thumb + mitten fingers
        sphere(n(f"Palm{side}"), (0, -0.01, L_FORE + 0.05), (0.075, 0.055, 0.08), SKIN, s)
        sphere(n(f"Thumb{side}"), (sx * 0.06, -0.01, L_FORE + 0.03), (0.028, 0.028, 0.04), SKIN, s,
               rot=(0, sx * 0.5, 0))
        sphere(n(f"Mitten{side}"), (0, -0.03, L_FORE + 0.12), (0.07, 0.04, 0.05), SKIN, s)
        for i in range(3):
            x = -0.035 + i * 0.035
            sphere(n(f"Knuck{side}{i}"), (x, -0.045, L_FORE + 0.145), (0.02, 0.018, 0.022), SKIN, s)
        segs[f"Forearm{side}"] = s

    can = empty(n("Can"), parent=segs["ForearmL"])
    cyl(n("CanBody"), (0, 0.02, L_FORE + 0.075), 0.04, 0.15, CAN, can, rot=(math.pi / 2, 0, 0))
    cyl(n("CanTop"), (0, 0.097, L_FORE + 0.075), 0.036, 0.006, METAL, can, rot=(math.pi / 2, 0, 0))

    # --- torso (pelvis, belly, chest, head): built in the base pose around P0 ---
    torso = empty(n("Torso"), P0, root)
    sphere(n("Briefs"), (0, 0.0, 0.63), (0.27, 0.22, 0.17), BM, torso)
    sphere(n("BriefsFront"), (0, -0.13, 0.60), (0.13, 0.11, 0.11), BM, torso)
    torus(n("Waistband"), (0, 0.0, 0.735), 0.235, 0.03, BB, torso, scale=(1.08, 0.92, 1.0))

    # underwear emblems: the game shows the one that matches the equipped pair
    e = empty(n("Emblem_hero"), parent=torso)
    box(n("HeroDiamond"), (0, -0.238, 0.615), (0.085, 0.012, 0.085), YELLOW, e, bevel=0.004, rot=(0, math.pi / 4, 0))
    box(n("HeroCore"), (0, -0.246, 0.615), (0.04, 0.008, 0.04), RED, e, bevel=0.002, rot=(0, math.pi / 4, 0))
    e = empty(n("Emblem_kitty"), parent=torso)
    sphere(n("KittyFace"), (0, -0.236, 0.615), (0.06, 0.016, 0.048), WHITE, e)
    for sx in (-1, 1):
        cone(n(f"KittyEar{sx}"), (sx * 0.042, -0.236, 0.658), 0.02, 0.0, 0.035, WHITE, e, rot=(0, sx * 0.4, 0))
        sphere(n(f"KittyEye{sx}"), (sx * 0.024, -0.252, 0.618), (0.006, 0.004, 0.008), BLACK, e)
    sphere(n("KittyNose"), (0, -0.253, 0.606), (0.007, 0.004, 0.005), YELLOW, e)
    for sx in (-1, 1):
        sphere(n(f"KittyBow{sx}"), (0.045 + sx * 0.014, -0.25, 0.655), (0.014, 0.008, 0.012), RED, e)
    e = empty(n("Emblem_dots"), parent=torso)
    for i, (x, z) in enumerate(((0, 0.615), (-0.07, 0.65), (0.07, 0.65), (-0.045, 0.575), (0.045, 0.575),
                                (-0.15, 0.68), (0.15, 0.68))):
        y = -0.238 + abs(x) * 0.35
        sphere(n(f"Dot{i}"), (x, y, z), (0.018, 0.008, 0.018), RED, e)

    e = empty(n("Emblem_shawarma"), parent=torso)
    cone(n("ShawPita"), (0, -0.248, 0.625), 0.055, 0.016, 0.12, PITA, e)
    cone(n("ShawFoil"), (0, -0.242, 0.565), 0.04, 0.058, 0.055, FOIL, e)
    for i, (dx, dz, m) in enumerate(((-0.02, 0.69, MEAT), (0.02, 0.70, MEAT), (0, 0.72, MEAT),
                                     (-0.03, 0.70, VEG), (0.03, 0.70, RED), (0, 0.685, VEG))):
        sphere(n(f"ShawFill{i}"), (dx, -0.25, dz), (0.022, 0.012, 0.022), m, e)

    belly_n = empty(n("Belly"), (0, 0.04, 0.9), torso)
    sphere(n("BellyMesh"), (0, -0.02 * belly, 0.92), (0.33 * belly, 0.31 * belly, 0.26), SHIRT, belly_n)
    sphere(n("BellySkin"), (0, -0.06 * belly, 0.80), (0.31 * belly, 0.28 * belly, 0.16), SKIN, belly_n)   # droopy belly
    sphere(n("BellyButton"), (0, -0.30 * belly, 0.79), 0.016, MOUTH, belly_n)
    sphere(n("Chest"), (0, 0.13, 1.14), (0.28, 0.2, 0.2), SHIRT, torso)
    if pecs:
        for sx in (-1, 1):
            sphere(n(f"Pec{sx}"), (sx * 0.12, -0.02, 1.15), (0.13, 0.08, 0.1), SKIN, torso)
            sphere(n(f"Ab{sx}a"), (sx * 0.06, -0.2, 0.98), (0.055, 0.03, 0.045), SKIN, belly_n)
            sphere(n(f"Ab{sx}b"), (sx * 0.06, -0.205, 0.88), (0.055, 0.03, 0.045), SKIN, belly_n)
    if shirt:
        limb(n("StrapR"), (-0.13, 0.03, 1.2), (-0.15, 0.16, 1.31), 0.035, SHIRT, torso)
        limb(n("StrapL"), (0.13, 0.03, 1.2), (0.15, 0.16, 1.31), 0.035, SHIRT, torso)
    if sash:
        box(n("Sash"), (0, -0.05, 1.05), (0.09, 0.26, 0.5), mat(n("Sash"), (0.1, 0.25, 0.75), 0.6), torso, bevel=0.01, rot=(0, 0, 0.5))
    if medal:
        torus(n("MedalRibbon"), (0.12, -0.12, 1.18), 0.04, 0.012, RED, torso, rot=(0.4, 0, 0))
        sphere(n("Medal"), (0.12, -0.16, 1.1), (0.045, 0.02, 0.05), GOLD, torso)
    sphere(n("Shoulders"), (0, 0.17, 1.22), (0.31, 0.15, 0.12), SKIN, torso)
    cyl(n("Neck"), (0, 0.17, 1.34), 0.07, 0.14, SKIN, torso)
    if chain:
        torus(n("Chain"), (0, 0.11, 1.3), 0.105, 0.012, GOLD, torso, rot=(0.45, 0, 0))
        sphere(n("ChainPendant"), (0, -0.01, 1.235), (0.025, 0.012, 0.03), GOLD, torso)

    head = empty(n("Head"), (0, 0.17, 1.36), torso)
    hc = HEAD_C
    sphere(n("HeadMesh"), hc, (0.165, 0.17, 0.18), SKIN, head)
    sphere(n("Jaw"), hc + Vector((0, -0.03, -0.09)), (0.14, 0.13, 0.1), SKIN, head)
    sphere(n("Chin"), hc + Vector((0, -0.11, -0.15)), (0.07, 0.06, 0.05), SKIN, head)
    sphere(n("Mouth"), hc + Vector((0, -0.15, -0.1)), (0.055, 0.04, 0.035), MOUTH, head)   # big open "ohh"
    sphere(n("Tongue"), hc + Vector((0, -0.14, -0.12)), (0.035, 0.02, 0.018), mat(n("Tongue"), (0.85, 0.3, 0.35), 0.5), head)
    for sx in (-1, 1):
        sphere(n(f"Ear{sx}"), hc + Vector((sx * 0.165, 0.02, -0.01)), (0.03, 0.04, 0.05), SKIN, head)
        if alien:
            sphere(n(f"Eye{sx}"), hc + Vector((sx * 0.07, -0.14, 0.04)), (0.05, 0.03, 0.065), BLACK, head,
                   rot=(0, sx * -0.35, 0))
            limb(n(f"Antenna{sx}"), hc + Vector((sx * 0.07, 0, 0.16)), hc + Vector((sx * 0.13, -0.02, 0.33)),
                 0.012, SKIN, head)
            sphere(n(f"AntennaTip{sx}"), hc + Vector((sx * 0.13, -0.02, 0.34)), 0.03, YELLOW, head)
            continue
        sphere(n(f"Eye{sx}"), hc + Vector((sx * 0.062, -0.146, 0.032)), (0.048, 0.034, 0.046), WHITE, head)
        sphere(n(f"Pupil{sx}"), hc + Vector((sx * 0.062, -0.172, 0.026)), 0.02, BLACK, head)
        sphere(n(f"Glint{sx}"), hc + Vector((sx * 0.078, -0.19, 0.04)), 0.008,
               mat(n(f"Glint{sx}"), (1, 1, 1), 0.1, emit=(1, 1, 1)), head)
        sphere(n(f"Lid{sx}"), hc + Vector((sx * 0.062, -0.148, 0.058)), (0.052, 0.03, 0.03), SKIN, head)
        box(n(f"Brow{sx}"), hc + Vector((sx * 0.062, -0.158, 0.085)), (0.075, 0.02, 0.02), HAIR, head,
            bevel=0.006, rot=(0, sx * 0.15, 0))
        if mustache:
            box(n(f"Mustache{sx}"), hc + Vector((sx * 0.04, -0.168, -0.062)), (0.085, 0.03, 0.03), HAIR, head,
                bevel=0.012, rot=(0, sx * 0.3, 0))
        if glasses:
            torus(n(f"Glass{sx}"), hc + Vector((sx * 0.06, -0.175, 0.03)), 0.042, 0.006, BLACK, head,
                  rot=(math.pi / 2, 0, 0))
            limb(n(f"GlassArm{sx}"), hc + Vector((sx * 0.1, -0.17, 0.03)), hc + Vector((sx * 0.168, 0.0, 0.03)),
                 0.005, BLACK, head)
        if shades:
            sphere(n(f"Shade{sx}"), hc + Vector((sx * 0.06, -0.17, 0.03)), (0.048, 0.014, 0.036), BLACK, head)
            limb(n(f"ShadeArm{sx}"), hc + Vector((sx * 0.1, -0.17, 0.035)), hc + Vector((sx * 0.168, 0.0, 0.035)),
                 0.006, BLACK, head)
        if hair_style == "balding":
            sphere(n(f"HairSide{sx}"), hc + Vector((sx * 0.13, 0.05, 0.03)), (0.06, 0.12, 0.1), HAIR, head)
    if glasses:
        limb(n("GlassBridge"), hc + Vector((-0.02, -0.178, 0.035)), hc + Vector((0.02, -0.178, 0.035)), 0.005, BLACK, head)
    if not alien:
        sphere(n("Nose"), hc + Vector((0, -0.18, -0.02)), (0.035, 0.04, 0.04), SKIN, head)
    if clown:
        sphere(n("ClownNose"), hc + Vector((0, -0.2, -0.02)), 0.045, RED, head)
        for sx in (-1, 1):
            sphere(n(f"ClownCheek{sx}"), hc + Vector((sx * 0.1, -0.16, -0.05)), (0.045, 0.035, 0.035), mat(n(f"Cheek{sx}"), (1.0, 0.4, 0.5), 0.6), head)
    if robot:
        for sx in (-1, 1):
            box(n(f"Bolt{sx}"), hc + Vector((sx * 0.16, 0.0, -0.02)), (0.03, 0.05, 0.05), METAL, head, bevel=0.005)
        limb(n("Antenna"), hc + Vector((0, 0, 0.17)), hc + Vector((0.05, -0.02, 0.34)), 0.012, METAL, head)
        sphere(n("AntennaTip"), hc + Vector((0.05, -0.02, 0.35)), 0.03, RED, head)
        sphere(n("ChestLight"), (0, -0.26, 1.1), (0.045, 0.02, 0.045), mat(n("Light"), (0.2, 1.0, 0.45), 0.3, emit=(0.2, 1.0, 0.45)), torso)
    if ninja:
        NJ = mat(n("Mask"), (0.1, 0.1, 0.12), 0.7)
        sphere(n("MaskHead"), hc + Vector((0, 0.02, 0.03)), (0.173, 0.176, 0.186), NJ, head)
        box(n("MaskBand"), hc + Vector((0, 0.0, 0.1)), (0.37, 0.37, 0.05), RED, head, bevel=0.006)
        for sx in (-1, 1):
            sphere(n(f"NEye{sx}"), hc + Vector((sx * 0.06, -0.176, 0.04)), (0.032, 0.016, 0.026), WHITE, head)
    if pacifier:
        torus(n("PaciRing"), hc + Vector((0, -0.2, -0.1)), 0.03, 0.008, mat(n("Paci"), (1.0, 0.6, 0.75), 0.4), head, rot=(math.pi / 2, 0, 0))
        sphere(n("PaciTeat"), hc + Vector((0, -0.165, -0.1)), 0.022, mat(n("Teat"), (1.0, 0.85, 0.7), 0.5), head)
    if crown:
        cyl(n("CrownBand"), hc + Vector((0, 0.02, 0.17)), 0.15, 0.06, GOLD, head, verts=16)
        for i in range(6):
            a = i / 6 * math.tau
            cone(n(f"CrownPt{i}"), hc + Vector((math.cos(a) * 0.14, math.sin(a) * 0.14, 0.23)), 0.03, 0.0, 0.08, GOLD, head)
        sphere(n("CrownJewel"), hc + Vector((0, -0.14, 0.2)), 0.025, RED, head)
    if hair_style == "balding":
        sphere(n("HairBack"), hc + Vector((0, 0.1, 0.0)), (0.15, 0.1, 0.13), HAIR, head)
    elif hair_style == "tuft":
        sphere(n("Tuft"), hc + Vector((0, 0.0, 0.18)), 0.04, HAIR, head)
    elif hair_style == "combover":
        sphere(n("HairBack"), hc + Vector((0, 0.11, 0.0)), (0.14, 0.09, 0.1), HAIR, head)
        for i in range(5):
            box(n(f"Comb{i}"), hc + Vector((-0.08 + i * 0.04, -0.02, 0.165)), (0.02, 0.18, 0.012), HAIR, head, bevel=0.004)
    elif hair_style == "buzz":
        sphere(n("HairCap"), hc + Vector((0, 0.035, 0.045)), (0.17, 0.165, 0.16), HAIR, head)
    elif hair_style == "curly":
        sphere(n("HairCap"), hc + Vector((0, 0.04, 0.05)), (0.172, 0.165, 0.16), HAIR, head)
        k = 0
        for ring, (rad, z, cnt) in enumerate(((0.0, 0.2, 1), (0.1, 0.17, 7), (0.16, 0.09, 10), (0.165, -0.01, 7))):
            for j in range(cnt):
                a = j / cnt * math.tau + ring * 0.4
                if ring == 3:                      # lowest ring only round the back of the head
                    a = math.pi * (0.1 + 0.8 * j / (cnt - 1))
                y = math.sin(a) * rad + 0.03
                if y < -0.1:
                    y = -0.1                       # keep curls off the face
                sphere(n(f"Curl{k}"), hc + Vector((math.cos(a) * rad, y, z)), 0.058, HAIR, head)
                k += 1
    elif hair_style == "bun":
        sphere(n("HairBack"), hc + Vector((0, 0.08, 0.02)), (0.16, 0.12, 0.14), HAIR, head)
        sphere(n("Bun"), hc + Vector((0, 0.07, 0.2)), 0.06, HAIR, head)
    if hat == "cowboy":
        CH = mat(n("Hat"), (0.45, 0.3, 0.15), 0.6)
        cyl(n("HatBrim"), hc + Vector((0, -0.02, 0.13)), 0.3, 0.02, CH, head, verts=20)
        cyl(n("HatCrown"), hc + Vector((0, -0.02, 0.22)), 0.15, 0.16, CH, head)
        box(n("HatBandC"), hc + Vector((0, -0.02, 0.16)), (0.32, 0.32, 0.03), BLACK, head, bevel=0.005)
    elif hat:
        HAT = mat(n("Hat"), (0.05, 0.08, 0.3), 0.6)
        cyl(n("HatBand"), hc + Vector((0, 0.02, 0.15)), 0.178, 0.08, HAT, head)
        cyl(n("HatTop"), hc + Vector((0, 0.02, 0.21)), 0.21, 0.05, HAT, head)
        box(n("HatBrim"), hc + Vector((0, -0.17, 0.12)), (0.26, 0.14, 0.02), BLACK, head, bevel=0.008, rot=(0.2, 0, 0))
        sphere(n("HatBadge"), hc + Vector((0, -0.165, 0.17)), (0.03, 0.015, 0.035), GOLD, head)
        sphere(n("ChestBadge"), (0.13, -0.055, 1.17), (0.035, 0.015, 0.04), GOLD, torso)
    if beard:
        BEARD = mat(n("Beard"), tuple(c * 0.9 + s * 0.1 for c, s in zip(hair, skin)), 0.95)
        sphere(n("BeardJaw"), hc + Vector((0, -0.035, -0.105)), (0.148, 0.135, 0.095), BEARD, head)
        sphere(n("BeardChin"), hc + Vector((0, -0.115, -0.16)), (0.075, 0.06, 0.05), BEARD, head)
        sphere(n("MouthB"), hc + Vector((0, -0.158, -0.105)), (0.04, 0.02, 0.014), MOUTH, head)
        for sx in (-1, 1):
            box(n(f"BeardStache{sx}"), hc + Vector((sx * 0.035, -0.172, -0.068)), (0.075, 0.025, 0.024), HAIR, head,
                bevel=0.01, rot=(0, sx * 0.25, 0))
    if grumpy:
        # permanently bitter face: steep angry brows + downturned frown
        for sx in (-1, 1):
            box(n(f"AngryBrow{sx}"), hc + Vector((sx * 0.066, -0.176, 0.078)), (0.1, 0.026, 0.032), HAIR, head,
                bevel=0.006, rot=(0, sx * 0.12, sx * 0.62))
        for i, (dx, dz) in enumerate(((-0.05, -0.088), (-0.025, -0.1), (0, -0.108), (0.025, -0.1), (0.05, -0.088))):
            sphere(n(f"Frown{i}"), hc + Vector((dx, -0.156, dz)), (0.016, 0.013, 0.012), MOUTH, head)
        # grumpy stress line between the brows
        box(n("Scowl"), hc + Vector((0, -0.172, 0.055)), (0.012, 0.02, 0.05), SKIN, head, bevel=0.004)

    return {"root": root, "torso": torso, "segs": segs}


CHARS = {
    "oren": build_character("oren", (0.72, 0.5, 0.36), (0.85, 0.12, 0.1), (0.04, 0.03, 0.03),
                            belly=0.9, hair_style="curly", beard=True, chain=True),
    "shmulik": build_character("shmulik", (0.80, 0.56, 0.42), (0.93, 0.93, 0.90), (0.12, 0.08, 0.06),
                               hair_style="balding", mustache=True),
    "saba": build_character("saba", (0.86, 0.66, 0.56), (0.55, 0.7, 0.85), (0.9, 0.9, 0.9),
                            belly=1.1, hair_style="balding", mustache=True, glasses=True),
    "tzachi": build_character("tzachi", (0.62, 0.4, 0.26), None, (0.05, 0.04, 0.03),
                              belly=0.72, arm=1.5, hair_style="buzz", pecs=True, chain=True),
    "lihu": build_character("lihu", (0.84, 0.62, 0.48), (0.12, 0.55, 0.3), (0.9, 0.72, 0.25),
                            belly=0.95, arm=1.2, hair_style="buzz", beard=True, shades=True, chain=True),
    "cop": build_character("cop", (0.78, 0.55, 0.42), (0.1, 0.2, 0.55), (0.1, 0.08, 0.06),
                           belly=1.05, hair_style="buzz", mustache=True, shades=True, hat=True,
                           leg=(0.06, 0.08, 0.25), foot=(0.03, 0.03, 0.03)),
    "alien": build_character("alien", (0.35, 0.8, 0.35), None, (0.2, 0.6, 0.2),
                             belly=0.85, hair_style="none", alien=True, socks=False),
    "baby": build_character("baby", (0.98, 0.82, 0.74), (0.6, 0.85, 0.95), (0.25, 0.16, 0.1),
                            belly=1.15, arm=0.85, hair_style="tuft", pacifier=True),
    "king": build_character("king", (0.8, 0.58, 0.44), (0.5, 0.1, 0.55), (0.2, 0.15, 0.1),
                            belly=1.05, hair_style="balding", beard=True, crown=True, chain=True),
    "pm": build_character("pm", (0.82, 0.6, 0.46), (0.93, 0.93, 0.95), (0.35, 0.35, 0.37),
                          belly=1.0, hair_style="combover", mustache=False, sash=True, medal=True, glasses=True),
    "chef": build_character("chef", (0.78, 0.56, 0.42), (0.97, 0.97, 0.97), (0.1, 0.08, 0.06),
                            belly=1.1, hair_style="balding", mustache=True, ),
    "grandma": build_character("grandma", (0.9, 0.72, 0.64), (0.7, 0.4, 0.6), (0.92, 0.92, 0.95),
                               belly=1.05, hair_style="bun", glasses=True),
    "cowboy": build_character("cowboy", (0.8, 0.56, 0.4), (0.6, 0.35, 0.2), (0.1, 0.08, 0.06),
                              hair_style="balding", mustache=True, hat="cowboy"),
    "clown": build_character("clown", (0.98, 0.9, 0.86), (0.9, 0.2, 0.3), (1.0, 0.3, 0.1),
                             belly=1.1, hair_style="curly", clown=True),
    "robot": build_character("robot", (0.62, 0.64, 0.68), (0.5, 0.52, 0.56), (0.3, 0.3, 0.3),
                             hair_style="none", robot=True, socks=False),
    "ninja": build_character("ninja", (0.8, 0.58, 0.44), (0.1, 0.1, 0.12), (0.05, 0.05, 0.05),
                             hair_style="none", ninja=True),
    "leader1": build_character("leader1", (0.82, 0.6, 0.46), (0.9, 0.9, 0.92), (0.3, 0.3, 0.33),
                               belly=1.05, hair_style="combover", glasses=True, sash=True, medal=True),
    "leader2": build_character("leader2", (0.78, 0.56, 0.42), (0.95, 0.95, 0.97), (0.12, 0.1, 0.08),
                               belly=1.15, hair_style="balding", mustache=True, sash=True, medal=True),
    "leader3": build_character("leader3", (0.8, 0.58, 0.44), (0.9, 0.92, 0.95), (0.6, 0.6, 0.62),
                               belly=1.0, hair_style="buzz", beard=True, glasses=True, sash=True, medal=True),
    "ari": build_character("ari", (0.78, 0.56, 0.42), (0.1, 0.1, 0.12), (0.05, 0.04, 0.03),
                           hair_style="curly", shades=True, chain=True),
    "eli": build_character("eli", (0.74, 0.52, 0.4), (0.2, 0.4, 0.7), (0.06, 0.05, 0.04),
                           belly=0.85, hair_style="buzz", beard=True, pecs=True, chain=True),
    "yotam": build_character("yotam", (0.82, 0.6, 0.46), (0.95, 0.85, 0.2), (0.1, 0.08, 0.06),
                             belly=0.9, hair_style="buzz", shades=True, chain=True, crown=True, pecs=True),
    # exclusive grumpy character — original design
    "johnny": build_character("johnny", (0.76, 0.54, 0.42), (0.17, 0.19, 0.24), (0.07, 0.06, 0.05),
                              belly=1.05, hair_style="buzz", beard=True, mustache=True, grumpy=True, chain=True),
    # --- more original characters ---
    "rapper": build_character("rapper", (0.5, 0.34, 0.24), (0.08, 0.08, 0.1), (0.04, 0.03, 0.03),
                              belly=0.95, hair_style="buzz", beard=True, shades=True, chain=True),
    "hipster": build_character("hipster", (0.82, 0.6, 0.46), (0.12, 0.5, 0.5), (0.3, 0.18, 0.08),
                               belly=0.9, hair_style="curly", beard=True, glasses=True),
    "coach": build_character("coach", (0.74, 0.5, 0.36), None, (0.05, 0.04, 0.03),
                             belly=0.7, arm=1.6, hair_style="buzz", pecs=True),
    "prof": build_character("prof", (0.86, 0.66, 0.56), (0.93, 0.93, 0.95), (0.9, 0.9, 0.92),
                            belly=1.05, hair_style="combover", beard=True, glasses=True),
}


# ---------- scratching sticks: built in the forearm's own frame, the game hangs them on the scratching arm ----------
ROBO = mat("RoboRed", (0.85, 0.1, 0.1), 0.4, 0.2)


def stick(sid, shaft, claw, length, fancy=None):
    e = empty(f"Stick_{sid}")
    z0, z1 = L_FORE + 0.03, L_FORE + 0.03 + length
    limb(f"Stick_{sid}_Shaft", (0, -0.035, z0), (0, -0.05, z1), 0.012, shaft, e)
    for i in range(4):                                     # little claw hand at the tip
        x = -0.027 + i * 0.018
        limb(f"Stick_{sid}_Claw{i}", (x * 0.6, -0.05, z1), (x, -0.085, z1 + 0.045), 0.006, claw, e)
    if fancy == "gem":
        sphere(f"Stick_{sid}_Gem", (0, -0.035, z0 - 0.01), 0.022, RED, e)
    if fancy == "robo":
        for i in range(3):
            sphere(f"Stick_{sid}_Joint{i}", (0, -0.035 - 0.015 * i * length / 0.3, z0 + i * length / 2), 0.02, METAL, e)
        box(f"Stick_{sid}_Motor", (0, -0.035, z0 + 0.02), (0.05, 0.04, 0.06), ROBO, e, bevel=0.008)
    return e


stick("wood", WOOD, WOOD, 0.2)
stick("gold", GOLD, GOLD, 0.22, "gem")
stick("robo", METAL, ROBO, 0.26, "robo")

FOAM = mat("Foam", (0.93, 0.18, 0.2), 0.8)
_fe = empty("Stick_foam")
_z0 = L_FORE + 0.03
limb("Stick_foam_Shaft", (0, -0.04, _z0), (0, -0.05, _z0 + 0.14), 0.02, FOAM, _fe)
sphere("Stick_foam_Hand", (0, -0.05, _z0 + 0.2), (0.075, 0.05, 0.085), FOAM, _fe)
box("Stick_foam_Finger", (0, -0.05, _z0 + 0.33), (0.05, 0.05, 0.13), FOAM, _fe, bevel=0.025)
box("Stick_foam_Nail", (0, -0.05, _z0 + 0.4), (0.052, 0.052, 0.02), WHITE, _fe, bevel=0.008)

# ---------- street pieces for the police chase (the game clones and scrolls them; the road runs along Y) ----------
ASPHALT = mat("Asphalt", (0.2, 0.2, 0.23), 0.9)
PAVE = mat("Pavement", (0.72, 0.72, 0.7), 0.9)
GRASS = mat("Grass", (0.3, 0.62, 0.25), 1.0)
LEAF = mat("Leaf", (0.18, 0.5, 0.2), 0.9)
WINDOW = mat("WindowLit", (1.0, 0.9, 0.55), 0.4, emit=(1.0, 0.85, 0.45))

g = empty("Run_Ground")
box("Run_Road", (0, 0, -0.05), (5.0, 24, 0.1), ASPHALT, g, bevel=0)
for sx in (-1, 1):
    box(f"Run_Walk{sx}", (sx * 3.6, 0, 0.02), (2.2, 24, 0.24), PAVE, g, bevel=0)
    box(f"Run_Grass{sx}", (sx * 12.7, 0, -0.05), (16, 24, 0.1), GRASS, g, bevel=0)
    for j in range(6):
        box(f"Run_Dash{sx}_{j}", (sx * 0.78, -10 + j * 4, 0.004), (0.1, 1.6, 0.008), WHITE, g, bevel=0)


def building(bid, w, d, h, rgb, rows, cols):
    e = empty(f"Run_Building{bid}")
    box(f"Run_Building{bid}_Body", (0, 0, h / 2), (w, d, h), mat(f"Building{bid}", rgb, 0.9), e, bevel=0)
    box(f"Run_Building{bid}_Roof", (0, 0, h + 0.1), (w + 0.3, d + 0.3, 0.2), PAVE, e, bevel=0)
    for sx in (-1, 1):
        for r in range(rows):
            for c in range(cols):
                y = (c - (cols - 1) / 2) * (d / cols)
                box(f"Run_Building{bid}_Win{sx}_{r}_{c}", (sx * (w / 2 + 0.01), y, 1.6 + r * 1.5),
                    (0.04, d / cols * 0.55, 0.8), WINDOW if (r + c + bid) % 3 else SKY, e, bevel=0)
        box(f"Run_Building{bid}_Door{sx}", (sx * (w / 2 + 0.01), 0, 0.75), (0.04, 0.9, 1.5), WOOD, e, bevel=0)


building(0, 5, 6, 6.5, (0.85, 0.6, 0.45), 3, 3)
building(1, 5, 7, 9.5, (0.55, 0.65, 0.8), 5, 3)
building(2, 4.5, 5, 4.8, (0.9, 0.82, 0.55), 2, 2)
t = empty("Run_Tree")
cyl("Run_Tree_Trunk", (0, 0, 0.9), 0.14, 1.8, WOOD, t, verts=8)
sphere("Run_Tree_Top", (0, 0, 2.4), (1.0, 1.0, 0.9), LEAF, t)
sphere("Run_Tree_Top2", (0.3, 0.2, 3.0), 0.65, LEAF, t)

o = empty("Obs_Barrier")                                  # low: jump over it
for sx in (-1, 1):
    box(f"Obs_Barrier_Post{sx}", (sx * 0.6, 0, 0.3), (0.08, 0.3, 0.6), WHITE, o, bevel=0.01)
for i in range(6):
    box(f"Obs_Barrier_Stripe{i}", (-0.55 + i * 0.22, 0, 0.42), (0.22, 0.06, 0.22), RED if i % 2 else WHITE, o, bevel=0)
o = empty("Obs_Bar")                                      # high: slide under it
for sx in (-1, 1):
    cyl(f"Obs_Bar_Pole{sx}", (sx * 0.68, 0, 0.95), 0.05, 1.9, METAL, o, verts=10)
for i in range(6):
    box(f"Obs_Bar_Stripe{i}", (-0.575 + i * 0.23, 0, 1.45), (0.23, 0.12, 0.5), YELLOW if i % 2 else BLACK, o, bevel=0)


def car(cid, rgb):
    e = empty(f"Obs_Car{cid}")                             # full block: change lane
    m = mat(f"CarPaint{cid}", rgb, 0.35, 0.2)
    box(f"Obs_Car{cid}_Body", (0, 0, 0.55), (1.25, 2.5, 0.6), m, e, bevel=0.12)
    box(f"Obs_Car{cid}_Cabin", (0, 0.15, 1.05), (1.1, 1.3, 0.5), m, e, bevel=0.14)
    box(f"Obs_Car{cid}_Glass", (0, 0.15, 1.07), (1.12, 1.0, 0.36), BLACK, e, bevel=0.05)
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        cyl(f"Obs_Car{cid}_Wheel{i}", (sx * 0.6, sy * 0.8, 0.28), 0.28, 0.2, BLACK, e, rot=(0, math.pi / 2, 0), verts=14)
    for sx in (-1, 1):
        sphere(f"Obs_Car{cid}_Light{sx}", (sx * 0.42, -1.25, 0.6), (0.12, 0.04, 0.08), LAMP, e)
        sphere(f"Obs_Car{cid}_Tail{sx}", (sx * 0.42, 1.25, 0.6), (0.12, 0.04, 0.08), RED, e)


car(0, (0.85, 0.15, 0.12))
car(1, (0.15, 0.4, 0.85))
c = empty("Run_Coin")
cyl("Run_Coin_Disc", (0, 0, 0), 0.22, 0.05, GOLD, c, rot=(math.pi / 2, 0, 0), verts=20)
cyl("Run_Coin_Inner", (0, 0, 0), 0.15, 0.06, YELLOW, c, rot=(math.pi / 2, 0, 0), verts=20)

# ---------- standing NPCs for the "sneak" mode (built facing -Y -> +Z in-game, toward the player) ----------
def build_npc(nid, skin, shirt, pants, hair, scale=1.0, hat=None, apron=None, stripes=False, cross=False,
               tank=False, shades=False, chain=False, pstripe=False, gel=False, scarf=False):
    n = lambda t: f"NPC_{nid}_{t}"
    SK = mat(n("Skin"), skin, 0.6)
    SH = mat(n("Shirt"), shirt, 0.9)
    PA = mat(n("Pants"), pants, 0.8)
    HR = mat(n("Hair"), hair, 0.9)
    e = empty(n("Root"))
    e.scale = (scale, scale, scale)
    ARM = SK if tank else SH
    for sx in (-1, 1):
        limb(n(f"Leg{sx}"), (sx * 0.12, 0, 0.0), (sx * 0.12, 0, 0.82), 0.1, PA, e)
        box(n(f"Shoe{sx}"), (sx * 0.12, -0.08, 0.04), (0.14, 0.26, 0.08), WHITE if tank else BLACK, e, bevel=0.02)
        limb(n(f"Arm{sx}"), (sx * 0.3, 0, 1.5), (sx * 0.34, 0.02, 0.98), 0.07, ARM, e)
        sphere(n(f"Hand{sx}"), (sx * 0.34, 0.03, 0.93), 0.065, SK, e)
        if pstripe:
            box(n(f"PStripe{sx}"), (sx * 0.17, -0.1, 0.45), (0.03, 0.02, 0.8), WHITE, e, bevel=0)
        if tank:
            box(n(f"Strap{sx}"), (sx * 0.14, 0, 1.45), (0.1, 0.3, 0.2), SH, e, bevel=0.03)
    box(n("Torso"), (0, 0, 1.2), (0.52, 0.3, 0.78), SH, e, bevel=0.08)
    box(n("Pelvis"), (0, 0, 0.84), (0.46, 0.28, 0.2), PA, e, bevel=0.05)
    if apron:
        box(n("Apron"), (0, -0.16, 1.1), (0.4, 0.04, 0.6), mat(n("Apron"), apron, 0.9), e, bevel=0.02)
    if stripes:
        for i in range(4):
            box(n(f"Stripe{i}"), (0, -0.152, 1.45 - i * 0.22), (0.53, 0.02, 0.1), BLACK, e, bevel=0)
    if cross:
        box(n("CrossV"), (0, -0.152, 1.3), (0.08, 0.02, 0.22), RED, e, bevel=0)
        box(n("CrossH"), (0, -0.152, 1.3), (0.22, 0.02, 0.08), RED, e, bevel=0)
    if chain:
        torus(n("Chain"), (0, -0.05, 1.5), 0.11, 0.013, GOLD, e, rot=(0.5, 0, 0))
        sphere(n("Pendant"), (0, -0.16, 1.44), (0.03, 0.015, 0.04), GOLD, e)
    if scarf:
        SC = mat(n("Scarf"), (0.82, 0.08, 0.1), 0.85)      # recoloured at runtime to your underwear
        torus(n("Scarf"), (0, -0.02, 1.56), 0.135, 0.045, SC, e, rot=(0.35, 0, 0))
        box(n("ScarfEndA"), (0.1, -0.13, 1.28), (0.11, 0.05, 0.42), SC, e, bevel=0.01, rot=(0.1, 0, -0.12))
        box(n("ScarfEndB"), (0.02, -0.14, 1.26), (0.11, 0.05, 0.38), SC, e, bevel=0.01, rot=(0.1, 0, 0.1))
    cyl(n("Neck"), (0, 0, 1.62), 0.06, 0.1, SK, e)
    hc = Vector((0, 0, 1.78))
    sphere(n("Head"), hc, (0.15, 0.16, 0.17), SK, e)
    for sx in (-1, 1):
        sphere(n(f"Ear{sx}"), hc + Vector((sx * 0.15, 0.01, 0)), (0.025, 0.035, 0.045), SK, e)
        sphere(n(f"Eye{sx}"), hc + Vector((sx * 0.055, -0.135, 0.025)), (0.032, 0.02, 0.032), WHITE, e)
        sphere(n(f"Pupil{sx}"), hc + Vector((sx * 0.055, -0.152, 0.02)), 0.012, BLACK, e)
        box(n(f"Brow{sx}"), hc + Vector((sx * 0.058, -0.15, 0.07)), (0.07, 0.018, 0.018), HR, e, bevel=0.006)
    sphere(n("Nose"), hc + Vector((0, -0.165, -0.015)), (0.03, 0.035, 0.035), SK, e)
    sphere(n("Mouth"), hc + Vector((0, -0.14, -0.09)), (0.035, 0.018, 0.012), MOUTH, e)
    sphere(n("HairBack"), hc + Vector((0, 0.06, 0.03)), (0.158, 0.13, 0.15), HR, e)
    sphere(n("HairTop"), hc + Vector((0, -0.02, 0.085)), (0.155, 0.14, 0.12), HR, e)
    if gel:
        for gx in (-0.07, 0, 0.07):
            cone(n(f"Spike{gx}"), hc + Vector((gx, -0.03, 0.17)), 0.035, 0.0, 0.1, mat(n(f"Gel{gx}"), hair, 0.25), e, rot=(0.2, 0, 0))
    if shades:
        box(n("Shades"), hc + Vector((0, -0.145, 0.03)), (0.22, 0.03, 0.06), BLACK, e, bevel=0.01)
        for sx in (-1, 1):
            limb(n(f"ShadeArm{sx}"), hc + Vector((sx * 0.1, -0.14, 0.035)), hc + Vector((sx * 0.16, 0.02, 0.03)), 0.006, BLACK, e)
    if nid == "woman":
        for sx in (-1, 1):
            sphere(n(f"HairLong{sx}"), hc + Vector((sx * 0.14, 0.05, -0.14)), (0.07, 0.1, 0.16), HR, e)
    if hat == "nurse":
        box(n("Cap"), hc + Vector((0, 0.02, 0.15)), (0.2, 0.18, 0.06), WHITE, e, bevel=0.01)
        box(n("CapCrossV"), hc + Vector((0, -0.11, 0.17)), (0.03, 0.02, 0.07), RED, e, bevel=0)
        box(n("CapCrossH"), hc + Vector((0, -0.11, 0.17)), (0.07, 0.02, 0.03), RED, e, bevel=0)
    if hat == "cap":
        sphere(n("CapDome"), hc + Vector((0, 0.01, 0.1)), (0.16, 0.16, 0.1), mat(n("Cap"), (0.1, 0.1, 0.12), 0.6), e)
        box(n("CapBrim"), hc + Vector((0, -0.19, 0.06)), (0.2, 0.16, 0.02), mat(n("Cap"), (0.1, 0.1, 0.12), 0.6), e, bevel=0.01, rot=(0.25, 0, 0))
    return e


build_npc("kid", (0.82, 0.6, 0.46), (0.9, 0.2, 0.2), (0.15, 0.2, 0.55), (0.1, 0.07, 0.05), scale=0.78, hat="cap")
build_npc("woman", (0.86, 0.66, 0.54), (0.8, 0.3, 0.6), (0.1, 0.1, 0.5), (0.35, 0.2, 0.08))
build_npc("man", (0.74, 0.52, 0.4), (0.25, 0.45, 0.35), (0.15, 0.16, 0.2), (0.08, 0.06, 0.05))
build_npc("nurse", (0.8, 0.58, 0.46), (0.96, 0.96, 0.98), (0.95, 0.95, 0.97), (0.3, 0.18, 0.08), hat="nurse", cross=True)
build_npc("ref", (0.72, 0.5, 0.38), (0.97, 0.97, 0.97), (0.08, 0.08, 0.09), (0.05, 0.04, 0.03), stripes=True, hat="cap")
build_npc("cashier", (0.78, 0.56, 0.44), (0.9, 0.75, 0.2), (0.2, 0.2, 0.24), (0.1, 0.08, 0.06), apron=(0.1, 0.4, 0.75))
build_npc("ars1", (0.7, 0.48, 0.36), (0.97, 0.97, 0.98), (0.06, 0.06, 0.07), (0.06, 0.05, 0.04),
          tank=True, shades=True, chain=True, pstripe=True, gel=True)
build_npc("ars2", (0.66, 0.46, 0.34), (0.08, 0.08, 0.1), (0.07, 0.07, 0.08), (0.05, 0.04, 0.03),
          tank=True, shades=True, chain=True, pstripe=True, gel=True)
build_npc("ars3", (0.72, 0.5, 0.38), (0.8, 0.1, 0.12), (0.08, 0.08, 0.09), (0.05, 0.04, 0.03),
          tank=True, shades=True, chain=True, pstripe=True, hat="cap")
build_npc("ultra", (0.64, 0.44, 0.33), (0.07, 0.07, 0.08), (0.06, 0.06, 0.07), (0.04, 0.03, 0.03),
          scale=1.18, tank=True, shades=True, chain=True, pstripe=True, gel=True, scarf=True)

# ---------- sneak-mode rooms (each group placed at the origin by the game) ----------
SHELF = mat("Shelf", (0.6, 0.6, 0.62), 0.6)
BED = mat("Bed", (0.95, 0.96, 0.98), 0.9)
BEDFRAME = mat("BedFrame", (0.7, 0.72, 0.75), 0.4, 0.6)
COURTFLOOR = mat("CourtFloor", (0.82, 0.6, 0.32), 0.5)
COURTWALL = mat("CourtWall", (0.55, 0.3, 0.2), 0.8)
HOSPWALL = mat("HospWall", (0.82, 0.9, 0.92), 0.95)
SUPERWALL = mat("SuperWall", (0.9, 0.88, 0.8), 0.95)
SIGN = mat("Sign", (0.85, 0.15, 0.12), 0.6)

# supermarket
sm = empty("SneakRoom_super")
box("SM_Floor", (0, -1, -0.05), (16, 14, 0.1), PAVE, sm, bevel=0)
box("SM_Wall", (0, 3.0, 2.2), (16, 0.1, 5), SUPERWALL, sm, bevel=0)
box("SM_Sign", (0, 2.9, 3.6), (4, 0.12, 0.9), SIGN, sm, bevel=0.03)
for sx in (-1, 1):
    base = sx * 4.2
    box(f"SM_Shelf{sx}", (base, 2.3, 1.1), (3.2, 0.9, 2.2), SHELF, sm, bevel=0.03)
    for r in range(3):
        for c in range(5):
            box(f"SM_Prod{sx}_{r}_{c}", (base - 1.3 + c * 0.65, 1.9, 0.55 + r * 0.62),
                (0.4, 0.3, 0.42), mat(f"Prod{sx}{r}{c}", (0.3 + 0.2 * ((c + r) % 3), 0.5 - 0.1 * (c % 2), 0.2 + 0.2 * (r % 2)), 0.7),
                sm, bevel=0.02)
box("SM_Cart", (-1.6, -0.5, 0.35), (0.7, 1.0, 0.5), SHELF, sm, bevel=0.05)

# hospital
hp = empty("SneakRoom_hospital")
box("HP_Floor", (0, -1, -0.05), (16, 14, 0.1), mat("HospFloor", (0.85, 0.9, 0.9), 0.5), hp, bevel=0)
box("HP_Wall", (0, 3.0, 2.2), (16, 0.1, 5), HOSPWALL, hp, bevel=0)
box("HP_CrossV", (0, 2.9, 3.3), (0.3, 0.12, 1.0), RED, hp, bevel=0.02)
box("HP_CrossH", (0, 2.9, 3.3), (1.0, 0.12, 0.3), RED, hp, bevel=0.02)
for sx in (-1, 1):
    box(f"HP_Bed{sx}", (sx * 4.0, 2.2, 0.5), (1.6, 2.6, 0.3), BED, hp, bevel=0.05)
    box(f"HP_BedFrame{sx}", (sx * 4.0, 3.3, 0.7), (1.6, 0.1, 0.7), BEDFRAME, hp, bevel=0.02)
    sphere(f"HP_Pillow{sx}", (sx * 4.0, 2.9, 0.72), (0.5, 0.35, 0.18), WHITE, hp)
    cyl(f"HP_IV{sx}", (sx * 5.3, 2.4, 1.0), 0.02, 2.0, METAL, hp, verts=8)
    sphere(f"HP_IVBag{sx}", (sx * 5.3, 2.4, 1.9), (0.1, 0.06, 0.16), SKY, hp)

# basketball court
ct = empty("SneakRoom_court")
box("CT_Floor", (0, -1, -0.05), (16, 14, 0.1), COURTFLOOR, ct, bevel=0)
box("CT_Wall", (0, 3.0, 2.2), (16, 0.1, 5), COURTWALL, ct, bevel=0)
torus("CT_Circle", (0, -0.6, 0.01), 1.4, 0.03, WHITE, ct, scale=(1, 1, 0.3))
box("CT_Line", (0, 2.4, 0.01), (10, 0.06, 0.02), WHITE, ct, bevel=0)
cyl("CT_HoopPole", (3.2, 2.7, 1.6), 0.08, 3.2, BLACK, ct, verts=10)
box("CT_Backboard", (3.2, 2.2, 3.1), (1.2, 0.08, 0.8), WHITE, ct, bevel=0.02)
box("CT_BoardBox", (3.2, 2.15, 2.95), (0.5, 0.04, 0.4), SIGN, ct, bevel=0)
torus("CT_Rim", (3.2, 1.95, 2.75), 0.23, 0.025, SIGN, ct, rot=(math.pi / 2, 0, 0))
cone("CT_Net", (3.2, 1.95, 2.55), 0.22, 0.12, 0.35, WHITE, ct)
sphere("CT_Ball", (-2.5, -0.3, 0.24), 0.24, mat("CTBall", (0.85, 0.36, 0.08), 0.75), ct)

# ---------- iconic white plastic (Keter-style) chair ----------
PLASTICW = mat("PlasticWhite", (0.95, 0.95, 0.93), 0.4)


def keter(name, parent):
    e = empty(name, parent=parent)
    box(name + "Seat", (0, 0, 0.45), (0.44, 0.44, 0.05), PLASTICW, e, bevel=0.03)
    box(name + "Back", (0, 0.2, 0.75), (0.42, 0.05, 0.42), PLASTICW, e, bevel=0.03, rot=(-0.12, 0, 0))
    for i in range(3):
        box(f"{name}Slat{i}", (0, 0.205 - i * 0.004, 0.62 + i * 0.12), (0.4, 0.03, 0.03), PLASTICW, e, bevel=0.01, rot=(-0.12, 0, 0))
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
        cyl(f"{name}Leg{i}", (sx * 0.19, sy * 0.19, 0.22), 0.02, 0.44, PLASTICW, e, verts=8)
    return e


keter("KeterChair", None)

# ---------- fight-mode scenes ----------
SAND = mat("Sand", (0.92, 0.82, 0.55), 0.9)
SEA = mat("Sea", (0.2, 0.55, 0.85), 0.3, emit=(0.1, 0.35, 0.6))
DECK = mat("Deck", (0.82, 0.83, 0.86), 0.5)
POOLW = mat("Pool", (0.25, 0.65, 0.95), 0.2, emit=(0.15, 0.45, 0.75))
PALM = mat("Palm", (0.25, 0.55, 0.2), 0.8)
TRUNK = mat("Trunk", (0.5, 0.35, 0.2), 0.7)
UMBRELLA = mat("Umbrella", (0.9, 0.25, 0.25), 0.7)
FLOAT = mat("Float", (1.0, 0.75, 0.2), 0.6)

bch = empty("FightRoom_beach")
box("BCH_Sand", (0, -1, -0.05), (18, 16, 0.1), SAND, bch, bevel=0)
box("BCH_Sea", (0, 5.5, 0.4), (20, 0.2, 2.6), SEA, bch, bevel=0)
box("BCH_SeaFar", (0, 6.0, 1.6), (20, 0.2, 3), SKY, bch, bevel=0)
for i, x in enumerate((-5.5, 5.0)):
    cyl(f"BCH_Trunk{i}", (x, 3.5, 1.6), 0.16, 3.2, TRUNK, bch, verts=10, rot=(0.12 * (1 if i else -1), 0, 0))
    for j in range(6):
        a = j / 6 * math.tau
        cone(f"BCH_Leaf{i}_{j}", (x + math.cos(a) * 0.9, 3.5 + math.sin(a) * 0.5, 3.2), 0.1, 0.0, 1.5, PALM, bch,
             rot=(math.sin(a) * 0.9, math.cos(a) * 0.9, 0))
cyl("BCH_UmbPole", (3.4, 1.5, 0.9), 0.03, 1.8, WOOD, bch, verts=8)
cone("BCH_Umbrella", (3.4, 1.5, 1.9), 1.0, 0.0, 0.5, UMBRELLA, bch)
keter("BCH_Chair0", bch).location = (-3.4, 1.2, 0)
keter("BCH_Chair1", bch).location = (4.2, 0.6, 0)

wtr = empty("FightRoom_water")
box("WTR_Deck", (0, -1, -0.05), (18, 16, 0.1), DECK, wtr, bevel=0)
box("WTR_Pool", (0, 4.2, 0.02), (9, 5, 0.06), POOLW, wtr, bevel=0)
box("WTR_PoolEdge", (0, 1.5, 0.08), (9.4, 0.3, 0.16), WHITE, wtr, bevel=0.02)
# a simple slide
for i in range(7):
    box(f"WTR_Slide{i}", (-5.5 + i * 0.1, 4.5 - i * 0.2, 3.2 - i * 0.42), (0.9, 0.9, 0.12), POOLW, wtr, bevel=0.03, rot=(0.5, 0, 0))
cyl("WTR_SlideLeg", (-5.0, 4.5, 1.6), 0.08, 3.2, METAL, wtr, verts=8)
for i, (x, y) in enumerate(((-2.5, 3.5), (2.0, 4.5), (0, 2.8))):
    torus(f"WTR_Float{i}", (x, y, 0.1), 0.4, 0.14, FLOAT, wtr, rot=(math.pi / 2, 0, 0))
keter("WTR_Chair0", wtr).location = (-3.8, 0.8, 0)
keter("WTR_Chair1", wtr).location = (4.0, 1.0, 0)



# ---------- poses ----------
def rot(*steps):
    m = Matrix.Identity(3)
    for axis, ang in steps:
        m = Matrix.Rotation(ang, 3, axis) @ m
    return m


LIE = Matrix(((0, 0, 1), (-1, 0, 0), (0, -1, 0)))       # spine along +X, belly up
SCRATCH = {"R": Vector((-0.13, -0.26, 0.12)), "L": Vector((0.13, -0.26, 0.12))}   # torso-local wrist spot


def T(v):
    return ("t", Vector(v))


def W(v):
    return ("w", Vector(v))


UP = Vector((0, 0, 1))
POSES = {
    "classic": dict(
        pos=P0, rot=rot(), scratch=["R"], can=True,
        wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (W((0.47, -0.4, 0.8)), (0.7, 0.2, -0.6))},
        ankle={"R": (W((-0.50, -0.66, 0.12)), UP, (-0.3, -1, 0)), "L": (W((0.50, -0.66, 0.12)), UP, (0.3, -1, 0))},
    ),
    "stretch": dict(
        pos=Vector((0, -0.14, 0.61)), rot=rot(("X", -0.28)), scratch=["R"], can=False,
        wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (T((0.1, 0.24, 0.95)), (1, 0.3, 0.1))},
        ankle={"R": (W((-0.22, -1.1, 0.14)), UP, (-0.2, -0.3, 1)), "L": (W((0.22, -1.1, 0.14)), UP, (0.2, -0.3, 1))},
    ),
    "lying": dict(
        pos=Vector((-0.2, -0.05, 0.7)), rot=rot(("X", 0.5), ("Y", -0.3)) @ LIE, scratch=["L"], can=False,
        wrist={"L": (T(SCRATCH["L"]), (0, -0.5, 1)), "R": (T((-0.1, 0.1, 1.12)), (0, 1, 0.6))},
        ankle={"R": (W((-1.22, 0.12, 0.9)), UP, (-0.3, 0, 1)), "L": (W((-0.85, -0.2, 0.62)), (0, -0.2, 1), (-1, 0, 0.3))},
    ),
    "double": dict(
        pos=P0, rot=rot(), scratch=["R", "L"], can=False,
        wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (T(SCRATCH["L"]), (1, -0.4, 0.2))},
        ankle={"R": (W((-0.66, -0.56, 0.12)), UP, (-0.5, -1, 0)), "L": (W((0.66, -0.56, 0.12)), UP, (0.5, -1, 0))},
    ),
}


# running, jumping and sliding for the police-chase mode (the character faces -Y, pelvis around z=1)
def run_pose(i, cop=False):
    th = math.tau * i / 8
    def ankle(sx, a):
        return (W((sx * 0.13, 0.05 - 0.38 * math.cos(a), 0.12 + 0.32 * max(0.0, math.sin(a)))), (0, -1, 0.3), (0, -1, -0.3))
    def swing(sx, a):
        return (W((sx * 0.4, 0.05 - 0.28 * math.cos(a), 1.07 + 0.12 * math.cos(a))), (sx * 0.3, 1, 0))
    return dict(
        pos=Vector((0, 0, 1.0 + 0.03 * math.cos(2 * th))), rot=rot(("X", 0.3)), scratch=[] if cop else ["R"], can=False,
        wrist={"R": swing(-1, th + math.pi) if cop else (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": swing(1, th)},
        ankle={"R": ankle(-1, th), "L": ankle(1, th + math.pi)},
    )


POSES["lean"] = dict(
    pos=Vector((0, -0.1, 0.6)), rot=rot(("X", -0.45)), scratch=["R"], can=True,
    wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (T((0.12, 0.3, 0.98)), (1, 0.4, 0.2))},
    ankle={"R": (W((-0.32, -1.0, 0.12)), UP, (-0.2, -0.6, 1)), "L": (W((0.32, -1.0, 0.12)), UP, (0.2, -0.6, 1))},
)
POSES["perch"] = dict(
    pos=Vector((0, -0.04, 0.6)), rot=rot(("X", 0.32)), scratch=["R"], can=False,
    wrist={"R": (T(SCRATCH["R"]), (-1, -0.3, 0.2)), "L": (W((0.44, -0.52, 0.64)), (1, -0.3, 0.1))},
    ankle={"R": (W((-0.36, -0.52, 0.12)), UP, (-0.4, -1, 0)), "L": (W((0.36, -0.52, 0.12)), UP, (0.4, -1, 0))},
)
POSES["fstance"] = dict(
    pos=Vector((0, 0, 1.0)), rot=rot(("X", 0.08)), scratch=[], can=False,
    wrist={"R": (W((-0.2, -0.42, 1.4)), (-1, -0.5, 0.2)), "L": (W((0.2, -0.42, 1.4)), (1, -0.5, 0.2))},
    ankle={"R": (W((-0.26, -0.18, 0.1)), UP, (0, -1, 0.2)), "L": (W((0.26, -0.02, 0.1)), UP, (0, -1, 0.2))},
)
POSES["punchR"] = dict(
    pos=Vector((0, -0.05, 1.0)), rot=rot(("X", 0.05), ("Z", -0.1)), scratch=[], can=False,
    wrist={"R": (W((-0.06, -0.85, 1.46)), (-1, -0.7, 0)), "L": (W((0.22, -0.3, 1.4)), (1, -0.4, 0.2))},
    ankle={"R": (W((-0.26, -0.18, 0.1)), UP, (0, -1, 0.2)), "L": (W((0.26, -0.02, 0.1)), UP, (0, -1, 0.2))},
)
POSES["punchL"] = dict(
    pos=Vector((0, -0.05, 1.0)), rot=rot(("X", 0.05), ("Z", 0.1)), scratch=[], can=False,
    wrist={"R": (W((-0.22, -0.3, 1.4)), (-1, -0.4, 0.2)), "L": (W((0.06, -0.85, 1.46)), (1, -0.7, 0))},
    ankle={"R": (W((-0.26, -0.02, 0.1)), UP, (0, -1, 0.2)), "L": (W((0.26, -0.18, 0.1)), UP, (0, -1, 0.2))},
)
POSES["hurt"] = dict(
    pos=Vector((0, 0.1, 0.98)), rot=rot(("X", -0.32)), scratch=[], can=False,
    wrist={"R": (W((-0.2, -0.26, 1.5)), (-1, -0.2, 0.4)), "L": (W((0.2, -0.26, 1.5)), (1, -0.2, 0.4))},
    ankle={"R": (W((-0.3, -0.05, 0.1)), UP, (0, -1, 0.2)), "L": (W((0.3, -0.12, 0.1)), UP, (0, -1, 0.2))},
)
POSES["criss"] = dict(
    pos=P0, rot=rot(), scratch=["R"], can=True,
    wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (W((0.47, -0.4, 0.8)), (0.7, 0.2, -0.6))},
    ankle={"R": (W((0.12, -0.5, 0.42)), (0, 0, 1), (1, -0.6, 0)), "L": (W((0.34, -0.72, 0.12)), UP, (0.4, -1, 0))},
)
POSES["slouch"] = dict(
    pos=Vector((0, -0.08, 0.52)), rot=rot(("X", -0.5)), scratch=["R"], can=True,
    wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (W((0.5, -0.28, 0.72)), (1, 0, -0.4))},
    ankle={"R": (W((-0.3, -1.0, 0.12)), UP, (-0.2, -0.6, 1)), "L": (W((0.3, -1.0, 0.12)), UP, (0.2, -0.6, 1))},
)
POSES["spread"] = dict(
    pos=P0, rot=rot(), scratch=["R"], can=False,
    wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (W((0.55, -0.2, 1.1)), (1, 0.3, 0.2))},
    ankle={"R": (W((-0.72, -0.5, 0.12)), UP, (-0.6, -1, 0)), "L": (W((0.72, -0.5, 0.12)), UP, (0.6, -1, 0))},
)
for i in range(8):
    POSES[f"run{i}"] = run_pose(i)
    POSES[f"crun{i}"] = run_pose(i, cop=True)
POSES["jump"] = dict(
    pos=Vector((0, 0, 1.0)), rot=rot(("X", 0.15)), scratch=["R"], can=False,
    wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (W((0.5, -0.1, 1.8)), (1, 0, 0))},
    ankle={"R": (W((-0.15, -0.2, 0.52)), (0, -1, 0.3), (0, -1, -0.6)), "L": (W((0.15, 0.1, 0.45)), (0, -1, 0.3), (0, -1, -0.6))},
)
POSES["slide"] = dict(
    pos=Vector((0, 0, 0.3)), rot=rot(("X", -1.0)), scratch=["R"], can=False,
    wrist={"R": (T(SCRATCH["R"]), (-1, -0.4, 0.2)), "L": (W((0.42, 0.5, 0.08)), (1, 0.3, 0.5))},
    ankle={"R": (W((-0.14, -1.0, 0.14)), UP, (0, -0.3, 1)), "L": (W((0.16, -0.85, 0.3)), UP, (0, -0.3, 1))},
)


def ik(a, t, l1, l2, hint):
    """Two-bone IK: returns (mid joint, reachable end)."""
    d = t - a
    dist = min(max(d.length, 0.05), l1 + l2 - 1e-3)
    dn = d.normalized()
    t = a + dn * dist
    x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist)
    h = math.sqrt(max(l1 * l1 - x * x, 0))
    hint = Vector(hint)
    perp = hint - hint.dot(dn) * dn
    perp = perp.normalized() if perp.length > 1e-5 else Vector((0, 0, 1))
    return a + dn * x + perp * h, t


def seg_matrix(p0, p1, fwd):
    """Segment frame: +Z along the limb, +Y as close to `fwd` as possible."""
    z = (p1 - p0).normalized()
    fwd = Vector(fwd)
    y = fwd - fwd.dot(z) * z
    y = y.normalized() if y.length > 1e-5 else z.orthogonal().normalized()
    x = y.cross(z)
    return Matrix((x, y, z)).transposed()


def solve(pose):
    Tm = Matrix.Translation(pose["pos"]) @ pose["rot"].to_4x4()
    res = lambda spec: Tm @ spec[1] if spec[0] == "t" else spec[1]
    out = {"Torso": (pose["pos"], pose["rot"])}
    for side in ("R", "L"):
        sh = Tm @ (SHOULDER[side] - P0)
        target, hint = pose["wrist"][side]
        el, wr = ik(sh, res(target), L_UPPER, L_FORE, hint)
        out[f"UpperArm{side}"] = (sh, seg_matrix(sh, el, UP))
        out[f"Forearm{side}"] = (el, seg_matrix(el, wr, UP))
        hip = Tm @ (HIP[side] - P0)
        target, hint, toe = pose["ankle"][side]
        kn, an = ik(hip, res(target), L_THIGH, L_SHIN, hint)
        out[f"Thigh{side}"] = (hip, seg_matrix(hip, kn, toe))
        out[f"Shin{side}"] = (kn, seg_matrix(kn, an, toe))
    return out


def to_gltf(p, m):
    q = m.to_quaternion()
    return {"p": [round(p.x, 5), round(p.z, 5), round(-p.y, 5)],
            "q": [round(q.x, 5), round(q.z, 5), round(-q.y, 5), round(q.w, 5)]}


pose_json = {}
for pid, pose in POSES.items():
    solved = solve(pose)
    pose_json[pid] = {"scratch": pose["scratch"], "can": pose["can"],
                      "nodes": {k: to_gltf(p, m) for k, (p, m) in solved.items()}}

# leave every character in the classic pose inside the file itself
base = solve(POSES["classic"])
for ch in CHARS.values():
    for name, (p, m) in base.items():
        o = ch["torso"] if name == "Torso" else ch["segs"][name]
        o.rotation_mode = "QUATERNION"
        o.location = p
        o.rotation_quaternion = m.to_quaternion()

data = empty("PoseData")
data["poses"] = json.dumps(pose_json)

# ---------- export ----------
bpy.context.view_layer.update()
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", export_apply=True, export_yup=True,
                          export_extras=True)
print("exported", OUT_GLB, len(bpy.data.objects), "objects", os.path.getsize(OUT_GLB) // 1024, "KB")
