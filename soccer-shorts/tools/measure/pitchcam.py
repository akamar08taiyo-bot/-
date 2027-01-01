#!/usr/bin/env python3
"""Where was everybody?  Turns stills of a wide TV picture into metres on the pitch.

World: X to the right in the TV picture, Y toward the far side, Z up, origin = centre spot, 105 x 68 m.
All stills of one camera share the camera's place; only pan, tilt, roll and zoom change.

  fit     picks.json cams.json [--dir D]              hand-picked points -> cameras   picks = {"frame":[[u,v,X,Y,(Z)],...]}
  refine  cams.json [--dir D]                         snap the painted lines, all frames together (sub-pixel)
  spread  cams.json f1 f2 ... [--dir D] [--pan 12]    further stills, each found from its nearest neighbour in time
  check   cams.json f1 ... --out sheet.jpg            draw the model lines over the stills: they must lie on the paint
  people  cams.json f1 ... [--teams teams.json] [--json people.json]   numbered boxes (<frame>_b.jpg) and ground positions in metres
          --near 50   when the grass is pale or muddy: search by the colours in teams.json instead of "everything that is not green"
          --skip "400,100,790,166 1240,20,1910,230"   parts of the picture to leave out (score, banners): x0,y0,x1,y1 in pixels
  at      cams.json frame u,v[,z] ...                 single points: foot (z=0) or a height
  link    people.json links.json                      join the positions of all frames into one path per player
  top     links.json --out map.jpg                    the paths from above, numbered
  name    links.json names.json src.json --t0 3176    {"doan": 4, "morita": [7, 12]} -> data/<scene>.src.json, play clock 0 = t0
  --pitch 100x66   for a ground of another size (lines near the goal then fit but the centre circle does not, or the other way round)
Frame names are file names without .jpg; the number in the name (d_3170 -> 3170, d_3175_5 -> 3175.5) is taken as the time in seconds.
"""
import argparse, json, os, re, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import uniform_filter, gaussian_filter, map_coordinates, label, find_objects, binary_closing, binary_opening
from scipy.optimize import least_squares
from scipy.sparse import lil_matrix
W, H = 1920, 1080
L2, W2 = 52.5, 34.0


# ------------------------------------------------------------------ camera
def rot(p, t, r):
    cp, sp, ct, st, cr, sr = np.cos(p), np.sin(p), np.cos(t), np.sin(t), np.cos(r), np.sin(r)
    fwd = np.array([cp * ct, sp * ct, -st]); right = np.array([sp, -cp, 0.0]); down = np.cross(fwd, right)
    return np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1.0]]) @ np.stack([right, down, fwd])


def project(C, p, t, r, f, k1, X):
    X = np.atleast_2d(np.asarray(X, float))
    if X.shape[1] == 2: X = np.c_[X, np.zeros(len(X))]
    c = (X - C) @ rot(p, t, r).T; z = np.where(c[:, 2] > .1, c[:, 2], np.nan); x, y = c[:, 0] / z, c[:, 1] / z; d = 1 + k1 * (x * x + y * y)
    return np.stack([W / 2 + f * x * d, H / 2 + f * y * d], 1)


def ground(cam, k1, C, uv, z=0.0):
    p, t, r, f = cam[:4]; uv = np.atleast_2d(np.asarray(uv, float)); x, y = (uv[:, 0] - W / 2) / f, (uv[:, 1] - H / 2) / f; xd, yd = x.copy(), y.copy()
    for _ in range(8): d = 1 + k1 * (xd * xd + yd * yd); xd, yd = x / d, y / d
    D = np.stack([xd, yd, np.ones_like(xd)], 1) @ rot(p, t, r); s = (np.asarray(z) - C[2]) / D[:, 2]
    return (np.asarray(C) + D * s[:, None])[:, :2]


