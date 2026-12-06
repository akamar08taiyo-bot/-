#!/usr/bin/env python3
"""介護保険の流れ（両面印刷用）のExcelを作成する。1つのファイルに、両面の資料を2種類（タブを分けて）入れる。

  タブ「特福事前申請あり」：表＝住宅改修の流れ／裏＝特定福祉用具購入の流れ（申請 → 承認 → お届け）
  タブ「特福事前申請なし」：表＝住宅改修の流れ／裏＝特定福祉用具購入の流れ（購入後に申請）
  表（住宅改修）は、どちらのタブも同じ内容。ほかに「設定」のタブ（2種類で共通）：日数の目安と、営業所・担当者のリスト。
  営業所と担当者は「設定」のタブで選ぶ（担当者は、登録した人の一覧から選ぶ。携帯電話の番号は自動）。

それぞれのタブは、1枚のシートに2ページ分を縦に並べ、間に改ページを入れる（縮小なしの100%で印刷）。
内容は build_all.py（住宅改修・特定福祉用具）と build_jigo.py（購入後に申請）の完成版をそのまま使う。
使い方: python3 build_duplex.py 出力フォルダ
"""
import math
import os
import sys
import zipfile

from openpyxl import Workbook
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
from openpyxl.comments import Comment
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.styles.colors import Color
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.page import PageMargins
from openpyxl.worksheet.pagebreak import Break
from openpyxl.worksheet.properties import PageSetupProperties

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_all as ba  # noqa: E402
import build_jigo as jg  # noqa: E402  （「保険者名」の設定項目もここで追加される）
import offices as of  # noqa: E402  （営業所・担当者リスト：営業所を選ぶと連絡先が自動で入る）

COLS = ba.COL_PX_ASK            # 表・裏とも同じ列幅（お願い欄のない裏面は「内容」をF〜Gにまたがせる）
B, D, E, F, G = 2, 4, 5, 6, 7
PAGE_H = round((29.7 - 2.1) / 2.54 * 72, 1)   # A4縦の印刷できる高さ(pt)
# 左右の余白は小さめ：パソコンの画面の拡大率（125%・150%など）によってExcelの列幅は数%広くなるため、
# 印刷できる幅に余裕がないと「横幅に合わせて縮小」が働いて、ページの下に余白が残ってしまう。
# （資料は中央寄せなので、見た目の左右の余白はほとんど変わらない）
# 下の余白は、行の高さの端数の安全分（4pt）を見込んで上より少し小さくし、見た目の上下の余白をそろえる。
MARGINS = dict(left=0.2, right=0.2, top=0.3, bottom=0.25, header=0.15, footer=0.15)
# 「横1ページ × 縦は自動」で印刷する：幅だけページに合わせて縮小し、表と裏の間の改ページはそのまま使われる
# （縦のページ数まで指定すると改ページが無視されるため、縦は自動にする）


# ---- 営業所・担当者（「営業所・担当者リスト」シートから自動で入る。offices.py） ----
STAFF_LIST = of.ALL_STAFF                               # はじめから登録してある担当者（文字が収まるかの確認に使う）
ba.DEFAULTS["branch"] = of.DEFAULT_BRANCH                # はじめに選ばれている営業所（数式セルに先に入れておく表示値に使う）

# 住宅改修：工事が終わるまでの全体の期間（表面のタイトルの下に表示）
ba.SETTING_DEFS["housing_total"] = (
    "住宅改修：工事が終わるまでの期間（目安）", "",
    "表面のタイトルの下に「全体で〇〇かかります」と表示されます。\n"
    "空欄にすると表示しません。例）3週間～1か月前後（▼ から選ぶか、直接入力）")
ba.DEFAULTS["housing_total"] = ""
# 2つ目のタブ（特福事前申請なし）の表面に使う、全体の期間（保険者によって目安が違うため、タブごとに持つ）
ba.SETTING_DEFS["housing_total2"] = ba.SETTING_DEFS["housing_total"]
ba.DEFAULTS["housing_total2"] = ""


# ---- 色の保存形式 ---------------------------------------------------------------
# openpyxl は 6桁の色を「00RRGGBB」（透明度00）で保存する。Excelは透明度を無視するが、iPhoneのプレビューなど
# Excel以外のアプリでは色が透明（白）になることがあるため、Excelと同じ「FFRRGGBB」（不透明）で保存する。
def argb(color):
    return color if len(color) == 8 else "FF" + color


def font(size, bold=False, color=ba.TEXT):
    return Font(name=ba.FONT, size=size, bold=bold, color=argb(color))


def fill(color):
    return PatternFill("solid", start_color=argb(color), end_color=argb(color))


def side(color, style="thin"):
    return Side(style=style, color=argb(color))


ba.font, ba.fill, ba.side = font, fill, side


def add_badge(book, ws, cell, last_col_cell, ref, key, label, size):
    """目安日数の帯。条件付き書式に対応していないアプリでも同じ色に見えるよう、色を直接付けておく。"""
    book.set_formula(ws, cell, ba.badge_formula(ref, label), ba.badge_value(key, label))
    cell.comment = Comment("この行は「設定」シートの日数から自動で作られます。"
                           "日数を変えるときは「設定」シートを編集してください。", "説明資料")
    cell.comment.width, cell.comment.height = 260, 70
    if ba.DEFAULTS[key] != "":
        ba.paint(ws, cell.row, cell.column, cell.row, last_col_cell.column, ba.AMBER_FILL)
        cell.font = font(size, True, ba.RED)
    rng, top = f"{cell.coordinate}:{last_col_cell.coordinate}", f"${cell.column_letter}${cell.row}"
    ws.conditional_formatting.add(rng, FormulaRule(formula=[f"LEN({top})>1"], stopIfTrue=True,
                                                   font=Font(bold=True, color=argb(ba.RED)), fill=fill(ba.AMBER_FILL)))
    ws.conditional_formatting.add(rng, FormulaRule(formula=[f"LEN({top})<=1"], stopIfTrue=True,
                                                   font=Font(bold=False, color=argb(ba.TEAL)), fill=fill(ba.WHITE)))


ba.add_badge = add_badge


