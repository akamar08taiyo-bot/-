#!/usr/bin/env python3
"""声が背景（BGM＋効果音）にうもれていないかを数値で調べる。

    python3 tools/qa_audio.py short01

台本の1行ごとに「声の大きさ − 背景の大きさ」(dB) を出す。大きいほど聞き取りやすい。
  全体     … そのままの音で比べた差（行の平均）
  声の帯域 … 300〜3400Hz（言葉の聞き取りに効く帯域）だけで比べた差（行の平均）
  最小     … その行の中で、いちばん差が小さい文節（声の帯域）

合格の目安（どちらも満たすこと）
  全体   20dB 以上 … WCAG 2.2 達成基準 1.4.7（レベルAAA）「背景音は話し声より 20dB 以上小さい」
  最小   15dB 以上 … 文節ごとに見ても、声の帯域で背景より十分大きい

耳で聞く確認の代わりにはならない（抑揚・不自然さ・好みは分からない）。
合格しなかったら、台本の "mix" の duckDb を下げて作り直す（tools/build_audio.py の説明を参照）。
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfiltfilt

ROOT = Path(__file__).resolve().parent.parent
LINE_DB = 20.0
PHRASE_DB = 15.0


def rms_db(x: np.ndarray) -> float:
    if x.size == 0:
        return -120.0
    return 10 * np.log10(float(np.mean(x.astype(np.float64) ** 2)) + 1e-12)


def band(x: np.ndarray, sr: int) -> np.ndarray:
    sos = butter(4, [300, 3400], btype="bandpass", fs=sr, output="sos")
    return sosfiltfilt(sos, x, axis=0)


def main(short_id: str) -> int:
    stems = ROOT / "out" / short_id / "stems"
    tl = json.loads((ROOT / "src" / "shorts" / short_id / "timeline.json").read_text())
    voice, sr = sf.read(stems / "voice.flac", always_2d=True)
    bgm, _ = sf.read(stems / "bgm.flac", always_2d=True)
    sfx, _ = sf.read(stems / "sfx.flac", always_2d=True)
    n = min(len(voice), len(bgm), len(sfx))
    voice, back = voice[:n], bgm[:n] + sfx[:n]
    voice_b, back_b = band(voice, sr), band(back, sr)

    # 3つの素材を足すと完成音声とほぼ同じか（ずれが大きいと、この検査は当てにならない）
    mix_path = ROOT / "public" / "audio" / short_id / "mix.wav"
    if mix_path.exists():
        mix, _ = sf.read(mix_path, always_2d=True)
        m = min(n, len(mix))
        resid = rms_db(mix[:m] - (voice[:m] + back[:m])) - rms_db(mix[:m])
        print(f"素材の合計と完成音声のずれ: {resid:.1f} dB（音のピークを抑えた分。-20dB 前後なら問題なし）\n")

    print(f"{'行':<8}{'秒':>6}  {'全体':>6}  {'声の帯域':>6}  {'最小':>6}  判定   いちばん差が小さい文節")
    fails, lows = [], []
    for lid, ln in tl["lines"].items():
        s, e = int(ln["start"] * sr), int(ln["end"] * sr)
        full = rms_db(voice[s:e]) - rms_db(back[s:e])
        sb = rms_db(voice_b[s:e]) - rms_db(back_b[s:e])
        lo, lo_kana = sb, ""
        for ph in ln.get("phrases", []):
            a, b = int(ph["start"] * sr), int(ph["end"] * sr)
            if b - a < int(0.08 * sr):
                continue
            d = rms_db(voice_b[a:b]) - rms_db(back_b[a:b])
            if d < lo:
                lo, lo_kana = d, ph["kana"]
        ok = full >= LINE_DB and lo >= PHRASE_DB
        if not ok:
            fails.append(lid)
        lows.append((lo, lid, lo_kana))
        print(f"{lid:<8}{ln['start']:>6.2f}  {full:>6.1f}  {sb:>8.1f}  {lo:>6.1f}  {'○' if ok else '×'}    {lo_kana}")

    lo, lid, kana = min(lows)
    print(f"\nいちばん差が小さい文節: {lid}「{kana}」 {lo:.1f} dB")
    print(f"合格: {len(tl['lines']) - len(fails)} / {len(tl['lines'])} 行" + (f"　不合格: {' '.join(fails)}" if fails else ""))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "short01"))
