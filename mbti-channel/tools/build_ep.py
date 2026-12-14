#!/usr/bin/env python3
"""エピソード（横長の本編＋縦の切り抜き）の、声・BGM・効果音・ミックス・字幕・時刻表を作る。

    python3 tools/build_ep.py ep01            # 台本にある全プログラム
    python3 tools/build_ep.py ep01 wide       # 1つだけ

しくみ
- 台本は src/episodes/<id>/script.json。行ごとに「誰が・何を・どう言うか(dir)」を書く。
- 声は VOICEVOX ENGINE (http://127.0.0.1:50021)。行ごとに public/voice/<id>/ へ保存し、
  台本が変わっていない行は作り直さない。
- 行の頭（最初の母音）を拍（BPM）に合わせて並べる。呼びかけ→返し→ツッコミがリズムに乗る。
- BGM・効果音は、並べた結果に合わせてこのスクリプトが数式から合成する（外部素材なし）。
- 映像は src/episodes/<id>/timeline.<プログラム名>.json だけを見る。
"""
from __future__ import annotations

import functools
import hashlib
import io
import json
import math
import sys
import wave
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_audio import SR, butter, db, env_exp, fade, limit, midi_hz, pan, place, reverb_ir, rms_active, srt_time  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TARGET_LUFS = -14.0
PEAK_CEIL_DB = -1.5
VOICE_DB = -20.0
# 音の配分。台本の "mix" で上書きできる。
MIX = {
    "musicDb": -27.0,  # 声がない所でのBGMの大きさ（声は -20）
    "sfxDb": -4.0,
    "duckLow": -3.0,  # 声の間にBGMを下げる量。低い音は残してノリを保つ
    "duckMid": -11.0,  # 声と重なる帯域は大きく下げる
    "duckHigh": -6.0,
    "thin": 0.3,  # キャラが話している間、伴奏（ウクレレ）を薄くする倍率
}
rng = np.random.default_rng(20261215)


# ---------------------------------------------------------------- 声
def tts(line_id: str, line: dict, voice: dict, cache: Path) -> tuple[np.ndarray, list[dict], float, str]:
    """1行ぶんの声(48kHz mono)・文節の時刻・最初の母音の時刻を返す。"""
    d = dict(line.get("dir") or {})
    speaker = d.pop("speaker", voice["speaker"])
    key = json.dumps({"text": line["text"], "kana": line.get("kana"), "dir": d, "speaker": speaker}, ensure_ascii=False, sort_keys=True)
    h = hashlib.sha256(key.encode()).hexdigest()[:16]
    wav_p, meta_p = cache / f"{line_id}.wav", cache / f"{line_id}.json"
    if wav_p.exists() and meta_p.exists():
        meta = json.loads(meta_p.read_text())
        if meta.get("hash") == h:
            x, _ = sf.read(wav_p, dtype="float64")
            return x, meta["phrases"], meta["onset"], "cache"
    import voicevox as vv

    raw, phrases, onset = vv.render(line["text"], speaker, kana=line.get("kana"), sr=SR, **d)
    w = wave.open(io.BytesIO(raw))
    x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float64) / 32768
    calc = (phrases[-1]["end"] if phrases else 0) + 0.07 / (d.get("speed") or 1.0)
    k = (len(x) / SR) / calc if calc > 0 else 1.0  # 計算上の長さと実際の長さのずれを比例で合わせる
    phrases = [{"kana": p["kana"], "start": round(p["start"] * k, 3), "end": round(p["end"] * k, 3)} for p in phrases]
    onset = round(onset * k, 3)
    cache.mkdir(parents=True, exist_ok=True)
    sf.write(wav_p, x, SR, subtype="PCM_16")
    meta_p.write_text(
        json.dumps(
            {"hash": h, "phrases": phrases, "onset": onset, "said": "/".join(p["kana"] for p in phrases), "voice": voice["name"], "speaker": speaker, "dir": d},
            ensure_ascii=False,
            indent=1,
        )
    )
    return x, phrases, onset, "tts"


ROOM_L, ROOM_R = reverb_ir(0.32, 41), reverb_ir(0.32, 57)


