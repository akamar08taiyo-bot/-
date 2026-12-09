"""Windows でも日本語の表示で落ちないようにする小物。

Windows の Python は、画面ではなくパイプ(Claude Code の実行結果など)へ書くとき、
文字コードが cp932 になる。cp932 に無い文字(— や 〜 など)で止まったり、
受け取る側(UTF-8 で読む)で文字化けしたりするので、出力を UTF-8 にそろえる。
各道具の入口で setup() を呼ぶ。何度呼んでも害はない。
"""
import sys


def setup():
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError, OSError):
            pass


def ffq(path):
    """ffmpeg の一覧ファイル(concat)に書く場所。' で囲み、中の ' は '\\'' にする。
    ' の中は \\ もそのまま読まれるので、Windows の C:\\... もこのままでよい。一覧ファイルは encoding="utf-8", errors="surrogateescape" で書くこと
    (Windows は場所が UTF-8 になる。Linux/Mac で場所の文字が読めないときは、元のバイト列のまま戻る)。"""
    import os
    return "'" + os.path.abspath(path).replace("'", "'\\''") + "'"
