# Photographed leaves (Poly Haven, CC0) laid into fronds and sprays: colour + alpha + normals. Run: python -I flora_bake.py <downloads> <out>
import sys,math,random,numpy as np
from PIL import Image
from scipy import ndimage as nd
D,O=sys.argv[1:3]; random.seed(7)
def load(m):
    a=np.asarray(Image.open(f'{D}/lf/{m}_diff_1k.png').convert('RGB'),float)/255; n=Image.open(f'{D}/lf/{m}_nor_gl_1k.png'); n=np.asarray(n,float); n=n[...,:3]/(65535 if n.max()>300 else 255)*2-1
    k=np.asarray(Image.open(f'{D}/lf/{m}_alpha_1k.png'),float); k=k/(65535 if k.max()>300 else 255); k=k[...,0] if k.ndim>2 else k; return np.dstack([a,k,n])
def cut(S,x0,y0,x1,y1,deg=0,big=1):
    k=1024/420; c=S[int(y0*k):int(y1*k),int(x0*k):int(x1*k)].copy(); m=nd.binary_opening(c[...,3]>.5,iterations=4*big); l,n=nd.label(m); 
    if n: s=nd.sum(m,l,range(1,n+1)); m=l==1+int(np.argmax(s))
    m=nd.binary_dilation(m,iterations=2)&(c[...,3]>.4); c[...,3]=nd.gaussian_filter(m.astype(float),.7)*(nd.binary_dilation(m)); 
    if deg: c=turn(c,deg)
    ys,xs=np.where(c[...,3]>.3); c=c[ys.min():ys.max()+1,xs.min():xs.max()+1]
    i=nd.distance_transform_edt(c[...,3]<.6,return_distances=False,return_indices=True); c[...,:3]=c[...,:3][i[0],i[1]]; return c
def turn(c,deg):
    r=nd.rotate(c,deg,reshape=True,order=1); a=math.radians(deg); x,y=r[...,4].copy(),r[...,5].copy(); r[...,4]=x*math.cos(a)-y*math.sin(a); r[...,5]=x*math.sin(a)+y*math.cos(a); return r
def size(c,w,h):
    w,h=max(2,int(w)),max(2,int(h)); return np.clip(np.dstack([np.asarray(Image.fromarray(c[...,i].astype('f')).resize((w,h),Image.LANCZOS if i<4 else Image.BILINEAR)) for i in range(7)]),-1,1)
