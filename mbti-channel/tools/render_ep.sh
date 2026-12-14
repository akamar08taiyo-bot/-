#!/usr/bin/env bash
# エピソードの映像を書き出す。  tools/render_ep.sh ep02 [wide short1 ...]（省略すると timeline.*.json の全部）
#   画質の設定は CRF=18（小さいほど高画質・大きいファイル）。100MBを超えるときは CRF=20 tools/render_ep.sh ...
set -euo pipefail
cd "$(dirname "$0")/.."
ep="$1"; shift
progs=("$@")
if [ ${#progs[@]} -eq 0 ]; then
  progs=($(ls "src/episodes/$ep" | sed -n 's/^timeline\.\(.*\)\.json$/\1/p'))
fi
prefix="Ep${ep#ep}"
npx remotion bundle --out-dir=out/_bundle --log=error
for p in "${progs[@]}"; do
  comp="${prefix}$(python3 -c "import sys; n=sys.argv[1]; print(n[0].upper()+n[1:])" "$p")"
  echo "== $comp"
  npx remotion render out/_bundle "$comp" "out/$ep/$p.mp4" --codec=h264 --crf="${CRF:-18}" --image-format=png \
    --pixel-format=yuv420p --color-space=bt709 --audio-bitrate=192k --concurrency=4 --log=error --overwrite
done
echo "done"
