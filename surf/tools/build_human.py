"""Builds the surfer (js/human.js) from the CC0 MakeHuman base mesh that ships in the `anny` wheel.
usage: build_human.py <path to anny/data/mpfb2> <out.js>"""
import sys, json, gzip, base64, numpy as np
from PIL import Image
D, OUT = sys.argv[1], sys.argv[2]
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
target(M+'universal-male-young-maxmuscle-averageweight',.45)
target(M+'universal-male-young-averagemuscle-averageweight',.35)
target(M+'universal-male-young-averagemuscle-minweight',.2)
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
# --- parts
body=groups['body']; ix=[order.index(n) for n in order]
def dom(*names): return W[:,[i for i,n in enumerate(order) if any(n.startswith(x) for x in names)]].sum(1)
y=V[:,1]; O=order.index
pel=heads[O('pelvis')]; knee=heads[O('calf_l')]; hip=heads[O('thigh_l')]; neck=heads[O('neck_01')]; wrist=heads[O('hand_l')]; elbow=heads[O('lowerarm_l')]
waist=pel[1]+.55
fc=np.array([[V[a] for a,_ in f] if len(f)==4 else [V[a] for a,_ in f]+[V[f[0][0]]] for f in body]).mean(1)
legW=dom('thigh','calf','foot','ball','pelvis'); armW=dom('upperarm','lowerarm','hand','thumb','index','middle','ring','pinky')
fArm=np.array([armW[[a for a,_ in f]].mean() for f in body]); fHead=np.array([dom('head')[[a for a,_ in f]].mean() for f in body])
d=(wrist-elbow); tw=np.abs(fc*[1,1,1]); t=((np.c_[np.abs(fc[:,0]),fc[:,1],fc[:,2]]-elbow)@d)/(d@d)
isArm=fArm>.5
hemY=knee[1]+.42*(hip[1]-knee[1])
shorts=(~isArm)&(fc[:,1]<waist)&(fc[:,1]>hemY)
# scoop neck: a tilted plane through the base of the neck
collar=neck[1]+.12-(fc[:,2]-neck[2])*.42
rash=((isArm)&(t<.93))|((~isArm)&(fc[:,1]>waist-.75)&(fc[:,1]<collar))
hidden_s=(~isArm)&(fc[:,1]<waist-.35)&(fc[:,1]>hemY+.5)
hidden_r=((isArm)&(t<.86))|((~isArm)&(fc[:,1]>waist-.3)&(fc[:,1]<collar-.22))
def normals(P,Q):
    N=np.zeros_like(P)
    for f in Q:
        p=P[f]; n=np.cross(p[2]-p[0],p[3%len(f)]-p[1] if len(f)==4 else p[2]-p[1])
        N[f]+=n
    return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def lap(P,Q,it,k,fix=None):
    nb={}
    for f in Q:
        for i in range(len(f)): nb.setdefault(f[i],set()).update((f[i-1],f[(i+1)%len(f)]))
    I=np.concatenate([[a]*len(s) for a,s in nb.items()]).astype(int); J=np.concatenate([list(s) for s in nb.values()]).astype(int)
    c=np.bincount(I,minlength=len(P))
    for _ in range(it):
        A=np.stack([np.bincount(I,P[J,x],minlength=len(P)) for x in range(3)],1); m=c>0
        if fix is not None: m&=~fix
        P=P.copy(); P[m]+=k*(A[m]/c[m][:,None]-P[m])
    return P
img=lambda n:np.asarray(Image.open(f'{D}/textures/mpfb_{n}.jpg').convert('L'),float)/255
def samp(im,uv):
    h,w=im.shape; return im[np.clip(((1-uv[:,1])*h).astype(int),0,h-1),np.clip((uv[:,0]*w).astype(int),0,w-1)]
vuv=np.zeros((len(V),2))
for f in body:
    for a,b in f: vuv[a]=UV[b]
srgb=lambda h:np.array([int(h[i:i+2],16) for i in(0,2,4)],float)
col=np.tile(srgb('b0764f'),(len(V),1)); 
def paint(m,h,k=1.):
    global col; m=(m*k)[:,None]; col=col*(1-m)+srgb(h)*m
lipm=samp(img('lips'),vuv); lipm=lipm if lipm.mean()<.5 else 1-lipm
naim=samp(img('fingernails'),vuv); naim=naim if naim.mean()<.5 else 1-naim
paint(lipm,'93493d',.8); paint(naim,'d2a08a',.6)
face=np.clip(dom('head'),0,1)
paint(np.clip(dom('hand','thumb','index','middle','ring','pinky')+face*.8,0,1),'a5653f',.5)
parts=[]; allQ=[[a for a,_ in f] for f in body]; Nb=normals(V,allQ)
def emit(P,Q,color,rough,src,N=None):
    N=normals(P,Q) if N is None else N
    used=sorted({a for f in Q for a in f}); m={a:i for i,a in enumerate(used)}
    c=color[used] if color.ndim==2 else np.tile(color,(len(used),1))
    parts.append((P[used],N[used],np.c_[c,np.full(len(used),rough*255)],W[[src[a] for a in used]],[[m[a] for a in f] for f in Q]))
