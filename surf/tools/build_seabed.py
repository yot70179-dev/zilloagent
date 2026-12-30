"""Seabed relief (sand ripples, reef) and photon-traced caustics, all tileable -> ../img"""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
rng = np.random.default_rng(12); N = 1024
k = np.fft.fftfreq(N) * N; KX, KY = np.meshgrid(k, k); K = np.hypot(KX, KY); K[0, 0] = 1; y, x = np.mgrid[0:N, 0:N]
def field(sp): f = np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * sp).real; return f / f.std()
flat = lambda v: (np.argsort(np.argsort(v.ravel())) / v.size).reshape(v.shape)
# sand: wave-built ripples, bent and broken by slow noise, plus grain
w = field((K > 0) * (K < 14) * K ** -1.4); ph = 2 * np.pi * (26 * y / N + .55 * w + .12 * np.sin(2 * np.pi * 3 * x / N)); sand = (np.abs(np.sin(ph / 2)) ** .75) * -1 + .22 * field((K > 0) * (K < 160) * K ** -1.) 
# reef: coral heads of several sizes, crusts and gaps
def cells(n):
    p = rng.random((n, 2)); P = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); wx, wy = field((K > 0) * (K < 40) * K ** -1.5) * .012, field((K > 0) * (K < 40) * K ** -1.5) * .012
    d, i = cKDTree(P).query(np.c_[(x / N + wx).ravel(), (y / N + wy).ravel()], k=2, workers=-1); r = np.sqrt(1 / n); return (d[:, 0] / r).reshape(N, N), ((d[:, 1] - d[:, 0]) / r).reshape(N, N), rng.random(n * 9)[i[:, 0]].reshape(N, N)
a, ab, ai = cells(60); b, bb, bi = cells(420); c, cb, ci = cells(3200)
reef = np.sqrt(np.clip(1 - (a / .85) ** 2, 0, 1)) * ai * 1.2 + np.sqrt(np.clip(1 - (b / .8) ** 2, 0, 1)) * bi * .55 + np.sqrt(np.clip(1 - (c / .8) ** 2, 0, 1)) * ci * .2 + .10 * field((K > 0) * (K < 200) * K ** -1.)
kind = flat(ai * .6 + bi * .5 + .12 * field((K > 0) * (K < 90) * K ** -1.2))
q = lambda v: np.clip((v - np.percentile(v, .2)) / (np.percentile(v, 99.8) - np.percentile(v, .2)), 0, 1) * 255
Image.fromarray(np.dstack([q(sand), q(reef), kind * 255]).astype('u1')).save('../img/seabed.webp', quality=90, method=4)
# caustics: refract a dense sheet of photons through a rippled surface onto the floor and count them
M = 512; out = []; kk = np.fft.fftfreq(M) * M; kx, ky = np.meshgrid(kk, kk); k2 = np.hypot(kx, ky); k2[0, 0] = 1; F = np.fft.fft2(rng.standard_normal((M, M))) * (k2 > 1) * k2 ** -2.1 * np.exp(-(k2 / 30) ** 2)
for f in range(3):
    H = F * np.exp(1j * np.sign(kx + .3 * ky) * np.sqrt(k2) * f * .42); g = lambda q: np.fft.ifft2(H * 1j * q).real
    gx, gy = g(kx), g(ky); s = 30 / np.sqrt((gx ** 2 + gy ** 2).mean()); img = np.zeros((M, M)); yy, xx = np.mgrid[0:M, 0:M]
    for r in range(28):
        jx, jy = xx + rng.random((M, M)), yy + rng.random((M, M)); u = jx + s * map_coordinates(gx, [jy, jx], order=1, mode='wrap'); v = jy + s * map_coordinates(gy, [jy, jx], order=1, mode='wrap')
        img += np.histogram2d(v.ravel() % M, u.ravel() % M, bins=M, range=[[0, M], [0, M]])[0]
    img = gaussian_filter(img / 28, .8, mode='wrap'); out.append(np.clip(np.sqrt(img / 6), 0, 1))
Image.fromarray((np.dstack(out) * 255).astype('u1')).save('../img/caustic.webp', quality=88, method=4)