# ---- 購入できる用具の枠：緑系の色にして、品目名を太字の色文字にする ----------------------
ITEM_FILL = "EAF6EC"      # 枠の背景（うすい緑）
ITEM_LINE = "6FB283"      # 枠線
ITEM_TEXT = "17673A"      # 見出しと品目名（濃い緑）
PURCHASE_TITLE = "2E7D32"  # 特定福祉用具の面のタイトル帯（緑。住宅改修の面の青緑と見分けやすく）
I = "item"
ITEMS_RICH = [
    [("・", None), ("腰掛便座", I), ("（ポータブルトイレ・補高便座など）　・", None), ("簡易浴槽", I),
     ("　・", None), ("移動用リフトのつり具の部分", I)],
    [("・", None), ("入浴補助用具", I), ("（シャワーチェア・浴槽用手すり・浴槽台・入浴台・すのこ・入浴用介助ベルト）", None)],
    [("・", None), ("自動排泄処理装置の交換可能部品", I), ("　・", None), ("排泄予測支援機器", I),
     ("（尿のたまり具合を知らせる機器）", None)],
    [("・レンタルか購入かを選べる用具：", None), ("固定用スロープ", I), ("、", None), ("歩行器", I),
     ("（歩行車を除く）、\n　", None), ("単点杖", I), ("（松葉づえを除く）、", None), ("多点杖", I)],
    [("※同じ種類の用具は、", None), ("2度購入できません", "red"),
     ("。\n　ただし、破損や身体状況が大きく変わった場合などは、特例で再度購入できることがあります。", None)],
]


# 表面：介護保険の対象となる工事（国が定めている6種類。わかりやすい言葉と具体例で）
WORKS_TITLE = "◆ 介護保険の対象となる工事（住宅改修）"
WORKS = [
    ("手すりの取り付け", "廊下・トイレ・浴室・玄関、玄関から道路までの通路など"),
    ("段差の解消", "敷居を低くする、スロープの設置、浴室の床のかさ上げなど"),
    ("すべりにくい床材への変更", "畳をフローリングに、浴室の床をすべりにくい材料に など"),
    ("引き戸などへの扉の取り替え", "開き戸を引き戸・折れ戸に、ドアノブの変更、戸車の設置など"),
    ("洋式便器などへの取り替え", "和式便器を洋式便器に（便器の向き・位置の変更も対象）"),
    ("上の工事に付帯する工事", "手すりを付ける壁の下地補強、給排水設備の工事など"),
]
# 裏面：介護保険で購入できる用具（特定福祉用具の種目。品目ごとに具体例）
ITEMS_TABLE = [
    ("腰掛便座", "ポータブルトイレ、補高便座、立ち上がりを助ける便座など"),
    ("入浴補助用具", "シャワーチェア（入浴用いす）、浴槽用手すり、浴槽台、\n入浴台（バスボード）、すのこ、入浴用介助ベルト"),
    ("簡易浴槽", "空気式・折りたたみ式などで、工事をせずに使える浴槽"),
    ("移動用リフトのつり具の部分", "体を包んでつり上げるシートなど（リフト本体はレンタル）"),
    ("自動排泄処理装置の部品", "交換できる部品（レシーバー・チューブ・タンクなど）"),
    ("排泄予測支援機器", "尿のたまり具合を測り、トイレのタイミングを知らせる機器"),
    ("レンタル・購入を選べる用具", "固定用スロープ、歩行器（歩行車を除く）、\n単点杖（松葉づえを除く）、多点杖"),
]
SAME_KIND_RICH = [("※同じ種類の用具は、", None), ("2度購入できません", "red"),
                  ("。\n　ただし、破損や身体状況が大きく変わった場合などは、特例で再度購入できることがあります。", None)]
ROW_LINE = "CBE5D0"       # 表の行の間の細い線（うすい緑）


def add_border(ws, r, c, **sides):
    b = ws.cell(r, c).border
    kw = dict(left=b.left, right=b.right, top=b.top, bottom=b.bottom)
    kw.update(sides)
    ws.cell(r, c).border = Border(**kw)


def rich_segments(segs, size):
    """[(文字列, 種類)] から一部だけ色を変えたセル値を作る。種類：None＝ふつう、item＝品目名、red＝赤字。"""
    color = {None: ba.TEXT, I: ITEM_TEXT, "red": ba.RED}
    return CellRichText([TextBlock(InlineFont(rFont=ba.FONT, sz=size, b=True if kind else None,
                                              color=Color(rgb="FF" + color[kind])), text) for text, kind in segs])


def with_items(spec):
    return dict(spec, items=(ba.ITEMS_TITLE, ITEMS_RICH))


