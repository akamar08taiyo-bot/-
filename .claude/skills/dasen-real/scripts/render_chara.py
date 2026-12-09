#!/usr/bin/env python3
"""映像制作部: 自作のデフォルメキャラで「最強打線」動画を作る。

- 打順の一覧は、画面のどこにも出さない(次がだれかは、歌われるまで分からない)。
- 1人ずつ: 影絵で登場 → 名前が歌われた瞬間に色がつく → 特殊能力の札が体の部位へ線でつながる
  → 数字が歌われたら巨大な数字 → 打球(投球)が画面を突き破って次の人へ。
- 強みは金の札、弱点は黄と黒の「使用上の注意」ラベル。どちらも成績の数字を根拠に添える。
- 絵も画面の作りも自作。既存ゲームのキャラ、画面、能力の表し方(ランクの色分けなど)は使わない。

使い方:
  python3 render_chara.py --episode episodes/<id>/episode.json --lyrics lyrics.txt \
      --audio song.mp3 --alignment alignment.json --out out_dir
  曲がまだ無いとき(試し見): --duration 120 を付けると、歌詞の字数で時刻を割りふって無音で作る。
  確認用: --stills 1.0,5.2,9.8 (その秒の絵を PNG で出す) / --start 0 --length 15 (一部だけ作る)
  速く作る: --jobs 4 (区間に分けて同時に描き、あとでつなぐ)
"""
import argparse
import difflib
import functools
import json
import math
import os
import random
import re
import subprocess
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import utf8io  # noqa: E402
from gfx import (W, H, INK, PAPER, GOLD, HOT, CAUTION, rgb, mix, lum, clamp, ease, ease_out, back_out,  # noqa: E402
                 text_sprite, put, tag_sprite, leader, silhouette, Stage, ground_shadow, burst, radar)
from chara import Chara, batter_poses, pitcher_poses, batter_motion, pitcher_motion  # noqa: E402
from render_video import norm, lyric_lines, probe_duration, slot_cue  # noqa: E402

FPS = 30
CX, GROUND, CSCALE = 960, 856, 6.4      # 主役のキャラ: 足もとの位置と大きさ
IMPACT = (960, 470)                     # 打球が画面に当たる場所
PIERCE = 0.26                           # 画面を突き破って次へ移る時間(秒)
PIERCE_LEAD = 0.34                      # その前、打ってから当たるまで
WIPE = 0.44
HOLD = 0.09                             # 打った瞬間に止める時間
TAG_ROWS = (318, 454, 590, 726)
ROW_SCALE, ROW_GROUND = 2.7, 936        # サビで全員が並ぶときの大きさと足もと


def ease_in(t):
    t = clamp(t)
    return t * t


# ------------------------------------------------------------------ 歌詞 → 画面の文字
KNUM = "〇一二三四五六七八九"
KUNIT = {"十": 10, "百": 100, "千": 1000}
NUM_RE = re.compile(r"^([〇一二三四五六七八九十百千]+)(.*)$")
COUNTERS = ("年連続", "試合", "安打", "打点", "本塁打", "盗塁", "奪三振", "セーブ", "ホールド", "連勝", "完投", "打席",
            "打数", "年", "度", "回", "勝", "敗", "本", "位", "番", "人", "冠", "割", "歳", "個")
UNITS = ("年連続", "試合連続", "試合", "安打", "打点", "本塁打", "盗塁", "奪三振", "セーブ", "ホールド", "連勝", "完投",
         "打席", "勝", "敗", "本")
RATES = ("打率", "出塁率", "長打率", "防御率", "勝率", "得点圏")
NOCONV = ("一本足", "一発", "一打", "一流", "一気", "一筋", "一人", "二人三脚", "三者", "十分", "一塁", "二塁", "三塁",
          "一二塁", "二遊間", "三遊間", "四球", "三振", "二刀流", "一軍", "二軍", "千葉", "百獣", "三冠王")
YEAR_RE = re.compile(r"^年(から|には|に|の|は|も|まで|以降)?$")
BIG_RE = re.compile(r"^(\.\d+|\d+\.\d+|\d+)(.*)$")


def kan2int(s):
    """漢数字 → (数, 位取りなしの並びか)。「三五八」は 358(並び)、「二百九」は 209"""
    if not any(c in KUNIT for c in s):
        return int("".join(str(KNUM.index(c)) for c in s)), True
    total = cur = 0
    for c in s:
        if c in KNUM:
            cur = KNUM.index(c)
        else:
            total += (cur or 1) * KUNIT[c]
            cur = 0
    return total + cur, False


def is_num(tok):
    return bool(tok) and all(c in KNUM or c in KUNIT for c in tok)


def telop(tokens, override=None):
    """歌うための書き方(漢数字・ひらがな)を、画面用の書き方に直す。語の数は変えない('' は出さない語)。
    例: 打率 三五八 二百九 安打 → 打率 .358 209 安打 / 四百 二十四 ホールド → 424 '' ホールド"""
    if override:
        o = override.split(" ")
        if len(o) == len(tokens):
            return ["" if x == "_" else x for x in o]
    out = list(tokens)
    n, i = len(tokens), 0
    while i < n:
        tok = tokens[i]
        nxt = tokens[i + 1] if i + 1 < n else ""
        md = re.match(r"^(れい|零|〇|[一二三四五六七八九])点$", tok)
        if md and nxt and all(c in KNUM for c in nxt):          # れい点 六四 → 0.64
            head = "0" if md.group(1) in ("れい", "零", "〇") else str(KNUM.index(md.group(1)))
            out[i], out[i + 1] = head + "." + "".join(str(KNUM.index(c)) for c in nxt), ""
            i += 2
            continue
        m = NUM_RE.match(tok)
        if m and not tok.startswith(NOCONV):
            num, rest = m.group(1), m.group(2)
            pure = rest == ""
            if pure or rest.startswith(COUNTERS):
                v, seq = kan2int(num)
                if pure and seq and len(num) >= 2 and i > 0 and tokens[i - 1].endswith(RATES):
                    out[i] = "." + str(v).zfill(len(num))           # 打率 三五八 → .358
                elif pure and not seq and v >= 100 and v % 100 == 0 and is_num(nxt) and \
                        kan2int(nxt)[0] < 100 and (not kan2int(nxt)[1] or len(nxt) == 1):
                    out[i], out[i + 1] = str(v + kan2int(nxt)[0]), ""   # 二百 十六 → 216
                    i += 2
                    continue
                else:
                    if YEAR_RE.match(rest) and 30 <= v <= 99:           # 九十五年から → 1995年から
                        v += 1900
                    out[i] = str(v) + rest
        i += 1
    return out


