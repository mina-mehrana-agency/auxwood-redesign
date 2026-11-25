# Turns the Blender/Cycles cabinet render (repo auxwood-kitchen-scroll, workflow "cabinet") into the home
# page's frames: public/cabinet/f###.webp + shadow.webp + meta.json, and the still for phones /
# reduced motion (public/hero/cabinet-workshop.webp = the assembled cabinet at rest).
#   gh run download <run id> -R mina-mehrana-agency/auxwood-kitchen-scroll -D <dir>
#   python tools/build-cabinet.py <dir>
import glob
import json
import os
import sys

from PIL import Image

src = sys.argv[1]
out = os.path.join(os.path.dirname(__file__), '..', 'public', 'cabinet')
os.makedirs(out, exist_ok=True)
files = {os.path.basename(p): p for p in glob.glob(os.path.join(src, '**', '*.png'), recursive=True)}
metas = glob.glob(os.path.join(src, '**', 'meta.json'), recursive=True)
meta = json.load(open(metas[0]))
intro = meta['intro']
total = 0
px = None
for name, path in sorted(files.items()):
    im = Image.open(path).convert('RGBA')
    px = px or im.width
    stem = name[:-4]
    n = int(stem[1:]) if stem.startswith('f') else None
    # the arrival moves fast (motion blur hides detail): a little lighter; the scroll frames stay crisp;
    # shadow layers (s###) are soft: low quality is enough
    q = 70 if n is not None and n < intro else (60 if stem.startswith('s') else 82)
    dest = os.path.join(out, stem + '.webp')
    im.save(dest, 'WEBP', quality=q, alpha_quality=80, method=6)
    total += os.path.getsize(dest)
    if n == intro:
        # phones / reduced motion: the assembled cabinet at rest, cropped round it, the floor shadow fading out
        bx = meta['frames'][str(intro)]['box']
        W0, H0 = im.size
        x0, y0, x1, y1 = bx[0] * W0, bx[1] * H0, bx[2] * W0, bx[3] * H0
        mx, my = (x1 - x0) * 0.22, (y1 - y0) * 0.12
        box = (int(max(0, x0 - mx)), int(max(0, y0 - my)), int(min(W0, x1 + mx)), int(min(H0, y1 + my * 1.6)))
        crop = im.crop(box)
        w, h = crop.size
        fade = Image.new('L', (w, h), 255)
        px_ = fade.load()
        edge = int(w * 0.16)
        for x in range(w):
            a = min(1.0, x / edge, (w - 1 - x) / edge)
            for y in range(h):
                px_[x, y] = int(255 * max(0.0, a))
        r, g, b, al = crop.split()
        from PIL import ImageChops
        crop.putalpha(ImageChops.multiply(al, fade))
        crop.save(os.path.join(out, '..', 'hero', 'cabinet-workshop.webp'), 'WEBP', quality=84, alpha_quality=85, method=6)
meta['px'] = px
meta['size'] = px
json.dump(meta, open(os.path.join(out, 'meta.json'), 'w'), separators=(',', ':'))
print(len(files), 'frames', round(total / 1e6, 2), 'MB')
