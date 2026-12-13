#!/usr/bin/env python3
"""BGM・効果音をコードで合成し、ナレーションと混ぜて 1 本の音声（mix.wav）にする。

音の素材はすべてこのファイルの中で作る（サンプル音源や外部の曲は使わない）ので、
著作権の心配がなく、何度作り直しても同じ音になる。

入力:  src/<ep>/timeline.json（scripts/export-timeline.ts が書き出す時刻表）
       public/<ep>/voice/*.wav（scripts/tts.py が作るナレーション）
出力:  public/<ep>/mix.wav（48kHz ステレオ）

使い方:
  python3 scripts/make_audio.py src/ep001/timeline.json
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from scipy import signal

SR = 48000
BPM = 100.0
BEAT = 60.0 / BPM
BAR = BEAT * 4
rng = np.random.default_rng(20261213)


# ---------------------------------------------------------------- 基本の道具
def n_of(sec: float) -> int:
    return max(1, int(round(sec * SR)))


def tvec(sec: float) -> np.ndarray:
    return np.arange(n_of(sec)) / SR


def midi(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def sos_filter(x: np.ndarray, kind: str, freq, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, freq, btype=kind, fs=SR, output="sos")
    return signal.sosfilt(sos, x, axis=0)


def fade(x: np.ndarray, a: float = 0.005, r: float = 0.02) -> np.ndarray:
    n = len(x)
    na, nr = min(n, n_of(a)), min(n, n_of(r))
    env = np.ones(n)
    env[:na] *= np.linspace(0, 1, na)
    env[n - nr :] *= np.linspace(1, 0, nr)
    return x * (env if x.ndim == 1 else env[:, None])


def pan(x: np.ndarray, p: float) -> np.ndarray:
    """モノラルを左右に振る。p = -1（左）〜 +1（右）"""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


class Bus:
    """音を時刻を指定して足していく入れもの（ステレオ）"""

    def __init__(self, total: float):
        self.buf = np.zeros((n_of(total + 6.0), 2))

    def add(self, x: np.ndarray, t: float, gain: float = 1.0, p: float = 0.0) -> None:
        if x.ndim == 1:
            x = pan(x, p)
        i = int(round(t * SR))
        if i < 0:
            x = x[-i:]
            i = 0
        j = min(len(self.buf), i + len(x))
        if j > i:
            self.buf[i:j] += x[: j - i] * gain


def reverb_ir(rt60: float, bright: float, seed: int) -> np.ndarray:
    r = np.random.default_rng(seed)
    t = tvec(rt60 * 1.3)
    ir = r.standard_normal((len(t), 2)) * np.exp(-6.9 * t / rt60)[:, None]
    ir = sos_filter(ir, "lowpass", bright)
    ir = sos_filter(ir, "highpass", 140)
    ir[: n_of(0.012)] *= np.linspace(0, 1, n_of(0.012))[:, None]
    return ir / np.sqrt(np.sum(ir**2, axis=0, keepdims=True))


def convolve(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    out = np.stack([signal.fftconvolve(x[:, c], ir[:, c]) for c in range(2)], axis=1)
    return out[: len(x)]


# ---------------------------------------------------------------- 楽器
def pad(freqs: list[float], dur: float, bright: float = 1400.0, attack: float = 1.1, release: float = 1.6) -> np.ndarray:
    """やわらかい持続音。少しずつ高さをずらした音を左右に重ねる。"""
    t = tvec(dur + release)
    out = np.zeros((len(t), 2))
    for f in freqs:
        for cents, p in ((-9, -0.7), (0, 0.0), (8, 0.7)):
            ff = f * 2 ** (cents / 1200)
            x = np.zeros(len(t))
            for k in range(1, 9):
                if ff * k > 9000:
                    break
                x += np.sin(2 * np.pi * ff * k * t + rng.uniform(0, 6.28)) * np.exp(-k * ff / bright) / k
            out += pan(x, p)
    env = np.minimum(1, t / attack) * np.minimum(1, np.maximum(0, (dur + release - t) / release))
    lfo = 1 + 0.06 * np.sin(2 * np.pi * 0.23 * t + 1.3)
    return out * (env * lfo)[:, None] / max(1, len(freqs))


def pluck(f: float, dur: float = 1.4, hard: float = 1.0) -> np.ndarray:
    """木琴のような、はじく音"""
    t = tvec(dur)
    mod = 1.4 * hard * np.exp(-t * 26) * np.sin(2 * np.pi * f * 4 * t)
    x = np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 5.2)
    x += 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 9)
    return fade(x, 0.003, 0.05)


def bell(f: float, dur: float = 4.0) -> np.ndarray:
    t = tvec(dur)
    x = np.zeros(len(t))
    for ratio, amp, dec in ((1, 1.0, 1.1), (2.76, 0.45, 1.8), (5.4, 0.22, 2.8), (8.93, 0.1, 4.0)):
        x += amp * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t * dec)
    return fade(x, 0.004, 0.2)


def bass(f: float, dur: float) -> np.ndarray:
    t = tvec(dur)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) + 0.12 * np.sin(2 * np.pi * 3 * f * t)
    env = np.minimum(1, t / 0.012) * np.exp(-t * 2.2)
    return fade(x * env, 0.004, 0.06)


def kick() -> np.ndarray:
    t = tvec(0.32)
    f = 46 + 90 * np.exp(-t * 38)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11)
    return fade(x, 0.001, 0.04)


def shaker(amp: float = 1.0) -> np.ndarray:
    t = tvec(0.09)
    x = rng.standard_normal(len(t)) * np.exp(-t * 55)
    return sos_filter(x, "bandpass", [4500, 10500]) * amp


def rim() -> np.ndarray:
    t = tvec(0.07)
    x = np.sin(2 * np.pi * 1750 * t) * np.exp(-t * 90) + 0.5 * rng.standard_normal(len(t)) * np.exp(-t * 160)
    return sos_filter(x, "highpass", 700)


# ---------------------------------------------------------------- 効果音
def sweep_noise(dur: float, f0: float, f1: float, shape: str = "hann") -> np.ndarray:
    """帯域が動いていく風の音。いくつかの帯域の音を、時間で入れ替えながら重ねる。"""
    n = n_of(dur)
    noise = rng.standard_normal(n)
    centers = np.geomspace(min(f0, f1), max(f0, f1), 7)
    pos = np.linspace(0, 1, n)
    track = np.log(f0) + (np.log(f1) - np.log(f0)) * pos
    out = np.zeros(n)
    for c in centers:
        band = sos_filter(noise, "bandpass", [c * 0.72, min(c * 1.38, SR * 0.45)])
        w = np.exp(-(((track - np.log(c)) / 0.42) ** 2))
        out += band * w
    env = np.hanning(n) if shape == "hann" else np.linspace(0, 1, n) ** 2.2
    return out * env


def sfx_whoosh(long: bool = False) -> np.ndarray:
    x = sweep_noise(1.25 if long else 0.6, 300, 5200) if long else sweep_noise(0.6, 500, 4200)
    return pan(x, -0.4) * np.linspace(1, 0.5, len(x))[:, None] + pan(x, 0.5) * np.linspace(0.4, 1, len(x))[:, None]


def sfx_pop() -> np.ndarray:
    t = tvec(0.11)
    f = 520 + 520 * (1 - np.exp(-t * 60))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 34)
    return fade(x, 0.002, 0.02)


def sfx_mole() -> np.ndarray:
    """モグ主任が顔を出す「ぴょこっ」"""
    a = tvec(0.09)
    x1 = np.sin(2 * np.pi * np.cumsum(430 + 700 * a / 0.09) / SR) * np.exp(-a * 12)
    b = tvec(0.14)
    x2 = np.sin(2 * np.pi * np.cumsum(880 + 500 * b / 0.14) / SR) * np.exp(-b * 16)
    gap = np.zeros(n_of(0.035))
    return fade(np.concatenate([x1, gap, x2]), 0.002, 0.03)


def sfx_draw() -> np.ndarray:
    """寸法線が伸びる「すーっ」"""
    t = tvec(0.5)
    f = 700 + 1500 * (t / 0.5) ** 0.7
    x = 0.5 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.hanning(len(t))
    return x + 0.6 * sweep_noise(0.5, 1800, 5200)


def sfx_hit() -> np.ndarray:
    t = tvec(0.9)
    x = np.sin(2 * np.pi * np.cumsum(70 + 80 * np.exp(-t * 30)) / SR) * np.exp(-t * 7)
    x += 0.5 * bell(midi(86), 0.9)[: len(t)]
    x += 0.35 * sos_filter(rng.standard_normal(len(t)) * np.exp(-t * 40), "highpass", 2500)
    return fade(x, 0.001, 0.1)


def sfx_open() -> np.ndarray:
    """地面を取り払う。低い地鳴り + 石がずれる音"""
    t = tvec(1.9)
    rumble = sos_filter(rng.standard_normal(len(t)), "lowpass", 110, 4) * 5
    rumble *= np.minimum(1, t / 0.15) * np.exp(-np.maximum(0, t - 1.0) * 3.2)
    grind = sos_filter(rng.standard_normal(len(t)), "bandpass", [240, 1300]) * (0.5 + 0.5 * np.sin(2 * np.pi * 13 * t)) * 0.5
    grind *= np.minimum(1, t / 0.1) * np.exp(-np.maximum(0, t - 0.9) * 4)
    thud = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-t * 22)) / SR) * np.exp(-t * 5)
    return fade(rumble + grind + 1.4 * thud, 0.002, 0.2)


def sfx_boom() -> np.ndarray:
    """巨大な空間に入る。深い響き"""
    t = tvec(2.6)
    x = np.sin(2 * np.pi * np.cumsum(33 + 40 * np.exp(-t * 14)) / SR) * np.exp(-t * 2.4) * 1.3
    x += 0.5 * sos_filter(rng.standard_normal(len(t)) * np.exp(-t * 9), "lowpass", 600)
    return fade(x, 0.002, 0.3)


def sfx_question() -> np.ndarray:
    t = tvec(0.7)
    x = np.zeros(len(t))
    for f, d in ((midi(76), 0.0), (midi(82), 0.09)):
        tt = np.maximum(0, t - d)
        x += np.sin(2 * np.pi * f * tt) * np.exp(-tt * 9) * (t >= d)
    return fade(x, 0.003, 0.1)


def sfx_riser(dur: float = 1.7) -> np.ndarray:
    t = tvec(dur)
    x = sweep_noise(dur, 400, 9000, shape="ramp")
    tone = np.sin(2 * np.pi * np.cumsum(110 * 2 ** (2 * (t / dur) ** 1.6)) / SR) * (t / dur) ** 2 * 0.5
    return x + tone


def sfx_title(total_tail: float = 4.0) -> np.ndarray:
    """題字。低い一撃 + 鐘 + 和音"""
    t = tvec(total_tail)
    sub = np.sin(2 * np.pi * np.cumsum(36 + 70 * np.exp(-t * 18)) / SR) * np.exp(-t * 1.9) * 1.5
    crash = sos_filter(rng.standard_normal(len(t)) * np.exp(-t * 3.2), "highpass", 3000) * 0.35
    x = pan(sub + crash, 0.0)
    for m, p in ((62, -0.5), (69, 0.4), (74, -0.2), (77, 0.6), (81, 0.0)):
        b = bell(midi(m), total_tail) * 0.28
        x[: len(b)] += pan(b, p)
    return x


def sfx_tick() -> np.ndarray:
    t = tvec(0.035)
    x = np.sin(2 * np.pi * 2400 * t) * np.exp(-t * 170)
    return fade(x, 0.0005, 0.005)


def water_bed(dur: float) -> np.ndarray:
    n = n_of(dur)
    out = np.zeros((n, 2))
    for c in range(2):
        x = rng.standard_normal(n)
        x = sos_filter(x, "bandpass", [280, 2600])
        slow = sos_filter(rng.standard_normal(n), "lowpass", 2.2, 2)
        slow = 0.65 + 0.35 * slow / (np.max(np.abs(slow)) + 1e-9)
        out[:, c] = x * slow
    return out


# ---------------------------------------------------------------- 曲
CHORDS = [
    # (低音, 和音の音)  D マイナーの落ち着いた進行
    (38, [50, 53, 57, 60, 64]),  # Dm9
    (34, [46, 50, 53, 57, 60]),  # Bbmaj7
    (41, [53, 57, 60, 64, 67]),  # Fmaj9
    (36, [48, 52, 55, 57, 62]),  # C6/9
]
ARP = [0, 2, 1, 3, 2, 4, 3, 1]


def build_music(tl: dict, layers: dict[str, Bus], wet: Bus) -> None:
    """場面ごとに曲の表情を変える。各場面は、その頭を 1 拍目として小節を数え直す。"""
    shots = {s["id"]: s for s in tl["shots"]}
    cues = tl["cues"]
    sections = [
        ("hall", 0.0, shots["ask"]["start"]),  # 水槽の中から始まる。広い響きだけ
        ("tension", shots["ask"]["start"], shots["surface"]["start"]),  # 問いかけ。宙づり（次の場面の Dm で解決する）
        ("intro", shots["surface"]["start"], cues["lidOpen"]),  # 地上。静かに
        ("groove", cues["lidOpen"], shots["name"]["start"]),  # 断面が開く。リズムが入る
        ("play", shots["name"]["start"], shots["route"]["start"]),  # 全体像。軽やかに
        ("drive", shots["route"]["start"], shots["answer"]["start"]),  # トンネルを進む
        ("build", shots["answer"]["start"], shots["title"]["start"]),  # 題字に向けて盛り上げる
    ]
    pad_b, bass_b, pluck_b, drum_b = layers["pad"], layers["bass"], layers["pluck"], layers["drum"]

    for m, s0, s1 in sections:
        nbars = int(np.ceil((s1 - s0) / BAR))
        for b in range(nbars):
            t0 = s0 + b * BAR
            left = s1 - t0
            if left < 0.25:
                break
            root, notes = CHORDS[b % 4]
            if m == "hall":
                root, notes = 38, [50, 57, 62, 64]  # D の持続音だけにして、空間の広さを聞かせる
            if m == "tension":
                root, notes = 33, [45, 52, 57, 62]  # A の上で宙づりにする（題字の Dm で解決する）
            if m == "build":
                root, notes = 33, [45, 52, 57, 61, 64]  # A7

            def on(beat: float) -> bool:
                return beat * BEAT < left - 0.02

            # 持続音
            level = {"intro": 0.5, "groove": 0.55, "hall": 0.75, "play": 0.5, "drive": 0.55, "tension": 0.6, "build": 0.7}[m]
            bright = {"intro": 1500, "groove": 1500, "hall": 800, "play": 1500, "drive": 1800, "tension": 700, "build": 1300}[m]
            p = pad([midi(n) for n in notes], min(BAR, left), bright=bright)
            pad_b.add(p, t0, level)
            wet.add(p, t0, 0.1 * level)
            if m in ("hall", "tension"):
                # 低い持続音。小さなスピーカーでも聞こえる高さを主にして、その下の重低音は薄く足す
                pad_b.add(pad([midi(root), midi(root + 12)], min(BAR, left), bright=320, attack=1.6), t0, 2.0)
                pad_b.add(pad([midi(root - 12)], min(BAR, left), bright=200, attack=1.6), t0, 0.7)

            # 低音
            if m in ("groove", "play", "drive", "build"):
                pattern = [0, 2.5]
                if m == "drive":
                    pattern = [0, 1, 2, 2.5, 3, 3.5]
                if m == "build":
                    pattern = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
                for beat in pattern:
                    if on(beat):
                        bass_b.add(bass(midi(root), BEAT * 0.9), t0 + beat * BEAT, 1.0)

            # はじく音
            if m == "intro":
                for beat, idx in ((0, 0), (1.5, 2), (3, 4)):
                    if on(beat):
                        x = pluck(midi(notes[idx] + 12), hard=0.6)
                        pluck_b.add(x, t0 + beat * BEAT, 0.9, p=-0.3 + 0.3 * idx / 2)
                        wet.add(x, t0 + beat * BEAT, 0.1)
            if m in ("groove", "play", "drive"):
                for i in range(8):
                    if (m == "groove" and i in (3, 6)) or not on(i / 2):
                        continue
                    idx = ARP[(i + (2 if m == "play" else 0)) % 8]
                    acc = 1.0 if i % 4 == 0 else 0.62
                    x = pluck(midi(notes[idx] + 12), hard=1.0 if m == "drive" else 0.8)
                    pluck_b.add(x, t0 + i * BEAT / 2, acc, p=0.45 * np.sin(i * 1.7))
                    wet.add(x, t0 + i * BEAT / 2, 0.06 * acc)
            if m == "hall":
                for beat, n in ((0.5, 74), (2.5, 81)) if b % 2 == 0 else ((1.5, 76),):
                    if on(beat):
                        x = bell(midi(n), 4.5)
                        pluck_b.add(x, t0 + beat * BEAT, 0.35, p=0.5 if n > 76 else -0.5)
                        wet.add(x, t0 + beat * BEAT, 0.09)
            if m == "tension":
                for beat in range(4):
                    if on(beat):
                        drum_b.add(rim(), t0 + beat * BEAT, 0.4, p=0.3 if beat % 2 else -0.3)
                        wet.add(rim(), t0 + beat * BEAT, 0.06)

            # 打楽器
            if m in ("groove", "play", "drive", "build"):
                for beat in (0, 2) if m != "build" else (0, 1, 2, 3):
                    if on(beat):
                        drum_b.add(kick(), t0 + beat * BEAT, 1.0)
                fine = m in ("drive", "build")
                step = BEAT / (4 if fine else 2)
                for i in range(16 if fine else 8):
                    if i * step < left - 0.02:
                        amp = 1.0 if i % (4 if fine else 2) == 0 else 0.5
                        drum_b.add(shaker(amp), t0 + i * step, 0.22, p=0.35)
                if m in ("play", "drive"):
                    for beat in (1, 3):
                        if on(beat):
                            drum_b.add(rim(), t0 + beat * BEAT, 0.3, p=-0.25)


def build_sfx(tl: dict, sfx: Bus, wet: Bus) -> None:
    total = tl["total"]
    title_tail = total - tl["shots"][-1]["start"] + 1.5
    for ev in tl["sfx"]:
        t, kind = ev["t"], ev["kind"]
        if kind == "pop":
            sfx.add(sfx_pop(), t, 0.2, p=0.15)
        elif kind == "draw":
            sfx.add(sfx_draw(), t, 0.1, p=-0.1)
        elif kind == "hit":
            x = sfx_hit()
            sfx.add(x, t, 0.42)
            wet.add(x, t, 0.12)
        elif kind == "whoosh":
            sfx.add(sfx_whoosh(False), t - 0.3, 0.22)
        elif kind == "whoosh_long":
            sfx.add(sfx_whoosh(True), t - 0.25, 0.26)
        elif kind == "open":
            x = sfx_open()
            sfx.add(x, t, 0.5)
            wet.add(x, t, 0.1)
        elif kind == "boom":
            x = sfx_boom()
            sfx.add(x, t - 0.05, 0.5)
            wet.add(x, t - 0.05, 0.3)
        elif kind == "title":
            x = sfx_title(title_tail if t > total - 8 else 2.6)
            sfx.add(x, t, 0.55)
            wet.add(x, t, 0.25)
        elif kind == "mole":
            sfx.add(sfx_mole(), t, 0.26, p=-0.45)
        elif kind == "question":
            x = sfx_question()
            sfx.add(x, t, 0.16, p=0.3)
            wet.add(x, t, 0.1)
        elif kind == "riser":
            sfx.add(sfx_riser(1.7), t, 0.2)
        else:
            raise ValueError(f"unknown sfx kind: {kind}")

    # 深さメーターが動くときの「カチカチ」（2m ごと）
    fps = tl["fps"]
    depth = tl["depth"]
    last = int(depth[0] // 2)
    for i, dv in enumerate(depth):
        step = int(dv // 2)
        if step != last:
            sfx.add(sfx_tick(), i / fps, 0.11, p=-0.6)
            last = step

    # 水の流れる音。水が増えているあいだは大きく、止まると小さく
    flood = np.asarray(tl["flood"], dtype=float)
    if flood.max() > 0:
        rate = np.abs(np.gradient(flood)) * fps
        level = np.clip(rate / (rate.max() + 1e-9), 0, 1) * 0.85 + (flood > 0.02) * 0.15
        env = np.interp(np.arange(n_of(total)) / SR, np.arange(len(level)) / fps, level)
        env = sos_filter(env, "lowpass", 1.5, 2)
        bed = water_bed(total)[: len(env)] * env[:, None]
        sfx.add(bed, 0.0, 0.16)


def read_wav_mono(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        assert w.getframerate() == SR and w.getsampwidth() == 2, path
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float64) / 32768.0
        if w.getnchannels() == 2:
            x = x.reshape(-1, 2).mean(axis=1)
    return x


def write_wav_stereo(path: Path, x: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767.0).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def rms_db(x: np.ndarray) -> float:
    return 20 * np.log10(np.sqrt(np.mean(x**2)) + 1e-12)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("timeline", type=Path)
    ap.add_argument("--public", type=Path, default=Path("public"))
    ap.add_argument("--no-voice", action="store_true", help="ナレーションを入れない（BGM と効果音だけ）")
    ap.add_argument("--lufs", type=float, default=-14.0, help="仕上がりの音量（YouTube の基準は -14 LUFS）")
    ap.add_argument("--out", type=Path, default=None, help="書き出し先（省略すると public/<ep>/mix.wav）")
    args = ap.parse_args()

    tl = json.loads(args.timeline.read_text(encoding="utf-8"))
    ep = args.timeline.parent.name
    total = tl["total"]

    sfx, wet, voice = Bus(total), Bus(total), Bus(total)
    layers = {k: Bus(total) for k in ("pad", "bass", "pluck", "drum")}
    build_music(tl, layers, wet)
    build_sfx(tl, sfx, wet)
    N = n_of(total)

    def peak_db(x: np.ndarray) -> float:
        return 20 * np.log10(np.max(np.abs(x)) + 1e-12)

    # 曲の中のバランス（層ごとのピークをそろえてから、決めた比で重ねる）
    balance = {"pad": -15.0, "bass": -9.0, "pluck": -11.0, "drum": -7.0}  # dB（ピーク）
    music = np.zeros_like(wet.buf)
    for name, bus in layers.items():
        g = 10 ** ((balance[name] - peak_db(bus.buf)) / 20)
        music += bus.buf * g
        print(f"  {name:>5}: peak {peak_db(bus.buf):6.1f} dB -> gain {20 * np.log10(g):+5.1f} dB, rms {rms_db(bus.buf[:N] * g):6.1f} dB")

    # 残響（広い空間の響き）
    ir = reverb_ir(2.6, 5200, 7)
    rev = convolve(wet.buf, ir)
    rev *= 10 ** ((-20.0 - peak_db(rev)) / 20)
    music += rev

    # ナレーション
    if not args.no_voice:
        for ln in tl["lines"]:
            x = read_wav_mono(args.public / ln["file"])
            voice.add(x, ln["start"], 1.0)

    # 声が鳴っているところ
    v = np.abs(voice.buf).max(axis=1)
    win = n_of(0.05)
    env = np.convolve(v, np.ones(win) / win, mode="same")
    talking = env > 0.01
    gate = talking.astype(float)
    # 声の少し手前から下げはじめ、終わったらゆっくり戻す
    pre = n_of(0.18)
    gate = np.maximum(gate, np.concatenate([gate[pre:], np.zeros(pre)]))
    duck = np.clip(sos_filter(gate, "lowpass", 1.6, 2), 0, 1)

    # 声を基準に、BGM は声の下で -21dB、声のないところで -13dB にする
    if talking.any():
        voice_rms = rms_db(voice.buf[talking])
        under_db, gap_db = -21.0, -13.0
        music_rms = rms_db(music[:N])
        g_gap = 10 ** ((voice_rms + gap_db - music_rms) / 20)
        depth = 1 - 10 ** ((under_db - gap_db) / 20)
        music_gain = g_gap * (1.0 - depth * duck)
    else:
        voice_rms = -20.0
        music_gain = np.full(len(duck), 10 ** ((-20.0 - rms_db(music[:N])) / 20))
    bgm = music * music_gain[:, None]

    # 効果音は、いちばん大きいところが声のピークより 5dB 下
    fx = sfx.buf * (1.0 - 0.3 * duck)[:, None]
    fx *= 10 ** ((peak_db(voice.buf if talking.any() else bgm) - 5.0 - peak_db(fx)) / 20)

    mix = (bgm + fx + voice.buf)[:N]

    # 終わりは少しだけ絞る
    tail = n_of(0.6)
    mix[-tail:] *= np.linspace(1, 0, tail)[:, None] ** 1.5

    # 低すぎる音を切り、頭が当たらないように全体を下げておく（最終の音量は loudnorm で決める）
    mix = sos_filter(mix, "highpass", 28, 2)
    mix *= min(1.0, 0.9 / (np.max(np.abs(mix)) + 1e-9))

    final = args.out or (args.public / ep / "mix.wav")
    raw = final.with_name(final.stem + "_raw.wav")
    write_wav_stereo(raw, mix)
    if talking.any():
        print(
            f"levels: voice(talking) {voice_rms:.1f} dB / bgm under voice {rms_db(bgm[:N][talking[:N]]):.1f} dB"
            f" / bgm in gaps {rms_db(bgm[:N][~talking[:N]]):.1f} dB / sfx peak {peak_db(fx):.1f} dB / mix peak {np.max(np.abs(mix)):.2f}"
        )

    # 仕上げの音量をそろえる（ffmpeg の loudnorm）
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(raw),
        "-af", f"loudnorm=I={args.lufs}:TP=-1.5:LRA=11", "-ar", str(SR), "-c:a", "pcm_s16le", str(final),
    ]
    subprocess.run(cmd, check=True)
    raw.unlink()
    print(f"wrote {final} ({total:.2f}s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
