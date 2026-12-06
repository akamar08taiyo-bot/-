"""営業所と担当者：「設定」シートの中の営業所フィルターで営業所を選ぶと、住所・TEL・FAX・担当者が資料に自動で入る仕組み。

「設定」シートの「営業所と担当者」の部分は、1つの営業所につき10行（担当者を縦に10人まで）の表。
見出しの「営業所名」にフィルター（▼）が付いていて、営業所を1つ選ぶと、その営業所の担当者だけが縦に表示される。
いま表示されている営業所（＝選ばれている営業所）を数式で読み取り、資料の連絡先に使う。
担当者を入力できるのは、選ばれている営業所の行だけ（ほかの営業所の行は、入力を止めて灰色にする）。
資料に出す担当者も、表の上の欄（▼）で選ぶ（はじめは、その営業所の1人目）。
営業所の一覧は、社内の「価格改定・休暇案内 作成ツール」の営業所マスター（19営業所）と同じ内容。
"""
import os

from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.filters import FilterColumn
from openpyxl.worksheet.page import PageMargins
from openpyxl.worksheet.properties import PageSetupProperties

import build_all as ba

LIST_SHEET = "設定"                    # 営業所と担当者の表は、「設定」シートの中に置く
COMPANY = "太陽シルバーサービス株式会社"
BLANK = "＿＿＿＿＿＿"            # 担当者・携帯が空のときに出す、手書き用の下線

# (営業所名, 郵便番号, 住所, TEL, FAX)
OFFICES = [
    ("小倉営業所", "802-0011", "福岡県北九州市小倉北区重住3丁目11-21", "093-952-1616", "093-952-1627"),
    ("小倉南営業所", "800-0226", "福岡県北九州市小倉南区田原新町1丁目3-34", "093-474-5670", "093-474-5671"),
    ("八幡西営業所", "807-0815", "福岡県北九州市八幡西区本城東2丁目4-8", "093-603-3512", "093-601-3593"),
    ("八幡東営業所", "805-0033", "福岡県北九州市八幡東区山路松尾町14-6", "093-654-8515", "093-654-8516"),
    ("行橋営業所", "824-0043", "福岡県行橋市大字流末1327番地", "0930-26-9640", "0930-26-9641"),
    ("田川営業所", "826-0042", "福岡県田川市大字川宮1200番地", "0947-44-1895", "0947-44-2372"),
    ("飯塚営業所", "820-0081", "福岡県飯塚市枝国510番地7", "0948-52-6360", "0948-52-6362"),
    ("福岡南営業所", "816-0912", "福岡県大野城市御笠川2丁目10-15", "092-504-9810", "092-504-9811"),
    ("福岡西営業所", "814-0032", "福岡県福岡市早良区小田部4丁目11-31", "092-833-0131", "092-833-0132"),
    ("福岡東営業所", "812-0064", "福岡県福岡市東区松田3丁目25-2", "092-627-1150", "092-627-1151"),
    ("久留米営業所", "838-0141", "福岡県小郡市小郡97番地19　オフィスパレア小郡Ⅰ（2号室＋3号室）", "0942-72-8822", "0942-72-8833"),
    ("大牟田営業所", "837-0924", "福岡県大牟田市大字歴木446-1", "0944-59-1488", "0944-59-1481"),
    ("佐賀営業所", "849-0937", "佐賀県佐賀市鍋島5丁目4-15", "0952-34-1224", "0952-34-1225"),
    ("長崎営業所", "851-0122", "長崎県長崎市界2丁目2番4号", "095-834-0535", "095-834-0536"),
    ("大村営業所", "856-0844", "長崎県大村市溝陸町643-1", "0957-49-6222", "0957-49-6333"),
    ("壱岐営業所", "811-5117", "長崎県壱岐市郷ノ浦町田中触1078", "0920-47-9005", "0920-47-9006"),
    ("熊本営業所", "862-0945", "熊本県熊本市東区画図町大字下無田1432-22", "096-377-7630", "096-377-7631"),
    ("熊本北営業所", "861-5517", "熊本県熊本市北区鶴羽田1丁目10番7号", "096-341-5765", "096-341-5766"),
    ("大分営業所", "870-0953", "大分県大分市下郡東1-4-35", "097-504-8001", "097-504-8002"),
]
SPARES = ["予備1", "予備2"]            # 新しい営業所用（名前を書き換えて使う）
# はじめに表示する営業所：一覧のいちばん上（小倉営業所）。説明用の画像を作るときだけ、環境変数で変えられる
DEFAULT_BRANCH = os.environ.get("LIST_DEFAULT") or OFFICES[0][0]
# はじめから入れておく担当者（営業所ごと。上から順に並ぶ）
STAFF = {
    # 例）"行橋営業所": [("名前", "携帯番号"), ...]　※公開リポジトリのため、ここには入れていない。使うときに入れる
}
ALL_STAFF = [s for members in STAFF.values() for s in members]

