"""Names for the camera work, derived from the measured motion of the whole picture.

The numbers are measured, the names are estimates.  Pan and sideways travel look the same here, and so do zoom and moving closer."""
from __future__ import annotations

import numpy as np

from .common import r

NAMES = {
    "static": "固定", "pan_right": "右へパン", "pan_left": "左へパン", "tilt_up": "上へティルト", "tilt_down": "下へティルト",
    "zoom_in": "寄る", "zoom_out": "引く", "roll_cw": "画面が右回り", "roll_ccw": "画面が左回り", "shake": "手持ち風の揺れ",
    "follow": "被写体を追う", "unknown": "判定できず",
}
WIN = 0.45  # seconds over which the speed is averaged
ON = 0.9  # % of the picture per second: slower than this counts as standing still
SHAKE = 1.3  # %/s


def _avg(v, k):
    """Moving average that ignores missing samples."""
    ok = np.isfinite(v)
    x = np.where(ok, v, 0.0)
    w = np.ones(k)
    s, n = np.convolve(x, w, "same"), np.convolve(ok.astype(float), w, "same")
    return np.where(n > 0, s / np.maximum(n, 1), np.nan)


def speeds(D, a: int, b: int):
    """Rows of the motion table that lie completely inside frames a..b-1, turned into speeds."""
    M = D["motion"]
    m = M[(M[:, 0] >= a) & (M[:, 1] < b)] if len(M) else M
    if not len(m):
        return None
    m = m.copy()
    m[D["luma"][m[:, 1].astype(int)] < 5, 2:] = np.nan  # nearly black: nothing to measure
    m[:, 6] = np.nan_to_num(m[:, 6])
    i0, i1 = m[:, 0].astype(int), m[:, 1].astype(int)
    t0, t1 = D["t"][i0], D["t"][i1]
    dt = np.maximum(t1 - t0, 1e-3)
    # how many really new pictures lie in each step: a 24-frame film in a 30-frame file repeats every fifth picture
    d = D["diff"][a + 1 : b]
    fresh = np.concatenate([np.zeros(a + 1), np.cumsum(d > max(0.05, 0.3 * float(np.median(d))))])
    return dict(t=(t0 + t1) / 2, dt=dt, new=fresh[i1] - fresh[i0], x=m[:, 2] / dt, y=m[:, 3] / dt, z=np.log(np.where(m[:, 4] > 0, m[:, 4], np.nan)) / dt * 100, o=m[:, 5] / dt, agree=m[:, 6], rest=m[:, 7] / dt, follow=m[:, 8], reach=m[:, 9])


def _name(x, y, z, o):
    """Visible speed at the edge of the picture for each kind of movement, strongest first."""
    v = {"pan_left" if x > 0 else "pan_right": abs(x), "tilt_up" if y > 0 else "tilt_down": abs(y), "zoom_in" if z > 0 else "zoom_out": abs(z) / 2, "roll_ccw" if o < 0 else "roll_cw": abs(o)}
    top = max(v.values())
    if top < ON:
        return ["static"]
    o = sorted(v.items(), key=lambda q: -q[1])
    return [k for i, (k, s) in enumerate(o[:3]) if s >= max(ON * 0.7, (0, 0.2, 0.5)[i] * top)]


def _runs(names, dt, least=0.42):
    """Stretches with the same name; very short ones join their longer neighbour."""
    runs = []
    for i, n in enumerate(names):
        if runs and runs[-1][0] == n:
            runs[-1][2] = i
        else:
            runs.append([n, i, i])
    while len(runs) > 1:
        size = [dt[i : e + 1].sum() for _, i, e in runs]
        k = int(np.argmin(size))
        if size[k] >= least:
            break
        t = max((i for i in (k - 1, k + 1) if 0 <= i < len(runs)), key=lambda i: size[i])
        lo, hi = min(k, t), max(k, t)
        runs[lo : hi + 1] = [[runs[t][0], runs[lo][1], runs[hi][2]]]
        i = 1
        while i < len(runs):
            if runs[i][0] == runs[i - 1][0]:
                runs[i - 1][2] = runs.pop(i)[2]
            else:
                i += 1
    return runs


