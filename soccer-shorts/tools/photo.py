#!/usr/bin/env python3
"""Real photographs as moving cards: takes the people out of a photo so that the camera can move past them (background, people and ball lie at different depths).

  python3 tools/photo.py data/photos.json <folder with the originals> <out folder> [--model isnet.onnx] [--only a,b]

data/photos.json holds, for every photo, the file, who took it, the licence, the page it comes from and (in pixels of the original):
  face [x,y]            the middle of the face: this point is placed on the page by the film
  parts {"name": [[x,y],...]}   polygons that split the cut-out into single people (what lies in no polygon stays in "main")
  claim {name: [r,g,b]} his shirt colour: slivers of it beside the polygon are given to him
  behind [names]        parts that stand behind the others: they are continued a little under their neighbours, so that no gap opens when the camera moves
  ball [x,y,r]          a ball that gets a layer of its own
  pad [l,t,r,b]         room added around the photo (blurred background only), for heads that touch the edge
  erase [[x,y,r],...]   spots of background that the cut-out took for a part of the man
  denoise e             picture noise is taken out before enlarging (guided filter, .0005 gentle to .004 strong); edges stay
  soft {name: px}       his light runs softly into his neighbours (px of the original) instead of ending at the polygon; the others keep their place under him
  trim px               takes a thin rim off the cut-out (px of the original): the light line that a camera's sharpening leaves around dark hair before bright grass
  hair [polygon,...]    round dark hair before a brighter background: between the locks the cut-out is worked out again from the brightness (hair = dark), so that no coloured scraps of the old background shine there; the skin must stay outside the polygons;  hairband px = how deep from the outline (70)
  spill [polygon,...]   a strongly coloured background that shines through gaps between hair and skin (red stand beside the temple): what has its colour becomes transparent, its tint on dark hair goes; skin and hair may lie inside the polygons
  add / cut [polygon,...]   parts of the man that the cut-out missed (dark hair before a dark crowd) / things that do not belong to him
Writes <id>_bg.jpg, <id>_<part>.webp (with transparency) and <id>.json.  Nothing about a face or a body is changed: only cropping, light, colour and the blur of the background.
The cut-out model is ISNet (MIT licence); references/photos.md of the skill says where it comes from."""
import argparse, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, grey_erosion, uniform_filter, binary_dilation, distance_transform_edt, label, zoom


def matte(im, model):
    import onnxruntime as ort
    s = ort.InferenceSession(model, providers=['CPUExecutionProvider'])
    a = (np.asarray(im.resize((1024, 1024), Image.BILINEAR), np.float32) - 128) / 256
    o = s.run([s.get_outputs()[0].name], {s.get_inputs()[0].name: a.transpose(2, 0, 1)[None]})[0][0, 0]
    m = np.asarray(Image.fromarray((np.clip(o, 0, 1) * 255).astype('uint8')).resize(im.size, Image.BICUBIC), np.float32) / 255
    return np.clip((m - .10) / .80, 0, 1)


def denoise(im, eps, r=4):
    """guided filter on brightness, twice as wide on colour: noise goes, edges stay"""
    c = np.asarray(im.convert('YCbCr'), np.float32) / 255; g = c[..., 0]
    def run(x, r, e):
        u = lambda v: uniform_filter(v, 2 * r + 1); mg, mx = u(g), u(x); a = (u(g * x) - mg * mx) / (u(g * g) - mg * mg + e); return u(a) * g + u(mx - a * mg)
    out = np.stack([run(g, r, eps), run(c[..., 1], 3 * r, eps * 2), run(c[..., 2], 3 * r, eps * 2)], -1)
    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype('uint8'), 'YCbCr').convert('RGB')


def fill(rgb, hole):
    """background behind the people: colours flow in from outside, coarse to fine"""
    known = (~hole).astype(np.float32); out = np.zeros_like(rgb); w = np.zeros(rgb.shape[:2], np.float32)
    for s in (2, 5, 12, 28, 64, 150, 340):
        k = gaussian_filter(known, s); c = np.stack([gaussian_filter(rgb[..., i] * known, s) for i in range(3)], -1) / np.maximum(k, 1e-4)[..., None]
        g = np.clip(k * 6, 0, 1) * (1 - w); out += c * g[..., None]; w += g
    return np.where(hole[..., None], out / np.maximum(w, 1e-4)[..., None], rgb)


