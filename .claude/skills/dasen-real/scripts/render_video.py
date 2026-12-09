#!/usr/bin/env python3
"""映像制作部: Sunoの曲と歌詞タイミングから「最強打線」動画(1920x1080)とサムネイルを作る。

使い方:
  python3 render_video.py --episode episodes/<id>/episode.json \
      --audio song.mp3 --lyrics lyrics.txt [--alignment alignment.json] --out out_dir

- alignment.json は Suno の audio-lyrics-alignment の結果(words 配列)。
  無い場合は歌詞の文字数で曲の長さを按分して切り替えタイミングを推定する。
- 打順カードは各打者の歌い出し(例「四番 ファースト」)で切り替わる。
- 画面下には歌詞を字幕として焼き込む。
"""
import argparse
import json
import os
import re
import subprocess
import tempfile

import utf8io

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1920, 1080
FONT_BLACK = "/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc"
FONT_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
KANSUJI = {"1": "一", "2": "二", "3": "三", "4": "四", "5": "五", "6": "六", "7": "七", "8": "八", "9": "九"}


def font(size, black=True):
    return ImageFont.truetype(FONT_BLACK if black else FONT_BOLD, size, index=0)


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def norm(s):
    return re.sub(r"[\s・、。!！?？「」『』]", "", s)


# ---------------------------------------------------------------- timing
def lyric_lines(lyrics):
    return [l.strip() for l in lyrics.splitlines() if l.strip() and not l.strip().startswith("[")]


def char_timeline(words, lines, duration):
    """歌詞全体を1本の文字列にし、各文字の推定開始時刻を返す。"""
    text = norm("".join(lines))
    times = [None] * len(text)
    if words:
        pos = 0
        for w in words:
            wt = norm(str(w.get("word") or w.get("text") or ""))
            st = w.get("start_s", w.get("start"))
            if not wt or st is None:
                continue
            idx = text.find(wt, pos)
            if idx == -1 or idx - pos > 40:
                continue
            en = w.get("end_s", w.get("end", st))
            for k in range(len(wt)):
                times[idx + k] = st + (en - st) * k / max(1, len(wt))
            pos = idx + len(wt)
    # 埋まっていない文字は前後から線形補間(全く無ければ曲全体で按分)
    known = [(i, t) for i, t in enumerate(times) if t is not None]
    if not known:
        return text, [duration * 0.97 * i / max(1, len(text)) for i in range(len(text))]
    if known[0][0] != 0:
        known.insert(0, (0, 0.0))
    if known[-1][0] != len(text) - 1:
        known.append((len(text) - 1, max(known[-1][1], duration - 1.0)))
    out = [0.0] * len(text)
    for (i0, t0), (i1, t1) in zip(known, known[1:]):
        for i in range(i0, i1 + 1):
            out[i] = t0 + (t1 - t0) * (i - i0) / max(1, i1 - i0)
    return text, out


def find_times(text, times, cues):
    res, pos = [], 0
    for cue in cues:
        c = norm(cue)
        idx = text.find(c, pos)
        if idx == -1:
            res.append(None)
            continue
        res.append(times[idx])
        pos = idx + len(c)
    return res


def slot_cue(slot):
    if slot.get("cue_text"):
        return slot["cue_text"]
    lab = slot["label"]
    if lab.endswith("番"):
        return KANSUJI[lab[:-1]] + "番" + slot["pos_full"]
    return slot["cue"]


# ---------------------------------------------------------------- drawing
def background(ep):
    base = hex_rgb(ep["team_color"])
    dark = tuple(int(c * 0.25) for c in base)
    img = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(dark[i] + (base[i] - dark[i]) * t) for i in range(3)))
    stripes = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stripes)
    for x in range(-H, W, 90):
        sd.polygon([(x, H), (x + 40, H), (x + 40 + H, 0), (x + H, 0)], fill=(255, 255, 255, 10))
    img = Image.alpha_composite(img.convert("RGBA"), stripes)
    return img


def text_shadow(d, xy, s, f, fill, shadow=(0, 0, 0), off=5, anchor="la"):
    x, y = xy
    d.text((x + off, y + off), s, font=f, fill=shadow, anchor=anchor)
    d.text((x, y), s, font=f, fill=fill, anchor=anchor)


def fit_font(d, s, max_w, size, black=True):
    while size > 30:
        f = font(size, black)
        if d.textlength(s, font=f) <= max_w:
            return f
        size -= 6
    return font(size, black)


