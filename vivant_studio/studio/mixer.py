"""タイムライン → 独立トラック（BGM/セリフ/ナレーション/効果音/環境音）→ ダッキング → 合成.

設計方針
- 各トラックは独立にレンダリングし、ステム（単体ファイル）としても書き出す。
- ダッキングはセリフ区間から『決定的に』エンベロープを作る（サイドチェーンの誤反応を避ける）。
  セリフ開始の attack 秒前から下げ始め、終了後 release 秒かけて戻す。
- silences 区間は指定トラック以外を自然に絞る（意味深な突然の無音）。
- BGMの同時再生（二重再生）はクロスフェード区間以外を禁止し、検知したら例外。
- 最終段でラウドネスを目標値（既定 -14 LUFS / 真のピーク -1 dBTP）に合わせる。
"""
from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

import numpy as np

from . import ROOT, SR, audio_io, sfx

CTRL = 200  # エンベロープ制御レート(Hz)

DEFAULT_MIX = {
    "bgm_free_db": -3.0,     # セリフ無し場面のBGM（約70%）
    "bgm_duck_db": -14.0,    # セリフ中のBGM（約20%）
    "duck_attack": 0.45,
    "duck_release": 0.9,
    "dialogue_db": 0.0,      # セリフ 100%
    "narration_db": -0.5,    # ナレーション 90〜100%
    "heartbeat_db": -11.0,   # 心臓の鼓動 20〜30%
    "murmur_db": -16.0,      # ざわめき 10〜20%（映画館ショットでは個別に上げる）
    "silence_fade": 0.25,
    "target_lufs": -14.0,
    "true_peak_db": -1.0,
}


def _resolve(p: str | None) -> Path | None:
    if not p:
        return None
    q = Path(p)
    return q if q.is_absolute() else (ROOT / q)


