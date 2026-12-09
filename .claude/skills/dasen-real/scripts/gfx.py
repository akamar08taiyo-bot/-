#!/usr/bin/env python3
"""映像制作部: キャラ動画の「絵の部品」。文字、背景(夜の球場)、能力の札、集中線、書き文字など。

すべて自作のデザイン。既存ゲームの画面や素材は使わない。
"""
import functools
import math
import os
import random

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H = 1920, 1080
INK = (26, 24, 38)
PAPER = (255, 248, 231)
GOLD = (255, 205, 60)
HOT = (255, 84, 112)
TEAL = (46, 196, 182)
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.join(HERE, "..", "assets", "fonts")
# 日本語の太いゴシック体(小さい字と、見出し用の書体に無い字に使う)。OSごとに入っている場所がちがうので探す
_LINUX_DIRS = ("/usr/share/fonts/opentype/noto", "/usr/share/fonts/noto-cjk", "/usr/share/fonts/google-noto-cjk",
               "/usr/share/fonts/google-noto-sans-cjk-fonts", "/usr/share/fonts/truetype/noto")
_MAC = ("/System/Library/Fonts/ヒラギノ角ゴシック W8.ttc", "/System/Library/Fonts/ヒラギノ角ゴシック W7.ttc",
        "/System/Library/Fonts/ヒラギノ角ゴシック W6.ttc", "/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc",
        "/System/Library/Fonts/Hiragino Sans GB.ttc")
_WIN = ("YuGothB.ttc", "meiryob.ttc", "BIZ-UDGothicB.ttc", "YuGothM.ttc", "meiryo.ttc", "msgothic.ttc")


@functools.lru_cache(maxsize=None)
def system_font(weight="black"):
    """日本語のゴシック体のファイルを探す。weight は black(いちばん太い)か bold。無ければ None。
    順番: 環境変数 DASEN_FONT_BLACK / DASEN_FONT_BOLD → assets/fonts に置いた Noto Sans JP → OSに入っている書体"""
    order = ("Black", "Bold", "Medium", "Regular") if weight == "black" else ("Bold", "Medium", "Black", "Regular")
    cands = [os.environ.get("DASEN_FONT_" + weight.upper())]
    for w in order:
        cands += [os.path.join(FONT_DIR, f"NotoSansJP-{w}{ext}") for ext in (".ttf", ".otf")]
    for w in order:
        cands += [os.path.join(d, f"NotoSansCJK-{w}.ttc") for d in _LINUX_DIRS]
    cands += list(_MAC if weight == "black" else _MAC[2:] + _MAC[:2])
    win = os.path.join(os.environ.get("WINDIR") or os.environ.get("SystemRoot") or "C:\\Windows", "Fonts")
    cands += [os.path.join(win, n) for n in _WIN]
    return next((c for c in cands if c and os.path.exists(c)), None)
FONT_FILES = {"dela": "DelaGothicOne-Regular.ttf",      # 太い見出し・数字・名前
              "rock": "RocknRollOne-Regular.ttf",       # 歌詞・札の文字
              "reggae": "ReggaeOne-Regular.ttf",        # 書き文字(カキーン など)
              "dot": "DotGothic16-Regular.ttf",         # 小さなデータ表示
              "fude": "YujiSyuku-Regular.ttf"}          # 筆文字


def rgb(c):
    if isinstance(c, (tuple, list)):
        return tuple(int(v) for v in c[:3])
    c = c.lstrip("#")
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(t):
    t = clamp(t)
    return t * t * (3 - 2 * t)


def ease_out(t):
    t = clamp(t)
    return 1 - (1 - t) ** 3


def back_out(t, s=1.9):
    """行きすぎてから戻る(ポンと出る動き)"""
    t = clamp(t) - 1
    return t * t * ((s + 1) * t + s) + 1


def elastic(t):
    t = clamp(t)
    if t in (0, 1):
        return t
    return 2 ** (-9 * t) * math.sin((t - 0.08) * 2 * math.pi / 0.32) + 1