def flow_part(book, ws, spec, refs, top):
    """ba.build_flow と同じ1ページ分を、top 行（タイトル帯）から書く。最後の行番号と手順の行を返す。"""
    sz = spec["sizes"]
    has_ask = spec.get("ask", True)
    desc_end = F if has_ask else G
    desc_w = COLS["F"] + (0 if has_ask else COLS["G"])
    full_w = sum(COLS[k] for k in "BCDEFG") - ba.INDENT_PX

    r = top
    c = ba.merge(ws, r, B, r, G)
    c.value = spec["title"]
    c.font = ba.font(sz["title"], True, ba.WHITE)
    c.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ba.paint(ws, r, B, r, G, spec.get("title_color", ba.TEAL))
    ws.row_dimensions[r].height = spec.get("title_h", 40)
    assert ba.count_lines(spec["title"], sz["title"], True, full_w) == 1, "タイトルが1行に収まりません"
    step_pad = sz.get("step_pad", 9)     # 手順の行の上下の余白
    line_pad = sz.get("line_pad", 6)     # 枠の中の1行の上下の余白

    if spec.get("top_band"):   # 住宅改修：工事が終わるまでの全体の期間（設定シートの値から作る）
        key, before, after = spec["top_band"]
        r += 1
        c = ba.merge(ws, r, B, r, G)
        v = ba.DEFAULTS[key]
        book.set_formula(ws, c, f'=IF({refs[key]}="","","{before}"&{refs[key]}&"{after}")',
                         f"{before}{v}{after}" if v else "")
        c.font = ba.font(13, True, ba.RED)
        c.alignment = Alignment(horizontal="center", vertical="center")
        if v:
            ba.paint(ws, r, B, r, G, ba.AMBER_FILL)
        rng, first = f"B{r}:G{r}", f"$B${r}"
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f"LEN({first})>0"], stopIfTrue=True,
                                                       font=Font(bold=True, color=argb(ba.RED)), fill=fill(ba.AMBER_FILL)))
        ws.conditional_formatting.add(rng, FormulaRule(formula=[f"LEN({first})=0"], stopIfTrue=True, fill=fill(ba.WHITE)))
        c.comment = Comment("この行は「設定」シートの「工事が終わるまでの期間」から自動で作られます。", "説明資料")
        c.comment.width, c.comment.height = 240, 60
        ws.row_dimensions[r].height = sz.get("band_h", 26)
        assert ba.count_lines(f"{before}3週間～1か月半前後{after}", 13, True, full_w) == 1

    if spec.get("subtitle"):
        r += 1
        c = ba.merge(ws, r, B, r, G)
        c.value = spec["subtitle"]
        c.font = ba.font(11, False, ba.SUB)
        c.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
        ws.row_dimensions[r].height = max(22, ba.need_height(ba.count_lines(spec["subtitle"], 11, False, full_w), 11, 8))

    r += 1
    ws.row_dimensions[r].height = sz.get("head_gap", 6)

    r += 1
    heads = [(B, B, "段階", ba.SUB), (D, E, "手順", ba.SUB), (F, desc_end, "内容", ba.SUB)]
    if has_ask:
        heads.append((G, G, "利用者様に\nお願いすること", ba.ORANGE))
    for c1, c2, text, color in heads:
        c = ba.merge(ws, r, c1, r, c2)
        c.value = text
        c.font = ba.font(9.5, True, color)
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ba.paint(ws, r, c1, r, c2, ba.HEAD_FILL)
    ws.row_dimensions[r].height = sz.get("head_h", 25)

    r += 1
    step_rows = []
    steps = spec["steps"]
    for i, (title, desc, ask) in enumerate(steps):
        step_rows.append(r)
        cn = ws.cell(r, D, i + 1)
        cn.font = ba.font(sz["num"], True, ba.WHITE)
        cn.fill = ba.fill(ba.TEAL)
        cn.alignment = Alignment(horizontal="center", vertical="center")
        ct = ws.cell(r, E, title)
        ct.font = ba.font(sz["step"], True, ba.TEXT)
        ct.fill = ba.fill(ba.TEAL_LIGHT)
        ct.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
        cd = ba.merge(ws, r, F, r, desc_end)
        cd.value = desc
        cd.font = ba.font(sz["desc"], False, ba.TEXT)
        cd.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
        if has_ask:
            ca = ws.cell(r, G, ask or None)
            ca.font = ba.font(sz["ask"], True, ba.ORANGE)
            ca.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            if ask:
                ca.fill = ba.fill(ba.ORANGE_FILL)
        ba.frame(ws, r, D, r, G, ba.side(ba.TEAL), ba.side(ba.TEAL_LINE))
        nt = ba.checked_lines(title, sz["step"], True, COLS["E"] - ba.INDENT_PX)
        nd = ba.checked_lines(desc, sz["desc"], False, desc_w - ba.INDENT_PX)
        na = ba.checked_lines(ask, sz["ask"], True, COLS["G"] - ba.PLAIN_PX) if has_ask and ask else 0
        h = max(sz["min_step_h"], ba.need_height(nt, sz["step"], step_pad), ba.need_height(nd, sz["desc"], step_pad),
                ba.need_height(na, sz["ask"], step_pad))
        ws.row_dimensions[r].height = round(h, 1)
        r += 1
        if i < len(steps) - 1:
            c = ba.merge(ws, r, D, r, G)
            c.font = ba.font(sz.get("arrow_font", 12), False, ba.TEAL)
            c.alignment = Alignment(horizontal="center", vertical="center")
            badge = spec["badges"].get(i)
            if badge:
                key, label = badge
                ba.add_badge(book, ws, c, ws.cell(r, G), refs[key], key, label, 12)
                ws.row_dimensions[r].height = sz["badge_h"]
            else:
                c.value = "▼"
                ws.row_dimensions[r].height = sz["arrow_h"]
            r += 1

    if has_ask:   # お願い欄：文字が入っているときだけ色を付ける
        g1, g2 = step_rows[0], step_rows[-1]
        ws.conditional_formatting.add(f"G{g1}:G{g2}", FormulaRule(
            formula=[f"LEN($G{g1})>0"], stopIfTrue=False, fill=ba.fill(ba.ORANGE_FILL)))

    for label, idxs in spec["phases"]:   # 段階の帯（縦書き）
        r1, r2 = step_rows[idxs[0]], step_rows[idxs[-1]]
        c = ba.merge(ws, r1, B, r2, B)
        c.value = label
        c.font = ba.font(sz["phase"], True, ba.PHASE_TEXT)
        c.alignment = Alignment(horizontal="center", vertical="center", text_rotation=255)
        ba.paint(ws, r1, B, r2, B, ba.PHASE_FILL)

    def text_box(r, title, lines, line_color, fill_color, title_color, title_size, body_size, outer_style="thin"):
        start = r
        c = ba.merge(ws, r, B, r, G)
        c.value = title
        c.font = ba.font(title_size, True, title_color)
        c.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        ws.row_dimensions[r].height = sz.get("box_title_h", title_size + 11)
        r += 1
        for item in lines:
            c = ba.merge(ws, r, B, r, G)
            if isinstance(item, tuple):   # ("days_note", 設定の項目, 文言)
                _, key, label = item
                value = ba.note_value(key, label)
                book.set_formula(ws, c, ba.note_formula(refs[key], label), value)
                c.comment = Comment("この行は「設定」シートの日数から自動で作られます。", "説明資料")
                c.comment.width, c.comment.height = 240, 50
                text = value or "・" + "あ" * 40
            elif isinstance(item, list):   # 一部だけ色を変える行（品目名など）
                c.value = rich_segments(item, body_size)
                text = [(t, kind is not None) for t, kind in item]
            else:
                text = ba.set_text(c, item, body_size)
            c.font = ba.font(body_size, False, ba.TEXT)
            c.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
            n = ba.checked_lines(text, body_size, False, full_w)
            ws.row_dimensions[r].height = round(ba.need_height(n, body_size, line_pad), 1)
            r += 1
        ws.row_dimensions[r - 1].height += 3
        ba.paint(ws, start, B, r - 1, G, fill_color)
        ba.frame(ws, start, B, r - 1, G, ba.side(line_color, outer_style))
        return r

    def table_box(r, title, rows, note=None):
        """「名前｜内容」を表の形で並べる枠（対象となる工事・購入できる用具）。名前は太字の色文字、内容は濃い文字。"""
        body = sz.get("table", sz["note"])
        start = r
        c = ba.merge(ws, r, B, r, G)
        c.value = title
        c.font = ba.font(12, True, ITEM_TEXT)
        c.alignment = Alignment(horizontal="left", vertical="center", indent=1)
        ws.row_dimensions[r].height = sz.get("box_title_h", 23)
        r += 1
        name_w = sum(COLS[k] for k in "BCDE") - ba.INDENT_PX
        desc_w2 = COLS["F"] + COLS["G"] - ba.INDENT_PX
        data_rows = []
        for name, desc in rows:
            cn = ba.merge(ws, r, B, r, E)
            cn.value = name
            cn.font = ba.font(body, True, ITEM_TEXT)
            cn.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
            cd = ba.merge(ws, r, F, r, G)
            cd.value = desc
            cd.font = ba.font(body, False, ba.TEXT)
            cd.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
            assert ba.count_lines(name, body, True, name_w) == 1, f"名前が1行に収まりません: {name}"
            n = ba.checked_lines(desc, body, False, desc_w2)
            ws.row_dimensions[r].height = round(ba.need_height(n, body, line_pad), 1)
            data_rows.append(r)
            r += 1
        if note:
            c = ba.merge(ws, r, B, r, G)
            c.value = rich_segments(note, sz["note"])
            c.font = ba.font(sz["note"], False, ba.TEXT)
            c.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
            n = ba.checked_lines([(t, kind is not None) for t, kind in note], sz["note"], False, full_w)
            ws.row_dimensions[r].height = round(ba.need_height(n, sz["note"], line_pad), 1)
            r += 1
        ws.row_dimensions[r - 1].height += 3
        ba.paint(ws, start, B, r - 1, G, ITEM_FILL)
        ba.frame(ws, start, B, r - 1, G, ba.side(ITEM_LINE, "medium"))
        for x in data_rows[:-1] if not note else data_rows:   # 行の間に細い線（枠の下端とは重ねない）
            for col in range(B, G + 1):
                add_border(ws, x, col, bottom=ba.side(ROW_LINE))
        return r

    gap = spec.get("gap", 7 if spec.get("items") else 10)
    ws.row_dimensions[r].height = gap + 2 if "table" not in spec else gap
    r += 1
    if spec.get("table"):   # 対象となる工事（表）／購入できる用具（裏）を、表の形で
        title, rows, note = spec["table"]
        r = table_box(r, title, rows, note)
        ws.row_dimensions[r].height = gap
        r += 1
    if spec.get("items"):
        title, items = spec["items"]
        r = text_box(r, title, items, ITEM_LINE, ITEM_FILL, ITEM_TEXT, 12, sz["note"], "medium")
        ws.row_dimensions[r].height = gap
        r += 1
    if spec.get("demo"):
        title, body = spec["demo"]
        r = text_box(r, title, [body], ba.DEMO_LINE, ba.DEMO_FILL, ba.AMBER_TEXT, 12.5, sz["demo"], "medium")
        ws.row_dimensions[r].height = gap
        r += 1
    if spec.get("green_notes"):   # 住宅改修の面：「ご確認ください」を、裏面の用具の枠と同じうすい緑に
        r = text_box(r, "◆ ご確認ください", spec["notes"], ITEM_LINE, ITEM_FILL, ITEM_TEXT, 12, sz["note"], "medium")
    else:
        r = text_box(r, "◆ ご確認ください", spec["notes"], ba.NOTE_LINE, ba.NOTE_FILL, ba.TEAL, 12, sz["note"])
    ws.row_dimensions[r].height = gap if "table" in spec else 7
    r += 1

    # お問い合わせ先：会社名（固定）を濃い色の帯に大きく。営業所名・住所・TEL・担当者は、「設定」で選んだ内容に合わせて自動
    br = refs["branch"]
    branch_v = ba.DEFAULTS["branch"]
    c = ba.merge(ws, r, B, r, D)
    c.value = "お問い\n合わせ先"
    c.font = ba.font(10, True, ba.WHITE)
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    assert ba.count_lines("合わせ先", 10, True, sum(COLS[k] for k in "BCD") - ba.PLAIN_PX) == 1
    foot_h = sz.get("foot_h", (32, 24, 26))   # お問い合わせ先の3段の高さ
    ws.row_dimensions[r].height = foot_h[0]
    c = ba.merge(ws, r, E, r, G)   # 会社名＋営業所名（長い営業所名は、自動で文字を小さくして収める）
    book.set_formula(ws, c, f'="{of.COMPANY}　"&{br}', f"{of.COMPANY}　{branch_v}")
    c.font = ba.font(20, True, ba.WHITE)
    c.alignment = Alignment(horizontal="left", vertical="center", shrink_to_fit=True)
    name_w = sum(ba.char_px(ch, 20, True) for ch in f"{of.COMPANY}　{branch_v}")
    assert name_w <= (sum(COLS[k] for k in "EFG") - ba.PLAIN_PX) * ba.SAFETY, f"会社名と営業所名が1行に収まりません（{name_w:.0f}px）"
    ba.paint(ws, r, B, r, G, ba.TEAL)
    # 会社名の下の段（同じ濃い帯）に、営業所の住所と電話番号
    r += 1
    c = ba.merge(ws, r, B, r, G)
    o = of.office(branch_v)
    book.set_formula(ws, c, f'={of.address(br)}&"　　TEL　"&{of.field(br, "tel")}',
                     f"{of.address_value(branch_v)}　　TEL　{o['tel']}")
    c.font = ba.font(13, True, ba.WHITE)
    c.alignment = Alignment(horizontal="left", vertical="center", indent=1, shrink_to_fit=True)
    ba.paint(ws, r, B, r, G, ba.TEAL)
    ws.row_dimensions[r].height = foot_h[1]
    r += 1
    c = ba.merge(ws, r, B, r, G)
    # 担当者と携帯：「設定」の「資料に出す担当者」と、その人の番号（はじめは、その営業所の1人目）
    name_x, phone_x = of.staff_name(), of.staff_phone()
    staff_v = ba.DEFAULTS["staff"] or of.first_staff_value(branch_v)
    tel_v = ba.DEFAULTS["tel"] or of.phone_value(branch_v, staff_v)
    book.set_formula(ws, c, f'="担当："&{of.or_blank(name_x)}&"　　携帯："&{of.or_blank(phone_x)}',
                     f"担当：{staff_v or of.BLANK}　　携帯：{tel_v or of.BLANK}")
    c.font = ba.font(16, True, ba.TEXT)   # 担当者名と携帯の番号は少し大きく
    c.alignment = Alignment(horizontal="left", vertical="center", indent=1, shrink_to_fit=True)
    ba.paint(ws, r, B, r, G, ba.TEAL_LIGHT)
    longest = max(STAFF_LIST, key=lambda x: len(x[0]) + len(x[1]), default=("＿＿＿＿＿＿", "000-0000-0000"))   # 担当者が未登録でも作れるように
    assert ba.count_lines(f"担当：{longest[0]}　　携帯：{longest[1]}", 16, True, full_w) == 1
    c.comment = Comment("営業所と担当者は、「設定」のタブで選べます（担当者は一覧から選び、携帯電話の番号は自動で入ります）。", "説明資料")
    c.comment.width, c.comment.height = 260, 60
    ws.row_dimensions[r].height = foot_h[2]
    ba.frame(ws, r - 2, B, r, G, ba.side(ba.TEAL, "medium"))
    return r, step_rows


