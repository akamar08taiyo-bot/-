#!/usr/bin/env python3
"""Turns an analysis into the draft of a production brief: numbers filled in, creative fields left open.

Run it through the launcher:  python3 scripts/va.py brief work/input --theme "…" --seconds 45
Needs only the Python standard library."""
from __future__ import annotations

import argparse
import copy
import os
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from valib import notes, report  # noqa: E402
from valib.common import die, guard, log, r, read_json, write_json  # noqa: E402

TEMPLATE = Path(__file__).resolve().parents[1] / "assets" / "brief.template.json"
SIZES = {"9:16": (1080, 1920), "16:9": (1920, 1080), "1:1": (1080, 1080), "4:5": (1080, 1350), "4:3": (1440, 1080), "3:4": (1080, 1440)}
GAP = "［記入］"
MOVES = {"static": "固定", "pan_right": "左右のパン", "pan_left": "左右のパン", "tilt_up": "上下のティルト", "tilt_down": "上下のティルト", "zoom_in": "寄る", "zoom_out": "引く", "roll_cw": "回転", "roll_ccw": "回転", "shake": "手持ち風の揺れ", "follow": "被写体を追う"}


def facts(A, N):
    """What is known about the reference, each line with its label."""
    v, y, s, o = A["video"], A["rhythm"], A["sound"], N["overall"]
    F = []
    add = lambda what, value, basis: F.append(dict(what=what, value=value, basis=basis))
    add("長さと形", f"{v['seconds']} 秒、{v['width']}×{v['height']}（{v['aspect']}）、1秒 {v['fps']} コマ", "measured")
    add("カットの数と長さ", f"{y['shots']} カット、平均 {y['mean']} 秒、中央 {y['median']} 秒、最短 {y['shortest']} 秒、最長 {y['longest']} 秒", "measured")
    if None not in y["per_quarter"]:
        add("テンポの流れ（4等分した平均）", " → ".join(f"{x} 秒" for x in y["per_quarter"]), "measured")
        if y["shots"] > 3:
            add("テンポの変化", report.tempo_words(y["per_quarter"]), "estimated")
    q = A["opening"]
    add("冒頭", f"最初の切り替わりは {q['first_cut']} 秒、3秒間に {q['cuts_0_3']} 回" if q["first_cut"] is not None else "切り替わりなし", "measured")
    fixed = {x["n"]: x["camera"] for x in N["shots"] if str(x.get("camera") or "").strip()}
    sure = [x for x in A["shots"] if x["camera"]["conf"] != "low" and x["n"] not in fixed]
    n = Counter(k for x in sure for k in dict.fromkeys(MOVES[q["codes"][0]] for q in x["camera"]["parts"] if q["codes"][0] in MOVES))
    if n:
        add("カメラの動き", f"判定できた {len(sure)} カットのうち " + "、".join(f"{k} {c}" for k, c in n.most_common(5)) + "（途中で変わるカットは両方に数える）" + ("。目視で訂正: " + "、".join(f"S{k:02d} {v}" for k, v in list(fixed.items())[:6]) if fixed else ""), "estimated")
    if s.get("present") and not s.get("silent"):
        add("音量", f"全体 {s['lufs']} LUFS、最大ピーク {s['true_peak']} dBTP", "measured")
        if s.get("voice"):
            add("声らしい音の割合", f"約 {round(s['voice']['share'] * 100)} %", "estimated")
        if s["silences"] or s["drops"]:
            add("音を引く場所", "、".join([f"{a}〜{b} 秒はほとんど聞こえない" for a, b in s["silences"][:4]] + [f"{d['t']} 秒で {report.drop(d)}" for d in s["drops"][:4]]), "measured")
        t = s.get("tempo") or {}
        add("曲の速さ", f"約 {t['bpm']} BPM（半分・2倍の可能性あり）" if t.get("bpm") else "はっきりした拍が見つからない", "estimated" if t.get("bpm") else "unknown")
        if s.get("sync"):
            add("カットと音", f"切り替わりの {round(s['sync']['share'] * 100)} % が強い音と重なる（偶然なら {round(s['sync']['chance'] * 100)} %）。{s['sync']['label']}", "estimated")
    else:
        add("音", "入っていない" if not s.get("present") else "無音", "measured")
    add("主な色", "、".join(f"{c['hex']}（{round(c['share'] * 100)}%）" for c in A["colours"][:4]), "measured")
    add("最初と最後の絵", f"似ている度合い {A['loop']['likeness']}。{A['loop']['label']}", "estimated")
    if parts(N):
        add("構成", " → ".join(f"{x.get('name')}（{x['a']:g}〜{x['b']:g} 秒）" for x in parts(N)), "estimated")
    for k, name in (("promise", "冒頭の約束"), ("hook", "目を止める工夫"), ("information", "情報の出し方"), ("captions", "文字の見せ方"), ("ending", "終わり方")):
        if str(o.get(k) or "").strip():
            add(name, o[k], "estimated")
    return F


