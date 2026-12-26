"""Builds every fruit, arena prop and trail slice in Blender: python build_models.py  (needs `pip install bpy`)
Writes shtihon.blend, ../models/shtihon.glb and preview.png. Characters face -Y, stand on z=0."""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
def hexc(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]
IRIS=dict(avatiach='#2f7a35',melon='#b5651d',tapuz='#8a4b12',tut='#2f7a35',banana='#7a4a1e',anavim='#5a2a9a',kiwi='#5b3a1e',limon='#3f8a3a',afarsek='#8a3a2a',ananas='#1e7a4a',duvdevan='#8a1530',rimon='#a01c3c',mango='#b5541d',pitaya='#a0186a',kokus='#4a86c4',uchmanit='#2a4ab0',agas='#4a7a1e',avokado='#6b3f1a')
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
    def lathe(s,prof,color,loc=(0,0,0),rot=(0,0,0),seg=28,fn=None):
        """turn a profile [(radius,z),...] round the z axis"""
        b=bmesh.new(); R=[[b.verts.new((max(r,.004)*math.cos(a),max(r,.004)*math.sin(a),z)) for a in [k*math.tau/seg for k in range(seg)]] for r,z in prof]
        for A,B in zip(R,R[1:]):
            for k in range(seg): b.faces.new((A[k],A[(k+1)%seg],B[(k+1)%seg],B[k]))
        b.faces.new(R[0][::-1]); b.faces.new(R[-1]); s.add(b,color,loc,rot,1,fn)
    def cut(s,c,r,cut,skin,flesh,seg=40):
        """a fruit with its front sliced off: skin(point) colours the outside, flesh(radius 0..1, angle) the cut face"""
        b=bmesh.new(); n=26; tc=math.acos(cut); T=[math.pi*i/n for i in range(1,n)]; T=[tc*(i+.5)/9 for i in range(9)]+[tc-.001,tc+.05]+[tc+.05+(math.pi-tc-.05)*(i+1)/15 for i in range(14)]
        rows=[]; info={}
        for t in T:
            row=[]
            for k in range(seg):
                a=k*math.tau/seg; q=math.sin(t) if t>=tc else math.sin(tc)*t/tc; y=-(math.cos(t) if t>=tc else cut)
                v=b.verts.new((q*math.cos(a)*r[0],y*r[1],q*math.sin(a)*r[2])); row.append(v); info[v]=(t/tc,a) if t<tc else None
            rows.append(row)
        for A,B in zip(rows,rows[1:]):
            for k in range(seg): b.faces.new((A[k],B[k],B[(k+1)%seg],A[(k+1)%seg]))
        b.faces.new(rows[0]); b.faces.new(rows[-1][::-1]); bmesh.ops.recalc_face_normals(b,faces=b.faces)
        cols=[flesh(*info[v]) if info[v] else skin(v.co) for row in rows for v in row]; st=len(s.v); s.add(b,'#ffffff',c)
        s.c[st:]=[hexc(q) for q in cols]
    def leaf(s,c,base,yaw,l=.6,w=.2,up=.35,droop=.35):
        """a curved leaf with a fold down the middle"""
        b=bmesh.new(); n=7; rows=[]; d=Vector((math.sin(yaw),-math.cos(yaw),0)); q=Vector((math.cos(yaw),math.sin(yaw),0))
        for i in range(n+1):
            t=i/n; p=d*l*t+Vector((0,0,up*math.sin(t*2)-droop*t*t)); W=w*math.sin(math.pi*min(.97,t*.92+.05))**.8
            rows.append([b.verts.new(p+q*W*e+Vector((0,0,h))) for e,h in ((-1,.05),(-.5,.01),(0,-.02),(.5,.01),(1,.05),(0,-.07))])
        for A,B in zip(rows,rows[1:]):
            for k in range(6): b.faces.new((A[k],A[(k+1)%6],B[(k+1)%6],B[k]))
        b.faces.new(rows[0]); b.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(b,faces=b.faces); s.add(b,c,base)
    def limbs(s,c,x=.95,y=-.15,z=.75,foot=None,dx=.34):
        for sx in (-1,1): s.tube(c,[(sx*(x-.16),y,z),(sx*(x+.12),y-.1,z-.08),(sx*(x+.2),y-.3,z+.1)],.06,7); s.ball('#ffffff',(sx*(x+.2),y-.34,z+.14),(.14,.14,.14),seg=10)
        s.feet(foot or c,dx,-.15,.22)
    def face(s,y,z,dx=.27,r=.2,brow='#3a2030',mouth=.27,ch=.2,cw=.2):
        s.eyes(y,z,dx,r); s.brows(brow,y-.04,z+r*1.6,dx,r*.7); s.smile(y-.03,z-mouth,.13); s.cheeks(y-.01,z-ch,dx+cw)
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
MAT=bpy.data.materials.new('Fruit'); MAT.use_nodes=True
nt=MAT.node_tree; bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); vc=nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name='Color'
nt.links.new(vc.outputs['Color'],bs.inputs['Base Color']); bs.inputs['Roughness'].default_value=.72
def mixh(a,b,t):
    p=[int(a[i:i+2],16) for i in (1,3,5)]; q=[int(b[i:i+2],16) for i in (1,3,5)]; return '#'+''.join('%02x'%round(x+(y-x)*max(0,min(1,t))) for x,y in zip(p,q))
def on(C,S,az,el): return Vector((C[0]+S[0]*math.cos(el)*math.sin(az),C[1]-S[1]*math.cos(el)*math.cos(az),C[2]+S[2]*math.sin(el)))
def seed(m,c,x,y,z,s=.06,rot=0,axis='y'):
    m.ball(c,(x,y,z),(s*.62,s*.4,s) if axis=='y' else (s*.62,s,s*.4),rot=(0,rot,0) if axis=='y' else (0,0,rot),seg=8)
