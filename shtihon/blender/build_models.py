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
IRIS=dict(puntchi='#7a3b1e',dokran='#b5651d',kaftor='#2a55b0',slili='#5a34c4',etzba='#a8326a',pitri='#8a4b12',tzabar='#1e7a3a',livi='#0f6f96',zumi='#8a5a10',garbon='#8a1d58',yanshi='#d98a1a',shuali='#2f8a5a',boaz='#c9662a',medi='#7a35c9',susi='#17807a',tzadfi='#2f6fb0',pansi='#c98a12',tzavi='#6a4a1e')
class Model:
    def __init__(s,name): s.name=name; s.iris=IRIS.get(name,'#6b3f2a'); s.v=[]; s.f=[]; s.c=[]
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
            s.ball(s.iris,(sx*dx*.93,y-r*.36,z-.01+look),(r*.7,r*.36,r*.82),seg=14)
            s.ball('#1d1626',(sx*dx*.93,y-r*.45,z-.01+look),(r*.5,r*.34,r*.6),seg=12)
            s.ball('#ffffff',(sx*dx*.93-r*.2,y-r*.76,z-r*.22+look),r*.09,seg=6)
            s.ball('#ffffff',(sx*dx*.93+r*.2,y-r*.74,z+r*.3+look),r*.17,seg=8)
    def cheeks(s,y,z,dx,c='#ff8f8f',r=.12):
        for sx in (-1,1): s.ball(c,(sx*dx,y,z),(r,r*.4,r*.7),rot=(0,0,sx*.5),seg=10)
    def smile(s,y,z,w=.13,c='#3a2030',d=.09):
        s.tube(c,[(w*math.sin(a),y+abs(math.sin(a))*.03,z-d*math.cos(a)) for a in [(-1.3+2.6*i/8) for i in range(9)]],.026,5)
    def feet(s,c,dx=.34,y=-.12,r=.25):
        for sx in (-1,1): s.ball(c,(sx*dx,y,r*.5),(r,r*1.3,r*.62),seg=14)
    def brows(s,c,y,z,dx=.27,w=.15,tilt=.12,r=.04):
        for sx in (-1,1): s.tube(c,[(sx*(dx+w*t),y+abs(t)*.03,z+.05*(1-t*t)-tilt*t*w*2) for t in (-1,-.5,0,.5,1)],r,6)
    def stitches(s,c,path,n,r=.022,fill=.55):
        """a dashed seam along path(t), t in 0..1"""
        for i in range(n): s.tube(c,[path((i+f)/n) for f in (0,fill/2,fill)],r,5)
    def scarf(s,c1,c2,center,R,tail=True,tilt=0,sq=1):
        for k in range(3): s.ring([c1,c2,c1][k],(center[0],center[1],center[2]+(k-1)*.085),R+.03*(k==1),.085,rot=(tilt,0,0),scale=(1,sq,1),seg=30,k=6)
        if tail:
            x,y,z=center[0]+R*.55,center[1]-R*sq*.88,center[2]
            for k in range(5): s.box([c1,c2][k%2],(x+.02*k,y-.03-.015*k,z-.1-k*.1),(.24,.09,.115),rot=(.1,0,.35),bev=.03)
            for k in range(4): s.tube(c2,[(x+.01+k*.055,y-.1,z-.56),(x+.02+k*.06,y-.13,z-.7)],.02,4)
    def patch(s,c,th,center,normal,size=.2):
        """a square of cloth sewn on at center"""
        n=Vector(normal).normalized(); q=n.to_track_quat('Z','Y'); e=q.to_euler(); s.box(c,center,(size,size,.05),rot=e,bev=.022)
        for k in range(12):
            a=(k%3-1)*size*.32; h=size*.5; u,v=[(a,h),(h,a),(a,-h),(-h,a)][k//3]; d=.045
            du,dv=[(0,d),(d,0),(0,d),(d,0)][k//3]; s.tube(th,[Vector(center)+q@Vector((u-du,v-dv,.035)),Vector(center)+q@Vector((u+du,v+dv,.035))],.013,4)
    def finish(s,ground=True):
        if s.name in DETAIL: DETAIL[s.name](s)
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
def on(C,S,az,el):  # a point on an ellipsoid: azimuth from the front, elevation
    return Vector((C[0]+S[0]*math.cos(el)*math.sin(az),C[1]-S[1]*math.cos(el)*math.cos(az),C[2]+S[2]*math.sin(el)))
def d_puntchi(m):
    m.brows('#a8322c',-1.0,1.42,.25)
    for sx in (-1,1): m.tube('#f3cf9a',[(sx*.1,.35,1.35),(sx*.85,.55,2.35)],.05,8); m.ball('#2bb3a3',(sx*.88,.56,2.4),.13,seg=12)
    for sx in (-1,1): m.tube('#ff8d68',[(sx*.8,-.1,.95),(sx*1.02,-.32,.8),(sx*1.06,-.5,.92)],.075,7); m.ball('#ffd9b8',(sx*1.06,-.55,.97),.12,seg=10)
    m.tube('#ffa27a',[(.5+.25*t,.75+.5*t+.12*math.sin(t*9),.12+.03*math.sin(t*6)) for t in [i/12 for i in range(13)]],.06,6)
def d_dokran(m):
    m.brows('#14514d',-.99,1.24,.27); m.scarf('#ffd23f','#ffe58a',(0,-.02,.36),.93,sq=.98)
    for i in range(20): a=i*math.pi/10; m.tube('#7a4a10',[(1.0*math.sin(a),-.02-.99*math.cos(a),.3),(1.0*math.sin(a),-.02-.99*math.cos(a),.42 if i%2 else .37)],.014,4)
    for sx in (-1,1): m.ball('#ffcf9a',(sx*.55,-.5,1.25),(.17,.1,.18),seg=12); m.ball('#ff9f8a',(sx*.55,-.58,1.25),(.1,.06,.11),seg=10); m.ball('#ffcf9a',(sx*.5,-.95,.38),(.13,.16,.12),seg=10)
def d_kaftor(m):
    M=Euler((math.pi/2-.35,0,0)).to_matrix(); P=lambda t,R,h:Vector((0,.05,.95))+M@Vector((R*math.cos(t*math.tau),R*math.sin(t*math.tau),h))
    m.stitches('#ffe58a',lambda t:P(t,.56,.2),20,.022); m.stitches('#ffffff',lambda t:P(t,.93,.13),30,.02)
    m.brows('#1c3f86',-.2,2.33,.32,.17); 
    for sx in (-1,1): m.ball('#ff5d73',(sx*.17,-.62,.33),(.18,.09,.12),rot=(0,sx*.3,0),seg=12)
    m.ball('#ffc845',(0,-.68,.33),.075,seg=10)
    for sx in (-1,1):
        for k in range(3): m.ball('#ffffff',(sx*(1.0+.05*k),-.72+.05*k,1.12-.09*k),.035,seg=6)
def d_slili(m):
    m.brows('#4c2aa8',-.76,1.17,.22,.12)
    for z in (.36,1.36): m.stitches('#8a5227',lambda t,z=z:(.83*math.cos(t*math.tau),.83*math.sin(t*math.tau),z),26,.012,.7)
    for R in (.42,.55,.68): m.ring('#b97c44',(0,0,1.632),R,.014,k=4,seg=28)
    for k in range(6): a=k*math.pi/3; m.ball('#ffc845',(.7*math.cos(a),.7*math.sin(a),1.63),(.055,.055,.03),seg=8)
    m.tube('#a78bfa',[(-.6,.3,.5),(-.95,.6,.25),(-.8,.95,.08),(-.4,1.1,.07),(-.2,1.4,.07)],.06,6)
    m.tube('#dfe5ee',[(-.9,.15,.35),(-1.0,.1,1.75)],.035,6); m.ring('#dfe5ee',(-1.01,.1,1.84),.08,.025,rot=(math.pi/2,0,0),seg=12,k=5)
def d_etzba(m):
    m.brows('#c2447a',-1.02,1.92,.28,.15)
    for sx in (-1,1):
        for k in range(3): m.tube('#5a2040',[(sx*(.36+.05*k),-1.06,1.76-.04*k),(sx*(.44+.07*k),-1.12,1.85-.06*k)],.015,4)
    for k in range(5): m.ring('#ff9db8',(0,-.2+k*.22-.35,.2),.36,.045,rot=(math.pi/2,0,0),scale=(1.1,1,.75),seg=20,k=5)
    m.patch('#ef4f6b','#fff4e2',(.52,-.2,1.12),(.8,-.75,.3),.3); m.ball('#ffc845',(0,.72,1.62),.12,seg=12)
def d_pitri(m):
    C=(0,0,1.02); S=(1.1,1.1,.88); m.stitches('#a85f06',lambda t:on(C,S,t*math.tau,.16),34,.02)
    m.brows('#a85f06',-1.16,.99,.27,.13)
    for i in range(18): a=i*math.pi/9; m.tube('#e8cba0',[(.5*math.sin(a),-.5*math.cos(a),.98),(1.0*math.sin(a),-1.0*math.cos(a),1.0)],.025,4)
    p=on(C,(1.13,1.13,.9),-.7,.75); m.ball('#e23b3b',p,(.17,.2,.13),rot=(.6,0,-.5),seg=14); m.ball('#2a1c33',p+Vector((-.1,-.14,-.03)),.085,seg=10)
    for d in ((.06,0,.12),(-.07,.05,.11),(.02,-.1,.09)): m.ball('#2a1c33',p+Vector(d),.035,seg=6)
    for sx in (-1,1): m.ball('#fff0d6',(sx*.62,-.12,.5),(.14,.14,.2),rot=(0,-sx*.6,0),seg=12)
    m.scarf('#e2553f','#ffb08a',(0,0,.25),.55,False)
def d_tzabar(m):
    m.brows('#2a7a35',-.6,1.75,.21,.12)
    for i in range(12):
        for j in range(6): 
            az=(i+.5)*math.pi/6; el=-.6+j*.36
            if abs(math.sin(az/2))<.42 and .0<el<.7: continue
            p=on((0,0,1.35),(.6,.56,.86),az,el); d=(p-Vector((0,0,1.35))).normalized(); m.tube('#fff6d8',[p,p+d*.12],.012,4)
    m.stitches('#fff0d0',lambda t:(.655*math.cos(t*math.tau),.655*math.sin(t*math.tau),.42+.07*(1 if int(t*24+.01)%2 else -1)),24,.022,.9)
    for i in range(9): a=i*.7; m.ball(['#d9c7ae','#b79c80','#efe2cc'][i%3],(.6*math.sin(a),-.6*math.cos(a),.76),(.09,.08,.06),seg=8)
    for sx in (-1,1): m.ball('#ff8dbd',(sx*.98,0,2.1 if sx>0 else 1.9),(.1,.1,.08),seg=8)
def d_livi(m):
    m.brows('#116b87',-1.02,1.25,.42,.15); m.stitches('#ffffff',lambda t:on((0,-.1,.82),(.89,1.09,.79),-1.75+3.5*t,-.22),20,.02)
    m.patch('#ffc845','#e8553f',(.78,.05,1.18),(.8,.1,.45),.32)
    m.ring('#ffffff',(0,.1,1.54),.33,.09,rot=(-.12,0,0),k=8); m.cone('#ffffff',(0,.1,1.62),.32,.36,.16,rot=(-.12,0,0),bev=.04); m.ring('#ef4f4f',(0,.1,1.53),.36,.03,rot=(-.12,0,0),k=5)
    for k in range(4): m.ring('#1b93b5',(0,.8+.13*k,.9+.06*k),.36-.045*k,.02,rot=(math.pi/2-.4,0,0),k=4,seg=20)
def d_zumi(m):
    m.brows('#3a2a3f',-1.02,1.42,.24,.13)
    for k in range(22): a=k*math.tau/22; m.cone('#fff0b0',(.68*math.cos(a),-.36,.96+.66*math.sin(a)),.1,.01,.3,rot=(math.pi/2+.25,0,0),bev=0,seg=6)
    for sx in (-1,1):
        for q in (-.35,0,.35): m.tube('#8fcfe0',[(sx*.25,.1,1.55),(sx*(.62+.1*abs(q)),.15+q*.4,1.86),(sx*.98,.18+q*.75,2.02)],.018,4)
        m.ball('#ffdd66',(sx*.7,-.45,.62),(.13,.17,.12),seg=10)
    m.ball('#d9920a',(0,-1.0,.17),(.22,.18,.17),seg=12); m.ring('#8a5a10',(0,-1.0,.28),.14,.035,k=5,seg=16)
def d_garbon(m):
    m.brows('#7d1d49',-.6,2.18,.27,.15)
    for sx in (-1,1): m.cone('#fffaf0',(sx*.2,-1.02,1.24),.06,0,.14,rot=(math.pi,0,0),bev=0,seg=8)
    m.patch('#27b4d8','#fff4e2',(.42,-.28,1.02),(.8,-.6,.05),.3)
    for q in (.35,.6): m.stitches('#ffe08a',lambda t,q=q:on((0,-.15,1.55),(.68,.64,.54),1.2+t*3.9,q-.35),14,.02)
    for i in range(16): a=i*math.pi/8; m.tube('#a82a62',[(.52*math.cos(a),.02+.5*math.sin(a),.72),(.54*math.cos(a),-.02+.52*math.sin(a),1.22)],.022,4)
    for sx in (-1,1):
        for k in range(3): m.tube('#ffe08a',[(sx*.45,.35,.9),(sx*(.98-.05*k),.42+.05*k,1.2-.2*k)],.022,4)
def d_yanshi(m):
    C=(0,.05,.98); S=(.84,.76,.97)
    m.patch('#ffb45e','#fff4e2',(.62,-.3,.42),(.75,-.55,-.35),.27); m.patch('#17897f','#ffe08a',(-.5,.4,1.6),(-.5,.45,.6),.32)
    m.stitches('#c9b5ff',lambda t:on(C,S,-.0,1.0+1.1*t),8,.02); m.tube('#ff9f45',[(-.05,-.7,1.34),(0,-.74,1.37),(.05,-.7,1.34)],.04,6)
    for sx in (-1,1):
        for k in range(4): m.ball('#6a4fb3',(sx*(.9+.03*k),.0+.04*k,1.12-.2*k),(.07,.24-.02*k,.12),rot=(.3,0,0),seg=10)
        for k in range(3): m.cone('#ff9f45',(sx*.27+(k-1)*.1,-.52,.06),.05,.01,.16,rot=(math.pi/2,0,0),bev=0,seg=6)
    m.cone('#2a2a4a',(0,.0,2.0),.34,.34,.12,seg=20,bev=.03); m.box('#2a2a4a',(0,0,2.1),(.9,.9,.06),rot=(0,0,.6),bev=.02); m.tube('#ffc845',[(0,0,2.15),(.38,-.28,2.14),(.43,-.33,1.86)],.02,5); m.ball('#ffc845',(.43,-.33,1.82),(.05,.05,.09),seg=8)
def d_shuali(m):
    m.brows('#7a2f12',-.74,1.62,.3,.14); m.scarf('#17897f','#7fdccc',(0,-.02,.78),.6)
    for sx in (-1,1):
        for k in range(3): m.tube('#5a2a2a',[(sx*.22,-.98,1.06-.04*k),(sx*.72,-.95,1.12-.1*k)],.012,4)
        m.ball('#f0702e',(sx*.55,-.38,.5),(.14,.16,.24),rot=(.5,0,sx*.3),seg=12); m.ball('#5a2a2a',(sx*.55,-.5,.33),(.13,.13,.12),seg=10)
    m.smile(-1.05,1.0,.1); m.stitches('#fff1df',lambda t:on((0,-.2,1.25),(.79,.61,.59),0,.75+1.5*t),10,.018)
DETAIL={k[2:]:v for k,v in list(globals().items()) if k.startswith('d_')}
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
m.eyes(-.98,.74,.27,.19); m.smile(-.93,.55,.12); m.cheeks(-.86,.56,.45,r=.11); m.feet('#c9780a',.3,-.12,.22); O.append(m.finish())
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
# ---- the undersea crew ----
# 13 Boaz, a pompom pufferfish in a bobble hat
m=Model('boaz'); C=(0,0,1.0); m.ball('#2fbfa8',C,(.92,.9,.86),seg=30,fn=lambda co:'#fff3d6' if co.z<.78 and co.y<.5 else '#2fbfa8')
for i in range(34):
    z=1-(i+.5)/34*1.35; a=i*2.399; d=Vector((math.sqrt(max(0,1-z*z))*math.cos(a),math.sqrt(max(0,1-z*z))*math.sin(a),z))
    if d.y<-.45 and -.6<d.z<.72 or d.z>.86: continue
    p=Vector(C)+Vector((d.x*.94,d.y*.92,d.z*.88)); m.ball('#ffd84f' if i%3 else '#ff9d5c',p,.135,seg=9)
m.eyes(-.8,1.2,.31,.22); m.brows('#157a6c',-.84,1.53,.31,.15); m.cheeks(-.82,.9,.5); m.ring('#ff8a7a',(0,-.93,.86),.12,.06,rot=(math.pi/2,0,0),scale=(1.25,1,1),seg=16); m.ball('#7d2f3a',(0,-.9,.86),(.12,.04,.1),seg=10)
for sx in (-1,1):
    m.ball('#ffb052',(sx*1.02,-.05,.92),(.34,.09,.26),rot=(0,sx*.3,sx*.4),seg=14)
    for k in range(3): m.tube('#d9822b',[(sx*.86,-.12,.92),(sx*1.3,-.05+.02*k,1.05-.13*k)],.02,4)
    m.ball('#ffb052',(sx*.17,1.1,1.0+.0*sx),(.14,.3,.34),rot=(.3*sx,0,sx*.35),seg=12)
m.cone('#ef4f6b',(0,.05,1.92),.52,.2,.5,seg=22,bev=.05); m.ring('#fff4e2',(0,.05,1.7),.53,.1,k=8); m.ball('#fff4e2',(0,.05,2.26),.2,seg=14); m.feet('#ffb052',.3,-.1,.2); O.append(m.finish())
# 14 Medi, a lace jellyfish with ribbon arms
m=Model('medi'); C=(0,0,1.35); b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=30,v_segments=18,radius=1)
for v in b.verts:
    if v.co.z<-.12: v.co.z=-.12+(v.co.z+.12)*.18
m.add(b,'#c77dff',C,scale=(.95,.92,.98),fn=lambda co:'#f1d7ff' if co.z<1.2 else '#c77dff')
for i in range(16): a=i*math.pi/8; m.ring('#fff4fb',(.95*math.cos(a),.92*math.sin(a),1.2),.17,.05,rot=(math.pi/2,0,a+math.pi/2),seg=14,k=5)
for q,c in ((.45,'#7df0e0'),(.95,'#ffd6f6')): m.stitches(c,lambda t,q=q:on(C,(.97,.94,1.0),t*math.tau,q),24 if q<.6 else 14,.025)
for i in range(7):
    a=i*math.tau/7+.25; c=['#7df0e0','#ff9fdc','#fff0a8'][i%3]
    for w in (-.05,.05): m.tube(c,[((.5+.08*math.sin(t*9+i))*math.cos(a)+w*math.sin(a),(.5+.08*math.sin(t*9+i))*math.sin(a)-w*math.cos(a),1.2-1.12*t) for t in [k/9 for k in range(10)]],.06,5)
m.eyes(-.8,1.52,.28,.2); m.brows('#7a35c9',-.86,1.83,.28,.14); m.smile(-.95,1.32,.12); m.cheeks(-.87,1.34,.45); m.ball('#7df0e0',(.42,-.1,2.25),(.22,.12,.15),rot=(0,-.5,0),seg=12); m.ball('#7df0e0',(.76,-.1,2.02),(.22,.12,.15),rot=(0,.9,0),seg=12); m.ball('#fff0a8',(.59,-.14,2.14),.09,seg=10); O.append(m.finish())
# 15 Susi, a knitted seahorse, always late
m=Model('susi'); P=[(.3,0,.42),(.42,0,.3),(.36,0,.14),(.12,0,.12),(-.06,0,.36),(0,-.02,.85),(0,-.02,1.25),(0,.06,1.55),(0,0,1.8)]
m.tube('#ff9f3f',P,lambda t:.11+.4*min(1,max(0,(t-.2)/.42)),16)
for i in range(6): z=.86+i*.13; m.ring('#ffd59a',(0,-.0+.02*i,z),.47-.012*abs(i-2)*3,.045,k=5,seg=22)
m.ball('#ff9f3f',(0,-.12,1.95),(.52,.55,.48)); m.tube('#ffb868',[(0,-.55,1.85),(0,-1.0,1.8)],lambda t:.2-.05*t,14); m.ring('#e07b1f',(0,-1.02,1.8),.14,.05,rot=(math.pi/2,0,0),seg=14)
for i in range(6): a=-.35+i*.45; m.ball('#17a398' if i%2 else '#5fd8cc',(0,-.12+.56*math.sin(a),1.95+.52*math.cos(a)),(.09,.19,.2),rot=(-a,0,0),seg=10)
for sx in (-1,1): m.ball('#5fd8cc',(sx*.5,.18,1.3),(.3,.08,.22),rot=(0,-sx*.4,sx*.5),seg=12); m.ball('#5fd8cc',(sx*.5,.0,2.1),(.17,.06,.13),rot=(0,-sx*.5,0),seg=10)
m.eyes(-.5,2.08,.29,.19); m.brows('#b85a10',-.55,2.37,.29,.14,.45); m.cheeks(-.52,1.82,.38)
m.tube('#ffc845',[(-.3,-.36,1.5),(-.1,-.55,1.3),(.12,-.58,1.15)],.03,5); m.cone('#ffc845',(.14,-.6,.98),.24,.24,.1,rot=(math.pi/2,0,0),seg=22,bev=.03); m.cone('#fffaf0',(.14,-.66,.98),.18,.18,.03,rot=(math.pi/2,0,0),seg=20,bev=0); m.tube('#1d1626',[(.14,-.69,1.11),(.14,-.69,.98),(.23,-.69,.94)],.018,4); O.append(m.finish())
# 16 Tzadfi, a clam that is also a button purse
m=Model('tzadfi')
def shell(col,rib,z,up,rot):
    b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=36,v_segments=16,radius=1)
    for v in b.verts:
        k=1+.05*math.cos(12*math.atan2(v.co.y,v.co.x)); v.co.x*=k; v.co.y*=k
        if v.co.z*up<0: v.co.z*=.12
    m.add(b,col,(0,.05+.1*(up>0),z),rot,(1.02,.92,.56))
