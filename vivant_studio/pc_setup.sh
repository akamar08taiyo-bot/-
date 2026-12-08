#!/usr/bin/env bash
# 自宅PC（Mac / Linux）用：導入 → ChatGPTログイン → 画像生成 → 動画化 を一括で実行。
# 追加課金なし（APIキーは使わない）。利用上限に当たったら解除時刻まで待って自動で再開します。
# 使い方：このリポジトリの vivant_studio フォルダで  ./pc_setup.sh
set -euo pipefail
cd "$(dirname "$0")"
unset OPENAI_API_KEY OPENAI_BASE_URL || true   # 有料APIに切り替わらないように

need() { command -v "$1" >/dev/null 2>&1 || { echo "【要導入】$1 が見つかりません: $2"; exit 1; }; }
need node   "https://nodejs.org/ から LTS を入れてください"
need python3 "https://www.python.org/ から入れてください"
need ffmpeg "Mac: brew install ffmpeg / Linux: sudo apt install ffmpeg"

command -v codex >/dev/null 2>&1 || npm install -g @openai/codex@latest
codex --version

if ! codex login status 2>&1 | grep -qi chatgpt; then
  echo "ChatGPT でログインします。表示されるコードをスマホ（またはブラウザ）で承認してください。"
  codex login --device-auth
fi
codex login status

python3 -m pip install --quiet --upgrade numpy pillow
python3 -m studio.cli seed >/dev/null

RUN=(python3 -m studio.cli images episodes/kaoru --render --wait-on-limit)
if command -v caffeinate >/dev/null 2>&1; then caffeinate -i "${RUN[@]}"; else "${RUN[@]}"; fi
echo "完成。out/kaoru/ の最新フォルダに preview.mp4 と qc_report.md があります。"
