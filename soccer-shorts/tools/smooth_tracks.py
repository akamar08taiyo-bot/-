#!/usr/bin/env python3
"""measured positions -> smooth tracks (penalised least squares on the jerk), 25 samples per second
usage: smooth_tracks.py <src.json {name: [[t,x,y(,w)],...]}> <out.json> [t0 t1] [rms]"""
import os, sys, json
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")  # many threads beside a running render make this 100 times slower
import numpy as np
src = json.load(open(sys.argv[1])); t0 = float(sys.argv[3]) if len(sys.argv) > 3 else None; t1 = float(sys.argv[4]) if len(sys.argv) > 4 else None; goal = float(sys.argv[5]) if len(sys.argv) > 5 else .35
dt = .04; out = {}
for name, k in src.items():
    if name.startswith('_'): continue
    k = np.array([list(a) + [1] * (4 - len(a)) for a in k], float); a = t0 if t0 is not None else k[0, 0]; b = t1 if t1 is not None else k[-1, 0]; n = int(round((b - a) / dt)) + 1
    i0 = max(0, int(np.floor((k[0, 0] - a) / dt))); i1 = min(n - 1, int(np.ceil((k[-1, 0] - a) / dt))); m = i1 - i0 + 1; A = np.zeros((len(k), m))
    for i, (t, *_ ) in enumerate(k):
        u = np.clip((t - a) / dt - i0, 0, m - 1.001); j = int(u); f = u - j; A[i, j] = 1 - f; A[i, j + 1] = f
    W = np.diag(k[:, 3]); D3 = np.diff(np.eye(m), 3, axis=0) / dt ** 3; D2 = np.diff(np.eye(m), 2, axis=0) / dt ** 2; R3 = D3.T @ D3 * dt; R2 = D2.T @ D2 * dt * 2e-4
    lo, hi = -9., 1.
    for _ in range(26):
        lam = 10 ** ((lo + hi) / 2); s = np.linalg.solve(A.T @ W @ A + lam * R3 + R2 + 1e-9 * np.eye(m), A.T @ W @ k[:, 1:3]); r = np.sqrt(((A @ s - k[:, 1:3]) ** 2).sum(1).mean())
        if r > goal: hi = (lo + hi) / 2
        else: lo = (lo + hi) / 2
    # outside the measured span: keep the direction, ease to an easy run
    full = np.zeros((n, 2)); full[i0:i1 + 1] = s; w = min(6, m - 1)
    for rng_, end, vel, cap in ((range(i1 + 1, n), s[-1], (s[-1] - s[-1 - w]) / (w * dt), 4.6), (range(i0 - 1, -1, -1), s[0], (s[0] - s[w]) / (w * dt), 3.2)):
        sp = np.linalg.norm(vel); d = vel / max(sp, 1e-6); p = end.copy(); q = min(sp, 9.)
        for i in rng_: q += (min(sp, cap) - q) * dt / .9; p = p + d * q * dt; full[i] = p
    s = full
    v = np.linalg.norm(np.diff(s, axis=0), axis=1) / dt; acc = np.linalg.norm(np.diff(s, 2, axis=0), axis=1) / dt ** 2
    out[name] = dict(t0=round(a, 3), dt=dt, x=[round(float(q), 3) for q in s[:, 0]], y=[round(float(q), 3) for q in s[:, 1]]); print(f'{name:11s} n={len(k):2d} rms {r:.2f} m  vmax {v.max():.1f} m/s  amax {acc.max():.1f}')
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
