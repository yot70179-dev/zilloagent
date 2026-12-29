"""Ground materials (colour + normal, tileable) and foliage cards: python make_textures.py   (numpy, scipy, pillow)"""
import numpy as np, os, sys
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
OUT=os.path.dirname(os.path.abspath(__file__))+'/../textures/'; N=1024
def fbm(rng,p=1.8,lo=2,hi=400):
    f=np.hypot(np.fft.fftfreq(N)[:,None],np.fft.fftfreq(N)[None])*N; a=np.where((f>=lo)&(f<=hi),1/np.maximum(f,1)**p,0)
    x=np.fft.ifft2(np.fft.fft2(rng.standard_normal((N,N)))*a).real; return (x-x.mean())/x.std()
def col(h): return np.array([int(h[i:i+2],16) for i in(0,2,4)],float)
def stones(rng,n,r0,r1,H,C,pal,sink=.45,rough=.25):
    """scatter irregular half buried stones into height H and colour C, wrapping round"""
    for r in np.sort(rng.uniform(r0,r1,n)**1)[::1]:
        x,y=rng.integers(0,N,2); R=int(r*1.6)+2; g=np.mgrid[-R:R+1,-R:R+1].astype(float); a=rng.uniform(0,np.pi); u=g[1]*np.cos(a)+g[0]*np.sin(a); v=(-g[1]*np.sin(a)+g[0]*np.cos(a))*rng.uniform(1.05,1.6)
        d=np.hypot(u,v)/r; th=np.arctan2(v,u); d*=1+.1*np.sin(th*3+rng.uniform(0,6))+.07*np.sin(th*5+rng.uniform(0,6))
        for k in range(3):   # flat facets
            q=rng.uniform(0,6.28); d=np.maximum(d,(u*np.cos(q)+v*np.sin(q))/r/rng.uniform(.65,.95))
        hh=np.sqrt(np.clip(1-d*d,0,1)); m=np.clip((1-d)*r/1.5,0,1); iy=(y+np.arange(-R,R+1))%N; ix=(x+np.arange(-R,R+1))%N; I=np.ix_(iy,ix)
        base=H[I]; top=base.mean()+hh*r*sink; H[I]=base*(1-m)+np.maximum(top,base)*m
        c=pal[rng.integers(len(pal))]*rng.uniform(.75,1.2)*(1+rough*(.5*fb[I]*.4+.35*(hh[...]-.6)))[...,None]
        sh=nd.shift(np.clip(1.25-d,0,.4)/.4,(r*.15,r*.15),order=1)[...,None]*.45*(1-m[...,None])
        C[I]=C[I]*(1-sh)*(1-m[...,None])+c*m[...,None]
def finish(name,H,C,s):
    gx=(np.roll(H,-1,1)-np.roll(H,1,1))*s; gy=(np.roll(H,-1,0)-np.roll(H,1,0))*s; n=np.dstack([-gx,gy,np.ones_like(H)]); n/=np.linalg.norm(n,axis=2,keepdims=True)
    ao=np.clip(1+(H-nd.gaussian_filter(H,9,mode='wrap'))*.05,.55,1.2)[...,None]
    Image.fromarray(np.clip(C*ao,0,255).astype('uint8')).save(OUT+name+'_c.jpg',quality=86); Image.fromarray(((n*.5+.5)*255).astype('uint8')).save(OUT+name+'_n.jpg',quality=88)
def strokes(rng,n,L,w,pal,H,C,hgt,curve=.3,ss=1):
    im=Image.new('RGBA',(N,N)); d=ImageDraw.Draw(im); hm=Image.new('F',(N,N)); hd=ImageDraw.Draw(hm)
    for i in range(n):
        x,y=rng.uniform(0,N,2); a=rng.uniform(0,6.28); l=rng.uniform(.5,1)*L; k=rng.normal(0,curve); c=tuple(int(q) for q in np.clip(pal[rng.integers(len(pal))]*rng.uniform(.6,1.25)*(.55+.6*i/n),0,255)); W=max(1,int(rng.uniform(*w)))
        P=[]; px,py=x,y
        for j in range(5): P.append((px,py)); px+=np.cos(a)*l/4; py+=np.sin(a)*l/4; a+=k/4
        for ox in(-N,0,N):
            for oy in(-N,0,N):
                if -L<x+ox<N+L and -L<y+oy<N+L: Q=[(p+ox,q+oy) for p,q in P]; d.line(Q,fill=c+(255,),width=W); hd.line(Q,fill=1+2*i/n,width=W)
    A=np.asarray(im,float); m=A[...,3:]/255; sh=nd.gaussian_filter(np.roll(m[...,0],(3,2),(0,1)),2,mode='wrap')[...,None]; C[:]=C*(1-.35*sh)*(1-m)+A[...,:3]*m; H+=np.asarray(hm)*hgt
