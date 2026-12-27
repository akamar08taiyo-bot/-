#!/usr/bin/env bash
# 制作の準備を1回だけ行い、確認用の絵を1枚作る。何度動かしても壊れない。
#   bash setup.sh              リポジトリの中（…/soccer-shorts を自動で見つける）
#   bash setup.sh <作業場所>   このスキルだけを持っているとき（同梱の studio/ を写して使う）
set -euo pipefail
skill=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
say() { printf '%s\n' "$*"; }

# ---- 1. エンジンの場所
root=''
if [ $# -ge 1 ]; then
  mkdir -p "$1"; root=$(cd "$1" && pwd)
  if [ ! -f "$root/src/main.js" ]; then [ -d "$skill/studio" ] || { say "studio/ が同梱されていません。soccer-shorts/ のあるリポジトリで使ってください。"; exit 1; }; cp -R "$skill/studio/." "$root/"; say "studio/ を $root へ写しました"; fi
else
  for d in "$PWD" "$PWD/soccer-shorts" "$skill/../../../soccer-shorts"; do [ -f "$d/src/engine/film.js" ] && { root=$(cd "$d" && pwd); break; }; done
  [ -n "$root" ] || { say "soccer-shorts/ が見つかりません。作業場所を付けて動かしてください: bash setup.sh ./soccer-shorts"; exit 1; }
fi
cd "$root"; say "作業場所: $root"

# ---- 2. 道具がそろっているか
miss=0
need() { command -v "$1" >/dev/null 2>&1 || { say "不足: $1（$2）"; miss=1; }; }
need node 'Node.js 20以上'; need npm 'Node.jsに付属'; need ffmpeg 'apt-get install -y ffmpeg'; need python3 'Python 3.10以上'
python3 - <<'P' || miss=1
import importlib.util as u, sys
m = [n for n, p in (('numpy', 'numpy'), ('scipy', 'scipy'), ('PIL', 'pillow')) if u.find_spec(n) is None]
if m: print('不足: Pythonの', ' '.join(m), '（pip install numpy scipy pillow）'); sys.exit(1)
P
node -e "require('playwright')" 2>/dev/null || { say '不足: playwright（npm i -g playwright のあと npx playwright install chromium。クラウド環境では最初から入っている）'; miss=1; }
[ $miss -eq 0 ] || { say '上の不足を入れてから、もう一度動かしてください。'; exit 1; }
[ -x node_modules/.bin/esbuild ] || { say '部品を入れています（npm install）'; npm install --no-audit --no-fund --loglevel=error; }

# ---- 3. 作業用フォルダと素材
mkdir -p work/{out,build,ref,notes,fig} work/audio/{vo,vt,bgm,sfx}
[ -f work/fig/jpn_std.bin ] || { say '人物モデルを広げています'; tar -xJf assets/figures.tar.xz -C work/fig; }
if [ -d assets/audio ]; then   # 効果音とBGM（公開リポジトリには無い。スキルの配布ファイルにだけ入っている）
  for f in assets/audio/sfx/*.mp3; do o="work/audio/sfx/$(basename "${f%.mp3}").wav"; [ -f "$o" ] || ffmpeg -v error -y -i "$f" -ar 48000 -c:a pcm_s16le "$o"; done
  for f in assets/audio/bgm/*.mp3; do [ -f "work/audio/bgm/$(basename "$f")" ] || cp "$f" work/audio/bgm/; done
fi
n=$(find work/audio/sfx/ -name '*.wav' | wc -l); [ "$n" -gt 0 ] || say '効果音がまだありません（references/sound.md の「効果音」で用意する。絵作りは先に進められる）'

# ---- 4. 確認の絵
Q="s=0&preview=1&lod=.7" node tools/render.cjs _template stills work/out/setup_check.jpg "0.35,3.0,5.4,8.0,10.1" 324 576 5 >/dev/null
say "準備完了。確認の絵: $root/work/out/setup_check.jpg （効果音 $n 個）"
