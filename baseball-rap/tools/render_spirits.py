#!/usr/bin/env python3
"""映像制作部(ゲーム風オーダー画面版): 打順が流れるように切り替わる動画を作る。

野球ゲームのスタメン発表画面をイメージした独自デザイン。
- 左: 打順表。ハイライトが打順に合わせて滑らかに移動する
- 右: 選手パネル。スライドで入れ替わり、能力ゲージが伸びる
- 下: 歌詞字幕

使い方は render_video.py と同じ:
  python3 render_spirits.py --episode ep.json --audio song.m4a --lyrics lyrics.txt \
      --alignment alignment.json --out out_dir

能力値(任意)は episode.json の各 slot に書く:
  野手 "ab":  [弾道(1-4), ミート, パワー, 走力, 肩力, 守備力, 捕球]  (1-100)
  投手 "pit": [球速km/h, コントロール, スタミナ]
無い選手は実績(stats)だけを大きく表示する。
"""
import argparse
import json
import os
import subprocess
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_video import (W, H, font, fit_font, hex_rgb, lyric_lines, char_timeline,  # noqa: E402
                          find_times, slot_cue, write_ass, thumbnail, probe_duration)

FPS = 30
T_TRANS = 0.55                       # 切り替えにかける秒数
LIST_BOX = (30, 140, 630, 940)       # 打順表
PANEL_BOX = (650, 140, 1890, 940)    # 選手パネル
PW, PH = PANEL_BOX[2] - PANEL_BOX[0], PANEL_BOX[3] - PANEL_BOX[1]
BAT_LABELS = ["ミート", "パワー", "走力", "肩力", "守備力", "捕球"]
PIT_LABELS = ["球速", "コントロール", "スタミナ"]
RANK_COLORS = {"S": (255, 196, 0), "A": (255, 84, 120), "B": (255, 146, 48), "C": (236, 206, 40),
               "D": (110, 204, 96), "E": (72, 170, 232), "F": (150, 150, 172), "G": (110, 110, 124)}


def rank(v):
    for th, letter in ((90, "S"), (80, "A"), (70, "B"), (60, "C"), (50, "D"), (40, "E"), (20, "F")):
        if v >= th:
            return letter
    return "G"


def ease(p):
    p = max(0.0, min(1.0, p))
    return 1 - (1 - p) ** 3


def shadow_text(d, xy, s, f, fill, off=4, anchor="la"):
    d.text((xy[0] + off, xy[1] + off), s, font=f, fill=(0, 0, 0, 200), anchor=anchor)
    d.text(xy, s, font=f, fill=fill, anchor=anchor)


# ---------------------------------------------------------------- 静的レイヤー
def make_background(ep):
    base = hex_rgb(ep["team_color"])
    dark = tuple(int(c * 0.18) for c in base)
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(dark[i] + (base[i] - dark[i]) * (1 - abs(t - 0.45) * 1.6)) for i in range(3)))
    # 字幕用の下帯
    band = Image.new("RGBA", (W, 140), (0, 0, 0, 0))
    bd = ImageDraw.Draw(band)
    for y in range(140):
        bd.line([(0, y), (W, y)], fill=(0, 0, 0, int(170 * y / 140)))
    img.paste(band, (0, H - 140), band)
    return img