def ground(name):
    global fb
    rng=np.random.default_rng(sum(map(ord,name))); fb=fbm(rng,1.3); big=fbm(rng,2.2,1,40); fine=fbm(rng,.6,60,500); mix=lambda a,b,t:col(a)*(1-t[...,None])+col(b)*t[...,None]; s01=lambda x:1/(1+np.exp(-x*1.5))
    if name=='forest':
        H=big*3+fb*2; C=mix('2b2015','4a3826',s01(fb))*(1+.12*fine[...,None]); strokes(rng,2600,60,(1,3),[col('5b4327'),col('6e5232'),col('3b2b1b')],H,C,.8)
        strokes(rng,16000,34,(1,2),[col('7a5530'),col('8d6a3f'),col('5f4326'),col('99784a')],H,C,.5,.15); stones(rng,60,5,16,H,C,[col('6b675e'),col('57534a')])
        m=np.clip(s01((big-1.0)*3),0,1); C=C*(1-m[...,None]*.8)+(mix('2f3d14','56682a',s01(fine+fb)))*m[...,None]*.8; H+=m*(4+fine); finish(name,H,C,.35)
    if name=='trail':
        H=big*4+fb*2.6+fine*.5; C=mix('4b3725','7b5f42',s01(fb+big*.4))*(1+.1*fine[...,None]); stones(rng,900,2,6,H,C,[col('7f6a52'),col('6a5540')],.4); stones(rng,130,6,20,H,C,[col('7d746a'),col('8b7d6c'),col('655c52')],.35); strokes(rng,350,30,(1,2),[col('8d6a3f')],H,C,.5); finish(name,H,C,.32)
    if name=='sand':
        yy=np.arange(N)[:,None]/N; rip=np.sin((yy*34+big*.32)*2*np.pi)*.8+fb*.5; H=rip*3+big*2; C=mix('b08658','d2ab7a',s01(rip*.7+fb*.5))*(1+.06*fine[...,None]); stones(rng,260,2,6,H,C,[col('8f6d4b'),col('a98a66')],.4); finish(name,H,C,.22)
    if name=='gravel':
        H=big*2+fb*2; C=mix('a07c55','bf9a6e',s01(fb))*(1+.08*fine[...,None]); stones(rng,2600,2,7,H,C,[col('9c7c5a'),col('b49a78'),col('7d654b'),col('c2ab8a')],.5); stones(rng,420,7,22,H,C,[col('a38a6c'),col('8a7257'),col('b8a083'),col('6e5a46')],.45); finish(name,H,C,.32)
    if name=='rock':
        w=fbm(rng,1.7); yy=np.arange(N)[:,None]/N; st=np.sin((yy*9+w*.22)*2*np.pi)*.6+np.sin((yy*23+w*.5)*2*np.pi)*.3; cr=np.abs(fbm(rng,1.5,3,120)); cr=np.clip(1-cr*7,0,1); H=st*5+fb*5-cr*9; C=mix('6f675c','a0968a',s01(st+fb*.8))*(1-.5*cr[...,None])*(1+.07*fine[...,None]); finish(name,H,C,.2)