def seeds_ring(m,c,y,z0,R,n,s=.06,ph=0,skip=lambda x,z:False):
    for i in range(n):
        a=ph+i*math.tau/n; x,z=R*math.cos(a),R*math.sin(a)
        if not skip(x,z): seed(m,c,x,y,z0+z,s,math.pi/2-a)
O=[]
# 1 watermelon: striped rind, face on the red
m=Model('avatiach'); C=(0,.1,1.05)
stripe=lambda co:'#1f7a3a' if math.sin(9*math.atan2(co.z,co.x)+1.1*math.sin(co.y*7))>.05 else '#7fd06a'
m.cut(C,(1.0,.95,.96),.55,stripe,lambda r,a:'#eafbd0' if r>.9 else '#ffb0a8' if r>.8 else '#f73f55')
seeds_ring(m,'#2a1420',-.44,1.05,.58,11,.075,.2,lambda x,z:z<-.1 and abs(x)<.35 or abs(x)>.3 and abs(z)<.25); m.face(-.46,1.16,.27,.21); m.tube('#5a8a3a',[(0,.2,1.98),(.05,.2,2.15),(.2,.15,2.25),(.28,.1,2.18)],.05,7); m.leaf('#4caf50',(0,.2,2.0),-1.0,.6,.2); m.limbs('#2f8f45',.98); O.append(m.finish())
# 2 cantaloupe: netted skin
m=Model('melon'); m.cut(C,(1.0,.95,.92),.55,lambda co:'#e9c98a',lambda r,a:'#cfe08a' if r>.91 else '#ffc98a' if r>.8 else '#ff9d4a' if r>.34 else '#ffd79a')
for k in range(9): a=k*math.tau/9; m.tube('#fff2cf',[(1.01*math.sin(t)*math.cos(a),.1+.96*math.cos(t),1.05+.93*math.sin(t)*math.sin(a)) for t in [.15+i*.23 for i in range(9)]],.03,5)
for y in (.95,.8,.5,.2): q=math.sqrt(1-y*y); m.tube('#fff2cf',[(1.01*q*math.cos(a),.1+.95*(y+.05*math.sin(a*9)),1.05+.93*q*math.sin(a)) for a in [i*math.tau/36 for i in range(36)]],.028,5,True)
seeds_ring(m,'#fff0c0',-.44,1.05,.24,7,.055,.3,lambda x,z:True); m.face(-.46,1.12,.28,.21); m.leaf('#6cbf4a',(0,.2,1.95),1.0,.55,.22); m.tube('#7a9a4a',[(0,.2,1.92),(0,.2,2.18)],.07,7); m.limbs('#d9a75a',.98); O.append(m.finish())
# 3 orange
cit=lambda pulp,pith:(lambda r,a:pith if r>.88 or r<.1 or abs(((a/math.tau*8)%1)-.0)<.07 or ((a/math.tau*8)%1)>.93 else mixh(pulp,'#ffffff',.12*math.sin(r*20+a*9)))
m=Model('tapuz'); m.cut(C,(.95,.92,.92),.55,lambda co:'#ff8c1a',cit('#ffa733','#fff0cf'),48); m.face(-.44,1.1,.27,.21); m.cone('#4a8a3a',(0,.15,1.96),.16,.12,.08,seg=8,bev=0); m.leaf('#4caf50',(0,.15,1.98),-1.1,.7,.24); m.leaf('#6cc85a',(0,.15,1.98),1.4,.5,.18); m.limbs('#f07a10',.93); O.append(m.finish())
# 4 strawberry
m=Model('tut'); prof=[(.05,.12),(.3,.17),(.56,.42),(.8,.85),(.92,1.25),(.86,1.55),(.6,1.76),(.2,1.82)]; m.lathe(prof,'#f23a48',seg=32)
rad=lambda z:next(a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]) for a,b in zip(prof,prof[1:]) if a[1]<=z<=b[1])
for j,z in enumerate((.4,.68,.96,1.24,1.5)):
    n=int(rad(z)*13)
    for i in range(n):
        a=(i+.5*(j%2))*math.tau/n
        if abs(math.sin((a-math.pi*1.5)/2))<.36 and .6<z: continue
        m.ball('#ffe27a',(rad(z)*1.0*math.cos(a),rad(z)*math.sin(a),z),(.045,.045,.075),seg=6)
for i in range(7): m.leaf('#46b04a' if i%2 else '#6fd05f',(0,0,1.78),i*math.tau/7+.2,.72,.2,.25,.5)
m.tube('#6fae4a',[(0,0,1.78),(.05,0,2.1)],.06,7); m.face(-.83,1.22,.28,.21); m.limbs('#d9283a',.9,z=.95,dx=.26); O.append(m.finish())
# 5 banana, half peeled
m=Model('banana'); P=[(0,.25,.22),(0,.02,.5),(0,-.08,.95),(0,-.04,1.4),(0,.12,1.85),(0,.38,2.2)]
m.tube('#ffd83a',P[:4],lambda t:.3+.22*math.sin(t*1.9),12); m.tube('#fff3c4',P[2:],lambda t:.44-.24*t**2,14); m.ball('#fff3c4',P[-1],.2,seg=12); m.ball('#6b4a22',P[0],(.2,.2,.14),seg=10)
for i in range(5):
    a=i*math.tau/5+.63; d=Vector((math.sin(a),-math.cos(a),0)); b0=Vector((0,-.05,1.3)); m.tube('#ffd83a' if i%2 else '#ffe566',[b0+d*.42,b0+d*.68+Vector((0,0,.12)),b0+d*.98+Vector((0,0,-.05)),b0+d*1.12+Vector((0,0,-.38))],lambda t:.17-.09*t,8)