def big_of(disp, i):
    """その語が「大きく見せる数字」なら {num, unit, prefix} を返す。年や順位は大きくしない"""
    m = BIG_RE.match(disp[i])
    if not m:
        return None
    num, rest = m.groups()
    if "." not in num and (int(num) < 10 or rest.startswith(("年", "番", "位", "度", "回"))):
        return None
    unit = rest
    if not unit:
        for j in range(i + 1, len(disp)):
            if disp[j]:
                unit = next((u for u in UNITS if disp[j].startswith(u)), "")
                break
    else:
        unit = next((u for u in UNITS if rest.startswith(u)), rest if len(rest) <= 2 else "")
    prefix = ""
    for j in range(i - 1, -1, -1):
        if disp[j]:
            prefix = next((r for r in RATES if disp[j].endswith(r)), "")
            break
    return dict(num=num, unit=unit, prefix=prefix)


# ------------------------------------------------------------------ 時刻表
def char_times(words, lines, dur):
    """歌詞の1文字ずつに、歌われる時刻を割りふる。

    時刻合わせ(words)の文字の並びは、歌詞と少しちがうことがある(同じ行が二重に入る、言葉が抜ける)。
    そこで、両方の文字の並びを見比べて、合う所だけ時刻を写す。二重に入った行は、2つを合わせた長さで割りふる。
    """
    text = norm("".join(lines))
    n = len(text)
    if not words:
        return text, [dur * 0.97 * i / max(1, n) for i in range(n)]
    A, ta, tb = [], [], []
    for w in words:
        wt = norm(str(w.get("word") or w.get("text") or ""))
        st = w.get("start_s", w.get("start"))
        if not wt or st is None:
            continue
        en = w.get("end_s", w.get("end", st))
        for k, ch in enumerate(wt):
            A.append(ch)
            ta.append(st + (en - st) * k / len(wt))
            tb.append(st + (en - st) * (k + 1) / len(wt))
    A = "".join(A)
    times = [None] * n
    ops = difflib.SequenceMatcher(None, text, A, autojunk=False).get_opcodes()
    for tag, i1, i2, j1, j2 in ops:
        if tag == "equal":
            for k in range(i2 - i1):
                times[i1 + k] = ta[j1 + k]
    for tag, i1, i2, j1, j2 in ops:              # 二重に入った行: 2つ分の時間を、歌詞の1行に割りふる
        m = j2 - j1
        if tag != "insert" or not 4 <= m <= 40:
            continue
        dup = A[j1:j2]
        if text[i1:i1 + m] == dup and j2 + m <= len(A) and A[j2:j2 + m] == dup:      # 二重の分が前にある
            t0, t1, lo = ta[j1], tb[j2 + m - 1], i1
        elif i1 >= m and text[i1 - m:i1] == dup and j1 >= m and A[j1 - m:j1] == dup:  # 二重の分が後ろにある
            t0, t1, lo = ta[j1 - m], tb[j2 - 1], i1 - m
        else:
            continue
        for k in range(m):
            times[lo + k] = t0 + (t1 - t0) * k / m
    known = [(i, t) for i, t in enumerate(times) if t is not None]
    if not known:
        return text, [dur * 0.97 * i / max(1, n) for i in range(n)]
    if known[0][0] != 0:
        known.insert(0, (0, max(0.0, known[0][1] - 0.08 * known[0][0])))
    if known[-1][0] != n - 1:
        known.append((n - 1, min(dur, known[-1][1] + 0.12 * (n - 1 - known[-1][0]))))
    out = [0.0] * n
    for (i0, t0), (i1, t1) in zip(known, known[1:]):
        for i in range(i0, i1 + 1):
            out[i] = t0 + (t1 - t0) * (i - i0) / max(1, i1 - i0)
    for i in range(1, n):                        # 時刻が後戻りしないようにする
        out[i] = max(out[i], out[i - 1])
    return text, out


def build_timeline(ep, lines, words, dur):
    """歌詞と時刻から、場面の並び(サビ / 1人ずつ / じらし / 締め)を作る"""
    text, times = char_times(words, lines, dur)
    L, pos, last = [], 0, 0.0
    for line in lines:
        toks = []
        for tok in line.split():
            t = max(last, times[min(pos, len(times) - 1)])
            toks.append({"text": tok, "t0": t})
            last = t
            pos += len(norm(tok))
        L.append({"text": line, "toks": toks, "t0": toks[0]["t0"]})
    over = ep.get("telop") or {}
    for i, ln in enumerate(L):
        ln["t1"] = L[i + 1]["t0"] if i + 1 < len(L) else dur
        for j, tk in enumerate(ln["toks"]):
            tk["t1"] = ln["toks"][j + 1]["t0"] if j + 1 < len(ln["toks"]) else min(ln["t1"], tk["t0"] + 1.5)
        ln["disp"] = telop([tk["text"] for tk in ln["toks"]], over.get(ln["text"]))
    count = {}
    for ln in L:
        count[ln["text"]] = count.get(ln["text"], 0) + 1
    slots = ep["slots"]
    cue_idx, start = [], 0
    for s in slots:
        c = norm(slot_cue(s))
        found = next((i for i in range(start, len(L)) if norm(L[i]["text"]).startswith(c)), None)
        if found is None:
            sys.exit(f"歌詞の中に「{slot_cue(s)}」で始まる行が見つからない({s['label']} {s['name']})")
        cue_idx.append(found)
        start = found + 1
    hide = set(ep.get("hide_until_turn") or [])
    tease_lines = set(ep.get("tease_lines") or [])
    cue_at = {ci: k for k, ci in enumerate(cue_idx)}

    def is_hook(i):
        return count[L[i]["text"]] >= 2

    def is_tease(i):
        if is_hook(i):
            return False
        if L[i]["text"] in tease_lines:
            return True
        return (i + 1) in cue_at and slots[cue_at[i + 1]]["label"] in hide

    secs = []
    if cue_idx[0] > 0:
        secs.append({"kind": "hook", "lines": L[:cue_idx[0]], "revealed": 0})
    for k, ci in enumerate(cue_idx):
        nxt = cue_idx[k + 1] if k + 1 < len(cue_idx) else len(L)
        j = ci + 1
        while j < nxt and not is_hook(j) and not is_tease(j):
            j += 1
        secs.append({"kind": "slot", "lines": L[ci:j], "slot": k})
        last_slot = k == len(cue_idx) - 1
        while j < nxt:
            if is_tease(j):
                secs.append({"kind": "tease", "lines": [L[j]], "slot_next": k + 1})
                j += 1
            else:
                j2 = j
                while j2 < nxt and (last_slot or not is_tease(j2)):
                    j2 += 1
                secs.append({"kind": "final" if last_slot else "hook", "lines": L[j:j2], "revealed": k + 1})
                j = j2
    for i, sec in enumerate(secs):
        sec["t0"] = 0.0 if i == 0 else sec["lines"][0]["t0"]
    for i, sec in enumerate(secs):
        sec["t1"] = secs[i + 1]["t0"] if i + 1 < len(secs) else dur
    return secs


def warp(tl, hits):
    """打った瞬間に少し止めて、あとで追いつく(当たりの強さを見せる)"""
    for h in hits:
        if h <= tl < h + HOLD:
            return h
        if h + HOLD <= tl < h + HOLD + 0.5:
            return tl - HOLD * (1 - (tl - h - HOLD) / 0.5)
    return tl


