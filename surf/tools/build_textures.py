"""Tileable water normals, sea-foam lace and spray sprites -> ../img"""
import numpy as np, os
from PIL import Image
os.makedirs('../img', exist_ok=True)
rng = np.random.default_rng(7); N = 1024
k = np.fft.fftfreq(N) * N; KX, KY = np.meshgrid(k, k); K = np.hypot(KX, KY); K[0, 0] = 1
def field(spec, r=rng):
    f = np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * spec).real; return f / f.std()
# --- ocean ripples: directional spectrum, sharpened crests. R,G = slope, B = height
ang = np.arctan2(KY, KX)
sp = (K > 2) * K ** -1.75 * np.exp(-(K / 330) ** 2) * (.25 + np.abs(np.cos(ang - .35)) ** 3) * (1 - np.exp(-(K / 7) ** 2))
h = field(sp); h2 = field(sp); 
def choppy(h, lam):                                   # horizontal displacement -> pointed crests
    F = np.fft.fft2(h); gx = np.fft.ifft2(F * -1j * KX / K).real; gy = np.fft.ifft2(F * -1j * KY / K).real
    y, x = np.mgrid[0:N, 0:N]; from scipy.ndimage import map_coordinates
    return map_coordinates(h, [y + lam * gy, x + lam * gx], order=1, mode='wrap')
h = choppy(h, 7); F = np.fft.fft2(h); g = lambda q: np.fft.ifft2(F * 1j * q).real
sx, sy = g(KX), g(KY); s = 1 / (3.2 * np.sqrt((sx ** 2 + sy ** 2).mean() / 2))
q = lambda a: np.clip(a * 127 + 128, 0, 255)
Image.fromarray(np.dstack([q(sx * s), q(sy * s), q(h / 3.3)]).astype('u1')).save('../img/water.webp', quality=92, method=4)
# --- foam lace: warped cellular borders over several scales, histogram-flattened so "coverage" is honest
from scipy.spatial import cKDTree
yy, xx = np.mgrid[0:N, 0:N] / N
wx, wy = field((K > 0) * (K < 60) * K ** -1.6) * .017, field((K > 0) * (K < 60) * K ** -1.6) * .017
def cells(n, w=1.):
    p = rng.random((n, 2)); P = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    d, _ = cKDTree(P).query(np.c_[(xx + wx * w).ravel(), (yy + wy * w).ravel()], k=2, workers=-1); r = np.sqrt(1 / n); return ((d[:, 1] - d[:, 0]) / r).reshape(N, N)
a = np.exp(-cells(46) * 7); b = np.exp(-cells(260, 1.) * 5.5); c = np.exp(-cells(1500, .6) * 4.5); dd = np.exp(-cells(9000, .4) * 3.5)
big = field((K > 0) * (K < 9) * K ** -1.)
v = a * 1.0 + b * .75 * (.6 + .5 * a) + c * .42 + dd * .22 + big * .16 + field((K > 40) * K ** -1.) * .035
flat = lambda v: (np.argsort(np.argsort(v.ravel())) / v.size).reshape(v.shape)
v = flat(v)
bub = flat(dd + c * .8 + field((K > 30) * K ** -.9) * .1)      # dense churned foam relief
low = flat(field((K > 0) * (K < 24) * K ** -1.5))
Image.fromarray((np.dstack([v, bub, low]) * 255).astype('u1')).save('../img/foam.webp', quality=90, method=4)
# --- spray atlas 2x2: soft mist, torn mist, droplet burst, sheet
n = 256; y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1; r = np.hypot(x, y); A = np.zeros((2 * n, 2 * n))
def cut(e, sc=1): f = field((K > 0) * K ** -e * np.exp(-(K / 200) ** 2)); return f[100:100 + n, 100:100 + n]
mist = np.clip(1 - r, 0, 1) ** 1.6 * np.clip(.62 + .33 * cut(1.9), 0, 1)
torn = np.clip(1 - r * 1.02, 0, 1) ** 1.0 * np.clip(.25 + .55 * cut(1.45), 0, 1.3) ** 1.5
drop = np.zeros((n, n))
for i in range(520):
    rr = abs(rng.normal(0, .36)); t = rng.random() * 6.283; px, py = rr * np.cos(t), rr * np.sin(t)
    if rr > .9: continue
    s_ = .006 + .016 * rng.random() ** 4; drop += np.exp(-(((x - px) ** 2 + (y - py) ** 2) / s_ ** 2)) * (.5 + .5 * rng.random())
drop = np.clip(drop + .25 * torn, 0, 1)
sheet = np.clip(1 - r, 0, 1) * np.clip(.1 + .55 * cut(1.2), 0, 1) ** 1.6 * 1.9
for i, m in enumerate((mist, torn, drop, sheet)): A[(i // 2) * n:(i // 2 + 1) * n, (i % 2) * n:(i % 2 + 1) * n] = np.clip(m, 0, 1) * np.clip((1 - r) * 8, 0, 1)
Image.fromarray((A * 255).astype('u1')).save('../img/spray.png', optimize=True)