def temp_score(dur: float, intensity=(0.3, 1.0), key_hz: float = 73.42) -> np.ndarray:
    """仮BGM（権利フリーの自作パッド）。本番では公式サウンドトラックに差し替える.

    ダッキングやテンポ感をプレビューで確認するためだけのもの。完成品には使わない。
    """
    n = int(dur * SR)
    t = np.arange(n) / SR
    prog = [(1, 1.2, 1.5), (0.89, 1.12, 1.335), (0.75, 0.89, 1.12), (0.84, 1.06, 1.26)]  # Dm Bb Gm A 近似
    seg = dur / len(prog)
    out = np.zeros(n)
    for i, chord in enumerate(prog):
        a, b = int(i * seg * SR), int((i + 1) * seg * SR)
        tt = t[a:b]
        for r in chord:
            for det in (-0.15, 0.0, 0.17):
                f = key_hz * 2 * r + det
                out[a:b] += (2 * ((f * tt) % 1) - 1) * 0.12  # のこぎり波
        out[a:b] += np.sin(2 * np.pi * key_hz * chord[0] * tt) * 0.5  # 低音
        xf = min(int(0.4 * SR), (b - a) // 4)
        out[a:a + xf] *= np.linspace(0, 1, xf)
        out[b - xf:b] *= np.linspace(1, 0, xf)
    X = np.fft.rfft(out)
    f = np.fft.rfftfreq(n, 1 / SR)
    out = np.fft.irfft(X / (1 + (f / 900) ** 2), n=n)  # 暗めに
    env = np.linspace(intensity[0], intensity[1], n) ** 1.5
    # 低音の脈動（緊張感）
    pulse = 1 + 0.15 * (np.sin(2 * np.pi * 1.6 * t) > 0.6)
    out = out * env * pulse
    st = sfx.reverb(np.stack([out, out], 1).astype(np.float32), rt60=2.2, wet=0.35)
    return st / (np.max(np.abs(st)) + 1e-9) * 0.7


def _place(bus: np.ndarray, clip: np.ndarray, start: float, gain_db: float = 0.0,
           fade_in: float = 0.0, fade_out: float = 0.0, max_dur: float | None = None):
    clip = clip.copy()
    if max_dur is not None:
        clip = clip[: int(max_dur * SR)]
    fi, fo = int(fade_in * SR), int(fade_out * SR)
    if fi:
        clip[:fi] *= np.linspace(0, 1, min(fi, len(clip)))[:, None]
    if fo:
        fo = min(fo, len(clip))
        clip[-fo:] *= np.linspace(1, 0, fo)[:, None]
    s = int(start * SR)
    e = min(len(bus), s + len(clip))
    if e > s:
        bus[s:e] += clip[: e - s] * audio_io.db_to_lin(gain_db)


def _ramp_envelope(target_db: np.ndarray, up_rate: float, down_rate: float) -> np.ndarray:
    """dB目標値を傾き制限で滑らかに追従（急激な音量変化を防止）."""
    out = np.empty_like(target_db)
    cur = target_db[0]
    for i, tgt in enumerate(target_db):
        if tgt > cur:
            cur = min(tgt, cur + up_rate / CTRL)
        else:
            cur = max(tgt, cur - down_rate / CTRL)
        out[i] = cur
    return out


def _to_samples(env_db: np.ndarray, n: int) -> np.ndarray:
    xp = np.arange(len(env_db)) / CTRL
    return (10 ** (np.interp(np.arange(n) / SR, xp, env_db) / 20)).astype(np.float32)


def check_bgm_overlap(bgm_items: list) -> list:
    """BGM二重再生の検出（フェード同士の重なり＝クロスフェードのみ許容）."""
    issues = []
    items = sorted(bgm_items, key=lambda x: x["start"])
    for a, b in zip(items, items[1:]):
        overlap = a["end"] - b["start"]
        allowed = min(a.get("fade_out", 0), b.get("fade_in", 0))
        if overlap > allowed + 1e-3:
            issues.append(f"BGM二重再生: {a['id']} と {b['id']} が {overlap:.2f}秒重複（許容 {allowed:.2f}秒）")
    return issues


def render_audio(tl: dict, outdir: Path, preview: bool = True) -> dict:
    mix = {**DEFAULT_MIX, **tl.get("mix", {})}
    dur = float(tl["meta"]["duration"])
    n = int(dur * SR)
    buses = {k: np.zeros((n, 2), np.float32) for k in ("bgm", "dialogue", "narration", "sfx", "ambience")}
    A = tl["audio"]
    notes = []

    over = check_bgm_overlap(A.get("bgm", []))
    if over:
        raise ValueError("; ".join(over))

    # --- BGM ---
    for it in A.get("bgm", []):
        length = it["end"] - it["start"]
        f = _resolve(it.get("file"))
        if f and f.exists():
            clip = audio_io.load(f)[int(it.get("offset", 0) * SR):]
        elif preview:
            clip = temp_score(length, tuple(it.get("temp_intensity", (0.3, 1.0))))
            notes.append(f"{it['id']}: 仮BGM（公式音源『{it.get('track', '未選定')}』に差し替え要）")
        else:
            raise FileNotFoundError(f"BGM未配置: {it['id']} {it.get('file')}")
        _place(buses["bgm"], clip, it["start"], it.get("gain_db", 0), it.get("fade_in", 1.0),
               it.get("fade_out", 1.5), max_dur=length)

    # --- セリフ / ナレーション ---
    speech_spans = []
    for kind in ("dialogue", "narration"):
        for it in A.get(kind, []):
            f = _resolve(it.get("file"))
            if f and f.exists():
                clip = audio_io.load(f)
                d = len(clip) / SR
                _place(buses[kind], clip, it["start"],
                       it.get("gain_db", mix["dialogue_db" if kind == "dialogue" else "narration_db"]))
            else:
                d = float(it.get("dur", 2.0))
                if not preview:
                    raise FileNotFoundError(f"セリフ未配置: {it['id']}")
                notes.append(f"{it['id']}: セリフ枠（{it.get('speaker', '?')}／{it.get('search_hint', '')}）未配置")
            speech_spans.append((it["start"], it["start"] + d))

    # --- 効果音・環境音（ローカル合成 or ファイル） ---
    for kind in ("sfx", "ambience"):
        for it in A.get(kind, []):
            f = _resolve(it.get("file"))
            if f and f.exists():
                clip = audio_io.load(f)
            else:
                clip = sfx.synth(it["synth"], it["dur"], **it.get("params", {}))
            _place(buses[kind], clip, it["start"], it.get("gain_db", 0), it.get("fade_in", 0.05),
                   it.get("fade_out", 0.3), max_dur=it.get("dur"))

    # --- ダッキング（BGMのみ） ---
    m = int(dur * CTRL) + 1
    tgt = np.full(m, 0.0)  # bgm_free を基準0dBとし、各BGMの gain_db で絶対値を決める
    duck = mix["bgm_duck_db"] - mix["bgm_free_db"]
    for s, e in speech_spans:
        a = max(0, int((s - mix["duck_attack"]) * CTRL))
        b = min(m, int((e + 0.15) * CTRL))
        tgt[a:b] = np.minimum(tgt[a:b], duck)
    # 下げ: attack 秒で duck 量に到達 / 戻し: release 秒
    env = _ramp_envelope(tgt, up_rate=abs(duck) / mix["duck_release"], down_rate=abs(duck) / mix["duck_attack"])
    buses["bgm"] *= _to_samples(env + mix["bgm_free_db"], n)[:, None]

    # --- 無音演出 ---
    for si in tl.get("silences", []):
        keep = set(si.get("keep", []))
        sm = np.full(m, 0.0)
        a, b = int(si["start"] * CTRL), min(m, int(si["end"] * CTRL))
        sm[a:b] = -80.0
        rate = 80.0 / max(si.get("fade", mix["silence_fade"]), 0.01)
        g = _to_samples(_ramp_envelope(sm, rate, rate), n)[:, None]
        for k in buses:
            if k not in keep:
                buses[k] *= g

    # --- 合成・ラウドネス ---
    full = sum(buses.values())
    outdir.mkdir(parents=True, exist_ok=True)
    stems = {}
    for k, v in buses.items():
        p = outdir / f"stem_{k}.wav"
        audio_io.save(p, v)
        stems[k] = str(p)
    raw = outdir / "mix_raw.wav"
    audio_io.save(raw, full)
    final = outdir / "mix_final.wav"
    loudness = normalize(raw, final, mix["target_lufs"], mix["true_peak_db"])
    return {"stems": stems, "mix": str(final), "loudness": loudness, "notes": notes,
            "speech_spans": speech_spans}


def measure(path: Path) -> dict:
    """ffmpeg ebur128 で統合ラウドネス・LRA・真のピークを測定."""
    r = subprocess.run(["ffmpeg", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    summ = r[r.rfind("Summary:"):]
    get = lambda pat: float(re.search(pat, summ).group(1))  # noqa: E731
    return {"I_LUFS": get(r"I:\s+(-?[\d.]+) LUFS"), "LRA": get(r"LRA:\s+(-?[\d.]+) LU"),
            "true_peak_dBFS": get(r"Peak:\s+(-?[\d.]+) dBFS")}


def normalize(src: Path, dst: Path, target_lufs: float, tp: float) -> dict:
    """2パス loudnorm（線形モード）で目標ラウドネスへ。音割れ防止に真のピークを制限."""
    first = subprocess.run(["ffmpeg", "-i", str(src), "-af",
                            f"loudnorm=I={target_lufs}:TP={tp}:LRA=11:print_format=json",
                            "-f", "null", "-"], capture_output=True, text=True).stderr
    st = json.loads(first[first.rfind("{"):first.rfind("}") + 1])
    af = (f"loudnorm=I={target_lufs}:TP={tp}:LRA=11:measured_I={st['input_i']}:measured_TP={st['input_tp']}"
          f":measured_LRA={st['input_lra']}:measured_thresh={st['input_thresh']}:offset={st['target_offset']}"
          ":linear=true")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-af", af, "-ar", str(SR),
                    "-c:a", "pcm_s24le", str(dst)], check=True)
    return measure(dst)
