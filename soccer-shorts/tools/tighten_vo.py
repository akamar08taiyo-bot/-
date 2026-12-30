#!/usr/bin/env python3
"""shorten the pauses inside narration lines and speed them up slightly
usage: tighten_vo.py <in dir with one wav per line> <out dir> [tempo] [keep]   (keep = share of an inner pause that stays)"""
import sys, glob, os, subprocess, wave
import numpy as np
src, dst = sys.argv[1], sys.argv[2]; tempo = float(sys.argv[3]) if len(sys.argv) > 3 else 1.06; keep = float(sys.argv[4]) if len(sys.argv) > 4 else .45
os.makedirs(dst, exist_ok=True)
for f in sorted(glob.glob(f'{src}/*.wav')):
    w = wave.open(f); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(np.float32) / 32768
    h = int(sr * .01); n = len(x) // h; e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)); q = e < 10 ** (-38 / 20)
    out, i, fade = [], 0, int(sr * .008)
    while i < n:
        j = i
        while j < n and q[j] == q[i]: j += 1
        seg = x[i * h:j * h]
        if q[i] and (j - i) * .01 > .12 and i > 0 and j < n:
            L = max(int(sr * .09), int(len(seg) * keep)); a = L // 2; b = L - a; s1, s2 = seg[:a].copy(), seg[-b:].copy(); s1[-fade:] *= np.linspace(1, 0, fade); s2[:fade] *= np.linspace(0, 1, fade); seg = np.r_[s1, s2]
        out.append(seg); i = j
    y = np.concatenate(out + [x[n * h:]]); o = f'{dst}/{os.path.basename(f)}'
    p = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af', f'atempo={tempo}', '-ar', '48000', o], input=y.astype('<f4').tobytes())
    print(os.path.basename(f), round(len(x) / sr, 2), '->', round(len(y) / sr / tempo, 2))