# ------------------------------------------------------------------ the painted pitch (line centres, 12 cm lines)
def model(step=.4):
    w = .06; out = []
    def seg(a, b):
        a, b = np.array(a, float), np.array(b, float); n = max(2, int(np.hypot(*(b - a)) / step)); t = np.linspace(0, 1, n)[:, None]; d = (b - a) / np.hypot(*(b - a)); out.append((a + (b - a) * t, np.repeat(d[None], n, 0)))
    def arc(cx, r, a0, a1):
        th = np.linspace(a0, a1, max(12, int(abs(a1 - a0) * r / step))); out.append((np.stack([cx + r * np.cos(th), r * np.sin(th)], 1), np.stack([-np.sin(th), np.cos(th)], 1)))
    for s in (-1, 1):
        g, p, a = s * (L2 - w), s * (L2 - 16.5 + w), s * (L2 - 5.5 + w)
        seg((g, -W2), (g, W2)); seg((p, -20.16), (p, 20.16)); seg((a, -9.16), (a, 9.16)); seg((-L2, s * (W2 - w)), (L2, s * (W2 - w)))
        for y in (20.16 - w, 9.16 - w):
            x1 = p if y > 15 else a; seg((g, y), (x1, y)); seg((g, -y), (x1, -y))
        ph = np.arccos((5.5 - w) / (9.15 - w)); arc(s * (L2 - 11), 9.15 - w, *((-ph, ph) if s < 0 else (np.pi - ph, np.pi + ph)))
    seg((0, -W2), (0, W2)); arc(0, 9.15 - w, 0, 2 * np.pi)
    return np.concatenate([a for a, _ in out]), np.concatenate([b for _, b in out])


MP, MD = model()
def pitch(length, width):  # a ground that is not 105 x 68
    global L2, W2, MP, MD; L2, W2 = length / 2, width / 2; MP, MD = model()


def load(d, n): return np.asarray(Image.open(os.path.join(d, n + '.jpg')).convert('RGB'), float)


def ridge(im):
    m = im.min(2); r = m - uniform_filter(m, 25); g = [uniform_filter(im[..., i], 25) for i in range(3)]
    return np.clip(r, 0, 80) * ((g[1] > g[0] + 8) & (g[1] > g[2] + 20))


def vis(uv): return np.isfinite(uv[:, 0]) & (uv[:, 0] > 6) & (uv[:, 0] < W - 6) & (uv[:, 1] > 6) & (uv[:, 1] < H - 6)


def score(R, C, c, k1, P):
    uv = project(C, *c, k1, P); v = vis(uv)
    return map_coordinates(R, [uv[v, 1] / 2, uv[v, 0] / 2], order=1).sum() / np.sqrt(v.sum() + 200) if v.sum() > 25 else -1


def detect(R, C, c, k1, half, minc=14):
    uv = project(C, *c, k1, MP); d = project(C, *c, k1, MP + MD * .2) - uv; n = np.hypot(d[:, 0], d[:, 1]); i = np.where(vis(uv) & (n > .3))[0]
    d = d[i] / n[i][:, None]; nn = np.stack([-d[:, 1], d[:, 0]], 1); uv = uv[i]; s = np.arange(-half, half + .01, .5)
    val = map_coordinates(R, [uv[:, None, 1] + nn[:, None, 1] * s, uv[:, None, 0] + nn[:, None, 0] * s], order=1, mode='constant'); pk = val.argmax(1); mx = val.max(1)
    ok = np.where((mx > minc) & (pk > 0) & (pk < len(s) - 1))[0]; off = []
    for j in ok: a, b = max(0, pk[j] - 5), min(len(s), pk[j] + 6); q = np.clip(val[j, a:b] - .4 * mx[j], 0, None); off.append((s[a:b] * q).sum() / q.sum())
    return i[ok], uv[ok] + nn[ok] * np.array(off)[:, None] if len(ok) else uv[:0], nn[ok]