# ------------------------------------------------------------------ 1人ぶんの情報
class Slot:
    def __init__(self, i, d):
        self.i, self.d = i, d
        self.label, self.pos, self.pos_full, self.name = d["label"], d.get("pos", ""), d.get("pos_full", ""), d["name"]
        spec = dict(d.get("chara") or {})
        spec.setdefault("role", "pitcher" if self.label in ("先発", "中継ぎ", "抑え") else "batter")
        spec.setdefault("hand", (d.get("visual") or {}).get("hand", "R"))
        self.chara = Chara(spec)
        self.pitcher = spec["role"] == "pitcher"
        look = self.chara.look
        self.color = rgb(d.get("color") or look["helmet"])           # 球場の色あい
        self.accent = rgb(d.get("accent") or look["trim"])
        if lum(self.accent) < 70:
            self.accent = mix(self.accent, (255, 255, 255), 0.35)
        self.abilities = (d.get("abilities") or [])[:8]
        self.params = d.get("params") or {}
        self.order = self.label[:-1] if self.label.endswith("番") else ""
        self.short = self.order or {"代打": "代", "先発": "先", "中継ぎ": "継", "抑え": "抑"}.get(self.label, self.label[:1])
        self.spot = self.pos if self.pos in SPOT else self.label


SPOT = {"捕": (120, 184), "一": (172, 132), "二": (147, 100), "遊": (93, 100), "三": (68, 132), "左": (46, 64),
        "中": (120, 36), "右": (194, 64), "先発": (120, 137), "指": (30, 180), "代打": (248, 66), "中継ぎ": (248, 114),
        "抑え": (248, 162)}


@functools.lru_cache(maxsize=4)
def map_base():
    """右上の小さな球場図(だれが出たかの印を置く台)"""
    img = Image.new("RGBA", (280, 216), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, 279, 215], radius=18, fill=INK + (205,), outline=PAPER + (255,), width=4)
    d.polygon([(120, 196), (14, 84), (50, 34), (120, 12), (190, 34), (226, 84)], fill=(42, 128, 80, 255))
    d.polygon([(120, 196), (166, 148), (120, 100), (74, 148)], fill=(182, 128, 88, 255))
    d.line([(120, 196), (14, 84)], fill=(245, 240, 225, 255), width=2)
    d.line([(120, 196), (226, 84)], fill=(245, 240, 225, 255), width=2)
    d.line([(234, 30), (234, 190)], fill=PAPER + (90,), width=2)
    for key, lab in (("指", "DH"), ("代打", "代"), ("中継ぎ", "継"), ("抑え", "抑")):
        s = text_sprite(lab, "black", 16, PAPER)
        x, y = SPOT[key]
        img.alpha_composite(s, (int(x - s.width / 2), int(y - 30)))
    return img


