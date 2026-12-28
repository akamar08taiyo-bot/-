"""Sound: loudness, silences, hits, tempo, voice-like stretches.  numpy only; the file is decoded with PyAV."""
from __future__ import annotations

from pathlib import Path

import av
import numpy as np

from .common import log, r

SR = 48000
LOW = 16000
HOP = 160  # 10 ms at 16 kHz


def load(path: Path, t0: float, start: float, dur: float):
    """-> (channels x samples at 48 kHz, mono at 16 kHz), both beginning exactly at the first analysed picture; None without a sound track."""
    c = av.open(str(path))
    if not c.streams.audio:
        return None
    s = c.streams.audio[0]
    ch = min(2, s.codec_context.channels or 2)
    lay = "mono" if ch == 1 else "stereo"
    hi, lo = av.AudioResampler(format="fltp", layout=lay, rate=SR), av.AudioResampler(format="fltp", layout="mono", rate=LOW)
    A, B, first = [], [], None
    info = dict(codec=s.codec_context.name, rate=s.codec_context.sample_rate, channels=s.codec_context.channels, streams=len(c.streams.audio))
    try:
        for f in c.decode(s):
            if first is None:
                first = f.time if f.time is not None else 0.0
            f.pts = None
            A += [g.to_ndarray() for g in hi.resample(f)]
            B += [g.to_ndarray() for g in lo.resample(f)]
            if f.time is not None and f.time - t0 > start + dur + 1:
                break
    except av.error.FFmpegError as e:
        log(f"音の途中で読めなくなりました ({e})。そこまでで測ります。")
    if not A:
        return None
    A += [g.to_ndarray() for g in hi.resample(None)]
    B += [g.to_ndarray() for g in lo.resample(None)]

    def fit(x, sr):
        x = np.concatenate(x, axis=1).astype(np.float32)
        lead = int(round((first - t0 - start) * sr))
        x = np.pad(x, ((0, 0), (lead, 0))) if lead > 0 else x[:, -lead:]
        n = int(round(dur * sr))
        return x[:, :n] if x.shape[1] >= n else np.pad(x, ((0, 0), (0, n - x.shape[1])))

    info["begin"], info["end"] = r(max(0.0, first - t0 - start)), r(min(dur, first - t0 + sum(a.shape[1] for a in A) / SR - start))
    return fit(A, SR), fit(B, LOW)[0], info


