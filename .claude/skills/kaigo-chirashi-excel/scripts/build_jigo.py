#!/usr/bin/env python3
"""介護保険「特定福祉用具購入の流れ」のうち、購入したあとに申請する地域
（福岡県介護保険広域連合・北九州市・福岡市など）向けの版をExcelで作成する。

build_all.py の部品（書式・文字幅の計測・設定シート・数式の計算結果の埋め込み）を使う。
使い方: python3 build_jigo.py 出力フォルダ
"""
import os
import sys

from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Border
from openpyxl.worksheet.datavalidation import DataValidation

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_all as ba  # noqa: E402

# ---- 設定シートに「保険者名」を追加 ---------------------------------------------
ba.SETTING_DEFS["insurer"] = (
    "保険者名（お住まいの市町村など）", "",
    "上の説明文と、手順4（申請先）に表示されます。\n空欄の場合は「市町村」と表示されます。\n"
    "例）北九州市／福岡市／豊前市（福岡県介護保険広域連合）")
ba.DEFAULTS["insurer"] = ""
KEYS = ["insurer", "office", "staff", "tel"]
LONG_INSURER = "豊前市（福岡県介護保険広域連合）"   # 行の高さは長い名前で計算しておく

# ---- 内容（「**」で囲んだ部分が赤字） -------------------------------------------
TITLE = "介護保険　特定福祉用具購入の流れ（購入後に申請）"
SUB_HEAD = "入浴や排せつに使う用具（シャワーチェア・ポータブルトイレなど）を、介護保険で購入する流れです。"
SUB_BLANK = "購入したあとに申請する地域（福岡県介護保険広域連合・北九州市・福岡市など）の場合です。"


def sub_tail(name):
    return f"{name}では、商品を購入したあとに申請します。"


# 申請先の長さで折り返し位置が変わるため、2文目は改行して独立させる（句点だけが次の行に残らないように）
APPLY_HEAD = "購入後、福祉用具専門相談員が"
APPLY_TAIL = "へ申請します。"
APPLY_NOTE = "※利用者様が窓口へ行く必要はありません。"

# デモ機は必ず使うものではないため、商品選びの中で「必要に応じて」お貸しする
STEPS = [
    ("商品選び", "カタログをお見せして、お体の状態やご自宅に\n合った商品をお選びいただきます。\n"
             "必要に応じて、デモ機（お試し用）をお貸しします。", ""),
    ("お見積もり・\nご説明", "お見積書をお作りし、商品の内容と金額を\nご説明します。", ""),
    ("ご購入\n（お支払い）", "新品の商品をお届けし、使い方をご説明します。\n販売計画書・販売契約書などにご署名をいただき、\n"
                       "代金は、利用者負担額（1割・2割・3割）\nだけをお支払いください。", ""),
    # 最後の手順（申請）は設定シートの保険者名を使う数式に置き換え、行の高さは長い保険者名で計算し直す
    ("購入後の申請", APPLY_HEAD + "市町村" + APPLY_TAIL + "\n" + APPLY_NOTE, ""),
]
APPLY_NO = len(STEPS)

NOTES = [
    "・" + ba.PURCHASE_RULE,
    "・" + ba.RATIO_NOTE,
    "・お支払いの例：商品代金2万円で1割負担の方は2,000円（2割なら4,000円、3割なら6,000円）",
    "・残りの代金（9割・8割・7割）は、申請のあとに介護保険から事業所へ支払われます。",
    "・購入後の審査で介護保険の対象外となった場合は、**残りの代金もお支払いいただく**ことになります。\n"
    "　そうならないよう、購入の前にケアマネージャー様と一緒に、対象になるかを確認します。",
    "・**入院中や、施設に入所中の方は、介護保険で購入できません。**",
    "・申請のため、書類へのご署名や、お届けした商品の写真撮影にご協力をお願いします。",
    "・生活保護を受けている方は、購入の前に担当のケースワーカーへの確認が必要です。",
    # デモ機は時期によって出払っていることがある（補足。強調はしない）
    "・デモ機は時期によって出払っていることがあり、その場合は準備ができ次第お貸しします。",
]