shell('#ff7d8e','#ffd0d4',.5,-1,(0,0,0)); shell('#ff7d8e','#ffd0d4',1.28,1,(-.5,0,0))
m.ball('#ffe9ee',(0,.05,.74),(.86,.76,.3)); m.ball('#ffffff',(.0,-.62,.68),.2,seg=16)
M=Euler((-.5,0,0)).to_matrix()
for i in range(9):
    a=-1.9+i*.475; m.tube('#ffc2c9',[Vector((0,.15,1.28))+M@Vector((1.05*math.sin(a)*math.cos(e),-.95*math.cos(a)*math.cos(e),.58*math.sin(e))) for e in (.12,.45,.8,1.15)],.04,5)
    m.tube('#ffc2c9',[(1.05*math.sin(a)*math.cos(e),.05-.95*math.cos(a)*math.cos(e),.5-.58*math.sin(e)) for e in (.1,.4,.75)],.04,5)
m.eyes(-.5,1.12,.28,.21); m.cheeks(-.66,.84,.46); m.brows('#b03a55',-.62,1.42,.28,.13)
for sx in (-1,1): m.ball('#ffc845',(sx*.12,-1.05,1.72+.0*sx),.13,seg=12)
m.tube('#ffc845',[(.95*math.cos(a),.45,1.2+1.15*math.sin(a)) for a in [i*math.pi/14 for i in range(15)]],.045,6); m.feet('#d9566c',.36,-.25,.2); O.append(m.finish())
# 17 Pansi, a deep-sea fish who sleeps with the lamp on
m=Model('pansi'); m.ball('#3f4fa0',(0,.12,1.0),(.9,1.0,.86),seg=30,fn=lambda co:'#8fa0e8' if co.z<.62 and co.y<.6 else '#3f4fa0')
m.ball('#2a1c40',(0,-.72,.72),(.56,.25,.17),seg=18); m.tube('#5b6cc4',[(.62*math.sin(a),-.62-.38*math.cos(a),.6-.03*math.cos(a)) for a in [-1.4+i*.28 for i in range(11)]],.11,8)
for i in range(6): a=-.95+i*.38; m.cone('#fffaf0',(.56*math.sin(a),-.62-.36*math.cos(a),.78),.075,.012,.2,bev=0,seg=8)
for i in range(4): a=-.55+i*.37; m.cone('#fffaf0',(.5*math.sin(a),-.6-.32*math.cos(a),.88),.06,.01,.14,rot=(math.pi,0,0),bev=0,seg=8)
m.eyes(-.72,1.3,.33,.24); m.brows('#232c66',-.8,1.64,.33,.17,.7); m.cheeks(-.8,.98,.62)
m.tube('#5b6cc4',[(0,.1,1.8),(0,.0,2.25),(0,-.35,2.55),(0,-.75,2.5)],.06,7); m.cone('#ff9d5c',(0,-.78,2.3),.36,.17,.34,seg=20,bev=.03); m.stitches('#fff4e2',lambda t:(.345*math.cos(t*math.tau),-.78+.345*math.sin(t*math.tau),2.17),16,.02); m.ball('#fff2a0',(0,-.78,2.08),.18,seg=14)
for sx in (-1,1): m.ball('#ff9d5c',(sx*.98,.15,.9),(.3,.24,.09),rot=(0,sx*.7,0),seg=12); m.ball('#ff9d5c',(sx*.12,1.28,1.05),(.1,.34,.36),rot=(sx*.35,0,sx*.2),seg=12)
for k in range(4): m.ball('#ff9d5c',(0,.25+k*.24,1.86-.06*k*k),(.07,.16,.17),seg=8)
m.patch('#7df0e0','#fff4e2',(.8,-.02,1.32),(.85,-.1,.4),.27); m.feet('#5b6cc4',.32,-.1,.18); O.append(m.finish())
# 18 Tzavi, an old turtle in a patchwork shell
m=Model('tzavi'); C=(0,.25,.85); PC=['#e8553f','#ffc845','#27b4d8','#8b5cf6','#ff8fb0','#17897f']
m.ball('#a9713f',C,(.95,1.0,.82),seg=30); m.ring('#ffe3b5',(0,.25,.62),.97,.12,scale=(1,1.05,1),k=8,seg=34)
for q,n in ((1.5,1),(.98,6),(.42,10)):
    for i in range(n):
        a=i*math.tau/n+q; p=on(C,(.96,1.01,.83),a,q); nn=Vector(((p.x-C[0])/.9,(p.y-C[1])/1.0,(p.z-C[2])/.67))
        if q<.6 and abs(math.sin(a/2))<.35: continue
        m.patch(PC[(i*2+n)%6],'#fff4e2',p,nn,.44 if q>.5 else .4)