def voice_fx(x: np.ndarray, fx: str, gain_db: float) -> np.ndarray:
    """役ごとの音づくり(2ch)。ナレーター=近くでくっきり／キャラ=少しだけ部屋の響き／夫=画面の外から。"""
    x = butter(x, "highpass", 90)
    x = fade(x * (db(VOICE_DB + gain_db) / rms_active(x)))
    if fx == "narr":
        return np.stack([x, x], axis=1)
    tail = int(SR * 0.3)
    dry = np.concatenate([x, np.zeros(tail)])
    wl = signal.fftconvolve(x, ROOM_L)[: len(dry)]
    wr = signal.fftconvolve(x, ROOM_R)[: len(dry)]
    if fx == "off":
        dry = butter(dry, "lowpass", 5600)
        y = np.stack([dry * 0.80 + wl * 0.30, dry * 0.98 + wr * 0.30], axis=1)  # 少し右・少し遠く
        return y * db(-1.0)
    return np.stack([dry + wl * 0.11, dry + wr * 0.11], axis=1)


# ---------------------------------------------------------------- 楽器（すべて合成）
@functools.lru_cache(maxsize=None)
def pluck(m: int, dur: float = 0.75) -> np.ndarray:
    """ナイロン弦をはじいた音（ウクレレ風）。"""
    f = midi_hz(m)
    n = int(SR * dur)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for k in range(1, 14):
        fk = k * f * (1 + 0.00035 * k * k)
        if fk > 9500:
            break
        a = math.sin(math.pi * k * 0.23) / k**1.05
        tau = 0.46 / (1 + 0.5 * (k - 1))
        x += a * np.sin(2 * np.pi * fk * t + 0.4 * k) * np.exp(-t / tau)
    x *= np.minimum(1, t / 0.003)
    m_ = int(SR * 0.012)
    pick = butter(np.random.default_rng(m).standard_normal(m_), "bandpass", [1600, 6500]) * np.hanning(m_ * 2)[m_:] * 0.1
    x[:m_] += pick
    return fade(x, 0.0, 0.06)


def strum(notes: list[int], down: bool, vel: float, short: bool = False) -> np.ndarray:
    order = notes if down else list(reversed(notes))[:3]
    gap = 0.012 if down else 0.009
    out = np.zeros((int(SR * 0.95), 2))
    for i, m in enumerate(order):
        x = pluck(m) * vel * (1.0 - 0.07 * i)
        if short:
            x = x * np.exp(-np.arange(len(x)) / SR / 0.09)
        place(out, pan(x, -0.28 + 0.19 * (notes.index(m))), i * gap + rng.uniform(0, 0.002))
    return out


@functools.lru_cache(maxsize=None)
def bass_note(m: int, dur: float) -> np.ndarray:
    f = midi_hz(m)
    n = int(SR * dur)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) + 0.38 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t / 0.14) + 0.14 * np.sin(2 * np.pi * 3 * f * t) * np.exp(-t / 0.07)
    x *= np.minimum(1, t / 0.007) * np.exp(-t / (dur * 0.55))
    return fade(x, 0.0, 0.03)


def kick() -> np.ndarray:
    n = int(SR * 0.22)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * np.cumsum(46 + 85 * np.exp(-t / 0.022)) / SR) * env_exp(n, 0.075, 0.002)
    click = butter(rng.standard_normal(int(SR * 0.006)), "lowpass", 3000) * 0.18
    x[: len(click)] += click * np.linspace(1, 0, len(click))
    return x


def clap() -> np.ndarray:
    n = int(SR * 0.16)
    x = np.zeros(n)
    for at, g in ((0.0, 0.7), (0.011, 0.85), (0.023, 1.0)):
        m = n - int(SR * at)
        b = butter(rng.standard_normal(m), "bandpass", [950, 3600]) * env_exp(m, 0.012 if at < 0.02 else 0.045, 0.0006)
        x[int(SR * at) :] += b * g
    return x


def shaker(accent: bool) -> np.ndarray:
    n = int(SR * 0.075)
    return butter(rng.standard_normal(n), "highpass", 5600) * env_exp(n, 0.02 if accent else 0.013, 0.006)


