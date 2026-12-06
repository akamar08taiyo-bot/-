#!/usr/bin/env python3
"""Excelの各セルで、文字が枠（セル）からはみ出していないかを測る。

・横：文字の幅（BIZ UDPゴシックの字幅。画面と同じくピクセル単位に丸める）と、セルの内側の幅を比べる
・縦：行数 × 1行の高さ と、行の高さを比べる（折り返し・縦書きも計算する）
・「縮小して全体を表示」のセルは、何ptまで小さくなるかを出す
Excelの列幅（標準の文字幅7px・画面100%）で計算する。100%のときがいちばん厳しい。
使い方: python3 audit_overflow.py 計算済みのブック.xlsx
"""
import sys

from fontTools.ttLib import TTFont
from openpyxl import load_workbook
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.utils import get_column_letter

FONT = {b: TTFont(f"/root/.local/share/fonts/BIZUDPGothic_{n}.ttf") for b, n in ((False, "400Regular"), (True, "700Bold"))}
CMAP = {b: f.getBestCmap() for b, f in FONT.items()}
UPM = 2048
PAD, INDENT = 4, 9          # セルの左右の余白（計4px）、インデント1つ分（px）
STACK_SPARE = 6             # 縦書きの上下に、最低これだけ余裕があること（px）


def ppem(size):
    return round(size * 96 / 72)


MODE = "safe"      # "exact"：実際のExcelの表示に合う測り方（利用者様のExcel画面で照合済み）／"safe"：余裕を見た測り方