@functools.lru_cache(maxsize=64)
def big_sprite(num, unit, prefix):
    """歌われた数字を、キャラの後ろに大きく出す絵"""
    n = text_sprite(num, "dela", 250, GOLD, stroke=16, shadow=10)
    u = text_sprite(unit, "dela", 92, PAPER, stroke=12, shadow=6) if unit else None
    p = text_sprite(prefix, "dela", 70, PAPER, stroke=10, shadow=5) if prefix else None
    top = int(p.height * 0.62) if p else 0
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
    """丸い小さな印(並んだときの打順の番号など)"""
    s = text_sprite(text, "dela", int(size * 0.62), ink)
    r = size // 2
    img = Image.new("RGBA", (size + 8, size + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse([0, 0, size + 7, size + 7], fill=INK + (255,))
    d.ellipse([4, 4, size + 3, size + 3], fill=rgb(fill) + (255,))
    img.alpha_composite(s, (int(4 + r - s.width / 2), int(4 + r - s.height / 2)))
    return img


def band(img, y0, y1, color, u=1.0, slant=60, alpha=235):
    """ななめの色帯(左から伸びる)"""
    if u <= 0:
        return
    x1 = -100 + (W + 300) * clamp(u)
    d = ImageDraw.Draw(img, "RGBA")
    d.polygon([(-100, y0), (x1 + slant, y0), (x1 - slant, y1), (-100, y1)], fill=rgb(color) + (alpha,))
    d.line([(-100, y0), (x1 + slant, y0)], fill=PAPER + (alpha,), width=5)
    d.line([(-100, y1), (x1 - slant, y1)], fill=INK + (alpha,), width=5)


def zoom(img, z, center=(W / 2, H / 2)):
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
    if r >= 12:                                   # 縫い目
        wd = max(2, int(r * 0.07))
        d.arc([x - r * 1.75, y - r * 0.95, x - r * 0.35, y + r * 0.95], -58, 58, fill=HOT + (255,), width=wd)
        d.arc([x + r * 0.35, y - r * 0.95, x + r * 1.75, y + r * 0.95], 122, 238, fill=HOT + (255,), width=wd)


# ------------------------------------------------------------------ 描く人
class Renderer:
    def __init__(self, ep, secs, dur, beat=0.43, beat0=0.0):
        self.ep, self.secs, self.dur, self.beat, self.beat0 = ep, secs, dur, beat, beat0
        self.slots = [Slot(i, d) for i, d in enumerate(ep["slots"])]
        self.stage = Stage()
        self.theme = rgb(ep.get("team_color", "#12324A"))
        self.generic = Chara({"role": "batter", "hand": "R", "look": {"helmet": "#20242E"}})
        self.generic_p = Chara({"role": "pitcher", "hand": "R", "look": {"helmet": "#20242E"}})
        self.note = ep.get("ability_note_short", "能力は成績をもとにした独自評価です(非公式)")
        self.cache = {}
        for sec in secs:
            if sec["kind"] == "slot":
                self.prep_slot(sec)
            elif sec["kind"] in ("hook", "final"):
                self.prep_hook(sec)

    def pulse(self, t):
        return max(0.0, 1.0 - ((t - self.beat0) % self.beat) / self.beat * 4)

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
        final = length - PIERCE_LEAD
        swings = []
        for tb, _, _ in bigs:                    # 数字が歌われる所で打つ(投げる)。間は2.45秒以上あける
            if tb < sec["t_rev"] + 0.9 or final - tb < 2.45 or (swings and tb - swings[-1] < 2.45):
                continue
            swings.append(tb)
        if final > sec["t_rev"] + 0.9:
            swings.append(final)
        sec["swings"], sec["final"] = swings, final
        sec["motion"] = s.chara.motion(length + 2.0, swings, self.beat)
        n = len(s.abilities)
        ta = max(sec["t_rev"] + 0.5, sec["t_cue1"] + 0.12)        # 札は、名乗りの大きな文字が消えてから
        step = clamp((length - 0.9 - ta) / max(1, n - 1), 0.26, 0.75) if n > 1 else 0.5
        sec["tags"] = [ta + i * step for i in range(n)]
        sec["hold"] = max(1.3, step * 1.7)

    def hit_point(self, sec, h):
        key = ("hit", sec["slot"], round(h, 3))
        if key not in self.cache:
            s = self.slots[sec["slot"]]
            _, mk = s.chara.draw(sec["motion"].at(h), CSCALE)
            p = mk["hand"] if s.pitcher else mk.get("bat", mk["hand"])
            self.cache[key] = (CX - mk["anchor"][0] + p[0], GROUND - mk["anchor"][1] + p[1])
        return self.cache[key]

    def id_plate(self, s):
        """左上の名札。上の段に打順と守備位置、下の段に名前"""
        key = ("plate", s.i)
        if key in self.cache:
            return self.cache[key]
        chip = text_sprite(s.label, "dela", 50, INK)
        pos = text_sprite(s.pos_full, "black", 34, INK) if s.pos_full else None
        name = text_sprite(s.name, "dela", 64, PAPER)
        w1 = 30 + chip.width + (18 + pos.width if pos else 0) + 34
        w = max(w1 + 40, name.width + 80)
        h1, h2, sl = 68, 92, 30
        img = Image.new("RGBA", (w + sl + 40, h1 + h2 + 40), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        d.polygon([(-20, h1 + 10), (w + sl + 12, h1 + 10), (w + 12, h1 + h2 + 26), (-20, h1 + h2 + 26)], fill=(0, 0, 0, 110))
        d.polygon([(-20, h1 - 6), (w + sl + 6, h1 - 6), (w + 6, h1 + h2 + 12), (-20, h1 + h2 + 12)], fill=PAPER + (255,))
        d.polygon([(-20, h1), (w + sl - 2, h1), (w, h1 + h2 + 6), (-20, h1 + h2 + 6)], fill=INK + (255,))
        d.polygon([(-20, h1 + h2 - 8), (w + 5, h1 + h2 - 8), (w, h1 + h2 + 6), (-20, h1 + h2 + 6)], fill=s.accent + (255,))
        d.polygon([(-20, 0), (w1 + 26, 0), (w1 + 4, h1 + 4), (-20, h1 + 4)], fill=PAPER + (255,))
        d.polygon([(-20, 6), (w1 + 16, 6), (w1 - 2, h1), (-20, h1)], fill=GOLD + (255,))
        img.alpha_composite(chip, (26, int(6 + (h1 - 6) / 2 - chip.height / 2)))
        if pos:
            img.alpha_composite(pos, (26 + chip.width + 18, int(6 + (h1 - 6) / 2 - pos.height / 2 + 4)))
        img.alpha_composite(name, (30, int(h1 + (h2 - 8) / 2 - name.height / 2)))
        self.cache[key] = img
        return img

    def field_map(self, img, n_rev, current, t):
        base = map_base().copy()
        d = ImageDraw.Draw(base)
        for s in self.slots:
            if s.spot not in SPOT:
                continue
            x, y = SPOT[s.spot]
            if s.i < n_rev:
                d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=PAPER + (255,))
                d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=mix(s.color, (255, 255, 255), 0.18) + (255,))
            else:
                d.ellipse([x - 10, y - 10, x + 10, y + 10], outline=PAPER + (150,), width=2)
        if current is not None and current.spot in SPOT and current.i < n_rev:
            x, y = SPOT[current.spot]
            r = 16 + 3 * math.sin(t * 2 * math.pi / self.beat)
            d.ellipse([x - r, y - r, x + r, y + r], outline=GOLD + (255,), width=4)
        img.paste(base, (W - 280 - 26, 22), base)

    def draw_slot(self, sec, t):
        s = self.slots[sec["slot"]]
        tl = t - sec["t0"]
        rev = tl - sec["t_rev"]
        img = self.stage.frame(s.color, t, self.pulse(t))
        swings = sec["swings"]

        # 歌われた数字(キャラの後ろ)
        for tb, line_end, b in reversed(sec["bigs"]):
            if tl >= tb:
                nxt = min([x[0] for x in sec["bigs"] if x[0] > tb] + [line_end + 0.6])
                a = clamp((nxt - tl) / 0.2)
                u = (tl - tb) / 0.17
                bs = big_sprite(b["num"], b["unit"], b["prefix"])
                fit = min(1.0, 800 / bs.width)
                put(img, bs, CX + 70, 204, scale=fit * (2.1 - 1.1 * back_out(u, 1.4)), rot=-3, alpha=a * min(1.0, u * 2.5))
                break

        # キャラ
        pose = sec["motion"].at(max(0.0, warp(tl, swings)))
        spr, mk = s.chara.draw(pose, CSCALE)
        ox, oy = CX - mk["anchor"][0], GROUND - mk["anchor"][1]

        def part(name):
            p = mk.get(name) or mk["chest"]
            return (ox + p[0], oy + p[1])
        ground_shadow(img, CX, GROUND + 8, 200)
        if rev < 0:
            spr = silhouette(spr)
        elif rev < 0.13:                          # 名前が歌われた瞬間、白く光ってから色がつく
            white = Image.new("RGBA", spr.size, (255, 255, 255, 0))
            white.putalpha(spr.getchannel("A"))
            spr = Image.blend(white, spr, rev / 0.13)
        img.paste(spr, (int(ox), int(oy)), spr)
        if 0 <= rev < 0.32:
            self.stage.speed(img, int(t * FPS), 0.55 * (1 - rev / 0.32), (CX, 520))

        # 打った(投げた)瞬間
        z, zc = 1.0, (CX, 560)
        if 0 <= rev < 0.2:
            z = 1 + 0.03 * (1 - ease_out(rev / 0.2))
        for h in swings:
            dt = tl - h
            if dt < 0:
                continue
            hp = self.hit_point(sec, h)
            last = h == sec["final"]
            if dt < 0.30:
                self.stage.speed(img, int(t * FPS), 0.6 * (1 - dt / 0.30), hp)
                z = max(z, 1 + 0.05 * (1 - ease_out(dt / 0.24)))
                zc = (CX * 0.6 + hp[0] * 0.4, 560)
            if dt < 0.11:
                burst(img, hp[0], hp[1], 70 + 500 * dt, GOLD, 11, rot=t * 200)
            if last:                              # 最後の一打は、こちらへ飛んできて画面に当たる
                u = clamp((dt - HOLD) / (PIERCE_LEAD - HOLD - 0.02))
                if dt >= HOLD:
                    e = ease_in(u)
                    draw_ball(img, hp[0] + (IMPACT[0] - hp[0]) * e, hp[1] + (IMPACT[1] - hp[1]) * e, 14 + 190 * u ** 2.2)
            elif HOLD <= dt < 0.75:               # ふつうの一打は、客席へ飛んでいく
                dx = s.chara.side * (0.5 if s.pitcher else 0.72)
                dy = -0.05 if s.pitcher else -0.62
                v = (dt - HOLD) * 2900
                d = ImageDraw.Draw(img, "RGBA")
                x, y = hp[0] + dx * v, hp[1] + dy * v
                d.line([(hp[0] + dx * v * 0.55, hp[1] + dy * v * 0.55), (x, y)], fill=(255, 255, 255, 150), width=10)
                draw_ball(img, x, y, max(6, 16 - 14 * (dt - HOLD)))

        # 特殊能力の札と、体の部位への線
        tags = []
        for i, ab in enumerate(s.abilities):
            dt = tl - sec["tags"][i]
            if dt < 0:
                continue
            side, row = (-1 if i % 2 == 0 else 1), i // 2
            ts = tag_sprite(ab["name"], ab.get("basis", ""), ab.get("kind", "plus"), 44)
            yc = TAG_ROWS[row]
            xin = 40 + ts.width - 8 if side < 0 else W - 40 - ts.width + 8
            a = min(1.0, dt / 0.1) * clamp((sec["hold"] - dt) / 0.3)
            if a > 0.02 and dt > 0.08:
                col = {"minus": CAUTION, "gold": GOLD}.get(ab.get("kind"), PAPER)
                leader(img, (xin, yc), part(ab.get("part", "chest")), col, a)
            tags.append((ts, side, yc, dt))
        for k, (ts, side, yc, dt) in enumerate(tags):
            if s.abilities[k].get("kind") == "gold" and dt < 0.3:      # 決め手の札は、光って出る
                burst(img, (40 + ts.width / 2) if side < 0 else (W - 40 - ts.width / 2), yc, 120 + 330 * dt, PAPER, 14, rot=t * 160, inner=0.62)
        for k, (ts, side, yc, dt) in enumerate(tags):
            u = dt / 0.2
            put(img, ts, 40 if side < 0 else W - 40, yc, scale=0.35 + 0.65 * back_out(u), rot=(1 - ease_out(u)) * -7 * side,
                anchor="lm" if side < 0 else "rm")

        # 右上: 球場図 / 右下: 独自評価のグラフ / 左上: 名札
        self.field_map(img, sec["slot"] + (1 if rev >= 0 else 0), s, t)
        dock = tl - (sec["t_cue1"] - 0.1)
        if s.params and dock > 0:
            labels = tuple(s.params.keys())
            rd = radar(76, [s.params[k] for k in labels], labels, mix(s.accent, GOLD, 0.5), ease_out(dock / 0.5))
            img.paste(rd, (W - rd.width - 34, H - rd.height - 8), rd)
        if dock > 0:
            pl = self.id_plate(s)
            img.paste(pl, (int(-(1 - ease_out(dock / 0.3)) * pl.width), 22), pl)
        if dock > 0 and s.abilities:
            nt = text_sprite(self.note, "black", 22, PAPER, stroke=4)
            put(img, nt, 34, H - 14, anchor="lb", alpha=0.9)

        # 名乗り(打順・守備位置・名前を大きく)
        if tl < sec["t_cue1"] + 0.2:
            out = clamp((sec["t_cue1"] + 0.2 - tl) / 0.2)
            u = (tl - sec["t_order"]) / 0.16
            if u >= 0:
                if s.order:
                    a = text_sprite(s.order, "dela", 330, GOLD, stroke=18, shadow=12)
                    b = text_sprite("番", "dela", 150, PAPER, stroke=14, shadow=8)
                    put(img, a, 300, 480, scale=2.3 - 1.3 * back_out(u, 1.3), rot=-6, alpha=out)
                    put(img, b, 300 + a.width / 2 + b.width / 2 - 10, 560, scale=min(1.0, 0.5 + u), rot=-6, alpha=out * min(1.0, u))
                else:
                    a = text_sprite(s.label, "dela", 210, GOLD, stroke=18, shadow=12)
                    put(img, a, 330, 470, scale=2.3 - 1.3 * back_out(u, 1.3), rot=-6, alpha=out)
            if sec["t_pos"] is not None and s.pos_full and tl >= sec["t_pos"]:
                u = (tl - sec["t_pos"]) / 0.16
                size = 130 if len(s.pos_full) <= 4 else 100
                p = text_sprite(s.pos_full, "dela", size, PAPER, stroke=14, shadow=8)
                put(img, p, 1590, 470, scale=2.0 - 1.0 * back_out(u, 1.3), rot=5, alpha=out)
            if rev >= 0:
                u = rev / 0.16
                band(img, 868, 1034, mix(s.color, s.accent, 0.35), ease_out(rev / 0.14), alpha=int(235 * out))
                size = 150
                while size > 80 and text_sprite(s.name, "dela", size, PAPER, stroke=14, shadow=8).width > 1500:
                    size -= 10
                nm = text_sprite(s.name, "dela", size, PAPER, stroke=14, shadow=8)
                put(img, nm, CX, 950, scale=1.9 - 0.9 * back_out(u, 1.2), alpha=out)
        else:
            for ln in sec["lines"][1:]:
                if ln["t0"] <= t < ln["t1"] + 0.25 and not any(o["t0"] <= t for o in sec["lines"] if o["t0"] > ln["t0"]):
                    self.lyric_line(img, ln, t)
        return zoom(img, z, zc)

    def lyric_line(self, img, ln, t, y=952, maxw=1230):
        items = [(d, tk) for d, tk in zip(ln["disp"], ln["toks"]) if d]
        size = 80

        def sprites(size):
            out = []
            for d, tk in items:
                num = bool(re.match(r"^[\.\d]", d))
                out.append(text_sprite(d, "dela", int(size * (1.18 if num else 1.0)), GOLD if num else PAPER, stroke=10, shadow=6))
            return out
        sp = sprites(size)
        while size > 44 and sum(x.width for x in sp) + size * 0.3 * (len(sp) - 1) > maxw:
            size -= 6
            sp = sprites(size)
        gap = size * 0.3
        x = CX - (sum(x.width for x in sp) + gap * (len(sp) - 1)) / 2
        for spr, (d, tk) in zip(sp, items):
            u = (t - tk["t0"]) / 0.14
            if u >= 0:
                put(img, spr, x + spr.width / 2, y, scale=0.55 + 0.45 * back_out(u), alpha=min(1.0, u * 3))
            x += spr.width + gap

    # ---------------------------------------------------------- サビ(全員が並ぶ)
    def row_x(self, i):
        n = len(self.slots)
        gaps = [0] * n
        for k in range(1, n):
            gaps[k] = gaps[k - 1] + (26 if (self.slots[k].order == "") != (self.slots[k - 1].order == "") or
                                     (self.slots[k].pitcher != self.slots[k - 1].pitcher) else 0)
        step = (1610 - gaps[-1]) / max(1, n - 1)
        return 155 + i * step + gaps[i]

    def prep_hook(self, sec):
        """歌の言葉ごとに、もう出た人が順番に打つ(投げる)"""
        nrev = sec["revealed"]
        toks = [tk for ln in sec["lines"] for tk in ln["toks"]]
        swings = {i: [] for i in range(nrev)}
        if nrev:
            order = list(range(nrev))
            for m, tk in enumerate(toks):
                if sec["kind"] == "final" and m >= len(toks) - 5:
                    break
                i = order[m % nrev]
                tsw = tk["t0"] - sec["t0"] + 1.0
                if not swings[i] or tsw - swings[i][-1] > 2.5:
                    swings[i].append(tsw)
        sec["row"] = {}
        for i, sw in swings.items():
            s = self.slots[i]
            form = dict(s.chara.form, routine="", guts=False)
            dur = sec["t1"] - sec["t0"] + 3.0
            sec["row"][i] = (pitcher_motion if s.pitcher else batter_motion)(form, dur, sw, self.beat) if sw else None

    def row_static(self, i, scale):
        key = ("row", i, round(scale, 2))
        if key not in self.cache:
            if i in ("bat", "pit"):
                g = self.generic if i == "bat" else self.generic_p
                spr, mk = g.draw((batter_poses({}) if i == "bat" else pitcher_poses({}))["stance" if i == "bat" else "set"], scale)
                spr = silhouette(spr, (10, 12, 20), (120, 140, 180))
            else:
                s = self.slots[i]
                P = pitcher_poses(s.chara.form) if s.pitcher else batter_poses(s.chara.form)
                spr, mk = s.chara.draw(P["set" if s.pitcher else "stance"], scale)
            self.cache[key] = (spr, mk["anchor"], mk["top"])
        return self.cache[key]

    def draw_row(self, img, sec, t, nrev):
        """全員の並び。まだ出ていない人は、奥に影絵で(打者と投手の2種類だけ。だれかは分からない)。
        もう出た人は、手前に大きく出て、歌に合わせて順番に打つ(投げる)。
        全員が出そろったら、集合写真の並び(1〜9番が前、代打と投手が後ろの段)。"""
        tl = t - sec["t0"]
        n = len(self.slots)
        bob = math.sin(2 * math.pi * t / self.beat)
        front = [i for i, s in enumerate(self.slots) if s.order != ""]
        back = [i for i in range(n) if i not in front]
        place, nsize, bscale, bground = {}, 0, ROW_SCALE, ROW_GROUND   # place[i] = (x, 大きさ, 足もと, 名前を出すか)
        if 0 < nrev < n:                           # 手前と奥に分かれる
            gap = min(400.0, 1640.0 / nrev)
            fscale = clamp(gap / 52.0, 2.7, 4.8)
            for i in range(nrev):
                place[i] = (CX - gap * (nrev - 1) / 2 + gap * i, fscale, 930, True)
            bscale, bground = 2.0, 708
            nsize = int(min([38] + [gap / (len(self.slots[i].name) + 0.6) for i in range(nrev)]))
        elif nrev >= n and len(front) >= 2 and back:   # 集合写真
            gap = 1580.0 / (len(front) - 1)
            fscale = clamp(gap / 56.0, 2.7, 3.6)
            for k, i in enumerate(front):
                place[i] = (170 + gap * k, fscale, 940, True)
            gb = min(2 * gap, 1400.0 / max(1, len(back) - 1))
            for k, i in enumerate(back):
                place[i] = (CX - gb * (len(back) - 1) / 2 + gb * k, fscale * 0.94, 940 - 31 * fscale, False)
            nsize = int(min([30] + [gap / (len(self.slots[i].name) + 0.6) for i in front]))
        elif nrev >= n:
            for i in range(n):
                place[i] = (self.row_x(i), ROW_SCALE, ROW_GROUND, True)
        for i, s in enumerate(self.slots):          # 奥(まだ出ていない人)
            if i in place:
                continue
            x = self.row_x(i)
            spr, an, top = self.row_static("pit" if s.pitcher else "bat", bscale)
            y = bground + 2 * bob * (1 if i % 2 else -1)
            ground_shadow(img, x, bground + 4, 26 * bscale, 80)
            img.paste(spr, (int(x - an[0]), int(y - an[1])), spr)
            q = text_sprite("?", "dela", int(22 * bscale), GOLD, stroke=8)
            hop = max(0.0, math.sin(2 * math.pi * (t / (self.beat * 2) - i * 0.13)))
            put(img, q, x + 2 * bscale, y - an[1] + top[1] - 10 * bscale - 16 * hop ** 3)
        for i in sorted(place, key=lambda k: place[k][2]):   # 奥の段から順に描く(もう出た人)
            s = self.slots[i]
            x, fscale, fground, named = place[i]
            ground_shadow(img, x, fground + 4, 26 * fscale, 80)
            mo = sec.get("row", {}).get(i)
            hits = mo.hits if mo else []
            if mo and any(-0.75 < (tl + 1.0) - h < 1.5 for h in hits):
                spr, mk = s.chara.draw(mo.at(warp(tl + 1.0, hits)), fscale)
                an, y = mk["anchor"], fground
                for h in hits:
                    dt = tl + 1.0 - h
                    if 0 <= dt < 0.12:
                        hp = mk["hand"] if s.pitcher else mk.get("bat", mk["hand"])
                        burst(img, x - an[0] + hp[0], y - an[1] + hp[1], (10 + 90 * dt) * fscale, GOLD, 9, rot=t * 200)
            else:
                spr, an, _ = self.row_static(i, fscale)
                y = fground + 2 * bob
            img.paste(spr, (int(x - an[0]), int(y - an[1])), spr)
            if not named:
                continue
            if nsize >= 20:
                big = nsize >= 32
                put(img, chip_sprite(s.short, 50 if big else 40, GOLD), x, fground + (42 if big else 34))
                put(img, text_sprite(s.name, "dela", nsize, PAPER, stroke=7 if big else 6), x, fground + (98 if big else 78))
            else:
                put(img, chip_sprite(s.short, 44, GOLD), x, fground + 44)

    def hook_words(self, img, ln, t, y, max_size, maxw=1700, colors=(PAPER, GOLD)):
        items = [(d, tk) for d, tk in zip(ln["disp"], ln["toks"]) if d]
        size = max_size

        def sprites(size):
            return [text_sprite(d, "dela", size, colors[k % 2], stroke=max(10, size // 9), shadow=max(6, size // 16))
                    for k, (d, tk) in enumerate(items)]
        sp = sprites(size)
        while size > 60 and sum(x.width for x in sp) + size * 0.22 * (len(sp) - 1) > maxw:
            size -= 8
            sp = sprites(size)
        gap = size * 0.22
        x = CX - (sum(x.width for x in sp) + gap * (len(sp) - 1)) / 2
        for k, (spr, (d, tk)) in enumerate(zip(sp, items)):
            u = (t - tk["t0"]) / 0.15
            if u >= 0:
                put(img, spr, x + spr.width / 2, y, scale=2.0 - 1.0 * back_out(u, 1.3), rot=(-2.5 if k % 2 else 2.5) * (1 - ease_out(u)) - 2,
                    alpha=min(1.0, u * 3))
            x += spr.width + gap

    def draw_hook(self, sec, t):
        img = self.stage.frame(self.theme, t, self.pulse(t))
        final = sec["kind"] == "final"
        lines = sec["lines"]
        z = 1.0
        if final and len(lines) >= 3:
            self.hook_words(img, lines[0], t, 70, 84)
            self.hook_words(img, lines[1], t, 160, 88)
            last = lines[-1]
            cut = max(1, len(last["toks"]) - 3)       # 「異論は 認める」→ 注意ラベル / 「これが 最強 打線」→ 大きな文字
            t_lab = last["toks"][0]["t0"]
            if t >= t_lab:
                u = (t - t_lab) / 0.2
                lab = tag_sprite("異論は認めます", self.ep.get("final_basis", "あなたの最強打線は、あなたのもの"), "minus", 68)
                put(img, lab, CX, 328, scale=2.2 - 1.2 * back_out(u, 1.2), rot=-3 + 5 * (1 - ease_out(u)))
            tail = {"disp": last["disp"][cut:], "toks": last["toks"][cut:]}
            self.hook_words(img, tail, t, 498, 112, colors=(GOLD, PAPER))
            t_end = last["toks"][-1]["t0"]
            if 0 <= t - t_end < 0.3:
                self.stage.speed(img, int(t * FPS), 0.5 * (1 - (t - t_end) / 0.3), (CX, 498))
                z = 1 + 0.04 * (1 - ease_out((t - t_end) / 0.25))
        else:
            if sec["revealed"] == 0:
                ys, sizes = ((235, 470) if len(lines) <= 2 else (160, 330, 500)), (140, 160, 160)
            else:
                ys, sizes = ((130, 300) if len(lines) <= 2 else (100, 230, 360)), (124, 144, 144)
            for k, ln in enumerate(lines[:3]):
                self.hook_words(img, ln, t, ys[k], sizes[k])
            if lines:
                t_end = lines[-1]["toks"][-1]["t0"]
                if 0 <= t - t_end < 0.3:
                    self.stage.speed(img, int(t * FPS), 0.45 * (1 - (t - t_end) / 0.3), (CX, 420))
                    z = 1 + 0.035 * (1 - ease_out((t - t_end) / 0.25))
        self.draw_row(img, sec, t, sec["revealed"])
        if not final:
            z += 0.035 * clamp((t - sec["t0"]) / max(1.0, sec["t1"] - sec["t0"]))
        return zoom(img, z, (CX, 520))

    # ---------------------------------------------------------- じらし(次はだれだ)
    def draw_tease(self, sec, t):
        nxt = self.slots[sec["slot_next"]]
        img = self.stage.frame((16, 18, 30), t, 0.0)
        img = Image.blend(img, Image.new("RGB", (W, H), (4, 5, 12)), 0.5)
        d = ImageDraw.Draw(img, "RGBA")
        d.polygon([(CX - 90, 0), (CX + 90, 0), (CX + 520, H), (CX - 520, H)], fill=(255, 248, 220, 34))
        key = ("tease",)
        if key not in self.cache:
            spr, mk = self.generic.draw(batter_poses({})["stance"], 7.3)
            self.cache[key] = (silhouette(spr, (6, 8, 14), (150, 170, 210)), mk["anchor"])
        spr, an = self.cache[key]
        y = 1010 + 3 * math.sin(2 * math.pi * t / self.beat)
        ground_shadow(img, CX, 1012, 260, 120)
        img.paste(spr, (int(CX - an[0]), int(y - an[1])), spr)
        ln = sec["lines"][0]
        items = [(dd, tk) for dd, tk in zip(ln["disp"], ln["toks"]) if dd]
        sp = [text_sprite(dd, "fude", 170, PAPER if k != len(items) - 1 else GOLD, stroke=12, shadow=8) for k, (dd, _) in enumerate(items)]
        x = CX - (sum(a.width for a in sp) + 50 * (len(sp) - 1)) / 2
        for a, (dd, tk) in zip(sp, items):
            u = (t - tk["t0"]) / 0.16
            if u >= 0:
                put(img, a, x + a.width / 2, 150, scale=1.8 - 0.8 * back_out(u, 1.2), alpha=min(1.0, u * 3))
            x += a.width + 50
        # 伏せ字の札(字はぱらぱら入れかわる。字数は固定で、名前の長さも分からない)
        u = (t - sec["t0"]) / 0.25
        rnd = random.Random(int(t * 10) + 5)
        txt = "".join(rnd.choice("アイウエオカキクケコサシスセソタチツテトナニヌネノマミムメモラリルレロ") for _ in range(6))
        chip = text_sprite(nxt.label, "dela", 92, INK)
        nm = text_sprite(txt, "dela", 92, (70, 74, 90))
        bw = chip.width + 620
        plate = Image.new("RGBA", (bw + 80, 170), (0, 0, 0, 0))
        pd = ImageDraw.Draw(plate)
        pd.polygon([(30, 8), (bw + 70, 8), (bw + 40, 160), (0, 160)], fill=PAPER + (255,))
        pd.polygon([(38, 16), (bw + 60, 16), (bw + 34, 152), (10, 152)], fill=INK + (255,))
        pd.polygon([(38, 16), (chip.width + 96, 16), (chip.width + 70, 152), (10, 152)], fill=GOLD + (255,))
        plate.alpha_composite(chip, (44, int(84 - chip.height / 2)))
        plate.alpha_composite(nm, (chip.width + 110, int(84 - nm.height / 2)))
        for k in range(6):                         # 黒い帯で伏せる
            xk = chip.width + 110 + k * (nm.width / 6)
            pd.rectangle([xk + 4, 50, xk + nm.width / 6 - 6, 118], fill=(8, 8, 14, 255 if (k + int(t * 10)) % 5 else 150))
        put(img, plate, CX, 915, scale=0.4 + 0.6 * back_out(u), rot=-3)
        return img

    # ---------------------------------------------------------- 切り替え
    def pierce(self, old, new, u, seed):
        """打球が画面を突き破り、割れ目から次の場面が見える"""
        R = 200 + 1500 * ease_out(u)
        rnd = random.Random(seed * 13 + 1)
        n, pts = 22, []
        for i in range(n):
            a = 2 * math.pi * i / n + rnd.uniform(-0.09, 0.09)
            rr = R * (1.0 if i % 2 == 0 else rnd.uniform(0.62, 0.8))
            pts.append((IMPACT[0] + math.cos(a) * rr, IMPACT[1] + math.sin(a) * rr * 0.86))
        mask = Image.new("L", (W, H), 0)
        ImageDraw.Draw(mask).polygon(pts, fill=255)
        out = old.copy()
        out.paste(new, (0, 0), mask)
        d = ImageDraw.Draw(out, "RGBA")
        d.line(pts + pts[:2], fill=INK + (255,), width=16, joint="curve")
        d.line(pts + pts[:2], fill=(255, 255, 255, 255), width=7, joint="curve")
        for i in range(0, n, 2):                  # 割れ目から外へ走るひび
            x, y = pts[i]
            k = 1 + 0.34 * (1 - u)
            d.line([(x, y), (IMPACT[0] + (x - IMPACT[0]) * k, IMPACT[1] + (y - IMPACT[1]) * k)], fill=(255, 255, 255, 220), width=4)
        if u * PIERCE < 1.0 / FPS:
            out = Image.blend(out, Image.new("RGB", (W, H), (255, 255, 255)), 0.4)
        return out

    def wipe(self, old, new, U, c1, c2):
        """ななめの帯が左から右へ走り、通ったあとが次の場面になる"""
        span = W + 900
        lead = -450 + span * ease(clamp(U / 0.6))
        trail = -450 + span * ease(clamp((U - 0.5) / 0.5))
        if new is None:
            out = old
        else:
            out = new
            if old is not None and lead - 300 < W:
                mask = Image.new("L", (W, H), 0)
                ImageDraw.Draw(mask).polygon([(lead + 300, 0), (W + 10, 0), (W + 10, H), (lead - 300, H)], fill=255)
                out.paste(old, (0, 0), mask)
        d = ImageDraw.Draw(out, "RGBA")
        cols = (rgb(c1), GOLD, INK) if lum(rgb(c1)) > 40 else (mix(rgb(c1), (255, 255, 255), 0.25), GOLD, INK)
        for k, col in enumerate(cols):
            xa = trail + (lead - trail) * k / 3
            xb = trail + (lead - trail) * (k + 1) / 3
            if xb - xa > 1:
                d.polygon([(xa + 300, 0), (xb + 301, 0), (xb - 299, H), (xa - 300, H)], fill=col + (255,))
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
                s = self.slots[sec["slot"]]
                img = self.wipe(self.draw(prev, t) if U < 0.62 else None, img, U, s.color, s.accent)
            elif prev["kind"] in ("tease", "hook") and u < 0.07:
                img = Image.blend(img, Image.new("RGB", (W, H), (255, 255, 255)), 0.45 * (1 - u / 0.07))
        if nxt is not None and sec["kind"] == "hook" and nxt["kind"] == "slot" and nxt["t0"] - t < WIPE / 2:
            s = self.slots[nxt["slot"]]
            img = self.wipe(img, None, 0.5 - (nxt["t0"] - t) / WIPE, s.color, s.accent)
        return img


# ------------------------------------------------------------------ 書き出し
def load_words(path):
    if not path or not os.path.exists(path):
        return []
    j = json.load(open(path, encoding="utf-8"))
    if isinstance(j, list):
        return j
    return j.get("words") or j.get("aligned_words") or j.get("alignment") or []


def audio_args(audio, ss, length, fade_in, fade_out):
    """音を、歌い出しの少し前から終わりの位置まで使う。終わりは短く絞って止め、あとは無音で埋める"""
    af = []
    if fade_in:
        af.append("afade=t=in:st=0:d=0.04")
    pre = ["-ss", f"{ss:.3f}"]
    if length:
        pre += ["-t", f"{length:.3f}"]
        af.append(f"afade=t=out:st={max(0.0, length - fade_out):.3f}:d={fade_out:.3f}")
    af.append("apad")
    return pre + ["-i", audio], ["-af", ",".join(af), "-c:a", "aac", "-b:a", "256k", "-shortest"]


def encode_cmd(out, height, crf, a_in=(), a_out=()):
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
           "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", *a_in]
    cmd += ["-vf", f"scale=-2:{height}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p",
            "-c:v", "libx264", "-preset", "medium", "-crf", str(crf),
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", *a_out]
    return cmd + ["-movflags", "+faststart", out]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True)
    ap.add_argument("--lyrics", required=True)
    ap.add_argument("--audio")
    ap.add_argument("--alignment")
    ap.add_argument("--duration", type=float, help="曲のファイルが無いとき: 曲の長さ(秒)。時刻合わせも無ければ、歌詞の字数で割りふる")
    ap.add_argument("--out", required=True)
    ap.add_argument("--height", type=int, default=1440)
    ap.add_argument("--crf", type=int, default=17)
    ap.add_argument("--bpm", type=float, default=0, help="曲の速さ。0 なら episode.json の suno.bpm、無ければ 140")
    ap.add_argument("--lead", type=float, default=0.25, help="歌い出しの何秒前から始めるか(前奏を切る)")
    ap.add_argument("--end-at", type=float, default=0.0,
                    help="曲のこの秒で終える(後奏や、くり返しの2回目を切る)。0 なら episode.json の suno.end_at、無ければ最後まで")
    ap.add_argument("--end-hold", type=float, default=0.5, help="音を止めたあと、最後の絵を見せる秒数")
    ap.add_argument("--end-fade", type=float, default=0.12, help="終わりの音を絞る秒数")
    ap.add_argument("--start", type=float, default=0.0)
    ap.add_argument("--length", type=float, default=0.0)
    ap.add_argument("--stills", default="", help="この秒の絵だけを PNG で出す(カンマ区切り)")
    ap.add_argument("--jobs", type=int, default=1)
    ap.add_argument("--part", default="", help="(内部用)区間だけを音なしで書き出す先")
    a = ap.parse_args()

    ep = json.load(open(a.episode, encoding="utf-8"))
    suno = ep.get("suno") or {}
    lines = lyric_lines(open(a.lyrics, encoding="utf-8").read())
    words = load_words(a.alignment)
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
    if end_at and end_at < src_dur:              # 終わりの位置より後ろの言葉は使わない
        words = [w for w in words if w_start(w) < end_at - 0.05]
    else:
        end_at = 0.0
    cut = 0.0
    if words and a.lead >= 0:                    # 前奏を切る。0秒目から歌が聞こえないと、すぐ閉じられる
        cut = max(0.0, min(w_start(w) for w in words) - a.lead)
        cut = cut if cut >= 0.15 else 0.0
    if cut:
        for w in words:
            for key in ("start_s", "end_s", "start", "end"):
                if w.get(key) is not None:
                    w[key] = max(0.0, w[key] - cut)
    music = (end_at or src_dur) - cut            # 音が鳴っている長さ
    dur = music + (a.end_hold if end_at else 0.0)
    secs = build_timeline(ep, lines, words, dur)
    bpm = a.bpm or float(suno.get("bpm") or 140)
    beat = 60.0 / bpm
    beat0 = (min(w_start(w) for w in words) % beat) if words else 0.0   # 歌い出しを拍の頭とみなす
    r = Renderer(ep, secs, dur, beat, beat0)
    if not a.part:
      json.dump({"duration": round(dur, 3), "cut_head": round(cut, 3), "end_at": end_at, "bpm": bpm,
               "sections": [{"kind": x["kind"], "t0": round(x["t0"], 3), "t1": round(x["t1"], 3),
                               "who": (ep["slots"][x["slot"]]["label"] + " " + ep["slots"][x["slot"]]["name"]) if "slot" in x else "",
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
            cmd = [sys.executable, os.path.abspath(__file__), "--episode", a.episode, "--lyrics", a.lyrics, "--out", a.out,
                   "--height", str(a.height), "--crf", str(a.crf), "--bpm", str(bpm), "--lead", str(a.lead),
                   "--end-at", str(end_at), "--end-hold", str(a.end_hold), "--duration", str(src_dur),
                   "--start", f"{edges[i] / FPS:.5f}", "--length", f"{(edges[i + 1] - edges[i]) / FPS:.5f}", "--part", p]
            cmd += ["--alignment", a.alignment] if a.alignment else []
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
        print(out_mp4)


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    main()