# ------------------------------------------------------------------ 文字
@functools.lru_cache(maxsize=None)
def font(key, size):
    p = os.path.join(FONT_DIR, FONT_FILES.get(key, ""))
    if key in FONT_FILES and os.path.exists(p):
        return ImageFont.truetype(p, size)
    sp = system_font("bold" if key in ("bold", "dot") else "black")
    if sp:
        return ImageFont.truetype(sp, size, index=0)
    for name in ("RocknRollOne-Regular.ttf", "DelaGothicOne-Regular.ttf"):      # 最後の手(無い字は □ になる)
        q = os.path.join(FONT_DIR, name)
        if os.path.exists(q):
            return ImageFont.truetype(q, size)
    raise SystemExit("日本語のゴシック体が見つからない。fetch_fonts.py で表示用の書体を取るか、"
                     "環境変数 DASEN_FONT_BLACK に日本語の書体ファイルの場所を入れる(check_env.py で確かめられる)。")


def _glyph_bytes(key, ch):
    im = Image.new("L", (56, 56), 0)
    ImageDraw.Draw(im).text((4, 4), ch, font=font(key, 40), fill=255)
    return im.tobytes()


@functools.lru_cache(maxsize=None)
def _tofu(key):
    return _glyph_bytes(key, "\uffff")


@functools.lru_cache(maxsize=None)
def has_glyph(key, ch):
    """その書体にその字があるか(無い字は「□」になるので、それと見くらべる)"""
    if ch.isspace() or key not in FONT_FILES:
        return True
    return _glyph_bytes(key, ch) != _tofu(key)


def runs(text, key):
    """その書体に無い字は Noto に置きかえる(例: 﨑)。[(文字列, 書体)]"""
    out = []
    for ch in text:
        k = key if has_glyph(key, ch) else "black"
        if out and out[-1][1] == k:
            out[-1][0] += ch
        else:
            out.append([ch, k])
    return [(a, b) for a, b in out]


def text_width(text, key, size, spacing=0):
    return sum(font(k, size).getlength(s) for s, k in runs(text, key)) + spacing * max(0, len(text) - 1)