m.face(-.47,1.62,.2,.18,mouth=.22,cw=.13); m.feet('#e0a91e',.26,-.2,.2); O.append(m.finish())
# 6 grapes
m=Model('anavim'); n=0
for z,k,R in ((.35,3,.26),(.72,6,.5),(1.12,8,.68),(1.52,8,.66),(1.82,4,.3)):
    for i in range(k): a=(i+.5*(n%2))*math.tau/k+.2; m.ball('#8a45d6' if (i+n)%3 else '#a566ea',(R*math.cos(a),R*math.sin(a),z),.31,seg=12)
    n+=1
m.ball('#8a45d6',(0,-.62,1.28),(.56,.4,.5),seg=22); m.face(-.95,1.36,.24,.19); m.tube('#7a5a30',[(0,0,1.95),(.04,0,2.3),(.2,0,2.42)],.07,7); m.leaf('#5cba4a',(0,0,2.1),-1.2,.75,.32); m.leaf('#7bd05c',(0,0,2.1),1.5,.6,.26); m.feet('#6a2fb0',.3,-.2,.2); O.append(m.finish())
# 7 kiwi
m=Model('kiwi'); m.cut(C,(.98,.9,.88),.5,lambda co:'#9a6b3a',lambda r,a:'#b5d96a' if r>.92 else mixh('#8fd63f','#6cbf2a',.5+.5*math.sin(a*14)) if r>.36 else '#f7f7d0'); seeds_ring(m,'#20201a',-.37,1.05,.5,22,.06,0,lambda x,z:abs(z-.08)<.22 and .05<abs(x)<.52 or z<-.1 and abs(x)<.2)
rn=random.Random(3)
for i in range(60): p=on(C,(.98,.9,.88),rn.uniform(1.3,5.0),rn.uniform(-.9,1.2)); m.tube('#c49a62',[p,p+(p-Vector(C)).normalized()*.08],.012,3)
m.face(-.4,1.12,.27,.21); m.cone('#6b4522',(0,.1,1.93),.1,.07,.1,seg=8,bev=0); m.limbs('#7d5328',.95); O.append(m.finish())
# 8 lemon
m=Model('limon'); m.lathe([(.05,-1.2),(.17,-1.15),(.2,-1.0),(.5,-.8),(.82,-.4),(.9,0),(.82,.4),(.5,.8),(.2,1.0),(.12,1.12),(.03,1.15)],'#ffe23a',(0,.05,.98),(0,math.pi/2+.12,0),30); m.leaf('#4caf50',(1.0,.05,1.15),-.6,.7,.25); m.leaf('#7bd05c',(1.0,.05,1.15),-2.3,.5,.2)
m.face(-.82,1.12,.28,.21); m.feet('#e8b81a',.34,-.15,.22)
for i in range(26): p=on((0,.05,.98),(1.0,.87,.87),rn.uniform(.75,5.5),rn.uniform(-.7,1.1)); m.ball('#f5cf1e',p,.04,seg=6)
O.append(m.finish())
# 9 peach
m=Model('afarsek'); m.ball('#ffab7a',C,(.96,.9,.88),seg=36,fn=lambda co:mixh('#ffc08a','#ff6f6a',.5+.6*math.sin(co.x*1.6+co.z*1.1-.6)))
m.tube('#e8604f',[on(C,(.97,.91,.89),math.pi,t) for t in [-.9+i*.22 for i in range(11)]],.035,6); m.face(-.79,1.12,.28,.21); m.tube('#7a5a30',[(0,.1,1.88),(.04,.1,2.12)],.07,7); m.leaf('#4caf50',(0,.1,2.0),-1.2,.8,.24); m.limbs('#f0805a',.94); O.append(m.finish())
# 10 pineapple
m=Model('ananas'); C2=(0,.05,1.0); S2=(.8,.78,.95); m.ball('#f5b52a',C2,S2,seg=30)
for j in range(8):
    el=-1.0+j*.29; k=max(5,int(13*math.cos(el)))
    for i in range(k):
        az=(i+.5*(j%2))*math.tau/k
        if abs(math.sin(az/2))<.33 and -.4<el<.7: continue
        p=on(C2,(.8,.78,.95),az,el); m.ball('#ffd052',p,(.15,.15,.13),seg=7); m.ball('#a8641a',p+(p-Vector(C2)).normalized()*.13,.045,seg=6)
for r_,(l,u) in enumerate(((.75,.55),(.65,1.0),(.45,1.35))):
    for i in range(7-r_*1): m.leaf(['#2f9a4a','#4cbf5a','#7bd86a'][r_],(0,.05,1.88),i*math.tau/(7-r_)+r_*.4,l,.13,u,.15)
m.face(-.72,1.1,.26,.2); m.limbs('#d9901a',.8,dx=.28); O.append(m.finish())
# 11 cherries, two on one stem
m=Model('duvdevan'); m.ball('#e0203a',(-.42,-.05,.78),(.66,.64,.62),seg=26); m.ball('#c0142e',(.62,.15,.62),(.5,.5,.48),seg=22); m.ball('#ff8a95',(.45,-.2,.86),(.09,.05,.12),seg=8); m.ball('#ff8a95',(-.82,-.42,1.1),(.09,.05,.12),rot=(0,-.5,0),seg=8)
m.tube('#6a9a3a',[(-.42,-.05,1.35),(-.3,0,1.8),(.05,.1,2.25)],.05,7); m.tube('#6a9a3a',[(.62,.15,1.05),(.45,.12,1.7),(.05,.1,2.25)],.05,7); m.leaf('#4caf50',(.05,.1,2.22),-1.3,.85,.27); m.leaf('#7bd05c',(.05,.1,2.22),1.5,.6,.22)
m.eyes(-.62,.92,.24,.19); m.brows('#6a0c1e',-.66,1.24,.24,.13); m.smile(-.68,.68,.11); m.v=[Vector(v) for v in m.v]
m.feet('#a01028',.42,-.1,.19); O.append(m.finish())
# 12 pomegranate, bursting with arils
m=Model('rimon'); m.cut(C,(.95,.92,.92),.5,lambda co:mixh('#c81e3c','#f0703f',max(0,co.z)*.6),lambda r,a:'#ffe6c0' if r>.86 else '#b5122e')
for j,(R,k) in enumerate(((.66,17),(.5,13),(.34,9))):
    for i in range(k):
        a=(i+.5*(j%2))*math.tau/k; x,z=R*math.cos(a),R*math.sin(a)
        if abs(z-.08)<.24 and abs(x)<.5 or z<0 and z>-.4 and abs(x)<.25: continue
        m.ball('#ff2f4f' if (i+j)%3 else '#ff6a7f',(x,-.38,1.05+z),(.09,.08,.09),seg=8)