def zone(im, mt, polys, g=260):
    """a piece of the picture around the polygons: its box, colours, cut-out, the background colour filled in behind the man, and the polygons as a soft mask"""
    W, H = im.size; xs = [x for p in polys for x, _ in p]; ys = [y for p in polys for _, y in p]; x0, y0, x1, y1 = int(max(0, min(xs) - g)), int(max(0, min(ys) - g)), int(min(W, max(xs) + g)), int(min(H, max(ys) + g))
    c = np.asarray(im.crop((x0, y0, x1, y1)), np.float32) / 255; m = mt[y0:y1, x0:x1].copy(); q = 2; hole = binary_dilation(m > .03, iterations=10)
    sm = np.stack([zoom(c[..., i], 1 / q, order=1) for i in range(3)], -1); hs = zoom(hole.astype(np.float32), 1 / q, order=1)[:sm.shape[0], :sm.shape[1]] > .02; b = fill(sm, hs); b = np.stack([gaussian_filter(b[..., i], 6) for i in range(3)], -1); b = np.asarray(Image.fromarray((np.clip(b, 0, 1) * 255).astype('uint8')).resize((x1 - x0, y1 - y0), Image.BICUBIC), np.float32) / 255
    M = Image.new('L', (x1 - x0, y1 - y0), 0); d = ImageDraw.Draw(M); [d.polygon([(x - x0, y - y0) for x, y in p], fill=255) for p in polys]; return (x0, y0, x1, y1), c, m, b, gaussian_filter(np.asarray(M, np.float32) / 255, 8)


def lum(v): return (v * [.30, .59, .11]).sum(-1)


def hairkey(im, mt, polys, band):
    """difference matte along the outline of dark hair: how far is a pixel from the background colour towards black"""
    (x0, y0, x1, y1), c, m, b, z = zone(im, mt, polys); B, C, F = lum(b), lum(c), .055; key = np.clip((B - C) / np.maximum(B - F, .05), 0, 1)
    key = np.clip((key - .22) / .50, 0, 1); key = np.where(B < .16, 1, key); deep = distance_transform_edt(m > .5); keep = np.clip((deep - band * .45) / (band * .55), 0, 1); a = m * (keep + (1 - keep) * key)
    a = m * (1 - z) + a * z; lab, n = label(a > .10); size = np.bincount(lab.ravel()); size[0] = 0; loose = (size < size.max() * .02) & (size > 0)       # crumbs that hang in the air beside the head
    a = np.where(gaussian_filter(binary_dilation(loose[lab], iterations=5).astype(np.float32), 1.2) * (z > .4) > .5, 0, a); mt = mt.copy(); mt[y0:y1, x0:x1] = a
    w = z * (1 - keep) * (1 - np.clip((C - .34) / .16, 0, 1)); g_ = C[..., None]; c = g_ + (c - g_) * (1 - .82 * w)[..., None]; im = im.copy(); im.paste(Image.fromarray((np.clip(c, 0, 1) * 255).round().astype('uint8')), (x0, y0)); return im, mt      # single dark hairs take on the colour of the old background: made neutral


def spillkey(im, mt, polys, lo=.42, hi=.78):
    """a strongly coloured background seen through gaps between hair and skin: how much of ITS colour is in a pixel?  Much = transparent; a tint on dark hair is taken out"""
    (x0, y0, x1, y1), c, m, b, z = zone(im, mt, polys); cb, cc = b - lum(b)[..., None], c - lum(c)[..., None]; q = gaussian_filter((cc * cb).sum(-1) / np.maximum((cb * cb).sum(-1), 2e-3), .8); t = np.clip((q - lo) / (hi - lo), 0, 1); a = m * (1 - t * t * (3 - 2 * t))
    dark = 1 - np.clip((lum(c) - .26) / .24, 0, 1); c2 = np.clip(c - cb * (np.clip(q, 0, 1) * dark * z)[..., None], 0, 1)
    mt = mt.copy(); mt[y0:y1, x0:x1] = m * (1 - z) + a * z; im = im.copy(); im.paste(Image.fromarray((c2 * 255).round().astype('uint8')), (x0, y0)); return im, mt


def sat(c, k):
    l = (c * [.30, .59, .11]).sum(-1, keepdims=True); return l + (c - l) * k


def curve(c, k):
    """soft contrast around the middle"""
    return np.clip(c + k * (c - .5) * (1 - np.abs(2 * c - 1)) * 1.6 * .5, 0, 1)


