"""Builds the dirt bike with its variants: python build_bike.py   (needs `pip install bpy`)
Writes ../models/bike.glb and bike.blend. X is forward, Z is up, metres, ground at z=0.
Every node is a moving part or a variant that data.js switches on per model."""
import bpy, bmesh, math, os
from mathutils import Vector as V, Matrix, Euler
from mathutils.bvhtree import BVHTree
HERE=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
pi=math.pi
MATS=dict(gfxA=((.9,.16,.01),0,.3), gfxB=((.85,.85,.85),0,.32), carbon=((.03,.03,.033),.1,.35), seatK=((.03,.03,.032),0,.75), brass=((.55,.36,.12),1,.35),  # name: (colour, metallic, roughness) ; plasticA/B, frame, rim and gear are recoloured by the game
 plasticA=((.9,.16,.01),0,.32), plasticB=((.85,.85,.85),0,.35), plasticK=((.018,.018,.02),0,.5), frame=((.9,.16,.01),.3,.38),
 alu=((.62,.63,.65),1,.38), steel=((.5,.49,.47),1,.28), dark=((.06,.06,.065),.7,.5), gold=((.75,.42,.1),1,.3), rim=((.02,.02,.022),.8,.35),
 rubber=((.022,.021,.02),0,.88), seat=((.02,.02,.022),0,.92), exhaust=((.42,.36,.3),1,.33), lens=((.75,.8,.85),.2,.06), red=((.6,.01,.01),0,.25),
 gearA=((.8,.12,.02),0,.8), gearB=((.03,.03,.035),0,.82), helmet=((.85,.85,.86),0,.2), goggle=((.05,.12,.2),.9,.08), boot=((.75,.75,.75),0,.5), skin=((.5,.3,.2),0,.7))
def mat(n):
    m=bpy.data.materials.get(n)
    if not m:
        c,me,ro=MATS[n]; m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value=(*c,1); b.inputs['Metallic'].default_value=me; b.inputs['Roughness'].default_value=ro
    return m
def cr(P,t):
    """Catmull-Rom through P, t in 0..1"""
    n=len(P)-1; f=min(t*n,n-1e-6); i=int(f); u=f-i; a,b,c,d=P[max(i-1,0)],P[i],P[i+1],P[min(i+2,n)]
    return .5*((2*b)+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3)
class Part:
    def __init__(s,name,origin=(0,0,0),parent=None): s.name=name; s.o=V(origin); s.parent=parent; s.bm=bmesh.new(); s.m=[]
    def put(s,b,m,mx=None,smooth=True):
        if mx: b.transform(mx)
        if m not in s.m: s.m.append(m)
        k=s.m.index(m); vs={v:s.bm.verts.new(v.co) for v in b.verts}
        for f in b.faces:
            try: g=s.bm.faces.new([vs[v] for v in f.verts]); g.material_index=k; g.smooth=smooth
            except ValueError: pass
        b.free()
    def box(s,m,loc,size,rot=(0,0,0),bev=.006,seg=2,taper=None):
        b=bmesh.new(); bmesh.ops.create_cube(b,size=1)
        for v in b.verts:
            if taper and v.co.z>0: v.co.x*=taper; v.co.y*=taper
        bmesh.ops.scale(b,vec=size,verts=b.verts)
        if bev: bmesh.ops.bevel(b,geom=b.edges[:],offset=min(bev,min(size)*.45),segments=seg,affect='EDGES',profile=.6)
        s.put(b,m,Matrix.LocRotScale(V(loc),Euler(rot),None))
    def cyl(s,m,a,b_,r,r2=None,seg=20,bev=.003):
        a,b_=V(a),V(b_); d=b_-a; b=bmesh.new(); bmesh.ops.create_cone(b,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=d.length)
        if bev and seg>8: bmesh.ops.bevel(b,geom=[e for e in b.edges if e.calc_face_angle(0)>.8],offset=min(bev,r*.3),segments=2,affect='EDGES')
        s.put(b,m,Matrix.LocRotScale((a+b_)/2,d.to_track_quat('Z','Y'),None))
    def ball(s,m,loc,sc,rot=(0,0,0),seg=20):
        b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=seg,v_segments=seg*5//8,radius=1); s.put(b,m,Matrix.LocRotScale(V(loc),Euler(rot),V(sc)))
    def tube(s,m,P,r,seg=10,n=None,closed=False,flat=1):
        P=[V(p) for p in P]
        if n: P=[cr(P,i/n) for i in range(n+1)]
        N=len(P); b=bmesh.new(); R=[]; up=None
        for i,p in enumerate(P):
            t=((P[(i+1)%N]-P[i-1]) if closed else P[min(i+1,N-1)]-P[max(i-1,0)]).normalized()
            if up is None: up=(V((0,1,0)) if abs(t.y)<.9 else V((0,0,1)))
            up=(up-t*up.dot(t)).normalized(); w=t.cross(up); q=r(i/(N-1)) if callable(r) else r
            R.append([b.verts.new(p+(up*math.cos(a)*flat+w*math.sin(a))*q) for a in [2*pi*k/seg for k in range(seg)]])
        for i in range(N if closed else N-1):
            for k in range(seg): b.faces.new((R[i][k],R[i][(k+1)%seg],R[(i+1)%N][(k+1)%seg],R[(i+1)%N][k]))
        if not closed: b.faces.new(R[0][::-1]); b.faces.new(R[-1])
        bmesh.ops.recalc_face_normals(b,faces=b.faces); s.put(b,m)
    def loft(s,m,S,seg=24,n=24,e=2.6):
        """S: sections (x, zbottom, ztop, halfwidth[, exponent]) along X, smoothed"""
        S=[V(q[:4]) for q in S]; b=bmesh.new(); R=[]
        for i in range(n+1):
            x,z0,z1,w=cr(S,i/n); r=[]
            for k in range(seg):
                a=2*pi*k/seg; c,q=math.cos(a),math.sin(a); r.append(b.verts.new((x,math.copysign(abs(c)**(2/e),c)*w,(z0+z1)/2+math.copysign(abs(q)**(2/e),q)*(z1-z0)/2)))
            R.append(r)
        for i in range(n):
            for k in range(seg): b.faces.new((R[i][k],R[i][(k+1)%seg],R[i+1][(k+1)%seg],R[i+1][k]))
        b.faces.new(R[0][::-1]); b.faces.new(R[-1]); bmesh.ops.recalc_face_normals(b,faces=b.faces); s.put(b,m)
    def sheet(s,m,G,th=.004,nu=16,nv=10,mirror=True):
        """panel through a grid of control points (rows along u), solid, optionally mirrored left/right"""
        G=[[V(p) for p in r] for r in G]
        for sg in ((1,-1) if mirror else (1,)):
            b=bmesh.new(); Q=[]
            for i in range(nu+1):
                r=[cr(row,i/nu) for row in G]; Q.append([cr(r,j/nv) for j in range(nv+1)])
            vs=[[b.verts.new((p.x,p.y*sg,p.z)) for p in r] for r in Q]
            for i in range(nu):
                for j in range(nv): b.faces.new((vs[i][j],vs[i+1][j],vs[i+1][j+1],vs[i][j+1]))
            bmesh.ops.recalc_face_normals(b,faces=b.faces); bmesh.ops.solidify(b,geom=b.faces[:],thickness=th)
            bmesh.ops.recalc_face_normals(b,faces=b.faces); s.put(b,m)
    def lathe(s,m,prof,c,seg=64):
        """prof (radius, y) closed profile spun round the Y axis at c"""
        b=bmesh.new(); R=[[b.verts.new((r*math.cos(a),y,r*math.sin(a))) for r,y in prof] for a in [2*pi*i/seg for i in range(seg)]]; n=len(prof)
        for i in range(seg):
            for k in range(n): b.faces.new((R[i][k],R[i][(k+1)%n],R[(i+1)%seg][(k+1)%n],R[(i+1)%seg][k]))
        bmesh.ops.recalc_face_normals(b,faces=b.faces); s.put(b,m,Matrix.Translation(V(c)))