def one(det, C, c, k1, loss=2.0):
    i, q, n = det; e = lambda y: np.nan_to_num(((project(C, y[0], y[1], y[2], np.exp(y[3]), k1, MP[i]) - q) * n).sum(1), nan=50.)
    s = least_squares(e, [*c[:3], np.log(c[3])], x_scale=[1e-3, 1e-3, 1e-3, 1e-2], loss='soft_l1', f_scale=loss); r = e(s.x)
    return [*s.x[:3], float(np.exp(s.x[3]))], float(np.median(np.abs(r))), len(r)


def together(dets, C, k1, cams, loss=2.0):
    N = list(dets); x0 = [*C, k1]
    for n in N: c = cams[n]; x0 += [*c[:3], np.log(c[3])]
    def res(x): return np.concatenate([np.nan_to_num(((project(x[:3], *x[4 + 4 * i:7 + 4 * i], np.exp(x[7 + 4 * i]), x[3], MP[dets[n][0]]) - dets[n][1]) * dets[n][2]).sum(1), nan=50.) for i, n in enumerate(N)])
    m = [len(dets[n][0]) for n in N]; S = lil_matrix((sum(m), len(x0)), dtype=int); k = 0
    for i, c in enumerate(m): S[k:k + c, 4 + 4 * i:8 + 4 * i] = 1; S[k:k + c, :4] = 1; k += c
    s = least_squares(res, x0, jac_sparsity=S, x_scale=[1, 1, 1, .05] + [1e-3, 1e-3, 1e-3, 1e-2] * len(N), loss='soft_l1', f_scale=loss); x = s.x; r = np.abs(res(x)); k = 0; rep = {}
    for n, c in zip(N, m): rep[n] = (float(np.median(r[k:k + c])), c); k += c
    return x[:3], float(x[3]), {n: [*x[4 + 4 * i:7 + 4 * i], float(np.exp(x[7 + 4 * i]))] for i, n in enumerate(N)}, rep


# ------------------------------------------------------------------ commands
def fit(picks, out):
    F = json.load(open(picks)); N = list(F); best = None
    P = {n: np.array([q[:2] for q in F[n]], float) for n in N}; Q = {n: np.array([[*q[2:], 0][:3] if len(q) < 5 else q[2:5] for q in F[n]], float) for n in N}
    for X0, y0, z0 in ((0, -75, 25), (0, -60, 18), (0, -95, 35), (0, -50, 14), (85, -5, 22), (95, 10, 30), (75, 0, 14), (-85, 5, 22), (-95, -10, 30)):  # the TV side, and a seat behind either goal
        x0 = [X0, y0, z0]
        for n in N: g = Q[n][:, :2].mean(0); dx, dy = g[0] - X0, g[1] - y0; x0 += [np.arctan2(dy, dx), np.arctan2(z0, np.hypot(dx, dy)), 0, np.log(2600.)]
        e = lambda x: np.concatenate([np.nan_to_num((project(x[:3], *x[3 + 4 * i:6 + 4 * i], np.exp(x[6 + 4 * i]), 0, Q[n]) - P[n]).ravel(), nan=1e3) for i, n in enumerate(N)])
        s = least_squares(e, x0, x_scale=[1, 1, 1] + [1e-2, 1e-2, 1e-2, .1] * len(N), max_nfev=400); r = np.sqrt((e(s.x) ** 2).mean())
        if best is None or r < best[0]: best = (r, s.x)
    r, x = best; cams = {n: [*x[3 + 4 * i:6 + 4 * i], float(np.exp(x[6 + 4 * i]))] for i, n in enumerate(N)}
    print('camera at', x[:3].round(2), ' rms %.2f px' % r)
    for n in N:
        d = np.hypot(*(project(x[:3], *cams[n], 0, Q[n]) - P[n]).T); print(n, 'pan %.2f tilt %.2f f %.0f' % (*np.degrees(cams[n][:2]), cams[n][3]), 'worst point %d: %.1f px' % (d.argmax(), d.max()))
    json.dump({'C': list(map(float, x[:3])), 'k1': 0.0, 'cams': cams}, open(out, 'w'))


