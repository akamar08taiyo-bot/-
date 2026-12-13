#!/usr/bin/env python3
"""原稿（lines.json）から、1行ごとの音声ファイルと、尺・字幕の時刻の一覧（voice.json）を作る。

音声エンジンは差し替えできる作りにしてある。
  --engine openjtalk : オフラインで動く仮の声（Open JTalk + Mei）。鍵もネット接続も不要。
本番用の声（例: Gemini TTS など）を足すときは synth_* 関数を1つ追加し、ENGINES に登録する。

読み違えやすい語は、lines.json の "read" に「字幕の書き方 → 読み上げの書き方」を書いておく。

字幕と演出のきっかけの時刻は、音声の「息つぎ（無音）」の位置から割り出す。
息つぎの数が読点の数と合わないときは、文字数（拍の数）の比で割り振る。

使い方:
  python3 scripts/tts.py src/ep001/lines.json
"""
from __future__ import annotations

import argparse
import json
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48000
BAR = "｜"

# 仮の声の設定（話者ごと）。half_tone は声の高さ、speed は話す速さ。
OPENJTALK_VOICES = {
    "narrator": {"speed": 1.02, "half_tone": -1.0},
    "mole": {"speed": 1.12, "half_tone": 4.5},
}


def synth_openjtalk(text: str, speaker: str) -> np.ndarray:
    import pyopenjtalk

    conf = OPENJTALK_VOICES.get(speaker, OPENJTALK_VOICES["narrator"])
    wav, sr = pyopenjtalk.tts(text, speed=conf["speed"], half_tone=conf["half_tone"])
    assert sr == SR, f"unexpected sample rate {sr}"
    return np.asarray(wav, dtype=np.float64) / 32768.0


ENGINES = {"openjtalk": synth_openjtalk}


def mora_count(text: str) -> float:
    """読み上げたときの長さの目安（拍の数）。"""
    import pyopenjtalk

    return float(sum(w["mora_size"] for w in pyopenjtalk.run_frontend(text))) or 1.0


def trim_silence(x: np.ndarray, thresh: float = 0.004) -> np.ndarray:
    idx = np.where(np.abs(x) > thresh)[0]
    if len(idx) == 0:
        return x
    return x[idx[0] : idx[-1] + 1]


def find_pauses(x: np.ndarray, min_len: float = 0.11, thresh: float = 0.012) -> list[tuple[float, float]]:
    """音声の中の息つぎ（無音の区間）を、(始まり, 終わり) 秒の一覧で返す。"""
    hop = int(SR * 0.005)
    n = len(x) // hop
    rms = np.array([np.sqrt(np.mean(x[i * hop : (i + 1) * hop] ** 2)) for i in range(n)])
    quiet = rms < thresh
    out: list[tuple[float, float]] = []
    i = 0
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            a, b = i * hop / SR, j * hop / SR
            if b - a >= min_len and i > 0 and j < n:
                out.append((a, b))
            i = j
        else:
            i += 1
    return out


def segment_times(segs: list[str], x: np.ndarray, lead: float) -> tuple[list[tuple[float, float]], str]:
    """読点・句点で区切った各部分が、音声の何秒から何秒までかを返す。"""
    dur = len(x) / SR
    if len(segs) == 1:
        return [(lead, dur - lead)], "single"
    pauses = find_pauses(x)
    need = len(segs) - 1
    if len(pauses) > need:
        # 「っ」などの短い無音もまじるので、長いものから必要な数だけを息つぎとみなす
        pauses = sorted(sorted(pauses, key=lambda p: p[0] - p[1])[:need])
    if len(pauses) == need:
        times = []
        start = lead
        for a, b in pauses:
            times.append((start, a))
            start = b
        times.append((start, dur - lead))
        return times, "pause"
    # 息つぎの数が合わないときは、拍の数の比で割り振る（読点は 2.4 拍ぶんの間とみなす）
    w = [mora_count(s) + 2.4 for s in segs]
    w[-1] -= 2.4
    total = sum(w)
    times = []
    t = lead
    for wi in w:
        d = (dur - 2 * lead) * wi / total
        times.append((t, t + d))
        t += d
    return times, f"estimate({len(pauses)} pauses for {len(segs)} parts)"


def write_wav(path: Path, x: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = np.clip(x, -1.0, 1.0)
    pcm = (pcm * 32767.0).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def shown(text: str) -> str:
    """字幕として出す文（区切り記号と、文末の読点・句点を取る）。"""
    return text.replace(BAR, "").rstrip("、。")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("lines", type=Path, help="原稿の JSON（lines.json）")
    ap.add_argument("--engine", default="openjtalk", choices=sorted(ENGINES))
    ap.add_argument("--public", type=Path, default=Path("public"))
    args = ap.parse_args()

    doc = json.loads(args.lines.read_text(encoding="utf-8"))
    ep = doc["episode"]
    synth = ENGINES[args.engine]
    manifest = {"engine": args.engine, "sampleRate": SR, "lines": {}}

    # 読み上げのときだけ置きかえる書き方（数字の読み、読み違えやすい語）。字幕の文は変えない
    read: dict[str, str] = doc.get("read", {})

    lead = 0.04
    pad = np.zeros(int(SR * lead))
    for line in doc["lines"]:
        caps: list[str] = line["caps"]
        spoken = "".join(caps).replace(BAR, "")
        say = spoken
        for k, v in sorted(read.items(), key=lambda kv: -len(kv[0])):  # 長い書き方から先に置きかえる
            say = say.replace(k, v)
        x = trim_silence(synth(say, line["speaker"]))
        peak = float(np.max(np.abs(x))) or 1.0
        x = x / peak * 0.89  # 音量をそろえる（ピーク -1dB）
        x = np.concatenate([pad, x, pad])
        rel = f"{ep}/voice/{line['id']}.wav"
        write_wav(args.public / rel, x)
        dur = len(x) / SR

        # 細かい区切り（｜ ごと）と、字幕 1 枚ごとの時刻
        seg_texts: list[str] = []
        cap_ranges: list[tuple[int, int]] = []
        for cap in caps:
            parts = cap.split(BAR)
            cap_ranges.append((len(seg_texts), len(seg_texts) + len(parts) - 1))
            seg_texts.extend(parts)
        times, how = segment_times(seg_texts, x, lead)
        segs = [{"text": shown(t), "start": round(a, 3), "end": round(b, 3)} for t, (a, b) in zip(seg_texts, times)]
        cap_out = [
            {"text": shown(cap), "start": segs[i0]["start"], "end": segs[i1]["end"]}
            for cap, (i0, i1) in zip(caps, cap_ranges)
        ]
        manifest["lines"][line["id"]] = {
            "file": rel,
            "duration": round(dur, 3),
            "text": spoken,
            "segs": segs,
            "caps": cap_out,
        }
        print(f"{line['id']:>5} {dur:6.2f}s [{how}] {spoken}")
        for s in segs:
            print(f"        {s['start']:5.2f}-{s['end']:5.2f}  {s['text']}")

    total = sum(v["duration"] for v in manifest["lines"].values())
    manifest["totalSpeech"] = round(total, 3)
    out = args.lines.with_name("voice.json")
    out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"total speech {total:.1f}s -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