def bolt(s,p,ax,r=.0055,m='steel'):
    p,ax=V(p),V(ax).normalized(); s.cyl(m,p,p+ax*r*.9,r,seg=6,bev=0); s.cyl('dark',p+ax*r*.9,p+ax*r*1.0,r*.5,seg=6,bev=0)
Part.bolt=bolt
def hose(s,m,P,r,n=16): s.tube(m,P,r,n=n,seg=8)
Part.hose=hose
parts=[]
def P(*a,**k): p=Part(*a,**k); parts.append(p); return p

# ---- wheels ----
RA=V((-.74,0,.335)); FA=V((.74,0,.35))
def wheel(name,c,R,rw,tw,knobs,disc,side):
    w=P(name,c); T=R-rw
    ang=[pi*k/9 for k in range(10)]; w.lathe('rubber',[(rw-.004+ (T-.013)*math.sin(a)**.8,-math.cos(a)*tw*(.42+.08*math.sin(a))) for a in ang]+[(rw-.012,tw*.3),(rw-.012,-tw*.3)],c)
    for i in range(knobs):
        a=2*pi*i/knobs
        for y,wd,ln,tl,h in ([(-.17,.26,.55,0,.0),(.17,.26,.55,0,.0)] if i%2 else [(0,.24,.5,0,.0)])+[(-.43,.2,.6,.6,.006),(.43,.2,.6,-.6,.006)]:
            b=bmesh.new(); bmesh.ops.create_cube(b,size=1)
            for v in b.verts:
                if v.co.z>0: v.co.x*=.8; v.co.y*=.85
            bmesh.ops.scale(b,vec=(2*pi*R/knobs*ln,tw*wd,.024),verts=b.verts)
            m=Matrix.Translation(c)@Matrix.Rotation(-a,4,'Y')@Matrix.Translation((0,y*tw,R-.014-h*2))@Matrix.Rotation(tl,4,'X'); w.put(b,'rubber',m,False)
    w.lathe('rim',[(rw,-tw*.34),(rw+.008,-tw*.36),(rw+.008,-tw*.3),(rw-.014,-tw*.2),(rw-.02,0),(rw-.014,tw*.2),(rw+.008,tw*.3),(rw+.008,tw*.36),(rw,tw*.34),(rw-.024,tw*.16),(rw-.03,0),(rw-.024,-tw*.16)],c)
    w.cyl('alu',c+V((0,-.055,0)),c+V((0,.055,0)),.022)
    for y in (-.036,.036): w.cyl('alu',c+V((0,y-.004,0)),c+V((0,y+.004,0)),.036)
    for i in range(32):
        a=2*pi*i/32; y=.036 if i%2 else -.036; b=a+(.42 if i%4<2 else -.42)
        w.cyl('steel',c+V((.033*math.cos(a),y,.033*math.sin(a))),c+V(((rw-.02)*math.cos(b),y*.25,(rw-.02)*math.sin(b))),.0016,seg=5,bev=0)
    for i in range(32):
        b=2*pi*i/32+(.42 if i%4<2 else -.42); d_=V((math.cos(b),0,math.sin(b))); w.cyl('brass',c+d_*(rw-.034)+V((0,(.036 if i%2 else -.036)*.3,0)),c+d_*(rw-.016)+V((0,(.036 if i%2 else -.036)*.22,0)),.003,seg=6,bev=0)
    y=side*.062; w.lathe('steel',[(disc,y-.0015),(disc,y+.0015),(disc-.03,y+.0015),(disc-.03,y-.0015)],c,48)
    for i in range(6):
        a=2*pi*i/6; w.cyl('steel',c+V((.03*math.cos(a),y,.03*math.sin(a))),c+V(((disc-.026)*math.cos(a+.35),y,(disc-.026)*math.sin(a+.35))),.005,seg=6,bev=0)
    return w
