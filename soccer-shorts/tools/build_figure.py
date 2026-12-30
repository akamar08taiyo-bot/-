#!/usr/bin/env python3
"""Build the player figures (body + kit) from the MakeHuman base mesh (CC0 assets).

usage: build_figure.py <makehuman/data dir> <out dir>

Output per body type:  <name>.bin / <name>.json  (rest pose, metres, +Z facing, Y up)
  parts: 0 skin  1 shirt  2 shorts  3 socks  4 boots  5 hair  6 eyes  7 gloves
"""
import sys, os, json
import numpy as np
from scipy.spatial import cKDTree

DATA, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SKIN, SHIRT, SHORTS, SOCKS, BOOTS, HAIR, EYES, GLOVES = range(8)

# ------------------------------------------------------------------ base mesh
V, groups, cur = [], {}, None
for l in open(f'{DATA}/3dobjs/base.obj'):
    if l.startswith('v '):
        V.append([float(a) for a in l.split()[1:4]])
    elif l.startswith('g '):
        cur = l.split()[1]
    elif l.startswith('f '):
        groups.setdefault(cur, []).append([int(a.split('/')[0]) - 1 for a in l.split()[1:]])
V0 = np.array(V)
RIG = json.load(open(f'{DATA}/rigs/default.mhskel'))
MHW = json.load(open(f'{DATA}/rigs/default_weights.mhw'))['weights']


def target(name):
    d = np.zeros_like(V0)
    for l in open(f'{DATA}/targets/{name}.target'):
        if l[0] in '#\n':
            continue
        a = l.split()
        d[int(a[0])] = [float(x) for x in a[1:4]]
    return d


def lohi(v):
    return {'min': max(0, 1 - 2 * v), 'average': 1 - abs(2 * v - 1), 'max': max(0, 2 * v - 1)}


def morph(muscle=.7, weight=.5, height=.5, prop=.8, race=None, extra=None):
    race = race or {'caucasian': 1}
    P = V0.copy()
    for r, w in race.items():
        P += w * target(f'macrodetails/{r}-male-young')
    m, wt = lohi(muscle), lohi(weight)
    for a, wa in m.items():
        for b, wb in wt.items():
            k = wa * wb
            if k <= 0:
                continue
            P += k * target(f'macrodetails/universal-male-young-{a}muscle-{b}weight')
            h = lohi(height)
            for hh in ('min', 'max'):
                if h[hh] > 0:
                    P += k * h[hh] * target(f'macrodetails/height/male-young-{a}muscle-{b}weight-{hh}height')
            if prop > .5:
                P += k * (2 * prop - 1) * target(f'macrodetails/proportions/male-young-{a}muscle-{b}weight-idealproportions')
    for t, w in (extra or {}).items():
        P += w * target(t)
    return P


# ------------------------------------------------------------------ skeleton: MakeHuman bones -> mocap joints
JOINTS = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck', 'Neck1', 'Head',
          'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
          'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
          'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
          'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']
PARENT = {'Hips': None, 'LowerBack': 'Hips', 'Spine': 'LowerBack', 'Spine1': 'Spine', 'Neck': 'Spine1', 'Neck1': 'Neck', 'Head': 'Neck1',
          'LeftShoulder': 'Spine1', 'LeftArm': 'LeftShoulder', 'LeftForeArm': 'LeftArm', 'LeftHand': 'LeftForeArm',
          'RightShoulder': 'Spine1', 'RightArm': 'RightShoulder', 'RightForeArm': 'RightArm', 'RightHand': 'RightForeArm',
          'LeftUpLeg': 'Hips', 'LeftLeg': 'LeftUpLeg', 'LeftFoot': 'LeftLeg', 'LeftToeBase': 'LeftFoot',
          'RightUpLeg': 'Hips', 'RightLeg': 'RightUpLeg', 'RightFoot': 'RightLeg', 'RightToeBase': 'RightFoot'}


def bone2joint(b):
    side = 'Left' if b.endswith('.L') else 'Right' if b.endswith('.R') else ''
    s = b.split('.')[0]
    if s in ('root', 'pelvis', 'spine05'):
        return 'Hips' if s != 'spine05' else 'LowerBack'
    if s in ('spine04',): return 'LowerBack'
    if s in ('spine03',): return 'Spine'
    if s in ('spine02', 'spine01', 'breast'): return 'Spine1'
    if s == 'neck01': return 'Neck'
    if s in ('neck02', 'neck03'): return 'Neck1'
    if s in ('clavicle', 'shoulder01'): return side + 'Shoulder'
    if s.startswith('upperarm'): return side + 'Arm'
    if s.startswith('lowerarm'): return side + 'ForeArm'
    if s.startswith(('wrist', 'metacarpal', 'finger')): return side + 'Hand'
    if s.startswith('upperleg'): return side + 'UpLeg'
    if s.startswith('lowerleg'): return side + 'Leg'
    if s == 'foot': return side + 'Foot'
    if s.startswith('toe'): return side + 'ToeBase'
    return 'Head'


def weights_full():
    W = np.zeros((len(V0), len(JOINTS)))
    for b, lst in MHW.items():
        j = JOINTS.index(bone2joint(b))
        for i, w in lst:
            W[i, j] += w
    s = W.sum(1, keepdims=True)
    return W / np.where(s > 0, s, 1)


W0 = weights_full()


def jpos(P, name):
    return P[RIG['joints'][name]].mean(0)


def bhead(P, b): return jpos(P, RIG['bones'][b]['head'])
def btail(P, b): return jpos(P, RIG['bones'][b]['tail'])


