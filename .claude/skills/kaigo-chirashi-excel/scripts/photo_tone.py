"""写真の明るさと色みをそろえる（チラシ用）。
・白いもの（壁・床・器具）の色かぶりを弱めて、写真ごとの色みの違いを小さくする
・暗い写真ほど明るく持ち上げ、全体の明るさをそろえる（明るい写真はほとんど変えない）
・商品だけを切り抜いた写真（背景が白）は、背景の白を保ったまま少しだけ明るくする
"""
import numpy as np
from PIL import Image

TARGET_MEDIAN = 0.72      # 室内写真の明るさの目標（0〜1）
CUTOUT_MEDIAN = 0.50      # 切り抜き写真（白背景）の明るさの目標


def _luma(a):
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]


def tone(im, report=None):
    a = np.asarray(im.convert("RGB"), dtype=np.float32) / 255.0
    y = _luma(a)
    body = y < 0.94                                  # 白い背景を除いた部分
    cutout = (1 - body.mean()) > 0.30                # 背景が白い切り抜き写真
    if body.sum() < 200:
        return im

    # 1) 色かぶりを弱める：明るくて色の薄い部分（白い壁・床・器具）を無彩色に近づける
    gains = np.ones(3, dtype=np.float32)
    if not cutout:
        mx, mn = a.max(axis=2), a.min(axis=2)
        sat = (mx - mn) / np.maximum(mx, 1e-6)
        lo, hi = np.percentile(y[body], [55, 97])
        ref = body & (y >= lo) & (y <= hi) & (sat < 0.30)
        if ref.sum() > 500:
            m = a[ref].mean(axis=0)
            g = m.mean() / np.maximum(m, 1e-6)
            gains = np.clip(g ** 0.65, 0.90, 1.10)   # かけすぎない（6〜7割だけ補正、最大±10%）
            a = np.clip(a * gains, 0, 1)
            y = _luma(a)

    # 2) 黒をしめる（持ち上げたときに白っぽくならないように）
    black = float(np.percentile(y[body], 0.7))
    black = min(black, 0.08)
    a = np.clip((a - black) / (1 - black), 0, 1)
    y = _luma(a)

    # 3) 明るさをそろえる：中央の明るさが目標になるようにガンマで持ち上げる（暗くはしない）
    med = float(np.median(y[body]))
    target = CUTOUT_MEDIAN if cutout else TARGET_MEDIAN
    gamma = np.log(target) / np.log(max(med, 1e-3)) if med < target else 1.0
    gamma = float(np.clip(gamma, 0.80 if cutout else 0.62, 1.0))
    a = a ** gamma

    # 4) 持ち上げで薄くなった色を少し戻し、写真ごとの鮮やかさの差を小さくする
    y = _luma(a)[..., None]
    mx, mn = a.max(axis=2), a.min(axis=2)
    s_mean = float(((mx - mn) / np.maximum(mx, 1e-6))[body].mean())
    k = 1.0 + 0.35 * (1 - gamma) / 0.38              # 明るくした分だけ彩度を補う（最大+35%）
    if not cutout:
        if s_mean * k > 0.30:
            k *= 0.30 / (s_mean * k) * 0.5 + 0.5     # 鮮やかすぎる写真は少し抑える
        elif s_mean * k < 0.16:
            k *= 1.08
    a = np.clip(y + (a - y) * k, 0, 1)
    if report is not None:
        report.append(dict(cutout=bool(cutout), gains=[round(float(v), 3) for v in gains], black=round(black, 3),
                           med=round(med, 2), gamma=round(gamma, 2), sat=round(s_mean, 2), k=round(float(k), 2)))
    return Image.fromarray((a * 255 + 0.5).astype(np.uint8), "RGB")
