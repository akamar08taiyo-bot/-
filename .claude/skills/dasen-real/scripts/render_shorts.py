#!/usr/bin/env python3
"""映像制作部: 縦長(9:16・YouTubeショート用 1080x1920)の「最強打線」動画を、選手フィギュアの絵で作る。

- 選手の絵は、画像生成AIで作って切り抜いたもの(<episode_dir>/sprites/01a.png など。gen_images.py --plan sprites.json が作る)。
  1人3ポーズ: a=構え / b=打った(投げた)瞬間 / c=背番号が見える決めの絵。b・c が無ければ a で代用する。
- 打順の一覧は、どこにも出さない。次がだれかは、歌われるまで分からない(影絵 → 名前が歌われた瞬間に色がつく)。
- 特殊能力は、1枚ずつ大きく出て(根拠の数字つき)、下の一覧へ飛んで並ぶ。青=強み / 赤=弱点 / 金=その人の決め手。
- 歌われた数字は、選手の前に大きく出る。その瞬間に b の絵へ切りかわり、打球(投球)が飛ぶ。
- ショートの画面で隠れる所(上 約190px、下 約370px、右下のボタン列)には、大事な文字を置かない。
- 画面の作りは自作。既存ゲームの画面・ロゴ・キャラの形は写さない。

使い方:
  python3 render_shorts.py --episode-dir episodes/<id> [--audio song.mp3] --out out_dir --jobs 4
  確認用: --stills 1.0,9.8 (その秒の絵を PNG で出す) / --start 0 --length 15 (一部だけ作る)
  曲のファイルが無いときは、無音で作る(長さは episode.json の suno.duration と alignment.json から決まる)。
"""
import argparse
import functools
import json
import math
import os
import random
import re
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import utf8io  # noqa: E402
from gfx import (INK, PAPER, GOLD, HOT, rgb, mix, lum, clamp, ease, ease_out, back_out,  # noqa: E402
                 text_sprite, text_width, put, outline_sprite, silhouette, burst)
from render_chara import build_timeline, load_words, audio_args, big_of, ease_in  # noqa: E402
from render_video import lyric_lines, probe_duration  # noqa: E402

W, H, FPS = 1080, 1920, 30
CX = 540
SAFE_T, SAFE_B, SAFE_R = 190, 1548, 930      # ショートの画面で、文字を置いてよい範囲
GROUND = 1128                                # 主役の足もと
FIG = 770                                    # 主役の「立った高さ」のめやす(px)
HERO_MAX = (1060, 930)                       # 主役の絵が入る枠(道具ふくむ)
IMPACT = (CX, 760)                           # 最後の打球が画面に当たる場所
PIERCE, PIERCE_LEAD, WIPE, HOLD = 0.26, 0.34, 0.44, 0.09
B_HOLD = 0.55                                # b の絵を見せる長さ
NUM_BIG, NUM_REST_Y, NUM_REST_K = 0.42, 1066, 0.52   # 歌われた数字: 大きく見せる秒 / そのあと落ち着く高さ / そのときの大きさ
POP_Y, LYRIC_Y = 1352, 1180                   # 能力の札が大きく出る場所(下の一覧の上)、歌詞の行
GRID_X, GRID_Y, GRID_W = 40, 1232, 890       # 特殊能力の一覧
CELL_H, GOLD_H, GAP = 56, 66, 7
BLUE, RED = (36, 112, 240), (226, 52, 64)
RANK_COL = {"S": (255, 205, 60), "A": (255, 92, 122), "B": (255, 150, 56), "C": (240, 214, 72), "D": (96, 204, 116),
            "E": (72, 164, 236), "F": (134, 144, 176), "G": (120, 122, 132)}
SHORT = {"代打": "代", "先発": "先", "中継ぎ": "継", "抑え": "抑"}


def rank(v):
    for r, lo in (("S", 95), ("A", 85), ("B", 75), ("C", 65), ("D", 55), ("E", 45), ("F", 35)):
        if v >= lo:
            return r
    return "G"


def zoom(img, z, center=(CX, H / 2)):
    if z <= 1.004:
        return img
    w, h = W / z, H / z
    x0 = clamp(center[0] - w / 2, 0, W - w)
    y0 = clamp(center[1] - h / 2, 0, H - h)
    return img.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + w, y0 + h))


def draw_ball(img, x, y, r):
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([x - r - 5, y - r - 5, x + r + 5, y + r + 5], fill=INK + (255,))
    d.ellipse([x - r, y - r, x + r, y + r], fill=(252, 250, 244, 255))
    if r >= 12:
        wd = max(2, int(r * 0.07))
        d.arc([x - r * 1.75, y - r * 0.95, x - r * 0.35, y + r * 0.95], -58, 58, fill=HOT + (255,), width=wd)
        d.arc([x + r * 0.35, y - r * 0.95, x + r * 1.75, y + r * 0.95], 122, 238, fill=HOT + (255,), width=wd)


def fade(spr, alpha):
    if alpha >= 0.99:
        return spr
    spr = spr.copy()
    spr.putalpha(spr.getchannel("A").point(lambda v: int(v * alpha)))
    return spr


