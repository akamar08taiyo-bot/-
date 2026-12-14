#!/usr/bin/env python3
"""台本(script.json)から、声・BGM・効果音・ミックス・字幕(SRT)・タイムラインを作る。

    python3 tools/build_audio.py short01

- 声: VOICEVOX ENGINE (http://127.0.0.1:50021)。行ごとに public/voice/<id>/ へ保存し、
  台本が変わっていない行は作り直さない（エンジンが無くても再ミックスできる）。
- 別の声に差し替えたいとき: voice_override/<id>/<行ID>.wav を置くと、その行はその音声を使う。
- BGM・効果音: このスクリプトが数式から合成する（外部素材なし＝権利の心配なし）。
- 映像側の時刻は、ここで書き出す timeline.json（行ごとの開始・終了）だけを見る。
"""
from __future__ import annotations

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
from scipy.ndimage import minimum_filter1d

ROOT = Path(__file__).resolve().parent.parent
SR = 48000
TARGET_LUFS = -14.0
PEAK_CEIL_DB = -1.5
# BGMの大きさ。台本(script.json)の "mix" で、動画ごとに上書きできる。
#   bgmDb    … BGMそのものの大きさ（声がない所での大きさ）
#   duckDb   … 声の間にBGMを下げる量。聞き取りやすさは tools/qa_audio.py で確かめる
#   duckHold … これより短い間（秒）ではBGMを戻さない
#   duckFade … 下げる・戻すにかける時間（秒）
MIX_DEFAULT = {"bgmDb": -25.5, "duckDb": -20.0, "duckHold": 1.2, "duckFade": 0.6}


# ---------------------------------------------------------------- 基本の道具
def db(x: float) -> float:
    return 10 ** (x / 20)


def rms_active(x: np.ndarray) -> float:
    """声が鳴っている部分だけのRMS。"""
    fr = int(SR * 0.02)
    n = len(x) // fr
    if n == 0:
        return float(np.sqrt(np.mean(x**2)) + 1e-9)
    e = np.sqrt(np.mean(x[: n * fr].reshape(n, fr) ** 2, axis=1))
    act = e[e > e.max() * 0.1]
    return float(np.sqrt(np.mean(act**2)) + 1e-9)


def butter(x: np.ndarray, kind: str, hz, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, hz, kind, fs=SR, output="sos")
    return signal.sosfiltfilt(sos, x, axis=0)


def fade(x: np.ndarray, a: float = 0.004, r: float = 0.008) -> np.ndarray:
    y = x.copy()
    na, nr = int(SR * a), int(SR * r)
    if na:
        y[:na] *= np.linspace(0, 1, na)
    if nr:
        y[-nr:] *= np.linspace(1, 0, nr)
    return y


def place(buf: np.ndarray, x: np.ndarray, t: float, gain: float = 1.0) -> None:
    """buf(2ch)の時刻t(秒)に x(1ch/2ch) を足し込む。"""
    s = int(round(t * SR))
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    if s < 0:
        x = x[-s:]
        s = 0
    e = min(len(buf), s + len(x))
    if e > s:
        buf[s:e] += x[: e - s] * gain


def pan(x: np.ndarray, p: float) -> np.ndarray:
    """p=-1(左)〜+1(右)。等パワー。"""
    a = (p + 1) * math.pi / 4
    return np.stack([x * math.cos(a), x * math.sin(a)], axis=1)


