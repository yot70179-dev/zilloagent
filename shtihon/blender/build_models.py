"""Builds every Shtihon model in Blender: python build_models.py  (needs `pip install bpy`)
Writes shtihon.blend, ../models/shtihon.glb and preview.png. Characters face -Y, stand on z=0."""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
def hexc(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]
class Model:
    def __init__(s,name): s.name=name; s.v=[]; s.f=[]; s.c=[]
    def add(s,bm,color,loc=(0,0,0),rot=(0,0,0),scale=(1,1,1),fn=None):
        if isinstance(scale,(int,float)): scale=(scale,)*3
        m=Matrix.LocRotScale(Vector(loc),Euler(rot),Vector(scale)); bm.transform(m)
        if m.determinant()<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
        n=len(s.v); bm.verts.index_update(); col=hexc(color)
        for v in bm.verts:
            s.v.append(v.co.copy()); s.c.append(hexc(fn(v.co)) if fn else col)
        for f in bm.faces: s.f.append([n+v.index for v in f.verts])
        bm.free()
    def ball(s,c,loc,scale,rot=(0,0,0),seg=20,fn=None):
        b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=seg,v_segments=max(6,seg*5//8),radius=1); s.add(b,c,loc,rot,scale,fn)
    def cone(s,c,loc,r1,r2,h,rot=(0,0,0),seg=20,bev=.05,scale=1,fn=None):
        b=bmesh.new(); bmesh.ops.create_cone(b,cap_ends=True,segments=seg,radius1=r1,radius2=max(r2,.001),depth=h)
        if bev:
            e=[e for e in b.edges if len(e.link_faces)==2 and e.calc_face_angle()>.9 and min(r1,r2)>.02]
            if e: bmesh.ops.bevel(b,geom=e,offset=bev,segments=2,affect='EDGES',profile=.5)
        s.add(b,c,loc,rot,scale,fn)
    def box(s,c,loc,size,rot=(0,0,0),bev=.08):
        b=bmesh.new(); bmesh.ops.create_cube(b,size=1); bmesh.ops.scale(b,vec=size,verts=b.verts)
        bmesh.ops.bevel(b,geom=b.edges[:],offset=bev,segments=2,affect='EDGES',profile=.5); s.add(b,c,loc,rot)
    def tube(s,c,pts,r,seg=6,closed=False):
        """tube along points; r is a number or a function of t in 0..1"""
        b=bmesh.new(); P=[Vector(p) for p in pts]; n=len(P); rings=[]; up=None
        for i,p in enumerate(P):
            t=(P[(i+1)%n]-P[i-1]) if closed else (P[min(i+1,n-1)]-P[max(i-1,0)])
            t.normalize()
            if up is None: up=t.orthogonal().normalized()
            up=(up-t*up.dot(t)).normalized(); w=t.cross(up); R=r(i/(n-1)) if callable(r) else r
            rings.append([b.verts.new(p+(up*math.cos(a)+w*math.sin(a))*R) for a in [2*math.pi*k/seg for k in range(seg)]])
        for i in range(n if closed else n-1):
            A,B=rings[i],rings[(i+1)%n]
            for k in range(seg): b.faces.new((A[k],A[(k+1)%seg],B[(k+1)%seg],B[k]))
        if not closed: b.faces.new(rings[0][::-1]); b.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(b,faces=b.faces); s.add(b,c)
    def ring(s,c,loc,R,r,rot=(0,0,0),seg=28,k=6,scale=(1,1,1)):
        m=Matrix.LocRotScale(Vector(loc),Euler(rot),Vector(scale))
        s.tube(c,[m@Vector((R*math.cos(a),R*math.sin(a),0)) for a in [2*math.pi*i/seg for i in range(seg)]],r,k,True)
    def eyes(s,y,z,dx=.27,r=.19,look=0,skin=None):
        for sx in (-1,1):
            s.ball('#fffaf0',(sx*dx,y,z),(r,r*.62,r*1.12),seg=14)
            s.ball('#1d1626',(sx*dx*.93,y-r*.42,z-.01+look),(r*.6,r*.36,r*.72),seg=12)
            s.ball('#ffffff',(sx*dx*.93+r*.2,y-r*.74,z+r*.3+look),r*.17,seg=8)
    def cheeks(s,y,z,dx,c='#ff8f8f',r=.12):
        for sx in (-1,1): s.ball(c,(sx*dx,y,z),(r,r*.4,r*.7),rot=(0,0,sx*.5),seg=10)
    def smile(s,y,z,w=.13,c='#3a2030',d=.09):
        s.tube(c,[(w*math.sin(a),y+abs(math.sin(a))*.03,z-d*math.cos(a)) for a in [(-1.3+2.6*i/8) for i in range(9)]],.026,5)
    def feet(s,c,dx=.34,y=-.12,r=.25):
        for sx in (-1,1): s.ball(c,(sx*dx,y,r*.5),(r,r*1.3,r*.62),seg=14)
    def finish(s,ground=True):
        me=bpy.data.meshes.new(s.name); me.from_pydata(s.v,[],s.f); me.update()
        me.shade_smooth()
        bvh=BVHTree.FromPolygons(s.v,s.f); rnd=random.Random(4); dirs=[]
        while len(dirs)<36:
            d=Vector([rnd.uniform(-1,1) for _ in range(3)])
            if .1<d.length<1: dirs.append(d.normalized())
        at=me.color_attributes.new('Color','FLOAT_COLOR','POINT')
        for i,v in enumerate(me.vertices):           # baked ambient occlusion, from real ray casts
            n=v.normal; occ=tot=0
            for d in dirs:
                w=d.dot(n)
                if w<=.05: continue
                tot+=w; o=v.co+n*.012; hit=bvh.ray_cast(o,d,1.1)
                if hit[0] is not None: occ+=w*(1-hit[3]/1.1*.7)
                elif ground and d.z<0 and o.z/-d.z<.9: occ+=w*.55
            k=1-.72*occ/max(tot,.01); c=s.c[i]
            at.data[i].color=(c[0]*k,c[1]*k**1.12,c[2]*k**1.06,1)
        me.color_attributes.active_color=at
        ob=bpy.data.objects.new(s.name,me); bpy.context.collection.objects.link(ob)
        me.materials.append(MAT)
        # crisp edges where faces really turn, smooth elsewhere
        me.set_sharp_from_angle(angle=math.radians(55))
        print(s.name,len(me.polygons)); return ob
MAT=bpy.data.materials.new('Felt'); MAT.use_nodes=True
nt=MAT.node_tree; bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); vc=nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name='Color'
nt.links.new(vc.outputs['Color'],bs.inputs['Base Color']); bs.inputs['Roughness'].default_value=.72
def wound(m,c1,c2,center,R,r=.075,n=8,axis=(0,.0,0),sq=1):
    """thread wound round a ball: rows of real strands"""
    M=Euler(axis).to_matrix()
    for i in range(n):
        d=(-.8+1.6*(i+.5)/n)*R; m.ring(c1 if i%3 else c2,Vector(center)+M@Vector((0,0,d*sq)),math.sqrt(R*R-d*d),r,rot=axis,seg=30,k=5)