def apply_insurer(book, ws, refs, top, step_rows, default):
    """「購入後に申請」の裏面：申請の手順に、申請先（福岡県介護保険広域連合）を入れる。"""
    name = default or "市町村"
    # 保険者名の前で改行する（長い名前でも「ます。」だけが次の行に残らないように）
    ra = step_rows[-1]
    c = ws.cell(ra, F)
    c.value = jg.APPLY_HEAD + "\n" + name + jg.APPLY_TAIL + "\n" + jg.APPLY_NOTE
    sz = jg.SPEC["sizes"]
    wf = COLS["F"] + COLS["G"] - ba.INDENT_PX
    for line in [jg.APPLY_HEAD, jg.APPLY_NOTE, name + jg.APPLY_TAIL]:
        assert ba.count_lines(line, sz["desc"], False, wf) == 1, f"申請の手順の行が1行に収まりません: {line}"
    ws.row_dimensions[ra].height = round(max(ws.row_dimensions[ra].height, ba.need_height(3, sz["desc"], 6.5)), 1)


def big_title(spec, largest=26):
    """タイトルを、1行に収まる範囲でできるだけ大きく（最大 largest pt）する。"""
    full_w = sum(COLS[k] for k in "BCDEFG") - ba.INDENT_PX
    size = next(sz for sz in range(largest, spec["sizes"]["title"] - 1, -1)
                if ba.count_lines(spec["title"], sz, True, full_w) == 1)
    return dict(spec, sizes=dict(spec["sizes"], title=size), title_h=size + 11.5)


