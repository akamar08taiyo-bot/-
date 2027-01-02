#!/usr/bin/env python3
"""A child in the stand behind the person who films?  Follow the face through the prepared clip and print the "hide" keys for data/clips.json; tools/clip.py then softens that spot.
  work/venv_cv/bin/python tools/hideface.py <photo set folder> <clip id> <picture no.> <x> <y> <radius> <first picture> <last picture>
Look for other seconds or a tighter crop first: softening is for the one moment that cannot be replaced (a goal).  Always look at the result: the follower can jump to another face."""
import json, sys, cv2, numpy as np
D, k = sys.argv[1:3]; f0, x0, y0, r, a, b = map(int, sys.argv[3:9])
im = lambda f: cv2.GaussianBlur(cv2.imread(f'{D}/{k}_{f:03d}.jpg'), (0, 0), 1.2)
def cut(p, x, y, s): x, y = int(round(x)), int(round(y)); q = cv2.copyMakeBorder(p, s, s, s, s, cv2.BORDER_REPLICATE); return q[y:y + 2 * s, x:x + 2 * s]
K = {f0: (x0, y0, 1.0)}; s, S = int(r * 1.25), int(r * 1.25) + 34
for step in (1, -1):
    x, y, T, f = float(x0), float(y0), cut(im(f0), x0, y0, s).astype(np.float32), f0 + step; vx = vy = 0
    while a <= f <= b:
        p = im(f); px, py = x + vx, y + vy; m = cv2.matchTemplate(cut(p, px, py, S).astype(np.float32), T, cv2.TM_CCOEFF_NORMED); _, v, _, c = cv2.minMaxLoc(m); nx, ny = px + c[0] - (S - s), py + c[1] - (S - s)
        if v < .35: nx, ny = px, py
        vx, vy = .5 * (nx - x), .5 * (ny - y); x, y = nx, ny; K[f] = (x, y, round(float(v), 2)); T = .8 * T + .2 * cut(p, x, y, s).astype(np.float32); f += step
print(json.dumps([[f, round(K[f][0]), round(K[f][1]), r] for f in sorted(K) if f in (a, b) or f % 3 == 0])); print('weakest match', min((K[f][2], f) for f in K), file=sys.stderr)
