#!/usr/bin/env python3
"""書き出したエピソードの MP4 を検査する（形式・全コマのデコード・黒/静止・音量・聞き取り・字幕）。

    python3 tools/qa_ep.py ep01                 # 全プログラム
    python3 tools/qa_ep.py ep01 wide short1     # 指定したものだけ
    VOSK_MODEL=/path/to/model python3 tools/qa_ep.py ep01   # 完成した音を機械で文字起こしして、台本と比べる

結果は out/<ep>/qa.json にも書く（QA結果.md のもと）。
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent


def run(cmd: list[str]) -> tuple[str, str]:
    p = subprocess.run(cmd, capture_output=True, text=True)
    return p.stdout, p.stderr


def probe(mp4: Path) -> dict:
    out, _ = run(["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(mp4)])
    j = json.loads(out)
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    a = next(s for s in j["streams"] if s["codec_type"] == "audio")
    head = mp4.read_bytes()[:4096]
    return {
        "size": f"{v['width']}×{v['height']}",
        "vcodec": f"{v['codec_name']} ({v.get('profile')}, level {int(v.get('level', 0)) / 10:.1f})",
        "fps": v["r_frame_rate"],
        "frames": int(v["nb_frames"]),
        "pix": f"{v['pix_fmt']} / {v.get('color_range')} / {v.get('color_space')}",
        "duration": float(j["format"]["duration"]),
        "acodec": f"{a['codec_name']} ({a.get('profile')}), {a['sample_rate']}Hz, {a['channels']}ch, {int(a.get('bit_rate', 0)) // 1000}kbps",
        "mb": mp4.stat().st_size / 1e6,
        "faststart": b"moov" in head,
    }


def decode_all(mp4: Path) -> dict:
    """最初から最後まで読む。エラーの数・読めたコマ数・黒い画面・止まった画面を返す。"""
    _, err = run(
        ["ffmpeg", "-v", "info", "-nostats", "-i", str(mp4), "-vf", "blackdetect=d=0.2:pix_th=0.06,freezedetect=n=0.002:d=2.5", "-an", "-f", "null", "-"]
    )
    frames = re.findall(r"frame=\s*(\d+)", err)
    errors = [ln for ln in err.splitlines() if re.search(r"\b(error|corrupt|invalid|missing)\b", ln, re.I)]
    black = re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", err)
    fs = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", err)]
    fe = [float(x) for x in re.findall(r"freeze_end: ([\d.]+)", err)]
    freezes = [(s, fe[i] if i < len(fe) else None) for i, s in enumerate(fs)]
    return {"errors": len(errors), "frames": int(frames[-1]) if frames else 0, "black": black, "freeze": freezes}


def audio_of(mp4: Path, wav: Path) -> np.ndarray:
    run(["ffmpeg", "-v", "error", "-y", "-i", str(mp4), "-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", str(wav)])
    x, _ = sf.read(wav, dtype="float64")
    return x


def loudness(mp4: Path) -> dict:
    _, err = run(["ffmpeg", "-nostats", "-i", str(mp4), "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"])
    tail = err[err.rfind("Summary:") :]
    g = lambda pat: float(re.search(pat, tail).group(1))  # noqa: E731
    return {"lufs": g(r"I:\s*(-?[\d.]+) LUFS"), "lra": g(r"LRA:\s*(-?[\d.]+) LU"), "tp": g(r"Peak:\s*(-?[\d.]+) dBFS")}


def is_call(lid: str) -> bool:
    """タイプ名（英字4文字）を呼ぶ行。第1話は C_、第2話は K_ / K2_"""
    return lid.startswith(("C_", "K_", "K2_"))


def band(x: np.ndarray, sr: int) -> np.ndarray:
    sos = signal.butter(4, [300, 3400], "bandpass", fs=sr, output="sos")
    return signal.sosfilt(sos, x)


def main(ep: str, progs: list[str]) -> int:
    ep_dir = ROOT / "src" / "episodes" / ep
    sc = json.loads((ep_dir / "script.json").read_text())
    out_dir = ROOT / "out" / ep
    asr = None
    if os.environ.get("VOSK_MODEL"):
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from qa_voice import Asr, lev, norm_kana

        asr = Asr(os.environ["VOSK_MODEL"])
    report: dict[str, dict] = {}
    bad = 0
    for prog in progs or list(sc["programs"]):
        mp4 = out_dir / f"{prog}.mp4"
        tl = json.loads((ep_dir / f"timeline.{prog}.json").read_text())
        r: dict = {"file": str(mp4.relative_to(ROOT))}
        r["probe"] = probe(mp4)
        r["decode"] = decode_all(mp4)
        r["loud"] = loudness(mp4)
        x = audio_of(mp4, out_dir / prog / "_mix_from_mp4.wav")
        sr = 48000
        mono = x.mean(axis=1)
        # つぶれた波形・無音
        r["clip"] = int((np.abs(x) >= 0.999).sum())
        fr = int(sr * 0.05)
        n = len(mono) // fr
        e = np.sqrt(np.mean(mono[: n * fr].reshape(n, fr) ** 2, axis=1))
        quiet = e < 10 ** (-60 / 20)
        runs, cur = [], 0
        for i, q in enumerate(quiet):
            cur = cur + 1 if q else 0
            if cur and (i + 1 == len(quiet) or not quiet[i + 1]) and cur * 0.05 >= 0.6:
                runs.append((round((i + 1 - cur) * 0.05, 2), round(cur * 0.05, 2)))
        r["silence"] = runs
        # 完成ファイルの音が、ミックスした音と同じか（AAC の符号化ぶんの差だけか）
        src, _ = sf.read(ROOT / "public" / "audio" / ep / f"{prog}.wav", dtype="float64")
        m = min(len(src), len(x))
        a, b = src[:m].mean(axis=1), mono[:m]
        lag = int(np.argmax(signal.correlate(b[: sr * 20], a[: sr * 20], mode="full")) - (sr * 20 - 1))
        if lag > 0:
            a, b = a[: m - lag], b[lag:m]
        elif lag < 0:
            a, b = a[-lag:m], b[: m + lag]
        r["mix_diff_db"] = round(float(20 * np.log10(np.sqrt(np.mean((a - b) ** 2)) / (np.sqrt(np.mean(a**2)) + 1e-12) + 1e-12)), 1)
        r["mix_lag_ms"] = round(lag / sr * 1000, 1)
        # 声と BGM・効果音の差（声の帯域 300〜3400Hz、行ごと）
        v, _ = sf.read(out_dir / prog / "stems" / "voice.flac", dtype="float64")
        bg = sf.read(out_dir / prog / "stems" / "bgm.flac", dtype="float64")[0] + sf.read(out_dir / prog / "stems" / "sfx.flac", dtype="float64")[0]
        vb, bb = band(v.mean(axis=1), sr), band(bg.mean(axis=1), sr)
        snr = {}
        for lid, ln in tl["lines"].items():
            i0, i1 = int(ln["start"] * sr), int(ln["end"] * sr)
            sv = np.sqrt(np.mean(vb[i0:i1] ** 2))
            sb = np.sqrt(np.mean(bb[i0:i1] ** 2)) + 1e-9
            snr[lid] = float(20 * np.log10(sv / sb))
        r["snr_min"] = round(min(snr.values()), 1)
        r["snr_med"] = round(float(np.median(list(snr.values()))), 1)
        r["snr_worst"] = min(snr, key=snr.get)
        # 完成した音を機械で聞き取る（BGM・効果音こみ）
        if asr:
            rows = []
            for lid, ln in tl["lines"].items():
                if is_call(lid):
                    continue  # タイプ名の呼びかけ（英字）は別に確かめる
                meta = json.loads((ROOT / "public" / "voice" / ep / f"{lid}.json").read_text())
                i0, i1 = max(0, int((ln["start"] - 0.05) * sr)), int((ln["end"] + 0.12) * sr)
                txt, kana = asr.hear(mono[i0:i1], sr)
                want, got = norm_kana(meta["said"]), norm_kana(kana)
                rows.append((lid, max(0.0, 1 - lev(want, got) / max(1, len(want))), txt))
            mt = np.array([m_ for _, m_, _ in rows])
            r["asr"] = {
                "lines": len(rows),
                "mean": round(float(mt.mean()), 3),
                "perfect": int((mt > 0.999).sum()),
                "low": [(lid, round(m_, 2), txt, "".join(sc["lines"][lid]["disp"])) for lid, m_, txt in rows if m_ < 0.8],
            }
            calls = []
            for lid, ln in tl["lines"].items():
                if not is_call(lid):
                    continue
                i0, i1 = max(0, int((ln["start"] - 0.05) * sr)), int((ln["end"] + 0.12) * sr)
                txt, _ = asr.hear(mono[i0:i1], sr)
                got = "".join(chr(ord(c) - 0xFEE0) if "Ａ" <= c <= "ｚ" else c for c in txt).upper()
                calls.append((lid.split("_", 1)[1], got))
            r["calls"] = {"total": len(calls), "exact": sum(1 for t, g in calls if t == g), "diff": [(t, g) for t, g in calls if t != g]}
        # 字幕（SRT）
        srt = (out_dir / prog / "captions.srt").read_text(encoding="utf-8").strip().split("\n\n")
        cues = []
        for blk in srt:
            ls = blk.split("\n")
            a_, b_ = ls[1].split(" --> ")
            sec = lambda s: int(s[:2]) * 3600 + int(s[3:5]) * 60 + int(s[6:8]) + int(s[9:]) / 1000  # noqa: E731
            cues.append((sec(a_), sec(b_), "\n".join(ls[2:])))
        starts = sorted(ln["start"] for ln in tl["lines"].values())
        r["srt"] = {
            "cues": len(cues),
            "overlap": sum(1 for i in range(len(cues) - 1) if cues[i][1] > cues[i + 1][0] + 1e-6),
            "short": sum(1 for a_, b_, _ in cues if b_ - a_ < 0.7),
            "max_chars": max(len(c[2].replace("\n", "")) for c in cues),
            "max_cps": round(max(len(c[2]) / (c[1] - c[0]) for c in cues), 1),
            "sync_ms": round(max(min(abs(c[0] - s) for s in starts) for c in cues) * 1000),
            "end": round(cues[-1][1], 2),
        }
        report[prog] = r
        p, d, lo = r["probe"], r["decode"], r["loud"]
        ok = d["errors"] == 0 and d["frames"] == tl["durationInFrames"] == p["frames"] and not d["black"] and r["clip"] == 0 and lo["tp"] <= -1.0 and abs(lo["lufs"] + 14) <= 0.5
        bad += 0 if ok else 1
        print(f"\n■ {prog}  {'OK' if ok else '要確認'}")
        print(f"  形式   {p['size']} / {p['vcodec']} / {p['fps']}fps / {p['frames']}コマ / {p['duration']:.2f}秒 / {p['pix']}")
        print(f"         {p['acodec']} / {p['mb']:.1f}MB / 先頭に再生情報 {'あり' if p['faststart'] else 'なし'}")
        print(f"  デコード エラー {d['errors']} / 読めたコマ {d['frames']}（設計 {tl['durationInFrames']}） / 黒 {d['black']} / 静止 {d['freeze']}")
        print(f"  音     {lo['lufs']} LUFS / 幅 {lo['lra']} LU / トゥルーピーク {lo['tp']} dBFS / つぶれ {r['clip']} / 無音(0.6秒〜) {r['silence']}")
        print(f"         元のミックスとの差 {r['mix_diff_db']} dB（ずれ {r['mix_lag_ms']}ms） / 声−(BGM+効果音) 中央 {r['snr_med']} dB・最小 {r['snr_min']} dB（{r['snr_worst']}）")
        if asr:
            a_ = r["asr"]
            print(f"  聞き取り 平均 {a_['mean']:.2f} / 完全一致 {a_['perfect']}/{a_['lines']} 行 / 0.8未満 {len(a_['low'])} 行")
            for lid, m_, txt, want in a_["low"]:
                print(f"         {lid} {m_:.2f} 台本「{want}」← 聞こえ「{txt}」")
            print(f"         タイプ名の呼びかけ {r['calls']['exact']}/{r['calls']['total']} 一致  ちがい {r['calls']['diff']}")
        s_ = r["srt"]
        print(f"  字幕   {s_['cues']}行 / 重なり {s_['overlap']} / 0.7秒未満 {s_['short']} / 最長 {s_['max_chars']}字 / 最速 {s_['max_cps']}字/秒 / 声とのずれ最大 {s_['sync_ms']}ms / 最後 {s_['end']}秒")
    (out_dir / "qa.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "ep01", sys.argv[2:]))
