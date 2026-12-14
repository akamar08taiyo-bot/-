#!/usr/bin/env python3
"""キャラクター画像の下ごしらえ。

Codex 作成の16タイプ×5ポーズ（白背景）を、動画で使える形にそろえる。
  1. 元画像（あれば）を優先。無いタイプは一覧シートから拡大した画像を使う
  2. 白背景を透明に抜く（絵そのものには手を入れない）
  3. 頭のてっぺん・顔の中心を見つけて src/data/chars.json に書く
  4. public/chars/{TYPE}_{番号}.webp に保存
  5. 目で確かめるための一覧シートを出す

使い方（素材フォルダは信用しないデータなので -I を付けて実行）:
  python3 -I tools/prep_chars.py --up <拡大済みフォルダ> --orig <元画像フォルダ> [--orig <別の元画像フォルダ> ...] \
      --sheet out/_qa/chars

ファイル名は「{TYPE}_{01..05}_*.png」。先頭4文字がタイプコード。
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TYPES = [
    "INTJ", "INTP", "ENTJ", "ENTP",
    "INFJ", "INFP", "ENFJ", "ENFP",
    "ISTJ", "ISFJ", "ESTJ", "ESFJ",
    "ISTP", "ISFP", "ESTP", "ESFP",
]
SLOTS = {"01": "normal", "02": "smile", "03": "thinking", "04": "troubled", "05": "signature"}
W, H = 952, 1432          # 作業サイズ（元画像 1104x1656 と同じ 2:3）
OUT_W, OUT_H = 714, 1074  # 保存サイズ


def find_source(t: str, s: str, origs: list[str], up: str | None):
    for d in origs:
        g = sorted(glob.glob(os.path.join(d, "**", f"{t}_{s}_*.png"), recursive=True))
        if g:
            return g[0], "original"
    if up:
        g = sorted(glob.glob(os.path.join(up, f"{t}_{s}_*.png")))
        if g:
            return g[0], "upscaled"
    return None, None


def load_canvas(path: str) -> np.ndarray:
    im = Image.open(path)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        im = Image.alpha_composite(bg, im)
    im = im.convert("RGB")
    sc = min(W / im.width, H / im.height)
    nw, nh = round(im.width * sc), round(im.height * sc)
    if (nw, nh) != im.size:
        im = im.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("RGB", (W, H), (255, 255, 255))
    canvas.paste(im, ((W - nw) // 2, (H - nh) // 2))
    a = np.asarray(canvas).copy()
    # 一覧シートから切り出した画像には、ふちに枠線が残ることがある
    a[-8:, :, :] = 255
    a[:, :3, :] = 255
    a[:, -3:, :] = 255
    a[:3, :, :] = 255
    return a


def matte(rgb: np.ndarray, protect=None):
    """白背景を抜く。戻り値は (色, アルファ0..1)。"""
    a = rgb.astype(np.float32)
    mn = a.min(axis=2)
    near_white = mn >= 236
    lab, n = ndi.label(near_white)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    edge = edge[edge > 0]
    bg = np.isin(lab, edge)

    # 腕と体のあいだ等、外とつながっていない「まっ白でむらのない」部分も背景とみなす。
    # ただし顔のまわり（白目・歯）は絵の一部なので残す。
    holes = []
    if n:
        idx = np.arange(1, n + 1)
        area = ndi.sum(near_white, lab, idx)
        pure = ndi.sum(mn >= 251, lab, idx)
        com = ndi.center_of_mass(near_white, lab, idx)
        take = np.zeros(n + 1, dtype=bool)
        take[edge] = True
        for i in idx[(area >= 700) & (pure >= area * 0.985)]:
            if take[i]:
                continue
            cy, cx = com[i - 1]
            if protect is not None and protect(cx, cy):
                continue
            take[i] = True
            holes.append((int(area[i - 1]), round(cx / W, 3), round(cy / W, 3)))
        bg = take[lab]

    alpha = np.where(bg, 0.0, 1.0).astype(np.float32)
    band = ndi.binary_dilation(bg, iterations=3) & ~bg
    darkest = ndi.minimum_filter(mn, size=7)
    est = (255.0 - mn) / np.maximum(255.0 - darkest, 28.0)
    alpha[band] = np.clip(est[band] * 1.25, 0.0, 1.0)

    al = np.clip(alpha, 0.08, 1.0)[..., None]
    unmixed = np.clip((a - (1.0 - al) * 255.0) / al, 0, 255)
    col = np.where(band[..., None], unmixed, a)
    # 透明部分の色は近くの絵の色でうめておく（縮小時に白がにじまないように）
    solid = alpha > 0.5
    if solid.any():
        _, (iy, ix) = ndi.distance_transform_edt(~solid, return_indices=True)
        fill = col[iy, ix]
        col = np.where((alpha < 0.02)[..., None], fill, col)
    return col.astype(np.uint8), alpha, holes


def detect(rgb: np.ndarray, alpha: np.ndarray):
    """頭のてっぺん(top)と顔の中心x(cx)、全身の外枠をピクセルで返す。"""
    fg = alpha > 0.5
    rows = np.where(fg.sum(axis=1) >= 10)[0]
    cols = np.where(fg.sum(axis=0) >= 6)[0]
    top, bottom = int(rows[0]), int(rows[-1])
    left, right = int(cols[0]), int(cols[-1])

    band0, band1 = top + int(0.05 * W), min(H, top + int(0.42 * W))
    sub = fg[band0:band1]
    xs = np.where(sub)[1]
    cx_sil = float(np.median(xs)) if xs.size else (left + right) / 2

    a = rgb.astype(np.int16)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = (r > 222) & (g > 185) & (b > 150) & (r - b > 22) & (r - b < 90) & (r >= g) & fg
    skin[: top + int(0.10 * W)] = False
    skin[top + int(0.44 * W):] = False
    skin = ndi.binary_opening(skin, iterations=2)
    lab, n = ndi.label(skin)
    cx, how = cx_sil, "silhouette"
    if n:
        sizes = ndi.sum(skin, lab, range(1, n + 1))
        i = int(np.argmax(sizes))
        if sizes[i] >= 3500:
            xs2 = np.where(lab == i + 1)[1]
            cand = float((xs2.min() + xs2.max()) / 2)
            if abs(cand - cx_sil) < 0.16 * W:
                cx, how = cand, "skin"
    return dict(top=top, cx=cx, bbox=[left, top, right, bottom], how=how)


def crop_boxes(meta: dict, ov: dict):
    """動画側（src/lib/chars.ts）と同じ計算。単位は画像幅=1。"""
    cx, top = meta["cx"], meta["top"]
    f = dict(s=0.42, dx=0.0, dy=0.0) | ov.get("face", {})
    face = [cx + f["dx"] - f["s"] / 2, top + f["dy"] + 0.20 - f["s"] / 2, f["s"], f["s"]]
    r = dict(w=0.68, dx=0.0, dy=0.0) | ov.get("row", {})
    rh = r["w"] * ROW_ASPECT
    row = [cx + r["dx"] - r["w"] / 2, top + r["dy"] - 0.045, r["w"], rh]
    return face, row


ROW_ASPECT = 257 / 292


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--up", help="一覧シートから拡大した画像のフォルダ")
    ap.add_argument("--orig", action="append", default=[], help="元画像のフォルダ（複数可・優先）")
    ap.add_argument("--out", default=os.path.join(ROOT, "public", "chars"))
    ap.add_argument("--json", default=os.path.join(ROOT, "src", "data", "chars.json"))
    ap.add_argument("--overrides", default=os.path.join(ROOT, "tools", "chars_overrides.json"))
    ap.add_argument("--script", default=os.path.join(ROOT, "src", "shorts", "short01", "script.json"))
    ap.add_argument("--sheet", help="確認用シートの出力先")
    ap.add_argument("--only", help="カンマ区切りのタイプだけ処理")
    args = ap.parse_args()

    overrides = {}
    if os.path.exists(args.overrides):
        overrides = json.load(open(args.overrides, encoding="utf-8"))
    os.makedirs(args.out, exist_ok=True)
    if args.sheet:
        os.makedirs(args.sheet, exist_ok=True)

    existing = {}
    if os.path.exists(args.json):
        existing = json.load(open(args.json, encoding="utf-8")).get("images", {})
    only = set(args.only.split(",")) if args.only else None

    images = dict(existing)
    thumbs = {}
    for t in TYPES:
        if only and t not in only:
            continue
        for s in SLOTS:
            key = f"{t}_{s}"
            path, kind = find_source(t, s, args.orig, args.up)
            if not path:
                print("MISSING", key, file=sys.stderr)
                continue
            rgb = load_canvas(path)
            col, alpha, _ = matte(rgb)
            d = detect(rgb, alpha)
            # 顔の位置が分かったら、白目や歯を残すようにもう一度抜く
            fx, fy = d["cx"], d["top"]
            col, alpha, holes = matte(
                rgb,
                protect=lambda x, y: abs(x - fx) < 0.24 * W and fy + 0.08 * W < y < fy + 0.46 * W,
            )
            big = [h for h in holes if h[0] >= 2500]
            if big:
                print("   holes:", big)
            ov = overrides.get(key, {})
            meta = dict(
                file=f"chars/{key}.webp",
                pose=SLOTS[s],
                source=kind,
                aspect=round(H / W, 5),
                top=round(ov.get("top", d["top"] / W), 4),
                cx=round(ov.get("cx", d["cx"] / W), 4),
                bbox=[round(v / W, 4) for v in d["bbox"]],
            )
            for k in ("face", "row"):
                if k in ov:
                    meta[k] = ov[k]
            images[key] = meta
            rgba = np.dstack([col, np.round(alpha * 255).astype(np.uint8)])
            im = Image.fromarray(rgba, "RGBA").resize((OUT_W, OUT_H), Image.LANCZOS)
            im.save(os.path.join(args.out, f"{key}.webp"), quality=90, method=4)
            thumbs[key] = im
            print(f"{key} {kind:9s} top={meta['top']:.3f} cx={meta['cx']:.3f} ({d['how']})"
                  + ("  [override]" if ov else ""))

    out = dict(
        note="tools/prep_chars.py が作る。手で直す場合は tools/chars_overrides.json に書く。単位は画像の幅=1。",
        width=OUT_W, height=OUT_H, rowAspect=round(ROW_ASPECT, 5), images=images,
    )
    os.makedirs(os.path.dirname(args.json), exist_ok=True)
    with open(args.json, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")

    if args.sheet:
        make_sheets(args, images, thumbs)


def make_sheets(args, images, thumbs):
    poses = {}
    if os.path.exists(args.script):
        for ln in json.load(open(args.script, encoding="utf-8"))["lines"]:
            if ln.get("type"):
                poses[ln["type"]] = ln["poses"]

    def get(key):
        if key in thumbs:
            return thumbs[key]
        p = os.path.join(args.out, f"{key}.webp")
        return Image.open(p).convert("RGBA") if os.path.exists(p) else None

    # 1) 抜き具合の確認（濃い色の上に置く）
    cw, ch = 190, 286
    types = [t for t in TYPES if any(f"{t}_{s}" in images for s in SLOTS)]
    for gi in range(0, len(types), 4):
        grp = types[gi:gi + 4]
        sheet = Image.new("RGB", (5 * cw, len(grp) * ch), (38, 92, 98))
        dr = ImageDraw.Draw(sheet)
        for ti, t in enumerate(grp):
            for si, s in enumerate(SLOTS):
                key = f"{t}_{s}"
                im = get(key)
                if im is None:
                    continue
                th = im.resize((cw, ch), Image.LANCZOS)
                ox, oy = si * cw, ti * ch
                sheet.paste(th, (ox, oy), th)
                m = images[key]
                dr.line([ox + m["cx"] * cw, oy, ox + m["cx"] * cw, oy + 0.5 * cw], fill=(255, 255, 0))
                dr.line([ox, oy + m["top"] * cw, ox + cw, oy + m["top"] * cw], fill=(255, 255, 0))
                dr.text((ox + 3, oy + ch - 12), f"{key} {m['source'][:2]}", fill=(255, 255, 255))
        sheet.save(os.path.join(args.sheet, f"matte{gi // 4}.jpg"), quality=88)

    # 2) 実際の切り抜き（顔の丸・行の窓 A/B）
    fw, rw, rh = 150, 292, 257
    cellw = 2 * fw + 3 * rw + 60
    sheet = Image.new("RGB", (2 * cellw + 20, 8 * (rh + 26) + 10), (255, 245, 223))
    dr = ImageDraw.Draw(sheet)
    for i, t in enumerate(types):
        ox = 10 + (i % 2) * (cellw + 0)
        oy = 10 + (i // 2) * (rh + 26)
        ab = poses.get(t, ["04", "02"])
        items = [("face", f"{t}_01", fw, fw), ("face", f"{t}_02", fw, fw)] + [("row", f"{t}_{p}", rw, rh) for p in ab]
        x = ox
        for kind, key, w, h in items:
            im = get(key)
            if im is None:
                continue
            m = images[key]
            face, row = crop_boxes(m, m)
            bx = face if kind == "face" else row
            px = [bx[0] * im.width, bx[1] * im.width, (bx[0] + bx[2]) * im.width, (bx[1] + bx[3]) * im.width]
            cell = Image.new("RGBA", (w, h), (255, 255, 255, 255))
            c = im.crop([round(v) for v in px]).resize((w, h), Image.LANCZOS)
            cell.alpha_composite(c)
            sheet.paste(cell.convert("RGB"), (x, oy))
            dr.text((x + 3, oy + h + 2), key, fill=(0, 0, 0))
            x += w + 10
    sheet.save(os.path.join(args.sheet, "crops.jpg"), quality=88)


if __name__ == "__main__":
    main()
