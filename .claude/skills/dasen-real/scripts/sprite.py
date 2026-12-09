#!/usr/bin/env python3
"""映像制作部: 画像生成AIで作った「選手フィギュアの絵」を、動画で使える切り抜きにする部品。

- 絵は、単色の緑(クロマキー)の背景で作ってもらう。ここで緑を抜いて、選手だけの絵(透明つきPNG)にする。
- 自動で分かる不良(背景が単色でない、体が切れている、小さすぎる、2体いる)を調べる。
- 試験用: 本番の絵がまだ無いときの「仮の絵」を、コード描きのキャラから作る(--mock)。仮の絵は公開に使わない。

  python3 sprite.py cut  <元の画像> <出力.png>          1枚を切り抜く
  python3 sprite.py view <切り抜き.png ...> --out a.jpg   切り抜きを並べて見る(市松もようの上)
  python3 sprite.py mock <episode_dir>                    仮の絵を sprites_src/ に作る(試験用)
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

EXTS = (".png", ".jpg", ".jpeg", ".webp")


class NotKeyable(Exception):
    pass


def key_stats(img):
    """ふちの色(=背景のはず)を調べる。(背景色 0〜1, どの色が強いか, 強さ, ふちが背景色である割合)"""
    a = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
    h, w = a.shape[:2]
    m = max(4, min(h, w) // 100)
    edge = np.concatenate([a[:m].reshape(-1, 3), a[-m:].reshape(-1, 3), a[:, :m].reshape(-1, 3), a[:, -m:].reshape(-1, 3)])
    bg = np.median(edge, axis=0)
    ch = int(np.argmax(bg))
    others = [i for i in range(3) if i != ch]
    strength = float(bg[ch] - max(bg[others[0]], bg[others[1]]))
    spill = edge[:, ch] - np.maximum(edge[:, others[0]], edge[:, others[1]])
    flat = float(np.mean(spill > strength * 0.6)) if strength > 0 else 0.0
    return bg, ch, strength, flat


def cutout(img, soft=1.2):
    """単色の背景(緑)を抜いて RGBA にする。(切り抜いた絵, 情報) を返す。

    情報: box=元の画像の中での位置(x0,y0,x1,y1) / size=元の画像の大きさ / flat=ふちが背景色の割合
          touch=体がふちに触れている辺 / area=体が占める割合
    """
    bg, ch, strength, flat = key_stats(img)
    if strength < 0.25:
        raise NotKeyable("背景が単色の緑になっていない(ふちの色が弱い)")
    a = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
    o1, o2 = [i for i in range(3) if i != ch]
    other = np.maximum(a[..., o1], a[..., o2])
    spill = a[..., ch] - other
    lo, hi = strength * 0.22, strength * 0.62
    alpha = 1.0 - np.clip((spill - lo) / (hi - lo), 0.0, 1.0)
    # ふちに残る緑を消す: 緑の成分を、ほかの2色の大きいほうまで下げる
    rgb = a.copy()
    over = np.clip(spill, 0.0, None)
    rgb[..., ch] = a[..., ch] - over
    al = Image.fromarray((alpha * 255).astype(np.uint8), "L")
    al = al.filter(ImageFilter.MinFilter(3))                       # 1px 内側へ(緑のにじみを切る)
    if soft:
        al = al.filter(ImageFilter.GaussianBlur(soft)).point(lambda v: max(0, min(255, int((v - 96) * 255 / 110))))
    # 小さなごみ(背景のむら)を消す: 大きくぼかした形の外にある点は捨てる
    body = al.filter(ImageFilter.GaussianBlur(6)).point(lambda v: 255 if v > 40 else 0)
    al = Image.composite(al, Image.new("L", al.size, 0), body)
    out = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8), "RGB").convert("RGBA")
    out.putalpha(al)
    solid = al.point(lambda v: 255 if v > 128 else 0)
    box = solid.getbbox()
    w, h = img.size
    if not box:
        raise NotKeyable("選手が見つからない(全部が背景色)")
    m = max(3, min(w, h) // 200)
    touch = [n for n, hit in (("左", box[0] <= m), ("上", box[1] <= m), ("右", box[2] >= w - m), ("下", box[3] >= h - m)) if hit]
    area = float(np.mean(np.asarray(solid) > 0))
    pad = 6
    crop = (max(0, box[0] - pad), max(0, box[1] - pad), min(w, box[2] + pad), min(h, box[3] + pad))
    info = dict(box=list(crop), size=[w, h], flat=round(flat, 3), touch=touch, area=round(area, 3),
                groups=groups(solid))
    return out.crop(crop), info


def groups(solid):
    """横に離れた大きなかたまりの数(2体いる絵を見つける)。ボールなど小さい物は数えない"""
    a = np.asarray(solid) > 0
    cols = a.sum(axis=0) > a.shape[0] * 0.04
    runs, start = [], None
    for x, v in enumerate(list(cols) + [False]):
        if v and start is None:
            start = x
        elif not v and start is not None:
            runs.append((start, x))
            start = None
    big = [r for r in runs if r[1] - r[0] >= a.shape[1] * 0.14]
    return len(big)


def check_sprite(path, min_h=1000):
    """切り抜き用の絵の自動検品。(合格か, 理由, 注意点, 切り抜いた絵, 情報)"""
    try:
        im = Image.open(path)
        im.load()
    except Exception as e:
        return False, f"開けない画像: {e}", [], None, {}
    w, h = im.size
    if h < min_h or w < min_h * 0.5:
        return False, f"小さすぎる({w}x{h})。縦{min_h}px以上で作る", [], None, {}
    try:
        cut, info = cutout(im)
    except NotKeyable as e:
        return False, str(e), [], None, {}
    if info["flat"] < 0.9:
        return False, f"背景が単色でない(ふちの {int((1 - info['flat']) * 100)}% が別の色)", [], cut, info
    if info["area"] < 0.06:
        return False, "選手が小さすぎる", [], cut, info
    if info["area"] > 0.78:
        return False, "背景がほとんど無い(切り抜けない)", [], cut, info
    warns = []
    if info["touch"]:
        warns.append("体や道具がふちで切れている: " + "・".join(info["touch"]))
    if info["groups"] >= 2:
        warns.append("かたまりが2つ以上(2体いる? 道具が離れている?)")
    if cut.height < h * 0.45:
        warns.append("選手が小さめ(画像の高さの45%未満)")
    return True, "ok", warns, cut, info


def checker(size, cell=32, a=(56, 60, 72), b=(40, 43, 54)):
    img = Image.new("RGB", size, a)
    d = ImageDraw.Draw(img)
    for y in range(0, size[1], cell):
        for x in range(0, size[0], cell):
            if (x // cell + y // cell) % 2:
                d.rectangle([x, y, x + cell - 1, y + cell - 1], fill=b)
    return img


def contact(paths, out, cols=3, cell=(420, 600), labels=None):
    """切り抜きを市松もようの上に並べた確認用の絵"""
    rows = (len(paths) + cols - 1) // cols
    sheet = checker((cols * cell[0], rows * cell[1]))
    d = ImageDraw.Draw(sheet)
    for i, p in enumerate(paths):
        ox, oy = (i % cols) * cell[0], (i // cols) * cell[1]
        if p and os.path.exists(p):
            im = Image.open(p).convert("RGBA")
            k = min((cell[0] - 20) / im.width, (cell[1] - 44) / im.height)
            im = im.resize((max(1, int(im.width * k)), max(1, int(im.height * k))), Image.LANCZOS)
            sheet.paste(im, (ox + (cell[0] - im.width) // 2, oy + cell[1] - 34 - im.height), im)
        d.rectangle([ox, oy + cell[1] - 30, ox + cell[0], oy + cell[1]], fill=(0, 0, 0))
        d.text((ox + 8, oy + cell[1] - 24), (labels[i] if labels else os.path.basename(p or "")), fill=(255, 255, 255))
    sheet.save(out, quality=90)
    return out


# ------------------------------------------------------------------ 試験用の仮の絵
def mock(ep_dir):
    """コード描きのキャラを緑の背景に置いて、AIの絵の代わりにする(動画ツールの試験用。公開には使わない)"""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from chara import Chara
    ep = json.load(open(os.path.join(ep_dir, "episode.json"), encoding="utf-8"))
    plan_p = os.path.join(ep_dir, "sprites.json")
    plan = json.load(open(plan_p, encoding="utf-8")) if os.path.exists(plan_p) else None
    dst = os.path.join(ep_dir, "sprites_mock")
    os.makedirs(dst, exist_ok=True)
    made = []
    for i, s in enumerate(ep["slots"]):
        spec = dict(s.get("chara") or {})
        spec.setdefault("role", "pitcher" if s["label"] in ("先発", "中継ぎ", "抑え") else "batter")
        spec.setdefault("hand", (s.get("visual") or {}).get("hand", "R"))
        ch = Chara(spec)
        mo = ch.motion(6.0, [2.0], 0.43)
        for pose, t in (("a", 0.6), ("b", 2.0), ("c", 2.55)):
            spr, _ = ch.draw(mo.at(t), 13.0)
            box = spr.getbbox()
            spr = spr.crop(box)
            W, H = 1024, 1536
            k = min((W * 0.86) / spr.width, (H * 0.8) / spr.height)
            spr = spr.resize((int(spr.width * k), int(spr.height * k)), Image.LANCZOS)
            img = Image.new("RGB", (W, H), (0, 255, 0))
            img.paste(spr, ((W - spr.width) // 2, int(H * 0.92) - spr.height), spr)
            p = os.path.join(dst, f"{i + 1:02d}{pose}.png")
            img.save(p)
            made.append(p)
    print(f"仮の絵 {len(made)}枚 → {dst}(試験用。公開には使わない)")
    return made


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    cmd = sys.argv[1]
    if cmd == "cut":
        ok, why, warns, cut, info = check_sprite(sys.argv[2], min_h=200)
        print(json.dumps(dict(ok=ok, why=why, warns=warns, info=info), ensure_ascii=False))
        if cut is not None and len(sys.argv) > 3:
            cut.save(sys.argv[3])
    elif cmd == "view":
        out = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else "sprites.jpg"
        ps = [p for p in sys.argv[2:] if p not in ("--out", out)]
        print(contact(ps, out))
    elif cmd == "mock":
        mock(os.path.abspath(sys.argv[2]))
