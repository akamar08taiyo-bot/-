#!/usr/bin/env python3
"""Self test: draws a short film whose cuts, camera moves and sounds are known exactly, analyses it, and compares.

Run it through the launcher:  python3 scripts/va.py selftest
Exit code 0 = everything within the stated limits, 1 = at least one line failed."""
from __future__ import annotations

import argparse
import sys
import tempfile
import time
from pathlib import Path

import av
import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from valib.common import guard  # noqa: E402
from valib import audio, camera, video  # noqa: E402

W, H, FPS = 360, 640, 30


def scenery(seed, palette):
    """A large drawn picture: soft noise, blocks, discs and lines in the colours of one palette."""
    g = np.random.default_rng(seed)
    n = 1700
    im = np.zeros((n, n, 3), np.float32)
    for k, amp in ((6, 60), (24, 40), (90, 26), (300, 14)):
        im += cv2.resize(g.normal(0, 1, (k, k, 3)).astype(np.float32), (n, n), interpolation=cv2.INTER_CUBIC) * amp * 0.5
    im += np.array(palette[0], np.float32)
    for _ in range(170):
        c = tuple(float(v) for v in np.array(palette[g.integers(len(palette))]) + g.normal(0, 14, 3))
        x, y, s = g.integers(0, n, 2).tolist() + [int(g.integers(14, 90))]
        if g.random() < 0.5:
            cv2.rectangle(im, (x, y), (x + s, y + int(s * g.uniform(0.4, 1.8))), c, -1)
        else:
            cv2.circle(im, (x, y), s // 2, c, -1)
    return np.clip(im, 0, 255).astype(np.uint8)


def view(im, x, y, zoom=1.0, roll=0.0):
    """Camera looking at (x, y) of the large picture."""
    M = cv2.getRotationMatrix2D((x, y), roll, zoom)
    M[:, 2] += (W / 2 - x, H / 2 - y)
    return cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_AREA if zoom < 1 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


SEA, SAND, WOOD, NIGHT = [(150, 110, 60), (200, 170, 90), (90, 60, 30)], [(120, 190, 220), (90, 140, 200), (170, 220, 240)], [(60, 110, 70), (40, 80, 50), (90, 150, 110)], [(60, 40, 40), (110, 70, 80), (30, 25, 50)]


def film():
    """-> frames, list of true cuts (time, kind), true camera moves (from, to, code, field, value), effects that are no cuts, shots where only the subject moves"""
    P = [scenery(1, SEA), scenery(2, SAND), scenery(3, WOOD), scenery(4, WOOD), scenery(5, NIGHT), scenery(6, SAND), scenery(7, SEA), scenery(8, NIGHT)]
    F, cuts, moves, fx, subject = [], [], [], [], []
    now = lambda: len(F) / FPS

    def shot(sec, cam, kind="cut", draw=None, truth=None):
        if F and kind:
            cuts.append((now(), kind))
        a = now()
        for i in range(round(sec * FPS)):
            t = i / FPS
            im = cam(t)
            F.append(draw(im, t) if draw else im)
        if truth:
            moves.append((a, now(), *truth))

    def man(im, x, y, c=(40, 40, 220)):
        cv2.ellipse(im, (int(x), int(y)), (34, 92), 0, 0, 360, c, -1)
        cv2.circle(im, (int(x), int(y) - 118), 30, (150, 180, 225), -1)
        return im

    def caption(im, words):
        cv2.putText(im, words, (40, 520), cv2.FONT_HERSHEY_DUPLEX, 1.1, (0, 0, 0), 7, cv2.LINE_AA)
        cv2.putText(im, words, (40, 520), cv2.FONT_HERSHEY_DUPLEX, 1.1, (255, 255, 255), 2, cv2.LINE_AA)
        return im

    shot(2.0, lambda t: view(P[0], 700, 800), truth=("static", "x", 0))
    shot(2.4, lambda t: view(P[1], 500 + 0.22 * W * t, 800), draw=lambda im, t: caption(im, "CAPTION"), truth=("pan_right", "x", 22))
    shot(2.0, lambda t: view(P[2], 800, 800, 1.12**t), draw=lambda im, t: caption(im, "ZOOM"), truth=("zoom_in", "zoom", 11.3))
    shot(2.0, lambda t: view(P[3], 600, 900 - 0.15 * H * t), truth=("tilt_up", "y", 15))  # same colours as the shot before
    # cross-fade over 0.6 s, then text that pops up (no cut)
    n = round(0.6 * FPS)
    tail = [view(P[3], 600, 900 - 0.15 * H * (2 + i / FPS)) for i in range(n)]
    cuts.append((now() + 0.3, "dissolve"))
    for i in range(n):
        F.append(cv2.addWeighted(view(P[4], 800, 700), (i + 1) / (n + 1), tail[i], 1 - (i + 1) / (n + 1), 0))
    a = now()
    shot(2.4, lambda t: view(P[4], 800, 700), kind=None, draw=lambda im, t: caption(im, "NEW TEXT") if t > 1.3 else im, truth=("static", "x", 0))
    fx.append((a + 1.3, "text"))
    # hand-held, with a white flash in the middle (no cut)
    g = np.random.default_rng(9)
    ph = g.uniform(0, 6.28, (2, 4))
    f = np.array([1.1, 1.9, 2.7, 3.6])
    wob = lambda t, k: float((np.sin(2 * np.pi * f * t + ph[k]) * np.array([3.2, 2.4, 1.6, 1.0])).sum())
    a = now()

    def flash(im, t):
        k = max(0.0, 0.75 - (t - 1.2) * 4.5) if t >= 1.2 else 0
        return cv2.addWeighted(im, 1 - k, np.full_like(im, 255), k, 0)

    shot(2.4, lambda t: view(P[5], 800 + wob(t, 0), 800 + wob(t, 1)), draw=flash, truth=("shake", "shake", None))
    fx.append((a + 1.2, "flash"))
    # out to black and in again
    base = view(P[5], 800, 800)
    for i in range(12):
        F.append((base * (1 - (i + 1) / 12)).astype(np.uint8))
    cuts.append((now() + 0.1, "fade_black"))
    F.extend([np.zeros_like(base)] * 6)
    for i in range(12):
        F.append((view(P[6], 800, 800) * ((i + 1) / 13)).astype(np.uint8))
    shot(2.4, lambda t: view(P[6], 800, 800, 1.0, 9 * t), kind=None, truth=("roll_ccw", "roll", -9))
    shot(1.8, lambda t: view(P[7], 600 + 0.05 * W * t, 800), truth=("pan_right", "x", 5))
    # whip pan: 5 blurred pictures out of one scene, 5 into the next
    blur = lambda im, k: cv2.blur(im, (k, 1))
    x = 600 + 0.05 * W * 1.8
    for i in range(5):
        x += 0.2 * W * (i + 1)
        F.append(blur(view(P[7], x, 800), 25 * (i + 1)))
    cuts.append((now(), "whip"))
    for i in range(5):
        F.append(blur(view(P[0], 300 - 0.2 * W * sum(range(5 - i)), 900), 25 * (5 - i)))
    shot(1.6, lambda t: view(P[0], 300, 900), kind=None, draw=lambda im, t: man(im, 180, 420))
    shot(1.6, lambda t: view(P[0], 300, 900, 1.18), kind="jump_cut", draw=lambda im, t: man(im, 215, 400))  # same place, closer
    shot(2.0, lambda t: view(P[2], 1000 - 0.12 * W * t, 1000, 1.3 * 0.93**t), truth=("zoom_out", "zoom", -7.3))
    shot(3.2, lambda t: view(P[6], 900, 700, 1.012**t), truth=("zoom_in", "zoom", 1.2))  # hardly visible, but steady
    # the camera stands still, a large head moves in front of a blurred wall: must not pass for a camera move
    wall, head = cv2.GaussianBlur(view(P[2], 500, 500), (0, 0), 40), view(P[1], 900, 900)
    oval = cv2.ellipse(np.zeros((H, W), np.uint8), (W // 2, H // 2), (int(W * 0.30), int(H * 0.27)), 0, 0, 360, 255, -1)

    def portrait(t):
        M = np.float32([[1, 0, 0.05 * W * np.sin(2.2 * t)], [0, 1, 0.02 * H * np.sin(3.1 * t)]])
        m = cv2.warpAffine(oval, M, (W, H))[..., None] / 255.0
        return (wall * (1 - m) + cv2.warpAffine(head, M, (W, H)) * m).astype(np.uint8)

    subject.append((now(), now() + 2.4))
    shot(2.4, portrait)
    shot(1.6, lambda t: view(P[0], 700, 800))  # the first picture again: loop
    return F, cuts, moves, fx, subject


def sound(sec):
    """Beat at 112 per minute from 1 s to 15 s, silence 17.0-17.8 s, a 1 kHz tone of known loudness at the end."""
    sr = 48000
    n = int(sec * sr)
    t = np.arange(n) / sr
    x = 0.012 * (np.sin(2 * np.pi * 220 * t) + np.sin(2 * np.pi * 277 * t) + np.sin(2 * np.pi * 330 * t))
    beats = np.arange(1.0, 15.0, 60 / 112)
    g = np.random.default_rng(3)
    for k, b in enumerate(beats):
        i = int(b * sr)
        m = int(0.16 * sr)
        u = np.arange(m) / sr
        x[i : i + m] += 0.5 * np.sin(2 * np.pi * (55 + 60 * np.exp(-u * 40)) * u) * np.exp(-u * 22) + (0.12 if k % 2 else 0.04) * g.normal(0, 1, m) * np.exp(-u * 60)
    x[int(17.0 * sr) : int(17.8 * sr)] = 0
    a = int((sec - 4) * sr)
    x[a:] = 10 ** (-23 / 20) * np.sin(2 * np.pi * 1000 * t[a:])
    return np.stack([x, x]).astype(np.float32), beats


def write(path, frames, snd):
    c = av.open(str(path), "w")
    codec = "libx264" if "libx264" in av.codecs_available else "mpeg4"
    v = c.add_stream(codec, rate=FPS, options={"crf": "20", "preset": "veryfast"} if codec == "libx264" else {"qscale": "3"})
    q = v.codec_context
    q.width, q.height, q.pix_fmt = W, H, "yuv420p"
    a = c.add_stream("aac", rate=48000, layout="stereo")
    a.codec_context.bit_rate = 192000
    for i, im in enumerate(frames):
        for p in v.encode(av.VideoFrame.from_ndarray(im, format="bgr24")):
            c.mux(p)
    c.mux(v.encode(None))
    for i in range(0, snd.shape[1], 1024):
        f = av.AudioFrame.from_ndarray(np.ascontiguousarray(snd[:, i : i + 1024]), format="fltp", layout="stereo")
        f.sample_rate, f.pts = 48000, i
        for p in a.encode(f):
            c.mux(p)
    c.mux(a.encode(None))
    c.close()


def paperwork(row):
    """Does the checker find mistakes that are put in on purpose?  Uses a made-up analysis, no video."""
    import copy

    import check_brief
    import make_brief
    from valib import notes

    cut = [0, 1.0, 2.2, 3.1, 5.0, 6.4, 8.1, 9.7, 12.0]
    shot = lambda n, a, b: dict(n=n, a=a, b=b, len=round(b - a, 2), camera=dict(label="固定", codes=["static"], conf="high", parts=[dict(codes=["static"])]), sound=dict(voice=0.5))
    A = dict(source=dict(file="reference.mp4", id="x"), video=dict(seconds=12.0, fps=30.0, width=1080, height=1920, aspect="9:16"), cuts=[dict(t=t) for t in cut[1:-1]], colours=[dict(hex="#102030", share=1.0)],
             rhythm=dict(shots=8, mean=1.5, median=1.5, shortest=0.9, longest=2.3, per_quarter=[1.03, 1.65, 1.65, 1.95]), opening=dict(first_cut=1.0, cuts_0_3=2), loop=dict(likeness=0.1, label="違う"), sound=dict(present=False),
             transcript=dict(lines=[dict(text="雨の日の自転車は止まるまでの距離が思ったより長くなります")]), shots=[shot(i + 1, a, b) for i, (a, b) in enumerate(zip(cut, cut[1:]))])
    N = notes.merge(None, A)
    N["shots"][0]["text"] = "上から15%に「止まれない理由」"
    N["shots"][1]["text"] = "まん中に、ブレーキは水にぬれると半分しか効かない、と2行"
    good = copy.deepcopy(make_brief.read_json(make_brief.TEMPLATE))
    good.update(title="題", theme="題材", audience="人", goal="変化", takeaway="一言", format=dict(seconds=10.0, aspect="9:16", width=1080, height=1920, fps=30, language="ja"),
                reference=dict(file="reference.mp4", id="x", seconds=12.0, facts=make_brief.facts(A, N)), borrow=[dict(method="短いカットで始める", evidence="S01〜S03、平均 1.5 秒", basis="measured", use="冒頭")] * 2,
                avoid=[dict(what="絵柄", why="顔だから", instead="変える")] * 2, structure=[dict(a=0, b=4, name="前", job="驚く"), dict(a=4, b=10, name="後", job="分かる")],
                shots=[dict(n=i + 1, a=i * 2.0, b=i * 2.0 + 2, picture="手もと", camera="固定", text="「傘を置く」", voice="玄関に傘を置きます", sound="なし", join="カット", material="M1") for i in range(5)],
                sound=dict(voice="静か", music="なし", effects="なし", silence="なし", loudness="-14"), design=dict(look="実写", colours=["#ffffff"], font="丸", captions="下", safe=""),
                claims=[dict(what="傘は1分で乾く", source="自分で5回計った（12月1日）", status="確認済み")], materials=[dict(id="M1", what="動画", source="自分で撮影", rights="自作", status="確認済み", cost=0)], steps=["撮る"])

    def judge(change):
        B = copy.deepcopy(good)
        change(B)
        c = check_brief.Check(B, A, N)
        c.run()
        return c

    c = judge(lambda B: None)
    row("点検: 正しい指示書を通す", "合格", "合格" if not c.bad else c.bad[0][:40], not c.bad and "{{" not in check_brief.render(good))
    for name, change, word, hard in (
        ("書き残し", lambda B: B.update(goal="［記入］"), "［記入］", True),
        ("カットのすき間", lambda B: B["shots"][2].update(a=4.5), "つながって", True),
        ("早口すぎる声", lambda B: B["shots"][1].update(voice="あ" * 40), "長すぎ", True),
        ("ないカット番号", lambda B: B["borrow"][0].update(evidence="S99"), "ないカット番号", True),
        ("根拠なし", lambda B: B["borrow"][0].update(evidence="なんとなく"), "evidence", True),
        ("分析にない数字", lambda B: B["borrow"][0].update(evidence="S01、平均 3.77 秒"), "見当たらない", False),
        ("有料の素材", lambda B: B["materials"][0].update(cost=500), "cost", True),
        ("参考動画の流用", lambda B: B["materials"][0].update(source="参考動画から切り出す"), "素材にできません", True),
        ("あいまいな権利", lambda B: B["materials"][0].update(rights="たぶん大丈夫"), "あいまい", True),
        ("使用条件が未確認", lambda B: B["materials"][0].update(status="要確認"), "要確認", False),
        ("声の言い回しの写し", lambda B: B["shots"][3].update(voice="止まるまでの距離が思ったより長い"), "言い回し", True),
        ("短い題名の写し", lambda B: B.update(title="傘が止まれない理由"), "言い回し", True),
        ("「」のないメモからの写し", lambda B: B["shots"][2].update(text="「ブレーキは水にぬれると半分」"), "言い回し", True),
        ("出どころのない事実", lambda B: B["claims"][0].update(source="なし"), "出どころ", True),
        ("根拠のない数字", lambda B: B["shots"][1].update(voice="傘の8割は忘れ物です"), "claims にありません", False),
    ):
        c = judge(change)
        hit = any(word in x for x in (c.bad if hard else c.warn))
        row(f"点検: {name}を見つける", "見つける", "見つけた" if hit else "見のがした", hit)


def main():
    ap = argparse.ArgumentParser(prog="va.py selftest", description="正解の分かっている合成動画で測定を、わざと間違えた指示書で点検を確かめます（ネット接続なし、約15秒）。")
    ap.add_argument("--keep", metavar="FILE", help="作った合成動画を残す場所（既定は残さない）")
    a = ap.parse_args()
    t0 = time.time()
    frames, cuts, moves, fx, subject = film()
    sec = len(frames) / FPS
    snd, beats = sound(sec)
    rows, bad = [], 0

    def row(what, truth, got, ok):
        nonlocal bad
        bad += not ok
        rows.append((what, truth, got, "OK" if ok else "NG"))

    with tempfile.TemporaryDirectory() as tmp:
        p = Path(a.keep) if a.keep else Path(tmp) / "test.mp4"
        write(p, frames, snd)
        D = video.scan(p, 0, None)
        C, E, ends = video.boundaries(D)
        hi, lo, info = audio.load(p, D["t0"], D["first"], D["dur"])
    row("長さ（秒）", f"{sec:.2f}", f"{D['dur']:.2f}", abs(D["dur"] - sec) < 0.05)
    for t, kind in cuts:
        near = [c for c in C if abs(c["t"] - t) <= (0.2 if kind in ("dissolve", "fade_black", "whip") else 0.04)]
        got = f"{near[0]['t']:.2f} {near[0]['kind']}" if near else "見つからない"
        row(f"切り替わり {kind}", f"{t:.2f}", got, bool(near) and (kind == "cut" or near[0]["kind"] in (kind, "cut")))
    extra = [c for c in C if all(abs(c["t"] - t) > 0.21 for t, _ in cuts)]
    row("余分な切り替わり", "0", " ".join(f"{c['t']:.2f}" for c in extra) or "0", not extra)
    row("白く光る演出（カットではない）", f"{fx[1][0]:.2f}", " ".join(f"{e['t']:.2f}" for e in E if e["kind"] == "flash") or "なし", any(e["kind"] == "flash" and abs(e["t"] - fx[1][0]) < 0.05 for e in E))
    for u, v, code, field, val in moves:
        i, j = int(np.searchsorted(D["t"], u + 0.1)), int(np.searchsorted(D["t"], v - 0.1))
        c = camera.describe(D, i, j)
        m = c["measured"] or {}
        g = m.get(field)
        near = g is not None and (val is None or abs(g - val) <= max(0.6, 0.08 * abs(val)))
        row(f"カメラ {camera.NAMES[code]}", "" if val is None else f"{val:+.1f}", f"{g}  {c['label']}", near and code in c["codes"])
    for u, v in subject:
        i, j = int(np.searchsorted(D["t"], u + 0.1)), int(np.searchsorted(D["t"], v - 0.1))
        c = camera.describe(D, i, j)
        row("大きな顔だけが動く場面", "カメラの動きと言い切らない", f"{c['label']}（{c['conf']}）", c["codes"] == ["static"] or c["conf"] == "low")
    row("最初と最後の絵が同じ", "同じ", f"{video.alike(D['thumbs'][0], D['thumbs'][-1]):.2f}", video.alike(D["thumbs"][0], D["thumbs"][-1]) > 0.97)
    ms, tp = audio.loudness(hi)
    tone = float(audio.lufs(ms[-30:-5].mean()))
    row("音量 1kHz・-23dB", "-23.0 LUFS", f"{tone:.2f} LUFS", abs(tone + 23) < 0.2)
    q = audio.silences(ms, audio.integrated(ms))
    row("無音の区間", "17.0-17.8", " ".join(f"{u:.1f}-{v:.1f}" for u, v in q) or "なし", any(abs(u - 17.0) < 0.21 and abs(v - 17.8) < 0.21 for u, v in q))
    B = audio.spectrum(lo)
    th, sh, d = audio.hits(B[: 15 * 100])
    found = np.mean([np.abs(th - b).min() < 0.04 for b in beats]) if len(th) else 0
    row("音の立ち上がり（拍）", f"{len(beats)}個", f"{found * 100:.0f}% を40ms以内で検出", found > 0.9)
    bpm, clear, alt = audio.tempo(d)
    row("テンポ", "112", f"{bpm:.1f}（はっきり度 {clear:.2f}）", min(abs(bpm - 112), abs(bpm - 56), abs(bpm - 224)) < 2)
    paperwork(row)
    print("| 項目 | 正解 | 測定 | 判定 |\n|---|---|---|---|")
    for r in rows:
        print("| " + " | ".join(r) + " |")
    print(f"\n{len(rows) - bad}/{len(rows)} 項目が合格（{time.time() - t0:.0f} 秒）")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(guard(main))
