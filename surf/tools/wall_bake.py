# Building surfaces (Poly Haven, CC0) in one strip, every layer brought to an even mid tone. Run: python -I wall_bake.py <downloads> <out>
import sys,numpy as np
from PIL import Image
from scipy import ndimage as nd
D,O=sys.argv[1:3]; S=512; out=[];nn=[]
def g(n,k): return np.asarray(Image.open(f'{D}/ph/{n}_nor_gl_1k.jpg' if k else f'{D}/ph/{n}.jpg').convert('RGB').resize((1024,1024)),float)/255
def seam(a,f=120): # crossfade so a cropped picture still tiles
    for ax in(0,1):
        a=np.moveaxis(a,ax,0); n=a.shape[0]-f; b=a[:n].copy(); t=np.linspace(0,1,f)[:,None,None]; b[:f]=a[:f]*t+a[n:]*(1-t); a=np.moveaxis(b,0,ax)
    return a
for n,crop,sat in(('painted_plaster_wall',0,.5),('worn_plaster_wall',0,.8),('corrugated_iron',0,.5),('reed_roof_04',1,.62),('weathered_planks',0,.42),('coral_stone_wall',0,.7),('bamboo_wall',0,.55),('palm_tree_bark',2,.8)):
    c=g(n,0); 
    try: m=g(n,1)
    except FileNotFoundError: l=nd.gaussian_filter(c.mean(2),1); m=np.dstack([.5+nd.sobel(l,1)*-.8,.5+nd.sobel(l,0)*.8,np.full(l.shape,.95)])
    if crop: q=(slice(110,1000),slice(40,1000)) if crop==1 else (slice(0,1024),slice(330,1024)); c,m=seam(c[q]),seam(m[q])
    lo=np.dstack([nd.gaussian_filter(c[...,i],90,mode='wrap') for i in range(3)]); c=c/lo*lo.mean((0,1))*.8+c*.2 if n!='worn_plaster_wall' else c; L=c.mean(2,keepdims=True); c=L+(c-L)*sat; c*=.60/c.mean()
    f=lambda a:np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype('u1')).resize((S,S),Image.LANCZOS)); out.append(f(c)); nn.append(f(m))
Image.fromarray(np.vstack(out)).save(f'{O}/walls.webp',quality=80,method=6); Image.fromarray(np.vstack(nn)).resize((256,256*len(nn)),Image.BOX).save(f'{O}/walls-n.webp',quality=78,method=6)