for i in range(6): a=i*math.tau/6; m.cone('#d8433a',(.16*math.cos(a),.1+.16*math.sin(a),2.05),.09,.01,.3,rot=(-.35*math.sin(a),.35*math.cos(a),0),bev=0,seg=7)
m.cone('#c81e3c',(0,.1,1.93),.2,.17,.16,seg=14,bev=0); m.face(-.42,1.13,.27,.21); m.limbs('#a81530',.93); O.append(m.finish())
# 13 mango
m=Model('mango'); m.lathe([(.04,-.95),(.42,-.86),(.75,-.5),(.88,-.05),(.82,.38),(.6,.75),(.3,.95),(.05,1.0)],'#ffb52e',(0,.05,1.02),(0,.28,0),32,lambda co:mixh('#ffc53a','#ff5a4a',(co.z-.9)*.75+co.x*.35)); m.leaf('#4caf50',(.28,.05,1.98),-1.0,.75,.2); m.tube('#7a5a30',[(.27,.05,1.94),(.33,.05,2.15)],.06,7); m.face(-.79,1.12,.27,.21); m.limbs('#f08a2a',.88); O.append(m.finish())
# 14 dragon fruit
m=Model('pitaya'); m.cut(C,(.92,.92,.98),.5,lambda co:'#ec2f8c',lambda r,a:'#ff7fbe' if r>.87 else '#fffafc')
for i in range(46):
    x=rn.uniform(-.62,.62); z=rn.uniform(-.62,.62)
    if math.hypot(x,z)<.62 and not(abs(z-.08)<.24 and abs(x)<.5) and not(-.35<z<0 and abs(x)<.2): m.ball('#1d1626',(x,-.37,1.05+z),.032,seg=6)
for j,el in enumerate((-.5,.05,.6,1.05)):
    for i in range(7-j): 
        az=(i+.5*(j%2))*math.tau/(7-j)+.2
        if abs(math.sin(az/2))<.55: continue
        p=on(C,(.92,.92,.98),az,el); d=(p-Vector(C)).normalized(); m.tube('#ff5aa8' if j%2 else '#8fd65a',[p-d*.05,p+d*.16+Vector((0,0,.1)),p+d*.24+Vector((0,0,.34))],lambda t:.13-.115*t,7)
for i in range(5): a=i*math.tau/5; m.tube('#8fd65a',[(0,.1,1.95),(.14*math.cos(a),.1+.14*math.sin(a),2.15),(.3*math.cos(a),.1+.3*math.sin(a),2.4)],lambda t:.1-.085*t,7)
m.face(-.42,1.13,.27,.21); m.limbs('#c81a72',.9); O.append(m.finish())
# 15 coconut
m=Model('kokus'); m.cut(C,(.95,.92,.92),.5,lambda co:'#7a4a28',lambda r,a:'#5a3318' if r>.9 else '#fffdf5' if r>.5 else '#eaf6f5')
for i in range(110): az=rn.uniform(.95,5.3); el=rn.uniform(-1.1,1.4); p=on(C,(.95,.92,.92),az,el); q=on(C,(.98,.95,.95),az+rn.uniform(.08,.2),el+rn.uniform(-.1,.1)); m.tube('#b07a48' if i%2 else '#5f3819',[p,q],.02,3)
m.face(-.42,1.13,.27,.21); m.tube('#ff5d73',[(.42,.0,1.8),(.5,-.05,2.35),(.72,-.05,2.5)],.05,7); m.cone('#ffd23f',(-.35,.05,2.15),.5,.03,.25,seg=10,bev=0,rot=(0,-.3,0)); m.tube('#fff0d0',[(-.3,.05,1.8),(-.35,.05,2.25)],.025,5); m.limbs('#5f3819',.93); O.append(m.finish())
# 16 blueberry
m=Model('uchmanit'); m.ball('#4a68d8',C,(.94,.9,.88),seg=34,fn=lambda co:mixh('#3a50b8','#7d98f5',co.z*.5+.35))
for i in range(6): a=i*math.tau/6; m.cone('#33459c',(.3*math.cos(a),.1+.3*math.sin(a),1.92),.17,.01,.26,rot=(-.6*math.sin(a),.6*math.cos(a),0),bev=0,seg=7)
m.cone('#26357e',(0,.1,1.9),.28,.26,.05,seg=16,bev=0); m.face(-.8,1.12,.28,.21); m.limbs('#33459c',.92); O.append(m.finish())
# 17 pear
m=Model('agas'); m.lathe([(.08,.1),(.55,.14),(.88,.45),(.94,.8),(.8,1.15),(.56,1.5),(.44,1.8),(.36,2.0),(.12,2.1)],'#bfd83a',(0,.05,0),(0,0,0),32,lambda co:mixh('#a8cf34','#ffd24a',co.x*.5+.4)); m.tube('#7a5a30',[(0,.05,2.05),(.08,.05,2.4)],.06,7); m.leaf('#4caf50',(.03,.05,2.2),-1.2,.7,.22)
for i in range(24): az=rn.uniform(.8,5.4); z=rn.uniform(.3,1.1); m.ball('#94ad22',(.92*math.sin(az)*(1 if z<.9 else .9),.05-.92*math.cos(az)*(1 if z<.9 else .9),z),.03,seg=5)
m.face(-.86,.98,.28,.21); m.limbs('#94b52a',.95,z=.7); O.append(m.finish())
# 18 avocado, with its stone for a tummy
m=Model('avokado'); A=[(.06,.1),(.55,.13),(.86,.45),(.9,.8),(.76,1.2),(.55,1.6),(.38,1.95),(.1,2.1)]
m.lathe(A,'#3f6b2a',(0,.12,0),(0,0,0),32); m.v=[Vector((v[0],max(v[1],-.3),v[2])) for v in m.v]; b=bmesh.new()
def ap(z): return next((a[0]+(b_[0]-a[0])*(z-a[1])/(b_[1]-a[1]) for a,b_ in zip(A,A[1:]) if a[1]<=z<=b_[1]),.05)
out=[(ap(z)*sx,z) for sx,zs in ((1,[.14+i*.13 for i in range(15)]),(-1,[.14+i*.13 for i in range(14,-1,-1)])) for z in zs]
for q,y,c in ((.97,-.4,'#5f8f35'),(.86,-.44,'#cfe07a'),(.74,-.47,'#f3f0a8')):
    b=bmesh.new(); F=[b.verts.new((x*q,y,1.02+(z-1.02)*q)) for x,z in out]; K=[b.verts.new((x*q,.0,1.02+(z-1.02)*q)) for x,z in out]; b.faces.new(F)
    for i in range(len(F)): b.faces.new((F[i],K[i],K[(i+1)%len(F)],F[(i+1)%len(F)]))
    bmesh.ops.recalc_face_normals(b,faces=b.faces); s_=m.add(b,c)