def _shake(s):
    """Restless movement: how far the speed over 0.1 s lies from the mean of the 0.1 s before and after.  A smooth move gives almost nothing,
    compression noise little.  Repeated pictures (24 frames in a 30-frame file) are skipped.  None = not enough trustworthy steps."""
    new = s["new"] > 0
    if new.sum() < 8:
        return None
    # with repeated pictures the clock runs by new pictures, otherwise by the time stamps
    steady = s["new"].sum() * np.median(s["dt"] / np.maximum(s["new"], 1)) > 0.95 * s["dt"].sum()
    d = s["dt"][new] if steady else s["new"][new] * s["dt"].sum() / s["new"].sum()
    ok = (np.isfinite(s["x"]) & (s["agree"] >= 0.5))[new]
    k = max(1, int(round(0.1 / np.median(d))))
    n = len(d) // k
    if n < 6:
        return None
    ok, d = ok[: n * k].reshape(n, k), d[: n * k].reshape(n, k)
    v = []
    for c in "xy":
        q = np.where(ok, (s[c] * s["dt"])[new][: n * k].reshape(n, k), 0.0)
        v.append(np.where(ok.mean(1) >= 0.6, q.sum(1) / np.maximum((d * ok).sum(1), 1e-3), np.nan))
    v = np.array(v)
    q = np.hypot(*np.abs(v[:, 1:-1] - (v[:, :-2] + v[:, 2:]) / 2))
    q = q[np.isfinite(q)]
    return float(np.median(q)) if len(q) >= 4 else None


def _slow(U, dur):
    """Movements too slow for the naming rule but steady over the whole shot: moving in by 1 % per second is felt although it is hardly seen."""
    ok = np.isfinite(U["x"])
    out = []
    for c, k, plus, minus in (("x", 1, "pan_left", "pan_right"), ("y", 1, "tilt_up", "tilt_down"), ("z", 2, "zoom_in", "zoom_out"), ("o", 1, "roll_cw", "roll_ccw")):
        v = U[c][ok] / k
        m = float(np.median(v))
        if abs(m) >= 0.25 and abs(m) * dur >= 1.5 and (np.sign(v) == np.sign(m)).mean() >= 0.85:
            out.append((abs(m), plus if m > 0 else minus))
    return [c for _, c in sorted(out, reverse=True)][:2]


def _doubt(codes, speed, agree, rest, reach):
    """0 = fine, 1 = careful, 2 = the name may well be wrong.  When the points that agree do not reach the border, it may be a face or a car that moves, not the camera."""
    if codes[0] == "unknown":
        return 2
    if codes[0] == "static":
        return int(reach < 0.28 or agree < 0.6)
    if reach < 0.28 or (agree < 0.75 and rest > 3 * speed):
        return 2
    return int((agree < 0.75 and rest > speed) or (agree < 0.8 and reach < 0.4))


def _label(parts):
    q = ["ゆっくり" * p["slow"] + "＋".join(NAMES[c] for c in p["codes"]) for p in parts]
    q = [x for i, x in enumerate(q) if i == 0 or x != q[i - 1]]
    return " → ".join(q[:4]) + (" → …" if len(q) > 4 else "")


