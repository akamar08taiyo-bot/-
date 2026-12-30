"""Pictures for looking at: contact sheets and the timeline.  Lettering is ASCII only, so no fonts are needed."""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

from .video import Reader

WIDE = 1560  # width of a sheet; image viewers of the agents scale larger pictures down
F = cv2.FONT_HERSHEY_SIMPLEX
INK, PALE, RED, AMBER, BLUE, GREEN = (240, 240, 240), (150, 150, 150), (80, 80, 255), (60, 180, 255), (255, 170, 90), (120, 220, 120)
MARK = {"high": INK, "mid": AMBER, "low": RED}


def text(im, s, x, y, c=INK, k=0.46, w=1):
    cv2.putText(im, s, (int(x), int(y)), F, k, c, w, cv2.LINE_AA)


def grab(path: Path, want, start: float, long_side: int):
    """Chosen frames as pictures {frame number: picture}; numbers count from the start of the analysed range."""
    want = set(int(i) for i in want)
    out, n = {}, -1
    if not want:
        return out
    rd = Reader(path)
    for _, t, f in rd:
        if t < start - 1e-6:
            continue
        n += 1
        if n in want:
            out[n] = rd.picture(f, long_side)
        if n >= max(want):
            break
    return out


def save(p: Path, im, q=88):
    ok, b = cv2.imencode(p.suffix, im, [cv2.IMWRITE_JPEG_QUALITY, q] if p.suffix == ".jpg" else [])
    p.write_bytes(b.tobytes())  # not cv2.imwrite: it fails on Japanese folder names under Windows


def _ruler(im):
    """Marks every 10 % at the left edge, longer at 50 %: positions of captions can be read off."""
    h = im.shape[0]
    for k in range(1, 10):
        y = round(h * k / 10)
        cv2.line(im, (0, y), (9 if k == 5 else 5, y), (0, 0, 0), 3)
        cv2.line(im, (0, y), (8 if k == 5 else 4, y), (255, 255, 255), 1)