m.ball('#8a5226',(0,-.5,.58),(.36,.28,.36),seg=22); m.ball('#c98a50',(-.12,-.75,.7),(.08,.04,.08),seg=8); m.eyes(-.52,1.36,.2,.18); m.brows('#3f5a1e',-.56,1.66,.2,.12); m.smile(-.56,1.12,.1); m.cheeks(-.52,1.16,.34); m.limbs('#3f6b2a',.88,z=.8); O.append(m.finish())
CH=len(O)
# ---- trail pieces: one slice or berry per fruit, lying flat, few polygons ----
def wheel(name,rind,face,mark=None,R=.62,h=.2,seg=20):
    m=Model('s_'+name); b=bmesh.new(); rows=[]
    pr=[(.06,h,'f'),(.45,h,'f'),(.8,h,'f'),(.93,h*.97,'r'),(1,h*.6,'r'),(.96,0,'r')]
    for q,z,k in pr: rows.append([b.verts.new((q*R*math.cos(a),q*R*math.sin(a),z)) for a in [i*math.tau/seg for i in range(seg)]])
    for A,B in zip(rows,rows[1:]):
        for k in range(seg): b.faces.new((A[k],B[k],B[(k+1)%seg],A[(k+1)%seg]))
    b.faces.new(rows[0]); bmesh.ops.recalc_face_normals(b,faces=b.faces); st=len(m.v); m.add(b,rind); m.c[st:]=[hexc(face(q,i/seg)) if k=='f' else hexc(rind) for q,z,k in pr for i in range(seg)]
    if mark: mark(m,R,h)
    return m
def dots(c,n,q,s=.05): return lambda m,R,h:[m.ball(c,(q*R*math.cos(i*math.tau/n),q*R*math.sin(i*math.tau/n),h),(s*1.3,s*.8,s*.5),rot=(0,0,i*math.tau/n),seg=6) for i in range(n)]
flat=lambda c,c2=None,q0=.5:(lambda q,t:c2 if c2 and q<q0 else c)
O.append(wheel('avatiach','#2f9a48',flat('#f73f55'),dots('#2a1420',7,.55,.075)).finish(False)); O.append(wheel('melon','#e3c07a',flat('#ff9d4a','#ffd79a',.4)).finish(False))
seg_=lambda c,p:(lambda q,t:p if q<.1 or round(t*20)%4==0 and q<.9 else c)
O.append(wheel('tapuz','#ff8c1a',seg_('#ffa733','#fff0cf')).finish(False)); O.append(wheel('limon','#ffd91e',seg_('#ffee7a','#fffbe0')).finish(False))
O.append(wheel('kiwi','#8a5a2c',flat('#86d035','#f7f7d0',.3),dots('#20201a',9,.5,.05)).finish(False)); O.append(wheel('banana','#ffd83a',flat('#fff3c4','#f0dc9a',.3),dots('#8a6a3a',3,.2,.04),R=.5,h=.24).finish(False))
O.append(wheel('pitaya','#ec2f8c',flat('#fffafc'),dots('#1d1626',9,.55,.035)).finish(False)); O.append(wheel('kokus','#7a4a28',flat('#fffdf5','#dff1f0',.6)).finish(False)); O.append(wheel('ananas','#d9901a',flat('#ffd94a','#f5b52a',.3)).finish(False))
O.append(wheel('avokado','#3f6b2a',flat('#e6ec8c'),lambda m,R,h:m.ball('#8a5226',(0,0,h),(.22,.22,.16),seg=12)).finish(False)); O.append(wheel('afarsek','#ff7a66',flat('#ffc56a','#ff8a5a',.3),lambda m,R,h:m.ball('#8a3a22',(0,0,h),(.15,.18,.1),seg=10)).finish(False)); O.append(wheel('mango','#ff7a3a',flat('#ffc02e')).finish(False)); O.append(wheel('agas','#a8cf34',flat('#fdf6cf','#f0e2a0',.3),dots('#5a3a1a',4,.2,.05)).finish(False))
m=Model('s_tut'); m.lathe([(.04,-.5),(.3,-.28),(.42,.05),(.32,.32),(.05,.4)],'#f23a48',(0,0,.28),(math.pi/2,0,0),12); [m.leaf('#46b04a',(0,-.36,.32),a,.34,.12,.1,.1) for a in (-1.1,0,1.1)]; [m.ball('#ffe27a',(x,y,.66-abs(x)*.3),.035,seg=5) for x,y in ((0,.1),(.2,-.1),(-.2,-.1),(0,-.22))]; O.append(m.finish(False))
def pile(name,cols,pts,r,extra=None):
    m=Model('s_'+name)
    for i,(x,y) in enumerate(pts): m.ball(cols[i%len(cols)],(x,y,r*.95),r,seg=12); m.ball('#ffffff',(x-r*.35,y-r*.3,r*1.75),(r*.17,r*.17,r*.08),seg=5)
    if extra: extra(m)
    return m.finish(False)