wheel('wheelF',FA,.35,.268,.084,36,.13,1)
wr=wheel('wheelR',RA,.335,.232,.118,34,.11,-1)
wr.lathe('steel',[(.1,.06),(.1,.066),(.075,.066),(.075,.06)],RA,48)
for i in range(48):
    a=2*pi*i/48; wr.box('steel',RA+V((.103*math.cos(a),.063,.103*math.sin(a))),(.008,.005,.009),(0,-a,0),.001,1)
for i in range(6):
    a=2*pi*i/6; wr.box('alu',RA+V((.055*math.cos(a),.062,.055*math.sin(a))),(.05,.006,.014),(0,-a,0),.002)

# ---- swingarm ----
PV=V((-.17,0,.43)); s=P('swing',PV)
for y in (-1,1):
    s.tube('alu',[PV+V((0,.085*y,0)),PV+V((-.16,.1*y,-.012)),PV+V((-.36,.098*y,-.045)),RA+V((-.03,.09*y,0))],lambda t:.026-.006*t,seg=8,n=14,flat=.55)
    s.box('alu',RA+V((-.02,.09*y,0)),(.1,.018,.05)); s.cyl('dark',RA+V((0,.1*y,0)),RA+V((0,.112*y,0)),.014)
s.cyl('alu',PV+V((0,-.1,0)),PV+V((0,.1,0)),.025); s.box('alu',PV+V((-.1,0,-.008)),(.07,.17,.04),bev=.012)
s.tube('plasticK',[PV+V((.02,.085,.03)),PV+V((-.15,.1,.035))],.009)
s.box('plasticK',RA+V((.09,.066,-.075)),(.1,.026,.045),(0,.3,0),.008); s.cyl('steel',RA+V((0,-.125,0)),RA+V((0,.125,0)),.0085)
s.box('dark',RA+V((.09,-.064,.05)),(.07,.04,.05),(0,-.5,0),.01)
s.sheet('carbon',[[PV+V((-.2,-.118,.01)),PV+V((-.34,-.112,-.02)),PV+V((-.47,-.106,-.05))],[PV+V((-.2,-.118,-.03)),PV+V((-.34,-.112,-.058)),PV+V((-.47,-.106,-.085))]],nu=8,nv=4,th=.003,mirror=False); s.box('steel',RA+V((-.045,.112,0)),(.03,.006,.03),bev=.002); s.bolt(RA+V((0,.125,0)),(0,1,0),.014); s.bolt(RA+V((0,-.125,0)),(0,-1,0),.014); s.box('gold',RA+V((.09,-.09,.05)),(.05,.01,.04),(0,-.5,0),.006); s.hose('plasticK',[RA+V((.1,-.09,.07)),PV+V((-.25,-.115,.02)),PV+V((-.05,-.11,.03))],.0038)
ch=[]; f=V((-.09,.063,.435)); a0=math.atan2(.1,.65)
for i in range(13): a=pi/2+.13+i*(pi-.05)/12; ch.append(RA+V((.103*math.cos(a),.063,.103*math.sin(a))))
for i in range(7): a=-pi/2-.0+i*pi/6; ch.append(f+V((.034*math.cos(a),0,.034*math.sin(a))))
s.tube('dark',ch,.0062,seg=4,closed=True)

# ---- chassis: engine, tank, seat, plastics ----
c=P('chassis',(0,0,0))
c.box('dark',(.02,0,.43),(.3,.17,.17),(0,-.1,0),.035,4); c.box('alu',(-.09,0,.47),(.15,.15,.15),(0,.25,0),.03,3); c.box('alu',(.1,0,.36),(.2,.13,.08),(0,-.12,0),.02,3)
c.cyl('alu',(.05,-.07,.43),(.05,-.125,.43),.078,.07,32,.01); c.cyl('dark',(.05,-.124,.43),(.05,-.13,.43),.055,seg=28)  # clutch
c.cyl('alu',(.09,.07,.42),(.09,.118,.42),.066,.06,32,.01); c.cyl('dark',(.09,.117,.42),(.09,.123,.42),.04,seg=24)     # ignition
c.cyl('steel',(-.09,.058,.435),(-.09,.068,.435),.034,seg=16)
for i in range(7):
    a=2*pi*i/7; c.cyl('steel',(.05+.066*math.cos(a),-.122,.43+.066*math.sin(a)),(.05+.066*math.cos(a),-.13,.43+.066*math.sin(a)),.005,seg=6,bev=0)
