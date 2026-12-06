"""画面の見本に、赤い枠・赤い札・丸文字を付ける部品（使い方の説明用）。
枠を付ける場所は、画像の色から探す（runs／extent）。配置が変わっても、ずれない。

例:
    from redmark import *
    im = Image.open("page.png").convert("RGB")
    rows = runs(im, x, YEL, min_len=15)          # x の位置で縦に見て、黄色が続く範囲
    x1, x2 = extent(im, y, YEL)                  # y の高さで、黄色の左右
    figure(im, (x0, y0, x1, y1), [dict(box=(...), text="① ここを押す", at="right"), dict(box=(...), letter="A")], "out.png")
"""
from PIL import Image, ImageDraw, ImageFont

RED = (228, 0, 20)
BOLD = "/root/.local/share/fonts/BIZUDPGothic_700Bold.ttf"
AMBER, YEL, TEAL, GREY, LIGHT, PANEL = (255, 241, 201), (255, 242, 168), (31, 110, 117), (230, 234, 235), (227, 240, 241), (75, 107, 136)
ORANGE = (255, 199, 102)


def runs(im, fixed, color, vertical=True, tol=10, min_len=8):
    """fixed の位置で縦（または横）に見て、color が続く範囲を返す。"""
    n = im.height if vertical else im.width
    out, start = [], None
    for i in range(n):
        p = im.getpixel((fixed, i) if vertical else (i, fixed))
        ok = all(abs(a - b) <= tol for a, b in zip(p[:3], color))
        if ok and start is None:
            start = i
        if not ok and start is not None:
            if i - start >= min_len:
                out.append((start, i - 1))
            start = None
    if start is not None and n - start >= min_len:
        out.append((start, n - 1))
    return out


def extent(im, y, color, tol=10):
    """y の高さで横に見て、color がある範囲の左端と右端（途中の文字は飛ばす）。"""
    r = runs(im, y, color, vertical=False, tol=tol, min_len=4)
    return r[0][0], r[-1][1]


def figure(im, crop, marks, out, pad=12, font_px=34, line_w=6, scale=1.0, extras=None):
    """marks: [dict(box=(x1,y1,x2,y2)（元の画像の座標）, text=文字, at=right/inside/below/above, letter=丸文字)]。
    文字の札は、図の中に必ず収める（図からはみ出さない）。extras(draw, ox, oy)：枠より先に描く飾り。"""
    x0, y0, x1, y1 = crop
    part = im.convert("RGB").crop(crop)
    canvas = Image.new("RGB", (part.width + pad * 2, part.height + pad * 2), "white")
    canvas.paste(part, (pad, pad))
    d = ImageDraw.Draw(canvas)
    if extras:
        extras(d, pad - x0, pad - y0)
    font = ImageFont.truetype(BOLD, font_px)
    for m in marks:
        bx1, by1, bx2, by2 = m["box"]
        box = (bx1 - x0 + pad - 5, by1 - y0 + pad - 5, bx2 - x0 + pad + 5, by2 - y0 + pad + 5)
        d.rounded_rectangle(box, radius=8, outline=RED, width=line_w)
        text = m.get("text")
        if text:
            tw, th = d.textlength(text, font=font), font_px
            px, py = 14, 8
            at = m.get("at", "right")
            if at == "right":
                tx, ty = box[2] + 16, (box[1] + box[3]) / 2 - th / 2 - py
            elif at == "inside":
                tx, ty = box[2] - tw - px * 2 - 12, (box[1] + box[3]) / 2 - th / 2 - py
            elif at == "above":
                tx, ty = box[0], box[1] - th - py * 2 - 10
            else:   # below
                tx, ty = (box[0] + box[2]) / 2 - tw / 2 - px, box[3] + 10
            tx, ty = tx + m.get("dx", 0), ty + m.get("dy", 0)
            assert tw + px * 2 + 12 <= canvas.width and th + py * 2 + 12 <= canvas.height, f"札が図より大きい: {text}"
            tx = max(6, min(canvas.width - tw - px * 2 - 6, tx))
            ty = max(6, min(canvas.height - th - py * 2 - 6, ty))
            d.rounded_rectangle((tx, ty, tx + tw + px * 2, ty + th + py * 2), radius=8, fill="white", outline=RED, width=3)
            d.text((tx + px, ty + py - 2), text, fill=RED, font=font)
        if m.get("letter"):
            r = int(font_px * 0.72)
            cx, cy = (box[2] - 2 if m.get("corner") == "tr" else box[0] + 2) + m.get("ldx", 0), box[1] + 2
            cx, cy = min(canvas.width - r - 2, max(r + 2, cx)), max(r + 2, cy)
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=RED, outline="white", width=3)
            lw = d.textlength(m["letter"], font=font)
            d.text((cx - lw / 2, cy - font_px / 2 - 2), m["letter"], fill="white", font=font)
    d.rectangle((0, 0, canvas.width - 1, canvas.height - 1), outline=(203, 213, 225), width=2)
    if scale != 1.0:
        canvas = canvas.resize((round(canvas.width * scale), round(canvas.height * scale)), Image.LANCZOS)
    canvas.save(out)
    print(out, canvas.size)