def fill_page(ws, r1, r2, step_rows, avail, margin=4.0):
    """下に余白が残らないよう、ページいっぱいに広げる。
    行の高さをExcelの1ピクセル（0.75pt）単位にそろえてから、余った高さを各手順の行に均等に配る。"""
    for x in range(r1, r2 + 1):
        h = ws.row_dimensions[x].height
        if h:
            ws.row_dimensions[x].height = math.ceil(round(h / 0.75, 6)) * 0.75
    total = sum(ws.row_dimensions[x].height or 15 for x in range(r1, r2 + 1))
    slack = avail - margin - total
    assert slack >= 0, f"ページの高さが超えています（{total:.1f}pt > {avail - margin:.1f}pt）"
    per = math.floor(slack / len(step_rows) / 0.75) * 0.75
    for x in step_rows:
        ws.row_dimensions[x].height += per
    return total + per * len(step_rows)


def page_height(spec, refs, insurer_default=False):
    """1ページ分を仮のシートに作って、高さ(pt)を測る（文字の大きさを決めるため）。"""
    tmp = Workbook().active
    for col, px in COLS.items():
        tmp.column_dimensions[col].width = ba.px_to_width(px)
    scratch = ba.Book()
    last, rows = flow_part(scratch, tmp, spec, refs, 2)
    if insurer_default is not False:
        apply_insurer(scratch, tmp, refs, 2, rows, insurer_default)
    return sum(math.ceil(round(tmp.row_dimensions[x].height / 0.75, 6)) * 0.75 for x in range(2, last + 1)), len(rows)


PHASE_SPARE_PX = 6       # 段階の帯（縦書き）の上下に残す余白の合計（px）


def stack_px(pt):
    """縦書きで、1文字ぶんが下へ進む幅（px）。Excelでは、折り返した行と同じ送り幅で並ぶものとして計算する。
    行の送り幅は、実際のExcelの画面で測った値（10.5ptの文字で約17.3px）に合わせる（audit_overflow.py と同じ式）。"""
    em = pt * 96 / 72
    return max(em * 1.24, em + 3.5)


def fit_phase_labels(ws, spec, step_rows):
    """段階の帯（縦書き）の文字が、帯の高さに余裕をもって収まる大きさにする。
    帯の高さは手順の行の高さで決まるので、ページを広げ終わったあとに呼ぶ。1ページの中では同じ大きさにそろえる。"""
    size = spec["sizes"]["phase"]

    def fits(pt):
        for label, idxs in spec["phases"]:
            r1, r2 = step_rows[idxs[0]], step_rows[idxs[-1]]
            height = sum(ws.row_dimensions[r].height for r in range(r1, r2 + 1)) * 96 / 72
            if len(label) * stack_px(pt) + PHASE_SPARE_PX > height:
                return False
        return True

    while not fits(size):
        size -= 0.5
        assert size >= 10.5, "段階の帯の文字が帯に収まりません（言葉を短くするか、手順の行を高くしてください）"
    for label, idxs in spec["phases"]:
        ws.cell(step_rows[idxs[0]], B).font = ba.font(size, True, ba.PHASE_TEXT)
    return size


# 行橋市版の裏面：最後の段階は「納品・集金」（手順4・5の名前と同じ言葉）。
# 「お届け・お支払い」（8文字）は、手順2つぶんの帯には縦書きで入りきらないため
PURCHASE_BACK = dict(ba.PURCHASE, phases=[("準備", [0]), ("申請・承認", [1, 2]), ("納品・集金", [3, 4])])