def joints(P):
    J = {'Hips': bhead(P, 'spine05'), 'LowerBack': bhead(P, 'spine05'), 'Spine': bhead(P, 'spine03'), 'Spine1': bhead(P, 'spine02'),
         'Neck': bhead(P, 'neck01'), 'Neck1': bhead(P, 'neck02'), 'Head': bhead(P, 'head')}
    for S, s in (('Left', 'L'), ('Right', 'R')):
        J[S + 'Shoulder'] = bhead(P, 'clavicle.' + s)
        J[S + 'Arm'] = bhead(P, 'upperarm01.' + s)
        J[S + 'ForeArm'] = bhead(P, 'lowerarm01.' + s)
        J[S + 'Hand'] = bhead(P, 'wrist.' + s)
        J[S + 'UpLeg'] = bhead(P, 'upperleg01.' + s)
        J[S + 'Leg'] = bhead(P, 'lowerleg01.' + s)
        J[S + 'Foot'] = bhead(P, 'foot.' + s)
        J[S + 'ToeBase'] = np.mean([bhead(P, f'toe{k}-1.{s}') for k in (1, 2, 3)], 0)
    J['HeadTop'] = btail(P, 'head')
    for S, s in (('Left', 'L'), ('Right', 'R')):
        J[S + 'HandEnd'] = bhead(P, 'finger3-1.' + s)
        J[S + 'ToeEnd'] = btail(P, 'toe2-3.' + s)
        J[S + 'Index'] = bhead(P, 'finger2-1.' + s); J[S + 'Pinky'] = bhead(P, 'finger5-1.' + s)
    return J


# ------------------------------------------------------------------ hand poses (baked into the rest mesh)
def rodr(ax, a):
    ax = ax / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


def curl_hands(P, amount):
    """bend the fingers a little so that running hands do not look like paddles"""
    Q = P.copy()
    for s, sg in (('L', 1), ('R', -1)):
        wr = bhead(P, 'wrist.' + s); mid = bhead(P, 'finger3-1.' + s)
        idx1, pky = bhead(P, 'finger2-1.' + s), bhead(P, 'finger5-1.' + s)
        across = pky - idx1; along = mid - wr
        n = np.cross(along, across) * sg              # palm normal
        for f in range(1, 6):
            chain = [f'finger{f}-{k}.{s}' for k in (1, 2, 3)]
            ang = np.array([.55, .75, .5]) * amount * (.45 if f == 1 else 1.0 + .08 * (f - 3))
            M = np.eye(4)
            acc = np.zeros((len(P), 4, 4)); wsum = np.zeros(len(P))
            for b, a in zip(chain, ang):
                h = bhead(P, b); d = btail(P, b) - h
                ax = np.cross(n, d) if f > 1 else -along * sg * 1.0
                ax = ax / np.linalg.norm(ax)
                # curl direction: finger tips move toward the palm normal side
                R = rodr(ax, a)
                T = np.eye(4); T[:3, :3] = R; T[:3, 3] = h - R @ h
                M = M @ T
                for i, w in MHW[b]:
                    acc[i] += w * M; wsum[i] += w
            sel = wsum > 1e-4
            rest = 1 - wsum[sel]
            ph = np.c_[Q[sel], np.ones(sel.sum())]
            A = acc[sel] + rest[:, None, None] * np.eye(4)
            Q[sel] = np.einsum('nij,nj->ni', A, ph)[:, :3]
    return Q


# ------------------------------------------------------------------ mesh helpers
def compact(P, W, F, extra=None):
    F = np.array(F)
    idx = np.unique(F)
    m = -np.ones(len(P), int); m[idx] = np.arange(len(idx))
    return P[idx], W[idx], m[F], idx


