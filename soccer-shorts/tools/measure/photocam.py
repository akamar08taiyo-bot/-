#!/usr/bin/env python3
"""Find the camera of a real photo or a frame of a real clip from the lines of the pitch, so that the 3D stadium can be drawn from exactly the same seat (scan: real -> 3D).
usage: python3 tools/measure/photocam.py marks.json [--page 1080x1920]
marks.json: {"points": [[X, Y, Z, x, y, weight?], ...],                 world metres (X along the pitch, goals at +-52.5; Y across, touch lines at +-34; Z up) -> pixels on the finished PAGE
             "lines":  [[[X1,Y1,Z1],[X2,Y2,Z2], x, y, weight?], ...],    the pixel lies somewhere on the picture of that world line
             "start":  [[X, Y, Z], ...],                                 rough guesses of the seat (several are tried)
             "roll": 1, "keep": {"p": [X,Y,Z], "fov": f}}                roll: the camera may be tilted;  keep: seat / lens known from another frame
A post, a corner of the penalty area, a corner flag, the ends of the penalty arc (36, +-7.31), the half-way line at the touch line: six or more, spread over the page.
prints p, l, fov, roll for a shot's cam and the error of every mark in pixels (below 8 is good for a scan)."""
import json, sys
import numpy as np
from scipy.optimize import least_squares
D = json.load(open(sys.argv[1])); W, H = (int(v) for v in (sys.argv[sys.argv.index('--page') + 1] if '--page' in sys.argv else '1080x1920').split('x')); keep = D.get('keep', {})
def axes(yaw, pit, rol):
    d = np.array([np.cos(yaw) * np.cos(pit), np.sin(yaw) * np.cos(pit), np.sin(pit)]); r = np.array([np.sin(yaw), -np.cos(yaw), 0]); u = np.cross(r, d); c, s = np.cos(rol), np.sin(rol); return d, r * c + u * s, u * c - r * s
def proj(q, w):
    X, Y, Z, yaw, pit, fov, rol = q; f = H / 2 / np.tan(np.radians(fov) / 2); d, r, u = axes(yaw, pit, rol); v = np.array(w, float) - [X, Y, Z]; z = max(v @ d, .1); return np.array([W / 2 + f * (v @ r) / z, H / 2 - f * (v @ u) / z])
def full(q): q = list(q); return (list(keep['p']) if 'p' in keep else q[:3]) + q[3:5] + [keep.get('fov', q[5])] + [q[6] if D.get('roll') else 0.]
def res(q):
    q = full(q); R = []
    for *w, x, y, k in (p if len(p) == 6 else [*p, 1] for p in D['points']): a = proj(q, w); R += [(a[0] - x) * k, (a[1] - y) * k]
    for a, b, x, y, k in (l if len(l) == 5 else [*l, 1] for l in D.get('lines', [])):
        A, B = proj(q, a), proj(q, b); n = np.array([-(B - A)[1], (B - A)[0]]); R.append(((np.array([x, y]) - A) @ n) / (np.linalg.norm(n) + 1e-9) * k)
    return np.array(R)
best = None; c = np.mean([p[:3] for p in D['points']], 0)
for s in ([keep['p']] if 'p' in keep else D['start']):
    v = c - s
    for f0 in (25, 45, 65):
        r = least_squares(res, [*s, np.arctan2(v[1], v[0]), np.arctan2(v[2], np.hypot(v[0], v[1])), f0, 0], loss='soft_l1', f_scale=6, max_nfev=400, x_scale=[10, 10, 5, .3, .2, 10, .1])
        if best is None or r.cost < best.cost: best = r
q = full(best.x); d, _, _ = axes(q[3], q[4], 0); L = np.array(q[:3]) + 40 * d; e = res(best.x)
print('cam: {', f'p: [{q[0]:.2f}, {q[1]:.2f}, {q[2]:.2f}], l: [{L[0]:.2f}, {L[1]:.2f}, {L[2]:.2f}], fov: {q[5]:.2f}, roll: {q[6]:.4f}, up: 0', '}')
for p in D['points']: a = proj(q, p[:3]); print(f'  {p[:3]}  page {p[3]:.0f},{p[4]:.0f}  drawn {a[0]:.0f},{a[1]:.0f}  off {np.hypot(a[0] - p[3], a[1] - p[4]):.1f}')
for i, l in enumerate(D.get('lines', [])): print('  line', l[:2], 'off', round(float(abs(e[2 * len(D['points']) + i])), 1))
