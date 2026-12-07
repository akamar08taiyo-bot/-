"""静止画（ChatGPTで生成したシティハンター風イラスト）→ カメラワーク付き映像.

- cover-fit ＋ 移動範囲を画像内に制限 → 画像の端（切れ・黒帯）が絶対に映らない。
- サブピクセル精度のアフィン変換で、zoompanのようなガタつきが無い。
- 80年代TVアニメ風の仕上げ：フィルムグレイン、わずかな色にじみ、ビネット、
  インパクト時の白フラッシュ、集中線、そして『最後に絵が止まりセピアに褪せる』フリーズ演出。
- preview=True のとき、画像未生成のカットは番号と内容を書いた仮絵で埋める。
"""
from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from . import ROOT

FONT = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"
# 画面テキスト用フォント。"brush" は手元PCに毛筆フォントがあればそのパスに差し替える（無ければ明朝で代用）。
FONTS = {
    "gothic": FONT,
    "mincho": "/usr/share/fonts/opentype/ipaexfont-mincho/ipaexm.ttf",
    "brush": "/usr/share/fonts/opentype/ipaexfont-mincho/ipaexm.ttf",
}
rng = np.random.default_rng(7)


def _font(size, name: str | None = None):
    path = FONTS.get(name or "gothic", name or FONT)
    for cand in (path, FONTS["mincho"], FONT):
        try:
            return ImageFont.truetype(cand, size)
        except OSError:
            continue
    return ImageFont.load_default()


def placeholder(shot: dict, W: int, H: int) -> Image.Image:
    """仮絵：濃紺＋網点＋カット情報（本番ではChatGPT生成画像に置換）."""
    img = Image.new("RGB", (int(W * 1.3), int(H * 1.3)), (14, 18, 38))
    d = ImageDraw.Draw(img)
    step = 18
    for y in range(0, img.height, step):
        for x in range(0, img.width, step):
            r = 2 + 3 * (y / img.height)
            d.ellipse([x - r, y - r, x + r, y + r], fill=(30, 40, 78))
    cx, cy = img.width // 2, img.height // 2
    d.rectangle([cx - W * 0.42, cy - H * 0.3, cx + W * 0.42, cy + H * 0.3], outline=(230, 60, 90), width=4)
    d.text((cx, cy - H * 0.17), f"{shot['id']}", font=_font(int(H * 0.09)), fill=(240, 240, 240), anchor="mm")
    d.text((cx, cy), shot.get("desc", "")[:34], font=_font(int(H * 0.04)), fill=(255, 210, 120), anchor="mm")
    d.text((cx, cy + H * 0.1), "（仮絵：ChatGPTでシティハンター風に生成し差し替え）",
           font=_font(int(H * 0.028)), fill=(180, 190, 220), anchor="mm")
    return img


def load_image(shot: dict, W: int, H: int, preview: bool) -> tuple[Image.Image, bool]:
    p = shot.get("image")
    path = (ROOT / p) if p and not Path(p).is_absolute() else (Path(p) if p else None)
    if path and path.exists():
        return Image.open(path).convert("RGB"), False
    if not preview:
        raise FileNotFoundError(f"画像未配置: {shot['id']} → {p}")
    return placeholder(shot, W, H), True


def _ease(x: float, kind: str = "inout") -> float:
    x = min(max(x, 0.0), 1.0)
    if kind == "linear":
        return x
    if kind == "out":
        return 1 - (1 - x) ** 3
    return x * x * (3 - 2 * x)


def frame_at(img: Image.Image, W: int, H: int, motion: dict, u: float) -> Image.Image:
    """u∈[0,1] におけるカメラ位置でフレームを切り出す.

    motion: {"zoom": [z0, z1], "focus": [[fx0, fy0], [fx1, fy1]], "ease": "inout", "shake": 0}
    focus は画像上の注視点（0〜1）。可動範囲外に出ないよう自動でクランプ。
    """
    iw, ih = img.size
    base = max(W / iw, H / ih)  # cover-fit
    z0, z1 = motion.get("zoom", [1.0, 1.08])
    e = _ease(u, motion.get("ease", "inout"))
    z = z0 + (z1 - z0) * e
    f0, f1 = motion.get("focus", [[0.5, 0.5], [0.5, 0.5]])
    fx = f0[0] + (f1[0] - f0[0]) * e
    fy = f0[1] + (f1[1] - f0[1]) * e
    s = base * z  # 出力1px あたりの元画像スケールの逆数
    cw, ch = W / s, H / s  # 元画像上の切り出し幅
    cx = min(max(fx * iw, cw / 2), iw - cw / 2)
    cy = min(max(fy * ih, ch / 2), ih - ch / 2)
    sh = motion.get("shake", 0)
    if sh:
        cx += rng.normal(0, sh) / s
        cy += rng.normal(0, sh) / s
        cx = min(max(cx, cw / 2), iw - cw / 2)
        cy = min(max(cy, ch / 2), ih - ch / 2)
    x0, y0 = cx - cw / 2, cy - ch / 2
    return img.transform((W, H), Image.AFFINE, (1 / s, 0, x0, 0, 1 / s, y0), resample=Image.BICUBIC)