O=[]
# 1 Puntchi, a yarn ball with a loose curl
m=Model('puntchi'); C=(0,0,1.02)
m.ball('#e8553f',C,.86); wound(m,'#ff7a59','#ffa27a',C,.88,.085,9,(.5,.65,0))
for i in range(5): m.ring('#ff8d68',(0,.12+i*.13,1.05),.93-.03*i,.075,rot=(1.35,.3,0),seg=30,k=5)
m.ball('#ffd9b8',(0,-.68,.98),(.6,.3,.5)); m.eyes(-.93,1.1,.25,.2); m.smile(-.99,.86); m.cheeks(-.88,.86,.42)
m.tube('#ffa27a',[(.1+.28*math.sin(t*5)*t,.1*t,1.85+.55*t) for t in [i/14 for i in range(15)]],.07,6); m.feet('#b93b35'); O.append(m.finish())
# 2 Dokran, pincushion hedgehog
m=Model('dokran'); m.ball('#2f8f83',(0,.12,.85),(.95,.92,.8))
for i in range(6):
    a=i*math.pi/3; m.tube('#1f6b66',[(.97*math.sin(p)*math.cos(a),.12+.94*math.sin(p)*math.sin(a),.85+.82*math.cos(p)) for p in [.1+j*.22 for j in range(10)]],.035,5)
