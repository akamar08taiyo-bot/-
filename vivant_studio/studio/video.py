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
rng = np.random.default_rng(7)


def _font(size):
    try:
        return ImageFont.truetype(FONT, size)
    except OSError:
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


def render_video(tl: dict, out: Path, audio: Path | None, preview: bool = True) -> dict:
    meta = tl["meta"]
    W, H, fps = meta["width"], meta["height"], meta.get("fps", 30)
    dur = float(meta["duration"])
    nframes = int(round(dur * fps))
    shots = sorted(tl["shots"], key=lambda s: s["start"])
    imgs, placeholders = {}, []
    for s in shots:
        imgs[s["id"]], ph = load_image(s, W, H, preview)
        if ph:
            placeholders.append(s["id"])
    fin = Finisher(W, H, meta.get("grain", 1.0))
    lines_cache = None
    lb = int(H * meta.get("letterbox", 0.0))  # シネスコ風の上下帯（0で無効）

    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
           "-r", str(fps), "-i", "-"]
    if audio:
        cmd += ["-i", str(audio), "-c:a", "aac", "-b:a", "256k", "-shortest"]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart", str(out)]
    out.parent.mkdir(parents=True, exist_ok=True)
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    freeze_cache: dict = {}
    overlay_font = _font(int(H * 0.032))
    for i in range(nframes):
        t = i / fps
        cur = [s for s in shots if s["start"] <= t < s["end"]]
        if not cur:
            frame = np.zeros((H, W, 3), np.uint8)
        else:
            s = cur[-1]
            u = (t - s["start"]) / max(s["end"] - s["start"], 1e-6)
            fx = s.get("fx", [])
            fr_u = s.get("freeze_at")  # 0〜1：この位置で絵が止まる
            if fr_u is not None and u >= fr_u:
                if s["id"] not in freeze_cache:
                    freeze_cache[s["id"]] = np.asarray(frame_at(imgs[s["id"]], W, H, s.get("motion", {}), fr_u))
                frame = freeze_cache[s["id"]].copy()
                k = (u - fr_u) / max(1 - fr_u, 1e-6)
                frame = sepia(frame, min(1.0, k * 1.6) * 0.85)  # 止まった絵がセピアに褪せる
            else:
                frame = np.asarray(frame_at(imgs[s["id"]], W, H, s.get("motion", {}), u))
            # クロスフェード（前カットからの dissolve）
            xf = s.get("dissolve", 0)
            if xf and t - s["start"] < xf:
                prev = [p for p in shots if p["end"] <= s["start"] + 1e-6]
                if prev:
                    p = prev[-1]
                    pu = 1.0
                    pf = np.asarray(frame_at(imgs[p["id"]], W, H, p.get("motion", {}), pu), np.float32)
                    a = (t - s["start"]) / xf
                    frame = (pf * (1 - a) + frame.astype(np.float32) * a).astype(np.uint8)
            if "speed_lines" in fx:
                if lines_cache is None:
                    lines_cache = speed_lines(W, H)
                frame = (frame * (1 - lines_cache * 0.85) + 255 * lines_cache * 0.85).astype(np.uint8)
            if "flash_in" in fx and t - s["start"] < 0.12:
                a = 1 - (t - s["start"]) / 0.12
                frame = (frame * (1 - a) + 255 * a).astype(np.uint8)
            fade_out = s.get("fade_to_black", 0)
            if fade_out and s["end"] - t < fade_out:
                frame = (frame * ((s["end"] - t) / fade_out)).astype(np.uint8)
            fade_in = s.get("fade_from_black", 0)
            if fade_in and t - s["start"] < fade_in:
                frame = (frame * ((t - s["start"]) / fade_in)).astype(np.uint8)
        frame = fin(frame, i)
        if lb:
            frame[:lb] = 0
            frame[-lb:] = 0
        # 画面テキスト（意味深メッセージ等）。不要な文字はタイムラインに書かない限り出ない。
        for tx in tl.get("texts", []):
            if tx["start"] <= t < tx["end"]:
                im = Image.fromarray(frame)
                d = ImageDraw.Draw(im)
                a = min(1.0, (t - tx["start"]) / 0.6, (tx["end"] - t) / 0.4)
                col = tuple(int(c * a) for c in tx.get("color", (235, 235, 235)))
                d.text((W / 2, H * tx.get("y", 0.5)), tx["text"], font=_font(int(H * tx.get("size", 0.05))),
                       fill=col, anchor="mm")
                frame = np.asarray(im)
        if preview:  # プレビュー専用の枠表示（本番出力には出ない）
            im = Image.fromarray(frame)
            d = ImageDraw.Draw(im)
            for sp in tl["audio"].get("dialogue", []):
                if sp["start"] <= t < sp["start"] + sp.get("dur", 2) and not sp.get("file"):
                    d.text((W / 2, H * 0.88), f"【セリフ枠 {sp['id']}：{sp.get('speaker', '')}】",
                           font=overlay_font, fill=(255, 220, 90), anchor="mm")
            d.text((12, 10), f"PREVIEW {t:05.2f}s", font=_font(int(H * 0.022)), fill=(200, 200, 200))
            frame = np.asarray(im)
        proc.stdin.write(np.ascontiguousarray(frame).tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError("ffmpeg エンコード失敗")
    return {"video": str(out), "placeholders": placeholders, "frames": nframes}