ax=V((.18,0,1)).normalized(); base=V((.075,0,.5))
for i in range(9):
    q=base+ax*(.012+i*.0125); c.box('dark',q,(.125,.125,.006),(0,math.asin(ax.x),0),.002,1)
c.box('alu',base+ax*.06,(.1,.105,.12),(0,.18,0),.01)
c.tube('plasticK',[(.14,.05,.62),(.22,.06,.66),(.27,.09,.72)],.013,n=8); c.tube('plasticK',[(.13,-.05,.6),(.21,-.08,.6),(.27,-.1,.64)],.013,n=8)
for y in (-1,1):   # radiators, louvres, pegs
    c.box('dark',(.29,.105*y,.79),(.032,.1,.24),(0,-.16,.16*y),.006); 
    for i in range(9): c.box('plasticK',(.318+.0035*i,.108*y,.69+.024*i),(.014,.1,.005),(0,.6,.16*y),.001,1)
    c.box('steel',(-.12,.155*y,.385),(.045,.085,.014),(0,0,0),.003); c.box('dark',(-.12,.112*y,.385),(.04,.03,.04))
    for i in range(4): c.box('steel',(-.105-.01*i,.155*y,.396),(.004,.08,.012),bev=0)
c.tube('steel',[(.02,.13,.385),(.08,.14,.375),(.11,.145,.38)],.006,n=6); c.cyl('steel',(.11,.135,.38),(.11,.17,.38),.007,seg=10)
c.tube('steel',[(-.08,-.13,.4),(.0,-.145,.36),(.06,-.15,.37)],.006,n=6); c.box('steel',(.065,-.15,.375),(.04,.035,.01))
c.sheet('plasticK',[[(-.16,.0,.305),(.02,0,.29),(.2,0,.32),(.3,0,.43)],[(-.16,.06,.307),(.02,.07,.293),(.2,.06,.325),(.3,.045,.435)],[(-.16,.1,.36),(.02,.105,.345),(.2,.085,.37),(.29,.06,.46)]],nu=16,nv=8)  # skid plate
SH=V((-.13,0,.86)); SL=V((-.2,0,.46)); d=SL-SH
c.cyl('dark',SH,SH+d*.5,.021); c.cyl('steel',SH+d*.4,SL,.008); c.cyl('gold',SH+V((.03,.05,-.03)),SH+V((-.03,.05,-.15)),.02)
c.tube('plasticB',[SH+d*(.12+.66*t/72)+V((.036*math.cos(t*.7),.036*math.sin(t*.7),0)) for t in range(73)],.0055,seg=6)
c.loft('plasticK',[(-.36,.68,.84,.05),(-.26,.6,.88,.075),(-.14,.62,.88,.08),(-.04,.7,.88,.065)],n=14)   # airbox
c.loft('plasticK',[(.4,.86,.93,.05),(.33,.78,1.0,.085),(.2,.72,1.035,.115),(.05,.72,1.0,.1),(-.08,.78,.95,.065)],n=22)  # tank
c.cyl('dark',(.24,0,1.02),(.245,0,1.055),.032,.029,20); c.tube('plasticK',[(.245,0,1.05),(.28,.01,1.1),(.36,.02,1.08)],.004,n=8,seg=6)
c.loft('seat',[(.27,1.0,1.03,.03),(.2,.965,1.045,.062),(0,.915,1.005,.085),(-.22,.895,.985,.1),(-.42,.91,.985,.085),(-.56,.935,.975,.05)],n=34,e=3)
c.sheet('gfxB',[[(-.06,.095,.9),(-.24,.112,.895),(-.46,.108,.915),(-.68,.075,.955)],[(-.07,.118,.8),(-.24,.135,.78),(-.42,.128,.82),(-.6,.09,.91)],[(-.1,.1,.7),(-.2,.125,.655),(-.32,.125,.7),(-.46,.1,.82)]],nu=18,nv=10)  # side panels
c.sheet('plasticA',[[(-.4,0,.955),(-.6,0,.985),(-.82,0,1.0),(-1.0,0,.985)],[(-.4,.075,.95),(-.6,.072,.978),(-.82,.065,.99),(-1.0,.045,.978)],[(-.4,.112,.9),(-.6,.1,.935),(-.82,.082,.965),(-.985,.055,.966)]],nu=20,nv=8)  # tail
c.sheet('plasticK',[[(-.42,0,.9),(-.56,0,.87),(-.72,0,.9)],[(-.42,.07,.88),(-.56,.06,.87),(-.72,.05,.9)]],nu=8,nv=4)
c.tube('dark',[(-.02,.055,.86),(-.3,.06,.87),(-.58,.05,.93)],.011,n=10); c.tube('dark',[(-.02,-.055,.86),(-.3,-.06,.87),(-.58,-.05,.93)],.011,n=10)

