"""Looks at a finished film the way a viewer would complain about it:  python3 tools/check_video.py <scene> <video> [--from s]
length and size, black or frozen pictures, sudden jumps that are not planned cuts, loudness.  Exit code 1 = something to look at."""
import json, os, re, subprocess, sys
import numpy as np
scene, f = sys.argv[1:3]; t0 = float(sys.argv[sys.argv.index('--from') + 1]) if '--from' in sys.argv else 0.
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); TL = json.load(open(f'{here}/data/{scene}.timeline.json')); bad = []
sh = lambda *a: subprocess.run(a, capture_output=True)
q = json.loads(sh('ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', f).stdout); v = next(s for s in q['streams'] if s['codec_type'] == 'video'); W, H = v['width'], v['height']; a, b = map(int, v['r_frame_rate'].split('/')); fps = a / b
w, h = (108, 192) if H > W else (192, 108); raw = sh('ffmpeg', '-v', 'error', '-i', f, '-vf', f'scale={w}:{h}:flags=area,format=gray', '-f', 'rawvideo', '-').stdout; X = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.float32); n = len(X)
print(f'{W}x{H}  {fps:g} fps  {n} pictures = {n / fps:.2f} s  (plan {TL["dur"]:.2f} s)  {os.path.getsize(f) / 1e6:.1f} MB')
if not t0 and abs(n / fps - TL['dur']) > .1 and '--part' not in sys.argv: bad.append('length differs from the plan')
black = [i for i in range(n) if X[i].mean() < 6]; d = np.abs(np.diff(X, axis=0)).mean((1, 2)); frozen = [i + 1 for i in range(n - 1) if d[i] < .012]
if black: bad.append('black pictures at ' + ' '.join(f'{t0 + i / fps:.2f}' for i in black[:12]))
if len(frozen) > 2: bad.append(f'{len(frozen)} pictures without any movement, first at {t0 + frozen[0] / fps:.2f}')
cuts = np.array(TL.get('cuts', [0])); med = np.array([np.median(np.r_[d[max(0, i - 6):i], d[i + 1:i + 7]]) for i in range(len(d))])
for i in np.where((d > 5) & (d > 3.2 * med))[0]:
    t = t0 + (i + 1) / fps
    if np.abs(cuts - t).min() > .07: bad.append(f'jump at {t:.2f} s (difference {d[i]:.1f}, usual {med[i]:.1f})')
if any(s['codec_type'] == 'audio' for s in q['streams']):
    e = sh('ffmpeg', '-hide_banner', '-i', f, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-').stderr.decode(); I = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', e)[-1]); P = float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', e)[-1]); print(f'loudness {I} LUFS, peak {P} dBFS')
    if not -15 < I < -13 or P > -.9: bad.append('loudness outside -14 LUFS / -1 dB')
print('\n'.join('LOOK: ' + b for b in bad) or 'nothing to complain about'); sys.exit(bool(bad))
