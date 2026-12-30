"""Builds the surfer (js/human.js) from the CC0 MakeHuman base mesh that ships in the `anny` wheel.
usage: build_human.py <path to anny/data/mpfb2> <path to makehuman-data/public/data> <out.js>
Skin, hair, brow and eye images are MakeHuman's public-domain photographic textures."""
import sys, json, gzip, base64, numpy as np
from PIL import Image
D, MH, OUT = sys.argv[1:4]
V=[];UV=[];F=[];groups={};g=None
for l in open(D+'/3dobjs/base.obj'):
    p=l.split()
    if not p: continue
    if p[0]=='v': V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt': UV.append([float(x) for x in p[1:3]])
    elif p[0]=='g': g=p[1]
    elif p[0]=='f':
        q=[tuple(int(x) for x in s.split('/')[:2]) for s in p[1:]]
        groups.setdefault(g,[]).append([(a-1,b-1) for a,b in q])
V=np.array(V);UV=np.array(UV)
def target(n,w):
    for l in gzip.open(f'{D}/targets/{n}.target.gz','rt'):
        if l[0]=='#': continue
        p=l.split()
        if len(p)==4: V[int(p[0])]+=w*np.array([float(x) for x in p[1:]])
M='macrodetails/'
target(M+'caucasian-male-young',.7); target(M+'african-male-young',.3)
target(M+'universal-male-young-maxmuscle-averageweight',.34)
target(M+'universal-male-young-averagemuscle-averageweight',.40)
target(M+'universal-male-young-averagemuscle-minweight',.26)
target(M+'proportions/male-young-averagemuscle-averageweight-idealproportions',.8)
# --- skeleton
rig=json.load(open(D+'/rigs/standard/rig.game_engine.json')); rig=rig.get('bones',rig)
def where(h):
    s=h['strategy']
    if s=='CUBE': return V[sorted({a for f in groups[h['cube_name']] for a,_ in f})].mean(0)
    if s=='VERTEX': return V[h['vertex_index']]
    return V[h['vertex_indices']].mean(0)
order=[]
def add(n):
    order.append(n)
    for k,v in rig.items():
        if v['parent']==n: add(k)
add('Root')
heads=np.array([where(rig[n]['head']) for n in order]); tails=np.array([where(rig[n]['tail']) for n in order])
parents=[order.index(rig[n]['parent']) if rig[n]['parent'] else -1 for n in order]
W=np.zeros((len(V),len(order)))
for k,v in json.load(open(D+'/rigs/standard/weights.game_engine.json'))['weights'].items():
    for i,w in v: W[i,order.index(k)]=w
# --- parts. tag: 0 skin, 1 suit, 2 hair, 3 eye, 4 brow
T0,T1,T2,T3,T4=0,60,120,180,240
body=groups['body']; O=order.index
def dom(*names): return W[:,[i for i,n in enumerate(order) if any(n.startswith(x) for x in names)]].sum(1)
elbow,wrist,sh=(heads[O(k)] for k in('lowerarm_l','hand_l','upperarm_l')); hip,knee=heads[O('thigh_l')],heads[O('calf_l')]; neck=heads[O('neck_01')]
allQ=[[a for a,_ in f] for f in body]
fc=np.array([V[q].mean(0) for q in allQ]); fArm=np.array([dom('upperarm','lowerarm','hand','thumb','index','middle','ring','pinky')[q].mean() for q in allQ])
mir=lambda P:np.c_[np.abs(P[:,0]),P[:,1],P[:,2]]
da=(elbow-sh)/((elbow-sh)@(elbow-sh)); dl=(knee-hip)/((knee-hip)@(knee-hip))
armT=lambda P:(mir(P)-sh)@da; legT=lambda P:(mir(P)-hip)@dl
SL,LG=.74,.66                                                   # sleeve and leg length of the spring suit
collar=lambda P:neck[1]+.34-(P[:,2]-neck[2])*.34
isArm=fArm>.5
def inside(m): return np.where(isArm,armT(fc)<SL+m,(legT(fc)<LG+m)&(fc[:,1]<collar(fc)+m*3))
suit=inside(0); under=inside(-.16)
def normals(P,Q):
    N=np.zeros_like(P)
    for f in Q:
        p=P[f]; N[f]+=np.cross(p[2]-p[0],p[3]-p[1] if len(f)==4 else p[2]-p[1])
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def lap(P,Q,it,k,fix=None):
    I=[];J=[]
    for f in Q:
        for i in range(len(f)): I+=[f[i],f[i]]; J+=[f[i-1],f[(i+1)%len(f)]]
    I=np.array(I);J=np.array(J);c=np.bincount(I,minlength=len(P))
    for _ in range(it):
        A=np.stack([np.bincount(I,P[J,x],minlength=len(P)) for x in range(3)],1); m=c>0
        if fix is not None: m&=~fix
        P=P.copy(); P[m]+=k*(A[m]/c[m][:,None]-P[m])
    return P
