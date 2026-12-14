#!/usr/bin/env python3
"""静止画を横に並べた確認シートを作る。  qa_sheet.py out.jpg 高さ a.jpg b.jpg ..."""
import sys
from PIL import Image, ImageDraw

out, h = sys.argv[1], int(sys.argv[2])
ims = [Image.open(p).convert("RGB") for p in sys.argv[3:]]
w = round(ims[0].width * h / ims[0].height)
sheet = Image.new("RGB", (w * len(ims) + 8 * (len(ims) - 1), h), (40, 40, 40))
for i, im in enumerate(ims):
    th = im.resize((w, h), Image.LANCZOS)
    d = ImageDraw.Draw(th)
    k = h / im.height
    if "--safe" in sys.argv or True:
        # ショートの安全域（右のボタン列・下の説明欄）
        d.rectangle([60 * k, 220 * k, 920 * k, 1480 * k], outline=(0, 255, 255))
    sheet.paste(th, (i * (w + 8), 0))
sheet.save(out, quality=86)