# ------------------------------------------------------------------ 背景(縦長の夜の球場)
class VStage:
    def __init__(self, seed=7):
        self.cache = {}
        rnd = random.Random(seed)
        self.sparks = [(rnd.randint(0, W), rnd.randint(450, 800), rnd.random() * 10, rnd.random()) for _ in range(170)]
        self.lines = self._speedlines()

    def base(self, color, accent=None, tray=False, dim=0.0):
        key = (rgb(color), rgb(accent) if accent else None, tray, dim)
        if key in self.cache:
            return self.cache[key]
        c = rgb(color)
        img = Image.new("RGB", (W, H))
        d = ImageDraw.Draw(img, "RGBA")
        top, bot = mix((5, 7, 18), c, 0.16), mix((16, 24, 52), c, 0.52)
        for y in range(0, 640, 2):
            d.rectangle([0, y, W, y + 2], fill=mix(top, bot, y / 640))
        rnd = random.Random(3)
        for _ in range(110):
            x, y = rnd.randint(0, W), rnd.randint(0, 400)
            d.ellipse([x, y, x + 2, y + 2], fill=(255, 255, 255, rnd.randint(40, 150)))
        stand = mix((20, 22, 36), c, 0.24)
        for i, (y0, y1) in enumerate(((440, 570), (550, 690), (670, 810))):          # 客席
            col = mix(stand, (0, 0, 0), 0.12 * i)
            d.polygon([(0, y0 + 60), (W * 0.25, y0 + 16), (W * 0.5, y0), (W * 0.75, y0 + 16), (W, y0 + 60), (W, y1 + 70), (0, y1 + 70)],
                      fill=col)
            for _ in range(2100):
                x = rnd.randint(0, W)
                yy = y0 + 12 + 60 * abs(x / W - 0.5) ** 1.6 * 2.6 + rnd.randint(8, y1 - y0)
                tone = rnd.choice([(235, 235, 240), c, mix(c, (255, 255, 255), 0.5), (120, 130, 150), GOLD])
                d.ellipse([x, yy, x + 6, yy + 6], fill=mix(col, tone, rnd.uniform(0.25, 0.7)))
        d.rectangle([0, 808, W, 872], fill=mix((14, 30, 40), c, 0.55))                # フェンス
        d.rectangle([0, 808, W, 817], fill=mix(GOLD, c, 0.2))
        d.rectangle([0, 866, W, 872], fill=(10, 14, 20))
        g1, g2 = (36, 116, 72), (46, 134, 82)                                         # グラウンド
        d.rectangle([0, 872, W, H], fill=g1)
        vx, vy = W / 2, 640
        for k in range(-12, 13, 2):
            xa, xb = vx + k * 110, vx + (k + 1) * 110
            t0 = (872 - vy) / (H + 300 - vy)
            d.polygon([(vx + (xa - vx) * t0 * 2.2, 872), (vx + (xb - vx) * t0 * 2.2, 872),
                       (vx + (xb - vx) * 2.2, H + 300), (vx + (xa - vx) * 2.2, H + 300)], fill=g2)
        d.ellipse([CX - 880, GROUND - 78, CX + 880, GROUND + 560], fill=(172, 118, 80))      # 土
        d.ellipse([CX - 880, GROUND - 78, CX + 880, GROUND + 560], outline=(238, 230, 214), width=7)
        glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        for x in (150, 930):                                                          # 照明塔
            d.rectangle([x - 7, 170, x + 7, 470], fill=(30, 34, 46))
            d.rounded_rectangle([x - 92, 100, x + 92, 176], radius=10, fill=(40, 44, 58))
            for i in range(6):
                for j in range(2):
                    cx, cy = x - 72 + i * 29, 122 + j * 30
                    d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=(255, 252, 235))
            gd.ellipse([x - 340, -170, x + 340, 430], fill=(255, 246, 214, 110))
            gd.polygon([(x - 70, 160), (x + 70, 160), (x + 520, H), (x - 520, H)], fill=(255, 246, 214, 14))
        if accent:                                                                    # 主役の後ろの光
            a = rgb(accent)
            gd.ellipse([CX - 470, 300, CX + 470, 1120], fill=mix(a, (255, 255, 255), 0.25) + (120,))
            for k in range(14):
                ang = math.radians(-90 + (k - 6.5) * 17)
                gd.polygon([(CX, 760), (CX + math.cos(ang - 0.045) * 1500, 760 + math.sin(ang - 0.045) * 1500),
                            (CX + math.cos(ang + 0.045) * 1500, 760 + math.sin(ang + 0.045) * 1500)], fill=a + (34,))
        glow = glow.filter(ImageFilter.GaussianBlur(54))
        img.paste(glow, (0, 0), glow)
        vig = Image.new("L", (W // 8, H // 8), 0)
        ImageDraw.Draw(vig).ellipse([-30, -40, W // 8 + 30, H // 8 + 40], fill=255)
        vig = vig.filter(ImageFilter.GaussianBlur(24)).resize((W, H))
        img = Image.composite(img, Image.new("RGB", (W, H), (4, 6, 14)), vig.point(lambda v: int(120 + v * 135 / 255)))
        if tray:                                                                      # 下の一覧の受け皿(暗い板)
            tr = Image.new("L", (1, H), 0)
            for y in range(H):
                tr.putpixel((0, y), int(232 * clamp((y - GROUND - 10) / 70)))
            img.paste(Image.new("RGB", (W, H), mix((8, 10, 20), c, 0.10)), (0, 0), tr.resize((W, H)))
            d = ImageDraw.Draw(img, "RGBA")
            for k in range(-6, 30):
                x0 = k * 90
                d.polygon([(x0, H), (x0 + 36, H), (x0 + 36 + 420, GROUND + 60), (x0 + 420, GROUND + 60)], fill=c + (26,))
            d.line([(0, GRID_Y - 14), (W, GRID_Y - 14)], fill=mix(rgb(accent or GOLD), (255, 255, 255), 0.3) + (150,), width=3)
        if dim:
            img = Image.blend(img, Image.new("RGB", (W, H), (4, 5, 12)), dim)
        self.cache[key] = img
        return img

    def frame(self, color, t, pulse=0.0, accent=None, tray=False, dim=0.0):
        img = self.base(color, accent, tray, dim).copy()
        d = ImageDraw.Draw(img, "RGBA")
        for x, y, ph, sp in self.sparks:                     # 客席のフラッシュ
            v = math.sin(t * (2.0 + sp * 5.0) + ph * 6.28)
            if v > 0.93:
                r = 3 + int((v - 0.93) * 90)
                d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 190))
                d.line([x - r * 3, y, x + r * 3, y], fill=(255, 255, 255, 120), width=1)
                d.line([x, y - r * 3, x, y + r * 3], fill=(255, 255, 255, 120), width=1)
        if pulse > 0.02:
            d.rectangle([0, 0, W, GROUND + 10 if tray else H], fill=(255, 250, 225, int(24 * pulse)))
        return img

    def _speedlines(self, n=5):
        out = []
        for k in range(n):
            rnd = random.Random(40 + k)
            img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            a = 0.0
            while a < 360:
                wdt = rnd.uniform(0.5, 2.4)
                r0 = rnd.uniform(400, 600)
                ar = math.radians(a)
                d.polygon([(W / 2 + math.cos(ar) * r0 * 0.8, H / 2 + math.sin(ar) * r0),
                           (W / 2 + math.cos(math.radians(a - wdt)) * 2300, H / 2 + math.sin(math.radians(a - wdt)) * 2300),
                           (W / 2 + math.cos(math.radians(a + wdt)) * 2300, H / 2 + math.sin(math.radians(a + wdt)) * 2300)],
                          fill=(255, 255, 255, 235))
                a += rnd.uniform(3.0, 8.5)
            out.append(img)
        return out

    def speed(self, frame, k, alpha=1.0, center=None):
        spr = fade(self.lines[k % len(self.lines)], alpha)
        ox, oy = (0, 0) if center is None else (int(center[0] - W / 2), int(center[1] - H / 2))
        frame.paste(spr, (ox, oy), spr)


def ground_shadow(frame, cx, y, w, alpha=110):
    d = ImageDraw.Draw(frame, "RGBA")
    d.ellipse([cx - w, y - w * 0.13, cx + w, y + w * 0.13], fill=(20, 12, 8, alpha))


# ------------------------------------------------------------------ 選手の絵
def generic_figure(fig, color=(10, 12, 20)):
    """だれでもない人形の影(まだ出ていない人・絵が無い人のかわり)"""
    k = fig / 700.0
    img = Image.new("RGBA", (int(430 * k), int(720 * k)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    col = rgb(color) + (255,)

    def E(x0, y0, x1, y1):
        d.ellipse([x0 * k, y0 * k, x1 * k, y1 * k], fill=col)

    def R(x0, y0, x1, y1, r=30):
        d.rounded_rectangle([x0 * k, y0 * k, x1 * k, y1 * k], radius=r * k, fill=col)
    E(60, 20, 370, 330)                       # 頭
    R(40, 110, 330, 170, 24)                  # 帽子のつば
    R(110, 300, 320, 560, 60)                 # 体
    R(60, 330, 140, 500, 36)                  # 腕
    R(290, 330, 370, 500, 36)
    R(110, 520, 200, 690, 30)                 # 脚
    R(230, 520, 320, 690, 30)
    R(80, 660, 210, 716, 26)                  # 靴
    R(220, 660, 350, 716, 26)
    return img


def head_center(img, fig):
    """頭の中心の高さ(px)の見当。細い物(バット・腕・脚)を削ると、いちばん幅の広いかたまりが頭"""
    q = 4
    al = img.getchannel("A").resize((max(1, img.width // q), max(1, img.height // q)), Image.BILINEAR)
    k = max(3, int(fig * 0.11 / q) | 1)
    rows = (np.asarray(al.filter(ImageFilter.MinFilter(k))) > 128).sum(axis=1)
    if rows.max() == 0:
        return img.height * 0.3
    ys = np.nonzero(rows >= rows.max() * 0.8)[0]
    top = ys[0]
    run = [y for y in ys if y - top < fig * 0.5 / q]          # いちばん上の広いかたまりだけ
    return float(np.mean(run)) * q


class Sprites:
    """切り抜いた選手の絵を読んで、大きさと足もとをそろえる"""

    def __init__(self, ep_dir, allow=("approved",)):
        self.dir = os.path.join(ep_dir, "sprites")
        p = os.path.join(ep_dir, "sprites.json")
        self.plan = {x["id"]: x for x in json.load(open(p, encoding="utf-8"))["shots"]} if os.path.exists(p) else {}
        self.allow, self.raw_cache, self.cache = allow, {}, {}
        self.mock, self.missing, self.unchecked = False, set(), False

    def usable(self, sid):
        """その絵を使ってよいか。完成品は目視で合格(approved)した絵だけ。進行表が無いフォルダは、ある絵をそのまま使う"""
        shot = self.plan.get(sid) or {}
        ok = os.path.exists(os.path.join(self.dir, sid + ".png")) and (not self.plan or shot.get("status") in self.allow)
        return ok, shot

    def scan(self, n):
        """書き出す前に全員ぶんを調べる(仮の絵・絵が無い人・目視前の絵が混じるかを、1コマ目から分かるようにする)"""
        for i in range(n):
            if not self.usable(f"{i + 1:02d}a")[0]:
                self.missing.add(i)
            for pose in "abc":
                ok, shot = self.usable(f"{i + 1:02d}{pose}")
                if ok:
                    self.mock = self.mock or bool(shot.get("mock"))
                    self.unchecked = self.unchecked or (bool(self.plan) and shot.get("status") != "approved")

    def warning(self):
        """公開に使えない絵が混じっているときの、画面に出す一言(無ければ空)"""
        if self.mock:
            return "仮の絵(試験用・公開不可)"
        if self.missing or self.unchecked:
            return "検品前の絵あり(試し見用・公開不可)"
        return ""

    def raw(self, sid):
        if sid not in self.raw_cache:
            ok, shot = self.usable(sid)
            spr = None
            if ok:
                spr = Image.open(os.path.join(self.dir, sid + ".png")).convert("RGBA")
                if shot.get("flip"):
                    spr = ImageOps.mirror(spr)
            self.raw_cache[sid] = (spr, shot)
        return self.raw_cache[sid]

    def has(self, i, pose):
        return self.raw(f"{i + 1:02d}{pose}")[0] is not None

    def get(self, i, pose, fig=FIG, away=1, pitcher=False, edge=True):
        """dict(img=絵, ax=足もとの中心x, h=高さ, hit=(x,y) 打点, pose=実際に使った絵, missing=絵が無い)"""
        use = pose if self.has(i, pose) else ("a" if self.has(i, "a") else None)
        key = (i, use, int(fig), edge)
        if key in self.cache:
            return self.cache[key]
        if use is None:
            self.missing.add(i)
            g = generic_figure(fig)
            out = dict(img=g, ax=g.width / 2, h=g.height, hit=(g.width / 2 + away * g.width * 0.4, g.height * 0.45),
                       pose=None, missing=True, head=g.height * 0.25)
            self.cache[key] = out
            return out
        spr, shot = self.raw(f"{i + 1:02d}{use}")
        src_h = (shot.get("src") or [0, spr.height / 0.80])[1]
        k = fig / (0.72 * src_h) * float(shot.get("scale", 1.0))
        lim = (HERO_MAX[0] * fig / FIG, HERO_MAX[1] * fig / FIG)
        k = min(k, lim[0] / spr.width, lim[1] / spr.height)
        img = spr.resize((max(1, int(spr.width * k)), max(1, int(spr.height * k))), Image.LANCZOS)
        if edge:                                   # 白いふち(背景から浮かせる)
            img = outline_sprite(img, max(2, int(4 * fig / FIG)), (255, 255, 255))
        al = np.asarray(img.getchannel("A"), dtype=np.float32)
        cols = al[int(al.shape[0] * 0.55):].sum(axis=0)       # 足もと(下半分)の重心を、立ち位置にする
        ax = float((cols * np.arange(len(cols))).sum() / max(1.0, cols.sum()))
        head = shot.get("head")                    # 頭の中心の高さ(絵の中の割合)。無ければ形から見当をつける
        head_y = head * img.height if head else head_center(img, fig)
        hit = shot.get("hit")
        if hit:
            hp = (hit[0] * img.width, hit[1] * img.height)
        elif pitcher:
            hp = (clamp(ax + away * img.width * 0.36, 20, img.width - 20), img.height * 0.30)
        else:
            hp = (clamp(ax + away * img.width * 0.38, 20, img.width - 20), img.height * 0.52)
        out = dict(img=img, ax=ax, h=img.height + float(shot.get("dy", 0)) * k, hit=hp, pose=use, missing=False, head=head_y)
        self.cache[key] = out
        return out


# ------------------------------------------------------------------ 札と文字の絵
@functools.lru_cache(maxsize=512)
def plate_big(name, basis, kind, size=46):
    """特殊能力の札(大)。上の段に名前、下の段に根拠の数字。青=強み / 赤=弱点 / 金=決め手"""
    gold = kind == "gold"
    if gold:
        size = int(size * 1.14)
    fill = {"plus": BLUE, "minus": RED}.get(kind, GOLD)
    ink = INK if gold else (255, 255, 255)
    nm = text_sprite(name, "dela", size, ink, stroke=0 if gold else 5, stroke_fill=mix(fill, (0, 0, 0), 0.55))
    bs = text_sprite(basis, "black", int(size * 0.64), PAPER) if basis else None
    mark = {"plus": "▲", "minus": "▼"}.get(kind, "★")
    mk = text_sprite(mark, "black", int(size * 0.62), fill if not gold else INK)
    chip = int(size * 1.25)
    pad = int(size * 0.44)
    sl = int(size * 0.34)
    w = max(chip + nm.width + pad * 2, (bs.width + pad * 2 + sl) if bs else 0)
    h1 = int(size * 1.5)
    h2 = int(size * 1.02) if bs else 0
    m = 18
    img = Image.new("RGBA", (w + sl + m * 2 + 14, h1 + h2 + m * 2 + 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x0, y0, x1, y1, y2 = m, m, m + w, m + h1, m + h1 + h2

    def para(xa, ya, xb, yb, grow=0, dx=0, dy=0):
        ka = sl * (y2 - ya) / max(1, y2 - y0)
        kb = sl * (y2 - yb) / max(1, y2 - y0)
        return [(xa + ka - grow + dx, ya - grow + dy), (xb + ka + grow + dx, ya - grow + dy),
                (xb + kb + grow + dx, yb + grow + dy), (xa + kb - grow + dx, yb + grow + dy)]
    d.polygon(para(x0, y0, x1, y2, 9, 9, 12), fill=(0, 0, 0, 120))
    d.polygon(para(x0, y0, x1, y2, 9), fill=(255, 255, 255, 255))
    d.polygon(para(x0, y0, x1, y2, 4), fill=INK + (255,))
    d.polygon(para(x0, y0, x1, y1), fill=fill + (255,))
    d.polygon(para(x0, y0, x1, y0 + int(h1 * 0.34)), fill=mix(fill, (255, 255, 255), 0.30) + (255,))      # つや
    if h2:
        d.polygon(para(x0, y1, x1, y2), fill=mix(INK, fill, 0.16) + (255,))
    cx, cy = x0 + sl * 0.8 + chip * 0.5, y0 + h1 / 2
    r = int(size * 0.50)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(INK if not gold else PAPER) + (255,))
    img.paste(mk, (int(cx - mk.width / 2), int(cy - mk.height / 2 - (1 if kind != "minus" else -2))), mk)
    img.paste(nm, (int(x0 + sl * 0.8 + chip), int(cy - nm.height / 2)), nm)
    if bs is not None:
        img.paste(bs, (int(x0 + pad + sl * 0.2), int(y1 + h2 / 2 - bs.height / 2)), bs)
    return img.crop(img.getbbox())


@functools.lru_cache(maxsize=512)
def plate_small(name, kind, w, h):
    """一覧に並ぶ札(小)。名前だけ"""
    gold = kind == "gold"
    fill = {"plus": BLUE, "minus": RED}.get(kind, GOLD)
    img = Image.new("RGBA", (w + 8, h + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cut = 14
    body = [(cut, 0), (w, 0), (w, h - cut), (w - cut, h), (0, h), (0, cut)]
    d.polygon([(x + 5, y + 6) for x, y in body], fill=(0, 0, 0, 130))
    d.polygon(body, fill=fill + (255,))
    d.polygon([(cut, 0), (w, 0), (w, int(h * 0.36)), (0, int(h * 0.36)), (0, cut)], fill=mix(fill, (255, 255, 255), 0.24) + (255,))
    tab = h + 4
    d.polygon([(cut, 0), (tab, 0), (tab - 12, h), (0, h), (0, cut)], fill=mix(fill, (0, 0, 0), 0.52 if not gold else 0.78) + (255,))
    d.line(body + body[:1], fill=(255, 255, 255, 235), width=3)
    mark = {"plus": "▲", "minus": "▼"}.get(kind, "★")
    mk = text_sprite(mark, "black", int(h * 0.50), (255, 255, 255) if not gold else GOLD)
    img.paste(mk, (int(tab / 2 - 4 - mk.width / 2), int(h / 2 - mk.height / 2)), mk)
    size = int(h * 0.72)
    ink = INK if gold else (255, 255, 255)

    def make(sz):
        return text_sprite(name, "dela", sz, ink, stroke=0 if gold else 4, stroke_fill=mix(fill, (0, 0, 0), 0.6))
    nm = make(size)
    while nm.width > w - tab - 16 and size > 18:
        size -= 2
        nm = make(size)
    img.paste(nm, (int(tab + 8), int(h / 2 - nm.height / 2)), nm)
    return img


@functools.lru_cache(maxsize=64)
def big_sprite(num, unit, prefix):
    """歌われた数字(選手の前に大きく出す)"""
    n = text_sprite(num, "dela", 216, GOLD, stroke=17, shadow=11)
    u = text_sprite(unit, "dela", 88, PAPER, stroke=12, shadow=7) if unit else None
    p = text_sprite(prefix, "dela", 70, PAPER, stroke=10, shadow=6) if prefix else None
    top = int(p.height * 0.66) if p else 0
    w = n.width + (u.width - 8 if u else 0)
    img = Image.new("RGBA", (w, n.height + top), (0, 0, 0, 0))
    img.alpha_composite(n, (0, top))
    if u:
        img.alpha_composite(u, (n.width - 8, top + n.height - u.height - 10))
    if p:
        img.alpha_composite(p, (6, 0))
    return img


@functools.lru_cache(maxsize=64)
def chip_sprite(text, size, fill, ink=INK):
    s = text_sprite(text, "dela", int(size * 0.60), ink)
    r = size // 2
    img = Image.new("RGBA", (size + 10, size + 10), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([0, 0, size + 9, size + 9], fill=INK + (255,))
    d.ellipse([5, 5, size + 4, size + 4], fill=rgb(fill) + (255,))
    img.alpha_composite(s, (int(5 + r - s.width / 2), int(5 + r - s.height / 2)))
    return img


@functools.lru_cache(maxsize=64)
def rank_chip(label, value, w=192, h=58):
    """独自評価の1項目(名前とランクの文字)"""
    r = rank(value)
    img = Image.new("RGBA", (w + 6, h + 6), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([4, 5, w + 4, h + 5], radius=12, fill=(0, 0, 0, 120))
    d.rounded_rectangle([0, 0, w, h], radius=12, fill=INK + (232,), outline=PAPER + (235,), width=3)
    d.rounded_rectangle([w - h + 3, 3, w - 3, h - 3], radius=10, fill=RANK_COL[r] + (255,))
    lt = text_sprite(r, "dela", int(h * 0.66), INK)
    img.paste(lt, (int(w - h / 2 - lt.width / 2), int(h / 2 - lt.height / 2)), lt)
    size = 30
    lb = text_sprite(label, "black", size, PAPER)
    while lb.width > w - h - 18 and size > 18:
        size -= 2
        lb = text_sprite(label, "black", size, PAPER)
    img.paste(lb, (int((w - h) / 2 - lb.width / 2 + 2), int(h / 2 - lb.height / 2)), lb)
    return img


NOTE_SIZE, NOTE_W = 24, 250                    # 注記(独自評価)の字の大きさと、1行の幅の上限


@functools.lru_cache(maxsize=8)
def note_lines(text):
    """注記を、評価の文字の列におさまる幅で2行までに分ける(改行が書いてあれば、そこで分ける)"""
    if "\n" in text:
        return tuple(x.strip() for x in text.split("\n") if x.strip())
    if text_width(text, "black", NOTE_SIZE) <= NOTE_W:
        return (text,)
    mid = len(text) / 2
    cands = [i + 1 for i, ch in enumerate(text[:-1]) if ch in "、。はのをたでが・ "] or [int(mid)]
    k = min(cands, key=lambda i: (abs(i - mid), -i))
    return (text[:k].strip(), text[k:].strip())


def band(img, y0, y1, color, u=1.0, slant=50, alpha=238):
    if u <= 0:
        return
    x1 = -100 + (W + 300) * clamp(u)
    d = ImageDraw.Draw(img, "RGBA")
    d.polygon([(-100, y0), (x1 + slant, y0), (x1 - slant, y1), (-100, y1)], fill=rgb(color) + (alpha,))
    d.line([(-100, y0), (x1 + slant, y0)], fill=PAPER + (alpha,), width=6)
    d.line([(-100, y1), (x1 - slant, y1)], fill=INK + (alpha,), width=6)


class VSlot:
    def __init__(self, i, d):
        self.i, self.d = i, d
        self.label, self.pos_full, self.name = d["label"], d.get("pos_full", ""), d["name"]
        ch = d.get("chara") or {}
        role = ch.get("role") or ("pitcher" if self.label in ("先発", "中継ぎ", "抑え") else "batter")
        self.pitcher = role == "pitcher"
        self.hand = ch.get("hand") or (d.get("visual") or {}).get("hand", "R")
        self.away = -1 if self.hand == "L" else 1          # 絵の中で、相手がいる向き(左打者は左)
        self.color = rgb(d.get("color") or "#1B2A5C")
        self.accent = rgb(d.get("accent") or GOLD)
        if lum(self.accent) < 70:
            self.accent = mix(self.accent, (255, 255, 255), 0.35)
        ab = list(d.get("abilities") or [])[:8]
        self.normal = [a for a in ab if a.get("kind") != "gold"]
        self.gold = next((a for a in ab if a.get("kind") == "gold"), None)
        self.abilities = self.normal + ([self.gold] if self.gold else [])      # 決め手は最後に出す
        self.params = d.get("params") or {}
        self.order = self.label[:-1] if self.label.endswith("番") else ""
        self.short = self.order or SHORT.get(self.label, self.label[:1])
        self.key_text = d.get("key_text") or str(d.get("key") or "")


# ------------------------------------------------------------------ 描く人
class Renderer:
    def __init__(self, ep, ep_dir, secs, dur, beat=0.43, beat0=0.0, allow=("approved",)):
        self.ep, self.secs, self.dur, self.beat, self.beat0 = ep, secs, dur, beat, beat0
        self.slots = [VSlot(i, d) for i, d in enumerate(ep["slots"])]
        self.spr = Sprites(ep_dir, allow)
        self.spr.scan(len(self.slots))
        self.warn = self.spr.warning()
        self.stage = VStage()
        self.theme = rgb(ep.get("team_color", "#12324A"))
        self.note = ep.get("ability_note_short", "能力は成績をもとにした独自評価(非公式)")
        self.cache = {}
        self.spots = self.make_spots()
        for sec in secs:
            if sec["kind"] == "slot":
                self.prep_slot(sec)

    def pulse(self, t):
        return max(0.0, 1.0 - ((t - self.beat0) % self.beat) / self.beat * 4)

    def hero(self, s, pose, fig=FIG, edge=True):
        return self.spr.get(s.i, pose, fig, s.away, s.pitcher, edge)

    def shade(self, s, pose, fig=FIG):
        key = ("sil", s.i, pose, int(fig))
        if key not in self.cache:
            self.cache[key] = silhouette(self.hero(s, pose, fig, edge=False)["img"], (8, 10, 18), (130, 150, 200))
        return self.cache[key]

    # ---------------------------------------------------------- 1人ずつの場面
    def prep_slot(self, sec):
        s = self.slots[sec["slot"]]
        t0 = sec["t0"]
        cue = sec["lines"][0]["toks"]
        length = sec["t1"] - t0
        sec["t_order"] = cue[0]["t0"] - t0
        sec["t_pos"] = cue[1]["t0"] - t0 if len(cue) >= 3 else None
        sec["t_rev"] = cue[-1]["t0"] - t0 if len(cue) >= 2 else 0.3
        sec["t_cue1"] = sec["lines"][0]["t1"] - t0
        bigs = []
        for ln in sec["lines"][1:]:
            for j, tk in enumerate(ln["toks"]):
                b = big_of(ln["disp"], j)
                if b:
                    bigs.append((tk["t0"] - t0, ln["t1"] - t0, b))
        if not bigs and s.d.get("key") and len(sec["lines"]) > 1:
            ln = sec["lines"][1]
            key = str(s.d["key"])
            bigs.append((ln["t0"] - t0 + 0.25, sec["lines"][-1]["t1"] - t0 - 0.6,
                         dict(num=key, unit=s.d.get("key_unit", ""), prefix=s.d.get("key_label", "打率" if key.startswith(".") else ""))))
        sec["bigs"] = bigs
        sec["num_y"] = {}
        final = length - PIERCE_LEAD
        swings = []
        for tb, _, _ in bigs:                    # 数字が歌われる所で打つ(投げる)。間は2.3秒以上あける
            if tb < sec["t_rev"] + 0.8 or final - tb < 2.3 or (swings and tb - swings[-1] < 2.3):
                continue
            swings.append(tb)
        if final > sec["t_rev"] + 0.8:
            swings.append(final)
        sec["swings"], sec["final"] = swings, final
        # 絵の切りかえ表: [(時刻, どの絵)]
        plan = [(0.0, "a")]
        mids = [h for h in swings if h != final]
        for h in mids:
            nxt = min([x for x in swings if x > h] + [length])
            plan.append((h, "b"))
            c_end = min(h + B_HOLD + 1.5, nxt - 0.55)
            if c_end - (h + B_HOLD) > 0.5:
                plan += [(h + B_HOLD, "c"), (c_end, "a")]
            else:
                plan.append((h + B_HOLD, "a"))
        if not mids and final - sec["t_cue1"] > 2.3:           # 途中で打たない人も、決めの絵を1回見せる
            c0 = sec["t_cue1"] + (final - sec["t_cue1"]) * 0.42
            plan += [(c0, "c"), (min(c0 + 1.1, final - 0.55), "a")]
        if final in swings:
            plan.append((final, "b"))
        sec["plan"] = sorted(plan)
        n = len(s.abilities)
        ta = max(sec["t_rev"] + 0.5, sec["t_cue1"] + 0.14)        # 札は、名乗りの大きな文字が消えてから
        step = clamp((length - 0.95 - ta) / max(1, n - 1), 0.26, 0.75) if n > 1 else 0.5
        sec["tags"] = [ta + i * step for i in range(n)]
        sec["pop"] = clamp(step * 0.86, 0.22, 0.62)

    def pose_at(self, sec, tl):
        cur, since, prev = "a", tl, None
        for tt, p in sec["plan"]:
            if tl >= tt:
                prev, cur, since = cur, p, tl - tt
        return cur, since, prev

    def grid_cells(self, s):
        """特殊能力の札が並ぶ場所: [(x, y, w, h)]。決め手(金)は上の段いっぱい"""
        cells = []
        cw = (GRID_W - GAP) // 2
        y = GRID_Y + (GOLD_H + GAP if s.gold else 0)
        for k in range(len(s.normal)):
            cells.append((GRID_X + (k % 2) * (cw + GAP), y + (k // 2) * (CELL_H + GAP), cw, CELL_H))
        if s.gold:
            cells.append((GRID_X, GRID_Y, GRID_W, GOLD_H))
        return cells

    def header(self, s):
        """上の名札(1段): 打順と守備位置、名前"""
        key = ("head", s.i)
        if key in self.cache:
            return self.cache[key]
        chip = text_sprite(s.label, "dela", 52, INK)
        pos = text_sprite(s.pos_full, "black", 34, INK) if s.pos_full else None
        size = 64
        name = text_sprite(s.name, "dela", size, PAPER)
        w1 = 28 + chip.width + (14 + pos.width if pos else 0) + 30
        while w1 + name.width + 70 > W - 50 and size > 36:
            size -= 4
            name = text_sprite(s.name, "dela", size, PAPER)
        w = w1 + name.width + 64
        h, sl = 96, 30
        img = Image.new("RGBA", (w + sl + 40, h + 30), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.polygon([(-20, 12), (w + sl + 12, 12), (w + 12, h + 22), (-20, h + 22)], fill=(0, 0, 0, 120))
        d.polygon([(-20, 0), (w + sl + 6, 0), (w + 6, h + 10), (-20, h + 10)], fill=PAPER + (255,))
        d.polygon([(-20, 6), (w + sl - 2, 6), (w, h + 4), (-20, h + 4)], fill=INK + (255,))
        d.polygon([(-20, h - 8), (w + 4, h - 8), (w, h + 4), (-20, h + 4)], fill=s.accent + (255,))
        d.polygon([(-20, 6), (w1 + 24, 6), (w1 - 4, h + 4), (-20, h + 4)], fill=GOLD + (255,))
        img.alpha_composite(chip, (24, int(6 + (h - 2) / 2 - chip.height / 2)))
        if pos:
            img.alpha_composite(pos, (24 + chip.width + 14, int(6 + (h - 2) / 2 - pos.height / 2 + 6)))
        img.alpha_composite(name, (w1 + 34, int(6 + (h - 10) / 2 - name.height / 2)))
        self.cache[key] = img
        return img

    def draw_slot(self, sec, t):
        s = self.slots[sec["slot"]]
        tl = t - sec["t0"]
        rev = tl - sec["t_rev"]
        img = self.stage.frame(s.color, t, self.pulse(t), s.accent if rev >= 0 else None, tray=True, dim=0.0 if rev >= 0 else 0.32)
        swings = sec["swings"]
        d = ImageDraw.Draw(img, "RGBA")

        # 選手の絵
        pose, since, prev = self.pose_at(sec, tl)
        frozen = any(h <= tl < h + HOLD for h in swings)
        sp = self.hero(s, pose)
        spr = sp["img"]
        x = CX + (5 * math.sin(t * 2.1) if rev < 0 else 0)
        y = GROUND - (0 if frozen else 7 * self.pulse(t))
        scale = 1.0
        if rev >= 0 and since < 0.13 and not frozen and prev is not None:      # 絵が切りかわった瞬間、ぽんと弾む
            scale = 1.0 + 0.06 * (1 - ease_out(since / 0.13))
        ground_shadow(img, CX, GROUND + 8, 250)
        if rev < 0:
            spr = self.shade(s, pose)
        elif rev < 0.13:                           # 名前が歌われた瞬間、白く光ってから色がつく
            white = Image.new("RGBA", spr.size, (255, 255, 255, 0))
            white.putalpha(spr.getchannel("A"))
            spr = Image.blend(white, spr, rev / 0.13)
        if rev >= 0 and pose == "b" and since < 0.09 and prev is not None:    # 動きの残像(前の絵をうすく)
            gp = self.hero(s, prev)
            gh = fade(gp["img"], 0.38 * (1 - since / 0.09))
            img.paste(gh, (int(x - gp["ax"] - s.away * 46), int(y - gp["h"])), gh)
        if scale != 1.0:
            spr2 = spr.resize((int(spr.width * scale), int(spr.height * scale)), Image.BILINEAR)
            img.paste(spr2, (int(x - sp["ax"] * scale), int(y - sp["h"] * scale)), spr2)
        else:
            img.paste(spr, (int(x - sp["ax"]), int(y - sp["h"])), spr)
        if sp["missing"]:
            put(img, text_sprite("画像待ち", "black", 44, GOLD, stroke=8), CX, GROUND - 330)
        if 0 <= rev < 0.32:
            self.stage.speed(img, int(t * FPS), 0.55 * (1 - rev / 0.32), (CX, 660))

        # 打った(投げた)瞬間
        z, zc = 1.0, (CX, 720)
        if 0 <= rev < 0.2:
            z = 1 + 0.035 * (1 - ease_out(rev / 0.2))
        for h in swings:
            dt = tl - h
            if dt < 0:
                continue
            b = self.hero(s, "b")
            hp = (CX - b["ax"] + b["hit"][0], GROUND - b["h"] + b["hit"][1])
            last = h == sec["final"]
            if dt < 0.30:
                self.stage.speed(img, int(t * FPS), 0.6 * (1 - dt / 0.30), hp)
                z = max(z, 1 + 0.06 * (1 - ease_out(dt / 0.24)))
                zc = (CX * 0.6 + hp[0] * 0.4, 700)
            if dt < 0.11:
                burst(img, hp[0], hp[1], 80 + 560 * dt, GOLD, 11, rot=t * 200)
            if dt < 0.42 and not last:             # 書き文字
                word = text_sprite("ズバッ!" if s.pitcher else "カキーン!", "reggae", 100, PAPER, stroke=13, stroke_fill=INK, shadow=8)
                u = dt / 0.12
                put(img, word, 250 if s.away < 0 else W - 250, 392, scale=0.5 + 0.5 * back_out(u, 2.2),
                    rot=8 * s.away, alpha=clamp((0.42 - dt) / 0.12))
            if last:                               # 最後の一打は、こちらへ飛んできて画面に当たる
                u = clamp((dt - HOLD) / (PIERCE_LEAD - HOLD - 0.02))
                if dt >= HOLD:
                    e = ease_in(u)
                    draw_ball(img, hp[0] + (IMPACT[0] - hp[0]) * e, hp[1] + (IMPACT[1] - hp[1]) * e, 16 + 230 * u ** 2.2)
            elif HOLD <= dt < 0.75:                # ふつうの一打は、客席へ飛んでいく
                dx, dy = s.away * (0.55 if s.pitcher else 0.5), (-0.12 if s.pitcher else -0.86)
                v = (dt - HOLD) * 2900
                bx, by = hp[0] + dx * v, hp[1] + dy * v
                d = ImageDraw.Draw(img, "RGBA")
                d.line([(hp[0] + dx * v * 0.55, hp[1] + dy * v * 0.55), (bx, by)], fill=(255, 255, 255, 150), width=10)
                draw_ball(img, bx, by, max(7, 18 - 14 * (dt - HOLD)))

        # 特殊能力: 一覧に並んだ札
        cells = self.grid_cells(s)
        pop = sec["pop"]
        flying = []
        for i, ab in enumerate(s.abilities):
            dt = tl - sec["tags"][i]
            if dt < 0:
                continue
            cx0, cy0, cw, chh = cells[i]
            small = plate_small(ab["name"], ab.get("kind", "plus"), cw, chh)
            if dt >= pop + 0.16:
                img.paste(small, (cx0, cy0), small)
            else:
                flying.append((i, ab, dt, small, (cx0, cy0, cw, chh)))

        # 歌われた数字(選手の前)
        for tb, line_end, b in reversed(sec["bigs"]):
            if tl >= tb:
                nxt = min([q[0] for q in sec["bigs"] if q[0] > tb] + [line_end + 0.5])
                a = clamp((nxt - tl) / 0.2)
                u = (tl - tb) / 0.17
                bs = big_sprite(b["num"], b["unit"], b["prefix"])
                fit = min(1.0, 940 / bs.width)
                if tb not in sec["num_y"]:         # 顔を隠さない高さ: 出ている間に使う絵のうち、頭がいちばん低い絵に合わせる
                    hy = 0.0
                    for dt in (0.02, 0.3, 0.6, 0.9, 1.2):
                        if tb + dt < min(nxt, sec["t1"] - sec["t0"]):
                            q = self.hero(s, self.pose_at(sec, tb + dt)[0])
                            hy = max(hy, GROUND - q["h"] + q["head"])
                    sec["num_y"][tb] = clamp(hy + FIG * 0.21 + 128, 830, 1000)
                v = ease(clamp((tl - tb - NUM_BIG) / 0.22))      # 大きく出たあと、足もとへ小さく下がる(体とバットを隠しつづけない)
                put(img, bs, CX, sec["num_y"][tb] + (NUM_REST_Y - sec["num_y"][tb]) * v,
                    scale=fit * (2.1 - 1.1 * back_out(u, 1.4)) * (1 - (1 - NUM_REST_K) * v), rot=-4 * (1 - v), alpha=a * min(1.0, u * 2.5))
                break

        # 特殊能力: いま出ている札(大)と、一覧へ飛んでいく札
        for i, ab, dt, small, (cx0, cy0, cw, chh) in flying:
            kind = ab.get("kind", "plus")
            big = plate_big(ab["name"], ab.get("basis", ""), kind, 46)
            fit = min(1.0, 1000 / big.width)
            px = CX + (26 if i % 2 else -26)
            if dt < pop:
                u = dt / 0.13
                if kind == "gold" and dt < 0.3:
                    burst(img, px, POP_Y, 150 + 420 * dt, PAPER, 14, rot=t * 160, inner=0.62)
                put(img, big, px, POP_Y, scale=fit * (0.4 + 0.6 * back_out(u, 2.0)), rot=(1 - ease_out(u)) * (7 if i % 2 else -7) - 1.5)
            else:                                  # 一覧のますへ、縮みながら飛ぶ
                u = ease((dt - pop) / 0.16)
                tx, ty = cx0 + cw / 2, cy0 + chh / 2
                k = small.width / big.width
                put(img, big, px + (tx - px) * u, POP_Y + (ty - POP_Y) * u, scale=fit + (k - fit) * u, alpha=1 - u * 0.75)
                put(img, small, tx + 4, ty + 4, scale=1.0 + 0.5 * (1 - u), alpha=u)

        # 上の名札と、独自評価
        dock = tl - (sec["t_cue1"] - 0.1)
        if dock > 0:
            hd = self.header(s)
            img.paste(hd, (int(-(1 - ease_out(dock / 0.3)) * hd.width), SAFE_T + 6), hd)
        left = s.away > 0                          # 相手がいない側(バットが伸びない側)に置く
        if s.params and dock > 0.1:
            for k, (lab, val) in enumerate(s.params.items()):
                u = (dock - 0.1 - k * 0.06) / 0.18
                if u <= 0:
                    continue
                rc = rank_chip(lab, val)
                off = (1 - ease_out(u)) * 260
                xx = 24 - off if left else W - 24 - rc.width + off
                img.paste(rc, (int(xx), 322 + k * 66), rc)
        if dock > 0.4:                             # 注記(独自評価)は、評価の文字のすぐ下。上の端・下の端は、ショートの画面で隠れる
            ny = 322 + len(s.params) * 66 + 20
            for k, row in enumerate(note_lines(self.note)):
                nt = text_sprite(row, "black", NOTE_SIZE, PAPER, stroke=5)
                nx = 26 + nt.width / 2 if left else W - 26 - nt.width / 2
                put(img, nt, nx, ny + k * (NOTE_SIZE + 8), alpha=0.92 * clamp((dock - 0.4) / 0.2))

        # 名乗り(打順・守備位置・名前を大きく)
        if tl < sec["t_cue1"] + 0.2:
            out = clamp((sec["t_cue1"] + 0.2 - tl) / 0.2)
            u = (tl - sec["t_order"]) / 0.16
            if u >= 0:
                if s.order:
                    a = text_sprite(s.order, "dela", 330, GOLD, stroke=20, shadow=12)
                    bb = text_sprite("番", "dela", 150, PAPER, stroke=14, shadow=8)
                    put(img, a, 190, 400, scale=2.3 - 1.3 * back_out(u, 1.3), rot=-6, alpha=out)
                    put(img, bb, 190 + a.width / 2 + bb.width / 2 - 4, 476, scale=min(1.0, 0.5 + u), rot=-6, alpha=out * min(1.0, u))
                else:
                    size = 250 if len(s.label) <= 2 else 190
                    a = text_sprite(s.label, "dela", size, GOLD, stroke=20, shadow=12)
                    put(img, a, 60 + a.width / 2, 380, scale=2.3 - 1.3 * back_out(u, 1.3), rot=-6, alpha=out)
            if sec["t_pos"] is not None and s.pos_full and tl >= sec["t_pos"]:
                u = (tl - sec["t_pos"]) / 0.16
                size = 124 if len(s.pos_full) <= 4 else 92
                p = text_sprite(s.pos_full, "dela", size, PAPER, stroke=14, shadow=8)
                put(img, p, W - 44 - p.width / 2, 262, scale=2.0 - 1.0 * back_out(u, 1.3), rot=4, alpha=out)
            if rev >= 0:
                u = rev / 0.16
                band(img, 1206, 1390, mix(s.color, s.accent, 0.35), ease_out(rev / 0.14), alpha=int(238 * out))
                size = 168
                while size > 70 and text_sprite(s.name, "dela", size, PAPER, stroke=14, shadow=8).width > 990:
                    size -= 8
                nm = text_sprite(s.name, "dela", size, PAPER, stroke=14, shadow=8)
                put(img, nm, CX, 1298, scale=1.9 - 0.9 * back_out(u, 1.2), alpha=out)
        else:
            for ln in sec["lines"][1:]:
                if ln["t0"] <= t < ln["t1"] + 0.25 and not any(o["t0"] <= t for o in sec["lines"] if o["t0"] > ln["t0"]):
                    self.lyric_line(img, ln, t)
        return zoom(img, z, zc)

    def lyric_line(self, img, ln, t, y=LYRIC_Y, maxw=1010):
        items = [(d, tk) for d, tk in zip(ln["disp"], ln["toks"]) if d]
        size = 68

        def sprites(size):
            out = []
            for d, tk in items:
                num = bool(re.match(r"^[\.\d]", d))
                out.append(text_sprite(d, "dela", int(size * (1.16 if num else 1.0)), GOLD if num else PAPER, stroke=10, shadow=6))
            return out
        sp = sprites(size)
        while size > 36 and sum(q.width for q in sp) + size * 0.26 * (len(sp) - 1) > maxw:
            size -= 4
            sp = sprites(size)
        gap = size * 0.26
        x = CX - (sum(q.width for q in sp) + gap * (len(sp) - 1)) / 2
        for spr, (d, tk) in zip(sp, items):
            u = (t - tk["t0"]) / 0.14
            if u >= 0:
                put(img, spr, x + spr.width / 2, y, scale=0.55 + 0.45 * back_out(u), alpha=min(1.0, u * 3))
            x += spr.width + gap

    # ---------------------------------------------------------- サビ(全員が集まる)
    def make_spots(self):
        """集合の立ち位置: 前から 5人・4人・4人。[(x, 足もと, 立った高さ)]"""
        n = len(self.slots)
        rows = [(5, 1410, 330), (4, 1150, 292), (4, 915, 258)]
        spots = []
        for cnt, gy, fig in rows:
            for k in range(cnt):
                spots.append((CX + (k - (cnt - 1) / 2) * (205 if cnt == 5 else 232), gy, fig))
        while len(spots) < n:
            spots.append((CX, 915, 258))
        return spots[:n]

    def draw_crowd(self, img, sec, t, nrev, chips=True):
        hop_n = max(1, nrev)
        for i in sorted(range(len(self.slots)), key=lambda k: self.spots[k][1]):
            s = self.slots[i]
            x, gy, fig = self.spots[i]
            ground_shadow(img, x, gy + 4, fig * 0.30, 90)
            if i >= nrev:                          # まだ出ていない人: だれでもない影と「?」
                key = ("gen", fig)
                if key not in self.cache:
                    self.cache[key] = silhouette(generic_figure(fig), (9, 11, 19), (120, 140, 190))
                g = self.cache[key]
                bob = 3 * math.sin(2 * math.pi * t / self.beat + i)
                img.paste(g, (int(x - g.width / 2), int(gy - g.height + bob)), g)
                q = text_sprite("?", "dela", int(fig * 0.34), GOLD, stroke=9)
                hop = max(0.0, math.sin(2 * math.pi * (t / (self.beat * 2) - i * 0.13)))
                put(img, q, x, gy - g.height * 0.72 - 14 * hop ** 3 + bob)
                continue
            sp = self.hero(s, "a", fig)
            ph = ((t - self.beat0) / self.beat - (i % hop_n) / hop_n * 2) % 2      # 順番にぴょんと跳ねる
            hop = math.sin(math.pi * ph / 0.5) * 26 * fig / 330 if ph < 0.5 else 0.0
            spr = sp["img"]
            img.paste(spr, (int(x - sp["ax"]), int(gy - sp["h"] - hop)), spr)
            if chips:
                put(img, chip_sprite(s.short, int(fig * 0.19), GOLD), max(40, x - fig * 0.30), gy - fig * 0.50 - hop)

    def hook_words(self, img, ln, t, y, max_size, maxw=1000, colors=(PAPER, GOLD), per_row=None):
        """歌詞を大きく出す。長い行は2段に分ける"""
        items = [(d, tk) for d, tk in zip(ln["disp"], ln["toks"]) if d]
        if not items:
            return y
        rows = [items]
        if per_row and len(items) > per_row:
            rows = [items[:per_row], items[per_row:]]
        yy = y
        k0 = 0
        for row in rows:
            size = max_size

            def sprites(size):
                return [text_sprite(d, "dela", size, colors[(k0 + k) % 2], stroke=max(10, size // 9), shadow=max(6, size // 16))
                        for k, (d, tk) in enumerate(row)]
            sp = sprites(size)
            while size > 56 and sum(q.width for q in sp) + size * 0.2 * (len(sp) - 1) > maxw:
                size -= 6
                sp = sprites(size)
            gap = size * 0.2
            x = CX - (sum(q.width for q in sp) + gap * (len(sp) - 1)) / 2
            for k, (spr, (d, tk)) in enumerate(zip(sp, row)):
                u = (t - tk["t0"]) / 0.15
                if u >= 0:
                    put(img, spr, x + spr.width / 2, yy, scale=2.0 - 1.0 * back_out(u, 1.3),
                        rot=(-2.5 if (k0 + k) % 2 else 2.5) * (1 - ease_out(u)) - 2, alpha=min(1.0, u * 3))
                x += spr.width + gap
            yy += size * 1.22
            k0 += len(row)
        return yy

    def ticker(self, img, t, nrev):
        """下の帯: のこりの人数と、まだ出ていない人の数字(順番はばらばら。だれの数字かは分からない)"""
        left = [s for s in self.slots[nrev:] if s.key_text]
        if not left:
            return
        y0, y1 = 1452, 1532
        d = ImageDraw.Draw(img, "RGBA")
        d.polygon([(0, y0), (W, y0 - 14), (W, y1 - 14), (0, y1)], fill=INK + (236,))
        d.line([(0, y0), (W, y0 - 14)], fill=GOLD + (255,), width=5)
        d.line([(0, y1), (W, y1 - 14)], fill=GOLD + (255,), width=5)
        rnd = random.Random(nrev * 7 + 3)
        order = left[:]
        rnd.shuffle(order)
        key = ("tick", nrev)
        if key not in self.cache:
            parts = []
            for s in order:
                parts.append(text_sprite(s.key_text, "dela", 46, GOLD))
                parts.append(text_sprite("は だれ?", "black", 30, PAPER))
                parts.append(text_sprite("◆", "black", 26, HOT))
            wsum = sum(p.width + 22 for p in parts)
            strip = Image.new("RGBA", (wsum, 70), (0, 0, 0, 0))
            xx = 0
            for p in parts:
                strip.alpha_composite(p, (xx, int(35 - p.height / 2)))
                xx += p.width + 22
            self.cache[key] = strip
        strip = self.cache[key]
        off = int((t * 190) % strip.width)
        xx = 300 - off
        while xx < W:
            if xx + strip.width > 290:
                img.paste(strip, (xx, y0 + 2), strip)
            xx += strip.width
        d = ImageDraw.Draw(img, "RGBA")
        d.polygon([(0, y0 - 6), (300, y0 - 10), (270, y1 + 2), (0, y1 + 6)], fill=GOLD + (255,))
        d.line([(300, y0 - 10), (270, y1 + 2)], fill=INK + (255,), width=6)
        lb = text_sprite(f"のこり {len(self.slots) - nrev}人", "dela", 44, INK)
        put(img, lb, 138, (y0 + y1) / 2 - 4)

    def draw_hook(self, sec, t):
        final = sec["kind"] == "final"
        nrev = sec["revealed"]
        img = self.stage.frame(self.theme, t, self.pulse(t))
        self.draw_crowd(img, sec, t, nrev)
        lines = sec["lines"]
        z = 1.0
        if final and len(lines) >= 3:
            last = lines[-1]
            t_last = last["toks"][0]["t0"]
            if t < t_last:
                cur = max([k for k, ln in enumerate(lines[:-1]) if ln["t0"] <= t] or [0])
                self.hook_words(img, lines[cur], t, 290, 132, per_row=2, colors=(PAPER, GOLD) if cur % 2 == 0 else (GOLD, PAPER))
            else:
                cut = max(1, len(last["toks"]) - 3)       # 「異論は 認める」→ 赤い札 / 「これが 最強 打線」→ 大きな文字
                u = (t - t_last) / 0.2
                lab = plate_big("異論は認めます", self.ep.get("final_basis", "あなたの最強打線は、あなたのもの"), "minus", 60)
                put(img, lab, CX, 266, scale=min(1.0, 1000 / lab.width) * (2.2 - 1.2 * back_out(u, 1.2)), rot=-3 + 5 * (1 - ease_out(u)))
                self.hook_words(img, {"disp": last["disp"][cut:cut + 1], "toks": last["toks"][cut:cut + 1]}, t, 436, 124, colors=(PAPER, GOLD))
                self.hook_words(img, {"disp": last["disp"][cut + 1:], "toks": last["toks"][cut + 1:]}, t, 574, 156, colors=(GOLD, GOLD))
                t_end = last["toks"][-1]["t0"]
                if 0 <= t - t_end < 0.3:
                    self.stage.speed(img, int(t * FPS), 0.5 * (1 - (t - t_end) / 0.3), (CX, 560))
                    z = 1 + 0.04 * (1 - ease_out((t - t_end) / 0.25))
        else:
            cur = max([k for k, ln in enumerate(lines) if ln["t0"] <= t] or [0])
            ln = lines[cur]
            self.hook_words(img, ln, t, 290, 132, per_row=2, colors=(PAPER, GOLD) if cur % 2 == 0 else (GOLD, PAPER))
            t_end = lines[-1]["toks"][-1]["t0"]
            if 0 <= t - t_end < 0.3:
                self.stage.speed(img, int(t * FPS), 0.45 * (1 - (t - t_end) / 0.3), (CX, 420))
                z = 1 + 0.035 * (1 - ease_out((t - t_end) / 0.25))
            self.ticker(img, t, nrev)
        if not final:
            z += 0.03 * clamp((t - sec["t0"]) / max(1.0, sec["t1"] - sec["t0"]))
        return zoom(img, z, (CX, 820))

    # ---------------------------------------------------------- じらし(次はだれだ)
    def draw_tease(self, sec, t):
        nxt = self.slots[sec["slot_next"]]
        img = self.stage.frame((16, 18, 30), t, 0.0, dim=0.5)
        d = ImageDraw.Draw(img, "RGBA")
        d.polygon([(CX - 80, 0), (CX + 80, 0), (CX + 470, GROUND + 60), (CX - 470, GROUND + 60)], fill=(255, 248, 220, 36))
        key = ("tease",)
        if key not in self.cache:
            self.cache[key] = silhouette(generic_figure(820), (6, 8, 14), (150, 170, 210))
        g = self.cache[key]
        shake = 5 * math.sin(t * 60) * clamp((t - sec["t0"]) / 0.6)
        y = GROUND + 3 * math.sin(2 * math.pi * t / self.beat)
        ground_shadow(img, CX, GROUND + 8, 280, 130)
        img.paste(g, (int(CX - g.width / 2 + shake), int(y - g.height)), g)
        q = text_sprite("?", "dela", 300, GOLD, stroke=18, shadow=10)
        put(img, q, CX + shake, 640, scale=1.0 + 0.08 * self.pulse(t))
        ln = sec["lines"][0]
        items = [(dd, tk) for dd, tk in zip(ln["disp"], ln["toks"]) if dd]
        size = 150
        sp = [text_sprite(dd, "fude", size, PAPER if k != len(items) - 1 else GOLD, stroke=12, shadow=8) for k, (dd, _) in enumerate(items)]
        while sum(a.width for a in sp) + 36 * (len(sp) - 1) > 1000 and size > 70:
            size -= 8
            sp = [text_sprite(dd, "fude", size, PAPER if k != len(items) - 1 else GOLD, stroke=12, shadow=8) for k, (dd, _) in enumerate(items)]
        x = CX - (sum(a.width for a in sp) + 36 * (len(sp) - 1)) / 2
        for a, (dd, tk) in zip(sp, items):
            u = (t - tk["t0"]) / 0.16
            if u >= 0:
                put(img, a, x + a.width / 2, 300, scale=1.8 - 0.8 * back_out(u, 1.2), alpha=min(1.0, u * 3))
            x += a.width + 36
        # 伏せ字の札(字はぱらぱら入れかわる。字数は固定で、名前の長さも分からない)
        u = (t - sec["t0"]) / 0.25
        rnd = random.Random(int(t * 10) + 5)
        txt = "".join(rnd.choice("アイウエオカキクケコサシスセソタチツテトナニヌネノマミムメモラリルレロ") for _ in range(5))
        chip = text_sprite(nxt.label, "dela", 84, INK)
        nm = text_sprite(txt, "dela", 84, (70, 74, 90))
        bw = chip.width + 520
        plate = Image.new("RGBA", (bw + 80, 160), (0, 0, 0, 0))
        pd = ImageDraw.Draw(plate)
        pd.polygon([(30, 8), (bw + 70, 8), (bw + 40, 150), (0, 150)], fill=PAPER + (255,))
        pd.polygon([(38, 16), (bw + 60, 16), (bw + 34, 142), (10, 142)], fill=INK + (255,))
        pd.polygon([(38, 16), (chip.width + 92, 16), (chip.width + 66, 142), (10, 142)], fill=GOLD + (255,))
        plate.alpha_composite(chip, (42, int(79 - chip.height / 2)))
        plate.alpha_composite(nm, (chip.width + 104, int(79 - nm.height / 2)))
        for k in range(5):
            xk = chip.width + 104 + k * (nm.width / 5)
            pd.rectangle([xk + 4, 46, xk + nm.width / 5 - 6, 112], fill=(8, 8, 14, 255 if (k + int(t * 10)) % 5 else 150))
        put(img, plate, CX, 1300, scale=min(1.0, 980 / plate.width) * (0.4 + 0.6 * back_out(u)), rot=-3)
        return img

    # ---------------------------------------------------------- 切り替え
    def pierce(self, old, new, u, seed):
        """打球が画面を突き破り、割れ目から次の場面が見える"""
        R = 220 + 1900 * ease_out(u)
        rnd = random.Random(seed * 13 + 1)
        n, pts = 22, []
        for i in range(n):
            a = 2 * math.pi * i / n + rnd.uniform(-0.09, 0.09)
            rr = R * (1.0 if i % 2 == 0 else rnd.uniform(0.62, 0.8))
            pts.append((IMPACT[0] + math.cos(a) * rr * 0.8, IMPACT[1] + math.sin(a) * rr))
        mask = Image.new("L", (W, H), 0)
        ImageDraw.Draw(mask).polygon(pts, fill=255)
        out = old.copy()
        out.paste(new, (0, 0), mask)
        d = ImageDraw.Draw(out, "RGBA")
        d.line(pts + pts[:2], fill=INK + (255,), width=16, joint="curve")
        d.line(pts + pts[:2], fill=(255, 255, 255, 255), width=7, joint="curve")
        for i in range(0, n, 2):
            x, y = pts[i]
            k = 1 + 0.34 * (1 - u)
            d.line([(x, y), (IMPACT[0] + (x - IMPACT[0]) * k, IMPACT[1] + (y - IMPACT[1]) * k)], fill=(255, 255, 255, 220), width=4)
        if u * PIERCE < 1.0 / FPS:
            out = Image.blend(out, Image.new("RGB", (W, H), (255, 255, 255)), 0.4)
        return out

    def wipe(self, old, new, U, c1):
        """ななめの帯が下から上へ走り、通ったあとが次の場面になる"""
        span = H + 700
        lead = H + 350 - span * ease(clamp(U / 0.6))
        trail = H + 350 - span * ease(clamp((U - 0.5) / 0.5))
        if new is None:
            out = old
        else:
            out = new
            if old is not None and lead + 160 > 0:
                mask = Image.new("L", (W, H), 0)
                ImageDraw.Draw(mask).polygon([(0, -10), (W, -10), (W, lead - 160), (0, lead + 160)], fill=255)
                out.paste(old, (0, 0), mask)
        d = ImageDraw.Draw(out, "RGBA")
        cols = (INK, GOLD, rgb(c1) if lum(rgb(c1)) > 40 else mix(rgb(c1), (255, 255, 255), 0.25))
        for k, col in enumerate(cols):
            ya = lead + (trail - lead) * k / 3
            yb = lead + (trail - lead) * (k + 1) / 3
            if yb - ya > 1:
                d.polygon([(0, ya + 160), (W, ya - 160), (W, yb - 159), (0, yb + 161)], fill=col + (255,))
        return out

    def draw(self, sec, t):
        if sec["kind"] == "slot":
            return self.draw_slot(sec, t)
        if sec["kind"] == "tease":
            return self.draw_tease(sec, t)
        return self.draw_hook(sec, t)

    def frame(self, t):
        k = max(i for i, s in enumerate(self.secs) if s["t0"] <= t or i == 0)
        sec = self.secs[k]
        prev = self.secs[k - 1] if k > 0 else None
        nxt = self.secs[k + 1] if k + 1 < len(self.secs) else None
        img = self.draw(sec, t)
        u = t - sec["t0"]
        if prev is not None:
            if prev["kind"] == "slot" and u < PIERCE:
                img = self.pierce(self.draw(prev, t), img, u / PIERCE, k)
            elif prev["kind"] == "hook" and sec["kind"] == "slot" and u < WIPE / 2:
                U = 0.5 + u / WIPE
                img = self.wipe(self.draw(prev, t) if U < 0.62 else None, img, U, self.slots[sec["slot"]].color)
            elif prev["kind"] in ("tease", "hook") and u < 0.07:
                img = Image.blend(img, Image.new("RGB", (W, H), (255, 255, 255)), 0.45 * (1 - u / 0.07))
        if nxt is not None and sec["kind"] == "hook" and nxt["kind"] == "slot" and nxt["t0"] - t < WIPE / 2:
            img = self.wipe(img, None, 0.5 - (nxt["t0"] - t) / WIPE, self.slots[nxt["slot"]].color)
        if self.warn:                              # 公開に使えない絵が混じっているときは、最初のコマからはっきり書く
            wm = text_sprite(self.warn, "black", 30, (255, 255, 255), stroke=5, stroke_fill=(200, 30, 40))
            put(img, wm, CX, 1590)
        return img


# ------------------------------------------------------------------ 書き出し
def encode_cmd(out, height, crf, a_in=(), a_out=()):
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", *a_in]
    cmd += ["-vf", f"scale=-2:{height}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p",
            "-c:v", "libx264", "-preset", "medium", "-crf", str(crf),
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", *a_out]
    return cmd + ["-movflags", "+faststart", out]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode-dir", required=True, help="episode.json・lyrics.txt・alignment.json・sprites/ があるフォルダ")
    ap.add_argument("--audio")
    ap.add_argument("--duration", type=float, help="曲のファイルが無いとき: 曲の長さ(秒)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--height", type=int, default=1920)
    ap.add_argument("--crf", type=int, default=18)
    ap.add_argument("--bpm", type=float, default=0)
    ap.add_argument("--lead", type=float, default=0.25, help="歌い出しの何秒前から始めるか(前奏を切る)")
    ap.add_argument("--end-at", type=float, default=0.0)
    ap.add_argument("--end-hold", type=float, default=0.5)
    ap.add_argument("--end-fade", type=float, default=0.12)
    ap.add_argument("--start", type=float, default=0.0)
    ap.add_argument("--length", type=float, default=0.0)
    ap.add_argument("--stills", default="", help="この秒の絵だけを PNG で出す(カンマ区切り)")
    ap.add_argument("--jobs", type=int, default=1)
    ap.add_argument("--allow-pending", action="store_true",
                    help="目視で合格していない絵(自動検品だけ・検品前)も使う(試し見用。画面に「公開不可」と出る)")
    ap.add_argument("--part", default="", help="(内部用)区間だけを音なしで書き出す先")
    a = ap.parse_args()

    ed = os.path.abspath(a.episode_dir)
    ep = json.load(open(os.path.join(ed, "episode.json"), encoding="utf-8"))
    suno = ep.get("suno") or {}
    lines = lyric_lines(open(os.path.join(ed, "lyrics.txt"), encoding="utf-8").read())
    al = os.path.join(ed, "alignment.json")
    words = load_words(al)
    os.makedirs(a.out, exist_ok=True)

    def w_start(w):
        return w.get("start_s", w.get("start"))

    def w_end(w):
        return w.get("end_s", w.get("end", w_start(w)))

    words = [w for w in words if str(w.get("word") or w.get("text") or "").strip() and w_start(w) is not None]
    if a.audio:
        src_dur = probe_duration(a.audio)
    elif a.duration:
        src_dur = a.duration
    elif suno.get("duration"):
        src_dur = float(suno["duration"])
    elif words:
        src_dur = max(w_end(w) for w in words) + 1.0
    else:
        sys.exit("--audio か --duration のどちらかが要る")
    end_at = a.end_at or float(suno.get("end_at") or 0)
    if end_at and end_at < src_dur:
        words = [w for w in words if w_start(w) < end_at - 0.05]
    else:
        if end_at:                               # 切る位置が曲より後ろ。だまって無視しない
            print(f"注意: 曲を切る位置 {end_at}秒 が、曲の長さ {src_dur}秒 より後ろ。切らずに最後まで書き出す"
                  "(--duration を短く指定していないか確かめる)。", file=sys.stderr)
        end_at = 0.0
    cut = 0.0
    if words and a.lead >= 0:
        cut = max(0.0, min(w_start(w) for w in words) - a.lead)
        cut = cut if cut >= 0.15 else 0.0
    if cut:
        for w in words:
            for key in ("start_s", "end_s", "start", "end"):
                if w.get(key) is not None:
                    w[key] = max(0.0, w[key] - cut)
    music = (end_at or src_dur) - cut
    dur = music + (a.end_hold if end_at else 0.0)
    secs = build_timeline(ep, lines, words, dur)
    bpm = a.bpm or float(suno.get("bpm") or 140)
    beat = 60.0 / bpm
    beat0 = (min(w_start(w) for w in words) % beat) if words else 0.0
    # 完成品は、目視で合格(approved)した絵だけ。--allow-pending は試し見用で、自動検品だけの絵・検品前の絵も使う(不合格の絵は使わない)
    allow = ("approved", "auto_ok", "pending") if a.allow_pending else ("approved",)
    r = Renderer(ep, ed, secs, dur, beat, beat0, allow)
    if not a.part:
        unused = []                              # 場面が短くて一度も出ない絵(作らなくてよい)
        for x in secs:
            if x["kind"] == "slot":
                shown = {p for _, p in x.get("plan", [])}
                unused += [f"{x['slot'] + 1:02d}{p}" for p in "bc" if p not in shown]
        json.dump({"duration": round(dur, 3), "cut_head": round(cut, 3), "end_at": end_at, "bpm": bpm, "size": [W, H],
                   "warning": r.warn, "unused_poses": unused,
                   "no_picture": [r.slots[i].label for i in sorted(r.spr.missing)],
                   "sections": [{"kind": x["kind"], "t0": round(x["t0"], 3), "t1": round(x["t1"], 3),
                                 "who": (ep["slots"][x["slot"]]["label"] + " " + ep["slots"][x["slot"]]["name"]) if "slot" in x else "",
                                 "poses": [[round(tt, 2), p] for tt, p in x.get("plan", [])],
                                 "lines": [{"t": round(l["t0"], 3), "text": l["text"], "show": " ".join(d for d in l["disp"] if d)}
                                           for l in x["lines"]]} for x in secs]},
                  open(os.path.join(a.out, "timing.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    if a.stills:
        for s in a.stills.split(","):
            t = float(s)
            p = os.path.join(a.out, f"still_{int(round(t * 100)):06d}.png")
            r.frame(t).save(p)
            print(p)
        return

    t0 = a.start
    t1 = min(dur, t0 + a.length) if a.length else dur
    f0, f1 = int(round(t0 * FPS)), int(round(t1 * FPS))
    out_mp4 = a.part or os.path.join(a.out, "video.mp4")
    a_in, a_out = (), ()
    if a.audio and not a.part:
        a_in, a_out = audio_args(a.audio, t0 + cut, max(0.0, music - t0) if end_at else 0.0, bool(cut) and t0 == 0, a.end_fade)

    if a.jobs > 1 and not a.part:                # 区間に分けて同時に描く
        n = a.jobs
        edges = [f0 + (f1 - f0) * i // n for i in range(n + 1)]
        procs, parts = [], []
        for i in range(n):
            p = os.path.join(a.out, f"part_{i:02d}.mp4")
            parts.append(p)
            cmd = [sys.executable, os.path.abspath(__file__), "--episode-dir", ed, "--out", a.out,
                   "--height", str(a.height), "--crf", str(a.crf), "--bpm", str(bpm), "--lead", str(a.lead),
                   "--end-at", str(end_at), "--end-hold", str(a.end_hold), "--duration", str(src_dur),
                   "--start", f"{edges[i] / FPS:.5f}", "--length", f"{(edges[i + 1] - edges[i]) / FPS:.5f}", "--part", p]
            cmd += ["--allow-pending"] if a.allow_pending else []
            procs.append(subprocess.Popen(cmd))
        if any(p.wait() != 0 for p in procs):
            sys.exit("区間の書き出しに失敗")
        lst = os.path.join(a.out, "parts.txt")
        with open(lst, "w", encoding="utf-8", errors="surrogateescape") as fh:   # 日本語の場所(OneDrive\デスクトップ など)や ' を含む場所でも読めるように
            fh.write("".join(f"file {utf8io.ffq(p)}\n" for p in parts))
        cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, *a_in, "-c:v", "copy", *a_out]
        subprocess.check_call(cmd + ["-movflags", "+faststart", out_mp4])
        for p in parts + [lst]:
            os.remove(p)
    else:
        ff = subprocess.Popen(encode_cmd(out_mp4, a.height, a.crf, a_in, a_out), stdin=subprocess.PIPE)
        try:
            for fi in range(f0, f1):
                ff.stdin.write(r.frame(fi / FPS).tobytes())
            ff.stdin.close()
            if ff.wait() != 0:
                sys.exit("ffmpeg failed")
        finally:
            if ff.poll() is None:
                ff.kill()
    if not a.part:
        if r.warn:
            who = "、".join(r.slots[i].label for i in sorted(r.spr.missing))
            print("注意: " + r.warn + "。この動画は公開に使えない。" + (f" 絵が無い人: {who}" if who else ""), file=sys.stderr)
        print(out_mp4)


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    main()