def make_stripes():
    s = Image.new("RGBA", (W + 120, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(s)
    for x in range(-H, W + 120, 120):
        d.polygon([(x, H), (x + 50, H), (x + 50 + H, 0), (x + H, 0)], fill=(255, 255, 255, 9))
    return s


def make_sweep():
    s = Image.new("RGBA", (520, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(s)
    for i in range(260):
        a = int(26 * (1 - abs(i - 130) / 130))
        d.line([(i + 260, 0), (i, H)], fill=(255, 255, 255, a), width=2)
    return s


def make_header(ep):
    accent = hex_rgb(ep["accent_color"])
    base = hex_rgb(ep["team_color"])
    img = Image.new("RGBA", (W, 120), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 108], fill=tuple(int(c * 0.45) for c in base) + (235,))
    d.rectangle([0, 108, W, 116], fill=accent + (255,))
    x = 40
    b = ep.get("badge", "異論は認める")
    if b:
        f = font(40)
        w = d.textlength(b, font=f)
        d.rounded_rectangle([x, 26, x + w + 44, 86], radius=12, fill=(200, 20, 30, 255))
        d.text((x + 22, 56), b, font=f, fill=(255, 255, 255), anchor="lm")
        x += w + 80
    title = ep["short_title"].replace("\n", " ")
    d.text((x, 56), title, font=fit_font(d, title, 1250 - x, 54), fill=(255, 255, 255), anchor="lm")
    right = ep.get("header_right", "スターティングオーダー")
    d.text((W - 40, 56), right, font=font(34, False), fill=accent, anchor="rm")
    return img


def list_layers(ep):
    """打順表: 背景、白文字、濃色文字(ハイライト上用)の3枚と行の高さ。"""
    accent = hex_rgb(ep["accent_color"])
    x0, y0, x1, y1 = LIST_BOX
    bg = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(bg).rounded_rectangle([x0, y0, x1, y1], radius=18, fill=(5, 8, 18, 175))
    rows = ep["slots"]
    rh = (y1 - y0 - 24) / len(rows)
    layers = []
    for dark in (False, True):
        lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(lay)
        for i, s in enumerate(rows):
            cy = y0 + 12 + i * rh + rh / 2
            lab = s["label"].replace("番", "")
            col = (16, 16, 24) if dark else (255, 255, 255)
            sub = (16, 16, 24) if dark else accent
            d.text((x0 + 24, cy), lab, font=fit_font(d, lab, 110, 32), fill=sub, anchor="lm")
            if s.get("pos"):
                d.text((x0 + 170, cy), s["pos"], font=font(32, False), fill=col, anchor="mm")
            d.text((x0 + 210, cy), s["name"], font=fit_font(d, s["name"], x1 - x0 - 230, 38),
                   fill=col, anchor="lm")
        layers.append(lay)
    return bg, layers[0], layers[1], rh


def card_base():
    img = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, PW - 1, PH - 1], radius=22, fill=(6, 10, 22, 185))
    return img, d


def card_slot(ep, s):
    """選手パネル(静的部分)と、毎フレーム伸ばすゲージの一覧を返す。"""
    accent = hex_rgb(ep["accent_color"])
    img, d = card_base()
    d.rounded_rectangle([0, 0, PW - 1, 14], radius=7, fill=accent + (255,))
    head = s["label"]
    shadow_text(d, (44, 40), head, font(92), accent + (255,))
    hx = 44 + d.textlength(head, font=font(92)) + 36
    if s.get("pos_full"):
        shadow_text(d, (hx, 70), s["pos_full"], font(58), (255, 255, 255, 255))
    gauges = []
    ab, pit = s.get("ab"), s.get("pit")
    if ab:
        d.text((PW - 44, 84), str(ab[0]), font=font(80), fill=(255, 255, 255), anchor="rm")
        d.text((PW - 104, 84), "弾道", font=font(40, False), fill=accent, anchor="rm")
    nf = fit_font(d, s["name"], PW - 90, 140)
    shadow_text(d, (40, 150), s["name"], nf, (255, 255, 255, 255), off=7)

    def cell(i, label, value, shown, letter):
        cx = 44 + (i % 2) * 600
        cy = 410 + (i // 2) * 92
        d.text((cx, cy), label, font=fit_font(d, label, 200, 42, False), fill=(235, 235, 245), anchor="lm")
        if letter:
            col = RANK_COLORS[letter]
            d.rounded_rectangle([cx + 214, cy - 40, cx + 290, cy + 40], radius=12, fill=col + (255,))
            d.text((cx + 252, cy + 2), letter, font=font(62), fill=(20, 20, 28), anchor="mm")
            gx0, gx1 = cx + 306, cx + 500
            d.rounded_rectangle([gx0, cy - 13, gx1, cy + 13], radius=8, fill=(255, 255, 255, 40))
            gauges.append((gx0, cy - 13, gx1, cy + 13, value / 100, col))
            d.text((cx + 516, cy), str(shown), font=font(40), fill=(255, 255, 255), anchor="lm")
        else:  # 球速は数値で見せる
            d.text((cx + 214, cy + 2), f"{shown}km/h", font=font(62), fill=(255, 255, 255), anchor="lm")

    if ab:
        for i, (lab, v) in enumerate(zip(BAT_LABELS, ab[1:])):
            cell(i, lab, v, v, rank(v))
        sy, sf = 660, font(36, False)
    elif pit:
        cell(0, "球速", 0, pit[0], None)
        cell(1, "コントロール", pit[1], pit[1], rank(pit[1]))
        cell(2, "スタミナ", pit[2], pit[2], rank(pit[2]))
        sy, sf = 600, font(46, False)
    else:
        sy, sf = 400, font(58, False)
    step = sf.size + 16
    for k, st in enumerate(s["stats"][:3]):
        y = sy + k * step
        d.rectangle([46, y + 8, 58, y + sf.size], fill=accent + (255,))
        shadow_text(d, (80, y), st, fit_font(d, st, PW - 130, sf.size, False), (255, 255, 255, 255), off=3)
    return img, gauges


def card_title(ep):
    accent = hex_rgb(ep["accent_color"])
    img, d = card_base()
    y = 150
    for line in ep["short_title"].split("\n"):
        shadow_text(d, (60, y), line, fit_font(d, line, PW - 120, 150), (255, 255, 255, 255), off=7)
        y += 185
    sub = ep.get("title_sub", "1番〜9番+代打・先発・中継ぎ・抑え")
    shadow_text(d, (64, y + 40), sub, fit_font(d, sub, PW - 120, 56, False), accent + (255,), off=3)
    return img, []


def card_outro(ep):
    accent = hex_rgb(ep["accent_color"])
    img, d = card_base()
    o = ep.get("outro", ["あなたの最強打線は?", "コメントで教えてください", "異論は認めます。"])
    shadow_text(d, (60, 190), o[0], fit_font(d, o[0], PW - 120, 120), (255, 255, 255, 255), off=7)
    shadow_text(d, (64, 380), o[1], fit_font(d, o[1], PW - 120, 80), accent + (255,))
    shadow_text(d, (64, 530), o[2], fit_font(d, o[2], PW - 120, 80), (255, 255, 255, 255))
    return img, []


# ---------------------------------------------------------------- 中継風(リアル画像)モード
def find_image(ep_dir, idx):
    for ext in ("jpg", "jpeg", "png", "webp"):
        p = os.path.join(ep_dir, "images", f"{idx:02d}.{ext}")
        if os.path.exists(p):
            return p
    return None


def load_cover(path, scale=1.10):
    im = Image.open(path).convert("RGB")
    r = max(W * scale / im.width, H * scale / im.height)
    return im.resize((int(im.width * r + 1), int(im.height * r + 1)), Image.LANCZOS)


def make_shade():
    """写真の上に重ねる暗がり(上と下を暗く)。"""
    s = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(s)
    for y in range(H):
        a = 0
        if y < 200:
            a = int(150 * (1 - y / 200))
        if y > H * 0.55:
            a = max(a, int(215 * ((y - H * 0.55) / (H * 0.45)) ** 1.3))
        d.line([(0, y), (W, y)], fill=(0, 0, 0, a))
    return s


def chip_row(d, x, y, s, accent):
    """能力をチップ状に横並びで描き、右端のx座標を返す(能力が無ければ None)。"""
    ab, pit = s.get("ab"), s.get("pit")
    items = []
    if ab:
        items = [(lab, v) for lab, v in zip(BAT_LABELS, ab[1:])]
    elif pit:
        items = [("球速", None), ("コントロール", pit[1]), ("スタミナ", pit[2])]
    if not items:
        return None
    for lab, v in items:
        lf = font(30, False)
        d.text((x, y + 30), lab, font=lf, fill=(230, 230, 240), anchor="lm")
        x += d.textlength(lab, font=lf) + 10
        if v is None:
            txt = f"{pit[0]}km/h"
            d.text((x, y + 30), txt, font=font(44), fill=(255, 255, 255), anchor="lm")
            x += d.textlength(txt, font=font(44)) + 34
            continue
        col = RANK_COLORS[rank(v)]
        d.rounded_rectangle([x, y + 4, x + 52, y + 56], radius=9, fill=col)
        d.text((x + 26, y + 31), rank(v), font=font(42), fill=(20, 20, 28), anchor="mm")
        d.text((x + 62, y + 30), str(v), font=font(34), fill=(255, 255, 255), anchor="lm")
        x += 62 + d.textlength(str(v), font=font(34)) + 30
    return x


def make_batter_bar(ep, s):
    accent = hex_rgb(ep["accent_color"])
    base = hex_rgb(ep["team_color"])
    fg = Image.new("RGBA", (1840, 320), (0, 0, 0, 0))
    d = ImageDraw.Draw(fg)
    lab = s["label"] + (" " + s["pos"] if s.get("pos") else "")
    lf = font(56)
    lw = d.textlength(lab, font=lf) + 50
    nf = fit_font(d, s["name"], 760, 78)
    nw = d.textlength(s["name"], font=nf)
    right = lw + nw + 80
    extra = f"弾道 {s['ab'][0]}" if s.get("ab") else (s.get("pos_full") or "")
    if extra:
        right += d.textlength(extra, font=font(40, False)) + 40
    d.text((lw + 36, 46), s["name"], font=nf, fill=(255, 255, 255), anchor="lm")
    if extra:
        d.text((right - 30, 50), extra, font=font(40, False), fill=accent, anchor="rm")
    y = 116
    width = right
    end = chip_row(d, 24, y, s, accent)
    if end:
        width = max(width, end)
        y += 76
    for st in s["stats"][:2]:
        f = font(36, False)
        d.text((26, y + 20), "▶ " + st, font=f, fill=(255, 255, 255), anchor="lm")
        width = max(width, 26 + d.textlength("▶ " + st, font=f) + 30)
        y += 48
    width = int(min(1840, width))
    h = y + 16
    img = Image.new("RGBA", fg.size, (0, 0, 0, 0))
    b = ImageDraw.Draw(img)
    b.rectangle([0, 0, lw, 96], fill=accent + (255,))
    b.text((lw / 2, 48), lab, font=lf, fill=(16, 16, 24), anchor="mm")
    b.rectangle([lw, 0, right, 96], fill=tuple(int(c * 0.35) for c in base) + (235,))
    b.rectangle([0, 96, width, 104], fill=accent + (255,))
    b.rectangle([0, 104, width, h], fill=(0, 0, 0, 160))
    img.alpha_composite(fg)
    return img.crop((0, 0, width + 1, h))


def make_next_bar(ep, i):
    accent = hex_rgb(ep["accent_color"])
    nxt = ep["slots"][i + 1:i + 3]
    img = Image.new("RGBA", (900, 64), (0, 0, 0, 0))
    if not nxt:
        return img
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 110, 64], fill=(20, 24, 40, 230))
    d.text((55, 32), "Next", font=font(32), fill=(255, 255, 255), anchor="mm")
    x = 116
    for s in nxt:
        t = s["name"]
        w = d.textlength(t, font=font(32)) + 120
        d.rectangle([x, 0, x + w, 64], fill=(20, 24, 40, 210))
        d.text((x + 24, 32), t, font=font(32), fill=(255, 255, 255), anchor="lm")
        tag = s.get("pos") or s["label"][:1]
        d.rounded_rectangle([x + w - 70, 12, x + w - 22, 52], radius=6, fill=accent + (255,))
        d.text((x + w - 46, 32), tag, font=font(28), fill=(16, 16, 24), anchor="mm")
        x += w + 6
    return img


