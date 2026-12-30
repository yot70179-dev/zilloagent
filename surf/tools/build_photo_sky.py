"""Photographed skies (Poly Haven HDRIs, CC0) -> ../img/sky-*.webp: upper hemisphere, sqrt-encoded, turned so the sun sits at azimuth 0.
usage: build_photo_sky.py <dir with *.hdr 4k files> <spot>"""
import sys, numpy as np
from PIL import Image
D, S = sys.argv[1:3]
#        file, white balance, target horizon luminance, saturation
CFG = dict(day=('kloofendal_48d_partly_cloudy', (1.0, 1.0, 1.0), .62, 1.12), gold=('belfast_sunset', (1.12, .97, .86), .62, 1.1), glass=('kloofendal_misty_morning', (1.19, 1.09, .92), 1.30, .55),
           storm=('kloofendal_overcast', (1.0, .99, .95), .52, .9), beach=('qwantani_mid_morning', (.98, 1.0, 1.0), .72, 1.05))
def read(p):
    f = open(p, 'rb')
    while f.readline().strip(): pass
    _, h, _, w = f.readline().split(); h, w = int(h), int(w); d = np.frombuffer(f.read(), 'u1'); o = np.zeros((h // 2 + 8, w, 4), 'u1'); i = 0
    for y in range(h // 2 + 8):
        i += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[i]); i += 1
                if n > 128: n -= 128; o[y, x:x + n, c] = d[i]; i += 1
                else: o[y, x:x + n, c] = d[i:i + n]; i += n
                x += n
    return (o[..., :3] * np.ldexp(1., o[..., 3].astype(int) - 136)[..., None])[:h // 2]
f, wb, lum, sat = CFG[S]; a = read(f'{D}/{f}.hdr'); h, w = a.shape[:2]
b = a.sum(2); y, x = np.unravel_index(b[::4, ::4].argmax(), b[::4, ::4].shape); x *= 4; y *= 4
a = np.roll(a, w // 2 - x, 1) * np.array(wb)
hz = a[int(h * .955):int(h * .985)].copy(); hz = np.median(hz, axis=(0, 1)); L = np.array([.25, .62, .13]); a *= lum / (hz @ L)
g = (a @ L)[..., None]; a = np.maximum(g + (a - g) * sat, 0)
a = np.where(a > 2, 2 + (a - 2) / (1 + (a - 2) / 2), a); a = np.minimum(a, 4)                       # the disc itself is drawn by the shader
e = (np.arange(h)[::-1] + .5) / h * np.pi / 2; wt = (np.cos(e) * (.35 + np.sin(e)))[:, None, None]
print(S, 'sun elevation %.1f' % (90 - y / h * 90), 'hor', (np.median(a[int(h * .955):int(h * .985)], axis=(0, 1))).round(3).tolist(), 'amb', ((np.minimum(a, 1.6) * wt).sum((0, 1)) / (wt.sum() * w)).round(3).tolist())
Image.fromarray((np.sqrt(a / 4) * 255 + .5 + (np.random.default_rng(1).random(a.shape) - .5) * .8).clip(0, 255).astype('u1')).save(f'../img/sky-{S}.webp', quality=88, method=4)