# 手順の行・矢印・枠の中の行を少し詰めて、対象の内容（表）を入れる場所を作る
TIGHT = dict(step_pad=6.5, arrow_h=7.5, arrow_font=7, line_pad=4.6, box_title_h=21.75, head_gap=4.5, head_h=22.5,
             foot_h=(30, 22.5, 25.5))
AVAIL_H = (29.7 - (MARGINS["top"] + MARGINS["bottom"]) * 2.54) / 2.54 * 72   # A4縦の、印刷できる高さ(pt)


def no_days(notes):
    """日数の目安の行を省く（目安は、黄色い帯に書いてあるため）。"""
    return [n for n in notes if not isinstance(n, tuple)]


def prepare_sheet(ws):
    for col, px in COLS.items():
        ws.column_dimensions[col].width = ba.px_to_width(px)
    ws.sheet_view.showGridLines = False
    ws.row_dimensions[1].height = 6


def front_spec(total_key="housing_total"):
    """住宅改修の流れ（1ページ分）の内容と文字の大きさ。total_key：全体の期間に使う設定の項目。"""
    front = dict(ba.HOUSING, subtitle=None, green_notes=True, notes=no_days(ba.HOUSING["notes"]),
                 top_band=(total_key, "工事が終わるまで、全体で", "かかります（おおよその目安です）"),
                 table=(WORKS_TITLE, WORKS, None),
                 sizes=dict(ba.HOUSING["sizes"], min_step_h=34.5, badge_h=23.25,
                            **dict(TIGHT, band_h=21.75, head_gap=3.75, head_h=24.75)),
                 gap=4.5)
    return big_title(front)


def fitted_back_spec(back_spec, refs, insurer_default=None):
    """特定福祉用具購入の流れ（1ページ分）。文字の大きさは、大きい順に試して、ページに収まるものを使う。"""
    for table_pt, note_pt in ((12, 11.5), (11.5, 11), (11, 11)):
        cand = dict(back_spec, subtitle=None, title_color=PURCHASE_TITLE, notes=no_days(back_spec["notes"]),
                    table=(ba.ITEMS_TITLE, ITEMS_TABLE, SAME_KIND_RICH),
                    sizes=dict(back_spec["sizes"], min_step_h=34.5, table=table_pt, note=note_pt, **TIGHT), gap=4.5)
        cand.pop("items", None)
        cand = big_title(cand)
        try:
            h, n_steps = page_height(cand, refs, insurer_default if back_spec is jg.SPEC else False)
        except AssertionError:
            continue   # この大きさでは、どこかの行が決めた行数に収まらない
        if h + 3.0 * n_steps <= AVAIL_H - 4:   # 手順の行にも少しゆとりが残ること
            return cand
    raise AssertionError("特定福祉用具購入の流れが、1ページに収まりません")


def build_duplex(book, ws, refs, back_spec, insurer_default=None, total_key="housing_total"):
    prepare_sheet(ws)
    avail_h = AVAIL_H

    # 表：住宅改修の流れ
    front = front_spec(total_key)
    last1, rows1 = flow_part(book, ws, front, refs, 2)
    # 裏：特定福祉用具購入の流れ（改ページの直後から）
    top2 = last1 + 1
    back = fitted_back_spec(back_spec, refs, insurer_default)
    last2, rows2 = flow_part(book, ws, back, refs, top2)
    if back_spec is jg.SPEC:
        apply_insurer(book, ws, refs, top2, rows2, insurer_default)
    ws.row_breaks.append(Break(id=last1))

    h1 = fill_page(ws, 2, last1, rows1, avail_h)
    h2 = fill_page(ws, top2, last2, rows2, avail_h)
    phase_pt = (fit_phase_labels(ws, front, rows1), fit_phase_labels(ws, back, rows2))

    ws.print_area = f"B2:G{last2}"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = ws.ORIENTATION_PORTRAIT
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.print_options.horizontalCentered = True
    ws.page_margins = PageMargins(**MARGINS)
    width_cm = sum(COLS[c] for c in "BCDEFG") / 96 * 2.54
    avail_w = 21.0 - (MARGINS["left"] + MARGINS["right"]) * 2.54
    assert width_cm <= avail_w, "幅がA4に収まりません"
    assert max(h1, h2) <= avail_h, "高さがA4に収まりません"
    # 改ページが使われない場合でも、表の最後で自然にページが変わる（裏のタイトル帯まで入ると高さを超える）こと
    assert h1 + ws.row_dimensions[top2].height > avail_h
    return [("title pt", front["sizes"]["title"], back["sizes"]["title"],
             "裏の表・注意書きの文字", back["sizes"]["table"], back["sizes"]["note"], "段階の帯の文字（表・裏）", phase_pt),
            ("表 page height pt", round(h1, 1), "avail", round(avail_h, 1)),
            ("裏 page height pt", round(h2, 1), "avail", round(avail_h, 1)),
            ("width cm", round(width_cm, 2), "avail", round(avail_w, 2))]


# ---- 日数は「おおよその目安」であることを、帯と注意書きの両方にやわらかい言い方で書く ---------------------------
def note_formula(ref, label):
    return f'=IF({ref}="","","・{label}（"&{ref}&"）は、おおよその目安です。")'


def note_value(key, label):
    v = ba.DEFAULTS[key]
    return "" if v == "" else f"・{label}（{v}）は、おおよその目安です。"


def badge_formula(ref, label):
    head = label.removesuffix("の目安")
    return f'=IF({ref}="","▼","▼　{head}："&{ref}&"（おおよその目安です）　▼")'


def badge_value(key, label):
    v, head = ba.DEFAULTS[key], label.removesuffix("の目安")
    return "▼" if v == "" else f"▼　{head}：{v}（おおよその目安です）　▼"


ba.note_formula, ba.note_value = note_formula, note_value
ba.badge_formula, ba.badge_value = badge_formula, badge_value
DAYS_CHOICES = '"1週間前後,1週間～10日,約2週間,2～3週間,3週間～1か月前後,1か月前後"'

