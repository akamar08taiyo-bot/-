#!/usr/bin/env python3
"""映像制作部(ゲーム風オーダー画面版): 打順が流れるように切り替わる動画を作る。

野球ゲームのスタメン発表画面をイメージした独自デザイン。
- 左: 打順表。ハイライトが打順に合わせて滑らかに移動する
- 右: 選手パネル。スライドで入れ替わり、能力ゲージが伸びる
- 下: 歌詞字幕

素材(任意)があると右のパネルが「動く映像」になる:
  episodes/<id>/clips/NN.mp4   動画(あれば最優先)
  episodes/<id>/images/NN.jpg  静止画(ゆっくりズーム・パンして動かす)
  NN は 00=タイトル、01〜=打順の並び順。締め用は打順数+1(無ければ 00 を使う)
レイアウト(--layout または episode.json の "layout"):
  live       左に打順表、右に動く映像+中継風の打者テロップ(素材があるときの既定)
  broadcast  映像を全画面に出し、打者バーと Next を重ねる(全員分の素材が必要)
  panel      素材を使わず、能力パネルだけ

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
import math
import os
import subprocess
import sys

from PIL import Image, ImageChops, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_video import (W, H, font, fit_font, hex_rgb, lyric_lines, char_timeline,  # noqa: E402
                          find_times, slot_cue, write_ass, thumbnail, probe_duration)

FPS = 30
T_TRANS = 0.55                       # 切り替えにかける秒数
LIST_BOX = (30, 140, 500, 940)       # 打順表
PANEL_BOX = (520, 140, 1890, 940)    # 選手パネル(映像の枠)
PW, PH = PANEL_BOX[2] - PANEL_BOX[0], PANEL_BOX[3] - PANEL_BOX[1]
BAT_LABELS = ["ミート", "パワー", "走力", "肩力", "守備力", "捕球"]
# 回ごとの能力の見せ方(Renderer が episode.json から入れる)
#   "ab_show": [["巧打", 1], ["長打", 2], ["走力", 3]]  表示する項目と、ab の何番目かを選ぶ(名前も付け替えられる)
#   "ab_trajectory": false                              「弾道」を出さない
AB = {"show": None, "traj": True}


def bat_items(ab):
    if AB["show"]:
        return [(lab, ab[i]) for lab, i in AB["show"]]
    return list(zip(BAT_LABELS, ab[1:]))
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


def hidden_rows(ep):
    """episode.json の "hide_until_turn": ["4番", "代打"] → その番が来るまで名前を「？？？」にする行の番号。"""
    labels = ep.get("hide_until_turn", [])
    return [i for i, s in enumerate(ep["slots"]) if s["label"] in labels]


def list_layers(ep, hidden=()):
    """打順表: 背景、白文字、濃色文字(ハイライト上用)の3枚と行の高さ。hidden の行は名前を伏せる。"""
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
            d.text((x0 + 22, cy), lab, font=fit_font(d, lab, 100, 32), fill=sub, anchor="lm")
            if s.get("pos"):
                d.text((x0 + 150, cy), s["pos"], font=font(30, False), fill=col, anchor="mm")
            name = "？？？" if i in hidden else s["name"]
            d.text((x0 + 184, cy), name, font=fit_font(d, name, x1 - x0 - 200, 38),
                   fill=(accent if i in hidden and not dark else col), anchor="lm")
        layers.append(lay)
    return bg, layers[0], layers[1], rh


def card_base(alpha=185):
    img = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, PW - 1, PH - 1], radius=22, fill=(6, 10, 22, alpha))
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
    if ab and AB["traj"]:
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
        items = bat_items(ab)
        for i, (lab, v) in enumerate(items):
            cell(i, lab, v, v, rank(v))
        rows = (len(items) + 1) // 2
        # 成績は3行とも枠に収める。ゲージが3段のときは字を小さく、行間も詰める
        sy, sf = 370 + rows * 92, font(33 if rows >= 3 else 42, False)
    elif pit:
        cell(0, "球速", 0, pit[0], None)
        cell(1, "コントロール", pit[1], pit[1], rank(pit[1]))
        cell(2, "スタミナ", pit[2], pit[2], rank(pit[2]))
        sy, sf = 600, font(46, False)
    else:
        sy, sf = 400, font(58, False)
    if ab or pit:
        d.text((PW - 28, PH - 24), ep.get("ability_note_short", "※能力値は制作者の独自評価"), font=font(22, False),
               fill=(205, 205, 215), anchor="rm")
    step = sf.size + (12 if ab and len(bat_items(ab)) > 4 else 16)
    for k, st in enumerate(s["stats"][:3]):
        y = sy + k * step
        d.rectangle([46, y + 8, 58, y + sf.size], fill=accent + (255,))
        shadow_text(d, (80, y), st, fit_font(d, st, PW - 130, sf.size, False), (255, 255, 255, 255), off=3)
    return img, gauges


def card_title(ep, alpha=185):
    accent = hex_rgb(ep["accent_color"])
    img, d = card_base(alpha)
    y = 150
    for line in ep["short_title"].split("\n"):
        shadow_text(d, (60, y), line, fit_font(d, line, PW - 120, 150), (255, 255, 255, 255), off=7)
        y += 185
    sub = ep.get("title_sub", "1番〜9番+代打・先発・中継ぎ・抑え")
    shadow_text(d, (64, y + 40), sub, fit_font(d, sub, PW - 120, 56, False), accent + (255,), off=3)
    return img, []


def card_outro(ep, alpha=185):
    # 締めの画面。"outro" が無ければ、題の画面に戻る(くり返し再生で、終わりと始まりがつながる)。
    # 「コメントで教えてください」のような呼びかけは出さない(歌として終わらせる)。
    if not ep.get("outro"):
        return card_title(ep, alpha)
    accent = hex_rgb(ep["accent_color"])
    img, d = card_base(alpha)
    o = (list(ep["outro"]) + ["", ""])[:3]
    shadow_text(d, (60, 190), o[0], fit_font(d, o[0], PW - 120, 120), (255, 255, 255, 255), off=7)
    shadow_text(d, (64, 380), o[1], fit_font(d, o[1], PW - 120, 80), accent + (255,))
    shadow_text(d, (64, 530), o[2], fit_font(d, o[2], PW - 120, 80), (255, 255, 255, 255))
    return img, []


# ---------------------------------------------------------------- 素材(動画・静止画)
CLIP_EXT = ("mp4", "mov", "webm", "m4v")
IMAGE_EXT = ("jpg", "jpeg", "png", "webp")


SHOT_SUFFIX = ("", "_2", "_3", "_4", "_5", "_6")
# 仕上げの既定値(episode.json の "grade" で上書き)。上げすぎるとAIっぽいHDR調になるので控えめにする。
#   sharpen 0〜1 / saturation・contrast は倍率 / grain は粒子の強さ(0で無し) / shake は手持ちカメラの揺れ(px)
GRADE = {"sharpen": 0.4, "saturation": 1.04, "contrast": 1.04, "grain": 5.0, "shake": 4.0}
_PROCS = []


def find_shots(ep_dir, idx):
    """その枠のカット一覧。NN, NN_2, NN_3 ... の順。各カットは clips/ の動画を優先し、無ければ images/ の静止画。"""
    shots = []
    for suf in SHOT_SUFFIX:
        hit = None
        for sub, exts in (("clips", CLIP_EXT), ("images", IMAGE_EXT)):
            for ext in exts:
                p = os.path.join(ep_dir, sub, f"{idx:02d}{suf}.{ext}")
                if os.path.exists(p) and not hit:
                    hit = p
        if hit:
            shots.append(hit)
        elif suf:        # 番号が途切れたらそこまで
            break
    return shots


def is_clip(path):
    return path.lower().rsplit(".", 1)[-1] in CLIP_EXT


def still_of(path):
    """静止画、または動画の1秒目のコマを返す。"""
    if not is_clip(path):
        return Image.open(path).convert("RGB")
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-ss", "1", "-i", path, "-frames:v", "1",
                                   "-f", "image2pipe", "-vcodec", "png", "-"])
    import io
    return Image.open(io.BytesIO(raw)).convert("RGB")


def cover(im, size, scale=1.0):
    r = max(size[0] * scale / im.width, size[1] * scale / im.height)
    return im.resize((int(im.width * r + 1), int(im.height * r + 1)), Image.LANCZOS)


def grade_still(im, g):
    """静止画を鮮明にする(彩度・コントラスト・シャープ)。"""
    from PIL import ImageEnhance, ImageFilter
    im = ImageEnhance.Color(im).enhance(g["saturation"])
    im = ImageEnhance.Contrast(im).enhance(g["contrast"])
    if g["sharpen"] > 0:
        im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=int(100 * g["sharpen"]), threshold=2))
    return im


class Shot:
    """1カット。動画は ffmpeg で1コマずつ読み、静止画はカメラワークを付けて動かす。"""

    def __init__(self, path, size, length, move, grade):
        self.path, self.size, self.length, self.move, self.grade = path, size, max(0.1, length), move, grade
        self.clip = is_clip(path)
        self.proc, self.pos, self.buf, self.img = None, -1, None, None

    def _open_clip(self):
        w, h = self.size
        g = self.grade
        speed = max(0.8, min(1.0, probe_duration(self.path) / self.length))   # 少し短い動画はゆっくり流す
        vf = (f"scale={w}:{h}:force_original_aspect_ratio=increase:flags=lanczos,crop={w}:{h},"
              f"setpts=PTS/{speed:.4f},fps={FPS}")
        if g["sharpen"] > 0:
            vf += f",cas={min(1.0, g['sharpen']):.2f}"
        vf += f",eq=saturation={g['saturation']:.2f}:contrast={g['contrast']:.2f}"
        self.proc = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-stream_loop", "-1", "-i", self.path, "-an", "-vf", vf,
             "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        _PROCS.append(self.proc)

    def frame(self, lt):
        w, h = self.size
        if self.clip:
            if self.proc is None:
                self._open_clip()
            want, n = int(lt * FPS), w * h * 3
            while self.pos < want:
                b = self.proc.stdout.read(n)
                if len(b) < n:
                    break
                self.buf, self.pos = b, self.pos + 1
            return Image.frombytes("RGB", (w, h), self.buf) if self.buf else Image.new("RGB", (w, h))
        if self.img is None:
            self.img = grade_still(cover(Image.open(self.path).convert("RGB"), self.size, 1.18), self.grade)
        u = max(0.0, min(1.0, lt / self.length))
        kind = self.move
        slow = min(0.10, 0.04 * self.length)       # ゆっくり寄るのは毎秒4%・合計10%まで(超えるとスライドショーに見える)
        z0, z1, fx0, fx1, fy = 1.0, 1.0 + slow, 0.5, 0.5, 0.45
        if kind == "pull":            # 引く
            z0, z1 = 1.0 + slow, 1.0
        elif kind == "pan_r":
            fx0, fx1 = 0.3, 0.7
        elif kind == "pan_l":
            fx0, fx1 = 0.7, 0.3
        elif kind == "crash":         # 打った瞬間: 4コマで一気に寄って止める
            u = min(1.0, lt / (4 / FPS))
            z0, z1 = 1.0, 1.13
        z = z0 + (z1 - z0) * u
        bw, bh = w / z, h / z
        # 手持ちカメラのわずかな揺れ(2つの遅い波)。打った瞬間は大きく揺れてすぐ収まる
        amp = self.grade.get("shake", 0) * w / 1370
        ph = sum(self.path.encode()) % 100
        dx = amp * (math.sin(2 * math.pi * 0.9 * lt + ph) + 0.6 * math.sin(2 * math.pi * 2.3 * lt + ph * 1.7))
        dy = amp * (math.sin(2 * math.pi * 1.1 * lt + ph * 0.6) + 0.6 * math.sin(2 * math.pi * 2.9 * lt + ph))
        if kind == "crash" and lt < 0.3:
            k = 16 * w / 1370 * (1 - lt / 0.3) ** 2
            dx += k * math.sin(2 * math.pi * 14 * lt)
            dy += k * math.cos(2 * math.pi * 11 * lt)
        x0 = min(max(0.0, (self.img.width - bw) * (fx0 + (fx1 - fx0) * u) + dx), self.img.width - bw)
        y0 = min(max(0.0, (self.img.height - bh) * fy + dy), self.img.height - bh)
        return self.img.resize((w, h), Image.BICUBIC, box=(x0, y0, x0 + bw, y0 + bh))

    def close(self):
        if self.proc:
            self.proc.kill()
            self.proc.wait()
            self.proc = None
        self.img = None


# カットの数ごとの、長さの配分とカメラワーク。"crash" が「打った瞬間」のカット(フラッシュは1人1回、ここだけ)
#   3カット: 構え → 打った瞬間 → 見せ場      4カット: 構え → 手元 → 打った瞬間 → 見せ場
SHOT_PLAN = {
    1: ([1.0], ["push"]),
    2: ([0.50, 0.50], ["push", "crash"]),
    3: ([0.38, 0.22, 0.40], ["push", "crash", "pull"]),
    4: ([0.34, 0.12, 0.16, 0.38], ["push", "pan_r", "crash", "pull"]),
}


class Media:
    """1枠ぶんの映像。カットを順に流す。frame(tt) は tt が増える順に呼ぶ。"""

    def __init__(self, paths, size, seglen, idx, grade, plain=False):
        n = len(paths)
        weights, moves = SHOT_PLAN.get(n, ([1 / n] * n, ["push", "crash", "pan_r", "pull", "pan_l", "push"][:n]))
        if plain:        # タイトルと締め: 等分に切り替え、寄る→引く→横に振る(打った瞬間の衝撃は入れない)
            weights, moves = [1 / n] * n, ["push", "pull", "pan_r", "pan_l", "push", "pull"][:n]
        if idx % 2 and n == 1:
            moves = ["pan_r"]
        self.moves = moves
        self.starts, t = [], 0.0
        self.shots = []
        for pth, wgt, mv in zip(paths, weights, moves):
            self.starts.append(t)
            self.shots.append(Shot(pth, size, seglen * wgt, mv, grade))
            t += seglen * wgt
        self.cur = 0

    def frame(self, tt):
        """(画像, そのカットに入ってからの秒数) を返す。"""
        while self.cur + 1 < len(self.shots) and tt >= self.starts[self.cur + 1]:
            self.shots[self.cur].close()
            self.cur += 1
        lt = tt - self.starts[self.cur]
        return self.shots[self.cur].frame(lt), lt

    def close(self):
        for sh in self.shots:
            sh.close()


def flash(img, lt, strength=0.6, dur=0.14):
    """カットの頭の白フラッシュ(打った瞬間の衝撃)。"""
    if lt >= dur:
        return img
    a = strength * (1 - lt / dur) ** 2
    return Image.blend(img, Image.new(img.mode, img.size, (255,) * len(img.getbands())), a)


def punch(img, lt, amount=0.06, dur=0.28):
    """カットの頭のパンチズーム(少し大きく出て、すっと戻る)。"""
    if lt >= dur:
        return img
    z = 1 + amount * (1 - lt / dur) ** 2
    w, h = img.size
    bw, bh = w / z, h / z
    return img.resize((w, h), Image.BILINEAR, box=((w - bw) / 2, (h - bh) / 2, (w + bw) / 2, (h + bh) / 2))


# ---------------------------------------------------------------- live: 打順表の横の映像
# 実名の表示の横に実写風の人物が出るので、「本人の映像ではない」ことを常に画面に出す
AI_NOTE = "※映像はAI生成イメージ・人物は架空です(実際の試合映像ではありません)/能力値は独自評価"


def note_image(text, size=22):
    """映像の上に出す小さな注記(影つき)。"""
    f = font(size, False)
    w = int(ImageDraw.Draw(Image.new("RGB", (8, 8))).textlength(text, font=f)) + 16
    img = Image.new("RGBA", (w, size + 14), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.text((9, 8), text, font=f, fill=(0, 0, 0, 210))
    d.text((8, 6), text, font=f, fill=(255, 255, 255, 225))
    return img


def make_window_layers(accent, note=AI_NOTE):
    """映像枠の角丸マスク、下側を暗くするシェード、外枠(注記つき)。"""
    from PIL import ImageFilter
    mask = Image.new("L", (PW, PH), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, PW - 1, PH - 1], radius=22, fill=255)
    shade = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    d = ImageDraw.Draw(shade)
    for y in range(PH):
        a = 0
        if y < 120:
            a = int(90 * (1 - y / 120))
        if y > PH * 0.45:
            a = max(a, int(200 * ((y - PH * 0.45) / (PH * 0.55)) ** 1.4))
        d.line([(0, y), (PW, y)], fill=(0, 0, 0, a))
    vig = Image.new("L", (PW, PH), 0)
    ImageDraw.Draw(vig).rectangle([0, 0, PW, PH], outline=255, width=60)
    vig = vig.filter(ImageFilter.GaussianBlur(50)).point(lambda v: int(v * 0.5))
    shade.alpha_composite(Image.merge("RGBA", (*[Image.new("L", (PW, PH), 0)] * 3, vig)))
    frame = Image.new("RGBA", (PW, PH), (0, 0, 0, 0))
    ImageDraw.Draw(frame).rounded_rectangle([1, 1, PW - 2, PH - 2], radius=22, outline=accent + (255,), width=4)
    if note:
        ni = note_image(note)
        frame.alpha_composite(ni, (PW - ni.width - 16, 12))
    return mask, shade, frame


def make_hud(ep, s, maxw=PW - 48):
    """映像の下に重ねる中継風テロップ(打順・名前・能力・実績)と、伸ばすゲージの一覧。"""
    accent = hex_rgb(ep["accent_color"])
    base = hex_rgb(ep["team_color"])
    ab, pit = s.get("ab"), s.get("pit")
    fg = Image.new("RGBA", (maxw, 420), (0, 0, 0, 0))
    d = ImageDraw.Draw(fg)
    lab = s["label"] + (" " + s["pos"] if s.get("pos") else "")
    lf = font(50)
    lw = int(d.textlength(lab, font=lf) + 44)
    extra = f"弾道 {ab[0]}" if ab and AB["traj"] else (s.get("pos_full") or "")
    ef = font(36, False)
    ew = int(d.textlength(extra, font=ef) + 40) if extra else 0
    nf = fit_font(d, s["name"], maxw - lw - ew - 70, 72)
    top_w = int(lw + 30 + d.textlength(s["name"], font=nf) + 34 + ew)
    d.text((lw + 30, 44), s["name"], font=nf, fill=(255, 255, 255), anchor="lm")
    if extra:
        d.text((top_w - 26, 46), extra, font=ef, fill=accent, anchor="rm")
    width, y, gauges = top_w, 104, []
    cells = []
    if ab:
        cells = bat_items(ab)
    elif pit:
        cells = [("球速", None), ("コントロール", pit[1]), ("スタミナ", pit[2])]
    for i, (name, v) in enumerate(cells):
        x, cy = 22 + (i % 3) * 384, y + (i // 3) * 58 + 26
        d.text((x, cy), name, font=fit_font(d, name, 138, 30, False), fill=(232, 232, 242), anchor="lm")
        if v is None:
            d.text((x + 146, cy + 2), f"{pit[0]}km/h", font=font(44), fill=(255, 255, 255), anchor="lm")
            continue
        col = RANK_COLORS[rank(v)]
        d.rounded_rectangle([x + 146, cy - 23, x + 192, cy + 23], radius=8, fill=col)
        d.text((x + 169, cy + 2), rank(v), font=font(38), fill=(20, 20, 28), anchor="mm")
        d.rounded_rectangle([x + 204, cy - 7, x + 314, cy + 7], radius=7, fill=(255, 255, 255, 50))
        gauges.append((x + 204, cy - 7, x + 314, cy + 7, v / 100, col))
        d.text((x + 324, cy + 1), str(v), font=font(30), fill=(255, 255, 255), anchor="lm")
        width = max(width, x + 380)
    if cells:
        y += ((len(cells) + 2) // 3) * 58 + 10
    nst = 2 if len(cells) > 3 else 3        # ゲージが1段なら、成績を3行出せる
    for st in s["stats"][:nst]:
        f = fit_font(d, "▶ " + st, maxw - 50, 34, False)
        d.text((24, y + 22), "▶ " + st, font=f, fill=(255, 255, 255), anchor="lm")
        width = max(width, int(24 + d.textlength("▶ " + st, font=f) + 30))
        y += 46
    width, h = min(maxw, width), y + 14
    img = Image.new("RGBA", fg.size, (0, 0, 0, 0))
    b = ImageDraw.Draw(img)
    b.rectangle([0, 0, lw, 88], fill=accent + (255,))
    b.text((lw / 2, 44), lab, font=lf, fill=(16, 16, 24), anchor="mm")
    b.rectangle([lw, 0, top_w, 88], fill=tuple(int(c * 0.35) for c in base) + (240,))
    b.rectangle([0, 88, width, 96], fill=accent + (255,))
    b.rectangle([0, 96, width, h], fill=(0, 0, 0, 150))
    img.alpha_composite(fg)
    return img.crop((0, 0, width + 1, h)), gauges


# ---------------------------------------------------------------- broadcast: 全画面の中継風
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
        items = bat_items(ab)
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
    extra = f"弾道 {s['ab'][0]}" if s.get("ab") and AB["traj"] else (s.get("pos_full") or "")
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
    hide = hidden_rows(ep)
    nxt = [dict(sl, name="？？？") if j in hide else sl for j, sl in enumerate(ep["slots"])][i + 1:i + 3]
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
def draw_gauges(region, gauges, ox, prog, oy=0):
    d = ImageDraw.Draw(region)
    for (x0, y0, x1, y1, v, col) in gauges:
        w = (x1 - x0) * v * prog
        if w > 2:
            d.rounded_rectangle([x0 + ox, y0 + oy, x0 + ox + w, y1 + oy], radius=8, fill=col)


class Renderer:
    def __init__(self, ep, ep_dir, seg, layout="auto"):
        self.ep, self.seg = ep, seg
        AB.update(show=ep.get("ab_show"), traj=ep.get("ab_trajectory", True))
        self.n = n = len(ep["slots"])
        self.accent = hex_rgb(ep["accent_color"])
        self.stripes, self.sweep = make_stripes(), make_sweep()
        self.header = make_header(ep)
        self.lbg, self.ltxt, self.ldark, self.rh = list_layers(ep)
        self.hide, self._lists = hidden_rows(ep), {}
        note = ep.get("ai_note", AI_NOTE)
        self.cards = [card_title(ep)] + [card_slot(ep, sl) for sl in ep["slots"]] + [card_outro(ep)]
        self.row_y = [LIST_BOX[1] + 12 + i * self.rh for i in range(n)]
        paths = [find_shots(ep_dir, k) for k in range(n + 2)]
        paths[n + 1] = paths[n + 1] or paths[0]
        slots_ok = [bool(p) for p in paths[1:n + 1]]
        layout = layout if layout != "auto" else ep.get("layout", "auto")
        if layout == "auto":
            layout = "live" if any(slots_ok) else "panel"
        if layout == "broadcast" and not all(slots_ok):
            print("broadcast には全員分の素材が必要なので live にします", file=sys.stderr)
            layout = "live"
        if layout == "panel":
            paths = [[] for _ in range(n + 2)]
        self.layout = layout
        self.broadcast = layout == "broadcast"
        size = (W, H) if self.broadcast else (PW, PH)
        grade = dict(GRADE, **ep.get("grade", {}))
        self.media = [Media(p, size, seg[k + 1] - seg[k], k, grade, plain=k in (0, n + 1)) if p else None
                      for k, p in enumerate(paths)]
        self.shot_count = sum(len(p) for p in paths[1:n + 1])
        self._grain, self._gi = [], 0
        if grade.get("grain", 0) > 0 and any(paths):
            for _ in range(7):
                nz = Image.effect_noise(size, grade["grain"])
                self._grain.append(Image.merge("RGB", (nz, nz, nz)))
        self.bg = make_background(ep)
        if layout == "live":
            self.wmask, self.wshade, self.wframe = make_window_layers(self.accent, note)
            self.huds = [make_hud(ep, sl) for sl in ep["slots"]]
            self.overlays = {0: card_title(ep, 105)[0], n + 1: card_outro(ep, 105)[0]}
        if self.broadcast:
            from PIL import ImageFilter
            self.shade = make_shade()
            self.bars = [make_batter_bar(ep, sl) for sl in ep["slots"]]
            self.nexts = [make_next_bar(ep, i) for i in range(n)]
            self.corner = make_corner(ep)
            self.note = note_image(note) if note else None
            blur = cover(still_of((paths[0] or paths[1])[0]), (W, H)).crop((0, 0, W, H)).filter(ImageFilter.GaussianBlur(14))
            self.bg = Image.blend(blur, Image.new("RGB", (W, H)), 0.45)

    def grain(self, img):
        """薄いフィルム粒子を毎コマ変えて重ねる(写真らしさが出て、のっぺりした肌をごまかせる)。"""
        if not self._grain:
            return img
        self._gi = (self._gi + 1) % len(self._grain)
        g = self._grain[self._gi]
        return ImageChops.add(img, g if g.mode == img.mode else g.convert(img.mode), 1, -128)

    def list_text(self, k):
        """k 番目の区間で見せる打順表の文字(まだ番が来ていない伏せ行は「？？？」)。"""
        hid = tuple(i for i in self.hide if i + 1 > k)
        if not hid:
            return self.ltxt, self.ldark
        if hid not in self._lists:
            _, a, b, _ = list_layers(self.ep, hid)
            self._lists[hid] = (a, b)
        return self._lists[hid]

    def is_photo(self, k):
        return self.broadcast and 1 <= k <= self.n

    def release(self, k):
        if 0 <= k < len(self.media) and self.media[k]:
            self.media[k].close()

    def close(self):
        for k in range(len(self.media)):
            self.release(k)

    def content(self, k, tt):
        """右パネルの中身(RGBA)。素材があれば動く映像+テロップ、無ければ能力パネル。"""
        card, gauges = self.cards[k]
        m = self.media[k]
        if m is None:
            img = card.copy()
            draw_gauges(img, gauges, 0, ease((tt - 0.2) / 0.8))
            return img
        img, lt = m.frame(tt)
        if 1 <= k <= self.n:
            # 枠が滑り込んだ直後と、カットが替わる瞬間に「打った瞬間」の衝撃を入れる
            if len(m.shots) == 1:
                img = flash(punch(img, tt - T_TRANS), tt - T_TRANS) if tt >= T_TRANS else img
            elif m.moves[m.cur] == "crash":
                img = flash(img, lt, 0.8, 0.09)
        img = self.grain(img).convert("RGBA")
        img.alpha_composite(self.wshade)
        if 1 <= k <= self.n:
            hud, hg = self.huds[k - 1]
            p = ease((tt - 0.15) / 0.5)
            x, y = 24 - int((1 - p) * (hud.width + 40)), PH - hud.height - 24
            img.paste(hud, (x, y), hud)
            draw_gauges(img, hg, x, ease((tt - 0.45) / 0.8), y)
        else:
            ov = self.overlays[k]
            img.paste(ov, (0, 0), ov)
        img.putalpha(self.wmask)
        img.alpha_composite(self.wframe)
        return img

    # ---- 打順表+パネル(タイトル・締め・画像なしの回)
    def panel_frame(self, k, tt, t):
        frame = self.bg.copy()
        off = int(t * 24) % 120
        frame.paste(self.stripes, (-off, 0), self.stripes)
        sx = int(((t % 7.0) / 7.0) * (W + 900)) - 700
        frame.paste(self.sweep, (sx, 0), self.sweep)
        frame.paste(self.header, (0, 0), self.header)
        n, rh = self.n, self.rh
        ltxt, ldark = self.list_text(k)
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
                strip = ltxt.crop((lx0, y0, lx1, int(y0 + rh)))
                frame.paste(strip, (lx0 - int((1 - q) * 80), y0), strip)
        else:
            frame.paste(ltxt, (0, 0), ltxt)
        if box:
            dk = ldark.crop(box)
            frame.paste(dk, box[:2], dk)

        region = frame.crop(PANEL_BOX)
        img = self.content(k, tt)
        slide_from_prev = k > 0 and tt < T_TRANS and not self.is_photo(k - 1)
        if slide_from_prev:
            p = ease(tt / T_TRANS)
            old = self.content(k - 1, self.seg[k] - self.seg[k - 1] + tt)
            ox = -int(p * PW * 0.6)
            region.paste(old, (ox, 0), old)
            nx = int((1 - p) * PW)
            region.paste(img, (nx, 0), img)
            wx = nx - 160
            ImageDraw.Draw(region).polygon([(wx, PH), (wx + 90, PH), (wx + 250, 0), (wx + 160, 0)], fill=self.accent)
        else:
            in_x = int((1 - ease(tt / 0.6)) * PW * 0.4) if k == 0 or k == n + 1 else 0
            region.paste(img, (in_x, 0), img)
        frame.paste(region, PANEL_BOX[:2])
        return frame

    # ---- 中継風: 写真+打者バー+Next
    def photo_frame(self, k, tt):
        i = k - 1
        m = self.media[k]
        frame, lt = m.frame(tt)
        if m.moves[m.cur] == "crash":
            frame = flash(frame, lt, 0.8, 0.09)
        frame = self.grain(frame)
        frame.paste(self.shade, (0, 0), self.shade)
        frame.paste(self.corner, (40, 40), self.corner)
        if self.note:
            frame.paste(self.note, (40, 160), self.note)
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
    ap.add_argument("--layout", default="auto", choices=["auto", "live", "broadcast", "panel"])
    ap.add_argument("--height", type=int, default=1440, choices=[1080, 1440, 2160],
                    help="書き出す縦の画素数。1440以上で上げるとYouTubeで鮮明に見えやすい")
    ap.add_argument("--crf", type=int, default=17, help="画質(小さいほど高画質・大きなファイル)")
    ap.add_argument("--lead", type=float, default=0.3,
                    help="前奏を切る: 最初の歌い出しの、この秒数だけ前から始める(歌詞の時刻が要る)。-1で切らない")
    ap.add_argument("--start", type=float, default=0.0, help="確認用: この秒から書き出す")
    ap.add_argument("--length", type=float, default=0.0, help="確認用: この秒数だけ書き出す")
    a = ap.parse_args()

    ep = json.load(open(a.episode, encoding="utf-8"))
    ep_dir = os.path.dirname(os.path.abspath(a.episode))
    lines = lyric_lines(open(a.lyrics, encoding="utf-8").read())
    words = []
    if a.alignment and os.path.exists(a.alignment):
        words = json.load(open(a.alignment, encoding="utf-8")).get("words", [])
    os.makedirs(a.out, exist_ok=True)
    dur = probe_duration(a.audio)
    # 前奏を切る: 歌い出しの a.lead 秒前から始める。0秒目から歌が聞こえないと、すぐ閉じられる。
    cut = 0.0
    firsts = [w.get("start_s", w.get("start")) for w in words if str(w.get("word") or w.get("text") or "").strip()]
    firsts = [t for t in firsts if t is not None]
    if firsts and a.lead >= 0:
        cut = max(0.0, min(firsts) - a.lead)
        if cut < 0.15:
            cut = 0.0
    if cut:
        for w in words:
            for key in ("start_s", "end_s", "start", "end"):
                if w.get(key) is not None:
                    w[key] = max(0.0, w[key] - cut)
        dur -= cut
        print(f"前奏を {cut:.2f} 秒切った(歌い出しは {a.lead:.1f} 秒から)", file=sys.stderr)
    text, times = char_timeline(words, lines, dur)

    cues = [slot_cue(s) for s in ep["slots"]] + [ep.get("outro_cue", lines[-2])]
    starts = find_times(text, times, cues)
    if "outro_at" in ep:              # 元の音声での秒。前奏を切った分だけ前へずらす
        starts[-1] = max(0.0, float(ep["outro_at"]) - cut)
    seg = [0.0] + starts
    for k in range(1, len(seg)):
        if seg[k] is None or seg[k] <= seg[k - 1]:
            seg[k] = seg[k - 1] + 3.0
    seg.append(dur)

    ass = os.path.join(a.out, "lyrics.ass")
    write_ass(ass, lines, find_times(text, times, lines), dur)
    s = open(ass, encoding="utf-8").read().replace("Black,62,", "Black,54,").replace(",46,1\n", ",30,1\n")
    open(ass, "w", encoding="utf-8").write(s)

    r = Renderer(ep, ep_dir, seg, a.layout)
    print("mode:", r.layout, file=sys.stderr)
    out_mp4 = os.path.join(a.out, "video.mp4")
    t0 = a.start
    t1 = min(dur, t0 + a.length) if a.length else dur
    ff = subprocess.Popen([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-ss", f"{t0 + cut:.3f}", "-i", a.audio,
        "-vf", (f"scale=-2:{a.height}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,"
                f"setpts=PTS+{t0:.3f}/TB,ass={ass},setpts=PTS-STARTPTS"),
        "-c:v", "libx264", "-preset", "medium", "-crf", str(a.crf),
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        *(["-af", "afade=t=in:st=0:d=0.04"] if cut and t0 == 0 else []),      # 切り口の「プチッ」を防ぐ
        "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", out_mp4],
        stdin=subprocess.PIPE)

    k = 0
    try:
        for fi in range(int(t0 * FPS), int(t1 * FPS) + 1):
            t = fi / FPS
            while k + 1 < len(r.cards) and t >= seg[k + 1]:
                r.release(k - 1)
                k += 1
            tt = t - seg[k]
            frame = r.frame(k, tt, t)
            # 全画面の映像が絡む切り替えはクロスフェード
            if k > 0 and tt < T_TRANS and (r.is_photo(k) or r.is_photo(k - 1)):
                prev = r.frame(k - 1, seg[k] - seg[k - 1] + tt, t)
                frame = Image.blend(prev, frame, ease(tt / T_TRANS))
            ff.stdin.write(frame.tobytes())
        ff.stdin.close()
        if ff.wait() != 0:
            sys.exit("ffmpeg failed")
    finally:              # 途中で止まっても、動画を読む裏のプロセスを残さない
        r.close()
        for pr in _PROCS:
            if pr.poll() is None:
                pr.kill()
        if ff.poll() is None:
            ff.kill()

    thumbnail(ep, os.path.join(a.out, "thumbnail.jpg"))
    json.dump({"segments": seg, "cues": cues, "mode": r.layout, "shots": r.shot_count, "height": a.height,
               "intro_cut": round(cut, 3)},
              open(os.path.join(a.out, "timing.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(out_mp4)


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    main()