def describe(D, a: int, b: int):
    """Camera work of one shot -> measured numbers, estimated names with confidence, and the parts where the movement changes.

    Signs: x + = camera to the right, y + = camera up (both % of the picture's width / height per second),
    zoom + = closer (% per second), roll + = the picture turns clockwise (degrees per second)."""
    s = speeds(D, a, b)
    if s is None or np.isfinite(s["x"]).sum() < 2:
        return dict(measured=None, label=NAMES["unknown"], codes=["unknown"], conf="low", parts=[], depth=None)
    ok = np.isfinite(s["x"])
    j = _shake(s)
    shaky = j is not None and j > max(SHAKE, 0.06 * float(np.nanmedian(np.hypot(s["x"], s["y"]))))
    win = 1.3 if shaky else WIN  # a shaky picture: only the slow drift counts as a camera move
    U = {c: _avg(s[c], min(len(ok), max(1, int(round(win / np.median(s["dt"])))))) for c in "xyzo"}
    med = {c: float(np.nanmedian(U[c])) for c in "xyzo"}
    agree, valid, reach = float(np.nanmedian(s["agree"])), float(ok.mean()), float(np.nanmedian(s["reach"]))
    names = [_name(*(U[c][i] for c in "xyzo"))[0] if np.isfinite(U["x"][i]) and s["agree"][i] > 0.2 else "unknown" for i in range(len(ok))]
    creep = _slow(U, float(s["dt"].sum())) if s["dt"].sum() > 2 and agree >= 0.8 and reach >= 0.4 and not shaky else []
    parts = []
    for n, i, e in _runs(names, s["dt"]):
        w = slice(i, e + 1)
        m = [float(np.nanmedian(U[c][w])) if np.isfinite(U[c][w]).any() else np.nan for c in "xyzo"]
        codes = ["unknown"] if n == "unknown" or not np.isfinite(m).all() else _name(*m)
        v = np.hypot(U["x"][w], U["y"][w]) + np.abs(U["z"][w]) / 2 + np.abs(U["o"][w])
        third, pace = max(1, len(v) // 3), ""
        if codes[0] not in ("static", "unknown") and len(v) >= 9:
            q = (np.nanmean(v[-third:]) + 0.2) / (np.nanmean(v[:third]) + 0.2)
            pace = "だんだん速く" if q > 1.7 else "だんだん遅く" if q < 0.59 else "一定"
        fo = s["follow"][w]
        if codes[0][:3] in ("pan", "til") and np.isfinite(fo).sum() > 0.5 * len(fo) and np.nanmedian(fo) > 0.55:
            codes = ["follow"] + codes[:2]
        slow = codes == ["static"] and bool(creep)
        if slow:
            codes = creep
        look = [float(np.nanmedian(s[c][w])) if np.isfinite(s[c][w]).any() else np.nan for c in ("agree", "rest", "reach")]
        part = dict(a=float(s["t"][i] - s["dt"][i] / 2), b=float(s["t"][e] + s["dt"][e] / 2), codes=codes, slow=slow, x=r(-m[0], 1), y=r(m[1], 1), zoom=r(m[2], 1), roll=r(m[3], 1), pace=pace, doubt=_doubt(["static"] if slow else codes, float(np.nanmedian(v)) if np.isfinite(v).any() else 0.0, *look))
        if parts and parts[-1]["codes"][:2] == codes[:2] and parts[-1]["doubt"] == part["doubt"]:  # same name again: one part
            parts[-1] |= dict(b=part["b"], slow=parts[-1]["slow"] and slow)
        else:
            parts.append(part)
    size = lambda P: sum(q["b"] - q["a"] for q in P)
    sure, known = [q for q in parts if q["doubt"] < 2], [q for q in parts if q["codes"] != ["unknown"]]
    show = sure if size(sure) >= 0.4 * size(parts) else known if known and size(known) > 0.7 * size(parts) else parts
    lab = _label(show)
    codes = list(dict.fromkeys(c for q in show for c in q["codes"]))
    if shaky:
        lab = NAMES["shake"] if codes == ["static"] else lab + "（" + NAMES["shake"] + "）"
        codes = [c for c in codes if c != "static"] + ["shake"]
    sign = [float(np.mean(np.sign(U[c][ok]) == np.sign(med[c]))) for c in "xyz" if abs(med[c]) > ON]
    steady = min(sign) if sign else 1.0
    conf = "high" if agree >= 0.6 and valid >= 0.8 and (steady >= 0.8 or len(parts) > 1) else "mid" if agree >= 0.35 and valid >= 0.5 else "low"
    if (b - a) * D["frame"] < 0.5 and conf == "high":
        conf = "mid"
    bad, soso = size([q for q in known if q["doubt"] == 2]) / size(parts), size([q for q in parts if q["doubt"]]) / size(parts)
    if bad > 0.35:
        conf = "low"
    elif conf == "high" and (bad > 0.12 or soso > 0.35):
        conf = "mid"
    sp, rest = float(np.hypot(med["x"], med["y"]) + abs(med["z"]) / 2), float(np.nanmedian(s["rest"]))
    return dict(
        measured=dict(x=r(-med["x"], 1), y=r(med["y"], 1), zoom=r(med["z"], 1), roll=r(med["o"], 1), shake=r(j, 1), agree=r(agree), valid=r(valid), rest=r(rest, 1), reach=r(reach), peak=r(np.nanpercentile(np.hypot(s["x"], s["y"]), 95), 1)),
        label=lab, codes=codes, conf=conf, parts=[q | dict(a=r(q["a"]), b=r(q["b"])) for q in parts],
        depth=None if sp < 3 else "none" if rest < 0.08 * sp else "some" if rest > 0.25 * sp else None,
    )