parts=[]; Nb=normals(V,allQ)
def emit(P,N,corners,uvs,w,tag,box):
    """corners: faces of (vertex, uv index); splits vertices on uv seams"""
    m={};idx=[]
    for f in corners: idx.append([m.setdefault(c,len(m)) for c in f])
    k=np.array(list(m)); uv=np.clip(uvs[k[:,1]],0,1); x0,y0,x1,y1=box; uv=np.c_[x0+uv[:,0]*(x1-x0),y0+(1-uv[:,1])*(y1-y0)]
    parts.append((P[k[:,0]],N[k[:,0]],uv,np.full(len(k),tag),w[k[:,0]],idx))
SK=(0,0,.5,1); HR=(.5,0,.75,.5); EY=(.75,0,1,.5); BR=(.5,.5,.75,1)
emit(V,Nb,[f for f,h in zip(body,under) if not h],UV,W,T0,SK)
# spring suit: relaxed shell, cut straight at cuffs and collar, with a rolled edge that touches the skin
from collections import Counter
SF=[f for f,m in zip(body,suit) if m]; Q=[[a for a,_ in f] for f in SF]
ed=Counter(tuple(sorted((f[i-1],f[i]))) for f in Q for i in range(len(f))); rim=np.zeros(len(V),bool)
for e_,n_ in ed.items():
    if n_==1: rim[list(e_)]=True
S0=V.copy(); aw=dom('upperarm','lowerarm')>.5
for i in np.where(rim)[0]:
    sx=np.sign(V[i,0]) or 1.; p=np.array([abs(V[i,0]),V[i,1],V[i,2]])
    if aw[i]: p=p+(elbow-sh)*(SL-(p-sh)@da)
    elif V[i,1]<hip[1]: p=p+(knee-hip)*(LG-(p-hip)@dl)
    else: p[1]=collar(V[i:i+1])[0]
    S0[i]=[p[0]*sx,p[1],p[2]]
S1=lap(S0,Q,7,.45,rim); n=normals(S1,Q); S1=S1+n*.045
# the shell must never dip under the skin
gap=((S1-V)*Nb).sum(1); fixm=(gap<.03)&~rim; S1[fixm]+=Nb[fixm]*(.03-gap[fixm])[:,None]
n=normals(S1,Q)
# one round of subdivision so cuffs, shoulders and folds have a smooth outline
def subdiv(P,wt,F,uv):
    P=list(P);wt=list(wt);uv=list(uv);ev={};eu={};out=[]
    for f in F:
        c=(len(P),len(uv)); P.append(np.mean([P[a] for a,_ in f],0)); wt.append(np.mean([wt[a] for a,_ in f],0)); uv.append(np.mean([uv[b] for _,b in f],0)); mids=[]
        for i in range(len(f)):
            a,b=f[i],f[(i+1)%len(f)]; k=tuple(sorted((a[0],b[0]))); ku=tuple(sorted((a[1],b[1])))
            if k not in ev: ev[k]=len(P); P.append((P[a[0]]+P[b[0]])/2); wt.append((wt[a[0]]+wt[b[0]])/2)
            if ku not in eu: eu[ku]=len(uv); uv.append((uv[a[1]]+uv[b[1]])/2)
            mids.append((ev[k],eu[ku]))
        for i in range(len(f)): out.append([f[i],mids[i],c,mids[i-1]])
    return np.array(P),np.array(wt),out,np.array(uv)
SP,SW,SF2,SU=subdiv(S1,W,SF,UV); q2=[[a for a,_ in f] for f in SF2]; e2=Counter(tuple(sorted((f[i-1],f[i]))) for f in q2 for i in range(4)); r2=np.zeros(len(SP),bool)
for e_,n_ in e2.items():
    if n_==1: r2[list(e_)]=True
SP=lap(SP,q2,2,.5,r2); n2=normals(SP,q2); SP=SP+n2*.012*(~r2)[:,None]; emit(SP,n2,SF2,SU,SW,T1,SK)
m=len(V); P2=np.r_[S1,S1-n*.075]; corn=[]
for f in SF:
    for i in range(len(f)):
        a,b=f[i-1],f[i]
        if ed[tuple(sorted((a[0],b[0])))]==1: corn.append([b,a,(a[0]+m,a[1]),(b[0]+m,b[1])])
