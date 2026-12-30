import numpy as np
from scipy import ndimage as N
from PIL import Image
d=np.load('comp.npz'); rgb,nir=d['rgb'],d['nir']
W,H,M,S=1024,512,2.5,1.25; c=np.array([985.,960.])+60*np.array([-.771,.637]); xr=np.array([-.771,.637]); n=np.array([.637,.771])
j,i=np.mgrid[0:H,0:W]; X=(i+.5-W/2)*M; Z=(j+.5-H/2)*M   # Z relative to -1400
px=c[0]+X/S*xr[0]-Z/S*n[0]; py=c[1]+X/S*xr[1]-Z/S*n[1]
f=lambda a:N.map_coordinates(N.gaussian_filter(a,.7),[py,px],order=1,mode='nearest')
R,G,B=[f(a) for a in rgb]; I=f(nir)
land=I>1350; land=N.binary_opening(land,iterations=1)|(I>2200)
# keep only things that touch the bright reef
bright=(B>75)&(G>70); near=N.binary_dilation(bright,iterations=10); L,k=N.label(land); 
for q in range(1,k+1):
    m=L==q
    if m.sum()<14 or near[N.binary_dilation(m,iterations=9)].mean()<.6: land[m]=False
out=N.distance_transform_edt(~N.binary_dilation(land,iterations=1))>70
good=N.binary_opening(bright,iterations=3); good=N.binary_dilation(good,iterations=10); gl,gk=N.label(good)
for q in range(1,gk+1):
    if (gl==q).sum()<1500: good[gl==q]=False
bad=~good&(j<250)
bw=np.clip(N.gaussian_filter(bad.astype('f4'),4)*1.0,0,1)
for A_ in (R,G,B):
    A_[:]=A_*(1-bw)+np.median(A_[(j<100)])*bw
# water depth from how bright blue-green light comes back
v=np.log(np.clip(.55*G+.45*B-22,3,255)); lo,hi=np.log(18),np.log(185); t=np.clip((v-lo)/(hi-lo),0,1)
dep=-34*(1-t)**2.0-1.0-1.2*t*0; dep=np.where(t<.02,-40,dep)
rim=(R>60)&(t>.45); dep=np.where(rim,np.maximum(dep,-1.3),dep); dep=N.gaussian_filter(dep,1.0)
dw=N.distance_transform_edt(~land)*M; dl=N.distance_transform_edt(land)*M
dep=np.maximum(dep,-.25-dw*.055)*(dw<34)+dep*(dw>=34) if False else np.where(dw<26,np.maximum(dep,-.15-dw*.06),dep)
rng=np.random.default_rng(3); no=N.gaussian_filter(rng.normal(size=(H,W)),5); no/=no.std()
el=np.where(land,np.minimum(1.55,.12*dl)+.18*no*np.clip(dl/20,0,1),dep); el=N.gaussian_filter(el,.6)
# type: 0 sand, vegetation, houses
sat=(R+G+B)/3; veg=np.clip((168-R)/70,0,1)*np.clip((I-1500)/600,0,1)*land*np.clip((dl-2.5)/4,0,1); veg=N.gaussian_filter(veg,.6)
enc=lambda e:np.where(e>-3,128+e*28,128-84-(np.sqrt(np.clip(-e-3+1,1,None))-1)*8.4)   # 3.6cm steps near the surface
E8=np.clip(np.round(enc(el)),0,255).astype('u1'); V8=(np.clip(veg,0,1)*15).round().astype('u1')*16
np.save('el.npy',el); np.save('land.npy',land)
import zlib,base64
def z(a):  # horizontal delta then raw deflate
    q=np.diff(a.astype('i2'),axis=1,prepend=0).astype('u1').tobytes(); o=zlib.compressobj(9,8,-15); return o.compress(q)+o.flush()
A,Bz=z(E8),z(V8); print(len(A),len(Bz),k,land.sum()*M*M)
open('js/atolldata.js','w').write('// Baked from Sentinel-2 images of the east rim of North Male Atoll, Maldives: ground height and vegetation, 1024 x 512 cells of 2.5 m.\n// Contains modified Copernicus Sentinel data 2023-2024.\nexport const EL = \''+base64.b64encode(A).decode()+"';\nexport const VG = '"+base64.b64encode(Bz).decode()+"';\n")
col=np.stack([R,G,B],2); Image.fromarray(np.clip(col,0,255).astype('u1')).save('img/atoll.webp',quality=86)
vis=np.clip(col*1.1,0,255); vis2=np.stack([E8]*3,2).astype('f4'); vis2[land]=[60,200,60]; vis2[veg>.5]=[0,90,0]
a=np.vstack([vis[205:345],vis2[205:345]]); pass
