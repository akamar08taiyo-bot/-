#!/usr/bin/env python3
"""絵づくりと動画づくりに要る物が、この機械にそろっているかを調べる(何も入れない・何も変えない)。

  python3 check_env.py            (Windows は python check_env.py)

自宅PCをつないだら、最初にこれを動かす。足りない物は、入れてよいかを依頼者に聞いてから入れる。
鍵やログインの中身は表示しない(ログインの種類が ChatGPT かどうかだけを見る)。
"""
import os
import shutil
import subprocess
import sys

import utf8io

utf8io.setup()

HERE = os.path.dirname(os.path.abspath(__file__))
CODEX = os.environ.get("CODEX_BIN") or shutil.which("codex") or ("codex.cmd" if os.name == "nt" else "codex")
rows = []


def add(name, ok, note="", need="絵・動画"):
    rows.append((name, ok, note, need))


def run(cmd, timeout=30, env=None):
    try:   # 出力は UTF-8 で読む(Windows の cp932 で化けたり止まったりしないように)
        p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=timeout, env=env, stdin=subprocess.DEVNULL)
        return p.returncode, (p.stdout or "") + (p.stderr or "")
    except Exception as e:  # 無い・動かない
        return -1, str(e)


v = sys.version_info
add("Python 3.8 以上", v >= (3, 8), f"{v.major}.{v.minor}.{v.micro}")

try:
    import PIL
    add("Pillow(画像)", True, PIL.__version__)
except Exception:
    add("Pillow(画像)", False, "pip install pillow")

try:
    import numpy
    add("numpy(切り抜き)", True, numpy.__version__)
except Exception:
    add("numpy(切り抜き)", False, "pip install numpy")

for tool in ("ffmpeg", "ffprobe"):
    path = shutil.which(tool)
    add(tool, bool(path), path or "見つからない", need="動画")

fonts = os.path.join(os.path.dirname(HERE), "assets", "fonts")
n = len([f for f in os.listdir(fonts) if f.lower().endswith((".ttf", ".otf"))]) if os.path.isdir(fonts) else 0
add("表示用フォント(5個)", n >= 5, f"{n}個" + ("" if n >= 5 else "。python fetch_fonts.py で取る(無料)。取れない分はOSの書体で代用"), need="動画")
try:                                             # 小さい字と、表示用フォントに無い字(﨑 など)に使う、OSの日本語ゴシック体
    sys.path.insert(0, HERE)
    import gfx
    jp = gfx.system_font("black")
    add("日本語のゴシック体(OS)", bool(jp), jp or "見つからない。環境変数 DASEN_FONT_BLACK に書体ファイルの場所を入れる", need="動画")
except Exception as e:
    add("日本語のゴシック体(OS)", False, f"調べられなかった({type(e).__name__})", need="動画")

path = shutil.which(CODEX) or shutil.which("codex")
if not path:
    add("Codex CLI", False, "見つからない", need="絵")
else:
    code, ver = run([path, "--version"])
    ver = (ver.strip().splitlines() or [""])[-1]
    add("Codex CLI", code == 0, f"{path}  {ver}(使い方を確かめたのは 0.175.0)", need="絵")
    noapi = {k: v for k, v in os.environ.items() if k not in ("OPENAI_API_KEY", "OPENAI_BASE_URL")}   # 道具と同じ条件で調べる
    code, out = run([path, "login", "status"], env=noapi)
    low = out.lower()
    add("Codex のログインが ChatGPT", "chatgpt" in low, "ChatGPT でログイン中" if "chatgpt" in low else "ChatGPT ログインではない(依頼者本人が codex login)", need="絵")

if os.environ.get("OPENAI_API_KEY"):
    add("APIキーの環境変数", True, "OPENAI_API_KEY がある。道具は外してから Codex を呼ぶ(従量課金を避ける)", need="絵")

w = max(len(r[0]) for r in rows)
print("調べた結果(○=ある ×=足りない)")
for name, ok, note, need in rows:
    print(f"  {'○' if ok else '×'} {name.ljust(w)}  [{need}]  {note}")
ng_img = [r[0] for r in rows if not r[1] and r[3] in ("絵", "絵・動画")]
ng_vid = [r[0] for r in rows if not r[1] and r[3] in ("動画", "絵・動画")]
print()
print("絵を作る: " + ("できる" if not ng_img else "足りない → " + "、".join(ng_img)))
print("動画を作る: " + ("できる" if not ng_vid else "足りない → " + "、".join(ng_vid)))
sys.exit(0 if not (ng_img or ng_vid) else 1)
