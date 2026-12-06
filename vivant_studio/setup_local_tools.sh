#!/usr/bin/env bash
# ローカル（無料）ツールの導入。追加API課金なし。GPUがあれば自動で使われます。
# 既に入っているものは pip がスキップします（重複導入しない）。
set -euo pipefail
python3 -m pip install --upgrade numpy pillow
python3 -m pip install demucs              # 音声と伴奏の分離（htdemucs / htdemucs_ft）
python3 -m pip install audio-separator     # UVR の MDX/VR モデルをCLI/Pythonから使う
python3 -m pip install faster-whisper      # 文字起こし＋タイムスタンプ（初回にモデルを自動DL）
python3 -m pip install "scenedetect[opencv]"  # シーン検出
command -v ffmpeg >/dev/null || echo "ffmpeg を OS のパッケージマネージャで導入してください"
python3 -m studio.cli status