def tom(f0: float, f1: float, dur: float = 0.24) -> np.ndarray:
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.05)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 0.085, 0.002)


def swell(dur: float) -> np.ndarray:
    """しゅわーっと立ち上がるシンバル風。"""
    n = int(SR * dur)
    x = butter(rng.standard_normal(n), "highpass", 4200)
    return x * np.linspace(0, 1, n) ** 2.2


def crash() -> np.ndarray:
    n = int(SR * 1.3)
    x = butter(rng.standard_normal(n), "highpass", 3800)
    return x * env_exp(n, 0.33, 0.002)


def ping(m: float, tau: float = 0.3) -> np.ndarray:
    f = midi_hz(m)
    n = int(SR * (tau * 4))
    t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t / 0.08)) * env_exp(n, tau, 0.001)


# ---------------------------------------------------------------- 効果音
def sfx_pop() -> np.ndarray:
    n = int(SR * 0.1)
    t = np.arange(n) / SR
    f = 380 * (980 / 380) ** np.minimum(1, t / 0.05)
    return pan(np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 0.03, 0.002) * 0.32, 0.0)


def sfx_whoosh(dur: float = 0.36) -> np.ndarray:
    n = int(SR * dur)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    seg = 256
    for i in range(0, n, seg):
        c = 420 * (4200 / 420) ** (i / n)
        sos = signal.butter(2, [c * 0.7, c * 1.5], "bandpass", fs=SR, output="sos")
        a, b = max(0, i - seg), min(n, i + 2 * seg)
        y = signal.sosfilt(sos, noise[a:b])
        out[i : i + seg] = y[i - a : i - a + min(seg, n - i)]
    out *= np.hanning(n) ** 0.8
    p = np.linspace(-0.7, 0.7, n)
    a = (p + 1) * np.pi / 4
    return np.stack([out * np.cos(a), out * np.sin(a)], axis=1) * 0.26


def sfx_piki() -> np.ndarray:
    """カチン（イラッ）: 短い高い音を2つ。"""
    out = np.zeros((int(SR * 0.5), 2))
    for at, m, g in ((0.0, 91, 1.0), (0.07, 96, 0.85)):
        place(out, pan(ping(m, 0.05) * 0.22 * g, 0.1), at)
    return out


def sfx_sparkle() -> np.ndarray:
    out = np.zeros((int(SR * 1.6), 2))
    for i, m in enumerate((86, 90, 93, 98)):
        place(out, pan(ping(m, 0.22) * 0.12, -0.4 + 0.27 * i), i * 0.055)
    return out


def sfx_pinpon() -> np.ndarray:
    out = np.zeros((int(SR * 1.6), 2))
    place(out, pan(ping(88, 0.28) * 0.2, -0.1), 0.0)
    place(out, pan(ping(84, 0.36) * 0.2, 0.1), 0.22)
    return out


SFX = {"pop": sfx_pop, "whoosh": sfx_whoosh, "piki": sfx_piki, "sparkle": sfx_sparkle, "pinpon": sfx_pinpon}

# 和音: (ベース音, ウクレレで鳴らす4音)
CHORDS = {
    "D": (38, [62, 66, 69, 74]),
    "A": (45, [61, 64, 69, 73]),
    "Bm": (47, [62, 66, 71, 74]),
    "G": (43, [62, 67, 71, 74]),
    "A7": (45, [61, 64, 67, 69]),
}
SEG_CHORDS = {
    "title": ["D", "G", "A", "A"],
    "head": ["A7"],
    "more": ["G", "A"],
    "recap": ["D", "Bm", "G", "A"],
    "tip": ["G", "A", "D", "D"],
    "cta": ["G", "A", "D", "D"],
}
TYPE_CHORDS = ["D", "A", "Bm", "G"]