# ---------------------------------------------------------------- 声
def tts_line(line: dict, voice: dict, cache_dir: Path, override_dir: Path) -> tuple[np.ndarray, list[dict], str]:
    """1行ぶんの声(48kHz mono, float)と、アクセント句ごとの時刻を返す。"""
    ov = override_dir / f"{line['id']}.wav"
    if ov.exists():
        x, sr = sf.read(ov, dtype="float64", always_2d=True)
        x = x.mean(axis=1)
        if sr != SR:
            g = math.gcd(sr, SR)
            x = signal.resample_poly(x, SR // g, sr // g)
        return x, [], "override"

    key = json.dumps(
        {k: line.get(k) for k in ("text", "kana")} | {k: voice.get(k) for k in ("speaker", "speed", "rate", "pitch", "intonation", "pause")},
        ensure_ascii=False,
        sort_keys=True,
    )
    h = hashlib.sha256(key.encode()).hexdigest()[:16]
    wav_p, meta_p = cache_dir / f"{line['id']}.wav", cache_dir / f"{line['id']}.json"
    if wav_p.exists() and meta_p.exists():
        meta = json.loads(meta_p.read_text())
        if meta.get("hash") == h:
            x, _ = sf.read(wav_p, dtype="float64")
            return x, meta["phrases"], "cache"

    sys.path.insert(0, str(ROOT / "tools"))
    import voicevox as vv

    sp = voice["speaker"]
    q = vv.audio_query(line["text"], sp)
    if line.get("kana"):  # 読み・アクセントを台本側で指定
        q["accent_phrases"] = json.loads(vv._post("/accent_phrases", {"text": line["kana"], "speaker": sp, "is_kana": "true"}))
    moras = [m for ap in q["accent_phrases"] for m in ap["moras"]]
    base_rate = len(moras) / sum((m.get("consonant_length") or 0.0) + m["vowel_length"] for m in moras)
    speed = voice.get("speed") or min(1.5, max(0.85, voice.get("rate", base_rate) / base_rate))  # 声ごとの話す速さの差をならす
    q.update(
        speedScale=round(speed, 3),
        pitchScale=voice.get("pitch", 0.0),
        intonationScale=voice.get("intonation", 1.0),
        volumeScale=1.0,
        prePhonemeLength=0.05,
        postPhonemeLength=0.07,
        outputSamplingRate=SR,
        outputStereo=False,
    )
    if voice.get("pause") is not None:  # 読点の間を、できあがりの秒数でそろえる
        q.update(pauseLength=voice["pause"] * q["speedScale"], pauseLengthScale=1.0)
    raw = vv.synthesis(q, sp)
    w = wave.open(io.BytesIO(raw))
    x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float64) / 32768
    phrases = vv.phrase_times(q)
    # 計算上の長さと実際の長さのずれを比例で合わせる
    calc = (phrases[-1]["end"] if phrases else 0) + q["postPhonemeLength"] / q["speedScale"]
    if phrases and calc > 0:
        k = (len(x) / SR) / calc
        phrases = [{"kana": p["kana"], "start": round(p["start"] * k, 3), "end": round(p["end"] * k, 3)} for p in phrases]
    cache_dir.mkdir(parents=True, exist_ok=True)
    sf.write(wav_p, x, SR, subtype="PCM_16")
    said = "/".join(p["kana"] for p in phrases)
    meta_p.write_text(json.dumps({"hash": h, "phrases": phrases, "said": said, "speed": q["speedScale"], "voice": voice["name"]}, ensure_ascii=False, indent=1))
    return x, phrases, f"tts x{q['speedScale']:.2f}"


_rng = np.random.default_rng(20261214)


def reverb_ir(seconds: float, seed: int) -> np.ndarray:
    r = np.random.default_rng(seed)
    n = int(SR * seconds)
    t = np.arange(n) / SR
    ir = r.standard_normal(n) * np.exp(-t * 6.9 / seconds)
    ir = butter(ir, "lowpass", 3800)
    ir = butter(ir, "highpass", 250)
    pre = int(SR * 0.022)
    ir = np.concatenate([np.zeros(pre), ir])
    return ir / np.sqrt(np.sum(ir**2))


IR_L, IR_R = reverb_ir(1.0, 11), reverb_ir(1.0, 23)


def voice_fx(x: np.ndarray, fx: str) -> np.ndarray:
    """役ごとの音づくり。戻り値は2ch。発言=中央でくっきり／心の声=こもらせて左右に響かせる。"""
    x = butter(x, "highpass", 85)
    x = x * (db(-20.0) / rms_active(x))  # 行ごとの音量をそろえる
    x = fade(x)
    if fx == "inner":
        dry = butter(x, "lowpass", 4200)
        tail = int(SR * 1.0)
        dry_p = np.concatenate([dry, np.zeros(tail)])
        wl = signal.fftconvolve(dry, IR_L)[: len(dry_p)]
        wr = signal.fftconvolve(dry, IR_R)[: len(dry_p)]
        out = np.stack([dry_p * 0.86 + wl * 0.42, dry_p * 0.86 + wr * 0.42], axis=1)
        return out * db(-1.0)
    if fx == "narration":
        return np.stack([x, x], axis=1) * db(-0.5)
    return np.stack([x, x], axis=1)