def refine(path, d):
    J = json.load(open(path)); C, k1, cams = np.array(J['C']), J['k1'], J['cams']; R = {n: ridge(load(d, n)) for n in cams}
    for half in (16, 10, 7, 5):
        C, k1, cams, rep = together({n: detect(R[n], C, cams[n], k1, half) for n in cams}, C, k1, cams)
        print('window', half, 'camera', C.round(2), 'k1 %.4f' % k1, {n: (round(v[0], 2), v[1]) for n, v in rep.items()})
    json.dump({'C': C.tolist(), 'k1': k1, 'cams': {n: list(map(float, c)) for n, c in cams.items()}}, open(path, 'w'))


def when(n): return float(re.findall(r'\d+(?:\.\d+)?', re.sub(r'(?<=\d)_(?=\d)', '.', n))[-1])  # d_3175_5 = 3175.5


def quality(R, C, c, k1):
    """How much of the painted pitch lies where the camera says it does: (score, share of the visible line length that is really there)."""
    uv = project(C, *c, k1, MP); d = project(C, *c, k1, MP + MD * .2) - uv; n = np.hypot(d[:, 0], d[:, 1]); v = vis(uv) & (n > .3) & ~((uv[:, 0] < 800) & (uv[:, 1] < 130))
    if v.sum() < 40: return -1e9, 0.
    nn = np.stack([-d[v, 1], d[v, 0]], 1) / n[v][:, None]; q = uv[v]; s = np.arange(-2.5, 2.6, 1.); w = np.clip(n[v] * 2, 0, 40)
    hit = map_coordinates(R, [q[:, None, 1] + nn[:, None, 1] * s, q[:, None, 0] + nn[:, None, 0] * s], order=1, mode='constant').max(1) > 9
    return float((w * hit).sum() - .7 * (w * ~hit).sum()), float((w * hit).sum() / w.sum())


def locate(R, C, k1, g, pan, tilt=1.8, keep=36):
    """Find pan, tilt and zoom near the guess g.  Many views explain a few lines by chance, so many candidates are fitted and the one that explains most of the paint wins."""
    Rb = gaussian_filter(R[::2, ::2], 6.); sub = MP[::4]; cand = []
    for z in np.exp(np.linspace(np.log(.72), np.log(1.4), 11)):
        for dt in np.radians(np.arange(-tilt, tilt + .01, .25)):
            for dp in np.radians(np.arange(-pan, pan + .01, .25)): c = (g[0] + dp, g[1] + dt, g[2], g[3] * z); cand.append((score(Rb, C, c, k1, sub), c))
    cand.sort(key=lambda q: -q[0]); pick = []
    for s, c in cand:
        if all(abs(c[0] - e[0]) > .008 or abs(c[1] - e[1]) > .007 or abs(np.log(c[3] / e[3])) > .09 for e in pick): pick.append(c)
        if len(pick) >= keep: break
    best = (-1e9, 0, None)
    for c in pick:
        try:
            for half in (34, 20, 12, 7):
                det = detect(R, C, c, k1, half)
                if len(det[0]) < 30: raise ValueError
                c, med, m = one(det, C, c, k1)
            q, cov = quality(R, C, c, k1)
            if q > best[0]: best = (q, cov, c)
        except ValueError: pass
    c = best[2] or list(g); med = 99.; m = 0
    for half in (6, 5, 4):
        det = detect(R, C, c, k1, half)
        if len(det[0]) > 20: c, med, m = one(det, C, c, k1)
    return list(map(float, c)), quality(R, C, c, k1)[1], med, m