SLOTS = 10                             # 1つの営業所に入れられる担当者の数（縦に10行）
BLOCKS = [o[0] for o in OFFICES] + SPARES
# 列：B 営業所名（フィルター）｜C No.｜D 担当者名｜E 携帯｜F すき間｜G 郵便番号｜H 住所｜I TEL｜J FAX｜L 表示中の目印（非表示）
COL = dict(name="B", no="C", staff="D", phone="E", zip="G", addr="H", tel="I", fax="J", flag="L")
FILTER_COLS = "BCDEFGHIJKL"            # フィルターの範囲（並べ替えをされても、行がまとまって動くように表の全部の列を入れる）
# 列の幅（設定シート全体で使う）：この書体は数字の幅が広いので、Excelの列幅で番号が枠に収まる幅にする
WIDTHS = {"A": 2, "B": 19, "C": 6, "D": 20, "E": 25, "F": 2, "G": 17, "H": 58, "I": 23, "J": 23, "K": 2, "L": 4}
STAFF_NAME = "担当者一覧"               # 「資料に出す担当者」の一覧に使う名前（選んだ営業所の担当者だけを並べる）
INSTR_ROWS = 4                         # 説明の行数（①②③と※）


def on_list(cell):
    """設定シートのセルを、ほかのシートから指す書き方。"""
    return f"'{LIST_SHEET}'!{cell}"


def place(top):
    """「営業所と担当者」の部分を、設定シートの top 行（小見出し）から下に置く。数式を作る前に呼んで、行の位置を決める。"""
    global TOP, SEL_ROW, STAFF_ROW, HEAD_ROW, FIRST, LAST, SEL_CELL, PICK_CELL, PHONE_CELL, EFF_CELL
    global BRANCH_REF, STAFF_REF, PHONE_REF
    TOP = top
    SEL_ROW = top + INSTR_ROWS + 1         # 「選ばれている営業所」の行
    STAFF_ROW = SEL_ROW + 1                # 「資料に出す担当者」の行
    HEAD_ROW = STAFF_ROW + 2               # 表の見出し（フィルター）の行
    FIRST = HEAD_ROW + 1                   # 表の最初の行
    LAST = FIRST + len(BLOCKS) * SLOTS - 1
    SEL_CELL = f"$D${SEL_ROW}"             # いま選ばれている営業所（フィルターで表示されている、いちばん上の行の営業所）
    PICK_CELL = f"$D${STAFF_ROW}"          # 資料に出す担当者（▼ で選ぶ欄。はじめは、その営業所の1人目）
    PHONE_CELL = f"$E${STAFF_ROW}"         # その担当者の携帯電話の番号（自動）
    EFF_CELL = f"${COL['flag']}${SEL_ROW}"  # 計算用（非表示の列）：資料に出す担当者。選んだ営業所の人でなければ、その営業所の1人目
    # 資料（ほかのシート）から参照するセル：選ばれている営業所、資料に出す担当者、その携帯番号
    BRANCH_REF, STAFF_REF, PHONE_REF = on_list(SEL_CELL), on_list(EFF_CELL), on_list(PHONE_CELL)


place(13)   # 仮の位置（ファイルを作る側が、設定シートの並びに合わせて呼び直す）


# ---- Python側（数式の計算結果を先に入れておくため） ----------------------------------
def office(name):
    for o in OFFICES:
        if o[0] == name:
            return dict(name=o[0], zip=o[1], address=o[2], tel=o[3], fax=o[4])
    return dict(name=name, zip="", address="", tel="", fax="")


def first_staff_value(branch):
    staff = STAFF.get(branch, [])
    return staff[0][0] if staff else ""


def phone_value(branch, name):
    return dict(STAFF.get(branch, [])).get(name, "")