# ---- 設定シート（上に日数や期間の目安、その下に営業所と担当者のリスト） ---------------------------------
SETTING_NOTE = "※ 手順の名前や説明文は、各ページのセルをクリックして直接書き換えることができます。"
LIST_WHERE = "資料の下の「お問い合わせ先」に自動で入ります。"   # 「営業所と担当者」の説明の終わり（資料ごとに変える）
DAYS_HEAD_ROW = 7          # 日数の表の見出しの行（その上の6行目が小見出し）。項目は8行目から


def setting_refs(keys):
    """日数や期間の目安の入力欄（設定シートのE列）を指す書き方。"""
    return {k: f"{ba.SETTING}!$E${DAYS_HEAD_ROW + 1 + i}" for i, k in enumerate(keys)}


def office_top(keys):
    """設定シートで「営業所と担当者」の部分が始まる行。上に日数の表があるときは、その下（1行あける）。"""
    return (DAYS_HEAD_ROW + len(keys) + 2) if keys else 6


def build_settings(ws, keys, notes):
    """設定シート。列の幅は、営業所と担当者のリストに合わせる（offices.WIDTHS）。
    notes：タイトルの下の2行。keys：日数や期間の目安の項目（なければ、その表は作らない）。戻り値：先に入れておく表示値。"""
    ws.sheet_view.showGridLines = False
    for col, w in of.WIDTHS.items():
        ws.column_dimensions[col].width = w
    px = {col: int(((256 * w + int(128 / 7)) / 256) * 7) for col, w in of.WIDTHS.items()}
    ws.row_dimensions[1].height = 8
    c = ba.merge(ws, 2, 2, 2, 10)
    c.value = "設定（黄色のセルを編集してください）"
    c.font = ba.font(15, True, ba.TEAL)
    ws.row_dimensions[2].height = 28
    for r, text in zip((3, 4), notes):
        c = ba.merge(ws, r, 2, r, 10)
        c.value = text
        c.font = ba.font(11, False, ba.SUB)
        c.alignment = Alignment(horizontal="left", vertical="center")
        ws.row_dimensions[r].height = 19
    ws.row_dimensions[5].height = 8

    if keys:   # 日数・期間の目安：項目（B〜D列）｜入力欄（E列）｜説明（F〜J列）
        c = ba.merge(ws, DAYS_HEAD_ROW - 1, 2, DAYS_HEAD_ROW - 1, 10)
        c.value = "日数・期間の目安"
        c.font = ba.font(13, True, ba.TEAL)
        c.alignment = Alignment(horizontal="left", vertical="center")
        ws.row_dimensions[DAYS_HEAD_ROW - 1].height = 24
        spans = [(2, 4, "項目"), (5, 5, "入力欄"), (6, 10, "説明・入力例")]
        edge = ba.side(ba.NOTE_LINE)
        for c1, c2, text in spans:
            c = ba.merge(ws, DAYS_HEAD_ROW, c1, DAYS_HEAD_ROW, c2)
            c.value = text
            c.font = ba.font(11, True, ba.WHITE)
            c.alignment = Alignment(horizontal="center", vertical="center")
            ba.paint(ws, DAYS_HEAD_ROW, c1, DAYS_HEAD_ROW, c2, ba.TEAL)
        ws.row_dimensions[DAYS_HEAD_ROW].height = 22
        label_w = px["B"] + px["C"] + px["D"] - ba.INDENT_PX
        note_w = sum(px[k] for k in "FGHIJ") - ba.INDENT_PX
        for i, key in enumerate(keys):
            r = DAYS_HEAD_ROW + 1 + i
            label, value, note = ba.SETTING_DEFS[key]
            cb, cc, cd = ba.merge(ws, r, 2, r, 4), ws.cell(r, 5), ba.merge(ws, r, 6, r, 10)
            cb.value, cc.value, cd.value = label, (value or None), note
            cb.font = ba.font(11, True, ba.TEXT)
            cc.font = ba.font(12, True, "1A1A1A")
            cd.font = ba.font(10.5, False, ba.SUB)
            cc.fill = ba.fill(ba.INPUT_FILL)
            for cell in (cb, cd):
                cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
            cc.alignment = Alignment(horizontal="center", vertical="center", shrink_to_fit=True)
            for c1, c2 in ((2, 4), (5, 5), (6, 10)):
                ba.frame(ws, r, c1, r, c2, edge)
            n = max(ba.checked_lines(note, 10.5, False, note_w), ba.checked_lines(label, 11, True, label_w))
            ws.row_dimensions[r].height = max(24, round(ba.need_height(n, 10.5, 9), 1))
            # 一覧から選ぶか、直接入力できる欄
            title, example = ("期間の目安", "3週間～1か月前後") if key.startswith("housing_total") else ("日数の目安", "1週間前後")
            dv = DataValidation(type="list", formula1=DAYS_CHOICES, allow_blank=True, showErrorMessage=False,
                                showInputMessage=True, promptTitle=title, prompt=f"一覧から選ぶか、直接入力できます。\n例）{example}")
            ws.add_data_validation(dv)
            dv.add(cc.coordinate)
        ws.row_dimensions[DAYS_HEAD_ROW + len(keys) + 1].height = 10

    cache = of.build_office_section(ws, LIST_WHERE)   # 営業所と担当者（フィルター付きの表）
    ws.print_area = f"B2:{of.COL['fax']}{of.LAST}"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.page_margins = PageMargins(left=0.4, right=0.4, top=0.5, bottom=0.5)
    return cache


def make_book(path, title, sheets, keys, notes):
    """sheets: [(シート名, タブ色, 作成関数)]。最後に「設定」シート（日数の目安 keys と、営業所と担当者のリスト）を付ける。
    営業所と担当者は、設定シートのセルを直接参照する。"""
    of.place(office_top(keys))   # 設定シートの中での、営業所と担当者の位置（数式を作る前に決める）
    book = ba.Book()
    refs = dict(setting_refs(keys), branch=of.BRANCH_REF)
    wb = Workbook()
    reports, titles = {}, []
    for i, (name, tab, builder) in enumerate(sheets):
        ws = wb.active if i == 0 else wb.create_sheet(name)
        ws.title = name
        ws.sheet_properties.tabColor = tab
        reports[name] = builder(book, ws, refs)
        titles.append(name)
    ws_set = wb.create_sheet(ba.SETTING)
    ws_set.sheet_properties.tabColor = argb("E07B00")
    cached = dict(book.cached)
    cached[ba.SETTING] = build_settings(ws_set, keys, notes)
    titles.append(ba.SETTING)
    wb.properties.title = title
    wb.properties.creator = "福祉用具専門相談員"
    wb.active = 0
    wb.save(path)
    # 数式セルに、計算結果を入れておく（プレビューや保護ビューでも表示されるように）
    ba.inject_cached_values(path, cached, titles)
    return reports, cached


