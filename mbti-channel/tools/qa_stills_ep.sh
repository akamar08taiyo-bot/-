#!/usr/bin/env bash
# エピソードの、指定した秒の静止画を書き出す（レイアウト確認用）
#   tools/qa_stills_ep.sh <コンポジション名> <出力名の頭> 秒 秒 ...
set -euo pipefail
cd "$(dirname "$0")/.."
comp="$1"; prefix="$2"; shift 2
mkdir -p out/_qa
for s in "$@"; do
  f=$(python3 -c "print(round(float('$s')*30))")
  npx remotion still out/_bundle "$comp" "out/_qa/${prefix}_${s}.jpg" --frame="$f" --image-format=jpeg --jpeg-quality=86 --log=error
done