# ---------------------------------------------------------------- 効果音（すべて合成）
def env_exp(n: int, tau: float, attack: float = 0.002) -> np.ndarray:
    t = np.arange(n) / SR
    return np.minimum(1, t / max(attack, 1e-4)) * np.exp(-t / tau)


def sfx_pop() -> np.ndarray:
    n = int(SR * 0.11)
    t = np.arange(n) / SR
    f = 720 * (420 / 720) ** (t / t[-1])
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 0.028)
    return pan(x * 0.30, 0.0)


def sfx_thought() -> np.ndarray:
    n = int(SR * 0.3)
    t = np.arange(n) / SR
    f = 230 * (150 / 230) ** (t / t[-1])
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 0.09, 0.012)
    air = butter(_rng.standard_normal(n), "lowpass", 1400) * env_exp(n, 0.06, 0.02) * 0.25
    return pan((x + air) * 0.26, 0.0)


def sfx_pico() -> np.ndarray:
    out = np.zeros(int(SR * 0.42))
    for f, at, tau in ((1318.5, 0.0, 0.05), (1760.0, 0.085, 0.11)):
        n = int(SR * 0.3)
        t = np.arange(n) / SR
        x = (np.sin(2 * np.pi * f * t) + 0.28 * np.sin(2 * np.pi * 3 * f * t)) * env_exp(n, tau, 0.001)
        s = int(SR * at)
        out[s : s + n] += x[: len(out) - s]
    return pan(out * 0.2, 0.15)


def sfx_tick() -> np.ndarray:
    n = int(SR * 0.09)
    t = np.arange(n) / SR
    x = (np.sin(2 * np.pi * 1480 * t) + 0.6 * np.sin(2 * np.pi * 740 * t)) * env_exp(n, 0.014, 0.0008)
    return pan(x * 0.2, 0.0)


def sfx_swish() -> np.ndarray:
    n = int(SR * 0.3)
    noise = _rng.standard_normal(n)
    out = np.zeros(n)
    seg = 256
    for i in range(0, n, seg):  # 中心周波数を動かしながら帯域を切り出す
        c = 500 * (3200 / 500) ** (i / n)
        sos = signal.butter(2, [c * 0.7, c * 1.4], "bandpass", fs=SR, output="sos")
        a, b = max(0, i - seg), min(n, i + 2 * seg)
        y = signal.sosfilt(sos, noise[a:b])
        out[i : i + seg] = y[i - a : i - a + min(seg, n - i)]
    out *= np.hanning(n)
    p = np.linspace(-0.6, 0.6, n)
    a = (p + 1) * np.pi / 4
    return np.stack([out * np.cos(a), out * np.sin(a)], axis=1) * 0.2


def sfx_paper() -> np.ndarray:
    n = int(SR * 0.2)
    x = butter(_rng.standard_normal(n), "highpass", 1800)
    e = np.zeros(n)
    for at, ln, g in ((0.0, 0.07, 1.0), (0.085, 0.09, 0.7)):
        s, m = int(SR * at), int(SR * ln)
        e[s : s + m] += np.hanning(m) * g
    return pan(x * e * 0.11, -0.1)


def sfx_chime() -> np.ndarray:
    out = np.zeros((int(SR * 2.2), 2))
    for i, (f, p) in enumerate(((1174.66, -0.35), (1479.98, 0.0), (1760.0, 0.35))):
        n = int(SR * 1.9)
        t = np.arange(n) / SR
        x = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.12)) * env_exp(n, 0.55, 0.002)
        place(out, pan(x * 0.13, p), i * 0.075)
    return out


SFX = {"pop": sfx_pop, "thought": sfx_thought, "pico": sfx_pico, "tick": sfx_tick, "swish": sfx_swish, "paper": sfx_paper, "chime": sfx_chime}