def spread(path, names, d, pan):
    J = json.load(open(path)); C, k1, cams = np.array(J['C']), J['k1'], J['cams']; todo = [n for n in names if n not in cams]; good = dict(cams)
    while todo:
        n = min(todo, key=lambda n: min(abs(when(n) - when(k)) for k in good)); g = good[min(good, key=lambda k: abs(when(n) - when(k)))]; c, cov, med, m = locate(ridge(load(d, n)), C, k1, g, pan); ok = cov > .72 and med < 1.6
        print(n, 'pan %.2f tilt %.2f f %.0f' % (*np.degrees(c[:2]), c[3]), 'paint found %.0f %%, line error %.2f px (%d points)' % (cov * 100, med, m), '' if ok else '  <-- look at it', flush=True); todo.remove(n); cams[n] = c
        if ok: good[n] = c
    json.dump({'C': C.tolist(), 'k1': k1, 'cams': cams}, open(path, 'w'))


def font(s):
    for f in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',):
        if os.path.exists(f): return ImageFont.truetype(f, s)
    return ImageFont.load_default()


def check(path, names, d, out):
    J = json.load(open(path)); ims = []
    for n in names or J['cams']:
        im = Image.open(os.path.join(d, n + '.jpg')).convert('RGB'); g = ImageDraw.Draw(im); uv = project(np.array(J['C']), *J['cams'][n], J['k1'], MP)
        for u, v in uv[vis(uv)]: g.ellipse([u - 2, v - 2, u + 2, v + 2], fill=(255, 0, 255))
        for s in (-1, 1):
            q = project(np.array(J['C']), *J['cams'][n], J['k1'], [[s * L2, 3.72, 0], [s * L2, 3.72, 2.5], [s * L2, -3.72, 2.5], [s * L2, -3.72, 0]])
            if np.isfinite(q).all(): g.line([tuple(p) for p in q], fill=(255, 200, 0), width=2)
        g.text((20, 1030), n, fill=(255, 255, 0), font=font(36)); ims.append(im.resize((960, 540)))
    k = 2 if len(ims) < 7 else 3; S = Image.new('RGB', (960 * k, 540 * -(-len(ims) // k)))
    for i, im in enumerate(ims): S.paste(im, (960 * (i % k), 540 * (i // k)))
    S.save(out, quality=88); print(out, S.size)


# teams.json: {"JPN":[r,g,b], ...} shirt colours as they look in the picture; the nearest one is suggested
def people(path, names, d, teams, out=None, near=0, skip=()):
    J = json.load(open(path)); C, k1 = np.array(J['C']), J['k1']; T = json.load(open(teams)) if teams else {}; res = {}
    for n in names:
        c = J['cams'][n]; im = load(d, n); R, G, B = im[..., 0], im[..., 1], im[..., 2]; m = (G - np.maximum(R, B)) < 14
        if near: q = np.stack([R - G, G - B, (R + G + B) / 6], -1); m = np.min([np.sqrt(((q - [t[0] - t[1], t[1] - t[2], sum(t) / 6]) ** 2).sum(-1)) for t in T.values()], 0) < near  # pale or muddy grass: look for the shirt colours instead of "not green"
        yy, xx = np.mgrid[0:H:8, 0:W:8]; g = ground(c, k1, C, np.stack([xx.ravel(), yy.ravel()], 1)).reshape(yy.shape + (2,)); inp = np.kron((np.abs(g[..., 0]) < L2 + 1.5) & (g[..., 1] < W2 - .4) & (g[..., 1] > -W2 - 2), np.ones((8, 8), bool))[:H, :W]
        lin = np.zeros(m.shape, bool)
        for u, v in (lambda q: q[vis(q)])(project(C, *c, k1, MP)): lin[max(0, int(v) - 5):int(v) + 6, max(0, int(u) - 6):int(u) + 7] = True
        m &= ~(lin & (im.min(2) > 120) & (np.ptp(im, axis=2) < 60)); m &= inp; m = binary_opening(binary_closing(m, np.ones((19, 7) if near else (7, 3))), np.ones((2, 2)))
        for x0, y0, x1, y1 in skip: m[y0:y1, x0:x1] = False
        lab, _ = label(m, np.ones((3, 3)))
        I = Image.open(os.path.join(d, n + '.jpg')).convert('RGB'); dr = ImageDraw.Draw(I); k = 0; res[n] = []; print('##', n)
        for i, s in enumerate(find_objects(lab), 1):
            h, w, a = s[0].stop - s[0].start, s[1].stop - s[1].start, (lab[s] == i).sum()
            if a < 60 or h < 14 or h > 260: continue
            ys, xs = np.where(lab[s] == i); ys, xs = ys + s[0].start, xs + s[1].start; cx, fy = float(xs.mean()), float(ys.max()) + (.05 * h if near else 0); top = (ys < ys.min() + .52 * h) & (ys > ys.min() + .14 * h); px = im[ys[top], xs[top]]; own = px[:, 1] - np.maximum(px[:, 0], px[:, 2]) < -4; col = np.median(px[own] if own.sum() > 12 else px, 0)
            team = min(T, key=lambda q: np.abs(np.array(T[q]) - col).sum()) if T else '-'; X, Y = ground(c, k1, C, [(cx, fy)])[0]; res[n].append([round(float(X), 2), round(float(Y), 2), team, round(cx), round(fy)]); team = team if T else str([int(q) for q in col])
            dr.rectangle([s[1].start, s[0].start, s[1].stop, s[0].stop], outline=(255, 0, 0)); dr.text((s[1].stop + 2, s[0].start - 4), str(k), fill=(255, 255, 0), font=font(22), stroke_width=2, stroke_fill=(0, 0, 0)); print(k, team, '(%.1f, %.1f)' % (X, Y), 'px', round(cx), round(fy), 'h', h); k += 1
        I.save(os.path.join(d, n + '_b.jpg'), quality=88)
    if out: json.dump(res, open(out, 'w'))


def link(src, out, vmax=9.5):
    """Join the positions of all frames into one path per player: every step takes the cheapest set of pairs (same team, reachable at running speed)."""
    from scipy.optimize import linear_sum_assignment
    D = json.load(open(src)); N = sorted(D, key=when); tr = []
    for n in N:
        t = when(n); P = D[n]; live = [k for k in tr if t - k['p'][-1][0] < 1.6]; cost = np.full((len(live), len(P)), 1e6)
        for i, k in enumerate(live):
            a = k['p'][-1]; dt = t - a[0]; v = np.zeros(2)
            if len(k['p']) > 1: b = k['p'][-2]; v = (np.array(a[1:3]) - b[1:3]) / max(.2, a[0] - b[0]); v *= min(1, 8 / max(1e-6, np.hypot(*v)))
            for j, q in enumerate(P):
                if q[2] != k['team']: continue
                e = np.hypot(*(np.array(q[:2]) - (np.array(a[1:3]) + v * dt * .8))); g = np.hypot(q[0] - a[1], q[1] - a[2])
                if g < vmax * dt + 1: cost[i, j] = e
        used = set()
        for i, j in zip(*linear_sum_assignment(cost)):
            if cost[i, j] < 1e5: live[i]['p'].append([t, *P[j][:2], *P[j][3:5]]); used.add(j)
        for j, q in enumerate(P):
            if j not in used: tr.append({'team': q[2], 'p': [[t, *q[:2], *q[3:5]]]})
    tr = [k for k in tr if len(k['p']) > 1]; tr.sort(key=lambda k: (k['team'], k['p'][0][0], -len(k['p'])))
    for i, k in enumerate(tr): k['id'] = i; print(i, k['team'], len(k['p']), 'frames', 't %g-%g' % (k['p'][0][0], k['p'][-1][0]), ' '.join('%g:(%.1f,%.1f)' % (q[0], q[1], q[2]) for q in k['p'][:: max(1, len(k['p']) // 5)]))
    json.dump(tr, open(out, 'w'))


def topview(src, out, names=None):
    """Seen from above: all paths with their numbers, so that players can be named."""
    tr = json.load(open(src)); s = 17; w, h = int(109 * s), int(72 * s); I = Image.new('RGB', (w, h), (38, 92, 48)); g = ImageDraw.Draw(I); q = lambda x, y: ((x + 54.5) * s, (36 - y) * s); col = {}; pal = [(120, 190, 255), (255, 90, 80), (255, 230, 70), (240, 240, 240), (255, 150, 255), (90, 255, 190)]
    for a, b in zip(MP, MP + MD * .4): g.line([q(*a), q(*b)], fill=(190, 220, 190))
    for k in tr:
        c = col.setdefault(k['team'], pal[len(col) % len(pal)]); P = [q(*p[1:3]) for p in k['p']]; g.line(P, fill=c, width=2)
        for i, p in enumerate(P): r = 3 if i < len(P) - 1 else 6; g.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=c)
        g.text((P[-1][0] + 7, P[-1][1] - 9), str(k['id']), fill=(255, 255, 255), font=font(19), stroke_width=2, stroke_fill=(0, 0, 0))
    g.text((10, 8), '   '.join(f'{t}' for t in col), fill=(255, 255, 255), font=font(20)); I.save(out, quality=88); print(out, I.size, {t: c for t, c in col.items()})


def names(src, table, out, t0):
    """names.json {"doan": 4, "morita": [7, 12], ...} + links -> data/<scene>.src.json with the play clock starting at t0."""
    tr = {k['id']: k['p'] for k in json.load(open(src))}; T = json.load(open(table)); res = {}
    for n, ids in T.items():
        if n.startswith('_'): continue
        res[n] = sorted([round(p[0] - t0, 3), p[1], p[2]] for i in (ids if isinstance(ids, list) else [ids]) for p in tr[i])
    json.dump(res, open(out, 'w')); print(out, len(res), 'players')


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('cmd', choices=['fit', 'refine', 'spread', 'check', 'people', 'at', 'link', 'top', 'name']); a.add_argument('file'); a.add_argument('rest', nargs='*'); a.add_argument('--dir', default='.'); a.add_argument('--out', default='check.jpg'); a.add_argument('--pan', type=float, default=12); a.add_argument('--teams'); a.add_argument('--t0', type=float, default=0); a.add_argument('--json'); a.add_argument('--pitch', default='105x68'); a.add_argument('--near', type=float, default=0); a.add_argument('--skip', default=''); o = a.parse_args(); T0 = time.time(); pitch(*map(float, o.pitch.split('x')))
    if o.cmd == 'fit': fit(o.file, o.rest[0])
    elif o.cmd == 'refine': refine(o.file, o.dir)
    elif o.cmd == 'spread': spread(o.file, o.rest, o.dir, o.pan)
    elif o.cmd == 'check': check(o.file, o.rest, o.dir, o.out)
    elif o.cmd == 'people': people(o.file, o.rest or list(json.load(open(o.file))['cams']), o.dir, o.teams, o.json, o.near, [tuple(map(int, q.split(','))) for q in o.skip.split()])
    elif o.cmd == 'link': link(o.file, o.rest[0])
    elif o.cmd == 'top': topview(o.file, o.out)
    elif o.cmd == 'name': names(o.file, o.rest[0], o.rest[1], o.t0)
    else:
        J = json.load(open(o.file)); c = J['cams'][o.rest[0]]
        for q in o.rest[1:]: v = [float(x) for x in q.split(',')]; print(q, '->', ground(c, J['k1'], np.array(J['C']), v[:2], v[2] if len(v) > 2 else 0.)[0].round(2))
    print('%.0f s' % (time.time() - T0), file=sys.stderr)