rnd=random.Random(2); cols=['#ffd23f','#ff6b6b','#f7f3ff','#8ee3ef','#ff9f1c']
for i in range(26):
    z=1-(i+.5)/26*.95; a=i*2.399; d=Vector((math.sqrt(1-z*z)*math.cos(a),math.sqrt(1-z*z)*math.sin(a),z))
    if d.y<-.45 and d.z<.75: continue
    p=Vector((0,.12,.85)); m.tube('#cfd6e4',[p+d*.8,p+d*1.28],.022,4); m.ball(cols[i%5],p+d*1.32,.1,seg=8)
m.ball('#ffe3c2',(0,-.66,.76),(.62,.38,.5)); m.ball('#3a2030',(0,-1.1,.78),.11,seg=10); m.eyes(-.95,.98,.27,.18); m.smile(-1.02,.62); m.cheeks(-.92,.7,.42); m.feet('#ffcf9a'); O.append(m.finish())
# 3 Kaftor, button crab
m=Model('kaftor'); T=(math.pi/2-.35,0,0)
m.cone('#3d7be0',(0,.05,.95),.92,.92,.34,rot=T,seg=32,bev=.1); m.ring('#5f9bff',(0,-.12,1.01),.78,.13,rot=T,seg=32,k=8)
for sx in (-1,1):
    for sz in (-1,1): m.ball('#1c3f86',(sx*.17,-.16-.0*sz,.82+sz*.13),(.09,.06,.09),seg=10)
    m.tube('#ffd23f',[(sx*.17,-.2,.69),(sx*.06,-.26,.82),(-sx*.17,-.22,.95)],.045,6)
    m.tube('#2f63bd',[(sx*.72,-.1,.8),(sx*1.02,-.3,.72),(sx*1.08,-.62,.86)],.1,8)
    m.ball('#5f9bff',(sx*1.08,-.8,.96),(.22,.27,.2),seg=14); m.ball('#8ab6ff',(sx*1.0,-1.02,1.1),(.09,.19,.1),rot=(.5,0,0),seg=10); m.ball('#8ab6ff',(sx*1.16,-1.02,.9),(.08,.17,.09),seg=10)
    for k in range(3): m.tube('#2f63bd',[(sx*.55,.1+k*.2-.2,.6),(sx*(.98+.05*k),.2*k-.15,.52),(sx*(1.12+.04*k),.24*k-.15,.04)],lambda t:.085-.04*t,6)
    m.tube('#2f63bd',[(sx*.3,-.02,1.65),(sx*.32,-.12,1.95)],.06,6)
m.eyes(-.17,2.02,.32,.24); m.smile(-.3,.55,.12); O.append(m.finish())
# 4 Slili, wooden spool robot
m=Model('slili'); m.cone('#d9985a',(0,0,.22),.82,.82,.26,seg=28,bev=.07); m.cone('#d9985a',(0,0,1.5),.82,.82,.26,seg=28,bev=.07); m.cone('#a9683a',(0,0,1.65),.3,.26,.1,seg=18,bev=.02)
for i in range(8): m.ring(['#8b5cf6','#a78bfa'][i%2],(0,0,.42+i*.125),.64+.05*math.sin(i*.45),.085,k=6)
m.ball('#efe6ff',(0,-.5,.88),(.5,.26,.36)); m.eyes(-.74,.95,.22,.18); m.smile(-.76,.73,.1); m.tube('#e9eef7',[(.12,.1,1.6),(.3,.12,2.3)],.035,6); m.ball('#ffd23f',(.31,.12,2.36),.14,seg=12)
for sx in (-1,1): m.tube('#8b5cf6',[(sx*.68,0,.95),(sx*.95,-.1,.75),(sx*1.0,-.32,.8)],.07,6); m.ball('#d9985a',(sx*1.0,-.38,.82),.14,seg=10)
m.feet('#a9683a',.36,-.3,.2); O.append(m.finish())
# 5 Etzba, thimble snail
m=Model('etzba'); m.ball('#ffb3c7',(0,-.15,.26),(.5,1.05,.27)); m.ball('#ffb3c7',(0,-.85,.72),(.4,.36,.58))
th=(-.5,0,0); m.cone('#dfe5ee',(0,.35,1.05),.78,.5,1.15,rot=th,seg=28,bev=.14); m.ring('#ffc845',(0,.08,.56),.79,.1,rot=th,k=8)
M=Euler(th).to_matrix()
for r_ in range(4):
    for k in range(14):
        a=(k+.5*(r_%2))*2*math.pi/14; h=-.2+r_*.17; R=.78-.28*(h+.575)/1.15; m.ball('#9aa6ba',Vector((0,.35,1.05))+M@Vector((R*math.cos(a),R*math.sin(a),h)),.055,seg=6)
