#!/usr/bin/env python3
"""映像制作部: 自作のデフォルメ選手キャラクターを、コードだけで描いて動かす部品。

- 絵は図形の組み合わせで描く完全な自作(既存ゲームのキャラの形は使わない)。
  太い線と白いふちの「シール」風。頭は大きめ、腕と脚は体につながっている。
- 選手の見分けは「利き腕・体格・構え・足の上げ方・ルーティン・投げ方・背番号・色・ひげや眼鏡」で付ける。
- 打者: 構え → 足を上げる → 踏み出す → 打つ → 振り切る。投手: セット → 足を上げる → 踏み出す → 投げる → 振り切る。

確認用:
  python3 chara.py --sheet out.png            # 基本ポーズの一覧
  python3 chara.py --sheet out.png --spec '{"hand":"L","form":{"load":"pendulum"}}'
"""
import argparse
import json
import math
import os

from PIL import Image, ImageDraw, ImageFont

SS = 2                                   # なめらかに見せるための拡大描き(あとで縮める)
INK = (26, 24, 38)
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.join(HERE, "..", "assets", "fonts")
SKIN = {"light": (247, 211, 178), "tan": (228, 178, 136), "deep": (176, 122, 88)}

# 体の寸法(単位は「u」。立った高さがおよそ86u)
HEAD_R = 16.0
TORSO = 25.0
THIGH = 14.0
SHIN = 14.0
UARM = 11.5
FARM = 11.5
BAT_LEN = 41.0


def rgb(c):
    if isinstance(c, (tuple, list)):
        return tuple(int(v) for v in c[:3])
    c = c.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def lerp(a, b, t):
    return a + (b - a) * t


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def ease_in(t):
    t = max(0.0, min(1.0, t))
    return t ** 3


def chara_font(size):
    p = os.path.join(FONT_DIR, "DelaGothicOne-Regular.ttf")
    try:
        return ImageFont.truetype(p, size)
    except OSError:
        import gfx                                 # 日本語のゴシック体をOSから探す(同じフォルダの gfx.py)
        return gfx.font("black", size)


# ------------------------------------------------------------------ 図形
def circle_pts(c, rx, ry=None, n=26, rot=0.0, a0=0.0, a1=360.0):
    ry = rx if ry is None else ry
    cr, sr = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    out = []
    for i in range(n + (0 if a1 - a0 >= 360 else 1)):
        a = math.radians(a0 + (a1 - a0) * i / n)
        x, y = rx * math.cos(a), ry * math.sin(a)
        out.append((c[0] + x * cr - y * sr, c[1] + x * sr + y * cr))
    return out


def hull(points):
    pts = sorted(set((round(x, 3), round(y, 3)) for x, y in points))
    if len(pts) < 3:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def capsule(p0, p1, r0, r1=None, n=14):
    r1 = r0 if r1 is None else r1
    return hull(circle_pts(p0, r0, n=n) + circle_pts(p1, r1, n=n))


def ik(root, target, l1, l2, prefer, bend=1.0):
    """2本の骨(腕・脚)の関節の位置。prefer の向きへ曲がる。bend<1 は手前に曲げて見かけが短くなる分。"""
    dx, dy = target[0] - root[0], target[1] - root[1]
    d = math.hypot(dx, dy) or 1e-6
    dd = min(d, (l1 + l2) * 0.999)
    a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd)
    h = math.sqrt(max(0.0, l1 * l1 - a * a))
    ux, uy = dx / d, dy / d
    mx, my = root[0] + ux * a * d / dd, root[1] + uy * a * d / dd
    nx, ny = -uy, ux
    if nx * prefer[0] + ny * prefer[1] < 0:
        nx, ny = -nx, -ny
    return (mx + nx * h * bend, my + ny * h * bend)


class Painter:
    """図形を順にためて、白ふち → 線 → 塗り の順で描く。色の絵と、形(透明度)の絵を別々に持つ。"""

    def __init__(self, w_u, h_u, ox_u, oy_u, scale, side=1, ow=0.8, wb=1.7):
        self.s = scale * SS
        self.w, self.h = int(w_u * self.s), int(h_u * self.s)
        self.ox, self.oy = ox_u * self.s, self.h - oy_u * self.s
        self.side = side
        self.ow, self.wb = ow * self.s, wb * self.s
        self.items = []

    def P(self, p):
        return (self.ox + self.side * p[0] * self.s, self.oy - p[1] * self.s)

    def poly(self, pts, fill, outline=True, ow=None):
        self.items.append(("poly", [self.P(p) for p in pts], rgb(fill), outline,
                           self.ow if ow is None else ow * self.s))

    def shade(self, pts, rgba):
        self.items.append(("shade", [self.P(p) for p in pts], tuple(rgba)))

    def stroke(self, pts, width, color, alpha=255):
        self.items.append(("stroke", [self.P(p) for p in pts], max(1, int(width * self.s)), rgb(color) + (alpha,)))

    def text(self, p, s, size, color, rot=0.0):
        self.items.append(("text", self.P(p), s, max(6, int(size * self.s)), rgb(color), rot))

    @staticmethod
    def _fat(d, pts, fill, grow):
        d.polygon(pts, fill=fill)
        if grow > 0.5:
            d.line(pts + pts[:2], fill=fill, width=int(round(grow * 2)), joint="curve")

    def render(self, sticker=True):
        col = Image.new("RGB", (self.w, self.h), (255, 255, 255))
        alp = Image.new("L", (self.w, self.h), 0)
        dc, da = ImageDraw.Draw(col, "RGBA"), ImageDraw.Draw(alp)
        for it in self.items:                      # 1) 白いふち(シールの台紙)
            if it[0] == "poly" and it[3]:
                grow = it[4] + (self.wb if sticker else 0)
                self._fat(da, it[1], 255, grow)
        for it in self.items:                      # 2) 線と塗りを、重なりの順に
            if it[0] == "poly":
                if it[3]:
                    self._fat(dc, it[1], INK + (255,), it[4])
                dc.polygon(it[1], fill=it[2] + (255,))
            elif it[0] == "shade":
                dc.polygon(it[1], fill=it[2])
            elif it[0] == "stroke":
                dc.line(it[1], fill=it[3], width=it[2], joint="curve")
                r = it[2] / 2
                for q in (it[1][0], it[1][-1]):
                    dc.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=it[3])
            elif it[0] == "text":
                f = chara_font(it[3])
                dc.text(it[1], it[2], font=f, fill=it[4] + (255,), anchor="mm")
        col.putalpha(alp)
        return col.reduce(SS)


