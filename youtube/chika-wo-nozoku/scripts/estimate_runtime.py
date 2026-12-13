#!/usr/bin/env python3
"""台本（script.md）の全行を仮の声で読み上げて、章ごとの尺を見積もる。

台本の中の **［語り］** と **［モグ］** の行だけを読み、それぞれの長さを実際に計る。
行と行のあいだの間、章の変わり目、題字の長さは、冒頭の実績に合わせた固定値を足す。

使い方:
  python3 scripts/estimate_runtime.py episodes/ep001-gaikaku/script.md
  python3 scripts/estimate_runtime.py episodes/ep001-gaikaku/script.md --srt out/ep001-draft.srt

--srt を付けると、全行の仮の字幕（開始・終了の時刻つき）も書き出す。章の時刻の確認に使う。
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from tts import OPENJTALK_VOICES, SR, synth_openjtalk, trim_silence  # noqa: E402

GAP = 0.65  # 行と行のあいだ（冒頭の平均）
CHAPTER = 2.5  # 章の変わり目（章の札とカメラの移動）
TITLE = 4.0  # 題字
END = 8.0  # 終わりの画面

LINE = re.compile(r"^\*\*［(語り|モグ)］\*\*\s*(.+)$")
HEAD = re.compile(r"^## (.+)$")


def stamp(t: float) -> str:
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def main() -> int:
    args = sys.argv[1:]
    srt_path = None
    if "--srt" in args:
        i = args.index("--srt")
        srt_path = Path(args[i + 1])
        del args[i : i + 2]
    path = Path(args[0])
    chapters: list[tuple[str, list[tuple[str, str]]]] = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        h = HEAD.match(raw)
        if h:
            chapters.append((h.group(1), []))
            continue
        m = LINE.match(raw)
        if m and chapters:
            chapters[-1][1].append((m.group(1), m.group(2).strip()))
    chapters = [c for c in chapters if c[1]]

    total = 0.0
    chars = 0
    rows = []
    cues: list[tuple[float, float, str]] = []
    for i, (name, lines) in enumerate(chapters):
        speech = 0.0
        n = 0
        # 2 章め以降は、章の札とカメラの移動（CHAPTER 秒）のあとで話しはじめる
        t = total + (0.0 if i == 0 else CHAPTER)
        for who, text in lines:
            spoken = text.replace("「", "").replace("」", "")
            x = trim_silence(synth_openjtalk(spoken, "mole" if who == "モグ" else "narrator"))
            d = len(x) / SR
            cues.append((t + GAP, t + GAP + d, text))
            t += GAP + d
            speech += d
            n += len(re.sub(r"[、。？！「」\s]", "", text))
        dur = speech + GAP * len(lines) + (TITLE if i == 0 else CHAPTER)
        if i == len(chapters) - 1:
            dur += END
        rows.append((name, len(lines), n, speech, dur, total))
        total += dur
        chars += n

    def mmss(t: float) -> str:
        return f"{int(t // 60)}:{int(t % 60):02d}"

    print("| 章 | 行数 | 文字数 | 読み上げ | 章の長さ | 始まり |")
    print("|---|---|---|---|---|---|")
    for name, k, n, speech, dur, start in rows:
        print(f"| {name} | {k} | {n} | {speech:.0f}秒 | {dur:.0f}秒 | {mmss(start)} |")
    print(f"| **合計** | {sum(r[1] for r in rows)} | {chars} | {sum(r[3] for r in rows):.0f}秒 | **{mmss(total)}** | |")
    print()
    print(f"voices: {OPENJTALK_VOICES}")
    if srt_path:
        srt_path.parent.mkdir(parents=True, exist_ok=True)
        blocks = [f"{k + 1}\n{stamp(a)} --> {stamp(b)}\n{text}\n" for k, (a, b, text) in enumerate(cues)]
        srt_path.write_text("\n".join(blocks), encoding="utf-8")
        print(f"wrote {srt_path} ({len(cues)} cues)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