def text_w(text, size, bold):
    """画面での文字の幅（px）。exact は字幅そのまま、safe は1文字ずつピクセルに切り上げる（広めの見積もり）。"""
    p, hm, cm = ppem(size), FONT[bold]["hmtx"], CMAP[bold]
    total = 0
    for ch in text:
        g = cm.get(ord(ch))
        adv = hm[g][0] if g else UPM
        total += adv * size * 96 / 72 / UPM if MODE == "exact" else -(-adv * p // UPM)
    return total


def line_h(size):
    """Excelでの行の送り幅（px）。実際のExcelの画面で測った値に合わせる：10.5pt（14px）の文字で1行 約17.3px。
    文字の大きさに比例する場合（1.24倍）と、一定の幅が足される場合（+3.5px）の、大きいほうを使う。
    折り返した行だけでなく、縦書き（1文字ずつ下へ並ぶ）の1文字ぶんも、この幅で並ぶものとして計算する。"""
    em = size * 96 / 72
    return max(em * 1.24, em + 3.5)


def ink_h(size):
    return size * 96 / 72                    # 1行だけのときに、文字そのものが入るのに必要な高さ（px）


def col_px(ws, col):
    d = ws.column_dimensions.get(get_column_letter(col))
    if d is not None and d.hidden:
        return 0
    w = d.width if d is not None and d.width else 8.43
    return int(((256 * w + int(128 / 7)) / 256) * 7)


def row_px(ws, row):
    h = ws.row_dimensions[row].height
    return (h if h else 15) * 96 / 72


def segments(cell):
    """[(文字列, 大きさ, 太字)]"""
    v = cell.value
    size, bold = cell.font.sz or 11, bool(cell.font.b)
    if isinstance(v, CellRichText):
        out = []
        for part in v:
            if isinstance(part, TextBlock):
                out.append((part.text, part.font.sz or size, bool(part.font.b) if part.font.b is not None else bold))
            else:
                out.append((str(part), size, bold))
        return out
    return [(str(v), size, bold)]


def split_lines(segs):
    """改行で区切って、行ごとの [(文字列, 大きさ, 太字)] にする。"""
    lines, cur = [], []
    for text, size, bold in segs:
        parts = text.split("\n")
        for i, part in enumerate(parts):
            if i:
                lines.append(cur)
                cur = []
            if part:
                cur.append((part, size, bold))
    lines.append(cur)
    return lines


def wrap_count(line, avail):
    """折り返したときの行数（1文字ずつ詰めていく）。"""
    n, cur = 1, 0
    for text, size, bold in line:
        for ch in text:
            w = text_w(ch, size, bold)
            if cur + w > avail and cur > 0:
                n, cur = n + 1, 0
            cur += w
    return n


def audit(path):
    wb = load_workbook(path, data_only=True, rich_text=True)
    results = []
    for ws in wb.worksheets:
        merged = {}
        for rng in ws.merged_cells.ranges:
            merged[(rng.min_row, rng.min_col)] = rng
        covered = {(r, c) for rng in ws.merged_cells.ranges for r in range(rng.min_row, rng.max_row + 1)
                   for c in range(rng.min_col, rng.max_col + 1)} - set(merged)
        for row in ws.iter_rows():
            for cell in row:
                if cell.value in (None, "") or (cell.row, cell.column) in covered:
                    continue
                if ws.column_dimensions[get_column_letter(cell.column)].hidden:
                    continue
                rng = merged.get((cell.row, cell.column))
                c1, c2 = (rng.min_col, rng.max_col) if rng else (cell.column, cell.column)
                r1, r2 = (rng.min_row, rng.max_row) if rng else (cell.row, cell.row)
                al = cell.alignment
                width = sum(col_px(ws, c) for c in range(c1, c2 + 1))
                height = sum(row_px(ws, r) for r in range(r1, r2 + 1))
                avail = width - PAD - INDENT * int(al.indent or 0)
                segs = segments(cell)
                text = "".join(t for t, _, _ in segs)
                size = max(s for _, s, _ in segs)
                item = dict(sheet=ws.title, cell=cell.coordinate, text=text.replace("\n", "⏎"), size=size,
                            avail=avail, height=height, wrap=bool(al.wrap_text), shrink=bool(al.shrink_to_fit), problems=[])
                if al.text_rotation == 255:                      # 縦書き（1文字ずつ下へ）
                    need_h = len(text) * line_h(size)
                    item.update(need_w=ppem(size), need_h=need_h, lines=len(text))
                    if need_h > height:
                        item["problems"].append(f"縦書きが高さを超える（必要{need_h:.0f}px > 高さ{height:.0f}px）")
                    elif need_h + STACK_SPARE > height:
                        item["problems"].append(f"縦書きの上下の余裕が少ない（必要{need_h:.0f}px／高さ{height:.0f}px）")
                    if ppem(size) > width - PAD:
                        item["problems"].append("縦書きが幅を超える")
                else:
                    lines = split_lines(segs)
                    widths = [sum(text_w(t, s, b) for t, s, b in line) for line in lines]
                    if al.wrap_text:
                        n = sum(wrap_count(line, avail) for line in lines)
                        extra = n - len(lines)
                        need_h = n * line_h(size) if n > 1 else ink_h(size)
                        item.update(need_w=max(widths), need_h=need_h, lines=n, extra_wrap=extra)
                        if need_h > height:
                            item["problems"].append(f"行数が高さを超える（{n}行で必要{need_h:.0f}px > 高さ{height:.0f}px）")
                        # 設定シートの下の説明（改行のない長い文）は折り返すのが普通なので、問題にしない
                        paragraph = len(lines) == 1 and ws.title == "設定"
                        if extra and not paragraph:
                            item["problems"].append(f"決めた位置より手前で折り返す（+{extra}行）")
                    else:
                        w = sum(widths) if len(lines) > 1 else widths[0]   # 折り返しなしのセルでは改行は効かない
                        item.update(need_w=w, need_h=ink_h(size), lines=1)
                        if w > avail:
                            if al.shrink_to_fit:
                                item["shrunk_to"] = round(size * avail / w, 1)
                            else:
                                item["problems"].append(f"横にはみ出す（文字{w:.0f}px > 枠{avail:.0f}px）")
                        if ink_h(size) > height:
                            item["problems"].append(f"文字が行の高さを超える（{ink_h(size):.0f}px > {height:.0f}px）")
                item["spare_w"] = avail - item["need_w"]
                item["spare_h"] = height - item["need_h"]
                results.append(item)
    return results


def summary(path):
    """シートごとの (文字のあるセルの数, 問題のあるセル) を返す。"""
    out = {}
    for r in audit(path):
        cells, bad = out.setdefault(r["sheet"], [0, []])
        out[r["sheet"]][0] += 1
        if r["problems"]:
            bad.append(r)
    return out


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] in ("--exact", "--safe"):
        MODE = args.pop(0)[2:]
    print(f"（測り方：{MODE}）")
    for path in args:
        res = audit(path)
        bad = [r for r in res if r["problems"]]
        shrunk = [r for r in res if r.get("shrunk_to")]
        print(f"\n===== {path.split('/')[-1]}：文字のあるセル {len(res)}個、問題 {len(bad)}個、縮小表示 {len(shrunk)}個")
        for r in bad:
            print(f"  ✗ [{r['sheet']}] {r['cell']} {r['size']}pt「{r['text'][:34]}」 → {'／'.join(r['problems'])}")
        for r in shrunk:
            print(f"  ↓ [{r['sheet']}] {r['cell']}「{r['text'][:34]}」 {r['size']}pt → {r['shrunk_to']}pt に縮小")
        tight = sorted((r for r in res if not r["problems"] and not r["wrap"] and not r.get("shrunk_to") and r["sheet"] not in ("設定",)),
                       key=lambda r: r["spare_w"] / max(1, r["avail"]))[:8]
        print("  -- 横の余裕が少ないセル（問題なし）:")
        for r in tight:
            print(f"     [{r['sheet']}] {r['cell']} {r['size']}pt 余り{r['spare_w']:.0f}px/{r['avail']:.0f}px「{r['text'][:30]}」")
        tight = sorted((r for r in res if not r["problems"]), key=lambda r: r["spare_h"])[:8]
        print("  -- 縦の余裕が少ないセル（問題なし）:")
        for r in tight:
            print(f"     [{r['sheet']}] {r['cell']} {r['size']}pt {r['lines']}行 余り{r['spare_h']:.1f}px/{r['height']:.0f}px「{r['text'][:30]}」")