# ------------------------------------------------------------------ ポーズ
POSE_KEYS = ("px", "py", "lean", "twist", "turn", "tilt", "gx", "gy", "bat", "batlen",
             "fFx", "fFy", "fBx", "fBy", "fFo", "fBo", "kF", "kB",
             "hFx", "hFy", "hBx", "hBy", "eFx", "eFy", "eBx", "eBy", "top", "hx", "hy")


def pose(**kw):
    p = dict(px=0.0, py=25.5, lean=0.0, twist=0.0, turn=0.55, tilt=0.0, gx=-11.0, gy=50.0, bat=100.0,
             batlen=1.0, fFx=11.0, fFy=0.0, fBx=-11.0, fBy=0.0, fFo=0.15, fBo=-0.15, kF=0.35, kB=-0.35,
             hFx=6.0, hFy=40.0, hBx=-6.0, hBy=40.0, eFx=0.3, eFy=-1.0, eBx=-0.3, eBy=-1.0, top=1.0,
             hx=0.0, hy=0.0, bat_z="back", expr="focus", ball=0)
    p.update(kw)
    return p


def mix_pose(a, b, t):
    out = dict(b if t >= 0.5 else a)
    for k in POSE_KEYS:
        out[k] = lerp(a[k], b[k], t)
    return out


def batter_poses(form):
    """右打者(投手は画面の右)の基本ポーズ。左打者は描くときに左右を入れかえる。"""
    width = form.get("width", 1.0)
    crouch = form.get("crouch", 0.3)
    hands = {"low": 46.0, "mid": 52.5, "high": 58.5}.get(form.get("hands", "mid"), 52.5)
    bat0 = float(form.get("bat_angle", 100))          # 構えたときのバットの角度(100=立てる, 140=寝かせる)
    kick = float(form.get("kick", 0.6))               # 足を上げる高さ(0=すり足, 1=一本足)
    lean0 = float(form.get("lean", -3))
    py = 26.5 - 4.5 * crouch
    fx = 11.0 * width
    P = {}
    gx0 = -13.5 - max(0.0, hands - 52.5) * 0.6
    P["stance"] = pose(py=py, lean=lean0, twist=0.12, gx=gx0, gy=hands, bat=bat0, fFx=fx, fBx=-fx,
                       kF=0.28 + 0.2 * crouch, kB=-(0.28 + 0.2 * crouch))
    load = form.get("load", "kick")
    if load == "pendulum":                             # 振り子: 前足を後ろへ引いてから、体ごと前へ
        P["load"] = pose(px=-2.0, py=py + 1.5, lean=lean0 - 3, twist=-0.05, gx=gx0 - 1.0, gy=hands + 1.5, bat=bat0 + 12,
                         fFx=-1.0, fFy=7.0 + 5 * kick, fBx=-fx, kF=0.9, kB=-0.3, fFo=0.5)
        P["stride"] = pose(px=7.0, py=py - 1.0, lean=lean0 + 2, twist=0.05, gx=-9.0, gy=hands - 1, bat=bat0 + 38,
                           fFx=fx + 9.0, fFy=0.0, fBx=-fx + 2, kF=0.25, kB=0.3, fFo=0.6, fBo=0.3)
        px_c = 9.0
    else:
        P["load"] = pose(px=-2.5, py=py + 0.8, lean=lean0 - 4, twist=-0.08, gx=gx0 - 1.0, gy=hands + 2, bat=bat0 + 14,
                         fFx=fx - 7.0 * kick, fFy=1.0 + 13.0 * kick, fBx=-fx, kF=0.95, kB=-0.35, fFo=0.3)
        P["stride"] = pose(px=1.5, py=py - 1.5, lean=lean0, twist=-0.02, gx=-12.5, gy=hands - 1, bat=bat0 + 40,
                           fFx=fx + 5.0, fFy=0.0, fBx=-fx, kF=0.3, kB=0.1, fFo=0.5, fBo=0.1)
        px_c = 4.5
    P["contact"] = pose(px=px_c, py=py - 2.0, lean=5.0, twist=0.72, turn=0.75, gx=px_c + 12.0, gy=34.0, bat=352.0,
                        batlen=0.92, fFx=px_c + 14.0, fBx=px_c - 12.5, fBy=2.5, kF=0.2, kB=0.95, fFo=0.85, fBo=0.9,
                        bat_z="front", expr="grit")
    P["follow"] = pose(px=px_c + 1.0, py=py - 0.5, lean=3.0, twist=0.95, turn=0.8, tilt=8.0, gx=px_c + 13.0, gy=48.0,
                       bat=425.0, fFx=px_c + 14.0, fBx=px_c - 10.0, fBy=3.0, kF=0.15, kB=0.9, fFo=0.9, fBo=0.95,
                       bat_z="front", expr="grit")
    fin = form.get("finish", "two")
    P["finish"] = pose(px=px_c + 1.0, py=py + 0.5, lean=1.0, twist=1.0, turn=0.85, tilt=14.0, gx=px_c + 15.0, gy=51.5,
                       bat=563.0, fFx=px_c + 14.0, fBx=px_c - 8.0, fBy=3.5, kF=0.12, kB=0.8, fFo=0.95, fBo=1.0,
                       bat_z="behind", expr="smile", top=0.0 if fin == "one" else 1.0)
    if fin == "run":                                   # 打ってすぐ走り出す
        P["finish"].update(px=px_c + 7.0, lean=16.0, fBx=px_c - 4.0, fBy=9.0, kB=1.0, gx=px_c + 15.0, gy=35.0,
                           bat=563.0, bat_z="behind", top=0.0, hBx=px_c - 6.0, hBy=40.0, eBx=-1.0, eBy=-0.3,
                           expr="grit")
    # 打席でのしぐさ
    P["point"] = pose(py=py + 2.0, lean=0.0, twist=0.25, gx=30.0, gy=54.0, bat=90.0, fFx=fx * 0.8, fBx=-fx * 0.8,
                      kF=0.15, kB=-0.15, top=0.0, hBx=9.0, hBy=50.5, eFx=0.2, eFy=-1.0, eBx=0.0, eBy=-1.0,
                      bat_z="front", expr="cool")
    P["relax"] = pose(py=py + 2.5, lean=0.0, twist=0.1, gx=-8.0, gy=36.0, bat=58.0, fFx=fx * 0.8, fBx=-fx * 0.8,
                      kF=0.12, kB=-0.12, expr="smile")
    P["shoulder"] = pose(py=py + 2.5, lean=0.0, twist=0.05, gx=-12.0, gy=45.0, bat=152.0, fFx=fx * 0.8, fBx=-fx * 0.8,
                         kF=0.12, kB=-0.12, top=0.0, hBx=-13.0, hBy=26.0, eBx=-1.0, eBy=-0.2, expr="smile")
    return P


