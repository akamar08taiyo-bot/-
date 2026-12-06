#!/usr/bin/env python3
"""介護保険の流れの説明資料をExcelで作るための、共通の部品と内容。

  ・書式（色・フォント・罫線）、文字幅の計測（行の高さを決めるため）
  ・設定シート、数式の計算結果の埋め込み
  ・住宅改修・特定福祉用具購入の流れの内容（手順・注意書き）

※ 作業用のファイルが失われたため、記録に残っていた部分をもとに組み立て直したもの。
　 1枚ものの流れを作る部分（build_flow など）は、両面の資料とチラシでは使わないので入れていない。
"""
import os
import re
import sys
import zipfile
from xml.sax.saxutils import escape

from fontTools.ttLib import TTFont
from openpyxl import Workbook
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
from openpyxl.comments import Comment
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.styles.colors import Color
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.page import PageMargins
from openpyxl.worksheet.properties import PageSetupProperties

# ---- 色とフォント ---------------------------------------------------------------
FONT = "BIZ UDPゴシック"
WHITE = "FFFFFF"
TEAL, TEAL2, TEAL_LINE, TEAL_LIGHT = "1F6E75", "3A8F97", "8DBCC0", "E3F0F1"
PHASE_FILL, PHASE_TEXT, HEAD_FILL = "D2E7E9", "17555B", "EEF4F4"
TEXT, SUB = "222222", "4F5B5D"
ORANGE, ORANGE_FILL = "C2410C", "FFF0E4"
RED = "FF0000"
AMBER_TEXT, AMBER_FILL = "7A4300", "FFF1C9"
NOTE_FILL, NOTE_LINE = "F5F7F7", "B5C4C6"
DEMO_FILL, DEMO_LINE = "FFF7D9", "D9A21B"
INPUT_FILL = "FFF2A8"
SETTING = "設定"