# shrouds: angular (Austrian/Swedish look) and rounded (Japanese look)
a=P('shroud_sharp',parent='chassis')
a.sheet('gfxA',[[(-.075,.098,.975),(.1,.122,1.012),(.28,.15,.998),(.425,.187,.968),(.475,.196,.945)],[(-.05,.106,.935),(.1,.14,.945),(.27,.176,.925),(.4,.204,.9),(.462,.207,.882)],[(.01,.112,.895),(.12,.146,.88),(.25,.176,.845),(.36,.2,.815),(.425,.202,.8)],[(.1,.12,.84),(.17,.146,.8),(.25,.168,.755),(.32,.184,.73),(.372,.188,.72)],[(.2,.13,.765),(.235,.146,.725),(.27,.158,.685),(.3,.168,.66),(.322,.172,.65)]],nu=30,nv=22,th=.0035)
a.sheet('plasticB',[[(.1,.129,.868),(.17,.153,.83),(.25,.176,.784),(.31,.19,.75)],[(.115,.128,.848),(.18,.152,.806),(.25,.172,.763),(.3,.183,.736)]],th=.003,nu=14,nv=4)
for y in(-1,1):
    for q in((-.035,.106,.955),(.4,.2,.93),(.285,.168,.70)): a.bolt((q[0],q[1]*y+.002*y,q[2]),(0,y,.1),.0075,'dark')
b_=P('shroud_round',parent='chassis')
b_.sheet('gfxA',[[(-.09,.098,.982),(.09,.12,1.018),(.27,.152,1.004),(.4,.186,.975),(.445,.196,.955)],[(-.085,.106,.94),(.09,.142,.955),(.27,.184,.938),(.41,.213,.905),(.468,.216,.88)],[(-.045,.112,.895),(.1,.146,.885),(.26,.186,.858),(.39,.212,.825),(.448,.214,.8)],[(.04,.115,.845),(.14,.144,.815),(.25,.174,.78),(.34,.194,.745),(.385,.198,.725)],[(.15,.122,.775),(.2,.14,.735),(.25,.156,.7),(.295,.17,.67),(.32,.176,.655)]],nu=30,nv=22,th=.0035)
b_.sheet('plasticK',[[(.33,.196,.885),(.385,.21,.868),(.435,.216,.85)],[(.325,.194,.835),(.37,.206,.815),(.41,.211,.8)]],th=.004,nu=8,nv=5)
b_.sheet('gfxB',[[(.0,.12,.872),(.1,.15,.845),(.2,.172,.81)],[(.05,.121,.848),(.12,.146,.815),(.2,.165,.78)]],th=.003,nu=10,nv=4)
for y in(-1,1):
    for q in((-.05,.106,.958),(.395,.21,.94),(.275,.166,.70)): b_.bolt((q[0],q[1]*y+.002*y,q[2]),(0,y,.1),.0075,'dark')

# ---- the small things that make it a machine ----
for y in(-1,1):
    c.hose('plasticK',[(.27,.09*y,.67),(.2,.075*y,.6),(.14,.05*y,.57)],.0125); c.cyl('alu',(.262,.088*y,.664),(.254,.086*y,.655),.0145,seg=14)
    for x in(-.02,-.24,-.42): c.bolt((x,.119*y,.885 if x>-.4 else .9),(0,y,.05),.0065,'dark')
    for i in range(6): a_=2*pi*i/6; c.bolt((.09+.057*math.cos(a_),.118,.42+.057*math.sin(a_)),(0,1,0),.0045)
    c.tube('seatK',[(.16,.062*y,1.008),(-.05,.088*y,.968),(-.25,.1*y,.945),(-.46,.08*y,.948)],.0035,n=20,seg=6)
for i in range(13): x=.1-.045*i; z=cr([V(q) for q in((1.043,0,0),(1.012,0,0),(.986,0,0),(.987,0,0),(.98,0,0))],min(.999,max(0,(.2-x)/.66)))[0]; c.tube('seatK',[(x,-.06,z-.012),(x-.012,0,z+.001),(x,.06,z-.012)],.0026,n=8,seg=5)
c.lathe('dark',[(.043,-.004),(.05,-.004),(.05,.004),(.043,.004)],(-.09,.075,.435),24)
c.sheet('plasticK',[[(-.175,.078,.5),(-.11,.088,.49),(-.05,.082,.46)],[(-.16,.08,.4),(-.1,.09,.39),(-.045,.084,.405)]],nu=8,nv=5,mirror=False)          # sprocket cover
c.box('alu',(.0,.075,.545),(.09,.03,.035),(0,.1,0),.012,3); c.hose('dark',[(-.02,.085,.56),(-.09,.1,.62),(-.1,.06,.72)],.0055)        # starter, cable
c.box('dark',(-.075,0,.6),(.09,.075,.075),(0,-.35,0),.016,3); c.cyl('alu',(-.03,0,.605),(-.13,0,.64),.034,.03,18); c.box('dark',(-.075,.05,.6),(.035,.03,.05),(0,-.35,0),.008)  # throttle body
c.hose('steel',[(-.08,-.115,.41),(-.13,-.12,.44),(-.2,-.118,.43)],.004); c.cyl('dark',(-.115,-.105,.47),(-.115,-.125,.47),.014,seg=16)  # rear brake master
c.cyl('plasticB',(-.13,-.1,.53),(-.12,-.1,.565),.013,seg=16)
c.box('dark',(-.035,-.112,.375),(.05,.018,.055),(0,.2,0),.01); c.bolt((-.1,-.122,.35),(0,-1,0),.007); c.bolt((-.17,.105,.43),(0,1,0),.013); c.bolt((-.17,-.105,.43),(0,-1,0),.013)
c.box('red',(-.985,0,.958),(.03,.075,.022),(0,-.2,0),.007,3); c.sheet('plasticK',[[(-.86,0,.965),(-.93,0,.86),(-.96,0,.79)],[(-.86,.05,.96),(-.93,.05,.86),(-.96,.045,.79)]],nu=8,nv=4,th=.004)     # tail light and plate holder
for y in(-.03,.03): c.tube('plasticA',[(-.62,y,.984),(-.82,y*.9,.999),(-.97,y*.6,.986)],.0035,n=12,seg=6)
c.tube('dark',[(-.1,.1,.35),(-.18,.125,.33),(-.4,.13,.41),(-.42,.128,.42)],.0085,n=10,seg=8)   # side stand, folded
c.sheet('carbon',[[(-.17,.012,.315),(.0,.01,.294),(.17,.012,.315),(.27,.012,.39)],[(-.17,.05,.317),(.0,.055,.297),(.17,.045,.32),(.265,.035,.395)]],nu=14,nv=4,th=.002)
# frames
HD=V((.44,0,.93)); f1=P('frame_steel',parent='chassis')
f1.cyl('frame',HD+V((.035,0,-.07)),HD+V((-.035,0,.07)),.033)
f1.tube('frame',[(.44,0,.86),(.37,0,.62),(.31,0,.46),(.25,0,.38)],.018,n=12); 
for y in (-1,1):
    f1.tube('frame',[(.43,.02*y,.95),(.2,.075*y,.86),(-.02,.085*y,.74),(-.15,.09*y,.56),(-.17,.09*y,.4),(-.1,.075*y,.32)],.016,n=22)
    f1.tube('frame',[(.3,.0*y,.44),(.22,.05*y,.335),(.05,.07*y,.32),(-.12,.075*y,.33)],.0135,n=14); f1.tube('frame',[(.41,.02*y,.84),(.24,.07*y,.84)],.012,n=4)