emit(P2,normals(P2,[[c[0] for c in f] for f in corn]),corn,UV,np.r_[W,W],T1,SK)
# proxies (hair, brows, eyes) are pinned to the base mesh by barycentric references
def proxy(path,tag,box,grow=0,bone='head'):
    d=json.load(open(MH+'/'+path)); R=np.array(d['ref_vIdxs']); w3=np.array(d['weights'])
    if w3.ndim==1: w3=w3.reshape(-1,3)
    P=(V[R]*w3[:,:,None]).sum(1)+np.array(d['offsets'])*np.array([1.,1.,1.]); uv=np.array(d['uvs'][0]).reshape(-1,2); F_=d['faces']; i=0; fs=[]
    while i<len(F_):
        t=F_[i]; i+=1; nv=4 if t&1 else 3; a=F_[i:i+nv]; i+=nv
        if t&2: i+=1
        if t&8: u=F_[i:i+nv]; i+=nv
        fs.append(list(zip(a,u)))
    q=[[a for a,_ in f] for f in fs]; N=normals(P,q); w=np.zeros((len(P),len(order))); w[:,O(bone)]=1; emit(P+N*grow,N,fs,uv,w,tag,box); return P
import glob
for k in range(6): proxy('proxies/hair/short02/short02.json',T2+k*2,HR,.02+k*.034)
proxy(glob.glob(MH+'/proxies/eyebrows/eyebrow001/*.json')[0][len(MH)+1:],T4,BR,.01)
proxy(glob.glob(MH+'/proxies/eyes/HighPolyEyes/*.json')[0][len(MH)+1:],T3,EY)
# --- atlas: skin | hair, eye / brow
from PIL import ImageFilter
A=Image.new('RGBA',(2048,1024)); sk=Image.open(MH+'/skins/young_caucasian_male/textures/young_lightskinned_male_diffuse2.png').convert('RGB').resize((1024,1024),Image.LANCZOS)
x=np.asarray(sk,float)/255; rng=np.random.default_rng(2); g=np.asarray(Image.fromarray((rng.random((1024,1024))*255).astype('u1')).filter(ImageFilter.GaussianBlur(1.1)),float)/255; g=(g-g.mean())/g.std()
x=x**1.0*np.array([.90,.79,.69])*(1+g[...,None]*.022); A.paste(Image.fromarray((np.clip(x,0,1)*255).astype('u1')),(0,0))
def put(p,xy,f=None):
    im=Image.open(p).convert('RGBA').resize((512,512),Image.LANCZOS)
    if f: im=f(im)
    A.paste(im,xy)
def hair(im):
    a=np.asarray(im,float); l=a[...,:3].mean(2,keepdims=True)/255; c=np.clip(l*2.1,0,1)**1.15*np.array([172,128,82]); return Image.fromarray(np.dstack([np.clip(c,0,255),a[...,3]]).astype('u1'))
put(MH+'/proxies/hair/short02/textures/short02_diffuse.png',(1024,0),hair); put(MH+'/proxies/eyes/HighPolyEyes/textures/brown_eye.png',(1536,0)); put(glob.glob(MH+'/proxies/eyebrows/eyebrow001/textures/*.png')[0],(1024,512))
A.save(OUT.replace('js/human.js','img/human.webp'),quality=90,method=4,exact=True)
# --- pack
P=[];N=[];U_=[];G=[];S=[];I=[];b=0
for p,n,uv,t,w,q in parts:
    P.append(p);N.append(n);U_.append(uv);G.append(t);S.append(w)
    for f in q:
        I.append([b+f[0],b+f[1],b+f[2]])
        if len(f)==4: I.append([b+f[0],b+f[2],b+f[3]])
    b+=len(p)
P=np.concatenate(P)*.1;N=np.concatenate(N);U_=np.concatenate(U_);G=np.concatenate(G);S=np.concatenate(S);I=np.array(I)
floor=P[:,1].min(); P[:,1]-=floor; heads=heads*.1; tails=tails*.1; heads[:,1]-=floor; tails[:,1]-=floor
top4=np.argsort(-S,1)[:,:4]; w4=np.take_along_axis(S,top4,1); w4/=np.maximum(w4.sum(1,keepdims=True),1e-9)
lo=P.min(0);hi=P.max(0); b64=lambda a:base64.b64encode(a.tobytes()).decode(); assert len(P)<65536
o=dict(n=len(P),lo=lo.tolist(),hi=hi.tolist(),bones=order,parents=parents,heads=np.round(heads,5).tolist(),tails=np.round(tails,5).tolist(),
 pos=b64(((P-lo)/(hi-lo)*65535).round().astype('<u2')),nor=b64((np.c_[N,G/255]*127).round().astype('i1')),uv=b64((U_*65535).round().astype('<u2')),
 si=b64(top4.astype('u1')),sw=b64((w4*255).round().astype('u1')),idx=b64(I.astype('<u2')))
open(OUT,'w').write('// Generated by tools/build_human.py from the CC0 MakeHuman base mesh.\nexport default '+json.dumps(o)+';\n')
print(len(P),len(I),'height',hi[1]-lo[1]); print({k:np.round(heads[O(k)],3).tolist() for k in('foot_l','thigh_l','upperarm_l','lowerarm_l','hand_l','neck_01','head')}, 'suit', SL, LG)
