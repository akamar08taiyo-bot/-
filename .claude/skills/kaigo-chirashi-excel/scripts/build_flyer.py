#!/usr/bin/env python3
"""チラシ（TSS202610EBH001：自費ベッドレンタル／レンタル手すり）を、Excelの両面チラシにする。

  表：自費ベッドレンタルのご紹介（下に営業所の連絡先・担当者）
  裏：レンタル手すりシーン別事例・特定福祉用具一覧

元のPowerPoint（A4縦2枚）の文字・色・写真の位置をそのまま写し、1枚のシートに2ページを並べる。
担当者は、住宅改修・特定福祉用具の両面資料と同じく「担当者リスト」から選ぶ（携帯の番号も自動）。
使い方: python3 build_flyer.py 元のチラシ.pptx 出力フォルダ
　　　（元のPowerPointの代わりに、写真のフォルダ flyer_src/photos を指定してもよい）
"""
import io
import math
import os
import sys
import zipfile

from lxml import etree
from openpyxl.cell.rich_text import CellRichText, TextBlock
from openpyxl.cell.text import InlineFont
from openpyxl.comments import Comment
from openpyxl.drawing.image import Image as XLImage
from openpyxl.drawing.spreadsheet_drawing import AnchorMarker, OneCellAnchor
from openpyxl.drawing.xdr import XDRPositiveSize2D
from openpyxl.styles import Alignment, Border
from openpyxl.styles.colors import Color
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.page import PageMargins
from openpyxl.worksheet.pagebreak import Break
from openpyxl.worksheet.properties import PageSetupProperties
from PIL import Image as PILImage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_all as ba  # noqa: E402
from photo_tone import tone  # noqa: E402  （写真の明るさと色みをそろえる）
import offices as of  # noqa: E402  （営業所・担当者リスト：営業所を選ぶと連絡先が自動で入る）
import build_duplex as dx  # noqa: E402  （色の保存形式・設定シート・担当者リストの仕組みを共通で使う）

# ---- 元のチラシの色 -------------------------------------------------------------
BLUE, DARK, GRAY, ORANGE = "1261A0", "16324A", "526575", "AC4827"   # 元のチラシの色（参考）

# ---- 配色（テーマ）：落ち着いた、くすみのある青＋やわらかいテラコッタ＋生成り -----------------------
# 役割ごとに色を決めておき、表・裏・連絡先で同じ役割には同じ色を使う。
WHITE = "FFFFFF"
THEMES = {
    # 落ち着いた配色（標準）：帯はくすんだ青、強調はやわらかいテラコッタ。「常時在庫あり」の帯は淡い色にして文字で見せる
    "calm": dict(
        band="4B6B88", band_text=WHITE, band_sub="F3E3CF",        # 上の帯（表・裏）、「特定福祉用具一覧」の帯
        strip="F6EADB", strip_text="A9582B",                       # 「常時在庫あり・即納対応」の帯
        line="C98352",                                             # 帯の下の細い線、見出しの左の線
        chip="4B6B88", chip_text=WHITE,                            # 「対象」の札
        badge="C4703F", badge_text=WHITE,                          # 「無料」の札
        head="34506B", tint="EAF0F5",                              # 白地の上の見出しの文字、小見出しの帯
        price="A9582B", cream="FBF6EF",                            # 料金の文字（帯の文字と同じ色）、料金・対象・品目名の下地
        ink="334155", muted="5B6778", rule="E2E8F0",               # 本文、説明文、区切り線
        panel="4B6B88", panel_text=WHITE),                         # 連絡先の台紙と文字（文字は全部同じ色）
    # さらに淡い配色：帯も連絡先も淡い色にして、濃い色は文字だけにする
    "airy": dict(
        band="DDE7EF", band_text="2F4A63", band_sub="4B6B88", strip="F6EADB", strip_text="A9582B", line="C98352",
        chip="4B6B88", chip_text=WHITE, badge="C4703F", badge_text=WHITE, head="2F4A63", tint="EEF2F6",
        price="A9582B", cream="FBF6EF", ink="334155", muted="5B6778", rule="E2E8F0",
        panel="DDE7EF", panel_text="2F4A63"),
}
T = THEMES[os.environ.get("FLYER_THEME", "calm")]

