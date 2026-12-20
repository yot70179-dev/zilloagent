"""
Nimbo - an original cartoon superhero built procedurally in Blender.
(Not based on any existing copyrighted character.)

Run headless:
    blender --background --python nimbo_character.py

Outputs, written next to this script:
    nimbo_character.blend
    nimbo_character.glb
    nimbo_preview.png
"""
import math
import os

import bpy
from mathutils import Vector

OUT = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- scene reset
bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- materials
def make_material(name, rgb, roughness=0.5, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


TEAL = make_material("Nimbo_Teal", (0.02, 0.40, 0.38), roughness=0.45)
TANGERINE = make_material("Nimbo_Tangerine", (0.95, 0.35, 0.05), roughness=0.4)
LENS = make_material("Nimbo_Lens", (0.01, 0.01, 0.02), roughness=0.05)
BOOT = make_material("Nimbo_Boot", (0.05, 0.05, 0.07), roughness=0.55)
FLOOR = make_material("Nimbo_Floor", (0.60, 0.60, 0.62), roughness=0.9)


# ---------------------------------------------------------------- helpers
def place(obj, name, material, parent):
    obj.name = name
    obj.data.materials.append(material)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.parent = parent
    return obj


def sphere(name, loc, scale, material, parent):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, location=loc)
    obj = bpy.context.active_object
    obj.scale = scale
    return place(obj, name, material, parent)


def limb(name, p1, p2, radius, material, parent):
    """Cylinder stretched from point p1 to point p2."""
    p1, p2 = Vector(p1), Vector(p2)
    d = p2 - p1
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=32, radius=radius, depth=d.length, location=(p1 + p2) / 2
    )
    obj = bpy.context.active_object
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = d.normalized().to_track_quat("Z", "Y")
    return place(obj, name, material, parent)


def disc(name, loc, radius, depth, rot, material, parent):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=48, radius=radius, depth=depth, location=loc, rotation=rot
    )
    return place(bpy.context.active_object, name, material, parent)


def ring(name, loc, major, minor, scale, material, parent):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, location=loc
    )
    obj = bpy.context.active_object
    obj.scale = scale
    return place(obj, name, material, parent)


# ---------------------------------------------------------------- character
# Root empty keeps every part grouped under one name.
bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0, 0, 0))
root = bpy.context.active_object
root.name = "Nimbo"

# Oversized head with a tangerine tuft (cartoon proportions).
sphere("Head", (0, 0, 1.75), (0.42, 0.38, 0.40), TEAL, root)
sphere("Tuft", (0.0, 0.02, 2.13), (0.10, 0.12, 0.16), TANGERINE, root)

# Goggles: tangerine rims with glossy black lenses.
for side, s in (("Left", -1), ("Right", 1)):
    x = s * 0.17
    sphere(f"Goggle_Rim_{side}", (x, -0.33, 1.80), (0.20, 0.09, 0.17), TANGERINE, root)
    sphere(f"Goggle_Lens_{side}", (x, -0.37, 1.80), (0.15, 0.08, 0.12), LENS, root)

# Torso, chest emblem (plain tangerine disc), belt and hips.
sphere("Torso", (0, 0, 1.12), (0.36, 0.22, 0.42), TEAL, root)
disc("Chest_Emblem", (0, -0.215, 1.22), 0.13, 0.02,
     (math.pi / 2, 0, 0), TANGERINE, root)
ring("Belt", (0, 0, 0.78), 0.2, 0.03, (1.0, 0.72, 1.0), TANGERINE, root)
sphere("Hips", (0, 0, 0.66), (0.30, 0.20, 0.18), TEAL, root)

# Arms in a relaxed hero stance, with tangerine gloves.
for side, s in (("Left", -1), ("Right", 1)):
    shoulder = (s * 0.40, 0.0, 1.32)
    elbow = (s * 0.50, -0.05, 1.00)
    wrist = (s * 0.52, -0.16, 0.74)
    sphere(f"Shoulder_{side}", shoulder, (0.13, 0.13, 0.13), TEAL, root)
    limb(f"UpperArm_{side}", shoulder, elbow, 0.09, TEAL, root)
    sphere(f"Elbow_{side}", elbow, (0.09, 0.09, 0.09), TEAL, root)
    limb(f"Forearm_{side}", elbow, wrist, 0.08, TEAL, root)
    sphere(f"Glove_{side}", (wrist[0], wrist[1] - 0.02, wrist[2] - 0.10),
           (0.12, 0.12, 0.12), TANGERINE, root)

# Legs with boots.
for side, s in (("Left", -1), ("Right", 1)):
    hip = (s * 0.14, 0.0, 0.62)
    knee = (s * 0.16, -0.03, 0.34)
    ankle = (s * 0.17, 0.0, 0.10)
    sphere(f"Hip_{side}", hip, (0.12, 0.12, 0.12), TEAL, root)
    limb(f"Thigh_{side}", hip, knee, 0.11, TEAL, root)
    sphere(f"Knee_{side}", knee, (0.10, 0.10, 0.10), TEAL, root)
    limb(f"Shin_{side}", knee, ankle, 0.095, TEAL, root)
    sphere(f"Boot_{side}", (s * 0.18, -0.05, 0.10), (0.13, 0.20, 0.10), BOOT, root)


# ---------------------------------------------------------------- skeleton
# An armature (bones) drives the body parts. Each part is bound to one bone,
# so moving a bone moves the parts attached to it.
from mathutils import Matrix  # noqa: E402

bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
rig = bpy.context.active_object
rig.name = "Nimbo_Rig"
rig.parent = root
ebones = rig.data.edit_bones
for eb in list(ebones):  # drop the default bone
    ebones.remove(eb)