def sheets(folder: Path, name: str, groups, pics, tile, ruler=True):
    """groups = [(heading, colour, [(frame number, caption)…])…] laid out as running rows; returns the file names."""
    w, h = tile
    gap, head, foot = 4, 20, 16
    row = head + h + foot + 6
    per_page = max(1, (WIDE - 10) // row)
    cap = max(1, WIDE // (w + gap))
    files, page, x, y = [], None, 0, 0

    def new():
        return np.full((per_page * row + 6, WIDE, 3), 24, np.uint8)

    def flush(im, used):
        f = folder / f"{name}_{len(files) + 1:02d}.jpg"
        save(f, im[: used * row + 6])
        files.append(f.name)

    page = new()
    for title, colour, items in groups:
        if x and x + len(items) > cap:
            x, y = 0, y + 1
        first = True
        for i, c in items:
            if x >= cap:
                x, y = 0, y + 1
            if y >= per_page:
                flush(page, per_page)
                page, y = new(), 0
            px, py = x * (w + gap) + 2, y * row + 4
            cv2.rectangle(page, (px, py + head - 4), (px + w + (gap if (i, c) != items[-1] else 0), py + head - 2), colour, -1)
            if first:
                text(page, title, px, py + 12, colour)
                first = False
            im = pics.get(i)
            if im is not None:
                im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
                if ruler:
                    _ruler(im)
                page[py + head : py + head + h, px : px + w] = im
            text(page, c, px, py + head + h + 12, PALE, 0.38)
            x += 1
        if x >= cap:
            x, y = 0, y + 1
            if y >= per_page:
                flush(page, per_page)
                page, y = new(), 0
    if x or y:
        flush(page, y + (1 if x else 0))
    return files


def tile_size(size):
    """Small picture for the sheets: about 45 000 dots, whatever the shape of the video."""
    w, h = size
    k = np.sqrt(45000 / (w * h))
    return max(60, round(w * k)), max(60, round(h * k))


def timeline(folder: Path, D, shots, cuts, effects, snd):
    """Shots, camera, light, colour, loudness, voice, hits and spectrum over one time axis; up to 60 s per picture."""
    dur = float(D["t"][-1] - D["t"][0] + D["frame"])
    part = 60.0 if dur > 75 else dur
    n = int(np.ceil(dur / part - 1e-6))
    if n > 12:
        n, part = 12, dur / 12
    files = []
    L0, W = 74, 1460
    rows = [("shots", 46), ("camera", 90), ("light", 60), ("colour", 34), ("loudness", 100), ("hits", 34), ("spectrum", 120)]
    H = 40 + sum(h + 12 for _, h in rows)
    base = float(D["t"][0])
    for k in range(n):
        a, b = k * part, min(dur, (k + 1) * part)
        X = lambda t: L0 + (np.asarray(t) - a) / part * W
        im = np.full((H, L0 + W + 16, 3), 24, np.uint8)
        big = 1 if part <= 20 else 5
        for s in range(int(np.ceil(a)), int(b) + 1):
            x = int(X(s))
            cv2.line(im, (x, 26), (x, H - 6), (58, 58, 58) if s % big == 0 else (36, 36, 36), 1)
            if s % big == 0:
                text(im, f"{s}s", x + 2, 20, PALE, 0.42)
        y = 34
        pos = {}
        for name, h in rows:
            pos[name] = (y, h)
            text(im, name, 4, y + 14, PALE, 0.42)
            y += h + 12
        y, h = pos["shots"]
        for s in shots:
            if s["b"] < a or s["a"] > b:
                continue
            x0, x1 = int(X(max(a, s["a"]))), int(X(min(b, s["b"])))
            cv2.rectangle(im, (x0, y), (x1, y + h), (92, 70, 48) if s["n"] % 2 else (70, 52, 36), -1)
            if x1 - x0 > 22:
                text(im, str(s["n"]), x0 + 3, y + 28, INK, 0.44)
        for c in cuts:
            if a <= c["t"] - base <= b:
                x = int(X(c["t"] - base))
                cv2.line(im, (x, y - 4), (x, y + h + 4), MARK[c["conf"]], 2)
        for c in effects:
            if a <= c["t"] - base <= b:
                x = int(X(c["t"] - base))
                cv2.drawMarker(im, (x, y + h - 6), (0, 230, 255), cv2.MARKER_TRIANGLE_UP, 10, 2)

        def curve(t, v, row, lo, hi, col, w=1):
            y, h = pos[row]
            ok = np.isfinite(v) & (t >= a) & (t <= b)
            if ok.sum() < 2:
                return
            q = np.stack([X(t[ok]), y + h - np.clip((v[ok] - lo) / (hi - lo), 0, 1) * h], 1).astype(np.int32)
            cv2.polylines(im, [q], False, col, w, cv2.LINE_AA)

        M = D["motion"]
        y, h = pos["camera"]
        cv2.line(im, (L0, y + h // 2), (L0 + W, y + h // 2), (70, 70, 70), 1)
        if len(M):
            t = (D["t"][M[:, 0].astype(int)] + D["t"][M[:, 1].astype(int)]) / 2 - base
            dt = np.maximum(D["t"][M[:, 1].astype(int)] - D["t"][M[:, 0].astype(int)], 1e-3)
            for v, col in ((-M[:, 2] / dt, BLUE), (M[:, 3] / dt, GREEN), (np.log(np.where(M[:, 4] > 0, M[:, 4], np.nan)) / dt * 100, AMBER)):
                curve(t, v, "camera", -60, 60, col)
            text(im, "right", L0 + 4, y + 12, BLUE, 0.38), text(im, "up", L0 + 44, y + 12, GREEN, 0.38), text(im, "closer", L0 + 70, y + 12, AMBER, 0.38), text(im, "+-60%/s", 4, y + 32, PALE, 0.36)
        t = D["t"] - base
        curve(t, D["diff"], "light", 0, 20, BLUE)
        curve(t, D["luma"], "light", 0, 100, INK)
        text(im, "white: bright", 4, pos["light"][0] + 32, PALE, 0.33), text(im, "blue: change", 4, pos["light"][0] + 46, BLUE, 0.33)
        y, h = pos["colour"]  # every moment squeezed into one column: a change of tone shows at once
        i, j = np.searchsorted(t, (a, b))
        if j - i > 1:
            strip = cv2.resize(D["thumbs"][i:j].mean(2).transpose(1, 0, 2).astype(np.uint8), (max(2, int(X(b)) - L0), h), interpolation=cv2.INTER_AREA)
            im[y : y + h, L0 : L0 + strip.shape[1]] = strip
        if snd:
            y, h = pos["loudness"]
            for u, v in snd["voice_seg"] or []:
                if v > a and u < b:
                    cv2.rectangle(im, (int(X(max(a, u))), y), (int(X(min(b, v))), y + h), (66, 60, 30), -1)
            m = snd["curve"]
            curve(np.arange(len(m)) * 0.1 + 0.05, m, "loudness", -50, 0, INK, 2)
            for g in (-14, -30):
                yy = int(y + h - (g + 50) / 50 * h)
                cv2.line(im, (L0, yy), (L0 + W, yy), (70, 70, 70), 1)
                text(im, str(g), 44, yy + 4, PALE, 0.36)
            if snd["voice_seg"]:
                text(im, "band: voice", 4, y + h - 6, PALE, 0.36)
            y, h = pos["hits"]
            for u, v in zip(snd["hit_t"], snd["hit_s"]):
                if a <= u <= b:
                    x = int(X(u))
                    cv2.line(im, (x, y + h), (x, int(y + h - v * h)), INK if v > 0.5 else PALE, 1)
            y, h = pos["spectrum"]
            B = snd["bands"][int(a * 100) : int(b * 100)]
            if len(B) > 4:
                G = 10 * np.log10(B + 1e-9)
                top = np.percentile(10 * np.log10(snd["bands"] + 1e-9), 99.5)
                G = np.clip((G - top + 60) / 60 * 255, 0, 255).astype(np.uint8).T[::-1]
                w = max(2, int(X(a + len(B) / 100)) - L0)
                im[y : y + h, L0 : L0 + w] = cv2.applyColorMap(cv2.resize(G, (w, h), interpolation=cv2.INTER_AREA), cv2.COLORMAP_MAGMA)
        f = folder / (f"timeline_{k + 1:02d}.png" if n > 1 else "timeline.png")
        save(f, im)
        files.append(f.name)
    return files