# ---- 文字幅の計測（BIZ UDPゴシックの字幅で、折り返しの行数を見積もる） ----------------------
_FONT_DIRS = [os.path.expanduser("~/.local/share/fonts"), "/usr/share/fonts", "/usr/local/share/fonts",
              os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")]


def _find_font(filename):
    for d in _FONT_DIRS:
        for root, _dirs, files in os.walk(d):
            if filename in files:
                return os.path.join(root, filename)
    raise FileNotFoundError(f"フォント {filename} が見つかりません（BIZ UDPゴシックを入れてください）")


_FONTS = {False: TTFont(_find_font("BIZUDPGothic_400Regular.ttf")), True: TTFont(_find_font("BIZUDPGothic_700Bold.ttf"))}
_CMAPS = {b: f.getBestCmap() for b, f in _FONTS.items()}
_NO_LINE_HEAD = set("、。，．）」』】〕！？・：；ー")   # 行の先頭に置かない文字（前の文字と一緒に次の行へ送る）
SAFETY = 0.92            # Excel側の描画差を見込んだ余裕


def char_px(ch, size, bold):
    f = _FONTS[bold]
    g = _CMAPS[bold].get(ord(ch))
    upm = f["head"].unitsPerEm
    adv = f["hmtx"][g][0] if g else upm
    return adv / upm * size * 96 / 72


def count_lines(text, size, bold, avail_px):
    """text は文字列、または (文字列, 太字か) の並び（一部だけ赤字の文）。"""
    segs = [(str(text), bold)] if isinstance(text, str) else text
    avail = avail_px * SAFETY
    total, lines, cur, prev = 0, 1, 0.0, 0.0
    for ch, b in ((ch, b) for t, b in segs for ch in t):
        if ch == "\n":
            total += lines
            lines, cur, prev = 1, 0.0, 0.0
            continue
        w = char_px(ch, size, b)
        if cur + w > avail and cur > 0:
            lines += 1
            cur = prev if ch in _NO_LINE_HEAD else 0.0   # 行頭禁則：前の文字も一緒に次の行へ
        cur += w
        prev = w
    return total + lines


def checked_lines(text, size, bold, avail_px):
    """行数を返す。改行で行を決めている文（改行を含む文）は、決めた位置以外で折り返さないことを確かめる。
    改行のない1行の文は、幅を超えると折り返した行数を返す（その分、行が高くなる）。"""
    n = count_lines(text, size, bold, avail_px)
    plain = text if isinstance(text, str) else "".join(t for t, _ in text)
    if "\n" in plain:
        assert n == plain.count("\n") + 1, f"決めた行数に収まりません（{n}行）: {plain!r}"
    return n


def need_height(lines, size, pad=9):
    """折り返し行数から必要な行の高さ(pt)を求める（BIZ UDPゴシックの行送りは1.0em）。"""
    return lines * size * 1.12 + pad


def parse_red(text):
    """「**」で囲んだ部分を赤字にする目印として、(文字列, 赤字か) の並びに分ける。"""
    parts = text.split("**")
    assert len(parts) % 2 == 1, f"** の数が合いません: {text!r}"
    return [(p, i % 2 == 1) for i, p in enumerate(parts) if p]


def rich(segs, size, color=TEXT):
    """(文字列, 赤字か) の並びから、一部だけ赤い太字にしたセルの値を作る。"""
    return CellRichText([TextBlock(InlineFont(rFont=FONT, sz=size, b=True if red else None,
                                              color=Color(rgb="FF" + (RED if red else color))), t)
                         for t, red in segs])


def font(size, bold=False, color=TEXT):
    return Font(name=FONT, size=size, bold=bold, color=color)


def fill(color):
    return PatternFill("solid", start_color=color, end_color=color)


def side(color, style="thin"):
    return Side(style=style, color=color)


NONE = Side()


def merge(ws, r1, c1, r2, c2):
    if (r1, c1) != (r2, c2):
        ws.merge_cells(start_row=r1, start_column=c1, end_row=r2, end_column=c2)
    return ws.cell(r1, c1)


def paint(ws, r1, c1, r2, c2, color):
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            ws.cell(r, c).fill = fill(color)


def frame(ws, r1, c1, r2, c2, outer, inner_v=None):
    """範囲の外枠（と縦の区切り線）を引く。結合セルの各セルにも設定する。"""
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            ws.cell(r, c).border = Border(
                left=outer if c == c1 else (inner_v or NONE),
                right=outer if c == c2 else (inner_v or NONE),
                top=outer if r == r1 else NONE,
                bottom=outer if r == r2 else NONE,
            )


def px_to_width(px):
    """ピクセル幅から、Excelの列幅（標準の文字幅7pxのときの文字数）にする。"""
    return round(px / 7, 2)


INDENT_PX = 9 + 4        # インデント1 + セル内の余白
PLAIN_PX = 4


def set_text(cell, text, size, color=TEXT):
    """「**」を含む文は一部赤字のリッチテキストに、それ以外は普通の文字列にする。
    戻り値は計測用（文字列、または (文字列, 太字か) の並び）。"""
    if "**" in text:
        segs = parse_red(text)
        cell.value = rich(segs, size, color)
        return segs
    cell.value = text
    return text


# ---- 設定シートの項目（項目名、はじめの値、説明） ---------------------------------------
SETTING_DEFS = {
    "housing_days": ("住宅改修：申請から許可までの日数（目安）", "1週間～10日",
                     "住宅改修の流れの「申請」と「許可」の間などに表示されます。\n"
                     "例）1週間～10日／約2週間／10日～2週間（一覧から選ぶか、直接入力できます）"),
    "purchase_days": ("特定福祉用具購入：申請から承認までの日数（目安）", "1週間～10日",
                      "特定福祉用具購入の流れの「申請」と「承認」の間などに表示されます。\n"
                      "空欄にすると表示しません。例）1週間～10日／約2週間（一覧から選ぶか、直接入力できます）"),
    "office": ("事業所名", "太陽シルバーサービス株式会社",
               "太陽シルバーサービス株式会社で固定しています。\n各ページ下の「お問い合わせ先」に表示されます。"),
    "staff": ("担当者名", "", "各ページ下の「お問い合わせ先」に表示されます。\n空欄の場合は手書き用の下線になります。"),
    "tel": ("電話番号", "", "（同上）"),
}
DEFAULTS = {k: v[1] for k, v in SETTING_DEFS.items()}
DAYS_KEYS = ("housing_days", "purchase_days")
FIXED_KEYS = ("office",)   # 固定の値（黄色ではなく灰色で表示）
FIXED_FILL = "E6EAEB"


def make_refs(keys):
    return {k: f"{SETTING}!$C${7 + i}" for i, k in enumerate(keys)}


def footer_formula(refs):
    o, s, t = refs["office"], refs["staff"], refs["tel"]
    return ('="【お問い合わせ先】　"'
            f'&IF({o}="","事業所名：＿＿＿＿＿＿＿＿＿",{o})'
            f'&"　　担当："&IF({s}="","＿＿＿＿＿＿",{s})'
            f'&"　　TEL："&IF({t}="","＿＿＿＿＿＿＿＿",{t})')


def footer_value():
    office = DEFAULTS["office"] or "事業所名：＿＿＿＿＿＿＿＿＿"
    staff = DEFAULTS["staff"] or "＿＿＿＿＿＿"
    tel = DEFAULTS["tel"] or "＿＿＿＿＿＿＿＿"
    return f"【お問い合わせ先】　{office}　　担当：{staff}　　TEL：{tel}"


def badge_formula(ref, label):
    return f'=IF({ref}="","▼","▼　{label}："&{ref}&"　▼")'


def badge_value(key, label):
    v = DEFAULTS[key]
    return "▼" if v == "" else f"▼　{label}：{v}　▼"


def note_formula(ref, label):
    return f'=IF({ref}="","","・{label}（"&{ref}&"）は目安です。")'


def note_value(key, label):
    v = DEFAULTS[key]
    return "" if v == "" else f"・{label}（{v}）は目安です。"


class Book:
    """1つのブック分の、数式の計算結果（事前に埋め込む値）を集める。"""

    def __init__(self):
        self.cached = {}

    def set_formula(self, ws, cell, formula, value):
        cell.value = formula
        self.cached.setdefault(ws.title, {})[cell.coordinate] = value


def add_badge(book, ws, cell, last_col_cell, ref, key, label, size):
    """申請から許可（承認）までの目安日数の帯。設定が空欄なら矢印だけになる。"""
    book.set_formula(ws, cell, badge_formula(ref, label), badge_value(key, label))
    cell.comment = Comment("この行は「設定」シートの日数から自動で作られます。"
                           "日数を変えるときは「設定」シートを編集してください。", "説明資料")
    cell.comment.width, cell.comment.height = 260, 70
    ws.conditional_formatting.add(f"{cell.coordinate}:{last_col_cell.coordinate}", FormulaRule(
        formula=[f"LEN(${cell.column_letter}${cell.row})>1"], stopIfTrue=False,
        font=Font(bold=True, color=RED), fill=fill(AMBER_FILL)))


def page_setup(ws, area, landscape, margins):
    ws.print_area = area
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE if landscape else ws.ORIENTATION_PORTRAIT
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 1
    ws.print_options.horizontalCentered = True
    ws.page_margins = margins


# ---- 内容 ------------------------------------------------------------------
# 「**」で囲んだ部分が赤字になります
HOUSING_STEPS = [
    ("現地調査", "ご自宅にうかがい、工事が必要な\n場所を確認・採寸します。", "お立ち会い"),
    ("見積書の作成", "調査の結果をもとに、工事の内容と\n費用の見積書を作成します。", ""),
    ("ご説明・ご承諾", "見積書をお持ちして、内容と費用を\nご説明し、ご承諾をいただきます。", "ご確認・ご承諾"),
    ("申請", "書類をそろえて、市町村へ申請します。\n"
             "・申請書（福祉用具専門相談員作成）\n"
             "・理由書（ケアマネージャー様作成）など", ""),
    ("許可", "市町村から許可がおりましたら、\nご連絡いたします。", ""),
    ("材料発注・\n日程調整", "許可が出ましたら材料を発注し、\n工事の日程を調整します。", "工事日のご相談"),
    ("施工（工事）", "決まった日程で工事を行います。", "お立ち会い"),
    ("集金（お支払い）", "工事完了後、利用者負担額\n（1割・2割・3割）を集金いたします。", "お支払い"),
]
PURCHASE_STEPS = [
    ("商品選び", "カタログから、お体の状態やご自宅に\n合った商品をお選びいただきます。", "商品のお選び"),
    ("申請", "福祉用具専門相談員が申請書を\n作成し、市町村へ申請します。", ""),
    ("承認", "市町村から承認がおりましたら、\nご連絡いたします。", ""),
    ("納品（お届け）", "新品の商品をご自宅へお届けし、\n使い方をご説明します。", "お受け取り"),
    ("集金\n（お支払い）", "納品後、商品代金のうち利用者負担額\n（1割・2割・3割）を集金いたします。", "お支払い"),
]
HOUSING_RULES = [
    "・工事は、**必ず市町村の許可がおりてから**始めます（許可前の工事は**介護保険の対象外**です）。",
    "・介護保険の対象となる工事費は、原則お一人様**20万円まで**です（超えた分は**全額自己負担**）。",
    "・要介護度が**3段階以上**あがった場合は、**もう一度20万円まで**利用できます（**1回限り**）。",
]
RESET_EXAMPLE = "例）要支援1で工事 → 要介護3　／　要支援2・要介護1 → 要介護4　／　要介護2 → 要介護5"
PURCHASE_RULE = "介護保険の対象は、1年間（4月～翌年3月）で**10万円分まで**です（超えた分は**全額自己負担**）。"
RATIO_NOTE = "自己負担の割合（1割・2割・3割）は、「介護保険負担割合証」でご確認いただけます。"
DEMO_TITLE = "◆ 備考：デモ機について"
# 特定福祉用具の対象（令和6年4月からの貸与・販売の選択制を含む）
ITEMS_TITLE = "◆ 介護保険で購入できる用具（特定福祉用具）"
ITEMS = [
    "・腰掛便座（ポータブルトイレ・補高便座など）　　・簡易浴槽　　・移動用リフトのつり具の部分",
    "・入浴補助用具（シャワーチェア・浴槽用手すり・浴槽台・入浴台・すのこ・入浴用介助ベルト）",
    "・自動排泄処理装置の交換可能部品　　・排泄予測支援機器（尿のたまり具合を知らせる機器）",
    "・レンタルか購入かを選べる用具：固定用スロープ、歩行器（歩行車を除く）、\n"
    "　単点杖（松葉づえを除く）、多点杖",
]
# 同じ種類（同じ項目）の用具は2度購入できない。破損や身体状況の大きな変化などは特例
SAME_KIND = ("※同じ種類の用具は、**2度購入できません**。\n"
             "　ただし、破損や身体状況が大きく変わった場合などは、**特例で再度購入できることがあります**。")

HOUSING = {
    "title": "介護保険　住宅改修の流れ",
    "subtitle": "手すりの取り付けや段差の解消などの工事を、介護保険を使って行う流れです。",
    "sizes": {"title": 22, "num": 18, "step": 14, "desc": 12.5, "ask": 11.5, "phase": 12,
              "note": 11, "demo": 12, "min_step_h": 43, "arrow_h": 15, "badge_h": 26},
    "steps": HOUSING_STEPS,
    # 手順4と5の間に「申請から許可まで」の目安日数を表示
    "badges": {3: ("housing_days", "申請から許可までの目安")},
    "phases": [("工事前の準備", [0, 1, 2]), ("申請・許可", [3, 4]), ("工事・お支払い", [5, 6, 7])],
    "notes": HOUSING_RULES + [
        "　" + RESET_EXAMPLE,
        "・" + RATIO_NOTE,
        "・お支払いの例：工事費10万円で1割負担の方は1万円（2割なら2万円、3割なら3万円）",
        ("days_note", "housing_days", "申請から許可までの日数"),
    ],
}

PURCHASE = {
    "title": "介護保険　特定福祉用具購入の流れ",
    "subtitle": "入浴や排せつに使う用具（シャワーチェア・ポータブルトイレなど）を、介護保険で購入する流れです。",
    "sizes": {"title": 22, "num": 18, "step": 14, "desc": 12.5, "ask": 11.5, "phase": 11.5,
              "note": 11, "demo": 12, "min_step_h": 48, "arrow_h": 15, "badge_h": 20},
    "steps": PURCHASE_STEPS[:4] + [("集金（お支払い）",) + PURCHASE_STEPS[4][1:]],
    "items": (ITEMS_TITLE, ITEMS + [SAME_KIND]),   # 購入できる用具の枠の最後に、2度購入できない旨
    "ask": False,   # 「利用者様にお願いすること」の欄は付けない
    # 手順2と3の間（設定シートで日数を入れたときだけ表示）
    "badges": {1: ("purchase_days", "申請から承認までの目安")},
    "phases": [("準備", [0]), ("申請・承認", [1, 2]), ("お届け・お支払い", [3, 4])],
    "demo": (DEMO_TITLE,
             "商品によっては、デモ機（お試し用の機器）をご用意できる場合があります。\n"
             "必要に応じて、新品をお届けするまでの間、**デモ機を置いてお使いいただけます**。\n"
             "ご希望の際は、担当者にお気軽にご相談ください。\n"
             # デモ機は時期によって出払っていることがある（補足。強調はしない）
             "※時期によっては出払っていることがあり、その場合は準備ができ次第お届けします。"),
    "notes": [
        "・" + PURCHASE_RULE,
        "・" + RATIO_NOTE,
        "・お支払いの例：商品代金2万円で1割負担の方は2,000円（2割なら4,000円、3割なら6,000円）",
        ("days_note", "purchase_days", "申請から承認までの日数"),
    ],
}


# ---- A4縦1枚の流れ（1種類） ---------------------------------------------------
# A:左余白 B:段階 C:すき間 D:番号 E:手順 F:内容 G:利用者様にお願いすること H:右余白
# 「お願いすること」の欄がない流れは、G を右余白にして F（内容）を広げる
COL_PX_ASK = {"A": 11, "B": 38, "C": 8, "D": 40, "E": 160, "F": 342, "G": 125, "H": 11}
COL_PX_NOASK = {"A": 11, "B": 38, "C": 8, "D": 40, "E": 160, "F": 467, "G": 11}
B, C, D, E, F, G = 2, 3, 4, 5, 6, 7


# ---- 設定シート ---------------------------------------------------------------
def build_settings(ws, keys, targets, print_line, ref_lines):
    ws.sheet_view.showGridLines = False
    widths = {"A": 2, "B": 54, "C": 33, "D": 80}
    for col, w in widths.items():
        ws.column_dimensions[col].width = w
    ws.row_dimensions[1].height = 8

    c = merge(ws, 2, 2, 2, 4)
    c.value = "設定（黄色のセルを編集してください）"
    c.font = font(15, True, TEAL)
    ws.row_dimensions[2].height = 28
    for r, text in [(3, f"ここに入力した内容は、{targets}に自動で反映されます。"),
                    (4, "※ 手順の名前や説明文は、各ページのセルをクリックして直接書き換えることができます。")]:
        c = merge(ws, r, 2, r, 4)
        c.value = text
        c.font = font(11, False, SUB)
        ws.row_dimensions[r].height = 19
    ws.row_dimensions[5].height = 8

    for col, text in zip("BCD", ["項目", "入力欄", "説明・入力例"]):
        c = ws[f"{col}6"]
        c.value = text
        c.font = font(11, True, WHITE)
        c.fill = fill(TEAL)
        c.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[6].height = 22

    edge = side(NOTE_LINE)
    days_cells = []
    for i, key in enumerate(keys):
        r = 7 + i
        label, value, note = SETTING_DEFS[key]
        cb, cc, cd = ws[f"B{r}"], ws[f"C{r}"], ws[f"D{r}"]
        cb.value, cc.value, cd.value = label, (value or None), note
        cb.font = font(11, True, TEXT)
        cc.font = font(12, True, "1A1A1A")
        cd.font = font(10.5, False, SUB)
        cc.fill = fill(FIXED_FILL if key in FIXED_KEYS else INPUT_FILL)
        for cell in (cb, cc, cd):
            cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True, indent=1)
            cell.border = Border(left=edge, right=edge, top=edge, bottom=edge)
        cc.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        # 説明文の行数に合わせて行の高さを決める（D列の幅で折り返しを計算）
        n = max(count_lines(note, 10.5, False, widths["D"] * 7 - INDENT_PX),
                count_lines(label, 11, True, widths["B"] * 7 - INDENT_PX))
        ws.row_dimensions[r].height = max(24, round(need_height(n, 10.5, 9), 1))
        if key in DAYS_KEYS:
            days_cells.append(cc.coordinate)

    if days_cells:
        dv = DataValidation(type="list", formula1='"1週間～10日,約1週間,約2週間,10日～2週間,2～3週間"',
                            allow_blank=True, showErrorMessage=False, showInputMessage=True,
                            promptTitle="日数の目安", prompt="一覧から選ぶか、直接入力できます。\n例）1週間～10日")
        ws.add_data_validation(dv)
        for coord in days_cells:
            dv.add(coord)

    r0 = 7 + len(keys) + 1
    blocks = [("印刷について", [print_line,
                              "・文章を増やして1枚に収まらなくなった場合は、自動的に縮小して1枚に印刷されます。"]),
              ("参考：資料に記載している制度の内容", ref_lines)]
    last = r0
    for head, lines in blocks:
        c = merge(ws, r0, 2, r0, 4)
        c.value = head
        c.font = font(12, True, TEAL)
        ws.row_dimensions[r0].height = 22
        for k, text in enumerate(lines, start=1):
            c = merge(ws, r0 + k, 2, r0 + k, 4)
            c.value = text
            c.font = font(10.5, False, TEXT)
            c.alignment = Alignment(vertical="center", wrap_text=True)
            ws.row_dimensions[r0 + k].height = 18
            last = r0 + k
        r0 = last + 2

    ws.print_area = f"B2:D{last + 1}"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.page_margins = PageMargins(left=0.5, right=0.5, top=0.6, bottom=0.6)


