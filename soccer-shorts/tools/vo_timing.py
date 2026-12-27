#!/usr/bin/env python3
"""when each caption line is spoken: reading length first, then snapped to the pauses in the recording
usage: vo_timing.py <dir with l??.wav> data/captions.json data/vo.json"""
import sys, json, wave, re
import numpy as np
d, cap, out = sys.argv[1:4]; C = json.load(open(cap)); R = {}
def weight(s):
    w = 0
    for c in re.sub(r'\*', '', s):
        if re.match(r'[ぁぃぅぇぉゃゅょァィゥェォャュョ・ 　]', c): w += 0
        elif re.match(r'[ぁ-んァ-ヶー]', c): w += 1
        elif re.match(r'[0-9.a-zA-Z]', c): w += 1.6
        else: w += 1.95
    return w
for k, pages in C.items():
    w = wave.open(f'{d}/{k}.wav'); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(np.float32) / 32768; D = len(x) / sr
    h = int(sr * .01); n = len(x) // h; e = np.sqrt((x[:n * h].reshape(n, h) ** 2).mean(1)); q = e < 10 ** (-36 / 20); gaps = []; i = 0
    while i < n:
        j = i
        while j < n and q[j] == q[i]: j += 1
        if q[i] and j - i >= 5 and i > 8 and j < n - 5: gaps.append((i * .01, j * .01))
        i = j
    parts = [(p, l, t) for p, pg in enumerate(pages) for l, t in enumerate(pg.split('|'))]; W = [weight(t) for *_, t in parts]; tot = sum(W); gl = sum(b - a for a, b in gaps); acc = 0; P = []
    def at(frac): # speech time only -> clock time
        s = frac * (D - gl); 
        for a, b in gaps:
            if s > a - sum(d_ - c_ for c_, d_ in gaps if d_ <= a): s2 = s
        t = s; 
        for a, b in gaps:
            if t >= a: t += b - a
        return t
    for (p, l, t), ww in zip(parts, W):
        g = at(acc / tot) if acc else 0.; mt = re.match(r'@([\d.]+) ', t)
        if acc and gaps:
            c = min(gaps, key=lambda q_: abs(q_[1] - g)); g = c[1] if abs(c[1] - g) < .55 else g
        if mt: g = float(mt.group(1)); t = t[mt.end():]
        P.append([p, round(g, 2), t]); acc += ww
    for i in range(1, len(P)):
        if P[i][1] <= P[i - 1][1] + .1: P[i][1] = round(P[i - 1][1] + .25, 2)
    R[k] = dict(d=round(D, 2), p=P); print(k, round(D, 2), [f'{a}:{b}:{c}' for a, b, c in P], 'gaps', [round(b, 2) for a, b in gaps])
json.dump(R, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
