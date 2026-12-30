"""Sculpts the rider as distance fields and packs him for the game: python build_rider.py   (numpy, scikit-image, fast-simplification)
Reads rig.json (joint frames of the neutral riding pose, written from machine.js) and writes ../models/rider.js.
Axes are the game's: x forward, y up, z to the rider's right. Clothes are modelled in the riding pose and skinned to the joints."""
import numpy as np, json, os, base64, sys
from skimage.measure import marching_cubes
import fast_simplification as fs
from concurrent.futures import ProcessPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__)); RIG={k:np.array(v,float).reshape(4,4).T for k,v in json.load(open(HERE+'/rig.json')).items()}
A=lambda *a:np.array(a,float); L=lambda p:np.sqrt((p*p).sum(-1)); cl=lambda x,a=0,b=1:np.clip(x,a,b); mix=lambda a,b,t:a+(b-a)*t
def ss(a,b,x): t=cl((x-a)/(b-a)); return t*t*(3-2*t)
def loc(p,n): m=RIG[n]; return (p-m[:3,3])@m[:3,:3]
def J(n,*q): m=RIG[n]; return m[:3,:3]@A(*q)+m[:3,3]
def smin(a,b,k): h=cl(.5+.5*(b-a)/k); return mix(b,a,h)-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def cone(p,a,b,ra,rb,sq=(1,1,1)): p,a,b=p/A(*sq),a/A(*sq),b/A(*sq); d=b-a; t=cl(((p-a)@d)/(d@d)); return (L(p-a-t[...,None]*d)-mix(ra,rb,t))*min(sq)
def ell(p,c,r): q=p-A(*c); r=A(*r); k0=L(q/r); return k0*(k0-1)/np.maximum(L(q/r/r),1e-6)
def box(p,c,h,r): q=np.abs(p-A(*c))-A(*h)+r; return L(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def H(i): n=(i[...,0]*374761393+i[...,1]*668265263+i[...,2]*1274126177)&0xffffffff; n=((n^(n>>13))*1274126177)&0xffffffff; return ((n^(n>>16))&0xffff)/65535.
def noise(p):
    i=np.floor(p).astype(np.int64); f=p-i; f=f*f*(3-2*f); r=0
    for x in(0,1):
        for y in(0,1):
            for z in(0,1): r=r+H(i+np.array([x,y,z]))*(f[...,0] if x else 1-f[...,0])*(f[...,1] if y else 1-f[...,1])*(f[...,2] if z else 1-f[...,2])
    return r*2-1
def fold(x): s=np.sin(x); return np.sign(s)*0+1-np.abs(s)**.7*1.6   # sharp ridges, soft valleys

# ---- body under the clothes ----
def spine(q): q=q.copy(); q[...,0]+=.04*np.sin(np.pi*cl(q[...,1]/.52)); return q
def torso(p):
    q=spine(loc(p,'torso')); d=ell(q,(.005,.0,0),(.112,.13,.158)); d=smin(d,ell(q,(.018,.15,0),(.1,.15,.142)),.07); d=smin(d,ell(q,(.012,.32,0),(.122,.17,.172)),.07)
    a=np.abs(q); qq=np.stack([q[...,0],q[...,1],a[...,2]],-1); d=smin(d,cone(qq,A(-.005,.44,0),A(.0,.43,.16),.082,.068),.05); d=smin(d,cone(qq,A(-.012,.56,0),A(-.01,.455,.13),.052,.05),.05)
    d=smin(d,ell(qq,(.085,.36,.075),(.05,.07,.075)),.04); return smin(d,ell(qq,(-.075,.3,.1),(.045,.12,.075)),.05)
def arm(p,s):
    a,b,w=J('armU'+s,0,0,0),J('armL'+s,0,0,0),J('armL'+s,0,-.29,0); d=ell(loc(p,'armU'+s),(.0,-.035,0),(.068,.09,.066)); d=smin(d,cone(p,a,b,.058,.047),.03); m=loc(p,'armL'+s); d=smin(d,cone(p,b,w,.047,.034),.018); return smin(d,ell(m,(.0,-.085,0),(.05,.1,.046)),.03)
def leg(p,s):
    a,b,w=J('legU'+s,0,0,0),J('legL'+s,0,0,0),J('legL'+s,0,-.4,0); d=cone(p,a,b,.094,.066); d=smin(d,ell(loc(p,'legU'+s),(.018,-.17,0),(.088,.19,.08)),.05); d=smin(d,cone(p,b,w,.064,.048),.025); k=loc(p,'legL'+s)
    return smin(d,box(k,(.03,-.005,0),(.045,.085,.05),.035),.03)      # knee guard under the cloth
def torsoL(p): return loc(p,'torso')
def jersey(p):
    q=torsoL(p); n1=noise(p*9); n2=noise(p*23+5); sp=spine(q); th=np.arctan2(sp[...,2],sp[...,0]); d=torso(p)-.009; w=np.zeros(len(p))
    w+=.0065*np.exp(-((q[...,1]-.075)/.085)**2)*fold(q[...,1]*70+n1*2.6+1.1*np.sin(th*2+1)); w+=.0035*np.exp(-((q[...,1]-.33)/.13)**2)*ss(.02,-.06,q[...,0])*fold((q[...,1]*.8+np.abs(q[...,2])*1.1)*38+n1*2.4)
    d=d-w-.0025*n1
    for s in('','R'):
        u,l=loc(p,'armU'+s),loc(p,'armL'+s); e=np.where(l[...,1]<0,-l[...,1],np.maximum(.29+u[...,1],0)); ang=np.arctan2(l[...,2],l[...,0]); f=.0048*np.exp(-(e/.08)**2)*fold(l[...,1]*62+1.8*np.sin(ang)+n1*4)+.003*np.exp(-((l[...,1]+.22)/.05)**2)*fold(l[...,1]*110+n1*2)+.0032*np.exp(-((u[...,1]+.05)/.07)**2)*fold(u[...,1]*62+u[...,2]*30+n1*2)
        a=arm(p,s)-.0095-f-.0022*n2; a=smax(a,-(l[...,1]+.262),.004); d=smin(d,a,.032)
    d=smax(d,-(q[...,1]-.03-.01*np.sin(th*3+1)-.006*n1),.004); col=q[...,1]-.542-.05*ss(.05,-.08,q[...,0]); d=smax(d,col,.006); return d
def collar(p): q=torsoL(p); return np.abs(np.hypot((q[...,1]-.535-.35*(-q[...,0]))/1.,np.hypot(q[...,0]+.012,q[...,2])-.066))-.0125
def pants(p):
    q=torsoL(p); n1=noise(p*8+3); n2=noise(p*21); d=smax(torso(p),q[...,1]-.13,.01)
    for s in('','R'):
        z=1 if s=='' else -1; d=smin(d,ell(q,(-.032,-.045,RIG['legU'+s][2,3]*.62),(.098,.11,.098)),.075)
        u,l=loc(p,'legU'+s),loc(p,'legL'+s); e=np.where(l[...,1]<0,-l[...,1],np.maximum(.42+u[...,1],0)); an=np.arctan2(u[...,2],u[...,0]); back=ss(.05,-.03,l[...,0]); front=ss(-.03,.05,u[...,0])
        f=.0062*back*np.exp(-(e/.085)**2)*fold(l[...,1]*72+n1*2.2)+.0055*front*np.exp(-((u[...,1]+.035)/.075)**2)*fold(u[...,1]*66+u[...,2]*22+n1*2.4)+.003*np.exp(-((u[...,1]+.22)/.1)**2)*fold(u[...,1]*40+an+n1*3)+.006*np.exp(-((l[...,1]+.105)/.035)**2)*fold(l[...,1]*95+n1*2)
        g=leg(p,s)-.009-f-.0025*n2; g=smax(g,-(l[...,1]+.17),.004); d=smin(d,g,.03)
    return d-.002*n1
def belt(p): q=torsoL(p); d=np.abs(torso(p)-.012)-.005; return smax(d,np.abs(q[...,1]-.045)-.02,.003)

# ---- helmet, in the head joint's frame ----
def shell(p):
    d=ell(p,(-.008,.128,0),(.152,.142,.124)); d=smin(d,ell(p,(-.075,.06,0),(.075,.085,.098)),.05); a=np.abs(p[...,2]); x=p.copy(); x[...,2]=a
    bar=smin(cone(x,A(-.03,.03,.105),A(.12,.012,.062),.04,.036,(1,1.2,.72)),cone(x,A(.12,.012,.062),A(.17,.006,0),.034,.031,(.8,1.25,1)),.03); d=smin(d,bar,.035)
    ridge=np.exp(-((a-.045)/.009)**2)*ss(.14,.2,p[...,1])*.005; return d-ridge
def helmet(p):
    d=shell(p); a=np.abs(p[...,2]); inn=ell(p,(.0,.105,0),(.132,.135,.104)); d=smax(d,-inn,.004); d=smax(d,-(p[...,1]+.045+.12*ss(.0,-.12,p[...,0])*0-.25*cl(p[...,0]-.02,0,.1)*0),.008)
    port=box(p,(.14,.122,0),(.115,.047,.112),.028); d=smax(d,-port,.007)
    x=np.stack([p[...,0],p[...,1],a],-1); d=smax(d,-box(x,(.185,.004,0),(.04,.014,.026),.01),.004); d=smax(d,-box(x,(.135,.012,.085),(.03,.011,.03),.009),.004); d=smax(d,-cone(x,A(.03,.262,.03),A(.075,.246,.034),.008,.006),.004); return smax(d,-cone(x,A(-.13,.2,.045),A(-.15,.14,.05),.011,.009),.005)
def peak(p):
    x=p[...,0]; a=np.abs(p[...,2]); y=.263+.20*(x-.02)-1.05*cl(x-.12,0,1)**2-2.6*a*a-.0022*np.cos(a*110)*ss(.05,.12,x)*ss(.1,.05,a); d=np.abs(p[...,1]-y)*.8-.0032; w=.098-.10*cl(x-.05,0,1)-.55*cl(x-.2,0,1); return smax(smax(d,a-w,.004),np.abs(x-.135)-.145+1.5*a*a,.004)
def goggles(p): d=box(p,(.105,.122,0),(.05,.054,.101),.036); d=smax(d,-box(p,(.15,.124,0),(.06,.036,.084),.026),.005); return smax(d,ell(p,(.0,.12,0),(.158,.2,.132)),.006)
def lens(p): return smax(np.abs(ell(p,(.0,.12,0),(.146,.19,.124)))-.0025,box(p,(.13,.124,0),(.07,.038,.09),.026),.003)
def strap(p): d=np.abs(shell(p)-.002)-.0022; return smax(smax(d,np.abs(p[...,1]-.126+.03*p[...,0])-.019,.003),p[...,0]-.055,.003)
def face(p): return smin(ell(p,(-.0,.1,0),(.118,.128,.098)),cone(p,A(-.045,.06,0),A(-.075,-.045,0),.058,.052),.03)

# ---- gloved fist round the bar: origin on the grip, bar along z, right hand ----
def hand(p):
    d=ell(p,(-.045,.026,0),(.044,.021,.046)); d=smin(d,box(p,(-.03,.028,0),(.032,.014,.043),.013),.012); f=9.
    for i,(z,s) in enumerate(((-.034,.95),(-.0115,1.03),(.0115,1),(.032,.86))):
        a,b,c,e=A(-.012,.036,z),A(.027,.024,z*.98),A(.031,-.013,z*.96),A(.006,-.028,z*.95); r=.0118*s; g=smin(smin(cone(p,a,b,r*1.08,r),cone(p,b,c,r,r*.95),.004),cone(p,c,e,r*.95,r*.85),.004); f=np.minimum(f,g)
        f=np.minimum(f,ell(p,(-.002,.0455,z),(.013,.007,.009)))   # knuckle pads
    d=smin(d,f,.006); t=smin(cone(p,A(-.05,.012,-.036),A(-.02,-.018,-.044),.0165,.0135),cone(p,A(-.02,-.018,-.044),A(.012,-.029,-.034),.0135,.0105),.006); d=smin(d,t,.01); w=A(-.062,.04,0); d=smin(d,cone(p,A(-.05,.028,0),A(-.115,.078,.012),.027,.033),.02); return d-.0012*noise(p*70)
def cuff(p): return smax(cone(p,A(-.05,.028,0),A(-.115,.078,.012),.0305,.0365),-((p-A(-.082,.052,.005))@A(-.78,.6,.14))-.0,.003)

# ---- boot: shaft on the shin joint, foot on the ankle joint ----
def shaft(p):
    d=cone(p,A(-.006,-.15,0),A(-.004,-.4,0),.067,.05,(1.08,1,1)); d=smin(d,ell(p,(-.028,-.2,0),(.058,.1,.056)),.04); d=smax(d,p[...,1]+.115+.25*cl(-p[...,0],0,.1),.006); d=d+.0022*np.exp(-((p[...,1]+.355)/.02)**2)*(1+np.cos(p[...,1]*430)); return smax(d,-(p[...,1]+.42),.004)
def shin(p): d=cone(p,A(.0,-.13,0),A(.004,-.36,0),.0735,.0555,(1.1,1,1)); d=smax(d,-(p[...,0]-.012-.035*np.abs(np.sin((p[...,1]+.1)*17))),.004); d=smax(d,np.abs(p[...,1]+.235)-.125,.012); return d+.0025*ss(.012,.0,np.abs(np.abs(p[...,2])-.018))
def buckles(p):
    d=np.full(len(p),9.)
    for y in(-.165,-.235,-.305,-.37): r=.071-(-y-.15)*.075; s=np.abs(np.hypot((p[...,0]+.002)/1.08,p[...,2])-r-.004)-.0028; d=np.minimum(d,smax(smax(s,np.abs(p[...,1]-y-.12*p[...,0])-.0095,.002),-p[...,2]-.0,.002)); d=np.minimum(d,box(p,(.03,y+.003,r*.93),(.019,.0125,.007),.003))
    return d
def foot(p):  # ankle at the origin, sole at y=-.088
    d=smin(ell(p,(-.022,-.032,0),(.055,.06,.043)),cone(p,A(.02,-.03,0),A(.135,-.055,.0),.046,.034,(1,.92,1.08)),.04); d=smin(d,cone(p,A(-.0,.05,0),A(-.005,-.02,0),.054,.05),.03); d=smax(d,-(p[...,1]+.08),.008); d=d+.002*np.exp(-((p[...,0]-.055)/.02)**2)*(1+np.cos(p[...,0]*420))*ss(-.05,-.02,p[...,1]); return smax(d,p[...,1]-.045,.005)
def toecap(p): d=cone(p,A(.02,-.032,0),A(.137,-.056,.0),.0485,.0372,(1,.92,1.08)); d=smax(d,-(p[...,0]-.095-.5*cl(p[...,1]+.05,0,1)),.004); d=np.minimum(d,smax(ell(p,(-.025,-.04,0),(.059,.055,.047)),p[...,0]+.032,.004)); return smax(d,-(p[...,1]+.082),.004)
def sole(p):
    x=p[...,0]; w=.041+.008*np.sin(cl((x+.075)/.25)*4.6-1.2); d=smax(np.abs(p[...,2]-.004*np.sin(x*18))-w,np.abs(p[...,1]+.084)-.0095,.004); d=smax(d,np.abs(x-.049)-.128,.02); return smax(d,-smax(np.abs(np.sin(x*150))*.006-.0025,p[...,1]+.0885,.002),.002)

PARTS=[ # name, joint (None = skinned), material, field, bounds lo, hi, cell, triangles, mirrored copy
 ('jersey',None,'jersey',jersey,(-.5,.98,-.56),(.42,1.68,.56),.0065,12500), ('pants',None,'pants',pants,(-.62,.6,-.42),(.16,1.42,.42),.0065,11000), ('collar',None,'gearB',collar,(-.1,1.42,-.12),(.22,1.68,.12),.005,700), ('belt',None,'gearB',belt,(-.5,1.1,-.22),(-.05,1.45,.22),.005,900),
 ('helmet','head','helmet',helmet,(-.2,-.09,-.15),(.23,.3,.15),.0042,7500), ('peak','head','peak',peak,(-.03,.18,-.12),(.3,.32,.12),.0034,1700), ('goggles','head','goggleK',goggles,(.0,.05,-.13),(.19,.2,.13),.0038,1300), ('lens','head','goggle',lens,(.02,.06,-.13),(.17,.19,.13),.0034,700), ('strap','head','strap',strap,(-.19,.08,-.15),(.08,.17,.15),.0034,1300), ('face','head','gearB',face,(-.14,-.17,-.12),(.13,.25,.12),.007,900),
 ('hand','hand','glove',hand,(-.12,-.05,-.075),(.055,.095,.075),.0032,3000), ('cuff','hand','gearA',cuff,(-.17,.0,-.06),(-.04,.13,.07),.004,400),
 ('shaft','legL','boot',shaft,(-.12,-.44,-.09),(.1,-.08,.09),.0045,1700), ('shin','legL','bootA',shin,(-.03,-.38,-.1),(.11,-.09,.1),.0042,1100), ('buckles','legL','plasticK',buckles,(-.1,-.4,-.02),(.1,-.13,.1),.0034,1500), ('foot','foot','boot',foot,(-.1,-.1,-.08),(.2,.06,.08),.0042,1700), ('toecap','foot','bootA',toecap,(-.1,-.1,-.08),(.2,.03,.08),.004,900), ('sole','foot','rubber',sole,(-.1,-.1,-.07),(.2,-.06,.07),.004,900)]
def grad(f,p,e): return np.stack([f(p+A(*[e if i==j else 0 for j in range(3)]))-f(p-A(*[e if i==j else 0 for j in range(3)])) for i in range(3)],-1)
BONES=['torso','armU','armL','armUR','armLR','legU','legL','legUR','legLR']
def skin(p,pants_):
    R=dict(torso=.15,armU=.06,armL=.05,legU=.1,legL=.065); E=dict(torso=(0,.5,0),armU=(0,-.29,0),armL=(0,-.29,0),legU=(0,-.42,0),legL=(0,-.4,0)); W=np.zeros((len(p),9))
    for i,b in enumerate(BONES):
        k=b.rstrip('R') if b!='R' else b; o=J(b,0,0,0)
        if k!='torso' and ((k[:3]=='leg')!=pants_ or 0): continue
        d=cone(p,o,J(b,*E[k]),0,0)/R[k]; w=np.maximum(d,.15)**-(7. if k!='torso' else 7.)
        if k!='torso': w=w*ss(-.02,.05,p[:,2]*np.sign(o[2]))
        W[:,i]=w
    W/=W.sum(1,keepdims=True); I=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,I,1); w/=w.sum(1,keepdims=True); return I,w
