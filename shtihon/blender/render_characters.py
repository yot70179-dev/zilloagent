"""Cycles renders: a felt/wool close-up of every character for the game's gallery, plus the group shot and icon.
python render_characters.py [names...]   (after build_models.py)"""
import bpy, os, math, sys
H=os.path.dirname(os.path.abspath(__file__)); bpy.ops.wm.open_mainfile(filepath=H+'/shtihon.blend'); s=bpy.context.scene
BG=dict(puntchi='#ffb58f',dokran='#8fd8c8',kaftor='#a9c9ff',pitri='#ffdc94',zumi='#ffe58f',livi='#a5e3f2',tzabar='#bfe6a8',slili='#cdb9ff',etzba='#ffc4d6',yanshi='#c4b3f2',shuali='#ffc29c',garbon='#f7a8cb',boaz='#a5e8dc',medi='#e3c4ff',susi='#ffd3a0',tzadfi='#ffc2cb',pansi='#a9b6f0',tzavi='#cfe3b0')
SEA=['boaz','medi','susi','tzadfi','pansi','tzavi']
def lin(h): return [((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in (1,3,5)]
m=bpy.data.materials['Felt']; t=m.node_tree; b=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED'); N=t.nodes.new; L=t.links.new
# wool: fine fibres + a soft lumpy layer, and sheen for the fuzz at the edges
co=N('ShaderNodeTexCoord'); a=N('ShaderNodeTexNoise'); a.inputs['Scale'].default_value=38; a.inputs['Detail'].default_value=6; a.inputs['Distortion'].default_value=2.2
c=N('ShaderNodeTexNoise'); c.inputs['Scale'].default_value=7; ad=N('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=.45
L(co.outputs['Object'],a.inputs['Vector']); L(co.outputs['Object'],c.inputs['Vector']); L(c.outputs[0],ad.inputs[0]); L(a.outputs[0],ad.inputs[2])
bu=N('ShaderNodeBump'); bu.inputs['Strength'].default_value=.55; bu.inputs['Distance'].default_value=.05; L(ad.outputs[0],bu.inputs['Height']); L(bu.outputs[0],b.inputs['Normal'])
b.inputs['Sheen Weight'].default_value=.35; b.inputs['Sheen Roughness'].default_value=.4; b.inputs['Roughness'].default_value=.68
g=bpy.data.meshes.new('floor'); n=24; V=[]; F=[]
for i in range(n+1):
    u=i/n; y=-30+48*min(1,u*1.6) if u<.625 else 18+6*math.sin((u-.625)/.375*math.pi/2); z=0 if u<.625 else 40*(1-math.cos((u-.625)/.375*math.pi/2)); V+=[(-60,y,z),(60,y,z)]
F=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(n)]; g.from_pydata(V,[],F); g.shade_smooth(); go=bpy.data.objects.new('floor',g); s.collection.objects.link(go)
fm=bpy.data.materials.new('floor'); fb=next(x for x in fm.node_tree.nodes if x.type=='BSDF_PRINCIPLED'); fb.inputs['Roughness'].default_value=.9; g.materials.append(fm)
w=bpy.data.worlds.new('w'); s.world=w; next(x for x in w.node_tree.nodes if x.type=='BACKGROUND').inputs[0].default_value=(.75,.78,.9,1)
def light(loc,e,size,col):
    l=bpy.data.lights.new('l','AREA'); l.energy=e; l.size=size; l.color=col; o=bpy.data.objects.new('l',l); o.location=loc; s.collection.objects.link(o); k=o.constraints.new('TRACK_TO'); k.target=aim; k.track_axis='TRACK_NEGATIVE_Z'; k.up_axis='UP_Y'; return o
aim=bpy.data.objects.new('aim',None); s.collection.objects.link(aim); aim.location=(0,0,1.1)
light((-4,-5,6),420,2.5,(1,.93,.82)); light((5,-3,3),130,3,(.8,.9,1)); light((2,5,5),420,2,(1,.85,.7))
cam=bpy.data.cameras.new('c'); cam.lens=70; k=bpy.data.objects.new('c',cam); s.collection.objects.link(k); s.camera=k; tr=k.constraints.new('TRACK_TO'); tr.target=aim; tr.track_axis='TRACK_NEGATIVE_Z'; tr.up_axis='UP_Y'
s.render.engine='CYCLES'; s.cycles.samples=40; s.cycles.use_denoising=False; s.view_settings.view_transform='Standard'; s.view_settings.exposure=-.35; s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=88
M=[o for o in bpy.data.objects if o.type=='MESH' and o.name!='floor']; os.makedirs(H+'/../portraits',exist_ok=True); want=sys.argv[1:] or [*BG,'group','sea','icon','icon-wide']
home={o.name:o.location.copy() for o in M}
for name in want:
    who='puntchi' if name in('icon','icon-wide') else name; fb.inputs['Base Color'].default_value=(*lin(BG.get(who,'#7cc3b8')),1)
    for o in M: o.hide_render=o.name not in BG if name=='group' else o.name not in SEA if name=='sea' else o.name!=who; o.location=home[o.name] if name=='group' else ((SEA.index(o.name)-2.5)*2.75,0,0) if name=='sea' and o.name in SEA else (0,0,0); o.rotation_euler=(0,0,0) if name in('group','sea') else (0,0,.38)
    if name in('group','sea'):
        aim.location=(0,2.6,1) if name=='group' else (0,0,1.2); k.location=(0,-22,11) if name=='group' else (0,-23,6); cam.lens=44; s.render.resolution_x=1400; s.render.resolution_y=640; s.cycles.samples=48; out=H+('/characters.jpg' if name=='group' else '/sea.jpg')
        for o in bpy.data.objects:
            if o.type=='LIGHT': o.data.energy*=7; o.location*=2.2
    else:
        ob=bpy.data.objects[who]; hgt=max(v.co.z for v in ob.data.vertices); wid=max(abs(v.co.x) for v in ob.data.vertices)*2; q=max(hgt,wid*.95); aim.location=(0,0,hgt/2); d=(2.55*q+1.3)*(1.55 if name=='icon-wide' else 1); k.location=(0,-d,hgt/2+d*.27); cam.lens=70
        s.render.resolution_x=s.render.resolution_y=512 if 'icon' in name else 384; out=H+f'/../portraits/{name}.jpg'
        if 'icon' in name: s.render.image_settings.file_format='PNG'; out=H+f'/../{name}.png'
    s.render.filepath=out; bpy.ops.render.render(write_still=True); s.render.image_settings.file_format='JPEG'
