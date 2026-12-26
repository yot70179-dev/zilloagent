"""App icon: python render_icon.py (after build_models.py)"""
import bpy, os, math
H=os.path.dirname(os.path.abspath(__file__)); bpy.ops.wm.open_mainfile(filepath=H+'/shtihon.blend'); s=bpy.context.scene
for o in bpy.data.objects:
    if o.type=='MESH' and o.name not in('puntchi','table'): o.hide_render=True
p=bpy.data.objects['puntchi']; p.location=(0,0,0); p.rotation_euler=(0,0,-.25)
b=next(n for n in bpy.data.materials['cloth'].node_tree.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(.02,.32,.3,1)
c=s.camera; c.location=(0,-7,4.6); c.rotation_euler=(math.radians(62.5),0,0); c.data.lens=78
s.view_settings.view_transform='Standard'; s.view_settings.exposure=-.55; s.render.resolution_x=s.render.resolution_y=512; s.cycles.samples=64; s.render.filepath=H+'/../icon.png'; bpy.ops.render.render(write_still=True)