idn=np.arange(len(V))
emit(V,[q for q,a,b in zip(allQ,hidden_s,hidden_r) if not(a or b)],col,.42,idn,Nb)
# rash guard: a skin-tight shell
Q=[q for q,m in zip(allQ,rash) if m]; P=lap(V,Q,4,.4); P=P+normals(P,Q)*.05
c=np.tile(srgb('c9301c'),(len(V),1))
emit(P,Q,c,130/255,idn)                                # roughness 130 marks fabric painted in the shader
# board shorts: loosen, relax the crotch, flare the hem
Q=[q for q,m in zip(allQ,shorts) if m]; P=V+Nb*.16; P=lap(P,Q,26,.55)
k=np.clip((waist-y)/(waist-hemY),0,1)[:,None]; n=normals(P,Q); P=P+n*(.04+.34*k**1.3)
P=P+n*(np.sin(np.arctan2(P[:,2],np.abs(P[:,0])-hip[0])*7+y*1.3)*.055)[:,None]*k
from collections import Counter
ed=Counter(tuple(sorted((f[i-1],f[i]))) for f in Q for i in range(len(f))); rim=np.zeros(len(V),bool)
for e_,n_ in ed.items():
    if n_==1: rim[list(e_)]=True
low=rim&(y<hemY+1.2); P[low,1]=hemY-.12
c=np.tile(srgb('16232e'),(len(V),1))
emit(P,Q,c,200/255,idn)                                # 200 marks the shorts
# hair: scalp shell, layered and swept back
hy=heads[O('head')]; top=V[:13380][:,1].max()
fz=fc[:,2]; fy=fc[:,1]
scalp=(fHead>.9)&(fy>top-1.46+np.clip((fz-hy[2]+.1)*.72,-.75,1.3))&~((np.abs(fc[:,0])>.68)&(fy<top-1.02))
Q0=[q for q,m in zip(allQ,scalp) if m]
P0=lap(V+Nb*.04,Q0,2,.4)
back=np.array([0,-.35,-1.])                              # combed back; shells shift with height
for L_ in range(11):
    t_=L_/10; P=P0+Nb*(.02+.25*t_)+back*(.16*t_**1.6)
    emit(P,Q0,np.tile(srgb('4a2f1c')*(.6+.6*t_),(len(V),1)),(228+L_*2)/255,idn)
# eyes
for s in 'lr':
    Qe=[[a for a,_ in f] for f in groups[f'helper-{s}-eye']]; u=sorted({a for q in Qe for a in q}); ctr=V[u].mean(0); W[u]=0; W[u,O('head')]=1
    r=np.linalg.norm((V-ctr)[:,:2],axis=1); front=V[:,2]>ctr[2]
    c=np.tile(srgb('e9e2da'),(len(V),1)); c[front&(r<.075)]=srgb('2b1a10')
    emit(V,Qe,c,.1,idn)
# --- pack
P=[];N=[];C=[];S=[];I=[];b=0
for p,n,c,w,q in parts:
    P.append(p);N.append(n);C.append(c);S.append(w)
    for f in q:
        I.append([b+f[0],b+f[1],b+f[2]])
        if len(f)==4: I.append([b+f[0],b+f[2],b+f[3]])
    b+=len(p)
P=np.concatenate(P)*.1;N=np.concatenate(N);C=np.concatenate(C);S=np.concatenate(S);I=np.array(I)
floor=P[:,1].min(); P[:,1]-=floor; heads=heads*.1; tails=tails*.1; heads[:,1]-=floor; tails[:,1]-=floor
top4=np.argsort(-S,1)[:,:4]; w4=np.take_along_axis(S,top4,1); w4/=np.maximum(w4.sum(1,keepdims=True),1e-9)
lo=P.min(0);hi=P.max(0)
b64=lambda a:base64.b64encode(a.tobytes()).decode()
o=dict(n=len(P),lo=lo.tolist(),hi=hi.tolist(),bones=order,parents=parents,heads=np.round(heads,5).tolist(),tails=np.round(tails,5).tolist(),
 pos=b64(((P-lo)/(hi-lo)*65535).round().astype('<u2')),nor=b64((np.c_[N,np.zeros(len(N))]*127).round().astype('i1')),col=b64(np.clip(C,0,255).astype('u1')),
 si=b64(top4.astype('u1')),sw=b64((w4*255).round().astype('u1')),idx=b64(I.astype('<u2')))
open(OUT,'w').write('// Generated by tools/build_human.py from the CC0 MakeHuman base mesh.\nexport default '+json.dumps(o)+';\n')
print(len(P),len(I),'height',hi[1]-lo[1],lo,hi)