def lineup_board(img, ep, current=None):
    accent = hex_rgb(ep["accent_color"])
    d = ImageDraw.Draw(img)
    x0, y0, x1 = 1330, 60, 1880
    rows = ep["slots"]
    rh = (900 - y0) // len(rows)
    panel = Image.new("RGBA", (x1 - x0 + 30, rh * len(rows) + 30), (0, 0, 0, 120))
    img.alpha_composite(panel, (x0 - 15, y0 - 15))
    f_lab, f_name = font(30, False), font(36)
    for i, s in enumerate(rows):
        y = y0 + i * rh
        on = i == current
        if on:
            d.rectangle([x0 - 15, y, x1 + 15, y + rh - 4], fill=accent + (255,))
        col = (20, 20, 20) if on else (255, 255, 255)
        sub = (20, 20, 20) if on else accent
        d.text((x0, y + rh / 2), s["label"], font=f_lab, fill=sub, anchor="lm")
        if s["pos"]:
            d.text((x0 + 130, y + rh / 2), s["pos"], font=f_lab, fill=col, anchor="mm")
        d.text((x0 + 175, y + rh / 2), s["name"], font=fit_font(d, s["name"], x1 - x0 - 180, 36),
               fill=col, anchor="lm")


def badge(img, ep, text=None):
    text = ep.get("badge", "異論は認める") if text is None else text
    if not text:
        return
    d = ImageDraw.Draw(img)
    f = font(44)
    w = d.textlength(text, font=f)
    d.rounded_rectangle([60, 60, 60 + w + 60, 140], radius=16, fill=(200, 20, 30))
    d.text((90, 100), text, font=f, fill=(255, 255, 255), anchor="lm")
    d.text((60 + w + 90, 100), ep["series_tag"] if "series_tag" in ep else "", font=font(36, False),
           fill=(255, 255, 255), anchor="lm")


def card_slot(ep, i):
    s = ep["slots"][i]
    accent = hex_rgb(ep["accent_color"])
    img = background(ep)
    # 大きな透かし打順(半透明レイヤーを重ねる)
    wm = s.get("watermark", s["label"].replace("番", ""))
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(layer).text((1270, 560), wm, font=font(620), fill=(255, 255, 255, 12), anchor="rm")
    img = Image.alpha_composite(img, layer)
    d = ImageDraw.Draw(img)
    badge(img, ep)
    head = s["label"] + ("  " + s["pos_full"] if s["pos_full"] else "")
    text_shadow(d, (70, 200), head, font(110), accent)
    nf = fit_font(d, s["name"], 1180, 230)
    text_shadow(d, (60, 330), s["name"], nf, (255, 255, 255), off=8)
    fs = font(58, False)
    for k, st in enumerate(s["stats"]):
        y = 640 + k * 88
        d.rectangle([75, y + 14, 95, y + 54], fill=accent)
        text_shadow(d, (120, y), st, fs, (255, 255, 255), off=3)
    lineup_board(img, ep, current=i)
    return img.convert("RGB")


def card_title(ep, outro=False):
    accent = hex_rgb(ep["accent_color"])
    img = background(ep)
    d = ImageDraw.Draw(img)
    badge(img, ep)
    if outro and ep.get("outro"):      # "outro" が無ければ、題の画面に戻る(呼びかけの文は出さない)
        o = (list(ep["outro"]) + ["", ""])[:3]
        text_shadow(d, (70, 260), o[0], fit_font(d, o[0], 1200, 120), (255, 255, 255), off=7)
        text_shadow(d, (70, 440), o[1], fit_font(d, o[1], 1200, 80), accent)
        text_shadow(d, (70, 600), o[2], fit_font(d, o[2], 1200, 80), (255, 255, 255))
    else:
        y = 230
        for line in ep["short_title"].split("\n"):
            f = fit_font(d, line, 1180, 170)
            text_shadow(d, (60, y), line, f, (255, 255, 255), off=8)
            y += 200
        sub = ep.get("title_sub", "1番〜9番+代打・先発・中継ぎ・抑え")
        text_shadow(d, (70, y + 40), sub, fit_font(d, sub, 1200, 56, False), accent, off=3)
    lineup_board(img, ep)
    return img.convert("RGB")