def card(name):
    rng=np.random.default_rng(len(name)*7); S=1024; W,Hh=S,S
    im=Image.new('RGBA',(S,S)); d=ImageDraw.Draw(im); J=lambda c,a,b:tuple(int(q) for q in np.clip(col(c)*rng.uniform(a,b),0,255))+(255,)
    if name=='pine':  # bough: stem runs left (trunk) to right (tip), seen from above
        def twig(x,y,a,l,lv):
            c=rng.normal(0,.12); at=lambda t:(x+np.cos(a+c*t)*l*t,y+np.sin(a+c*t)*l*t)
            d.line([at(t) for t in np.linspace(0,1,8)],fill=J('6b553a',.7,1.1),width=[8,4,2][lv])
            for i in range(int(l*(.5 if lv==0 else 1.05))):
                t=rng.uniform(.3 if lv==0 else .02,1); px,py=at(t); b=a+c*t+rng.choice([-1,1])*rng.uniform(.3,.95); q=rng.uniform(16,30)*(1 if lv else .8); d.line([(px,py),(px+np.cos(b)*q,py+np.sin(b)*q)],fill=J(rng.choice(['40602a','53753a','2f4a24','6a8a44']),.6,1.2),width=2)
            if lv<2:
                n=[15,6][lv]
                for i in range(n):
                    t=(i+.6+rng.uniform(-.2,.2))/n*.93+.05
                    if lv==0 and t<.13: continue
                    sg=1 if i%2 else -1; px,py=at(t); twig(px,py,a+sg*rng.uniform(.62,.98),(1-t)**.8*l*[.46,.4][lv]+[70,24][lv],lv+1)
        twig(4,S/2,0,S*.95,0)
    if name=='grass':
        for i in range(300):
            t=i/300; x=S/2+rng.normal(0,S*.15); l=rng.uniform(.35,.95)*S; b=(x-S/2)/S*2.0+rng.normal(0,.3); w=rng.uniform(4,9); c=J(rng.choice(['5f7a2e','7b8c3c','93924a','a89a5c','4c6626']),.55+.4*t,.75+.4*t); L=[];R=[]
            for j in range(12):
                u=j/11; px=x+b*u*u*l*.55; py=S-l*u*(1-.12*abs(b)*u); ww=w*(1-u)**.7; L.append((px-ww/2,py)); R.append((px+ww/2,py))
            d.polygon(L+R[::-1],fill=c)
    if name=='fern':
        for k,a in enumerate(np.linspace(-1.25,1.25,9)[[0,8,1,7,2,6,3,5,4]]):
            l=S*rng.uniform(.78,.93)*(1-.12*abs(a)); P=[(S/2+np.sin(a)*u*l*(.62)+np.sin(a)*u**3*l*.1,S-4-np.cos(a)*u*l+u**3*l*.16) for u in np.linspace(0,1,44)]
            d.line(P,fill=J('4a5a24',.8,1),width=5)
            for j in range(3,43):
                u=j/43; q=S*.13*np.sin(np.pi*min(1,u*1.05+.08))**.8*(1-u*.35)+6; dx,dy=P[j][0]-P[j-1][0],P[j][1]-P[j-1][1]; t=np.arctan2(dy,dx)
                for sg in(-1,1):
                    b=t+sg*1.15; ex,ey=P[j][0]+np.cos(b)*q,P[j][1]+np.sin(b)*q; n=(np.cos(b+1.57)*7,np.sin(b+1.57)*7); mx,my=P[j][0]+np.cos(b)*q*.35,P[j][1]+np.sin(b)*q*.35; d.polygon([P[j],(mx+n[0],my+n[1]),(ex,ey),(mx-n[0],my-n[1])],fill=J(rng.choice(['4f7029','5f8232','3f5c22']),.6+k*.03,.95+k*.04))
    if name=='bush':  # dry desert shrub
        def br(x,y,a,l,w):
            ex,ey=x+np.cos(a)*l,y+np.sin(a)*l; d.line([(x,y),(ex,ey)],fill=J('8a7550',.55,1.1),width=max(1,int(w)))
            if w>1.2:
                for i in range(3): br(x+(ex-x)*rng.uniform(.5,1),y+(ey-y)*rng.uniform(.5,1),a+rng.normal(0,.5),l*rng.uniform(.55,.85),w*.62)
            else:
                for i in range(7): px,py=x+(ex-x)*rng.uniform(0,1),y+(ey-y)*rng.uniform(0,1); q=rng.uniform(4,9); d.ellipse([px-q,py-q*.6,px+q,py+q*.6],fill=J(rng.choice(['8d8a55','a39a63','75764a']),.65,1.15))
        for a in np.linspace(-2.75,-.4,11): br(S/2,S-3,a,S*.27,8)
    if name=='leaf':  # acacia / olive spray
        for i in range(900):
            r=S*.46*rng.uniform(0,1)**.5; a=rng.uniform(0,6.28); x,y=S/2+r*np.cos(a),S/2+r*np.sin(a)*.8
            if i<70: d.line([(S/2,S/2),(x,y)],fill=J('5f4c34',.7,1.1),width=4)
            else:
                for k in range(5): b=rng.uniform(0,6.28); q=rng.uniform(10,20); p,s_=x+rng.normal(0,14),y+rng.normal(0,14); n=(-np.sin(b)*4,np.cos(b)*4); d.polygon([(p,s_),(p+np.cos(b)*q/2+n[0],s_+np.sin(b)*q/2+n[1]),(p+np.cos(b)*q,s_+np.sin(b)*q),(p+np.cos(b)*q/2-n[0],s_+np.sin(b)*q/2-n[1])],fill=J(rng.choice(['5d6a34','77803f','4a562b']),.6,1.15))
    A=np.asarray(im.resize((512,512),Image.LANCZOS),float).copy(); m=A[...,3]>40; ix=nd.distance_transform_edt(~m,return_distances=False,return_indices=True); A[...,:3]=A[...,:3][ix[0],ix[1]]  # bleed colour under the edge
    Image.fromarray(A.astype('uint8')).save(OUT+name+'.png',optimize=True)
def bark():
    global fb
    rng=np.random.default_rng(5); fb=fbm(rng,1.4); x=np.arange(N)[None]/N; w=fbm(rng,2,1,20); g=np.abs(((x*11+w*.35+nd.zoom(fb[::4,:],(4,1),order=1)*.12)%1)-.5)*2; H=np.clip(g*2.2-.35,0,1)*14+fb*2.2; t=np.clip(H/16+.1*fb,0,1)[...,None]; finish('bark',H,col('2a1d14')*(1-t)+col('8a6a4e')*t,.16)
def run(n): (ground if n in('forest','trail','sand','gravel','rock') else bark if n=='bark' else card)(*(() if n=='bark' else (n,)))
if __name__=='__main__':
    with ProcessPoolExecutor(4) as ex: list(ex.map(run,sys.argv[1:] or ['forest','gravel','trail','sand','rock','bark','pine','grass','fern','bush','leaf']))