def address_value(branch):
    o = office(branch)
    return (f"〒{o['zip']}　" if o["zip"] else "") + o["address"]


# ---- 数式（セルの中に書く式の部品） -------------------------------------------------
def rng(key):
    c = COL[key]
    return f"'{LIST_SHEET}'!${c}${FIRST}:${c}${LAST}"


def idx(branch):
    """その営業所の、いちばん上の行（表の中で何行目か）。"""
    return f"MATCH({branch},{rng('name')},0)"


def field(branch, key):
    """選んだ営業所の値（key：zip・addr・tel・fax・staff）。その営業所のいちばん上の行から取る（見つからなければ空）。"""
    return f'IFERROR(INDEX({rng(key)},{idx(branch)})&"","")'


def address(branch):
    z = field(branch, "zip")
    return f'IF({z}="","","〒"&{z}&"　")&{field(branch, "addr")}'


def first_staff(branch):
    return field(branch, "staff")


def block(branch):
    """その営業所の担当者名が入っている範囲（縦に SLOTS 行）。"""
    return f"INDEX({rng('staff')},{idx(branch)}):INDEX({rng('staff')},{idx(branch)}+{SLOTS - 1})"


def phone_of(branch, name):
    """選んだ営業所の担当者の中から name を探して、その携帯番号（名前のすぐ右）を返す。"""
    return f'IFERROR(INDEX({rng("phone")},{idx(branch)}-1+MATCH({name},{block(branch)},0))&"","")'


def staff_name(refs=None):
    """資料に出す担当者名（このシートの計算用セル）。選んだ営業所の担当者ならその人、そうでなければ1人目。"""
    return STAFF_REF


def staff_phone(refs=None):
    """資料に出す携帯番号（このシートの「資料に出す担当者」の右のセル）。いつも、表に登録してある番号。"""
    return PHONE_REF


def effective_staff(branch, staff):
    """staff が、選んだ営業所の担当者ならその名前。空欄や、ほかの営業所の人のときは、その営業所の1人目。
    （営業所を変えたあとに、前の営業所の担当者が残っていても、資料には出さない）"""
    return f'IF(AND({staff}<>"",ISNUMBER(MATCH({staff},{block(branch)},0))),{staff},{first_staff(branch)})'


def or_blank(expr):
    return f'IF({expr}="","{BLANK}",{expr})'


def staff_list_formula(branch_abs):
    """「資料に出す担当者」の一覧：選んだ営業所の、入力してある担当者だけ（上から順に、入力してある人数ぶん）。"""
    top = f"'{LIST_SHEET}'!${COL['staff']}${FIRST}"
    rows = f"OFFSET({top},{idx(branch_abs)}-1,0,{SLOTS},1)"
    return f'OFFSET({top},{idx(branch_abs)}-1,0,MAX(1,COUNTIF({rows},"?*")),1)'


# ---- 「営業所・担当者リスト」シート ---------------------------------------------------
def apply_filter(ws, names):
    """営業所フィルターを、names の営業所だけを表示する状態にする（None＝絞り込みなしで、全部を表示）。
    ▼ のボタンは「営業所名」の見出しだけに出す（ほかの列のボタンは隠す）。"""
    n = COL["name"]
    ws.auto_filter.ref = f"{FILTER_COLS[0]}{HEAD_ROW}:{FILTER_COLS[-1]}{LAST}"
    ws.auto_filter.filterColumn = []
    if names is not None:
        ws.auto_filter.add_filter_column(FILTER_COLS.index(n), list(names))
    for i, col in enumerate(FILTER_COLS):
        if col != n:
            ws.auto_filter.filterColumn.append(FilterColumn(colId=i, hiddenButton=True))
    for b, name in enumerate(BLOCKS):
        for k in range(SLOTS):
            ws.row_dimensions[FIRST + b * SLOTS + k].hidden = names is not None and name not in names