def check_overflow(path):
    """作ったファイルの全部のセルで、文字が枠（セル）からはみ出していないことを確かめる（audit_overflow.py）。
    exact＝実際のExcelの表示に合う測り方、safe＝余裕を見た測り方。どちらでも問題がないこと。"""
    import audit_overflow as ao
    for mode in ("exact", "safe"):
        ao.MODE = mode
        bad = [r for r in ao.audit(path) if r["problems"]]
        assert not bad, "文字が枠からはみ出しています: " + " / ".join(
            f"[{r['sheet']}]{r['cell']}「{r['text'][:20]}」{r['problems'][0]}" for r in bad[:8])


def use_plain_default_font(path):
    """標準フォントを「テーマのフォント」ではなく Calibri そのものにする。
    テーマのままだと日本語版Excelでは標準フォントがＭＳ Ｐゴシック扱いになり、列幅が約14%広がって
    横幅に合わせて縮小される（下に余白が残る）。Calibri に固定すると設計どおりほぼ100%で印刷される。"""
    tmp = path + ".tmp"
    with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == "xl/styles.xml":
                xml = data.decode("utf-8")
                i = xml.index("<fonts")
                j = xml.index("</font>", i)
                first = xml[i:j]
                assert 'val="Calibri"' in first and '<scheme val="minor"/>' in first, first
                xml = xml[:i] + first.replace('<scheme val="minor"/>', "") + xml[j:]
                data = xml.encode("utf-8")
            zout.writestr(item, data)
    os.replace(tmp, path)


SHEET_PRE = "特福事前申請あり"     # 両面の資料 1種類目：裏が、申請 → 承認 → お届け（購入の前に申請する保険者）
SHEET_POST = "特福事前申請なし"    # 両面の資料 2種類目：裏が、購入後に申請（購入したあとに申請する保険者）
FILE_NAME = "介護保険_住宅改修・特定福祉用具購入の流れ_両面.xlsx"
BOOK_TITLE = "介護保険 住宅改修・特定福祉用具購入の流れ（両面）"
# 設定シートのタイトルの下の2行。表の住宅改修は、2つのタブに同じ内容が入っている（書き換えるときは両方）
NOTES = [f"ここに入力した内容は、「{SHEET_PRE}」「{SHEET_POST}」のタブ（どちらも、表：住宅改修、裏：特定福祉用具購入）に自動で反映されます。",
         "※ 手順の名前や説明文は、各ページのセルをクリックして直接書き換えることができます（表の住宅改修は、2つのタブの両方を直します）。"]

KK_DEFAULT = "福岡県介護保険広域連合"   # 「特福事前申請なし」の裏面の申請先（セルを直接書き換えられる）
HOUSING_LABEL = "住宅改修：申請から許可までの日数"
TOTAL_LABEL = "住宅改修：工事が終わるまでの期間"
PURCHASE_LABEL = "特定福祉用具：申請から承認までの日数"
DAYS_HINT = "空欄にすると表示しません。例）1週間前後／1週間～10日（▼ から選ぶか、直接入力）"
TOTAL_NOTE = ("表面のタイトルの下に「全体で〇〇かかります」と表示されます。\n"
              "空欄にすると表示しません。例）3週間～1か月前後（▼ から選ぶか、直接入力）")
# 設定シートの項目（上から順）。住宅改修の全体の期間は、保険者によって目安が違うので、タブごとに1つずつ
KEYS = ["housing_days", "housing_total", "housing_total2", "purchase_days"]
OVERRIDES = {
    "housing_days": (HOUSING_LABEL + "\n（2つのタブ共通）", "1週間前後",
                     "表面の手順4「申請」と手順5「許可」の間の、黄色い帯に表示されます。\n" + DAYS_HINT),
    "housing_total": (TOTAL_LABEL + f"\n（「{SHEET_PRE}」のタブ）", "3週間～1か月前後", TOTAL_NOTE),
    "housing_total2": (TOTAL_LABEL + f"\n（「{SHEET_POST}」のタブ）", "1か月前後", TOTAL_NOTE),
    "purchase_days": (PURCHASE_LABEL + f"\n（「{SHEET_PRE}」のタブ）", "1週間前後",
                      "裏面の手順2「申請」と手順3「承認」の間の、黄色い帯に表示されます。\n" + DAYS_HINT),
}


def build_book(out):
    """1つのファイルに、両面の資料を2種類（タブを分けて）作る。戻り値：ファイルの場所。"""
    path = os.path.join(out, FILE_NAME)
    saved = {k: (ba.SETTING_DEFS[k], ba.DEFAULTS[k]) for k in OVERRIDES}
    for k, value in OVERRIDES.items():
        ba.SETTING_DEFS[k] = value
        ba.DEFAULTS[k] = value[1]
    try:
        sheets = [
            (SHEET_PRE, argb(ba.TEAL), lambda b, ws, refs: build_duplex(b, ws, refs, PURCHASE_BACK)),
            (SHEET_POST, argb(PURCHASE_TITLE),
             lambda b, ws, refs: build_duplex(b, ws, refs, jg.SPEC, KK_DEFAULT, total_key="housing_total2")),
        ]
        reports, cached = make_book(path, BOOK_TITLE, sheets, KEYS, NOTES)
    finally:
        for k, (d, v) in saved.items():
            ba.SETTING_DEFS[k], ba.DEFAULTS[k] = d, v
    use_plain_default_font(path)
    check_overflow(path)
    print("==", FILE_NAME)
    for name, rep in reports.items():
        print("  [" + name + "]")
        for row in rep:
            print("    ", row)
    print("   cached:", {k: list(v) for k, v in cached.items() if k != ba.SETTING},
          "設定:", [k for k in cached[ba.SETTING] if not k.startswith("B")])
    return path


if __name__ == "__main__":
    os.makedirs(sys.argv[1], exist_ok=True)
    build_book(sys.argv[1])
