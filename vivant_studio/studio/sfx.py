"""効果音・環境音のローカル合成（権利フリー：すべてこのコードで生成）.

過剰な効果音は禁物。ドラマの重厚感を壊さない「低く・短く・遠い」音を基本にする。
"""
from __future__ import annotations

import numpy as np

from . import SR

rng = np.random.default_rng(20231203)


def _t(dur: float) -> np.ndarray:
    return np.arange(int(dur * SR)) / SR


def _stereo(x: np.ndarray, width: float = 0.0) -> np.ndarray:
    if width <= 0:
        return np.stack([x, x], axis=1).astype(np.float32)
    d = int(width * 0.0006 * SR) + 1  # ハース効果で広がり
    r = np.concatenate([np.zeros(d), x[:-d]])
    return np.stack([x, r], axis=1).astype(np.float32)


def _fft_band(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """FFTによる帯域通過（長い素材向け・高速）."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    m = np.clip((f - lo * 0.7) / (lo * 0.3 + 1e-9), 0, 1) * np.clip((hi * 1.3 - f) / (hi * 0.3), 0, 1)
    return np.fft.irfft(X * m, n=len(x))


def _pink(n: int) -> np.ndarray:
    X = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = 1
    y = np.fft.irfft(X / np.sqrt(f), n=n)
    return y / (np.max(np.abs(y)) + 1e-9)


def _norm(x: np.ndarray, peak_db: float) -> np.ndarray:
    return x / (np.max(np.abs(x)) + 1e-9) * 10 ** (peak_db / 20)


def heartbeat(dur: float = 5.0, bpm: float = 62, accel_to: float | None = None) -> np.ndarray:
    """心音（lub-dub）。accel_to を指定すると徐々に速くなる＝緊張の高まり."""
    out = np.zeros(int(dur * SR))
    t = 0.0
    while t < dur - 0.4:
        cur = bpm if accel_to is None else bpm + (accel_to - bpm) * (t / dur)
        for off, amp, f0 in ((0.0, 1.0, 52), (0.16, 0.65, 64)):
            st = int((t + off) * SR)
            tt = _t(0.22)
            thump = np.sin(2 * np.pi * (f0 * tt - 18 * tt ** 2)) * np.exp(-tt * 22) * amp
            thump += rng.standard_normal(len(tt)) * np.exp(-tt * 90) * 0.04 * amp
            out[st:st + len(tt)] += thump[: len(out) - st]
        t += 60.0 / cur
    return _stereo(_norm(out, -3))


def sub_boom(dur: float = 3.0) -> np.ndarray:
    """重低音のブーム（衝撃の瞬間に一発だけ）."""
    tt = _t(dur)
    f = 58 * np.exp(-tt * 1.4) + 26
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 1.6)
    x += _fft_band(rng.standard_normal(len(tt)), 30, 400) * np.exp(-tt * 9) * 0.25
    return _stereo(_norm(x, -2), width=0.5)


def riser(dur: float = 4.0) -> np.ndarray:
    """上昇するノイズ（クライマックス直前の溜め）. 最後は無音へ切れる設計."""
    n = int(dur * SR)
    x = rng.standard_normal(n)
    # 時間とともに高域が開くよう、区間ごとに帯域を変えて連結
    segs = 16
    out = np.zeros(n)
    L = n // segs
    win = np.hanning(L * 2)
    for i in range(segs):
        st = max(0, i * L - L // 2)
        seg = x[st:st + L * 2]
        hi = 600 + 7000 * (i / segs) ** 2
        b = _fft_band(seg, 200, hi) * win[: len(seg)]
        out[st:st + len(b)] += b
    env = (np.linspace(0, 1, n) ** 2.2)
    return _stereo(_norm(out * env, -6), width=1.0)


def impact(dur: float = 1.5) -> np.ndarray:
    """短い打撃音（場面転換のアクセント）."""
    tt = _t(dur)
    x = np.sin(2 * np.pi * 45 * tt) * np.exp(-tt * 6)
    x += _fft_band(rng.standard_normal(len(tt)), 80, 3000) * np.exp(-tt * 30) * 0.6
    return _stereo(_norm(x, -3), width=0.6)


def room_tone(dur: float = 10.0) -> np.ndarray:
    """静かな空調音・遠い街の気配（『無音』の下敷き。完全な0は不自然）."""
    n = int(dur * SR)
    x = _fft_band(_pink(n), 40, 900)
    return _stereo(_norm(x, -30), width=1.0)


def desert_wind(dur: float = 10.0) -> np.ndarray:
    """遠くの砂漠の風（バルカの記憶の場面用）."""
    n = int(dur * SR)
    x = _fft_band(_pink(n), 150, 2500)
    lfo = 0.55 + 0.45 * np.sin(2 * np.pi * 0.11 * _t(dur) + 1.3) * np.sin(2 * np.pi * 0.037 * _t(dur))
    return _stereo(_norm(x * lfo, -14), width=1.0)


def theater_murmur(dur: float = 8.0, people: int = 400) -> np.ndarray:
    """満席の映画館（約400席）のざわめき.

    多数の『話し声らしい』変調ノイズ（母音フォルマント帯域×音節リズム）を重ね、
    個々の言葉は聞き取れない“ガヤ”にする。席数に応じて層を増やし、
    遠目のショットに合わせて高域を落とし、ホールの残響を付ける。
    """
    n = int(dur * SR)
    t = _t(dur)
    out = np.zeros((n, 2))
    voices = min(60, max(12, people // 7))  # 計算量を抑えつつ密度を確保
    base = rng.standard_normal(n)
    formants = [(300, 900), (500, 1500), (700, 2200), (250, 700)]
    bands = [_fft_band(base, lo, hi) for lo, hi in formants]
    for v in range(voices):
        b = bands[v % len(bands)]
        shift = rng.integers(0, n)
        sig = np.roll(b, shift)
        syl = rng.uniform(3.0, 5.5)  # 音節レート
        talk = (np.sin(2 * np.pi * syl * t + rng.uniform(0, 6.28)) > rng.uniform(-0.2, 0.4)).astype(float)
        talk = np.convolve(talk, np.ones(800) / 800, mode="same")  # なめらかに
        phrase = (np.sin(2 * np.pi * rng.uniform(0.08, 0.3) * t + rng.uniform(0, 6.28)) > -0.1)
        env = talk * phrase * rng.uniform(0.3, 1.0)
        pan = rng.uniform(0.15, 0.85)
        out[:, 0] += sig * env * (1 - pan)
        out[:, 1] += sig * env * pan
    out[:, 0] += _fft_band(_pink(n), 60, 600) * 0.6  # 空調と衣擦れの床
    out[:, 1] += _fft_band(_pink(n), 60, 600) * 0.6
    out = reverb(out.astype(np.float32), rt60=1.6, wet=0.45)
    # 冒頭0.8秒でフェードイン
    fi = min(n, int(0.8 * SR))
    out[:fi] *= np.linspace(0, 1, fi)[:, None]
    return (out / (np.max(np.abs(out)) + 1e-9) * 10 ** (-6 / 20)).astype(np.float32)


def reverb(x: np.ndarray, rt60: float = 1.2, wet: float = 0.3) -> np.ndarray:
    """指数減衰ノイズIRによる簡易コンボリューション・リバーブ（FFT畳み込み）."""
    L = int(rt60 * SR)
    tt = np.arange(L) / SR
    out = np.empty_like(x)
    for ch in range(x.shape[1]):
        ir = rng.standard_normal(L) * np.exp(-6.9 * tt / rt60)
        ir[: int(0.012 * SR)] = 0  # プリディレイ
        ir /= np.sqrt(np.sum(ir ** 2))
        nfft = 1 << int(np.ceil(np.log2(len(x) + L)))
        y = np.fft.irfft(np.fft.rfft(x[:, ch], nfft) * np.fft.rfft(ir, nfft), nfft)[: len(x)]
        out[:, ch] = (1 - wet) * x[:, ch] + wet * y
    return out.astype(np.float32)


def whoosh(dur: float = 0.8) -> np.ndarray:
    """風切り音（章題の文字が入る瞬間・速いカット替え）. 中央で最大になり左右に流れる."""
    n = int(dur * SR)
    tt = np.linspace(0, 1, n)
    out = np.zeros(n)
    L = n // 8
    x = rng.standard_normal(n)
    win = np.hanning(L * 2)
    for i in range(8):
        st = max(0, i * L - L // 2)
        seg = x[st:st + L * 2]
        c = 500 + 3500 * np.sin(np.pi * (i / 8))
        b = _fft_band(seg, c * 0.5, c * 1.6) * win[: len(seg)]
        out[st:st + len(b)] += b
    env = np.sin(np.pi * tt) ** 2
    y = _norm(out * env, -4)
    pan = np.clip(tt, 0, 1)
    return np.stack([y * (1 - 0.6 * pan), y * (0.4 + 0.6 * pan)], 1).astype(np.float32)


def hit(dur: float = 2.0) -> np.ndarray:
    """オーケストラ・ヒット風の一撃（ロゴ・決めのカット）. 低音＋金属的な倍音＋残響."""
    tt = _t(dur)
    x = np.zeros(len(tt))
    for f, a in ((55, 1.0), (110, 0.6), (165, 0.35), (220, 0.3), (330, 0.2), (440, 0.15), (659, 0.1)):
        x += np.sin(2 * np.pi * f * tt + rng.uniform(0, 6.28)) * a
    x *= np.exp(-tt * 3.2)
    x += _fft_band(rng.standard_normal(len(tt)), 200, 6000) * np.exp(-tt * 18) * 0.5
    st = reverb(_stereo(_norm(x, -3), width=0.8), rt60=1.8, wet=0.3)
    return _norm(st, -2).astype(np.float32)


def tape_hiss(dur: float = 10.0) -> np.ndarray:
    """VHSテープのヒスノイズ（ごく小さく敷いて90年代の録画感を出す）."""
    n = int(dur * SR)
    x = _fft_band(rng.standard_normal(n), 3000, 12000)
    return _stereo(_norm(x, -30), width=1.0)


GENERATORS = {
    "heartbeat": heartbeat,
    "sub_boom": sub_boom,
    "riser": riser,
    "impact": impact,
    "room_tone": room_tone,
    "desert_wind": desert_wind,
    "theater_murmur": theater_murmur,
    "whoosh": whoosh,
    "hit": hit,
    "tape_hiss": tape_hiss,
}


def synth(name: str, dur: float, **kw) -> np.ndarray:
    if name not in GENERATORS:
        raise KeyError(f"未知の合成音: {name}（候補: {', '.join(GENERATORS)}）")
    return GENERATORS[name](dur, **kw)