f2=P('frame_alu',parent='chassis'); f2.cyl('alu',HD+V((.035,0,-.07)),HD+V((-.035,0,.07)),.035)
f2.tube('alu',[(.45,0,.86),(.37,0,.62),(.31,0,.44),(.25,0,.35)],.024,n=12,seg=8)
for y in (-1,1):
    f2.tube('alu',[(.44,.03*y,.93),(.26,.095*y,.86),(.02,.105*y,.75),(-.13,.103*y,.58),(-.17,.1*y,.42),(-.13,.08*y,.33)],lambda t:.04-.006*math.sin(t*pi),n=24,seg=8,flat=.42)
    f2.tube('alu',[(.3,0,.42),(.2,.055*y,.33),(-.12,.075*y,.33)],.016,n=12,seg=8)

# exhausts on the right side (y<0)
e4=P('exhaust_4t',parent='chassis')
e4.box('alu',(.1,0,.665),(.15,.14,.09),(0,.18,0),.018,3); e4.box('dark',(.105,0,.72),(.13,.12,.035),(0,.18,0),.014,3)
e4.tube('exhaust',[(.17,-.02,.66),(.27,-.03,.62),(.3,-.06,.5),(.2,-.13,.46),(.05,-.135,.55),(-.1,-.13,.63),(-.3,-.13,.73)],.021,n=40,seg=12)
e4.tube('alu',[(-.28,-.135,.725),(-.34,-.14,.75),(-.62,-.13,.86),(-.68,-.128,.882)],lambda t:.03+.027*min(1,6*t,8*(1-t)+.4),n=20,seg=14); e4.cyl('carbon',(-.625,-.13,.862),(-.7,-.126,.892),.0585,.04,28,.008); e4.cyl('dark',(-.69,-.127,.888),(-.725,-.126,.902),.022,seg=18); [e4.tube('steel',[V((x,-.137,z))+V((.02*math.sin(t)*0,.0575*math.cos(t),.0575*math.sin(t))) for t in [2*pi*k/22 for k in range(22)]],.0035,seg=5,closed=True) for x,z in((-.4,.772),(-.59,.848))]; e4.box('dark',(-.47,-.09,.83),(.035,.03,.06),(0,.4,0),.006); [e4.bolt((-.635+.0,-.13+.052*math.cos(t),.866+.05*math.sin(t)),(-1,0,.4),.004) for t in (0,1.05,2.1,3.14,4.2,5.25)]; e4.lathe('steel',[(.03,-.004),(.026,-.004),(.026,.004),(.03,.004)],(.175,-.02,.655),20)
e4.sheet('carbon',[[(.08,-.155,.555),(-.02,-.163,.62),(-.13,-.158,.675)],[(.07,-.163,.535),(-.03,-.172,.595),(-.14,-.167,.65)],[(.06,-.155,.51),(-.04,-.163,.57),(-.15,-.158,.625)]],nu=10,nv=6,mirror=False,th=.003); e4.box('alu',(.105,0,.742),(.1,.09,.012),(0,.18,0),.004); [e4.bolt((.105+x,y,.745-.18*x),(0.18,0,1),.0055) for x in(-.045,.045) for y in(-.048,.048)]
e2=P('exhaust_2t',parent='chassis')
e2.box('alu',(.092,0,.64),(.12,.12,.05),(0,.18,0),.016,3); e2.cyl('steel',(.1,0,.66),(.107,0,.7),.012,seg=6); e2.tube('plasticK',[(.107,0,.7),(.12,.02,.74),(.1,.05,.78)],.006,n=6,seg=6)
e2.tube('exhaust',[(.14,0,.6),(.24,-.01,.6),(.35,-.05,.55),(.33,-.1,.38),(.2,-.13,.36),(.08,-.15,.5),(-.08,-.13,.6),(-.28,-.13,.71)],lambda t:.02+.036*math.exp(-((t-.42)/.17)**2),n=46,seg=14)
e2.tube('alu',[(-.27,-.135,.705),(-.33,-.14,.74),(-.52,-.135,.82),(-.56,-.134,.836)],lambda t:.025+.018*min(1,6*t,8*(1-t)+.4),n=16,seg=14); e2.cyl('dark',(-.56,-.134,.836),(-.6,-.133,.852),.014)