m.tube('#8fbf6a',[(0,-.5,.7),(0,-.85,1.0),(0,-.95,1.3)],lambda t:.3-.04*t,14); m.ball('#8fbf6a',(0,-.98,1.45),(.5,.46,.44)); m.eyes(-1.34,1.52,.2,.16)
for sx in (-1,1):
    m.ring('#ffc845',(sx*.2,-1.45,1.52),.21,.03,rot=(math.pi/2,0,0),seg=20,k=5); m.tube('#ffffff',[(sx*.04,-1.44,1.3),(sx*.2,-1.46,1.25),(sx*.36,-1.36,1.3)],lambda t:.075-.04*t,7); m.tube('#ffffff',[(sx*.08,-1.38,1.76),(sx*.22,-1.4,1.82),(sx*.38,-1.3,1.76)],.05,6)
    m.ball('#8fbf6a',(sx*.85,-.35,.3),(.42,.26,.13),rot=(0,sx*.35,-sx*.5),seg=14); m.ball('#8fbf6a',(sx*.7,1.0,.24),(.3,.24,.12),rot=(0,sx*.3,sx*.6),seg=12)
m.smile(-1.4,1.2,.1); m.scarf('#5a4bb0','#b9a5ff',(0,-.82,1.02),.33,False,tilt=.35); m.ball('#8fbf6a',(0,1.28,.42),(.12,.2,.09),seg=10); O.append(m.finish())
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
# --- the four new worlds ---
m=Model('flower'); m.tube('#4c9a4a',[(0,0,0),(.12,0,1.6),(0,0,3.2)],.2,8)
for i in range(7): a=i*math.tau/7; m.ball('#ff7fae' if i%2 else '#ff9cc2',(1.15*math.cos(a),1.15*math.sin(a),3.3),(.85,.52,.2),rot=(0,-.25,a),seg=18)
m.ball('#ffd23f',(0,0,3.45),(.7,.7,.4),seg=20); m.stitches('#c9780a',lambda t:(.5*math.cos(t*math.tau),.5*math.sin(t*math.tau),3.74),12,.04)
for sx in (-1,1): m.ball('#6cc062',(sx*.8,0,1.2),(.8,.32,.1),rot=(0,-sx*.5,0),seg=16)
O.append(m.finish())
m=Model('stump'); m.cone('#a9683a',(0,0,.55),2.05,1.8,1.1,seg=30,bev=.14); m.cone('#f1cf9b',(0,0,1.1),1.6,1.6,.1,seg=30,bev=.03)
for R in (.4,.8,1.2): m.ring('#c98a4f',(0,0,1.16),R,.045,k=5)
for i in range(16): a=i*math.pi/8; m.tube('#8b5230',[(2.06*math.cos(a),2.06*math.sin(a),.05),(1.85*math.cos(a),1.85*math.sin(a),1.02)],.07,5)
for i in range(4): m.ball('#7ed06f',(1.9*math.cos(i*1.7),1.9*math.sin(i*1.7),.25),(.5,.4,.3),seg=12)
O.append(m.finish())
m=Model('pine'); m.cone('#8b5230',(0,0,.5),.4,.35,1,seg=14,bev=0)
for k in range(4): z=1.3+k*.95; R=1.9-.4*k; m.cone(['#2f8f6b','#3aa67d'][k%2],(0,0,z),R,.25,1.3,seg=22,bev=0); m.ring('#f4fbff',(0,0,z-.62),R*.97,.13,k=6,seg=26)
m.ball('#ffc845',(0,0,5.1),.32,seg=12); O.append(m.finish())
m=Model('snowball'); m.ball('#eef7ff',(0,0,.75),(2.0,2.0,1.1),seg=30)
for i in range(7): m.ring('#d5e8f7' if i%2 else '#ffffff',(0,0,.55+i*.17),math.sqrt(max(.03,1-((.55+i*.17-.75)/1.13)**2))*2.02,.1,k=6,seg=32)
m.ball('#ef4f4f',(0,0,1.95),.38,seg=14); O.append(m.finish())
m=Model('mitten'); m.ball('#ef4f4f',(0,0,.7),(1.5,2.0,.7),seg=26); m.ball('#ef4f4f',(1.5,-.3,.6),(.55,1.0,.45),rot=(0,0,-.6),seg=16)
for i in range(6): m.ring('#ffffff',(0,-1.75-i*.17,.7),.95,.12,rot=(math.pi/2,0,0),scale=(1.1,1,.62),k=6,seg=24)
m.stitches('#ffd9d9',lambda t:(.8*math.sin(t*math.tau),.2+1.0*math.cos(t*math.tau),1.28),14,.05); O.append(m.finish())
m=Model('cookie')
b=lambda co:'#d99a55' if co.z>.3 else '#b97835'
m.cone('#d99a55',(0,0,.45),2,1.9,.85,seg=36,bev=.24,fn=b)
rn=random.Random(8)
for i in range(16): a=i*2.4; R=1.6*math.sqrt((i+.5)/16); m.ball('#54301d',(R*math.cos(a),R*math.sin(a),.88),(.2,.17,.12),rot=(0,0,a),seg=10)
for i in range(30): a=rn.uniform(0,6.28); R=1.7*math.sqrt(rn.random()); m.ball('#f3c98a',(R*math.cos(a),R*math.sin(a),.88),.05,seg=5)
O.append(m.finish())
m=Model('teacup'); m.cone('#fff4e2',(0,0,.12),2.6,2.9,.2,seg=36,bev=.06); m.ring('#ef4f4f',(0,0,.24),2.6,.08,k=5,seg=40)
m.cone('#fff4e2',(0,0,1.3),1.1,1.9,2.1,seg=36,bev=.08); m.cone('#8a4a1f',(0,0,2.36),1.72,1.72,.04,seg=32,bev=0); m.ring('#fff4e2',(0,0,2.36),1.82,.12,k=8,seg=40)
m.ring('#17897f',(0,0,1.5),1.68,.08,k=5,seg=36); m.ring('#fff4e2',(2.1,0,1.4),.65,.17,rot=(math.pi/2,0,0),k=8)
m.tube('#fff4e2',[(-.9,-.9,2.4),(-1.45,-1.45,2.4),(-1.6,-1.6,1.4)],.03,4); m.box('#ffc845',(-1.62,-1.64,1.15),(.5,.1,.55),rot=(0,0,-.78),bev=.03); O.append(m.finish())
m=Model('star'); 
for i in range(5): a=math.pi/2+i*math.tau/5; m.tube('#ffd76a',[(0,0,.6),(.9*math.cos(a),.9*math.sin(a),.6),(2.0*math.cos(a),2.0*math.sin(a),.5)],lambda t:.95-.5*t,18); m.ball('#ffd76a',(2.0*math.cos(a),2.0*math.sin(a),.5),.46,seg=16)
m.ball('#ffd76a',(0,0,.65),(1.15,1.15,.72),seg=24); m.stitches('#fff6d8',lambda t:((1.0+.35*math.cos(5*(t*math.tau-math.pi/2)))*math.cos(t*math.tau),(1.0+.35*math.cos(5*(t*math.tau-math.pi/2)))*math.sin(t*math.tau),1.16),26,.045); O.append(m.finish())
m=Model('moon'); m.tube('#fff0b8',[(2.2*math.cos(a),2.2*math.sin(a),.8) for a in [-2.0+i*.25 for i in range(17)]],lambda t:.12+.75*math.sin(math.pi*t),16)
m.patch('#b9a5ff','#ffffff',(2.2,.0,1.62),(0,0,1),.6); O.append(m.finish())
m=Model('cloud')
for x,y,z,q in ((0,0,.8,1.3),(1.3,.1,.65,1),(-1.35,0,.65,1.05),(.5,-.7,.6,.95),(-.6,.6,.7,1),(2.1,.1,.5,.6),(-2.2,0,.5,.65)): m.ball('#eae6ff',(x,y,z),(q,q,q*.75),seg=20)
O.append(m.finish())
# --- undersea ---
m=Model('coral'); rn=random.Random(12)
def branch(p,d,l,q,c,k):
    e=p+d*l; m.tube(c,[p,p+d*l*.5+Vector((rn.uniform(-.1,.1),rn.uniform(-.1,.1),0)),e],lambda t:q*(1-.25*t),8); m.ball(c if k else '#ffe0ea',e,q*.86,seg=8)
    if k:
        for _ in range(2+(k==3)): branch(e,(d+Vector((rn.uniform(-.9,.9),rn.uniform(-.9,.9),rn.uniform(.0,.5)))).normalized(),l*.74,q*.74,c,k-1)
