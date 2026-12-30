"""Pictures: one pass over the file for cuts, brightness and image motion.  The stills are taken in pictures.py."""
from __future__ import annotations

from pathlib import Path

import av
import cv2
import numpy as np
from scenedetect import AdaptiveDetector, ContentDetector, FrameTimecode, StatsManager, ThresholdDetector

from .common import die, log

DET = 256  # long side of the picture the detectors see (the size PySceneDetect itself scales down to)
MOV = 480  # long side for measuring image motion
THUMB = 40  # long side of the tiny copies kept in memory for dissolves, loops and repeated pictures


class Reader:
    """Frames in display orientation with their real presentation time (works for variable frame rate too)."""

    def __init__(self, path: Path):
        try:
            self.c = av.open(str(path))
        except Exception as e:  # av raises many different classes
            die(f"動画を開けません: {path}  ({type(e).__name__}: {e})")
        if not self.c.streams.video:
            die(f"映像が入っていません: {path}")
        self.s = self.c.streams.video[0]
        self.s.thread_type = "AUTO"
        self.t0 = None
        self.rot = 0

    def __iter__(self):
        n = 0
        bad = 0
        it = self.c.decode(self.s)
        while True:
            try:
                f = next(it)
            except StopIteration:
                break
            except av.error.FFmpegError as e:
                bad += 1
                if bad > 50:
                    log(f"壊れたコマが多いため、ここで読むのを止めました ({e})")
                    break
                it = self.c.decode(self.s)
                continue
            if self.t0 is None:
                self.t0 = f.time if f.time is not None else 0.0
                self.rot = int(getattr(f, "rotation", 0) or 0) % 360
            t = (f.time - self.t0) if f.time is not None else n / float(self.s.average_rate or 30)
            yield n, t, f
            n += 1

    def picture(self, f, long_side: int | None):
        """BGR array, scaled so that the longer side has long_side pixels, turned the way a player shows it."""
        w, h = f.width, f.height
        sar = f.sample_aspect_ratio if hasattr(f, "sample_aspect_ratio") else self.s.sample_aspect_ratio
        sar = float(sar) if sar else 1.0
        dw = w * (sar if 0.2 < sar < 5 else 1.0)
        k = min(1.0, (long_side or 10**9) / max(dw, h))
        a = f.reformat(width=max(2, round(dw * k)), height=max(2, round(h * k)), format="bgr24", interpolation="AREA").to_ndarray()
        if self.rot in (90, 180, 270):
            a = np.ascontiguousarray(np.rot90(a, self.rot // 90))
        return a


# ------------------------------------------------------------------ image motion between two pictures
def _similarity(p, q):
    M, inl = cv2.estimateAffinePartial2D(p, q, method=cv2.RANSAC, ransacReprojThreshold=1.2, maxIters=800, confidence=0.995)
    return (None, None) if M is None else (M, inl.ravel().astype(bool))


def _corners(a):
    """Points worth following, strongest first.  The strongest corner alone does not set the limit: black-and-white lettering would push out everything behind it."""
    e = cv2.cornerMinEigenVal(a, 3)
    ok = (e == cv2.dilate(e, np.ones((7, 7), np.uint8))) & (e > max(4e-6, 0.003 * min(float(e.max()), 0.04)))
    ok[:3] = ok[-3:] = ok[:, :3] = ok[:, -3:] = False
    y, x = np.nonzero(ok)
    o = np.argsort(-e[y, x], kind="stable")[:2500]
    return np.stack([x[o], y[o]], 1).astype(np.float32)


class Motion:
    """How the picture as a whole moves from one grey image to the next.  Captions and logos, which stand still on the screen, are left out."""

    def __init__(self):
        self.last = None
        self.calm = None  # how much each dot has changed lately; close to 0 under a caption or logo

    def reset(self):
        self.last = self.calm = None

    def step(self, g):
        """-> [dx %, dy %, scale, rotation deg, share of points that agree, residual %, follow, reach] or None when there is nothing to hold on to.
        dx, dy = shift of the middle of the picture in % of its width / height; residual = movement left over for the subject;
        reach = how much of the picture's border carries points that agree (a face in front of a blurred background moves without the border)."""
        a, self.last = self.last, g
        if a is None:
            return None
        d = cv2.blur(cv2.absdiff(a, g), (5, 5)).astype(np.float32)
        if float(np.median(d)) > 8:  # a cut or a flash: what stood still before says nothing any more
            self.calm = None
            calm = d
        else:
            self.calm = calm = d if self.calm is None else cv2.addWeighted(self.calm, 0.7, d, 0.3, 0)
        h, w = a.shape
        p = _corners(a)
        if len(p) < 14:
            return None
        # at most 5 points per field, so that lettering or a crowd does not outvote the rest of the picture
        cell = np.minimum(p[:, 0] / w * 8, 7).astype(int) + 8 * np.minimum(p[:, 1] / h * 12, 11).astype(int)
        order = np.argsort(cell, kind="stable")
        rank = np.empty(len(p), int)
        c = cell[order]
        rank[order] = np.arange(len(p)) - np.searchsorted(c, c)
        p = p[rank < 5]
        still = calm[p[:, 1].astype(int), p[:, 0].astype(int)]
        if np.percentile(still, 60) > 3 and (still > 1.2).sum() >= 14:
            p = p[still > 1.2]
        p = p[:, None].astype(np.float32)
        lk = dict(winSize=(19, 19), maxLevel=4, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 24, 0.01))
        q, st, _ = cv2.calcOpticalFlowPyrLK(a, g, p, None, **lk)
        back, st2, _ = cv2.calcOpticalFlowPyrLK(g, a, q, None, **lk)
        ok = (st.ravel() == 1) & (st2.ravel() == 1) & (np.abs(back - p).reshape(-1, 2).max(1) < 0.8)
        n0 = len(p)
        p, q = p.reshape(-1, 2)[ok], q.reshape(-1, 2)[ok]
        if len(p) < 12 or len(p) < 0.12 * n0:
            return None
        M, inl = _similarity(p, q)
        if M is None:
            return None
        if inl.sum() < 0.75 * len(p) and np.abs(M - np.eye(2, 3)).max() < 0.25:  # what stands still may be a frame or lettering: is there a second large group that moves?
            o = np.flatnonzero(~inl)
            M2, in2 = _similarity(p[o], q[o]) if len(o) >= 14 else (None, None)
            if M2 is not None and in2.sum() >= max(12, 0.5 * len(o)) and in2.sum() > 0.45 * inl.sum() and cv2.contourArea(cv2.convexHull(p[o][in2])) > 0.3 * w * h:
                M, inl = M2, np.isin(np.arange(len(p)), o[in2])
        s, rot = float(np.hypot(M[0, 0], M[1, 0])), float(np.degrees(np.arctan2(M[1, 0], M[0, 0])))
        dx, dy = (M @ np.array([w / 2, h / 2, 1.0]) - np.array([w / 2, h / 2])) / (w, h) * 100
        e = (q - (p @ M[:, :2].T + M[:, 2])) / (w, h) * 100
        v = np.hypot(*((q - p) / (w, h) * 100).T)
        mid = (np.abs(p[:, 0] / w - 0.5) < 0.2) & (np.abs(p[:, 1] / h - 0.5) < 0.3)
        bg = float(np.hypot(dx, dy))
        follow = float((v[mid] < 0.4 * bg).mean()) if bg > 0.25 and mid.sum() >= 6 else np.nan
        cx, cy = np.minimum(p[inl, 0] / w * 8, 7).astype(int), np.minimum(p[inl, 1] / h * 8, 7).astype(int)
        rim = (cx == 0) | (cx == 7) | (cy == 0) | (cy == 7)
        reach = len(set(zip(cx[rim].tolist(), cy[rim].tolist()))) / 28
        return dx, dy, s, rot, float(inl.mean()), float(np.percentile(np.hypot(*e.T), 80)), follow, reach


# ------------------------------------------------------------------ first pass
def scan(path: Path, start: float, end: float | None):
    """Everything that is measured per frame."""
    rd = Reader(path)
    fps = float(rd.s.average_rate or rd.s.guessed_rate or 30)
    stats = StatsManager()
    # the two detectors PySceneDetect recommends for cuts, with their standard thresholds, plus the one for fades; the minimum length is handled later
    adaptive, content, black = AdaptiveDetector(min_scene_len=1), ContentDetector(min_scene_len=1), ThresholdDetector(threshold=10, min_scene_len=1)
    dets = {"adaptive": adaptive, "content": content, "black": black}
    adaptive.stats_manager = stats
    hits: dict[str, list[int]] = {k: [] for k in dets}
    step = max(1, round(fps / 15))  # pairs of pictures about 1/15 s apart
    T, L, SAT, CON, DIF, SHA, thumbs, mov, jpg = [], [], [], [], [], [], [], [], []
    prev, prev_small, mo = None, None, Motion()
    n = -1
    size = None
    last = 0.0
    for idx, t, f in rd:
        if t < start - 1e-6:
            continue
        if end is not None and t > end - 1e-6:
            break
        n += 1
        pic = rd.picture(f, MOV)
        if size is None:
            w, h = f.width, f.height
            size = (h, w) if rd.rot in (90, 270) else (w, h)
        k = DET / max(pic.shape[:2])
        small = cv2.resize(pic, None, fx=k, fy=k, interpolation=cv2.INTER_LINEAR) if k < 1 else pic
        code = FrameTimecode(n, fps)
        for name, d in dets.items():
            hits[name] += [c.frame_num for c in d.process_frame(code, small)]
        hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
        grey = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        T.append(t)
        L.append(grey.mean() / 2.55)
        CON.append(grey.std() / 2.55)
        SAT.append(hsv[..., 1].mean() / 2.55)
        DIF.append(0.0 if prev_small is None else float(np.abs(grey.astype(np.int16) - prev_small).mean()) / 2.55)
        prev_small = grey.astype(np.int16)
        SHA.append(cv2.Laplacian(grey, cv2.CV_32F).var())
        jpg.append(cv2.imencode(".jpg", grey, [cv2.IMWRITE_JPEG_QUALITY, 82])[1])  # every small picture stays at hand, about 6 kB each
        q = THUMB / max(small.shape[:2])
        thumbs.append(cv2.resize(small, None, fx=q, fy=q, interpolation=cv2.INTER_AREA))
        if n % step == 0:
            m = mo.step(cv2.cvtColor(pic, cv2.COLOR_BGR2GRAY))
            if prev is not None:
                mov.append([prev, n, *(m if m else [np.nan] * 8)])
            prev = n
        if t - last >= 30:
            last = t
            log(f"  映像を {t:.0f} 秒まで読みました（続けています）")
    if n < 1:
        die("この範囲にはコマがありません。--start と --end を確認してください。")
    code = FrameTimecode(n, fps)
    for name, d in dets.items():
        hits[name] += [c.frame_num for c in d.post_process(code)]
    keys = ["content_val", "adaptive_ratio (w=2)"]
    score = [tuple(stats.get_metrics(FrameTimecode(i, fps), keys)) if stats.metrics_exist(FrameTimecode(i, fps), keys[:1]) else (None, None) for i in range(n + 1)]
    T = np.array(T)
    gaps = np.diff(T)
    med = float(np.median(gaps)) if len(gaps) else 1 / fps
    return dict(
        t=T, luma=np.array(L), contrast=np.array(CON), sat=np.array(SAT), diff=np.array(DIF), sharp=np.array(SHA), jpg=jpg, thumbs=np.array(thumbs), motion=np.array(mov, float).reshape(-1, 10),
        hits=hits, score=score, fps=fps, frame=med, vfr=bool(len(gaps) and (np.abs(gaps - med) > 0.35 * med).mean() > 0.02), size=size, rot=rd.rot,
        codec=rd.s.codec_context.name, t0=rd.t0 or 0.0, dur=float(T[-1] - T[0] + med), first=float(T[0]),
    )


# ------------------------------------------------------------------ does the picture carry on, or is it a new one?
def _norm(g):
    """Local contrast normalisation: a white flash or a colour change over the same picture no longer matters."""
    f = g.astype(np.float32)
    m = cv2.blur(f, (15, 15))
    s = np.sqrt(np.maximum(cv2.blur(f * f, (15, 15)) - m * m, 0))
    return np.clip((f - m) / (s + 2.5) * 40 + 128, 0, 255).astype(np.uint8)


def small(D, i):
    """Small grey picture number i."""
    return cv2.imdecode(D["jpg"][min(max(0, i), len(D["jpg"]) - 1)], cv2.IMREAD_GRAYSCALE)


def link(a, b):
    """Share of the picture (8 x 8 fields) that can be found again in the next picture.  About 1 = same scene goes on, about 0 = new picture.
    None when there is too little detail to tell."""
    h, w = a.shape
    A, B = _norm(a), _norm(b)
    p = cv2.goodFeaturesToTrack(cv2.GaussianBlur(a, (0, 0), 1), 420, 0.004, 6)
    if p is None or len(p) < 20:
        return None
    lk = dict(winSize=(15, 15), maxLevel=4, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 20, 0.02))
    q, st, err = cv2.calcOpticalFlowPyrLK(A, B, p, None, **lk)
    back, st2, _ = cv2.calcOpticalFlowPyrLK(B, A, q, None, **lk)
    good = (st.ravel() == 1) & (st2.ravel() == 1) & (np.abs(back - p).reshape(-1, 2).max(1) < 1.0) & (err.ravel() < 26)
    P = p.reshape(-1, 2)
    cell = (np.clip(P[:, 0] / w * 8, 0, 7).astype(int)) + 8 * np.clip(P[:, 1] / h * 8, 0, 7).astype(int)
    n = np.bincount(cell, minlength=64)
    g = np.bincount(cell, weights=good, minlength=64)
    use = n >= 2
    if use.sum() < 9:
        return None
    return float((g[use] / n[use]).mean())