def thumbnail(ep, path):
    accent = hex_rgb(ep["accent_color"])
    img = background(ep).resize((1280, 720))
    d = ImageDraw.Draw(img)
    t = ep["thumbnail"]
    tw = d.textlength(t["top"], font=font(60))
    d.rounded_rectangle([40, 36, 100 + tw, 130], radius=18, fill=(200, 20, 30))
    d.text((70 + tw / 2, 83), t["top"], font=font(60), fill=(255, 255, 255), anchor="mm")
    y = 170
    for i, line in enumerate(t["main"].split("\n")):
        f = fit_font(d, line, 1200, 150)
        fill = (255, 255, 255) if i == 0 else accent
        for dx in (-6, 6):
            for dy in (-6, 6):
                d.text((40 + dx, y + dy), line, font=f, fill=(0, 0, 0))
        d.text((40, y), line, font=f, fill=fill)
        y += 175
    d.text((44, 600), t["sub"], font=fit_font(d, t["sub"], 1200, 56, False), fill=(255, 255, 255),
           stroke_width=4, stroke_fill=(0, 0, 0))
    img.convert("RGB").save(path, quality=92)


# ---------------------------------------------------------------- subtitles
def ass_time(t):
    t = max(0.0, t)
    h, r = divmod(t, 3600)
    m, s = divmod(r, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def write_ass(path, lines, starts, duration):
    head = (
        "[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n"
        "[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, "
        "BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, "
        "Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
        "Style: Lyric,Noto Sans CJK JP Black,62,&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,0,0,0,0,"
        "100,100,0,0,1,5,2,2,60,60,46,1\n\n"
        "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    )
    ev = []
    for k, line in enumerate(lines):
        st = starts[k]
        en = starts[k + 1] if k + 1 < len(lines) else duration
        if st is None or en is None or en <= st:
            continue
        ev.append(f"Dialogue: 0,{ass_time(st)},{ass_time(en)},Lyric,,0,0,0,,{line}")
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(head + "\n".join(ev) + "\n")


# ---------------------------------------------------------------- main
def probe_duration(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                   "-of", "csv=p=0", path])
    return float(out.decode().strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--episode", required=True)
    ap.add_argument("--audio", required=True)
    ap.add_argument("--lyrics", required=True)
    ap.add_argument("--alignment")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    ep = json.load(open(a.episode, encoding="utf-8"))
    lyrics = open(a.lyrics, encoding="utf-8").read()
    words = []
    if a.alignment and os.path.exists(a.alignment):
        words = json.load(open(a.alignment, encoding="utf-8")).get("words", [])
    os.makedirs(a.out, exist_ok=True)
    dur = probe_duration(a.audio)

    lines = lyric_lines(lyrics)
    text, times = char_timeline(words, lines, dur)

    # 区切り: タイトル(0秒) → 各打者 → 締め
    cues = [slot_cue(s) for s in ep["slots"]] + [ep.get("outro_cue", lines[-2])]
    starts = find_times(text, times, cues)
    if "outro_at" in ep:  # 締めカードの時刻を秒で直接指定
        starts[-1] = float(ep["outro_at"])
    seg = [0.0] + starts
    for k in range(1, len(seg)):  # 見つからない区切りは前後から補う
        if seg[k] is None or seg[k] <= seg[k - 1]:
            seg[k] = seg[k - 1] + 3.0
    seg.append(dur)

    line_starts = find_times(text, times, lines)
    write_ass(os.path.join(a.out, "lyrics.ass"), lines, line_starts, dur)

    tmp = tempfile.mkdtemp(dir=a.out)
    cards = [card_title(ep)] + [card_slot(ep, i) for i in range(len(ep["slots"]))] + [card_title(ep, outro=True)]
    concat = []
    for k, c in enumerate(cards):
        p = os.path.join(tmp, f"card{k:02d}.png")
        c.save(p)
        concat.append(f"file {utf8io.ffq(p)}\nduration {seg[k + 1] - seg[k]:.3f}")
    concat.append(f"file {utf8io.ffq(os.path.join(tmp, f'card{len(cards) - 1:02d}.png'))}")
    lst = os.path.join(tmp, "list.txt")
    open(lst, "w", encoding="utf-8", errors="surrogateescape").write("\n".join(concat) + "\n")

    out_mp4 = os.path.join(a.out, "video.mp4")
    subprocess.check_call([
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "concat", "-safe", "0", "-i", lst, "-i", a.audio,
        "-vf", f"fps=30,format=yuv420p,ass={os.path.join(a.out, 'lyrics.ass')}",
        "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out_mp4])
    thumbnail(ep, os.path.join(a.out, "thumbnail.jpg"))
    cards[4].save(os.path.join(a.out, "preview_card.png"))
    json.dump({"segments": seg, "cues": cues}, open(os.path.join(a.out, "timing.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print(out_mp4)


if __name__ == "__main__":
    import utf8io
    utf8io.setup()
    main()