for sx in (-1,1): m.tube('#ff9db8',[(sx*.16,-.88,1.15),(sx*.27,-.98,1.55)],.06,6)
m.eyes(-1.0,1.6,.28,.2); m.smile(-1.2,.85,.13); m.cheeks(-1.13,.88,.26,'#ff6f91',.09); O.append(m.finish())
# 6 Pitri, felt mushroom
m=Model('pitri'); m.cone('#fff0d6',(0,0,.55),.6,.45,1.0,seg=24,bev=.16)
b=lambda co:'#ffe9cf' if co.z<1.02 else '#f2a516'
m.ball('#f2a516',(0,0,1.02),(1.08,1.08,.86),seg=30,fn=b)
m.ring('#c9780a',(0,0,1.03),1.06,.07,k=6,seg=32)
for a,p,r in [(4.3,.75,.2),(5.4,.85,.16),(.3,.7,.22),(1.7,.8,.24),(2.9,.8,.2),(4.8,.12,.23)]:
    m.ball('#fff7e6',(1.08*math.sin(p)*math.cos(a),1.08*math.sin(p)*math.sin(a),1.02+.86*math.cos(p)),(r,r,.07),rot=(0,p,a),seg=12)
m.eyes(-.53,.68,.21,.17); m.smile(-.6,.47,.1); m.cheeks(-.52,.5,.34,r=.1); m.feet('#c9780a',.3,-.12,.22); O.append(m.finish())
# 7 Tzabar, knitted cactus in a pot
m=Model('tzabar'); m.cone('#e2703a',(0,0,.36),.55,.74,.66,seg=24,bev=.06); m.ring('#ff9a5c',(0,0,.68),.76,.11,k=8); m.cone('#5b3a29',(0,0,.69),.68,.68,.1,seg=20,bev=0)
m.ball('#3fa34d',(0,0,1.35),(.56,.52,.82))
for i in range(12):
    a=i*math.pi/6; m.tube('#7ed06f' if i%2 else '#5cba5c',[(.57*math.sin(p)*math.cos(a),.53*math.sin(p)*math.sin(a),1.35+.84*math.cos(p)) for p in [.12+j*.24 for j in range(10)]],.055,5)
for sx,z in ((-1,1.25),(1,1.45)): m.tube('#5cba5c',[(sx*.45,0,z),(sx*.85,0,z),(sx*.98,0,z+.15),(sx*.98,0,z+.45)],.17,10); m.ball('#5cba5c',(sx*.98,0,z+.45),.17,seg=12)
for i in range(6): a=i*math.pi/3; m.ball('#ff5fa2',(.17*math.cos(a),.17*math.sin(a),2.2),(.15,.1,.08),rot=(0,-.4,a),seg=10)
m.ball('#ffd23f',(0,0,2.24),.1,seg=10); m.eyes(-.55,1.48,.21,.18); m.smile(-.62,1.24,.1); m.cheeks(-.54,1.28,.33,r=.09); O.append(m.finish())
# 8 Livi, felt whale
m=Model('livi'); b=lambda co:'#e6f7ff' if co.z<.62 and co.y<.35 else '#27b4d8'
m.ball('#27b4d8',(0,-.1,.82),(.88,1.08,.78),seg=32,fn=b); m.tube('#27b4d8',[(0,.7,.85),(0,1.15,1.0),(0,1.35,1.35)],lambda t:.42-.28*t,12)
for sx in (-1,1):
    m.ball('#1b93b5',(sx*.3,1.42,1.52),(.36,.2,.1),rot=(.6,sx*-.35,sx*.4),seg=14); m.ball('#1b93b5',(sx*.95,-.2,.5),(.36,.24,.09),rot=(0,sx*.5,0),seg=14)
    m.tube('#bdf0ff',[(0,-.1,1.6),(sx*.08,-.1,1.95),(sx*.3,-.1,2.1),(sx*.42,-.1,1.92)],.07,6)
