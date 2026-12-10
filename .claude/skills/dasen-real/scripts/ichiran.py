"""依頼者に見せる一覧: 1人1行(a・b・c)。合格は切り抜き、不合格(3回目)は元の絵を赤枠で。2枚に分ける。"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

E = sys.argv[1]
out_dir = os.path.join(E, "check")
fb = ImageFont.truetype(r"C:\Windows\Fonts\YuGothB.ttc", 30)
fs = ImageFont.truetype(r"C:\Windows\Fonts\YuGothB.ttc", 22)
ep = json.load(open(os.path.join(E, "episode.json"), encoding="utf-8"))
st = {x["id"]: x for x in json.load(open(os.path.join(E, "sprites.json"), encoding="utf-8"))["shots"]}
POSE = {"a": "構え", "b": "瞬間", "c": "決め"}
LW, CW, RH = 250, 250, 330


def checker(w, h, s=20):
    b = Image.new("RGB", (w, h), (78, 82, 98))
    dr = ImageDraw.Draw(b)
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2:
                dr.rectangle((x, y, x + s - 1, y + s - 1), fill=(104, 108, 124))
    return b


def cell(sid):
    shot = st.get(sid, {})
    status = shot.get("status")
    c = Image.new("RGB", (CW, RH), (245, 246, 248))
    dr = ImageDraw.Draw(c)
    p = os.path.join(E, "sprites", sid + ".png")
    if status == "approved" and os.path.exists(p):
        im = Image.open(p).convert("RGBA")
        im.thumbnail((CW - 16, RH - 44))
        bg = checker(CW - 8, RH - 40)
        bg.paste(im, ((bg.width - im.width) // 2, bg.height - im.height), im)
        c.paste(bg, (4, 36))
        dr.text((8, 4), f"{sid} {POSE[sid[-1]]}", font=fs, fill=(20, 110, 50))
        return c
    rj = os.path.join(E, "rejected", f"{sid}_{shot.get('attempts', 0)}.png")
    if status == "rejected" and os.path.exists(rj):
        im = Image.open(rj).convert("RGB")
        im.thumbnail((CW - 16, RH - 44))
        c.paste(im, ((CW - im.width) // 2, 36))
        dr.rectangle((1, 1, CW - 2, RH - 2), outline=(220, 30, 30), width=5)
        dr.text((8, 4), f"{sid} 不合格(3回目)", font=fs, fill=(200, 20, 20))
        return c
    dr.text((8, 4), f"{sid} (動画に出ない)" if sid == "12c" else f"{sid} ({status})", font=fs, fill=(120, 120, 130))
    return c


def sheet(rows, name):
    W = LW + 3 * CW + 20
    S = Image.new("RGB", (W, 60 + len(rows) * (RH + 8)), (255, 255, 255))
    dr = ImageDraw.Draw(S)
    dr.text((14, 12), "005 選手の絵(緑の文字=合格、赤い枠=3回作っても不合格)", font=fs, fill=(30, 30, 40))
    for r, i in enumerate(rows):
        s = ep["slots"][i - 1]
        y = 60 + r * (RH + 8)
        num = str((s.get("sprite") or {}).get("number") or "")
        dr.text((14, y + 110), f"{i}. {s['label']}", font=fb, fill=(30, 30, 40))
        dr.text((14, y + 150), s["name"], font=fb, fill=(30, 30, 40))
        dr.text((14, y + 190), f"背番号 {num}", font=fs, fill=(90, 90, 100))
        for k, p in enumerate("abc"):
            S.paste(cell(f"{i:02d}{p}"), (LW + k * CW + 10, y))
    path = os.path.join(out_dir, name)
    S.save(path, quality=86)
    print(path)


sheet(range(1, 8), "ichiran_1.jpg")
sheet(range(8, 14), "ichiran_2.jpg")