SPEC = {
    "title": TITLE,
    "subtitle": SUB_HEAD + sub_tail(LONG_INSURER),   # 行の高さの計算用（後で数式に置き換える）
    "sizes": {"title": 20, "num": 18, "step": 14, "desc": 12.5, "ask": 11.5, "phase": 11.5,
              "note": 11, "demo": 12, "min_step_h": 44, "arrow_h": 15, "badge_h": 20},
    "steps": STEPS,
    "items": (ba.ITEMS_TITLE, ba.ITEMS + [ba.SAME_KIND]),
    "ask": False,
    "badges": {},
    "phases": [("ご購入の前", [0, 1]), ("ご購入", [2]), ("申請", [3])],
    "notes": NOTES,
}


def find_step_row(ws, no):
    for r in range(1, ws.max_row + 1):
        if ws.cell(r, ba.D).value == no:
            return r
    raise AssertionError(f"手順{no}の行が見つかりません")


def build_sheet(book, ws, refs):
    # タイトルが1行に収まること
    title_w = sum(ba.COL_PX_NOASK[k] for k in "BCDEF") - ba.INDENT_PX
    assert ba.count_lines(TITLE, SPEC["sizes"]["title"], True, title_w) == 1, "タイトルが1行に収まりません"
    report = ba.build_flow(book, ws, SPEC, refs)
    ref = refs["insurer"]

    # 説明文：保険者名が空欄なら一般的な文、入力すると「〇〇では、購入したあとに申請します」
    c = ws.cell(3, ba.B)
    blank_text = SUB_HEAD + SUB_BLANK
    width = sum(ba.COL_PX_NOASK[k] for k in "BCDEF") - ba.INDENT_PX
    n = max(ba.count_lines(t, 11, False, width) for t in (blank_text, SUB_HEAD + sub_tail(LONG_INSURER)))
    ws.row_dimensions[3].height = max(22, ba.need_height(n, 11, 8))
    book.set_formula(ws, c, f'="{SUB_HEAD}"&IF({ref}="","{SUB_BLANK}",{ref}&"では、商品を購入したあとに申請します。")',
                     blank_text)
    c.comment = Comment("この文は「設定」シートの保険者名から自動で作られます。", "説明資料")
    c.comment.width, c.comment.height = 240, 50

    # 最後の手順（申請）：申請先に保険者名を表示（空欄なら「市町村」）
    ra = find_step_row(ws, APPLY_NO)
    c = ws.cell(ra, ba.F)
    book.set_formula(ws, c, f'="{APPLY_HEAD}"&IF({ref}="","市町村",{ref})&"{APPLY_TAIL}"&CHAR(10)&"{APPLY_NOTE}"',
                     APPLY_HEAD + "市町村" + APPLY_TAIL + "\n" + APPLY_NOTE)
    sz, wf = SPEC["sizes"], ba.COL_PX_NOASK["F"] - ba.INDENT_PX
    assert ba.count_lines(APPLY_NOTE, sz["desc"], False, wf) == 1, "申請の手順の2文目が1行に収まりません"
    n_long = ba.count_lines(APPLY_HEAD + LONG_INSURER + APPLY_TAIL, sz["desc"], False, wf)
    assert n_long <= 2, "長い保険者名のとき、申請の手順の1文目が2行に収まりません"
    ws.row_dimensions[ra].height = round(max(ws.row_dimensions[ra].height, sz["min_step_h"],
                                             ba.need_height(n_long + 1, sz["desc"])), 1)
    c.comment = Comment("申請先は「設定」シートの保険者名から自動で表示されます（空欄なら「市町村」）。", "説明資料")
    c.comment.width, c.comment.height = 240, 60

    last = ws.max_row
    total = sum(ws.row_dimensions[x].height for x in range(2, last + 1))
    limit = round((29.7 - 2.1) / 2.54 * 72, 1)
    assert total <= limit, f"A4縦1枚に収まりません（{total:.1f}pt > {limit}pt）"
    return [("page height pt", round(total, 1), "limit", limit)]