m.eyes(-1.0,.95,.42,.19); m.smile(-1.18,.72,.16); m.cheeks(-1.03,.7,.52); O.append(m.finish())
# 9 Zumi, pompom bee
m=Model('zumi')
for i in range(5): d=-.62+i*.31; m.ball(['#ffcf33','#3a2a3f'][i%2],(0,d,.95),(math.sqrt(max(.05,.86**2-d*d*.9)),.22,math.sqrt(max(.05,.84**2-d*d*.9))),seg=24)
m.ball('#ffdd66',(0,-.62,.98),(.64,.42,.6)); m.cone('#3a2a3f',(0,1.0,.95),.12,0,.4,rot=(-math.pi/2,0,0),bev=0,seg=10)
for sx in (-1,1):
    m.ball('#e8fbff',(sx*.62,.15,1.78),(.5,.3,.07),rot=(0,-sx*.6,sx*.4),seg=16); m.ring('#a9dcec',(sx*.62,.15,1.78),1,.05,rot=(0,-sx*.6,sx*.4),scale=(.5,.3,1),seg=20,k=5)
    m.tube('#3a2a3f',[(sx*.18,-.7,1.5),(sx*.28,-.8,1.85),(sx*.36,-.98,1.95)],.04,5); m.ball('#ff7a59',(sx*.36,-1.0,1.97),.1,seg=10)
m.eyes(-.98,1.08,.24,.19); m.smile(-1.05,.82,.12); m.cheeks(-.95,.86,.4); m.feet('#3a2a3f',.32,-.2,.2); O.append(m.finish())
# 10 Garbon, sock dragon
m=Model('garbon'); pts=[(0,.75,.35),(0,.45,.38),(0,.1,.55),(0,0,1.0),(0,-.05,1.45)]
m.tube('#d43d7f',pts,lambda t:.4+.16*t,20); m.ball('#d43d7f',(0,.75,.35),.42)
for i,p in enumerate(pts[2:]): m.ring('#ffe08a',p,[.5,.51,.55][i],.07,rot=((.9,0,0),(.1,0,0),(.1,0,0))[i],k=6)
m.ball('#d43d7f',(0,-.15,1.55),(.66,.62,.52)); m.ball('#f06aa3',(0,-.62,1.42),(.5,.42,.32))
for sx in (-1,1): m.ball('#7d1d49',(sx*.17,-1.0,1.52),.06,seg=8); m.ball('#ffe08a',(sx*.45,.05,2.02),(.12,.12,.3),rot=(0,sx*.35,0),seg=12); m.ball('#ffb347',(sx*.62,.4,.95),(.4,.09,.26),rot=(0,-sx*.6,sx*.7),seg=14)
for p in [(0,.12,2.12),(0,.42,1.85),(0,.56,1.5),(0,.6,1.12),(0,.95,.78)]: m.cone('#ffb347',p,.17,0,.36,rot=(-.7,0,0),bev=0,seg=8)
m.eyes(-.55,1.86,.27,.2); m.smile(-1.04,1.32,.18); O.append(m.finish())
# 11 Yanshi, patchwork owl
m=Model('yanshi'); b=lambda co:'#6a4fb3' if co.z<1.2 else '#8367cf'
m.ball('#6a4fb3',(0,.05,.98),(.82,.74,.95),seg=28,fn=b); m.ball('#ffe6bd',(0,-.35,.7),(.56,.44,.58))
for r_ in range(3):
    for k in range(4-r_%2): m.ball('#f3b562',(((k-(3-r_%2)/2)*.23),-.74+abs(k-1.5)*.05+r_*.03,.45+r_*.18),(.1,.05,.09),seg=8)
for sx in (-1,1):
    m.ball('#ffe6bd',(sx*.29,-.6,1.32),(.33,.16,.33),seg=18); m.ring('#ff9f45',(sx*.29,-.67,1.32),.31,.05,rot=(math.pi/2,0,0),seg=22,k=5)
    m.cone('#8367cf',(sx*.46,-.05,1.95),.2,0,.5,rot=(0,sx*.35,0),bev=0,seg=10); m.ball('#4d3790',(sx*.82,.05,.9),(.15,.42,.55),rot=(.2,-sx*.15,0),seg=16)
