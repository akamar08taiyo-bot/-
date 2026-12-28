#!/usr/bin/env python3
"""Draw only the changed stretches of a finished film again and put them into the old picture without re-encoding the rest.
usage: Q="en=1" PAR=4 CHUNK=60 CRF=17 python3 tools/patch.py <scene> <old picture.mp4> <new picture.mp4> 0-4,6-14,50-56      (seconds; multiples of 2, because every 2-second piece of the old film begins with a key picture)"""
import json, os, subprocess as sp, sys
scene, old, out, spans = sys.argv[1:5]; here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); G = 60
dur = json.load(open(f'{here}/data/{scene}.timeline.json'))['dur']; N = round(dur * 30); d = out + '.patch'; os.makedirs(d, exist_ok=True)
count = lambda f: int(sp.run(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.strip().strip(','))
if count(old) != N: raise SystemExit(f'the old film has {count(old)} pictures, the timeline {N}: same length needed')
S = sorted([round(float(v) * 30) for v in s.split('-')] for s in spans.split(','))
parts = []; at = 0
for a, b in S:
    b = min(b, N)
    if a % G or (b % G and b != N) or a < at: raise SystemExit(f'{a / 30}-{b / 30}: multiples of 2 s, in order')
    if a > at: parts.append(('old', at, a))
    parts.append(('new', a, b)); at = b
if at < N: parts.append(('old', at, N))
new = [(x, y) for w, x, y in parts if w == 'new']; base = f'{d}/n.mp4'; size = ['1920', '1080'] if os.environ.get('WIDE') else ['1080', '1920']
if not all(os.path.exists(f'{base}.{i}.mp4') for i in range(len(new))): sp.run(['node', f'{here}/tools/render.cjs', scene, 'video', os.path.abspath(base), *size, ','.join(f'{x / 30:g}-{y / 30:g}' for x, y in new)], check=True, cwd=here, env={'PAR': '4', 'CHUNK': '30', **os.environ})
L = []; i = 0
for k, (w, a, b) in enumerate(parts):
    if w == 'new': f = f'{base}.{i}.mp4'; i += 1
    else: f = f'{d}/{k:03d}.mp4'; sp.run(['ffmpeg', '-v', 'error', '-y', *(['-ss', f'{a / 30:.6f}'] if a else []), '-i', old, '-frames:v', str(b - a), '-c', 'copy', '-an', f], check=True)
    L.append(f)
    if count(f) != b - a: raise SystemExit(f'{f}: {count(f)} pictures instead of {b - a}')
open(f'{d}/list.txt', 'w').write('\n'.join(f"file '{os.path.abspath(f)}'" for f in L)); sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{d}/list.txt', '-c', 'copy', '-movflags', '+faststart', out], check=True)
print('wrote', out, count(out), 'of', N, 'pictures')