# ---- 設定シート：参考の文が長くても切れないよう、行の高さを文の長さに合わせる ---------
_original_build_settings = ba.build_settings


def build_settings(ws, keys, targets, print_line, ref_lines):
    _original_build_settings(ws, keys, targets, print_line, ref_lines)
    width = (54 + 33 + 80) * 7 - 8
    for r in range(7 + len(keys) + 1, ws.max_row + 1):
        c = ws.cell(r, 2)
        if isinstance(c.value, str) and c.font.size == 10.5:
            c.alignment = Alignment(vertical="center", wrap_text=True)
            n = ba.count_lines(c.value, 10.5, False, width)
            ws.row_dimensions[r].height = max(18, round(ba.need_height(n, 10.5, 5), 1))
    # 保険者名は一覧から選ぶか、直接入力
    r = 7 + keys.index("insurer")
    dv = DataValidation(type="list", formula1='"北九州市,福岡市,福岡県介護保険広域連合"',
                        allow_blank=True, showErrorMessage=False, showInputMessage=True,
                        promptTitle="保険者名", prompt="一覧から選ぶか、直接入力できます。\n例）豊前市（福岡県介護保険広域連合）")
    ws.add_data_validation(dv)
    dv.add(f"C{r}")


ba.build_settings = build_settings

REF_LINES = [
    "・この資料は、特定福祉用具を「購入したあとに申請する」保険者向けの流れです（受領委任払い：利用者様は1割・2割・3割だけをお支払い）。",
    "・作成時（2026年10月）に、各保険者のホームページで次の内容を確認しました。",
    "・北九州市：購入前に、利用者様と事業所の間で、保険給付分の受け取りを事業所に委任する手続きをします。"
    "購入後、区役所保健福祉課（介護保険担当）へ申請します。",
    "　必要書類：支給申請書（受領委任払用）、特定福祉用具概要書、パンフレット等、納品書の写し、"
    "領収書の写し（宛名は被保険者名、購入年月日入り）。委任日から2年を過ぎると時効になります。",
    "・福岡県介護保険広域連合：受領委任払いは、広域連合と契約した事業所だけが使えます。購入後に申請します。",
    "　必要書類：支給申請書、納品が確認できる日付入りの写真、パンフレット等（取扱説明書でも可）、"
    "領収書（事業者名・購入年月日入り）。",
    "　申請書は購入した月ごとに提出します。介護保険施設や病院に入所・入院中の方は利用できません。",
    "・福岡市：購入後に、区役所の福祉・介護保険課へ申請します。受領委任払いを使うときは、事業者の承諾が必要です。",
    "・共通：指定を受けた事業所から購入した用具だけが対象。1年度（4月～翌年3月）10万円まで。"
    "同じ種類は原則1回（破損や身体状況の大きな変化などは例外あり）。",
    "・様式や必要書類は変わることがあります。申請の前に、各保険者の最新の案内をご確認ください。",
]

if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    fname = "介護保険_特定福祉用具購入の流れ（購入後に申請）.xlsx"
    reports, cached = ba.make_book(
        os.path.join(out, fname), "介護保険 特定福祉用具購入の流れ（購入後に申請する地域）",
        [("特定福祉用具購入の流れ", "3A8F97", build_sheet)],
        KEYS, "「特定福祉用具購入の流れ」のページ",
        "・A4縦1枚に収まるように設定しています（ファイル → 印刷 で、そのまま印刷できます）。",
        REF_LINES)
    print("==", fname)
    for name, rep in reports.items():
        for row in rep:
            print("  ", name, row)
    print("   cached:", {k: list(v) for k, v in cached.items()})