# ---- steering: clamps, fork uppers, bars, front fender, plate/headlight; slides: fork lowers ----
AX=(FA+V((-.035,0,0))-HD).normalized(); st=P('steer',HD)
UPt=HD-AX*.12; 
def onfork(t,y): return HD+V((.035,0,0))+AX*t+V((0,y,0))
for y in (-.1,.1):
    st.cyl('gold',onfork(-.16,y),onfork(.32,y),.0265); st.cyl('dark',onfork(-.165,y),onfork(-.155,y),.024)
for t in (-.1,.1): st.box('dark',HD+V((.018,0,0))+AX*t,(.085,.27,.034),(0,math.atan2(-AX.x,AX.z)+pi,0),.012,3)
BR=HD+V((.0,0,.0))-AX*.18
st.tube('steel',[BR+V((-.07,.4,.075)),BR+V((-.04,.24,.06)),BR+V((.0,.12,.0)),BR+V((0,0,0)),BR+V((.0,-.12,.0)),BR+V((-.04,-.24,.06)),BR+V((-.07,-.4,.075))],.0135,n=40)
st.box('plasticB',BR+V((0,0,.012)),(.06,.2,.045),(0,.2,0),.018,3)
for y in (-1,1):
    st.cyl('rubber',BR+V((-.049,.285*y,.0645)),BR+V((-.071,.405*y,.0755)),.0175); st.box('dark',BR+V((-.03,.24*y,.06)),(.04,.035,.03))
    st.tube('alu',[BR+V((-.025,.235*y,.055)),BR+V((.012,.29*y,.05)),BR+V((-.0,.41*y,.06))],.0055,n=8,seg=8)
    st.box('dark',BR+V((0,.045*y,-.02)),(.035,.03,.05))
    st.sheet('plasticA',[[BR+V((.015,.23*y,.09)),BR+V((.045,.33*y,.1)),BR+V((.0,.43*y,.1))],[BR+V((.03,.22*y,.04)),BR+V((.065,.33*y,.045)),BR+V((.012,.435*y,.05))],[BR+V((.015,.23*y,-.0)),BR+V((.045,.33*y,.0)),BR+V((.0,.42*y,.01))]],nu=10,nv=6,mirror=False)
for y in(-1,1):
    st.cyl('dark',BR+V((-.045,.262*y,.062)),BR+V((-.05,.288*y,.064)),.0245,seg=20); st.box('dark',BR+V((-.005,.2*y,.075)),(.045,.05,.026),(0,.2,-.2*y),.007,3); st.bolt(BR+V((.0,.2*y,.09)),(0,0,1),.004)
    st.cyl('dark',BR+V((-.074,.405*y,.0765)),BR+V((-.077,.421*y,.078)),.019,seg=18)
    for t in(-.1,.1): st.bolt(HD+V((.066,.1*y,0))+AX*t,(1,0,.2),.006); st.bolt(HD+V((.06,.128*y,0))+AX*t,(.3,y,0),.005)
    for k in range(5): st.lathe('rubber',[(.0168,-.0012),(.0192,0),(.0168,.0012)],BR+V((-.052-.0045*k,(.3+.022*k)*y,.0655+.0022*k)),14)
    st.sheet('plasticK',[[(.5,.03*y,.832),(.56,.034*y,.84),(.62,.034*y,.842)],[(.505,.045*y,.829),(.56,.05*y,.836),(.61,.05*y,.838)]],nu=6,nv=3,th=.0035,mirror=False)
    st.tube('plasticA',[(.56,.022*y,.834),(.8,.028*y,.827),(1.06,.013*y,.748)],.0032,n=14,seg=6)
