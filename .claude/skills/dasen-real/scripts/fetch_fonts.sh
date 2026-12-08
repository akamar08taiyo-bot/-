#!/usr/bin/env bash
# 表示用フォント(すべて SIL Open Font License)を assets/fonts に取ってくる。
# 取れなかったフォントは、動画ツール側で Noto Sans CJK に置きかえる。
set -u
here="$(cd "$(dirname "$0")/.." && pwd)"
dst="$here/assets/fonts"
mkdir -p "$dst"
base="https://raw.githubusercontent.com/google/fonts/main/ofl"
for f in delagothicone/DelaGothicOne-Regular.ttf reggaeone/ReggaeOne-Regular.ttf \
         rocknrollone/RocknRollOne-Regular.ttf dotgothic16/DotGothic16-Regular.ttf \
         yujisyuku/YujiSyuku-Regular.ttf; do
  name="$(basename "$f")"
  if [ -s "$dst/$name" ]; then echo "あり  $name"; continue; fi
  if curl -fsSL -m 90 -o "$dst/$name.part" "$base/$f"; then
    mv "$dst/$name.part" "$dst/$name"; echo "取得  $name"
  else
    rm -f "$dst/$name.part"; echo "失敗  $name(Noto で代用)"
  fi
  lic="$dst/OFL-$(dirname "$f").txt"
  [ -s "$lic" ] || curl -fsSL -m 30 -o "$lic" "$base/$(dirname "$f")/OFL.txt" || true
done
