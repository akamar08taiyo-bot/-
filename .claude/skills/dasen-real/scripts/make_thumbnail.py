#!/usr/bin/env python3
"""サムネ・メタデータ部: 打順表型のサムネイルを作る(1280x720)。

  python3 make_thumbnail.py episodes/<id>/episode.json [--out thumbnail.jpg]

左に大きな題(episode.json の thumbnail.top / main / sub)、右に1番〜9番の打順表。
hide_until_turn に入っている打順(ふつうは4番)は、名前を出さずに「?」にする(答えをサムネで見せない)。
各選手に "thumb"(例: ".387")を書くと、名前の右に決め手の数字が黄色で出る。
選手の写真・球団ロゴは使わない。文字と色だけで作る。
"""
import argparse
import json
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_video import font, hex_rgb  # noqa: E402

TW, TH = 1280, 720


def fit(d, text, max_w, size, black=True):
    f = font(size, black)
    while d.textlength(text, font=f) > max_w and size > 20:
        size -= 2
        f = font(size, black)
    return f


def outlined(d, xy, text, f, fill, width=8, anchor="la"):
    d.text(xy, text, font=f, fill=fill, anchor=anchor, stroke_width=width, stroke_fill=(0, 0, 0))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("episode")
    ap.add_argument("--out")
    a = ap.parse_args()
    ep = json.load(open(a.episode, encoding="utf-8"))
    out = a.out or os.path.join(os.path.dirname(os.path.abspath(a.episode)), "thumbnail.jpg")
    base, accent = hex_rgb(ep["team_color"]), hex_rgb(ep["accent_color"])
    th = ep.get("thumbnail", {})

    # 地: 上から下へ暗くなる色+斜めの帯
    img = Image.new("RGB", (TW, TH))
    d = ImageDraw.Draw(img)
    for y in range(TH):
        k = 0.55 - 0.40 * y / TH
        d.line([(0, y), (TW, y)], fill=tuple(int(c * k + 6) for c in base))
    ov = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for x in range(-TH, TW, 90):
        od.polygon([(x, TH), (x + 36, TH), (x + 36 + TH, 0), (x + TH, 0)], fill=(255, 255, 255, 10))
    img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
    d = ImageDraw.Draw(img)

    # 右: 打順表(1番〜9番)
    rows = [s for s in ep["slots"] if s["label"].endswith("番")][:9]
    hidden = set(ep.get("hide_until_turn", []))
    x0, x1, y0 = 760, TW - 28, 26
    rh = (TH - 2 * y0) // max(1, len(rows))
    for i, s in enumerate(rows):
        y = y0 + i * rh
        hide = s["label"] in hidden
        d.rounded_rectangle([x0, y + 4, x1, y + rh - 4], radius=10,
                            fill=accent if hide else (10, 14, 26), outline=None if hide else (255, 255, 255, 60))
        col = (16, 16, 22) if hide else (255, 255, 255)
        d.text((x0 + 34, y + rh / 2), s["label"][:-1], font=font(46), fill=col if hide else accent, anchor="mm")
        d.text((x0 + 92, y + rh / 2), s.get("pos", ""), font=font(34, False), fill=col, anchor="mm")
        if hide:
            d.text((x0 + 132, y + rh / 2), "?  ?  ?", font=font(58), fill=col, anchor="lm")
        else:
            key = s.get("thumb", "")       # 名前の右に出す、その選手の決め手の数字(例: ".387")。無くてもよい
            kw = 0
            if key:
                kf = fit(d, key, 150, 40)
                kw = d.textlength(key, font=kf) + 22
                d.text((x1 - 16, y + rh / 2), key, font=kf, fill=(255, 226, 60), anchor="rm")
            d.text((x0 + 132, y + rh / 2), s["name"], font=fit(d, s["name"], x1 - x0 - 150 - kw, 46), fill=col,
                   anchor="lm")

    # 左: 題
    lx, lw = 40, x0 - 70
    top = th.get("top", "")
    y = 44
    if top:
        f = font(46)
        w = d.textlength(top, font=f)
        d.rounded_rectangle([lx, y, lx + w + 44, y + 74], radius=12, fill=(214, 30, 40))
        d.text((lx + 22, y + 37), top, font=f, fill=(255, 255, 255), anchor="lm")
        y += 104
    lines = th.get("main", ep.get("short_title", "")).split("\n")
    size = min(fit(d, ln, lw, 170).size for ln in lines)
    for ln in lines:
        outlined(d, (lx, y), ln, font(size), (255, 255, 255), width=10)
        y += int(size * 1.22)
    sub = th.get("sub", "")
    if sub:
        y += 14
        outlined(d, (lx, y), sub, fit(d, sub, lw, 72), (255, 226, 60), width=7)

    img.save(out, quality=93)
    print(out)
    # 伏せた打順の名前が、題の文字に入っていたら知らせる(答えをサムネで見せない)
    words = " ".join([top, sub] + lines)
    for s in ep["slots"]:
        if s["label"] in hidden and s["name"][:2] in words:
            print(f"注意: 伏せている {s['label']} の名前({s['name'][:2]})がサムネの文字に入っています", file=sys.stderr)


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    main()
