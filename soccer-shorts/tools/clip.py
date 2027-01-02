#!/usr/bin/env python3
"""Real MOVING pictures inside the film: a few seconds of a video that may be used (free licence, own footage, or with permission) become numbered pictures which the engine draws like a photo.

  python3 -I tools/clip.py data/clips.json <folder with the videos> <photo set folder> [--only a,b] [--sheet out.jpg]

data/clips.json holds, for every clip:
  file, from / to       seconds of the video
  crop                  [x, y, w, h] in pixels of the video (black bars and burnt-in subtitles off), or a camera move: [[second of the video, x, y, w, h], ...] (eased between the keys, all with the same shape)
  steady                0..1: takes the shaking of the hand out (the frame then follows what stands still, measured inside track [x0, y0, x1, y1], pixels of the video; default the whole picture)
  width 1080, fps 30, denoise 0..3, sharp 0..1.5
  slow 2                real slow motion: the pictures in between are worked out from the movement (about 20 s of computing for one second); look at them, hands and faces can tear
  and who made it: name, en, day, by, licence, page, source.  Only framing, light and colour change.
  hide                  [[picture no., x, y, radius], ...] in pixels of the written pictures: softens a child's face there (keys from tools/hideface.py)
Writes <id>_001.jpg ... and <id>.json.  In the scene:  photos: [[from, to, 'endrick', { box: [0, 505, 1080, 1415], look: [x, y], push: .05 }], ...]"""
import argparse, json, os, re, subprocess, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d


def shift(a, b):
    """how far picture b has moved against picture a (phase correlation, part of a pixel)"""
    w = np.outer(np.hanning(a.shape[0]), np.hanning(a.shape[1])); A, B = np.fft.rfft2((a - a.mean()) * w), np.fft.rfft2((b - b.mean()) * w); R = B * np.conj(A); r = np.fft.irfft2(R / (np.abs(R) + 1e-3 * np.abs(R).max()), a.shape); y, x = np.unravel_index(r.argmax(), r.shape)
    def sub(l, c, r_): d = l - 2 * c + r_; return 0. if abs(d) < 1e-12 else .5 * (l - r_) / d
    H, W = r.shape; dy = y + sub(r[(y - 1) % H, x], r[y, x], r[(y + 1) % H, x]); dx = x + sub(r[y, (x - 1) % W], r[y, x], r[y, (x + 1) % W]); return (dx - W if dx > W / 2 else dx), (dy - H if dy > H / 2 else dy)


def main():
    p = argparse.ArgumentParser(); p.add_argument('list'); p.add_argument('src'); p.add_argument('out'); p.add_argument('--only'); p.add_argument('--sheet'); o = p.parse_args()
    L = json.load(open(o.list, encoding='utf-8')); os.makedirs(o.out, exist_ok=True)
    for k in (o.only.split(',') if o.only else [k for k in L if k != '_']):
        c = L[k]; f = os.path.join(o.src, c['file']); fps, w = c.get('fps', 30), c.get('width', 1080)
        if not os.path.isfile(f): sys.exit(f'{f} is missing')
        s = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'json', f], capture_output=True, text=True, check=True).stdout)['streams'][0]; W, H = s['width'], s['height']
        keys = c.get('crop') or [0, 0, W, H]; keys = keys if isinstance(keys[0], list) else [[c['from'], *keys]]; ch = keys[0][4]; h = 2 * round(w * ch / keys[0][3] / 2)
        for n in os.listdir(o.out):
            if re.fullmatch(re.escape(k) + r'_\d{3}\.jpg', n): os.remove(os.path.join(o.out, n))
        dn = c.get('denoise', 1.5); sl = c.get('slow', 1); r = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '2', '-ss', str(c['from']), '-t', f"{c['to'] - c['from'] + (.14 if sl > 1 else 0):.3f}", '-i', f, '-an', '-vf', (f'minterpolate=fps={fps * sl:g}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1:scd=none,setpts={sl}*PTS,' if sl > 1 else '') + f'fps={fps}' + (f',hqdn3d={dn}:{dn * .75:.2f}:{dn * 2}:{dn * 2}' if dn else ''), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
        F = np.frombuffer(r, np.uint8).reshape(-1, H, W, 3); F = F[:round((c['to'] - c['from']) * sl * fps)] if sl > 1 else F; n = len(F); D = np.zeros((n, 2))
        if c.get('steady'):
            x0, y0, x1, y1 = c.get('track') or [0, 0, W, H]; q = 3; g = [np.asarray(Image.fromarray(i[y0:y1, x0:x1]).convert('L').resize(((x1 - x0) // q, (y1 - y0) // q), Image.BOX), np.float32) for i in F]
            for i in range(1, n): d = shift(g[i - 1], g[i]); D[i] = D[i - 1] + np.array(d) * q
            slow = np.stack([gaussian_filter1d(D[:, j], fps * .5, mode='nearest') for j in (0, 1)], 1); D = D * c['steady'] + (1 - c['steady']) * slow * 0
        def frame(t):
            a = keys[0]
            for b in keys[1:]:
                if t < b[0]: u = np.clip((t - a[0]) / (b[0] - a[0]), 0, 1); u = u * u * (3 - 2 * u); return [a[j] + (b[j] - a[j]) * u for j in range(1, 5)]
                a = b
            return a[1:]
        lost = 0
        for i in range(n):
            x, y, cw, ch_ = frame(c['from'] + i / fps / sl); x += D[i, 0]; y += D[i, 1]; X, Y = np.clip(x, 0, W - cw), np.clip(y, 0, H - ch_); lost = max(lost, abs(X - x), abs(Y - y)); im = Image.fromarray(F[i]).resize((w, h), Image.LANCZOS, box=(X, Y, X + cw, Y + ch_)); sh = c.get('sharp', .6)
            if sh:
                from PIL import ImageFilter
                im = im.filter(ImageFilter.UnsharpMask(radius=2.2, percent=int(sh * 100), threshold=1))
            if (H_ := c.get('hide')) and H_[0][0] <= i + 1 <= H_[-1][0]:   # a child's face is softened: [[picture, x, y, radius], ...] from tools/hideface.py
                from PIL import ImageDraw, ImageFilter
                fx, fy, fr = (float(np.interp(i + 1, [q[0] for q in H_], [q[j] for q in H_])) for j in (1, 2, 3)); m = Image.new('L', im.size); ImageDraw.Draw(m).ellipse([fx - fr, fy - fr * 1.1, fx + fr, fy + fr * 1.1], fill=255)
                im.paste(im.filter(ImageFilter.GaussianBlur(fr * .3)), (0, 0), m.filter(ImageFilter.GaussianBlur(fr * .12)))
            im.save(os.path.join(o.out, f'{k}_{i + 1:03d}.jpg'), quality=91)
        json.dump({'clip': 1, 'n': n, 'fps': fps, 'w': w, 'h': h, 'name': c.get('name', ''), 'en': c.get('en', ''), 'layers': []}, open(os.path.join(o.out, f'{k}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
        print(f'{k}: {n} pictures {w}x{h} = {n / fps:.2f} s   moved {np.ptp(D[:, 0]):.0f} x {np.ptp(D[:, 1]):.0f} px, out of the picture by {lost:.0f} px   {c.get("licence")}   {c.get("by")}')
        if o.sheet: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(fps), '-i', os.path.join(o.out, f'{k}_%03d.jpg'), '-vf', 'fps=6,scale=216:-2,tile=9x3', '-frames:v', '1', o.sheet.replace('%', k)], check=True)


if __name__ == '__main__': main()