def rhythm(T, per_quarter, mean, n=None):
    """Lengths for the new shots: the pace of the reference quarter by quarter, never its exact cut pattern."""
    m = [x or mean for x in per_quarter]
    c = [max(1, round(T / 4 / x)) for x in m]
    if n:
        k = n / sum(c)
        c = [max(1, round(x * k)) for x in c]
        while sum(c) != n and (sum(c) < n or max(c) > 1):
            i = max(range(4), key=lambda i: c[i])
            c[i] += 1 if sum(c) < n else -1
    edge = [0.0]
    for k in range(4):
        edge += [T / 4 * (k + (i + 1) / c[k]) for i in range(c[k])]
    edge = [round(x, 1) for x in edge[:-1]] + [T]
    return [(a, b) for a, b in zip(edge, edge[1:]) if b > a]


def around(A, a, b):
    """Numbers of the reference between two moments."""
    S = [s for s in A["shots"] if a <= (s["a"] + s["b"]) / 2 < b]
    if not S:
        return "この範囲で始まって終わるカットはない"
    out = f"{len(S)} カット、平均 {r(sum(s['len'] for s in S) / len(S))} 秒"
    v = [(s["sound"]["voice"], s["len"]) for s in S if (s.get("sound") or {}).get("voice") is not None]
    if v:
        out += f"、声 約{round(sum(x * w for x, w in v) / max(1e-6, sum(w for _, w in v)) * 100)}%"
    return out


def parts(N):
    """The sections somebody noted for the reference."""
    return [x for x in N["overall"].get("structure") or [] if isinstance(x, dict) and isinstance(x.get("a"), (int, float)) and isinstance(x.get("b"), (int, float))]


def structure(A, N, T):
    """A plain skeleton for the new film.  The reference's own order is only quoted beside it, so that nobody copies it by accident."""
    T0 = A["video"]["seconds"]
    cut = [0.0] + [round(x, 1) for x in (min(3.0, T * 0.12), T * 0.25, T * 0.72, T * 0.92)] + [T]
    out = []
    for a, b, n in zip(cut, cut[1:], ("つかみ", "問いと状況", "展開", "山場・答え", "まとめと次の行動")):
        if b > a:
            u, w = a / T * T0, b / T * T0
            old = "・".join(str(x.get("name")) for x in parts(N) if min(w, x["b"]) - max(u, x["a"]) > 0.3 * min(w - u, x["b"] - x["a"]))
            out.append(dict(a=a, b=b, name=n, job=GAP + "この部分で起こしたいこと", reference=f"参考の {r(u, 1)}〜{r(w, 1)} 秒" + (f"「{old}」" if old else "") + ": " + around(A, u, w)))
    return out


