#!/usr/bin/env bash
# このスキルを、エンジンと音ごと1つの .skill にまとめる（自分用。音が入るので公開しない）。
#   bash pack.sh <出力フォルダ>
set -euo pipefail
skill=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); root=$(cd "$skill/../../../soccer-shorts" && pwd); out=$(mkdir -p "$1" && cd "$1" && pwd)
tmp=$(mktemp -d "$out/pack.XXXX"); trap 'rm -rf "$tmp"' EXIT; d="$tmp/soccer-3d-studio"; mkdir -p "$d/studio/assets/audio/"{sfx,bgm}
cp -R "$skill/SKILL.md" "$skill/references" "$skill/scripts" "$d/"
(cd "$root" && git ls-files -z --cached --others --exclude-standard | grep -zv '^test/' | xargs -0 cp --parents -t "$d/studio")
for f in "$root"/work/audio/sfx/*.wav; do ffmpeg -v error -nostdin -y -i "$f" -b:a 128k "$d/studio/assets/audio/sfx/$(basename "${f%.wav}").mp3"; done
for f in "$root"/work/audio/bgm/v?a.mp3; do cp "$f" "$d/studio/assets/audio/bgm/"; done
rm -f "$out/soccer-3d-studio.skill"; (cd "$tmp" && python3 - "$out/soccer-3d-studio.skill" <<'P'
import sys, zipfile, pathlib
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(pathlib.Path('soccer-3d-studio').rglob('*')):
        if p.is_file() and '__pycache__' not in p.parts: z.write(p)
P
)
ls -la "$out/soccer-3d-studio.skill"