def pitcher_poses(form):
    """右投手(捕手は画面の右)。左投手は描くときに左右を入れかえる。"""
    slot = form.get("slot", "over")                    # over / three / side / under
    lift = float(form.get("lift", 0.7))                # 足を上げる高さ
    rel = {"over": (40.0, 73.0), "three": (45.0, 65.0), "side": (46.0, 43.0), "under": (41.0, 23.0)}[slot]
    cock = {"over": (-18.0, 60.0), "three": (-20.0, 56.0), "side": (-22.0, 45.0), "under": (-20.0, 37.0)}[slot]
    lean_r = {"over": 20.0, "three": 22.0, "side": 26.0, "under": 44.0}[slot]
    P = {}
    P["set"] = pose(py=27.0, twist=0.05, turn=0.6, fFx=5.5, fBx=-5.5, kF=0.12, kB=-0.12,
                    hFx=3.5, hFy=40.0, hBx=1.5, hBy=39.0, ball=1, bat_z="none")
    P["lift"] = pose(px=-2.0, py=27.5, lean=-4.0, twist=-0.15, turn=0.5, fFx=0.5, fFy=4.0 + 16.0 * lift, fBx=-5.5,
                     kF=1.0, kB=-0.1, fFo=0.6, hFx=2.0, hFy=42.0 + 6 * lift, hBx=0.0, hBy=41.0 + 6 * lift, ball=1,
                     bat_z="none")
    P["cock"] = pose(px=7.0, py=20.5, lean=-4.0, twist=0.05, turn=0.7, fFx=26.0, fBx=-13.0, fBy=0.0, kF=0.75, kB=0.7,
                     fFo=0.9, fBo=0.2, hFx=25.0, hFy=47.0, hBx=cock[0], hBy=cock[1], eBx=-1.0, eBy=0.1,
                     eFx=0.2, eFy=-1.0, ball=1, bat_z="none", expr="grit")
    P["release"] = pose(px=12.0, py=20.0, lean=lean_r, twist=0.8, turn=0.85, fFx=27.0, fBx=-9.0, fBy=3.0, kF=0.6,
                        kB=0.9, fFo=0.95, fBo=0.9, hFx=15.0, hFy=33.0, hBx=rel[0], hBy=rel[1],
                        eBx=-0.3, eBy=1.0 if slot in ("over", "three") else -0.2, eFx=-0.5, eFy=-1.0, ball=1,
                        hx=-5.0 if slot in ("over", "three") else -2.0, hy=-2.0, bat_z="none", expr="grit")
    P["follow"] = pose(px=16.0, py=21.5, lean=lean_r + 20.0, twist=1.0, turn=0.9, tilt=-6.0, fFx=27.0, fBx=7.0,
                       fBy=17.0, kF=0.5, kB=-1.0, fFo=0.95, fBo=0.9, hFx=17.0, hFy=30.0, hBx=30.0, hBy=17.0,
                       eBx=0.3, eBy=1.0, eFx=-0.5, eFy=-1.0, ball=0, bat_z="none", expr="grit")
    P["guts"] = pose(py=26.5, lean=-2.0, twist=0.3, turn=0.5, tilt=6.0, fFx=8.0, fBx=-8.0, kF=0.2, kB=-0.2,
                     hFx=9.0, hFy=33.0, hBx=-19.0, hBy=60.0, eBx=-1.0, eBy=-0.6, ball=0, bat_z="none", expr="shout")
    return P


