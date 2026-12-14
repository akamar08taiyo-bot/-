#!/usr/bin/env python3
"""キャラクターの切り抜き(public/chars)に白いフチを付けた版(public/chars_o)を作る。

    python3 tools/prep_outline.py

- 元の絵は変えない。まわりに余白(PAD)を足し、輪郭から R ピクセルの白フチを付ける。
- フチは「輪郭からの距離」で作るので、角も丸くなる。
- 置き場所の計算に使う数字（余白・フチを含めない元の絵の範囲）を src/data/chars_o.json に書く。
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
PAD, R = 20, 11


def main() -> None:
    src, dst = ROOT / "public" / "chars", ROOT / "public" / "chars_o"
    dst.mkdir(exist_ok=True)
    meta: dict[str, dict] = {}
    for p in sorted(src.glob("*.webp")):
        im = Image.open(p).convert("RGBA")
        a = np.asarray(im, dtype=np.float64) / 255
        h, w = a.shape[:2]
        big = np.zeros((h + 2 * PAD, w + 2 * PAD, 4))
        big[PAD:-PAD, PAD:-PAD] = a
        alpha = big[..., 3]
        solid = alpha > 0.5
        dist = ndimage.distance_transform_edt(~solid)  # 輪郭の外側で、輪郭までの距離
        ring = np.clip(R + 0.5 - dist, 0, 1)  # R ピクセルまで白、その外は1ピクセルでなめらかに消える
        out = np.zeros_like(big)
        out[..., :3] = big[..., :3] * alpha[..., None] + 1.0 * (1 - alpha[..., None])  # 白の上に元の絵を重ねる
        out[..., 3] = np.maximum(alpha, ring)
        Image.fromarray((out * 255 + 0.5).astype(np.uint8), "RGBA").save(dst / p.name, quality=92, method=6)
        ys, xs = np.where(solid[PAD:-PAD, PAD:-PAD])
        meta[p.stem] = {"box": [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]}
    (ROOT / "src" / "data" / "chars_o.json").write_text(
        json.dumps({"note": "tools/prep_outline.py が作る。box は元の絵(幅714×高さ1074)の中で、キャラが描かれている範囲。", "pad": PAD, "ring": R, "width": 714, "height": 1074, "images": meta}, ensure_ascii=False, indent=1)
    )
    print(f"{len(meta)} 枚 → {dst}")


if __name__ == "__main__":
    main()
