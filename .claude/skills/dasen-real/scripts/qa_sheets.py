"""検品用: 1人ごとの a・b・c 横並び(上=元の絵、下=切り抜き)を check/qa/NN.jpg に作る。
使い方: python qa_sheets.py <episode_dir>"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

E = sys.argv[1]
f = ImageFont.truetype(r"C:\Windows\Fonts\YuGothB.ttc", 28)
d = json.load(open(os.path.join(E, "sprites.json"), encoding="utf-8"))
st = {x["id"]: x for x in d["shots"]}


def checker(w, h, s=24):
    b = Image.new("RGB", (w, h), (70, 74, 90))
    dr = ImageDraw.Draw(b)
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2:
                dr.rectangle((x, y, x + s - 1, y + s - 1), fill=(110, 114, 130))
    return b


os.makedirs(os.path.join(E, "check", "qa"), exist_ok=True)
for n in range(1, 14):
    ids = [f"{n:02d}{p}" for p in "abc"]
    H, W = 700, 480
    S = Image.new("RGB", (3 * (W + 10) + 10, H * 2 + 80), (236, 238, 242))
    dr = ImageDraw.Draw(S)
    for k, i in enumerate(ids):
        x = 10 + k * (W + 10)
        p = os.path.join(E, "sprites", i + ".png")
        q = os.path.join(E, "sprites_src", i + ".png")
        if not os.path.exists(p):
            dr.text((x, 10), i + " (作っていない)", font=f, fill=(120, 0, 0))
            continue
        src = Image.open(q).convert("RGB")
        src.thumbnail((W, H))
        S.paste(src, (x, 40))
        cut = Image.open(p).convert("RGBA")
        cut.thumbnail((W, H - 10))
        bg = checker(W, H)
        bg.paste(cut, ((W - cut.width) // 2, H - cut.height), cut)
        S.paste(bg, (x, 40 + H + 10))
        tag = {"approved": "合格済み", "auto_ok": "検品待ち"}.get(st.get(i, {}).get("status"), st.get(i, {}).get("status", ""))
        dr.text((x, 4), f"{i} [{tag}] 上=元 / 下=切り抜き", font=f, fill=(20, 20, 30))
    S.save(os.path.join(E, "check", "qa", f"{n:02d}.jpg"), quality=88)
print("ok")
