#!/bin/bash
# Excel と同じ列幅・書体で、印刷イメージのPDFを作る。  使い方: preview.sh in.xlsx out.pdf [ページ数]
set -e
IN="$1"; OUT="$2"; PAGES="${3:-0}"
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
# 書体：日本語名（BIZ UDPゴシック）を、入っている書体（BIZ UDPGothic）に結び付ける
if ! fc-list | grep -qi "BIZ UDPGothic"; then
  (cd "$WORK" && npm pack @expo-google-fonts/biz-udpgothic >/dev/null 2>&1 && tar xzf expo-google-fonts-biz-udpgothic-*.tgz && mkdir -p ~/.local/share/fonts && find package -name "*.ttf" -exec cp {} ~/.local/share/fonts/ \;)
fi
mkdir -p ~/.config/fontconfig
if ! grep -qs "BIZ UDPゴシック" ~/.config/fontconfig/fonts.conf; then
cat > ~/.config/fontconfig/fonts.conf <<'XML'
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <match target="pattern">
    <test qual="any" name="family"><string>BIZ UDPゴシック</string></test>
    <edit name="family" mode="assign" binding="strong"><string>BIZ UDPGothic</string></edit>
  </match>
</fontconfig>
XML
fi
fc-cache -f >/dev/null 2>&1
cp "$IN" "$WORK/src.xlsx"
python3 /mnt/skills/public/xlsx/scripts/recalc.py "$WORK/src.xlsx" 90 >/dev/null
python3 "$HERE/emulate_excel_widths.py" "$WORK/src.xlsx" "$WORK/p.xlsx"
SOFFICE=$(ls /root/.claude/skills/synced/*/pptx/scripts/office/soffice.py 2>/dev/null | head -1)
(cd "$WORK" && if [ -n "$SOFFICE" ]; then python3 "$SOFFICE" --headless --convert-to pdf p.xlsx >/dev/null 2>&1; else soffice --headless --convert-to pdf p.xlsx >/dev/null 2>&1; fi)
if [ "$PAGES" -gt 0 ]; then
  python3 -c "
import sys
from pypdf import PdfReader, PdfWriter
r, w = PdfReader(sys.argv[1]), PdfWriter()
for i in range(min(int(sys.argv[3]), len(r.pages))): w.add_page(r.pages[i])
w.write(open(sys.argv[2], 'wb'))" "$WORK/p.pdf" "$OUT" "$PAGES"
else
  cp "$WORK/p.pdf" "$OUT"
fi
pdffonts "$OUT" | sed -n 3,6p
python3 -c "from pypdf import PdfReader; import sys; print('pages:', len(PdfReader(sys.argv[1]).pages))" "$OUT"
