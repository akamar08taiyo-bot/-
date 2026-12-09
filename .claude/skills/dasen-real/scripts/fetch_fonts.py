#!/usr/bin/env python3
"""表示用フォント(すべて SIL Open Font License)を assets/fonts に取ってくる。Windows でも Mac でも動く。

  python3 fetch_fonts.py            (Windows は python fetch_fonts.py)

- もうあるフォントは取り直さない。
- 取れなかったフォントは、動画ツールがOSの日本語ゴシック体(Noto Sans CJK、游ゴシック、ヒラギノなど)に置きかえる。
- 取ってくる先は Google Fonts の公開リポジトリ(github.com/google/fonts)。お金はかからない。
"""
import os
import sys
import urllib.request

BASE = "https://raw.githubusercontent.com/google/fonts/main/ofl"
FILES = ["delagothicone/DelaGothicOne-Regular.ttf", "reggaeone/ReggaeOne-Regular.ttf",
         "rocknrollone/RocknRollOne-Regular.ttf", "dotgothic16/DotGothic16-Regular.ttf",
         "yujisyuku/YujiSyuku-Regular.ttf"]


def get(url, dst, timeout):
    tmp = dst + ".part"
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r, open(tmp, "wb") as f:
            f.write(r.read())
        if os.path.getsize(tmp) < 1000:
            raise OSError("中身が小さすぎる")
        os.replace(tmp, dst)
        return True
    except Exception as e:
        if os.path.exists(tmp):
            os.remove(tmp)
        print(f"      ({type(e).__name__}: {e})")
        return False


def main():
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    dst = os.path.join(here, "assets", "fonts")
    if "--dest" in sys.argv:                       # 試験用: 別のフォルダに取る
        dst = os.path.abspath(sys.argv[sys.argv.index("--dest") + 1])
    os.makedirs(dst, exist_ok=True)
    ng = 0
    for f in FILES:
        name = os.path.basename(f)
        p = os.path.join(dst, name)
        if os.path.exists(p) and os.path.getsize(p) > 1000:
            print("あり  " + name)
        elif get(f"{BASE}/{f}", p, 90):
            print("取得  " + name)
        else:
            ng += 1
            print("失敗  " + name + "(OSの日本語ゴシック体で代用する)")
        lic = os.path.join(dst, "OFL-" + os.path.dirname(f) + ".txt")
        if not os.path.exists(lic):
            get(f"{BASE}/{os.path.dirname(f)}/OFL.txt", lic, 30)
    print(f"{len(FILES) - ng}/{len(FILES)} 個そろった → {dst}")


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    main()
