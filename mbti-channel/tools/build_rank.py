#!/usr/bin/env python3
"""ランキング回（順位を隠して発表する形）の、声・BGM・効果音・ミックス・字幕・時刻表を作る。

    python3 tools/build_rank.py ep02            # 台本にある全プログラム
    python3 tools/build_rank.py ep02 wide       # 1つだけ

しくみ（tools/build_ep.py と同じ考え方）
- 台本は src/episodes/<id>/script.json。並び(programs.*.seq)に、区間ごとの行と「拍への乗せ方」を書く。
    {"gap": 行の前の間(秒), "snap": 何拍の格子に乗せるか, "roll": true=この行の前でドラムロール, "free": true=拍に乗せない}
    （物語の区間の先頭の行だけ "pre": 声の前の間(秒) も使える）
- 声は VOICEVOX ENGINE (http://127.0.0.1:50021)。行ごとに public/voice/<id>/ へ保存し、変わっていない行は作り直さない。
- 行の頭（最初の母音）を拍に乗せる。発表の直前はBGMを止めてドラムロール、発表の瞬間にジャン。
- BGM・効果音は、並べた結果に合わせてこのスクリプトが数式から合成する（外部素材なし）。
- 映像は src/episodes/<id>/timeline.<プログラム名>.json だけを見る。
- 物語の区間（kind: "story"）は、会話を拍に乗せず自然な間で並べ、BGMは静かな分散和音にする。
  行の "fx": "inner" は心の声（少し遠く・響きを足す）。並びの {"sfx": 名前} で、その行の頭に効果音を置ける。
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_audio import SR, butter, db, env_exp, fade, limit, midi_hz, pan, place, srt_time  # noqa: E402
from build_ep import (  # noqa: E402
    CHORDS,
    ROOM_L,
    ROOM_R,
    MIX,
    PEAK_CEIL_DB,
    TARGET_LUFS,
    bass_note,
    clap,
    crash,
    kick,
    ping,
    pluck,
    rng,
    sfx_pop,
    sfx_sparkle,
    sfx_whoosh,
    shaker,
    strum,
    swell,
    tom,
    tts,
    voice_fx,
)

ROOT = Path(__file__).resolve().parent.parent


# ---------------------------------------------------------------- 効果音（ランキング用に追加）
def sfx_roll(dur: float) -> np.ndarray:
    """スネアのドラムロール（だんだん大きく）。"""
    n = int(SR * dur)
    out = np.zeros(n)
    step = 0.034
    k = 0
    t = 0.0
    while t < dur - 0.02:
        m = int(SR * 0.05)
        hit = butter(rng.standard_normal(m), "bandpass", [1400, 7800]) * env_exp(m, 0.018, 0.001)
        body = np.sin(2 * np.pi * 190 * np.arange(m) / SR) * env_exp(m, 0.012, 0.001) * 0.5
        g = (0.25 + 0.75 * (t / dur) ** 1.6) * (0.85 if k % 2 else 1.0)
        i = int(SR * t)
        out[i : i + m] += (hit + body)[: n - i] * g
        t += step + rng.uniform(-0.002, 0.002)
        k += 1
    return pan(out * 0.42, 0.05)


def sfx_hint() -> np.ndarray:
    """ピコン（ヒントが出る）。"""
    out = np.zeros((int(SR * 0.7), 2))
    place(out, pan(ping(84, 0.06) * 0.2, -0.1), 0.0)
    place(out, pan(ping(91, 0.12) * 0.22, 0.1), 0.075)
    return out


def sfx_kira() -> np.ndarray:
    """キラッ（正体が見えた）。"""
    out = np.zeros((int(SR * 0.9), 2))
    for i, m in enumerate((93, 98)):
        place(out, pan(ping(m, 0.12) * 0.11, -0.2 + 0.4 * i), i * 0.04)
    return out


def sfx_twist() -> np.ndarray:
    """ヒュ〜↑（まさかの）: 音程が上がる笛。"""
    n = int(SR * 0.55)
    t = np.arange(n) / SR
    f = 520 * (1900 / 520) ** (t / t[-1]) ** 1.4 * (1 + 0.025 * np.sin(2 * np.pi * 7 * t))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.03) * np.minimum(1, (t[-1] - t) / 0.06)
    return pan(x * 0.16, 0.0)


def sfx_inner() -> np.ndarray:
    """ぽわん（心の声に切りかわる）: やわらかい下がり音。"""
    out = np.zeros((int(SR * 1.8), 2))
    place(out, pan(ping(79, 0.3) * 0.1, -0.15), 0.0)
    place(out, pan(ping(74, 0.4) * 0.1, 0.15), 0.09)
    return out


def inner_fx(x: np.ndarray, gain_db: float) -> np.ndarray:
    """心の声: ふつうのキャラの声より少し遠く、部屋の響きを足す（聞き取りやすさは保つ）。"""
    y = voice_fx(x, "char", gain_db - 1.0)
    tail = int(SR * 0.45)
    m = np.concatenate([y.mean(axis=1), np.zeros(tail)])
    wl = signal.fftconvolve(m, ROOM_L)[: len(m)]
    wr = signal.fftconvolve(m, ROOM_R)[: len(m)]
    dry = np.concatenate([y, np.zeros((tail, 2))])
    out = dry * 0.9 + np.stack([wl, wr], axis=1) * 0.2
    return butter(out, "lowpass", 7600)


SFX = {"inner": sfx_inner, "pop": sfx_pop, "whoosh": sfx_whoosh, "sparkle": sfx_sparkle, "hint": sfx_hint, "kira": sfx_kira, "twist": sfx_twist}
RANK_CHORDS = ["D", "A", "Bm", "G"]


def build(ep: str, prog_name: str) -> dict:
    ep_dir = ROOT / "src" / "episodes" / ep
    sc = json.loads((ep_dir / "script.json").read_text())
    prog = sc["programs"][prog_name]
    tall = prog["layout"] == "tall"
    fps, beat = sc["fps"], 60.0 / sc["bpm"]
    mx = {**MIX, **sc.get("mix", {})}
    cache = ROOT / "public" / "voice" / ep
    segs = [dict(s, key=f"{s['kind']}{i}") for i, s in enumerate(prog["seq"])]

    # 1) 声を用意して、拍に合わせて並べる
    clips: list[tuple[float, np.ndarray]] = []
    tl: dict[str, dict] = {}
    t = sc["leadIn"]
    g0: float | None = None  # 拍の原点（BGMが始まる時刻）

    def snap_up(x: float, beats: float) -> float:
        step = beats * beat
        return g0 + math.ceil((x - g0) / step - 1e-3) * step

    for sg in segs:
        if sg["kind"] != "hook" and g0 is None:
            g0 = t
        sg["start"] = round(t, 4)
        seg_t0 = cur = t
        first = True
        for lid, opt in sg["lines"]:
            line = sc["lines"][lid]
            voice = sc["voices"][line["role"]]
            x, phrases, onset, src = tts(lid, line, voice, cache)
            fx = line.get("fx", voice["fx"])
            y = inner_fx(x, line.get("gain", 0.0)) if fx == "inner" else voice_fx(x, fx, line.get("gain", 0.0))
            if opt.get("free") or g0 is None:
                # pre: 区間の先頭の行の前にとる間（歩いて登場するなど、声の前に見せたいとき）
                start = cur + opt.get("pre", 0) if first else cur + opt.get("gap", 0.25)
            else:
                # 最初の母音を拍に乗せる。区間の先頭の行は、区間の頭（すでに拍の上）で鳴り始める
                at = snap_up(cur, opt.get("snap", 1)) if first else snap_up(cur + opt.get("gap", 0.1) + onset, opt.get("snap", 1))
                start = at - onset
            if opt.get("roll"):
                sg["roll"] = [round(cur + 0.04, 3), round(start + onset, 3)]
            dur = len(x) / SR
            tl[lid] = {
                "start": round(start, 3),
                "onset": round(start + onset, 3),
                "end": round(start + dur, 3),
                "role": line["role"],
                "seg": sg["key"],
                "phrases": [{"kana": p["kana"], "start": round(start + p["start"], 3), "end": round(start + p["end"], 3)} for p in phrases],
            }
            if fx == "inner":
                tl[lid]["inner"] = True
            if opt.get("sfx"):
                sg.setdefault("cues", []).append([opt["sfx"], round(start + onset - 0.06, 3)])
            clips.append((start, y))
            print(f"  {lid:8s} {src:5s} {start:7.2f}–{start + dur:7.2f}  {line['text']}")
            cur = start + dur
            first = False
        end = cur + sg.get("tail", 0.35 if sg["kind"] == "hook" else 0.16)
        if sg["kind"] == "hook":
            t = end
        else:
            t = snap_up(end, 2)
            if sg.get("minBeats"):
                t = max(t, snap_up(seg_t0 + sg["minBeats"] * beat, 2))
        sg["end"] = round(t, 4)
        # 映像が使う時刻
        if sg["kind"] == "rank":
            sg["reveal"] = tl[f"K_{sg['type']}"]["onset"]
        if sg["kind"] == "match":
            sg["reveal"] = tl["M2"]["onset"]
    assert g0 is not None
    last_end = max(v["end"] for v in tl.values())
    frames = int(math.ceil((max(last_end, segs[-1]["end"]) + sc["endHold"]) * fps))
    total = frames / fps
    n = int(round(total * SR))
    voice_bus = np.zeros((n, 2))
    for t0, y in clips:
        place(voice_bus, y, t0)

    # 2) BGM（並べた結果に合わせて演奏する）
    uke, bass, perc, shk, hits = (np.zeros((n, 2)) for _ in range(5))
    step = beat / 2
    for si, sg in enumerate(segs):
        kind = sg["kind"]
        if kind == "hook":
            # 冒頭: 心臓の音のような低いキックと、題名へ向かって立ち上がるシンバル
            k_t = sg["start"] + 0.2
            while k_t < sg["end"] - 0.3:
                place(hits, pan(kick() * 0.5, 0.0), k_t)
                place(hits, pan(kick() * 0.32, 0.0), k_t + 0.17)
                k_t += 0.95
            place(hits, pan(swell(1.2) * 0.12, 0.0), sg["end"] - 1.2)
            continue
        nsteps = int(round((sg["end"] - sg["start"]) / step))
        if sg.get("chords"):
            chords = sg["chords"]
        elif kind == "rank":
            base = RANK_CHORDS[sg["rank"] % 4]
            chords = ["Bm", "G"] if sg["mode"] == "top" else [base]
        elif kind == "title":
            chords = ["D", "G", "A", "A"]
        elif kind == "tier":
            chords = ["Bm", "G", "A", "A7"] if sg.get("ranks", [0])[0] <= 3 else ["G", "A"]
        elif kind == "recap":
            chords = ["D", "Bm", "G", "A"]
        else:  # match / tip
            chords = ["G", "A", "D", "Bm"]
        soft = kind in ("match", "tip", "story")
        after = sg.get("reveal")
        for s in range(nsteps):
            ts = sg["start"] + s * step
            p = s % 8
            cname = chords[(s // 8) % len(chords)]
            if kind == "rank" and sg["mode"] == "top" and after is not None and ts >= after - 0.01:
                cname = ["D", "A"][(s // 8) % 2]  # 発表のあとは明るい和音へ
            root, notes = CHORDS[cname]
            j = rng.uniform(-0.004, 0.004)
            if soft:
                arp = [0, 1, 2, 3, 2, 1, 2, 1]
                place(uke, pan(pluck(notes[arp[p]]) * 0.55, -0.2 + 0.13 * arp[p]), ts + j)
                if p == 0:
                    place(bass, pan(bass_note(root, beat * 3.6) * 0.8, 0.0), ts)
                if p % 2 == 1:
                    place(shk, pan(shaker(False) * 0.35, 0.3), ts + j)
                if p in (0, 4) and kind == "match" and after is not None and ts > after:
                    place(perc, pan(kick() * 0.6, 0.0), ts)
                continue
            if p in (0, 2, 6):
                place(uke, strum(notes, True, 0.62 if p == 0 else 0.5), ts + j)
            elif p in (3, 5, 7):
                place(uke, strum(notes, False, 0.4), ts + j)
            if p == 0:
                place(bass, pan(bass_note(root, beat * 1.6), 0.0), ts)
            elif p == 4:
                place(bass, pan(bass_note(root + 7 if root < 44 else root - 5, beat * 1.4) * 0.85, 0.0), ts)
            elif p == 7:
                place(bass, pan(bass_note(root, beat * 0.5) * 0.6, 0.0), ts)
            if p in (0, 4):
                place(perc, pan(kick() * 0.9, 0.0), ts)
            if p in (2, 6):
                place(perc, pan(clap() * 0.42, -0.12), ts)
            place(shk, pan(shaker(p % 2 == 1) * (0.62 if p % 2 else 0.4), 0.28), ts + j)
        # 区間ごとの決め
        if kind == "title":  # 題名でBGMが始まる
            place(hits, pan(crash() * 0.3, 0.0), sg["start"])
            place(hits, strum(CHORDS["D"][1], True, 0.9), sg["start"])
        if kind == "tier":  # 区切り: 終わりの1拍でタムを転がす
            for k in range(4):
                place(hits, pan(tom(250 - 28 * k, 150 - 18 * k) * (0.38 + 0.06 * k), -0.3 + 0.2 * k), sg["end"] - beat + k * beat / 4)
            place(hits, pan(swell(beat * 2) * 0.1, 0.0), sg["end"] - beat * 2)
        if kind == "rank" and sg["mode"] != "quick" and f"P_{sg['type']}" in tl:  # ツッコミの頭でドン（ツッコミのない回は鳴らさない）
            at = tl[f"P_{sg['type']}"]["onset"]
            place(hits, pan(tom(150, 78, 0.3) * 0.62, 0.0), at)
            place(hits, pan(clap() * 0.5, 0.1), at)
            place(hits, strum(CHORDS["D"][1], True, 0.6, short=True), at)
        if sg.get("roll") or (kind == "rank" and sg["mode"] == "top"):  # 発表: ジャン
            at = sg["reveal"]
            big = kind == "match" or sg.get("rank") == 1
            place(hits, pan(crash() * (0.42 if big else 0.32), 0.0), at)
            place(hits, strum(CHORDS["D"][1], True, 1.0), at)
            place(hits, pan(bass_note(38, 1.2), 0.0), at)
            place(hits, pan(kick(), 0.0), at)
        if sg.get("last"):  # 最後はジャン、で終わる
            at = snap_up(tl[sg["lines"][-1][0]]["end"] + 0.12, 1)
            place(hits, strum(CHORDS["D"][1], True, 1.0), at)
            place(hits, pan(bass_note(38, 1.6), 0.0), at)
            place(hits, pan(kick(), 0.0), at)
            place(hits, pan(crash() * 0.26, 0.0), at)
            sg["jan"] = round(at, 3)

    # ドラムロールの間は伴奏を止める（ためる）。ジャンのあとは刻みを止める
    tsec = np.arange(n) / SR
    gate = np.ones(n)
    for sg in segs:
        if sg.get("roll"):
            a, b = sg["roll"]
            w = np.clip((tsec - a) / 0.03, 0, 1) * np.clip((b - 0.01 - tsec) / 0.02, 0, 1)
            gate = np.minimum(gate, 1 - w)
        if sg.get("jan"):
            gate = np.minimum(gate, np.clip((sg["jan"] - tsec) / 0.02, 0, 1))
    for b_ in (uke, bass, perc, shk):
        b_ *= gate[:, None]
    # キャラが話している間は伴奏を薄くする
    thin = np.ones(n)
    for lid, v in tl.items():
        if v["role"] == "N":
            continue
        a, b = v["start"] - 0.05, v["end"] - 0.03
        w = np.clip((tsec - a) / 0.06, 0, 1) * np.clip((b - tsec) / 0.12, 0, 1)
        thin = np.minimum(thin, 1 - (1 - mx["thin"]) * w)
    music = uke * thin[:, None] + bass * (0.85 + 0.15 * thin)[:, None]
    music += perc * (0.4 + 0.6 * thin)[:, None] * 0.8 + shk * (0.6 + 0.4 * thin)[:, None] * 0.22 + hits * 0.9
    music = butter(music, "lowpass", 9000)
    fr = int(SR * 0.4)
    e = np.sqrt(np.mean(music[: n // fr * fr].reshape(-1, fr, 2) ** 2, axis=(1, 2)))
    ref = np.percentile(e[e > e.max() * 0.05], 85) if e.max() > 0 else 1.0
    music *= db(mx["musicDb"]) / ref

    # 3) 効果音
    sfx_bus = np.zeros((n, 2))
    cues = []

    def cue(name: str, at: float, gain: float = 1.0, arg: float | None = None) -> None:
        at = max(0.0, at)
        x = SFX[name](arg) if arg is not None else SFX[name]()
        place(sfx_bus, x, at, gain)
        cues.append({"name": name, "time": round(at, 3)})

    for sg in segs:
        kind = sg["kind"]
        if kind == "hook":
            cue("whoosh", sg["start"])
        elif kind == "title":
            cue("whoosh", sg["start"] - 0.3)
            cue("sparkle", sg["start"] + 0.06, 0.8)
        elif kind == "tier":
            cue("whoosh", sg["start"] - 0.1)
        elif kind == "rank":
            cue("pop", sg["start"] - 0.03, 0.7)
            if sg["mode"] == "top":
                cue("hint", tl[f"HINT_{sg['type']}"]["start"] - 0.02, 0.9)
                cue("sparkle", sg["reveal"] + 0.02, 0.9)
            else:
                cue("kira", sg["reveal"] - 0.02, 0.9)
        elif kind == "match":
            cue("hint", tl["MH1"]["start"] - 0.02, 0.9)
            cue("hint", tl["MH2"]["start"] - 0.02, 0.9)
            cue("twist", sg["reveal"] - 0.5, 1.0)
        elif kind == "recap":
            cue("sparkle", sg["start"])
        elif kind == "story" and sg["start"] > sc["leadIn"] + 0.01:
            cue("whoosh", sg["start"] - 0.2, 0.8)
        for name, at in sg.get("cues", []):
            cue(name, at, 0.9)
        if sg.get("roll"):
            a, b = sg["roll"]
            place(sfx_bus, sfx_roll(b - a), a)
            cues.append({"name": "roll", "time": round(a, 3), "end": round(b, 3)})

    # 4) 声の間はBGMを下げる（帯域ごとに量を変える）
    mono = np.abs(voice_bus).max(axis=1)
    win = int(SR * 0.02)
    env = np.sqrt(np.maximum(signal.convolve(mono**2, np.ones(win) / win, mode="same"), 0))
    on = (env > db(-45)).astype(float)
    hold = int(SR * 0.14)
    on = (signal.convolve(on, np.ones(hold), mode="same") > 0.5).astype(float)
    k = int(SR * 0.09) | 1
    wdw = np.hanning(k + 2)[1:-1]
    pres = signal.convolve(np.pad(on, k // 2, mode="edge"), wdw / wdw.sum(), mode="valid")
    low = butter(music, "lowpass", 250, 4)
    high = butter(music, "highpass", 4000, 4)
    mid = music - low - high
    music_d = low * (10 ** (mx["duckLow"] * pres / 20))[:, None] + mid * (10 ** (mx["duckMid"] * pres / 20))[:, None] + high * (10 ** (mx["duckHigh"] * pres / 20))[:, None]
    fo = int(SR * 0.25)
    music_d[-fo:] *= np.linspace(1, 0, fo)[:, None]

    # 5) ミックス → -14 LUFS → ピークを抑える
    sfx_g = sfx_bus * db(mx["sfxDb"])
    mix = voice_bus + music_d + sfx_g
    meter = pyln.Meter(SR)
    g1 = db(TARGET_LUFS - meter.integrated_loudness(mix))
    mix = limit(mix * g1, PEAK_CEIL_DB)
    g2 = db(TARGET_LUFS - meter.integrated_loudness(mix))
    mix = limit(mix * g2, PEAK_CEIL_DB)
    lufs = meter.integrated_loudness(mix)
    peak = 20 * math.log10(np.abs(mix).max())

    out_a = ROOT / "public" / "audio" / ep
    out_a.mkdir(parents=True, exist_ok=True)
    sf.write(out_a / f"{prog_name}.wav", mix, SR, subtype="PCM_16")
    stems = ROOT / "out" / ep / prog_name / "stems"
    stems.mkdir(parents=True, exist_ok=True)
    g = g1 * g2
    sf.write(stems / "voice.flac", np.clip(voice_bus * g, -1, 1), SR, subtype="PCM_16")
    sf.write(stems / "bgm.flac", np.clip(music_d * g, -1, 1), SR, subtype="PCM_16")
    sf.write(stems / "sfx.flac", np.clip(sfx_g * g, -1, 1), SR, subtype="PCM_16")

    # 6) 時刻表（映像が読む）と字幕
    for sg in segs:
        sg["lines"] = [lid for lid, _ in sg["lines"]]
    timeline = {
        "id": ep,
        "program": prog_name,
        "layout": prog["layout"],
        "width": prog["width"],
        "height": prog["height"],
        "fps": fps,
        "durationInFrames": frames,
        "duration": round(total, 3),
        "bpm": sc["bpm"],
        "grid0": round(g0, 4),
        "segments": segs,
        "lines": tl,
        "sfx": cues,
        "audio": {"lufs": round(lufs, 2), "samplePeakDb": round(peak, 2)},
    }
    (ep_dir / f"timeline.{prog_name}.json").write_text(json.dumps(timeline, ensure_ascii=False, indent=1))
    write_srt(sc, segs, tl, ROOT / "out" / ep / prog_name / "captions.srt")
    print(f"[{prog_name}] 長さ {total:.2f}秒 ({frames}フレーム)  音量 {lufs:.2f} LUFS  ピーク {peak:.2f} dBFS  拍の原点 {g0:.2f}秒\n")
    return timeline


NICK = {
    "INTJ": "建築家", "INTP": "論理学者", "ENTJ": "指揮官", "ENTP": "討論者",
    "INFJ": "提唱者", "INFP": "仲介者", "ENFJ": "主人公", "ENFP": "広報運動家",
    "ISTJ": "管理者", "ISFJ": "擁護者", "ESTJ": "幹部", "ESFJ": "領事",
    "ISTP": "巨匠", "ISFP": "冒険家", "ESTP": "起業家", "ESFP": "エンターテイナー",
}


def write_srt(sc: dict, segs: list[dict], tl: dict, path: Path) -> None:
    """字幕: 順位とタイプ名はひとまとめ、キャラの言葉は「タイプ名『…』」、ヒントは「ヒント：…」。"""
    S = sc["lines"]

    def text_of(lid: str) -> str:
        ln = S[lid]
        return ln.get("cue") or "".join(ln["disp"])

    items: list[tuple[float, float, str]] = []
    for sg in segs:
        ids = list(sg["lines"])
        i = 0
        while i < len(ids):
            lid = ids[i]
            v = tl[lid]
            nxt = ids[i + 1] if i + 1 < len(ids) else None
            if lid.startswith("R") and nxt and nxt.startswith("K_") and sg.get("mode") != "top":
                ty = nxt[2:]
                items.append((v["start"], tl[nxt]["end"], f"{text_of(lid)}　{ty}（{NICK[ty]}）"))
                i += 2
                continue
            if lid == "M2" and nxt and nxt.startswith("K2_"):
                ty = nxt[3:]
                items.append((v["start"], tl[nxt]["end"], f"{sc.get('matchCap', 'まさかの最下位！')} {ty}（{NICK[ty]}）"))
                i += 2
                continue
            role = v["role"]
            if lid.startswith("K_"):
                ty = lid[2:]
                body = f"{ty}（{NICK[ty]}）！"
            elif lid.startswith("HINT_"):
                body = "ヒント：" + "".join(S[lid]["disp"])
            elif lid.startswith("MH"):
                body = f"ヒント{lid[2]}：" + "".join(S[lid]["disp"])
            elif role.startswith("c_") and v.get("inner"):
                body = f"{role[2:]}（心の声）{text_of(lid)}"
            elif role.startswith("c_"):
                body = f"{role[2:]}「{text_of(lid)}」"
            else:
                body = text_of(lid)
            items.append((v["start"], v["end"], body))
            i += 1
    srt = []
    for i, (a, b, text) in enumerate(items):
        end = b + 0.2
        if i + 1 < len(items):
            end = min(end, items[i + 1][0] - 0.05)
        srt.append(f"{i + 1}\n{srt_time(max(0, a - 0.03))} --> {srt_time(end)}\n{text}\n")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(srt), encoding="utf-8")


if __name__ == "__main__":
    ep_ = sys.argv[1] if len(sys.argv) > 1 else "ep02"
    sc_ = json.loads((ROOT / "src" / "episodes" / ep_ / "script.json").read_text())
    for name_ in sys.argv[2:] or list(sc_["programs"]):
        build(ep_, name_)