def vnormals(P, F):
    N = np.zeros_like(P)
    d1 = P[F[:, 2]] - P[F[:, 0]]; d2 = P[F[:, 3]] - P[F[:, 1]]
    fn = np.cross(d1, d2)
    for k in range(4):
        np.add.at(N, F[:, k], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def adjacency(F, n):
    from scipy.sparse import coo_matrix
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 3]], F[:, [3, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    A.data[:] = 1
    d = np.asarray(A.sum(1)).ravel()
    from scipy.sparse import diags
    return diags(1 / np.maximum(d, 1)) @ A


def boundary(F, n):
    from collections import Counter
    c = Counter()
    for f in F:
        for k in range(4):
            a, b = f[k], f[(k + 1) % 4]
            c[(min(a, b), max(a, b))] += 1
    e = [k for k, v in c.items() if v == 1]
    m = np.zeros(n, bool)
    if e: m[np.unique(np.array(e))] = True
    return m, e


def subdivide(P, W, F, A=None):
    """one Catmull-Clark step (creases kept on open borders)"""
    n = len(P); F = np.asarray(F)
    fp = P[F].mean(1); fw = W[F].mean(1)
    ed = {}; ef = []
    E = np.zeros((len(F), 4), int)
    for i, f in enumerate(F):
        for k in range(4):
            a, b = f[k], f[(k + 1) % 4]; key = (a, b) if a < b else (b, a)
            j = ed.get(key)
            if j is None:
                j = len(ef); ed[key] = j; ef.append([])
            ef[j].append(i); E[i, k] = j
    ev = np.array(list(ed.keys()))
    ep = P[ev].mean(1); ew = W[ev].mean(1)
    inner = np.array([len(x) == 2 for x in ef])
    for j in np.nonzero(inner)[0]:
        ep[j] = (P[ev[j]].sum(0) + fp[ef[j]].sum(0)) / 4
    # vertex points
    Fa = np.zeros_like(P); Ra = np.zeros_like(P); cnt = np.zeros(n); ecn = np.zeros(n)
    for k in range(4):
        np.add.at(Fa, F[:, k], fp); np.add.at(cnt, F[:, k], 1)
    em = P[ev].mean(1)
    np.add.at(Ra, ev[:, 0], em); np.add.at(Ra, ev[:, 1], em); np.add.at(ecn, ev[:, 0], 1); np.add.at(ecn, ev[:, 1], 1)
    c = np.maximum(cnt, 1)[:, None]
    vp = (Fa / c + 2 * Ra / np.maximum(ecn, 1)[:, None] + (c - 3) * P) / c
    bm, _ = boundary(F, n)
    bs = np.zeros_like(P); bc = np.zeros(n)
    be = ev[~inner]
    if len(be):
        np.add.at(bs, be[:, 0], P[be[:, 1]]); np.add.at(bs, be[:, 1], P[be[:, 0]]); np.add.at(bc, be[:, 0], 1); np.add.at(bc, be[:, 1], 1)
        vp[bm] = .75 * P[bm] + .25 * bs[bm] / np.maximum(bc[bm], 1)[:, None]
    P2 = np.concatenate([vp, ep, fp]); W2 = np.concatenate([W, ew, fw])
    o1, o2 = n, n + len(ep)
    F2 = []
    for i, f in enumerate(F):
        for k in range(4):
            F2.append([f[k], o1 + E[i, k], o2 + i, o1 + E[i, (k + 3) % 4]])
    return P2, W2, np.array(F2)


def drape(P, F, N, dmin, iters=30, lam=.6, cap=None):
    """taut membrane over the body: a height field along smoothed normals; cap limits how far it may lift off"""
    A = adjacency(F, len(P)); h = dmin.copy(); N = N.copy()
    for _ in range(8): N = A @ N * .6 + N * .4
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    hi = dmin + (cap if cap is not None else 9)
    for k in range(iters):
        Q = P + N * h[:, None]; L_ = A @ Q - Q
        h = np.clip(h + lam * np.einsum('ij,ij->i', L_, N), dmin, hi)
    for _ in range(6): h = .4 * h + .6 * (A @ h)
    return P + N * h[:, None]


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def fbm(p, seed=0, octv=3):
    r = np.random.RandomState(seed); s = 0; a = 1
    for o in range(octv):
        for _ in range(3):
            k = r.normal(size=3) * 2 ** o; s = s + a * np.sin(p @ k + r.uniform(0, 6.28)) / 3
        a *= .5
    return s


J = lambda n: JOINTS.index(n)


def build(name, height_m, body, hair, hands=1.15, sleeves='short', beard=0.0, gloves=False):
    P = morph(**body)
    ground = P[np.unique(np.array(groups['body']))][:, 1].min()
    top = P[np.unique(np.array(groups['body']))][:, 1].max()
    sc = height_m / (top - ground)
    P = curl_hands(P, hands)
    P = P.copy(); P[:, 1] -= ground; P *= sc
    J3 = {k: (v - [0, ground, 0]) * sc for k, v in joints(morph(**body)).items()}
    u = sc                                                  # one MakeHuman unit (0.1 m) in metres
    parts = []                                              # (P, W, F, part, tint)

    # ---------------- cloth from the helper-tights surface.  Hems are cut in the shader (aCut = signed distance to the hem, metres)
    tp, tw, tf, _ = compact(P, W0, groups['helper-tights'])
    tp, tw, tf = subdivide(tp, tw, tf)
    tn = vnormals(tp, tf)
    arm = tw[:, [J('LeftArm'), J('RightArm')]].sum(1); fore = tw[:, [J('LeftForeArm'), J('RightForeArm'), J('LeftHand'), J('RightHand')]].sum(1)
    foot = tw[:, [J('LeftFoot'), J('RightFoot'), J('LeftToeBase'), J('RightToeBase')]].sum(1)

    def along(a, b, pts):                                   # 0..1 position along a limb, per side
        t = np.zeros(len(pts)); L = 1
        for k, S in enumerate(('Left', 'Right')):
            A, B = J3[S + a], J3[S + b]; d = B - A; L = np.linalg.norm(d)
            m = (pts[:, 0] >= 0) == (k == 0)
            t[m] = (pts[m] - A) @ d / (d @ d)
        return t, L
    (tarm, La), (tfore, Lf) = along('Arm', 'ForeArm', tp), along('ForeArm', 'Hand', tp)
    (tleg, Ll), (tshin, Ls) = along('UpLeg', 'Leg', tp), along('Leg', 'Foot', tp)
    y = tp[:, 1]; hipy = J3['LeftUpLeg'][1]; kneey = J3['LeftLeg'][1]; anky = J3['LeftFoot'][1]; necky = J3['Neck'][1]
    isarm = (arm + fore) > .5
    mid = (np.abs(tp[:, 0]) < .06 * u) & (y < hipy + 1.5 * u) & (y > kneey)
    crotch = y[mid].min()

    def cloth(cutf, dist, part, iters=40, extra=None, cap=None, smw=4):
        """cutf(points, index) -> (n,3) distances to the hems; the mesh reaches a little beyond the cut"""
        cut0 = cutf(tp, np.arange(len(tp))); keep = cut0.min(1) > -.028
        f = tf[keep[tf].all(1)]
        p, w, f, i = compact(tp, tw, f); n = tn[i]
        q = drape(p, f, n, dist[i], iters=iters, cap=None if cap is None else cap[i])
        if extra: q = extra(q, p, n, i)
        A = adjacency(f, len(p))
        if part == SHIRT: q = hang(q, i, A)
        for _ in range(smw): w = .5 * w + .5 * (A @ w)
        parts.append((q, w, f, part, q, cutf(q, i))); return q, f, i

    BIG = 9.
    # shirt
    hem = crotch + .42 * u
    ang = np.arctan2(tp[:, 0], tp[:, 2] - J3['Neck'][2] * .3)
    # neckline: the plane through the nape and the notch above the breastbone
    body_p = P[np.unique(np.array(groups['body']))]
    def surf(yq, back):
        c = body_p[(np.abs(body_p[:, 0]) < .14 * u) & (np.abs(body_p[:, 1] - yq) < 1.2 * u)]; c = c[(c[:, 2] < J3['Neck'][2]) if back else (c[:, 2] > J3['Neck'][2])]
        k = np.argsort(np.abs(c[:, 1] - yq))[:3]; return c[k][:, 2].min() if back else c[k][:, 2].max()
    yb, yf = necky + .26 * u, J3['LeftShoulder'][1] + .10 * u
    zb, zf = surf(yb, True), surf(yf, False)
    slope = np.clip((yf - yb) / (zf - zb), -.9, -.3); print(name, 'neckline back %.3f,%.3f front %.3f,%.3f slope %.2f' % (yb, zb, yf, zf, slope)); nk = np.hypot(1, slope)
    def below_neck(P_): return (yb + slope * (P_[:, 2] - zb) + .62 * u * smoothstep(.30 * u, 1.05 * u, np.abs(P_[:, 0])) - P_[:, 1]) / nk
    neck_g = np.array([0, -1, slope]) / nk
    tilt = 1 / np.clip(np.sqrt(np.clip(1 - (tn @ neck_g) ** 2, 0, 1)), .30, 1)      # plane distance -> distance along the cloth
    def arm_t(P_, a_, b_):
        t_, L_a = along(a_, b_, P_); return t_, L_a
    def shirt_cut(P_, i_):
        ia = isarm[i_]
        ce = (.74 - arm_t(P_, 'Arm', 'ForeArm')[0]) * La if sleeves == 'short' else (.95 - arm_t(P_, 'ForeArm', 'Hand')[0]) * Lf
        return np.c_[np.where(ia, BIG, P_[:, 1] - hem), np.where(ia, BIG, below_neck(P_) * tilt[i_]), np.where(ia, ce, BIG)]
    top = smoothstep(necky - 2.2 * u, necky - .5 * u, y)
    d_t = .10 + .22 * (1 - smoothstep(hem, necky - 1.8 * u, y))
    # a sleeve hangs from the shoulder: tight over the top of the arm, loose under it
    under = np.zeros(len(tp))
    for k_, S_ in enumerate(('Left', 'Right')):
        ax_ = J3[S_ + 'ForeArm'] - J3[S_ + 'Arm']; ax_ /= np.linalg.norm(ax_); uv_ = np.array([0, 1., 0]) - ax_ * ax_[1]; uv_ /= np.linalg.norm(uv_)
        m_ = (tp[:, 0] >= 0) == (k_ == 0); under[m_] = .5 - .5 * (tn[m_] @ uv_)
    d_a = (.06 + (.05 + .17 * under) * smoothstep(.10, .75, tarm)) if sleeves == 'short' else (.09 + .10 * smoothstep(.15, .75, tarm))
    d = np.where(isarm, d_a, d_t) * (1 - .45 * top) * u
    shoulder = np.exp(-((tarm - .12) / .22) ** 2) * (tn[:, 1] > .1)
    cap = (.95 - .87 * np.maximum(top * (tn[:, 1] > .2), np.where(np.abs(tp[:, 0]) > .8 * u, shoulder, 0))) * u
    if sleeves == 'short': cap = np.where(isarm, np.minimum(cap, .10 * u), cap)
    def hang(q, i, A):
        """cloth between two humps does not follow the body: convex cross-sections that hang from the chest"""
        tor = ~isarm[i]; ys = np.arange(hem - .6 * u, necky - .9 * u, .12 * u); th = np.linspace(-np.pi, np.pi, 73)[:-1]; tb = np.zeros((len(ys), 72)); cz = np.zeros(len(ys))
        side = np.abs(q[:, 0]) < 1.75 * u
        for k_, yy in enumerate(ys):
            m_ = tor & side & (np.abs(q[:, 1] - yy) < .16 * u); a_ = q[m_]; cz[k_] = (a_[:, 2].min() + a_[:, 2].max()) / 2
            sup = (a_[:, :1] * np.sin(th) + (a_[:, 2:3] - cz[k_]) * np.cos(th)).max(0)
            dth = np.abs((th[:, None] - th[None] + np.pi) % (2 * np.pi) - np.pi); tb[k_] = np.where(dth < 1.35, sup[None] / np.maximum(np.cos(dth), .2), 9).min(1)
        # vertical: upper concave envelope of every column, partly applied
        env = tb.copy()
        for c_ in range(72):
            hull_ = []
            for k_ in range(len(ys)):
                while len(hull_) > 1 and (tb[hull_[-1], c_] - tb[hull_[-2], c_]) * (k_ - hull_[-1]) <= (tb[k_, c_] - tb[hull_[-1], c_]) * (hull_[-1] - hull_[-2]): hull_.pop()
                hull_.append(k_)
            env[:, c_] = np.interp(np.arange(len(ys)), hull_, tb[hull_, c_])
        tb = tb + .62 * (env - tb)
        from scipy.ndimage import gaussian_filter, map_coordinates
        tb = gaussian_filter(tb, (1.2, 1.0), mode=('nearest', 'wrap')); czv = np.interp(q[:, 1], ys, cz)
        r_ = np.hypot(q[:, 0], q[:, 2] - czv); an = np.arctan2(q[:, 0], q[:, 2] - czv)
        R_ = map_coordinates(tb, [np.clip((q[:, 1] - ys[0]) / (ys[1] - ys[0]), 0, len(ys) - 1), (an + np.pi) / (2 * np.pi) * 72], order=1, mode='grid-wrap')
        k_ = tor * smoothstep(necky - 1.3 * u, necky - 2.6 * u, q[:, 1]) * .96
        # leave the armpit sides alone
        k_ = k_ * (1 - smoothstep(1.0 * u, 1.6 * u, np.abs(q[:, 0])) * smoothstep(necky - 4.2 * u, necky - 2.6 * u, q[:, 1]))
        g = 1 + np.maximum(R_ - r_, 0) / np.maximum(r_, 1e-4) * k_
        out_ = q.copy(); out_[:, 0] *= g; out_[:, 2] = czv + (q[:, 2] - czv) * g
        for _ in range(3): out_ = np.where((k_ > .02)[:, None], .5 * out_ + .5 * (A @ out_), out_)
        return out_
    q, f, i = cloth(shirt_cut, d, SHIRT, 180, cap=cap, smw=14)
    # skirt: hang the hem 7 cm lower than the body surface allows
    p_, w_, f_, pt_, ref_, c_ = parts.pop()
    bm, be = boundary(f_, len(p_)); lowb = bm & (c_[:, 0] < .03) & (c_[:, 1] > .1) & (c_[:, 2] > .1)
    ring = np.nonzero(lowb)[0]
    # snap the lowest ring to one height, then add three rings below it
    cen = np.array([0, 0, p_[ring][:, 2].mean()])
    rad = p_[ring] - cen; rad[:, 1] = 0; rn = rad / np.linalg.norm(rad, axis=1, keepdims=True)
    # convex-ish outline so that the hem closes over the crotch
    th = np.arctan2(rad[:, 0], rad[:, 2]); R = np.linalg.norm(rad, axis=1)
    tt = np.linspace(-np.pi, np.pi, 361); sup = np.array([(R * np.cos(th - t)).max() for t in tt]); hull = np.interp(th, tt, [min((sup / np.maximum(np.cos(tt - t), .2))[np.abs(((tt - t + np.pi) % (2 * np.pi)) - np.pi) < 1.2]) for t in tt])
    newp, neww, newr, newc, prev, base_len = [p_], [w_], [ref_], [c_], ring, len(p_)
    lw = w_[ring].copy(); hips = J('Hips'); mixw = lw * .55; mixw[:, hips] += .45
    nf = [list(x) for x in f_]; dirs = {}
    for x in f_:
        for k in range(4): dirs[(x[k], x[(k + 1) % 4])] = 1
    pos_of = {b: k for k, b in enumerate(ring)}
    R0 = R.copy()
    for s_ in range(1, 5):
        yk = (p_[ring][:, 1] * (1 - s_ / 4) + hem * s_ / 4) - .15 * u * s_
        rr = R0 + (np.minimum(np.maximum(hull, R0), R0 + .5 * u) + .06 * u - R0) * [0, .5, .85, 1, .97][s_]
        pk = np.c_[cen[0] + rn[:, 0] * rr, yk, cen[2] + rn[:, 2] * rr]
        ids = base_len + np.arange(len(ring)); base_len += len(ring)
        newp.append(pk); neww.append(mixw); rk = ref_[ring].copy(); rk[:, 1] -= .15 * u * s_; newr.append(rk)
        ck = c_[ring].copy(); ck[:, 0] = .15 * u * (4 - s_) - .004; newc.append(ck)
        for a_, b_ in be:
            if a_ in pos_of and b_ in pos_of:
                ia, ib = pos_of[a_], pos_of[b_]
                if (a_, b_) in dirs: nf.append([prev[ib], prev[ia], ids[ia], ids[ib]])
                else: nf.append([prev[ia], prev[ib], ids[ib], ids[ia]])
        prev = ids
    c_[:, 0] = np.where(c_[:, 1] < BIG, np.maximum(c_[:, 0], .05), c_[:, 0]); newc[0] = c_
    q = np.concatenate(newp); f = np.array(nf); A = adjacency(f, len(q))
    bm2, _ = boundary(f, len(q)); sel = (~bm2) & (q[:, 1] < hem + 1.2 * u)
    for _ in range(6): q2 = .5 * q + .5 * (A @ q); q[sel] = q2[sel]
    parts.append((q, np.concatenate(neww), f, SHIRT, q, np.concatenate(newc)))
    hem_y = q[:, 1].min()

    # shorts (their waist hides under the shirt)
    out = np.where(tp[:, 0] >= 0, 1, -1) * tn[:, 0]
    tl = np.clip(tleg, 0, 1.2)
    sh_end = .80
    d = (.08 + (.29 + .10 * out) * smoothstep(.10, .80, tl)) * u
    def shorts_cut(P_, i_):
        t_ = along('UpLeg', 'Leg', P_)[0]
        return np.c_[np.where(isarm[i_], -BIG, np.where(tp[i_, 1] > crotch - .1 * u, BIG, (sh_end - t_) * Ll)), np.where(isarm[i_], -BIG, hipy + .9 * u - P_[:, 1]), np.full(len(P_), BIG)]
    cloth(shorts_cut, d, SHORTS, 34, smw=8)

    # socks
    def socks_cut(P_, i_):
        t_ = along('Leg', 'Foot', P_)[0]
        return np.c_[np.where(isarm[i_], -BIG, (t_ - .125) * Ls), np.where(isarm[i_], -BIG, P_[:, 1] - (anky - .12 * u) - .16 * np.maximum(P_[:, 2] - J3['LeftFoot'][2], 0)), np.full(len(P_), BIG)]
    front = np.maximum(tn[:, 2], 0)
    pad = front * smoothstep(.22, .34, tshin) * (1 - smoothstep(.72, .86, tshin))
    d = (.045 + .015 * (1 - smoothstep(.125, .17, tshin)) + .06 * pad) * u
    cloth(socks_cut, d, SOCKS, 10, smw=2)

    # boots: low cut, collar dips behind the ankle
    def boot_cut(P_, i_):
        dz = P_[:, 2] - J3['LeftFoot'][2]
        return np.c_[np.where(isarm[i_] | (tshin[i_] < .5), -BIG, anky + .10 * u + .10 * np.maximum(-dz, 0) + .16 * np.maximum(dz, 0) - P_[:, 1]), np.full(len(P_), BIG), np.full(len(P_), BIG)]
    def flat(q, p, n, i):
        q = q.copy(); yb_ = q[:, 1]
        sole = p[:, 1] < .55 * u
        q[:, 1] = np.where(sole, np.maximum(yb_, .0) * .75, yb_); return q
    cloth(boot_cut, np.full(len(y), .085 * u), BOOTS, 16, flat, smw=1)

    # ---------------- skin: only what the kit does not cover
    bp, bw, bf, bid = compact(P, W0, groups['body'])
    bn = vnormals(bp, bf)
    barm = bw[:, [J('LeftArm'), J('RightArm')]].sum(1); bfore = bw[:, [J('LeftForeArm'), J('RightForeArm')]].sum(1)
    bhand = bw[:, [J('LeftHand'), J('RightHand')]].sum(1); bfoot = bw[:, [J('LeftFoot'), J('RightFoot'), J('LeftToeBase'), J('RightToeBase')]].sum(1)
    btarm, btfore = along('Arm', 'ForeArm', bp)[0], along('ForeArm', 'Hand', bp)[0]
    btleg, btshin = along('UpLeg', 'Leg', bp)[0], along('Leg', 'Foot', bp)[0]
    sleeve_end = .74
    by = bp[:, 1]; bisarm = (barm + bfore + bhand) > .5
    lim = (btarm > sleeve_end - .22) if sleeves == 'short' else (btfore > .80)
    kneezone = (~bisarm) & (by < hipy - .5 * u) & (btleg > sh_end - .25) & (btshin < .19)
    bk = below_neck(bp); head = (~bisarm) & (bk < .10) & (np.abs(bp[:, 0]) < 2.1 * u)   # the skin runs on well below the neckline, so no gap shows inside the collar
    keep = np.where(bisarm, lim, kneezone | head)
    # tuck the skin under the cloth so that nothing pokes through
    shrink = np.zeros(len(bp))
    if sleeves == 'short': shrink += np.where(bisarm, .10 * (1 - smoothstep(sleeve_end - .16, sleeve_end - .02, btarm)), 0)
    shrink += np.where(kneezone, .10 * (1 - smoothstep(sh_end - .14, sh_end, btleg)) + .05 * smoothstep(.135, .17, btshin), 0)
    shrink += np.where(head, .07 * smoothstep(-.002, .014, bk), 0)
    bq = bp - bn * (shrink * u)[:, None]
    f = bf[keep[bf].all(1)]
    # open mouth cavity / nostril interior are not needed: remove faces that look inward near the mouth
    hc = np.array([0, J3['Head'][1] + .55 * u, J3['Head'][2] + .1 * u])
    fc = bp[f].mean(1); fnn = np.cross(bp[f[:, 2]] - bp[f[:, 0]], bp[f[:, 3]] - bp[f[:, 1]])
    fnn /= np.maximum(np.linalg.norm(fnn, axis=1, keepdims=True), 1e-12)
    ishead = fc[:, 1] > necky + .3 * u
    inward = ishead & (np.einsum('ij,ij->i', fnn, fc - hc) < -.05 * u) & (fc[:, 1] < J3['Head'][1] + .45 * u) & (np.abs(fc[:, 0]) < .5 * u) & (fc[:, 2] < P[np.unique(np.array(groups['helper-l-eye']))][:, 2].mean() + .12 * u)
    f = f[~inward]
    kp, kw, kf, kid = compact(bq, bw, f)
    part = SKIN
    parts.append((kp, kw, kf, SKIN, kp, None))
    skin_index = kid

    # ---------------- eyes
    for g in ('helper-l-eye', 'helper-r-eye'):
        ep_, ew_, ef_, _ = compact(P, W0, groups[g])
        ew_ = np.zeros_like(ew_); ew_[:, J('Head')] = 1
        parts.append((ep_, ew_, ef_, EYES, ep_, None))

    # ---------------- hair from the scalp: an opaque cap plus thin shells that the shader breaks up into strands
    eye_y = P[np.unique(np.array(groups['helper-l-eye']))][:, 1].mean()
    if hair:
        hp, hw, hf, hid = compact(P, W0, groups['body'])
        ears = np.zeros(len(V0), bool)
        for t in ('ears/l-ear-scale-incr', 'ears/r-ear-scale-incr'):
            ears |= np.linalg.norm(target(t), axis=1) > 1e-4
        hd = hp[:, 1] > necky + .2 * u
        zc = J3['HeadTop'][2] + .15 * u
        # smooth the head (without ears) first, then choose the scalp on the smooth shape
        A = adjacency(hf, len(hp)); sm = hp.copy(); e_ = ears[hid]
        for k in range(60):
            s2 = A @ sm; g = np.where(e_, 1.0, .0)[:, None]; sm = sm * (1 - g) + s2 * g
        zr = (sm[:, 2] - zc) / u; yr = (sm[:, 1] - eye_y) / u; xr = np.abs(sm[:, 0]) / u
        front, back, sideh = hair.get('front', .66), hair.get('back', -.95), hair.get('side', .02)
        # hairline: forehead, temple recess, sideburn in front of the ear, arch over the ear, nape
        fz = smoothstep(.30, .95, zr); bz = smoothstep(-.10, -.50, zr)
        line = sideh + (front - sideh) * fz + (back - sideh) * bz + .10 * np.exp(-((zr - .52) / .16) ** 2)
        c_h = (yr - line) * u
        keep = hd & (c_h > -.03) & (sm[:, 1] > necky + .2 * u)
        f = hf[keep[hf].all(1)]
        gp, gw, gf, gid = compact(np.c_[sm, c_h[:, None]], hw, f)
        c_h = gp[:, 3]; gp = gp[:, :3]; gn = vnormals(gp, gf)
        yy = (gp[:, 1] - eye_y) / u; zz = (gp[:, 2] - zc) / u
        topw = smoothstep(.45, 1.05, yy)
        e = smoothstep(-.004, hair.get('fade', .022), c_h)
        L_ = hair.get('len', .22) * (hair.get('sides', .55) + (1 - hair.get('sides', .55)) * topw) * (.25 + .75 * e)
        clump = fbm(gp / u * hair.get('freq', 3.2), hair.get('seed', 1), 3)
        L_ = L_ * (1 + hair.get('rough', .35) * clump) * u
        sw_ = np.array(hair.get('sweep', [0, .15, .25]), float)
        gw = np.zeros_like(gw); gw[:, J('Head')] = 1
        NS = hair.get('shells', 9)
        for k in range(NS + 1):
            t = k / NS
            dirv = gn + (sw_ * topw[:, None] + np.array([0, -.25, -.1]) * (1 - topw[:, None])) * t * hair.get('bend', 1.)
            dirv /= np.linalg.norm(dirv, axis=1, keepdims=True)
            q = gp + dirv * (L_ * t + .006)[:, None]
            parts.append((q, gw, gf, HAIR, gp, np.c_[c_h, np.full(len(gp), t), np.full(len(gp), BIG)]))

    if gloves:
        pass
    # ---------------- merge
    PP, NN, WW, FF, PT, RF, CT = [], [], [], [], [], [], []
    off = 0
    for p, w, f, pt, ref, ct in parts:
        n = vnormals(p, f)
        PP.append(p); NN.append(n); WW.append(w); FF.append(f + off); PT.append(np.full(len(p), pt)); RF.append(ref); CT.append(np.full((len(p), 3), BIG) if ct is None else ct if pt == HAIR else np.clip(ct, -.25, .25)); off += len(p)   # clipped: a steep step between two triangles shows as white specks at the seams
    PP, NN, WW, FF, PT, RF, CT = map(np.concatenate, (PP, NN, WW, FF, PT, RF, CT))
    # quads -> triangles along the shorter diagonal
    d1 = np.linalg.norm(PP[FF[:, 0]] - PP[FF[:, 2]], axis=1); d2 = np.linalg.norm(PP[FF[:, 1]] - PP[FF[:, 3]], axis=1)
    T = np.where((d1 <= d2)[:, None], np.c_[FF[:, [0, 1, 2]], FF[:, [0, 2, 3]]], np.c_[FF[:, [0, 1, 3]], FF[:, [1, 2, 3]]]).reshape(-1, 3)
    # four strongest weights
    o = np.argsort(-WW, 1)[:, :4]; w4 = np.take_along_axis(WW, o, 1); w4 /= w4.sum(1, keepdims=True)
    # ---------------- painted detail (face), stored per vertex: r = brow/beard/lip mask, g = blush/AO
    paint = np.zeros((len(PP), 4))
    eyeL = P[np.unique(np.array(groups['helper-l-eye']))].mean(0)
    s = PT == SKIN
    X = np.abs(PP[:, 0]); Y = PP[:, 1]; Z = PP[:, 2]
    ex, ey, ez = eyeL
    face = s & (Z > J3['Head'][2] + .55 * u) & (Y > necky)
    bx = (X - ex) / u; byy = (Y - ey) / u
    arch = .26 + .05 * np.cos(np.clip((bx - .05) / .32, -1.5, 1.5) * 1.3)
    brow = np.exp(-((byy - arch) / .042) ** 4) * smoothstep(-.27, -.18, bx) * (1 - smoothstep(.24, .36, bx))
    # (the eyebrows are drawn in the shader: the mesh is too coarse for them)
    if hair:
        tr_ = cKDTree(gp[c_h > .006]); dd_, _ = tr_.query(PP, distance_upper_bound=.012); paint[:, 0] = np.where(s & (dd_ < .012), np.maximum(paint[:, 0], 1), paint[:, 0])
    mouth = P[RIG['joints'][RIG['bones']['oris05']['head']]].mean(0) if 'oris05' in RIG['bones'] else np.array([0, ey - .75 * u, 0])
    lips_y = P[[i for i, w in MHW['oris05'] if w > .5] + [i for i, w in MHW['oris01'] if w > .5]][:, 1].mean() if 'oris05' in MHW else mouth[1]
    lip = np.exp(-((Y - lips_y) / (.085 * u)) ** 4) * (1 - smoothstep(.17 * u, .27 * u, X)) * (Z > ez + .02 * u)
    paint[:, 1] = np.where(face, lip, 0)
    jaw = smoothstep(ey - .62 * u, ey - .95 * u, Y) * smoothstep(J3['Head'][2] - .1 * u, J3['Head'][2] + .35 * u, Z) * smoothstep(necky + .35 * u, necky + .75 * u, Y)
    mous = np.exp(-((Y - (lips_y + .17 * u)) / (.07 * u)) ** 2) * (1 - smoothstep(.22 * u, .32 * u, X)) * (Z > ez)
    paint[:, 2] = np.where(s, np.maximum(jaw, mous) * (1 - lip), 0)
    # iris: distance of an eye vertex from the pupil axis
    ee = PT == EYES
    r = np.hypot(X - ex, Y - ey); paint[:, 0] = np.where(ee, 1 - smoothstep(.058 * u, .072 * u, r) * 1.0, paint[:, 0])
    paint[:, 1] = np.where(ee, 1 - smoothstep(.022 * u, .034 * u, r), paint[:, 1])
    # crude ambient occlusion: how buried is a vertex among its neighbours (6 cm rays)
    solid = (PT != HAIR) | (CT[:, 1] < .01)
    tree = cKDTree(PP[solid]); ao = np.ones(len(PP))
    for rad, k in ((.05, .5), (.10, .5)):
        q = tree.query_ball_point(PP + NN * rad * .8, rad * .72, return_length=True)
        ref = np.percentile(q[q > 0], 80) if (q > 0).any() else 1
        ao -= k * np.clip(q / max(ref, 1), 0, 1.4) * .45
    paint[:, 3] = np.clip(ao, .25, 1)
    save(name, PP, NN, o, w4, T, PT, paint, RF, CT, J3, height_m, u, dict(hem=float(hem_y), collar=float(necky), sleeve=sleeve_end, eye=[float(a) for a in eyeL]))


def save(name, P, N, J4, W4, T, PT, paint, RF, CT, J3, h, u, meta):
    nv, nt = len(P), len(T)
    blob = b''.join([P.astype('<f4').tobytes(), N.astype('<f4').tobytes(), J4.astype('u1').tobytes(),
                     np.round(W4 * 255).astype('u1').tobytes(), PT.astype('u1').tobytes(), b'\0' * (-nv % 4),
                     np.round(np.clip(paint, 0, 1) * 255).astype('u1').tobytes(), RF.astype('<f4').tobytes(), CT.astype('<f4').tobytes(), T.astype('<u4').tobytes()])
    open(f'{OUT}/{name}.bin', 'wb').write(blob)
    json.dump(dict(name=name, verts=nv, tris=nt, joints=JOINTS, parent=[JOINTS.index(PARENT[j]) if PARENT[j] else -1 for j in JOINTS],
                   rest={k: [round(float(a), 5) for a in v] for k, v in J3.items()}, height=h, unit=u, meta=meta), open(f'{OUT}/{name}.json', 'w'))
    print(name, 'verts', nv, 'tris', nt, 'size', round(len(blob) / 1e6, 2), 'MB', {p: int((PT == p).sum()) for p in range(8)})


HAIRS = dict(
    short=dict(len=.24, sides=.38, rough=.35, freq=4, sweep=[0, .1, .5]),
    medium=dict(len=.36, sides=.40, rough=.40, freq=3, sweep=[.15, .0, .7], front=.60),
    mop=dict(len=.60, sides=.7, rough=.45, freq=2.6, front=.52, side=-.05, sweep=[.2, -.1, .8]),
    crop=dict(len=.07, sides=.8, rough=.15, freq=6, shells=5),
    afro=dict(len=.95, sides=.9, rough=.20, freq=5, sweep=[0, .1, 0], shells=12, bend=.2),
)
if __name__ == '__main__':
    cau, afr, asi = {'caucasian': 1}, {'african': 1}, {'asian': 1}
    only = set(sys.argv[3:])
    todo = dict(
        jpn_std=(1.78, dict(muscle=.68, weight=.45, height=.5, prop=.75, race=asi), HAIRS['medium']),
        jpn_small=(1.70, dict(muscle=.80, weight=.50, height=.5, prop=.60, race=asi), HAIRS['short']),
        jpn_tall=(1.87, dict(muscle=.72, weight=.48, height=.55, prop=.80, race=asi), HAIRS['short']),
        eur_std=(1.82, dict(muscle=.72, weight=.45, height=.5, prop=.80, race=cau), HAIRS['short']),
        eur_mop=(1.82, dict(muscle=.68, weight=.45, height=.5, prop=.80, race=cau), HAIRS['mop']),
        eur_tall=(1.94, dict(muscle=.75, weight=.50, height=.6, prop=.80, race=cau), HAIRS['short']),
        afr_std=(1.80, dict(muscle=.78, weight=.45, height=.5, prop=.80, race=afr), HAIRS['crop']),
        afr_big=(1.91, dict(muscle=.95, weight=.58, height=.55, prop=.75, race=afr), HAIRS['crop']),
        afro_big=(1.93, dict(muscle=.80, weight=.48, height=.55, prop=.75, race={'caucasian': .5, 'african': .5}), HAIRS['afro']),
    )
    for n, (h, b, hr) in todo.items():
        if only and n not in only: continue
        build(n, h, b, hr)
    # the same man with closed fists:  build_figure.py <data> <out> jpn_tall_fist
    for n in [k for k in only if k.endswith('_fist')]:
        h, b, hr = todo[n[:-5]]; build(n, h, b, hr, hands=2.45)
    gk = dict(gk_eur=(1.96, dict(muscle=.70, weight=.45, height=.6, prop=.8, race=cau), HAIRS['medium']),
              gk_jpn=(1.85, dict(muscle=.70, weight=.48, height=.5, prop=.75, race=asi), HAIRS['short']))
    for n, (h, b, hr) in gk.items():
        if only and n not in only: continue
        build(n, h, b, hr, hands=.15, sleeves='long')
