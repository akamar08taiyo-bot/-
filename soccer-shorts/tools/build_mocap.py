#!/usr/bin/env python3
"""CMU motion capture (BVH) -> looped locomotion cycles and action clips for the players.
usage: build_mocap.py <dir with *.bvh> <out dir>
Data: mocap.cs.cmu.edu (free to use, created with funding from NSF EIA-0196217)."""
import sys, os, json
import numpy as np
from bvh import *

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
J = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck', 'Neck1', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
     'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']
MIR = [J.index(n.replace('Left', '#').replace('Right', 'Left').replace('#', 'Right')) for n in J]


def reduce(fn):
    names, par, off, ends, Q, root, dt = load(fn)
    Q, root = Q[1:], root[1:]                      # frame 0 is the T-pose
    G, P = fk(names, par, off, Q, root)
    ix = [names.index(n) for n in J]
    q = np.zeros((len(Q), len(J), 4))
    for k, n in enumerate(J):
        j = names.index(n); p = par[j]
        while p >= 0 and names[p] not in J: p = par[p]
        if p < 0: q[:, k] = G[:, j]
        else:
            a = G[:, p].copy(); a[:, :3] *= -1; q[:, k] = qm(a, G[:, j])
    return q, root, P[:, ix], dt, names


def yaw_fix(q, root, ang):
    """rotate the whole clip about the vertical axis"""
    r = np.tile([0, np.sin(ang / 2), 0, np.cos(ang / 2)], (len(q), 1))
    q = q.copy(); q[:, 0] = qm(r, q[:, 0]); return q, qr(r, root)


def cont(q):
    q = q.copy()
    for i in range(1, len(q)):
        s = np.sum(q[i] * q[i - 1], -1) < 0; q[i][s] *= -1
    return q


def nl(a, b, t):
    s = np.sign(np.sum(a * b, -1, keepdims=True)); s[s == 0] = 1
    r = a * (1 - t) + b * s * t; return r / np.linalg.norm(r, axis=-1, keepdims=True)


def cycle(name, lo=.5, hi=1.15, N=48, win=None):
    q, root, P, dt, _ = reduce(f'{SRC}/{name}.bvh'); q = cont(q)
    if win: q, root, P = q[win[0]:win[1]], root[win[0]:win[1]], P[win[0]:win[1]]
    n = len(q); best = None
    use = [J.index(x) for x in ('LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftArm', 'RightArm', 'Spine')]
    for L in range(int(lo / dt), min(int(hi / dt), n - 6)):
        for i in range(0, n - L - 5, 2):
            e = 0
            for d in (0, 5):
                c = np.abs(np.sum(q[i + d][use] * q[i + L + d][use], -1)).clip(0, 1); e += np.sum(np.arccos(c) ** 2)
            v = np.linalg.norm(root[i + L] - root[i]) / (L * dt)
            e += .002 * abs(i + L / 2 - n / 2) / n
            if best is None or e < best[0]: best = (e, i, L)
    e, i, L = best
    d = root[i + L] - root[i]; ang = np.arctan2(d[0], d[2]); q, root = yaw_fix(q, root, -ang)
    dist = np.linalg.norm(d[[0, 2]]); T = L * dt
    # resample, cross-fading the last fifth into the frames before the start is not possible -> spread the closing error
    ts = i + np.arange(N) / N * L; a = np.floor(ts).astype(int); f = (ts - a)
    qs = nl(q[a], q[np.minimum(a + 1, n - 1)], f[:, None, None]); rs = root[a] * (1 - f[:, None]) + root[np.minimum(a + 1, n - 1)] * f[:, None]
    err_q0, err_q1 = q[i], q[i + L]
    u = np.arange(N) / N
    out = qs.copy()
    for k in range(N):      # distribute the seam error over the loop
        inv = err_q1.copy(); inv[:, :3] *= -1; dq = qm(err_q0 * np.sign(np.sum(err_q0 * err_q1, -1, keepdims=True)), inv)
        I = np.tile([0, 0, 0, 1.], (len(J), 1)); out[k] = qm(nl(I, dq, u[k]), qs[k])
    r = rs.copy(); r[:, 2] -= root[i, 2] + u * dist; r[:, 0] -= root[i, 0]; r[:, 0] -= r[:, 0].mean(); r[:, 2] -= r[:, 2].mean()
    r[:, 1] -= u * (root[i + L, 1] - root[i, 1])
    # phase 0 = left foot furthest in front of the hips (just before landing)
    F = np.zeros(N)
    for k in range(N): F[k] = 0
    lf = P[:, J.index('LeftFoot')] - P[:, 0]; lf = qr(np.tile([0, np.sin(-ang / 2), 0, np.cos(-ang / 2)], (len(lf), 1)), lf)[:, 2]
    F = lf[a] * (1 - f) + lf[np.minimum(a + 1, n - 1)] * f; s = int(F.argmax())
    out = np.roll(out, -s, 0); r = np.roll(r, -s, 0)
    print(f'{name}: loop {T:.3f}s  stride {dist:.2f} m  speed {dist / T:.2f} m/s  seam {np.sqrt(e):.3f}')
    return dict(q=cont(out), r=r, T=T, stride=dist, speed=dist / T)


