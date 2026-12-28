#!/usr/bin/env python3
"""Measures a video file and writes analysis.json, report.md, shots.csv, contact sheets, a timeline and one still per shot.

Run it through the launcher:  python3 scripts/va.py analyze input.mp4 -o work/input"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from valib import SCHEMA, audio, camera, notes, pictures, report, video  # noqa: E402
from valib.common import die, guard, log, r, read_json, write_json  # noqa: E402


def fingerprint(p: Path):
    h = hashlib.sha256()
    with p.open("rb") as f:
        while b := f.read(1 << 20):
            h.update(b)
    return h.hexdigest()[:16]


def colours(D, a, b, k=4):
    """Main colours of a shot with their share (k-means in Lab)."""
    X = D["thumbs"][a:b]
    X = X[:: max(1, len(X) // 12)].reshape(-1, 3)
    lab = cv2.cvtColor(X[None], cv2.COLOR_BGR2LAB)[0].astype(np.float32)
    cv2.setRNGSeed(1)
    _, l, c = cv2.kmeans(lab, min(k, len(np.unique(lab, axis=0))), None, (3, 20, 0.5), 3, cv2.KMEANS_PP_CENTERS)
    n = np.bincount(l.ravel(), minlength=len(c)) / len(l)
    out = []
    for i in np.argsort(-n):
        q = cv2.cvtColor(np.uint8([[np.clip(c[i], 0, 255)]]), cv2.COLOR_LAB2BGR)[0, 0]
        out.append(dict(hex="#%02x%02x%02x" % (q[2], q[1], q[0]), share=r(n[i])))
    return out


def one_hue(D, a, b):
    """0 = all sorts of hues, 1 = a single hue (sepia, blue night …).  Weighted by how strong the colour is; None for a picture without colour."""
    X = D["thumbs"][a:b]
    X = X[:: max(1, len(X) // 12)].reshape(1, -1, 3)
    w = np.ptp(X[0].astype(np.float32), axis=1)
    if w.mean() < 3:
        return None
    h = cv2.cvtColor(X, cv2.COLOR_BGR2HSV)[0, :, 0] * (np.pi / 90)
    return r(abs((w * np.exp(1j * h)).sum()) / w.sum())


def best_frame(D, a, b):
    """One picture for the shot: sharp, normally lit, away from its edges, and with the subject in it.
    Moving camera: the most typical picture.  Standing camera: what differs from the average picture is the subject, so an empty place is not chosen."""
    m = max(1, int(0.12 * (b - a)))
    lo, hi = (a + m, b - m) if b - a > 2 * m + 2 else (a, b)
    X = D["thumbs"][lo:hi].astype(np.float32)
    d = np.abs(X - np.median(X, 0)).max(3)
    far, there = d.mean((1, 2)), (d > 26).mean((1, 2))
    sh = np.sqrt(D["sharp"][lo:hi])
    dim = np.abs(D["luma"][lo:hi] - np.median(D["luma"][lo:hi])) / (np.median(D["luma"][lo:hi]) + 5)
    score = 0.6 * sh / (sh.max() + 1e-6) - 1.5 * np.clip(dim - 0.12, 0, None)
    if np.median(there) < 0.3 and there.max() > 0.012:  # the place stands still and something moves through it
        score -= np.abs(there - np.percentile(there, 65)) / (np.ptp(there) + 1e-6)  # neither the empty place nor the oddest pose
    else:
        score -= far / (far.max() + 1e-6)
    return lo + int(np.argmax(score))


def measure_sound(path, D, shots, cuts):
    """-> (block for analysis.json, material for the timeline)"""
    got = audio.load(path, D["t0"], D["first"], D["dur"])
    if got is None:
        return dict(present=False), None
    hi, lo, info = got
    ms, tp = audio.loudness(hi)
    whole = audio.integrated(ms)
    if whole is None:
        return dict(present=True, silent=True, format=info), None
    mom, short = audio.lufs(audio._run(ms, 4)), audio.lufs(audio._run(ms, 30))
    B = audio.spectrum(lo)
    ht, hs, curve = audio.hits(B)
    von = audio.voice(lo)
    vseg = None if von is None else [(a / 100, b / 100) for a, b in audio.segments(von)]
    n = len(B)
    e = B.mean(0)
    f = lambda a, b: float(e[a:b].sum() / e.sum())
    # sudden drops: at least 8 LU quieter than the 2 s before (loudness over 0.4 s, for 0.2 s or longer)
    drops, i = [], 20
    while i < len(mom) - 3:
        was = np.median(mom[i - 20 : i])
        if not (mom[i : i + 2].max() < was - 8 and mom[i - 1] > mom[i]):
            i += 1
            continue
        j = i
        while j < len(mom) and mom[j] < was - 6:
            j += 1
        by = was - mom[i : max(i + 3, j)].min()
        drops.append(dict(t=r(i / 10 + 0.2), len=r((j - i) / 10, 1), by=r(by, 1) if by < 40 else None))  # None = down to silence
        i = max(j, i + 5)
    # do cuts fall on hits?  compared with what chance alone would give
    strong = ht[hs >= 0.45] if len(ht) else ht
    T = np.array([c["t"] - D["first"] for c in cuts if c["kind"] in ("cut", "jump_cut", "whip")])
    sync = None
    if len(T) >= 4 and len(strong) >= 4:
        w = 0.07
        hit = np.array([np.abs(strong - t).min() <= w for t in T])
        grid = np.arange(0, D["dur"], 0.01)
        chance = float((np.abs(grid[:, None] - strong[None]).min(1) <= w).mean())
        sd = np.sqrt(max(chance * (1 - chance), 1e-4) / len(T))
        z = (hit.mean() - chance) / sd
        sync = dict(share=r(hit.mean()), chance=r(chance), window=w, n=int(len(T)), label="カットを音に合わせている" if z > 2.5 else "音に合わせているとは言えない", conf="mid" if abs(z) > 3.5 else "low")
    tp_ = audio.tempo(curve)
    tempo = None
    if tp_:
        bpm, clear, alt = tp_
        tempo = dict(bpm=r(bpm, 1), clear=r(clear), alternatives=alt, conf="mid" if clear > 0.55 else "low") if clear > 0.3 else dict(bpm=None, clear=r(clear), alternatives=[], conf="low")
    v = None
    if vseg is not None:
        on = float(sum(b - a for a, b in vseg))
        loud = audio.lufs(ms)
        vm = np.array([von[i * 10 : i * 10 + 10].mean() for i in range(len(ms))])
        a_, b_ = ms[vm > 0.8], ms[vm < 0.1]
        v = dict(share=r(on / D["dur"]), seconds=r(on, 1), first=r(vseg[0][0]) if vseg else None, segments=[[r(a), r(b)] for a, b in vseg], conf="mid",
                 with_voice=r(audio.lufs(a_.mean()), 1) if len(a_) > 5 else None, without_voice=r(audio.lufs(b_.mean()), 1) if len(b_) > 5 else None)
    for s in shots:
        i, j = int(s["a"] * 10), max(int(s["a"] * 10) + 1, int(s["b"] * 10))
        s["sound"] = dict(lufs=r(audio.lufs(ms[i:j].mean()), 1) if len(ms[i:j]) else None, hits=int(((ht >= s["a"]) & (ht < s["b"])).sum()), voice=None if von is None else r(von[int(s["a"] * 100) : int(s["b"] * 100)].mean()) if s["b"] - s["a"] > 0.02 else None)
    side = float(((hi[0] - hi[-1]) ** 2).mean() / max(((hi[0] + hi[-1]) ** 2).mean(), 1e-12)) if len(hi) == 2 else 0.0
    out = dict(
        present=True, format=info, lufs=r(whole, 1), range=r(audio.loudness_range(ms), 1), true_peak=r(tp, 1),
        loudest=dict(t=r(int(short.argmax()) / 10 + 1.5), lufs=r(short.max(), 1)) if len(short) else None,
        opening=dict(lufs_0_3=r(audio.lufs(ms[:30].mean()), 1), first_hit=r(ht[0]) if len(ht) else None),
        silences=[[r(a), r(b)] for a, b in audio.silences(ms, whole)], drops=drops[:20],
        bands=dict(low=r(f(0, 6)), mid=r(f(6, 29)), high=r(f(29, 40))), side=r(side, 3), hits=dict(count=int(len(ht)), per_s=r(len(ht) / D["dur"]), strong=[r(t) for t in strong][:400]),
        voice=v, tempo=tempo, sync=sync,
    )
    return out, dict(curve=mom, voice_seg=vseg, hit_t=ht, hit_s=hs, bands=B)


def main():
    ap = argparse.ArgumentParser(prog="va.py analyze", description="動画を測って、数値・代表画像・一覧画像・レポートを書き出します。ネットには何も送りません。", formatter_class=argparse.RawDescriptionHelpFormatter,
                                 epilog="例:\n  va.py analyze 参考.mp4 -o work/参考\n  va.py analyze 長い動画.mp4 -o work/冒頭 --start 0 --end 180\n同じコマンドをもう一度実行すると、notes.json の訂正（切り替わりの追加・削除、目視メモ）を取り込みます。")
    ap.add_argument("video", type=Path, help="分析する動画（MP4 など）")
    ap.add_argument("-o", "--out", type=Path, help="書き出し先（既定: va_<ファイル名>）")
    ap.add_argument("--start", type=float, default=0.0, metavar="秒")
    ap.add_argument("--end", type=float, metavar="秒")
    ap.add_argument("--transcript", type=Path, metavar="FILE", help="手元にある字幕・文字起こし（.srt .vtt .txt）")
    ap.add_argument("--force", action="store_true", help="別の動画の結果が入っているフォルダにも書く")
    a = ap.parse_args()
    if not a.video.is_file():
        die(f"動画が見つかりません: {a.video}")
    if a.start < 0 or (a.end is not None and a.end <= a.start):
        die("--start は 0 以上、--end は --start より後にしてください。")
    out = a.out or Path("va_" + a.video.stem)
    old = out / "analysis.json"
    mark = fingerprint(a.video)
    if old.exists() and not a.force and read_json(old)["source"]["id"] != mark:
        die(f"{out} には別の動画の結果があります。-o で別の場所を指定するか、上書きしてよければ --force を付けてください。")
    if out.exists() and not out.is_dir():
        die(f"{out} はフォルダではありません。")
    if out.is_dir() and any(out.iterdir()) and not old.exists() and not a.force:
        die(f"{out} には別のファイルがあります。空の場所を -o で指定してください（そのまま使ってよければ --force）。")
    out.mkdir(parents=True, exist_ok=True)
    N = notes.load(out / "notes.json")
    words = notes.transcript(a.transcript, a.start) if a.transcript else None

    log("1/4 映像を測っています…")
    D = video.scan(a.video, a.start, a.end)
    T0 = D["first"]  # times in notes.json count from the start of the analysed range
    fix = {k: [x + T0 for x in v] for k, v in notes.corrections(N).items()}
    cuts, effects, ends = video.boundaries(D, fix["add"], fix["remove"])
    for c in cuts:
        if c["state"] == "auto" and any(abs(c["t"] - x) <= max(0.12, 2.5 * D["frame"]) for x in fix["confirmed"]):
            c["state"], c["conf"] = "seen", "high"
    edge = [0] + [c["i"] for c in cuts] + [len(D["t"])]
    shots = []
    for k, (i, j) in enumerate(zip(edge, edge[1:])):
        s = dict(n=k + 1, a=float(D["t"][i] - T0), b=float((D["t"][j] if j < len(D["t"]) else D["t"][-1] + D["frame"]) - T0))
        pad = lambda c: int((c.get("span") or 0) / 2 / D["frame"]) if c else 0
        u, w = i + pad(cuts[k - 1] if k else None), j - pad(cuts[k] if k < len(cuts) else None)
        u, w = (u, w) if w - u > 4 else (i, j)
        q = best_frame(D, u, w)
        cam = camera.describe(D, u, w)
        for p in cam["parts"]:
            p["a"], p["b"] = r(p["a"] - T0), r(p["b"] - T0)
        still = float((D["diff"][i + 1 : j] < 0.05).mean()) if j - i > 1 else 1.0
        s |= dict(len=s["b"] - s["a"], still=f"frames/S{k + 1:03d}.jpg", still_t=r(D["t"][q] - T0), start=None if k == 0 else cuts[k - 1]["kind"], light=r(D["luma"][i:j].mean(), 1), contrast=r(D["contrast"][i:j].mean(), 1), saturation=r(D["sat"][i:j].mean(), 1),
                  change=r(np.median(D["diff"][i + 1 : j]) if j - i > 1 else 0, 2), unchanged=r(still), colours=colours(D, i, j), one_hue=one_hue(D, i, j), camera=cam, _i=(i, j, q))
        shots.append(s)
    # the same picture again?
    for s in shots:
        i, j, q = s["_i"]
        like = [(video.alike(D["thumbs"][q], D["thumbs"][o["_i"][2]]), o["n"]) for o in shots if o["n"] < s["n"] - 1]
        s["again"] = max(like)[1] if like and max(like)[0] > 0.93 else None

    log("2/4 音を測っています…")
    snd, extra = measure_sound(a.video, D, shots, cuts)

    log("3/4 画像を書き出しています…")
    for d in ("frames", "sheets"):
        (out / d).mkdir(exist_ok=True)
        for f in (out / d).glob("*.jpg"):  # only this program's own pictures from an earlier run
            f.unlink()
    for f in out.glob("timeline*.png"):
        f.unlink()
    at = lambda sec: int(np.clip(np.searchsorted(D["t"] - T0, sec - D["frame"] / 2), 0, len(D["t"]) - 1))
    tile = pictures.tile_size(D["size"])
    G, want = [], set()
    for s in shots:
        i, j, q = s["_i"]
        k = 3 if s["len"] < 2.5 else min(8, int(np.ceil(s["len"] / 0.9)))
        pick = sorted(set(int(round(x)) for x in np.linspace(min(i + 1, j - 1), max(i, j - 2), k)))
        want |= set(pick)
        G.append((f"S{s['n']:02d} {s['a']:.2f}-{s['b']:.2f} {s['len']:.2f}s", pictures.INK if s["n"] % 2 else pictures.AMBER, [(x, f"{D['t'][x] - T0:.2f}") for x in pick]))
    first = sorted(set(at(x) for x in np.arange(0, min(5.01, D["dur"]), 0.25)))
    O = [("OPENING, every 0.25 s", pictures.INK, [(x, f"{D['t'][x] - T0:.2f}") for x in first])]
    doubt = [("C", c) for c in cuts if c["conf"] != "high" and c["state"] == "auto"] + [("E", c) for c in effects]
    doubt = sorted(doubt, key=lambda q: q[1]["i"])
    K = []
    for tag, c in doubt[:120]:
        w = max(2, int((c.get("span") or 0) / 2 / D["frame"]) + 1)
        step = ((-w - 4, "before"), (-w, "start"), (0, "middle"), (w, "end"), (w + 4, "after")) if c.get("span") else ((-6, "before"), (-1, "last"), (0, "first"), (6, "after"))
        pick = {min(max(0, c["i"] + o), len(D["t"]) - 1): word for o, word in step}
        K.append((f"{tag} {c['t'] - T0:.2f}s {c['kind']}", pictures.MARK.get(c.get("conf"), pictures.BLUE), [(x, f"{D['t'][x] - T0:.2f} {word}") for x, word in pick.items()]))
        want |= set(pick)
    pics = pictures.grab(a.video, want | set(first), a.start, max(tile))
    files = dict(opening=pictures.sheets(out / "sheets", "opening", O, pics, tile), shots=pictures.sheets(out / "sheets", "shots", G, pics, tile), check=pictures.sheets(out / "sheets", "check", K, pics, tile) if K else [])
    files["timeline"] = pictures.timeline(out, D, shots, cuts, effects, extra)
    big = pictures.grab(a.video, [s["_i"][2] for s in shots], a.start, 1280)
    for s in shots:
        if s["_i"][2] in big:
            pictures.save(out / s["still"], big[s["_i"][2]])

    log("4/4 まとめています…")
    L = np.array([s["len"] for s in shots])
    q4 = [float(np.mean([s["len"] for s in shots if D["dur"] * k / 4 <= (s["a"] + s["b"]) / 2 < D["dur"] * (k + 1) / 4] or [np.nan])) for k in range(4)]
    w, h = D["size"]
    same = video.alike(D["thumbs"][0], D["thumbs"][-1])
    first3 = [c for c in cuts if c["t"] - T0 < 3]
    A = dict(
        schema=SCHEMA, made=dt.datetime.now().astimezone().isoformat(timespec="seconds"), tools=report.versions(),
        source=dict(file=a.video.name, id=mark, bytes=a.video.stat().st_size, start=a.start, end=a.end),
        video=dict(seconds=r(D["dur"]), fps=r(D["fps"], 3), variable_fps=D["vfr"], frames=len(D["t"]), width=w, height=h, aspect=report.aspect(w, h), rotation=D["rot"], codec=D["codec"]),
        cuts=[dict(n=k + 1, t=r(c["t"] - T0, 3), kind=c["kind"], by=c["by"], conf=c["conf"], state=c["state"], content_val=r(c["score"][0], 1), adaptive_ratio=r(c["score"][1], 1), link=r(c.get("link")), span=r(c.get("span"))) for k, c in enumerate(cuts)],
        effects=[dict(t=r(c["t"] - T0, 3), kind=c["kind"], by=c["by"], link=r(c.get("link")), content_val=r(c["score"][0], 1)) for c in effects],
        fades=ends,
        rhythm=dict(shots=len(shots), mean=r(L.mean()), median=r(np.median(L)), shortest=r(L.min()), longest=r(L.max()), per_quarter=[r(x) for x in q4], per_10s=r(len(cuts) / D["dur"] * 10, 1)),
        opening=dict(cuts_0_3=len(first3), first_cut=r(cuts[0]["t"] - T0) if cuts else None, light=r(D["luma"][: at(3) + 1].mean(), 1), change=r(np.median(D["diff"][1 : at(3) + 1]), 2)),
        loop=dict(likeness=r(same), label="最初と最後の絵がほぼ同じ（ループの作りかもしれない）" if same > 0.9 else "最初と最後の絵は違う", conf="mid"),
        colours=colours(D, 0, len(D["t"]), 5), sound=snd, transcript=words,
        shots=[{k: v for k, v in s.items() if k[0] != "_"} | dict(a=r(s["a"], 3), b=r(s["b"], 3), len=r(s["len"])) for s in shots],
        pictures=files,
    )
    N = notes.merge(N, A)
    write_json(out / "notes.json", N)
    write_json(old, A)
    (out / "report.md").write_text(report.markdown(A, N), encoding="utf-8")
    with (out / "shots.csv").open("w", newline="", encoding="utf-8-sig") as f:
        report.table_csv(csv.writer(f), A, N)
    todo = notes.missing(N)
    print(f"書き出し先: {out}")
    print(f"長さ {A['video']['seconds']} 秒 / {len(shots)} カット / 平均 {A['rhythm']['mean']} 秒 / 要確認 {sum(c['conf'] != 'high' for c in A['cuts'])} か所 / カットではない急な変化 {len(effects)} か所")
    print("見る画像: " + ", ".join(files["timeline"] + ["sheets/" + f for k in ("opening", "shots", "check") for f in files[k]]))
    if todo:
        print(f"次: notes.json に見たことを書き（未記入 {todo} 項目）、同じ命令をもう一度実行")
    else:
        print("目視メモは全部入っています。次: report.md を読み、va.py brief で指示書の下書きを作る")

if __name__ == "__main__":
    guard(main)
