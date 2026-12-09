#!/usr/bin/env bash
# 表示用フォント(すべて SIL Open Font License)を assets/fonts に取ってくる。
# 中身は fetch_fonts.py(Windows では: python fetch_fonts.py)。
exec python3 "$(cd "$(dirname "$0")" && pwd)/fetch_fonts.py" "$@"