# ---- 文字の大きさ（役割ごとに決めて、表・裏で同じ役割には同じ大きさを使う） --------------------------
F_HERO = 34     # 表面のタイトル、料金の数字
F_TITLE = 26    # 裏面の2つの見出し（「レンタル手すりシーン別事例」「特定福祉用具一覧」）、「介助バー」
F_LARGE = 20    # 「常時在庫あり・即納対応」、ベッドの名前、「無料」、料金の「円」、会社名・営業所名
F_HEAD = 16     # 「太陽シルバーサービスから」、場面の見出し、JISの見出し、TEL／FAX、担当者／担当携帯
F_BODY = 14     # 対象、月額、住所
F_TEXT = 13     # ベッドの説明
F_NOTE = 12     # 介助バーの説明、JISの説明、品目名
F_CODE = 9      # チラシの番号
BAR_H = 22.5    # 小見出しの帯の高さ（表のJIS・裏の場面の見出しで共通）
PHOTO_SCALE = 0.88   # 裏面の写真の大きさ（元のチラシ比）。下に連絡先を入れるため少し小さくする

NCOL, COL_PX = 20, 35                 # 20列 × 35px（26.25pt）＝ 幅 525pt（元のチラシの本文の幅）
COL_PT = COL_PX * 72 / 96
LEFT_PPT = 34.5                       # 元のスライドで本文が始まる x（pt）
# 左右の余白は小さめにしておく：パソコンの画面の拡大率（125%・150%など）によって、Excelの列幅は数%広くなる。
# 印刷できる幅に余裕がないと「横幅に合わせて縮小」が働き、その分だけページの下に余白が残ってしまうため。
# （チラシ自体は中央寄せなので、見た目の左右の余白は変わらない）
# 下の余白は、行の高さの端数の安全分（4pt）を見込んで上より少し小さくし、見た目の上下の余白をそろえる。
MARGINS = dict(left=0.2, right=0.2, top=0.3, bottom=0.25, header=0.15, footer=0.15)
AVAIL_H = (29.7 - (MARGINS["top"] + MARGINS["bottom"]) * 2.54) / 2.54 * 72
EMU_PT, EMU_PX = 12700, 9525
SHEET = "チラシ（両面）"

# 「設定」シートには、営業所と担当者の表だけを置く（日数の目安はない）。説明を、チラシ用の言葉にする
# （シートを作る部品は、介護保険の資料と共通）
dx.LIST_WHERE = "チラシの連絡先（表面・裏面）に自動で入ります。"
NOTES = ["ここで選んだ営業所と担当者が、「チラシ（両面）」の連絡先（表面・裏面）に自動で入ります。",
         "※ 文章や料金は、チラシのセルをクリックして直接書き換えることができます。"]