# ---------------------------------------------------------------- BGM（合成のやわらかいピアノ）
def midi_hz(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def piano(m: float, dur: float, vel: float) -> np.ndarray:
    n = int(SR * dur)
    t = np.arange(n) / SR
    f = midi_hz(m)
    x = np.zeros(n)
    for k, a in enumerate((1.0, 0.42, 0.2, 0.09, 0.04), start=1):
        fk = k * f * math.sqrt(1 + 0.0004 * k * k)
        if fk > 7000:
            break
        x += a * np.sin(2 * np.pi * fk * t + k * 0.7) * np.exp(-t / (1.9 / k**0.75))
    x *= np.minimum(1, t / 0.006)
    thump = butter(_rng.standard_normal(min(n, int(SR * 0.03))), "lowpass", 380) * 0.05
    x[: len(thump)] += thump * np.hanning(len(thump) * 2)[len(thump) :]
    return fade(x * vel, 0.0, min(0.25, dur * 0.4))


def build_bgm(total: float, lift_at: float, card_at: float, perc: tuple[float, float] | None = None) -> np.ndarray:
    """D長調・84BPM。前半は音数を絞り、解決編(lift_at)から少し明るく、最後(card_at)は主和音で落ち着く。"""
    bpm = 84.0
    beat = 60 / bpm
    bar = beat * 4
    buf = np.zeros((int(SR * (total + 3)), 2))
    chords = {  # 低音, 分散和音に使う音
        "Bm7": (47, [59, 62, 66, 69, 74]),
        "G": (43, [55, 59, 62, 66, 71]),
        "D": (50, [57, 62, 66, 69, 74]),
        "A": (45, [57, 61, 64, 69, 73]),
        "Dend": (38, [57, 62, 66, 69, 76]),
    }
    loop = ["Bm7", "G", "D", "A"]
    pattern = [0, 1, 2, 3, 4, 3, 2, 1]
    nbars = int(math.ceil(total / bar)) + 1
    for b in range(nbars):
        t0 = b * bar
        if t0 >= total + 0.5:
            break
        name = "Dend" if t0 >= card_at - bar * 0.5 else loop[b % 4]
        bass, tones = chords[name]
        lifted = t0 >= lift_at - 0.01
        ending = name == "Dend"
        place(buf, pan(piano(bass, bar * 1.1, 0.34), 0.0), t0)
        for i, step in enumerate(pattern):
            if ending and i not in (0, 2, 4):
                continue
            if not lifted and i in (5, 7):  # 前半は間引いて静かに
                continue
            tt = t0 + i * beat / 2 + _rng.uniform(-0.007, 0.007)
            vel = (0.26 if i % 2 == 0 else 0.2) * _rng.uniform(0.88, 1.08)
            place(buf, pan(piano(tones[step], beat * 1.6, vel), -0.25 + 0.12 * step), tt)
        if lifted and not ending:  # 高い音をぽつんと足す
            place(buf, pan(piano(tones[4] + 12, beat * 2.5, 0.1), 0.35), t0 + beat * 2)
        # うすいパッド
        n = int(SR * bar * 1.15)
        t = np.arange(n) / SR
        e = np.minimum(1, t / 0.7) * np.minimum(1, (t[-1] - t) / 0.7)
        for j, m in enumerate((tones[0], tones[1], tones[2])):
            lr = [0.016 * (1.25 if lifted else 1.0) * np.sin(2 * np.pi * midi_hz(m + det) * t + j) * e for det in (-0.03, 0.03)]
            place(buf, np.stack(lr, axis=1), t0)
    buf = buf[: int(SR * total)]
    buf = butter(buf, "lowpass", 6500)
    if perc:  # シェイカーとやわらかいキック。始まりと終わりはなだらかに
        p0, p1 = perc
        layer = np.zeros_like(buf)
        n8 = int((p1 - p0 + bar) / (beat / 2))
        first = math.ceil(p0 / (beat / 2))
        for k in range(first, first + n8):
            tt = k * beat / 2
            if tt > p1:
                break
            m = int(SR * 0.07)
            sh = butter(_rng.standard_normal(m), "highpass", 5200) * env_exp(m, 0.016, 0.002)
            place(layer, pan(sh * (0.05 if k % 2 else 0.032), 0.25), tt + _rng.uniform(-0.004, 0.004))
            if k % 4 == 0:
                m = int(SR * 0.16)
                t_ = np.arange(m) / SR
                kick = np.sin(2 * np.pi * np.cumsum(52 + 60 * np.exp(-t_ / 0.02)) / SR) * env_exp(m, 0.06, 0.003)
                place(layer, pan(kick * 0.11, 0.0), tt)
            if k % 8 == 4:
                m = int(SR * 0.12)
                cl = butter(_rng.standard_normal(m), "bandpass", [1100, 3200]) * env_exp(m, 0.03, 0.001)
                place(layer, pan(cl * 0.035, -0.2), tt)
        t = np.arange(len(buf)) / SR
        gate = np.clip((t - p0) / 0.8, 0, 1) * np.clip((p1 + 0.3 - t) / 0.9, 0, 1)
        buf += layer * gate[:, None]
    fo = int(SR * 0.9)
    buf[-fo:] *= np.linspace(1, 0, fo)[:, None] ** 1.5
    fi = int(SR * 0.05)
    buf[:fi] *= np.linspace(0, 1, fi)[:, None]
    return buf


# ---------------------------------------------------------------- 仕上げ
def duck_envelope(voice: np.ndarray, depth_db: float, hold: float, fade_s: float) -> np.ndarray:
    """声が鳴っている間だけBGMを下げるためのゲイン曲線。

    depth_db … 声の間にBGMを下げる量（dB）
    hold     … これより短い間（ま）ではBGMを戻さない。行と行のあいだで音量が波打たないようにする
    fade_s   … 下げる・戻すにかける時間（秒）。dBの上でなめらかに動かす
    """
    mono = np.abs(voice).max(axis=1)
    win = int(SR * 0.03)
    e = np.sqrt(np.maximum(signal.convolve(mono**2, np.ones(win) / win, mode="same"), 0.0))
    on = (e > db(-42)).astype(float)
    on = signal.convolve(on, np.ones(int(SR * hold)), mode="same") > 0.5
    g_db = np.where(on, depth_db, 0.0)
    k = int(SR * fade_s) | 1
    w = np.hanning(k + 2)[1:-1]
    # 端は同じ値でのばしてからならす（冒頭の1行目でBGMが下がりきっていない、を防ぐ）
    g_db = signal.convolve(np.pad(g_db, k // 2, mode="edge"), w / w.sum(), mode="valid")
    return 10 ** (g_db / 20)


def limit(x: np.ndarray, ceil_db: float) -> np.ndarray:
    """先読みつきのリミッター。天井を超える瞬間だけ、前後数ミリ秒かけてなめらかに下げる。"""
    thr = db(ceil_db)
    peak = np.abs(x).max(axis=1)
    need = np.minimum(1.0, thr / np.maximum(peak, 1e-9))
    w = 2 * int(SR * 0.004) + 1
    held = minimum_filter1d(need, size=w, mode="nearest")  # 山の前後も同じだけ下げておく
    win = np.hanning(w + 2)[1:-1]
    g = np.convolve(held, win / win.sum(), mode="same")  # 窓が同じ幅なので、必要な下げ幅を必ず満たす
    return x * np.minimum(g, need)[:, None]


def srt_time(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def main(short_id: str) -> None:
    sc_dir = ROOT / "src" / "shorts" / short_id
    sc = json.loads((sc_dir / "script.json").read_text())
    fps = sc["fps"]
    cache = ROOT / "public" / "voice" / short_id
    override = ROOT / "voice_override" / short_id

    # 1) 声
    clips, tl_lines, t = [], {}, sc["leadIn"]
    for line in sc["lines"]:
        voice = sc["voices"][line["role"]]
        x, phrases, src = tts_line(line, voice, cache, override)
        y = voice_fx(x, voice["fx"])
        dur = len(x) / SR
        tl_lines[line["id"]] = {
            "start": round(t, 3),
            "end": round(t + dur, 3),
            "role": line["role"],
            "scene": line["scene"],
            "phrases": [{"kana": p["kana"], "start": round(t + p["start"], 3), "end": round(t + p["end"], 3)} for p in phrases],
        }
        clips.append((t, y))
        print(f"{line['id']:5s} {src:8s} {t:6.2f}–{t + dur:6.2f}s  {line['text']}")
        t += dur + line.get("gap", 0.28)
    last_end = max(v["end"] for v in tl_lines.values())
    frames = int(math.ceil((last_end + sc["endHold"]) * fps))
    total = frames / fps

    n = int(round(total * SR))
    voice_bus = np.zeros((n, 2))
    for t0, y in clips:
        place(voice_bus, y, t0)

    # 2) 効果音
    sfx_bus = np.zeros((n, 2))
    cues = []
    for c in sc["sfx"]:
        ln = tl_lines[c["at"]]
        at = (ln["end"] if c.get("rel") == "end" else ln["start"]) + c.get("offset", 0.0)
        at = max(0.0, at)
        place(sfx_bus, SFX[c["name"]](), at)
        cues.append({"name": c["name"], "time": round(at, 3)})

    # 3) BGM（声の間は下げる）
    sec_ = sc.get("sections", {})
    lift_at = tl_lines[sec_["lift"]]["start"] if "lift" in sec_ else 0.0
    card_at = tl_lines[sec_["settle"]]["start"] if "settle" in sec_ else last_end
    perc = (tl_lines[sec_["percussion"][0]]["start"] - 0.3, tl_lines[sec_["percussion"][1]]["end"]) if "percussion" in sec_ else None
    bgm = build_bgm(total, lift_at, card_at, perc)
    mx = {**MIX_DEFAULT, **sc.get("mix", {})}
    bgm *= db(mx["bgmDb"]) / (np.sqrt(np.mean(bgm**2)) + 1e-9)
    bgm_ducked = bgm * duck_envelope(voice_bus, mx["duckDb"], mx["duckHold"], mx["duckFade"])[:, None]

    # 4) ミックス → 音量を -14 LUFS に → ピークを抑える
    mix = voice_bus + sfx_bus * db(-2.0) + bgm_ducked
    meter = pyln.Meter(SR)
    gain = db(TARGET_LUFS - meter.integrated_loudness(mix))
    mix = limit(mix * gain, PEAK_CEIL_DB)
    gain2 = db(TARGET_LUFS - meter.integrated_loudness(mix))
    mix = limit(mix * gain2, PEAK_CEIL_DB)
    lufs = meter.integrated_loudness(mix)
    peak = 20 * math.log10(np.abs(mix).max())

    out_a = ROOT / "public" / "audio" / short_id
    out_a.mkdir(parents=True, exist_ok=True)
    sf.write(out_a / "mix.wav", mix, SR, subtype="PCM_16")
    stems = ROOT / "out" / short_id / "stems"
    stems.mkdir(parents=True, exist_ok=True)
    g = gain * gain2
    sf.write(stems / "voice.flac", np.clip(voice_bus * g, -1, 1), SR, subtype="PCM_16")
    sf.write(stems / "bgm.flac", np.clip(bgm_ducked * g, -1, 1), SR, subtype="PCM_16")
    sf.write(stems / "sfx.flac", np.clip(sfx_bus * db(-2.0) * g, -1, 1), SR, subtype="PCM_16")

    # 5) タイムライン（映像が読む）と字幕
    timeline = {
        "id": short_id,
        "fps": fps,
        "durationInFrames": frames,
        "duration": round(total, 3),
        "lines": tl_lines,
        "sfx": cues,
        "audio": {"lufs": round(lufs, 2), "samplePeakDb": round(peak, 2)},
        "voices": sorted({sc["voices"][ln["role"]]["name"] for ln in sc["lines"]}),
    }
    (sc_dir / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False, indent=1))

    groups: dict[str, dict] = {}
    for line in sc["lines"]:
        gid = line.get("cueGroup", line["id"])
        tlv = tl_lines[line["id"]]
        if gid not in groups:  # まとめ字幕は、最初の行の文面を使う
            groups[gid] = {"start": tlv["start"], "end": tlv["end"], "text": line.get("cue", line["text"])}
        else:
            groups[gid]["end"] = tlv["end"]
    srt = []
    items = list(groups.values())
    for i, c in enumerate(items):
        end = c["end"] + 0.25
        if i + 1 < len(items):
            end = min(end, items[i + 1]["start"] - 0.07)  # 次の字幕と重ならないように
        srt.append(f"{i + 1}\n{srt_time(max(0, c['start'] - 0.03))} --> {srt_time(end)}\n{c['text']}\n")
    (ROOT / "out" / short_id).mkdir(parents=True, exist_ok=True)
    (ROOT / "out" / short_id / "captions.srt").write_text("\n".join(srt), encoding="utf-8")

    print(f"\n長さ {total:.2f}秒 ({frames}フレーム)  音量 {lufs:.2f} LUFS  ピーク {peak:.2f} dBFS")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "short01")
