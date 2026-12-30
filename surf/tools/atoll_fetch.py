# cloud-free median of nine scenes, RGB + NIR
import rasterio,numpy as np
from rasterio.windows import from_bounds
from rasterio.warp import transform
from concurrent.futures import ThreadPoolExecutor as T
U='/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/43/N/CE/'
S=['2023/2/S2A_43NCE_20230225_0_L2A','2024/3/S2A_43NCE_20240311_0_L2A','2023/2/S2A_43NCE_20230215_0_L2A','2024/3/S2A_43NCE_20240331_0_L2A','2023/3/S2A_43NCE_20230327_0_L2A','2024/3/S2B_43NCE_20240316_0_L2A','2024/1/S2B_43NCE_20240116_0_L2A']
def f(a):
    s,b=a
    with rasterio.open(U+s+'/'+b+'.tif') as d:
        x,y=transform('EPSG:4326',d.crs,[73.53,73.71],[4.25,4.43]); return d.read(1 if b!='TCI' else None,window=from_bounds(x[0],y[0],x[1],y[1],d.transform)).astype('f4')
with T(7) as p:
    t=list(p.map(f,[(s,'TCI') for s in S])); n=list(p.map(f,[(s,'B08') for s in S]))
w=min(a.shape[2] for a in t);h=min(a.shape[1] for a in t); t=np.stack([a[:,:h,:w] for a in t]); n=np.stack([a[:h,:w] for a in n])
rgb=np.median(t,0); nir=np.median(n,0); np.savez('comp.npz',rgb=rgb,nir=nir); print(rgb.shape,np.percentile(nir,[5,50,90,95,99]))
from PIL import Image; Image.fromarray(np.moveaxis(rgb,0,2).astype('u1')).save('comp.png'); Image.fromarray(np.clip(nir/20,0,255).astype('u1')).save('nir.png')