# ---------------------------------------------------------------- 並べる
def expand(sc: dict, prog: dict) -> list[dict]:
    """プログラムの並び（"cold","group:0" など）を、区間のリストに展開する。"""
    out: list[dict] = []
    tall = prog["layout"] == "tall"

    def type_segs(gi: int) -> None:
        for i, t in enumerate(sc["groups"][gi]["types"]):
            e = sc["types"][t]
            third = e.get("tsukkomi") or e["react"]
            out.append(
                {
                    "key": f"t_{t}",
                    "kind": "type",
                    "group": gi,
                    "type": t,
                    "index": i,
                    "call": e["call"],
                    "line": e["line"],
                    "third": third,
                    "thirdKind": "tsukkomi" if e.get("tsukkomi") else "react",
                    "poses": e["poses"],
                    "lines": [(e["call"], {"snap": 2}), (e["line"], {"snap": 0.5, "gap": 0.08}), (third, {"snap": 1, "gap": 0.14})],
                    "tail": 0.16,
                }
            )

    for tok in prog["seq"]:
        name, _, arg = tok.partition(":")
        if name == "cold":
            out.append({"key": "cold", "kind": "cold", "lines": [("H0", {"free": True})], "tail": 0.5})
        elif name == "title":
            out.append({"key": "title", "kind": "title", "lines": [("N1", {"snap": 2}), ("N2", {"snap": 1, "gap": 0.26})], "tail": 0.2})
        elif name == "stitle":
            gi = int(arg)
            out.append({"key": "title", "kind": "title", "group": gi, "lines": [(sc["groups"][gi]["sintro"], {"snap": 2})], "tail": 0.2})
        elif name == "group":
            gi = int(arg)
            out.append({"key": f"head{gi}", "kind": "head", "group": gi, "lines": [(sc["groups"][gi]["head"], {"snap": 2})], "tail": 0.12, "minBeats": 4})
            type_segs(gi)
        elif name == "types":
            type_segs(int(arg))
        elif name == "recap":
            out.append({"key": "recap", "kind": "recap", "lines": [("N3", {"snap": 2})], "tail": 0.2, "minBeats": 8 if tall else 16})
        elif name == "more":
            out.append({"key": "more", "kind": "more", "lines": [("SO1", {"snap": 2})], "tail": 0.2})
        elif name == "tip":
            out.append({"key": "tip", "kind": "tip", "lines": [("N4", {"snap": 2}), ("N5", {"snap": 1, "gap": 0.2}), ("H5", {"snap": 1, "gap": 0.16})], "tail": 0.2})
        elif name == "cta":
            out.append({"key": "cta", "kind": "cta", "lines": [("N6", {"snap": 2})], "tail": 0.1, "last": True})
        else:
            raise SystemExit(f"並びの指定が分かりません: {tok}")
    return out