class Motion:
    """時刻ごとのポーズ。keys = [(時刻, ポーズ, 入り方)]"""

    def __init__(self, keys, beat=0.43):
        self.keys = sorted(keys, key=lambda k: k[0])
        self.beat = beat
        self.hits = []          # 打った/投げた時刻

    def at(self, t):
        ks = self.keys
        if t <= ks[0][0]:
            p = dict(ks[0][1])
        elif t >= ks[-1][0]:
            p = dict(ks[-1][1])
        else:
            for (t0, p0, _), (t1, p1, e1) in zip(ks, ks[1:]):
                if t0 <= t <= t1:
                    u = (t - t0) / max(1e-6, t1 - t0)
                    u = {"lin": u, "in": ease_in(u), "out": ease_out(u)}.get(e1, ease(u))
                    p = mix_pose(p0, p1, u)
                    break
        # 止まっている間も、曲に合わせて少しゆれる
        still = all(abs(t - h) > 0.7 for h in self.hits) and p["twist"] < 0.5
        if still:
            w = math.sin(2 * math.pi * t / self.beat)
            p["py"] += 0.55 * w
            p["gy"] += 0.35 * w
            if p.get("bat_z") != "none":
                p["bat"] += 2.5 * math.sin(2 * math.pi * t / (self.beat * 2))
        return p


def batter_motion(form, dur, swings, beat=0.43):
    """swings = 打つ瞬間の時刻のリスト(登場からの秒)"""
    P = batter_poses(form)
    keys = []
    routine = form.get("routine", "")
    t = 0.0
    if routine == "point":                 # バットを投手へ立てて、もう一方の手を肩へ
        keys += [(0.0, P["point"], ""), (min(1.5, max(0.6, swings[0] - 1.2)) if swings else 1.5, P["point"], "")]
        t = keys[-1][0] + 0.35
    elif routine == "shoulder":            # バットをかついで登場
        keys += [(0.0, P["shoulder"], ""), (0.9, P["shoulder"], "")]
        t = 1.25
    keys.append((t, P["stance"], ""))
    m = Motion(keys, beat)
    for ts in swings:
        if ts - 0.62 <= keys[-1][0]:
            continue
        keys += [(ts - 0.62, P["stance"], ""), (ts - 0.30, P["load"], ""), (ts - 0.10, P["stride"], "in"),
                 (ts, P["contact"], "in"), (ts + 0.07, P["follow"], "lin"), (ts + 0.26, P["finish"], "out"),
                 (ts + 1.25, P["finish"], "")]
        m.hits.append(ts)
        if ts + 2.3 < dur and ts != swings[-1]:
            keys += [(ts + 1.75, P["stance"], "")]
    m.keys = sorted(keys, key=lambda k: k[0])
    return m


def pitcher_motion(form, dur, pitches, beat=0.43):
    P = pitcher_poses(form)
    tempo = float(form.get("tempo", 1.0))              # 小さいほど速い
    keys = [(0.0, P["set"], "")]
    m = Motion(keys, beat)
    for i, ts in enumerate(pitches):
        a, b, c = ts - 0.95 * tempo, ts - 0.55 * tempo, ts - 0.16
        if a <= keys[-1][0]:
            continue
        keys += [(a, P["set"], ""), (b, P["lift"], ""), (c, P["cock"], "in"), (ts, P["release"], "in"),
                 (ts + 0.22, P["follow"], "out"), (ts + 0.95, P["follow"], "")]
        m.hits.append(ts)
        last = i == len(pitches) - 1
        if last and form.get("guts") and ts + 1.6 < dur:
            keys += [(ts + 1.3, P["guts"], "out")]
        elif not last:
            keys += [(ts + 1.45, P["set"], "")]
    m.keys = sorted(keys, key=lambda k: k[0])
    return m


# ------------------------------------------------------------------ 見た目
DEFAULT_LOOK = dict(
    skin="light", jersey="#F4F1EA", trim="#1F3A5F", under="#1F3A5F", pants="#F4F1EA", belt="#22262E",
    socks="#1F3A5F", socks_style="low", shoes="#1B1B22", helmet="#1F3A5F", brim="", glove="#1B1B22",
    bat="#D9B37C", bat_grip="", mitt="#B5622E", number="", build="normal", height=1.0,
    beard="", hair="#1E1A1A", hair_len=0.0, eyes="sharp", brows=1.0, glasses="", eyeblack=False,
    elbow_guard="", leg_guard="", wrist="", necklace="", flap=False, cap=False, stripe="")
BUILD = {"slim": (0.86, 0.97), "lean": (0.93, 1.0), "normal": (1.0, 1.0), "solid": (1.12, 1.0),
         "stocky": (1.22, 0.96), "big": (1.25, 1.03)}       # (太さ, 肩幅まわり)