m.eyes(-.74,1.32,.29,.22); m.cone('#ff9f45',(0,-.86,1.14),.11,0,.26,rot=(2.6,0,0),bev=0,seg=8); m.feet('#ff9f45',.27,-.3,.18); O.append(m.finish())
# 12 Shuali, folded-felt fox
m=Model('shuali'); b=lambda co:'#fff1df' if co.z<.95 and co.y<-.3 else '#f0702e'
m.ball('#f0702e',(0,.1,.62),(.6,.68,.58)); m.ball('#f0702e',(0,-.2,1.25),(.78,.6,.58),seg=28,fn=lambda co:'#fff1df' if co.z<1.12 and co.y<-.35 else '#f0702e')
m.ball('#fff1df',(0,-.8,1.08),(.24,.3,.18)); m.ball('#3a2030',(0,-1.1,1.14),.09,seg=10)
for sx in (-1,1): m.cone('#f0702e',(sx*.48,-.12,1.85),.27,.03,.62,rot=(0,sx*.25,0),seg=14,bev=0,scale=(1,.55,1)); m.cone('#5a2a2a',(sx*.48,-.21,1.8),.16,.02,.42,rot=(0,sx*.25,0),seg=12,bev=0,scale=(1,.5,1))
m.tube('#f0702e',[(0,.6,.45),(.25,1.0,.55),(.42,1.2,.95),(.36,1.15,1.3)],lambda t:.16+.42*math.sin(t*2.4)*.7,14); m.ball('#fff1df',(.36,1.13,1.42),(.25,.25,.3))
m.eyes(-.73,1.32,.3,.18); m.cheeks(-.73,1.08,.46); m.feet('#5a2a2a',.32,-.25,.22); O.append(m.finish())
CH=len(O)
# --- props ---
def button(name,c1,c2,th):
    m=Model(name); m.cone(c1,(0,0,.32),2,2,.6,seg=40,bev=.16); m.ring(c2,(0,0,.6),1.72,.24,seg=40,k=8)
    for a in range(4): m.ball('#2a1c33',(.5*math.cos(a*math.pi/2+.785),.5*math.sin(a*math.pi/2+.785),.61),(.23,.23,.05),seg=14)
    for s_ in (0,1): m.tube(th,[(.5*math.cos(a+s_*math.pi/2+.785),.5*math.sin(a+s_*math.pi/2+.785),.66+.08*(a==0)+z) for a,z in ((0,0),)]+[(0,0,.82+.1*s_)]+[(-.5*math.cos(s_*math.pi/2+.785),-.5*math.sin(s_*math.pi/2+.785),.66)],.11,8)
    return m.finish()
O.append(button('button','#f4c04e','#ffdc84','#e8553f'))
m=Model('spool'); m.cone('#c98a4f',(0,0,.3),1.7,1.7,.5,seg=36,bev=.14); m.cone('#c98a4f',(0,0,3.3),1.7,1.7,.5,seg=36,bev=.14); m.cone('#7a4a2a',(0,0,3.58),.45,.45,.06,seg=20,bev=0)
for i in range(11): m.ring(['#ff7a59','#ff9474'][i%2],(0,0,.7+i*.23),1.28,.16,seg=36,k=6)
O.append(m.finish())
m=Model('scissors')
for sx in (-1,1):
    m.ring('#ff5d73',(sx*1.35,-4.2,.3),1.1,.3,seg=30,k=8,scale=(1,1.25,1)); m.box('#ff5d73',(sx*.6,-2.1,.35),(.5,1.9,.4),rot=(0,0,sx*.42),bev=.12)
    m.cone('#dfe5ee',(-sx*.62,2.2,.3+.12*sx),.45,.04,6.4,rot=(-math.pi/2,0,sx*.14),seg=4,bev=0,scale=(1,1,1)) 