class Cv:
    def __init__(s,w,h): s.w,s.h=w,h; s.c=np.zeros((h,w,3)); s.a=np.zeros((h,w)); s.n=np.zeros((h,w,3)); s.n[...,2]=1
    # c: leaf with its stalk at bottom centre; put stalk at (x,y), pointing deg clockwise from up; tilt nx,ny; k light; sh shadow on what is below
    def leaf(s,c,x,y,deg,tint,tilt=(0,0),sh=.45):
        h,w=c.shape[:2]; p=np.zeros((2*h,2*h if h>w else 2*w,7)); W=p.shape[1]; p[:h,(W-w)//2:(W-w)//2+w]=c; q=np.clip(nd.rotate(p,-deg,reshape=False,order=1),-1,1); a=math.radians(-deg); X,Y=q[...,4].copy(),q[...,5].copy(); q[...,4]=X*math.cos(a)-Y*math.sin(a)+tilt[0]; q[...,5]=X*math.sin(a)+Y*math.cos(a)+tilt[1]
        x0,y0=int(x-W/2),int(y-h); xa,ya,xb,yb=max(0,x0),max(0,y0),min(s.w,x0+W),min(s.h,y0+2*h)
        if xb<=xa or yb<=ya: return
        q=q[ya-y0:yb-y0,xa-x0:xb-x0]; al=np.clip(q[...,3],0,1); R=slice(ya,yb),slice(xa,xb)
        if sh: d=nd.gaussian_filter(al,s.w/110); d=np.roll(d,(int(s.w/90),int(s.w/150)),(0,1)); s.c[R]*=(1-sh*d)[...,None]
        s.c[R]=s.c[R]*(1-al[...,None])+q[...,:3]*tint*al[...,None]; s.n[R]=s.n[R]*(1-al[...,None])+q[...,4:7]*al[...,None]; s.a[R]=np.maximum(s.a[R],al)
    def stick(s,pts,w0,w1,col):
        H=np.mgrid[0:s.h,0:s.w]; n=len(pts)-1
        for i in range(n):
            (x0,y0),(x1,y1)=pts[i],pts[i+1]; w=w0+(w1-w0)*i/n; xa,xb=int(max(0,min(x0,x1)-w-2)),int(min(s.w,max(x0,x1)+w+3)); ya,yb=int(max(0,min(y0,y1)-w-2)),int(min(s.h,max(y0,y1)+w+3)); Y,X=H[0][ya:yb,xa:xb],H[1][ya:yb,xa:xb]; L=max(1e-6,(x1-x0)**2+(y1-y0)**2); t=np.clip(((X-x0)*(x1-x0)+(Y-y0)*(y1-y0))/L,0,1); dx,dy=X-x0-t*(x1-x0),Y-y0-t*(y1-y0); d=np.hypot(dx,dy); al=np.clip(w-d+.5,0,1)[...,None]; q=np.clip(d/max(w,.1),0,1); k=.55+.6*np.sqrt(1-q*q); R=slice(ya,yb),slice(xa,xb)
            s.c[R]=s.c[R]*(1-al)+np.array(col)*k[...,None]*al; s.n[R]=s.n[R]*(1-al)+np.dstack([dx/max(w,1),-dy/max(w,1),np.sqrt(1-q*q)+.2])*al; s.a[R]=np.maximum(s.a[R],al[...,0])
R=random.uniform
sh2,isl,an,pa,sl=[load(m) for m in('shrub_02','island_tree_01_leaves','anthurium_botany_01','pachira_aquatica_01_leaves','searsia_lucida')]
long=[cut(sh2,215,130,265,358),cut(sh2,70,120,130,352),cut(sh2,285,165,335,350)]
def recol(c,g,keep=.55,gm=1.0): # keep the photographed light and veins, take the hue from g
    c=c.copy(); l=c[...,:3].mean(2,keepdims=True); m=(l*c[...,3:4]).sum()/c[...,3].sum(); d=c[...,:3]/np.maximum(l,.05); d=d/((d*c[...,3:4]).sum((0,1))/c[...,3].sum()); c[...,:3]=np.clip((l/m)**gm*np.array(g)*(1+keep*(d-1)),0,1); return c
def frond(w,h,seed,cols,dead=0):
    random.seed(seed); c=Cv(w,h); N=92; ax=lambda t:w/2+6*math.sin(t*3+seed)
    L=[recol(l,g,.35,.8) for l in long for g in cols]; bits=[]
    for i in range(N):
        t=(i+.5)/N
        for s in(-1,1):
            if dead and R(0,1)<.28: continue
            bits.append((t+R(-.004,.004),s))
    for t,s in bits:
        y=h*(.985-t*.90); ln=w*.60*min(1,.42+t*2.6)*(1-max(0,t-.45)/.55*.62)*R(.9,1.06); a=mix(74,20,t**1.5)+R(-5,5)
        if dead: a+=R(-10,45); ln*=R(.6,1)
        l=size(random.choice(L),w*R(.030,.040)*(1.1-.35*t),ln); bn=R(-.12,.12)
        # let the tip fall: shear the blade along its length
        H=l.shape[0]; q=np.pad(l,((0,0),(int(H*.2)+2,)*2,(0,0))); 
        for r in range(H): u=1-r/H; q[r]=np.roll(q[r],int(s*(.16*u*u+bn*u)*H*.8),0)
        c.leaf(q,ax(t),y,s*a,np.array([1,1,1])*R(.78,1.12),(s*.25,R(-.1,.25)),.28)
    c.stick([(ax(i/40),h*(1-i/40*.93)) for i in range(41)],w*.017,w*.004,(.50,.52,.26) if not dead else (.42,.31,.18)); return c
mix=lambda a,b,t:a+(b-a)*t
def spray(w,leaves,seed,n,ls,wd,tone,spread=1.):
    random.seed(seed); c=Cv(w,w); cx=w/2; B=[]
    for k in range(n):
        a=R(-155,155)*spread; r=math.sqrt(R(.02,1))*w*.245; x,y=cx+math.sin(math.radians(a))*r,w*.52-math.cos(math.radians(a))*r; c.stick([(cx,w*.62),((cx+x)/2+R(-8,8),(w*.62+y)/2),(x,y)],w*.006,w*.004,(.30,.27,.15)); B.append((R(0,1)*.5+r/w,x,y,a))
    B.sort(reverse=True); m=len(B)
    for i,(z,x,y,a) in enumerate(B):
        K=random.randint(6,8); o=R(0,360)
        for ring in(1,0):
            for j in range(K-ring*0):
                g=o+j*360/K+R(-13,13)+ring*24; q=random.choice(leaves); L=w*ls*(1 if ring else .72)*R(.85,1.12)*(.80+.2*abs(math.sin(math.radians(g)))); f=math.radians(g); c.leaf(size(q,L*wd*R(.88,1.1),L),x,y,g,np.array(tone)*(.52+.50*i/m)*R(.86,1.12)*(1 if ring else 1.13),(math.sin(f)*.5,math.cos(f)*.5),.38)
    return c
green=[(.30,.40,.13),(.25,.36,.11),(.37,.44,.15),(.32,.41,.10)]
iv=[cut(isl,2,8,64,150),cut(isl,68,8,142,166),cut(isl,215,20,275,158),cut(isl,90,240,150,400),cut(isl,4,262,78,400)]
sc=[recol(l,g,.4,.8) for l in iv for g in((.40,.50,.20),(.35,.45,.18),(.48,.54,.25))]
dk=[cut(an,96,130,172,206,55),cut(an,0,20,195,95,100),cut(an,250,102,418,172,100),cut(isl,68,8,142,166)]
dk=[recol(l,g,.4,.85) for l in dk for g in((.20,.27,.11),(.17,.23,.10),(.27,.32,.14))]
print([x.shape for x in dk[::3]],[x.shape for x in iv])
def job(i): return [lambda:frond(512,1536,3,green),lambda:frond(512,1536,8,green[:2]+[(.42,.44,.16),(.46,.42,.18)]),lambda:frond(512,1536,5,[(.46,.35,.21),(.38,.27,.16),(.52,.42,.27)],1),lambda:spray(512,sc,1,14,.21,.44,(1,1,1)),lambda:spray(512,sc,4,10,.235,.42,(1,1,1)),lambda:spray(512,dk,9,19,.185,.42,(1.1,1.1,1.1))][i]()
from multiprocessing import Pool
with Pool(3) as P: A,B,C,S1,S2,S3=P.map(job,range(6),1)
W,H=2048,1536; col=np.zeros((H,W,3)); al=np.zeros((H,W)); nr=np.zeros((H,W,3)); nr[...,2]=1
for c,x,y in((A,0,0),(B,512,0),(C,1024,0),(S1,1536,0),(S2,1536,512),(S3,1536,1024)):
    cc=np.divide(c.c,1); al[y:y+c.h,x:x+c.w]=c.a; i=nd.distance_transform_edt(c.a<.7,return_distances=False,return_indices=True); col[y:y+c.h,x:x+c.w]=cc[i[0],i[1]]; nr[y:y+c.h,x:x+c.w]=c.n[i[0],i[1]]
nr/=np.maximum(np.linalg.norm(nr,axis=2,keepdims=True),1e-3)
# colour padded under the holes, so distant mips do not go dark
Image.fromarray((np.clip(np.dstack([col,al]),0,1)*255).astype('u1')).save(f'{O}/flora.webp',quality=82,alpha_quality=80,method=6,exact=True)
Image.fromarray(((nr*.5+.5)*255).astype('u1')).resize((1024,768),Image.BOX).save(f'{O}/flora-n.webp',quality=80,method=6)
bg=np.array([.55,.68,.8]); Image.fromarray(((col*al[...,None]+bg*(1-al[...,None]))*255).astype('u1')).save(sys.argv[2]+'/flora-view.png')
