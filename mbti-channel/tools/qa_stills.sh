#!/usr/bin/env bash
# 指定した秒の静止画をまとめて書き出す（レイアウト確認用）
#   tools/qa_stills.sh <出力名の頭> 秒 秒 秒 ...
set -euo pipefail
cd "$(dirname "$0")/.."
prefix="$1"; shift
mkdir -p out/_qa
for s in "$@"; do
  f=$(python3 -c "print(round(float('$s')*30))")
  npx remotion still out/_bundle Short01 "out/_qa/${prefix}_${s}.jpg" --frame="$f" --image-format=jpeg --jpeg-quality=88 --log=error
done
