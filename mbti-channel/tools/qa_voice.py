#!/usr/bin/env python3
"""声の演技を数字で確かめる（棒読みになっていないか／聞き取れるか）。

    python3 tools/qa_voice.py short01
    VOSK_MODEL=/path/to/vosk-model-ja python3 tools/qa_voice.py short01   # 文字起こしも行う

行ごとに測るもの
- 高さ   … 声の高さの中央値（Hz）
- 幅     … 高さの動く幅（半音。5〜95%）。小さいほど一本調子
- 速さ   … 1秒あたりの拍数。行ごとに差があるほど、緩急がある
- 大きさ … 声が出ている部分の音量（dB）
- 聞取   … 文字起こしの結果が、台本の読みとどれだけ合うか（1.00 が完全一致）

文字起こしは Vosk（無料・手元で動く）。機械は人より聞き間違えるので、
「1.00 でない＝人にも聞こえない」ではない。言い回しや速さを見直す目安として使う。
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent

VOWEL = {}
for row, v in (("アカサタナハマヤラワガザダバパァャ", "ア"), ("イキシチニヒミリギジヂビピィ", "イ"), ("ウクスツヌフムユルグズヅブプゥュヴ", "ウ"), ("エケセテネヘメレゲゼデベペェ", "エ"), ("オコソトノホモヨロヲゴゾドボポォョ", "オ")):
    for ch in row:
        VOWEL[ch] = v


def norm_kana(s: str) -> str:
    """読みを比べやすい形にそろえる（長音・助詞の書き方のちがいを吸収）。"""
    s = "".join(ch for ch in s if "ァ" <= ch <= "ヶ" or ch == "ー")
    s = s.replace("ヲ", "オ").replace("ヅ", "ズ").replace("ヂ", "ジ").replace("ハ", "ワ").replace("ヘ", "エ")
    out = []
    for ch in s:
        prev = out[-1] if out else ""
        pv = VOWEL.get(prev, "")
        if ch == "ー":
            ch = pv or ""
        elif ch == "ウ" and pv == "オ":
            ch = "オ"
        elif ch == "イ" and pv == "エ":
            ch = "エ"
        if ch == "ッ" and prev == "ッ":
            continue
        if ch:
            out.append(ch)
    return "".join(out)


def lev(a: str, b: str) -> int:
    dp = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        prev, dp[0] = dp[0], i
        for j, cb in enumerate(b, 1):
            prev, dp[j] = dp[j], min(dp[j] + 1, dp[j - 1] + 1, prev + (ca != cb))
    return dp[-1]


def f0_stats(x: np.ndarray, sr: int) -> dict:
    import pyworld as pw

    f0, _ = pw.harvest(x.astype(np.float64), sr, f0_floor=70, f0_ceil=750, frame_period=5.0)
    v = f0[f0 > 0]
    if len(v) < 10:
        return {"hz": 0.0, "range": 0.0, "sd": 0.0}
    st = 12 * np.log2(v / np.median(v))
    lo, hi = np.percentile(st, [5, 95])
    return {"hz": float(np.median(v)), "range": float(hi - lo), "sd": float(np.std(st))}


def active_db(x: np.ndarray, sr: int) -> float:
    fr = int(sr * 0.02)
    n = len(x) // fr
    e = np.sqrt(np.mean(x[: n * fr].reshape(n, fr) ** 2, axis=1))
    act = e[e > e.max() * 0.1]
    return float(20 * np.log10(np.sqrt(np.mean(act**2)) + 1e-9))


class Asr:
    def __init__(self, model_dir: str):
        import pykakasi
        import vosk

        vosk.SetLogLevel(-1)
        self.vosk = vosk
        self.model = vosk.Model(model_dir)
        self.kks = pykakasi.kakasi()

    def hear(self, x: np.ndarray, sr: int) -> tuple[str, str]:
        g = np.gcd(sr, 16000)
        y = signal.resample_poly(x, 16000 // g, sr // g)
        y = y / (np.abs(y).max() + 1e-9) * 0.7
        pcm = (y * 32767).astype("<i2").tobytes()
        rec = self.vosk.KaldiRecognizer(self.model, 16000)
        rec.AcceptWaveform(b"\0" * 6400 + pcm + b"\0" * 12800)
        words = json.loads(rec.FinalResult())["text"].split()
        # 読みは単語ごとに付ける（つなげてから付けると、別の単語に化けることがある）
        kana = "".join(i["kana"] for w in words for i in self.kks.convert(w))
        return "".join(words), kana


def measure(wav: Path, meta: dict, asr: Asr | None) -> dict:
    x, sr = sf.read(wav, dtype="float64", always_2d=True)
    x = x.mean(axis=1)
    r = f0_stats(x, sr)
    r["dur"] = len(x) / sr
    said = meta.get("said", "")
    moras = sum(1 for ch in said if "ァ" <= ch <= "ヶ" and ch not in "ャュョァィゥェォ")
    r["rate"] = moras / max(0.05, r["dur"] - 0.12)
    r["db"] = active_db(x, sr)
    if asr:
        txt, kana = asr.hear(x, sr)
        want = norm_kana(said)
        got = norm_kana(kana)
        r["heard"] = txt
        r["match"] = max(0.0, 1 - lev(want, got) / max(1, len(want)))
    return r


def main(short_id: str) -> int:
    d = ROOT / "public" / "voice" / short_id
    ep = ROOT / "src" / "episodes" / short_id / "script.json"
    if ep.exists():  # エピソード（行が辞書）の台本
        sc = json.loads(ep.read_text())
        sc["lines"] = [{"id": k, "scene": v["role"], **v} for k, v in sc["lines"].items()]
    else:
        sc = json.loads((ROOT / "src" / "shorts" / short_id / "script.json").read_text())
    asr = Asr(os.environ["VOSK_MODEL"]) if os.environ.get("VOSK_MODEL") else None
    rows = []
    print(f"{'行':7s} {'高さHz':>6s} {'幅(半音)':>7s} {'速さ':>5s} {'大きさ':>6s}  {'聞取':>4s}  内容")
    for line in sc["lines"]:
        wav, mp = d / f"{line['id']}.wav", d / f"{line['id']}.json"
        if not wav.exists():
            print(f"{line['id']:7s} （声のファイルなし）")
            continue
        r = measure(wav, json.loads(mp.read_text()), asr)
        r["id"], r["scene"] = line["id"], line.get("scene", "")
        rows.append(r)
        m = f"{r['match']:.2f}" if "match" in r else "  - "
        heard = f"  ← 「{r['heard']}」" if "match" in r and r["match"] < 0.999 else ""
        print(f"{r['id']:7s} {r['hz']:6.0f} {r['range']:7.1f} {r['rate']:5.1f} {r['db']:6.1f}  {m}  {line['text']}{heard}")
    if not rows:
        return 1
    rng = np.array([r["range"] for r in rows])
    rate = np.array([r["rate"] for r in rows])
    lvl = np.array([r["db"] for r in rows])
    print("\nまとめ")
    print(f"  高さの幅   中央値 {np.median(rng):.1f} 半音（最小 {rng.min():.1f}／最大 {rng.max():.1f}）")
    print(f"  速さの差   {rate.min():.1f}〜{rate.max():.1f} 拍/秒（ばらつき {np.std(rate):.2f}）")
    print(f"  大きさの差 {lvl.max() - lvl.min():.1f} dB")
    if asr:
        mt = np.array([r["match"] for r in rows])
        print(f"  聞き取り   平均 {mt.mean():.2f}／完全一致 {int((mt > 0.999).sum())}/{len(mt)} 行／0.8未満 {int((mt < 0.8).sum())} 行")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "short01"))