branch(Vector((0,0,0)),Vector((0,0,1)),1.5,.42,'#ff6f91',3); m.ball('#e0a96d',(0,0,.1),(1.2,1.2,.35),seg=16); O.append(m.finish())
m=Model('kelp')
for j,(x,y,h,c) in enumerate(((0,0,5.2,'#3aa76d'),(.8,.4,3.9,'#6cc062'),(-.8,.2,4.4,'#2b8f7a'),(.1,-.8,3.1,'#8bd06a'))):
    Q=[(x+.32*math.sin(t*7+j*2),y+.2*math.cos(t*5+j),h*t) for t in [i/16 for i in range(17)]]; m.tube(c,Q,lambda t:.2*(1-.6*t),7)
    for i in range(2,16): sx=(-1)**i; m.ball(c,(Q[i][0]+sx*.33,Q[i][1],Q[i][2]+.1),(.36*(1-i*.03),.07,.15),rot=(0,-sx*.6,0),seg=8)
m.ball('#b98a5a',(0,0,.05),(1.3,1.1,.3),seg=14); O.append(m.finish())
m=Model('chest'); m.box('#a9683a',(0,0,.8),(3.2,2,1.6),bev=.14)
b=bmesh.new(); bmesh.ops.create_cone(b,cap_ends=True,segments=24,radius1=1.02,radius2=1.02,depth=3.2); m.add(b,'#c27c45',(0,.62,2.15),(0,math.pi/2,0))
for x in (-1.2,0,1.2): m.box('#ffc845',(x,0,.8),(.3,2.1,1.66),bev=.06); m.ring('#ffc845',(x,.62,2.15),1.04,.1,rot=(0,math.pi/2,0),k=5)
for i in range(16): a=i*2.4; q=.9*math.sqrt((i+.5)/16); m.ball(['#ffd84f','#ff7d8e','#7df0e0','#fffaf0'][i%4],(1.4*q*math.cos(a),-.35+.5*q*math.sin(a),1.72+.2*(1-q)),.26,seg=10)
m.cone('#fff0b8',(0,-1.08,1.1),.32,.32,.12,rot=(math.pi/2,0,0),seg=20,bev=.03); O.append(m.finish())
m=Model('reef'); m.ball('#ff9d7a',(0,0,.55),(2,2,1.35),seg=30)
for i in range(9): 
    q=.25+i*.15; m.tube('#ffd0b5',[((2.02*math.cos(e)*math.cos(a)),(2.02*math.cos(e)*math.sin(a)),.55+1.37*math.sin(e)) for a,e in [(i*.7+t*.25,q*.8+.1*math.sin(t*1.1)) for t in range(12)]],.085,5)