def add_bone(name, head, tail, parent=None, connect=False):
    eb = ebones.new(name)
    eb.head = Vector(head)
    eb.tail = Vector(tail)
    if parent:
        eb.parent = ebones[parent]
        eb.use_connect = connect
    return eb


add_bone("Root", (0, 0, 0.66), (0, 0, 0.90))                 # hips
add_bone("Spine", (0, 0, 0.90), (0, 0, 1.55), "Root", True)  # chest
add_bone("Neck", (0, 0, 1.55), (0, 0, 2.15), "Spine", True)  # head
for side, s in (("Left", -1), ("Right", 1)):
    shoulder = (s * 0.40, 0.0, 1.32)
    elbow = (s * 0.50, -0.05, 1.00)
    wrist = (s * 0.52, -0.16, 0.74)
    hip = (s * 0.14, 0.0, 0.62)
    knee = (s * 0.16, -0.03, 0.34)
    ankle = (s * 0.17, 0.0, 0.10)
    add_bone(f"UpperArm.{side}", shoulder, elbow, "Spine")
    add_bone(f"Forearm.{side}", elbow, wrist, f"UpperArm.{side}", True)
    add_bone(f"Thigh.{side}", hip, knee, "Root")
    add_bone(f"Shin.{side}", knee, ankle, f"Thigh.{side}", True)

bpy.ops.object.mode_set(mode="OBJECT")


def bind(part_name, bone_name):
    """Attach a body part to a bone without moving it."""
    part = bpy.data.objects[part_name]
    bone = rig.data.bones[bone_name]
    part.parent = rig
    part.parent_type = "BONE"
    part.parent_bone = bone_name
    bpy.context.view_layer.update()
    # Blender places bone children at the bone's tail; cancel that offset.
    bone_space = rig.matrix_world @ bone.matrix_local @ Matrix.Translation((0, bone.length, 0))
    part.matrix_parent_inverse = bone_space.inverted()


bind("Head", "Neck")
bind("Tuft", "Neck")
bind("Torso", "Spine")
bind("Chest_Emblem", "Spine")
bind("Belt", "Root")
bind("Hips", "Root")
for side in ("Left", "Right"):
    bind(f"Goggle_Rim_{side}", "Neck")
    bind(f"Goggle_Lens_{side}", "Neck")
    bind(f"Shoulder_{side}", "Spine")
    bind(f"UpperArm_{side}", f"UpperArm.{side}")
    bind(f"Elbow_{side}", f"UpperArm.{side}")
    bind(f"Forearm_{side}", f"Forearm.{side}")
    bind(f"Glove_{side}", f"Forearm.{side}")
    bind(f"Hip_{side}", "Root")
    bind(f"Thigh_{side}", f"Thigh.{side}")
    bind(f"Knee_{side}", f"Thigh.{side}")
    bind(f"Shin_{side}", f"Shin.{side}")
    bind(f"Boot_{side}", f"Shin.{side}")


# ---------------------------------------------------------------- stage
bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
ground = bpy.context.active_object
ground.name = "Nimbo_Ground"
ground.data.materials.append(FLOOR)

bpy.ops.object.light_add(type="SUN", location=(3, -4, 5))
sun = bpy.context.active_object
sun.data.energy = 3.0
sun.rotation_euler = (math.radians(50), 0, math.radians(35))

bpy.ops.object.light_add(type="AREA", location=(-3, -3, 2.5))
fill = bpy.context.active_object
fill.data.energy = 300
fill.data.size = 3

bpy.ops.object.camera_add(location=(0, -6.0, 1.3))
cam = bpy.context.active_object
cam.rotation_mode = "QUATERNION"
cam.rotation_quaternion = (Vector((0, 0, 1.15)) - cam.location).to_track_quat("-Z", "Y")
bpy.context.scene.camera = cam

world = bpy.data.worlds.new("Nimbo_World")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.75, 0.80, 0.85, 1.0)
bg.inputs["Strength"].default_value = 0.6

# ---------------------------------------------------------------- render setup
scene = bpy.context.scene
scene.world = world
scene.render.engine = "CYCLES"
scene.cycles.samples = 64
scene.render.resolution_x = 1200
scene.render.resolution_y = 1200

# Black ink outlines for a cartoon look.
scene.render.use_freestyle = True
view_layer = bpy.context.view_layer
view_layer.use_freestyle = True
lineset = view_layer.freestyle_settings.linesets.new("Nimbo_Outline")
lineset.linestyle.thickness = 3.5
lineset.linestyle.color = (0.0, 0.0, 0.0)

# ---------------------------------------------------------------- save / export
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "nimbo_character.blend"))

try:
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, "nimbo_character.glb"),
        export_format="GLB",
        use_selection=False,
    )
except Exception as exc:  # glTF add-on may be missing in some builds
    print("glTF export skipped:", exc)

scene.render.filepath = os.path.join(OUT, "nimbo_preview.png")
bpy.ops.render.render(write_still=True)
# Test pose: bend a few bones to confirm the parts follow them.
# This is only a check; the saved .blend and .glb stay in the rest pose.
def pose_bone(name, euler_deg):
    pb = rig.pose.bones[name]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = [math.radians(a) for a in euler_deg]


pose_bone("UpperArm.Right", (0, 0, 70))
pose_bone("Forearm.Right", (0, 0, 30))
pose_bone("Thigh.Left", (25, 0, 0))
pose_bone("Neck", (0, 0, -10))
scene.render.filepath = os.path.join(OUT, "nimbo_pose_test.png")
bpy.ops.render.render(write_still=True)

print("Nimbo built:", len(root.children_recursive), "parts")