class Finisher:
    """80年代セル画アニメ風の仕上げ（グレイン・にじみ・ビネット）."""

    def __init__(self, W, H, strength=1.0):
        self.W, self.H, self.k = W, H, strength
        yy, xx = np.mgrid[0:H, 0:W]
        r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
        self.vig = (1 - 0.28 * strength * np.clip(r - 0.55, 0, 1) ** 1.4)[..., None].astype(np.float32)
        self.grain = [rng.normal(0, 7 * strength, (H // 2, W // 2)).astype(np.float32) for _ in range(8)]

    def __call__(self, frame: np.ndarray, i: int) -> np.ndarray:
        f = frame.astype(np.float32)
        f[..., 0] = np.roll(f[..., 0], 1, axis=1)  # 色にじみ（赤チャンネルを1pxずらす）
        g = np.kron(self.grain[i % 8], np.ones((2, 2), np.float32))[: self.H, : self.W]
        f = f * self.vig + g[..., None]
        return np.clip(f, 0, 255).astype(np.uint8)


def speed_lines(W, H, density=90) -> np.ndarray:
    """集中線オーバーレイ（アルファ）."""
    lay = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(lay)
    cx, cy = W / 2, H / 2
    R = np.hypot(W, H)
    for a in rng.uniform(0, 2 * np.pi, density):
        w = rng.uniform(0.004, 0.012)
        r0 = rng.uniform(0.33, 0.48) * min(W, H)
        pts = [(cx + np.cos(a - w) * R, cy + np.sin(a - w) * R),
               (cx + np.cos(a) * r0, cy + np.sin(a) * r0),
               (cx + np.cos(a + w) * R, cy + np.sin(a + w) * R)]
        d.polygon(pts, fill=255)
    return np.asarray(lay.filter(ImageFilter.GaussianBlur(1.2)), np.float32)[..., None] / 255.0


def sepia(f: np.ndarray, amt: float) -> np.ndarray:
    m = np.array([[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]], np.float32)
    s = np.clip(f.astype(np.float32) @ m.T, 0, 255)
    return (f * (1 - amt) + s * amt).astype(np.uint8)


def vhs(f: np.ndarray, i: int, strength: float = 1.0) -> np.ndarray:
    """VHS再生風：走査線・色にじみ・ときどき走るトラッキングノイズ（90年代の深夜アニメを録画した質感）."""
    if strength <= 0:
        return f
    H, W = f.shape[:2]
    g = f.astype(np.float32)
    g[1::2] *= 1 - 0.07 * strength                       # 走査線
    sh = max(1, int(round(W / 640 * 2 * strength)))
    g[..., 2] = np.roll(g[..., 2], -sh, axis=1)           # 青を左へ（色にじみ）
    g[..., 0] = np.roll(g[..., 0], sh, axis=1)            # 赤を右へ
    r = np.random.default_rng(1000 + i)
    if r.random() < 0.06 * strength:                      # トラッキングの乱れ（数フレームに1回）
        y0 = int(r.uniform(0.6, 0.97) * H)
        h = max(2, int(H * r.uniform(0.006, 0.02)))
        band = g[y0:y0 + h]
        g[y0:y0 + h] = np.roll(band, int(r.uniform(4, 18) * W / 640), axis=1) * 0.85 + 30
    return np.clip(g, 0, 255).astype(np.uint8)


def draw_text(im: Image.Image, tx: dict, t: float) -> None:
    """画面テキスト。vertical=True で縦書き（"|" で改列、右の列から読む）。

    style: "chapter"＝筆文字の章題（白・黒縁・出だしにわずかな拡大） / "card"＝黒地の白文字 / "plain"
    位置 x, y は絵の幅・高さに対する割合（中心）。size は絵の高さに対する割合。
    """
    W, H = im.size
    a = min(1.0, (t - tx["start"]) / max(tx.get("fade_in", 0.25), 1e-3),
            (tx["end"] - t) / max(tx.get("fade_out", 0.25), 1e-3))
    if a <= 0:
        return
    style = tx.get("style", "plain")
    k = 1.0
    if style == "chapter":  # 出だし0.3秒で 1.15→1.0 に締まる
        k = 1 + 0.15 * max(0.0, 1 - (t - tx["start"]) / 0.3)
    size = max(8, int(H * tx.get("size", 0.06) * k))
    font = _font(size, tx.get("font", "brush" if style == "chapter" else "mincho"))
    col = tuple(tx.get("color", (245, 245, 245)))
    stroke = int(size * tx.get("stroke", 0.08 if style == "chapter" else 0.0))
    lay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cx, cy = W * tx.get("x", 0.5), H * tx.get("y", 0.5)
    bold = int(size * tx.get("bold", 0.035 if style == "chapter" else 0.0))  # 細い書体を太らせる

    def put(xy, ch):
        if stroke:  # 外側の黒縁
            d.text(xy, ch, font=font, fill=(0, 0, 0, 255), anchor="mm",
                   stroke_width=stroke + bold, stroke_fill=(0, 0, 0, 255))
        d.text(xy, ch, font=font, fill=col + (255,), anchor="mm",
               stroke_width=bold, stroke_fill=col + (255,))

    if tx.get("vertical"):
        cols = tx["text"].split("|")
        gap = size * 1.2
        step = size * 1.05
        longest = max(len(c) for c in cols)
        top = cy - step * longest / 2 + size / 2          # 列の頭をそろえる（縦書きの天そろえ）
        x0 = cx + gap * (len(cols) - 1) / 2               # 右の列から読む
        for ci, colt in enumerate(cols):
            y = top
            for ch in colt:
                ch = {"ー": "｜", "−": "｜", "、": "︑", "。": "︒"}.get(ch, ch)
                put((x0 - ci * gap, y), ch)
                y += step
    else:
        put((cx, cy), tx["text"])
    if a < 1:
        al = lay.getchannel("A").point(lambda v: int(v * a))
        lay.putalpha(al)
    im.alpha_composite(lay) if im.mode == "RGBA" else im.paste(lay, (0, 0), lay)


class Picture:
    """1フレーム分の『絵』（カメラワーク・切替効果・テキスト）を任意サイズで作る."""

    def __init__(self, tl: dict, preview: bool, base_W: int, base_H: int):
        self.tl = tl
        self.shots = sorted(tl["shots"], key=lambda s: s["start"])
        self.imgs, self.placeholders = {}, []
        for s in self.shots:
            if s.get("card") is not None:   # 文字だけのカット（黒地など）は画像不要
                continue
            self.imgs[s["id"]], ph = load_image(s, base_W, base_H, preview)
            if ph:
                self.placeholders.append(s["id"])
        self.lines = {}
        self.freeze = {}

    def _base(self, s, W, H, u):
        if s.get("card") is not None:
            bg = tuple(s["card"].get("bg", (0, 0, 0)))
            return np.full((H, W, 3), bg, np.uint8)
        return np.asarray(frame_at(self.imgs[s["id"]], W, H, s.get("motion", {}), u))

    def at(self, t: float, W: int, H: int, layer: str) -> np.ndarray:
        cur = [s for s in self.shots if s["start"] <= t < s["end"]]
        if not cur:
            return np.zeros((H, W, 3), np.uint8)
        s = cur[-1]
        u = (t - s["start"]) / max(s["end"] - s["start"], 1e-6)
        fx = s.get("fx", [])
        fr_u = s.get("freeze_at")
        if fr_u is not None and u >= fr_u:
            key = (s["id"], W, H)
            if key not in self.freeze:
                self.freeze[key] = self._base(s, W, H, fr_u)
            frame = self.freeze[key].copy()
            k = (u - fr_u) / max(1 - fr_u, 1e-6)
            frame = sepia(frame, min(1.0, k * 1.6) * 0.85)
        else:
            frame = self._base(s, W, H, u)
        xf = s.get("dissolve", 0)
        if xf and t - s["start"] < xf:
            prev = [p for p in self.shots if p["end"] <= s["start"] + 1e-6]
            if prev:
                pf = self._base(prev[-1], W, H, 1.0).astype(np.float32)
                a = (t - s["start"]) / xf
                frame = (pf * (1 - a) + frame.astype(np.float32) * a).astype(np.uint8)
        if "speed_lines" in fx:
            if (W, H) not in self.lines:
                self.lines[(W, H)] = speed_lines(W, H)
            ln = self.lines[(W, H)]
            frame = (frame * (1 - ln * 0.85) + 255 * ln * 0.85).astype(np.uint8)
        if "flash_in" in fx and t - s["start"] < 0.12:
            a = 1 - (t - s["start"]) / 0.12
            frame = (frame * (1 - a) + 255 * a).astype(np.uint8)
        if "flash_out" in fx and s["end"] - t < 0.1:
            a = 1 - (s["end"] - t) / 0.1
            frame = (frame * (1 - a) + 255 * a).astype(np.uint8)
        fo = s.get("fade_to_black", 0)
        if fo and s["end"] - t < fo:
            frame = (frame * ((s["end"] - t) / fo)).astype(np.uint8)
        fi = s.get("fade_from_black", 0)
        if fi and t - s["start"] < fi:
            frame = (frame * ((t - s["start"]) / fi)).astype(np.uint8)
        texts = [tx for tx in self.tl.get("texts", [])
                 if tx["start"] <= t < tx["end"] and tx.get("layer", "both") in ("both", layer)]
        if texts:
            im = Image.fromarray(frame)
            for tx in texts:
                draw_text(im, tx, t)
            frame = np.asarray(im)
        return frame

    def shot_at(self, t):
        cur = [s for s in self.shots if s["start"] <= t < s["end"]]
        return cur[-1] if cur else None


def _band_layer(vcfg: dict, W: int, H: int) -> Image.Image:
    """縦版の上下帯（固定の題字とロゴ）。毎フレーム同じなので1回だけ描く."""
    band = Image.new("RGB", (W, H), tuple(vcfg.get("bg", (0, 0, 0))))
    for tx in vcfg.get("band_texts", []):
        tx = {**tx, "start": -1, "end": 1e9, "fade_in": 1e-3, "fade_out": 1e-3}
        draw_text(band, tx, 0.0)
    return band


def render_video(tl: dict, out: Path, audio: Path | None, preview: bool = True, layout: str = "wide") -> dict:
    """layout="wide"：16:9（meta.width×height） / "vertical"：9:16 の帯テンプレ（meta.vertical）."""
    meta = tl["meta"]
    fps = meta.get("fps", 30)
    dur = float(meta["duration"])
    nframes = int(round(dur * fps))
    bW, bH = meta["width"], meta["height"]
    pic = Picture(tl, preview, bW, bH)
    vcfg = meta.get("vertical", {})
    if layout == "vertical":
        scale = bW / 1920
        W, H = int(vcfg.get("width", 1080) * scale) // 2 * 2, int(vcfg.get("height", 1920) * scale) // 2 * 2
        band = np.asarray(_band_layer(vcfg, W, H))
        boxes = {k: (W, int(W * r) // 2 * 2) for k, r in
                 {"wide": 9 / 16, "tall": vcfg.get("tall_ratio", 0.75)}.items()}
        cy = vcfg.get("center_y", 0.5)
    else:
        W, H = bW, bH
    fins = {}
    lb = int(H * meta.get("letterbox", 0.0)) if layout == "wide" else 0
    vhs_k = meta.get("vhs", 0.0)

    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", str(fps), "-i", "-"]
    if audio:
        cmd += ["-i", str(audio), "-c:a", "aac", "-b:a", "256k", "-shortest"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", str(out)]
    out.parent.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    overlay_font = _font(int(H * (0.032 if layout == "wide" else 0.018)))
    for i in range(nframes):
        t = i / fps
        if layout == "vertical":
            s = pic.shot_at(t)
            pw, ph = boxes["tall" if s and s.get("vbox") == "tall" else "wide"]
            p = pic.at(t, pw, ph, "vertical")
        else:
            pw, ph = W, H
            p = pic.at(t, pw, ph, "wide")
        if (pw, ph) not in fins:
            fins[(pw, ph)] = Finisher(pw, ph, meta.get("grain", 1.0))
        p = vhs(fins[(pw, ph)](p, i), i, vhs_k)
        if layout == "vertical":
            frame = band.copy()
            y0 = int(H * cy - ph / 2)
            frame[y0:y0 + ph] = p
        else:
            frame = p
            if lb:
                frame[:lb] = 0
                frame[-lb:] = 0
        if preview:  # プレビュー専用の表示（本番出力には出ない）
            im = Image.fromarray(np.ascontiguousarray(frame))
            d = ImageDraw.Draw(im)
            for kind in ("dialogue", "narration"):
                for sp in tl["audio"].get(kind, []):
                    if sp["start"] <= t < sp["start"] + sp.get("dur", 2) and not sp.get("file"):
                        lab = "セリフ" if kind == "dialogue" else "ナレ"
                        d.text((W / 2, H * (0.88 if layout == "wide" else 0.70)),
                               f"【{lab}枠 {sp['id']}：{sp.get('speaker', '')}】",
                               font=overlay_font, fill=(255, 220, 90), anchor="mm")
            d.text((12, 10), f"PREVIEW {t:05.2f}s", font=_font(int(H * 0.022 * (1 if layout == 'wide' else 0.6))),
                   fill=(200, 200, 200))
            frame = np.asarray(im)
        proc.stdin.write(np.ascontiguousarray(frame).tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError("ffmpeg エンコード失敗")
    return {"video": str(out), "placeholders": pic.placeholders, "frames": nframes, "layout": layout}