m.cone('#ffc845',(0,-1.0,.62),.32,.32,.3,seg=20,bev=.06); O.append(m.finish())
# power-ups
m=Model('p_shield'); m.cone('#ffc845',(0,0,.62),.62,.44,1.0,seg=26,bev=.12); m.ring('#ffe08a',(0,0,.16),.64,.1,k=8)
for r_ in range(3):
    for k in range(12): a=(k+.5*(r_%2))*math.pi/6; R=.57-.05*r_; m.ball('#c98a1a',(R*math.cos(a),R*math.sin(a),.45+r_*.18),.05,seg=6)
O.append(m.finish(False))
m=Model('p_speed'); m.box('#ff5d73',(0,.1,.5),(.8,1.15,.42),bev=.16); m.box('#e9eef7',(0,0,.22),(.92,1.45,.18),bev=.07); m.tube('#ffffff',[(0,-.35,.65),(0,-.3,1.1),(0,.35,1.15),(0,.5,.65)],.11,8); O.append(m.finish(False))
m=Model('p_freeze')
for i in range(6): a=i*math.pi/3; m.tube('#e8fbff',[(0,0,.7),(.68*math.cos(a),0,.7+.68*math.sin(a))],.09,8); m.ball('#7fd6f5',(.72*math.cos(a),0,.7+.72*math.sin(a)),.16,seg=12); [m.tube('#bdeeff',[(.4*math.cos(a),0,.7+.4*math.sin(a)),(.4*math.cos(a)+.2*math.cos(a+q),0,.7+.4*math.sin(a)+.2*math.sin(a+q))],.06,6) for q in (.9,-.9)]
m.ball('#7fd6f5',(0,0,.7),.2,seg=12); O.append(m.finish(False))
m=Model('bow')
for sx in (-1,1): m.ball('#ffc845',(sx*.32,0,.02),(.34,.16,.24),rot=(0,sx*-.3,0),seg=16); m.ball('#d9920a',(sx*.36,-.1,.02),(.17,.1,.11),rot=(0,sx*-.3,0),seg=12); m.tube('#ffc845',[(sx*.05,0,-.05),(sx*.2,-.02,-.3),(sx*.34,-.04,-.42)],lambda t:.07+.05*t,8)
m.ball('#ffe08a',(0,-.06,0),.14,seg=12); O.append(m.finish(False))
bpy.ops.object.select_all(action='SELECT')
os.makedirs(HERE+'/../models',exist_ok=True)
bpy.ops.export_scene.gltf(filepath=HERE+'/../models/shtihon.glb',export_format='GLB',export_vertex_color='ACTIVE',export_yup=True,export_apply=True,export_animations=False,export_texcoords=False)
# --- lay out + render the preview ---
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=40; sc.cycles.use_denoising=False
for i,o in enumerate(O):
    if i<CH: o.location=((i%4-1.5)*3,(i//4)*3.1,0)
    elif o.name=='bow': o.location=(8,0,1)
    else: o.location=((i-CH)*4.6-13,14,0)
g=bpy.data.meshes.new('table'); g.from_pydata([(-60,-60,0),(60,-60,0),(60,60,0),(-60,60,0)],[],[(0,1,2,3)]); go=bpy.data.objects.new('table',g); sc.collection.objects.link(go)
gm=bpy.data.materials.new('cloth'); gm.use_nodes=True; next(n for n in gm.node_tree.nodes if n.type=='BSDF_PRINCIPLED').inputs['Base Color'].default_value=(*hexc('#1f5560'),1); g.materials.append(gm)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; next(n for n in w.node_tree.nodes if n.type=='BACKGROUND').inputs[0].default_value=(.75,.8,1,1)
l=bpy.data.lights.new('sun','SUN'); l.energy=3; l.angle=.2; lo=bpy.data.objects.new('sun',l); lo.rotation_euler=(.6,.35,0); sc.collection.objects.link(lo)
c=bpy.data.cameras.new('cam'); co=bpy.data.objects.new('cam',c); co.location=(0,-15,15); co.rotation_euler=(math.radians(50),0,0); c.lens=42; sc.collection.objects.link(co); sc.camera=co
sc.render.resolution_x=1100; sc.render.resolution_y=900; sc.render.filepath=HERE+'/preview.png'
bpy.ops.wm.save_as_mainfile(filepath=HERE+'/shtihon.blend',compress=True)
bpy.ops.render.render(write_still=True)