for x,y,c in ((1.5,-1.2,'#7df0e0'),(-1.6,-.9,'#ffd84f'),(.2,1.8,'#c77dff')): m.tube(c,[(x,y,0),(x*1.05,y*1.05,.9)],lambda t:.3+.08*t,12); m.ring(c,(x*1.05,y*1.05,.92),.34,.1,k=6,seg=16)
O.append(m.finish())
m=Model('shell')
for i in range(9): a=(i-4)*.33; m.tube('#fff0dc' if i%2 else '#ffb9a0',[(0,-1.6,.25),(1.1*math.sin(a),-1.6+1.4*math.cos(a),.75),(2.2*math.sin(a),-1.6+2.9*math.cos(a),.35)],lambda t:.12+.36*t,10)
m.box('#ffb9a0',(0,-1.75,.25),(1.3,.5,.4),bev=.12); O.append(m.finish())
m=Model('octo'); m.iris='#ff7a3d'; m.ball('#5a2f8f',(0,.25,2.3),(1.75,1.7,1.75),seg=32); wound(m,'#7644b8','#9a63dc',(0,.25,2.3),1.74,.16,10,(.35,.5,0)); m.ball('#6b3ba6',(0,-.1,.9),(1.9,1.8,.8),seg=26)
m.ball('#c9a4f2',(0,-1.05,1.75),(1.2,.8,.95),seg=22); m.eyes(-1.75,2.1,.5,.36); m.brows('#3a1c63',-1.85,2.62,.5,.32,-1.1,.09); m.smile(-1.88,1.42,.26,d=.15)
m.patch('#ffc845','#fff4e2',(1.35,-.6,3.1),(.8,-.5,.5),.6); m.patch('#17897f','#fff4e2',(-1.0,-.35,3.75),(-.5,-.3,.8),.55); m.cone('#e8553f',(.2,.4,4.15),.75,.75,.16,seg=24,bev=.05); m.cone('#e8553f',(.2,.4,4.5),.5,.44,.7,seg=22,bev=.06); m.ring('#ffc845',(.2,.4,4.28),.5,.07,k=5); O.append(m.finish())
m=Model('arm'); Q=lambda t:(10*t,.45*math.sin(t*9),.62-.2*t+.12*math.sin(t*12)); m.tube('#7644b8',[Q(i/30) for i in range(31)],lambda t:.72-.5*t,12)
for i in range(1,24): t=i/24; p=Q(t); m.ring('#b98af0' if i%2 else '#e0c4ff',p,.72-.5*t,.06,rot=(0,math.pi/2,0),k=4,seg=16)
m.ball('#ff7a3d',Q(1),.3,seg=12); O.append(m.finish(False))
m=Model('p_bubble'); m.ball('#9fe8f5',(0,0,.65),.6,seg=24); m.ball('#ffffff',(-.22,-.42,.95),(.16,.1,.12),seg=10); m.ring('#e8fdff',(0,0,.65),.62,.05,rot=(math.pi/2,0,0),seg=28,k=5); m.ball('#c8f5fb',(.55,-.2,1.25),.2,seg=12); O.append(m.finish(False))
m=Model('roller'); m.ball('#17897f',(0,0,0),1.0,seg=24); wound(m,'#2bb3a3','#7fdccc',(0,0,0),1.02,.1,9,(.4,.6,0))
for i in range(4): m.ring('#ffc845',(0,0,0),1.06,.06,rot=(i*.8,.5+i*.5,0),seg=30,k=5)
m.tube('#dfe5ee',[(-1.75,0,0),(1.75,0,0)],.08,8); m.ball('#ef4f4f',(1.8,0,0),.22,seg=12); m.cone('#dfe5ee',(-1.95,0,0),.08,0,.4,rot=(0,-math.pi/2,0),bev=0,seg=8); O.append(m.finish(False))
m=Model('moth'); m.iris='#b03060'; m.ball('#8d7b9c',(0,.45,.9),(.5,1.0,.48),seg=20); m.ball('#b7a4c6',(0,-.6,1.0),(.62,.55,.56),seg=20)
for i in range(5): m.ring('#6b5a7a',(0,.1+i*.25,.9),.5-.05*i,.05,rot=(math.pi/2,0,0),k=5,seg=20)
for k in range(20): a=k*math.tau/20; m.cone('#eadff2',(.52*math.cos(a),-.25,.97+.48*math.sin(a)),.13,.01,.4,rot=(math.pi/2+.3,0,0),bev=0,seg=6)
m.eyes(-1.02,1.1,.27,.23); m.brows('#4a3a58',-1.08,1.42,.27,.17,-.7,.05); m.smile(-1.1,.78,.14)
for sx in (-1,1):
    m.tube('#4a3a58',[(sx*.2,-.75,1.5),(sx*.5,-1.0,1.95),(sx*.95,-1.05,2.05)],.045,6)
    for k in range(5): m.tube('#4a3a58',[(sx*(.35+.13*k),-.9-.03*k,1.72+.075*k),(sx*(.3+.13*k),-1.15,1.85+.075*k)],.02,4)
O.append(m.finish(False))
m=Model('mothwing'); m.ball('#d8c3e6',(1.25,-.25,0),(1.3,.85,.07),rot=(0,0,.35),seg=24); m.ball('#c2a8d6',(1.0,.75,-.03),(.95,.7,.06),rot=(0,0,-.35),seg=20)
for R,c in ((.42,'#6b5a7a'),(.28,'#ffc845'),(.14,'#2a1c33')): m.ball(c,(1.5,-.35,.05+.02*(.45-R)*4),(R,R,.05),seg=16)
m.ball('#6b5a7a',(1.15,.85,.03),(.24,.24,.05),seg=12); m.stitches('#8d7b9c',lambda t:(1.25+1.18*math.cos(t*math.tau)*.94+.24*math.sin(t*math.tau)*-1,-.25+.42*math.cos(t*math.tau)+.7*math.sin(t*math.tau),.07),24,.03); O.append(m.finish(False))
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
for i,o in enumerate(O): o.location=((i%6-2.5)*3.2,(i//6)*3.6,0) if i<CH else ((i-CH)*7-50,22,0)
bpy.ops.wm.save_as_mainfile(filepath=HERE+'/shtihon.blend',compress=True)