O.append(pile('anavim',['#8a45d6','#a566ea','#7434bd'],((-.25,-.18),(.25,-.18),(0,.25)),.3)); O.append(pile('uchmanit',['#4a68d8','#5f7dea'],((-.25,.12),(.25,-.12)),.32)); O.append(pile('duvdevan',['#e0203a','#c0142e'],((-.28,0),(.28,.05)),.31,lambda m:(m.tube('#6a9a3a',[(-.28,0,.58),(-.05,.35,.75)],.035,4),m.tube('#6a9a3a',[(.28,.05,.58),(-.05,.35,.75)],.035,4)))); O.append(pile('rimon',['#ff2f4f','#d8143a','#ff6a7f'],((-.3,-.1),(0,.28),(.3,-.05),(0,-.32)),.23))
# ---- arena props ----
def dome(name,skin,flesh,mark=None):   # half a giant fruit, cut side up
    m=Model(name); m.lathe([(.3,0),(1.2,.08),(1.75,.45),(2.0,1.05),(1.96,1.2),(1.7,1.24),(1.2,1.24),(.6,1.24),(.05,1.24)],'#ffffff',seg=40,fn=lambda co:(skin(co) if callable(skin) else skin) if co.z<1.21 else flesh(math.hypot(co.x,co.y)/2,math.atan2(co.y,co.x)))
    if mark: mark(m)
    return m.finish()
ring=lambda c,n,R,s,z=1.27:(lambda m:[m.ball(c,(R*math.cos(i*math.tau/n),R*math.sin(i*math.tau/n),z),(s*1.4,s*.8,s*.5),rot=(0,0,i*math.tau/n),seg=8) for i in range(n)])
def melonskin(co): return '#1f7a3a' if math.sin(9*math.atan2(co.y,co.x))>0 else '#7fd06a'
O.append(dome('half',melonskin,lambda r,a:'#eafbd0' if r>.9 else '#f73f55',ring('#2a1420',11,1.15,.16)))
O.append(dome('citrus','#ff8c1a',lambda r,a:'#fff0cf' if r>.8 else '#ffa733',lambda m:[m.tube('#fff0cf',[(.15*math.cos(a),.15*math.sin(a),1.27),(1.6*math.cos(a),1.6*math.sin(a),1.27)],.045,5) for a in [i*math.tau/9 for i in range(9)]]))
O.append(dome('coco','#6b3f20',lambda r,a:'#fffdf5' if r>.55 else '#cfeeee',lambda m:[m.tube('#a87444',[(R*math.cos(a),R*math.sin(a),z),(R*math.cos(a+.3),R*math.sin(a+.3),z+.06)],.04,4) for i in range(40) for a,z in [(i*2.4,.25+.02*i)] for R in [1.45+.55*min(1,z)]]))
m=Model('apple'); m.lathe([(.5,.05),(1.2,.05),(1.8,.6),(2.0,1.3),(1.75,1.95),(1.1,2.25),(.5,2.1),(.05,1.9)],'#e33a3a',seg=36,fn=lambda co:mixh('#d92a34','#ffd24a',.25+.4*math.sin(co.x*1.5)*(co.z>1))); m.tube('#7a4a28',[(0,0,1.9),(.1,0,2.5),(.3,0,2.9)],.12,8); m.leaf('#4caf50',(.1,0,2.45),-1.2,1.7,.5,.5,.6); O.append(m.finish())
m=Model('starfruit')
b=bmesh.new(); V=[]
for z,q in ((0,.92),(.25,1),(.9,1),(1.1,.9)): V.append([b.verts.new((q*(2.1 if i%2==0 else 1.0)*math.cos(i*math.pi/5+.3),q*(2.1 if i%2==0 else 1.0)*math.sin(i*math.pi/5+.3),z)) for i in range(10)])
for A_,B_ in zip(V,V[1:]):
    for k in range(10): b.faces.new((A_[k],A_[(k+1)%10],B_[(k+1)%10],B_[k]))
b.faces.new(V[0][::-1]); b.faces.new(V[-1]); m.add(b,'#ffd83a'); 
for i in range(5): a=i*math.tau/5+.3; m.ball('#fff6b0',(1.0*math.cos(a),1.0*math.sin(a),1.11),(.55,.2,.05),rot=(0,0,a),seg=10); m.ball('#8a5a1e',(.45*math.cos(a),.45*math.sin(a),1.13),(.17,.09,.06),rot=(0,0,a),seg=8)
O.append(m.finish())
m=Model('icecube'); m.box('#bdeaff',(0,0,1.15),(2.9,2.9,2.3),rot=(0,0,.35),bev=.3); m.box('#eafaff',(-.3,-.35,2.31),(1.5,.35,.06),rot=(0,0,.35),bev=.02); m.ball('#e33a4a',(.4,.4,2.3),.42,seg=16); m.leaf('#4caf50',(.4,.4,2.65),.4,.7,.22); O.append(m.finish())
m=Model('popsicle'); m.box('#ff5a7a',(0,0,2.9),(2.2,1.0,3.8),bev=.42); m.box('#ffd23f',(0,0,1.65),(2.24,1.04,1.1),bev=.3); m.box('#e8c48a',(0,0,.5),(.5,.3,1.7),bev=.1); [m.ball(c,(x,-.5,z),(.3,.09,.3),seg=12) for x,z,c in ((-.5,3.8,'#ffe27a'),(.45,3.2,'#8fd63f'),(-.3,2.6,'#ffe27a'))]; O.append(m.finish())
m=Model('crate')
for z in (.35,1.05,1.75):
    for x,y,a in ((0,-1.4,0),(0,1.4,0),(1.9,0,math.pi/2),(-1.9,0,math.pi/2)): m.box('#c98a4f' if z!=1.05 else '#d99c60',(x,y,z),(3.95 if a==0 else 2.9,.16,.56),rot=(0,0,a),bev=.04)