@functools.lru_cache(maxsize=4096)
def text_sprite(text, key="dela", size=80, fill=PAPER, stroke=0, stroke_fill=INK, shadow=0, shadow_fill=INK,
                shear=0.0, spacing=0):
    """文字の絵(RGBA)。stroke=ふちの太さ, shadow=右下へずらした影, shear=斜体の強さ"""
    fill, stroke_fill, shadow_fill = rgb(fill), rgb(stroke_fill), rgb(shadow_fill)
    w = int(text_width(text, key, size, spacing)) + 2
    pad = stroke + shadow + 6
    asc = int(size * 1.25)
    img = Image.new("RGBA", (w + pad * 2, asc + pad * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    def put(off, col, sw, scol):
        x = pad + off
        for s, k in runs(text, key):
            f = font(k, size)
            if spacing:
                for ch in s:
                    d.text((x, pad + off + asc * 0.82), ch, font=f, fill=col, anchor="ls", stroke_width=sw, stroke_fill=scol)
                    x += f.getlength(ch) + spacing
            else:
                d.text((x, pad + off + asc * 0.82), s, font=f, fill=col, anchor="ls", stroke_width=sw, stroke_fill=scol)
                x += f.getlength(s)
    if shadow:
        put(shadow, shadow_fill + (255,), stroke, shadow_fill + (255,))
    put(0, fill + (255,), stroke, stroke_fill + (255,))
    if shear:
        sh = abs(shear) * img.height
        img = img.transform((int(img.width + sh), img.height), Image.AFFINE,
                            (1, shear, -sh if shear > 0 else 0, 0, 1, 0), Image.BICUBIC)
    box = img.getbbox()
    return img.crop(box) if box else img


def put(frame, spr, cx, cy, scale=1.0, rot=0.0, alpha=1.0, anchor="mm"):
    """絵を置く。anchor: 1文字目=左l/中m/右r, 2文字目=上t/中m/下b"""
    if alpha <= 0.01 or scale <= 0.01:
        return
    if abs(scale - 1.0) > 0.01:
        spr = spr.resize((max(1, int(spr.width * scale)), max(1, int(spr.height * scale))), Image.BILINEAR)
    if abs(rot) > 0.1:
        spr = spr.rotate(rot, Image.BICUBIC, expand=True)
    if alpha < 0.99:
        spr = spr.copy()
        spr.putalpha(spr.getchannel("A").point(lambda v: int(v * alpha)))
    x = cx - {"l": 0, "m": spr.width / 2, "r": spr.width}[anchor[0]]
    y = cy - {"t": 0, "m": spr.height / 2, "b": spr.height}[anchor[1]]
    frame.paste(spr, (int(round(x)), int(round(y))), spr)


def outline_sprite(spr, grow, color):
    """絵のまわりに色のふちを付けた絵"""
    a = spr.getchannel("A")
    pad = grow + 2
    big = Image.new("L", (spr.width + pad * 2, spr.height + pad * 2), 0)
    big.paste(a, (pad, pad))
    big = big.filter(ImageFilter.MaxFilter(grow * 2 + 1))
    out = Image.new("RGBA", big.size, rgb(color) + (0,))
    out.putalpha(big)
    out.paste(spr, (pad, pad), spr)
    return out


def silhouette(spr, color=(12, 14, 22), edge=(90, 110, 150)):
    """黒い影絵(だれか分からない状態)。ふちだけ少し光らせる"""
    a = spr.getchannel("A")
    out = Image.new("RGBA", spr.size, rgb(color) + (0,))
    out.putalpha(a)
    rim = ImageChops.subtract(a, a.filter(ImageFilter.MinFilter(9)))
    glow = Image.new("RGBA", spr.size, rgb(edge) + (0,))
    glow.putalpha(rim.point(lambda v: int(v * 0.8)))
    out.alpha_composite(glow)
    return out


# ------------------------------------------------------------------ 能力の札
CAUTION = (255, 212, 0)


@functools.lru_cache(maxsize=512)
def tag_sprite(name, basis="", kind="plus", size=46, icon=""):
    """特殊能力の札(自作デザイン)。
    plus=強み(金の帯) / minus=弱点(黄と黒の「使用上の注意」ラベル) / gold=その人の決め手(大きな金の札)
    下の段に、根拠の数字を小さく添える。"""
    if kind == "gold":
        size = int(size * 1.12)
    minus = kind == "minus"
    fill = CAUTION if minus else GOLD
    f_name = text_sprite(("※" if minus else "") + name, "dela" if not minus else "black", size, INK)
    f_basis = text_sprite(basis, "black", int(size * 0.66), PAPER) if basis else None
    chip = int(size * 1.3)
    pad = int(size * 0.42)
    slant = 0 if minus else int(size * 0.36)
    stripe = int(size * 0.30) if minus else 0
    w = chip + f_name.width + pad * 2
    if f_basis is not None:
        w = max(w, f_basis.width + pad * 2 + slant)
    h = int(size * 1.42)
    bh = int(size * 1.0) if basis else 0
    m = 16
    img = Image.new("RGBA", (w + slant + m * 2 + 12, h + bh + stripe * 2 + m * 2 + 14), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x0, y0, x1 = m, m, m + w
    y1 = y0 + stripe + h
    y2 = y1 + bh + stripe

    def para(xa, ya, xb, yb, grow=0, dx=0, dy=0):
        ka = slant * (y2 - ya) / max(1, y2 - y0)
        kb = slant * (y2 - yb) / max(1, y2 - y0)
        return [(xa + ka - grow + dx, ya - grow + dy), (xb + ka + grow + dx, ya - grow + dy),
                (xb + kb + grow + dx, yb + grow + dy), (xa + kb - grow + dx, yb + grow + dy)]
    d.polygon(para(x0, y0, x1, y2, 9, 9, 11), fill=(0, 0, 0, 115))            # 影
    d.polygon(para(x0, y0, x1, y2, 9), fill=(255, 255, 255, 255))             # 白ふち
    d.polygon(para(x0, y0, x1, y2, 4), fill=INK + (255,))
    d.polygon(para(x0, y0, x1, y1), fill=fill + (255,))
    if bh or stripe:
        d.polygon(para(x0, y1, x1, y2), fill=mix(INK, fill, 0.10) + (255,))
    if minus:                                                              # 黄と黒のしま(上下)
        for ya in (y0, y2 - stripe):
            d.polygon(para(x0, ya, x1, ya + stripe), fill=CAUTION + (255,))
            x = x0 - stripe
            while x < x1:
                d.polygon([(max(x0, x), ya + stripe), (max(x0, min(x1, x + stripe)), ya),
                           (min(x1, x + stripe * 2), ya), (min(x1, max(x0, x + stripe)), ya + stripe)], fill=INK + (255,))
                x += stripe * 2
    else:                                                                  # 上のつや
        d.polygon(para(x0, y0, x1, y0 + int(h * 0.30)), fill=mix(fill, (255, 255, 255), 0.38) + (255,))
    # 左のしるし
    cx, cy = x0 + slant * 0.7 + chip * 0.5, y0 + stripe + h / 2
    r = int(size * 0.52)
    if minus:
        d.polygon([(cx, cy - r), (cx + r * 1.05, cy + r * 0.82), (cx - r * 1.05, cy + r * 0.82)], fill=INK + (255,))
        mk = text_sprite("!", "dela", int(size * 0.62), CAUTION)
        img.paste(mk, (int(cx - mk.width / 2), int(cy - mk.height / 2 + r * 0.16)), mk)
    else:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=INK + (255,))
        mk = text_sprite(icon or ("★" if kind == "gold" else "▲"), "black", int(size * 0.62), GOLD)
        img.paste(mk, (int(cx - mk.width / 2), int(cy - mk.height / 2 - 1)), mk)
    img.paste(f_name, (int(x0 + slant * 0.7 + chip), int(cy - f_name.height / 2)), f_name)
    if f_basis is not None:
        img.paste(f_basis, (int(x0 + pad + slant * 0.2), int(y1 + bh / 2 - f_basis.height / 2)), f_basis)
    return img.crop(img.getbbox())


def leader(frame, p0, p1, color=PAPER, alpha=1.0):
    """札から体の部位へ引く線(図解の引き出し線)"""
    if alpha <= 0.02:
        return
    d = ImageDraw.Draw(frame, "RGBA")
    a = int(255 * alpha)
    d.line([p0, p1], fill=INK + (a,), width=9)
    d.line([p0, p1], fill=rgb(color) + (a,), width=4)
    for r, col in ((13, INK), (8, rgb(color))):
        d.ellipse([p1[0] - r, p1[1] - r, p1[0] + r, p1[1] + r], fill=col + (a,))


# ------------------------------------------------------------------ 背景(夜の球場)
class Stage:
    """球場の絵を色ごとに作っておき、コマごとに光と客席のきらめきを足す。"""

    def __init__(self, seed=7, dirt_y=800):
        self.cache = {}
        self.dirt_y = dirt_y              # 土(足もと)が始まる高さ
        self.rnd = random.Random(seed)
        self.sparks = [(self.rnd.randint(0, W), self.rnd.randint(250, 520), self.rnd.random() * 10, self.rnd.random())
                       for _ in range(220)]
        self.lines = self._speedlines()

    def base(self, color):
        key = rgb(color)
        if key in self.cache:
            return self.cache[key]
        c = key
        sky_top, sky_bot = mix((6, 8, 20), c, 0.18), mix((18, 26, 54), c, 0.50)
        img = Image.new("RGB", (W, H))
        d = ImageDraw.Draw(img, "RGBA")
        for y in range(0, 560, 2):
            d.rectangle([0, y, W, y + 2], fill=mix(sky_top, sky_bot, y / 560))
        rnd = random.Random(3)
        for _ in range(90):                                  # 星
            x, y = rnd.randint(0, W), rnd.randint(0, 230)
            d.ellipse([x, y, x + 2, y + 2], fill=(255, 255, 255, rnd.randint(40, 150)))
        # 客席: 弧を描く帯に、点の観客
        stand = mix((20, 22, 36), c, 0.22)
        for i, (y0, y1) in enumerate(((250, 360), (345, 455), (440, 548))):
            col = mix(stand, (0, 0, 0), 0.12 * i)
            d.polygon([(0, y0 + 46), (W * 0.25, y0 + 12), (W * 0.5, y0), (W * 0.75, y0 + 12), (W, y0 + 46), (W, y1 + 60), (0, y1 + 60)],
                      fill=col)
            for _ in range(2600):
                x = rnd.randint(0, W)
                yy = y0 + 10 + 46 * abs(x / W - 0.5) ** 1.6 * 2.6 + rnd.randint(8, y1 - y0)
                tone = rnd.choice([(235, 235, 240), c, mix(c, (255, 255, 255), 0.5), (120, 130, 150), GOLD])
                d.ellipse([x, yy, x + 5, yy + 5], fill=mix(col, tone, rnd.uniform(0.25, 0.7)))
        # 外野のフェンス
        d.rectangle([0, 540, W, 600], fill=mix((14, 30, 40), c, 0.55))
        d.rectangle([0, 540, W, 548], fill=mix(GOLD, c, 0.2))
        d.rectangle([0, 594, W, 600], fill=(10, 14, 20))
        # グラウンド(刈り目のしま)
        g1, g2 = (38, 120, 74), (48, 138, 84)
        d.rectangle([0, 600, W, H], fill=g1)
        vx, vy = W / 2, 430
        for k in range(-14, 15):
            if k % 2:
                continue
            xa, xb = vx + k * 150, vx + (k + 1) * 150
            p = []
            for xx in (xa, xb):
                t0 = (600 - vy) / (H + 500 - vy)
                p.append((vx + (xx - vx) * t0 * 2.0, 600))
            for xx in (xb, xa):
                p.append((vx + (xx - vx) * 2.0, H + 500))
            d.polygon(p, fill=g2)
        # 土(足もと)
        dy = self.dirt_y
        d.ellipse([W * 0.5 - 1250, dy, W * 0.5 + 1250, dy + 600], fill=(176, 122, 82))
        d.ellipse([W * 0.5 - 1250, dy, W * 0.5 + 1250, dy + 600], outline=(238, 230, 214), width=7)
        # 照明塔
        glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        for x in (250, 960, 1670):
            d.rectangle([x - 7, 110, x + 7, 300], fill=(30, 34, 46))
            d.rounded_rectangle([x - 95, 70, x + 95, 135], radius=10, fill=(40, 44, 58))
            for i in range(6):
                for j in range(2):
                    cx, cy = x - 75 + i * 30, 88 + j * 28
                    d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=(255, 252, 235))
            gd.ellipse([x - 330, -130, x + 330, 330], fill=(255, 246, 214, 105))
            gd.polygon([(x - 80, 110), (x + 80, 110), (x + 560, H), (x - 560, H)], fill=(255, 246, 214, 15))
        glow = glow.filter(ImageFilter.GaussianBlur(52))
        img.paste(glow, (0, 0), glow)
        # 画面のふちを暗く
        vig = Image.new("L", (W // 8, H // 8), 0)
        ImageDraw.Draw(vig).ellipse([-40, -30, W // 8 + 40, H // 8 + 30], fill=255)
        vig = vig.filter(ImageFilter.GaussianBlur(26)).resize((W, H))
        dark = Image.new("RGB", (W, H), (4, 6, 14))
        img = Image.composite(img, dark, vig.point(lambda v: int(120 + v * 135 / 255)))
        self.cache[key] = img
        return img

    def frame(self, color, t, pulse=0.0):
        img = self.base(color).copy()
        d = ImageDraw.Draw(img, "RGBA")
        for x, y, ph, sp in self.sparks:                     # 客席のフラッシュ
            v = math.sin(t * (2.0 + sp * 5.0) + ph * 6.28)
            if v > 0.93:
                r = 3 + int((v - 0.93) * 90)
                d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 190))
                d.line([x - r * 3, y, x + r * 3, y], fill=(255, 255, 255, 120), width=1)
                d.line([x, y - r * 3, x, y + r * 3], fill=(255, 255, 255, 120), width=1)
        if pulse > 0.02:                                     # 曲に合わせて照明が明るくなる
            d.rectangle([0, 0, W, H], fill=(255, 250, 225, int(26 * pulse)))
        return img

    def _speedlines(self, n=5):
        """集中線(打った瞬間・発表の瞬間)。何枚か作っておき、コマごとに入れかえる"""
        out = []
        for k in range(n):
            rnd = random.Random(40 + k)
            img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            a = 0.0
            while a < 360:
                wdt = rnd.uniform(0.5, 2.6)
                r0 = rnd.uniform(430, 640)
                ar = math.radians(a)
                d.polygon([(W / 2 + math.cos(ar) * r0, H / 2 + math.sin(ar) * r0 * 0.6),
                           (W / 2 + math.cos(math.radians(a - wdt)) * 1400, H / 2 + math.sin(math.radians(a - wdt)) * 1400),
                           (W / 2 + math.cos(math.radians(a + wdt)) * 1400, H / 2 + math.sin(math.radians(a + wdt)) * 1400)],
                          fill=(255, 255, 255, 235))
                a += rnd.uniform(3.0, 8.5)
            out.append(img)
        return out

    def speed(self, frame, k, alpha=1.0, center=None):
        spr = self.lines[k % len(self.lines)]
        ox, oy = (0, 0) if center is None else (int(center[0] - W / 2), int(center[1] - H / 2))
        if alpha < 0.99:
            spr = spr.copy()
            spr.putalpha(spr.getchannel("A").point(lambda v: int(v * alpha)))
        frame.paste(spr, (ox, oy), spr)


def ground_shadow(frame, cx, y, w, alpha=95):
    d = ImageDraw.Draw(frame, "RGBA")
    d.ellipse([cx - w, y - w * 0.14, cx + w, y + w * 0.14], fill=(20, 12, 8, alpha))


def wipe(frame, u, color, color2=GOLD, direction=1):
    """ななめの帯が横切る切り替え。u=0→1"""
    if u <= 0 or u >= 1:
        return
    d = ImageDraw.Draw(frame, "RGBA")
    span = W + 900
    for i, (col, lag) in enumerate(((INK, 0.0), (rgb(color2), 0.10), (rgb(color), 0.20))):
        a = clamp((u - lag * 0.6) / 0.62)
        b = clamp((u - lag * 0.6 - 0.30) / 0.62)
        x0 = -450 + span * ease(b)
        x1 = -450 + span * ease(a)
        if direction < 0:
            x0, x1 = W - x1, W - x0
        if x1 - x0 < 2:
            continue
        d.polygon([(x0 + 300, 0), (x1 + 300, 0), (x1 - 300, H), (x0 - 300, H)], fill=col + (255,))


def burst(frame, cx, cy, r, color=GOLD, n=12, rot=0.0, inner=0.45):
    """ギザギザの星形(打った瞬間のしるし)"""
    pts = []
    for i in range(n * 2):
        a = math.radians(rot + i * 180 / n)
        rr = r if i % 2 == 0 else r * inner
        pts.append((cx + math.cos(a) * rr, cy + math.sin(a) * rr))
    d = ImageDraw.Draw(frame, "RGBA")
    d.polygon(pts, fill=rgb(color) + (255,))
    d.line(pts + pts[:1], fill=INK + (255,), width=6, joint="curve")


def radar(size, values, labels, color=GOLD, u=1.0):
    """独自評価の五角形グラフ。values は 0〜100"""
    n = len(values)
    img = Image.new("RGBA", (size * 2 + 150, size * 2 + 110), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx, cy = img.width / 2, img.height / 2 + 4

    def pt(i, r):
        a = math.radians(-90 + i * 360 / n)
        return (cx + math.cos(a) * r, cy + math.sin(a) * r)
    d.polygon([pt(i, size + 10) for i in range(n)], fill=INK + (215,))
    for frac in (0.5, 1.0):
        d.line([pt(i, size * frac) for i in range(n)] + [pt(0, size * frac)], fill=(255, 255, 255, 90), width=2)
    for i in range(n):
        d.line([(cx, cy), pt(i, size)], fill=(255, 255, 255, 60), width=2)
    poly = [pt(i, size * clamp(values[i] / 100.0) * u) for i in range(n)]
    d.polygon(poly, fill=rgb(color) + (200,))
    d.line(poly + poly[:1], fill=PAPER + (255,), width=4, joint="curve")
    for i, lab in enumerate(labels):
        s = text_sprite(lab, "rock", 26, PAPER, stroke=4)
        x, y = pt(i, size + 40)
        img.paste(s, (int(x - s.width / 2), int(y - s.height / 2)), s)
    return img