class Chara:
    """spec = {"role": "batter"|"pitcher", "hand": "R"|"L", "look": {...}, "form": {...}}"""

    W_U, H_U, OX_U, OY_U = 150.0, 122.0, 75.0, 10.0

    def __init__(self, spec):
        self.role = spec.get("role", "batter")
        self.side = 1 if spec.get("hand", "R") == "R" else -1
        self.look = dict(DEFAULT_LOOK)
        self.look.update(spec.get("look") or {})
        self.form = spec.get("form") or {}
        self.bulk, self.wide = BUILD.get(self.look["build"], BUILD["normal"])
        self.tall = float(self.look.get("height", 1.0))
        if self.role == "pitcher":
            self.look["cap"] = True

    def motion(self, dur, hits, beat=0.43):
        if self.role == "pitcher":
            return pitcher_motion(self.form, dur, hits, beat)
        return batter_motion(self.form, dur, hits, beat)

    # ---- 関節の位置
    def skeleton(self, p):
        b, tl = self.bulk, self.tall
        pel = (p["px"], p["py"] * tl)
        ln = math.radians(p["lean"])
        td = (math.sin(ln), math.cos(ln))
        perp = (math.cos(ln), -math.sin(ln))
        chest = (pel[0] + td[0] * TORSO * tl, pel[1] + td[1] * TORSO * tl)
        tw = p["twist"]
        sh = 11.8 * self.wide * (0.55 + 0.45 * b) * max(0.42, math.cos(math.radians(tw * 72)))
        hp = 7.2 * (0.5 + 0.5 * b) * max(0.5, math.cos(math.radians(tw * 60)))
        shF = (chest[0] + perp[0] * sh, chest[1] + perp[1] * sh - 1.0)
        shB = (chest[0] - perp[0] * sh, chest[1] - perp[1] * sh - 1.0)
        hipF, hipB = (pel[0] + hp, pel[1]), (pel[0] - hp, pel[1])
        head = (chest[0] + td[0] * HEAD_R * 0.86 + p["turn"] * 1.2 + p["hx"],
                chest[1] + td[1] * HEAD_R * 0.86 + 1.0 + p["hy"])
        ankF, ankB = (p["fFx"], p["fFy"] + 3.2), (p["fBx"], p["fBy"] + 3.2)
        kneeF = ik(hipF, ankF, THIGH * tl, SHIN * tl, (1, 0.15), p["kF"])
        kneeB = ik(hipB, ankB, THIGH * tl, SHIN * tl, (1 if p["kB"] >= 0 else -1, 0.15), abs(p["kB"]))
        if p.get("bat_z") != "none":
            a = math.radians(p["bat"])
            bd = (math.cos(a), math.sin(a))
            grip = (p["gx"], p["gy"])
            handF = grip                                             # 下の手(投手側の手)
            handB = (grip[0] + bd[0] * 4.4, grip[1] + bd[1] * 4.4)   # 上の手
            if p["top"] < 0.999:                                     # 片手を離す
                free = (p["hBx"], p["hBy"])
                handB = (lerp(free[0], handB[0], p["top"]), lerp(free[1], handB[1], p["top"]))
            L = BAT_LEN * p["batlen"]
            bat = ((grip[0] - bd[0] * 3.6, grip[1] - bd[1] * 3.6), (grip[0] + bd[0] * L, grip[1] + bd[1] * L), bd)
        else:
            handF, handB, bat = (p["hFx"], p["hFy"]), (p["hBx"], p["hBy"]), None
        elbF = ik(shF, handF, UARM, FARM, (p["eFx"], p["eFy"]))
        elbB = ik(shB, handB, UARM, FARM, (p["eBx"], p["eBy"]))
        return dict(pel=pel, chest=chest, td=td, perp=perp, shF=shF, shB=shB, hipF=hipF, hipB=hipB, head=head,
                    ankF=ankF, ankB=ankB, kneeF=kneeF, kneeB=kneeB, handF=handF, handB=handB, elbF=elbF, elbB=elbB,
                    bat=bat, sh=sh, hp=hp)

    # ---- 描く
    def draw(self, p, scale=7.0, expr=None, sticker=True, extra=None):
        """キャラの絵(RGBA)と、絵の中の目印の位置(px)を返す。足元の中心が anchor。"""
        L, b = self.look, self.bulk
        K = self.skeleton(p)
        g = Painter(self.W_U, self.H_U, self.OX_U, self.OY_U, scale, self.side)
        expr = expr or p.get("expr", "focus")
        skin = SKIN.get(L["skin"], None) or rgb(L["skin"])
        skin_sh = mix(skin, (150, 80, 60), 0.22)
        jersey, trim, under, pants = rgb(L["jersey"]), rgb(L["trim"]), rgb(L["under"]), rgb(L["pants"])
        socks, shoes, belt = rgb(L["socks"]), rgb(L["shoes"]), rgb(L["belt"])
        tw = p["twist"]

        def leg(hip, knee, ank, toe_open, lifted, guard=False):
            g.poly(capsule(hip, knee, 6.3 * b, 5.3 * b), pants)
            high = L["socks_style"] == "high"
            g.poly(capsule(knee, ank, 5.1 * b, 3.9 * b), socks if high else pants)
            if not high:                                   # すそから少しだけ靴下
                g.stroke([(ank[0] - 3.0 * b, ank[1] + 0.6), (ank[0] + 3.0 * b, ank[1] + 0.6)], 1.6, socks)
            if guard:
                g.poly(capsule((lerp(knee[0], ank[0], 0.25) + 1.5, lerp(knee[1], ank[1], 0.25)),
                               (ank[0] + 1.5, ank[1] + 1.0), 4.2, 3.6), L["leg_guard"])
            ln = 4.5 + 5.0 * abs(toe_open)
            dx = ln * (1 if toe_open >= 0 else -1)
            heel = (ank[0] - dx * 0.35, ank[1] - 1.4)
            toe = (ank[0] + dx, ank[1] - 2.0 - (1.5 if lifted else 0.0))
            g.poly(capsule(heel, toe, 3.3, 3.0), shoes)
            g.stroke([(heel[0], heel[1] - 2.6), (toe[0], toe[1] - 2.4)], 0.9, (245, 245, 245))

        def arm(sh, elb, hand, glove_col, guard="", big_glove=False, wrist=""):
            g.poly(capsule(sh, elb, 4.9 * b, 4.3 * b), jersey)
            m = (lerp(sh[0], elb[0], 0.82), lerp(sh[1], elb[1], 0.82))
            g.poly(capsule(elb, hand, 4.0 * b, 3.5 * b), under if L["under"] else skin)
            g.stroke([(m[0] - 3.2 * b, m[1]), (m[0] + 3.2 * b, m[1])], 1.3, trim)
            if guard:
                g.poly(circle_pts(elb, 4.8 * b, 5.4 * b), guard)
            if wrist:
                w = (lerp(elb[0], hand[0], 0.72), lerp(elb[1], hand[1], 0.72))
                g.poly(circle_pts(w, 3.9 * b, 2.6), wrist)

        def hand(sh, elb, hd, glove_col, guard="", big_glove=False, wrist=""):
            if big_glove:
                g.poly(circle_pts(hd, 7.0, 7.8), L["mitt"])
                dk = mix(rgb(L["mitt"]), INK, 0.5)
                g.stroke([(hd[0] - 3.5, hd[1] + 4.0), (hd[0] + 3.5, hd[1] + 1.0)], 1.0, dk)
                g.stroke([(hd[0] - 3.8, hd[1] + 0.5), (hd[0] + 3.2, hd[1] - 2.5)], 1.0, dk)
            else:
                g.poly(circle_pts(hd, 4.5, 4.5), glove_col)

        def bat_shape():
            if not K["bat"]:
                return
            k0, tip, bd = K["bat"]
            col = rgb(L["bat"])
            mid = (lerp(k0[0], tip[0], 0.42), lerp(k0[1], tip[1], 0.42))
            g.poly(capsule(k0, tip, 1.55, 3.3), col)
            if L["bat_grip"]:
                g.poly(capsule(k0, mid, 1.55, 2.2), L["bat_grip"], outline=False)
            g.poly(circle_pts(k0, 2.3), L["bat_grip"] or col)
            g.stroke([(lerp(k0[0], tip[0], 0.55) - bd[1] * 1.0, lerp(k0[1], tip[1], 0.55) + bd[0] * 1.0),
                      (lerp(k0[0], tip[0], 0.93) - bd[1] * 1.4, lerp(k0[1], tip[1], 0.93) + bd[0] * 1.4)],
                     0.8, (255, 255, 255), 120)

        # 奥の物から順に重ねる
        hand_r = 4.5
        glove_col = rgb(L["glove"]) if (self.role == "batter" and L["glove"]) else skin
        if self.role == "pitcher":
            armF = (K["shF"], K["elbF"], K["handF"], skin, "", True, "")
            armB = (K["shB"], K["elbB"], K["handB"], skin, "", False, L["wrist"])
        else:
            armF = (K["shF"], K["elbF"], K["handF"], glove_col, L["elbow_guard"], False, L["wrist"])
            armB = (K["shB"], K["elbB"], K["handB"], glove_col, "", False, L["wrist"])
        far = tw > 0.5                  # 体が投手のほうへ向いたら、前の腕(投手側)は体の向こう
        bz = p.get("bat_z")
        if bz == "behind":
            bat_shape()
        leg(K["hipB"], K["kneeB"], K["ankB"], p["fBo"], p["fBy"] > 1.5, False)
        leg(K["hipF"], K["kneeF"], K["ankF"], p["fFo"], p["fFy"] > 1.5, bool(L["leg_guard"]))
        if far:
            arm(*armF)
        sh_r, hp_r = 5.6 * b, 6.0 * b
        torso = hull(circle_pts(K["shF"], sh_r, n=16) + circle_pts(K["shB"], sh_r, n=16)
                     + circle_pts((K["hipF"][0], K["hipF"][1] + 1.5), hp_r, n=16)
                     + circle_pts((K["hipB"][0], K["hipB"][1] + 1.5), hp_r, n=16))
        g.poly(torso, jersey)
        cx = K["chest"][0] + tw * K["sh"] * 0.75
        if L["stripe"]:
            for k in (-2, -1, 0, 1, 2):
                x0 = cx + k * 4.4 * b
                if abs(x0 - K["chest"][0]) < K["sh"] + 1.5:
                    g.stroke([(x0, K["chest"][1] + 1.5), (x0 + (K["pel"][0] - K["chest"][0]), K["pel"][1] + 3.0)],
                             0.5, L["stripe"], 150)
        g.shade(hull(circle_pts((K["hipF"][0], K["hipF"][1] + 0.8), hp_r * 0.99, n=14)
                     + circle_pts((K["hipB"][0], K["hipB"][1] + 0.8), hp_r * 0.99, n=14)), belt + (255,))
        g.shade(hull(circle_pts((K["hipF"][0], K["hipF"][1] - 1.6), hp_r * 0.99, n=14)
                     + circle_pts((K["hipB"][0], K["hipB"][1] - 1.6), hp_r * 0.99, n=14)), pants + (255,))
        if abs(tw) < 0.55:
            g.stroke([(cx, K["chest"][1] + 3.0), (cx + (K["pel"][0] - K["chest"][0]) * 0.8, K["pel"][1] + 4.5)],
                     0.7, mix(jersey, INK, 0.35))
            if L["number"]:
                g.text((cx + 5.0 * b + (K["pel"][0] - K["chest"][0]) * 0.5, K["chest"][1] - 13.5), str(L["number"]),
                       6.4, trim)
        if L["necklace"]:
            g.stroke([(K["chest"][0] - 3.5, K["chest"][1] + 3.6), (K["chest"][0], K["chest"][1] + 1.6),
                      (K["chest"][0] + 3.5, K["chest"][1] + 3.6)], 0.8, L["necklace"])
        if bz == "back":
            bat_shape()
        arm(*armB)
        if not far:
            arm(*armF)
        marks = self._head(g, K["head"], p, expr, skin, skin_sh)      # 頭は腕の上(腕があごの下を通る)
        if bz == "front":
            bat_shape()
        if not far or bz == "front" or self.role == "pitcher":
            hand(*armF)
        hand(*armB)
        if self.role == "pitcher" and p.get("ball"):
            hb = K["handB"]
            g.poly(circle_pts((hb[0] + 1.5, hb[1] + 2.5), 2.7), (250, 250, 246), ow=0.5)
        img = g.render(sticker)
        s = scale

        def px(q):
            return (self.OX_U * s + self.side * q[0] * s, img.height - self.OY_U * s - q[1] * s)
        out = dict(anchor=px((0, 0)), head=px(K["head"]), chest=px(K["chest"]), handB=px(K["handB"]),
                   handF=px(K["handF"]), top=px((K["head"][0], K["head"][1] + HEAD_R * 1.15)))
        hc = K["head"]
        out.update(eye=px((hc[0] + p["turn"] * HEAD_R * 0.45, hc[1] - HEAD_R * 0.1)), shoulder=px(K["shF"]),
                   elbow=px(K["elbF"]), hip=px(K["pel"]), knee=px(K["kneeF"]), foot=px(K["ankF"]),
                   footB=px(K["ankB"]), hand=px(K["handB"]), glove=px(K["handF"]), bat=px(K["handB"]))
        if K["bat"]:
            k0, tip, _ = K["bat"]
            out["tip"], out["grip"] = px(tip), px((p["gx"], p["gy"]))
            out["bat"] = px((lerp(k0[0], tip[0], 0.6), lerp(k0[1], tip[1], 0.6)))
        out.update(marks_px={k: px(v) for k, v in marks.items()})
        return img, out

    def _head(self, g, hc, p, expr, skin, skin_sh):
        L, R = self.look, HEAD_R
        t = max(-1.0, min(1.0, p["turn"]))
        tilt = p["tilt"]
        s = 1 if t >= 0 else -1
        at = abs(t)
        hair = rgb(L["hair"])
        cap = L["cap"]

        def rot(q):                       # 頭の傾き
            a = math.radians(tilt)
            x, y = q[0] - hc[0], q[1] - hc[1]
            return (hc[0] + x * math.cos(a) - y * math.sin(a), hc[1] + x * math.sin(a) + y * math.cos(a))

        def RP(pts):
            return [rot(q) for q in pts]
        # 後ろ髪
        if L["hair_len"] > 0:
            hl = L["hair_len"]
            g.poly(RP(hull(circle_pts((hc[0] - s * R * 0.55, hc[1] - R * 0.35), R * 0.5, R * (0.55 + 0.5 * hl)))), hair)
        else:
            g.poly(RP(circle_pts((hc[0] - s * R * 0.42 * at, hc[1] - R * 0.08), R * 0.93, R * 0.9)), hair, outline=True)
        # 耳
        if at > 0.2:
            g.poly(RP(circle_pts((hc[0] - s * R * (0.9 - 0.55 * at), hc[1] - R * 0.12), 3.3, 4.0)), skin)
        else:
            for k in (-1, 1):
                g.poly(RP(circle_pts((hc[0] + k * R * 0.95, hc[1] - R * 0.12), 3.0, 4.0)), skin)
        # 顔
        face_c = (hc[0] + s * at * R * 0.06, hc[1] - R * 0.03)
        g.poly(RP(circle_pts(face_c, R * 0.97, R * 0.95, n=36)), skin)
        g.shade(RP(circle_pts((face_c[0] - s * R * 0.5, face_c[1] - R * 0.45), R * 0.55, R * 0.45, n=20)), skin_sh + (70,))
        fx = hc[0] + t * R * 0.40
        ey = hc[1] - R * 0.10
        # ひげ
        beard = L["beard"]
        dark = mix(hair, skin, 0.25)
        if beard in ("full", "stubble", "chin", "goatee"):
            al = {"full": 235, "stubble": 95, "chin": 210, "goatee": 230}[beard]
            if beard in ("full", "stubble"):
                jaw = circle_pts((face_c[0], face_c[1]), R * 0.95, R * 0.93, n=24, a0=200, a1=340)
                inner = circle_pts((fx, hc[1] - R * 0.36), R * 0.6, R * 0.34, n=16, a0=340, a1=200)
                g.shade(RP(jaw + inner), dark + (al,))
            else:
                g.shade(RP(circle_pts((fx, hc[1] - R * 0.80), R * 0.24, R * 0.16)), dark + (al,))
        if beard in ("mustache", "goatee", "full"):
            g.stroke(RP([(fx - R * 0.26, hc[1] - R * 0.50), (fx, hc[1] - R * 0.44), (fx + R * 0.26, hc[1] - R * 0.50)]),
                     1.9, dark)
        # 目とまゆ(全員おなじ記号の顔。似顔絵にはしない)
        sep = R * 0.40 * (1 - 0.30 * at)
        ry0 = {"round": 4.5, "sharp": 4.0, "narrow": 3.1, "calm": 3.7}.get(L["eyes"], 4.0)
        lx, ly = {"focus": (0.9, 0.0), "grit": (0.9, 0.0), "cool": (0.7, 0.0), "smile": (0.6, 0.7),
                  "shock": (0.0, 0.0), "shout": (0.3, 0.5)}.get(expr, (0.6, 0.0))
        slant = {"focus": 1.0, "grit": 1.9, "cool": 0.8, "smile": -0.3, "shock": -1.2, "shout": 1.7}.get(expr, 0.8)
        eyes = []
        for k in (-1, 1):
            far_eye = (k == s) and at > 0.1
            ex = fx + k * sep
            rx = 3.5 * (1 - 0.30 * at) if far_eye else 3.8
            ry = ry0 * (0.85 if expr in ("grit", "shout") else 1.15 if expr == "shock" else 1.0)
            if abs(ex + k * rx - hc[0]) > R * 0.95:
                continue
            eyes.append((ex, rx, ry, k))
        for ex, rx, ry, k in eyes:
            g.poly(RP(circle_pts((ex, ey), rx, ry, n=20)), (255, 255, 255), ow=0.5)
            pr = rx * 0.70
            pc = (ex + s * lx * rx * 0.28, ey + ly * ry * 0.22)
            g.shade(RP(circle_pts(pc, pr, ry * 0.80, n=16)), INK + (255,))
            g.shade(RP(circle_pts((pc[0] + pr * 0.35, pc[1] + ry * 0.36), pr * 0.30, n=8)), (255, 255, 255, 255))
            # 上まぶた: 顔の中心側を下げると、きりっと見える
            g.stroke(RP([(ex - k * rx * 1.05, ey + ry * 0.78 - slant * 0.55), (ex, ey + ry * 0.98),
                         (ex + k * rx * 1.15, ey + ry * 0.78 + slant * 0.45)]), 1.25, INK)
        by = ey + ry0 + 3.6
        bw = 1.3 + 0.7 * float(L["brows"])
        for ex, rx, ry, k in eyes:
            g.stroke(RP([(ex - k * rx * 1.1, by - slant * 0.8), (ex + k * rx * 1.2, by + slant * 0.5)]), bw, hair)
        if L["eyeblack"]:
            for ex, rx, ry, k in eyes:
                g.stroke(RP([(ex - rx, ey - ry - 1.6), (ex + rx, ey - ry - 1.6)]), 1.5, INK)
        # 鼻と口
        nx = fx + s * (1.2 + 1.5 * at)
        g.stroke(RP([(nx, ey - 3.6), (nx + s * 1.5, ey - 5.6), (nx - s * 0.2, ey - 6.2)]), 0.8, mix(skin, INK, 0.55))
        my = hc[1] - R * 0.60
        if expr in ("grit", "shout"):
            w, h = (4.6, 2.3) if expr == "grit" else (4.2, 4.2)
            g.poly(RP(circle_pts((fx, my), w, h, n=14)), (255, 255, 255) if expr == "grit" else (120, 40, 40), ow=0.5)
            if expr == "grit":
                g.stroke(RP([(fx - w, my), (fx + w, my)]), 0.5, INK)
        elif expr == "smile":
            g.stroke(RP([(fx - 4.0, my + 1.0), (fx - 1.5, my - 1.0), (fx + 1.5, my - 1.0), (fx + 4.0, my + 1.0)]), 1.1, INK)
        elif expr == "shock":
            g.poly(RP(circle_pts((fx, my - 0.3), 2.0, 2.6, n=12)), (120, 40, 40), ow=0.5)
        elif expr == "cool":
            g.stroke(RP([(fx - 3.2, my - 0.2), (fx + 1.5, my - 0.4), (fx + 3.6, my + 0.7)]), 1.1, INK)
        else:
            g.stroke(RP([(fx - 3.0, my), (fx + 3.0, my)]), 1.1, INK)
        # 眼鏡
        if L["glasses"]:
            dark_g = L["glasses"] == "sun"
            for ex, rx, ry, k in eyes:
                pts = RP(circle_pts((ex, ey), rx + 1.6, ry + 1.2, n=18))
                if dark_g:
                    g.poly(pts, (30, 30, 40), ow=0.4)
                else:
                    g.stroke(pts + pts[:1], 0.8, INK)
            if len(eyes) == 2:
                g.stroke(RP([(eyes[0][0] + eyes[0][1], ey + 1), (eyes[1][0] - eyes[1][1], ey + 1)]), 0.8, INK)
        # ヘルメット/帽子
        hel = rgb(L["helmet"])
        brim = rgb(L["brim"]) if L["brim"] else hel
        Rh = R * (1.06 if cap else 1.12)
        dc = (hc[0] - s * at * R * 0.05, hc[1] + R * 0.05)
        a_front = 13.0
        a_back = 167.0 + 30.0 * at
        if s > 0:
            dome = circle_pts(dc, Rh, Rh * (0.98 if cap else 1.0), n=30, a0=a_front, a1=a_back)
        else:
            dome = circle_pts(dc, Rh, Rh * (0.98 if cap else 1.0), n=30, a0=180 - a_back, a1=180 - a_front)
        g.poly(RP(dome), hel)
        yb = dc[1] + Rh * math.sin(math.radians(a_front))
        bc = hc[0] + t * R * 1.02
        hl = R * (0.82 - 0.30 * at) * (1.12 if cap else 1.0)
        g.poly(RP(capsule((bc - hl, yb - 0.6 + (0.0 if s > 0 else -at * 2.0)), (bc + hl, yb - 0.6 + (-at * 2.0 if s > 0 else 0.0)),
                          2.3, 2.3)), brim)
        if L["flap"] and not cap and at > 0.2:
            fxp = hc[0] - s * R * (0.86 - 0.45 * at)
            g.poly(RP(circle_pts((fxp, hc[1] - R * 0.05), 5.2, 6.6)), hel)
            g.shade(RP(circle_pts((fxp, hc[1] - R * 0.05), 1.6, 2.0)), INK + (200,))
        # つや
        hi = circle_pts((dc[0] + s * Rh * 0.28, dc[1] + Rh * 0.58), Rh * 0.30, Rh * 0.13, n=14, rot=-20 * s)
        g.shade(RP(hi), (255, 255, 255, 70 if cap else 120))
        if cap:
            g.poly(RP(circle_pts((dc[0], dc[1] + Rh * 0.98), 1.6)), hel, ow=0.5)
        return dict(sweat=rot((hc[0] - s * R * 0.9, hc[1] + R * 0.75)), mouth=rot((fx, my)))


# ------------------------------------------------------------------ 確認用
def sheet(path, spec):
    ch = Chara(spec)
    P = pitcher_poses(ch.form) if ch.role == "pitcher" else batter_poses(ch.form)
    names = list(P.keys())
    sc = 4.2
    cell = (int(Chara.W_U * sc), int(Chara.H_U * sc))
    img = Image.new("RGB", (cell[0] * 4, cell[1] * ((len(names) + 3) // 4)), (38, 66, 58))
    d = ImageDraw.Draw(img)
    for i, n in enumerate(names):
        sp, _ = ch.draw(P[n], sc)
        x, y = (i % 4) * cell[0], (i // 4) * cell[1]
        img.paste(sp, (x, y), sp)
        d.text((x + 12, y + 8), n, fill=(255, 255, 255), font=chara_font(26))
    img.save(path)


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheet", required=True)
    ap.add_argument("--spec", default="{}")
    a = ap.parse_args()
    sheet(a.sheet, json.loads(a.spec))
    print(a.sheet)