# ---------------------------------------------------------------- loudness (ITU-R BS.1770-4 / EBU R128)
def _k_weight(n):
    """Frequency response of the K filter for a block of n samples at 48 kHz."""
    z = np.exp(-2j * np.pi * np.arange(n // 2 + 1) / n)
    b1, a1 = (1.53512485958697, -2.69169618940638, 1.19839281085285), (1.0, -1.69065929318241, 0.73248077421585)
    b2, a2 = (1.0, -2.0, 1.0), (1.0, -1.99004745483398, 0.99007225036621)
    P = lambda c: c[0] + c[1] * z + c[2] * z * z
    return P(b1) / P(a1) * P(b2) / P(a2)


def loudness(x):
    """Mean square of the K-weighted sound per 0.1 s, and the true peak in dBTP."""
    n, pad = 1 << 19, 1 << 14
    H = _k_weight(n)
    step = n - pad
    hop = SR // 10
    N = x.shape[1]
    y = np.zeros((x.shape[0], N), np.float32)
    for i in range(0, N, step):
        seg = x[:, max(0, i - pad) : i + step]
        z = np.fft.irfft(np.fft.rfft(seg, n) * H, n)
        cut = i - max(0, i - pad)
        m = min(step, N - i)
        y[:, i : i + m] = z[:, cut : cut + m]
    q = N // hop
    ms = (y[:, : q * hop].reshape(x.shape[0], q, hop).astype(np.float64) ** 2).mean(2).sum(0) if q else np.zeros(0)
    # true peak: four times oversampled around the loudest places
    top = float(np.abs(x).max()) if N else 0.0
    tp = top
    if top > 0:
        for c in x:
            hot = np.unique(np.flatnonzero(np.abs(c) > 0.7 * top) // 2048)
            if len(hot) > 600:
                hot = hot[np.argsort([-np.abs(c[h * 2048 : h * 2048 + 2048]).max() for h in hot])[:600]]
            for h in hot:
                s = c[max(0, h * 2048 - 256) : h * 2048 + 2304]
                F = np.fft.rfft(s * 1.0)
                up = np.fft.irfft(np.pad(F, (0, 2 * len(s) + 1 - len(F))), 4 * len(s)) * 4
                tp = max(tp, float(np.abs(up[512:-512]).max()) if len(up) > 1100 else 0)
    return ms, (20 * np.log10(tp) if tp > 0 else None)


def lufs(ms):
    return -0.691 + 10 * np.log10(np.maximum(ms, 1e-12))


def _run(ms, k):
    """Mean over k steps of 0.1 s."""
    c = np.r_[0, np.cumsum(ms)]
    return (c[k:] - c[:-k]) / k if len(ms) >= k else np.array([ms.mean()]) if len(ms) else np.zeros(0)


def integrated(ms):
    b = _run(ms, 4)
    b = b[lufs(b) > -70]
    if not len(b):
        return None
    b = b[lufs(b) > lufs(b.mean()) - 10]
    return float(lufs(b.mean())) if len(b) else None


def loudness_range(ms):
    b = _run(ms, 30)
    b = b[lufs(b) > -70]
    if len(b) < 20:
        return None
    b = lufs(b[lufs(b) > lufs(b.mean()) - 20])
    return float(np.percentile(b, 95) - np.percentile(b, 10)) if len(b) else None


def silences(ms, whole, least=3):
    """Stretches of at least 0.3 s that are quieter than -50 LUFS or 30 LU below the whole piece."""
    if whole is None:
        return []
    q = lufs(ms) < max(-50.0, whole - 30)
    return [(a / 10, b / 10) for a, b in segments(q) if b - a >= least]


# ---------------------------------------------------------------- spectrum, hits, tempo, voice
def spectrum(m):
    """Energy in 40 bands (100 Hz - 7.6 kHz, even on the ear's scale) every 10 ms."""
    W = 512
    win = np.hanning(W).astype(np.float32)
    f = np.fft.rfftfreq(W, 1 / LOW)
    mel = lambda h: 2595 * np.log10(1 + h / 700)
    e = np.interp(np.linspace(mel(60), mel(7600), 42), mel(np.linspace(0, 8000, 4001)), np.linspace(0, 8000, 4001))
    F = np.array([np.clip(np.minimum((f - e[i]) / (e[i + 1] - e[i]), (e[i + 2] - f) / (e[i + 2] - e[i + 1])), 0, None) for i in range(40)], np.float32)
    x = np.pad(m, (W // 2, W))
    n = max(1, len(m) // HOP)
    B = np.zeros((n, 40), np.float32)
    for i in range(0, n, 4000):
        k = np.arange(i, min(n, i + 4000))
        S = np.abs(np.fft.rfft(x[k[:, None] * HOP + np.arange(W)] * win, axis=1)) ** 2
        B[k] = S @ F.T
    return B


def hits(B):
    """Sudden rises of the spectrum (drums, knocks, cuts in the music, syllables): times in seconds, strengths 0-1, and the curve itself."""
    L = np.log10(B + 1e-7 + 1e-4 * np.percentile(B, 95))
    d = np.maximum(L[3:] - L[:-3], 0).mean(1)
    d = np.r_[np.zeros(3), d]
    if len(d) < 20 or d.max() <= 0:
        return np.zeros(0), np.zeros(0), d
    k = 50
    base = np.convolve(np.pad(d, k, mode="edge"), np.ones(2 * k + 1) / (2 * k + 1), "valid")
    e = d - base
    top = np.percentile(d, 99.5)
    pk = [i for i in range(2, len(d) - 2) if d[i] == d[max(0, i - 5) : i + 6].max() and e[i] > 0.14 * top and d[i] > 0.02]
    out = []
    for i in pk:
        if out and i - out[-1] < 7:
            if d[i] > d[out[-1]]:
                out[-1] = i
        else:
            out.append(i)
    out = np.array(out, int)
    return out * HOP / LOW, np.clip(d[out] / max(top, 1e-9), 0, 1) if len(out) else np.zeros(0), d


def tempo(d):
    """Most likely beat from the repetition of the hits.  -> (bpm, clearness 0-1, alternatives)"""
    if len(d) < 600:
        return None
    x = d - np.convolve(np.pad(d, 100, mode="edge"), np.ones(201) / 201, "valid")
    n = 1 << int(np.ceil(np.log2(2 * len(x))))
    ac = np.fft.irfft(np.abs(np.fft.rfft(x, n)) ** 2, n)[: len(x)]
    ac /= max(ac[0], 1e-12)
    bpm = np.arange(60, 200.1, 0.25)

    def at(t):
        return np.interp(t, np.arange(len(ac)), ac)

    lag = 6000 / bpm
    sc = (at(lag) + at(2 * lag) + at(3 * lag) + at(4 * lag)) / 4 * np.exp(-0.5 * (np.log2(bpm / 118) / 0.9) ** 2)
    i = int(sc.argmax())
    clear = float(np.clip((at(lag[i]) + at(2 * lag[i]) + at(4 * lag[i])) / 3 / 0.35, 0, 1))
    return float(bpm[i]), clear, [round(float(bpm[i]) * q, 1) for q in (0.5, 2) if 40 <= bpm[i] * q <= 240]


def voice(m):
    """Stretches with a speaking voice, found by the free offline model Silero VAD (MIT licence).  -> True/False every 10 ms, or None when the model is not installed.
    An estimate: singing can pass for speech, and very short pauses are bridged."""
    try:
        import importlib.util

        import onnxruntime as ort

        spec = importlib.util.find_spec("silero_vad")
        f = Path(spec.submodule_search_locations[0]) / "data" / "silero_vad.onnx"
        o = ort.SessionOptions()
        o.intra_op_num_threads = o.inter_op_num_threads = 1
        o.log_severity_level = 3
        net = ort.InferenceSession(str(f), o, providers=["CPUExecutionProvider"])
        x = np.pad(m, (0, (-len(m)) % 512)).astype(np.float32)
        st, ctx, p = np.zeros((2, 1, 128), np.float32), np.zeros(64, np.float32), []
        for i in range(0, len(x), 512):
            c = x[i : i + 512]
            y, st = net.run(None, {"input": np.r_[ctx, c][None], "state": st, "sr": np.array(LOW, np.int64)})
            p.append(float(y[0, 0]))
            ctx = c[-64:]
    except Exception as e:  # missing package, other model version
        log(f"声の区間は測れませんでした（Silero VAD が使えません: {type(e).__name__}）")
        return None
    n = len(m) // HOP
    q = np.interp(np.arange(n) * 0.01, (np.arange(len(p)) + 0.5) * 0.032, p)
    on = np.zeros(n, bool)
    for a, b in segments(q > 0.35):  # starts at 0.5, ends below 0.35
        on[a:b] = q[a:b].max() > 0.5
    return _tidy(on, 15, 20)


def _tidy(on, gap, least):
    on = on.copy()
    seg = segments(on)
    for (a, b), (c, d) in zip(seg, seg[1:]):
        if c - b <= gap:
            on[b:c] = True
    for a, b in segments(on):
        if b - a < least:
            on[a:b] = False
    return on


def segments(on):
    e = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
    return list(zip(e[::2], e[1::2]))
