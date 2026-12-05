"""
Turns the hall renders into the web assets. Runs in Blender for its image IO and numpy:

  blender -b --factory-startup -P scripts/hall/finish_hall.py -- src=DIR

DIR/hi holds base.png at full size; DIR/lo holds base.png and lit-1..6.png at a smaller size.
Writes src/assets/hall/hall-{small,large}.webp, one light layer per door (lit minus base,
cropped to where it changes, meant to be added on top with `mix-blend-mode: plus-lighter`),
and src/data/hall.json with where everything sits, as fractions of the image.
"""

import bpy
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
args = dict(a.split('=', 1) for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []))
SRC = os.path.abspath(args['src'])
ASSETS = os.path.join(ROOT, 'src', 'assets', 'hall')
DATA = os.path.join(ROOT, 'src', 'data', 'hall.json')
SMALL_W = int(args.get('small', 2400))
QUALITY = int(args.get('quality', 80))
# Differences under this (out of 1) are render noise, not light.
NOISE = float(args.get('noise', 4 / 255))
os.makedirs(ASSETS, exist_ok=True)


def load(path):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = 'Non-Color'  # keep the display-encoded values as they are
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[::-1, :, :3]  # top row first


def save(arr, path, quality=QUALITY):
    h, w, _ = arr.shape
    img = bpy.data.images.new('out', w, h, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(arr, 0, 1)
    img.pixels.foreach_set(rgba[::-1].ravel())
    img.file_format = 'WEBP'
    img.filepath_raw = path
    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = quality
    scene.render.image_settings.color_mode = 'RGB'
    img.save(filepath=path, quality=quality)
    bpy.data.images.remove(img)
    print('wrote', path, os.path.getsize(path) // 1024, 'KB')


def resize(arr, w):
    """Box-filters down to width w (by an integer-ish factor, good enough for halving)."""
    h0, w0, _ = arr.shape
    h = round(h0 * w / w0)
    ys = (np.arange(h + 1) * h0 / h).astype(int)
    xs = (np.arange(w + 1) * w0 / w).astype(int)
    c = np.cumsum(np.cumsum(np.pad(arr, ((1, 0), (1, 0), (0, 0))), 0), 1)
    tot = c[ys[1:]][:, xs[1:]] - c[ys[:-1]][:, xs[1:]] - c[ys[1:]][:, xs[:-1]] + c[ys[:-1]][:, xs[:-1]]
    area = np.outer(np.diff(ys), np.diff(xs))[:, :, None]
    return tot / area


for f in os.listdir(ASSETS):
    os.remove(os.path.join(ASSETS, f))

hi = load(os.path.join(SRC, 'hi', 'base.png'))
H, W, _ = hi.shape
save(hi, os.path.join(ASSETS, 'hall-large.webp'))
save(resize(hi, SMALL_W), os.path.join(ASSETS, 'hall-small.webp'))
del hi

meta = json.load(open(os.path.join(SRC, 'lo', 'hall-meta.json')))
base = load(os.path.join(SRC, 'lo', 'base.png'))
lh, lw, _ = base.shape
for i, door in enumerate(meta['doors']):
    lit = load(os.path.join(SRC, 'lo', f'lit-{i + 1}.png'))
    diff = np.clip(lit - base - NOISE, 0, 1)
    mask = diff.max(axis=2) > 1 / 255
    ys, xs = np.nonzero(mask)
    pad = 4
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, lh)
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, lw)
    name = f'light-{i + 1}.webp'
    save(diff[y0:y1, x0:x1], os.path.join(ASSETS, name), quality=QUALITY + 5)
    door['light'] = {
        'file': name,
        'x': round(x0 / lw, 5), 'y': round(y0 / lh, 5),
        'w': round((x1 - x0) / lw, 5), 'h': round((y1 - y0) / lh, 5),
    }

out = {
    '$comment': 'Written by scripts/hall/finish_hall.py from the Blender render. Points are fractions of the image, from the top left.',
    'width': W,
    'height': H,
    'smallWidth': SMALL_W,
    'doors': meta['doors'],
    'piece': meta['piece'],
    'model': meta['model'],
}
with open(DATA, 'w') as fh:
    json.dump(out, fh, indent=1)
print('wrote', DATA)