def carry(D, i0, i1):
    """Share of the points that can be followed step by step from picture i0 to picture i1 and still look the same at the end.
    High while a camera moves or the light changes, low across a cross-fade."""
    step = max(1, round(0.07 / D["frame"]))
    a = small(D, i0)
    p0 = cv2.goodFeaturesToTrack(cv2.GaussianBlur(a, (0, 0), 1), 300, 0.004, 7)
    if p0 is None or len(p0) < 20:
        return None
    lk = dict(winSize=(15, 15), maxLevel=3, criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 20, 0.02))
    A = first = _norm(a)
    p, ok, i = p0, np.ones(len(p0), bool), i0
    while i < i1:
        i = min(i1, i + step)
        B = _norm(small(D, i))
        q, st, _ = cv2.calcOpticalFlowPyrLK(A, B, p, None, **lk)
        back, st2, _ = cv2.calcOpticalFlowPyrLK(B, A, q, None, **lk)
        ok &= (st.ravel() == 1) & (st2.ravel() == 1) & (np.abs(back - p).reshape(-1, 2).max(1) < 1.0)
        A, p = B, q
    h, w = a.shape
    end = p.reshape(-1, 2)
    ok &= (end[:, 0] > 7) & (end[:, 0] < w - 7) & (end[:, 1] > 7) & (end[:, 1] < h - 7)
    if not ok.any():
        return 0.0
    n = 0
    for u, v in zip(p0.reshape(-1, 2)[ok], end[ok]):
        x = cv2.getRectSubPix(first, (13, 13), (float(u[0]), float(u[1]))).astype(np.float32).ravel()
        y = cv2.getRectSubPix(A, (13, 13), (float(v[0]), float(v[1]))).astype(np.float32).ravel()
        x, y = x - x.mean(), y - y.mean()
        n += float(x @ y) > 0.55 * float(np.sqrt((x @ x) * (y @ y)) + 1e-6)
    return n / len(p0)


