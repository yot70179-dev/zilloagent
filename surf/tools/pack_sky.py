import sys, numpy as np
from PIL import Image
k, src, dst = sys.argv[1:]
rng = np.random.default_rng(1)
if k == 'c':
    a = np.fromfile(src, 'f4').reshape(1024, 4096, 3) / [2.4, 1, 1]
    a = np.sqrt(np.clip(a, 0, 1)) * 255 + rng.random(a.shape) - .5
    Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(dst, quality=86, subsampling=0)
else:
    a = np.fromfile(src, 'f4').reshape(1024, 8192, 4).reshape(512, 2, 4096, 2, 4).mean((1, 3))
    c = a[..., :3] / np.maximum(a[..., 3:], 1e-4); c = np.sqrt(np.clip(c / 1.6, 0, 1)); c[a[..., 3] < .004] = 0
    Image.fromarray((np.dstack([c, np.clip(a[..., 3], 0, 1)]) * 255).round().astype('u1')).save(dst, quality=88, method=4)