def pt_to_col(x_pt):
    return min(NCOL - 1, max(0, int(x_pt // COL_PT)))


# ---- 元のチラシから写真を取り出す（トリミングを反映して、表示サイズの約200dpiに縮小） ----------
NS = {"p": "http://schemas.openxmlformats.org/presentationml/2006/main",
      "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}


def read_pictures_from_folder(folder, slide_no, out_dir):
    """写真のフォルダから読む（元のPowerPointがないとき用）。
    フォルダには、トリミング済み・色の補正前の写真と、manifest.json（名前・元のスライドでの位置と大きさ）を入れておく。"""
    import json
    pics = {}
    for it in json.load(open(os.path.join(folder, "manifest.json"), encoding="utf-8"))["items"]:
        if it["slide"] != slide_no:
            continue
        im = PILImage.open(os.path.join(folder, it["file"])).convert("RGB")
        tw = max(1, round(it["w"] / 72 * 200))
        th = max(1, round(tw * im.size[1] / im.size[0]))
        if im.size != (tw, th):
            im = im.resize((tw, th), PILImage.LANCZOS)
        im = tone(im)                                      # 明るさと色みを写真どうしでそろえる
        path = os.path.join(out_dir, f"s{slide_no}_{it['name']}.jpg")
        im.save(path, "JPEG", quality=90, optimize=True)
        pics[it["name"]] = (path, it["x"] - LEFT_PPT, it["y"], it["w"], it["h"])
    return pics


def read_pictures(pptx, slide_no, out_dir):
    if os.path.isdir(pptx):   # PowerPointの代わりに、写真のフォルダを指定したとき
        return read_pictures_from_folder(pptx, slide_no, out_dir)
    z = zipfile.ZipFile(pptx)
    xml = etree.fromstring(z.read(f"ppt/slides/slide{slide_no}.xml"))
    rels = etree.fromstring(z.read(f"ppt/slides/_rels/slide{slide_no}.xml.rels"))
    rmap = {r.get("Id"): r.get("Target") for r in rels}
    pics = {}
    for el in xml.iter("{%s}pic" % NS["p"]):
        name = el.find(".//p:cNvPr", NS).get("name")
        blip = el.find(".//a:blip", NS)
        target = rmap.get(blip.get("{%s}embed" % NS["r"])) if blip is not None else None
        if not target or not target.lower().endswith((".jpg", ".jpeg", ".png")):
            continue   # 連絡先の表（EMFの画像）は使わない（セルで作り直す）
        off, ext = el.find("./p:spPr/a:xfrm/a:off", NS), el.find("./p:spPr/a:xfrm/a:ext", NS)
        x, y = int(off.get("x")) / EMU_PT, int(off.get("y")) / EMU_PT
        w, h = int(ext.get("cx")) / EMU_PT, int(ext.get("cy")) / EMU_PT
        src = el.find(".//a:srcRect", NS)
        crop = {k: int(v) / 100000 for k, v in (src.attrib.items() if src is not None else [])}
        im = PILImage.open(io.BytesIO(z.read("ppt/" + target.replace("../", ""))))
        W, H = im.size
        im = im.crop((round(crop.get("l", 0) * W), round(crop.get("t", 0) * H),
                      round(W - crop.get("r", 0) * W), round(H - crop.get("b", 0) * H)))
        if im.mode in ("RGBA", "LA", "P"):
            im = im.convert("RGBA")
            bg = PILImage.new("RGB", im.size, "white")
            bg.paste(im, mask=im.split()[-1])
            im = bg
        else:
            im = im.convert("RGB")
        tw = max(1, round(w / 72 * 200))
        th = max(1, round(tw * im.size[1] / im.size[0]))
        im = tone(im.resize((tw, th), PILImage.LANCZOS))   # 明るさと色みを写真どうしでそろえる
        path = os.path.join(out_dir, f"s{slide_no}_{name}.jpg")
        im.save(path, "JPEG", quality=90, optimize=True)
        pics[name] = (path, x - LEFT_PPT, y, w, h)
    return pics


# ---- シートの組み立て ---------------------------------------------------------------
class Page:
    """行を上から順に積み、各行の上端（pt）を覚えておく（写真の位置合わせに使う）。
    flex=True の行（余白の行）は、最後に fill() でページの下端まで少しずつ広げる。"""

    def __init__(self, ws, first_row):
        self.ws, self.row, self.top = ws, first_row, 0.0
        self.first_row = first_row
        self.row_top = {}
        self.flex = []

    def add(self, height, key=None, ppt_top=None, flex=False):
        h = math.ceil(round(height / 0.75, 6)) * 0.75   # Excelの1ピクセル（0.75pt）単位
        r = self.row
        self.ws.row_dimensions[r].height = h
        self.row_top[r] = self.top
        if key:
            self.row_top[key] = (r, self.top, ppt_top)
        if flex:
            self.flex.append(r)
        self.row += 1
        self.top += h
        return r

    @property
    def height(self):
        return self.top

    def fill(self, limit):
        """余った高さを、余白の行に 0.75pt ずつ順番に足す（写真は行に固定されているので一緒に動く）。"""
        steps = int((limit - self.top) // 0.75)
        assert steps >= 0, (self.top, limit)
        for i in range(steps):
            r = self.flex[i % len(self.flex)]
            self.ws.row_dimensions[r].height += 0.75
        self.top += steps * 0.75
        return steps * 0.75


def put(ws, row, c1, c2, value, size, bold=False, color=DARK, align="left", valign="center", wrap=False,
        indent=0, fill=None, row2=None):
    cell = ba.merge(ws, row, c1 + 1, row2 or row, c2 + 1)
    cell.value = value
    cell.font = ba.font(size, bold, color)
    cell.alignment = Alignment(horizontal=align, vertical=valign, wrap_text=wrap, indent=indent)
    if fill:
        ba.paint(ws, row, c1 + 1, row2 or row, c2 + 1, fill)
    return cell


def rich(parts):
    return CellRichText([TextBlock(InlineFont(rFont=ba.FONT, sz=size, b=True if bold else None,
                                              color=Color(rgb="FF" + color)), text)
                         for text, size, bold, color in parts])


def add_border(ws, r, c, **sides):
    b = ws.cell(r, c).border
    kw = dict(left=b.left, right=b.right, top=b.top, bottom=b.bottom)
    kw.update(sides)
    ws.cell(r, c).border = Border(**kw)


def fits(text, size, bold, c1, c2):
    width = (c2 - c1 + 1) * COL_PX - ba.INDENT_PX
    return all(ba.count_lines(t, size, bold, width) == 1 for t in text.split("\n"))


def place(ws, pic_path, page, row_key, x_pt, dy_pt, w_pt, h_pt):
    """写真を、指定した行の上端から dy_pt 下・左端から x_pt の位置に、元と同じ大きさで置く。"""
    r, top, _ = page.row_top[row_key]
    y_pt = top + dy_pt
    # y_pt を含む行を探す
    rows = sorted((rr, t) for rr, t in page.row_top.items() if isinstance(rr, int))
    rr, rtop = max(((a, t) for a, t in rows if t <= y_pt + 1e-6), key=lambda v: v[1])
    col = pt_to_col(max(0.0, x_pt))
    img = XLImage(pic_path)
    w_px, h_px = w_pt * 96 / 72, h_pt * 96 / 72
    img.width, img.height = w_px, h_px
    img.anchor = OneCellAnchor(
        _from=AnchorMarker(col=col, colOff=round((max(0.0, x_pt) - col * COL_PT) * EMU_PT),
                           row=rr - 1, rowOff=round((y_pt - rtop) * EMU_PT)),
        ext=XDRPositiveSize2D(round(w_px * EMU_PX), round(h_px * EMU_PX)))
    ws.add_image(img)


def band(ws, r1, r2, color, c1=0, c2=NCOL - 1):
    ba.paint(ws, r1, c1 + 1, r2, c2 + 1, color)


def accent_bar(ws, r, c):
    """見出しの左に引く太い線（チラシ全体で同じ目印）。"""
    add_border(ws, r, c + 1, left=ba.side(T["line"], "thick"))


def contact_panel(pg, ws, refs, book, code=None, comments=False):
    """営業所の連絡先（表面・裏面で同じもの）。上の帯と同じ色の台紙に、同じ色の文字で並べる。
    営業所名・住所・TEL・FAX・担当者は、「設定」で選んだ内容に合わせて自動で入る（長い住所は文字を小さくして収める）。
    切り抜きの欄は作らない。「TEL／FAX」の行と「担当者／担当携帯」の行は、同じ大きさ・同じ太さ・同じ位置。"""
    last = NCOL - 1
    br = refs["branch"]
    branch_v = ba.DEFAULTS["branch"]
    o = of.office(branch_v)
    staff_v = ba.DEFAULTS["staff"] or of.first_staff_value(branch_v)
    tel_v = ba.DEFAULTS["tel"] or of.phone_value(branch_v, staff_v)

    def auto(r, c1, c2, formula, value, size, bold):
        c = put(ws, r, c1, c2, None, size, bold, T["panel_text"])
        book.set_formula(ws, c, formula, value)
        c.alignment = Alignment(horizontal="left", vertical="center", indent=1, shrink_to_fit=True)
        # はじめに表示する営業所は、決めた大きさのまま収まること（長い住所の営業所は、自動で文字が小さくなる）
        width = sum(ba.char_px(ch, size, bold) for ch in value)
        assert width <= (c2 - c1 + 1) * COL_PX - ba.INDENT_PX, value
        return c

    strip = pg.add(3)
    top_row = pg.add(4.5)
    r1 = pg.add(30)
    auto(r1, 0, last, f'="{of.COMPANY}　"&{br}', f"{of.COMPANY}　{branch_v}", F_LARGE, True)
    r2 = pg.add(21.75)
    auto(r2, 0, 14 if code else last, "=" + of.address(br), of.address_value(branch_v), F_BODY, False)
    if code:   # チラシの番号（裏面だけ。元のチラシと同じく小さく入れる）
        put(ws, r2, 15, last, code, F_CODE, False, T["panel_text"], align="right", indent=1)
        assert fits(code, F_CODE, False, 15, last), code
    r3 = pg.add(25.5)
    auto(r3, 0, 8, f'="TEL "&{of.field(br, "tel")}', f"TEL {o['tel']}", F_HEAD, True)
    auto(r3, 9, last, f'="FAX "&{of.field(br, "fax")}', f"FAX {o['fax']}", F_HEAD, True)
    r4 = pg.add(25.5)
    name_x, phone_x = of.staff_name(), of.staff_phone()   # 「設定」の「資料に出す担当者」と、その人の携帯番号
    c = auto(r4, 0, 8, f'="担当者　"&{of.or_blank(name_x)}', "担当者　" + (staff_v or of.BLANK), F_HEAD, True)
    if comments:
        c.comment = Comment("営業所と担当者は、「設定」のタブで選べます（担当者は一覧から選びます）。", "チラシ")
        c.comment.width, c.comment.height = 240, 50
    c = auto(r4, 9, last, f'="担当携帯　"&{of.or_blank(phone_x)}', "担当携帯　" + (tel_v or of.BLANK), F_HEAD, True)
    if comments:
        c.comment = Comment("担当者に合わせて、「設定」のタブの携帯番号が自動で表示されます。", "チラシ")
        c.comment.width, c.comment.height = 240, 50
    bottom_row = pg.add(4.5)
    band(ws, strip, strip, T["line"])
    band(ws, top_row, bottom_row, T["panel"])
    for name, phone in dx.STAFF_LIST:   # 登録してある担当者は、どの人を選んでも収まること
        assert fits(f"担当者　{name}", F_HEAD, True, 0, 8) and fits(f"担当携帯　{phone}", F_HEAD, True, 9, last)
    return top_row


def section_bar(pg, ws, text):
    """小見出しの帯（淡い帯＋左の線）。表のJIS・裏の場面の見出しで同じ形。"""
    r = pg.add(BAR_H)
    put(ws, r, 0, NCOL - 1, text, F_HEAD, True, T["head"], indent=1, fill=T["tint"])
    accent_bar(ws, r, 0)
    assert fits(text, F_HEAD, True, 0, NCOL - 1)
    return r


def build_front(ws, refs, book, pics):
    pg = Page(ws, 1)
    last = NCOL - 1
    # ---- 上の帯と「常時在庫あり・即納対応」の帯 ----
    top = pg.add(6)
    r = pg.add(24)
    put(ws, r, 0, last, "太陽シルバーサービスから", F_HEAD, True, T["band_sub"], indent=1)
    r = pg.add(45)
    put(ws, r, 0, last, "自費ベッドレンタルのご紹介", F_HERO, True, T["band_text"], indent=1)
    assert fits("自費ベッドレンタルのご紹介", F_HERO, True, 0, last)
    band(ws, top, pg.add(6), T["band"])
    r = pg.add(30)
    put(ws, r, 0, last, "常時在庫あり・即納対応", F_LARGE, True, T["strip_text"], indent=1, fill=T["strip"])
    pg.add(6, flex=True)
    # ---- 対象 ----
    r1, r2 = pg.add(20.25), pg.add(20.25)
    put(ws, r1, 0, 1, "対象", F_BODY, True, T["chip_text"], align="center", fill=T["chip"], row2=r2)
    put(ws, r1, 2, last, "要支援1・要支援2・要介護1の方", F_BODY, False, T["ink"], indent=1, fill=T["cream"])
    put(ws, r2, 2, last, "介護保険を申請中の方", F_BODY, False, T["ink"], indent=1, fill=T["cream"])
    pg.add(6, flex=True)

    # ---- ベッド3種（元のチラシと同じ間隔：名前27・料金43.5・説明40.5・区切り4.5＋次の商品までの1.5）----
    beds = [("1モーターベッド", "1,000", "背上げを電動で調整。\n上半身を起こす動作をサポート。", "写真_1モーターベッド", 208.5),
            ("2モーターベッド", "1,500", "背上げと高さを電動で調整。\n起き上がりや乗り降りをサポート。", "写真_2モーターベッド", 325.5),
            ("3モーターベッド", "2,000", "背・膝・高さをそれぞれ電動調整。\n収納付きの樹脂製ボード。", "写真_3モーターベッド", 442.5)]
    for i, (name, price, desc, photo, ppt_top) in enumerate(beds):
        if i:
            pg.add(1.5, flex=True)
        key = f"bed{i}"
        r = pg.add(27, key, ppt_top)
        put(ws, r, 9, last, name, F_LARGE, True, T["head"], indent=1)
        accent_bar(ws, r, 9)
        r = pg.add(43.5)
        put(ws, r, 9, 11, "月額", F_BODY, True, T["muted"], indent=1, fill=T["cream"])
        c = put(ws, r, 12, last, None, F_HERO, True, T["price"], align="right", fill=T["cream"])
        c.value = rich([(price, F_HERO, True, T["price"]), (" 円", F_LARGE, True, T["price"])])
        r = pg.add(40.5)
        put(ws, r, 9, last, desc, F_TEXT, False, T["muted"], wrap=True, indent=1)
        assert all(fits(t, F_TEXT, False, 9, last) for t in desc.split("\n"))
        r = pg.add(4.5)
        for col in range(1, NCOL + 1):   # 商品ごとの区切り線
            add_border(ws, r, col, bottom=ba.side(T["rule"]))
        path, x, y, w, h = pics[photo]
        assert (y - ppt_top) + h <= 27 + 43.5 + 40.5 + 4.5 - 1.5, photo   # 写真と区切り線の間を少し空ける
        place(ws, path, pg, key, x, y - ppt_top, w, h)

    # ---- 介助バー（「無料」は札にする） ----
    pg.add(6, flex=True)
    r = pg.add(34.5, "bar", 571.5)
    put(ws, r, 0, 4, "介助バー", F_TITLE, True, T["head"], indent=1)
    accent_bar(ws, r, 0)
    put(ws, r, 5, 7, "無料", F_LARGE, True, T["badge_text"], align="center", fill=T["badge"])
    assert fits("介助バー", F_TITLE, True, 0, 4)
    r = pg.add(21)
    bar_note = "介助バーはベッドに適合する製品をご用意。"
    put(ws, r, 0, 10, bar_note, F_NOTE, False, T["muted"], indent=1)
    assert fits(bar_note, F_NOTE, False, 0, 10)
    path, x, y, w, h = pics["写真_介助バー"]
    pg.add(16.5, flex=True)
    assert (y - 571.5 + 2) + h <= 34.5 + 21 + 16.5, "介助バーの写真が下の見出しにかかります"
    place(ws, path, pg, "bar", x + COL_PT, y - 571.5 + 2, w, h)   # 説明の文字を大きくした分、写真を1列右へ
    # ---- JIS ----
    section_bar(pg, ws, "JIS規格に適合したベッドを、お手頃な料金で。")
    pg.add(3, flex=True)
    r = pg.add(33.75)
    jis = ("JIS（日本産業規格）は、高齢者や障がい者の安全・自立を支える福祉用具など、\n"
           "製品の品質・安全性・寸法などを定めた国家規格です。")
    put(ws, r, 0, last, jis, F_NOTE, False, T["muted"], wrap=True, indent=1)
    assert fits(jis, F_NOTE, False, 0, last)
    pg.add(6, flex=True)
    # ---- 営業所の連絡先 ----
    top_row = contact_panel(pg, ws, refs, book, comments=True)
    return pg, top_row


def title_band(pg, ws, text):
    """裏面の見出しの帯（「レンタル手すりシーン別事例」「特定福祉用具一覧」で、同じ形・同じ文字の大きさ）。"""
    top = pg.add(3)
    r = pg.add(36)
    put(ws, r, 0, NCOL - 1, text, F_TITLE, True, T["band_text"], indent=1)
    band(ws, top, pg.add(3), T["band"])
    r = pg.add(3)
    band(ws, r, r, T["line"])


def photo_row(pg, ws, pics, names, key, group_cols, pad):
    """写真を横に等間隔で並べる。写真は、割り当てた列のまとまりの中央・行の上下の中央に置く（大きさは同じ比率）。"""
    sizes = [(pics[n][3] * PHOTO_SCALE, pics[n][4] * PHOTO_SCALE) for n in names]
    r = pg.add(max(h for _, h in sizes) + pad * 2, key, 0, flex=True)
    row_h = ws.row_dimensions[r].height
    group_w = group_cols * COL_PT
    for i, (n, (w, h)) in enumerate(zip(names, sizes)):
        assert w <= group_w - 6, n
        place(ws, pics[n][0], pg, key, group_w * i + (group_w - w) / 2, (row_h - h) / 2, w, h)
    return r


def build_back(ws, refs, book, pics, first_row):
    pg = Page(ws, first_row)
    title_band(pg, ws, "レンタル手すりシーン別事例")
    pg.add(4.5, flex=True)
    # ---- 場面ごとの小見出しと写真4枚 ----
    for n, title in enumerate(["廊下・室内の移動", "玄関・屋外の段差", "立ち座り・起き上がり", "トイレ"], start=1):
        section_bar(pg, ws, title)
        photo_row(pg, ws, pics, [f"設置写真_{n}_{k}" for k in range(1, 5)], f"scene{n}", 5, 3.0)
    pg.add(4.5, flex=True)
    # ---- 特定福祉用具一覧 ----
    title_band(pg, ws, "特定福祉用具一覧")
    pg.add(3)
    photo_row(pg, ws, pics, [f"設置写真_5_{k}" for k in range(1, 6)], "items", 4, 1.5)
    r = pg.add(19.5)
    for k, label in enumerate(["シャワーチェア", "浴槽台", "浴槽手すり", "バスボード", "ポータブルトイレ"]):
        put(ws, r, 4 * k, 4 * k + 3, label, F_NOTE, True, T["head"], align="center", fill=T["cream"])
        add_border(ws, r, 4 * k + 1, left=ba.side(WHITE, "thick"))      # 品目名の札の間を白く空ける
        add_border(ws, r, 4 * k + 4, right=ba.side(WHITE, "thick"))
        assert ba.count_lines(label, F_NOTE, True, 4 * COL_PX - 10) == 1, label
    pg.add(4.5, flex=True)
    # ---- 営業所の連絡先（表面と同じ。チラシの番号は住所の行の右に小さく入れる） ----
    contact_panel(pg, ws, refs, book, code="TSS202610EBH001")
    return pg


def build_sheet(pptx, work):
    pics1, pics2 = read_pictures(pptx, 1, work), read_pictures(pptx, 2, work)

    def builder(book, ws, refs):
        for i in range(NCOL):
            ws.column_dimensions[get_column_letter(i + 1)].width = ba.px_to_width(COL_PX)
        ws.sheet_view.showGridLines = False
        front, _ = build_front(ws, refs, book, pics1)
        back = build_back(ws, refs, book, pics2, front.row)
        assert front.height <= AVAIL_H - 4 and back.height <= AVAIL_H - 4, (front.height, back.height, AVAIL_H)
        base = (round(front.height, 2), round(back.height, 2))
        added = (front.fill(AVAIL_H - 4), back.fill(AVAIL_H - 4))
        ws.row_breaks.append(Break(id=front.row - 1))
        last_row = back.row - 1
        ws.print_area = f"A1:{get_column_letter(NCOL)}{last_row}"
        ws.page_setup.paperSize = ws.PAPERSIZE_A4
        ws.page_setup.orientation = ws.ORIENTATION_PORTRAIT
        ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0
        ws.print_options.horizontalCentered = True
        ws.page_margins = PageMargins(**MARGINS)
        return [("base (表,裏)", base, "added", added, "表", round(front.height, 2), "裏", round(back.height, 2),
                 "avail", round(AVAIL_H, 2)),
                ("width cm", round(NCOL * COL_PX / 96 * 2.54, 2))]
    return builder


if __name__ == "__main__":
    pptx, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    work = os.path.join(out, "_images")
    os.makedirs(work, exist_ok=True)
    fname = "チラシ_自費ベッドレンタル・レンタル手すり_両面.xlsx"
    path = os.path.join(out, fname)
    reports, cached = dx.make_book(path, "チラシ 自費ベッドレンタル・レンタル手すり（両面）",
                                   [(SHEET, dx.argb(T["head"]), build_sheet(pptx, work))], [], NOTES)
    dx.use_plain_default_font(path)
    dx.check_overflow(path)   # 文字が枠からはみ出していないことを確かめる
    print("==", fname, os.path.getsize(path), "bytes")
    for name, rep in reports.items():
        for row in rep:
            print("  ", row)
    print("   cached:", {k: list(v) for k, v in cached.items() if k != ba.SETTING},
          "設定:", [k for k in cached[ba.SETTING] if not k.startswith("B")])