def make_corner(ep):
    """左上の小さな番組ロゴ風ボックス(独自デザイン)。"""
    accent = hex_rgb(ep["accent_color"])
    base = hex_rgb(ep["team_color"])
    img = Image.new("RGBA", (620, 110), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 620, 110], fill=tuple(int(c * 0.35) for c in base) + (225,))
    d.rectangle([0, 0, 12, 110], fill=accent + (255,))
    b = ep.get("badge", "異論は認める")
    if b:
        d.text((34, 30), b, font=font(28), fill=(255, 90, 90), anchor="lm")
    t = ep["short_title"].replace("\n", " ")
    d.text((34, 74), t, font=fit_font(d, t, 560, 44), fill=(255, 255, 255), anchor="lm")
    return img


# ---------------------------------------------------------------- フレーム合成
def draw_gauges(region, gauges, ox, prog):
    d = ImageDraw.Draw(region)
    for (x0, y0, x1, y1, v, col) in gauges:
        w = (x1 - x0) * v * prog
        if w > 2:
            d.rounded_rectangle([x0 + ox, y0, x0 + ox + w, y1], radius=8, fill=col)


class Renderer:
    def __init__(self, ep, ep_dir, seg):
        self.ep, self.seg = ep, seg
        self.n = len(ep["slots"])
        self.accent = hex_rgb(ep["accent_color"])
        self.stripes, self.sweep = make_stripes(), make_sweep()
        self.header = make_header(ep)
        self.lbg, self.ltxt, self.ldark, self.rh = list_layers(ep)
        self.cards = [card_title(ep)] + [card_slot(ep, sl) for sl in ep["slots"]] + [card_outro(ep)]
        self.row_y = [LIST_BOX[1] + 12 + i * self.rh for i in range(self.n)]
        paths = [find_image(ep_dir, i + 1) for i in range(self.n)]
        self.broadcast = all(paths)
        self.bg = make_background(ep)
        if self.broadcast:
            from PIL import ImageFilter
            self.photos = [load_cover(p) for p in paths]
            self.shade = make_shade()
            self.bars = [make_batter_bar(ep, sl) for sl in ep["slots"]]
            self.nexts = [make_next_bar(ep, i) for i in range(self.n)]
            self.corner = make_corner(ep)
            first = find_image(ep_dir, 0) or paths[0]
            blur = load_cover(first, 1.0).crop((0, 0, W, H)).filter(ImageFilter.GaussianBlur(14))
            dark = Image.new("RGB", (W, H), (0, 0, 0))
            self.bg = Image.blend(blur, dark, 0.45)

    def is_photo(self, k):
        return self.broadcast and 1 <= k <= self.n

    # ---- 打順表+パネル(タイトル・締め・画像なしの回)
    def panel_frame(self, k, tt, t):
        frame = self.bg.copy()
        off = int(t * 24) % 120
        frame.paste(self.stripes, (-off, 0), self.stripes)
        sx = int(((t % 7.0) / 7.0) * (W + 900)) - 700
        frame.paste(self.sweep, (sx, 0), self.sweep)
        frame.paste(self.header, (0, 0), self.header)
        n, rh = self.n, self.rh
        lx0, _, lx1, _ = LIST_BOX
        frame.paste(self.lbg, (0, 0), self.lbg)
        cur = k - 1 if 1 <= k <= n else None
        box = None
        if cur is not None:
            prev = cur - 1 if cur >= 1 else None
            p = ease(tt / T_TRANS)
            y = self.row_y[cur] if prev is None else self.row_y[prev] + (self.row_y[cur] - self.row_y[prev]) * p
            box = (lx0 + 8, int(y), lx1 - 8, int(y + rh - 4))
            ImageDraw.Draw(frame).rounded_rectangle(box, radius=10, fill=self.accent)
        if k == 0 and t < 0.4 + n * 0.09 + 0.5:
            for i in range(n):
                q = ease((t - 0.4 - i * 0.09) / 0.4)
                if q <= 0:
                    continue
                y0 = int(self.row_y[i])
                strip = self.ltxt.crop((lx0, y0, lx1, int(y0 + rh)))
                frame.paste(strip, (lx0 - int((1 - q) * 80), y0), strip)
        else:
            frame.paste(self.ltxt, (0, 0), self.ltxt)
        if box:
            dk = self.ldark.crop(box)
            frame.paste(dk, box[:2], dk)

        region = frame.crop(PANEL_BOX)
        img, gauges = self.cards[k]
        slide_from_prev = k > 0 and tt < T_TRANS and not self.is_photo(k - 1)
        if slide_from_prev:
            p = ease(tt / T_TRANS)
            oimg, ogauges = self.cards[k - 1]
            ox = -int(p * PW * 0.6)
            region.paste(oimg, (ox, 0), oimg)
            draw_gauges(region, ogauges, ox, 1.0)
            nx = int((1 - p) * PW)
            region.paste(img, (nx, 0), img)
            draw_gauges(region, gauges, nx, 0.0)
            wx = nx - 160
            ImageDraw.Draw(region).polygon([(wx, PH), (wx + 90, PH), (wx + 250, 0), (wx + 160, 0)], fill=self.accent)
        else:
            in_x = int((1 - ease(tt / 0.6)) * PW * 0.4) if k == 0 or k == n + 1 else 0
            region.paste(img, (in_x, 0), img)
            draw_gauges(region, gauges, in_x, ease((tt - 0.2) / 0.8))
        frame.paste(region, PANEL_BOX[:2])
        return frame

    # ---- 中継風: 写真+打者バー+Next
    def photo_frame(self, k, tt):
        i = k - 1
        ph = self.photos[i]
        seglen = max(0.1, self.seg[k + 1] - self.seg[k])
        u = min(1.0, tt / seglen)
        mx, my = ph.width - W, ph.height - H
        dx = mx * (u if i % 2 == 0 else 1 - u)   # 交互に左右へゆっくりパン
        dy = my * (0.5 - 0.25 * u)
        frame = ph.crop((int(dx), int(dy), int(dx) + W, int(dy) + H))
        frame.paste(self.shade, (0, 0), self.shade)
        frame.paste(self.corner, (40, 40), self.corner)
        q = ease((tt - 0.15) / 0.5)
        nb = self.nexts[i]
        frame.paste(nb, (W - nb.width - 40 + int((1 - q) * 300), 60), nb)
        bar = self.bars[i]
        p = ease((tt - 0.1) / 0.55)
        frame.paste(bar, (40 - int((1 - p) * (bar.width + 60)), 900 - bar.height), bar)
        return frame

    def frame(self, k, tt, t):
        return self.photo_frame(k, tt) if self.is_photo(k) else self.panel_frame(k, tt, t)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True)
    ap.add_argument("--audio", required=True)
    ap.add_argument("--lyrics", required=True)
    ap.add_argument("--alignment")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    ep = json.load(open(a.episode, encoding="utf-8"))
    ep_dir = os.path.dirname(os.path.abspath(a.episode))
    lines = lyric_lines(open(a.lyrics, encoding="utf-8").read())
    words = []
    if a.alignment and os.path.exists(a.alignment):
        words = json.load(open(a.alignment, encoding="utf-8")).get("words", [])
    os.makedirs(a.out, exist_ok=True)
    dur = probe_duration(a.audio)
    text, times = char_timeline(words, lines, dur)

    cues = [slot_cue(s) for s in ep["slots"]] + [ep.get("outro_cue", lines[-2])]
    starts = find_times(text, times, cues)
    if "outro_at" in ep:
        starts[-1] = float(ep["outro_at"])
    seg = [0.0] + starts
    for k in range(1, len(seg)):
        if seg[k] is None or seg[k] <= seg[k - 1]:
            seg[k] = seg[k - 1] + 3.0
    seg.append(dur)

    ass = os.path.join(a.out, "lyrics.ass")
    write_ass(ass, lines, find_times(text, times, lines), dur)
    s = open(ass, encoding="utf-8").read().replace("Black,62,", "Black,54,").replace(",46,1\n", ",30,1\n")
    open(ass, "w", encoding="utf-8").write(s)

    r = Renderer(ep, ep_dir, seg)
    print("mode:", "broadcast" if r.broadcast else "panel", file=sys.stderr)
    out_mp4 = os.path.join(a.out, "video.mp4")
    ff = subprocess.Popen([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", a.audio, "-vf", f"format=yuv420p,ass={ass}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out_mp4],
        stdin=subprocess.PIPE)

    k = 0
    for fi in range(int(dur * FPS) + 1):
        t = fi / FPS
        while k + 1 < len(r.cards) and t >= seg[k + 1]:
            k += 1
        tt = t - seg[k]
        frame = r.frame(k, tt, t)
        # 写真が絡む切り替えはクロスフェード
        if k > 0 and tt < T_TRANS and (r.is_photo(k) or r.is_photo(k - 1)):
            prev = r.frame(k - 1, seg[k] - seg[k - 1], t)
            frame = Image.blend(prev, frame, ease(tt / T_TRANS))
        ff.stdin.write(frame.tobytes())
    ff.stdin.close()
    if ff.wait() != 0:
        sys.exit("ffmpeg failed")

    thumbnail(ep, os.path.join(a.out, "thumbnail.jpg"))
    json.dump({"segments": seg, "cues": cues, "mode": "broadcast" if r.broadcast else "panel"},
              open(os.path.join(a.out, "timing.json"), "w"), ensure_ascii=False, indent=1)
    print(out_mp4)


if __name__ == "__main__":
    main()
