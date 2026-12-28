"""Find the beats and the quiet places of a piece of music, and cut it so that it falls on the picture.
look:   python3 tools/music.py work/audio/bgm/v4a.mp3
cut out python3 tools/music.py in.mp3 --drop 39.30 4 --to out.wav        (from 39.30 s, four beats less; the join is faded)
twice:  python3 tools/music.py in.mp3 --repeat 25.47 12 --to out.wav     (at 25.47 s it goes back twelve beats: the later lift comes later)
piece:  python3 tools/music.py in.mp3 --piece 41.78 45.40 --to out.wav   (for an opening, or played backwards while the film rewinds)
join:   python3 tools/music.py in.mp3 --join 0.05-2.65@0 3.45-37.5@2.60 40-49.09@44.00 --to out.wav
        (seconds of the music @ second of the film; pieces that touch are faded into each other, between the others there is silence)"""
import argparse, subprocess, numpy as np
a = argparse.ArgumentParser(); a.add_argument('f'); a.add_argument('--drop', nargs=2, type=float); a.add_argument('--piece', nargs=2, type=float); a.add_argument('--repeat', nargs=2, type=float); a.add_argument('--join', nargs='+'); a.add_argument('--to'); o = a.parse_args()
load = lambda sr, ch: np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', o.f, '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).reshape(-1, ch).astype(float)
x = load(16000, 1)[:, 0]; h = 160
lev = 20 * np.log10(np.sqrt(np.convolve(x ** 2, np.ones(1600) / 1600, 'same')[::h]) + 1e-6)
W = np.lib.stride_tricks.sliding_window_view(x, 1024)[::h] * np.hanning(1024); fl = np.maximum(0, np.diff(np.log1p(20 * np.abs(np.fft.rfft(W, axis=1))), axis=0)).sum(1); t = np.arange(len(fl)) * h / 16000 + .032
d = fl - fl.mean(); ac = np.correlate(d, d, 'full')[len(d) - 1:]; bpm = np.arange(60, 181, .5); score = [ac[int(round(6000 / b))] + .5 * ac[min(len(ac) - 1, int(round(12000 / b)))] for b in bpm]; B = bpm[int(np.argmax(score))]; beat = 60 / B
if o.drop or o.piece or o.repeat or o.join:
    SR = 48000; y = load(SR, 2)
    if o.join:
        J = []
        for q in o.join: r, at = q.split('@'); b, e = r.split('-'); J.append([float(b), float(e), float(at)])
        out = np.zeros((int((max(at + e - b for b, e, at in J) + .2) * SR), 2)); X = .03
        for i, (b, e, at) in enumerate(J):
            touch = i > 0 and abs(J[i - 1][2] + J[i - 1][1] - J[i - 1][0] - at) < .002; nxt = i < len(J) - 1 and abs(at + e - b - J[i + 1][2]) < .002
            lead, tail = (X if touch else 0), (X if nxt else 0); p = y[max(0, int((b - lead) * SR)):int((e + tail) * SR)].copy(); f0, f1 = int((2 * X if touch else .003) * SR), int((2 * X if nxt else .08) * SR)
            p[:f0] *= np.sqrt(np.linspace(0, 1, f0))[:, None]; p[-f1:] *= np.sqrt(np.linspace(1, 0, f1))[:, None]; k = int(round((at - lead) * SR)); out[k:k + len(p)] += p[:len(out) - k]
        y = out
    elif o.drop:
        s, n = o.drop; i, j, k = int(s * SR), int((s + n * beat) * SR), int(.12 * SR); r = np.sqrt(np.linspace(0, 1, k))[:, None]
        y = np.concatenate([y[:i], y[i:i + k] * r[::-1] + y[j:j + k] * r, y[j + k:]])
    elif o.repeat:
        s, n = o.repeat; i, j, k = int(s * SR), int((s - n * beat) * SR), int(.05 * SR); r = np.sqrt(np.linspace(0, 1, k))[:, None]
        y = np.concatenate([y[:i], y[i:i + k] * r[::-1] + y[j:j + k] * r, y[j + k:]]); print(f'everything after {s:.2f} s comes {n * beat:.3f} s later')
    else: y = y[int(o.piece[0] * SR):int(o.piece[1] * SR)].copy(); k = int(.09 * SR); y[-k:] *= np.linspace(1, 0, k)[:, None]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s16le', o.to], input=y.astype(np.float32).tobytes(), check=True); print(o.to, round(len(y) / SR, 2), 's'); raise SystemExit
print(f'length {len(x) / 16000:.2f} s   about {B:g} beats a minute, one beat = {beat:.3f} s (drop whole beats only)')
print('level per second  ', ' '.join(f'{lev[min(len(lev) - 1, i * 100 + 50)]:.0f}' for i in range(int(len(x) / 16000))))
pk = [i for i in range(8, len(fl) - 8) if fl[i] == fl[i - 8:i + 9].max()]; top = sorted(sorted(pk, key=lambda i: -fl[i])[:24]); print('strongest starts  ', ' '.join(f'{t[i]:.2f}' for i in top))
q = lev < np.median(lev) - 14; runs, s = [], None
for i, v in enumerate(list(q) + [False]):
    if v and s is None: s = i
    if not v and s is not None:
        if i - s > 35: runs.append(f'{s / 100:.1f}-{i / 100:.1f}')
        s = None
print('quiet places      ', ' '.join(runs) or 'none'); s3 = np.convolve(10 ** (lev / 10), np.ones(300) / 300, 'same'); j = int(np.argmax([s3[min(len(s3) - 1, i + 150)] / (s3[max(0, i - 150)] + 1e-9) * s3[min(len(s3) - 1, i + 150)] for i in range(300, len(s3) - 300)])) + 300; print(f'biggest lift at    {j / 100:.1f} s')