st.box('red',BR+V((-.045,-.17,.07)),(.018,.014,.012),(0,0,0),.003); st.hose('plasticK',[BR+V((.0,-.2,.07)),BR+V((.08,-.1,-.02)),HD+V((.0,-.05,-.1))],.0045)
st.cyl('dark',HD-AX*.115,HD-AX*.135,.021,seg=6)
F0=onfork(.17,0)
st.sheet('plasticA',[[(.4,0,.79),(.62,0,.835),(.86,0,.815),(1.1,0,.735)],[(.41,.055,.785),(.62,.07,.828),(.86,.062,.808),(1.09,.03,.735)],[(.43,.07,.76),(.62,.1,.79),(.86,.085,.775),(1.06,.045,.725)]],nu=24,nv=8)
st.tube('plasticK',[BR+V((.02,.23,.05)),BR+V((.12,.13,-.05)),onfork(.12,.128),onfork(.3,.13)],.0045,n=14,seg=6)
pl=P('plate_mx',HD,'steer'); q=HD+V((.115,0,.03))
pl.sheet('plasticB',[[q+V((-.05,0,.15)),q+V((-.0,0,.02)),q+V((.055,0,-.12))],[q+V((-.057,.07,.145)),q+V((-.012,.075,.02)),q+V((.045,.055,-.12))],[q+V((-.09,.115,.12)),q+V((-.05,.118,.01)),q+V((.0,.085,-.11))]],nu=12,nv=8)
hl=P('light_enduro',HD,'steer')
hl.sheet('plasticA',[[q+V((-.05,0,.14)),q+V((.03,0,.03)),q+V((.075,0,-.12))],[q+V((-.057,.07,.135)),q+V((.015,.08,.03)),q+V((.06,.055,-.12))],[q+V((-.09,.115,.11)),q+V((-.05,.128,.01)),q+V((.0,.085,-.115))]],nu=12,nv=8)
hl.box('dark',q+V((.026,0,-.03)),(.055,.128,.1),(0,-.37,0),.026,4); hl.box('lens',q+V((.049,0,-.037)),(.018,.108,.08),(0,-.37,0),.02,4); hl.box('dark',q+V((.0585,0,-.0405)),(.004,.108,.006),(0,-.37,0),.001); hl.tube('plasticB',[q+V((.0,-.066,.095)),q+V((.008,0,.1)),q+V((.0,.066,.095))],.004,n=8); hl.box('dark',HD+V((.055,0,.135)),(.04,.075,.05),(0,-.5,0),.01,3)
sl=P('slide',HD,'steer')
for y in (-1,1):
    sl.cyl('steel',onfork(.06,.1*y),onfork(.45,.1*y),.0235); g=onfork(.63,.1*y); sl.cyl('dark',onfork(.42,.1*y),onfork(.62,.1*y),.027,.026); sl.box('alu',FA+V((-.01,.1*y,.03)),(.055,.04,.09),(0,-.4,0),.014,3)
    sl.sheet('plasticB' ,[[onfork(.32,.125*y)+V((.02,0,0)),onfork(.45,.13*y)+V((.02,0,0)),onfork(.62,.128*y)+V((.02,0,0))],[onfork(.32,.13*y)+V((.045,-.03*y,.02)),onfork(.45,.133*y)+V((.045,-.03*y,.02)),onfork(.62,.13*y)+V((.045,-.03*y,.02))]],nu=8,nv=5,mirror=False)
sl.hose('plasticK',[onfork(.3,.128),onfork(.45,.142)+V((-.02,0,0)),FA+V((-.1,.1,.1)),FA+V((-.095,.09,.075))],.004); sl.box('gold',FA+V((-.1,.098,.05)),(.05,.012,.05),(0,.4,0),.006); [sl.bolt(FA+V((-.1+x,.104,.05)),(0,1,0),.005) for x in(-.015,.015)]; sl.bolt(FA+V((0,-.125,0)),(0,-1,0),.013); sl.bolt(FA+V((0,.125,0)),(0,1,0),.013)
sl.cyl('steel',FA+V((0,-.125,0)),FA+V((0,.125,0)),.011); sl.box('dark',FA+V((-.095,.075,.05)),(.07,.045,.085),(0,.4,0),.012)

# ---- to objects, with ambient shade baked per vertex ----
objs={}
for p in parts:
    me=bpy.data.meshes.new(p.name); p.bm.to_mesh(me); p.bm.free()
    for m in p.m: me.materials.append(mat(m))
    o=bpy.data.objects.new(p.name,me); bpy.context.collection.objects.link(o); objs[p.name]=o
import random; random.seed(3)
dirs=[]
for i in range(40): z=1-2*(i+.5)/40; r=math.sqrt(1-z*z); dirs.append(V((r*math.cos(i*2.4),r*math.sin(i*2.4),z)))
bike={'chassis','shroud_sharp','frame_steel','exhaust_4t','swing','wheelR','wheelF','steer','slide'}
vv=[];ff=[]
for n in bike:
    k=len(vv); vv+=[v.co.copy() for v in objs[n].data.vertices]; ff+=[[k+i for i in f.vertices] for f in objs[n].data.polygons]
tree=BVHTree.FromPolygons(vv,ff)
for p in parts:
    me=objs[p.name].data; own=BVHTree.FromPolygons([v.co.copy() for v in me.vertices],[list(f.vertices) for f in me.polygons]) if False else tree
    at=me.color_attributes.new('Color','FLOAT_COLOR','POINT')
    for v in me.vertices:
        n=v.normal; hit=tot=0
        for d_ in dirs:
            w=d_.dot(n)
            if w>.15: tot+=w; hit+=w*(own.ray_cast(v.co+n*.004,d_,.22)[0] is not None)
        a_=1-.78*hit/max(tot,.01); at.data[v.index].color=(a_,a_,a_,1)
    me.transform(Matrix.Translation(-p.o)); o=objs[p.name]; o.location=p.o
    me.set_sharp_from_angle(angle=.75)
for p in parts:
    if p.parent: o=objs[p.name]; o.parent=objs[p.parent]; o.location=p.o-objs[p.parent].location
bpy.ops.wm.save_as_mainfile(filepath=HERE+'/bike.blend',compress=True)
bpy.ops.export_scene.gltf(filepath=HERE+'/../models/bike.glb',export_format='GLB',export_yup=True,export_apply=False,export_vertex_color='ACTIVE',export_texcoords=False)
print('tris',sum(sum(len(f.vertices)-2 for f in o.data.polygons) for o in objs.values()),{n:len(o.data.polygons) for n,o in objs.items()},os.path.getsize(HERE+'/../models/bike.glb')//1024,'KB')
import base64
raw=open(HERE+'/../models/bike.glb','rb').read(); open(HERE+'/../models/bike.js','w').write('// made by blender/build_bike.py from bike.glb, so that the model loads anywhere a script does\nexport default "'+base64.b64encode(raw).decode()+'";\n')