for x in (-1.8,1.8):
    for y in (-1.3,1.3): m.box('#a86a38',(x,y,1.0),(.3,.3,2.0),bev=.05)
for i in range(11): m.ball(['#ff8c1a','#ffe23a','#e33a3a','#8fd63f'][i%4],(-1.35+(i%4)*.9,-.85+(i//4)*.85,1.95+.12*(i%3)),.52,seg=16)
O.append(m.finish())
m=Model('juice'); m.lathe([(.8,0),(.95,.1),(1.35,3.2),(1.4,3.3),(1.25,3.3),(1.2,3.0),(.05,3.0)],'#ff9d2e',seg=30,fn=lambda co:'#fff6e6' if co.z>3.05 else mixh('#ff5a3a','#ffc23a',co.z/3)); m.tube('#ff4a6a',[(.4,.2,2.8),(.7,.3,4.5),(1.4,.3,4.9)],.13,8); m.add(*(lambda b:(bmesh.ops.create_cone(b,cap_ends=True,segments=24,radius1=.85,radius2=.85,depth=.2),b)[1:])(bmesh.new()),'#ffd23f',(-1.2,-.3,3.4),(math.pi/2,0,.4)); m.cone('#fff6c8',(-1.24,-.42,3.4),.7,.7,.04,rot=(math.pi/2,0,.4),bev=0,seg=22); O.append(m.finish())
m=Model('tree'); m.tube('#8b5a34',[(0,0,0),(.15,0,1.6),(0,0,2.8)],lambda t:.5-.18*t,10)
for x,y,z,q in ((0,0,4.1,1.7),(1.2,.3,3.5,1.15),(-1.2,-.2,3.6,1.2),(.2,-1.0,3.5,1.1)): m.ball('#4fae4a' if q>1.2 else '#6cc85a',(x,y,z),(q,q,q*.85),seg=20)
for i in range(11): a=i*2.4; m.ball('#ff8c1a',(1.75*math.cos(a),1.65*math.sin(a),3.2+.17*i),.27,seg=10)
O.append(m.finish())
m=Model('jleaf'); m.tube('#3a8a3a',[(0,0,0),(.2,0,1.5),(0,0,2.6)],.13,7); [m.leaf(['#2f9a5a','#46b86a','#2a7f6a'][i%3],(0,0,.4+.3*i),i*1.9,2.6,.75,1.6,1.4) for i in range(7)]; O.append(m.finish())
m=Model('bananas'); [m.tube(['#ffd83a','#ffe566'][i%2],[(.55*(i-2),-.1,.3),(.62*(i-2),-.75,.9),(.5*(i-2),-.7,1.9),(.18*(i-2),0,2.7)],lambda t:.2+.26*math.sin(t*math.pi),10) for i in range(5)]; m.cone('#7a5a30',(0,.05,2.85),.45,.3,.5,seg=12,bev=.05); O.append(m.finish())
m=Model('palm'); m.tube('#b5824a',[(0,0,0),(.4,0,1.8),(.3,0,3.6),(-.1,0,5.2)],lambda t:.42-.16*t,10); [m.ring('#8b5a34',(.4*math.sin(z*.75),0,z),.36,.05,k=4,seg=14) for z in (.6,1.3,2.0,2.7,3.4,4.1)]; [m.leaf('#3aa655' if i%2 else '#5cc86a',(-.1,0,5.2),i*math.tau/8,2.9,.5,.9,2.0) for i in range(8)]; [m.ball('#6b3f20',(-.1+.45*math.cos(a),.45*math.sin(a),4.95),.33,seg=12) for a in (0,2.1,4.2)]; O.append(m.finish())
m=Model('pine'); m.lathe([(.6,0),(1.2,.15),(1.55,1.0),(1.45,2.1),(.9,2.9),(.3,3.05)],'#f5b52a',seg=26)
for j in range(7):
    for i in range(11): z=.35+j*.38; a=(i+.5*(j%2))*math.tau/11; R=1.55-.25*abs(z-1.3)**1.6*.6; m.ball('#ffd052',(R*math.cos(a),R*math.sin(a),z),(.3,.3,.2),seg=7)
[m.leaf(['#2f9a4a','#4cbf5a','#7bd86a'][r_],(0,0,3.0),i*math.tau/7+r_*.4,1.5-.3*r_,.27,1.2+.7*r_,.3) for r_ in range(3) for i in range(7)]; O.append(m.finish())
m=Model('roller'); m.ball('#ff8c1a',(0,0,0),1.0,seg=30); [m.ball('#f27808',on((0,0,0),(1,1,1),i*2.4,-1.4+i*.056),.05,seg=5) for i in range(50)]; m.cone('#4a8a3a',(0,0,.99),.2,.14,.08,seg=8,bev=0); m.leaf('#4caf50',(0,0,1.0),.6,.6,.2,.2,.3); m.ball('#ffc47a',(-.45,-.5,.72),(.22,.16,.12),rot=(.6,-.5,0),seg=10); O.append(m.finish(False))
# the fruit fly
m=Model('moth'); m.iris='#e0304a'; m.ball('#4a5a3a',(0,.5,.9),(.52,.95,.5),seg=20); m.ball('#7a9a4a',(0,-.5,1.0),(.6,.55,.55),seg=20)
[m.ring('#c8e05a',(0,.2+i*.27,.9),.53-.06*i,.06,rot=(math.pi/2,0,0),k=5,seg=20) for i in range(4)]; m.eyes(-.85,1.18,.33,.32); m.smile(-1.05,.78,.14); m.brows('#2a3a1e',-1.0,1.68,.33,.2,-.7,.05)
for sx in (-1,1):
    m.tube('#2a3a1e',[(sx*.15,-.7,1.5),(sx*.3,-.95,1.95)],.04,5); m.ball('#c8e05a',(sx*.3,-.97,1.98),.09,seg=8)
    for k in range(3): m.tube('#2a3a1e',[(sx*.4,-.3+.4*k,.7),(sx*.95,-.4+.5*k,.55),(sx*1.05,-.45+.55*k,.1)],.045,5)
O.append(m.finish(False))
m=Model('mothwing'); m.ball('#dff6ff',(1.25,.1,0),(1.25,.6,.05),rot=(0,0,.25),seg=20); [m.tube('#8fc4d8',[(.1,.05,.05),(1.2,.1+.2*q,.07),(2.2,.35+.35*q,.05)],.025,4) for q in (-1,0,1)]; O.append(m.finish(False))
# the coconut king and his vines
m=Model('octo'); m.iris='#ff7a3d'; m.ball('#7a4a28',(0,.1,1.9),(1.95,1.85,1.85),seg=34)
for i in range(150):
    az=rn.uniform(0,6.28); el=rn.uniform(-.8,1.3); p=on((0,.1,1.9),(1.95,1.85,1.85),az,el); q=on((0,.1,1.9),(2.02,1.92,1.92),az+rn.uniform(.1,.25),el+rn.uniform(-.1,.1)); m.tube('#b07a48' if i%2 else '#5f3819',[p,q],.04,3)
m.ball('#c9945a',(0,-1.0,1.75),(1.25,.95,1.0),seg=22); m.eyes(-1.8,2.15,.5,.36); m.brows('#3a2010',-1.9,2.7,.5,.32,-1.1,.09); m.smile(-1.95,1.4,.26,d=.15)
[m.leaf('#3aa655' if i%2 else '#7bd86a',(0,.1,3.6),i*math.tau/9,1.6,.36,1.1,.5) for i in range(9)]; m.ball('#ff5a8a',(0,.1,3.95),.35,seg=14); O.append(m.finish())
m=Model('arm'); Q=lambda t:(10*t,.45*math.sin(t*9),.55-.2*t+.12*math.sin(t*12)); m.tube('#3f8f3a',[Q(i/30) for i in range(31)],lambda t:.5-.36*t,10)
for i in range(2,20): t=i/20; p=Q(t); m.leaf('#6fd05f' if i%2 else '#4cb04a',p,(math.pi/2)+(-1)**i*1.1,.95-.3*t,.27,.3,.2)
m.ball('#ff5a8a',Q(1),.32,seg=12); O.append(m.finish(False))
# power-ups and the leader's flower
m=Model('p_shield'); m.lathe([(.72,.1),(.7,.3),(.55,.65),(.3,.85),(.03,.92)],'#7a4a28',seg=24); m.ring('#fffdf5',(0,0,.12),.68,.09,k=8); [m.tube('#b07a48',[(.6*math.cos(a),.6*math.sin(a),.42),(.5*math.cos(a+.3),.5*math.sin(a+.3),.62)],.025,4) for a in [i*.7 for i in range(9)]]; O.append(m.finish(False))
m=Model('p_speed'); m.tube('#f0322e',[(-.65,0,.55),(-.3,0,.35),(.15,0,.4),(.5,0,.75),(.62,0,1.15)],lambda t:.06+.24*math.sin(min(1,t*1.05+.05)*2.6),14); m.cone('#4caf50',(.63,0,1.12),.2,.12,.16,seg=10,bev=0,rot=(0,.25,0)); m.tube('#4caf50',[(.65,0,1.15),(.62,0,1.42)],.05,6); O.append(m.finish(False))
m=Model('p_freeze'); m.box('#7fdcff',(0,0,.85),(.75,.36,1.1),bev=.16); m.box('#e8c48a',(0,0,.15),(.18,.12,.5),bev=.04); m.box('#eafaff',(-.18,-.19,.95),(.1,.03,.6),bev=.01); O.append(m.finish(False))
m=Model('p_bubble'); m.ball('#9fe8f5',(0,0,.65),.6,seg=24); m.ball('#ffffff',(-.22,-.42,.95),(.16,.1,.12),seg=10); m.ball('#c8f5fb',(.55,-.2,1.25),.2,seg=12); O.append(m.finish(False))
m=Model('bow'); [m.ball('#fff7ea' if i%2 else '#ffffff',(.27*math.cos(i*math.tau/6),-.02,.27*math.sin(i*math.tau/6)),(.22,.08,.22),seg=12) for i in range(6)]; m.ball('#ffc83d',(0,-.08,0),.16,seg=12); O.append(m.finish(False))
m=Model('drop'); m.lathe([(.02,-.42),(.25,-.36),(.38,-.12),(.33,.12),(.17,.38),(.02,.62)],'#ffb31a',seg=14); O.append(m.finish(False))
bpy.ops.object.select_all(action='SELECT')
os.makedirs(HERE+'/../models',exist_ok=True)
bpy.ops.export_scene.gltf(filepath=HERE+'/../models/shtihon.glb',export_format='GLB',export_vertex_color='ACTIVE',export_yup=True,export_apply=True,export_animations=False,export_texcoords=False)
for i,o in enumerate(O): o.location=((i%6-2.5)*3.2,(i//6)*3.6,0) if i<CH else (((i-CH)%14)*6-40,22+((i-CH)//14)*7,0)
bpy.ops.wm.save_as_mainfile(filepath=HERE+'/shtihon.blend',compress=True)