def main():
    ap = argparse.ArgumentParser(prog="va.py brief", description="分析結果から、制作指示書の下書き（brief.json）を作ります。数字は自動で入り、考える所は［記入］になります。", formatter_class=argparse.RawDescriptionHelpFormatter,
                                 epilog="例:\n  va.py brief work/参考 --theme \"梅干しの作り方\" --seconds 45\n  va.py brief work/参考 --aspect 16:9 --seconds 180 -o 指示書/brief.json")
    ap.add_argument("folder", type=Path, help="analyze の書き出し先")
    ap.add_argument("--theme", help="新しい動画の題材")
    ap.add_argument("--seconds", type=float, help="新しい動画の長さ（既定: 参考と同じ）")
    ap.add_argument("--aspect", help="9:16 / 16:9 / 1:1 / 4:5 など（既定: 参考と同じ）")
    ap.add_argument("--fps", type=float, help="1秒のコマ数（既定: 参考と同じ）")
    ap.add_argument("--language", default="ja")
    ap.add_argument("--shots", type=int, help="カット数（既定: 参考と同じテンポになる数）")
    ap.add_argument("-o", "--out", type=Path, help="既定: 分析フォルダの brief.json")
    ap.add_argument("--skip-notes", action="store_true", help="目視メモが空でも作る（演出の根拠は弱くなる）")
    ap.add_argument("--force", action="store_true", help="今ある brief.json を作り直す")
    a = ap.parse_args()
    A = read_json(a.folder / "analysis.json")
    N = notes.load(a.folder / "notes.json") or notes.merge(None, A)
    if not any(str(s.get("shows") or "").strip() for s in N["shots"]) and not a.skip_notes:
        die("notes.json の shots[].shows がまだ空です。sheets/ の画像を見てメモを書いてから実行してください（画像なしで進めるなら --skip-notes）。")
    out = a.out or a.folder / "brief.json"
    if out.exists() and not a.force:
        die(f"{out} はもうあります。作り直してよければ --force、別に作るなら -o を付けてください。")
    v = A["video"]
    T = round(a.seconds or v["seconds"], 1)
    if not 1 <= T <= 7200:
        die("--seconds は 1〜7200 にしてください。")
    asp = a.aspect or v["aspect"]
    w, h = SIZES.get(asp, (v["width"], v["height"]) if asp == v["aspect"] else (0, 0))
    if not w:
        die(f"--aspect {asp} は知らない形です。{' / '.join(SIZES)} から選んでください。")
    B = copy.deepcopy(read_json(TEMPLATE))
    if a.theme:
        B["theme"] = a.theme
    B["format"] = dict(seconds=T, aspect=asp, width=w, height=h, fps=a.fps or min((24, 25, 30, 50, 60), key=lambda f: abs(f - v["fps"])), language=a.language)
    B["reference"] = dict(file=A["source"]["file"], id=A["source"]["id"], seconds=v["seconds"], analysis=Path(os.path.relpath((a.folder / "analysis.json").resolve(), out.resolve().parent)).as_posix(), facts=facts(A, N))
    B["structure"] = structure(A, N, T)
    L = rhythm(T, A["rhythm"]["per_quarter"], A["rhythm"]["mean"], a.shots)
    if len(L) > 80 and not a.shots:
        log(f"参考と同じテンポだと {len(L)} カットになるため、80 に減らしました（--shots で変えられます）。")
        L = rhythm(T, A["rhythm"]["per_quarter"], A["rhythm"]["mean"], 80)
    B["shots"] = [dict(n=i + 1, a=x, b=y, picture=GAP, camera=GAP, text=GAP, voice=GAP, sound=GAP, join="カット", material=GAP) for i, (x, y) in enumerate(L)]
    s = A["sound"]
    B["sound"]["loudness"] = f"全体 -14 LUFS 前後、最大ピーク -1 dBTP 以下" + (f"（参考は {s['lufs']} LUFS、{s['true_peak']} dBTP）" if s.get("lufs") is not None else "")
    B["design"]["safe"] = "縦長: 下から約20%と右端約12%には、アプリのボタンや説明が重なるので大事な文字を置かない" if h > w else "上下左右の端から5%には大事な文字を置かない"
    B["checks"] = [
        f"長さは {T} 秒、大きさは {w}×{h}、1秒 {B['format']['fps']:g} コマになっているか",
        "最初の3秒を音なしで見ても、何の動画か分かるか",
        "スマホの大きさで、字幕を1回で読み切れるか",
        "音量は全体 -14 LUFS 前後か（`va.py analyze` で測れる）",
        "参考動画の映像・画像・音・言い回しが混ざっていないか",
        "素材ごとの使用条件と、必要なクレジット表記を入れたか",
        "事実・数字・人名を、元の資料で確かめたか",
    ]
    B["unknown"] = ["この作り方で、再生数や見られ方がよくなるか（参考動画のファイルからは分からない）"] + [str(x) for x in N["overall"].get("unknown") or [] if str(x).strip()]
    out.parent.mkdir(parents=True, exist_ok=True)
    write_json(out, B)
    left = sum(str(v).count(GAP) for k, v in B.items() if k != "guide")
    print(f"書き出し先: {out}")
    print(f"{T} 秒・{len(B['shots'])} カット（平均 {r(T / len(B['shots']))} 秒、参考は {A['rhythm']['mean']} 秒）・［記入］ 約 {left} か所")
    if notes.missing(N):
        print(f"注意: 目視メモに未記入が {notes.missing(N)} 項目あります。")
    same = [w for w, given in ((f"形 {asp}", a.aspect), (f"1秒 {B['format']['fps']:g} コマ", a.fps)) if not given]
    if same:
        print(f"{'・'.join(same)}は参考動画と同じにしました（変えるなら --aspect 9:16、--fps 30 など）。")
    if len(L) > 1 and L[0][1] > 3 and T <= 90:
        print(f"注意: 参考と同じテンポで割ったので、1カット目が {L[0][1]:g} 秒あります。短い動画なら、最初の3秒の中で絵を変えるか、--shots で数を増やすことを考えてください。")
    print("次: 台本を先に書き、［記入］を全部埋めて `va.py check " + str(out) + "`")


if __name__ == "__main__":
    guard(main)
