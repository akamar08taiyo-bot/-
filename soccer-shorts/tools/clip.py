#!/usr/bin/env python3
"""Real MOVING pictures inside the film: a few seconds of a video that may be used (free licence, own footage, or with permission) become numbered pictures which the engine draws like a photo.

  python3 -I tools/clip.py data/clips.json <folder with the videos> <photo set folder> [--only a,b] [--sheet out.jpg]

data/clips.json holds, for every clip:  file, from / to (seconds of the video), crop [x, y, w, h] (pixels of the video, black bars off), width (of the pictures, default 1080), fps (30), denoise 0..3, sharp 0..1.5,
  and who made it: name, en, day, by, licence, page, source.  Only framing, light and colour change.
Writes <id>_001.jpg ... and <id>.json.  In the scene:  photos: [[from, to, 'endrick', { box: [0, 500, 1080, 1420], look: [x, y], push: .05 }], ...]"""
import argparse, json, os, re, subprocess, sys

a = argparse.ArgumentParser(); a.add_argument('list'); a.add_argument('src'); a.add_argument('out'); a.add_argument('--only'); a.add_argument('--sheet'); o = a.parse_args()
L = json.load(open(o.list, encoding='utf-8')); only = o.only.split(',') if o.only else [k for k in L if k != '_']; os.makedirs(o.out, exist_ok=True)
for k in only:
    c = L[k]; f = os.path.join(o.src, c['file']); fps, w = c.get('fps', 30), c.get('width', 1080)
    if not os.path.isfile(f): sys.exit(f'{f} is missing')
    x, y, cw, ch = c.get('crop') or [0, 0, *json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'json', f], capture_output=True, text=True, check=True).stdout)['streams'][0].values()]
    for n in os.listdir(o.out):
        if re.fullmatch(re.escape(k) + r'_\d{3}\.jpg', n): os.remove(os.path.join(o.out, n))
    d = c.get('denoise', 1.5); s = c.get('sharp', .6)
    vf = f"crop={cw}:{ch}:{x}:{y},fps={fps}" + (f',hqdn3d={d}:{d * .75:.2f}:{d * 2}:{d * 2}' if d else '') + f',scale={w}:-2:flags=lanczos' + (f',unsharp=7:7:{s}:5:5:0' if s else '')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(c['from']), '-t', f"{c['to'] - c['from']:.3f}", '-i', f, '-an', '-vf', vf, '-q:v', '3', os.path.join(o.out, f'{k}_%03d.jpg')], check=True)
    n = len([1 for q in os.listdir(o.out) if re.fullmatch(re.escape(k) + r'_\d{3}\.jpg', q)]); h = 2 * round(w * ch / cw / 2)
    json.dump({'clip': 1, 'n': n, 'fps': fps, 'w': w, 'h': h, 'name': c.get('name', ''), 'en': c.get('en', ''), 'layers': []}, open(os.path.join(o.out, f'{k}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'{k}: {n} pictures {w}x{h} = {n / fps:.2f} s   {c.get("licence")}   {c.get("by")}')
    if o.sheet: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(fps), '-i', os.path.join(o.out, f'{k}_%03d.jpg'), '-vf', 'fps=6,scale=270:-2,tile=6x3', '-frames:v', '1', o.sheet], check=True)