def mirror(c):
    q = c['q'][:, MIR].copy(); q[..., 1] *= -1; q[..., 2] *= -1; r = c['r'].copy(); r[:, 0] *= -1
    return dict(c, q=q, r=r)


def symmetric(c):
    """average a cycle with its mirrored half-shifted self: removes the actor's limp"""
    m = mirror(c); N = len(c['q']); mq, mr = np.roll(m['q'], N // 2, 0), np.roll(m['r'], N // 2, 0)
    return dict(c, q=nl(c['q'], mq, .5), r=(c['r'] + mr) / 2)


def action(name, t0, t1, fps=60, face=None, mir=False):
    q, root, P, dt, _ = reduce(f'{SRC}/{name}.bvh'); q = cont(q)
    a, b = int(t0 / dt), min(int(t1 / dt), len(q) - 1); st = int(round(1 / fps / dt)); q, root = q[a:b:st], root[a:b:st]
    if face is None:      # the hips' facing at the start becomes +Z
        fz = qr(q[:1, 0], np.array([0, 0, 1.]))[0]; face = np.arctan2(fz[0], fz[2])
    q, root = yaw_fix(q, root, -face); root[:, [0, 2]] -= root[0, [0, 2]]
    c = dict(q=q, r=root, T=len(q) / fps, stride=0, speed=0)
    return mirror(c) if mir else c


if __name__ == '__main__':
    clips = {}
    for nm, (src, kw) in dict(walk=('35_01', {}), jog=('16_35', {}), run=('09_06', {}), fast=('16_46', {}), sprint=('127_08', dict(lo=.5, hi=.8))).items():
        clips[nm] = symmetric(cycle(src, **kw)) if nm != 'walk' else symmetric(cycle(src, lo=.9, hi=1.3))
    names, par, off, ends, *_ = load(f'{SRC}/09_01.bvh')
    D = {}
    for a, b in (('LeftArm', 'LeftForeArm'), ('LeftForeArm', 'LeftHand'), ('LeftHand', 'LeftHandIndex1'), ('LeftUpLeg', 'LeftLeg'), ('LeftLeg', 'LeftFoot'), ('LeftFoot', 'LeftToeBase')):
        for s in ('Left', 'Right'):
            D[a.replace('Left', s)] = [float(x) for x in off[names.index(b.replace('Left', s))]]
    legs = np.linalg.norm(off[names.index('LeftLeg')]) + np.linalg.norm(off[names.index('LeftFoot')])
    for nm, args in dict(
        kick=('10_01', 0, 6.6), kick2=('10_02', 0, 4.9), kick3=('10_03', 0, 3.0), kick5=('10_05', 0, 3.6), kick6=('10_06', 0, 4.7), kick11=('11_01', 0, 4.9),
        jumpgrab=('13_10', 0, 9), jump16=('16_01', 0, 2.6), jump16b=('16_02', 0, 3.8), leap=('49_05', 0, 1.3), leap2=('75_03', 0, 1.7), stop=('16_57', 0, 2.2), veer=('16_37', 0, 1.5), turn=('16_41', 0, 1.3),
        idle=('105_01', 0, 6), dribble=('102_01', 0, 2.3), defend=('78_30', 0, 5.8), stagger=('90_17', 0, 5), alert=('77_10', 0, 5.7),
    ).items():
        clips[nm] = action(*args)
    blob = b''; meta = {}
    for k, c in clips.items():
        q, r = c['q'].astype('<f4'), c['r'].astype('<f4')
        meta[k] = dict(n=len(q), off=len(blob) // 4, T=c['T'], stride=c['stride'], speed=c['speed'], loop=bool(c['stride'] > 0)); blob += q.tobytes() + r.tobytes()
    open(f'{OUT}/mocap.bin', 'wb').write(blob)
    json.dump(dict(joints=J, tdir=D, legs=float(legs), clips=meta), open(f'{OUT}/mocap.json', 'w'))
    print('mocap', round(len(blob) / 1e6, 2), 'MB', list(clips))
