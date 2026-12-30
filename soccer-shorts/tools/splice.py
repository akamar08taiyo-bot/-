#!/usr/bin/env python3
"""Put a newly drawn stretch into a finished film whose key pictures lie anywhere (the long films, encoded in one go). Only the pieces between the nearest key pictures are encoded again; the rest is copied.
usage: python3 tools/splice.py <old film.mp4> <new stretch.mp4> <first picture of the stretch in the film> <sound.wav | -> <out.mp4> [maxrate 16M]      (- = keep the old sound)"""
import os, subprocess as sp, sys
old, new, a, snd, out = sys.argv[1:6]; a = int(a); mx = sys.argv[6] if len(sys.argv) > 6 else '16M'; d = out + '.splice'; os.makedirs(d, exist_ok=True)
run = lambda *c: sp.run(['nice', 'ffmpeg', '-v', 'error', '-y', *map(str, c)], check=True); probe = lambda *c: sp.run(['ffprobe', '-v', 'error', '-select_streams', 'v', *c], capture_output=True, text=True).stdout
count = lambda f: int(probe('-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f).strip().strip(','))
N, n = count(old), count(new); b = a + n; K = [round(float(v.split(',')[0]) * 30) for v in probe('-skip_frame', 'nokey', '-show_entries', 'frame=pts_time', '-of', 'csv=p=0', old).split()]
k0 = max(k for k in K if k <= a); k1 = min([k for k in K if k >= b] + [N]); print(f'pictures {a}-{b} of {N}, encoded again {k0}-{k1}')
if k0: run('-i', old, '-frames:v', k0, '-c', 'copy', '-an', f'{d}/0.mp4')
if k1 < N: run('-ss', f'{k1 / 30:.6f}', '-i', old, '-c', 'copy', '-an', f'{d}/2.mp4')
parts, f = [], []
if a > k0: parts += ['[h]']; f += [f'[0:v]trim=end_frame={a - k0},setpts=PTS-STARTPTS,setsar=1,format=yuv420p[h]']
parts += ['[m]']; f += ['[1:v]setpts=PTS-STARTPTS,setsar=1,format=yuv420p[m]']
if k1 > b: parts += ['[t]']; f += [f'[2:v]trim=end_frame={k1 - b},setpts=PTS-STARTPTS,setsar=1,format=yuv420p[t]']
run('-ss', f'{k0 / 30:.6f}', '-i', old, '-i', new, '-ss', f'{b / 30:.6f}', '-i', old, '-filter_complex', ';'.join(f) + f";{''.join(parts)}concat=n={len(parts)}:v=1[o]", '-map', '[o]', '-an', '-r', 30, '-c:v', 'libx264', '-preset', 'faster', '-crf', 18, '-maxrate', mx, '-bufsize', '24M', f'{d}/1.mp4')
L = [x for x in ('0', '1', '2') if os.path.exists(f'{d}/{x}.mp4')]; want = {'0': k0, '1': k1 - k0, '2': N - k1}
for x in L:
    if count(f'{d}/{x}.mp4') != want[x]: raise SystemExit(f'piece {x}: {count(f"{d}/{x}.mp4")} pictures instead of {want[x]}')
open(f'{d}/list.txt', 'w').write('\n'.join(f"file '{x}.mp4'" for x in L)); run('-f', 'concat', '-safe', 0, '-i', f'{d}/list.txt', '-i', old if snd == '-' else snd, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', *(['-c:a', 'copy'] if snd == '-' else ['-c:a', 'aac', '-b:a', '256k']), '-movflags', '+faststart', out)
print('wrote', out, count(out), 'of', N, 'pictures'); sp.run(['rm', '-r', d])