def build(a):
    name,joint,m,f,lo,hi,h,tris=a; lo,hi=A(*lo),A(*hi); n=np.ceil((hi-lo)/h).astype(int)+1; g=np.stack(np.meshgrid(*[lo[i]+np.arange(n[i])*h for i in range(3)],indexing='ij'),-1).reshape(-1,3); v=np.concatenate([f(c) for c in np.array_split(g,max(1,len(g)//400000))]).reshape(n); v=np.pad(v,1,constant_values=.02)
    P,F,_,_=marching_cubes(v,0,spacing=(h,)*3); P=P+lo-h
    if len(F)>tris: P,F=fs.simplify(P.astype('f4'),F.astype('u4'),1-tris/len(F),agg=4); P=P.astype(float)
    G=grad(f,P,h*.35); N=G/np.maximum(L(G),1e-9)[:,None]; q=P[F]; fn=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); 
    if (np.einsum('ij,ij->i',fn,N[F].mean(1))).mean()<0: F=F[:,::-1]
    occ=0
    for e,k in((.012,.35),(.035,.35),(.07,.3)): occ=occ+k*cl(f(P+N*e)/e)
    ao=mix(.42,1,cl(occ/.95)); S=skin(P,name in('pants','belt')) if joint is None else None; return name,joint,m,P,N,ao,F,S
if __name__=='__main__':
    out=bytearray(); idx=[]
    def put(x):
        while len(out)%4: out.append(0)
        o=len(out); out.extend(x.tobytes()); return o
    with ProcessPoolExecutor(4) as ex: res=list(ex.map(build,PARTS))
    for name,joint,m,P,N,ao,F,S in res:
        s=np.abs(P).max()/32767; e=dict(name=name,joint=joint,mat=m,n=len(P),i=F.size,s=s,p=put(np.round(P/s).astype('<i2')),N=put(np.round(N*127).astype('i1')),a=put(np.round(ao*255).astype('u1')),I=put(F.astype('<u2')))
        if S: e['b']=put(S[0].astype('u1')); w=np.round(S[1]*255).astype(int); w[:,0]+=255-w.sum(1); e['w']=put(w.astype('u1'))
        idx.append(e); print(name,len(P),len(F))
    open(HERE+'/../models/rider.js','w').write('// made by blender/build_rider.py\nexport const bones='+json.dumps(BONES)+';\nexport const rig='+json.dumps(json.load(open(HERE+'/rig.json')),separators=(',',':'))+';\nexport const parts='+json.dumps(idx,separators=(',',':'))+';\nexport const data="'+base64.b64encode(out).decode()+'";\n'); print('tris',sum(len(r[6]) for r in res),len(out)//1024,'KB')