def main():
    p = argparse.ArgumentParser(); p.add_argument('cfg'); p.add_argument('raw'); p.add_argument('out'); p.add_argument('--model', default='work/cutout/models_medium.onnx'); p.add_argument('--only'); a = p.parse_args()
    cfg = json.load(open(a.cfg, encoding='utf-8')); os.makedirs(a.out, exist_ok=True)
    for id_, o in cfg.items():
        if id_.startswith('_') or (a.only and id_ not in a.only.split(',')): continue
        im = Image.open(os.path.join(a.raw, o['file'])).convert('RGB')
        if 'crop' in o: im = im.crop(o['crop'])
        k = o.get('scale') or max(1, 1900 / im.height); k = min(k, 2.4)          # enough pixels for a tall page
        mt = None if o.get('whole') else matte(im, a.model)
        if 'pad' in o:                                                             # the room around it is the background mirrored and blurred
            l, t, r, b = o['pad']; q = np.asarray(im, np.float32); q = np.pad(q, ((t, b), (l, r), (0, 0)), 'symmetric'); mt = np.pad(mt, ((t, b), (l, r))); im = Image.fromarray(q.astype('uint8')); outside = np.ones(q.shape[:2], bool); outside[t:q.shape[0] - b, l:q.shape[1] - r] = False
            mir = np.pad(matte(im.crop((l, t, im.width - r, im.height - b)), a.model), ((t, b), (l, r)), 'symmetric') > .02
            for key in ('face',): o[key] = [o[key][0] + l, o[key][1] + t]
            if 'ball' in o: o['ball'] = [o['ball'][0] + l, o['ball'][1] + t, o['ball'][2]]
            o['parts'] = {n: [[x + l, y + t] for x, y in v] for n, v in o.get('parts', {}).items()}; o['erase'] = [[x + l, y + t, r_] for x, y, r_ in o.get('erase', [])]
        else: outside = mir = None
        for key in ('add', 'cut'):
            for poly in o.get(key, []):
                dx, dy = o.get('pad', [0, 0])[:2]; M = Image.new('L', (mt.shape[1] * 2, mt.shape[0] * 2), 0); ImageDraw.Draw(M).polygon([((x + dx) * 2, (y + dy) * 2) for x, y in poly], fill=255); pm = gaussian_filter(np.asarray(M.resize((mt.shape[1], mt.shape[0]), Image.BOX), np.float32) / 255, 1.1)
                mt = np.maximum(mt, pm) if key == 'add' else mt * (1 - pm)
        if o.get('hair'): im, mt = hairkey(im, mt, o['hair'], o.get('hairband', 70))
        if o.get('spill'): im, mt = spillkey(im, mt, o['spill'])
        if o.get('erase'):
            yy, xx = np.mgrid[0:mt.shape[0], 0:mt.shape[1]]
            for x, y, r_ in o['erase']: mt = mt * np.clip((np.hypot(xx - x, yy - y) - r_) / 3, 0, 1)
        size = (round(im.width * k), round(im.height * k)); up_ = lambda v: np.asarray(Image.fromarray((np.clip(v, 0, 1) * 255).astype('uint8')).resize(size, Image.BICUBIC), np.float32) / 255
        m = None if mt is None else up_(mt)
        if m is not None and o.get('trim'): r = max(1, round(o['trim'] * k)); yy, xx = np.mgrid[-r:r + 1, -r:r + 1]; m = gaussian_filter(grey_erosion(m, footprint=np.hypot(xx, yy) <= r + .2), .9)
        if o.get('denoise'): im = denoise(im, o['denoise'])
        big = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); rgb = np.asarray(big, np.float32) / 255; H, W = rgb.shape[:2]
        # clearer skin, cloth and grass without touching shapes: a little local contrast, then sharpening of what enlarging made soft
        det = rgb - np.stack([gaussian_filter(rgb[..., i], 26) for i in range(3)], -1); fine = rgb - np.stack([gaussian_filter(rgb[..., i], 1.5 * k ** .5) for i in range(3)], -1)
        fg = np.clip(rgb + .16 * det + .55 * fine, 0, 1); fg = curve(sat(fg, 1.04), .30)
        layers = {}; meta = {'w': W, 'h': H, 'k': k, 'face': [v * k for v in o['face']], 'layers': []}
        if m is not None:
            hole = binary_dilation(m > .03, iterations=int(7 * k)) if mir is None else binary_dilation((m > .03) | (up_((mir & outside).astype(np.float32)) > .1), iterations=int(7 * k)); q = 4                               # filled at a quarter of the size, the background is out of focus anyway
            sm = np.stack([zoom(rgb[..., i], 1 / q, order=1) for i in range(3)], -1); hs = zoom(hole.astype(np.float32), 1 / q, order=1) > .02; hs = hs[:sm.shape[0], :sm.shape[1]]
            f = fill(sm, hs); f = np.stack([gaussian_filter(f[..., i], 2.2) for i in range(3)], -1); f = np.asarray(Image.fromarray((np.clip(f, 0, 1) * 255).astype('uint8')).resize((W, H), Image.BICUBIC), np.float32) / 255
            soft = gaussian_filter(hole.astype(np.float32), 5 * k)[..., None]; b0 = np.stack([gaussian_filter(rgb[..., i], 2.0 * k) for i in range(3)], -1); bg = b0 * (1 - soft) + f * soft
            # edge colours come from inside the person, not from the background
            ed = m > .97; e = gaussian_filter(ed.astype(np.float32), 3.0); inn = np.stack([gaussian_filter(fg[..., i] * ed, 3.0) for i in range(3)], -1) / np.maximum(e, 1e-3)[..., None]; mix = np.clip((.97 - m) / .5, 0, 1)[..., None] * (e > .02)[..., None]; fg = fg * (1 - mix) + inn * mix
            rest = m.copy(); colour = {}; ballc = None
            if 'ball' in o:
                bx, by, r = [v * k for v in o['ball']]; yy, xx = np.mgrid[0:H, 0:W]; d = np.hypot(xx - bx, yy - by); bm = np.clip((r - d) / 1.6 + .5, 0, 1); layers['ball'] = bm
                hb = d < r + 2.5 * k; x0, x1, y0, y1 = int(max(0, bx - 2.2 * r)), int(min(W, bx + 2.2 * r)), int(max(0, by - 2.2 * r)), int(min(H, by + 2.2 * r)); ballc = fg.copy(); fg[y0:y1, x0:x1] = fill(np.where(m[..., None] > .5, fg, 0)[y0:y1, x0:x1], (hb | (m < .5))[y0:y1, x0:x1]) * hb[y0:y1, x0:x1, None] + fg[y0:y1, x0:x1] * (1 - hb[y0:y1, x0:x1, None])   # what is behind the ball: the colours around it
            for n, poly in o.get('parts', {}).items():
                M = Image.new('L', (W, H), 0); ImageDraw.Draw(M).polygon([(x * k, y * k) for x, y in poly], fill=255); pm = np.asarray(M, np.float32) / 255
                if n in o.get('claim', {}):                                        # slivers of his shirt colour just outside the line belong to him as well
                    c0 = np.asarray(o['claim'][n], np.float32) / 255; near = binary_dilation(pm > .5, iterations=int(13 * k)) & (pm < .5); v = rgb / np.maximum(rgb.max(-1, keepdims=True), .05); pm = np.maximum(pm, near & (np.abs(v - c0 / c0.max()).max(-1) < .34) & (rgb.max(-1) > .22))
                if n in o.get('soft', {}):                                         # no line between him and the others: the outline comes from the cut-out alone, the border inside the group is a gradient
                    w_ = o['soft'][n] * k; out_ = binary_dilation(pm > .5, iterations=int(3 * w_)) & (m < .12); pm = gaussian_filter(((pm > .5) | out_).astype(np.float32), w_ / 2); layers[n] = m * pm; continue
                pm = gaussian_filter(pm.astype(np.float32), 1.0); rest = rest * (1 - pm)
                if n in o.get('behind', []):                                       # goes on for a hand's breadth under the man in front
                    own = (pm > .5) & (m > .5); q = 2; sm = np.stack([zoom(fg[..., i], 1 / q, order=1) for i in range(3)], -1); hs = zoom((~own).astype(np.float32), 1 / q, order=1) > .5; hs = hs[:sm.shape[0], :sm.shape[1]]; f = fill(sm, hs); f = np.asarray(Image.fromarray((np.clip(f, 0, 1) * 255).astype('uint8')).resize((W, H), Image.BICUBIC), np.float32) / 255
                    wide = gaussian_filter(binary_dilation(own, iterations=int(17 * k)).astype(np.float32), 3) * m; layers[n] = np.maximum(m * pm, wide * (1 - pm)); own3 = np.clip(pm, 0, 1)[..., None]; colour[n] = fg * own3 + f * (1 - own3)
                else: layers[n] = m * pm
            layers['main'] = rest
            for n in o.get('order', [x for x in [*o.get('behind', []), 'main', *[p_ for p_ in o.get('parts', {}) if p_ not in o.get('behind', [])], 'ball'] if x in layers]):
                A = layers[n]; ys, xs = np.where(A > .01)
                if len(xs) < 50: continue
                x0, x1, y0, y1 = max(0, xs.min() - 2), min(W, xs.max() + 3), max(0, ys.min() - 2), min(H, ys.max() + 3); c = (np.dstack([ballc if n == 'ball' else colour.get(n, fg), A])[y0:y1, x0:x1] * 255).round().astype('uint8'); Image.fromarray(c, 'RGBA').save(f'{a.out}/{id_}_{n}.webp', quality=93, method=4, exact=True); meta['layers'].append({'n': n, 'x': int(x0), 'y': int(y0), 'w': int(x1 - x0), 'h': int(y1 - y0)})
        else: bg = fg
        Image.fromarray((np.clip(bg, 0, 1) * 255).astype('uint8')).save(f'{a.out}/{id_}_bg.jpg', quality=92); meta.update({x: o[x] for x in ('name', 'en') if x in o}); meta['pad'] = o.get('pad', [0, 0])[:2]; json.dump(meta, open(f'{a.out}/{id_}.json', 'w'), ensure_ascii=False); print(id_, W, H, [(l['n'], l['w'], l['h']) for l in meta['layers']])


if __name__ == '__main__': main()