REF_HOUSING = [
    "・住宅改修：介護保険の対象となる工事費は、原則お一人様20万円まで（転居した場合は、転居後の住宅で再度20万円まで）。",
    "・住宅改修：最初の工事のときより要介護度が3段階以上あがった場合は、1回に限り再度20万円まで利用できます。",
    "　（要支援2と要介護1は同じ段階。例：要支援1→要介護3、要支援2・要介護1→要介護4、要介護2→要介護5）",
]
REF_PURCHASE = ["・特定福祉用具購入：介護保険の対象となる購入額は、1年度（4月1日～翌年3月31日）につき10万円まで。"]
REF_COMMON = [
    "・どちらも、自己負担は「介護保険負担割合証」に記載の割合（1割・2割・3割）。限度額を超えた分は全額自己負担。",
    "・手続きの細かな流れや審査の日数は、市町村によって異なる場合があります。",
]
REF_DAYS = ["・「1週間～10日」は作成時にお聞きした目安（初期値）です。事業所や市町村に合わせて変更してください。"]


def inject_cached_values(path, cached, sheet_titles):
    """数式セルに計算結果を書き込む（Excelのプレビューや保護ビューでも文字が表示されるように）。"""
    tmp = path + ".tmp"
    files = {f"xl/worksheets/sheet{i}.xml": t for i, t in enumerate(sheet_titles, start=1)}
    with zipfile.ZipFile(path) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            title = files.get(item.filename)
            if title in cached:
                xml = data.decode("utf-8")
                for coord, value in cached[title].items():
                    m = re.search(r'<c r="%s"([^>]*)>(.*?)</c>' % coord, xml, re.S)
                    assert m and "<f>" in m.group(2), f"{title}!{coord} の数式が見つかりません"
                    attrs = re.sub(r'\s+t="[^"]*"', "", m.group(1)) + ' t="str"'
                    inner = re.sub(r"<v\s*/>|<v>.*?</v>", "", m.group(2), flags=re.S)
                    inner += f"<v>{escape(value)}</v>"
                    xml = xml[:m.start()] + f'<c r="{coord}"{attrs}>{inner}</c>' + xml[m.end():]
                data = xml.encode("utf-8")
            zout.writestr(item, data)
    os.replace(tmp, path)


def make_book(path, title, sheets, keys, targets, print_line, ref_lines):
    """sheets: [(シート名, タブ色, 作成関数)]。最後に「設定」シートを付ける。"""
    book = Book()
    refs = make_refs(keys)
    wb = Workbook()
    reports = {}
    for i, (name, tab, builder) in enumerate(sheets):
        ws = wb.active if i == 0 else wb.create_sheet(name)
        ws.title = name
        ws.sheet_properties.tabColor = tab
        reports[name] = builder(book, ws, refs)
    ws_set = wb.create_sheet(SETTING)
    ws_set.sheet_properties.tabColor = "E07B00"
    build_settings(ws_set, keys, targets, print_line, ref_lines)
    wb.properties.title = title
    wb.properties.creator = "福祉用具専門相談員"
    wb.active = 0
    wb.save(path)
    inject_cached_values(path, book.cached, [s[0] for s in sheets] + [SETTING])
    return reports, book.cached