def alike(a, b):
    """Likeness of two tiny pictures, 0-1 (1 = the same picture)."""
    x, y = a.astype(np.float32).ravel(), b.astype(np.float32).ravel()
    x0, y0 = x - x.mean(), y - y.mean()
    light = 1 - min(1.0, abs(float(x.mean() - y.mean())) / 128)
    if max(x.std(), y.std()) < 2:  # both are one plain colour
        return light
    n = float(np.sqrt((x0 @ x0) * (y0 @ y0)))
    return max(0.0, float(x0 @ y0) / n * light) if n > 1 else 0.0


# ------------------------------------------------------------------ boundaries
SAME, NEW = 0.70, 0.34  # link above SAME: the same scene goes on; below NEW: a new picture; between: partly replaced


def _dark_runs(D):
    """Stretches of black, and slow falls and rises of the brightness next to them or at both ends of the file."""
    L, C, f = D["luma"], D["contrast"], D["frame"]
    n = len(L)
    out = []
    dark = (L < 4) & (C < 4.5)
    e = np.flatnonzero(np.diff(np.r_[0, dark.astype(int), 0]))
    for a, b in zip(e[::2], e[1::2]):
        out.append([int(a), int(b)])
    # last picture almost black although a title may still stand there: fade at the end
    for side in (0, 1):
        q = L if side == 0 else L[::-1]
        k = min(n // 3, int(1.6 / f))
        if k < 4:
            continue
        ref = np.median(q[k : k + max(3, int(1.0 / f))])
        if q[0] < 0.4 * ref and ref > 6 and np.all(np.diff(q[: max(3, int(0.12 / f))]) > -0.3):
            stop = int(np.argmax(q[: k + 1] > 0.85 * ref)) or k
            if stop >= 3:
                out.append([0, 0, stop] if side == 0 else [n, n, n - stop])
    return out


def _dissolves(D):
    """Cross-fades: the picture in the middle is the average of the pictures before and after, and those two do not belong together."""
    X = D["thumbs"].astype(np.float32)
    f = D["frame"]
    n = len(X)
    out = []
    for span in (0.4, 0.7, 1.1):
        k = max(2, int(round(span / 2 / f)))
        if n < 2 * k + 3:
            continue
        a, b = X[: n - 2 * k], X[2 * k :]
        d = np.abs(a - b).mean((1, 2, 3))
        lin = np.abs(X[k : n - k] - (a + b) / 2).mean((1, 2, 3)) / np.maximum(d, 1e-3)
        big = np.array([D["diff"][i + 1 : i + 2 * k + 1].max() for i in range(n - 2 * k)]) * 2.55 / np.maximum(d, 1e-3)
        for i in np.flatnonzero((d > 12) & (lin < 0.17) & (big < 0.45)):
            out.append((float(lin[i]), int(i + k), k))
    out.sort()
    keep = []
    for lin, i, k in out:
        if all(abs(i - j) > k + kk for _, j, kk in keep):
            v = link(small(D, i - k), small(D, i + k))
            if v is not None and v < NEW and (carry(D, i - k, i + k) or 0) < 0.25:
                keep.append((lin, i, k))
        if len(keep) > 200:
            break
    return [dict(i=i, span=2 * k * f) for lin, i, k in keep]


def boundaries(D, add=(), remove=()):
    """-> (cuts, effects).  PySceneDetect proposes, the link test decides, corrections made by hand win.
    effects = sudden changes inside one and the same shot (flash, jump) that a detector alone takes for a cut."""
    f, n = D["frame"], len(D["t"])
    cv = np.array([v[0] or 0.0 for v in D["score"]])
    ar = np.array([v[1] or 0.0 for v in D["score"]])
    S = lambda i: small(D, i)
    dark = _dark_runs(D)
    used = np.zeros(n + 1, bool)
    cuts, effects = [], []

    # 1. black in between, fades at both ends
    ends = {}
    for q in dark:
        a, b = q[0], q[1]
        if len(q) == 3:
            lo, hi = sorted((a, q[2]))
            ends["start" if a == 0 else "end"] = r_(D, lo, hi)
            used[max(0, lo - 1) : hi + 1] = True
            continue
        lo, hi = a, b
        while lo > 1 and D["luma"][lo - 1] > D["luma"][lo] + 0.25:
            lo -= 1
        while hi < n - 1 and D["luma"][hi] > D["luma"][hi - 1] + 0.25:
            hi += 1
        soft = (a - lo) >= 4 or (hi - b) >= 4
        used[max(0, lo - 1) : hi + 2] = True
        if a == 0 or b >= n:
            ends["start" if a == 0 else "end"] = r_(D, lo, hi)
            continue
        by = ["threshold"] if any(lo - 3 <= i <= hi + 3 for i in D["hits"]["black"]) else ["brightness"]
        cuts.append(dict(i=int((a + b) // 2), by=by, kind="fade_black" if soft else "black", span=float((hi - lo) * f), conf="high" if soft and by == ["threshold"] else "mid"))

    # 2. cross-fades
    for d in _dissolves(D):
        w = int(d["span"] / 2 / f) + 1
        if used[max(0, d["i"] - w) : d["i"] + w].any():
            continue
        sharp = [i for i in D["hits"]["adaptive"] if abs(i - d["i"]) <= w]
        if any((link(S(i - 1), S(i)) or 0) < NEW for i in sharp if i > 0):
            continue
        used[max(0, d["i"] - w) : d["i"] + w + 1] = True
        cuts.append(dict(i=d["i"], by=["blend"], kind="dissolve", span=d["span"], conf="mid"))

    # 3. everything sudden
    A, C = set(D["hits"]["adaptive"]), set(D["hits"]["content"])
    cand = set(A | C)
    for i in range(2, n):
        near = np.r_[cv[max(1, i - 3) : i], cv[i + 1 : i + 4]]
        if len(near) and cv[i] >= 3.5 and cv[i] >= near.max() and cv[i] >= 1.3 * near.mean():
            cand.add(i)
    cand = sorted(i for i in cand if 0 < i < n and not used[i])
    group = []
    for i in cand:  # neighbours within two frames are one event
        if group and i - group[-1][-1] <= 2:
            group[-1].append(i)
        else:
            group.append([i])
    for g in group:
        i = max(g, key=lambda j: cv[j])
        lo, hi = g[0], g[-1]
        by = [k for k, s in (("adaptive", A), ("content", C)) if any(j in s for j in range(lo - 1, hi + 2))]
        vals = [link(S(lo - 1), S(min(n - 1, hi + o))) for o in (0, 1, 2, 4, 7)]
        vals = [v for v in vals if v is not None]
        L = max(vals) if vals else None
        jump = D["luma"][min(n - 1, i)] - D["luma"][i - 1]
        ev = dict(i=i, by=by, link=L)
        if L is None:
            if by:
                cuts.append(ev | dict(kind="cut", conf="mid" if len(by) == 2 else "low"))
        elif L < NEW:
            wide = hi - lo >= 2
            calm = min(link(S(lo - 2), S(lo - 1)) or 0, link(S(hi), S(hi + 1)) or 0) >= 0.45 if lo >= 2 and hi < n - 1 else False
            if not by and not calm:  # the picture is blurred for several frames: no single break
                continue
            cuts.append(ev | dict(kind="whip" if wide or not calm else "cut", conf="high" if by and calm and not wide else "mid", by=by or ["link"]))
        elif L < SAME and by:  # a part of the picture is new, the rest stays: jump cut, or something large appears
            cuts.append(ev | dict(kind="jump_cut", conf="low"))
        elif jump > 7:
            effects.append(ev | dict(kind="flash"))
        elif jump < -7 and by:
            effects.append(ev | dict(kind="dark_flash"))
        elif by or (ar[i] >= 3 and cv[i] >= 5):
            effects.append(ev | dict(kind="jump"))
    cuts.sort(key=lambda c: c["i"])
    keep = []
    for c in cuts:  # two events closer than 0.1 s are one
        if keep and (c["i"] - keep[-1]["i"]) * f < 0.1:
            rank = dict(high=2, mid=1, low=0)
            if rank[c["conf"]] > rank[keep[-1]["conf"]]:
                keep[-1] = c
            continue
        keep.append(c)
    cuts = [c for c in keep if (n - c["i"]) * f > 0.1]
    for c in cuts + effects:
        c["t"], c["state"], c["score"] = float(D["t"][c["i"]]), "auto", (float(cv[c["i"]]), float(ar[c["i"]]))
    gone = []
    for t in remove:
        hit = [c for c in cuts if abs(c["t"] - t) <= max(0.12, 2.5 * f)]
        if not hit:
            log(f"注意: 消す指定の {t} 秒の近くに切り替わりがありません")
        for c in hit:
            cuts.remove(c)
        gone += hit
    for t in add:
        i = int(np.argmin(np.abs(D["t"] - t)))
        if 0 < i < n and all(abs(c["i"] - i) > 1 for c in cuts):
            was = min(gone, key=lambda c: abs(c["t"] - t), default=None)  # removed and added close by: the same change at a better time
            was = was if was and abs(was["t"] - t) <= 1.0 else {}
            cuts.append(dict(i=i, t=float(D["t"][i]), by=["hand"], kind=was.get("kind", "cut"), conf="high", state="added", score=(float(cv[i]), float(ar[i])), link=None))
    return sorted(cuts, key=lambda c: c["i"]), sorted(effects, key=lambda c: c["i"]), ends


def r_(D, lo, hi):
    return [round(float(D["t"][max(0, lo)]), 2), round(float(D["t"][min(len(D["t"]) - 1, hi)]), 2)]
