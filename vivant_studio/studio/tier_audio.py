"""格付け動画の音（すべてローカル合成・権利フリー）.

BGMは公式サウンドトラックの「代わりに置く仮BGM」。Dマイナー・96BPMの緊張系で、
music の level（0〜4）に応じて層が増える：0=低音ドローン 1=刻み 2=太鼓 2.5=和音 3=ハイハット 4=高音の旋律。
公式サウンドトラックの使用許諾が取れたら、この仮BGMを差し替える。
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from . import SR, sfx
from .audio_io import save
from .mixer import normalize

rng = np.random.default_rng(20261210)
BPM = 96
BEAT = 60 / BPM
BAR = BEAT * 4
# 2小節ごとのコード進行 Dm - B♭ - Gm - A
CHORDS = [(146.83, 174.61, 220.00), (116.54, 146.83, 174.61), (98.00, 116.54, 146.83), (110.00, 138.59, 164.81)]
ROOTS = [73.42, 58.27, 49.00, 55.00]


def _env(n, a, r):
    e = np.ones(n)
    na, nr = min(n, int(a * SR)), min(n, int(r * SR))
    if na:
        e[:na] = np.linspace(0, 1, na)
    if nr:
        e[n - nr:] *= np.linspace(1, 0, nr)
    return e


def _tone(f, dur, harm=((1, 1), (2, .45), (3, .25), (4, .12)), a=.01, r=.1, decay=0.0, vib=0.0, det=0.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    ph = 2 * np.pi * f * (1 + det) * t
    if vib:
        ph += (vib * f / 5.0) * np.sin(2 * np.pi * 5.0 * t)
    x = sum(g * np.sin(k * ph) for k, g in harm)
    if decay:
        x *= np.exp(-t * decay)
    return x * _env(n, a, r)


def _add(bus, x, t0, gain=1.0, pan=0.0):
    i = int(t0 * SR)
    if i >= len(bus) or i + len(x) <= 0:
        return
    x = x[: len(bus) - i]
    gl, gr = gain * np.sqrt((1 - pan) / 2), gain * np.sqrt((1 + pan) / 2)
    if x.ndim == 1:
        bus[i:i + len(x), 0] += x * gl * 1.41
        bus[i:i + len(x), 1] += x * gr * 1.41
    else:
        bus[i:i + len(x)] += x * gain


def _level_curve(music, dur, n):
    """BGMの強さ（0〜4）を1.2秒かけて滑らかに切り替える制御信号（100Hz）."""
    m = int(dur * 100) + 1
    lv = np.zeros(m)
    pts = sorted(music, key=lambda x: x["t"])
    for i, p in enumerate(pts):
        a = int(p["t"] * 100)
        b = int(pts[i + 1]["t"] * 100) if i + 1 < len(pts) else m
        lv[a:b] = p["level"]
    k = np.ones(120) / 120
    lv = np.convolve(np.pad(lv, (60, 59), mode="edge"), k, mode="valid")
    return lambda thr: np.interp(np.arange(n) / SR * 100, np.arange(m), np.clip((lv - thr + .5) / .5, 0, 1))


def music(dur: float, cues: list) -> np.ndarray:
    n = int(dur * SR)
    g = _level_curve(cues, dur, n)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    # 0: ドローン（Dと5度、ゆっくり揺れる）
    lfo = .75 + .25 * np.sin(2 * np.pi * .07 * t)
    for f, pan, det in ((73.42, -.3, 0), (110.0, .3, .002), (36.71, 0, 0)):
        h = ((1, 1), (2, .35), (3, .18), (4, .08)) if f > 40 else ((1, 1), (2, .2))
        x = sum(a * np.sin(2 * np.pi * f * (1 + det) * k * t) for k, a in h) * lfo
        _add(out, x * .16, 0, pan=pan)
    layers = {k: np.zeros((n, 2)) for k in ("pulse", "perc", "pad", "hat", "lead")}
    bars = int(dur / BAR) + 1
    hat = sfx._fft_band(rng.standard_normal(int(.06 * SR)), 6000, 14000) * np.exp(-np.arange(int(.06 * SR)) / SR * 70)
    hat /= np.max(np.abs(hat)) + 1e-9
    noise_hit = sfx._fft_band(rng.standard_normal(int(.6 * SR)), 60, 900)
    noise_hit /= np.max(np.abs(noise_hit)) + 1e-9
    for b in range(bars):
        ci = (b // 2) % 4
        t0 = b * BAR
        root = ROOTS[ci]
        # 1: 8分の刻み（ルートとオクターブ）
        for i in range(8):
            f = root * (2 if i % 2 == 0 else 4)
            x = _tone(f, BEAT / 2 * .95, harm=((1, 1), (2, .5), (3, .3), (5, .1)), a=.004, r=.04, decay=9)
            _add(layers["pulse"], x * (.22 if i % 4 == 0 else .15), t0 + i * BEAT / 2, pan=-.15 if i % 2 else .15)
        # 2: 太鼓（1・3拍目、強いときは4拍目の裏も）
        for bt, amp in ((0, 1.0), (2, .8), (3.5, .55)):
            tt = np.arange(int(.6 * SR)) / SR
            body = np.sin(2 * np.pi * np.cumsum(95 * np.exp(-tt * 9) + 48) / SR) * np.exp(-tt * 7)
            x = body + noise_hit[: len(tt)] * np.exp(-tt * 25) * .35
            _add(layers["perc"], x * .42 * amp, t0 + bt * BEAT)
        # 2.5: 和音のパッド（2小節ごと）
        if b % 2 == 0:
            for j, f in enumerate(CHORDS[ci]):
                for side, det in ((-.5, -.003), (.5, .003)):
                    x = _tone(f, BAR * 2 + 1.0, harm=((1, 1), (2, .3), (3, .12)), a=1.2, r=1.0, vib=.004, det=det)
                    _add(layers["pad"], x * .055, t0, pan=side)
        # 3: ハイハット（16分）
        for i in range(16):
            _add(layers["hat"], hat * (.09 if i % 4 == 2 else .045) * (0.8 + .4 * rng.random()), t0 + i * BEAT / 4,
                 pan=.35)
        # 4: 高音の旋律（和音を上へなぞる）
        seq = [CHORDS[ci][0] * 4, CHORDS[ci][1] * 4, CHORDS[ci][2] * 4, CHORDS[ci][1] * 4]
        for i, f in enumerate(seq):
            x = _tone(f, BEAT * 1.05, harm=((1, 1), (2, .25), (3, .1)), a=.06, r=.25, vib=.006)
            _add(layers["lead"], x * .06, t0 + i * BEAT, pan=-.25)
    for name, thr in (("pulse", 1), ("perc", 2), ("pad", 2.5), ("hat", 3), ("lead", 4)):
        out += layers[name] * g(thr)[:, None]
    # 頭と終わりのフェード
    fi, fo = int(1.0 * SR), int(6.0 * SR)
    out[:fi] *= np.linspace(0, 1, fi)[:, None]
    out[-fo:] *= np.linspace(1, 0, fo)[:, None]
    return sfx.reverb(out.astype(np.float32), rt60=1.4, wet=.18)


# ---------- 効果音 ----------
def whoosh(dur=.55):
    n = int(dur * SR)
    x = rng.standard_normal(n)
    out = np.zeros(n)
    segs, L = 8, n // 8
    win = np.hanning(L * 2)
    for i in range(segs):
        st = max(0, i * L - L // 2)
        s = x[st:st + L * 2]
        c = 400 + 3000 * np.sin(np.pi * i / segs)
        bnd = sfx._fft_band(s, c * .6, c * 1.6) * win[: len(s)]
        out[st:st + len(bnd)] += bnd
    out *= np.sin(np.linspace(0, np.pi, n)) ** 2
    return out


def flip():
    n = int(.14 * SR)
    t = np.arange(n) / SR
    x = sfx._fft_band(rng.standard_normal(n), 1800, 9000) * np.exp(-t * 45)
    x[:int(.004 * SR)] += np.hanning(int(.004 * SR)) * 1.5
    return x


def hit(tier):
    strength = {"E": -12, "D": -11, "C": -10, "B": -8, "A": -6, "S": -4, "SS": -2}[tier]
    x = sfx.impact(1.4).mean(axis=1) * 10 ** (strength / 20)
    if tier in ("A", "S", "SS"):
        b = sfx.sub_boom(2.2).mean(axis=1) * 10 ** ((strength - 2) / 20)
        y = np.zeros(max(len(x), len(b)))
        y[:len(x)] += x
        y[:len(b)] += b
        x = y
    return x


def sparkle():
    notes = [1174.7, 1396.9, 1760.0, 2093.0, 2349.3, 2793.8]
    out = np.zeros(int(2.0 * SR))
    for i, f in enumerate(notes):
        tt = np.arange(int(1.4 * SR)) / SR
        x = (np.sin(2 * np.pi * f * tt) + .3 * np.sin(2 * np.pi * f * 2.76 * tt)) * np.exp(-tt * 4)
        st = int(i * .07 * SR)
        out[st:st + len(x)] += x[: len(out) - st] * (1 - i * .08)
    return out


def choir(dur=5.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for f in (293.66, 349.23, 440.0, 587.33):
        for k in range(1, 14):
            fk = f * k
            w = np.exp(-((fk - 700) / 260) ** 2) + .7 * np.exp(-((fk - 1150) / 300) ** 2) + .25 * np.exp(-((fk - 2600) / 500) ** 2)
            if w < .01:
                continue
            out += w * np.sin(2 * np.pi * fk * t + (fk / 50) * .02 * np.sin(2 * np.pi * 5.2 * t))
    return out * _env(n, 1.6, 2.0)


def tick():
    tt = np.arange(int(.04 * SR)) / SR
    return np.sin(2 * np.pi * 1900 * tt) * np.exp(-tt * 90)


def drop():
    tt = np.arange(int(.2 * SR)) / SR
    return np.sin(2 * np.pi * (110 * np.exp(-tt * 12) + 55) * tt) * np.exp(-tt * 22) + \
        sfx._fft_band(rng.standard_normal(len(tt)), 200, 2500) * np.exp(-tt * 60) * .3


def _db(x, gain):
    x = np.asarray(x)
    pk = np.max(np.abs(x)) + 1e-9
    return x / pk * 10 ** (gain / 20)


def event_clip(e):
    k = e["kind"]
    g = e.get("gain", -12)
    if k == "whoosh":
        return _db(whoosh(), g)
    if k == "flip":
        return _db(flip(), g)
    if k == "hit":
        return hit(e["tier"])
    if k == "sparkle":
        return _db(sparkle(), g)
    if k == "choir":
        return _db(choir(e.get("dur", 5)), g)
    if k == "tick":
        return _db(tick(), g)
    if k == "drop":
        return _db(drop(), g)
    if k == "boom":
        return _db(sfx.sub_boom(2.2).mean(axis=1), g)
    if k == "impact":
        return _db(sfx.impact(1.3).mean(axis=1), g)
    if k == "riser":
        return _db(sfx.riser(max(.5, e["dur"])).mean(axis=1), g)
    if k == "heartbeat":
        return _db(sfx.heartbeat(max(1.0, e["dur"]), bpm=e.get("bpm", 62), accel_to=e.get("accel")).mean(axis=1), g)
    raise KeyError(k)


def render(tl: dict, out: Path) -> Path:
    dur = tl["duration"]
    bgm = music(dur, tl["music"]) * 10 ** (-4 / 20)
    fx = np.zeros_like(bgm)
    for e in tl["events"]:
        _add(fx, event_clip(e), e["t"], pan=0.0)
    mix = bgm + fx
    raw = out.with_suffix(".raw.wav")
    save(raw, mix.astype(np.float32))
    normalize(raw, out, -14.0, -1.0)
    raw.unlink()
    return out