def build_office_section(ws, where_text):
    """「設定」シートの中の「営業所と担当者」の部分（TOP 行から下）を作る。列の幅（WIDTHS）は、設定シートを作る側で入れておく。
    where_text：選んだ内容が資料のどこに出るかの説明（資料ごとに違う）。
    戻り値：数式セルに先に入れておく表示値 {セル: 値}。"""
    wb = ws.parent
    ws.column_dimensions[COL["flag"]].hidden = True
    cache = {}
    n, f = COL["name"], COL["flag"]

    c = ba.merge(ws, TOP, 2, TOP, 10)
    c.value = "営業所と担当者"
    c.font = ba.font(13, True, ba.TEAL)
    c.alignment = Alignment(horizontal="left", vertical="center")
    ws.row_dimensions[TOP].height = 24
    lines = ["① 下の「営業所名」の ▼ を押して、自分の営業所だけにチェックを入れます（はじめに「すべて選択」のチェックを外します）。",
             f"② 黄色のセルに、上から順に、担当者の名前と携帯電話の番号を入力します（{SLOTS}人まで）。入力できるのは、選んだ営業所の担当者だけです。",
             "③ 「資料に出す担当者」を ▼ から選びます（はじめは、いちばん上の人）。選んだ営業所の住所・TEL・FAXと担当者が、" + where_text,
             f"※ 新しい営業所は、▼ で「{SPARES[0]}」を選び、営業所名・住所・TEL・FAXを書き換えます。"]
    assert len(lines) == INSTR_ROWS
    for k, text in enumerate(lines, start=1):
        r = TOP + k
        c = ba.merge(ws, r, 2, r, 10)
        c.value = text
        c.font = ba.font(10 if text.startswith("※") else 11, False, ba.SUB)
        c.alignment = Alignment(horizontal="left", vertical="center")
        ws.row_dimensions[r].height = 19

    def lock(cell, title, message):
        """自動で入るセル：うっかり書き換えないように、入力を止める。"""
        dv = DataValidation(type="custom", formula1="FALSE", allow_blank=False, showErrorMessage=True, errorStyle="stop",
                            errorTitle=title, error=message)
        ws.add_data_validation(dv)
        dv.add(cell.coordinate)

    # いま選ばれている営業所：フィルターで表示されている行のうち、いちばん上の行の営業所（数式で読み取る）
    c = ba.merge(ws, SEL_ROW, 2, SEL_ROW, 3)
    c.value = "選ばれている営業所"
    c.font = ba.font(11, True, ba.TEAL)
    c.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    sel = ws[SEL_CELL.replace("$", "")]
    sel.value = f'=IFERROR(INDEX(${n}${FIRST}:${n}${LAST},MATCH(1,${f}${FIRST}:${f}${LAST},0)),"")'
    cache[sel.coordinate] = DEFAULT_BRANCH
    sel.font = ba.font(13, True, "1A1A1A")
    sel.fill = ba.fill("FFC766")
    sel.alignment = Alignment(horizontal="center", vertical="center", shrink_to_fit=True)
    lock(sel, "自動で入ります", "営業所は、下の「営業所名」の ▼ で選んでください。")
    c = ba.merge(ws, SEL_ROW, 5, SEL_ROW, 10)   # 営業所が1つに絞られていないときだけ出る注意（ふだんは空）
    c.value = (f'=IF(SUMPRODUCT(${f}${FIRST}:${f}${LAST}*(${n}${FIRST}:${n}${LAST}<>{SEL_CELL}))>0,'
               '"　※ 2つ以上の営業所が表示されています。「営業所名」の ▼ で、1つだけ選んでください（入力できるのは、選ばれている営業所だけです）。","")')
    cache[c.coordinate] = ""
    c.font = ba.font(11, True, ba.RED)
    c.alignment = Alignment(horizontal="left", vertical="center", shrink_to_fit=True)
    ws.row_dimensions[SEL_ROW].height = 26

    # 資料に出す担当者：選んだ営業所の担当者から、▼ で選ぶ（はじめは、その営業所の1人目）。右に、その人の携帯番号（自動）
    staff_v = first_staff_value(DEFAULT_BRANCH)
    c = ba.merge(ws, STAFF_ROW, 2, STAFF_ROW, 3)
    c.value = "資料に出す担当者"
    c.font = ba.font(11, True, ba.TEAL)
    c.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    pick = ws[PICK_CELL.replace("$", "")]
    pick.value = "=" + first_staff(BRANCH_REF)
    cache[pick.coordinate] = staff_v
    pick.font = ba.font(13, True, "1A1A1A")
    pick.fill = ba.fill(ba.INPUT_FILL)
    pick.alignment = Alignment(horizontal="center", vertical="center", shrink_to_fit=True)
    wb.defined_names[STAFF_NAME] = DefinedName(STAFF_NAME, attr_text=staff_list_formula(BRANCH_REF))
    dv = DataValidation(type="list", formula1=STAFF_NAME, allow_blank=False, showErrorMessage=True, errorStyle="stop",
                        errorTitle="一覧から選んでください",
                        error="資料に出す担当者は、選んだ営業所の担当者から選んでください。\n担当者の追加は、下の表の黄色のセルで行います。",
                        showInputMessage=True, promptTitle="資料に出す担当者", prompt="▼ を押して、選んだ営業所の担当者から選びます。")
    ws.add_data_validation(dv)
    dv.add(pick.coordinate)
    # 計算用（非表示の列）：前の営業所の担当者名が残っていても、資料には、選んだ営業所の1人目を出す
    eff = ws[EFF_CELL.replace("$", "")]
    eff.value = "=" + effective_staff(BRANCH_REF, on_list(PICK_CELL))
    cache[eff.coordinate] = staff_v
    phone = ws[PHONE_CELL.replace("$", "")]
    phone.value = "=" + phone_of(BRANCH_REF, STAFF_REF)
    cache[phone.coordinate] = phone_value(DEFAULT_BRANCH, staff_v)
    phone.font = ba.font(12, True, "1A1A1A")
    phone.fill = ba.fill(ba.FIXED_FILL)
    # 左に少し空ける：左のセル（担当者）を選ぶと出る ▼ のボタンが、番号の頭に重ならないように
    phone.alignment = Alignment(horizontal="left", vertical="center", indent=2, shrink_to_fit=True)
    lock(phone, "自動で入ります", "携帯電話の番号は、下の表の黄色のセルで直してください。")
    edge0 = ba.side(ba.NOTE_LINE)
    for cell in (sel, pick, phone):
        cell.border = Border(left=edge0, right=edge0, top=edge0, bottom=edge0)
    stale = f'AND({PICK_CELL}<>"",{EFF_CELL}<>{PICK_CELL})'   # 選んだ担当者が、選んだ営業所の人ではない
    hint = "← 担当者は ▼ から選べます（携帯電話の番号は、自動で入ります）。"
    c = ba.merge(ws, STAFF_ROW, 7, STAFF_ROW, 10)            # ふだんは選び方の説明。前の営業所の人が残っているときは注意
    c.value = f'=IF({stale},"※ この担当者は、選んだ営業所の担当者ではありません。▼ から選び直してください。","{hint}")'
    cache[c.coordinate] = hint
    c.font = ba.font(11, False, ba.SUB)
    c.alignment = Alignment(horizontal="left", vertical="center", shrink_to_fit=True)
    red = Font(bold=True, color="FF" + ba.RED)
    ws.conditional_formatting.add(c.coordinate, FormulaRule(formula=[stale], stopIfTrue=True, font=red))
    ws.conditional_formatting.add(pick.coordinate, FormulaRule(formula=[stale], stopIfTrue=True, font=red, fill=ba.fill("FFE1DC")))
    ws.row_dimensions[STAFF_ROW].height = 26
    ws.row_dimensions[STAFF_ROW + 1].height = 8

    edge = ba.side(ba.NOTE_LINE)
    box = Border(left=edge, right=edge, top=edge, bottom=edge)
    heads = [("name", "営業所名", ba.TEAL), ("no", "No.", ba.TEAL), ("staff", "担当者名", ba.TEAL),
             ("phone", "携帯電話の番号", ba.TEAL), ("zip", "郵便番号", ba.TEAL2), ("addr", "住所", ba.TEAL2),
             ("tel", "TEL", ba.TEAL2), ("fax", "FAX", ba.TEAL2)]
    for key, text, color in heads:
        c = ws[f"{COL[key]}{HEAD_ROW}"]
        c.value = text
        c.font = ba.font(11, True, ba.WHITE)
        c.fill = ba.fill(color)
        # 「営業所名」は左寄せ（右端に ▼ のボタンが出るため）
        c.alignment = Alignment(horizontal="left" if key == "name" else "center", vertical="center",
                                indent=1 if key == "name" else 0)
        c.border = box
    ws.row_dimensions[HEAD_ROW].height = 24

    def put(coord, value, bold=False, editable=True, align="left", text=True):
        c = ws[coord]
        c.value = value
        if text:
            c.number_format = "@"   # 郵便番号・電話番号の先頭の0が消えないよう、文字として扱う
        c.font = ba.font(11, bold, "1A1A1A" if editable else "8A9698")
        c.fill = ba.fill(ba.INPUT_FILL if editable else ba.FIXED_FILL)
        c.alignment = Alignment(horizontal=align, vertical="center", indent=1 if align == "left" else 0, shrink_to_fit=True)
        c.border = box
        return c

    # 入力できるのは、選ばれている営業所の行だけ（2つ以上の営業所が表示されていても、ほかの営業所の行には入力できない）
    own = f"${n}{FIRST}={SEL_CELL}"            # この行の営業所が、選ばれている営業所と同じ
    only = DataValidation(type="custom", formula1=own, allow_blank=False, showErrorMessage=True, errorStyle="stop",
                          errorTitle="選んだ営業所だけ入力できます",
                          error="入力できるのは、「選ばれている営業所」の行だけです。\n「営業所名」の ▼ で、営業所を1つだけ選んでください。")
    ws.add_data_validation(only)
    only.add(f"{COL['staff']}{FIRST}:{COL['phone']}{LAST}")
    only.add(f"{COL['zip']}{FIRST}:{COL['fax']}{LAST}")
    fixed = DataValidation(type="custom", formula1="FALSE", allow_blank=False, showErrorMessage=True, errorStyle="stop",
                           errorTitle="ここには入力できません",
                           error="営業所名を直すときは、その営業所のいちばん上の行（黄色のセル）を直します。")
    ws.add_data_validation(fixed)
    fixed.add(f"{COL['no']}{FIRST}:{COL['no']}{LAST}")

    for b, name in enumerate(BLOCKS):
        r0 = FIRST + b * SLOTS
        o = office(name)
        staff = STAFF.get(name, [])
        fixed.add(f"{n}{r0 + 1}:{n}{r0 + SLOTS - 1}")   # 2行目から下の営業所名（すぐ上の行と同じ、という式）
        for k in range(SLOTS):
            r = r0 + k
            if k == 0:   # 営業所のいちばん上の行：営業所名と、住所・TEL・FAX（黄色＝入力できる）
                put(f"{n}{r}", name, bold=True)
                for key, value in (("zip", o["zip"]), ("addr", o["address"]), ("tel", o["tel"]), ("fax", o["fax"])):
                    put(f"{COL[key]}{r}", value or None)
            else:        # 2行目から：営業所名は、すぐ上の行と同じ（フィルターのため。入力はしない）
                put(f"{n}{r}", f"={n}{r - 1}", editable=False, text=False)
                cache[f"{n}{r}"] = name
            put(f"{COL['no']}{r}", k + 1, editable=False, align="center", text=False)
            person = staff[k] if k < len(staff) else (None, None)
            put(f"{COL['staff']}{r}", person[0], bold=True)
            put(f"{COL['phone']}{r}", person[1])
            ws[f"{f}{r}"] = f"=SUBTOTAL(103,${n}{r})"   # この行が表示されていれば1、フィルターで隠れていれば0
            ws.row_dimensions[r].height = 20

    # 選ばれていない営業所の行（2つ以上の営業所を表示したとき）は、灰色にして、入力できないことを見せる
    other = f"${n}{FIRST}<>{SEL_CELL}"
    grey = dict(stopIfTrue=False, fill=ba.fill(ba.FIXED_FILL), font=Font(color="FF8A9698"))
    ws.conditional_formatting.add(f"{COL['staff']}{FIRST}:{COL['phone']}{LAST}", FormulaRule(formula=[other], **grey))
    top_row = f"AND({other},${COL['no']}{FIRST}=1)"    # 営業所名と住所・TEL・FAXは、いちばん上の行だけ
    ws.conditional_formatting.add(f"{n}{FIRST}:{n}{LAST}", FormulaRule(formula=[top_row], **grey))
    ws.conditional_formatting.add(f"{COL['zip']}{FIRST}:{COL['fax']}{LAST}", FormulaRule(formula=[top_row], **grey))

    # 営業所フィルター：「営業所名」の見出しに ▼ を付け、はじめは、いちばん上の営業所（小倉営業所）だけを表示しておく
    apply_filter(ws, [DEFAULT_BRANCH])
    return cache