def build(ep: str, prog_name: str) -> dict:
    ep_dir = ROOT / "src" / "episodes" / ep
    sc = json.loads((ep_dir / "script.json").read_text())
    prog = sc["programs"][prog_name]
    fps, beat = sc["fps"], 60.0 / sc["bpm"]
    mx = {**MIX, **sc.get("mix", {})}
    cache = ROOT / "public" / "voice" / ep
    segs = expand(sc, prog)

    # 1) 声を用意して、拍に合わせて並べる
    clips: list[tuple[float, np.ndarray]] = []
    tl: dict[str, dict] = {}
    t = sc["leadIn"]
    g0: float | None = None  # 拍の原点（音楽が始まる時刻）

    def snap_up(x: float, beats: float) -> float:
        step = beats * beat
        return g0 + math.ceil((x - g0) / step - 1e-3) * step

    for sg in segs:
        if sg["kind"] != "cold" and g0 is None:
            g0 = t
        sg["start"] = round(t, 4)
        seg_t0 = cur = t
        first = True
        for lid, opt in sg["lines"]:
            line = sc["lines"][lid]
            voice = sc["voices"][line["role"]]
            x, phrases, onset, src = tts(lid, line, voice, cache)
            y = voice_fx(x, voice["fx"], line.get("gain", 0.0))
            if opt.get("free"):
                start = cur
            else:
                # 最初の母音を拍に乗せる。区間の先頭の行は、区間の頭（すでに拍の上）で鳴り始める
                at = snap_up(cur, opt["snap"]) if first else snap_up(cur + opt.get("gap", 0.1) + onset, opt["snap"])
                start = at - onset
            dur = len(x) / SR
            tl[lid] = {
                "start": round(start, 3),
                "onset": round(start + onset, 3),
                "end": round(start + dur, 3),
                "role": line["role"],
                "seg": sg["key"],
                "phrases": [{"kana": p["kana"], "start": round(start + p["start"], 3), "end": round(start + p["end"], 3)} for p in phrases],
            }
            clips.append((start, y))
            print(f"  {lid:8s} {src:5s} {start:7.2f}–{start + dur:7.2f}  {line['text']}")
            cur = start + dur
            first = False
        end = cur + sg.get("tail", 0.2)
        if sg["kind"] == "cold":
            t = end
        else:
            t = snap_up(end, 2)
            if sg.get("minBeats"):
                t = max(t, seg_t0 + sg["minBeats"] * beat)
        sg["end"] = round(t, 4)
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
    for sg in segs:
        if sg["kind"] == "cold":
            continue
        nsteps = int(round((sg["end"] - sg["start"]) / step))
        chords = [TYPE_CHORDS[sg["index"]]] if sg["kind"] == "type" else SEG_CHORDS[sg["kind"]]
        soft = sg["kind"] in ("recap", "tip")
        for s in range(nsteps):
            ts = sg["start"] + s * step
            p = s % 8
            root, notes = CHORDS[chords[(s // 8) % len(chords)]]
            j = rng.uniform(-0.004, 0.004)
            if soft:  # まとめ・ひとこと: 分散和音で静かに
                arp = [0, 1, 2, 3, 2, 1, 2, 1]
                place(uke, pan(pluck(notes[arp[p]]) * 0.55, -0.2 + 0.13 * arp[p]), ts + j)
                if p == 0:
                    place(bass, pan(bass_note(root, beat * 3.6) * 0.8, 0.0), ts)
                if p % 2 == 1:
                    place(shk, pan(shaker(False) * 0.35, 0.3), ts + j)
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
        if sg["kind"] == "title":  # タイトルで音楽が始まる
            place(hits, pan(crash() * 0.3, 0.0), sg["start"])
            place(hits, strum(CHORDS["D"][1], True, 0.9), sg["start"])
        if sg["kind"] == "head":  # チーム紹介: 終わりの2拍でタムを転がす
            for k in range(4):
                place(hits, pan(tom(250 - 28 * k, 150 - 18 * k) * (0.38 + 0.06 * k), -0.3 + 0.2 * k), sg["end"] - beat + k * beat / 4)
            place(hits, pan(swell(beat * 2) * 0.1, 0.0), sg["end"] - beat * 2)
        if sg["kind"] == "type":  # ツッコミ（または夫の返事）の頭でドン
            at = tl[sg["third"]]["onset"]
            g = 1.0 if sg["thirdKind"] == "tsukkomi" else 0.6
            place(hits, pan(tom(150, 78, 0.3) * 0.62 * g, 0.0), at)
            place(hits, pan(clap() * 0.5 * g, 0.1), at)
            place(hits, strum(CHORDS[TYPE_CHORDS[sg["index"]]][1], True, 0.7 * g, short=True), at)
        if sg.get("last"):  # 最後はジャン、で終わる
            at = snap_up(tl[sg["lines"][-1][0]]["end"] + 0.12, 1)
            place(hits, strum(CHORDS["D"][1], True, 1.0), at)
            place(hits, pan(bass_note(38, 1.6), 0.0), at)
            place(hits, pan(kick(), 0.0), at)
            place(hits, pan(crash() * 0.26, 0.0), at)
            sg["jan"] = round(at, 3)

    # キャラ（と夫）が話している間は伴奏を薄くする。ささやき声の行はさらに下げる
    tsec = np.arange(n) / SR
    thin = np.ones(n)
    hush = np.ones(n)
    for lid, v in tl.items():
        role = v["role"]
        if role == "N":
            continue
        a, b = v["start"] - 0.05, v["end"] - 0.03
        w = np.clip((tsec - a) / 0.06, 0, 1) * np.clip((b - tsec) / 0.12, 0, 1)
        thin = np.minimum(thin, 1 - (1 - mx["thin"]) * w)
        if sc["lines"][lid].get("hush"):
            hush = np.minimum(hush, 1 - 0.5 * w)
    cut_after = None
    for sg in segs:
        if sg.get("jan"):
            cut_after = sg["jan"]
    if cut_after is not None:  # ジャンのあとは刻みを止める
        stop = np.clip((cut_after - tsec) / 0.02, 0, 1)
        for b_ in (uke, bass, perc, shk):
            b_ *= stop[:, None]
    music = uke * (thin * hush)[:, None] + bass * (0.85 + 0.15 * thin)[:, None] * hush[:, None]
    music += perc * (0.4 + 0.6 * thin)[:, None] * hush[:, None] * 0.8 + shk * (0.6 + 0.4 * thin)[:, None] * hush[:, None] * 0.22 + hits * 0.9
    music = butter(music, "lowpass", 9000)
    # 声がない所での大きさを決める（いちばん鳴っている区間で測る）
    fr = int(SR * 0.4)
    e = np.sqrt(np.mean(music[: n // fr * fr].reshape(-1, fr, 2) ** 2, axis=(1, 2)))
    ref = np.percentile(e[e > e.max() * 0.05], 85) if e.max() > 0 else 1.0
    music *= db(mx["musicDb"]) / ref

    # 3) 効果音
    sfx_bus = np.zeros((n, 2))
    cues = []

    def cue(name: str, at: float, gain: float = 1.0) -> None:
        at = max(0.0, at)
        place(sfx_bus, SFX[name](), at, gain)
        cues.append({"name": name, "time": round(at, 3)})

    for sg in segs:
        if sg["kind"] == "cold":
            cue("piki", tl["H0"]["end"] - 0.02)
        elif sg["kind"] == "title":
            cue("whoosh", sg["start"] - 0.3)
            cue("sparkle", sg["start"] + 0.06, 0.8)
        elif sg["kind"] == "head":
            cue("whoosh", sg["start"] - 0.1)
        elif sg["kind"] == "type":
            cue("pop", sg["start"] - 0.03, 0.8)
        elif sg["kind"] == "recap":
            cue("sparkle", sg["start"])
        elif sg["kind"] == "tip":
            cue("pinpon", sg["start"] - 0.05)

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
        "group": prog.get("group"),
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

    def text_of(lid: str) -> str:
        ln = sc["lines"][lid]
        return ln.get("cue") or "".join(ln["disp"])

    items: list[tuple[float, float, str]] = []
    for sg in segs:
        if sg["kind"] == "type":
            c, l_, th = tl[sg["call"]], tl[sg["line"]], tl[sg["third"]]
            items.append((c["start"], l_["end"], f"{sg['type']}「{''.join(sc['lines'][sg['line']]['disp'])}」"))
            who = "" if sg["thirdKind"] == "tsukkomi" else "夫"
            items.append((th["start"], th["end"], f"{who}「{text_of(sg['third'])}」" if who else text_of(sg["third"])))
            continue
        for lid in sg["lines"]:
            v = tl[lid]
            role = v["role"]
            body = text_of(lid)
            items.append((v["start"], v["end"], f"夫「{body}」" if role == "H" else (f"「{body}」" if role == "W" else body)))
    srt = []
    for i, (a, b, text) in enumerate(items):
        end = b + 0.2
        if i + 1 < len(items):
            end = min(end, items[i + 1][0] - 0.05)
        srt.append(f"{i + 1}\n{srt_time(max(0, a - 0.03))} --> {srt_time(end)}\n{text}\n")
    (ROOT / "out" / ep / prog_name / "captions.srt").write_text("\n".join(srt), encoding="utf-8")
    print(f"[{prog_name}] 長さ {total:.2f}秒 ({frames}フレーム)  音量 {lufs:.2f} LUFS  ピーク {peak:.2f} dBFS  拍の原点 {g0:.2f}秒\n")
    return timeline


if __name__ == "__main__":
    ep_ = sys.argv[1] if len(sys.argv) > 1 else "ep01"
    sc_ = json.loads((ROOT / "src" / "episodes" / ep_ / "script.json").read_text())
    for name_ in sys.argv[2:] or list(sc_["programs"]):
        build(ep_, name_)
